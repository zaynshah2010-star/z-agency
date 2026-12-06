import { BRAND } from "../brand";

/** Wording for subscription and billing history, shared by the Package page and Super Admin. */
export const EVENT_LABELS: Record<string, string> = {
  created: "Account created",
  trial_started: "Trial started",
  trial_extended: "Trial changed",
  activated: "Subscription started",
  reactivated: "Payment recovered, subscription active again",
  renewed: "Renewed",
  plan_changed: "Package changed",
  past_due: "Payment failed, receptionist paused",
  cancellation_scheduled: "Cancelled, active until the end of the period",
  cancellation_withdrawn: "Cancellation withdrawn",
  expired: "Subscription ended",
  updated: "Subscription updated",
  payment_succeeded: "Payment received",
  payment_failed: "Payment failed",
  complimentary_granted: "Complimentary access given",
  access_revoked: `Access ended by ${BRAND.name}`,
  suspended: "Account paused",
  unsuspended: "Account reactivated",
  provider_update_skipped: "Provider update not applied",
  refunded: "Refund",
  disputed: "Payment disputed",
};

export function eventLabel(type: string): string {
  return EVENT_LABELS[type] ?? type.replace(/_/g, " ");
}

/** "£99.00" from 9900 and "GBP". */
export function formatMoney(amountMinor: number | null, currency: string | null): string | null {
  if (amountMinor === null || amountMinor === undefined) return null;
  const code = currency && /^[A-Z]{3}$/.test(currency) ? currency : "GBP";
  try {
    return new Intl.NumberFormat("en-GB", { style: "currency", currency: code }).format(amountMinor / 100);
  } catch {
    return `${(amountMinor / 100).toFixed(2)} ${code}`;
  }
}

export const PROVIDER_LABEL: Record<string, string> = {
  none: "None",
  manual: `Set by ${BRAND.name}`,
  whop: "Whop",
  stripe: "Stripe",
};
