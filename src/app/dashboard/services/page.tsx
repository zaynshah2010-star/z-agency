import { ServiceManager } from "@/components/dashboard/service-manager";
import { PageHeader } from "@/components/ui/panel";
import { requireArea } from "@/lib/auth/context";
import { AreaLocked } from "@/components/dashboard/plan-lock";
import type { ServiceRow } from "@/lib/db/types";
import { isCountry } from "@/lib/knowledge/country";

export const metadata = { title: "Services & prices" };

export default async function ServicesPage() {
  const { supabase, business, access, allowed } = await requireArea("services");
  if (!allowed) return <AreaLocked title="Services & prices" status={access.status} />;
  const { data, error } = await supabase
    .from("services")
    .select("*")
    .eq("business_id", business.id)
    .order("sort_order")
    .order("created_at");
  if (error) throw new Error(error.message);

  return (
    <>
      <PageHeader title="Services & prices" description="The assistant quotes these prices exactly and never makes one up." />
      <ServiceManager services={(data ?? []) as ServiceRow[]} country={isCountry(business.country) ? business.country : "GB"} />
    </>
  );
}
