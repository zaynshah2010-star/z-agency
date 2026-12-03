"use client";

import { ArrowUp, CalendarCheck, Info, LoaderCircle, MessageCircle, Phone, RotateCcw, X } from "lucide-react";
import { useCallback, useEffect, useId, useRef, useState, type FormEvent, type KeyboardEvent, type ReactNode } from "react";
import { LIMITS, SUGGESTED_QUESTIONS } from "@/lib/config";
import { cn, randomId } from "@/lib/utils";

type Role = "customer" | "assistant";
interface ChatMessage {
  id: string;
  role: Role;
  text: string;
  failed?: boolean;
}
interface HandoverState {
  needsContact: boolean;
  submitted: boolean;
}

export interface ChatWidgetProps {
  slug: string;
  shopName: string;
  welcomeMessage: string;
  bookingUrl: string | null;
  /**
   * "floating": a chat button that opens a small window (used on shops' own websites).
   * "page": the conversation fills the whole page (the shop's chat page).
   */
  variant?: "floating" | "page";
  /** Shop phone number, shown in the page header on small screens. */
  phone?: string | null;
  /** Shop details shown beside the chat in page mode. */
  info?: ReactNode;
  /** Inside the embeddable iframe: tells the host page when to resize. */
  embedded?: boolean;
  defaultOpen?: boolean;
  /** Shown above the page-mode chat when only the owner can see it (no active package yet). */
  banner?: ReactNode;
}

const URL_RE = /(https?:\/\/[^\s<>"')]+)/g;

/** Renders links as anchors without ever injecting HTML. */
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

export function ChatWidget({
  slug,
  shopName,
  welcomeMessage,
  bookingUrl,
  variant = "floating",
  phone = null,
  info,
  embedded = false,
  defaultOpen = false,
  banner,
}: ChatWidgetProps) {
  const isPage = variant === "page";
  const storageKey = `receptionist:${slug}`;
  const welcome: ChatMessage = { id: "welcome", role: "assistant", text: welcomeMessage };

  const [open, setOpen] = useState(defaultOpen || isPage);
  const [infoOpen, setInfoOpen] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([welcome]);
  const [input, setInput] = useState("");
  const [pending, setPending] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [conversationId, setConversationId] = useState<string | null>(null);
  const [handover, setHandover] = useState<HandoverState | null>(null);
  const [restored, setRestored] = useState(false);

  const panelId = useId();
  const logRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const launcherRef = useRef<HTMLButtonElement>(null);

  // Keep the conversation for this browser tab session.
  useEffect(() => {
    try {
      const raw = sessionStorage.getItem(storageKey);
      if (raw) {
        const saved = JSON.parse(raw) as { conversationId?: string | null; messages?: ChatMessage[]; handover?: HandoverState | null };
        if (Array.isArray(saved.messages) && saved.messages.length > 0) setMessages(saved.messages);
        if (saved.conversationId) setConversationId(saved.conversationId);
        if (saved.handover) setHandover(saved.handover);
      }
    } catch {
      // storage unavailable: start fresh
    }
    setRestored(true);
  }, [storageKey]);

  useEffect(() => {
    if (!restored) return;
    try {
      sessionStorage.setItem(storageKey, JSON.stringify({ conversationId, messages: messages.slice(-40), handover }));
    } catch {
      // ignore
    }
  }, [restored, storageKey, conversationId, messages, handover]);

  useEffect(() => {
    if (embedded) window.parent?.postMessage({ type: "receptionist:resize", open }, "*");
    // Focus the input when the floating window opens (not on page load, so phones don't pop the keyboard).
    if (open && !isPage) requestAnimationFrame(() => inputRef.current?.focus());
  }, [open, embedded, isPage]);

  useEffect(() => {
    const el = logRef.current;
    if (el) el.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
  }, [messages, pending, handover, open]);

  const close = useCallback(() => {
    setOpen(false);
    requestAnimationFrame(() => launcherRef.current?.focus());
  }, []);

  useEffect(() => {
    const active = isPage ? infoOpen : open;
    if (!active) return;
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key !== "Escape") return;
      if (isPage) setInfoOpen(false);
      else close();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, infoOpen, isPage, close]);

  async function send(text: string, retryId?: string) {
    const message = text.trim();
    if (pending) return;
    if (!message) {
      setNotice("Type a message first.");
      return;
    }
    if (message.length > LIMITS.maxMessageLength) {
      setNotice(`Messages can be up to ${LIMITS.maxMessageLength.toLocaleString("en-GB")} characters.`);
      return;
    }

    const id = retryId ?? randomId();
    setMessages((prev) =>
      retryId ? prev.map((m) => (m.id === id ? { ...m, failed: false } : m)) : [...prev, { id, role: "customer", text: message }],
    );
    if (!retryId) {
      setInput("");
      if (inputRef.current) inputRef.current.style.height = "auto";
    }
    setNotice(null);
    setPending(true);

    const markFailed = () => setMessages((prev) => prev.map((m) => (m.id === id ? { ...m, failed: true } : m)));

    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ slug, conversationId, message }),
      });
      const data = (await res.json().catch(() => null)) as {
        reply?: string;
        error?: string;
        conversationId?: string | null;
        handover?: { needsContact: boolean } | null;
      } | null;

      if (!res.ok || !data?.reply) {
        markFailed();
        if (data?.reply) setMessages((prev) => [...prev, { id: randomId(), role: "assistant", text: data.reply! }]);
        setNotice(data?.error ?? "Your message didn't go through. Tap retry.");
        return;
      }

      if (data.conversationId) setConversationId(data.conversationId);
      setMessages((prev) => [...prev, { id: randomId(), role: "assistant", text: data.reply! }]);
      if (data.handover) {
        setHandover((h) => ({ needsContact: data.handover!.needsContact, submitted: h?.submitted ?? false }));
      }
    } catch {
      markFailed();
      setNotice("You appear to be offline. Your message wasn't sent. Tap retry when you're connected.");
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

  const hasCustomerMessage = messages.some((m) => m.role === "customer");
  const nearLimit = input.length > LIMITS.maxMessageLength * 0.8;

  /* ---------- shared pieces ---------- */

  const conversation = (
    <>
      {messages.map((m) => (
        <Bubble key={m.id} role={m.role} large={isPage} failed={m.failed} onRetry={m.failed ? () => void send(m.text, m.id) : undefined}>
          <Linkified text={m.text} />
        </Bubble>
      ))}

      {pending ? (
        <div className="flex w-fit items-center gap-1 rounded-2xl rounded-bl-md bg-graphite px-4 py-3.5" aria-label="Typing">
          {[0, 1, 2].map((i) => (
            <span key={i} className="h-1.5 w-1.5 rounded-full bg-soft animate-dot" style={{ animationDelay: `${i * 150}ms` }} />
          ))}
        </div>
      ) : null}

      {handover?.needsContact && !handover.submitted && conversationId ? (
        <ContactCard
          slug={slug}
          conversationId={conversationId}
          onDone={(name) => {
            setHandover({ needsContact: false, submitted: true });
            setMessages((prev) => [
              ...prev,
              { id: randomId(), role: "assistant", text: `Thanks, ${name}. Your details are saved with this conversation so the team can get back to you.` },
            ]);
          }}
        />
      ) : null}

      {!hasCustomerMessage && !pending ? (
        <div className={cn("flex flex-wrap gap-2", isPage ? "pt-3" : "pt-2")}>
          {SUGGESTED_QUESTIONS.map((q) => (
            <button
              key={q}
              type="button"
              onClick={() => void send(q)}
              className={cn(
                "rounded-full border border-line-strong text-soft transition-colors hover:border-brass/60 hover:text-chalk",
                isPage ? "px-4 py-2 text-[14px]" : "px-3 py-1.5 text-[13px]",
              )}
            >
              {q}
            </button>
          ))}
        </div>
      ) : null}
    </>
  );

  const composer = (
    <form onSubmit={onSubmit} className={isPage ? "px-4 pb-4 pt-3 sm:px-6 sm:pb-6" : "border-t border-line px-3 pb-3 pt-3"}>
      {notice ? (
        <p role="alert" className="mb-2 px-1 text-[12.5px] leading-snug text-ember">
          {notice}
        </p>
      ) : null}
      <div
        className={cn(
          "flex items-end gap-2 border border-line bg-ink/70 transition-colors focus-within:border-brass/60",
          isPage ? "rounded-2xl bg-charcoal p-2 pl-4" : "rounded-[14px] p-1.5 pl-3",
        )}
      >
        <label htmlFor={`${panelId}-input`} className="sr-only">
          Message
        </label>
        <textarea
          id={`${panelId}-input`}
          ref={inputRef}
          rows={1}
          value={input}
          onChange={(e) => {
            setInput(e.target.value);
            e.target.style.height = "auto";
            e.target.style.height = `${Math.min(e.target.scrollHeight, 160)}px`;
          }}
          onKeyDown={onKeyDown}
          maxLength={LIMITS.maxMessageLength}
          placeholder="Ask about prices, times or booking"
          className={cn(
            "flex-1 resize-none bg-transparent py-2 leading-snug text-chalk placeholder:text-mute/80 focus:outline-none",
            isPage ? "max-h-40 min-h-[40px] text-[16px]" : "max-h-[120px] min-h-[36px] text-[16px] sm:text-[14px]",
          )}
        />
        <button
          type="submit"
          disabled={pending || !input.trim()}
          aria-label="Send message"
          className={cn(
            "grid shrink-0 place-items-center rounded-[10px] bg-brass text-ink transition-colors hover:bg-brass-hi disabled:bg-graphite disabled:text-mute",
            isPage ? "h-10 w-10" : "h-9 w-9",
          )}
        >
          {pending ? <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" /> : <ArrowUp className="h-4 w-4" aria-hidden="true" />}
        </button>
      </div>
      <div className="mt-2 flex items-center justify-between px-1 text-[11.5px] text-mute">
        <span>Automated assistant. It can't see the diary or take payments.</span>
        {nearLimit ? (
          <span className="tnum">
            {input.length}/{LIMITS.maxMessageLength}
          </span>
        ) : null}
      </div>
    </form>
  );

  const avatar = (
    <div className="grid h-9 w-9 shrink-0 place-items-center rounded-full border border-brass/30 bg-brass/10 type-display text-sm text-brass" aria-hidden="true">
      {shopName.trim().charAt(0).toUpperCase()}
    </div>
  );

  const bookButton = bookingUrl ? (
    <a
      href={bookingUrl}
      target="_blank"
      rel="noopener noreferrer"
      className="inline-flex h-9 items-center gap-1.5 rounded-full border border-brass/40 px-3.5 text-[13.5px] font-medium text-brass transition-colors hover:bg-brass hover:text-ink"
    >
      <CalendarCheck className="h-4 w-4" aria-hidden="true" />
      Book
    </a>
  ) : null;

  /* ---------- full-page chat ---------- */

  if (isPage) {
    return (
      <div className="flex h-dvh overflow-hidden">
        {info ? (
          <aside className="hidden w-[360px] shrink-0 overflow-y-auto border-r border-line bg-charcoal/50 lg:block xl:w-[400px]" aria-label={`About ${shopName}`}>
            {info}
          </aside>
        ) : null}

        <main className="flex min-w-0 flex-1 flex-col">
          {banner ? (
            <div role="status" className="border-b border-brass/30 bg-brass/[0.08] px-4 py-2.5 text-[13px] leading-relaxed text-soft sm:px-6">
              {banner}
            </div>
          ) : null}
          <header className="flex items-center gap-3 border-b border-line px-4 py-3 sm:px-6">
            {avatar}
            <div className="min-w-0 flex-1">
              <p className="truncate text-[15px] font-semibold leading-tight text-chalk">
                <span className="lg:hidden">{shopName}</span>
                <span className="hidden lg:inline">Chat with {shopName}</span>
              </p>
              <p className="mt-0.5 text-xs text-mute">Virtual receptionist, replies straight away</p>
            </div>
            <div className="flex items-center gap-2 lg:hidden">
              {info ? (
                <button
                  type="button"
                  onClick={() => setInfoOpen(true)}
                  className="inline-flex h-9 items-center gap-1.5 rounded-full border border-line-strong px-3.5 text-[13.5px] text-soft transition-colors hover:text-chalk"
                >
                  <Info className="h-4 w-4" aria-hidden="true" />
                  <span className="hidden sm:inline">Shop info</span>
                  <span className="sm:hidden">Info</span>
                </button>
              ) : null}
              {phone ? (
                <a
                  href={`tel:${phone.replace(/\s+/g, "")}`}
                  aria-label={`Call ${shopName}`}
                  className="hidden h-9 w-9 place-items-center rounded-full border border-line-strong text-soft transition-colors hover:text-chalk sm:grid"
                >
                  <Phone className="h-4 w-4" aria-hidden="true" />
                </a>
              ) : null}
              {bookButton}
            </div>
          </header>

          <div ref={logRef} role="log" aria-live="polite" className="flex-1 overflow-y-auto overscroll-contain">
            <div className="mx-auto w-full max-w-2xl space-y-4 px-4 py-8 sm:px-6 sm:py-12">{conversation}</div>
          </div>

          <div className="mx-auto w-full max-w-2xl">{composer}</div>
        </main>

        {infoOpen && info ? (
          <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true" aria-label={`About ${shopName}`}>
            <button type="button" aria-label="Close shop info" className="absolute inset-0 bg-black/60 animate-fade" onClick={() => setInfoOpen(false)} />
            <div className="absolute inset-x-0 bottom-0 max-h-[85dvh] overflow-y-auto rounded-t-2xl border-t border-line bg-charcoal animate-rise">
              <button
                type="button"
                onClick={() => setInfoOpen(false)}
                aria-label="Close shop info"
                className="absolute right-3 top-3 grid h-9 w-9 place-items-center rounded-full text-mute hover:bg-graphite hover:text-chalk"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
              {info}
            </div>
          </div>
        ) : null}
      </div>
    );
  }

  /* ---------- floating chat (shops' own websites) ---------- */

  return (
    <div className={cn(embedded && "embed-root")}>
      {open ? (
        <div
          id={panelId}
          role="dialog"
          aria-label={`Chat with ${shopName}`}
          className="fixed inset-0 z-[60] flex flex-col overflow-hidden border-line bg-charcoal animate-rise sm:inset-auto sm:bottom-24 sm:right-5 sm:h-[min(640px,calc(100dvh-8rem))] sm:w-[384px] sm:origin-bottom-right sm:rounded-2xl sm:border sm:shadow-[0_30px_80px_-24px_rgba(0,0,0,0.85)]"
        >
          <header className="flex items-center gap-3 border-b border-line px-4 py-3">
            {avatar}
            <div className="min-w-0 flex-1">
              <p className="truncate text-[15px] font-semibold leading-tight text-chalk">{shopName}</p>
              <p className="mt-0.5 text-xs text-mute">Virtual receptionist</p>
            </div>
            {bookButton}
            <button type="button" onClick={close} aria-label="Close chat" className="grid h-8 w-8 place-items-center rounded-full text-mute transition-colors hover:bg-graphite hover:text-chalk">
              <X className="h-4.5 w-4.5" aria-hidden="true" />
            </button>
          </header>

          <div ref={logRef} role="log" aria-live="polite" className="flex-1 space-y-3 overflow-y-auto overscroll-contain px-4 py-5">
            {conversation}
          </div>

          {composer}
        </div>
      ) : null}

      <button
        ref={launcherRef}
        type="button"
        onClick={() => (open ? close() : setOpen(true))}
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        aria-label={open ? "Close chat" : `Chat with ${shopName}`}
        className={cn(
          "fixed bottom-5 right-5 z-[61] h-14 w-14 place-items-center rounded-full border border-line-strong bg-charcoal text-brass shadow-[0_12px_32px_-8px_rgba(0,0,0,0.7)] transition-[border-color,transform] duration-200 hover:scale-[1.04] hover:border-brass/70",
          open ? "hidden sm:grid" : "grid",
        )}
      >
        {open ? <X className="h-5 w-5" aria-hidden="true" /> : <MessageCircle className="h-6 w-6" aria-hidden="true" />}
      </button>
    </div>
  );
}

function Bubble({
  role,
  large,
  failed,
  onRetry,
  children,
}: {
  role: Role;
  large?: boolean;
  failed?: boolean;
  onRetry?: () => void;
  children: ReactNode;
}) {
  const size = large ? "max-w-[82%] px-4 py-3 text-[15.5px]" : "max-w-[86%] px-3.5 py-2.5 text-[14px]";
  if (role === "assistant") {
    return <div className={cn("w-fit whitespace-pre-wrap rounded-2xl rounded-bl-md bg-graphite leading-relaxed text-chalk", size)}>{children}</div>;
  }
  return (
    <div className={cn("ml-auto flex flex-col items-end gap-1", large ? "max-w-[82%]" : "max-w-[86%]")}>
      <div
        className={cn(
          "whitespace-pre-wrap rounded-2xl rounded-br-md leading-relaxed",
          large ? "px-4 py-3 text-[15.5px]" : "px-3.5 py-2.5 text-[14px]",
          failed ? "border border-ember/40 bg-transparent text-soft" : "bg-brass text-ink",
        )}
      >
        {children}
      </div>
      {failed && onRetry ? (
        <button type="button" onClick={onRetry} className="inline-flex items-center gap-1 text-xs text-ember hover:underline">
          <RotateCcw className="h-3 w-3" aria-hidden="true" />
          Not sent. Retry
        </button>
      ) : null}
    </div>
  );
}

function ContactCard({ slug, conversationId, onDone }: { slug: string; conversationId: string; onDone: (name: string) => void }) {
  const [name, setName] = useState("");
  const [contact, setContact] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const id = useId();

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setSaving(true);
    try {
      const res = await fetch("/api/handover", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ slug, conversationId, name, contact }),
      });
      const data = (await res.json().catch(() => null)) as { error?: string } | null;
      if (!res.ok) {
        setError(data?.error ?? "Couldn't save your details. Please try again.");
        return;
      }
      onDone(name.trim());
    } catch {
      setError("You appear to be offline. Please try again.");
    } finally {
      setSaving(false);
    }
  }

  const field =
    "h-10 w-full rounded-[9px] border border-line bg-ink/70 px-3 text-[16px] text-chalk placeholder:text-mute/70 focus:border-brass/60 focus:outline-none sm:text-[14px]";

  return (
    <form onSubmit={submit} className="max-w-sm rounded-2xl border border-brass/30 bg-brass/[0.06] p-4 animate-fade">
      <p className="text-[14px] font-medium text-chalk">Leave your details for the team</p>
      <div className="mt-3 space-y-2">
        <label htmlFor={`${id}-name`} className="sr-only">
          Your name
        </label>
        <input id={`${id}-name`} value={name} onChange={(e) => setName(e.target.value)} placeholder="Your name" maxLength={80} autoComplete="name" required className={field} />
        <label htmlFor={`${id}-contact`} className="sr-only">
          Phone or email
        </label>
        <input id={`${id}-contact`} value={contact} onChange={(e) => setContact(e.target.value)} placeholder="Phone number or email" maxLength={200} autoComplete="tel" required className={field} />
      </div>
      {error ? <p className="mt-2 text-xs text-ember">{error}</p> : null}
      <button type="submit" disabled={saving} className="mt-3 inline-flex h-10 w-full items-center justify-center gap-2 rounded-[9px] bg-brass text-[14px] font-medium text-ink transition-colors hover:bg-brass-hi disabled:opacity-60">
        {saving ? <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" /> : null}
        {saving ? "Saving" : "Send my details"}
      </button>
    </form>
  );
}
