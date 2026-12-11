import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { detectEscalation, extractContact, looksUnclear } from "../src/lib/ai/escalation";
import { buildFallbackReply, directContactLine } from "../src/lib/ai/fallback";
import { applyGuards, claimsAvailability, claimsBooking, findUnverifiedPrices } from "../src/lib/ai/guards";
import { parseModelOutput } from "../src/lib/ai/parse";
import { PHRASES } from "../src/lib/ai/phrases";
import { buildSystemPrompt } from "../src/lib/ai/prompt";
import { handleCustomerMessage } from "../src/lib/ai/receptionist";
import { CHAT_STRINGS } from "../src/lib/i18n/chat-strings";
import { detectLanguage, LANGS, normaliseDigits } from "../src/lib/i18n/languages";
import { SHOP } from "./fixtures";
import { MemoryStore, ScriptedLlm } from "./helpers";

const NO_HANDOVER = { ...SHOP, humanContact: { name: null, phone: null, email: null } } as typeof SHOP;

describe("Detecting the customer's language", () => {
  it("tells English, Arabic, Urdu and Hindi apart", () => {
    assert.equal(detectLanguage("How much is a skin fade?"), "en");
    assert.equal(detectLanguage("كم سعر السكن فيد؟"), "ar");
    assert.equal(detectLanguage("وش أوقات الدوام اليوم"), "ar");
    assert.equal(detectLanguage("سکن فیڈ کتنے کا ہے؟"), "ur");
    assert.equal(detectLanguage("آپ کب بند کرتے ہیں؟"), "ur");
    assert.equal(detectLanguage("स्किन फेड कितने का है?"), "hi");
    assert.equal(detectLanguage("سعر Skin fade في Fade & Co Barbers هو £25."), "ar");
  });
  it("keeps the chosen language for messages with no letters", () => {
    assert.equal(detectLanguage("25", "ar"), "ar");
    assert.equal(detectLanguage("👍", "hi"), "hi");
  });
  it("reads Arabic, Urdu and Hindi digits", () => {
    assert.equal(normaliseDigits("٢٥ و ۲۵ और २५"), "25 و 25 और 25");
  });
});

describe("The prompt", () => {
  it("asks for the customer's language and an English translation to check", () => {
    const prompt = buildSystemPrompt(SHOP, { now: new Date("2026-12-11T12:00:00Z"), channel: "web", lang: "ar" });
    assert.match(prompt, /reply in the language of the customer's latest message/);
    assert.match(prompt, /latest message is in العربية/);
    assert.match(prompt, /"reply_en"/);
  });
  it("reads the English translation from the model's answer", () => {
    const out = parseModelOutput('{"reply":"سعر السكن فيد £25.","reply_en":"A skin fade is £25.","handover":false,"handover_reason":null,"understood":true}');
    assert.equal(out.replyEn, "A skin fade is £25.");
  });
});

describe("Guards in Arabic, Urdu and Hindi", () => {
  it("lets real prices through and stops made-up ones, whatever the digits", () => {
    assert.deepEqual(findUnverifiedPrices("سعر السكن فيد £25.", SHOP, "ar"), []);
    assert.deepEqual(findUnverifiedPrices("سعر الحلاقة £٣٠.", SHOP, "ar"), ["30.00"]);
    assert.deepEqual(findUnverifiedPrices("قص الشعر 30 ريال.", SHOP, "ar"), ["30.00"]);
    assert.deepEqual(findUnverifiedPrices("سکن فیڈ £25 کا ہے۔", SHOP, "ur"), []);
    assert.deepEqual(findUnverifiedPrices("बियर्ड ट्रिम लगभग £12 है।", SHOP, "hi"), ["12.00"]);
  });
  it("catches a booking claim", () => {
    assert.equal(claimsBooking("تم حجز موعدك الساعة 5.", "ar"), true);
    assert.equal(claimsBooking("موعدك مؤكد بكرة.", "ar"), true);
    assert.equal(claimsBooking("لا أستطيع الحجز، لكن يمكنك الحجز من الرابط.", "ar"), false);
    assert.equal(claimsBooking("آپ کی بکنگ کنفرم ہو گئی ہے۔", "ur"), true);
    assert.equal(claimsBooking("आपकी बुकिंग कन्फर्म हो गई है।", "hi"), true);
  });
  it("catches a promised free slot, but not a pointer to the booking link", () => {
    assert.equal(claimsAvailability("نعم، عندنا موعد متاح اليوم الساعة 4.", "ar"), true);
    assert.equal(claimsAvailability("تقدر تشوف المواعيد المتاحة من الرابط.", "ar"), false);
    assert.equal(claimsAvailability("جی ہاں، آج شام 5 بجے وقت دستیاب ہے۔", "ur"), true);
    assert.equal(claimsAvailability("हाँ, आज शाम 5 बजे समय उपलब्ध है।", "hi"), true);
  });
  it("replaces an unsafe Arabic reply with the safe Arabic one", () => {
    const out = applyGuards("تم حجز موعدك اليوم الساعة 5.", SHOP, { notified: false, logged: false, lang: "ar" });
    assert.deepEqual(out.violations, ["booking_claim"]);
    assert.match(out.reply, /لا أستطيع رؤية جدول المواعيد/);
    assert.match(out.reply, /https:\/\/booking\.example\.com\/fade-and-co/);
  });
  it("uses the English translation to catch claims the native rules miss", () => {
    const out = applyGuards("أبشر، الحلاق جاهز لك الساعة 3.", SHOP, {
      notified: false,
      logged: false,
      lang: "ar",
      gloss: "Sure, I have booked you in for 3pm.",
    });
    assert.deepEqual(out.violations, ["booking_claim"]);
    assert.match(out.reply, /لا أستطيع/);
  });
  it("drops a false 'the team has been told' in Urdu and Hindi", () => {
    const ur = applyGuards("سکن فیڈ £25 کا ہے۔ میں نے ٹیم کو بتا دیا ہے۔", NO_HANDOVER, { notified: false, logged: false, lang: "ur" });
    assert.deepEqual(ur.violations, ["notification_claim"]);
    assert.doesNotMatch(ur.reply, /بتا دیا/);
    const hi = applyGuards("स्किन फेड £25 है। टीम आपसे जल्दी संपर्क करेगी।", SHOP, {
      notified: false,
      logged: false,
      lang: "hi",
      gloss: "A skin fade is £25. The team will contact you soon.",
    });
    assert.deepEqual(hi.violations, ["notification_claim"]);
    assert.match(hi.reply, /£25/);
    assert.doesNotMatch(hi.reply, /संपर्क करेगी/);
  });
});

describe("Escalation in other languages", () => {
  it("routes refunds, complaints, requests for a person and unusual bookings", () => {
    assert.equal(detectEscalation("أبي استرجاع فلوسي"), "refund_or_payment");
    assert.equal(detectEscalation("الحلاق خرب شعري وأنا مو راضي"), "complaint");
    assert.equal(detectEscalation("ابي اكلم المدير"), "human_requested");
    assert.equal(detectEscalation("نبي حجز لعرس 6 أشخاص"), "unusual_booking");
    assert.equal(detectEscalation("مجھے پیسے واپس چاہئیں"), "refund_or_payment");
    assert.equal(detectEscalation("मुझे शिकायत करनी है"), "complaint");
    assert.equal(detectEscalation("kisi insaan se baat karni hai"), "human_requested");
  });
  it("doesn't treat Arabic, Urdu or Hindi as keyboard mashing", () => {
    assert.equal(looksUnclear("كم سعر الحلاقة"), false);
    assert.equal(looksUnclear("قیمت کیا ہے"), false);
    assert.equal(looksUnclear("कीमत क्या है"), false);
    assert.equal(looksUnclear("sdfghjkl"), true);
  });
  it("finds Saudi, Pakistani and Indian phone numbers", () => {
    assert.equal(extractContact("رقمي 0551234567").phone, "0551234567");
    assert.equal(extractContact("رقمي ٠٥٥١٢٣٤٥٦٧").phone, "0551234567");
    assert.equal(extractContact("call me on +923001234567").phone, "+923001234567");
    assert.equal(extractContact("+91 9876543210").phone, "+91 9876543210");
  });
});

describe("Fixed replies", () => {
  it("has every phrase in every language", () => {
    for (const lang of LANGS) {
      for (const [key, value] of Object.entries(PHRASES[lang])) assert.ok(value, `${lang}.${key}`);
      for (const [key, value] of Object.entries(CHAT_STRINGS[lang])) assert.ok(value, `chat ${lang}.${key}`);
      assert.equal(CHAT_STRINGS[lang].suggested.length, 5);
    }
  });
  it("speaks the customer's language when the AI is down", () => {
    assert.match(buildFallbackReply(SHOP, "ai_unavailable", { lang: "ar" }), /^عذرًا/);
    assert.match(buildFallbackReply(SHOP, "ai_unavailable", { lang: "ur" }), /^معذرت/);
    assert.match(buildFallbackReply(SHOP, "ai_unavailable", { lang: "hi" }), /^माफ़/);
    assert.match(directContactLine(SHOP, "ar"), /07700 900123/);
  });
});

describe("A whole conversation in Arabic", () => {
  it("answers in Arabic and keeps the guards", async () => {
    const store = new MemoryStore();
    const answers = [
      JSON.stringify({ reply: "سعر السكن فيد £25، ويمكنك الحجز من هنا: https://booking.example.com/fade-and-co", reply_en: "A skin fade is £25, and you can book here: https://booking.example.com/fade-and-co", handover: false, handover_reason: null, understood: true }),
      JSON.stringify({ reply: "تم حجز موعدك الساعة 5.", reply_en: "Your appointment is booked for 5.", handover: false, handover_reason: null, understood: true }),
    ];
    let turn = 0;
    const llm = new ScriptedLlm(() => answers[turn++]!);
    const first = await handleCustomerMessage(SHOP, { channel: "web", text: "كم سعر السكن فيد؟" }, { llm, store });
    assert.equal(first.lang, "ar");
    assert.match(first.reply, /£25/);
    assert.deepEqual(first.violations, []);
    const second = await handleCustomerMessage(SHOP, { channel: "web", conversationId: first.conversationId, text: "احجز لي الساعة 5" }, { llm, store });
    assert.deepEqual(second.violations, ["booking_claim"]);
    assert.match(second.reply, /لا أستطيع رؤية جدول المواعيد/);
  });
  it("asks again in Urdu when the message is noise and the window is in Urdu", async () => {
    const store = new MemoryStore();
    const out = await handleCustomerMessage(SHOP, { channel: "web", text: "???", lang: "ur" }, { llm: new ScriptedLlm(() => new Error("not called")), store });
    assert.equal(out.reply, PHRASES.ur.clarify);
  });
});
