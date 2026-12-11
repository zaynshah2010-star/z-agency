import type { CountryCode } from "./country";

/** Channel-agnostic description of one barbershop. Everything the AI may say comes from here. */

export type Channel = "web" | "whatsapp" | "phone";

export const DAY_KEYS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"] as const;
export type DayKey = (typeof DAY_KEYS)[number];
export const DAY_LABELS: Record<DayKey, string> = {
  mon: "Monday",
  tue: "Tuesday",
  wed: "Wednesday",
  thu: "Thursday",
  fri: "Friday",
  sat: "Saturday",
  sun: "Sunday",
};

export interface DayHours {
  closed: boolean;
  open: string; // "09:00"
  close: string; // "18:00"
}
/** A missing day means the owner has not provided hours for it. */
export type OpeningHours = Partial<Record<DayKey, DayHours>>;

export type Tone = "friendly" | "professional" | "relaxed";
export const TONES: Tone[] = ["friendly", "professional", "relaxed"];

export interface ServiceInfo {
  name: string;
  description: string | null;
  price: number | null;
  priceFrom: boolean;
  durationMinutes: number | null;
}

export interface StaffInfo {
  name: string;
  role: string | null;
}

export interface FaqInfo {
  question: string;
  answer: string;
}

export interface AiSettings {
  enabled: boolean;
  welcomeMessage: string;
  tone: Tone;
  customInstructions: string | null;
}

export interface BusinessKnowledge {
  id: string;
  slug: string;
  name: string;
  address: string | null;
  phone: string | null;
  email: string | null;
  bookingUrl: string | null;
  openingHours: OpeningHours;
  policies: string | null;
  humanContact: { name: string | null; phone: string | null; email: string | null };
  services: ServiceInfo[];
  staff: StaffInfo[];
  faqs: FaqInfo[];
  ai: AiSettings;
  /** Where the shop is: its currency and local time. United Kingdom when not set. */
  country?: CountryCode;
}
