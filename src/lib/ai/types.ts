export const HANDOVER_REASONS = [
  "human_requested",
  "complaint",
  "refund_or_payment",
  "not_understood",
  "unusual_booking",
  "missing_information",
  "technical_error",
] as const;

export type HandoverReason = (typeof HANDOVER_REASONS)[number];

export const HANDOVER_REASON_LABELS: Record<HandoverReason, string> = {
  human_requested: "Asked for a person",
  complaint: "Complaint",
  refund_or_payment: "Refund or payment",
  not_understood: "Couldn't understand",
  unusual_booking: "Unusual booking request",
  missing_information: "Question it couldn't answer",
  technical_error: "Technical problem",
};

export function isHandoverReason(value: unknown): value is HandoverReason {
  return typeof value === "string" && (HANDOVER_REASONS as readonly string[]).includes(value);
}

export type HandoverStatus = "new" | "in_progress" | "resolved";
export const HANDOVER_STATUSES: HandoverStatus[] = ["new", "in_progress", "resolved"];
export const HANDOVER_STATUS_LABELS: Record<HandoverStatus, string> = {
  new: "New",
  in_progress: "In progress",
  resolved: "Resolved",
};
