// Single source of truth for every user-facing string (Arabic, RTL).
// All UI strings live here so they can be reviewed and tested in one place.

export const strings = {
  appName: 'حكيم',
  brandPlatform: 'محبة الحكمة',
  brandEnglish: 'MAHABAT ALHIKMA',
  brandLine: 'وكيل الفلسفة من محبة الحكمة',
  tagline: 'نشارك محبة الحكمة بلغة العصر',
  platformLinkLabel: 'منصة محبة الحكمة',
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
  ragBadge: 'موثّق بالمنهاج',
  sophistBadge: 'مناظرة وكشف مغالطات',
  aflatoonBadge: 'درس تفاعلي مخصص',
  tawjihBadge: 'مسارات ما بعد الباك',

  composerPlaceholder: 'اسأل أي شيء في الفلسفة…',
  composerShortcutHint: 'Enter للإرسال · Shift+Enter لسطر جديد',
  send: 'إرسال',
  stop: 'إيقاف',
  clearConversation: 'محادثة جديدة',
  clearUndoToast: 'تم مسح المحادثة وبدء جلسة جديدة',
  undoAction: 'تراجع',
  copy: 'نسخ',
  copied: 'تم النسخ',
  retry: 'إعادة المحاولة',
  scrollToBottom: 'العودة للأسفل',
  thinkingStatus: 'حكيم يتأمّل سؤالك…',

  // Empty state hero (aligned with mahabatalhikma.app)
  welcomeGreeting: 'رحلتك في التفكير الفلسفي تبدأ مع حكيم',
  heroLeadBefore: 'حاور، تساءل، واكتشف',
  heroLeadAccent: 'الفلسفة',
  heroLeadAfter: 'مع حكيم',
  welcomeTagline: 'حكيم — وكيل الفلسفة من محبة الحكمة',
  welcomeTitle: 'أهلًا بك في حكيم',
  welcomeSubtitle: 'وكيل محبة الحكمة الذكي — يجيبك بمصادر المنهاج المغربي، يناظرك سفسطائيًا، ويبني معك دروسًا تفاعلية.',
  examplesTitle: 'اختر أسلوب الحوار أو جرّب سؤالًا جاهزًا',
  tryExampleCta: 'جرّب هذا الوضع',
  exampleTutor: 'اشرح مفهوم الحتمية كما يشرحه سبينوزا',
  exampleSophist: 'أقنعني سفسطائيًا أن الحرية وهم',
  exampleAflatoon: 'ابنِ لي درسًا عن الحرية عبر الموسيقى',
  exampleTawjih: 'أنا حائر بين الطب والهندسة، ساعدني',
  exampleLabelTutor: 'المعلّم الفيلسوف',
  exampleLabelSophist: 'السفسطائي',
  exampleLabelAflatoon: 'بنّاء الدروس',
  exampleLabelTawjih: 'مستشار التوجيه',

  // Empty state stats & footer links
  statModesValue: '4',
  statModesLabel: 'أوضاع فلسفية متخصصة',
  statRagValue: '48',
  statRagLabel: 'مقطعًا من المنهاج المغربي',
  statFreeValue: '∞',
  statFreeLabel: 'حوارات فلسفية بالعربية',
  footerTagline: 'صُنع بشغف لنشر النور وحب الحكمة',
  footerLessons: 'دروس الفلسفة',
  footerPhilomedia: 'فيلوميديا',
  footerSkills: 'المهارات',
  footerGames: 'الألعاب',

  // Composer controls
  attachTooltip: 'اختيار وضع المحاور',
  webSearchToggleLabel: 'بحث الويب',
  webSearchActiveTooltip: 'البحث في الويب مفعّل (اضغط للإيقاف)',
  webSearchInactiveTooltip: 'تفعيل البحث في الويب للمصادر الحية',
  thinkTooltip: 'تفكير معمّق',
  voiceTooltip: 'إدخال صوتي',
  newChatTooltip: 'بدء محادثة جديدة',
  currentModeTooltip: 'الوضع الحالي',

  // Plus menu
  plusMenuTitle: 'اختر وضع المحاور',
  plusMenuHint: 'يُحدَّث الوضع فور اختياره ويُحفظ تلقائيًا',
  pinAuto: 'افتراضي',

  settingsTitle: 'الإعدادات',
  settingsSubtitle: 'تخصيص النموذج والبحث في الويب',
  modelLabel: 'النموذج',
  modelSearchPlaceholder: 'ابحث عن نموذج…',
  modelFreeBadge: 'مجاني',
  modelCustomHint: 'أو اكتب معرف نموذج مخصص',
  webSearchLabel: 'تفعيل البحث في الويب',
  webSearchDescription: 'يتيح للوكيل الاستناد إلى مصادر حية (مفيد لتحضير الدروس والبحث المعمّق).',
  healthLink: 'فحص حالة الخدمة',
  healthReady: 'الخدمة متصلة وجاهزة',
  healthMissingKey: 'مفتاح الخادم غير مهيأ',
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
  errorNoKey: 'مفتاح Alibaba غير مهيأ. أضفه في إعدادات النشر ثم أعد المحاولة.',
  errorWrongKey: 'مفتاح Alibaba غير صالح. تحقق من قيمة ALIBABA_API_KEY.',
  errorNoCredits: 'الرصيد غير كافٍ. اشحن حسابك في Alibaba Bailian ثم أعد المحاولة.',
  errorUpstreamBusy: 'طلبات كثيرة إلى Alibaba. أبطئ قليلًا ثم حاول.',
  errorUpstream: 'تعذر الوصول إلى خدمة Alibaba. حاول لاحقًا.',

  // RAG sources footer
  sourcesTitle: 'المصادر',
  sourcesPageLabel: 'ص',
  sourcesEmpty: 'لم يُعثر على قطع من المنهاج لهذه الإجابة.',
} as const;

export type I18nKey = keyof typeof strings;

const record = strings as Record<string, string>;

/** Lookup by key with a defensive fallback (unknown keys return themselves). */
export function t(key: string): string {
  return record[key] ?? key;
}
