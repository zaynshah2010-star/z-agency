import { createHash, randomBytes } from "node:crypto";

/** A till link's secret: 32 random bytes. Only its SHA-256 is stored. */
export function newTillToken(): string {
  return randomBytes(32).toString("base64url");
}

export function hashTillToken(token: string): string {
  return createHash("sha256").update(token, "utf8").digest("hex");
}

export function isTillToken(v: unknown): v is string {
  return typeof v === "string" && /^[A-Za-z0-9_-]{43}$/.test(v);
}
