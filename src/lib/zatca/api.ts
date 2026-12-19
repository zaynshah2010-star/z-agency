import type { ZatcaEnv } from "./csr";

export const BASE_URL: Record<ZatcaEnv, string> = {
  sandbox: "https://gw-fatoora.zatca.gov.sa/e-invoicing/developer-portal",
  simulation: "https://gw-fatoora.zatca.gov.sa/e-invoicing/simulation",
  production: "https://gw-fatoora.zatca.gov.sa/e-invoicing/core",
};

export interface Csid {
  requestID?: number | string;
  binarySecurityToken: string;
  secret: string;
  dispositionMessage?: string;
}

export interface ZatcaResult {
  status: number;
  body: Record<string, unknown> | null;
  text: string;
}

async function call(env: ZatcaEnv, path: string, body: unknown, headers: Record<string, string>): Promise<ZatcaResult> {
  const res = await fetch(`${BASE_URL[env]}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json", "Accept-Language": "en", "Accept-Version": "V2", ...headers },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(30_000),
  });
  const text = await res.text();
  let parsed: Record<string, unknown> | null = null;
  try {
    parsed = text ? (JSON.parse(text) as Record<string, unknown>) : null;
  } catch {
    parsed = null;
  }
  return { status: res.status, body: parsed, text };
}

const basic = (c: Csid) => `Basic ${Buffer.from(`${c.binarySecurityToken}:${c.secret}`, "utf8").toString("base64")}`;

/** Step 1: CSR + the OTP from the Fatoora portal → compliance CSID. */
export const requestComplianceCsid = (env: ZatcaEnv, csr: string, otp: string) => call(env, "/compliance", { csr }, { OTP: otp });

/** Step 2: prove the device can make valid invoices. */
export const complianceCheck = (env: ZatcaEnv, csid: Csid, invoice: { hash: string; uuid: string; xml: string }) =>
  call(env, "/compliance/invoices", { invoiceHash: invoice.hash, uuid: invoice.uuid, invoice: Buffer.from(invoice.xml, "utf8").toString("base64") }, { Authorization: basic(csid) });

/** Step 3: compliance CSID → production CSID. */
export const requestProductionCsid = (env: ZatcaEnv, csid: Csid) =>
  call(env, "/production/csids", { compliance_request_id: String(csid.requestID ?? "") }, { Authorization: basic(csid) });

/** Report a simplified invoice (within 24 hours of the sale). */
export const reportInvoice = (env: ZatcaEnv, csid: Csid, invoice: { hash: string; uuid: string; xml: string }) =>
  call(env, "/invoices/reporting/single", { invoiceHash: invoice.hash, uuid: invoice.uuid, invoice: Buffer.from(invoice.xml, "utf8").toString("base64") }, { Authorization: basic(csid), "Clearance-Status": "0" });
