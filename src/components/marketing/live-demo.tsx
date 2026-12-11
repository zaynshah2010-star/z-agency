"use client";

import { ArrowUp, LoaderCircle, RotateCcw } from "lucide-react";
import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent, type ReactNode } from "react";
import { DEMO_SHOP_NAME, DEMO_SUGGESTIONS, DEMO_WELCOME } from "@/lib/demo/groom-room";
import { buttonClass } from "@/components/ui/button";
import { cn, randomId } from "@/lib/utils";
import type { Lang } from "@/lib/i18n/languages";
import { translator } from "@/lib/i18n/translate";

type Role = "customer" | "assistant";
interface Msg {
  id: string;
  role: Role;
  text: string;
  note?: string;
}

const INPUT_ID = "live-demo-input";
const MAX = 500;
const URL_RE = /(https?:\/\/[^\s<>"')]+)/g;

/** Turns URLs into links without ever injecting HTML. */
function Linkified({ text }: { text: string }) {
  const parts = text.split(URL_RE);
  return (
    <>
      {parts.map((part, i) => {
        if (i % 2 === 0) return part;
        const trailing = part.match(/[.,!?;:]+$/)?.[0] ?? "";
        const href = trailing ? part.slice(0, -trailing.length) : part;
        return (
          <span key={i}>
            <a href={href} target="_blank" rel="noopener noreferrer" className="break-all underline decoration-current/40 underline-offset-[3px] hover:decoration-current">
              {href}
            </a>
            {trailing}
          </span>
        );
      })}
    </>
  );
}

/** Scrolls to the demo and puts the cursor in it. Used by the hero's main button. */
export function TryDemoButton({ className, children }: { className?: string; children: ReactNode }) {
  return (
    <a
      href="#demo"
      className={className}
      onClick={(e) => {
        const target = document.getElementById("demo");
        if (!target) return;
        e.preventDefault();
        const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        target.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "center" });
        window.setTimeout(() => document.getElementById(INPUT_ID)?.focus({ preventScroll: true }), reduce ? 0 : 450);
      }}
    >
      {children}
    </a>
  );
}

/**
 * The homepage demo. Each question goes to /api/demo-chat, which runs the real receptionist for a
 * fictional shop. The conversation lives in this component only; nothing is saved.
 */
export function LiveDemo({ lang = "en" }: { lang?: Lang }) {
  const t = translator(lang);
  const [messages, setMessages] = useState<Msg[]>([{ id: "welcome", role: "assistant", text: DEMO_WELCOME }]);
  const [input, setInput] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [unclearCount, setUnclearCount] = useState(0);
  const logRef = useRef<HTMLDivElement>(null);
  const asked = messages.filter((m) => m.role === "customer").map((m) => m.text);
  const suggestions = DEMO_SUGGESTIONS.map((s) => t(s)).filter((s) => !asked.includes(s));

  useEffect(() => {
    const el = logRef.current;
    if (el && messages.length > 1) el.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
  }, [messages, pending]);

  async function send(raw: string) {
    const text = raw.trim();
    if (!text || pending) return;
    setError(null);
    const history = messages.filter((m) => m.id !== "welcome").map((m) => ({ role: m.role, text: m.text })).slice(-10);
    setMessages((prev) => [...prev, { id: randomId(), role: "customer", text }]);
    setInput("");
    setPending(true);
    try {
      const res = await fetch("/api/demo-chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: text, history, unclearCount, lang }),
      });
      const data = (await res.json().catch(() => null)) as { reply?: string; fallback?: boolean; unclearCount?: number; error?: string } | null;
      if (!res.ok || !data?.reply) {
        setError(lang === "en" ? (data?.error ?? t("The demo couldn't answer just now. Please try again.")) : t("The demo couldn't answer just now. Please try again."));
        setMessages((prev) => prev.slice(0, -1));
        setInput(text);
        return;
      }
      setUnclearCount(typeof data.unclearCount === "number" ? data.unclearCount : 0);
      setMessages((prev) => [
        ...prev,
        {
          id: randomId(),
          role: "assistant",
          text: data.reply!,
          note: data.fallback ? t("The AI is unavailable right now, so this is the backup reply every shop gets.") : undefined,
        },
      ]);
    } catch {
      setError(t("You appear to be offline. Please try again when you're connected."));
      setMessages((prev) => prev.slice(0, -1));
      setInput(text);
    } finally {
      setPending(false);
    }
  }

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    void send(input);
  }

  function onKeyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      void send(input);
    }
  }

  function reset() {
    setMessages([{ id: "welcome", role: "assistant", text: DEMO_WELCOME }]);
    setUnclearCount(0);
    setError(null);
    setInput("");
  }

  return (
    <section id="demo" aria-labelledby="demo-title" className="scroll-mt-6 overflow-hidden rounded-2xl border border-line bg-charcoal shadow-[0_30px_80px_-40px_rgba(0,0,0,0.9)]">
      <header className="flex items-center gap-3 border-b border-line px-4 py-3.5 sm:px-5">
        <span aria-hidden="true" className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-brass/15 text-[15px] font-semibold text-brass">
          G
        </span>
        <div className="min-w-0 flex-1">
          <h2 id="demo-title" className="truncate text-[15px] font-medium text-chalk">
            {DEMO_SHOP_NAME}
          </h2>
          <p className="truncate text-[12.5px] text-mute">{t("Fictional barbershop in London")}</p>
        </div>
        <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-brass/40 px-2.5 py-1 text-[12px] font-medium text-brass">
          <span className="h-1.5 w-1.5 rounded-full bg-brass motion-safe:animate-pulse" aria-hidden="true" />
          {t("Live demo")}
        </span>
        {messages.length > 1 ? (
          <button type="button" onClick={reset} className={buttonClass("ghost", "icon", "-me-1.5 shrink-0")} aria-label={t("Start the demo again")}>
            <RotateCcw className="h-4 w-4" aria-hidden="true" />
          </button>
        ) : null}
      </header>

      <div ref={logRef} role="log" aria-live="polite" aria-relevant="additions" className="h-[340px] space-y-3 overflow-y-auto px-4 py-5 sm:h-[380px] sm:px-5">
        {messages.map((m) =>
          m.role === "customer" ? (
            <p key={m.id} dir="auto" className="ms-auto w-fit max-w-[85%] whitespace-pre-line rounded-2xl rounded-ee-md bg-brass px-3.5 py-2.5 text-[14.5px] leading-relaxed text-ink">
              <span className="sr-only">{t("You:")} </span>
              {m.text}
            </p>
          ) : (
            <div key={m.id} className="max-w-[88%]">
              <p dir="auto" className="whitespace-pre-line rounded-2xl rounded-es-md bg-graphite px-3.5 py-2.5 text-[14.5px] leading-relaxed text-chalk">
                <span className="sr-only">{t("Receptionist:")} </span>
                <Linkified text={m.id === "welcome" ? t(m.text) : m.text} />
              </p>
              {m.note ? <p className="mt-1.5 px-1 text-[12px] leading-snug text-mute">{m.note}</p> : null}
            </div>
          ),
        )}
        {pending ? (
          <p className="flex w-fit items-center gap-2 rounded-2xl rounded-es-md bg-graphite px-3.5 py-2.5 text-[14px] text-mute">
            <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" />
            {t("Typing")}
          </p>
        ) : null}
      </div>

      {suggestions.length > 0 ? (
        <div className="border-t border-line px-4 pt-3 sm:px-5">
          <p className="sr-only">{t("Suggested questions")}</p>
          <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1 [scrollbar-width:none]">
            {suggestions.map((s) => (
              <button
                key={s}
                type="button"
                disabled={pending}
                onClick={() => void send(s)}
                className="h-9 shrink-0 rounded-full border border-line-strong px-3.5 text-[13px] text-soft transition-colors hover:border-brass/60 hover:text-chalk disabled:opacity-50"
              >
                {s}
              </button>
            ))}
          </div>
        </div>
      ) : null}

      <form onSubmit={onSubmit} className="px-4 pb-4 pt-3 sm:px-5">
        {error ? (
          <p role="alert" className="mb-2 text-[13px] text-ember">
            {error}
          </p>
        ) : null}
        <div className="flex items-end gap-2 rounded-xl border border-line-strong bg-ink/50 p-1.5 focus-within:border-brass/60">
          <label htmlFor={INPUT_ID} className="sr-only">
            {t("Ask {shop} a question", { shop: DEMO_SHOP_NAME })}
          </label>
          <textarea
            id={INPUT_ID}
            rows={1}
            value={input}
            maxLength={MAX}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={onKeyDown}
            dir="auto"
            placeholder={t("Ask a question")}
            className="max-h-28 min-h-10 flex-1 resize-none bg-transparent px-2.5 py-2 text-[16px] text-chalk placeholder:text-mute focus:outline-none sm:text-[15px]"
          />
          <button type="submit" disabled={pending || !input.trim()} className={buttonClass("primary", "icon", "h-10 w-10 shrink-0")} aria-label={t("Send")}>
            {pending ? <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" /> : <ArrowUp className="h-4 w-4" aria-hidden="true" />}
          </button>
        </div>
        <p className="mt-2.5 text-[12px] leading-relaxed text-mute">
          {t("Real Zagency receptionist, made-up shop details. Messages aren't saved, so please don't share personal information.")}
        </p>
      </form>
    </section>
  );
}
