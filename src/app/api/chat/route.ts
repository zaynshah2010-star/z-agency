import { NextResponse } from "next/server";
import { buildFallbackReply } from "@/lib/ai/fallback";
import { detectLanguage } from "@/lib/i18n/languages";
import { createLlmFromEnv } from "@/lib/ai/llm";
import { handleCustomerMessage, InputError } from "@/lib/ai/receptionist";
import { StoreUnavailableError } from "@/lib/ai/store";
import { LIMITS } from "@/lib/config";
import { SupabaseConversationStore } from "@/lib/db/supabase-store";
import { getAppUrl } from "@/lib/env";
import { WebhookNotifier } from "@/lib/handover/notify";
import { loadKnowledgeBySlug, type LoadedBusiness } from "@/lib/knowledge/load";
import { clientKey, rateLimit } from "@/lib/rate-limit";
import { requestIsPlatformAdmin } from "@/lib/auth/preview";
import { canStartConversation } from "@/lib/billing/access";
import { PLAN_LIMITS } from "@/lib/pricing";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import { validateChatRequest } from "@/lib/validation/chat";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function fail(status: number, error: string, reply?: string) {
  return NextResponse.json(reply ? { error, reply } : { error }, { status, headers: { "Cache-Control": "no-store" } });
}

/** Website channel: one customer message in, one receptionist reply out. */
export async function POST(request: Request) {
  const raw = await request.text().catch(() => "");
  if (raw.length > LIMITS.maxRequestBytes) return fail(413, "That message is too long. Please shorten it and try again.");

  let body: unknown;
  try {
    body = JSON.parse(raw);
  } catch {
    return fail(400, "Invalid request.");
  }
  const parsed = validateChatRequest(body);
  if (!parsed.ok) return fail(parsed.status, parsed.error);
  const { slug, conversationId, message } = parsed.value;
  const lang = detectLanguage(message, parsed.value.lang);

  const db = getSupabaseAdmin();
  if (!db) return fail(503, "This assistant isn't set up yet. Please contact the shop directly.");

  const { limit, windowSeconds } = LIMITS.chatRateLimit;
  if (!(await rateLimit(`chat:${clientKey(request)}:${slug}`, limit, windowSeconds, db))) {
    return fail(429, "You're sending messages quite quickly. Please wait a moment and try again.");
  }

  let loaded: LoadedBusiness | null;
  try {
    loaded = await loadKnowledgeBySlug(db, slug);
  } catch (error) {
    console.error("[chat] could not load business", error instanceof Error ? error.message : error);
    return fail(503, "We're having trouble connecting right now. Please try again in a minute.");
  }
  if (!loaded) return fail(404, "We couldn't find this shop's assistant.");
  if (loaded.suspended) return fail(404, "This assistant isn't available right now. Please contact the shop directly.");
  const { knowledge, webhookUrl, access } = loaded;

  // The AI only runs for a shop with an active subscription or trial (decided by the database in
  // business_access). A Super Admin can test any shop, with every feature, for support and testing.
  let limits = access.limits;
  if (!access.canUseAi) {
    if (!(await requestIsPlatformAdmin())) {
      return fail(404, "This assistant isn't switched on yet. Please contact the shop directly.");
    }
    limits = PLAN_LIMITS[access.plan ?? "complete"];
  } else if (!conversationId) {
    // A trial includes a set number of new conversations.
    const start = canStartConversation(access);
    if (!start.ok && !(await requestIsPlatformAdmin())) {
      return fail(403, "This assistant isn't available right now. Please contact the shop directly.", buildFallbackReply(knowledge, "service_unavailable", { lang }));
    }
  }
  const canHandOver = limits.humanHandover;

  try {
    const result = await handleCustomerMessage(
      knowledge,
      { channel: "web", conversationId, text: message, lang: parsed.value.lang },
      {
        llm: createLlmFromEnv(),
        store: new SupabaseConversationStore(db),
        notifier: webhookUrl && canHandOver ? new WebhookNotifier(webhookUrl, getAppUrl()) : null,
        handover: canHandOver,
        // Log failures without customer message content.
        onError: (error) => console.error("[chat] AI or notification error", error instanceof Error ? `${error.name}: ${error.message}` : error),
      },
    );
    return NextResponse.json(
      {
        conversationId: result.conversationId,
        reply: result.reply,
        handover: result.handover ? { needsContact: result.handover.needsContact } : null,
        fallback: result.fallback,
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    if (error instanceof InputError) return fail(400, error.message);
    console.error("[chat] failed", error instanceof StoreUnavailableError ? error.message : error);
    return fail(
      503,
      "Your message couldn't be saved, so please try again in a moment.",
      buildFallbackReply(knowledge, "service_unavailable", { lang }),
    );
  }
}
