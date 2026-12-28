import assert from 'node:assert/strict';
import test from 'node:test';
import {
  getExternalConnectorsStatus,
  isValidApplicationReviewStatus,
  isValidPostingTransition,
} from './jobsBoardService.js';
import {
  createJobPostingSchema,
  reviewJobApplicationSchema,
  submitJobApplicationSchema,
} from './types.js';

test('ADR-004: external job-board connectors remain disabled by policy', () => {
  const status = getExternalConnectorsStatus();
  assert.equal(status.enabled, false);
  assert.equal(status.reason, 'external_connectors_disabled_by_policy');
  assert.deepEqual(status.connectors, ['jooble', 'adzuna', 'greenhouse', 'lever', 'ashby']);
});

test('posting lifecycle transitions enforce draft -> published -> closed/archived flow', () => {
  assert.equal(isValidPostingTransition('draft', 'published'), true);
  assert.equal(isValidPostingTransition('draft', 'closed'), false);
  assert.equal(isValidPostingTransition('published', 'closed'), true);
  assert.equal(isValidPostingTransition('closed', 'published'), true);
  assert.equal(isValidPostingTransition('archived', 'published'), false);
  assert.equal(isValidPostingTransition('archived', 'draft'), true);
});

test('application review transitions block reviewing withdrawn applications', () => {
  assert.equal(isValidApplicationReviewStatus('submitted', 'under_review'), true);
  assert.equal(isValidApplicationReviewStatus('under_review', 'shortlisted'), true);
  assert.equal(isValidApplicationReviewStatus('shortlisted', 'offered'), true);
  assert.equal(isValidApplicationReviewStatus('withdrawn', 'shortlisted'), false);
  assert.equal(isValidApplicationReviewStatus('withdrawn', 'offered'), false);
});

test('createJobPostingSchema validates strict slug, enums, and rejects unknown fields', () => {
  const valid = createJobPostingSchema.safeParse({
    slug: 'junior-backend-engineer-2026',
    title: 'Junior Backend Engineer',
    organizationName: 'Acme Tech Labs',
    jobType: 'full_time',
    workMode: 'hybrid',
    location: 'Indore, MP',
    description: 'Build reliable Node.js and PostgreSQL APIs with our core engineering team.',
    requiredSkills: ['TypeScript', 'PostgreSQL'],
    stipendOrSalaryLabel: 'INR 6-8 LPA',
    applicationDeadline: '2027-03-31',
  });
  assert.equal(valid.success, true);

  const invalidSlug = createJobPostingSchema.safeParse({
    slug: 'Bad Slug!',
    title: 'Junior Backend Engineer',
    organizationName: 'Acme Tech Labs',
    jobType: 'full_time',
    workMode: 'hybrid',
    description: 'Build reliable Node.js and PostgreSQL APIs with our core engineering team.',
  });
  assert.equal(invalidSlug.success, false);

  const extraField = createJobPostingSchema.safeParse({
    slug: 'valid-slug-123',
    title: 'Junior Backend Engineer',
    organizationName: 'Acme Tech Labs',
    jobType: 'full_time',
    workMode: 'hybrid',
    description: 'Build reliable Node.js and PostgreSQL APIs with our core engineering team.',
    adultOnly: false,
  });
  assert.equal(extraField.success, false);
});

test('submitJobApplicationSchema and reviewJobApplicationSchema reject invalid payloads', () => {
  assert.equal(submitJobApplicationSchema.safeParse({ coverNote: 'Excited to apply.' }).success, true);
  assert.equal(reviewJobApplicationSchema.safeParse({ status: 'shortlisted', reviewerNote: 'Strong portfolio' }).success, true);
  assert.equal(reviewJobApplicationSchema.safeParse({ status: 'withdrawn' }).success, false);
});
