import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  areaAllowed,
  canStartConversation,
  lockedHrefs,
  SUBSCRIPTION_STATUSES,
  toAccess,
  trialAllowance,
  withDevBypass,
  type DashboardArea,
} from "../src/lib/billing/access";
import { devBypassEnabled } from "../src/lib/billing/dev-bypass";
import { formatMoney } from "../src/lib/billing/history";
import { billingEventArgs, whopPaymentArgs, type BillingEvent } from "../src/lib/billing/service";
import { parseWhopEvent, toMinorUnits } from "../src/lib/billing/whop";
import { PLAN_LIMITS, TRIAL_LIMITS, WHOP_PRODUCT_IDS } from "../src/lib/pricing";
import { endOfDayInLondon } from "../src/lib/time";

const row = (over: Record<string, unknown> = {}) => ({
  business_id: "b1",
  plan_id: "growth",
  status: "active",
  stored_status: "active",
  billing_provider: "whop",
  complimentary: false,
  suspended: false,
  can_use_ai: true,
  trial_end: null,
  current_period_start: null,
  current_period_end: "2027-01-05T10:00:00Z",
  cancel_at_period_end: false,
  trial_conversations_used: null,
  ...over,
});

describe("access from the database", () => {
  it("1. a new shop is onboarding with no AI", () => {
    const a = toAccess(row({ plan_id: null, status: "onboarding", billing_provider: "none", can_use_ai: false }));
    assert.equal(a.status, "onboarding");
    assert.equal(a.canUseAi, false);
    assert.equal(a.limits.websiteChat, false);
    assert.deepEqual(canStartConversation(a), { ok: false, reason: "no_access" });
  });

  it("2. trusts the database's answer, never a plan on its own", () => {
    // A plan with can_use_ai false (expired, past due, suspended) gives nothing.
    for (const status of ["past_due", "expired"]) {
      const a = toAccess(row({ status, can_use_ai: false }));
      assert.equal(a.canUseAi, false, status);
      assert.equal(a.limits.websiteChat, false, status);
      assert.equal(a.limits.humanHandover, false, status);
    }
    assert.equal(toAccess(row({ suspended: true, can_use_ai: false })).canUseAi, false);
    // An unknown status is treated as onboarding.
    assert.equal(toAccess(row({ status: "superuser" })).status, "onboarding");
  });

  it("3. a live shop gets every feature, whatever its plan row says", () => {
    const a = toAccess(row());
    assert.equal(a.canUseAi, true);
    assert.deepEqual(a.limits, PLAN_LIMITS.complete);
    assert.equal(a.periodEnd?.toISOString(), "2027-01-05T10:00:00.000Z");
  });

  it("4. a cancelled shop keeps its features while the database says it has access", () => {
    const a = toAccess(row({ status: "cancelled", cancel_at_period_end: true }));
    assert.equal(a.canUseAi, true);
    assert.equal(a.cancelAtPeriodEnd, true);
  });

  it("5. a trial stops starting new conversations at its limit", () => {
    const allowance = trialAllowance("growth");
    assert.equal(allowance, Math.min(TRIAL_LIMITS.maxConversations, PLAN_LIMITS.growth.monthlyConversations));
    const under = toAccess(row({ status: "trialing", trial_end: "2026-12-20T00:00:00Z", trial_conversations_used: allowance - 1 }));
    assert.deepEqual(canStartConversation(under), { ok: true });
    const at = toAccess(row({ status: "trialing", trial_end: "2026-12-20T00:00:00Z", trial_conversations_used: allowance }));
    assert.deepEqual(canStartConversation(at), { ok: false, reason: "trial_limit" });
    assert.equal(trialAllowance(null), 0);
  });
});

describe("dashboard areas by status", () => {
  const always: DashboardArea[] = ["overview", "business", "package"];

  it("keeps billing, subscription details and account details open for every status", () => {
    for (const status of SUBSCRIPTION_STATUSES) {
      for (const area of always) assert.ok(areaAllowed({ status, devBypass: false }, area), `${status}: ${area}`);
    }
  });

  it("lets a new shop set up but not see conversations", () => {
    const a = { status: "onboarding" as const, devBypass: false };
    for (const area of ["services", "faqs", "ai_settings"] as DashboardArea[]) assert.ok(areaAllowed(a, area), area);
    assert.equal(areaAllowed(a, "conversations"), false);
    assert.equal(areaAllowed(a, "handovers"), false);
  });

  it("opens everything for trialing, active and cancelled shops", () => {
    for (const status of ["trialing", "active", "cancelled"] as const) {
      assert.deepEqual(lockedHrefs({ status, devBypass: false }), [], status);
    }
  });

  it("limits past-due and expired shops to billing and account pages", () => {
    for (const status of ["past_due", "expired"] as const) {
      for (const area of ["services", "faqs", "ai_settings", "conversations", "handovers"] as DashboardArea[]) {
        assert.equal(areaAllowed({ status, devBypass: false }, area), false, `${status}: ${area}`);
      }
    }
  });
});

describe("development bypass", () => {
  it("is off unless explicitly switched on", () => {
    assert.equal(devBypassEnabled({ NODE_ENV: "development" }), false);
    assert.equal(devBypassEnabled({ NODE_ENV: "development", ZAGENCY_DEV_BYPASS: "false" }), false);
  });

  it("never works in production, however it's set", () => {
    assert.equal(devBypassEnabled({ ZAGENCY_DEV_BYPASS: "true", VERCEL_ENV: "production", NODE_ENV: "production" }), false);
    assert.equal(devBypassEnabled({ ZAGENCY_DEV_BYPASS: "true", VERCEL_ENV: "production", NODE_ENV: "development" }), false);
    assert.equal(devBypassEnabled({ ZAGENCY_DEV_BYPASS: "true", NODE_ENV: "production" }), false);
  });

  it("works in local development and Vercel previews", () => {
    assert.equal(devBypassEnabled({ ZAGENCY_DEV_BYPASS: "true", NODE_ENV: "development" }), true);
    assert.equal(devBypassEnabled({ ZAGENCY_DEV_BYPASS: "true", VERCEL_ENV: "preview", NODE_ENV: "production" }), true);
  });

  it("gives every feature without changing the stored status", () => {
    const a = withDevBypass(toAccess(row({ plan_id: null, status: "expired", can_use_ai: false })));
    assert.equal(a.canUseAi, true);
    assert.equal(a.devBypass, true);
    assert.equal(a.status, "expired");
    assert.deepEqual(a.limits, PLAN_LIMITS.complete);
    assert.deepEqual(lockedHrefs(a), []);
  });
});

describe("Whop payment events", () => {
  const fallback = new Date("2026-12-03T12:00:00Z");

  it("reads a successful renewal on the current API", () => {
    const r = parseWhopEvent(
      {
        type: "payment.succeeded",
        timestamp: "2026-12-04T09:00:00Z",
        data: {
          id: "pay_123",
          membership_id: "mem_9",
          product_id: WHOP_PRODUCT_IDS.growth,
          total: { amount: "149.00", currency: "gbp", decimals: 2 },
          currency: "gbp",
          billing_reason: "subscription_cycle",
          paid_at: "2026-12-04T08:59:00Z",
        },
      },
      fallback,
    );
    assert.equal(r.kind, "payment");
    if (r.kind !== "payment") return;
    assert.equal(r.event.succeeded, true);
    assert.equal(r.event.plan, "growth");
    assert.equal(r.event.membershipId, "mem_9");
    assert.equal(r.event.amountPence, 14900);
    assert.equal(r.event.currency, "GBP");
    assert.equal(r.event.billingReason, "subscription_cycle");
    assert.equal(r.event.occurredAt.toISOString(), "2026-12-04T09:00:00.000Z");
  });

  it("reads a failed payment on the older API", () => {
    const r = parseWhopEvent(
      { action: "payment.failed", data: { id: "pay_9", membership: { id: "mem_1" }, product: { id: WHOP_PRODUCT_IDS.starter }, final_amount: 99, currency: "gbp" } },
      fallback,
    );
    assert.equal(r.kind, "payment");
    if (r.kind !== "payment") return;
    assert.equal(r.event.succeeded, false);
    assert.equal(r.event.amountPence, 9900);
    assert.equal(r.event.occurredAt.toISOString(), fallback.toISOString());
  });

  it("ignores other products, one-off charges and other payment events", () => {
    assert.equal(parseWhopEvent({ type: "payment.succeeded", data: { id: "pay_1", membership_id: "mem_1", product_id: "prod_other" } }, fallback).kind, "ignored");
    assert.equal(parseWhopEvent({ type: "payment.succeeded", data: { id: "pay_1", product_id: WHOP_PRODUCT_IDS.growth } }, fallback).kind, "ignored");
    assert.equal(parseWhopEvent({ type: "payment.pending", data: { id: "pay_1", membership_id: "mem_1", product_id: WHOP_PRODUCT_IDS.growth } }, fallback).kind, "ignored");
  });

  it("reads amounts in the shapes Whop sends", () => {
    assert.equal(toMinorUnits("99.00"), 9900);
    assert.equal(toMinorUnits(149), 14900);
    assert.equal(toMinorUnits({ amount: "0.00" }), 0);
    assert.equal(toMinorUnits("-5"), null);
    assert.equal(toMinorUnits("lots"), null);
    assert.equal(toMinorUnits(undefined), null);
  });
});

describe("Whop refunds and disputes", () => {
  const fallback = new Date("2026-12-03T12:00:00Z");
  it("reads a refund with its payment", () => {
    const r = parseWhopEvent({ type: "refund.created", data: { id: "re_1", status: "pending", amount: 99, currency: "gbp", payment: { id: "pay_1" } } }, fallback);
    assert.equal(r.kind, "adjustment");
    if (r.kind !== "adjustment") return;
    assert.equal(r.event.kind, "refund");
    assert.equal(r.event.paymentId, "pay_1");
    assert.equal(r.event.amountPence, 9900);
    assert.equal(r.event.currency, "GBP");
  });
  it("reads a dispute", () => {
    const r = parseWhopEvent({ type: "dispute.updated", data: { id: "dp_1", status: "won", payment_id: "pay_2", amount: "149.00" } }, fallback);
    assert.equal(r.kind === "adjustment" && r.event.kind, "dispute");
  });
  it("ignores ones it can't link to a payment", () => {
    assert.equal(parseWhopEvent({ type: "refund.created", data: { id: "re_2" } }, fallback).kind, "ignored");
  });
});

describe("subscription service layer", () => {
  it("passes a normalised provider event to the database unchanged", () => {
    const e: BillingEvent = {
      provider: "stripe",
      eventId: "evt_1",
      type: "invoice.paid",
      occurredAt: new Date("2026-12-04T10:00:00Z"),
      businessId: "11111111-1111-4111-8111-111111111111",
      subscription: {
        status: "active",
        plan: "complete",
        customerId: "cus_1",
        subscriptionId: "sub_1",
        periodStart: new Date("2026-12-04T10:00:00Z"),
        periodEnd: new Date("2027-01-04T10:00:00Z"),
        trialEnd: null,
        cancelAtPeriodEnd: false,
      },
      payment: { id: "in_1", succeeded: true, amountPence: 19900, currency: "GBP" },
    };
    const args = billingEventArgs(e);
    assert.equal(args.p_status, "active");
    assert.equal(args.p_plan, "complete");
    assert.equal(args.p_period_end, "2027-01-04T10:00:00.000Z");
    assert.equal(args.p_payment_succeeded, true);
    assert.equal(args.p_amount_pence, 19900);
    const paymentOnly = billingEventArgs({ ...e, subscription: null });
    assert.equal(paymentOnly.p_status, null);
    assert.equal(paymentOnly.p_payment_id, "in_1");
  });

  it("sends Whop payments with their membership", () => {
    const args = whopPaymentArgs("msg_1", {
      type: "payment.failed",
      occurredAt: new Date("2026-12-04T10:00:00Z"),
      paymentId: "pay_1",
      membershipId: "mem_1",
      productId: WHOP_PRODUCT_IDS.starter,
      plan: "starter",
      succeeded: false,
      amountPence: 9900,
      currency: "GBP",
      billingReason: "subscription_cycle",
    });
    assert.equal(args.p_webhook_id, "msg_1");
    assert.equal(args.p_membership_id, "mem_1");
    assert.equal(args.p_succeeded, false);
  });
});

describe("dates and money", () => {
  it("ends a chosen day at midnight UK time, in winter and summer", () => {
    assert.equal(endOfDayInLondon("2026-12-18")?.toISOString(), "2026-12-18T23:59:59.000Z");
    assert.equal(endOfDayInLondon("2027-06-18")?.toISOString(), "2027-06-18T22:59:59.000Z");
    assert.equal(endOfDayInLondon("2026-02-30"), null);
    assert.equal(endOfDayInLondon("tomorrow"), null);
  });

  it("formats billing amounts", () => {
    assert.equal(formatMoney(9900, "GBP"), "£99.00");
    assert.equal(formatMoney(null, "GBP"), null);
  });
});
