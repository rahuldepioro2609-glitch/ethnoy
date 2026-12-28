import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  BookOpen,
  Bot,
  CheckCircle2,
  Code2,
  FolderKanban,
  Home,
  LogOut,
  Mail,
  Moon,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Sun,
} from 'lucide-react';
import type { PortalRole } from '../../components/RolePortal';

export interface BalaTalentAuthGateProps {
  loggedInUser: { name: string; role: PortalRole; id: string } | null;
  onHome: () => void;
  googleErrorParam: string | null;
}

export function BalaTalentAuthGate({
  loggedInUser,
  onHome,
  googleErrorParam,
}: BalaTalentAuthGateProps) {
  const [step, setStep] = useState<'email' | 'otp'>('email');
  const [email, setEmail] = useState('');
  const [maskedDestination, setMaskedDestination] = useState('');
  const [otp, setOtp] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [darkMode, setDarkMode] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem('balatalent:theme') !== 'light';
    } catch {
      return true;
    }
  });
  const [error, setError] = useState<string | null>(
    googleErrorParam === 'failed'
      ? 'Google sign-in could not be completed. Please sign in with Gmail OTP below.'
      : null,
  );
  const [info, setInfo] = useState<string | null>(null);

  useEffect(() => {
    try {
      window.localStorage.setItem('balatalent:theme', darkMode ? 'dark' : 'light');
    } catch {
      // Ignore storage errors
    }
  }, [darkMode]);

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
    const handleSignOut = async () => {
      try {
        await fetch('/api/auth/logout', { method: 'POST', credentials: 'same-origin' });
      } finally {
        window.location.replace('/balatalent/app');
      }
    };
    return (
      <div className={darkMode ? 'bt-mono-theme dark' : 'bt-mono-theme'}>
        <main className="grid min-h-screen place-items-center bg-[#F7F7F8] p-6 text-zinc-950 dark:bg-[#0D0E12] dark:text-zinc-100">
          <section className="w-full max-w-lg rounded-2xl border border-zinc-200 bg-white p-8 dark:border-[#2A2D36] dark:bg-[#16181D]">
            <div className="flex items-center gap-3">
              <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-zinc-950 text-white dark:bg-white dark:text-zinc-950">
                <ShieldCheck className="h-6 w-6" />
              </span>
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                  BalaTalent.ai
                </p>
                <h1 className="text-xl font-black text-zinc-950 dark:text-white">
                  Separate Learner Account Required
                </h1>
              </div>
            </div>
            <p className="mt-4 text-sm leading-6 text-zinc-600 dark:text-zinc-400">
              You are currently signed in as <strong className="text-zinc-950 dark:text-white">{loggedInUser.name}</strong> ({loggedInUser.role}).
              BalaTalent.ai is a separate workspace — please sign out and sign in with your Gmail OTP to continue.
            </p>
            <div className="mt-6 flex flex-wrap gap-3">
              <button
                type="button"
                onClick={() => void handleSignOut()}
                className="inline-flex items-center gap-2 rounded-xl bg-zinc-950 px-5 py-2.5 text-sm font-bold text-white hover:bg-zinc-800 dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-200"
              >
                <LogOut className="h-4 w-4" /> Sign Out
              </button>
              <button
                type="button"
                onClick={onHome}
                className="inline-flex items-center gap-2 rounded-xl border border-zinc-300 px-4 py-2.5 text-sm font-semibold text-zinc-700 hover:bg-zinc-100 dark:border-[#2A2D36] dark:text-zinc-300 dark:hover:bg-[#1E2028]"
              >
                <Home className="h-4 w-4" /> Back to Home
              </button>
            </div>
          </section>
        </main>
      </div>
    );
  }

  return (
    <div className={darkMode ? 'bt-mono-theme dark' : 'bt-mono-theme'}>
      <main className="min-h-screen bg-[#F7F7F8] px-4 py-8 text-zinc-950 transition-colors sm:px-6 lg:flex lg:flex-col lg:items-center lg:justify-center dark:bg-[#0D0E12] dark:text-white">
        {/* Top bar with theme switch */}
        <div className="mx-auto mb-6 flex w-full max-w-5xl items-center justify-between">
          <div className="flex items-center gap-2.5">
            <span className="grid h-8 w-8 place-items-center rounded-lg bg-zinc-950 text-white dark:bg-white dark:text-zinc-950">
              <Sparkles className="h-4 w-4" />
            </span>
            <div className="leading-tight">
              <p className="text-sm font-black tracking-tight text-zinc-950 dark:text-white">BalaTalent.ai</p>
              <p className="text-[10px] font-medium text-zinc-500 dark:text-zinc-400">A Product by Eltnoy Technology</p>
            </div>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={darkMode}
            onClick={() => setDarkMode((d) => !d)}
            aria-label={darkMode ? 'Switch to white light theme' : 'Switch to black dark theme'}
            className="relative inline-flex h-8 w-14 shrink-0 items-center rounded-full border border-zinc-300 bg-zinc-200 p-0.5 transition dark:border-[#2A2D36] dark:bg-zinc-800"
          >
            <span
              className={`grid h-6.5 w-6.5 place-items-center rounded-full bg-white text-zinc-900 shadow-xs transition-transform dark:bg-zinc-950 dark:text-white ${
                darkMode ? 'translate-x-6' : 'translate-x-0'
              }`}
            >
              {darkMode ? <Moon className="h-3.5 w-3.5" /> : <Sun className="h-3.5 w-3.5" />}
            </span>
          </button>
        </div>

        <div className="mx-auto grid w-full max-w-5xl gap-8 lg:grid-cols-12 lg:items-center">
          {/* Left: BalaTalent.ai Brand Story & Value */}
          <section className="space-y-6 lg:col-span-7">
            <div className="inline-flex items-center gap-2 rounded-full border border-zinc-200 bg-white px-3.5 py-1.5 text-xs font-semibold text-zinc-700 dark:border-[#2A2D36] dark:bg-[#16181D] dark:text-zinc-300">
              <Sparkles className="h-3.5 w-3.5" />
              BalaTalent.ai — Powered by Eltnoy Technology
            </div>

            <div className="space-y-3">
              <h1 className="text-3xl font-black leading-tight tracking-tight text-zinc-950 sm:text-4xl lg:text-5xl dark:text-white">
                Learn Real Skills. Prove Your Talent. Launch Your Career.
              </h1>
              <p className="max-w-xl text-sm leading-6 text-zinc-600 sm:text-base dark:text-zinc-400">
                BalaTalent.ai is your AI-powered learning, coding, and career readiness workspace — built
                for school students, college learners, and aspiring professionals across India. Practice
                hands-on skills, earn verified credentials, and grow safely at your own pace.
              </p>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              {[
                {
                  icon: BookOpen,
                  title: 'Guided Learning Paths',
                  desc: 'Structured tracks in Web Dev, Python, AI, DSA, and UI/UX with real progress tracking.',
                },
                {
                  icon: Code2,
                  title: 'Coding Practice & Labs',
                  desc: 'Solve curated coding challenges, build real projects, and prepare for technical rounds.',
                },
                {
                  icon: FolderKanban,
                  title: 'Verified Skill Portfolio',
                  desc: 'Turn completed assessments and projects into shareable, tamper-proof credentials.',
                },
                {
                  icon: Bot,
                  title: 'Youth-Safe AI Mentor',
                  desc: 'Smart study coach for all learners, with strict privacy for under-18 & 18+ job readiness.',
                },
              ].map((item) => {
                const Icon = item.icon;
                return (
                  <div
                    key={item.title}
                    className="rounded-xl border border-zinc-200 bg-white p-4 dark:border-[#2A2D36] dark:bg-[#16181D]"
                  >
                    <div className="flex items-center gap-2.5">
                      <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg border border-zinc-200 bg-zinc-50 text-zinc-900 dark:border-[#2A2D36] dark:bg-[#1E2028] dark:text-white">
                        <Icon className="h-4 w-4" />
                      </span>
                      <h2 className="text-sm font-bold text-zinc-950 dark:text-white">{item.title}</h2>
                    </div>
                    <p className="mt-2 text-xs leading-5 text-zinc-600 dark:text-zinc-400">{item.desc}</p>
                  </div>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-zinc-600 dark:text-zinc-400">
              <span className="inline-flex items-center gap-1.5">
                <ShieldCheck className="h-4 w-4 text-emerald-600 dark:text-emerald-400" /> Passwordless Gmail OTP Login
              </span>
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400" /> Youth-Safe Mode Built In
              </span>
            </div>
          </section>

          {/* Right: Clean Gmail OTP Login / Sign-Up Card */}
          <section
            aria-labelledby="bt-auth-heading"
            className="rounded-2xl border border-zinc-200 bg-white p-6 text-zinc-950 shadow-xl sm:p-8 lg:col-span-5 dark:border-[#2A2D36] dark:bg-[#16181D] dark:text-white"
          >
            <div className="flex items-center gap-3">
              <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-zinc-950 text-white dark:bg-white dark:text-zinc-950">
                <Sparkles className="h-5 w-5" />
              </span>
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                  BalaTalent.ai
                </p>
                <h2 id="bt-auth-heading" className="text-xl font-black text-zinc-950 dark:text-white">
                  {step === 'email' ? 'Sign In / Sign Up' : 'Verify Gmail OTP'}
                </h2>
              </div>
            </div>

            <p className="mt-3 text-xs leading-5 text-zinc-600 dark:text-zinc-400">
              {step === 'email'
                ? 'Enter your Gmail address to receive a 6-digit OTP. New learners are automatically onboarded in 1 minute.'
                : `Enter the 6-digit verification code sent to ${maskedDestination}.`}
            </p>

            {error && (
              <div
                role="alert"
                className="mt-4 flex items-start gap-2 rounded-xl border border-red-300 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-900 dark:border-red-900/50 dark:bg-red-950/40 dark:text-red-200"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600 dark:text-red-400" />
                <span>{error}</span>
              </div>
            )}

            {info && (
              <div
                role="status"
                className="mt-4 flex items-start gap-2 rounded-xl border border-emerald-300 bg-emerald-50 px-3.5 py-2.5 text-xs font-medium text-emerald-900 dark:border-emerald-900/50 dark:bg-emerald-950/40 dark:text-emerald-200"
              >
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                <span>{info}</span>
              </div>
            )}

            {step === 'email' ? (
              <form onSubmit={(e) => void handleSendOtp(e)} className="mt-5 space-y-4">
                <div>
                  <label htmlFor="bt-gmail-input" className="block text-xs font-bold text-zinc-700 dark:text-zinc-300">
                    Gmail / Email Address
                  </label>
                  <div className="relative mt-1.5">
                    <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400 dark:text-zinc-500" />
                    <input
                      id="bt-gmail-input"
                      type="email"
                      required
                      autoComplete="email"
                      autoFocus
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="yourname@gmail.com"
                      className="w-full rounded-xl border border-zinc-300 bg-white py-2.5 pl-10 pr-3 text-sm text-zinc-950 placeholder:text-zinc-400 focus:border-zinc-500 focus:outline-none dark:border-[#2A2D36] dark:bg-[#0D0E12] dark:text-white dark:placeholder:text-zinc-500"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-zinc-950 px-5 py-3 text-sm font-bold text-white transition hover:bg-zinc-800 disabled:opacity-60 dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-200"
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
                  <label htmlFor="bt-otp-input" className="block text-xs font-bold text-zinc-700 dark:text-zinc-300">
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
                    className="mt-1.5 w-full rounded-xl border border-zinc-300 bg-white px-4 py-3 text-center text-xl font-black tracking-[0.45em] text-zinc-950 placeholder:text-zinc-300 focus:border-zinc-500 focus:outline-none dark:border-[#2A2D36] dark:bg-[#0D0E12] dark:text-white dark:placeholder:text-zinc-600"
                  />
                </div>

                <button
                  type="submit"
                  disabled={submitting || otp.length !== 6}
                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-zinc-950 px-5 py-3 text-sm font-bold text-white transition hover:bg-zinc-800 disabled:opacity-60 dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-200"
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
                    className="font-semibold text-zinc-600 hover:text-zinc-950 dark:text-zinc-400 dark:hover:text-white"
                  >
                    Change Gmail
                  </button>
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => void handleSendOtp()}
                    className="font-bold text-zinc-950 hover:underline dark:text-white"
                  >
                    Resend OTP
                  </button>
                </div>
              </form>
            )}

            <div className="mt-6 border-t border-zinc-200 pt-4 dark:border-[#2A2D36]">
              <div className="flex items-center justify-end text-xs">
                <button
                  type="button"
                  onClick={onHome}
                  className="inline-flex items-center gap-1.5 font-semibold text-zinc-600 hover:text-zinc-950 dark:text-zinc-400 dark:hover:text-white"
                >
                  <Home className="h-3.5 w-3.5" /> Back to Home
                </button>
              </div>
            </div>
          </section>
        </div>
      </main>
    </div>
  );
}
