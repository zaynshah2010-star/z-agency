import { BusinessForm } from "@/components/dashboard/business-form";
import { StaffManager } from "@/components/dashboard/staff-manager";
import { PageHeader } from "@/components/ui/panel";
import { requireArea } from "@/lib/auth/context";
import { getDashT } from "@/lib/i18n/dash-server";
import { AreaLocked } from "@/components/dashboard/plan-lock";
import type { StaffRow } from "@/lib/db/types";
import { getAppUrl } from "@/lib/env";
import { normalizeOpeningHours } from "@/lib/knowledge/format";

export const metadata = { title: "Business info" };

export default async function BusinessPage() {
  const { supabase, business, access, allowed } = await requireArea("business");
  if (!allowed) return <AreaLocked title="Business info" status={access.status} />;
  const { t } = await getDashT();
  const { data, error } = await supabase.from("staff").select("*").eq("business_id", business.id).order("created_at");
  if (error) throw new Error(error.message);

  return (
    <>
      <PageHeader title={t("Business info")} description={t("Everything the assistant tells customers about your shop comes from this page.")} />
      <div className="space-y-8">
        <BusinessForm business={business} hours={normalizeOpeningHours(business.opening_hours)} appUrl={getAppUrl()} />
        <StaffManager staff={(data ?? []) as StaffRow[]} />
      </div>
    </>
  );
}
