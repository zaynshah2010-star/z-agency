import { ChatWidget } from "@/components/chat/chat-widget";
import { EmbedUnavailable } from "@/components/chat/embed-unavailable";
import { canStartConversation } from "@/lib/billing/access";
import { loadKnowledgeBySlug } from "@/lib/knowledge/load";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import { SLUG_RE } from "@/lib/utils";

export const dynamic = "force-dynamic";
export const metadata = { robots: { index: false } };

/** Loaded inside an iframe by public/widget.js on the shop's own website. */
export default async function EmbedPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const db = getSupabaseAdmin();
  const loaded = db && SLUG_RE.test(slug) ? await loadKnowledgeBySlug(db, slug).catch(() => null) : null;

  if (!loaded || loaded.suspended || !loaded.knowledge.ai.enabled || !canStartConversation(loaded.access).ok) return <EmbedUnavailable />;
  const k = loaded.knowledge;

  return <ChatWidget embedded slug={k.slug} shopName={k.name} welcomeMessage={k.ai.welcomeMessage} bookingUrl={k.bookingUrl} />;
}
