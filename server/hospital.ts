import { randomInt, randomUUID } from 'node:crypto';
import express, { type NextFunction, type Request, type RequestHandler, type Response, type Router } from 'express';
import { z } from 'zod';
import { requireAuth, requireRoles, type AuthenticatedRequest } from './auth.js';
import { requireCenterPermission } from './centerRbac.js';
import { pool } from './db.js';
import { generateReceiptPdf } from './registrationPdf.js';

type Row = Record<string, unknown>;

export interface HospitalQueryClient {
  query(text: string, values?: unknown[]): Promise<{ rows: Row[] }>;
  connect?: () => Promise<{
    query(text: string, values?: unknown[]): Promise<{ rows: Row[] }>;
    release(): void;
  }>;
}

class HospitalRouteError extends Error {
  constructor(
    public readonly status: number,
    message: string,
    public readonly code?: string,
  ) {
    super(message);
    this.name = 'HospitalRouteError';
  }
}

async function runInTransaction<T>(
  database: HospitalQueryClient,
  fn: (client: { query(text: string, values?: unknown[]): Promise<{ rows: Row[] }> }) => Promise<T>,
): Promise<T> {
  if (typeof database.connect !== 'function') {
    return fn(database);
  }
  const client = await database.connect();
  try {
    await client.query('BEGIN');
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    await client.query('ROLLBACK').catch(() => undefined);
    throw error;
  } finally {
    client.release();
  }
}

const CENTER_ONLY = [requireAuth, requireRoles('center')] as const;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function asyncRoute(handler: (request: Request, response: Response) => Promise<void>): RequestHandler {
  return (request, response, next: NextFunction) => {
    handler(request, response).catch((error: unknown) => {
      if (error instanceof HospitalRouteError) {
        response.status(error.status).json(error.code ? { error: error.message, code: error.code } : { error: error.message });
        return;
      }
      next(error);
    });
  };
}

function toIstDateKey(value: unknown): string | null {
  if (!value) return null;
  const dt = value instanceof Date ? value : new Date(String(value));
  if (Number.isNaN(dt.getTime())) return null;
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(dt);
  const y = parts.find((p) => p.type === 'year')?.value;
  const m = parts.find((p) => p.type === 'month')?.value;
  const d = parts.find((p) => p.type === 'day')?.value;
  return y && m && d ? `${y}-${m}-${d}` : null;
}

function toIso(value: unknown): string {
  if (value instanceof Date) return value.toISOString();
  if (typeof value === 'string' && value.trim()) return value;
  return new Date().toISOString();
}

function generateHospitalCode(prefix: 'P' | 'DOC' | 'ADM' | 'RX' | 'INV'): string {
  return `${prefix}-${randomInt(10000, 99999)}`;
}

async function resolveHospitalOrgType(database: HospitalQueryClient, instituteId: string): Promise<string> {
  const [websiteRes, identRes, profileRes, userRes] = await Promise.all([
    database.query('SELECT organization_type_code FROM institute_websites WHERE institute_id = $1 LIMIT 1', [instituteId]).catch(() => ({ rows: [] as Row[] })),
    database.query('SELECT organization_type_code FROM institute_identifiers WHERE institute_id = $1 LIMIT 1', [instituteId]).catch(() => ({ rows: [] as Row[] })),
    database.query('SELECT institute_type FROM institute_identity_profiles WHERE institute_id = $1 LIMIT 1', [instituteId]).catch(() => ({ rows: [] as Row[] })),
    database.query('SELECT login_id FROM users WHERE id = $1 LIMIT 1', [instituteId]).catch(() => ({ rows: [] as Row[] })),
  ]);

  const candidates = [
    String(websiteRes.rows[0]?.organization_type_code ?? '').trim().toUpperCase(),
    String(identRes.rows[0]?.organization_type_code ?? '').trim().toUpperCase(),
    String(profileRes.rows[0]?.institute_type ?? '').trim().toUpperCase(),
  ];
  for (const c of candidates) {
    if (/^ET-00[1-8]$/.test(c)) return c;
  }
  const loginId = String(userRes.rows[0]?.login_id ?? '').trim().toUpperCase();
  if (loginId.includes('-HOS-') || loginId.startsWith('HOS')) return 'ET-003';
  return 'ET-001';
}

async function ensureHospitalInstitute(
  database: HospitalQueryClient,
  request: Request,
  response: Response,
): Promise<string | null> {
  const user = (request as AuthenticatedRequest).user!;
  const orgType = await resolveHospitalOrgType(database, user.id);
  if (orgType !== 'ET-003') {
    response.status(403).json({
      error: 'Hospital Management System is available exclusively for Hospital (ET-003) organizations.',
      code: 'HOSPITAL_ORG_TYPE_FORBIDDEN',
    });
    return null;
  }
  return user.id;
}

export interface HospitalDoctorDto {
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

export interface HospitalWardDto {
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

export interface HospitalPatientDto {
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

export interface HospitalOpdVisitDto {
  id: string;
  patientId: string;
  patientName: string;
  patientCode: string;
  patientAge: number;
  patientGender: 'M' | 'F' | 'O';
  doctorId: string | null;
  doctorName: string;
  department: string;
  visitCategory: 'General' | 'Specialty' | 'Emergency';
  serviceType: string;
  status: 'Waiting' | 'In Progress' | 'Completed' | 'Cancelled';
  visitAt: string;
  notes: string;
}

export interface HospitalLabOrderDto {
  id: string;
  patientId: string;
  patientName: string;
  patientCode: string;
  patientAge: number;
  patientGender: 'M' | 'F' | 'O';
  doctorId: string | null;
  doctorName: string;
  department: string;
  testName: string;
  labCategory: 'Blood' | 'Imaging' | 'Pathology' | 'Other';
  priority: 'Normal' | 'Urgent';
  status: 'Pending' | 'Sample Collected' | 'In Progress' | 'Completed' | 'Cancelled';
  orderedAt: string;
  resultSummary: string;
}

export interface HospitalActivityRecord {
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

export function classifyWardStatus(occupiedBeds: number, totalBeds: number): { occupancyPercent: number; status: 'Empty' | 'Optimal' | 'High' | 'Busy' } {
  if (totalBeds <= 0 || occupiedBeds <= 0) {
    return { occupancyPercent: 0, status: 'Empty' };
  }
  const pct = Math.min(100, Math.round((occupiedBeds / totalBeds) * 100));
  if (pct > 90) return { occupancyPercent: pct, status: 'Busy' };
  if (pct >= 80) return { occupancyPercent: pct, status: 'High' };
  return { occupancyPercent: pct, status: 'Optimal' };
}

function mapDoctor(row: Row): HospitalDoctorDto {
  return {
    id: String(row.id),
    doctorCode: String(row.doctor_code ?? ''),
    fullName: String(row.full_name ?? ''),
    department: String(row.department ?? ''),
    specialization: String(row.specialization ?? ''),
    assignment: row.assignment === 'Wards & ER' ? 'Wards & ER' : 'OPD',
    dutyStatus: row.duty_status === 'on_call' ? 'on_call' : row.duty_status === 'off_duty' ? 'off_duty' : 'on_duty',
    phone: String(row.phone ?? ''),
    email: String(row.email ?? ''),
    createdAt: toIso(row.created_at),
  };
}

function mapWard(row: Row): HospitalWardDto {
  const totalBeds = Math.max(1, Number(row.total_beds ?? 1));
  const occupiedBeds = Math.max(0, Math.min(totalBeds, Number(row.occupied_beds ?? 0)));
  const { occupancyPercent, status } = classifyWardStatus(occupiedBeds, totalBeds);
  const wardTypeRaw = String(row.ward_type ?? 'General');
  const wardType = (['ICU', 'General', 'Emergency', 'Pediatric', 'Maternity', 'Other'].includes(wardTypeRaw)
    ? wardTypeRaw
    : 'Other') as HospitalWardDto['wardType'];
  return {
    id: String(row.id),
    wardName: String(row.ward_name ?? ''),
    wardType,
    totalBeds,
    occupiedBeds,
    occupancyPercent,
    status,
    notes: String(row.notes ?? ''),
    createdAt: toIso(row.created_at),
  };
}

function mapPatient(row: Row): HospitalPatientDto {
  const g = String(row.gender ?? 'O');
  return {
    id: String(row.id),
    patientCode: String(row.patient_code ?? ''),
    fullName: String(row.full_name ?? ''),
    age: Math.max(0, Number(row.age ?? 0)),
    gender: g === 'M' || g === 'F' ? g : 'O',
    phone: String(row.phone ?? ''),
    bloodGroup: String(row.blood_group ?? ''),
    address: String(row.address ?? ''),
    createdAt: toIso(row.created_at),
  };
}

function mapOpdVisit(row: Row): HospitalOpdVisitDto {
  const g = String(row.patient_gender ?? 'O');
  const cat = String(row.visit_category ?? 'General');
  const st = String(row.status ?? 'Waiting');
  return {
    id: String(row.id),
    patientId: String(row.patient_id),
    patientName: String(row.patient_name ?? 'Patient'),
    patientCode: String(row.patient_code ?? ''),
    patientAge: Math.max(0, Number(row.patient_age ?? 0)),
    patientGender: g === 'M' || g === 'F' ? g : 'O',
    doctorId: row.doctor_id ? String(row.doctor_id) : null,
    doctorName: String(row.doctor_name ?? 'Unassigned'),
    department: String(row.department ?? ''),
    visitCategory: cat === 'Specialty' || cat === 'Emergency' ? cat : 'General',
    serviceType: String(row.service_type ?? 'OPD Consultation'),
    status: (['Waiting', 'In Progress', 'Completed', 'Cancelled'].includes(st) ? st : 'Waiting') as HospitalOpdVisitDto['status'],
    visitAt: toIso(row.visit_at),
    notes: String(row.notes ?? ''),
  };
}

function mapLabOrder(row: Row): HospitalLabOrderDto {
  const g = String(row.patient_gender ?? 'O');
  const cat = String(row.lab_category ?? 'Blood');
  const st = String(row.status ?? 'Pending');
  return {
    id: String(row.id),
    patientId: String(row.patient_id),
    patientName: String(row.patient_name ?? 'Patient'),
    patientCode: String(row.patient_code ?? ''),
    patientAge: Math.max(0, Number(row.patient_age ?? 0)),
    patientGender: g === 'M' || g === 'F' ? g : 'O',
    doctorId: row.doctor_id ? String(row.doctor_id) : null,
    doctorName: String(row.doctor_name ?? 'Unassigned'),
    department: String(row.department ?? ''),
    testName: String(row.test_name ?? ''),
    labCategory: (['Blood', 'Imaging', 'Pathology', 'Other'].includes(cat) ? cat : 'Other') as HospitalLabOrderDto['labCategory'],
    priority: row.priority === 'Urgent' ? 'Urgent' : 'Normal',
    status: (['Pending', 'Sample Collected', 'In Progress', 'Completed', 'Cancelled'].includes(st) ? st : 'Pending') as HospitalLabOrderDto['status'],
    orderedAt: toIso(row.ordered_at),
    resultSummary: String(row.result_summary ?? ''),
  };
}

export interface ComputeHospitalDashboardInput {
  doctors: HospitalDoctorDto[];
  wards: HospitalWardDto[];
  patientsCount: number;
  opdVisits: HospitalOpdVisitDto[];
  labOrders: HospitalLabOrderDto[];
  trendPeriod: '7d' | '30d' | '6m';
  now?: Date;
}

export function computeHospitalDashboard(input: ComputeHospitalDashboardInput) {
  const now = input.now ?? new Date();
  const todayIst = toIstDateKey(now) ?? now.toISOString().slice(0, 10);
  const yesterdayDt = new Date(now.getTime() - 24 * 60 * 60 * 1000);
  const yesterdayIst = toIstDateKey(yesterdayDt) ?? yesterdayDt.toISOString().slice(0, 10);

  const nonCancelledOpd = input.opdVisits.filter((v) => v.status !== 'Cancelled');
  const todayOpd = nonCancelledOpd.filter((v) => toIstDateKey(v.visitAt) === todayIst);
  const yesterdayOpd = nonCancelledOpd.filter((v) => toIstDateKey(v.visitAt) === yesterdayIst);

  const todayOpdCount = todayOpd.length;
  const yesterdayOpdCount = yesterdayOpd.length;
  const opdDeltaPercent =
    yesterdayOpdCount > 0
      ? Number((((todayOpdCount - yesterdayOpdCount) / yesterdayOpdCount) * 100).toFixed(1))
      : null;

  const generalOpdToday = todayOpd.filter((v) => v.visitCategory === 'General').length;
  const specialtyOpdToday = todayOpd.filter((v) => v.visitCategory !== 'General').length;

  // Sparkline: last 7 days IST counts
  const dayCounts = new Map<string, number>();
  for (const v of nonCancelledOpd) {
    const dk = toIstDateKey(v.visitAt);
    if (dk) dayCounts.set(dk, (dayCounts.get(dk) ?? 0) + 1);
  }

  const weekdayFmt = new Intl.DateTimeFormat('en-IN', { timeZone: 'Asia/Kolkata', weekday: 'short' });
  const dayLabelFmt = new Intl.DateTimeFormat('en-IN', { timeZone: 'Asia/Kolkata', day: '2-digit', month: 'short' });
  const monthLabelFmt = new Intl.DateTimeFormat('en-IN', { timeZone: 'Asia/Kolkata', month: 'short' });

  const sparkline7d: number[] = [];
  for (let i = 6; i >= 0; i -= 1) {
    const dt = new Date(now.getTime() - i * 24 * 60 * 60 * 1000);
    const dk = toIstDateKey(dt) ?? '';
    sparkline7d.push(dayCounts.get(dk) ?? 0);
  }

  const trendPoints: Array<{ key: string; label: string; fullLabel: string; count: number }> = [];
  if (input.trendPeriod === '7d') {
    for (let i = 6; i >= 0; i -= 1) {
      const dt = new Date(now.getTime() - i * 24 * 60 * 60 * 1000);
      const dk = toIstDateKey(dt) ?? '';
      trendPoints.push({
        key: dk,
        label: weekdayFmt.format(dt),
        fullLabel: `${weekdayFmt.format(dt)}, ${dayLabelFmt.format(dt)}`,
        count: dayCounts.get(dk) ?? 0,
      });
    }
  } else if (input.trendPeriod === '30d') {
    for (let i = 29; i >= 0; i -= 1) {
      const dt = new Date(now.getTime() - i * 24 * 60 * 60 * 1000);
      const dk = toIstDateKey(dt) ?? '';
      trendPoints.push({
        key: dk,
        label: dayLabelFmt.format(dt),
        fullLabel: dayLabelFmt.format(dt),
        count: dayCounts.get(dk) ?? 0,
      });
    }
  } else {
    const monthCounts = new Map<string, number>();
    for (const v of nonCancelledOpd) {
      const dk = toIstDateKey(v.visitAt);
      if (dk) {
        const mk = dk.slice(0, 7);
        monthCounts.set(mk, (monthCounts.get(mk) ?? 0) + 1);
      }
    }
    const baseYear = Number(todayIst.slice(0, 4));
    const baseMonth = Number(todayIst.slice(5, 7)) - 1;
    for (let offset = 5; offset >= 0; offset -= 1) {
      const dt = new Date(Date.UTC(baseYear, baseMonth - offset, 15));
      const mk = `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}`;
      const label = monthLabelFmt.format(dt);
      trendPoints.push({
        key: mk,
        label,
        fullLabel: `${label} ${dt.getUTCFullYear()}`,
        count: monthCounts.get(mk) ?? 0,
      });
    }
  }

  // Doctors summary
  const activeDoctors = input.doctors.filter((d) => d.dutyStatus !== 'off_duty');
  const onDutyCount = input.doctors.filter((d) => d.dutyStatus === 'on_duty').length;
  const onCallCount = input.doctors.filter((d) => d.dutyStatus === 'on_call').length;
  const opdDoctorsCount = activeDoctors.filter((d) => d.assignment === 'OPD').length;
  const wardsErDoctorsCount = activeDoctors.filter((d) => d.assignment === 'Wards & ER').length;
  const doctorAvatars = activeDoctors.slice(0, 5).map((d) => ({
    id: d.id,
    fullName: d.fullName,
    department: d.department,
    initials: d.fullName
      .replace(/^dr\.?\s+/i, '')
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase() ?? '')
      .join('') || 'DR',
  }));

  // Wards summary
  const totalBeds = input.wards.reduce((sum, w) => sum + w.totalBeds, 0);
  const occupiedBeds = input.wards.reduce((sum, w) => sum + w.occupiedBeds, 0);
  const occupancyPercent = totalBeds > 0 ? Number(((occupiedBeds / totalBeds) * 100).toFixed(1)) : 0;
  const icuOccupied = input.wards.filter((w) => w.wardType === 'ICU').reduce((sum, w) => sum + w.occupiedBeds, 0);
  const nonIcuOccupied = Math.max(0, occupiedBeds - icuOccupied);

  // Labs summary
  const pendingLabs = input.labOrders.filter((l) => !['Completed', 'Cancelled'].includes(l.status));
  const urgentPendingLabs = pendingLabs.filter((l) => l.priority === 'Urgent').length;
  const bloodPendingLabs = pendingLabs.filter((l) => l.labCategory === 'Blood').length;
  const imagingPendingLabs = pendingLabs.filter((l) => l.labCategory === 'Imaging').length;

  // Unified recent appointments & lab tests feed
  const recentRecords: HospitalActivityRecord[] = [
    ...input.opdVisits.map((v): HospitalActivityRecord => ({
      id: v.id,
      recordKind: 'opd',
      patientId: v.patientId,
      patientName: v.patientName,
      patientCode: v.patientCode,
      age: v.patientAge,
      gender: v.patientGender,
      department: v.department,
      doctorId: v.doctorId,
      doctorName: v.doctorName,
      serviceType: v.serviceType,
      category: v.visitCategory,
      priority: v.visitCategory === 'Emergency' ? 'Urgent' : 'Normal',
      status: v.status,
      occurredAt: v.visitAt,
      notes: v.notes,
    })),
    ...input.labOrders.map((l): HospitalActivityRecord => ({
      id: l.id,
      recordKind: 'lab',
      patientId: l.patientId,
      patientName: l.patientName,
      patientCode: l.patientCode,
      age: l.patientAge,
      gender: l.patientGender,
      department: l.department,
      doctorId: l.doctorId,
      doctorName: l.doctorName,
      serviceType: `Lab – ${l.testName}`,
      category: l.labCategory,
      priority: l.priority,
      status: l.status,
      occurredAt: l.orderedAt,
      notes: l.resultSummary,
    })),
  ].sort((a, b) => new Date(b.occurredAt).getTime() - new Date(a.occurredAt).getTime());

  return {
    todayIst,
    timezone: 'Asia/Kolkata' as const,
    totalPatients: input.patientsCount,
    kpis: {
      opd: {
        todayCount: todayOpdCount,
        yesterdayCount: yesterdayOpdCount,
        deltaPercent: opdDeltaPercent,
        generalCount: generalOpdToday,
        specialtyCount: specialtyOpdToday,
        sparkline: sparkline7d,
      },
      doctors: {
        activeCount: activeDoctors.length,
        totalCount: input.doctors.length,
        onDutyCount,
        onCallCount,
        opdCount: opdDoctorsCount,
        wardsErCount: wardsErDoctorsCount,
        avatars: doctorAvatars,
      },
      wards: {
        occupancyPercent,
        occupiedBeds,
        totalBeds,
        icuOccupied,
        generalOccupied: nonIcuOccupied,
        wardCount: input.wards.length,
      },
      labs: {
        pendingCount: pendingLabs.length,
        urgentCount: urgentPendingLabs,
        bloodCount: bloodPendingLabs,
        imagingCount: imagingPendingLabs,
      },
    },
    opdTrend: {
      period: input.trendPeriod,
      hasData: trendPoints.some((p) => p.count > 0),
      points: trendPoints,
    },
    wards: input.wards,
    recentRecords,
  };
}

// ── Zod Schemas ──────────────────────────────────────────────────────────────

const createDoctorSchema = z.object({
  fullName: z.string().trim().min(2, 'Doctor name is required.').max(120),
  department: z.string().trim().min(2, 'Department is required.').max(100),
  specialization: z.string().trim().max(120).optional().default(''),
  assignment: z.enum(['OPD', 'Wards & ER']).optional().default('OPD'),
  dutyStatus: z.enum(['on_duty', 'on_call', 'off_duty']).optional().default('on_duty'),
  phone: z.string().trim().max(30).optional().default(''),
  email: z.string().trim().max(160).optional().default(''),
}).strict();

const updateDoctorSchema = z.object({
  fullName: z.string().trim().min(2).max(120).optional(),
  department: z.string().trim().min(2).max(100).optional(),
  specialization: z.string().trim().max(120).optional(),
  assignment: z.enum(['OPD', 'Wards & ER']).optional(),
  dutyStatus: z.enum(['on_duty', 'on_call', 'off_duty']).optional(),
  phone: z.string().trim().max(30).optional(),
  email: z.string().trim().max(160).optional(),
  removed: z.boolean().optional(),
}).strict();

const createWardSchema = z.object({
  wardName: z.string().trim().min(2, 'Ward name is required.').max(120),
  wardType: z.enum(['ICU', 'General', 'Emergency', 'Pediatric', 'Maternity', 'Other']).default('General'),
  totalBeds: z.coerce.number().int().min(1, 'Total beds must be at least 1.').max(5000),
  occupiedBeds: z.coerce.number().int().min(0).max(5000).optional().default(0),
  notes: z.string().trim().max(500).optional().default(''),
}).strict().refine((v) => v.occupiedBeds <= v.totalBeds, {
  message: 'Occupied beds cannot exceed total beds.',
  path: ['occupiedBeds'],
});

const updateWardSchema = z.object({
  wardName: z.string().trim().min(2).max(120).optional(),
  wardType: z.enum(['ICU', 'General', 'Emergency', 'Pediatric', 'Maternity', 'Other']).optional(),
  totalBeds: z.coerce.number().int().min(1).max(5000).optional(),
  occupiedBeds: z.coerce.number().int().min(0).max(5000).optional(),
  notes: z.string().trim().max(500).optional(),
  removed: z.boolean().optional(),
}).strict();

const createPatientSchema = z.object({
  fullName: z.string().trim().min(2, 'Patient name is required.').max(120),
  age: z.coerce.number().int().min(0).max(150),
  gender: z.enum(['M', 'F', 'O']),
  phone: z.string().trim().max(30).optional().default(''),
  bloodGroup: z.string().trim().max(10).optional().default(''),
  address: z.string().trim().max(300).optional().default(''),
}).strict();

const updatePatientSchema = z.object({
  fullName: z.string().trim().min(2).max(120).optional(),
  age: z.coerce.number().int().min(0).max(150).optional(),
  gender: z.enum(['M', 'F', 'O']).optional(),
  phone: z.string().trim().max(30).optional(),
  bloodGroup: z.string().trim().max(10).optional(),
  address: z.string().trim().max(300).optional(),
  removed: z.boolean().optional(),
}).strict();

const createOpdSchema = z.object({
  patientId: z.string().uuid().optional(),
  patientName: z.string().trim().min(2).max(120).optional(),
  age: z.coerce.number().int().min(0).max(150).optional(),
  gender: z.enum(['M', 'F', 'O']).optional(),
  phone: z.string().trim().max(30).optional().default(''),
  doctorId: z.string().uuid().nullable().optional(),
  department: z.string().trim().min(2, 'Department is required.').max(100),
  visitCategory: z.enum(['General', 'Specialty', 'Emergency']).optional().default('General'),
  serviceType: z.string().trim().min(2).max(120).optional().default('OPD Consultation'),
  status: z.enum(['Waiting', 'In Progress', 'Completed', 'Cancelled']).optional().default('Waiting'),
  notes: z.string().trim().max(1000).optional().default(''),
}).strict().refine(
  (v) => Boolean(v.patientId || (v.patientName && v.age !== undefined && v.gender)),
  { message: 'Select an existing patient or provide patient name, age, and gender.' },
);

const updateOpdSchema = z.object({
  doctorId: z.string().uuid().nullable().optional(),
  department: z.string().trim().min(2).max(100).optional(),
  visitCategory: z.enum(['General', 'Specialty', 'Emergency']).optional(),
  serviceType: z.string().trim().min(2).max(120).optional(),
  status: z.enum(['Waiting', 'In Progress', 'Completed', 'Cancelled']).optional(),
  notes: z.string().trim().max(1000).optional(),
  removed: z.boolean().optional(),
}).strict();

const createLabSchema = z.object({
  patientId: z.string().uuid().optional(),
  patientName: z.string().trim().min(2).max(120).optional(),
  age: z.coerce.number().int().min(0).max(150).optional(),
  gender: z.enum(['M', 'F', 'O']).optional(),
  phone: z.string().trim().max(30).optional().default(''),
  doctorId: z.string().uuid().nullable().optional(),
  department: z.string().trim().min(2, 'Department is required.').max(100),
  testName: z.string().trim().min(2, 'Test name is required.').max(160),
  labCategory: z.enum(['Blood', 'Imaging', 'Pathology', 'Other']).optional().default('Blood'),
  priority: z.enum(['Normal', 'Urgent']).optional().default('Normal'),
  status: z.enum(['Pending', 'Sample Collected', 'In Progress', 'Completed', 'Cancelled']).optional().default('Pending'),
  resultSummary: z.string().trim().max(1000).optional().default(''),
}).strict().refine(
  (v) => Boolean(v.patientId || (v.patientName && v.age !== undefined && v.gender)),
  { message: 'Select an existing patient or provide patient name, age, and gender.' },
);

const updateLabSchema = z.object({
  doctorId: z.string().uuid().nullable().optional(),
  department: z.string().trim().min(2).max(100).optional(),
  testName: z.string().trim().min(2).max(160).optional(),
  labCategory: z.enum(['Blood', 'Imaging', 'Pathology', 'Other']).optional(),
  priority: z.enum(['Normal', 'Urgent']).optional(),
  status: z.enum(['Pending', 'Sample Collected', 'In Progress', 'Completed', 'Cancelled']).optional(),
  resultSummary: z.string().trim().max(1000).optional(),
  removed: z.boolean().optional(),
}).strict();

export function createHospitalRouter(database: HospitalQueryClient = pool): Router {
  const router = express.Router();

  // ── Dashboard Overview ────────────────────────────────────────────────────
  router.get('/center/hospital/dashboard', ...CENTER_ONLY, requireCenterPermission('dashboard:read'), asyncRoute(async (request, response) => {
    const instituteId = await ensureHospitalInstitute(database, request, response);
    if (!instituteId) return;

    const rawPeriod = String(request.query.period ?? '7d').trim();
    const trendPeriod: '7d' | '30d' | '6m' = rawPeriod === '30d' ? '30d' : rawPeriod === '6m' ? '6m' : '7d';

    const [doctorsRes, wardsRes, patientsCountRes, opdRes, labsRes] = await Promise.all([
      database.query(
        `SELECT id, doctor_code, full_name, department, specialization, assignment, duty_status, phone, email, created_at
           FROM hospital_doctors
          WHERE institute_id = $1 AND removed_at IS NULL
          ORDER BY created_at DESC
          LIMIT 500`,
        [instituteId],
      ),
      database.query(
        `SELECT id, ward_name, ward_type, total_beds, occupied_beds, notes, created_at
           FROM hospital_wards
          WHERE institute_id = $1 AND removed_at IS NULL
          ORDER BY CASE ward_type WHEN 'ICU' THEN 0 WHEN 'General' THEN 1 WHEN 'Emergency' THEN 2 WHEN 'Pediatric' THEN 3 WHEN 'Maternity' THEN 4 ELSE 5 END, ward_name ASC
          LIMIT 200`,
        [instituteId],
      ),
      database.query(
        `SELECT count(*)::int AS cnt FROM hospital_patients WHERE institute_id = $1 AND removed_at IS NULL`,
        [instituteId],
      ),
      database.query(
        `SELECT v.id, v.patient_id, v.doctor_id, v.department, v.visit_category, v.service_type, v.status, v.visit_at, v.notes,
                p.full_name AS patient_name, p.patient_code, p.age AS patient_age, p.gender AS patient_gender,
                d.full_name AS doctor_name
           FROM hospital_opd_visits v
           JOIN hospital_patients p ON p.id = v.patient_id
           LEFT JOIN hospital_doctors d ON d.id = v.doctor_id
          WHERE v.institute_id = $1 AND v.removed_at IS NULL
          ORDER BY v.visit_at DESC
          LIMIT 1000`,
        [instituteId],
      ),
      database.query(
        `SELECT l.id, l.patient_id, l.doctor_id, l.department, l.test_name, l.lab_category, l.priority, l.status, l.ordered_at, l.result_summary,
                p.full_name AS patient_name, p.patient_code, p.age AS patient_age, p.gender AS patient_gender,
                d.full_name AS doctor_name
           FROM hospital_lab_orders l
           JOIN hospital_patients p ON p.id = l.patient_id
           LEFT JOIN hospital_doctors d ON d.id = l.doctor_id
          WHERE l.institute_id = $1 AND l.removed_at IS NULL
          ORDER BY l.ordered_at DESC
          LIMIT 1000`,
        [instituteId],
      ),
    ]);

    const payload = computeHospitalDashboard({
      doctors: doctorsRes.rows.map(mapDoctor),
      wards: wardsRes.rows.map(mapWard),
      patientsCount: Number(patientsCountRes.rows[0]?.cnt ?? 0) || 0,
      opdVisits: opdRes.rows.map(mapOpdVisit),
      labOrders: labsRes.rows.map(mapLabOrder),
      trendPeriod,
    });

    response.json(payload);
  }));

  // ── Doctors ───────────────────────────────────────────────────────────────
  router.get('/center/hospital/doctors', ...CENTER_ONLY, requireCenterPermission('erp:read'), asyncRoute(async (request, response) => {
    const instituteId = await ensureHospitalInstitute(database, request, response);
    if (!instituteId) return;
    const { rows } = await database.query(
      `SELECT id, doctor_code, full_name, department, specialization, assignment, duty_status, phone, email, created_at
         FROM hospital_doctors
        WHERE institute_id = $1 AND removed_at IS NULL
        ORDER BY created_at DESC
        LIMIT 500`,
      [instituteId],
    );
    response.json({ doctors: rows.map(mapDoctor) });
  }));

  router.post('/center/hospital/doctors', ...CENTER_ONLY, requireCenterPermission('erp:write'), asyncRoute(async (request, response) => {
    const instituteId = await ensureHospitalInstitute(database, request, response);
    if (!instituteId) return;
    const parsed = createDoctorSchema.safeParse(request.body);
    if (!parsed.success) {
      response.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid doctor details.' });
      return;
    }
    const d = parsed.data;
    const { rows } = await database.query(
      `INSERT INTO hospital_doctors
         (id, institute_id, doctor_code, full_name, department, specialization, assignment, duty_status, phone, email)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
       RETURNING id, doctor_code, full_name, department, specialization, assignment, duty_status, phone, email, created_at`,
      [randomUUID(), instituteId, generateHospitalCode('DOC'), d.fullName, d.department, d.specialization, d.assignment, d.dutyStatus, d.phone, d.email],
    );
    response.status(201).json({ doctor: mapDoctor(rows[0]) });
  }));

  router.patch('/center/hospital/doctors/:id', ...CENTER_ONLY, requireCenterPermission('erp:write'), asyncRoute(async (request, response) => {
    const instituteId = await ensureHospitalInstitute(database, request, response);
    if (!instituteId) return;
    const doctorId = String(request.params.id ?? '');
    if (!UUID_RE.test(doctorId)) {
      response.status(400).json({ error: 'Invalid doctor ID.' });
      return;
    }
    const parsed = updateDoctorSchema.safeParse(request.body);
    if (!parsed.success) {
      response.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid doctor update.' });
      return;
    }
    const d = parsed.data;
    const sets: string[] = [];
    const params: unknown[] = [];
    if (d.fullName !== undefined) { params.push(d.fullName); sets.push(`full_name = $${params.length}`); }
    if (d.department !== undefined) { params.push(d.department); sets.push(`department = $${params.length}`); }
    if (d.specialization !== undefined) { params.push(d.specialization); sets.push(`specialization = $${params.length}`); }
    if (d.assignment !== undefined) { params.push(d.assignment); sets.push(`assignment = $${params.length}`); }
    if (d.dutyStatus !== undefined) { params.push(d.dutyStatus); sets.push(`duty_status = $${params.length}`); }
    if (d.phone !== undefined) { params.push(d.phone); sets.push(`phone = $${params.length}`); }
    if (d.email !== undefined) { params.push(d.email); sets.push(`email = $${params.length}`); }
    if (d.removed === true) { sets.push('removed_at = now()'); }
    if (sets.length === 0) {
      response.status(400).json({ error: 'No fields provided to update.' });
      return;
    }
    sets.push('updated_at = now()');
    params.push(doctorId, instituteId);
    const { rows } = await database.query(
      `UPDATE hospital_doctors
          SET ${sets.join(', ')}
        WHERE id = $${params.length - 1} AND institute_id = $${params.length} AND removed_at IS NULL
        RETURNING id, doctor_code, full_name, department, specialization, assignment, duty_status, phone, email, created_at`,
      params,
    );
    if (!rows[0]) {
      response.status(404).json({ error: 'Doctor not found.' });
      return;
    }
    response.json({ doctor: mapDoctor(rows[0]) });
  }));

  // ── Wards ─────────────────────────────────────────────────────────────────
  router.get('/center/hospital/wards', ...CENTER_ONLY, requireCenterPermission('erp:read'), asyncRoute(async (request, response) => {
    const instituteId = await ensureHospitalInstitute(database, request, response);
    if (!instituteId) return;
    const { rows } = await database.query(
      `SELECT id, ward_name, ward_type, total_beds, occupied_beds, notes, created_at
         FROM hospital_wards
        WHERE institute_id = $1 AND removed_at IS NULL
        ORDER BY ward_name ASC
        LIMIT 200`,
      [instituteId],
    );
    response.json({ wards: rows.map(mapWard) });
  }));

  router.post('/center/hospital/wards', ...CENTER_ONLY, requireCenterPermission('erp:write'), asyncRoute(async (request, response) => {
    const instituteId = await ensureHospitalInstitute(database, request, response);
    if (!instituteId) return;
    const parsed = createWardSchema.safeParse(request.body);
    if (!parsed.success) {
      response.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid ward details.' });
      return;
    }
    const d = parsed.data;
    const { rows } = await database.query(
      `INSERT INTO hospital_wards
         (id, institute_id, ward_name, ward_type, total_beds, occupied_beds, notes)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       RETURNING id, ward_name, ward_type, total_beds, occupied_beds, notes, created_at`,
      [randomUUID(), instituteId, d.wardName, d.wardType, d.totalBeds, d.occupiedBeds, d.notes],
    );
    response.status(201).json({ ward: mapWard(rows[0]) });
  }));

  router.patch('/center/hospital/wards/:id', ...CENTER_ONLY, requireCenterPermission('erp:write'), asyncRoute(async (request, response) => {
    const instituteId = await ensureHospitalInstitute(database, request, response);
    if (!instituteId) return;
    const wardId = String(request.params.id ?? '');
    if (!UUID_RE.test(wardId)) {
      response.status(400).json({ error: 'Invalid ward ID.' });
      return;
    }
    const parsed = updateWardSchema.safeParse(request.body);
    if (!parsed.success) {
      response.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid ward update.' });
      return;
    }
    const d = parsed.data;
    const sets: string[] = [];
    const params: unknown[] = [];
    if (d.wardName !== undefined) { params.push(d.wardName); sets.push(`ward_name = $${params.length}`); }
    if (d.wardType !== undefined) { params.push(d.wardType); sets.push(`ward_type = $${params.length}`); }
    if (d.totalBeds !== undefined) { params.push(d.totalBeds); sets.push(`total_beds = $${params.length}`); }
    if (d.occupiedBeds !== undefined) { params.push(d.occupiedBeds); sets.push(`occupied_beds = $${params.length}`); }
    if (d.notes !== undefined) { params.push(d.notes); sets.push(`notes = $${params.length}`); }
    if (d.removed === true) { sets.push('removed_at = now()'); }
    if (sets.length === 0) {
      response.status(400).json({ error: 'No fields provided to update.' });
      return;
    }
    sets.push('updated_at = now()');
    params.push(wardId, instituteId);

    const updatedRow = await runInTransaction(database, async (client) => {
      const existingRes = await client.query(
        `SELECT total_beds, occupied_beds FROM hospital_wards WHERE id = $1 AND institute_id = $2 AND removed_at IS NULL FOR UPDATE`,
        [wardId, instituteId],
      );
      if (!existingRes.rows[0]) {
        throw new HospitalRouteError(404, 'Ward not found.');
      }
      const nextTotal = d.totalBeds ?? Number(existingRes.rows[0].total_beds);
      const nextOccupied = d.occupiedBeds ?? Number(existingRes.rows[0].occupied_beds);
      if (nextOccupied > nextTotal) {
        throw new HospitalRouteError(400, 'Occupied beds cannot exceed total beds.');
      }
      const { rows } = await client.query(
        `UPDATE hospital_wards
            SET ${sets.join(', ')}
          WHERE id = $${params.length - 1} AND institute_id = $${params.length} AND removed_at IS NULL
          RETURNING id, ward_name, ward_type, total_beds, occupied_beds, notes, created_at`,
        params,
      );
      if (!rows[0]) {
        throw new HospitalRouteError(404, 'Ward not found.');
      }
      return rows[0];
    });
    response.json({ ward: mapWard(updatedRow) });
  }));

  // ── Patients ──────────────────────────────────────────────────────────────
  router.get('/center/hospital/patients', ...CENTER_ONLY, requireCenterPermission('erp:read'), asyncRoute(async (request, response) => {
    const instituteId = await ensureHospitalInstitute(database, request, response);
    if (!instituteId) return;
    const { rows } = await database.query(
      `SELECT id, patient_code, full_name, age, gender, phone, blood_group, address, created_at
         FROM hospital_patients
        WHERE institute_id = $1 AND removed_at IS NULL
        ORDER BY created_at DESC
        LIMIT 1000`,
      [instituteId],
    );
    response.json({ patients: rows.map(mapPatient) });
  }));

  router.post('/center/hospital/patients', ...CENTER_ONLY, requireCenterPermission('erp:write'), asyncRoute(async (request, response) => {
    const instituteId = await ensureHospitalInstitute(database, request, response);
    if (!instituteId) return;
    const parsed = createPatientSchema.safeParse(request.body);
    if (!parsed.success) {
      response.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid patient details.' });
      return;
    }
    const d = parsed.data;
    const { rows } = await database.query(
      `INSERT INTO hospital_patients
         (id, institute_id, patient_code, full_name, age, gender, phone, blood_group, address)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
       RETURNING id, patient_code, full_name, age, gender, phone, blood_group, address, created_at`,
      [randomUUID(), instituteId, generateHospitalCode('P'), d.fullName, d.age, d.gender, d.phone, d.bloodGroup, d.address],
    );
    response.status(201).json({ patient: mapPatient(rows[0]) });
  }));

  router.patch('/center/hospital/patients/:id', ...CENTER_ONLY, requireCenterPermission('erp:write'), asyncRoute(async (request, response) => {
    const instituteId = await ensureHospitalInstitute(database, request, response);
    if (!instituteId) return;
    const patientId = String(request.params.id ?? '');
    if (!UUID_RE.test(patientId)) {
      response.status(400).json({ error: 'Invalid patient ID.' });
      return;
    }
    const parsed = updatePatientSchema.safeParse(request.body);
    if (!parsed.success) {
      response.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid patient update.' });
      return;
    }
    const d = parsed.data;
    const sets: string[] = [];
    const params: unknown[] = [];
    if (d.fullName !== undefined) { params.push(d.fullName); sets.push(`full_name = $${params.length}`); }
    if (d.age !== undefined) { params.push(d.age); sets.push(`age = $${params.length}`); }
    if (d.gender !== undefined) { params.push(d.gender); sets.push(`gender = $${params.length}`); }
    if (d.phone !== undefined) { params.push(d.phone); sets.push(`phone = $${params.length}`); }
    if (d.bloodGroup !== undefined) { params.push(d.bloodGroup); sets.push(`blood_group = $${params.length}`); }
    if (d.address !== undefined) { params.push(d.address); sets.push(`address = $${params.length}`); }
    if (d.removed === true) { sets.push('removed_at = now()'); }
    if (sets.length === 0) {
      response.status(400).json({ error: 'No fields provided to update.' });
      return;
    }
    sets.push('updated_at = now()');
    params.push(patientId, instituteId);
    const { rows } = await database.query(
      `UPDATE hospital_patients
          SET ${sets.join(', ')}
        WHERE id = $${params.length - 1} AND institute_id = $${params.length} AND removed_at IS NULL
        RETURNING id, patient_code, full_name, age, gender, phone, blood_group, address, created_at`,
      params,
    );
    if (!rows[0]) {
      response.status(404).json({ error: 'Patient not found.' });
      return;
    }
    response.json({ patient: mapPatient(rows[0]) });
  }));

  // ── OPD Visits ────────────────────────────────────────────────────────────
  router.get('/center/hospital/opd', ...CENTER_ONLY, requireCenterPermission('erp:read'), asyncRoute(async (request, response) => {
    const instituteId = await ensureHospitalInstitute(database, request, response);
    if (!instituteId) return;
    const { rows } = await database.query(
      `SELECT v.id, v.patient_id, v.doctor_id, v.department, v.visit_category, v.service_type, v.status, v.visit_at, v.notes,
              p.full_name AS patient_name, p.patient_code, p.age AS patient_age, p.gender AS patient_gender,
              d.full_name AS doctor_name
         FROM hospital_opd_visits v
         JOIN hospital_patients p ON p.id = v.patient_id
         LEFT JOIN hospital_doctors d ON d.id = v.doctor_id
        WHERE v.institute_id = $1 AND v.removed_at IS NULL
        ORDER BY v.visit_at DESC
        LIMIT 1000`,
      [instituteId],
    );
    response.json({ visits: rows.map(mapOpdVisit) });
  }));

  router.post('/center/hospital/opd', ...CENTER_ONLY, requireCenterPermission('erp:write'), asyncRoute(async (request, response) => {
    const instituteId = await ensureHospitalInstitute(database, request, response);
    if (!instituteId) return;
    const parsed = createOpdSchema.safeParse(request.body);
    if (!parsed.success) {
      response.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid OPD registration.' });
      return;
    }
    const d = parsed.data;
    let patientId = d.patientId;
    if (patientId) {
      const pCheck = await database.query(
        'SELECT id FROM hospital_patients WHERE id = $1 AND institute_id = $2 AND removed_at IS NULL LIMIT 1',
        [patientId, instituteId],
      );
      if (!pCheck.rows[0]) {
        response.status(404).json({ error: 'Selected patient was not found.' });
        return;
      }
    } else {
      patientId = randomUUID();
      await database.query(
        `INSERT INTO hospital_patients (id, institute_id, patient_code, full_name, age, gender, phone)
         VALUES ($1, $2, $3, $4, $5, $6, $7)`,
        [patientId, instituteId, generateHospitalCode('P'), d.patientName!, d.age!, d.gender!, d.phone],
      );
    }

    if (d.doctorId) {
      const dCheck = await database.query(
        'SELECT id FROM hospital_doctors WHERE id = $1 AND institute_id = $2 AND removed_at IS NULL LIMIT 1',
        [d.doctorId, instituteId],
      );
      if (!dCheck.rows[0]) {
        response.status(404).json({ error: 'Selected doctor was not found.' });
        return;
      }
    }

    const visitId = randomUUID();
    await database.query(
      `INSERT INTO hospital_opd_visits
         (id, institute_id, patient_id, doctor_id, department, visit_category, service_type, status, notes)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
      [visitId, instituteId, patientId, d.doctorId ?? null, d.department, d.visitCategory, d.serviceType, d.status, d.notes],
    );

    const { rows } = await database.query(
      `SELECT v.id, v.patient_id, v.doctor_id, v.department, v.visit_category, v.service_type, v.status, v.visit_at, v.notes,
              p.full_name AS patient_name, p.patient_code, p.age AS patient_age, p.gender AS patient_gender,
              d.full_name AS doctor_name
         FROM hospital_opd_visits v
         JOIN hospital_patients p ON p.id = v.patient_id
         LEFT JOIN hospital_doctors d ON d.id = v.doctor_id
        WHERE v.id = $1 AND v.institute_id = $2
        LIMIT 1`,
      [visitId, instituteId],
    );
    response.status(201).json({ visit: mapOpdVisit(rows[0]) });
  }));

  router.patch('/center/hospital/opd/:id', ...CENTER_ONLY, requireCenterPermission('erp:write'), asyncRoute(async (request, response) => {
    const instituteId = await ensureHospitalInstitute(database, request, response);
    if (!instituteId) return;
    const visitId = String(request.params.id ?? '');
    if (!UUID_RE.test(visitId)) {
      response.status(400).json({ error: 'Invalid OPD visit ID.' });
      return;
    }
    const parsed = updateOpdSchema.safeParse(request.body);
    if (!parsed.success) {
      response.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid OPD update.' });
      return;
    }
    const d = parsed.data;
    if (d.doctorId) {
      const dCheck = await database.query(
        'SELECT id FROM hospital_doctors WHERE id = $1 AND institute_id = $2 AND removed_at IS NULL LIMIT 1',
        [d.doctorId, instituteId],
      );
      if (!dCheck.rows[0]) {
        response.status(404).json({ error: 'Selected doctor was not found.' });
        return;
      }
    }
    const sets: string[] = [];
    const params: unknown[] = [];
    if (d.doctorId !== undefined) { params.push(d.doctorId); sets.push(`doctor_id = $${params.length}`); }
    if (d.department !== undefined) { params.push(d.department); sets.push(`department = $${params.length}`); }
    if (d.visitCategory !== undefined) { params.push(d.visitCategory); sets.push(`visit_category = $${params.length}`); }
    if (d.serviceType !== undefined) { params.push(d.serviceType); sets.push(`service_type = $${params.length}`); }
    if (d.status !== undefined) { params.push(d.status); sets.push(`status = $${params.length}`); }
    if (d.notes !== undefined) { params.push(d.notes); sets.push(`notes = $${params.length}`); }
    if (d.removed === true) { sets.push('removed_at = now()'); }
    if (sets.length === 0) {
      response.status(400).json({ error: 'No fields provided to update.' });
      return;
    }
    sets.push('updated_at = now()');
    params.push(visitId, instituteId);
    const updated = await database.query(
      `UPDATE hospital_opd_visits
          SET ${sets.join(', ')}
        WHERE id = $${params.length - 1} AND institute_id = $${params.length} AND removed_at IS NULL
        RETURNING id`,
      params,
    );
    if (!updated.rows[0]) {
      response.status(404).json({ error: 'OPD visit not found.' });
      return;
    }
    const { rows } = await database.query(
      `SELECT v.id, v.patient_id, v.doctor_id, v.department, v.visit_category, v.service_type, v.status, v.visit_at, v.notes,
              p.full_name AS patient_name, p.patient_code, p.age AS patient_age, p.gender AS patient_gender,
              d.full_name AS doctor_name
         FROM hospital_opd_visits v
         JOIN hospital_patients p ON p.id = v.patient_id
         LEFT JOIN hospital_doctors d ON d.id = v.doctor_id
        WHERE v.id = $1 AND v.institute_id = $2
        LIMIT 1`,
      [visitId, instituteId],
    );
    response.json({ visit: mapOpdVisit(rows[0]) });
  }));

  // ── Lab Orders ────────────────────────────────────────────────────────────
  router.get('/center/hospital/labs', ...CENTER_ONLY, requireCenterPermission('erp:read'), asyncRoute(async (request, response) => {
    const instituteId = await ensureHospitalInstitute(database, request, response);
    if (!instituteId) return;
    const { rows } = await database.query(
      `SELECT l.id, l.patient_id, l.doctor_id, l.department, l.test_name, l.lab_category, l.priority, l.status, l.ordered_at, l.result_summary,
              p.full_name AS patient_name, p.patient_code, p.age AS patient_age, p.gender AS patient_gender,
              d.full_name AS doctor_name
         FROM hospital_lab_orders l
         JOIN hospital_patients p ON p.id = l.patient_id
         LEFT JOIN hospital_doctors d ON d.id = l.doctor_id
        WHERE l.institute_id = $1 AND l.removed_at IS NULL
        ORDER BY l.ordered_at DESC
        LIMIT 1000`,
      [instituteId],
    );
    response.json({ labs: rows.map(mapLabOrder) });
  }));

  router.post('/center/hospital/labs', ...CENTER_ONLY, requireCenterPermission('erp:write'), asyncRoute(async (request, response) => {
    const instituteId = await ensureHospitalInstitute(database, request, response);
    if (!instituteId) return;
    const parsed = createLabSchema.safeParse(request.body);
    if (!parsed.success) {
      response.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid lab order.' });
      return;
    }
    const d = parsed.data;
    let patientId = d.patientId;
    if (patientId) {
      const pCheck = await database.query(
        'SELECT id FROM hospital_patients WHERE id = $1 AND institute_id = $2 AND removed_at IS NULL LIMIT 1',
        [patientId, instituteId],
      );
      if (!pCheck.rows[0]) {
        response.status(404).json({ error: 'Selected patient was not found.' });
        return;
      }
    } else {
      patientId = randomUUID();
      await database.query(
        `INSERT INTO hospital_patients (id, institute_id, patient_code, full_name, age, gender, phone)
         VALUES ($1, $2, $3, $4, $5, $6, $7)`,
        [patientId, instituteId, generateHospitalCode('P'), d.patientName!, d.age!, d.gender!, d.phone],
      );
    }

    if (d.doctorId) {
      const dCheck = await database.query(
        'SELECT id FROM hospital_doctors WHERE id = $1 AND institute_id = $2 AND removed_at IS NULL LIMIT 1',
        [d.doctorId, instituteId],
      );
      if (!dCheck.rows[0]) {
        response.status(404).json({ error: 'Selected doctor was not found.' });
        return;
      }
    }

    const labId = randomUUID();
    await database.query(
      `INSERT INTO hospital_lab_orders
         (id, institute_id, patient_id, doctor_id, department, test_name, lab_category, priority, status, result_summary)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
      [labId, instituteId, patientId, d.doctorId ?? null, d.department, d.testName, d.labCategory, d.priority, d.status, d.resultSummary],
    );

    const { rows } = await database.query(
      `SELECT l.id, l.patient_id, l.doctor_id, l.department, l.test_name, l.lab_category, l.priority, l.status, l.ordered_at, l.result_summary,
              p.full_name AS patient_name, p.patient_code, p.age AS patient_age, p.gender AS patient_gender,
              d.full_name AS doctor_name
         FROM hospital_lab_orders l
         JOIN hospital_patients p ON p.id = l.patient_id
         LEFT JOIN hospital_doctors d ON d.id = l.doctor_id
        WHERE l.id = $1 AND l.institute_id = $2
        LIMIT 1`,
      [labId, instituteId],
    );
    response.status(201).json({ lab: mapLabOrder(rows[0]) });
  }));

  router.patch('/center/hospital/labs/:id', ...CENTER_ONLY, requireCenterPermission('erp:write'), asyncRoute(async (request, response) => {
    const instituteId = await ensureHospitalInstitute(database, request, response);
    if (!instituteId) return;
    const labId = String(request.params.id ?? '');
    if (!UUID_RE.test(labId)) {
      response.status(400).json({ error: 'Invalid lab order ID.' });
      return;
    }
    const parsed = updateLabSchema.safeParse(request.body);
    if (!parsed.success) {
      response.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid lab update.' });
      return;
    }
    const d = parsed.data;
    if (d.doctorId) {
      const dCheck = await database.query(
        'SELECT id FROM hospital_doctors WHERE id = $1 AND institute_id = $2 AND removed_at IS NULL LIMIT 1',
        [d.doctorId, instituteId],
      );
      if (!dCheck.rows[0]) {
        response.status(404).json({ error: 'Selected doctor was not found.' });
        return;
      }
    }
    const sets: string[] = [];
    const params: unknown[] = [];
    if (d.doctorId !== undefined) { params.push(d.doctorId); sets.push(`doctor_id = $${params.length}`); }
    if (d.department !== undefined) { params.push(d.department); sets.push(`department = $${params.length}`); }
    if (d.testName !== undefined) { params.push(d.testName); sets.push(`test_name = $${params.length}`); }
    if (d.labCategory !== undefined) { params.push(d.labCategory); sets.push(`lab_category = $${params.length}`); }
    if (d.priority !== undefined) { params.push(d.priority); sets.push(`priority = $${params.length}`); }
    if (d.status !== undefined) { params.push(d.status); sets.push(`status = $${params.length}`); }
    if (d.resultSummary !== undefined) { params.push(d.resultSummary); sets.push(`result_summary = $${params.length}`); }
    if (d.removed === true) { sets.push('removed_at = now()'); }
    if (sets.length === 0) {
      response.status(400).json({ error: 'No fields provided to update.' });
      return;
    }
    sets.push('updated_at = now()');
    params.push(labId, instituteId);
    const updated = await database.query(
      `UPDATE hospital_lab_orders
          SET ${sets.join(', ')}
        WHERE id = $${params.length - 1} AND institute_id = $${params.length} AND removed_at IS NULL
        RETURNING id`,
      params,
    );
    if (!updated.rows[0]) {
      response.status(404).json({ error: 'Lab order not found.' });
      return;
    }
    const { rows } = await database.query(
      `SELECT l.id, l.patient_id, l.doctor_id, l.department, l.test_name, l.lab_category, l.priority, l.status, l.ordered_at, l.result_summary,
              p.full_name AS patient_name, p.patient_code, p.age AS patient_age, p.gender AS patient_gender,
              d.full_name AS doctor_name
         FROM hospital_lab_orders l
         JOIN hospital_patients p ON p.id = l.patient_id
         LEFT JOIN hospital_doctors d ON d.id = l.doctor_id
        WHERE l.id = $1 AND l.institute_id = $2
        LIMIT 1`,
      [labId, instituteId],
    );
    response.json({ lab: mapLabOrder(rows[0]) });
  }));

  // ── Phase 2: IPD Admissions & Discharge ───────────────────────────────────
  const createAdmissionSchema = z.object({
    patientId: z.string().uuid().optional(),
    patientName: z.string().trim().min(2).max(120).optional(),
    age: z.coerce.number().int().min(0).max(150).optional(),
    gender: z.enum(['M', 'F', 'O']).optional(),
    phone: z.string().trim().max(30).optional().default(''),
    doctorId: z.string().uuid().nullable().optional(),
    wardId: z.string().uuid().nullable().optional(),
    bedNumber: z.string().trim().max(40).optional().default(''),
    diagnosis: z.string().trim().min(2, 'Primary diagnosis is required.').max(500),
  }).strict().refine(
    (v) => Boolean(v.patientId || (v.patientName && v.age !== undefined && v.gender)),
    { message: 'Select an existing patient or provide patient name, age, and gender.' },
  );

  const updateAdmissionSchema = z.object({
    wardId: z.string().uuid().nullable().optional(),
    doctorId: z.string().uuid().nullable().optional(),
    bedNumber: z.string().trim().max(40).optional(),
    diagnosis: z.string().trim().min(2).max(500).optional(),
    status: z.enum(['Admitted', 'Discharged', 'Transferred']).optional(),
    dischargeSummary: z.string().trim().max(2000).optional(),
    removed: z.boolean().optional(),
  }).strict();

  function mapAdmission(row: Row) {
    const g = String(row.patient_gender ?? 'O');
    const st = String(row.status ?? 'Admitted');
    return {
      id: String(row.id),
      admissionCode: String(row.admission_code ?? ''),
      patientId: String(row.patient_id),
      patientName: String(row.patient_name ?? 'Patient'),
      patientCode: String(row.patient_code ?? ''),
      patientAge: Math.max(0, Number(row.patient_age ?? 0)),
      patientGender: (g === 'M' || g === 'F' ? g : 'O') as 'M' | 'F' | 'O',
      doctorId: row.doctor_id ? String(row.doctor_id) : null,
      doctorName: String(row.doctor_name ?? 'Unassigned'),
      wardId: row.ward_id ? String(row.ward_id) : null,
      wardName: String(row.ward_name ?? 'Unassigned'),
      bedNumber: String(row.bed_number ?? ''),
      diagnosis: String(row.diagnosis ?? ''),
      status: (['Admitted', 'Discharged', 'Transferred'].includes(st) ? st : 'Admitted') as 'Admitted' | 'Discharged' | 'Transferred',
      admittedAt: toIso(row.admitted_at),
      dischargedAt: row.discharged_at ? toIso(row.discharged_at) : null,
      dischargeSummary: String(row.discharge_summary ?? ''),
    };
  }

  router.get('/center/hospital/admissions', ...CENTER_ONLY, requireCenterPermission('erp:read'), asyncRoute(async (request, response) => {
    const instituteId = await ensureHospitalInstitute(database, request, response);
    if (!instituteId) return;
    const { rows } = await database.query(
      `SELECT a.id, a.admission_code, a.patient_id, a.doctor_id, a.ward_id, a.bed_number, a.diagnosis, a.status,
              a.admitted_at, a.discharged_at, a.discharge_summary,
              p.full_name AS patient_name, p.patient_code, p.age AS patient_age, p.gender AS patient_gender,
              d.full_name AS doctor_name, w.ward_name
         FROM hospital_admissions a
         JOIN hospital_patients p ON p.id = a.patient_id
         LEFT JOIN hospital_doctors d ON d.id = a.doctor_id
         LEFT JOIN hospital_wards w ON w.id = a.ward_id
        WHERE a.institute_id = $1 AND a.removed_at IS NULL
        ORDER BY a.admitted_at DESC
        LIMIT 500`,
      [instituteId],
    );
    response.json({ admissions: rows.map(mapAdmission) });
  }));

  router.post('/center/hospital/admissions', ...CENTER_ONLY, requireCenterPermission('erp:write'), asyncRoute(async (request, response) => {
    const instituteId = await ensureHospitalInstitute(database, request, response);
    if (!instituteId) return;
    const parsed = createAdmissionSchema.safeParse(request.body);
    if (!parsed.success) {
      response.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid IPD admission details.' });
      return;
    }
    const d = parsed.data;

    const createdRow = await runInTransaction(database, async (client) => {
      let patientId = d.patientId;
      if (patientId) {
        const pCheck = await client.query(
          'SELECT id FROM hospital_patients WHERE id = $1 AND institute_id = $2 AND removed_at IS NULL LIMIT 1',
          [patientId, instituteId],
        );
        if (!pCheck.rows[0]) {
          throw new HospitalRouteError(404, 'Selected patient was not found.');
        }
      } else {
        patientId = randomUUID();
        await client.query(
          `INSERT INTO hospital_patients (id, institute_id, patient_code, full_name, age, gender, phone)
           VALUES ($1, $2, $3, $4, $5, $6, $7)`,
          [patientId, instituteId, generateHospitalCode('P'), d.patientName!, d.age!, d.gender!, d.phone],
        );
      }

      if (d.doctorId) {
        const dCheck = await client.query(
          'SELECT id FROM hospital_doctors WHERE id = $1 AND institute_id = $2 AND removed_at IS NULL LIMIT 1',
          [d.doctorId, instituteId],
        );
        if (!dCheck.rows[0]) {
          throw new HospitalRouteError(404, 'Selected doctor was not found.');
        }
      }

      if (d.wardId) {
        const wCheck = await client.query(
          'SELECT id, total_beds, occupied_beds FROM hospital_wards WHERE id = $1 AND institute_id = $2 AND removed_at IS NULL FOR UPDATE',
          [d.wardId, instituteId],
        );
        if (!wCheck.rows[0]) {
          throw new HospitalRouteError(404, 'Selected ward was not found.');
        }
        const totalBeds = Number(wCheck.rows[0].total_beds ?? 0);
        const occupiedBeds = Number(wCheck.rows[0].occupied_beds ?? 0);
        if (occupiedBeds >= totalBeds) {
          throw new HospitalRouteError(409, 'Selected ward has no available beds.', 'WARD_FULL');
        }
        const incRes = await client.query(
          'UPDATE hospital_wards SET occupied_beds = occupied_beds + 1, updated_at = now() WHERE id = $1 AND institute_id = $2 AND occupied_beds < total_beds RETURNING id',
          [d.wardId, instituteId],
        );
        if (!incRes.rows[0]) {
          throw new HospitalRouteError(409, 'Selected ward has no available beds.', 'WARD_FULL');
        }
      }

      const admissionId = randomUUID();
      await client.query(
        `INSERT INTO hospital_admissions
           (id, institute_id, admission_code, patient_id, doctor_id, ward_id, bed_number, diagnosis, status)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'Admitted')`,
        [admissionId, instituteId, generateHospitalCode('ADM'), patientId, d.doctorId ?? null, d.wardId ?? null, d.bedNumber, d.diagnosis],
      );

      const { rows } = await client.query(
        `SELECT a.id, a.admission_code, a.patient_id, a.doctor_id, a.ward_id, a.bed_number, a.diagnosis, a.status,
                a.admitted_at, a.discharged_at, a.discharge_summary,
                p.full_name AS patient_name, p.patient_code, p.age AS patient_age, p.gender AS patient_gender,
                d.full_name AS doctor_name, w.ward_name
           FROM hospital_admissions a
           JOIN hospital_patients p ON p.id = a.patient_id
           LEFT JOIN hospital_doctors d ON d.id = a.doctor_id
           LEFT JOIN hospital_wards w ON w.id = a.ward_id
          WHERE a.id = $1 AND a.institute_id = $2
          LIMIT 1`,
        [admissionId, instituteId],
      );
      return rows[0];
    });
    response.status(201).json({ admission: mapAdmission(createdRow) });
  }));

  router.patch('/center/hospital/admissions/:id', ...CENTER_ONLY, requireCenterPermission('erp:write'), asyncRoute(async (request, response) => {
    const instituteId = await ensureHospitalInstitute(database, request, response);
    if (!instituteId) return;
    const admissionId = String(request.params.id ?? '');
    if (!UUID_RE.test(admissionId)) {
      response.status(400).json({ error: 'Invalid admission ID.' });
      return;
    }
    const parsed = updateAdmissionSchema.safeParse(request.body);
    if (!parsed.success) {
      response.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid admission update.' });
      return;
    }
    const d = parsed.data;
    const sets: string[] = [];
    const params: unknown[] = [];
    if (d.wardId !== undefined) { params.push(d.wardId); sets.push(`ward_id = $${params.length}`); }
    if (d.doctorId !== undefined) { params.push(d.doctorId); sets.push(`doctor_id = $${params.length}`); }
    if (d.bedNumber !== undefined) { params.push(d.bedNumber); sets.push(`bed_number = $${params.length}`); }
    if (d.diagnosis !== undefined) { params.push(d.diagnosis); sets.push(`diagnosis = $${params.length}`); }
    if (d.status !== undefined) {
      params.push(d.status);
      sets.push(`status = $${params.length}`);
      if (d.status === 'Discharged') sets.push('discharged_at = COALESCE(discharged_at, now())');
    }
    if (d.dischargeSummary !== undefined) { params.push(d.dischargeSummary); sets.push(`discharge_summary = $${params.length}`); }
    if (d.removed === true) { sets.push('removed_at = now()'); }
    if (sets.length === 0) {
      response.status(400).json({ error: 'No fields provided to update.' });
      return;
    }
    sets.push('updated_at = now()');
    params.push(admissionId, instituteId);

    const updatedRow = await runInTransaction(database, async (client) => {
      const prevRes = await client.query(
        'SELECT status, ward_id FROM hospital_admissions WHERE id = $1 AND institute_id = $2 AND removed_at IS NULL FOR UPDATE',
        [admissionId, instituteId],
      );
      if (!prevRes.rows[0]) {
        throw new HospitalRouteError(404, 'Admission record not found.');
      }
      const prevStatus = String(prevRes.rows[0].status ?? 'Admitted');
      const prevWardId = prevRes.rows[0].ward_id ? String(prevRes.rows[0].ward_id) : null;

      if (d.doctorId) {
        const dCheck = await client.query(
          'SELECT id FROM hospital_doctors WHERE id = $1 AND institute_id = $2 AND removed_at IS NULL LIMIT 1',
          [d.doctorId, instituteId],
        );
        if (!dCheck.rows[0]) {
          throw new HospitalRouteError(404, 'Selected doctor was not found.');
        }
      }

      const wasOccupying = prevStatus === 'Admitted';
      const nextStatus = d.status ?? prevStatus;
      const nextWardId = d.wardId !== undefined ? d.wardId : prevWardId;
      const willOccupy = d.removed !== true && nextStatus === 'Admitted';
      const shouldDecrementPrev = Boolean(wasOccupying && prevWardId && (!willOccupy || nextWardId !== prevWardId));
      const shouldIncrementNext = Boolean(willOccupy && nextWardId && (!wasOccupying || nextWardId !== prevWardId));

      // Lock affected wards in deterministic order to avoid deadlocks on ward transfers.
      const wardsToLock = Array.from(
        new Set([
          ...(shouldDecrementPrev && prevWardId ? [prevWardId] : []),
          ...(d.wardId ? [d.wardId] : []),
          ...(shouldIncrementNext && nextWardId ? [nextWardId] : []),
        ]),
      ).sort();

      const lockedWards = new Map<string, { totalBeds: number; occupiedBeds: number }>();
      for (const wid of wardsToLock) {
        const wRes = await client.query(
          'SELECT id, total_beds, occupied_beds FROM hospital_wards WHERE id = $1 AND institute_id = $2 AND removed_at IS NULL FOR UPDATE',
          [wid, instituteId],
        );
        if (!wRes.rows[0]) {
          if (wid === d.wardId || (shouldIncrementNext && wid === nextWardId)) {
            throw new HospitalRouteError(404, 'Selected ward was not found.');
          }
          continue;
        }
        lockedWards.set(wid, {
          totalBeds: Number(wRes.rows[0].total_beds ?? 0),
          occupiedBeds: Number(wRes.rows[0].occupied_beds ?? 0),
        });
      }

      if (shouldIncrementNext && nextWardId) {
        const targetWard = lockedWards.get(nextWardId);
        if (!targetWard) {
          throw new HospitalRouteError(404, 'Selected ward was not found.');
        }
        if (targetWard.occupiedBeds >= targetWard.totalBeds) {
          throw new HospitalRouteError(409, 'Selected ward has no available beds.', 'WARD_FULL');
        }
      }

      await client.query(
        `UPDATE hospital_admissions SET ${sets.join(', ')} WHERE id = $${params.length - 1} AND institute_id = $${params.length} AND removed_at IS NULL`,
        params,
      );

      if (shouldDecrementPrev && prevWardId && lockedWards.has(prevWardId)) {
        await client.query(
          'UPDATE hospital_wards SET occupied_beds = GREATEST(0, occupied_beds - 1), updated_at = now() WHERE id = $1 AND institute_id = $2',
          [prevWardId, instituteId],
        );
      }

      if (shouldIncrementNext && nextWardId) {
        const incRes = await client.query(
          'UPDATE hospital_wards SET occupied_beds = occupied_beds + 1, updated_at = now() WHERE id = $1 AND institute_id = $2 AND occupied_beds < total_beds RETURNING id',
          [nextWardId, instituteId],
        );
        if (!incRes.rows[0]) {
          throw new HospitalRouteError(409, 'Selected ward has no available beds.', 'WARD_FULL');
        }
      }

      const { rows } = await client.query(
        `SELECT a.id, a.admission_code, a.patient_id, a.doctor_id, a.ward_id, a.bed_number, a.diagnosis, a.status,
                a.admitted_at, a.discharged_at, a.discharge_summary,
                p.full_name AS patient_name, p.patient_code, p.age AS patient_age, p.gender AS patient_gender,
                d.full_name AS doctor_name, w.ward_name
           FROM hospital_admissions a
           JOIN hospital_patients p ON p.id = a.patient_id
           LEFT JOIN hospital_doctors d ON d.id = a.doctor_id
           LEFT JOIN hospital_wards w ON w.id = a.ward_id
          WHERE a.id = $1 AND a.institute_id = $2
          LIMIT 1`,
        [admissionId, instituteId],
      );
      return rows[0] ?? null;
    });
    response.json({ admission: updatedRow ? mapAdmission(updatedRow) : null });
  }));

  // ── Phase 2: Pharmacy Inventory ───────────────────────────────────────────
  const createPharmacySchema = z.object({
    medicineName: z.string().trim().min(2, 'Medicine name is required.').max(160),
    category: z.string().trim().max(60).optional().default('Tablet'),
    batchNumber: z.string().trim().max(60).optional().default(''),
    expiryDate: z.string().trim().max(30).optional().default(''),
    stockQty: z.coerce.number().int().min(0).max(1_000_000).default(0),
    reorderLevel: z.coerce.number().int().min(0).max(100_000).default(20),
    unitPriceInr: z.coerce.number().min(0).max(1_000_000).default(0),
  }).strict();

  const updatePharmacySchema = z.object({
    medicineName: z.string().trim().min(2).max(160).optional(),
    category: z.string().trim().max(60).optional(),
    batchNumber: z.string().trim().max(60).optional(),
    expiryDate: z.string().trim().max(30).optional(),
    stockQty: z.coerce.number().int().min(0).max(1_000_000).optional(),
    reorderLevel: z.coerce.number().int().min(0).max(100_000).optional(),
    unitPriceInr: z.coerce.number().min(0).max(1_000_000).optional(),
    removed: z.boolean().optional(),
  }).strict();

  function mapPharmacyItem(row: Row) {
    const stockQty = Math.max(0, Number(row.stock_qty ?? 0));
    const reorderLevel = Math.max(0, Number(row.reorder_level ?? 20));
    const unitPricePaise = Math.max(0, Number(row.unit_price_paise ?? 0));
    return {
      id: String(row.id),
      skuCode: String(row.sku_code ?? ''),
      medicineName: String(row.medicine_name ?? ''),
      category: String(row.category ?? 'Tablet'),
      batchNumber: String(row.batch_number ?? ''),
      expiryDate: String(row.expiry_date ?? ''),
      stockQty,
      reorderLevel,
      unitPricePaise,
      unitPriceInr: Number((unitPricePaise / 100).toFixed(2)),
      lowStock: stockQty <= reorderLevel,
      createdAt: toIso(row.created_at),
    };
  }

  router.get('/center/hospital/pharmacy', ...CENTER_ONLY, requireCenterPermission('erp:read'), asyncRoute(async (request, response) => {
    const instituteId = await ensureHospitalInstitute(database, request, response);
    if (!instituteId) return;
    const { rows } = await database.query(
      `SELECT id, sku_code, medicine_name, category, batch_number, expiry_date, stock_qty, reorder_level, unit_price_paise, created_at
         FROM hospital_pharmacy_items
        WHERE institute_id = $1 AND removed_at IS NULL
        ORDER BY medicine_name ASC
        LIMIT 1000`,
      [instituteId],
    );
    response.json({ items: rows.map(mapPharmacyItem) });
  }));

  router.post('/center/hospital/pharmacy', ...CENTER_ONLY, requireCenterPermission('erp:write'), asyncRoute(async (request, response) => {
    const instituteId = await ensureHospitalInstitute(database, request, response);
    if (!instituteId) return;
    const parsed = createPharmacySchema.safeParse(request.body);
    if (!parsed.success) {
      response.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid medicine details.' });
      return;
    }
    const d = parsed.data;
    const { rows } = await database.query(
      `INSERT INTO hospital_pharmacy_items
         (id, institute_id, sku_code, medicine_name, category, batch_number, expiry_date, stock_qty, reorder_level, unit_price_paise)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
       RETURNING id, sku_code, medicine_name, category, batch_number, expiry_date, stock_qty, reorder_level, unit_price_paise, created_at`,
      [randomUUID(), instituteId, generateHospitalCode('RX'), d.medicineName, d.category, d.batchNumber, d.expiryDate, d.stockQty, d.reorderLevel, Math.round(d.unitPriceInr * 100)],
    );
    response.status(201).json({ item: mapPharmacyItem(rows[0]) });
  }));

  router.patch('/center/hospital/pharmacy/:id', ...CENTER_ONLY, requireCenterPermission('erp:write'), asyncRoute(async (request, response) => {
    const instituteId = await ensureHospitalInstitute(database, request, response);
    if (!instituteId) return;
    const itemId = String(request.params.id ?? '');
    if (!UUID_RE.test(itemId)) {
      response.status(400).json({ error: 'Invalid pharmacy item ID.' });
      return;
    }
    const parsed = updatePharmacySchema.safeParse(request.body);
    if (!parsed.success) {
      response.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid pharmacy update.' });
      return;
    }
    const d = parsed.data;
    const sets: string[] = [];
    const params: unknown[] = [];
    if (d.medicineName !== undefined) { params.push(d.medicineName); sets.push(`medicine_name = $${params.length}`); }
    if (d.category !== undefined) { params.push(d.category); sets.push(`category = $${params.length}`); }
    if (d.batchNumber !== undefined) { params.push(d.batchNumber); sets.push(`batch_number = $${params.length}`); }
    if (d.expiryDate !== undefined) { params.push(d.expiryDate); sets.push(`expiry_date = $${params.length}`); }
    if (d.stockQty !== undefined) { params.push(d.stockQty); sets.push(`stock_qty = $${params.length}`); }
    if (d.reorderLevel !== undefined) { params.push(d.reorderLevel); sets.push(`reorder_level = $${params.length}`); }
    if (d.unitPriceInr !== undefined) { params.push(Math.round(d.unitPriceInr * 100)); sets.push(`unit_price_paise = $${params.length}`); }
    if (d.removed === true) { sets.push('removed_at = now()'); }
    if (sets.length === 0) {
      response.status(400).json({ error: 'No fields provided to update.' });
      return;
    }
    sets.push('updated_at = now()');
    params.push(itemId, instituteId);
    const { rows } = await database.query(
      `UPDATE hospital_pharmacy_items
          SET ${sets.join(', ')}
        WHERE id = $${params.length - 1} AND institute_id = $${params.length} AND removed_at IS NULL
        RETURNING id, sku_code, medicine_name, category, batch_number, expiry_date, stock_qty, reorder_level, unit_price_paise, created_at`,
      params,
    );
    if (!rows[0]) {
      response.status(404).json({ error: 'Pharmacy item not found.' });
      return;
    }
    response.json({ item: mapPharmacyItem(rows[0]) });
  }));

  // ── Phase 2: Hospital Billing & Invoice PDF ───────────────────────────────
  const createBillSchema = z.object({
    patientId: z.string().uuid().optional(),
    patientName: z.string().trim().min(2).max(120).optional(),
    age: z.coerce.number().int().min(0).max(150).optional(),
    gender: z.enum(['M', 'F', 'O']).optional(),
    phone: z.string().trim().max(30).optional().default(''),
    billType: z.enum(['OPD', 'IPD', 'Lab', 'Pharmacy', 'Other']).default('OPD'),
    description: z.string().trim().min(2, 'Bill description is required.').max(300),
    amountInr: z.coerce.number().min(0).max(100_000_000),
    paymentMode: z.string().trim().max(50).optional().default('Cash'),
    status: z.enum(['Paid', 'Pending', 'Cancelled']).optional().default('Paid'),
  }).strict().refine(
    (v) => Boolean(v.patientId || (v.patientName && v.age !== undefined && v.gender)),
    { message: 'Select an existing patient or provide patient name, age, and gender.' },
  );

  const updateBillSchema = z.object({
    billType: z.enum(['OPD', 'IPD', 'Lab', 'Pharmacy', 'Other']).optional(),
    description: z.string().trim().min(2).max(300).optional(),
    amountInr: z.coerce.number().min(0).max(100_000_000).optional(),
    paymentMode: z.string().trim().max(50).optional(),
    status: z.enum(['Paid', 'Pending', 'Cancelled']).optional(),
    removed: z.boolean().optional(),
  }).strict();

  function mapBill(row: Row) {
    const amountPaise = Math.max(0, Number(row.amount_paise ?? 0));
    const bt = String(row.bill_type ?? 'OPD');
    const st = String(row.status ?? 'Paid');
    return {
      id: String(row.id),
      invoiceNumber: String(row.invoice_number ?? ''),
      patientId: String(row.patient_id),
      patientName: String(row.patient_name ?? 'Patient'),
      patientCode: String(row.patient_code ?? ''),
      billType: (['OPD', 'IPD', 'Lab', 'Pharmacy', 'Other'].includes(bt) ? bt : 'Other') as 'OPD' | 'IPD' | 'Lab' | 'Pharmacy' | 'Other',
      description: String(row.description ?? ''),
      amountPaise,
      amountInr: Number((amountPaise / 100).toFixed(2)),
      paymentMode: String(row.payment_mode ?? 'Cash'),
      status: (['Paid', 'Pending', 'Cancelled'].includes(st) ? st : 'Paid') as 'Paid' | 'Pending' | 'Cancelled',
      billedAt: toIso(row.billed_at),
    };
  }

  router.get('/center/hospital/bills', ...CENTER_ONLY, requireCenterPermission('erp:read'), asyncRoute(async (request, response) => {
    const instituteId = await ensureHospitalInstitute(database, request, response);
    if (!instituteId) return;
    const { rows } = await database.query(
      `SELECT b.id, b.invoice_number, b.patient_id, b.bill_type, b.description, b.amount_paise, b.payment_mode, b.status, b.billed_at,
              p.full_name AS patient_name, p.patient_code
         FROM hospital_bills b
         JOIN hospital_patients p ON p.id = b.patient_id
        WHERE b.institute_id = $1 AND b.removed_at IS NULL
        ORDER BY b.billed_at DESC
        LIMIT 1000`,
      [instituteId],
    );
    response.json({ bills: rows.map(mapBill) });
  }));

  router.post('/center/hospital/bills', ...CENTER_ONLY, requireCenterPermission('erp:write'), asyncRoute(async (request, response) => {
    const instituteId = await ensureHospitalInstitute(database, request, response);
    if (!instituteId) return;
    const parsed = createBillSchema.safeParse(request.body);
    if (!parsed.success) {
      response.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid bill details.' });
      return;
    }
    const d = parsed.data;
    let patientId = d.patientId;
    if (patientId) {
      const pCheck = await database.query(
        'SELECT id FROM hospital_patients WHERE id = $1 AND institute_id = $2 AND removed_at IS NULL LIMIT 1',
        [patientId, instituteId],
      );
      if (!pCheck.rows[0]) {
        response.status(404).json({ error: 'Selected patient was not found.' });
        return;
      }
    } else {
      patientId = randomUUID();
      await database.query(
        `INSERT INTO hospital_patients (id, institute_id, patient_code, full_name, age, gender, phone)
         VALUES ($1, $2, $3, $4, $5, $6, $7)`,
        [patientId, instituteId, generateHospitalCode('P'), d.patientName!, d.age!, d.gender!, d.phone],
      );
    }

    const billId = randomUUID();
    await database.query(
      `INSERT INTO hospital_bills
         (id, institute_id, invoice_number, patient_id, bill_type, description, amount_paise, payment_mode, status)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
      [billId, instituteId, generateHospitalCode('INV'), patientId, d.billType, d.description, Math.round(d.amountInr * 100), d.paymentMode, d.status],
    );

    const { rows } = await database.query(
      `SELECT b.id, b.invoice_number, b.patient_id, b.bill_type, b.description, b.amount_paise, b.payment_mode, b.status, b.billed_at,
              p.full_name AS patient_name, p.patient_code
         FROM hospital_bills b
         JOIN hospital_patients p ON p.id = b.patient_id
        WHERE b.id = $1 AND b.institute_id = $2
        LIMIT 1`,
      [billId, instituteId],
    );
    response.status(201).json({ bill: mapBill(rows[0]) });
  }));

  router.patch('/center/hospital/bills/:id', ...CENTER_ONLY, requireCenterPermission('erp:write'), asyncRoute(async (request, response) => {
    const instituteId = await ensureHospitalInstitute(database, request, response);
    if (!instituteId) return;
    const billId = String(request.params.id ?? '');
    if (!UUID_RE.test(billId)) {
      response.status(400).json({ error: 'Invalid bill ID.' });
      return;
    }
    const parsed = updateBillSchema.safeParse(request.body);
    if (!parsed.success) {
      response.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid bill update.' });
      return;
    }
    const d = parsed.data;
    const sets: string[] = [];
    const params: unknown[] = [];
    if (d.billType !== undefined) { params.push(d.billType); sets.push(`bill_type = $${params.length}`); }
    if (d.description !== undefined) { params.push(d.description); sets.push(`description = $${params.length}`); }
    if (d.amountInr !== undefined) { params.push(Math.round(d.amountInr * 100)); sets.push(`amount_paise = $${params.length}`); }
    if (d.paymentMode !== undefined) { params.push(d.paymentMode); sets.push(`payment_mode = $${params.length}`); }
    if (d.status !== undefined) { params.push(d.status); sets.push(`status = $${params.length}`); }
    if (d.removed === true) { sets.push('removed_at = now()'); }
    if (sets.length === 0) {
      response.status(400).json({ error: 'No fields provided to update.' });
      return;
    }
    sets.push('updated_at = now()');
    params.push(billId, instituteId);
    const updated = await database.query(
      `UPDATE hospital_bills SET ${sets.join(', ')} WHERE id = $${params.length - 1} AND institute_id = $${params.length} AND removed_at IS NULL RETURNING id`,
      params,
    );
    if (!updated.rows[0]) {
      response.status(404).json({ error: 'Bill not found.' });
      return;
    }
    const { rows } = await database.query(
      `SELECT b.id, b.invoice_number, b.patient_id, b.bill_type, b.description, b.amount_paise, b.payment_mode, b.status, b.billed_at,
              p.full_name AS patient_name, p.patient_code
         FROM hospital_bills b
         JOIN hospital_patients p ON p.id = b.patient_id
        WHERE b.id = $1 AND b.institute_id = $2
        LIMIT 1`,
      [billId, instituteId],
    );
    response.json({ bill: mapBill(rows[0]) });
  }));

  router.get('/center/hospital/bills/:id/receipt-pdf', ...CENTER_ONLY, requireCenterPermission('erp:read'), asyncRoute(async (request, response) => {
    const instituteId = await ensureHospitalInstitute(database, request, response);
    if (!instituteId) return;
    const billId = String(request.params.id ?? '');
    if (!UUID_RE.test(billId)) {
      response.status(400).json({ error: 'Invalid bill ID.' });
      return;
    }
    const [billRes, userRes, siteRes] = await Promise.all([
      database.query(
        `SELECT b.id, b.invoice_number, b.bill_type, b.description, b.amount_paise, b.payment_mode, b.status, b.billed_at,
                p.full_name AS patient_name, p.patient_code, p.age AS patient_age, p.gender AS patient_gender, p.phone AS patient_phone
           FROM hospital_bills b
           JOIN hospital_patients p ON p.id = b.patient_id
          WHERE b.id = $1 AND b.institute_id = $2 AND b.removed_at IS NULL
          LIMIT 1`,
        [billId, instituteId],
      ),
      database.query('SELECT display_name, login_id FROM users WHERE id = $1 LIMIT 1', [instituteId]).catch(() => ({ rows: [] as Row[] })),
      database.query('SELECT title FROM institute_websites WHERE institute_id = $1 LIMIT 1', [instituteId]).catch(() => ({ rows: [] as Row[] })),
    ]);

    const row = billRes.rows[0];
    if (!row) {
      response.status(404).json({ error: 'Hospital bill not found.' });
      return;
    }

    const invoiceNo = String(row.invoice_number || `INV-${billId.slice(0, 8).toUpperCase()}`);
    const amountInr = (Math.max(0, Number(row.amount_paise ?? 0)) / 100).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    const hospitalName = String(siteRes.rows[0]?.title || userRes.rows[0]?.display_name || 'Hospital').trim();
    const hospitalCode = String(userRes.rows[0]?.login_id || '').trim() || undefined;
    const issuedDate = row.billed_at
      ? new Date(String(row.billed_at)).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })
      : new Date().toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' });

    const pdfBuffer = generateReceiptPdf({
      receiptType: 'Hospital Billing Invoice',
      referenceCode: invoiceNo,
      organizationName: hospitalName,
      organizationRegNo: hospitalCode,
      recipientName: String(row.patient_name || 'Patient'),
      amountLabel: `INR ${amountInr}`,
      paymentMode: String(row.payment_mode || 'Cash'),
      paymentReference: invoiceNo,
      statusLabel: String(row.status || 'Paid').toUpperCase(),
      details: [
        { label: 'Patient ID', value: `${String(row.patient_code || '—')} (${Number(row.patient_age ?? 0)} ${String(row.patient_gender || 'O')})` },
        { label: 'Bill Category', value: `${String(row.bill_type || 'OPD')} Service` },
        { label: 'Description', value: String(row.description || 'Hospital Consultation / Care') },
      ],
      issuedAt: issuedDate,
    });

    response.set({
      'Content-Type': 'application/pdf',
      'Content-Disposition': `attachment; filename="Hospital-Invoice-${invoiceNo}.pdf"`,
      'Cache-Control': 'no-store',
    });
    response.send(pdfBuffer);
  }));

  return router;
}
