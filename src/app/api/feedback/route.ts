import { parseFeedback, submitFeedback } from "@/lib/feedback/service";
import { clientKey, rateLimit } from "@/lib/rate-limit";
import { getSupabaseAdmin } from "@/lib/supabase/admin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } });

/** A customer rates their visit. Public, so it's rate limited and only ever adds a row for that shop. */
export async function POST(request: Request) {
  const db = getSupabaseAdmin();
  if (!db) return json(503, { error: "Feedback isn't available right now." });
  const raw = await request.text().catch(() => "");
  if (raw.length > 4000) return json(413, { error: "That's too long." });
  let body: unknown;
  try {
    body = JSON.parse(raw || "{}");
  } catch {
    return json(400, { error: "Invalid request." });
  }
  const parsed = parseFeedback(body);
  if (!parsed.ok) return json(400, { error: parsed.error });
  if (!(await rateLimit(`feedback:${clientKey(request)}`, 6, 600, db))) return json(429, { error: "Thanks! You've sent a lot of feedback. Try again later." });
  const result = await submitFeedback(db, parsed.value);
  return result.ok ? json(200, { ok: true, reviewUrl: result.reviewUrl }) : json(result.status, { error: result.error });
}
