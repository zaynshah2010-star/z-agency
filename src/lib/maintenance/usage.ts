/** Supabase plan limits we watch. Set SUPABASE_PLAN=pro once the project is upgraded. */
export const PLAN_LIMITS = {
  free: { database: 500 * 1024 ** 2, files: 1024 ** 3 },
  pro: { database: 8 * 1024 ** 3, files: 100 * 1024 ** 3 },
} as const;

export type SupabasePlan = keyof typeof PLAN_LIMITS;

/** Warn at this share of a limit, so there's time to upgrade. */
export const USAGE_WARN_AT = 0.7;

export function currentPlan(value: string | undefined): SupabasePlan {
  return value?.trim().toLowerCase() === "pro" ? "pro" : "free";
}

export interface UsageMeter {
  label: string;
  used: number;
  limit: number;
  share: number;
  warn: boolean;
}

export function usageMeters(databaseBytes: number, fileBytes: number, plan: SupabasePlan): UsageMeter[] {
  const l = PLAN_LIMITS[plan];
  const meter = (label: string, used: number, limit: number): UsageMeter => {
    const share = limit > 0 ? used / limit : 0;
    return { label, used, limit, share, warn: share >= USAGE_WARN_AT };
  };
  return [meter("Database", databaseBytes, l.database), meter("Files (voice notes)", fileBytes, l.files)];
}

export function formatBytes(n: number): string {
  if (n < 1024 ** 2) return `${Math.max(0, Math.round(n / 1024))} KB`;
  if (n < 1024 ** 3) return `${(n / 1024 ** 2).toFixed(n < 10 * 1024 ** 2 ? 1 : 0)} MB`;
  return `${(n / 1024 ** 3).toFixed(1)} GB`;
}
