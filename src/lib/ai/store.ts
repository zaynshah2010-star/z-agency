import type { Channel } from "../knowledge/types";
import type { HandoverReason } from "./types";

/** Persistence used by the receptionist. Supabase implements it in production; tests use memory. */

export type Sender = "customer" | "assistant" | "staff" | "system";

export interface ConversationRecord {
  id: string;
  businessId: string;
  customerName: string | null;
  customerContact: string | null;
  unclearCount: number;
  messageCount: number;
}

export interface StoredMessage {
  sender: Sender;
  message: string;
}

export interface ConversationPatch {
  customerName?: string;
  customerContact?: string;
  status?: "active" | "needs_human" | "closed";
  escalated?: boolean;
  unclearCount?: number;
  messageCount?: number;
  lastMessagePreview?: string;
}

export interface EnsureHandoverInput {
  businessId: string;
  conversationId: string;
  reason: HandoverReason;
  details: string | null;
  customerName: string | null;
  customerContact: string | null;
}

export interface EnsureHandoverResult {
  id: string;
  created: boolean;
  notified: boolean;
}

export interface ConversationStore {
  getConversation(id: string): Promise<ConversationRecord | null>;
  createConversation(input: { businessId: string; channel: Channel }): Promise<ConversationRecord>;
  getRecentMessages(conversationId: string, limit: number): Promise<StoredMessage[]>;
  addMessage(input: { conversationId: string; businessId: string; sender: Sender; message: string }): Promise<void>;
  updateConversation(id: string, patch: ConversationPatch): Promise<void>;
  /** Creates a handover unless one is already open for this conversation. */
  ensureHandover(input: EnsureHandoverInput): Promise<EnsureHandoverResult>;
  markHandoverNotified(id: string): Promise<void>;
}

export interface HandoverNotification {
  businessName: string;
  reason: HandoverReason;
  customerMessage: string;
  customerContact: string | null;
  conversationId: string;
}

export interface HandoverNotifier {
  notify(notification: HandoverNotification): Promise<void>;
}

export class StoreUnavailableError extends Error {
  constructor(message = "Database unavailable") {
    super(message);
    this.name = "StoreUnavailableError";
  }
}
