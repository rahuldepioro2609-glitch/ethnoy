import React, { useEffect, useMemo, useState } from 'react';
import {
  Briefcase,
  CalendarDays,
  CheckCircle2,
  ClipboardList,
  GraduationCap,
  IndianRupee,
  KeyRound,
  LogIn,
  LogOut,
  MailCheck,
  MapPin,
  Send,
  ShieldCheck,
  Sparkles,
  Upload,
  UserPlus,
  X,
} from 'lucide-react';
import {
  resolveDepartmentLabel,
  resolveLaunchTitle,
  type LaunchKind,
  type LaunchPortalFormData,
} from '../../utils/launchPortal';

interface PublicLaunchItem {
  id: string;
  kind: LaunchKind;
  referenceCode: string;
  approvedAt: string;
  liveFormUrl: string;
  applicationsCount?: number;
  formQuotaLimit?: number;
  quotaReached?: boolean;
  data: LaunchPortalFormData;
}

interface PublicLaunchPortalOverlayProps {
  username: string;
  organisationName: string;
}

interface OtrCandidateProfile {
  userId: string;
  registrationNumber: string;
  fullName: string;
  email: string;
  mobile: string;
  dateOfBirth?: string;
  gender?: string;
  fatherName?: string;
  motherName?: string;
  category?: string;
  address?: string;
  state?: string;
  district?: string;
  city?: string;
  pinCode?: string;
  currentClass?: string;
  schoolName?: string;
}

interface SubmittedReceipt {
  applicationCode: string;
  otrRegistrationNumber: string;
  title: string;
  organisationName: string;
  applicantName: string;
  mobile: string;
  submittedAt: string;
}

function getOtrStorageKey(username: string): string {
  return `ngo_launch_otr_${username.trim().toLowerCase()}`;
}

function loadStoredOtr(username: string): OtrCandidateProfile | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.sessionStorage.getItem(getOtrStorageKey(username));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<OtrCandidateProfile>;
    if (parsed && typeof parsed.registrationNumber === 'string' && parsed.registrationNumber.trim().length >= 4) {
      return {
        userId: String(parsed.userId || ''),
        registrationNumber: parsed.registrationNumber.trim(),
        fullName: String(parsed.fullName || ''),
        email: String(parsed.email || ''),
        mobile: String(parsed.mobile || ''),
        dateOfBirth: parsed.dateOfBirth ? String(parsed.dateOfBirth) : undefined,
        gender: parsed.gender ? String(parsed.gender) : undefined,
        fatherName: parsed.fatherName ? String(parsed.fatherName) : undefined,
        motherName: parsed.motherName ? String(parsed.motherName) : undefined,
        category: parsed.category ? String(parsed.category) : undefined,
        address: parsed.address ? String(parsed.address) : undefined,
        state: parsed.state ? String(parsed.state) : undefined,
        district: parsed.district ? String(parsed.district) : undefined,
        city: parsed.city ? String(parsed.city) : undefined,
        pinCode: parsed.pinCode ? String(parsed.pinCode) : undefined,
        currentClass: parsed.currentClass ? String(parsed.currentClass) : undefined,
        schoolName: parsed.schoolName ? String(parsed.schoolName) : undefined,
      };
    }
  } catch {
    // ignore storage errors
  }
  return null;
}

function saveStoredOtr(username: string, candidate: OtrCandidateProfile | null): void {
  if (typeof window === 'undefined') return;
  try {
    const key = getOtrStorageKey(username);
    if (!candidate) {
      window.sessionStorage.removeItem(key);
    } else {
      window.sessionStorage.setItem(key, JSON.stringify(candidate));
    }
  } catch {
    // ignore storage errors
  }
}

function buildPrefilledAnswers(candidate: OtrCandidateProfile): Record<string, string> {
  const prefill: Record<string, string> = {};
  if (candidate.dateOfBirth) prefill.dob = candidate.dateOfBirth.slice(0, 10);
  if (candidate.gender) prefill.gender = candidate.gender;
  if (candidate.fatherName) {
    prefill.father_name = candidate.fatherName;
    prefill.father_mother_name = candidate.fatherName;
  }
  if (candidate.motherName) prefill.mother_name = candidate.motherName;
  if (candidate.category) prefill.category = candidate.category;
  if (candidate.address) prefill.address = candidate.address;
  if (candidate.state) prefill.state_name = candidate.state;
  if (candidate.district) prefill.district_name = candidate.district;
  if (candidate.city) prefill.block_tehsil = candidate.city;
  if (candidate.pinCode) prefill.pin_code = candidate.pinCode;
  if (candidate.schoolName) prefill.school_college = candidate.schoolName;
  if (candidate.currentClass) prefill.class_qualification = candidate.currentClass;
  return prefill;
}

function readUploadFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    if (file.size > 1_200_000 && !file.type.startsWith('image/')) {
      reject(new Error('PDF / document file must be under 1.2 MB.'));
      return;
    }
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read selected file.'));
    reader.onload = () => {
      const raw = typeof reader.result === 'string' ? reader.result : '';
      if (!file.type.startsWith('image/') || file.size <= 350_000) {
        resolve(raw);
        return;
      }
      const img = new Image();
      img.onerror = () => resolve(raw);
      img.onload = () => {
        const maxDim = 1200;
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(img.width * scale));
        canvas.height = Math.max(1, Math.round(img.height * scale));
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(raw);
          return;
        }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/jpeg', 0.78));
      };
      img.src = raw;
    };
    reader.readAsDataURL(file);
  });
}

export const PublicLaunchPortalOverlay: React.FC<PublicLaunchPortalOverlayProps> = ({
  username,
  organisationName,
}) => {
  const [items, setItems] = useState<PublicLaunchItem[]>([]);
  const [orgDisplayName, setOrgDisplayName] = useState<string>(organisationName);
  const [listOpen, setListOpen] = useState<boolean>(false);
  const [activeItem, setActiveItem] = useState<PublicLaunchItem | null>(null);

  // Mandatory OTR Gate state
  const [otrCandidate, setOtrCandidate] = useState<OtrCandidateProfile | null>(() => loadStoredOtr(username));
  const [otrTab, setOtrTab] = useState<'login' | 'register'>('login');
  const [otrBusy, setOtrBusy] = useState(false);
  const [otrError, setOtrError] = useState<string | null>(null);
  const [otrNotice, setOtrNotice] = useState<string | null>(null);

  // OTR Login form
  const [loginIdentifier, setLoginIdentifier] = useState('');
  const [loginPassword, setLoginPassword] = useState('');

  // New OTR Registration + 6-digit Email OTP form
  const [regFullName, setRegFullName] = useState('');
  const [regDob, setRegDob] = useState('');
  const [regGender, setRegGender] = useState<'Male' | 'Female' | 'Other'>('Male');
  const [regEmail, setRegEmail] = useState('');
  const [regMobile, setRegMobile] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [otpStep, setOtpStep] = useState<{ otpId: string; email: string } | null>(null);
  const [otpCode, setOtpCode] = useState('');

  // Dynamic application form state (unlocked after OTR)
  const [applicantName, setApplicantName] = useState('');
  const [mobile, setMobile] = useState('');
  const [email, setEmail] = useState('');
  const [selectedPost, setSelectedPost] = useState('');
  const [selectedExamState, setSelectedExamState] = useState('');
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [receipt, setReceipt] = useState<SubmittedReceipt | null>(null);

  const applyCandidateToForm = (candidate: OtrCandidateProfile) => {
    setApplicantName(candidate.fullName || '');
    setMobile(candidate.mobile || '');
    setEmail(candidate.email || '');
    setAnswers((prev) => ({
      ...buildPrefilledAnswers(candidate),
      ...prev,
    }));
  };

  useEffect(() => {
    const stored = loadStoredOtr(username);
    setOtrCandidate(stored);
  }, [username]);

  useEffect(() => {
    let mounted = true;
    fetch(`/api/public/sites/${encodeURIComponent(username)}/launch-portal`, { credentials: 'omit' })
      .then(async (res) => {
        if (!res.ok) return null;
        return res.json() as Promise<{
          organisationName?: string;
          items?: PublicLaunchItem[];
        }>;
      })
      .then((payload) => {
        if (!mounted || !payload || !Array.isArray(payload.items)) return;
        setItems(payload.items);
        if (payload.organisationName) setOrgDisplayName(payload.organisationName);

        // Auto-open specific form when visited via ?launch=<referenceCode or id>
        if (typeof window !== 'undefined') {
          const params = new URLSearchParams(window.location.search);
          const launchParam = (params.get('launch') || '').trim().toLowerCase();
          if (launchParam) {
            const matched = payload.items.find(
              (x) =>
                x.referenceCode.toLowerCase() === launchParam ||
                x.id.toLowerCase() === launchParam,
            );
            if (matched) {
              setActiveItem(matched);
              if (matched.kind === 'job' && matched.data.posts.length > 0) {
                setSelectedPost(matched.data.posts[0].postName || '');
              }
              const stored = loadStoredOtr(username);
              if (stored) {
                setApplicantName(stored.fullName || '');
                setMobile(stored.mobile || '');
                setEmail(stored.email || '');
                setAnswers(buildPrefilledAnswers(stored));
              }
            }
          }
        }
      })
      .catch(() => {
        // Silent fallback on public site
      });
    return () => {
      mounted = false;
    };
  }, [username]);

  const enabledFields = useMemo(
    () => (activeItem ? activeItem.data.applicantFields.filter((f) => f.enabled) : []),
    [activeItem],
  );

  const openForm = (item: PublicLaunchItem) => {
    setActiveItem(item);
    setListOpen(false);
    setErrorMsg(null);
    setOtrError(null);
    setOtrNotice(null);
    setReceipt(null);
    setSelectedPost(item.kind === 'job' && item.data.posts.length > 0 ? item.data.posts[0].postName || '' : '');
    setSelectedExamState('');
    if (otrCandidate) {
      setApplicantName(otrCandidate.fullName || '');
      setMobile(otrCandidate.mobile || '');
      setEmail(otrCandidate.email || '');
      setAnswers(buildPrefilledAnswers(otrCandidate));
    } else {
      setApplicantName('');
      setMobile('');
      setEmail('');
      setAnswers({});
    }
    if (typeof window !== 'undefined') {
      const url = new URL(window.location.href);
      url.searchParams.set('launch', item.referenceCode);
      window.history.replaceState({}, '', url.toString());
    }
  };

  const closeForm = () => {
    setActiveItem(null);
    setErrorMsg(null);
    setOtrError(null);
    setOtrNotice(null);
    setReceipt(null);
    if (typeof window !== 'undefined') {
      const url = new URL(window.location.href);
      if (url.searchParams.has('launch')) {
        url.searchParams.delete('launch');
        window.history.replaceState({}, '', url.toString());
      }
    }
  };

  const handleOtrLogout = () => {
    setOtrCandidate(null);
    saveStoredOtr(username, null);
    setOtrNotice(null);
    setOtrError(null);
    setApplicantName('');
    setMobile('');
    setEmail('');
    setAnswers({});
  };

  const handleOtrLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setOtrError(null);
    setOtrNotice(null);
    if (!loginIdentifier.trim() || !loginPassword) {
      setOtrError('Please enter your OTR Registration Number / Email and Password.');
      return;
    }
    setOtrBusy(true);
    try {
      const res = await fetch(`/api/public/sites/${encodeURIComponent(username)}/scholarship-login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'omit',
        body: JSON.stringify({
          identifier: loginIdentifier.trim(),
          password: loginPassword,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.error || 'Invalid OTR credentials.');
      }
      const cand = data.candidate as OtrCandidateProfile;
      setOtrCandidate(cand);
      saveStoredOtr(username, cand);
      setAnswers(buildPrefilledAnswers(cand));
      setApplicantName(cand.fullName || '');
      setMobile(cand.mobile || '');
      setEmail(cand.email || '');
      setLoginPassword('');
      setOtrNotice(`OTR Verified (${cand.registrationNumber}). Your application form is now unlocked.`);
    } catch (err) {
      setOtrError(err instanceof Error ? err.message : 'Could not verify OTR login.');
    } finally {
      setOtrBusy(false);
    }
  };

  const handleStartNewOtr = async (e: React.FormEvent) => {
    e.preventDefault();
    setOtrError(null);
    setOtrNotice(null);
    if (regFullName.trim().length < 2) {
      setOtrError('Please enter candidate full name.');
      return;
    }
    if (!regDob) {
      setOtrError('Please select date of birth.');
      return;
    }
    if (regPassword.length < 8) {
      setOtrError('Password must be at least 8 characters.');
      return;
    }
    setOtrBusy(true);
    try {
      const res = await fetch(`/api/public/sites/${encodeURIComponent(username)}/scholarship-otr/start`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'omit',
        body: JSON.stringify({
          fullName: regFullName.trim(),
          dateOfBirth: regDob,
          gender: regGender,
          email: regEmail.trim(),
          mobile: regMobile.trim(),
          password: regPassword,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.error || 'Could not send OTR verification OTP.');
      }
      setOtpStep({ otpId: String(data.otpId), email: String(data.email || regEmail.trim()) });
      setOtpCode('');
      setOtrNotice(data?.message || '6-digit verification OTP sent to your email.');
    } catch (err) {
      setOtrError(err instanceof Error ? err.message : 'OTR registration could not start.');
    } finally {
      setOtrBusy(false);
    }
  };

  const handleVerifyOtrOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!otpStep) return;
    setOtrError(null);
    setOtrNotice(null);
    if (!/^\d{6}$/.test(otpCode.trim())) {
      setOtrError('Please enter the 6-digit OTP sent to your email.');
      return;
    }
    setOtrBusy(true);
    try {
      const res = await fetch(`/api/public/sites/${encodeURIComponent(username)}/scholarship-otr/verify`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'omit',
        body: JSON.stringify({
          otpId: otpStep.otpId,
          otpCode: otpCode.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.error || 'Invalid or expired OTP.');
      }
      const reg = data.registration as OtrCandidateProfile;
      setOtrCandidate(reg);
      saveStoredOtr(username, reg);
      setOtpStep(null);
      setOtpCode('');
      setRegPassword('');
      setAnswers(buildPrefilledAnswers(reg));
      setApplicantName(reg.fullName || '');
      setMobile(reg.mobile || '');
      setEmail(reg.email || '');
      applyCandidateToForm(reg);
      setOtrNotice(`OTR Completed! Your OTR Registration Number is ${reg.registrationNumber}. Form unlocked below.`);
    } catch (err) {
      setOtrError(err instanceof Error ? err.message : 'OTP verification failed.');
    } finally {
      setOtrBusy(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeItem) return;
    if (!otrCandidate?.registrationNumber) {
      setErrorMsg('Please complete One-Time Registration (OTR) first.');
      return;
    }
    setErrorMsg(null);

    const resolvedName = applicantName.trim() || (answers.full_name || '').trim();
    const resolvedMobile = mobile.trim() || (answers.mobile || '').trim();
    const resolvedEmail = email.trim() || (answers.email || '').trim();

    if (resolvedName.length < 2) {
      setErrorMsg('Please enter candidate full name.');
      return;
    }
    if (resolvedMobile.length < 8) {
      setErrorMsg('Please enter a valid mobile number.');
      return;
    }

    if (activeItem.kind === 'scholarship' && (activeItem.data.subExamCategories?.length ?? 0) > 0 && !(answers.sub_exam_category || '').trim()) {
      setErrorMsg('Please select a Sub Exam Category.');
      return;
    }
    if ((activeItem.data.examCities?.length ?? 0) > 0 && !(answers.preferred_exam_city || '').trim()) {
      setErrorMsg('Please select your Preferred Exam State and City.');
      return;
    }

    for (const f of enabledFields) {
      if (f.id === 'full_name' || f.id === 'mobile' || f.id === 'email') continue;
      if (f.required && !(answers[f.id] || '').trim()) {
        setErrorMsg(`Please fill mandatory field: ${f.label}`);
        return;
      }
    }

    setSubmitting(true);
    try {
      const res = await fetch(
        `/api/public/sites/${encodeURIComponent(username)}/launch-portal/${encodeURIComponent(activeItem.id)}/apply`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'omit',
          body: JSON.stringify({
            otrRegistrationNumber: otrCandidate.registrationNumber,
            applicantName: resolvedName,
            mobile: resolvedMobile,
            email: resolvedEmail,
            selectedPost: activeItem.kind === 'job' ? selectedPost : '',
            answers,
          }),
        },
      );
      const data = await res.json();
      if (!res.ok) {
        if (data?.otrRequired) {
          handleOtrLogout();
        }
        throw new Error(data?.error || 'Could not submit application.');
      }
      setReceipt(data.application as SubmittedReceipt);
      if (typeof data.applicationsCount === 'number' && typeof data.formQuotaLimit === 'number') {
        const nextCount = data.applicationsCount;
        const nextLimit = data.formQuotaLimit;
        const nextReached = nextCount >= nextLimit;
        setItems((prev) =>
          prev.map((it) =>
            it.id === activeItem.id
              ? { ...it, applicationsCount: nextCount, formQuotaLimit: nextLimit, quotaReached: nextReached }
              : it,
          ),
        );
        setActiveItem((prev) =>
          prev ? { ...prev, applicationsCount: nextCount, formQuotaLimit: nextLimit, quotaReached: nextReached } : prev,
        );
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Submission failed.');
    } finally {
      setSubmitting(false);
    }
  };

  if (items.length === 0) return null;

  return (
    <>
      {/* Live Active Forms Strip pinned at top of website */}
      <div className="sticky top-0 z-40 border-b border-emerald-200 bg-gradient-to-r from-[#0b2545] via-[#133b72] to-[#0f766e] px-3 py-2 text-white shadow-sm">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-bold">
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-400/20 px-2 py-0.5 text-[10px] font-black uppercase tracking-wider text-emerald-200 ring-1 ring-emerald-300/40">
              <Sparkles className="h-3 w-3" />
              Live Forms ({items.length})
            </span>
            <span className="truncate">
              {items.length === 1
                ? `${resolveLaunchTitle(items[0].data)} — Online Registration Open (OTR Required)`
                : 'Active Scholarship Examinations & Recruitment Applications Open (OTR Required)'}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {items.slice(0, 2).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => openForm(item)}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-white px-3 py-1 text-[11px] font-black text-[#0b2545] shadow-xs transition hover:bg-emerald-50"
              >
                {item.kind === 'scholarship' ? (
                  <GraduationCap className="h-3.5 w-3.5 text-blue-600" />
                ) : (
                  <Briefcase className="h-3.5 w-3.5 text-indigo-600" />
                )}
                Apply: {resolveLaunchTitle(item.data).slice(0, 28)}
              </button>
            ))}
            {items.length > 2 && (
              <button
                type="button"
                onClick={() => setListOpen(true)}
                className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-white/40 bg-white/10 px-3 py-1 text-[11px] font-extrabold text-white hover:bg-white/20"
              >
                View All ({items.length})
              </button>
            )}
          </div>
        </div>
      </div>

      {/* All Active Forms Directory Modal */}
      {listOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
          onClick={() => setListOpen(false)}
        >
          <div
            className="max-h-[85vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white p-5 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <div>
                <h2 className="text-base font-black text-[#0b2545]">{orgDisplayName}</h2>
                <p className="text-xs text-slate-500">Active Scholarship &amp; Recruitment Application Forms</p>
              </div>
              <button
                type="button"
                onClick={() => setListOpen(false)}
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="mt-4 space-y-3">
              {items.map((item) => (
                <div
                  key={item.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="rounded-full bg-blue-100 px-2 py-0.5 text-[10px] font-black text-blue-800">
                        {item.kind === 'scholarship' ? 'Scholarship Exam' : resolveDepartmentLabel(item.data)}
                      </span>
                      <span className="font-mono text-[10px] font-bold text-slate-500">
                        {item.referenceCode}
                      </span>
                    </div>
                    <p className="mt-1 text-sm font-black text-slate-900">
                      {resolveLaunchTitle(item.data)}
                    </p>
                    <p className="mt-0.5 text-[11px] text-slate-600">
                      Last Date: {item.data.registrationEndDate || 'Open'} · Fee:{' '}
                      {item.data.feeType === 'free' || item.data.applicationFeeInr <= 0
                        ? 'FREE'
                        : `₹${item.data.applicationFeeInr}`}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => openForm(item)}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-black text-white hover:bg-emerald-700"
                  >
                    Apply Now
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Full Dynamic Public Application Form Modal (OTR-Gated) */}
      {activeItem && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-3 sm:p-5 backdrop-blur-xs"
          onClick={closeForm}
        >
          <div
            className="max-h-[92vh] w-full max-w-3xl overflow-y-auto rounded-2xl bg-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header — 100% Organisation Branded */}
            <div className="flex items-start justify-between gap-3 bg-gradient-to-r from-[#0b2545] to-[#1d4ed8] px-5 py-4 text-white">
              <div>
                <p className="text-[11px] font-extrabold uppercase tracking-wider text-sky-200">
                  {orgDisplayName} · {activeItem.referenceCode}
                </p>
                <h2 className="mt-0.5 text-lg font-black">{resolveLaunchTitle(activeItem.data)}</h2>
                <div className="mt-2 flex flex-wrap items-center gap-2 text-[11px] font-semibold text-blue-100">
                  <span className="inline-flex items-center gap-1 rounded-full bg-white/15 px-2.5 py-0.5">
                    <CalendarDays className="h-3 w-3" />
                    Last Date: {activeItem.data.registrationEndDate || 'Open'}
                  </span>
                  <span className="inline-flex items-center gap-1 rounded-full bg-white/15 px-2.5 py-0.5">
                    <IndianRupee className="h-3 w-3" />
                    Fee:{' '}
                    {activeItem.data.feeType === 'free' || activeItem.data.applicationFeeInr <= 0
                      ? 'FREE (₹0)'
                      : `₹${activeItem.data.applicationFeeInr}`}
                  </span>
                  {typeof activeItem.formQuotaLimit === 'number' && (
                    <span className={`rounded-full px-2.5 py-0.5 ${activeItem.quotaReached ? 'bg-rose-500/90 text-white font-black' : 'bg-white/15 text-blue-100'}`}>
                      {activeItem.quotaReached
                        ? `Form Locked (${activeItem.applicationsCount ?? activeItem.formQuotaLimit}/${activeItem.formQuotaLimit} Full)`
                        : `Slots: ${activeItem.applicationsCount ?? 0} / ${activeItem.formQuotaLimit}`}
                    </span>
                  )}

                </div>
              </div>
              <button
                type="button"
                onClick={closeForm}
                className="rounded-lg bg-white/10 p-1.5 text-white hover:bg-white/20"
                aria-label="Close"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {receipt ? (
              <div className="p-6 text-center">
                <CheckCircle2 className="mx-auto h-12 w-12 text-emerald-600" />
                <h3 className="mt-3 text-lg font-black text-[#0b2545]">Application Submitted Successfully!</h3>
                <p className="mt-1 text-xs text-slate-600">
                  Your application for <strong>{receipt.title}</strong> at <strong>{receipt.organisationName}</strong> has been linked with your OTR profile for Admit Card &amp; Result generation.
                </p>
                <div className="mx-auto mt-4 max-w-md rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-left text-xs text-emerald-950">
                  <p><strong>OTR Registration Number:</strong> <span className="font-mono font-black text-[#0b2545]">{receipt.otrRegistrationNumber}</span></p>
                  <p className="mt-1"><strong>Application ID:</strong> <span className="font-mono font-black">{receipt.applicationCode}</span></p>
                  <p className="mt-1"><strong>Applicant Name:</strong> {receipt.applicantName}</p>
                  <p className="mt-1"><strong>Mobile:</strong> {receipt.mobile}</p>
                  <p className="mt-1"><strong>Submitted At:</strong> {new Date(receipt.submittedAt).toLocaleString('en-IN')}</p>
                </div>
                <div className="mt-5 flex justify-center gap-3">
                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-extrabold text-slate-800 hover:bg-slate-50"
                  >
                    Print Confirmation
                  </button>
                  <button
                    type="button"
                    onClick={closeForm}
                    className="rounded-xl bg-[#0b2545] px-5 py-2 text-xs font-black text-white hover:bg-[#163a6b]"
                  >
                    Done
                  </button>
                </div>
              </div>
            ) : activeItem.quotaReached ? (
              <div className="p-8 text-center">
                <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-rose-100 text-rose-700">
                  <X className="h-6 w-6" />
                </div>
                <h3 className="mt-3 text-base font-black text-rose-900">Registration Limit Reached — Form Locked</h3>
                <p className="mx-auto mt-1.5 max-w-md text-xs text-slate-600">
                  Maximum allowed applications ({activeItem.applicationsCount ?? activeItem.formQuotaLimit}/{activeItem.formQuotaLimit}) for <strong>{resolveLaunchTitle(activeItem.data)}</strong> have been filled. New submissions are locked until the organisation gets permission to extend the form limit.
                </p>
                <button
                  type="button"
                  onClick={closeForm}
                  className="mt-5 rounded-xl bg-[#0b2545] px-5 py-2 text-xs font-black text-white hover:bg-[#163a6b]"
                >
                  Close
                </button>
              </div>
            ) : !otrCandidate ? (
              /* STEP 1: MANDATORY OTR GATE BEFORE FORM UNLOCKS */
              <div className="space-y-4 p-5 text-xs">
                <div className="rounded-xl border border-blue-200 bg-blue-50/80 p-4">
                  <div className="flex items-start gap-2.5">
                    <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-blue-700" />
                    <div>
                      <p className="text-sm font-black text-[#0b2545]">
                        Step 1: One-Time Registration (OTR) Required
                      </p>
                      <p className="mt-1 text-[11px] leading-relaxed text-slate-700">
                        Complete your One-Time Registration (OTR) or login with your existing OTR Registration Number to unlock the online application form. Your OTR ID is used automatically for <strong>Admit Card</strong> and <strong>Result</strong> generation.
                      </p>
                    </div>
                  </div>
                </div>

                {/* OTR Mode Tabs */}
                <div className="grid grid-cols-2 gap-2 rounded-xl bg-slate-100 p-1">
                  <button
                    type="button"
                    onClick={() => {
                      setOtrTab('login');
                      setOtrError(null);
                      setOtrNotice(null);
                    }}
                    className={`inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-black transition ${
                      otrTab === 'login'
                        ? 'bg-[#0b2545] text-white shadow-xs'
                        : 'text-slate-700 hover:bg-white/70'
                    }`}
                  >
                    <LogIn className="h-3.5 w-3.5" />
                    Existing OTR Login
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setOtrTab('register');
                      setOtrError(null);
                      setOtrNotice(null);
                    }}
                    className={`inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-black transition ${
                      otrTab === 'register'
                        ? 'bg-[#0b2545] text-white shadow-xs'
                        : 'text-slate-700 hover:bg-white/70'
                    }`}
                  >
                    <UserPlus className="h-3.5 w-3.5" />
                    New OTR Registration
                  </button>
                </div>

                {otrNotice && (
                  <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-bold text-emerald-800">
                    {otrNotice}
                  </div>
                )}

                {otrError && (
                  <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-bold text-rose-700">
                    {otrError}
                  </div>
                )}

                {otrTab === 'login' ? (
                  <form onSubmit={handleOtrLogin} className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/60 p-4">
                    <div>
                      <label className="mb-1 block font-extrabold text-slate-800">
                        OTR Registration Number or Email <span className="text-rose-600">*</span>
                      </label>
                      <input
                        type="text"
                        required
                        value={loginIdentifier}
                        onChange={(e) => setLoginIdentifier(e.target.value)}
                        placeholder="e.g. OTR-2026-XXXXXX or candidate@email.com"
                        className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-900"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block font-extrabold text-slate-800">
                        OTR Password <span className="text-rose-600">*</span>
                      </label>
                      <input
                        type="password"
                        required
                        value={loginPassword}
                        onChange={(e) => setLoginPassword(e.target.value)}
                        placeholder="Enter your OTR password"
                        className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-900"
                      />
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => {
                          setOtrTab('register');
                          setOtrError(null);
                        }}
                        className="cursor-pointer text-[11px] font-bold text-blue-700 hover:underline"
                      >
                        Don&apos;t have an OTR ID yet? Register New OTR →
                      </button>
                      <button
                        type="submit"
                        disabled={otrBusy}
                        className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-emerald-600 px-5 py-2.5 text-xs font-black text-white shadow-xs hover:bg-emerald-700 disabled:opacity-60"
                      >
                        <KeyRound className="h-3.5 w-3.5" />
                        {otrBusy ? 'Verifying OTR…' : 'Verify OTR & Open Form'}
                      </button>
                    </div>
                  </form>
                ) : otpStep ? (
                  <form onSubmit={handleVerifyOtrOtp} className="space-y-3 rounded-xl border border-emerald-200 bg-emerald-50/50 p-4">
                    <div className="flex items-start gap-2">
                      <MailCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" />
                      <div>
                        <p className="font-black text-slate-900">Enter 6-Digit Email OTP</p>
                        <p className="text-[11px] text-slate-600">
                          Verification code sent to <strong>{otpStep.email}</strong>. Enter it below to generate your OTR Registration Number and open the form.
                        </p>
                      </div>
                    </div>
                    <div>
                      <label className="mb-1 block font-extrabold text-slate-800">
                        6-Digit OTP <span className="text-rose-600">*</span>
                      </label>
                      <input
                        type="text"
                        inputMode="numeric"
                        maxLength={6}
                        required
                        value={otpCode}
                        onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                        placeholder="Enter 6-digit OTP"
                        className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-center font-mono text-base font-black tracking-widest text-slate-900"
                      />
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => {
                          setOtpStep(null);
                          setOtpCode('');
                          setOtrError(null);
                        }}
                        className="cursor-pointer text-[11px] font-bold text-slate-600 hover:underline"
                      >
                        ← Edit OTR Details
                      </button>
                      <button
                        type="submit"
                        disabled={otrBusy}
                        className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-emerald-600 px-5 py-2.5 text-xs font-black text-white shadow-xs hover:bg-emerald-700 disabled:opacity-60"
                      >
                        <ShieldCheck className="h-3.5 w-3.5" />
                        {otrBusy ? 'Verifying OTP…' : 'Complete OTR & Open Form'}
                      </button>
                    </div>
                  </form>
                ) : (
                  <form onSubmit={handleStartNewOtr} className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/60 p-4">
                    <div className="grid gap-3 sm:grid-cols-2">
                      <div>
                        <label className="mb-1 block font-extrabold text-slate-800">
                          Candidate Full Name <span className="text-rose-600">*</span>
                        </label>
                        <input
                          type="text"
                          required
                          value={regFullName}
                          onChange={(e) => setRegFullName(e.target.value)}
                          placeholder="As per Aadhaar / Marksheet"
                          className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-900"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block font-extrabold text-slate-800">
                          Date of Birth <span className="text-rose-600">*</span>
                        </label>
                        <input
                          type="date"
                          required
                          value={regDob}
                          onChange={(e) => setRegDob(e.target.value)}
                          className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-900"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block font-extrabold text-slate-800">
                          Gender <span className="text-rose-600">*</span>
                        </label>
                        <select
                          value={regGender}
                          onChange={(e) => setRegGender(e.target.value as 'Male' | 'Female' | 'Other')}
                          className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-900"
                        >
                          <option value="Male">Male</option>
                          <option value="Female">Female</option>
                          <option value="Other">Other</option>
                        </select>
                      </div>
                      <div>
                        <label className="mb-1 block font-extrabold text-slate-800">
                          Mobile Number <span className="text-rose-600">*</span>
                        </label>
                        <input
                          type="tel"
                          required
                          value={regMobile}
                          onChange={(e) => setRegMobile(e.target.value)}
                          placeholder="10-digit mobile number"
                          className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-900"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block font-extrabold text-slate-800">
                          Email Address (for OTP) <span className="text-rose-600">*</span>
                        </label>
                        <input
                          type="email"
                          required
                          value={regEmail}
                          onChange={(e) => setRegEmail(e.target.value)}
                          placeholder="candidate@example.com"
                          className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-900"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block font-extrabold text-slate-800">
                          Create OTR Password <span className="text-rose-600">*</span>
                        </label>
                        <input
                          type="password"
                          required
                          minLength={8}
                          value={regPassword}
                          onChange={(e) => setRegPassword(e.target.value)}
                          placeholder="Minimum 8 characters"
                          className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-900"
                        />
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => {
                          setOtrTab('login');
                          setOtrError(null);
                        }}
                        className="cursor-pointer text-[11px] font-bold text-blue-700 hover:underline"
                      >
                        Already have an OTR Registration Number? Login →
                      </button>
                      <button
                        type="submit"
                        disabled={otrBusy}
                        className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-[#0b2545] px-5 py-2.5 text-xs font-black text-white shadow-xs hover:bg-[#163a6b] disabled:opacity-60"
                      >
                        <MailCheck className="h-3.5 w-3.5" />
                        {otrBusy ? 'Sending OTP…' : 'Send Email OTP for OTR'}
                      </button>
                    </div>
                  </form>
                )}
              </div>
            ) : (
              /* STEP 2: UNLOCKED DYNAMIC APPLICATION FORM (LINKED TO OTR) */
              <form onSubmit={handleSubmit} className="space-y-4 p-5 text-xs">
                {/* Verified OTR Profile Banner */}
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5">
                  <div className="flex items-center gap-2">
                    <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-700" />
                    <div>
                      <p className="text-[11px] font-black text-emerald-950">
                        OTR Verified:{' '}
                        <span className="font-mono text-[#0b2545]">{otrCandidate.registrationNumber}</span>
                        {' · '}
                        {otrCandidate.fullName}
                      </p>
                      <p className="text-[10px] text-emerald-800">
                        Linked automatically for Admit Card &amp; Result generation
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={handleOtrLogout}
                    className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-emerald-300 bg-white px-2.5 py-1 text-[10px] font-extrabold text-emerald-900 hover:bg-emerald-100"
                  >
                    <LogOut className="h-3 w-3" />
                    Switch OTR
                  </button>
                </div>

                {otrNotice && (
                  <div className="rounded-xl border border-blue-200 bg-blue-50 px-3.5 py-2 text-[11px] font-bold text-blue-900">
                    {otrNotice}
                  </div>
                )}

                {/* Brief Notification Overview */}
                {(activeItem.data.shortDescription || activeItem.data.eligibilityCriteria) && (
                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-slate-700">
                    {activeItem.data.shortDescription && (
                      <p className="leading-relaxed">{activeItem.data.shortDescription}</p>
                    )}
                    {activeItem.data.eligibilityCriteria && (
                      <p className="mt-2">
                        <strong className="text-slate-900">Eligibility:</strong> {activeItem.data.eligibilityCriteria}
                        {' '}· <strong>Age:</strong> {activeItem.data.minAge}–{activeItem.data.maxAge} yrs
                      </p>
                    )}
                  </div>
                )}

                {/* Exam / Selection Pattern Preview if configured */}
                {activeItem.data.testColumns.length > 0 && (
                  <div className="rounded-xl border border-indigo-200 bg-indigo-50/50 p-3.5">
                    <p className="flex items-center gap-1.5 text-[11px] font-black uppercase tracking-wide text-indigo-900">
                      <ClipboardList className="h-3.5 w-3.5" />
                      {activeItem.kind === 'scholarship' ? 'Examination Pattern' : 'Selection & Test Structure'}
                    </p>
                    <div className="mt-2 grid gap-2 sm:grid-cols-2">
                      {activeItem.data.testColumns.map((col, i) => (
                        <div key={col.id} className="rounded-lg border border-indigo-100 bg-white px-3 py-2 text-[11px]">
                          <p className="font-extrabold text-slate-900">{i + 1}. {col.sectionName}</p>
                          <p className="text-slate-600">
                            {col.mode} · {col.questionsCount} Qs · {col.maxMarks} Marks · {col.durationMinutes} min
                          </p>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Sub Exam Category Selection for Scholarship Launches */}
                {activeItem.kind === 'scholarship' && (activeItem.data.subExamCategories?.length ?? 0) > 0 && (
                  <div className="rounded-xl border border-violet-200 bg-violet-50/40 p-3.5">
                    <label className="mb-2 block font-black text-[#0b2545]">
                      Select Sub Exam Category <span className="text-rose-600">*</span>
                    </label>
                    <div className="grid gap-2 sm:grid-cols-2">
                      {activeItem.data.subExamCategories!.map((cat) => {
                        const isPicked = answers.sub_exam_category === cat.name;
                        return (
                          <button
                            key={cat.id}
                            type="button"
                            onClick={() =>
                              setAnswers((prev) => ({
                                ...prev,
                                sub_exam_category: cat.name,
                                sub_exam_category_age: `${cat.minAge}-${cat.maxAge} Years`,
                                sub_exam_category_qualification: cat.qualification || '',
                              }))
                            }
                            className={`cursor-pointer rounded-xl border p-2.5 text-left transition ${
                              isPicked
                                ? 'border-violet-600 bg-violet-100/80 ring-2 ring-violet-500/25'
                                : 'border-slate-200 bg-white hover:border-violet-300'
                            }`}
                          >
                            <p className="text-xs font-black text-slate-900">{cat.name}</p>
                            <p className="mt-0.5 text-[11px] font-semibold text-slate-600">
                              Age: {cat.minAge}–{cat.maxAge} yrs{cat.qualification ? ` · ${cat.qualification}` : ''}
                            </p>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Preferred Exam City Selection (State -> City) */}
                {(activeItem.data.examCities?.length ?? 0) > 0 && (() => {
                  const cities = activeItem.data.examCities!;
                  const uniqueStates = Array.from(new Set(cities.map((c) => c.state.trim()).filter(Boolean)));
                  const activeState = selectedExamState || (uniqueStates.length === 1 ? uniqueStates[0] : '');
                  const citiesForState = activeState
                    ? cities.filter((c) => c.state.trim() === activeState)
                    : [];
                  return (
                    <div className="rounded-xl border border-sky-200 bg-sky-50/40 p-3.5">
                      <p className="mb-2 flex items-center gap-1.5 font-black text-[#0b2545]">
                        <MapPin className="h-3.5 w-3.5 text-sky-700" />
                        Select Preferred Exam City (State &amp; City) <span className="text-rose-600">*</span>
                      </p>
                      <div className="grid gap-3 sm:grid-cols-2">
                        <div>
                          <label className="mb-1 block text-[11px] font-extrabold text-slate-700">
                            1. Select State <span className="text-rose-600">*</span>
                          </label>
                          <select
                            required
                            value={activeState}
                            onChange={(e) => {
                              const nextState = e.target.value;
                              setSelectedExamState(nextState);
                              setAnswers((prev) => ({
                                ...prev,
                                preferred_exam_state: nextState,
                                preferred_exam_city: '',
                              }));
                            }}
                            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-900"
                          >
                            <option value="">-- Choose State --</option>
                            {uniqueStates.map((st) => (
                              <option key={st} value={st}>
                                {st}
                              </option>
                            ))}
                          </select>
                        </div>
                        <div>
                          <label className="mb-1 block text-[11px] font-extrabold text-slate-700">
                            2. Select Exam City <span className="text-rose-600">*</span>
                          </label>
                          <select
                            required
                            disabled={!activeState}
                            value={answers.preferred_exam_city || ''}
                            onChange={(e) =>
                              setAnswers((prev) => ({
                                ...prev,
                                preferred_exam_state: activeState,
                                preferred_exam_city: e.target.value,
                              }))
                            }
                            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-900 disabled:bg-slate-100"
                          >
                            <option value="">{activeState ? '-- Choose City --' : 'Select State First'}</option>
                            {citiesForState.map((c) => (
                              <option key={c.id} value={`${c.city}, ${c.state}`}>
                                {c.city}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>
                    </div>
                  );
                })()}

                {/* Post Selection for Job Launches */}
                {activeItem.kind === 'job' && activeItem.data.posts.length > 0 && (
                  <div>
                    <label className="mb-1 block font-extrabold text-slate-800">
                      Applying for Post <span className="text-rose-600">*</span>
                    </label>
                    <select
                      required
                      value={selectedPost}
                      onChange={(e) => setSelectedPost(e.target.value)}
                      className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-900"
                    >
                      {activeItem.data.posts.map((p) => (
                        <option key={p.id} value={p.postName}>
                          {p.postName} ({p.vacancies} Vacancies · {p.salaryOrStipend || 'As per norms'})
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                {/* Core Candidate Contact Fields (Pre-filled from OTR) */}
                <div className="grid gap-3 sm:grid-cols-3">
                  <div>
                    <label className="mb-1 block font-extrabold text-slate-800">
                      Candidate Full Name <span className="text-rose-600">*</span>
                    </label>
                    <input
                      type="text"
                      required
                      value={applicantName}
                      onChange={(e) => setApplicantName(e.target.value)}
                      placeholder="Enter full name"
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-900"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block font-extrabold text-slate-800">
                      Mobile Number (WhatsApp) <span className="text-rose-600">*</span>
                    </label>
                    <input
                      type="tel"
                      required
                      value={mobile}
                      onChange={(e) => setMobile(e.target.value)}
                      placeholder="10-digit mobile number"
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-900"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block font-extrabold text-slate-800">Email Address</label>
                    <input
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="name@example.com"
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-900"
                    />
                  </div>
                </div>

                {/* Dynamic Admin-Configured Fields */}
                <div className="grid gap-3 sm:grid-cols-2">
                  {enabledFields
                    .filter((f) => !['full_name', 'mobile', 'email'].includes(f.id))
                    .map((field) => {
                      const val = answers[field.id] || '';
                      const setVal = (next: string) => setAnswers((prev) => ({ ...prev, [field.id]: next }));
                      const opts = (field.options || '')
                        .split(',')
                        .map((o) => o.trim())
                        .filter(Boolean);
                      return (
                        <div key={field.id} className={field.type === 'textarea' ? 'sm:col-span-2' : ''}>
                          <label className="mb-1 block font-extrabold text-slate-800">
                            {field.label}{' '}
                            {field.required && <span className="text-rose-600">*</span>}
                          </label>
                          {field.type === 'textarea' ? (
                            <textarea
                              rows={2}
                              required={field.required}
                              value={val}
                              onChange={(e) => setVal(e.target.value)}
                              placeholder={field.placeholder || `Enter ${field.label}`}
                              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-medium text-slate-900"
                            />
                          ) : field.type === 'select' && opts.length > 0 ? (
                            <select
                              required={field.required}
                              value={val}
                              onChange={(e) => setVal(e.target.value)}
                              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-900"
                            >
                              <option value="">Select {field.label}</option>
                              {opts.map((opt) => (
                                <option key={opt} value={opt}>
                                  {opt}
                                </option>
                              ))}
                            </select>
                          ) : field.type === 'file' ? (
                            <div className="space-y-1.5 rounded-xl border border-dashed border-slate-300 bg-slate-50/70 p-2.5">
                              <label className="flex cursor-pointer items-center justify-between gap-2 text-[11px] font-bold text-blue-700 hover:text-blue-900">
                                <span className="inline-flex items-center gap-1.5">
                                  <Upload className="h-3.5 w-3.5" />
                                  {val ? 'Change Uploaded Document' : `Upload ${field.label} (JPG / PNG / PDF)`}
                                </span>
                                <span className="rounded-md bg-blue-600 px-2 py-0.5 text-[10px] font-black text-white">
                                  Choose File
                                </span>
                                <input
                                  type="file"
                                  accept="image/*,.pdf"
                                  className="hidden"
                                  onChange={(e) => {
                                    const file = e.target.files?.[0];
                                    if (!file) return;
                                    setErrorMsg(null);
                                    void readUploadFileAsDataUrl(file)
                                      .then((dataUrl) => {
                                        setVal(dataUrl);
                                        setAnswers((prev) => ({
                                          ...prev,
                                          [`${field.id}__name`]: file.name,
                                        }));
                                      })
                                      .catch((err) => {
                                        setErrorMsg(err instanceof Error ? err.message : 'File upload failed.');
                                      });
                                  }}
                                />
                              </label>
                              {val ? (
                                <div className="flex items-center justify-between gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-[11px] text-emerald-900">
                                  <span className="truncate font-bold">
                                    ✓ {answers[`${field.id}__name`] || 'Document Uploaded'}
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setVal('');
                                      setAnswers((prev) => {
                                        const copy = { ...prev };
                                        delete copy[`${field.id}__name`];
                                        return copy;
                                      });
                                    }}
                                    className="cursor-pointer text-[10px] font-black text-rose-600 hover:underline"
                                  >
                                    Remove
                                  </button>
                                </div>
                              ) : (
                                <p className="text-[10px] text-slate-500">
                                  {field.required ? 'Mandatory upload' : 'Optional upload'} · Max 1.2 MB (JPG, PNG, PDF)
                                </p>
                              )}
                            </div>
                          ) : (
                            <input
                              type={field.type === 'phone' ? 'tel' : field.type}
                              required={field.required}
                              value={val}
                              onChange={(e) => setVal(e.target.value)}
                              placeholder={field.placeholder || `Enter ${field.label}`}
                              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-medium text-slate-900"
                            />
                          )}
                        </div>
                      );
                    })}
                </div>

                {errorMsg && (
                  <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-bold text-rose-700">
                    {errorMsg}
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-4">
                  <p className="text-[11px] text-slate-500">
                    Helpline: {activeItem.data.helplinePhone || activeItem.data.helplineEmail || orgDisplayName}
                  </p>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-emerald-600 px-5 py-2.5 text-xs font-black text-white shadow-sm hover:bg-emerald-700 disabled:opacity-60"
                  >
                    <Send className="h-4 w-4" />
                    {submitting ? 'Submitting Application…' : 'Submit Online Application'}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </>
  );
};
