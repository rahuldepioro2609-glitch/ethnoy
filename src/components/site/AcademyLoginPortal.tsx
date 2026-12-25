import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Award,
  BookOpen,
  CalendarDays,
  CheckCircle2,
  ClipboardCheck,
  CreditCard,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  FileSpreadsheet,
  GraduationCap,
  LockKeyhole,
  LogOut,
  Megaphone,
  MessageSquareText,
  MonitorPlay,
  Printer,
  Radio,
  ShieldCheck,
  Smartphone,
  Sparkles,
  UserCheck,
  Users,
  Video,
  Wallet,
} from 'lucide-react';

export type AcademyLoginView = 'hub' | 'parent' | 'staff';

interface AcademyLoginPortalProps {
  view: AcademyLoginView;
  onSwitchView: (next: AcademyLoginView) => void;
  onBackToHome: () => void;
  academyName: string;
  tagline: string;
  logoUrl: string | null;
  initials: string;
  siteSlug: string;
  studentLoginHref: string;
  brandingRemoved?: boolean;
  registrationFeeRupees: number;
  admissionFeeRupees: number;
  onChangeAdmissionFee: (fee: number) => void;
  scholarshipFeeRupees: number;
  paymentPercentActive: boolean;
  onTogglePaymentPercent: (active: boolean) => void;
  paymentPercent: number;
  studyProductsCount: number;
  localNotices: Array<{ id: string; title: string; date: string }>;
  onAddNotice: (title: string) => void;
  onOpenLiveStudyRoom: () => void;
  onOpenLiveMeet: () => void;
  onOpenAdmissionForm: () => void;
}

interface AttendanceRecord {
  id: string;
  date: string;
  batch: string;
  status: 'Present' | 'Absent' | 'Leave';
  topic: string;
}

interface FeeInstallment {
  id: string;
  label: string;
  amountRupees: number;
  dueDate: string;
  status: 'Paid' | 'Pending';
  utr: string;
  paidOn: string;
  receiptNo: string;
}

interface MentorRemark {
  id: string;
  date: string;
  mentor: string;
  category: 'Academic' | 'Discipline' | 'PTM';
  note: string;
}

interface AcademyOpsStore {
  attendance: AttendanceRecord[];
  installments: FeeInstallment[];
  remarks: MentorRemark[];
}

const DEMO_PARENT_SCORES = [
  { test: 'RMS CET Mock #12', date: '08 Dec 2026', score: '184 / 200', rank: 'AIR #18', status: 'Top 5%' },
  { test: 'AISSEE Sainik Full Test #09', date: '01 Dec 2026', score: '276 / 300', rank: 'AIR #24', status: 'Qualified' },
  { test: 'RIMC Maths Descriptive Drill', date: '24 Nov 2026', score: '168 / 200', rank: 'Batch #4', status: 'Merit' },
];

function createDefaultAcademyOps(admissionFeeRupees: number): AcademyOpsStore {
  return {
    attendance: [
      { id: 'att-1', date: '2026-12-10', batch: 'RMS & Sainik Class 6th', status: 'Present', topic: 'Number System & Speed Maths Drill' },
      { id: 'att-2', date: '2026-12-09', batch: 'RMS & Sainik Class 6th', status: 'Present', topic: 'English Comprehension & Grammar' },
      { id: 'att-3', date: '2026-12-08', batch: 'RMS & Sainik Class 6th', status: 'Present', topic: 'Weekly OMR Mock Test #12' },
      { id: 'att-4', date: '2026-12-07', batch: 'RMS & Sainik Class 6th', status: 'Leave', topic: 'Sunday Revision Workshop' },
      { id: 'att-5', date: '2026-12-06', batch: 'RMS & Sainik Class 6th', status: 'Present', topic: 'Intelligence & Reasoning Patterns' },
    ],
    installments: [
      {
        id: 'fee-1',
        label: 'Admission & Registration Fee',
        amountRupees: Math.max(500, admissionFeeRupees),
        dueDate: '2026-10-15',
        status: 'Paid',
        utr: 'UPI428910445102',
        paidOn: '2026-10-12',
        receiptNo: 'ACA-RCPT-2026-101',
      },
      {
        id: 'fee-2',
        label: 'Term 1 Tuition Installment',
        amountRupees: 4500,
        dueDate: '2026-11-15',
        status: 'Paid',
        utr: 'UPI431982210884',
        paidOn: '2026-11-14',
        receiptNo: 'ACA-RCPT-2026-209',
      },
      {
        id: 'fee-3',
        label: 'Term 2 Tuition & Mock Series',
        amountRupees: 4500,
        dueDate: '2026-12-20',
        status: 'Pending',
        utr: '',
        paidOn: '',
        receiptNo: '',
      },
    ],
    remarks: [
      {
        id: 'rem-1',
        date: '2026-12-09',
        mentor: 'Prof. R. K. Chauhan',
        category: 'Academic',
        note: 'Strong accuracy in Mathematics (92%). Focus on time management in Reasoning section.',
      },
      {
        id: 'rem-2',
        date: '2026-12-04',
        mentor: 'Capt. A. S. Rathore',
        category: 'PTM',
        note: 'Consistent discipline in Live Study Room. Recommended for Saturday 5 PM Parent-Teacher Live Meet.',
      },
    ],
  };
}

function loadAcademyOps(storageKey: string, admissionFeeRupees: number): AcademyOpsStore {
  if (typeof window === 'undefined') return createDefaultAcademyOps(admissionFeeRupees);
  try {
    const raw = window.localStorage.getItem(storageKey);
    if (!raw) return createDefaultAcademyOps(admissionFeeRupees);
    const parsed = JSON.parse(raw) as Partial<AcademyOpsStore>;
    if (!Array.isArray(parsed.attendance) || !Array.isArray(parsed.installments) || !Array.isArray(parsed.remarks)) {
      return createDefaultAcademyOps(admissionFeeRupees);
    }
    return {
      attendance: parsed.attendance,
      installments: parsed.installments,
      remarks: parsed.remarks,
    };
  } catch {
    return createDefaultAcademyOps(admissionFeeRupees);
  }
}

export const AcademyLoginPortal: React.FC<AcademyLoginPortalProps> = ({
  view,
  onSwitchView,
  onBackToHome,
  academyName,
  tagline,
  logoUrl,
  initials,
  siteSlug,
  studentLoginHref,
  brandingRemoved = false,
  registrationFeeRupees,
  admissionFeeRupees,
  onChangeAdmissionFee,
  scholarshipFeeRupees,
  paymentPercentActive,
  onTogglePaymentPercent,
  paymentPercent,
  studyProductsCount,
  localNotices,
  onAddNotice,
  onOpenLiveStudyRoom,
  onOpenLiveMeet,
  onOpenAdmissionForm,
}) => {
  // Parent login state
  const [parentIdentifier, setParentIdentifier] = useState('');
  const [parentPassword, setParentPassword] = useState('');
  const [showParentPw, setShowParentPw] = useState(false);
  const [parentError, setParentError] = useState<string | null>(null);
  const [parentSession, setParentSession] = useState<{ identifier: string; parentName: string; cadetName: string; batch: string } | null>(null);

  // Staff login state
  const [staffIdentifier, setStaffIdentifier] = useState('');
  const [staffPassword, setStaffPassword] = useState('');
  const [showStaffPw, setShowStaffPw] = useState(false);
  const [staffError, setStaffError] = useState<string | null>(null);
  const [staffSession, setStaffSession] = useState<{ identifier: string; name: string; role: string } | null>(null);
  const [staffTab, setStaffTab] = useState<'fees' | 'attendance' | 'notices' | 'batches' | 'notes'>('fees');
  const [customNoticeInput, setCustomNoticeInput] = useState('');

  // Shared Parent <-> Staff synced operations store (persisted per academy slug)
  const opsStorageKey = `academy_ops_${siteSlug || 'default'}`;
  const [opsStore, setOpsStore] = useState<AcademyOpsStore>(() => loadAcademyOps(opsStorageKey, admissionFeeRupees));

  useEffect(() => {
    try {
      window.localStorage.setItem(opsStorageKey, JSON.stringify(opsStore));
    } catch {
      // ignore storage quota issues
    }
  }, [opsStorageKey, opsStore]);

  // Staff Attendance, Installment & Remark form states
  const [attDate, setAttDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [attBatch, setAttBatch] = useState('RMS & Sainik Class 6th');
  const [attStatus, setAttStatus] = useState<'Present' | 'Absent' | 'Leave'>('Present');
  const [attTopic, setAttTopic] = useState('');
  const [utrDrafts, setUtrDrafts] = useState<Record<string, string>>({});
  const [remarkCategory, setRemarkCategory] = useState<'Academic' | 'Discipline' | 'PTM'>('Academic');
  const [remarkInput, setRemarkInput] = useState('');

  const attendanceSummary = useMemo(() => {
    const total = opsStore.attendance.length;
    const present = opsStore.attendance.filter((r) => r.status === 'Present').length;
    const percent = total > 0 ? Math.round((present / total) * 100) : 0;
    return { total, present, percent };
  }, [opsStore.attendance]);

  const feeSummary = useMemo(() => {
    const paid = opsStore.installments.filter((i) => i.status === 'Paid');
    const pending = opsStore.installments.filter((i) => i.status === 'Pending');
    const paidTotal = paid.reduce((s, i) => s + i.amountRupees, 0);
    const pendingTotal = pending.reduce((s, i) => s + i.amountRupees, 0);
    return { paidCount: paid.length, pendingCount: pending.length, paidTotal, pendingTotal };
  }, [opsStore.installments]);

  const handleMarkAttendance = (e: React.FormEvent) => {
    e.preventDefault();
    const record: AttendanceRecord = {
      id: `att-${Date.now()}`,
      date: attDate || new Date().toISOString().slice(0, 10),
      batch: attBatch,
      status: attStatus,
      topic: attTopic.trim() || 'Live Interactive Class Session',
    };
    setOpsStore((prev) => ({
      ...prev,
      attendance: [record, ...prev.attendance.filter((r) => !(r.date === record.date && r.batch === record.batch))],
    }));
    setAttTopic('');
  };

  const handleMarkInstallmentPaid = (installmentId: string) => {
    const today = new Date().toISOString().slice(0, 10);
    const utrValue = (utrDrafts[installmentId] || `UPI${Date.now().toString().slice(-10)}`).trim().toUpperCase();
    const receiptNo = `ACA-RCPT-${new Date().getFullYear()}-${Date.now().toString().slice(-4)}`;
    setOpsStore((prev) => ({
      ...prev,
      installments: prev.installments.map((item) =>
        item.id === installmentId
          ? { ...item, status: 'Paid', utr: utrValue, paidOn: today, receiptNo }
          : item,
      ),
    }));
  };

  const handleAddRemark = (e: React.FormEvent) => {
    e.preventDefault();
    if (!remarkInput.trim()) return;
    const nextRemark: MentorRemark = {
      id: `rem-${Date.now()}`,
      date: new Date().toISOString().slice(0, 10),
      mentor: staffSession?.name || 'Academy Faculty',
      category: remarkCategory,
      note: remarkInput.trim(),
    };
    setOpsStore((prev) => ({ ...prev, remarks: [nextRemark, ...prev.remarks] }));
    setRemarkInput('');
  };

  const handleExportOpsCsv = () => {
    const rows = [
      ['Section', 'Date / Due Date', 'Batch / Label', 'Status', 'Details / UTR / Receipt'],
      ...opsStore.attendance.map((a) => ['Attendance', a.date, a.batch, a.status, a.topic]),
      ...opsStore.installments.map((f) => [
        'Fee Installment',
        f.paidOn || f.dueDate,
        f.label,
        f.status,
        `INR ${f.amountRupees}${f.utr ? ` | UTR: ${f.utr}` : ''}${f.receiptNo ? ` | Receipt: ${f.receiptNo}` : ''}`,
      ]),
      ...opsStore.remarks.map((r) => ['Mentor Remark', r.date, `${r.mentor} (${r.category})`, 'Published', r.note]),
    ];
    const csv = rows.map((line) => line.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${siteSlug || 'academy'}-attendance-fees-report.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handlePrintFeeReceipt = (inst: FeeInstallment) => {
    if (typeof window === 'undefined') return;
    const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    const studentName = parentSession?.cadetName || 'Cadet Aarav Sharma';
    const parentName = parentSession?.parentName || 'Mr. Rajesh Sharma';
    const batchName = parentSession?.batch || 'RMS & Sainik School · Class 6th Live Batch';
    const html = `<!doctype html><html><head><meta charset="utf-8"/><title>Fee Receipt ${esc(inst.receiptNo || inst.id)}</title>
      <style>
        body{font-family:system-ui,-apple-system,sans-serif;background:#f8fafc;padding:24px;color:#0f172a}
        .card{max-width:680px;margin:0 auto;background:#fff;border:2px solid #0B1F4D;border-radius:16px;padding:28px}
        .top{display:flex;justify-content:space-between;align-items:center;border-bottom:2px solid #e2e8f0;padding-bottom:16px}
        h1{margin:0;font-size:20px;color:#0B1F4D}
        .badge{background:#ecfdf5;color:#047857;border:1px solid #a7f3d0;padding:4px 10px;border-radius:999px;font-size:12px;font-weight:700}
        table{width:100%;border-collapse:collapse;margin-top:18px;font-size:13px}
        td{padding:10px 8px;border-bottom:1px solid #e2e8f0}
        td:first-child{color:#475569;font-weight:600;width:40%}
        td:last-child{font-weight:700;color:#0f172a}
        .foot{margin-top:24px;font-size:11px;color:#64748b;display:flex;justify-content:space-between}
      </style></head><body>
      <div class="card">
        <div class="top">
          <div><h1>${esc(academyName)}</h1><div style="font-size:12px;color:#475569;margin-top:4px">${esc(tagline)}</div></div>
          <span class="badge">PAID · OFFICIAL RECEIPT</span>
        </div>
        <table>
          <tr><td>Receipt Number</td><td>${esc(inst.receiptNo || 'ACA-RCPT-VERIFIED')}</td></tr>
          <tr><td>Student / Cadet Name</td><td>${esc(studentName)}</td></tr>
          <tr><td>Parent / Guardian</td><td>${esc(parentName)}</td></tr>
          <tr><td>Batch</td><td>${esc(batchName)}</td></tr>
          <tr><td>Fee Head</td><td>${esc(inst.label)}</td></tr>
          <tr><td>Amount Paid</td><td>₹ ${inst.amountRupees.toLocaleString('en-IN')}</td></tr>
          <tr><td>Payment Date</td><td>${esc(inst.paidOn || inst.dueDate)}</td></tr>
          <tr><td>Transaction / UTR Ref.</td><td>${esc(inst.utr || 'Verified at Academy Desk')}</td></tr>
        </table>
        <div class="foot"><span>Generated via ${esc(academyName)} Parent &amp; Staff Portal</span><span>Digitally Verified</span></div>
      </div></body></html>`;
    const popup = window.open('', '_blank', 'width=820,height=700');
    if (!popup) return;
    popup.document.open();
    popup.document.write(html);
    popup.document.close();
    popup.onload = () => {
      window.setTimeout(() => {
        popup.focus();
        popup.print();
      }, 250);
    };
  };

  const handleParentSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = parentIdentifier.trim();
    if (!trimmed) {
      setParentError('Please enter your registered mobile number or student Roll No.');
      return;
    }
    if (parentPassword.trim().length < 4) {
      setParentError('Please enter your password (minimum 4 characters).');
      return;
    }
    setParentError(null);
    setParentSession({
      identifier: trimmed,
      parentName: 'Mr. Rajesh Sharma',
      cadetName: 'Cadet Aarav Sharma',
      batch: 'RMS & Sainik School · Class 6th Live Batch',
    });
  };

  const handleDemoParentLogin = () => {
    setParentIdentifier('98260-44510');
    setParentPassword('cadet@2026');
    setParentError(null);
    setParentSession({
      identifier: '98260-44510',
      parentName: 'Mr. Rajesh Sharma',
      cadetName: 'Cadet Aarav Sharma',
      batch: 'RMS & Sainik School · Class 6th Live Batch',
    });
  };

  const handleStaffSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = staffIdentifier.trim();
    if (!trimmed) {
      setStaffError('Please enter your Academy Staff ID or official email.');
      return;
    }
    if (staffPassword.trim().length < 4) {
      setStaffError('Please enter your password (minimum 4 characters).');
      return;
    }
    setStaffError(null);
    setStaffSession({
      identifier: trimmed,
      name: trimmed.includes('@') ? trimmed.split('@')[0] : 'Prof. R. K. Chauhan',
      role: 'Senior Academic Coordinator · Web Desk',
    });
  };

  const handleDemoStaffLogin = () => {
    setStaffIdentifier(`staff@${siteSlug}.eltnoy.com`);
    setStaffPassword('staff@2026');
    setStaffError(null);
    setStaffSession({
      identifier: `staff@${siteSlug}.eltnoy.com`,
      name: 'Prof. R. K. Chauhan',
      role: 'Senior Academic Coordinator · Web Desk',
    });
  };

  return (
    <section className="mx-auto max-w-6xl px-4 py-10 sm:py-14">
      {/* Top Breadcrumb / Back Bar */}
      <div className="mb-8 flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBackToHome}
          className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-extrabold text-[#0B1F4D] shadow-2xs transition hover:bg-slate-50"
        >
          <ArrowLeft className="h-4 w-4" /> Back to {academyName} Home
        </button>

        <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-slate-200 bg-white p-1 shadow-2xs">
          <button
            type="button"
            onClick={() => onSwitchView('hub')}
            className={`rounded-lg px-3 py-1.5 text-xs font-extrabold transition ${
              view === 'hub' ? 'bg-[#0B1F4D] text-white' : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            All Portals
          </button>
          <button
            type="button"
            onClick={() => onSwitchView('parent')}
            className={`rounded-lg px-3 py-1.5 text-xs font-extrabold transition ${
              view === 'parent' ? 'bg-violet-700 text-white' : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            Parent Login
          </button>
          <button
            type="button"
            onClick={() => onSwitchView('staff')}
            className={`rounded-lg px-3 py-1.5 text-xs font-extrabold transition ${
              view === 'staff' ? 'bg-sky-700 text-white' : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            Staff Login
          </button>
          <a
            href={studentLoginHref}
            className="inline-flex items-center gap-1 rounded-lg bg-emerald-50 px-3 py-1.5 text-xs font-extrabold text-emerald-800 transition hover:bg-emerald-100"
          >
            Student Login <ExternalLink className="h-3 w-3" />
          </a>
        </div>
      </div>

      {/* VIEW 1: PORTAL HUB (MATCHING ELTNOY RoleLoginPage "Choose your portal") */}
      {view === 'hub' && (
        <div>
          <div className="mb-10 text-center">
            <p className="text-xs font-bold uppercase tracking-widest text-indigo-700">Secure access</p>
            <h1 className="mt-2 font-serif text-3xl font-black text-[#0B1F4D] sm:text-4xl">
              Choose your portal
            </h1>
            <p className="mx-auto mt-2 max-w-2xl text-sm text-slate-600">
              Select your {academyName} role to sign in. Parent &amp; Staff logins open right here on the academy portal, while Student Login redirects directly to the official ELTNOY Student Portal.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
            {/* Card 1: Parent Login */}
            <button
              type="button"
              onClick={() => onSwitchView('parent')}
              className="group flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-7 text-left shadow-sm transition hover:-translate-y-1 hover:border-violet-300 hover:shadow-lg"
            >
              <div>
                <div className="flex items-center justify-between">
                  <div className="inline-flex rounded-xl bg-violet-700 p-3 text-white shadow-sm">
                    <Users className="h-6 w-6" />
                  </div>
                  <span className="rounded-full bg-violet-50 px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-violet-700">
                    Parent Portal
                  </span>
                </div>
                <h2 className="mt-5 font-serif text-xl font-black text-slate-900">Parent Login</h2>
                <p className="mt-2 text-sm leading-6 text-slate-600">
                  Track your child&apos;s daily attendance, RMS / Sainik / RIMC mock test ranks, fee receipts, mentor remarks &amp; Parents App.
                </p>
              </div>
              <div className="mt-6 inline-flex items-center gap-1.5 text-sm font-bold text-violet-700">
                Continue to Parent Login <ArrowRight className="h-4 w-4 transition group-hover:translate-x-1" />
              </div>
            </button>

            {/* Card 2: Staff Login */}
            <button
              type="button"
              onClick={() => onSwitchView('staff')}
              className="group flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-7 text-left shadow-sm transition hover:-translate-y-1 hover:border-sky-300 hover:shadow-lg"
            >
              <div>
                <div className="flex items-center justify-between">
                  <div className="inline-flex rounded-xl bg-sky-700 p-3 text-white shadow-sm">
                    <UserCheck className="h-6 w-6" />
                  </div>
                  <span className="rounded-full bg-sky-50 px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-sky-700">
                    Staff Web Desk
                  </span>
                </div>
                <h2 className="mt-5 font-serif text-xl font-black text-slate-900">Staff Login</h2>
                <p className="mt-2 text-sm leading-6 text-slate-600">
                  Academy faculty &amp; admin desk on web — adjust admission fees, post live notices, launch Live Study Room &amp; manage notes.
                </p>
              </div>
              <div className="mt-6 inline-flex items-center gap-1.5 text-sm font-bold text-sky-700">
                Continue to Staff Login <ArrowRight className="h-4 w-4 transition group-hover:translate-x-1" />
              </div>
            </button>

            {/* Card 3: Student Login (Direct ELTNOY Redirect) */}
            <a
              href={studentLoginHref}
              className="group flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-7 text-left shadow-sm transition hover:-translate-y-1 hover:border-emerald-300 hover:shadow-lg"
            >
              <div>
                <div className="flex items-center justify-between">
                  <div className="inline-flex rounded-xl bg-emerald-700 p-3 text-white shadow-sm">
                    <GraduationCap className="h-6 w-6" />
                  </div>
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-emerald-700">
                    ELTNOY Portal <ExternalLink className="h-2.5 w-2.5" />
                  </span>
                </div>
                <h2 className="mt-5 font-serif text-xl font-black text-slate-900">Student Login</h2>
                <p className="mt-2 text-sm leading-6 text-slate-600">
                  Sign in directly on the official ELTNOY Student Portal for online exams, admit cards, test series, results &amp; cadet dashboard.
                </p>
              </div>
              <div className="mt-6 inline-flex items-center gap-1.5 text-sm font-bold text-emerald-700">
                Continue to ELTNOY Student Login <ExternalLink className="h-4 w-4 transition group-hover:translate-x-0.5" />
              </div>
            </a>
          </div>
        </div>
      )}

      {/* VIEW 2: PARENT LOGIN (SPLIT-SCREEN LIKE ELTNOY RoleLoginPage + AUTHENTICATED PARENT WORKSPACE) */}
      {view === 'parent' && (
        !parentSession ? (
          <div className="mx-auto grid max-w-4xl overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-xl md:grid-cols-[0.9fr_1.1fr]">
            {/* Left Accent Panel */}
            <div className="flex flex-col justify-between bg-gradient-to-br from-violet-800 via-violet-700 to-indigo-900 p-8 text-white sm:p-10">
              <div>
                <div className="flex items-center gap-3">
                  <div className="inline-flex rounded-2xl bg-white/15 p-3">
                    <Users className="h-7 w-7" />
                  </div>
                  {logoUrl ? (
                    <img src={logoUrl} alt={`${academyName} logo`} className="h-11 w-11 rounded-full border border-amber-300 bg-white object-contain p-0.5" />
                  ) : (
                    <span className="grid h-11 w-11 place-items-center rounded-full border border-amber-300 bg-white/15 font-serif text-xs font-black text-amber-200">
                      {initials}
                    </span>
                  )}
                </div>
                <p className="mt-6 text-xs font-bold uppercase tracking-widest text-violet-200">Parent Portal</p>
                <h1 className="mt-2 font-serif text-3xl font-black">Parent Login</h1>
                <p className="mt-3 text-sm leading-relaxed text-violet-100">
                  Stay connected with your child&apos;s RMS, Sainik School &amp; RIMC preparation — live attendance, weekly mock test ranks, fee receipts &amp; Parent-Teacher Live Meet.
                </p>

                <ul className="mt-6 space-y-2 text-xs text-violet-100">
                  <li className="flex items-center gap-2"><CheckCircle2 className="h-4 w-4 text-amber-300" /> Real-time Daily Attendance &amp; Class Alerts</li>
                  <li className="flex items-center gap-2"><CheckCircle2 className="h-4 w-4 text-amber-300" /> Weekly OMR / CBT Test Reports &amp; AIR Rank</li>
                  <li className="flex items-center gap-2"><CheckCircle2 className="h-4 w-4 text-amber-300" /> Direct Parents App &amp; Live PTM Access</li>
                </ul>
              </div>

              <div className="mt-8 border-t border-white/15 pt-4 text-xs text-violet-200">
                <p className="font-bold text-white">{academyName}</p>
                <p className="mt-0.5 opacity-85">{tagline}</p>
              </div>
            </div>

            {/* Right Sign-in Form */}
            <div className="p-8 sm:p-10">
              <button
                type="button"
                onClick={() => onSwitchView('hub')}
                className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-500 hover:text-slate-900"
              >
                <ArrowLeft className="h-3.5 w-3.5" /> All login options
              </button>

              <h2 className="mt-5 font-serif text-2xl font-black text-slate-900">Sign in to Parent Account</h2>
              <p className="mt-1 text-sm text-slate-600">
                Enter your registered parent mobile number or cadet Roll No. to continue.
              </p>

              {parentError && (
                <div className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-bold text-rose-800">
                  {parentError}
                </div>
              )}

              <form onSubmit={handleParentSubmit} className="mt-6 space-y-4">
                <div>
                  <label className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-slate-700">
                    Parent Mobile / Cadet Roll No.
                  </label>
                  <input
                    type="text"
                    required
                    value={parentIdentifier}
                    onChange={(e) => setParentIdentifier(e.target.value)}
                    placeholder="e.g. 9826044510 or RMS2684"
                    className="w-full rounded-lg border border-slate-300 bg-slate-50 px-4 py-3 text-sm text-slate-900 outline-none transition focus:border-violet-600 focus:bg-white focus:ring-2 focus:ring-violet-200"
                  />
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-slate-700">
                    Password
                  </label>
                  <div className="relative">
                    <input
                      type={showParentPw ? 'text' : 'password'}
                      required
                      value={parentPassword}
                      onChange={(e) => setParentPassword(e.target.value)}
                      placeholder="Enter your password"
                      className="w-full rounded-lg border border-slate-300 bg-slate-50 px-4 py-3 pr-11 text-sm text-slate-900 outline-none transition focus:border-violet-600 focus:bg-white focus:ring-2 focus:ring-violet-200"
                    />
                    <button
                      type="button"
                      onClick={() => setShowParentPw((v) => !v)}
                      aria-label={showParentPw ? 'Hide password' : 'Show password'}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-800"
                    >
                      {showParentPw ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-violet-700 px-5 py-3 text-sm font-extrabold text-white shadow-sm transition hover:bg-violet-800"
                >
                  <LockKeyhole className="h-4 w-4" /> Sign in to Parent Portal
                </button>
              </form>

              <div className="mt-4">
                <button
                  type="button"
                  onClick={handleDemoParentLogin}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-violet-200 bg-violet-50 px-4 py-2.5 text-xs font-extrabold text-violet-800 transition hover:bg-violet-100"
                >
                  <Sparkles className="h-3.5 w-3.5" /> Quick Demo Parent Sign In (Preview Dashboard)
                </button>
              </div>

              <div className="mt-6 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-4 text-xs">
                <a href={studentLoginHref} className="inline-flex items-center gap-1 font-bold text-emerald-700 hover:underline">
                  Student Login (ELTNOY) <ExternalLink className="h-3 w-3" />
                </a>
                <button type="button" onClick={() => onSwitchView('staff')} className="font-bold text-sky-700 hover:underline">
                  Staff Login →
                </button>
              </div>
            </div>
          </div>
        ) : (
          /* AUTHENTICATED PARENT WORKSPACE */
          <div className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-4 rounded-3xl bg-gradient-to-r from-violet-900 via-violet-800 to-indigo-900 p-6 text-white shadow-lg">
              <div className="flex items-center gap-4">
                <div className="grid h-14 w-14 place-items-center rounded-2xl bg-white/15 text-amber-300">
                  <Users className="h-7 w-7" />
                </div>
                <div>
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/20 px-2.5 py-0.5 text-[10px] font-extrabold uppercase text-emerald-200">
                    <Smartphone className="h-3 w-3" /> Parents Portal &amp; App Synced
                  </span>
                  <h2 className="mt-1 font-serif text-2xl font-black">Welcome, {parentSession.parentName}</h2>
                  <p className="text-xs text-violet-200">
                    Ward: <strong className="text-white">{parentSession.cadetName}</strong> · {parentSession.batch} · ID: {parentSession.identifier}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setParentSession(null)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-white/30 bg-white/10 px-4 py-2 text-xs font-extrabold text-white hover:bg-white/20"
              >
                <LogOut className="h-3.5 w-3.5" /> Sign Out
              </button>
            </div>

            {/* Parent KPI Strip (Live Synced with Staff Web Desk) */}
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
              {[
                {
                  label: 'Live Attendance',
                  value: `${attendanceSummary.percent}%`,
                  sub: `${attendanceSummary.present} / ${attendanceSummary.total} Sessions Present`,
                  tone: 'text-emerald-700 bg-emerald-50 border-emerald-200',
                },
                {
                  label: 'Latest Mock Rank',
                  value: 'AIR #18',
                  sub: 'RMS CET Mock #12',
                  tone: 'text-violet-700 bg-violet-50 border-violet-200',
                },
                {
                  label: 'Fee Installments',
                  value: feeSummary.pendingCount === 0 ? 'All Paid' : `${feeSummary.pendingCount} Due`,
                  sub: feeSummary.pendingCount === 0
                    ? `₹${feeSummary.paidTotal.toLocaleString('en-IN')} Paid`
                    : `₹${feeSummary.pendingTotal.toLocaleString('en-IN')} Pending`,
                  tone: feeSummary.pendingCount === 0
                    ? 'text-blue-700 bg-blue-50 border-blue-200'
                    : 'text-amber-800 bg-amber-50 border-amber-200',
                },
                {
                  label: 'Mentor Remarks',
                  value: `${opsStore.remarks.length}`,
                  sub: 'Synced from Staff Desk',
                  tone: 'text-sky-800 bg-sky-50 border-sky-200',
                },
              ].map((stat) => (
                <div key={stat.label} className={`rounded-2xl border p-4 ${stat.tone}`}>
                  <p className="text-[11px] font-bold uppercase tracking-wide opacity-80">{stat.label}</p>
                  <p className="mt-1 font-serif text-2xl font-black">{stat.value}</p>
                  <p className="mt-0.5 text-[11px] font-semibold opacity-80">{stat.sub}</p>
                </div>
              ))}
            </div>

            {/* Live Fee Installments + Attendance & Mentor Remarks */}
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs lg:col-span-7">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="flex items-center gap-2 font-serif text-lg font-black text-[#0B1F4D]">
                    <CreditCard className="h-5 w-5 text-blue-700" /> Fee Installments &amp; Receipts
                  </h3>
                  <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-[10px] font-extrabold text-emerald-700">
                    Live Synced with Staff Desk
                  </span>
                </div>
                <div className="mt-4 overflow-x-auto">
                  <table className="w-full border-collapse text-left text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                        <th className="px-3 py-2 font-bold">Installment</th>
                        <th className="px-3 py-2 font-bold">Amount</th>
                        <th className="px-3 py-2 font-bold">Status</th>
                        <th className="px-3 py-2 font-bold text-right">Receipt</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {opsStore.installments.map((inst) => (
                        <tr key={inst.id} className="hover:bg-slate-50">
                          <td className="px-3 py-2.5">
                            <p className="font-extrabold text-[#0B1F4D]">{inst.label}</p>
                            <p className="text-[10px] text-slate-500">
                              {inst.status === 'Paid' ? `Paid ${inst.paidOn} · UTR ${inst.utr}` : `Due by ${inst.dueDate}`}
                            </p>
                          </td>
                          <td className="px-3 py-2.5 font-black text-slate-800">₹{inst.amountRupees.toLocaleString('en-IN')}</td>
                          <td className="px-3 py-2.5">
                            <span className={`rounded-full px-2 py-0.5 text-[10px] font-extrabold ${
                              inst.status === 'Paid' ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-800'
                            }`}>
                              {inst.status}
                            </span>
                          </td>
                          <td className="px-3 py-2.5 text-right">
                            {inst.status === 'Paid' ? (
                              <button
                                type="button"
                                onClick={() => handlePrintFeeReceipt(inst)}
                                className="inline-flex items-center gap-1 rounded-lg border border-blue-200 bg-blue-50 px-2.5 py-1 text-[11px] font-extrabold text-blue-800 hover:bg-blue-100"
                              >
                                <Printer className="h-3 w-3" /> Print Receipt
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={onOpenAdmissionForm}
                                className="inline-flex items-center gap-1 rounded-lg bg-[#0B1F4D] px-2.5 py-1 text-[11px] font-extrabold text-white hover:bg-blue-900"
                              >
                                Pay Now
                              </button>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs lg:col-span-5">
                <div>
                  <h3 className="flex items-center gap-2 font-serif text-base font-black text-[#0B1F4D]">
                    <ClipboardCheck className="h-4 w-4 text-emerald-600" /> Recent Daily Attendance
                  </h3>
                  <div className="mt-2.5 space-y-1.5">
                    {opsStore.attendance.slice(0, 4).map((att) => (
                      <div key={att.id} className="flex items-center justify-between gap-2 rounded-xl border border-slate-100 bg-slate-50 px-3 py-2 text-xs">
                        <div className="min-w-0">
                          <p className="font-bold text-slate-800 truncate">{att.topic}</p>
                          <p className="text-[10px] text-slate-500">{att.date} · {att.batch}</p>
                        </div>
                        <span className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-extrabold ${
                          att.status === 'Present'
                            ? 'bg-emerald-100 text-emerald-800'
                            : att.status === 'Leave'
                              ? 'bg-amber-100 text-amber-800'
                              : 'bg-rose-100 text-rose-800'
                        }`}>
                          {att.status}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="border-t border-slate-100 pt-3">
                  <h3 className="flex items-center gap-2 font-serif text-base font-black text-[#0B1F4D]">
                    <MessageSquareText className="h-4 w-4 text-violet-700" /> Faculty Remarks
                  </h3>
                  <div className="mt-2 space-y-2">
                    {opsStore.remarks.slice(0, 3).map((rem) => (
                      <div key={rem.id} className="rounded-xl border border-violet-100 bg-violet-50/50 p-3 text-xs">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-extrabold text-violet-900">{rem.mentor}</span>
                          <span className="rounded-full bg-white px-2 py-0.5 text-[10px] font-bold text-violet-700">{rem.category} · {rem.date}</span>
                        </div>
                        <p className="mt-1 text-slate-700 leading-relaxed">{rem.note}</p>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
              {/* Recent Test Performance */}
              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs lg:col-span-7">
                <h3 className="flex items-center gap-2 font-serif text-lg font-black text-[#0B1F4D]">
                  <Award className="h-5 w-5 text-violet-700" /> Recent Mock Test Reports
                </h3>
                <div className="mt-4 overflow-x-auto">
                  <table className="w-full border-collapse text-left text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                        <th className="px-3 py-2.5 font-bold">Examination</th>
                        <th className="px-3 py-2.5 font-bold">Date</th>
                        <th className="px-3 py-2.5 font-bold">Score</th>
                        <th className="px-3 py-2.5 font-bold">Rank</th>
                        <th className="px-3 py-2.5 font-bold">Remarks</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {DEMO_PARENT_SCORES.map((row) => (
                        <tr key={row.test} className="hover:bg-slate-50">
                          <td className="px-3 py-2.5 font-extrabold text-[#0B1F4D]">{row.test}</td>
                          <td className="px-3 py-2.5 text-slate-600">{row.date}</td>
                          <td className="px-3 py-2.5 font-black text-violet-800">{row.score}</td>
                          <td className="px-3 py-2.5 font-bold text-emerald-700">{row.rank}</td>
                          <td className="px-3 py-2.5">
                            <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-extrabold text-emerald-700">
                              {row.status}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Parent Quick Actions */}
              <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs lg:col-span-5">
                <h3 className="flex items-center gap-2 font-serif text-lg font-black text-[#0B1F4D]">
                  <ShieldCheck className="h-5 w-5 text-emerald-600" /> Parent Quick Actions
                </h3>
                <div className="space-y-2.5">
                  <button
                    type="button"
                    onClick={onOpenLiveMeet}
                    className="flex w-full items-center justify-between rounded-xl border border-emerald-200 bg-emerald-50/70 px-4 py-3 text-left text-xs font-extrabold text-emerald-900 transition hover:bg-emerald-100"
                  >
                    <span className="flex items-center gap-2"><Video className="h-4 w-4 text-emerald-700" /> Join Parent-Teacher Live Meet</span>
                    <ArrowRight className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={onOpenAdmissionForm}
                    className="flex w-full items-center justify-between rounded-xl border border-blue-200 bg-blue-50/70 px-4 py-3 text-left text-xs font-extrabold text-blue-900 transition hover:bg-blue-100"
                  >
                    <span className="flex items-center gap-2"><Wallet className="h-4 w-4 text-blue-700" /> Pay Academy Fee / Renew Batch</span>
                    <ArrowRight className="h-4 w-4" />
                  </button>
                  <a
                    href={studentLoginHref}
                    className="flex w-full items-center justify-between rounded-xl border border-violet-200 bg-violet-50/70 px-4 py-3 text-left text-xs font-extrabold text-violet-900 transition hover:bg-violet-100"
                  >
                    <span className="flex items-center gap-2"><GraduationCap className="h-4 w-4 text-violet-700" /> Open ELTNOY Student Exam Portal</span>
                    <ExternalLink className="h-4 w-4" />
                  </a>
                </div>
                <div className="flex items-center justify-between rounded-xl bg-slate-50 px-3.5 py-2.5 text-[11px] text-slate-600">
                  <span className="flex items-center gap-1.5 font-semibold"><Download className="h-3.5 w-3.5 text-violet-700" /> {academyName} Parents App</span>
                  <span className="font-bold text-emerald-700">Android &amp; iOS Ready</span>
                </div>
              </div>
            </div>
          </div>
        )
      )}

      {/* VIEW 3: STAFF LOGIN (SPLIT-SCREEN LIKE ELTNOY RoleLoginPage + AUTHENTICATED STAFF WEB WORKSPACE) */}
      {view === 'staff' && (
        !staffSession ? (
          <div className="mx-auto grid max-w-4xl overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-xl md:grid-cols-[0.9fr_1.1fr]">
            {/* Left Accent Panel */}
            <div className="flex flex-col justify-between bg-gradient-to-br from-[#061844] via-sky-800 to-blue-950 p-8 text-white sm:p-10">
              <div>
                <div className="flex items-center gap-3">
                  <div className="inline-flex rounded-2xl bg-white/15 p-3">
                    <UserCheck className="h-7 w-7" />
                  </div>
                  {logoUrl ? (
                    <img src={logoUrl} alt={`${academyName} logo`} className="h-11 w-11 rounded-full border border-amber-300 bg-white object-contain p-0.5" />
                  ) : (
                    <span className="grid h-11 w-11 place-items-center rounded-full border border-amber-300 bg-white/15 font-serif text-xs font-black text-amber-200">
                      {initials}
                    </span>
                  )}
                </div>
                <p className="mt-6 text-xs font-bold uppercase tracking-widest text-sky-200">Staff Web Portal</p>
                <h1 className="mt-2 font-serif text-3xl font-black">Staff Login</h1>
                <p className="mt-3 text-sm leading-relaxed text-sky-100">
                  Dedicated web workspace for {academyName} teachers and coordinators — update admission fees live, publish ticker notices, launch Live Study Room &amp; manage study material.
                </p>

                <ul className="mt-6 space-y-2 text-xs text-sky-100">
                  <li className="flex items-center gap-2"><CheckCircle2 className="h-4 w-4 text-amber-300" /> Live Admission Fee &amp; Payment % Control</li>
                  <li className="flex items-center gap-2"><CheckCircle2 className="h-4 w-4 text-amber-300" /> Instant Latest News Ticker Publisher</li>
                  <li className="flex items-center gap-2"><CheckCircle2 className="h-4 w-4 text-amber-300" /> Host Zero-Recording Live Study Room</li>
                </ul>
              </div>

              <div className="mt-8 border-t border-white/15 pt-4 text-xs text-sky-200">
                <p className="font-bold text-white">{academyName}</p>
                <p className="mt-0.5 opacity-85">{brandingRemoved ? 'Academy Web Operations Desk' : 'Powered by ELTNOY Technology'}</p>
              </div>
            </div>

            {/* Right Sign-in Form */}
            <div className="p-8 sm:p-10">
              <button
                type="button"
                onClick={() => onSwitchView('hub')}
                className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-500 hover:text-slate-900"
              >
                <ArrowLeft className="h-3.5 w-3.5" /> All login options
              </button>

              <h2 className="mt-5 font-serif text-2xl font-black text-slate-900">Sign in to Staff Web Desk</h2>
              <p className="mt-1 text-sm text-slate-600">
                Enter your Academy Staff ID or official email address and password.
              </p>

              {staffError && (
                <div className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-bold text-rose-800">
                  {staffError}
                </div>
              )}

              <form onSubmit={handleStaffSubmit} className="mt-6 space-y-4">
                <div>
                  <label className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-slate-700">
                    Staff ID / Official Email
                  </label>
                  <input
                    type="text"
                    required
                    value={staffIdentifier}
                    onChange={(e) => setStaffIdentifier(e.target.value)}
                    placeholder={`e.g. staff@${siteSlug}.eltnoy.com`}
                    className="w-full rounded-lg border border-slate-300 bg-slate-50 px-4 py-3 text-sm text-slate-900 outline-none transition focus:border-sky-600 focus:bg-white focus:ring-2 focus:ring-sky-200"
                  />
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-slate-700">
                    Password
                  </label>
                  <div className="relative">
                    <input
                      type={showStaffPw ? 'text' : 'password'}
                      required
                      value={staffPassword}
                      onChange={(e) => setStaffPassword(e.target.value)}
                      placeholder="Enter your password"
                      className="w-full rounded-lg border border-slate-300 bg-slate-50 px-4 py-3 pr-11 text-sm text-slate-900 outline-none transition focus:border-sky-600 focus:bg-white focus:ring-2 focus:ring-sky-200"
                    />
                    <button
                      type="button"
                      onClick={() => setShowStaffPw((v) => !v)}
                      aria-label={showStaffPw ? 'Hide password' : 'Show password'}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-800"
                    >
                      {showStaffPw ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-sky-700 px-5 py-3 text-sm font-extrabold text-white shadow-sm transition hover:bg-sky-800"
                >
                  <LockKeyhole className="h-4 w-4" /> Sign in to Staff Portal
                </button>
              </form>

              <div className="mt-4">
                <button
                  type="button"
                  onClick={handleDemoStaffLogin}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-sky-200 bg-sky-50 px-4 py-2.5 text-xs font-extrabold text-sky-800 transition hover:bg-sky-100"
                >
                  <Sparkles className="h-3.5 w-3.5" /> Quick Demo Staff Sign In (Open Web Desk)
                </button>
              </div>

              <div className="mt-6 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-4 text-xs">
                <a href="/login/center" className="inline-flex items-center gap-1 font-bold text-[#0B1F4D] hover:underline">
                  Full ELTNOY Organisation Login <ExternalLink className="h-3 w-3" />
                </a>
                <a href={studentLoginHref} className="inline-flex items-center gap-1 font-bold text-emerald-700 hover:underline">
                  Student Login <ExternalLink className="h-3 w-3" />
                </a>
              </div>
            </div>
          </div>
        ) : (
          /* AUTHENTICATED STAFF WEB WORKSPACE */
          <div className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-4 rounded-3xl bg-gradient-to-r from-[#061844] via-sky-800 to-blue-950 p-6 text-white shadow-lg">
              <div className="flex items-center gap-4">
                <div className="grid h-14 w-14 place-items-center rounded-2xl bg-white/15 text-amber-300">
                  <UserCheck className="h-7 w-7" />
                </div>
                <div>
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-400/20 px-2.5 py-0.5 text-[10px] font-extrabold uppercase text-amber-200">
                    Web Operations Panel · Active
                  </span>
                  <h2 className="mt-1 font-serif text-2xl font-black">{academyName} — Staff Web Desk</h2>
                  <p className="text-xs text-sky-200">
                    Signed in as <strong className="text-white">{staffSession.name}</strong> · {staffSession.role} ({staffSession.identifier})
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <a
                  href="/login/center"
                  className="inline-flex items-center gap-1.5 rounded-xl bg-amber-400 px-3.5 py-2 text-xs font-black text-[#061538] hover:bg-amber-300"
                >
                  Full Organisation Portal <ExternalLink className="h-3.5 w-3.5" />
                </a>
                <button
                  type="button"
                  onClick={() => setStaffSession(null)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-white/30 bg-white/10 px-4 py-2 text-xs font-extrabold text-white hover:bg-white/20"
                >
                  <LogOut className="h-3.5 w-3.5" /> Sign Out
                </button>
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
              <div className="flex flex-wrap gap-2 border-b border-slate-100 pb-4">
                {([
                  ['fees', 'Admission Fee & Payment %', CreditCard],
                  ['attendance', 'Attendance, Fees & Remarks', ClipboardCheck],
                  ['notices', 'Publish Website Notice', Megaphone],
                  ['batches', 'Live Study Room & Batches', MonitorPlay],
                  ['notes', 'Notes & Books Store', BookOpen],
                ] as const).map(([key, label, Icon]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setStaffTab(key)}
                    className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-extrabold transition ${
                      staffTab === key ? 'bg-[#0B1F4D] text-white shadow-xs' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" /> {label}
                  </button>
                ))}
              </div>

              {staffTab === 'fees' && (
                <div className="mt-5 space-y-4 text-xs">
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                    <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
                      <p className="font-bold text-slate-500">Registration Form Fee</p>
                      <p className="mt-1 font-serif text-2xl font-black text-[#0B1F4D]">₹{registrationFeeRupees}</p>
                      <p className="mt-1 text-[11px] text-slate-500">Standard Fixed Fee</p>
                    </div>
                    <div className="rounded-xl border-2 border-emerald-300 bg-emerald-50/40 p-4">
                      <label className="block font-extrabold text-emerald-900">
                        Admission Form Fee (₹) — Live Editable
                        <input
                          type="number"
                          min={0}
                          max={50000}
                          value={admissionFeeRupees}
                          onChange={(e) => onChangeAdmissionFee(Math.max(0, Number(e.target.value) || 0))}
                          className="mt-1.5 w-full rounded-lg border border-emerald-400 bg-white px-3 py-2 text-base font-black text-[#0B1F4D]"
                        />
                      </label>
                      <p className="mt-1.5 text-[11px] font-semibold text-emerald-700">
                        Updates Admission Form &amp; Prospectus across the live website immediately.
                      </p>
                    </div>
                    <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
                      <p className="font-bold text-slate-500">Scholarship Form Fee</p>
                      <p className="mt-1 font-serif text-2xl font-black text-[#0B1F4D]">₹{scholarshipFeeRupees}</p>
                      <p className="mt-1 text-[11px] text-slate-500">Standard Fixed Fee</p>
                    </div>
                  </div>
                  <label className="flex items-center gap-2.5 rounded-xl border border-slate-200 bg-slate-50 p-3.5 font-bold text-slate-800">
                    <input
                      type="checkbox"
                      checked={paymentPercentActive}
                      onChange={(e) => onTogglePaymentPercent(e.target.checked)}
                      className="h-4 w-4 rounded border-slate-300"
                    />
                    Payment % Active ({paymentPercent}% gateway &amp; portal fee applied on online payments)
                  </label>
                </div>
              )}

              {staffTab === 'attendance' && (
                <div className="mt-5 space-y-6 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-sky-200 bg-sky-50/70 px-4 py-3">
                    <div>
                      <p className="font-extrabold text-[#0B1F4D]">Parent-Synced Attendance, Fee Installments &amp; Remarks</p>
                      <p className="text-[11px] text-slate-600">Any update here immediately reflects in the Parent Portal for {academyName}.</p>
                    </div>
                    <button
                      type="button"
                      onClick={handleExportOpsCsv}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 px-3.5 py-2 text-xs font-extrabold text-white hover:bg-emerald-800"
                    >
                      <FileSpreadsheet className="h-3.5 w-3.5" /> Export Attendance &amp; Fees CSV
                    </button>
                  </div>

                  {/* 1. Mark Daily Attendance */}
                  <form onSubmit={handleMarkAttendance} className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-3">
                    <p className="font-extrabold text-[#0B1F4D] flex items-center gap-1.5">
                      <ClipboardCheck className="h-4 w-4 text-emerald-700" /> Mark Daily Batch Attendance ({attendanceSummary.percent}% Present)
                    </p>
                    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-4">
                      <input
                        type="date"
                        value={attDate}
                        onChange={(e) => setAttDate(e.target.value)}
                        className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800"
                      />
                      <select
                        value={attBatch}
                        onChange={(e) => setAttBatch(e.target.value)}
                        className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800"
                      >
                        <option value="RMS & Sainik Class 6th">RMS &amp; Sainik Class 6th</option>
                        <option value="Sainik & RMS Class 9th">Sainik &amp; RMS Class 9th</option>
                        <option value="RIMC Dehradun Special">RIMC Dehradun Special</option>
                      </select>
                      <select
                        value={attStatus}
                        onChange={(e) => setAttStatus(e.target.value as 'Present' | 'Absent' | 'Leave')}
                        className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-slate-800"
                      >
                        <option value="Present">Present</option>
                        <option value="Absent">Absent</option>
                        <option value="Leave">Leave</option>
                      </select>
                      <input
                        type="text"
                        value={attTopic}
                        onChange={(e) => setAttTopic(e.target.value)}
                        placeholder="Topic covered today..."
                        className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-800"
                      />
                    </div>
                    <button
                      type="submit"
                      className="inline-flex items-center gap-1.5 rounded-xl bg-[#0B1F4D] px-4 py-2 text-xs font-extrabold text-white hover:bg-blue-900"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5 text-emerald-300" /> Save Attendance Entry
                    </button>
                  </form>

                  {/* 2. Fee Installment Tracker */}
                  <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-3">
                    <p className="font-extrabold text-[#0B1F4D] flex items-center gap-1.5">
                      <Wallet className="h-4 w-4 text-blue-700" /> Fee Installment Status (₹{feeSummary.paidTotal.toLocaleString('en-IN')} Paid · ₹{feeSummary.pendingTotal.toLocaleString('en-IN')} Pending)
                    </p>
                    <div className="space-y-2">
                      {opsStore.installments.map((inst) => (
                        <div key={inst.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5">
                          <div>
                            <p className="font-extrabold text-[#0B1F4D]">{inst.label} — ₹{inst.amountRupees.toLocaleString('en-IN')}</p>
                            <p className="text-[11px] text-slate-600">
                              {inst.status === 'Paid' ? `Paid on ${inst.paidOn} · UTR ${inst.utr} · Receipt ${inst.receiptNo}` : `Due ${inst.dueDate}`}
                            </p>
                          </div>
                          {inst.status === 'Paid' ? (
                            <button
                              type="button"
                              onClick={() => handlePrintFeeReceipt(inst)}
                              className="inline-flex items-center gap-1 rounded-lg border border-emerald-300 bg-emerald-50 px-3 py-1.5 text-[11px] font-extrabold text-emerald-800 hover:bg-emerald-100"
                            >
                              <Printer className="h-3.5 w-3.5" /> Receipt
                            </button>
                          ) : (
                            <div className="flex flex-wrap items-center gap-2">
                              <input
                                type="text"
                                value={utrDrafts[inst.id] ?? ''}
                                onChange={(e) => setUtrDrafts((prev) => ({ ...prev, [inst.id]: e.target.value }))}
                                placeholder="UTR / Receipt Ref"
                                className="w-40 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                              />
                              <button
                                type="button"
                                onClick={() => handleMarkInstallmentPaid(inst.id)}
                                className="rounded-lg bg-emerald-700 px-3 py-1.5 text-[11px] font-extrabold text-white hover:bg-emerald-800"
                              >
                                Mark Paid &amp; Sync
                              </button>
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* 3. Post Mentor Remark to Parent Portal */}
                  <form onSubmit={handleAddRemark} className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-3">
                    <p className="font-extrabold text-[#0B1F4D] flex items-center gap-1.5">
                      <MessageSquareText className="h-4 w-4 text-violet-700" /> Send Faculty Remark to Parent Portal
                    </p>
                    <div className="flex flex-col gap-2 sm:flex-row">
                      <select
                        value={remarkCategory}
                        onChange={(e) => setRemarkCategory(e.target.value as 'Academic' | 'Discipline' | 'PTM')}
                        className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-slate-800"
                      >
                        <option value="Academic">Academic</option>
                        <option value="Discipline">Discipline</option>
                        <option value="PTM">PTM</option>
                      </select>
                      <input
                        type="text"
                        value={remarkInput}
                        onChange={(e) => setRemarkInput(e.target.value)}
                        placeholder="Write feedback visible to parent immediately..."
                        className="flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-800"
                      />
                      <button
                        type="submit"
                        className="rounded-xl bg-violet-700 px-4 py-2 text-xs font-extrabold text-white hover:bg-violet-800"
                      >
                        Post Remark
                      </button>
                    </div>
                  </form>
                </div>
              )}

              {staffTab === 'notices' && (
                <div className="mt-5 space-y-4 text-xs">
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (!customNoticeInput.trim()) return;
                      onAddNotice(customNoticeInput.trim());
                      setCustomNoticeInput('');
                    }}
                    className="flex flex-col gap-2 sm:flex-row"
                  >
                    <input
                      value={customNoticeInput}
                      onChange={(e) => setCustomNoticeInput(e.target.value)}
                      placeholder="Type new update for Academy website Latest News flowing ticker..."
                      className="flex-1 rounded-xl border border-slate-300 bg-slate-50 px-4 py-2.5 text-sm text-slate-900 focus:border-sky-600 focus:bg-white focus:outline-none"
                    />
                    <button
                      type="submit"
                      className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#0B1F4D] px-5 py-2.5 text-xs font-extrabold text-white hover:bg-blue-900"
                    >
                      <Megaphone className="h-3.5 w-3.5 text-amber-300" /> Post Live to Ticker
                    </button>
                  </form>
                  <p className="text-[11px] text-slate-500">
                    Published notice turant website ke Latest News ticker aur Notice Board me dikhne lagega.
                  </p>
                  {localNotices.length > 0 && (
                    <ul className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-3">
                      {localNotices.map((n) => (
                        <li key={n.id} className="flex items-center justify-between gap-2 text-xs font-bold text-[#0B1F4D]">
                          <span className="flex items-center gap-2"><CalendarDays className="h-3.5 w-3.5 text-sky-700" /> {n.title}</span>
                          <span className="text-[10px] font-semibold text-emerald-700">{n.date}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}

              {staffTab === 'batches' && (
                <div className="mt-5 space-y-4 text-xs">
                  <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
                    {[
                      { title: 'Batch 01 · RMS + Sainik Class 6th', time: 'Starts 10 Feb 2027 · 4:00 PM Live', cadets: '48 Cadets Enrolled' },
                      { title: 'Batch 02 · Sainik + RMS Class 9th', time: 'Daily Evening · 5:30 PM Live', cadets: '36 Cadets Enrolled' },
                      { title: 'Batch 03 · RIMC Dehradun Special', time: 'Descriptive + Maths · 7:00 PM Live', cadets: '24 Cadets Enrolled' },
                    ].map((b) => (
                      <div key={b.title} className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                        <p className="font-extrabold text-[#0B1F4D]">{b.title}</p>
                        <p className="mt-1 text-slate-600">{b.time}</p>
                        <p className="mt-2 inline-block rounded-full bg-blue-100 px-2.5 py-0.5 text-[10px] font-extrabold text-blue-800">{b.cadets}</p>
                      </div>
                    ))}
                  </div>
                  <div className="flex flex-wrap gap-2.5">
                    <button
                      type="button"
                      onClick={onOpenLiveStudyRoom}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-4 py-2.5 text-xs font-extrabold text-white hover:bg-rose-700"
                    >
                      <Radio className="h-3.5 w-3.5" /> Start Live Study Room Class (No Recording)
                    </button>
                    <button
                      type="button"
                      onClick={onOpenLiveMeet}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-extrabold text-white hover:bg-emerald-700"
                    >
                      <Video className="h-3.5 w-3.5" /> Host Academy Live Meet
                    </button>
                  </div>
                </div>
              )}

              {staffTab === 'notes' && (
                <div className="mt-5 rounded-xl border border-slate-200 bg-slate-50 p-5 text-xs">
                  <p className="text-sm font-black text-[#0B1F4D]">
                    {studyProductsCount} PDF Notes, Printed Workbooks &amp; PYQ Packs active in Purchase Notes Gallery.
                  </p>
                  <p className="mt-1.5 text-slate-600">
                    Full Academy Dashboard, Exam Publishing, Wallet &amp; Website CMS manage karne ke liye ELTNOY Organisation Staff Portal open karein:
                  </p>
                  <a
                    href="/login/center"
                    className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-[#0B1F4D] px-4 py-2.5 text-xs font-extrabold text-white hover:bg-blue-900"
                  >
                    Open Full ELTNOY Organisation Portal <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                </div>
              )}
            </div>
          </div>
        )
      )}
    </section>
  );
};
