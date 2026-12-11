import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { MIGRATION_FILES } from './migrate.js';
import { ERP_LMS_MODULE_SUITES } from './erpLms.js';
import { ROUTE_POLICY } from './surface.js';

test('erpLmsMigration.sql is registered before databaseGrantsMigration.sql and has least-privilege grants', async () => {
  const idxErpLms = MIGRATION_FILES.indexOf('erpLmsMigration.sql');
  const idxGrants = MIGRATION_FILES.indexOf('databaseGrantsMigration.sql');
  assert(idxErpLms > 0, 'erpLmsMigration.sql must be registered in MIGRATION_FILES');
  assert(idxErpLms < idxGrants, 'erpLmsMigration.sql must run before databaseGrantsMigration.sql');

  const [migrationSql, grantsSql] = await Promise.all([
    readFile(new URL('./erpLmsMigration.sql', import.meta.url), 'utf8'),
    readFile(new URL('./databaseGrantsMigration.sql', import.meta.url), 'utf8'),
  ]);

  assert.match(migrationSql, /CREATE TABLE IF NOT EXISTS institute_erp_lms_records/);
  assert.match(migrationSql, /org_type_code text NOT NULL CHECK \(org_type_code IN \('ET-001', 'ET-005'\)\)/);
  assert.match(migrationSql, /removed_at timestamptz/);
  assert.match(
    grantsSql,
    /\('institute_erp_lms_records',\s*'SELECT, INSERT',\s*ARRAY\['col1', 'col2', 'col3', 'col4', 'col5', 'status', 'removed_at', 'updated_by', 'updated_at'\]\)/,
  );
});

test('ERP/LMS routes are registered on the institution surface only', () => {
  const expected = [
    ['GET', '/api/center/erp-lms/records'],
    ['POST', '/api/center/erp-lms/records'],
    ['PATCH', '/api/center/erp-lms/records/:id'],
    ['POST', '/api/center/erp-lms/records/:id/remove'],
  ] as const;

  for (const [method, path] of expected) {
    const entry = ROUTE_POLICY.find((row) => row.method === method && row.path === path);
    assert(entry, `ROUTE_POLICY must include ${method} ${path}`);
    assert.deepEqual(entry.access.institution, { decision: 'allow', auth: 'center' });
    assert.deepEqual(entry.access.marketing, { decision: 'deny' });
    assert.deepEqual(entry.access.exam, { decision: 'deny' });
    assert.deepEqual(entry.access.admin, { decision: 'deny' });
  }
});

test('ERP/LMS module suite map covers all 6 ERP and 3 LMS modules', () => {
  const erpKeys = Object.entries(ERP_LMS_MODULE_SUITES).filter(([, s]) => s === 'erp').map(([k]) => k);
  const lmsKeys = Object.entries(ERP_LMS_MODULE_SUITES).filter(([, s]) => s === 'lms').map(([k]) => k);
  assert.equal(erpKeys.length, 6);
  assert.equal(lmsKeys.length, 3);
});
