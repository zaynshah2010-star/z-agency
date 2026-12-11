import { continueCall } from "@/lib/voice/calls";
import { readTwilioRequest, respondUrl, xml } from "@/lib/voice/route-helpers";
import { sayAndHangUp } from "@/lib/voice/twilio";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

/** Twilio → Zagency with what the caller just said. Signed by Twilio; anything else is refused. */
export async function POST(request: Request) {
  const req = await readTwilioRequest(request);
  if (!req.ok) return req.response;
  const turn = Math.max(1, Math.min(99, Number(new URL(request.url).searchParams.get("turn")) || 1));
  try {
    return xml(
      await continueCall(
        { callSid: req.params.CallSid, from: req.params.From ?? null, to: req.params.To ?? null, speech: req.params.SpeechResult ?? "", turn },
        { db: req.db, pilot: req.pilot, respondUrl: respondUrl() },
      ),
    );
  } catch (error) {
    console.error("[voice] turn failed", error instanceof Error ? error.message : error);
    return xml(sayAndHangUp("Sorry, something went wrong. Please call back in a moment."));
  }
}
