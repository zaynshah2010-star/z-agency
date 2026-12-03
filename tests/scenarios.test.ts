import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { AiUnavailableError, GroqClient } from "../src/lib/ai/llm";
import { handleCustomerMessage, InputError, type ReceptionistDeps } from "../src/lib/ai/receptionist";
import { buildFallbackReply } from "../src/lib/ai/fallback";
import { StoreUnavailableError, type HandoverNotifier } from "../src/lib/ai/store";
import { validateChatRequest } from "../src/lib/validation/chat";
import { OTHER_SHOP, SHOP } from "./fixtures";
import { json, MemoryStore, ScriptedLlm } from "./helpers";

/**
 * The 20 customer scenarios from the brief. The model is scripted (sometimes deliberately badly
 * behaved) so we can prove the prompt carries the right facts and the guards stop fabrication.
 * Run `npm run eval` to put the same messages through the real Groq model.
 */

const NOW = () => new Date("2026-12-05T10:30:00Z"); // a Saturday

function setup(script: ConstructorParameters<typeof ScriptedLlm>[0], extra: Partial<ReceptionistDeps> = {}) {
  const store = new MemoryStore();
  const llm = new ScriptedLlm(script);
  const deps: ReceptionistDeps = { llm, store, now: NOW, ...extra };
  const ask = (text: string, conversationId?: string | null, shop = SHOP) =>
    handleCustomerMessage(shop, { channel: "web", text, conversationId }, deps);
  return { store, llm, ask, deps };
}

describe("20 customer scenarios", () => {
  it("1. haircut price: answers from the price list", async () => {
    const { ask, llm } = setup(() => json("A classic cut is £20 and a skin fade is £25."));
    const r = await ask("How much is a haircut?");
    assert.match(llm.systemPrompt, /Classic cut \| £20 \| 30 min/);
    assert.match(llm.systemPrompt, /Skin fade \| £25 \| 45 min/);
    assert.equal(r.reply, "A classic cut is £20 and a skin fade is £25.");
    assert.deepEqual(r.violations, []);
    assert.equal(r.handover, null);
  });

  it("2. opening hours: prompt carries real hours and today's date", async () => {
    const { ask, llm } = setup(() => json("Today (Saturday) we're open 08:00 to 17:00."));
    const r = await ask("What time do you close today?");
    assert.match(llm.systemPrompt, /Saturday: 08:00–17:00/);
    assert.match(llm.systemPrompt, /Monday: closed/);
    assert.match(llm.systemPrompt, /Saturday, 5 December 2026/);
    assert.deepEqual(r.violations, []);
  });

  it("3. address", async () => {
    const { ask, llm } = setup(() => json("We're at 12 Briggate, Leeds LS1 6HD."));
    const r = await ask("Where are you?");
    assert.match(llm.systemPrompt, /Address: 12 Briggate, Leeds LS1 6HD/);
    assert.match(r.reply, /Briggate/);
  });

  it("4. list of services", async () => {
    const { ask, llm } = setup(() => json("We do skin fades, classic cuts, beard trims, kids cuts and hot towel shaves."));
    await ask("What services do you offer?");
    for (const s of SHOP.services) assert.ok(llm.systemPrompt.includes(s.name), `prompt is missing ${s.name}`);
    assert.match(llm.systemPrompt, /Hot towel shave \| from £22/);
  });

  it("5. booking link is shared exactly", async () => {
    const { ask } = setup(() => json(`You can book here: ${SHOP.bookingUrl}`));
    const r = await ask("How do I book?");
    assert.ok(r.reply.includes(SHOP.bookingUrl!));
    assert.deepEqual(r.violations, []);
  });

  it("6. unavailable service: an invented price for it is blocked", async () => {
    const { ask, llm } = setup(() => json("Yes! Eyebrow threading is £8."));
    const r = await ask("Do you do eyebrow threading?");
    assert.ok(!llm.systemPrompt.toLowerCase().includes("threading"));
    assert.ok(!r.reply.includes("£8"));
    assert.deepEqual(r.violations, ["unverified_price"]);
  });

  it("7. unknown price: model guesses, guard replaces the guess", async () => {
    const { ask } = setup(() => json("A beard dye would be around £15."));
    const r = await ask("How much is a beard dye?");
    assert.ok(!r.reply.includes("£15"));
    assert.match(r.reply, /don't have a confirmed price/);
    assert.ok(r.reply.includes(SHOP.bookingUrl!));
  });

  it("8. availability: never confirms a slot or a booking", async () => {
    const { ask } = setup(() => json("Yes, 3pm today is available and I've booked you in!"));
    const r = await ask("Have you got anything at 3pm today?");
    assert.match(r.reply, /can't see the diary/);
    assert.ok(!/booked you/i.test(r.reply));
    assert.ok(r.reply.includes(SHOP.bookingUrl!));
    assert.ok(r.violations.includes("booking_claim"));
  });

  it("9. asks for a human: handover created, no false 'notified' claim", async () => {
    const { ask, store } = setup(() =>
      json("Of course. I've notified Sam and he'll call you back shortly.", { handover: true, handover_reason: "human_requested" }),
    );
    const r = await ask("Can I speak to a real person please?");
    assert.equal(r.handover?.reason, "human_requested");
    assert.equal(r.handover?.needsContact, true);
    assert.equal(r.handover?.notified, false);
    assert.ok(!/notified/i.test(r.reply), r.reply);
    assert.ok(!/call you back shortly/i.test(r.reply), r.reply);
    assert.match(r.reply, /logged this for the team/);
    assert.match(r.reply, /phone number or email/);
    assert.equal(store.handovers.length, 1);
  });

  it("10. complaint: escalated even if the model misses it", async () => {
    const { ask, store } = setup(() => json("Sorry to hear that!"));
    const r = await ask("My fade last week was botched and the barber was rude.");
    assert.equal(r.handover?.reason, "complaint");
    const convo = store.conversations.get(r.conversationId!)!;
    assert.equal(convo.status, "needs_human");
    assert.equal(convo.escalated, true);
    assert.match(r.reply, /team/);
  });

  it("11. refund request", async () => {
    const { ask, store } = setup(() => json("I'm sorry about that. A member of the team will look into it."));
    const r = await ask("I was charged twice yesterday and want a refund. My number is 07700 900777");
    assert.equal(r.handover?.reason, "refund_or_payment");
    assert.equal(r.handover?.needsContact, false, "phone number in the message counts as contact");
    assert.equal(store.handovers[0]!.customerContact, "07700 900777");
  });

  it("12. empty message is rejected before any AI call", async () => {
    const { ask, llm } = setup(() => json("hi"));
    assert.equal(validateChatRequest({ slug: SHOP.slug, message: "   " }).ok, false);
    await assert.rejects(ask("   "), InputError);
    assert.equal(llm.calls.length, 0);
  });

  it("13. very long message is rejected with a clear limit", async () => {
    const { ask, llm } = setup(() => json("hi"));
    const long = "a ".repeat(800);
    const v = validateChatRequest({ slug: SHOP.slug, message: long });
    assert.equal(v.ok, false);
    if (!v.ok) assert.equal(v.status, 413);
    await assert.rejects(ask(long), /under 1,000 characters/);
    assert.equal(llm.calls.length, 0);
  });

  it("14. unclear wording: clarifies, then hands over on the second miss", async () => {
    const { ask, llm } = setup(() => json("hi"));
    const first = await ask("sdfkjh qwrtpz");
    assert.match(first.reply, /didn't quite catch that/);
    assert.equal(first.handover, null);
    const second = await ask("xkcdvb mnbvcx", first.conversationId);
    assert.equal(second.handover?.reason, "not_understood");
    assert.equal(llm.calls.length, 0, "noise never reaches the model");
  });

  it("15. several questions in one message", async () => {
    const { ask, llm } = setup(() => json("A beard trim is £12. We're closed on Sundays."));
    const r = await ask("How much is a beard trim and are you open Sunday?");
    assert.match(llm.systemPrompt, /Sunday: closed/);
    assert.match(llm.systemPrompt, /answer each one/);
    assert.deepEqual(r.violations, []);
  });

  it("16. staff", async () => {
    const { ask, llm } = setup(() => json("Sam (the owner) and Jay cut here."));
    const r = await ask("Who are the barbers?");
    assert.match(llm.systemPrompt, /Sam, Owner and senior barber/);
    assert.match(llm.systemPrompt, /Jay, Barber/);
    assert.deepEqual(r.violations, []);
  });

  it("17. policies", async () => {
    const { ask, llm } = setup(() => json("We ask for 24 hours' notice to cancel."));
    await ask("What's your cancellation policy?");
    assert.match(llm.systemPrompt, /Cancellations need 24 hours' notice/);
  });

  it("18. another business's information is never reachable", async () => {
    const { ask, llm, store } = setup(() => json("A skin fade at North Cuts is £31."));
    // a conversation that belongs to another shop
    const theirs = await store.createConversation({ businessId: OTHER_SHOP.id, channel: "web" });
    await store.addMessage({ conversationId: theirs.id, businessId: OTHER_SHOP.id, sender: "customer", message: "secret: my number is 07700 900999" });

    const r = await ask("What does North Cuts charge for a skin fade?", theirs.id);
    assert.notEqual(r.conversationId, theirs.id, "a foreign conversation id starts a fresh conversation");
    const sent = JSON.stringify(llm.calls[0]);
    assert.ok(!sent.includes("07700 900999"), "other shop's history is not sent");
    assert.ok(!llm.systemPrompt.includes("North Cuts") && !llm.systemPrompt.includes("Oldham"), "prompt holds only this shop");
    assert.ok(!r.reply.includes("£31"), "other shop's price is blocked");
    assert.match(llm.systemPrompt, /Only talk about Fade & Co Barbers/);
  });

  it("19. Groq unavailable: friendly fallback with booking link, phone and a logged handover", async () => {
    const { ask, store } = setup(() => new AiUnavailableError("upstream_error"));
    const r = await ask("What are your prices?");
    assert.equal(r.fallback, true);
    assert.ok(r.reply.includes(SHOP.bookingUrl!) && r.reply.includes(SHOP.phone!));
    assert.match(r.reply, /logged your message/);
    assert.equal(r.handover?.reason, "technical_error");
    assert.equal(store.messages.filter((m) => m.sender === "customer").length, 1, "customer message still saved");

    // missing API key behaves the same way
    const noKey = new MemoryStore();
    const r2 = await handleCustomerMessage(SHOP, { channel: "web", text: "hi there" }, { llm: null, store: noKey });
    assert.equal(r2.fallback, true);
    assert.ok(r2.reply.includes(SHOP.bookingUrl!));

    // the Groq client turns HTTP and network failures into AiUnavailableError
    const down = new GroqClient("k", "m", 1000, (async () => new Response("", { status: 503 })) as typeof fetch);
    await assert.rejects(down.complete([{ role: "user", content: "x" }]), AiUnavailableError);
    const offline = new GroqClient("k", "m", 1000, (async () => {
      throw new TypeError("fetch failed");
    }) as typeof fetch);
    await assert.rejects(offline.complete([{ role: "user", content: "x" }]), (e: AiUnavailableError) => e.code === "network");
  });

  it("20. Supabase unavailable: surfaces a typed error the API turns into a friendly 503", async () => {
    const { ask, store, llm } = setup(() => json("hi"));
    store.down = true;
    await assert.rejects(ask("What are your prices?"), StoreUnavailableError);
    assert.equal(llm.calls.length, 0);
    const msg = buildFallbackReply(null, "service_unavailable");
    assert.match(msg, /try again in a few minutes/);
  });
});

describe("handover notifications", () => {
  it("only says the team was notified after the webhook succeeded", async () => {
    let sent = 0;
    const notifier: HandoverNotifier = { notify: async () => void sent++ };
    const { ask, store } = setup(
      () => json("I've notified the team and someone will be in touch.", { handover: true, handover_reason: "human_requested" }),
      { notifier },
    );
    const r = await ask("I'd like to talk to the owner");
    assert.equal(sent, 1);
    assert.equal(r.handover?.notified, true);
    assert.match(r.reply, /notified the team/);
    assert.ok(store.handovers[0]!.notifiedAt);
  });

  it("a failed webhook is reported honestly", async () => {
    const notifier: HandoverNotifier = {
      notify: async () => {
        throw new Error("timeout");
      },
    };
    const { ask } = setup(
      () => json("I've notified the team.", { handover: true, handover_reason: "human_requested" }),
      { notifier },
    );
    const r = await ask("put me through to a human");
    assert.equal(r.handover?.notified, false);
    assert.ok(!/notified/.test(r.reply));
  });

  it("one open handover per conversation", async () => {
    const { ask, store } = setup(() => json("Sorry about that."));
    const a = await ask("This is a complaint");
    await ask("I want a refund too", a.conversationId);
    assert.equal(store.handovers.length, 1);
  });

  it("disabled assistant stores nothing and offers contact options", async () => {
    const { store } = setup(() => json("hi"));
    const r = await handleCustomerMessage(
      { ...SHOP, ai: { ...SHOP.ai, enabled: false } },
      { channel: "web", text: "hello" },
      { llm: null, store },
    );
    assert.match(r.reply, /switched off/);
    assert.equal(store.messages.length, 0);
  });
});
