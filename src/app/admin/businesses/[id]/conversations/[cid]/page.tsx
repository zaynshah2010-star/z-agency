import { ArrowLeft, Lock } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireAdmin } from "@/lib/auth/admin";
import { formatDateTime } from "@/lib/time";
import { cn, isUuid } from "@/lib/utils";

export const metadata = { title: "Conversation" };

type Msg = { sender: "customer" | "assistant" | "staff" | "system"; message: string; created_at: string };

/** Reading a transcript requires open support access and writes an audit entry (done in the database). */
export default async function AdminConversationPage({ params }: { params: Promise<{ id: string; cid: string }> }) {
  const { id, cid } = await params;
  if (!isUuid(id) || !isUuid(cid)) notFound();
  const { supabase } = await requireAdmin();

  const { data, error } = await supabase.rpc("admin_conversation_messages", { p_conversation_id: cid });
  const back = (
    <Link href={`/admin/businesses/${id}`} className="mb-6 inline-flex items-center gap-1.5 text-sm text-mute hover:text-chalk">
      <ArrowLeft className="h-4 w-4" aria-hidden="true" />
      Back to shop
    </Link>
  );

  if (error) {
    return (
      <>
        {back}
        <div className="mx-auto max-w-md py-16 text-center">
          <Lock className="mx-auto h-7 w-7 text-mute" aria-hidden="true" />
          <h1 className="mt-4 text-lg font-medium text-chalk">This conversation is locked</h1>
          <p className="mt-2 text-sm leading-relaxed text-mute">Support access has expired or hasn't been opened. Open it again from the shop's page, with a reason.</p>
        </div>
      </>
    );
  }

  const msgs = (data ?? []) as Msg[];
  return (
    <>
      {back}
      <section className="mx-auto max-w-3xl rounded-2xl border border-line bg-charcoal">
        <header className="border-b border-line px-6 py-4">
          <h1 className="type-display text-[22px] text-chalk">Conversation</h1>
          <p className="mt-1 text-[13px] text-mute">Viewed under support access. This view is recorded in the audit log.</p>
        </header>
        <ol className="space-y-3 px-5 py-5 sm:px-6">
          {msgs.map((m, i) =>
            m.sender === "system" ? (
              <li key={i} className="text-center text-xs text-mute">
                {m.message}
              </li>
            ) : (
              <li key={i} className={cn("flex flex-col", m.sender === "customer" ? "items-start" : "items-end")}>
                <div
                  className={cn(
                    "max-w-[85%] whitespace-pre-wrap rounded-2xl px-3.5 py-2.5 text-[14px] leading-relaxed text-chalk",
                    m.sender === "customer" ? "rounded-bl-md bg-graphite" : "rounded-br-md border border-brass/25 bg-brass/[0.07]",
                  )}
                >
                  {m.message}
                </div>
                <span className="mt-1 px-1 text-[11px] text-mute">
                  {m.sender === "customer" ? "Customer" : m.sender === "staff" ? "Staff" : "Assistant"}, {formatDateTime(m.created_at)}
                </span>
              </li>
            ),
          )}
          {msgs.length === 0 ? <li className="py-8 text-center text-sm text-mute">No messages.</li> : null}
        </ol>
      </section>
    </>
  );
}
