import { randomUUID } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { complianceCheck, reportInvoice, requestComplianceCsid, requestProductionCsid, type Csid, type ZatcaResult } from "./api";
import { certFromToken } from "./cert";
import { buildCsr, loadKey, newKey, type ZatcaEnv } from "./csr";
import { FIRST_PIH, signInvoice, type InvoiceInput, type Seller } from "./invoice";
import { canSeal, seal, unseal } from "./secret";

export interface ZatcaProfile extends Seller {
  businessId: string;
}

type ProfileRow = {
  business_id: string;
  legal_name: string;
  vat_number: string;
  cr_number: string;
  street: string;
  building: string;
  district: string;
  city: string;
  postal_code: string;
};

const toSeller = (p: ProfileRow): Seller => ({
  name: p.legal_name,
  vatNumber: p.vat_number,
  crNumber: p.cr_number,
  street: p.street,
  building: p.building,
  district: p.district,
  city: p.city,
  postalCode: p.postal_code,
});

/** What ZATCA said, short enough to show an owner. */
export function zatcaMessage(r: ZatcaResult): string {
  const b = r.body as { errors?: { message?: string }[]; validationResults?: { errorMessages?: { message?: string }[] }; message?: string } | null;
  const msgs = [...(b?.errors ?? []), ...(b?.validationResults?.errorMessages ?? [])].map((e) => e.message).filter(Boolean);
  return (msgs.join(" ") || b?.message || `ZATCA answered ${r.status}.`).slice(0, 500);
}

const ok = (r: ZatcaResult) => r.status === 200 || r.status === 202;

/**
 * Registers the shop with ZATCA: new key, CSR, compliance CSID from the owner's OTP, the three compliance
 * documents ZATCA asks for (invoice, credit note, debit note), then the production CSID.
 */
export async function connectShop(db: SupabaseClient, businessId: string, otp: string, env: ZatcaEnv): Promise<{ ok: true } | { ok: false; error: string }> {
  if (!canSeal()) return { ok: false, error: "ZATCA isn't switched on for Zagency yet (ZATCA_SECRET_KEY missing). Ask Zagency support." };
  if (!/^[0-9]{6}$/.test(otp)) return { ok: false, error: "The one-time code is 6 digits." };
  const { data: profile } = await db.from("zatca_profiles").select("*").eq("business_id", businessId).maybeSingle();
  if (!profile) return { ok: false, error: "Save your ZATCA details first." };
  const seller = toSeller(profile as ProfileRow);

  const { privateKey, privatePem } = newKey();
  const csr = buildCsr(privateKey, {
    env,
    vatNumber: seller.vatNumber,
    organization: seller.name,
    unit: seller.city,
    commonName: `Zagency-${businessId.slice(0, 8)}`,
    serial: `1-Zagency|2-1.0|3-${businessId}`,
    address: `${seller.building} ${seller.street}, ${seller.city}`.slice(0, 120),
    category: "Barbershop",
  });
  const c = await requestComplianceCsid(env, csr, otp);
  if (!ok(c) || !c.body?.binarySecurityToken) return { ok: false, error: zatcaMessage(c) };
  const compliance = c.body as unknown as Csid;
  const cert = certFromToken(compliance.binarySecurityToken);

  let previousHash = FIRST_PIH;
  const kinds = ["invoice", "credit", "debit"] as const;
  for (let n = 1; n <= kinds.length; n++) {
    const kind = kinds[n - 1];
    const input: InvoiceInput = {
      seller,
      number: `CHECK-${n}`,
      uuid: randomUUID(),
      counter: n,
      previousHash,
      issuedAt: new Date(),
      lines: [{ name: "Compliance check", priceInclVat: 1.15 }],
      method: "cash",
      kind,
      original: kind === "invoice" ? undefined : "CHECK-1",
      reason: kind === "invoice" ? undefined : "Compliance check",
    };
    const signed = signInvoice(input, privateKey, cert);
    const r = await complianceCheck(env, compliance, { hash: signed.hash, uuid: input.uuid, xml: signed.xml });
    if (!ok(r)) return { ok: false, error: `ZATCA's check failed: ${zatcaMessage(r)}` };
    previousHash = signed.hash;
  }

  const p = await requestProductionCsid(env, compliance);
  if (!ok(p) || !p.body?.binarySecurityToken) return { ok: false, error: zatcaMessage(p) };
  const prod = p.body as unknown as Csid;
  certFromToken(prod.binarySecurityToken); // must parse

  // Connecting again (new certificate) carries on the shop's receipt numbering and hash chain.
  const { data: existing } = await db.from("zatca_units").select("next_counter, last_hash").eq("business_id", businessId).maybeSingle();
  const prev = existing as { next_counter: number; last_hash: string } | null;
  const { error } = await db.from("zatca_units").upsert({
    business_id: businessId,
    env,
    private_key_sealed: seal(privatePem),
    csid_token: prod.binarySecurityToken,
    csid_secret_sealed: seal(prod.secret),
    next_counter: prev?.next_counter ?? 1,
    last_hash: prev?.last_hash ?? FIRST_PIH,
    lease_until: null,
    connected_at: new Date().toISOString(),
  });
  if (error) return { ok: false, error: "Couldn't save the connection. Try again." };
  return { ok: true };
}

type Unit = { business_id: string; env: ZatcaEnv; private_key_sealed: string; csid_token: string; csid_secret_sealed: string; next_counter: number; last_hash: string; connected_at: string };
type Payment = { id: string; service_name: string; amount: number | string; method: "cash" | "card"; created_at: string; voided_at: string | null; void_reason: string | null };

/** Receipt numbers shown to customers. */
export const receiptNumber = (counter: number) => `ZG-${String(counter).padStart(6, "0")}`;

/**
 * Makes the ZATCA documents a shop owes, in order: a receipt for every payment since it connected,
 * and a credit note for every receipted payment that was then cancelled. Then reports anything pending.
 * One worker per shop at a time (lease), so the counter and previous-hash chain never fork.
 */
export async function processShop(db: SupabaseClient, businessId: string, limit = 50): Promise<{ issued: number; reported: number }> {
  const { data: unitRow } = await db.from("zatca_units").select("*").eq("business_id", businessId).maybeSingle();
  if (!unitRow) return { issued: 0, reported: 0 };
  const { data: leased } = await db.rpc("zatca_take_lease", { p_business: businessId, p_seconds: 120 });
  if (!leased) return { issued: 0, reported: 0 };
  let issued = 0;
  let reported = 0;
  try {
    const unit = unitRow as Unit;
    const { data: profile } = await db.from("zatca_profiles").select("*").eq("business_id", businessId).maybeSingle();
    if (!profile) return { issued, reported };
    const seller = toSeller(profile as ProfileRow);
    const key = loadKey(unseal(unit.private_key_sealed));
    const cert = certFromToken(unit.csid_token);
    let counter = unit.next_counter;
    let previousHash = unit.last_hash;

    // Payments since connecting that have no receipt yet.
    const { data: done } = await db.from("zatca_documents").select("payment_id, kind, number").eq("business_id", businessId).not("payment_id", "is", null);
    const docs = (done ?? []) as { payment_id: string; kind: string; number: string }[];
    const hasInvoice = new Map(docs.filter((d) => d.kind === "invoice").map((d) => [d.payment_id, d.number]));
    const hasCredit = new Set(docs.filter((d) => d.kind === "credit").map((d) => d.payment_id));
    const { data: pays } = await db
      .from("payments")
      .select("id, service_name, amount, method, created_at, voided_at, void_reason")
      .eq("business_id", businessId)
      .gte("created_at", unit.connected_at)
      .order("created_at", { ascending: true })
      .limit(500);

    const work: { payment: Payment; kind: "invoice" | "credit" }[] = [];
    for (const p of (pays ?? []) as Payment[]) {
      // A payment undone before it got a receipt never needs one.
      if (!hasInvoice.has(p.id) && !p.voided_at) work.push({ payment: p, kind: "invoice" });
      if (p.voided_at && hasInvoice.has(p.id) && !hasCredit.has(p.id)) work.push({ payment: p, kind: "credit" });
    }

    for (const w of work.slice(0, limit)) {
      const kind = w.kind;
      const input: InvoiceInput = {
        seller,
        number: kind === "invoice" ? receiptNumber(counter) : `${receiptNumber(counter)}-C`,
        uuid: randomUUID(),
        counter,
        previousHash,
        issuedAt: kind === "invoice" ? new Date(w.payment.created_at) : new Date(w.payment.voided_at ?? Date.now()),
        lines: [{ name: w.payment.service_name, priceInclVat: Number(w.payment.amount) }],
        method: w.payment.method,
        kind,
        original: kind === "credit" ? hasInvoice.get(w.payment.id) : undefined,
        reason: kind === "credit" ? (w.payment.void_reason ?? "Payment cancelled").slice(0, 200) : undefined,
      };
      const signed = signInvoice(input, key, cert);
      const { error } = await db.from("zatca_documents").insert({
        business_id: businessId,
        payment_id: w.payment.id,
        kind,
        env: unit.env,
        counter,
        uuid: input.uuid,
        number: input.number,
        hash: signed.hash,
        previous_hash: previousHash,
        xml: signed.xml,
        qr: signed.qr,
        total: signed.totals.total,
        vat: signed.totals.vat,
        issued_at: input.issuedAt.toISOString(),
      });
      if (error) break;
      if (kind === "invoice") hasInvoice.set(w.payment.id, input.number);
      counter += 1;
      previousHash = signed.hash;
      issued += 1;
      await db.from("zatca_units").update({ next_counter: counter, last_hash: previousHash }).eq("business_id", businessId);
    }

    // Report everything still pending, oldest first.
    const { data: pending } = await db
      .from("zatca_documents")
      .select("id, uuid, hash, xml, attempts")
      .eq("business_id", businessId)
      .eq("status", "pending")
      .order("counter", { ascending: true })
      .limit(limit);
    const csid: Csid = { binarySecurityToken: unit.csid_token, secret: unseal(unit.csid_secret_sealed) };
    for (const d of (pending ?? []) as { id: string; uuid: string; hash: string; xml: string; attempts: number }[]) {
      let r: ZatcaResult;
      try {
        r = await reportInvoice(unit.env, csid, { hash: d.hash, uuid: d.uuid, xml: d.xml });
      } catch (e) {
        await db.from("zatca_documents").update({ attempts: d.attempts + 1, last_error: String(e).slice(0, 500) }).eq("id", d.id);
        break; // offline: try again later, in order
      }
      if (ok(r)) {
        await db.from("zatca_documents").update({ status: "reported", reported_at: new Date().toISOString(), attempts: d.attempts + 1, last_error: null }).eq("id", d.id);
        reported += 1;
      } else if (r.status === 400) {
        await db.from("zatca_documents").update({ status: "rejected", attempts: d.attempts + 1, last_error: zatcaMessage(r) }).eq("id", d.id);
      } else {
        await db.from("zatca_documents").update({ attempts: d.attempts + 1, last_error: zatcaMessage(r) }).eq("id", d.id);
        break;
      }
    }
  } finally {
    await db.rpc("zatca_release_lease", { p_business: businessId });
  }
  return { issued, reported };
}

/** For the nightly cleanup: every connected shop. */
export async function processAllShops(db: SupabaseClient): Promise<number> {
  const { data } = await db.from("zatca_units").select("business_id");
  let n = 0;
  for (const u of (data ?? []) as { business_id: string }[]) {
    const r = await processShop(db, u.business_id, 200);
    n += r.reported;
  }
  return n;
}
