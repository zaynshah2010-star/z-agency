import { FaqManager } from "@/components/dashboard/faq-manager";
import { PageHeader } from "@/components/ui/panel";
import { requireArea } from "@/lib/auth/context";
import { getDashT } from "@/lib/i18n/dash-server";
import { AreaLocked } from "@/components/dashboard/plan-lock";
import type { FaqRow } from "@/lib/db/types";

export const metadata = { title: "Questions" };

export default async function FaqsPage() {
  const { supabase, business, access, allowed } = await requireArea("faqs");
  if (!allowed) return <AreaLocked title="Questions" status={access.status} />;
  const { t } = await getDashT();
  const { data, error } = await supabase.from("faqs").select("*").eq("business_id", business.id).order("created_at");
  if (error) throw new Error(error.message);

  return (
    <>
      <PageHeader page="/dashboard/faqs" title={t("Questions")} description={t("Questions customers ask, and your answers.")} />
      <FaqManager faqs={(data ?? []) as FaqRow[]} />
    </>
  );
}
