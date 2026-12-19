/**
 * PRICING CONFIGURATION
 * ---------------------
 * Every price, setup fee, feature, button and FAQ on the pricing section lives in this one file.
 * Edit the values below and the homepage, comparison table and FAQ update together.
 *
 * Availability rules (keep the website honest):
 *  - A feature that isn't built and tested yet must have status "coming_soon".
 *  - A package whose headline feature isn't built yet must have availability "waitlist":
 *    its button then sends people to the Whop waitlist instead of a checkout.
 *  - When WhatsApp or phone launches: change those features to "available", set the package's
 *    availability to "available", and turn the waitlist off on the Whop product.
 */

export type PlanId = "starter" | "growth" | "complete";
export type FeatureStatus = "available" | "coming_soon";

export interface PlanFeature {
  label: string;
  status: FeatureStatus;
}

export interface Plan {
  id: PlanId;
  name: string;
  /** Monthly price in pounds. */
  monthlyPrice: number;
  /** One-time setup fee in pounds. Set to null to hide it. */
  setupFee: number | null;
  description: string;
  /** Shown as the first line of the list, e.g. "Everything in Starter". */
  includesPrevious?: string;
  features: PlanFeature[];
  /** Highlighted as the recommended package. Only one should be true. */
  recommended?: boolean;
  /**
   * "available": can be bought now.
   * "waitlist": shown with its price, but not for sale until its channel is ready.
   */
  availability: "available" | "waitlist";
  /** Shown under the button while on the waitlist. */
  waitlistNote?: string;
  cta: {
    /** Button text when the package is available. */
    label: string;
    /** Where the button goes. External links (Whop) open in a new tab. */
    href: string;
  };
}

export const CURRENCY_SYMBOL = "£";

/** Whop product pages (Zy-flow business). Change here if the Whop links change. */
export const WHOP_LINKS: Record<PlanId, string> = {
  starter: "https://whop.com/zy-flow/zagency-starter/",
  growth: "https://whop.com/zy-flow/zagency-growth/",
  complete: "https://whop.com/zy-flow/zagency-complete/",
};

export const PLANS: Plan[] = [
  {
    id: "starter",
    name: "Starter",
    monthlyPrice: 99,
    setupFee: 99,
    description: "For barbershops wanting to automate website enquiries.",
    features: [
      { label: "AI website receptionist", status: "available" },
      { label: "24/7 customer enquiry handling", status: "available" },
      { label: "Answers questions about services and prices", status: "available" },
      { label: "Shares your booking link", status: "available" },
      { label: "Business-specific AI knowledge base", status: "available" },
      { label: "Basic conversation history", status: "available" },
    ],
    availability: "available",
    cta: { label: "Get started", href: WHOP_LINKS.starter },
  },
  {
    id: "growth",
    name: "Growth",
    monthlyPrice: 149,
    setupFee: 149,
    description: "For barbershops wanting to manage enquiries across multiple channels.",
    includesPrevious: "Everything in Starter",
    features: [
      { label: "AI WhatsApp receptionist", status: "coming_soon" },
      { label: "Automated replies to WhatsApp messages", status: "coming_soon" },
      { label: "Customer enquiry management", status: "available" },
      { label: "Human handover", status: "available" },
      { label: "Conversation history and reporting", status: "available" },
    ],
    recommended: true,
    availability: "waitlist",
    waitlistNote: "Opens when the WhatsApp receptionist launches.",
    cta: { label: "Get started", href: WHOP_LINKS.growth },
  },
  {
    id: "complete",
    name: "Complete",
    monthlyPrice: 199,
    setupFee: 199,
    description: "For barbershops wanting a receptionist across all communication channels.",
    includesPrevious: "Everything in Growth",
    features: [
      { label: "AI phone receptionist", status: "coming_soon" },
      { label: "Incoming call handling", status: "coming_soon" },
      { label: "Answers frequently asked questions by phone", status: "coming_soon" },
      { label: "Handles booking enquiries by phone", status: "coming_soon" },
      { label: "Human call handover", status: "coming_soon" },
      { label: "One receptionist across website, WhatsApp and phone", status: "coming_soon" },
    ],
    availability: "waitlist",
    waitlistNote: "Opens when the phone receptionist launches.",
    cta: { label: "Book a demo", href: "/demo?package=complete" },
  },
];

/* ---------- what each package unlocks in the app ---------- */

/**
 * Enforced on the server: the chat API, the public chat pages, the dashboard and the database.
 * Keep these in line with the features and comparison table above (a test checks they agree).
 */
export interface PlanLimits {
  /** The receptionist answers the public on the chat page and the website widget. */
  websiteChat: boolean;
  /** The assistant can pass a customer to the team: handover records, the contact form and Slack/Discord alerts. */
  humanHandover: boolean;
  /** The Handovers inbox with New / In progress / Resolved. */
  enquiryManagement: boolean;
  /** Reporting on the overview page: how many chats the AI handled alone and how many needed a person. */
  reporting: boolean;
  /** How many days of conversation history the dashboard shows. null = all of it. */
  historyDays: number | null;
  /**
   * Fair-use allowance of new conversations per calendar month (UK time). Customers are never cut off;
   * going over is flagged to you in Super Admin so you can apply additional usage charges.
   */
  monthlyConversations: number;
  /** Not built yet. Turn on when the channel launches. */
  whatsapp: boolean;
  phone: boolean;
}

export const PLAN_LIMITS: Record<PlanId, PlanLimits> = {
  starter: {
    websiteChat: true,
    humanHandover: false,
    enquiryManagement: false,
    reporting: false,
    historyDays: 30,
    monthlyConversations: 500,
    whatsapp: false,
    phone: false,
  },
  growth: {
    websiteChat: true,
    humanHandover: true,
    enquiryManagement: true,
    reporting: true,
    historyDays: null,
    monthlyConversations: 1500,
    whatsapp: false,
    phone: false,
  },
  complete: {
    websiteChat: true,
    humanHandover: true,
    enquiryManagement: true,
    reporting: true,
    historyDays: null,
    monthlyConversations: 3000,
    whatsapp: false,
    phone: false,
  },
};

/** A shop without an active package: owners can set up and preview, but the public can't chat yet. */
export const NO_PLAN_LIMITS: PlanLimits = {
  websiteChat: false,
  humanHandover: false,
  enquiryManagement: false,
  reporting: false,
  historyDays: 30,
  monthlyConversations: 0,
  whatsapp: false,
  phone: false,
};

/**
 * Whop product id → package. Payments for any other product (for example ZAXCEL) are ignored.
 * Find the ids in Whop → Products → the product's URL (prod_…).
 */
/**
 * Trials, whether a Super Admin starts one or a payment provider does. A trial includes everything in its
 * package, up to this many new customer conversations. The database refuses trials longer than 90 days.
 */
export const TRIAL_LIMITS = {
  /** Length Super Admin suggests for a new trial. */
  defaultDays: 14,
  /** Longest trial Super Admin can set. */
  maxDays: 90,
  /** New customer conversations allowed during a trial (or the package's monthly allowance, if lower). */
  maxConversations: 100,
} as const;

export const WHOP_PRODUCT_IDS: Record<PlanId, string> = {
  starter: "prod_gobCkz2wRURoC",
  growth: "prod_ouWkNuHB9sMOb",
  complete: "prod_sKbJ0VmfI5Vhs",
};

export function planForWhopProduct(productId: string | null | undefined): PlanId | null {
  if (!productId) return null;
  const hit = (Object.keys(WHOP_PRODUCT_IDS) as PlanId[]).find((id) => WHOP_PRODUCT_IDS[id] === productId);
  return hit ?? null;
}

export function limitsFor(plan: PlanId | null): PlanLimits {
  return plan ? PLAN_LIMITS[plan] : NO_PLAN_LIMITS;
}

export function planName(plan: PlanId | null): string {
  return plan ? (PLANS.find((p) => p.id === plan)?.name ?? plan) : "No package";
}

export const SETUP_FEE_EXPLAINER =
  "The one-time setup fee covers configuring the receptionist for your barbershop: we add your services, prices, opening times, policies, FAQs and booking link, set how it talks, and test it before it goes live.";

/** Shown under the packages. Keep this wording unless your terms change. */
export const PRICING_NOTE =
  "Pricing may vary depending on usage, integrations and additional requirements. Additional usage charges may apply where applicable.";

/* ---------- comparison table ---------- */

/** true = included, false = not included, "coming_soon", or a short text value. */
export type ComparisonValue = boolean | "coming_soon" | string;

export interface ComparisonRow {
  label: string;
  values: Record<PlanId, ComparisonValue>;
}

export interface ComparisonGroup {
  title: string;
  rows: ComparisonRow[];
}

const all = (v: ComparisonValue): Record<PlanId, ComparisonValue> => ({ starter: v, growth: v, complete: v });

export const COMPARISON: ComparisonGroup[] = [
  {
    title: "Website",
    rows: [
      { label: "AI website receptionist", values: all(true) },
      { label: "24/7 enquiry handling", values: all(true) },
      { label: "Answers questions about services and prices", values: all(true) },
      { label: "Shares your booking link", values: all(true) },
      { label: "Business-specific knowledge base", values: all(true) },
    ],
  },
  {
    title: "Managing enquiries",
    rows: [
      { label: "Conversation history", values: { starter: "Basic", growth: "With reporting", complete: "With reporting" } },
      { label: "Customer enquiry management", values: { starter: false, growth: true, complete: true } },
      { label: "Human handover", values: { starter: false, growth: true, complete: true } },
    ],
  },
  {
    title: "WhatsApp",
    rows: [
      { label: "AI WhatsApp receptionist", values: { starter: false, growth: "coming_soon", complete: "coming_soon" } },
      { label: "Automated replies to WhatsApp messages", values: { starter: false, growth: "coming_soon", complete: "coming_soon" } },
    ],
  },
  {
    title: "Phone",
    rows: [
      { label: "AI phone receptionist", values: { starter: false, growth: false, complete: "coming_soon" } },
      { label: "Incoming call handling", values: { starter: false, growth: false, complete: "coming_soon" } },
      { label: "Human call handover", values: { starter: false, growth: false, complete: "coming_soon" } },
    ],
  },
];

/* ---------- FAQ ---------- */

export interface FaqItem {
  question: string;
  answer: string;
}

const fee = (id: PlanId) => {
  const p = PLANS.find((x) => x.id === id);
  return p?.setupFee ? `${CURRENCY_SYMBOL}${p.setupFee}` : "no fee";
};

/**
 * The questions barbershop owners actually ask before buying. Every answer describes the product as it
 * works today; update them when a feature ships.
 */
/** Questions about the packages themselves; not shown on the website while packages aren't sold there. */
const PACKAGE_QUESTIONS = new Set(["Is there a setup fee?", "Can I cancel my subscription?", "Are messages unlimited?"]);

const ALL_FAQ: FaqItem[] = [
  {
    question: "What exactly does the AI receptionist do?",
    answer:
      "It answers your customers on your website, day and night: prices, services, opening times, where you are and how to book. It only uses the information you've given it. When someone wants to book, it sends them to your booking page. It can't see your diary, take payments or make bookings.",
  },
  {
    question: "Does it replace my existing receptionist?",
    answer:
      "No. It covers the moments nobody can get to the phone or the messages: while you're mid-cut, after hours and on busy Saturdays. Anything it can't help with, it points back to you.",
  },
  {
    question: "Can it work with Fresha or Booksy?",
    answer:
      "Yes, as a link. It shares your Fresha, Booksy, Square or other booking page whenever a customer wants to book. It doesn't connect to those systems, so it can't see free slots or create bookings, and it never tells a customer that a time is available.",
  },
  {
    question: "Does it make appointments automatically?",
    answer:
      "No. It never books, cancels or moves appointments. Customers book themselves on your booking page, so your diary stays exactly as you run it now.",
  },
  {
    question: "What happens when the AI doesn't know an answer?",
    answer:
      "It says it doesn't have that information instead of guessing, and gives the customer your phone number or email. It can also pass the question to you in your dashboard, with the customer's name and number.",
  },
  {
    question: "Can customers speak to a human?",
    answer:
      "Yes. When a customer asks for a person, complains or raises a refund, the receptionist steps aside, gives them your phone number or email, and logs the request in your dashboard with their contact details. It doesn't transfer live calls.",
  },
  {
    question: "Is WhatsApp available yet?",
    answer:
      "Not yet. The WhatsApp receptionist is in development. Join the WhatsApp waitlist on this page and we'll tell you when it launches.",
  },
  {
    question: "Is the phone receptionist available yet?",
    answer:
      "Not yet. Join the phone waitlist on this page and we'll tell you when it launches.",
  },
  {
    question: "Is there a setup fee?",
    answer: `Yes, a one-time fee: ${fee("starter")} for Starter, ${fee("growth")} for Growth and ${fee("complete")} for Complete. It covers configuring the receptionist for your barbershop: adding your services, prices, opening times, policies, FAQs and booking link, setting how it talks, and testing it before it goes live.`,
  },
  {
    question: "Can I cancel my subscription?",
    answer:
      "Yes, at any time from your Whop account. Your package stays active until the end of the month you've already paid for. To move to a different package instead, get in touch.",
  },
  {
    question: "Are messages unlimited?",
    answer:
      "No. Each package is priced for a typical independent barbershop, and additional usage charges may apply where usage is unusually high. Your dashboard shows how many conversations you've had this month.",
  },
  {
    question: "How does Zagency protect customer information?",
    answer:
      "Each shop's information and conversations are kept separate from every other shop's, and the database itself enforces that separation, not just the website. Our support team can only open a shop's conversations for 30 minutes at a time, with a recorded reason the owner can see in their settings. Our privacy page lists exactly what's stored and who processes it.",
  },
];

/** The owner questions shown on the website. */
export const PRICING_FAQ: FaqItem[] = ALL_FAQ.filter((q) => !PACKAGE_QUESTIONS.has(q.question));

export function formatPrice(amount: number): string {
  return `${CURRENCY_SYMBOL}${Number.isInteger(amount) ? amount : amount.toFixed(2)}`;
}

export function isExternal(href: string): boolean {
  return /^https?:\/\//.test(href);
}
