import { createHmac, timingSafeEqual } from "node:crypto";

/*
 * Twilio Voice. Every webhook is signed: X-Twilio-Signature is base64(HMAC-SHA1(auth token,
 * full URL + each POST parameter name and value, sorted by name)). Anything unsigned is refused.
 */

export function twilioSignature(url: string, params: Record<string, string>, authToken: string): string {
  const data = url + Object.keys(params).sort().map((k) => k + params[k]).join("");
  return createHmac("sha1", authToken).update(data, "utf8").digest("base64");
}

export function verifyTwilioSignature(url: string, params: Record<string, string>, header: string | null, authToken: string): boolean {
  if (!header || !authToken) return false;
  const expected = Buffer.from(twilioSignature(url, params, authToken));
  const given = Buffer.from(header.trim());
  return given.length === expected.length && timingSafeEqual(given, expected);
}

export function escapeXml(s: string): string {
  return s.replace(/[<>&"']/g, (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", '"': "&quot;", "'": "&apos;" })[c]!);
}

/** Replies are written for a screen; on a call, links are read out badly, so point to them instead. */
export function toSpoken(reply: string): string {
  return reply
    .replace(/https?:\/\/\S+/g, "the online booking page")
    .replace(/the online booking page[.,]?\s*the online booking page/g, "the online booking page")
    .replace(/£(\d+)\.00\b/g, "£$1")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 900);
}

export const VOICE = "Polly.Amy-Neural";
export const LANGUAGE = "en-GB";

const say = (text: string) => `<Say voice="${VOICE}" language="${LANGUAGE}">${escapeXml(text)}</Say>`;

export function twiml(body: string): string {
  return `<?xml version="1.0" encoding="UTF-8"?><Response>${body}</Response>`;
}

/** Say something, then listen for the caller's answer and send it to `action`. */
export function sayAndListen(text: string, action: string): string {
  return twiml(
    `<Gather input="speech" action="${escapeXml(action)}" method="POST" language="${LANGUAGE}" speechTimeout="auto" speechModel="phone_call" enhanced="true" actionOnEmptyResult="true">${say(text)}</Gather>` +
      `<Redirect method="POST">${escapeXml(action)}</Redirect>`,
  );
}

export function sayAndHangUp(text: string): string {
  return twiml(`${say(text)}<Hangup/>`);
}

/** The caller is wrapping up. */
export function isGoodbye(speech: string): boolean {
  return /^(no(pe)?|no thanks?|no thank you|that'?s (it|all)|nothing( else)?|bye|goodbye|cheers,? bye|that'?s everything)\b[.!]?$/i.test(speech.trim()) ||
    /\b(goodbye|bye bye|that'?s all (thanks|thank you))\b/i.test(speech);
}

export function normaliseNumber(n: string | null | undefined): string | null {
  const v = (n ?? "").replace(/[\s()-]/g, "");
  return /^\+[1-9][0-9]{6,14}$/.test(v) ? v : null;
}
