"use client";

import { Check, Copy } from "lucide-react";
import { useState } from "react";
import { buttonClass } from "./button";
import { useDashT } from "@/components/dashboard/dash-lang";

export function CopyButton({ value, label = "Copy" }: { value: string; label?: string }) {
  const [copied, setCopied] = useState(false);
  const { t } = useDashT();

  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  }

  return (
    <button type="button" onClick={copy} className={buttonClass("secondary", "sm")} aria-live="polite">
      {copied ? <Check className="h-3.5 w-3.5 text-sage" aria-hidden="true" /> : <Copy className="h-3.5 w-3.5" aria-hidden="true" />}
      {copied ? t("Copied") : t(label)}
    </button>
  );
}

/** Read-only value with a copy button: links, embed code. */
export function CopyField({ value, multiline = false, label }: { value: string; multiline?: boolean; label?: string }) {
  return (
    <div className="flex flex-col gap-2 sm:flex-row sm:items-start">
      {multiline ? (
        <pre className="min-w-0 flex-1 overflow-x-auto rounded-[10px] border border-line bg-ink/70 px-3 py-2.5 text-[12.5px] leading-relaxed text-soft">
          <code>{value}</code>
        </pre>
      ) : (
        <div className="min-w-0 flex-1 truncate rounded-[10px] border border-line bg-ink/70 px-3 py-2 text-sm text-soft">{value}</div>
      )}
      <CopyButton value={value} label={label} />
    </div>
  );
}
