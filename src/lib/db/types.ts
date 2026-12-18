import type { HandoverReason, HandoverStatus } from "../ai/types";
import type { Channel, Tone } from "../knowledge/types";

/** Row shapes as returned by Supabase. Kept by hand to match supabase/migrations. */

export interface BusinessRow {
  id: string;
  owner_id: string;
  slug: string;
  business_name: string;
  address: string | null;
  phone: string | null;
  email: string | null;
  opening_hours: unknown;
  booking_url: string | null;
  /** Where happy customers are invited to leave a review. */
  review_url?: string | null;
  /** "GB" or "SA": the shop's currency and local time. */
  country?: string | null;
  policies: string | null;
  human_contact_name: string | null;
  human_contact_phone: string | null;
  human_contact_email: string | null;
  suspended: boolean;
  suspended_at: string | null;
  /** Meta phone number ID of the shop's WhatsApp number, linked by a Super Admin. */
  whatsapp_phone_number_id?: string | null;
  /** Twilio number (E.164) that answers calls for the shop, linked by a Super Admin. */
  voice_phone_number?: string | null;
  owner_email: string | null;
  /** Set by a Super Admin; owners can't write it. */
  created_at: string;
  updated_at: string;
}

export interface AiSettingsRow {
  business_id: string;
  assistant_enabled: boolean;
  welcome_message: string;
  tone: Tone;
  custom_instructions: string | null;
  handover_webhook_url: string | null;
}

export interface ServiceRow {
  id: string;
  business_id: string;
  service_name: string;
  description: string | null;
  price: number | string | null;
  price_from: boolean;
  duration_minutes: number | null;
  sort_order: number;
  icon?: string | null;
  name_i18n?: unknown;
}

export interface StaffRow {
  id: string;
  business_id: string;
  name: string;
  role: string | null;
  /** Percent of each customer's payment the barber earns, if the shop pays commission. */
  commission_percent?: number | string | null;
}

export interface FaqRow {
  id: string;
  business_id: string;
  question: string;
  answer: string;
}

export interface ConversationRow {
  id: string;
  business_id: string;
  customer_name: string | null;
  customer_contact: string | null;
  channel: Channel;
  status: "active" | "needs_human" | "closed";
  escalated: boolean;
  unclear_count: number;
  message_count: number;
  last_message_preview: string | null;
  last_message_at: string;
  created_at: string;
}

export interface MessageRow {
  id: string;
  conversation_id: string;
  business_id: string;
  sender: "customer" | "assistant" | "staff" | "system";
  message: string;
  created_at: string;
}

export interface HandoverRow {
  id: string;
  business_id: string;
  conversation_id: string;
  reason: HandoverReason;
  details: string | null;
  customer_name: string | null;
  customer_contact: string | null;
  status: HandoverStatus;
  notified_at: string | null;
  created_at: string;
  updated_at: string;
}

/** numeric columns arrive as strings from PostgREST */
export function toNumberOrNull(value: number | string | null | undefined): number | null {
  if (value === null || value === undefined || value === "") return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}
