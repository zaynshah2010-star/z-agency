import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ChatWidget } from "@/components/chat/chat-widget";
import { ShopInfo } from "@/components/chat/shop-info";
import { canPreviewShop } from "@/lib/auth/preview";
import { loadKnowledgeBySlug, type LoadedBusiness } from "@/lib/knowledge/load";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import { SLUG_RE } from "@/lib/utils";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ slug: string }> };

async function load(slug: string): Promise<LoadedBusiness | null> {
  if (!SLUG_RE.test(slug)) return null;
  const db = getSupabaseAdmin();
  if (!db) return null;
  return loadKnowledgeBySlug(db, slug);
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const loaded = await load(slug).catch(() => null);
  return loaded && !loaded.suspended && loaded.entitlement.limits.websiteChat
    ? { title: loaded.knowledge.name, description: `Chat with ${loaded.knowledge.name}: prices, opening times and booking.` }
    : {};
}

/** Each shop's chat page: the conversation fills the screen, with the shop's details alongside. */
export default async function ShopPage({ params }: Props) {
  const { slug } = await params;
  const loaded = await load(slug);
  if (!loaded || loaded.suspended) notFound();
  const k = loaded.knowledge;

  // Not live until the shop has an active package. Its owner can still try it out.
  const live = loaded.entitlement.limits.websiteChat;
  const preview = !live && (await canPreviewShop(loaded.ownerId));
  if (!live && !preview) notFound();

  // Assistant switched off: show the shop's details on their own.
  if (!k.ai.enabled) {
    return (
      <main className="mx-auto max-w-xl py-10">
        <ShopInfo k={k} />
      </main>
    );
  }

  return (
    <ChatWidget
      variant="page"
      slug={k.slug}
      shopName={k.name}
      welcomeMessage={k.ai.welcomeMessage}
      bookingUrl={k.bookingUrl}
      phone={k.phone}
      info={<ShopInfo k={k} />}
      banner={
        preview ? (
          <>
            <span className="font-medium text-chalk">Preview.</span> Only you can see this chat. It goes live for customers once your package is
            active.
          </>
        ) : undefined
      }
    />
  );
}
