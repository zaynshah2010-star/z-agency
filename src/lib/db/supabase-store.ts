import type { SupabaseClient } from "@supabase/supabase-js";
import {
  StoreUnavailableError,
  type ConversationPatch,
  type ConversationRecord,
  type ConversationStore,
  type EnsureHandoverInput,
  type EnsureHandoverResult,
  type Sender,
  type StoredMessage,
} from "../ai/store";
import type { Channel } from "../knowledge/types";

const CONVO_COLUMNS = "id, business_id, customer_name, customer_contact, unclear_count, message_count";

type ConvoSelect = {
  id: string;
  business_id: string;
  customer_name: string | null;
  customer_contact: string | null;
  unclear_count: number;
  message_count: number;
};

function toRecord(row: ConvoSelect): ConversationRecord {
  return {
    id: row.id,
    businessId: row.business_id,
    customerName: row.customer_name,
    customerContact: row.customer_contact,
    unclearCount: row.unclear_count ?? 0,
    messageCount: row.message_count ?? 0,
  };
}

/** Server-side store. Uses the service role, so every query is explicitly scoped by id/business_id. */
export class SupabaseConversationStore implements ConversationStore {
  constructor(private readonly db: SupabaseClient) {}

  private fail(error: { message?: string } | null): never {
    throw new StoreUnavailableError(error?.message ?? "Unknown database error");
  }

  async getConversation(id: string): Promise<ConversationRecord | null> {
    const { data, error } = await this.db.from("conversations").select(CONVO_COLUMNS).eq("id", id).maybeSingle();
    if (error) this.fail(error);
    return data ? toRecord(data as ConvoSelect) : null;
  }

  async createConversation(input: { businessId: string; channel: Channel }): Promise<ConversationRecord> {
    const { data, error } = await this.db
      .from("conversations")
      .insert({ business_id: input.businessId, channel: input.channel })
      .select(CONVO_COLUMNS)
      .single();
    if (error || !data) this.fail(error);
    return toRecord(data as ConvoSelect);
  }

  async getRecentMessages(conversationId: string, limit: number): Promise<StoredMessage[]> {
    const { data, error } = await this.db
      .from("messages")
      .select("sender, message")
      .eq("conversation_id", conversationId)
      .order("created_at", { ascending: false })
      .limit(limit);
    if (error) this.fail(error);
    return ((data ?? []) as Array<{ sender: Sender; message: string }>).reverse();
  }

  async addMessage(input: { conversationId: string; businessId: string; sender: Sender; message: string }): Promise<void> {
    const { error } = await this.db.from("messages").insert({
      conversation_id: input.conversationId,
      business_id: input.businessId,
      sender: input.sender,
      message: input.message.slice(0, 4000),
    });
    if (error) this.fail(error);
  }

  async updateConversation(id: string, patch: ConversationPatch): Promise<void> {
    const update: Record<string, unknown> = { last_message_at: new Date().toISOString() };
    if (patch.customerName !== undefined) update.customer_name = patch.customerName;
    if (patch.customerContact !== undefined) update.customer_contact = patch.customerContact;
    if (patch.status !== undefined) update.status = patch.status;
    if (patch.escalated !== undefined) update.escalated = patch.escalated;
    if (patch.unclearCount !== undefined) update.unclear_count = patch.unclearCount;
    if (patch.messageCount !== undefined) update.message_count = patch.messageCount;
    if (patch.lastMessagePreview !== undefined) update.last_message_preview = patch.lastMessagePreview;
    const { error } = await this.db.from("conversations").update(update).eq("id", id);
    if (error) this.fail(error);
  }

  private async findOpenHandover(conversationId: string): Promise<EnsureHandoverResult | null> {
    const { data, error } = await this.db
      .from("handover_requests")
      .select("id, notified_at")
      .eq("conversation_id", conversationId)
      .neq("status", "resolved")
      .limit(1)
      .maybeSingle();
    if (error) this.fail(error);
    if (!data) return null;
    const row = data as { id: string; notified_at: string | null };
    return { id: row.id, created: false, notified: row.notified_at !== null };
  }

  async ensureHandover(input: EnsureHandoverInput): Promise<EnsureHandoverResult> {
    const existing = await this.findOpenHandover(input.conversationId);
    if (existing) return existing;

    const { data, error } = await this.db
      .from("handover_requests")
      .insert({
        business_id: input.businessId,
        conversation_id: input.conversationId,
        reason: input.reason,
        details: input.details,
        customer_name: input.customerName,
        customer_contact: input.customerContact,
      })
      .select("id")
      .single();

    if (error?.code === "23505") {
      // created by a parallel request a moment ago
      const raced = await this.findOpenHandover(input.conversationId);
      if (raced) return raced;
    }
    if (error || !data) this.fail(error);
    return { id: (data as { id: string }).id, created: true, notified: false };
  }

  async markHandoverNotified(id: string): Promise<void> {
    const { error } = await this.db
      .from("handover_requests")
      .update({ notified_at: new Date().toISOString() })
      .eq("id", id);
    if (error) this.fail(error);
  }
}
