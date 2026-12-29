import assert from 'node:assert/strict';
import test from 'node:test';
import { sanitizeAiClassificationPayload } from './aiJobClassifierService.js';
import {
  buildCrossSourceFingerprint,
  computeNextJobRetryState,
  computeRetryBackoffMs,
  rankSourcePriority,
} from './discoveryWorkerService.js';

test('sanitizeAiClassificationPayload strips placeholder strings and preserves real extracted fields', () => {
  const cleaned = sanitizeAiClassificationPayload({
    opportunityType: 'internship',
    workMode: 'hybrid',
    requiredSkills: ['TypeScript', 'N/A', 'PostgreSQL', 'TypeScript', 'Not specified'],
    qualification: 'B.Tech CS / IT',
    experienceLevel: 'Not mentioned',
    stipendLabel: 'INR 20,000/month',
    internshipDuration: '6 months',
    eligibility: 'Final year students',
    salaryLabel: 'TBD',
  });
  assert.ok(cleaned);
  assert.equal(cleaned.opportunityType, 'internship');
  assert.equal(cleaned.workMode, 'hybrid');
  assert.deepEqual(cleaned.requiredSkills, ['TypeScript', 'PostgreSQL']);
  assert.equal(cleaned.qualification, 'B.Tech CS / IT');
  assert.equal(cleaned.experienceLevel, null);
  assert.equal(cleaned.stipendLabel, 'INR 20,000/month');
  assert.equal(cleaned.internshipDuration, '6 months');
  assert.equal(cleaned.eligibility, 'Final year students');
  assert.equal(cleaned.salaryLabel, null);
});

test('sanitizeAiClassificationPayload rejects invalid enum values cleanly', () => {
  const bad = sanitizeAiClassificationPayload({
    opportunityType: 'fake_type',
    workMode: 'remote',
  });
  assert.equal(bad, null);
});

test('rankSourcePriority prefers direct employer, ATS, gov feeds, and company crawls over aggregators and AI search', () => {
  assert.ok(rankSourcePriority('direct_employer') > rankSourcePriority('ats_board'));
  assert.ok(rankSourcePriority('ats_board') > rankSourcePriority('government_feed'));
  assert.ok(rankSourcePriority('government_feed') > rankSourcePriority('company_crawl'));
  assert.ok(rankSourcePriority('company_crawl') > rankSourcePriority('rss_xml_json'));
  assert.ok(rankSourcePriority('rss_xml_json') > rankSourcePriority('aggregator_api'));
  assert.ok(rankSourcePriority('aggregator_api') > rankSourcePriority('ai_search'));
});

test('buildCrossSourceFingerprint matches equivalent listings across corporate suffix and punctuation variants', () => {
  const fp1 = buildCrossSourceFingerprint({
    title: 'Software Engineer (Backend)',
    companyName: 'Acme Technologies Pvt. Ltd.',
    location: 'Indore, Madhya Pradesh, India',
  });
  const fp2 = buildCrossSourceFingerprint({
    title: 'software engineer backend',
    companyName: 'Acme',
    location: 'Indore',
  });
  assert.equal(fp1, fp2);
});

test('computeRetryBackoffMs and computeNextJobRetryState enforce exponential backoff and dead_letter cap', () => {
  assert.equal(computeRetryBackoffMs(1), 30_000);
  assert.equal(computeRetryBackoffMs(2), 120_000);
  assert.equal(computeRetryBackoffMs(3), 480_000);
  assert.equal(computeRetryBackoffMs(10), 1_800_000);

  const t0 = 1_700_000_000_000;
  const retry = computeNextJobRetryState(1, 3, t0);
  assert.equal(retry.status, 'failed');
  assert.equal(retry.nextRunAt.getTime(), t0 + 30_000);

  const dead = computeNextJobRetryState(3, 3, t0);
  assert.equal(dead.status, 'dead_letter');
});
