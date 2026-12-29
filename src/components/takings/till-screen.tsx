"use client";

import { Banknote, Download, Check, CreditCard, Globe, LoaderCircle, Plus, QrCode, RotateCcw, X } from "lucide-react";
import { useEffect, useState } from "react";
import { formatMoney, type CountryCode } from "@/lib/knowledge/country";
import { Money } from "@/components/ui/money";
import type { ReactNode } from "react";
import { isLang, LANG_META, LANGS, type Lang } from "@/lib/i18n/languages";
import { cn } from "@/lib/utils";
import type { TillBarber, TillService } from "@/lib/takings/till";
import { serviceNameIn } from "@/lib/i18n/service-names";
import { ServiceIcon } from "./service-icon";

type Method = "card" | "cash";
type Today = Record<string, { customers: number; total: number }>;

const T: Record<Lang, Record<string, string>> = {
  en: { receipt: "Receipt", receiptScan: "Scan for your receipt", receiptWait: "Making the receipt…", receiptLate: "The receipt isn’t ready yet. Try again in a moment.", onMachine: "Customer pays on your card machine", whenApproved: "Press Paid when the machine says approved", paidBtn: "Paid", sale: "Sale", language: "Language", inactive: "This till link isn’t active. Ask the owner for a new one.", tooMany: "Too many taps. Wait a moment.", tooLate: "Too late to undo. Ask the owner to cancel it.", method: "Choose cash or card.", enterAmount: "Enter an amount, for example 50.", belowFrom: "That’s below the starting price.", generic: "Something went wrong. Try again.", who: "Who’s cutting?", noBarber: "Shop", paid: "Paid by", card: "Card", cash: "Cash", tap: "Tap the service", other: "Other", amount: "Amount", save: "Save", cancel: "Cancel", logged: "Logged", undo: "Undo", undone: "Undone", today: "today", customers: "customers", commission: "commission", offline: "No internet. The payment wasn’t saved, try again.", from: "from", feedback: "Feedback", scan: "Scan to rate your visit", close: "Close", noServices: "Add services and prices in Zagency, or use Other." },
  ar: { receipt: "الفاتورة", receiptScan: "امسح للحصول على فاتورتك", receiptWait: "جارٍ إنشاء الفاتورة…", receiptLate: "الفاتورة ليست جاهزة بعد. حاول بعد لحظة.", onMachine: "العميل يدفع على جهاز البطاقة", whenApproved: "اضغط «تم الدفع» عندما يظهر «مقبول» على الجهاز", paidBtn: "تم الدفع", sale: "بيع", language: "اللغة", inactive: "رابط الكاشير غير فعّال. اطلب رابطًا جديدًا من صاحب المحل.", tooMany: "ضغطات كثيرة. انتظر لحظة.", tooLate: "فات وقت التراجع. اطلب من صاحب المحل إلغاءه.", method: "اختر نقدًا أو بطاقة.", enterAmount: "أدخل المبلغ، مثل 50.", belowFrom: "المبلغ أقل من السعر الأساسي.", generic: "حدث خطأ. حاول مرة أخرى.", who: "مين يحلق؟", noBarber: "المحل", paid: "طريقة الدفع", card: "بطاقة", cash: "نقدًا", tap: "اضغط على الخدمة", other: "أخرى", amount: "المبلغ", save: "حفظ", cancel: "إلغاء", logged: "تم التسجيل", undo: "تراجع", undone: "تم التراجع", today: "اليوم", customers: "عملاء", commission: "عمولة", offline: "لا يوجد إنترنت. لم يُحفظ الدفع، حاول مرة أخرى.", from: "من", feedback: "التقييم", scan: "امسح الرمز لتقييم زيارتك", close: "إغلاق", noServices: "أضف الخدمات والأسعار في Zagency، أو استخدم أخرى." },
  ur: { receipt: "رسید", receiptScan: "اپنی رسید کے لیے اسکین کریں", receiptWait: "رسید بن رہی ہے…", receiptLate: "رسید ابھی تیار نہیں۔ تھوڑی دیر میں دوبارہ کوشش کریں۔", onMachine: "گاہک آپ کی کارڈ مشین پر ادائیگی کرے", whenApproved: "جب مشین «منظور» دکھائے تو «ادا ہو گیا» دبائیں", paidBtn: "ادا ہو گیا", sale: "فروخت", language: "زبان", inactive: "یہ ٹل لنک فعال نہیں۔ مالک سے نیا لنک لیں۔", tooMany: "بہت زیادہ ٹیپ۔ تھوڑا انتظار کریں۔", tooLate: "واپس لینے کا وقت ختم۔ مالک سے منسوخ کروائیں۔", method: "نقد یا کارڈ منتخب کریں۔", enterAmount: "رقم درج کریں، مثلاً 50۔", belowFrom: "یہ رقم شروع کی قیمت سے کم ہے۔", generic: "کچھ غلط ہو گیا۔ دوبارہ کوشش کریں۔", who: "کون کاٹ رہا ہے؟", noBarber: "دکان", paid: "ادائیگی", card: "کارڈ", cash: "نقد", tap: "سروس پر ٹیپ کریں", other: "دیگر", amount: "رقم", save: "محفوظ کریں", cancel: "منسوخ", logged: "درج ہو گیا", undo: "واپس لیں", undone: "واپس لے لیا", today: "آج", customers: "گاہک", commission: "کمیشن", offline: "انٹرنیٹ نہیں۔ ادائیگی محفوظ نہیں ہوئی، دوبارہ کوشش کریں۔", from: "سے شروع", feedback: "رائے", scan: "اپنے وزٹ کی ریٹنگ کے لیے اسکین کریں", close: "بند کریں", noServices: "Zagency میں سروسز اور قیمتیں شامل کریں، یا دیگر استعمال کریں۔" },
  hi: { receipt: "रसीद", receiptScan: "अपनी रसीद के लिए स्कैन करें", receiptWait: "रसीद बन रही है…", receiptLate: "रसीद अभी तैयार नहीं है। थोड़ी देर में फिर कोशिश करें।", onMachine: "ग्राहक आपकी कार्ड मशीन पर भुगतान करे", whenApproved: "जब मशीन «मंज़ूर» दिखाए तो «भुगतान हो गया» दबाएँ", paidBtn: "भुगतान हो गया", sale: "बिक्री", language: "भाषा", inactive: "यह टिल लिंक चालू नहीं है। मालिक से नया लिंक लें।", tooMany: "बहुत ज़्यादा टैप। थोड़ा रुकें।", tooLate: "वापस लेने का समय खत्म। मालिक से रद्द करवाएँ।", method: "नकद या कार्ड चुनें।", enterAmount: "रकम डालें, जैसे 50।", belowFrom: "यह रकम शुरुआती कीमत से कम है।", generic: "कुछ गलत हुआ। फिर से कोशिश करें।", who: "कौन काट रहा है?", noBarber: "दुकान", paid: "भुगतान", card: "कार्ड", cash: "नकद", tap: "सेवा पर टैप करें", other: "अन्य", amount: "रकम", save: "सेव करें", cancel: "रद्द", logged: "दर्ज हो गया", undo: "वापस लें", undone: "वापस लिया", today: "आज", customers: "ग्राहक", commission: "कमीशन", offline: "इंटरनेट नहीं है। भुगतान सेव नहीं हुआ, फिर से कोशिश करें।", from: "से शुरू", feedback: "फ़ीडबैक", scan: "अपने अनुभव को रेट करने के लिए स्कैन करें", close: "बंद करें", noServices: "Zagency में सेवाएँ और कीमतें जोड़ें, या अन्य इस्तेमाल करें।" },
};

const STORE = "zag_till";

// The server answers in English; show its messages in the till's language.
const SERVER_ERRORS: Record<string, string> = {
  "This till link isn't active. Ask the owner for a new one.": "inactive",
  "Too many taps. Wait a moment.": "tooMany",
  "Too late to undo. Ask the owner to cancel it.": "tooLate",
  "Choose cash or card.": "method",
  "Enter an amount, for example 50 or 47.50.": "enterAmount",
  "That's below the starting price.": "belowFrom",
};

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
  const [last, setLast] = useState<{ id: string; lines: string[]; text: ReactNode; at: number; qr: string | null; zatca: boolean } | null>(null);
  const [receiptBusy, setReceiptBusy] = useState(false);
  const [qrTitle, setQrTitle] = useState<string | null>(null);
  const [showQr, setShowQr] = useState<string | null>(null);
  // Keep the tablet's screen on while the till is open (where the browser allows it).
  useEffect(() => {
    type Lock = { release(): Promise<void> };
    const nav = navigator as Navigator & { wakeLock?: { request(type: "screen"): Promise<Lock> } };
    if (!nav.wakeLock) return;
    let lock: Lock | null = null;
    let stopped = false;
    const take = async () => {
      if (stopped || document.visibilityState !== "visible") return;
      try {
        lock = await nav.wakeLock!.request("screen");
      } catch {
        lock = null;
      }
    };
    const onVisible = () => void take();
    void take();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      stopped = true;
      document.removeEventListener("visibilitychange", onVisible);
      void lock?.release().catch(() => {});
    };
  }, []);

  const [pad, setPad] = useState<{ service: TillService | null; value: string } | null>(null);
  // Card payments wait on this screen until the shop's own card machine approves.
  const [charge, setCharge] = useState<{ service: TillService | null; amount: number | null; shown: number } | null>(null);
  const t = T[lang];
  const nameOf = (s: TillService) => serviceNameIn(s.names, s.name, lang);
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
    const data = (await res.json().catch(() => null)) as { error?: string; paymentId?: string; amount?: number; service?: string; feedbackQr?: string | null; zatca?: boolean; ready?: boolean; url?: string; qr?: string | null; today?: Today } | null;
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
      const name = service ? nameOf(service) : t.other;
      setLast({
        id: data!.paymentId!,
        lines: [shopName, t.receipt, new Date().toLocaleString(lang), data!.paymentId!, name, method === "card" ? t.card : t.cash, formatMoney(data!.amount!, country)],
        text: (
          <>
            {t.logged}: {name} · {money(data!.amount!)} · {method === "card" ? t.card : t.cash}
          </>
        ),
        at: Date.now(),
        qr: data!.feedbackQr ?? null,
        zatca: Boolean(data!.zatca),
      });
      setMethod("card");
      setPad(null);
      setCharge(null);
    } catch (e) {
      setError(e instanceof TypeError ? t.offline : t[SERVER_ERRORS[(e as Error).message] ?? "generic"]);
    } finally {
      setBusy(false);
    }
  }

  /** The ZATCA receipt is made a moment after Paid; wait for it a few seconds, then show its QR. */
  async function showReceipt(download = false) {
    if (!last || receiptBusy) return;
    setReceiptBusy(true);
    setError(null);
    try {
      for (let i = 0; i < 8; i++) {
        if (download && !last.zatca) return await saveImage(last.id, last.lines);
        const data = await call({ action: "receipt", paymentId: last.id });
        if (download) {
          if (!data?.ready || !data.url) {
            await new Promise(resolve => setTimeout(resolve, 800));
            continue;
          }
          const path = new URL(data.url, location.origin).pathname;
          if (!/^\/r\/[a-f0-9-]{36}$/i.test(path)) throw Error();
          const response = await fetch(path, { cache: "no-store" });
          if (!response.ok) throw Error();
          const doc = new DOMParser().parseFromString(await response.text(), "text/html");
          const receipt = doc.querySelector("main > div");
          const code = receipt?.querySelector("svg");
          if (!receipt || !code || !receipt.querySelector("h1")) throw Error();
          const lines = Array.from(receipt.querySelectorAll("p, h1 > span, div > span"))
            .map(el => el.textContent?.trim() || "").filter(Boolean);
          return await saveImage(last.id, lines, code);
        }
        if (data?.ready && data.qr) {
          setQrTitle(t.receiptScan);
          setShowQr(data.qr);
          return;
        }
        await new Promise((r) => setTimeout(r, 1500));
      }
      setError(t.receiptLate);
    } catch (e) {
      setError(e instanceof TypeError ? t.offline : t.generic);
    } finally {
      setReceiptBusy(false);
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
      setError(e instanceof TypeError ? t.offline : t[SERVER_ERRORS[(e as Error).message] ?? "generic"]);
    } finally {
      setBusy(false);
    }
  }

  /** Cash is saved straight away; card first shows the amount to put on the card machine. */
  function take(service: TillService | null, amount: number | null, shown: number) {
    if (method === "card") {
      setError(null);
      setCharge({ service, amount, shown });
    } else void pay(service, amount);
  }

  function tapService(s: TillService) {
    if (s.price !== null && !s.priceFrom) take(s, null, s.price);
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
        <label className="flex h-12 shrink-0 items-center gap-2 rounded-full border border-line-strong px-3 text-soft">
          <Globe className="h-5 w-5" aria-hidden="true" />
          <select
            value={lang}
            onChange={(e) => isLang(e.target.value) && setLang(e.target.value)}
            aria-label={t.language}
            className="bg-transparent text-[16px] text-chalk focus:outline-none"
          >
            {LANGS.map((l) => (
              <option key={l} value={l} className="bg-charcoal">
                {LANG_META[l].native}
              </option>
            ))}
          </select>
        </label>
      </header>

      {barbers.length > 0 ? (
        <section aria-label={t.who}>
          <p className="mb-3 text-[17px] text-soft">{t.who}</p>
          <div className="flex flex-wrap gap-2">
            {barbers.map((b) => (
              <button
                key={b.id}
                type="button"
                onClick={() => setBarberId(b.id)}
                aria-pressed={b.id === barberId}
                className={cn(
                  "flex h-16 items-center gap-3 rounded-full border ps-2 pe-6 text-[19px] font-medium transition-colors",
                  b.id === barberId ? "border-brass bg-brass text-ink" : "border-line-strong text-soft hover:text-chalk",
                )}
              >
                <span
                  aria-hidden="true"
                  className={cn("grid h-12 w-12 place-items-center rounded-full text-[20px] font-semibold", b.id === barberId ? "bg-ink/15" : "bg-graphite text-chalk")}
                >
                  {b.name.trim().charAt(0).toUpperCase()}
                </span>
                {b.name}
              </button>
            ))}
          </div>
        </section>
      ) : null}

      <section aria-label={t.paid}>
        <p className="mb-3 text-[17px] text-soft">{t.paid}</p>
        <div className="grid grid-cols-2 gap-2">
          {(["card", "cash"] as const).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => setMethod(m)}
              aria-pressed={method === m}
              className={cn(
                "flex h-24 items-center justify-center gap-4 rounded-2xl border-2 text-[22px] font-medium transition-colors",
                method === m ? "border-brass bg-brass/15 text-chalk" : "border-line-strong text-soft",
              )}
            >
              {m === "card" ? <CreditCard className="h-10 w-10" aria-hidden="true" /> : <Banknote className="h-10 w-10" aria-hidden="true" />}
              {m === "card" ? t.card : t.cash}
            </button>
          ))}
        </div>
      </section>

      <section aria-label={t.tap} className="flex-1">
        <p className="mb-3 text-[17px] text-soft">{t.tap}</p>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {services.map((s) => (
            <button
              key={s.id}
              type="button"
              disabled={busy}
              onClick={() => tapService(s)}
              className="flex min-h-44 flex-col items-center justify-center gap-2 rounded-2xl border-2 border-line-strong bg-charcoal px-3 py-5 text-center transition-colors hover:border-brass/60 active:scale-[0.97] disabled:opacity-60"
            >
              <span className="grid h-20 w-20 place-items-center rounded-full bg-brass/15 text-brass">
                <ServiceIcon kind={s.icon} className="h-14 w-14" />
              </span>
              <span className="text-[19px] font-semibold leading-tight text-chalk">{nameOf(s)}</span>
              <span className="text-[20px] font-medium text-brass">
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
            className="flex min-h-44 flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-line-strong px-3 py-5 text-soft transition-colors hover:text-chalk disabled:opacity-60"
          >
            <span className="grid h-20 w-20 place-items-center rounded-full bg-graphite">
              <Plus className="h-12 w-12" aria-hidden="true" />
            </span>
            <span className="text-[19px] font-semibold">{t.other}</span>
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
            if (Number.isFinite(n) && n > 0) take(pad.service, n, n);
          }}
        >
          <label htmlFor="till-amount" className="text-[14px] text-mute">
            {pad.service ? nameOf(pad.service) : t.other} · {t.amount}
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
        {last ? (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-sage/40 bg-sage/10 px-4 py-3">
            <p className="text-[15px] text-chalk">{last.text}</p>
            {last.qr ? (
              <button type="button" onClick={() => { setQrTitle(null); setShowQr(last.qr); }} className="flex h-10 shrink-0 items-center gap-1.5 rounded-lg bg-brass px-3 text-[14px] font-medium text-ink">
                <QrCode className="h-4 w-4" aria-hidden="true" />
                {t.feedback}
              </button>
            ) : null}
            <button type="button" disabled={busy || receiptBusy} onClick={() => void showReceipt(true)}
              className="flex min-h-11 items-center gap-2 rounded-lg bg-chalk px-3 text-sm font-medium text-ink disabled:opacity-60">
              {receiptBusy ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
              {{ en: "Download receipt", ar: "\u062a\u062d\u0645\u064a\u0644 \u0627\u0644\u0625\u064a\u0635\u0627\u0644", ur: "\u0631\u0633\u06cc\u062f \u0688\u0627\u0624\u0646 \u0644\u0648\u0688", hi: "\u0930\u0938\u0940\u0926 \u0921\u093e\u0909\u0928\u0932\u094b\u0921" }[lang]}
            </button>
            {last.zatca ? (
              <button type="button" onClick={() => void showReceipt()} disabled={receiptBusy} className="flex h-10 shrink-0 items-center gap-1.5 rounded-lg bg-chalk px-3 text-[14px] font-medium text-ink disabled:opacity-60">
                {receiptBusy ? <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" /> : <QrCode className="h-4 w-4" aria-hidden="true" />}
                {receiptBusy ? t.receiptWait : t.receipt}
              </button>
            ) : null}
            <button type="button" onClick={() => void undo()} disabled={busy || receiptBusy} className="flex h-10 shrink-0 items-center gap-1.5 rounded-lg border border-line-strong px-3 text-[14px] text-soft">
              <RotateCcw className="h-4 w-4" aria-hidden="true" />
              {t.undo}
            </button>
          </div>
        ) : null}
      </div>
      {charge ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink/90 p-4" role="dialog" aria-modal="true" aria-label={t.onMachine}>
          <div className="w-full max-w-[380px] overflow-hidden rounded-[28px] bg-white text-[#16161a] shadow-2xl">
            <div className="flex items-center justify-between gap-3 px-6 pt-6">
              <span className="rounded-md bg-[#16161a] px-2.5 py-1 text-[13px] font-semibold text-white">{t.sale}</span>
              <span className="text-[30px] font-semibold tnum">{money(charge.shown)}</span>
            </div>
            <p className="truncate px-6 pt-1 text-end text-[15px] text-[#6b6b73]">
              {charge.service ? nameOf(charge.service) : t.other}
              {me ? ` · ${me.name}` : ""}
            </p>
            <CardMachineArt className="mx-auto mt-4 h-40 w-auto" />
            <div className="mt-2 flex justify-center gap-2.5" aria-hidden="true">
              {[0, 1, 2, 3].map((i) => (
                <span
                  key={i}
                  className={`h-3 w-3 rounded-full ${i === 0 ? "bg-[#3aa757]" : "bg-[#dcdce0] motion-safe:animate-pulse"}`}
                  style={i ? { animationDelay: `${i * 250}ms` } : undefined}
                />
              ))}
            </div>
            <p className="mt-4 px-6 text-center text-[20px] font-semibold leading-snug">{t.onMachine}</p>
            <p className="mt-1 px-6 text-center text-[15px] text-[#6b6b73]">{t.whenApproved}</p>
            <div className="mt-6 grid gap-2 px-6 pb-6">
              <button
                type="button"
                autoFocus
                disabled={busy}
                onClick={() => void pay(charge.service, charge.amount)}
                className="flex h-20 items-center justify-center gap-3 rounded-2xl bg-[#3aa757] text-[24px] font-semibold text-white active:scale-[0.98] disabled:opacity-60"
              >
                {busy ? <LoaderCircle className="h-8 w-8 animate-spin" aria-hidden="true" /> : <Check className="h-9 w-9" aria-hidden="true" />}
                {t.paidBtn}
              </button>
              <button type="button" disabled={busy} onClick={() => setCharge(null)} className="h-14 rounded-2xl border border-[#dcdce0] text-[17px] text-[#4a4a52]">
                {t.cancel}
              </button>
              {error ? <p className="text-center text-[15px] text-[#c2412d]">{error}</p> : null}
            </div>
            <p className="border-t border-[#ececef] py-3 text-center text-[12px] text-[#9a9aa2]">Zagency</p>
          </div>
        </div>
      ) : null}
      {showQr ? (
        <div className="fixed inset-0 z-50 flex flex-col items-center justify-center gap-5 bg-ink/95 p-6" role="dialog" aria-modal="true" aria-label={qrTitle ?? t.scan}>
          <p className="text-center text-[22px] font-medium text-chalk">{qrTitle ?? t.scan}</p>
          {/* Our own server made this SVG from the feedback or receipt link; it holds no user text. */}
          <div className="w-full max-w-[340px] rounded-2xl bg-white p-4 [&_svg]:h-auto [&_svg]:w-full" dangerouslySetInnerHTML={{ __html: showQr }} />
          <button type="button" onClick={() => setShowQr(null)} className="h-12 rounded-xl border border-line-strong px-8 text-[16px] text-soft">
            {t.close}
          </button>
        </div>
      ) : null}
    </main>
  );
}

/** A card machine with a card being tapped on it. Our own drawing, no brand marks. */
function CardMachineArt({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 200 160" className={className} aria-hidden="true" fill="none" strokeLinecap="round" strokeLinejoin="round">
      <rect x="58" y="22" width="84" height="130" rx="14" fill="#f2f2f4" stroke="#16161a" strokeWidth="4" />
      <rect x="70" y="34" width="60" height="38" rx="5" fill="#16161a" />
      <path d="M90 53h20" stroke="#3aa757" strokeWidth="4" />
      {[0, 1, 2].map((r) =>
        [0, 1, 2].map((c) => <circle key={`${r}${c}`} cx={80 + c * 20} cy={90 + r * 17} r="5" fill="#c9c9cf" />),
      )}
      <g transform="rotate(-18 150 60)">
        <rect x="118" y="34" width="66" height="44" rx="7" fill="#c9a35e" stroke="#16161a" strokeWidth="4" />
        <rect x="128" y="46" width="14" height="10" rx="2" fill="#16161a" />
        <path d="M128 68h30" stroke="#16161a" strokeWidth="3" />
      </g>
      <path d="M40 46c-6 6-6 16 0 22M30 38c-11 11-11 27 0 38M20 30c-16 16-16 38 0 54" stroke="#16161a" strokeWidth="4" />
    </svg>
  );
}

async function saveImage(id: string, lines: string[], code?: SVGSVGElement) {
  const canvas = document.createElement("canvas");
  canvas.width = 960;
  canvas.height = 120 + lines.length * 68 + (code ? 760 : 0);
  const ctx = canvas.getContext("2d");
  if (!ctx) throw Error();
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.textAlign = "center";
  lines.forEach((line, i) => {
    ctx.fillStyle = "#191919";
    ctx.font = i === 0 || i === lines.length - 1 ? "bold 42px sans-serif" : "34px sans-serif";
    ctx.fillText(line, 480, 82 + i * 68, 880);
  });
  if (code) {
    const img = new Image();
    code.setAttribute("width", "720");
    code.setAttribute("height", "720");
    img.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(new XMLSerializer().serializeToString(code));
    await img.decode();
    ctx.drawImage(img, 120, canvas.height - 780);
  }
  const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, "image/png"));
  if (!blob) throw Error();
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = "receipt-" + id + ".png";
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(link.href), 60000);
}
