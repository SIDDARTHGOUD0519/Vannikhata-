import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import type { TranslationDictionary, TranslationKey } from './types';
import {
  SUPPORTED_LANGUAGES,
  detectBrowserLanguage,
  getLanguageMeta,
  normalizeLanguageCode,
  type SupportedLanguage,
} from './languages';
import { en } from './translations/en';
import {
  BUILTIN_DICTIONARIES,
  getCachedDynamicDictionary,
  setDynamicDictionary,
  translateForLanguage,
} from './translations';
import type { UserProfile } from '../types';
import { updateUserLanguagePreferences } from '../lib/firestoreService';

export interface LanguagePreferencesState {
  displayLanguage: string;
  preferredAiLanguage: string;
  voiceInputLanguage: string; // 'auto' | BCP-47 code
  ttsLanguage: string; // 'auto' | BCP-47 code
  usePreferredAsDefaultAi: boolean;
}

interface I18nContextValue extends LanguagePreferencesState {
  languageMeta: SupportedLanguage;
  isTranslatingLanguage: boolean;
  t: (key: TranslationKey, vars?: Record<string, string | number | undefined>) => string;
  translateIn: (langCode: string, key: TranslationKey, vars?: Record<string, string | number | undefined>) => string;
  setDisplayLanguage: (code: string) => void;
  setPreferredAiLanguage: (code: string) => void;
  setVoiceInputLanguage: (code: string) => void;
  setTtsLanguage: (code: string) => void;
  setUsePreferredAsDefaultAi: (value: boolean) => void;
  updateLanguageSettings: (patch: Partial<LanguagePreferencesState>) => void;
  hydrateFromProfile: (profile: UserProfile | null, uid: string | null) => void;
  resetForLogout: () => void;
}

const GUEST_STORAGE_KEY = 'vaanikhata_lang_guest';
const DICT_CACHE_PREFIX = 'vaanikhata_dict_v1_';

function getStorageKey(uid: string | null): string {
  return uid ? `vaanikhata_lang_${uid}` : GUEST_STORAGE_KEY;
}

function getDefaultPrefs(): LanguagePreferencesState {
  const detected = detectBrowserLanguage();
  return {
    displayLanguage: detected,
    preferredAiLanguage: detected,
    voiceInputLanguage: 'auto',
    ttsLanguage: 'auto',
    usePreferredAsDefaultAi: true,
  };
}

function readStoredPrefs(uid: string | null): LanguagePreferencesState | null {
  try {
    const raw = localStorage.getItem(getStorageKey(uid));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<LanguagePreferencesState>;
    const displayLanguage = normalizeLanguageCode(parsed.displayLanguage);
    const preferredAiLanguage = normalizeLanguageCode(parsed.preferredAiLanguage ?? displayLanguage);
    const voiceInputLanguage =
      parsed.voiceInputLanguage === 'auto' || !parsed.voiceInputLanguage
        ? 'auto'
        : normalizeLanguageCode(parsed.voiceInputLanguage);
    const ttsLanguage =
      parsed.ttsLanguage === 'auto' || !parsed.ttsLanguage
        ? 'auto'
        : normalizeLanguageCode(parsed.ttsLanguage);
    return {
      displayLanguage,
      preferredAiLanguage,
      voiceInputLanguage,
      ttsLanguage,
      usePreferredAsDefaultAi:
        typeof parsed.usePreferredAsDefaultAi === 'boolean' ? parsed.usePreferredAsDefaultAi : true,
    };
  } catch {
    return null;
  }
}

function writeStoredPrefs(uid: string | null, prefs: LanguagePreferencesState): void {
  try {
    localStorage.setItem(getStorageKey(uid), JSON.stringify(prefs));
  } catch {
    // ignore storage quota errors
  }
}

function loadCachedDynamicDict(code: string): Partial<TranslationDictionary> | null {
  try {
    const raw = localStorage.getItem(`${DICT_CACHE_PREFIX}${code}`);
    if (!raw) return null;
    return JSON.parse(raw) as Partial<TranslationDictionary>;
  } catch {
    return null;
  }
}

function saveCachedDynamicDict(code: string, dict: Partial<TranslationDictionary>): void {
  try {
    localStorage.setItem(`${DICT_CACHE_PREFIX}${code}`, JSON.stringify(dict));
  } catch {
    // ignore quota errors
  }
}

const I18nContext = createContext<I18nContextValue | null>(null);

export const I18nProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [prefs, setPrefs] = useState<LanguagePreferencesState>(() => {
    return readStoredPrefs(null) ?? getDefaultPrefs();
  });
  const [dictVersion, setDictVersion] = useState(0);
  const [isTranslatingLanguage, setIsTranslatingLanguage] = useState(false);

  const activeUidRef = useRef<string | null>(null);
  const inflightFetchesRef = useRef<Set<string>>(new Set());

  const ensureLanguageLoaded = useCallback(async (rawCode: string) => {
    const code = normalizeLanguageCode(rawCode);
    if (BUILTIN_DICTIONARIES[code]) return;
    if (getCachedDynamicDictionary(code)) return;

    const fromStorage = loadCachedDynamicDict(code);
    if (fromStorage) {
      setDynamicDictionary(code, fromStorage);
      setDictVersion((v) => v + 1);
      return;
    }

    if (inflightFetchesRef.current.has(code)) return;
    inflightFetchesRef.current.add(code);
    setIsTranslatingLanguage(true);
    try {
      const meta = getLanguageMeta(code);
      const res = await fetch('/api/i18n/translate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          targetLanguage: code,
          targetLanguageName: `${meta.englishName} (${meta.nativeName})`,
          dictionary: en,
        }),
      });
      if (res.ok) {
        const data = (await res.json()) as { translations?: Partial<TranslationDictionary> };
        if (data.translations && typeof data.translations === 'object') {
          setDynamicDictionary(code, data.translations);
          saveCachedDynamicDict(code, data.translations);
          setDictVersion((v) => v + 1);
        }
      }
    } catch {
      // Fallback gracefully to English until network recovers
    } finally {
      inflightFetchesRef.current.delete(code);
      if (inflightFetchesRef.current.size === 0) {
        setIsTranslatingLanguage(false);
      }
    }
  }, []);

  const languageMeta = useMemo(() => getLanguageMeta(prefs.displayLanguage), [prefs.displayLanguage]);

  // Sync <html lang="..." dir="..."> whenever display language changes
  useEffect(() => {
    if (typeof document !== 'undefined') {
      document.documentElement.lang = languageMeta.bcp47;
      document.documentElement.dir = languageMeta.dir;
    }
    void ensureLanguageLoaded(prefs.displayLanguage);
  }, [languageMeta, prefs.displayLanguage, ensureLanguageLoaded]);

  const persistPrefs = useCallback((next: LanguagePreferencesState) => {
    const uid = activeUidRef.current;
    writeStoredPrefs(uid, next);
    writeStoredPrefs(null, next);
    if (uid) {
      void updateUserLanguagePreferences(uid, {
        preferredLanguage: next.displayLanguage,
        aiResponseLanguage: next.preferredAiLanguage,
        voiceInputLanguage: next.voiceInputLanguage,
        ttsLanguage: next.ttsLanguage,
        usePreferredAiLanguage: next.usePreferredAsDefaultAi,
      }).catch((err) => {
        console.warn('Could not persist language preferences to Firestore:', err);
      });
    }
  }, []);

  const updateLanguageSettings = useCallback(
    (patch: Partial<LanguagePreferencesState>) => {
      setPrefs((prev) => {
        const next: LanguagePreferencesState = {
          displayLanguage: patch.displayLanguage ? normalizeLanguageCode(patch.displayLanguage) : prev.displayLanguage,
          preferredAiLanguage: patch.preferredAiLanguage
            ? normalizeLanguageCode(patch.preferredAiLanguage)
            : prev.preferredAiLanguage,
          voiceInputLanguage:
            patch.voiceInputLanguage === 'auto'
              ? 'auto'
              : patch.voiceInputLanguage
              ? normalizeLanguageCode(patch.voiceInputLanguage)
              : prev.voiceInputLanguage,
          ttsLanguage:
            patch.ttsLanguage === 'auto'
              ? 'auto'
              : patch.ttsLanguage
              ? normalizeLanguageCode(patch.ttsLanguage)
              : prev.ttsLanguage,
          usePreferredAsDefaultAi:
            typeof patch.usePreferredAsDefaultAi === 'boolean'
              ? patch.usePreferredAsDefaultAi
              : prev.usePreferredAsDefaultAi,
        };
        persistPrefs(next);
        return next;
      });
    },
    [persistPrefs]
  );

  const setDisplayLanguage = useCallback(
    (code: string) => {
      updateLanguageSettings({ displayLanguage: normalizeLanguageCode(code) });
    },
    [updateLanguageSettings]
  );

  const setPreferredAiLanguage = useCallback(
    (code: string) => {
      updateLanguageSettings({ preferredAiLanguage: normalizeLanguageCode(code) });
    },
    [updateLanguageSettings]
  );

  const setVoiceInputLanguage = useCallback(
    (code: string) => {
      updateLanguageSettings({
        voiceInputLanguage: code === 'auto' ? 'auto' : normalizeLanguageCode(code),
      });
    },
    [updateLanguageSettings]
  );

  const setTtsLanguage = useCallback(
    (code: string) => {
      updateLanguageSettings({
        ttsLanguage: code === 'auto' ? 'auto' : normalizeLanguageCode(code),
      });
    },
    [updateLanguageSettings]
  );

  const setUsePreferredAsDefaultAi = useCallback(
    (value: boolean) => {
      updateLanguageSettings({ usePreferredAsDefaultAi: value });
    },
    [updateLanguageSettings]
  );

  const hydrateFromProfile = useCallback((profile: UserProfile | null, uid: string | null) => {
    activeUidRef.current = uid;
    if (!uid) return;

    const storedForUser = readStoredPrefs(uid);
    const resolvedDisplay = profile?.preferredLanguage
      ? normalizeLanguageCode(profile.preferredLanguage)
      : storedForUser?.displayLanguage ?? detectBrowserLanguage();

    const resolvedAi = profile?.aiResponseLanguage
      ? normalizeLanguageCode(profile.aiResponseLanguage)
      : storedForUser?.preferredAiLanguage ?? resolvedDisplay;

    const resolvedVoiceInput =
      profile?.voiceInputLanguage === 'auto'
        ? 'auto'
        : profile?.voiceInputLanguage
        ? normalizeLanguageCode(profile.voiceInputLanguage)
        : storedForUser?.voiceInputLanguage ?? 'auto';

    const resolvedTts =
      profile?.ttsLanguage === 'auto'
        ? 'auto'
        : profile?.ttsLanguage
        ? normalizeLanguageCode(profile.ttsLanguage)
        : storedForUser?.ttsLanguage ?? 'auto';

    const resolvedUsePreferred =
      typeof profile?.usePreferredAiLanguage === 'boolean'
        ? profile.usePreferredAiLanguage
        : storedForUser?.usePreferredAsDefaultAi ?? true;

    const next: LanguagePreferencesState = {
      displayLanguage: resolvedDisplay,
      preferredAiLanguage: resolvedAi,
      voiceInputLanguage: resolvedVoiceInput,
      ttsLanguage: resolvedTts,
      usePreferredAsDefaultAi: resolvedUsePreferred,
    };
    setPrefs(next);
    writeStoredPrefs(uid, next);
    writeStoredPrefs(null, next);
  }, []);

  const resetForLogout = useCallback(() => {
    activeUidRef.current = null;
  }, []);

  const t = useCallback(
    (key: TranslationKey, vars?: Record<string, string | number | undefined>) => {
      void dictVersion;
      return translateForLanguage(prefs.displayLanguage, key, vars);
    },
    [prefs.displayLanguage, dictVersion]
  );

  const translateIn = useCallback(
    (langCode: string, key: TranslationKey, vars?: Record<string, string | number | undefined>) => {
      void dictVersion;
      return translateForLanguage(langCode, key, vars);
    },
    [dictVersion]
  );

  const value = useMemo<I18nContextValue>(
    () => ({
      ...prefs,
      languageMeta,
      isTranslatingLanguage,
      t,
      translateIn,
      setDisplayLanguage,
      setPreferredAiLanguage,
      setVoiceInputLanguage,
      setTtsLanguage,
      setUsePreferredAsDefaultAi,
      updateLanguageSettings,
      hydrateFromProfile,
      resetForLogout,
    }),
    [
      prefs,
      languageMeta,
      isTranslatingLanguage,
      t,
      translateIn,
      setDisplayLanguage,
      setPreferredAiLanguage,
      setVoiceInputLanguage,
      setTtsLanguage,
      setUsePreferredAsDefaultAi,
      updateLanguageSettings,
      hydrateFromProfile,
      resetForLogout,
    ]
  );

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
};

export function useI18n(): I18nContextValue {
  const ctx = useContext(I18nContext);
  if (!ctx) {
    throw new Error('useI18n must be used within an I18nProvider');
  }
  return ctx;
}

export { SUPPORTED_LANGUAGES, normalizeLanguageCode, getLanguageMeta };
