import { Banknote, BellRing, Bot, CircleHelp, House, MessageCircle, Store, Tag, UserRound } from "lucide-react";
type LucideIcon = typeof House;

/** One picture per dashboard page, used in the menu and the page heading, so the same picture always means the same place. */
export const PAGE_ICON: Record<string, LucideIcon> = {
  "/dashboard": House,
  "/dashboard/conversations": MessageCircle,
  "/dashboard/handovers": BellRing,
  "/dashboard/takings": Banknote,
  "/dashboard/business": Store,
  "/dashboard/services": Tag,
  "/dashboard/faqs": CircleHelp,
  "/dashboard/settings": Bot,
  "/dashboard/package": UserRound,
};

/** A colour per page, so each picture is also told apart by colour. */
export const PAGE_TINT: Record<string, string> = {
  "/dashboard": "text-brass bg-brass/15",
  "/dashboard/conversations": "text-steel bg-steel/15",
  "/dashboard/handovers": "text-ember bg-ember/15",
  "/dashboard/takings": "text-sage bg-sage/15",
  "/dashboard/business": "text-brass bg-brass/15",
  "/dashboard/services": "text-sage bg-sage/15",
  "/dashboard/faqs": "text-steel bg-steel/15",
  "/dashboard/settings": "text-brass bg-brass/15",
  "/dashboard/package": "text-soft bg-smoke",
};
