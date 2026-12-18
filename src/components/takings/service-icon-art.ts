import type { ServiceIconKind } from "@/lib/takings/service-icons";

/**
 * Drawings for each kind of service, on a 48×48 grid. Our own constants (never user text), drawn with
 * the current text colour: outlines with `stroke`, light fills with `fill-opacity`.
 */
export const SERVICE_ICON_ART: Record<ServiceIconKind, string> = {
  haircut: `<circle cx="14" cy="37" r="6"/><circle cx="34" cy="37" r="6"/><path d="M18.5 32.5 33 6"/><path d="M29.5 32.5 15 6"/><circle cx="24" cy="21" r="1.6" fill="currentColor" stroke="none"/>`,
  fade: `<rect x="15" y="13" width="18" height="29" rx="6" fill="currentColor" fill-opacity=".22"/><rect x="13" y="7" width="22" height="7" rx="2"/><path d="M16 7V3M20 7V3M24 7V3M28 7V3M32 7V3"/><rect x="21.5" y="21" width="5" height="10" rx="2.5" fill="currentColor" stroke="none"/><path d="M24 42v4"/>`,
  beard: `<path d="M10 20c0-9.5 6-16 14-16s14 6.5 14 16"/><path d="M10 20c1.5 10 6.5 16 14 16s12.5-6 14-16c0 14-6 24-14 24S10 34 10 20z" fill="currentColor" fill-opacity=".3"/><circle cx="18" cy="19" r="1.7" fill="currentColor" stroke="none"/><circle cx="30" cy="19" r="1.7" fill="currentColor" stroke="none"/><path d="M17 29c3-3 6-2.5 7-1 1-1.5 4-2 7 1"/>`,
  shave: `<g transform="rotate(-35 24 24)"><path d="M1 18h29v12H10C4.5 30 1 25.5 1 18z" fill="currentColor" fill-opacity=".22"/><path d="M5 22.5h21"/><path d="M30 20.5l16 5.5-2 5.5L30 27.5"/><circle cx="31" cy="24" r="2.2" fill="currentColor" stroke="none"/></g>`,
  kids: `<circle cx="24" cy="27" r="15" fill="currentColor" fill-opacity=".15"/><path d="M18 13c2-4.5 6-4.5 6-1 0-3.5 5-3.5 6 1"/><circle cx="19" cy="26" r="1.9" fill="currentColor" stroke="none"/><circle cx="29" cy="26" r="1.9" fill="currentColor" stroke="none"/><path d="M18.5 32c3 4 8 4 11 0"/>`,
  wash: `<path d="M22 6s-11 12.5-11 21a11 11 0 0 0 22 0c0-8.5-11-21-11-21z" fill="currentColor" fill-opacity=".22"/><path d="M17 29a5 5 0 0 0 5 5"/><circle cx="38" cy="11" r="3.5"/><circle cx="39" cy="22" r="2.2"/>`,
  color: `<path d="M7 27h28c0 8-6 14-14 14S7 35 7 27z" fill="currentColor" fill-opacity=".3"/><path d="M27 23 42 6"/><path d="M23 27l3-6 4 3"/><path d="M12 27c0-3 2-4 3-6"/>`,
  styling: `<circle cx="29" cy="18" r="11" fill="currentColor" fill-opacity=".18"/><circle cx="29" cy="18" r="4"/><path d="M18 13H6v10h12"/><path d="M26 29l-2 15h7l2-15"/><path d="M2 14v8"/>`,
  eyebrows: `<path d="M5 18c6-8 14-8 17-4" stroke-width="4"/><path d="M26 14c3-4 11-4 17 4" stroke-width="4"/><path d="M7 29c4-5 10-5 14 0-4 5-10 5-14 0z"/><path d="M27 29c4-5 10-5 14 0-4 5-10 5-14 0z"/><circle cx="14" cy="29" r="2" fill="currentColor" stroke="none"/><circle cx="34" cy="29" r="2" fill="currentColor" stroke="none"/>`,
  facial: `<path d="M24 4c10 0 16 9 16 20 0 12-7 20-16 20S8 36 8 24C8 13 14 4 24 4z"/><circle cx="17" cy="21" r="4.5" fill="currentColor" fill-opacity=".3"/><circle cx="31" cy="21" r="4.5" fill="currentColor" fill-opacity=".3"/><path d="M18 33c3 3 9 3 12 0"/>`,
  massage: `<path d="M14 26V13a3 3 0 0 1 6 0v10M20 22V9a3 3 0 0 1 6 0v13M26 22V11a3 3 0 0 1 6 0v13M32 24v-6a3 3 0 0 1 6 0v12c0 8-6 14-13 14-6 0-10-3-13-8l-5-8a3 3 0 0 1 5-3l2 3" fill="currentColor" fill-opacity=".15"/>`,
  towel: `<rect x="6" y="27" width="36" height="14" rx="7" fill="currentColor" fill-opacity=".22"/><circle cx="35" cy="34" r="4"/><path d="M15 21c-3-4 3-6 0-11M24 21c-3-4 3-6 0-11M33 21c-3-4 3-6 0-11"/>`,
  other: `<path d="M24 5l4.8 12.4L42 19l-10 8.6 3.1 13.4L24 33.8 12.9 41 16 27.6 6 19l13.2-1.6z" fill="currentColor" fill-opacity=".22"/>`,
};
