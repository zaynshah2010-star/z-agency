"use client";

import { Banknote, CreditCard, LoaderCircle, Plus, QrCode, RotateCcw, X } from "lucide-react";
import { useEffect, useState } from "react";
import type { CountryCode } from "@/lib/knowledge/country";
import { Money } from "@/components/ui/money";
import type { ReactNode } from "react";
import { isLang, LANG_META, LANGS, type Lang } from "@/lib/i18n/languages";
import { cn } from "@/lib/utils";
import type { TillBarber, TillService } from "@/lib/takings/till";

type Method = "card" | "cash";
type Today = Record<string, { customers: number; total: number }>;

const T: Record<Lang, Record<string, string>> = {
  en: { who: "Who’s cutting?", noBarber: "Shop", paid: "Paid by", card: "Card", cash: "Cash", tap: "Tap the service", other: "Other", amount: "Amount", save: "Save", cancel: "Cancel", logged: "Logged", undo: "Undo", undone: "Undone", today: "today", customers: "customers", commission: "commission", offline: "No internet. The payment wasn’t saved, try again.", from: "from", feedback: "Feedback", scan: "Scan to rate your visit", close: "Close", noServices: "Add services and prices in Zagency, or use Other." },
  ar: { who: "مين يحلق؟", noBarber: "المحل", paid: "طريقة الدفع", card: "بطاقة", cash: "نقدًا", tap: "اضغط على الخدمة", other: "أخرى", amount: "المبلغ", save: "حفظ", cancel: "إلغاء", logged: "تم التسجيل", undo: "تراجع", undone: "تم التراجع", today: "اليوم", customers: "عملاء", commission: "عمولة", offline: "لا يوجد إنترنت. لم يُحفظ الدفع، حاول مرة أخرى.", from: "من", feedback: "التقييم", scan: "امسح الرمز لتقييم زيارتك", close: "إغلاق", noServices: "أضف الخدمات والأسعار في Zagency، أو استخدم أخرى." },
  ur: { who: "کون کاٹ رہا ہے؟", noBarber: "دکان", paid: "ادائیگی", card: "کارڈ", cash: "نقد", tap: "سروس پر ٹیپ کریں", other: "دیگر", amount: "رقم", save: "محفوظ کریں", cancel: "منسوخ", logged: "درج ہو گیا", undo: "واپس لیں", undone: "واپس لے لیا", today: "آج", customers: "گاہک", commission: "کمیشن", offline: "انٹرنیٹ نہیں۔ ادائیگی محفوظ نہیں ہوئی، دوبارہ کوشش کریں۔", from: "سے شروع", feedback: "رائے", scan: "اپنے وزٹ کی ریٹنگ کے لیے اسکین کریں", close: "بند کریں", noServices: "Zagency میں سروسز اور قیمتیں شامل کریں، یا دیگر استعمال کریں۔" },
  hi: { who: "कौन काट रहा है?", noBarber: "दुकान", paid: "भुगतान", card: "कार्ड", cash: "नकद", tap: "सेवा पर टैप करें", other: "अन्य", amount: "रकम", save: "सेव करें", cancel: "रद्द", logged: "दर्ज हो गया", undo: "वापस लें", undone: "वापस लिया", today: "आज", customers: "ग्राहक", commission: "कमीशन", offline: "इंटरनेट नहीं है। भुगतान सेव नहीं हुआ, फिर से कोशिश करें।", from: "से शुरू", feedback: "फ़ीडबैक", scan: "अपने अनुभव को रेट करने के लिए स्कैन करें", close: "बंद करें", noServices: "Zagency में सेवाएँ और कीमतें जोड़ें, या अन्य इस्तेमाल करें।" },
};

const STORE = "zag_till";

export function TillScreen({
  token,
  shopName,
  country,
  services,
  barbers,
  initialToday,
}: {
  token: string;
  shopName: string;
  country: CountryCode;
  services: TillService[];
  barbers: TillBarber[];
  initialToday: Today;
}) {
  const [lang, setLang] = useState<Lang>("en");
  const [barberId, setBarberId] = useState<string | null>(barbers[0]?.id ?? null);
  const [method, setMethod] = useState<Method>("card");
  const [today, setToday] = useState<Today>(initialToday);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [last, setLast] = useState<{ id: string; text: ReactNode; at: number; qr: string | null } | null>(null);
  const [showQr, setShowQr] = useState<string | null>(null);
  const [pad, setPad] = useState<{ service: TillService | null; value: string } | null>(null);
  const t = T[lang];
  const money = (n: number) => <Money value={n} country={country} />;

  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(STORE) ?? "{}") as { lang?: string; barberId?: string };
      if (isLang(saved.lang)) setLang(saved.lang);
      else {
        const b = navigator.language?.slice(0, 2);
        if (isLang(b)) setLang(b);
      }
      if (saved.barberId && barbers.some((b) => b.id === saved.barberId)) setBarberId(saved.barberId);
    } catch {
      // storage unavailable
    }
  }, [barbers]);

  useEffect(() => {
    try {
      localStorage.setItem(STORE, JSON.stringify({ lang, barberId }));
    } catch {
      // storage unavailable
    }
  }, [lang, barberId]);

  // The undo offer lasts two minutes.
  useEffect(() => {
    if (!last) return;
    const left = 120_000 - (Date.now() - last.at);
    const id = window.setTimeout(() => setLast(null), Math.max(0, left));
    return () => window.clearTimeout(id);
  }, [last]);

  async function call(body: Record<string, unknown>) {
    const res = await fetch(`/api/till/${token}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const data = (await res.json().catch(() => null)) as { error?: string; paymentId?: string; amount?: number; service?: string; feedbackQr?: string | null; today?: Today } | null;
    if (!res.ok) throw new Error(data?.error ?? "error");
    if (data?.today) setToday(data.today);
    return data;
  }

  async function pay(service: TillService | null, amount: number | null) {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const data = await call({ barberId, serviceId: service?.id ?? null, amount, method });
      const name = service?.name ?? t.other;
      setLast({
        id: data!.paymentId!,
        text: (
          <>
            {t.logged}: {name} · {money(data!.amount!)} · {method === "card" ? t.card : t.cash}
          </>
        ),
        at: Date.now(),
        qr: data!.feedbackQr ?? null,
      });
      setMethod("card");
      setPad(null);
    } catch (e) {
      setError(e instanceof TypeError ? t.offline : (e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function undo() {
    if (!last || busy) return;
    setBusy(true);
    try {
      await call({ action: "undo", paymentId: last.id });
      setLast(null);
      setError(null);
    } catch (e) {
      setError(e instanceof TypeError ? t.offline : (e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  function tapService(s: TillService) {
    if (s.price !== null && !s.priceFrom) void pay(s, null);
    else setPad({ service: s, value: s.price !== null ? String(s.price) : "" });
  }

  const me = barbers.find((b) => b.id === barberId) ?? null;
  const mine = today[barberId ?? "none"] ?? { customers: 0, total: 0 };
  const myCommission = me?.commission != null ? Math.round(mine.total * me.commission) / 100 : null;

  return (
    <main lang={lang} dir={LANG_META[lang].dir} className="mx-auto flex min-h-dvh max-w-3xl flex-col gap-5 px-4 py-5 sm:px-6">
      <header className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate text-[17px] font-medium text-chalk">{shopName}</p>
          <p className="text-[14px] text-soft" aria-live="polite">
            {(me?.name ?? t.noBarber)} {t.today}: {mine.customers} {t.customers} · {money(mine.total)}
            {myCommission !== null ? (
              <>
                {" · "}
                {t.commission} {money(myCommission)}
              </>
            ) : null}
          </p>
        </div>
        <select
          value={lang}
          onChange={(e) => isLang(e.target.value) && setLang(e.target.value)}
          aria-label="Language"
          className="h-10 rounded-full border border-line-strong bg-transparent px-3 text-[14px] text-soft"
        >
          {LANGS.map((l) => (
            <option key={l} value={l} className="bg-charcoal">
              {LANG_META[l].native}
            </option>
          ))}
        </select>
      </header>

      {barbers.length > 0 ? (
        <section aria-label={t.who}>
          <p className="mb-2 text-[14px] text-mute">{t.who}</p>
          <div className="flex flex-wrap gap-2">
            {barbers.map((b) => (
              <button
                key={b.id}
                type="button"
                onClick={() => setBarberId(b.id)}
                aria-pressed={b.id === barberId}
                className={cn(
                  "h-12 rounded-full border px-5 text-[16px] transition-colors",
                  b.id === barberId ? "border-brass bg-brass text-ink" : "border-line-strong text-soft hover:text-chalk",
                )}
              >
                {b.name}
              </button>
            ))}
          </div>
        </section>
      ) : null}

      <section aria-label={t.paid}>
        <p className="mb-2 text-[14px] text-mute">{t.paid}</p>
        <div className="grid grid-cols-2 gap-2">
          {(["card", "cash"] as const).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => setMethod(m)}
              aria-pressed={method === m}
              className={cn(
                "flex h-14 items-center justify-center gap-2 rounded-xl border text-[17px] transition-colors",
                method === m ? "border-brass bg-brass/15 text-chalk" : "border-line-strong text-soft",
              )}
            >
              {m === "card" ? <CreditCard className="h-5 w-5" aria-hidden="true" /> : <Banknote className="h-5 w-5" aria-hidden="true" />}
              {m === "card" ? t.card : t.cash}
            </button>
          ))}
        </div>
      </section>

      <section aria-label={t.tap} className="flex-1">
        <p className="mb-2 text-[14px] text-mute">{t.tap}</p>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {services.map((s) => (
            <button
              key={s.id}
              type="button"
              disabled={busy}
              onClick={() => tapService(s)}
              className="flex min-h-24 flex-col items-center justify-center gap-1 rounded-xl border border-line-strong bg-charcoal px-3 py-4 text-center transition-colors hover:border-brass/60 active:scale-[0.98] disabled:opacity-60"
            >
              <span className="text-[17px] font-medium text-chalk">{s.name}</span>
              <span className="text-[14px] text-soft">
                {s.price === null ? (
                  t.amount
                ) : (
                  <>
                    {s.priceFrom ? `${t.from} ` : ""}
                    {money(s.price)}
                  </>
                )}
              </span>
            </button>
          ))}
          <button
            type="button"
            disabled={busy}
            onClick={() => setPad({ service: null, value: "" })}
            className="flex min-h-24 flex-col items-center justify-center gap-1 rounded-xl border border-dashed border-line-strong px-3 py-4 text-soft transition-colors hover:text-chalk disabled:opacity-60"
          >
            <Plus className="h-5 w-5" aria-hidden="true" />
            <span className="text-[16px]">{t.other}</span>
          </button>
        </div>
        {services.length === 0 ? <p className="mt-3 text-[14px] text-mute">{t.noServices}</p> : null}
      </section>

      {pad ? (
        <form
          className="rounded-xl border border-brass/50 bg-charcoal p-4"
          onSubmit={(e) => {
            e.preventDefault();
            const n = Number(pad.value.replace(",", "."));
            if (Number.isFinite(n) && n > 0) void pay(pad.service, n);
          }}
        >
          <label htmlFor="till-amount" className="text-[14px] text-mute">
            {(pad.service?.name ?? t.other)} · {t.amount}
          </label>
          <div className="mt-2 flex gap-2">
            <input
              id="till-amount"
              autoFocus
              inputMode="decimal"
              dir="ltr"
              value={pad.value}
              onChange={(e) => setPad({ ...pad, value: e.target.value.replace(/[^0-9.,]/g, "") })}
              className="h-14 min-w-0 flex-1 rounded-xl border border-line-strong bg-ink/50 px-4 text-[22px] text-chalk focus:border-brass/60 focus:outline-none"
            />
            <button type="submit" disabled={busy} className="h-14 rounded-xl bg-brass px-6 text-[17px] font-medium text-ink disabled:opacity-60">
              {busy ? <LoaderCircle className="h-5 w-5 animate-spin" aria-hidden="true" /> : t.save}
            </button>
            <button type="button" onClick={() => setPad(null)} aria-label={t.cancel} className="h-14 rounded-xl border border-line-strong px-4 text-soft">
              <X className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>
        </form>
      ) : null}

      <div aria-live="assertive" className="min-h-14">
        {error ? <p className="rounded-xl border border-ember/40 bg-ember/10 px-4 py-3 text-[15px] text-ember">{error}</p> : null}
        {!error && last ? (
          <div className="flex items-center justify-between gap-3 rounded-xl border border-sage/40 bg-sage/10 px-4 py-3">
            <p className="text-[15px] text-chalk">{last.text}</p>
            {last.qr ? (
              <button type="button" onClick={() => setShowQr(last.qr)} className="flex h-10 shrink-0 items-center gap-1.5 rounded-lg bg-brass px-3 text-[14px] font-medium text-ink">
                <QrCode className="h-4 w-4" aria-hidden="true" />
                {t.feedback}
              </button>
            ) : null}
            <button type="button" onClick={() => void undo()} disabled={busy} className="flex h-10 shrink-0 items-center gap-1.5 rounded-lg border border-line-strong px-3 text-[14px] text-soft">
              <RotateCcw className="h-4 w-4" aria-hidden="true" />
              {t.undo}
            </button>
          </div>
        ) : null}
      </div>
      {showQr ? (
        <div className="fixed inset-0 z-50 flex flex-col items-center justify-center gap-5 bg-ink/95 p-6" role="dialog" aria-modal="true" aria-label={t.scan}>
          <p className="text-center text-[22px] font-medium text-chalk">{t.scan}</p>
          {/* Our own server made this SVG from the feedback link; it holds no user text. */}
          <div className="w-full max-w-[340px] rounded-2xl bg-white p-4 [&_svg]:h-auto [&_svg]:w-full" dangerouslySetInnerHTML={{ __html: showQr }} />
          <button type="button" onClick={() => setShowQr(null)} className="h-12 rounded-xl border border-line-strong px-8 text-[16px] text-soft">
            {t.close}
          </button>
        </div>
      ) : null}
    </main>
  );
}
