import assert from 'node:assert/strict';
import test from 'node:test';
import {
  parseCandidateRedirectIntentFromSearch,
  parseStoredCandidateRedirectIntent,
  resolveCandidateRedirectDestination,
} from './candidateRedirect';

test('valid NGO CTA and Student service query intents resolve to authorized Student destinations', () => {
  const cases: Array<[string, ReturnType<typeof resolveCandidateRedirectDestination>]> = [
    ['?service=scholarship&site=growindia', { section: 'ngo-programs', ngoInitialTab: 'applications', ngoInitialProgram: 'scholarship' }],
    ['?service=free-education&site=growindia', { section: 'ngo-programs', ngoInitialTab: 'applications', ngoInitialProgram: 'free_education' }],
    ['?service=job&site=growindia', { section: 'ngo-programs', ngoInitialTab: 'applications', ngoInitialProgram: 'job' }],
    ['?service=member&site=growindia', { section: 'ngo-programs', ngoInitialTab: 'profile' }],
    ['?service=admit-card&site=growindia', { section: 'admit-cards' }],
    ['?service=results&site=growindia', { section: 'results' }],
    ['?exam=SCH-2026&site=growindia', { section: 'apply-exam', examCode: 'SCH-2026' }],
  ];
  for (const [search, expected] of cases) {
    const intent = parseCandidateRedirectIntentFromSearch(search);
    assert.ok(intent, `Expected valid intent for ${search}`);
    assert.deepEqual(resolveCandidateRedirectDestination(intent), expected, search);
    // Round-trip through JSON storage re-validation
    const restored = parseStoredCandidateRedirectIntent(JSON.stringify(intent));
    assert.deepEqual(resolveCandidateRedirectDestination(restored), expected, `round-trip ${search}`);
  }
});

test('invalid, unknown, and open-redirect query parameters are rejected and fall back to dashboard', () => {
  const maliciousQueries = [
    '?service=//evil.example',
    '?service=https://evil.example/phish',
    '?service=javascript:alert(1)',
    '?service=../../dashboard/official',
    '?service=admin',
    '?service=volunteer',
    '?exam=../admin',
    '?exam=//evil.example',
    '?exam=https://evil.example',
    '?exam=EXAM/../../etc',
    '?redirect=//evil.example',
    '?next=/dashboard/official',
    '?returnTo=https://evil.example',
    '?url=javascript:alert(1)',
  ];
  for (const search of maliciousQueries) {
    const intent = parseCandidateRedirectIntentFromSearch(search);
    assert.equal(intent, null, `Must reject ${search}`);
    assert.deepEqual(resolveCandidateRedirectDestination(intent), { section: 'dashboard' }, search);
  }
});

test('tampered or malformed sessionStorage payloads are rejected safely', () => {
  const tamperedPayloads = [
    null,
    '',
    'not-json',
    '[]',
    '{}',
    JSON.stringify({ service: '//evil.example' }),
    JSON.stringify({ service: 'official' }),
    JSON.stringify({ exam: '../admin' }),
    JSON.stringify({ exam: 'A'.repeat(101) }),
    JSON.stringify({ url: 'https://evil.example' }),
  ];
  for (const payload of tamperedPayloads) {
    const intent = parseStoredCandidateRedirectIntent(payload);
    assert.equal(intent, null, `Must reject stored payload ${String(payload)}`);
    assert.deepEqual(resolveCandidateRedirectDestination(intent), { section: 'dashboard' });
  }
});

test('normal login without redirect intent falls back cleanly to Student dashboard', () => {
  assert.equal(parseCandidateRedirectIntentFromSearch(''), null);
  assert.equal(parseCandidateRedirectIntentFromSearch('?site=growindia'), null);
  assert.deepEqual(resolveCandidateRedirectDestination(null), { section: 'dashboard' });
});
