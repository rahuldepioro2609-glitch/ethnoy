import { ApiError, apiRequest } from '../../api';
import type {
  AssessmentBridgeStatus,
  BalaTalentChallengeTestCase,
  BalaTalentCodingChallenge,
  BalaTalentJobApplication,
  BalaTalentJobPosting,
  BalaTalentLearningPath,
  BalaTalentNotification,
  BalaTalentPathModule,
  BalaTalentSkillAssessment,
  CodingLanguage,
  JobPostingStatus,
  JobType,
  LearningTrack,
  ModuleType,
  NotificationCategory,
  NotificationPreferences,
  NotificationsResponse,
  PathStatus,
  ReviewableJobApplicationStatus,
  SkillCategory,
  SkillLevel,
  UnreadNotificationSummary,
  WorkMode,
} from './api';

export type AuthoringMode = 'institution' | 'admin';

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

export interface CreateSkillPayload {
  slug: string;
  name: string;
  category: SkillCategory;
  level?: SkillLevel;
  description?: string;
}

export interface CreateLearningPathPayload {
  slug: string;
  title: string;
  summary?: string;
  track: LearningTrack;
  difficulty?: SkillLevel;
  estimatedHours?: number;
  skillIds?: string[];
  youthSafe?: boolean;
}

export interface UpdateLearningPathPayload {
  title?: string;
  summary?: string;
  track?: LearningTrack;
  difficulty?: SkillLevel;
  estimatedHours?: number;
  skillIds?: string[];
  youthSafe?: boolean;
}

export interface CreatePathModulePayload {
  position: number;
  title: string;
  moduleType: ModuleType;
  summary?: string;
  estimatedMinutes?: number;
  skillId?: string | null;
  contentRef?: string | null;
  isRequired?: boolean;
}

export interface UpdatePathModulePayload {
  position?: number;
  title?: string;
  moduleType?: ModuleType;
  summary?: string;
  estimatedMinutes?: number;
  skillId?: string | null;
  contentRef?: string | null;
  isRequired?: boolean;
  remove?: boolean;
}

export interface CreateCodingChallengePayload {
  slug: string;
  title: string;
  statement: string;
  difficulty?: SkillLevel;
  allowedLanguages?: CodingLanguage[];
  starterCode?: Record<string, string>;
  timeLimitMs?: number;
  memoryLimitMb?: number;
  skillId?: string | null;
  youthSafe?: boolean;
}

export interface UpdateCodingChallengePayload {
  title?: string;
  statement?: string;
  difficulty?: SkillLevel;
  allowedLanguages?: CodingLanguage[];
  starterCode?: Record<string, string>;
  timeLimitMs?: number;
  memoryLimitMb?: number;
  skillId?: string | null;
  youthSafe?: boolean;
}

export interface CreateChallengeTestCasePayload {
  position: number;
  inputText?: string;
  expectedOutput?: string;
  isSample?: boolean;
  weight?: number;
}

function authoringPrefix(mode: AuthoringMode): '/api/center/balatalent' | '/api/admin/balatalent' {
  return mode === 'institution' ? '/api/center/balatalent' : '/api/admin/balatalent';
}

// ---------------------------------------------------------------------------
// Skills
// ---------------------------------------------------------------------------

export function fetchAuthoringSkills(mode: AuthoringMode): Promise<{ skills: BalaTalentSkill[] }> {
  return apiRequest<{ skills: BalaTalentSkill[] }>(`${authoringPrefix(mode)}/skills`);
}

export function createAdminSkill(payload: CreateSkillPayload): Promise<{ skill: BalaTalentSkill }> {
  return apiRequest<{ skill: BalaTalentSkill }>('/api/admin/balatalent/skills', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

// ---------------------------------------------------------------------------
// Learning Paths & Modules
// ---------------------------------------------------------------------------

export function fetchAuthoredLearningPaths(
  mode: AuthoringMode,
): Promise<{ paths: BalaTalentLearningPath[] }> {
  return apiRequest<{ paths: BalaTalentLearningPath[] }>(`${authoringPrefix(mode)}/learning/paths`);
}

export function createAuthoredLearningPath(
  mode: AuthoringMode,
  payload: CreateLearningPathPayload,
): Promise<{ path: BalaTalentLearningPath }> {
  return apiRequest<{ path: BalaTalentLearningPath }>(`${authoringPrefix(mode)}/learning/paths`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function updateAuthoredLearningPath(
  mode: AuthoringMode,
  pathId: string,
  payload: UpdateLearningPathPayload,
): Promise<{ path: BalaTalentLearningPath }> {
  return apiRequest<{ path: BalaTalentLearningPath }>(
    `${authoringPrefix(mode)}/learning/paths/${encodeURIComponent(pathId)}`,
    {
      method: 'PATCH',
      body: JSON.stringify(payload),
    },
  );
}

export function transitionAuthoredLearningPathStatus(
  mode: AuthoringMode,
  pathId: string,
  status: PathStatus,
): Promise<{ path: BalaTalentLearningPath }> {
  return apiRequest<{ path: BalaTalentLearningPath }>(
    `${authoringPrefix(mode)}/learning/paths/${encodeURIComponent(pathId)}/status`,
    {
      method: 'POST',
      body: JSON.stringify({ status }),
    },
  );
}

export function addAuthoredPathModule(
  mode: AuthoringMode,
  pathId: string,
  payload: CreatePathModulePayload,
): Promise<{ module: BalaTalentPathModule }> {
  return apiRequest<{ module: BalaTalentPathModule }>(
    `${authoringPrefix(mode)}/learning/paths/${encodeURIComponent(pathId)}/modules`,
    {
      method: 'POST',
      body: JSON.stringify(payload),
    },
  );
}

export function updateAuthoredPathModule(
  mode: AuthoringMode,
  pathId: string,
  moduleId: string,
  payload: UpdatePathModulePayload,
): Promise<{ module: BalaTalentPathModule; removed: boolean }> {
  return apiRequest<{ module: BalaTalentPathModule; removed: boolean }>(
    `${authoringPrefix(mode)}/learning/paths/${encodeURIComponent(pathId)}/modules/${encodeURIComponent(moduleId)}`,
    {
      method: 'PATCH',
      body: JSON.stringify(payload),
    },
  );
}

// ---------------------------------------------------------------------------
// Coding Challenges & Test Cases
// ---------------------------------------------------------------------------

export function fetchAuthoredCodingChallenges(
  mode: AuthoringMode,
): Promise<{ challenges: BalaTalentCodingChallenge[] }> {
  return apiRequest<{ challenges: BalaTalentCodingChallenge[] }>(
    `${authoringPrefix(mode)}/coding/challenges`,
  );
}

export function createAuthoredCodingChallenge(
  mode: AuthoringMode,
  payload: CreateCodingChallengePayload,
): Promise<{ challenge: BalaTalentCodingChallenge }> {
  return apiRequest<{ challenge: BalaTalentCodingChallenge }>(
    `${authoringPrefix(mode)}/coding/challenges`,
    {
      method: 'POST',
      body: JSON.stringify(payload),
    },
  );
}

export function updateAuthoredCodingChallenge(
  mode: AuthoringMode,
  challengeId: string,
  payload: UpdateCodingChallengePayload,
): Promise<{ challenge: BalaTalentCodingChallenge }> {
  return apiRequest<{ challenge: BalaTalentCodingChallenge }>(
    `${authoringPrefix(mode)}/coding/challenges/${encodeURIComponent(challengeId)}`,
    {
      method: 'PATCH',
      body: JSON.stringify(payload),
    },
  );
}

export function transitionAuthoredCodingChallengeStatus(
  mode: AuthoringMode,
  challengeId: string,
  status: PathStatus,
): Promise<{ challenge: BalaTalentCodingChallenge }> {
  return apiRequest<{ challenge: BalaTalentCodingChallenge }>(
    `${authoringPrefix(mode)}/coding/challenges/${encodeURIComponent(challengeId)}/status`,
    {
      method: 'POST',
      body: JSON.stringify({ status }),
    },
  );
}

export function addAuthoredChallengeTestCase(
  mode: AuthoringMode,
  challengeId: string,
  payload: CreateChallengeTestCasePayload,
): Promise<{ testCase: BalaTalentChallengeTestCase }> {
  return apiRequest<{ testCase: BalaTalentChallengeTestCase }>(
    `${authoringPrefix(mode)}/coding/challenges/${encodeURIComponent(challengeId)}/test-cases`,
    {
      method: 'POST',
      body: JSON.stringify(payload),
    },
  );
}

// ---------------------------------------------------------------------------
// Phase 015: Adult-Only (18+) Job & Placement Board Authoring / Review
// ---------------------------------------------------------------------------

export interface CreateJobPostingPayload {
  slug: string;
  title: string;
  organizationName: string;
  jobType: JobType;
  workMode: WorkMode;
  location?: string;
  description: string;
  requiredSkills?: string[];
  stipendOrSalaryLabel?: string;
  applicationDeadline?: string | null;
}

export interface UpdateJobPostingPayload {
  title?: string;
  organizationName?: string;
  jobType?: JobType;
  workMode?: WorkMode;
  location?: string;
  description?: string;
  requiredSkills?: string[];
  stipendOrSalaryLabel?: string;
  applicationDeadline?: string | null;
}

export interface ReviewJobApplicationPayload {
  status: ReviewableJobApplicationStatus;
  reviewerNote?: string;
}

export function fetchManagedJobPostings(
  mode: AuthoringMode,
): Promise<{ postings: BalaTalentJobPosting[] }> {
  return apiRequest<{ postings: BalaTalentJobPosting[] }>(`${authoringPrefix(mode)}/jobs`);
}

export function createManagedJobPosting(
  mode: AuthoringMode,
  payload: CreateJobPostingPayload,
): Promise<{ posting: BalaTalentJobPosting }> {
  return apiRequest<{ posting: BalaTalentJobPosting }>(`${authoringPrefix(mode)}/jobs`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function updateManagedJobPosting(
  mode: AuthoringMode,
  postingId: string,
  payload: UpdateJobPostingPayload,
): Promise<{ posting: BalaTalentJobPosting }> {
  return apiRequest<{ posting: BalaTalentJobPosting }>(
    `${authoringPrefix(mode)}/jobs/${encodeURIComponent(postingId)}`,
    {
      method: 'PATCH',
      body: JSON.stringify(payload),
    },
  );
}

export function transitionManagedJobPostingStatus(
  mode: AuthoringMode,
  postingId: string,
  status: JobPostingStatus,
): Promise<{ posting: BalaTalentJobPosting }> {
  return apiRequest<{ posting: BalaTalentJobPosting }>(
    `${authoringPrefix(mode)}/jobs/${encodeURIComponent(postingId)}/status`,
    {
      method: 'POST',
      body: JSON.stringify({ status }),
    },
  );
}

export function fetchPostingApplications(
  mode: AuthoringMode,
  postingId: string,
): Promise<{ applications: BalaTalentJobApplication[] }> {
  return apiRequest<{ applications: BalaTalentJobApplication[] }>(
    `${authoringPrefix(mode)}/jobs/${encodeURIComponent(postingId)}/applications`,
  );
}

export function reviewPostingApplication(
  mode: AuthoringMode,
  postingId: string,
  applicationId: string,
  payload: ReviewJobApplicationPayload,
): Promise<{ application: BalaTalentJobApplication }> {
  return apiRequest<{ application: BalaTalentJobApplication }>(
    `${authoringPrefix(mode)}/jobs/${encodeURIComponent(postingId)}/applications/${encodeURIComponent(applicationId)}/review`,
    {
      method: 'POST',
      body: JSON.stringify(payload),
    },
  );
}

// ---------------------------------------------------------------------------
// Phase 017: CBT / MCQ Skill Assessment Bridge Authoring (Phase 016 API)
// ---------------------------------------------------------------------------

export interface CreateSkillAssessmentPayload {
  slug: string;
  skillId: string;
  pathId?: string | null;
  examCode: string;
  title: string;
  description?: string;
  passingPercentage?: number;
  youthSafe?: boolean;
}

export interface UpdateSkillAssessmentPayload {
  skillId?: string;
  pathId?: string | null;
  examCode?: string;
  title?: string;
  description?: string;
  passingPercentage?: number;
  youthSafe?: boolean;
}

export function fetchManagedSkillAssessments(
  mode: AuthoringMode,
): Promise<{ assessments: BalaTalentSkillAssessment[] }> {
  return apiRequest<{ assessments: BalaTalentSkillAssessment[] }>(
    `${authoringPrefix(mode)}/assessments`,
  );
}

export function createManagedSkillAssessment(
  mode: AuthoringMode,
  payload: CreateSkillAssessmentPayload,
): Promise<{ assessment: BalaTalentSkillAssessment }> {
  return apiRequest<{ assessment: BalaTalentSkillAssessment }>(
    `${authoringPrefix(mode)}/assessments`,
    {
      method: 'POST',
      body: JSON.stringify(payload),
    },
  );
}

export function updateManagedSkillAssessment(
  mode: AuthoringMode,
  assessmentId: string,
  payload: UpdateSkillAssessmentPayload,
): Promise<{ assessment: BalaTalentSkillAssessment }> {
  return apiRequest<{ assessment: BalaTalentSkillAssessment }>(
    `${authoringPrefix(mode)}/assessments/${encodeURIComponent(assessmentId)}`,
    {
      method: 'PATCH',
      body: JSON.stringify(payload),
    },
  );
}

export function transitionManagedSkillAssessmentStatus(
  mode: AuthoringMode,
  assessmentId: string,
  status: AssessmentBridgeStatus,
): Promise<{ assessment: BalaTalentSkillAssessment }> {
  return apiRequest<{ assessment: BalaTalentSkillAssessment }>(
    `${authoringPrefix(mode)}/assessments/${encodeURIComponent(assessmentId)}/status`,
    {
      method: 'POST',
      body: JSON.stringify({ status }),
    },
  );
}

// ---------------------------------------------------------------------------
// Phase 021: Readiness Analytics Overview Client (Phase 020 API)
// ---------------------------------------------------------------------------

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

export function fetchReadinessAnalyticsOverview(
  mode: AuthoringMode,
): Promise<{ overview: ReadinessAnalyticsOverview }> {
  return apiRequest<{ overview: ReadinessAnalyticsOverview }>(
    `${authoringPrefix(mode)}/analytics/overview`,
  );
}

export function readinessAnalyticsExportPath(mode: AuthoringMode): string {
  return `${authoringPrefix(mode)}/analytics/overview/export`;
}

export async function exportReadinessAnalyticsCsv(mode: AuthoringMode): Promise<string> {
  const response = await fetch(readinessAnalyticsExportPath(mode), {
    method: 'GET',
    credentials: 'include',
    headers: { Accept: 'text/csv' },
  });
  if (!response.ok) {
    let message = 'Unable to export readiness analytics CSV.';
    let code: string | undefined;
    try {
      const payload = (await response.json()) as { error?: string; code?: string };
      if (payload?.error) message = payload.error;
      if (payload?.code) code = payload.code;
    } catch {
      // Response body was not JSON; keep default message.
    }
    throw new ApiError(message, response.status, code);
  }

  const csvText = await response.text();
  const filename =
    mode === 'institution'
      ? 'balatalent-readiness-institution.csv'
      : 'balatalent-readiness-platform.csv';
  const blob = new Blob([csvText], { type: 'text/csv;charset=utf-8' });
  const objectUrl = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = objectUrl;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(objectUrl);
  return filename;
}

export function formatAuthoringError(error: unknown): string {
  if (error instanceof ApiError) {
    switch (error.code) {
      case 'SKILL_SLUG_CONFLICT':
        return 'A skill with this slug already exists. Choose a different lowercase slug.';
      case 'PATH_SLUG_CONFLICT':
        return 'A learning path with this slug already exists. Choose a different lowercase slug.';
      case 'LEARNING_PATH_NOT_FOUND':
        return 'Learning path not found in your authoring scope.';
      case 'LEARNING_MODULE_NOT_FOUND':
        return 'Learning module not found in this path.';
      case 'MODULE_POSITION_CONFLICT':
        return 'Another active module already occupies this position. Pick a different position number.';
      case 'CANNOT_PUBLISH_EMPTY_PATH':
        return 'Add at least one active module before publishing this learning path.';
      case 'challenge_slug_conflict':
        return 'A coding challenge with this slug already exists. Choose a different lowercase slug.';
      case 'challenge_not_found':
        return 'Coding challenge not found in your authoring scope.';
      case 'challenge_empty_test_cases':
        return 'Add at least one active test case before publishing this coding challenge.';
      case 'test_case_position_conflict':
        return 'Another active test case already occupies this position. Pick a different position number.';
      case 'job_posting_slug_conflict':
        return 'A job posting with this slug already exists. Choose a different lowercase slug.';
      case 'job_posting_not_found':
        return 'Job posting not found in your placement scope.';
      case 'invalid_posting_status_transition':
        return 'This job posting status transition is not allowed.';
      case 'job_application_not_found':
        return 'Job application not found for this posting.';
      case 'invalid_application_status_transition':
        return 'This application cannot be reviewed in its current status (e.g. withdrawn).';
      case 'skill_assessment_slug_conflict':
        return 'A skill assessment with this slug already exists. Choose a different lowercase slug.';
      case 'skill_assessment_not_found':
        return 'Skill assessment not found in your authoring scope.';
      case 'skill_not_found':
        return 'The selected skill does not exist in the BalaTalent catalog.';
      case 'learning_path_not_found':
        return 'The selected learning path does not exist in the BalaTalent catalog.';
      case 'exam_code_not_found':
        return error.message || 'No existing Eltnoy exam or CBT question bank matches this exam code.';
      case 'invalid_assessment_status_transition':
        return 'This skill assessment status transition is not allowed.';
      case 'notification_not_found':
        return 'This notification could not be found in your institution scope.';
      case 'safety_notifications_required':
        return 'Youth-safety policy (ADR-002): safety notifications cannot be disabled.';
      case 'invalid_notification_preferences':
        return 'Please choose at least one valid notification category preference.';
      case 'invalid_broadcast_draft':
        return 'Broadcast draft payload is invalid. Please check all required fields.';
      case 'invalid_broadcast_scope':
        return 'Broadcast scope must be platform-wide or institution-scoped.';
      case 'institution_id_required':
        return 'An Institution ID is required for institution-scoped broadcast drafts.';
      case 'unexpected_institution_id':
        return 'Institution ID must be empty for platform-wide broadcast drafts.';
      case 'invalid_broadcast_audience':
        return 'Audience role must be candidate, center, or all.';
      case 'invalid_broadcast_category':
        return 'Please select a valid notification category.';
      case 'youth_safety_broadcast_denied':
        return 'Youth-safety policy (ADR-002): jobs broadcasts are restricted to institution admins (center).';
      case 'invalid_broadcast_status':
        return 'Broadcast status must be draft, ready_for_review, or archived.';
      case 'broadcast_not_found':
        return 'This notification broadcast draft could not be found.';
      case 'invalid_broadcast_transition':
        return 'This broadcast status transition is not allowed.';
      case 'recruiter_profile_not_found':
        return 'Recruiter profile could not be found.';
      case 'RECRUITER_NOT_VERIFIED':
        return 'Recruiter verification required: save your Recruiter Profile and wait for Super Admin verification before searching 18+ opted-in talent.';
      default:
        if (error.status === 401) {
          return 'Your session has expired. Please sign in again to continue authoring.';
        }
        if (error.status === 403) {
          return error.message || 'You do not have permission to perform this authoring action.';
        }
        return error.message;
    }
  }
  if (error instanceof Error && error.message) return error.message;
  return 'An unexpected error occurred while communicating with the BalaTalent authoring service.';
}

// ---------------------------------------------------------------------------
// Phase 029: Institution Notifications Client (backed by Phase 028 API)
// ---------------------------------------------------------------------------

export function fetchInstitutionNotifications(limit?: number): Promise<NotificationsResponse> {
  const query = typeof limit === 'number' && Number.isFinite(limit) ? `?limit=${encodeURIComponent(String(Math.floor(limit)))}` : '';
  return apiRequest<NotificationsResponse>(`/api/center/balatalent/notifications${query}`);
}

export function markInstitutionNotificationRead(
  notificationId: string,
): Promise<{ notification: BalaTalentNotification; alreadyRead: boolean }> {
  return apiRequest<{ notification: BalaTalentNotification; alreadyRead: boolean }>(
    `/api/center/balatalent/notifications/${encodeURIComponent(notificationId)}/read`,
    { method: 'POST' },
  );
}

export function markAllInstitutionNotificationsRead(): Promise<{ updatedCount: number }> {
  return apiRequest<{ updatedCount: number }>('/api/center/balatalent/notifications/read-all', {
    method: 'POST',
  });
}

// ---------------------------------------------------------------------------
// Phase 031: Institution Notification Preferences & Unread Summary Client
// ---------------------------------------------------------------------------

export function fetchInstitutionUnreadNotificationSummary(): Promise<{
  summary: UnreadNotificationSummary;
}> {
  return apiRequest<{ summary: UnreadNotificationSummary }>(
    '/api/center/balatalent/notifications/unread-summary',
  );
}

export function fetchInstitutionNotificationPreferences(): Promise<{
  preferences: NotificationPreferences;
}> {
  return apiRequest<{ preferences: NotificationPreferences }>(
    '/api/center/balatalent/notifications/preferences',
  );
}

export function updateInstitutionNotificationPreferences(
  preferences: Partial<NotificationPreferences>,
): Promise<{ preferences: NotificationPreferences }> {
  return apiRequest<{ preferences: NotificationPreferences }>(
    '/api/center/balatalent/notifications/preferences',
    {
      method: 'PUT',
      body: JSON.stringify({ preferences }),
    },
  );
}

// ---------------------------------------------------------------------------
// Phase 038: Super Admin Notification Broadcast Drafts Client (Phase 036 API)
// ---------------------------------------------------------------------------

export const BROADCAST_SCOPES = ['platform', 'institution'] as const;
export type BroadcastScope = (typeof BROADCAST_SCOPES)[number];

export const BROADCAST_AUDIENCES = ['candidate', 'center', 'all'] as const;
export type BroadcastAudienceRole = (typeof BROADCAST_AUDIENCES)[number];

export const BROADCAST_STATUSES = ['draft', 'ready_for_review', 'archived'] as const;
export type BroadcastStatus = (typeof BROADCAST_STATUSES)[number];

export interface NotificationBroadcastDraft {
  id: string;
  scope: BroadcastScope;
  institutionId: string | null;
  audienceRole: BroadcastAudienceRole;
  category: NotificationCategory;
  title: string;
  body: string;
  targetTab: string | null;
  status: BroadcastStatus;
  createdByUserId: string;
  createdAt: string;
  updatedAt: string;
}

export interface CreateBroadcastDraftPayload {
  scope: BroadcastScope;
  institutionId?: string;
  audienceRole: BroadcastAudienceRole;
  category: NotificationCategory;
  title: string;
  body?: string;
  targetTab?: string;
}

export function fetchAdminBroadcastDrafts(
  limit?: number,
): Promise<{ broadcasts: NotificationBroadcastDraft[] }> {
  const query =
    typeof limit === 'number' && Number.isFinite(limit)
      ? `?limit=${encodeURIComponent(String(Math.floor(limit)))}`
      : '';
  return apiRequest<{ broadcasts: NotificationBroadcastDraft[] }>(
    `/api/admin/balatalent/notifications/broadcasts${query}`,
  );
}

export function createAdminBroadcastDraft(
  payload: CreateBroadcastDraftPayload,
): Promise<{ broadcast: NotificationBroadcastDraft }> {
  return apiRequest<{ broadcast: NotificationBroadcastDraft }>(
    '/api/admin/balatalent/notifications/broadcasts',
    {
      method: 'POST',
      body: JSON.stringify(payload),
    },
  );
}

export function transitionAdminBroadcastDraftStatus(
  broadcastId: string,
  status: BroadcastStatus,
): Promise<{ broadcast: NotificationBroadcastDraft }> {
  return apiRequest<{ broadcast: NotificationBroadcastDraft }>(
    `/api/admin/balatalent/notifications/broadcasts/${encodeURIComponent(broadcastId)}/status`,
    {
      method: 'POST',
      body: JSON.stringify({ status }),
    },
  );
}

// ---------------------------------------------------------------------------
// Phase 055: Institution Placement-Cell Drives & Interview Slot Authoring
// ---------------------------------------------------------------------------

import type {
  BalaTalentInterviewSlot,
  BalaTalentPlacementDrive,
  DriveMode,
  DriveStatus,
} from './api';

export interface CreateInstitutionDrivePayload {
  title: string;
  organizationName: string;
  description?: string;
  postingId?: string | null;
  mode: DriveMode;
  venueOrLinkLabel?: string;
  meetingUrl?: string | null;
  startsAt: string;
  endsAt: string;
}

export interface CreateInstitutionSlotPayload {
  startsAt: string;
  endsAt: string;
}

export function fetchInstitutionPlacementDrives(): Promise<{ drives: BalaTalentPlacementDrive[] }> {
  return apiRequest<{ drives: BalaTalentPlacementDrive[] }>('/api/center/balatalent/drives');
}

export function createInstitutionPlacementDrive(
  payload: CreateInstitutionDrivePayload,
): Promise<{ drive: BalaTalentPlacementDrive }> {
  return apiRequest<{ drive: BalaTalentPlacementDrive }>('/api/center/balatalent/drives', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function updateInstitutionPlacementDriveStatus(
  driveId: string,
  status: DriveStatus,
): Promise<{ drive: BalaTalentPlacementDrive }> {
  return apiRequest<{ drive: BalaTalentPlacementDrive }>(
    `/api/center/balatalent/drives/${encodeURIComponent(driveId)}/status`,
    {
      method: 'POST',
      body: JSON.stringify({ status }),
    },
  );
}

export function createInstitutionInterviewSlot(
  driveId: string,
  payload: CreateInstitutionSlotPayload,
): Promise<{ slot: BalaTalentInterviewSlot }> {
  return apiRequest<{ slot: BalaTalentInterviewSlot }>(
    `/api/center/balatalent/drives/${encodeURIComponent(driveId)}/slots`,
    {
      method: 'POST',
      body: JSON.stringify(payload),
    },
  );
}

// ---------------------------------------------------------------------------
// Career Intelligence Phase 09: Recruiter Portal, 18+ Talent & Opportunity Sync
// ---------------------------------------------------------------------------

import type {
  ExperienceLevel,
  OpportunityProvider,
  OpportunityProviderStatus,
  SkillSourceKind,
} from './api';

export const RECRUITER_VERIFICATION_STATUSES = ['pending', 'verified', 'suspended'] as const;
export type RecruiterVerificationStatus = (typeof RECRUITER_VERIFICATION_STATUSES)[number];

export interface RecruiterProfileRecord {
  id: string;
  userId: string;
  companyName: string;
  companyDomain: string;
  companyWebsite: string;
  industry: string;
  headquartersCity: string;
  verificationStatus: RecruiterVerificationStatus;
  verifiedByUserId: string | null;
  verifiedAt: string | null;
  allowedPostingQuota: number;
  createdAt: string;
  updatedAt: string;
}

export interface UpsertRecruiterProfilePayload {
  companyName: string;
  companyDomain?: string;
  companyWebsite?: string;
  industry?: string;
  headquartersCity?: string;
}

export interface ReviewRecruiterProfilePayload {
  verificationStatus: RecruiterVerificationStatus;
  allowedPostingQuota?: number;
}

export interface DiscoverableTalentSkill {
  skillName: string;
  sourceKind: SkillSourceKind;
  proficiency: string;
}

export interface DiscoverableTalentItem {
  profileId: string;
  userId: string;
  displayName: string;
  headline: string;
  currentCity: string;
  experienceLevel: ExperienceLevel;
  preferredCareerDomain: string;
  workModes: string[];
  preferredJobRoles: string[];
  profileVisibility: 'institution_only' | 'public';
  verifiedSkillCount: number;
  skills: DiscoverableTalentSkill[];
  updatedAt: string;
}

export interface DiscoverableTalentQuery {
  q?: string;
  skill?: string;
  workMode?: WorkMode;
  experienceLevel?: ExperienceLevel;
  limit?: number;
}

export interface OpportunitySyncRunRecord {
  id: string;
  provider: OpportunityProvider;
  status: 'running' | 'succeeded' | 'failed' | 'skipped';
  querySummary: string;
  fetchedCount: number;
  upsertedCount: number;
  expiredCount: number;
  durationMs: number | null;
  errorMessage: string | null;
  startedAt: string;
  completedAt: string | null;
}

export interface TriggerOpportunitySyncPayload {
  providers?: OpportunityProvider[];
  query?: string;
  location?: string;
}

export function fetchMyRecruiterProfile(): Promise<{ profile: RecruiterProfileRecord | null }> {
  return apiRequest<{ profile: RecruiterProfileRecord | null }>(
    '/api/center/balatalent/recruiter/profile',
  );
}

export function saveMyRecruiterProfile(
  payload: UpsertRecruiterProfilePayload,
): Promise<{ profile: RecruiterProfileRecord }> {
  return apiRequest<{ profile: RecruiterProfileRecord }>(
    '/api/center/balatalent/recruiter/profile',
    {
      method: 'PUT',
      body: JSON.stringify(payload),
    },
  );
}

export function fetchAdminRecruiterProfiles(): Promise<{ profiles: RecruiterProfileRecord[] }> {
  return apiRequest<{ profiles: RecruiterProfileRecord[] }>('/api/admin/balatalent/recruiters');
}

export function reviewAdminRecruiterProfile(
  profileId: string,
  payload: ReviewRecruiterProfilePayload,
): Promise<{ profile: RecruiterProfileRecord }> {
  return apiRequest<{ profile: RecruiterProfileRecord }>(
    `/api/admin/balatalent/recruiters/${encodeURIComponent(profileId)}/review`,
    {
      method: 'POST',
      body: JSON.stringify(payload),
    },
  );
}

export function fetchDiscoverableTalent(
  mode: AuthoringMode,
  query: DiscoverableTalentQuery = {},
): Promise<{ candidates: DiscoverableTalentItem[]; totalCount: number }> {
  const params = new URLSearchParams();
  if (query.q?.trim()) params.set('q', query.q.trim());
  if (query.skill?.trim()) params.set('skill', query.skill.trim());
  if (query.workMode) params.set('workMode', query.workMode);
  if (query.experienceLevel) params.set('experienceLevel', query.experienceLevel);
  if (typeof query.limit === 'number' && Number.isFinite(query.limit)) {
    params.set('limit', String(Math.floor(query.limit)));
  }
  const qs = params.toString();
  return apiRequest<{ candidates: DiscoverableTalentItem[]; totalCount: number }>(
    `${authoringPrefix(mode)}/recruiter/talent${qs ? `?${qs}` : ''}`,
  );
}

export function fetchAdminOpportunitySyncRuns(
  limit = 25,
): Promise<{ runs: OpportunitySyncRunRecord[]; providers: OpportunityProviderStatus[] }> {
  return apiRequest<{ runs: OpportunitySyncRunRecord[]; providers: OpportunityProviderStatus[] }>(
    `/api/admin/balatalent/opportunities/sync-runs?limit=${encodeURIComponent(String(limit))}`,
  );
}

export function triggerAdminOpportunitySync(
  payload: TriggerOpportunitySyncPayload,
): Promise<{ runs: OpportunitySyncRunRecord[] }> {
  return apiRequest<{ runs: OpportunitySyncRunRecord[] }>(
    '/api/admin/balatalent/opportunities/sync',
    {
      method: 'POST',
      body: JSON.stringify(payload),
    },
  );
}

// ---------------------------------------------------------------------------
// Hybrid Discovery Engine Admin Controls (Phase 5)
// ---------------------------------------------------------------------------

export const OPPORTUNITY_SOURCE_TYPES = [
  'ai_search',
  'company_crawl',
  'ats_board',
  'rss_xml_json',
  'aggregator_api',
  'government_feed',
  'direct_employer',
] as const;
export type OpportunitySourceType = (typeof OPPORTUNITY_SOURCE_TYPES)[number];

export const OPPORTUNITY_PROVIDER_KEYS = [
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
  'direct_employer',
] as const;
export type OpportunityProviderKey = (typeof OPPORTUNITY_PROVIDER_KEYS)[number];

export const SOURCE_PERMISSION_STATUSES = [
  'pending_review',
  'authorized',
  'paused',
  'revoked',
] as const;
export type SourcePermissionStatus = (typeof SOURCE_PERMISSION_STATUSES)[number];

export const SOURCE_ROBOTS_POLICIES = [
  'respect_strict',
  'api_authorized',
  'feed_public',
] as const;
export type SourceRobotsPolicy = (typeof SOURCE_ROBOTS_POLICIES)[number];

export const SOURCE_HEALTH_STATUSES = [
  'healthy',
  'degraded',
  'failing',
  'unknown',
] as const;
export type SourceHealthStatus = (typeof SOURCE_HEALTH_STATUSES)[number];

export const DISCOVERY_JOB_TYPES = [
  'source_sync',
  'crawl_url',
  'ai_classify',
  'expire_sweep',
  'dedupe_sweep',
  'ai_search_discovery',
] as const;
export type DiscoveryJobType = (typeof DISCOVERY_JOB_TYPES)[number];

export type DiscoveryJobStatus =
  | 'queued'
  | 'running'
  | 'succeeded'
  | 'failed'
  | 'dead_letter'
  | 'cancelled';

export interface OpportunitySourceRecord {
  id: string;
  name: string;
  domain: string;
  sourceType: OpportunitySourceType;
  providerKey: OpportunityProviderKey;
  permissionStatus: SourcePermissionStatus;
  licensingConditions: string;
  robotsPolicy: SourceRobotsPolicy;
  allowPlaywright: boolean;
  syncFrequencyMinutes: number;
  rateLimitRpm: number;
  lastSuccessfulFetchAt: string | null;
  lastAttemptAt: string | null;
  healthStatus: SourceHealthStatus;
  consecutiveFailures: number;
  lastErrorMessage: string | null;
  configJson: Record<string, unknown>;
  enabled: boolean;
  createdByUserId: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface CreateOpportunitySourcePayload {
  name: string;
  domain: string;
  sourceType: OpportunitySourceType;
  providerKey: OpportunityProviderKey;
  permissionStatus?: SourcePermissionStatus;
  licensingConditions?: string;
  robotsPolicy?: SourceRobotsPolicy;
  allowPlaywright?: boolean;
  syncFrequencyMinutes?: number;
  rateLimitRpm?: number;
  configJson?: Record<string, unknown>;
  enabled?: boolean;
}

export interface UpdateOpportunitySourcePayload {
  name?: string;
  domain?: string;
  permissionStatus?: SourcePermissionStatus;
  licensingConditions?: string;
  robotsPolicy?: SourceRobotsPolicy;
  allowPlaywright?: boolean;
  syncFrequencyMinutes?: number;
  rateLimitRpm?: number;
  configJson?: Record<string, unknown>;
  enabled?: boolean;
}

export interface DiscoveryJobRecord {
  id: string;
  jobType: DiscoveryJobType;
  sourceId: string | null;
  payloadJson: Record<string, unknown>;
  status: DiscoveryJobStatus;
  attempts: number;
  maxAttempts: number;
  nextRunAt: string;
  lockedBy: string | null;
  startedAt: string | null;
  completedAt: string | null;
  durationMs: number | null;
  lastError: string | null;
  createdAt: string;
}

export interface DiscoveryQueueStats {
  queued: number;
  running: number;
  succeeded: number;
  failed: number;
  deadLetter: number;
  activeOpportunities: number;
  duplicateOpportunities: number;
  expiredOpportunities: number;
  unclassifiedOpportunities: number;
}

export interface AiUsageCostSummary {
  windowDays: number;
  totalRequests: number;
  totalInputTokens: number;
  totalOutputTokens: number;
  totalEstimatedCostUsd: number;
  byProvider: Array<{
    provider: string;
    operation: string;
    requests: number;
    inputTokens: number;
    outputTokens: number;
    estimatedCostUsd: number;
  }>;
}

export function fetchAdminDiscoveryOverview(
  windowDays = 30,
): Promise<{ stats: DiscoveryQueueStats; aiCosts: AiUsageCostSummary }> {
  return apiRequest<{ stats: DiscoveryQueueStats; aiCosts: AiUsageCostSummary }>(
    `/api/admin/balatalent/discovery/overview?windowDays=${encodeURIComponent(String(windowDays))}`,
  );
}

export function fetchAdminDiscoverySources(filters?: {
  sourceType?: OpportunitySourceType;
  permissionStatus?: SourcePermissionStatus;
  enabledOnly?: boolean;
}): Promise<{ sources: OpportunitySourceRecord[] }> {
  const params = new URLSearchParams();
  if (filters?.sourceType) params.set('sourceType', filters.sourceType);
  if (filters?.permissionStatus) params.set('permissionStatus', filters.permissionStatus);
  if (filters?.enabledOnly) params.set('enabledOnly', 'true');
  const qs = params.toString();
  return apiRequest<{ sources: OpportunitySourceRecord[] }>(
    `/api/admin/balatalent/discovery/sources${qs ? `?${qs}` : ''}`,
  );
}

export function createAdminDiscoverySource(
  payload: CreateOpportunitySourcePayload,
): Promise<{ source: OpportunitySourceRecord }> {
  return apiRequest<{ source: OpportunitySourceRecord }>(
    '/api/admin/balatalent/discovery/sources',
    {
      method: 'POST',
      body: JSON.stringify(payload),
    },
  );
}

export function updateAdminDiscoverySource(
  sourceId: string,
  payload: UpdateOpportunitySourcePayload,
): Promise<{ source: OpportunitySourceRecord }> {
  return apiRequest<{ source: OpportunitySourceRecord }>(
    `/api/admin/balatalent/discovery/sources/${encodeURIComponent(sourceId)}`,
    {
      method: 'PATCH',
      body: JSON.stringify(payload),
    },
  );
}

export function archiveAdminDiscoverySource(
  sourceId: string,
): Promise<{ archived: boolean }> {
  return apiRequest<{ archived: boolean }>(
    `/api/admin/balatalent/discovery/sources/${encodeURIComponent(sourceId)}/archive`,
    {
      method: 'POST',
    },
  );
}

export function fetchAdminDiscoveryJobs(
  limit = 40,
): Promise<{ jobs: DiscoveryJobRecord[] }> {
  return apiRequest<{ jobs: DiscoveryJobRecord[] }>(
    `/api/admin/balatalent/discovery/jobs?limit=${encodeURIComponent(String(limit))}`,
  );
}

export function enqueueAdminDiscoveryJob(payload: {
  jobType: DiscoveryJobType;
  sourceId?: string | null;
  payloadJson?: Record<string, unknown>;
  maxAttempts?: number;
}): Promise<{ job: DiscoveryJobRecord }> {
  return apiRequest<{ job: DiscoveryJobRecord }>(
    '/api/admin/balatalent/discovery/jobs',
    {
      method: 'POST',
      body: JSON.stringify(payload),
    },
  );
}

export function retryAdminDiscoveryJob(
  jobId: string,
): Promise<{ job: DiscoveryJobRecord }> {
  return apiRequest<{ job: DiscoveryJobRecord }>(
    `/api/admin/balatalent/discovery/jobs/${encodeURIComponent(jobId)}/retry`,
    {
      method: 'POST',
    },
  );
}

export function enqueueAdminDueSourceSyncs(): Promise<{ enqueuedCount: number }> {
  return apiRequest<{ enqueuedCount: number }>(
    '/api/admin/balatalent/discovery/enqueue-due',
    {
      method: 'POST',
    },
  );
}

export function runAdminDiscoveryDedupeSweep(): Promise<{
  scanned: number;
  duplicatesMarked: number;
}> {
  return apiRequest<{ scanned: number; duplicatesMarked: number }>(
    '/api/admin/balatalent/discovery/maintenance/dedupe',
    {
      method: 'POST',
    },
  );
}

export function runAdminDiscoveryExpireSweep(
  staleDays = 45,
): Promise<{ expiredCount: number }> {
  return apiRequest<{ expiredCount: number }>(
    '/api/admin/balatalent/discovery/maintenance/expire',
    {
      method: 'POST',
      body: JSON.stringify({ staleDays }),
    },
  );
}
