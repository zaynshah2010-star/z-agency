import assert from "node:assert/strict";
import { createHash, createPublicKey, verify } from "node:crypto";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import { certInfo } from "../src/lib/zatca/cert";
import { loadKey } from "../src/lib/zatca/csr";
import { FIRST_PIH, invoiceHash, signInvoice, totals, type InvoiceInput } from "../src/lib/zatca/invoice";
import { readQr } from "../src/lib/zatca/qr";

const key = loadKey(readFileSync("tests/fixtures/zatca-test-key.pem", "utf8"));
const cert = certInfo(readFileSync("tests/fixtures/zatca-test-cert.pem", "utf8"));

const input: InvoiceInput = {
  seller: { name: "Test & Sons", vatNumber: "399999999900003", crNumber: "1010010000", street: "King Fahd Rd", building: "1234", district: "Olaya", city: "Riyadh", postalCode: "12211" },
  number: "ZG-1",
  uuid: "3cf5ee18-ee25-44ea-a444-2c37ba7f28be",
  counter: 1,
  previousHash: FIRST_PIH,
  issuedAt: new Date("2026-12-19T09:30:00Z"),
  lines: [{ name: "Skin fade", priceInclVat: 50 }],
  method: "card",
};

describe("ZATCA invoices", () => {
  it("the first PIH is the hash of zero", () => {
    assert.equal(Buffer.from(createHash("sha256").update("0").digest("hex")).toString("base64"), FIRST_PIH);
  });

  it("splits VAT-inclusive prices into net and 15% VAT", () => {
    const t = totals([{ name: "A", priceInclVat: 50 }, { name: "B", priceInclVat: 30 }]);
    assert.equal(t.total, 80);
    assert.equal(t.net, 69.57);
    assert.equal(t.vat, 10.43);
  });

  it("signs the invoice hash with the device key", () => {
    const s = signInvoice(input, key, cert);
    assert.equal(s.hash, invoiceHash(input));
    const sig = s.xml.match(/<ds:SignatureValue>([^<]+)</)?.[1] ?? "";
    assert.ok(verify("sha256", Buffer.from(s.hash, "base64"), createPublicKey(key), Buffer.from(sig, "base64")));
  });

  it("keeps the extension, QR and signature reference out of the hash", () => {
    const s = signInvoice(input, key, cert);
    const stripped = s.xml
      .replace(/^<\?xml[^>]*>\n/, "")
      .replace(/<ext:UBLExtensions>[\s\S]*<\/ext:UBLExtensions>/, "")
      .replace(/<cac:AdditionalDocumentReference><cbc:ID>QR<\/cbc:ID>[\s\S]*?<\/cac:AdditionalDocumentReference>/, "")
      .replace(/<cac:Signature>[\s\S]*?<\/cac:Signature>/, "");
    assert.equal(createHash("sha256").update(stripped).digest("base64"), s.hash);
  });

  it("puts the nine QR fields in", () => {
    const s = signInvoice(input, key, cert);
    const q = readQr(s.qr);
    assert.equal(q.get(1)?.toString(), "Test & Sons");
    assert.equal(q.get(2)?.toString(), "399999999900003");
    assert.equal(q.get(3)?.toString(), "2026-12-19T12:30:00");
    assert.equal(q.get(4)?.toString(), "50.00");
    assert.equal(q.get(5)?.toString(), "6.52");
    assert.equal(q.get(6)?.toString(), s.hash);
    assert.deepEqual(q.get(8), cert.publicKey);
    assert.deepEqual(q.get(9), cert.signature);
    assert.ok(s.xml.includes("Test &amp; Sons"));
  });

  it("reads the certificate the way ZATCA wants it", () => {
    assert.match(cert.issuer, /^[A-Z]+=.+(, [A-Z]+=.+)+$/);
    assert.match(cert.serial, /^\d+$/);
    assert.ok(cert.signature.length > 60);
  });
});
