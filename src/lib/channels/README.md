# Channels

All channels share one brain and one data model:

```
 inbound event ──► ChannelAdapter ──► handleCustomerMessage() ──► reply ──► ChannelAdapter ──► provider
                                        │
                                        ├─ BusinessKnowledge (services, hours, FAQs, policies…)
                                        ├─ guards (no invented prices, slots or notifications)
                                        └─ conversations / messages / handover_requests tables
```

The `conversations.channel` column already accepts `web`, `whatsapp` and `phone`.

## Website (live)

`POST /api/chat` → `handleCustomerMessage({ channel: "web" })`.

## WhatsApp (planned, not implemented)

Meta WhatsApp Business Platform (Cloud API).

1. Add `whatsapp_phone_number_id` to `businesses` so an inbound number maps to one shop.
2. `GET /api/channels/whatsapp` — webhook verification (`hub.challenge`).
3. `POST /api/channels/whatsapp` — verify `X-Hub-Signature-256` with the app secret, map the sender's
   WhatsApp ID to an open conversation (add `external_id` to `conversations`), call
   `handleCustomerMessage({ channel: "whatsapp" })`, then send the reply with the Graph API
   `/{phone-number-id}/messages` endpoint.
4. Env: `WHATSAPP_TOKEN`, `WHATSAPP_APP_SECRET`, `WHATSAPP_VERIFY_TOKEN`.

## Phone (planned, not implemented)

Twilio Programmable Voice.

1. Add `twilio_number` to `businesses`.
2. `POST /api/channels/phone/incoming` — validate `X-Twilio-Signature`, answer with TwiML `<Gather input="speech">`
   (Twilio does the speech-to-text).
3. `POST /api/channels/phone/turn` — pass `SpeechResult` to `handleCustomerMessage({ channel: "phone" })`, reply with
   `<Say>` (text-to-speech) and another `<Gather>`.
4. When `result.handover` is set and a human number is configured, respond with `<Dial>` to transfer the call.
5. Env: `TWILIO_AUTH_TOKEN`.
