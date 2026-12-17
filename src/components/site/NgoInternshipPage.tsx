import React, { useState } from 'react';
import {
  Award,
  BookOpen,
  Calendar,
  CheckCircle2,
  FileText,
  GraduationCap,
  Heart,
  HeartHandshake,
  Image as ImageIcon,
  Laptop,
  Mail,
  Phone,
  Send,
  ShieldCheck,
  Sprout,
  Stethoscope,
  Target,
  TrendingUp,
  Upload,
  User,
  Users,
  Wrench,
} from 'lucide-react';
import { validateUploadFile } from '../../utils/ngoUploadValidation';
import { useNgoLang } from '../../utils/ngoI18n';

const INDIAN_STATES = [
  'Andhra Pradesh', 'Arunachal Pradesh', 'Assam', 'Bihar', 'Chhattisgarh', 'Delhi', 'Goa', 'Gujarat',
  'Haryana', 'Himachal Pradesh', 'Jammu & Kashmir', 'Jharkhand', 'Karnataka', 'Kerala', 'Madhya Pradesh',
  'Maharashtra', 'Manipur', 'Meghalaya', 'Mizoram', 'Nagaland', 'Odisha', 'Punjab', 'Rajasthan', 'Sikkim',
  'Tamil Nadu', 'Telangana', 'Tripura', 'Uttar Pradesh', 'Uttarakhand', 'West Bengal',
];

const BENEFIT_PILLS = [
  { label: 'Work on Real Projects', icon: Wrench, cls: 'border-sky-200 bg-sky-50/80', iconCls: 'text-[#1D4ED8]' },
  { label: 'Skill Development', icon: TrendingUp, cls: 'border-amber-200 bg-amber-50/80', iconCls: 'text-[#087A35]' },
  { label: 'Experience Certificate', icon: Award, cls: 'border-purple-200 bg-purple-50/80', iconCls: 'text-[#6B21A8]' },
  { label: 'Social Leadership', icon: HeartHandshake, cls: 'border-emerald-200 bg-emerald-50/80', iconCls: 'text-[#087A35]' },
  { label: 'Mentorship & Guidance', icon: Users, cls: 'border-rose-200 bg-rose-50/80', iconCls: 'text-purple-700' },
  { label: 'Recognition & Recommendation', icon: ShieldCheck, cls: 'border-blue-200 bg-blue-50/80', iconCls: 'text-[#0B2545]' },
];

const SIDEBAR_DOMAINS = [
  { label: 'Education & EdTech', icon: GraduationCap, iconCls: 'text-[#1D4ED8]' },
  { label: 'Community Development', icon: Users, iconCls: 'text-[#087A35]' },
  { label: 'Health & Wellness', icon: Stethoscope, iconCls: 'text-rose-600' },
  { label: 'Environment & Cleanliness', icon: Sprout, iconCls: 'text-[#16A34A]' },
  { label: 'Women Empowerment', icon: Heart, iconCls: 'text-purple-700' },
  { label: 'Digital & Media', icon: Laptop, iconCls: 'text-[#0284C7]' },
  { label: 'Event & Volunteer Management', icon: Calendar, iconCls: 'text-rose-600' },
  { label: 'Research & Documentation', icon: BookOpen, iconCls: 'text-[#1E40AF]' },
];

const FORM_DOMAINS = [
  'Education',
  'Health',
  'Environment',
  'Women Empowerment',
  'Community Development',
  'Digital / Media',
  'Event Management',
  'Research',
];

export const NgoInternshipPage: React.FC<{
  siteSlug?: string;
  orgName: string;
  logoSrc: string;
}> = ({ siteSlug = 'growindiango', orgName, logoSrc }) => {
  const [form, setForm] = useState({
    fullName: '',
    dob: '',
    gender: 'Male' as 'Male' | 'Female' | 'Other',
    mobile: '',
    email: '',
    qualification: '',
    courseStream: '',
    yearSemester: '',
    institutionName: '',
    state: '',
    domains: [] as string[],
    mode: 'Online' as 'Online' | 'Offline' | 'Hybrid',
    duration: '',
    motivation: '',
    resumeFile: '',
    marksheetFile: '',
    photoFile: '',
    idProofFile: '',
    declared: false,
  });

  const lang = useNgoLang();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [submittedRef, setSubmittedRef] = useState<string | null>(null);

  const toggleDomain = (d: string) => {
    setForm((prev) => ({
      ...prev,
      domains: prev.domains.includes(d) ? prev.domains.filter((x) => x !== d) : [...prev.domains, d],
    }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (form.domains.length === 0) {
      setError('Please select at least one Preferred Internship Domain.');
      return;
    }
    if (form.motivation.trim().length < 50) {
      setError('Please explain why you want to do an internship with Grow India (min. 50 characters).');
      return;
    }
    if (!form.declared) {
      setError('Please accept the declaration before submitting.');
      return;
    }

    setBusy(true);
    try {
      const refCode = `GI-INT-${Date.now().toString().slice(-6)}`;
      const summary = [
        `Internship Application (Ref: ${refCode})`,
        `Applicant: ${form.fullName.trim()} | DOB: ${form.dob} | Gender: ${form.gender} | Mobile: ${form.mobile.trim()}`,
        `Education: ${form.qualification} — ${form.courseStream} (${form.yearSemester}) at ${form.institutionName.trim()}, ${form.state}`,
        `Preferences: Domains=[${form.domains.join(', ')}] | Mode=${form.mode} | Duration=${form.duration}`,
        `Documents: Resume=${form.resumeFile || 'Pending'}, Marksheet=${form.marksheetFile || 'Pending'}, Photo=${form.photoFile || 'Pending'}, ID=${form.idProofFile || 'Pending'}`,
        `Motivation: ${form.motivation.trim()}`,
      ].join('\n').slice(0, 1990);

      const res = await fetch(`/api/ngo/${encodeURIComponent(siteSlug)}/contact`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fullName: form.fullName.trim().slice(0, 160),
          email: form.email.trim(),
          mobile: form.mobile.trim(),
          subject: `Internship Application — ${form.fullName.trim()}`.slice(0, 160),
          message: summary,
        }),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => null);
        throw new Error(body?.error || 'Could not submit internship application. Please try again.');
      }
      setSubmittedRef(refCode);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Submission failed. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="mx-auto max-w-6xl overflow-hidden rounded-3xl border-2 border-sky-100 bg-white shadow-xl">
      {/* Top Identity Strip */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-100 bg-white px-5 py-4 sm:px-8">
        <div className="flex items-center gap-3">
          <img
            src={logoSrc}
            alt={orgName}
            onError={(e) => {
              const img = e.currentTarget as HTMLImageElement;
              if (!img.src.endsWith('/assets/grow-india-logo.svg')) img.src = '/assets/grow-india-logo.svg';
            }}
            className="h-14 w-14 shrink-0 object-contain"
          />
          <div>
            <p className="text-2xl font-black leading-none text-[#0B2545]">Grow India</p>
            <p className="mt-1 text-xs font-extrabold text-slate-700">Education and Social Welfare Foundation</p>
          </div>
        </div>
        <p className="text-xs font-black italic tracking-wide text-[#0B2545] sm:text-base">
          Learn <span className="text-[#087A35]">|</span> Serve <span className="text-[#087A35]">|</span> Lead <span className="text-[#087A35]">|</span> Create Impact
        </p>
      </div>

      {/* Hero Banner */}
      <div className="grid items-center gap-5 bg-gradient-to-r from-[#0B2545] via-[#1D4ED8] to-[#0284C7] px-5 py-6 text-white sm:px-8 lg:grid-cols-12">
        <div className="space-y-2 lg:col-span-7">
          <div className="flex items-center gap-3">
            <GraduationCap className="h-12 w-12 shrink-0 text-white" />
            <h1 className="text-3xl font-black leading-tight sm:text-4xl">
              Internship <span className="text-[#FACC15]">Program</span>
            </h1>
          </div>
          <p className="text-sm font-bold text-sky-100 sm:text-base">
            Gain Real-World Experience, Develop Your Skills &amp; Create Social Impact
          </p>
        </div>
        <div className="overflow-hidden rounded-2xl border-2 border-white/40 shadow-lg lg:col-span-5">
          <img
            src="/assets/mission-students.jpg"
            alt="Grow India Internship Program"
            className="h-44 w-full object-cover object-top"
            loading="lazy"
          />
        </div>
      </div>

      {/* 6 Benefit Cards Strip */}
      <div className="grid grid-cols-2 gap-2.5 bg-slate-50/70 px-5 py-4 sm:grid-cols-3 lg:grid-cols-6 sm:px-8">
        {BENEFIT_PILLS.map((b) => {
          const BIcon = b.icon;
          return (
            <div key={b.label} className={`flex flex-col items-center justify-center rounded-2xl border p-3 text-center shadow-2xs ${b.cls}`}>
              <BIcon className={`h-6 w-6 ${b.iconCls}`} />
              <span className="mt-1.5 text-xs font-black leading-tight text-[#0B2545]">{b.label}</span>
            </div>
          );
        })}
      </div>

      {/* Main 12-Col Body: Left Info Sidebar | Right Apply for Internship Form */}
      <div className="grid gap-6 p-5 sm:p-7 lg:grid-cols-12">
        {/* Left Sidebar (4 cols) */}
        <aside className="space-y-4 lg:col-span-4">
          <div className="rounded-2xl border border-sky-200 bg-sky-50/40 p-4 shadow-2xs">
            <div className="inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-[#0B2545] to-[#1D4ED8] px-4 py-1.5 text-xs font-black text-white shadow-xs">
              <Users className="h-4 w-4" />
              <span>Who Can Apply?</span>
            </div>
            <ul className="mt-3 space-y-2 text-xs font-bold text-[#0B2545]">
              {['Students (UG / PG / Diploma)', 'Fresh Graduates', 'Young Professionals', 'Volunteers from any discipline'].map((pt) => (
                <li key={pt} className="flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-[#087A35]" />
                  <span>{pt}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="rounded-2xl border border-sky-200 bg-white p-4 shadow-2xs">
            <div className="inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-[#0B2545] to-[#1D4ED8] px-4 py-1.5 text-xs font-black text-white shadow-xs">
              <Target className="h-4 w-4" />
              <span>Internship Domains</span>
            </div>
            <ul className="mt-3 space-y-2.5 text-xs font-extrabold text-[#0B2545]">
              {SIDEBAR_DOMAINS.map((dom) => {
                const DIcon = dom.icon;
                return (
                  <li key={dom.label} className="flex items-center gap-2.5">
                    <DIcon className={`h-4 w-4 shrink-0 ${dom.iconCls}`} />
                    <span>{dom.label}</span>
                  </li>
                );
              })}
            </ul>
          </div>

          <div className="rounded-2xl border border-emerald-200 bg-emerald-50/40 p-4 shadow-2xs">
            <div className="inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-[#0B2545] to-[#1D4ED8] px-4 py-1.5 text-xs font-black text-white shadow-xs">
              <Award className="h-4 w-4 text-[#FACC15]" />
              <span>Program Highlights</span>
            </div>
            <ul className="mt-3 space-y-2 text-xs font-bold text-[#0B2545]">
              {[
                'Flexible (Online / Offline / Hybrid)',
                'Short-term & Long-term Options',
                'Work with Expert Teams',
                'Get an Internship Certificate',
                'Build a Meaningful Portfolio',
              ].map((h) => (
                <li key={h} className="flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-[#087A35]" />
                  <span>{h}</span>
                </li>
              ))}
            </ul>
          </div>
        </aside>

        {/* Right Form Panel (8 cols) */}
        <div className="lg:col-span-8">
          <div className="mb-5 flex justify-center">
            <div className="inline-flex items-center gap-2.5 rounded-full border-x-8 border-[#FF8A00] bg-gradient-to-r from-[#0B2545] via-[#1D4ED8] to-[#0B2545] px-7 py-2 text-lg font-black text-white shadow-md sm:text-xl">
              <Users className="h-5 w-5" />
              <span>Apply for <span className="text-[#FACC15]">Internship</span></span>
            </div>
          </div>

          {submittedRef ? (
            <div className="rounded-3xl border-2 border-emerald-200 bg-emerald-50/50 p-8 text-center">
              <div className="mx-auto grid h-16 w-16 place-items-center rounded-full bg-emerald-100 text-[#087A35]">
                <CheckCircle2 className="h-9 w-9" />
              </div>
              <h2 className="mt-4 text-2xl font-black text-[#0B2545]">Internship Application Submitted!</h2>
              <p className="mt-2 text-sm font-semibold text-slate-600">
                Application Reference: <strong className="font-mono text-[#581C87]">{submittedRef}</strong>
              </p>
              <p className="mx-auto mt-3 max-w-md text-xs font-semibold text-slate-700">
                Thank you for applying to the Grow India Internship Program. Our team will review your profile and contact you at <strong>{form.email}</strong>.
              </p>
              <button
                type="button"
                onClick={() => setSubmittedRef(null)}
                className="mt-5 rounded-full bg-gradient-to-r from-[#581C87] to-[#7E22CE] px-6 py-2.5 text-xs font-black text-white shadow"
              >
                Submit Another Application
              </button>
            </div>
          ) : (
            <form onSubmit={(e) => void handleSubmit(e)} className="space-y-5">
              {error && (
                <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-bold text-rose-800">
                  {error}
                </div>
              )}

              {/* 1. Personal Information */}
              <section className="relative rounded-2xl border border-emerald-200 bg-white px-4 pb-4 pt-6 shadow-2xs">
                <div className="absolute -top-3 left-4 inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-[#065F2A] to-[#16A34A] px-3.5 py-1 text-xs font-black text-white">
                  <User className="h-3.5 w-3.5" /> 1. Personal Information
                </div>
                <div className="grid gap-3 sm:grid-cols-12">
                  <label className="text-xs font-extrabold text-[#0B2545] sm:col-span-5">
                    Full Name <span className="text-rose-600">*</span>
                    <input required value={form.fullName} onChange={(e) => setForm((f) => ({ ...f, fullName: e.target.value }))} placeholder="Enter your full name" className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-normal focus:border-[#087A35] focus:outline-hidden" />
                  </label>
                  <label className="text-xs font-extrabold text-[#0B2545] sm:col-span-3">
                    Date of Birth <span className="text-rose-600">*</span>
                    <input required type="date" value={form.dob} onChange={(e) => setForm((f) => ({ ...f, dob: e.target.value }))} className="mt-1 w-full rounded-xl border border-slate-300 px-2.5 py-2 text-sm font-normal focus:border-[#087A35] focus:outline-hidden" />
                  </label>
                  <div className="text-xs font-extrabold text-[#0B2545] sm:col-span-4">
                    <span>Gender <span className="text-rose-600">*</span></span>
                    <div className="mt-2 flex gap-3">
                      {(['Male', 'Female', 'Other'] as const).map((g) => (
                        <label key={g} className="inline-flex cursor-pointer items-center gap-1.5 text-xs font-semibold text-slate-700">
                          <input type="radio" name="int-gender" checked={form.gender === g} onChange={() => setForm((f) => ({ ...f, gender: g }))} className="accent-[#087A35]" />
                          {g}
                        </label>
                      ))}
                    </div>
                  </div>
                  <label className="text-xs font-extrabold text-[#0B2545] sm:col-span-6">
                    Mobile Number <span className="text-rose-600">*</span>
                    <div className="relative mt-1">
                      <Phone className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-purple-600" />
                      <input required type="tel" pattern="[0-9]{10}" maxLength={10} value={form.mobile} onChange={(e) => setForm((f) => ({ ...f, mobile: e.target.value.replace(/\D/g, '').slice(0, 10) }))} placeholder="Enter 10-digit mobile number" className="w-full rounded-xl border border-slate-300 py-2 pl-9 pr-3 text-sm font-normal focus:border-[#087A35] focus:outline-hidden" />
                    </div>
                  </label>
                  <label className="text-xs font-extrabold text-[#0B2545] sm:col-span-6">
                    Email Address <span className="text-rose-600">*</span>
                    <div className="relative mt-1">
                      <Mail className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-purple-600" />
                      <input required type="email" value={form.email} onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))} placeholder="Enter your email address" className="w-full rounded-xl border border-slate-300 py-2 pl-9 pr-3 text-sm font-normal focus:border-[#087A35] focus:outline-hidden" />
                    </div>
                  </label>
                </div>
              </section>

              {/* 2. Education Details */}
              <section className="relative rounded-2xl border border-sky-200 bg-white px-4 pb-4 pt-6 shadow-2xs">
                <div className="absolute -top-3 left-4 inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-[#0B2545] to-[#1D4ED8] px-3.5 py-1 text-xs font-black text-white">
                  <GraduationCap className="h-3.5 w-3.5" /> 2. Education Details
                </div>
                <div className="grid gap-3 sm:grid-cols-12">
                  <label className="text-xs font-extrabold text-[#0B2545] sm:col-span-4">
                    Highest Qualification <span className="text-rose-600">*</span>
                    <select required value={form.qualification} onChange={(e) => setForm((f) => ({ ...f, qualification: e.target.value }))} className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-normal">
                      <option value="">Select qualification</option>
                      {['12th / Diploma', 'Undergraduate (UG)', 'Graduate', 'Postgraduate (PG)', 'Doctorate / PhD'].map((q) => <option key={q} value={q}>{q}</option>)}
                    </select>
                  </label>
                  <label className="text-xs font-extrabold text-[#0B2545] sm:col-span-4">
                    Course / Stream <span className="text-rose-600">*</span>
                    <input required value={form.courseStream} onChange={(e) => setForm((f) => ({ ...f, courseStream: e.target.value }))} placeholder="e.g., B.Tech / B.A. / MBA / MSW" className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-normal" />
                  </label>
                  <label className="text-xs font-extrabold text-[#0B2545] sm:col-span-4">
                    Year / Semester <span className="text-rose-600">*</span>
                    <select required value={form.yearSemester} onChange={(e) => setForm((f) => ({ ...f, yearSemester: e.target.value }))} className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-normal">
                      <option value="">Select year / semester</option>
                      {['1st Year', '2nd Year', '3rd Year', 'Final Year', 'Completed / Graduate'].map((y) => <option key={y} value={y}>{y}</option>)}
                    </select>
                  </label>
                  <label className="text-xs font-extrabold text-[#0B2545] sm:col-span-7">
                    Organisation / University Name <span className="text-rose-600">*</span>
                    <input required value={form.institutionName} onChange={(e) => setForm((f) => ({ ...f, institutionName: e.target.value }))} placeholder="Enter organisation / university name" className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-normal" />
                  </label>
                  <label className="text-xs font-extrabold text-[#0B2545] sm:col-span-5">
                    State <span className="text-rose-600">*</span>
                    <select required value={form.state} onChange={(e) => setForm((f) => ({ ...f, state: e.target.value }))} className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-normal">
                      <option value="">Select state</option>
                      {INDIAN_STATES.map((st) => <option key={st} value={st}>{st}</option>)}
                    </select>
                  </label>
                </div>
              </section>

              {/* 3. Internship Preferences */}
              <section className="relative rounded-2xl border border-emerald-200 bg-white px-4 pb-4 pt-6 shadow-2xs">
                <div className="absolute -top-3 left-4 inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-[#065F2A] to-[#16A34A] px-3.5 py-1 text-xs font-black text-white">
                  <Target className="h-3.5 w-3.5" /> 3. Internship Preferences
                </div>
                <p className="text-xs font-extrabold text-[#0B2545]">
                  Preferred Internship Domain(s) <span className="text-rose-600">*</span> <span className="font-normal text-slate-500">(You can select multiple)</span>
                </p>
                <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
                  {FORM_DOMAINS.map((dom) => {
                    const checked = form.domains.includes(dom);
                    return (
                      <label key={dom} className={`flex cursor-pointer items-center gap-1.5 rounded-xl border px-2.5 py-2 text-[11px] font-extrabold ${checked ? 'border-[#087A35] bg-emerald-50 text-[#065F2A]' : 'border-slate-200 bg-slate-50/40 text-[#0B2545]'}`}>
                        <input type="checkbox" checked={checked} onChange={() => toggleDomain(dom)} className="h-3.5 w-3.5 accent-[#087A35]" />
                        <span>{dom}</span>
                      </label>
                    );
                  })}
                </div>

                <div className="mt-3.5 grid gap-3 sm:grid-cols-12">
                  <div className="text-xs font-extrabold text-[#0B2545] sm:col-span-6">
                    <span>Preferred Mode <span className="text-rose-600">*</span></span>
                    <div className="mt-2 flex gap-4">
                      {(['Online', 'Offline', 'Hybrid'] as const).map((m) => (
                        <label key={m} className="inline-flex cursor-pointer items-center gap-1.5 text-xs font-bold text-slate-700">
                          <input type="radio" name="int-mode" checked={form.mode === m} onChange={() => setForm((f) => ({ ...f, mode: m }))} className="accent-[#6B21A8]" />
                          {m}
                        </label>
                      ))}
                    </div>
                  </div>
                  <label className="text-xs font-extrabold text-[#0B2545] sm:col-span-6">
                    Preferred Duration <span className="text-rose-600">*</span>
                    <select required value={form.duration} onChange={(e) => setForm((f) => ({ ...f, duration: e.target.value }))} className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-normal">
                      <option value="">Select duration (e.g., 1 Month / 3 Months / 6 Months)</option>
                      {['1 Month', '2 Months', '3 Months', '6 Months'].map((dur) => <option key={dur} value={dur}>{dur}</option>)}
                    </select>
                  </label>
                  <label className="text-xs font-extrabold text-[#0B2545] sm:col-span-12">
                    Why do you want to do an internship with Grow India? <span className="text-rose-600">*</span>
                    <div className="relative mt-1">
                      <textarea required rows={3} maxLength={500} value={form.motivation} onChange={(e) => setForm((f) => ({ ...f, motivation: e.target.value }))} placeholder="Write your interest, goals and what you expect to learn (min. 50 characters)" className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-normal" />
                      <span className="absolute bottom-2 right-3 text-[10px] font-bold text-slate-400">{form.motivation.length} / 500</span>
                    </div>
                  </label>
                </div>
              </section>

              {/* 4. Document Upload */}
              <section className="relative rounded-2xl border border-sky-200 bg-white px-4 pb-4 pt-6 shadow-2xs">
                <div className="absolute -top-3 left-4 inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-[#0B2545] to-[#1D4ED8] px-3.5 py-1 text-xs font-black text-white">
                  <Upload className="h-3.5 w-3.5" /> 4. Document Upload (PDF / JPG / PNG – Max 5 MB Each)
                </div>
                <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
                  {([
                    { key: 'resumeFile' as const, label: 'Resume / CV', icon: FileText, accept: '.pdf,.jpg,.jpeg,.png,.webp,application/pdf,image/jpeg,image/png,image/webp', imageOnly: false },
                    { key: 'marksheetFile' as const, label: 'Educational Certificate / Marksheet', icon: GraduationCap, accept: '.pdf,.jpg,.jpeg,.png,.webp,application/pdf,image/jpeg,image/png,image/webp', imageOnly: false },
                    { key: 'photoFile' as const, label: 'Passport Size Photo', icon: ImageIcon, accept: '.jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp', imageOnly: true },
                    { key: 'idProofFile' as const, label: 'ID Proof (Aadhaar / Voter / Other)', icon: ShieldCheck, accept: '.pdf,.jpg,.jpeg,.png,.webp,application/pdf,image/jpeg,image/png,image/webp', imageOnly: false },
                  ]).map((doc) => {
                    const DIcon = doc.icon;
                    return (
                      <label key={doc.key} className="flex cursor-pointer flex-col items-center justify-between rounded-2xl border-2 border-dashed border-sky-300 bg-sky-50/30 p-3 text-center hover:border-purple-500">
                        <DIcon className="h-6 w-6 text-[#1E3A8A]" />
                        <p className="mt-1.5 text-[11px] font-black leading-snug text-[#0B2545]">{doc.label} <span className="text-rose-600">*</span></p>
                        <span className="mt-2 inline-flex items-center gap-1 rounded-lg bg-gradient-to-r from-[#581C87] to-[#7E22CE] px-3 py-1 text-[10px] font-extrabold text-white">
                          <Upload className="h-3 w-3" /> Upload File
                        </span>
                        {form[doc.key] && <p className="mt-1 max-w-full truncate text-[10px] font-bold text-[#087A35]">✓ {form[doc.key]}</p>}
                        <input
                          type="file"
                          accept={doc.accept}
                          className="hidden"
                          onChange={(e) => {
                            const file = e.target.files?.[0];
                            if (!file) {
                              setForm((f) => ({ ...f, [doc.key]: '' }));
                              return;
                            }
                            const check = validateUploadFile(file, {
                              lang,
                              allowedMimeTypes: doc.imageOnly ? ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'] : undefined,
                              allowedExtensions: doc.imageOnly ? ['.jpg', '.jpeg', '.png', '.webp'] : undefined,
                            });
                            if (!check.valid) {
                              setUploadError(check.error || 'Invalid file selected.');
                              setForm((f) => ({ ...f, [doc.key]: '' }));
                              e.target.value = '';
                              return;
                            }
                            setUploadError(null);
                            setForm((f) => ({ ...f, [doc.key]: file.name }));
                          }}
                        />
                      </label>
                    );
                  })}
                </div>
                {uploadError && (
                  <p role="alert" className="mt-3 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs font-bold text-rose-700">
                    {uploadError}
                  </p>
                )}
              </section>

              {/* 5. Declaration */}
              <section className="relative rounded-2xl border border-emerald-200 bg-white px-4 pb-4 pt-6 shadow-2xs">
                <div className="absolute -top-3 left-4 inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-[#065F2A] to-[#16A34A] px-3.5 py-1 text-xs font-black text-white">
                  <ShieldCheck className="h-3.5 w-3.5" /> 5. Declaration
                </div>
                <label className="flex cursor-pointer items-start gap-2 text-xs font-semibold text-slate-700">
                  <input type="checkbox" checked={form.declared} onChange={(e) => setForm((f) => ({ ...f, declared: e.target.checked }))} className="mt-0.5 h-4 w-4 shrink-0 accent-[#087A35]" />
                  <span>
                    I hereby declare that the information provided is true and correct. I am interested in undertaking an internship with Grow India Education and Social Welfare Foundation and agree to abide by its policies. <span className="text-rose-600">*</span>
                  </span>
                </label>
              </section>

              {/* Purple Submit Button */}
              <div className="flex justify-center pt-1">
                <button
                  type="submit"
                  disabled={busy}
                  className="inline-flex w-full max-w-md cursor-pointer items-center justify-center gap-2 rounded-full bg-gradient-to-r from-[#581C87] via-[#7E22CE] to-[#6B21A8] px-8 py-3.5 text-base font-black text-white shadow-lg transition hover:-translate-y-0.5 hover:brightness-110 disabled:opacity-60"
                >
                  <Send className="h-5 w-5" />
                  <span>{busy ? 'Submitting Application…' : 'Submit Internship Application'}</span>
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </section>
  );
};
