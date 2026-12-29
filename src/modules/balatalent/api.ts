import { ApiError, apiRequest } from '../../api';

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

export interface BalaTalentProfileResponse {
  profile: BalaTalentProfile;
  capabilities: BalaTalentCapabilities;
}

export interface UpdateProfilePayload {
  ageBand?: AgeBand;
  dateOfBirth?: string | null;
  profileVisibility?: ProfileVisibility;
  recruitmentEnabled?: boolean;
  headline?: string;
  bio?: string;
}

export interface RecordConsentPayload {
  consentType: ConsentType;
  decision: ConsentDecision;
  guardianName?: string;
  guardianContact?: string;
  policyVersion?: string;
  evidenceJson?: Record<string, unknown>;
}

export function fetchBalaTalentProfile(): Promise<BalaTalentProfileResponse> {
  return apiRequest<BalaTalentProfileResponse>('/api/balatalent/me/profile');
}

export function updateBalaTalentProfile(payload: UpdateProfilePayload): Promise<BalaTalentProfileResponse> {
  return apiRequest<BalaTalentProfileResponse>('/api/balatalent/me/profile', {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}

export function fetchBalaTalentCapabilities(): Promise<{ capabilities: BalaTalentCapabilities }> {
  return apiRequest<{ capabilities: BalaTalentCapabilities }>('/api/balatalent/me/capabilities');
}

export function fetchBalaTalentConsents(): Promise<{ consents: BalaTalentConsentRecord[] }> {
  return apiRequest<{ consents: BalaTalentConsentRecord[] }>('/api/balatalent/me/consents');
}

export function recordBalaTalentConsent(
  payload: RecordConsentPayload,
): Promise<{ consent: BalaTalentConsentRecord }> {
  return apiRequest<{ consent: BalaTalentConsentRecord }>('/api/balatalent/me/consents', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function formatBalaTalentError(error: unknown): string {
  if (error instanceof ApiError) {
    switch (error.code) {
      case 'MINOR_PROFILE_MUST_BE_PRIVATE':
        return 'Youth-safety policy: profiles for learners under 18 (or with unverified age) must remain Private.';
      case 'MINOR_RECRUITMENT_FORBIDDEN':
        return 'Youth-safety policy: recruitment and employer discovery are locked for learners under 18 or with unverified age.';
      case 'DOB_AGE_BAND_MISMATCH':
        return 'The selected Age Band does not match the Date of Birth provided. Please check both fields.';
      case 'INVALID_DATE_OF_BIRTH':
        return 'Please enter a valid Date of Birth in YYYY-MM-DD format.';
      case 'LEARNING_PATH_NOT_FOUND':
        return 'This learning path is no longer published or accessible for your account.';
      case 'LEARNING_MODULE_NOT_FOUND':
        return 'The requested module could not be found in this learning path.';
      case 'ENROLLMENT_REQUIRED':
        return 'Please enroll in this learning path before recording module progress.';
      case 'challenge_not_found':
        return 'This coding challenge is no longer published or accessible for your account.';
      case 'language_not_allowed':
        return 'The selected programming language is not enabled for this coding challenge.';
      case 'AI_UNAVAILABLE':
        return 'The live AI Career Mentor service is currently unavailable (AI provider credentials not configured or upstream unreachable). No synthetic response was generated.';
      case 'mentor_daily_limit_reached':
        return 'You have reached the 24-hour AI Mentor turn limit (30 turns). Please continue after your window resets.';
      case 'mentor_session_not_found':
        return 'This AI Mentor session could not be found for your account.';
      case 'mentor_session_archived':
        return 'This AI Mentor session is archived. Start a new session to continue asking questions.';
      case 'RECRUITMENT_AGE_GATE_BLOCKED':
        return 'Adult-only (18+) policy: verify your 18+ age band and enable recruitment opt-in in your Profile tab before browsing or applying to jobs.';
      case 'job_posting_not_found':
        return 'This job posting is no longer published or accessible in your scope.';
      case 'job_already_applied':
        return 'You have already submitted an application for this posting.';
      case 'job_application_not_found':
        return 'This job application could not be found for your account.';
      case 'invalid_application_status_transition':
        return 'This application can no longer be updated in its current status.';
      case 'skill_assessment_not_found':
        return 'This skill assessment is not published or accessible in your scope.';
      case 'attempt_not_found':
        return 'No CBT attempt was found for this exam code. Complete and submit the exam first.';
      case 'attempt_not_finalized':
        return 'Your CBT attempt is still in progress. Submit and finalize the exam before claiming verification.';
      case 'attempt_score_invalid':
        return 'Your submitted CBT attempt does not have a valid finalized score yet.';
      case 'assessment_score_below_passing':
        return error.message || 'Your CBT score is below the required passing threshold for this skill assessment.';
      case 'PUBLIC_PORTFOLIO_NOT_ALLOWED':
        return 'Youth-safety policy: public credential links require a verified 18+ Adult Learner profile with Public Portfolio visibility enabled.';
      case 'invalid_portfolio_url':
        return 'Please enter a valid HTTPS link without embedded credentials.';
      case 'portfolio_project_slug_conflict':
        return 'You already have a portfolio project with this slug. Please choose a different slug.';
      case 'portfolio_project_limit_reached':
        return 'You have reached the active portfolio project limit (25 projects). Archive an older project to add a new one.';
      case 'portfolio_project_not_found':
        return 'This portfolio project could not be found for your account.';
      case 'portfolio_project_archived':
        return 'Archived portfolio projects cannot be edited.';
      case 'credential_token_limit_reached':
        return 'You have reached the active public credential link limit (10 active tokens). Revoke an existing link to create a new one.';
      case 'credential_token_not_found':
        return 'This credential verification link could not be found for your account.';
      case 'credential_not_found':
        return 'No active public credential matches this verification code. The link may be invalid, expired, revoked, or currently set to private.';
      case 'notification_not_found':
        return 'This notification could not be found for your account.';
      case 'safety_notifications_required':
        return 'Youth-safety policy (ADR-002): safety notifications cannot be disabled.';
      case 'invalid_notification_preferences':
        return 'Please choose at least one valid notification category preference.';
      case 'invalid_resume_url':
        return 'Please enter a valid https:// URL without embedded credentials for resume links.';
      case 'interview_session_not_found':
        return 'This mock interview session could not be found for your account.';
      case 'interview_session_archived':
        return 'Archived mock interview sessions cannot be completed. Start a new session to practice again.';
      case 'invalid_meeting_url':
        return 'Please enter a valid https:// meeting URL without embedded credentials.';
      case 'invalid_time_window':
        return 'End time must be strictly after start time.';
      case 'invalid_drive_status_transition':
        return 'This placement drive status transition is not allowed.';
      case 'drive_not_open':
        return 'This placement drive is not currently accepting bookings or new slots.';
      case 'slot_already_booked':
        return 'This interview slot has already been booked by another learner.';
      case 'slot_cancelled':
        return 'Cancelled interview slots cannot be booked.';
      case 'placement_drive_not_found':
        return 'This placement drive could not be found in your scope.';
      case 'interview_slot_not_found':
        return 'This interview slot could not be found.';
      case 'learner_task_not_found':
        return 'This task could not be found for your account.';
      case 'learner_task_limit_reached':
        return error.message || 'You have reached the active task limit (50). Archive completed tasks to add more.';
      case 'invalid_salary_range':
        return 'Minimum expected salary cannot exceed maximum expected salary.';
      case 'invalid_stipend_range':
        return 'Minimum expected stipend cannot exceed maximum expected stipend.';
      case 'candidate_skill_not_found':
        return 'This skill entry could not be found for your account.';
      case 'insufficient_profile_data':
        return 'Add at least one skill or preferred career domain before generating AI career role recommendations.';
      case 'career_role_not_found':
        return 'This career role recommendation could not be found for your account.';
      case 'invalid_content_type':
        return 'Resume uploads must be sent as a binary file stream (application/octet-stream).';
      case 'resume_too_large':
        return 'Resume exceeds the 5 MB file size limit. Please compress or upload a smaller PDF/DOCX file.';
      case 'empty_resume_file':
        return 'Please select a non-empty PDF or DOCX resume file.';
      case 'unsupported_resume_format':
        return 'Only valid PDF (.pdf) and Word (.docx) resumes are supported.';
      case 'resume_version_limit':
        return 'You have reached the 20-version resume vault limit. Archive an older version to upload a new resume.';
      case 'resume_file_not_found':
      case 'resume_file_missing':
        return 'This resume file is no longer available in your private vault.';
      case 'resume_storage_unconfigured':
      case 'resume_storage_invalid':
        return 'Private resume storage is not configured on this server yet. Contact support or use the Resume Builder.';
      case 'ai_processing_consent_required':
        return 'Please grant explicit AI Processing Consent before analyzing your resume with AI.';
      case 'unreadable_resume_text':
        return 'No selectable text could be extracted from this file (it may be an image-only scan). Upload a text-based PDF/DOCX or add skills manually.';
      case 'linkedin_import_unconfigured':
        return 'LinkedIn Profile Import is not configured on this server yet. You can fill your profile manually or upload a resume.';
      case 'invalid_linkedin_identifier':
      case 'invalid_linkedin_url':
      case 'invalid_linkedin_username':
        return 'Enter a valid LinkedIn username (e.g. adamselipsky) or profile URL (https://www.linkedin.com/in/username).';
      case 'linkedin_profile_not_found':
      case 'linkedin_profile_empty':
        return 'No public LinkedIn profile matched that username or URL.';
      case 'linkedin_upstream_timeout':
      case 'linkedin_upstream_unreachable':
      case 'linkedin_upstream_error':
      case 'linkedin_malformed_response':
        return 'Unable to reach the LinkedIn import service right now. Please try again shortly or continue manually.';
      case 'opportunity_not_found':
        return 'This opportunity is no longer active or accessible in your scope.';
      case 'bookmark_not_found':
        return 'This saved opportunity entry could not be found for your account.';
      default:
        if (error.status === 401) {
          return 'Your Student session has expired. Please sign in again to continue.';
        }
        if (error.status === 403) {
          return error.message || 'This action is restricted by BalaTalent access or youth-safety policy.';
        }
        return error.message;
    }
  }
  if (error instanceof Error && error.message) return error.message;
  return 'An unexpected error occurred while communicating with the BalaTalent service.';
}

// ---------------------------------------------------------------------------
// Phase 007: Learning Paths & Skill Graph Client (backed by Phase 006 API)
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

export type BalaTalentLearningPathWithEnrollment = BalaTalentLearningPath & {
  enrollment: BalaTalentEnrollment | null;
};

export type BalaTalentEnrollmentWithPath = BalaTalentEnrollment & {
  path: BalaTalentLearningPath;
};

export interface BalaTalentLearningPathDetail {
  path: BalaTalentLearningPath;
  modules: BalaTalentPathModule[];
  enrollment: BalaTalentEnrollment | null;
  moduleProgress: BalaTalentModuleProgress[];
}

export interface UpdateModuleProgressPayload {
  status: ModuleProgressStatus;
  scorePct?: number | null;
  timeSpentSecondsDelta?: number;
}

export function fetchLearningPaths(
  filters: { track?: LearningTrack; difficulty?: SkillLevel } = {},
): Promise<{ paths: BalaTalentLearningPathWithEnrollment[] }> {
  const params = new URLSearchParams();
  if (filters.track) params.set('track', filters.track);
  if (filters.difficulty) params.set('difficulty', filters.difficulty);
  const query = params.toString();
  return apiRequest<{ paths: BalaTalentLearningPathWithEnrollment[] }>(
    query ? `/api/balatalent/learning/paths?${query}` : '/api/balatalent/learning/paths',
  );
}

export function fetchLearningPathDetail(pathId: string): Promise<BalaTalentLearningPathDetail> {
  return apiRequest<BalaTalentLearningPathDetail>(
    `/api/balatalent/learning/paths/${encodeURIComponent(pathId)}`,
  );
}

export function fetchLearnerEnrollments(): Promise<{ enrollments: BalaTalentEnrollmentWithPath[] }> {
  return apiRequest<{ enrollments: BalaTalentEnrollmentWithPath[] }>('/api/balatalent/me/enrollments');
}

export function enrollInLearningPath(
  pathId: string,
): Promise<{ enrollment: BalaTalentEnrollment; alreadyEnrolled: boolean }> {
  return apiRequest<{ enrollment: BalaTalentEnrollment; alreadyEnrolled: boolean }>(
    `/api/balatalent/learning/paths/${encodeURIComponent(pathId)}/enroll`,
    { method: 'POST' },
  );
}

export function updateModuleProgress(
  pathId: string,
  moduleId: string,
  payload: UpdateModuleProgressPayload,
): Promise<{ progress: BalaTalentModuleProgress; enrollment: BalaTalentEnrollment }> {
  return apiRequest<{ progress: BalaTalentModuleProgress; enrollment: BalaTalentEnrollment }>(
    `/api/balatalent/learning/paths/${encodeURIComponent(pathId)}/modules/${encodeURIComponent(moduleId)}/progress`,
    {
      method: 'PUT',
      body: JSON.stringify(payload),
    },
  );
}

// ---------------------------------------------------------------------------
// Phase 010: Coding Challenge Bank & Practice Submissions Client (Phase 009 API)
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

export interface BalaTalentCodingChallengeDetail {
  challenge: BalaTalentCodingChallenge;
  sampleTestCases: BalaTalentChallengeTestCase[];
  recentSubmissions: BalaTalentCodeSubmission[];
}

export interface SubmitPracticeCodePayload {
  language: CodingLanguage;
  sourceCode: string;
}

export function fetchCodingChallenges(
  filters: { difficulty?: SkillLevel; language?: CodingLanguage } = {},
): Promise<{ challenges: BalaTalentCodingChallenge[] }> {
  const params = new URLSearchParams();
  if (filters.difficulty) params.set('difficulty', filters.difficulty);
  if (filters.language) params.set('language', filters.language);
  const query = params.toString();
  return apiRequest<{ challenges: BalaTalentCodingChallenge[] }>(
    query ? `/api/balatalent/coding/challenges?${query}` : '/api/balatalent/coding/challenges',
  );
}

export function fetchCodingChallengeDetail(challengeId: string): Promise<BalaTalentCodingChallengeDetail> {
  return apiRequest<BalaTalentCodingChallengeDetail>(
    `/api/balatalent/coding/challenges/${encodeURIComponent(challengeId)}`,
  );
}

export function submitPracticeCode(
  challengeId: string,
  payload: SubmitPracticeCodePayload,
): Promise<{ submission: BalaTalentCodeSubmission }> {
  return apiRequest<{ submission: BalaTalentCodeSubmission }>(
    `/api/balatalent/coding/challenges/${encodeURIComponent(challengeId)}/submissions`,
    {
      method: 'POST',
      body: JSON.stringify(payload),
    },
  );
}

export function fetchLearnerCodeSubmissions(
  challengeId?: string,
): Promise<{ submissions: BalaTalentCodeSubmission[] }> {
  const query = challengeId ? `?challengeId=${encodeURIComponent(challengeId)}` : '';
  return apiRequest<{ submissions: BalaTalentCodeSubmission[] }>(
    `/api/balatalent/me/code-submissions${query}`,
  );
}

// ---------------------------------------------------------------------------
// Phase 013: AI Career Mentor & Study Coach Client (backed by Phase 012 API)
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

export interface BalaTalentMentorSessionDetail {
  session: BalaTalentMentorSession;
  messages: BalaTalentMentorMessage[];
  providerStatus: BalaTalentMentorProviderStatus;
}

export interface CreateMentorSessionPayload {
  mode: MentorMode;
  title: string;
}

export interface SendMentorMessagePayload {
  content: string;
}

export interface SendMentorMessageResponse {
  session: BalaTalentMentorSession;
  userMessage: BalaTalentMentorMessage;
  assistantMessage: BalaTalentMentorMessage;
}

export function fetchMentorStatus(): Promise<{ providerStatus: BalaTalentMentorProviderStatus }> {
  return apiRequest<{ providerStatus: BalaTalentMentorProviderStatus }>('/api/balatalent/mentor/status');
}

export function fetchMentorSessions(): Promise<{
  sessions: BalaTalentMentorSession[];
  providerStatus: BalaTalentMentorProviderStatus;
}> {
  return apiRequest<{
    sessions: BalaTalentMentorSession[];
    providerStatus: BalaTalentMentorProviderStatus;
  }>('/api/balatalent/mentor/sessions');
}

export function createMentorSession(
  payload: CreateMentorSessionPayload,
): Promise<{ session: BalaTalentMentorSession }> {
  return apiRequest<{ session: BalaTalentMentorSession }>('/api/balatalent/mentor/sessions', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function fetchMentorSessionDetail(sessionId: string): Promise<BalaTalentMentorSessionDetail> {
  return apiRequest<BalaTalentMentorSessionDetail>(
    `/api/balatalent/mentor/sessions/${encodeURIComponent(sessionId)}`,
  );
}

export function sendMentorMessage(
  sessionId: string,
  payload: SendMentorMessagePayload,
): Promise<SendMentorMessageResponse> {
  return apiRequest<SendMentorMessageResponse>(
    `/api/balatalent/mentor/sessions/${encodeURIComponent(sessionId)}/messages`,
    {
      method: 'POST',
      body: JSON.stringify(payload),
    },
  );
}

export function archiveMentorSession(
  sessionId: string,
): Promise<{ session: BalaTalentMentorSession }> {
  return apiRequest<{ session: BalaTalentMentorSession }>(
    `/api/balatalent/mentor/sessions/${encodeURIComponent(sessionId)}/archive`,
    { method: 'POST' },
  );
}

// ---------------------------------------------------------------------------
// Phase 015: Adult-Only (18+) Job & Placement Board Client (Phase 014 API)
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

export type BalaTalentJobPostingWithMyApplication = BalaTalentJobPosting & {
  myApplicationStatus: JobApplicationStatus | null;
};

export type BalaTalentLearnerJobApplication = BalaTalentJobApplication & {
  postingTitle: string;
  organizationName: string;
  postingStatus: JobPostingStatus;
};

export interface SubmitJobApplicationPayload {
  coverNote?: string;
  portfolioRef?: string | null;
}

export function fetchJobPostings(
  filters: {
    jobType?: JobType;
    workMode?: WorkMode;
    q?: string;
    location?: string;
    includeExternal?: boolean;
  } = {},
): Promise<{
  postings: BalaTalentJobPostingWithMyApplication[];
  externalJobs?: BalaTalentExternalJobListing[];
  externalCached?: boolean;
  externalError?: string | null;
  externalConnectors: BalaTalentExternalConnectorStatus;
}> {
  const params = new URLSearchParams();
  if (filters.jobType) params.set('jobType', filters.jobType);
  if (filters.workMode) params.set('workMode', filters.workMode);
  if (filters.q) params.set('q', filters.q);
  if (filters.location) params.set('location', filters.location);
  if (filters.includeExternal === false) params.set('includeExternal', '0');
  const query = params.toString();
  return apiRequest<{
    postings: BalaTalentJobPostingWithMyApplication[];
    externalJobs?: BalaTalentExternalJobListing[];
    externalCached?: boolean;
    externalError?: string | null;
    externalConnectors: BalaTalentExternalConnectorStatus;
  }>(query ? `/api/balatalent/jobs?${query}` : '/api/balatalent/jobs');
}

export function fetchJobPostingDetail(postingId: string): Promise<{
  posting: BalaTalentJobPosting;
  myApplication: BalaTalentJobApplication | null;
  externalConnectors: BalaTalentExternalConnectorStatus;
}> {
  return apiRequest<{
    posting: BalaTalentJobPosting;
    myApplication: BalaTalentJobApplication | null;
    externalConnectors: BalaTalentExternalConnectorStatus;
  }>(`/api/balatalent/jobs/${encodeURIComponent(postingId)}`);
}

export function submitJobApplication(
  postingId: string,
  payload: SubmitJobApplicationPayload,
): Promise<{ application: BalaTalentJobApplication }> {
  return apiRequest<{ application: BalaTalentJobApplication }>(
    `/api/balatalent/jobs/${encodeURIComponent(postingId)}/apply`,
    {
      method: 'POST',
      body: JSON.stringify(payload),
    },
  );
}

export function fetchLearnerJobApplications(): Promise<{
  applications: BalaTalentLearnerJobApplication[];
}> {
  return apiRequest<{
    applications: BalaTalentLearnerJobApplication[];
  }>('/api/balatalent/me/job-applications');
}

export function withdrawJobApplication(
  applicationId: string,
): Promise<{ application: BalaTalentJobApplication }> {
  return apiRequest<{ application: BalaTalentJobApplication }>(
    `/api/balatalent/me/job-applications/${encodeURIComponent(applicationId)}/withdraw`,
    { method: 'POST' },
  );
}

// ---------------------------------------------------------------------------
// Phase 017: CBT / MCQ Skill Assessment Bridge Client (backed by Phase 016 API)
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

export interface LearnerSkillAssessmentItem extends BalaTalentSkillAssessment {
  attemptStatus: 'not_started' | 'in_progress' | 'submitted';
  attemptScorePct: number | null;
  verificationStatus: SkillVerificationStatus | null;
  verifiedAt: string | null;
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

export function fetchSkillAssessments(): Promise<{ assessments: LearnerSkillAssessmentItem[] }> {
  return apiRequest<{ assessments: LearnerSkillAssessmentItem[] }>('/api/balatalent/assessments');
}

export function claimSkillVerification(
  assessmentId: string,
): Promise<{ verification: BalaTalentSkillVerification; alreadyVerified: boolean }> {
  return apiRequest<{ verification: BalaTalentSkillVerification; alreadyVerified: boolean }>(
    `/api/balatalent/assessments/${encodeURIComponent(assessmentId)}/claim-verification`,
    { method: 'POST' },
  );
}

export function fetchLearnerSkillVerifications(): Promise<{
  verifications: BalaTalentSkillVerification[];
}> {
  return apiRequest<{ verifications: BalaTalentSkillVerification[] }>(
    '/api/balatalent/me/skill-verifications',
  );
}

// ---------------------------------------------------------------------------
// Phase 019: Verified Skill Portfolio & Public Credential Verification Client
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

export interface CreatePortfolioProjectPayload {
  slug: string;
  title: string;
  summary?: string;
  techStack?: string[];
  repoUrl?: string | null;
  demoUrl?: string | null;
  skillIds?: string[];
  isFeatured?: boolean;
}

export interface UpdatePortfolioProjectPayload {
  title?: string;
  summary?: string;
  techStack?: string[];
  repoUrl?: string | null;
  demoUrl?: string | null;
  skillIds?: string[];
  isFeatured?: boolean;
}

export interface CreateCredentialTokenPayload {
  label?: string;
  includeProjects?: boolean;
  includeVerifications?: boolean;
  expiresInDays?: number | null;
}

export function fetchPortfolioProjects(): Promise<{ projects: BalaTalentPortfolioProject[] }> {
  return apiRequest<{ projects: BalaTalentPortfolioProject[] }>('/api/balatalent/me/portfolio/projects');
}

export function createPortfolioProject(
  payload: CreatePortfolioProjectPayload,
): Promise<{ project: BalaTalentPortfolioProject }> {
  return apiRequest<{ project: BalaTalentPortfolioProject }>('/api/balatalent/me/portfolio/projects', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function updatePortfolioProject(
  projectId: string,
  payload: UpdatePortfolioProjectPayload,
): Promise<{ project: BalaTalentPortfolioProject }> {
  return apiRequest<{ project: BalaTalentPortfolioProject }>(
    `/api/balatalent/me/portfolio/projects/${encodeURIComponent(projectId)}`,
    {
      method: 'PATCH',
      body: JSON.stringify(payload),
    },
  );
}

export function archivePortfolioProject(
  projectId: string,
): Promise<{ project: BalaTalentPortfolioProject }> {
  return apiRequest<{ project: BalaTalentPortfolioProject }>(
    `/api/balatalent/me/portfolio/projects/${encodeURIComponent(projectId)}/archive`,
    { method: 'POST' },
  );
}

export function fetchCredentialTokens(): Promise<{ tokens: BalaTalentCredentialToken[] }> {
  return apiRequest<{ tokens: BalaTalentCredentialToken[] }>('/api/balatalent/me/credential-tokens');
}

export function createCredentialToken(
  payload: CreateCredentialTokenPayload,
): Promise<{ token: BalaTalentCredentialToken }> {
  return apiRequest<{ token: BalaTalentCredentialToken }>('/api/balatalent/me/credential-tokens', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function revokeCredentialToken(
  tokenId: string,
): Promise<{ token: BalaTalentCredentialToken }> {
  return apiRequest<{ token: BalaTalentCredentialToken }>(
    `/api/balatalent/me/credential-tokens/${encodeURIComponent(tokenId)}/revoke`,
    { method: 'POST' },
  );
}

export function verifyPublicCredential(
  credentialCode: string,
): Promise<{ credential: PublicCredentialVerificationPayload }> {
  return apiRequest<{ credential: PublicCredentialVerificationPayload }>(
    `/api/balatalent/public/credentials/${encodeURIComponent(credentialCode.trim())}`,
  );
}

// ---------------------------------------------------------------------------
// Phase 021: Learner Progress & Readiness Analytics Client (Phase 020 API)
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

export function fetchLearnerAnalyticsSummary(): Promise<{ summary: LearnerAnalyticsSummary }> {
  return apiRequest<{ summary: LearnerAnalyticsSummary }>('/api/balatalent/me/analytics/summary');
}

export async function exportLearnerAnalyticsJson(): Promise<{ blob: Blob; filename: string }> {
  const response = await fetch('/api/balatalent/me/analytics/summary/export', {
    method: 'GET',
    credentials: 'same-origin',
    headers: {
      Accept: 'application/json',
    },
  });
  if (!response.ok) {
    let message = `Export failed (${response.status}).`;
    try {
      const data = (await response.json()) as { error?: string };
      if (data?.error) message = data.error;
    } catch {
      // Ignore JSON parse errors on non-JSON failure responses.
    }
    throw new Error(message);
  }
  const disposition = response.headers.get('Content-Disposition') ?? '';
  const match = disposition.match(/filename="([^"]+)"/i);
  const filename = match?.[1] || 'balatalent-readiness-summary.json';
  const blob = await response.blob();
  return { blob, filename };
}

// ---------------------------------------------------------------------------
// Phase 029: Notifications Client (backed by Phase 028 API)
// ---------------------------------------------------------------------------

export const NOTIFICATION_CATEGORIES = [
  'learning',
  'coding',
  'assessment',
  'portfolio',
  'mentor',
  'jobs',
  'safety',
  'system',
] as const;
export type NotificationCategory = (typeof NOTIFICATION_CATEGORIES)[number];

export interface BalaTalentNotification {
  id: string;
  category: NotificationCategory;
  title: string;
  body: string;
  targetTab: string | null;
  readAt: string | null;
  createdAt: string;
}

export interface NotificationsResponse {
  notifications: BalaTalentNotification[];
  unreadCount: number;
}

export function fetchLearnerNotifications(limit?: number): Promise<NotificationsResponse> {
  const query = typeof limit === 'number' && Number.isFinite(limit) ? `?limit=${encodeURIComponent(String(Math.floor(limit)))}` : '';
  return apiRequest<NotificationsResponse>(`/api/balatalent/me/notifications${query}`);
}

export function markLearnerNotificationRead(
  notificationId: string,
): Promise<{ notification: BalaTalentNotification; alreadyRead: boolean }> {
  return apiRequest<{ notification: BalaTalentNotification; alreadyRead: boolean }>(
    `/api/balatalent/me/notifications/${encodeURIComponent(notificationId)}/read`,
    { method: 'POST' },
  );
}

export function markAllLearnerNotificationsRead(): Promise<{ updatedCount: number }> {
  return apiRequest<{ updatedCount: number }>('/api/balatalent/me/notifications/read-all', {
    method: 'POST',
  });
}

// ---------------------------------------------------------------------------
// Phase 031: Notification Preferences & Unread Summary Count Client
// ---------------------------------------------------------------------------

export type NotificationPreferences = Record<NotificationCategory, boolean>;

export interface UnreadNotificationSummary {
  totalUnread: number;
  byCategory: Record<NotificationCategory, number>;
}

export function fetchLearnerUnreadNotificationSummary(): Promise<{
  summary: UnreadNotificationSummary;
}> {
  return apiRequest<{ summary: UnreadNotificationSummary }>(
    '/api/balatalent/me/notifications/unread-summary',
  );
}

export function fetchLearnerNotificationPreferences(): Promise<{
  preferences: NotificationPreferences;
}> {
  return apiRequest<{ preferences: NotificationPreferences }>(
    '/api/balatalent/me/notifications/preferences',
  );
}

export function updateLearnerNotificationPreferences(
  preferences: Partial<NotificationPreferences>,
): Promise<{ preferences: NotificationPreferences }> {
  return apiRequest<{ preferences: NotificationPreferences }>(
    '/api/balatalent/me/notifications/preferences',
    {
      method: 'PUT',
      body: JSON.stringify({ preferences }),
    },
  );
}

// ---------------------------------------------------------------------------
// Phase 052: Resume Builder & Mock Interview Prep Client (Phase 051 API)
// ---------------------------------------------------------------------------

export const INTERVIEW_TRACKS = ['frontend', 'backend', 'fullstack', 'data_ai', 'general_cs'] as const;
export type InterviewTrack = (typeof INTERVIEW_TRACKS)[number];

export const INTERVIEW_DIFFICULTIES = ['beginner', 'intermediate', 'advanced'] as const;
export type InterviewDifficulty = (typeof INTERVIEW_DIFFICULTIES)[number];

export const INTERVIEW_STATUSES = ['active', 'completed', 'archived'] as const;
export type InterviewStatus = (typeof INTERVIEW_STATUSES)[number];

export interface ResumeEducationEntry {
  institution: string;
  degree: string;
  field: string;
  startYear: number | null;
  endYear: number | null;
  scoreLabel: string;
}

export interface ResumeExperienceEntry {
  organization: string;
  role: string;
  period: string;
  highlights: string[];
}

export interface ResumeLinkEntry {
  label: string;
  url: string;
}

export interface UpsertResumePayload {
  fullNameDisplay?: string;
  targetRole?: string;
  locationLabel?: string;
  summary?: string;
  education?: ResumeEducationEntry[];
  experience?: ResumeExperienceEntry[];
  links?: ResumeLinkEntry[];
}

export interface InterviewQuestionPrompt {
  id: string;
  category: 'fundamentals' | 'problem_solving' | 'architecture' | 'communication';
  prompt: string;
  focusArea: string;
}

export interface InterviewRubricScore {
  questionId: string;
  score: number;
  note: string;
}

export interface BalaTalentResume {
  id: string;
  userId: string;
  institutionId: string | null;
  fullNameDisplay: string;
  targetRole: string;
  locationLabel: string;
  summary: string;
  education: ResumeEducationEntry[];
  experience: ResumeExperienceEntry[];
  links: ResumeLinkEntry[];
  createdAt: string;
  updatedAt: string;
}

export interface BalaTalentInterviewSession {
  id: string;
  userId: string;
  institutionId: string | null;
  targetRole: string;
  track: InterviewTrack;
  difficulty: InterviewDifficulty;
  status: InterviewStatus;
  questions: InterviewQuestionPrompt[];
  rubricScores: InterviewRubricScore[];
  overallScorePct: number | null;
  selfReflection: string;
  completedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface CreateInterviewSessionPayload {
  targetRole: string;
  track: InterviewTrack;
  difficulty: InterviewDifficulty;
}

export interface CompleteInterviewSessionPayload {
  rubricScores: InterviewRubricScore[];
  selfReflection: string;
}

export function fetchLearnerResume(): Promise<{ resume: BalaTalentResume }> {
  return apiRequest<{ resume: BalaTalentResume }>('/api/balatalent/me/resume');
}

export function saveLearnerResume(
  payload: UpsertResumePayload,
): Promise<{ resume: BalaTalentResume }> {
  return apiRequest<{ resume: BalaTalentResume }>('/api/balatalent/me/resume', {
    method: 'PUT',
    body: JSON.stringify(payload),
  });
}

export async function exportLearnerResumeJson(): Promise<{ blob: Blob; filename: string }> {
  const response = await fetch('/api/balatalent/me/resume/export', {
    method: 'GET',
    credentials: 'same-origin',
    headers: {
      Accept: 'application/json',
    },
  });
  if (!response.ok) {
    let message = `Export failed (${response.status}).`;
    try {
      const data = (await response.json()) as { error?: string };
      if (data?.error) message = data.error;
    } catch {
      // Ignore JSON parse errors on non-JSON failure responses.
    }
    throw new Error(message);
  }
  const disposition = response.headers.get('Content-Disposition') ?? '';
  const match = disposition.match(/filename="([^"]+)"/i);
  const filename = match?.[1] || 'balatalent-resume.json';
  const blob = await response.blob();
  return { blob, filename };
}

export function fetchInterviewSessions(): Promise<{ sessions: BalaTalentInterviewSession[] }> {
  return apiRequest<{ sessions: BalaTalentInterviewSession[] }>('/api/balatalent/me/interviews');
}

export function createInterviewSession(
  payload: CreateInterviewSessionPayload,
): Promise<{ session: BalaTalentInterviewSession }> {
  return apiRequest<{ session: BalaTalentInterviewSession }>('/api/balatalent/me/interviews', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function completeInterviewSession(
  sessionId: string,
  payload: CompleteInterviewSessionPayload,
): Promise<{ session: BalaTalentInterviewSession }> {
  return apiRequest<{ session: BalaTalentInterviewSession }>(
    `/api/balatalent/me/interviews/${encodeURIComponent(sessionId)}/complete`,
    {
      method: 'POST',
      body: JSON.stringify(payload),
    },
  );
}

export function archiveInterviewSession(
  sessionId: string,
): Promise<{ session: BalaTalentInterviewSession }> {
  return apiRequest<{ session: BalaTalentInterviewSession }>(
    `/api/balatalent/me/interviews/${encodeURIComponent(sessionId)}/archive`,
    { method: 'POST' },
  );
}

// ---------------------------------------------------------------------------
// Phase 055: Placement-Cell Drives & Interview Slot Scheduling Client
// ---------------------------------------------------------------------------

export const DRIVE_MODES = ['online', 'onsite', 'hybrid'] as const;
export type DriveMode = (typeof DRIVE_MODES)[number];

export const DRIVE_STATUSES = ['draft', 'published', 'closed', 'archived'] as const;
export type DriveStatus = (typeof DRIVE_STATUSES)[number];

export const SLOT_STATUSES = ['open', 'booked', 'cancelled'] as const;
export type SlotStatus = (typeof SLOT_STATUSES)[number];

export interface BalaTalentPlacementDrive {
  id: string;
  institutionId: string | null;
  postingId: string | null;
  title: string;
  organizationName: string;
  description: string;
  mode: DriveMode;
  venueOrLinkLabel: string;
  meetingUrl: string | null;
  status: DriveStatus;
  adultOnly: true;
  startsAt: string;
  endsAt: string;
  createdByUserId: string;
  publishedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface BalaTalentInterviewSlot {
  id: string;
  driveId: string;
  institutionId: string | null;
  startsAt: string;
  endsAt: string;
  status: SlotStatus;
  bookedByUserId: string | null;
  bookedAgeBandSnapshot: 'adult_18_plus' | null;
  bookedAt: string | null;
  cancelledAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export function fetchPublishedPlacementDrives(): Promise<{ drives: BalaTalentPlacementDrive[] }> {
  return apiRequest<{ drives: BalaTalentPlacementDrive[] }>('/api/balatalent/drives');
}

export function fetchPlacementDriveSlots(
  driveId: string,
): Promise<{ slots: BalaTalentInterviewSlot[] }> {
  return apiRequest<{ slots: BalaTalentInterviewSlot[] }>(
    `/api/balatalent/drives/${encodeURIComponent(driveId)}/slots`,
  );
}

export function bookPlacementInterviewSlot(
  driveId: string,
  slotId: string,
): Promise<{ slot: BalaTalentInterviewSlot }> {
  return apiRequest<{ slot: BalaTalentInterviewSlot }>(
    `/api/balatalent/drives/${encodeURIComponent(driveId)}/slots/${encodeURIComponent(slotId)}/book`,
    { method: 'POST' },
  );
}

export function cancelBookedInterviewSlot(
  slotId: string,
): Promise<{ slot: BalaTalentInterviewSlot }> {
  return apiRequest<{ slot: BalaTalentInterviewSlot }>(
    `/api/balatalent/me/interview-slots/${encodeURIComponent(slotId)}/cancel`,
    { method: 'POST' },
  );
}

// ---------------------------------------------------------------------------
// Phase 5: DB-Backed Learner Tasks Checklist Client
// ---------------------------------------------------------------------------

export const TASK_TARGET_TABS = [
  'learning',
  'coding',
  'assessments',
  'mentor',
  'jobs',
  'resume',
  'portfolio',
  'analytics',
  'profile',
] as const;
export type TaskTargetTab = (typeof TASK_TARGET_TABS)[number];

export interface BalaTalentLearnerTask {
  id: string;
  userId: string;
  title: string;
  targetTab: TaskTargetTab | null;
  completed: boolean;
  completedAt: string | null;
  dueDate: string | null;
  position: number;
  createdAt: string;
  updatedAt: string;
}

export interface CreateLearnerTaskPayload {
  title: string;
  targetTab?: TaskTargetTab | null;
  dueDate?: string | null;
  position?: number;
}

export interface UpdateLearnerTaskPayload {
  title?: string;
  targetTab?: TaskTargetTab | null;
  dueDate?: string | null;
  completed?: boolean;
  position?: number;
}

export function fetchLearnerTasks(): Promise<{ tasks: BalaTalentLearnerTask[] }> {
  return apiRequest<{ tasks: BalaTalentLearnerTask[] }>('/api/balatalent/me/tasks');
}

export function createLearnerTask(
  payload: CreateLearnerTaskPayload,
): Promise<{ task: BalaTalentLearnerTask }> {
  return apiRequest<{ task: BalaTalentLearnerTask }>('/api/balatalent/me/tasks', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function updateLearnerTask(
  taskId: string,
  payload: UpdateLearnerTaskPayload,
): Promise<{ task: BalaTalentLearnerTask }> {
  return apiRequest<{ task: BalaTalentLearnerTask }>(
    `/api/balatalent/me/tasks/${encodeURIComponent(taskId)}`,
    {
      method: 'PATCH',
      body: JSON.stringify(payload),
    },
  );
}

export function archiveLearnerTask(
  taskId: string,
): Promise<{ task: BalaTalentLearnerTask }> {
  return apiRequest<{ task: BalaTalentLearnerTask }>(
    `/api/balatalent/me/tasks/${encodeURIComponent(taskId)}/archive`,
    { method: 'POST' },
  );
}

// ---------------------------------------------------------------------------
// Career Intelligence (Phases 04 & 05): Onboarding, Skills, AI Roles,
// Private Resume Vault & 1-Click LinkedIn Profile Import
// ---------------------------------------------------------------------------

export const CANDIDATE_CATEGORIES = [
  'school_student',
  'college_student',
  'fresher',
  'experienced_professional',
  'career_switcher',
  'returning_professional',
] as const;
export type CandidateCategory = (typeof CANDIDATE_CATEGORIES)[number];

export const EXPERIENCE_LEVELS = ['student', 'entry', 'junior', 'mid', 'senior', 'lead'] as const;
export type ExperienceLevel = (typeof EXPERIENCE_LEVELS)[number];

export const OPPORTUNITY_TYPE_OPTIONS = [
  'full_time_jobs',
  'part_time_jobs',
  'internships',
  'paid_internships',
  'unpaid_internships',
  'remote_jobs',
  'work_from_home_jobs',
  'apprenticeships',
  'campus_placements',
  'government_jobs',
  'freelance_opportunities',
  'walk_in_interviews',
] as const;
export type OpportunityTypeOption = (typeof OPPORTUNITY_TYPE_OPTIONS)[number];

export const WORK_SCHEDULE_OPTIONS = ['full_time', 'flexible', 'part_time'] as const;
export type WorkScheduleOption = (typeof WORK_SCHEDULE_OPTIONS)[number];

export interface CandidateOnboardingRecord {
  id: string;
  userId: string;
  institutionId: string | null;
  fullName: string;
  currentCity: string;
  candidateCategory: CandidateCategory;
  educationLevel: string;
  degreeOrQualification: string;
  collegeOrUniversity: string;
  specialization: string;
  graduationYear: number | null;
  employmentStatus: string;
  experienceLevel: ExperienceLevel;
  preferredCareerDomain: string;
  languages: string[];
  careerObjectives: string;
  opportunityTypes: string[];
  preferredIndustries: string[];
  preferredJobRoles: string[];
  preferredLocations: string[];
  workModes: string[];
  expectedSalaryMin: number | null;
  expectedSalaryMax: number | null;
  expectedStipendMin: number | null;
  expectedStipendMax: number | null;
  salaryCurrency: string;
  availability: string;
  preferredInternshipDuration: string;
  willingToRelocate: boolean;
  workSchedule: WorkScheduleOption;
  currentStep: number;
  isCompleted: boolean;
  completedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface SaveCandidateOnboardingPayload {
  fullName?: string;
  currentCity?: string;
  candidateCategory?: CandidateCategory;
  educationLevel?: string;
  degreeOrQualification?: string;
  collegeOrUniversity?: string;
  specialization?: string;
  graduationYear?: number | null;
  employmentStatus?: string;
  experienceLevel?: ExperienceLevel;
  preferredCareerDomain?: string;
  languages?: string[];
  careerObjectives?: string;
  opportunityTypes?: OpportunityTypeOption[];
  preferredIndustries?: string[];
  preferredJobRoles?: string[];
  preferredLocations?: string[];
  workModes?: WorkMode[];
  expectedSalaryMin?: number | null;
  expectedSalaryMax?: number | null;
  expectedStipendMin?: number | null;
  expectedStipendMax?: number | null;
  salaryCurrency?: string;
  availability?: string;
  preferredInternshipDuration?: string;
  willingToRelocate?: boolean;
  workSchedule?: WorkScheduleOption;
  currentStep?: number;
  markCompleted?: boolean;
}

export const CANDIDATE_SKILL_CATEGORIES = [
  'programming_development',
  'artificial_intelligence',
  'data_science',
  'cybersecurity',
  'cloud_computing',
  'design_ui_ux',
  'digital_marketing',
  'sales',
  'human_resources',
  'finance',
  'accounting',
  'teaching',
  'engineering',
  'operations',
  'communication',
  'management',
  'other',
] as const;
export type CandidateSkillCategory = (typeof CANDIDATE_SKILL_CATEGORIES)[number];

export const SKILL_PROFICIENCIES = ['beginner', 'intermediate', 'advanced', 'expert'] as const;
export type SkillProficiency = (typeof SKILL_PROFICIENCIES)[number];

export const SKILL_SOURCE_KINDS = [
  'explicit',
  'ai_inferred',
  'candidate_confirmed',
  'assessment_verified',
] as const;
export type SkillSourceKind = (typeof SKILL_SOURCE_KINDS)[number];

export interface CandidateSkillRecord {
  id: string;
  userId: string;
  institutionId: string | null;
  skillId: string | null;
  skillName: string;
  normalizedName: string;
  category: CandidateSkillCategory;
  sourceKind: SkillSourceKind;
  proficiency: SkillProficiency;
  yearsExperience: number;
  verificationId: string | null;
  resumeFileId: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface UpsertCandidateSkillItem {
  skillName: string;
  category: CandidateSkillCategory;
  sourceKind: 'explicit' | 'candidate_confirmed';
  proficiency: SkillProficiency;
  yearsExperience: number;
}

export const CANDIDATE_ROLE_DECISIONS = ['pending', 'approved', 'rejected', 'modified'] as const;
export type CandidateRoleDecision = (typeof CANDIDATE_ROLE_DECISIONS)[number];

export interface CareerRoleRecommendation {
  id: string;
  userId: string;
  institutionId: string | null;
  roleTitle: string;
  rationale: string;
  matchedSkills: string[];
  missingSkills: string[];
  confidenceScore: number;
  candidateDecision: CandidateRoleDecision;
  customTitle: string | null;
  modelName: string;
  createdAt: string;
  updatedAt: string;
}

export interface DecideCareerRolePayload {
  decision: 'approved' | 'rejected' | 'modified';
  customTitle?: string;
}

export type ResumeParseStatus = 'pending' | 'processing' | 'succeeded' | 'failed' | 'skipped';
export type SupportedResumeMediaType =
  | 'application/pdf'
  | 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';

export interface ResumeFileRecord {
  id: string;
  userId: string;
  institutionId: string | null;
  versionNumber: number;
  originalFilename: string;
  detectedMediaType: SupportedResumeMediaType;
  fileSizeBytes: number;
  contentSha256: string;
  isActive: boolean;
  parseStatus: ResumeParseStatus;
  extractedJson: Record<string, unknown> | null;
  parseError: string | null;
  parsedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ExtractedResumeData {
  candidateName: string;
  professionalSummary: string;
  technicalSkills: Array<{ name: string; category: CandidateSkillCategory }>;
  softSkills: string[];
  programmingLanguages: string[];
  frameworks: string[];
  toolsAndTechnologies: string[];
  education: ResumeEducationEntry[];
  certifications: string[];
  experience: ResumeExperienceEntry[];
  projects: Array<{ title: string; summary: string; technologies: string[] }>;
  languages: string[];
  inferredCareerDomain: string;
  inferredExperienceLevel: ExperienceLevel;
}

export interface LinkedInImportStatus {
  configured: boolean;
  hostConfigured: boolean;
  viaEgressProxy: boolean;
}

export interface LinkedInImportResult {
  username: string;
  fullName: string;
  headline: string;
  city: string;
  educationsImported: number;
  positionsImported: number;
  skillsImported: number;
  note: string;
}

export function fetchCandidateOnboarding(): Promise<{ onboarding: CandidateOnboardingRecord }> {
  return apiRequest<{ onboarding: CandidateOnboardingRecord }>('/api/balatalent/me/onboarding');
}

export function saveCandidateOnboarding(
  payload: SaveCandidateOnboardingPayload,
): Promise<{ onboarding: CandidateOnboardingRecord }> {
  return apiRequest<{ onboarding: CandidateOnboardingRecord }>('/api/balatalent/me/onboarding', {
    method: 'PUT',
    body: JSON.stringify(payload),
  });
}

export function fetchCandidateSkills(): Promise<{ skills: CandidateSkillRecord[] }> {
  return apiRequest<{ skills: CandidateSkillRecord[] }>('/api/balatalent/me/skills');
}

export function saveCandidateSkills(
  skills: UpsertCandidateSkillItem[],
): Promise<{ skills: CandidateSkillRecord[] }> {
  return apiRequest<{ skills: CandidateSkillRecord[] }>('/api/balatalent/me/skills', {
    method: 'PUT',
    body: JSON.stringify({ skills }),
  });
}

export function archiveCandidateSkill(
  skillRowId: string,
): Promise<{ skill: CandidateSkillRecord }> {
  return apiRequest<{ skill: CandidateSkillRecord }>(
    `/api/balatalent/me/skills/${encodeURIComponent(skillRowId)}/archive`,
    { method: 'POST' },
  );
}

export function fetchCareerRoleRecommendations(): Promise<{ recommendations: CareerRoleRecommendation[] }> {
  return apiRequest<{ recommendations: CareerRoleRecommendation[] }>('/api/balatalent/me/career-roles');
}

export function generateCareerRoleRecommendations(): Promise<{
  recommendations: CareerRoleRecommendation[];
  model: string;
}> {
  return apiRequest<{ recommendations: CareerRoleRecommendation[]; model: string }>(
    '/api/balatalent/me/career-roles/generate',
    { method: 'POST' },
  );
}

export function decideCareerRoleRecommendation(
  recommendationId: string,
  payload: DecideCareerRolePayload,
): Promise<{ recommendation: CareerRoleRecommendation }> {
  return apiRequest<{ recommendation: CareerRoleRecommendation }>(
    `/api/balatalent/me/career-roles/${encodeURIComponent(recommendationId)}`,
    {
      method: 'PATCH',
      body: JSON.stringify(payload),
    },
  );
}

export function fetchResumeFiles(): Promise<{ files: ResumeFileRecord[] }> {
  return apiRequest<{ files: ResumeFileRecord[] }>('/api/balatalent/me/resume-files');
}

export function getResumeFileContentUrl(fileId: string, download = false): string {
  const base = `/api/balatalent/me/resume-files/${encodeURIComponent(fileId)}/content`;
  return download ? `${base}?download=1` : base;
}

export async function uploadResumeFile(file: File): Promise<{ file: ResumeFileRecord }> {
  const query = `?filename=${encodeURIComponent(file.name || 'resume.pdf')}`;
  const response = await fetch(`/api/balatalent/me/resume-files${query}`, {
    method: 'POST',
    credentials: 'same-origin',
    headers: {
      'Content-Type': 'application/octet-stream',
      Accept: 'application/json',
    },
    body: file,
  });
  let payload: { file?: ResumeFileRecord; error?: string; code?: string } | null = null;
  try {
    payload = (await response.json()) as { file?: ResumeFileRecord; error?: string; code?: string };
  } catch {
    payload = null;
  }
  if (!response.ok || !payload?.file) {
    throw new ApiError(
      payload?.error || `Resume upload failed (${response.status}).`,
      response.status,
      payload?.code,
    );
  }
  return { file: payload.file };
}

export function activateResumeFile(fileId: string): Promise<{ file: ResumeFileRecord }> {
  return apiRequest<{ file: ResumeFileRecord }>(
    `/api/balatalent/me/resume-files/${encodeURIComponent(fileId)}/activate`,
    { method: 'POST' },
  );
}

export function archiveResumeFile(fileId: string): Promise<{ file: ResumeFileRecord }> {
  return apiRequest<{ file: ResumeFileRecord }>(
    `/api/balatalent/me/resume-files/${encodeURIComponent(fileId)}/archive`,
    { method: 'POST' },
  );
}

export function extractResumeFileWithAi(fileId: string): Promise<{
  resumeFile: ResumeFileRecord;
  extracted: ExtractedResumeData;
  inferredSkillsAdded: number;
  model: string;
}> {
  return apiRequest<{
    resumeFile: ResumeFileRecord;
    extracted: ExtractedResumeData;
    inferredSkillsAdded: number;
    model: string;
  }>(`/api/balatalent/me/resume-files/${encodeURIComponent(fileId)}/extract`, {
    method: 'POST',
  });
}

export function fetchLinkedInImportStatus(): Promise<{ status: LinkedInImportStatus }> {
  return apiRequest<{ status: LinkedInImportStatus }>('/api/balatalent/me/linkedin-import/status');
}

export function importLinkedInProfile(payload: {
  profileUrlOrUsername: string;
  overwriteExisting?: boolean;
}): Promise<LinkedInImportResult> {
  return apiRequest<LinkedInImportResult>('/api/balatalent/me/linkedin-import', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

// ---------------------------------------------------------------------------
// Phase 07/08: Personalized Matched Opportunity Feed & Application Tracker
// ---------------------------------------------------------------------------

export const OPPORTUNITY_PROVIDERS = [
  'adzuna',
  'jooble',
  'jsearch',
  'remotive',
  'greenhouse',
  'lever',
  'ashby',
  'recruitee',
  'smartrecruiters',
  'rss_xml',
  'json_feed',
  'schema_org',
  'company_crawl',
  'gov_feed',
  'gemini_grounding',
  'tavily',
  'exa',
  'brave_search',
] as const;
export type OpportunityProvider = (typeof OPPORTUNITY_PROVIDERS)[number];

export type OpportunitySearchMode = 'ai_matched' | 'manual';
export type OpportunitySortBy = 'match_score' | 'latest' | 'salary_high';

export type DiscoverySourceType =
  | 'ai_search'
  | 'company_crawl'
  | 'ats_board'
  | 'rss_xml_json'
  | 'aggregator_api'
  | 'government_feed'
  | 'direct_employer';

export const NORMALIZED_OPPORTUNITY_TYPES = [
  'full_time',
  'part_time',
  'internship',
  'apprenticeship',
  'contract',
  'freelance',
] as const;
export type NormalizedOpportunityType = (typeof NORMALIZED_OPPORTUNITY_TYPES)[number];

export const BOOKMARK_STAGES = [
  'saved',
  'applied',
  'interviewing',
  'offer',
  'rejected',
  'dismissed',
] as const;
export type BookmarkStage = (typeof BOOKMARK_STAGES)[number];

export interface OpportunityProviderStatus {
  provider: OpportunityProvider;
  configured: boolean;
  viaEgressProxy: boolean;
  detail: string;
}

export interface MatchScoreBreakdown {
  totalScore: number;
  skillOverlapScore: number;
  roleAlignmentScore: number;
  opportunityTypeScore: number;
  workModeLocationScore: number;
  experienceFitScore: number;
  compensationScore: number;
  freshnessQualityScore: number;
  matchedSkills: string[];
  missingSkills: string[];
  reasons: string[];
}

export interface MatchedOpportunityItem {
  id: string;
  sourceType: 'internal' | 'external';
  discoverySourceType: DiscoverySourceType | null;
  provider: 'internal' | OpportunityProvider;
  title: string;
  companyName: string;
  location: string;
  workMode: WorkMode;
  opportunityType: NormalizedOpportunityType;
  salaryMin: number | null;
  salaryMax: number | null;
  salaryCurrency: string;
  salaryLabel: string;
  stipendLabel: string | null;
  internshipDuration: string | null;
  qualification: string | null;
  experienceLevel: string | null;
  eligibility: string | null;
  requiredSkills: string[];
  descriptionExcerpt: string;
  canonicalUrl: string | null;
  sourceUrl: string | null;
  applicationUrl: string | null;
  postedAt: string | null;
  expiresAt: string | null;
  bookmarkId: string | null;
  bookmarkStage: BookmarkStage | null;
  match: MatchScoreBreakdown;
}

export interface OpportunityBookmarkRecord {
  id: string;
  userId: string;
  institutionId: string | null;
  sourceType: 'internal' | 'external';
  internalPostingId: string | null;
  externalOpportunityId: string | null;
  stage: BookmarkStage;
  notes: string;
  appliedAt: string | null;
  createdAt: string;
  updatedAt: string;
  opportunityTitle?: string;
  companyName?: string;
  location?: string;
  canonicalUrl?: string | null;
  provider?: string;
}

export interface OpportunityFeedQueryParams {
  sourceType?: 'all' | 'internal' | 'external';
  provider?: OpportunityProvider;
  workMode?: WorkMode;
  opportunityType?: NormalizedOpportunityType;
  q?: string;
  location?: string;
  searchMode?: OpportunitySearchMode;
  sortBy?: OpportunitySortBy;
  minScore?: number;
  includeDismissed?: boolean;
  limit?: number;
}

export interface UpsertOpportunityBookmarkPayload {
  sourceType: 'internal' | 'external';
  internalPostingId?: string;
  externalOpportunityId?: string;
  stage: BookmarkStage;
  notes?: string;
}

export function fetchOpportunityProviders(): Promise<{ providers: OpportunityProviderStatus[] }> {
  return apiRequest<{ providers: OpportunityProviderStatus[] }>('/api/balatalent/opportunities/providers');
}

export function fetchPersonalizedOpportunitiesFeed(
  params: OpportunityFeedQueryParams = {},
): Promise<{
  items: MatchedOpportunityItem[];
  totalCount: number;
  searchMode?: OpportunitySearchMode;
  sortBy?: OpportunitySortBy;
  providers: OpportunityProviderStatus[];
}> {
  const qs = new URLSearchParams();
  if (params.sourceType && params.sourceType !== 'all') qs.set('sourceType', params.sourceType);
  if (params.provider) qs.set('provider', params.provider);
  if (params.workMode) qs.set('workMode', params.workMode);
  if (params.opportunityType) qs.set('opportunityType', params.opportunityType);
  if (params.q && params.q.trim()) qs.set('q', params.q.trim());
  if (params.location && params.location.trim()) qs.set('location', params.location.trim());
  if (params.searchMode) qs.set('searchMode', params.searchMode);
  if (params.sortBy) qs.set('sortBy', params.sortBy);
  if (typeof params.minScore === 'number' && params.minScore > 0) qs.set('minScore', String(params.minScore));
  if (params.includeDismissed) qs.set('includeDismissed', 'true');
  if (typeof params.limit === 'number' && params.limit > 0) qs.set('limit', String(params.limit));
  const query = qs.toString();
  return apiRequest<{
    items: MatchedOpportunityItem[];
    totalCount: number;
    searchMode?: OpportunitySearchMode;
    sortBy?: OpportunitySortBy;
    providers: OpportunityProviderStatus[];
  }>(query ? `/api/balatalent/opportunities/feed?${query}` : '/api/balatalent/opportunities/feed');
}

export function fetchCandidateBookmarks(
  stage?: BookmarkStage,
): Promise<{ bookmarks: OpportunityBookmarkRecord[] }> {
  const query = stage ? `?stage=${encodeURIComponent(stage)}` : '';
  return apiRequest<{ bookmarks: OpportunityBookmarkRecord[] }>(`/api/balatalent/me/bookmarks${query}`);
}

export function upsertOpportunityBookmark(
  payload: UpsertOpportunityBookmarkPayload,
): Promise<{ bookmark: OpportunityBookmarkRecord }> {
  return apiRequest<{ bookmark: OpportunityBookmarkRecord }>('/api/balatalent/me/bookmarks', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function archiveOpportunityBookmark(
  bookmarkId: string,
): Promise<{ bookmark: OpportunityBookmarkRecord }> {
  return apiRequest<{ bookmark: OpportunityBookmarkRecord }>(
    `/api/balatalent/me/bookmarks/${encodeURIComponent(bookmarkId)}/archive`,
    { method: 'POST' },
  );
}
