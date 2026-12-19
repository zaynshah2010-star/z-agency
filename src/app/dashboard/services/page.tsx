import { ServiceManager } from "@/components/dashboard/service-manager";
import { PageHeader } from "@/components/ui/panel";
import { requireArea } from "@/lib/auth/context";
import { getDashT } from "@/lib/i18n/dash-server";
import { AreaLocked } from "@/components/dashboard/plan-lock";
import type { ServiceRow } from "@/lib/db/types";
import { isCountry } from "@/lib/knowledge/country";

export const metadata = { title: "Prices" };

export default async function ServicesPage() {
  const { supabase, business, access, allowed } = await requireArea("services");
  if (!allowed) return <AreaLocked title="Prices" status={access.status} />;
  const { t } = await getDashT();
  const { data, error } = await supabase
    .from("services")
    .select("*")
    .eq("business_id", business.id)
    .order("sort_order")
    .order("created_at");
  if (error) throw new Error(error.message);

  return (
    <>
      <PageHeader page="/dashboard/services" title={t("Prices")} description={t("Your assistant uses these exact prices. It never makes one up.")} />
      <ServiceManager services={(data ?? []) as ServiceRow[]} country={isCountry(business.country) ? business.country : "GB"} />
    </>
  );
}
