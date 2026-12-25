import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import type { Request, Response } from 'express';
import { MIGRATION_FILES } from './migrate.js';
import {
  ERP_LMS_MODULE_SUITES,
  OFFICIAL_RECORDING_CREDIT_PACKS,
  computeInstituteDashboardStats,
} from './erpLms.js';
import {
  assertInstituteOwnership,
  hasCenterPermission,
  normalizeCenterRole,
  requireCenterPermission,
  resolveCenterRole,
  type CenterRbacRequest,
} from './centerRbac.js';
import {
  isSidebarPromoEligibleForOrg,
  sanitizeSidebarPromoUrls,
} from './ngoRevenueAds.js';
import { ROUTE_POLICY } from './surface.js';

test('erpLmsMigration.sql is registered before databaseGrantsMigration.sql and has least-privilege grants for all 5 tables', async () => {
  const idxErpLms = MIGRATION_FILES.indexOf('erpLmsMigration.sql');
  const idxGrants = MIGRATION_FILES.indexOf('databaseGrantsMigration.sql');
  assert(idxErpLms > 0, 'erpLmsMigration.sql must be registered in MIGRATION_FILES');
  assert(idxErpLms < idxGrants, 'erpLmsMigration.sql must run before databaseGrantsMigration.sql');

  const [migrationSql, grantsSql] = await Promise.all([
    readFile(new URL('./erpLmsMigration.sql', import.meta.url), 'utf8'),
    readFile(new URL('./databaseGrantsMigration.sql', import.meta.url), 'utf8'),
  ]);

  const tables = [
    'institute_erp_lms_records',
    'institute_eclass_settings',
    'institute_eclass_sessions',
    'institute_eclass_credit_ledger',
    'institute_eclass_enrollments',
  ];

  for (const tbl of tables) {
    assert.match(migrationSql, new RegExp(`CREATE TABLE IF NOT EXISTS ${tbl}`));
    assert.match(grantsSql, new RegExp(`\\('${tbl}',\\s*'SELECT, INSERT',`));
  }

  assert.match(migrationSql, /org_type_code text NOT NULL CHECK \(org_type_code IN \('ET-001', 'ET-005'\)\)/);
  assert.match(migrationSql, /removed_at timestamptz/);
});

test('ERP/LMS and Live E-Class dashboard routes are registered on the institution surface only', () => {
  const institutionRoutes = [
    ['GET', '/api/center/erp-lms/records'],
    ['POST', '/api/center/erp-lms/records'],
    ['PATCH', '/api/center/erp-lms/records/:id'],
    ['POST', '/api/center/erp-lms/records/:id/remove'],
    ['GET', '/api/center/live-eclass'],
    ['PUT', '/api/center/live-eclass/settings'],
    ['POST', '/api/center/live-eclass/credits/recharge'],
    ['POST', '/api/center/live-eclass/sessions'],
    ['POST', '/api/center/live-eclass/sessions/:id/end'],
  ] as const;

  for (const [method, path] of institutionRoutes) {
    const entry = ROUTE_POLICY.find((row) => row.method === method && row.path === path);
    assert(entry, `ROUTE_POLICY must include ${method} ${path}`);
    assert.deepEqual(entry.access.institution, { decision: 'allow', auth: 'center' });
    assert.deepEqual(entry.access.marketing, { decision: 'deny' });
    assert.deepEqual(entry.access.exam, { decision: 'deny' });
    assert.deepEqual(entry.access.admin, { decision: 'deny' });
  }
});

test('Public Live E-Class routes are registered on marketing and exam surfaces only', () => {
  const publicRoutes = [
    ['GET', '/api/public/live-eclass/catalog'],
    ['POST', '/api/public/live-eclass/enroll'],
  ] as const;

  for (const [method, path] of publicRoutes) {
    const entry = ROUTE_POLICY.find((row) => row.method === method && row.path === path);
    assert(entry, `ROUTE_POLICY must include ${method} ${path}`);
    assert.deepEqual(entry.access.marketing, { decision: 'allow', auth: 'anonymous' });
    assert.deepEqual(entry.access.exam, { decision: 'allow', auth: 'anonymous' });
    assert.deepEqual(entry.access.institution, { decision: 'deny' });
    assert.deepEqual(entry.access.admin, { decision: 'deny' });
  }
});

test('ERP/LMS module suite map and recording credit packs are complete', () => {
  const erpKeys = Object.entries(ERP_LMS_MODULE_SUITES).filter(([, s]) => s === 'erp').map(([k]) => k);
  const lmsKeys = Object.entries(ERP_LMS_MODULE_SUITES).filter(([, s]) => s === 'lms').map(([k]) => k);
  assert.equal(erpKeys.length, 6);
  assert.equal(lmsKeys.length, 7);
  for (const key of ['school-banners', 'school-coupons', 'school-landing-pages', 'school-campaigns'] as const) {
    assert.equal(ERP_LMS_MODULE_SUITES[key], 'lms');
  }
  assert.equal(Object.keys(OFFICIAL_RECORDING_CREDIT_PACKS).length, 3);
});

test('computeInstituteDashboardStats returns honest zeros and empty states for zero records', () => {
  const result = computeInstituteDashboardStats({
    erpRows: [],
    orgStaffCount: 0,
    activeWorkspaceExams: 0,
    checkinsToday: 0,
    lmsHub: { liveClasses: [], recordedVideos: [], pdfMaterials: [], tests: [] },
    now: new Date('2026-12-14T06:00:00.000Z'),
  });

  assert.equal(result.totalStudents, 0);
  assert.equal(result.totalTeachers, 0);
  assert.equal(result.totalClasses, 0);
  assert.equal(result.totalCourses, 0);
  assert.equal(result.activeTests, 0);
  assert.equal(result.ongoingBatches, 0);
  assert.equal(result.enrollmentTrend.hasData, false);
  assert.equal(result.enrollmentTrend.months.length, 6);
  assert.equal(result.academicProgress.available, false);
  assert.equal(result.academicProgress.overallPercent, null);
  assert.equal(result.studentPerformance.available, false);
  assert.deepEqual(result.recentNotices, []);
  assert.equal(result.timezone, 'Asia/Kolkata');
  assert.equal(result.todayActivities.dateIst, '2026-12-14');
});

test('computeInstituteDashboardStats handles archived records, session filtering, invalid timestamps, and IST boundaries', () => {
  const erpRows = [
    { id: 's1', module_id: 'erp-students', col1: 'Aarav', col2: '2026-27', status: 'Active', created_at: '2026-12-13T19:00:00.000Z' },
    { id: 's2', module_id: 'erp-students', col1: 'Old', col2: '2026-27', status: 'Archived', created_at: '2026-12-10T10:00:00.000Z' },
    { id: 's3', module_id: 'erp-students', col1: 'Meera', col2: '2026-27', status: 'Active', created_at: 'invalid-date' },
    { id: 's4', module_id: 'erp-students', col1: 'Rohan', col2: '2025-26', status: 'Active', created_at: '2026-11-05T10:00:00.000Z' },
    { id: 'f1', module_id: 'erp-faculty', col1: 'Dr. Verma', col2: '2026-27', status: 'Active', created_at: '2026-10-01T00:00:00.000Z' },
    { id: 'b1', module_id: 'erp-batches', col1: 'Class X A', col2: '2026-27', status: 'Ongoing', created_at: '2026-10-01T00:00:00.000Z' },
    { id: 'b2', module_id: 'erp-batches', col1: 'Class IX A', col2: '2026-27', status: 'Completed', created_at: '2026-10-01T00:00:00.000Z' },
    { id: 'c1', module_id: 'lms-courses', col1: 'Physics', col2: '2026-27', status: 'Completed', created_at: '2026-10-01T00:00:00.000Z' },
    { id: 'c2', module_id: 'lms-courses', col1: 'Chemistry', col2: '2026-27', status: 'In Progress', created_at: '2026-10-01T00:00:00.000Z' },
    { id: 'a1', module_id: 'lms-assignments', col1: 'Lab 1', col2: '2026-27', status: 'Draft', created_at: '2026-10-01T00:00:00.000Z' },
    { id: 'n1', module_id: 'erp-notices', col1: 'PTM Notice', col2: '2026-27', col4: '2026-12-14', col5: 'high', status: 'Active', created_at: '2026-12-14T02:00:00.000Z' },
  ];

  const nowIstBoundary = new Date('2026-12-13T19:15:00.000Z');
  const full = computeInstituteDashboardStats({
    erpRows,
    orgStaffCount: 2,
    activeWorkspaceExams: 1,
    checkinsToday: 5,
    lmsHub: {
      liveClasses: [
        { id: 'lc1', status: 'live', createdAt: '2026-12-10T05:00:00.000Z' },
        { id: 'lc2', status: 'scheduled', createdAt: '2026-12-13T18:45:00.000Z' },
      ],
      recordedVideos: [],
      pdfMaterials: [
        { id: 'pdf1', createdAt: '2026-12-13T18:20:00.000Z' },
        { id: 'pdf2', createdAt: '2026-12-13T18:40:00.000Z' },
      ],
      tests: [
        { id: 't1', status: 'published', createdAt: '2026-12-13T18:50:00.000Z' },
        { id: 't2', status: 'draft', createdAt: '2026-12-13T18:50:00.000Z' },
      ],
    },
    now: nowIstBoundary,
  });

  assert.equal(full.totalStudents, 3);
  assert.equal(full.totalTeachers, 3);
  assert.equal(full.totalClasses, 4);
  assert.equal(full.totalCourses, 2);
  assert.equal(full.activeTests, 2);
  assert.equal(full.ongoingBatches, 1);
  assert.equal(full.academicProgress.completedPercent, 33);
  assert.equal(full.academicProgress.inProgressPercent, 33);
  assert.equal(full.academicProgress.notStartedPercent, 34);
  assert.equal(full.todayActivities.dateIst, '2026-12-14');
  assert.equal(full.todayActivities.liveClassesToday, 2);
  assert.equal(full.todayActivities.activeTestsToday, 1);
  assert.equal(full.todayActivities.studyMaterialsToday, 1);
  assert.equal(full.todayActivities.checkinsToday, 5);
  assert.equal(full.recentNotices.length, 1);

  const sessionOnly = computeInstituteDashboardStats({
    erpRows,
    orgStaffCount: 0,
    activeWorkspaceExams: 0,
    checkinsToday: 0,
    lmsHub: { liveClasses: [], recordedVideos: [], pdfMaterials: [], tests: [] },
    academicSession: '2026-27',
    now: nowIstBoundary,
  });
  assert.equal(sessionOnly.totalStudents, 2);
});

test('centerRbac enforces role permissions, institute ownership, and HTTP 401/403 responses', () => {
  assert.equal(normalizeCenterRole('Director'), 'director');
  assert.equal(normalizeCenterRole('school_admin'), 'administrator');
  assert.equal(normalizeCenterRole('Faculty'), 'teacher');
  assert.equal(normalizeCenterRole('exam_controller'), 'examination_staff');
  assert.equal(normalizeCenterRole('unknown_role'), null);

  assert.equal(hasCenterPermission('director', 'storage:purchase'), true);
  assert.equal(hasCenterPermission('administrator', 'storage:purchase'), false);
  assert.equal(hasCenterPermission('teacher', 'storage:purchase'), false);
  assert.equal(hasCenterPermission('examination_staff', 'storage:purchase'), false);
  assert.equal(hasCenterPermission('teacher', 'erp:write'), false);
  assert.equal(hasCenterPermission('teacher', 'fees:write'), false);
  assert.equal(hasCenterPermission('teacher', 'lms:write'), true);
  assert.equal(hasCenterPermission('examination_staff', 'exams:write'), true);
  assert.equal(hasCenterPermission('examination_staff', 'results:write'), true);
  assert.equal(hasCenterPermission('examination_staff', 'fees:write'), false);

  assert.equal(assertInstituteOwnership('inst-1', 'inst-1'), true);
  assert.equal(assertInstituteOwnership('inst-1', 'inst-2'), false);
  assert.equal(assertInstituteOwnership(null, 'inst-1'), false);

  const mw = requireCenterPermission('storage:purchase');
  let statusCode = 0;
  let body: Record<string, unknown> = {};
  let nextCalled = false;
  const mockRes = {
    status(code: number) { statusCode = code; return this; },
    json(payload: Record<string, unknown>) { body = payload; return this; },
  } as unknown as Response;

  mw({} as Request, mockRes, () => { nextCalled = true; });
  assert.equal(statusCode, 401);
  assert.equal(nextCalled, false);

  statusCode = 0;
  body = {};
  const teacherReq = {
    user: { id: 'inst-1', role: 'center', centerRole: 'teacher' },
  } as unknown as CenterRbacRequest;
  assert.equal(resolveCenterRole(teacherReq), 'teacher');
  mw(teacherReq, mockRes, () => { nextCalled = true; });
  assert.equal(statusCode, 403);
  assert.equal(body.code, 'FORBIDDEN_ROLE_PERMISSION');
  assert.equal(nextCalled, false);

  statusCode = 0;
  nextCalled = false;
  const ownerReq = { user: { id: 'inst-1', role: 'center' } } as unknown as CenterRbacRequest;
  mw(ownerReq, mockRes, () => { nextCalled = true; });
  assert.equal(nextCalled, true);
});

test('organization-specific sidebar promo filtering isolates NGO promos to ET-002 and sanitizes invalid URLs', () => {
  const ngoPromo = { id: 'ad-ngo-1', title: 'Apply for CSR Funding & 80G Support', imageUrl: '/assets/ngo-csr-funding.png', externalUrl: null };
  const generalPromo = { id: 'ad-gen-1', title: 'ELTNOY Digital Branding & Website', imageUrl: '/assets/school-branding.png', externalUrl: null };

  assert.equal(isSidebarPromoEligibleForOrg(ngoPromo, 'ET-001'), false);
  assert.equal(isSidebarPromoEligibleForOrg(ngoPromo, ''), false);
  assert.equal(isSidebarPromoEligibleForOrg(ngoPromo, 'ET-002'), true);
  assert.equal(isSidebarPromoEligibleForOrg(generalPromo, 'ET-001'), true);
  assert.equal(isSidebarPromoEligibleForOrg(generalPromo, 'ET-002'), true);

  const sanitized = sanitizeSidebarPromoUrls({
    id: 'ad-bad-1',
    title: 'Invalid URL Promo',
    imageUrl: 'invalid-relative-path',
    externalUrl: 'not-a-valid-url',
  });
  assert.equal(sanitized.imageUrl, null);
  assert.equal(sanitized.externalUrl, null);

  const valid = sanitizeSidebarPromoUrls(generalPromo);
  assert.equal(valid.imageUrl, '/assets/school-branding.png');
  assert.equal(valid.externalUrl, null);
});
