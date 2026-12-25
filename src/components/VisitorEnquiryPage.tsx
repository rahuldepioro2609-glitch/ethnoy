import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Bot,
  Building2,
  Calendar,
  CheckCircle2,
  Clock,
  Crown,
  GraduationCap,
  Headphones,
  KeyRound,
  Landmark,
  Lock,
  Mail,
  MapPin,
  Mic,
  Phone,
  Play,
  Send,
  Share2,
  ShieldCheck,
  Sparkles,
  User,
  Users,
  Video,
  Globe,
  AlertCircle,
  Copy,
  Check,
} from 'lucide-react';
import { apiRequest } from '../api';
import { BrandLogo } from './BrandLogo';

interface VisitorEnquiryPageProps {
  onHome?: () => void;
}

const INDIAN_STATES = [
  'Andhra Pradesh', 'Arunachal Pradesh', 'Assam', 'Bihar', 'Chhattisgarh', 'Delhi',
  'Goa', 'Gujarat', 'Haryana', 'Himachal Pradesh', 'Jammu & Kashmir', 'Jharkhand',
  'Karnataka', 'Kerala', 'Madhya Pradesh', 'Maharashtra', 'Manipur', 'Meghalaya',
  'Mizoram', 'Nagaland', 'Odisha', 'Punjab', 'Rajasthan', 'Sikkim', 'Tamil Nadu',
  'Telangana', 'Tripura', 'Uttar Pradesh', 'Uttarakhand', 'West Bengal',
];

const DEMO_SLOTS = [
  { id: 'instant-60m', label: 'Instant 60-Min Demo (Starts Now)' },
  { id: '10:00-11:00', label: '10:00 AM – 11:00 AM IST' },
  { id: '11:00-12:00', label: '11:00 AM – 12:00 PM IST' },
  { id: '12:00-13:00', label: '12:00 PM – 01:00 PM IST' },
  { id: '14:00-15:00', label: '02:00 PM – 03:00 PM IST' },
  { id: '15:00-16:00', label: '03:00 PM – 04:00 PM IST' },
  { id: '16:00-17:00', label: '04:00 PM – 05:00 PM IST' },
  { id: '17:00-18:00', label: '05:00 PM – 06:00 PM IST' },
  { id: '18:00-19:00', label: '06:00 PM – 07:00 PM IST' },
  { id: '19:00-20:00', label: '07:00 PM – 08:00 PM IST' },
  { id: '20:00-21:00', label: '08:00 PM – 09:00 PM IST' },
  { id: '21:00-22:00', label: '09:00 PM – 10:00 PM IST' },
];

const PRODUCT_TILES = [
  { label: 'NGO ERP', icon: Landmark, bg: 'from-emerald-500 to-green-700' },
  { label: 'School ERP', icon: Building2, bg: 'from-blue-500 to-indigo-700' },
  { label: 'Academy ERP', icon: GraduationCap, bg: 'from-violet-600 to-purple-800' },
  { label: 'LMS', icon: Play, bg: 'from-fuchsia-500 to-purple-700' },
  { label: 'Live Meet', icon: Video, bg: 'from-amber-400 to-orange-600' },
  { label: 'Podcast Studio', icon: Mic, bg: 'from-teal-500 to-cyan-700' },
  { label: 'Social Media Manager', icon: Share2, bg: 'from-indigo-500 to-violet-700' },
  { label: 'AI Assistant', icon: Bot, bg: 'from-pink-500 to-rose-700' },
];

const KEY_FEATURES = [
  'Admissions & OTR',
  'LMS & Live Classes',
  'Transport & Hostel',
  'AI Assistant',
  'Fees & Auto Receipts',
  'Staff & Payroll',
  'Social Media Manager',
  'Reports & Analytics',
  'Exams & Result',
  'Documents & TC',
  'Podcast Studio',
  'Mobile App (Android)',
];

const STATS_ITEMS = [
  { value: '5,000+', label: 'Organisations Onboarded' },
  { value: '20 Lakh+', label: 'Students' },
  { value: '2 Lakh+', label: 'Teachers & Staff' },
  { value: '75 Lakh+', label: 'Exams Conducted' },
  { value: '10 Lakh+', label: 'Live Sessions' },
  { value: '99.9%', label: 'Uptime & Secure' },
];

interface BookedTicket {
  id: string;
  ticketNumber: string;
  fullName: string;
  mobileLoginId: string;
  demoPin: string;
  email: string;
  orgType: string;
  orgName: string;
  slotDate: string;
  slotLabel: string;
  slotStartAt: string;
  slotEndAt: string;
  meetRoomCode: string;
}

interface PublicSlotAvailability {
  id: string;
  label: string;
  isInstant: boolean;
  status: 'available' | 'booked' | 'blocked' | 'past' | 'unavailable' | 'disabled';
  isBlockedByAdmin: boolean;
  bookedCount: number;
  capacity: number;
  note: string | null;
}

interface PublicDayAvailability {
  date: string;
  weekday: number;
  isWeekdayDisabled: boolean;
  instantDemoEnabled: boolean;
  maxBookingsPerSlot: number;
  availableCount: number;
  bookedCount: number;
  blockedCount: number;
  slots: PublicSlotAvailability[];
}

function getTodayIstDate(): string {
  return new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
}

function formatRemaining(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${String(m).padStart(2, '0')}m ${String(s).padStart(2, '0')}s`;
}

export const VisitorEnquiryPage: React.FC<VisitorEnquiryPageProps> = ({ onHome }) => {
  const [rightTab, setRightTab] = useState<'book' | 'login'>('book');

  // Form state
  const [fullName, setFullName] = useState('');
  const [mobile, setMobile] = useState('');
  const [email, setEmail] = useState('');
  const [orgType, setOrgType] = useState<'NGO' | 'School' | 'Academy' | 'Other'>('NGO');
  const [orgName, setOrgName] = useState('');
  const [stateName, setStateName] = useState('');
  const [district, setDistrict] = useState('');
  const [expectedUsers, setExpectedUsers] = useState('250 – 1,000 Users');
  const [slotDate, setSlotDate] = useState(getTodayIstDate);
  const [slotId, setSlotId] = useState('instant-60m');
  const [dayAvailability, setDayAvailability] = useState<PublicDayAvailability | null>(null);
  const [availabilityLoading, setAvailabilityLoading] = useState(false);

  // Email OTP state
  const [otpId, setOtpId] = useState<string | null>(null);
  const [otpCode, setOtpCode] = useState('');
  const [verificationToken, setVerificationToken] = useState<string | null>(null);
  const [verifiedEmail, setVerifiedEmail] = useState<string | null>(null);
  const [otpSending, setOtpSending] = useState(false);
  const [otpVerifying, setOtpVerifying] = useState(false);
  const [otpInfo, setOtpInfo] = useState<string | null>(null);
  const [devOtpPreview, setDevOtpPreview] = useState<string | null>(null);

  // Booking submission state
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [bookedTicket, setBookedTicket] = useState<BookedTicket | null>(null);
  const [liveMeetUrl, setLiveMeetUrl] = useState<string | null>(null);
  const [copiedField, setCopiedField] = useState<string | null>(null);

  // Demo Account Login tab state
  const [loginMobile, setLoginMobile] = useState('');
  const [loginPin, setLoginPin] = useState('');
  const [loginBusy, setLoginBusy] = useState(false);
  const [loginError, setLoginError] = useState<string | null>(null);
  const [activeSession, setActiveSession] = useState<(BookedTicket & { remainingSeconds: number }) | null>(null);

  // Live countdown ticker for active demo session
  useEffect(() => {
    if (!activeSession) return;
    const timer = window.setInterval(() => {
      setActiveSession((prev) => {
        if (!prev) return null;
        if (prev.remainingSeconds <= 1) return null;
        return { ...prev, remainingSeconds: prev.remainingSeconds - 1 };
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [Boolean(activeSession)]);

  // Fetch live slot availability whenever the selected date changes
  useEffect(() => {
    let cancelled = false;
    const fetchAvailability = async () => {
      setAvailabilityLoading(true);
      try {
        const data = await apiRequest<PublicDayAvailability>(
          `/api/public/demo-trials/availability?date=${encodeURIComponent(slotDate)}`,
        );
        if (cancelled) return;
        setDayAvailability(data);
        setSlotId((prev) => {
          const current = data.slots.find((s) => s.id === prev);
          if (current && current.status === 'available') return prev;
          const firstOpen = data.slots.find((s) => s.status === 'available');
          return firstOpen ? firstOpen.id : prev;
        });
      } catch {
        if (!cancelled) setDayAvailability(null);
      } finally {
        if (!cancelled) setAvailabilityLoading(false);
      }
    };
    void fetchAvailability();
    return () => {
      cancelled = true;
    };
  }, [slotDate]);

  // Reset verification if email changes
  useEffect(() => {
    if (verifiedEmail && email.trim().toLowerCase() !== verifiedEmail) {
      setVerificationToken(null);
      setVerifiedEmail(null);
      setOtpId(null);
      setOtpCode('');
      setOtpInfo(null);
      setDevOtpPreview(null);
    }
  }, [email, verifiedEmail]);

  const handleCopy = (label: string, value: string) => {
    navigator.clipboard?.writeText(value).catch(() => {});
    setCopiedField(label);
    setTimeout(() => setCopiedField(null), 1800);
  };

  const handleSendOtp = async () => {
    setError(null);
    setOtpInfo(null);
    const trimmedEmail = email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setError('Pehle valid Email ID enter karein OTP bhejne ke liye.');
      return;
    }
    setOtpSending(true);
    try {
      const res = await apiRequest<{
        ok: boolean;
        otpId: string;
        message: string;
        devOtpPreview?: string;
      }>('/api/public/demo-trials/send-otp', {
        method: 'POST',
        body: JSON.stringify({ email: trimmedEmail, fullName: fullName.trim() }),
      });
      setOtpId(res.otpId);
      setOtpInfo(res.message);
      setDevOtpPreview(res.devOtpPreview ?? null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'OTP bhejne me dikkat aayi.');
    } finally {
      setOtpSending(false);
    }
  };

  const handleVerifyOtp = async () => {
    if (!otpId) return;
    setError(null);
    setOtpVerifying(true);
    try {
      const res = await apiRequest<{
        ok: boolean;
        email: string;
        verificationToken: string;
        message: string;
      }>('/api/public/demo-trials/verify-otp', {
        method: 'POST',
        body: JSON.stringify({ otpId, otpCode: otpCode.trim() }),
      });
      setVerificationToken(res.verificationToken);
      setVerifiedEmail(res.email.toLowerCase());
      setOtpInfo(res.message);
      setDevOtpPreview(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'OTP verify nahi ho paya.');
    } finally {
      setOtpVerifying(false);
    }
  };

  const handleBookDemo = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!otpId || !verificationToken) {
      setError('Pehle apni Email ID par OTP bhejkar verify karein.');
      return;
    }
    setSubmitting(true);
    try {
      const res = await apiRequest<{
        ok: boolean;
        ticket: BookedTicket;
        liveMeetUrl: string;
      }>('/api/public/demo-trials/book', {
        method: 'POST',
        body: JSON.stringify({
          otpId,
          verificationToken,
          fullName: fullName.trim(),
          mobile: mobile.trim(),
          email: email.trim().toLowerCase(),
          orgType,
          orgName: orgName.trim(),
          state: stateName.trim(),
          district: district.trim(),
          expectedUsers: expectedUsers.trim(),
          slotDate,
          slotId,
        }),
      });
      setBookedTicket(res.ticket);
      setLiveMeetUrl(res.liveMeetUrl);
      setLoginMobile(res.ticket.mobileLoginId);
      setLoginPin(res.ticket.demoPin);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Demo account create nahi ho paya.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDemoLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError(null);
    setActiveSession(null);
    setLoginBusy(true);
    try {
      const res = await apiRequest<{
        ok: boolean;
        remainingSeconds: number;
        demoSession: BookedTicket;
      }>('/api/public/demo-trials/login', {
        method: 'POST',
        body: JSON.stringify({
          mobile: loginMobile.trim(),
          demoPin: loginPin.trim() || undefined,
        }),
      });
      setActiveSession({ ...res.demoSession, remainingSeconds: res.remainingSeconds });
    } catch (err) {
      setLoginError(err instanceof Error ? err.message : 'Demo account login failed.');
    } finally {
      setLoginBusy(false);
    }
  };

  const openLiveMeet = (ticket: BookedTicket) => {
    window.location.href = `/live-meet?demoMobile=${encodeURIComponent(ticket.mobileLoginId)}&ticket=${encodeURIComponent(ticket.ticketNumber)}&pin=${encodeURIComponent(ticket.demoPin)}`;
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-[#f8f6ff] via-[#f1ebff] to-[#ebe4ff] text-slate-900">
      {/* Top Poster Header */}
      <header className="relative overflow-hidden border-b border-purple-200/70 bg-white/90 backdrop-blur">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-4">
            {onHome && (
              <button
                type="button"
                onClick={onHome}
                className="inline-flex items-center gap-1.5 rounded-lg border border-purple-200 bg-purple-50 px-3 py-1.5 text-xs font-bold text-purple-800 hover:bg-purple-100"
              >
                <ArrowLeft className="h-3.5 w-3.5" /> Home
              </button>
            )}
            <div className="flex items-center gap-3">
              <BrandLogo />
              <div className="hidden h-8 w-px bg-purple-200 sm:block" />
              <div className="hidden text-xs font-bold leading-tight text-slate-700 sm:block">
                Digital Solutions for
                <br />
                Education, NGOs &amp; Organisations
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 rounded-full bg-gradient-to-r from-[#2e1065] via-[#4c1d95] to-[#5b21b6] px-4 py-2 text-xs font-extrabold text-amber-300 shadow-md">
            <Crown className="h-4 w-4 text-amber-400" />
            <span>India&apos;s Most Advanced Digital Platform</span>
          </div>
        </div>
      </header>

      {/* Main 2-Column Hero */}
      <main className="mx-auto max-w-7xl px-4 py-7 sm:px-6 lg:py-9">
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-12 lg:items-start">
          {/* LEFT COLUMN: Poster Showcase */}
          <div className="space-y-6 lg:col-span-7">
            <div>
              <p className="text-lg font-extrabold tracking-tight text-slate-900 sm:text-xl">
                Experience the Power of
              </p>
              <h1 className="mt-0.5 bg-gradient-to-r from-[#2e1065] via-[#4c1d95] to-[#6d28d9] bg-clip-text text-4xl font-black tracking-tight text-transparent sm:text-5xl">
                ELTNOY ERP
              </h1>
              <p className="mt-1 text-lg font-extrabold text-slate-800 sm:text-xl">
                for NGOs, Schools &amp; Academies
              </p>
              <p className="mt-2 flex flex-wrap items-center gap-2 text-sm font-bold text-slate-700">
                <span>Manage</span>
                <span className="text-amber-500">•</span>
                <span>Teach</span>
                <span className="text-amber-500">•</span>
                <span>Learn</span>
                <span className="text-amber-500">•</span>
                <span>Connect</span>
                <span className="text-amber-500">•</span>
                <span>Grow</span>
              </p>

              <div className="mt-4 flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => {
                    setRightTab('book');
                    document.getElementById('demo-form-card')?.scrollIntoView({ behavior: 'smooth' });
                  }}
                  className="inline-flex items-center gap-2.5 rounded-full bg-gradient-to-r from-[#3b0764] via-[#6d28d9] to-[#7c3aed] px-6 py-2.5 text-sm font-black text-white shadow-lg shadow-purple-400/40 transition hover:scale-[1.02]"
                >
                  <span className="grid h-6 w-6 place-items-center rounded-full bg-white text-[#4c1d95]">
                    <Play className="h-3.5 w-3.5 fill-current" />
                  </span>
                  <span>
                    Get a <span className="text-amber-300">FREE Demo</span>
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setRightTab('login')}
                  className="inline-flex items-center gap-2 rounded-full border border-purple-300 bg-white px-5 py-2.5 text-xs font-extrabold text-purple-900 shadow-sm hover:bg-purple-50"
                >
                  <KeyRound className="h-4 w-4 text-purple-700" />
                  Already Booked? Open Demo Account
                </button>
              </div>
            </div>

            {/* Laptop + Mobile ERP Preview */}
            <div className="relative rounded-3xl border border-purple-200/80 bg-gradient-to-br from-[#1e1b4b] via-[#312e81] to-[#4c1d95] p-4 shadow-2xl">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-12">
                {/* Laptop Screen */}
                <div className="overflow-hidden rounded-2xl border border-white/15 bg-[#0f172a] sm:col-span-8">
                  <div className="flex items-center justify-between border-b border-white/10 bg-[#1e1b4b] px-3 py-2">
                    <span className="text-[11px] font-black tracking-wide text-white">ELTNOY® ERP</span>
                    <div className="flex items-center gap-1.5">
                      <span className="h-2 w-2 rounded-full bg-emerald-400" />
                      <span className="text-[10px] font-semibold text-purple-200">Time-Slotted Live Sandbox</span>
                    </div>
                  </div>
                  <div className="grid grid-cols-12">
                    <div className="col-span-4 space-y-1 border-r border-white/10 bg-[#17153b] p-2 text-[10px] font-semibold text-purple-200">
                      {['Dashboard', 'Admissions', 'Students', 'Staff', 'Fees', 'Exams', 'LMS', 'Live Meet', 'Reports'].map((m, idx) => (
                        <div
                          key={m}
                          className={`rounded-md px-2 py-1 ${idx === 0 ? 'bg-purple-600 text-white font-bold' : 'hover:bg-white/5'}`}
                        >
                          {m}
                        </div>
                      ))}
                    </div>
                    <div className="col-span-8 p-3">
                      <div className="rounded-xl bg-gradient-to-r from-indigo-600 to-purple-600 p-2.5 text-white">
                        <div className="text-[9px] font-semibold text-purple-100">Welcome to</div>
                        <div className="text-sm font-black">ELTNOY ERP</div>
                      </div>
                      <div className="mt-2.5 grid grid-cols-4 gap-1.5">
                        {[
                          { label: 'Students', color: 'bg-blue-500' },
                          { label: 'Fees', color: 'bg-amber-500' },
                          { label: 'LMS', color: 'bg-violet-500' },
                          { label: 'Exams', color: 'bg-pink-500' },
                          { label: 'Live Meet', color: 'bg-emerald-500' },
                          { label: 'Hostel', color: 'bg-sky-500' },
                          { label: 'Transport', color: 'bg-yellow-500' },
                          { label: 'Reports', color: 'bg-indigo-500' },
                        ].map((t) => (
                          <div key={t.label} className={`${t.color} rounded-lg p-1.5 text-center text-[9px] font-extrabold text-white shadow-sm`}>
                            {t.label}
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Mobile Preview */}
                <div className="flex flex-col justify-between rounded-2xl border-2 border-white/25 bg-white p-3 text-slate-900 shadow-lg sm:col-span-4">
                  <div>
                    <div className="rounded-xl bg-gradient-to-r from-[#4c1d95] to-[#7c3aed] px-3 py-2 text-center text-xs font-black text-white">
                      ELTNOY Mobile App
                    </div>
                    <div className="mt-2.5 grid grid-cols-2 gap-1.5">
                      {['My Classes', 'Live Class', 'Exam', 'Fees', 'Notes', 'More'].map((item) => (
                        <div key={item} className="rounded-lg border border-purple-100 bg-purple-50/70 p-2 text-center text-[10px] font-bold text-purple-900">
                          {item}
                        </div>
                      ))}
                    </div>
                  </div>
                  <div className="mt-3 rounded-lg bg-emerald-50 px-2 py-1.5 text-center text-[10px] font-bold text-emerald-800">
                    Android + Web Synced
                  </div>
                </div>
              </div>
            </div>

            {/* 8 Product Tiles */}
            <div className="grid grid-cols-4 gap-2.5 sm:grid-cols-8">
              {PRODUCT_TILES.map((tile) => {
                const Icon = tile.icon;
                return (
                  <div
                    key={tile.label}
                    className={`flex flex-col items-center justify-center rounded-2xl bg-gradient-to-br ${tile.bg} p-2.5 text-center text-white shadow-md`}
                  >
                    <Icon className="h-5 w-5" />
                    <span className="mt-1.5 text-[10px] font-extrabold leading-tight">{tile.label}</span>
                  </div>
                );
              })}
            </div>

            {/* Time-Slot Policy Callout */}
            <div className="rounded-2xl border border-purple-200 bg-white/90 p-4 shadow-sm">
              <div className="flex items-start gap-3">
                <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-purple-100 text-purple-800">
                  <Clock className="h-5 w-5" />
                </span>
                <div className="text-xs leading-relaxed text-slate-700">
                  <p className="font-black text-purple-950">How ELTNOY Time-Slotted Demo Account Works:</p>
                  <p className="mt-1">
                    1. Verify your <strong>Email via 6-digit OTP</strong> → your <strong>Mobile Number</strong> becomes your Demo Account ID.
                    <br />
                    2. Receive instant <strong>Confirmation Email</strong> with Ticket Number, Demo PIN, Time Slot &amp; Live Meet Link.
                    <br />
                    3. Demo Account opens <strong>strictly during your booked time slot</strong> (auto-locks before &amp; after slot).
                    <br />
                    4. After demo completion, receive a <strong>Thank You &amp; Company Rating</strong> link on email.
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* RIGHT COLUMN: Request a FREE DEMO / Demo Account Login Card */}
          <div id="demo-form-card" className="lg:col-span-5">
            <div className="overflow-hidden rounded-3xl border border-purple-200 bg-white shadow-2xl shadow-purple-900/10">
              {/* Purple Poster Form Header */}
              <div className="bg-gradient-to-r from-[#4c1d95] via-[#6d28d9] to-[#7c3aed] px-6 py-5 text-white">
                <div className="flex items-center gap-3">
                  <span className="grid h-12 w-12 place-items-center rounded-2xl bg-white/15 backdrop-blur">
                    <Video className="h-6 w-6 text-amber-300" />
                  </span>
                  <div>
                    <div className="text-sm font-bold text-purple-100">Request a</div>
                    <div className="text-2xl font-black tracking-tight text-amber-300">FREE DEMO</div>
                  </div>
                </div>
                {/* Mode Toggle */}
                <div className="mt-4 grid grid-cols-2 gap-1.5 rounded-xl bg-black/20 p-1 text-xs font-bold">
                  <button
                    type="button"
                    onClick={() => setRightTab('book')}
                    className={`rounded-lg py-2 transition ${rightTab === 'book' ? 'bg-white text-purple-900 shadow' : 'text-purple-100 hover:bg-white/10'}`}
                  >
                    Create Demo Account
                  </button>
                  <button
                    type="button"
                    onClick={() => setRightTab('login')}
                    className={`rounded-lg py-2 transition ${rightTab === 'login' ? 'bg-white text-purple-900 shadow' : 'text-purple-100 hover:bg-white/10'}`}
                  >
                    Demo Account Login
                  </button>
                </div>
              </div>

              <div className="p-5 sm:p-6">
                {rightTab === 'book' ? (
                  bookedTicket ? (
                    /* Confirmation Card */
                    <div className="space-y-4">
                      <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-emerald-950">
                        <div className="flex items-center gap-2 text-sm font-black text-emerald-800">
                          <CheckCircle2 className="h-5 w-5 text-emerald-600" />
                          Demo Account Created &amp; Confirmation Emailed!
                        </div>
                        <p className="mt-1 text-xs text-emerald-800">
                          Confirmation mail has been sent to <strong>{bookedTicket.email}</strong>.
                        </p>
                      </div>

                      <div className="space-y-2.5 rounded-2xl border border-purple-200 bg-purple-50/70 p-4 text-xs">
                        {[
                          { label: 'Ticket Number', value: bookedTicket.ticketNumber },
                          { label: 'Demo Account ID (Mobile)', value: bookedTicket.mobileLoginId },
                          { label: 'Demo Access PIN', value: bookedTicket.demoPin },
                          { label: 'Booked Slot', value: `${bookedTicket.slotDate} · ${bookedTicket.slotLabel}` },
                          { label: 'Live Meet Room', value: bookedTicket.meetRoomCode },
                        ].map((row) => (
                          <div key={row.label} className="flex items-center justify-between gap-2 border-b border-purple-100 pb-2 last:border-0 last:pb-0">
                            <span className="font-semibold text-slate-600">{row.label}</span>
                            <div className="flex items-center gap-1.5">
                              <span className="font-mono font-black text-purple-950">{row.value}</span>
                              <button
                                type="button"
                                onClick={() => handleCopy(row.label, row.value)}
                                className="rounded p-1 text-purple-700 hover:bg-purple-100"
                                title="Copy"
                              >
                                {copiedField === row.label ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>

                      <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-[11px] font-semibold text-amber-900">
                        <Lock className="mr-1 inline h-3.5 w-3.5" />
                        Demo Account aapke booked time slot par hi open hoga. Time nikalne ke baad login auto-block ho jayega.
                      </div>

                      <div className="flex flex-col gap-2.5">
                        <button
                          type="button"
                          onClick={() => openLiveMeet(bookedTicket)}
                          className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#4c1d95] to-[#7c3aed] px-5 py-3 text-sm font-black text-white shadow-lg hover:opacity-95"
                        >
                          <Video className="h-4 w-4" /> Open Demo Account in Live Meet →
                        </button>
                        <button
                          type="button"
                          onClick={() => setRightTab('login')}
                          className="w-full rounded-xl border border-purple-200 py-2.5 text-xs font-bold text-purple-800 hover:bg-purple-50"
                        >
                          Test Time-Slotted Login Here
                        </button>
                        {liveMeetUrl && (
                          <button
                            type="button"
                            onClick={() => {
                              setBookedTicket(null);
                              setOtpId(null);
                              setVerificationToken(null);
                              setVerifiedEmail(null);
                              setOtpCode('');
                            }}
                            className="text-xs font-semibold text-slate-500 hover:text-purple-800 hover:underline"
                          >
                            Book another demo slot
                          </button>
                        )}
                      </div>
                    </div>
                  ) : (
                    /* Booking Form with Email OTP + Time Slot */
                    <form onSubmit={handleBookDemo} className="space-y-3.5">
                      {error && (
                        <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs font-semibold text-rose-800">
                          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                          <span>{error}</span>
                        </div>
                      )}

                      {/* Full Name */}
                      <div className="relative">
                        <User className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-purple-700" />
                        <input
                          type="text"
                          required
                          value={fullName}
                          onChange={(e) => setFullName(e.target.value)}
                          placeholder="Full Name *"
                          className="w-full rounded-xl border border-slate-200 bg-slate-50/70 py-2.5 pl-10 pr-3 text-sm font-medium text-slate-900 focus:border-purple-500 focus:bg-white focus:outline-none"
                        />
                      </div>

                      {/* Mobile Number (becomes Demo Account Login ID) */}
                      <div>
                        <div className="relative">
                          <Phone className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-purple-700" />
                          <input
                            type="tel"
                            required
                            value={mobile}
                            onChange={(e) => setMobile(e.target.value)}
                            placeholder="Mobile Number * (10 digits — becomes Demo ID)"
                            className="w-full rounded-xl border border-slate-200 bg-slate-50/70 py-2.5 pl-10 pr-3 text-sm font-medium text-slate-900 focus:border-purple-500 focus:bg-white focus:outline-none"
                          />
                        </div>
                      </div>

                      {/* Email ID + Send OTP */}
                      <div className="space-y-2">
                        <div className="flex gap-2">
                          <div className="relative flex-1">
                            <Mail className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-purple-700" />
                            <input
                              type="email"
                              required
                              value={email}
                              onChange={(e) => setEmail(e.target.value)}
                              placeholder="Email ID *"
                              className="w-full rounded-xl border border-slate-200 bg-slate-50/70 py-2.5 pl-10 pr-3 text-sm font-medium text-slate-900 focus:border-purple-500 focus:bg-white focus:outline-none"
                            />
                          </div>
                          <button
                            type="button"
                            disabled={otpSending || Boolean(verificationToken)}
                            onClick={handleSendOtp}
                            className={`shrink-0 rounded-xl px-3.5 py-2.5 text-xs font-extrabold text-white transition ${
                              verificationToken
                                ? 'bg-emerald-600'
                                : 'bg-purple-700 hover:bg-purple-800 disabled:opacity-60'
                            }`}
                          >
                            {verificationToken ? '✓ Verified' : otpSending ? 'Sending…' : otpId ? 'Resend OTP' : 'Send OTP'}
                          </button>
                        </div>

                        {otpId && !verificationToken && (
                          <div className="flex gap-2 rounded-xl border border-purple-200 bg-purple-50/70 p-2.5">
                            <input
                              type="text"
                              inputMode="numeric"
                              maxLength={6}
                              value={otpCode}
                              onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                              placeholder="Enter 6-digit Email OTP"
                              className="flex-1 rounded-lg border border-purple-200 bg-white px-3 py-1.5 font-mono text-sm font-bold tracking-widest text-purple-950 focus:border-purple-500 focus:outline-none"
                            />
                            <button
                              type="button"
                              disabled={otpVerifying || otpCode.length !== 6}
                              onClick={handleVerifyOtp}
                              className="rounded-lg bg-emerald-600 px-3.5 py-1.5 text-xs font-extrabold text-white hover:bg-emerald-700 disabled:opacity-50"
                            >
                              {otpVerifying ? 'Checking…' : 'Verify OTP'}
                            </button>
                          </div>
                        )}

                        {otpInfo && (
                          <p className={`text-[11px] font-bold ${verificationToken ? 'text-emerald-700' : 'text-purple-800'}`}>
                            {otpInfo}
                          </p>
                        )}
                        {devOtpPreview && !verificationToken && (
                          <p className="rounded-lg bg-amber-50 px-2.5 py-1 text-[11px] font-bold text-amber-800">
                            Local Dev OTP Preview: <span className="font-mono">{devOtpPreview}</span>
                          </p>
                        )}
                      </div>

                      {/* Organisation Type */}
                      <div className="space-y-1.5">
                        <div className="relative">
                          <Building2 className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-purple-700" />
                          <select
                            value={orgType}
                            onChange={(e) => setOrgType(e.target.value as 'NGO' | 'School' | 'Academy' | 'Other')}
                            className="w-full rounded-xl border border-slate-200 bg-slate-50/70 py-2.5 pl-10 pr-3 text-sm font-semibold text-slate-900 focus:border-purple-500 focus:bg-white focus:outline-none"
                          >
                            <option value="NGO">NGO</option>
                            <option value="School">School</option>
                            <option value="Academy">Academy</option>
                            <option value="Other">Other</option>
                          </select>
                        </div>
                        <div className="flex flex-wrap items-center gap-3 px-1 text-xs font-semibold text-slate-700">
                          {(['NGO', 'School', 'Academy', 'Other'] as const).map((type) => (
                            <label key={type} className="inline-flex cursor-pointer items-center gap-1.5">
                              <input
                                type="radio"
                                name="orgTypeQuick"
                                checked={orgType === type}
                                onChange={() => setOrgType(type)}
                                className="accent-purple-700"
                              />
                              <span>{type}</span>
                            </label>
                          ))}
                        </div>
                      </div>

                      {/* Organisation / Institute Name */}
                      <div className="relative">
                        <Landmark className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-purple-700" />
                        <input
                          type="text"
                          required
                          value={orgName}
                          onChange={(e) => setOrgName(e.target.value)}
                          placeholder="Organisation Name *"
                          className="w-full rounded-xl border border-slate-200 bg-slate-50/70 py-2.5 pl-10 pr-3 text-sm font-medium text-slate-900 focus:border-purple-500 focus:bg-white focus:outline-none"
                        />
                      </div>

                      {/* State + District */}
                      <div className="grid grid-cols-2 gap-2.5">
                        <div className="relative">
                          <MapPin className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-purple-700" />
                          <select
                            required
                            value={stateName}
                            onChange={(e) => setStateName(e.target.value)}
                            className="w-full rounded-xl border border-slate-200 bg-slate-50/70 py-2.5 pl-9 pr-2 text-xs font-semibold text-slate-900 focus:border-purple-500 focus:bg-white focus:outline-none"
                          >
                            <option value="">State *</option>
                            {INDIAN_STATES.map((st) => (
                              <option key={st} value={st}>{st}</option>
                            ))}
                          </select>
                        </div>
                        <div className="relative">
                          <MapPin className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-purple-700" />
                          <input
                            type="text"
                            required
                            value={district}
                            onChange={(e) => setDistrict(e.target.value)}
                            placeholder="District *"
                            className="w-full rounded-xl border border-slate-200 bg-slate-50/70 py-2.5 pl-9 pr-3 text-xs font-semibold text-slate-900 focus:border-purple-500 focus:bg-white focus:outline-none"
                          />
                        </div>
                      </div>

                      {/* Expected Users */}
                      <div className="relative">
                        <Users className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-purple-700" />
                        <select
                          required
                          value={expectedUsers}
                          onChange={(e) => setExpectedUsers(e.target.value)}
                          className="w-full rounded-xl border border-slate-200 bg-slate-50/70 py-2.5 pl-10 pr-3 text-sm font-semibold text-slate-900 focus:border-purple-500 focus:bg-white focus:outline-none"
                        >
                          <option value="Up to 250 Users">Expected Users: Up to 250 Users</option>
                          <option value="250 – 1,000 Users">Expected Users: 250 – 1,000 Users</option>
                          <option value="1,000 – 5,000 Users">Expected Users: 1,000 – 5,000 Users</option>
                          <option value="5,000+ Users">Expected Users: 5,000+ Users</option>
                        </select>
                      </div>

                      {/* Demo Date & Time Slot */}
                      <div className="rounded-2xl border border-purple-200 bg-purple-50/60 p-3">
                        <div className="mb-2 flex flex-wrap items-center justify-between gap-1.5 text-xs font-extrabold text-purple-950">
                          <span className="inline-flex items-center gap-1.5">
                            <Calendar className="h-3.5 w-3.5 text-purple-700" />
                            Choose Your Demo Date &amp; Time Slot *
                          </span>
                          {availabilityLoading ? (
                            <span className="text-[10px] font-bold text-purple-600">Checking live slots…</span>
                          ) : dayAvailability ? (
                            <span
                              className={`rounded-full px-2 py-0.5 text-[10px] font-black ${
                                dayAvailability.availableCount > 0
                                  ? 'bg-emerald-100 text-emerald-800'
                                  : 'bg-rose-100 text-rose-800'
                              }`}
                            >
                              {dayAvailability.isWeekdayDisabled
                                ? 'Weekly Off'
                                : dayAvailability.availableCount > 0
                                  ? `${dayAvailability.availableCount} slots available`
                                  : 'No slots available'}
                            </span>
                          ) : null}
                        </div>
                        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                          <input
                            type="date"
                            required
                            min={getTodayIstDate()}
                            value={slotDate}
                            onChange={(e) => setSlotDate(e.target.value)}
                            className="w-full rounded-xl border border-purple-200 bg-white px-3 py-2 text-xs font-bold text-slate-900 focus:border-purple-500 focus:outline-none"
                          />
                          <select
                            required
                            value={slotId}
                            onChange={(e) => setSlotId(e.target.value)}
                            className="w-full rounded-xl border border-purple-200 bg-white px-2.5 py-2 text-xs font-bold text-slate-900 focus:border-purple-500 focus:outline-none"
                          >
                            {(dayAvailability?.slots ?? DEMO_SLOTS.map((s) => ({ ...s, status: 'available' as const }))).map((slot) => {
                              const disabled = slot.status !== 'available';
                              const suffix =
                                slot.status === 'booked'
                                  ? ' (Booked)'
                                  : slot.status === 'blocked' || slot.status === 'unavailable' || slot.status === 'disabled'
                                    ? ' (Unavailable)'
                                    : slot.status === 'past'
                                      ? ' (Time Passed)'
                                      : '';
                              return (
                                <option key={slot.id} value={slot.id} disabled={disabled}>
                                  {slot.label}{suffix}
                                </option>
                              );
                            })}
                          </select>
                        </div>
                        {dayAvailability && dayAvailability.availableCount === 0 ? (
                          <p className="mt-1.5 text-[10px] font-bold text-rose-700">
                            Is date par koi live demo slot available nahi hai. Kripya koi doosri date chunein.
                          </p>
                        ) : (
                          <p className="mt-1.5 text-[10px] font-semibold text-purple-800">
                            Strict Time-Slot Access: Demo account sirf isi slot par open hoga.
                          </p>
                        )}
                      </div>

                      <button
                        type="submit"
                        disabled={submitting || !verificationToken || (dayAvailability !== null && dayAvailability.availableCount === 0)}
                        className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-gradient-to-r from-[#4c1d95] via-[#6d28d9] to-[#7c3aed] py-3 text-sm font-black text-white shadow-lg shadow-purple-500/30 transition hover:opacity-95 disabled:cursor-not-allowed disabled:opacity-55"
                      >
                        <Send className="h-4 w-4" />
                        {submitting ? 'Creating Demo Account…' : 'Request Demo Now'}
                      </button>

                      <p className="flex items-center justify-center gap-1.5 text-center text-xs font-bold text-emerald-700">
                        <CheckCircle2 className="h-4 w-4 shrink-0" />
                        Our Expert Will Contact You Within 24 Hours
                      </p>
                    </form>
                  )
                ) : (
                  /* TAB 2: Strict Time-Slotted Demo Account Login */
                  <div className="space-y-4">
                    <div className="rounded-2xl border border-purple-200 bg-purple-50/70 p-3.5 text-xs text-purple-950">
                      <p className="font-extrabold">Time-Slotted Demo Account Login</p>
                      <p className="mt-1 text-purple-800">
                        Apna registered <strong>10-digit Mobile Number</strong> aur confirmation email me mila <strong>Demo PIN</strong> enter karein. Account sirf booked slot me open hoga.
                      </p>
                    </div>

                    {loginError && (
                      <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs font-bold text-rose-800">
                        <Lock className="mt-0.5 h-4 w-4 shrink-0" />
                        <span>{loginError}</span>
                      </div>
                    )}

                    {activeSession ? (
                      <div className="space-y-3 rounded-2xl border border-emerald-200 bg-emerald-50 p-4">
                        <div className="flex items-center justify-between">
                          <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-600 px-2.5 py-1 text-[11px] font-black text-white">
                            <Sparkles className="h-3.5 w-3.5" /> DEMO SLOT LIVE
                          </span>
                          <span className="font-mono text-xs font-black text-emerald-900">
                            Expires in {formatRemaining(activeSession.remainingSeconds)}
                          </span>
                        </div>
                        <div className="text-xs text-emerald-950">
                          <p className="font-black">{activeSession.fullName} — {activeSession.orgName}</p>
                          <p className="mt-0.5 font-mono text-[11px]">Ticket: {activeSession.ticketNumber} · Room: {activeSession.meetRoomCode}</p>
                        </div>
                        <button
                          type="button"
                          onClick={() => openLiveMeet(activeSession)}
                          className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-700 py-2.5 text-sm font-black text-white hover:bg-emerald-800"
                        >
                          <Video className="h-4 w-4" /> Enter Live Demo Room Now →
                        </button>
                      </div>
                    ) : (
                      <form onSubmit={handleDemoLogin} className="space-y-3">
                        <div className="relative">
                          <Phone className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-purple-700" />
                          <input
                            type="tel"
                            required
                            value={loginMobile}
                            onChange={(e) => setLoginMobile(e.target.value)}
                            placeholder="Registered Mobile Number (Demo Account ID)"
                            className="w-full rounded-xl border border-slate-200 bg-slate-50/70 py-2.5 pl-10 pr-3 text-sm font-semibold text-slate-900 focus:border-purple-500 focus:bg-white focus:outline-none"
                          />
                        </div>
                        <div className="relative">
                          <KeyRound className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-purple-700" />
                          <input
                            type="text"
                            value={loginPin}
                            onChange={(e) => setLoginPin(e.target.value)}
                            placeholder="6-Digit Demo PIN (from confirmation email)"
                            className="w-full rounded-xl border border-slate-200 bg-slate-50/70 py-2.5 pl-10 pr-3 font-mono text-sm font-semibold text-slate-900 focus:border-purple-500 focus:bg-white focus:outline-none"
                          />
                        </div>
                        <button
                          type="submit"
                          disabled={loginBusy}
                          className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-gradient-to-r from-[#4c1d95] to-[#7c3aed] py-3 text-sm font-black text-white shadow-md hover:opacity-95 disabled:opacity-60"
                        >
                          <ShieldCheck className="h-4 w-4" />
                          {loginBusy ? 'Verifying Slot Window…' : 'Open Demo Account'}
                        </button>
                      </form>
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Key Features Section */}
        <section className="mt-10 rounded-3xl border border-purple-200/80 bg-white/90 p-6 shadow-sm">
          <div className="flex justify-center">
            <span className="rounded-full bg-gradient-to-r from-[#3b0764] to-[#6d28d9] px-7 py-1.5 text-sm font-black text-white shadow">
              Key Features
            </span>
          </div>
          <div className="mt-5 grid grid-cols-2 gap-x-6 gap-y-3 sm:grid-cols-4">
            {KEY_FEATURES.map((feat) => (
              <div key={feat} className="flex items-center gap-2 text-xs font-bold text-slate-800 sm:text-sm">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                <span>{feat}</span>
              </div>
            ))}
          </div>
        </section>

        {/* Purple Stats Strip */}
        <section className="mt-6 rounded-2xl bg-gradient-to-r from-[#2e1065] via-[#4c1d95] to-[#3b0764] px-5 py-5 text-white shadow-xl">
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
            {STATS_ITEMS.map((item) => (
              <div key={item.label} className="border-white/15 text-center sm:border-r sm:last:border-r-0">
                <div className="text-xl font-black text-amber-300">{item.value}</div>
                <div className="mt-0.5 text-[11px] font-semibold text-purple-100">{item.label}</div>
              </div>
            ))}
          </div>
        </section>

        {/* Bottom Contact Strip */}
        <footer className="mt-6 flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-purple-200 bg-white px-5 py-3.5 shadow-sm">
          <a
            href="https://www.eltnoy.com"
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-2 rounded-full bg-[#4c1d95] px-4 py-1.5 text-xs font-extrabold text-white"
          >
            <Globe className="h-3.5 w-3.5" /> www.eltnoy.com
          </a>
          <div className="flex items-center gap-2 text-xs font-extrabold text-slate-800">
            <Headphones className="h-4 w-4 text-purple-700" /> 24×7 Support · 08062180615
          </div>
          <div className="flex items-center gap-2 text-xs font-extrabold text-slate-800">
            <Mail className="h-4 w-4 text-purple-700" /> support@eltnoy.com
          </div>
          <button
            type="button"
            onClick={() => {
              setRightTab('book');
              document.getElementById('demo-form-card')?.scrollIntoView({ behavior: 'smooth' });
            }}
            className="inline-flex items-center gap-2 rounded-full bg-amber-400 px-5 py-2 text-xs font-black text-purple-950 shadow hover:bg-amber-300"
          >
            <Calendar className="h-3.5 w-3.5" /> Book Your Demo Today!
          </button>
        </footer>
      </main>
    </div>
  );
};
