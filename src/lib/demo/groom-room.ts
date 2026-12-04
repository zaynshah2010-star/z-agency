import type { BusinessKnowledge } from "../knowledge/types";

/**
 * The fictional shop behind the homepage demo. Nothing here is a real business:
 * the phone number is from Ofcom's range reserved for drama, the email uses the reserved
 * .example domain, and the booking link opens a page on this site that explains it's a demo.
 */
export const DEMO_SHOP_NAME = "The Groom Room";

export const DEMO_SUGGESTIONS = [
  "How much is a skin fade?",
  "What are your opening hours?",
  "What services do you offer?",
  "Where are you?",
  "Can I book an appointment?",
  "Do you do hair colouring?",
] as const;

export const DEMO_WELCOME =
  "Hi, I'm The Groom Room's virtual receptionist. Ask me about prices, opening times, services or booking.";

export function groomRoomKnowledge(appUrl: string): BusinessKnowledge {
  const open = { closed: false, open: "09:00", close: "19:00" };
  return {
    id: "00000000-0000-4000-8000-0000000d3e00",
    slug: "the-groom-room-demo",
    name: DEMO_SHOP_NAME,
    address: "London, United Kingdom. This is a fictional demo shop, so it has no street address.",
    phone: "020 7946 0123",
    email: "hello@thegroomroom.example",
    bookingUrl: `${appUrl.replace(/\/+$/, "")}/demo-booking`,
    openingHours: { mon: open, tue: open, wed: open, thu: open, fri: open, sat: open, sun: { closed: true, open: "", close: "" } },
    policies: null,
    humanContact: { name: null, phone: "020 7946 0123", email: "hello@thegroomroom.example" },
    services: [
      { name: "Standard haircut", description: null, price: 20, priceFrom: false, durationMinutes: null },
      { name: "Skin fade", description: null, price: 25, priceFrom: false, durationMinutes: null },
      { name: "Beard trim", description: null, price: 12, priceFrom: false, durationMinutes: null },
      { name: "Haircut and beard", description: null, price: 32, priceFrom: false, durationMinutes: null },
    ],
    staff: [],
    faqs: [],
    ai: {
      enabled: true,
      welcomeMessage: DEMO_WELCOME,
      tone: "friendly",
      customInstructions:
        "This chat is a demonstration on the Zagency website using a fictional barbershop. If someone asks whether the shop is real, say it's a demo shop.",
    },
  };
}
