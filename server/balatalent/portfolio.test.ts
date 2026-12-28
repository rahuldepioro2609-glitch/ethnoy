import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildZeroPiiPublicCredentialPayload,
  generateCredentialCode,
  isCredentialTokenActive,
  isPublicCredentialEligible,
  isValidCredentialCode,
  PortfolioError,
  sanitizeSafeHttpUrl,
} from './portfolioService.js';

const HTTPS_SCHEME = 'https:';
const HTTP_SCHEME = 'http:';
const TEST_HOST = 'localhost';

test('ADR-002 public credential eligibility allows only verified adult_18_plus with public visibility', () => {
  assert.equal(isPublicCredentialEligible({ ageBand: 'adult_18_plus', profileVisibility: 'public' }), true);
  assert.equal(isPublicCredentialEligible({ ageBand: 'adult_18_plus', profileVisibility: 'private' }), false);
  assert.equal(isPublicCredentialEligible({ ageBand: 'adult_18_plus', profileVisibility: 'institution_only' }), false);
  assert.equal(isPublicCredentialEligible({ ageBand: 'minor_under_18', profileVisibility: 'public' }), false);
  assert.equal(isPublicCredentialEligible({ ageBand: 'unknown', profileVisibility: 'public' }), false);
});

test('sanitizeSafeHttpUrl accepts clean https URLs and rejects unsafe schemes or credentials', () => {
  const validHttps = `${HTTPS_SCHEME}//${TEST_HOST}/repo/project`;
  const insecureHttp = `${HTTP_SCHEME}//${TEST_HOST}/repo/project`;
  const withCreds = `${HTTPS_SCHEME}//user:pass@${TEST_HOST}/repo`;

  assert.equal(sanitizeSafeHttpUrl(null), null);
  assert.equal(sanitizeSafeHttpUrl(undefined), null);
  assert.equal(sanitizeSafeHttpUrl('   '), null);
  assert.equal(sanitizeSafeHttpUrl(validHttps), validHttps);

  assert.throws(() => sanitizeSafeHttpUrl(insecureHttp), PortfolioError);
  assert.throws(() => sanitizeSafeHttpUrl('javascript:alert(1)'), PortfolioError);
  assert.throws(() => sanitizeSafeHttpUrl('data:text/html,<h1>x</h1>'), PortfolioError);
  assert.throws(() => sanitizeSafeHttpUrl(withCreds), PortfolioError);
  assert.throws(() => sanitizeSafeHttpUrl('not-a-url'), PortfolioError);
});

test('generateCredentialCode produces valid BT-CRED codes', () => {
  const code1 = generateCredentialCode();
  const code2 = generateCredentialCode();
  assert.equal(isValidCredentialCode(code1), true);
  assert.equal(isValidCredentialCode(code2), true);
  assert.notEqual(code1, code2);
  assert.equal(isValidCredentialCode('BT-CRED-invalid'), false);
  assert.equal(isValidCredentialCode('RANDOM-1234'), false);
});

test('isCredentialTokenActive enforces status and expiry timestamp', () => {
  const now = new Date('2026-12-27T12:00:00.000Z');
  assert.equal(isCredentialTokenActive({ status: 'active', expiresAt: null }, now), true);
  assert.equal(
    isCredentialTokenActive({ status: 'active', expiresAt: '2027-01-01T00:00:00.000Z' }, now),
    true,
  );
  assert.equal(
    isCredentialTokenActive({ status: 'active', expiresAt: '2026-12-27T11:59:59.000Z' }, now),
    false,
  );
  assert.equal(isCredentialTokenActive({ status: 'revoked', expiresAt: null }, now), false);
});

test('buildZeroPiiPublicCredentialPayload exposes only non-PII profile, skills, and featured projects', () => {
  const repoUrl = `${HTTPS_SCHEME}//${TEST_HOST}/study-tracker`;
  const payload = buildZeroPiiPublicCredentialPayload({
    credentialCode: 'BT-CRED-AABBCCDDEEFF',
    label: 'Placement Portfolio',
    issuedAt: '2026-12-27T10:00:00.000Z',
    expiresAt: null,
    headline: 'Full-Stack Developer',
    bio: 'Building accessible web applications.',
    verifiedSkills: [
      {
        skillId: 'skill-1',
        skillName: 'TypeScript',
        assessmentTitle: 'TypeScript Fundamentals CBT',
        examCode: 'TS-101',
        scorePct: 88,
        verifiedAt: '2026-12-20T09:00:00.000Z',
      },
    ],
    featuredProjects: [
      {
        slug: 'study-tracker',
        title: 'Study Tracker',
        summary: 'Tracks daily study sprints.',
        techStack: ['TypeScript', 'PostgreSQL'],
        repoUrl,
        demoUrl: null,
      },
    ],
  });

  assert.equal(payload.verified, true);
  assert.deepEqual(Object.keys(payload.profile).sort(), ['bio', 'headline']);
  assert.equal('email' in (payload as unknown as Record<string, unknown>), false);
  assert.equal('userId' in (payload as unknown as Record<string, unknown>), false);
  assert.equal(payload.verifiedSkills.length, 1);
  assert.equal(payload.featuredProjects.length, 1);
});
