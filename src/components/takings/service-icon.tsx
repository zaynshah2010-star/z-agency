import type { ServiceIconKind } from "@/lib/takings/service-icons";
import { SERVICE_ICON_ART } from "./service-icon-art";

/** A picture for a service. Decorative: the service's name is always shown next to it. */
export function ServiceIcon({ kind, className }: { kind: ServiceIconKind; className?: string }) {
  return (
    <svg
      viewBox="0 0 48 48"
      fill="none"
      stroke="currentColor"
      strokeWidth={2.6}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
      className={className}
      // Fixed drawings from our own code, never user text.
      dangerouslySetInnerHTML={{ __html: SERVICE_ICON_ART[kind] }}
    />
  );
}
