import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  BookOpen,
  Building2,
  Calendar,
  CheckCircle2,
  Coins,
  CreditCard,
  GraduationCap,
  Hand,
  Headphones,
  LogOut,
  Mail,
  MessageSquare,
  Mic,
  MicOff,
  MonitorUp,
  Phone,
  Play,
  Radio,
  School,
  Send,
  ShieldCheck,
  Sparkles,
  User,
  Users,
  Video,
  VideoOff,
  Wallet,
  Wifi,
} from 'lucide-react';
import { BrandLogo } from './BrandLogo';

type InstituteKind = 'academy' | 'school';
type FeeBillingPlan = 'monthly' | 'yearly';

interface EClassInstitute {
  id: string;
  name: string;
  kind: InstituteKind;
  city: string;
  monthlyFee: number;
  yearlyFee: number;
  liveBatch: string;
  instructor: string;
}

interface RecordingCreditPack {
  id: string;
  name: string;
  credits: number;
  priceInr: number;
  perClass: string;
  popular?: boolean;
}

interface RechargeLedgerItem {
  id: string;
  packName: string;
  creditsAdded: number;
  amountInr: number;
  time: string;
}

const INITIAL_INSTITUTES: EClassInstitute[] = [
  {
    id: 'acad-1',
    name: 'Apex Career & Competitive Academy',
    kind: 'academy',
    city: 'Indore, MP',
    monthlyFee: 1499,
    yearlyFee: 14999,
    liveBatch: 'SSC / Banking / UPSC Live Foundation',
    instructor: 'Prof. R. Verma',
  },
  {
    id: 'acad-2',
    name: 'Shiksha Tech & Coding Academy',
    kind: 'academy',
    city: 'Bhopal, MP',
    monthlyFee: 1999,
    yearlyFee: 18999,
    liveBatch: 'Full Stack & Data Science Live Cohort',
    instructor: 'Er. A. Tiwari',
  },
  {
    id: 'sch-1',
    name: 'Gyan Sagar Senior Secondary School',
    kind: 'school',
    city: 'Indore, MP',
    monthlyFee: 999,
    yearlyFee: 9999,
    liveBatch: 'Class IX–XII Board Live E-Class',
    instructor: 'Mrs. S. Deshmukh',
  },
  {
    id: 'sch-2',
    name: 'Vidya Bharti Public School',
    kind: 'school',
    city: 'Ujjain, MP',
    monthlyFee: 850,
    yearlyFee: 8500,
    liveBatch: 'Class VI–X Science & Maths Live E-Class',
    instructor: 'Mr. K. Sharma',
  },
];

const RECORDING_CREDIT_PACKS: readonly RecordingCreditPack[] = [
  {
    id: 'pack-10',
    name: 'Starter Recording Pack',
    credits: 10,
    priceInr: 499,
    perClass: '₹49.9 / class',
  },
  {
    id: 'pack-30',
    name: 'Growth Recording Pack',
    credits: 30,
    priceInr: 1299,
    perClass: '₹43.3 / class',
    popular: true,
  },
  {
    id: 'pack-100',
    name: 'Campus Annual Pack',
    credits: 100,
    priceInr: 3499,
    perClass: '₹35.0 / class',
  },
];

interface EltnoyLiveEClassPortalProps {
  onHome: () => void;
  onEnquiry: () => void;
}

function formatDuration(totalSeconds: number): string {
  const safe = Math.max(0, totalSeconds);
  const h = Math.floor(safe / 3600);
  const m = Math.floor((safe % 3600) / 60);
  const s = safe % 60;
  return [h, m, s].map((v) => String(v).padStart(2, '0')).join(':');
}

export const EltnoyLiveEClassPortal: React.FC<EltnoyLiveEClassPortalProps> = ({ onHome, onEnquiry }) => {
  const [view, setView] = useState<'portal' | 'classroom'>('portal');
  const [activeTab, setActiveTab] = useState<'student' | 'institute'>('student');
  const [institutes, setInstitutes] = useState<EClassInstitute[]>(INITIAL_INSTITUTES);

  // Student Fee Payment State
  const [studentFilterKind, setStudentFilterKind] = useState<'all' | InstituteKind>('all');
  const [selectedInstituteId, setSelectedInstituteId] = useState<string>(INITIAL_INSTITUTES[0].id);
  const [billingPlan, setBillingPlan] = useState<FeeBillingPlan>('monthly');
  const [studentName, setStudentName] = useState('');
  const [studentIdInput, setStudentIdInput] = useState('');
  const [studentMobile, setStudentMobile] = useState('');
  const [studentFormError, setStudentFormError] = useState('');
  const [activePass, setActivePass] = useState<{
    receiptId: string;
    studentName: string;
    studentId: string;
    instituteName: string;
    instituteKind: InstituteKind;
    plan: FeeBillingPlan;
    amountPaid: number;
    batch: string;
  } | null>(null);

  // Institute Owner Fee Config + Recording Credits State
  const [ownerInstituteId, setOwnerInstituteId] = useState<string>(INITIAL_INSTITUTES[0].id);
  const [ownerMonthlyInput, setOwnerMonthlyInput] = useState<string>(String(INITIAL_INSTITUTES[0].monthlyFee));
  const [ownerYearlyInput, setOwnerYearlyInput] = useState<string>(String(INITIAL_INSTITUTES[0].yearlyFee));
  const [ownerBanner, setOwnerBanner] = useState('');
  const [recordingCredits, setRecordingCredits] = useState<number>(12);
  const [recordThisClass, setRecordThisClass] = useState<boolean>(true);
  const [rechargeHistory, setRechargeHistory] = useState<RechargeLedgerItem[]>([
    {
      id: 'rc-init-1',
      packName: 'Welcome Recording Credits',
      creditsAdded: 12,
      amountInr: 0,
      time: 'Account Setup',
    },
  ]);

  // Live Classroom State
  const [classroomRole, setClassroomRole] = useState<'student' | 'institute'>('student');
  const [classroomRecordingActive, setClassroomRecordingActive] = useState(false);
  const [micOn, setMicOn] = useState(false);
  const [camOn, setCamOn] = useState(false);
  const [screenSharing, setScreenSharing] = useState(false);
  const [handRaised, setHandRaised] = useState(false);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [chatInput, setChatInput] = useState('');
  const [chatMessages, setChatMessages] = useState([
    { id: 'ec-1', sender: 'Instructor', time: 'Live', text: 'Welcome to ELTNOY Live E-Class! Ask your doubts in chat anytime.' },
  ]);

  const localVideoRef = useRef<HTMLVideoElement | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);

  const filteredInstitutes = useMemo(
    () => (studentFilterKind === 'all' ? institutes : institutes.filter((i) => i.kind === studentFilterKind)),
    [institutes, studentFilterKind],
  );

  const selectedInstitute = useMemo(
    () => institutes.find((i) => i.id === selectedInstituteId) ?? institutes[0],
    [institutes, selectedInstituteId],
  );

  const ownerInstitute = useMemo(
    () => institutes.find((i) => i.id === ownerInstituteId) ?? institutes[0],
    [institutes, ownerInstituteId],
  );

  useEffect(() => {
    setOwnerMonthlyInput(String(ownerInstitute.monthlyFee));
    setOwnerYearlyInput(String(ownerInstitute.yearlyFee));
  }, [ownerInstitute.id, ownerInstitute.monthlyFee, ownerInstitute.yearlyFee]);

  useEffect(() => {
    if (view !== 'classroom') return;
    const timer = window.setInterval(() => setElapsedSeconds((s) => s + 1), 1000);
    return () => window.clearInterval(timer);
  }, [view]);

  useEffect(() => {
    let cancelled = false;
    const stopCam = () => {
      if (localStreamRef.current) {
        localStreamRef.current.getTracks().forEach((t) => t.stop());
        localStreamRef.current = null;
      }
      if (localVideoRef.current) localVideoRef.current.srcObject = null;
    };
    if (!camOn || view !== 'classroom') {
      stopCam();
      return;
    }
    if (typeof navigator !== 'undefined' && navigator.mediaDevices?.getUserMedia) {
      navigator.mediaDevices
        .getUserMedia({ video: true, audio: false })
        .then((stream) => {
          if (cancelled) {
            stream.getTracks().forEach((t) => t.stop());
            return;
          }
          localStreamRef.current = stream;
          if (localVideoRef.current) localVideoRef.current.srcObject = stream;
        })
        .catch(() => undefined);
    }
    return () => {
      cancelled = true;
      stopCam();
    };
  }, [camOn, view]);

  const handlePayStudentFee = (e: React.FormEvent) => {
    e.preventDefault();
    setStudentFormError('');
    if (!studentName.trim()) {
      setStudentFormError('Please enter student full name.');
      return;
    }
    if (!studentIdInput.trim()) {
      setStudentFormError('Please enter your Student Roll No. or OTR ID.');
      return;
    }
    const payable = billingPlan === 'monthly' ? selectedInstitute.monthlyFee : selectedInstitute.yearlyFee;
    const receiptId = `ECL-${Math.floor(100000 + Math.random() * 900000)}`;
    setActivePass({
      receiptId,
      studentName: studentName.trim(),
      studentId: studentIdInput.trim().toUpperCase(),
      instituteName: selectedInstitute.name,
      instituteKind: selectedInstitute.kind,
      plan: billingPlan,
      amountPaid: payable,
      batch: selectedInstitute.liveBatch,
    });
  };

  const handleSaveInstituteFees = (e: React.FormEvent) => {
    e.preventDefault();
    const monthly = Math.max(100, Math.round(Number(ownerMonthlyInput) || 0));
    const yearly = Math.max(500, Math.round(Number(ownerYearlyInput) || 0));
    setInstitutes((prev) =>
      prev.map((inst) => (inst.id === ownerInstitute.id ? { ...inst, monthlyFee: monthly, yearlyFee: yearly } : inst)),
    );
    setOwnerBanner(
      `Updated ${ownerInstitute.name} fees: ₹${monthly.toLocaleString('en-IN')}/month or ₹${yearly.toLocaleString('en-IN')}/year (direct to institute).`,
    );
  };

  const handleBuyRecordingPack = (pack: RecordingCreditPack) => {
    setRecordingCredits((c) => c + pack.credits);
    const time = new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true });
    setRechargeHistory((prev) => [
      {
        id: `rc-${Date.now()}`,
        packName: pack.name,
        creditsAdded: pack.credits,
        amountInr: pack.priceInr,
        time,
      },
      ...prev,
    ]);
    setOwnerBanner(
      `Recharged ${pack.credits} Recording Credits (₹${pack.priceInr.toLocaleString('en-IN')}) from ELTNOY! Balance: ${recordingCredits + pack.credits} credits.`,
    );
  };

  const handleLaunchInstituteClass = () => {
    if (recordThisClass) {
      if (recordingCredits <= 0) {
        setOwnerBanner('Insufficient Recording Credits! Recharge a credit pack from ELTNOY or disable recording.');
        return;
      }
      setRecordingCredits((c) => c - 1);
      setClassroomRecordingActive(true);
    } else {
      setClassroomRecordingActive(false);
    }
    setClassroomRole('institute');
    setElapsedSeconds(0);
    setMicOn(true);
    setCamOn(false);
    setView('classroom');
  };

  const handleSendChat = (e: React.FormEvent) => {
    e.preventDefault();
    const text = chatInput.trim();
    if (!text) return;
    const sender =
      classroomRole === 'institute'
        ? `${ownerInstitute.instructor} (Faculty)`
        : activePass?.studentName || 'Student';
    const time = new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true });
    setChatMessages((prev) => [...prev, { id: `ec-${Date.now()}`, sender, time, text }]);
    setChatInput('');
  };

  // =========================================================================
  // LIVE E-CLASSROOM STAGE (ACADEMY & SCHOOL)
  // =========================================================================
  if (view === 'classroom') {
    const activeInst = classroomRole === 'institute' ? ownerInstitute : selectedInstitute;
    return (
      <div className="min-h-screen bg-[#071B2C] text-white flex flex-col">
        <header className="bg-gradient-to-r from-[#064E3B] via-[#0F766E] to-[#0B2A6B] border-b border-white/15 px-4 py-2.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="bg-white rounded-xl px-3 py-1 shadow-sm">
              <BrandLogo compact />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md bg-emerald-500 text-slate-950 text-[11px] font-black">
                  <GraduationCap className="w-3.5 h-3.5" /> LIVE E-CLASS
                </span>
                <span className="px-2 py-0.5 rounded-md bg-white/15 text-xs font-bold uppercase">
                  {activeInst.kind}
                </span>
                {classroomRecordingActive && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md bg-red-600 text-white text-[10px] font-black animate-pulse">
                    <Radio className="w-3 h-3" /> RECORDING (1 ELTNOY Credit Used)
                  </span>
                )}
              </div>
              <p className="text-xs font-bold text-emerald-100 mt-0.5">
                {activeInst.name} • {activeInst.liveBatch}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3 text-xs font-bold">
            <span className="inline-flex items-center gap-1 text-emerald-300">
              <Wifi className="w-3.5 h-3.5" /> HD Classroom
            </span>
            <span className="font-mono text-amber-300">{formatDuration(elapsedSeconds)}</span>
            <button
              type="button"
              onClick={() => {
                setCamOn(false);
                setMicOn(false);
                setScreenSharing(false);
                setView('portal');
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-red-600 hover:bg-red-700 text-white font-extrabold"
            >
              <LogOut className="w-3.5 h-3.5" /> Exit E-Class
            </button>
          </div>
        </header>

        <div className="flex-1 max-w-[1440px] w-full mx-auto p-4 grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="lg:col-span-9 flex flex-col gap-3">
            <div className="relative flex-1 min-h-[380px] rounded-2xl overflow-hidden border-2 border-emerald-400/60 bg-gradient-to-br from-[#0B2A4A] to-[#081A2E] flex items-center justify-center">
              {camOn ? (
                <video ref={localVideoRef} autoPlay muted playsInline className="w-full h-full object-cover" />
              ) : (
                <div className="text-center p-6 max-w-md">
                  <div className="mx-auto w-20 h-20 rounded-full bg-emerald-500/20 border-2 border-emerald-400 flex items-center justify-center text-emerald-300 mb-3">
                    <GraduationCap className="w-10 h-10" />
                  </div>
                  <p className="text-lg font-black text-white">{activeInst.liveBatch}</p>
                  <p className="text-xs text-emerald-300 font-bold mt-1">
                    {classroomRole === 'institute'
                      ? `Hosting as ${activeInst.instructor} (${activeInst.name})`
                      : `Joined as ${activePass?.studentName} (${activePass?.studentId}) — ${activePass?.plan === 'yearly' ? 'Yearly Pass' : 'Monthly Pass'}`}
                  </p>
                  <p className="text-[11px] text-slate-300 mt-2">
                    {classroomRecordingActive
                      ? 'Cloud HD Recording is active via ELTNOY Recording Credit. Students will get LMS replay access.'
                      : 'Live interactive class without recording.'}
                  </p>
                </div>
              )}

              {screenSharing && (
                <span className="absolute top-3 right-3 px-3 py-1 rounded-full bg-emerald-600 text-white text-xs font-extrabold">
                  Sharing Whiteboard / Slides
                </span>
              )}
              {handRaised && (
                <span className="absolute top-3 left-3 px-3 py-1 rounded-full bg-amber-400 text-slate-950 text-xs font-black">
                  Hand Raised
                </span>
              )}
            </div>

            <div className="rounded-2xl bg-[#0D243C] border border-white/15 px-4 py-3 flex flex-wrap items-center justify-center gap-2.5">
              <button
                type="button"
                onClick={() => setMicOn((v) => !v)}
                className={`inline-flex items-center gap-2 px-4 py-2 rounded-full text-xs font-extrabold ${
                  micOn ? 'bg-emerald-600 text-white' : 'bg-white/15 text-white hover:bg-white/25'
                }`}
              >
                {micOn ? <Mic className="w-4 h-4" /> : <MicOff className="w-4 h-4 text-red-400" />}
                {micOn ? 'Mute' : 'Unmute'}
              </button>
              <button
                type="button"
                onClick={() => setCamOn((v) => !v)}
                className={`inline-flex items-center gap-2 px-4 py-2 rounded-full text-xs font-extrabold ${
                  camOn ? 'bg-emerald-600 text-white' : 'bg-white/15 text-white hover:bg-white/25'
                }`}
              >
                {camOn ? <Video className="w-4 h-4" /> : <VideoOff className="w-4 h-4" />}
                {camOn ? 'Stop Video' : 'Start Video'}
              </button>
              <button
                type="button"
                onClick={() => setScreenSharing((v) => !v)}
                className={`inline-flex items-center gap-2 px-4 py-2 rounded-full text-xs font-extrabold ${
                  screenSharing ? 'bg-emerald-600 text-white' : 'bg-white/15 text-white hover:bg-white/25'
                }`}
              >
                <MonitorUp className="w-4 h-4" /> Share Board
              </button>
              <button
                type="button"
                onClick={() => setHandRaised((v) => !v)}
                className={`inline-flex items-center gap-2 px-4 py-2 rounded-full text-xs font-extrabold ${
                  handRaised ? 'bg-amber-400 text-slate-950' : 'bg-white/15 text-white hover:bg-white/25'
                }`}
              >
                <Hand className="w-4 h-4" /> Raise Doubt
              </button>
            </div>
          </div>

          <aside className="lg:col-span-3 bg-white text-[#0B224B] rounded-2xl p-4 flex flex-col shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-100 pb-2.5 mb-3">
              <h3 className="text-sm font-black flex items-center gap-1.5">
                <MessageSquare className="w-4 h-4 text-emerald-700" /> Classroom Doubt Chat
              </h3>
            </div>
            <div className="flex-1 space-y-2.5 max-h-96 overflow-y-auto pr-1 mb-3">
              {chatMessages.map((msg) => (
                <div key={msg.id} className="rounded-xl bg-slate-50 border border-slate-100 p-2.5 text-xs">
                  <p className="font-extrabold text-[#0B224B]">
                    {msg.sender} <span className="text-[10px] font-medium text-slate-400">{msg.time}</span>
                  </p>
                  <p className="text-slate-700 mt-0.5">{msg.text}</p>
                </div>
              ))}
            </div>
            <form onSubmit={handleSendChat} className="flex gap-1.5">
              <input
                type="text"
                value={chatInput}
                onChange={(e) => setChatInput(e.target.value)}
                placeholder="Ask a doubt..."
                className="flex-1 rounded-xl border border-slate-200 px-3 py-2 text-xs focus:outline-none focus:border-emerald-600"
              />
              <button
                type="submit"
                className="px-3 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white"
                aria-label="Send chat"
              >
                <Send className="w-3.5 h-3.5" />
              </button>
            </form>
          </aside>
        </div>
      </div>
    );
  }

  // =========================================================================
  // MAIN LIVE E-CLASS PORTAL (ACADEMY & SCHOOL ONLY)
  // =========================================================================
  const yearlySavings = Math.max(0, selectedInstitute.monthlyFee * 12 - selectedInstitute.yearlyFee);

  return (
    <div className="min-h-screen bg-gradient-to-b from-[#ECFDF5] via-white to-[#F0F9FF] flex flex-col text-slate-900">
      {/* Top Bar */}
      <header className="bg-white border-b border-emerald-100 shadow-2xs">
        <div className="max-w-7xl mx-auto px-4 py-3 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onHome}
              className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-extrabold text-emerald-900 hover:bg-emerald-100 transition"
            >
              <ArrowLeft className="h-4 w-4" /> Home
            </button>
            <BrandLogo />
          </div>

          <div className="flex flex-wrap items-center gap-2.5 text-xs font-bold">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-100 border border-emerald-300 px-3 py-1 text-emerald-900 font-extrabold">
              <GraduationCap className="h-3.5 w-3.5" /> Academy &amp; School Only
            </span>
            <a
              href="tel:08062180615"
              className="inline-flex items-center gap-1.5 rounded-full bg-blue-50 border border-blue-200 px-3 py-1 text-[#0B224B] hover:bg-blue-100"
            >
              <Phone className="h-3.5 w-3.5 text-[#13429A]" /> IVR: 08062180615
            </a>
          </div>
        </div>
      </header>

      {/* Hero Banner */}
      <section className="bg-gradient-to-r from-[#064E3B] via-[#0F766E] to-[#0B2A6B] text-white">
        <div className="max-w-7xl mx-auto px-4 py-10 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
          <div className="lg:col-span-7 space-y-3">
            <div className="inline-flex items-center gap-2 rounded-full bg-white/15 border border-white/25 px-3.5 py-1 text-xs font-extrabold text-emerald-200">
              <Sparkles className="h-3.5 w-3.5" /> ELTNOY Live E-Class • For Academies &amp; Schools
            </div>
            <h1 className="text-3xl sm:text-4xl font-black tracking-tight leading-tight">
              Live E-Class with Institute-Set Fees &amp; On-Demand Cloud Recording Credits
            </h1>
            <p className="text-sm text-emerald-100 leading-relaxed max-w-2xl">
              Students pay <strong>Monthly</strong> or <strong>One-Time Yearly</strong> fees directly to their respective Academy or School (rates set by the institute). Institute owners recharge <strong>Recording Credits</strong> from ELTNOY whenever they want to record a live class for LMS replay.
            </p>
            <div className="flex flex-wrap gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setActiveTab('student')}
                className={`inline-flex items-center gap-2 rounded-xl px-5 py-2.5 text-xs font-black transition ${
                  activeTab === 'student'
                    ? 'bg-white text-[#064E3B] shadow-md'
                    : 'bg-white/15 text-white hover:bg-white/25'
                }`}
              >
                <GraduationCap className="h-4 w-4" /> Student Fee &amp; Join E-Class
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('institute')}
                className={`inline-flex items-center gap-2 rounded-xl px-5 py-2.5 text-xs font-black transition ${
                  activeTab === 'institute'
                    ? 'bg-amber-400 text-slate-950 shadow-md'
                    : 'bg-white/15 text-white hover:bg-white/25'
                }`}
              >
                <Coins className="h-4 w-4" /> Institute Owner (Fees &amp; Recording Credits)
              </button>
            </div>
          </div>

          <div className="lg:col-span-5 grid grid-cols-2 gap-3">
            {[
              {
                title: 'Monthly / Yearly Fee',
                desc: 'Respective institute sets its own Monthly & One-Time Yearly fee.',
                icon: CreditCard,
              },
              {
                title: 'Recording Credits',
                desc: 'Institute owner recharges credits from ELTNOY to record classes.',
                icon: Coins,
              },
              {
                title: 'Shared ERP & LMS',
                desc: 'Unified ERP & LMS engine powering both Academies & Schools.',
                icon: BookOpen,
              },
              {
                title: 'NGO Policy',
                desc: 'NGOs use Live Meet only (strictly non-recording with PDF board).',
                icon: ShieldCheck,
              },
            ].map((card) => {
              const Icon = card.icon;
              return (
                <div key={card.title} className="rounded-2xl bg-white/10 border border-white/15 p-4 backdrop-blur-xs">
                  <Icon className="h-5 w-5 text-amber-300 mb-2" />
                  <p className="text-xs font-black text-white">{card.title}</p>
                  <p className="text-[11px] text-emerald-100/90 mt-1 leading-snug">{card.desc}</p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Main Content */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 py-8">
        {activeTab === 'student' ? (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Left: Select Academy or School */}
            <div className="lg:col-span-7 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-xl font-black text-[#0B224B]">
                  1. Select Your Academy or School
                </h2>
                <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1 text-xs font-bold">
                  {([
                    { id: 'all', label: 'All' },
                    { id: 'academy', label: 'Academy' },
                    { id: 'school', label: 'School' },
                  ] as const).map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setStudentFilterKind(f.id)}
                      className={`px-3 py-1 rounded-lg transition ${
                        studentFilterKind === f.id ? 'bg-emerald-700 text-white' : 'text-slate-600 hover:bg-slate-100'
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                {filteredInstitutes.map((inst) => {
                  const selected = inst.id === selectedInstitute.id;
                  return (
                    <button
                      key={inst.id}
                      type="button"
                      onClick={() => {
                        setSelectedInstituteId(inst.id);
                        setActivePass(null);
                      }}
                      className={`text-left rounded-2xl border-2 p-4 bg-white transition shadow-xs ${
                        selected
                          ? 'border-emerald-600 ring-2 ring-emerald-200'
                          : 'border-slate-200 hover:border-emerald-300'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase ${
                            inst.kind === 'school'
                              ? 'bg-amber-100 text-amber-900'
                              : 'bg-indigo-100 text-indigo-800'
                          }`}
                        >
                          {inst.kind === 'school' ? <School className="w-3 h-3" /> : <Building2 className="w-3 h-3" />}
                          {inst.kind}
                        </span>
                        <span className="text-[11px] font-semibold text-slate-500">{inst.city}</span>
                      </div>
                      <h3 className="text-sm font-black text-[#0B224B] mt-2">{inst.name}</h3>
                      <p className="text-xs text-slate-600 mt-0.5">{inst.liveBatch}</p>
                      <div className="mt-3 pt-3 border-t border-slate-100 flex items-center justify-between text-xs">
                        <div>
                          <span className="text-[10px] uppercase font-bold text-slate-500 block">Monthly</span>
                          <span className="font-black text-emerald-700">₹{inst.monthlyFee.toLocaleString('en-IN')}/mo</span>
                        </div>
                        <div className="text-right">
                          <span className="text-[10px] uppercase font-bold text-slate-500 block">One-Time Yearly</span>
                          <span className="font-black text-[#0B2A6B]">₹{inst.yearlyFee.toLocaleString('en-IN')}/yr</span>
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Right: Student Fee Payment & Join Card */}
            <div className="lg:col-span-5 bg-white rounded-3xl border-2 border-emerald-600 shadow-lg overflow-hidden">
              <div className="bg-gradient-to-r from-[#064E3B] to-[#0F766E] text-white px-5 py-4">
                <p className="text-[11px] font-bold uppercase tracking-wider text-emerald-200">
                  Direct Fee to Respective Institute
                </p>
                <h3 className="text-base font-black mt-0.5">{selectedInstitute.name}</h3>
                <p className="text-xs text-emerald-100 mt-0.5">{selectedInstitute.liveBatch}</p>
              </div>

              {activePass ? (
                <div className="p-5 space-y-4">
                  <div className="rounded-2xl bg-emerald-50 border border-emerald-200 p-4 space-y-2">
                    <div className="flex items-center gap-2 text-emerald-800 font-black text-sm">
                      <CheckCircle2 className="w-5 h-5 text-emerald-600" /> Live E-Class Fee Paid &amp; Activated!
                    </div>
                    <p className="text-xs text-slate-700">
                      Receipt: <strong className="font-mono">{activePass.receiptId}</strong> • Paid directly to{' '}
                      <strong>{activePass.instituteName}</strong>
                    </p>
                    <p className="text-xs text-slate-700">
                      Student: <strong>{activePass.studentName}</strong> ({activePass.studentId})
                    </p>
                    <p className="text-xs text-slate-700">
                      Plan: <strong className="uppercase">{activePass.plan === 'yearly' ? 'One-Time Yearly' : 'Monthly'}</strong> —{' '}
                      <strong className="text-emerald-800">₹{activePass.amountPaid.toLocaleString('en-IN')}</strong>
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      setClassroomRole('student');
                      setClassroomRecordingActive(false);
                      setElapsedSeconds(0);
                      setView('classroom');
                    }}
                    className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#064E3B] to-[#0F766E] hover:brightness-110 text-white py-3 text-sm font-black shadow-md"
                  >
                    <Play className="w-4 h-4 fill-white" /> Enter Live E-Class Room
                  </button>
                  <button
                    type="button"
                    onClick={() => setActivePass(null)}
                    className="w-full rounded-xl border border-slate-200 py-2 text-xs font-bold text-slate-600 hover:bg-slate-50"
                  >
                    Pay for Another Student / Batch
                  </button>
                </div>
              ) : (
                <form onSubmit={handlePayStudentFee} className="p-5 space-y-4">
                  {/* Monthly vs One-Time Yearly Toggle */}
                  <div>
                    <label className="block text-xs font-black text-[#0B224B] mb-2">
                      Choose Fee Plan (Set by {selectedInstitute.name})
                    </label>
                    <div className="grid grid-cols-2 gap-2.5">
                      <button
                        type="button"
                        onClick={() => setBillingPlan('monthly')}
                        className={`rounded-xl border-2 p-3 text-left transition ${
                          billingPlan === 'monthly'
                            ? 'border-emerald-600 bg-emerald-50'
                            : 'border-slate-200 hover:border-slate-300'
                        }`}
                      >
                        <p className="text-[11px] font-extrabold text-slate-600">Monthly Fee</p>
                        <p className="text-lg font-black text-emerald-800 mt-0.5">
                          ₹{selectedInstitute.monthlyFee.toLocaleString('en-IN')}
                        </p>
                        <p className="text-[10px] text-slate-500">Billed monthly</p>
                      </button>

                      <button
                        type="button"
                        onClick={() => setBillingPlan('yearly')}
                        className={`rounded-xl border-2 p-3 text-left transition relative ${
                          billingPlan === 'yearly'
                            ? 'border-[#0B2A6B] bg-blue-50'
                            : 'border-slate-200 hover:border-slate-300'
                        }`}
                      >
                        {yearlySavings > 0 && (
                          <span className="absolute -top-2 right-2 px-2 py-0.5 rounded-full bg-amber-400 text-slate-950 text-[9px] font-black">
                            Save ₹{yearlySavings.toLocaleString('en-IN')}
                          </span>
                        )}
                        <p className="text-[11px] font-extrabold text-slate-600">One-Time Yearly</p>
                        <p className="text-lg font-black text-[#0B2A6B] mt-0.5">
                          ₹{selectedInstitute.yearlyFee.toLocaleString('en-IN')}
                        </p>
                        <p className="text-[10px] text-slate-500">Full academic year</p>
                      </button>
                    </div>
                  </div>

                  {studentFormError && (
                    <div className="rounded-xl bg-rose-50 border border-rose-200 px-3 py-2 text-xs font-bold text-rose-700">
                      {studentFormError}
                    </div>
                  )}

                  <div className="space-y-2.5">
                    <input
                      type="text"
                      value={studentName}
                      onChange={(e) => setStudentName(e.target.value)}
                      placeholder="Student Full Name *"
                      className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm font-medium focus:outline-none focus:border-emerald-600"
                    />
                    <input
                      type="text"
                      value={studentIdInput}
                      onChange={(e) => setStudentIdInput(e.target.value)}
                      placeholder="Student Roll No. / OTR ID *"
                      className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm font-medium focus:outline-none focus:border-emerald-600"
                    />
                    <input
                      type="tel"
                      value={studentMobile}
                      onChange={(e) => setStudentMobile(e.target.value)}
                      placeholder="Parent / Student Mobile No."
                      className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm font-medium focus:outline-none focus:border-emerald-600"
                    />
                  </div>

                  <button
                    type="submit"
                    className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#064E3B] to-[#0F766E] hover:brightness-110 text-white py-3 text-sm font-black shadow-md"
                  >
                    <CreditCard className="w-4 h-4" />
                    Pay ₹
                    {(billingPlan === 'monthly'
                      ? selectedInstitute.monthlyFee
                      : selectedInstitute.yearlyFee
                    ).toLocaleString('en-IN')}{' '}
                    &amp; Join Live E-Class
                  </button>
                </form>
              )}
            </div>
          </div>
        ) : (
          /* INSTITUTE OWNER CONSOLE: SET FEES + RECHARGE ELTNOY RECORDING CREDITS */
          <div className="space-y-6">
            {ownerBanner && (
              <div className="rounded-2xl bg-emerald-50 border border-emerald-300 px-4 py-3 text-xs font-extrabold text-emerald-900 flex items-center justify-between gap-2">
                <span>{ownerBanner}</span>
                <button type="button" onClick={() => setOwnerBanner('')} className="underline">
                  Dismiss
                </button>
              </div>
            )}

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              {/* Left: Configure Student Monthly & Yearly Fee + Start Class */}
              <div className="lg:col-span-5 bg-white rounded-3xl border border-slate-200 shadow-sm p-6 space-y-5">
                <div>
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-blue-50 text-[#0B2A6B] text-[11px] font-black">
                    <Building2 className="w-3.5 h-3.5" /> Academy &amp; School Fee Control
                  </span>
                  <h2 className="text-lg font-black text-[#0B224B] mt-2">
                    Set Your Live E-Class Student Fees
                  </h2>
                  <p className="text-xs text-slate-600 mt-1">
                    Students pay directly to your institute based on the Monthly or One-Time Yearly fee you set below.
                  </p>
                </div>

                <form onSubmit={handleSaveInstituteFees} className="space-y-3.5">
                  <div>
                    <label className="block text-xs font-extrabold text-slate-700 mb-1">Select Institute</label>
                    <select
                      value={ownerInstitute.id}
                      onChange={(e) => setOwnerInstituteId(e.target.value)}
                      className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm font-bold text-[#0B224B]"
                    >
                      {institutes.map((inst) => (
                        <option key={inst.id} value={inst.id}>
                          [{inst.kind.toUpperCase()}] {inst.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-extrabold text-slate-700 mb-1">Monthly Fee (₹)</label>
                      <input
                        type="number"
                        min={100}
                        value={ownerMonthlyInput}
                        onChange={(e) => setOwnerMonthlyInput(e.target.value)}
                        className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm font-black text-emerald-800"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-extrabold text-slate-700 mb-1">One-Time Yearly (₹)</label>
                      <input
                        type="number"
                        min={500}
                        value={ownerYearlyInput}
                        onChange={(e) => setOwnerYearlyInput(e.target.value)}
                        className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm font-black text-[#0B2A6B]"
                      />
                    </div>
                  </div>

                  <button
                    type="submit"
                    className="w-full rounded-xl bg-[#0B2A6B] hover:bg-[#13429A] text-white py-2.5 text-xs font-black transition"
                  >
                    Save Institute Fee Structure
                  </button>
                </form>

                <div className="pt-4 border-t border-slate-100 space-y-3">
                  <label className="flex items-start gap-2.5 rounded-xl bg-amber-50 border border-amber-200 p-3 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={recordThisClass}
                      onChange={(e) => setRecordThisClass(e.target.checked)}
                      className="mt-0.5 rounded accent-emerald-700"
                    />
                    <span className="text-xs text-amber-950 font-semibold leading-snug">
                      <strong>Record this Live E-Class</strong> (deducts <strong>1 Recording Credit</strong> from your ELTNOY wallet &amp; saves HD replay to LMS).
                    </span>
                  </label>

                  <button
                    type="button"
                    onClick={handleLaunchInstituteClass}
                    className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#064E3B] to-[#0F766E] hover:brightness-110 text-white py-3 text-sm font-black shadow-md"
                  >
                    <Video className="w-4 h-4" /> Start Live E-Class Now
                  </button>
                </div>
              </div>

              {/* Right: ELTNOY Recording Credit Wallet & Recharge Packs */}
              <div className="lg:col-span-7 bg-white rounded-3xl border border-slate-200 shadow-sm p-6 space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-100 text-amber-900 text-[11px] font-black">
                      <Wallet className="w-3.5 h-3.5" /> ELTNOY Recording Credits
                    </span>
                    <h2 className="text-lg font-black text-[#0B224B] mt-2">
                      Recharge Credits to Record Live Classes
                    </h2>
                  </div>
                  <div className="rounded-2xl bg-gradient-to-br from-[#064E3B] to-[#0F766E] text-white px-5 py-3 text-right shadow-sm">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-emerald-200">Available Balance</p>
                    <p className="text-2xl font-black font-mono">{recordingCredits} Credits</p>
                    <p className="text-[10px] text-emerald-100">1 Credit = 1 Recorded Live Class</p>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                  {RECORDING_CREDIT_PACKS.map((pack) => (
                    <div
                      key={pack.id}
                      className={`rounded-2xl border-2 p-4 flex flex-col justify-between relative ${
                        pack.popular ? 'border-emerald-600 bg-emerald-50/40' : 'border-slate-200 bg-white'
                      }`}
                    >
                      {pack.popular && (
                        <span className="absolute -top-2.5 right-3 px-2.5 py-0.5 rounded-full bg-emerald-600 text-white text-[10px] font-black">
                          Most Popular
                        </span>
                      )}
                      <div>
                        <p className="text-xs font-black text-[#0B224B]">{pack.name}</p>
                        <p className="text-2xl font-black text-emerald-800 mt-2">
                          {pack.credits} <span className="text-xs font-bold text-slate-600">Credits</span>
                        </p>
                        <p className="text-sm font-extrabold text-[#0B2A6B] mt-1">
                          ₹{pack.priceInr.toLocaleString('en-IN')}
                        </p>
                        <p className="text-[11px] text-slate-500 mt-0.5">{pack.perClass}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleBuyRecordingPack(pack)}
                        className="mt-4 w-full rounded-xl bg-[#0B2A6B] hover:bg-[#13429A] text-white py-2 text-xs font-black transition"
                      >
                        Recharge Credits
                      </button>
                    </div>
                  ))}
                </div>

                {/* Recent Recharge Ledger */}
                <div className="border-t border-slate-100 pt-4">
                  <h3 className="text-xs font-black uppercase tracking-wider text-slate-500 mb-2.5">
                    Recent Credit Recharges
                  </h3>
                  <div className="space-y-2 max-h-40 overflow-y-auto">
                    {rechargeHistory.map((item) => (
                      <div
                        key={item.id}
                        className="flex items-center justify-between rounded-xl bg-slate-50 border border-slate-100 px-3.5 py-2 text-xs"
                      >
                        <div>
                          <p className="font-extrabold text-[#0B224B]">{item.packName}</p>
                          <p className="text-[10px] text-slate-500">{item.time}</p>
                        </div>
                        <div className="text-right">
                          <p className="font-black text-emerald-700">+{item.creditsAdded} Credits</p>
                          <p className="text-[10px] text-slate-500">
                            {item.amountInr > 0 ? `₹${item.amountInr.toLocaleString('en-IN')}` : 'Free Bonus'}
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}
      </main>

      {/* Footer */}
      <footer className="bg-white border-t-4 border-emerald-700 mt-6">
        <div className="max-w-7xl mx-auto px-4 py-4 flex flex-wrap items-center justify-between gap-3 text-xs font-extrabold text-[#0B224B]">
          <div className="flex flex-wrap items-center gap-4">
            <button type="button" onClick={onHome} className="inline-flex items-center gap-1.5 hover:text-emerald-700">
              <ArrowLeft className="w-4 h-4 text-emerald-700" /> Back to ELTNOY Home
            </button>
            <button type="button" onClick={onEnquiry} className="inline-flex items-center gap-1.5 hover:text-emerald-700">
              <Calendar className="w-4 h-4 text-blue-700" /> Onboard Your Academy / School
            </button>
            <a href="tel:08062180615" className="inline-flex items-center gap-1.5 hover:text-emerald-700">
              <Headphones className="w-4 h-4 text-emerald-700" /> IVR: 08062180615
            </a>
            <a href="mailto:eltnoyofficial@gmail.com" className="inline-flex items-center gap-1.5 hover:text-emerald-700">
              <Mail className="w-4 h-4 text-amber-600" /> eltnoyofficial@gmail.com
            </a>
          </div>
          <span className="text-[11px] font-semibold text-slate-500">
            © {new Date().getFullYear()} ELTNOY Technology • Live E-Class Suite
          </span>
        </div>
      </footer>
    </div>
  );
};
