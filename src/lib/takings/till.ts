import type { SupabaseClient } from "@supabase/supabase-js";
import { COUNTRIES, isCountry, type CountryCode } from "../knowledge/country";
import { dayBounds, todayIn } from "./day";
import { hashTillToken, isTillToken } from "./token";
import { guessServiceIcon, isServiceIcon, type ServiceIconKind } from "./service-icons";
import { parseServiceNames, type ServiceNames } from "../i18n/service-names";

/** How long a barber can undo a payment from the till. After that only the owner can cancel it. */
export const UNDO_WINDOW_MS = 2 * 60 * 1000;
export const MAX_AMOUNT = 100_000;

export interface TillService {
  id: string;
  name: string;
  /** The name in each till language; the till falls back to `name`. */
  names: ServiceNames;
  icon: ServiceIconKind;
  price: number | null;
  priceFrom: boolean;
}

export interface TillBarber {
  id: string;
  name: string;
  commission: number | null;
}

export interface TillContext {
  deviceId: string;
  businessId: string;
  slug: string;
  shopName: string;
  country: CountryCode;
  timeZone: string;
  services: TillService[];
  barbers: TillBarber[];
}

/** The shop behind a till link, or null if the link is wrong, revoked or the shop is suspended. */
export async function loadTill(db: SupabaseClient, token: unknown): Promise<TillContext | null> {
  if (!isTillToken(token)) return null;
  const device = await db
    .from("till_devices")
    .select("id, business_id, revoked_at")
    .eq("token_hash", hashTillToken(token))
    .maybeSingle();
  const d = device.data as { id: string; business_id: string; revoked_at: string | null } | null;
  if (device.error || !d || d.revoked_at) return null;

  const [shop, services, staff] = await Promise.all([
    db.from("businesses").select("slug, business_name, country, suspended").eq("id", d.business_id).maybeSingle(),
    db.from("services").select("id, service_name, price, price_from, icon, name_i18n").eq("business_id", d.business_id).order("sort_order").order("created_at"),
    db.from("staff").select("id, name, commission_percent").eq("business_id", d.business_id).order("created_at"),
  ]);
  const s = shop.data as { slug: string; business_name: string; country: string | null; suspended: boolean } | null;
  if (!s || s.suspended) return null;
  const country = isCountry(s.country) ? s.country : "GB";
  return {
    deviceId: d.id,
    businessId: d.business_id,
    slug: s.slug,
    shopName: s.business_name,
    country,
    timeZone: COUNTRIES[country].timeZone,
    services: ((services.data ?? []) as { id: string; service_name: string; price: number | string | null; price_from: boolean; icon?: string | null; name_i18n?: unknown }[]).map((x) => ({
      id: x.id,
      name: x.service_name,
      names: parseServiceNames(x.name_i18n),
      icon: isServiceIcon(x.icon) ? x.icon : guessServiceIcon(x.service_name),
      price: x.price === null ? null : Number(x.price),
      priceFrom: x.price_from,
    })),
    barbers: ((staff.data ?? []) as { id: string; name: string; commission_percent: number | string | null }[]).map((x) => ({
      id: x.id,
      name: x.name,
      commission: x.commission_percent === null ? null : Number(x.commission_percent),
    })),
  };
}

export interface PaymentInput {
  barberId: string | null;
  serviceId: string | null;
  /** Needed for "Other" and for services without a fixed price; ignored for fixed-price services. */
  amount: number | null;
  method: "cash" | "card";
}

export function parsePaymentInput(body: unknown): { ok: true; value: PaymentInput } | { ok: false; error: string } {
  const b = (body ?? {}) as Record<string, unknown>;
  const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  const barberId = b.barberId === null || b.barberId === undefined ? null : String(b.barberId);
  const serviceId = b.serviceId === null || b.serviceId === undefined ? null : String(b.serviceId);
  if (barberId !== null && !uuid.test(barberId)) return { ok: false, error: "Unknown barber." };
  if (serviceId !== null && !uuid.test(serviceId)) return { ok: false, error: "Unknown service." };
  if (b.method !== "cash" && b.method !== "card") return { ok: false, error: "Choose cash or card." };
  let amount: number | null = null;
  if (b.amount !== null && b.amount !== undefined && b.amount !== "") {
    amount = Number(b.amount);
    if (!Number.isFinite(amount) || amount <= 0 || amount > MAX_AMOUNT || Math.round(amount * 100) !== amount * 100) {
      return { ok: false, error: "Enter an amount, for example 50 or 47.50." };
    }
  }
  return { ok: true, value: { barberId, serviceId, amount, method: b.method } };
}

/** Records one payment. The price of a fixed-price service always comes from the shop's own list. */
export async function recordPayment(db: SupabaseClient, till: TillContext, input: PaymentInput): Promise<{ ok: true; id: string; amount: number; service: string } | { ok: false; error: string }> {
  const barber = input.barberId ? till.barbers.find((b) => b.id === input.barberId) : null;
  if (input.barberId && !barber) return { ok: false, error: "Unknown barber." };
  const service = input.serviceId ? till.services.find((s) => s.id === input.serviceId) : null;
  if (input.serviceId && !service) return { ok: false, error: "Unknown service." };

  const fixed = service && service.price !== null && !service.priceFrom ? service.price : null;
  const amount = fixed ?? input.amount;
  if (amount === null || amount <= 0) return { ok: false, error: "Enter an amount, for example 50 or 47.50." };
  if (service?.priceFrom && service.price !== null && amount < service.price) return { ok: false, error: "That's below the starting price." };

  const { data, error } = await db
    .from("payments")
    .insert({
      business_id: till.businessId,
      device_id: till.deviceId,
      staff_id: barber?.id ?? null,
      staff_name: barber?.name ?? null,
      service_id: service?.id ?? null,
      service_name: service?.name ?? "Other",
      amount,
      method: input.method,
    })
    .select("id")
    .single();
  if (error || !data) return { ok: false, error: "Couldn't save the payment. Try again." };
  await db.from("till_devices").update({ last_used_at: new Date().toISOString() }).eq("id", till.deviceId);
  return { ok: true, id: (data as { id: string }).id, amount, service: service?.name ?? "Other" };
}

/** Undo from the till: only this device's own payment, only within the undo window, and it stays on record. */
export async function undoPayment(db: SupabaseClient, till: TillContext, paymentId: unknown, now: Date = new Date()): Promise<boolean> {
  if (typeof paymentId !== "string" || !/^[0-9a-f-]{36}$/i.test(paymentId)) return false;
  const since = new Date(now.getTime() - UNDO_WINDOW_MS).toISOString();
  const { data, error } = await db
    .from("payments")
    .update({ voided_at: now.toISOString(), voided_by: "till", void_reason: "Undone on the till" })
    .eq("id", paymentId)
    .eq("device_id", till.deviceId)
    .is("voided_at", null)
    .gte("created_at", since)
    .select("id");
  return !error && Array.isArray(data) && data.length === 1;
}

/** Today's count and takings per barber, for the till screen. */
export async function todayByBarber(db: SupabaseClient, till: TillContext, now: Date = new Date()): Promise<Record<string, { customers: number; total: number }>> {
  const { start, end } = dayBounds(todayIn(till.timeZone, now), till.timeZone);
  const { data } = await db
    .from("payments")
    .select("staff_id, amount")
    .eq("business_id", till.businessId)
    .is("voided_at", null)
    .gte("created_at", start.toISOString())
    .lt("created_at", end.toISOString());
  const out: Record<string, { customers: number; total: number }> = {};
  for (const p of (data ?? []) as { staff_id: string | null; amount: number | string }[]) {
    const key = p.staff_id ?? "none";
    const cur = out[key] ?? { customers: 0, total: 0 };
    cur.customers += 1;
    cur.total = Math.round((cur.total + Number(p.amount)) * 100) / 100;
    out[key] = cur;
  }
  return out;
}
