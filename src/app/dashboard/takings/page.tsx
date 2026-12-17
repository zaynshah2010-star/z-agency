import { ChevronLeft, ChevronRight, Star, Wallet } from "lucide-react";
import { CopyField } from "@/components/ui/copy-button";
import { getAppUrl } from "@/lib/env";
import { summariseFeedback, type FeedbackRecord } from "@/lib/feedback/service";
import { VOICE_BUCKET } from "@/lib/feedback/voice";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import { qrSvg } from "@/lib/qr";
import Link from "next/link";
import { AreaLocked } from "@/components/dashboard/plan-lock";
import { NewTillForm, ReportCard, VoidPaymentForm } from "@/components/takings/owner-tools";
import { buttonClass } from "@/components/ui/button";
import { ConfirmDelete } from "@/components/ui/confirm-delete";
import { EmptyState, PageHeader, Panel } from "@/components/ui/panel";
import { revokeTill } from "@/app/dashboard/actions";
import { requireArea } from "@/lib/auth/context";
import { COUNTRIES, isCountry } from "@/lib/knowledge/country";
import { Money } from "@/components/ui/money";
import { dayBounds, isDay, shiftDay, timeIn, todayIn } from "@/lib/takings/day";
import { summarise, type PaymentRecord } from "@/lib/takings/report";

export const metadata = { title: "Takings" };
export const dynamic = "force-dynamic";

export default async function TakingsPage({ searchParams }: { searchParams: Promise<{ date?: string }> }) {
  const { supabase, business, access, allowed } = await requireArea("takings");
  if (!allowed) return <AreaLocked title="Takings" status={access.status} />;

  const country = isCountry(business.country) ? business.country : "GB";
  const timeZone = COUNTRIES[country].timeZone;
  const today = todayIn(timeZone);
  const { date } = await searchParams;
  const day = isDay(date) && date <= today ? date : today;
  const { start, end } = dayBounds(day, timeZone);

  const [payments, staff, tills, feedback] = await Promise.all([
    supabase
      .from("payments")
      .select("id, staff_id, staff_name, service_name, amount, method, created_at, voided_at, void_reason, voided_by")
      .eq("business_id", business.id)
      .gte("created_at", start.toISOString())
      .lt("created_at", end.toISOString())
      .order("created_at", { ascending: false }),
    supabase.from("staff").select("id, commission_percent").eq("business_id", business.id),
    supabase.from("till_devices").select("id, name, created_at, last_used_at, revoked_at").eq("business_id", business.id).order("created_at"),
    supabase
      .from("feedback")
      .select("id, staff_name, rating, comment, created_at, read_at, voice_path, voice_seconds, voice_transcript")
      .eq("business_id", business.id)
      .gte("created_at", start.toISOString())
      .lt("created_at", end.toISOString())
      .order("created_at", { ascending: false }),
  ]);
  const feedbackRows = (feedback.data ?? []) as FeedbackRecord[];
  const fb = summariseFeedback(feedbackRows);
  // Voice notes sit in a private bucket. These rows were read with the owner's own access, so links are made only for their shop's notes.
  const voicePaths = feedbackRows.map((f) => f.voice_path).filter((p): p is string => !!p);
  const voiceUrls = new Map<string, string>();
  const admin = voicePaths.length > 0 ? getSupabaseAdmin() : null;
  if (admin) {
    const signed = await admin.storage.from(VOICE_BUCKET).createSignedUrls(voicePaths, 60 * 60);
    for (const d of (signed.data ?? []) as { path: string | null; signedUrl: string | null }[]) if (d.path && d.signedUrl) voiceUrls.set(d.path, d.signedUrl);
  }
  const shopFeedbackUrl = `${getAppUrl()}/feedback/${business.slug}`;
  const shopFeedbackQr = await qrSvg(shopFeedbackUrl).catch(() => null);
  if (payments.error) throw new Error(payments.error.message);

  const rows = (payments.data ?? []) as PaymentRecord[];
  const rates = new Map(
    ((staff.data ?? []) as { id: string; commission_percent: number | string | null }[]).map((s) => [s.id, s.commission_percent === null ? null : Number(s.commission_percent)]),
  );
  const summary = summarise(rows, rates);
  const money = (n: number) => <Money value={n} country={country} />;
  const dateLabel = new Intl.DateTimeFormat("en-GB", { timeZone: "UTC", weekday: "short", day: "numeric", month: "short" }).format(new Date(`${day}T12:00:00Z`));
  const activeTills = ((tills.data ?? []) as { id: string; name: string; created_at: string; last_used_at: string | null; revoked_at: string | null }[]).filter((t) => !t.revoked_at);

  return (
    <>
      <PageHeader
        title="Takings"
        description="Every payment your barbers log on the shop tablet, with an end-of-day report you can send on WhatsApp."
        actions={
          <div className="flex items-center gap-1">
            <Link href={`/dashboard/takings?date=${shiftDay(day, -1)}`} aria-label="Previous day" className={buttonClass("secondary", "icon")}>
              <ChevronLeft className="h-4 w-4" aria-hidden="true" />
            </Link>
            <span className="min-w-28 text-center text-[14px] text-chalk">{day === today ? `Today, ${dateLabel}` : dateLabel}</span>
            {day < today ? (
              <Link href={`/dashboard/takings?date=${shiftDay(day, 1)}`} aria-label="Next day" className={buttonClass("secondary", "icon")}>
                <ChevronRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            ) : (
              <span className="h-10 w-10" aria-hidden="true" />
            )}
          </div>
        }
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          ["Customers", summary.customers],
          ["Total", money(summary.total)],
          ["Cash", money(summary.cash)],
          ["Card", money(summary.card)],
        ].map(([label, value]) => (
          <div key={String(label)} className="rounded-2xl border border-line bg-charcoal px-5 py-4">
            <p className="text-[13px] text-mute">{label}</p>
            <p className="tnum mt-1 text-[24px] font-medium text-chalk">{value}</p>
          </div>
        ))}
      </div>

      <div className="mt-6 grid gap-6 xl:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <div className="space-y-6">
          <Panel title="By barber">
            {summary.barbers.length === 0 ? (
              <p className="text-sm text-mute">Nothing logged yet.</p>
            ) : (
              <table className="w-full text-left text-[14px]">
                <thead>
                  <tr className="text-[12.5px] text-mute">
                    <th className="pb-2 font-normal">Barber</th>
                    <th className="pb-2 text-right font-normal">Customers</th>
                    <th className="pb-2 text-right font-normal">Cash</th>
                    <th className="pb-2 text-right font-normal">Card</th>
                    <th className="pb-2 text-right font-normal">Total</th>
                    <th className="pb-2 text-right font-normal">Commission</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {summary.barbers.map((b) => (
                    <tr key={b.name} className="tnum">
                      <td className="py-2.5 text-chalk">{b.name}</td>
                      <td className="py-2.5 text-right text-soft">{b.customers}</td>
                      <td className="py-2.5 text-right text-soft">{money(b.cash)}</td>
                      <td className="py-2.5 text-right text-soft">{money(b.card)}</td>
                      <td className="py-2.5 text-right text-chalk">{money(b.total)}</td>
                      <td className="py-2.5 text-right text-soft">{b.commission === null ? "–" : money(b.commission)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </Panel>

          <Panel title="Payments" description="Newest first. Cancelled payments stay listed and are left out of the totals.">
            {rows.length === 0 ? (
              <EmptyState icon={<Wallet className="h-6 w-6" />} title="No payments this day">
                {activeTills.length === 0 ? "Create a till link below and open it on the shop’s tablet." : "Payments appear here as your barbers tap them."}
              </EmptyState>
            ) : (
              <ul className="divide-y divide-line">
                {rows.map((p) => (
                  <li key={p.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 py-3 text-[14px]">
                    <span className="tnum w-12 text-mute">{timeIn(p.created_at, timeZone)}</span>
                    <span className={p.voided_at ? "text-mute line-through" : "text-chalk"}>{p.service_name}</span>
                    <span className="text-mute">{p.staff_name ?? "No barber"}</span>
                    <span className="text-mute">{p.method === "cash" ? "Cash" : "Card"}</span>
                    <span className={`tnum ms-auto ${p.voided_at ? "text-mute line-through" : "text-chalk"}`}>{money(Number(p.amount))}</span>
                    <span className="w-full sm:w-auto">
                      {p.voided_at ? (
                        <span className="text-[12.5px] text-ember">
                          Cancelled {p.voided_by === "owner" ? "by you" : "on the till"}
                          {p.void_reason ? `: ${p.void_reason}` : ""}
                        </span>
                      ) : (
                        <VoidPaymentForm id={p.id} />
                      )}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
        </div>

        <div className="space-y-6">
          <Panel title="End-of-day report" description="Send it to yourself or a partner on WhatsApp. Automatic sending comes with the WhatsApp receptionist.">
            <ReportCard summary={summary} shopName={business.business_name} dateLabel={dateLabel} country={country} feedback={fb} />
          </Panel>

          <Panel
            title="Customer feedback"
            description={fb.count > 0 ? `${fb.count} rating${fb.count === 1 ? "" : "s"}, average ${fb.average} out of 5.` : "After each payment, the barber can show the customer a QR code to rate their visit and leave a comment or voice note."}
          >
            {feedbackRows.length === 0 ? (
              <p className="text-sm text-mute">No feedback this day.</p>
            ) : (
              <ul className="divide-y divide-line">
                {feedbackRows.map((f) => (
                  <li key={f.id} className="py-3">
                    <div className="flex items-center gap-3 text-[14px]">
                      <span className={`inline-flex items-center gap-0.5 ${f.rating <= 2 ? "text-ember" : "text-brass"}`} aria-label={`${f.rating} out of 5`}>
                        {Array.from({ length: 5 }, (_, i) => (
                          <Star key={i} className={`h-4 w-4 ${i < f.rating ? "fill-current" : "opacity-30"}`} aria-hidden="true" />
                        ))}
                      </span>
                      <span className="text-soft">{f.staff_name ?? "No barber"}</span>
                      <span className="ms-auto text-[12.5px] text-mute">{timeIn(f.created_at, timeZone)}</span>
                    </div>
                    {f.comment ? (
                      <p dir="auto" className="mt-1 text-[14px] leading-relaxed text-chalk">
                        {f.comment}
                      </p>
                    ) : null}
                    {f.voice_path ? (
                      <div className="mt-2 space-y-1.5">
                        {voiceUrls.get(f.voice_path) ? (
                          <audio controls preload="none" src={voiceUrls.get(f.voice_path)} className="h-9 w-full" aria-label={`Voice note, ${f.voice_seconds ?? 0} seconds`} />
                        ) : (
                          <p className="text-[13px] text-mute">Voice note couldn’t be loaded. Refresh to try again.</p>
                        )}
                        {f.voice_transcript ? (
                          <p dir="auto" className="text-[13.5px] leading-relaxed text-soft">
                            <span className="text-mute">Text version: </span>
                            {f.voice_transcript}
                          </p>
                        ) : (
                          <p className="text-[12.5px] text-mute">No text version yet.</p>
                        )}
                      </div>
                    ) : null}
                  </li>
                ))}
              </ul>
            )}
          </Panel>

          <Panel title="Shop feedback card" description="Print this QR or write the link to an NFC card for the counter. Customers can rate any visit and pick their barber.">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
              {shopFeedbackQr ? (
                // Made on our server from the shop's own link; no user text inside.
                <div className="w-36 shrink-0 rounded-xl bg-white p-2 [&_svg]:h-auto [&_svg]:w-full" dangerouslySetInnerHTML={{ __html: shopFeedbackQr }} />
              ) : null}
              <div className="min-w-0 flex-1">
                <CopyField value={shopFeedbackUrl} label="Copy link" />
              </div>
            </div>
          </Panel>

          <Panel title="Top services">
            {summary.services.length === 0 ? (
              <p className="text-sm text-mute">Nothing logged yet.</p>
            ) : (
              <ul className="space-y-2 text-[14px]">
                {summary.services.slice(0, 8).map((s) => (
                  <li key={s.name} className="tnum flex justify-between gap-3">
                    <span className="text-soft">
                      {s.name} <span className="text-mute">×{s.count}</span>
                    </span>
                    <span className="text-chalk">{money(s.total)}</span>
                  </li>
                ))}
              </ul>
            )}
          </Panel>

          <Panel
            title="Till links"
            description="Each tablet or phone in the shop gets its own link. Barbers pick their name, tap the service, and it’s logged. Add barbers and commission under Business info."
          >
            {activeTills.length > 0 ? (
              <ul className="mb-5 divide-y divide-line border-y border-line">
                {activeTills.map((t) => (
                  <li key={t.id} className="flex items-center justify-between gap-4 py-3">
                    <div>
                      <p className="text-sm font-medium text-chalk">{t.name}</p>
                      <p className="text-[12.5px] text-mute">{t.last_used_at ? `Last used ${todayIn(timeZone, new Date(t.last_used_at))} at ${timeIn(t.last_used_at, timeZone)}` : "Not used yet"}</p>
                    </div>
                    <ConfirmDelete action={revokeTill} id={t.id} label="Turn off" />
                  </li>
                ))}
              </ul>
            ) : null}
            <NewTillForm />
          </Panel>
        </div>
      </div>
    </>
  );
}
