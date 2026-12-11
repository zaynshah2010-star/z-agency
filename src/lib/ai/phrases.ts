import type { Lang } from "../i18n/languages";

/**
 * Every fixed sentence the receptionist can send without the AI, in each language.
 * They only ever use links and numbers the owner provided.
 */
export interface Phrases {
  clarify: string;
  stillUnclear: string;
  contactAsk: string;
  loggedForTeam: string;
  assistantOff: string;
  troubleAnswering: string;
  bookOnline: (url: string) => string;
  callShop: (phone: string, also: boolean) => string;
  loggedMessage: string;
  tryAgain: string;
  canOnlyHelp: (shop: string) => string;
  cantSeeDiary: string;
  bookHere: (url: string) => string;
  callForTimes: (phone: string) => string;
  teamCanHelpTimes: string;
  noConfirmedPrice: string;
  pricesOnBookingPage: (url: string) => string;
  teamCanConfirmPrice: string;
  contactShopDirectly: (shop: string) => string;
  toSpeakTo: (who: string, ways: string) => string;
  someoneAt: (shop: string) => string;
  personAt: (name: string, shop: string) => string;
  call: (phone: string) => string;
  email: (email: string) => string;
  or: string;
  typeMessage: string;
  tooLong: (n: number) => string;
  chatFull: string;
  notText: string;
}

export const PHRASES: Record<Lang, Phrases> = {
  en: {
    clarify: "Sorry, I didn't quite catch that. Are you asking about prices, opening times, where we are, or booking?",
    stillUnclear: "Sorry, I'm still not sure I've understood what you need.",
    contactAsk: "Could you share your name and the best phone number or email to reach you?",
    loggedForTeam: "I've logged this for the team so someone can follow up with you.",
    assistantOff: "Our online assistant is switched off at the moment.",
    troubleAnswering: "Sorry, I'm having trouble answering right now.",
    bookOnline: (url) => `You can book online here: ${url}`,
    callShop: (phone, also) => `${also ? "Or call" : "You can call"} the shop on ${phone}.`,
    loggedMessage: "I've logged your message so the team can follow up.",
    tryAgain: "Please try again in a few minutes.",
    canOnlyHelp: (shop) => `I can help with questions about ${shop}: services, prices, opening hours, location and booking.`,
    cantSeeDiary: "I can't see the diary, so I can't confirm times or make bookings myself.",
    bookHere: (url) => `You can check live availability and book here: ${url}`,
    callForTimes: (phone) => `Please call the shop on ${phone} to check availability.`,
    teamCanHelpTimes: "A member of the team can help you with times.",
    noConfirmedPrice: "I don't have a confirmed price for that, and I'd rather not guess.",
    pricesOnBookingPage: (url) => `You can see current prices on the booking page: ${url}`,
    teamCanConfirmPrice: "A member of the team can confirm it for you.",
    contactShopDirectly: (shop) => `Please contact ${shop} directly to speak to someone.`,
    toSpeakTo: (who, ways) => `To speak to ${who}, please ${ways}.`,
    someoneAt: (shop) => `someone at ${shop}`,
    personAt: (name, shop) => `${name} at ${shop}`,
    call: (phone) => `call ${phone}`,
    email: (email) => `email ${email}`,
    or: " or ",
    typeMessage: "Please type a message.",
    tooLong: (n) => `Please keep messages under ${n.toLocaleString("en-GB")} characters.`,
    chatFull: "This chat is full. Please refresh to start a new one, or contact the shop directly.",
    notText: "Sorry, I can only read text messages at the moment. Please type your question and I'll help.",
  },
  ar: {
    clarify: "عذرًا، لم أفهم سؤالك تمامًا. هل تسأل عن الأسعار، أو أوقات العمل، أو موقعنا، أو الحجز؟",
    stillUnclear: "عذرًا، ما زلت غير متأكد مما تحتاجه.",
    contactAsk: "ممكن تعطيني اسمك وأفضل رقم جوال أو بريد إلكتروني للتواصل معك؟",
    loggedForTeam: "سجّلت طلبك للفريق حتى يتابع معك أحدهم.",
    assistantOff: "المساعد الإلكتروني متوقف حاليًا.",
    troubleAnswering: "عذرًا، أواجه مشكلة في الرد الآن.",
    bookOnline: (url) => `يمكنك الحجز عبر الإنترنت من هنا: ${url}`,
    callShop: (phone, also) => `${also ? "أو اتصل" : "يمكنك الاتصال"} بالمحل على ${phone}.`,
    loggedMessage: "سجّلت رسالتك حتى يتابع معك الفريق.",
    tryAgain: "يرجى المحاولة مرة أخرى بعد دقائق.",
    canOnlyHelp: (shop) => `أستطيع مساعدتك في الأسئلة عن ${shop}: الخدمات، الأسعار، أوقات العمل، الموقع والحجز.`,
    cantSeeDiary: "لا أستطيع رؤية جدول المواعيد، لذلك لا يمكنني تأكيد الأوقات أو الحجز بنفسي.",
    bookHere: (url) => `يمكنك معرفة المواعيد المتاحة والحجز من هنا: ${url}`,
    callForTimes: (phone) => `يرجى الاتصال بالمحل على ${phone} لمعرفة المواعيد المتاحة.`,
    teamCanHelpTimes: "يمكن لأحد أفراد الفريق مساعدتك في الأوقات.",
    noConfirmedPrice: "ليس لدي سعر مؤكد لهذا، ولا أريد أن أخمّن.",
    pricesOnBookingPage: (url) => `يمكنك رؤية الأسعار الحالية في صفحة الحجز: ${url}`,
    teamCanConfirmPrice: "يمكن لأحد أفراد الفريق تأكيده لك.",
    contactShopDirectly: (shop) => `يرجى التواصل مع ${shop} مباشرة للتحدث مع أحد.`,
    toSpeakTo: (who, ways) => `للتحدث مع ${who}، يرجى ${ways}.`,
    someoneAt: (shop) => `أحد الموظفين في ${shop}`,
    personAt: (name, shop) => `${name} في ${shop}`,
    call: (phone) => `الاتصال على ${phone}`,
    email: (email) => `المراسلة على ${email}`,
    or: " أو ",
    typeMessage: "يرجى كتابة رسالة.",
    tooLong: (n) => `يرجى ألا تتجاوز الرسالة ${n} حرف.`,
    chatFull: "هذه المحادثة ممتلئة. يرجى تحديث الصفحة لبدء محادثة جديدة، أو التواصل مع المحل مباشرة.",
    notText: "عذرًا، أستطيع قراءة الرسائل النصية فقط حاليًا. اكتب سؤالك وسأساعدك.",
  },
  ur: {
    clarify: "معذرت، میں پوری طرح سمجھ نہیں سکا۔ کیا آپ قیمتوں، اوقاتِ کار، ہمارے پتے یا بکنگ کے بارے میں پوچھ رہے ہیں؟",
    stillUnclear: "معذرت، مجھے اب بھی یقین نہیں کہ آپ کو کیا چاہیے۔",
    contactAsk: "کیا آپ اپنا نام اور رابطے کے لیے بہترین فون نمبر یا ای میل بتا سکتے ہیں؟",
    loggedForTeam: "میں نے یہ ٹیم کے لیے درج کر دیا ہے تاکہ کوئی آپ سے رابطہ کر سکے۔",
    assistantOff: "ہمارا آن لائن اسسٹنٹ اس وقت بند ہے۔",
    troubleAnswering: "معذرت، مجھے ابھی جواب دینے میں مشکل ہو رہی ہے۔",
    bookOnline: (url) => `آپ یہاں آن لائن بکنگ کر سکتے ہیں: ${url}`,
    callShop: (phone, also) => `${also ? "یا" : "آپ"} دکان کو ${phone} پر کال کر سکتے ہیں۔`,
    loggedMessage: "میں نے آپ کا پیغام درج کر دیا ہے تاکہ ٹیم آپ سے رابطہ کر سکے۔",
    tryAgain: "براہِ کرم چند منٹ بعد دوبارہ کوشش کریں۔",
    canOnlyHelp: (shop) => `میں ${shop} کے بارے میں سوالات میں مدد کر سکتا ہوں: سروسز، قیمتیں، اوقاتِ کار، پتہ اور بکنگ۔`,
    cantSeeDiary: "میں اپوائنٹمنٹ کا شیڈول نہیں دیکھ سکتا، اس لیے میں خود وقت کنفرم یا بکنگ نہیں کر سکتا۔",
    bookHere: (url) => `دستیاب وقت دیکھنے اور بکنگ کے لیے یہاں جائیں: ${url}`,
    callForTimes: (phone) => `دستیاب وقت جاننے کے لیے براہِ کرم دکان کو ${phone} پر کال کریں۔`,
    teamCanHelpTimes: "ٹیم کا کوئی رکن وقت کے بارے میں آپ کی مدد کر سکتا ہے۔",
    noConfirmedPrice: "میرے پاس اس کی کنفرم قیمت نہیں ہے، اور میں اندازہ نہیں لگانا چاہتا۔",
    pricesOnBookingPage: (url) => `موجودہ قیمتیں بکنگ پیج پر دیکھ سکتے ہیں: ${url}`,
    teamCanConfirmPrice: "ٹیم کا کوئی رکن آپ کے لیے اس کی تصدیق کر سکتا ہے۔",
    contactShopDirectly: (shop) => `کسی سے بات کرنے کے لیے براہِ کرم ${shop} سے براہِ راست رابطہ کریں۔`,
    toSpeakTo: (who, ways) => `${who} سے بات کرنے کے لیے براہِ کرم ${ways}۔`,
    someoneAt: (shop) => `${shop} میں کسی`,
    personAt: (name, shop) => `${shop} میں ${name}`,
    call: (phone) => `${phone} پر کال کریں`,
    email: (email) => `${email} پر ای میل کریں`,
    or: " یا ",
    typeMessage: "براہِ کرم پیغام لکھیں۔",
    tooLong: (n) => `براہِ کرم پیغام ${n} حروف سے کم رکھیں۔`,
    chatFull: "یہ چیٹ بھر گئی ہے۔ نئی چیٹ کے لیے صفحہ ریفریش کریں، یا دکان سے براہِ راست رابطہ کریں۔",
    notText: "معذرت، میں ابھی صرف ٹیکسٹ پیغامات پڑھ سکتا ہوں۔ اپنا سوال لکھیں، میں مدد کروں گا۔",
  },
  hi: {
    clarify: "माफ़ कीजिए, मैं ठीक से समझ नहीं पाया। क्या आप कीमतों, खुलने के समय, हमारे पते या बुकिंग के बारे में पूछ रहे हैं?",
    stillUnclear: "माफ़ कीजिए, मुझे अब भी पक्का नहीं है कि आपको क्या चाहिए।",
    contactAsk: "क्या आप अपना नाम और संपर्क के लिए सबसे अच्छा फ़ोन नंबर या ईमेल बता सकते हैं?",
    loggedForTeam: "मैंने इसे टीम के लिए दर्ज कर दिया है ताकि कोई आपसे संपर्क कर सके।",
    assistantOff: "हमारा ऑनलाइन असिस्टेंट अभी बंद है।",
    troubleAnswering: "माफ़ कीजिए, मुझे अभी जवाब देने में दिक्कत हो रही है।",
    bookOnline: (url) => `आप यहाँ ऑनलाइन बुकिंग कर सकते हैं: ${url}`,
    callShop: (phone, also) => `${also ? "या" : "आप"} दुकान को ${phone} पर कॉल कर सकते हैं।`,
    loggedMessage: "मैंने आपका संदेश दर्ज कर दिया है ताकि टीम आपसे संपर्क कर सके।",
    tryAgain: "कृपया कुछ मिनट बाद फिर से कोशिश करें।",
    canOnlyHelp: (shop) => `मैं ${shop} के बारे में सवालों में मदद कर सकता हूँ: सेवाएँ, कीमतें, खुलने का समय, पता और बुकिंग।`,
    cantSeeDiary: "मैं अपॉइंटमेंट का शेड्यूल नहीं देख सकता, इसलिए मैं खुद समय कन्फ़र्म या बुकिंग नहीं कर सकता।",
    bookHere: (url) => `उपलब्ध समय देखने और बुक करने के लिए यहाँ जाएँ: ${url}`,
    callForTimes: (phone) => `उपलब्ध समय जानने के लिए कृपया दुकान को ${phone} पर कॉल करें।`,
    teamCanHelpTimes: "टीम का कोई सदस्य समय के बारे में आपकी मदद कर सकता है।",
    noConfirmedPrice: "मेरे पास इसकी पक्की कीमत नहीं है, और मैं अंदाज़ा नहीं लगाना चाहता।",
    pricesOnBookingPage: (url) => `मौजूदा कीमतें बुकिंग पेज पर देख सकते हैं: ${url}`,
    teamCanConfirmPrice: "टीम का कोई सदस्य आपके लिए इसकी पुष्टि कर सकता है।",
    contactShopDirectly: (shop) => `किसी से बात करने के लिए कृपया ${shop} से सीधे संपर्क करें।`,
    toSpeakTo: (who, ways) => `${who} से बात करने के लिए कृपया ${ways}।`,
    someoneAt: (shop) => `${shop} में किसी`,
    personAt: (name, shop) => `${shop} में ${name}`,
    call: (phone) => `${phone} पर कॉल करें`,
    email: (email) => `${email} पर ईमेल करें`,
    or: " या ",
    typeMessage: "कृपया संदेश लिखें।",
    tooLong: (n) => `कृपया संदेश ${n} अक्षरों से कम रखें।`,
    chatFull: "यह चैट भर गई है। नई चैट शुरू करने के लिए पेज रीफ़्रेश करें, या दुकान से सीधे संपर्क करें।",
    notText: "माफ़ कीजिए, मैं अभी केवल टेक्स्ट संदेश पढ़ सकता हूँ। अपना सवाल लिखें, मैं मदद करूँगा।",
  },
};

export function phrases(lang: Lang | undefined): Phrases {
  return PHRASES[lang ?? "en"];
}
