// Dedicated Volunteer Portal — completely separate from Student Login & Dashboard.
// Reuses existing `users` (role = 'volunteer') & `auth_sessions` via `/api/ngo/volunteer/*`.
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Award,
  Bell,
  BookOpen,
  Briefcase,
  CalendarDays,
  Check,
  CheckCircle2,
  ClipboardList,
  Clock,
  Copy,
  ExternalLink,
  Eye,
  EyeOff,
  Globe,
  GraduationCap,
  Heart,
  HeartHandshake,
  Home,
  Laptop,
  Lock,
  LogOut,
  Mail,
  MapPin,
  Phone,
  QrCode,
  RefreshCw,
  Send,
  ShieldCheck,
  Sprout,
  Stethoscope,
  Upload,
  UserRound,
  Users,
  Utensils,
  Wallet,
  Wrench,
} from 'lucide-react';
import { apiRequest } from '../../api';
import { generateQrSvgMarkup } from '../../utils/qrCode';
import { buildUpiUri, isValidUtr } from '../../utils/subscription';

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

interface PendingVolunteerPayment {
  volunteerCode: string;
  username: string;
  fullName: string;
  email: string;
  mobile: string;
  emailDelivery?: string;
}

interface SubmittedPaymentReceipt {
  referenceNumber: string;
  utrNumber: string;
  amountInr: number;
  status: string;
}

type VolunteerTab = 'profile' | 'assignments' | 'certificates' | 'notifications';

const VOLUNTEER_FORM_FEE_INR = 500;
const VOLUNTEER_FORM_FEE_PAISE = VOLUNTEER_FORM_FEE_INR * 100;

const INDIAN_STATES = [
  'Andhra Pradesh', 'Arunachal Pradesh', 'Assam', 'Bihar', 'Chhattisgarh', 'Delhi', 'Goa', 'Gujarat',
  'Haryana', 'Himachal Pradesh', 'Jammu & Kashmir', 'Jharkhand', 'Karnataka', 'Kerala', 'Madhya Pradesh',
  'Maharashtra', 'Manipur', 'Meghalaya', 'Mizoram', 'Nagaland', 'Odisha', 'Punjab', 'Rajasthan', 'Sikkim',
  'Tamil Nadu', 'Telangana', 'Tripura', 'Uttar Pradesh', 'Uttarakhand', 'West Bengal',
];

const VOLUNTEER_WORK_AREAS: Array<{
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  iconCls: string;
}> = [
  { label: 'Education & Learning', icon: BookOpen, iconCls: 'text-amber-600' },
  { label: 'Health Awareness', icon: Stethoscope, iconCls: 'text-rose-600' },
  { label: 'Women Empowerment', icon: Heart, iconCls: 'text-purple-700' },
  { label: 'Child Welfare', icon: Users, iconCls: 'text-sky-600' },
  { label: 'Food Support', icon: Utensils, iconCls: 'text-orange-500' },
  { label: 'Environment & Cleanliness', icon: Sprout, iconCls: 'text-emerald-600' },
  { label: 'Rural Development', icon: Home, iconCls: 'text-red-600' },
  { label: 'Community Outreach', icon: HeartHandshake, iconCls: 'text-purple-700' },
  { label: 'Scout Program (Youth Service)', icon: Award, iconCls: 'text-amber-600' },
  { label: 'Skill Development', icon: Wrench, iconCls: 'text-blue-600' },
  { label: 'Emergency & Disaster Relief', icon: ShieldCheck, iconCls: 'text-rose-600' },
  { label: 'Digital Volunteering (Online)', icon: Laptop, iconCls: 'text-indigo-700' },
];

export const NgoVolunteerPortal: React.FC<{ onBack: () => void }> = ({ onBack }) => {
  const initialSite = (() => {
    const raw = new URLSearchParams(window.location.search).get('site')?.trim().toLowerCase() ?? '';
    return /^[a-z0-9][a-z0-9-]{1,28}[a-z0-9]$/.test(raw) ? raw : 'growindia';
  })();
  const initialMode = new URLSearchParams(window.location.search).get('mode') === 'login' ? 'login' : 'register';

  const [authMode, setAuthMode] = useState<'login' | 'register'>(initialMode);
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

  // Step 2: Separate ELTNOY UPI QR Payment state
  const [upiId, setUpiId] = useState('8816876007@jio');
  const [upiPayeeName, setUpiPayeeName] = useState('ELTNOY');
  const [pendingPayment, setPendingPayment] = useState<PendingVolunteerPayment | null>(null);
  const [utrInput, setUtrInput] = useState('');
  const [paymentBusy, setPaymentBusy] = useState(false);
  const [paymentReceipt, setPaymentReceipt] = useState<SubmittedPaymentReceipt | null>(null);
  const [copiedUpi, setCopiedUpi] = useState(false);

  // Login form
  const [loginIdentifier, setLoginIdentifier] = useState('');
  const [loginPassword, setLoginPassword] = useState('');

  // Register form (matching Grow India Volunteer Registration Form)
  const [reg, setReg] = useState({
    instituteUsername: initialSite,
    username: '',
    email: '',
    emailOtp: '',
    password: '',
    confirmPassword: '',
    fullName: '',
    dateOfBirth: '',
    age: '',
    mobile: '',
    gender: 'Male' as 'Male' | 'Female' | 'Other',
    state: '',
    district: '',
    blockTehsil: '',
    pinCode: '',
    qualification: '',
    occupation: '',
    languagesKnown: 'Hindi, English',
    workAreas: [] as string[],
    aadhaarFile: '',
    photoFile: '',
    qualificationFile: '',
    experienceFile: '',
    declared: false,
    availability: 'Weekends',
  });
  const [otpBusy, setOtpBusy] = useState(false);
  const [otpSent, setOtpSent] = useState(false);
  const [otpVerified, setOtpVerified] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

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

  // Load live ELTNOY UPI payment settings for this NGO site
  useEffect(() => {
    let active = true;
    fetch(`/api/ngo/${encodeURIComponent(initialSite)}/statistics`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { paymentGateway?: { upiId?: string; upiPayeeName?: string } } | null) => {
        if (!active || !data?.paymentGateway) return;
        if (data.paymentGateway.upiId) setUpiId(data.paymentGateway.upiId);
        if (data.paymentGateway.upiPayeeName) setUpiPayeeName(data.paymentGateway.upiPayeeName);
      })
      .catch(() => { /* fallback defaults already set */ });
    return () => { active = false; };
  }, [initialSite]);

  const paymentUpiUri = useMemo(() => {
    if (!pendingPayment) return '';
    return buildUpiUri({
      upiId,
      payeeName: upiPayeeName,
      amountPaise: VOLUNTEER_FORM_FEE_PAISE,
      note: `Volunteer Fee ${pendingPayment.volunteerCode}`.slice(0, 35),
    });
  }, [pendingPayment, upiId, upiPayeeName]);

  const paymentQrSvg = useMemo(
    () => (paymentUpiUri ? generateQrSvgMarkup(paymentUpiUri) : ''),
    [paymentUpiUri],
  );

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

  const handleDobChange = (dob: string) => {
    let computedAge = '';
    if (dob) {
      const birth = new Date(dob);
      if (!Number.isNaN(birth.getTime())) {
        const today = new Date();
        let years = today.getFullYear() - birth.getFullYear();
        const m = today.getMonth() - birth.getMonth();
        if (m < 0 || (m === 0 && today.getDate() < birth.getDate())) years -= 1;
        if (years >= 0 && years <= 110) computedAge = String(years);
      }
    }
    setReg((r) => ({ ...r, dateOfBirth: dob, age: computedAge || r.age }));
  };

  const toggleWorkArea = (area: string) => {
    setReg((r) => ({
      ...r,
      workAreas: r.workAreas.includes(area)
        ? r.workAreas.filter((a) => a !== area)
        : [...r.workAreas, area],
    }));
  };

  const handleSendOtp = async () => {
    const email = reg.email.trim();
    if (!email || !email.includes('@')) {
      setError('Please enter a valid email address before requesting OTP.');
      return;
    }
    setOtpBusy(true);
    setError(null);
    setNotice(null);
    try {
      const res = await apiRequest<{ message?: string }>('/api/ngo/volunteer/send-otp', {
        method: 'POST',
        body: JSON.stringify({
          email,
          fullName: reg.fullName.trim() || 'Volunteer',
          instituteUsername: reg.instituteUsername.trim() || undefined,
        }),
      });
      setOtpSent(true);
      setOtpVerified(false);
      setNotice(res.message || `A 6-digit OTP has been sent to ${email}.`);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not send OTP. Please try again.');
    } finally {
      setOtpBusy(false);
    }
  };

  const handleVerifyOtp = async () => {
    const email = reg.email.trim();
    const otpCode = reg.emailOtp.trim();
    if (!email || !email.includes('@')) {
      setError('Please enter your email address first.');
      return;
    }
    if (!/^\d{6}$/.test(otpCode)) {
      setError('Please enter the 6-digit OTP sent to your email.');
      return;
    }
    setOtpBusy(true);
    setError(null);
    setNotice(null);
    try {
      const res = await apiRequest<{ verified: boolean; message?: string }>('/api/ngo/volunteer/verify-otp', {
        method: 'POST',
        body: JSON.stringify({ email, otpCode }),
      });
      if (res.verified) {
        setOtpVerified(true);
        setNotice(res.message || 'Email OTP verified successfully.');
      }
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'OTP verification failed.');
    } finally {
      setOtpBusy(false);
    }
  };

  const handleRegister = async (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);
    setNotice(null);
    if (!otpVerified) {
      setError('Please verify your Email OTP before submitting volunteer registration.');
      return;
    }
    if (reg.workAreas.length === 0) {
      setError('Please select at least one Volunteer Work Area.');
      return;
    }
    if (reg.password.length < 12) {
      setError('Password must be at least 12 characters long.');
      return;
    }
    if (reg.password !== reg.confirmPassword) {
      setError('Create Password and Confirm Password do not match.');
      return;
    }
    if (!reg.declared) {
      setError('Please accept the declaration, Terms & Conditions, and Privacy Policy.');
      return;
    }
    setBusy(true);
    try {
      const payload: Record<string, unknown> = {
        username: reg.username.trim(),
        email: reg.email.trim(),
        password: reg.password,
        fullName: reg.fullName.trim(),
        dateOfBirth: reg.dateOfBirth || undefined,
        mobile: reg.mobile.trim(),
        gender: reg.gender,
        city: reg.blockTehsil.trim() || reg.district.trim(),
        district: reg.district.trim(),
        state: reg.state.trim(),
        pinCode: reg.pinCode.trim(),
        qualification: reg.qualification.trim(),
        occupation: reg.occupation.trim(),
        skills: reg.languagesKnown.split(',').map((s) => s.trim()).filter(Boolean).slice(0, 20),
        interests: reg.workAreas.slice(0, 20),
        preferredLocation: [reg.blockTehsil.trim(), reg.district.trim(), reg.state.trim()].filter(Boolean).join(', '),
        availability: reg.availability.trim(),
      };
      if (reg.instituteUsername.trim()) {
        payload.instituteUsername = reg.instituteUsername.trim().toLowerCase();
      }
      const res = await apiRequest<{
        volunteer: { volunteerCode: string; username: string; fullName: string; email: string };
        emailDelivery?: string;
      }>('/api/ngo/volunteer/register', {
        method: 'POST',
        body: JSON.stringify(payload),
      });

      setPendingPayment({
        volunteerCode: res.volunteer.volunteerCode,
        username: res.volunteer.username,
        fullName: res.volunteer.fullName,
        email: res.volunteer.email,
        mobile: reg.mobile.trim(),
        emailDelivery: res.emailDelivery,
      });
      setPaymentReceipt(null);
      setUtrInput('');
      setNotice(
        `Registration saved (${res.volunteer.volunteerCode}) and confirmation details emailed to ${res.volunteer.email}. Complete the ₹${VOLUNTEER_FORM_FEE_INR} UPI payment below.`,
      );
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Volunteer registration failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleCopyUpi = () => {
    void navigator.clipboard?.writeText(upiId);
    setCopiedUpi(true);
    window.setTimeout(() => setCopiedUpi(false), 2000);
  };

  const handleSubmitPaymentUtr = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!pendingPayment) return;
    setError(null);
    const cleanedUtr = utrInput.trim();
    if (!isValidUtr(cleanedUtr)) {
      setError('Enter a valid 6–40 character UPI UTR / Transaction Reference Number.');
      return;
    }
    setPaymentBusy(true);
    try {
      const targetSite = reg.instituteUsername.trim() || initialSite;
      const res = await apiRequest<{
        donation: { referenceNumber: string; utrNumber: string; status: string };
      }>(`/api/ngo/${encodeURIComponent(targetSite)}/donate`, {
        method: 'POST',
        body: JSON.stringify({
          donorName: `${pendingPayment.fullName} (${pendingPayment.volunteerCode})`,
          mobile: pendingPayment.mobile,
          email: pendingPayment.email,
          amountInr: VOLUNTEER_FORM_FEE_INR,
          purpose: `Volunteer Registration Fee (${pendingPayment.volunteerCode})`,
          utrNumber: cleanedUtr,
        }),
      });
      setPaymentReceipt({
        referenceNumber: res.donation.referenceNumber,
        utrNumber: res.donation.utrNumber,
        amountInr: VOLUNTEER_FORM_FEE_INR,
        status: res.donation.status,
      });
      setNotice('Payment UTR submitted! Once verified, ₹500 will be credited to the institute wallet.');
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not submit payment UTR. Please check and retry.');
    } finally {
      setPaymentBusy(false);
    }
  };

  const handleEnterDashboard = async () => {
    setPendingPayment(null);
    setPaymentReceipt(null);
    await loadWorkspace();
  };

  const handleLogout = async () => {
    setBusy(true);
    try {
      await apiRequest('/api/ngo/volunteer/logout', { method: 'POST' });
    } catch { /* ignore */ }
    setProfile(null);
    setPendingPayment(null);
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
            {profile && !pendingPayment && (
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

        {pendingPayment ? (
          /* STEP 2: SEPARATE ELTNOY UPI QR PAYMENT SCREEN (₹500) */
          <div className="mx-auto max-w-3xl overflow-hidden rounded-3xl border-2 border-purple-200 bg-white shadow-xl">
            <div className="border-b border-purple-100 bg-gradient-to-r from-[#581C87] via-[#7E22CE] to-[#087A35] px-6 py-5 text-white">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-white/20 px-3 py-0.5 text-[11px] font-black uppercase tracking-wider">
                    <QrCode className="h-3.5 w-3.5" /> Step 2 of 2 · ELTNOY UPI Payment
                  </span>
                  <h2 className="mt-2 text-xl font-black sm:text-2xl">Complete Volunteer Registration Fee</h2>
                  <p className="mt-0.5 text-xs text-purple-100">
                    Volunteer ID: <strong className="font-mono text-white">{pendingPayment.volunteerCode}</strong> · Details emailed to{' '}
                    <strong>{pendingPayment.email}</strong>
                  </p>
                </div>
                <div className="flex items-center gap-2.5 rounded-2xl bg-white px-4 py-2.5 text-slate-900 shadow-md">
                  <img src="/assets/eltnoy-logo.png" alt="ELTNOY Payment" className="h-7 w-auto object-contain" />
                  <div className="border-l border-slate-200 pl-2.5 text-right">
                    <p className="text-[10px] font-bold uppercase text-slate-400">Payable Fee</p>
                    <p className="text-xl font-black leading-none text-[#087A35]">₹{VOLUNTEER_FORM_FEE_INR}</p>
                  </div>
                </div>
              </div>
            </div>

            {paymentReceipt ? (
              <div className="p-8 text-center">
                <div className="mx-auto grid h-16 w-16 place-items-center rounded-full bg-emerald-100 text-[#087A35]">
                  <CheckCircle2 className="h-9 w-9" />
                </div>
                <h3 className="mt-4 text-2xl font-black text-[#0B2545]">Payment UTR Submitted for Verification!</h3>
                <p className="mt-2 text-sm font-medium text-slate-600">
                  Receipt Ref: <strong className="font-mono text-[#581C87]">{paymentReceipt.referenceNumber}</strong> · UTR:{' '}
                  <strong className="font-mono text-[#087A35]">{paymentReceipt.utrNumber}</strong>
                </p>
                <div className="mx-auto mt-4 flex max-w-lg items-start gap-2.5 rounded-2xl border border-emerald-200 bg-emerald-50/70 p-4 text-left text-xs font-semibold text-emerald-950">
                  <Wallet className="mt-0.5 h-5 w-5 shrink-0 text-[#087A35]" />
                  <span>
                    Your ₹{paymentReceipt.amountInr} payment is queued for ELTNOY Super Admin verification. Once verified, it is automatically credited to the institute wallet and your volunteer profile is marked verified.
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => void handleEnterDashboard()}
                  className="mt-6 inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-[#581C87] to-[#7E22CE] px-7 py-3 text-sm font-black text-white shadow-md hover:brightness-105"
                >
                  Open Volunteer Dashboard
                </button>
              </div>
            ) : (
              <div className="grid gap-6 p-6 md:grid-cols-12">
                {/* Left: Scannable UPI QR + UPI Details */}
                <div className="flex flex-col items-center rounded-2xl border border-purple-200 bg-purple-50/40 p-5 text-center md:col-span-5">
                  <p className="text-xs font-black uppercase tracking-wider text-[#581C87]">Scan &amp; Pay via Any UPI App</p>
                  <p className="mt-0.5 text-[11px] font-semibold text-slate-500">GPay · PhonePe · Paytm · BHIM</p>

                  {paymentQrSvg && (
                    <div
                      className="mt-3 rounded-2xl border-2 border-purple-200 bg-white p-3 shadow-sm [&>svg]:h-48 [&>svg]:w-48"
                      dangerouslySetInnerHTML={{ __html: paymentQrSvg }}
                    />
                  )}

                  <div className="mt-3 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-left">
                    <p className="text-[10px] font-bold uppercase text-slate-400">ELTNOY Official UPI ID</p>
                    <div className="mt-0.5 flex items-center justify-between gap-2">
                      <span className="truncate font-mono text-xs font-black text-[#0B2545]">{upiId}</span>
                      <button
                        type="button"
                        onClick={handleCopyUpi}
                        className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-purple-100 px-2 py-1 text-[10px] font-extrabold text-[#581C87] hover:bg-purple-200"
                      >
                        {copiedUpi ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                        {copiedUpi ? 'Copied' : 'Copy'}
                      </button>
                    </div>
                    <p className="mt-1 text-[10px] font-semibold text-slate-500">Payee: <strong>{upiPayeeName}</strong> · Amount: <strong className="text-[#087A35]">₹{VOLUNTEER_FORM_FEE_INR}</strong></p>
                  </div>

                  {paymentUpiUri && (
                    <a
                      href={paymentUpiUri}
                      className="mt-3 inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-[#581C87] px-4 py-2 text-xs font-black text-white shadow-2xs hover:brightness-110"
                    >
                      <ExternalLink className="h-3.5 w-3.5" /> Open UPI App to Pay ₹{VOLUNTEER_FORM_FEE_INR}
                    </a>
                  )}
                </div>

                {/* Right: UTR Verification Form + Wallet Notice */}
                <form onSubmit={(e) => void handleSubmitPaymentUtr(e)} className="flex flex-col justify-between space-y-4 md:col-span-7">
                  <div className="space-y-4">
                    <div className="rounded-2xl border border-emerald-200 bg-emerald-50/50 p-4 text-xs font-semibold text-emerald-950">
                      <p className="font-black text-[#087A35]">How Verification &amp; Institute Wallet Credit Works</p>
                      <ol className="mt-1.5 list-decimal space-y-1 pl-4 text-[11px] leading-5">
                        <li>Scan the QR code or pay <strong>₹{VOLUNTEER_FORM_FEE_INR}</strong> to UPI ID <strong className="font-mono">{upiId}</strong>.</li>
                        <li>Enter your 12-digit <strong>UPI UTR / Transaction Reference Number</strong> below and submit.</li>
                        <li>Once verified by ELTNOY Admin, <strong>₹{VOLUNTEER_FORM_FEE_INR}</strong> is credited directly to the institute wallet.</li>
                      </ol>
                    </div>

                    <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-3.5 text-xs">
                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <p className="text-[10px] font-bold uppercase text-slate-400">Volunteer Name</p>
                          <p className="font-extrabold text-[#0B2545]">{pendingPayment.fullName}</p>
                        </div>
                        <div>
                          <p className="text-[10px] font-bold uppercase text-slate-400">Volunteer ID</p>
                          <p className="font-mono font-extrabold text-[#581C87]">{pendingPayment.volunteerCode}</p>
                        </div>
                      </div>
                    </div>

                    <label className="block text-xs font-extrabold text-[#0B2545]">
                      UPI UTR / Transaction Reference Number <span className="text-rose-600">*</span>
                      <input
                        required
                        value={utrInput}
                        onChange={(e) => setUtrInput(e.target.value.replace(/[^a-zA-Z0-9-]/g, '').toUpperCase().slice(0, 40))}
                        placeholder="e.g. 432198765432"
                        className="mt-1.5 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 font-mono text-sm font-bold tracking-wider focus:border-[#087A35] focus:outline-hidden"
                      />
                    </label>
                  </div>

                  <div className="space-y-2.5 pt-2">
                    <button
                      type="submit"
                      disabled={paymentBusy}
                      className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-gradient-to-r from-[#065F2A] via-[#087A35] to-[#16A34A] px-6 py-3 text-sm font-black text-white shadow-md hover:brightness-105 disabled:opacity-60"
                    >
                      <CheckCircle2 className="h-4 w-4" />
                      <span>{paymentBusy ? 'Submitting UTR…' : 'Submit Payment UTR'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleEnterDashboard()}
                      className="w-full rounded-full border border-slate-200 px-4 py-2 text-xs font-bold text-slate-600 hover:bg-slate-50"
                    >
                      Continue to Volunteer Dashboard (Pay Later)
                    </button>
                  </div>
                </form>
              </div>
            )}
          </div>
        ) : !profile ? (
          /* STEP 1: CLEAN GROW INDIA VOLUNTEER REGISTRATION FORM (NO PRICE ON FORM OR SUBMIT BUTTON) */
          <div className="mx-auto max-w-4xl overflow-hidden rounded-3xl border-2 border-purple-200 bg-white shadow-xl">
            {/* Top Mode Switcher */}
            <div className="flex items-center justify-between border-b border-purple-100 bg-purple-50/70 px-5 py-2.5">
              <span className="text-xs font-extrabold text-[#581C87]">Separate Volunteer Portal</span>
              <div className="flex gap-1.5 rounded-xl bg-white p-1 shadow-2xs">
                <button
                  type="button"
                  onClick={() => { setAuthMode('register'); setError(null); }}
                  className={`rounded-lg px-3 py-1 text-xs font-extrabold transition ${authMode === 'register' ? 'bg-[#6B21A8] text-white shadow-xs' : 'text-slate-600 hover:text-[#6B21A8]'}`}
                >
                  Volunteer Registration Form
                </button>
                <button
                  type="button"
                  onClick={() => { setAuthMode('login'); setError(null); }}
                  className={`rounded-lg px-3 py-1 text-xs font-extrabold transition ${authMode === 'login' ? 'bg-[#240B52] text-white shadow-xs' : 'text-slate-600 hover:text-[#240B52]'}`}
                >
                  Volunteer Sign In
                </button>
              </div>
            </div>

            {/* Brand Header + Purple-Gold Ribbon */}
            <div className="flex flex-col items-center px-5 pt-6 pb-4 text-center">
              <div className="flex items-center gap-3">
                <img
                  src="/assets/grow-india-logo.svg"
                  alt="Grow India Education and Social Welfare Foundation"
                  className="h-14 w-14 shrink-0 object-contain"
                />
                <div className="border-l-2 border-[#0B2545] pl-3 text-left">
                  <p className="text-2xl font-black leading-none tracking-tight text-[#0B2545]">Grow India</p>
                  <p className="mt-0.5 text-sm font-extrabold text-[#087A35]">Education and Social</p>
                  <span className="mt-0.5 inline-block rounded-full bg-[#FF8A00] px-3 py-0.5 text-[11px] font-black text-white">
                    Welfare Foundation
                  </span>
                </div>
              </div>

              <div className="mt-4 inline-flex w-full max-w-2xl items-center justify-center gap-3 rounded-full border-x-8 border-[#FACC15] bg-gradient-to-r from-[#581C87] via-[#7E22CE] to-[#581C87] px-6 py-2.5 text-lg font-black text-white shadow-md sm:text-2xl">
                <Users className="h-6 w-6 shrink-0" />
                <span>{authMode === 'register' ? 'Volunteer Registration Form' : 'Volunteer Portal Sign In'}</span>
              </div>
            </div>

            {authMode === 'login' ? (
              <form onSubmit={(e) => void handleLogin(e)} className="mx-auto max-w-md space-y-4 px-6 pb-8 pt-2">
                <label className="block text-xs font-bold text-slate-700">
                  Volunteer Username or Email
                  <input
                    required
                    value={loginIdentifier}
                    onChange={(e) => setLoginIdentifier(e.target.value)}
                    placeholder="username or email@example.com"
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm font-normal"
                  />
                </label>
                <label className="block text-xs font-bold text-slate-700">
                  Password
                  <input
                    required
                    type="password"
                    value={loginPassword}
                    onChange={(e) => setLoginPassword(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm font-normal"
                  />
                </label>
                <button
                  type="submit"
                  disabled={busy}
                  className="w-full rounded-full bg-gradient-to-r from-[#581C87] to-[#7E22CE] py-3 text-sm font-black text-white shadow-md hover:brightness-105 disabled:opacity-60"
                >
                  {busy ? 'Signing in…' : 'Sign In to Volunteer Portal'}
                </button>
              </form>
            ) : (
              <form onSubmit={(e) => void handleRegister(e)} className="space-y-5 px-4 pb-8 pt-2 sm:px-7">
                {/* SECTION 1: Personal Information */}
                <section className="relative rounded-2xl border border-purple-200 bg-white px-4 pb-5 pt-7 shadow-2xs sm:px-5">
                  <div className="absolute -top-3.5 left-4 inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-[#581C87] to-[#7E22CE] px-4 py-1 text-xs font-black text-white shadow-sm sm:text-sm">
                    <UserRound className="h-4 w-4" />
                    <span>Personal Information</span>
                  </div>

                  <div className="grid gap-3.5 sm:grid-cols-12">
                    {/* Row 1: Full Name | Date of Birth | Age */}
                    <label className="text-xs font-extrabold text-[#0B2545] sm:col-span-6">
                      Full Name <span className="text-rose-600">*</span>
                      <div className="relative mt-1">
                        <UserRound className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-purple-600" />
                        <input
                          required
                          value={reg.fullName}
                          onChange={(e) => setReg((r) => ({ ...r, fullName: e.target.value }))}
                          placeholder="Enter your full name"
                          className="w-full rounded-xl border border-slate-300 py-2 pl-9 pr-3 text-sm font-normal focus:border-purple-600 focus:outline-hidden"
                        />
                      </div>
                    </label>
                    <label className="text-xs font-extrabold text-[#0B2545] sm:col-span-4">
                      Date of Birth <span className="text-rose-600">*</span>
                      <div className="relative mt-1">
                        <CalendarDays className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-purple-600" />
                        <input
                          required
                          type="date"
                          value={reg.dateOfBirth}
                          onChange={(e) => handleDobChange(e.target.value)}
                          className="w-full rounded-xl border border-slate-300 py-2 pl-9 pr-3 text-sm font-normal focus:border-purple-600 focus:outline-hidden"
                        />
                      </div>
                    </label>
                    <label className="text-xs font-extrabold text-[#0B2545] sm:col-span-2">
                      Age <span className="text-rose-600">*</span>
                      <input
                        required
                        type="number"
                        min={16}
                        max={90}
                        value={reg.age}
                        onChange={(e) => setReg((r) => ({ ...r, age: e.target.value }))}
                        placeholder="Age"
                        className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-normal focus:border-purple-600 focus:outline-hidden"
                      />
                    </label>

                    {/* Row 2: Gender | Mobile Number */}
                    <div className="text-xs font-extrabold text-[#0B2545] sm:col-span-6">
                      <span>Gender <span className="text-rose-600">*</span></span>
                      <div className="mt-2 flex flex-wrap items-center gap-5">
                        {(['Male', 'Female', 'Other'] as const).map((g) => (
                          <label key={g} className="inline-flex cursor-pointer items-center gap-2 text-sm font-semibold text-slate-700">
                            <input
                              type="radio"
                              name="vol-gender"
                              checked={reg.gender === g}
                              onChange={() => setReg((r) => ({ ...r, gender: g }))}
                              className="h-4 w-4 accent-[#6B21A8]"
                            />
                            <span>{g}</span>
                          </label>
                        ))}
                      </div>
                    </div>
                    <label className="text-xs font-extrabold text-[#0B2545] sm:col-span-6">
                      Mobile Number <span className="text-rose-600">*</span>
                      <div className="relative mt-1">
                        <Phone className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-purple-600" />
                        <input
                          required
                          type="tel"
                          pattern="[0-9]{10}"
                          maxLength={10}
                          value={reg.mobile}
                          onChange={(e) => setReg((r) => ({ ...r, mobile: e.target.value.replace(/\D/g, '').slice(0, 10) }))}
                          placeholder="Enter 10-digit mobile number"
                          className="w-full rounded-xl border border-slate-300 py-2 pl-9 pr-3 text-sm font-normal focus:border-purple-600 focus:outline-hidden"
                        />
                      </div>
                    </label>

                    {/* Row 3: Email Address + Send OTP | Email OTP + Verify */}
                    <div className="text-xs font-extrabold text-[#0B2545] sm:col-span-7">
                      <label htmlFor="vol-email">Email Address <span className="text-rose-600">*</span></label>
                      <div className="mt-1 flex overflow-hidden rounded-xl border border-slate-300 focus-within:border-purple-600">
                        <div className="relative flex-1">
                          <Mail className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-purple-600" />
                          <input
                            id="vol-email"
                            required
                            type="email"
                            value={reg.email}
                            onChange={(e) => { setReg((r) => ({ ...r, email: e.target.value })); setOtpVerified(false); }}
                            placeholder="Enter your email address"
                            className="w-full py-2 pl-9 pr-2 text-sm font-normal focus:outline-hidden"
                          />
                        </div>
                        <button
                          type="button"
                          disabled={otpBusy}
                          onClick={() => void handleSendOtp()}
                          className="shrink-0 bg-gradient-to-r from-[#581C87] to-[#7E22CE] px-3.5 text-xs font-black text-white hover:brightness-110 disabled:opacity-60"
                        >
                          {otpBusy ? 'Sending…' : otpSent ? 'Resend OTP' : 'Send OTP'}
                        </button>
                      </div>
                    </div>
                    <div className="text-xs font-extrabold text-[#0B2545] sm:col-span-5">
                      <label htmlFor="vol-otp">Email OTP <span className="text-rose-600">*</span></label>
                      <div className="mt-1 flex overflow-hidden rounded-xl border border-slate-300 focus-within:border-purple-600">
                        <div className="relative flex-1">
                          <ShieldCheck className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-purple-600" />
                          <input
                            id="vol-otp"
                            value={reg.emailOtp}
                            onChange={(e) => setReg((r) => ({ ...r, emailOtp: e.target.value.replace(/\D/g, '').slice(0, 6) }))}
                            placeholder="Enter 6-digit OTP"
                            className="w-full py-2 pl-9 pr-2 text-sm font-normal focus:outline-hidden"
                          />
                        </div>
                        <button
                          type="button"
                          disabled={otpBusy || otpVerified}
                          onClick={() => void handleVerifyOtp()}
                          className={`shrink-0 px-3.5 text-xs font-black text-white disabled:opacity-75 ${otpVerified ? 'bg-[#087A35]' : 'bg-gradient-to-r from-[#581C87] to-[#7E22CE] hover:brightness-110'}`}
                        >
                          {otpVerified ? 'Verified ✓' : 'Verify'}
                        </button>
                      </div>
                    </div>

                    {/* Row 4: State | District | Block / Tehsil */}
                    <label className="text-xs font-extrabold text-[#0B2545] sm:col-span-4">
                      State <span className="text-rose-600">*</span>
                      <div className="relative mt-1">
                        <MapPin className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-purple-600" />
                        <select
                          required
                          value={reg.state}
                          onChange={(e) => setReg((r) => ({ ...r, state: e.target.value }))}
                          className="w-full rounded-xl border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm font-normal focus:border-purple-600 focus:outline-hidden"
                        >
                          <option value="">Select State</option>
                          {INDIAN_STATES.map((st) => (
                            <option key={st} value={st}>{st}</option>
                          ))}
                        </select>
                      </div>
                    </label>
                    <label className="text-xs font-extrabold text-[#0B2545] sm:col-span-4">
                      District <span className="text-rose-600">*</span>
                      <input
                        required
                        value={reg.district}
                        onChange={(e) => setReg((r) => ({ ...r, district: e.target.value }))}
                        placeholder="Enter District"
                        className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-normal focus:border-purple-600 focus:outline-hidden"
                      />
                    </label>
                    <label className="text-xs font-extrabold text-[#0B2545] sm:col-span-4">
                      Block / Tehsil <span className="text-rose-600">*</span>
                      <input
                        required
                        value={reg.blockTehsil}
                        onChange={(e) => setReg((r) => ({ ...r, blockTehsil: e.target.value }))}
                        placeholder="Enter Block / Tehsil"
                        className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-normal focus:border-purple-600 focus:outline-hidden"
                      />
                    </label>

                    {/* Row 5: PIN Code | Educational Qualification | Occupation */}
                    <label className="text-xs font-extrabold text-[#0B2545] sm:col-span-4">
                      PIN Code <span className="text-rose-600">*</span>
                      <input
                        required
                        pattern="[0-9]{6}"
                        maxLength={6}
                        value={reg.pinCode}
                        onChange={(e) => setReg((r) => ({ ...r, pinCode: e.target.value.replace(/\D/g, '').slice(0, 6) }))}
                        placeholder="Enter PIN Code"
                        className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-normal focus:border-purple-600 focus:outline-hidden"
                      />
                    </label>
                    <label className="text-xs font-extrabold text-[#0B2545] sm:col-span-4">
                      Educational Qualification <span className="text-rose-600">*</span>
                      <div className="relative mt-1">
                        <GraduationCap className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-purple-600" />
                        <select
                          required
                          value={reg.qualification}
                          onChange={(e) => setReg((r) => ({ ...r, qualification: e.target.value }))}
                          className="w-full rounded-xl border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm font-normal focus:border-purple-600 focus:outline-hidden"
                        >
                          <option value="">Select Qualification</option>
                          <option value="10th Pass">10th Pass</option>
                          <option value="12th Pass">12th Pass</option>
                          <option value="Diploma / ITI">Diploma / ITI</option>
                          <option value="Graduate">Graduate</option>
                          <option value="Post Graduate">Post Graduate</option>
                          <option value="Doctorate / PhD">Doctorate / PhD</option>
                          <option value="Other">Other</option>
                        </select>
                      </div>
                    </label>
                    <label className="text-xs font-extrabold text-[#0B2545] sm:col-span-4">
                      Occupation <span className="text-rose-600">*</span>
                      <div className="relative mt-1">
                        <Briefcase className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-purple-600" />
                        <select
                          required
                          value={reg.occupation}
                          onChange={(e) => setReg((r) => ({ ...r, occupation: e.target.value }))}
                          className="w-full rounded-xl border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm font-normal focus:border-purple-600 focus:outline-hidden"
                        >
                          <option value="">Select Occupation</option>
                          <option value="Student (School / College)">Student (School / College)</option>
                          <option value="Working Professional">Working Professional</option>
                          <option value="Self-Employed / Business">Self-Employed / Business</option>
                          <option value="Homemaker">Homemaker</option>
                          <option value="Retired Citizen">Retired Citizen</option>
                          <option value="Social Worker">Social Worker</option>
                          <option value="Other">Other</option>
                        </select>
                      </div>
                    </label>

                    {/* Row 6: Languages Known */}
                    <label className="text-xs font-extrabold text-[#0B2545] sm:col-span-12">
                      Languages Known <span className="text-rose-600">*</span>
                      <div className="relative mt-1">
                        <Globe className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-purple-600" />
                        <input
                          required
                          value={reg.languagesKnown}
                          onChange={(e) => setReg((r) => ({ ...r, languagesKnown: e.target.value }))}
                          placeholder="Select Languages (e.g. Hindi, English)"
                          className="w-full rounded-xl border border-slate-300 py-2 pl-9 pr-3 text-sm font-normal focus:border-purple-600 focus:outline-hidden"
                        />
                      </div>
                    </label>
                  </div>
                </section>

                {/* SECTION 2: Volunteer Work Area (Select One or More) */}
                <section className="relative rounded-2xl border border-purple-200 bg-white px-4 pb-5 pt-7 shadow-2xs sm:px-5">
                  <div className="absolute -top-3.5 left-4 inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-[#581C87] to-[#7E22CE] px-4 py-1 text-xs font-black text-white shadow-sm sm:text-sm">
                    <ClipboardList className="h-4 w-4" />
                    <span>Volunteer Work Area (Select One or More) *</span>
                  </div>

                  <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                    {VOLUNTEER_WORK_AREAS.map((area) => {
                      const AIcon = area.icon;
                      const checked = reg.workAreas.includes(area.label);
                      return (
                        <label
                          key={area.label}
                          className={`flex cursor-pointer items-center gap-2.5 rounded-xl border px-3 py-2.5 text-xs font-extrabold transition ${checked ? 'border-[#6B21A8] bg-purple-50/90 text-[#4C1D95] shadow-2xs' : 'border-slate-200 bg-slate-50/40 text-[#0B2545] hover:border-purple-300 hover:bg-purple-50/30'}`}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleWorkArea(area.label)}
                            className="h-4 w-4 shrink-0 accent-[#6B21A8]"
                          />
                          <AIcon className={`h-4 w-4 shrink-0 ${area.iconCls}`} />
                          <span className="leading-tight">{area.label}</span>
                        </label>
                      );
                    })}
                  </div>
                </section>

                {/* SECTION 3: Document Upload */}
                <section className="relative rounded-2xl border border-purple-200 bg-white px-4 pb-5 pt-7 shadow-2xs sm:px-5">
                  <div className="absolute -top-3.5 left-4 inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-[#581C87] to-[#7E22CE] px-4 py-1 text-xs font-black text-white shadow-sm sm:text-sm">
                    <Upload className="h-4 w-4" />
                    <span>Document Upload</span>
                  </div>

                  <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                    {([
                      { key: 'aadhaarFile' as const, label: 'Aadhaar Card', req: true, sub: '(Front / Masked)', accept: 'image/*,.pdf' },
                      { key: 'photoFile' as const, label: 'Passport Size Photo', req: true, sub: '(JPG / PNG)', accept: 'image/*' },
                      { key: 'qualificationFile' as const, label: 'Qualification Certificate', req: true, sub: '(JPG / PNG / PDF)', accept: 'image/*,.pdf' },
                      { key: 'experienceFile' as const, label: 'Experience Certificate', req: false, sub: '(If Any)', accept: 'image/*,.pdf' },
                    ]).map((doc) => (
                      <label
                        key={doc.key}
                        className="flex cursor-pointer flex-col items-center justify-between rounded-2xl border-2 border-dashed border-purple-300 bg-purple-50/30 p-3.5 text-center transition hover:border-purple-500 hover:bg-purple-50/60"
                      >
                        <Upload className="h-7 w-7 text-[#581C87]" />
                        <div className="mt-2">
                          <p className="text-xs font-black text-[#0B2545]">
                            {doc.label} {doc.req && <span className="text-rose-600">*</span>}
                          </p>
                          <p className="text-[10px] font-semibold text-slate-500">{doc.sub}</p>
                        </div>
                        <span className="mt-2.5 inline-block rounded-lg bg-gradient-to-r from-[#581C87] to-[#7E22CE] px-4 py-1 text-[11px] font-extrabold text-white shadow-2xs">
                          Choose File
                        </span>
                        {reg[doc.key] && (
                          <p className="mt-1.5 max-w-full truncate text-[10px] font-bold text-[#087A35]">✓ {reg[doc.key]}</p>
                        )}
                        <input
                          type="file"
                          accept={doc.accept}
                          className="hidden"
                          onChange={(e) => {
                            const fileName = e.target.files?.[0]?.name ?? '';
                            setReg((r) => ({ ...r, [doc.key]: fileName }));
                          }}
                        />
                      </label>
                    ))}
                  </div>
                </section>

                {/* SECTION 4: Create Login Account */}
                <section className="relative rounded-2xl border border-purple-200 bg-white px-4 pb-5 pt-7 shadow-2xs sm:px-5">
                  <div className="absolute -top-3.5 left-4 inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-[#581C87] to-[#7E22CE] px-4 py-1 text-xs font-black text-white shadow-sm sm:text-sm">
                    <Lock className="h-4 w-4" />
                    <span>Create Login Account</span>
                  </div>

                  <div className="grid gap-3.5 sm:grid-cols-3">
                    <label className="text-xs font-extrabold text-[#0B2545]">
                      Create Username <span className="text-rose-600">*</span>
                      <div className="relative mt-1">
                        <UserRound className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-purple-600" />
                        <input
                          required
                          minLength={3}
                          maxLength={60}
                          pattern="[a-zA-Z0-9._-]+"
                          value={reg.username}
                          onChange={(e) => setReg((r) => ({ ...r, username: e.target.value }))}
                          placeholder="Enter a username"
                          className="w-full rounded-xl border border-slate-300 py-2 pl-9 pr-3 text-sm font-normal focus:border-purple-600 focus:outline-hidden"
                        />
                      </div>
                    </label>
                    <label className="text-xs font-extrabold text-[#0B2545]">
                      Create Password <span className="text-rose-600">*</span>
                      <div className="relative mt-1">
                        <Lock className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-purple-600" />
                        <input
                          required
                          minLength={12}
                          maxLength={128}
                          type={showPassword ? 'text' : 'password'}
                          value={reg.password}
                          onChange={(e) => setReg((r) => ({ ...r, password: e.target.value }))}
                          placeholder="Min 12 characters"
                          className="w-full rounded-xl border border-slate-300 py-2 pl-9 pr-9 text-sm font-normal focus:border-purple-600 focus:outline-hidden"
                        />
                        <button
                          type="button"
                          onClick={() => setShowPassword((v) => !v)}
                          aria-label="Toggle password visibility"
                          className="absolute right-2.5 top-2.5 text-slate-500 hover:text-purple-700"
                        >
                          {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                        </button>
                      </div>
                    </label>
                    <label className="text-xs font-extrabold text-[#0B2545]">
                      Confirm Password <span className="text-rose-600">*</span>
                      <div className="relative mt-1">
                        <Lock className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-purple-600" />
                        <input
                          required
                          minLength={12}
                          maxLength={128}
                          type={showConfirmPassword ? 'text' : 'password'}
                          value={reg.confirmPassword}
                          onChange={(e) => setReg((r) => ({ ...r, confirmPassword: e.target.value }))}
                          placeholder="Re-enter password"
                          className="w-full rounded-xl border border-slate-300 py-2 pl-9 pr-9 text-sm font-normal focus:border-purple-600 focus:outline-hidden"
                        />
                        <button
                          type="button"
                          onClick={() => setShowConfirmPassword((v) => !v)}
                          aria-label="Toggle confirm password visibility"
                          className="absolute right-2.5 top-2.5 text-slate-500 hover:text-purple-700"
                        >
                          {showConfirmPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                        </button>
                      </div>
                    </label>
                  </div>
                </section>

                {/* Declaration Checkbox */}
                <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-purple-100 bg-purple-50/40 px-4 py-3 text-xs font-semibold text-slate-700">
                  <input
                    type="checkbox"
                    checked={reg.declared}
                    onChange={(e) => setReg((r) => ({ ...r, declared: e.target.checked }))}
                    className="mt-0.5 h-4 w-4 shrink-0 accent-[#6B21A8]"
                  />
                  <span>
                    I hereby declare that the information given above is true and correct. I agree to the{' '}
                    <strong className="text-[#581C87] underline">Terms &amp; Conditions</strong> and{' '}
                    <strong className="text-[#581C87] underline">Privacy Policy</strong>.
                  </span>
                </label>

                {/* Clean Single Green Submit Button */}
                <div className="flex justify-center pt-1">
                  <button
                    type="submit"
                    disabled={busy}
                    className="inline-flex w-full max-w-xl items-center justify-center gap-2.5 rounded-full bg-gradient-to-r from-[#065F2A] via-[#087A35] to-[#16A34A] px-8 py-3.5 text-base font-black text-white shadow-lg transition hover:-translate-y-0.5 hover:brightness-105 disabled:opacity-60"
                  >
                    <Send className="h-5 w-5" />
                    <span>{busy ? 'Submitting Registration…' : 'Submit Volunteer Registration'}</span>
                  </button>
                </div>
              </form>
            )}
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
