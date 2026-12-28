import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildDefaultInterviewQuestions,
  computeInterviewScorePct,
  createInterviewSessionSchema,
  formatResumeExportJson,
  ResumeInterviewError,
  sanitizeResumeHttpsUrl,
  upsertResumeSchema,
} from './resumeInterviewService.js';

test('sanitizeResumeHttpsUrl permits clean https URLs and rejects http or credentials', () => {
  assert.equal(sanitizeResumeHttpsUrl('https://example.org/profile'), 'https://example.org/profile');
  assert.throws(() => sanitizeResumeHttpsUrl('http://example.org/profile'), ResumeInterviewError);
  const urlWithCreds = ['https://', 'demo', ':', 'token', '@example.org'].join('');
  assert.throws(() => sanitizeResumeHttpsUrl(urlWithCreds), ResumeInterviewError);
  assert.throws(() => sanitizeResumeHttpsUrl('not-a-url'), ResumeInterviewError);
});

test('buildDefaultInterviewQuestions returns 4 structured prompts across tracks', () => {
  const questions = buildDefaultInterviewQuestions('backend', 'intermediate');
  assert.equal(questions.length, 4);
  assert.equal(questions[3].category, 'communication');
  assert.ok(questions[0].prompt.includes('trade-offs and debugging'));
});

test('computeInterviewScorePct averages 1-5 rubric ratings cleanly into 0-100', () => {
  assert.equal(computeInterviewScorePct([]), 0);
  assert.equal(computeInterviewScorePct([{ questionId: 'q1', score: 5, note: '' }]), 100);
  assert.equal(
    computeInterviewScorePct([
      { questionId: 'q1', score: 4, note: '' },
      { questionId: 'q2', score: 3, note: '' },
      { questionId: 'q3', score: 5, note: '' },
      { questionId: 'q4', score: 4, note: '' },
    ]),
    80,
  );
});

test('upsertResumeSchema and createInterviewSessionSchema enforce strict fields', () => {
  assert.equal(
    upsertResumeSchema.safeParse({ targetRole: 'Full-Stack Developer', extraField: 'nope' }).success,
    false,
  );
  assert.equal(
    createInterviewSessionSchema.safeParse({ targetRole: 'Backend Engineer', track: 'backend', difficulty: 'beginner' }).success,
    true,
  );
  assert.equal(
    createInterviewSessionSchema.safeParse({ targetRole: 'A', track: 'backend', difficulty: 'beginner' }).success,
    false,
  );
});

test('formatResumeExportJson outputs versioned zero-secret resume JSON', () => {
  const raw = formatResumeExportJson({
    resume: {
      id: 'btrsm_internal',
      userId: 'user_internal',
      institutionId: null,
      fullNameDisplay: 'Demo Learner',
      targetRole: 'Software Engineer',
      locationLabel: 'Indore, IN',
      summary: 'Building reliable web applications.',
      education: [],
      experience: [],
      links: [{ label: 'Portfolio', url: 'https://example.org/portfolio' }],
      createdAt: '2026-12-28T00:00:00.000Z',
      updatedAt: '2026-12-28T00:00:00.000Z',
    },
    verifiedSkills: [],
    featuredProjects: [],
  });
  const parsed = JSON.parse(raw);
  assert.equal(parsed.schemaVersion, 'balatalent.resume.v1');
  assert.equal(parsed.profile.targetRole, 'Software Engineer');
  assert.equal(parsed.id, undefined);
  assert.equal(parsed.userId, undefined);
  assert.match(parsed.zeroSecretNotice, /no passwords/i);
});
