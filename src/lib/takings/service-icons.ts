/** Pictures for services on the till, so barbers can find a service without reading. */
export const SERVICE_ICONS = ["haircut", "fade", "beard", "shave", "kids", "wash", "color", "styling", "eyebrows", "facial", "massage", "towel", "other"] as const;
export type ServiceIconKind = (typeof SERVICE_ICONS)[number];

export function isServiceIcon(v: unknown): v is ServiceIconKind {
  return typeof v === "string" && (SERVICE_ICONS as readonly string[]).includes(v);
}

export const SERVICE_ICON_LABEL: Record<ServiceIconKind, string> = {
  haircut: "Haircut",
  fade: "Fade / clippers",
  beard: "Beard",
  shave: "Shave",
  kids: "Kids",
  wash: "Wash",
  color: "Colour / dye",
  styling: "Styling",
  eyebrows: "Eyebrows",
  facial: "Facial",
  massage: "Massage",
  towel: "Hot towel",
  other: "Other",
};

// Checked in order: the more specific services come before plain haircuts.
const RULES: [ServiceIconKind, RegExp][] = [
  ["kids", /kid|child|boy|junior|baby|طفل|أطفال|اطفال|صغار|بچ|बच्च|बालक/i],
  ["eyebrows", /brow|thread|حواجب|حاجب|ابرو|भौं|आइब्रो/i],
  ["beard", /beard|goatee|لحي|ذقن|داڑھی|داڑهی|दाढ़ी/i],
  ["shave", /shave|razor|موس|شيف|حلاقة وجه|شیو|शेव|रेज़र/i],
  ["facial", /facial|face|mask|scrub|skin ?care|تنظيف|ماسك|بشرة|فیشل|चेहरा|फेशियल/i],
  ["fade", /fade|taper|clipper|buzz|skin|machine|تدريج|مكينة|ماكينة|فيد|فیڈ|मशीन|फेड/i],
  ["color", /colou?r|dye|tint|henna|highlight|صبغ|حناء|حنا|رنگ|ڈائی|मेहंदी|रंग|डाई/i],
  ["wash", /wash|shampoo|غسيل|غسل|شامبو|دھو|शैम्पू|धुल/i],
  ["massage", /massage|مساج|تدليك|مالش|मसाज|मालिश/i],
  ["towel", /towel|steam|فوطة|منشفة|بخار|تولیہ|तौलिया|भाप/i],
  ["styling", /style|styling|blow|dry|wax|gel|تسريح|سشوار|سٹائل|स्टाइल/i],
  ["haircut", /hair|cut|trim|crop|قص|حلاق|شعر|کٹ|بال|कट|बाल/i],
];

/** Picks a picture from the service's name, in English, Arabic, Urdu or Hindi. */
export function guessServiceIcon(name: string): ServiceIconKind {
  for (const [kind, re] of RULES) if (re.test(name)) return kind;
  return "other";
}
