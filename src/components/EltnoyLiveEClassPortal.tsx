import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Building2,
  CheckCircle2,
  Coins,
  CreditCard,
  GraduationCap,
  Loader2,
  Lock,
  MessageSquare,
  Play,
  Radio,
  ShieldCheck,
  Sparkles,
  Video,
} from 'lucide-react';
import { apiRequest } from '../api';
import {
  EClassInstitute,
  EClassOrgKind,
  FeePlanType,
  LiveEClassEnrollment,
  readEClassCatalog,
  recordEClassEnrollment,
} from './workspace/LiveEClassDashboardSection';

export interface EltnoyLiveEClassPortalProps {
  onHome: () => void;
  onEnquiry: () => void;
  onInstituteLogin?: () => void;
}

export const EltnoyLiveEClassPortal: React.FC<EltnoyLiveEClassPortalProps> = ({
  onHome,
  onEnquiry,
  onInstituteLogin,
}) => {
  const [catalog, setCatalog] = useState(() => readEClassCatalog());
  const [kindFilter, setKindFilter] = useState<'all' | EClassOrgKind>('all');

  const filteredInstitutes = useMemo(() => {
    if (kindFilter === 'all') return catalog.institutes;
    return catalog.institutes.filter((inst) => inst.kind === kindFilter);
  }, [catalog.institutes, kindFilter]);

  const [selectedInstituteId, setSelectedInstituteId] = useState<string>(
    () => catalog.institutes[0]?.id ?? ''
  );

  const selectedInstitute: EClassInstitute | undefined = useMemo(() => {
    return (
      filteredInstitutes.find((inst) => inst.id === selectedInstituteId) ??
      filteredInstitutes[0] ??
      catalog.institutes[0]
    );
  }, [catalog.institutes, filteredInstitutes, selectedInstituteId]);

  const [selectedPlan, setSelectedPlan] = useState<FeePlanType>('monthly');
  const [studentName, setStudentName] = useState('');
  const [rollNo, setRollNo] = useState('');
  const [mobile, setMobile] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const res = await apiRequest<{ institutes: EClassInstitute[] }>(
          '/api/public/live-eclass/catalog'
        );
        if (cancelled || !Array.isArray(res.institutes) || res.institutes.length === 0) return;
        const dbInstitutes: EClassInstitute[] = res.institutes.map((inst) => ({
          ...inst,
          creditLedger: Array.isArray(inst.creditLedger) ? inst.creditLedger : [],
          sessions: Array.isArray(inst.sessions) ? inst.sessions : [],
          source: 'db',
        }));
        const dbIds = new Set(dbInstitutes.map((i) => i.id));
        const dbCodes = new Set(
          dbInstitutes.map((i) => i.centerCode).filter((c): c is string => Boolean(c))
        );
        setCatalog((prev) => ({
          ...prev,
          institutes: [
            ...dbInstitutes,
            ...prev.institutes.filter(
              (inst) => !dbIds.has(inst.id) && (!inst.centerCode || !dbCodes.has(inst.centerCode))
            ),
          ],
        }));
        setSelectedInstituteId((current) => current || dbInstitutes[0]?.id || '');
      } catch {
        // Keep local/seed catalog when backend is unavailable
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  // Active Student Classroom state after fee payment
  const [activeStudentRoom, setActiveStudentRoom] = useState<{
    institute: EClassInstitute;
    studentName: string;
    rollNo: string;
    plan: FeePlanType;
    amountPaid: number;
  } | null>(null);
  const [doubtInput, setDoubtInput] = useState('');
  const [doubts, setDoubts] = useState<Array<{ sender: string; text: string; time: string }>>([
    {
      sender: 'Faculty Desk',
      text: 'Welcome to Live E-Class! Ask your doubts here during the session.',
      time: 'Live',
    },
  ]);

  const selectedFeeAmount = selectedInstitute
    ? selectedPlan === 'monthly'
      ? selectedInstitute.monthlyFee
      : selectedInstitute.yearlyFee
    : 0;

  const yearlySavings = selectedInstitute
    ? Math.max(0, selectedInstitute.monthlyFee * 12 - selectedInstitute.yearlyFee)
    : 0;

  const handleStudentPayAndJoin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedInstitute || submitting) return;
    if (!studentName.trim() || !rollNo.trim()) {
      setErrorMsg('Please enter Student Full Name and Roll No. / OTR ID to proceed.');
      return;
    }
    setErrorMsg(null);
    setSubmitting(true);

    try {
      let amountPaid = selectedFeeAmount;
      if (selectedInstitute.source === 'db') {
        const res = await apiRequest<{ enrollment: LiveEClassEnrollment }>(
          '/api/public/live-eclass/enroll',
          {
            method: 'POST',
            body: JSON.stringify({
              instituteId: selectedInstitute.id,
              studentName: studentName.trim(),
              rollNo: rollNo.trim(),
              mobile: mobile.trim(),
              plan: selectedPlan,
            }),
          }
        );
        if (typeof res.enrollment?.amount === 'number' && res.enrollment.amount > 0) {
          amountPaid = res.enrollment.amount;
        }
      } else {
        recordEClassEnrollment({
          instituteId: selectedInstitute.id,
          studentName: studentName.trim(),
          rollNo: rollNo.trim(),
          mobile: mobile.trim(),
          plan: selectedPlan,
          amount: selectedFeeAmount,
        });
        setCatalog(readEClassCatalog());
      }

      setActiveStudentRoom({
        institute: selectedInstitute,
        studentName: studentName.trim(),
        rollNo: rollNo.trim(),
        plan: selectedPlan,
        amountPaid,
      });
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to process enrollment right now. Please try again.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleSendDoubt = (e: React.FormEvent) => {
    e.preventDefault();
    if (!doubtInput.trim() || !activeStudentRoom) return;
    setDoubts((prev) => [
      ...prev,
      {
        sender: activeStudentRoom.studentName,
        text: doubtInput.trim(),
        time: new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }),
      },
    ]);
    setDoubtInput('');
  };

  // Student Live E-Class Room View
  if (activeStudentRoom) {
    const activeSession = activeStudentRoom.institute.sessions[0];
    return (
      <div className="min-h-screen bg-slate-950 text-white">
        <div className="border-b border-slate-800 bg-slate-900/90 px-4 py-3.5 sm:px-6">
          <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setActiveStudentRoom(null)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-slate-800 px-3 py-1.5 text-xs font-semibold text-slate-200 hover:bg-slate-700"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                Exit Class
              </button>
              <div>
                <div className="flex items-center gap-2">
                  <span className="inline-flex items-center gap-1 rounded-full bg-rose-600 px-2 py-0.5 text-[10px] font-bold uppercase">
                    <Radio className="h-3 w-3 animate-pulse" />
                    LIVE E-CLASS
                  </span>
                  <h1 className="text-sm font-bold sm:text-base">
                    {activeStudentRoom.institute.name}
                  </h1>
                </div>
                <p className="text-xs text-slate-400">
                  {activeSession?.title ?? activeStudentRoom.institute.batchTitle} •{' '}
                  {activeStudentRoom.institute.instructorName}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 text-xs">
              <span className="rounded-full bg-emerald-500/20 border border-emerald-400/30 px-3 py-1 font-semibold text-emerald-300">
                Fee Paid: ₹{activeStudentRoom.amountPaid.toLocaleString('en-IN')} (
                {activeStudentRoom.plan === 'yearly' ? 'One-Time Yearly' : 'Monthly'})
              </span>
              <span className="hidden sm:inline rounded-full bg-slate-800 px-3 py-1 text-slate-300">
                {activeStudentRoom.studentName} • {activeStudentRoom.rollNo}
              </span>
            </div>
          </div>
        </div>

        <div className="mx-auto grid max-w-7xl grid-cols-1 gap-6 p-4 sm:p-6 lg:grid-cols-12">
          <div className="lg:col-span-8 space-y-4">
            <div className="flex min-h-[380px] flex-col justify-between rounded-2xl border border-slate-800 bg-gradient-to-br from-slate-900 via-slate-900 to-[#0c2b2c] p-6">
              <div className="flex items-center justify-between text-xs text-slate-300">
                <span>Faculty Broadcast • {activeStudentRoom.institute.instructorName}</span>
                {activeSession?.recorded ? (
                  <span className="rounded-full bg-amber-500/20 border border-amber-400/30 px-2.5 py-0.5 text-amber-300 font-semibold">
                    Cloud Recorded • Available in LMS
                  </span>
                ) : (
                  <span className="rounded-full bg-slate-800 px-2.5 py-0.5 text-slate-300">
                    Live Interactive Classroom
                  </span>
                )}
              </div>

              <div className="my-10 text-center">
                <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-full bg-teal-500/20 border border-teal-400/40 text-teal-300">
                  <Video className="h-10 w-10" />
                </div>
                <h2 className="mt-4 text-xl font-bold">
                  {activeSession?.title ?? activeStudentRoom.institute.batchTitle}
                </h2>
                <p className="mt-1 text-sm text-slate-400">
                  Connected to {activeStudentRoom.institute.name} ({activeStudentRoom.institute.city}
                  )
                </p>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-800 pt-4 text-xs text-slate-400">
                <span>Direct fee receipt synced to organisation dashboard</span>
                <span>Unified Academy &amp; School LMS Ready</span>
              </div>
            </div>
          </div>

          <div className="lg:col-span-4 flex flex-col rounded-2xl border border-slate-800 bg-slate-900 p-4">
            <div className="mb-3 flex items-center gap-2 border-b border-slate-800 pb-3 text-sm font-bold">
              <MessageSquare className="h-4 w-4 text-teal-400" />
              Live Classroom Doubts &amp; Q&amp;A
            </div>
            <div className="flex-1 space-y-3 overflow-y-auto max-h-[300px] pr-1">
              {doubts.map((d, idx) => (
                <div key={idx} className="rounded-xl bg-slate-800/80 p-3 text-xs">
                  <div className="flex items-center justify-between text-teal-300 font-semibold">
                    <span>{d.sender}</span>
                    <span className="text-[10px] text-slate-400">{d.time}</span>
                  </div>
                  <p className="mt-1 text-slate-200">{d.text}</p>
                </div>
              ))}
            </div>
            <form onSubmit={handleSendDoubt} className="mt-3 flex gap-2">
              <input
                type="text"
                value={doubtInput}
                onChange={(e) => setDoubtInput(e.target.value)}
                placeholder="Ask faculty a doubt..."
                className="flex-1 rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white focus:border-teal-500 focus:outline-none"
              />
              <button
                type="submit"
                className="rounded-xl bg-teal-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-teal-500"
              >
                Send
              </button>
            </form>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      {/* Top Hero */}
      <div className="bg-gradient-to-br from-[#061A33] via-[#0B3B49] to-[#0E6251] text-white">
        <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
          <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
            <button
              type="button"
              onClick={onHome}
              className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-white/20 transition"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Back to ELTNOY Home
            </button>
            <button
              type="button"
              onClick={onEnquiry}
              className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3.5 py-1.5 text-xs font-semibold text-emerald-200 hover:bg-white/20 transition"
            >
              Need Help? Visitor Enquiry
            </button>
          </div>

          <div className="grid grid-cols-1 gap-8 lg:grid-cols-12 lg:items-center">
            <div className="lg:col-span-7 space-y-4">
              <div className="inline-flex items-center gap-2 rounded-full bg-white/15 px-3.5 py-1 text-xs font-semibold text-emerald-200">
                <Sparkles className="h-3.5 w-3.5" />
                ELTNOY Live E-Class • Exclusively for Academies &amp; Schools
              </div>
              <h1 className="text-3xl font-extrabold tracking-tight sm:text-4xl">
                Join Your Academy or School Live E-Class
              </h1>
              <p className="text-sm sm:text-base text-slate-200 max-w-2xl">
                Students pay Monthly or One-Time Yearly fees directly to their respective Academy or
                School. Organisation owners manage fees, recharge ELTNOY Recording Credits, and host
                classes securely from inside their authenticated Organisation Dashboard.
              </p>
              <div className="flex flex-wrap gap-3 pt-1">
                <a
                  href="#student-join-section"
                  className="inline-flex items-center gap-2 rounded-xl bg-white px-5 py-2.5 text-sm font-bold text-[#061A33] shadow hover:bg-slate-100 transition"
                >
                  <GraduationCap className="h-4 w-4" />
                  Student Fee &amp; Join E-Class
                </a>
                <button
                  type="button"
                  onClick={onInstituteLogin ?? onHome}
                  className="inline-flex items-center gap-2 rounded-xl border border-white/25 bg-white/10 px-5 py-2.5 text-sm font-bold text-white hover:bg-white/20 transition"
                >
                  <Lock className="h-4 w-4" />
                  Organisation Dashboard Login
                  <ArrowRight className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="lg:col-span-5 grid grid-cols-2 gap-3">
              <div className="rounded-2xl border border-white/15 bg-white/10 p-4 backdrop-blur-sm">
                <CreditCard className="h-5 w-5 text-amber-300" />
                <div className="mt-2 text-sm font-bold">Monthly / Yearly Fee</div>
                <p className="mt-1 text-xs text-slate-200">
                  Respective Academy or School sets its own rates inside its dashboard.
                </p>
              </div>
              <div className="rounded-2xl border border-white/15 bg-white/10 p-4 backdrop-blur-sm">
                <Coins className="h-5 w-5 text-amber-300" />
                <div className="mt-2 text-sm font-bold">Recording Credits</div>
                <p className="mt-1 text-xs text-slate-200">
                  Managed securely inside Organisation Dashboard for cloud LMS replay.
                </p>
              </div>
              <div className="rounded-2xl border border-white/15 bg-white/10 p-4 backdrop-blur-sm">
                <BookOpen className="h-5 w-5 text-emerald-300" />
                <div className="mt-2 text-sm font-bold">Shared ERP &amp; LMS</div>
                <p className="mt-1 text-xs text-slate-200">
                  Unified ERP &amp; LMS engine powering both Academies &amp; Schools.
                </p>
              </div>
              <div className="rounded-2xl border border-white/15 bg-white/10 p-4 backdrop-blur-sm">
                <ShieldCheck className="h-5 w-5 text-emerald-300" />
                <div className="mt-2 text-sm font-bold">NGO Policy</div>
                <p className="mt-1 text-xs text-slate-200">
                  NGOs use Live Meet only (strictly non-recording with PDF board).
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Main Content */}
      <div
        id="student-join-section"
        className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8 space-y-8"
      >
        {/* Gated Institute Host Portal Notice Banner */}
        <div className="flex flex-col gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3.5">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#0B1F3A] text-emerald-300">
              <Lock className="h-5 w-5" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-base font-bold text-slate-900">
                  Are you a School or Academy Owner / Faculty?
                </h2>
                <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-600">
                  Dashboard-Only Controls
                </span>
              </div>
              <p className="mt-1 text-xs sm:text-sm text-slate-600">
                Fee configuration (Monthly / One-Time Yearly), ELTNOY Recording Credit recharges,
                and Live E-Class hosting are protected inside your authenticated{' '}
                <strong>Organisation Dashboard → Live E-Class</strong> section.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onInstituteLogin ?? onHome}
            className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-[#0B1F3A] px-5 py-2.5 text-sm font-bold text-white shadow hover:bg-[#13325b] transition"
          >
            Login to Organisation Dashboard
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>

        {/* Student Selector + Payment & Join */}
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-12 items-start">
          {/* Left: Academy & School Directory */}
          <div className="lg:col-span-7 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-xl font-extrabold text-slate-900">
                1. Select Your Academy or School
              </h2>
              <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1 shadow-sm">
                {(
                  [
                    { id: 'all', label: 'All' },
                    { id: 'academy', label: 'Academy' },
                    { id: 'school', label: 'School' },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setKindFilter(item.id)}
                    className={`rounded-lg px-3.5 py-1.5 text-xs font-bold transition ${
                      kindFilter === item.id
                        ? 'bg-[#0D6E64] text-white'
                        : 'text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              {filteredInstitutes.map((inst) => {
                const isSelected = selectedInstitute?.id === inst.id;
                const liveCount = inst.sessions.filter((s) => s.status === 'live').length;
                return (
                  <button
                    key={inst.id}
                    type="button"
                    onClick={() => setSelectedInstituteId(inst.id)}
                    className={`text-left rounded-2xl border-2 p-5 transition shadow-sm bg-white ${
                      isSelected
                        ? 'border-[#0D6E64] ring-2 ring-[#0D6E64]/15'
                        : 'border-slate-200 hover:border-slate-300'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold uppercase ${
                          inst.kind === 'school'
                            ? 'bg-amber-50 text-amber-800'
                            : 'bg-teal-50 text-teal-800'
                        }`}
                      >
                        {inst.kind === 'school' ? (
                          <Building2 className="h-3 w-3" />
                        ) : (
                          <GraduationCap className="h-3 w-3" />
                        )}
                        {inst.kind}
                      </span>
                      <span className="text-xs text-slate-500">{inst.city}</span>
                    </div>

                    <div className="mt-3 text-base font-bold text-slate-900">{inst.name}</div>
                    <div className="mt-0.5 text-xs text-slate-600">{inst.batchTitle}</div>

                    {liveCount > 0 && (
                      <div className="mt-2.5 inline-flex items-center gap-1.5 rounded-full bg-rose-50 px-2.5 py-0.5 text-[11px] font-bold text-rose-700">
                        <Radio className="h-3 w-3 animate-pulse" />
                        {liveCount} Live Class Active
                      </div>
                    )}

                    <div className="mt-4 flex items-end justify-between border-t border-slate-100 pt-3">
                      <div>
                        <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                          Monthly
                        </div>
                        <div className="text-sm font-extrabold text-[#0D6E64]">
                          ₹{inst.monthlyFee.toLocaleString('en-IN')}/mo
                        </div>
                      </div>
                      <div className="text-right">
                        <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                          One-Time Yearly
                        </div>
                        <div className="text-sm font-extrabold text-slate-900">
                          ₹{inst.yearlyFee.toLocaleString('en-IN')}/yr
                        </div>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Right: Student Direct Fee Payment & Join Card */}
          <div className="lg:col-span-5">
            {selectedInstitute && (
              <div className="overflow-hidden rounded-2xl border-2 border-[#0D6E64] bg-white shadow-lg">
                <div className="bg-[#0D6E64] px-6 py-5 text-white">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-emerald-200">
                    Direct Fee to Respective Organisation
                  </div>
                  <h3 className="mt-1 text-xl font-extrabold">{selectedInstitute.name}</h3>
                  <p className="text-xs text-emerald-100">{selectedInstitute.batchTitle}</p>
                </div>

                <form onSubmit={(e) => void handleStudentPayAndJoin(e)} className="p-6 space-y-4">
                  <div>
                    <div className="text-xs font-bold text-slate-700 mb-2">
                      Choose Fee Plan (Set by {selectedInstitute.name})
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      <button
                        type="button"
                        onClick={() => setSelectedPlan('monthly')}
                        className={`rounded-xl border-2 p-3.5 text-left transition ${
                          selectedPlan === 'monthly'
                            ? 'border-[#0D6E64] bg-teal-50/60'
                            : 'border-slate-200 hover:border-slate-300'
                        }`}
                      >
                        <div className="text-xs font-bold text-slate-700">Monthly Fee</div>
                        <div className="mt-1 text-xl font-extrabold text-[#0D6E64]">
                          ₹{selectedInstitute.monthlyFee.toLocaleString('en-IN')}
                        </div>
                        <div className="text-[11px] text-slate-500">Billed monthly</div>
                      </button>

                      <button
                        type="button"
                        onClick={() => setSelectedPlan('yearly')}
                        className={`relative rounded-xl border-2 p-3.5 text-left transition ${
                          selectedPlan === 'yearly'
                            ? 'border-[#0D6E64] bg-teal-50/60'
                            : 'border-slate-200 hover:border-slate-300'
                        }`}
                      >
                        {yearlySavings > 0 && (
                          <span className="absolute -top-2.5 right-2 rounded-full bg-amber-400 px-2 py-0.5 text-[10px] font-extrabold text-slate-950">
                            Save ₹{yearlySavings.toLocaleString('en-IN')}
                          </span>
                        )}
                        <div className="text-xs font-bold text-slate-700">One-Time Yearly</div>
                        <div className="mt-1 text-xl font-extrabold text-slate-900">
                          ₹{selectedInstitute.yearlyFee.toLocaleString('en-IN')}
                        </div>
                        <div className="text-[11px] text-slate-500">Full academic year</div>
                      </button>
                    </div>
                  </div>

                  <div className="space-y-3">
                    <input
                      type="text"
                      required
                      value={studentName}
                      onChange={(e) => setStudentName(e.target.value)}
                      placeholder="Student Full Name *"
                      className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-[#0D6E64] focus:outline-none"
                    />
                    <input
                      type="text"
                      required
                      value={rollNo}
                      onChange={(e) => setRollNo(e.target.value)}
                      placeholder="Student Roll No. / OTR ID *"
                      className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-[#0D6E64] focus:outline-none"
                    />
                    <input
                      type="tel"
                      value={mobile}
                      onChange={(e) => setMobile(e.target.value)}
                      placeholder="Parent / Student Mobile No."
                      className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-[#0D6E64] focus:outline-none"
                    />
                  </div>

                  {errorMsg && (
                    <div className="rounded-xl bg-rose-50 px-3.5 py-2 text-xs font-medium text-rose-700">
                      {errorMsg}
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={submitting}
                    className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#0D6E64] px-5 py-3 text-sm font-bold text-white shadow hover:bg-[#09554d] transition disabled:opacity-60"
                  >
                    {submitting ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Play className="h-4 w-4" />
                    )}
                    {submitting
                      ? 'Confirming Enrollment...'
                      : `Pay ₹${selectedFeeAmount.toLocaleString('en-IN')} & Join Live E-Class`}
                  </button>

                  <div className="flex items-center gap-2 text-[11px] text-slate-500">
                    <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                    <span>
                      Fee goes directly to {selectedInstitute.name}. Enrollment syncs to their
                      Institute Dashboard.
                    </span>
                  </div>
                </form>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
