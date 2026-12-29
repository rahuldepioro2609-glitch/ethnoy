import { z } from 'zod';

export const AGE_BANDS = ['unknown', 'minor_under_18', 'adult_18_plus'] as const;
export type AgeBand = (typeof AGE_BANDS)[number];

export const GUARDIAN_CONSENT_STATUSES = ['not_required', 'pending', 'verified', 'revoked'] as const;
export type GuardianConsentStatus = (typeof GUARDIAN_CONSENT_STATUSES)[number];

export const PROFILE_VISIBILITIES = ['private', 'institution_only', 'public'] as const;
export type ProfileVisibility = (typeof PROFILE_VISIBILITIES)[number];

export const CONSENT_TYPES = [
  'guardian_learning',
  'guardian_internship',
  'adult_recruitment',
  'public_portfolio',
  'ai_processing',
] as const;
export type ConsentType = (typeof CONSENT_TYPES)[number];

export const CONSENT_DECISIONS = ['granted', 'revoked', 'pending'] as const;
export type ConsentDecision = (typeof CONSENT_DECISIONS)[number];

export interface BalaTalentProfile {
  id: string;
  userId: string;
  institutionId: string | null;
  ageBand: AgeBand;
  dateOfBirth: string | null;
  guardianConsentStatus: GuardianConsentStatus;
  profileVisibility: ProfileVisibility;
  recruitmentEnabled: boolean;
  headline: string;
  bio: string;
  createdAt: string;
  updatedAt: string;
}

export interface BalaTalentConsentRecord {
  id: string;
  userId: string;
  institutionId: string | null;
  consentType: ConsentType;
  decision: ConsentDecision;
  guardianName: string | null;
  guardianContact: string | null;
  policyVersion: string;
  evidenceJson: Record<string, unknown>;
  recordedByUserId: string | null;
  createdAt: string;
}

export interface BalaTalentCapabilities {
  ageBand: AgeBand;
  learningEnabled: boolean;
  codingPracticeEnabled: boolean;
  aiCareerMentorEnabled: boolean;
  recruitmentEligible: boolean;
  recruitmentActive: boolean;
  publicPortfolioAllowed: boolean;
  employerDiscoveryAllowed: boolean;
  requiresAgeVerification: boolean;
}

export const updateProfileSchema = z.object({
  ageBand: z.enum(AGE_BANDS).optional(),
  dateOfBirth: z.string().date().nullable().optional(),
  profileVisibility: z.enum(PROFILE_VISIBILITIES).optional(),
  recruitmentEnabled: z.boolean().optional(),
  headline: z.string().trim().max(200).optional(),
  bio: z.string().trim().max(2000).optional(),
}).strict();

export type UpdateProfileInput = z.infer<typeof updateProfileSchema>;

export const recordConsentSchema = z.object({
  consentType: z.enum(CONSENT_TYPES),
  decision: z.enum(CONSENT_DECISIONS),
  guardianName: z.string().trim().min(2).max(120).optional(),
  guardianContact: z.string().trim().min(5).max(160).optional(),
  policyVersion: z.string().trim().min(1).max(64).default('2026-12-v1'),
  evidenceJson: z.record(z.string(), z.unknown()).optional(),
}).strict();

export type RecordConsentInput = z.infer<typeof recordConsentSchema>;

// ---------------------------------------------------------------------------
// Phase 006: Learning Paths & Skill Graph Foundation
// ---------------------------------------------------------------------------

export const SKILL_CATEGORIES = [
  'programming',
  'data_ai',
  'web_mobile',
  'cloud_devops',
  'core_cs',
  'exam_prep',
  'career_readiness',
] as const;
export type SkillCategory = (typeof SKILL_CATEGORIES)[number];

export const SKILL_LEVELS = ['beginner', 'intermediate', 'advanced'] as const;
export type SkillLevel = (typeof SKILL_LEVELS)[number];

export const LEARNING_TRACKS = [
  'coding',
  'ai_ml',
  'web_dev',
  'data_science',
  'competitive_exam',
  'career_foundations',
] as const;
export type LearningTrack = (typeof LEARNING_TRACKS)[number];

export const PATH_STATUSES = ['draft', 'published', 'archived'] as const;
export type PathStatus = (typeof PATH_STATUSES)[number];

export const MODULE_TYPES = ['lesson', 'coding_lab', 'quiz', 'project', 'reading'] as const;
export type ModuleType = (typeof MODULE_TYPES)[number];

export const ENROLLMENT_STATUSES = ['active', 'completed', 'paused', 'dropped'] as const;
export type EnrollmentStatus = (typeof ENROLLMENT_STATUSES)[number];

export const MODULE_PROGRESS_STATUSES = ['not_started', 'in_progress', 'completed'] as const;
export type ModuleProgressStatus = (typeof MODULE_PROGRESS_STATUSES)[number];

export interface BalaTalentSkill {
  id: string;
  slug: string;
  name: string;
  category: SkillCategory;
  level: SkillLevel;
  description: string;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface BalaTalentLearningPath {
  id: string;
  slug: string;
  title: string;
  summary: string;
  track: LearningTrack;
  difficulty: SkillLevel;
  estimatedHours: number;
  skillIds: string[];
  institutionId: string | null;
  status: PathStatus;
  youthSafe: boolean;
  moduleCount?: number;
  publishedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface BalaTalentPathModule {
  id: string;
  pathId: string;
  position: number;
  title: string;
  moduleType: ModuleType;
  summary: string;
  estimatedMinutes: number;
  skillId: string | null;
  contentRef: string | null;
  isRequired: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface BalaTalentEnrollment {
  id: string;
  userId: string;
  pathId: string;
  institutionId: string | null;
  status: EnrollmentStatus;
  progressPct: number;
  enrolledAt: string;
  completedAt: string | null;
  lastActivityAt: string;
  createdAt: string;
  updatedAt: string;
}

export interface BalaTalentModuleProgress {
  id: string;
  userId: string;
  enrollmentId: string;
  pathId: string;
  moduleId: string;
  status: ModuleProgressStatus;
  scorePct: number | null;
  timeSpentSeconds: number;
  completedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface BalaTalentLearningPathDetail {
  path: BalaTalentLearningPath;
  modules: BalaTalentPathModule[];
  enrollment: BalaTalentEnrollment | null;
  moduleProgress: BalaTalentModuleProgress[];
}

export const listLearningPathsQuerySchema = z.object({
  track: z.enum(LEARNING_TRACKS).optional(),
  difficulty: z.enum(SKILL_LEVELS).optional(),
}).strict();

export const updateModuleProgressSchema = z.object({
  status: z.enum(MODULE_PROGRESS_STATUSES),
  scorePct: z.number().int().min(0).max(100).nullable().optional(),
  timeSpentSecondsDelta: z.number().int().min(0).max(86400).optional(),
}).strict();

export type UpdateModuleProgressInput = z.infer<typeof updateModuleProgressSchema>;

// ---------------------------------------------------------------------------
// Phase 008: Learning Path & Skill Authoring Schemas
// ---------------------------------------------------------------------------

const SLUG_RE = /^[a-z0-9][a-z0-9-]{1,78}[a-z0-9]$/;

export const createSkillSchema = z.object({
  slug: z.string().trim().regex(SLUG_RE, 'Slug must be 3-80 lowercase alphanumeric/hyphen characters.'),
  name: z.string().trim().min(2).max(120),
  category: z.enum(SKILL_CATEGORIES),
  level: z.enum(SKILL_LEVELS).default('beginner'),
  description: z.string().trim().max(1000).default(''),
}).strict();
export type CreateSkillInput = z.infer<typeof createSkillSchema>;

export const createLearningPathSchema = z.object({
  slug: z.string().trim().regex(SLUG_RE, 'Slug must be 3-80 lowercase alphanumeric/hyphen characters.'),
  title: z.string().trim().min(3).max(160),
  summary: z.string().trim().max(1500).default(''),
  track: z.enum(LEARNING_TRACKS),
  difficulty: z.enum(SKILL_LEVELS).default('beginner'),
  estimatedHours: z.number().int().min(1).max(2000).default(10),
  skillIds: z.array(z.string().trim().min(1).max(80)).max(50).default([]),
  youthSafe: z.boolean().default(true),
}).strict();
export type CreateLearningPathInput = z.infer<typeof createLearningPathSchema>;

export const updateLearningPathSchema = z.object({
  title: z.string().trim().min(3).max(160).optional(),
  summary: z.string().trim().max(1500).optional(),
  track: z.enum(LEARNING_TRACKS).optional(),
  difficulty: z.enum(SKILL_LEVELS).optional(),
  estimatedHours: z.number().int().min(1).max(2000).optional(),
  skillIds: z.array(z.string().trim().min(1).max(80)).max(50).optional(),
  youthSafe: z.boolean().optional(),
}).strict();
export type UpdateLearningPathInput = z.infer<typeof updateLearningPathSchema>;

export const transitionPathStatusSchema = z.object({
  status: z.enum(PATH_STATUSES),
}).strict();
export type TransitionPathStatusInput = z.infer<typeof transitionPathStatusSchema>;

export const createPathModuleSchema = z.object({
  position: z.number().int().min(1).max(500),
  title: z.string().trim().min(2).max(160),
  moduleType: z.enum(MODULE_TYPES),
  summary: z.string().trim().max(1500).default(''),
  estimatedMinutes: z.number().int().min(1).max(600).default(30),
  skillId: z.string().trim().min(1).max(80).nullable().optional(),
  contentRef: z.string().trim().min(1).max(200).nullable().optional(),
  isRequired: z.boolean().default(true),
}).strict();
export type CreatePathModuleInput = z.infer<typeof createPathModuleSchema>;

export const updatePathModuleSchema = z.object({
  position: z.number().int().min(1).max(500).optional(),
  title: z.string().trim().min(2).max(160).optional(),
  moduleType: z.enum(MODULE_TYPES).optional(),
  summary: z.string().trim().max(1500).optional(),
  estimatedMinutes: z.number().int().min(1).max(600).optional(),
  skillId: z.string().trim().min(1).max(80).nullable().optional(),
  contentRef: z.string().trim().min(1).max(200).nullable().optional(),
  isRequired: z.boolean().optional(),
  remove: z.boolean().optional(),
}).strict();
export type UpdatePathModuleInput = z.infer<typeof updatePathModuleSchema>;

// ---------------------------------------------------------------------------
// Phase 009: Coding Challenge Bank & Practice Submissions Foundation
// ---------------------------------------------------------------------------

export const CODING_LANGUAGES = ['python', 'javascript', 'typescript', 'java', 'cpp', 'c', 'sql'] as const;
export type CodingLanguage = (typeof CODING_LANGUAGES)[number];

export const SUBMISSION_STATUSES = [
  'queued',
  'running',
  'passed',
  'failed',
  'error',
  'execution_unavailable',
] as const;
export type SubmissionStatus = (typeof SUBMISSION_STATUSES)[number];

export interface BalaTalentCodingChallenge {
  id: string;
  slug: string;
  title: string;
  statement: string;
  difficulty: SkillLevel;
  allowedLanguages: CodingLanguage[];
  starterCode: Record<string, string>;
  timeLimitMs: number;
  memoryLimitMb: number;
  skillId: string | null;
  institutionId: string | null;
  status: PathStatus;
  youthSafe: boolean;
  sampleCaseCount?: number;
  publishedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface BalaTalentChallengeTestCase {
  id: string;
  challengeId: string;
  position: number;
  inputText: string;
  expectedOutput: string;
  isSample: boolean;
  weight: number;
  createdAt: string;
  updatedAt: string;
}

export interface BalaTalentCodeSubmission {
  id: string;
  userId: string;
  challengeId: string;
  institutionId: string | null;
  language: CodingLanguage;
  sourceCode: string;
  status: SubmissionStatus;
  executionBackend: string;
  passedCases: number;
  totalCases: number;
  runtimeMs: number | null;
  resultSummary: Record<string, unknown>;
  jobId: string | null;
  submittedAt: string;
  completedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export const listCodingChallengesQuerySchema = z.object({
  difficulty: z.enum(SKILL_LEVELS).optional(),
  language: z.enum(CODING_LANGUAGES).optional(),
}).strict();

export const createCodingChallengeSchema = z.object({
  slug: z.string().trim().regex(SLUG_RE, 'Slug must be 3-80 lowercase alphanumeric/hyphen characters.'),
  title: z.string().trim().min(3).max(160),
  statement: z.string().trim().min(10).max(12000),
  difficulty: z.enum(SKILL_LEVELS).default('beginner'),
  allowedLanguages: z.array(z.enum(CODING_LANGUAGES)).min(1).max(7).default(['python', 'javascript']),
  starterCode: z.record(z.string(), z.string().max(16000)).default({}),
  timeLimitMs: z.number().int().min(100).max(30000).default(2000),
  memoryLimitMb: z.number().int().min(32).max(2048).default(256),
  skillId: z.string().trim().min(1).max(80).nullable().optional(),
  youthSafe: z.boolean().default(true),
}).strict();
export type CreateCodingChallengeInput = z.infer<typeof createCodingChallengeSchema>;

export const updateCodingChallengeSchema = z.object({
  title: z.string().trim().min(3).max(160).optional(),
  statement: z.string().trim().min(10).max(12000).optional(),
  difficulty: z.enum(SKILL_LEVELS).optional(),
  allowedLanguages: z.array(z.enum(CODING_LANGUAGES)).min(1).max(7).optional(),
  starterCode: z.record(z.string(), z.string().max(16000)).optional(),
  timeLimitMs: z.number().int().min(100).max(30000).optional(),
  memoryLimitMb: z.number().int().min(32).max(2048).optional(),
  skillId: z.string().trim().min(1).max(80).nullable().optional(),
  youthSafe: z.boolean().optional(),
}).strict();
export type UpdateCodingChallengeInput = z.infer<typeof updateCodingChallengeSchema>;

export const transitionChallengeStatusSchema = z.object({
  status: z.enum(PATH_STATUSES),
}).strict();
export type TransitionChallengeStatusInput = z.infer<typeof transitionChallengeStatusSchema>;

export const createChallengeTestCaseSchema = z.object({
  position: z.number().int().min(1).max(500),
  inputText: z.string().max(16000).default(''),
  expectedOutput: z.string().max(16000).default(''),
  isSample: z.boolean().default(true),
  weight: z.number().int().min(1).max(100).default(1),
}).strict();
export type CreateChallengeTestCaseInput = z.infer<typeof createChallengeTestCaseSchema>;

export const createCodeSubmissionSchema = z.object({
  language: z.enum(CODING_LANGUAGES),
  sourceCode: z.string().min(1).max(65536),
}).strict();
export type CreateCodeSubmissionInput = z.infer<typeof createCodeSubmissionSchema>;

// ---------------------------------------------------------------------------
// Phase 012: AI Career Mentor & Study Coach Foundation (ADR-004)
// ---------------------------------------------------------------------------

export const MENTOR_MODES = ['study_coach', 'career_mentor', 'coding_hint', 'exam_prep'] as const;
export type MentorMode = (typeof MENTOR_MODES)[number];

export const MENTOR_SESSION_STATUSES = ['active', 'archived'] as const;
export type MentorSessionStatus = (typeof MENTOR_SESSION_STATUSES)[number];

export interface BalaTalentMentorProviderStatus {
  configured: boolean;
  provider: 'gemini';
  model: string;
  viaEgressProxy: boolean;
}

export interface BalaTalentMentorSession {
  id: string;
  userId: string;
  institutionId: string | null;
  mode: MentorMode;
  title: string;
  ageBandSnapshot: AgeBand;
  status: MentorSessionStatus;
  messageCount: number;
  lastMessageAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface BalaTalentMentorMessage {
  id: string;
  sessionId: string;
  userId: string;
  role: 'user' | 'assistant';
  content: string;
  provider: string;
  modelName: string | null;
  promptTokens: number | null;
  outputTokens: number | null;
  createdAt: string;
}

export const createMentorSessionSchema = z.object({
  mode: z.enum(MENTOR_MODES).default('study_coach'),
  title: z.string().trim().min(2).max(160),
}).strict();
export type CreateMentorSessionInput = z.infer<typeof createMentorSessionSchema>;

export const sendMentorMessageSchema = z.object({
  content: z.string().trim().min(1).max(4000),
}).strict();
export type SendMentorMessageInput = z.infer<typeof sendMentorMessageSchema>;

// ---------------------------------------------------------------------------
// Phase 014: Adult-Only (18+) Job & Placement Board Foundation (ADR-002/004)
// ---------------------------------------------------------------------------

export const JOB_TYPES = ['full_time', 'internship', 'apprenticeship', 'contract'] as const;
export type JobType = (typeof JOB_TYPES)[number];

export const WORK_MODES = ['onsite', 'remote', 'hybrid'] as const;
export type WorkMode = (typeof WORK_MODES)[number];

export const JOB_POSTING_STATUSES = ['draft', 'published', 'closed', 'archived'] as const;
export type JobPostingStatus = (typeof JOB_POSTING_STATUSES)[number];

export const JOB_APPLICATION_STATUSES = [
  'submitted',
  'under_review',
  'shortlisted',
  'rejected',
  'withdrawn',
  'offered',
] as const;
export type JobApplicationStatus = (typeof JOB_APPLICATION_STATUSES)[number];

export const REVIEWABLE_JOB_APPLICATION_STATUSES = [
  'under_review',
  'shortlisted',
  'rejected',
  'offered',
] as const;
export type ReviewableJobApplicationStatus = (typeof REVIEWABLE_JOB_APPLICATION_STATUSES)[number];

export interface BalaTalentExternalConnectorStatus {
  enabled: boolean;
  connectors: readonly ('jooble' | 'adzuna' | 'greenhouse' | 'lever' | 'ashby')[];
  activeConnectors?: readonly ('adzuna' | 'jooble')[];
  country?: string;
  reason: 'external_connectors_disabled_by_policy' | 'adzuna_live' | 'jooble_live' | 'external_live';
}

export interface BalaTalentExternalJobListing {
  id: string;
  source: 'adzuna' | 'jooble';
  title: string;
  organizationName: string;
  location: string;
  description: string;
  salaryLabel: string;
  jobTypeLabel: string;
  categoryLabel: string;
  redirectUrl: string;
  createdAt: string | null;
}

export interface BalaTalentJobPosting {
  id: string;
  slug: string;
  institutionId: string | null;
  title: string;
  organizationName: string;
  jobType: JobType;
  workMode: WorkMode;
  location: string;
  description: string;
  requiredSkills: string[];
  stipendOrSalaryLabel: string;
  applicationDeadline: string | null;
  sourceKind: 'internal';
  status: JobPostingStatus;
  adultOnly: true;
  applicationCount?: number;
  publishedAt: string | null;
  closedAt: string | null;
  createdByUserId: string;
  createdAt: string;
  updatedAt: string;
}

export interface BalaTalentJobApplication {
  id: string;
  postingId: string;
  userId: string;
  institutionId: string | null;
  ageBandSnapshot: 'adult_18_plus';
  coverNote: string;
  portfolioRef: string | null;
  status: JobApplicationStatus;
  reviewerNote: string;
  reviewedByUserId: string | null;
  reviewedAt: string | null;
  submittedAt: string;
  updatedAt: string;
}

export const listJobPostingsQuerySchema = z.object({
  jobType: z.enum(JOB_TYPES).optional(),
  workMode: z.enum(WORK_MODES).optional(),
  q: z.string().trim().max(120).optional(),
  location: z.string().trim().max(80).optional(),
  includeExternal: z.boolean().optional(),
}).strict();

export const createJobPostingSchema = z.object({
  slug: z.string().trim().regex(SLUG_RE, 'Slug must be 3-80 lowercase alphanumeric/hyphen characters.'),
  title: z.string().trim().min(3).max(160),
  organizationName: z.string().trim().min(2).max(160),
  jobType: z.enum(JOB_TYPES),
  workMode: z.enum(WORK_MODES),
  location: z.string().trim().max(160).default(''),
  description: z.string().trim().min(20).max(10000),
  requiredSkills: z.array(z.string().trim().min(1).max(60)).max(30).default([]),
  stipendOrSalaryLabel: z.string().trim().max(120).default(''),
  applicationDeadline: z.string().date().nullable().optional(),
}).strict();
export type CreateJobPostingInput = z.infer<typeof createJobPostingSchema>;

export const updateJobPostingSchema = z.object({
  title: z.string().trim().min(3).max(160).optional(),
  organizationName: z.string().trim().min(2).max(160).optional(),
  jobType: z.enum(JOB_TYPES).optional(),
  workMode: z.enum(WORK_MODES).optional(),
  location: z.string().trim().max(160).optional(),
  description: z.string().trim().min(20).max(10000).optional(),
  requiredSkills: z.array(z.string().trim().min(1).max(60)).max(30).optional(),
  stipendOrSalaryLabel: z.string().trim().max(120).optional(),
  applicationDeadline: z.string().date().nullable().optional(),
}).strict();
export type UpdateJobPostingInput = z.infer<typeof updateJobPostingSchema>;

export const transitionJobPostingStatusSchema = z.object({
  status: z.enum(JOB_POSTING_STATUSES),
}).strict();
export type TransitionJobPostingStatusInput = z.infer<typeof transitionJobPostingStatusSchema>;

export const submitJobApplicationSchema = z.object({
  coverNote: z.string().trim().max(3000).default(''),
  portfolioRef: z.string().trim().max(240).nullable().optional(),
}).strict();
export type SubmitJobApplicationInput = z.infer<typeof submitJobApplicationSchema>;

export const reviewJobApplicationSchema = z.object({
  status: z.enum(REVIEWABLE_JOB_APPLICATION_STATUSES),
  reviewerNote: z.string().trim().max(1000).default(''),
}).strict();
export type ReviewJobApplicationInput = z.infer<typeof reviewJobApplicationSchema>;

// ---------------------------------------------------------------------------
// Phase 016: CBT / MCQ Skill Assessment Bridge Foundation (ADR-002)
// ---------------------------------------------------------------------------

export const ASSESSMENT_BRIDGE_STATUSES = ['draft', 'published', 'archived'] as const;
export type AssessmentBridgeStatus = (typeof ASSESSMENT_BRIDGE_STATUSES)[number];

export const SKILL_VERIFICATION_STATUSES = ['verified', 'revoked'] as const;
export type SkillVerificationStatus = (typeof SKILL_VERIFICATION_STATUSES)[number];

export interface BalaTalentSkillAssessment {
  id: string;
  slug: string;
  institutionId: string | null;
  skillId: string;
  skillName?: string;
  skillSlug?: string;
  pathId: string | null;
  examCode: string;
  title: string;
  description: string;
  passingPercentage: number;
  status: AssessmentBridgeStatus;
  youthSafe: boolean;
  publishedAt: string | null;
  createdByUserId: string;
  createdAt: string;
  updatedAt: string;
}

export interface BalaTalentSkillVerification {
  id: string;
  userId: string;
  assessmentId: string;
  assessmentSlug?: string;
  assessmentTitle?: string;
  skillId: string;
  skillName?: string;
  institutionId: string | null;
  examCode: string;
  attemptId: string;
  scorePct: number;
  totalScore: number;
  maxScore: number;
  passingPercentageSnapshot: number;
  passed: boolean;
  status: SkillVerificationStatus;
  verifiedAt: string;
  revokedAt: string | null;
  revokedByUserId: string | null;
  revokeReason: string;
  createdAt: string;
  updatedAt: string;
}

const EXAM_CODE_RE = /^[A-Za-z0-9][A-Za-z0-9_-]{1,63}$/;

export const createSkillAssessmentSchema = z.object({
  slug: z.string().trim().regex(SLUG_RE, 'Slug must be 3-80 lowercase alphanumeric/hyphen characters.'),
  skillId: z.string().trim().min(1).max(80),
  pathId: z.string().trim().min(1).max(80).nullable().optional(),
  examCode: z.string().trim().regex(EXAM_CODE_RE, 'Exam code must be 2-64 alphanumeric, hyphen, or underscore characters.'),
  title: z.string().trim().min(3).max(160),
  description: z.string().trim().max(2000).default(''),
  passingPercentage: z.number().int().min(1).max(100).default(60),
  youthSafe: z.boolean().default(true),
}).strict();
export type CreateSkillAssessmentInput = z.infer<typeof createSkillAssessmentSchema>;

export const updateSkillAssessmentSchema = z.object({
  skillId: z.string().trim().min(1).max(80).optional(),
  pathId: z.string().trim().min(1).max(80).nullable().optional(),
  examCode: z.string().trim().regex(EXAM_CODE_RE, 'Exam code must be 2-64 alphanumeric, hyphen, or underscore characters.').optional(),
  title: z.string().trim().min(3).max(160).optional(),
  description: z.string().trim().max(2000).optional(),
  passingPercentage: z.number().int().min(1).max(100).optional(),
  youthSafe: z.boolean().optional(),
}).strict();
export type UpdateSkillAssessmentInput = z.infer<typeof updateSkillAssessmentSchema>;

export const transitionSkillAssessmentStatusSchema = z.object({
  status: z.enum(ASSESSMENT_BRIDGE_STATUSES),
}).strict();
export type TransitionSkillAssessmentStatusInput = z.infer<typeof transitionSkillAssessmentStatusSchema>;

// ---------------------------------------------------------------------------
// Phase 018: Verified Skill Portfolio & Public Credential Verification (ADR-002)
// ---------------------------------------------------------------------------

export const PORTFOLIO_PROJECT_STATUSES = ['active', 'archived'] as const;
export type PortfolioProjectStatus = (typeof PORTFOLIO_PROJECT_STATUSES)[number];

export const CREDENTIAL_TOKEN_STATUSES = ['active', 'revoked'] as const;
export type CredentialTokenStatus = (typeof CREDENTIAL_TOKEN_STATUSES)[number];

export interface BalaTalentPortfolioProject {
  id: string;
  userId: string;
  institutionId: string | null;
  slug: string;
  title: string;
  summary: string;
  techStack: string[];
  repoUrl: string | null;
  demoUrl: string | null;
  skillIds: string[];
  isFeatured: boolean;
  status: PortfolioProjectStatus;
  createdAt: string;
  updatedAt: string;
}

export interface BalaTalentCredentialToken {
  id: string;
  userId: string;
  institutionId: string | null;
  credentialCode: string;
  label: string;
  ageBandSnapshot: 'adult_18_plus';
  includeProjects: boolean;
  includeVerifications: boolean;
  status: CredentialTokenStatus;
  expiresAt: string | null;
  revokedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface PublicVerifiedSkillBadge {
  skillId: string;
  skillName: string;
  assessmentTitle: string;
  examCode: string;
  scorePct: number;
  verifiedAt: string;
}

export interface PublicPortfolioProjectCard {
  slug: string;
  title: string;
  summary: string;
  techStack: string[];
  repoUrl: string | null;
  demoUrl: string | null;
}

/**
 * Zero-PII public verification response (ADR-002).
 * Never includes email, phone, DOB, address, internal user_id, or private profile fields.
 */
export interface PublicCredentialVerificationPayload {
  credentialCode: string;
  label: string;
  verified: true;
  issuedAt: string;
  expiresAt: string | null;
  profile: {
    headline: string;
    bio: string;
  };
  verifiedSkills: PublicVerifiedSkillBadge[];
  featuredProjects: PublicPortfolioProjectCard[];
}

const safeHttpsUrlSchema = z
  .string()
  .trim()
  .max(500)
  .refine((value) => {
    try {
      const parsed = new URL(value);
      return parsed.protocol === 'https:' && !parsed.username && !parsed.password;
    } catch {
      return false;
    }
  }, 'Must be a valid https:// URL without embedded credentials.');

export const createPortfolioProjectSchema = z.object({
  slug: z.string().trim().regex(SLUG_RE, 'Slug must be 3-80 lowercase alphanumeric/hyphen characters.'),
  title: z.string().trim().min(3).max(160),
  summary: z.string().trim().max(2000).default(''),
  techStack: z.array(z.string().trim().min(1).max(60)).max(25).default([]),
  repoUrl: safeHttpsUrlSchema.nullable().optional(),
  demoUrl: safeHttpsUrlSchema.nullable().optional(),
  skillIds: z.array(z.string().trim().min(1).max(80)).max(30).default([]),
  isFeatured: z.boolean().default(false),
}).strict();
export type CreatePortfolioProjectInput = z.infer<typeof createPortfolioProjectSchema>;

export const updatePortfolioProjectSchema = z.object({
  title: z.string().trim().min(3).max(160).optional(),
  summary: z.string().trim().max(2000).optional(),
  techStack: z.array(z.string().trim().min(1).max(60)).max(25).optional(),
  repoUrl: safeHttpsUrlSchema.nullable().optional(),
  demoUrl: safeHttpsUrlSchema.nullable().optional(),
  skillIds: z.array(z.string().trim().min(1).max(80)).max(30).optional(),
  isFeatured: z.boolean().optional(),
}).strict();
export type UpdatePortfolioProjectInput = z.infer<typeof updatePortfolioProjectSchema>;

export const createCredentialTokenSchema = z.object({
  label: z.string().trim().min(2).max(120).default('Public Portfolio & Skills'),
  includeProjects: z.boolean().default(true),
  includeVerifications: z.boolean().default(true),
  expiresInDays: z.number().int().min(1).max(365).nullable().optional(),
}).strict();
export type CreateCredentialTokenInput = z.infer<typeof createCredentialTokenSchema>;

// ---------------------------------------------------------------------------
// Phase 020: Learner Progress & Institutional Readiness Analytics (Zero-PII)
// ---------------------------------------------------------------------------

export interface LearnerAnalyticsSummary {
  generatedAt: string;
  ageBand: AgeBand;
  learning: {
    totalEnrollments: number;
    activeEnrollments: number;
    completedEnrollments: number;
    averageProgressPct: number | null;
    completedModules: number;
    totalTimeSpentSeconds: number;
  };
  coding: {
    totalSubmissions: number;
    passedSubmissions: number;
    queuedSubmissions: number;
  };
  assessments: {
    verifiedSkillBadges: number;
    averageVerifiedScorePct: number | null;
  };
  mentor: {
    totalSessions: number;
    activeSessions: number;
    totalUserMessages: number;
  };
  portfolio: {
    activeProjects: number;
    featuredProjects: number;
    archivedProjects: number;
    activeCredentialTokens: number;
    revokedCredentialTokens: number;
  };
  jobApplications: {
    eligible: boolean;
    total: number;
    submitted: number;
    underReview: number;
    shortlisted: number;
    offered: number;
    rejected: number;
    withdrawn: number;
  };
}

export interface ReadinessAnalyticsOverview {
  scope: 'institution' | 'platform';
  generatedAt: string;
  learners: {
    total: number;
    adult18Plus: number;
    minorUnder18: number;
    unknownAgeBand: number;
    recruitmentOptedIn: number;
    publicProfiles: number;
  };
  learningPaths: {
    draft: number;
    published: number;
    archived: number;
    totalEnrollments: number;
    completedEnrollments: number;
  };
  coding: {
    publishedChallenges: number;
    totalSubmissions: number;
    passedSubmissions: number;
    queuedSubmissions: number;
  };
  assessments: {
    publishedAssessments: number;
    verifiedSkillBadges: number;
    averageVerifiedScorePct: number | null;
  };
  mentor: {
    totalSessions: number;
    totalMessages: number;
  };
  portfolio: {
    activeProjects: number;
    featuredProjects: number;
    activeCredentialTokens: number;
  };
  jobs: {
    draftPostings: number;
    publishedPostings: number;
    closedPostings: number;
    totalApplications: number;
    shortlistedApplications: number;
    offeredApplications: number;
  };
}
