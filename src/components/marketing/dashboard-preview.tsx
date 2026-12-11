/**
 * A faithful preview of the barbershop dashboard's conversation list, built from the same colours and
 * badges, filled with example data from the fictional demo shop. Clearly captioned as example data.
 */
import { englishT, type Translate } from "@/lib/i18n/translate";

const ROWS = [
  { q: "How much is a skin fade?", meta: "2 messages", when: "2 min ago", badge: null },
  { q: "Are you open on Sunday?", meta: "2 messages", when: "25 min ago", badge: null },
  { q: "My cut yesterday was uneven, can I speak to someone?", meta: "4 messages", when: "1 hr ago", badge: "Asked for a person" },
  { q: "Can I bring my son in for a kids cut?", meta: "3 messages", when: "Yesterday", badge: null },
];

export function DashboardPreview({ t = englishT }: { t?: Translate }) {
  return (
    <figure className="overflow-hidden rounded-2xl border border-line bg-charcoal">
      <div aria-hidden="true">
        <div className="flex items-center justify-between border-b border-line px-5 py-4">
          <div>
            <p className="text-[15px] font-medium text-chalk">{t("Conversations")}</p>
            <p className="mt-0.5 text-[12.5px] text-mute">The Groom Room</p>
          </div>
          <span className="rounded-full border border-line-strong px-2.5 py-1 text-[12px] text-soft">{t("This month")}</span>
        </div>
        <ul className="divide-y divide-line">
          {ROWS.map((r) => (
            <li key={r.q} className="flex items-start gap-3 px-5 py-3.5">
              <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-line-strong" />
              <div className="min-w-0 flex-1">
                <p className="truncate text-[14px] text-chalk">{t(r.q)}</p>
                <p className="mt-0.5 text-[12.5px] text-mute">
                  {t("Website chat, {meta}", { meta: t(r.meta) })}
                </p>
              </div>
              <div className="flex shrink-0 flex-col items-end gap-1">
                <span className="text-[12px] text-mute">{t(r.when)}</span>
                {r.badge ? <span className="rounded-full border border-line-strong px-2 py-0.5 text-[11.5px] text-soft">{t(r.badge)}</span> : null}
              </div>
            </li>
          ))}
        </ul>
      </div>
      <figcaption className="border-t border-line px-5 py-3 text-[12.5px] text-mute">
        {t("Your dashboard, shown with example conversations from the demo shop. Conversations are listed here for you to read back.")}
      </figcaption>
    </figure>
  );
}
