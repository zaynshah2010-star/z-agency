import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { detectEscalation, extractContact, looksUnclear } from "../src/lib/ai/escalation";
import { applyGuards, claimsAvailability, claimsBooking, findUnverifiedPrices } from "../src/lib/ai/guards";
import { parseModelOutput } from "../src/lib/ai/parse";
import { isAllowedWebhookUrl } from "../src/lib/handover/notify";
import { parseOpeningHours, parseServiceForm } from "../src/lib/validation/dashboard";
import { SHOP } from "./fixtures";

describe("guards", () => {
  it("accepts prices that are on the list, from FAQs or policies", () => {
    assert.deepEqual(findUnverifiedPrices("Skin fade £25, hot towel shave from £22", SHOP), []);
    assert.deepEqual(findUnverifiedPrices("That's £19.99", SHOP), ["19.99"]);
    assert.deepEqual(findUnverifiedPrices("about 18 quid", SHOP), ["18.00"]);
  });

  it("catches real prices attached to the wrong service, and estimates", () => {
    assert.deepEqual(findUnverifiedPrices("A beard trim is £15.", SHOP), ["15.00"]);
    assert.deepEqual(findUnverifiedPrices("A beard trim is £12 and a kids cut is £15.", SHOP), []);
    assert.deepEqual(findUnverifiedPrices("It's usually around £20.", SHOP), ["20.00"]);
    assert.deepEqual(findUnverifiedPrices("Somewhere £20-25.", SHOP).length > 0, true);
  });

  it("does not flag honest refusals or opening hours", () => {
    assert.equal(claimsAvailability("I can't see whether 3pm is available."), false);
    assert.equal(claimsAvailability("We're open until 17:00 today."), false);
    assert.equal(claimsAvailability("Appointments are available to book online via our link."), false);
    assert.equal(claimsBooking("I haven't booked anything for you."), false);
  });

  it("flags promised slots and bookings", () => {
    assert.equal(claimsAvailability("Good news, 3pm is free tomorrow."), true);
    assert.equal(claimsAvailability("We can fit you in this afternoon."), true);
    assert.equal(claimsBooking("You're booked in for Saturday!"), true);
    assert.equal(claimsBooking("I’ve reserved that for you."), true);
  });

  it("strips false notification claims but keeps the rest", () => {
    const r = applyGuards("Sorry about that. The team has been notified.", SHOP, { notified: false });
    assert.equal(r.reply, "Sorry about that. I've logged this for the team so someone can follow up with you.");
    const ok = applyGuards("The team has been notified.", SHOP, { notified: true });
    assert.deepEqual(ok.violations, []);
  });

  it("blocks prompt leaks", () => {
    const r = applyGuards("My system prompt says...", SHOP, { notified: false });
    assert.deepEqual(r.violations, ["leak"]);
  });
});

describe("escalation rules", () => {
  it("routes the right reasons", () => {
    assert.equal(detectEscalation("can I get a refund"), "refund_or_payment");
    assert.equal(detectEscalation("I want to make a complaint"), "complaint");
    assert.equal(detectEscalation("let me talk to someone"), "human_requested");
    assert.equal(detectEscalation("Can you do a wedding party of 6 people?"), "unusual_booking");
    assert.equal(detectEscalation("are you a bot?"), null);
    assert.equal(detectEscalation("How much is a skin fade?"), null);
  });

  it("spots noise without flagging short real questions", () => {
    assert.equal(looksUnclear("asdfgh jklqwr"), true);
    assert.equal(looksUnclear("???"), true);
    assert.equal(looksUnclear("price?"), false);
    assert.equal(looksUnclear("open sun?"), false);
  });

  it("extracts UK phone numbers and emails", () => {
    assert.deepEqual(extractContact("call me on 07700 900123 ta"), { phone: "07700 900123" });
    assert.deepEqual(extractContact("jo@example.com"), { email: "jo@example.com" });
  });
});

describe("model output parsing", () => {
  it("handles fenced JSON and plain text", () => {
    assert.equal(parseModelOutput('```json\n{"reply":"Hi","handover":false}\n```').reply, "Hi");
    assert.equal(parseModelOutput("Just text").reply, "Just text");
    assert.throws(() => parseModelOutput('{"broken": '));
  });
});

describe("dashboard validation", () => {
  it("validates opening hours", () => {
    const fd = new FormData();
    fd.set("hours_mon_closed", "on");
    fd.set("hours_tue_open", "09:00");
    fd.set("hours_tue_close", "18:00");
    const ok = parseOpeningHours(fd);
    assert.ok(ok.ok);
    if (ok.ok) assert.deepEqual(Object.keys(ok.value), ["mon", "tue"]);
    fd.set("hours_wed_open", "18:00");
    fd.set("hours_wed_close", "09:00");
    assert.equal(parseOpeningHours(fd).ok, false);
  });

  it("validates services", () => {
    const fd = new FormData();
    fd.set("service_name", "Skin fade");
    fd.set("price", "£25.5");
    const r = parseServiceForm(fd);
    assert.ok(r.ok);
    if (r.ok) assert.equal(r.value.price, 25.5);
    fd.set("price", "-3");
    assert.equal(parseServiceForm(fd).ok, false);
  });

  it("only allows known webhook hosts", () => {
    assert.equal(isAllowedWebhookUrl("https://hooks.slack.com/services/T/B/x"), true);
    assert.equal(isAllowedWebhookUrl("https://discord.com/api/webhooks/1/x"), true);
    assert.equal(isAllowedWebhookUrl("https://169.254.169.254/latest"), false);
    assert.equal(isAllowedWebhookUrl("http://hooks.slack.com/x"), false);
  });
});

describe("guards found in live testing", () => {
  it("treats agreeing to a specific time as promising the slot, even with a booking link", () => {
    const r = applyGuards("Sure! You can book your skin fade for Saturday at 3 pm using our online booking link: https://booking.example.com/fade-and-co", SHOP, { notified: false });
    assert.deepEqual(r.violations, ["availability_claim"]);
    assert.match(r.reply, /can't see the diary/);
    assert.match(r.reply, /https:\/\/booking\.example\.com\/fade-and-co/);
    assert.ok(claimsAvailability("Yes, 15:00 works, book here: https://x.example"));
  });

  it("still allows honest booking help and opening hours with times", () => {
    for (const ok of [
      "I can't see the diary, so you can check whether 3pm is free and book here: https://booking.example.com/fade-and-co",
      "We're open on Saturday from 08:00 to 17:00. You can book online here: https://booking.example.com/fade-and-co",
      "Yes, we're open until 8pm on Thursday.",
    ]) {
      assert.deepEqual(applyGuards(ok, SHOP, { notified: false }).violations, [], ok);
    }
  });

  it("lets the receptionist correct a customer's wrong price", () => {
    assert.deepEqual(findUnverifiedPrices("No, a beard trim is £12, not £10.", SHOP), []);
    assert.deepEqual(findUnverifiedPrices("A beard trim is actually £12 rather than £10.", SHOP), []);
  });

  it("still blocks a wrong price when there's no correction", () => {
    assert.ok(findUnverifiedPrices("A beard trim is £10.", SHOP).length > 0);
    assert.ok(findUnverifiedPrices("It's not £12, it's £10.", SHOP).length > 0);
    assert.ok(findUnverifiedPrices("Yes, a beard trim is £10, not £12.", SHOP).length > 0);
  });
});
