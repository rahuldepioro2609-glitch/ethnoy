// Dedicated Volunteer Portal — completely separate from Student Login & Dashboard.
// Reuses existing `users` (role = 'volunteer') & `auth_sessions` via `/api/ngo/volunteer/*`.
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { NgoForgotPasswordModal } from './NgoForgotPasswordModal';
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
  IdCard,
  Laptop,
  Lock,
  LogOut,
  Mail,
  MapPin,
  Phone,
  Printer,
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
import { isGrowIndiaSlug, openNgoRazorpayCheckout, type NgoRazorpayConfig } from '../../utils/razorpayCheckout';
import { buildUpiUri, isValidUtr } from '../../utils/subscription';
import { NgoVolunteerDocuments } from './NgoVolunteerDocuments';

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
  created_at?: string | null;
  institute_name?: string | null;
  institute_slug?: string | null;
  institute_registration_number?: string | null;
  institute_email?: string | null;
  institute_address?: string | null;
  institute_website?: string | null;
  institute_tagline?: string | null;
  institute_phone?: string | null;
  institute_logo_url?: string | null;
  institute_manager_name?: string | null;
  institute_manager_designation?: string | null;
}

interface VolunteerPaymentInfo {
  id: string;
  donation_code: string;
  amount_paise: number;
  utr_number: string;
  status: string;
  purpose: string;
  created_at: string;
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

type VolunteerTab = 'overview' | 'assignments' | 'id_card' | 'certificates' | 'notifications' | 'profile';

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

export const NgoVolunteerPortal: React.FC<{
  onBack: () => void;
  embedded?: boolean;
  brandingRemoved?: boolean;
  initialMode?: 'login' | 'register';
  siteSlug?: string;
  orgName?: string;
  logoSrc?: string;
  upiId?: string;
  upiPayeeName?: string;
  customFeeInr?: number;
  razorpayConfig?: NgoRazorpayConfig;
}> = ({
  onBack,
  embedded = false,
  brandingRemoved = false,
  initialMode: propInitialMode,
  siteSlug,
  orgName,
  logoSrc,
  upiId: propUpiId,
  upiPayeeName: propUpiPayeeName,
  customFeeInr,
  razorpayConfig,
}) => {
  const effectiveFeeInr = typeof customFeeInr === 'number' && Number.isFinite(customFeeInr) && customFeeInr >= 0
    ? Math.round(customFeeInr)
    : VOLUNTEER_FORM_FEE_INR;
  const effectiveFeePaise = effectiveFeeInr * 100;
  const initialSite = (() => {
    if (siteSlug && /^[a-z0-9][a-z0-9-]{1,28}[a-z0-9]$/.test(siteSlug.trim().toLowerCase())) {
      return siteSlug.trim().toLowerCase();
    }
    const raw = typeof window !== 'undefined'
      ? (new URLSearchParams(window.location.search).get('site')?.trim().toLowerCase() ?? '')
      : '';
    return /^[a-z0-9][a-z0-9-]{1,28}[a-z0-9]$/.test(raw) ? raw : 'growindiango';
  })();
  const resolvedInitialMode: 'login' | 'register' =
    propInitialMode ??
    (!embedded && typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('mode') === 'login' ? 'login' : 'register');

  const [authMode, setAuthMode] = useState<'login' | 'register'>(resolvedInitialMode);
  const [checkingSession, setCheckingSession] = useState(!embedded || propInitialMode === 'login');

  useEffect(() => {
    if (propInitialMode) {
      setAuthMode(propInitialMode);
    }
  }, [propInitialMode]);
  const [profile, setProfile] = useState<VolunteerProfile | null>(null);
  const [paymentInfo, setPaymentInfo] = useState<VolunteerPaymentInfo | null>(null);
  const [assignments, setAssignments] = useState<VolunteerAssignment[]>([]);
  const [totalHours, setTotalHours] = useState(0);
  const [certificates, setCertificates] = useState<VolunteerCertificate[]>([]);
  const [notifications, setNotifications] = useState<VolunteerNotification[]>([]);
  const [activeTab, setActiveTab] = useState<VolunteerTab>('overview');
  const [volunteerPhoto, setVolunteerPhoto] = useState<string | null>(null);

  useEffect(() => {
    if (!profile?.volunteer_code || typeof window === 'undefined') return;
    const saved = window.localStorage.getItem(`ngo_vol_photo_${profile.volunteer_code}`);
    setVolunteerPhoto(saved || null);
  }, [profile?.volunteer_code]);

  const handleVolunteerPhotoUpload = (dataUrl: string) => {
    setVolunteerPhoto(dataUrl);
    if (profile?.volunteer_code && typeof window !== 'undefined') {
      try {
        window.localStorage.setItem(`ngo_vol_photo_${profile.volunteer_code}`, dataUrl);
      } catch {
        // Ignore storage quota issues
      }
    }
  };
  const [editingAssignmentId, setEditingAssignmentId] = useState<string | null>(null);
  const [logHoursInput, setLogHoursInput] = useState('0');
  const [logStatusInput, setLogStatusInput] = useState<'assigned' | 'in_progress' | 'completed'>('in_progress');
  const [logNotesInput, setLogNotesInput] = useState('');
  const [savingLogId, setSavingLogId] = useState<string | null>(null);

  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const isGrowIndia = isGrowIndiaSlug(initialSite);
  const hideEltnoyBranding = Boolean(brandingRemoved || isGrowIndia);
  // Inline Payment state (Razorpay when enabled for site, else UPI QR)
  const [resolvedRazorpayConfig, setResolvedRazorpayConfig] = useState<NgoRazorpayConfig | undefined>(() => (
    isGrowIndia ? { enabled: true, keyId: razorpayConfig?.keyId ?? null } : razorpayConfig
  ));
  useEffect(() => {
    if (razorpayConfig) {
      setResolvedRazorpayConfig(
        isGrowIndia ? { enabled: true, keyId: razorpayConfig.keyId ?? null } : razorpayConfig,
      );
    }
  }, [razorpayConfig, isGrowIndia]);
  const [upiId, setUpiId] = useState(isGrowIndia ? '' : (propUpiId || ''));
  const [upiPayeeName, setUpiPayeeName] = useState(propUpiPayeeName || orgName || 'Organization');
  const [submittedVolunteer, setSubmittedVolunteer] = useState<PendingVolunteerPayment | null>(null);
  const [utrInput, setUtrInput] = useState('');
  const [razorpayBusy, setRazorpayBusy] = useState(false);
  const [razorpayPaymentRef, setRazorpayPaymentRef] = useState<{ referenceNumber: string; utrNumber: string; status: string } | null>(null);
  const [paymentReceipt, setPaymentReceipt] = useState<SubmittedPaymentReceipt | null>(null);
  const [copiedUpi, setCopiedUpi] = useState(false);

  // Login form
  const [loginIdentifier, setLoginIdentifier] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [forgotPasswordOpen, setForgotPasswordOpen] = useState(false);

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

  // Load live payment settings (Razorpay + UPI fallback) for this NGO site
  useEffect(() => {
    let active = true;
    if (!isGrowIndia) {
      fetch(`/api/ngo/${encodeURIComponent(initialSite)}/statistics`)
        .then((res) => (res.ok ? res.json() : null))
        .then((data: { paymentGateway?: { upiId?: string; upiPayeeName?: string } } | null) => {
          if (!active || !data?.paymentGateway) return;
          if (data.paymentGateway.upiId) setUpiId(data.paymentGateway.upiId);
          if (data.paymentGateway.upiPayeeName) setUpiPayeeName(data.paymentGateway.upiPayeeName);
        })
        .catch(() => { /* fallback defaults already set */ });
    }
    if (!razorpayConfig) {
      fetch(`/api/ngo/${encodeURIComponent(initialSite)}/homepage-feed`)
        .then((res) => (res.ok ? res.json() : null))
        .then((data: { razorpay?: NgoRazorpayConfig } | null) => {
          if (!active || !data?.razorpay) return;
          setResolvedRazorpayConfig(
            isGrowIndia ? { enabled: true, keyId: data.razorpay.keyId ?? null } : data.razorpay,
          );
        })
        .catch(() => { /* fallback already set */ });
    }
    return () => { active = false; };
  }, [initialSite, razorpayConfig, isGrowIndia]);

  const paymentUpiUri = useMemo(() => {
    return buildUpiUri({
      upiId,
      payeeName: upiPayeeName,
      amountPaise: effectiveFeePaise,
      note: `Volunteer Fee ${(reg.fullName.trim() || initialSite)}`.slice(0, 35),
    });
  }, [reg.fullName, initialSite, upiId, upiPayeeName]);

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
      const profRes = await apiRequest<{ profile: VolunteerProfile | null; payment?: VolunteerPaymentInfo | null }>('/api/ngo/volunteer/profile');
      if (!profRes.profile) {
        setProfile(null);
        setPaymentInfo(null);
        return;
      }
      setProfile(profRes.profile);
      setPaymentInfo(profRes.payment ?? null);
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
      setPaymentInfo(null);
    } finally {
      setCheckingSession(false);
    }
  }, []);

  const handleSaveAssignmentLog = async (assignmentId: string) => {
    setSavingLogId(assignmentId);
    setError(null);
    setNotice(null);
    try {
      await apiRequest(`/api/ngo/volunteer/assignments/${encodeURIComponent(assignmentId)}/log`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          hoursLogged: Number(logHoursInput) || 0,
          status: logStatusInput,
          activityNotes: logNotesInput.trim(),
        }),
      });
      setEditingAssignmentId(null);
      setNotice('Activity hours and notes updated successfully.');
      await loadWorkspace();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not update activity log.');
    } finally {
      setSavingLogId(null);
    }
  };

  const handleMarkNotificationRead = async (notifId: string) => {
    try {
      await apiRequest(`/api/ngo/volunteer/notifications/${encodeURIComponent(notifId)}/read`, { method: 'PUT' });
      setNotifications((prev) => prev.map((n) => (n.id === notifId ? { ...n, is_read: true } : n)));
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    if (!embedded || propInitialMode === 'login') {
      void loadWorkspace();
    }
  }, [embedded, propInitialMode, loadWorkspace]);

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

  const handleCopyUpi = () => {
    void navigator.clipboard?.writeText(upiId);
    setCopiedUpi(true);
    window.setTimeout(() => setCopiedUpi(false), 2000);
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
    const cleanedUtr = utrInput.trim();
    if (effectiveFeeInr > 0) {
      if (resolvedRazorpayConfig?.enabled) {
        if (!razorpayPaymentRef || !cleanedUtr) {
          setError(`Please complete the ₹${effectiveFeeInr} payment via Razorpay above before submitting.`);
          return;
        }
      } else if (!isValidUtr(cleanedUtr)) {
        setError(`Please pay ₹${effectiveFeeInr} via UPI and enter your valid 6–40 character UPI UTR / Transaction Reference Number.`);
        return;
      }
    }
    if (!reg.declared) {
      setError('Please accept the declaration, Terms & Conditions, and Privacy Policy.');
      return;
    }
    setBusy(true);
    try {
      const targetSite = reg.instituteUsername.trim().toLowerCase() || initialSite;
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
        skills: reg.languagesKnown.split(',').map((s) => s.trim().slice(0, 60)).filter(Boolean).slice(0, 20),
        interests: reg.workAreas.slice(0, 20),
        preferredLocation: [reg.blockTehsil.trim(), reg.district.trim(), reg.state.trim()].filter(Boolean).join(', '),
        availability: reg.availability.trim(),
        instituteUsername: targetSite,
      };
      const res = await apiRequest<{
        volunteer: { volunteerCode: string; username: string; fullName: string; email: string };
        emailDelivery?: string;
      }>('/api/ngo/volunteer/register', {
        method: 'POST',
        body: JSON.stringify(payload),
      });

      let finalPaymentReceipt: { referenceNumber: string; utrNumber: string; status: string };
      if (effectiveFeeInr <= 0) {
        finalPaymentReceipt = {
          referenceNumber: res.volunteer.volunteerCode,
          utrNumber: 'FREE',
          status: 'verified',
        };
      } else if (razorpayPaymentRef && razorpayPaymentRef.utrNumber === cleanedUtr) {
        finalPaymentReceipt = razorpayPaymentRef;
      } else {
        const payRes = await apiRequest<{
          donation: { referenceNumber: string; utrNumber: string; status: string };
        }>(`/api/ngo/${encodeURIComponent(targetSite)}/donate`, {
          method: 'POST',
          body: JSON.stringify({
            donorName: `${res.volunteer.fullName} (${res.volunteer.volunteerCode})`.slice(0, 160),
            mobile: reg.mobile.trim(),
            email: res.volunteer.email,
            amountInr: effectiveFeeInr,
            purpose: `Volunteer Registration Fee (${res.volunteer.volunteerCode})`.slice(0, 120),
            utrNumber: cleanedUtr,
          }),
        });
        finalPaymentReceipt = payRes.donation;
      }

      setSubmittedVolunteer({
        volunteerCode: res.volunteer.volunteerCode,
        username: res.volunteer.username,
        fullName: res.volunteer.fullName,
        email: res.volunteer.email,
        mobile: reg.mobile.trim(),
        emailDelivery: res.emailDelivery,
      });
      setPaymentReceipt({
        referenceNumber: finalPaymentReceipt.referenceNumber,
        utrNumber: finalPaymentReceipt.utrNumber,
        amountInr: effectiveFeeInr,
        status: finalPaymentReceipt.status,
      });
      setNotice(
        finalPaymentReceipt.status === 'verified'
          ? `Volunteer registration (${res.volunteer.volunteerCode}) & ₹${effectiveFeeInr} Razorpay payment verified! Confirmation details emailed to ${res.volunteer.email}.`
          : `Volunteer registration (${res.volunteer.volunteerCode}) & ₹${effectiveFeeInr} payment UTR submitted! Confirmation details emailed to ${res.volunteer.email}.`,
      );
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Volunteer registration failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleEnterDashboard = async () => {
    setSubmittedVolunteer(null);
    setPaymentReceipt(null);
    await loadWorkspace();
  };

  const handleLogout = async () => {
    setBusy(true);
    try {
      await apiRequest('/api/ngo/volunteer/logout', { method: 'POST' });
    } catch { /* ignore */ }
    setProfile(null);
    setSubmittedVolunteer(null);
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

  const innerBody = (
      <div className={embedded ? 'space-y-5' : 'mx-auto max-w-6xl px-4 py-8'}>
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

        {submittedVolunteer && paymentReceipt ? (
          /* CONFIRMATION SCREEN AFTER INLINE PAYMENT + REGISTRATION */
          <div className="mx-auto max-w-3xl overflow-hidden rounded-3xl border-2 border-purple-200 bg-white p-8 text-center shadow-xl">
            <div className="mx-auto grid h-16 w-16 place-items-center rounded-full bg-emerald-100 text-[#087A35]">
              <CheckCircle2 className="h-9 w-9" />
            </div>
            <h2 className="mt-4 text-2xl font-black text-[#0B2545]">Volunteer Registration &amp; Payment Submitted!</h2>
            <p className="mt-2 text-sm font-medium text-slate-600">
              Volunteer ID: <strong className="font-mono text-[#581C87]">{submittedVolunteer.volunteerCode}</strong> · Payment Ref:{' '}
              <strong className="font-mono text-[#087A35]">{paymentReceipt.referenceNumber}</strong> · {paymentReceipt.status === 'verified' ? 'Payment ID' : 'UTR'}:{' '}
              <strong className="font-mono text-[#0B2545]">{paymentReceipt.utrNumber}</strong>
            </p>
            <div className="mx-auto mt-4 flex max-w-lg items-start gap-2.5 rounded-2xl border border-emerald-200 bg-emerald-50/70 p-4 text-left text-xs font-semibold text-emerald-950">
              <Wallet className="mt-0.5 h-5 w-5 shrink-0 text-[#087A35]" />
              <span>
                {paymentReceipt.status === 'verified'
                  ? <>Your ₹{paymentReceipt.amountInr} payment has been verified via Razorpay. Confirmation details have been emailed to <strong>{submittedVolunteer.email}</strong>.</>
                  : <>Your ₹{paymentReceipt.amountInr} payment has been recorded for verification. Confirmation details have been emailed to <strong>{submittedVolunteer.email}</strong>.</>}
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
        ) : !profile ? (
          /* STEP 1: CLEAN GROW INDIA VOLUNTEER REGISTRATION FORM (NO PRICE ON FORM OR SUBMIT BUTTON) */
          <div className="mx-auto max-w-4xl overflow-hidden rounded-3xl border-2 border-purple-200 bg-white shadow-xl">
            {/* Top Mode Switcher */}
            <div className="flex items-center justify-between border-b border-purple-100 bg-purple-50/70 px-5 py-2.5">
              <span className="text-xs font-extrabold text-[#581C87]">{embedded ? 'Volunteer Registration' : 'Separate Volunteer Portal'}</span>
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
                  src={logoSrc || '/assets/grow-india-logo.svg'}
                  alt={orgName || 'Grow India Education and Social Welfare Foundation'}
                  onError={(e) => {
                    const img = e.currentTarget as HTMLImageElement;
                    if (!img.src.endsWith('/assets/grow-india-logo.svg')) img.src = '/assets/grow-india-logo.svg';
                  }}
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
                <div>
                  <div className="flex items-center justify-between">
                    <label className="block text-xs font-bold text-slate-700">Password</label>
                    <button
                      type="button"
                      onClick={() => setForgotPasswordOpen(true)}
                      className="text-xs font-bold text-[#7E22CE] hover:underline cursor-pointer"
                    >
                      Forgot Password?
                    </button>
                  </div>
                  <input
                    required
                    type="password"
                    value={loginPassword}
                    onChange={(e) => setLoginPassword(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm font-normal"
                  />
                </div>
                <button
                  type="submit"
                  disabled={busy}
                  className="w-full rounded-full bg-gradient-to-r from-[#581C87] to-[#7E22CE] py-3 text-sm font-black text-white shadow-md hover:brightness-105 disabled:opacity-60"
                >
                  {busy ? 'Signing in…' : 'Sign In to Volunteer Portal'}
                </button>
                <NgoForgotPasswordModal
                  open={forgotPasswordOpen}
                  onClose={() => setForgotPasswordOpen(false)}
                  title="Reset Volunteer Password"
                  subtitle="Verify with the 6-digit OTP sent to your registered email."
                  identifierLabel="Volunteer Username / Code / Email"
                  identifierPlaceholder="VOL-2026-XXXXXX or email@example.com"
                  startEndpoint="/api/ngo/volunteer/forgot-password/start"
                  confirmEndpoint="/api/ngo/volunteer/forgot-password/confirm"
                  minPasswordLength={8}
                  accentColor="indigo"
                  onSuccess={(id) => {
                    if (id) setLoginIdentifier(id);
                    setLoginPassword('');
                  }}
                />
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

                {/* SECTION 5: Volunteer Form Fee Payment */}
                <section className="relative rounded-2xl border-2 border-emerald-200 bg-emerald-50/30 px-4 pb-5 pt-7 shadow-2xs sm:px-5">
                  <div className="absolute -top-3.5 left-4 inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-[#065F2A] via-[#087A35] to-[#16A34A] px-4 py-1 text-xs font-black text-white shadow-sm sm:text-sm">
                    {resolvedRazorpayConfig?.enabled ? <Wallet className="h-4 w-4" /> : <QrCode className="h-4 w-4" />}
                    <span>Volunteer Form Fee Payment (₹{effectiveFeeInr}{resolvedRazorpayConfig?.enabled ? ' · Online Payment' : ' · UPI'})</span>
                  </div>

                  {resolvedRazorpayConfig?.enabled && effectiveFeeInr > 0 ? (
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-2xl border-2 border-[#087A35] bg-white p-4 shadow-2xs">
                      <div className="space-y-1 text-xs">
                        <span className="inline-flex items-center gap-1.5 rounded-full bg-[#087A35] px-2.5 py-0.5 text-[10px] font-black uppercase text-white">
                          <ShieldCheck className="h-3.5 w-3.5" /> Secure Razorpay Checkout
                        </span>
                        <p className="text-sm font-black text-[#0B2545]">
                          {razorpayPaymentRef
                            ? `✓ Payment Verified — ₹${effectiveFeeInr.toLocaleString('en-IN')} Paid`
                            : `Pay ₹${effectiveFeeInr.toLocaleString('en-IN')} Volunteer Form Fee via Razorpay`}
                        </p>
                        <p className="text-xs font-semibold text-slate-600">
                          {razorpayPaymentRef
                            ? <>Payment ID: <strong className="font-mono text-[#087A35]">{razorpayPaymentRef.utrNumber}</strong> — You can now submit your volunteer registration below.</>
                            : 'Pay via UPI, Debit/Credit Card, Net Banking or Wallet. Payment verifies instantly.'}
                        </p>
                      </div>
                      <button
                        type="button"
                        disabled={razorpayBusy || Boolean(razorpayPaymentRef)}
                        onClick={async () => {
                          if (reg.fullName.trim().length < 2) {
                            setError('Please enter your Full Name before paying via Razorpay.');
                            return;
                          }
                          setError(null);
                          setRazorpayBusy(true);
                          try {
                            const result = await openNgoRazorpayCheckout({
                              siteSlug: initialSite || 'growindiango',
                              orgName: orgName || 'Grow India Education and Social Welfare Foundation',
                              amountInr: effectiveFeeInr,
                              purpose: `Volunteer Registration Fee (${reg.fullName.trim().slice(0, 50)})`,
                              donorName: reg.fullName.trim(),
                              email: reg.email.trim(),
                              mobile: reg.mobile.trim(),
                            });
                            setUtrInput(result.paymentId);
                            setRazorpayPaymentRef({
                              referenceNumber: result.referenceNumber,
                              utrNumber: result.paymentId,
                              status: 'verified',
                            });
                          } catch (caught) {
                            setError(caught instanceof Error ? caught.message : 'Razorpay checkout failed.');
                          } finally {
                            setRazorpayBusy(false);
                          }
                        }}
                        className="inline-flex shrink-0 cursor-pointer items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#0B2545] to-[#1D4ED8] px-5 py-2.5 text-xs font-black text-white shadow-sm hover:brightness-110 disabled:opacity-60"
                      >
                        {razorpayBusy ? 'Opening Razorpay…' : razorpayPaymentRef ? 'Paid ✓' : `Pay ₹${effectiveFeeInr} with Razorpay`}
                      </button>
                    </div>
                  ) : (
                    <div className="grid items-center gap-5 md:grid-cols-12">
                      <div className="flex flex-col items-center rounded-2xl border border-emerald-200 bg-white p-4 text-center shadow-2xs md:col-span-5">
                        <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-black text-[#087A35]">₹{effectiveFeeInr} Form Fee</span>
                        {paymentQrSvg && (
                          <div
                            className="mt-2.5 rounded-xl border border-slate-200 bg-white p-2 [&>svg]:h-40 [&>svg]:w-40"
                            dangerouslySetInnerHTML={{ __html: paymentQrSvg }}
                          />
                        )}
                        <div className="mt-2.5 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-left">
                          <p className="text-[10px] font-bold uppercase text-slate-400">Official UPI ID</p>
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
                          <p className="mt-1 text-[10px] font-semibold text-slate-500">Payee: <strong>{upiPayeeName}</strong> · GPay / PhonePe / Paytm</p>
                        </div>
                        {paymentUpiUri && (
                          <a
                            href={paymentUpiUri}
                            className="mt-2.5 inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-[#581C87] px-3 py-2 text-xs font-black text-white shadow-2xs hover:brightness-110"
                          >
                            <ExternalLink className="h-3.5 w-3.5" /> Open UPI App to Pay ₹{effectiveFeeInr}
                          </a>
                        )}
                      </div>

                      <div className="space-y-3.5 md:col-span-7">
                        <div className="rounded-xl border border-emerald-200 bg-white p-3.5 text-xs font-semibold text-emerald-950">
                          <p className="font-black text-[#087A35]">Payment Instructions</p>
                          <ol className="mt-1.5 list-decimal space-y-1 pl-4 text-[11px] leading-5 text-slate-700">
                            <li>Scan the QR code or pay <strong>₹{effectiveFeeInr}</strong> to UPI ID <strong className="font-mono text-[#0B2545]">{upiId}</strong>.</li>
                            <li>Enter your 12-digit <strong>UPI UTR / Transaction Reference Number</strong> below before submitting.</li>
                          </ol>
                        </div>
                        <label className="block text-xs font-extrabold text-[#0B2545]">
                          UPI UTR / Transaction Reference Number <span className="text-rose-600">*</span>
                          <input
                            required
                            value={utrInput}
                            onChange={(e) => setUtrInput(e.target.value.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 40))}
                            placeholder="Enter 12-digit UPI UTR after paying"
                            className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 font-mono text-sm font-bold tracking-wider focus:border-[#087A35] focus:outline-hidden"
                          />
                        </label>
                      </div>
                    </div>
                  )}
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

                {/* Clean Single Green Submit Button (No Price Text) */}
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
            {/* Hero Welcome Banner */}
            <div className="rounded-3xl bg-gradient-to-r from-[#240B52] via-[#3B1278] to-[#065F2A] p-6 text-white shadow-lg print:hidden">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-full bg-white/15 px-3 py-0.5 text-[11px] font-bold uppercase tracking-wider text-emerald-200">
                      {profile.institute_name || orgName || 'Registered NGO Volunteer'}
                    </span>
                    <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold uppercase ${
                      profile.verification_status === 'verified'
                        ? 'bg-emerald-400/20 text-emerald-200 border border-emerald-300/30'
                        : 'bg-amber-400/20 text-amber-200 border border-amber-300/30'
                    }`}>
                      {profile.verification_status === 'verified' ? 'Verified Volunteer' : `Status: ${profile.verification_status}`}
                    </span>
                  </div>
                  <h2 className="mt-2 text-2xl font-black tracking-tight">Welcome, {profile.display_name}</h2>
                  <p className="mt-0.5 text-xs text-purple-100/90">
                    Volunteer ID: <span className="font-mono font-bold text-white">{profile.volunteer_code}</span>
                    {profile.city || profile.state ? ` · ${[profile.city, profile.state].filter(Boolean).join(', ')}` : ''}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => setActiveTab('id_card')}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-white text-[#240B52] px-4 py-2 text-xs font-extrabold shadow-sm hover:bg-purple-50 transition"
                  >
                    <IdCard className="h-4 w-4" /> Digital ID Card
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab('assignments')}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 px-4 py-2 text-xs font-extrabold shadow-sm transition"
                  >
                    <Clock className="h-4 w-4" /> Log Hours
                  </button>
                </div>
              </div>
            </div>

            {/* Summary Strip */}
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4 print:hidden">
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
                <p className="mt-0.5 text-xs text-slate-500">Synced with Super Admin</p>
              </div>
              <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs">
                <p className="text-xs font-bold text-slate-500">Issued Certificates</p>
                <p className="mt-1 text-2xl font-black text-[#5B21B6]">{certificates.length}</p>
                <p className="mt-0.5 text-xs text-slate-500">Verifiable online</p>
              </div>
            </div>

            {/* Tabs */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3 print:hidden">
              <div className="flex flex-wrap gap-2">
                {([
                  { id: 'overview', label: 'Overview', icon: Home },
                  { id: 'assignments', label: `Assignments (${assignments.length})`, icon: ClipboardList },
                  { id: 'id_card', label: 'Digital ID Card', icon: IdCard },
                  { id: 'certificates', label: `Certificates (${certificates.length})`, icon: Award },
                  { id: 'notifications', label: `Notifications (${notifications.filter((n) => !n.is_read).length || notifications.length})`, icon: Bell },
                  { id: 'profile', label: 'Profile & Skills', icon: UserRound },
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

            {/* OVERVIEW TAB */}
            {activeTab === 'overview' && (
              <div className="grid gap-5 lg:grid-cols-2">
                <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-3">
                  <h3 className="text-sm font-extrabold text-[#1E1B4B] flex items-center gap-2">
                    <ShieldCheck className="h-4 w-4 text-emerald-600" /> Verification &amp; Registration Fee Status
                  </h3>
                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-2 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-slate-600">Account Verification</span>
                      <span className={`rounded-full px-2.5 py-0.5 font-bold uppercase ${
                        profile.verification_status === 'verified' ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'
                      }`}>
                        {profile.verification_status}
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-slate-600">Registration Payment (₹{effectiveFeeInr})</span>
                      <span className={`rounded-full px-2.5 py-0.5 font-bold uppercase ${
                        paymentInfo?.status === 'verified'
                          ? 'bg-emerald-100 text-emerald-800'
                          : paymentInfo
                            ? 'bg-amber-100 text-amber-800'
                            : 'bg-slate-200 text-slate-700'
                      }`}>
                        {paymentInfo ? paymentInfo.status.replace('_', ' ') : 'Not Recorded'}
                      </span>
                    </div>
                    {paymentInfo && (
                      <div className="pt-1 border-t border-slate-200 text-[11px] text-slate-500 flex flex-wrap justify-between gap-2">
                        <span>Ref: <strong className="font-mono text-slate-700">{paymentInfo.donation_code}</strong></span>
                        <span>UTR: <strong className="font-mono text-slate-700">{paymentInfo.utr_number}</strong></span>
                      </div>
                    )}
                  </div>
                  <p className="text-xs text-slate-500">
                    {hideEltnoyBranding
                      ? 'Your profile, logged hours, and certificates are centrally synced with your NGO Admin.'
                      : 'Your profile, logged hours, and certificates are centrally synced with your NGO Admin and ELTNOY Super Admin.'}
                  </p>
                </div>

                <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-extrabold text-[#1E1B4B]">Recent Assignments</h3>
                    <button type="button" onClick={() => setActiveTab('assignments')} className="text-xs font-bold text-[#5B21B6] hover:underline">
                      Manage All →
                    </button>
                  </div>
                  {assignments.length === 0 ? (
                    <p className="rounded-xl border border-dashed border-slate-200 bg-slate-50 p-4 text-xs text-slate-500">
                      No projects assigned yet. Once your NGO or Super Admin assigns a field project, it will appear here.
                    </p>
                  ) : (
                    <div className="space-y-2.5">
                      {assignments.slice(0, 3).map((a) => (
                        <div key={a.id} className="rounded-xl border border-slate-100 bg-slate-50 p-3 flex items-center justify-between gap-2">
                          <div>
                            <p className="text-xs font-extrabold text-[#1E1B4B]">{a.project_title}</p>
                            <p className="text-[11px] text-slate-500">{a.role_title} · {a.hours_logged} hrs logged</p>
                          </div>
                          <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-[10px] font-bold uppercase text-emerald-800">{a.status}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* DIGITAL ID CARD TAB (Front & Back with Role, Work Area, Status, Validity) */}
            {activeTab === 'id_card' && (
              <div className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-xs">
                <NgoVolunteerDocuments
                  view="idcard"
                  onPhotoUpload={handleVolunteerPhotoUpload}
                  volunteer={{
                    volunteerCode: profile.volunteer_code,
                    fullName: profile.display_name || 'Volunteer',
                    dateOfBirth: profile.date_of_birth,
                    joinedAt: profile.created_at || new Date().toISOString(),
                    roleTitle: assignments[0]?.role_title || profile.occupation || 'Field & Program Volunteer',
                    volunteerType: assignments[0]?.role_title || 'Program Volunteer',
                    workArea: profile.preferred_location || [profile.city, profile.state].filter(Boolean).join(', ') || 'India',
                    status: profile.verification_status === 'rejected' ? 'Inactive' : 'Active',
                    totalHours,
                    photoDataUrl: volunteerPhoto,
                    email: profile.contact_email || profile.login_id,
                  }}
                  org={{
                    orgName: profile.institute_name || orgName || 'Registered NGO',
                    logoSrc: profile.institute_logo_url || '/assets/grow-india-logo.svg',
                    registrationNumber: profile.institute_registration_number || '',
                    tagline: profile.institute_tagline || 'Education | Empowerment | Equality | Opportunity',
                    contactEmail: profile.institute_email || '',
                    contactPhone: profile.institute_phone || '',
                    address: profile.institute_address || [profile.city, profile.state, 'India'].filter(Boolean).join(', '),
                    website: profile.institute_website || '',
                    managerName: profile.institute_manager_name || profile.institute_name || orgName || 'Manager',
                    managerDesignation: profile.institute_manager_designation || 'Manager',
                    siteSlug: profile.institute_slug || siteSlug || 'growindiango',
                  }}
                />
              </div>
            )}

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
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-base font-extrabold text-[#1E1B4B]">Assigned Projects &amp; Field Activity Log</h2>
                  <span className="rounded-full bg-emerald-50 px-3 py-1 text-xs font-bold text-emerald-800">
                    Total Logged: {totalHours} hrs
                  </span>
                </div>
                {assignments.length === 0 ? (
                  <p className="rounded-xl border border-dashed border-slate-200 bg-slate-50 p-6 text-center text-sm text-slate-500">
                    No projects assigned yet. Once verified by your organization, assignments will appear here.
                  </p>
                ) : (
                  <div className="grid gap-4 md:grid-cols-2">
                    {assignments.map((a) => {
                      const isEditing = editingAssignmentId === a.id;
                      return (
                        <article key={a.id} className="rounded-xl border border-slate-200 p-4 space-y-3">
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <h3 className="text-sm font-extrabold text-[#1E1B4B]">{a.project_title}</h3>
                              <p className="text-xs font-semibold text-[#5B21B6]">{a.role_title}</p>
                            </div>
                            <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-bold capitalize text-emerald-800">{a.status.replace('_', ' ')}</span>
                          </div>
                          <div className="flex flex-wrap gap-3 text-xs text-slate-600">
                            {a.location && <span className="inline-flex items-center gap-1"><MapPin className="h-3.5 w-3.5 text-slate-400" />{a.location}</span>}
                            <span className="inline-flex items-center gap-1 font-semibold text-emerald-700"><Clock className="h-3.5 w-3.5" />{a.hours_logged} hrs logged</span>
                            <span className="inline-flex items-center gap-1"><CalendarDays className="h-3.5 w-3.5 text-slate-400" />{new Date(a.created_at).toLocaleDateString('en-IN')}</span>
                          </div>
                          {a.activity_notes && !isEditing && (
                            <p className="rounded-lg bg-slate-50 p-2.5 text-xs text-slate-700">{a.activity_notes}</p>
                          )}

                          {isEditing ? (
                            <div className="space-y-2.5 rounded-xl border border-purple-200 bg-purple-50/40 p-3">
                              <div className="grid grid-cols-2 gap-2">
                                <label className="text-[11px] font-bold text-slate-700">
                                  Total Hours
                                  <input
                                    type="number"
                                    min={0}
                                    max={500}
                                    step="0.5"
                                    value={logHoursInput}
                                    onChange={(e) => setLogHoursInput(e.target.value)}
                                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                                  />
                                </label>
                                <label className="text-[11px] font-bold text-slate-700">
                                  Status
                                  <select
                                    value={logStatusInput}
                                    onChange={(e) => setLogStatusInput(e.target.value as 'assigned' | 'in_progress' | 'completed')}
                                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                                  >
                                    <option value="assigned">Assigned</option>
                                    <option value="in_progress">In Progress</option>
                                    <option value="completed">Completed</option>
                                  </select>
                                </label>
                              </div>
                              <label className="block text-[11px] font-bold text-slate-700">
                                Field Activity Notes
                                <textarea
                                  rows={2}
                                  value={logNotesInput}
                                  onChange={(e) => setLogNotesInput(e.target.value)}
                                  placeholder="Share what work was completed..."
                                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-normal"
                                />
                              </label>
                              <div className="flex items-center gap-2">
                                <button
                                  type="button"
                                  disabled={savingLogId === a.id}
                                  onClick={() => void handleSaveAssignmentLog(a.id)}
                                  className="rounded-lg bg-[#15803D] px-3 py-1.5 text-xs font-bold text-white hover:bg-[#166534] disabled:opacity-60"
                                >
                                  {savingLogId === a.id ? 'Saving…' : 'Save Log'}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setEditingAssignmentId(null)}
                                  className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700"
                                >
                                  Cancel
                                </button>
                              </div>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => {
                                setEditingAssignmentId(a.id);
                                setLogHoursInput(String(a.hours_logged ?? 0));
                                setLogStatusInput((a.status === 'completed' || a.status === 'in_progress' ? a.status : 'in_progress'));
                                setLogNotesInput(a.activity_notes || '');
                              }}
                              className="inline-flex items-center gap-1.5 rounded-lg border border-purple-200 bg-purple-50 px-3 py-1.5 text-xs font-bold text-[#5B21B6] hover:bg-purple-100"
                            >
                              <Clock className="h-3.5 w-3.5" /> Update Hours &amp; Notes
                            </button>
                          )}
                        </article>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {/* CERTIFICATES TAB (Auto Official Volunteer Certificate + Admin-Issued Certificates) */}
            {activeTab === 'certificates' && (
              <div className="space-y-6 rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-xs">
                <NgoVolunteerDocuments
                  view="certificate"
                  onPhotoUpload={handleVolunteerPhotoUpload}
                  volunteer={{
                    volunteerCode: profile.volunteer_code,
                    fullName: profile.display_name || 'Volunteer',
                    dateOfBirth: profile.date_of_birth,
                    joinedAt: profile.created_at || new Date().toISOString(),
                    roleTitle: assignments[0]?.role_title || profile.occupation || 'Field & Program Volunteer',
                    volunteerType: assignments[0]?.role_title || 'Program Volunteer',
                    workArea: profile.preferred_location || [profile.city, profile.state].filter(Boolean).join(', ') || 'India',
                    status: profile.verification_status === 'rejected' ? 'Inactive' : 'Active',
                    totalHours,
                    photoDataUrl: volunteerPhoto,
                    email: profile.contact_email || profile.login_id,
                  }}
                  org={{
                    orgName: profile.institute_name || orgName || 'Registered NGO',
                    logoSrc: profile.institute_logo_url || '/assets/grow-india-logo.svg',
                    registrationNumber: profile.institute_registration_number || '',
                    tagline: profile.institute_tagline || 'Education | Empowerment | Equality | Opportunity',
                    contactEmail: profile.institute_email || '',
                    contactPhone: profile.institute_phone || '',
                    address: profile.institute_address || [profile.city, profile.state, 'India'].filter(Boolean).join(', '),
                    website: profile.institute_website || '',
                    managerName: profile.institute_manager_name || profile.institute_name || orgName || 'Manager',
                    managerDesignation: profile.institute_manager_designation || 'Manager',
                    siteSlug: profile.institute_slug || siteSlug || 'growindiango',
                  }}
                />

                {certificates.length > 0 && (
                  <div className="border-t border-slate-200 pt-5 space-y-3">
                    <h3 className="text-sm font-extrabold text-[#1E1B4B]">Additional Program / Appreciation Certificates ({certificates.length})</h3>
                    <div className="grid gap-3 md:grid-cols-2">
                      {certificates.map((c) => (
                        <article key={c.id} className="rounded-xl border border-purple-200 bg-purple-50/40 p-4 space-y-2">
                          <div className="flex items-center gap-2 text-xs font-bold uppercase text-[#5B21B6]">
                            <ShieldCheck className="h-4 w-4 text-[#15803D]" /> {c.certificate_type} Certificate
                          </div>
                          <h4 className="text-base font-black text-[#1E1B4B]">{c.title}</h4>
                          <p className="font-mono text-xs font-bold text-slate-700">Code: {c.certificate_code}</p>
                          <div className="flex items-center justify-between pt-1">
                            <p className="text-xs text-slate-500">Issued {new Date(c.issued_at).toLocaleDateString('en-IN')}</p>
                            <a
                              href={`/verify-certificate?code=${encodeURIComponent(c.certificate_code)}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 text-xs font-bold text-[#087A35] hover:underline"
                            >
                              Verify Online <ExternalLink className="h-3.5 w-3.5" />
                            </a>
                          </div>
                        </article>
                      ))}
                    </div>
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
                      <li
                        key={n.id}
                        className={`rounded-xl border p-4 flex items-start justify-between gap-3 ${
                          n.is_read ? 'border-slate-200 bg-white' : 'border-purple-200 bg-purple-50/50'
                        }`}
                      >
                        <div>
                          <p className="text-sm font-extrabold text-[#1E1B4B]">{n.title}</p>
                          <p className="mt-1 text-xs text-slate-600">{n.body}</p>
                          <p className="mt-1 text-[11px] text-slate-400">{new Date(n.created_at).toLocaleString('en-IN')}</p>
                        </div>
                        {!n.is_read && (
                          <button
                            type="button"
                            onClick={() => void handleMarkNotificationRead(n.id)}
                            className="shrink-0 rounded-lg border border-purple-200 bg-white px-2.5 py-1 text-[11px] font-bold text-[#5B21B6] hover:bg-purple-50"
                          >
                            Mark Read
                          </button>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}
          </div>
        )}
      </div>
  );

  if (embedded) {
    return (
      <div className="space-y-5">
        <div className="flex items-center justify-between">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-4 py-1.5 text-xs font-extrabold text-[#0B2545] shadow-2xs transition hover:border-[#087A35] hover:text-[#087A35]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Back to Volunteer Program</span>
          </button>
          {profile && !submittedVolunteer && (
            <button
              type="button"
              onClick={() => void handleLogout()}
              disabled={busy}
              className="inline-flex items-center gap-1.5 rounded-full bg-rose-600 px-3.5 py-1.5 text-xs font-bold text-white hover:bg-rose-700"
            >
              <LogOut className="h-3.5 w-3.5" /> Sign Out
            </button>
          )}
        </div>
        {innerBody}
      </div>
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
              <p className="text-[11px] text-purple-200">
                {hideEltnoyBranding
                  ? 'Dedicated NGO Volunteer Workspace'
                  : 'Dedicated NGO Volunteer Workspace · Powered by ELTNOY Technology'}
              </p>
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
            {profile && !submittedVolunteer && (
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

      {innerBody}
    </main>
  );
};
