import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Bell,
  BookOpen,
  Building2,
  Bus,
  Calendar,
  CalendarCheck,
  CheckCircle2,
  ClipboardCheck,
  Cloud,
  CloudOff,
  CreditCard,
  Download,
  FileText,
  GraduationCap,
  Layers,
  Loader2,
  NotebookPen,
  Pencil,
  PlayCircle,
  Plus,
  RefreshCw,
  Search,
  Sparkles,
  Trash2,
  Trophy,
  UserCheck,
  Users,
  Video,
} from 'lucide-react';
import { apiRequest } from '../../api';
import {
  LiveEClassEnrollment,
  LiveEClassSession,
  readEClassCatalog,
} from './LiveEClassDashboardSection';
import { InstituteLmsHubPanel } from './InstituteLmsHubPanel';

type SuiteMode = 'erp' | 'lms';

interface FieldDef {
  key: 'col1' | 'col2' | 'col3' | 'col4' | 'col5';
  label: string;
  placeholder: string;
}

interface ModuleTabDef {
  id: string;
  suite: SuiteMode;
  label: string;
  description: string;
  icon: React.ComponentType<{ className?: string }>;
  statuses: string[];
  fields: FieldDef[];
  seed: Array<{
    id: string;
    col1: string;
    col2: string;
    col3: string;
    col4: string;
    col5: string;
    status: string;
    createdAt: string;
  }>;
}

interface ModuleRecord {
  id: string;
  col1: string;
  col2: string;
  col3: string;
  col4: string;
  col5: string;
  status: string;
  createdAt: string;
}

interface ApiErpLmsRecord extends ModuleRecord {
  moduleId: string;
  suite: SuiteMode;
  orgTypeCode: 'ET-001' | 'ET-005';
}

type ModuleStore = Record<string, ModuleRecord[]>;

const SHARED_MODULES: ModuleTabDef[] = [
  // ===================== ERP SUITE =====================
  {
    id: 'erp-students',
    suite: 'erp',
    label: 'Students & Admissions',
    description: 'Manage student profiles, admissions, class/batch allocation, roll numbers, and guardian contacts.',
    icon: Users,
    statuses: ['Active', 'Pending Docs', 'Fee Due', 'Completed'],
    fields: [
      { key: 'col1', label: 'Student Name', placeholder: 'e.g. Aarav Sharma' },
      { key: 'col2', label: 'Class / Batch', placeholder: 'e.g. Class 10-A / Target Batch 2026' },
      { key: 'col3', label: 'Roll / OTR ID', placeholder: 'e.g. STU-2026-1042' },
      { key: 'col4', label: 'Parent / Mobile', placeholder: 'e.g. 98260-44551' },
      { key: 'col5', label: 'Fee Plan', placeholder: 'e.g. Monthly / Yearly' },
    ],
    seed: [
      { id: 'stu-1', col1: 'Aarav Sharma', col2: 'Class X / Foundation Batch', col3: 'STU-2026-1042', col4: '98260-44551', col5: 'Yearly Plan', status: 'Active', createdAt: '2026-12-01' },
      { id: 'stu-2', col1: 'Ananya Verma', col2: 'Class XII Science / Target', col3: 'STU-2026-1048', col4: '97540-88321', col5: 'Monthly Plan', status: 'Active', createdAt: '2026-12-04' },
    ],
  },
  {
    id: 'erp-batches',
    suite: 'erp',
    label: 'Classes & Batches',
    description: 'Organize classes, sections, coaching batches, lead teachers, timings, and seat strength.',
    icon: Layers,
    statuses: ['Running', 'Admissions Open', 'Exam Week', 'Completed'],
    fields: [
      { key: 'col1', label: 'Class / Batch Name', placeholder: 'e.g. Class 10-A / SSC Target Batch' },
      { key: 'col2', label: 'Stream / Course', placeholder: 'e.g. CBSE Science / Competitive' },
      { key: 'col3', label: 'Lead Faculty', placeholder: 'e.g. Prof. Arvind Mishra' },
      { key: 'col4', label: 'Schedule / Room', placeholder: 'e.g. Mon–Sat · 8:00 AM · Room 204' },
      { key: 'col5', label: 'Strength', placeholder: 'e.g. 42 / 50 Students' },
    ],
    seed: [
      { id: 'bat-1', col1: 'Class X — Section A', col2: 'Science & Maths Core', col3: 'Mrs. Shalini Tiwari', col4: 'Mon–Sat · 8:00 AM · Room 204', col5: '42 / 45 Students', status: 'Running', createdAt: '2026-12-01' },
      { id: 'bat-2', col1: 'Senior Target Batch 2026', col2: 'Board + Entrance Prep', col3: 'Prof. Arvind Mishra', col4: 'Mon–Sat · 4:30 PM · Hybrid', col5: '58 / 60 Students', status: 'Admissions Open', createdAt: '2026-12-03' },
    ],
  },
  {
    id: 'erp-attendance',
    suite: 'erp',
    label: 'Daily Attendance',
    description: 'Track daily class and batch attendance registers with present/absent counts.',
    icon: CalendarCheck,
    statuses: ['Marked', 'Pending', 'Holiday'],
    fields: [
      { key: 'col1', label: 'Date', placeholder: 'e.g. 11 Dec 2026' },
      { key: 'col2', label: 'Class / Batch', placeholder: 'e.g. Class X — Section A' },
      { key: 'col3', label: 'Present', placeholder: 'e.g. 39 Present' },
      { key: 'col4', label: 'Absent', placeholder: 'e.g. 3 Absent' },
      { key: 'col5', label: 'Marked By', placeholder: 'e.g. Mrs. Shalini Tiwari' },
    ],
    seed: [
      { id: 'att-1', col1: '11 Dec 2026', col2: 'Class X — Section A', col3: '39 Present', col4: '3 Absent', col5: 'Mrs. Shalini Tiwari', status: 'Marked', createdAt: '2026-12-11' },
    ],
  },
  {
    id: 'erp-fees',
    suite: 'erp',
    label: 'Fees & Receipts',
    description: 'Track monthly/yearly tuition fees, installments, receipts, and Live E-Class direct fee payments.',
    icon: CreditCard,
    statuses: ['Paid', 'Partial', 'Due', 'Waived'],
    fields: [
      { key: 'col1', label: 'Student Name', placeholder: 'e.g. Aarav Sharma' },
      { key: 'col2', label: 'Class / Batch', placeholder: 'e.g. Class X — Section A' },
      { key: 'col3', label: 'Fee Term / Plan', placeholder: 'e.g. Monthly / Yearly / Q3' },
      { key: 'col4', label: 'Amount (₹)', placeholder: 'e.g. ₹9,999' },
      { key: 'col5', label: 'Mode / Receipt', placeholder: 'e.g. UPI · RCPT-2026-881' },
    ],
    seed: [
      { id: 'fee-1', col1: 'Aarav Sharma', col2: 'Class X — Section A', col3: 'One-Time Yearly Fee', col4: '₹9,999', col5: 'UPI · RCPT-2026-881', status: 'Paid', createdAt: '2026-12-02' },
      { id: 'fee-2', col1: 'Ananya Verma', col2: 'Class XII Science', col3: 'Monthly Fee (Dec)', col4: '₹1,999', col5: 'UPI · RCPT-2026-904', status: 'Paid', createdAt: '2026-12-06' },
    ],
  },
  {
    id: 'erp-faculty',
    suite: 'erp',
    label: 'Faculty & Staff',
    description: 'Maintain teachers, subject mentors, qualifications, and assigned classes/batches.',
    icon: UserCheck,
    statuses: ['Active', 'Visiting', 'On Leave'],
    fields: [
      { key: 'col1', label: 'Faculty Name', placeholder: 'e.g. Prof. Arvind Mishra' },
      { key: 'col2', label: 'Subject / Dept', placeholder: 'e.g. Physics & Mathematics' },
      { key: 'col3', label: 'Qualification', placeholder: 'e.g. M.Sc., B.Ed. (9 Yrs)' },
      { key: 'col4', label: 'Assigned Batches', placeholder: 'e.g. Class X-A, Target Batch' },
      { key: 'col5', label: 'Contact', placeholder: 'e.g. faculty@institute.in' },
    ],
    seed: [
      { id: 'fac-1', col1: 'Mrs. Shalini Tiwari', col2: 'Science & Chemistry', col3: 'M.Sc., B.Ed. (8 Yrs)', col4: 'Class IX & X', col5: 'shalini@campus.in', status: 'Active', createdAt: '2026-11-20' },
      { id: 'fac-2', col1: 'Prof. Arvind Mishra', col2: 'Mathematics & Aptitude', col3: 'M.Tech (10 Yrs)', col4: 'Class XII & Target Batch', col5: 'arvind@campus.in', status: 'Active', createdAt: '2026-11-22' },
    ],
  },
  {
    id: 'erp-notices',
    suite: 'erp',
    label: 'Circulars & Notices',
    description: 'Publish official student & parent circulars, PTM dates, holiday alerts, and exam schedules.',
    icon: Bell,
    statuses: ['Published', 'Draft', 'Archived'],
    fields: [
      { key: 'col1', label: 'Circular Title', placeholder: 'e.g. Winter Exam & PTM Schedule' },
      { key: 'col2', label: 'Audience', placeholder: 'e.g. All Students & Parents' },
      { key: 'col3', label: 'Ref No.', placeholder: 'e.g. CIR/2026/104' },
      { key: 'col4', label: 'Issue Date', placeholder: 'e.g. 11 Dec 2026' },
      { key: 'col5', label: 'Priority', placeholder: 'e.g. Important' },
    ],
    seed: [
      { id: 'not-1', col1: 'Half-Yearly PTM & Live E-Class Orientation', col2: 'All Students & Parents', col3: 'CIR/2026/104', col4: '11 Dec 2026', col5: 'Important', status: 'Published', createdAt: '2026-12-11' },
    ],
  },
  {
    id: 'erp-timetable',
    suite: 'erp',
    label: 'Class Timetable',
    description: 'Manage daily period-wise class schedules, room assignments, and subject teacher slots.',
    icon: Calendar,
    statuses: ['Active', 'Revised', 'Exam Mode'],
    fields: [
      { key: 'col1', label: 'Class & Section', placeholder: 'e.g. Class X — Section A' },
      { key: 'col2', label: 'Day / Slot', placeholder: 'e.g. Mon–Sat · Period 1 (8:00 AM)' },
      { key: 'col3', label: 'Subject', placeholder: 'e.g. Mathematics' },
      { key: 'col4', label: 'Teacher', placeholder: 'e.g. Prof. Arvind Mishra' },
      { key: 'col5', label: 'Room / Lab', placeholder: 'e.g. Room 204' },
    ],
    seed: [
      { id: 'tt-1', col1: 'Class X — Section A', col2: 'Mon–Sat · Period 1 (8:00 AM)', col3: 'Mathematics', col4: 'Prof. Arvind Mishra', col5: 'Room 204', status: 'Active', createdAt: '2026-12-11' },
      { id: 'tt-2', col1: 'Class XII — Science', col2: 'Mon–Sat · Period 2 (8:50 AM)', col3: 'Physics', col4: 'Mrs. Shalini Tiwari', col5: 'Physics Lab 1', status: 'Active', createdAt: '2026-12-11' },
    ],
  },
  {
    id: 'erp-homework',
    suite: 'erp',
    label: 'Homework & Diary',
    description: 'Assign daily classwork, homework tasks, and parent diary notes with submission deadlines.',
    icon: NotebookPen,
    statuses: ['Assigned', 'Submitted', 'Checked', 'Overdue'],
    fields: [
      { key: 'col1', label: 'Homework Title', placeholder: 'e.g. Quadratic Equations Exercise 4.2' },
      { key: 'col2', label: 'Class & Subject', placeholder: 'e.g. Class X-A · Mathematics' },
      { key: 'col3', label: 'Assigned By', placeholder: 'e.g. Prof. Arvind Mishra' },
      { key: 'col4', label: 'Due Date', placeholder: 'e.g. 16 Dec 2026' },
      { key: 'col5', label: 'Diary Note', placeholder: 'e.g. Solve Q1–Q10 in fair notebook' },
    ],
    seed: [
      { id: 'hw-1', col1: 'Quadratic Equations Exercise 4.2', col2: 'Class X-A · Mathematics', col3: 'Prof. Arvind Mishra', col4: '16 Dec 2026', col5: 'Solve Q1–Q10 in fair notebook', status: 'Assigned', createdAt: '2026-12-14' },
    ],
  },
  {
    id: 'erp-exams',
    suite: 'erp',
    label: 'Exams & Report Cards',
    description: 'Record term exam schedules, student marks, grades, and report card verification status.',
    icon: Trophy,
    statuses: ['Published', 'Evaluated', 'Scheduled', 'Draft'],
    fields: [
      { key: 'col1', label: 'Exam / Student', placeholder: 'e.g. Half-Yearly · Aarav Sharma' },
      { key: 'col2', label: 'Class & Subject', placeholder: 'e.g. Class X-A · All Subjects' },
      { key: 'col3', label: 'Marks / Score', placeholder: 'e.g. 462 / 500 (92.4%)' },
      { key: 'col4', label: 'Grade / Rank', placeholder: 'e.g. A1 · Rank 2' },
      { key: 'col5', label: 'Exam Term', placeholder: 'e.g. Half-Yearly 2026' },
    ],
    seed: [
      { id: 'exm-1', col1: 'Half-Yearly · Aarav Sharma', col2: 'Class X-A · All Subjects', col3: '462 / 500 (92.4%)', col4: 'A1 · Rank 2', col5: 'Half-Yearly 2026', status: 'Published', createdAt: '2026-12-10' },
    ],
  },
  {
    id: 'erp-transport',
    suite: 'erp',
    label: 'Transport & Bus Routes',
    description: 'Manage school buses, route stops, driver/conductor contacts, and monthly transport passes.',
    icon: Bus,
    statuses: ['Active', 'Maintenance', 'Paused'],
    fields: [
      { key: 'col1', label: 'Route / Bus No.', placeholder: 'e.g. Route 04 · MP-09-FA-4412' },
      { key: 'col2', label: 'Coverage Stops', placeholder: 'e.g. Vijay Nagar → Palasia → Campus' },
      { key: 'col3', label: 'Driver & Contact', placeholder: 'e.g. Ramesh Yadav · 98260-11223' },
      { key: 'col4', label: 'Pickup Timing', placeholder: 'e.g. 7:15 AM – 8:00 AM' },
      { key: 'col5', label: 'Students / Fee', placeholder: 'e.g. 34 Students · ₹1,200/mo' },
    ],
    seed: [
      { id: 'trn-1', col1: 'Route 04 · MP-09-FA-4412', col2: 'Vijay Nagar → Palasia → Campus', col3: 'Ramesh Yadav · 98260-11223', col4: '7:15 AM – 8:00 AM', col5: '34 Students · ₹1,200/mo', status: 'Active', createdAt: '2026-12-01' },
    ],
  },

  // ===================== LMS SUITE =====================
  {
    id: 'lms-courses',
    suite: 'lms',
    label: 'Courses & Syllabus',
    description: 'Structure chapter-wise syllabus, unit progress, and faculty mapping across classes & batches.',
    icon: BookOpen,
    statuses: ['Active', 'In Progress', 'Completed', 'Draft'],
    fields: [
      { key: 'col1', label: 'Course / Subject', placeholder: 'e.g. Physics — Class XII / Target' },
      { key: 'col2', label: 'Class / Batch', placeholder: 'e.g. Class XII Science' },
      { key: 'col3', label: 'Modules / Units', placeholder: 'e.g. 14 Chapters (9 Done)' },
      { key: 'col4', label: 'Lead Faculty', placeholder: 'e.g. Prof. Arvind Mishra' },
      { key: 'col5', label: 'Access Mode', placeholder: 'e.g. Enrolled Students Only' },
    ],
    seed: [
      { id: 'crs-1', col1: 'Physics — Electrostatics to Optics', col2: 'Class XII / Target Batch', col3: '14 Units (9 Completed)', col4: 'Prof. Arvind Mishra', col5: 'Enrolled Students', status: 'Active', createdAt: '2026-12-01' },
      { id: 'crs-2', col1: 'Mathematics — Algebra & Calculus', col2: 'Class X–XII Combined', col3: '12 Units (7 Completed)', col4: 'Mrs. Shalini Tiwari', col5: 'Enrolled Students', status: 'In Progress', createdAt: '2026-12-03' },
    ],
  },
  {
    id: 'lms-materials',
    suite: 'lms',
    label: 'Study Material & PDFs',
    description: 'Publish chapter PDFs, DPP worksheets, formula sheets, and lecture slides for student revision.',
    icon: FileText,
    statuses: ['Published', 'Draft', 'Archived'],
    fields: [
      { key: 'col1', label: 'Material Title', placeholder: 'e.g. Chapter 4 — Quadratic Equations Notes' },
      { key: 'col2', label: 'Subject & Batch', placeholder: 'e.g. Maths · Class X-A' },
      { key: 'col3', label: 'Format', placeholder: 'e.g. PDF Notes + DPP Sheet' },
      { key: 'col4', label: 'Faculty Author', placeholder: 'e.g. Prof. Arvind Mishra' },
      { key: 'col5', label: 'Access', placeholder: 'e.g. View Only in LMS' },
    ],
    seed: [
      { id: 'mat-1', col1: 'Electrostatics Complete Notes + DPP #04', col2: 'Physics · Class XII', col3: 'PDF (38 Pages)', col4: 'Prof. Arvind Mishra', col5: 'Enrolled Batch', status: 'Published', createdAt: '2026-12-08' },
    ],
  },
  {
    id: 'lms-assignments',
    suite: 'lms',
    label: 'Assignments & Tests',
    description: 'Create homework assignments, weekly chapter tests, and online CBT mock assessments.',
    icon: ClipboardCheck,
    statuses: ['Live', 'Scheduled', 'Evaluated', 'Draft'],
    fields: [
      { key: 'col1', label: 'Assignment / Test Title', placeholder: 'e.g. Weekly Science Unit Test #05' },
      { key: 'col2', label: 'Class / Batch', placeholder: 'e.g. Class X — Section A' },
      { key: 'col3', label: 'Due / Exam Date', placeholder: 'e.g. 15 Dec 2026 · 5:00 PM' },
      { key: 'col4', label: 'Questions / Marks', placeholder: 'e.g. 50 Qs · 100 Marks' },
      { key: 'col5', label: 'Mode', placeholder: 'e.g. Online CBT / Worksheet' },
    ],
    seed: [
      { id: 'asg-1', col1: 'Weekly Mock Assessment #05', col2: 'Class X — Section A', col3: '15 Dec 2026 · 5:00 PM', col4: '50 Qs · 100 Marks', col5: 'Online CBT', status: 'Scheduled', createdAt: '2026-12-10' },
    ],
  },
];

function buildEmptyStore(): ModuleStore {
  const store: ModuleStore = {};
  for (const mod of SHARED_MODULES) {
    store[mod.id] = [];
  }
  return store;
}

function buildInitialStore(): ModuleStore {
  const store: ModuleStore = {};
  for (const mod of SHARED_MODULES) {
    store[mod.id] = mod.seed.map((item) => ({ ...item }));
  }
  return store;
}

function groupApiRecords(records: ApiErpLmsRecord[]): ModuleStore {
  const store = buildEmptyStore();
  for (const rec of records) {
    if (!store[rec.moduleId]) store[rec.moduleId] = [];
    store[rec.moduleId].push({
      id: rec.id,
      col1: rec.col1,
      col2: rec.col2,
      col3: rec.col3,
      col4: rec.col4,
      col5: rec.col5,
      status: rec.status,
      createdAt: rec.createdAt,
    });
  }
  return store;
}

function loadStore(storageKey: string): ModuleStore {
  if (typeof window === 'undefined') return buildInitialStore();
  try {
    const raw = window.localStorage.getItem(storageKey);
    if (!raw) return buildEmptyStore();
    const parsed = JSON.parse(raw) as ModuleStore;
    const merged: ModuleStore = {};
    for (const mod of SHARED_MODULES) {
      merged[mod.id] = Array.isArray(parsed?.[mod.id]) ? parsed[mod.id] : [];
    }
    return merged;
  } catch {
    return buildEmptyStore();
  }
}

function saveLocalCache(storageKey: string, next: ModuleStore) {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(storageKey, JSON.stringify(next));
  } catch {
    // Ignore storage quota errors
  }
}

function csvCell(value: string): string {
  const text = String(value ?? '');
  if (/[",\n\r]/.test(text)) return `"${text.replace(/"/g, '""')}"`;
  return text;
}

export interface SharedErpLmsPortalProps {
  orgTypeCode: 'ET-001' | 'ET-005';
  instituteName: string;
  centerCode: string;
  onOpenLiveEClass?: () => void;
}

export const SharedErpLmsPortal: React.FC<SharedErpLmsPortalProps> = ({
  orgTypeCode,
  instituteName,
  centerCode,
  onOpenLiveEClass,
}) => {
  const isSchool = orgTypeCode === 'ET-001';
  const storageKey = `eltnoy_shared_erp_lms_${centerCode}_${orgTypeCode}`;
  const [suite, setSuite] = useState<SuiteMode>('erp');
  const [activeTab, setActiveTab] = useState<string>('erp-students');
  const [store, setStore] = useState<ModuleStore>(() => loadStore(storageKey));
  const [syncState, setSyncState] = useState<'loading' | 'live' | 'offline'>('loading');
  const [saving, setSaving] = useState(false);
  const [seedingTab, setSeedingTab] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [showAddForm, setShowAddForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draft, setDraft] = useState({ col1: '', col2: '', col3: '', col4: '', col5: '', status: '' });
  const [downloadingFeeId, setDownloadingFeeId] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ kind: 'success' | 'error'; text: string } | null>(null);

  const [dbEClassSessions, setDbEClassSessions] = useState<LiveEClassSession[] | null>(null);
  const [dbEClassEnrollments, setDbEClassEnrollments] = useState<LiveEClassEnrollment[] | null>(null);

  const normalizedInstituteId = useMemo(
    () => `inst-own-${centerCode.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
    [centerCode],
  );

  // Pull live recorded sessions and student fee payments from PostgreSQL (with local fallback)
  const eclassCatalog = useMemo(() => readEClassCatalog(), [activeTab, suite]);
  const ownEClassInstitute = useMemo(
    () =>
      eclassCatalog.institutes.find(
        (inst) => inst.id === normalizedInstituteId || inst.centerCode === centerCode,
      ),
    [eclassCatalog.institutes, normalizedInstituteId, centerCode],
  );
  const recordedEClassSessions = useMemo(
    () => (dbEClassSessions ?? ownEClassInstitute?.sessions ?? []).filter((s) => s.recorded),
    [dbEClassSessions, ownEClassInstitute],
  );
  const eclassEnrollments = useMemo(
    () =>
      dbEClassEnrollments ??
      (ownEClassInstitute
        ? eclassCatalog.enrollments.filter((e) => e.instituteId === ownEClassInstitute.id)
        : []),
    [dbEClassEnrollments, eclassCatalog.enrollments, ownEClassInstitute],
  );

  const showFlash = useCallback((text: string, kind: 'success' | 'error' = 'success', ms = 3500) => {
    setNotice({ kind, text });
    if (typeof window !== 'undefined') window.setTimeout(() => setNotice(null), ms);
  }, []);

  const fetchFromBackend = useCallback(async (announce = false) => {
    setSyncState('loading');
    try {
      const [recordsRes, eclassRes] = await Promise.allSettled([
        apiRequest<{ orgTypeCode: string; records: ApiErpLmsRecord[] }>(
          '/api/center/erp-lms/records',
        ),
        apiRequest<{
          sessions: LiveEClassSession[];
          enrollments: LiveEClassEnrollment[];
        }>('/api/center/live-eclass'),
      ]);

      if (eclassRes.status === 'fulfilled') {
        setDbEClassSessions(Array.isArray(eclassRes.value.sessions) ? eclassRes.value.sessions : []);
        setDbEClassEnrollments(
          Array.isArray(eclassRes.value.enrollments) ? eclassRes.value.enrollments : [],
        );
      }

      if (recordsRes.status === 'fulfilled') {
        const grouped = groupApiRecords(
          Array.isArray(recordsRes.value.records) ? recordsRes.value.records : [],
        );
        setStore(grouped);
        saveLocalCache(storageKey, grouped);
        setSyncState('live');
        if (announce) showFlash('Synced ERP, LMS & Live E-Class records from PostgreSQL.', 'success', 2200);
      } else {
        throw recordsRes.reason;
      }
    } catch {
      const fallback = loadStore(storageKey);
      const hasAnyLocal = Object.values(fallback).some((rows) => rows.length > 0);
      setStore(hasAnyLocal ? fallback : buildInitialStore());
      setSyncState('offline');
      if (announce) showFlash('Backend unreachable — showing local cache.', 'error', 3000);
    }
  }, [storageKey, showFlash]);

  useEffect(() => {
    setShowAddForm(false);
    setEditingId(null);
    setSearchQuery('');
    setStatusFilter('all');
    void fetchFromBackend(false);
  }, [fetchFromBackend]);

  const suiteModules = useMemo(
    () => SHARED_MODULES.filter((m) => m.suite === suite),
    [suite],
  );

  const currentTabDef = useMemo(
    () => SHARED_MODULES.find((m) => m.id === activeTab) ?? null,
    [activeTab],
  );

  const handleSwitchSuite = (nextSuite: SuiteMode) => {
    setSuite(nextSuite);
    setActiveTab(nextSuite === 'erp' ? 'erp-students' : 'lms-recorded');
    setShowAddForm(false);
    setEditingId(null);
    setSearchQuery('');
    setStatusFilter('all');
  };

  const filteredRecords = useMemo(() => {
    if (!currentTabDef) return [];
    const rows = store[currentTabDef.id] ?? [];
    const q = searchQuery.trim().toLowerCase();
    return rows.filter((item) => {
      if (statusFilter !== 'all' && item.status !== statusFilter) return false;
      if (!q) return true;
      return [item.col1, item.col2, item.col3, item.col4, item.col5, item.status].some((v) =>
        v.toLowerCase().includes(q),
      );
    });
  }, [currentTabDef, store, searchQuery, statusFilter]);

  const openAddForm = (tab: ModuleTabDef) => {
    setEditingId(null);
    setDraft({ col1: '', col2: '', col3: '', col4: '', col5: '', status: tab.statuses[0] ?? 'Active' });
    setShowAddForm(true);
  };

  const openEditForm = (row: ModuleRecord) => {
    setEditingId(row.id);
    setDraft({
      col1: row.col1,
      col2: row.col2 === '—' ? '' : row.col2,
      col3: row.col3 === '—' ? '' : row.col3,
      col4: row.col4 === '—' ? '' : row.col4,
      col5: row.col5 === '—' ? '' : row.col5,
      status: row.status,
    });
    setShowAddForm(true);
  };

  const handleSaveRecord = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentTabDef || !draft.col1.trim() || saving) return;
    const cleaned = {
      col1: draft.col1.trim(),
      col2: draft.col2.trim() || '—',
      col3: draft.col3.trim() || '—',
      col4: draft.col4.trim() || '—',
      col5: draft.col5.trim() || '—',
      status: draft.status || currentTabDef.statuses[0] || 'Active',
    };

    setSaving(true);
    try {
      if (editingId) {
        if (syncState === 'live') {
          const { record } = await apiRequest<{ record: ApiErpLmsRecord }>(
            `/api/center/erp-lms/records/${encodeURIComponent(editingId)}`,
            { method: 'PATCH', body: JSON.stringify(cleaned) },
          );
          const next = {
            ...store,
            [currentTabDef.id]: (store[currentTabDef.id] ?? []).map((r) =>
              r.id === editingId ? { ...r, ...record } : r,
            ),
          };
          setStore(next);
          saveLocalCache(storageKey, next);
        } else {
          const next = {
            ...store,
            [currentTabDef.id]: (store[currentTabDef.id] ?? []).map((r) =>
              r.id === editingId ? { ...r, ...cleaned } : r,
            ),
          };
          setStore(next);
          saveLocalCache(storageKey, next);
        }
        setShowAddForm(false);
        setEditingId(null);
        showFlash(`Updated "${cleaned.col1}" in ${currentTabDef.label}.`);
        return;
      }

      if (syncState === 'live') {
        const { record } = await apiRequest<{ record: ApiErpLmsRecord }>(
          '/api/center/erp-lms/records',
          {
            method: 'POST',
            body: JSON.stringify({ moduleId: currentTabDef.id, ...cleaned }),
          },
        );
        const next = {
          ...store,
          [currentTabDef.id]: [record, ...(store[currentTabDef.id] ?? [])],
        };
        setStore(next);
        saveLocalCache(storageKey, next);
      } else {
        const created: ModuleRecord = {
          id: `${currentTabDef.id}-${Date.now()}`,
          ...cleaned,
          createdAt: new Date().toISOString().slice(0, 10),
        };
        const next = {
          ...store,
          [currentTabDef.id]: [created, ...(store[currentTabDef.id] ?? [])],
        };
        setStore(next);
        saveLocalCache(storageKey, next);
      }
      setShowAddForm(false);
      showFlash(`Saved "${cleaned.col1}" to ${currentTabDef.label}.`);
    } catch (err) {
      showFlash(err instanceof Error ? err.message : 'Failed to save ERP/LMS entry.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleStatusChange = async (tabId: string, recordId: string, nextStatus: string) => {
    const prevRows = store[tabId] ?? [];
    const optimistic = {
      ...store,
      [tabId]: prevRows.map((r) => (r.id === recordId ? { ...r, status: nextStatus } : r)),
    };
    setStore(optimistic);
    saveLocalCache(storageKey, optimistic);

    if (syncState !== 'live') return;
    try {
      await apiRequest<{ record: ApiErpLmsRecord }>(
        `/api/center/erp-lms/records/${encodeURIComponent(recordId)}`,
        { method: 'PATCH', body: JSON.stringify({ status: nextStatus }) },
      );
    } catch (err) {
      setStore({ ...store, [tabId]: prevRows });
      showFlash(err instanceof Error ? err.message : 'Failed to update status.', 'error');
    }
  };

  const handleDeleteRecord = async (tabId: string, recordId: string) => {
    const prevRows = store[tabId] ?? [];
    const optimistic = {
      ...store,
      [tabId]: prevRows.filter((r) => r.id !== recordId),
    };
    setStore(optimistic);
    saveLocalCache(storageKey, optimistic);

    if (syncState !== 'live') return;
    try {
      await apiRequest<{ removed: boolean; id: string }>(
        `/api/center/erp-lms/records/${encodeURIComponent(recordId)}/remove`,
        { method: 'POST' },
      );
      showFlash('Record removed from database.', 'success', 2200);
    } catch (err) {
      setStore({ ...store, [tabId]: prevRows });
      showFlash(err instanceof Error ? err.message : 'Failed to remove record.', 'error');
    }
  };

  const handleLoadSampleForTab = async (tab: ModuleTabDef) => {
    if (seedingTab) return;
    setSeedingTab(true);
    try {
      if (syncState === 'live') {
        const created: ModuleRecord[] = [];
        for (const seedItem of tab.seed) {
          const { record } = await apiRequest<{ record: ApiErpLmsRecord }>(
            '/api/center/erp-lms/records',
            {
              method: 'POST',
              body: JSON.stringify({
                moduleId: tab.id,
                col1: seedItem.col1,
                col2: seedItem.col2,
                col3: seedItem.col3,
                col4: seedItem.col4,
                col5: seedItem.col5,
                status: seedItem.status,
              }),
            },
          );
          created.push(record);
        }
        const next = { ...store, [tab.id]: [...created, ...(store[tab.id] ?? [])] };
        setStore(next);
        saveLocalCache(storageKey, next);
      } else {
        const next = { ...store, [tab.id]: tab.seed.map((s) => ({ ...s })) };
        setStore(next);
        saveLocalCache(storageKey, next);
      }
      showFlash(`Loaded ${tab.seed.length} starter record(s) into ${tab.label}.`, 'success', 2500);
    } catch (err) {
      showFlash(err instanceof Error ? err.message : 'Could not load starter records.', 'error');
    } finally {
      setSeedingTab(false);
    }
  };

  const handleDownloadFeeReceiptPdf = async (row: ModuleRecord) => {
    if (typeof window === 'undefined') return;
    const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
      row.id,
    );
    if (syncState !== 'live' || !isUuid) {
      showFlash(
        'Save this fee record to PostgreSQL first (click Sync or Add Fee) to download an official PDF receipt.',
        'error',
        4000,
      );
      return;
    }
    setDownloadingFeeId(row.id);
    try {
      const response = await fetch(
        `/api/center/erp-lms/fees/${encodeURIComponent(row.id)}/receipt-pdf`,
        { credentials: 'include' },
      );
      if (!response.ok) {
        let msg = `Failed to download fee receipt (${response.status}).`;
        try {
          const errJson = (await response.json()) as { error?: string };
          if (errJson?.error) msg = errJson.error;
        } catch {
          // ignore non-JSON body
        }
        throw new Error(msg);
      }
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `Fee-Receipt-${row.id.slice(0, 8).toUpperCase()}.pdf`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
      showFlash(`Downloaded official Fee Receipt PDF for ${row.col1}.`);
    } catch (err) {
      showFlash(err instanceof Error ? err.message : 'Could not download fee receipt PDF.', 'error');
    } finally {
      setDownloadingFeeId(null);
    }
  };

  const handleExportCsv = () => {
    if (!currentTabDef || typeof window === 'undefined') return;
    const headers = [...currentTabDef.fields.map((f) => f.label), 'Status', 'Created Date'];
    const rows = filteredRecords.map((r) => [r.col1, r.col2, r.col3, r.col4, r.col5, r.status, r.createdAt]);
    const csv = [headers, ...rows].map((line) => line.map(csvCell).join(',')).join('\r\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${centerCode.toLowerCase()}-${currentTabDef.id}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    showFlash(`Exported ${filteredRecords.length} record(s) from ${currentTabDef.label}.`, 'success', 2500);
  };

  const erpCount = SHARED_MODULES.filter((m) => m.suite === 'erp').reduce(
    (sum, m) => sum + (store[m.id]?.length ?? 0),
    0,
  );
  const lmsCount =
    recordedEClassSessions.length +
    SHARED_MODULES.filter((m) => m.suite === 'lms').reduce(
      (sum, m) => sum + (store[m.id]?.length ?? 0),
      0,
    );

  return (
    <div className="space-y-6">
      {/* Unified School & Academy ERP + LMS Header */}
      <div
        className={`rounded-2xl p-6 text-white shadow-sm ${
          isSchool
            ? 'bg-gradient-to-r from-[#1E1252] via-[#2563EB] to-[#4F46E5]'
            : 'bg-gradient-to-r from-indigo-700 via-violet-700 to-slate-900'
        }`}
      >
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="max-w-3xl">
            <div className="flex flex-wrap items-center gap-2 text-xs font-extrabold uppercase tracking-[0.16em] text-white/80">
              {isSchool ? <Building2 className="h-4 w-4" /> : <GraduationCap className="h-4 w-4" />}
              <span>{isSchool ? 'School Unified ERP & LMS Suite' : 'Academy Unified ERP & LMS Suite'}</span>
              <span className="rounded-full bg-white/15 px-2.5 py-0.5 text-[10px] font-bold tracking-wider text-white">
                {orgTypeCode} · {centerCode}
              </span>
              <span
                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-bold tracking-wider ${
                  syncState === 'live'
                    ? 'bg-emerald-400/20 text-emerald-100 border border-emerald-300/30'
                    : syncState === 'loading'
                      ? 'bg-white/15 text-white/90'
                      : 'bg-amber-400/20 text-amber-100 border border-amber-300/30'
                }`}
              >
                {syncState === 'live' ? (
                  <>
                    <Cloud className="h-3 w-3" />
                    PostgreSQL Live
                  </>
                ) : syncState === 'loading' ? (
                  <>
                    <Loader2 className="h-3 w-3 animate-spin" />
                    Syncing...
                  </>
                ) : (
                  <>
                    <CloudOff className="h-3 w-3" />
                    Local Cache
                  </>
                )}
              </span>
            </div>
            <h2 className="mt-1.5 text-2xl font-black tracking-tight">
              {instituteName} — Shared ERP &amp; LMS Workspace
            </h2>
            <p className="mt-1 text-sm text-white/85">
              One unified ERP &amp; LMS engine for Schools and Academies: manage admissions,
              classes/batches, attendance, fees, syllabus, PDF study material, and recorded Live
              E-Classes.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {onOpenLiveEClass && (
              <button
                type="button"
                onClick={onOpenLiveEClass}
                className="inline-flex items-center gap-2 rounded-xl bg-amber-400 hover:bg-amber-300 px-4 py-2 text-xs font-black text-slate-950 shadow-sm transition"
              >
                <Video className="h-4 w-4" />
                Open Live E-Class
              </button>
            )}
            <button
              type="button"
              onClick={() => void fetchFromBackend(true)}
              disabled={syncState === 'loading'}
              className="inline-flex items-center gap-2 rounded-xl bg-white/15 hover:bg-white/25 px-3.5 py-2 text-xs font-extrabold text-white transition disabled:opacity-60"
            >
              <RefreshCw className={`h-4 w-4 ${syncState === 'loading' ? 'animate-spin' : ''}`} />
              Sync
            </button>
          </div>
        </div>

        {/* Primary Suite Switcher: ERP vs LMS */}
        <div className="mt-5 flex flex-wrap gap-2.5 border-t border-white/15 pt-4">
          <button
            type="button"
            onClick={() => handleSwitchSuite('erp')}
            className={`inline-flex items-center gap-2 rounded-xl px-5 py-2.5 text-sm font-extrabold transition ${
              suite === 'erp'
                ? 'bg-white text-slate-900 shadow'
                : 'bg-white/10 text-white hover:bg-white/20'
            }`}
          >
            <Layers className="h-4 w-4" />
            ERP Suite
            <span
              className={`rounded-full px-2 py-0.5 text-[11px] ${
                suite === 'erp' ? 'bg-slate-100 text-slate-800' : 'bg-white/15 text-white'
              }`}
            >
              {erpCount}
            </span>
          </button>

          <button
            type="button"
            onClick={() => handleSwitchSuite('lms')}
            className={`inline-flex items-center gap-2 rounded-xl px-5 py-2.5 text-sm font-extrabold transition ${
              suite === 'lms'
                ? 'bg-white text-slate-900 shadow'
                : 'bg-white/10 text-white hover:bg-white/20'
            }`}
          >
            <BookOpen className="h-4 w-4" />
            LMS Suite (Courses &amp; Recordings)
            <span
              className={`rounded-full px-2 py-0.5 text-[11px] ${
                suite === 'lms' ? 'bg-slate-100 text-slate-800' : 'bg-white/15 text-white'
              }`}
            >
              {lmsCount}
            </span>
          </button>
        </div>
      </div>

      {notice && (
        <div
          className={`flex items-center gap-2 rounded-xl border px-4 py-2.5 text-xs font-semibold ${
            notice.kind === 'error'
              ? 'border-rose-200 bg-rose-50 text-rose-800'
              : 'border-emerald-200 bg-emerald-50 text-emerald-800'
          }`}
        >
          <CheckCircle2
            className={`h-4 w-4 shrink-0 ${notice.kind === 'error' ? 'text-rose-600' : 'text-emerald-600'}`}
          />
          <span>{notice.text}</span>
        </div>
      )}

      {/* Secondary Module Tabs inside active Suite */}
      <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-3">
        {suite === 'lms' && (
          <>
            <button
              type="button"
              onClick={() => {
                setActiveTab('lms-recorded');
                setShowAddForm(false);
                setEditingId(null);
              }}
              className={`inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-extrabold transition ${
                activeTab === 'lms-recorded'
                  ? 'bg-[#0D6E64] text-white shadow-sm'
                  : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
              }`}
            >
              <PlayCircle className="h-4 w-4" />
              Recorded Live E-Classes
              <span
                className={`rounded-full px-1.5 py-0.5 text-[10px] ${
                  activeTab === 'lms-recorded' ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-600'
                }`}
              >
                {recordedEClassSessions.length}
              </span>
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveTab('lms-studio');
                setShowAddForm(false);
                setEditingId(null);
              }}
              className={`inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-extrabold transition ${
                activeTab === 'lms-studio'
                  ? 'bg-[#2563EB] text-white shadow-sm'
                  : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
              }`}
            >
              <Sparkles className="h-4 w-4" />
              LMS &amp; CBT Studio (50 GB)
            </button>
          </>
        )}

        {suiteModules.map((mod) => {
          const ModIcon = mod.icon;
          const active = activeTab === mod.id;
          const count = store[mod.id]?.length ?? 0;
          return (
            <button
              key={mod.id}
              type="button"
              onClick={() => {
                setActiveTab(mod.id);
                setShowAddForm(false);
                setEditingId(null);
                setSearchQuery('');
                setStatusFilter('all');
              }}
              className={`inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-extrabold transition ${
                active
                  ? isSchool
                    ? 'bg-[#1E1252] text-white shadow-sm'
                    : 'bg-indigo-600 text-white shadow-sm'
                  : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
              }`}
            >
              <ModIcon className="h-4 w-4" />
              {mod.label}
              <span
                className={`rounded-full px-1.5 py-0.5 text-[10px] ${
                  active ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-600'
                }`}
              >
                {count}
              </span>
            </button>
          );
        })}
      </div>

      {/* Unified LMS + CBT Studio Tab */}
      {suite === 'lms' && activeTab === 'lms-studio' && (
        <InstituteLmsHubPanel instituteName={instituteName} initialTab="tests" />
      )}

      {/* Special LMS Tab: Recorded Live E-Classes synced from Live E-Class Console */}
      {suite === 'lms' && activeTab === 'lms-recorded' && (
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-extrabold text-slate-900">
                Cloud Recorded Live E-Classes (Auto-Synced to LMS)
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Every Live E-Class recorded using an ELTNOY Recording Credit appears here for
                enrolled Monthly &amp; Yearly students to replay.
              </p>
            </div>
            {onOpenLiveEClass && (
              <button
                type="button"
                onClick={onOpenLiveEClass}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#0D6E64] hover:bg-[#09554d] px-4 py-2 text-xs font-extrabold text-white shadow-sm"
              >
                <Video className="h-4 w-4" />
                Record New Live Class
              </button>
            )}
          </div>

          {recordedEClassSessions.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-8 text-center text-sm text-slate-500">
              No recorded Live E-Classes yet. Launch a recorded session from{' '}
              <strong>Live E-Class</strong> (uses 1 ELTNOY Recording Credit) and it will sync here
              automatically.
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {recordedEClassSessions.map((sess) => (
                <div
                  key={sess.id}
                  className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 flex items-start justify-between gap-3"
                >
                  <div>
                    <div className="inline-flex items-center gap-1.5 rounded-full bg-emerald-100 px-2.5 py-0.5 text-[10px] font-bold text-emerald-800">
                      <PlayCircle className="h-3 w-3" />
                      LMS Replay Ready
                    </div>
                    <h4 className="mt-2 text-sm font-bold text-slate-900">{sess.title}</h4>
                    <p className="mt-0.5 text-xs text-slate-600">
                      {sess.instructor} • {sess.scheduleLabel}
                    </p>
                  </div>
                  <span className="text-[11px] font-semibold text-slate-500 shrink-0">
                    {sess.startedAt}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Live E-Class Fee Sync Banner inside ERP Fees tab */}
      {suite === 'erp' && activeTab === 'erp-fees' && eclassEnrollments.length > 0 && (
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-4 flex flex-wrap items-center justify-between gap-3 text-xs text-emerald-900">
          <div>
            <strong>{eclassEnrollments.length} Direct Live E-Class Fee Payment(s)</strong> synced
            from public <code>/live-eclass</code> — Total:{' '}
            <strong>
              ₹
              {eclassEnrollments
                .reduce((sum, e) => sum + e.amount, 0)
                .toLocaleString('en-IN')}
            </strong>
          </div>
          {onOpenLiveEClass && (
            <button
              type="button"
              onClick={onOpenLiveEClass}
              className="font-extrabold text-emerald-800 underline"
            >
              View in Live E-Class Ledger →
            </button>
          )}
        </div>
      )}

      {/* Standard CRUD Module Table View */}
      {currentTabDef && (
        <div className="rounded-2xl border border-slate-200 bg-white shadow-sm overflow-hidden">
          <div className="border-b border-slate-100 bg-slate-50/70 px-5 py-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-extrabold text-slate-900">{currentTabDef.label}</h3>
              <p className="text-xs text-slate-500 mt-0.5">{currentTabDef.description}</p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={`Search ${currentTabDef.label.toLowerCase()}...`}
                  className="w-48 rounded-xl border border-slate-200 bg-white pl-8 pr-3 py-1.5 text-xs text-slate-800 outline-none focus:border-teal-600"
                />
              </div>
              <select
                aria-label={`Filter ${currentTabDef.label} by status`}
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 outline-none focus:border-teal-600"
              >
                <option value="all">All Statuses</option>
                {currentTabDef.statuses.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={handleExportCsv}
                disabled={filteredRecords.length === 0}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-100 disabled:opacity-40"
              >
                <Download className="h-3.5 w-3.5" />
                Export CSV
              </button>
              <button
                type="button"
                onClick={() =>
                  showAddForm
                    ? (setShowAddForm(false), setEditingId(null))
                    : openAddForm(currentTabDef)
                }
                className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-extrabold text-white shadow-sm transition ${
                  isSchool ? 'bg-[#1E1252] hover:bg-[#2563EB]' : 'bg-indigo-600 hover:bg-indigo-700'
                }`}
              >
                <Plus className="h-4 w-4" />
                {showAddForm ? 'Close Form' : `Add ${currentTabDef.label.split('&')[0].trim()}`}
              </button>
            </div>
          </div>

          {showAddForm && (
            <form
              onSubmit={(e) => void handleSaveRecord(e)}
              className="border-b border-slate-200 bg-slate-50 px-5 py-4 space-y-3"
            >
              <div className="text-xs font-extrabold uppercase tracking-wider text-slate-600">
                {editingId
                  ? `Edit ${currentTabDef.label.split('&')[0].trim()}`
                  : `New ${currentTabDef.label.split('&')[0].trim()}`}
              </div>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {currentTabDef.fields.map((field, idx) => (
                  <div key={field.key}>
                    <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-600 mb-1">
                      {field.label} {idx === 0 && <span className="text-rose-500">*</span>}
                    </label>
                    <input
                      type="text"
                      required={idx === 0}
                      value={draft[field.key]}
                      onChange={(e) => setDraft((prev) => ({ ...prev, [field.key]: e.target.value }))}
                      placeholder={field.placeholder}
                      className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 outline-none focus:border-teal-600"
                    />
                  </div>
                ))}
                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-600 mb-1">
                    Status
                  </label>
                  <select
                    value={draft.status || currentTabDef.statuses[0]}
                    onChange={(e) => setDraft((prev) => ({ ...prev, status: e.target.value }))}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 outline-none focus:border-teal-600"
                  >
                    {currentTabDef.statuses.map((st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setShowAddForm(false);
                    setEditingId(null);
                  }}
                  className="rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 hover:bg-slate-100"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-extrabold text-white shadow-sm disabled:opacity-60 ${
                    isSchool ? 'bg-[#1E1252] hover:bg-[#2563EB]' : 'bg-indigo-600 hover:bg-indigo-700'
                  }`}
                >
                  {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  {editingId ? 'Update Entry' : 'Save Entry'}
                </button>
              </div>
            </form>
          )}

          <div className="overflow-x-auto">
            {filteredRecords.length === 0 ? (
              <div className="p-10 text-center space-y-3">
                <p className="text-sm text-slate-500">
                  No entries found in <strong>{currentTabDef.label}</strong>. Click{' '}
                  <strong>Add</strong> above to create a real record.
                </p>
                {(store[currentTabDef.id]?.length ?? 0) === 0 && (
                  <button
                    type="button"
                    onClick={() => void handleLoadSampleForTab(currentTabDef)}
                    disabled={seedingTab}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-slate-50 hover:bg-slate-100 px-3.5 py-2 text-xs font-bold text-slate-700 transition disabled:opacity-50"
                  >
                    {seedingTab ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Sparkles className="h-3.5 w-3.5 text-amber-500" />
                    )}
                    Load Sample Starter Records
                  </button>
                )}
              </div>
            ) : (
              <table className="w-full min-w-[780px] text-left text-xs">
                <thead className="bg-slate-50 text-[11px] font-extrabold uppercase tracking-wider text-slate-600 border-b border-slate-200">
                  <tr>
                    {currentTabDef.fields.map((field) => (
                      <th key={field.key} className="px-4 py-3">
                        {field.label}
                      </th>
                    ))}
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredRecords.map((row) => (
                    <tr
                      key={row.id}
                      className={`hover:bg-slate-50/80 ${editingId === row.id ? 'bg-teal-50/40' : ''}`}
                    >
                      <td className="px-4 py-3 font-bold text-slate-900">{row.col1}</td>
                      <td className="px-4 py-3 text-slate-700">{row.col2}</td>
                      <td className="px-4 py-3 text-slate-700">{row.col3}</td>
                      <td className="px-4 py-3 text-slate-700">{row.col4}</td>
                      <td className="px-4 py-3 text-slate-600 font-medium">{row.col5}</td>
                      <td className="px-4 py-3">
                        <select
                          aria-label={`Status for ${row.col1}`}
                          value={row.status}
                          onChange={(e) => void handleStatusChange(currentTabDef.id, row.id, e.target.value)}
                          className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-bold text-slate-800 outline-none focus:border-teal-600"
                        >
                          {currentTabDef.statuses.map((st) => (
                            <option key={st} value={st}>
                              {st}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-1">
                          {currentTabDef.id === 'erp-fees' && (
                            <button
                              type="button"
                              onClick={() => void handleDownloadFeeReceiptPdf(row)}
                              disabled={downloadingFeeId === row.id}
                              title="Download Fee Receipt PDF"
                              aria-label={`Download Fee Receipt PDF for ${row.col1}`}
                              className="inline-flex items-center gap-1 rounded-lg border border-indigo-200 bg-indigo-50 px-2 py-1 text-[11px] font-bold text-indigo-700 hover:bg-indigo-100 transition disabled:opacity-50"
                            >
                              {downloadingFeeId === row.id ? (
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              ) : (
                                <Download className="h-3.5 w-3.5" />
                              )}
                              Receipt PDF
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => openEditForm(row)}
                            aria-label={`Edit ${row.col1}`}
                            className="inline-flex items-center justify-center rounded-lg p-1.5 text-slate-400 hover:bg-teal-50 hover:text-teal-700 transition"
                          >
                            <Pencil className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleDeleteRecord(currentTabDef.id, row.id)}
                            aria-label={`Delete ${row.col1}`}
                            className="inline-flex items-center justify-center rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 transition"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
