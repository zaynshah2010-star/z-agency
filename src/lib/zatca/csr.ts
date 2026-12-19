import { createPrivateKey, createPublicKey, generateKeyPairSync, sign, type KeyObject } from "node:crypto";
import { bits, ctx, int, octets, oid, printable, seq, set, utf8 } from "./der";

export type ZatcaEnv = "sandbox" | "simulation" | "production";

export const TEMPLATE_NAME: Record<ZatcaEnv, string> = {
  sandbox: "TSTZATCA-Code-Signing",
  simulation: "PREZATCA-Code-Signing",
  production: "ZATCA-Code-Signing",
};

export interface CsrInput {
  env: ZatcaEnv;
  /** 15 digits, starts and ends with 3. */
  vatNumber: string;
  /** Legal name, as on the CR. */
  organization: string;
  /** Branch name. */
  unit: string;
  /** A name for this device, e.g. "Zagency-till-1". */
  commonName: string;
  /** "1-Zagency|2-1.0|3-<device uuid>" */
  serial: string;
  /** City or short address. */
  address: string;
  /** e.g. "Barbershop". */
  category: string;
  /** "0100": simplified (B2C) invoices only. */
  invoiceTypes?: string;
}

export function newKey(): { privateKey: KeyObject; privatePem: string } {
  const { privateKey } = generateKeyPairSync("ec", { namedCurve: "secp256k1" });
  return { privateKey, privatePem: privateKey.export({ type: "sec1", format: "pem" }) as string };
}

export const loadKey = (pem: string) => createPrivateKey(pem);

const rdn = (type: string, value: Buffer) => set(seq(oid(type), value));

/** A PKCS#10 CSR with ZATCA's extensions, returned as base64 of the PEM text (what the API wants). */
export function buildCsr(key: KeyObject, c: CsrInput): string {
  const subject = seq(
    rdn("2.5.4.6", printable("SA")),
    rdn("2.5.4.11", utf8(c.unit)),
    rdn("2.5.4.10", utf8(c.organization)),
    rdn("2.5.4.3", utf8(c.commonName)),
  );
  const dirName = seq(
    rdn("2.5.4.4", utf8(c.serial)), // SN
    rdn("0.9.2342.19200300.100.1.1", utf8(c.vatNumber)), // UID
    rdn("2.5.4.12", utf8(c.invoiceTypes ?? "0100")), // title
    rdn("2.5.4.26", utf8(c.address)), // registeredAddress
    rdn("2.5.4.15", utf8(c.category)), // businessCategory
  );
  const extensions = seq(
    seq(oid("1.3.6.1.4.1.311.20.2"), octets(printable(TEMPLATE_NAME[c.env]))),
    seq(oid("2.5.29.17"), octets(seq(ctx(4, dirName)))),
  );
  const spki = createPublicKey(key).export({ type: "spki", format: "der" }) as Buffer;
  const info = seq(int(0), subject, spki, ctx(0, seq(oid("1.2.840.113549.1.9.14"), set(extensions))));
  const signature = sign("sha256", info, key);
  const der = seq(info, seq(oid("1.2.840.10045.4.3.2")), bits(signature));
  const b64 = der.toString("base64").replace(/.{1,64}/g, "$&\n");
  const pem = `-----BEGIN CERTIFICATE REQUEST-----\n${b64}-----END CERTIFICATE REQUEST-----\n`;
  return Buffer.from(pem, "utf8").toString("base64");
}
