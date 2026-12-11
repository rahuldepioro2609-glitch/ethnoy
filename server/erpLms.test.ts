import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { MIGRATION_FILES } from './migrate.js';
import { ERP_LMS_MODULE_SUITES, OFFICIAL_RECORDING_CREDIT_PACKS } from './erpLms.js';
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
  assert.equal(lmsKeys.length, 3);
  assert.equal(Object.keys(OFFICIAL_RECORDING_CREDIT_PACKS).length, 3);
});
