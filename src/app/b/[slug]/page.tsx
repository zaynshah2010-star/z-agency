import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ChatWidget } from "@/components/chat/chat-widget";
import { ShopInfo } from "@/components/chat/shop-info";
import { requestIsPlatformAdmin } from "@/lib/auth/preview";
import { canStartConversation } from "@/lib/billing/access";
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
  return loaded && !loaded.suspended && loaded.access.canUseAi
    ? { title: loaded.knowledge.name, description: `Chat with ${loaded.knowledge.name}: prices, opening times and booking.` }
    : {};
}

/** Each shop's chat page: the conversation fills the screen, with the shop's details alongside. */
export default async function ShopPage({ params }: Props) {
  const { slug } = await params;
  const loaded = await load(slug);
  if (!loaded || loaded.suspended) notFound();
  const k = loaded.knowledge;

  // Live only with an active subscription or trial. A Super Admin can test any shop.
  const live = loaded.access.canUseAi;
  const adminTest = !live && (await requestIsPlatformAdmin());
  if (!live && !adminTest) notFound();

  // Assistant switched off, or a trial has used its conversations: show the shop's details on their own.
  const trialFull = live && canStartConversation(loaded.access).ok === false && !(await requestIsPlatformAdmin());
  if (!k.ai.enabled || trialFull) {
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
        adminTest ? (
          <>
            <span className="font-medium text-chalk">Super Admin test.</span> Customers can&apos;t use this chat until the shop&apos;s trial or
            subscription is active.
          </>
        ) : undefined
      }
    />
  );
}
