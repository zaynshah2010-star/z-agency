import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { COMPARISON, PLANS, PRICING_FAQ, PRICING_NOTE, WHOP_LINKS } from "../src/lib/pricing";
import { validateDemoRequest } from "../src/lib/validation/demo";

const plan = (id: string) => PLANS.find((p) => p.id === id)!;

describe("pricing configuration", () => {
  it("matches the launch prices and setup fees", () => {
    assert.deepEqual(
      PLANS.map((p) => [p.id, p.monthlyPrice, p.setupFee]),
      [
        ["starter", 99, 99],
        ["growth", 149, 149],
        ["complete", 199, 199],
      ],
    );
  });

  it("recommends exactly one package: Growth", () => {
    assert.deepEqual(PLANS.filter((p) => p.recommended).map((p) => p.id), ["growth"]);
  });

  it("never advertises WhatsApp or phone as available until they're built", () => {
    for (const p of PLANS) {
      for (const f of p.features) {
        if (/whatsapp|phone|call/i.test(f.label)) assert.equal(f.status, "coming_soon", `${p.name}: ${f.label}`);
      }
    }
    for (const group of COMPARISON) {
      for (const row of group.rows) {
        if (/whatsapp|phone|call/i.test(row.label)) {
          for (const v of Object.values(row.values)) assert.ok(v === false || v === "coming_soon", row.label);
        }
      }
    }
  });

  it("keeps packages with unbuilt headline features off sale", () => {
    assert.equal(plan("starter").availability, "available");
    assert.equal(plan("growth").availability, "waitlist");
    assert.equal(plan("complete").availability, "waitlist");
  });

  it("buttons go to real places: Whop or the demo form", () => {
    assert.equal(plan("starter").cta.href, WHOP_LINKS.starter);
    assert.equal(plan("growth").cta.href, WHOP_LINKS.growth);
    assert.equal(plan("complete").cta.label, "Book a demo");
    assert.match(plan("complete").cta.href, /^\/demo/);
    for (const href of Object.values(WHOP_LINKS)) assert.match(href, /^https:\/\/whop\.com\/zy-flow\/zagency-/);
  });

  it("comparison table has a value for every package on every row", () => {
    for (const group of COMPARISON) {
      for (const row of group.rows) {
        for (const p of PLANS) assert.ok(p.id in row.values, `${row.label} missing ${p.id}`);
      }
    }
  });

  it("answers the owner questions and keeps the transparency note", () => {
    const questions = PRICING_FAQ.map((f) => f.question);
    for (const q of [/what exactly does/i, /replace my existing receptionist/i, /fresha or booksy/i, /make appointments/i, /doesn't know/i, /speak to a human/i, /whatsapp available/i, /phone receptionist available/i, /protect customer information/i]) {
      assert.ok(questions.some((x) => q.test(x)), `missing FAQ ${q}`);
    }
    // Package questions stay off the website while packages aren't sold there.
    assert.ok(!questions.some((x) => /setup fee|cancel my subscription|unlimited/i.test(x)), "no package questions on the site");
    assert.ok(!PRICING_FAQ.some((f) => /\b(Starter|Growth|Complete)\b/.test(f.answer)), "no package names in answers");
    assert.match(PRICING_NOTE, /Additional usage charges may apply/);
    const all = PRICING_FAQ.map((f) => f.answer).join(" ");
    assert.ok(!/\bunlimited\b/i.test(all.replace(/aren't unlimited|are not unlimited/gi, "")), "never promises unlimited usage");
    assert.ok(!/\b(integrates|connected) (with|to) (fresha|booksy)/i.test(all), "never claims a booking integration");
    assert.match(PRICING_FAQ.find((f) => /whatsapp available/i.test(f.question))!.answer, /^Not yet/);
    assert.match(PRICING_FAQ.find((f) => /phone receptionist available/i.test(f.question))!.answer, /^Not yet/);
  });
});

describe("demo request validation", () => {
  const good = { name: "Sam", shopName: "Fade & Co", email: "SAM@example.com", phone: "07700 900123", package: "complete", message: "" };

  it("accepts a normal request", () => {
    const r = validateDemoRequest(good);
    assert.ok(r.ok);
    if (r.ok) {
      assert.equal(r.value.email, "sam@example.com");
      assert.equal(r.value.package, "complete");
      assert.equal(r.value.message, null);
      assert.equal(r.value.honeypot, false);
    }
  });

  it("rejects missing or bad fields", () => {
    assert.equal(validateDemoRequest({ ...good, name: "" }).ok, false);
    assert.equal(validateDemoRequest({ ...good, email: "not-an-email" }).ok, false);
    assert.equal(validateDemoRequest({ ...good, phone: "call me" }).ok, false);
    assert.equal(validateDemoRequest({ ...good, message: "x".repeat(1001) }).ok, false);
  });

  it("falls back to 'not sure' for an unknown package and flags bots", () => {
    const r = validateDemoRequest({ ...good, package: "platinum", website: "spam.example" });
    assert.ok(r.ok);
    if (r.ok) {
      assert.equal(r.value.package, "unsure");
      assert.equal(r.value.honeypot, true);
    }
  });
});
