import type { Validated } from "./chat";

export const DEMO_PACKAGES = ["starter", "growth", "complete", "unsure"] as const;
export type DemoPackage = (typeof DEMO_PACKAGES)[number];
export const DEMO_PACKAGE_LABELS: Record<DemoPackage, string> = {
  starter: "Starter",
  growth: "Growth",
  complete: "Complete",
  unsure: "Not sure yet",
};

export const REQUEST_TYPES = ["demo", "whatsapp_waitlist", "phone_waitlist"] as const;
export type RequestType = (typeof REQUEST_TYPES)[number];
export const REQUEST_TYPE_LABELS: Record<RequestType, string> = {
  demo: "Demo",
  whatsapp_waitlist: "WhatsApp waitlist",
  phone_waitlist: "Phone waitlist",
};
/** The package each waitlist leads to. */
const WAITLIST_PACKAGE: Record<Exclude<RequestType, "demo">, DemoPackage> = {
  whatsapp_waitlist: "growth",
  phone_waitlist: "complete",
};

export function isRequestType(value: unknown): value is RequestType {
  return typeof value === "string" && (REQUEST_TYPES as readonly string[]).includes(value);
}

export function isDemoPackage(value: unknown): value is DemoPackage {
  return typeof value === "string" && (DEMO_PACKAGES as readonly string[]).includes(value);
}

export interface DemoRequest {
  name: string;
  shopName: string;
  email: string;
  phone: string | null;
  package: DemoPackage;
  message: string | null;
  type: RequestType;
  /** Hidden field real people never fill in. */
  honeypot: boolean;
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_RE = /^\+?[\d\s()-]{7,20}$/;

function str(v: unknown): string {
  return typeof v === "string" ? v.trim() : "";
}

export function validateDemoRequest(body: unknown): Validated<DemoRequest> {
  if (!body || typeof body !== "object") return { ok: false, error: "Invalid request.", status: 400 };
  const b = body as Record<string, unknown>;

  const name = str(b.name);
  const shopName = str(b.shopName);
  const email = str(b.email).toLowerCase();
  const phone = str(b.phone);
  const message = str(b.message);

  if (!name || name.length > 80) return { ok: false, error: "Please enter your name.", status: 400 };
  if (!shopName || shopName.length > 120) return { ok: false, error: "Please enter your shop's name.", status: 400 };
  if (!EMAIL_RE.test(email) || email.length > 200) return { ok: false, error: "Please enter a valid email address.", status: 400 };
  if (phone && !PHONE_RE.test(phone)) return { ok: false, error: "That phone number doesn't look right.", status: 400 };
  if (message.length > 1000) return { ok: false, error: "Please keep your message under 1,000 characters.", status: 400 };

  const type: RequestType = isRequestType(b.type) ? b.type : "demo";
  return {
    ok: true,
    value: {
      name,
      shopName,
      email,
      phone: phone || null,
      package: type === "demo" ? (isDemoPackage(b.package) ? b.package : "unsure") : WAITLIST_PACKAGE[type],
      message: message || null,
      type,
      honeypot: str(b.website).length > 0,
    },
  };
}
