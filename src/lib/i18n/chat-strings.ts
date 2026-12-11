import type { Lang } from "./languages";

/** Everything the chat window says, in each language. */
export interface ChatStrings {
  welcome: (shop: string) => string;
  suggested: string[];
  placeholder: string;
  messageLabel: string;
  send: string;
  disclaimer: string;
  typeFirst: string;
  tooLong: (n: number) => string;
  notThrough: string;
  offline: string;
  typing: string;
  retry: string;
  chatWith: (shop: string) => string;
  about: (shop: string) => string;
  subtitle: string;
  subtitlePage: string;
  shopInfo: string;
  info: string;
  call: (shop: string) => string;
  closeInfo: string;
  closeChat: string;
  book: string;
  language: string;
  contactTitle: string;
  yourName: string;
  phoneOrEmail: string;
  phoneOrEmailLabel: string;
  saving: string;
  sendDetails: string;
  couldntSave: string;
  offlineShort: string;
  thanks: (name: string) => string;
}

export const CHAT_STRINGS: Record<Lang, ChatStrings> = {
  en: {
    welcome: (shop) => `Hi! I'm the virtual receptionist for ${shop}. Ask me about prices, opening times, where we are or booking.`,
    suggested: ["What are your prices?", "What services do you offer?", "What time do you close?", "Where are you located?", "How can I book an appointment?"],
    placeholder: "Ask about prices, times or booking",
    messageLabel: "Message",
    send: "Send message",
    disclaimer: "Automated assistant. It can't see the diary or take payments.",
    typeFirst: "Type a message first.",
    tooLong: (n) => `Messages can be up to ${n.toLocaleString("en-GB")} characters.`,
    notThrough: "Your message didn't go through. Tap retry.",
    offline: "You appear to be offline. Your message wasn't sent. Tap retry when you're connected.",
    typing: "Typing",
    retry: "Not sent. Retry",
    chatWith: (shop) => `Chat with ${shop}`,
    about: (shop) => `About ${shop}`,
    subtitle: "Virtual receptionist",
    subtitlePage: "Virtual receptionist, replies straight away",
    shopInfo: "Shop info",
    info: "Info",
    call: (shop) => `Call ${shop}`,
    closeInfo: "Close shop info",
    closeChat: "Close chat",
    book: "Book",
    language: "Language",
    contactTitle: "Leave your details for the team",
    yourName: "Your name",
    phoneOrEmail: "Phone number or email",
    phoneOrEmailLabel: "Phone or email",
    saving: "Saving",
    sendDetails: "Send my details",
    couldntSave: "Couldn't save your details. Please try again.",
    offlineShort: "You appear to be offline. Please try again.",
    thanks: (name) => `Thanks, ${name}. Your details are saved with this conversation so the team can get back to you.`,
  },
  ar: {
    welcome: (shop) => `أهلًا! أنا موظف الاستقبال الافتراضي في ${shop}. اسألني عن الأسعار، أوقات العمل، موقعنا أو الحجز.`,
    suggested: ["كم أسعاركم؟", "ما الخدمات المتوفرة؟", "متى تقفلون؟", "وين موقعكم؟", "كيف أحجز موعد؟"],
    placeholder: "اسأل عن الأسعار أو الأوقات أو الحجز",
    messageLabel: "الرسالة",
    send: "إرسال الرسالة",
    disclaimer: "مساعد آلي. لا يستطيع رؤية جدول المواعيد أو استلام المدفوعات.",
    typeFirst: "اكتب رسالة أولًا.",
    tooLong: (n) => `الحد الأقصى للرسالة ${n} حرف.`,
    notThrough: "لم تُرسل رسالتك. اضغط إعادة المحاولة.",
    offline: "يبدو أنك غير متصل بالإنترنت. لم تُرسل رسالتك. اضغط إعادة المحاولة عند الاتصال.",
    typing: "يكتب",
    retry: "لم تُرسل. إعادة المحاولة",
    chatWith: (shop) => `محادثة مع ${shop}`,
    about: (shop) => `عن ${shop}`,
    subtitle: "موظف استقبال افتراضي",
    subtitlePage: "موظف استقبال افتراضي، يرد فورًا",
    shopInfo: "معلومات المحل",
    info: "معلومات",
    call: (shop) => `اتصل بـ ${shop}`,
    closeInfo: "إغلاق معلومات المحل",
    closeChat: "إغلاق المحادثة",
    book: "احجز",
    language: "اللغة",
    contactTitle: "اترك بياناتك للفريق",
    yourName: "اسمك",
    phoneOrEmail: "رقم الجوال أو البريد الإلكتروني",
    phoneOrEmailLabel: "الجوال أو البريد",
    saving: "جارٍ الحفظ",
    sendDetails: "أرسل بياناتي",
    couldntSave: "تعذّر حفظ بياناتك. يرجى المحاولة مرة أخرى.",
    offlineShort: "يبدو أنك غير متصل بالإنترنت. يرجى المحاولة مرة أخرى.",
    thanks: (name) => `شكرًا ${name}. حُفظت بياناتك مع هذه المحادثة حتى يتواصل معك الفريق.`,
  },
  ur: {
    welcome: (shop) => `السلام علیکم! میں ${shop} کا ورچوئل ریسپشنسٹ ہوں۔ قیمتوں، اوقاتِ کار، ہمارے پتے یا بکنگ کے بارے میں پوچھیں۔`,
    suggested: ["آپ کی قیمتیں کیا ہیں؟", "آپ کون سی سروسز دیتے ہیں؟", "آپ کب بند کرتے ہیں؟", "آپ کہاں واقع ہیں؟", "میں بکنگ کیسے کروں؟"],
    placeholder: "قیمت، وقت یا بکنگ کے بارے میں پوچھیں",
    messageLabel: "پیغام",
    send: "پیغام بھیجیں",
    disclaimer: "خودکار اسسٹنٹ۔ یہ شیڈول نہیں دیکھ سکتا اور ادائیگی نہیں لیتا۔",
    typeFirst: "پہلے پیغام لکھیں۔",
    tooLong: (n) => `پیغام زیادہ سے زیادہ ${n} حروف کا ہو سکتا ہے۔`,
    notThrough: "آپ کا پیغام نہیں گیا۔ دوبارہ کوشش پر ٹیپ کریں۔",
    offline: "لگتا ہے آپ آف لائن ہیں۔ آپ کا پیغام نہیں گیا۔ کنکشن ہونے پر دوبارہ کوشش کریں۔",
    typing: "لکھ رہا ہے",
    retry: "نہیں گیا۔ دوبارہ کوشش کریں",
    chatWith: (shop) => `${shop} سے چیٹ کریں`,
    about: (shop) => `${shop} کے بارے میں`,
    subtitle: "ورچوئل ریسپشنسٹ",
    subtitlePage: "ورچوئل ریسپشنسٹ، فوراً جواب دیتا ہے",
    shopInfo: "دکان کی معلومات",
    info: "معلومات",
    call: (shop) => `${shop} کو کال کریں`,
    closeInfo: "دکان کی معلومات بند کریں",
    closeChat: "چیٹ بند کریں",
    book: "بکنگ",
    language: "زبان",
    contactTitle: "ٹیم کے لیے اپنی تفصیلات چھوڑیں",
    yourName: "آپ کا نام",
    phoneOrEmail: "فون نمبر یا ای میل",
    phoneOrEmailLabel: "فون یا ای میل",
    saving: "محفوظ ہو رہا ہے",
    sendDetails: "میری تفصیلات بھیجیں",
    couldntSave: "آپ کی تفصیلات محفوظ نہیں ہو سکیں۔ براہِ کرم دوبارہ کوشش کریں۔",
    offlineShort: "لگتا ہے آپ آف لائن ہیں۔ براہِ کرم دوبارہ کوشش کریں۔",
    thanks: (name) => `شکریہ ${name}۔ آپ کی تفصیلات اس چیٹ کے ساتھ محفوظ ہو گئی ہیں تاکہ ٹیم آپ سے رابطہ کر سکے۔`,
  },
  hi: {
    welcome: (shop) => `नमस्ते! मैं ${shop} का वर्चुअल रिसेप्शनिस्ट हूँ। कीमतों, खुलने के समय, हमारे पते या बुकिंग के बारे में पूछें।`,
    suggested: ["आपकी कीमतें क्या हैं?", "आप कौन-सी सेवाएँ देते हैं?", "आप कब बंद होते हैं?", "आप कहाँ हैं?", "मैं बुकिंग कैसे करूँ?"],
    placeholder: "कीमत, समय या बुकिंग के बारे में पूछें",
    messageLabel: "संदेश",
    send: "संदेश भेजें",
    disclaimer: "स्वचालित असिस्टेंट। यह शेड्यूल नहीं देख सकता और भुगतान नहीं लेता।",
    typeFirst: "पहले संदेश लिखें।",
    tooLong: (n) => `संदेश अधिकतम ${n} अक्षरों का हो सकता है।`,
    notThrough: "आपका संदेश नहीं गया। फिर से कोशिश करें पर टैप करें।",
    offline: "लगता है आप ऑफ़लाइन हैं। आपका संदेश नहीं गया। कनेक्ट होने पर फिर से कोशिश करें।",
    typing: "लिख रहा है",
    retry: "नहीं गया। फिर से कोशिश करें",
    chatWith: (shop) => `${shop} से चैट करें`,
    about: (shop) => `${shop} के बारे में`,
    subtitle: "वर्चुअल रिसेप्शनिस्ट",
    subtitlePage: "वर्चुअल रिसेप्शनिस्ट, तुरंत जवाब देता है",
    shopInfo: "दुकान की जानकारी",
    info: "जानकारी",
    call: (shop) => `${shop} को कॉल करें`,
    closeInfo: "दुकान की जानकारी बंद करें",
    closeChat: "चैट बंद करें",
    book: "बुक करें",
    language: "भाषा",
    contactTitle: "टीम के लिए अपनी जानकारी छोड़ें",
    yourName: "आपका नाम",
    phoneOrEmail: "फ़ोन नंबर या ईमेल",
    phoneOrEmailLabel: "फ़ोन या ईमेल",
    saving: "सेव हो रहा है",
    sendDetails: "मेरी जानकारी भेजें",
    couldntSave: "आपकी जानकारी सेव नहीं हो सकी। कृपया फिर से कोशिश करें।",
    offlineShort: "लगता है आप ऑफ़लाइन हैं। कृपया फिर से कोशिश करें।",
    thanks: (name) => `धन्यवाद ${name}। आपकी जानकारी इस चैट के साथ सेव हो गई है ताकि टीम आपसे संपर्क कर सके।`,
  },
};
