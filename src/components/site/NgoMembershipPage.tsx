import React, { useEffect, useState } from 'react';
import {
  Award,
  Calendar,
  CheckCircle2,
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

  // Registration state
  const [selectedCategory, setSelectedCategory] = useState<NgoMembershipCategoryId>('general');
  const [applicantName, setApplicantName] = useState('');
  const [mobile, setMobile] = useState('');
  const [email, setEmail] = useState('');
  const [dateOfBirth, setDateOfBirth] = useState('');
  const [city, setCity] = useState('');
  const [stateName, setStateName] = useState('');
  const [address, setAddress] = useState('');
  const [utrNumber, setUtrNumber] = useState('');
  const [photoDataUrl, setPhotoDataUrl] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [createdMember, setCreatedMember] = useState<NgoMemberRecord | null>(null);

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
    setSubmitting(true);
    try {
      const res = await fetch(`/api/ngo/${encodeURIComponent(org.siteSlug || 'growindia')}/memberships`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          applicantName: applicantName.trim(),
          category: selectedCategory,
          mobile: mobile.trim(),
          email: email.trim(),
          dateOfBirth: dateOfBirth.trim(),
          city: city.trim(),
          state: stateName.trim(),
          address: address.trim(),
          utrNumber: utrNumber.trim(),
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
      <div className="rounded-2xl bg-gradient-to-r from-[#0B2545] via-[#0D5229] to-[#087A35] px-6 py-7 text-white shadow-md">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/15 text-xs font-bold text-amber-200 border border-white/20">
              <Award className="w-3.5 h-3.5" /> Official NGO Membership &amp; QR Verification
            </span>
            <h1 className="text-2xl sm:text-3xl font-black mt-2">
              {activeTab === 'verify' ? 'Verify Member ID & Certificate' : 'Become a Registered Member'}
            </h1>
            <p className="text-xs sm:text-sm text-emerald-100 mt-1 max-w-2xl">
              Choose from 5 membership categories with automatic issue &amp; expiry dates, unified Membership No. across Certificate &amp; ID Card, QR verification, and instant Download / Print.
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
              <UserPlus className="w-3.5 h-3.5" /> New Membership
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

      {/* TAB 1: MEMBER REGISTRATION & 5 CATEGORIES */}
      {activeTab === 'register' && (
        <div className="space-y-6">
          {/* 5 Membership Categories */}
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <h2 className="text-lg font-extrabold text-[#0B2545]">
                5 Membership Categories &amp; Validity Plans
              </h2>
              <span className="text-xs font-semibold text-slate-600">
                Select a category to see automatic Issue &amp; Expiry Date
              </span>
            </div>
            <div className="grid sm:grid-cols-2 lg:grid-cols-5 gap-3">
              {NGO_MEMBERSHIP_CATEGORIES.map((cat) => {
                const isSelected = selectedCategory === cat.id;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => {
                      setSelectedCategory(cat.id);
                      setCreatedMember(null);
                    }}
                    className={`text-left rounded-2xl border-2 p-4 transition-all flex flex-col justify-between ${
                      isSelected
                        ? 'border-[#087A35] bg-emerald-50/70 shadow-md ring-2 ring-[#087A35]/20'
                        : 'border-slate-200 bg-white hover:border-emerald-300'
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1 text-[11px] font-extrabold uppercase tracking-wide text-[#087A35]">
                          <Calendar className="w-3.5 h-3.5" /> {cat.validityLabel}
                        </span>
                        {isSelected && <CheckCircle2 className="w-4 h-4 text-[#087A35]" />}
                      </div>
                      <h3 className="text-sm font-black text-[#0B2545] mt-2">{cat.label}</h3>
                      <p className="text-[11px] text-slate-600 mt-1 leading-relaxed">{cat.description}</p>
                    </div>
                    <div className="mt-3 pt-2.5 border-t border-slate-200/80 flex items-baseline justify-between">
                      <span className="text-lg font-black text-[#087A35]">
                        ₹{cat.feeInr.toLocaleString('en-IN')}
                      </span>
                      <span className="text-[10px] font-bold text-slate-500">
                        {cat.isLifetime ? 'One-Time' : `Valid ${cat.validityLabel}`}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Generated Certificate & ID Card View OR Registration Form */}
          {createdMember ? (
            <div className="space-y-5">
              <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <CheckCircle2 className="w-8 h-8 text-[#087A35] shrink-0" />
                  <div>
                    <p className="text-sm font-black text-[#0B2545]">
                      Membership Activated! Membership No.: <span className="font-mono text-[#087A35]">{createdMember.membershipCode}</span>
                    </p>
                    <p className="text-xs text-slate-700">
                      Issue Date: <strong>{formatMembershipDate(createdMember.issuedAt)}</strong> &nbsp;|&nbsp; Valid Upto:{' '}
                      <strong>{createdMember.isLifetime ? 'Lifetime' : formatMembershipDate(createdMember.expiresAt)}</strong> &nbsp;|&nbsp; Category:{' '}
                      <strong>{createdMember.categoryLabel}</strong>
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setCreatedMember(null)}
                  className="px-4 py-2 rounded-xl bg-white border border-emerald-300 text-xs font-extrabold text-[#087A35] hover:bg-emerald-100/50"
                >
                  Register Another Member
                </button>
              </div>

              <NgoMemberDocuments member={createdMember} org={org} defaultView="both" />
            </div>
          ) : (
            <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
              <div className="px-6 py-4 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="text-base font-black text-[#0B2545]">
                    Member Subscription Form — {activeCategoryConfig.label}
                  </h3>
                  <p className="text-xs text-slate-600 mt-0.5">
                    Auto Issue Date: <strong>{formatMembershipDate(previewValidity.issuedAtIso)}</strong> • Auto Valid Upto:{' '}
                    <strong className="text-[#087A35]">
                      {previewValidity.isLifetime ? 'Lifetime' : formatMembershipDate(previewValidity.expiresAtIso)}
                    </strong>
                  </p>
                </div>
                <span className="px-3.5 py-1.5 rounded-full bg-emerald-100 text-[#087A35] text-xs font-extrabold">
                  Fee: ₹{activeCategoryConfig.feeInr.toLocaleString('en-IN')} ({activeCategoryConfig.validityLabel})
                </span>
              </div>

              <form onSubmit={handleRegisterSubmit} className="p-6 space-y-4">
                {submitError && (
                  <div className="rounded-xl bg-rose-50 border border-rose-200 px-4 py-3 text-xs font-semibold text-rose-700">
                    {submitError}
                  </div>
                )}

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
                      className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#087A35]/30 focus:border-[#087A35]"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Membership Category <span className="text-rose-600">*</span>
                    </label>
                    <select
                      value={selectedCategory}
                      onChange={(e) => setSelectedCategory(e.target.value as NgoMembershipCategoryId)}
                      className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-[#087A35]/30 focus:border-[#087A35]"
                    >
                      {NGO_MEMBERSHIP_CATEGORIES.map((cat) => (
                        <option key={cat.id} value={cat.id}>
                          {cat.label} — {cat.validityLabel} (₹{cat.feeInr.toLocaleString('en-IN')})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Date of Birth (for ID Card)
                    </label>
                    <input
                      type="date"
                      value={dateOfBirth}
                      onChange={(e) => setDateOfBirth(e.target.value)}
                      className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#087A35]/30 focus:border-[#087A35]"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Mobile Number <span className="text-rose-600">*</span>
                    </label>
                    <input
                      type="tel"
                      required
                      value={mobile}
                      onChange={(e) => setMobile(e.target.value)}
                      placeholder="+91 98XXXXXXXX"
                      className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#087A35]/30 focus:border-[#087A35]"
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
                      className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#087A35]/30 focus:border-[#087A35]"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Payment UTR / Reference (Optional)
                    </label>
                    <input
                      type="text"
                      value={utrNumber}
                      onChange={(e) => setUtrNumber(e.target.value)}
                      placeholder="UPI / UTR reference number"
                      className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#087A35]/30 focus:border-[#087A35]"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">City</label>
                    <input
                      type="text"
                      value={city}
                      onChange={(e) => setCity(e.target.value)}
                      placeholder="e.g., Gwalior"
                      className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#087A35]/30 focus:border-[#087A35]"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">State</label>
                    <input
                      type="text"
                      value={stateName}
                      onChange={(e) => setStateName(e.target.value)}
                      placeholder="e.g., Madhya Pradesh"
                      className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#087A35]/30 focus:border-[#087A35]"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Member Photo (for ID Card, max 300 KB)
                    </label>
                    <label className="flex items-center gap-2 rounded-xl border border-dashed border-slate-300 px-3.5 py-2 text-xs font-semibold text-slate-600 cursor-pointer hover:border-[#087A35]">
                      <Upload className="w-4 h-4 text-[#087A35]" />
                      <span className="truncate">{photoDataUrl ? 'Photo uploaded ✓' : 'Upload JPG / PNG photo'}</span>
                      <input type="file" accept="image/jpeg,image/png,image/webp" onChange={handlePhotoUpload} className="hidden" />
                    </label>
                  </div>

                  <div className="sm:col-span-2 lg:col-span-3">
                    <label className="block text-xs font-bold text-slate-700 mb-1">Address</label>
                    <input
                      type="text"
                      value={address}
                      onChange={(e) => setAddress(e.target.value)}
                      placeholder="Full residential / institutional address"
                      className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#087A35]/30 focus:border-[#087A35]"
                    />
                  </div>
                </div>

                <div className="pt-2 flex flex-wrap items-center justify-between gap-3">
                  <p className="text-xs text-slate-500">
                    Same Membership No. will appear automatically on both Certificate &amp; Member ID Card with scannable QR.
                  </p>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-[#087A35] hover:bg-[#06632B] disabled:opacity-60 text-white text-sm font-extrabold shadow-sm transition-colors"
                  >
                    {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <ShieldCheck className="w-4 h-4" />}
                    {submitting ? 'Generating Certificate & ID Card...' : 'Complete Membership & Get Certificate'}
                  </button>
                </div>
              </form>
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

          {verifiedMember && (
            <div className="space-y-6">
              <div
                className={`rounded-2xl border p-5 flex flex-wrap items-center justify-between gap-4 ${
                  verifiedMember.isExpired || verifiedMember.status === 'rejected'
                    ? 'border-amber-300 bg-amber-50'
                    : 'border-emerald-300 bg-emerald-50'
                }`}
              >
                <div className="flex items-center gap-3">
                  <ShieldCheck
                    className={`w-9 h-9 shrink-0 ${
                      verifiedMember.isExpired || verifiedMember.status === 'rejected'
                        ? 'text-amber-600'
                        : 'text-[#087A35]'
                    }`}
                  />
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
                      <span className="font-mono font-bold text-[#087A35]">{verifiedMember.membershipCode}</span> &nbsp;|&nbsp;{' '}
                      {verifiedMember.categoryLabel} ({verifiedMember.validityLabel})
                    </p>
                    <p className="text-xs text-slate-600 mt-0.5">
                      Date of Issue: <strong>{formatMembershipDate(verifiedMember.issuedAt)}</strong> &nbsp;|&nbsp; Valid Upto:{' '}
                      <strong>{verifiedMember.isLifetime ? 'Lifetime' : formatMembershipDate(verifiedMember.expiresAt)}</strong>
                    </p>
                  </div>
                </div>
                <span className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-white border border-emerald-200 text-xs font-extrabold text-[#087A35]">
                  <Users className="w-3.5 h-3.5" /> {org.orgName}
                </span>
              </div>

              <NgoMemberDocuments member={verifiedMember} org={org} defaultView="both" />
            </div>
          )}
        </div>
      )}
    </div>
  );
};
