import type {
  ConversationPatch,
  ConversationRecord,
  ConversationStore,
  EnsureHandoverResult,
  StoredMessage,
} from "../ai/store";

export const DEMO_CONVERSATION_ID = "00000000-0000-4000-8000-0000000d3e01";

/**
 * A conversation that lives only for one request. The browser sends the recent turns back each time,
 * so the demo has context without saving anything to the database.
 */
export class EphemeralStore implements ConversationStore {
  private record: ConversationRecord;
  private messages: StoredMessage[];
  patch: ConversationPatch = {};

  constructor(businessId: string, history: StoredMessage[], unclearCount: number) {
    this.messages = [...history];
    this.record = {
      id: DEMO_CONVERSATION_ID,
      businessId,
      customerName: null,
      customerContact: null,
      unclearCount,
      messageCount: history.length,
    };
  }

  async getConversation(id: string) {
    return id === this.record.id ? this.record : null;
  }
  async createConversation() {
    return this.record;
  }
  async getRecentMessages(_id: string, limit: number) {
    return this.messages.slice(-limit);
  }
  async addMessage(input: { sender: StoredMessage["sender"]; message: string }) {
    this.messages.push({ sender: input.sender, message: input.message });
  }
  async updateConversation(_id: string, patch: ConversationPatch) {
    this.patch = { ...this.patch, ...patch };
  }
  /** The demo runs without handover, so this is never reached; it records nothing either way. */
  async ensureHandover(): Promise<EnsureHandoverResult> {
    return { id: "demo", created: false, notified: false };
  }
  async markHandoverNotified() {}
}
