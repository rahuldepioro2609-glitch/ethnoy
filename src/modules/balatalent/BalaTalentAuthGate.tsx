import React, { useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  BookOpen,
  Bot,
  CheckCircle2,
  Code2,
  FolderKanban,
  Home,
  LayoutDashboard,
  Mail,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  UserCheck,
} from 'lucide-react';
import type { PortalRole } from '../../components/RolePortal';

export interface BalaTalentAuthGateProps {
  loggedInUser: { name: string; role: PortalRole; id: string } | null;
  onHome: () => void;
  onCandidateLogin: () => void;
  onOpenDashboard: () => void;
  googleErrorParam: string | null;
}

export function BalaTalentAuthGate({
  loggedInUser,
  onHome,
  onCandidateLogin,
  onOpenDashboard,
  googleErrorParam,
}: BalaTalentAuthGateProps) {
  const [step, setStep] = useState<'email' | 'otp'>('email');
  const [email, setEmail] = useState('');
  const [maskedDestination, setMaskedDestination] = useState('');
  const [otp, setOtp] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(
    googleErrorParam === 'failed'
      ? 'Google sign-in could not be completed. Please sign in with Gmail OTP below.'
      : null,
  );
  const [info, setInfo] = useState<string | null>(null);

  const handleSendOtp = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const trimmed = email.trim().toLowerCase();
    if (!trimmed || !trimmed.includes('@')) {
      setError('Please enter a valid Gmail or email address.');
      return;
    }
    setSubmitting(true);
    setError(null);
    setInfo(null);
    try {
      const res = await fetch('/api/auth/balatalent/email/start', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({ email: trimmed }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        error?: string;
        destination?: string;
      };
      if (!res.ok) {
        setError(data.error || 'Could not send OTP to this Gmail right now. Please try again.');
        return;
      }
      setMaskedDestination(data.destination || trimmed);
      setStep('otp');
      setOtp('');
      setInfo(`A 6-digit OTP has been sent to ${data.destination || trimmed}. Check your inbox (or spam folder).`);
    } catch {
      setError('Network error while sending OTP. Please check your connection and try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = otp.replace(/\D/g, '').slice(0, 6);
    if (cleaned.length !== 6) {
      setError('Please enter the 6-digit OTP sent to your Gmail.');
      return;
    }
    setSubmitting(true);
    setError(null);
    setInfo(null);
    try {
      const res = await fetch('/api/auth/balatalent/email/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({ code: cleaned }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        error?: string;
        status?: string;
        isNewAccount?: boolean;
      };
      if (!res.ok) {
        setError(data.error || 'Invalid or expired OTP. Please try again.');
        return;
      }
      // Reload into the freshly authenticated BalaTalent learner workspace.
      window.location.replace(
        data.isNewAccount ? '/balatalent/app?welcome=1' : '/balatalent/app',
      );
    } catch {
      setError('Network error while verifying OTP. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  if (loggedInUser) {
    return (
      <main className="grid min-h-screen place-items-center bg-eltnoy-surface-muted p-6">
        <section className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-8 shadow-sm">
          <div className="flex items-center gap-3">
            <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-brand-700 text-white">
              <ShieldCheck className="h-6 w-6" />
            </span>
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-brand-700">BalaTalent.ai</p>
              <h1 className="text-xl font-black text-eltnoy-navy-800">Student Sign-In Required</h1>
            </div>
          </div>
          <p className="mt-4 text-sm leading-6 text-slate-600">
            You are currently signed in as <strong>{loggedInUser.name}</strong> ({loggedInUser.role}).
            The BalaTalent.ai Learner Workspace is available for Student accounts on the Exam surface.
          </p>
          <div className="mt-6 flex flex-wrap gap-3">
            <button
              type="button"
              onClick={onOpenDashboard}
              className="inline-flex items-center gap-2 rounded-lg bg-eltnoy-navy-800 px-5 py-2.5 text-sm font-bold text-white hover:bg-eltnoy-navy-900"
            >
              <LayoutDashboard className="h-4 w-4" /> Open My Dashboard
            </button>
            <button
              type="button"
              onClick={onHome}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
            >
              <Home className="h-4 w-4" /> Back to Home
            </button>
          </div>
        </section>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-gradient-to-br from-slate-950 via-eltnoy-navy-900 to-brand-900 px-4 py-10 text-white sm:px-6 lg:flex lg:items-center lg:justify-center">
      <div className="mx-auto grid w-full max-w-5xl gap-8 lg:grid-cols-12 lg:items-center">
        {/* Left: BalaTalent.ai Brand Story & Value */}
        <section className="space-y-6 lg:col-span-7">
          <div className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-3.5 py-1.5 text-xs font-bold tracking-wide text-amber-300">
            <Sparkles className="h-3.5 w-3.5" />
            BalaTalent.ai — Powered by Eltnoy Technology
          </div>

          <div className="space-y-3">
            <h1 className="text-3xl font-black leading-tight tracking-tight sm:text-4xl lg:text-5xl">
              Learn Real Skills.{' '}
              <span className="text-amber-300">Prove Your Talent.</span>{' '}
              Launch Your Career.
            </h1>
            <p className="max-w-xl text-sm leading-6 text-slate-200 sm:text-base">
              BalaTalent.ai is your AI-powered learning, coding, and career readiness workspace — built
              for school students, college learners, and aspiring professionals across India. Practice
              hands-on skills, earn verified credentials, and grow safely at your own pace.
            </p>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="rounded-xl border border-white/10 bg-white/5 p-4 backdrop-blur-xs">
              <div className="flex items-center gap-2.5">
                <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-emerald-500/20 text-emerald-300">
                  <BookOpen className="h-4 w-4" />
                </span>
                <h2 className="text-sm font-bold text-white">Guided Learning Paths</h2>
              </div>
              <p className="mt-2 text-xs leading-5 text-slate-300">
                Structured tracks in Web Dev, Python, AI, DSA, and UI/UX with real progress tracking.
              </p>
            </div>

            <div className="rounded-xl border border-white/10 bg-white/5 p-4 backdrop-blur-xs">
              <div className="flex items-center gap-2.5">
                <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-sky-500/20 text-sky-300">
                  <Code2 className="h-4 w-4" />
                </span>
                <h2 className="text-sm font-bold text-white">Coding Practice &amp; Labs</h2>
              </div>
              <p className="mt-2 text-xs leading-5 text-slate-300">
                Solve curated coding challenges, build real projects, and prepare for technical rounds.
              </p>
            </div>

            <div className="rounded-xl border border-white/10 bg-white/5 p-4 backdrop-blur-xs">
              <div className="flex items-center gap-2.5">
                <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-violet-500/20 text-violet-300">
                  <FolderKanban className="h-4 w-4" />
                </span>
                <h2 className="text-sm font-bold text-white">Verified Skill Portfolio</h2>
              </div>
              <p className="mt-2 text-xs leading-5 text-slate-300">
                Turn completed assessments and projects into shareable, tamper-proof credentials.
              </p>
            </div>

            <div className="rounded-xl border border-white/10 bg-white/5 p-4 backdrop-blur-xs">
              <div className="flex items-center gap-2.5">
                <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-amber-500/20 text-amber-300">
                  <Bot className="h-4 w-4" />
                </span>
                <h2 className="text-sm font-bold text-white">Youth-Safe AI Mentor</h2>
              </div>
              <p className="mt-2 text-xs leading-5 text-slate-300">
                Smart study coach for all learners, with strict privacy for under-18 &amp; 18+ job readiness.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-slate-300">
            <span className="inline-flex items-center gap-1.5">
              <ShieldCheck className="h-4 w-4 text-emerald-400" /> Passwordless Gmail OTP Login
            </span>
            <span className="inline-flex items-center gap-1.5">
              <CheckCircle2 className="h-4 w-4 text-emerald-400" /> Youth-Safe Mode Built In
            </span>
          </div>
        </section>

        {/* Right: Clean Gmail OTP Login / Sign-Up Card */}
        <section
          aria-labelledby="bt-auth-heading"
          className="rounded-2xl border border-white/15 bg-white p-6 text-slate-900 shadow-2xl sm:p-8 lg:col-span-5"
        >
          <div className="flex items-center gap-3">
            <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-brand-700 text-white shadow-xs">
              <Sparkles className="h-5 w-5" />
            </span>
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wider text-brand-700">
                BalaTalent.ai
              </p>
              <h2 id="bt-auth-heading" className="text-xl font-black text-eltnoy-navy-800">
                {step === 'email' ? 'Sign In / Sign Up' : 'Verify Gmail OTP'}
              </h2>
            </div>
          </div>

          <p className="mt-3 text-xs leading-5 text-slate-600">
            {step === 'email'
              ? 'Enter your Gmail address to receive a 6-digit OTP. New learners are automatically onboarded in 1 minute.'
              : `Enter the 6-digit verification code sent to ${maskedDestination}.`}
          </p>

          {error && (
            <div
              role="alert"
              className="mt-4 flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-900"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
              <span>{error}</span>
            </div>
          )}

          {info && (
            <div
              role="status"
              className="mt-4 flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-medium text-emerald-900"
            >
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
              <span>{info}</span>
            </div>
          )}

          {step === 'email' ? (
            <form onSubmit={(e) => void handleSendOtp(e)} className="mt-5 space-y-4">
              <div>
                <label htmlFor="bt-gmail-input" className="block text-xs font-bold text-slate-700">
                  Gmail / Email Address
                </label>
                <div className="relative mt-1.5">
                  <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    id="bt-gmail-input"
                    type="email"
                    required
                    autoComplete="email"
                    autoFocus
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="yourname@gmail.com"
                    className="w-full rounded-xl border border-slate-300 bg-white py-2.5 pl-10 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-brand-600 focus:outline-none focus:ring-2 focus:ring-brand-200"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-brand-700 px-5 py-3 text-sm font-bold text-white shadow-xs transition hover:bg-brand-600 disabled:opacity-60"
              >
                {submitting ? (
                  <>
                    <RefreshCw className="h-4 w-4 animate-spin" /> Sending OTP…
                  </>
                ) : (
                  <>
                    Send 6-Digit OTP <ArrowRight className="h-4 w-4" />
                  </>
                )}
              </button>
            </form>
          ) : (
            <form onSubmit={(e) => void handleVerifyOtp(e)} className="mt-5 space-y-4">
              <div>
                <label htmlFor="bt-otp-input" className="block text-xs font-bold text-slate-700">
                  6-Digit OTP Code
                </label>
                <input
                  id="bt-otp-input"
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  autoFocus
                  maxLength={6}
                  pattern="[0-9]{6}"
                  required
                  value={otp}
                  onChange={(e) => setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  placeholder="000000"
                  className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-4 py-3 text-center text-xl font-black tracking-[0.45em] text-slate-900 placeholder:text-slate-300 focus:border-brand-600 focus:outline-none focus:ring-2 focus:ring-brand-200"
                />
              </div>

              <button
                type="submit"
                disabled={submitting || otp.length !== 6}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-brand-700 px-5 py-3 text-sm font-bold text-white shadow-xs transition hover:bg-brand-600 disabled:opacity-60"
              >
                {submitting ? (
                  <>
                    <RefreshCw className="h-4 w-4 animate-spin" /> Verifying…
                  </>
                ) : (
                  <>
                    Verify &amp; Continue <ArrowRight className="h-4 w-4" />
                  </>
                )}
              </button>

              <div className="flex items-center justify-between text-xs">
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => {
                    setStep('email');
                    setOtp('');
                    setError(null);
                    setInfo(null);
                  }}
                  className="font-semibold text-slate-600 hover:text-eltnoy-navy-800"
                >
                  Change Gmail
                </button>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => void handleSendOtp()}
                  className="font-bold text-brand-700 hover:text-brand-600"
                >
                  Resend OTP
                </button>
              </div>
            </form>
          )}

          <div className="mt-6 border-t border-slate-100 pt-4">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <button
                type="button"
                onClick={onCandidateLogin}
                className="inline-flex items-center gap-1.5 font-semibold text-slate-600 hover:text-brand-700"
              >
                <UserCheck className="h-3.5 w-3.5" /> Student ID Login
              </button>
              <button
                type="button"
                onClick={onHome}
                className="inline-flex items-center gap-1.5 font-semibold text-slate-600 hover:text-eltnoy-navy-800"
              >
                <Home className="h-3.5 w-3.5" /> Back to Home
              </button>
            </div>
          </div>
        </section>
      </div>
    </main>
  );
}
