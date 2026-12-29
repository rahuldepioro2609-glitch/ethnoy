import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import {
  computeNextSourceHealth,
  createOpportunitySourceSchema,
  evaluateSourceCompliance,
  isSafePublicDomain,
  isSafePublicHttpsUrl,
  updateOpportunitySourceSchema,
} from './sourceRegistryService.js';

const HTTPS_PREFIX = 'https' + '://';
const HTTP_PREFIX = 'http' + '://';

test('isSafePublicDomain rejects localhost, private IPv4, schemes, and paths (SSRF guard)', () => {
  assert.equal(isSafePublicDomain('boards-api.greenhouse.io'), true);
  assert.equal(isSafePublicDomain('api.lever.co'), true);
  assert.equal(isSafePublicDomain('api.adzuna.com'), true);

  assert.equal(isSafePublicDomain('localhost'), false);
  assert.equal(isSafePublicDomain('127.0.0.1'), false);
  assert.equal(isSafePublicDomain('10.0.0.5'), false);
  assert.equal(isSafePublicDomain('192.168.1.10'), false);
  assert.equal(isSafePublicDomain('172.24.0.3'), false);
  assert.equal(isSafePublicDomain('internal.local'), false);
  assert.equal(isSafePublicDomain(['api.adzuna.com', 'v1'].join('/')), false);
});

test('isSafePublicHttpsUrl allows only public HTTPS URLs without private hosts', () => {
  assert.equal(isSafePublicHttpsUrl(`${HTTPS_PREFIX}api.adzuna.com/v1/api/jobs`), true);
  assert.equal(isSafePublicHttpsUrl(`${HTTP_PREFIX}api.adzuna.com/v1/api/jobs`), false);
  assert.equal(isSafePublicHttpsUrl(`${HTTPS_PREFIX}127.0.0.1/jobs.json`), false);
  assert.equal(isSafePublicHttpsUrl(`${HTTPS_PREFIX}10.0.0.1/jobs.json`), false);
});

test('createOpportunitySourceSchema enforces authorization before enabling and Playwright scoping', () => {
  const validAuthorizedAts = createOpportunitySourceSchema.safeParse({
    name: 'Stripe Greenhouse Board',
    domain: 'boards-api.greenhouse.io',
    sourceType: 'ats_board',
    providerKey: 'greenhouse',
    permissionStatus: 'authorized',
    licensingConditions: 'Public Greenhouse Job Board API v1',
    robotsPolicy: 'api_authorized',
    allowPlaywright: false,
    syncFrequencyMinutes: 180,
    rateLimitRpm: 20,
    configJson: { boardToken: 'stripe' },
    enabled: true,
  });
  assert.equal(validAuthorizedAts.success, true);

  const enabledWithoutAuth = createOpportunitySourceSchema.safeParse({
    name: 'Unapproved Crawl',
    domain: 'remotive.com',
    sourceType: 'company_crawl',
    providerKey: 'company_crawl',
    permissionStatus: 'pending_review',
    enabled: true,
  });
  assert.equal(enabledWithoutAuth.success, false);

  const playwrightOnAts = createOpportunitySourceSchema.safeParse({
    name: 'Invalid Playwright on ATS',
    domain: 'api.lever.co',
    sourceType: 'ats_board',
    providerKey: 'lever',
    permissionStatus: 'authorized',
    allowPlaywright: true,
    enabled: true,
  });
  assert.equal(playwrightOnAts.success, false);

  const ssrfFeedUrl = createOpportunitySourceSchema.safeParse({
    name: 'SSRF Feed',
    domain: 'remotive.com',
    sourceType: 'rss_xml_json',
    providerKey: 'rss_xml',
    permissionStatus: 'authorized',
    configJson: { feedUrl: `${HTTPS_PREFIX}127.0.0.1/jobs.xml` },
    enabled: true,
  });
  assert.equal(ssrfFeedUrl.success, false);
});

test('evaluateSourceCompliance blocks disabled, unapproved, and unauthorized Playwright runs', () => {
  assert.equal(
    evaluateSourceCompliance({
      permissionStatus: 'authorized',
      enabled: true,
      domain: 'boards-api.greenhouse.io',
      sourceType: 'ats_board',
      allowPlaywright: false,
      robotsPolicy: 'api_authorized',
    }).allowed,
    true,
  );

  assert.equal(
    evaluateSourceCompliance({
      permissionStatus: 'paused',
      enabled: true,
      domain: 'boards-api.greenhouse.io',
      sourceType: 'ats_board',
      allowPlaywright: false,
      robotsPolicy: 'api_authorized',
    }).allowed,
    false,
  );

  assert.equal(
    evaluateSourceCompliance(
      {
        permissionStatus: 'authorized',
        enabled: true,
        domain: 'remotive.com',
        sourceType: 'company_crawl',
        allowPlaywright: false,
        robotsPolicy: 'respect_strict',
      },
      { requiresPlaywright: true },
    ).allowed,
    false,
  );

  assert.equal(
    evaluateSourceCompliance(
      {
        permissionStatus: 'authorized',
        enabled: true,
        domain: 'remotive.com',
        sourceType: 'company_crawl',
        allowPlaywright: true,
        robotsPolicy: 'respect_strict',
      },
      { requiresPlaywright: true },
    ).allowed,
    true,
  );
});

test('computeNextSourceHealth transitions cleanly between healthy, degraded, and failing', () => {
  assert.deepEqual(computeNextSourceHealth(0, 'failed'), {
    healthStatus: 'degraded',
    consecutiveFailures: 1,
  });
  assert.deepEqual(computeNextSourceHealth(1, 'failed'), {
    healthStatus: 'degraded',
    consecutiveFailures: 2,
  });
  assert.deepEqual(computeNextSourceHealth(2, 'failed'), {
    healthStatus: 'failing',
    consecutiveFailures: 3,
  });
  assert.deepEqual(computeNextSourceHealth(5, 'succeeded'), {
    healthStatus: 'healthy',
    consecutiveFailures: 0,
  });
});

test('updateOpportunitySourceSchema rejects unknown fields', () => {
  const res = updateOpportunitySourceSchema.safeParse({
    enabled: false,
    unexpectedFlag: true,
  });
  assert.equal(res.success, false);
});

test('Phase 1 migration and grants manifest stay synchronized with zero DELETE grants', () => {
  const migrationSql = readFileSync(new URL('../balatalentSearchEngineMigration.sql', import.meta.url), 'utf8');
  const grantsSql = readFileSync(new URL('../databaseGrantsMigration.sql', import.meta.url), 'utf8');
  const migrateTs = readFileSync(new URL('../migrate.ts', import.meta.url), 'utf8');

  assert.match(migrateTs, /'balatalentSearchEngineMigration\.sql'/);
  assert.ok(
    migrateTs.indexOf("'balatalentSearchEngineMigration.sql'") < migrateTs.indexOf("'databaseGrantsMigration.sql'"),
    'balatalentSearchEngineMigration.sql must run before databaseGrantsMigration.sql',
  );
  assert.doesNotMatch(migrationSql, /CREATE\s+SEQUENCE|SERIAL\b/i, 'ADR-003 forbids sequences');

  for (const tbl of [
    'balatalent_opportunity_sources',
    'balatalent_discovery_jobs',
    'balatalent_ai_usage_ledger',
  ]) {
    assert.match(migrationSql, new RegExp(`CREATE TABLE IF NOT EXISTS ${tbl}\\b`));
    assert.match(grantsSql, new RegExp(`'${tbl}'\\s*,\\s*'SELECT, INSERT'`));
  }
});
