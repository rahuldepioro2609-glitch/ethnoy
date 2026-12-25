import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertCircle,
  BedDouble,
  Building2,
  Calendar,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  Download,
  ExternalLink,
  FlaskConical,
  HeartPulse,
  LayoutDashboard,
  Minus,
  Pill,
  Plus,
  Receipt,
  RefreshCw,
  Search,
  Stethoscope,
  Trash2,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { apiRequest } from '../../api';

interface HospitalDashboardOverviewProps {
  instituteName: string;
  instituteCode: string;
  logoUrl?: string | null;
  availableBalance: string;
  onNavigateSection: (sectionId: string) => void;
  onOpenWallet: () => void;
  onOpenPublicWebsite?: () => void;
}

type TrendPeriod = '7d' | '30d' | '6m';
type HospitalViewTab = 'dashboard' | 'opd' | 'ipd' | 'doctors' | 'wards' | 'labs' | 'pharmacy' | 'billing' | 'patients';
type RecordFilterTab = 'all' | 'opd' | 'lab' | 'emergency' | 'pending';

interface HospitalAdmission {
  id: string;
  admissionCode: string;
  patientId: string;
  patientName: string;
  patientCode: string;
  patientAge: number;
  patientGender: 'M' | 'F' | 'O';
  doctorId: string | null;
  doctorName: string;
  wardId: string | null;
  wardName: string;
  bedNumber: string;
  diagnosis: string;
  status: 'Admitted' | 'Discharged' | 'Transferred';
  admittedAt: string;
  dischargedAt: string | null;
  dischargeSummary: string;
}

interface HospitalPharmacyItem {
  id: string;
  skuCode: string;
  medicineName: string;
  category: string;
  batchNumber: string;
  expiryDate: string;
  stockQty: number;
  reorderLevel: number;
  unitPricePaise: number;
  unitPriceInr: number;
  lowStock: boolean;
  createdAt: string;
}

interface HospitalBill {
  id: string;
  invoiceNumber: string;
  patientId: string;
  patientName: string;
  patientCode: string;
  billType: 'OPD' | 'IPD' | 'Lab' | 'Pharmacy' | 'Other';
  description: string;
  amountPaise: number;
  amountInr: number;
  paymentMode: string;
  status: 'Paid' | 'Pending' | 'Cancelled';
  billedAt: string;
}

interface HospitalDoctor {
  id: string;
  doctorCode: string;
  fullName: string;
  department: string;
  specialization: string;
  assignment: 'OPD' | 'Wards & ER';
  dutyStatus: 'on_duty' | 'on_call' | 'off_duty';
  phone: string;
  email: string;
  createdAt: string;
}

interface HospitalWard {
  id: string;
  wardName: string;
  wardType: 'ICU' | 'General' | 'Emergency' | 'Pediatric' | 'Maternity' | 'Other';
  totalBeds: number;
  occupiedBeds: number;
  occupancyPercent: number;
  status: 'Empty' | 'Optimal' | 'High' | 'Busy';
  notes: string;
  createdAt: string;
}

interface HospitalPatient {
  id: string;
  patientCode: string;
  fullName: string;
  age: number;
  gender: 'M' | 'F' | 'O';
  phone: string;
  bloodGroup: string;
  address: string;
  createdAt: string;
}

interface HospitalActivityRecord {
  id: string;
  recordKind: 'opd' | 'lab';
  patientId: string;
  patientName: string;
  patientCode: string;
  age: number;
  gender: 'M' | 'F' | 'O';
  department: string;
  doctorId: string | null;
  doctorName: string;
  serviceType: string;
  category: string;
  priority: 'Normal' | 'Urgent';
  status: string;
  occurredAt: string;
  notes: string;
}

interface HospitalDashboardPayload {
  todayIst: string;
  timezone: 'Asia/Kolkata';
  totalPatients: number;
  kpis: {
    opd: {
      todayCount: number;
      yesterdayCount: number;
      deltaPercent: number | null;
      generalCount: number;
      specialtyCount: number;
      sparkline: number[];
    };
    doctors: {
      activeCount: number;
      totalCount: number;
      onDutyCount: number;
      onCallCount: number;
      opdCount: number;
      wardsErCount: number;
      avatars: Array<{ id: string; fullName: string; department: string; initials: string }>;
    };
    wards: {
      occupancyPercent: number;
      occupiedBeds: number;
      totalBeds: number;
      icuOccupied: number;
      generalOccupied: number;
      wardCount: number;
    };
    labs: {
      pendingCount: number;
      urgentCount: number;
      bloodCount: number;
      imagingCount: number;
    };
  };
  opdTrend: {
    period: TrendPeriod;
    hasData: boolean;
    points: Array<{ key: string; label: string; fullLabel: string; count: number }>;
  };
  wards: HospitalWard[];
  recentRecords: HospitalActivityRecord[];
}

const HOSPITAL_DEPARTMENTS = [
  'General Medicine',
  'Cardiology',
  'Orthopedics',
  'Pediatrics',
  'Gynecology & Obstetrics',
  'Neurology',
  'Dermatology',
  'ENT',
  'Ophthalmology',
  'Emergency & Trauma',
  'Radiology',
  'Pathology',
];

const OPD_STATUSES = ['Waiting', 'In Progress', 'Completed', 'Cancelled'] as const;
const LAB_STATUSES = ['Pending', 'Sample Collected', 'In Progress', 'Completed', 'Cancelled'] as const;

function formatIstDateDisplay(isoDateKey?: string): string {
  if (!isoDateKey) {
    return new Intl.DateTimeFormat('en-IN', {
      timeZone: 'Asia/Kolkata',
      month: 'short',
      day: '2-digit',
      year: 'numeric',
    }).format(new Date());
  }
  const parsed = new Date(`${isoDateKey}T12:00:00+05:30`);
  if (Number.isNaN(parsed.getTime())) return isoDateKey;
  return new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    month: 'short',
    day: '2-digit',
    year: 'numeric',
  }).format(parsed);
}

function formatRecordTimeIst(isoString: string, todayIst: string): string {
  const dt = new Date(isoString);
  if (Number.isNaN(dt.getTime())) return '—';
  const timePart = new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  }).format(dt);
  const dateParts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(dt);
  const y = dateParts.find((p) => p.type === 'year')?.value;
  const m = dateParts.find((p) => p.type === 'month')?.value;
  const d = dateParts.find((p) => p.type === 'day')?.value;
  const key = y && m && d ? `${y}-${m}-${d}` : '';
  if (key === todayIst) return `${timePart} • Today`;
  const shortDate = new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    day: '2-digit',
    month: 'short',
  }).format(dt);
  return `${timePart} • ${shortDate}`;
}

function statusPillClasses(status: string): string {
  switch (status) {
    case 'Completed':
      return 'bg-emerald-50 text-emerald-700 border-emerald-200';
    case 'In Progress':
      return 'bg-sky-50 text-sky-700 border-sky-200';
    case 'Waiting':
    case 'Pending':
      return 'bg-amber-50 text-amber-700 border-amber-200';
    case 'Sample Collected':
      return 'bg-slate-100 text-slate-700 border-slate-200';
    case 'Cancelled':
      return 'bg-rose-50 text-rose-700 border-rose-200';
    default:
      return 'bg-purple-50 text-purple-700 border-purple-200';
  }
}

function wardStatusBadge(status: HospitalWard['status']): string {
  switch (status) {
    case 'Busy':
      return 'bg-rose-50 text-rose-700 border-rose-200';
    case 'High':
      return 'bg-amber-50 text-amber-700 border-amber-200';
    case 'Optimal':
      return 'bg-emerald-50 text-emerald-700 border-emerald-200';
    default:
      return 'bg-slate-100 text-slate-600 border-slate-200';
  }
}

function buildSmoothPath(points: Array<{ x: number; y: number }>): string {
  if (points.length === 0) return '';
  if (points.length === 1) return `M ${points[0].x} ${points[0].y}`;
  let d = `M ${points[0].x} ${points[0].y}`;
  for (let i = 0; i < points.length - 1; i += 1) {
    const p0 = points[i];
    const p1 = points[i + 1];
    const cx = (p0.x + p1.x) / 2;
    d += ` C ${cx} ${p0.y}, ${cx} ${p1.y}, ${p1.x} ${p1.y}`;
  }
  return d;
}

const AVATAR_TONES = [
  'bg-violet-600 text-white',
  'bg-indigo-600 text-white',
  'bg-purple-600 text-white',
  'bg-fuchsia-600 text-white',
  'bg-sky-600 text-white',
];

const PAGE_SIZE = 6;

export const HospitalDashboardOverview: React.FC<HospitalDashboardOverviewProps> = ({
  instituteName,
  instituteCode,
  onNavigateSection,
  onOpenWallet,
}) => {
  const [activeView, setActiveView] = useState<HospitalViewTab>('dashboard');
  const [trendPeriod, setTrendPeriod] = useState<TrendPeriod>('7d');
  const [dashboard, setDashboard] = useState<HospitalDashboardPayload | null>(null);
  const [doctors, setDoctors] = useState<HospitalDoctor[]>([]);
  const [patients, setPatients] = useState<HospitalPatient[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busyKey, setBusyKey] = useState<string | null>(null);

  // Search, filter & pagination
  const [searchQuery, setSearchQuery] = useState('');
  const [recordFilter, setRecordFilter] = useState<RecordFilterTab>('all');
  const [page, setPage] = useState(1);
  const [hoveredTrendIdx, setHoveredTrendIdx] = useState<number | null>(null);

  // Modals
  const [showOpdModal, setShowOpdModal] = useState(false);
  const [showDoctorModal, setShowDoctorModal] = useState(false);
  const [showWardModal, setShowWardModal] = useState(false);
  const [showLabModal, setShowLabModal] = useState(false);
  const [showPatientModal, setShowPatientModal] = useState(false);
  const [selectedRecord, setSelectedRecord] = useState<HospitalActivityRecord | null>(null);
  const [detailStatus, setDetailStatus] = useState('');
  const [detailNotes, setDetailNotes] = useState('');

  // OPD Form
  const [opdPatientMode, setOpdPatientMode] = useState<'new' | 'existing'>('new');
  const [opdPatientId, setOpdPatientId] = useState('');
  const [opdPatientName, setOpdPatientName] = useState('');
  const [opdAge, setOpdAge] = useState('');
  const [opdGender, setOpdGender] = useState<'M' | 'F' | 'O'>('M');
  const [opdPhone, setOpdPhone] = useState('');
  const [opdDepartment, setOpdDepartment] = useState('General Medicine');
  const [opdDoctorId, setOpdDoctorId] = useState('');
  const [opdCategory, setOpdCategory] = useState<'General' | 'Specialty' | 'Emergency'>('General');
  const [opdServiceType, setOpdServiceType] = useState('OPD Consultation');
  const [opdNotes, setOpdNotes] = useState('');

  // Doctor Form
  const [docName, setDocName] = useState('');
  const [docDept, setDocDept] = useState('General Medicine');
  const [docSpec, setDocSpec] = useState('');
  const [docAssignment, setDocAssignment] = useState<'OPD' | 'Wards & ER'>('OPD');
  const [docDutyStatus, setDocDutyStatus] = useState<'on_duty' | 'on_call' | 'off_duty'>('on_duty');
  const [docPhone, setDocPhone] = useState('');

  // Ward Form
  const [wardName, setWardName] = useState('');
  const [wardType, setWardType] = useState<HospitalWard['wardType']>('General');
  const [wardTotalBeds, setWardTotalBeds] = useState('20');
  const [wardOccupiedBeds, setWardOccupiedBeds] = useState('0');
  const [wardNotes, setWardNotes] = useState('');

  // Lab Form
  const [labPatientMode, setLabPatientMode] = useState<'new' | 'existing'>('new');
  const [labPatientId, setLabPatientId] = useState('');
  const [labPatientName, setLabPatientName] = useState('');
  const [labAge, setLabAge] = useState('');
  const [labGender, setLabGender] = useState<'M' | 'F' | 'O'>('M');
  const [labPhone, setLabPhone] = useState('');
  const [labDepartment, setLabDepartment] = useState('Pathology');
  const [labDoctorId, setLabDoctorId] = useState('');
  const [labTestName, setLabTestName] = useState('');
  const [labCategory, setLabCategory] = useState<'Blood' | 'Imaging' | 'Pathology' | 'Other'>('Blood');
  const [labPriority, setLabPriority] = useState<'Normal' | 'Urgent'>('Normal');

  // Patient Form
  const [patName, setPatName] = useState('');
  const [patAge, setPatAge] = useState('');
  const [patGender, setPatGender] = useState<'M' | 'F' | 'O'>('M');
  const [patPhone, setPatPhone] = useState('');
  const [patBloodGroup, setPatBloodGroup] = useState('');
  const [patAddress, setPatAddress] = useState('');

  // Phase 2 ERP State: IPD Admissions, Pharmacy Inventory, Hospital Billing
  const [admissions, setAdmissions] = useState<HospitalAdmission[]>([]);
  const [pharmacyItems, setPharmacyItems] = useState<HospitalPharmacyItem[]>([]);
  const [bills, setBills] = useState<HospitalBill[]>([]);

  const [showAdmissionModal, setShowAdmissionModal] = useState(false);
  const [dischargeTarget, setDischargeTarget] = useState<HospitalAdmission | null>(null);
  const [dischargeSummaryText, setDischargeSummaryText] = useState('');
  const [admPatientMode, setAdmPatientMode] = useState<'new' | 'existing'>('new');
  const [admPatientId, setAdmPatientId] = useState('');
  const [admPatientName, setAdmPatientName] = useState('');
  const [admAge, setAdmAge] = useState('');
  const [admGender, setAdmGender] = useState<'M' | 'F' | 'O'>('M');
  const [admPhone, setAdmPhone] = useState('');
  const [admDoctorId, setAdmDoctorId] = useState('');
  const [admWardId, setAdmWardId] = useState('');
  const [admBedNumber, setAdmBedNumber] = useState('');
  const [admDiagnosis, setAdmDiagnosis] = useState('');

  const [showPharmacyModal, setShowPharmacyModal] = useState(false);
  const [rxName, setRxName] = useState('');
  const [rxCategory, setRxCategory] = useState('Tablet');
  const [rxBatch, setRxBatch] = useState('');
  const [rxExpiry, setRxExpiry] = useState('');
  const [rxStock, setRxStock] = useState('50');
  const [rxReorder, setRxReorder] = useState('20');
  const [rxPrice, setRxPrice] = useState('10');

  const [showBillModal, setShowBillModal] = useState(false);
  const [billPatientMode, setBillPatientMode] = useState<'new' | 'existing'>('new');
  const [billPatientId, setBillPatientId] = useState('');
  const [billPatientName, setBillPatientName] = useState('');
  const [billAge, setBillAge] = useState('');
  const [billGender, setBillGender] = useState<'M' | 'F' | 'O'>('M');
  const [billType, setBillType] = useState<'OPD' | 'IPD' | 'Lab' | 'Pharmacy' | 'Other'>('OPD');
  const [billDesc, setBillDesc] = useState('');
  const [billAmount, setBillAmount] = useState('');
  const [billPaymentMode, setBillPaymentMode] = useState('Cash');
  const [billStatus, setBillStatus] = useState<'Paid' | 'Pending'>('Paid');

  const loadAll = useCallback(async (period: TrendPeriod = trendPeriod) => {
    setLoading(true);
    setError(null);
    try {
      const [dashRes, docRes, patRes, admRes, rxRes, billRes] = await Promise.all([
        apiRequest<HospitalDashboardPayload>(`/api/center/hospital/dashboard?period=${period}`),
        apiRequest<{ doctors: HospitalDoctor[] }>('/api/center/hospital/doctors').catch(() => ({ doctors: [] })),
        apiRequest<{ patients: HospitalPatient[] }>('/api/center/hospital/patients').catch(() => ({ patients: [] })),
        apiRequest<{ admissions: HospitalAdmission[] }>('/api/center/hospital/admissions').catch(() => ({ admissions: [] })),
        apiRequest<{ items: HospitalPharmacyItem[] }>('/api/center/hospital/pharmacy').catch(() => ({ items: [] })),
        apiRequest<{ bills: HospitalBill[] }>('/api/center/hospital/bills').catch(() => ({ bills: [] })),
      ]);
      setDashboard(dashRes);
      setDoctors(docRes.doctors ?? []);
      setPatients(patRes.patients ?? []);
      setAdmissions(admRes.admissions ?? []);
      setPharmacyItems(rxRes.items ?? []);
      setBills(billRes.bills ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load Hospital Management data.');
    } finally {
      setLoading(false);
    }
  }, [trendPeriod]);

  useEffect(() => {
    void loadAll(trendPeriod);
  }, [loadAll, trendPeriod]);

  useEffect(() => {
    setPage(1);
  }, [searchQuery, recordFilter]);

  const recentRecords = dashboard?.recentRecords ?? [];
  const wards = dashboard?.wards ?? [];

  const filteredRecords = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return recentRecords.filter((rec) => {
      if (recordFilter === 'opd' && rec.recordKind !== 'opd') return false;
      if (recordFilter === 'lab' && rec.recordKind !== 'lab') return false;
      if (recordFilter === 'emergency' && rec.category !== 'Emergency' && rec.priority !== 'Urgent') return false;
      if (recordFilter === 'pending' && ['Completed', 'Cancelled'].includes(rec.status)) return false;
      if (!q) return true;
      return (
        rec.patientName.toLowerCase().includes(q)
        || rec.patientCode.toLowerCase().includes(q)
        || rec.department.toLowerCase().includes(q)
        || rec.doctorName.toLowerCase().includes(q)
        || rec.serviceType.toLowerCase().includes(q)
        || rec.status.toLowerCase().includes(q)
      );
    });
  }, [recentRecords, recordFilter, searchQuery]);

  const totalPages = Math.max(1, Math.ceil(filteredRecords.length / PAGE_SIZE));
  const pagedRecords = useMemo(() => {
    const start = (page - 1) * PAGE_SIZE;
    return filteredRecords.slice(start, start + PAGE_SIZE);
  }, [filteredRecords, page]);

  const filteredDoctors = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return doctors;
    return doctors.filter(
      (d) =>
        d.fullName.toLowerCase().includes(q)
        || d.department.toLowerCase().includes(q)
        || d.doctorCode.toLowerCase().includes(q)
        || d.specialization.toLowerCase().includes(q),
    );
  }, [doctors, searchQuery]);

  const filteredPatients = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return patients;
    return patients.filter(
      (p) =>
        p.fullName.toLowerCase().includes(q)
        || p.patientCode.toLowerCase().includes(q)
        || p.phone.toLowerCase().includes(q)
        || p.bloodGroup.toLowerCase().includes(q),
    );
  }, [patients, searchQuery]);

  const handleAdjustWardBeds = async (ward: HospitalWard, delta: number) => {
    const nextOccupied = Math.max(0, Math.min(ward.totalBeds, ward.occupiedBeds + delta));
    if (nextOccupied === ward.occupiedBeds) return;
    setBusyKey(`ward-${ward.id}`);
    setError(null);
    try {
      await apiRequest(`/api/center/hospital/wards/${encodeURIComponent(ward.id)}`, {
        method: 'PATCH',
        body: JSON.stringify({ occupiedBeds: nextOccupied }),
      });
      await loadAll(trendPeriod);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update ward occupancy.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleCreateOpd = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusyKey('create-opd');
    setError(null);
    try {
      const payload =
        opdPatientMode === 'existing'
          ? {
              patientId: opdPatientId,
              doctorId: opdDoctorId || null,
              department: opdDepartment,
              visitCategory: opdCategory,
              serviceType: opdServiceType.trim() || 'OPD Consultation',
              notes: opdNotes.trim(),
            }
          : {
              patientName: opdPatientName.trim(),
              age: Number(opdAge),
              gender: opdGender,
              phone: opdPhone.trim(),
              doctorId: opdDoctorId || null,
              department: opdDepartment,
              visitCategory: opdCategory,
              serviceType: opdServiceType.trim() || 'OPD Consultation',
              notes: opdNotes.trim(),
            };
      await apiRequest('/api/center/hospital/opd', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      setShowOpdModal(false);
      setOpdPatientName('');
      setOpdAge('');
      setOpdPhone('');
      setOpdNotes('');
      setNotice('OPD registration saved.');
      await loadAll(trendPeriod);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save OPD registration.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleCreateDoctor = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusyKey('create-doctor');
    setError(null);
    try {
      await apiRequest('/api/center/hospital/doctors', {
        method: 'POST',
        body: JSON.stringify({
          fullName: docName.trim(),
          department: docDept.trim(),
          specialization: docSpec.trim(),
          assignment: docAssignment,
          dutyStatus: docDutyStatus,
          phone: docPhone.trim(),
        }),
      });
      setShowDoctorModal(false);
      setDocName('');
      setDocSpec('');
      setDocPhone('');
      setNotice('Doctor added to roster.');
      await loadAll(trendPeriod);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not add doctor.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleDoctorStatusToggle = async (doc: HospitalDoctor, dutyStatus: HospitalDoctor['dutyStatus']) => {
    setBusyKey(`doc-${doc.id}`);
    setError(null);
    try {
      await apiRequest(`/api/center/hospital/doctors/${encodeURIComponent(doc.id)}`, {
        method: 'PATCH',
        body: JSON.stringify({ dutyStatus }),
      });
      await loadAll(trendPeriod);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update doctor duty status.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleCreateWard = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusyKey('create-ward');
    setError(null);
    try {
      await apiRequest('/api/center/hospital/wards', {
        method: 'POST',
        body: JSON.stringify({
          wardName: wardName.trim(),
          wardType,
          totalBeds: Number(wardTotalBeds),
          occupiedBeds: Number(wardOccupiedBeds),
          notes: wardNotes.trim(),
        }),
      });
      setShowWardModal(false);
      setWardName('');
      setWardTotalBeds('20');
      setWardOccupiedBeds('0');
      setWardNotes('');
      setNotice('Ward created.');
      await loadAll(trendPeriod);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create ward.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleCreateLab = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusyKey('create-lab');
    setError(null);
    try {
      const payload =
        labPatientMode === 'existing'
          ? {
              patientId: labPatientId,
              doctorId: labDoctorId || null,
              department: labDepartment,
              testName: labTestName.trim(),
              labCategory,
              priority: labPriority,
            }
          : {
              patientName: labPatientName.trim(),
              age: Number(labAge),
              gender: labGender,
              phone: labPhone.trim(),
              doctorId: labDoctorId || null,
              department: labDepartment,
              testName: labTestName.trim(),
              labCategory,
              priority: labPriority,
            };
      await apiRequest('/api/center/hospital/labs', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      setShowLabModal(false);
      setLabPatientName('');
      setLabAge('');
      setLabPhone('');
      setLabTestName('');
      setNotice('Lab test order created.');
      await loadAll(trendPeriod);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create lab order.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleCreatePatient = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusyKey('create-patient');
    setError(null);
    try {
      await apiRequest('/api/center/hospital/patients', {
        method: 'POST',
        body: JSON.stringify({
          fullName: patName.trim(),
          age: Number(patAge),
          gender: patGender,
          phone: patPhone.trim(),
          bloodGroup: patBloodGroup.trim(),
          address: patAddress.trim(),
        }),
      });
      setShowPatientModal(false);
      setPatName('');
      setPatAge('');
      setPatPhone('');
      setPatBloodGroup('');
      setPatAddress('');
      setNotice('Patient registered.');
      await loadAll(trendPeriod);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not register patient.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleSaveRecordDetails = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedRecord) return;
    setBusyKey('update-record');
    setError(null);
    try {
      if (selectedRecord.recordKind === 'opd') {
        await apiRequest(`/api/center/hospital/opd/${encodeURIComponent(selectedRecord.id)}`, {
          method: 'PATCH',
          body: JSON.stringify({ status: detailStatus, notes: detailNotes.trim() }),
        });
      } else {
        await apiRequest(`/api/center/hospital/labs/${encodeURIComponent(selectedRecord.id)}`, {
          method: 'PATCH',
          body: JSON.stringify({ status: detailStatus, resultSummary: detailNotes.trim() }),
        });
      }
      setSelectedRecord(null);
      setNotice('Record updated.');
      await loadAll(trendPeriod);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update record.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleSoftDelete = async (endpoint: string, label: string) => {
    setBusyKey(`delete-${endpoint}`);
    setError(null);
    try {
      await apiRequest(endpoint, {
        method: 'PATCH',
        body: JSON.stringify({ removed: true }),
      });
      setNotice(`${label} archived.`);
      await loadAll(trendPeriod);
    } catch (err) {
      setError(err instanceof Error ? err.message : `Could not archive ${label.toLowerCase()}.`);
    } finally {
      setBusyKey(null);
    }
  };

  const handleCreateAdmission = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusyKey('create-admission');
    setError(null);
    try {
      const payload =
        admPatientMode === 'existing'
          ? {
              patientId: admPatientId,
              doctorId: admDoctorId || null,
              wardId: admWardId || null,
              bedNumber: admBedNumber.trim(),
              diagnosis: admDiagnosis.trim(),
            }
          : {
              patientName: admPatientName.trim(),
              age: Number(admAge),
              gender: admGender,
              phone: admPhone.trim(),
              doctorId: admDoctorId || null,
              wardId: admWardId || null,
              bedNumber: admBedNumber.trim(),
              diagnosis: admDiagnosis.trim(),
            };
      await apiRequest('/api/center/hospital/admissions', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      setShowAdmissionModal(false);
      setAdmPatientName('');
      setAdmAge('');
      setAdmPhone('');
      setAdmBedNumber('');
      setAdmDiagnosis('');
      setNotice('IPD patient admitted and ward bed updated.');
      await loadAll(trendPeriod);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not admit patient.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleDischargeAdmission = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!dischargeTarget) return;
    setBusyKey(`discharge-${dischargeTarget.id}`);
    setError(null);
    try {
      await apiRequest(`/api/center/hospital/admissions/${encodeURIComponent(dischargeTarget.id)}`, {
        method: 'PATCH',
        body: JSON.stringify({
          status: 'Discharged',
          dischargeSummary: dischargeSummaryText.trim(),
        }),
      });
      setDischargeTarget(null);
      setDischargeSummaryText('');
      setNotice('Patient discharged and ward bed released.');
      await loadAll(trendPeriod);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not discharge patient.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleCreatePharmacy = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusyKey('create-pharmacy');
    setError(null);
    try {
      await apiRequest('/api/center/hospital/pharmacy', {
        method: 'POST',
        body: JSON.stringify({
          medicineName: rxName.trim(),
          category: rxCategory.trim() || 'Tablet',
          batchNumber: rxBatch.trim(),
          expiryDate: rxExpiry.trim(),
          stockQty: Number(rxStock),
          reorderLevel: Number(rxReorder),
          unitPriceInr: Number(rxPrice),
        }),
      });
      setShowPharmacyModal(false);
      setRxName('');
      setRxBatch('');
      setRxExpiry('');
      setRxStock('50');
      setRxReorder('20');
      setRxPrice('10');
      setNotice('Medicine added to pharmacy inventory.');
      await loadAll(trendPeriod);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not add medicine.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleAdjustPharmacyStock = async (item: HospitalPharmacyItem, delta: number) => {
    const nextQty = Math.max(0, item.stockQty + delta);
    if (nextQty === item.stockQty) return;
    setBusyKey(`rx-${item.id}`);
    setError(null);
    try {
      await apiRequest(`/api/center/hospital/pharmacy/${encodeURIComponent(item.id)}`, {
        method: 'PATCH',
        body: JSON.stringify({ stockQty: nextQty }),
      });
      await loadAll(trendPeriod);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update medicine stock.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleCreateBill = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusyKey('create-bill');
    setError(null);
    try {
      const payload =
        billPatientMode === 'existing'
          ? {
              patientId: billPatientId,
              billType,
              description: billDesc.trim(),
              amountInr: Number(billAmount),
              paymentMode: billPaymentMode,
              status: billStatus,
            }
          : {
              patientName: billPatientName.trim(),
              age: Number(billAge),
              gender: billGender,
              billType,
              description: billDesc.trim(),
              amountInr: Number(billAmount),
              paymentMode: billPaymentMode,
              status: billStatus,
            };
      await apiRequest('/api/center/hospital/bills', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      setShowBillModal(false);
      setBillPatientName('');
      setBillAge('');
      setBillDesc('');
      setBillAmount('');
      setNotice('Hospital bill generated.');
      await loadAll(trendPeriod);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create hospital bill.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleMarkBillPaid = async (bill: HospitalBill) => {
    setBusyKey(`bill-${bill.id}`);
    setError(null);
    try {
      await apiRequest(`/api/center/hospital/bills/${encodeURIComponent(bill.id)}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: 'Paid' }),
      });
      setNotice(`Invoice ${bill.invoiceNumber} marked Paid.`);
      await loadAll(trendPeriod);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update bill status.');
    } finally {
      setBusyKey(null);
    }
  };

  // KPI derived values
  const opdKpi = dashboard?.kpis.opd;
  const docKpi = dashboard?.kpis.doctors;
  const wardKpi = dashboard?.kpis.wards;
  const labKpi = dashboard?.kpis.labs;

  const sparklineCoords = useMemo(() => {
    const vals = opdKpi?.sparkline ?? [0, 0, 0, 0, 0, 0, 0];
    const maxVal = Math.max(1, ...vals);
    return vals.map((v, idx) => ({
      x: 4 + (idx * 72) / Math.max(1, vals.length - 1),
      y: 28 - Math.round((v / maxVal) * 22),
    }));
  }, [opdKpi?.sparkline]);

  const trendPoints = dashboard?.opdTrend.points ?? [];
  const trendChart = useMemo(() => {
    const maxCount = Math.max(4, ...trendPoints.map((p) => p.count));
    const niceStep = Math.ceil(maxCount / 4);
    const yMax = niceStep * 4;
    const width = 560;
    const height = 210;
    const padLeft = 42;
    const padRight = 18;
    const padTop = 26;
    const padBottom = 30;
    const innerW = width - padLeft - padRight;
    const innerH = height - padTop - padBottom;

    const coords = trendPoints.map((p, idx) => {
      const x =
        trendPoints.length <= 1
          ? padLeft + innerW / 2
          : padLeft + (idx * innerW) / (trendPoints.length - 1);
      const y = padTop + innerH - (p.count / yMax) * innerH;
      return { ...p, x, y };
    });

    const peakIdx = coords.reduce((best, item, idx) => (item.count > (coords[best]?.count ?? -1) ? idx : best), 0);
    const activeIdx = hoveredTrendIdx !== null && coords[hoveredTrendIdx] ? hoveredTrendIdx : peakIdx;
    const linePath = buildSmoothPath(coords);
    const areaPath =
      coords.length > 0
        ? `${linePath} L ${coords[coords.length - 1].x} ${padTop + innerH} L ${coords[0].x} ${padTop + innerH} Z`
        : '';

    const yTicks = [0, 1, 2, 3, 4].map((i) => ({
      value: i * niceStep,
      y: padTop + innerH - (i / 4) * innerH,
    }));

    return { width, height, padLeft, padRight, padTop, padBottom, innerH, coords, activeIdx, linePath, areaPath, yTicks };
  }, [trendPoints, hoveredTrendIdx]);

  const openDetailsModal = (rec: HospitalActivityRecord) => {
    setSelectedRecord(rec);
    setDetailStatus(rec.status);
    setDetailNotes(rec.notes);
  };

  return (
    <section id="institute-overview" className="scroll-mt-28 rounded-3xl bg-[#F7F7FC] p-3 sm:p-5 space-y-5">
      {/* 1. Top Utility Header Strip (matching image1.png) */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#E8E6F5] bg-white px-4 py-3 shadow-2xs">
        <div className="flex flex-wrap items-center gap-2.5 min-w-0">
          <span className="inline-flex items-center gap-2 text-xs font-black uppercase tracking-[0.14em] text-[#4C1D95]">
            <Building2 className="h-4 w-4 text-[#6D28D9]" />
            HOSPITAL MANAGEMENT SYSTEM • ET-003
          </span>
          <span className="hidden h-4 w-px bg-[#E8E6F5] sm:inline-block" />
          <span className="truncate text-xs font-bold text-slate-600">
            {instituteName}{instituteCode ? ` (${instituteCode})` : ''}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-xl border border-[#E8E6F5] bg-[#FAF9FE] px-3 py-1.5 text-xs font-bold text-slate-700">
            <Calendar className="h-3.5 w-3.5 text-[#6D28D9]" />
            Today: {formatIstDateDisplay(dashboard?.todayIst)}
          </span>
          <button
            type="button"
            onClick={() => void loadAll(trendPeriod)}
            disabled={loading}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[#E8E6F5] bg-white px-3 py-1.5 text-xs font-bold text-slate-700 transition hover:bg-[#FAF9FE] disabled:opacity-60"
          >
            <RefreshCw className={`h-3.5 w-3.5 text-[#6D28D9] ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
          <button
            type="button"
            onClick={onOpenWallet}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[#E8E6F5] bg-white px-3 py-1.5 text-xs font-bold text-slate-700 transition hover:bg-[#FAF9FE]"
          >
            Billing
          </button>
          <button
            type="button"
            onClick={() => onNavigateSection('institute-reports')}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[#E8E6F5] bg-white px-3 py-1.5 text-xs font-bold text-slate-700 transition hover:bg-[#FAF9FE]"
          >
            Reports
          </button>
        </div>
      </div>

      {/* 2. Page Heading + Global Search + Primary CTA */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="text-2xl font-black tracking-tight text-[#1E103C] sm:text-3xl">
            Hospital Dashboard
          </h2>
          <p className="mt-1 text-sm font-medium text-slate-500">
            Real-time overview of OPD patients, doctors on duty, ward occupancy, and lab operations.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5 w-full sm:w-auto">
          <label className="relative flex-1 sm:w-72">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <span className="sr-only">Search patients, doctors, labs, or reports</span>
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search patients, doctors, labs, or reports..."
              className="w-full rounded-xl border border-[#E2DFF2] bg-white py-2.5 pl-10 pr-3.5 text-sm text-slate-800 placeholder:text-slate-400 shadow-2xs outline-none transition focus:border-[#7C3AED] focus:ring-2 focus:ring-[#7C3AED]/15"
            />
          </label>
          <button
            type="button"
            onClick={() => {
              setOpdPatientMode(patients.length > 0 ? 'new' : 'new');
              setShowOpdModal(true);
            }}
            className="inline-flex cursor-pointer items-center gap-2 whitespace-nowrap rounded-xl bg-gradient-to-r from-[#6D28D9] to-[#7C3AED] px-4 py-2.5 text-sm font-bold text-white shadow-sm transition hover:brightness-110"
          >
            <Plus className="h-4 w-4" />
            New OPD Registration
          </button>
        </div>
      </div>

      {/* 3. Inline Clinical View Switcher (Dashboard | OPD | IPD | Doctors | Wards | Labs | Pharmacy | Billing | Patients) */}
      <div className="flex flex-wrap items-center gap-1.5 rounded-2xl border border-[#E8E6F5] bg-white p-1.5 shadow-2xs">
        {([
          { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
          { id: 'opd', label: 'OPD', icon: HeartPulse },
          { id: 'ipd', label: `IPD & Discharge (${admissions.filter((a) => a.status === 'Admitted').length})`, icon: ClipboardCheck },
          { id: 'doctors', label: 'Doctors', icon: Stethoscope },
          { id: 'wards', label: 'Wards', icon: BedDouble },
          { id: 'labs', label: 'Labs', icon: FlaskConical },
          { id: 'pharmacy', label: `Pharmacy${pharmacyItems.some((i) => i.lowStock) ? ' • Low' : ''}`, icon: Pill },
          { id: 'billing', label: 'Billing & PDF', icon: Receipt },
          { id: 'patients', label: 'Patients', icon: Users },
        ] as Array<{ id: HospitalViewTab; label: string; icon: React.ComponentType<{ className?: string }> }>).map((tabItem) => {
          const TabIcon = tabItem.icon;
          const active = activeView === tabItem.id;
          return (
            <button
              key={tabItem.id}
              type="button"
              onClick={() => setActiveView(tabItem.id)}
              className={`inline-flex cursor-pointer items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-extrabold transition ${
                active
                  ? 'bg-[#6D28D9] text-white shadow-xs'
                  : 'text-slate-600 hover:bg-[#F5F3FF] hover:text-[#4C1D95]'
              }`}
            >
              <TabIcon className="h-3.5 w-3.5" />
              {tabItem.label}
            </button>
          );
        })}
      </div>

      {notice && (
        <div role="status" className="flex items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-bold text-emerald-800">
          <span>{notice}</span>
          <button type="button" onClick={() => setNotice(null)} aria-label="Dismiss" className="cursor-pointer font-black">×</button>
        </div>
      )}
      {error && (
        <div role="alert" className="flex items-center justify-between gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-bold text-rose-800">
          <span className="flex items-center gap-2"><AlertCircle className="h-4 w-4 shrink-0" /> {error}</span>
          <button type="button" onClick={() => setError(null)} aria-label="Dismiss" className="cursor-pointer font-black">×</button>
        </div>
      )}

      {/* ═══════════════════════════════════════════════════════════════════════
          PRIMARY DASHBOARD VIEW (matching image1.png)
          ═══════════════════════════════════════════════════════════════════════ */}
      {activeView === 'dashboard' && (
        <>
          {/* 4 KPI Stat Cards */}
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {/* Card 1: Today's OPD Patients */}
            <article className="flex flex-col justify-between rounded-2xl border border-[#E8E6F5] bg-white p-5 shadow-2xs transition hover:border-[#D8D3F2] hover:shadow-sm">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-slate-500">OPD</span>
                  <span className="rounded-full bg-[#F3EFFE] px-2.5 py-0.5 font-mono text-[10px] font-extrabold text-[#6D28D9]">
                    ET-003-OPD
                  </span>
                </div>
                <h3 className="mt-1 text-sm font-extrabold text-[#1E103C]">Today&apos;s OPD Patients</h3>
                <div className="mt-3 flex items-end justify-between gap-3">
                  <div>
                    <p className="text-3xl font-black tabular-nums tracking-tight text-[#1E103C]">
                      {loading && !dashboard ? '—' : (opdKpi?.todayCount ?? 0).toLocaleString('en-IN')}
                    </p>
                    <p className="mt-1 text-xs font-semibold text-slate-500">
                      {opdKpi?.deltaPercent !== null && opdKpi?.deltaPercent !== undefined ? (
                        <>
                          <span className={opdKpi.deltaPercent >= 0 ? 'font-extrabold text-emerald-600' : 'font-extrabold text-rose-600'}>
                            {opdKpi.deltaPercent >= 0 ? `+${opdKpi.deltaPercent}%` : `${opdKpi.deltaPercent}%`}
                          </span>{' '}
                          from yesterday
                        </>
                      ) : (opdKpi?.todayCount ?? 0) > 0 ? (
                        <span className="font-semibold text-emerald-600">Active today • 0 yesterday</span>
                      ) : (
                        <span>No OPD visits logged today</span>
                      )}
                    </p>
                  </div>
                  <svg viewBox="0 0 80 32" className="h-9 w-20 shrink-0" aria-hidden="true">
                    <path
                      d={buildSmoothPath(sparklineCoords)}
                      fill="none"
                      stroke="#7C3AED"
                      strokeWidth="2.5"
                      strokeLinecap="round"
                    />
                  </svg>
                </div>
              </div>
              <div className="mt-4 border-t border-[#F1EFFA] pt-3 text-xs font-semibold text-slate-500">
                {opdKpi?.generalCount ?? 0} General • {opdKpi?.specialtyCount ?? 0} Specialty
              </div>
            </article>

            {/* Card 2: Active Doctors */}
            <article className="flex flex-col justify-between rounded-2xl border border-[#E8E6F5] bg-white p-5 shadow-2xs transition hover:border-[#D8D3F2] hover:shadow-sm">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-slate-500">Doctors</span>
                  <span className="rounded-full bg-[#F3EFFE] px-2.5 py-0.5 font-mono text-[10px] font-extrabold text-[#6D28D9]">
                    ET-003-DOC
                  </span>
                </div>
                <h3 className="mt-1 text-sm font-extrabold text-[#1E103C]">Active Doctors</h3>
                <div className="mt-3 flex items-end justify-between gap-3">
                  <div>
                    <p className="text-3xl font-black tabular-nums tracking-tight text-[#1E103C]">
                      {loading && !dashboard ? '—' : (docKpi?.activeCount ?? 0).toLocaleString('en-IN')}
                    </p>
                    <p className="mt-1 text-xs font-semibold text-slate-500">
                      {docKpi?.onDutyCount ?? 0} On duty • {docKpi?.onCallCount ?? 0} on call
                    </p>
                  </div>
                  {docKpi && docKpi.avatars.length > 0 ? (
                    <div className="flex items-center -space-x-2">
                      {docKpi.avatars.slice(0, 4).map((av, idx) => (
                        <span
                          key={av.id}
                          title={`${av.fullName} (${av.department})`}
                          className={`grid h-7 w-7 place-items-center rounded-full border-2 border-white text-[10px] font-black shadow-2xs ${AVATAR_TONES[idx % AVATAR_TONES.length]}`}
                        >
                          {av.initials}
                        </span>
                      ))}
                      {docKpi.activeCount > 4 && (
                        <span className="grid h-7 w-7 place-items-center rounded-full border-2 border-white bg-[#EDE9FE] text-[10px] font-extrabold text-[#5B21B6]">
                          +{docKpi.activeCount - 4}
                        </span>
                      )}
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setShowDoctorModal(true)}
                      className="cursor-pointer rounded-lg bg-[#F3EFFE] px-2.5 py-1 text-[11px] font-extrabold text-[#6D28D9] hover:bg-[#E9E1FD]"
                    >
                      + Add Doctor
                    </button>
                  )}
                </div>
              </div>
              <div className="mt-4 border-t border-[#F1EFFA] pt-3 text-xs font-semibold text-slate-500">
                {docKpi?.opdCount ?? 0} OPD • {docKpi?.wardsErCount ?? 0} Wards &amp; ER
              </div>
            </article>

            {/* Card 3: Ward Occupancy */}
            <article className="flex flex-col justify-between rounded-2xl border border-[#E8E6F5] bg-white p-5 shadow-2xs transition hover:border-[#D8D3F2] hover:shadow-sm">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-slate-500">Wards</span>
                  <span className="rounded-full bg-[#F3EFFE] px-2.5 py-0.5 font-mono text-[10px] font-extrabold text-[#6D28D9]">
                    ET-003-WRD
                  </span>
                </div>
                <h3 className="mt-1 text-sm font-extrabold text-[#1E103C]">Ward Occupancy</h3>
                <p className="mt-3 text-3xl font-black tabular-nums tracking-tight text-[#1E103C]">
                  {loading && !dashboard ? '—' : `${wardKpi?.occupancyPercent ?? 0}%`}
                </p>
                <p className="mt-1 text-xs font-semibold text-slate-500">
                  {wardKpi?.occupiedBeds ?? 0} / {wardKpi?.totalBeds ?? 0} Beds Occupied
                </p>
                <div className="mt-2.5 h-2 w-full overflow-hidden rounded-full bg-[#EFEBF9]">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-[#6D28D9] to-[#A78BFA] transition-all"
                    style={{ width: `${Math.min(100, Math.max(0, wardKpi?.occupancyPercent ?? 0))}%` }}
                  />
                </div>
              </div>
              <div className="mt-4 border-t border-[#F1EFFA] pt-3 text-xs font-semibold text-slate-500">
                {wardKpi?.icuOccupied ?? 0} ICU • {wardKpi?.generalOccupied ?? 0} General
              </div>
            </article>

            {/* Card 4: Pending Lab Reports */}
            <article className="flex flex-col justify-between rounded-2xl border border-[#E8E6F5] bg-white p-5 shadow-2xs transition hover:border-[#D8D3F2] hover:shadow-sm">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-slate-500">Labs</span>
                  <span className="rounded-full bg-[#F3EFFE] px-2.5 py-0.5 font-mono text-[10px] font-extrabold text-[#6D28D9]">
                    ET-003-LAB
                  </span>
                </div>
                <h3 className="mt-1 text-sm font-extrabold text-[#1E103C]">Pending Lab Reports</h3>
                <div className="mt-3 flex items-end justify-between gap-2">
                  <div>
                    <p className="text-3xl font-black tabular-nums tracking-tight text-[#1E103C]">
                      {loading && !dashboard ? '—' : (labKpi?.pendingCount ?? 0).toLocaleString('en-IN')}
                    </p>
                    <p className="mt-1 text-xs font-semibold text-slate-500">
                      <span className={(labKpi?.urgentCount ?? 0) > 0 ? 'font-extrabold text-rose-600' : 'text-slate-600'}>
                        {labKpi?.urgentCount ?? 0}
                      </span>{' '}
                      Urgent priority
                    </p>
                  </div>
                  <span
                    className={`rounded-lg border px-2.5 py-1 text-[11px] font-extrabold ${
                      (labKpi?.pendingCount ?? 0) > 0
                        ? 'border-amber-200 bg-amber-50 text-amber-800'
                        : 'border-emerald-200 bg-emerald-50 text-emerald-700'
                    }`}
                  >
                    {(labKpi?.pendingCount ?? 0) > 0 ? 'Pending Review' : 'All Clear'}
                  </span>
                </div>
              </div>
              <div className="mt-4 border-t border-[#F1EFFA] pt-3 text-xs font-semibold text-slate-500">
                {labKpi?.bloodCount ?? 0} Blood • {labKpi?.imagingCount ?? 0} Imaging
              </div>
            </article>
          </div>

          {/* Middle 2-Column Row: OPD Patient Trend + Ward Bed Availability */}
          <div className="grid gap-5 lg:grid-cols-12">
            {/* Left: OPD Patient Trend */}
            <section className="rounded-2xl border border-[#E8E6F5] bg-white p-5 shadow-2xs lg:col-span-7">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h3 className="text-base font-extrabold text-[#1E103C]">OPD Patient Trend</h3>
                <div className="inline-flex rounded-xl border border-[#E8E6F5] bg-[#FAF9FE] p-1">
                  {([
                    { id: '7d', label: '7 Days' },
                    { id: '30d', label: '30 Days' },
                    { id: '6m', label: '6 Months' },
                  ] as Array<{ id: TrendPeriod; label: string }>).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => {
                        setHoveredTrendIdx(null);
                        setTrendPeriod(opt.id);
                      }}
                      className={`cursor-pointer rounded-lg px-3 py-1 text-xs font-bold transition ${
                        trendPeriod === opt.id
                          ? 'bg-white text-[#4C1D95] shadow-2xs'
                          : 'text-slate-500 hover:text-slate-800'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="mt-4">
                {dashboard?.opdTrend.hasData && trendChart.coords.length > 0 ? (
                  <div className="relative">
                    <svg
                      viewBox={`0 0 ${trendChart.width} ${trendChart.height}`}
                      className="h-56 w-full overflow-visible"
                      role="img"
                      aria-label="OPD Patient Trend"
                    >
                      <defs>
                        <linearGradient id="hospitalOpdGradient" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stopColor="#7C3AED" stopOpacity="0.28" />
                          <stop offset="100%" stopColor="#7C3AED" stopOpacity="0.01" />
                        </linearGradient>
                      </defs>

                      {/* Horizontal dashed gridlines & Y ticks */}
                      {trendChart.yTicks.map((tick) => (
                        <g key={tick.value}>
                          <line
                            x1={trendChart.padLeft}
                            y1={tick.y}
                            x2={trendChart.width - trendChart.padRight}
                            y2={tick.y}
                            stroke="#ECE9F8"
                            strokeDasharray="3 3"
                          />
                          <text
                            x={trendChart.padLeft - 8}
                            y={tick.y + 4}
                            textAnchor="end"
                            fontSize="10"
                            fontWeight="600"
                            fill="#64748B"
                          >
                            {tick.value}
                          </text>
                        </g>
                      ))}

                      {/* Area fill + smooth line */}
                      <path d={trendChart.areaPath} fill="url(#hospitalOpdGradient)" />
                      <path
                        d={trendChart.linePath}
                        fill="none"
                        stroke="#7C3AED"
                        strokeWidth="2.8"
                        strokeLinecap="round"
                      />

                      {/* Active vertical guide & tooltip */}
                      {trendChart.coords[trendChart.activeIdx] && (() => {
                        const pt = trendChart.coords[trendChart.activeIdx];
                        const boxW = 148;
                        const boxX = Math.min(
                          Math.max(trendChart.padLeft, pt.x - boxW / 2),
                          trendChart.width - trendChart.padRight - boxW,
                        );
                        const boxY = Math.max(4, pt.y - 38);
                        return (
                          <g>
                            <line
                              x1={pt.x}
                              y1={pt.y}
                              x2={pt.x}
                              y2={trendChart.padTop + trendChart.innerH}
                              stroke="#C4B5FD"
                              strokeDasharray="3 3"
                            />
                            <circle cx={pt.x} cy={pt.y} r="5.5" fill="#6D28D9" stroke="#ffffff" strokeWidth="2.5" />
                            <rect
                              x={boxX}
                              y={boxY}
                              width={boxW}
                              height="26"
                              rx="8"
                              fill="#ffffff"
                              stroke="#E2DFF2"
                              strokeWidth="1"
                            />
                            <text
                              x={boxX + boxW / 2}
                              y={boxY + 16.5}
                              textAnchor="middle"
                              fontSize="10.5"
                              fontWeight="800"
                              fill="#1E103C"
                            >
                              {pt.label}: {pt.count} {pt.count === 1 ? 'Patient' : 'Patients'}
                            </text>
                          </g>
                        );
                      })()}

                      {/* Interactive hover zones & X-axis labels */}
                      {trendChart.coords.map((pt, idx) => {
                        const showLabel =
                          trendChart.coords.length <= 8
                          || idx === 0
                          || idx === trendChart.coords.length - 1
                          || idx % 5 === 0;
                        return (
                          <g
                            key={pt.key}
                            onMouseEnter={() => setHoveredTrendIdx(idx)}
                            onMouseLeave={() => setHoveredTrendIdx(null)}
                            className="cursor-pointer"
                          >
                            <circle cx={pt.x} cy={pt.y} r="10" fill="transparent" />
                            {showLabel && (
                              <text
                                x={pt.x}
                                y={trendChart.height - 6}
                                textAnchor="middle"
                                fontSize="10.5"
                                fontWeight="600"
                                fill="#64748B"
                              >
                                {pt.label}
                              </text>
                            )}
                          </g>
                        );
                      })}
                    </svg>
                  </div>
                ) : (
                  <div className="flex h-56 flex-col items-center justify-center rounded-2xl border border-dashed border-[#DDD6FE] bg-[#FAF9FE] px-6 text-center">
                    <Activity className="h-8 w-8 text-[#7C3AED]/70" />
                    <p className="mt-2.5 text-sm font-extrabold text-[#1E103C]">No OPD visits recorded in this period</p>
                    <p className="mt-1 max-w-sm text-xs text-slate-500">
                      Register your first OPD patient to populate the real-time patient trend graph.
                    </p>
                    <button
                      type="button"
                      onClick={() => setShowOpdModal(true)}
                      className="mt-3 inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-[#6D28D9] px-3.5 py-2 text-xs font-bold text-white hover:bg-[#5B21B6]"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      Register First OPD Patient
                    </button>
                  </div>
                )}
              </div>
            </section>

            {/* Right: Ward Bed Availability */}
            <section className="rounded-2xl border border-[#E8E6F5] bg-white p-5 shadow-2xs lg:col-span-5">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-base font-extrabold text-[#1E103C]">Ward Bed Availability</h3>
                <button
                  type="button"
                  onClick={() => setShowWardModal(true)}
                  className="inline-flex cursor-pointer items-center gap-1 rounded-lg bg-[#F3EFFE] px-2.5 py-1 text-xs font-extrabold text-[#6D28D9] hover:bg-[#E9E1FD]"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Add Ward
                </button>
              </div>

              {wards.length > 0 ? (
                <div className="mt-4 space-y-4">
                  {wards.slice(0, 6).map((ward) => (
                    <div key={ward.id} className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="truncate font-bold text-[#1E103C]">{ward.wardName}</span>
                        <div className="flex items-center gap-2 shrink-0">
                          <span className="font-semibold tabular-nums text-slate-600">
                            {ward.occupiedBeds} / {ward.totalBeds} Beds
                          </span>
                          <div className="inline-flex items-center rounded-lg border border-[#E8E6F5] bg-[#FAF9FE]">
                            <button
                              type="button"
                              aria-label={`Decrease occupied beds in ${ward.wardName}`}
                              disabled={busyKey === `ward-${ward.id}` || ward.occupiedBeds <= 0}
                              onClick={() => void handleAdjustWardBeds(ward, -1)}
                              className="cursor-pointer p-1 text-slate-600 hover:text-[#6D28D9] disabled:opacity-40"
                            >
                              <Minus className="h-3 w-3" />
                            </button>
                            <button
                              type="button"
                              aria-label={`Increase occupied beds in ${ward.wardName}`}
                              disabled={busyKey === `ward-${ward.id}` || ward.occupiedBeds >= ward.totalBeds}
                              onClick={() => void handleAdjustWardBeds(ward, 1)}
                              className="cursor-pointer border-l border-[#E8E6F5] p-1 text-slate-600 hover:text-[#6D28D9] disabled:opacity-40"
                            >
                              <Plus className="h-3 w-3" />
                            </button>
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-3">
                        <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-[#EFEBF9]">
                          <div
                            className="h-full rounded-full bg-gradient-to-r from-[#6D28D9] to-[#A78BFA] transition-all"
                            style={{ width: `${ward.occupancyPercent}%` }}
                          />
                        </div>
                        <span className="w-9 text-right text-xs font-extrabold tabular-nums text-[#1E103C]">
                          {ward.occupancyPercent}%
                        </span>
                        <span
                          className={`w-16 rounded-full border px-2 py-0.5 text-center text-[10px] font-extrabold ${wardStatusBadge(ward.status)}`}
                        >
                          {ward.status}
                        </span>
                      </div>
                    </div>
                  ))}
                  {wards.length > 6 && (
                    <button
                      type="button"
                      onClick={() => setActiveView('wards')}
                      className="cursor-pointer text-xs font-extrabold text-[#6D28D9] hover:underline"
                    >
                      View all {wards.length} wards →
                    </button>
                  )}
                </div>
              ) : (
                <div className="mt-4 flex h-48 flex-col items-center justify-center rounded-2xl border border-dashed border-[#DDD6FE] bg-[#FAF9FE] px-5 text-center">
                  <BedDouble className="h-8 w-8 text-[#7C3AED]/70" />
                  <p className="mt-2 text-sm font-extrabold text-[#1E103C]">No wards configured yet</p>
                  <p className="mt-1 text-xs text-slate-500">
                    Add ICU, General, Emergency, Pediatric, or Maternity wards to monitor live bed availability.
                  </p>
                  <button
                    type="button"
                    onClick={() => setShowWardModal(true)}
                    className="mt-3 inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-[#6D28D9] px-3.5 py-2 text-xs font-bold text-white hover:bg-[#5B21B6]"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Add First Ward
                  </button>
                </div>
              )}
            </section>
          </div>

          {/* Bottom Full-Width Table: Recent Appointments & Lab Tests */}
          <section className="overflow-hidden rounded-2xl border border-[#E8E6F5] bg-white shadow-2xs">
            <div className="flex flex-wrap items-center justify-between gap-3 px-5 pt-5">
              <h3 className="text-base font-extrabold text-[#1E103C]">Recent Appointments &amp; Lab Tests</h3>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowLabModal(true)}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[#DDD6FE] bg-[#FAF9FE] px-3 py-1.5 text-xs font-extrabold text-[#6D28D9] hover:bg-[#F3EFFE]"
                >
                  <FlaskConical className="h-3.5 w-3.5" />
                  + Order Lab Test
                </button>
              </div>
            </div>

            {/* Filter Tabs */}
            <div className="mt-3 flex flex-wrap items-center gap-5 border-b border-[#EFEBF9] px-5">
              {([
                { id: 'all', label: `All (${recentRecords.length})` },
                { id: 'opd', label: 'OPD Appointments' },
                { id: 'lab', label: 'Lab Tests' },
                { id: 'emergency', label: 'Emergency' },
                { id: 'pending', label: 'Pending' },
              ] as Array<{ id: RecordFilterTab; label: string }>).map((ft) => {
                const active = recordFilter === ft.id;
                return (
                  <button
                    key={ft.id}
                    type="button"
                    onClick={() => setRecordFilter(ft.id)}
                    className={`cursor-pointer border-b-2 pb-3 text-xs font-extrabold transition ${
                      active
                        ? 'border-[#6D28D9] text-[#6D28D9]'
                        : 'border-transparent text-slate-500 hover:text-slate-800'
                    }`}
                  >
                    {ft.label}
                  </button>
                );
              })}
            </div>

            {/* Table */}
            {pagedRecords.length > 0 ? (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[780px] text-left text-sm">
                  <thead className="bg-[#FAF9FE] text-xs font-bold text-slate-600">
                    <tr>
                      <th className="px-5 py-3">Patient Name &amp; ID</th>
                      <th className="px-4 py-3">Age / Gender</th>
                      <th className="px-4 py-3">Department / Doctor</th>
                      <th className="px-4 py-3">Service Type</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3">Time / Date</th>
                      <th className="px-5 py-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F1EFFA]">
                    {pagedRecords.map((rec) => (
                      <tr key={`${rec.recordKind}-${rec.id}`} className="transition hover:bg-[#FAF9FE]/70">
                        <td className="px-5 py-3.5 font-semibold text-[#1E103C]">
                          {rec.patientName} <span className="font-mono text-xs text-slate-500">• ID: {rec.patientCode}</span>
                        </td>
                        <td className="px-4 py-3.5 text-slate-600 tabular-nums">
                          {rec.age} {rec.gender}
                        </td>
                        <td className="px-4 py-3.5 text-slate-700">
                          {rec.department} <span className="text-slate-400">•</span> {rec.doctorName}
                        </td>
                        <td className="px-4 py-3.5 text-slate-700">
                          {rec.serviceType}
                          {rec.priority === 'Urgent' && (
                            <span className="ml-2 rounded-full bg-rose-50 px-2 py-0.5 text-[10px] font-extrabold text-rose-700">
                              Urgent
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-3.5">
                          <span className={`inline-flex rounded-full border px-2.5 py-0.5 text-xs font-bold ${statusPillClasses(rec.status)}`}>
                            {rec.status}
                          </span>
                        </td>
                        <td className="px-4 py-3.5 text-xs font-semibold text-slate-500 whitespace-nowrap">
                          {formatRecordTimeIst(rec.occurredAt, dashboard?.todayIst ?? '')}
                        </td>
                        <td className="px-5 py-3.5 text-right whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => openDetailsModal(rec)}
                            className="inline-flex cursor-pointer items-center gap-1 text-xs font-extrabold text-[#6D28D9] hover:underline"
                          >
                            <ExternalLink className="h-3.5 w-3.5" />
                            View Details
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="px-6 py-10 text-center">
                <p className="text-sm font-extrabold text-[#1E103C]">No appointments or lab records match this view</p>
                <p className="mt-1 text-xs text-slate-500">
                  Register an OPD visit or create a lab test order to see live clinical activity here.
                </p>
              </div>
            )}

            {/* Pagination Footer */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#F1EFFA] px-5 py-3 text-xs text-slate-500">
              <span>
                {filteredRecords.length === 0
                  ? 'Showing 0 records'
                  : `Showing ${(page - 1) * PAGE_SIZE + 1}–${Math.min(page * PAGE_SIZE, filteredRecords.length)} of ${filteredRecords.length} records`}
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  aria-label="Previous page"
                  className="cursor-pointer rounded-lg border border-[#E8E6F5] bg-white p-1.5 text-slate-600 hover:bg-[#FAF9FE] disabled:opacity-40"
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                </button>
                <span className="rounded-lg border border-[#6D28D9] bg-[#F3EFFE] px-2.5 py-1 font-extrabold text-[#6D28D9]">
                  {page} / {totalPages}
                </span>
                <button
                  type="button"
                  disabled={page >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  aria-label="Next page"
                  className="cursor-pointer rounded-lg border border-[#E8E6F5] bg-white p-1.5 text-slate-600 hover:bg-[#FAF9FE] disabled:opacity-40"
                >
                  <ChevronRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          </section>
        </>
      )}

      {/* ═══════════════════════════════════════════════════════════════════════
          OPERATIONAL SUB-VIEWS: OPD | DOCTORS | WARDS | LABS | PATIENTS
          ═══════════════════════════════════════════════════════════════════════ */}
      {activeView === 'opd' && (
        <section className="rounded-2xl border border-[#E8E6F5] bg-white p-5 shadow-2xs space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-lg font-extrabold text-[#1E103C]">OPD Registrations &amp; Queue</h3>
              <p className="text-xs text-slate-500">Manage outpatient consultations, follow-ups, and emergency walk-ins.</p>
            </div>
            <button
              type="button"
              onClick={() => setShowOpdModal(true)}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-[#6D28D9] px-4 py-2 text-xs font-bold text-white hover:bg-[#5B21B6]"
            >
              <Plus className="h-4 w-4" /> New OPD Registration
            </button>
          </div>
          {recentRecords.filter((r) => r.recordKind === 'opd').length > 0 ? (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[720px] text-left text-sm">
                <thead className="bg-[#FAF9FE] text-xs font-bold text-slate-600">
                  <tr>
                    <th className="px-4 py-3">Patient</th>
                    <th className="px-4 py-3">Department / Doctor</th>
                    <th className="px-4 py-3">Category</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3">Time</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F1EFFA]">
                  {recentRecords.filter((r) => r.recordKind === 'opd').map((rec) => (
                    <tr key={rec.id}>
                      <td className="px-4 py-3 font-semibold text-[#1E103C]">
                        {rec.patientName} <span className="font-mono text-xs text-slate-500">({rec.patientCode})</span>
                      </td>
                      <td className="px-4 py-3 text-slate-700">{rec.department} • {rec.doctorName}</td>
                      <td className="px-4 py-3 text-xs font-bold text-slate-600">{rec.category}</td>
                      <td className="px-4 py-3">
                        <span className={`inline-flex rounded-full border px-2.5 py-0.5 text-xs font-bold ${statusPillClasses(rec.status)}`}>
                          {rec.status}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-500">{formatRecordTimeIst(rec.occurredAt, dashboard?.todayIst ?? '')}</td>
                      <td className="px-4 py-3 text-right space-x-3">
                        <button type="button" onClick={() => openDetailsModal(rec)} className="cursor-pointer text-xs font-extrabold text-[#6D28D9] hover:underline">
                          Update
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleSoftDelete(`/api/center/hospital/opd/${encodeURIComponent(rec.id)}`, 'OPD visit')}
                          className="cursor-pointer text-xs font-bold text-rose-600 hover:underline"
                        >
                          Archive
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="rounded-xl border border-dashed border-[#DDD6FE] bg-[#FAF9FE] p-6 text-center text-xs text-slate-600">
              No OPD visits recorded yet. Click <strong>New OPD Registration</strong> to register a patient.
            </p>
          )}
        </section>
      )}

      {activeView === 'doctors' && (
        <section className="rounded-2xl border border-[#E8E6F5] bg-white p-5 shadow-2xs space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-lg font-extrabold text-[#1E103C]">Doctors Roster ({filteredDoctors.length})</h3>
              <p className="text-xs text-slate-500">Manage on-duty, on-call, and off-duty clinical specialists.</p>
            </div>
            <button
              type="button"
              onClick={() => setShowDoctorModal(true)}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-[#6D28D9] px-4 py-2 text-xs font-bold text-white hover:bg-[#5B21B6]"
            >
              <Plus className="h-4 w-4" /> Add Doctor
            </button>
          </div>
          {filteredDoctors.length > 0 ? (
            <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
              {filteredDoctors.map((doc) => (
                <article key={doc.id} className="rounded-2xl border border-[#E8E6F5] bg-[#FAF9FE]/60 p-4 space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="font-extrabold text-[#1E103C]">{doc.fullName}</p>
                      <p className="text-xs text-slate-600">{doc.department}{doc.specialization ? ` • ${doc.specialization}` : ''}</p>
                      <p className="mt-0.5 font-mono text-[11px] text-slate-500">{doc.doctorCode} • {doc.assignment}</p>
                    </div>
                    <button
                      type="button"
                      aria-label={`Archive ${doc.fullName}`}
                      onClick={() => void handleSoftDelete(`/api/center/hospital/doctors/${encodeURIComponent(doc.id)}`, 'Doctor')}
                      className="cursor-pointer rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  <div className="flex items-center gap-1.5">
                    {(['on_duty', 'on_call', 'off_duty'] as const).map((st) => (
                      <button
                        key={st}
                        type="button"
                        disabled={busyKey === `doc-${doc.id}`}
                        onClick={() => void handleDoctorStatusToggle(doc, st)}
                        className={`flex-1 cursor-pointer rounded-lg px-2 py-1 text-[11px] font-bold transition ${
                          doc.dutyStatus === st
                            ? st === 'on_duty'
                              ? 'bg-emerald-600 text-white'
                              : st === 'on_call'
                                ? 'bg-amber-500 text-white'
                                : 'bg-slate-600 text-white'
                            : 'border border-[#E8E6F5] bg-white text-slate-600 hover:bg-slate-50'
                        }`}
                      >
                        {st === 'on_duty' ? 'On Duty' : st === 'on_call' ? 'On Call' : 'Off Duty'}
                      </button>
                    ))}
                  </div>
                </article>
              ))}
            </div>
          ) : (
            <p className="rounded-xl border border-dashed border-[#DDD6FE] bg-[#FAF9FE] p-6 text-center text-xs text-slate-600">
              No doctors added yet. Click <strong>Add Doctor</strong> to build your hospital roster.
            </p>
          )}
        </section>
      )}

      {activeView === 'wards' && (
        <section className="rounded-2xl border border-[#E8E6F5] bg-white p-5 shadow-2xs space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-lg font-extrabold text-[#1E103C]">Wards &amp; Bed Management ({wards.length})</h3>
              <p className="text-xs text-slate-500">Adjust live occupied bed counts across ICU, General, Emergency, Pediatric, and Maternity wards.</p>
            </div>
            <button
              type="button"
              onClick={() => setShowWardModal(true)}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-[#6D28D9] px-4 py-2 text-xs font-bold text-white hover:bg-[#5B21B6]"
            >
              <Plus className="h-4 w-4" /> Add Ward
            </button>
          </div>
          {wards.length > 0 ? (
            <div className="grid gap-4 md:grid-cols-2">
              {wards.map((ward) => (
                <article key={ward.id} className="rounded-2xl border border-[#E8E6F5] bg-[#FAF9FE]/60 p-4 space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2">
                        <h4 className="font-extrabold text-[#1E103C]">{ward.wardName}</h4>
                        <span className="rounded-md bg-[#EDE9FE] px-2 py-0.5 text-[10px] font-extrabold text-[#5B21B6]">{ward.wardType}</span>
                      </div>
                      <p className="mt-0.5 text-xs text-slate-500">{ward.occupiedBeds} / {ward.totalBeds} beds occupied</p>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className={`rounded-full border px-2.5 py-0.5 text-[11px] font-extrabold ${wardStatusBadge(ward.status)}`}>
                        {ward.occupancyPercent}% • {ward.status}
                      </span>
                      <button
                        type="button"
                        aria-label={`Archive ${ward.wardName}`}
                        onClick={() => void handleSoftDelete(`/api/center/hospital/wards/${encodeURIComponent(ward.id)}`, 'Ward')}
                        className="cursor-pointer rounded-lg p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                  <div className="h-2.5 w-full overflow-hidden rounded-full bg-[#EFEBF9]">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-[#6D28D9] to-[#A78BFA]"
                      style={{ width: `${ward.occupancyPercent}%` }}
                    />
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] text-slate-500">{ward.notes || 'Live bed tracking active'}</span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={busyKey === `ward-${ward.id}` || ward.occupiedBeds <= 0}
                        onClick={() => void handleAdjustWardBeds(ward, -1)}
                        className="cursor-pointer rounded-lg border border-[#E8E6F5] bg-white px-2.5 py-1 text-xs font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-40"
                      >
                        -1 Bed
                      </button>
                      <button
                        type="button"
                        disabled={busyKey === `ward-${ward.id}` || ward.occupiedBeds >= ward.totalBeds}
                        onClick={() => void handleAdjustWardBeds(ward, 1)}
                        className="cursor-pointer rounded-lg bg-[#6D28D9] px-2.5 py-1 text-xs font-bold text-white hover:bg-[#5B21B6] disabled:opacity-40"
                      >
                        +1 Bed
                      </button>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          ) : (
            <p className="rounded-xl border border-dashed border-[#DDD6FE] bg-[#FAF9FE] p-6 text-center text-xs text-slate-600">
              No wards configured yet. Click <strong>Add Ward</strong> to start tracking beds.
            </p>
          )}
        </section>
      )}

      {activeView === 'labs' && (
        <section className="rounded-2xl border border-[#E8E6F5] bg-white p-5 shadow-2xs space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-lg font-extrabold text-[#1E103C]">Diagnostics &amp; Lab Orders</h3>
              <p className="text-xs text-slate-500">Track blood work, imaging scans, urgent priority reports, and sample collection.</p>
            </div>
            <button
              type="button"
              onClick={() => setShowLabModal(true)}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-[#6D28D9] px-4 py-2 text-xs font-bold text-white hover:bg-[#5B21B6]"
            >
              <Plus className="h-4 w-4" /> Order Lab Test
            </button>
          </div>
          {recentRecords.filter((r) => r.recordKind === 'lab').length > 0 ? (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[720px] text-left text-sm">
                <thead className="bg-[#FAF9FE] text-xs font-bold text-slate-600">
                  <tr>
                    <th className="px-4 py-3">Patient</th>
                    <th className="px-4 py-3">Test</th>
                    <th className="px-4 py-3">Category</th>
                    <th className="px-4 py-3">Priority</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F1EFFA]">
                  {recentRecords.filter((r) => r.recordKind === 'lab').map((rec) => (
                    <tr key={rec.id}>
                      <td className="px-4 py-3 font-semibold text-[#1E103C]">
                        {rec.patientName} <span className="font-mono text-xs text-slate-500">({rec.patientCode})</span>
                      </td>
                      <td className="px-4 py-3 text-slate-700">{rec.serviceType}</td>
                      <td className="px-4 py-3 text-xs font-bold text-slate-600">{rec.category}</td>
                      <td className="px-4 py-3">
                        <span className={`rounded-full px-2 py-0.5 text-[11px] font-extrabold ${rec.priority === 'Urgent' ? 'bg-rose-50 text-rose-700' : 'bg-slate-100 text-slate-600'}`}>
                          {rec.priority}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <span className={`inline-flex rounded-full border px-2.5 py-0.5 text-xs font-bold ${statusPillClasses(rec.status)}`}>
                          {rec.status}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right space-x-3">
                        <button type="button" onClick={() => openDetailsModal(rec)} className="cursor-pointer text-xs font-extrabold text-[#6D28D9] hover:underline">
                          Update
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleSoftDelete(`/api/center/hospital/labs/${encodeURIComponent(rec.id)}`, 'Lab order')}
                          className="cursor-pointer text-xs font-bold text-rose-600 hover:underline"
                        >
                          Archive
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="rounded-xl border border-dashed border-[#DDD6FE] bg-[#FAF9FE] p-6 text-center text-xs text-slate-600">
              No lab orders yet. Click <strong>Order Lab Test</strong> to create a diagnostic request.
            </p>
          )}
        </section>
      )}

      {activeView === 'ipd' && (
        <section className="rounded-2xl border border-[#E8E6F5] bg-white p-5 shadow-2xs space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-lg font-extrabold text-[#1E103C]">IPD Admissions &amp; Discharge ({admissions.length})</h3>
              <p className="text-xs text-slate-500">Admit patients to wards, track assigned beds &amp; doctors, and issue discharge summaries (auto-updates ward bed count).</p>
            </div>
            <button
              type="button"
              onClick={() => setShowAdmissionModal(true)}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-[#6D28D9] px-4 py-2 text-xs font-bold text-white hover:bg-[#5B21B6]"
            >
              <Plus className="h-4 w-4" /> Admit IPD Patient
            </button>
          </div>
          {admissions.length > 0 ? (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[780px] text-left text-sm">
                <thead className="bg-[#FAF9FE] text-xs font-bold text-slate-600">
                  <tr>
                    <th className="px-4 py-3">Admission / Patient</th>
                    <th className="px-4 py-3">Ward &amp; Bed</th>
                    <th className="px-4 py-3">Doctor &amp; Diagnosis</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3">Admitted</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F1EFFA]">
                  {admissions.map((adm) => (
                    <tr key={adm.id}>
                      <td className="px-4 py-3">
                        <p className="font-semibold text-[#1E103C]">{adm.patientName} <span className="font-mono text-xs text-slate-500">({adm.patientCode})</span></p>
                        <p className="font-mono text-[11px] text-[#6D28D9]">{adm.admissionCode}</p>
                      </td>
                      <td className="px-4 py-3 text-slate-700">
                        {adm.wardName}{adm.bedNumber ? ` • Bed ${adm.bedNumber}` : ''}
                      </td>
                      <td className="px-4 py-3 text-slate-700">
                        <p className="font-semibold">{adm.doctorName}</p>
                        <p className="text-xs text-slate-500 line-clamp-1">{adm.diagnosis}</p>
                      </td>
                      <td className="px-4 py-3">
                        <span className={`inline-flex rounded-full border px-2.5 py-0.5 text-xs font-bold ${adm.status === 'Admitted' ? 'bg-sky-50 text-sky-700 border-sky-200' : 'bg-emerald-50 text-emerald-700 border-emerald-200'}`}>
                          {adm.status}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-500 whitespace-nowrap">
                        {formatRecordTimeIst(adm.admittedAt, dashboard?.todayIst ?? '')}
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap space-x-3">
                        {adm.status === 'Admitted' && (
                          <button
                            type="button"
                            onClick={() => {
                              setDischargeTarget(adm);
                              setDischargeSummaryText(adm.dischargeSummary || '');
                            }}
                            className="cursor-pointer text-xs font-extrabold text-emerald-700 hover:underline"
                          >
                            Discharge
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => void handleSoftDelete(`/api/center/hospital/admissions/${encodeURIComponent(adm.id)}`, 'IPD admission')}
                          className="cursor-pointer text-xs font-bold text-rose-600 hover:underline"
                        >
                          Archive
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="rounded-xl border border-dashed border-[#DDD6FE] bg-[#FAF9FE] p-6 text-center text-xs text-slate-600">
              No IPD admissions yet. Click <strong>Admit IPD Patient</strong> to assign a patient to a ward bed.
            </p>
          )}
        </section>
      )}

      {activeView === 'pharmacy' && (
        <section className="rounded-2xl border border-[#E8E6F5] bg-white p-5 shadow-2xs space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-lg font-extrabold text-[#1E103C]">Pharmacy &amp; Medicine Inventory ({pharmacyItems.length})</h3>
              <p className="text-xs text-slate-500">Monitor medicine stock, batch expiry, low-stock alerts, and quick counter dispensing.</p>
            </div>
            <button
              type="button"
              onClick={() => setShowPharmacyModal(true)}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-[#6D28D9] px-4 py-2 text-xs font-bold text-white hover:bg-[#5B21B6]"
            >
              <Plus className="h-4 w-4" /> Add Medicine
            </button>
          </div>
          {pharmacyItems.length > 0 ? (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[740px] text-left text-sm">
                <thead className="bg-[#FAF9FE] text-xs font-bold text-slate-600">
                  <tr>
                    <th className="px-4 py-3">Medicine &amp; SKU</th>
                    <th className="px-4 py-3">Category / Batch</th>
                    <th className="px-4 py-3">Expiry</th>
                    <th className="px-4 py-3">Unit Price</th>
                    <th className="px-4 py-3">Stock</th>
                    <th className="px-4 py-3 text-right">Quick Dispense / Restock</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F1EFFA]">
                  {pharmacyItems.map((item) => (
                    <tr key={item.id}>
                      <td className="px-4 py-3">
                        <p className="font-semibold text-[#1E103C]">{item.medicineName}</p>
                        <p className="font-mono text-[11px] text-slate-500">{item.skuCode}</p>
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-600">
                        {item.category}{item.batchNumber ? ` • Batch ${item.batchNumber}` : ''}
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-600">{item.expiryDate || '—'}</td>
                      <td className="px-4 py-3 font-semibold tabular-nums text-slate-700">₹{item.unitPriceInr.toLocaleString('en-IN')}</td>
                      <td className="px-4 py-3">
                        <span className={`inline-flex rounded-full border px-2.5 py-0.5 text-xs font-bold tabular-nums ${item.lowStock ? 'bg-rose-50 text-rose-700 border-rose-200' : 'bg-emerald-50 text-emerald-700 border-emerald-200'}`}>
                          {item.stockQty} units{item.lowStock ? ' • Low' : ''}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap space-x-1.5">
                        <button
                          type="button"
                          disabled={busyKey === `rx-${item.id}` || item.stockQty <= 0}
                          onClick={() => void handleAdjustPharmacyStock(item, -1)}
                          className="cursor-pointer rounded-lg border border-[#E8E6F5] bg-white px-2 py-1 text-xs font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-40"
                        >
                          -1
                        </button>
                        <button
                          type="button"
                          disabled={busyKey === `rx-${item.id}`}
                          onClick={() => void handleAdjustPharmacyStock(item, 10)}
                          className="cursor-pointer rounded-lg bg-[#F3EFFE] px-2 py-1 text-xs font-extrabold text-[#6D28D9] hover:bg-[#E9E1FD]"
                        >
                          +10
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleSoftDelete(`/api/center/hospital/pharmacy/${encodeURIComponent(item.id)}`, 'Medicine')}
                          className="cursor-pointer pl-2 text-xs font-bold text-rose-600 hover:underline"
                        >
                          Archive
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="rounded-xl border border-dashed border-[#DDD6FE] bg-[#FAF9FE] p-6 text-center text-xs text-slate-600">
              No medicines added yet. Click <strong>Add Medicine</strong> to track pharmacy inventory.
            </p>
          )}
        </section>
      )}

      {activeView === 'billing' && (
        <section className="rounded-2xl border border-[#E8E6F5] bg-white p-5 shadow-2xs space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-lg font-extrabold text-[#1E103C]">Hospital Billing &amp; Printable Invoices ({bills.length})</h3>
              <p className="text-xs text-slate-500">
                Collected: <strong className="text-emerald-700">₹{bills.filter((b) => b.status === 'Paid').reduce((s, b) => s + b.amountInr, 0).toLocaleString('en-IN')}</strong>
                {' • '}
                Pending: <strong className="text-amber-700">₹{bills.filter((b) => b.status === 'Pending').reduce((s, b) => s + b.amountInr, 0).toLocaleString('en-IN')}</strong>
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowBillModal(true)}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-[#6D28D9] px-4 py-2 text-xs font-bold text-white hover:bg-[#5B21B6]"
            >
              <Plus className="h-4 w-4" /> Generate Bill / Invoice
            </button>
          </div>
          {bills.length > 0 ? (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[780px] text-left text-sm">
                <thead className="bg-[#FAF9FE] text-xs font-bold text-slate-600">
                  <tr>
                    <th className="px-4 py-3">Invoice &amp; Patient</th>
                    <th className="px-4 py-3">Category / Description</th>
                    <th className="px-4 py-3">Amount</th>
                    <th className="px-4 py-3">Mode</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F1EFFA]">
                  {bills.map((bill) => (
                    <tr key={bill.id}>
                      <td className="px-4 py-3">
                        <p className="font-semibold text-[#1E103C]">{bill.patientName} <span className="font-mono text-xs text-slate-500">({bill.patientCode})</span></p>
                        <p className="font-mono text-[11px] text-[#6D28D9]">{bill.invoiceNumber}</p>
                      </td>
                      <td className="px-4 py-3 text-slate-700">
                        <span className="rounded-md bg-[#F3EFFE] px-1.5 py-0.5 text-[10px] font-extrabold text-[#6D28D9] mr-1.5">{bill.billType}</span>
                        <span className="text-xs">{bill.description}</span>
                      </td>
                      <td className="px-4 py-3 font-extrabold tabular-nums text-[#1E103C]">₹{bill.amountInr.toLocaleString('en-IN')}</td>
                      <td className="px-4 py-3 text-xs text-slate-600">{bill.paymentMode}</td>
                      <td className="px-4 py-3">
                        <span className={`inline-flex rounded-full border px-2.5 py-0.5 text-xs font-bold ${bill.status === 'Paid' ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : bill.status === 'Pending' ? 'bg-amber-50 text-amber-700 border-amber-200' : 'bg-rose-50 text-rose-700 border-rose-200'}`}>
                          {bill.status}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap space-x-2.5">
                        <a
                          href={`/api/center/hospital/bills/${encodeURIComponent(bill.id)}/receipt-pdf`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 rounded-lg bg-[#F3EFFE] px-2.5 py-1 text-xs font-extrabold text-[#6D28D9] hover:bg-[#E9E1FD]"
                        >
                          <Download className="h-3.5 w-3.5" /> PDF
                        </a>
                        {bill.status === 'Pending' && (
                          <button
                            type="button"
                            disabled={busyKey === `bill-${bill.id}`}
                            onClick={() => void handleMarkBillPaid(bill)}
                            className="cursor-pointer text-xs font-extrabold text-emerald-700 hover:underline"
                          >
                            Mark Paid
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => void handleSoftDelete(`/api/center/hospital/bills/${encodeURIComponent(bill.id)}`, 'Hospital bill')}
                          className="cursor-pointer text-xs font-bold text-rose-600 hover:underline"
                        >
                          Archive
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="rounded-xl border border-dashed border-[#DDD6FE] bg-[#FAF9FE] p-6 text-center text-xs text-slate-600">
              No hospital bills generated yet. Click <strong>Generate Bill / Invoice</strong> to create a bill with 1-click PDF download.
            </p>
          )}
        </section>
      )}

      {activeView === 'patients' && (
        <section className="rounded-2xl border border-[#E8E6F5] bg-white p-5 shadow-2xs space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-lg font-extrabold text-[#1E103C]">Patient Directory ({filteredPatients.length})</h3>
              <p className="text-xs text-slate-500">Registered patients across OPD consultations and diagnostic labs.</p>
            </div>
            <button
              type="button"
              onClick={() => setShowPatientModal(true)}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-[#6D28D9] px-4 py-2 text-xs font-bold text-white hover:bg-[#5B21B6]"
            >
              <UserPlus className="h-4 w-4" /> Register Patient
            </button>
          </div>
          {filteredPatients.length > 0 ? (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[680px] text-left text-sm">
                <thead className="bg-[#FAF9FE] text-xs font-bold text-slate-600">
                  <tr>
                    <th className="px-4 py-3">Patient Name &amp; ID</th>
                    <th className="px-4 py-3">Age / Gender</th>
                    <th className="px-4 py-3">Phone</th>
                    <th className="px-4 py-3">Blood Group</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F1EFFA]">
                  {filteredPatients.map((p) => (
                    <tr key={p.id}>
                      <td className="px-4 py-3 font-semibold text-[#1E103C]">
                        {p.fullName} <span className="font-mono text-xs text-slate-500">• {p.patientCode}</span>
                      </td>
                      <td className="px-4 py-3 text-slate-600">{p.age} {p.gender}</td>
                      <td className="px-4 py-3 text-slate-600">{p.phone || '—'}</td>
                      <td className="px-4 py-3 text-slate-600">{p.bloodGroup || '—'}</td>
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => void handleSoftDelete(`/api/center/hospital/patients/${encodeURIComponent(p.id)}`, 'Patient')}
                          className="cursor-pointer text-xs font-bold text-rose-600 hover:underline"
                        >
                          Archive
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="rounded-xl border border-dashed border-[#DDD6FE] bg-[#FAF9FE] p-6 text-center text-xs text-slate-600">
              No patients registered yet.
            </p>
          )}
        </section>
      )}

      {/* ═══════════════════════════════════════════════════════════════════════
          MODALS
          ═══════════════════════════════════════════════════════════════════════ */}
      {showOpdModal && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-slate-950/50 p-4">
          <div className="w-full max-w-lg rounded-2xl border border-[#E8E6F5] bg-white p-6 shadow-2xl">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-lg font-black text-[#1E103C]">New OPD Registration</h3>
              <button type="button" onClick={() => setShowOpdModal(false)} className="cursor-pointer rounded-lg p-1 text-slate-500 hover:bg-slate-100">
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={(e) => void handleCreateOpd(e)} className="mt-4 space-y-3.5 text-sm">
              {patients.length > 0 && (
                <div className="flex gap-2 rounded-xl bg-[#FAF9FE] p-1">
                  <button
                    type="button"
                    onClick={() => setOpdPatientMode('new')}
                    className={`flex-1 cursor-pointer rounded-lg py-1.5 text-xs font-bold ${opdPatientMode === 'new' ? 'bg-white text-[#6D28D9] shadow-2xs' : 'text-slate-600'}`}
                  >
                    New Patient
                  </button>
                  <button
                    type="button"
                    onClick={() => setOpdPatientMode('existing')}
                    className={`flex-1 cursor-pointer rounded-lg py-1.5 text-xs font-bold ${opdPatientMode === 'existing' ? 'bg-white text-[#6D28D9] shadow-2xs' : 'text-slate-600'}`}
                  >
                    Existing Patient
                  </button>
                </div>
              )}

              {opdPatientMode === 'existing' ? (
                <label className="block text-xs font-bold text-slate-700">
                  Select Patient
                  <select required value={opdPatientId} onChange={(e) => setOpdPatientId(e.target.value)} className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm">
                    <option value="">Choose patient…</option>
                    {patients.map((p) => (
                      <option key={p.id} value={p.id}>{p.fullName} ({p.patientCode} • {p.age}{p.gender})</option>
                    ))}
                  </select>
                </label>
              ) : (
                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="block text-xs font-bold text-slate-700 sm:col-span-2">
                    Patient Full Name
                    <input required minLength={2} maxLength={120} value={opdPatientName} onChange={(e) => setOpdPatientName(e.target.value)} className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" placeholder="e.g. Aarav Sharma" />
                  </label>
                  <label className="block text-xs font-bold text-slate-700">
                    Age
                    <input required type="number" min={0} max={150} value={opdAge} onChange={(e) => setOpdAge(e.target.value)} className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
                  </label>
                  <label className="block text-xs font-bold text-slate-700">
                    Gender
                    <select value={opdGender} onChange={(e) => setOpdGender(e.target.value as 'M' | 'F' | 'O')} className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm">
                      <option value="M">Male (M)</option>
                      <option value="F">Female (F)</option>
                      <option value="O">Other (O)</option>
                    </select>
                  </label>
                  <label className="block text-xs font-bold text-slate-700 sm:col-span-2">
                    Mobile Number (optional)
                    <input maxLength={30} value={opdPhone} onChange={(e) => setOpdPhone(e.target.value)} className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" placeholder="10-digit mobile" />
                  </label>
                </div>
              )}

              <div className="grid gap-3 sm:grid-cols-2">
                <label className="block text-xs font-bold text-slate-700">
                  Department
                  <select value={opdDepartment} onChange={(e) => setOpdDepartment(e.target.value)} className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm">
                    {HOSPITAL_DEPARTMENTS.map((dept) => <option key={dept} value={dept}>{dept}</option>)}
                  </select>
                </label>
                <label className="block text-xs font-bold text-slate-700">
                  Attending Doctor
                  <select value={opdDoctorId} onChange={(e) => setOpdDoctorId(e.target.value)} className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm">
                    <option value="">Unassigned / On-Duty</option>
                    {doctors.map((d) => <option key={d.id} value={d.id}>{d.fullName} ({d.department})</option>)}
                  </select>
                </label>
                <label className="block text-xs font-bold text-slate-700">
                  Visit Category
                  <select value={opdCategory} onChange={(e) => setOpdCategory(e.target.value as 'General' | 'Specialty' | 'Emergency')} className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm">
                    <option value="General">General</option>
                    <option value="Specialty">Specialty</option>
                    <option value="Emergency">Emergency</option>
                  </select>
                </label>
                <label className="block text-xs font-bold text-slate-700">
                  Service Type
                  <input required minLength={2} maxLength={120} value={opdServiceType} onChange={(e) => setOpdServiceType(e.target.value)} className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
                </label>
              </div>
              <label className="block text-xs font-bold text-slate-700">
                Clinical Notes (optional)
                <textarea rows={2} maxLength={1000} value={opdNotes} onChange={(e) => setOpdNotes(e.target.value)} className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" placeholder="Chief complaint or triage notes" />
              </label>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setShowOpdModal(false)} className="cursor-pointer rounded-xl border border-slate-300 px-4 py-2 text-xs font-bold text-slate-700">
                  Cancel
                </button>
                <button type="submit" disabled={busyKey === 'create-opd'} className="cursor-pointer rounded-xl bg-[#6D28D9] px-4 py-2 text-xs font-bold text-white hover:bg-[#5B21B6] disabled:opacity-60">
                  {busyKey === 'create-opd' ? 'Saving…' : 'Register OPD Visit'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {showDoctorModal && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-slate-950/50 p-4">
          <div className="w-full max-w-md rounded-2xl border border-[#E8E6F5] bg-white p-6 shadow-2xl">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-lg font-black text-[#1E103C]">Add Doctor</h3>
              <button type="button" onClick={() => setShowDoctorModal(false)} className="cursor-pointer rounded-lg p-1 text-slate-500 hover:bg-slate-100">
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={(e) => void handleCreateDoctor(e)} className="mt-4 space-y-3 text-sm">
              <label className="block text-xs font-bold text-slate-700">
                Doctor Name
                <input required minLength={2} maxLength={120} value={docName} onChange={(e) => setDocName(e.target.value)} placeholder="Dr. Aditi Sharma" className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
              </label>
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="block text-xs font-bold text-slate-700">
                  Department
                  <select value={docDept} onChange={(e) => setDocDept(e.target.value)} className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm">
                    {HOSPITAL_DEPARTMENTS.map((dept) => <option key={dept} value={dept}>{dept}</option>)}
                  </select>
                </label>
                <label className="block text-xs font-bold text-slate-700">
                  Assignment
                  <select value={docAssignment} onChange={(e) => setDocAssignment(e.target.value as 'OPD' | 'Wards & ER')} className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm">
                    <option value="OPD">OPD</option>
                    <option value="Wards & ER">Wards &amp; ER</option>
                  </select>
                </label>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="block text-xs font-bold text-slate-700">
                  Duty Status
                  <select value={docDutyStatus} onChange={(e) => setDocDutyStatus(e.target.value as 'on_duty' | 'on_call' | 'off_duty')} className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm">
                    <option value="on_duty">On Duty</option>
                    <option value="on_call">On Call</option>
                    <option value="off_duty">Off Duty</option>
                  </select>
                </label>
                <label className="block text-xs font-bold text-slate-700">
                  Phone (optional)
                  <input maxLength={30} value={docPhone} onChange={(e) => setDocPhone(e.target.value)} className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
                </label>
              </div>
              <label className="block text-xs font-bold text-slate-700">
                Specialization (optional)
                <input maxLength={120} value={docSpec} onChange={(e) => setDocSpec(e.target.value)} placeholder="e.g. Interventional Cardiology" className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
              </label>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setShowDoctorModal(false)} className="cursor-pointer rounded-xl border border-slate-300 px-4 py-2 text-xs font-bold text-slate-700">Cancel</button>
                <button type="submit" disabled={busyKey === 'create-doctor'} className="cursor-pointer rounded-xl bg-[#6D28D9] px-4 py-2 text-xs font-bold text-white hover:bg-[#5B21B6] disabled:opacity-60">
                  {busyKey === 'create-doctor' ? 'Saving…' : 'Save Doctor'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {showWardModal && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-slate-950/50 p-4">
          <div className="w-full max-w-md rounded-2xl border border-[#E8E6F5] bg-white p-6 shadow-2xl">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-lg font-black text-[#1E103C]">Add Hospital Ward</h3>
              <button type="button" onClick={() => setShowWardModal(false)} className="cursor-pointer rounded-lg p-1 text-slate-500 hover:bg-slate-100">
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={(e) => void handleCreateWard(e)} className="mt-4 space-y-3 text-sm">
              <label className="block text-xs font-bold text-slate-700">
                Ward Name
                <input required minLength={2} maxLength={120} value={wardName} onChange={(e) => setWardName(e.target.value)} placeholder="e.g. ICU, General Ward, Pediatric Ward" className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
              </label>
              <label className="block text-xs font-bold text-slate-700">
                Ward Type
                <select value={wardType} onChange={(e) => setWardType(e.target.value as HospitalWard['wardType'])} className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm">
                  <option value="ICU">ICU</option>
                  <option value="General">General</option>
                  <option value="Emergency">Emergency</option>
                  <option value="Pediatric">Pediatric</option>
                  <option value="Maternity">Maternity</option>
                  <option value="Other">Other</option>
                </select>
              </label>
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="block text-xs font-bold text-slate-700">
                  Total Beds
                  <input required type="number" min={1} max={5000} value={wardTotalBeds} onChange={(e) => setWardTotalBeds(e.target.value)} className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
                </label>
                <label className="block text-xs font-bold text-slate-700">
                  Currently Occupied
                  <input required type="number" min={0} max={Number(wardTotalBeds) || 5000} value={wardOccupiedBeds} onChange={(e) => setWardOccupiedBeds(e.target.value)} className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
                </label>
              </div>
              <label className="block text-xs font-bold text-slate-700">
                Notes (optional)
                <input maxLength={500} value={wardNotes} onChange={(e) => setWardNotes(e.target.value)} placeholder="Floor / wing details" className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
              </label>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setShowWardModal(false)} className="cursor-pointer rounded-xl border border-slate-300 px-4 py-2 text-xs font-bold text-slate-700">Cancel</button>
                <button type="submit" disabled={busyKey === 'create-ward'} className="cursor-pointer rounded-xl bg-[#6D28D9] px-4 py-2 text-xs font-bold text-white hover:bg-[#5B21B6] disabled:opacity-60">
                  {busyKey === 'create-ward' ? 'Saving…' : 'Create Ward'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {showLabModal && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-slate-950/50 p-4">
          <div className="w-full max-w-lg rounded-2xl border border-[#E8E6F5] bg-white p-6 shadow-2xl">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-lg font-black text-[#1E103C]">Order Lab Test</h3>
              <button type="button" onClick={() => setShowLabModal(false)} className="cursor-pointer rounded-lg p-1 text-slate-500 hover:bg-slate-100">
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={(e) => void handleCreateLab(e)} className="mt-4 space-y-3 text-sm">
              {patients.length > 0 && (
                <div className="flex gap-2 rounded-xl bg-[#FAF9FE] p-1">
                  <button type="button" onClick={() => setLabPatientMode('new')} className={`flex-1 cursor-pointer rounded-lg py-1.5 text-xs font-bold ${labPatientMode === 'new' ? 'bg-white text-[#6D28D9] shadow-2xs' : 'text-slate-600'}`}>
                    New Patient
                  </button>
                  <button type="button" onClick={() => setLabPatientMode('existing')} className={`flex-1 cursor-pointer rounded-lg py-1.5 text-xs font-bold ${labPatientMode === 'existing' ? 'bg-white text-[#6D28D9] shadow-2xs' : 'text-slate-600'}`}>
                    Existing Patient
                  </button>
                </div>
              )}
              {labPatientMode === 'existing' ? (
                <label className="block text-xs font-bold text-slate-700">
                  Select Patient
                  <select required value={labPatientId} onChange={(e) => setLabPatientId(e.target.value)} className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm">
                    <option value="">Choose patient…</option>
                    {patients.map((p) => <option key={p.id} value={p.id}>{p.fullName} ({p.patientCode})</option>)}
                  </select>
                </label>
              ) : (
                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="block text-xs font-bold text-slate-700 sm:col-span-2">
                    Patient Full Name
                    <input required minLength={2} maxLength={120} value={labPatientName} onChange={(e) => setLabPatientName(e.target.value)} className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
                  </label>
                  <label className="block text-xs font-bold text-slate-700">
                    Age
                    <input required type="number" min={0} max={150} value={labAge} onChange={(e) => setLabAge(e.target.value)} className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
                  </label>
                  <label className="block text-xs font-bold text-slate-700">
                    Gender
                    <select value={labGender} onChange={(e) => setLabGender(e.target.value as 'M' | 'F' | 'O')} className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm">
                      <option value="M">Male (M)</option>
                      <option value="F">Female (F)</option>
                      <option value="O">Other (O)</option>
                    </select>
                  </label>
                </div>
              )}
              <label className="block text-xs font-bold text-slate-700">
                Test Name
                <input required minLength={2} maxLength={160} value={labTestName} onChange={(e) => setLabTestName(e.target.value)} placeholder="e.g. Complete Blood Count, MRI Brain Scan" className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
              </label>
              <div className="grid gap-3 sm:grid-cols-3">
                <label className="block text-xs font-bold text-slate-700">
                  Category
                  <select value={labCategory} onChange={(e) => setLabCategory(e.target.value as 'Blood' | 'Imaging' | 'Pathology' | 'Other')} className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm">
                    <option value="Blood">Blood</option>
                    <option value="Imaging">Imaging</option>
                    <option value="Pathology">Pathology</option>
                    <option value="Other">Other</option>
                  </select>
                </label>
                <label className="block text-xs font-bold text-slate-700">
                  Priority
                  <select value={labPriority} onChange={(e) => setLabPriority(e.target.value as 'Normal' | 'Urgent')} className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm">
                    <option value="Normal">Normal</option>
                    <option value="Urgent">Urgent</option>
                  </select>
                </label>
                <label className="block text-xs font-bold text-slate-700">
                  Department
                  <select value={labDepartment} onChange={(e) => setLabDepartment(e.target.value)} className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm">
                    {HOSPITAL_DEPARTMENTS.map((dept) => <option key={dept} value={dept}>{dept}</option>)}
                  </select>
                </label>
              </div>
              <label className="block text-xs font-bold text-slate-700">
                Referring Doctor (optional)
                <select value={labDoctorId} onChange={(e) => setLabDoctorId(e.target.value)} className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm">
                  <option value="">None</option>
                  {doctors.map((d) => <option key={d.id} value={d.id}>{d.fullName} ({d.department})</option>)}
                </select>
              </label>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setShowLabModal(false)} className="cursor-pointer rounded-xl border border-slate-300 px-4 py-2 text-xs font-bold text-slate-700">Cancel</button>
                <button type="submit" disabled={busyKey === 'create-lab'} className="cursor-pointer rounded-xl bg-[#6D28D9] px-4 py-2 text-xs font-bold text-white hover:bg-[#5B21B6] disabled:opacity-60">
                  {busyKey === 'create-lab' ? 'Saving…' : 'Create Lab Order'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {showPatientModal && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-slate-950/50 p-4">
          <div className="w-full max-w-md rounded-2xl border border-[#E8E6F5] bg-white p-6 shadow-2xl">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-lg font-black text-[#1E103C]">Register Patient</h3>
              <button type="button" onClick={() => setShowPatientModal(false)} className="cursor-pointer rounded-lg p-1 text-slate-500 hover:bg-slate-100">
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={(e) => void handleCreatePatient(e)} className="mt-4 space-y-3 text-sm">
              <label className="block text-xs font-bold text-slate-700">
                Full Name
                <input required minLength={2} maxLength={120} value={patName} onChange={(e) => setPatName(e.target.value)} className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
              </label>
              <div className="grid gap-3 sm:grid-cols-3">
                <label className="block text-xs font-bold text-slate-700">
                  Age
                  <input required type="number" min={0} max={150} value={patAge} onChange={(e) => setPatAge(e.target.value)} className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
                </label>
                <label className="block text-xs font-bold text-slate-700">
                  Gender
                  <select value={patGender} onChange={(e) => setPatGender(e.target.value as 'M' | 'F' | 'O')} className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm">
                    <option value="M">M</option>
                    <option value="F">F</option>
                    <option value="O">O</option>
                  </select>
                </label>
                <label className="block text-xs font-bold text-slate-700">
                  Blood Group
                  <input maxLength={10} value={patBloodGroup} onChange={(e) => setPatBloodGroup(e.target.value)} placeholder="O+" className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
                </label>
              </div>
              <label className="block text-xs font-bold text-slate-700">
                Phone
                <input maxLength={30} value={patPhone} onChange={(e) => setPatPhone(e.target.value)} className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
              </label>
              <label className="block text-xs font-bold text-slate-700">
                Address (optional)
                <input maxLength={300} value={patAddress} onChange={(e) => setPatAddress(e.target.value)} className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
              </label>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setShowPatientModal(false)} className="cursor-pointer rounded-xl border border-slate-300 px-4 py-2 text-xs font-bold text-slate-700">Cancel</button>
                <button type="submit" disabled={busyKey === 'create-patient'} className="cursor-pointer rounded-xl bg-[#6D28D9] px-4 py-2 text-xs font-bold text-white hover:bg-[#5B21B6] disabled:opacity-60">
                  {busyKey === 'create-patient' ? 'Saving…' : 'Register Patient'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {showAdmissionModal && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-slate-950/50 p-4">
          <div className="w-full max-w-lg rounded-2xl border border-[#E8E6F5] bg-white p-6 shadow-2xl">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-lg font-black text-[#1E103C]">Admit IPD Patient</h3>
              <button type="button" onClick={() => setShowAdmissionModal(false)} className="cursor-pointer rounded-lg p-1 text-slate-500 hover:bg-slate-100">
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={(e) => void handleCreateAdmission(e)} className="mt-4 space-y-3 text-sm">
              {patients.length > 0 && (
                <div className="flex gap-2 rounded-xl bg-[#FAF9FE] p-1">
                  <button type="button" onClick={() => setAdmPatientMode('new')} className={`flex-1 cursor-pointer rounded-lg py-1.5 text-xs font-bold ${admPatientMode === 'new' ? 'bg-white text-[#6D28D9] shadow-2xs' : 'text-slate-600'}`}>New Patient</button>
                  <button type="button" onClick={() => setAdmPatientMode('existing')} className={`flex-1 cursor-pointer rounded-lg py-1.5 text-xs font-bold ${admPatientMode === 'existing' ? 'bg-white text-[#6D28D9] shadow-2xs' : 'text-slate-600'}`}>Existing Patient</button>
                </div>
              )}
              {admPatientMode === 'existing' ? (
                <label className="block text-xs font-bold text-slate-700">
                  Select Patient
                  <select required value={admPatientId} onChange={(e) => setAdmPatientId(e.target.value)} className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm">
                    <option value="">Choose patient…</option>
                    {patients.map((p) => <option key={p.id} value={p.id}>{p.fullName} ({p.patientCode})</option>)}
                  </select>
                </label>
              ) : (
                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="block text-xs font-bold text-slate-700 sm:col-span-2">
                    Patient Full Name
                    <input required minLength={2} maxLength={120} value={admPatientName} onChange={(e) => setAdmPatientName(e.target.value)} className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
                  </label>
                  <label className="block text-xs font-bold text-slate-700">
                    Age
                    <input required type="number" min={0} max={150} value={admAge} onChange={(e) => setAdmAge(e.target.value)} className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
                  </label>
                  <label className="block text-xs font-bold text-slate-700">
                    Gender
                    <select value={admGender} onChange={(e) => setAdmGender(e.target.value as 'M' | 'F' | 'O')} className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm">
                      <option value="M">Male (M)</option>
                      <option value="F">Female (F)</option>
                      <option value="O">Other (O)</option>
                    </select>
                  </label>
                  <label className="block text-xs font-bold text-slate-700 sm:col-span-2">
                    Mobile Number (optional)
                    <input maxLength={30} value={admPhone} onChange={(e) => setAdmPhone(e.target.value)} className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
                  </label>
                </div>
              )}
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="block text-xs font-bold text-slate-700">
                  Assign Ward
                  <select value={admWardId} onChange={(e) => setAdmWardId(e.target.value)} className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm">
                    <option value="">Unassigned</option>
                    {wards.map((w) => <option key={w.id} value={w.id}>{w.wardName} ({w.occupiedBeds}/{w.totalBeds})</option>)}
                  </select>
                </label>
                <label className="block text-xs font-bold text-slate-700">
                  Bed Number
                  <input maxLength={40} value={admBedNumber} onChange={(e) => setAdmBedNumber(e.target.value)} placeholder="e.g. ICU-04" className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
                </label>
              </div>
              <label className="block text-xs font-bold text-slate-700">
                Attending Doctor
                <select value={admDoctorId} onChange={(e) => setAdmDoctorId(e.target.value)} className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm">
                  <option value="">Unassigned</option>
                  {doctors.map((d) => <option key={d.id} value={d.id}>{d.fullName} ({d.department})</option>)}
                </select>
              </label>
              <label className="block text-xs font-bold text-slate-700">
                Primary Diagnosis
                <textarea required rows={2} minLength={2} maxLength={500} value={admDiagnosis} onChange={(e) => setAdmDiagnosis(e.target.value)} placeholder="Admission reason & diagnosis" className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
              </label>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setShowAdmissionModal(false)} className="cursor-pointer rounded-xl border border-slate-300 px-4 py-2 text-xs font-bold text-slate-700">Cancel</button>
                <button type="submit" disabled={busyKey === 'create-admission'} className="cursor-pointer rounded-xl bg-[#6D28D9] px-4 py-2 text-xs font-bold text-white hover:bg-[#5B21B6] disabled:opacity-60">
                  {busyKey === 'create-admission' ? 'Admitting…' : 'Admit Patient'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {dischargeTarget && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-slate-950/50 p-4">
          <div className="w-full max-w-md rounded-2xl border border-[#E8E6F5] bg-white p-6 shadow-2xl">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="text-lg font-black text-[#1E103C]">Discharge Patient</h3>
                <p className="text-xs text-slate-500">{dischargeTarget.patientName} ({dischargeTarget.admissionCode}) • {dischargeTarget.wardName}</p>
              </div>
              <button type="button" onClick={() => setDischargeTarget(null)} className="cursor-pointer rounded-lg p-1 text-slate-500 hover:bg-slate-100">
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={(e) => void handleDischargeAdmission(e)} className="mt-4 space-y-3 text-sm">
              <label className="block text-xs font-bold text-slate-700">
                Discharge Summary &amp; Follow-Up Advice
                <textarea rows={4} maxLength={2000} value={dischargeSummaryText} onChange={(e) => setDischargeSummaryText(e.target.value)} placeholder="Condition at discharge, prescribed medications, follow-up date..." className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
              </label>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setDischargeTarget(null)} className="cursor-pointer rounded-xl border border-slate-300 px-4 py-2 text-xs font-bold text-slate-700">Cancel</button>
                <button type="submit" disabled={busyKey === `discharge-${dischargeTarget.id}`} className="cursor-pointer rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-700 disabled:opacity-60">
                  {busyKey === `discharge-${dischargeTarget.id}` ? 'Discharging…' : 'Confirm Discharge'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {showPharmacyModal && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-slate-950/50 p-4">
          <div className="w-full max-w-md rounded-2xl border border-[#E8E6F5] bg-white p-6 shadow-2xl">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-lg font-black text-[#1E103C]">Add Medicine to Pharmacy</h3>
              <button type="button" onClick={() => setShowPharmacyModal(false)} className="cursor-pointer rounded-lg p-1 text-slate-500 hover:bg-slate-100">
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={(e) => void handleCreatePharmacy(e)} className="mt-4 space-y-3 text-sm">
              <label className="block text-xs font-bold text-slate-700">
                Medicine Name
                <input required minLength={2} maxLength={160} value={rxName} onChange={(e) => setRxName(e.target.value)} placeholder="e.g. Paracetamol 500mg" className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
              </label>
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="block text-xs font-bold text-slate-700">
                  Category
                  <select value={rxCategory} onChange={(e) => setRxCategory(e.target.value)} className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm">
                    <option value="Tablet">Tablet</option>
                    <option value="Capsule">Capsule</option>
                    <option value="Syrup">Syrup</option>
                    <option value="Injection">Injection</option>
                    <option value="Consumable">Consumable</option>
                  </select>
                </label>
                <label className="block text-xs font-bold text-slate-700">
                  Batch Number
                  <input maxLength={60} value={rxBatch} onChange={(e) => setRxBatch(e.target.value)} placeholder="B-2026-09" className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
                </label>
              </div>
              <div className="grid gap-3 sm:grid-cols-3">
                <label className="block text-xs font-bold text-slate-700">
                  Stock Qty
                  <input required type="number" min={0} value={rxStock} onChange={(e) => setRxStock(e.target.value)} className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
                </label>
                <label className="block text-xs font-bold text-slate-700">
                  Reorder Level
                  <input required type="number" min={0} value={rxReorder} onChange={(e) => setRxReorder(e.target.value)} className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
                </label>
                <label className="block text-xs font-bold text-slate-700">
                  Unit Price (₹)
                  <input required type="number" min={0} step="0.5" value={rxPrice} onChange={(e) => setRxPrice(e.target.value)} className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
                </label>
              </div>
              <label className="block text-xs font-bold text-slate-700">
                Expiry Date (optional)
                <input maxLength={30} value={rxExpiry} onChange={(e) => setRxExpiry(e.target.value)} placeholder="e.g. 2028-06" className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
              </label>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setShowPharmacyModal(false)} className="cursor-pointer rounded-xl border border-slate-300 px-4 py-2 text-xs font-bold text-slate-700">Cancel</button>
                <button type="submit" disabled={busyKey === 'create-pharmacy'} className="cursor-pointer rounded-xl bg-[#6D28D9] px-4 py-2 text-xs font-bold text-white hover:bg-[#5B21B6] disabled:opacity-60">
                  {busyKey === 'create-pharmacy' ? 'Saving…' : 'Save Medicine'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {showBillModal && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-slate-950/50 p-4">
          <div className="w-full max-w-lg rounded-2xl border border-[#E8E6F5] bg-white p-6 shadow-2xl">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-lg font-black text-[#1E103C]">Generate Hospital Bill / Invoice</h3>
              <button type="button" onClick={() => setShowBillModal(false)} className="cursor-pointer rounded-lg p-1 text-slate-500 hover:bg-slate-100">
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={(e) => void handleCreateBill(e)} className="mt-4 space-y-3 text-sm">
              {patients.length > 0 && (
                <div className="flex gap-2 rounded-xl bg-[#FAF9FE] p-1">
                  <button type="button" onClick={() => setBillPatientMode('new')} className={`flex-1 cursor-pointer rounded-lg py-1.5 text-xs font-bold ${billPatientMode === 'new' ? 'bg-white text-[#6D28D9] shadow-2xs' : 'text-slate-600'}`}>New Patient</button>
                  <button type="button" onClick={() => setBillPatientMode('existing')} className={`flex-1 cursor-pointer rounded-lg py-1.5 text-xs font-bold ${billPatientMode === 'existing' ? 'bg-white text-[#6D28D9] shadow-2xs' : 'text-slate-600'}`}>Existing Patient</button>
                </div>
              )}
              {billPatientMode === 'existing' ? (
                <label className="block text-xs font-bold text-slate-700">
                  Select Patient
                  <select required value={billPatientId} onChange={(e) => setBillPatientId(e.target.value)} className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm">
                    <option value="">Choose patient…</option>
                    {patients.map((p) => <option key={p.id} value={p.id}>{p.fullName} ({p.patientCode})</option>)}
                  </select>
                </label>
              ) : (
                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="block text-xs font-bold text-slate-700 sm:col-span-2">
                    Patient Full Name
                    <input required minLength={2} maxLength={120} value={billPatientName} onChange={(e) => setBillPatientName(e.target.value)} className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
                  </label>
                  <label className="block text-xs font-bold text-slate-700">
                    Age
                    <input required type="number" min={0} max={150} value={billAge} onChange={(e) => setBillAge(e.target.value)} className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
                  </label>
                  <label className="block text-xs font-bold text-slate-700">
                    Gender
                    <select value={billGender} onChange={(e) => setBillGender(e.target.value as 'M' | 'F' | 'O')} className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm">
                      <option value="M">Male (M)</option>
                      <option value="F">Female (F)</option>
                      <option value="O">Other (O)</option>
                    </select>
                  </label>
                </div>
              )}
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="block text-xs font-bold text-slate-700">
                  Bill Category
                  <select value={billType} onChange={(e) => setBillType(e.target.value as 'OPD' | 'IPD' | 'Lab' | 'Pharmacy' | 'Other')} className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm">
                    <option value="OPD">OPD Consultation</option>
                    <option value="IPD">IPD / Ward Stay</option>
                    <option value="Lab">Lab Diagnostics</option>
                    <option value="Pharmacy">Pharmacy</option>
                    <option value="Other">Other</option>
                  </select>
                </label>
                <label className="block text-xs font-bold text-slate-700">
                  Amount (₹)
                  <input required type="number" min={0} step="1" value={billAmount} onChange={(e) => setBillAmount(e.target.value)} placeholder="500" className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
                </label>
              </div>
              <label className="block text-xs font-bold text-slate-700">
                Description
                <input required minLength={2} maxLength={300} value={billDesc} onChange={(e) => setBillDesc(e.target.value)} placeholder="e.g. Cardiology OPD Consultation + ECG" className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
              </label>
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="block text-xs font-bold text-slate-700">
                  Payment Mode
                  <select value={billPaymentMode} onChange={(e) => setBillPaymentMode(e.target.value)} className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm">
                    <option value="Cash">Cash</option>
                    <option value="UPI">UPI</option>
                    <option value="Card">Card</option>
                    <option value="Insurance / TPA">Insurance / TPA</option>
                  </select>
                </label>
                <label className="block text-xs font-bold text-slate-700">
                  Payment Status
                  <select value={billStatus} onChange={(e) => setBillStatus(e.target.value as 'Paid' | 'Pending')} className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm">
                    <option value="Paid">Paid</option>
                    <option value="Pending">Pending</option>
                  </select>
                </label>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setShowBillModal(false)} className="cursor-pointer rounded-xl border border-slate-300 px-4 py-2 text-xs font-bold text-slate-700">Cancel</button>
                <button type="submit" disabled={busyKey === 'create-bill'} className="cursor-pointer rounded-xl bg-[#6D28D9] px-4 py-2 text-xs font-bold text-white hover:bg-[#5B21B6] disabled:opacity-60">
                  {busyKey === 'create-bill' ? 'Generating…' : 'Generate Bill'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {selectedRecord && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-slate-950/50 p-4">
          <div className="w-full max-w-md rounded-2xl border border-[#E8E6F5] bg-white p-6 shadow-2xl">
            <div className="flex items-center justify-between gap-2">
              <div>
                <span className="rounded-full bg-[#F3EFFE] px-2.5 py-0.5 text-[10px] font-extrabold uppercase text-[#6D28D9]">
                  {selectedRecord.recordKind === 'opd' ? 'OPD Visit' : 'Lab Order'}
                </span>
                <h3 className="mt-1 text-lg font-black text-[#1E103C]">{selectedRecord.patientName}</h3>
                <p className="text-xs text-slate-500">
                  {selectedRecord.patientCode} • {selectedRecord.age} {selectedRecord.gender} • {selectedRecord.department}
                </p>
              </div>
              <button type="button" onClick={() => setSelectedRecord(null)} className="cursor-pointer rounded-lg p-1 text-slate-500 hover:bg-slate-100">
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={(e) => void handleSaveRecordDetails(e)} className="mt-4 space-y-3 text-sm">
              <p className="rounded-xl bg-[#FAF9FE] px-3 py-2 text-xs font-bold text-slate-700">
                {selectedRecord.serviceType} • {selectedRecord.doctorName}
              </p>
              <label className="block text-xs font-bold text-slate-700">
                Status
                <select value={detailStatus} onChange={(e) => setDetailStatus(e.target.value)} className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm">
                  {(selectedRecord.recordKind === 'opd' ? OPD_STATUSES : LAB_STATUSES).map((st) => (
                    <option key={st} value={st}>{st}</option>
                  ))}
                </select>
              </label>
              <label className="block text-xs font-bold text-slate-700">
                {selectedRecord.recordKind === 'opd' ? 'Clinical Notes' : 'Lab Result Summary'}
                <textarea rows={3} maxLength={1000} value={detailNotes} onChange={(e) => setDetailNotes(e.target.value)} className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
              </label>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setSelectedRecord(null)} className="cursor-pointer rounded-xl border border-slate-300 px-4 py-2 text-xs font-bold text-slate-700">Close</button>
                <button type="submit" disabled={busyKey === 'update-record'} className="cursor-pointer rounded-xl bg-[#6D28D9] px-4 py-2 text-xs font-bold text-white hover:bg-[#5B21B6] disabled:opacity-60">
                  {busyKey === 'update-record' ? 'Updating…' : 'Save Changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </section>
  );
};
