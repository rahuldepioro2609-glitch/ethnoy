import React, { useEffect, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Eye,
  EyeOff,
  GraduationCap,
  HelpCircle,
  KeyRound,
  Lock,
  Mail,
  Pause,
  Play,
  ShieldCheck,
  UserCheck,
} from 'lucide-react';
import type { PortalBannerItem, PortalBranding } from './types';

export interface WhiteLabelLoginViewProps {
  branding: PortalBranding;
  banners?: PortalBannerItem[];
  onSubmitCredentials: (payload: {
    role: 'student' | 'lecturer';
    mode: 'password' | 'otp';
    identifier: string;
    secret: string;
    rememberMe: boolean;
  }) => Promise<void>;
  onRequestEmailOtp?: (email: string, role: 'student' | 'lecturer') => Promise<void>;
  onForgotPassword?: (identifier: string, role: 'student' | 'lecturer') => void;
}

export const WhiteLabelLoginView: React.FC<WhiteLabelLoginViewProps> = ({
  branding,
  banners = [],
  onSubmitCredentials,
  onRequestEmailOtp,
  onForgotPassword,
}) => {
  const [role, setRole] = useState<'student' | 'lecturer'>('student');
  const [mode, setMode] = useState<'password' | 'otp'>('password');
  const [identifier, setIdentifier] = useState('');
  const [secret, setSecret] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [otpSent, setOtpSent] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [sendingOtp, setSendingOtp] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const [bannerIndex, setBannerIndex] = useState(0);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    if (banners.length <= 1 || paused) return;
    const reduced = typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced) return;
    const id = window.setInterval(() => {
      setBannerIndex((i) => (i + 1) % banners.length);
    }, 5000);
    return () => window.clearInterval(id);
  }, [banners.length, paused]);

  const activeBanner = banners[bannerIndex] ?? null;

  const handleSendOtp = async () => {
    setError(null);
    setMessage(null);
    const trimmed = identifier.trim();
    if (!trimmed.includes('@')) {
      setError('Enter your registered email address to receive the login OTP.');
      return;
    }
    setSendingOtp(true);
    try {
      if (onRequestEmailOtp) {
        await onRequestEmailOtp(trimmed, role);
      } else {
        const res = await fetch('/api/public/mcq-studio/student/request-otp', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email: trimmed }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.error || 'Could not send email OTP.');
      }
      setOtpSent(true);
      setMessage('A 6-digit verification code has been sent to your email.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to send OTP right now.');
    } finally {
      setSendingOtp(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setMessage(null);
    if (!identifier.trim()) {
      setError(
        role === 'student'
          ? 'Enter your Student ID, mobile number, or email.'
          : 'Enter your Lecturer ID, mobile number, or email.',
      );
      return;
    }
    if (!secret.trim()) {
      setError(mode === 'password' ? 'Enter your password.' : 'Enter the 6-digit email OTP.');
      return;
    }
    setSubmitting(true);
    try {
      await onSubmitCredentials({
        role,
        mode,
        identifier: identifier.trim(),
        secret: secret.trim(),
        rememberMe,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sign-in failed. Please check your details.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="flex min-h-screen w-full flex-col lg:flex-row"
      style={
        {
          '--wl-navy': branding.colors.navy,
          '--wl-primary': branding.colors.primary,
          '--wl-accent': branding.colors.accent,
        } as React.CSSProperties
      }
    >
      {/* Left Academy Carousel Panel */}
      <div className="relative flex flex-col justify-between overflow-hidden bg-[var(--wl-navy)] p-8 text-white lg:w-7/12 lg:p-12">
        <div className="flex items-center gap-3">
          {branding.logoUrl ? (
            <img
              src={branding.logoUrl}
              alt={`${branding.instituteName} logo`}
              className="h-12 w-12 rounded-xl bg-white object-contain p-1"
            />
          ) : (
            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-white/10 text-[var(--wl-accent)] ring-1 ring-white/20">
              <GraduationCap className="h-7 w-7" />
            </div>
          )}
          <div>
            <div className="text-lg font-extrabold leading-tight">{branding.instituteName}</div>
            <div className="text-xs text-blue-200">{branding.tagline}</div>
          </div>
        </div>

        <div className="my-10 space-y-4">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-xs font-semibold text-[var(--wl-accent)]">
            <ShieldCheck className="h-4 w-4" /> Official Learning Portal
          </span>
          <h1 className="max-w-xl text-3xl font-extrabold leading-tight sm:text-4xl">
            {activeBanner?.title || `Welcome to ${branding.instituteName}`}
          </h1>
          <p className="max-w-lg text-sm text-blue-100">
            {activeBanner?.subtitle ||
              'Sign in to access enrolled courses, live classes, interactive MCQ sessions, test series, PDF library, and verified certificates.'}
          </p>
          {activeBanner?.desktopImageUrl && (
            <img
              src={activeBanner.desktopImageUrl}
              alt={activeBanner.title}
              className="mt-4 h-48 w-full max-w-lg rounded-2xl object-cover shadow-lg ring-1 ring-white/15"
            />
          )}

          {banners.length > 1 && (
            <div className="flex items-center gap-3 pt-2">
              <button
                type="button"
                onClick={() => setBannerIndex((i) => (i - 1 + banners.length) % banners.length)}
                aria-label="Previous announcement"
                className="rounded-full bg-white/15 p-2 hover:bg-white/25"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => setPaused((p) => !p)}
                aria-label={paused ? 'Resume banner rotation' : 'Pause banner rotation'}
                className="rounded-full bg-white/15 p-2 hover:bg-white/25"
              >
                {paused ? <Play className="h-4 w-4" /> : <Pause className="h-4 w-4" />}
              </button>
              <button
                type="button"
                onClick={() => setBannerIndex((i) => (i + 1) % banners.length)}
                aria-label="Next announcement"
                className="rounded-full bg-white/15 p-2 hover:bg-white/25"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
              <div className="ml-2 flex gap-1.5">
                {banners.map((b, idx) => (
                  <button
                    key={b.id}
                    type="button"
                    aria-label={`View slide ${idx + 1}`}
                    onClick={() => setBannerIndex(idx)}
                    className={`h-2 rounded-full transition-all ${idx === bannerIndex ? 'w-6 bg-white' : 'w-2 bg-white/40'}`}
                  />
                ))}
              </div>
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-4 text-xs text-blue-200">
          <span>{branding.footerText || `© ${new Date().getFullYear()} ${branding.instituteName}`}</span>
          {branding.supportEmail && <span>{branding.supportEmail}</span>}
          {branding.supportPhone && <span>{branding.supportPhone}</span>}
        </div>
      </div>

      {/* Right Login Card */}
      <div className="flex flex-1 items-center justify-center bg-[#F5F7FC] p-6 lg:w-5/12 lg:p-12">
        <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-7 shadow-sm">
          <h2 className="text-2xl font-extrabold text-slate-900">Sign In</h2>
          <p className="mt-1 text-sm text-slate-500">
            Access your {branding.shortName || branding.instituteName} account securely.
          </p>

          {/* Role Tabs */}
          <div className="mt-5 grid grid-cols-2 gap-1 rounded-xl bg-slate-100 p-1">
            <button
              type="button"
              onClick={() => {
                setRole('student');
                setError(null);
              }}
              className={`flex items-center justify-center gap-2 rounded-lg py-2 text-xs font-bold transition ${
                role === 'student' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
              }`}
            >
              <GraduationCap className="h-4 w-4" /> Student Login
            </button>
            <button
              type="button"
              onClick={() => {
                setRole('lecturer');
                setError(null);
              }}
              className={`flex items-center justify-center gap-2 rounded-lg py-2 text-xs font-bold transition ${
                role === 'lecturer' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
              }`}
            >
              <UserCheck className="h-4 w-4" /> Lecturer Login
            </button>
          </div>

          {/* Auth Mode Toggle */}
          <div className="mt-4 flex gap-3 border-b border-slate-100 pb-3 text-xs font-semibold">
            <button
              type="button"
              onClick={() => {
                setMode('password');
                setSecret('');
                setError(null);
              }}
              className={mode === 'password' ? 'text-[var(--wl-primary)] underline underline-offset-8' : 'text-slate-500'}
            >
              Password Login
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('otp');
                setSecret('');
                setOtpSent(false);
                setError(null);
              }}
              className={mode === 'otp' ? 'text-[var(--wl-primary)] underline underline-offset-8' : 'text-slate-500'}
            >
              Email OTP Login
            </button>
          </div>

          <form onSubmit={handleSubmit} className="mt-5 space-y-4">
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                {mode === 'otp'
                  ? 'Registered Email Address'
                  : role === 'student'
                    ? 'Student ID, Mobile, or Email'
                    : 'Lecturer ID, Mobile, or Email'}
              </label>
              <div className="relative">
                <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  placeholder={
                    mode === 'otp'
                      ? 'name@example.com'
                      : role === 'student'
                        ? `${branding.studentIdPrefix}26001 / mobile / email`
                        : 'FAC101 / mobile / email'
                  }
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pl-10 pr-3 text-sm text-slate-900 focus:border-[var(--wl-primary)] focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-100"
                />
              </div>
            </div>

            {mode === 'otp' && (
              <button
                type="button"
                disabled={sendingOtp}
                onClick={() => void handleSendOtp()}
                className="w-full rounded-xl border border-blue-200 bg-blue-50 py-2 text-xs font-bold text-[var(--wl-primary)] hover:bg-blue-100 disabled:opacity-60"
              >
                {sendingOtp ? 'Sending Email OTP...' : otpSent ? 'Resend Email OTP' : 'Send Email OTP'}
              </button>
            )}

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                {mode === 'password' ? 'Password' : '6-Digit Email OTP'}
              </label>
              <div className="relative">
                {mode === 'password' ? (
                  <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                ) : (
                  <KeyRound className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                )}
                <input
                  type={mode === 'password' && !showPassword ? 'password' : 'text'}
                  value={secret}
                  onChange={(e) => setSecret(e.target.value)}
                  placeholder={mode === 'password' ? 'Enter password' : 'Enter 6-digit OTP'}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pl-10 pr-10 text-sm text-slate-900 focus:border-[var(--wl-primary)] focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-100"
                />
                {mode === 'password' && (
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                )}
              </div>
            </div>

            <div className="flex items-center justify-between text-xs">
              <label className="flex items-center gap-2 text-slate-600">
                <input
                  type="checkbox"
                  checked={rememberMe}
                  onChange={(e) => setRememberMe(e.target.checked)}
                  className="rounded border-slate-300"
                />
                Remember me
              </label>
              <button
                type="button"
                onClick={() => onForgotPassword?.(identifier.trim(), role)}
                className="font-semibold text-[var(--wl-primary)] hover:underline"
              >
                Forgot password?
              </button>
            </div>

            {error && (
              <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700" role="alert">
                {error}
              </div>
            )}
            {message && (
              <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-700" role="status">
                {message}
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full rounded-xl bg-[var(--wl-primary)] py-2.5 text-sm font-bold text-white shadow-xs transition hover:brightness-95 disabled:opacity-60"
            >
              {submitting ? 'Signing in...' : `Sign in as ${role === 'student' ? 'Student' : 'Lecturer'}`}
            </button>
          </form>

          <div className="mt-5 flex items-center justify-center gap-1.5 text-xs text-slate-500">
            <HelpCircle className="h-4 w-4" />
            <span>Need help?</span>
            {branding.supportEmail ? (
              <a href={`mailto:${branding.supportEmail}`} className="font-semibold text-[var(--wl-primary)] hover:underline">
                Contact Support
              </a>
            ) : (
              <span>Contact your institute office.</span>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
