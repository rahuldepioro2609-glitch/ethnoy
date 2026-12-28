import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildEmptyJobApplicationMetrics,
  escapeCsvCell,
  finalizeLearnerJobMetrics,
  formatLearnerAnalyticsExportJson,
  formatReadinessOverviewCsv,
  toRoundedAvg,
  toSafeInt,
} from './analyticsService.js';

test('toSafeInt clamps negative, null, NaN, and fractional values safely', () => {
  assert.equal(toSafeInt(42), 42);
  assert.equal(toSafeInt('19'), 19);
  assert.equal(toSafeInt(12.9), 12);
  assert.equal(toSafeInt(-5), 0);
  assert.equal(toSafeInt(null), 0);
  assert.equal(toSafeInt(undefined), 0);
  assert.equal(toSafeInt('not-a-number'), 0);
});

test('toRoundedAvg returns null for empty inputs and rounds valid averages', () => {
  assert.equal(toRoundedAvg(null), null);
  assert.equal(toRoundedAvg(undefined), null);
  assert.equal(toRoundedAvg(''), null);
  assert.equal(toRoundedAvg('NaN'), null);
  assert.equal(toRoundedAvg(72.6), 73);
  assert.equal(toRoundedAvg('88.2'), 88);
});

test('finalizeLearnerJobMetrics hides adult-only job metrics for minor_under_18 and unknown', () => {
  const sample = {
    total: 5,
    submitted: 2,
    underReview: 1,
    shortlisted: 1,
    offered: 1,
    rejected: 0,
    withdrawn: 0,
  };
  assert.deepEqual(finalizeLearnerJobMetrics('minor_under_18', sample), buildEmptyJobApplicationMetrics(false));
  assert.deepEqual(finalizeLearnerJobMetrics('unknown', sample), buildEmptyJobApplicationMetrics(false));
});

test('finalizeLearnerJobMetrics preserves integer counts for verified adult_18_plus learners', () => {
  const result = finalizeLearnerJobMetrics('adult_18_plus', {
    total: 4,
    submitted: 1,
    underReview: 1,
    shortlisted: 1,
    offered: 1,
    rejected: 0,
    withdrawn: 0,
  });
  assert.equal(result.eligible, true);
  assert.equal(result.total, 4);
  assert.equal(result.offered, 1);
});

test('escapeCsvCell handles RFC 4180 quoting and neutralizes CSV formula injection', () => {
  assert.equal(escapeCsvCell('plain'), 'plain');
  assert.equal(escapeCsvCell(42), '42');
  assert.equal(escapeCsvCell(null), '');
  assert.equal(escapeCsvCell('a,b'), '"a,b"');
  assert.equal(escapeCsvCell('say "hi"'), '"say ""hi"""');
  assert.equal(escapeCsvCell('line1\nline2'), '"line1\nline2"');
  assert.equal(escapeCsvCell('=SUM(A1:A2)'), "'=SUM(A1:A2)");
  assert.equal(escapeCsvCell('+1+2'), "'+1+2");
  assert.equal(escapeCsvCell('-cmd'), "'-cmd");
  assert.equal(escapeCsvCell('@mention'), "'@mention");
  assert.equal(escapeCsvCell('\t=1'), "'\t=1");
  assert.equal(escapeCsvCell('\r=1'), "\"'\r=1\"");
});

test('formatReadinessOverviewCsv produces zero-PII deterministic rows with header', () => {
  const csv = formatReadinessOverviewCsv({
    scope: 'institution',
    generatedAt: '2026-12-27T00:00:00.000Z',
    learners: {
      total: 10,
      adult18Plus: 7,
      minorUnder18: 2,
      unknownAgeBand: 1,
      recruitmentOptedIn: 5,
      publicProfiles: 4,
    },
    learningPaths: {
      draft: 1,
      published: 3,
      archived: 0,
      totalEnrollments: 18,
      completedEnrollments: 6,
    },
    coding: {
      publishedChallenges: 4,
      totalSubmissions: 22,
      passedSubmissions: 11,
      queuedSubmissions: 3,
    },
    assessments: {
      publishedAssessments: 2,
      verifiedSkillBadges: 8,
      averageVerifiedScorePct: null,
    },
    mentor: {
      totalSessions: 9,
      totalMessages: 27,
    },
    portfolio: {
      activeProjects: 6,
      featuredProjects: 2,
      activeCredentialTokens: 3,
    },
    jobs: {
      draftPostings: 1,
      publishedPostings: 2,
      closedPostings: 1,
      totalApplications: 5,
      shortlistedApplications: 2,
      offeredApplications: 1,
    },
  });

  const lines = csv.trimEnd().split('\n');
  assert.equal(lines[0], 'scope,generated_at,category,metric,value');
  assert.equal(lines.length, 30);
  assert.ok(lines.includes('institution,2026-12-27T00:00:00.000Z,learners,adult_18_plus,7'));
  assert.ok(lines.includes('institution,2026-12-27T00:00:00.000Z,assessments,average_verified_score_pct,'));
  assert.ok(lines.includes('institution,2026-12-27T00:00:00.000Z,jobs,offered_applications,1'));
  assert.equal(/email|phone|dob|birth|user_id/i.test(csv), false);
});

test('formatLearnerAnalyticsExportJson enforces ADR-002 youth-safety and omits secrets', () => {
  const minorJson = formatLearnerAnalyticsExportJson({
    generatedAt: '2026-12-28T00:00:00.000Z',
    ageBand: 'minor_under_18',
    learning: {
      totalEnrollments: 2,
      activeEnrollments: 1,
      completedEnrollments: 1,
      averageProgressPct: 75.4,
      completedModules: 5,
      totalTimeSpentSeconds: 3600,
    },
    coding: {
      totalSubmissions: 4,
      passedSubmissions: 2,
      queuedSubmissions: 1,
    },
    assessments: {
      verifiedSkillBadges: 1,
      averageVerifiedScorePct: 88.2,
    },
    mentor: {
      totalSessions: 2,
      activeSessions: 1,
      totalUserMessages: 6,
    },
    portfolio: {
      activeProjects: 1,
      featuredProjects: 1,
      archivedProjects: 0,
      activeCredentialTokens: 0,
      revokedCredentialTokens: 0,
    },
    jobApplications: {
      eligible: true,
      total: 3,
      submitted: 3,
      underReview: 0,
      shortlisted: 0,
      offered: 0,
      rejected: 0,
      withdrawn: 0,
    },
  });

  const parsedMinor = JSON.parse(minorJson);
  assert.equal(parsedMinor.schemaVersion, 'balatalent.learner_readiness.v1');
  assert.equal(parsedMinor.zeroSecretNotice, true);
  assert.equal(parsedMinor.learning.averageProgressPct, 75);
  assert.equal(parsedMinor.assessments.averageVerifiedScorePct, 88);
  assert.deepEqual(parsedMinor.jobApplications, buildEmptyJobApplicationMetrics(false));
  assert.equal(/\b(email|phone|dob|birth|user_id|password|api_?key|rawToken|accessToken|credentialCode)\b/i.test(minorJson), false);
  assert.equal(/"secret"\s*:/i.test(minorJson), false);

  const adultJson = formatLearnerAnalyticsExportJson({
    generatedAt: '2026-12-28T00:00:00.000Z',
    ageBand: 'adult_18_plus',
    learning: {
      totalEnrollments: 1,
      activeEnrollments: 1,
      completedEnrollments: 0,
      averageProgressPct: null,
      completedModules: 1,
      totalTimeSpentSeconds: 600,
    },
    coding: { totalSubmissions: 0, passedSubmissions: 0, queuedSubmissions: 0 },
    assessments: { verifiedSkillBadges: 0, averageVerifiedScorePct: null },
    mentor: { totalSessions: 0, activeSessions: 0, totalUserMessages: 0 },
    portfolio: {
      activeProjects: 0,
      featuredProjects: 0,
      archivedProjects: 0,
      activeCredentialTokens: 1,
      revokedCredentialTokens: 0,
    },
    jobApplications: {
      eligible: true,
      total: 2,
      submitted: 1,
      underReview: 1,
      shortlisted: 0,
      offered: 0,
      rejected: 0,
      withdrawn: 0,
    },
  });
  const parsedAdult = JSON.parse(adultJson);
  assert.equal(parsedAdult.jobApplications.eligible, true);
  assert.equal(parsedAdult.jobApplications.total, 2);
});
