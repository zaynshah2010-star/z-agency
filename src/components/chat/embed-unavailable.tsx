"use client";

import { useEffect } from "react";

/** Tells the host page to remove the widget when the assistant is off or the shop isn't found. */
export function EmbedUnavailable() {
  useEffect(() => {
    window.parent?.postMessage({ type: "receptionist:hide" }, "*");
  }, []);
  return <div className="embed-root" />;
}
