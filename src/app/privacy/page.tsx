import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { Wordmark } from "@/components/brand";
import { BRAND } from "@/lib/brand";

export const metadata: Metadata = {
  title: "Privacy and data",
  description: `What ${BRAND.name} stores, why, who helps us run the service, and how each barbershop's data is kept separate.`,
  alternates: { canonical: "/privacy" },
};

const UPDATED = "4 December 2026";

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="border-t border-line py-8">
      <h2 className="text-[19px] font-semibold text-chalk">{title}</h2>
      <div className="mt-3 space-y-3 text-[15.5px] leading-relaxed text-soft [&_li]:pl-1 [&_strong]:font-medium [&_strong]:text-chalk [&_ul]:list-disc [&_ul]:space-y-2 [&_ul]:pl-5">
        {children}
      </div>
    </section>
  );
}

export default function PrivacyPage() {
  const contact = BRAND.supportEmail;
  return (
    <div className="mx-auto max-w-3xl px-5 py-8 sm:px-8">
      <header>
        <Link href="/" className="inline-block rounded-md" aria-label={`${BRAND.name} home`}>
          <Wordmark />
        </Link>
      </header>

      <main className="py-12">
        <h1 className="type-display text-[36px] text-chalk sm:text-[44px]">Privacy and data</h1>
        <p className="mt-4 text-[16px] leading-relaxed text-soft">
          What {BRAND.name} stores, why we store it, and who helps us run the service. Last updated {UPDATED}.
        </p>

        <Section title="Who is responsible">
          <p>
            For shop owners' accounts, {BRAND.name} is responsible for your data. For the conversations customers have with a shop's receptionist,
            the barbershop decides what happens with them, and {BRAND.name} stores and processes them on the shop's behalf.
          </p>
          {contact ? (
            <p>
              Questions or requests: <a href={`mailto:${contact}`} className="text-brass underline-offset-4 hover:underline">{contact}</a>.
            </p>
          ) : null}
        </Section>

        <Section title="What we store and why">
          <ul>
            <li>
              <strong>Shop owner accounts.</strong> Your email address and password, so you can sign in. Passwords are stored by our sign-in
              provider as a one-way hash, never as plain text.
            </li>
            <li>
              <strong>Your shop's information.</strong> What you enter in the dashboard: shop name, address, phone, email, opening hours,
              services and prices, team names, FAQs, policies, booking link and receptionist settings. The receptionist uses this to answer
              your customers.
            </li>
            <li>
              <strong>Customer conversations.</strong> The messages customers send to your receptionist and its replies, saved so you can read
              them in your dashboard. If a customer gives their name, phone number or email in the chat, that is saved with the conversation.
            </li>
            <li>
              <strong>Handover requests.</strong> When a customer needs a person: the reason, their message and any contact
              details they give, so you can follow up.
            </li>
            <li>
              <strong>Customer feedback.</strong> Star ratings, comments and optional voice notes that customers leave after a visit, with the
              barber's name, so the shop owner can read and listen to them. Voice notes are stored privately; only that shop's owner can play
              them, and the customer's phone asks before the microphone is used. The recording is deleted after 90 days; its text version stays
              with the feedback.
            </li>
            <li>
              <strong>Billing.</strong> If a shop pays through Whop, we receive its email address, the membership status and the renewal
              date, so we can switch the receptionist on. We never receive card details.
            </li>
            <li>
              <strong>ZATCA receipts (Saudi shops).</strong> For shops connected to ZATCA e-invoicing: each sale's receipt (the shop's VAT
              details, the service, the amount and VAT), which is sent to ZATCA as Saudi law requires and kept for six years.
            </li>
            <li>
              <strong>Demo requests and waitlists.</strong> Your name, shop name, email and, if you give them, phone number and message, so we
              can arrange a demo or tell you when a feature launches.
            </li>
            <li>
              <strong>Spam protection.</strong> To limit how fast messages can be sent, we keep short-lived counters linked to a one-way hash of
              the visitor's IP address. We don't store raw IP addresses ourselves.
            </li>
            <li>
              <strong>Staff actions.</strong> When {BRAND.name} staff pause a shop, change its access or open a shop's conversations, it's
              recorded in an audit log that can't be edited.
            </li>
          </ul>
          <p>
            The live demo on our homepage uses a fictional shop. Demo messages are sent to our AI provider to produce a reply and are not
            saved by {BRAND.name}.
          </p>
        </Section>

        <Section title="How each shop's data is kept separate">
          <p>
            Every record belongs to one shop. The database's own access rules only let a signed-in owner read and change their own shop's
            data, and our server checks this again, so one shop can never see another's information.
          </p>
          <p>
            {BRAND.name} staff can see the account details needed to run the service. They can only read a shop's conversations by opening
            access for 30 minutes with a reason, and each time they do, it's recorded and shown to the owner in their settings.
          </p>
        </Section>

        <Section title="Who helps us run the service">
          <ul>
            <li>
              <strong>Supabase</strong> runs our database and sign-in. Our database is hosted in Supabase's London region.
            </li>
            <li>
              <strong>Vercel</strong> hosts the website and the servers that run it, and keeps standard server logs.
            </li>
            <li>
              <strong>Groq</strong> generates the receptionist's replies. For each reply we send the customer's message, the recent messages in
              that conversation and the shop's information. If a customer leaves a voice note, it's also sent to Groq to make a text version for
              the owner. Groq is based in the United States, so this data leaves the UK.
            </li>
            <li>
              <strong>Whop</strong> takes payments for shops that pay online.
            </li>
            <li>
              <strong>ZATCA</strong> (Saudi Arabia's Zakat, Tax and Customs Authority) receives the receipts of shops connected to e-invoicing.
            </li>
            <li>
              <strong>Slack, Discord, Zapier or Make</strong>, only if a shop owner turns on handover alerts. The alert includes the customer's
              message and any contact details they gave.
            </li>
          </ul>
        </Section>

        <Section title="Cookies and browser storage">
          <p>
            We use cookies only to keep shop owners signed in to their dashboard. A shop's chat page remembers the current conversation in your
            browser tab until you close it. We don't use advertising or tracking cookies.
          </p>
        </Section>

        <Section title="How long we keep data">
          <p>
            We keep a shop's information and conversations while its account is open. ZATCA receipts are kept for six years, as the law requires. To have your shop's data, or a customer's conversation, deleted, contact us
            {contact ? (
              <>
                {" "}at <a href={`mailto:${contact}`} className="text-brass underline-offset-4 hover:underline">{contact}</a>
              </>
            ) : null}
            .
          </p>
        </Section>

        <Section title="Security">
          <p>
            Connections to {BRAND.name} use HTTPS, access to data is limited to what each person needs, and sensitive staff actions are
            recorded. No online service can promise perfect security, but we design every part of {BRAND.name} to keep each shop's data private.
          </p>
        </Section>

        <Section title="Your rights">
          <p>
            Under UK data protection law you can ask for a copy of your data, ask us to correct or delete it, or object to how it's used. If you
            chatted with a barbershop's receptionist, you can contact the shop directly, and we'll help them respond. If you're unhappy with how
            we've handled your data, you can complain to the Information Commissioner's Office at{" "}
            <a href="https://ico.org.uk" target="_blank" rel="noopener noreferrer" className="text-brass underline-offset-4 hover:underline">
              ico.org.uk
            </a>
            .
          </p>
        </Section>
      </main>

      <footer className="border-t border-line py-8 text-sm text-mute">
        <Link href="/" className="hover:text-chalk">
          Back to {BRAND.name}
        </Link>
      </footer>
    </div>
  );
}
