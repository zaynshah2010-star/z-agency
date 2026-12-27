/**
 * Writes one TEST simplified invoice (a haircut) signed by Zagency's own code, using test credentials only.
 * Usage: npx tsx scripts/zatca-sample.ts <cert.pem> <private-key.pem> <out.xml>
 * The cert and key are the SDK's bundled test pair. Nothing is sent anywhere.
 */
import { createPrivateKey, randomUUID } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { certInfo } from "../src/lib/zatca/cert";
import { FIRST_PIH, signInvoice } from "../src/lib/zatca/invoice";

const [certPath, keyPath, out] = process.argv.slice(2);
if (!certPath || !keyPath || !out) throw new Error("Usage: zatca-sample.ts <cert.pem> <key.pem> <out.xml>");

const keyText = readFileSync(keyPath, "utf8").trim();
const key = keyText.startsWith("-----")
  ? createPrivateKey(keyText)
  : createPrivateKey({ key: Buffer.from(keyText, "base64"), format: "der", type: "sec1" });

const { xml } = signInvoice(
  {
    seller: { name: "TEST Barbershop", vatNumber: "399999999900003", crNumber: "1010010000", street: "Test Street", building: "1234", district: "Test District", city: "Riyadh", postalCode: "12211" },
    number: "TEST-000001",
    uuid: randomUUID(),
    counter: 1,
    previousHash: FIRST_PIH,
    issuedAt: new Date(),
    lines: [{ name: "TEST haircut", priceInclVat: 50 }],
    method: "cash",
  },
  key,
  certInfo(readFileSync(certPath, "utf8")),
);
writeFileSync(out, xml);
console.log(`Wrote ${out}`);
