"use client";

import { CircleCheck, LoaderCircle, Mic, Square, Star, Trash2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { isLang, LANG_META, LANGS, type Lang } from "@/lib/i18n/languages";
import { cn } from "@/lib/utils";

const MAX_SECONDS = 60;
const MIME_CHOICES = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/ogg;codecs=opus"];

type VoiceState = { kind: "idle" } | { kind: "recording"; seconds: number } | { kind: "recorded"; blob: Blob; url: string; seconds: number } | { kind: "denied" };

/** Records a short voice note in the browser. Nothing leaves the phone until the customer presses Send. */
function useVoiceNote() {
  const [supported, setSupported] = useState(false);
  const [state, setState] = useState<VoiceState>({ kind: "idle" });
  const recorder = useRef<MediaRecorder | null>(null);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);
  const urlRef = useRef<string | null>(null);

  useEffect(() => {
    setSupported(typeof window !== "undefined" && typeof window.MediaRecorder !== "undefined" && !!navigator.mediaDevices?.getUserMedia);
    return () => {
      if (timer.current) clearInterval(timer.current);
      recorder.current?.stream.getTracks().forEach((t) => t.stop());
      if (urlRef.current) URL.revokeObjectURL(urlRef.current);
    };
  }, []);

  async function start() {
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch {
      setState({ kind: "denied" });
      return;
    }
    const mimeType = MIME_CHOICES.find((m) => MediaRecorder.isTypeSupported(m));
    const rec = new MediaRecorder(stream, mimeType ? { mimeType, audioBitsPerSecond: 32_000 } : undefined);
    const chunks: Blob[] = [];
    const began = Date.now();
    rec.ondataavailable = (e) => {
      if (e.data.size > 0) chunks.push(e.data);
    };
    rec.onstop = () => {
      if (timer.current) clearInterval(timer.current);
      stream.getTracks().forEach((t) => t.stop());
      const blob = new Blob(chunks, { type: rec.mimeType || "audio/webm" });
      const seconds = Math.min(MAX_SECONDS, Math.max(1, Math.round((Date.now() - began) / 1000)));
      if (blob.size === 0) {
        setState({ kind: "idle" });
        return;
      }
      const url = URL.createObjectURL(blob);
      urlRef.current = url;
      setState({ kind: "recorded", blob, url, seconds });
    };
    recorder.current = rec;
    rec.start();
    setState({ kind: "recording", seconds: 0 });
    timer.current = setInterval(() => {
      const s = Math.round((Date.now() - began) / 1000);
      if (s >= MAX_SECONDS) rec.stop();
      else setState({ kind: "recording", seconds: s });
    }, 250);
  }

  function stop() {
    if (recorder.current && recorder.current.state !== "inactive") recorder.current.stop();
  }

  function clear() {
    if (urlRef.current) URL.revokeObjectURL(urlRef.current);
    urlRef.current = null;
    setState({ kind: "idle" });
  }

  return { supported, state, start, stop, clear };
}

const clock = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;

const T: Record<Lang, Record<string, string>> = {
  en: { voice: "Or leave a voice note (optional)", record: "Record", stop: "Stop", del: "Delete", consent: "Your voice note goes only to this shop’s owner. Up to 60 seconds.", denied: "The microphone is blocked. You can still type your feedback.", title: "How was your visit?", at: "at", who: "Who cut your hair?", skip: "Not sure", comment: "Anything you’d like to tell the owner? (optional)", send: "Send", sending: "Sending", thanks: "Thank you!", read: "The owner reads every response.", review: "Glad you liked it! Could you leave a Google review? It really helps the shop.", reviewBtn: "Leave a Google review", pick: "Tap a star to rate your visit.", offline: "No internet. Please try again.", stars: "stars" },
  ar: { voice: "أو اترك رسالة صوتية (اختياري)", record: "تسجيل", stop: "إيقاف", del: "حذف", consent: "رسالتك الصوتية تصل لصاحب المحل فقط. حتى 60 ثانية.", denied: "الميكروفون مقفل. تقدر تكتب رأيك بدلًا من ذلك.", title: "كيف كانت زيارتك؟", at: "في", who: "مين حلق لك؟", skip: "مو متأكد", comment: "هل تحب تقول شي لصاحب المحل؟ (اختياري)", send: "إرسال", sending: "جارٍ الإرسال", thanks: "شكرًا لك!", read: "صاحب المحل يقرأ كل الردود.", review: "سعيدين إنها عجبتك! ممكن تترك تقييم في Google؟ يساعد المحل كثير.", reviewBtn: "اترك تقييمًا في Google", pick: "اضغط على نجمة لتقييم زيارتك.", offline: "لا يوجد إنترنت. حاول مرة أخرى.", stars: "نجوم" },
  ur: { voice: "یا وائس نوٹ چھوڑیں (اختیاری)", record: "ریکارڈ کریں", stop: "روکیں", del: "حذف کریں", consent: "آپ کا وائس نوٹ صرف دکان کے مالک تک جائے گا۔ زیادہ سے زیادہ 60 سیکنڈ۔", denied: "مائیکروفون بند ہے۔ آپ پھر بھی اپنی رائے لکھ سکتے ہیں۔", title: "آپ کا وزٹ کیسا رہا؟", at: "", who: "آپ کے بال کس نے کاٹے؟", skip: "معلوم نہیں", comment: "مالک کو کچھ بتانا چاہیں گے؟ (اختیاری)", send: "بھیجیں", sending: "بھیجا جا رہا ہے", thanks: "شکریہ!", read: "مالک ہر جواب پڑھتا ہے۔", review: "خوشی ہوئی کہ آپ کو پسند آیا! کیا آپ Google پر ریویو دے سکتے ہیں؟ دکان کی بہت مدد ہوگی۔", reviewBtn: "Google ریویو دیں", pick: "اپنے وزٹ کی ریٹنگ کے لیے ستارے پر ٹیپ کریں۔", offline: "انٹرنیٹ نہیں۔ دوبارہ کوشش کریں۔", stars: "ستارے" },
  hi: { voice: "या वॉइस नोट छोड़ें (वैकल्पिक)", record: "रिकॉर्ड करें", stop: "रोकें", del: "हटाएँ", consent: "आपका वॉइस नोट सिर्फ़ दुकान के मालिक तक जाएगा। 60 सेकंड तक।", denied: "माइक्रोफ़ोन बंद है। आप फिर भी अपनी राय लिख सकते हैं।", title: "आपका अनुभव कैसा रहा?", at: "", who: "आपके बाल किसने काटे?", skip: "पता नहीं", comment: "मालिक को कुछ बताना चाहेंगे? (वैकल्पिक)", send: "भेजें", sending: "भेजा जा रहा है", thanks: "धन्यवाद!", read: "मालिक हर जवाब पढ़ते हैं।", review: "खुशी हुई कि आपको पसंद आया! क्या आप Google पर रिव्यू दे सकते हैं? दुकान की बहुत मदद होगी।", reviewBtn: "Google रिव्यू दें", pick: "अपने अनुभव को रेट करने के लिए स्टार पर टैप करें।", offline: "इंटरनेट नहीं है। फिर से कोशिश करें।", stars: "स्टार" },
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
  const voice = useVoiceNote();
  const t = T[lang];

  async function send() {
    if (!rating) {
      setError(t.pick);
      return;
    }
    setSending(true);
    setError(null);
    try {
      let res: Response;
      if (voice.state.kind === "recorded") {
        const form = new FormData();
        form.append("slug", slug);
        if (paymentId) form.append("paymentId", paymentId);
        if (staffId) form.append("staffId", staffId);
        form.append("rating", String(rating));
        form.append("comment", comment);
        form.append("lang", lang);
        form.append("voiceSeconds", String(voice.state.seconds));
        form.append("voice", voice.state.blob, "voice");
        res = await fetch("/api/feedback", { method: "POST", body: form });
      } else {
        res = await fetch("/api/feedback", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ slug, paymentId, staffId, rating, comment, lang }),
        });
      }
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

          {voice.supported ? (
            <div>
              <p className="mb-2 text-[14px] text-mute">{t.voice}</p>
              {voice.state.kind === "recording" ? (
                <button type="button" onClick={voice.stop} className="flex h-12 w-full items-center justify-center gap-3 rounded-xl border border-ember/60 text-[16px] text-chalk">
                  <span className="h-2.5 w-2.5 animate-pulse rounded-full bg-ember" aria-hidden="true" />
                  <Square className="h-4 w-4 fill-current" aria-hidden="true" />
                  {t.stop} <span className="tabular-nums text-soft">{clock(voice.state.seconds)} / {clock(MAX_SECONDS)}</span>
                </button>
              ) : voice.state.kind === "recorded" ? (
                <div className="flex items-center gap-2">
                  <audio controls src={voice.state.url} className="h-11 min-w-0 flex-1" />
                  <button type="button" onClick={voice.clear} aria-label={t.del} className="grid h-11 w-11 shrink-0 place-items-center rounded-xl border border-line-strong text-soft">
                    <Trash2 className="h-5 w-5" aria-hidden="true" />
                  </button>
                </div>
              ) : (
                <button type="button" onClick={() => void voice.start()} className="flex h-12 w-full items-center justify-center gap-2 rounded-xl border border-line-strong text-[16px] text-chalk">
                  <Mic className="h-5 w-5 text-brass" aria-hidden="true" />
                  {t.record}
                </button>
              )}
              <p className="mt-2 text-[12.5px] text-mute">{voice.state.kind === "denied" ? t.denied : t.consent}</p>
            </div>
          ) : null}

          {error ? <p role="alert" className="text-[14px] text-ember">{error}</p> : null}
          <button type="button" onClick={() => void send()} disabled={sending || voice.state.kind === "recording"} className="flex h-12 items-center justify-center gap-2 rounded-xl bg-brass text-[16px] font-medium text-ink disabled:opacity-60">
            {sending ? <LoaderCircle className="h-5 w-5 animate-spin" aria-hidden="true" /> : null}
            {sending ? t.sending : t.send}
          </button>
        </>
      )}
    </main>
  );
}
