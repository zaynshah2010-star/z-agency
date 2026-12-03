import { ScrollText } from "lucide-react";
import Link from "next/link";
import { EmptyState, PageHeader, Panel } from "@/components/ui/panel";
import { AUDIT_LABELS, loadAudit } from "@/lib/admin/shops";
import { requireAdmin } from "@/lib/auth/admin";
import { formatDateTime } from "@/lib/time";

export const metadata = { title: "Audit log" };

export default async function AuditPage() {
  const { supabase } = await requireAdmin();
  const entries = await loadAudit(supabase, 200);

  return (
    <>
      <PageHeader
        title="Audit log"
        description="Every sensitive admin action: pausing and reactivating shops, opening conversation access and reading conversations. Entries can't be edited or deleted, even from the database."
      />
      <Panel bodyClassName="p-0 sm:p-0">
        {entries.length === 0 ? (
          <EmptyState icon={<ScrollText className="h-7 w-7" />} title="No admin actions yet">
            The first time an admin pauses a shop or opens its conversations, it's recorded here.
          </EmptyState>
        ) : (
          <ul className="divide-y divide-line">
            {entries.map((a) => (
              <li key={a.id} className="grid gap-1 px-5 py-4 text-sm sm:grid-cols-[150px_minmax(0,1fr)_minmax(0,220px)] sm:gap-6 sm:px-6">
                <span className="tnum text-xs text-mute sm:pt-0.5">{formatDateTime(a.created_at)}</span>
                <div className="min-w-0">
                  <p className="text-chalk">
                    <span className="font-medium">{AUDIT_LABELS[a.action] ?? a.action}</span>
                    {a.business_id ? (
                      <>
                        {" "}
                        <Link href={`/admin/businesses/${a.business_id}`} className="text-brass hover:underline">
                          {a.business_name}
                        </Link>
                      </>
                    ) : a.business_name ? (
                      <span className="text-soft"> {a.business_name}</span>
                    ) : null}
                  </p>
                  {typeof a.details.reason === "string" ? <p className="mt-0.5 text-[13px] text-mute">“{a.details.reason}”</p> : null}
                </div>
                <span className="truncate text-[13px] text-soft sm:text-right">{a.admin_email}</span>
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </>
  );
}
