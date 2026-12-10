import React, { useEffect, useState } from 'react';
import {
  Award,
  Calendar,
  CheckCircle2,
  CreditCard,
  Loader2,
  QrCode,
  Search,
  ShieldCheck,
  Upload,
  UserPlus,
  Users,
  XCircle,
} from 'lucide-react';
import {
  NGO_MEMBERSHIP_CATEGORIES,
  computeMembershipValidity,
  formatMembershipDate,
  getMembershipCategory,
  type NgoMemberRecord,
  type NgoMembershipCategoryId,
} from '../../utils/ngoMembership';
import { NgoMemberDocuments, type NgoOrgPrintMeta } from './NgoMemberDocuments';

interface NgoMembershipPageProps {
  mode: 'register' | 'verify';
  initialSearchCode?: string;
  org: NgoOrgPrintMeta;
}

export const NgoMembershipPage: React.FC<NgoMembershipPageProps> = ({
  mode,
  initialSearchCode = '',
  org,
}) => {
  const [activeTab, setActiveTab] = useState<'register' | 'verify'>(mode);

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
  const [address, setAddress] = useState('');
  const [city, setCity] = useState('');
  const [stateName, setStateName] = useState('');
  const [pinCode, setPinCode] = useState('');
  const [paymentMode, setPaymentMode] = useState('UPI / QR');
  const [utrNumber, setUtrNumber] = useState('');
  const [photoDataUrl, setPhotoDataUrl] = useState('');
  const [declarationAccepted, setDeclarationAccepted] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [createdMember, setCreatedMember] = useState<NgoMemberRecord | null>(null);
  const [previewDocTab, setPreviewDocTab] = useState<'idcard' | 'certificate'>('idcard');

  // Verification / Search state
  const [searchCode, setSearchCode] = useState(initialSearchCode);
  const [verifying, setVerifying] = useState(false);
  const [verifyError, setVerifyError] = useState('');
  const [verifiedMember, setVerifiedMember] = useState<NgoMemberRecord | null>(null);

  useEffect(() => {
    setActiveTab(mode);
  }, [mode]);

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
        `/api/ngo/${encodeURIComponent(org.siteSlug || 'growindia')}/memberships/verify?code=${encodeURIComponent(cleaned)}`,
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

  const activeCategoryConfig = getMembershipCategory(selectedCategory);
  const activeTheme = activeCategoryConfig.cardTheme;
  const previewValidity = computeMembershipValidity(selectedCategory, new Date());

  const handlePhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setSubmitError('Please upload a valid JPG or PNG photo.');
      return;
    }
    if (file.size > 300 * 1024) {
      setSubmitError('Please select a passport photo under 300 KB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setPhotoDataUrl(reader.result);
        setSubmitError('');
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
    if (!declarationAccepted) {
      setSubmitError('Please accept the membership declaration before submitting.');
      return;
    }
    setSubmitting(true);
    try {
      const res = await fetch(`/api/ngo/${encodeURIComponent(org.siteSlug || 'growindia')}/memberships`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          applicantName: applicantName.trim(),
          category: selectedCategory,
          fatherName: fatherName.trim(),
          gender,
          bloodGroup: bloodGroup.trim(),
          occupation: occupation.trim(),
          qualification: qualification.trim(),
          mobile: mobile.trim(),
          email: email.trim(),
          dateOfBirth: dateOfBirth.trim(),
          city: city.trim(),
          state: stateName.trim(),
          pinCode: pinCode.trim(),
          address: address.trim(),
          paymentMode: activeCategoryConfig.feeInr === 0 ? 'Free' : paymentMode,
          utrNumber: activeCategoryConfig.feeInr === 0 ? '' : utrNumber.trim(),
          photoDataUrl,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.member) {
        throw new Error(data.error || 'Could not complete membership registration.');
      }
      setCreatedMember(data.member as NgoMemberRecord);
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Registration failed. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6 pb-12">
      {/* Top Banner */}
      <div
        className="rounded-2xl px-6 py-7 text-white shadow-md transition-all"
        style={{ background: activeTab === 'register' ? activeTheme.headerGradient : 'linear-gradient(90deg, #0B2545 0%, #0D5229 55%, #087A35 100%)' }}
      >
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/15 text-xs font-bold text-amber-200 border border-white/20">
              <Award className="w-3.5 h-3.5" /> Official NGO Membership &amp; QR Verification
            </span>
            <h1 className="text-2xl sm:text-3xl font-black mt-2">
              {activeTab === 'verify' ? 'Verify Member ID & Certificate' : 'Become a Registered Member'}
            </h1>
            <p className="text-xs sm:text-sm text-white/90 mt-1 max-w-2xl">
              7 Membership Categories with automatic payment-based ID Card &amp; Certificate border colours, auto Issue/Expiry dates, unified Membership No., QR verification, and instant Download / Print.
            </p>
          </div>

          <div className="inline-flex rounded-xl bg-white/10 p-1 border border-white/20 shrink-0 self-start">
            <button
              type="button"
              onClick={() => setActiveTab('register')}
              className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-extrabold transition-colors ${
                activeTab === 'register'
                  ? 'bg-white text-[#0B2545] shadow-sm'
                  : 'text-white hover:bg-white/10'
              }`}
            >
              <UserPlus className="w-3.5 h-3.5" /> Become a Member
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('verify')}
              className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-extrabold transition-colors ${
                activeTab === 'verify'
                  ? 'bg-white text-[#0B2545] shadow-sm'
                  : 'text-white hover:bg-white/10'
              }`}
            >
              <QrCode className="w-3.5 h-3.5" /> Verify / Search ID
            </button>
          </div>
        </div>
      </div>

      {/* TAB 1: MEMBER REGISTRATION & 7 CATEGORIES */}
      {activeTab === 'register' && (
        <div className="space-y-6">
          {/* 7 Membership Categories with Payment-Based Border Colour */}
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
                        {cat.feeInr === 0 ? 'निःशुल्क' : `₹${cat.feeInr.toLocaleString('en-IN')}`}
                      </span>
                      <span className="text-[10px] font-bold text-slate-500">
                        {cat.feeInr === 0 ? 'Free' : cat.isLifetime ? 'One-Time' : 'Fee'}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Generated Certificate & ID Card View OR Complete Member Registration Form */}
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
                <button
                  type="button"
                  onClick={() => setCreatedMember(null)}
                  className="px-4 py-2 rounded-xl bg-white border border-slate-300 text-xs font-extrabold text-[#0B2545] hover:bg-slate-50"
                >
                  Register Another Member
                </button>
              </div>

              <NgoMemberDocuments member={createdMember} org={org} defaultView="both" />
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
                        className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-slate-400/40"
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
                        className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-slate-400/40"
                      />
                    </div>

                    <div className="grid grid-cols-2 gap-2.5">
                      <div>
                        <label className="block text-xs font-bold text-slate-700 mb-1">Gender</label>
                        <select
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
                        <label className="block text-xs font-bold text-slate-700 mb-1">Blood Group</label>
                        <select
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
                        placeholder="e.g., Teacher, Student, Business, Social Worker"
                        className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">
                        Member Photo (for ID Card, max 300 KB)
                      </label>
                      <label className="flex items-center gap-2 rounded-xl border border-dashed border-slate-300 px-3.5 py-2 text-xs font-semibold text-slate-600 cursor-pointer hover:border-slate-500">
                        <Upload className="w-4 h-4" style={{ color: activeTheme.outerBorder }} />
                        <span className="truncate">{photoDataUrl ? 'Photo uploaded ✓' : 'Upload JPG / PNG photo'}</span>
                        <input type="file" accept="image/jpeg,image/png,image/webp" onChange={handlePhotoUpload} className="hidden" />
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
                        Highest Qualification
                      </label>
                      <input
                        type="text"
                        value={qualification}
                        onChange={(e) => setQualification(e.target.value)}
                        placeholder="e.g., Graduate, Post Graduate, 12th"
                        className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
                      />
                    </div>

                    <div className="sm:col-span-2 lg:col-span-3">
                      <label className="block text-xs font-bold text-slate-700 mb-1">Full Residential Address</label>
                      <input
                        type="text"
                        value={address}
                        onChange={(e) => setAddress(e.target.value)}
                        placeholder="House No., Street, Locality, Landmark"
                        className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">City / District</label>
                      <input
                        type="text"
                        value={city}
                        onChange={(e) => setCity(e.target.value)}
                        placeholder="e.g., Gwalior"
                        className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">State</label>
                      <input
                        type="text"
                        value={stateName}
                        onChange={(e) => setStateName(e.target.value)}
                        placeholder="e.g., Madhya Pradesh"
                        className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">PIN Code</label>
                      <input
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
                        onChange={(e) => setSelectedCategory(e.target.value as NgoMembershipCategoryId)}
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
                      <>
                        <div>
                          <label className="block text-xs font-bold text-slate-700 mb-1">Payment Mode</label>
                          <select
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
                            Payment UTR / Transaction Reference
                          </label>
                          <input
                            type="text"
                            value={utrNumber}
                            onChange={(e) => setUtrNumber(e.target.value)}
                            placeholder="12-digit UTR / UPI Ref No."
                            className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
                          />
                        </div>
                      </>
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

          {/* Live Tier-Color Preview of ID Card & Certificate before submission */}
          {!createdMember && (
            <div
              className="rounded-2xl bg-white p-5 sm:p-6 shadow-sm space-y-4 transition-all"
              style={{ border: `2px solid ${activeTheme.innerBorder}` }}
            >
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
                <div>
                  <h3 className="text-base font-black text-[#0B2545]">
                    Live {activeCategoryConfig.label} Preview ({activeTheme.colorLabel} / {activeTheme.colorLabelHi})
                  </h3>
                  <p className="text-xs text-slate-600">
                    ऊपर कोई भी Membership Category चुनें — ID Card और Certificate का बॉर्डर व कलर ऑटोमैटिक बदलेगा।
                  </p>
                </div>
                <div className="inline-flex rounded-xl bg-slate-100 p-1">
                  <button
                    type="button"
                    onClick={() => setPreviewDocTab('idcard')}
                    className={`px-3.5 py-1.5 rounded-lg text-xs font-extrabold transition-colors ${
                      previewDocTab === 'idcard' ? 'bg-white text-[#0B2545] shadow-xs' : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    ID Card Preview
                  </button>
                  <button
                    type="button"
                    onClick={() => setPreviewDocTab('certificate')}
                    className={`px-3.5 py-1.5 rounded-lg text-xs font-extrabold transition-colors ${
                      previewDocTab === 'certificate' ? 'bg-white text-[#0B2545] shadow-xs' : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Certificate Preview
                  </button>
                </div>
              </div>

              <NgoMemberDocuments
                isPreview
                defaultView={previewDocTab}
                org={org}
                member={{
                  id: 'preview',
                  membershipCode: 'GI-M000125',
                  category: selectedCategory,
                  categoryLabel: activeCategoryConfig.label,
                  validityLabel: activeCategoryConfig.validityLabel,
                  applicantName: applicantName.trim() || 'Mr. Jitender Ahlawat',
                  mobile: mobile.trim() || '+91 98XXXXXXXX',
                  email: email.trim() || 'member@example.com',
                  dateOfBirth: dateOfBirth || '1989-11-05',
                  bloodGroup: bloodGroup || '',
                  photoDataUrl: photoDataUrl || '',
                  status: 'approved',
                  feePaise: activeCategoryConfig.feePaise,
                  issuedAt: previewValidity.issuedAtIso,
                  expiresAt: previewValidity.expiresAtIso,
                  isLifetime: previewValidity.isLifetime,
                }}
              />
            </div>
          )}
        </div>
      )}

      {/* TAB 2: MEMBER ID SEARCH & QR VERIFICATION */}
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
            return (
              <div className="space-y-6">
                <div
                  className="rounded-2xl p-5 flex flex-wrap items-center justify-between gap-4"
                  style={{
                    border: `2.5px solid ${vTheme.outerBorder}`,
                    backgroundColor: vTheme.softBg,
                  }}
                >
                  <div className="flex items-center gap-3">
                    <ShieldCheck className="w-9 h-9 shrink-0" style={{ color: vTheme.outerBorder }} />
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
