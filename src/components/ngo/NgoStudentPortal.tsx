// Student NGO Portal — integrated inside the existing Student (`candidate`) dashboard.
// Reuses existing Student authentication & `auth_sessions` via `/api/ngo/student/*`.
import React, { useCallback, useEffect, useState } from 'react';
import {
  Bell,
  BookOpen,
  Briefcase,
  CheckCircle2,
  ExternalLink,
  FileText,
  GraduationCap,
  HeartHandshake,
  RefreshCw,
  Send,
  Upload,
  UserRound,
} from 'lucide-react';
import { apiRequest } from '../../api';

interface StudentProfile {
  user_id: string;
  student_code: string;
  institute_id: string | null;
  display_name?: string;
  login_id?: string;
  contact_email?: string;
  date_of_birth: string | null;
  gender: string;
  father_name: string;
  mother_name: string;
  address: string;
  state: string;
  district: string;
  city: string;
  pin_code: string;
  education_level: string;
  class_or_course: string;
  institution_name: string;
  board_or_university: string;
  academic_year: string;
  previous_qualification: string;
  academic_score: string;
  profile_completion_pct: number;
  verification_status: string;
}

interface NgoProgramApplication {
  id: string;
  application_code: string;
  institute_id: string;
  institute_name: string;
  program_type: 'scholarship' | 'free_education' | 'job';
  sub_category: string;
  status: string;
  review_notes: string;
  fee_paise: number;
  created_at: string;
}

interface NgoDocument {
  id: string;
  doc_type: string;
  file_name: string;
  mime_type: string;
  size_bytes: number;
  verified: boolean;
  uploaded_at: string;
}

interface NgoNotification {
  id: string;
  title: string;
  body: string;
  category: string;
  is_read: boolean;
  created_at: string;
}

type StudentNgoTab = 'profile' | 'applications' | 'documents' | 'notifications';

const STATUS_BADGE: Record<string, string> = {
  submitted: 'bg-blue-50 text-blue-800 border-blue-200',
  under_review: 'bg-amber-50 text-amber-800 border-amber-200',
  approved: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  verified: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  pending: 'bg-amber-50 text-amber-800 border-amber-200',
  rejected: 'bg-rose-50 text-rose-800 border-rose-200',
};

const PROGRAM_LABELS: Record<'scholarship' | 'free_education' | 'job', string> = {
  scholarship: 'Scholarship Programme',
  free_education: 'Free Education Programme',
  job: 'Job / Skill Placement',
};

function readInitialSiteSlug(): string {
  try {
    const params = new URLSearchParams(window.location.search);
    const fromQuery = params.get('site')?.trim().toLowerCase() ?? '';
    if (/^[a-z0-9][a-z0-9-]{1,28}[a-z0-9]$/.test(fromQuery)) return fromQuery;
    const stored = window.localStorage.getItem('eltnoy:candidate-origin-site')?.trim().toLowerCase() ?? '';
    if (/^[a-z0-9][a-z0-9-]{1,28}[a-z0-9]$/.test(stored)) return stored;
  } catch { /* ignore */ }
  return '';
}

export interface NgoStudentPortalProps {
  initialTab?: StudentNgoTab;
  initialProgramType?: 'scholarship' | 'free_education' | 'job';
}

export const NgoStudentPortal: React.FC<NgoStudentPortalProps> = ({ initialTab, initialProgramType }) => {
  const [activeTab, setActiveTab] = useState<StudentNgoTab>(initialTab ?? 'profile');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [profile, setProfile] = useState<StudentProfile | null>(null);
  const [applications, setApplications] = useState<NgoProgramApplication[]>([]);
  const [documents, setDocuments] = useState<NgoDocument[]>([]);
  const [notifications, setNotifications] = useState<NgoNotification[]>([]);

  // Profile form state
  const [profileForm, setProfileForm] = useState({
    instituteUsername: readInitialSiteSlug(),
    dateOfBirth: '',
    gender: '' as '' | 'Male' | 'Female' | 'Other',
    fatherName: '',
    motherName: '',
    address: '',
    state: '',
    district: '',
    city: '',
    pinCode: '',
    educationLevel: '',
    classOrCourse: '',
    institutionName: '',
    boardOrUniversity: '',
    academicYear: '',
    previousQualification: '',
    academicScore: '',
  });
  const [savingProfile, setSavingProfile] = useState(false);

  // New application form state
  const [appForm, setAppForm] = useState({
    instituteUsername: readInitialSiteSlug(),
    programType: (initialProgramType ?? 'scholarship') as 'scholarship' | 'free_education' | 'job',
    subCategory: '',
    guardianIncome: '',
    statement: '',
  });
  const [submittingApp, setSubmittingApp] = useState(false);

  useEffect(() => {
    if (initialTab) setActiveTab(initialTab);
  }, [initialTab]);

  useEffect(() => {
    if (initialProgramType) {
      setAppForm((prev) => ({ ...prev, programType: initialProgramType }));
    }
  }, [initialProgramType]);

  // Document upload state
  const [docType, setDocType] = useState<'photo' | 'id_proof' | 'marksheet' | 'bonafide' | 'resume' | 'other'>('id_proof');
  const [uploadingDoc, setUploadingDoc] = useState(false);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [profRes, appRes, docRes, notifRes] = await Promise.all([
        apiRequest<{ profile: StudentProfile }>('/api/ngo/student/profile'),
        apiRequest<{ applications: NgoProgramApplication[] }>('/api/ngo/student/applications'),
        apiRequest<{ documents: NgoDocument[] }>('/api/ngo/student/documents'),
        apiRequest<{ notifications: NgoNotification[] }>('/api/ngo/student/notifications'),
      ]);
      const p = profRes.profile;
      setProfile(p);
      setProfileForm((prev) => ({
        ...prev,
        dateOfBirth: p.date_of_birth ? String(p.date_of_birth).slice(0, 10) : '',
        gender: (['', 'Male', 'Female', 'Other'].includes(p.gender) ? p.gender : '') as '' | 'Male' | 'Female' | 'Other',
        fatherName: p.father_name || '',
        motherName: p.mother_name || '',
        address: p.address || '',
        state: p.state || '',
        district: p.district || '',
        city: p.city || '',
        pinCode: p.pin_code || '',
        educationLevel: p.education_level || '',
        classOrCourse: p.class_or_course || '',
        institutionName: p.institution_name || '',
        boardOrUniversity: p.board_or_university || '',
        academicYear: p.academic_year || '',
        previousQualification: p.previous_qualification || '',
        academicScore: p.academic_score || '',
      }));
      setApplications(appRes.applications ?? []);
      setDocuments(docRes.documents ?? []);
      setNotifications(notifRes.notifications ?? []);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not load NGO student portal data.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const handleSaveProfile = async (event: React.FormEvent) => {
    event.preventDefault();
    setSavingProfile(true);
    setError(null);
    setNotice(null);
    try {
      const payload: Record<string, unknown> = {
        dateOfBirth: profileForm.dateOfBirth || null,
        gender: profileForm.gender,
        fatherName: profileForm.fatherName,
        motherName: profileForm.motherName,
        address: profileForm.address,
        state: profileForm.state,
        district: profileForm.district,
        city: profileForm.city,
        pinCode: profileForm.pinCode,
        educationLevel: profileForm.educationLevel,
        classOrCourse: profileForm.classOrCourse,
        institutionName: profileForm.institutionName,
        boardOrUniversity: profileForm.boardOrUniversity,
        academicYear: profileForm.academicYear,
        previousQualification: profileForm.previousQualification,
        academicScore: profileForm.academicScore,
      };
      if (profileForm.instituteUsername.trim()) {
        payload.instituteUsername = profileForm.instituteUsername.trim().toLowerCase();
      }
      const res = await apiRequest<{ profile: StudentProfile }>('/api/ngo/student/profile', {
        method: 'PUT',
        body: JSON.stringify(payload),
      });
      setProfile(res.profile);
      setNotice('Student NGO profile saved successfully.');
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not save student profile.');
    } finally {
      setSavingProfile(false);
    }
  };

  const handleSubmitApplication = async (event: React.FormEvent) => {
    event.preventDefault();
    setSubmittingApp(true);
    setError(null);
    setNotice(null);
    try {
      const res = await apiRequest<{ application: NgoProgramApplication }>('/api/ngo/student/applications', {
        method: 'POST',
        body: JSON.stringify({
          instituteUsername: appForm.instituteUsername.trim().toLowerCase(),
          programType: appForm.programType,
          subCategory: appForm.subCategory.trim(),
          formData: {
            guardianIncome: appForm.guardianIncome.trim(),
            statement: appForm.statement.trim(),
            educationLevel: profileForm.educationLevel,
            classOrCourse: profileForm.classOrCourse,
          },
        }),
      });
      setNotice(`Application submitted! Reference Code: ${res.application.application_code}`);
      setAppForm((prev) => ({ ...prev, subCategory: '', guardianIncome: '', statement: '' }));
      await loadAll();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not submit program application.');
    } finally {
      setSubmittingApp(false);
    }
  };

  const handleUploadDocument = async (file?: File) => {
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      setError('Document must be 5 MB or smaller (PDF, JPG, or PNG).');
      return;
    }
    setUploadingDoc(true);
    setError(null);
    setNotice(null);
    try {
      const url = `/api/ngo/student/documents?docType=${encodeURIComponent(docType)}&filename=${encodeURIComponent(file.name)}`;
      const res = await fetch(url, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/octet-stream' },
        body: await file.arrayBuffer(),
      });
      const body = (await res.json().catch(() => ({}))) as { error?: string; document?: NgoDocument };
      if (!res.ok) throw new Error(body.error || 'Document upload failed.');
      setNotice(`Uploaded ${body.document?.file_name ?? file.name} securely.`);
      await loadAll();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not upload document.');
    } finally {
      setUploadingDoc(false);
    }
  };

  const handleMarkRead = async (id: string) => {
    try {
      await apiRequest(`/api/ngo/student/notifications/${encodeURIComponent(id)}/read`, { method: 'PUT' });
      setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, is_read: true } : n)));
    } catch {
      /* ignore transient error */
    }
  };

  const unreadCount = notifications.filter((n) => !n.is_read).length;

  return (
    <section className="space-y-5">
      {/* Header Banner */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-purple-200 bg-gradient-to-r from-[#240B52] via-[#3B1E8C] to-[#15803D] p-5 text-white shadow-sm">
        <div className="flex items-center gap-3">
          <span className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-white/15">
            <HeartHandshake className="h-6 w-6 text-emerald-300" />
          </span>
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-purple-200">NGO Student Portal</p>
            <h2 className="text-xl font-black">Scholarships, Free Education &amp; Profile</h2>
            <p className="mt-0.5 text-xs text-purple-100">
              Student Code: <strong className="font-mono text-white">{profile?.student_code ?? 'Loading…'}</strong>
              {' · '}Profile Completion: <strong>{profile?.profile_completion_pct ?? 0}%</strong>
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <span className="rounded-full bg-white/15 px-3 py-1 text-xs font-bold capitalize">
            Verification: {profile?.verification_status ?? 'pending'}
          </span>
          <button
            type="button"
            onClick={() => void loadAll()}
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-lg bg-white/15 px-3 py-1.5 text-xs font-bold text-white hover:bg-white/25 disabled:opacity-60"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} /> Refresh
          </button>
        </div>
      </div>

      {/* Progress Bar */}
      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs">
        <div className="flex items-center justify-between text-xs font-bold text-slate-700">
          <span>Profile completeness</span>
          <span className="text-[#15803D]">{profile?.profile_completion_pct ?? 0}%</span>
        </div>
        <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-100">
          <div
            className="h-full rounded-full bg-gradient-to-r from-[#5B21B6] to-[#15803D] transition-all"
            style={{ width: `${Math.min(100, Math.max(0, profile?.profile_completion_pct ?? 0))}%` }}
          />
        </div>
      </div>

      {/* Alerts */}
      {notice && (
        <div role="status" className="flex items-center justify-between rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-900">
          <span className="flex items-center gap-2"><CheckCircle2 className="h-4 w-4 text-emerald-700" />{notice}</span>
          <button type="button" onClick={() => setNotice(null)} className="text-xs underline">Dismiss</button>
        </div>
      )}
      {error && (
        <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-800">
          {error}
        </div>
      )}

      {/* Sub-navigation Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-3">
        {([
          { id: 'profile', label: 'Profile & Education', icon: UserRound },
          { id: 'applications', label: `Applications (${applications.length})`, icon: GraduationCap },
          { id: 'documents', label: `Documents (${documents.length})`, icon: FileText },
          { id: 'notifications', label: `Notifications${unreadCount > 0 ? ` (${unreadCount})` : ''}`, icon: Bell },
        ] as const).map((t) => {
          const Icon = t.icon;
          const active = activeTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setActiveTab(t.id)}
              className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-extrabold transition ${
                active
                  ? 'bg-[#2E1065] text-white shadow-xs'
                  : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              <Icon className="h-4 w-4" />
              {t.label}
            </button>
          );
        })}
      </div>

      {/* TAB 1: PROFILE & EDUCATION */}
      {activeTab === 'profile' && (
        <form onSubmit={(e) => void handleSaveProfile(e)} className="space-y-5 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div>
            <h3 className="text-base font-extrabold text-[#1E1B4B]">Personal, Contact &amp; Academic Details</h3>
            <p className="mt-0.5 text-xs text-slate-500">Keep your details updated so organizations can verify your scholarship and free-education eligibility faster.</p>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <label className="text-xs font-bold text-slate-700">
              Organization Website Username (optional)
              <input
                value={profileForm.instituteUsername}
                onChange={(e) => setProfileForm((f) => ({ ...f, instituteUsername: e.target.value }))}
                placeholder="e.g. growindiango"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal"
              />
            </label>
            <label className="text-xs font-bold text-slate-700">
              Date of Birth
              <input
                type="date"
                value={profileForm.dateOfBirth}
                onChange={(e) => setProfileForm((f) => ({ ...f, dateOfBirth: e.target.value }))}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal"
              />
            </label>
            <label className="text-xs font-bold text-slate-700">
              Gender
              <select
                value={profileForm.gender}
                onChange={(e) => setProfileForm((f) => ({ ...f, gender: e.target.value as '' | 'Male' | 'Female' | 'Other' }))}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-normal"
              >
                <option value="">Select gender</option>
                <option value="Male">Male</option>
                <option value="Female">Female</option>
                <option value="Other">Other</option>
              </select>
            </label>
            <label className="text-xs font-bold text-slate-700">
              Father&apos;s Name
              <input value={profileForm.fatherName} onChange={(e) => setProfileForm((f) => ({ ...f, fatherName: e.target.value }))} maxLength={120} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal" />
            </label>
            <label className="text-xs font-bold text-slate-700">
              Mother&apos;s Name
              <input value={profileForm.motherName} onChange={(e) => setProfileForm((f) => ({ ...f, motherName: e.target.value }))} maxLength={120} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal" />
            </label>
            <label className="text-xs font-bold text-slate-700">
              PIN Code (6 digits)
              <input value={profileForm.pinCode} onChange={(e) => setProfileForm((f) => ({ ...f, pinCode: e.target.value }))} maxLength={6} pattern="^$|^[0-9]{6}$" className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal" />
            </label>
            <label className="text-xs font-bold text-slate-700 sm:col-span-2 lg:col-span-3">
              Address
              <input value={profileForm.address} onChange={(e) => setProfileForm((f) => ({ ...f, address: e.target.value }))} maxLength={500} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal" />
            </label>
            <label className="text-xs font-bold text-slate-700">
              City
              <input value={profileForm.city} onChange={(e) => setProfileForm((f) => ({ ...f, city: e.target.value }))} maxLength={80} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal" />
            </label>
            <label className="text-xs font-bold text-slate-700">
              District
              <input value={profileForm.district} onChange={(e) => setProfileForm((f) => ({ ...f, district: e.target.value }))} maxLength={80} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal" />
            </label>
            <label className="text-xs font-bold text-slate-700">
              State
              <input value={profileForm.state} onChange={(e) => setProfileForm((f) => ({ ...f, state: e.target.value }))} maxLength={80} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal" />
            </label>
          </div>

          <div className="border-t border-slate-100 pt-4">
            <h4 className="text-sm font-extrabold text-[#1E1B4B]">Academic Information</h4>
            <div className="mt-3 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <label className="text-xs font-bold text-slate-700">
                Education Level
                <input value={profileForm.educationLevel} onChange={(e) => setProfileForm((f) => ({ ...f, educationLevel: e.target.value }))} placeholder="e.g. Class 10 / Undergraduate" maxLength={80} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal" />
              </label>
              <label className="text-xs font-bold text-slate-700">
                Class / Course
                <input value={profileForm.classOrCourse} onChange={(e) => setProfileForm((f) => ({ ...f, classOrCourse: e.target.value }))} placeholder="e.g. B.Sc / Class 12 Science" maxLength={120} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal" />
              </label>
              <label className="text-xs font-bold text-slate-700">
                School / College Name
                <input value={profileForm.institutionName} onChange={(e) => setProfileForm((f) => ({ ...f, institutionName: e.target.value }))} maxLength={160} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal" />
              </label>
              <label className="text-xs font-bold text-slate-700">
                Board / University
                <input value={profileForm.boardOrUniversity} onChange={(e) => setProfileForm((f) => ({ ...f, boardOrUniversity: e.target.value }))} maxLength={160} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal" />
              </label>
              <label className="text-xs font-bold text-slate-700">
                Academic Year
                <input value={profileForm.academicYear} onChange={(e) => setProfileForm((f) => ({ ...f, academicYear: e.target.value }))} placeholder="2026-27" maxLength={40} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal" />
              </label>
              <label className="text-xs font-bold text-slate-700">
                Previous Qualification &amp; Score
                <input value={profileForm.academicScore} onChange={(e) => setProfileForm((f) => ({ ...f, academicScore: e.target.value }))} placeholder="e.g. 88% in Class 10" maxLength={40} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal" />
              </label>
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={savingProfile}
              className="rounded-xl bg-[#15803D] px-5 py-2.5 text-sm font-extrabold text-white shadow-xs hover:bg-[#166534] disabled:opacity-60"
            >
              {savingProfile ? 'Saving Profile…' : 'Save Student Profile'}
            </button>
          </div>
        </form>
      )}

      {/* TAB 2: SCHOLARSHIP, FREE EDUCATION & JOB APPLICATIONS */}
      {activeTab === 'applications' && (
        <div className="grid gap-5 lg:grid-cols-12">
          <form onSubmit={(e) => void handleSubmitApplication(e)} className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs lg:col-span-5">
            <div>
              <h3 className="text-base font-extrabold text-[#1E1B4B]">Submit New Program Application</h3>
              <p className="mt-0.5 text-xs text-slate-500">Scholarship, Free Education, and Job applications carry zero automatic charge (₹0).</p>
            </div>

            <label className="block text-xs font-bold text-slate-700">
              Organization Website Username *
              <input
                required
                value={appForm.instituteUsername}
                onChange={(e) => setAppForm((f) => ({ ...f, instituteUsername: e.target.value }))}
                placeholder="e.g. growindiango"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal"
              />
            </label>

            <label className="block text-xs font-bold text-slate-700">
              Program Type *
              <select
                value={appForm.programType}
                onChange={(e) => setAppForm((f) => ({ ...f, programType: e.target.value as 'scholarship' | 'free_education' | 'job' }))}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-normal"
              >
                <option value="scholarship">Scholarship Programme (Free)</option>
                <option value="free_education">Free Education Programme (Free)</option>
                <option value="job">Job / Skill Placement (Free)</option>
              </select>
            </label>

            <label className="block text-xs font-bold text-slate-700">
              Category / Track (optional)
              <input
                value={appForm.subCategory}
                onChange={(e) => setAppForm((f) => ({ ...f, subCategory: e.target.value }))}
                placeholder="e.g. Merit Scholarship / Class 1-12 EWS / Field Coordinator"
                maxLength={80}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal"
              />
            </label>

            <label className="block text-xs font-bold text-slate-700">
              Annual Family Income / Relevant Details
              <input
                value={appForm.guardianIncome}
                onChange={(e) => setAppForm((f) => ({ ...f, guardianIncome: e.target.value }))}
                placeholder="e.g. Below ₹2,00,000 / Relevant experience"
                maxLength={120}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal"
              />
            </label>

            <label className="block text-xs font-bold text-slate-700">
              Statement of Purpose / Application Note
              <textarea
                rows={4}
                value={appForm.statement}
                onChange={(e) => setAppForm((f) => ({ ...f, statement: e.target.value }))}
                maxLength={900}
                placeholder="Describe your educational need, achievements, or role interest…"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal"
              />
            </label>

            <button
              type="submit"
              disabled={submittingApp}
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#2E1065] px-4 py-2.5 text-sm font-extrabold text-white hover:bg-[#3B1E8C] disabled:opacity-60"
            >
              <Send className="h-4 w-4" /> {submittingApp ? 'Submitting…' : 'Submit Application (₹0)'}
            </button>
          </form>

          <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs lg:col-span-7">
            <h3 className="text-base font-extrabold text-[#1E1B4B]">My NGO Program Applications</h3>
            {applications.length === 0 ? (
              <p className="rounded-xl border border-dashed border-slate-200 bg-slate-50 p-6 text-center text-sm text-slate-500">
                No scholarship, free education, or job applications submitted yet.
              </p>
            ) : (
              <div className="space-y-3">
                {applications.map((app) => (
                  <article key={app.id} className="rounded-xl border border-slate-200 p-4">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <span className="inline-flex items-center gap-1 text-[11px] font-bold uppercase text-[#5B21B6]">
                          {app.program_type === 'scholarship' ? <GraduationCap className="h-3.5 w-3.5" /> : app.program_type === 'free_education' ? <BookOpen className="h-3.5 w-3.5" /> : <Briefcase className="h-3.5 w-3.5" />}
                          {PROGRAM_LABELS[app.program_type]}
                        </span>
                        <h4 className="mt-0.5 text-sm font-extrabold text-[#1E1B4B]">{app.institute_name}</h4>
                        <p className="font-mono text-xs text-slate-500">{app.application_code}{app.sub_category ? ` · ${app.sub_category}` : ''}</p>
                      </div>
                      <span className={`rounded-full border px-2.5 py-0.5 text-[11px] font-bold capitalize ${STATUS_BADGE[app.status] ?? 'bg-slate-100 text-slate-700 border-slate-200'}`}>
                        {app.status.replace(/_/g, ' ')}
                      </span>
                    </div>
                    {app.review_notes && (
                      <p className="mt-2 rounded-lg bg-slate-50 p-2.5 text-xs text-slate-700">
                        <strong>Review Note:</strong> {app.review_notes}
                      </p>
                    )}
                    <p className="mt-2 text-[11px] text-slate-500">
                      Submitted {new Date(app.created_at).toLocaleDateString('en-IN')} · Fee: {app.fee_paise > 0 ? `₹${(app.fee_paise / 100).toFixed(2)}` : 'Free (₹0)'}
                    </p>
                  </article>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 3: PRIVATE DOCUMENT VAULT */}
      {activeTab === 'documents' && (
        <div className="grid gap-5 lg:grid-cols-12">
          <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs lg:col-span-5">
            <div>
              <h3 className="text-base font-extrabold text-[#1E1B4B]">Upload Private Document</h3>
              <p className="mt-0.5 text-xs text-slate-500">Files are validated by magic bytes (PDF, JPG, PNG up to 5 MB) and stored in private object storage.</p>
            </div>
            <label className="block text-xs font-bold text-slate-700">
              Document Type
              <select
                value={docType}
                onChange={(e) => setDocType(e.target.value as typeof docType)}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-normal"
              >
                <option value="photo">Passport Photo</option>
                <option value="id_proof">Identity Proof (Aadhaar / School ID)</option>
                <option value="marksheet">Marksheet / Academic Transcript</option>
                <option value="bonafide">Bonafide / Income Certificate</option>
                <option value="resume">Resume / CV</option>
                <option value="other">Other Supporting Document</option>
              </select>
            </label>
            <label className={`flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed border-purple-200 bg-purple-50/40 p-6 text-center transition hover:border-purple-400 ${uploadingDoc ? 'pointer-events-none opacity-60' : ''}`}>
              <Upload className="h-6 w-6 text-[#5B21B6]" />
              <span className="mt-2 text-sm font-bold text-[#1E1B4B]">{uploadingDoc ? 'Uploading securely…' : 'Choose PDF, JPG, or PNG file'}</span>
              <span className="mt-1 text-xs text-slate-500">Maximum size: 5 MB</span>
              <input
                type="file"
                accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png"
                className="sr-only"
                disabled={uploadingDoc}
                onChange={(e) => {
                  void handleUploadDocument(e.target.files?.[0]);
                  e.target.value = '';
                }}
              />
            </label>
          </div>

          <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs lg:col-span-7">
            <h3 className="text-base font-extrabold text-[#1E1B4B]">Uploaded Documents</h3>
            {documents.length === 0 ? (
              <p className="rounded-xl border border-dashed border-slate-200 bg-slate-50 p-6 text-center text-sm text-slate-500">
                No documents uploaded yet.
              </p>
            ) : (
              <ul className="divide-y divide-slate-100">
                {documents.map((doc) => (
                  <li key={doc.id} className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0">
                    <div>
                      <p className="text-sm font-bold text-[#1E1B4B]">{doc.file_name}</p>
                      <p className="text-xs text-slate-500">
                        <span className="uppercase">{doc.doc_type.replace(/_/g, ' ')}</span> · {(doc.size_bytes / 1024).toFixed(1)} KB · {new Date(doc.uploaded_at).toLocaleDateString('en-IN')}
                      </p>
                    </div>
                    <a
                      href={`/api/ngo/student/documents/${encodeURIComponent(doc.id)}/content`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 rounded-lg border border-purple-200 bg-purple-50 px-3 py-1.5 text-xs font-bold text-[#5B21B6] hover:bg-purple-100"
                    >
                      View <ExternalLink className="h-3.5 w-3.5" />
                    </a>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}

      {/* TAB 4: NOTIFICATIONS */}
      {activeTab === 'notifications' && (
        <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <h3 className="text-base font-extrabold text-[#1E1B4B]">NGO Portal Notifications</h3>
          {notifications.length === 0 ? (
            <p className="rounded-xl border border-dashed border-slate-200 bg-slate-50 p-6 text-center text-sm text-slate-500">
              No notifications yet. Updates from your organization will appear here.
            </p>
          ) : (
            <ul className="space-y-2.5">
              {notifications.map((n) => (
                <li key={n.id} className={`rounded-xl border p-4 ${n.is_read ? 'border-slate-200 bg-white' : 'border-purple-200 bg-purple-50/50'}`}>
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <p className="text-sm font-extrabold text-[#1E1B4B]">{n.title}</p>
                      <p className="mt-1 text-xs leading-5 text-slate-600">{n.body}</p>
                      <p className="mt-1.5 text-[11px] text-slate-400">{new Date(n.created_at).toLocaleString('en-IN')}</p>
                    </div>
                    {!n.is_read && (
                      <button
                        type="button"
                        onClick={() => void handleMarkRead(n.id)}
                        className="rounded-lg bg-[#2E1065] px-3 py-1 text-[11px] font-bold text-white hover:bg-[#3B1E8C]"
                      >
                        Mark read
                      </button>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </section>
  );
};
