import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Building2,
  CheckCircle2,
  Cloud,
  CloudOff,
  Coins,
  CreditCard,
  GraduationCap,
  IndianRupee,
  Loader2,
  Mic,
  MicOff,
  Play,
  Plus,
  Radio,
  Save,
  ShieldCheck,
  Users,
  Video,
  VideoOff,
  Wallet,
} from 'lucide-react';
import { apiRequest } from '../../api';
import { InstituteLmsHubPanel } from './InstituteLmsHubPanel';

export const LIVE_ECLASS_STORAGE_KEY = 'eltnoy:live-eclass:catalog:v1';

export type EClassOrgKind = 'academy' | 'school';
export type FeePlanType = 'monthly' | 'yearly';

export interface LiveEClassSession {
  id: string;
  title: string;
  instructor: string;
  scheduleLabel: string;
  recorded: boolean;
  status: 'live' | 'scheduled' | 'recorded';
  startedAt: string;
}

export interface LiveEClassEnrollment {
  id: string;
  instituteId: string;
  studentName: string;
  rollNo: string;
  mobile: string;
  plan: FeePlanType;
  amount: number;
  paidAt: string;
}

export interface RecordingCreditTxn {
  id: string;
  type: 'recharge' | 'usage';
  creditsDelta: number;
  amountInr?: number;
  note: string;
  createdAt: string;
}

export interface EClassInstitute {
  id: string;
  centerCode?: string;
  name: string;
  kind: EClassOrgKind;
  city: string;
  batchTitle: string;
  instructorName: string;
  monthlyFee: number;
  yearlyFee: number;
  recordingCredits: number;
  sessions: LiveEClassSession[];
  creditLedger: RecordingCreditTxn[];
  source?: 'db' | 'seed';
}

export interface LiveEClassCatalogState {
  institutes: EClassInstitute[];
  enrollments: LiveEClassEnrollment[];
}

export interface CreditPack {
  id: string;
  label: string;
  credits: number;
  priceInr: number;
  badge?: string;
}

export const ELTNOY_RECORDING_CREDIT_PACKS: CreditPack[] = [
  { id: 'starter-10', label: 'Starter Pack', credits: 10, priceInr: 499 },
  { id: 'growth-30', label: 'Growth Pack', credits: 30, priceInr: 1299, badge: 'Most Popular' },
  { id: 'campus-100', label: 'Campus Pack', credits: 100, priceInr: 3499, badge: 'Best Value' },
];

export const INITIAL_ECLASS_INSTITUTES: EClassInstitute[] = [
  {
    id: 'inst-shiksha-academy',
    centerCode: 'ET-005-SHIKSHA',
    name: 'Shiksha Tech & Coding Academy',
    kind: 'academy',
    city: 'Indore, MP',
    batchTitle: 'Full Stack & Data Science Live Cohort',
    instructorName: 'Er. Rahul Sharma',
    monthlyFee: 1999,
    yearlyFee: 18999,
    recordingCredits: 12,
    source: 'seed',
    sessions: [
      {
        id: 'sess-shiksha-1',
        title: 'React & TypeScript Live Architecture Class',
        instructor: 'Er. Rahul Sharma',
        scheduleLabel: 'Mon–Fri • 7:00 PM IST',
        recorded: true,
        status: 'live',
        startedAt: 'Today, 7:00 PM',
      },
      {
        id: 'sess-shiksha-2',
        title: 'SQL Indexing & Backend API Scaling',
        instructor: 'Er. Rahul Sharma',
        scheduleLabel: 'Yesterday • Recorded LMS',
        recorded: true,
        status: 'recorded',
        startedAt: 'Yesterday, 7:00 PM',
      },
    ],
    creditLedger: [
      {
        id: 'txn-init-1',
        type: 'recharge',
        creditsDelta: 15,
        amountInr: 749,
        note: 'Initial ELTNOY Recording Credit Recharge',
        createdAt: 'This Month',
      },
      {
        id: 'txn-init-2',
        type: 'usage',
        creditsDelta: -3,
        note: '3 Recorded Live E-Classes saved to LMS',
        createdAt: 'This Week',
      },
    ],
  },
  {
    id: 'inst-gyansagar-school',
    centerCode: 'ET-001-GYANSAGAR',
    name: 'Gyan Sagar Senior Secondary School',
    kind: 'school',
    city: 'Indore, MP',
    batchTitle: 'Class IX–XII Board Live E-Class',
    instructorName: 'Prof. Anjali Verma',
    monthlyFee: 999,
    yearlyFee: 9999,
    recordingCredits: 20,
    source: 'seed',
    sessions: [
      {
        id: 'sess-gs-1',
        title: 'Class XII Physics — Electrostatics & Gauss Law',
        instructor: 'Prof. Anjali Verma',
        scheduleLabel: 'Mon–Sat • 4:30 PM IST',
        recorded: true,
        status: 'live',
        startedAt: 'Today, 4:30 PM',
      },
    ],
    creditLedger: [
      {
        id: 'txn-gs-1',
        type: 'recharge',
        creditsDelta: 20,
        amountInr: 999,
        note: 'ELTNOY School Recording Credit Pack',
        createdAt: 'This Month',
      },
    ],
  },
  {
    id: 'inst-vidyabharti-school',
    centerCode: 'ET-001-VIDYABHARTI',
    name: 'Vidya Bharti Public School',
    kind: 'school',
    city: 'Ujjain, MP',
    batchTitle: 'Class VI–X Science & Maths Live E-Class',
    instructorName: 'Mr. Vikram Joshi',
    monthlyFee: 850,
    yearlyFee: 8500,
    recordingCredits: 8,
    source: 'seed',
    sessions: [
      {
        id: 'sess-vb-1',
        title: 'Class X Mathematics — Quadratic Equations Live',
        instructor: 'Mr. Vikram Joshi',
        scheduleLabel: 'Mon–Sat • 5:00 PM IST',
        recorded: false,
        status: 'scheduled',
        startedAt: 'Today, 5:00 PM',
      },
    ],
    creditLedger: [
      {
        id: 'txn-vb-1',
        type: 'recharge',
        creditsDelta: 10,
        amountInr: 499,
        note: 'Starter 10 Recording Credits Pack',
        createdAt: 'This Month',
      },
    ],
  },
];

function getDefaultCatalogState(): LiveEClassCatalogState {
  return {
    institutes: INITIAL_ECLASS_INSTITUTES,
    enrollments: [],
  };
}

export function readEClassCatalog(): LiveEClassCatalogState {
  if (typeof window === 'undefined') {
    return getDefaultCatalogState();
  }
  try {
    const raw = window.localStorage.getItem(LIVE_ECLASS_STORAGE_KEY);
    if (!raw) {
      return getDefaultCatalogState();
    }
    const parsed = JSON.parse(raw) as Partial<LiveEClassCatalogState>;
    const savedInstitutes = Array.isArray(parsed.institutes) ? parsed.institutes : [];
    const savedById = new Map(savedInstitutes.map((item) => [item.id, item]));
    const merged: EClassInstitute[] = [];

    for (const seed of INITIAL_ECLASS_INSTITUTES) {
      merged.push(savedById.get(seed.id) ?? seed);
      savedById.delete(seed.id);
    }
    for (const extra of savedById.values()) {
      merged.push(extra);
    }

    return {
      institutes: merged,
      enrollments: Array.isArray(parsed.enrollments) ? parsed.enrollments : [],
    };
  } catch {
    return getDefaultCatalogState();
  }
}

export function writeEClassCatalog(state: LiveEClassCatalogState): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(LIVE_ECLASS_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors in restricted browsers.
  }
}

export function upsertEClassInstitute(institute: EClassInstitute): LiveEClassCatalogState {
  const current = readEClassCatalog();
  const exists = current.institutes.some((item) => item.id === institute.id);
  const nextInstitutes = exists
    ? current.institutes.map((item) => (item.id === institute.id ? institute : item))
    : [institute, ...current.institutes];
  const next: LiveEClassCatalogState = {
    ...current,
    institutes: nextInstitutes,
  };
  writeEClassCatalog(next);
  return next;
}

export function recordEClassEnrollment(
  enrollment: Omit<LiveEClassEnrollment, 'id' | 'paidAt'>
): LiveEClassEnrollment {
  const current = readEClassCatalog();
  const created: LiveEClassEnrollment = {
    ...enrollment,
    id: `enr-${Date.now()}`,
    paidAt: new Date().toLocaleString('en-IN', {
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    }),
  };
  const next: LiveEClassCatalogState = {
    ...current,
    enrollments: [created, ...current.enrollments],
  };
  writeEClassCatalog(next);
  return created;
}

interface ApiLiveEClassResponse {
  settings: {
    id: string;
    instituteId: string;
    orgTypeCode: 'ET-001' | 'ET-005';
    kind: EClassOrgKind;
    name: string;
    centerCode: string;
    city: string;
    batchTitle: string;
    instructorName: string;
    monthlyFee: number;
    yearlyFee: number;
    recordingCredits: number;
  };
  sessions: LiveEClassSession[];
  creditLedger: RecordingCreditTxn[];
  enrollments: LiveEClassEnrollment[];
}

export interface LiveEClassDashboardSectionProps {
  orgTypeCode: 'ET-001' | 'ET-004' | 'ET-005';
  instituteName: string;
  centerCode: string;
}

type DashboardSubTab = 'classes' | 'fees' | 'credits' | 'students';

export const LiveEClassDashboardSection: React.FC<LiveEClassDashboardSectionProps> = ({
  orgTypeCode,
  instituteName,
  centerCode,
}) => {
  const kind: EClassOrgKind = orgTypeCode === 'ET-001' ? 'school' : 'academy';
  const normalizedId = useMemo(
    () => `inst-own-${centerCode.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
    [centerCode]
  );

  const [catalog, setCatalog] = useState<LiveEClassCatalogState>(() => readEClassCatalog());
  const [syncState, setSyncState] = useState<'loading' | 'live' | 'offline'>('loading');
  const [busy, setBusy] = useState(false);
  const [dbInstitute, setDbInstitute] = useState<EClassInstitute | null>(null);
  const [dbEnrollments, setDbEnrollments] = useState<LiveEClassEnrollment[] | null>(null);
  const [activeTab, setActiveTab] = useState<DashboardSubTab>('classes');
  const [notice, setNotice] = useState<string | null>(null);

  const fallbackInstitute = useMemo<EClassInstitute>(() => {
    const existing = catalog.institutes.find(
      (item) => item.id === normalizedId || item.centerCode === centerCode
    );
    if (existing) return existing;
    return {
      id: normalizedId,
      centerCode,
      name: instituteName || (kind === 'school' ? 'My School Campus' : 'My Coaching Academy'),
      kind,
      city: 'Indore, MP',
      batchTitle:
        kind === 'school'
          ? 'Class IX–XII Live E-Class Batch'
          : 'Live Cohort & Doubt Solving Batch',
      instructorName: 'Lead Faculty',
      monthlyFee: kind === 'school' ? 999 : 1999,
      yearlyFee: kind === 'school' ? 9999 : 18999,
      recordingCredits: 10,
      sessions: [],
      creditLedger: [
        {
          id: `txn-welcome-${normalizedId}`,
          type: 'recharge',
          creditsDelta: 10,
          amountInr: 499,
          note: 'Welcome ELTNOY Recording Credit Balance',
          createdAt: 'Active',
        },
      ],
    };
  }, [catalog.institutes, centerCode, instituteName, kind, normalizedId]);

  const ownInstitute = dbInstitute ?? fallbackInstitute;

  const loadFromBackend = useCallback(async () => {
    setSyncState('loading');
    try {
      const data = await apiRequest<ApiLiveEClassResponse>('/api/center/live-eclass');
      const hydrated: EClassInstitute = {
        id: data.settings.instituteId,
        centerCode: data.settings.centerCode || centerCode,
        name: data.settings.name || instituteName,
        kind: data.settings.kind,
        city: data.settings.city,
        batchTitle: data.settings.batchTitle,
        instructorName: data.settings.instructorName,
        monthlyFee: data.settings.monthlyFee,
        yearlyFee: data.settings.yearlyFee,
        recordingCredits: data.settings.recordingCredits,
        sessions: Array.isArray(data.sessions) ? data.sessions : [],
        creditLedger: Array.isArray(data.creditLedger) ? data.creditLedger : [],
        source: 'db',
      };
      setDbInstitute(hydrated);
      setDbEnrollments(Array.isArray(data.enrollments) ? data.enrollments : []);
      setCatalog(upsertEClassInstitute(hydrated));
      const active = hydrated.sessions.find((s) => s.status === 'live') ?? null;
      if (active) setActiveHostSession(active);
      setSyncState('live');
    } catch {
      setSyncState('offline');
    }
  }, [centerCode, instituteName]);

  useEffect(() => {
    void loadFromBackend();
  }, [loadFromBackend]);

  // Fee plan form state
  const [batchTitle, setBatchTitle] = useState(ownInstitute.batchTitle);
  const [instructorName, setInstructorName] = useState(ownInstitute.instructorName);
  const [city, setCity] = useState(ownInstitute.city);
  const [monthlyFee, setMonthlyFee] = useState(String(ownInstitute.monthlyFee));
  const [yearlyFee, setYearlyFee] = useState(String(ownInstitute.yearlyFee));

  useEffect(() => {
    setBatchTitle(ownInstitute.batchTitle);
    setInstructorName(ownInstitute.instructorName);
    setCity(ownInstitute.city);
    setMonthlyFee(String(ownInstitute.monthlyFee));
    setYearlyFee(String(ownInstitute.yearlyFee));
  }, [ownInstitute.batchTitle, ownInstitute.instructorName, ownInstitute.city, ownInstitute.monthlyFee, ownInstitute.yearlyFee]);

  // New Live E-Class composer
  const [newClassTitle, setNewClassTitle] = useState('');
  const [newClassSchedule, setNewClassSchedule] = useState('Mon–Sat • 6:00 PM IST');
  const [recordThisClass, setRecordThisClass] = useState(true);

  // Active Host Classroom Stage inside dashboard
  const [activeHostSession, setActiveHostSession] = useState<LiveEClassSession | null>(null);
  const [hostMicOn, setHostMicOn] = useState(true);
  const [hostCamOn, setHostCamOn] = useState(true);
  const [hostBoardNote, setHostBoardNote] = useState(
    'Today’s Agenda:\n1. Core concept walkthrough\n2. Live problem solving\n3. Student Q&A & LMS homework'
  );

  const instituteEnrollments = useMemo(
    () =>
      dbEnrollments ??
      catalog.enrollments.filter((enr) => enr.instituteId === ownInstitute.id),
    [dbEnrollments, catalog.enrollments, ownInstitute.id]
  );

  const totalFeesCollected = useMemo(
    () => instituteEnrollments.reduce((sum, enr) => sum + enr.amount, 0),
    [instituteEnrollments]
  );

  const flashNotice = (msg: string) => {
    setNotice(msg);
    window.setTimeout(() => {
      setNotice((prev) => (prev === msg ? null : prev));
    }, 4500);
  };

  const handleSaveFeePlan = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    const parsedMonthly = Math.max(0, Math.round(Number(monthlyFee) || 0));
    const parsedYearly = Math.max(0, Math.round(Number(yearlyFee) || 0));
    if (parsedMonthly <= 0 || parsedYearly <= 0) {
      flashNotice('Please enter valid Monthly and One-Time Yearly fee amounts.');
      return;
    }

    const payload = {
      batchTitle: batchTitle.trim() || ownInstitute.batchTitle,
      instructorName: instructorName.trim() || ownInstitute.instructorName,
      city: city.trim() || ownInstitute.city,
      monthlyFee: parsedMonthly,
      yearlyFee: parsedYearly,
    };

    setBusy(true);
    try {
      if (syncState === 'live') {
        const res = await apiRequest<{ settings: ApiLiveEClassResponse['settings'] }>(
          '/api/center/live-eclass/settings',
          { method: 'PUT', body: JSON.stringify(payload) }
        );
        const updated: EClassInstitute = {
          ...ownInstitute,
          name: res.settings.name || instituteName || ownInstitute.name,
          batchTitle: res.settings.batchTitle,
          instructorName: res.settings.instructorName,
          city: res.settings.city,
          monthlyFee: res.settings.monthlyFee,
          yearlyFee: res.settings.yearlyFee,
          recordingCredits: res.settings.recordingCredits,
        };
        setDbInstitute(updated);
        setCatalog(upsertEClassInstitute(updated));
      } else {
        const updated: EClassInstitute = {
          ...ownInstitute,
          name: instituteName || ownInstitute.name,
          ...payload,
        };
        setCatalog(upsertEClassInstitute(updated));
      }
      flashNotice(
        `Saved to database! Public /live-eclass now shows ₹${parsedMonthly.toLocaleString('en-IN')}/mo and ₹${parsedYearly.toLocaleString('en-IN')}/yr for your institute.`
      );
    } catch (err) {
      flashNotice(err instanceof Error ? err.message : 'Failed to save fee plan.');
    } finally {
      setBusy(false);
    }
  };

  const handleRechargePack = async (pack: CreditPack) => {
    if (busy) return;
    setBusy(true);
    try {
      if (syncState === 'live') {
        const res = await apiRequest<{
          settings: ApiLiveEClassResponse['settings'];
          transaction: RecordingCreditTxn;
        }>('/api/center/live-eclass/credits/recharge', {
          method: 'POST',
          body: JSON.stringify({ packId: pack.id }),
        });
        const updated: EClassInstitute = {
          ...ownInstitute,
          recordingCredits: res.settings.recordingCredits,
          creditLedger: [res.transaction, ...ownInstitute.creditLedger],
        };
        setDbInstitute(updated);
        setCatalog(upsertEClassInstitute(updated));
        flashNotice(
          `Recharged +${pack.credits} ELTNOY Recording Credits (₹${pack.priceInr.toLocaleString('en-IN')}). New balance: ${updated.recordingCredits} credits.`
        );
      } else {
        const txn: RecordingCreditTxn = {
          id: `txn-${Date.now()}`,
          type: 'recharge',
          creditsDelta: pack.credits,
          amountInr: pack.priceInr,
          note: `ELTNOY ${pack.label} (${pack.credits} Recording Credits)`,
          createdAt: new Date().toLocaleString('en-IN', {
            day: '2-digit',
            month: 'short',
            hour: '2-digit',
            minute: '2-digit',
          }),
        };
        const updated: EClassInstitute = {
          ...ownInstitute,
          recordingCredits: ownInstitute.recordingCredits + pack.credits,
          creditLedger: [txn, ...ownInstitute.creditLedger],
        };
        setCatalog(upsertEClassInstitute(updated));
        flashNotice(
          `Recharged +${pack.credits} ELTNOY Recording Credits (₹${pack.priceInr.toLocaleString('en-IN')}). New balance: ${updated.recordingCredits} credits.`
        );
      }
    } catch (err) {
      flashNotice(err instanceof Error ? err.message : 'Credit recharge failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleStartLiveClass = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    const trimmedTitle = newClassTitle.trim() || `${ownInstitute.batchTitle} — Live Session`;

    if (recordThisClass && ownInstitute.recordingCredits <= 0) {
      flashNotice(
        'Insufficient ELTNOY Recording Credits. Recharge credits first or uncheck recording to run a non-recorded class.'
      );
      setActiveTab('credits');
      return;
    }

    setBusy(true);
    try {
      if (syncState === 'live') {
        const res = await apiRequest<{
          session: LiveEClassSession;
          settings: ApiLiveEClassResponse['settings'];
          transaction: RecordingCreditTxn | null;
        }>('/api/center/live-eclass/sessions', {
          method: 'POST',
          body: JSON.stringify({
            title: trimmedTitle,
            scheduleLabel: newClassSchedule.trim() || 'Live Now',
            recorded: recordThisClass,
          }),
        });
        const updated: EClassInstitute = {
          ...ownInstitute,
          recordingCredits: res.settings.recordingCredits,
          sessions: [res.session, ...ownInstitute.sessions],
          creditLedger: res.transaction
            ? [res.transaction, ...ownInstitute.creditLedger]
            : ownInstitute.creditLedger,
        };
        setDbInstitute(updated);
        setCatalog(upsertEClassInstitute(updated));
        setActiveHostSession(res.session);
        setNewClassTitle('');
        flashNotice(
          recordThisClass
            ? `Live E-Class started with Cloud Recording ON (1 ELTNOY Credit deducted; ${res.settings.recordingCredits} left).`
            : 'Live E-Class started (Non-Recorded mode; 0 credits used).'
        );
      } else {
        const session: LiveEClassSession = {
          id: `sess-${Date.now()}`,
          title: trimmedTitle,
          instructor: ownInstitute.instructorName,
          scheduleLabel: newClassSchedule.trim() || 'Live Now',
          recorded: recordThisClass,
          status: 'live',
          startedAt: new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }),
        };
        const nextCredits = recordThisClass
          ? Math.max(0, ownInstitute.recordingCredits - 1)
          : ownInstitute.recordingCredits;
        const nextLedger: RecordingCreditTxn[] = recordThisClass
          ? [
              {
                id: `txn-use-${Date.now()}`,
                type: 'usage',
                creditsDelta: -1,
                note: `Cloud Recording: ${trimmedTitle}`,
                createdAt: 'Just now',
              },
              ...ownInstitute.creditLedger,
            ]
          : ownInstitute.creditLedger;
        const updated: EClassInstitute = {
          ...ownInstitute,
          recordingCredits: nextCredits,
          sessions: [session, ...ownInstitute.sessions],
          creditLedger: nextLedger,
        };
        setCatalog(upsertEClassInstitute(updated));
        setActiveHostSession(session);
        setNewClassTitle('');
        flashNotice(
          recordThisClass
            ? `Live E-Class started with Cloud Recording ON (1 ELTNOY Credit deducted; ${nextCredits} left).`
            : 'Live E-Class started (Non-Recorded mode; 0 credits used).'
        );
      }
    } catch (err) {
      flashNotice(err instanceof Error ? err.message : 'Could not start Live E-Class.');
    } finally {
      setBusy(false);
    }
  };

  const handleEndHostSession = async () => {
    if (!activeHostSession || busy) return;
    const endedSession = activeHostSession;
    setBusy(true);
    try {
      if (syncState === 'live') {
        const res = await apiRequest<{ session: LiveEClassSession }>(
          `/api/center/live-eclass/sessions/${encodeURIComponent(endedSession.id)}/end`,
          { method: 'POST' }
        );
        const updated: EClassInstitute = {
          ...ownInstitute,
          sessions: ownInstitute.sessions.map((s) =>
            s.id === endedSession.id ? res.session : s
          ),
        };
        setDbInstitute(updated);
        setCatalog(upsertEClassInstitute(updated));
      } else {
        const nextSessions = ownInstitute.sessions.map((s) =>
          s.id === endedSession.id
            ? {
                ...s,
                status: s.recorded ? ('recorded' as const) : ('scheduled' as const),
              }
            : s
        );
        setCatalog(upsertEClassInstitute({ ...ownInstitute, sessions: nextSessions }));
      }
      setActiveHostSession(null);
      flashNotice(
        endedSession.recorded
          ? 'Live class ended and recording saved to your PostgreSQL LMS library.'
          : 'Live class ended.'
      );
    } catch (err) {
      flashNotice(err instanceof Error ? err.message : 'Could not end Live E-Class.');
    } finally {
      setBusy(false);
    }
  };

  const monthlySavings = Math.max(0, ownInstitute.monthlyFee * 12 - ownInstitute.yearlyFee);

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="rounded-2xl bg-gradient-to-r from-[#0B1F3A] via-[#0F3558] to-[#0D5C54] p-6 text-white shadow-lg">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-2 max-w-2xl">
            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex items-center gap-2 rounded-full bg-white/15 px-3 py-1 text-xs font-semibold tracking-wide text-emerald-200">
                {kind === 'school' ? (
                  <Building2 className="h-3.5 w-3.5" />
                ) : (
                  <GraduationCap className="h-3.5 w-3.5" />
                )}
                {kind === 'school' ? 'School Live E-Class Console' : 'Academy Live E-Class Console'} •
                Authenticated Institute Dashboard
              </div>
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
            <h2 className="text-2xl font-bold tracking-tight">
              {ownInstitute.name} — Live E-Class Control Center
            </h2>
            <p className="text-sm text-slate-200">
              Set your own Monthly &amp; One-Time Yearly student fees, recharge ELTNOY Recording
              Credits when you want cloud LMS recordings, and host live classes securely from your
              dashboard.
            </p>
          </div>
          <div className="grid grid-cols-2 gap-3 sm:min-w-[260px]">
            <div className="rounded-xl bg-white/10 p-3 backdrop-blur-sm border border-white/15">
              <div className="text-[11px] uppercase tracking-wider text-emerald-200">
                Recording Credits
              </div>
              <div className="mt-1 flex items-baseline gap-1.5">
                <span className="text-2xl font-bold">{ownInstitute.recordingCredits}</span>
                <span className="text-xs text-slate-200">credits</span>
              </div>
              <div className="mt-0.5 text-[11px] text-slate-300">1 Credit = 1 Recorded Class</div>
            </div>
            <div className="rounded-xl bg-white/10 p-3 backdrop-blur-sm border border-white/15">
              <div className="text-[11px] uppercase tracking-wider text-sky-200">
                Student Fee Plan
              </div>
              <div className="mt-1 text-lg font-bold">
                ₹{ownInstitute.monthlyFee.toLocaleString('en-IN')}/mo
              </div>
              <div className="mt-0.5 text-[11px] text-slate-300">
                ₹{ownInstitute.yearlyFee.toLocaleString('en-IN')}/yr one-time
              </div>
            </div>
          </div>
        </div>

        {/* Sub-Navigation Tabs */}
        <div className="mt-5 flex flex-wrap gap-2 border-t border-white/15 pt-4">
          {[
            { id: 'classes' as const, label: 'Live Classes & Host Stage', icon: Video },
            { id: 'fees' as const, label: 'Student Fee Plans (Monthly / Yearly)', icon: IndianRupee },
            { id: 'credits' as const, label: 'ELTNOY Recording Credits', icon: Coins },
            {
              id: 'students' as const,
              label: `Enrolled Students (${instituteEnrollments.length})`,
              icon: Users,
            },
          ].map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition ${
                  active
                    ? 'bg-white text-[#0B1F3A] shadow'
                    : 'bg-white/10 text-white hover:bg-white/20'
                }`}
              >
                <Icon className="h-4 w-4" />
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {notice && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-900">
          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
          <span>{notice}</span>
        </div>
      )}

      {/* UNIFIED LMS HUB: YouTube Live, Zoom, OBS, Recorded Videos, PDFs, 50 GB Storage & Test Maker */}
      <InstituteLmsHubPanel instituteName={ownInstitute.name} />

      {/* TAB 1: LIVE CLASSES & HOST STAGE */}
      {activeTab === 'classes' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="lg:col-span-7 space-y-6">
            {activeHostSession ? (
              <div className="overflow-hidden rounded-2xl border border-slate-200 bg-slate-950 text-white shadow-lg">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 bg-slate-900 px-5 py-3.5">
                  <div className="flex items-center gap-2.5">
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-rose-600 px-2.5 py-0.5 text-xs font-bold uppercase tracking-wider">
                      <Radio className="h-3 w-3 animate-pulse" />
                      LIVE
                    </span>
                    <span className="font-semibold text-sm">{activeHostSession.title}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    {activeHostSession.recorded ? (
                      <span className="rounded-full bg-amber-500/20 border border-amber-400/40 px-2.5 py-0.5 text-xs font-semibold text-amber-300">
                        REC • Saving to LMS (1 Credit Used)
                      </span>
                    ) : (
                      <span className="rounded-full bg-slate-700 px-2.5 py-0.5 text-xs font-medium text-slate-200">
                        Non-Recorded Live Stream
                      </span>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-4 p-5 md:grid-cols-12">
                  <div className="md:col-span-7 flex flex-col justify-between rounded-xl bg-gradient-to-br from-slate-800 to-slate-900 p-5 min-h-[240px] border border-slate-700">
                    <div className="flex items-center justify-between text-xs text-slate-300">
                      <span>Faculty Camera ({ownInstitute.instructorName})</span>
                      <span>{hostCamOn ? 'HD 1080p Active' : 'Camera Muted'}</span>
                    </div>
                    <div className="my-6 text-center">
                      <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-400/30">
                        {hostCamOn ? <Video className="h-8 w-8" /> : <VideoOff className="h-8 w-8" />}
                      </div>
                      <p className="mt-3 text-sm font-semibold">{ownInstitute.name}</p>
                      <p className="text-xs text-slate-400">
                        Broadcasting to paid Monthly &amp; Yearly students
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center justify-center gap-2.5">
                      <button
                        type="button"
                        onClick={() => setHostMicOn((v) => !v)}
                        className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold ${
                          hostMicOn ? 'bg-slate-700 hover:bg-slate-600' : 'bg-rose-600'
                        }`}
                      >
                        {hostMicOn ? <Mic className="h-3.5 w-3.5" /> : <MicOff className="h-3.5 w-3.5" />}
                        {hostMicOn ? 'Mic On' : 'Mic Off'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setHostCamOn((v) => !v)}
                        className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold ${
                          hostCamOn ? 'bg-slate-700 hover:bg-slate-600' : 'bg-rose-600'
                        }`}
                      >
                        {hostCamOn ? <Video className="h-3.5 w-3.5" /> : <VideoOff className="h-3.5 w-3.5" />}
                        {hostCamOn ? 'Cam On' : 'Cam Off'}
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleEndHostSession()}
                        className="rounded-lg bg-rose-600 px-3.5 py-1.5 text-xs font-bold text-white hover:bg-rose-700 disabled:opacity-60"
                      >
                        End Live Class
                      </button>
                    </div>
                  </div>

                  <div className="md:col-span-5 flex flex-col rounded-xl bg-slate-900 p-4 border border-slate-700">
                    <div className="mb-2 flex items-center justify-between text-xs font-semibold text-emerald-300">
                      <span>Faculty Live Board Notes</span>
                      <span>Synced to Students</span>
                    </div>
                    <textarea
                      value={hostBoardNote}
                      onChange={(e) => setHostBoardNote(e.target.value)}
                      rows={8}
                      className="w-full flex-1 rounded-lg border border-slate-700 bg-slate-950 p-3 text-xs text-slate-100 focus:border-emerald-400 focus:outline-none"
                    />
                  </div>
                </div>
              </div>
            ) : (
              <form
                onSubmit={(e) => void handleStartLiveClass(e)}
                className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-4"
              >
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="text-lg font-bold text-slate-900">Start a Live E-Class</h3>
                    <p className="text-xs text-slate-500">
                      Only authenticated {kind === 'school' ? 'School' : 'Academy'} staff can start
                      and record sessions.
                    </p>
                  </div>
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700">
                    <Coins className="h-3.5 w-3.5" />
                    {ownInstitute.recordingCredits} Credits Available
                  </span>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Class Topic / Title
                  </label>
                  <input
                    type="text"
                    value={newClassTitle}
                    onChange={(e) => setNewClassTitle(e.target.value)}
                    placeholder={
                      kind === 'school'
                        ? 'e.g., Class XII Maths — Integration Live Doubt Session'
                        : 'e.g., Full Stack React State Management Live Cohort'
                    }
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-teal-600 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Schedule / Timing Label
                  </label>
                  <input
                    type="text"
                    value={newClassSchedule}
                    onChange={(e) => setNewClassSchedule(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-teal-600 focus:outline-none"
                  />
                </div>

                <label className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50/70 p-3.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={recordThisClass}
                    onChange={(e) => setRecordThisClass(e.target.checked)}
                    className="mt-1 h-4 w-4 rounded border-amber-400 text-teal-700 focus:ring-teal-600"
                  />
                  <div className="text-xs">
                    <div className="font-bold text-slate-900">
                      Record this Live Class for LMS Replay (Uses 1 ELTNOY Recording Credit)
                    </div>
                    <p className="mt-0.5 text-slate-600">
                      Turn off if you want to run a live-only session with 0 credit usage.
                    </p>
                  </div>
                </label>

                <button
                  type="submit"
                  disabled={busy}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#0D6E64] px-5 py-3 text-sm font-bold text-white shadow hover:bg-[#09554d] transition disabled:opacity-60"
                >
                  {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Play className="h-4 w-4" />}
                  Launch Live E-Class Inside Dashboard
                </button>
              </form>
            )}
          </div>

          <div className="lg:col-span-5 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-base font-bold text-slate-900">
                Your Live &amp; Recorded LMS Sessions
              </h3>
              <span className="text-xs font-semibold text-slate-500">
                {ownInstitute.sessions.length} total
              </span>
            </div>
            {ownInstitute.sessions.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-300 p-6 text-center text-sm text-slate-500">
                No classes launched yet. Start your first Live E-Class on the left.
              </div>
            ) : (
              <div className="space-y-3">
                {ownInstitute.sessions.map((sess) => (
                  <div
                    key={sess.id}
                    className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="text-sm font-bold text-slate-900">{sess.title}</div>
                        <div className="mt-0.5 text-xs text-slate-500">
                          {sess.instructor} • {sess.scheduleLabel}
                        </div>
                      </div>
                      <span
                        className={`shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                          sess.status === 'live'
                            ? 'bg-rose-100 text-rose-700'
                            : sess.recorded
                            ? 'bg-emerald-100 text-emerald-700'
                            : 'bg-slate-200 text-slate-700'
                        }`}
                      >
                        {sess.status === 'live'
                          ? 'LIVE'
                          : sess.recorded
                          ? 'LMS Recorded'
                          : 'Scheduled'}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: STUDENT FEE PLANS */}
      {activeTab === 'fees' && (
        <form
          onSubmit={(e) => void handleSaveFeePlan(e)}
          className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-5 max-w-3xl"
        >
          <div>
            <h3 className="text-lg font-bold text-slate-900">
              Configure Student Live E-Class Fees
            </h3>
            <p className="text-xs text-slate-500 mt-1">
              Students visiting the public <code>/live-eclass</code> page will pay these exact
              Monthly or One-Time Yearly rates directly to your organisation.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Live Batch / Course Title
              </label>
              <input
                type="text"
                value={batchTitle}
                onChange={(e) => setBatchTitle(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-teal-600 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Lead Faculty / Instructor Name
              </label>
              <input
                type="text"
                value={instructorName}
                onChange={(e) => setInstructorName(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-teal-600 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Monthly Fee (₹) — Paid Monthly by Student
              </label>
              <input
                type="number"
                min={1}
                value={monthlyFee}
                onChange={(e) => setMonthlyFee(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm font-semibold focus:border-teal-600 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                One-Time Yearly Fee (₹) — Full Academic Year
              </label>
              <input
                type="number"
                min={1}
                value={yearlyFee}
                onChange={(e) => setYearlyFee(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm font-semibold focus:border-teal-600 focus:outline-none"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1">City / Campus</label>
              <input
                type="text"
                value={city}
                onChange={(e) => setCity(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-teal-600 focus:outline-none"
              />
            </div>
          </div>

          {monthlySavings > 0 && (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-medium text-emerald-800">
              Students choosing your One-Time Yearly plan save{' '}
              <strong>₹{monthlySavings.toLocaleString('en-IN')}</strong> compared to 12 monthly
              payments.
            </div>
          )}

          <button
            type="submit"
            disabled={busy}
            className="inline-flex items-center gap-2 rounded-xl bg-[#0D6E64] px-5 py-2.5 text-sm font-bold text-white shadow hover:bg-[#09554d] transition disabled:opacity-60"
          >
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
            Save Fee Plan &amp; Publish to /live-eclass
          </button>
        </form>
      )}

      {/* TAB 3: ELTNOY RECORDING CREDITS */}
      {activeTab === 'credits' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            {ELTNOY_RECORDING_CREDIT_PACKS.map((pack) => (
              <div
                key={pack.id}
                className="relative flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
              >
                {pack.badge && (
                  <span className="absolute -top-2.5 right-4 rounded-full bg-amber-400 px-2.5 py-0.5 text-[11px] font-bold text-slate-950">
                    {pack.badge}
                  </span>
                )}
                <div>
                  <div className="text-xs font-bold uppercase tracking-wider text-teal-700">
                    {pack.label}
                  </div>
                  <div className="mt-2 flex items-baseline gap-1.5">
                    <span className="text-3xl font-extrabold text-slate-900">{pack.credits}</span>
                    <span className="text-sm font-medium text-slate-500">Recording Credits</span>
                  </div>
                  <div className="mt-1 text-lg font-bold text-slate-800">
                    ₹{pack.priceInr.toLocaleString('en-IN')}
                  </div>
                  <p className="mt-2 text-xs text-slate-500">
                    Record up to {pack.credits} Live E-Classes on ELTNOY Cloud for automatic LMS
                    student replay.
                  </p>
                </div>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleRechargePack(pack)}
                  className="mt-5 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#0B1F3A] px-4 py-2.5 text-sm font-bold text-white hover:bg-[#14335e] transition disabled:opacity-60"
                >
                  <Plus className="h-4 w-4" />
                  Recharge ₹{pack.priceInr.toLocaleString('en-IN')}
                </button>
              </div>
            ))}
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2">
                <Wallet className="h-5 w-5 text-teal-700" />
                <h3 className="text-base font-bold text-slate-900">
                  ELTNOY Recording Credit Ledger
                </h3>
              </div>
              <span className="text-sm font-bold text-teal-700">
                Balance: {ownInstitute.recordingCredits} Credits
              </span>
            </div>
            <div className="divide-y divide-slate-100">
              {ownInstitute.creditLedger.map((txn) => (
                <div key={txn.id} className="flex items-center justify-between py-3 text-sm">
                  <div>
                    <div className="font-semibold text-slate-900">{txn.note}</div>
                    <div className="text-xs text-slate-500">{txn.createdAt}</div>
                  </div>
                  <div className="text-right">
                    <div
                      className={`font-bold ${
                        txn.creditsDelta > 0 ? 'text-emerald-700' : 'text-amber-700'
                      }`}
                    >
                      {txn.creditsDelta > 0 ? `+${txn.creditsDelta}` : txn.creditsDelta} Credits
                    </div>
                    {txn.amountInr && (
                      <div className="text-xs text-slate-500">
                        Paid ₹{txn.amountInr.toLocaleString('en-IN')}
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: ENROLLED STUDENTS & FEE LEDGER */}
      {activeTab === 'students' && (
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-lg font-bold text-slate-900">
                Enrolled Students &amp; Direct Fee Payments
              </h3>
              <p className="text-xs text-slate-500">
                Students who paid Monthly or One-Time Yearly fees via <code>/live-eclass</code> to{' '}
                {ownInstitute.name}.
              </p>
            </div>
            <div className="inline-flex items-center gap-2 rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-2 text-sm font-bold text-emerald-800">
              <CreditCard className="h-4 w-4" />
              Total Collected: ₹{totalFeesCollected.toLocaleString('en-IN')}
            </div>
          </div>

          {instituteEnrollments.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-300 p-8 text-center text-sm text-slate-500">
              No student fee payments recorded for this organisation yet. When students pay Monthly or
              Yearly fees on <code>/live-eclass</code>, they appear here automatically.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-xs uppercase text-slate-500">
                    <th className="py-2.5 pr-4">Student</th>
                    <th className="py-2.5 pr-4">Roll / OTR ID</th>
                    <th className="py-2.5 pr-4">Mobile</th>
                    <th className="py-2.5 pr-4">Fee Plan</th>
                    <th className="py-2.5 pr-4">Amount Paid</th>
                    <th className="py-2.5">Paid On</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {instituteEnrollments.map((enr) => (
                    <tr key={enr.id}>
                      <td className="py-3 pr-4 font-semibold text-slate-900">{enr.studentName}</td>
                      <td className="py-3 pr-4 text-slate-600">{enr.rollNo}</td>
                      <td className="py-3 pr-4 text-slate-600">{enr.mobile || '—'}</td>
                      <td className="py-3 pr-4">
                        <span className="rounded-full bg-teal-50 px-2.5 py-0.5 text-xs font-semibold text-teal-800">
                          {enr.plan === 'yearly' ? 'One-Time Yearly' : 'Monthly'}
                        </span>
                      </td>
                      <td className="py-3 pr-4 font-bold text-emerald-700">
                        ₹{enr.amount.toLocaleString('en-IN')}
                      </td>
                      <td className="py-3 text-xs text-slate-500">{enr.paidAt}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <div className="flex items-center gap-2 rounded-xl bg-slate-50 px-4 py-3 text-xs text-slate-600">
            <ShieldCheck className="h-4 w-4 text-teal-700 shrink-0" />
            <span>
              Same ERP &amp; LMS engine backs both Academies and Schools. NGOs are strictly limited
              to non-recording Live Meet with PDF board.
            </span>
          </div>
        </div>
      )}
    </div>
  );
};
