// Dedicated Volunteer Portal — completely separate from Student Login & Dashboard.
// Reuses existing `users` (role = 'volunteer') & `auth_sessions` via `/api/ngo/volunteer/*`.
import React, { useCallback, useEffect, useState } from 'react';
import {
  ArrowLeft,
  Award,
  Bell,
  CalendarDays,
  CheckCircle2,
  ClipboardList,
  Clock,
  HeartHandshake,
  LogOut,
  MapPin,
  RefreshCw,
  ShieldCheck,
  UserPlus,
  UserRound,
} from 'lucide-react';
import { apiRequest } from '../../api';

interface VolunteerProfile {
  user_id: string;
  volunteer_code: string;
  institute_id: string | null;
  display_name?: string;
  login_id?: string;
  contact_email?: string;
  date_of_birth: string | null;
  gender: string;
  address: string;
  state: string;
  district: string;
  city: string;
  pin_code: string;
  qualification: string;
  occupation: string;
  skills: string[];
  experience: string;
  interests: string[];
  preferred_location: string;
  availability: string;
  verification_status: string;
}

interface VolunteerAssignment {
  id: string;
  project_title: string;
  role_title: string;
  location: string;
  status: string;
  hours_logged: number;
  activity_notes: string;
  created_at: string;
  updated_at: string;
}

interface VolunteerCertificate {
  id: string;
  certificate_code: string;
  certificate_type: string;
  title: string;
  issued_at: string;
}

interface VolunteerNotification {
  id: string;
  title: string;
  body: string;
  category: string;
  is_read: boolean;
  created_at: string;
}

type VolunteerTab = 'profile' | 'assignments' | 'certificates' | 'notifications';

export const NgoVolunteerPortal: React.FC<{ onBack: () => void }> = ({ onBack }) => {
  const initialSite = (() => {
    const raw = new URLSearchParams(window.location.search).get('site')?.trim().toLowerCase() ?? '';
    return /^[a-z0-9][a-z0-9-]{1,28}[a-z0-9]$/.test(raw) ? raw : '';
  })();

  const [authMode, setAuthMode] = useState<'login' | 'register'>('login');
  const [checkingSession, setCheckingSession] = useState(true);
  const [profile, setProfile] = useState<VolunteerProfile | null>(null);
  const [assignments, setAssignments] = useState<VolunteerAssignment[]>([]);
  const [totalHours, setTotalHours] = useState(0);
  const [certificates, setCertificates] = useState<VolunteerCertificate[]>([]);
  const [notifications, setNotifications] = useState<VolunteerNotification[]>([]);
  const [activeTab, setActiveTab] = useState<VolunteerTab>('profile');

  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Login form
  const [loginIdentifier, setLoginIdentifier] = useState('');
  const [loginPassword, setLoginPassword] = useState('');

  // Register form
  const [reg, setReg] = useState({
    instituteUsername: initialSite,
    username: '',
    email: '',
    password: '',
    fullName: '',
    mobile: '',
    gender: '' as '' | 'Male' | 'Female' | 'Other',
    city: '',
    state: '',
    qualification: '',
    occupation: '',
    skillsText: '',
    interestsText: '',
    preferredLocation: '',
    availability: 'Weekends',
  });

  // Profile edit form
  const [edit, setEdit] = useState({
    fullName: '',
    dateOfBirth: '',
    gender: '' as '' | 'Male' | 'Female' | 'Other',
    address: '',
    city: '',
    district: '',
    state: '',
    pinCode: '',
    qualification: '',
    occupation: '',
    skillsText: '',
    experience: '',
    interestsText: '',
    preferredLocation: '',
    availability: '',
  });

  const hydrateEdit = (p: VolunteerProfile) => {
    setEdit({
      fullName: p.display_name || '',
      dateOfBirth: p.date_of_birth ? String(p.date_of_birth).slice(0, 10) : '',
      gender: (['', 'Male', 'Female', 'Other'].includes(p.gender) ? p.gender : '') as '' | 'Male' | 'Female' | 'Other',
      address: p.address || '',
      city: p.city || '',
      district: p.district || '',
      state: p.state || '',
      pinCode: p.pin_code || '',
      qualification: p.qualification || '',
      occupation: p.occupation || '',
      skillsText: (p.skills ?? []).join(', '),
      experience: p.experience || '',
      interestsText: (p.interests ?? []).join(', '),
      preferredLocation: p.preferred_location || '',
      availability: p.availability || '',
    });
  };

  const loadWorkspace = useCallback(async () => {
    setCheckingSession(true);
    try {
      const profRes = await apiRequest<{ profile: VolunteerProfile | null }>('/api/ngo/volunteer/profile');
      if (!profRes.profile) {
        setProfile(null);
        return;
      }
      setProfile(profRes.profile);
      hydrateEdit(profRes.profile);
      const [asgRes, actRes, certRes, notifRes] = await Promise.all([
        apiRequest<{ assignments: VolunteerAssignment[] }>('/api/ngo/volunteer/assignments'),
        apiRequest<{ totalHours: number }>('/api/ngo/volunteer/activities'),
        apiRequest<{ certificates: VolunteerCertificate[] }>('/api/ngo/volunteer/certificates'),
        apiRequest<{ notifications: VolunteerNotification[] }>('/api/ngo/volunteer/notifications'),
      ]);
      setAssignments(asgRes.assignments ?? []);
      setTotalHours(Number(actRes.totalHours || 0));
      setCertificates(certRes.certificates ?? []);
      setNotifications(notifRes.notifications ?? []);
    } catch {
      setProfile(null);
    } finally {
      setCheckingSession(false);
    }
  }, []);

  useEffect(() => {
    void loadWorkspace();
  }, [loadWorkspace]);

  const handleLogin = async (event: React.FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await apiRequest('/api/ngo/volunteer/login', {
        method: 'POST',
        body: JSON.stringify({ identifier: loginIdentifier.trim(), password: loginPassword }),
      });
      setLoginPassword('');
      await loadWorkspace();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Volunteer sign-in failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleRegister = async (event: React.FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const payload: Record<string, unknown> = {
        username: reg.username.trim(),
        email: reg.email.trim(),
        password: reg.password,
        fullName: reg.fullName.trim(),
        mobile: reg.mobile.trim(),
        gender: reg.gender,
        city: reg.city.trim(),
        state: reg.state.trim(),
        qualification: reg.qualification.trim(),
        occupation: reg.occupation.trim(),
        skills: reg.skillsText.split(',').map((s) => s.trim()).filter(Boolean).slice(0, 20),
        interests: reg.interestsText.split(',').map((s) => s.trim()).filter(Boolean).slice(0, 20),
        preferredLocation: reg.preferredLocation.trim(),
        availability: reg.availability.trim(),
      };
      if (reg.instituteUsername.trim()) {
        payload.instituteUsername = reg.instituteUsername.trim().toLowerCase();
      }
      await apiRequest('/api/ngo/volunteer/register', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      setNotice('Volunteer account created successfully! Welcome to the Volunteer Portal.');
      await loadWorkspace();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Volunteer registration failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleLogout = async () => {
    setBusy(true);
    try {
      await apiRequest('/api/ngo/volunteer/logout', { method: 'POST' });
    } catch { /* ignore */ }
    setProfile(null);
    setBusy(false);
  };

  const handleSaveProfile = async (event: React.FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const res = await apiRequest<{ profile: VolunteerProfile }>('/api/ngo/volunteer/profile', {
        method: 'PUT',
        body: JSON.stringify({
          fullName: edit.fullName.trim() || undefined,
          dateOfBirth: edit.dateOfBirth || null,
          gender: edit.gender,
          address: edit.address.trim(),
          city: edit.city.trim(),
          district: edit.district.trim(),
          state: edit.state.trim(),
          pinCode: edit.pinCode.trim(),
          qualification: edit.qualification.trim(),
          occupation: edit.occupation.trim(),
          skills: edit.skillsText.split(',').map((s) => s.trim()).filter(Boolean).slice(0, 20),
          experience: edit.experience.trim(),
          interests: edit.interestsText.split(',').map((s) => s.trim()).filter(Boolean).slice(0, 20),
          preferredLocation: edit.preferredLocation.trim(),
          availability: edit.availability.trim(),
        }),
      });
      setProfile((prev) => (prev ? { ...prev, ...res.profile, display_name: edit.fullName.trim() || prev.display_name } : res.profile));
      setNotice('Volunteer profile updated successfully.');
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not update volunteer profile.');
    } finally {
      setBusy(false);
    }
  };

  if (checkingSession) {
    return (
      <main className="grid min-h-screen place-items-center bg-[#F5F6FA] p-6">
        <p className="text-sm font-semibold text-slate-600">Checking volunteer session…</p>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-[#F5F6FA] text-slate-900">
      {/* Top Header */}
      <header className="bg-[#240B52] text-white shadow-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3">
          <div className="flex items-center gap-3">
            <span className="grid h-10 w-10 place-items-center rounded-xl bg-emerald-500/20 text-emerald-300">
              <HeartHandshake className="h-5 w-5" />
            </span>
            <div>
              <p className="text-sm font-black tracking-wide">Volunteer Portal</p>
              <p className="text-[11px] text-purple-200">Dedicated NGO Volunteer Workspace · Powered by ELTNOY</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onBack}
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/20 px-3 py-1.5 text-xs font-bold text-purple-100 hover:bg-white/10"
            >
              <ArrowLeft className="h-3.5 w-3.5" /> {initialSite ? 'Back to NGO Site' : 'Home'}
            </button>
            {profile && (
              <button
                type="button"
                onClick={() => void handleLogout()}
                disabled={busy}
                className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-rose-700"
              >
                <LogOut className="h-3.5 w-3.5" /> Sign Out
              </button>
            )}
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-6xl px-4 py-8">
        {notice && (
          <div role="status" className="mb-5 flex items-center justify-between rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-900">
            <span className="flex items-center gap-2"><CheckCircle2 className="h-4 w-4 text-emerald-700" />{notice}</span>
            <button type="button" onClick={() => setNotice(null)} className="text-xs underline">Dismiss</button>
          </div>
        )}
        {error && (
          <div role="alert" className="mb-5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-800">
            {error}
          </div>
        )}

        {!profile ? (
          /* SEPARATE VOLUNTEER AUTHENTICATION CARD */
          <div className="mx-auto grid max-w-4xl overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-xl md:grid-cols-12">
            <div className="flex flex-col justify-between bg-gradient-to-br from-[#240B52] via-[#3B1E8C] to-[#15803D] p-8 text-white md:col-span-5">
              <div>
                <span className="inline-flex rounded-xl bg-white/15 p-3">
                  <HeartHandshake className="h-7 w-7 text-emerald-300" />
                </span>
                <p className="mt-6 text-xs font-bold uppercase tracking-widest text-purple-200">Separate Volunteer Access</p>
                <h1 className="mt-2 text-2xl font-black leading-tight">Join Our Social Impact Volunteer Network</h1>
                <p className="mt-3 text-sm leading-6 text-purple-100">
                  Register or sign in with your Volunteer account to manage skills, availability, field project assignments, service hours, and verified certificates.
                </p>
              </div>
              <div className="mt-6 rounded-xl border border-white/20 bg-white/10 p-3 text-xs text-purple-100">
                <p className="font-bold text-white">Role Isolation Notice</p>
                <p className="mt-1">Volunteer accounts are completely separate from Student examination &amp; scholarship accounts.</p>
              </div>
            </div>

            <div className="p-7 md:col-span-7">
              <div className="mb-6 flex gap-2 rounded-xl bg-slate-100 p-1">
                <button
                  type="button"
                  onClick={() => { setAuthMode('login'); setError(null); }}
                  className={`flex-1 rounded-lg py-2 text-xs font-extrabold transition ${authMode === 'login' ? 'bg-white text-[#240B52] shadow-xs' : 'text-slate-600'}`}
                >
                  Volunteer Sign In
                </button>
                <button
                  type="button"
                  onClick={() => { setAuthMode('register'); setError(null); }}
                  className={`flex-1 rounded-lg py-2 text-xs font-extrabold transition ${authMode === 'register' ? 'bg-white text-[#15803D] shadow-xs' : 'text-slate-600'}`}
                >
                  New Volunteer Registration
                </button>
              </div>

              {authMode === 'login' ? (
                <form onSubmit={(e) => void handleLogin(e)} className="space-y-4">
                  <label className="block text-xs font-bold text-slate-700">
                    Volunteer Username or Email
                    <input
                      required
                      value={loginIdentifier}
                      onChange={(e) => setLoginIdentifier(e.target.value)}
                      placeholder="username or email@example.com"
                      className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm font-normal"
                    />
                  </label>
                  <label className="block text-xs font-bold text-slate-700">
                    Password
                    <input
                      required
                      type="password"
                      value={loginPassword}
                      onChange={(e) => setLoginPassword(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm font-normal"
                    />
                  </label>
                  <button
                    type="submit"
                    disabled={busy}
                    className="w-full rounded-xl bg-[#2E1065] py-3 text-sm font-extrabold text-white shadow-xs hover:bg-[#3B1E8C] disabled:opacity-60"
                  >
                    {busy ? 'Signing in…' : 'Sign In to Volunteer Portal'}
                  </button>
                </form>
              ) : (
                <form onSubmit={(e) => void handleRegister(e)} className="space-y-3.5">
                  <div className="grid gap-3 sm:grid-cols-2">
                    <label className="text-xs font-bold text-slate-700">
                      Full Name *
                      <input required value={reg.fullName} onChange={(e) => setReg((r) => ({ ...r, fullName: e.target.value }))} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal" />
                    </label>
                    <label className="text-xs font-bold text-slate-700">
                      Username *
                      <input required minLength={3} maxLength={60} pattern="[a-zA-Z0-9._-]+" value={reg.username} onChange={(e) => setReg((r) => ({ ...r, username: e.target.value }))} placeholder="e.g. anita_vol" className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal" />
                    </label>
                    <label className="text-xs font-bold text-slate-700">
                      Email Address *
                      <input required type="email" value={reg.email} onChange={(e) => setReg((r) => ({ ...r, email: e.target.value }))} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal" />
                    </label>
                    <label className="text-xs font-bold text-slate-700">
                      Mobile Number *
                      <input required value={reg.mobile} onChange={(e) => setReg((r) => ({ ...r, mobile: e.target.value }))} placeholder="10-digit mobile" className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal" />
                    </label>
                    <label className="text-xs font-bold text-slate-700 sm:col-span-2">
                      Password (min 12 characters) *
                      <input required type="password" minLength={12} maxLength={128} value={reg.password} onChange={(e) => setReg((r) => ({ ...r, password: e.target.value }))} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal" />
                    </label>
                    <label className="text-xs font-bold text-slate-700">
                      Organization Username (optional)
                      <input value={reg.instituteUsername} onChange={(e) => setReg((r) => ({ ...r, instituteUsername: e.target.value }))} placeholder="e.g. growindia" className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal" />
                    </label>
                    <label className="text-xs font-bold text-slate-700">
                      Availability
                      <input value={reg.availability} onChange={(e) => setReg((r) => ({ ...r, availability: e.target.value }))} placeholder="Weekends / Full-time / Evenings" className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal" />
                    </label>
                    <label className="text-xs font-bold text-slate-700">
                      Skills (comma separated)
                      <input value={reg.skillsText} onChange={(e) => setReg((r) => ({ ...r, skillsText: e.target.value }))} placeholder="Teaching, First Aid, Event Ops" className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal" />
                    </label>
                    <label className="text-xs font-bold text-slate-700">
                      Interests (comma separated)
                      <input value={reg.interestsText} onChange={(e) => setReg((r) => ({ ...r, interestsText: e.target.value }))} placeholder="Child Education, Rural Health" className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal" />
                    </label>
                  </div>
                  <button
                    type="submit"
                    disabled={busy}
                    className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#15803D] py-3 text-sm font-extrabold text-white shadow-xs hover:bg-[#166534] disabled:opacity-60"
                  >
                    <UserPlus className="h-4 w-4" /> {busy ? 'Creating Account…' : 'Register as Volunteer'}
                  </button>
                </form>
              )}
            </div>
          </div>
        ) : (
          /* AUTHENTICATED VOLUNTEER DASHBOARD */
          <div className="space-y-5">
            {/* Summary Strip */}
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs">
                <p className="text-xs font-bold text-slate-500">Volunteer ID</p>
                <p className="mt-1 font-mono text-lg font-black text-[#240B52]">{profile.volunteer_code}</p>
                <p className="mt-0.5 text-xs font-semibold capitalize text-emerald-700">Status: {profile.verification_status}</p>
              </div>
              <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs">
                <p className="text-xs font-bold text-slate-500">Assigned Projects</p>
                <p className="mt-1 text-2xl font-black text-[#1E1B4B]">{assignments.length}</p>
                <p className="mt-0.5 text-xs text-slate-500">Active &amp; completed tasks</p>
              </div>
              <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs">
                <p className="text-xs font-bold text-slate-500">Service Hours Logged</p>
                <p className="mt-1 text-2xl font-black text-[#15803D]">{totalHours} hrs</p>
                <p className="mt-0.5 text-xs text-slate-500">Verified activity hours</p>
              </div>
              <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs">
                <p className="text-xs font-bold text-slate-500">Issued Certificates</p>
                <p className="mt-1 text-2xl font-black text-[#5B21B6]">{certificates.length}</p>
                <p className="mt-0.5 text-xs text-slate-500">Verifiable online</p>
              </div>
            </div>

            {/* Tabs */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3">
              <div className="flex flex-wrap gap-2">
                {([
                  { id: 'profile', label: 'Profile & Skills', icon: UserRound },
                  { id: 'assignments', label: `Assignments (${assignments.length})`, icon: ClipboardList },
                  { id: 'certificates', label: `Certificates (${certificates.length})`, icon: Award },
                  { id: 'notifications', label: `Notifications (${notifications.length})`, icon: Bell },
                ] as const).map((t) => {
                  const Icon = t.icon;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setActiveTab(t.id)}
                      className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-extrabold transition ${
                        activeTab === t.id ? 'bg-[#2E1065] text-white' : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      <Icon className="h-4 w-4" /> {t.label}
                    </button>
                  );
                })}
              </div>
              <button
                type="button"
                onClick={() => void loadWorkspace()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-50"
              >
                <RefreshCw className="h-3.5 w-3.5" /> Refresh
              </button>
            </div>

            {/* PROFILE & SKILLS TAB */}
            {activeTab === 'profile' && (
              <form onSubmit={(e) => void handleSaveProfile(e)} className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
                <h2 className="text-base font-extrabold text-[#1E1B4B]">Volunteer Profile, Skills &amp; Availability</h2>
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  <label className="text-xs font-bold text-slate-700">
                    Full Name
                    <input value={edit.fullName} onChange={(e) => setEdit((f) => ({ ...f, fullName: e.target.value }))} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal" />
                  </label>
                  <label className="text-xs font-bold text-slate-700">
                    Qualification
                    <input value={edit.qualification} onChange={(e) => setEdit((f) => ({ ...f, qualification: e.target.value }))} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal" />
                  </label>
                  <label className="text-xs font-bold text-slate-700">
                    Occupation
                    <input value={edit.occupation} onChange={(e) => setEdit((f) => ({ ...f, occupation: e.target.value }))} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal" />
                  </label>
                  <label className="text-xs font-bold text-slate-700">
                    Skills (comma separated)
                    <input value={edit.skillsText} onChange={(e) => setEdit((f) => ({ ...f, skillsText: e.target.value }))} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal" />
                  </label>
                  <label className="text-xs font-bold text-slate-700">
                    Interests (comma separated)
                    <input value={edit.interestsText} onChange={(e) => setEdit((f) => ({ ...f, interestsText: e.target.value }))} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal" />
                  </label>
                  <label className="text-xs font-bold text-slate-700">
                    Availability
                    <input value={edit.availability} onChange={(e) => setEdit((f) => ({ ...f, availability: e.target.value }))} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal" />
                  </label>
                  <label className="text-xs font-bold text-slate-700">
                    Preferred Location
                    <input value={edit.preferredLocation} onChange={(e) => setEdit((f) => ({ ...f, preferredLocation: e.target.value }))} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal" />
                  </label>
                  <label className="text-xs font-bold text-slate-700">
                    City
                    <input value={edit.city} onChange={(e) => setEdit((f) => ({ ...f, city: e.target.value }))} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal" />
                  </label>
                  <label className="text-xs font-bold text-slate-700">
                    State
                    <input value={edit.state} onChange={(e) => setEdit((f) => ({ ...f, state: e.target.value }))} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal" />
                  </label>
                  <label className="text-xs font-bold text-slate-700 sm:col-span-2 lg:col-span-3">
                    Volunteering Experience
                    <textarea rows={3} value={edit.experience} onChange={(e) => setEdit((f) => ({ ...f, experience: e.target.value }))} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal" />
                  </label>
                </div>
                <div className="flex justify-end">
                  <button type="submit" disabled={busy} className="rounded-xl bg-[#15803D] px-5 py-2.5 text-sm font-extrabold text-white hover:bg-[#166534] disabled:opacity-60">
                    {busy ? 'Saving…' : 'Save Volunteer Profile'}
                  </button>
                </div>
              </form>
            )}

            {/* ASSIGNMENTS TAB */}
            {activeTab === 'assignments' && (
              <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
                <h2 className="text-base font-extrabold text-[#1E1B4B]">Assigned Projects &amp; Field Activities</h2>
                {assignments.length === 0 ? (
                  <p className="rounded-xl border border-dashed border-slate-200 bg-slate-50 p-6 text-center text-sm text-slate-500">
                    No projects assigned yet. Once verified by your organization, assignments will appear here.
                  </p>
                ) : (
                  <div className="grid gap-3 md:grid-cols-2">
                    {assignments.map((a) => (
                      <article key={a.id} className="rounded-xl border border-slate-200 p-4">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <h3 className="text-sm font-extrabold text-[#1E1B4B]">{a.project_title}</h3>
                            <p className="text-xs font-semibold text-[#5B21B6]">{a.role_title}</p>
                          </div>
                          <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-bold capitalize text-emerald-800">{a.status}</span>
                        </div>
                        <div className="mt-2.5 flex flex-wrap gap-3 text-xs text-slate-600">
                          {a.location && <span className="inline-flex items-center gap-1"><MapPin className="h-3.5 w-3.5 text-slate-400" />{a.location}</span>}
                          <span className="inline-flex items-center gap-1"><Clock className="h-3.5 w-3.5 text-slate-400" />{a.hours_logged} hrs logged</span>
                          <span className="inline-flex items-center gap-1"><CalendarDays className="h-3.5 w-3.5 text-slate-400" />{new Date(a.created_at).toLocaleDateString('en-IN')}</span>
                        </div>
                        {a.activity_notes && <p className="mt-2 rounded-lg bg-slate-50 p-2.5 text-xs text-slate-700">{a.activity_notes}</p>}
                      </article>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* CERTIFICATES TAB */}
            {activeTab === 'certificates' && (
              <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
                <h2 className="text-base font-extrabold text-[#1E1B4B]">Issued Volunteer Certificates</h2>
                {certificates.length === 0 ? (
                  <p className="rounded-xl border border-dashed border-slate-200 bg-slate-50 p-6 text-center text-sm text-slate-500">
                    No volunteer certificates issued yet.
                  </p>
                ) : (
                  <div className="grid gap-3 md:grid-cols-2">
                    {certificates.map((c) => (
                      <article key={c.id} className="rounded-xl border border-purple-200 bg-purple-50/40 p-4">
                        <div className="flex items-center gap-2 text-xs font-bold uppercase text-[#5B21B6]">
                          <ShieldCheck className="h-4 w-4 text-[#15803D]" /> {c.certificate_type} Certificate
                        </div>
                        <h3 className="mt-1 text-base font-black text-[#1E1B4B]">{c.title}</h3>
                        <p className="mt-1 font-mono text-xs font-bold text-slate-700">Code: {c.certificate_code}</p>
                        <p className="mt-1 text-xs text-slate-500">Issued {new Date(c.issued_at).toLocaleDateString('en-IN')}</p>
                      </article>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* NOTIFICATIONS TAB */}
            {activeTab === 'notifications' && (
              <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
                <h2 className="text-base font-extrabold text-[#1E1B4B]">Volunteer Notifications</h2>
                {notifications.length === 0 ? (
                  <p className="rounded-xl border border-dashed border-slate-200 bg-slate-50 p-6 text-center text-sm text-slate-500">
                    No notifications yet.
                  </p>
                ) : (
                  <ul className="space-y-2.5">
                    {notifications.map((n) => (
                      <li key={n.id} className="rounded-xl border border-slate-200 p-4">
                        <p className="text-sm font-extrabold text-[#1E1B4B]">{n.title}</p>
                        <p className="mt-1 text-xs text-slate-600">{n.body}</p>
                        <p className="mt-1 text-[11px] text-slate-400">{new Date(n.created_at).toLocaleString('en-IN')}</p>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </main>
  );
};
