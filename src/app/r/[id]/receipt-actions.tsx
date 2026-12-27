"use client";

import { useEffect } from "react";

/** Prints the receipt on screen (same stored record); "Save as PDF" in the print window makes the PDF. */
export function ReceiptActions() {
  // Opened from the till's "Download receipt": go straight to the save window.
  useEffect(() => {
    if (!new URLSearchParams(window.location.search).has("download")) return;
    const timer = setTimeout(() => window.print(), 300);
    return () => clearTimeout(timer);
  }, []);
  const button = "h-11 flex-1 rounded-lg border border-[#d8d4cb] text-[14px] font-medium";
  return (
    <div className="mt-4 flex gap-2 print:hidden">
      <button type="button" onClick={() => window.print()} className={button}>
        Download PDF · <span dir="rtl">تنزيل</span>
      </button>
      <button type="button" onClick={() => window.print()} className={button}>
        Reprint receipt · <span dir="rtl">إعادة طباعة</span>
      </button>
    </div>
  );
}
