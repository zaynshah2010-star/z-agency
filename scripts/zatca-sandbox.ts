/**
 * Runs the whole ZATCA flow against ZATCA's public developer sandbox (no real shop, no real money):
 * new key → CSR → compliance CSID (sandbox OTP) → compliance check of two invoices → production CSID → report.
 * Usage: npx tsx scripts/zatca-sandbox.ts
 */
import { randomUUID } from "node:crypto";
import { complianceCheck, reportInvoice, requestComplianceCsid, requestProductionCsid, type Csid } from "../src/lib/zatca/api";
import { certFromToken } from "../src/lib/zatca/cert";
import { buildCsr, newKey } from "../src/lib/zatca/csr";
import { FIRST_PIH, signInvoice, type InvoiceInput } from "../src/lib/zatca/invoice";

const env = "sandbox" as const;
const show = (label: string, r: { status: number; body: unknown; text: string }) =>
  console.log(`\n=== ${label}: HTTP ${r.status}\n${r.body ? JSON.stringify(r.body, null, 2) : r.text.slice(0, 2000)}`);

async function main() {
  const { privateKey } = newKey();
  const vatNumber = "399999999900003";
  const csr = buildCsr(privateKey, {
    env,
    vatNumber,
    organization: "Zagency Test Barbershop",
    unit: "Riyadh Branch",
    commonName: "Zagency-till-test",
    serial: `1-Zagency|2-1.0|3-${randomUUID()}`,
    address: "Riyadh",
    category: "Barbershop",
  });
  const c = await requestComplianceCsid(env, csr, "123345");
  show("compliance CSID", { ...c, body: c.body ? { ...c.body, binarySecurityToken: "(hidden)", secret: "(hidden)" } : null });
  if (c.status !== 200 || !c.body) process.exit(1);
  const csid = c.body as unknown as Csid;
  const cert = certFromToken(csid.binarySecurityToken);
  console.log("certificate issuer:", cert.issuer, "serial:", cert.serial);

  const seller = {
    name: "Zagency Test Barbershop",
    vatNumber,
    crNumber: "1010010000",
    street: "King Fahd Road",
    building: "1234",
    district: "Al Olaya",
    city: "Riyadh",
    postalCode: "12211",
  };
  let previousHash = FIRST_PIH;
  // ZATCA's compliance step for simplified-only devices: an invoice, a credit note and a debit note.
  const kinds = ["invoice", "credit", "debit"] as const;
  for (let n = 1; n <= kinds.length; n++) {
    const kind = kinds[n - 1];
    const input: InvoiceInput = {
      seller,
      number: `ZG-TEST-${n}`,
      uuid: randomUUID(),
      counter: n,
      previousHash,
      issuedAt: new Date(),
      lines: [{ name: "Skin fade", priceInclVat: 50 }],
      method: "card",
      kind,
      original: kind === "invoice" ? undefined : "ZG-TEST-1",
      reason: kind === "invoice" ? undefined : "Payment cancelled",
    };
    const signed = signInvoice(input, privateKey, cert);
    const r = await complianceCheck(env, csid, { hash: signed.hash, uuid: input.uuid, xml: signed.xml });
    show(`compliance ${kind}`, r);
    if (r.status !== 200 && r.status !== 202) process.exitCode = 1;
    previousHash = signed.hash;
  }

  const p = await requestProductionCsid(env, csid);
  show("production CSID", { ...p, body: p.body ? { ...p.body, binarySecurityToken: "(hidden)", secret: "(hidden)" } : null });
  if (p.status === 200 && p.body) {
    const prod = p.body as unknown as Csid;
    const prodCert = certFromToken(prod.binarySecurityToken);
    for (let n = 4; n <= 5; n++) {
      const input: InvoiceInput = { seller, number: `ZG-TEST-${n}`, uuid: randomUUID(), counter: n, previousHash, issuedAt: new Date(), lines: [{ name: "Haircut", priceInclVat: 45 }], method: "card" };
      const signed = signInvoice(input, privateKey, prodCert);
      const r = await reportInvoice(env, prod, { hash: signed.hash, uuid: input.uuid, xml: signed.xml });
      show(`report invoice ${n}`, r);
      if (r.status !== 200 && r.status !== 202) process.exitCode = 1;
      previousHash = signed.hash;
    }
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
