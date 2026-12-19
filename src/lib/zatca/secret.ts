import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";

/**
 * Seals a ZATCA device's private key and CSID secret before they go in the database,
 * with AES-256-GCM and ZATCA_SECRET_KEY (server-only). A database copy alone can't sign invoices.
 */
function key(): Buffer | null {
  const raw = process.env.ZATCA_SECRET_KEY?.trim();
  if (!raw || raw.length < 32) return null;
  return createHash("sha256").update(raw, "utf8").digest();
}

export const canSeal = () => key() !== null;

export function seal(plain: string): string {
  const k = key();
  if (!k) throw new Error("ZATCA_SECRET_KEY isn't set");
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", k, iv);
  const body = Buffer.concat([c.update(plain, "utf8"), c.final()]);
  return `v1.${iv.toString("base64")}.${c.getAuthTag().toString("base64")}.${body.toString("base64")}`;
}

export function unseal(sealed: string): string {
  const k = key();
  if (!k) throw new Error("ZATCA_SECRET_KEY isn't set");
  const [v, iv, tag, body] = sealed.split(".");
  if (v !== "v1" || !iv || !tag || !body) throw new Error("Unknown sealed format");
  const d = createDecipheriv("aes-256-gcm", k, Buffer.from(iv, "base64"));
  d.setAuthTag(Buffer.from(tag, "base64"));
  return Buffer.concat([d.update(Buffer.from(body, "base64")), d.final()]).toString("utf8");
}
