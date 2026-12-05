import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { handleCustomerMessage, type ReceptionistDeps } from "../src/lib/ai/receptionist";
import { applyGuards } from "../src/lib/ai/guards";
import { parseWhopEvent, signWhopPayload, toDate, verifyWhopSignature } from "../src/lib/billing/whop";
import { historyCutoff, toAccess } from "../src/lib/billing/access";
import { COMPARISON, limitsFor, PLAN_LIMITS, PLANS, planForWhopProduct, WHOP_PRODUCT_IDS, type PlanId } from "../src/lib/pricing";
import { SHOP } from "./fixtures";
import { json, MemoryStore, ScriptedLlm } from "./helpers";

const SECRET = "ws_test_secret_123";
const NOW_S = 1_796_300_000;

function signed(body: string, id = "msg_1", ts = String(NOW_S)) {
  return { id, timestamp: ts, signature: `v1,${signWhopPayload(SECRET, id, ts, body)}` };
}

describe("Whop webhook signatures", () => {
  const body = JSON.stringify({ type: "membership.activated", data: { id: "mem_1" } });

  it("accepts a correctly signed delivery", () => {
    assert.deepEqual(verifyWhopSignature(body, signed(body), SECRET, NOW_S), { ok: true });
  });

  it("accepts one valid signature among several (secret rotation)", () => {
    const h = signed(body);
    assert.deepEqual(verifyWhopSignature(body, { ...h, signature: `v1,bm9wZQ== ${h.signature}` }, SECRET, NOW_S), { ok: true });
  });

  it("rejects a changed body, a wrong secret and a forged header", () => {
    const h = signed(body);
    assert.equal(verifyWhopSignature(body.replace("mem_1", "mem_2"), h, SECRET, NOW_S).ok, false);
    assert.equal(verifyWhopSignature(body, h, "ws_other", NOW_S).ok, false);
    assert.equal(verifyWhopSignature(body, { ...h, signature: "v1,AAAA" }, SECRET, NOW_S).ok, false);
    assert.equal(verifyWhopSignature(body, { ...h, signature: h.signature.replace("v1,", "v2,") }, SECRET, NOW_S).ok, false);
  });

  it("rejects missing headers and replays older than five minutes", () => {
    assert.deepEqual(verifyWhopSignature(body, { id: null, timestamp: null, signature: null }, SECRET, NOW_S), { ok: false, reason: "missing_headers" });
    const old = signed(body, "msg_1", String(NOW_S - 301));
    assert.deepEqual(verifyWhopSignature(body, old, SECRET, NOW_S), { ok: false, reason: "stale" });
  });
});

describe("Whop membership events", () => {
  const fallback = new Date("2026-12-03T12:00:00Z");

  it("reads the current API shape", () => {
    const r = parseWhopEvent(
      {
        id: "msg_1",
        type: "membership.activated",
        timestamp: "2026-12-03T10:00:00.000Z",
        data: {
          id: "mem_abc",
          status: "active",
          product: { id: WHOP_PRODUCT_IDS.starter, title: "Zagency Starter" },
          user: { id: "user_1", username: "fadeco", email: "Owner@FadeAndCo.example" },
          member: { id: "mber_1" },
          current_period_end: "2027-01-03T10:00:00.000Z",
          cancel_at_period_end: false,
          manage_url: "https://whop.com/@me/settings/memberships/",
        },
      },
      fallback,
    );
    assert.equal(r.kind, "membership");
    if (r.kind !== "membership") return;
    assert.equal(r.event.plan, "starter");
    assert.equal(r.event.status, "active");
    assert.equal(r.event.email, "owner@fadeandco.example");
    assert.equal(r.event.memberId, "mber_1");
    assert.equal(r.event.occurredAt.toISOString(), "2026-12-03T10:00:00.000Z");
    assert.equal(r.event.currentPeriodEnd?.toISOString(), "2027-01-03T10:00:00.000Z");
    assert.equal(r.event.manageUrl, "https://whop.com/@me/settings/memberships/");
  });

  it("reads older shapes: product_id, a 'valid' flag and unix timestamps", () => {
    const r = parseWhopEvent(
      { action: "membership.went_invalid", data: { id: "mem_x", product_id: WHOP_PRODUCT_IDS.growth, valid: false, email: "a@b.co", renewal_period_end: 1_798_000_000 } },
      fallback,
    );
    assert.equal(r.kind, "membership");
    if (r.kind !== "membership") return;
    assert.equal(r.event.plan, "growth");
    assert.equal(r.event.status, "expired");
    assert.equal(r.event.occurredAt, fallback);
    assert.equal(r.event.currentPeriodEnd?.getTime(), 1_798_000_000_000);
  });

  it("ignores other products on the same Whop account, and non-membership events", () => {
    assert.deepEqual(parseWhopEvent({ type: "membership.activated", data: { id: "mem_1", status: "active", product: { id: "prod_ZAXCEL" } } }, fallback), {
      kind: "ignored",
      reason: "other_product",
    });
    assert.equal(parseWhopEvent({ type: "payment.succeeded", data: { id: "pay_1" } }, fallback).kind, "ignored");
    assert.equal(parseWhopEvent("nonsense", fallback).kind, "ignored");
  });

  it("drops malformed emails and non-Whop manage links", () => {
    const r = parseWhopEvent(
      { type: "membership.updated", data: { id: "mem_1", status: "canceled", product: { id: WHOP_PRODUCT_IDS.complete }, user: { email: "not-an-email" }, manage_url: "https://evil.example/whop.com" } },
      fallback,
    );
    assert.equal(r.kind, "membership");
    if (r.kind !== "membership") return;
    assert.equal(r.event.email, null);
    assert.equal(r.event.manageUrl, null);
  });

  it("parses dates in seconds, milliseconds and ISO", () => {
    assert.equal(toDate(1_700_000_000)?.getTime(), 1_700_000_000_000);
    assert.equal(toDate(1_700_000_000_000)?.getTime(), 1_700_000_000_000);
    assert.equal(toDate("1700000000")?.getTime(), 1_700_000_000_000);
    assert.equal(toDate("garbage"), null);
  });
});

describe("package limits", () => {
  const row = (label: string) => COMPARISON.flatMap((g) => g.rows).find((r) => r.label === label)!;
  const ids = PLANS.map((p) => p.id);

  it("match the comparison table customers see", () => {
    for (const id of ids) {
      assert.equal(PLAN_LIMITS[id].humanHandover, row("Human handover").values[id] === true, `${id}: human handover`);
      assert.equal(PLAN_LIMITS[id].enquiryManagement, row("Customer enquiry management").values[id] === true, `${id}: enquiry management`);
      assert.equal(PLAN_LIMITS[id].websiteChat, row("AI website receptionist").values[id] === true, `${id}: website chat`);
      assert.equal(PLAN_LIMITS[id].reporting, row("Conversation history").values[id] === "With reporting", `${id}: reporting`);
    }
  });

  it("never switch on WhatsApp or phone before they're built", () => {
    for (const id of ids) {
      assert.equal(PLAN_LIMITS[id].whatsapp, row("AI WhatsApp receptionist").values[id] === true, `${id}: WhatsApp`);
      assert.equal(PLAN_LIMITS[id].phone, row("AI phone receptionist").values[id] === true, `${id}: phone`);
    }
  });

  it("only go up from one package to the next", () => {
    const order: PlanId[] = ["starter", "growth", "complete"];
    for (let i = 1; i < order.length; i++) {
      const lo = PLAN_LIMITS[order[i - 1]!];
      const hi = PLAN_LIMITS[order[i]!];
      for (const key of ["websiteChat", "humanHandover", "enquiryManagement", "reporting", "whatsapp", "phone"] as const) {
        assert.ok(!lo[key] || hi[key], `${order[i]} must include ${key} from ${order[i - 1]}`);
      }
      assert.ok(hi.monthlyConversations >= lo.monthlyConversations);
    }
  });

  it("keep shops without a package off the public chat", () => {
    assert.equal(limitsFor(null).websiteChat, false);
    assert.equal(limitsFor(null).humanHandover, false);
  });

  it("map each Whop product to exactly one package", () => {
    const values = Object.values(WHOP_PRODUCT_IDS);
    assert.equal(new Set(values).size, values.length);
    for (const v of values) assert.match(v, /^prod_[A-Za-z0-9]+$/);
    assert.equal(planForWhopProduct(WHOP_PRODUCT_IDS.growth), "growth");
    assert.equal(planForWhopProduct("prod_unknown"), null);
    assert.equal(planForWhopProduct(null), null);
  });

  it("turn database rows into access safely", () => {
    assert.equal(toAccess({ plan_id: "growth", status: "active", can_use_ai: true }).limits.humanHandover, true);
    assert.equal(toAccess({ plan_id: "nonsense", status: "active", can_use_ai: true }).plan, null);
    assert.equal(toAccess({ plan_id: "nonsense", status: "active", can_use_ai: true }).canUseAi, false);
    assert.equal(toAccess(null).limits.websiteChat, false);
    const now = new Date("2026-12-31T12:00:00Z");
    assert.equal(historyCutoff(PLAN_LIMITS.growth, now), null);
    assert.equal(historyCutoff(PLAN_LIMITS.starter, now)?.toISOString(), "2026-12-01T12:00:00.000Z");
  });
});

describe("Starter: no human handover", () => {
  const NOW = () => new Date("2026-12-05T10:30:00Z");
  function setup(script: ConstructorParameters<typeof ScriptedLlm>[0], extra: Partial<ReceptionistDeps> = {}) {
    const store = new MemoryStore();
    const llm = new ScriptedLlm(script);
    const deps: ReceptionistDeps = { llm, store, now: NOW, handover: false, ...extra };
    return { store, llm, ask: (text: string, conversationId?: string | null) => handleCustomerMessage(SHOP, { channel: "web", text, conversationId }, deps) };
  }

  it("asks for a person: gives the shop's direct contact, logs no handover", async () => {
    const { ask, llm, store } = setup(() => json("I can't pass messages on from here, sorry.", { handover: true, handover_reason: "human_requested" }));
    const r = await ask("Can I speak to a real person please?");
    assert.equal(r.handover, null);
    assert.equal(store.handovers.length, 0);
    assert.match(llm.systemPrompt, /can't pass messages to the team from this chat/);
    assert.ok(!/offer to pass the question to the team/.test(llm.systemPrompt));
    assert.match(r.reply, /07700 900123/);
    assert.ok(!/logged|phone number or email to reach you/i.test(r.reply), r.reply);
    const convo = [...store.conversations.values()][0]!;
    assert.equal(convo.escalated, true);
    assert.equal(convo.status, "active");
  });

  it("strips a made-up 'passed it on' or 'someone will be in touch'", async () => {
    const { ask } = setup(() =>
      json("Sorry about that. I've passed this on to the team. Someone will be in touch soon.", { handover: true, handover_reason: "complaint" }),
    );
    const r = await ask("My cut yesterday was awful, I want to complain");
    assert.ok(!/passed this on|be in touch|logged/i.test(r.reply), r.reply);
    assert.match(r.reply, /Sorry about that\./);
    assert.match(r.reply, /To speak to Sam at Fade & Co Barbers, please call 07700 900123/);
    assert.ok(r.violations.includes("notification_claim"));
  });

  it("keeps an honest 'I can't pass this on' sentence", () => {
    const r = applyGuards("I can't pass this on to the team from here, but you can call 07700 900123.", SHOP, { notified: false, logged: false });
    assert.deepEqual(r.violations, []);
  });

  it("still escalates complaints the model misses, without claiming anything", async () => {
    const { ask, store } = setup(() => json("Sorry to hear that!"));
    const r = await ask("I want a refund, the fade was uneven");
    assert.equal(store.handovers.length, 0);
    assert.match(r.reply, /07700 900123/);
  });

  it("AI down: falls back to the booking link and phone without saying anything was logged", async () => {
    const { ask, store } = setup(() => new Error("down"));
    const r = await ask("Can I talk to someone?");
    assert.equal(store.handovers.length, 0);
    assert.ok(!/logged/i.test(r.reply), r.reply);
    assert.match(r.reply, /0113 496 0123/);
  });

  it("with handover on (Growth), the same message still creates a handover", async () => {
    const { ask, store } = setup(() => json("Of course.", { handover: true, handover_reason: "human_requested" }), { handover: true });
    const r = await ask("Can I speak to a person?");
    assert.ok(r.handover);
    assert.equal(store.handovers.length, 1);
  });
});
