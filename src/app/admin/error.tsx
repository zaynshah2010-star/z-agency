"use client";

import { RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";

export default function AdminError({ reset }: { error: Error; reset: () => void }) {
  return (
    <div className="mx-auto max-w-md py-24 text-center">
      <h1 className="type-display text-[26px] text-chalk">Super Admin couldn't load</h1>
      <p className="mt-3 text-[15px] leading-relaxed text-mute">
        We couldn't reach the database, or the admin migration hasn't been run yet. Check your Supabase project, then try again.
      </p>
      <Button variant="secondary" onClick={reset} className="mt-6">
        <RotateCcw className="h-4 w-4" aria-hidden="true" />
        Try again
      </Button>
    </div>
  );
}
