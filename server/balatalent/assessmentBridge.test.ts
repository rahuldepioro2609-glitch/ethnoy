import assert from 'node:assert/strict';
import test from 'node:test';
import {
  evaluatePassingStatus,
  extractVerifiedExamScore,
  isValidAssessmentStatusTransition,
} from './assessmentBridgeService.js';
import {
  createSkillAssessmentSchema,
  transitionSkillAssessmentStatusSchema,
  updateSkillAssessmentSchema,
} from './types.js';

const VALID_CBT_SCORE = {
  totalQuestions: 20,
  attempted: 18,
  correct: 15,
  incorrect: 3,
  unattempted: 2,
  totalScore: 60,
  maxScore: 80,
  percentage: 75,
  sectionScores: {
    Core: { correct: 15, total: 20, score: 60, maxScore: 80 },
  },
};

test('extractVerifiedExamScore parses valid Eltnoy online_exam_attempts.score payloads', () => {
  const extracted = extractVerifiedExamScore(VALID_CBT_SCORE);
  assert.deepEqual(extracted, {
    scorePct: 75,
    totalScore: 60,
    maxScore: 80,
  });
});

test('extractVerifiedExamScore rejects malformed, null, or negative score payloads', () => {
  assert.equal(extractVerifiedExamScore(null), null);
  assert.equal(extractVerifiedExamScore({ percentage: 90 }), null);
  assert.equal(extractVerifiedExamScore({ ...VALID_CBT_SCORE, percentage: -5 }), null);
  assert.equal(extractVerifiedExamScore({ ...VALID_CBT_SCORE, sectionScores: 'invalid' }), null);
});

test('evaluatePassingStatus enforces passing threshold cleanly', () => {
  assert.equal(evaluatePassingStatus(60, 60), true);
  assert.equal(evaluatePassingStatus(75, 60), true);
  assert.equal(evaluatePassingStatus(59, 60), false);
  assert.equal(evaluatePassingStatus(Number.NaN, 60), false);
});

test('assessment bridge lifecycle transitions enforce draft -> published -> archived -> draft', () => {
  assert.equal(isValidAssessmentStatusTransition('draft', 'published'), true);
  assert.equal(isValidAssessmentStatusTransition('draft', 'archived'), true);
  assert.equal(isValidAssessmentStatusTransition('published', 'archived'), true);
  assert.equal(isValidAssessmentStatusTransition('published', 'draft'), false);
  assert.equal(isValidAssessmentStatusTransition('archived', 'published'), false);
  assert.equal(isValidAssessmentStatusTransition('archived', 'draft'), true);
});

test('createSkillAssessmentSchema validates slug, examCode, passingPercentage, and strict fields', () => {
  const valid = createSkillAssessmentSchema.safeParse({
    slug: 'python-core-cbt-2026',
    skillId: 'btsk_python',
    examCode: 'CBT_PY_101',
    title: 'Python Core Skill Assessment',
    description: 'Verifies core Python syntax, data structures, and control flow.',
    passingPercentage: 65,
  });
  assert.equal(valid.success, true);

  const invalidExamCode = createSkillAssessmentSchema.safeParse({
    slug: 'python-core-cbt-2026',
    skillId: 'btsk_python',
    examCode: 'bad exam code!',
    title: 'Python Core Skill Assessment',
  });
  assert.equal(invalidExamCode.success, false);

  const outOfRange = createSkillAssessmentSchema.safeParse({
    slug: 'python-core-cbt-2026',
    skillId: 'btsk_python',
    examCode: 'CBT_PY_101',
    title: 'Python Core Skill Assessment',
    passingPercentage: 105,
  });
  assert.equal(outOfRange.success, false);
});

test('updateSkillAssessmentSchema and transitionSkillAssessmentStatusSchema enforce strict validation', () => {
  assert.equal(updateSkillAssessmentSchema.safeParse({ passingPercentage: 70 }).success, true);
  assert.equal(updateSkillAssessmentSchema.safeParse({ unknownField: true }).success, false);
  assert.equal(transitionSkillAssessmentStatusSchema.safeParse({ status: 'published' }).success, true);
  assert.equal(transitionSkillAssessmentStatusSchema.safeParse({ status: 'closed' }).success, false);
});
