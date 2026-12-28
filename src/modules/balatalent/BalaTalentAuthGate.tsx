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
        <main className="grid min-h-screen place-items-center bg-[#F6F8FA] p-6 text-[#1F2328] dark:bg-[#0E1217] dark:text-[#F0F6FC]">
          <section className="w-full max-w-lg rounded-2xl border border-[#D0D7DE] bg-white p-8 dark:border-[#2D333B] dark:bg-[#161B22]">
            <div className="flex items-center gap-3">
              <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-[#2EB4F0] text-[#07111A]">
                <ShieldCheck className="h-6 w-6" />
              </span>
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-[#656D76] dark:text-[#8B949E]">
                  balatalent.ai
                </p>
                <h1 className="text-xl font-black text-[#1F2328] dark:text-white">
                  Separate Learner Account Required
                </h1>
              </div>
            </div>
            <p className="mt-4 text-sm leading-6 text-[#656D76] dark:text-[#8B949E]">
              You are currently signed in as <strong className="text-[#1F2328] dark:text-white">{loggedInUser.name}</strong> ({loggedInUser.role}).
              BalaTalent.ai is a separate workspace — please sign out and sign in with your Gmail OTP to continue.
            </p>
            <div className="mt-6 flex flex-wrap gap-3">
              <button
                type="button"
                onClick={() => void handleSignOut()}
                className="inline-flex items-center gap-2 rounded-xl bg-[#2EB4F0] px-5 py-2.5 text-sm font-bold text-[#07111A] hover:bg-[#49C2F7]"
              >
                <LogOut className="h-4 w-4" /> Sign Out
              </button>
              <button
                type="button"
                onClick={onHome}
                className="inline-flex items-center gap-2 rounded-xl border border-[#D0D7DE] px-4 py-2.5 text-sm font-semibold text-[#1F2328] hover:border-[#38BDF8] dark:border-[#2D333B] dark:text-[#C9D1D9]"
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
      <main className="min-h-screen bg-[#F6F8FA] px-4 py-8 text-[#1F2328] transition-colors sm:px-6 lg:flex lg:flex-col lg:items-center lg:justify-center dark:bg-[#0E1217] dark:text-[#F0F6FC]">
        {/* Top bar with SkillMeet wordmark + sky-blue theme switch */}
        <div className="mx-auto mb-6 flex w-full max-w-5xl items-center justify-between">
          <div className="flex items-center gap-2.5">
            <span className="grid h-8 w-8 place-items-center rounded-lg bg-[#2EB4F0] text-[#07111A]">
              <Sparkles className="h-4 w-4" />
            </span>
            <div className="leading-tight">
              <p className="text-base font-black tracking-tight text-[#1F2328] dark:text-white">
                balatalent<span className="text-[#0284C7] dark:text-[#38BDF8]">.ai</span>
              </p>
              <p className="text-[10px] font-medium text-[#656D76] dark:text-[#8B949E]">
                A Product by Eltnoy Technology
              </p>
            </div>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={darkMode}
            onClick={() => setDarkMode((d) => !d)}
            aria-label={darkMode ? 'Switch to light theme' : 'Switch to dark theme'}
            className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full p-0.5 transition ${
              darkMode ? 'bg-[#2EB4F0]' : 'bg-[#D0D7DE]'
            }`}
          >
            <span
              className={`grid h-6 w-6 place-items-center rounded-full bg-white text-[#1F2328] shadow-xs transition-transform ${
                darkMode ? 'translate-x-5' : 'translate-x-0'
              }`}
            >
              {darkMode ? <Moon className="h-3.5 w-3.5" /> : <Sun className="h-3.5 w-3.5" />}
            </span>
          </button>
        </div>

        <div className="mx-auto grid w-full max-w-5xl gap-8 lg:grid-cols-12 lg:items-center">
          {/* Left: BalaTalent.ai Brand Story & Value */}
          <section className="space-y-6 lg:col-span-7">
            <div className="inline-flex items-center gap-2 rounded-full border border-[#38BDF8]/40 bg-[#38BDF8]/10 px-3.5 py-1.5 text-xs font-semibold text-[#0284C7] dark:text-[#38BDF8]">
              <Sparkles className="h-3.5 w-3.5" />
              BalaTalent.ai — Skill-Matched Learning &amp; Career Workspace
            </div>

            <div className="space-y-3">
              <h1 className="text-3xl font-black leading-tight tracking-tight text-[#1F2328] sm:text-4xl lg:text-5xl dark:text-white">
                Learn Real Skills. Prove Your Talent. Launch Your Career.
              </h1>
              <p className="max-w-xl text-sm leading-6 text-[#656D76] sm:text-base dark:text-[#8B949E]">
                BalaTalent.ai is your AI-powered learning, coding, and career readiness workspace — built
                for school students, college learners, and aspiring professionals across India. Practice
                hands-on skills, earn verified credentials, and grow safely at your own pace.
              </p>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              {[
                {
                  icon: BookOpen,
                  title: 'Guided Learning Roadmaps',
                  desc: 'Structured tracks in Web Dev, Python, AI, DSA, and Competitive Exams with real progress tracking.',
                },
                {
                  icon: Code2,
                  title: 'Coding Practice & Labs',
                  desc: 'Solve curated coding challenges, build real projects, and track your 9-month coding heatmap.',
                },
                {
                  icon: FolderKanban,
                  title: 'Verified Skill Portfolio',
                  desc: 'Turn completed CBT assessments and projects into shareable, revocable credentials.',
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
                    className="rounded-2xl border border-[#D0D7DE] bg-white p-4 dark:border-[#2D333B] dark:bg-[#161B22]"
                  >
                    <div className="flex items-center gap-2.5">
                      <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg border border-[#38BDF8]/30 bg-[#38BDF8]/10 text-[#0284C7] dark:text-[#38BDF8]">
                        <Icon className="h-4 w-4" />
                      </span>
                      <h2 className="text-sm font-bold text-[#1F2328] dark:text-white">{item.title}</h2>
                    </div>
                    <p className="mt-2 text-xs leading-5 text-[#656D76] dark:text-[#8B949E]">{item.desc}</p>
                  </div>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-[#656D76] dark:text-[#8B949E]">
              <span className="inline-flex items-center gap-1.5">
                <ShieldCheck className="h-4 w-4 text-emerald-500" /> Passwordless Gmail OTP Login
              </span>
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="h-4 w-4 text-emerald-500" /> Youth-Safe Mode Built In
              </span>
            </div>
          </section>

          {/* Right: Clean Gmail OTP Login / Sign-Up Card */}
          <section
            aria-labelledby="bt-auth-heading"
            className="rounded-2xl border border-[#D0D7DE] bg-white p-6 text-[#1F2328] shadow-xl sm:p-8 lg:col-span-5 dark:border-[#2D333B] dark:bg-[#161B22] dark:text-white"
          >
            <div className="flex items-center gap-3">
              <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-[#2EB4F0] text-[#07111A]">
                <Sparkles className="h-5 w-5" />
              </span>
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wider text-[#656D76] dark:text-[#8B949E]">
                  balatalent.ai
                </p>
                <h2 id="bt-auth-heading" className="text-xl font-black text-[#1F2328] dark:text-white">
                  {step === 'email' ? 'Sign In / Sign Up' : 'Verify Gmail OTP'}
                </h2>
              </div>
            </div>

            <p className="mt-3 text-xs leading-5 text-[#656D76] dark:text-[#8B949E]">
              {step === 'email'
                ? 'Enter your Gmail address to receive a 6-digit OTP. New learners are automatically onboarded in 1 minute.'
                : `Enter the 6-digit verification code sent to ${maskedDestination}.`}
            </p>

            {error && (
              <div
                role="alert"
                className="mt-4 flex items-start gap-2 rounded-xl border border-red-400/50 bg-red-500/10 px-3.5 py-2.5 text-xs font-medium text-red-900 dark:text-red-200"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-500" />
                <span>{error}</span>
              </div>
            )}

            {info && (
              <div
                role="status"
                className="mt-4 flex items-start gap-2 rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-3.5 py-2.5 text-xs font-medium text-emerald-900 dark:text-emerald-200"
              >
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-500" />
                <span>{info}</span>
              </div>
            )}

            {step === 'email' ? (
              <form onSubmit={(e) => void handleSendOtp(e)} className="mt-5 space-y-4">
                <div>
                  <label htmlFor="bt-gmail-input" className="block text-xs font-bold text-[#1F2328] dark:text-[#C9D1D9]">
                    Gmail / Email Address
                  </label>
                  <div className="relative mt-1.5">
                    <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#656D76] dark:text-[#8B949E]" />
                    <input
                      id="bt-gmail-input"
                      type="email"
                      required
                      autoComplete="email"
                      autoFocus
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="yourname@gmail.com"
                      className="w-full rounded-xl border border-[#D0D7DE] bg-[#F6F8FA] py-2.5 pl-10 pr-3 text-sm text-[#1F2328] placeholder:text-[#656D76] focus:border-[#38BDF8] focus:outline-none dark:border-[#2D333B] dark:bg-[#0E1217] dark:text-white dark:placeholder:text-[#8B949E]"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#2EB4F0] px-5 py-3 text-sm font-bold text-[#07111A] transition hover:bg-[#49C2F7] disabled:opacity-60"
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
                  <label htmlFor="bt-otp-input" className="block text-xs font-bold text-[#1F2328] dark:text-[#C9D1D9]">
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
                    className="mt-1.5 w-full rounded-xl border border-[#D0D7DE] bg-[#F6F8FA] px-4 py-3 text-center text-xl font-black tracking-[0.45em] text-[#1F2328] placeholder:text-[#8B949E] focus:border-[#38BDF8] focus:outline-none dark:border-[#2D333B] dark:bg-[#0E1217] dark:text-white dark:placeholder:text-[#8B949E]"
                  />
                </div>

                <button
                  type="submit"
                  disabled={submitting || otp.length !== 6}
                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#2EB4F0] px-5 py-3 text-sm font-bold text-[#07111A] transition hover:bg-[#49C2F7] disabled:opacity-60"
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
                    className="font-semibold text-[#656D76] hover:text-[#1F2328] dark:text-[#8B949E] dark:hover:text-white"
                  >
                    Change Gmail
                  </button>
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => void handleSendOtp()}
                    className="font-bold text-[#0284C7] hover:underline dark:text-[#38BDF8]"
                  >
                    Resend OTP
                  </button>
                </div>
              </form>
            )}

            <div className="mt-6 border-t border-[#D0D7DE] pt-4 dark:border-[#2D333B]">
              <div className="flex items-center justify-end text-xs">
                <button
                  type="button"
                  onClick={onHome}
                  className="inline-flex items-center gap-1.5 font-semibold text-[#656D76] hover:text-[#1F2328] dark:text-[#8B949E] dark:hover:text-white"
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
