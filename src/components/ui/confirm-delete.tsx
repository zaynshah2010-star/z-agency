"use client";

import { Trash2 } from "lucide-react";
import { useEffect, useState, useTransition } from "react";
import { buttonClass } from "./button";
import { useDashT } from "@/components/dashboard/dash-lang";

/** Two-step delete without a browser dialog: first click arms it, second click deletes. */
export function ConfirmDelete({
  action,
  id,
  label = "Delete",
}: {
  action: (formData: FormData) => Promise<void>;
  id: string;
  label?: string;
}) {
  const [armed, setArmed] = useState(false);
  const { t } = useDashT();
  const [pending, startTransition] = useTransition();

  useEffect(() => {
    if (!armed) return;
    const t = setTimeout(() => setArmed(false), 4000);
    return () => clearTimeout(t);
  }, [armed]);

  function onClick() {
    if (!armed) {
      setArmed(true);
      return;
    }
    const fd = new FormData();
    fd.set("id", id);
    startTransition(() => action(fd));
  }

  return (
    <button
      type="button"
      onClick={onClick}
      disabled={pending}
      className={buttonClass(armed ? "danger" : "ghost", "sm", armed ? "bg-ember/10" : "")}
      aria-label={armed ? `${t("Confirm")}: ${t(label)}` : t(label)}
    >
      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
      {pending ? t("Deleting") : armed ? t("Confirm") : t(label)}
    </button>
  );
}
