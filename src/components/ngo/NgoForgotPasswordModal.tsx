import React, { useState } from 'react';
import { CheckCircle2, KeyRound, Loader2, Mail, ShieldCheck, X } from 'lucide-react';

export interface NgoForgotPasswordModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  identifierLabel: string;
  identifierPlaceholder: string;
  startEndpoint: string;
  confirmEndpoint: string;
  extraPayload?: Record<string, string>;
  minPasswordLength?: number;
  accentColor?: 'emerald' | 'indigo' | 'amber' | 'teal';
  onSuccess?: (identifier: string) => void;
}

const ACCENT_MAP = {
  emerald: {
    header: 'from-emerald-700 to-teal-700',
    button: 'bg-emerald-600 hover:bg-emerald-700',
    ring: 'focus:ring-emerald-500 focus:border-emerald-500',
    badge: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  },
  indigo: {
    header: 'from-indigo-700 to-blue-700',
    button: 'bg-indigo-600 hover:bg-indigo-700',
    ring: 'focus:ring-indigo-500 focus:border-indigo-500',
    badge: 'bg-indigo-50 text-indigo-800 border-indigo-200',
  },
  amber: {
    header: 'from-amber-700 to-orange-700',
    button: 'bg-amber-600 hover:bg-amber-700',
    ring: 'focus:ring-amber-500 focus:border-amber-500',
    badge: 'bg-amber-50 text-amber-800 border-amber-200',
  },
  teal: {
    header: 'from-teal-700 to-cyan-700',
    button: 'bg-teal-600 hover:bg-teal-700',
    ring: 'focus:ring-teal-500 focus:border-teal-500',
    badge: 'bg-teal-50 text-teal-800 border-teal-200',
  },
} as const;

export const NgoForgotPasswordModal: React.FC<NgoForgotPasswordModalProps> = ({
  open,
  onClose,
  title,
  subtitle = 'Enter your registered ID or email to receive a 6-digit OTP and reset your password.',
  identifierLabel,
  identifierPlaceholder,
  startEndpoint,
  confirmEndpoint,
  extraPayload,
  minPasswordLength = 8,
  accentColor = 'emerald',
  onSuccess,
}) => {
  const [step, setStep] = useState<'request' | 'confirm' | 'done'>('request');
  const [identifier, setIdentifier] = useState('');
  const [resetId, setResetId] = useState('');
  const [maskedEmail, setMaskedEmail] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  if (!open) return null;

  const theme = ACCENT_MAP[accentColor];

  const resetAll = () => {
    setStep('request');
    setIdentifier('');
    setResetId('');
    setMaskedEmail('');
    setOtpCode('');
    setNewPassword('');
    setConfirmPassword('');
    setError(null);
    setInfo(null);
    setBusy(false);
  };

  const handleClose = () => {
    resetAll();
    onClose();
  };

  const handleStart = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfo(null);
    const trimmed = identifier.trim();
    if (!trimmed) {
      setError(`Please enter your ${identifierLabel.toLowerCase()}.`);
      return;
    }
    setBusy(true);
    try {
      const res = await fetch(startEndpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({ identifier: trimmed, ...(extraPayload || {}) }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || 'Could not send password reset OTP.');
      }
      setResetId(String(data.resetId || ''));
      setMaskedEmail(String(data.maskedEmail || ''));
      setInfo(data.message || 'A 6-digit OTP has been sent to your registered email address.');
      setStep('confirm');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not send OTP. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  const handleConfirm = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const cleanOtp = otpCode.replace(/\D/g, '').slice(0, 6);
    if (cleanOtp.length !== 6) {
      setError('Please enter the 6-digit OTP sent to your email.');
      return;
    }
    if (newPassword.length < minPasswordLength) {
      setError(`New password must be at least ${minPasswordLength} characters long.`);
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('New password and confirm password do not match.');
      return;
    }
    setBusy(true);
    try {
      const res = await fetch(confirmEndpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({
          resetId,
          otpCode: cleanOtp,
          newPassword,
          ...(extraPayload || {}),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || 'Could not reset password.');
      }
      setInfo(data.message || 'Password updated successfully! You can now sign in with your new password.');
      setStep('done');
      onSuccess?.(identifier.trim());
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Password reset failed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="ngo-forgot-password-title"
    >
      <div className="w-full max-w-md rounded-2xl bg-white shadow-2xl border border-slate-200 overflow-hidden">
        <div className={`bg-gradient-to-r ${theme.header} px-5 py-4 text-white flex items-start justify-between gap-3`}>
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-white/15 flex items-center justify-center shrink-0">
              <KeyRound className="w-5 h-5" />
            </div>
            <div>
              <h3 id="ngo-forgot-password-title" className="text-base font-bold leading-tight">
                {title}
              </h3>
              <p className="text-xs text-white/85 mt-0.5">{subtitle}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleClose}
            className="p-1.5 rounded-lg hover:bg-white/15 transition-colors cursor-pointer"
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          {error && (
            <div className="rounded-xl bg-rose-50 border border-rose-200 px-3.5 py-2.5 text-xs font-medium text-rose-800">
              {error}
            </div>
          )}

          {step === 'request' && (
            <form onSubmit={handleStart} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  {identifierLabel} <span className="text-rose-600">*</span>
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    required
                    value={identifier}
                    onChange={(e) => setIdentifier(e.target.value)}
                    placeholder={identifierPlaceholder}
                    className={`w-full pl-9 pr-3 py-2.5 rounded-xl border border-slate-300 text-sm text-slate-900 focus:outline-none focus:ring-2 ${theme.ring}`}
                  />
                </div>
                <p className="text-[11px] text-slate-500 mt-1.5">
                  A 6-digit verification OTP will be emailed to the email address linked with your account.
                </p>
              </div>
              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={handleClose}
                  className="px-4 py-2 rounded-xl border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold text-white shadow-sm disabled:opacity-60 cursor-pointer ${theme.button}`}
                >
                  {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Mail className="w-4 h-4" />}
                  {busy ? 'Sending OTP...' : 'Send Reset OTP'}
                </button>
              </div>
            </form>
          )}

          {step === 'confirm' && (
            <form onSubmit={handleConfirm} className="space-y-3.5">
              {info && (
                <div className={`rounded-xl border px-3.5 py-2.5 text-xs font-medium ${theme.badge}`}>
                  {info}
                  {maskedEmail && (
                    <span className="block font-bold mt-0.5">Sent to: {maskedEmail}</span>
                  )}
                </div>
              )}
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  6-Digit Email OTP <span className="text-rose-600">*</span>
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  required
                  value={otpCode}
                  onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  placeholder="Enter 6-digit OTP"
                  className={`w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm font-mono tracking-widest text-slate-900 focus:outline-none focus:ring-2 ${theme.ring}`}
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  New Password <span className="text-rose-600">*</span>
                </label>
                <input
                  type="password"
                  required
                  minLength={minPasswordLength}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder={`At least ${minPasswordLength} characters`}
                  className={`w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm text-slate-900 focus:outline-none focus:ring-2 ${theme.ring}`}
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Confirm New Password <span className="text-rose-600">*</span>
                </label>
                <input
                  type="password"
                  required
                  minLength={minPasswordLength}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Re-enter new password"
                  className={`w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm text-slate-900 focus:outline-none focus:ring-2 ${theme.ring}`}
                />
              </div>
              <div className="flex items-center justify-between gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setStep('request');
                    setError(null);
                  }}
                  className="text-xs font-semibold text-slate-600 hover:text-slate-900 underline cursor-pointer"
                >
                  Change ID / Resend OTP
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold text-white shadow-sm disabled:opacity-60 cursor-pointer ${theme.button}`}
                >
                  {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <ShieldCheck className="w-4 h-4" />}
                  {busy ? 'Updating...' : 'Reset Password'}
                </button>
              </div>
            </form>
          )}

          {step === 'done' && (
            <div className="text-center py-3 space-y-3">
              <div className="w-12 h-12 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center mx-auto">
                <CheckCircle2 className="w-7 h-7" />
              </div>
              <h4 className="text-base font-bold text-slate-900">Password Reset Successful</h4>
              <p className="text-xs text-slate-600">{info}</p>
              <button
                type="button"
                onClick={handleClose}
                className={`inline-flex items-center justify-center px-5 py-2.5 rounded-xl text-xs font-bold text-white shadow-sm cursor-pointer ${theme.button}`}
              >
                Back to Login
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
