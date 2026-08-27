// Single source of truth for every user-facing string (Arabic, RTL).
// All UI strings live here so they can be reviewed and tested in one place.

export const strings = {
  appName: 'حكيم',
  brandLine: 'وكيل الفلسفة من محبة الحكمة',
  tagline: 'نشارك محبة الحكمة، الفلسفة في قوالب جديدة',
  you: 'أنت',

  settings: 'الإعدادات',
  close: 'إغلاق',

  modesTitle: 'اختر وضع المحاور',
  autoName: 'تلقائي',
  autoDescription: 'يختار حكيم الوضع الأنسب لسؤالك تلقائيًا.',
  autoHelp: 'يقرأ حكيم سؤالك ويختار أقرب وضع مناسب (المعلّم، السفسطائي، بناء الدروس…) دون أن تضبط شيئًا يدويًا.',
  details: 'التفاصيل',
  hideDetails: 'إخفاء التفاصيل',
  needsWebHint: 'يُفضَّل تفعيل البحث',

  composerPlaceholder: 'اسأل أي شيء',
  send: 'إرسال',
  stop: 'إيقاف',
  clearConversation: 'محادثة جديدة',
  copy: 'نسخ',
  copied: 'نُسخ',
  retry: 'إعادة المحاولة',

  // ChatGPT-style empty state
  welcomeGreeting: 'ما الذي يشغل تفكيرك اليوم؟',
  welcomeTagline: 'حكيم — وكيل الفلسفة من محبة الحكمة',
  welcomeTitle: 'أهلًا بك في حكيم',
  welcomeSubtitle: 'اسأل، حاور، وابنِ دروس الفلسفة مع وكيل محبة الحكمة.',
  examplesTitle: 'اقتراحات سريعة',
  exampleTutor: 'اشرح مفهوم الحتمية كما يشرحه سبينوزا',
  exampleSophist: 'أقنعني سفسطائيًا أن الحرية وهم',
  exampleAflatoon: 'ابنِ لي درسًا عن الحرية عبر الموسيقى',
  exampleTawjih: 'أنا حائر بين الطب والهندسة، ساعدني',
  exampleLabelTutor: 'المعلّم الفيلسوف',
  exampleLabelSophist: 'السفسطائي',
  exampleLabelAflatoon: 'بنّاء الدروس',
  exampleLabelTawjih: 'مستشار التوجيه',

  // Composer controls
  attachTooltip: 'إرفاق وأوضاع المحاور',
  thinkTooltip: 'تفكير معمّق',
  voiceTooltip: 'إدخال صوتي',
  newChatTooltip: 'بدء محادثة جديدة',
  currentModeTooltip: 'الوضع الحالي',

  // Plus menu
  plusMenuTitle: 'اختر وضع المحاور',
  plusMenuHint: 'يُحدَّث الوضع فور اختياره ويُحفظ تلقائيًا',
  pinAuto: 'افتراضي',

  settingsTitle: 'الإعدادات',
  modelLabel: 'النموذج',
  modelSearchPlaceholder: 'ابحث عن نموذج…',
  modelFreeBadge: 'مجاني',
  modelCustomHint: 'أو اكتب معرف نموذج مخصص',
  webSearchLabel: 'تفعيل البحث في الويب',
  webSearchDescription: 'يتيح للوكيل الاستناد إلى مصادر حية (مفيد لتحضير الدروس والبحث المعمّق).',
  healthLink: 'حالة الخدمة',
  noModels: 'تعذر جلب قائمة النماذج',
  loadingModels: 'جارٍ تحميل النماذج…',
  defaultMode: 'وضع افتراضي',

  errorEmpty: 'اكتب سؤالًا أولًا.',
  errorModeRequired: 'اختر وضعًا للمحاور.',
  errorMessageInvalid: 'رسالة غير صالحة.',
  errorRoleInvalid: 'دور رسالة غير معروف.',
  errorContentInvalid: 'محتوى الرسالة غير صالح.',
  errorMessageTooLong: 'الرسالة أطول من الحد المسموح.',
  errorLastMustBeUser: 'آخر رسالة يجب أن تكون من المستخدم.',
  errorModelInvalid: 'معرف النموذج غير صالح.',
  errorWebSearchInvalid: 'قيمة البحث في الويب غير صالحة.',

  errorNetwork: 'تعذر الاتصال بالخادم. تحقق من اتصالك بالإنترنت.',
  errorGeneric: 'حدث خطأ غير متوقع. حاول مرة أخرى.',
  errorNoKey: 'مفتاح OpenRouter غير مهيأ. أضفه في إعدادات النشر ثم أعد المحاولة.',
  errorWrongKey: 'مفتاح OpenRouter غير صالح. تحقق من قيمة OPENROUTER_API_KEY.',
  errorNoCredits: 'الرصيد غير كافٍ. أضف رصيدًا إلى حسابك في OpenRouter ثم أعد المحاولة.',
  errorUpstreamBusy: 'طلبات كثيرة إلى OpenRouter. أبطئ قليلًا ثم حاول.',
  errorUpstream: 'تعذر الوصول إلى خدمة OpenRouter. حاول لاحقًا.',
} as const;

export type I18nKey = keyof typeof strings;

const record = strings as Record<string, string>;

/** Lookup by key with a defensive fallback (unknown keys return themselves). */
export function t(key: string): string {
  return record[key] ?? key;
}
