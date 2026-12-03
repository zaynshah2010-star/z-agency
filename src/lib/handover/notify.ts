import type { HandoverNotification, HandoverNotifier } from "../ai/store";
import { HANDOVER_REASON_LABELS } from "../ai/types";

/**
 * Handover alerts via an owner-supplied webhook (Slack, Discord, Zapier or Make).
 * Hosts are allow-listed so the server can't be pointed at arbitrary internal addresses.
 */
const ALLOWED_HOSTS = [
  /^hooks\.slack\.com$/,
  /^(?:ptb\.|canary\.)?discord(?:app)?\.com$/,
  /^hooks\.zapier\.com$/,
  /^hook\.[a-z0-9-]+\.make\.com$/,
];

export function isAllowedWebhookUrl(raw: string): boolean {
  try {
    const url = new URL(raw);
    return url.protocol === "https:" && !url.username && !url.password && !url.port && ALLOWED_HOSTS.some((r) => r.test(url.hostname));
  } catch {
    return false;
  }
}

export class WebhookNotifier implements HandoverNotifier {
  constructor(
    private readonly url: string,
    private readonly appUrl: string,
    private readonly fetchImpl: typeof fetch = fetch,
  ) {}

  async notify(n: HandoverNotification): Promise<void> {
    if (!isAllowedWebhookUrl(this.url)) throw new Error("Webhook URL is not on the allow-list");
    const excerpt = n.customerMessage.length > 300 ? `${n.customerMessage.slice(0, 299)}…` : n.customerMessage;
    const text = [
      `New handover for ${n.businessName}: ${HANDOVER_REASON_LABELS[n.reason]}`,
      `Customer wrote: "${excerpt}"`,
      n.customerContact ? `Contact: ${n.customerContact}` : "No contact details yet.",
      `Open the conversation: ${this.appUrl}/dashboard/conversations/${n.conversationId}`,
    ].join("\n");

    const res = await this.fetchImpl(this.url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      // Slack reads "text", Discord reads "content"; Zapier and Make accept either.
      body: JSON.stringify({ text, content: text }),
      signal: AbortSignal.timeout(5000),
      redirect: "error",
    });
    if (!res.ok) throw new Error(`Webhook responded with ${res.status}`);
  }
}
