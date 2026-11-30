import React, { useEffect, useRef, useState } from 'react';
import {
  createUserWithEmailAndPassword,
  RecaptchaVerifier,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPhoneNumber,
  signInWithPopup,
  signOut,
  updateProfile,
  type ConfirmationResult,
  type User,
} from 'firebase/auth';
import {
  AlertCircle,
  CheckCircle2,
  Eye,
  EyeOff,
  ExternalLink,
  Globe,
  KeyRound,
  Lock,
  Mail,
  Phone,
  RefreshCw,
  ShieldCheck,
  User as UserIcon,
} from 'lucide-react';
import { auth, FIREBASE_CONSOLE_AUTH_URL, googleProvider } from '../lib/firebase';
import {
  ensureUserProfile,
  isUsernameAvailable,
  normalizeUsername,
  resolveUsernameToEmail,
  setPendingSignupProfile,
} from '../lib/firestoreService';
import { BrandLogo } from './BrandLogo';
import { SUPPORTED_LANGUAGES, useI18n } from '../i18n/I18nContext';

interface AuthScreenProps {
  pendingVerificationUser: User | null;
  onVerificationComplete: () => void;
}

type AuthMode = 'login' | 'signup' | 'forgot' | 'phone' | 'verify_email';

export function AuthScreen({ pendingVerificationUser, onVerificationComplete }: AuthScreenProps) {
  const {
    t,
    displayLanguage,
    preferredAiLanguage,
    voiceInputLanguage,
    ttsLanguage,
    usePreferredAsDefaultAi,
    setDisplayLanguage,
    setPreferredAiLanguage,
  } = useI18n();

  const [mode, setMode] = useState<AuthMode>(pendingVerificationUser ? 'verify_email' : 'login');

  // Login fields
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  // Sign-up fields
  const [fullName, setFullName] = useState('');
  const [username, setUsername] = useState('');
  const [mobile, setMobile] = useState('');
  const [email, setEmail] = useState('');
  const [signupPassword, setSignupPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showSignupPass, setShowSignupPass] = useState(false);

  // Forgot password
  const [resetEmail, setResetEmail] = useState('');

  // Phone OTP
  const [phoneInput, setPhoneInput] = useState('+91');
  const [otpCode, setOtpCode] = useState('');
  const [confirmationResult, setConfirmationResult] = useState<ConfirmationResult | null>(null);
  const recaptchaContainerRef = useRef<HTMLDivElement | null>(null);
  const recaptchaVerifierRef = useRef<RecaptchaVerifier | null>(null);

  // Status
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [providerHelpUrl, setProviderHelpUrl] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  useEffect(() => {
    if (pendingVerificationUser) {
      setMode('verify_email');
    }
  }, [pendingVerificationUser]);

  const mapAuthError = (err: unknown): string => {
    const code = (err as { code?: string })?.code ?? '';
    const msg = err instanceof Error ? err.message : String(err);
    setProviderHelpUrl(null);

    if (code === 'auth/operation-not-allowed') {
      setProviderHelpUrl(FIREBASE_CONSOLE_AUTH_URL);
      return t('errProviderNotAllowed');
    }
    if (code === 'auth/invalid-credential' || code === 'auth/wrong-password' || code === 'auth/user-not-found') {
      return t('errInvalidCredentials');
    }
    if (code === 'auth/email-already-in-use') {
      return t('errEmailInUse');
    }
    if (code === 'auth/weak-password') {
      return t('errWeakPassword');
    }
    if (code === 'auth/invalid-email') {
      return t('errValidEmail');
    }
    if (code === 'auth/too-many-requests') {
      return t('errTooManyRequests');
    }
    if (code === 'auth/popup-closed-by-user') {
      return t('errPopupClosed');
    }
    if (code === 'auth/billing-not-enabled') {
      setProviderHelpUrl(FIREBASE_CONSOLE_AUTH_URL);
      return t('errPhoneBilling');
    }
    return msg || t('errAuthFailed');
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);
    setProviderHelpUrl(null);

    const rawId = identifier.trim();
    if (!rawId || !password) {
      setError(t('errEnterCredentials'));
      return;
    }

    setLoading(true);
    try {
      let loginEmail = rawId;
      if (/^\+?\d[\d\s-]{8,14}$/.test(rawId) && !rawId.includes('@')) {
        setLoading(false);
        setPhoneInput(rawId.startsWith('+') ? rawId : `+91${rawId.replace(/\D/g, '')}`);
        setMode('phone');
        setSuccessMsg(t('msgEnterOtpPhone'));
        return;
      }

      if (!rawId.includes('@')) {
        const resolved = await resolveUsernameToEmail(rawId);
        if (!resolved) {
          throw new Error(t('errUsernameNotFound'));
        }
        loginEmail = resolved;
      }

      await signInWithEmailAndPassword(auth, loginEmail, password);
    } catch (err) {
      setError(mapAuthError(err));
    } finally {
      setLoading(false);
    }
  };

  const handleSignUp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);
    setProviderHelpUrl(null);

    const cleanFullName = fullName.trim();
    const cleanUsername = normalizeUsername(username);
    const cleanMobile = mobile.trim();
    const cleanEmail = email.trim().toLowerCase();

    if (!cleanFullName) {
      setError(t('errFullNameRequired'));
      return;
    }
    if (cleanUsername.length < 3) {
      setError(t('errUsernameMin3'));
      return;
    }
    if (!cleanEmail || !cleanEmail.includes('@')) {
      setError(t('errValidEmail'));
      return;
    }
    if (signupPassword.length < 6) {
      setError(t('errPasswordMin6'));
      return;
    }
    if (signupPassword !== confirmPassword) {
      setError(t('errPasswordsMismatch'));
      return;
    }

    setLoading(true);
    try {
      const available = await isUsernameAvailable(cleanUsername);
      if (!available) {
        throw new Error(t('errUsernameTaken'));
      }

      setPendingSignupProfile({
        fullName: cleanFullName,
        username: cleanUsername,
        mobile: cleanMobile,
        email: cleanEmail,
        preferredLanguage: displayLanguage,
        aiResponseLanguage: preferredAiLanguage,
        voiceInputLanguage,
        ttsLanguage,
        usePreferredAiLanguage: usePreferredAsDefaultAi,
      });

      const cred = await createUserWithEmailAndPassword(auth, cleanEmail, signupPassword);
      await updateProfile(cred.user, { displayName: cleanFullName });
      await ensureUserProfile({
        uid: cred.user.uid,
        fullName: cleanFullName,
        username: cleanUsername,
        email: cleanEmail,
        mobile: cleanMobile,
        preferredLanguage: displayLanguage,
        aiResponseLanguage: preferredAiLanguage,
        voiceInputLanguage,
        ttsLanguage,
        usePreferredAiLanguage: usePreferredAsDefaultAi,
      });
    } catch (err) {
      setPendingSignupProfile(null);
      setError(mapAuthError(err));
    } finally {
      setLoading(false);
    }
  };

  const pendingSignupDraftRef = useRef<{
    fullName: string;
    username: string;
    mobile: string;
    email: string;
  } | null>(null);

  const handleGoogleSignIn = async () => {
    setError(null);
    setSuccessMsg(null);
    setProviderHelpUrl(null);
    setLoading(true);
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      await ensureUserProfile({
        uid: cred.user.uid,
        fullName: cred.user.displayName || t('businessOwnerDefault'),
        username: normalizeUsername(cred.user.email?.split('@')[0] || `user_${cred.user.uid.slice(0, 6)}`),
        email: cred.user.email || '',
        mobile: cred.user.phoneNumber || '',
        preferredLanguage: displayLanguage,
        aiResponseLanguage: preferredAiLanguage,
        voiceInputLanguage,
        ttsLanguage,
        usePreferredAiLanguage: usePreferredAsDefaultAi,
      });
    } catch (err) {
      setError(mapAuthError(err));
    } finally {
      setLoading(false);
    }
  };

  const handlePasswordReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);
    if (!resetEmail.trim()) {
      setError(t('authResetPlaceholder'));
      return;
    }
    setLoading(true);
    try {
      let targetEmail = resetEmail.trim();
      if (!targetEmail.includes('@')) {
        const resolved = await resolveUsernameToEmail(targetEmail);
        if (!resolved) throw new Error(t('errUsernameNotFound'));
        targetEmail = resolved;
      }
      await sendPasswordResetEmail(auth, targetEmail);
      setSuccessMsg(t('msgResetEmailSent', { email: targetEmail }));
    } catch (err) {
      setError(mapAuthError(err));
    } finally {
      setLoading(false);
    }
  };

  const handleSendOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);
    const cleaned = phoneInput.trim();
    if (!/^\+\d{10,15}$/.test(cleaned)) {
      setError(t('errPhoneFormat'));
      return;
    }
    setLoading(true);
    try {
      if (!recaptchaVerifierRef.current && recaptchaContainerRef.current) {
        recaptchaVerifierRef.current = new RecaptchaVerifier(auth, recaptchaContainerRef.current, {
          size: 'invisible',
        });
      }
      if (!recaptchaVerifierRef.current) {
        throw new Error(t('errAuthFailed'));
      }
      const result = await signInWithPhoneNumber(auth, cleaned, recaptchaVerifierRef.current);
      setConfirmationResult(result);
      setSuccessMsg(t('msgOtpSent'));
    } catch (err) {
      setError(mapAuthError(err));
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!confirmationResult) return;
    setError(null);
    setLoading(true);
    try {
      const cred = await confirmationResult.confirm(otpCode.trim());
      await ensureUserProfile({
        uid: cred.user.uid,
        fullName: cred.user.displayName || t('businessOwnerDefault'),
        username: `user_${cred.user.uid.slice(0, 8).toLowerCase()}`,
        email: cred.user.email || '',
        mobile: cred.user.phoneNumber || phoneInput.trim(),
        preferredLanguage: displayLanguage,
        aiResponseLanguage: preferredAiLanguage,
        voiceInputLanguage,
        ttsLanguage,
        usePreferredAiLanguage: usePreferredAsDefaultAi,
      });
    } catch (err) {
      setError(mapAuthError(err));
    } finally {
      setLoading(false);
    }
  };

  const handleCheckEmailVerified = async () => {
    const user = auth.currentUser;
    if (!user) return;
    setLoading(true);
    setError(null);
    try {
      await user.reload();
      await user.getIdToken(true);
      if (!user.emailVerified) {
        setError(t('authVerifyEmailDesc', { email: user.email ?? '' }));
        return;
      }
      const draft = pendingSignupDraftRef.current;
      await ensureUserProfile({
        uid: user.uid,
        fullName: draft?.fullName || user.displayName || t('businessOwnerDefault'),
        username: draft?.username || normalizeUsername(user.email?.split('@')[0] || `user_${user.uid.slice(0, 6)}`),
        email: draft?.email || user.email || '',
        mobile: draft?.mobile || user.phoneNumber || '',
        preferredLanguage: displayLanguage,
        aiResponseLanguage: preferredAiLanguage,
        voiceInputLanguage,
        ttsLanguage,
        usePreferredAiLanguage: usePreferredAsDefaultAi,
      });
      onVerificationComplete();
    } catch (err) {
      setError(mapAuthError(err));
    } finally {
      setLoading(false);
    }
  };

  const handleResendVerification = async () => {
    const user = auth.currentUser;
    if (!user) return;
    setLoading(true);
    setError(null);
    try {
      await sendEmailVerification(user);
      setSuccessMsg(t('msgVerificationResent', { email: user.email ?? '' }));
    } catch (err) {
      setError(mapAuthError(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#0B1120] text-slate-100 flex flex-col justify-between px-4 py-8 sm:py-12 relative overflow-hidden">
      {/* Subtle ambient background accents */}
      <div className="pointer-events-none absolute -top-24 -left-24 w-80 h-80 rounded-full bg-blue-600/10 blur-3xl" />
      <div className="pointer-events-none absolute -bottom-24 -right-24 w-80 h-80 rounded-full bg-emerald-600/10 blur-3xl" />

      {/* Top-Right Compact Language Selector */}
      <div className="max-w-md w-full mx-auto flex justify-end mb-2 relative z-10">
        <div className="inline-flex items-center gap-1.5 bg-[#151E32] border border-slate-700/80 rounded-full px-3 py-1.5 text-xs text-slate-200">
          <Globe className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
          <select
            aria-label={t('appDisplayLanguageLabel')}
            value={displayLanguage}
            onChange={(e) => {
              setDisplayLanguage(e.target.value);
              setPreferredAiLanguage(e.target.value);
            }}
            className="bg-transparent text-xs text-slate-100 focus:outline-none cursor-pointer"
          >
            {SUPPORTED_LANGUAGES.map((lang) => (
              <option key={lang.code} value={lang.code} className="bg-[#151E32] text-white">
                {lang.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="w-full max-w-md mx-auto my-auto relative z-10">
        {/* Top Branding */}
        <div className="flex flex-col items-center text-center mb-7">
          <BrandLogo size="lg" />
          <h1 className="mt-4 text-2xl font-extrabold tracking-tight text-white">{t('appName')}</h1>
          <p className="mt-1 text-sm text-slate-400">{t('appTagline')}</p>
        </div>

        {/* Auth Card */}
        <div className="bg-[#151E32] border border-slate-700/70 rounded-2xl p-6 sm:p-7 shadow-2xl">
          {error && (
            <div className="mb-4 rounded-xl bg-red-500/15 border border-red-500/40 p-3.5 text-xs sm:text-sm text-red-200 flex items-start gap-2.5">
              <AlertCircle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
              <div className="space-y-1.5">
                <p>{error}</p>
                {providerHelpUrl && (
                  <a
                    href={providerHelpUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-blue-300 underline font-medium"
                  >
                    Firebase Console <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                )}
              </div>
            </div>
          )}

          {successMsg && (
            <div className="mb-4 rounded-xl bg-emerald-500/15 border border-emerald-500/40 p-3.5 text-xs sm:text-sm text-emerald-200 flex items-start gap-2.5">
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
              <p>{successMsg}</p>
            </div>
          )}

          {mode === 'login' && (
            <>
              <form onSubmit={handleLogin} className="space-y-4">
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1.5">
                    {t('authIdentifierLabel')}
                  </label>
                  <div className="relative">
                    <UserIcon className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={identifier}
                      onChange={(e) => setIdentifier(e.target.value)}
                      placeholder={t('authIdentifierPlaceholder')}
                      autoComplete="username"
                      className="w-full pl-10 pr-4 py-3 rounded-xl bg-[#0F172A] border border-slate-700 text-white placeholder:text-slate-500 text-sm focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1.5">{t('authPasswordLabel')}</label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type={showPassword ? 'text' : 'password'}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder={t('authPasswordPlaceholder')}
                      autoComplete="current-password"
                      className="w-full pl-10 pr-11 py-3 rounded-xl bg-[#0F172A] border border-slate-700 text-white placeholder:text-slate-500 text-sm focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      aria-label="Toggle password visibility"
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-200 cursor-pointer"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full py-3 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] disabled:opacity-60 text-white font-semibold text-sm shadow-lg shadow-blue-900/30 transition cursor-pointer"
                >
                  {loading ? t('authLoggingIn') : t('authLoginButton')}
                </button>
              </form>

              <div className="mt-4 flex items-center justify-between text-xs">
                <button
                  type="button"
                  onClick={() => {
                    setError(null);
                    setSuccessMsg(null);
                    setMode('forgot');
                  }}
                  className="text-blue-400 hover:text-blue-300 font-medium cursor-pointer"
                >
                  {t('authForgotPassword')}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setError(null);
                    setSuccessMsg(null);
                    setMode('phone');
                  }}
                  className="text-slate-300 hover:text-white inline-flex items-center gap-1 cursor-pointer"
                >
                  <Phone className="w-3.5 h-3.5" /> {t('authMobileOtp')}
                </button>
              </div>

              <div className="my-5 flex items-center gap-3">
                <div className="h-px flex-1 bg-slate-700/80" />
                <span className="text-[11px] uppercase tracking-wider text-slate-500">{t('authOr')}</span>
                <div className="h-px flex-1 bg-slate-700/80" />
              </div>

              <button
                type="button"
                onClick={handleGoogleSignIn}
                disabled={loading}
                className="w-full py-2.5 px-4 rounded-xl bg-white hover:bg-slate-100 text-slate-900 font-semibold text-sm flex items-center justify-center gap-2.5 transition cursor-pointer"
              >
                <svg className="w-4 h-4" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    fill="#4285F4"
                    d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17z"
                  />
                  <path
                    fill="#34A853"
                    d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14z"
                  />
                  <path
                    fill="#EA4335"
                    d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96z"
                  />
                </svg>
                {t('authContinueGoogle')}
              </button>
            </>
          )}

          {mode === 'signup' && (
            <form onSubmit={handleSignUp} className="space-y-3.5">
              <h2 className="text-lg font-bold text-white mb-1">{t('authSignupTitle')}</h2>
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">{t('authFullName')}</label>
                <input
                  type="text"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder={t('authFullNamePlaceholder')}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#0F172A] border border-slate-700 text-white placeholder:text-slate-500 text-sm focus:outline-none focus:border-blue-500"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">{t('authUsername')}</label>
                  <input
                    type="text"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder={t('authUsernamePlaceholder')}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#0F172A] border border-slate-700 text-white placeholder:text-slate-500 text-sm focus:outline-none focus:border-blue-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">{t('authMobile')}</label>
                  <input
                    type="tel"
                    value={mobile}
                    onChange={(e) => setMobile(e.target.value)}
                    placeholder={t('authMobilePlaceholder')}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#0F172A] border border-slate-700 text-white placeholder:text-slate-500 text-sm focus:outline-none focus:border-blue-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">{t('authEmail')}</label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder={t('authEmailPlaceholder')}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#0F172A] border border-slate-700 text-white placeholder:text-slate-500 text-sm focus:outline-none focus:border-blue-500"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">{t('authPasswordLabel')}</label>
                <div className="relative">
                  <input
                    type={showSignupPass ? 'text' : 'password'}
                    value={signupPassword}
                    onChange={(e) => setSignupPassword(e.target.value)}
                    placeholder={t('authMin6Chars')}
                    className="w-full px-3.5 pr-10 py-2.5 rounded-xl bg-[#0F172A] border border-slate-700 text-white placeholder:text-slate-500 text-sm focus:outline-none focus:border-blue-500"
                  />
                  <button
                    type="button"
                    onClick={() => setShowSignupPass((v) => !v)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 cursor-pointer"
                  >
                    {showSignupPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">{t('authConfirmPassword')}</label>
                <input
                  type={showSignupPass ? 'text' : 'password'}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder={t('authConfirmPasswordPlaceholder')}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#0F172A] border border-slate-700 text-white placeholder:text-slate-500 text-sm focus:outline-none focus:border-blue-500"
                />
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full py-3 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] disabled:opacity-60 text-white font-semibold text-sm shadow-lg shadow-blue-900/30 transition cursor-pointer"
              >
                {loading ? t('authCreatingAccount') : t('authCreateAccountBtn')}
              </button>

              <p className="text-center text-xs text-slate-400 pt-1">
                {t('authAlreadyHaveAccount')}{' '}
                <button
                  type="button"
                  onClick={() => {
                    setError(null);
                    setSuccessMsg(null);
                    setMode('login');
                  }}
                  className="text-blue-400 hover:text-blue-300 font-semibold cursor-pointer"
                >
                  {t('authLoginLink')}
                </button>
              </p>
            </form>
          )}

          {mode === 'forgot' && (
            <form onSubmit={handlePasswordReset} className="space-y-4">
              <div className="flex items-center gap-2 text-white font-bold text-base">
                <KeyRound className="w-5 h-5 text-blue-400" />
                {t('authResetPasswordTitle')}
              </div>
              <p className="text-xs text-slate-400">{t('authResetPasswordDesc')}</p>
              <div className="relative">
                <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={resetEmail}
                  onChange={(e) => setResetEmail(e.target.value)}
                  placeholder={t('authResetPlaceholder')}
                  className="w-full pl-10 pr-4 py-3 rounded-xl bg-[#0F172A] border border-slate-700 text-white placeholder:text-slate-500 text-sm focus:outline-none focus:border-blue-500"
                />
              </div>
              <button
                type="submit"
                disabled={loading}
                className="w-full py-3 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white font-semibold text-sm cursor-pointer"
              >
                {loading ? t('authSending') : t('authSendResetLink')}
              </button>
              <button
                type="button"
                onClick={() => {
                  setError(null);
                  setSuccessMsg(null);
                  setMode('login');
                }}
                className="w-full py-2 text-xs text-slate-400 hover:text-white cursor-pointer"
              >
                {t('authBackToLogin')}
              </button>
            </form>
          )}

          {mode === 'phone' && (
            <div className="space-y-4">
              <div className="flex items-center gap-2 text-white font-bold text-base">
                <Phone className="w-5 h-5 text-emerald-400" />
                {t('authPhoneTitle')}
              </div>
              {!confirmationResult ? (
                <form onSubmit={handleSendOtp} className="space-y-3">
                  <p className="text-xs text-slate-400">{t('authPhoneDesc')}</p>
                  <input
                    type="tel"
                    value={phoneInput}
                    onChange={(e) => setPhoneInput(e.target.value)}
                    placeholder="+919876543210"
                    className="w-full px-3.5 py-3 rounded-xl bg-[#0F172A] border border-slate-700 text-white text-sm focus:outline-none focus:border-blue-500"
                  />
                  <div ref={recaptchaContainerRef} />
                  <button
                    type="submit"
                    disabled={loading}
                    className="w-full py-3 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white font-semibold text-sm cursor-pointer"
                  >
                    {loading ? t('authSendingOtp') : t('authSendOtp')}
                  </button>
                </form>
              ) : (
                <form onSubmit={handleVerifyOtp} className="space-y-3">
                  <p className="text-xs text-slate-400">{t('authEnterOtpDesc', { phone: phoneInput })}</p>
                  <input
                    type="text"
                    value={otpCode}
                    onChange={(e) => setOtpCode(e.target.value)}
                    placeholder="123456"
                    className="w-full px-3.5 py-3 rounded-xl bg-[#0F172A] border border-slate-700 text-white text-center tracking-widest text-base focus:outline-none focus:border-blue-500"
                  />
                  <button
                    type="submit"
                    disabled={loading}
                    className="w-full py-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-semibold text-sm cursor-pointer"
                  >
                    {loading ? t('authVerifying') : t('authVerifyLogin')}
                  </button>
                </form>
              )}
              <button
                type="button"
                onClick={() => {
                  setConfirmationResult(null);
                  setError(null);
                  setSuccessMsg(null);
                  setMode('login');
                }}
                className="w-full py-2 text-xs text-slate-400 hover:text-white cursor-pointer"
              >
                {t('authBackToPasswordLogin')}
              </button>
            </div>
          )}

          {mode === 'verify_email' && (
            <div className="space-y-4 text-center">
              <div className="w-12 h-12 rounded-full bg-blue-500/20 text-blue-400 flex items-center justify-center mx-auto">
                <ShieldCheck className="w-6 h-6" />
              </div>
              <h2 className="text-lg font-bold text-white">{t('authVerifyEmailTitle')}</h2>
              <p className="text-xs text-slate-300 leading-relaxed">
                {t('authVerifyEmailDesc', { email: auth.currentUser?.email ?? '' })}
              </p>
              <button
                type="button"
                onClick={handleCheckEmailVerified}
                disabled={loading}
                className="w-full py-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-semibold text-sm inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
                {t('authVerifiedContinue')}
              </button>
              <div className="flex items-center justify-between pt-2 text-xs">
                <button
                  type="button"
                  onClick={handleResendVerification}
                  disabled={loading}
                  className="text-blue-400 hover:text-blue-300 cursor-pointer"
                >
                  {t('authResendVerification')}
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    await signOut(auth);
                    setMode('login');
                  }}
                  className="text-slate-400 hover:text-white cursor-pointer"
                >
                  {t('authUseAnotherAccount')}
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Bottom Create New Account Button (Reference Image 1) */}
        {mode === 'login' && (
          <div className="mt-5">
            <button
              type="button"
              onClick={() => {
                setError(null);
                setSuccessMsg(null);
                setMode('signup');
              }}
              className="w-full py-3 rounded-xl border border-blue-500/50 text-blue-400 hover:bg-blue-500/10 font-semibold text-sm transition cursor-pointer"
            >
              {t('authCreateNewAccountBtn')}
            </button>
          </div>
        )}
      </div>

      <p className="text-center text-[11px] text-slate-500 mt-8 relative z-10">{t('authFooterNote')}</p>
    </div>
  );
}
