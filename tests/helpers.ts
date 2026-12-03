import type { LlmClient, LlmMessage } from "../src/lib/ai/llm";
import {
  StoreUnavailableError,
  type ConversationPatch,
  type ConversationRecord,
  type ConversationStore,
  type EnsureHandoverInput,
  type EnsureHandoverResult,
  type Sender,
  type StoredMessage,
} from "../src/lib/ai/store";
import type { Channel } from "../src/lib/knowledge/types";

type Convo = ConversationRecord & { channel: Channel; status: string; escalated: boolean; preview: string | null };
type Msg = { conversationId: string; businessId: string; sender: Sender; message: string };
type Handover = EnsureHandoverInput & { id: string; status: "new" | "in_progress" | "resolved"; notifiedAt: string | null };

let counter = 0;
const id = () => {
  counter += 1;
  return `00000000-0000-4000-8000-${counter.toString().padStart(12, "0")}`;
};

/** In-memory ConversationStore with a switch to simulate the database going down. */
export class MemoryStore implements ConversationStore {
  conversations = new Map<string, Convo>();
  messages: Msg[] = [];
  handovers: Handover[] = [];
  down = false;

  private check() {
    if (this.down) throw new StoreUnavailableError("simulated outage");
  }

  async getConversation(cid: string) {
    this.check();
    return this.conversations.get(cid) ?? null;
  }
  async createConversation(input: { businessId: string; channel: Channel }) {
    this.check();
    const c: Convo = {
      id: id(),
      businessId: input.businessId,
      channel: input.channel,
      customerName: null,
      customerContact: null,
      unclearCount: 0,
      messageCount: 0,
      status: "active",
      escalated: false,
      preview: null,
    };
    this.conversations.set(c.id, c);
    return c;
  }
  async getRecentMessages(conversationId: string, limit: number): Promise<StoredMessage[]> {
    this.check();
    return this.messages.filter((m) => m.conversationId === conversationId).slice(-limit);
  }
  async addMessage(input: Msg) {
    this.check();
    this.messages.push(input);
  }
  async updateConversation(cid: string, patch: ConversationPatch) {
    this.check();
    const c = this.conversations.get(cid);
    if (!c) throw new Error("missing conversation");
    if (patch.customerName !== undefined) c.customerName = patch.customerName;
    if (patch.customerContact !== undefined) c.customerContact = patch.customerContact;
    if (patch.status !== undefined) c.status = patch.status;
    if (patch.escalated !== undefined) c.escalated = patch.escalated;
    if (patch.unclearCount !== undefined) c.unclearCount = patch.unclearCount;
    if (patch.messageCount !== undefined) c.messageCount = patch.messageCount;
    if (patch.lastMessagePreview !== undefined) c.preview = patch.lastMessagePreview;
  }
  async ensureHandover(input: EnsureHandoverInput): Promise<EnsureHandoverResult> {
    this.check();
    const open = this.handovers.find((h) => h.conversationId === input.conversationId && h.status !== "resolved");
    if (open) return { id: open.id, created: false, notified: open.notifiedAt !== null };
    const h: Handover = { ...input, id: id(), status: "new", notifiedAt: null };
    this.handovers.push(h);
    return { id: h.id, created: true, notified: false };
  }
  async markHandoverNotified(hid: string) {
    this.check();
    const h = this.handovers.find((x) => x.id === hid);
    if (h) h.notifiedAt = new Date().toISOString();
  }
}

/** A fake model: returns whatever the script says, and records what it was sent. */
export class ScriptedLlm implements LlmClient {
  calls: LlmMessage[][] = [];
  constructor(private readonly script: (messages: LlmMessage[]) => string | Error) {}
  async complete(messages: LlmMessage[]): Promise<string> {
    this.calls.push(messages);
    const out = this.script(messages);
    if (out instanceof Error) throw out;
    return out;
  }
  get systemPrompt(): string {
    return this.calls.at(-1)?.[0]?.content ?? "";
  }
}

export function json(reply: string, extra: Partial<{ handover: boolean; handover_reason: string | null; understood: boolean }> = {}) {
  return JSON.stringify({ reply, handover: false, handover_reason: null, understood: true, ...extra });
}
