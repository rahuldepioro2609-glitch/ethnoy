import React, { useState } from 'react';
import { ArrowLeft, KeyRound, MailCheck } from 'lucide-react';
import { apiRequest } from '../api';
import { BrandLogo } from './BrandLogo';

export const PasswordRecoveryPage: React.FC<{ navigate: (path: string) => void }> = ({ navigate }) => {
  const params = new URLSearchParams(window.location.search);
  const role = params.get('role') === 'center' ? 'center' : 'candidate';
  const accent = role === 'candidate'
    ? {
      icon: 'bg-purple-50 text-purple-700',
      message: 'border-purple-200 bg-purple-50 text-purple-800',
      field: 'focus:border-purple-600 focus:ring-purple-100',
      button: 'bg-purple-700',
    }
    : {
      icon: 'bg-emerald-50 text-emerald-700',
      message: 'border-emerald-200 bg-emerald-50 text-emerald-800',
      field: 'focus:border-emerald-600 focus:ring-emerald-100',
      button: 'bg-emerald-700',
    };
  const token = params.get('token')?.trim() || '';
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const requestReset = async (event: React.FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      await apiRequest('/api/auth/password/forgot', {
        method: 'POST',
        body: JSON.stringify({ email: email.trim(), role }),
      });
      setMessage('If an account exists for this email, password reset instructions have been sent.');
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Password recovery could not be started. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  const resetPassword = async (event: React.FormEvent) => {
    event.preventDefault();
    if (password !== confirmPassword) {
      setError('New passwords do not match.');
      return;
    }
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      await apiRequest('/api/auth/password/reset', {
        method: 'POST',
        body: JSON.stringify({ token, password, role }),
      });
      setMessage('Password reset successfully. You can now sign in with the new password.');
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'The password could not be reset.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className={`min-h-screen px-4 py-8 sm:py-12 ${role === 'candidate' ? 'bg-[#F7F6F1]' : 'bg-[#EEF6F1]'}`}>
      <div className="mx-auto max-w-md rounded-2xl border border-slate-200 bg-white shadow-xl">
        <header className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <BrandLogo />
          <button type="button" onClick={() => navigate(role === 'center' ? '/login/center' : '/login/candidate')} className="inline-flex items-center gap-1 text-xs font-bold text-slate-500 hover:text-[#2A1B6B]">
            <ArrowLeft className="h-3.5 w-3.5" /> Back
          </button>
        </header>
        <div className="p-6 sm:p-8">
          <div className={`inline-flex rounded-xl p-3 ${accent.icon}`}>{token ? <KeyRound className="h-6 w-6" /> : <MailCheck className="h-6 w-6" />}</div>
          <h1 className="mt-5 text-2xl font-black text-[#2A1B6B]">{token ? 'Set new password' : 'Forgot password?'}</h1>
          <p className="mt-2 text-sm leading-6 text-slate-600">
            {token ? 'Choose a strong password for your account.' : `Enter the email address linked to your ${role === 'center' ? 'institute' : 'student'} account.`}
          </p>

          {error && <div role="alert" className="mt-5 rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">{error}</div>}
          {message && <div role="status" className={`mt-5 rounded-lg border p-3 text-sm ${accent.message}`}>{message}</div>}

          {token ? (
            <form className="mt-6 space-y-4" onSubmit={resetPassword}>
              <div>
                <label htmlFor="new-password" className="mb-1.5 block text-sm font-semibold text-slate-700">New password</label>
                <input id="new-password" type="password" autoComplete="new-password" required minLength={12} maxLength={128} value={password} onChange={(event) => setPassword(event.target.value)} className={`w-full rounded-lg border border-slate-300 bg-slate-50 px-4 py-3 text-sm outline-none ${accent.field}`} />
              </div>
              <div>
                <label htmlFor="confirm-password" className="mb-1.5 block text-sm font-semibold text-slate-700">Confirm password</label>
                <input id="confirm-password" type="password" autoComplete="new-password" required minLength={12} maxLength={128} value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} className={`w-full rounded-lg border border-slate-300 bg-slate-50 px-4 py-3 text-sm outline-none ${accent.field}`} />
              </div>
              <button type="submit" disabled={busy} className={`w-full rounded-lg px-4 py-3 text-sm font-bold text-white disabled:opacity-60 ${accent.button}`}>{busy ? 'Please wait...' : 'Reset password'}</button>
            </form>
          ) : (
            <form className="mt-6 space-y-4" onSubmit={requestReset}>
              <div>
                <label htmlFor="recovery-email" className="mb-1.5 block text-sm font-semibold text-slate-700">Email address</label>
                <input id="recovery-email" type="email" autoComplete="email" required maxLength={254} value={email} onChange={(event) => setEmail(event.target.value)} placeholder="name@example.com" className={`w-full rounded-lg border border-slate-300 bg-slate-50 px-4 py-3 text-sm outline-none ${accent.field}`} />
              </div>
              <button type="submit" disabled={busy || !email.trim()} className={`w-full rounded-lg px-4 py-3 text-sm font-bold text-white disabled:cursor-not-allowed disabled:opacity-60 ${accent.button}`}>{busy ? 'Please wait...' : 'Send reset link'}</button>
            </form>
          )}
        </div>
      </div>
    </main>
  );
};
