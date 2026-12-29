import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  Clock,
  Copy,
  Download,
  FileText,
  Film,
  FolderOpen,
  GraduationCap,
  HardDrive,
  IndianRupee,
  Mail,
  QrCode,
  Radio,
  RefreshCw,
  Search,
  UserCheck,
  Users,
  Video,
  Wallet,
  XCircle,
} from 'lucide-react';
import type { McqTeacherAccount } from '../../modules/mcqStudio/types';
import { generateQrSvgMarkup } from '../../utils/qrCode';
import { buildUpiUri } from '../../utils/subscription';

interface AdminRechargeOrder {
  id: string;
  teacherId: string;
  teacherName: string;
  teacherEmail: string | null;
  packCode: string;
  hours: number;
  seconds: number;
  amountPaise: number;
  utrNumber: string | null;
  status: 'pending_verification' | 'approved' | 'rejected';
  createdAt: string;
}

interface AdminStorageOrder {
  id: string;
  teacherId: string;
  teacherName: string;
  teacherEmail: string | null;
  packCode: string;
  gb: number;
  bytes: number;
  amountPaise: number;
  utrNumber: string | null;
  status: 'pending_verification' | 'approved' | 'rejected';
  createdAt: string;
}

interface AdminPayoutRequest {
  id: string;
  teacherId: string;
  teacherName: string;
  teacherEmail: string | null;
  amountPaise: number;
  payoutMethod: 'upi' | 'bank';
  upiId: string | null;
  bankAccountHolder: string | null;
  bankAccountNumber: string | null;
  bankIfsc: string | null;
  status: 'pending' | 'approved' | 'paid' | 'rejected';
  adminNote: string;
  createdAt: string;
}

interface AdminStudentPassOrder {
  id: string;
  studentId: string;
  studentName: string;
  studentEmail: string | null;
  amountPaise: number;
  days: number;
  utrNumber: string | null;
  status: 'pending_verification' | 'approved' | 'rejected';
  createdAt: string;
}

interface AdminChannelRow {
  userId: string;
  handle: string;
  channelName: string;
  tagline: string;
  isPublic: boolean;
  youtubeChannelUrl: string | null;
  teacherName: string;
  teacherEmail: string | null;
  creditsSeconds: number;
  earningsPaise: number;
  paidOutPaise: number;
  freeTrialsRemaining: number;
  totalSessionsCompleted: number;
  followersCount: number;
  sessionsCount: number;
  recordingsCount: number;
  createdAt: string;
}

interface AdminSessionRow {
  id: string;
  teacherId: string;
  teacherName: string;
  title: string;
  subject: string;
  status: string;
  isFreeTrial: boolean;
  maxDurationMinutes: number;
  youtubeVideoId: string | null;
  questionsCount: number;
  notesCount: number;
  startedAt: string | null;
  endedAt: string | null;
  createdAt: string;
}

interface AdminTestSeriesRow {
  id: string;
  sessionId: string | null;
  teacherId: string;
  teacherName: string;
  title: string;
  subject: string;
  questionCount: number;
  pricePaise: number;
  commissionPercent: number;
  isPublished: boolean;
  attemptsCount: number;
  createdAt: string;
}

interface AdminQuestionFolderRow {
  id: string;
  teacherId: string;
  teacherName: string;
  name: string;
  subject: string;
  description: string;
  questionsCount: number;
  createdAt: string;
}

interface AdminRecordingRow {
  id: string;
  teacherId: string;
  teacherName: string;
  sessionId: string | null;
  title: string;
  subject: string;
  sizeBytes: number;
  originalSizeBytes: number;
  durationSeconds: number;
  compressionPreset: string;
  isPublic: boolean;
  status: string;
  createdAt: string;
}

interface AdminPdfMartRow {
  id: string;
  teacherId: string;
  teacherName: string;
  title: string;
  subject: string;
  defaultPricePaise: number;
  commissionPercent: number;
  isActive: boolean;
  salesCount: number;
  salesPaise: number;
  createdAt: string;
}

interface AdminPdfPurchaseRow {
  id: string;
  pdfId: string;
  pdfTitle: string;
  teacherName: string;
  studentName: string;
  studentEmail: string;
  amountPaise: number;
  platformFeePaise: number;
  creatorSharePaise: number;
  gateway: string;
  utrNumber: string | null;
  status: string;
  createdAt: string;
}

interface AdminLmsBatchRow {
  id: string;
  teacherId: string;
  teacherName: string;
  title: string;
  subject: string;
  examCategory: string;
  pricePaise: number;
  validityDays: number;
  maxStudents: number;
  status: string;
  enrolledCount: number;
  pendingEnrollmentsCount: number;
  createdAt: string;
}

interface AdminStudentRow {
  id: string;
  fullName: string;
  email: string;
  freeTestsRemaining: number;
  passExpiresAt: string | null;
  attemptsCount: number;
  pdfPurchasesCount: number;
  createdAt: string;
}

interface AdminAttemptRow {
  id: string;
  studentName: string;
  studentEmail: string | null;
  testTitle: string;
  testSubject: string;
  teacherName: string;
  isFreeTrial: boolean;
  academySharePaise: number;
  createdAt: string;
}

interface AdminQuestionReportRow {
  id: string;
  testTitle: string;
  teacherName: string;
  questionNumber: number;
  reason: string;
  details: string;
  reporterName: string;
  status: string;
  resolvedAt: string | null;
  createdAt: string;
}

interface McqCastOpsOverview {
  stats: {
    channelsCount: number;
    totalChannelsCount?: number;
    sessionsCount: number;
    liveSessionsCount?: number;
    recordingsCount: number;
    totalStorageBytes: number;
    pendingTeachersCount?: number;
    approvedTeachersCount?: number;
    pendingStudentPassesCount?: number;
    studentsCount?: number;
    activePassStudentsCount?: number;
    testSeriesCount?: number;
    publishedTestSeriesCount?: number;
    questionFoldersCount?: number;
    bankQuestionsCount?: number;
    pdfMartCount?: number;
    pdfPurchasesCount?: number;
    pdfRevenuePaise?: number;
    lmsBatchesCount?: number;
    lmsEnrollmentsCount?: number;
    totalAttemptsCount?: number;
    openQuestionReportsCount?: number;
    approvedRechargePaise?: number;
    approvedStoragePaise?: number;
    approvedPassPaise?: number;
    totalPaidOutPaise?: number;
  };
  teachers?: McqTeacherAccount[];
  recharges: AdminRechargeOrder[];
  storageOrders: AdminStorageOrder[];
  payouts: AdminPayoutRequest[];
  studentPassOrders?: AdminStudentPassOrder[];
  channels?: AdminChannelRow[];
  sessions?: AdminSessionRow[];
  testSeries?: AdminTestSeriesRow[];
  questionFolders?: AdminQuestionFolderRow[];
  recordings?: AdminRecordingRow[];
  pdfMart?: AdminPdfMartRow[];
  pdfPurchases?: AdminPdfPurchaseRow[];
  lmsBatches?: AdminLmsBatchRow[];
  students?: AdminStudentRow[];
  recentAttempts?: AdminAttemptRow[];
  questionReports?: AdminQuestionReportRow[];
}

type SubTabId =
  | 'teachers'
  | 'recharges'
  | 'storage'
  | 'payouts'
  | 'student-passes'
  | 'channels'
  | 'sessions'
  | 'tests'
  | 'recordings'
  | 'pdfs'
  | 'lms'
  | 'students'
  | 'reports';

function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return '0 MB';
  const gb = bytes / (1024 * 1024 * 1024);
  if (gb >= 1) return `${gb.toFixed(2)} GB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function formatInr(paise: number): string {
  return `₹${(paise / 100).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
}

function formatDuration(seconds: number): string {
  if (!seconds || seconds <= 0) return '0m';
  const hrs = Math.floor(seconds / 3600);
  const mins = Math.floor((seconds % 3600) / 60);
  if (hrs > 0) return `${hrs}h ${mins}m`;
  return `${mins}m`;
}

function formatDate(isoStr: string | null | undefined): string {
  if (!isoStr) return '—';
  const d = new Date(isoStr);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
}

function matchesSearch(query: string, ...values: Array<string | number | null | undefined>): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  return values.some((v) => v !== null && v !== undefined && String(v).toLowerCase().includes(q));
}

function downloadCsv(filename: string, headers: string[], rows: Array<Array<string | number | null | undefined>>): void {
  const escapeCell = (val: string | number | null | undefined) => {
    const s = val === null || val === undefined ? '' : String(val);
    if (/[",\n\r]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
    return s;
  };
  const csv = [headers.map(escapeCell).join(','), ...rows.map((r) => r.map(escapeCell).join(','))].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export const SuperAdminMcqCastPanel: React.FC = () => {
  const [data, setData] = useState<McqCastOpsOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [subTab, setSubTab] = useState<SubTabId>('teachers');
  const [searchQuery, setSearchQuery] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [teacherNotes, setTeacherNotes] = useState<Record<string, string>>({});
  const [qrPayoutId, setQrPayoutId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/admin/mcq-studio/overview', { credentials: 'include' });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json?.error || json?.message || `Failed to load MCQCast Ops (HTTP ${res.status})`);
      setData(json);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load MCQCast Ops');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const decideTeacher = async (id: string, decision: 'approved' | 'rejected') => {
    setBusyId(id);
    setError(null);
    setNotice(null);
    try {
      const adminNote = (teacherNotes[id] ?? '').trim();
      const res = await fetch(`/api/admin/mcq-studio/teachers/${id}/decision`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ decision, adminNote }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json?.error || json?.message || `Action failed (HTTP ${res.status})`);
      setNotice(
        decision === 'approved'
          ? 'Teacher approved! Channel published and approval email sent to teacher.'
          : 'Teacher request rejected and notification email sent to teacher.',
      );
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Action failed');
    } finally {
      setBusyId(null);
    }
  };

  const decideRecharge = async (id: string, decision: 'approved' | 'rejected') => {
    setBusyId(id);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch(`/api/admin/mcq-studio/recharges/${id}/decision`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ decision }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json?.error || json?.message || `Action failed (HTTP ${res.status})`);
      setNotice(decision === 'approved' ? 'Recharge approved and seconds credited to teacher wallet.' : 'Recharge rejected.');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Action failed');
    } finally {
      setBusyId(null);
    }
  };

  const decideStorage = async (id: string, decision: 'approved' | 'rejected') => {
    setBusyId(id);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch(`/api/admin/mcq-studio/storage-orders/${id}/decision`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ decision }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json?.error || json?.message || `Action failed (HTTP ${res.status})`);
      setNotice(decision === 'approved' ? 'Cloud Storage pack approved and quota unlocked.' : 'Storage order rejected.');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Action failed');
    } finally {
      setBusyId(null);
    }
  };

  const decidePayout = async (id: string, decision: 'approved' | 'paid' | 'rejected') => {
    setBusyId(id);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch(`/api/admin/mcq-studio/payouts/${id}/decision`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ decision, adminNote: decision === 'paid' ? 'Paid by ELTNOY Super Admin' : '' }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json?.error || json?.message || `Action failed (HTTP ${res.status})`);
      setNotice(`Payout marked as ${decision}.`);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Action failed');
    } finally {
      setBusyId(null);
    }
  };

  const decideStudentPass = async (id: string, decision: 'approved' | 'rejected') => {
    setBusyId(id);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch(`/api/admin/mcq-studio/student-pass-orders/${id}/decision`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ decision }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json?.error || json?.message || `Action failed (HTTP ${res.status})`);
      setNotice(
        decision === 'approved'
          ? 'Student ₹200/mo Pass approved and activated for 30 days!'
          : 'Student pass order rejected.',
      );
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Action failed');
    } finally {
      setBusyId(null);
    }
  };

  const pendingTeachers = (data?.teachers ?? []).filter((t) => t.status === 'pending_approval').length;
  const pendingRecharges = (data?.recharges ?? []).filter((r) => r.status === 'pending_verification').length;
  const pendingStorage = (data?.storageOrders ?? []).filter((r) => r.status === 'pending_verification').length;
  const pendingPayouts = (data?.payouts ?? []).filter((p) => p.status === 'pending' || p.status === 'approved').length;
  const pendingStudentPasses =
    data?.stats.pendingStudentPassesCount ??
    (data?.studentPassOrders ?? []).filter((o) => o.status === 'pending_verification').length;

  const totalCollectionsPaise =
    (data?.stats.approvedRechargePaise ?? 0) +
    (data?.stats.approvedStoragePaise ?? 0) +
    (data?.stats.approvedPassPaise ?? 0) +
    (data?.stats.pdfRevenuePaise ?? 0);

  // Filtered datasets
  const filteredTeachers = useMemo(
    () => (data?.teachers ?? []).filter((t) => matchesSearch(searchQuery, t.fullName, t.channelName, t.email, t.phone, t.subject, t.status)),
    [data?.teachers, searchQuery],
  );
  const filteredRecharges = useMemo(
    () => (data?.recharges ?? []).filter((r) => matchesSearch(searchQuery, r.teacherName, r.teacherEmail, r.packCode, r.utrNumber, r.status)),
    [data?.recharges, searchQuery],
  );
  const filteredStorage = useMemo(
    () => (data?.storageOrders ?? []).filter((s) => matchesSearch(searchQuery, s.teacherName, s.teacherEmail, s.packCode, s.utrNumber, s.status)),
    [data?.storageOrders, searchQuery],
  );
  const filteredPayouts = useMemo(
    () => (data?.payouts ?? []).filter((p) => matchesSearch(searchQuery, p.teacherName, p.teacherEmail, p.upiId, p.bankAccountNumber, p.status)),
    [data?.payouts, searchQuery],
  );
  const filteredStudentPasses = useMemo(
    () => (data?.studentPassOrders ?? []).filter((o) => matchesSearch(searchQuery, o.studentName, o.studentEmail, o.utrNumber, o.status)),
    [data?.studentPassOrders, searchQuery],
  );
  const filteredChannels = useMemo(
    () => (data?.channels ?? []).filter((c) => matchesSearch(searchQuery, c.channelName, c.handle, c.teacherName, c.teacherEmail, c.tagline)),
    [data?.channels, searchQuery],
  );
  const filteredSessions = useMemo(
    () => (data?.sessions ?? []).filter((s) => matchesSearch(searchQuery, s.title, s.subject, s.teacherName, s.status)),
    [data?.sessions, searchQuery],
  );
  const filteredTestSeries = useMemo(
    () => (data?.testSeries ?? []).filter((ts) => matchesSearch(searchQuery, ts.title, ts.subject, ts.teacherName)),
    [data?.testSeries, searchQuery],
  );
  const filteredFolders = useMemo(
    () => (data?.questionFolders ?? []).filter((f) => matchesSearch(searchQuery, f.name, f.subject, f.teacherName)),
    [data?.questionFolders, searchQuery],
  );
  const filteredRecordings = useMemo(
    () => (data?.recordings ?? []).filter((r) => matchesSearch(searchQuery, r.title, r.subject, r.teacherName, r.status)),
    [data?.recordings, searchQuery],
  );
  const filteredPdfs = useMemo(
    () => (data?.pdfMart ?? []).filter((p) => matchesSearch(searchQuery, p.title, p.subject, p.teacherName)),
    [data?.pdfMart, searchQuery],
  );
  const filteredPdfPurchases = useMemo(
    () => (data?.pdfPurchases ?? []).filter((p) => matchesSearch(searchQuery, p.pdfTitle, p.teacherName, p.studentName, p.studentEmail, p.utrNumber, p.status)),
    [data?.pdfPurchases, searchQuery],
  );
  const filteredLmsBatches = useMemo(
    () => (data?.lmsBatches ?? []).filter((b) => matchesSearch(searchQuery, b.title, b.subject, b.examCategory, b.teacherName, b.status)),
    [data?.lmsBatches, searchQuery],
  );
  const filteredStudents = useMemo(
    () => (data?.students ?? []).filter((st) => matchesSearch(searchQuery, st.fullName, st.email)),
    [data?.students, searchQuery],
  );
  const filteredAttempts = useMemo(
    () => (data?.recentAttempts ?? []).filter((a) => matchesSearch(searchQuery, a.studentName, a.studentEmail, a.testTitle, a.teacherName)),
    [data?.recentAttempts, searchQuery],
  );
  const filteredReports = useMemo(
    () => (data?.questionReports ?? []).filter((r) => matchesSearch(searchQuery, r.testTitle, r.teacherName, r.reason, r.details, r.reporterName, r.status)),
    [data?.questionReports, searchQuery],
  );

  const handleExportCurrentTab = () => {
    const stamp = new Date().toISOString().slice(0, 10);
    switch (subTab) {
      case 'teachers':
        downloadCsv(
          `mcqcast-teachers-${stamp}.csv`,
          ['Name', 'Channel', 'Email', 'Phone', 'Subject', 'Status', 'Created'],
          filteredTeachers.map((t) => [t.fullName, t.channelName, t.email, t.phone ?? '', t.subject ?? '', t.status, t.createdAt]),
        );
        break;
      case 'recharges':
        downloadCsv(
          `mcqcast-recharges-${stamp}.csv`,
          ['Teacher', 'Email', 'Pack', 'Hours', 'Amount INR', 'UTR', 'Status', 'Created'],
          filteredRecharges.map((r) => [r.teacherName, r.teacherEmail ?? '', r.packCode, r.hours, r.amountPaise / 100, r.utrNumber ?? '', r.status, r.createdAt]),
        );
        break;
      case 'storage':
        downloadCsv(
          `mcqcast-storage-orders-${stamp}.csv`,
          ['Teacher', 'Email', 'Pack', 'GB', 'Amount INR', 'UTR', 'Status', 'Created'],
          filteredStorage.map((s) => [s.teacherName, s.teacherEmail ?? '', s.packCode, s.gb, s.amountPaise / 100, s.utrNumber ?? '', s.status, s.createdAt]),
        );
        break;
      case 'payouts':
        downloadCsv(
          `mcqcast-payouts-${stamp}.csv`,
          ['Teacher', 'Email', 'Amount INR', 'Method', 'Destination', 'Status', 'Created'],
          filteredPayouts.map((p) => [
            p.teacherName,
            p.teacherEmail ?? '',
            p.amountPaise / 100,
            p.payoutMethod,
            p.payoutMethod === 'upi' ? p.upiId ?? '' : `${p.bankAccountHolder ?? ''} ${p.bankAccountNumber ?? ''} ${p.bankIfsc ?? ''}`,
            p.status,
            p.createdAt,
          ]),
        );
        break;
      case 'student-passes':
        downloadCsv(
          `mcqcast-student-passes-${stamp}.csv`,
          ['Student', 'Email', 'Days', 'Amount INR', 'UTR', 'Status', 'Created'],
          filteredStudentPasses.map((o) => [o.studentName, o.studentEmail ?? '', o.days, o.amountPaise / 100, o.utrNumber ?? '', o.status, o.createdAt]),
        );
        break;
      case 'channels':
        downloadCsv(
          `mcqcast-channels-${stamp}.csv`,
          ['Channel', 'Handle', 'Teacher', 'Email', 'Public', 'Followers', 'Sessions', 'Recordings', 'Credits Sec', 'Earnings INR', 'Paid Out INR'],
          filteredChannels.map((c) => [c.channelName, c.handle, c.teacherName, c.teacherEmail ?? '', c.isPublic ? 'Yes' : 'No', c.followersCount, c.sessionsCount, c.recordingsCount, c.creditsSeconds, c.earningsPaise / 100, c.paidOutPaise / 100]),
        );
        break;
      case 'sessions':
        downloadCsv(
          `mcqcast-sessions-${stamp}.csv`,
          ['Title', 'Subject', 'Teacher', 'Status', 'Free Trial', 'Questions', 'Notes', 'Created'],
          filteredSessions.map((s) => [s.title, s.subject, s.teacherName, s.status, s.isFreeTrial ? 'Yes' : 'No', s.questionsCount, s.notesCount, s.createdAt]),
        );
        break;
      case 'tests':
        downloadCsv(
          `mcqcast-test-series-${stamp}.csv`,
          ['Title', 'Subject', 'Teacher', 'Questions', 'Price INR', 'Published', 'Attempts', 'Created'],
          filteredTestSeries.map((ts) => [ts.title, ts.subject, ts.teacherName, ts.questionCount, ts.pricePaise / 100, ts.isPublished ? 'Yes' : 'No', ts.attemptsCount, ts.createdAt]),
        );
        break;
      case 'recordings':
        downloadCsv(
          `mcqcast-recordings-${stamp}.csv`,
          ['Title', 'Subject', 'Teacher', 'Duration Sec', 'Size Bytes', 'Public', 'Status', 'Created'],
          filteredRecordings.map((r) => [r.title, r.subject, r.teacherName, r.durationSeconds, r.sizeBytes, r.isPublic ? 'Yes' : 'No', r.status, r.createdAt]),
        );
        break;
      case 'pdfs':
        downloadCsv(
          `mcqcast-pdf-mart-${stamp}.csv`,
          ['Title', 'Subject', 'Teacher', 'Price INR', 'Sales Count', 'Revenue INR', 'Active', 'Created'],
          filteredPdfs.map((p) => [p.title, p.subject, p.teacherName, p.defaultPricePaise / 100, p.salesCount, p.salesPaise / 100, p.isActive ? 'Yes' : 'No', p.createdAt]),
        );
        break;
      case 'lms':
        downloadCsv(
          `mcqcast-lms-batches-${stamp}.csv`,
          ['Batch', 'Subject', 'Exam Category', 'Teacher', 'Price INR', 'Enrolled', 'Pending', 'Status', 'Created'],
          filteredLmsBatches.map((b) => [b.title, b.subject, b.examCategory, b.teacherName, b.pricePaise / 100, b.enrolledCount, b.pendingEnrollmentsCount, b.status, b.createdAt]),
        );
        break;
      case 'students':
        downloadCsv(
          `mcqcast-students-${stamp}.csv`,
          ['Name', 'Email', 'Free Tests Left', 'Pass Expires', 'Attempts', 'PDF Purchases', 'Joined'],
          filteredStudents.map((st) => [st.fullName, st.email, st.freeTestsRemaining, st.passExpiresAt ?? '', st.attemptsCount, st.pdfPurchasesCount, st.createdAt]),
        );
        break;
      case 'reports':
        downloadCsv(
          `mcqcast-question-reports-${stamp}.csv`,
          ['Test', 'Teacher', 'Q#', 'Reason', 'Reporter', 'Status', 'Created'],
          filteredReports.map((r) => [r.testTitle, r.teacherName, r.questionNumber, r.reason, r.reporterName, r.status, r.createdAt]),
        );
        break;
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-gradient-to-br from-[#0B1736] to-[#0D9488] text-white">
            <Video className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-lg font-extrabold text-slate-900">MCQCast Control &amp; Data Center</h2>
            <p className="text-xs text-slate-500">
              Complete live MCQCast database &amp; operations — teachers, channels, wallets, classes, tests, question banks, recordings, PDF Mart, LMS batches, students, approvals &amp; payouts.
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleExportCurrentTab}
            disabled={loading || !data}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
          >
            <Download className="h-3.5 w-3.5" />
            Export CSV
          </button>
          <button
            type="button"
            onClick={() => void load()}
            disabled={loading}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs font-bold text-slate-700 hover:bg-slate-100 disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700">
          {error}
        </div>
      )}
      {notice && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-700">
          {notice}
        </div>
      )}

      {/* Complete KPI Strip (8 Cards) */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="rounded-2xl border border-purple-200 bg-purple-50/60 p-4 shadow-sm">
          <div className="flex items-center justify-between text-xs font-semibold text-purple-900">
            <span>Teachers</span>
            <UserCheck className="h-4 w-4 text-purple-600" />
          </div>
          <p className="mt-1 text-2xl font-extrabold text-purple-950">{data?.stats.approvedTeachersCount ?? 0}</p>
          <p className="text-[11px] text-purple-700">{pendingTeachers} pending approval</p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>Channels &amp; Classes</span>
            <Radio className="h-4 w-4 text-emerald-600" />
          </div>
          <p className="mt-1 text-2xl font-extrabold text-slate-900">{data?.stats.totalChannelsCount ?? data?.stats.channelsCount ?? 0}</p>
          <p className="text-[11px] text-slate-500">
            {data?.stats.sessionsCount ?? 0} classes · {data?.stats.liveSessionsCount ?? 0} live now
          </p>
        </div>

        <div className="rounded-2xl border border-teal-200 bg-teal-50/50 p-4 shadow-sm">
          <div className="flex items-center justify-between text-xs font-semibold text-teal-900">
            <span>Students &amp; Passes</span>
            <Users className="h-4 w-4 text-teal-600" />
          </div>
          <p className="mt-1 text-2xl font-extrabold text-teal-950">{data?.stats.studentsCount ?? 0}</p>
          <p className="text-[11px] text-teal-700">
            {data?.stats.activePassStudentsCount ?? 0} active pass · {pendingStudentPasses} pending
          </p>
        </div>

        <div className="rounded-2xl border border-sky-200 bg-sky-50/50 p-4 shadow-sm">
          <div className="flex items-center justify-between text-xs font-semibold text-sky-900">
            <span>Tests &amp; Question Bank</span>
            <BookOpen className="h-4 w-4 text-sky-600" />
          </div>
          <p className="mt-1 text-2xl font-extrabold text-sky-950">{data?.stats.testSeriesCount ?? 0}</p>
          <p className="text-[11px] text-sky-700">
            {data?.stats.bankQuestionsCount ?? 0} bank Qs · {data?.stats.totalAttemptsCount ?? 0} attempts
          </p>
        </div>

        <div className="rounded-2xl border border-indigo-200 bg-indigo-50/50 p-4 shadow-sm">
          <div className="flex items-center justify-between text-xs font-semibold text-indigo-800">
            <span>Recordings &amp; Storage</span>
            <HardDrive className="h-4 w-4 text-indigo-600" />
          </div>
          <p className="mt-1 text-2xl font-extrabold text-indigo-900">{data?.stats.recordingsCount ?? 0}</p>
          <p className="text-[11px] text-indigo-700">
            {formatBytes(data?.stats.totalStorageBytes ?? 0)} · {pendingStorage} pending orders
          </p>
        </div>

        <div className="rounded-2xl border border-orange-200 bg-orange-50/50 p-4 shadow-sm">
          <div className="flex items-center justify-between text-xs font-semibold text-orange-900">
            <span>PDF Mart &amp; LMS</span>
            <GraduationCap className="h-4 w-4 text-orange-600" />
          </div>
          <p className="mt-1 text-2xl font-extrabold text-orange-950">{data?.stats.pdfMartCount ?? 0} PDFs</p>
          <p className="text-[11px] text-orange-700">
            {data?.stats.lmsBatchesCount ?? 0} LMS batches · {data?.stats.lmsEnrollmentsCount ?? 0} enrolled
          </p>
        </div>

        <div className="rounded-2xl border border-emerald-200 bg-emerald-50/50 p-4 shadow-sm">
          <div className="flex items-center justify-between text-xs font-semibold text-emerald-800">
            <span>Approved Revenue</span>
            <IndianRupee className="h-4 w-4 text-emerald-600" />
          </div>
          <p className="mt-1 text-2xl font-extrabold text-emerald-950">{formatInr(totalCollectionsPaise)}</p>
          <p className="text-[11px] text-emerald-700">
            {pendingRecharges} pending recharges · {data?.stats.pdfPurchasesCount ?? 0} PDF sales
          </p>
        </div>

        <div className="rounded-2xl border border-amber-200 bg-amber-50/50 p-4 shadow-sm">
          <div className="flex items-center justify-between text-xs font-semibold text-amber-900">
            <span>Payouts &amp; Reports</span>
            <Wallet className="h-4 w-4 text-amber-600" />
          </div>
          <p className="mt-1 text-2xl font-extrabold text-amber-950">{pendingPayouts} open</p>
          <p className="text-[11px] text-amber-700">
            {formatInr(data?.stats.totalPaidOutPaise ?? 0)} paid · {data?.stats.openQuestionReportsCount ?? 0} Q reports
          </p>
        </div>
      </div>

      {/* Grouped Navigation + Search */}
      <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-1">
            <p className="text-[10px] font-black uppercase tracking-wider text-slate-400">Approvals &amp; Operations</p>
            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  { id: 'teachers', label: `Teacher Requests (${pendingTeachers} pending)` },
                  { id: 'recharges', label: `Live Recharges (${pendingRecharges} pending)` },
                  { id: 'storage', label: `Cloud Storage (${pendingStorage} pending)` },
                  { id: 'payouts', label: `Teacher Payouts (${pendingPayouts} open)` },
                  { id: 'student-passes', label: `Student ₹200 Passes (${pendingStudentPasses} pending)` },
                ] as const
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setSubTab(item.id)}
                  className={`rounded-xl px-3 py-1.5 text-xs font-bold transition ${
                    subTab === item.id
                      ? 'bg-slate-900 text-white'
                      : 'border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>

          <div className="relative min-w-[220px] flex-1 sm:max-w-xs">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search name, email, UTR, title..."
              className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pl-8 pr-3 text-xs text-slate-800 focus:border-slate-400 focus:bg-white focus:outline-none"
            />
          </div>
        </div>

        <div className="space-y-1 border-t border-slate-100 pt-3">
          <p className="text-[10px] font-black uppercase tracking-wider text-slate-400">Complete Platform Data</p>
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                { id: 'channels', label: `Channels & Wallets (${(data?.channels ?? []).length})` },
                { id: 'sessions', label: `Classes & Sessions (${(data?.sessions ?? []).length})` },
                { id: 'tests', label: `Tests & Question Bank (${(data?.testSeries ?? []).length} / ${(data?.questionFolders ?? []).length})` },
                { id: 'recordings', label: `Recordings (${(data?.recordings ?? []).length})` },
                { id: 'pdfs', label: `PDF Mart & Sales (${(data?.pdfMart ?? []).length} / ${(data?.pdfPurchases ?? []).length})` },
                { id: 'lms', label: `LMS Batches (${(data?.lmsBatches ?? []).length})` },
                { id: 'students', label: `Students & Attempts (${(data?.students ?? []).length})` },
                { id: 'reports', label: `Question Reports (${(data?.questionReports ?? []).length})` },
              ] as const
            ).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setSubTab(item.id)}
                className={`rounded-xl px-3 py-1.5 text-xs font-bold transition ${
                  subTab === item.id
                    ? 'bg-teal-700 text-white'
                    : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Table Area */}
      <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm">
        {/* 1. TEACHER REQUESTS */}
        {subTab === 'teachers' && (
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 text-[11px] uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">Teacher &amp; Channel</th>
                <th className="px-4 py-3">Email &amp; Phone</th>
                <th className="px-4 py-3">Subject &amp; Bio</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Admin Note</th>
                <th className="px-4 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredTeachers.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-slate-400">
                    No matching MCQCast teacher registrations.
                  </td>
                </tr>
              ) : (
                filteredTeachers.map((t) => (
                  <tr key={t.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3">
                      <p className="font-bold text-slate-900">{t.fullName}</p>
                      <p className="text-[11px] font-semibold text-purple-700">{t.channelName}</p>
                    </td>
                    <td className="px-4 py-3">
                      <p className="inline-flex items-center gap-1 font-medium text-slate-800">
                        <Mail className="h-3 w-3 text-slate-400" /> {t.email}
                      </p>
                      <div className="mt-1 flex flex-wrap items-center gap-1.5">
                        {t.emailVerified && (
                          <span className="inline-flex items-center gap-0.5 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
                            <CheckCircle2 className="h-2.5 w-2.5" /> Email OTP Verified
                          </span>
                        )}
                        {t.phone && <span className="text-[11px] text-slate-500">{t.phone}</span>}
                      </div>
                      {t.aadhaarLast4 && (
                        <p className="mt-1 font-mono text-[10.5px] font-semibold text-indigo-800">
                          Aadhaar KYC: XXXX XXXX {t.aadhaarLast4}
                          {t.aadhaarName ? ` · ${t.aadhaarName}` : ''}
                        </p>
                      )}
                    </td>
                    <td className="max-w-[240px] px-4 py-3">
                      <p className="font-semibold text-slate-800">{t.subject || 'General'}</p>
                      {t.bio && <p className="line-clamp-2 text-[11px] text-slate-500">{t.bio}</p>}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                          t.status === 'approved'
                            ? 'bg-emerald-100 text-emerald-800'
                            : t.status === 'rejected'
                            ? 'bg-rose-100 text-rose-700'
                            : 'bg-amber-100 text-amber-800'
                        }`}
                      >
                        {t.status}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      {t.status === 'pending_approval' ? (
                        <input
                          value={teacherNotes[t.id] ?? t.adminNote ?? ''}
                          onChange={(e) => setTeacherNotes((prev) => ({ ...prev, [t.id]: e.target.value }))}
                          placeholder="Optional note emailed to teacher"
                          className="w-44 rounded-lg border border-slate-200 px-2.5 py-1.5 text-[11px]"
                        />
                      ) : (
                        <span className="text-[11px] text-slate-500">{t.adminNote || '—'}</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex gap-1.5">
                        {t.status !== 'approved' && (
                          <button
                            type="button"
                            disabled={busyId === t.id}
                            onClick={() => void decideTeacher(t.id, 'approved')}
                            className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1.5 font-bold text-white hover:bg-emerald-700 disabled:opacity-50"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" /> Approve
                          </button>
                        )}
                        {t.status !== 'rejected' && (
                          <button
                            type="button"
                            disabled={busyId === t.id}
                            onClick={() => void decideTeacher(t.id, 'rejected')}
                            className="inline-flex items-center gap-1 rounded-lg bg-rose-600 px-2.5 py-1.5 font-bold text-white hover:bg-rose-700 disabled:opacity-50"
                          >
                            <XCircle className="h-3.5 w-3.5" /> Reject
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        )}

        {/* 2. RECHARGES */}
        {subTab === 'recharges' && (
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 text-[11px] uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">Teacher</th>
                <th className="px-4 py-3">Pack</th>
                <th className="px-4 py-3">Amount</th>
                <th className="px-4 py-3">UTR</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredRecharges.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-slate-400">
                    No matching MCQCast recharge orders.
                  </td>
                </tr>
              ) : (
                filteredRecharges.map((order) => (
                  <tr key={order.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3">
                      <p className="font-bold text-slate-900">{order.teacherName}</p>
                      <p className="text-[11px] text-slate-500">{order.teacherEmail || order.teacherId}</p>
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-semibold text-slate-800">{order.hours} hrs</p>
                      <p className="text-[11px] text-slate-500">{order.seconds.toLocaleString('en-IN')} sec</p>
                    </td>
                    <td className="px-4 py-3 font-bold text-slate-900">{formatInr(order.amountPaise)}</td>
                    <td className="px-4 py-3 font-mono text-[11px] text-slate-700">{order.utrNumber || '—'}</td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                          order.status === 'approved'
                            ? 'bg-emerald-100 text-emerald-800'
                            : order.status === 'rejected'
                            ? 'bg-rose-100 text-rose-700'
                            : 'bg-amber-100 text-amber-800'
                        }`}
                      >
                        {order.status}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right">
                      {order.status === 'pending_verification' ? (
                        <div className="inline-flex gap-1.5">
                          <button
                            type="button"
                            disabled={busyId === order.id}
                            onClick={() => void decideRecharge(order.id, 'approved')}
                            className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1.5 font-bold text-white hover:bg-emerald-700 disabled:opacity-50"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" /> Approve
                          </button>
                          <button
                            type="button"
                            disabled={busyId === order.id}
                            onClick={() => void decideRecharge(order.id, 'rejected')}
                            className="inline-flex items-center gap-1 rounded-lg bg-rose-600 px-2.5 py-1.5 font-bold text-white hover:bg-rose-700 disabled:opacity-50"
                          >
                            <XCircle className="h-3.5 w-3.5" /> Reject
                          </button>
                        </div>
                      ) : (
                        <span className="text-[11px] text-slate-400">Finalized</span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        )}

        {/* 3. STORAGE ORDERS */}
        {subTab === 'storage' && (
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 text-[11px] uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">Teacher</th>
                <th className="px-4 py-3">Storage Pack</th>
                <th className="px-4 py-3">Amount</th>
                <th className="px-4 py-3">UTR</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredStorage.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-slate-400">
                    No matching Cloud Video Storage orders.
                  </td>
                </tr>
              ) : (
                filteredStorage.map((order) => (
                  <tr key={order.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3">
                      <p className="font-bold text-slate-900">{order.teacherName}</p>
                      <p className="text-[11px] text-slate-500">{order.teacherEmail || order.teacherId}</p>
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-semibold text-indigo-700">{order.gb} GB Cloud</p>
                      <p className="text-[11px] text-slate-500">{order.packCode}</p>
                    </td>
                    <td className="px-4 py-3 font-bold text-slate-900">{formatInr(order.amountPaise)}</td>
                    <td className="px-4 py-3 font-mono text-[11px] text-slate-700">{order.utrNumber || '—'}</td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                          order.status === 'approved'
                            ? 'bg-emerald-100 text-emerald-800'
                            : order.status === 'rejected'
                            ? 'bg-rose-100 text-rose-700'
                            : 'bg-amber-100 text-amber-800'
                        }`}
                      >
                        {order.status}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right">
                      {order.status === 'pending_verification' ? (
                        <div className="inline-flex gap-1.5">
                          <button
                            type="button"
                            disabled={busyId === order.id}
                            onClick={() => void decideStorage(order.id, 'approved')}
                            className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1.5 font-bold text-white hover:bg-emerald-700 disabled:opacity-50"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" /> Approve &amp; Unlock
                          </button>
                          <button
                            type="button"
                            disabled={busyId === order.id}
                            onClick={() => void decideStorage(order.id, 'rejected')}
                            className="inline-flex items-center gap-1 rounded-lg bg-rose-600 px-2.5 py-1.5 font-bold text-white hover:bg-rose-700 disabled:opacity-50"
                          >
                            <XCircle className="h-3.5 w-3.5" /> Reject
                          </button>
                        </div>
                      ) : (
                        <span className="text-[11px] text-slate-400">Finalized</span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        )}

        {/* 4. PAYOUTS */}
        {subTab === 'payouts' && (
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 text-[11px] uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">Teacher</th>
                <th className="px-4 py-3">Amount</th>
                <th className="px-4 py-3">Destination</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredPayouts.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-slate-400">
                    No matching teacher payout requests.
                  </td>
                </tr>
              ) : (
                filteredPayouts.map((p) => (
                  <tr key={p.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3">
                      <p className="font-bold text-slate-900">{p.teacherName}</p>
                      <p className="text-[11px] text-slate-500">{p.teacherEmail || p.teacherId}</p>
                    </td>
                    <td className="px-4 py-3 font-extrabold text-emerald-700">
                      <span className="inline-flex items-center gap-0.5">
                        <IndianRupee className="h-3 w-3" />
                        {(p.amountPaise / 100).toLocaleString('en-IN')}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-[11px] text-slate-700">
                      <div className="flex flex-wrap items-center gap-1.5">
                        {p.payoutMethod === 'upi' ? (
                          <span className="font-mono font-bold text-slate-900">UPI: {p.upiId}</span>
                        ) : (
                          <span>
                            {p.bankAccountHolder} · {p.bankAccountNumber} ({p.bankIfsc})
                          </span>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            const txt =
                              p.payoutMethod === 'upi'
                                ? p.upiId ?? ''
                                : `${p.bankAccountHolder} | ${p.bankAccountNumber} | ${p.bankIfsc}`;
                            void navigator.clipboard?.writeText(txt);
                            setNotice(`Copied payout details for ${p.teacherName}`);
                          }}
                          className="inline-flex cursor-pointer items-center gap-0.5 rounded border border-slate-200 bg-white px-1.5 py-0.5 text-[10px] font-bold text-slate-600 hover:bg-slate-100"
                        >
                          <Copy className="h-3 w-3" /> Copy
                        </button>
                        {p.payoutMethod === 'upi' && p.upiId && (p.status === 'pending' || p.status === 'approved') && (
                          <button
                            type="button"
                            onClick={() => setQrPayoutId((cur) => (cur === p.id ? null : p.id))}
                            className="inline-flex cursor-pointer items-center gap-1 rounded bg-purple-100 px-2 py-0.5 text-[10px] font-black text-purple-800 hover:bg-purple-200"
                          >
                            <QrCode className="h-3 w-3" /> {qrPayoutId === p.id ? 'Hide QR' : 'Scan & Pay QR'}
                          </button>
                        )}
                      </div>
                      {qrPayoutId === p.id && p.payoutMethod === 'upi' && p.upiId && (
                        <div className="mt-2.5 flex items-center gap-3 rounded-xl border border-purple-200 bg-purple-50/70 p-3">
                          <div
                            className="h-28 w-28 shrink-0 overflow-hidden rounded-lg border border-slate-200 bg-white p-1.5 [&_svg]:h-full [&_svg]:w-full"
                            dangerouslySetInnerHTML={{
                              __html: generateQrSvgMarkup(
                                buildUpiUri({
                                  upiId: p.upiId,
                                  payeeName: p.teacherName || 'MCQCast Teacher',
                                  amountPaise: p.amountPaise,
                                  note: `MCQCast Payout ${p.id.slice(0, 8)}`,
                                }),
                              ),
                            }}
                          />
                          <div className="space-y-1 text-[11px]">
                            <p className="font-black text-slate-900">
                              Pay ₹{(p.amountPaise / 100).toLocaleString('en-IN')} to {p.teacherName}
                            </p>
                            <p className="font-mono text-purple-800">{p.upiId}</p>
                            <p className="text-slate-600">
                              Scan from PhonePe / GPay / Paytm, then click <strong>Mark Paid</strong>.
                            </p>
                          </div>
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                          p.status === 'paid'
                            ? 'bg-emerald-100 text-emerald-800'
                            : p.status === 'approved'
                            ? 'bg-sky-100 text-sky-800'
                            : p.status === 'rejected'
                            ? 'bg-rose-100 text-rose-700'
                            : 'bg-amber-100 text-amber-800'
                        }`}
                      >
                        {p.status}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right">
                      {p.status === 'pending' || p.status === 'approved' ? (
                        <div className="inline-flex gap-1.5">
                          {p.status === 'pending' && (
                            <button
                              type="button"
                              disabled={busyId === p.id}
                              onClick={() => void decidePayout(p.id, 'approved')}
                              className="cursor-pointer rounded-lg bg-sky-600 px-2.5 py-1.5 font-bold text-white hover:bg-sky-700 disabled:opacity-50"
                            >
                              Approve
                            </button>
                          )}
                          <button
                            type="button"
                            disabled={busyId === p.id}
                            onClick={() => void decidePayout(p.id, 'paid')}
                            className="cursor-pointer rounded-lg bg-emerald-600 px-2.5 py-1.5 font-bold text-white hover:bg-emerald-700 disabled:opacity-50"
                          >
                            Mark Paid
                          </button>
                          <button
                            type="button"
                            disabled={busyId === p.id}
                            onClick={() => void decidePayout(p.id, 'rejected')}
                            className="cursor-pointer rounded-lg bg-rose-600 px-2.5 py-1.5 font-bold text-white hover:bg-rose-700 disabled:opacity-50"
                          >
                            Reject
                          </button>
                        </div>
                      ) : (
                        <span className="text-[11px] text-slate-400">Finalized</span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        )}

        {/* 5. STUDENT PASSES */}
        {subTab === 'student-passes' && (
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 text-[11px] uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">Student</th>
                <th className="px-4 py-3">Pass Plan</th>
                <th className="px-4 py-3">Amount</th>
                <th className="px-4 py-3">UTR</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredStudentPasses.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-slate-400">
                    No matching student ₹200/month pass orders.
                  </td>
                </tr>
              ) : (
                filteredStudentPasses.map((order) => (
                  <tr key={order.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3">
                      <p className="font-bold text-slate-900">{order.studentName}</p>
                      <p className="text-[11px] text-slate-500">{order.studentEmail || order.studentId}</p>
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-semibold text-teal-700">{order.days} days</p>
                      <p className="text-[11px] text-slate-500">Student Test Pass</p>
                    </td>
                    <td className="px-4 py-3 font-bold text-slate-900">{formatInr(order.amountPaise)}</td>
                    <td className="px-4 py-3 font-mono text-[11px] text-slate-700">{order.utrNumber || '—'}</td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                          order.status === 'approved'
                            ? 'bg-emerald-100 text-emerald-800'
                            : order.status === 'rejected'
                            ? 'bg-rose-100 text-rose-700'
                            : 'bg-amber-100 text-amber-800'
                        }`}
                      >
                        {order.status}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right">
                      {order.status === 'pending_verification' ? (
                        <div className="inline-flex gap-1.5">
                          <button
                            type="button"
                            disabled={busyId === order.id}
                            onClick={() => void decideStudentPass(order.id, 'approved')}
                            className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1.5 font-bold text-white hover:bg-emerald-700 disabled:opacity-50"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" /> Approve &amp; Activate
                          </button>
                          <button
                            type="button"
                            disabled={busyId === order.id}
                            onClick={() => void decideStudentPass(order.id, 'rejected')}
                            className="inline-flex items-center gap-1 rounded-lg bg-rose-600 px-2.5 py-1.5 font-bold text-white hover:bg-rose-700 disabled:opacity-50"
                          >
                            <XCircle className="h-3.5 w-3.5" /> Reject
                          </button>
                        </div>
                      ) : (
                        <span className="text-[11px] text-slate-400">Finalized</span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        )}

        {/* 6. CHANNELS & WALLETS */}
        {subTab === 'channels' && (
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 text-[11px] uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">Channel &amp; Handle</th>
                <th className="px-4 py-3">Teacher</th>
                <th className="px-4 py-3">Visibility</th>
                <th className="px-4 py-3">Followers / Content</th>
                <th className="px-4 py-3">Live Credits</th>
                <th className="px-4 py-3">Wallet Earnings</th>
                <th className="px-4 py-3">Created</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredChannels.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-slate-400">
                    No MCQCast channels found.
                  </td>
                </tr>
              ) : (
                filteredChannels.map((c) => (
                  <tr key={c.userId} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3">
                      <p className="font-bold text-slate-900">{c.channelName}</p>
                      <p className="font-mono text-[11px] text-teal-700">@{c.handle}</p>
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-semibold text-slate-800">{c.teacherName}</p>
                      <p className="text-[11px] text-slate-500">{c.teacherEmail || c.userId}</p>
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                          c.isPublic ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-200 text-slate-700'
                        }`}
                      >
                        {c.isPublic ? 'Public' : 'Hidden'}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-[11px] text-slate-700">
                      <p><strong>{c.followersCount}</strong> followers</p>
                      <p className="text-slate-500">{c.sessionsCount} classes · {c.recordingsCount} videos</p>
                    </td>
                    <td className="px-4 py-3 text-[11px]">
                      <p className="font-bold text-slate-900">{formatDuration(c.creditsSeconds)}</p>
                      <p className="text-slate-500">{c.freeTrialsRemaining} free trials left</p>
                    </td>
                    <td className="px-4 py-3 text-[11px]">
                      <p className="font-bold text-emerald-700">{formatInr(c.earningsPaise)}</p>
                      <p className="text-slate-500">Paid: {formatInr(c.paidOutPaise)}</p>
                    </td>
                    <td className="px-4 py-3 text-[11px] text-slate-500">{formatDate(c.createdAt)}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        )}

        {/* 7. CLASSES & SESSIONS */}
        {subTab === 'sessions' && (
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 text-[11px] uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">Class / Session</th>
                <th className="px-4 py-3">Teacher</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">MCQs &amp; Notes</th>
                <th className="px-4 py-3">Mode</th>
                <th className="px-4 py-3">Created</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredSessions.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-slate-400">
                    No MCQCast classes/sessions found.
                  </td>
                </tr>
              ) : (
                filteredSessions.map((s) => (
                  <tr key={s.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3">
                      <p className="font-bold text-slate-900">{s.title}</p>
                      <p className="text-[11px] text-slate-500">{s.subject || 'General'}</p>
                    </td>
                    <td className="px-4 py-3 font-medium text-slate-800">{s.teacherName}</td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-bold uppercase ${
                          s.status === 'live'
                            ? 'bg-rose-100 text-rose-700'
                            : s.status === 'ended'
                            ? 'bg-slate-200 text-slate-700'
                            : 'bg-amber-100 text-amber-800'
                        }`}
                      >
                        {s.status}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-[11px] text-slate-700">
                      <strong>{s.questionsCount}</strong> MCQs · {s.notesCount} notes
                    </td>
                    <td className="px-4 py-3 text-[11px] text-slate-600">
                      {s.isFreeTrial ? 'Free Trial' : 'Paid Credits'} ({s.maxDurationMinutes}m max)
                    </td>
                    <td className="px-4 py-3 text-[11px] text-slate-500">{formatDate(s.createdAt)}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        )}

        {/* 8. TESTS & QUESTION BANK */}
        {subTab === 'tests' && (
          <div className="divide-y divide-slate-200">
            <div>
              <div className="flex items-center gap-2 border-b border-slate-200 bg-slate-50/80 px-4 py-2.5 text-xs font-extrabold text-slate-800">
                <BookOpen className="h-4 w-4 text-sky-600" />
                Published &amp; Draft Test Series ({filteredTestSeries.length})
              </div>
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-200 bg-slate-50 text-[11px] uppercase text-slate-500">
                  <tr>
                    <th className="px-4 py-3">Test Title</th>
                    <th className="px-4 py-3">Teacher</th>
                    <th className="px-4 py-3">Questions</th>
                    <th className="px-4 py-3">Price</th>
                    <th className="px-4 py-3">Attempts</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3">Created</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredTestSeries.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="px-4 py-6 text-center text-slate-400">
                        No test series found.
                      </td>
                    </tr>
                  ) : (
                    filteredTestSeries.map((ts) => (
                      <tr key={ts.id} className="hover:bg-slate-50/70">
                        <td className="px-4 py-3">
                          <p className="font-bold text-slate-900">{ts.title}</p>
                          <p className="text-[11px] text-slate-500">{ts.subject || 'General'}</p>
                        </td>
                        <td className="px-4 py-3 text-slate-700">{ts.teacherName}</td>
                        <td className="px-4 py-3 font-semibold text-slate-800">{ts.questionCount}</td>
                        <td className="px-4 py-3 font-bold text-slate-900">
                          {ts.pricePaise > 0 ? formatInr(ts.pricePaise) : 'Pass / Free'}
                        </td>
                        <td className="px-4 py-3 font-bold text-sky-700">{ts.attemptsCount}</td>
                        <td className="px-4 py-3">
                          <span
                            className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                              ts.isPublished ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'
                            }`}
                          >
                            {ts.isPublished ? 'Published' : 'Draft'}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-[11px] text-slate-500">{formatDate(ts.createdAt)}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            <div>
              <div className="flex items-center gap-2 border-b border-slate-200 bg-slate-50/80 px-4 py-2.5 text-xs font-extrabold text-slate-800">
                <FolderOpen className="h-4 w-4 text-indigo-600" />
                Teacher Question Bank Folders ({filteredFolders.length})
              </div>
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-200 bg-slate-50 text-[11px] uppercase text-slate-500">
                  <tr>
                    <th className="px-4 py-3">Folder Name</th>
                    <th className="px-4 py-3">Subject</th>
                    <th className="px-4 py-3">Teacher</th>
                    <th className="px-4 py-3">Bank Questions</th>
                    <th className="px-4 py-3">Created</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredFolders.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="px-4 py-6 text-center text-slate-400">
                        No question bank folders found.
                      </td>
                    </tr>
                  ) : (
                    filteredFolders.map((f) => (
                      <tr key={f.id} className="hover:bg-slate-50/70">
                        <td className="px-4 py-3 font-bold text-slate-900">{f.name}</td>
                        <td className="px-4 py-3 text-slate-600">{f.subject || 'General'}</td>
                        <td className="px-4 py-3 text-slate-700">{f.teacherName}</td>
                        <td className="px-4 py-3 font-bold text-indigo-700">{f.questionsCount}</td>
                        <td className="px-4 py-3 text-[11px] text-slate-500">{formatDate(f.createdAt)}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* 9. RECORDINGS */}
        {subTab === 'recordings' && (
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 text-[11px] uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">Recording</th>
                <th className="px-4 py-3">Teacher</th>
                <th className="px-4 py-3">Duration</th>
                <th className="px-4 py-3">Size (Compressed / Orig)</th>
                <th className="px-4 py-3">Visibility</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Created</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredRecordings.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-slate-400">
                    No cloud recordings found.
                  </td>
                </tr>
              ) : (
                filteredRecordings.map((r) => (
                  <tr key={r.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3">
                      <p className="inline-flex items-center gap-1.5 font-bold text-slate-900">
                        <Film className="h-3.5 w-3.5 text-indigo-500" /> {r.title}
                      </p>
                      <p className="text-[11px] text-slate-500">{r.subject || 'General'}</p>
                    </td>
                    <td className="px-4 py-3 text-slate-700">{r.teacherName}</td>
                    <td className="px-4 py-3 font-medium text-slate-800">{formatDuration(r.durationSeconds)}</td>
                    <td className="px-4 py-3 text-[11px] text-slate-700">
                      <strong>{formatBytes(r.sizeBytes)}</strong>
                      {r.originalSizeBytes > 0 && (
                        <span className="text-slate-400"> / {formatBytes(r.originalSizeBytes)}</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-[11px]">{r.isPublic ? 'Public' : 'Private'}</td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                          r.status === 'active' ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-200 text-slate-700'
                        }`}
                      >
                        {r.status}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-[11px] text-slate-500">{formatDate(r.createdAt)}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        )}

        {/* 10. PDF MART & PURCHASES */}
        {subTab === 'pdfs' && (
          <div className="divide-y divide-slate-200">
            <div>
              <div className="flex items-center gap-2 border-b border-slate-200 bg-slate-50/80 px-4 py-2.5 text-xs font-extrabold text-slate-800">
                <FileText className="h-4 w-4 text-orange-600" />
                PDF Mart Catalog ({filteredPdfs.length})
              </div>
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-200 bg-slate-50 text-[11px] uppercase text-slate-500">
                  <tr>
                    <th className="px-4 py-3">PDF Title</th>
                    <th className="px-4 py-3">Teacher</th>
                    <th className="px-4 py-3">Price</th>
                    <th className="px-4 py-3">Verified Sales</th>
                    <th className="px-4 py-3">Revenue</th>
                    <th className="px-4 py-3">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredPdfs.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-4 py-6 text-center text-slate-400">
                        No PDF Mart listings yet.
                      </td>
                    </tr>
                  ) : (
                    filteredPdfs.map((p) => (
                      <tr key={p.id} className="hover:bg-slate-50/70">
                        <td className="px-4 py-3">
                          <p className="font-bold text-slate-900">{p.title}</p>
                          <p className="text-[11px] text-slate-500">{p.subject || 'General'}</p>
                        </td>
                        <td className="px-4 py-3 text-slate-700">{p.teacherName}</td>
                        <td className="px-4 py-3 font-bold text-slate-900">{formatInr(p.defaultPricePaise)}</td>
                        <td className="px-4 py-3 font-bold text-orange-700">{p.salesCount}</td>
                        <td className="px-4 py-3 font-bold text-emerald-700">{formatInr(p.salesPaise)}</td>
                        <td className="px-4 py-3">
                          <span
                            className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                              p.isActive ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-200 text-slate-600'
                            }`}
                          >
                            {p.isActive ? 'Active' : 'Inactive'}
                          </span>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            <div>
              <div className="flex items-center gap-2 border-b border-slate-200 bg-slate-50/80 px-4 py-2.5 text-xs font-extrabold text-slate-800">
                <IndianRupee className="h-4 w-4 text-emerald-600" />
                Recent PDF Purchases ({filteredPdfPurchases.length})
              </div>
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-200 bg-slate-50 text-[11px] uppercase text-slate-500">
                  <tr>
                    <th className="px-4 py-3">PDF</th>
                    <th className="px-4 py-3">Student</th>
                    <th className="px-4 py-3">Amount / Split</th>
                    <th className="px-4 py-3">Gateway / UTR</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3">Date</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredPdfPurchases.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-4 py-6 text-center text-slate-400">
                        No PDF purchases recorded yet.
                      </td>
                    </tr>
                  ) : (
                    filteredPdfPurchases.map((pur) => (
                      <tr key={pur.id} className="hover:bg-slate-50/70">
                        <td className="px-4 py-3">
                          <p className="font-bold text-slate-900">{pur.pdfTitle}</p>
                          <p className="text-[11px] text-slate-500">By {pur.teacherName}</p>
                        </td>
                        <td className="px-4 py-3">
                          <p className="font-semibold text-slate-800">{pur.studentName}</p>
                          <p className="text-[11px] text-slate-500">{pur.studentEmail}</p>
                        </td>
                        <td className="px-4 py-3 text-[11px]">
                          <p className="font-bold text-slate-900">{formatInr(pur.amountPaise)}</p>
                          <p className="text-slate-500">
                            Fee: {formatInr(pur.platformFeePaise)} · Teacher: {formatInr(pur.creatorSharePaise)}
                          </p>
                        </td>
                        <td className="px-4 py-3 font-mono text-[11px] text-slate-700">
                          {pur.gateway} {pur.utrNumber ? `· ${pur.utrNumber}` : ''}
                        </td>
                        <td className="px-4 py-3">
                          <span
                            className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                              pur.status === 'verified' ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'
                            }`}
                          >
                            {pur.status}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-[11px] text-slate-500">{formatDate(pur.createdAt)}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* 11. LMS BATCHES */}
        {subTab === 'lms' && (
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 text-[11px] uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">LMS Batch</th>
                <th className="px-4 py-3">Teacher</th>
                <th className="px-4 py-3">Exam / Subject</th>
                <th className="px-4 py-3">Price &amp; Validity</th>
                <th className="px-4 py-3">Enrollments</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Created</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredLmsBatches.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-slate-400">
                    No LMS batches created yet.
                  </td>
                </tr>
              ) : (
                filteredLmsBatches.map((b) => (
                  <tr key={b.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3 font-bold text-slate-900">{b.title}</td>
                    <td className="px-4 py-3 text-slate-700">{b.teacherName}</td>
                    <td className="px-4 py-3 text-[11px] text-slate-600">
                      {b.examCategory || 'General'} · {b.subject || 'All'}
                    </td>
                    <td className="px-4 py-3 text-[11px]">
                      <p className="font-bold text-slate-900">{b.pricePaise > 0 ? formatInr(b.pricePaise) : 'Free'}</p>
                      <p className="text-slate-500">{b.validityDays} days</p>
                    </td>
                    <td className="px-4 py-3 text-[11px]">
                      <strong className="text-emerald-700">{b.enrolledCount}</strong> approved
                      {b.pendingEnrollmentsCount > 0 && (
                        <span className="ml-1 text-amber-700">({b.pendingEnrollmentsCount} pending)</span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                          b.status === 'active' || b.status === 'published'
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-slate-200 text-slate-700'
                        }`}
                      >
                        {b.status}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-[11px] text-slate-500">{formatDate(b.createdAt)}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        )}

        {/* 12. STUDENTS & ATTEMPTS */}
        {subTab === 'students' && (
          <div className="divide-y divide-slate-200">
            <div>
              <div className="flex items-center gap-2 border-b border-slate-200 bg-slate-50/80 px-4 py-2.5 text-xs font-extrabold text-slate-800">
                <Users className="h-4 w-4 text-teal-600" />
                Registered MCQCast Students ({filteredStudents.length})
              </div>
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-200 bg-slate-50 text-[11px] uppercase text-slate-500">
                  <tr>
                    <th className="px-4 py-3">Student</th>
                    <th className="px-4 py-3">Free Tests Left</th>
                    <th className="px-4 py-3">₹200 Pass Status</th>
                    <th className="px-4 py-3">Tests Attempted</th>
                    <th className="px-4 py-3">PDFs Bought</th>
                    <th className="px-4 py-3">Joined</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredStudents.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-4 py-6 text-center text-slate-400">
                        No registered MCQCast students yet.
                      </td>
                    </tr>
                  ) : (
                    filteredStudents.map((st) => {
                      const passActive = Boolean(st.passExpiresAt && new Date(st.passExpiresAt).getTime() > Date.now());
                      return (
                        <tr key={st.id} className="hover:bg-slate-50/70">
                          <td className="px-4 py-3">
                            <p className="font-bold text-slate-900">{st.fullName}</p>
                            <p className="text-[11px] text-slate-500">{st.email}</p>
                          </td>
                          <td className="px-4 py-3 font-semibold text-slate-800">{st.freeTestsRemaining}</td>
                          <td className="px-4 py-3">
                            {passActive ? (
                              <span className="inline-flex rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-bold text-emerald-800">
                                Active till {formatDate(st.passExpiresAt)}
                              </span>
                            ) : (
                              <span className="text-[11px] text-slate-400">No active pass</span>
                            )}
                          </td>
                          <td className="px-4 py-3 font-bold text-sky-700">{st.attemptsCount}</td>
                          <td className="px-4 py-3 font-bold text-orange-700">{st.pdfPurchasesCount}</td>
                          <td className="px-4 py-3 text-[11px] text-slate-500">{formatDate(st.createdAt)}</td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            <div>
              <div className="flex items-center gap-2 border-b border-slate-200 bg-slate-50/80 px-4 py-2.5 text-xs font-extrabold text-slate-800">
                <Clock className="h-4 w-4 text-sky-600" />
                Recent Student Test Attempts Ledger ({filteredAttempts.length})
              </div>
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-200 bg-slate-50 text-[11px] uppercase text-slate-500">
                  <tr>
                    <th className="px-4 py-3">Student</th>
                    <th className="px-4 py-3">Test Series</th>
                    <th className="px-4 py-3">Teacher</th>
                    <th className="px-4 py-3">Type</th>
                    <th className="px-4 py-3">Academy Share</th>
                    <th className="px-4 py-3">Date</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredAttempts.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-4 py-6 text-center text-slate-400">
                        No test attempts logged yet.
                      </td>
                    </tr>
                  ) : (
                    filteredAttempts.map((a) => (
                      <tr key={a.id} className="hover:bg-slate-50/70">
                        <td className="px-4 py-3">
                          <p className="font-bold text-slate-900">{a.studentName}</p>
                          {a.studentEmail && <p className="text-[11px] text-slate-500">{a.studentEmail}</p>}
                        </td>
                        <td className="px-4 py-3">
                          <p className="font-semibold text-slate-800">{a.testTitle}</p>
                          {a.testSubject && <p className="text-[11px] text-slate-500">{a.testSubject}</p>}
                        </td>
                        <td className="px-4 py-3 text-slate-700">{a.teacherName}</td>
                        <td className="px-4 py-3 text-[11px]">{a.isFreeTrial ? 'Free Trial' : 'Pass / Paid'}</td>
                        <td className="px-4 py-3 font-bold text-emerald-700">{formatInr(a.academySharePaise)}</td>
                        <td className="px-4 py-3 text-[11px] text-slate-500">{formatDate(a.createdAt)}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* 13. QUESTION REPORTS */}
        {subTab === 'reports' && (
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 text-[11px] uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">Test &amp; Q#</th>
                <th className="px-4 py-3">Teacher</th>
                <th className="px-4 py-3">Reason &amp; Details</th>
                <th className="px-4 py-3">Reporter</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Date</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredReports.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-slate-400">
                    No student question reports yet.
                  </td>
                </tr>
              ) : (
                filteredReports.map((r) => (
                  <tr key={r.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3">
                      <p className="font-bold text-slate-900">{r.testTitle}</p>
                      <p className="text-[11px] font-semibold text-rose-700">Question #{r.questionNumber}</p>
                    </td>
                    <td className="px-4 py-3 text-slate-700">{r.teacherName}</td>
                    <td className="max-w-xs px-4 py-3">
                      <p className="inline-flex items-center gap-1 font-semibold text-slate-800">
                        <AlertTriangle className="h-3 w-3 text-amber-600" /> {r.reason}
                      </p>
                      {r.details && <p className="mt-0.5 text-[11px] text-slate-500">{r.details}</p>}
                    </td>
                    <td className="px-4 py-3 text-slate-700">{r.reporterName}</td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                          r.status === 'resolved' ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'
                        }`}
                      >
                        {r.status}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-[11px] text-slate-500">{formatDate(r.createdAt)}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
};
