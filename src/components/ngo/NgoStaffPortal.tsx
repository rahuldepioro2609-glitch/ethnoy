import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { NgoForgotPasswordModal } from './NgoForgotPasswordModal';
import {
  ArrowLeft,
  BadgeCheck,
  Bell,
  Briefcase,
  Building2,
  CheckCircle2,
  ClipboardList,
  Eye,
  EyeOff,
  FileText,
  GraduationCap,
  HeartHandshake,
  IdCard,
  Loader2,
  LogOut,
  MapPin,
  Printer,
  RefreshCw,
  Search,
  Send,
  ShieldCheck,
  UserCheck,
  UserPlus,
  Users,
} from 'lucide-react';

interface StaffProfile {
  id: string;
  staff_code: string;
  institute_id: string;
  username: string;
  full_name: string;
  email: string;
  mobile: string;
  designation: string;
  department: string;
  location: string;
  role_label: string;
  status: string;
  last_login_at: string | null;
  login_count: number;
  created_at: string;
}

interface StaffInstitute {
  id: string;
  name: string;
  slug: string;
  tagline: string;
}

interface StaffReport {
  id: string;
  title: string;
  category: string;
  summary: string;
  location: string;
  beneficiaries_count: number;
  status: string;
  review_notes: string;
  created_at: string;
  updated_at: string;
}

interface StaffNotice {
  id: string;
  title: string;
  category: string;
  summary: string;
  badge_text: string;
  published_date: string;
  created_at: string;
}

interface StaffVolunteerRow {
  user_id: string;
  volunteer_code: string;
  display_name: string;
  contact_email: string | null;
  city: string;
  state: string;
  occupation: string;
  availability: string;
  verification_status: string;
  created_at: string;
}

interface StaffStudentRow {
  user_id: string;
  student_code: string;
  full_name: string;
  class_or_course: string;
  city: string;
  state: string;
  verification_status: string;
  created_at: string;
}

interface StaffDashboardData {
  staff: StaffProfile;
  institute: StaffInstitute | null;
  stats: {
    studentsCount: number;
    volunteersCount: number;
    reportsCount: number;
    reviewedReportsCount: number;
    noticesCount: number;
    verifiedDonationsPaise: number;
  };
  students: StaffStudentRow[];
  volunteers: StaffVolunteerRow[];
  recentNotices: StaffNotice[];
  reports: StaffReport[];
}

interface NgoStaffPortalProps {
  siteSlug?: string;
  onBack?: () => void;
}

type StaffTab = 'overview' | 'reports' | 'id_card' | 'volunteers' | 'students' | 'notices' | 'profile';

const REPORT_CATEGORY_LABELS: Record<string, string> = {
  field_visit: 'Field Visit',
  office_work: 'Office / Admin',
  event: 'Camp / Event',
  outreach: 'Community Outreach',
  support: 'Beneficiary Support',
};

function formatDate(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return String(iso);
  return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
}

export const NgoStaffPortal: React.FC<NgoStaffPortalProps> = ({ siteSlug: propSiteSlug, onBack }) => {
  const initialSiteSlug = useMemo(() => {
    try {
      return new URLSearchParams(window.location.search).get('site')?.trim() || propSiteSlug?.trim() || '';
    } catch {
      return propSiteSlug?.trim() || '';
    }
  }, [propSiteSlug]);

  const [siteSlug, setSiteSlug] = useState(initialSiteSlug);
  const [authTab, setAuthTab] = useState<'login' | 'register'>('login');
  const [checkingSession, setCheckingSession] = useState(true);
  const [dashboard, setDashboard] = useState<StaffDashboardData | null>(null);
  const [activeTab, setActiveTab] = useState<StaffTab>('overview');

  // Login state
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [forgotPasswordOpen, setForgotPasswordOpen] = useState(false);
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [authSuccess, setAuthSuccess] = useState<string | null>(null);

  // Register state
  const [regForm, setRegForm] = useState({
    fullName: '',
    username: '',
    email: '',
    mobile: '',
    designation: 'Field Coordinator',
    department: 'Operations',
    location: '',
    roleLabel: 'staff' as 'staff' | 'coordinator' | 'manager' | 'accountant',
    password: '',
  });
  const [showRegPassword, setShowRegPassword] = useState(false);

  // Report form state
  const [reportForm, setReportForm] = useState({
    title: '',
    category: 'field_visit' as 'field_visit' | 'office_work' | 'event' | 'outreach' | 'support',
    location: '',
    beneficiariesCount: '0',
    summary: '',
  });
  const [reportSaving, setReportSaving] = useState(false);
  const [reportFeedback, setReportFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Profile form state
  const [profileForm, setProfileForm] = useState({
    fullName: '',
    mobile: '',
    designation: '',
    department: '',
    location: '',
  });
  const [profileSaving, setProfileSaving] = useState(false);
  const [profileFeedback, setProfileFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Directory search
  const [searchQuery, setSearchQuery] = useState('');

  const loadDashboard = useCallback(async () => {
    try {
      const res = await fetch('/api/ngo/staff/dashboard', { credentials: 'include' });
      if (!res.ok) {
        setDashboard(null);
        return false;
      }
      const data = (await res.json().catch(() => ({}))) as StaffDashboardData;
      setDashboard(data);
      if (data.staff) {
        setProfileForm({
          fullName: data.staff.full_name || '',
          mobile: data.staff.mobile || '',
          designation: data.staff.designation || '',
          department: data.staff.department || '',
          location: data.staff.location || '',
        });
      }
      if (data.institute?.slug && !siteSlug) {
        setSiteSlug(data.institute.slug);
      }
      return true;
    } catch {
      setDashboard(null);
      return false;
    } finally {
      setCheckingSession(false);
    }
  }, [siteSlug]);

  useEffect(() => {
    void loadDashboard();
  }, [loadDashboard]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setAuthSuccess(null);
    if (!identifier.trim() || !password) {
      setAuthError('Please enter your Staff ID / Username / Email and password.');
      return;
    }
    setAuthLoading(true);
    try {
      const res = await fetch('/api/ngo/staff/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          identifier: identifier.trim(),
          password,
          siteSlug: siteSlug.trim() || undefined,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setAuthError(data.error || 'Login failed. Please check your credentials.');
        return;
      }
      setPassword('');
      await loadDashboard();
    } catch {
      setAuthError('Network error while signing in. Please try again.');
    } finally {
      setAuthLoading(false);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setAuthSuccess(null);
    if (!siteSlug.trim()) {
      setAuthError('NGO Site Slug is required (e.g. growindiango). Open this page from your NGO website or enter the NGO slug.');
      return;
    }
    if (regForm.password.length < 12) {
      setAuthError('Password must be at least 12 characters long.');
      return;
    }
    setAuthLoading(true);
    try {
      const res = await fetch('/api/ngo/staff/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          siteSlug: siteSlug.trim(),
          ...regForm,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setAuthError(data.error || 'Registration failed.');
        return;
      }
      const code = data.staff?.staff_code ? ` (Staff ID: ${data.staff.staff_code})` : '';
      setAuthSuccess(
        `${data.message || 'Staff access request submitted.'}${code} Once approved by Super Admin or NGO Admin, sign in here.`,
      );
      setRegForm({
        fullName: '',
        username: '',
        email: '',
        mobile: '',
        designation: 'Field Coordinator',
        department: 'Operations',
        location: '',
        roleLabel: 'staff',
        password: '',
      });
      setAuthTab('login');
    } catch {
      setAuthError('Network error while submitting staff registration.');
    } finally {
      setAuthLoading(false);
    }
  };

  const handleLogout = async () => {
    await fetch('/api/ngo/staff/logout', { method: 'POST', credentials: 'include' }).catch(() => {});
    setDashboard(null);
    setActiveTab('overview');
  };

  const handleCreateReport = async (e: React.FormEvent) => {
    e.preventDefault();
    setReportFeedback(null);
    if (!reportForm.title.trim() || !reportForm.summary.trim()) {
      setReportFeedback({ type: 'err', text: 'Title and work summary are required.' });
      return;
    }
    setReportSaving(true);
    try {
      const res = await fetch('/api/ngo/staff/reports', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          title: reportForm.title.trim(),
          category: reportForm.category,
          location: reportForm.location.trim(),
          beneficiariesCount: Number(reportForm.beneficiariesCount) || 0,
          summary: reportForm.summary.trim(),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setReportFeedback({ type: 'err', text: data.error || 'Failed to submit report.' });
        return;
      }
      setReportForm({ title: '', category: 'field_visit', location: '', beneficiariesCount: '0', summary: '' });
      setReportFeedback({ type: 'ok', text: 'Report submitted and synced to NGO Admin & Super Admin!' });
      await loadDashboard();
    } catch {
      setReportFeedback({ type: 'err', text: 'Network error while submitting report.' });
    } finally {
      setReportSaving(false);
    }
  };

  const handleUpdateProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setProfileFeedback(null);
    setProfileSaving(true);
    try {
      const res = await fetch('/api/ngo/staff/profile', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(profileForm),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setProfileFeedback({ type: 'err', text: data.error || 'Could not update profile.' });
        return;
      }
      setProfileFeedback({ type: 'ok', text: 'Profile updated successfully.' });
      await loadDashboard();
    } catch {
      setProfileFeedback({ type: 'err', text: 'Network error while saving profile.' });
    } finally {
      setProfileSaving(false);
    }
  };

  const volunteerLoginUrl = `/ngo/volunteer?mode=login${siteSlug ? `&site=${encodeURIComponent(siteSlug)}` : ''}`;

  if (checkingSession) {
    return (
      <div className="min-h-screen bg-slate-950 flex items-center justify-center p-6">
        <div className="flex flex-col items-center gap-3 text-slate-300">
          <Loader2 className="h-8 w-8 animate-spin text-amber-400" />
          <p className="text-sm font-medium">Loading NGO Staff Portal...</p>
        </div>
      </div>
    );
  }

  // =========================================================================
  // UNAUTHENTICATED: MODERN SPLIT-SCREEN STAFF LOGIN / ACCESS REQUEST PORTAL
  // =========================================================================
  if (!dashboard) {
    return (
      <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col">
        {/* Top utility bar */}
        <header className="border-b border-white/10 bg-slate-900/70 backdrop-blur-md">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="h-9 w-9 rounded-xl bg-gradient-to-br from-amber-500 to-orange-600 flex items-center justify-center shadow-lg shadow-orange-500/20">
                <Briefcase className="h-5 w-5 text-white" />
              </div>
              <div>
                <div className="text-sm font-bold tracking-tight text-white">NGO Staff Portal</div>
                <div className="text-[11px] text-slate-400">
                  {siteSlug ? `Connected NGO: ${siteSlug}` : 'Authorized Staff & Coordinator Workspace'}
                </div>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <a
                href={volunteerLoginUrl}
                className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-1.5 text-xs font-semibold text-emerald-300 hover:bg-emerald-500/20 transition"
              >
                <HeartHandshake className="h-3.5 w-3.5" /> Volunteer Login
              </a>
              {onBack && (
                <button
                  type="button"
                  onClick={onBack}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/5 px-3 py-1.5 text-xs font-semibold text-slate-200 hover:bg-white/10 transition"
                >
                  <ArrowLeft className="h-3.5 w-3.5" /> Back
                </button>
              )}
            </div>
          </div>
        </header>

        <main className="flex-1 flex items-center justify-center p-4 sm:p-8">
          <div className="w-full max-w-5xl grid grid-cols-1 lg:grid-cols-12 rounded-3xl overflow-hidden border border-white/10 shadow-2xl bg-slate-900">
            {/* Left Brand / Value Panel */}
            <div className="lg:col-span-5 relative bg-gradient-to-br from-amber-600 via-orange-600 to-rose-700 p-8 sm:p-10 flex flex-col justify-between text-white overflow-hidden">
              <div className="absolute -top-24 -right-24 h-64 w-64 rounded-full bg-white/10 blur-3xl pointer-events-none" />
              <div className="absolute -bottom-24 -left-24 h-64 w-64 rounded-full bg-amber-300/20 blur-3xl pointer-events-none" />

              <div className="relative z-10 space-y-6">
                <span className="inline-flex items-center gap-2 rounded-full bg-white/15 px-3.5 py-1 text-xs font-semibold tracking-wide uppercase backdrop-blur-sm">
                  <ShieldCheck className="h-3.5 w-3.5" /> Super Admin Verified Access
                </span>

                <div className="space-y-2">
                  <h1 className="text-3xl font-extrabold tracking-tight leading-tight">
                    Staff Workspace &amp; Field Operations
                  </h1>
                  <p className="text-sm text-amber-50/90 leading-relaxed">
                    Sign in with your Staff ID, username, or email to submit daily field reports, access your printable
                    Digital Staff ID Card, and coordinate volunteers &amp; students.
                  </p>
                </div>

                <div className="space-y-3 pt-2">
                  {[
                    { icon: IdCard, title: 'Digital Staff ID Card', desc: 'Instant verified ID card with unique STF code' },
                    { icon: ClipboardList, title: 'Daily Field & Office Reports', desc: 'Synced live with NGO Admin & Super Admin' },
                    { icon: Users, title: 'Volunteer & Student Directory', desc: 'Track registered beneficiaries and field teams' },
                  ].map((item) => (
                    <div key={item.title} className="flex items-start gap-3 rounded-2xl bg-black/15 p-3 backdrop-blur-sm">
                      <div className="h-8 w-8 rounded-lg bg-white/15 flex items-center justify-center shrink-0">
                        <item.icon className="h-4 w-4 text-amber-100" />
                      </div>
                      <div>
                        <div className="text-xs font-bold text-white">{item.title}</div>
                        <div className="text-[11px] text-amber-100/80">{item.desc}</div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="relative z-10 pt-8 mt-6 border-t border-white/20 flex items-center justify-between text-xs text-amber-100/90">
                <span>All staff activity is centrally synced</span>
                <span className="font-semibold">ELTNOY Cloud</span>
              </div>
            </div>

            {/* Right Auth Form Panel */}
            <div className="lg:col-span-7 bg-white text-slate-900 p-6 sm:p-10">
              {/* Tab Switcher */}
              <div className="inline-flex rounded-xl bg-slate-100 p-1 mb-6 w-full sm:w-auto">
                <button
                  type="button"
                  onClick={() => { setAuthTab('login'); setAuthError(null); }}
                  className={`flex-1 sm:flex-none px-5 py-2 rounded-lg text-sm font-semibold transition ${
                    authTab === 'login' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-800'
                  }`}
                >
                  Staff Sign In
                </button>
                <button
                  type="button"
                  onClick={() => { setAuthTab('register'); setAuthError(null); setAuthSuccess(null); }}
                  className={`flex-1 sm:flex-none px-5 py-2 rounded-lg text-sm font-semibold transition ${
                    authTab === 'register' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-800'
                  }`}
                >
                  Request Staff Access
                </button>
              </div>

              {authError && (
                <div className="mb-5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700 font-medium">
                  {authError}
                </div>
              )}

              {authSuccess && (
                <div className="mb-5 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800 font-medium flex items-start gap-2">
                  <CheckCircle2 className="h-5 w-5 text-emerald-600 shrink-0 mt-0.5" />
                  <span>{authSuccess}</span>
                </div>
              )}

              {authTab === 'login' ? (
                <form onSubmit={handleLogin} className="space-y-5">
                  <div>
                    <h2 className="text-xl font-bold text-slate-900">Sign in to your Staff Account</h2>
                    <p className="text-xs text-slate-500 mt-1">
                      Enter the Staff ID (e.g. STF-2026-XXXXXX), username, or email issued by your NGO or Super Admin.
                    </p>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Staff ID / Username / Email
                    </label>
                    <input
                      type="text"
                      value={identifier}
                      onChange={(e) => setIdentifier(e.target.value)}
                      placeholder="e.g. STF-2026-A1B2C3 or rahul.staff"
                      autoComplete="username"
                      className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:border-orange-500 focus:outline-none focus:ring-2 focus:ring-orange-500/20"
                      required
                    />
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label className="block text-xs font-semibold text-slate-700">Password</label>
                      <button
                        type="button"
                        onClick={() => setForgotPasswordOpen(true)}
                        className="text-xs font-bold text-amber-700 hover:underline cursor-pointer"
                      >
                        Forgot Password?
                      </button>
                    </div>
                    <div className="relative">
                      <input
                        type={showPassword ? 'text' : 'password'}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="Enter your password"
                        autoComplete="current-password"
                        className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 pr-11 text-sm text-slate-900 focus:border-orange-500 focus:outline-none focus:ring-2 focus:ring-orange-500/20"
                        required
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((v) => !v)}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                        aria-label={showPassword ? 'Hide password' : 'Show password'}
                      >
                        {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      </button>
                    </div>
                  </div>

                  <NgoForgotPasswordModal
                    open={forgotPasswordOpen}
                    onClose={() => setForgotPasswordOpen(false)}
                    title="Reset Staff Password"
                    subtitle="Enter your Staff ID, Username, or Email to receive a 6-digit OTP."
                    identifierLabel="Staff ID / Username / Email"
                    identifierPlaceholder="STF-2026-XXXXXX or staff@example.com"
                    startEndpoint="/api/ngo/staff/forgot-password/start"
                    confirmEndpoint="/api/ngo/staff/forgot-password/confirm"
                    extraPayload={siteSlug ? { siteSlug } : undefined}
                    minPasswordLength={8}
                    accentColor="amber"
                    onSuccess={(id) => {
                      if (id) setIdentifier(id);
                      setPassword('');
                    }}
                  />

                  <button
                    type="submit"
                    disabled={authLoading}
                    className="w-full rounded-xl bg-gradient-to-r from-amber-600 to-orange-600 hover:from-amber-700 hover:to-orange-700 text-white font-bold py-3 text-sm shadow-lg shadow-orange-500/25 transition flex items-center justify-center gap-2 disabled:opacity-60"
                  >
                    {authLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : <UserCheck className="h-4 w-4" />}
                    {authLoading ? 'Signing In...' : 'Sign In to Staff Dashboard'}
                  </button>

                  <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                    <span>Are you a Volunteer?</span>
                    <a href={volunteerLoginUrl} className="font-semibold text-emerald-700 hover:underline">
                      Open Volunteer Login &amp; Dashboard →
                    </a>
                  </div>
                </form>
              ) : (
                <form onSubmit={handleRegister} className="space-y-4">
                  <div>
                    <h2 className="text-xl font-bold text-slate-900">Request Staff Portal Account</h2>
                    <p className="text-xs text-slate-500 mt-1">
                      Submit your details. Your account will appear in Super Admin &amp; NGO Admin for instant approval.
                    </p>
                  </div>

                  {!initialSiteSlug && (
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1" htmlFor="ngo-ngostaffportal-1">NGO Site Slug *</label>
                      <input id="ngo-ngostaffportal-1"
                        type="text"
                        value={siteSlug}
                        onChange={(e) => setSiteSlug(e.target.value)}
                        placeholder="e.g. growindiango"
                        className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                        required
                      />
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1" htmlFor="ngo-ngostaffportal-2">Full Name *</label>
                      <input id="ngo-ngostaffportal-2"
                        type="text"
                        value={regForm.fullName}
                        onChange={(e) => setRegForm((p) => ({ ...p, fullName: e.target.value }))}
                        placeholder="Full name"
                        className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                        required
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1" htmlFor="ngo-ngostaffportal-3">Username *</label>
                      <input id="ngo-ngostaffportal-3"
                        type="text"
                        value={regForm.username}
                        onChange={(e) => setRegForm((p) => ({ ...p, username: e.target.value }))}
                        placeholder="e.g. amit.sharma"
                        className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                        required
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1" htmlFor="ngo-ngostaffportal-4">Email *</label>
                      <input id="ngo-ngostaffportal-4"
                        type="email"
                        value={regForm.email}
                        onChange={(e) => setRegForm((p) => ({ ...p, email: e.target.value }))}
                        placeholder="name@example.com"
                        className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                        required
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1" htmlFor="ngo-ngostaffportal-5">Mobile *</label>
                      <input id="ngo-ngostaffportal-5"
                        type="tel"
                        value={regForm.mobile}
                        onChange={(e) => setRegForm((p) => ({ ...p, mobile: e.target.value }))}
                        placeholder="10-digit mobile"
                        className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                        required
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1" htmlFor="ngo-ngostaffportal-6">Designation</label>
                      <input id="ngo-ngostaffportal-6"
                        type="text"
                        value={regForm.designation}
                        onChange={(e) => setRegForm((p) => ({ ...p, designation: e.target.value }))}
                        placeholder="Field Coordinator"
                        className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1" htmlFor="ngo-ngostaffportal-7">Department</label>
                      <input id="ngo-ngostaffportal-7"
                        type="text"
                        value={regForm.department}
                        onChange={(e) => setRegForm((p) => ({ ...p, department: e.target.value }))}
                        placeholder="Operations / Education"
                        className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1" htmlFor="ngo-ngostaffportal-8">Role</label>
                      <select id="ngo-ngostaffportal-8"
                        value={regForm.roleLabel}
                        onChange={(e) => setRegForm((p) => ({ ...p, roleLabel: e.target.value as typeof regForm.roleLabel }))}
                        className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
                      >
                        <option value="staff">Staff</option>
                        <option value="coordinator">Coordinator</option>
                        <option value="manager">Manager</option>
                        <option value="accountant">Accountant</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1" htmlFor="ngo-ngostaffportal-9">Work Location</label>
                      <input id="ngo-ngostaffportal-9"
                        type="text"
                        value={regForm.location}
                        onChange={(e) => setRegForm((p) => ({ ...p, location: e.target.value }))}
                        placeholder="City / District"
                        className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Create Password *</label>
                    <div className="relative">
                      <input
                        type={showRegPassword ? 'text' : 'password'}
                        value={regForm.password}
                        onChange={(e) => setRegForm((p) => ({ ...p, password: e.target.value }))}
                        placeholder="Min 12 characters"
                        minLength={12}
                        className="w-full rounded-xl border border-slate-300 px-3 py-2 pr-10 text-sm"
                        required
                      />
                      <button
                        type="button"
                        onClick={() => setShowRegPassword((v) => !v)}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                      >
                        {showRegPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      </button>
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={authLoading}
                    className="w-full rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold py-2.5 text-sm transition flex items-center justify-center gap-2 disabled:opacity-60"
                  >
                    {authLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : <UserPlus className="h-4 w-4" />}
                    {authLoading ? 'Submitting Request...' : 'Submit Staff Access Request'}
                  </button>
                </form>
              )}
            </div>
          </div>
        </main>
      </div>
    );
  }

  // =========================================================================
  // AUTHENTICATED: STAFF WORKSPACE DASHBOARD
  // =========================================================================
  const { staff, institute, stats, students, volunteers, recentNotices, reports } = dashboard;
  const q = searchQuery.trim().toLowerCase();
  const filteredVolunteers = volunteers.filter(
    (v) =>
      !q ||
      v.display_name.toLowerCase().includes(q) ||
      v.volunteer_code.toLowerCase().includes(q) ||
      v.city.toLowerCase().includes(q) ||
      v.state.toLowerCase().includes(q),
  );
  const filteredStudents = students.filter(
    (s) =>
      !q ||
      s.full_name.toLowerCase().includes(q) ||
      s.student_code.toLowerCase().includes(q) ||
      s.city.toLowerCase().includes(q) ||
      s.class_or_course.toLowerCase().includes(q),
  );

  const navItems: { id: StaffTab; label: string; icon: React.ComponentType<{ className?: string }>; badge?: number }[] = [
    { id: 'overview', label: 'Overview', icon: Building2 },
    { id: 'reports', label: 'Field Reports', icon: ClipboardList, badge: reports.length },
    { id: 'id_card', label: 'Digital ID Card', icon: IdCard },
    { id: 'volunteers', label: 'Volunteers', icon: HeartHandshake, badge: volunteers.length },
    { id: 'students', label: 'Students', icon: GraduationCap, badge: students.length },
    { id: 'notices', label: 'Notices', icon: Bell, badge: recentNotices.length },
    { id: 'profile', label: 'My Profile', icon: UserCheck },
  ];

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      {/* Top Bar */}
      <header className="sticky top-0 z-30 bg-slate-900 text-white border-b border-white/10 print:hidden">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <div className="h-9 w-9 rounded-xl bg-gradient-to-br from-amber-500 to-orange-600 flex items-center justify-center shrink-0">
              <Briefcase className="h-5 w-5 text-white" />
            </div>
            <div className="min-w-0">
              <div className="text-sm font-bold truncate">{institute?.name || 'NGO Staff Dashboard'}</div>
              <div className="text-[11px] text-amber-300 font-mono truncate">
                {staff.staff_code} · {staff.designation || staff.role_label}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void loadDashboard()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/5 px-3 py-1.5 text-xs font-semibold text-slate-200 hover:bg-white/10"
            >
              <RefreshCw className="h-3.5 w-3.5" /> Refresh
            </button>
            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 px-3 py-1.5 text-xs font-semibold text-white"
            >
              <LogOut className="h-3.5 w-3.5" /> Sign Out
            </button>
          </div>
        </div>
      </header>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Sidebar Navigation */}
        <aside className="lg:col-span-3 space-y-4 print:hidden">
          <div className="rounded-2xl bg-white border border-slate-200 p-4 shadow-sm">
            <div className="flex items-center gap-3">
              <div className="h-12 w-12 rounded-2xl bg-gradient-to-br from-amber-500 to-orange-600 text-white font-extrabold text-lg flex items-center justify-center">
                {staff.full_name.slice(0, 1).toUpperCase()}
              </div>
              <div className="min-w-0">
                <div className="font-bold text-slate-900 truncate">{staff.full_name}</div>
                <div className="text-xs text-slate-500 truncate">{staff.designation || 'Staff Member'}</div>
                <span className="inline-flex items-center gap-1 mt-1 rounded-full bg-emerald-50 border border-emerald-200 px-2 py-0.5 text-[10px] font-bold text-emerald-700 uppercase">
                  <BadgeCheck className="h-3 w-3" /> Active · {staff.role_label}
                </span>
              </div>
            </div>
          </div>

          <nav className="rounded-2xl bg-white border border-slate-200 p-2 shadow-sm space-y-1">
            {navItems.map((item) => {
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => { setActiveTab(item.id); setSearchQuery(''); }}
                  className={`w-full flex items-center justify-between gap-2 rounded-xl px-3.5 py-2.5 text-sm font-semibold transition ${
                    active
                      ? 'bg-orange-600 text-white shadow-sm'
                      : 'text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  <span className="flex items-center gap-2.5">
                    <item.icon className="h-4 w-4" />
                    {item.label}
                  </span>
                  {item.badge !== undefined && (
                    <span
                      className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${
                        active ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-600'
                      }`}
                    >
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </aside>

        {/* Main Content Area */}
        <main className="lg:col-span-9 space-y-6">
          {activeTab === 'overview' && (
            <>
              {/* Hero Welcome */}
              <div className="rounded-3xl bg-gradient-to-r from-slate-900 via-slate-800 to-orange-900 text-white p-6 sm:p-8 shadow-lg">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <div className="text-xs font-semibold uppercase tracking-wider text-amber-300">
                      {institute?.name || 'NGO Operations'} · {staff.department || 'Operations'}
                    </div>
                    <h1 className="text-2xl sm:text-3xl font-extrabold mt-1">
                      Welcome, {staff.full_name}
                    </h1>
                    <p className="text-xs sm:text-sm text-slate-300 mt-1">
                      Staff ID <span className="font-mono font-bold text-amber-200">{staff.staff_code}</span> · Total Logins:{' '}
                      <span className="font-bold text-white">{staff.login_count}</span>
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => setActiveTab('reports')}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold px-4 py-2 text-xs transition"
                    >
                      <Send className="h-3.5 w-3.5" /> Submit Daily Report
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveTab('id_card')}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-white font-semibold px-4 py-2 text-xs transition"
                    >
                      <IdCard className="h-3.5 w-3.5" /> View ID Card
                    </button>
                  </div>
                </div>
              </div>

              {/* KPI Cards */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                {[
                  { label: 'Volunteers', value: stats.volunteersCount, tone: 'text-emerald-700 bg-emerald-50 border-emerald-200' },
                  { label: 'Students', value: stats.studentsCount, tone: 'text-indigo-700 bg-indigo-50 border-indigo-200' },
                  { label: 'My Reports', value: stats.reportsCount, tone: 'text-amber-700 bg-amber-50 border-amber-200' },
                  { label: 'Reviewed Reports', value: stats.reviewedReportsCount, tone: 'text-sky-700 bg-sky-50 border-sky-200' },
                ].map((kpi) => (
                  <div key={kpi.label} className={`rounded-2xl border p-4 ${kpi.tone}`}>
                    <div className="text-xs font-semibold opacity-80">{kpi.label}</div>
                    <div className="text-2xl font-extrabold mt-1">{kpi.value}</div>
                  </div>
                ))}
              </div>

              {/* Recent Reports & Notices */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="rounded-2xl bg-white border border-slate-200 p-5 shadow-sm">
                  <div className="flex items-center justify-between mb-4">
                    <h2 className="text-sm font-bold text-slate-900">Recent Field Reports</h2>
                    <button
                      type="button"
                      onClick={() => setActiveTab('reports')}
                      className="text-xs font-semibold text-orange-600 hover:underline"
                    >
                      View All
                    </button>
                  </div>
                  {reports.length === 0 ? (
                    <p className="text-xs text-slate-500">No reports submitted yet. Submit your first daily update.</p>
                  ) : (
                    <div className="space-y-3">
                      {reports.slice(0, 4).map((r) => (
                        <div key={r.id} className="rounded-xl border border-slate-100 bg-slate-50 p-3">
                          <div className="flex items-center justify-between gap-2">
                            <div className="text-xs font-bold text-slate-900 truncate">{r.title}</div>
                            <span
                              className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                                r.status === 'reviewed'
                                  ? 'bg-emerald-100 text-emerald-700'
                                  : 'bg-amber-100 text-amber-700'
                              }`}
                            >
                              {r.status}
                            </span>
                          </div>
                          <p className="text-xs text-slate-600 line-clamp-2 mt-1">{r.summary}</p>
                          <div className="text-[11px] text-slate-400 mt-1.5">
                            {formatDate(r.created_at)} · Beneficiaries: {r.beneficiaries_count}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="rounded-2xl bg-white border border-slate-200 p-5 shadow-sm">
                  <div className="flex items-center justify-between mb-4">
                    <h2 className="text-sm font-bold text-slate-900">Latest NGO Notices</h2>
                    <button
                      type="button"
                      onClick={() => setActiveTab('notices')}
                      className="text-xs font-semibold text-orange-600 hover:underline"
                    >
                      View All
                    </button>
                  </div>
                  {recentNotices.length === 0 ? (
                    <p className="text-xs text-slate-500">No published notices yet.</p>
                  ) : (
                    <div className="space-y-3">
                      {recentNotices.slice(0, 4).map((n) => (
                        <div key={n.id} className="rounded-xl border border-slate-100 bg-slate-50 p-3">
                          <div className="text-xs font-bold text-slate-900">{n.title}</div>
                          <p className="text-xs text-slate-600 line-clamp-2 mt-1">{n.summary}</p>
                          <div className="text-[11px] text-slate-400 mt-1">{n.published_date || formatDate(n.created_at)}</div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </>
          )}

          {activeTab === 'reports' && (
            <div className="space-y-6">
              <form onSubmit={handleCreateReport} className="rounded-2xl bg-white border border-slate-200 p-6 shadow-sm space-y-4">
                <div>
                  <h2 className="text-lg font-bold text-slate-900">Submit Daily Field / Office Report</h2>
                  <p className="text-xs text-slate-500">
                    Reports are immediately visible to your NGO Admin and Super Admin Hub for review.
                  </p>
                </div>

                {reportFeedback && (
                  <div
                    className={`rounded-xl px-4 py-2.5 text-xs font-semibold ${
                      reportFeedback.type === 'ok'
                        ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                        : 'bg-rose-50 text-rose-700 border border-rose-200'
                    }`}
                  >
                    {reportFeedback.text}
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-semibold text-slate-700 mb-1" htmlFor="ngo-ngostaffportal-10">Report Title *</label>
                    <input id="ngo-ngostaffportal-10"
                      type="text"
                      value={reportForm.title}
                      onChange={(e) => setReportForm((p) => ({ ...p, title: e.target.value }))}
                      placeholder="e.g. School Awareness Camp at Block A"
                      className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
                      required
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1" htmlFor="ngo-ngostaffportal-11">Category</label>
                    <select id="ngo-ngostaffportal-11"
                      value={reportForm.category}
                      onChange={(e) => setReportForm((p) => ({ ...p, category: e.target.value as typeof reportForm.category }))}
                      className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm bg-white"
                    >
                      {Object.entries(REPORT_CATEGORY_LABELS).map(([k, v]) => (
                        <option key={k} value={k}>{v}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1" htmlFor="ngo-ngostaffportal-12">Location</label>
                    <input id="ngo-ngostaffportal-12"
                      type="text"
                      value={reportForm.location}
                      onChange={(e) => setReportForm((p) => ({ ...p, location: e.target.value }))}
                      placeholder="Village / Ward / Center"
                      className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1" htmlFor="ngo-ngostaffportal-13">Beneficiaries Reached</label>
                    <input id="ngo-ngostaffportal-13"
                      type="number"
                      min={0}
                      value={reportForm.beneficiariesCount}
                      onChange={(e) => setReportForm((p) => ({ ...p, beneficiariesCount: e.target.value }))}
                      className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-semibold text-slate-700 mb-1" htmlFor="ngo-ngostaffportal-14">Detailed Work Summary *</label>
                    <textarea id="ngo-ngostaffportal-14"
                      rows={3}
                      value={reportForm.summary}
                      onChange={(e) => setReportForm((p) => ({ ...p, summary: e.target.value }))}
                      placeholder="Describe tasks completed, key outcomes, and any follow-ups required..."
                      className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
                      required
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={reportSaving}
                  className="inline-flex items-center gap-2 rounded-xl bg-orange-600 hover:bg-orange-700 text-white font-bold px-5 py-2.5 text-sm transition disabled:opacity-60"
                >
                  {reportSaving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                  {reportSaving ? 'Submitting...' : 'Submit Report'}
                </button>
              </form>

              <div className="rounded-2xl bg-white border border-slate-200 p-6 shadow-sm">
                <h3 className="text-base font-bold text-slate-900 mb-4">My Submitted Reports ({reports.length})</h3>
                {reports.length === 0 ? (
                  <p className="text-sm text-slate-500">You have not submitted any reports yet.</p>
                ) : (
                  <div className="space-y-3">
                    {reports.map((r) => (
                      <div key={r.id} className="rounded-xl border border-slate-200 p-4 space-y-2">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <div className="font-bold text-slate-900 text-sm">{r.title}</div>
                            <div className="text-xs text-slate-500">
                              {REPORT_CATEGORY_LABELS[r.category] || r.category}
                              {r.location ? ` · ${r.location}` : ''} · Beneficiaries: {r.beneficiaries_count} · {formatDate(r.created_at)}
                            </div>
                          </div>
                          <span
                            className={`rounded-full px-2.5 py-1 text-[11px] font-bold uppercase ${
                              r.status === 'reviewed'
                                ? 'bg-emerald-100 text-emerald-700'
                                : 'bg-amber-100 text-amber-700'
                            }`}
                          >
                            {r.status}
                          </span>
                        </div>
                        <p className="text-sm text-slate-700 whitespace-pre-wrap">{r.summary}</p>
                        {r.review_notes && (
                          <div className="rounded-lg bg-emerald-50 border border-emerald-200 px-3 py-2 text-xs text-emerald-800">
                            <span className="font-bold">Admin Review Note:</span> {r.review_notes}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {activeTab === 'id_card' && (
            <div className="rounded-2xl bg-white border border-slate-200 p-6 shadow-sm space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
                <div>
                  <h2 className="text-lg font-bold text-slate-900">Official Digital Staff ID Card</h2>
                  <p className="text-xs text-slate-500">Print or save as PDF for field verification.</p>
                </div>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-semibold px-4 py-2 text-xs"
                >
                  <Printer className="h-4 w-4" /> Print ID Card
                </button>
              </div>

              <div className="max-w-md mx-auto rounded-3xl overflow-hidden border-2 border-slate-900 shadow-xl bg-white">
                <div className="bg-gradient-to-r from-amber-600 via-orange-600 to-rose-600 px-6 py-5 text-white">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-bold uppercase tracking-widest bg-white/20 px-2.5 py-0.5 rounded-full">
                      Official Staff ID
                    </span>
                    <span className="text-xs font-mono font-bold">{staff.staff_code}</span>
                  </div>
                  <div className="text-lg font-extrabold mt-2">{institute?.name || 'Registered NGO'}</div>
                  {institute?.tagline && <div className="text-[11px] text-amber-100">{institute.tagline}</div>}
                </div>

                <div className="p-6 space-y-4">
                  <div className="flex items-center gap-4">
                    <div className="h-16 w-16 rounded-2xl bg-slate-900 text-amber-400 font-extrabold text-2xl flex items-center justify-center shrink-0">
                      {staff.full_name.slice(0, 1).toUpperCase()}
                    </div>
                    <div>
                      <div className="text-lg font-extrabold text-slate-900">{staff.full_name}</div>
                      <div className="text-sm font-semibold text-orange-700">{staff.designation || 'Staff Member'}</div>
                      <div className="text-xs text-slate-500">{staff.department || 'Operations'} · {staff.role_label.toUpperCase()}</div>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3 text-xs border-t border-slate-100 pt-4">
                    <div>
                      <div className="text-slate-400 font-medium">Staff Code</div>
                      <div className="font-mono font-bold text-slate-900">{staff.staff_code}</div>
                    </div>
                    <div>
                      <div className="text-slate-400 font-medium">Status</div>
                      <div className="font-bold text-emerald-700 uppercase">{staff.status}</div>
                    </div>
                    <div>
                      <div className="text-slate-400 font-medium">Mobile</div>
                      <div className="font-semibold text-slate-800">{staff.mobile || '—'}</div>
                    </div>
                    <div>
                      <div className="text-slate-400 font-medium">Location</div>
                      <div className="font-semibold text-slate-800">{staff.location || '—'}</div>
                    </div>
                    <div className="col-span-2">
                      <div className="text-slate-400 font-medium">Official Email</div>
                      <div className="font-semibold text-slate-800 break-all">{staff.email}</div>
                    </div>
                  </div>

                  <div className="border-t border-slate-100 pt-3 flex items-center justify-between text-[11px] text-slate-500">
                    <span>Issued: {formatDate(staff.created_at)}</span>
                    <span className="font-semibold text-slate-700">Verified by ELTNOY</span>
                  </div>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'volunteers' && (
            <div className="rounded-2xl bg-white border border-slate-200 p-6 shadow-sm space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="text-lg font-bold text-slate-900">NGO Volunteers ({filteredVolunteers.length})</h2>
                <div className="relative w-full sm:w-64">
                  <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search name, code, city..."
                    className="w-full rounded-xl border border-slate-300 pl-9 pr-3 py-1.5 text-xs"
                  />
                </div>
              </div>

              {filteredVolunteers.length === 0 ? (
                <p className="text-sm text-slate-500">No volunteers found.</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 text-slate-500 uppercase">
                        <th className="py-2 pr-3">Code</th>
                        <th className="py-2 pr-3">Name</th>
                        <th className="py-2 pr-3">Location</th>
                        <th className="py-2 pr-3">Availability</th>
                        <th className="py-2">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {filteredVolunteers.map((v) => (
                        <tr key={v.user_id}>
                          <td className="py-2.5 pr-3 font-mono font-bold text-slate-800">{v.volunteer_code}</td>
                          <td className="py-2.5 pr-3">
                            <div className="font-semibold text-slate-900">{v.display_name}</div>
                            <div className="text-[11px] text-slate-500">{v.occupation || v.contact_email || '—'}</div>
                          </td>
                          <td className="py-2.5 pr-3 text-slate-600">{[v.city, v.state].filter(Boolean).join(', ') || '—'}</td>
                          <td className="py-2.5 pr-3 text-slate-600">{v.availability || '—'}</td>
                          <td className="py-2.5">
                            <span
                              className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                                v.verification_status === 'verified'
                                  ? 'bg-emerald-100 text-emerald-700'
                                  : 'bg-amber-100 text-amber-700'
                              }`}
                            >
                              {v.verification_status}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {activeTab === 'students' && (
            <div className="rounded-2xl bg-white border border-slate-200 p-6 shadow-sm space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="text-lg font-bold text-slate-900">NGO Students ({filteredStudents.length})</h2>
                <div className="relative w-full sm:w-64">
                  <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search student, code, course..."
                    className="w-full rounded-xl border border-slate-300 pl-9 pr-3 py-1.5 text-xs"
                  />
                </div>
              </div>

              {filteredStudents.length === 0 ? (
                <p className="text-sm text-slate-500">No students found.</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 text-slate-500 uppercase">
                        <th className="py-2 pr-3">Code</th>
                        <th className="py-2 pr-3">Student Name</th>
                        <th className="py-2 pr-3">Class / Course</th>
                        <th className="py-2 pr-3">Location</th>
                        <th className="py-2">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {filteredStudents.map((s) => (
                        <tr key={s.user_id}>
                          <td className="py-2.5 pr-3 font-mono font-bold text-slate-800">{s.student_code}</td>
                          <td className="py-2.5 pr-3 font-semibold text-slate-900">{s.full_name}</td>
                          <td className="py-2.5 pr-3 text-slate-600">{s.class_or_course || '—'}</td>
                          <td className="py-2.5 pr-3 text-slate-600">{[s.city, s.state].filter(Boolean).join(', ') || '—'}</td>
                          <td className="py-2.5">
                            <span
                              className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                                s.verification_status === 'verified'
                                  ? 'bg-emerald-100 text-emerald-700'
                                  : 'bg-amber-100 text-amber-700'
                              }`}
                            >
                              {s.verification_status}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {activeTab === 'notices' && (
            <div className="rounded-2xl bg-white border border-slate-200 p-6 shadow-sm space-y-4">
              <h2 className="text-lg font-bold text-slate-900">NGO Notices &amp; Circulars</h2>
              {recentNotices.length === 0 ? (
                <p className="text-sm text-slate-500">No published notices available.</p>
              ) : (
                <div className="space-y-3">
                  {recentNotices.map((n) => (
                    <div key={n.id} className="rounded-xl border border-slate-200 p-4">
                      <div className="flex items-center justify-between gap-2">
                        <div className="font-bold text-slate-900 text-sm flex items-center gap-2">
                          <FileText className="h-4 w-4 text-orange-600" /> {n.title}
                        </div>
                        <span className="text-[11px] font-semibold text-slate-500">
                          {n.published_date || formatDate(n.created_at)}
                        </span>
                      </div>
                      <p className="text-sm text-slate-600 mt-1.5">{n.summary}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {activeTab === 'profile' && (
            <form onSubmit={handleUpdateProfile} className="rounded-2xl bg-white border border-slate-200 p-6 shadow-sm space-y-4">
              <div>
                <h2 className="text-lg font-bold text-slate-900">My Staff Profile</h2>
                <p className="text-xs text-slate-500">
                  Username: <span className="font-mono font-semibold text-slate-700">{staff.username}</span> · Email:{' '}
                  <span className="font-semibold text-slate-700">{staff.email}</span>
                </p>
              </div>

              {profileFeedback && (
                <div
                  className={`rounded-xl px-4 py-2.5 text-xs font-semibold ${
                    profileFeedback.type === 'ok'
                      ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                      : 'bg-rose-50 text-rose-700 border border-rose-200'
                  }`}
                >
                  {profileFeedback.text}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1" htmlFor="ngo-ngostaffportal-15">Full Name</label>
                  <input id="ngo-ngostaffportal-15"
                    type="text"
                    value={profileForm.fullName}
                    onChange={(e) => setProfileForm((p) => ({ ...p, fullName: e.target.value }))}
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1" htmlFor="ngo-ngostaffportal-16">Mobile</label>
                  <input id="ngo-ngostaffportal-16"
                    type="tel"
                    value={profileForm.mobile}
                    onChange={(e) => setProfileForm((p) => ({ ...p, mobile: e.target.value }))}
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1" htmlFor="ngo-ngostaffportal-17">Designation</label>
                  <input id="ngo-ngostaffportal-17"
                    type="text"
                    value={profileForm.designation}
                    onChange={(e) => setProfileForm((p) => ({ ...p, designation: e.target.value }))}
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1" htmlFor="ngo-ngostaffportal-18">Department</label>
                  <input id="ngo-ngostaffportal-18"
                    type="text"
                    value={profileForm.department}
                    onChange={(e) => setProfileForm((p) => ({ ...p, department: e.target.value }))}
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    <span className="inline-flex items-center gap-1"><MapPin className="h-3.5 w-3.5" /> Work Location</span>
                  </label>
                  <input
                    type="text"
                    value={profileForm.location}
                    onChange={(e) => setProfileForm((p) => ({ ...p, location: e.target.value }))}
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={profileSaving}
                className="inline-flex items-center gap-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold px-5 py-2.5 text-sm disabled:opacity-60"
              >
                {profileSaving ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle2 className="h-4 w-4" />}
                {profileSaving ? 'Saving...' : 'Save Profile'}
              </button>
            </form>
          )}
        </main>
      </div>
    </div>
  );
};
