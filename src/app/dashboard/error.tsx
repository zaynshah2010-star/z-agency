"use client";

import { RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useDashT } from "@/components/dashboard/dash-lang";

export default function DashboardError({ reset }: { error: Error; reset: () => void }) {
  const { t } = useDashT();
  return (
    <div className="mx-auto max-w-md py-24 text-center">
      <h1 className="type-display text-[26px] text-chalk">{t("The dashboard couldn't load")}</h1>
      <p className="mt-3 text-[15px] leading-relaxed text-mute">
        {t("We couldn't reach the database. Check your internet connection and your Supabase project, then try again.")}
      </p>
      <Button variant="secondary" onClick={reset} className="mt-6">
        <RotateCcw className="h-4 w-4" aria-hidden="true" />
        {t("Try again")}
      </Button>
    </div>
  );
}
