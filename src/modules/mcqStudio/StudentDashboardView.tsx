import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Award,
  BookOpen,
  CheckCircle2,
  Clock,
  GraduationCap,
  KeyRound,
  LogOut,
  Mail,
  Phone,
  Play,
  Radio,
  ShieldCheck,
  Sparkles,
  User,
  Video,
  X,
} from 'lucide-react';
import {
  MCQ_STUDENT_FREE_TESTS,
  MCQ_STUDENT_MONTHLY_PASS_INR,
  type McqChannelProfile,
  type McqRecordingItem,
  type McqStudentAccount,
  type McqStudentAttemptItem,
  type McqStudentAttemptSummary,
  type McqStudentPassOrder,
} from './types';
import { McqLiveStudentClassroom } from './McqLiveStudentClassroom';
import { RecordingThumbPlaceholder } from './recordings/RecordingsIllustrations';

type StudentTab = 'home' | 'live' | 'recordings' | 'tests' | 'profile';
type AuthPanelMode = 'login' | 'register' | 'otp';

export interface StudentDashboardViewProps {
  studentAccount: McqStudentAccount | null;
  onStudentAccountChange: (student: McqStudentAccount | null) => void;
  channels: McqChannelProfile[];
  initialChannelHandle?: string | null;
  passOrders: McqStudentPassOrder[];
  onRefreshPassOrders: () => Promise<void>;
  onNotify: (kind: 'ok' | 'err', msg: string) => void;
  onOpenWhiteLabelPortal?: (academySlug?: string) => void;
}

function formatDuration(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds || 0));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  if (h > 0) return `${h}:${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`;
  return `${m}:${String(sec).padStart(2, '0')}`;
}

async function jsonFetch<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    credentials: 'include',
    headers: { 'Content-Type': 'application/json', ...(init?.headers ?? {}) },
    ...init,
  });
  const data = (await res.json().catch(() => ({}))) as T & { error?: string; message?: string };
  if (!res.ok) {
    throw new Error(data.error || data.message || `Request failed (${res.status})`);
  }
  return data;
}

export const StudentDashboardView: React.FC<StudentDashboardViewProps> = ({
  studentAccount,
  onStudentAccountChange,
  channels,
  initialChannelHandle,
  passOrders,
  onRefreshPassOrders,
  onNotify,
  onOpenWhiteLabelPortal,
}) => {
  const [selectedHandle, setSelectedHandle] = useState<string>(
    initialChannelHandle || studentAccount?.selectedChannelHandle || channels[0]?.handle || '',
  );
  const [activeTab, setActiveTab] = useState<StudentTab>('home');
  const [authMode, setAuthMode] = useState<AuthPanelMode>('login');

  // Auth form fields
  const [loginIdentifier, setLoginIdentifier] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [regName, setRegName] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regPhone, setRegPhone] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [otpEmail, setOtpEmail] = useState('');
  const [otpName, setOtpName] = useState('');
  const [otpPhone, setOtpPhone] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [otpCooldown, setOtpCooldown] = useState(0);
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  // Academy data
  const [academyRecordings, setAcademyRecordings] = useState<McqRecordingItem[]>([]);
  const [playingRec, setPlayingRec] = useState<McqRecordingItem | null>(null);
  const [attempts, setAttempts] = useState<McqStudentAttemptItem[]>([]);
  const [attemptSummary, setAttemptSummary] = useState<McqStudentAttemptSummary | null>(null);

  // Profile & Pass editing
  const [profileName, setProfileName] = useState(studentAccount?.fullName || '');
  const [profilePhone, setProfilePhone] = useState(studentAccount?.phone || '');
  const [profileBusy, setProfileBusy] = useState(false);
  const [newPassword, setNewPassword] = useState('');
  const [passUtr, setPassUtr] = useState('');
  const [passBusy, setPassBusy] = useState(false);

  const selectedAcademy = useMemo(() => {
    if (!channels.length) return null;
    return channels.find((c) => c.handle === selectedHandle) ?? channels[0];
  }, [channels, selectedHandle]);

  const accentColor = selectedAcademy?.accentColor || '#6D28D9';

  useEffect(() => {
    if (!selectedHandle && channels[0]?.handle) {
      setSelectedHandle(initialChannelHandle || studentAccount?.selectedChannelHandle || channels[0].handle);
    }
  }, [channels, initialChannelHandle, selectedHandle, studentAccount?.selectedChannelHandle]);

  useEffect(() => {
    setProfileName(studentAccount?.fullName || '');
    setProfilePhone(studentAccount?.phone || '');
  }, [studentAccount?.fullName, studentAccount?.phone]);

  useEffect(() => {
    if (otpCooldown <= 0) return;
    const id = window.setInterval(() => setOtpCooldown((c) => (c <= 1 ? 0 : c - 1)), 1000);
    return () => window.clearInterval(id);
  }, [otpCooldown]);

  const loadAcademyRecordings = useCallback(async () => {
    if (!selectedAcademy?.userId) {
      setAcademyRecordings([]);
      return;
    }
    try {
      const data = await jsonFetch<{ recordings: McqRecordingItem[] }>(
        `/api/public/mcq-studio/recordings?teacherId=${encodeURIComponent(selectedAcademy.userId)}`,
      );
      setAcademyRecordings(data.recordings ?? []);
    } catch {
      setAcademyRecordings([]);
    }
  }, [selectedAcademy?.userId]);

  const loadAttempts = useCallback(async () => {
    if (!studentAccount) {
      setAttempts([]);
      setAttemptSummary(null);
      return;
    }
    try {
      const data = await jsonFetch<{ attempts: McqStudentAttemptItem[]; summary: McqStudentAttemptSummary }>(
        '/api/mcq-studio/student/attempts',
      );
      setAttempts(data.attempts ?? []);
      setAttemptSummary(data.summary ?? null);
    } catch {
      setAttempts([]);
    }
  }, [studentAccount]);

  useEffect(() => {
    void loadAcademyRecordings();
  }, [loadAcademyRecordings]);

  useEffect(() => {
    void loadAttempts();
  }, [loadAttempts]);

  // ---- Auth Handlers ----
  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setAuthBusy(true);
    try {
      const res = await jsonFetch<{ student: McqStudentAccount; message?: string }>('/api/public/mcq-studio/student/login', {
        method: 'POST',
        body: JSON.stringify({ identifier: loginIdentifier.trim(), password: loginPassword }),
      });
      onStudentAccountChange(res.student);
      onNotify('ok', res.message || `Welcome back, ${res.student.fullName}!`);
      await onRefreshPassOrders();
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Login failed.');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setAuthBusy(true);
    try {
      const res = await jsonFetch<{ student: McqStudentAccount; message?: string }>('/api/public/mcq-studio/student/register', {
        method: 'POST',
        body: JSON.stringify({
          fullName: regName.trim(),
          email: regEmail.trim(),
          phone: regPhone.trim() || undefined,
          password: regPassword,
          selectedChannelHandle: selectedAcademy?.handle || undefined,
        }),
      });
      onStudentAccountChange(res.student);
      onNotify('ok', res.message || 'Account created! Verify your email from Profile anytime.');
      await onRefreshPassOrders();
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Registration failed.');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleSendOtp = async () => {
    setAuthError(null);
    if (!otpEmail.trim()) {
      setAuthError('Enter your email address first.');
      return;
    }
    setAuthBusy(true);
    try {
      const res = await jsonFetch<{ message?: string }>('/api/public/mcq-studio/student/email-otp/send', {
        method: 'POST',
        body: JSON.stringify({ email: otpEmail.trim(), fullName: otpName.trim() || undefined }),
      });
      setOtpSent(true);
      setOtpCooldown(60);
      onNotify('ok', res.message || '6-digit OTP sent to your email.');
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Could not send OTP.');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setAuthBusy(true);
    try {
      const res = await jsonFetch<{ student: McqStudentAccount; message?: string }>('/api/public/mcq-studio/student/email-otp/verify', {
        method: 'POST',
        body: JSON.stringify({
          email: otpEmail.trim(),
          otp: otpCode.trim(),
          fullName: otpName.trim(),
          phone: otpPhone.trim() || undefined,
        }),
      });
      onStudentAccountChange(res.student);
      setOtpSent(false);
      setOtpCode('');
      onNotify('ok', res.message || 'Email verified & logged in!');
      await onRefreshPassOrders();
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'OTP verification failed.');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleLogout = async () => {
    try {
      await jsonFetch('/api/public/mcq-studio/student/logout', { method: 'POST' });
    } catch {
      // ignore
    }
    onStudentAccountChange(null);
    onNotify('ok', 'Signed out of student portal.');
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setProfileBusy(true);
    try {
      const res = await jsonFetch<{ student: McqStudentAccount; message?: string }>('/api/mcq-studio/student/profile', {
        method: 'PATCH',
        body: JSON.stringify({
          fullName: profileName.trim(),
          phone: profilePhone.trim() || null,
          selectedChannelHandle: selectedAcademy?.handle || null,
        }),
      });
      onStudentAccountChange(res.student);
      onNotify('ok', res.message || 'Profile saved.');
    } catch (err) {
      onNotify('err', err instanceof Error ? err.message : 'Could not save profile.');
    } finally {
      setProfileBusy(false);
    }
  };

  const handleSetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPassword.length < 6) {
      onNotify('err', 'Password must be at least 6 characters.');
      return;
    }
    setProfileBusy(true);
    try {
      const res = await jsonFetch<{ student: McqStudentAccount; message?: string }>('/api/mcq-studio/student/set-password', {
        method: 'POST',
        body: JSON.stringify({ password: newPassword }),
      });
      onStudentAccountChange(res.student);
      setNewPassword('');
      onNotify('ok', res.message || 'Password updated.');
    } catch (err) {
      onNotify('err', err instanceof Error ? err.message : 'Could not update password.');
    } finally {
      setProfileBusy(false);
    }
  };

  const handleSubmitPassOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (passUtr.trim().length < 6) {
      onNotify('err', 'Enter a valid UPI UTR / Transaction ID.');
      return;
    }
    setPassBusy(true);
    try {
      const res = await jsonFetch<{ message?: string }>('/api/mcq-studio/student/pass-order', {
        method: 'POST',
        body: JSON.stringify({ utrNumber: passUtr.trim() }),
      });
      setPassUtr('');
      onNotify('ok', res.message || 'Monthly pass request submitted.');
      await onRefreshPassOrders();
    } catch (err) {
      onNotify('err', err instanceof Error ? err.message : 'Pass order failed.');
    } finally {
      setPassBusy(false);
    }
  };

  // ==================== AUTH GATE (ACADEMY-BRANDED) ====================
  if (!studentAccount) {
    return (
      <div className="mx-auto w-full max-w-5xl space-y-6 bg-[#F6F8FC] pb-12">
        <div className="overflow-hidden rounded-[20px] border border-[#E2E8F0] bg-white shadow-sm grid grid-cols-1 lg:grid-cols-12">
          {/* Left: Academy Preview Layout */}
          <div
            className="relative flex flex-col justify-between p-7 text-white lg:col-span-5"
            style={{ background: `linear-gradient(145deg, ${accentColor}, #111B3C)` }}
          >
            <div className="space-y-4">
              {channels.length > 1 && (
                <select
                  value={selectedHandle}
                  onChange={(e) => setSelectedHandle(e.target.value)}
                  className="w-full rounded-[10px] border border-white/20 bg-white/10 px-3 py-2 text-[12px] font-bold text-white backdrop-blur-xs focus:outline-none cursor-pointer"
                >
                  {channels.map((c) => (
                    <option key={c.handle} value={c.handle} className="text-slate-900">
                      {c.channelName}
                    </option>
                  ))}
                </select>
              )}

              <div className="flex items-center gap-3 pt-2">
                {selectedAcademy?.logoUrl ? (
                  <img
                    src={selectedAcademy.logoUrl}
                    alt={selectedAcademy.channelName}
                    className="h-14 w-14 rounded-[14px] border border-white/20 bg-white object-cover"
                  />
                ) : (
                  <div className="grid h-14 w-14 place-items-center rounded-[14px] bg-white/15 text-white">
                    <GraduationCap className="h-7 w-7" />
                  </div>
                )}
                <div className="min-w-0">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-white/75">Academy Student Portal</p>
                  <h1 className="truncate text-[22px] font-extrabold leading-tight">
                    {selectedAcademy?.channelName || 'ELTNOY MCQ Cast Academy'}
                  </h1>
                </div>
              </div>

              <p className="text-[13.5px] leading-relaxed text-white/85">
                {selectedAcademy?.tagline || selectedAcademy?.bio || 'Join live classes, watch recordings, attempt MCQ mock tests, and track your progress in one place.'}
              </p>
            </div>

            <div className="mt-8 space-y-2.5 text-[12.5px] text-white/90">
              <div className="flex items-center gap-2.5">
                <CheckCircle2 className="h-4 w-4 text-emerald-300 shrink-0" />
                <span>{MCQ_STUDENT_FREE_TESTS} Free MCQ tests on signup</span>
              </div>
              <div className="flex items-center gap-2.5">
                <Video className="h-4 w-4 text-emerald-300 shrink-0" />
                <span>Live classes &amp; recorded lectures</span>
              </div>
              <div className="flex items-center gap-2.5">
                <ShieldCheck className="h-4 w-4 text-emerald-300 shrink-0" />
                <span>Secure login with Email, Mobile &amp; Password</span>
              </div>
            </div>
          </div>

          {/* Right: Login / Register / Verify OTP Form */}
          <div className="p-7 lg:col-span-7">
            <h2 className="text-[22px] font-extrabold text-[#111B3C]">Student Sign In</h2>
            <p className="mt-1 text-[13px] text-[#64748B]">
              Email, mobile number, aur password se login ya verify karke academy dashboard kholein.
            </p>

            <div className="mt-5 flex gap-1 rounded-[12px] bg-slate-100 p-1">
              {([
                { id: 'login', label: 'Login' },
                { id: 'register', label: 'Create Account' },
                { id: 'otp', label: 'Verify Email OTP' },
              ] as const).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => {
                    setAuthMode(t.id);
                    setAuthError(null);
                  }}
                  className={`flex-1 rounded-[9px] py-2 text-[12.5px] font-bold transition cursor-pointer ${
                    authMode === t.id ? 'bg-white text-[#111B3C] shadow-2xs' : 'text-[#64748B] hover:text-[#111B3C]'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            {authError && (
              <div className="mt-4 rounded-[10px] border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-[12.5px] font-semibold text-rose-700">
                {authError}
              </div>
            )}

            {authMode === 'login' && (
              <form onSubmit={handleLogin} className="mt-5 space-y-3.5">
                <label className="block">
                  <span className="text-[12px] font-bold text-[#475569]">Email or 10-digit Mobile Number</span>
                  <div className="relative mt-1">
                    <User className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                      required
                      value={loginIdentifier}
                      onChange={(e) => setLoginIdentifier(e.target.value)}
                      placeholder="student@email.com or 9876543210"
                      className="w-full rounded-[10px] border border-[#E2E8F0] py-2.5 pl-10 pr-3 text-[13.5px] focus:border-[#6D28D9] focus:outline-none"
                    />
                  </div>
                </label>

                <label className="block">
                  <span className="text-[12px] font-bold text-[#475569]">Password</span>
                  <div className="relative mt-1">
                    <KeyRound className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                      required
                      type="password"
                      value={loginPassword}
                      onChange={(e) => setLoginPassword(e.target.value)}
                      placeholder="Enter your password"
                      className="w-full rounded-[10px] border border-[#E2E8F0] py-2.5 pl-10 pr-3 text-[13.5px] focus:border-[#6D28D9] focus:outline-none"
                    />
                  </div>
                </label>

                <button
                  type="submit"
                  disabled={authBusy}
                  className="mt-2 inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-[11px] bg-[#6D28D9] px-5 py-2.5 text-[14px] font-bold text-white shadow-sm hover:bg-[#5B21B6] disabled:opacity-60 cursor-pointer"
                >
                  {authBusy ? 'Signing in…' : 'Sign in to Academy'}
                  <ArrowRight className="h-4 w-4" />
                </button>
              </form>
            )}

            {authMode === 'register' && (
              <form onSubmit={handleRegister} className="mt-5 space-y-3.5">
                <label className="block">
                  <span className="text-[12px] font-bold text-[#475569]">Full Name *</span>
                  <input
                    required
                    value={regName}
                    onChange={(e) => setRegName(e.target.value)}
                    placeholder="e.g. Rahul Sharma"
                    className="mt-1 w-full rounded-[10px] border border-[#E2E8F0] px-3.5 py-2.5 text-[13.5px] focus:border-[#6D28D9] focus:outline-none"
                  />
                </label>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <label className="block">
                    <span className="text-[12px] font-bold text-[#475569]">Email *</span>
                    <div className="relative mt-1">
                      <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                      <input
                        required
                        type="email"
                        value={regEmail}
                        onChange={(e) => setRegEmail(e.target.value)}
                        placeholder="you@email.com"
                        className="w-full rounded-[10px] border border-[#E2E8F0] py-2.5 pl-9 pr-3 text-[13px] focus:border-[#6D28D9] focus:outline-none"
                      />
                    </div>
                  </label>
                  <label className="block">
                    <span className="text-[12px] font-bold text-[#475569]">Mobile Number</span>
                    <div className="relative mt-1">
                      <Phone className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                      <input
                        type="tel"
                        value={regPhone}
                        onChange={(e) => setRegPhone(e.target.value)}
                        placeholder="10-digit mobile"
                        className="w-full rounded-[10px] border border-[#E2E8F0] py-2.5 pl-9 pr-3 text-[13px] focus:border-[#6D28D9] focus:outline-none"
                      />
                    </div>
                  </label>
                </div>

                <label className="block">
                  <span className="text-[12px] font-bold text-[#475569]">Password (min 6 chars) *</span>
                  <input
                    required
                    type="password"
                    minLength={6}
                    value={regPassword}
                    onChange={(e) => setRegPassword(e.target.value)}
                    placeholder="Create a strong password"
                    className="mt-1 w-full rounded-[10px] border border-[#E2E8F0] px-3.5 py-2.5 text-[13.5px] focus:border-[#6D28D9] focus:outline-none"
                  />
                </label>

                <button
                  type="submit"
                  disabled={authBusy}
                  className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-[11px] bg-[#6D28D9] px-5 py-2.5 text-[14px] font-bold text-white shadow-sm hover:bg-[#5B21B6] disabled:opacity-60 cursor-pointer"
                >
                  {authBusy ? 'Creating account…' : 'Create Student Account'}
                </button>
              </form>
            )}

            {authMode === 'otp' && (
              <form onSubmit={handleVerifyOtp} className="mt-5 space-y-3.5">
                <label className="block">
                  <span className="text-[12px] font-bold text-[#475569]">Full Name</span>
                  <input
                    value={otpName}
                    onChange={(e) => setOtpName(e.target.value)}
                    placeholder="Your name"
                    className="mt-1 w-full rounded-[10px] border border-[#E2E8F0] px-3.5 py-2.5 text-[13.5px] focus:border-[#6D28D9] focus:outline-none"
                  />
                </label>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <label className="block">
                    <span className="text-[12px] font-bold text-[#475569]">Email *</span>
                    <input
                      required
                      type="email"
                      value={otpEmail}
                      onChange={(e) => setOtpEmail(e.target.value)}
                      placeholder="you@email.com"
                      className="mt-1 w-full rounded-[10px] border border-[#E2E8F0] px-3.5 py-2.5 text-[13px] focus:border-[#6D28D9] focus:outline-none"
                    />
                  </label>
                  <label className="block">
                    <span className="text-[12px] font-bold text-[#475569]">Mobile Number</span>
                    <input
                      type="tel"
                      value={otpPhone}
                      onChange={(e) => setOtpPhone(e.target.value)}
                      placeholder="10-digit mobile"
                      className="mt-1 w-full rounded-[10px] border border-[#E2E8F0] px-3.5 py-2.5 text-[13px] focus:border-[#6D28D9] focus:outline-none"
                    />
                  </label>
                </div>

                <div className="flex items-center gap-2.5">
                  <button
                    type="button"
                    disabled={authBusy || otpCooldown > 0}
                    onClick={() => void handleSendOtp()}
                    className="min-h-[40px] rounded-[10px] border border-[#6D28D9] bg-[#F3EEFF] px-4 py-2 text-[12.5px] font-bold text-[#6D28D9] hover:bg-purple-100 disabled:opacity-60 cursor-pointer"
                  >
                    {otpCooldown > 0 ? `Resend in ${otpCooldown}s` : otpSent ? 'Resend OTP' : 'Send 6-digit OTP'}
                  </button>
                  {otpSent && <span className="text-[12px] font-semibold text-emerald-700">OTP sent! Check email.</span>}
                </div>

                {otpSent && (
                  <>
                    <label className="block">
                      <span className="text-[12px] font-bold text-[#475569]">Enter 6-digit OTP *</span>
                      <input
                        required
                        maxLength={6}
                        value={otpCode}
                        onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, ''))}
                        placeholder="123456"
                        className="mt-1 w-full rounded-[10px] border border-[#E2E8F0] px-3.5 py-2.5 text-center font-mono text-[18px] tracking-[8px] focus:border-[#6D28D9] focus:outline-none"
                      />
                    </label>
                    <button
                      type="submit"
                      disabled={authBusy || otpCode.length !== 6}
                      className="inline-flex min-h-[44px] w-full items-center justify-center rounded-[11px] bg-[#6D28D9] px-5 py-2.5 text-[14px] font-bold text-white hover:bg-[#5B21B6] disabled:opacity-60 cursor-pointer"
                    >
                      {authBusy ? 'Verifying…' : 'Verify & Open Dashboard'}
                    </button>
                  </>
                )}
              </form>
            )}
          </div>
        </div>
      </div>
    );
  }

  // ==================== LOGGED-IN ACADEMY STUDENT DASHBOARD ====================
  return (
    <div className="mx-auto w-full max-w-6xl space-y-6 bg-[#F6F8FC] pb-12 text-[#111B3C]">
      {/* Academy Branded Banner Header */}
      <div
        className="overflow-hidden rounded-[18px] p-6 text-white shadow-sm sm:p-7"
        style={{ background: `linear-gradient(125deg, #111B3C 0%, ${accentColor} 100%)` }}
      >
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-center gap-4">
            {selectedAcademy?.logoUrl ? (
              <img
                src={selectedAcademy.logoUrl}
                alt={selectedAcademy.channelName}
                className="h-16 w-16 rounded-[14px] border-2 border-white/30 bg-white object-cover"
              />
            ) : (
              <div className="grid h-16 w-16 place-items-center rounded-[14px] bg-white/15">
                <GraduationCap className="h-8 w-8 text-white" />
              </div>
            )}
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wider text-white/75">
                {selectedAcademy ? `@${selectedAcademy.handle}` : 'ELTNOY Academy'}
              </p>
              <h1 className="text-[24px] font-extrabold leading-tight sm:text-[28px]">
                {selectedAcademy?.channelName || 'My Learning Dashboard'}
              </h1>
              <p className="mt-0.5 text-[13px] text-white/85">
                {selectedAcademy?.tagline || `Welcome back, ${studentAccount.fullName}`}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {channels.length > 1 && (
              <select
                value={selectedHandle}
                onChange={(e) => setSelectedHandle(e.target.value)}
                aria-label="Switch academy"
                className="rounded-[10px] border border-white/25 bg-white/15 px-3 py-2 text-[12.5px] font-bold text-white backdrop-blur-xs focus:outline-none cursor-pointer"
              >
                {channels.map((c) => (
                  <option key={c.handle} value={c.handle} className="text-slate-900">
                    {c.channelName}
                  </option>
                ))}
              </select>
            )}
            {onOpenWhiteLabelPortal && (
              <button
                type="button"
                onClick={() => onOpenWhiteLabelPortal(selectedAcademy?.handle)}
                className="inline-flex items-center gap-1.5 rounded-[10px] bg-white px-3.5 py-2 text-[12px] font-bold text-[#14234A] shadow-sm hover:bg-slate-100 cursor-pointer"
              >
                <GraduationCap className="h-3.5 w-3.5" /> Open Academy Portal
              </button>
            )}
            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-400/20 px-3 py-1.5 text-[12px] font-bold text-emerald-100">
              <Sparkles className="h-3.5 w-3.5" />
              {studentAccount.hasActivePass ? 'Monthly Pass Active' : `${studentAccount.freeTestsRemaining} Free Tests`}
            </span>
            <button
              type="button"
              onClick={() => void handleLogout()}
              className="inline-flex items-center gap-1.5 rounded-[10px] border border-white/25 bg-white/10 px-3 py-1.5 text-[12px] font-bold text-white hover:bg-white/20 cursor-pointer"
            >
              <LogOut className="h-3.5 w-3.5" /> Logout
            </button>
          </div>
        </div>
      </div>

      {/* Academy Navigation Tabs */}
      <div className="flex flex-wrap items-center gap-2 border-b border-[#E2E8F0]">
        {([
          { id: 'home', label: 'Academy Home', icon: GraduationCap },
          { id: 'live', label: 'Live Classes', icon: Radio },
          { id: 'recordings', label: `Recordings (${academyRecordings.length})`, icon: Video },
          { id: 'tests', label: 'Tests & Progress', icon: Award },
          { id: 'profile', label: 'Profile & Pass', icon: User },
        ] as const).map((t) => {
          const Icon = t.icon;
          const active = activeTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setActiveTab(t.id)}
              className={`inline-flex min-h-[42px] items-center gap-2 border-b-2 px-3 pb-2.5 text-[13.5px] font-bold transition cursor-pointer ${
                active ? 'border-[#6D28D9] text-[#6D28D9]' : 'border-transparent text-[#475569] hover:text-[#111B3C]'
              }`}
            >
              <Icon className="h-4 w-4" />
              {t.label}
            </button>
          );
        })}
      </div>

      {/* TAB: Academy Home */}
      {activeTab === 'home' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="rounded-[14px] border border-[#E2E8F0] bg-white p-5 shadow-2xs">
              <p className="text-[12px] font-bold text-[#64748B]">Recorded Classes</p>
              <p className="mt-1 text-[28px] font-extrabold text-[#111B3C]">{academyRecordings.length}</p>
            </div>
            <div className="rounded-[14px] border border-[#E2E8F0] bg-white p-5 shadow-2xs">
              <p className="text-[12px] font-bold text-[#64748B]">Tests Attempted</p>
              <p className="mt-1 text-[28px] font-extrabold text-[#6D28D9]">{attemptSummary?.totalAttempts ?? attempts.length}</p>
            </div>
            <div className="rounded-[14px] border border-[#E2E8F0] bg-white p-5 shadow-2xs">
              <p className="text-[12px] font-bold text-[#64748B]">Average Score</p>
              <p className="mt-1 text-[28px] font-extrabold text-emerald-700">{attemptSummary?.avgPercentage ?? 0}%</p>
            </div>
          </div>

          {selectedAcademy?.bio && (
            <div className="rounded-[14px] border border-[#E2E8F0] bg-white p-5 shadow-2xs">
              <h2 className="text-[15px] font-extrabold text-[#111B3C]">About {selectedAcademy.channelName}</h2>
              <p className="mt-1.5 text-[13.5px] leading-relaxed text-[#475569]">{selectedAcademy.bio}</p>
            </div>
          )}

          {academyRecordings.length > 0 && (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-[16px] font-extrabold text-[#111B3C]">Latest Recordings</h2>
                <button type="button" onClick={() => setActiveTab('recordings')} className="text-[13px] font-bold text-[#6D28D9] hover:underline cursor-pointer">
                  View all →
                </button>
              </div>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {academyRecordings.slice(0, 3).map((rec) => (
                  <button
                    key={rec.id}
                    type="button"
                    onClick={() => setPlayingRec(rec)}
                    className="group rounded-[14px] border border-[#E2E8F0] bg-white text-left shadow-2xs transition hover:border-purple-200 hover:shadow-md cursor-pointer"
                  >
                    <RecordingThumbPlaceholder
                      title={rec.title}
                      subject={rec.subject || 'General'}
                      durationLabel={rec.durationSeconds > 0 ? formatDuration(rec.durationSeconds) : undefined}
                      thumbnailUrl={rec.thumbnailUrl}
                    />
                    <div className="p-3.5">
                      <p className="truncate text-[14px] font-bold text-[#111B3C]">{rec.title}</p>
                      <p className="mt-0.5 text-[12px] text-[#64748B]">{rec.subject}</p>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB: Live Classes */}
      {activeTab === 'live' && (
        <McqLiveStudentClassroom
          isLoggedIn={true}
          onRequireLogin={() => undefined}
        />
      )}

      {/* TAB: Recordings */}
      {activeTab === 'recordings' && (
        academyRecordings.length === 0 ? (
          <div className="rounded-[14px] border border-dashed border-[#CBD5E1] bg-white p-12 text-center">
            <Video className="mx-auto h-10 w-10 text-slate-300" />
            <p className="mt-3 text-[15px] font-bold text-[#111B3C]">No public recordings in this academy yet</p>
            <p className="mt-1 text-[13px] text-[#64748B]">Check Live Classes for upcoming sessions.</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {academyRecordings.map((rec) => (
              <button
                key={rec.id}
                type="button"
                onClick={() => setPlayingRec(rec)}
                className="group rounded-[14px] border border-[#E2E8F0] bg-white text-left shadow-2xs transition hover:border-purple-200 hover:shadow-md cursor-pointer"
              >
                <RecordingThumbPlaceholder
                  title={rec.title}
                  subject={rec.subject || 'General'}
                  durationLabel={rec.durationSeconds > 0 ? formatDuration(rec.durationSeconds) : undefined}
                  thumbnailUrl={rec.thumbnailUrl}
                />
                <div className="p-4">
                  <p className="truncate text-[14.5px] font-bold text-[#111B3C]">{rec.title}</p>
                  <p className="mt-1 text-[12px] text-[#64748B]">{rec.subject} • {rec.teacherName}</p>
                </div>
              </button>
            ))}
          </div>
        )
      )}

      {/* TAB: Tests & Progress */}
      {activeTab === 'tests' && (
        <div className="space-y-4">
          {attempts.length === 0 ? (
            <div className="rounded-[14px] border border-dashed border-[#CBD5E1] bg-white p-12 text-center">
              <BookOpen className="mx-auto h-10 w-10 text-slate-300" />
              <p className="mt-3 text-[15px] font-bold text-[#111B3C]">No test attempts yet</p>
              <p className="mt-1 text-[13px] text-[#64748B]">Attempt a free MCQ test to see your score, accuracy, and rank here.</p>
            </div>
          ) : (
            <div className="overflow-hidden rounded-[14px] border border-[#E2E8F0] bg-white shadow-2xs divide-y divide-[#E2E8F0]">
              {attempts.map((a) => (
                <div key={a.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5">
                  <div>
                    <p className="text-[14px] font-bold text-[#111B3C]">{a.testTitle}</p>
                    <p className="text-[12px] text-[#64748B]">{a.subject} • {a.teacherName}</p>
                  </div>
                  <div className="flex items-center gap-3 text-[12.5px]">
                    <span className="inline-flex items-center gap-1 text-[#475569]">
                      <Clock className="h-3.5 w-3.5" /> {formatDuration(a.timeTakenSeconds)}
                    </span>
                    <span className="rounded-md bg-[#F3EEFF] px-2.5 py-1 font-bold text-[#6D28D9]">
                      {a.marksObtained}/{a.maxMarks} ({a.percentage}%)
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB: Profile & Pass */}
      {activeTab === 'profile' && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          <div className="space-y-5 rounded-[14px] border border-[#E2E8F0] bg-white p-6 shadow-2xs">
            <h2 className="text-[16px] font-extrabold text-[#111B3C]">Student Profile</h2>
            <form onSubmit={handleSaveProfile} className="space-y-3.5">
              <label className="block">
                <span className="text-[12px] font-bold text-[#475569]">Full Name</span>
                <input value={profileName} onChange={(e) => setProfileName(e.target.value)} className="mt-1 w-full rounded-[10px] border border-[#E2E8F0] px-3 py-2 text-[13.5px] focus:border-[#6D28D9] focus:outline-none" />
              </label>
              <label className="block">
                <span className="text-[12px] font-bold text-[#475569]">Email</span>
                <div className="mt-1 flex items-center justify-between rounded-[10px] border border-[#E2E8F0] bg-slate-50 px-3 py-2 text-[13px] text-[#475569]">
                  <span>{studentAccount.email}</span>
                  <span className={`rounded-md px-2 py-0.5 text-[11px] font-bold ${studentAccount.emailVerified ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'}`}>
                    {studentAccount.emailVerified ? 'Verified' : 'Unverified'}
                  </span>
                </div>
              </label>
              <label className="block">
                <span className="text-[12px] font-bold text-[#475569]">Mobile Number (for login)</span>
                <input value={profilePhone} onChange={(e) => setProfilePhone(e.target.value)} placeholder="10-digit mobile number" className="mt-1 w-full rounded-[10px] border border-[#E2E8F0] px-3 py-2 text-[13.5px] focus:border-[#6D28D9] focus:outline-none" />
              </label>
              <button type="submit" disabled={profileBusy} className="rounded-[10px] bg-[#6D28D9] px-4 py-2 text-[13px] font-bold text-white hover:bg-[#5B21B6] disabled:opacity-60 cursor-pointer">
                {profileBusy ? 'Saving…' : 'Save Profile'}
              </button>
            </form>

            <form onSubmit={handleSetPassword} className="border-t border-[#E2E8F0] pt-4 space-y-3">
              <p className="text-[13px] font-bold text-[#111B3C]">{studentAccount.hasPassword ? 'Change Password' : 'Set Login Password'}</p>
              <input type="password" minLength={6} value={newPassword} onChange={(e) => setNewPassword(e.target.value)} placeholder="New password (min 6 chars)" className="w-full rounded-[10px] border border-[#E2E8F0] px-3 py-2 text-[13px] focus:border-[#6D28D9] focus:outline-none" />
              <button type="submit" disabled={profileBusy || newPassword.length < 6} className="rounded-[10px] border border-[#6D28D9] px-4 py-2 text-[12.5px] font-bold text-[#6D28D9] hover:bg-[#F3EEFF] disabled:opacity-60 cursor-pointer">
                Update Password
              </button>
            </form>
          </div>

          <div className="space-y-4 rounded-[14px] border border-[#E2E8F0] bg-white p-6 shadow-2xs">
            <h2 className="text-[16px] font-extrabold text-[#111B3C]">Monthly Test Pass</h2>
            <p className="text-[13px] text-[#475569]">
              Unlock unlimited tests across academies for ₹{MCQ_STUDENT_MONTHLY_PASS_INR}/month.
            </p>
            <form onSubmit={handleSubmitPassOrder} className="space-y-3">
              <input value={passUtr} onChange={(e) => setPassUtr(e.target.value)} placeholder="Enter UPI UTR / Transaction ID" className="w-full rounded-[10px] border border-[#E2E8F0] px-3 py-2 text-[13px] focus:border-[#6D28D9] focus:outline-none" />
              <button type="submit" disabled={passBusy} className="rounded-[10px] bg-emerald-600 px-4 py-2 text-[13px] font-bold text-white hover:bg-emerald-700 disabled:opacity-60 cursor-pointer">
                {passBusy ? 'Submitting…' : 'Submit Pass UTR'}
              </button>
            </form>

            {passOrders.length > 0 && (
              <div className="divide-y divide-[#E2E8F0] rounded-[12px] border border-[#E2E8F0]">
                {passOrders.map((o) => (
                  <div key={o.id} className="flex items-center justify-between px-3.5 py-2.5 text-[12px]">
                    <span className="font-bold text-[#111B3C]">₹{Math.round(o.amountPaise / 100)} · {o.days} days</span>
                    <span className="rounded-md bg-slate-100 px-2 py-0.5 font-semibold capitalize text-[#475569]">{o.status.replace('_', ' ')}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Playback Modal */}
      {playingRec && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-xs">
          <div className="w-full max-w-3xl overflow-hidden rounded-[18px] bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-[#E2E8F0] px-5 py-3">
              <div className="min-w-0">
                <p className="truncate text-[15px] font-extrabold text-[#111B3C]">{playingRec.title}</p>
                <p className="text-[12px] text-[#64748B]">{playingRec.subject}</p>
              </div>
              <button type="button" onClick={() => setPlayingRec(null)} className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 cursor-pointer">
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="bg-black">
              {playingRec.externalProvider === 'youtube' && playingRec.externalVideoId ? (
                <iframe
                  title={playingRec.title}
                  src={`https://www.youtube-nocookie.com/embed/${encodeURIComponent(playingRec.externalVideoId)}?rel=0`}
                  className="aspect-video w-full"
                  allowFullScreen
                />
              ) : (
                <video src={playingRec.streamUrl} controls autoPlay className="aspect-video w-full object-contain" />
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
