import type { IncomingMessage, ReceptionistResult } from "../ai/receptionist";
import type { Channel } from "../knowledge/types";

/**
 * Every channel plugs into the same receptionist (`handleCustomerMessage`), knowledge base and
 * conversation tables. An adapter only translates between the channel's wire format and ours.
 *
 * Website chat: implemented in src/app/api/chat/route.ts.
 * WhatsApp and phone: see README.md in this folder for the planned adapters.
 */
export interface ChannelAdapter<Inbound, Outbound> {
  channel: Channel;
  /** Verify the inbound request really came from the provider (signature check). */
  verify(request: Request): Promise<boolean>;
  /** Work out which business the message is for, e.g. from the WhatsApp number or the dialled number. */
  resolveBusinessSlug(inbound: Inbound): Promise<string | null>;
  /** Find or create the conversation key for this customer (phone number, WhatsApp ID, call SID). */
  toIncoming(inbound: Inbound, conversationId: string | null): IncomingMessage;
  /** Turn the receptionist's answer into the provider's response format. */
  toOutbound(result: ReceptionistResult): Outbound;
}
