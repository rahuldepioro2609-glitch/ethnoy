// AUTH-1: Unified Student sign-in + connected Recovery Hub (Forgot Password + Forgot Application / OTR No.).
// Single clean login screen accepting OTR Registration Number, Email, or 10-digit Mobile Number + Password.
// "New student? Create an account" opens the unified Student OTR modal (PublicDirectApplyModal).
import React, { useEffect, useState } from 'react';
import { ArrowLeft, CheckCircle2, ChevronRight, Eye, EyeOff, FileSearch, KeyRound, LogIn, Mail, Smartphone } from 'lucide-react';
import { ApiError, apiRequest, apiRequestWithMeta } from '../api';
import { useLanguage } from '../utils/languageContext';
import { PublicDirectApplyModal } from './site/PublicDirectApplyModal';
import {
  emailOnlyVerification,
  isChallenge,
  studentGoogleSignInOption,
  studentMobileOption,
  verificationMessage,
  type OptionState,
  type ProviderStatus,
  type VerificationChallengeView,
} from '../utils/authVerification';

type Mode = 'sign-in' | 'forgot-choose' | 'forgot-request' | 'forgot-verify' | 'forgot-confirm' | 'forgot-application';

interface StudentAuthPanelProps {
  providers: ProviderStatus | null;
  /** An error passed in by the page (for example a Google redirect notice). */
  initialError: string | null;
  buttonClass: string;
  onChallenge: (challenge: VerificationChallengeView) => void;
  /** The server issued a session directly (password sign-in while mobile verification is off). */
  onSignedIn: () => void;
}

const inputClass = 'w-full rounded-lg border border-slate-300 bg-slate-50 px-4 py-3 text-sm outline-none focus:border-brand-600 focus:ring-2 focus:ring-brand-100 disabled:cursor-not-allowed disabled:opacity-60';

const Unavailable: React.FC<{ option: OptionState }> = ({ option }) => {
  const { t } = useLanguage();
  if (option.state !== 'unavailable') return null;
  return <p role="status" className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs leading-5 text-amber-900">{t(option.reason)}</p>;
};

export const StudentAuthPanel: React.FC<StudentAuthPanelProps> = ({ providers, initialError, buttonClass, onChallenge, onSignedIn }) => {
  const { t } = useLanguage();
  const [mode, setMode] = useState<Mode>('sign-in');
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  // Forgot Password state
  const [resetId, setResetId] = useState('');
  const [resetToken, setResetToken] = useState('');
  const [maskedEmail, setMaskedEmail] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showNewPassword, setShowNewPassword] = useState(false);

  // Forgot Application / OTR No. state
  const [recoveryContact, setRecoveryContact] = useState('');

  const [error, setError] = useState<string | null>(initialError);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [showOtrModal, setShowOtrModal] = useState(false);
  const siteSlug = new URLSearchParams(window.location.search).get('site')?.trim() || undefined;

  useEffect(() => { if (initialError) setError(initialError); }, [initialError]);
  useEffect(() => {
    const regParam = new URLSearchParams(window.location.search).get('reg')?.trim();
    if (regParam) setIdentifier(regParam.toUpperCase());
  }, []);

  const mobileOption = studentMobileOption(providers);
  const googleOption = studentGoogleSignInOption(providers);
  const canSubmit = mobileOption.state === 'available' && !busy;
  const emailOnly = emailOnlyVerification(providers);

  const switchMode = (next: Mode) => {
    setMode(next);
    setError(null);
    if (next !== 'sign-in') setNotice(null);
    if (next === 'forgot-application' && !recoveryContact && identifier.trim()) {
      const val = identifier.trim();
      if (val.includes('@') || /^\d{10}$/.test(val.replace(/[^0-9]/g, ''))) {
        setRecoveryContact(val);
      }
    }
    if (next === 'sign-in') {
      setPassword('');
      setResetId('');
      setResetToken('');
      setOtpCode('');
      setNewPassword('');
      setConfirmPassword('');
    }
  };

  const handleSignIn = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!canSubmit) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const value = identifier.trim();
      const digitsOnly = value.replace(/[^0-9]/g, '');
      let body: Record<string, string>;
      if (emailOnly) {
        if (value.includes('@')) {
          body = { email: value, password, role: 'candidate' };
        } else if (/^otr-/i.test(value) || /[a-z]/i.test(value) || digitsOnly.length < 10) {
          body = { loginId: value.toUpperCase(), password, role: 'candidate' };
        } else {
          body = { mobile: value, password, role: 'candidate' };
        }
      } else {
        if (/^otr-/i.test(value) || /[a-z]/i.test(value) || digitsOnly.length < 10) {
          body = { loginId: value.toUpperCase(), password, role: 'candidate' };
        } else {
          body = { mobile: value, password, role: 'candidate' };
        }
      }

      const result = await apiRequestWithMeta<Record<string, unknown>>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify(body),
      });
      if (isChallenge(result.data)) {
        setPassword('');
        onChallenge(result.data);
        return;
      }
      if (emailOnly && result.status === 200 && result.data && typeof result.data.user === 'object') {
        setPassword('');
        onSignedIn();
        return;
      }
      setError(t('The server did not start a verification. Please try again.'));
    } catch (caught) {
      setError(caught instanceof ApiError ? verificationMessage(caught.code, caught.message) : t('The request could not be completed. Please try again.'));
    } finally {
      setBusy(false);
    }
  };

  const handleForgotStart = async (event?: React.FormEvent) => {
    if (event) event.preventDefault();
    if (busy) return;
    const value = identifier.trim();
    if (value.length < 3) {
      setError(t('Enter your Registration Number, email, or mobile number.'));
      return;
    }
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const data = await apiRequest<{ resetId: string; maskedEmail: string; message?: string }>('/api/auth/password-reset/start', {
        method: 'POST',
        body: JSON.stringify({ identifier: value }),
      });
      setResetId(data.resetId);
      setResetToken('');
      setMaskedEmail(data.maskedEmail);
      setOtpCode('');
      setNewPassword('');
      setConfirmPassword('');
      setMode('forgot-verify');
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : t('Could not send password reset OTP. Please try again.'));
    } finally {
      setBusy(false);
    }
  };

  const handleForgotVerify = async (event: React.FormEvent) => {
    event.preventDefault();
    if (busy) return;
    if (!/^\d{6}$/.test(otpCode.trim())) {
      setError(t('Enter the 6-digit OTP sent to your email.'));
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const data = await apiRequest<{ ok: boolean; resetToken: string; message?: string }>('/api/auth/password-reset/verify', {
        method: 'POST',
        body: JSON.stringify({
          resetId,
          otpCode: otpCode.trim(),
        }),
      });
      setResetToken(data.resetToken);
      setNewPassword('');
      setConfirmPassword('');
      setMode('forgot-confirm');
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : t('Could not verify OTP. Please try again.'));
    } finally {
      setBusy(false);
    }
  };

  const handleForgotConfirm = async (event: React.FormEvent) => {
    event.preventDefault();
    if (busy) return;
    if (!resetToken) {
      setError(t('Please verify your OTP first.'));
      setMode('forgot-verify');
      return;
    }
    if (newPassword.length < 8) {
      setError(t('New password must be at least 8 characters.'));
      return;
    }
    if (newPassword !== confirmPassword) {
      setError(t('Passwords do not match. Please re-enter.'));
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const data = await apiRequest<{ ok: boolean; message?: string }>('/api/auth/password-reset/confirm', {
        method: 'POST',
        body: JSON.stringify({
          resetId,
          resetToken,
          newPassword,
        }),
      });
      setNotice(data.message || t('Password updated successfully. You can now sign in with your new password.'));
      setResetId('');
      setResetToken('');
      setMaskedEmail('');
      setOtpCode('');
      setNewPassword('');
      setConfirmPassword('');
      setPassword('');
      setMode('sign-in');
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : t('Could not reset password. Please try again.'));
    } finally {
      setBusy(false);
    }
  };

  const handleRecoverApplication = async (event: React.FormEvent) => {
    event.preventDefault();
    if (busy) return;
    const contact = recoveryContact.trim();
    if (contact.length < 3) {
      setError(t('Enter your registered email address or 10-digit mobile number.'));
      return;
    }
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const data = await apiRequest<{ ok: boolean; maskedEmail: string; message?: string }>('/api/auth/recover-application', {
        method: 'POST',
        body: JSON.stringify({ contact }),
      });
      setNotice(data.message || t(`Your OTR Registration Number and Application Number(s) have been sent to ${data.maskedEmail}.`));
      setMode('sign-in');
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : t('Could not recover your Registration / Application Number. Please try again.'));
    } finally {
      setBusy(false);
    }
  };

  if (mode === 'forgot-choose') {
    return (
      <>
        <button type="button" onClick={() => switchMode('sign-in')} className="mb-7 inline-flex items-center gap-1 text-xs font-semibold text-slate-500 hover:text-eltnoy-navy-800">
          <ArrowLeft className="h-3.5 w-3.5" /> {t('Back to student sign-in')}
        </button>
        <h2 className="text-2xl font-extrabold text-eltnoy-navy-800">{t('Account recovery')}</h2>
        <p className="mt-1 text-sm text-slate-500">
          {t('Select what you need help recovering to continue signing in.')}
        </p>

        <div className="mt-6 space-y-3">
          <button
            type="button"
            onClick={() => switchMode('forgot-request')}
            className="flex w-full items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-4 text-left transition hover:border-brand-500 hover:bg-brand-50/50"
          >
            <div className="flex items-start gap-3">
              <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-brand-100 text-brand-700">
                <KeyRound className="h-4 w-4" />
              </div>
              <div>
                <div className="text-sm font-bold text-slate-900">{t('Forgot Password')}</div>
                <p className="mt-0.5 text-xs text-slate-500">{t('Reset your password using a 6-digit OTP sent to your registered email.')}</p>
              </div>
            </div>
            <ChevronRight className="h-4 w-4 shrink-0 text-slate-400" />
          </button>

          <button
            type="button"
            onClick={() => switchMode('forgot-application')}
            className="flex w-full items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-4 text-left transition hover:border-brand-500 hover:bg-brand-50/50"
          >
            <div className="flex items-start gap-3">
              <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-brand-100 text-brand-700">
                <FileSearch className="h-4 w-4" />
              </div>
              <div>
                <div className="text-sm font-bold text-slate-900">{t('Forgot Application / OTR Number')}</div>
                <p className="mt-0.5 text-xs text-slate-500">{t('Get your OTR Registration Number and submitted Application Numbers on your registered email.')}</p>
              </div>
            </div>
            <ChevronRight className="h-4 w-4 shrink-0 text-slate-400" />
          </button>
        </div>
      </>
    );
  }

  if (mode === 'forgot-application') {
    return (
      <>
        <button type="button" onClick={() => switchMode('forgot-choose')} className="mb-7 inline-flex items-center gap-1 text-xs font-semibold text-slate-500 hover:text-eltnoy-navy-800">
          <ArrowLeft className="h-3.5 w-3.5" /> {t('All recovery options')}
        </button>
        <h2 className="text-2xl font-extrabold text-eltnoy-navy-800">{t('Forgot Application / OTR No.')}</h2>
        <p className="mt-1 text-sm text-slate-500">
          {t('Enter your registered email address or 10-digit mobile number. We will email your OTR Registration Number and submitted Application Numbers.')}
        </p>

        <form className="mt-6 space-y-4" onSubmit={handleRecoverApplication}>
          {error && <div role="alert" className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">{error}</div>}
          <div>
            <label htmlFor="recover-contact" className="mb-1.5 block text-sm font-semibold text-slate-700">
              {t('Registered Email or Mobile Number')}
            </label>
            <input
              id="recover-contact"
              type="text"
              autoComplete="email"
              value={recoveryContact}
              onChange={(e) => setRecoveryContact(e.target.value)}
              required
              maxLength={254}
              placeholder={t('name@email.com or 10-digit mobile')}
              className={inputClass}
            />
          </div>
          <button type="submit" disabled={busy} className={`flex w-full items-center justify-center gap-2 rounded-lg ${buttonClass} px-4 py-3 text-sm font-bold text-white transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-60`}>
            <Mail className="h-4 w-4" />
            {t(busy ? 'Sending details…' : 'Send Application & OTR No. to Email')}
          </button>
        </form>
      </>
    );
  }

  if (mode === 'forgot-request') {
    return (
      <>
        <button type="button" onClick={() => switchMode('forgot-choose')} className="mb-7 inline-flex items-center gap-1 text-xs font-semibold text-slate-500 hover:text-eltnoy-navy-800">
          <ArrowLeft className="h-3.5 w-3.5" /> {t('All recovery options')}
        </button>
        <h2 className="text-2xl font-extrabold text-eltnoy-navy-800">{t('Reset your password')}</h2>
        <p className="mt-1 text-sm text-slate-500">
          {t('Enter your OTR Registration Number, registered email, or 10-digit mobile number. We will send a 6-digit OTP to your registered email.')}
        </p>

        <form className="mt-6 space-y-4" onSubmit={handleForgotStart}>
          {error && <div role="alert" className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">{error}</div>}
          <div>
            <label htmlFor="reset-identifier" className="mb-1.5 block text-sm font-semibold text-slate-700">
              {t('Registration Number, Email, or Mobile Number')}
            </label>
            <input
              id="reset-identifier"
              type="text"
              autoComplete="username"
              value={identifier}
              onChange={(e) => setIdentifier(e.target.value)}
              required
              maxLength={254}
              placeholder={t('OTR-2026-XXXXXX / email / 10-digit mobile')}
              className={inputClass}
            />
          </div>
          <button type="submit" disabled={busy} className={`flex w-full items-center justify-center gap-2 rounded-lg ${buttonClass} px-4 py-3 text-sm font-bold text-white transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-60`}>
            <Mail className="h-4 w-4" />
            {t(busy ? 'Sending OTP…' : 'Send Reset OTP')}
          </button>
        </form>
      </>
    );
  }

  if (mode === 'forgot-verify') {
    return (
      <>
        <button type="button" onClick={() => switchMode('forgot-request')} className="mb-7 inline-flex items-center gap-1 text-xs font-semibold text-slate-500 hover:text-eltnoy-navy-800">
          <ArrowLeft className="h-3.5 w-3.5" /> {t('Change account')}
        </button>
        <h2 className="text-2xl font-extrabold text-eltnoy-navy-800">{t('Verify Email OTP')}</h2>
        <p className="mt-1 text-sm text-slate-500">
          {t('Enter the 6-digit OTP sent to')} <strong className="text-slate-800">{maskedEmail}</strong> {t('to continue.')}
        </p>

        <form className="mt-6 space-y-4" onSubmit={handleForgotVerify}>
          {error && <div role="alert" className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">{error}</div>}
          <div>
            <label htmlFor="reset-otp" className="mb-1.5 block text-sm font-semibold text-slate-700">{t('6-digit Email OTP')}</label>
            <input
              id="reset-otp"
              type="text"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              value={otpCode}
              onChange={(e) => setOtpCode(e.target.value.replace(/[^0-9]/g, '').slice(0, 6))}
              required
              placeholder="123456"
              className={`${inputClass} text-center font-mono text-base tracking-[0.35em]`}
            />
          </div>
          <button type="submit" disabled={busy || otpCode.trim().length !== 6} className={`flex w-full items-center justify-center gap-2 rounded-lg ${buttonClass} px-4 py-3 text-sm font-bold text-white transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-60`}>
            <CheckCircle2 className="h-4 w-4" />
            {t(busy ? 'Verifying OTP…' : 'Verify OTP')}
          </button>
          <div className="flex items-center justify-between pt-1 text-xs font-semibold">
            <button type="button" onClick={() => void handleForgotStart()} disabled={busy} className="text-brand-800 hover:underline disabled:opacity-50">
              {t('Resend OTP')}
            </button>
            <button type="button" onClick={() => switchMode('sign-in')} className="text-slate-500 hover:text-slate-800 hover:underline">
              {t('Back to sign-in')}
            </button>
          </div>
        </form>
      </>
    );
  }

  if (mode === 'forgot-confirm') {
    return (
      <>
        <button type="button" onClick={() => switchMode('forgot-request')} className="mb-7 inline-flex items-center gap-1 text-xs font-semibold text-slate-500 hover:text-eltnoy-navy-800">
          <ArrowLeft className="h-3.5 w-3.5" /> {t('Change account')}
        </button>
        <div className="mb-3 inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700">
          <CheckCircle2 className="h-3.5 w-3.5" /> {t('OTP verified')} ({maskedEmail})
        </div>
        <h2 className="text-2xl font-extrabold text-eltnoy-navy-800">{t('Set new password')}</h2>
        <p className="mt-1 text-sm text-slate-500">
          {t('Choose a strong new password for your student account.')}
        </p>

        <form className="mt-6 space-y-4" onSubmit={handleForgotConfirm}>
          {error && <div role="alert" className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">{error}</div>}
          <div>
            <label htmlFor="reset-new-password" className="mb-1.5 block text-sm font-semibold text-slate-700">{t('New Password')}</label>
            <div className="relative">
              <input
                id="reset-new-password"
                type={showNewPassword ? 'text' : 'password'}
                autoComplete="new-password"
                minLength={8}
                maxLength={128}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                required
                placeholder={t('At least 8 characters')}
                className={`${inputClass} pr-11`}
              />
              <button
                type="button"
                onClick={() => setShowNewPassword((v) => !v)}
                aria-label={showNewPassword ? 'Hide password' : 'Show password'}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
              >
                {showNewPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>
          <div>
            <label htmlFor="reset-confirm-password" className="mb-1.5 block text-sm font-semibold text-slate-700">{t('Confirm New Password')}</label>
            <input
              id="reset-confirm-password"
              type={showNewPassword ? 'text' : 'password'}
              autoComplete="new-password"
              minLength={8}
              maxLength={128}
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              required
              placeholder={t('Re-enter new password')}
              className={inputClass}
            />
          </div>
          <button type="submit" disabled={busy} className={`flex w-full items-center justify-center gap-2 rounded-lg ${buttonClass} px-4 py-3 text-sm font-bold text-white transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-60`}>
            <KeyRound className="h-4 w-4" />
            {t(busy ? 'Updating password…' : 'Reset Password')}
          </button>
          <div className="flex items-center justify-end pt-1 text-xs font-semibold">
            <button type="button" onClick={() => switchMode('sign-in')} className="text-slate-500 hover:text-slate-800 hover:underline">
              {t('Back to sign-in')}
            </button>
          </div>
        </form>
      </>
    );
  }

  return (
    <>
      <a href="/login" className="mb-7 inline-flex items-center gap-1 text-xs font-semibold text-slate-500 hover:text-eltnoy-navy-800">
        <ArrowLeft className="h-3.5 w-3.5" /> {t('All login options')}
      </a>
      <h2 className="text-2xl font-extrabold text-eltnoy-navy-800">{t('Student sign-in')}</h2>
      <p className="mt-1 text-sm text-slate-500">
        {t(emailOnly
          ? 'Enter your OTR Registration Number (e.g. OTR-2026-XXXXXX), Email, or Mobile Number and password.'
          : 'Enter your OTR Registration Number or Mobile Number and password. We then send a one-time code to your mobile.')}
      </p>

      <form className="mt-6 space-y-4" onSubmit={handleSignIn}>
        {notice && (
          <div role="status" className="flex items-start gap-2 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
            <span>{notice}</span>
          </div>
        )}
        {error && <div role="alert" className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">{error}</div>}
        <Unavailable option={mobileOption} />
        <div>
          <label htmlFor="student-identifier" className="mb-1.5 block text-sm font-semibold text-slate-700">
            {t(emailOnly ? 'Registration Number, Email, or Mobile Number' : 'Registration Number or Mobile Number')}
          </label>
          <input
            id="student-identifier"
            type="text"
            autoComplete="username"
            value={identifier}
            onChange={(e) => setIdentifier(e.target.value)}
            required
            maxLength={254}
            placeholder={t(emailOnly ? 'OTR-2026-XXXXXX / email / 10-digit mobile' : 'OTR-2026-XXXXXX / 10-digit mobile')}
            disabled={mobileOption.state !== 'available'}
            className={inputClass}
          />
        </div>
        <div>
          <label htmlFor="student-password" className="mb-1.5 block text-sm font-semibold text-slate-700">{t('Password')}</label>
          <div className="relative">
            <input
              id="student-password"
              type={showPassword ? 'text' : 'password'}
              autoComplete="current-password"
              maxLength={128}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              disabled={mobileOption.state !== 'available'}
              className={`${inputClass} pr-11`}
            />
            <button
              type="button"
              onClick={() => setShowPassword((v) => !v)}
              aria-label={showPassword ? 'Hide password' : 'Show password'}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
            >
              {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>
        </div>
        <button type="submit" disabled={!canSubmit} className={`flex w-full items-center justify-center gap-2 rounded-lg ${buttonClass} px-4 py-3 text-sm font-bold text-white transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-60`}>
          {emailOnly ? <LogIn className="h-4 w-4" /> : <Smartphone className="h-4 w-4" />}
          {t(busy ? 'Please wait…' : emailOnly ? 'Sign in' : 'Continue and send code')}
        </button>
      </form>

      {googleOption.state === 'available' && (
        <>
          <div className="my-5 flex items-center gap-3 text-xs font-semibold uppercase tracking-wide text-slate-400">
            <span className="h-px flex-1 bg-slate-200" />{t('or')}<span className="h-px flex-1 bg-slate-200" />
          </div>
          <div className="space-y-2">
            <a href="/api/auth/google/start" className="flex w-full items-center justify-center gap-2 rounded-lg border border-slate-300 px-4 py-3 text-sm font-bold text-slate-800 hover:bg-slate-50">
              <span aria-hidden="true" className="font-black text-[#4285F4]">G</span> {t('Continue with Google')}
            </a>
            <p className="text-xs text-slate-500">{t('For accounts that have linked Google. You will still confirm a code sent to your mobile.')}</p>
          </div>
        </>
      )}

      <div className="mt-5 space-y-3 text-center">
        <button
          type="button"
          onClick={() => switchMode('forgot-choose')}
          className="inline-flex items-center justify-center gap-1.5 text-sm font-semibold text-slate-600 transition hover:text-brand-800 hover:underline"
        >
          <KeyRound className="h-3.5 w-3.5" />
          {t('Forgot Password or Application No.?')}
        </button>
        <div className="border-t border-slate-100 pt-3 text-sm font-bold">
          <button type="button" onClick={() => setShowOtrModal(true)} className="w-full text-brand-800 hover:underline">
            {t('New student? Create an account')}
          </button>
        </div>
      </div>

      <PublicDirectApplyModal
        target={showOtrModal ? { kind: 'program', programType: 'scholarship', title: 'Student One Time Registration (OTR)' } : null}
        siteSlug={siteSlug}
        organizationName="ELTNOY Examination Portal"
        studentLoginHref="/login/candidate"
        onClose={() => setShowOtrModal(false)}
      />
    </>
  );
};
