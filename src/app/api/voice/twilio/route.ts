import { startCall } from "@/lib/voice/calls";
import { readTwilioRequest, respondUrl, xml } from "@/lib/voice/route-helpers";
import { sayAndHangUp } from "@/lib/voice/twilio";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

/** Twilio → Zagency when someone calls a shop's number. Signed by Twilio; anything else is refused. */
export async function POST(request: Request) {
  const req = await readTwilioRequest(request);
  if (!req.ok) return req.response;
  try {
    return xml(await startCall({ callSid: req.params.CallSid, from: req.params.From ?? null, to: req.params.To ?? null }, { db: req.db, pilot: req.pilot, respondUrl: respondUrl() }));
  } catch (error) {
    console.error("[voice] call start failed", error instanceof Error ? error.message : error);
    return xml(sayAndHangUp("Sorry, something went wrong. Please try again later."));
  }
}
