export interface SupportedLanguage {
  code: string;
  bcp47: string;
  englishName: string;
  nativeName: string;
  label: string;
  dir: 'ltr' | 'rtl';
  builtin: boolean;
  voiceExample: string;
}

export const SUPPORTED_LANGUAGES: SupportedLanguage[] = [
  {
    code: 'en-IN',
    bcp47: 'en',
    englishName: 'English',
    nativeName: 'English',
    label: 'English (India)',
    dir: 'ltr',
    builtin: true,
    voiceExample: 'Create new business, name Water Plant',
  },
  {
    code: 'ta-IN',
    bcp47: 'ta',
    englishName: 'Tamil',
    nativeName: 'தமிழ்',
    label: 'Tamil (தமிழ்)',
    dir: 'ltr',
    builtin: true,
    voiceExample: 'புதிய வணிகத்தை உருவாக்கு',
  },
  {
    code: 'hi-IN',
    bcp47: 'hi',
    englishName: 'Hindi',
    nativeName: 'हिन्दी',
    label: 'Hindi (हिन्दी)',
    dir: 'ltr',
    builtin: true,
    voiceExample: 'नया बिजनेस बनाओ',
  },
  {
    code: 'te-IN',
    bcp47: 'te',
    englishName: 'Telugu',
    nativeName: 'తెలుగు',
    label: 'Telugu (తెలుగు)',
    dir: 'ltr',
    builtin: true,
    voiceExample: 'కొత్త బిజినెస్ క్రియేట్ చేయి',
  },
  {
    code: 'kn-IN',
    bcp47: 'kn',
    englishName: 'Kannada',
    nativeName: 'ಕನ್ನಡ',
    label: 'Kannada (ಕನ್ನಡ)',
    dir: 'ltr',
    builtin: true,
    voiceExample: 'ಹೊಸ ವ್ಯವಹಾರವನ್ನು ರಚಿಸಿ',
  },
  {
    code: 'ml-IN',
    bcp47: 'ml',
    englishName: 'Malayalam',
    nativeName: 'മലയാളം',
    label: 'Malayalam (മലയാളം)',
    dir: 'ltr',
    builtin: true,
    voiceExample: 'പുതിയ ബിസിനസ് തുടങ്ങുക',
  },
  {
    code: 'mr-IN',
    bcp47: 'mr',
    englishName: 'Marathi',
    nativeName: 'मराठी',
    label: 'Marathi (मराठी)',
    dir: 'ltr',
    builtin: true,
    voiceExample: 'नवीन व्यवसाय तयार करा',
  },
  {
    code: 'bn-IN',
    bcp47: 'bn',
    englishName: 'Bengali',
    nativeName: 'বাংলা',
    label: 'Bengali (বাংলা)',
    dir: 'ltr',
    builtin: true,
    voiceExample: 'নতুন ব্যবসা তৈরি করুন',
  },
  {
    code: 'gu-IN',
    bcp47: 'gu',
    englishName: 'Gujarati',
    nativeName: 'ગુજરાતી',
    label: 'Gujarati (ગુજરાતી)',
    dir: 'ltr',
    builtin: true,
    voiceExample: 'નવો બિઝનેસ બનાવો',
  },
  {
    code: 'pa-IN',
    bcp47: 'pa',
    englishName: 'Punjabi',
    nativeName: 'ਪੰਜਾਬੀ',
    label: 'Punjabi (ਪੰਜਾਬੀ)',
    dir: 'ltr',
    builtin: true,
    voiceExample: 'ਨਵਾਂ ਕਾਰੋਬਾਰ ਬਣਾਓ',
  },
  {
    code: 'or-IN',
    bcp47: 'or',
    englishName: 'Odia',
    nativeName: 'ଓଡ଼ିଆ',
    label: 'Odia (ଓଡ଼ିଆ)',
    dir: 'ltr',
    builtin: true,
    voiceExample: 'ନୂଆ ବ୍ୟବସାୟ ତିଆରି କରନ୍ତୁ',
  },
  {
    code: 'as-IN',
    bcp47: 'as',
    englishName: 'Assamese',
    nativeName: 'অসমীয়া',
    label: 'Assamese (অসমীয়া)',
    dir: 'ltr',
    builtin: true,
    voiceExample: 'নতুন ব্যৱসায় বনাওক',
  },
  {
    code: 'ur-IN',
    bcp47: 'ur',
    englishName: 'Urdu',
    nativeName: 'اردو',
    label: 'Urdu (اردو)',
    dir: 'rtl',
    builtin: true,
    voiceExample: 'نیا کاروبار بنائیں',
  },
  {
    code: 'ne-IN',
    bcp47: 'ne',
    englishName: 'Nepali',
    nativeName: 'नेपाली',
    label: 'Nepali (नेपाली)',
    dir: 'ltr',
    builtin: false,
    voiceExample: 'नयाँ व्यवसाय बनाउनुहोस्',
  },
  {
    code: 'kok-IN',
    bcp47: 'kok',
    englishName: 'Konkani',
    nativeName: 'कोंकणी',
    label: 'Konkani (कोंकणी)',
    dir: 'ltr',
    builtin: false,
    voiceExample: 'नवो वेवसाय तयार करात',
  },
  {
    code: 'mai-IN',
    bcp47: 'mai',
    englishName: 'Maithili',
    nativeName: 'मैथिली',
    label: 'Maithili (मैथिली)',
    dir: 'ltr',
    builtin: false,
    voiceExample: 'नव व्यापार बनाउ',
  },
  {
    code: 'sa-IN',
    bcp47: 'sa',
    englishName: 'Sanskrit',
    nativeName: 'संस्कृतम्',
    label: 'Sanskrit (संस्कृतम्)',
    dir: 'ltr',
    builtin: false,
    voiceExample: 'नूतनं व्यापारं रचयतु',
  },
  {
    code: 'sd-IN',
    bcp47: 'sd',
    englishName: 'Sindhi',
    nativeName: 'سنڌي',
    label: 'Sindhi (سنڌي)',
    dir: 'rtl',
    builtin: false,
    voiceExample: 'نئون ڪاروبار ٺاهيو',
  },
  {
    code: 'ks-IN',
    bcp47: 'ks',
    englishName: 'Kashmiri',
    nativeName: 'کٲشُر',
    label: 'Kashmiri (کٲشُر)',
    dir: 'rtl',
    builtin: false,
    voiceExample: 'نۆو کاروبار بنٲیو',
  },
  {
    code: 'doi-IN',
    bcp47: 'doi',
    englishName: 'Dogri',
    nativeName: 'डोगरी',
    label: 'Dogri (डोगरी)',
    dir: 'ltr',
    builtin: false,
    voiceExample: 'नमां कारोबार बनाओ',
  },
  {
    code: 'mni-IN',
    bcp47: 'mni',
    englishName: 'Manipuri',
    nativeName: 'মৈতৈলোন্',
    label: 'Manipuri (মৈতৈলোন্)',
    dir: 'ltr',
    builtin: false,
    voiceExample: 'অনৌবা বিজনেস অমা শেম্মু',
  },
];

export function normalizeLanguageCode(input?: string | null): string {
  if (!input) return 'en-IN';
  const cleaned = input.trim();
  const exact = SUPPORTED_LANGUAGES.find(
    (l) => l.code.toLowerCase() === cleaned.toLowerCase() || l.bcp47.toLowerCase() === cleaned.toLowerCase()
  );
  if (exact) return exact.code;
  const prefix = cleaned.split(/[-_]/)[0].toLowerCase();
  const byPrefix = SUPPORTED_LANGUAGES.find(
    (l) => l.bcp47.toLowerCase() === prefix || l.englishName.toLowerCase() === cleaned.toLowerCase()
  );
  if (byPrefix) return byPrefix.code;
  return 'en-IN';
}

export function getLanguageMeta(code?: string | null): SupportedLanguage {
  const normalized = normalizeLanguageCode(code);
  return SUPPORTED_LANGUAGES.find((l) => l.code === normalized) ?? SUPPORTED_LANGUAGES[0];
}

export function detectBrowserLanguage(): string {
  if (typeof navigator === 'undefined') return 'en-IN';
  const candidates = [...(navigator.languages || []), navigator.language].filter(Boolean);
  for (const cand of candidates) {
    const prefix = cand.split(/[-_]/)[0].toLowerCase();
    const matched = SUPPORTED_LANGUAGES.find((l) => l.bcp47.toLowerCase() === prefix);
    if (matched) return matched.code;
  }
  return 'en-IN';
}
