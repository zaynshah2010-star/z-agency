import { FaqManager } from "@/components/dashboard/faq-manager";
import { PageHeader } from "@/components/ui/panel";
import { requireBusiness } from "@/lib/auth/context";
import type { FaqRow } from "@/lib/db/types";

export const metadata = { title: "FAQs" };

export default async function FaqsPage() {
  const { supabase, business } = await requireBusiness();
  const { data, error } = await supabase.from("faqs").select("*").eq("business_id", business.id).order("created_at");
  if (error) throw new Error(error.message);

  return (
    <>
      <PageHeader title="FAQs" description="Answers the assistant can give word for word." />
      <FaqManager faqs={(data ?? []) as FaqRow[]} />
    </>
  );
}
