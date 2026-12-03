import { createHash } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";

type Bucket = { count: number; resetAt: number };
const buckets = new Map<string, Bucket>();

/** Fast per-instance limiter. */
export function memoryRateLimit(key: string, limit: number, windowSeconds: number, now: number = Date.now()): boolean {
  const bucket = buckets.get(key);
  if (!bucket || bucket.resetAt <= now) {
    buckets.set(key, { count: 1, resetAt: now + windowSeconds * 1000 });
    if (buckets.size > 5000) {
      for (const [k, b] of buckets) if (b.resetAt <= now) buckets.delete(k);
    }
    return true;
  }
  bucket.count += 1;
  return bucket.count <= limit;
}

/**
 * Memory check first, then a shared Postgres counter so limits hold across serverless instances.
 * If the database check itself fails, the memory limit still applies.
 */
export async function rateLimit(
  key: string,
  limit: number,
  windowSeconds: number,
  db?: SupabaseClient | null,
): Promise<boolean> {
  if (!memoryRateLimit(key, limit, windowSeconds)) return false;
  if (!db) return true;
  const { data, error } = await db.rpc("check_rate_limit", {
    p_key: key,
    p_limit: limit,
    p_window_seconds: windowSeconds,
  });
  if (error) return true;
  return data === true;
}

/** Hashed visitor identifier: raw IP addresses are never stored. */
export function clientKey(request: Request): string {
  const ip =
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || request.headers.get("x-real-ip") || "unknown";
  return createHash("sha256")
    .update(`${process.env.RATE_LIMIT_SALT ?? ""}:${ip}`)
    .digest("hex")
    .slice(0, 32);
}
