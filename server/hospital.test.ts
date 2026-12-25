import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {
  classifyWardStatus,
  computeHospitalDashboard,
  type HospitalDoctorDto,
  type HospitalLabOrderDto,
  type HospitalOpdVisitDto,
  type HospitalWardDto,
} from './hospital.js';
import { ROUTE_POLICY } from './surface.js';

test('classifyWardStatus applies Empty / Optimal / High / Busy thresholds accurately', () => {
  assert.deepEqual(classifyWardStatus(0, 30), { occupancyPercent: 0, status: 'Empty' });
  assert.deepEqual(classifyWardStatus(0, 0), { occupancyPercent: 0, status: 'Empty' });
  assert.deepEqual(classifyWardStatus(14, 20), { occupancyPercent: 70, status: 'Optimal' });
  assert.deepEqual(classifyWardStatus(79, 100), { occupancyPercent: 79, status: 'Optimal' });
  assert.deepEqual(classifyWardStatus(80, 100), { occupancyPercent: 80, status: 'High' });
  assert.deepEqual(classifyWardStatus(90, 100), { occupancyPercent: 90, status: 'High' });
  assert.deepEqual(classifyWardStatus(28, 30), { occupancyPercent: 93, status: 'Busy' });
});

test('computeHospitalDashboard returns honest zero-state when hospital has no records', () => {
  const result = computeHospitalDashboard({
    doctors: [],
    wards: [],
    patientsCount: 0,
    opdVisits: [],
    labOrders: [],
    trendPeriod: '7d',
    now: new Date('2026-10-24T06:00:00Z'),
  });

  assert.equal(result.todayIst, '2026-10-24');
  assert.equal(result.totalPatients, 0);
  assert.equal(result.kpis.opd.todayCount, 0);
  assert.equal(result.kpis.opd.deltaPercent, null);
  assert.equal(result.kpis.doctors.activeCount, 0);
  assert.equal(result.kpis.wards.occupancyPercent, 0);
  assert.equal(result.kpis.labs.pendingCount, 0);
  assert.equal(result.opdTrend.hasData, false);
  assert.equal(result.opdTrend.points.length, 7);
  assert.equal(result.recentRecords.length, 0);
});

test('computeHospitalDashboard aggregates real OPD, doctors, wards, labs, and trend correctly', () => {
  const now = new Date('2026-10-24T08:00:00Z'); // 13:30 IST on 2026-10-24

  const doctors: HospitalDoctorDto[] = [
    {
      id: 'd1',
      doctorCode: 'DOC-10001',
      fullName: 'Dr. Aditi Sharma',
      department: 'Cardiology',
      specialization: 'Interventional',
      assignment: 'OPD',
      dutyStatus: 'on_duty',
      phone: '',
      email: '',
      createdAt: '2026-10-01T00:00:00Z',
    },
    {
      id: 'd2',
      doctorCode: 'DOC-10002',
      fullName: 'Dr. Rohan Verma',
      department: 'Emergency',
      specialization: '',
      assignment: 'Wards & ER',
      dutyStatus: 'on_call',
      phone: '',
      email: '',
      createdAt: '2026-10-01T00:00:00Z',
    },
    {
      id: 'd3',
      doctorCode: 'DOC-10003',
      fullName: 'Dr. Meera Joshi',
      department: 'Pediatrics',
      specialization: '',
      assignment: 'OPD',
      dutyStatus: 'off_duty',
      phone: '',
      email: '',
      createdAt: '2026-10-01T00:00:00Z',
    },
  ];

  const wards: HospitalWardDto[] = [
    {
      id: 'w1',
      wardName: 'ICU',
      wardType: 'ICU',
      totalBeds: 20,
      occupiedBeds: 19,
      occupancyPercent: 95,
      status: 'Busy',
      notes: '',
      createdAt: '2026-10-01T00:00:00Z',
    },
    {
      id: 'w2',
      wardName: 'General Ward',
      wardType: 'General',
      totalBeds: 80,
      occupiedBeds: 61,
      occupancyPercent: 76,
      status: 'Optimal',
      notes: '',
      createdAt: '2026-10-01T00:00:00Z',
    },
  ];

  const opdVisits: HospitalOpdVisitDto[] = [
    {
      id: 'v1',
      patientId: 'p1',
      patientName: 'Aarav Sharma',
      patientCode: 'P-20942',
      patientAge: 34,
      patientGender: 'M',
      doctorId: 'd1',
      doctorName: 'Dr. Aditi Sharma',
      department: 'Cardiology',
      visitCategory: 'Specialty',
      serviceType: 'OPD Consultation',
      status: 'Completed',
      visitAt: '2026-10-24T05:00:00Z', // Today IST
      notes: '',
    },
    {
      id: 'v2',
      patientId: 'p2',
      patientName: 'Priya Patel',
      patientCode: 'P-20943',
      patientAge: 28,
      patientGender: 'F',
      doctorId: 'd1',
      doctorName: 'Dr. Aditi Sharma',
      department: 'General Medicine',
      visitCategory: 'General',
      serviceType: 'OPD Follow-up',
      status: 'Waiting',
      visitAt: '2026-10-24T06:00:00Z', // Today IST
      notes: '',
    },
    {
      id: 'v3',
      patientId: 'p3',
      patientName: 'Cancelled Patient',
      patientCode: 'P-20944',
      patientAge: 40,
      patientGender: 'M',
      doctorId: null,
      doctorName: 'Unassigned',
      department: 'General Medicine',
      visitCategory: 'General',
      serviceType: 'OPD Consultation',
      status: 'Cancelled',
      visitAt: '2026-10-24T06:30:00Z', // Excluded from active OPD count
      notes: '',
    },
    {
      id: 'v4',
      patientId: 'p1',
      patientName: 'Aarav Sharma',
      patientCode: 'P-20942',
      patientAge: 34,
      patientGender: 'M',
      doctorId: 'd1',
      doctorName: 'Dr. Aditi Sharma',
      department: 'Cardiology',
      visitCategory: 'General',
      serviceType: 'OPD Consultation',
      status: 'Completed',
      visitAt: '2026-10-23T06:00:00Z', // Yesterday IST
      notes: '',
    },
  ];

  const labOrders: HospitalLabOrderDto[] = [
    {
      id: 'l1',
      patientId: 'p2',
      patientName: 'Priya Patel',
      patientCode: 'P-20943',
      patientAge: 28,
      patientGender: 'F',
      doctorId: 'd1',
      doctorName: 'Dr. Aditi Sharma',
      department: 'Pathology',
      testName: 'Complete Blood Count',
      labCategory: 'Blood',
      priority: 'Urgent',
      status: 'Pending',
      orderedAt: '2026-10-24T07:00:00Z',
      resultSummary: '',
    },
    {
      id: 'l2',
      patientId: 'p1',
      patientName: 'Aarav Sharma',
      patientCode: 'P-20942',
      patientAge: 34,
      patientGender: 'M',
      doctorId: 'd2',
      doctorName: 'Dr. Rohan Verma',
      department: 'Radiology',
      testName: 'MRI Brain Scan',
      labCategory: 'Imaging',
      priority: 'Normal',
      status: 'Sample Collected',
      orderedAt: '2026-10-24T07:30:00Z',
      resultSummary: '',
    },
    {
      id: 'l3',
      patientId: 'p1',
      patientName: 'Aarav Sharma',
      patientCode: 'P-20942',
      patientAge: 34,
      patientGender: 'M',
      doctorId: 'd1',
      doctorName: 'Dr. Aditi Sharma',
      department: 'Pathology',
      testName: 'Lipid Profile',
      labCategory: 'Blood',
      priority: 'Normal',
      status: 'Completed',
      orderedAt: '2026-10-23T07:30:00Z',
      resultSummary: 'Normal',
    },
  ];

  const dashboard = computeHospitalDashboard({
    doctors,
    wards,
    patientsCount: 3,
    opdVisits,
    labOrders,
    trendPeriod: '7d',
    now,
  });

  // OPD KPI: 2 today (1 General, 1 Specialty) vs 1 yesterday => +100%
  assert.equal(dashboard.kpis.opd.todayCount, 2);
  assert.equal(dashboard.kpis.opd.yesterdayCount, 1);
  assert.equal(dashboard.kpis.opd.deltaPercent, 100);
  assert.equal(dashboard.kpis.opd.generalCount, 1);
  assert.equal(dashboard.kpis.opd.specialtyCount, 1);

  // Doctors KPI: 2 active (1 on_duty, 1 on_call; 1 OPD, 1 Wards & ER)
  assert.equal(dashboard.kpis.doctors.activeCount, 2);
  assert.equal(dashboard.kpis.doctors.onDutyCount, 1);
  assert.equal(dashboard.kpis.doctors.onCallCount, 1);
  assert.equal(dashboard.kpis.doctors.opdCount, 1);
  assert.equal(dashboard.kpis.doctors.wardsErCount, 1);
  assert.equal(dashboard.kpis.doctors.avatars[0]?.initials, 'AS');

  // Wards KPI: 80 / 100 => 80%, 19 ICU, 61 General
  assert.equal(dashboard.kpis.wards.occupiedBeds, 80);
  assert.equal(dashboard.kpis.wards.totalBeds, 100);
  assert.equal(dashboard.kpis.wards.occupancyPercent, 80);
  assert.equal(dashboard.kpis.wards.icuOccupied, 19);
  assert.equal(dashboard.kpis.wards.generalOccupied, 61);

  // Labs KPI: 2 pending (1 urgent, 1 blood, 1 imaging; completed excluded)
  assert.equal(dashboard.kpis.labs.pendingCount, 2);
  assert.equal(dashboard.kpis.labs.urgentCount, 1);
  assert.equal(dashboard.kpis.labs.bloodCount, 1);
  assert.equal(dashboard.kpis.labs.imagingCount, 1);

  // Trend & recent records sorted newest first
  assert.equal(dashboard.opdTrend.hasData, true);
  assert.equal(dashboard.recentRecords.length, 7);
  assert.equal(dashboard.recentRecords[0]?.id, 'l2');
});

test('all 16 Hospital API routes are registered in surface.ts ROUTE_POLICY on institution surface', () => {
  const expected: Array<[string, string]> = [
    ['GET', '/api/center/hospital/dashboard'],
    ['GET', '/api/center/hospital/doctors'],
    ['POST', '/api/center/hospital/doctors'],
    ['PATCH', '/api/center/hospital/doctors/:id'],
    ['GET', '/api/center/hospital/wards'],
    ['POST', '/api/center/hospital/wards'],
    ['PATCH', '/api/center/hospital/wards/:id'],
    ['GET', '/api/center/hospital/patients'],
    ['POST', '/api/center/hospital/patients'],
    ['PATCH', '/api/center/hospital/patients/:id'],
    ['GET', '/api/center/hospital/opd'],
    ['POST', '/api/center/hospital/opd'],
    ['PATCH', '/api/center/hospital/opd/:id'],
    ['GET', '/api/center/hospital/labs'],
    ['POST', '/api/center/hospital/labs'],
    ['PATCH', '/api/center/hospital/labs/:id'],
  ];

  for (const [method, routePath] of expected) {
    const found = ROUTE_POLICY.find((entry) => entry.method === method && entry.path === routePath);
    assert.ok(found, `Missing ROUTE_POLICY entry for ${method} ${routePath}`);
    assert.equal(found.access.institution.decision, 'allow');
    assert.equal(found.access.marketing.decision, 'deny');
  }
});

test('hospital.ts enforces least-privilege soft-delete only (no SQL DELETE or runtime DDL)', () => {
  const source = fs.readFileSync(path.join(process.cwd(), 'server/hospital.ts'), 'utf8');
  assert.equal(/\bDELETE\s+FROM\b/i.test(source), false, 'hospital.ts must use soft-delete (removed_at), never DELETE FROM');
  assert.equal(/\bCREATE\s+TABLE\b/i.test(source), false, 'hospital.ts must not run runtime DDL');
  assert.equal(source.includes('HOSPITAL_ORG_TYPE_FORBIDDEN'), true, 'hospital.ts must enforce ET-003 org-type guard');
});
