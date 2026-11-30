import React, { useState } from 'react';
import { sendPasswordResetEmail, signOut } from 'firebase/auth';
import { ArrowLeft, Globe, KeyRound, Loader2, LogOut, Mic, Save, Sparkles, User, Volume2 } from 'lucide-react';
import { auth } from '../lib/firebase';
import { updateUserProfile } from '../lib/firestoreService';
import type { UserProfile } from '../types';
import { SUPPORTED_LANGUAGES, getLanguageMeta, useI18n } from '../i18n/I18nContext';

interface ProfilePageProps {
  profile: UserProfile | null;
  uid: string;
  onBack: () => void;
  onProfileUpdated: (updated: UserProfile) => void;
  onToast: (msg: string, type?: 'success' | 'error') => void;
}

export function ProfilePage({
  profile,
  uid,
  onBack,
  onProfileUpdated,
  onToast,
}: ProfilePageProps) {
  const {
    t,
    displayLanguage,
    preferredAiLanguage,
    voiceInputLanguage,
    ttsLanguage,
    usePreferredAsDefaultAi,
    isTranslatingLanguage,
    setDisplayLanguage,
    setPreferredAiLanguage,
    setVoiceInputLanguage,
    setTtsLanguage,
    setUsePreferredAsDefaultAi,
    resetForLogout,
  } = useI18n();

  const [fullName, setFullName] = useState(profile?.fullName || auth.currentUser?.displayName || '');
  const [username, setUsername] = useState(profile?.username || '');
  const [mobile, setMobile] = useState(profile?.mobile || auth.currentUser?.phoneNumber || '');
  const [saving, setSaving] = useState(false);

  const email = profile?.email || auth.currentUser?.email || '';

  const handleDisplayLanguageChange = (nextCode: string) => {
    setDisplayLanguage(nextCode);
    const meta = getLanguageMeta(nextCode);
    onProfileUpdated({
      uid,
      fullName: fullName.trim() || profile?.fullName || t('businessOwnerDefault'),
      username: username.trim() || profile?.username || `user_${uid.slice(0, 6)}`,
      email,
      mobile: mobile.trim(),
      preferredLanguage: nextCode,
      aiResponseLanguage: preferredAiLanguage,
      voiceInputLanguage,
      ttsLanguage,
      usePreferredAiLanguage: usePreferredAsDefaultAi,
    });
    onToast(t('toastLangUpdated', { language: meta.nativeName }));
  };

  const handlePreferredAiLanguageChange = (nextCode: string) => {
    setPreferredAiLanguage(nextCode);
    onProfileUpdated({
      uid,
      fullName: fullName.trim() || profile?.fullName || t('businessOwnerDefault'),
      username: username.trim() || profile?.username || `user_${uid.slice(0, 6)}`,
      email,
      mobile: mobile.trim(),
      preferredLanguage: displayLanguage,
      aiResponseLanguage: nextCode,
      voiceInputLanguage,
      ttsLanguage,
      usePreferredAiLanguage: usePreferredAsDefaultAi,
    });
  };

  const handleVoiceInputLanguageChange = (nextCode: string) => {
    setVoiceInputLanguage(nextCode);
    onProfileUpdated({
      uid,
      fullName: fullName.trim() || profile?.fullName || t('businessOwnerDefault'),
      username: username.trim() || profile?.username || `user_${uid.slice(0, 6)}`,
      email,
      mobile: mobile.trim(),
      preferredLanguage: displayLanguage,
      aiResponseLanguage: preferredAiLanguage,
      voiceInputLanguage: nextCode,
      ttsLanguage,
      usePreferredAiLanguage: usePreferredAsDefaultAi,
    });
  };

  const handleTtsLanguageChange = (nextCode: string) => {
    setTtsLanguage(nextCode);
    onProfileUpdated({
      uid,
      fullName: fullName.trim() || profile?.fullName || t('businessOwnerDefault'),
      username: username.trim() || profile?.username || `user_${uid.slice(0, 6)}`,
      email,
      mobile: mobile.trim(),
      preferredLanguage: displayLanguage,
      aiResponseLanguage: preferredAiLanguage,
      voiceInputLanguage,
      ttsLanguage: nextCode,
      usePreferredAiLanguage: usePreferredAsDefaultAi,
    });
  };

  const handleUsePreferredToggle = (checked: boolean) => {
    setUsePreferredAsDefaultAi(checked);
    onProfileUpdated({
      uid,
      fullName: fullName.trim() || profile?.fullName || t('businessOwnerDefault'),
      username: username.trim() || profile?.username || `user_${uid.slice(0, 6)}`,
      email,
      mobile: mobile.trim(),
      preferredLanguage: displayLanguage,
      aiResponseLanguage: preferredAiLanguage,
      voiceInputLanguage,
      ttsLanguage,
      usePreferredAiLanguage: checked,
    });
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!fullName.trim()) {
      onToast(t('errFullNameRequired'), 'error');
      return;
    }
    setSaving(true);
    try {
      const updated: UserProfile = {
        uid,
        fullName: fullName.trim(),
        username: username.trim() || `user_${uid.slice(0, 6)}`,
        email,
        mobile: mobile.trim(),
        preferredLanguage: displayLanguage,
        aiResponseLanguage: preferredAiLanguage,
        voiceInputLanguage,
        ttsLanguage,
        usePreferredAiLanguage: usePreferredAsDefaultAi,
      };
      await updateUserProfile(uid, updated);
      onProfileUpdated(updated);
      onToast(t('toastProfileLangSaved'));
    } catch (err) {
      onToast(err instanceof Error ? err.message : t('errSaveBusiness'), 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleResetPassword = async () => {
    if (!email) {
      onToast(t('errNoLinkedEmail'), 'error');
      return;
    }
    try {
      await sendPasswordResetEmail(auth, email);
      onToast(t('toastResetEmailSent', { email }));
    } catch (err) {
      onToast(err instanceof Error ? err.message : t('errAuthFailed'), 'error');
    }
  };

  const handleLogout = async () => {
    resetForLogout();
    await signOut(auth);
  };

  return (
    <div className="pb-32">
      <header className="bg-white border-b border-slate-200 px-4 py-3.5 sticky top-0 z-20">
        <div className="max-w-2xl mx-auto flex items-center gap-3">
          <button
            type="button"
            onClick={onBack}
            className="w-10 h-10 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-700 flex items-center justify-center cursor-pointer"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div>
            <h1 className="text-lg font-extrabold text-slate-900">{t('accountProfileTitle')}</h1>
            <p className="text-xs text-slate-500">{t('accountProfileSubtitle')}</p>
          </div>
        </div>
      </header>

      <main className="max-w-2xl mx-auto px-4 pt-5 space-y-4">
        <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm flex items-center gap-4">
          <div className="w-14 h-14 rounded-2xl bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
            <User className="w-7 h-7" />
          </div>
          <div className="min-w-0">
            <h2 className="font-bold text-slate-900 text-base truncate">{fullName || t('businessOwnerDefault')}</h2>
            <p className="text-xs text-slate-500 truncate">{email || mobile}</p>
            <p className="text-xs text-emerald-700 font-semibold mt-0.5">@{username || 'owner'}</p>
          </div>
        </div>

        {/* Dedicated Instant Multilingual Settings Card */}
        <section className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
                <Globe className="w-4 h-4 text-emerald-700" />
                {t('languageSettingsTitle')}
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">{t('languageSettingsSubtitle')}</p>
            </div>
            {isTranslatingLanguage && (
              <Loader2 className="w-4 h-4 text-emerald-600 animate-spin shrink-0 mt-1" />
            )}
          </div>

          {/* 1. Application Display Language (Instant Global UI Switch) */}
          <div>
            <label
              htmlFor="app-display-language"
              className="block text-xs font-bold text-slate-800 mb-1"
            >
              {t('appDisplayLanguageLabel')}
            </label>
            <select
              id="app-display-language"
              value={displayLanguage}
              onChange={(e) => handleDisplayLanguageChange(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm bg-white font-medium focus:outline-none focus:border-emerald-600"
            >
              {SUPPORTED_LANGUAGES.map((l) => (
                <option key={l.code} value={l.code}>
                  {l.label}
                </option>
              ))}
            </select>
            <p className="text-[11px] text-slate-500 mt-1">{t('appDisplayLanguageHint')}</p>
          </div>

          {/* 2. Preferred AI Response Language */}
          <div>
            <label
              htmlFor="preferred-ai-language"
              className="block text-xs font-bold text-slate-800 mb-1 flex items-center gap-1.5"
            >
              <Sparkles className="w-3.5 h-3.5 text-emerald-700" />
              {t('preferredAiLanguageLabel')}
            </label>
            <select
              id="preferred-ai-language"
              value={preferredAiLanguage}
              onChange={(e) => handlePreferredAiLanguageChange(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm bg-white focus:outline-none focus:border-emerald-600"
            >
              {SUPPORTED_LANGUAGES.map((l) => (
                <option key={l.code} value={l.code}>
                  {l.label}
                </option>
              ))}
            </select>
            <p className="text-[11px] text-slate-500 mt-1">{t('preferredAiLanguageHint')}</p>
          </div>

          {/* 3. Current Voice Input Language */}
          <div>
            <label
              htmlFor="voice-input-language"
              className="block text-xs font-bold text-slate-800 mb-1 flex items-center gap-1.5"
            >
              <Mic className="w-3.5 h-3.5 text-emerald-700" />
              {t('voiceInputLanguageLabel')}
            </label>
            <select
              id="voice-input-language"
              value={voiceInputLanguage}
              onChange={(e) => handleVoiceInputLanguageChange(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm bg-white focus:outline-none focus:border-emerald-600"
            >
              <option value="auto">{t('autoDetectLanguage')}</option>
              {SUPPORTED_LANGUAGES.map((l) => (
                <option key={l.code} value={l.code}>
                  {l.label}
                </option>
              ))}
            </select>
            <p className="text-[11px] text-slate-500 mt-1">{t('voiceInputLanguageHint')}</p>
          </div>

          {/* 4. Text-to-Speech Output Language */}
          <div>
            <label
              htmlFor="tts-output-language"
              className="block text-xs font-bold text-slate-800 mb-1 flex items-center gap-1.5"
            >
              <Volume2 className="w-3.5 h-3.5 text-emerald-700" />
              {t('ttsOutputLanguageLabel')}
            </label>
            <select
              id="tts-output-language"
              value={ttsLanguage}
              onChange={(e) => handleTtsLanguageChange(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm bg-white focus:outline-none focus:border-emerald-600"
            >
              <option value="auto">{t('matchAiResponseLanguage')}</option>
              {SUPPORTED_LANGUAGES.map((l) => (
                <option key={l.code} value={l.code}>
                  {l.label}
                </option>
              ))}
            </select>
            <p className="text-[11px] text-slate-500 mt-1">{t('ttsOutputLanguageHint')}</p>
          </div>

          {/* 5. Toggle: Use preferred language as default response language */}
          <label className="flex items-start gap-3 p-3 rounded-xl bg-slate-50 border border-slate-200 cursor-pointer">
            <input
              type="checkbox"
              checked={usePreferredAsDefaultAi}
              onChange={(e) => handleUsePreferredToggle(e.target.checked)}
              className="mt-0.5 w-4 h-4 accent-emerald-600 rounded cursor-pointer"
            />
            <div className="min-w-0">
              <p className="text-xs font-bold text-slate-800">{t('usePreferredAsDefaultAiLabel')}</p>
              <p className="text-[11px] text-slate-500 mt-0.5 leading-relaxed">
                {t('usePreferredAsDefaultAiHint')}
              </p>
            </div>
          </label>
        </section>

        <form onSubmit={handleSave} className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm space-y-3.5">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">{t('authFullName')}</label>
            <input
              type="text"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">{t('authUsername')}</label>
              <input
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">{t('authMobile')}</label>
              <input
                type="tel"
                value={mobile}
                onChange={(e) => setMobile(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={saving}
            className="w-full py-3 rounded-xl bg-[#16A34A] hover:bg-[#15803D] text-white font-bold text-sm inline-flex items-center justify-center gap-2 cursor-pointer"
          >
            <Save className="w-4 h-4" />
            {saving ? t('saving') : t('saveProfile')}
          </button>
        </form>

        <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm space-y-3">
          {email && (
            <button
              type="button"
              onClick={handleResetPassword}
              className="w-full py-2.5 rounded-xl border border-slate-300 hover:bg-slate-50 text-slate-800 font-semibold text-sm inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <KeyRound className="w-4 h-4 text-blue-600" /> {t('sendPasswordResetEmail')}
            </button>
          )}
          <button
            type="button"
            onClick={handleLogout}
            className="w-full py-3 rounded-xl bg-red-600 hover:bg-red-700 text-white font-bold text-sm inline-flex items-center justify-center gap-2 cursor-pointer"
          >
            <LogOut className="w-4 h-4" /> {t('logout')}
          </button>
        </div>
      </main>
    </div>
  );
}
