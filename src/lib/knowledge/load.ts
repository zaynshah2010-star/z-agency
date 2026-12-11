import { isCountry } from "./country";
import type { SupabaseClient } from "@supabase/supabase-js";
import { StoreUnavailableError } from "../ai/store";
import { toAccess, type Access } from "../billing/access";
import {
  toNumberOrNull,
  type AiSettingsRow,
  type BusinessRow,
  type FaqRow,
  type ServiceRow,
  type StaffRow,
} from "../db/types";
import { normalizeOpeningHours } from "./format";
import { TONES, type BusinessKnowledge, type Tone } from "./types";

const DEFAULT_WELCOME = "Hi! I'm the virtual receptionist. Ask me about prices, opening times, where we are or how to book.";

export interface LoadedBusiness {
  knowledge: BusinessKnowledge;
  /** Owner's alert webhook. Kept out of the knowledge so it never reaches the model. */
  webhookUrl: string | null;
  /** Paused by a platform admin: no public page, no chat. */
  suspended: boolean;
  ownerId: string;
  /** The shop's package and what it unlocks. */
  /** Subscription and what it allows, from business_access(). */
  access: Access;
}

export function toKnowledge(
  b: BusinessRow,
  settings: Partial<AiSettingsRow> | null,
  services: ServiceRow[],
  staff: StaffRow[],
  faqs: FaqRow[],
): BusinessKnowledge {
  const tone: Tone = TONES.includes(settings?.tone as Tone) ? (settings?.tone as Tone) : "friendly";
  return {
    id: b.id,
    slug: b.slug,
    name: b.business_name,
    address: b.address,
    phone: b.phone,
    email: b.email,
    bookingUrl: b.booking_url,
    country: isCountry(b.country) ? b.country : "GB",
    openingHours: normalizeOpeningHours(b.opening_hours),
    policies: b.policies,
    humanContact: { name: b.human_contact_name, phone: b.human_contact_phone, email: b.human_contact_email },
    services: services.map((s) => ({
      name: s.service_name,
      description: s.description,
      price: toNumberOrNull(s.price),
      priceFrom: s.price_from,
      durationMinutes: s.duration_minutes,
    })),
    staff: staff.map((p) => ({ name: p.name, role: p.role })),
    faqs: faqs.map((f) => ({ question: f.question, answer: f.answer })),
    ai: {
      enabled: settings?.assistant_enabled ?? true,
      welcomeMessage: settings?.welcome_message?.trim() || DEFAULT_WELCOME,
      tone,
      customInstructions: settings?.custom_instructions ?? null,
    },
  };
}

/** Load one shop's knowledge by its public slug. Every query is scoped to that business only. */
export function loadKnowledgeBySlug(db: SupabaseClient, slug: string): Promise<LoadedBusiness | null> {
  return loadKnowledgeWhere(db, "slug", slug);
}

/** The shop a WhatsApp number (Meta phone number ID) is linked to, if any. */
export function loadKnowledgeByWhatsAppNumber(db: SupabaseClient, phoneNumberId: string): Promise<LoadedBusiness | null> {
  return loadKnowledgeWhere(db, "whatsapp_phone_number_id", phoneNumberId);
}

/** The shop a phone number (E.164) is linked to, if any. */
export function loadKnowledgeByVoiceNumber(db: SupabaseClient, number: string): Promise<LoadedBusiness | null> {
  return loadKnowledgeWhere(db, "voice_phone_number", number);
}

async function loadKnowledgeWhere(db: SupabaseClient, column: "slug" | "whatsapp_phone_number_id" | "voice_phone_number", value: string): Promise<LoadedBusiness | null> {
  const { data: business, error } = await db.from("businesses").select("*").eq(column, value).maybeSingle();
  if (error) throw new StoreUnavailableError(error.message);
  if (!business) return null;
  const b = business as BusinessRow;

  const [settings, services, staff, faqs, access] = await Promise.all([
    db.from("ai_settings").select("*").eq("business_id", b.id).maybeSingle(),
    db.from("services").select("*").eq("business_id", b.id).order("sort_order").order("created_at"),
    db.from("staff").select("*").eq("business_id", b.id).order("created_at"),
    db.from("faqs").select("*").eq("business_id", b.id).order("created_at"),
    db.rpc("business_access", { p_business_id: b.id }),
  ]);
  const failed = [settings, services, staff, faqs, access].find((r) => r.error);
  if (failed?.error) throw new StoreUnavailableError(failed.error.message);

  const s = (settings.data ?? null) as AiSettingsRow | null;
  return {
    knowledge: toKnowledge(b, s, (services.data ?? []) as ServiceRow[], (staff.data ?? []) as StaffRow[], (faqs.data ?? []) as FaqRow[]),
    webhookUrl: s?.handover_webhook_url ?? null,
    suspended: b.suspended === true,
    ownerId: b.owner_id,
    access: toAccess((Array.isArray(access.data) ? access.data[0] : access.data) as Record<string, unknown> | null),
  };
}
