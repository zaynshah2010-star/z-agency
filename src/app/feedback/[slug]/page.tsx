import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { FeedbackForm } from "@/components/feedback/feedback-form";
import { getLang } from "@/lib/i18n/server";
import { getSupabaseAdmin } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "How was your visit?", robots: { index: false, follow: false }, referrer: "no-referrer" };

/** Where a customer lands after scanning the QR on the till, or a shop's feedback card. */
export default async function FeedbackPage({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ p?: string }> }) {
  const { slug } = await params;
  const { p } = await searchParams;
  const db = getSupabaseAdmin();
  if (!db || !/^[a-z0-9-]{1,64}$/.test(slug)) notFound();
  const shop = await db.from("businesses").select("id, business_name, suspended").eq("slug", slug).maybeSingle();
  const s = shop.data as { id: string; business_name: string; suspended: boolean } | null;
  if (!s || s.suspended) notFound();
  const paymentId = typeof p === "string" && /^[0-9a-f-]{36}$/i.test(p) ? p : null;
  const staff = paymentId ? [] : (((await db.from("staff").select("id, name").eq("business_id", s.id).order("created_at")).data ?? []) as { id: string; name: string }[]);
  return <FeedbackForm slug={slug} shopName={s.business_name} paymentId={paymentId} barbers={staff} initialLang={await getLang()} />;
}
