import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeHybridMatchScore,
  filterOpportunityCandidate,
  opportunityFeedQuerySchema,
  sortOpportunityItems,
  type MatchedOpportunityItem,
  type RawOpportunityCandidate,
} from './matchingService.js';
import type { CandidateOnboardingRecord } from './onboardingService.js';
import type { CandidateSkillRecord } from './skillProfileService.js';

const SCHEME = 'https' + '://';
const ATS_HOST = ['jobs', 'acme', 'invalid'].join('.');

function makeCandidate(overrides: Partial<RawOpportunityCandidate> = {}): RawOpportunityCandidate {
  return {
    id: 'opp_1',
    sourceType: 'external',
    discoverySourceType: 'ats_board',
    provider: 'greenhouse',
    title: 'Software Engineering Intern',
    companyName: 'Acme Corp',
    location: 'Bengaluru, India',
    workMode: 'hybrid',
    opportunityType: 'internship',
    salaryMin: 30000,
    salaryMax: 45000,
    salaryCurrency: 'INR',
    salaryLabel: 'INR 30,000 - 45,000/month',
    stipendLabel: 'INR 35,000/month',
    internshipDuration: '6 months',
    qualification: 'B.Tech CS/IT',
    experienceLevel: 'Entry / Student',
    eligibility: '2026 & 2027 graduates',
    requiredSkills: ['TypeScript', 'React', 'PostgreSQL'],
    descriptionExcerpt: 'Build full-stack web apps using TypeScript, React, and PostgreSQL.',
    canonicalUrl: `${SCHEME}${ATS_HOST}/roles/1`,
    sourceUrl: `${SCHEME}${ATS_HOST}/board`,
    applicationUrl: `${SCHEME}${ATS_HOST}/roles/1/apply`,
    postedAt: new Date().toISOString(),
    expiresAt: null,
    ...overrides,
  };
}

function makeOnboarding(): CandidateOnboardingRecord {
  const now = new Date().toISOString();
  return {
    id: 'onb_1',
    userId: 'user_1',
    institutionId: null,
    fullName: 'Test Candidate',
    currentCity: 'Indore',
    candidateCategory: 'college_student',
    educationLevel: 'undergraduate',
    degreeOrQualification: 'B.Tech Computer Science',
    collegeOrUniversity: 'RGPV',
    specialization: 'Computer Science',
    graduationYear: 2027,
    employmentStatus: 'student',
    experienceLevel: 'student',
    preferredCareerDomain: 'Software Engineering',
    languages: ['English', 'Hindi'],
    careerObjectives: 'Full-stack software engineering internship',
    opportunityTypes: ['internships', 'full_time_jobs'],
    preferredIndustries: ['Software'],
    preferredJobRoles: ['Software Engineer', 'Software Engineering Intern'],
    preferredLocations: ['Bengaluru', 'Remote'],
    workModes: ['hybrid', 'remote'],
    expectedSalaryMin: 800000,
    expectedSalaryMax: 1200000,
    expectedStipendMin: 25000,
    expectedStipendMax: 50000,
    salaryCurrency: 'INR',
    availability: 'immediate',
    preferredInternshipDuration: '6 months',
    willingToRelocate: true,
    workSchedule: 'full_time',
    currentStep: 6,
    isCompleted: true,
    completedAt: now,
    createdAt: now,
    updatedAt: now,
  };
}

function makeSkills(): CandidateSkillRecord[] {
  const now = new Date().toISOString();
  return [
    {
      id: 'sk_1',
      userId: 'user_1',
      institutionId: null,
      skillId: null,
      skillName: 'TypeScript',
      normalizedName: 'typescript',
      category: 'programming_development',
      sourceKind: 'assessment_verified',
      proficiency: 'advanced',
      yearsExperience: 2,
      verificationId: 'ver_1',
      resumeFileId: null,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'sk_2',
      userId: 'user_1',
      institutionId: null,
      skillId: null,
      skillName: 'React',
      normalizedName: 'react',
      category: 'programming_development',
      sourceKind: 'candidate_confirmed',
      proficiency: 'intermediate',
      yearsExperience: 1,
      verificationId: null,
      resumeFileId: null,
      createdAt: now,
      updatedAt: now,
    },
  ];
}

test('opportunityFeedQuerySchema accepts manual search mode, sortBy, location, and expanded providers', () => {
  const parsed = opportunityFeedQuerySchema.parse({
    sourceType: 'external',
    provider: 'ashby',
    location: 'Bengaluru',
    searchMode: 'manual',
    sortBy: 'salary_high',
    minScore: '0',
    limit: '50',
  });
  assert.equal(parsed.provider, 'ashby');
  assert.equal(parsed.location, 'Bengaluru');
  assert.equal(parsed.searchMode, 'manual');
  assert.equal(parsed.sortBy, 'salary_high');
  assert.equal(parsed.limit, 50);

  const aiDefault = opportunityFeedQuerySchema.parse({});
  assert.equal(aiDefault.searchMode, 'ai_matched');
  assert.equal(aiDefault.sortBy, undefined);
});

test('filterOpportunityCandidate filters by location, provider, and extracted fields without fabrication', () => {
  const opp = makeCandidate();
  assert.equal(filterOpportunityCandidate(opp, { location: 'bengaluru' }), true);
  assert.equal(filterOpportunityCandidate(opp, { location: 'mumbai' }), false);
  assert.equal(filterOpportunityCandidate(opp, { provider: 'greenhouse' }), true);
  assert.equal(filterOpportunityCandidate(opp, { provider: 'lever' }), false);
  assert.equal(filterOpportunityCandidate(opp, { q: '2026 & 2027' }), true);
  assert.equal(filterOpportunityCandidate(opp, { q: 'B.Tech CS' }), true);
  assert.equal(filterOpportunityCandidate(opp, { q: 'Rust' }), false);
});

test('sortOpportunityItems sorts independently by match_score, latest, and salary_high', () => {
  const ctx = { onboarding: makeOnboarding(), skills: makeSkills(), roles: [] };
  const makeItem = (
    id: string,
    score: number,
    postedAt: string,
    salaryMax: number | null,
  ): MatchedOpportunityItem => {
    const base = makeCandidate({ id, postedAt, salaryMax, salaryMin: salaryMax ? salaryMax - 5000 : null });
    const match = { ...computeHybridMatchScore(base, ctx), totalScore: score };
    return { ...base, bookmarkId: null, bookmarkStage: null, match };
  };

  const items = [
    makeItem('a', 60, '2026-12-28T00:00:00.000Z', 120000),
    makeItem('b', 90, '2026-12-20T00:00:00.000Z', 40000),
    makeItem('c', 75, '2026-12-29T00:00:00.000Z', null),
  ];

  assert.deepEqual(
    sortOpportunityItems(items, 'match_score').map((i) => i.id),
    ['b', 'c', 'a'],
  );
  assert.deepEqual(
    sortOpportunityItems(items, 'latest').map((i) => i.id),
    ['c', 'a', 'b'],
  );
  assert.deepEqual(
    sortOpportunityItems(items, 'salary_high').map((i) => i.id),
    ['a', 'b', 'c'],
  );
});

test('computeHybridMatchScore returns deterministic matchedSkills, missingSkills, and bounded totalScore', () => {
  const opp = makeCandidate();
  const breakdown = computeHybridMatchScore(opp, {
    onboarding: makeOnboarding(),
    skills: makeSkills(),
    roles: [],
  });
  assert.ok(breakdown.totalScore >= 0 && breakdown.totalScore <= 100);
  assert.deepEqual(breakdown.matchedSkills, ['TypeScript', 'React']);
  assert.deepEqual(breakdown.missingSkills, ['PostgreSQL']);
  assert.ok(breakdown.reasons.length > 0);
});
