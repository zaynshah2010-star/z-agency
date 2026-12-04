import { CalendarCheck, Mail, Phone } from "lucide-react";
import { DemoStatusForm } from "@/components/admin/demo-status-form";
import { Badge } from "@/components/ui/badge";
import { EmptyState, PageHeader, Panel } from "@/components/ui/panel";
import { requireAdmin } from "@/lib/auth/admin";
import { formatDateTime, formatRelative } from "@/lib/time";
import { DEMO_PACKAGE_LABELS, isDemoPackage, isRequestType, REQUEST_TYPE_LABELS } from "@/lib/validation/demo";

export const metadata = { title: "Demo requests and waitlists" };

type Row = {
  id: string;
  name: string;
  shop_name: string;
  email: string;
  phone: string | null;
  package: string;
  message: string | null;
  status: "new" | "contacted" | "closed";
  request_type?: string;
  created_at: string;
};

export default async function DemoRequestsPage() {
  const { supabase } = await requireAdmin();
  const { data, error } = await supabase.rpc("admin_list_demo_requests", { p_limit: 200 });
  if (error) throw new Error(`Could not load demo requests: ${error.message}`);
  const rows = (data ?? []) as Row[];
  const open = rows.filter((r) => r.status === "new").length;
  const waitlist = rows.filter((r) => r.request_type && r.request_type !== "demo").length;

  return (
    <>
      <PageHeader
        title="Demo requests and waitlists"
        description={`From the website's "Book a demo" form and the WhatsApp and phone waitlists (${waitlist} on a waitlist). ${open} waiting for a reply.`}
      />
      <Panel bodyClassName="p-0 sm:p-0">
        {rows.length === 0 ? (
          <EmptyState icon={<CalendarCheck className="h-7 w-7" />} title="No demo requests yet">
            When a barbershop books a demo or joins a waitlist on your website, it appears here.
          </EmptyState>
        ) : (
          <ul className="divide-y divide-line">
            {rows.map((r) => (
              <li key={r.id} className="grid gap-4 px-5 py-5 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-start sm:px-6">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                    <p className="text-[15px] font-medium text-chalk">{r.shop_name}</p>
                    {isRequestType(r.request_type) && r.request_type !== "demo" ? (
                      <Badge tone="steel">{REQUEST_TYPE_LABELS[r.request_type]}</Badge>
                    ) : (
                      <Badge tone={r.package === "complete" ? "brass" : "mute"}>{isDemoPackage(r.package) ? DEMO_PACKAGE_LABELS[r.package] : r.package}</Badge>
                    )}
                    <span className="text-xs text-mute" title={formatDateTime(r.created_at)}>
                      {formatRelative(r.created_at)}
                    </span>
                  </div>
                  <div className="mt-2 flex flex-wrap items-center gap-x-5 gap-y-1.5 text-[13.5px]">
                    <span className="text-soft">{r.name}</span>
                    <a href={`mailto:${r.email}`} className="inline-flex items-center gap-1.5 text-brass hover:underline">
                      <Mail className="h-3.5 w-3.5" aria-hidden="true" />
                      {r.email}
                    </a>
                    {r.phone ? (
                      <a href={`tel:${r.phone.replace(/[^\d+]/g, "")}`} className="inline-flex items-center gap-1.5 text-brass hover:underline">
                        <Phone className="h-3.5 w-3.5" aria-hidden="true" />
                        {r.phone}
                      </a>
                    ) : null}
                  </div>
                  {r.message ? <p className="mt-2 max-w-[65ch] whitespace-pre-line text-sm leading-relaxed text-mute">“{r.message}”</p> : null}
                </div>
                <DemoStatusForm id={r.id} status={r.status} />
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </>
  );
}
