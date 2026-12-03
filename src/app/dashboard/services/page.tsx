import { ServiceManager } from "@/components/dashboard/service-manager";
import { PageHeader } from "@/components/ui/panel";
import { requireBusiness } from "@/lib/auth/context";
import type { ServiceRow } from "@/lib/db/types";

export const metadata = { title: "Services & prices" };

export default async function ServicesPage() {
  const { supabase, business } = await requireBusiness();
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
      <ServiceManager services={(data ?? []) as ServiceRow[]} />
    </>
  );
}
