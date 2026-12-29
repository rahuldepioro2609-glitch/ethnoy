import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  BookOpen,
  Bot,
  CheckCircle2,
  Code2,
  Eye,
  EyeOff,
  FolderKanban,
  Home,
  Lock,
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
  const [authMode, setAuthMode] = useState<'otp' | 'password'>('otp');
  const [step, setStep] = useState<'email' | 'otp' | 'set_password'>('email');
  const [email, setEmail] = useState('');
  const [maskedDestination, setMaskedDestination] = useState('');
  const [otp, setOtp] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [verifiedIsNewAccount, setVerifiedIsNewAccount] = useState(false);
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

  const finishSignIn = (isNew: boolean) => {
    window.location.replace(isNew ? '/balatalent/app?welcome=1' : '/balatalent/app');
  };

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
      setVerifiedIsNewAccount(Boolean(data.isNewAccount));
      setPassword('');
      setConfirmPassword('');
      setStep('set_password');
      setInfo('OTP verified! Set a password so you can sign in directly next time without waiting for an OTP.');
    } catch {
      setError('Network error while verifying OTP. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (password.length < 8) {
      setError('Password must be at least 8 characters long.');
      return;
    }
    if (password !== confirmPassword) {
      setError('Passwords do not match. Please re-enter.');
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch('/api/auth/balatalent/email/password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({ password }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setError(data.error || 'Could not save password right now. You can still skip and continue.');
        return;
      }
      finishSignIn(verifiedIsNewAccount);
    } catch {
      setError('Network error while saving password. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const handlePasswordLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = email.trim().toLowerCase();
    if (!trimmed || !trimmed.includes('@')) {
      setError('Please enter a valid Gmail or email address.');
      return;
    }
    if (!password) {
      setError('Please enter your password.');
      return;
    }
    setSubmitting(true);
    setError(null);
    setInfo(null);
    try {
      const res = await fetch('/api/auth/balatalent/email/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({ email: trimmed, password }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setError(data.error || 'Invalid email or password. Try signing in with Gmail OTP.');
        return;
      }
      finishSignIn(false);
    } catch {
      setError('Network error while signing in. Please try again.');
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
        <main className="grid min-h-screen place-items-center bg-neutral-100 p-6 text-black dark:bg-black dark:text-white">
          <section className="w-full max-w-lg rounded-2xl border border-neutral-200 bg-white p-8 dark:border-neutral-800 dark:bg-[#0A0A0A]">
            <div className="flex items-center gap-3">
              <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-black dark:bg-white text-white dark:text-black">
                <ShieldCheck className="h-6 w-6" />
              </span>
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-neutral-600 dark:text-neutral-400">
                  balatalent.ai
                </p>
                <h1 className="text-xl font-black text-black dark:text-white">
                  Separate Learner Account Required
                </h1>
              </div>
            </div>
            <p className="mt-4 text-sm leading-6 text-neutral-600 dark:text-neutral-400">
              You are currently signed in as <strong className="text-black dark:text-white">{loggedInUser.name}</strong> ({loggedInUser.role}).
              BalaTalent.ai is a separate workspace — please sign out and sign in with your Gmail OTP or password to continue.
            </p>
            <div className="mt-6 flex flex-wrap gap-3">
              <button
                type="button"
                onClick={() => void handleSignOut()}
                className="inline-flex items-center gap-2 rounded-xl bg-black dark:bg-white px-5 py-2.5 text-sm font-bold text-white dark:text-black hover:bg-neutral-800 dark:hover:bg-neutral-200"
              >
                <LogOut className="h-4 w-4" /> Sign Out
              </button>
              <button
                type="button"
                onClick={onHome}
                className="inline-flex items-center gap-2 rounded-xl border border-neutral-200 px-4 py-2.5 text-sm font-semibold text-black hover:border-black dark:hover:border-white dark:border-neutral-800 dark:text-neutral-300"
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
      <main className="min-h-screen bg-neutral-100 px-4 py-8 text-black transition-colors sm:px-6 lg:flex lg:flex-col lg:items-center lg:justify-center dark:bg-black dark:text-white">
        {/* Top bar with monochrome wordmark + B&W theme switch */}
        <div className="mx-auto mb-6 flex w-full max-w-5xl items-center justify-between">
          <div className="flex items-center gap-2.5">
            <span className="grid h-8 w-8 place-items-center rounded-lg bg-black dark:bg-white text-white dark:text-black">
              <Sparkles className="h-4 w-4" />
            </span>
            <div className="leading-tight">
              <p className="text-base font-black tracking-tight text-black dark:text-white">
                balatalent<span className="text-black dark:text-white">.ai</span>
              </p>
              <p className="text-[10px] font-medium text-neutral-600 dark:text-neutral-400">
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
              darkMode ? 'bg-white' : 'bg-neutral-300'
            }`}
          >
            <span
              className={`grid h-6 w-6 place-items-center rounded-full bg-white text-black shadow-xs transition-transform dark:bg-black dark:text-white ${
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
            <div className="inline-flex items-center gap-2 rounded-full border border-black/25 dark:border-white/30 bg-black/5 dark:bg-white/10 px-3.5 py-1.5 text-xs font-semibold text-black dark:text-white">
              <Sparkles className="h-3.5 w-3.5" />
              BalaTalent.ai — Skill-Matched Learning &amp; Career Workspace
            </div>

            <div className="space-y-3">
              <h1 className="text-3xl font-black leading-tight tracking-tight text-black sm:text-4xl lg:text-5xl dark:text-white">
                Learn Real Skills. Prove Your Talent. Launch Your Career.
              </h1>
              <p className="max-w-xl text-sm leading-6 text-neutral-600 sm:text-base dark:text-neutral-400">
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
                  title: 'AI Career Assistant',
                  desc: 'Smart study coach, coding hints, resume tips, and interview prep powered by Gemini AI.',
                },
              ].map((item) => {
                const Icon = item.icon;
                return (
                  <div
                    key={item.title}
                    className="rounded-2xl border border-neutral-200 bg-white p-4 dark:border-neutral-800 dark:bg-[#0A0A0A]"
                  >
                    <div className="flex items-center gap-2.5">
                      <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg border border-neutral-200 dark:border-neutral-800 bg-black/5 dark:bg-white/10 text-black dark:text-white">
                        <Icon className="h-4 w-4" />
                      </span>
                      <h2 className="text-sm font-bold text-black dark:text-white">{item.title}</h2>
                    </div>
                    <p className="mt-2 text-xs leading-5 text-neutral-600 dark:text-neutral-400">{item.desc}</p>
                  </div>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-neutral-600 dark:text-neutral-400">
              <span className="inline-flex items-center gap-1.5">
                <ShieldCheck className="h-4 w-4 text-black dark:text-white" /> Gmail OTP + Optional Password Login
              </span>
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="h-4 w-4 text-black dark:text-white" /> Private &amp; Secure Workspace
              </span>
            </div>
          </section>

          {/* Right: Clean Gmail OTP / Password Login Card */}
          <section
            aria-labelledby="bt-auth-heading"
            className="rounded-2xl border border-neutral-200 bg-white p-6 text-black shadow-xl sm:p-8 lg:col-span-5 dark:border-neutral-800 dark:bg-[#0A0A0A] dark:text-white"
          >
            <div className="flex items-center gap-3">
              <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-black dark:bg-white text-white dark:text-black">
                <Sparkles className="h-5 w-5" />
              </span>
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wider text-neutral-600 dark:text-neutral-400">
                  balatalent.ai
                </p>
                <h2 id="bt-auth-heading" className="text-xl font-black text-black dark:text-white">
                  {step === 'set_password'
                    ? 'Set Your Password'
                    : authMode === 'password'
                      ? 'Sign In with Password'
                      : step === 'email'
                        ? 'Sign In / Sign Up'
                        : 'Verify Gmail OTP'}
                </h2>
              </div>
            </div>

            {/* Mode Switcher (hidden during post-OTP password setup) */}
            {step !== 'set_password' && (
              <div className="mt-4 grid grid-cols-2 gap-1 rounded-xl border border-neutral-200 bg-neutral-100 p-1 dark:border-neutral-800 dark:bg-[#141414]">
                <button
                  type="button"
                  onClick={() => {
                    setAuthMode('otp');
                    setError(null);
                    setInfo(null);
                  }}
                  className={`rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                    authMode === 'otp'
                      ? 'bg-black text-white dark:bg-white dark:text-black'
                      : 'text-neutral-600 hover:text-black dark:text-neutral-400 dark:hover:text-white'
                  }`}
                >
                  Gmail OTP
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAuthMode('password');
                    setStep('email');
                    setError(null);
                    setInfo(null);
                  }}
                  className={`rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                    authMode === 'password'
                      ? 'bg-black text-white dark:bg-white dark:text-black'
                      : 'text-neutral-600 hover:text-black dark:text-neutral-400 dark:hover:text-white'
                  }`}
                >
                  Email &amp; Password
                </button>
              </div>
            )}

            <p className="mt-3 text-xs leading-5 text-neutral-600 dark:text-neutral-400">
              {step === 'set_password'
                ? 'Choose a password (min 8 characters) to sign in faster next time, or skip to enter BalaTalent.ai right away.'
                : authMode === 'password'
                  ? 'Sign in with your Gmail address and the password you set after OTP verification.'
                  : step === 'email'
                    ? 'Enter your Gmail address to receive a 6-digit OTP. You can set a password right after verification.'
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
                className="mt-4 flex items-start gap-2 rounded-xl border border-neutral-300 dark:border-neutral-700 bg-neutral-100 dark:bg-[#141414] px-3.5 py-2.5 text-xs font-medium text-black dark:text-white"
              >
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-black dark:text-white" />
                <span>{info}</span>
              </div>
            )}

            {step === 'set_password' ? (
              <form onSubmit={(e) => void handleSetPassword(e)} className="mt-5 space-y-4">
                <div>
                  <label htmlFor="bt-new-password" className="block text-xs font-bold text-black dark:text-neutral-300">
                    New Password (min 8 characters)
                  </label>
                  <div className="relative mt-1.5">
                    <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-600 dark:text-neutral-400" />
                    <input
                      id="bt-new-password"
                      type={showPassword ? 'text' : 'password'}
                      required
                      minLength={8}
                      maxLength={128}
                      autoComplete="new-password"
                      autoFocus
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Enter a strong password"
                      className="w-full rounded-xl border border-neutral-200 bg-neutral-100 py-2.5 pl-10 pr-10 text-sm text-black placeholder:text-neutral-500 focus:border-black dark:focus:border-white focus:outline-none dark:border-neutral-800 dark:bg-black dark:text-white"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((s) => !s)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-neutral-600 hover:text-black dark:text-neutral-400 dark:hover:text-white"
                    >
                      {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>

                <div>
                  <label htmlFor="bt-confirm-password" className="block text-xs font-bold text-black dark:text-neutral-300">
                    Confirm Password
                  </label>
                  <div className="relative mt-1.5">
                    <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-600 dark:text-neutral-400" />
                    <input
                      id="bt-confirm-password"
                      type={showPassword ? 'text' : 'password'}
                      required
                      minLength={8}
                      maxLength={128}
                      autoComplete="new-password"
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Re-enter your password"
                      className="w-full rounded-xl border border-neutral-200 bg-neutral-100 py-2.5 pl-10 pr-3 text-sm text-black placeholder:text-neutral-500 focus:border-black dark:focus:border-white focus:outline-none dark:border-neutral-800 dark:bg-black dark:text-white"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={submitting || password.length < 8}
                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-black dark:bg-white px-5 py-3 text-sm font-bold text-white dark:text-black transition hover:bg-neutral-800 dark:hover:bg-neutral-200 disabled:opacity-60"
                >
                  {submitting ? (
                    <>
                      <RefreshCw className="h-4 w-4 animate-spin" /> Saving Password…
                    </>
                  ) : (
                    <>
                      Save Password &amp; Continue <ArrowRight className="h-4 w-4" />
                    </>
                  )}
                </button>

                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => finishSignIn(verifiedIsNewAccount)}
                  className="w-full rounded-xl border border-neutral-200 py-2.5 text-xs font-bold text-neutral-600 hover:border-black hover:text-black dark:border-neutral-800 dark:text-neutral-400 dark:hover:border-white dark:hover:text-white"
                >
                  Skip for Now &amp; Open Workspace
                </button>
              </form>
            ) : authMode === 'password' ? (
              <form onSubmit={(e) => void handlePasswordLogin(e)} className="mt-5 space-y-4">
                <div>
                  <label htmlFor="bt-pwd-email" className="block text-xs font-bold text-black dark:text-neutral-300">
                    Gmail / Email Address
                  </label>
                  <div className="relative mt-1.5">
                    <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-600 dark:text-neutral-400" />
                    <input
                      id="bt-pwd-email"
                      type="email"
                      required
                      autoComplete="email"
                      autoFocus
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="yourname@gmail.com"
                      className="w-full rounded-xl border border-neutral-200 bg-neutral-100 py-2.5 pl-10 pr-3 text-sm text-black placeholder:text-neutral-500 focus:border-black dark:focus:border-white focus:outline-none dark:border-neutral-800 dark:bg-black dark:text-white"
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor="bt-pwd-input" className="block text-xs font-bold text-black dark:text-neutral-300">
                    Password
                  </label>
                  <div className="relative mt-1.5">
                    <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-600 dark:text-neutral-400" />
                    <input
                      id="bt-pwd-input"
                      type={showPassword ? 'text' : 'password'}
                      required
                      autoComplete="current-password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Enter your password"
                      className="w-full rounded-xl border border-neutral-200 bg-neutral-100 py-2.5 pl-10 pr-10 text-sm text-black placeholder:text-neutral-500 focus:border-black dark:focus:border-white focus:outline-none dark:border-neutral-800 dark:bg-black dark:text-white"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((s) => !s)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-neutral-600 hover:text-black dark:text-neutral-400 dark:hover:text-white"
                    >
                      {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-black dark:bg-white px-5 py-3 text-sm font-bold text-white dark:text-black transition hover:bg-neutral-800 dark:hover:bg-neutral-200 disabled:opacity-60"
                >
                  {submitting ? (
                    <>
                      <RefreshCw className="h-4 w-4 animate-spin" /> Signing In…
                    </>
                  ) : (
                    <>
                      Sign In <ArrowRight className="h-4 w-4" />
                    </>
                  )}
                </button>

                <div className="text-center text-xs">
                  <button
                    type="button"
                    onClick={() => {
                      setAuthMode('otp');
                      setStep('email');
                      setError(null);
                      setInfo(null);
                    }}
                    className="font-semibold text-neutral-600 hover:text-black dark:text-neutral-400 dark:hover:text-white"
                  >
                    Forgot password or new user? Sign in with Gmail OTP
                  </button>
                </div>
              </form>
            ) : step === 'email' ? (
              <form onSubmit={(e) => void handleSendOtp(e)} className="mt-5 space-y-4">
                <div>
                  <label htmlFor="bt-gmail-input" className="block text-xs font-bold text-black dark:text-neutral-300">
                    Gmail / Email Address
                  </label>
                  <div className="relative mt-1.5">
                    <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-600 dark:text-neutral-400" />
                    <input
                      id="bt-gmail-input"
                      type="email"
                      required
                      autoComplete="email"
                      autoFocus
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="yourname@gmail.com"
                      className="w-full rounded-xl border border-neutral-200 bg-neutral-100 py-2.5 pl-10 pr-3 text-sm text-black placeholder:text-neutral-600 focus:border-black dark:focus:border-white focus:outline-none dark:border-neutral-800 dark:bg-black dark:text-white dark:placeholder:text-neutral-500"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-black dark:bg-white px-5 py-3 text-sm font-bold text-white dark:text-black transition hover:bg-neutral-800 dark:hover:bg-neutral-200 disabled:opacity-60"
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
                  <label htmlFor="bt-otp-input" className="block text-xs font-bold text-black dark:text-neutral-300">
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
                    className="mt-1.5 w-full rounded-xl border border-neutral-200 bg-neutral-100 px-4 py-3 text-center text-xl font-black tracking-[0.45em] text-black placeholder:text-neutral-500 focus:border-black dark:focus:border-white focus:outline-none dark:border-neutral-800 dark:bg-black dark:text-white dark:placeholder:text-neutral-500"
                  />
                </div>

                <button
                  type="submit"
                  disabled={submitting || otp.length !== 6}
                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-black dark:bg-white px-5 py-3 text-sm font-bold text-white dark:text-black transition hover:bg-neutral-800 dark:hover:bg-neutral-200 disabled:opacity-60"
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
                    className="font-semibold text-neutral-600 hover:text-black dark:text-neutral-400 dark:hover:text-white"
                  >
                    Change Gmail
                  </button>
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => void handleSendOtp()}
                    className="font-bold text-black dark:text-white hover:underline"
                  >
                    Resend OTP
                  </button>
                </div>
              </form>
            )}

            <div className="mt-6 border-t border-neutral-200 pt-4 dark:border-neutral-800">
              <div className="flex items-center justify-end text-xs">
                <button
                  type="button"
                  onClick={onHome}
                  className="inline-flex items-center gap-1.5 font-semibold text-neutral-600 hover:text-black dark:text-neutral-400 dark:hover:text-white"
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
