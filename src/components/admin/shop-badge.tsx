import { Badge } from "@/components/ui/badge";
import type { ShopState } from "@/lib/admin/shops";

const LABEL: Record<ShopState, string> = { live: "Live", off: "Assistant off", paused: "Paused", unpaid: "No package" };
const TONE = { live: "sage", off: "mute", paused: "ember", unpaid: "brass" } as const;

export function ShopBadge({ state }: { state: ShopState }) {
  return <Badge tone={TONE[state]}>{LABEL[state]}</Badge>;
}
