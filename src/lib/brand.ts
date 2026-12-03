/**
 * Product branding. The name is editable through NEXT_PUBLIC_BRAND_NAME so it is never
 * hardcoded across the interface.
 */
export const BRAND = {
  name: process.env.NEXT_PUBLIC_BRAND_NAME?.trim() || "Zagency",
  tagline: "The AI receptionist for independent barbershops",
  /** Optional. Shown to shop owners who need help with billing. */
  supportEmail: process.env.NEXT_PUBLIC_SUPPORT_EMAIL?.trim() || null,
} as const;
