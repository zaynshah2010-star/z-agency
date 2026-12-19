# Zagency

An AI receptionist for independent UK barbershops, with two separate areas:

- **Barbershop dashboard** (`/dashboard`): each customer's private workspace. A shop owner sees only their own shop.
- **Super Admin** (`/admin`): our private control panel. Only accounts listed as platform admins can open it.

 Customers chat on the shop's website (or a hosted chat page), the AI answers from the shop's own price list, hours, FAQs and policies, shares the booking link, and hands complaints, refunds and anything it can't handle to the owner's dashboard.

The product name is set by `NEXT_PUBLIC_BRAND_NAME`. Nothing in the code hardcodes it.

**Stack:** Next.js 16 (App Router) · React 19 · TypeScript · Tailwind CSS 4 · Supabase (Postgres, Auth, RLS) · Groq · Lucide · Vercel

---

## 1. Run it locally

You need Node.js 20.9 or newer.

```bash
npm install
cp .env.example .env.local     # then fill in the values (steps 2 and 3)
npm run dev                    # http://localhost:3000
```

Then:

1. Open `/sign-up`, create an account and confirm your email.
2. You'll land on **Set up your shop**: enter the name, chat link, phone and booking link.
3. Add services and prices, opening times and FAQs in the dashboard.
4. Open your chat page (`/b/your-chat-link`) and ask a question. The conversation appears under **Conversations**.

## 2. Set up Supabase

1. Create a project at [supabase.com](https://supabase.com) (choose the London region for UK customers).
2. **Create the tables.** Open **SQL Editor → New query**, paste the whole of `supabase/migrations/20261202000000_init.sql` and run it. Then do the same, in order, with every other file in `supabase/migrations/` (platform admin, hardening, demo requests, billing). The file names start with dates, so alphabetical order is the right order.
   With the Supabase CLI instead: `supabase link --project-ref <ref>` then `supabase db push`.
3. **Copy the keys** from **Project Settings → API Keys** into `.env.local`:
   - `NEXT_PUBLIC_SUPABASE_URL` = Project URL (Project Settings → Data API)
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY` = the `anon` key, called the **publishable** key in newer projects
   - `SUPABASE_SERVICE_ROLE_KEY` = the `service_role` key, called the **secret** key in newer projects (server only, never share it)
4. **Auth URLs.** In **Authentication → URL Configuration**:
   - Site URL: `http://localhost:3000` (later, your Vercel URL)
   - Redirect URLs: add `http://localhost:3000/auth/callback` and `https://YOUR-DOMAIN/auth/callback`
5. Keep **Authentication → Sign In / Providers → Email → Confirm email** switched on. Whop payments are matched to shops by confirmed email; with confirmation off, anyone could sign up with a buyer's address and receive their package.

### Make yourself Super Admin

Sign up in the app first, then run this once in the Supabase SQL editor with your own email:

```sql
insert into public.platform_admins (user_id)
select id from auth.users where email = 'you@example.com';
```

Sign out and back in, then open `/admin`. There is deliberately no button for this: nobody can make themselves an admin from the app. Remove an admin with `delete from public.platform_admins where user_id = '…';`.

## 3. Set up Groq

1. Create an API key at [console.groq.com/keys](https://console.groq.com/keys).
2. Put it in `.env.local` as `GROQ_API_KEY`.
3. `GROQ_MODEL` chooses the model (default `openai/gpt-oss-120b`). Use any model listed as **Production** at [console.groq.com/docs/models](https://console.groq.com/docs/models). You only change it in the env file.

Without a Groq key the app still runs: the chat replies with the shop's booking link and phone number and logs a handover, instead of pretending to answer.

## 4. Deploy to Vercel

1. Push the project to GitHub (`.env.local` is git-ignored; keep it that way).
2. In Vercel: **Add New → Project**, import the repository. The framework is detected automatically.
3. Add every variable from `.env.example` under **Settings → Environment Variables**. Set `NEXT_PUBLIC_APP_URL` to your production URL, e.g. `https://zagency.vercel.app`, and give `RATE_LIMIT_SALT` a long random value.
4. Deploy.
5. Back in Supabase, set **Site URL** to the production URL and add `https://YOUR-DOMAIN/auth/callback` to Redirect URLs.

## 5. Put the chat on a shop's website

In **AI settings → Put it on your website** the owner copies one line:

```html
<script src="https://YOUR-DOMAIN/widget.js" data-shop="their-chat-link" async></script>
```

It loads the chat in an iframe in the bottom-right corner. Shops without a website can share their chat page link (`/b/their-chat-link`) in their Instagram bio or Google profile.

## 6. Tests

```bash
npm test        # 72 tests, no keys or database needed
npm run test:db # 87 database security checks on a local Postgres (never your real project)
npm run eval    # sends the 20 scenarios to the real Groq model (needs GROQ_API_KEY)
```

`npm run test:db` runs every migration on a throwaway local database and then tries to break in: a barbershop account reading another shop, making itself admin, upgrading its own subscription, faking a Whop payment or provider event, reading another shop's billing history, calling the admin functions, editing the audit log, and so on. It needs `psql` and a local Postgres; set `PGHOST`, `PGPORT` and `PGUSER` if yours isn't the default.

`tests/scenarios.test.ts` covers the 20 customer scenarios from the brief. The model is scripted, sometimes deliberately misbehaving, to prove that:

- the prompt carries exactly this shop's facts (and nothing from another shop)
- invented prices, estimates, prices attached to the wrong service, promised slots and "I've booked you in" are replaced before reaching the customer
- complaints, refunds and requests for a person always create a handover, even if the model misses them (on Starter, they always get the shop's own phone or email instead, and nothing claims a message was passed on)
- the reply never says the team was notified unless the alert webhook actually succeeded
- Groq or Supabase failures produce a friendly fallback, never a blank chat

`npm run eval` is the check on the real model's behaviour. Read its output before going live.

---

## How it's built

```
src/
  app/
    page.tsx                     marketing page
    (auth)/                      sign-in, sign-up, server actions
    auth/callback/               email confirmation
    b/[slug]/                    public chat page for each shop
    embed/[slug]/                chat inside the website iframe
    api/chat/                    website channel: message in, reply out
    api/handover/                customer leaves name + contact
    dashboard/                   Barbershop dashboard (owners, own shop only)
    admin/                       Super Admin (platform admins only)
  components/
    chat/                        customer chat widget
    dashboard/                   dashboard forms and navigation
    ui/                          buttons, fields, panels, badges
  lib/
    ai/                          receptionist brain (shared by all channels)
      receptionist.ts            handleCustomerMessage()
      prompt.ts                  system prompt + knowledge block
      guards.ts                  blocks invented prices / slots / notifications
      escalation.ts              deterministic handover rules
      llm.ts                     Groq client (REST, no SDK)
      store.ts                   persistence interface
    channels/                    adapter interface + WhatsApp/phone plan
    knowledge/                   business knowledge types, loading, formatting
    db/                          Supabase store implementation, row types
    handover/                    Slack/Discord/Zapier/Make alerts
    supabase/                    server, admin and proxy clients
    validation/                  request and form validation
    rate-limit.ts
  proxy.ts                       session refresh + dashboard guard
supabase/migrations/             schema, RLS policies, admin role, audit log
supabase/tests/                  database security tests
public/widget.js                 embed script
tests/                           scenario and unit tests
```

**One brain, many channels.** `handleCustomerMessage()` takes `{ channel, conversationId, text }` and returns a reply plus any handover. The website route is a thin adapter around it. WhatsApp (Meta Cloud API) and phone (Twilio) adapters plug into the same function, knowledge base and tables. The plan is in `src/lib/channels/README.md`.

**How a message flows:** validate → rate limit → load this shop's knowledge → reuse the conversation only if it belongs to this shop → save the customer message → escalation rules → Groq (JSON reply) → record handover and send an alert if configured → output guards → save the reply.

## Pricing

Everything on the pricing section lives in **`src/lib/pricing.ts`**: prices, setup fees, features, the recommended package, button text and links, the comparison table and the FAQ. Change a number there and the cards, table and FAQ answers all update together.

The packages are on Whop (Zy-flow business, hidden from the Zy-flow store page):

| Package | Price | Setup | Whop | Website button |
|---|---|---|---|---|
| Starter | £99/month | £99 | Can be bought | Get started → Whop checkout |
| Growth | £149/month | £149 | Waitlist | Join the waitlist → Whop waitlist |
| Complete | £199/month | £199 | Waitlist | Book a demo → `/demo` form |

WhatsApp and phone features are marked **Coming soon**, and Growth and Complete can't be bought until they're built. When WhatsApp launches: set its features to `"available"` and Growth's `availability` to `"available"` in `pricing.ts`, and turn off "Add a waitlist" on the Whop plan. Do the same for phone and Complete.

**Book a demo** saves requests to the `demo_requests` table. You'll find them in **Super Admin → Demo requests**.

### What each package unlocks

The limits sit next to the prices in `src/lib/pricing.ts` (`PLAN_LIMITS`) and are enforced on the server: the chat API, the public chat pages, the dashboard and the database. A test checks they agree with the comparison table.

| | No package | Starter | Growth | Complete |
|---|---|---|---|---|
| Customers can use the chat page and website chat | No | Yes | Yes | Yes |
| Human handover (handover records, contact form, Slack/Discord alerts) | No | No: the assistant gives customers the shop's phone or email | Yes | Yes |
| Handover inbox (New / In progress / Resolved) | No | No | Yes | Yes |
| Reporting (handled by AI, waiting for you) | No | No | Yes | Yes |
| Conversation history in the dashboard | 30 days | 30 days | Everything | Everything |
| Fair-use allowance, conversations a month | – | 500 | 1,500 | 3,000 |
| WhatsApp, phone | Coming soon | – | Coming soon | Coming soon |

The fair-use allowance never cuts customers off. Shops that go over are flagged in Super Admin so you can apply additional usage charges. Change any number in `PLAN_LIMITS`.

### Subscriptions and access

Every shop has one row in `subscriptions`. Its status decides what the shop can do, everywhere: the chat API, the public chat page, the website widget, the dashboard and the database.

| Status | Receptionist for customers | Dashboard |
|---|---|---|
| `onboarding` (new shop) | Off. Owners can't run the AI before a trial or subscription. | Overview, business info, services, FAQs, AI settings, Package |
| `trialing` | On, with its package's features, up to `TRIAL_LIMITS.maxConversations` new conversations | Everything in the package |
| `active` | On, with its package's features | Everything in the package |
| `past_due` (a payment failed) | Off | Overview, business info, Package (billing, subscription, billing history) |
| `cancelled` | On until the end of the paid period, then `expired` | Everything until the period ends |
| `expired` | Off | Overview, business info, Package (billing, subscription, billing history) |

A paused (suspended) shop is off whatever its status. Super Admins can test any shop's receptionist.

How it's enforced:

- **The database decides.** `business_access(shop)` returns the status in force (an ended trial or cancelled period counts as expired straight away, with no scheduled job needed) and whether the AI may run. It runs with the caller's own permissions, so an owner only ever sees their own shop. The server reads it on every chat request and dashboard page; nothing in the browser decides.
- **Nobody but payment webhooks and Super Admins can change a subscription.** Owners have read access to their own row and history and no write access at all. Payment providers go through service-role-only functions called by signature-checked webhook routes. Super Admins go through `admin_*` functions that check the role inside Postgres and write the audit log.
- **History is kept.** `subscription_events` records payments and every status change (who or what made it, and why for admin changes). It's append-only and survives the shop being deleted. Owners see theirs, without admin reasons, on the Package page.
- Trial limits are in `pricing.ts` (`TRIAL_LIMITS`) next to the prices. An hourly `pg_cron` job (`expire_lapsed_subscriptions`) writes ended trials and periods into the history; access doesn't wait for it.

### Whop payments

Paying on Whop switches the subscription on automatically:

1. Whop sends a signed webhook to `/api/webhooks/whop` when a membership starts, changes, is cancelled or ends, and when a payment succeeds or fails.
2. The server checks the signature with `WHOP_WEBHOOK_SECRET`, ignores anything that isn't a Zagency product (so ZAXCEL sales are untouched), and records it with `record_whop_membership()` or `record_whop_payment()`. Repeated and out-of-order deliveries are handled.
3. The membership is matched to the shop whose owner has the same **confirmed** email. If someone pays before creating their shop, it's matched (with its payment history) when they create it.
4. Payments that can't be matched (a different email) wait in **Super Admin → Whop payments**, where you link them to a shop. Linking is logged.

Whop's membership status maps to the subscription: active → `active`, trialing → `trialing`, past due → `past_due`, cancel at period end → `cancelled`, ended → `expired`. A failed payment makes it `past_due` straight away; a paid retry makes it `active` again. Complimentary access given by a Super Admin is never overwritten by Whop.

**Set it up after deploying:**

1. Whop → your Zy-flow business → **Developer** → **Webhooks** → **Create webhook**. URL: `https://YOUR-DOMAIN/api/webhooks/whop`. Events: `membership.activated`, `membership.deactivated`, `membership.cancel_at_period_end_changed` (or `membership.updated`), `payment.succeeded` and `payment.failed`.
2. Copy the webhook's secret (starts with `ws_`) into Vercel as `WHOP_WEBHOOK_SECRET`, then redeploy. **Super Admin → Whop payments** shows whether it's set and the exact URL to paste.
3. On each Zagency product, set **Checkout redirect** to `https://YOUR-DOMAIN/sign-up`, so buyers land on sign-up after paying.
4. Keep **Confirm email** switched on in Supabase (Authentication → Sign In / Providers → Email). Payments only match confirmed emails, so nobody can claim someone else's payment by signing up with their address.

If Whop ever sends memberships without an email, add `WHOP_API_KEY` (with `member:basic:read` and `member:email:read`) and the server looks the email up.

### WhatsApp (testing)

Customers message a shop's WhatsApp number and get the same receptionist, with the same rules, as on the website. Conversations and handovers show in the dashboard marked WhatsApp.

1. In Vercel, add `WHATSAPP_ACCESS_TOKEN`, `WHATSAPP_APP_SECRET`, `WHATSAPP_VERIFY_TOKEN` (any long random string) and, while testing, `WHATSAPP_PILOT=true`. Redeploy.
2. In the Meta app: **WhatsApp → Configuration → Webhook → Edit**. Callback URL `https://YOUR-DOMAIN/api/webhooks/whatsapp`, verify token the same value as `WHATSAPP_VERIFY_TOKEN`. Then subscribe to the **messages** field.
3. In Super Admin, open the shop and paste its **Phone number ID** (Meta → API Setup) under **WhatsApp**. Linking is logged; owners can't change it.

Every webhook must be signed with the app secret. Each message is answered once, even if Meta delivers it twice. Only shops with an active subscription or trial get answers; the package must include WhatsApp unless `WHATSAPP_PILOT=true`. To launch it in the packages, set `whatsapp: true` for Growth and Complete in `PLAN_LIMITS`, change the "coming soon" items in `pricing.ts`, and remove `WHATSAPP_PILOT`.

### Languages

The receptionist replies in the language of each customer message: English, Arabic (including Gulf dialect), Urdu or Hindi, and Urdu/Hindi typed in Latin letters. The chat window has a language picker (it starts in the visitor's browser language) and switches to right-to-left for Arabic and Urdu.

Safety checks work in every language. Replies not in English come with an English translation from the model that is checked with the English rules as well as the native ones, and Arabic, Urdu and Hindi digits are read as prices. Fixed replies (fallbacks, "I can't see the diary", the contact request) are written out in all four languages in `src/lib/ai/phrases.ts`; the chat window's text is in `src/lib/i18n/chat-strings.ts`. The phone receptionist still speaks English only.

The public website (homepage, pricing, live demo, demo booking and the sign-in pages) is in English, Arabic, Urdu and Hindi, with a language menu in the header. It starts in the visitor's browser language and remembers their choice in a cookie; Arabic and Urdu read right to left. Pages wrap each sentence in `t("…")`; the translations are in `src/lib/i18n/site-text.ts`, keyed by the English. After changing website text, run `npx tsx scripts/i18n-keys.ts <files>` to list the sentences, and add any new ones (a test fails until every sentence is translated). The owner dashboard, Super Admin and the privacy page stay in English.

Each shop picks its **country** in Business details (United Kingdom or Saudi Arabia). It sets the currency prices are shown and quoted in (£ or SAR) and the local time the assistant uses (London or Riyadh). The price checks accept both, including "ريال".

### Takings (testing)

For owners who want to know what the shop takes each day. In **Takings**, the owner creates a till link and opens it on the shop's tablet or phone (add it to the home screen). Barbers pick their name, choose card or cash (card is the default), and tap the service: one tap for a fixed price, or type the amount for "from" prices and Other. The price of a fixed-price service always comes from the owner's list, not from the tablet. The barber sees his customers, takings and commission for the day, and can undo a payment for two minutes; after that only the owner can cancel it, with a reason. Cancelled payments stay on record and show in the report.

The Takings page shows the day's customers, cash and card, each barber's totals and commission, top services and every payment, and builds an end-of-day report in English, Arabic, Urdu or Hindi to send on WhatsApp (sent by the owner for now; automatic once the WhatsApp receptionist is live). Days follow the shop's own time zone.

The till has no login: the link is the key. Only its SHA-256 is stored, it can be turned off from Takings, and every till write goes through `/api/till/[token]` with the service role. Owners can read payments and cancel them through `void_payment`, but can't write or edit them. Commission is set per person under Business info and is never given to the assistant.

### Customer feedback (testing)

After each payment the till offers a **Feedback** QR code. The customer scans it on their own phone, picks 1 to 5 stars (in English, Arabic, Urdu or Hindi) and can leave a comment; the rating is tied to that visit and its barber, once. A shop-wide link (shown with its QR on the Takings page, for a counter card or NFC tag) lets customers rate any visit and pick their barber. Customers who give 4 or 5 stars are invited to leave a Google review, if the owner adds the shop's review link under Business info. Ratings appear on the Takings page and in the end-of-day report, unhappy ones first. Customers write only through `/api/feedback` (rate limited); owners can read ratings but not change or delete them.

**Voice notes.** Customers can also record up to a minute on the feedback page (their phone asks before the microphone is used; the stars and comment still work if they say no). The file is checked to be real audio, stored in the private `feedback-voice` bucket (no storage policies, so only the server can read or write it) and played on the Takings page through a one-hour signed link. If `GROQ_API_KEY` is set, Groq's Whisper adds a text version after the customer has their reply; unhappy voice notes show in the end-of-day report as text. Recordings are deleted after 90 days by the nightly cleanup (below); the text version stays.

### Phone receptionist (testing)

Callers talk to the same receptionist, with the same rules. Twilio turns speech into text, Zagency writes the reply (checked by the usual guards), and Twilio reads it back in a British voice. Each call is a conversation marked Phone; the caller's number is saved with it.

1. In Vercel, add `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN` and, while testing, `TWILIO_PILOT=true`. Redeploy.
2. In Twilio: Phone numbers → Manage → Active numbers → your number → **Voice configuration → A call comes in → Webhook**, `https://YOUR-DOMAIN/api/voice/twilio`, HTTP POST. Save.
3. In Super Admin, open the shop and add the number (e.g. `+17372508034`) under **Phone**. Logged; owners can't change it.

Every webhook must carry a valid Twilio signature for your account. Calls end after 12 exchanges, or when the caller says goodbye. Links are read out as "the online booking page". On a Twilio trial only verified numbers can call, and calls start with Twilio's trial message.

### Another payment provider (for example Stripe)

Not integrated yet. The parts that are ready: `apply_billing_event()` in the database (deduplicates deliveries, ignores older events, records payments, keeps complimentary access) and `applyBillingEvent()` in `src/lib/billing/service.ts`, both tested. Still to build: server-created checkout sessions that carry the shop's id, a webhook route that verifies the provider's signature, and an adapter that turns its events into a `BillingEvent`.

### Development access

Set `ZAGENCY_DEV_BYPASS=true` to let a Super Admin use every feature without a subscription while testing. It only works when `VERCEL_ENV` is `preview` or `development`, or, off Vercel, when `NODE_ENV` is `development` (`next dev`). It's ignored in production even if set, never changes a subscription, and shows a banner while it's on.

## Backups, cleanup and storage

**Nightly backup.** `.github/workflows/backup.yml` dumps the database every night at 02:30 Riyadh time, encrypts it with AES-256 and keeps it for 30 days as a GitHub Actions artifact. Nothing is stored unencrypted. Set it up once:

1. Supabase → your project → **Connect** → copy the **Session pooler** connection string (port 5432) and put your database password in it.
2. GitHub → this repository → **Settings → Secrets and variables → Actions → New repository secret**:
   - `SUPABASE_DB_URL`: that connection string.
   - `BACKUP_PASSPHRASE`: a long random passphrase (20+ characters). Keep a copy somewhere safe; without it the backups can't be opened.
3. **Actions → Nightly database backup → Run workflow** to test it. A green run with a `zagency-db-YYYY-MM-DD` artifact means it works.

To restore: download the artifact, then

```
gpg -d zagency-db-YYYY-MM-DD.tar.gz.gpg | tar -xz
psql "$NEW_DB_URL" -f roles.sql -f schema.sql -f data.sql
```

Voice-note audio isn't in the backup (only the database is); their text versions are.

**Nightly cleanup.** Vercel Cron calls `/api/cron/cleanup` at 04:00 Riyadh time (`vercel.json`). It deletes voice-note recordings older than 90 days and keeps their text. Set `CRON_SECRET` in Vercel (a random string of 16+ characters); without it the route refuses every call.

**Storage.** The Super Admin overview shows database and file usage against the Supabase plan, and turns red at 70%. It assumes the Free plan (500 MB database, 1 GB files); after upgrading, set `SUPABASE_PLAN=pro` in Vercel.

## ZATCA e-invoicing (Saudi)

VAT-registered Saudi shops can connect to ZATCA (Fatoora Phase 2) under **Business info → ZATCA e-invoicing**: they enter their legal name, VAT number, CR number and national address, pick the test system, simulation or live, and (for simulation and live) paste the one-time code from the Fatoora portal. Zagency then makes a signing key, gets a certificate from ZATCA, passes ZATCA's compliance check (an invoice, a credit note and a debit note) and stores the key and secret sealed with `ZATCA_SECRET_KEY`.

After that, every till payment gets a simplified tax invoice (UBL 2.1, signed, QR with ZATCA's nine fields) a moment after **Paid**, and it's reported to ZATCA straight away; anything ZATCA didn't get is retried on the next sale and by the nightly cleanup, inside the 24 hours. A cancelled payment that already had a receipt gets a credit note. Barbers tap **Receipt** on the till to show the customer a QR that opens the receipt in Arabic and English (`/r/<uuid>`). Receipts are numbered `ZG-000001`… per shop and kept in `zatca_documents` (never deleted).

`.github/workflows/zatca-sandbox.yml` runs the whole flow against ZATCA's public developer sandbox (Actions → ZATCA sandbox check → Run workflow). Before a real shop goes live, an accountant should check a receipt from the simulation portal. ZATCA also expects e-invoices to be archived in Saudi Arabia; the database is currently in London, so moving receipts to a Saudi-hosted store is still to do.

## Super Admin

What admins can do:

- See every barbershop: owner email, status (live, not live, assistant off, paused), subscription, this month's usage against the allowance, setup gaps, chats in the last 30 days, the share handled by AI, open handovers and last activity.
- **Subscriptions:** every shop's status, package, how it's billed and its dates. On a shop's page: start or change a trial, activate (for example when paid by invoice), give complimentary access, end access, and read its full subscription and billing history. Each needs a reason and is logged.
- Match Whop payments to shops under **Whop payments**.
- Pause a shop (a reason is required) and reactivate it. A paused shop's chat page and website chat go offline at once, and the owner sees a notice in their dashboard.
- Open a shop for support, only with a written reason. Access lasts 30 minutes and covers that one shop: its customer conversations, and a read-only view of its whole dashboard (**Open their dashboard**). The database only shows the shop while access is open, and never allows changes from it.
- Read the audit log.

How it's protected:

- **Separate role.** Admins are listed in `platform_admins`, which only the database owner can write to.
- **Checked twice.** Every admin page and action calls `requireAdmin()` on the server, and a barbershop account gets a plain 404, so the panel's existence isn't revealed. Every admin query then goes through an `admin_*` database function that checks the role again inside Postgres. Changing a URL or calling the API directly gets nothing.
- **Audit log.** Pausing, reactivating, every subscription change, linking a payment, opening support access and reading a conversation are written to `admin_audit_log` in the same transaction as the action. The log is append-only: updates, deletes and truncates are refused, even by the database owner.
- **Conversations locked by default.** Admins see counts, never content, until they open support access. Shop owners see every time that happened, and the reason, under **AI settings → Support access**.

Recommended before launch: turn on two-factor authentication for admin accounts in Supabase (Authentication → Multi-Factor).

## Security

- Groq and service-role keys are read only on the server. `lib/supabase/admin.ts` imports `server-only`, so the build fails if it's ever pulled into browser code.
- Row Level Security on every table: an owner can only read or change rows for their own business. Anonymous users have no table access at all. The customer chat runs on the server and scopes every query to one business.
- Messages belong to a conversation of the same business, enforced by a composite foreign key.
- Rate limits per visitor and shop, in memory and in Postgres, so they hold across Vercel instances. Visitor IPs are hashed with `RATE_LIMIT_SALT`, never stored.
- Request size, message length (1,000 characters), history (12 messages) and per-conversation (200 messages) limits.
- Alert webhooks are allow-listed to Slack, Discord, Zapier and Make, so the server can't be pointed at internal addresses.
- The Whop webhook rejects anything without a valid signature, anything older than five minutes, and bodies over 256 KB. Only the service role can record a membership or payment; owners can't write subscriptions, payments or history, and can only see their own shop's.
- Error messages shown to customers never include internal details. Server logs never include customer message text.
- Only `/embed/*` can be framed by other sites.

## Status

**Works once keys are added:** sign up, sign in, sign out, protected dashboard, shop setup, editing business info, opening times, policies, human contact and team, services and prices, FAQs, AI settings (on/off, welcome message, tone, instructions), conversations, handovers with New / In progress / Resolved, overview figures from real data, public chat page, website embed, handover alerts via webhook, rate limiting, fallbacks, package limits, subscriptions (trials, active, past due, cancelled, expired) with billing history on the Package page, Super Admin subscription management and read-only support view, and Whop payments switching subscriptions on and off.

**Website:** the homepage has a live demo (the real receptionist answering for The Groom Room, a labelled fictional shop; `/api/demo-chat`, nothing saved, rate limited per visitor and per day), "Available now" and "Coming soon" labels, WhatsApp and phone waitlists that save to **Super Admin → Demos and waitlists**, a privacy page at `/privacy`, and a testimonials section that stays hidden until you add real quotes to `src/lib/testimonials.ts`.

**Needs credentials:** Supabase (everything that stores data) and Groq (AI replies). Without them the app says so plainly rather than faking it.

**Super Admin:** works once the second migration is run and you've added yourself as an admin. Until real customers sign up, its pages show empty states.

**Not built yet:**
- WhatsApp and phone channels (architecture and plan are in place).
- Direct booking integrations (Fresha, Booksy). Version 1 shares the owner's booking link and never claims a booking.
- Staff replying to customers from the dashboard (the `staff` sender type exists in the schema).
- Email/SMS alerts to owners. Use the webhook to route alerts to Slack, Discord, or anything Zapier/Make supports.
- One business per account in version 1 (the database enforces it with a unique index).
- Leaked password protection. Supabase only offers it on the Pro plan.
- Sending usage charges automatically. Shops over their allowance are flagged; charging them is up to you.
- Forcing two-factor sign-in for admins in the app itself.
- Account deletion from the dashboard. Deletion requests are handled by email for now, as the privacy page says.
