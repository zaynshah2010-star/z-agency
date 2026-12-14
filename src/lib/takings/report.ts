import { formatMoney, type CountryCode } from "../knowledge/country";
import type { Lang } from "../i18n/languages";

export interface PaymentRecord {
  id: string;
  staff_id: string | null;
  staff_name: string | null;
  service_name: string;
  amount: number | string;
  method: "cash" | "card";
  created_at: string;
  voided_at: string | null;
  void_reason: string | null;
  voided_by: "till" | "owner" | null;
}

export interface BarberTotal {
  name: string;
  customers: number;
  total: number;
  cash: number;
  card: number;
  /** null when no commission rate is set for the barber. */
  commission: number | null;
}

export interface DaySummary {
  customers: number;
  total: number;
  cash: number;
  card: number;
  barbers: BarberTotal[];
  services: { name: string; count: number; total: number }[];
  voids: { name: string; service: string; amount: number; reason: string | null; by: "till" | "owner" | null }[];
}

const NO_BARBER = "—";
const round = (n: number) => Math.round(n * 100) / 100;

/** Totals for a day. Voided payments are left out of every total and listed on their own. */
export function summarise(payments: PaymentRecord[], commissions: Map<string, number | null> = new Map()): DaySummary {
  const live = payments.filter((p) => !p.voided_at);
  const barbers = new Map<string, BarberTotal & { key: string }>();
  const services = new Map<string, { name: string; count: number; total: number }>();
  let cash = 0;
  let card = 0;
  for (const p of live) {
    const amount = Number(p.amount);
    if (p.method === "cash") cash += amount;
    else card += amount;
    const key = p.staff_id ?? `name:${p.staff_name ?? NO_BARBER}`;
    const b = barbers.get(key) ?? { key, name: p.staff_name ?? NO_BARBER, customers: 0, total: 0, cash: 0, card: 0, commission: null };
    b.customers += 1;
    b.total += amount;
    if (p.method === "cash") b.cash += amount;
    else b.card += amount;
    barbers.set(key, b);
    const s = services.get(p.service_name) ?? { name: p.service_name, count: 0, total: 0 };
    s.count += 1;
    s.total += amount;
    services.set(p.service_name, s);
  }
  const barberList = [...barbers.values()]
    .map(({ key, ...b }) => {
      const rate = key.startsWith("name:") ? null : (commissions.get(key) ?? null);
      return { ...b, total: round(b.total), cash: round(b.cash), card: round(b.card), commission: rate === null ? null : round((b.total * rate) / 100) };
    })
    .sort((a, b) => b.total - a.total);
  return {
    customers: live.length,
    total: round(cash + card),
    cash: round(cash),
    card: round(card),
    barbers: barberList,
    services: [...services.values()].map((s) => ({ ...s, total: round(s.total) })).sort((a, b) => b.count - a.count || b.total - a.total),
    voids: payments
      .filter((p) => p.voided_at)
      .map((p) => ({ name: p.staff_name ?? NO_BARBER, service: p.service_name, amount: Number(p.amount), reason: p.void_reason, by: p.voided_by })),
  };
}

const WORDS: Record<Lang, {
  title: string; customers: string; total: string; cash: string; card: string; byBarber: string; topServices: string;
  voided: string; none: string; commission: string; byOwner: string; onTill: string; feedback: string; low: string;
}> = {
  en: { title: "End-of-day report", customers: "Customers", total: "Total", cash: "Cash", card: "Card", byBarber: "By barber", topServices: "Top services", voided: "Cancelled payments", none: "No payments logged today.", commission: "commission", byOwner: "by owner", onTill: "on the till", feedback: "Customer feedback", low: "Unhappy customers" },
  ar: { title: "تقرير نهاية اليوم", customers: "العملاء", total: "الإجمالي", cash: "نقدًا", card: "بطاقة", byBarber: "حسب الحلاق", topServices: "أكثر الخدمات", voided: "مدفوعات ملغاة", none: "لم تُسجّل أي مدفوعات اليوم.", commission: "عمولة", byOwner: "من المالك", onTill: "من الجهاز", feedback: "تقييم العملاء", low: "عملاء غير راضين" },
  ur: { title: "دن کے اختتام کی رپورٹ", customers: "گاہک", total: "کل", cash: "نقد", card: "کارڈ", byBarber: "حجام کے حساب سے", topServices: "سب سے زیادہ سروسز", voided: "منسوخ ادائیگیاں", none: "آج کوئی ادائیگی درج نہیں ہوئی۔", commission: "کمیشن", byOwner: "مالک نے", onTill: "ڈیوائس پر", feedback: "گاہکوں کی رائے", low: "ناراض گاہک" },
  hi: { title: "दिन के अंत की रिपोर्ट", customers: "ग्राहक", total: "कुल", cash: "नकद", card: "कार्ड", byBarber: "नाई के हिसाब से", topServices: "सबसे ज़्यादा सेवाएँ", voided: "रद्द भुगतान", none: "आज कोई भुगतान दर्ज नहीं हुआ।", commission: "कमीशन", byOwner: "मालिक ने", onTill: "डिवाइस पर", feedback: "ग्राहकों का फ़ीडबैक", low: "नाराज़ ग्राहक" },
};

/** The report as one WhatsApp-ready message. */
export interface ReportFeedback {
  count: number;
  average: number | null;
  low: { staff_name: string | null; rating: number; comment: string | null }[];
}

export function reportText(s: DaySummary, opts: { shopName: string; dateLabel: string; country: CountryCode; lang?: Lang; feedback?: ReportFeedback }): string {
  const w = WORDS[opts.lang ?? "en"];
  const m = (n: number) => formatMoney(n, opts.country);
  const lines = [`*${w.title}*`, `${opts.shopName} · ${opts.dateLabel}`, ""];
  const fb = opts.feedback;
  const feedbackLines = (): string[] => {
    if (!fb || fb.count === 0) return [];
    const out = ["", `*${w.feedback}*: ${fb.average} ★ (${fb.count})`];
    if (fb.low.length > 0) {
      out.push(`${w.low}: ${fb.low.length}`);
      for (const f of fb.low.slice(0, 5)) out.push(`${"★".repeat(f.rating)} ${f.staff_name ?? ""}${f.comment ? ` – “${f.comment.slice(0, 140)}”` : ""}`.trim());
    }
    return out;
  };
  if (s.customers === 0 && s.voids.length === 0) return [...lines, w.none, ...feedbackLines()].join("\n");
  lines.push(`${w.customers}: ${s.customers}`, `${w.total}: ${m(s.total)}`, `${w.cash}: ${m(s.cash)} · ${w.card}: ${m(s.card)}`);
  if (s.barbers.length > 0) {
    lines.push("", `*${w.byBarber}*`);
    for (const b of s.barbers) {
      lines.push(`${b.name}: ${b.customers} · ${m(b.total)}${b.commission !== null ? ` (${w.commission} ${m(b.commission)})` : ""}`);
    }
  }
  if (s.services.length > 0) {
    lines.push("", `*${w.topServices}*`);
    for (const sv of s.services.slice(0, 5)) lines.push(`${sv.name} ×${sv.count}`);
  }
  if (s.voids.length > 0) {
    lines.push("", `*${w.voided}: ${s.voids.length}*`);
    for (const v of s.voids) lines.push(`${v.name}: ${v.service} ${m(v.amount)} (${v.by === "owner" ? w.byOwner : w.onTill}${v.reason ? `: ${v.reason}` : ""})`);
  }
  lines.push(...feedbackLines());
  return lines.join("\n");
}
