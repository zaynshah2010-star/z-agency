import { createHash, X509Certificate } from "node:crypto";
import { parse } from "./der";

/** What the invoice signature needs from the CSID certificate ZATCA issued. */
export interface CertInfo {
  /** The certificate as base64 DER (no PEM header), as it goes in ds:X509Certificate. */
  base64: string;
  /** "CN=..., DC=..., ..." in the order ZATCA expects. */
  issuer: string;
  /** Decimal serial number. */
  serial: string;
  /** base64 of the hex SHA-256 of the base64 text, ZATCA's certificate digest. */
  digest: string;
  /** The certificate's own signature bytes, QR tag 9. */
  signature: Buffer;
  /** SubjectPublicKeyInfo DER, QR tag 8. */
  publicKey: Buffer;
}

/** ZATCA returns binarySecurityToken = base64(base64 certificate text). */
export function certFromToken(binarySecurityToken: string): CertInfo {
  return certInfo(Buffer.from(binarySecurityToken, "base64").toString("utf8").trim());
}

export function certInfo(certBase64: string): CertInfo {
  const clean = certBase64.replace(/-----[^-]+-----|\s+/g, "");
  const der = Buffer.from(clean, "base64");
  const x = new X509Certificate(der);
  const issuer = x.issuer
    .split("\n")
    .map((s) => s.trim())
    .filter(Boolean)
    .reverse()
    .join(", ");
  const serial = BigInt(`0x${x.serialNumber}`).toString(10);
  const digest = Buffer.from(createHash("sha256").update(clean, "utf8").digest("hex"), "utf8").toString("base64");
  const top = parse(der);
  const sigBits = top.children?.[2];
  if (!sigBits || sigBits.tag !== 0x03) throw new Error("Unexpected certificate layout");
  const signature = Buffer.from(sigBits.content.subarray(1));
  const publicKey = x.publicKey.export({ type: "spki", format: "der" }) as Buffer;
  return { base64: clean, issuer, serial, digest, signature, publicKey };
}
