import { createHash, sign, type KeyObject } from "node:crypto";
import type { CertInfo } from "./cert";
import { tlvQr } from "./qr";

/** PIH for a device's very first invoice: base64 of the hex SHA-256 of "0". */
export const FIRST_PIH = "NWZlY2ViNjZmZmM4NmYzOGQ5NTI3ODZjNmQ2OTZjNzljMmRiYzIzOWRkNGU5MWI0NjcyOWQ3M2EyN2ZiNTdlOQ==";
export const VAT_RATE = 0.15;

export interface Seller {
  /** Legal name as registered. */
  name: string;
  vatNumber: string;
  /** Commercial registration number. */
  crNumber: string;
  street: string;
  building: string;
  district: string;
  city: string;
  postalCode: string;
}

export interface Line {
  name: string;
  /** VAT-inclusive price, as on the till. */
  priceInclVat: number;
  quantity?: number;
}

export interface InvoiceInput {
  seller: Seller;
  /** Receipt number shown to people, e.g. "ZG-000123". */
  number: string;
  uuid: string;
  /** Invoice counter value (ICV) for this device, from 1. */
  counter: number;
  /** Previous invoice hash for this device, or FIRST_PIH. */
  previousHash: string;
  /** When it was paid. */
  issuedAt: Date;
  lines: Line[];
  method: "cash" | "card";
  /** A credit note cancels (part of) an earlier invoice; a debit note adds to one. Default: invoice. */
  kind?: "invoice" | "credit" | "debit";
  /** For credit and debit notes: the original invoice's number. */
  original?: string;
  /** For credit and debit notes: why, e.g. "Payment cancelled". */
  reason?: string;
}

const TYPE_CODE = { invoice: "388", credit: "381", debit: "383" } as const;

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/\r/g, "&#xD;");
const escAttr = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;").replace(/\t/g, "&#x9;").replace(/\n/g, "&#xA;").replace(/\r/g, "&#xD;");
const r2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;
const m = (n: number) => r2(n).toFixed(2);

/** An element in canonical form: attributes in the given (already sorted) order, never self-closed. */
function el(name: string, content: string | string[], attrs: [string, string][] = []): string {
  const a = attrs.map(([k, v]) => ` ${k}="${escAttr(v)}"`).join("");
  const body = Array.isArray(content) ? content.join("") : esc(content);
  return `<${name}${a}>${body}</${name}>`;
}
const cbc = (name: string, value: string, attrs: [string, string][] = []) => el(`cbc:${name}`, value, attrs);
const cac = (name: string, ...children: string[]) => el(`cac:${name}`, children);

/** Riyadh wall-clock date and time for the invoice. */
function riyadh(d: Date): { date: string; time: string } {
  const p = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Riyadh",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  }).formatToParts(d);
  const g = (t: string) => p.find((x) => x.type === t)?.value ?? "00";
  return { date: `${g("year")}-${g("month")}-${g("day")}`, time: `${g("hour")}:${g("minute")}:${g("second")}` };
}

export interface Totals {
  net: number;
  vat: number;
  total: number;
  lines: { name: string; quantity: number; unitNet: number; net: number; vat: number; total: number }[];
}

/** Splits VAT-inclusive prices into net and 15% VAT, per line, rounded to halalas. */
export function totals(lines: Line[]): Totals {
  const out = lines.map((l) => {
    const quantity = l.quantity ?? 1;
    const total = r2(l.priceInclVat * quantity);
    const net = r2(total / (1 + VAT_RATE));
    return { name: l.name, quantity, unitNet: r2(net / quantity), net, vat: r2(total - net), total };
  });
  const net = r2(out.reduce((s, l) => s + l.net, 0));
  const vat = r2(out.reduce((s, l) => s + l.vat, 0));
  return { net, vat, total: r2(net + vat), lines: out };
}

const NS = [
  ["xmlns", "urn:oasis:names:specification:ubl:schema:xsd:Invoice-2"],
  ["xmlns:cac", "urn:oasis:names:specification:ubl:schema:xsd:CommonAggregateComponents-2"],
  ["xmlns:cbc", "urn:oasis:names:specification:ubl:schema:xsd:CommonBasicComponents-2"],
  ["xmlns:ext", "urn:oasis:names:specification:ubl:schema:xsd:CommonExtensionComponents-2"],
] as [string, string][];

/** The invoice body without the signature extension or QR: exactly what ZATCA hashes (already canonical). */
function body(i: InvoiceInput, t: Totals, parts: { ext: string; qr: string; signatureRef: string }): string {
  const { date, time } = riyadh(i.issuedAt);
  const s = i.seller;
  const tax = (amount: number) => cbc("TaxAmount", m(amount), [["currencyID", "SAR"]]);
  const category = (tag: "TaxCategory" | "ClassifiedTaxCategory") =>
    cac(tag, cbc("ID", "S"), cbc("Percent", "15.00"), cac("TaxScheme", cbc("ID", "VAT")));
  return el(
    "Invoice",
    [
      parts.ext,
      cbc("ProfileID", "reporting:1.0"),
      cbc("ID", i.number),
      cbc("UUID", i.uuid),
      cbc("IssueDate", date),
      cbc("IssueTime", time),
      cbc("InvoiceTypeCode", TYPE_CODE[i.kind ?? "invoice"], [["name", "0200000"]]),
      cbc("DocumentCurrencyCode", "SAR"),
      cbc("TaxCurrencyCode", "SAR"),
      ...(i.kind && i.kind !== "invoice" ? [cac("BillingReference", cac("InvoiceDocumentReference", cbc("ID", i.original ?? "")))] : []),
      cac("AdditionalDocumentReference", cbc("ID", "ICV"), cbc("UUID", String(i.counter))),
      cac(
        "AdditionalDocumentReference",
        cbc("ID", "PIH"),
        cac("Attachment", cbc("EmbeddedDocumentBinaryObject", i.previousHash, [["mimeCode", "text/plain"]])),
      ),
      parts.qr,
      parts.signatureRef,
      cac(
        "AccountingSupplierParty",
        cac(
          "Party",
          cac("PartyIdentification", cbc("ID", s.crNumber, [["schemeID", "CRN"]])),
          cac(
            "PostalAddress",
            cbc("StreetName", s.street),
            cbc("BuildingNumber", s.building),
            cbc("CitySubdivisionName", s.district),
            cbc("CityName", s.city),
            cbc("PostalZone", s.postalCode),
            cac("Country", cbc("IdentificationCode", "SA")),
          ),
          cac("PartyTaxScheme", cbc("CompanyID", s.vatNumber), cac("TaxScheme", cbc("ID", "VAT"))),
          cac("PartyLegalEntity", cbc("RegistrationName", s.name)),
        ),
      ),
      cac("AccountingCustomerParty", cac("Party", cac("PostalAddress", cac("Country", cbc("IdentificationCode", "SA"))))),
      cac(
        "PaymentMeans",
        cbc("PaymentMeansCode", i.method === "cash" ? "10" : "48"),
        ...(i.kind && i.kind !== "invoice" ? [cbc("InstructionNote", i.reason ?? "Cancelled")] : []),
      ),
      cac(
        "TaxTotal",
        tax(t.vat),
        cac("TaxSubtotal", cbc("TaxableAmount", m(t.net), [["currencyID", "SAR"]]), tax(t.vat), category("TaxCategory")),
      ),
      cac("TaxTotal", tax(t.vat)),
      cac(
        "LegalMonetaryTotal",
        cbc("LineExtensionAmount", m(t.net), [["currencyID", "SAR"]]),
        cbc("TaxExclusiveAmount", m(t.net), [["currencyID", "SAR"]]),
        cbc("TaxInclusiveAmount", m(t.total), [["currencyID", "SAR"]]),
        cbc("AllowanceTotalAmount", "0.00", [["currencyID", "SAR"]]),
        cbc("PrepaidAmount", "0.00", [["currencyID", "SAR"]]),
        cbc("PayableAmount", m(t.total), [["currencyID", "SAR"]]),
      ),
      ...t.lines.map((l, n) =>
        cac(
          "InvoiceLine",
          cbc("ID", String(n + 1)),
          cbc("InvoicedQuantity", l.quantity.toFixed(6), [["unitCode", "PCE"]]),
          cbc("LineExtensionAmount", m(l.net), [["currencyID", "SAR"]]),
          cac("TaxTotal", tax(l.vat), cbc("RoundingAmount", m(l.total), [["currencyID", "SAR"]])),
          cac("Item", cbc("Name", l.name), category("ClassifiedTaxCategory")),
          cac("Price", cbc("PriceAmount", m(l.unitNet), [["currencyID", "SAR"]])),
        ),
      ),
    ],
    NS,
  );
}

const SIGNATURE_REF = cac(
  "Signature",
  cbc("ID", "urn:oasis:names:specification:ubl:signature:Invoice"),
  cbc("SignatureMethod", "urn:oasis:names:specification:ubl:dsig:enveloped:xades"),
);

const qrRef = (qr: string) =>
  cac("AdditionalDocumentReference", cbc("ID", "QR"), cac("Attachment", cbc("EmbeddedDocumentBinaryObject", qr, [["mimeCode", "text/plain"]])));

/** base64 of the raw SHA-256 of the canonical invoice without the extension, QR and signature reference. */
export function invoiceHash(i: InvoiceInput, t = totals(i.lines)): string {
  return createHash("sha256").update(body(i, t, { ext: "", qr: "", signatureRef: "" }), "utf8").digest("base64");
}

/** How the signed properties are laid out. ZATCA's validator is strict about this exact text. */
export interface SpLayout {
  /** Spaces before the first child element. */
  indent: number;
  /** How ds:DigestMethod is closed in the hashed text. */
  digestClose: "pair" | "slash" | "space-slash";
  /** Namespace declarations on xades/ds elements in the hashed text. */
  namespaces: boolean;
}

/** Checked against ZATCA's sandbox: "/>" on DigestMethod and the namespaces are what it accepts; indent is free. */
export const SP_LAYOUT: SpLayout = { indent: 36, digestClose: "slash", namespaces: true };

function signedProperties(time: string, cert: CertInfo, forHash: boolean, layout: SpLayout = SP_LAYOUT): string {
  const withNs = forHash && layout.namespaces;
  const xades = withNs ? ' xmlns:xades="http://uri.etsi.org/01903/v1.3.2#"' : "";
  const ds = withNs ? ' xmlns:ds="http://www.w3.org/2000/09/xmldsig#"' : "";
  const b = layout.indent;
  const pad = (level: number) => `\n${" ".repeat(b + 4 * level)}`;
  const close = forHash ? layout.digestClose : "pair";
  const digest =
    close === "pair"
      ? `<ds:DigestMethod${ds} Algorithm="http://www.w3.org/2001/04/xmlenc#sha256"></ds:DigestMethod>`
      : `<ds:DigestMethod${ds} Algorithm="http://www.w3.org/2001/04/xmlenc#sha256"${close === "slash" ? "/>" : " />"}`;
  return (
    `<xades:SignedProperties${xades} Id="xadesSignedProperties">` +
    `${pad(0)}<xades:SignedSignatureProperties>` +
    `${pad(1)}<xades:SigningTime>${time}</xades:SigningTime>` +
    `${pad(1)}<xades:SigningCertificate>` +
    `${pad(2)}<xades:Cert>` +
    `${pad(3)}<xades:CertDigest>` +
    `${pad(4)}${digest}` +
    `${pad(4)}<ds:DigestValue${ds}>${cert.digest}</ds:DigestValue>` +
    `${pad(3)}</xades:CertDigest>` +
    `${pad(3)}<xades:IssuerSerial>` +
    `${pad(4)}<ds:X509IssuerName${ds}>${esc(cert.issuer)}</ds:X509IssuerName>` +
    `${pad(4)}<ds:X509SerialNumber${ds}>${cert.serial}</ds:X509SerialNumber>` +
    `${pad(3)}</xades:IssuerSerial>` +
    `${pad(2)}</xades:Cert>` +
    `${pad(1)}</xades:SigningCertificate>` +
    `${pad(0)}</xades:SignedSignatureProperties>` +
    `\n${" ".repeat(b - 4)}</xades:SignedProperties>`
  );
}

export function signedPropertiesHash(time: string, cert: CertInfo, layout: SpLayout = SP_LAYOUT): string {
  const hex = createHash("sha256").update(signedProperties(time, cert, true, layout), "utf8").digest("hex");
  return Buffer.from(hex, "utf8").toString("base64");
}

function extension(hash: string, signature: string, time: string, cert: CertInfo, layout: SpLayout): string {
  const xpath = (x: string) =>
    `<ds:Transform Algorithm="http://www.w3.org/TR/1999/REC-xpath-19991116"><ds:XPath>${esc(x)}</ds:XPath></ds:Transform>`;
  return (
    `<ext:UBLExtensions><ext:UBLExtension><ext:ExtensionURI>urn:oasis:names:specification:ubl:dsig:enveloped:xades</ext:ExtensionURI><ext:ExtensionContent>` +
    `<sig:UBLDocumentSignatures xmlns:sac="urn:oasis:names:specification:ubl:schema:xsd:SignatureAggregateComponents-2" xmlns:sbc="urn:oasis:names:specification:ubl:schema:xsd:SignatureBasicComponents-2" xmlns:sig="urn:oasis:names:specification:ubl:schema:xsd:CommonSignatureComponents-2">` +
    `<sac:SignatureInformation><cbc:ID>urn:oasis:names:specification:ubl:signature:1</cbc:ID><sbc:ReferencedSignatureID>urn:oasis:names:specification:ubl:signature:Invoice</sbc:ReferencedSignatureID>` +
    `<ds:Signature xmlns:ds="http://www.w3.org/2000/09/xmldsig#" Id="signature">` +
    `<ds:SignedInfo><ds:CanonicalizationMethod Algorithm="http://www.w3.org/2006/12/xml-c14n11"></ds:CanonicalizationMethod><ds:SignatureMethod Algorithm="http://www.w3.org/2001/04/xmldsig-more#ecdsa-sha256"></ds:SignatureMethod>` +
    `<ds:Reference Id="invoiceSignedData" URI=""><ds:Transforms>` +
    xpath("not(//ancestor-or-self::ext:UBLExtensions)") +
    xpath("not(//ancestor-or-self::cac:Signature)") +
    xpath("not(//ancestor-or-self::cac:AdditionalDocumentReference[cbc:ID='QR'])") +
    `<ds:Transform Algorithm="http://www.w3.org/2006/12/xml-c14n11"></ds:Transform></ds:Transforms>` +
    `<ds:DigestMethod Algorithm="http://www.w3.org/2001/04/xmlenc#sha256"></ds:DigestMethod><ds:DigestValue>${hash}</ds:DigestValue></ds:Reference>` +
    `<ds:Reference Type="http://www.w3.org/2000/09/xmldsig#SignatureProperties" URI="#xadesSignedProperties"><ds:DigestMethod Algorithm="http://www.w3.org/2001/04/xmlenc#sha256"></ds:DigestMethod><ds:DigestValue>${signedPropertiesHash(time, cert, layout)}</ds:DigestValue></ds:Reference>` +
    `</ds:SignedInfo><ds:SignatureValue>${signature}</ds:SignatureValue>` +
    `<ds:KeyInfo><ds:X509Data><ds:X509Certificate>${cert.base64}</ds:X509Certificate></ds:X509Data></ds:KeyInfo>` +
    `<ds:Object><xades:QualifyingProperties xmlns:xades="http://uri.etsi.org/01903/v1.3.2#" Target="signature">` +
    signedProperties(time, cert, false, layout) +
    `</xades:QualifyingProperties></ds:Object></ds:Signature></sac:SignatureInformation></sig:UBLDocumentSignatures>` +
    `</ext:ExtensionContent></ext:UBLExtension></ext:UBLExtensions>`
  );
}

export interface SignedInvoice {
  xml: string;
  hash: string;
  qr: string;
  totals: Totals;
}

/** Builds, hashes, signs and stamps a simplified tax invoice. */
export function signInvoice(i: InvoiceInput, key: KeyObject, cert: CertInfo, layout: SpLayout = SP_LAYOUT): SignedInvoice {
  const t = totals(i.lines);
  const hash = invoiceHash(i, t);
  const signature = sign("sha256", Buffer.from(hash, "base64"), key).toString("base64");
  const { date, time } = riyadh(i.issuedAt);
  const stamp = `${date}T${time}`;
  const qr = tlvQr([
    { tag: 1, value: i.seller.name },
    { tag: 2, value: i.seller.vatNumber },
    { tag: 3, value: stamp },
    { tag: 4, value: m(t.total) },
    { tag: 5, value: m(t.vat) },
    { tag: 6, value: hash },
    { tag: 7, value: signature },
    { tag: 8, value: cert.publicKey },
    { tag: 9, value: cert.signature },
  ]);
  const xml =
    '<?xml version="1.0" encoding="UTF-8"?>\n' +
    body(i, t, { ext: extension(hash, signature, stamp, cert, layout), qr: qrRef(qr), signatureRef: SIGNATURE_REF });
  return { xml, hash, qr, totals: t };
}
