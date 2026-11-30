import type { TranslationDictionary, TranslationKey } from '../types';
import { normalizeLanguageCode } from '../languages';
import { en } from './en';
import { ta } from './ta';
import { hi } from './hi';
import { te } from './te';
import { kn } from './kn';
import { ml } from './ml';
import { mr } from './mr';
import { bn } from './bn';
import { gu } from './gu';
import { pa } from './pa';
import { or } from './or';
import { as } from './as';
import { ur } from './ur';

export const BUILTIN_DICTIONARIES: Record<string, TranslationDictionary> = {
  'en-IN': en,
  'ta-IN': ta,
  'hi-IN': hi,
  'te-IN': te,
  'kn-IN': kn,
  'ml-IN': ml,
  'mr-IN': mr,
  'bn-IN': bn,
  'gu-IN': gu,
  'pa-IN': pa,
  'or-IN': or,
  'as-IN': as,
  'ur-IN': ur,
};

const dynamicDictionaryCache = new Map<string, Partial<TranslationDictionary>>();

export function setDynamicDictionary(langCode: string, dict: Partial<TranslationDictionary>): void {
  const normalized = normalizeLanguageCode(langCode);
  dynamicDictionaryCache.set(normalized, dict);
}

export function getCachedDynamicDictionary(langCode: string): Partial<TranslationDictionary> | undefined {
  const normalized = normalizeLanguageCode(langCode);
  return dynamicDictionaryCache.get(normalized);
}

export function getDictionaryForLanguage(langCode: string): TranslationDictionary {
  const normalized = normalizeLanguageCode(langCode);
  if (BUILTIN_DICTIONARIES[normalized]) {
    return BUILTIN_DICTIONARIES[normalized];
  }
  const dynamic = dynamicDictionaryCache.get(normalized);
  if (dynamic) {
    return { ...en, ...dynamic };
  }
  return en;
}

export function formatTranslation(
  template: string,
  vars?: Record<string, string | number | undefined>
): string {
  if (!vars) return template;
  return template.replace(/\{\{(\w+)\}\}/g, (_match, key: string) => {
    const val = vars[key];
    return val !== undefined ? String(val) : '';
  });
}

export function translateForLanguage(
  langCode: string,
  key: TranslationKey,
  vars?: Record<string, string | number | undefined>
): string {
  const dict = getDictionaryForLanguage(langCode);
  const template = dict[key] ?? en[key] ?? key;
  return formatTranslation(template, vars);
}
