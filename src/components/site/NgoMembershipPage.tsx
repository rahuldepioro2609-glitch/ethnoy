import React, { useEffect, useState } from 'react';
import { NgoForgotPasswordModal } from '../ngo/NgoForgotPasswordModal';
import {
  Award,
  Camera,
  CheckCircle2,
  CreditCard,
  Download,
  KeyRound,
  Loader2,
  LogIn,
  LogOut,
  MapPin,
  QrCode,
  RefreshCw,
  Save,
  Search,
  ShieldCheck,
  Upload,
  User,
  UserPlus,
  Users,
  XCircle,
} from 'lucide-react';
import {
  MAX_MEMBER_DOC_BYTES,
  NGO_MEMBERSHIP_CATEGORIES,
  NGO_QUALIFICATION_OPTIONS,
  computeMembershipValidity,
  formatMembershipDate,
  getMembershipCategory,
  getRequiredQualificationDocs,
  type NgoMemberRecord,
  type NgoMembershipCategoryId,
  type QualificationDocEntry,
} from '../../utils/ngoMembership';
import { openNgoRazorpayCheckout, type NgoRazorpayConfig } from '../../utils/razorpayCheckout';
import { NgoMemberDocuments, type NgoOrgPrintMeta } from './NgoMemberDocuments';
import { downloadMembershipFormPdf } from '../../utils/ngoMemberPdf';

interface NgoMembershipPageProps {
  mode: 'register' | 'verify' | 'portal';
  initialSearchCode?: string;
  org: NgoOrgPrintMeta;
  customFeeInr?: number;
  razorpayConfig?: NgoRazorpayConfig;
}

type DashboardTab = 'documents' | 'profile' | 'photo' | 'password' | 'renew';

export const NgoMembershipPage: React.FC<NgoMembershipPageProps> = ({
  mode,
  initialSearchCode = '',
  org,
  customFeeInr,
  razorpayConfig,
}) => {
  const [activeTab, setActiveTab] = useState<'register' | 'verify' | 'portal'>(mode);

  // Registration Form Details State
  const [selectedCategory, setSelectedCategory] = useState<NgoMembershipCategoryId>('general');
  const [applicantName, setApplicantName] = useState('');
  const [fatherName, setFatherName] = useState('');
  const [gender, setGender] = useState('Male');
  const [dateOfBirth, setDateOfBirth] = useState('');
  const [bloodGroup, setBloodGroup] = useState('');
  const [mobile, setMobile] = useState('');
  const [email, setEmail] = useState('');
  const [occupation, setOccupation] = useState('');
  const [qualification, setQualification] = useState('');
  const [qualificationDocs, setQualificationDocs] = useState<Record<string, QualificationDocEntry>>({});
  const [address, setAddress] = useState('');
  const [city, setCity] = useState('');
  const [stateName, setStateName] = useState('');
  const [pinCode, setPinCode] = useState('');
  const [paymentMode, setPaymentMode] = useState('UPI / QR');
  const [utrNumber, setUtrNumber] = useState('');
  const [razorpayBusy, setRazorpayBusy] = useState(false);
  const [razorpayRegVerifiedId, setRazorpayRegVerifiedId] = useState<string | null>(null);
  const [razorpayRenewVerifiedId, setRazorpayRenewVerifiedId] = useState<string | null>(null);
  const [photoDataUrl, setPhotoDataUrl] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [declarationAccepted, setDeclarationAccepted] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [createdMember, setCreatedMember] = useState<NgoMemberRecord | null>(null);
  const [showCreatedIdCard, setShowCreatedIdCard] = useState(false);

  // Verification / Search state
  const [searchCode, setSearchCode] = useState(initialSearchCode);
  const [verifying, setVerifying] = useState(false);
  const [verifyError, setVerifyError] = useState('');
  const [verifiedMember, setVerifiedMember] = useState<NgoMemberRecord | null>(null);

  // Member Login & Dashboard state
  const [portalLoading, setPortalLoading] = useState(false);
  const [loggedInMember, setLoggedInMember] = useState<NgoMemberRecord | null>(null);
  const [dashboardTab, setDashboardTab] = useState<DashboardTab>(() => {
    if (typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('renew') === '1') {
      return 'renew';
    }
    return 'documents';
  });
  const [renewCategory, setRenewCategory] = useState<NgoMembershipCategoryId>('general');
  const [renewUtr, setRenewUtr] = useState('');
  const [renewing, setRenewing] = useState(false);
  const [renewMsg, setRenewMsg] = useState('');
  const [renewErr, setRenewErr] = useState('');
  const [loginIdentifier, setLoginIdentifier] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [forgotPasswordOpen, setForgotPasswordOpen] = useState(false);
  const [loginSubmitting, setLoginSubmitting] = useState(false);
  const [loginError, setLoginError] = useState('');
  const [formPdfBusy, setFormPdfBusy] = useState(false);

  // Dashboard Edit Profile state
  const [profileForm, setProfileForm] = useState({
    applicantName: '',
    fatherName: '',
    gender: 'Male',
    dateOfBirth: '',
    bloodGroup: '',
    mobile: '',
    email: '',
    occupation: '',
    qualification: '',
    address: '',
    city: '',
    state: '',
    pinCode: '',
  });
  const [profileSaving, setProfileSaving] = useState(false);
  const [profileMsg, setProfileMsg] = useState('');
  const [profileErr, setProfileErr] = useState('');

  // Dashboard Photo Update state
  const [pendingPhoto, setPendingPhoto] = useState('');
  const [photoSaving, setPhotoSaving] = useState(false);
  const [photoMsg, setPhotoMsg] = useState('');
  const [photoErr, setPhotoErr] = useState('');

  // Dashboard Change Password state
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [passwordSaving, setPasswordSaving] = useState(false);
  const [passwordMsg, setPasswordMsg] = useState('');
  const [passwordErr, setPasswordErr] = useState('');

  useEffect(() => {
    setActiveTab(mode);
  }, [mode]);

  const syncProfileForm = (member: NgoMemberRecord) => {
    setProfileForm({
      applicantName: member.applicantName || '',
      fatherName: member.fatherName || '',
      gender: member.gender || 'Male',
      dateOfBirth: member.dateOfBirth || '',
      bloodGroup: member.bloodGroup || '',
      mobile: member.mobile || '',
      email: member.email || '',
      occupation: member.occupation || '',
      qualification: member.qualification || '',
      address: member.address || '',
      city: member.city || '',
      state: member.state || '',
      pinCode: member.pinCode || '',
    });
    setPendingPhoto(member.photoDataUrl || '');
    setRenewCategory(member.category);
  };

  useEffect(() => {
    if (activeTab !== 'portal' || loggedInMember) return;
    let active = true;
    setPortalLoading(true);
    fetch('/api/ngo/member/me', { credentials: 'include' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { member?: NgoMemberRecord } | null) => {
        if (!active || !data?.member) return;
        setLoggedInMember(data.member);
        syncProfileForm(data.member);
      })
      .catch(() => undefined)
      .finally(() => {
        if (active) setPortalLoading(false);
      });
    return () => {
      active = false;
    };
  }, [activeTab, loggedInMember]);

  const runVerifyLookup = async (codeToSearch: string) => {
    const cleaned = codeToSearch.trim();
    if (!cleaned) {
      setVerifyError('Please enter a Membership No. (e.g., GI-M000001).');
      return;
    }
    setVerifying(true);
    setVerifyError('');
    setVerifiedMember(null);
    try {
      const res = await fetch(
        `/api/ngo/${encodeURIComponent(org.siteSlug || '')}/memberships/verify?code=${encodeURIComponent(cleaned)}`,
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.member) {
        throw new Error(data.error || `No member found with Membership No. "${cleaned}".`);
      }
      setVerifiedMember(data.member as NgoMemberRecord);
    } catch (err) {
      setVerifyError(err instanceof Error ? err.message : 'Verification failed. Please try again.');
    } finally {
      setVerifying(false);
    }
  };

  useEffect(() => {
    if (initialSearchCode && initialSearchCode.trim()) {
      setSearchCode(initialSearchCode.trim());
      setActiveTab('verify');
      void runVerifyLookup(initialSearchCode.trim());
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialSearchCode, org.siteSlug]);

  const effectiveCategoryFee = (cat: { feeInr: number }) =>
    typeof customFeeInr === 'number' && Number.isFinite(customFeeInr) && customFeeInr >= 0 && cat.feeInr > 0
      ? Math.round(customFeeInr)
      : cat.feeInr;
  const baseCategoryConfig = getMembershipCategory(selectedCategory);
  const activeCategoryConfig = { ...baseCategoryConfig, feeInr: effectiveCategoryFee(baseCategoryConfig) };
  const activeTheme = activeCategoryConfig.cardTheme;
  const previewValidity = computeMembershipValidity(selectedCategory, new Date());

  const requiredQualificationDocs = getRequiredQualificationDocs(qualification);

  const handleQualificationChange = (nextQual: string) => {
    setQualification(nextQual);
    const allowedKeys = new Set(getRequiredQualificationDocs(nextQual).map((d) => d.key));
    setQualificationDocs((prev) => {
      const next: Record<string, QualificationDocEntry> = {};
      for (const [k, v] of Object.entries(prev)) {
        if (allowedKeys.has(k)) next[k] = v;
      }
      return next;
    });
  };

  const handleQualificationDocUpload = (docKey: string, docLabel: string, e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const isValidType = file.type.startsWith('image/') || file.type === 'application/pdf';
    if (!isValidType) {
      setSubmitError(`${docLabel}: sirf JPG, PNG ya PDF file upload karein.`);
      e.target.value = '';
      return;
    }
    if (file.size > MAX_MEMBER_DOC_BYTES) {
      setSubmitError(`${docLabel} ka size 200 KB se kam hona chahiye (current: ${Math.ceil(file.size / 1024)} KB).`);
      e.target.value = '';
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setQualificationDocs((prev) => ({
          ...prev,
          [docKey]: {
            docKey,
            docLabel,
            fileName: file.name,
            mimeType: file.type,
            sizeBytes: file.size,
            dataUrl: reader.result as string,
          },
        }));
        setSubmitError('');
      }
    };
    reader.readAsDataURL(file);
  };

  const handlePhotoUpload = (e: React.ChangeEvent<HTMLInputElement>, target: 'register' | 'dashboard') => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      if (target === 'register') setSubmitError('Please upload a valid JPG or PNG photo.');
      else setPhotoErr('Please upload a valid JPG or PNG photo.');
      return;
    }
    if (file.size > MAX_MEMBER_DOC_BYTES) {
      if (target === 'register') setSubmitError(`Passport photo 200 KB ke andar hona chahiye (current: ${Math.ceil(file.size / 1024)} KB).`);
      else setPhotoErr(`Passport photo 200 KB ke andar hona chahiye (current: ${Math.ceil(file.size / 1024)} KB).`);
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        if (target === 'register') {
          setPhotoDataUrl(reader.result);
          setSubmitError('');
        } else {
          setPendingPhoto(reader.result);
          setPhotoErr('');
          setPhotoMsg('');
        }
      }
    };
    reader.readAsDataURL(file);
  };

  const handleRegisterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError('');
    if (!applicantName.trim() || !mobile.trim() || !email.trim()) {
      setSubmitError('Please fill in Full Name, Mobile Number, and Email Address.');
      return;
    }
    if (!qualification.trim()) {
      setSubmitError('Please select your Highest Qualification.');
      return;
    }
    const missingDocs = requiredQualificationDocs.filter((req) => !qualificationDocs[req.key]);
    if (missingDocs.length > 0) {
      setSubmitError(`Please upload required document(s) (max 200 KB each): ${missingDocs.map((d) => d.label).join(', ')}.`);
      return;
    }
    if (regPassword.trim() && regPassword.trim().length < 6) {
      setSubmitError('Login password must be at least 6 characters.');
      return;
    }
    if (razorpayConfig?.enabled && activeCategoryConfig.feeInr > 0 && !razorpayRegVerifiedId) {
      setSubmitError(`Please complete the ₹${activeCategoryConfig.feeInr.toLocaleString('en-IN')} payment via Razorpay before submitting.`);
      return;
    }
    if (!declarationAccepted) {
      setSubmitError('Please accept the membership declaration before submitting.');
      return;
    }
    setSubmitting(true);
    try {
      const res = await fetch(`/api/ngo/${encodeURIComponent(org.siteSlug || '')}/memberships`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          applicantName: applicantName.trim(),
          category: selectedCategory,
          fatherName: fatherName.trim(),
          gender,
          bloodGroup: bloodGroup.trim(),
          occupation: occupation.trim(),
          qualification: qualification.trim(),
          qualificationDocuments: Object.values(qualificationDocs),
          mobile: mobile.trim(),
          email: email.trim(),
          dateOfBirth: dateOfBirth.trim(),
          city: city.trim(),
          state: stateName.trim(),
          pinCode: pinCode.trim(),
          address: address.trim(),
          paymentMode: activeCategoryConfig.feeInr === 0 ? 'Free' : razorpayConfig?.enabled ? 'Razorpay Online' : paymentMode,
          utrNumber: activeCategoryConfig.feeInr === 0 ? '' : (razorpayRegVerifiedId || utrNumber.trim()),
          photoDataUrl,
          password: regPassword.trim(),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.member) {
        throw new Error(data.error || 'Could not complete membership registration.');
      }
      const member = data.member as NgoMemberRecord;
      setCreatedMember(member);
      setLoggedInMember(member);
      syncProfileForm(member);
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Registration failed. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleMemberLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError('');
    if (!loginIdentifier.trim() || !loginPassword) {
      setLoginError('Please enter your Membership No. / Email / Mobile and Password.');
      return;
    }
    setLoginSubmitting(true);
    try {
      const res = await fetch(`/api/ngo/${encodeURIComponent(org.siteSlug || '')}/member/login`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          identifier: loginIdentifier.trim(),
          password: loginPassword,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.member) {
        throw new Error(data.error || 'Invalid credentials. Please try again.');
      }
      const member = data.member as NgoMemberRecord;
      setLoggedInMember(member);
      syncProfileForm(member);
      setDashboardTab('documents');
      setLoginPassword('');
    } catch (err) {
      setLoginError(err instanceof Error ? err.message : 'Login failed. Please try again.');
    } finally {
      setLoginSubmitting(false);
    }
  };

  const handleMemberLogout = async () => {
    await fetch('/api/ngo/member/logout', { method: 'POST', credentials: 'include' }).catch(() => undefined);
    setLoggedInMember(null);
    setLoginPassword('');
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setProfileMsg('');
    setProfileErr('');
    setProfileSaving(true);
    try {
      const res = await fetch('/api/ngo/member/profile', {
        method: 'PATCH',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(profileForm),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.member) {
        throw new Error(data.error || 'Could not update personal details.');
      }
      setLoggedInMember(data.member as NgoMemberRecord);
      syncProfileForm(data.member as NgoMemberRecord);
      setProfileMsg('Personal information updated successfully!');
    } catch (err) {
      setProfileErr(err instanceof Error ? err.message : 'Could not update profile.');
    } finally {
      setProfileSaving(false);
    }
  };

  const handleSavePhoto = async () => {
    if (!pendingPhoto) {
      setPhotoErr('Please choose a photo first.');
      return;
    }
    setPhotoMsg('');
    setPhotoErr('');
    setPhotoSaving(true);
    try {
      const res = await fetch('/api/ngo/member/profile', {
        method: 'PATCH',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ photoDataUrl: pendingPhoto }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.member) {
        throw new Error(data.error || 'Could not update photo.');
      }
      setLoggedInMember(data.member as NgoMemberRecord);
      syncProfileForm(data.member as NgoMemberRecord);
      setPhotoMsg('Photo updated! Your Member ID Card now displays the new photo.');
    } catch (err) {
      setPhotoErr(err instanceof Error ? err.message : 'Photo update failed.');
    } finally {
      setPhotoSaving(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPasswordMsg('');
    setPasswordErr('');
    if (newPassword.length < 6) {
      setPasswordErr('New password must be at least 6 characters.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordErr('New password and Confirm password do not match.');
      return;
    }
    setPasswordSaving(true);
    try {
      const res = await fetch('/api/ngo/member/change-password', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || 'Could not update password.');
      }
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setPasswordMsg('Password changed successfully!');
    } catch (err) {
      setPasswordErr(err instanceof Error ? err.message : 'Password change failed.');
    } finally {
      setPasswordSaving(false);
    }
  };

  const handleRenewMembership = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!loggedInMember) return;
    const chosenCat = getMembershipCategory(renewCategory);
    if (chosenCat.feeInr > 0) {
      if (razorpayConfig?.enabled && !razorpayRenewVerifiedId) {
        setRenewErr(`Please complete the ₹${chosenCat.feeInr.toLocaleString('en-IN')} renewal payment via Razorpay first.`);
        return;
      }
      if (!razorpayConfig?.enabled && renewUtr.trim().length < 4) {
        setRenewErr('Please enter your UPI / Transaction Reference (UTR) number to renew.');
        return;
      }
    }
    setRenewing(true);
    setRenewErr('');
    setRenewMsg('');
    try {
      const res = await fetch('/api/ngo/member/renew', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          category: renewCategory,
          paymentMode: chosenCat.feeInr === 0 ? 'Free' : razorpayConfig?.enabled ? 'Razorpay Online' : 'UPI / Online',
          utrNumber: razorpayRenewVerifiedId || renewUtr.trim(),
        }),
      });
      const data = (await res.json().catch(() => ({}))) as { member?: NgoMemberRecord; message?: string; error?: string };
      if (!res.ok || !data.member) throw new Error(data.error || 'Renewal failed.');
      setLoggedInMember(data.member);
      syncProfileForm(data.member);
      setRenewUtr('');
      setRazorpayRenewVerifiedId('');
      setRenewMsg(data.message || 'Membership renewed! Your Certificate & ID Card validity date has been extended.');
    } catch (err) {
      setRenewErr(err instanceof Error ? err.message : 'Renewal failed.');
    } finally {
      setRenewing(false);
    }
  };

  const portalTheme = loggedInMember
    ? getMembershipCategory(loggedInMember.category).cardTheme
    : activeTheme;

  return (
    <div className="space-y-6 pb-12">
      {/* Top Banner */}
      <div
        className="rounded-2xl px-6 py-7 text-white shadow-md transition-all"
        style={{
          background:
            activeTab === 'register'
              ? activeTheme.headerGradient
              : activeTab === 'portal' && loggedInMember
                ? portalTheme.headerGradient
                : 'linear-gradient(90deg, #0B2545 0%, #0D5229 55%, #087A35 100%)',
        }}
      >
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/15 text-xs font-bold text-amber-200 border border-white/20">
              <Award className="w-3.5 h-3.5" /> Official NGO Membership &amp; Member Portal
            </span>
            <h1 className="text-2xl sm:text-3xl font-black mt-2">
              {activeTab === 'verify'
                ? 'Verify Member ID & Certificate'
                : activeTab === 'portal'
                  ? loggedInMember
                    ? 'Member Dashboard'
                    : 'Member Login & Dashboard'
                  : 'Become a Registered Member'}
            </h1>
            <p className="text-xs sm:text-sm text-white/90 mt-1 max-w-2xl">
              7 Membership Categories with automatic payment-based ID Card &amp; Certificate border colours, dedicated Member Login Dashboard, Certificate Download/Print, Profile &amp; Photo Update, and Password Management.
            </p>
          </div>

          <div className="inline-flex flex-wrap rounded-xl bg-white/10 p-1 border border-white/20 shrink-0 self-start gap-1">
            <button
              type="button"
              onClick={() => setActiveTab('register')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-extrabold transition-colors ${
                activeTab === 'register'
                  ? 'bg-white text-[#0B2545] shadow-sm'
                  : 'text-white hover:bg-white/10'
              }`}
            >
              <UserPlus className="w-3.5 h-3.5" /> Become a Member
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('portal')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-extrabold transition-colors ${
                activeTab === 'portal'
                  ? 'bg-white text-[#0B2545] shadow-sm'
                  : 'text-white hover:bg-white/10'
              }`}
            >
              <LogIn className="w-3.5 h-3.5" /> Member Login
            </button>
            {(mode === 'verify' || activeTab === 'verify' || Boolean(createdMember) || Boolean(loggedInMember)) && (
              <button
                type="button"
                onClick={() => setActiveTab('verify')}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-extrabold transition-colors ${
                  activeTab === 'verify'
                    ? 'bg-white text-[#0B2545] shadow-sm'
                    : 'text-white hover:bg-white/10'
                }`}
              >
                <QrCode className="w-3.5 h-3.5" /> Verify ID
              </button>
            )}
          </div>
        </div>
      </div>

      {/* TAB 1: MEMBER REGISTRATION & 7 CATEGORIES */}
      {activeTab === 'register' && (
        <div className="space-y-6">
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <h2 className="text-lg font-extrabold text-[#0B2545]">
                Membership Categories (Payment-Based ID Card &amp; Certificate Border Colour)
              </h2>
              <span className="text-xs font-semibold text-slate-600">
                Select any plan — border colour &amp; validity update automatically
              </span>
            </div>

            <div className="grid sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-7 gap-3">
              {NGO_MEMBERSHIP_CATEGORIES.map((cat) => {
                const isSelected = selectedCategory === cat.id;
                const t = cat.cardTheme;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => {
                      setSelectedCategory(cat.id);
                      setCreatedMember(null);
                    }}
                    className="text-left rounded-2xl p-3.5 transition-all flex flex-col justify-between bg-white hover:shadow-md"
                    style={{
                      border: isSelected ? `3px solid ${t.outerBorder}` : `2px solid ${t.innerBorder}`,
                      backgroundColor: isSelected ? t.softBg : '#FFFFFF',
                      boxShadow: isSelected ? `0 8px 20px -6px ${t.outerBorder}40` : undefined,
                    }}
                  >
                    <div>
                      <div className="flex items-center justify-between gap-1.5">
                        <span
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-extrabold"
                          style={{ backgroundColor: t.pillBg, color: t.pillText }}
                        >
                          {cat.validityLabel}
                        </span>
                        {isSelected && <CheckCircle2 className="w-4 h-4 shrink-0" style={{ color: t.outerBorder }} />}
                      </div>
                      <h3 className="text-sm font-black text-[#0B2545] mt-2 leading-snug">{cat.label}</h3>
                      <p className="text-[11px] font-bold mt-1 flex items-center gap-1.5" style={{ color: t.accentText }}>
                        <span
                          className="w-3 h-3 rounded-full inline-block shrink-0 border border-black/15"
                          style={{ backgroundColor: t.dotHex }}
                        />
                        {t.colorLabel} ({t.colorLabelHi})
                      </p>
                    </div>
                    <div className="mt-3 pt-2 border-t border-slate-200/80 flex items-baseline justify-between">
                      <span className="text-base font-black" style={{ color: t.accentText }}>
                        {effectiveCategoryFee(cat) === 0 ? 'निःशुल्क' : `₹${effectiveCategoryFee(cat).toLocaleString('en-IN')}`}
                      </span>
                      <span className="text-[10px] font-bold text-slate-500">
                        {effectiveCategoryFee(cat) === 0 ? 'Free' : cat.isLifetime ? 'One-Time' : 'Fee'}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {createdMember ? (
            <div className="space-y-5">
              <div
                className="rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3"
                style={{
                  border: `2px solid ${activeTheme.outerBorder}`,
                  backgroundColor: activeTheme.softBg,
                }}
              >
                <div className="flex items-center gap-3">
                  <CheckCircle2 className="w-8 h-8 shrink-0" style={{ color: activeTheme.outerBorder }} />
                  <div>
                    <p className="text-sm font-black text-[#0B2545]">
                      Membership Activated! Membership No.:{' '}
                      <span className="font-mono" style={{ color: activeTheme.accentText }}>
                        {createdMember.membershipCode}
                      </span>
                    </p>
                    <p className="text-xs text-slate-700">
                      Issue Date: <strong>{formatMembershipDate(createdMember.issuedAt)}</strong> &nbsp;|&nbsp; Valid Upto:{' '}
                      <strong>{createdMember.isLifetime ? 'Lifetime' : formatMembershipDate(createdMember.expiresAt)}</strong> &nbsp;|&nbsp; Tier:{' '}
                      <strong>{createdMember.categoryLabel} ({activeTheme.colorLabel})</strong>
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => setShowCreatedIdCard((v) => !v)}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-extrabold shadow-xs"
                    style={{ backgroundColor: activeTheme.pillBg, color: activeTheme.pillText }}
                  >
                    <CreditCard className="w-3.5 h-3.5" />
                    {showCreatedIdCard ? 'Hide Member ID Card & Certificate' : 'View / Download Member ID Card & Certificate'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab('portal')}
                    className="px-4 py-2 rounded-xl bg-white border border-slate-300 text-xs font-extrabold text-[#0B2545] hover:bg-slate-50"
                  >
                    Open Member Dashboard →
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setCreatedMember(null);
                      setShowCreatedIdCard(false);
                    }}
                    className="px-4 py-2 rounded-xl bg-white border border-slate-300 text-xs font-extrabold text-[#0B2545] hover:bg-slate-50"
                  >
                    Register Another Member
                  </button>
                </div>
              </div>

              {showCreatedIdCard && (
                <NgoMemberDocuments member={createdMember} org={org} defaultView="both" />
              )}
            </div>
          ) : (
            <div
              className="bg-white rounded-2xl shadow-sm overflow-hidden transition-all"
              style={{ border: `2.5px solid ${activeTheme.outerBorder}` }}
            >
              <div
                className="px-6 py-4 flex flex-wrap items-center justify-between gap-3"
                style={{ backgroundColor: activeTheme.softBg, borderBottom: `1px solid ${activeTheme.innerBorder}` }}
              >
                <div>
                  <h3 className="text-base font-black text-[#0B2545] flex items-center gap-2">
                    Member Registration Form — {activeCategoryConfig.label}
                    <span
                      className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-extrabold"
                      style={{ backgroundColor: activeTheme.pillBg, color: activeTheme.pillText }}
                    >
                      {activeTheme.colorLabel} ({activeTheme.colorLabelHi}) Card
                    </span>
                  </h3>
                  <p className="text-xs text-slate-700 mt-0.5">
                    Auto Issue Date: <strong>{formatMembershipDate(previewValidity.issuedAtIso)}</strong> • Auto Valid Upto:{' '}
                    <strong style={{ color: activeTheme.accentText }}>
                      {previewValidity.isLifetime ? 'Lifetime' : formatMembershipDate(previewValidity.expiresAtIso)}
                    </strong>
                  </p>
                </div>
                <span
                  className="px-3.5 py-1.5 rounded-full text-xs font-extrabold"
                  style={{ backgroundColor: activeTheme.pillBg, color: activeTheme.pillText }}
                >
                  Fee: {activeCategoryConfig.feeDisplay} • {activeCategoryConfig.validityLabel}
                </span>
              </div>

              <form onSubmit={handleRegisterSubmit} className="p-6 space-y-6">
                {submitError && (
                  <div className="rounded-xl bg-rose-50 border border-rose-200 px-4 py-3 text-xs font-semibold text-rose-700">
                    {submitError}
                  </div>
                )}

                {/* Section 1: Personal Details */}
                <div className="space-y-3">
                  <h4 className="text-xs font-black uppercase tracking-wider text-slate-500 border-b border-slate-100 pb-1.5">
                    1. Personal Details
                  </h4>
                  <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">
                        Member Full Name <span className="text-rose-600">*</span>
                      </label>
                      <input
                        type="text"
                        required
                        value={applicantName}
                        onChange={(e) => setApplicantName(e.target.value)}
                        placeholder="e.g., Mr. Jitender Ahlawat"
                        className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">
                        Father&apos;s / Husband&apos;s Name
                      </label>
                      <input
                        type="text"
                        value={fatherName}
                        onChange={(e) => setFatherName(e.target.value)}
                        placeholder="Father / Husband full name"
                        className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
                      />
                    </div>

                    <div className="grid grid-cols-2 gap-2.5">
                      <div>
                        <label className="block text-xs font-bold text-slate-700 mb-1" htmlFor="ngo-ngomembershippage-1">Gender</label>
                        <select id="ngo-ngomembershippage-1"
                          value={gender}
                          onChange={(e) => setGender(e.target.value)}
                          className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm bg-white"
                        >
                          <option value="Male">Male</option>
                          <option value="Female">Female</option>
                          <option value="Other">Other</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-xs font-bold text-slate-700 mb-1" htmlFor="ngo-ngomembershippage-2">Blood Group</label>
                        <select id="ngo-ngomembershippage-2"
                          value={bloodGroup}
                          onChange={(e) => setBloodGroup(e.target.value)}
                          className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm bg-white"
                        >
                          <option value="">Select</option>
                          <option value="A+">A+</option>
                          <option value="A-">A-</option>
                          <option value="B+">B+</option>
                          <option value="B-">B-</option>
                          <option value="O+">O+</option>
                          <option value="O-">O-</option>
                          <option value="AB+">AB+</option>
                          <option value="AB-">AB-</option>
                        </select>
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">
                        Date of Birth (for ID Card)
                      </label>
                      <input
                        type="date"
                        value={dateOfBirth}
                        onChange={(e) => setDateOfBirth(e.target.value)}
                        className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">
                        Occupation / Profession
                      </label>
                      <input
                        type="text"
                        value={occupation}
                        onChange={(e) => setOccupation(e.target.value)}
                        placeholder="e.g., Teacher, Student, Business"
                        className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">
                        Member Photo (for ID Card, max 200 KB)
                      </label>
                      <label className="flex items-center gap-2 rounded-xl border border-dashed border-slate-300 px-3.5 py-2 text-xs font-semibold text-slate-600 cursor-pointer hover:border-slate-500">
                        <Upload className="w-4 h-4" style={{ color: activeTheme.outerBorder }} />
                        <span className="truncate">{photoDataUrl ? 'Photo uploaded ✓ (≤ 200 KB)' : 'Upload JPG / PNG (Max 200 KB)'}</span>
                        <input type="file" accept="image/jpeg,image/png,image/webp" onChange={(e) => handlePhotoUpload(e, 'register')} className="hidden" />
                      </label>
                    </div>
                  </div>
                </div>

                {/* Section 2: Contact & Address Details */}
                <div className="space-y-3">
                  <h4 className="text-xs font-black uppercase tracking-wider text-slate-500 border-b border-slate-100 pb-1.5">
                    2. Contact &amp; Address Details
                  </h4>
                  <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">
                        Mobile / WhatsApp Number <span className="text-rose-600">*</span>
                      </label>
                      <input
                        type="tel"
                        required
                        value={mobile}
                        onChange={(e) => setMobile(e.target.value)}
                        placeholder="+91 98XXXXXXXX"
                        className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">
                        Email Address <span className="text-rose-600">*</span>
                      </label>
                      <input
                        type="email"
                        required
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="member@example.com"
                        className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">
                        Create Portal Login Password
                      </label>
                      <input
                        type="password"
                        value={regPassword}
                        onChange={(e) => setRegPassword(e.target.value)}
                        placeholder="Min 6 chars (or uses mobile no.)"
                        className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1" htmlFor="ngo-member-qualification">
                        Highest Qualification <span className="text-rose-600">*</span>
                      </label>
                      <select
                        id="ngo-member-qualification"
                        value={qualification}
                        onChange={(e) => handleQualificationChange(e.target.value)}
                        required
                        className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm bg-white"
                      >
                        <option value="">Select Qualification</option>
                        {NGO_QUALIFICATION_OPTIONS.map((opt) => (
                          <option key={opt} value={opt}>
                            {opt}
                          </option>
                        ))}
                      </select>
                    </div>

                    {requiredQualificationDocs.length > 0 && (
                      <div className="sm:col-span-2 lg:col-span-3 rounded-2xl border border-emerald-200 bg-emerald-50/50 p-4 space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <p className="text-xs font-black uppercase tracking-wider text-emerald-900">
                            Required Qualification Documents ({qualification})
                          </p>
                          <span className="rounded-full bg-white px-2.5 py-0.5 text-[10px] font-extrabold text-emerald-700 border border-emerald-200">
                            Har document 200 KB ke andar hona chahiye (JPG / PNG / PDF)
                          </span>
                        </div>
                        <div className="grid sm:grid-cols-2 gap-3">
                          {requiredQualificationDocs.map((req) => {
                            const uploaded = qualificationDocs[req.key];
                            return (
                              <div key={req.key} className="rounded-xl border border-slate-200 bg-white p-3">
                                <label className="block text-xs font-bold text-slate-800 mb-1.5">
                                  {req.label} <span className="text-rose-600">*</span>
                                </label>
                                <label className="flex items-center justify-between gap-2 rounded-lg border border-dashed border-emerald-300 bg-emerald-50/30 px-3 py-2 text-xs font-semibold text-slate-700 cursor-pointer hover:border-emerald-500">
                                  <span className="flex items-center gap-2 truncate">
                                    <Upload className="w-4 h-4 shrink-0 text-emerald-600" />
                                    <span className="truncate">
                                      {uploaded
                                        ? `${uploaded.fileName} (${Math.ceil(uploaded.sizeBytes / 1024)} KB) ✓`
                                        : `Upload ${req.label}`}
                                    </span>
                                  </span>
                                  <input
                                    type="file"
                                    accept="image/jpeg,image/png,image/webp,application/pdf"
                                    onChange={(e) => handleQualificationDocUpload(req.key, req.label, e)}
                                    className="hidden"
                                  />
                                </label>
                                <p className="mt-1 text-[10px] text-slate-500">{req.hint}</p>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    <div className="sm:col-span-2">
                      <label className="block text-xs font-bold text-slate-700 mb-1" htmlFor="ngo-ngomembershippage-3">Full Residential Address</label>
                      <input id="ngo-ngomembershippage-3"
                        type="text"
                        value={address}
                        onChange={(e) => setAddress(e.target.value)}
                        placeholder="House No., Street, Locality, Landmark"
                        className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1" htmlFor="ngo-ngomembershippage-4">City / District</label>
                      <input id="ngo-ngomembershippage-4"
                        type="text"
                        value={city}
                        onChange={(e) => setCity(e.target.value)}
                        placeholder="e.g., Gwalior"
                        className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1" htmlFor="ngo-ngomembershippage-5">State</label>
                      <input id="ngo-ngomembershippage-5"
                        type="text"
                        value={stateName}
                        onChange={(e) => setStateName(e.target.value)}
                        placeholder="e.g., Madhya Pradesh"
                        className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1" htmlFor="ngo-ngomembershippage-6">PIN Code</label>
                      <input id="ngo-ngomembershippage-6"
                        type="text"
                        value={pinCode}
                        onChange={(e) => setPinCode(e.target.value)}
                        placeholder="e.g., 474006"
                        className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
                      />
                    </div>
                  </div>
                </div>

                {/* Section 3: Membership Plan & Payment Details */}
                <div className="space-y-3">
                  <h4 className="text-xs font-black uppercase tracking-wider text-slate-500 border-b border-slate-100 pb-1.5 flex items-center gap-1.5">
                    <CreditCard className="w-3.5 h-3.5" /> 3. Membership Plan &amp; Payment Details
                  </h4>
                  <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">
                        Selected Category <span className="text-rose-600">*</span>
                      </label>
                      <select
                        value={selectedCategory}
                        onChange={(e) => {
                          setSelectedCategory(e.target.value as NgoMembershipCategoryId);
                          if (razorpayRegVerifiedId) {
                            setRazorpayRegVerifiedId(null);
                            setUtrNumber('');
                          }
                        }}
                        className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm bg-white font-semibold"
                      >
                        {NGO_MEMBERSHIP_CATEGORIES.map((cat) => (
                          <option key={cat.id} value={cat.id}>
                            {cat.label} — {cat.validityLabel} ({cat.feeDisplay}) [{cat.cardTheme.colorLabel}]
                          </option>
                        ))}
                      </select>
                    </div>

                    {activeCategoryConfig.feeInr > 0 ? (
                      razorpayConfig?.enabled ? (
                        <div className="sm:col-span-2 flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border-2 border-[#087A35] bg-emerald-50/70 px-4 py-3">
                          <div className="text-xs">
                            <p className="font-extrabold text-[#0B2545]">
                              {razorpayRegVerifiedId
                                ? `✓ Payment Verified via Razorpay (${razorpayRegVerifiedId})`
                                : `Pay ₹${activeCategoryConfig.feeInr.toLocaleString('en-IN')} Online via Razorpay`}
                            </p>
                            <p className="text-slate-600 mt-0.5">
                              {razorpayRegVerifiedId
                                ? 'Payment verified! Click Submit below to generate your Membership Certificate & ID Card.'
                                : 'Pay securely via UPI, Debit/Credit Card, Net Banking or Wallet.'}
                            </p>
                          </div>
                          <button
                            type="button"
                            disabled={razorpayBusy || Boolean(razorpayRegVerifiedId)}
                            onClick={async () => {
                              if (applicantName.trim().length < 2) {
                                setSubmitError('Please enter your Full Name before paying via Razorpay.');
                                return;
                              }
                              setSubmitError('');
                              setRazorpayBusy(true);
                              try {
                                const result = await openNgoRazorpayCheckout({
                                  siteSlug: org.siteSlug || '',
                                  orgName: org.orgName,
                                  amountInr: activeCategoryConfig.feeInr,
                                  purpose: `NGO Membership (${activeCategoryConfig.label})`,
                                  donorName: applicantName.trim(),
                                  email: email.trim(),
                                  mobile: mobile.trim(),
                                });
                                setPaymentMode('Razorpay Online');
                                setUtrNumber(result.paymentId);
                                setRazorpayRegVerifiedId(result.paymentId);
                              } catch (caught) {
                                setSubmitError(caught instanceof Error ? caught.message : 'Razorpay checkout failed.');
                              } finally {
                                setRazorpayBusy(false);
                              }
                            }}
                            className="inline-flex shrink-0 cursor-pointer items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#0B2545] to-[#1D4ED8] px-4 py-2.5 text-xs font-black text-white shadow-sm hover:brightness-110 disabled:opacity-60"
                          >
                            {razorpayBusy ? 'Opening Razorpay…' : razorpayRegVerifiedId ? 'Paid ✓' : `Pay ₹${activeCategoryConfig.feeInr.toLocaleString('en-IN')} with Razorpay`}
                          </button>
                        </div>
                      ) : (
                        <>
                          <div>
                            <label className="block text-xs font-bold text-slate-700 mb-1" htmlFor="ngo-ngomembershippage-7">Payment Mode</label>
                            <select id="ngo-ngomembershippage-7"
                              value={paymentMode}
                              onChange={(e) => setPaymentMode(e.target.value)}
                              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm bg-white"
                            >
                              <option value="UPI / QR">UPI / QR Payment</option>
                              <option value="Bank Transfer">Bank Transfer (IMPS/NEFT)</option>
                              <option value="Cash / Office">Cash at NGO Office</option>
                            </select>
                          </div>

                          <div>
                            <label className="block text-xs font-bold text-slate-700 mb-1">
                              Payment UTR / Reference ID
                            </label>
                            <input
                              type="text"
                              value={utrNumber}
                              onChange={(e) => setUtrNumber(e.target.value)}
                              placeholder="12-digit UTR / Transaction ID"
                              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
                            />
                          </div>
                        </>
                      )
                    ) : (
                      <div className="sm:col-span-2 flex items-center rounded-xl bg-slate-50 border border-slate-200 px-4 py-2.5 text-xs font-semibold text-slate-700">
                        Basic Member (3 Months) is completely Free (निःशुल्क) — no payment required. Your Grey-bordered Certificate &amp; ID Card will be generated immediately.
                      </div>
                    )}
                  </div>
                </div>

                {/* Declaration & Submit */}
                <label className="flex items-start gap-2.5 text-xs text-slate-600 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={declarationAccepted}
                    onChange={(e) => setDeclarationAccepted(e.target.checked)}
                    className="mt-0.5 rounded border-slate-300"
                  />
                  <span>
                    I hereby declare that the information provided above is true and I agree to abide by the rules, values, and social welfare mission of {org.orgName}.
                  </span>
                </label>

                <div className="pt-1 flex flex-wrap items-center justify-between gap-3">
                  <p className="text-xs text-slate-500">
                    Same Membership No. &amp; automatic <strong>{activeTheme.colorLabel}</strong> border will appear on both Certificate &amp; Member ID Card.
                  </p>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="inline-flex items-center gap-2 px-6 py-3 rounded-xl disabled:opacity-60 text-sm font-extrabold shadow-sm transition-opacity hover:opacity-90"
                    style={{ background: activeTheme.headerGradient, color: activeTheme.pillText }}
                  >
                    {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <ShieldCheck className="w-4 h-4" />}
                    {submitting ? 'Generating Certificate & ID Card...' : 'Submit & Generate Certificate + ID Card'}
                  </button>
                </div>
              </form>
            </div>
          )}

          {/* ID Card & Certificate option appears strictly after Member Registration is completed */}
        </div>
      )}

      {/* TAB 2: MEMBER LOGIN & DASHBOARD (ON THE SAME SITE) */}
      {activeTab === 'portal' && (
        <div className="space-y-6">
          {portalLoading ? (
            <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center">
              <Loader2 className="w-7 h-7 animate-spin text-[#087A35] mx-auto" />
              <p className="text-xs font-bold text-slate-600 mt-2">Checking member session...</p>
            </div>
          ) : !loggedInMember ? (
            <div className="max-w-lg mx-auto bg-white rounded-3xl border-2 border-emerald-200 shadow-lg overflow-hidden">
              <div className="bg-gradient-to-r from-[#0B2545] to-[#087A35] px-6 py-5 text-white">
                <p className="text-[11px] font-bold uppercase tracking-wider text-amber-200">
                  {org.orgName} • Member Self-Service Portal
                </p>
                <h2 className="text-xl font-black mt-1">Member Login</h2>
                <p className="text-xs text-emerald-100 mt-0.5">
                  Sign in with your Membership No. (e.g., GI-M000001), registered Email, or Mobile Number.
                </p>
              </div>

              <form onSubmit={handleMemberLogin} className="p-6 space-y-4">
                {loginError && (
                  <div className="rounded-xl bg-rose-50 border border-rose-200 px-4 py-3 text-xs font-semibold text-rose-700">
                    {loginError}
                  </div>
                )}

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Membership No. / Email / Mobile <span className="text-rose-600">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={loginIdentifier}
                    onChange={(e) => setLoginIdentifier(e.target.value)}
                    placeholder="GI-M000001 or member@example.com or 98XXXXXXXX"
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="block text-xs font-bold text-slate-700">
                      Password <span className="text-rose-600">*</span>
                    </label>
                    <button
                      type="button"
                      onClick={() => setForgotPasswordOpen(true)}
                      className="text-xs font-bold text-[#087A35] hover:underline cursor-pointer"
                    >
                      Forgot Password?
                    </button>
                  </div>
                  <input
                    type="password"
                    required
                    value={loginPassword}
                    onChange={(e) => setLoginPassword(e.target.value)}
                    placeholder="Enter your password (default: registered mobile no.)"
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
                  />
                </div>

                <button
                  type="submit"
                  disabled={loginSubmitting}
                  className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-[#087A35] hover:bg-[#06632B] disabled:opacity-60 text-white text-sm font-extrabold shadow-sm transition-colors"
                >
                  {loginSubmitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <LogIn className="w-4 h-4" />}
                  {loginSubmitting ? 'Signing In...' : 'Login to Member Dashboard'}
                </button>

                <p className="text-center text-xs text-slate-500 pt-1">
                  Not a registered member yet?{' '}
                  <button
                    type="button"
                    onClick={() => setActiveTab('register')}
                    className="font-extrabold text-[#087A35] hover:underline"
                  >
                    Become a Member →
                  </button>
                </p>
              </form>
              <NgoForgotPasswordModal
                open={forgotPasswordOpen}
                onClose={() => setForgotPasswordOpen(false)}
                title="Reset Member Password"
                subtitle="Verify with the 6-digit OTP sent to your registered email."
                identifierLabel="Membership No. / Email / Mobile"
                identifierPlaceholder="GI-M000001 or member@example.com"
                startEndpoint={`/api/ngo/${encodeURIComponent(org.siteSlug || '')}/member/forgot-password/start`}
                confirmEndpoint={`/api/ngo/${encodeURIComponent(org.siteSlug || '')}/member/forgot-password/confirm`}
                minPasswordLength={6}
                accentColor="emerald"
                onSuccess={(id) => {
                  if (id) setLoginIdentifier(id);
                  setLoginPassword('');
                }}
              />
            </div>
          ) : (
            <div className="space-y-6">
              {/* Logged-in Member Summary Strip */}
              <div
                className="rounded-2xl bg-white p-5 shadow-sm flex flex-wrap items-center justify-between gap-4"
                style={{ border: `2.5px solid ${portalTheme.outerBorder}` }}
              >
                <div className="flex items-center gap-4">
                  <div
                    className="w-16 h-16 rounded-2xl overflow-hidden shrink-0 flex items-center justify-center bg-slate-100"
                    style={{ border: `2.5px solid ${portalTheme.photoBorder}` }}
                  >
                    {loggedInMember.photoDataUrl ? (
                      <img loading="lazy" src={loggedInMember.photoDataUrl} alt={loggedInMember.applicantName} className="w-full h-full object-cover" />
                    ) : (
                      <User className="w-8 h-8 text-slate-400" />
                    )}
                  </div>
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-lg sm:text-xl font-black text-[#0B2545]">{loggedInMember.applicantName}</h2>
                      <span
                        className="px-3 py-0.5 rounded-full text-xs font-extrabold"
                        style={{ backgroundColor: portalTheme.pillBg, color: portalTheme.pillText }}
                      >
                        {loggedInMember.categoryLabel} • {portalTheme.colorLabel}
                      </span>
                    </div>
                    <p className="text-xs text-slate-600 mt-1">
                      Membership No.: <strong className="font-mono text-[#0B2545]">{loggedInMember.membershipCode}</strong> &nbsp;|&nbsp; Issue Date:{' '}
                      <strong>{formatMembershipDate(loggedInMember.issuedAt)}</strong> &nbsp;|&nbsp; Valid Upto:{' '}
                      <strong style={{ color: portalTheme.accentText }}>
                        {loggedInMember.isLifetime ? 'Lifetime' : formatMembershipDate(loggedInMember.expiresAt)}
                      </strong>
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={formPdfBusy}
                    onClick={async () => {
                      setFormPdfBusy(true);
                      try {
                        await downloadMembershipFormPdf(loggedInMember, org);
                      } finally {
                        setFormPdfBusy(false);
                      }
                    }}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#087A35] hover:bg-[#06622A] disabled:opacity-60 text-white text-xs font-extrabold shadow-xs transition-colors"
                  >
                    {formPdfBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />}
                    {formPdfBusy ? 'Preparing PDF...' : 'Download PDF Form'}
                  </button>
                  <button
                    type="button"
                    onClick={handleMemberLogout}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-extrabold transition-colors"
                  >
                    <LogOut className="w-3.5 h-3.5" /> Logout
                  </button>
                </div>
              </div>

              {loggedInMember.isExpired && (
                <div className="rounded-2xl border-2 border-amber-400 bg-amber-50 p-4 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="text-sm font-black text-amber-900">
                      Your Membership Certificate Validity Has Expired
                    </p>
                    <p className="text-xs text-amber-800 mt-0.5">
                      Expired on <strong>{formatMembershipDate(loggedInMember.expiresAt)}</strong>. Renew now to immediately extend your Certificate &amp; ID Card validity date.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setDashboardTab('renew')}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#087A35] hover:bg-[#06622A] text-white text-xs font-extrabold shadow-xs"
                  >
                    <RefreshCw className="w-3.5 h-3.5" /> Renew Now
                  </button>
                </div>
              )}

              {/* Dashboard Sub-Tabs */}
              <div className="flex flex-wrap gap-2">
                {([
                  { id: 'documents', label: 'My Certificate & ID Card', icon: Award },
                  { id: 'profile', label: 'Personal Information', icon: User },
                  { id: 'photo', label: 'Update Photo', icon: Camera },
                  { id: 'password', label: 'Change Password', icon: KeyRound },
                  ...(!loggedInMember.isLifetime ? [{ id: 'renew' as const, label: loggedInMember.isExpired ? 'Renew Membership (Expired)' : 'Renew / Extend Validity', icon: RefreshCw }] : []),
                ] as const).map((t) => {
                  const Icon = t.icon;
                  const active = dashboardTab === t.id;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setDashboardTab(t.id)}
                      className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-extrabold transition-all border"
                      style={
                        active
                          ? { backgroundColor: portalTheme.pillBg, color: portalTheme.pillText, borderColor: portalTheme.outerBorder }
                          : { backgroundColor: '#FFFFFF', color: '#334155', borderColor: '#E2E8F0' }
                      }
                    >
                      <Icon className="w-4 h-4" /> {t.label}
                    </button>
                  );
                })}
              </div>

              {/* Dashboard Tab 1: Certificate & ID Card */}
              {dashboardTab === 'documents' && (
                <NgoMemberDocuments member={loggedInMember} org={org} defaultView="both" />
              )}

              {/* Dashboard Tab 2: Personal Information */}
              {dashboardTab === 'profile' && (
                <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm">
                  <h3 className="text-base font-black text-[#0B2545] mb-4">Personal Information</h3>
                  <form onSubmit={handleSaveProfile} className="space-y-4">
                    {profileMsg && (
                      <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-3 text-xs font-bold text-emerald-800">
                        {profileMsg}
                      </div>
                    )}
                    {profileErr && (
                      <div className="rounded-xl bg-rose-50 border border-rose-200 px-4 py-3 text-xs font-bold text-rose-700">
                        {profileErr}
                      </div>
                    )}

                    <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
                      <div>
                        <label className="block text-xs font-bold text-slate-700 mb-1" htmlFor="ngo-ngomembershippage-8">Full Name</label>
                        <input id="ngo-ngomembershippage-8"
                          type="text"
                          required
                          value={profileForm.applicantName}
                          onChange={(e) => setProfileForm((f) => ({ ...f, applicantName: e.target.value }))}
                          className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-bold text-slate-700 mb-1" htmlFor="ngo-ngomembershippage-9">Father&apos;s / Husband&apos;s Name</label>
                        <input id="ngo-ngomembershippage-9"
                          type="text"
                          value={profileForm.fatherName}
                          onChange={(e) => setProfileForm((f) => ({ ...f, fatherName: e.target.value }))}
                          className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
                        />
                      </div>
                      <div className="grid grid-cols-2 gap-2.5">
                        <div>
                          <label className="block text-xs font-bold text-slate-700 mb-1" htmlFor="ngo-ngomembershippage-10">Gender</label>
                          <select id="ngo-ngomembershippage-10"
                            value={profileForm.gender}
                            onChange={(e) => setProfileForm((f) => ({ ...f, gender: e.target.value }))}
                            className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm bg-white"
                          >
                            <option value="Male">Male</option>
                            <option value="Female">Female</option>
                            <option value="Other">Other</option>
                          </select>
                        </div>
                        <div>
                          <label className="block text-xs font-bold text-slate-700 mb-1" htmlFor="ngo-ngomembershippage-11">Blood Group</label>
                          <input id="ngo-ngomembershippage-11"
                            type="text"
                            value={profileForm.bloodGroup}
                            onChange={(e) => setProfileForm((f) => ({ ...f, bloodGroup: e.target.value }))}
                            placeholder="e.g., O+"
                            className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm"
                          />
                        </div>
                      </div>
                      <div>
                        <label className="block text-xs font-bold text-slate-700 mb-1" htmlFor="ngo-ngomembershippage-12">Date of Birth</label>
                        <input id="ngo-ngomembershippage-12"
                          type="date"
                          value={profileForm.dateOfBirth}
                          onChange={(e) => setProfileForm((f) => ({ ...f, dateOfBirth: e.target.value }))}
                          className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-bold text-slate-700 mb-1" htmlFor="ngo-ngomembershippage-13">Mobile Number</label>
                        <input id="ngo-ngomembershippage-13"
                          type="tel"
                          required
                          value={profileForm.mobile}
                          onChange={(e) => setProfileForm((f) => ({ ...f, mobile: e.target.value }))}
                          className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-bold text-slate-700 mb-1" htmlFor="ngo-ngomembershippage-14">Email Address</label>
                        <input id="ngo-ngomembershippage-14"
                          type="email"
                          required
                          value={profileForm.email}
                          onChange={(e) => setProfileForm((f) => ({ ...f, email: e.target.value }))}
                          className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-bold text-slate-700 mb-1" htmlFor="ngo-ngomembershippage-15">Occupation</label>
                        <input id="ngo-ngomembershippage-15"
                          type="text"
                          value={profileForm.occupation}
                          onChange={(e) => setProfileForm((f) => ({ ...f, occupation: e.target.value }))}
                          className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-bold text-slate-700 mb-1" htmlFor="ngo-ngomembershippage-16">Qualification</label>
                        <input id="ngo-ngomembershippage-16"
                          type="text"
                          value={profileForm.qualification}
                          onChange={(e) => setProfileForm((f) => ({ ...f, qualification: e.target.value }))}
                          className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-bold text-slate-700 mb-1" htmlFor="ngo-ngomembershippage-17">PIN Code</label>
                        <input id="ngo-ngomembershippage-17"
                          type="text"
                          value={profileForm.pinCode}
                          onChange={(e) => setProfileForm((f) => ({ ...f, pinCode: e.target.value }))}
                          className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
                        />
                      </div>
                      <div className="sm:col-span-2 lg:col-span-3">
                        <label className="block text-xs font-bold text-slate-700 mb-1" htmlFor="ngo-ngomembershippage-18">Full Address</label>
                        <input id="ngo-ngomembershippage-18"
                          type="text"
                          value={profileForm.address}
                          onChange={(e) => setProfileForm((f) => ({ ...f, address: e.target.value }))}
                          className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-bold text-slate-700 mb-1" htmlFor="ngo-ngomembershippage-19">City</label>
                        <input id="ngo-ngomembershippage-19"
                          type="text"
                          value={profileForm.city}
                          onChange={(e) => setProfileForm((f) => ({ ...f, city: e.target.value }))}
                          className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-bold text-slate-700 mb-1" htmlFor="ngo-ngomembershippage-20">State</label>
                        <input id="ngo-ngomembershippage-20"
                          type="text"
                          value={profileForm.state}
                          onChange={(e) => setProfileForm((f) => ({ ...f, state: e.target.value }))}
                          className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
                        />
                      </div>
                    </div>

                    <button
                      type="submit"
                      disabled={profileSaving}
                      className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-xs font-extrabold shadow-xs disabled:opacity-60"
                      style={{ backgroundColor: portalTheme.pillBg, color: portalTheme.pillText }}
                    >
                      {profileSaving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                      {profileSaving ? 'Saving...' : 'Save Personal Information'}
                    </button>
                  </form>
                </div>
              )}

              {/* Dashboard Tab 3: Update Photo */}
              {dashboardTab === 'photo' && (
                <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm max-w-xl space-y-4">
                  <h3 className="text-base font-black text-[#0B2545]">Update Member Photo (ID Card Photo)</h3>
                  {photoMsg && (
                    <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-3 text-xs font-bold text-emerald-800">
                      {photoMsg}
                    </div>
                  )}
                  {photoErr && (
                    <div className="rounded-xl bg-rose-50 border border-rose-200 px-4 py-3 text-xs font-bold text-rose-700">
                      {photoErr}
                    </div>
                  )}

                  <div className="flex flex-wrap items-center gap-5">
                    <div
                      className="w-28 h-32 rounded-2xl overflow-hidden bg-slate-100 flex items-center justify-center shrink-0"
                      style={{ border: `3px solid ${portalTheme.photoBorder}` }}
                    >
                      {pendingPhoto ? (
                        <img loading="lazy" src={pendingPhoto} alt={loggedInMember.applicantName} className="w-full h-full object-cover" />
                      ) : (
                        <User className="w-10 h-10 text-slate-400" />
                      )}
                    </div>
                    <div className="space-y-3">
                      <label className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-dashed border-slate-300 text-xs font-bold text-slate-700 cursor-pointer hover:border-slate-500">
                        <Upload className="w-4 h-4" style={{ color: portalTheme.outerBorder }} />
                        Choose New Photo (JPG / PNG, max 300 KB)
                        <input
                          type="file"
                          accept="image/jpeg,image/png,image/webp"
                          onChange={(e) => handlePhotoUpload(e, 'dashboard')}
                          className="hidden"
                        />
                      </label>
                      <div>
                        <button
                          type="button"
                          onClick={handleSavePhoto}
                          disabled={photoSaving}
                          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-xs font-extrabold shadow-xs disabled:opacity-60"
                          style={{ backgroundColor: portalTheme.pillBg, color: portalTheme.pillText }}
                        >
                          {photoSaving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                          {photoSaving ? 'Updating Photo...' : 'Save Photo on ID Card'}
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* Dashboard Tab 4: Change Password */}
              {dashboardTab === 'password' && (
                <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm max-w-lg">
                  <h3 className="text-base font-black text-[#0B2545] mb-4">Change Portal Password</h3>
                  <form onSubmit={handleChangePassword} className="space-y-4">
                    {passwordMsg && (
                      <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-3 text-xs font-bold text-emerald-800">
                        {passwordMsg}
                      </div>
                    )}
                    {passwordErr && (
                      <div className="rounded-xl bg-rose-50 border border-rose-200 px-4 py-3 text-xs font-bold text-rose-700">
                        {passwordErr}
                      </div>
                    )}
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1" htmlFor="ngo-ngomembershippage-21">Current Password</label>
                      <input id="ngo-ngomembershippage-21"
                        type="password"
                        required
                        value={currentPassword}
                        onChange={(e) => setCurrentPassword(e.target.value)}
                        className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1" htmlFor="ngo-ngomembershippage-22">New Password (min 6 chars)</label>
                      <input id="ngo-ngomembershippage-22"
                        type="password"
                        required
                        minLength={6}
                        value={newPassword}
                        onChange={(e) => setNewPassword(e.target.value)}
                        className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1" htmlFor="ngo-ngomembershippage-23">Confirm New Password</label>
                      <input id="ngo-ngomembershippage-23"
                        type="password"
                        required
                        minLength={6}
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={passwordSaving}
                      className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-xs font-extrabold shadow-xs disabled:opacity-60"
                      style={{ backgroundColor: portalTheme.pillBg, color: portalTheme.pillText }}
                    >
                      {passwordSaving ? <Loader2 className="w-4 h-4 animate-spin" /> : <KeyRound className="w-4 h-4" />}
                      {passwordSaving ? 'Updating Password...' : 'Update Password'}
                    </button>
                  </form>
                </div>
              )}

              {/* Dashboard Tab 5: Renew Membership (Members Only) */}
              {dashboardTab === 'renew' && !loggedInMember.isLifetime && (
                <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm max-w-2xl">
                  <h3 className="text-base font-black text-[#0B2545] flex items-center gap-2 mb-1">
                    <RefreshCw className="w-4 h-4 text-[#087A35]" /> Renew Membership &amp; Extend Certificate Validity
                  </h3>
                  <p className="text-xs text-slate-600 mb-4">
                    Current Valid Upto: <strong>{formatMembershipDate(loggedInMember.expiresAt)}</strong>. Renewing extends your Certificate &amp; ID Card validity automatically.
                  </p>
                  <form onSubmit={handleRenewMembership} className="space-y-4">
                    {renewMsg && (
                      <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-3 text-xs font-bold text-emerald-800">
                        {renewMsg}
                      </div>
                    )}
                    {renewErr && (
                      <div className="rounded-xl bg-rose-50 border border-rose-200 px-4 py-3 text-xs font-bold text-rose-700">
                        {renewErr}
                      </div>
                    )}
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1.5" htmlFor="ngo-ngomembershippage-24">Select Renewal Plan</label>
                      <select id="ngo-ngomembershippage-24"
                        value={renewCategory}
                        onChange={(e) => {
                          setRenewCategory(e.target.value as NgoMembershipCategoryId);
                          if (razorpayRenewVerifiedId) {
                            setRazorpayRenewVerifiedId(null);
                            setRenewUtr('');
                          }
                        }}
                        className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm bg-white font-semibold"
                      >
                        {NGO_MEMBERSHIP_CATEGORIES.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.label} — {c.validityLabel} ({c.feeDisplay})
                          </option>
                        ))}
                      </select>
                    </div>
                    {(() => {
                      const chosen = getMembershipCategory(renewCategory);
                      const base = loggedInMember.expiresAt && new Date(loggedInMember.expiresAt).getTime() > Date.now()
                        ? new Date(loggedInMember.expiresAt)
                        : new Date();
                      const preview = computeMembershipValidity(renewCategory, base);
                      return (
                        <div className="rounded-xl border p-3.5 text-xs space-y-1" style={{ borderColor: chosen.cardTheme.outerBorder, backgroundColor: chosen.cardTheme.softBg }}>
                          <p className="font-extrabold" style={{ color: chosen.cardTheme.accentText }}>
                            New Valid Upto: {preview.isLifetime ? 'Lifetime' : formatMembershipDate(preview.expiresAtIso)}
                          </p>
                          <p className="text-slate-600">
                            Renewal Fee: <strong>{chosen.feeDisplay}</strong> • Border Colour: <strong>{chosen.cardTheme.colorLabel}</strong>
                          </p>
                        </div>
                      );
                    })()}
                    {getMembershipCategory(renewCategory).feeInr > 0 && (
                      razorpayConfig?.enabled ? (
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border-2 border-[#087A35] bg-emerald-50/70 px-4 py-3">
                          <div className="text-xs">
                            <p className="font-extrabold text-[#0B2545]">
                              {razorpayRenewVerifiedId
                                ? `✓ Renewal Paid via Razorpay (${razorpayRenewVerifiedId})`
                                : `Pay Renewal Fee ₹${getMembershipCategory(renewCategory).feeInr.toLocaleString('en-IN')} via Razorpay`}
                            </p>
                            <p className="text-slate-600 mt-0.5">
                              {razorpayRenewVerifiedId
                                ? 'Payment verified! Click Confirm Renewal below to extend your validity.'
                                : 'Pay securely via UPI, Card, Net Banking or Wallet.'}
                            </p>
                          </div>
                          <button
                            type="button"
                            disabled={razorpayBusy || Boolean(razorpayRenewVerifiedId)}
                            onClick={async () => {
                              const chosen = getMembershipCategory(renewCategory);
                              setRenewMsg('');
                              setRenewErr('');
                              setRazorpayBusy(true);
                              try {
                                const result = await openNgoRazorpayCheckout({
                                  siteSlug: org.siteSlug || '',
                                  orgName: org.orgName,
                                  amountInr: chosen.feeInr,
                                  purpose: `Membership Renewal (${chosen.label})`,
                                  donorName: loggedInMember?.applicantName || 'Member',
                                  email: loggedInMember?.email || '',
                                  mobile: loggedInMember?.mobile || '',
                                });
                                setRenewUtr(result.paymentId);
                                setRazorpayRenewVerifiedId(result.paymentId);
                              } catch (caught) {
                                setRenewErr(caught instanceof Error ? caught.message : 'Razorpay checkout failed.');
                              } finally {
                                setRazorpayBusy(false);
                              }
                            }}
                            className="inline-flex shrink-0 cursor-pointer items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#0B2545] to-[#1D4ED8] px-4 py-2 text-xs font-black text-white shadow-sm hover:brightness-110 disabled:opacity-60"
                          >
                            {razorpayBusy ? 'Opening Razorpay…' : razorpayRenewVerifiedId ? 'Paid ✓' : `Pay ₹${getMembershipCategory(renewCategory).feeInr.toLocaleString('en-IN')} with Razorpay`}
                          </button>
                        </div>
                      ) : (
                        <div>
                          <label className="block text-xs font-bold text-slate-700 mb-1" htmlFor="ngo-ngomembershippage-25">UPI / Payment Reference (UTR)</label>
                          <input id="ngo-ngomembershippage-25"
                            type="text"
                            required
                            value={renewUtr}
                            onChange={(e) => setRenewUtr(e.target.value)}
                            placeholder="Enter 12-digit UTR / Transaction ID"
                            className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
                          />
                        </div>
                      )
                    )}
                    <button
                      type="submit"
                      disabled={renewing}
                      className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#087A35] hover:bg-[#06622A] disabled:opacity-60 text-white text-xs font-extrabold shadow-xs"
                    >
                      {renewing ? <Loader2 className="w-4 h-4 animate-spin" /> : <RefreshCw className="w-4 h-4" />}
                      {renewing ? 'Renewing...' : 'Confirm Renewal & Extend Validity'}
                    </button>
                  </form>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* TAB 3: MEMBER ID SEARCH & QR VERIFICATION */}
      {activeTab === 'verify' && (
        <div className="space-y-6">
          <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm">
            <div className="max-w-2xl mx-auto text-center space-y-3">
              <div className="inline-flex items-center justify-center w-12 h-12 rounded-2xl bg-emerald-100 text-[#087A35]">
                <QrCode className="w-6 h-6" />
              </div>
              <h2 className="text-xl font-black text-[#0B2545]">
                {org.orgName} — Member ID Verification Search
              </h2>
              <p className="text-xs sm:text-sm text-slate-600">
                Enter your Membership No. (or scan the QR code on any Membership Certificate / Member ID Card) to verify authenticity and download or print your official documents.
              </p>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void runVerifyLookup(searchCode);
                }}
                className="flex flex-col sm:flex-row gap-2.5 pt-2"
              >
                <input
                  type="text"
                  value={searchCode}
                  onChange={(e) => setSearchCode(e.target.value)}
                  placeholder="Enter Membership No. (e.g., GI-M000001)"
                  className="flex-1 rounded-xl border border-slate-300 px-4 py-3 text-sm font-mono font-bold text-[#0B2545] focus:outline-none focus:ring-2 focus:ring-[#087A35]/30 focus:border-[#087A35]"
                />
                <button
                  type="submit"
                  disabled={verifying}
                  className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-[#087A35] hover:bg-[#06632B] disabled:opacity-60 text-white text-sm font-extrabold shadow-sm transition-colors"
                >
                  {verifying ? <Loader2 className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />}
                  {verifying ? 'Verifying...' : 'Search Member ID'}
                </button>
              </form>
            </div>

            {verifyError && (
              <div className="max-w-2xl mx-auto mt-5 rounded-2xl border border-rose-200 bg-rose-50 p-4 flex items-center gap-3 text-rose-800">
                <XCircle className="w-5 h-5 shrink-0" />
                <p className="text-xs sm:text-sm font-bold">{verifyError}</p>
              </div>
            )}
          </div>

          {verifiedMember && (() => {
            const vCat = getMembershipCategory(verifiedMember.category);
            const vTheme = vCat.cardTheme;
            const verifiedAddress = [
              verifiedMember.address,
              verifiedMember.city,
              verifiedMember.state,
              verifiedMember.pinCode,
            ]
              .filter(Boolean)
              .join(', ');
            return (
              <div className="space-y-6">
                <div
                  className="rounded-2xl p-5 flex flex-wrap items-center justify-between gap-4"
                  style={{
                    border: `2.5px solid ${vTheme.outerBorder}`,
                    backgroundColor: vTheme.softBg,
                  }}
                >
                  <div className="flex items-start gap-3">
                    <ShieldCheck className="w-9 h-9 shrink-0 mt-0.5" style={{ color: vTheme.outerBorder }} />
                    <div>
                      <p className="text-sm sm:text-base font-black text-[#0B2545]">
                        {verifiedMember.isExpired
                          ? 'Membership Expired'
                          : verifiedMember.status === 'approved'
                            ? 'Verified Active Registered Member'
                            : `Membership Status: ${verifiedMember.status.toUpperCase()}`}
                      </p>
                      <p className="text-xs text-slate-700 mt-0.5">
                        <strong>{verifiedMember.applicantName}</strong> &nbsp;|&nbsp; ID:{' '}
                        <span className="font-mono font-bold" style={{ color: vTheme.accentText }}>
                          {verifiedMember.membershipCode}
                        </span>{' '}
                        &nbsp;|&nbsp; {verifiedMember.categoryLabel} ({verifiedMember.validityLabel})
                      </p>
                      <p className="text-xs text-slate-600 mt-0.5">
                        Date of Issue: <strong>{formatMembershipDate(verifiedMember.issuedAt)}</strong> &nbsp;|&nbsp; Valid Upto:{' '}
                        <strong>{verifiedMember.isLifetime ? 'Lifetime' : formatMembershipDate(verifiedMember.expiresAt)}</strong>
                      </p>
                      {verifiedAddress && (
                        <p className="text-xs text-slate-700 mt-1 flex items-start gap-1.5">
                          <MapPin className="w-3.5 h-3.5 shrink-0 mt-0.5" style={{ color: vTheme.outerBorder }} />
                          <span>
                            <strong className="text-[#0B2545]">Address:</strong> {verifiedAddress}
                          </span>
                        </p>
                      )}
                    </div>
                  </div>
                  <span
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-extrabold"
                    style={{ backgroundColor: vTheme.pillBg, color: vTheme.pillText }}
                  >
                    <Users className="w-3.5 h-3.5" /> {vTheme.colorLabel} ({vTheme.colorLabelHi})
                  </span>
                </div>

                <NgoMemberDocuments member={verifiedMember} org={org} defaultView="both" />
              </div>
            );
          })()}
        </div>
      )}
    </div>
  );
};
