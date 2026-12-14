"use client";

import { CircleCheck, LoaderCircle, Star } from "lucide-react";
import { useState } from "react";
import { isLang, LANG_META, LANGS, type Lang } from "@/lib/i18n/languages";
import { cn } from "@/lib/utils";

const T: Record<Lang, Record<string, string>> = {
  en: { title: "How was your visit?", at: "at", who: "Who cut your hair?", skip: "Not sure", comment: "Anything you’d like to tell the owner? (optional)", send: "Send", sending: "Sending", thanks: "Thank you!", read: "The owner reads every response.", review: "Glad you liked it! Could you leave a Google review? It really helps the shop.", reviewBtn: "Leave a Google review", pick: "Tap a star to rate your visit.", offline: "No internet. Please try again.", stars: "stars" },
  ar: { title: "كيف كانت زيارتك؟", at: "في", who: "مين حلق لك؟", skip: "مو متأكد", comment: "هل تحب تقول شي لصاحب المحل؟ (اختياري)", send: "إرسال", sending: "جارٍ الإرسال", thanks: "شكرًا لك!", read: "صاحب المحل يقرأ كل الردود.", review: "سعيدين إنها عجبتك! ممكن تترك تقييم في Google؟ يساعد المحل كثير.", reviewBtn: "اترك تقييمًا في Google", pick: "اضغط على نجمة لتقييم زيارتك.", offline: "لا يوجد إنترنت. حاول مرة أخرى.", stars: "نجوم" },
  ur: { title: "آپ کا وزٹ کیسا رہا؟", at: "", who: "آپ کے بال کس نے کاٹے؟", skip: "معلوم نہیں", comment: "مالک کو کچھ بتانا چاہیں گے؟ (اختیاری)", send: "بھیجیں", sending: "بھیجا جا رہا ہے", thanks: "شکریہ!", read: "مالک ہر جواب پڑھتا ہے۔", review: "خوشی ہوئی کہ آپ کو پسند آیا! کیا آپ Google پر ریویو دے سکتے ہیں؟ دکان کی بہت مدد ہوگی۔", reviewBtn: "Google ریویو دیں", pick: "اپنے وزٹ کی ریٹنگ کے لیے ستارے پر ٹیپ کریں۔", offline: "انٹرنیٹ نہیں۔ دوبارہ کوشش کریں۔", stars: "ستارے" },
  hi: { title: "आपका अनुभव कैसा रहा?", at: "", who: "आपके बाल किसने काटे?", skip: "पता नहीं", comment: "मालिक को कुछ बताना चाहेंगे? (वैकल्पिक)", send: "भेजें", sending: "भेजा जा रहा है", thanks: "धन्यवाद!", read: "मालिक हर जवाब पढ़ते हैं।", review: "खुशी हुई कि आपको पसंद आया! क्या आप Google पर रिव्यू दे सकते हैं? दुकान की बहुत मदद होगी।", reviewBtn: "Google रिव्यू दें", pick: "अपने अनुभव को रेट करने के लिए स्टार पर टैप करें।", offline: "इंटरनेट नहीं है। फिर से कोशिश करें।", stars: "स्टार" },
};

export function FeedbackForm({
  slug,
  shopName,
  paymentId,
  barbers,
  initialLang,
}: {
  slug: string;
  shopName: string;
  paymentId: string | null;
  barbers: { id: string; name: string }[];
  initialLang: Lang;
}) {
  const [lang, setLang] = useState<Lang>(initialLang);
  const [rating, setRating] = useState(0);
  const [staffId, setStaffId] = useState<string | null>(null);
  const [comment, setComment] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<{ reviewUrl: string | null } | null>(null);
  const t = T[lang];

  async function send() {
    if (!rating) {
      setError(t.pick);
      return;
    }
    setSending(true);
    setError(null);
    try {
      const res = await fetch("/api/feedback", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ slug, paymentId, staffId, rating, comment, lang }),
      });
      const data = (await res.json().catch(() => null)) as { error?: string; reviewUrl?: string | null } | null;
      if (!res.ok) {
        setError(data?.error ?? t.offline);
        return;
      }
      setDone({ reviewUrl: data?.reviewUrl ?? null });
    } catch {
      setError(t.offline);
    } finally {
      setSending(false);
    }
  }

  return (
    <main lang={lang} dir={LANG_META[lang].dir} className="mx-auto flex min-h-dvh max-w-md flex-col gap-6 px-5 py-8">
      <div className="flex items-center justify-between gap-3">
        <p className="truncate text-[15px] text-soft">{shopName}</p>
        <select
          value={lang}
          onChange={(e) => isLang(e.target.value) && setLang(e.target.value)}
          aria-label="Language"
          className="h-9 rounded-full border border-line-strong bg-transparent px-3 text-[13.5px] text-soft"
        >
          {LANGS.map((l) => (
            <option key={l} value={l} className="bg-charcoal">
              {LANG_META[l].native}
            </option>
          ))}
        </select>
      </div>

      {done ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-4 text-center" role="status">
          <CircleCheck className="h-10 w-10 text-sage" aria-hidden="true" />
          <h1 className="type-display text-[28px] text-chalk">{t.thanks}</h1>
          {done.reviewUrl ? (
            <>
              <p className="text-[15px] leading-relaxed text-soft">{t.review}</p>
              <a href={done.reviewUrl} target="_blank" rel="noopener noreferrer" className="flex h-12 items-center rounded-xl bg-brass px-6 text-[16px] font-medium text-ink">
                {t.reviewBtn}
              </a>
            </>
          ) : (
            <p className="text-[15px] text-soft">{t.read}</p>
          )}
        </div>
      ) : (
        <>
          <h1 className="type-display text-[30px] text-chalk">{t.title}</h1>
          <div className="flex justify-between gap-1" role="radiogroup" aria-label={t.title}>
            {[1, 2, 3, 4, 5].map((n) => (
              <button
                key={n}
                type="button"
                role="radio"
                aria-checked={rating === n}
                aria-label={`${n} ${t.stars}`}
                onClick={() => setRating(n)}
                className="grid h-14 w-14 place-items-center rounded-xl transition-transform active:scale-95"
              >
                <Star className={cn("h-10 w-10", n <= rating ? "fill-brass text-brass" : "text-line-strong")} aria-hidden="true" />
              </button>
            ))}
          </div>

          {barbers.length > 0 ? (
            <div>
              <p className="mb-2 text-[14px] text-mute">{t.who}</p>
              <div className="flex flex-wrap gap-2">
                {[...barbers, { id: "", name: t.skip }].map((b) => (
                  <button
                    key={b.id || "skip"}
                    type="button"
                    onClick={() => setStaffId(b.id || null)}
                    aria-pressed={(staffId ?? "") === b.id}
                    className={cn("h-10 rounded-full border px-4 text-[14px]", (staffId ?? "") === b.id ? "border-brass bg-brass text-ink" : "border-line-strong text-soft")}
                  >
                    {b.name}
                  </button>
                ))}
              </div>
            </div>
          ) : null}

          <div>
            <label htmlFor="fb-comment" className="mb-2 block text-[14px] text-mute">
              {t.comment}
            </label>
            <textarea
              id="fb-comment"
              dir="auto"
              rows={4}
              maxLength={1000}
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              className="w-full rounded-xl border border-line-strong bg-ink/40 px-4 py-3 text-[16px] text-chalk focus:border-brass/60 focus:outline-none"
            />
          </div>

          {error ? <p role="alert" className="text-[14px] text-ember">{error}</p> : null}
          <button type="button" onClick={() => void send()} disabled={sending} className="flex h-12 items-center justify-center gap-2 rounded-xl bg-brass text-[16px] font-medium text-ink disabled:opacity-60">
            {sending ? <LoaderCircle className="h-5 w-5 animate-spin" aria-hidden="true" /> : null}
            {sending ? t.sending : t.send}
          </button>
        </>
      )}
    </main>
  );
}
