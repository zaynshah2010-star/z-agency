import type { BusinessKnowledge } from "../src/lib/knowledge/types";

// Phone numbers are from Ofcom's ranges reserved for drama/fiction, so they can never ring anyone.

export const SHOP: BusinessKnowledge = {
  id: "11111111-1111-4111-8111-111111111111",
  slug: "fade-and-co",
  name: "Fade & Co Barbers",
  address: "12 Briggate, Leeds LS1 6HD",
  phone: "0113 496 0123",
  email: "hello@fadeandco.example",
  bookingUrl: "https://booking.example.com/fade-and-co",
  openingHours: {
    mon: { closed: true, open: "", close: "" },
    tue: { closed: false, open: "09:00", close: "18:00" },
    wed: { closed: false, open: "09:00", close: "18:00" },
    thu: { closed: false, open: "09:00", close: "20:00" },
    fri: { closed: false, open: "09:00", close: "20:00" },
    sat: { closed: false, open: "08:00", close: "17:00" },
    sun: { closed: true, open: "", close: "" },
  },
  policies: "Please arrive 5 minutes early. Cancellations need 24 hours' notice. Card and cash accepted.",
  humanContact: { name: "Sam", phone: "07700 900123", email: null },
  services: [
    { name: "Skin fade", description: "Clipper fade finished with a foil shaver", price: 25, priceFrom: false, durationMinutes: 45 },
    { name: "Classic cut", description: null, price: 20, priceFrom: false, durationMinutes: 30 },
    { name: "Beard trim", description: "Shape-up with hot towel", price: 12, priceFrom: false, durationMinutes: 20 },
    { name: "Kids cut (under 12)", description: null, price: 15, priceFrom: false, durationMinutes: 30 },
    { name: "Hot towel shave", description: null, price: 22, priceFrom: true, durationMinutes: 40 },
  ],
  staff: [
    { name: "Sam", role: "Owner and senior barber" },
    { name: "Jay", role: "Barber" },
  ],
  faqs: [{ question: "Do you take walk-ins?", answer: "Yes, when a chair is free, but booking is recommended on Saturdays." }],
  ai: { enabled: true, welcomeMessage: "Hi! Ask me anything about Fade & Co.", tone: "friendly", customInstructions: null },
};

export const OTHER_SHOP: BusinessKnowledge = {
  ...SHOP,
  id: "22222222-2222-4222-8222-222222222222",
  slug: "north-cuts",
  name: "North Cuts",
  address: "3 Oldham Street, Manchester M1 1JQ",
  phone: "0161 496 0456",
  bookingUrl: "https://booking.example.com/north-cuts",
  services: [{ name: "Skin fade", description: null, price: 31, priceFrom: false, durationMinutes: 40 }],
  staff: [{ name: "Priya", role: "Owner" }],
  policies: "No-shows are charged a £9 fee.",
  humanContact: { name: "Priya", phone: "07700 900456", email: null },
};
