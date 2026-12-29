import express, { type NextFunction, type Request, type RequestHandler, type Response } from 'express';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import { auditActor } from '../audit.js';
import { type AuthenticatedRequest, requireAuth, requireRoles, requireSuperAdmin } from '../auth.js';
import {
  addModuleToAuthoredPath,
  AuthoringError,
  type AuthoringScope,
  createAuthoredLearningPath,
  createSkill,
  listActiveSkills,
  listAuthoredLearningPaths,
  transitionAuthoredLearningPathStatus,
  updateAuthoredLearningPath,
  updateAuthoredModule,
} from './authoringService.js';
import {
  addTestCaseToAuthoredChallenge,
  CodingResourceError,
  createAuthoredCodingChallenge,
  getPublishedCodingChallengeDetail,
  listAuthoredCodingChallenges,
  listLearnerCodeSubmissions,
  listPublishedCodingChallenges,
  submitPracticeCode,
  transitionAuthoredCodingChallengeStatus,
  updateAuthoredCodingChallenge,
} from './codingService.js';
import {
  enrollInLearningPath,
  getLearningPathDetail,
  LearningResourceError,
  listLearnerEnrollments,
  listPublishedLearningPaths,
  recordModuleProgress,
} from './learningService.js';
import { AiUnavailableError } from './aiClient.js';
import {
  archiveMentorSession,
  createMentorSession,
  getMentorSessionDetail,
  getMentorStatus,
  listMentorSessions,
  MentorResourceError,
  sendMentorMessage,
} from './mentorService.js';
import {
  createManagedJobPosting,
  getPublishedJobPostingDetail,
  JobsBoardError,
  listLearnerJobApplications,
  listManagedJobPostings,
  listPostingApplications,
  listPublishedJobPostings,
  reviewPostingApplication,
  submitJobApplication,
  transitionManagedJobPostingStatus,
  updateManagedJobPosting,
  withdrawJobApplication,
} from './jobsBoardService.js';
import {
  AssessmentBridgeError,
  claimSkillVerificationFromAttempt,
  createManagedSkillAssessment,
  listLearnerSkillVerifications,
  listManagedSkillAssessments,
  listPublishedSkillAssessments,
  transitionManagedSkillAssessmentStatus,
  updateManagedSkillAssessment,
} from './assessmentBridgeService.js';
import {
  archivePortfolioProject,
  createCredentialToken,
  createPortfolioProject,
  listLearnerCredentialTokens,
  listLearnerPortfolioProjects,
  PortfolioError,
  revokeCredentialToken,
  updatePortfolioProject,
  verifyPublicCredentialByCode,
} from './portfolioService.js';
import {
  formatLearnerAnalyticsExportJson,
  formatReadinessOverviewCsv,
  getLearnerAnalyticsSummary,
  getReadinessAnalyticsOverview,
} from './analyticsService.js';
import {
  createBroadcastDraft,
  getUnreadNotificationSummary,
  getUserNotificationPreferences,
  listBroadcastDrafts,
  listUserNotifications,
  markAllNotificationsRead,
  markNotificationRead,
  NotificationError,
  transitionBroadcastDraftStatus,
  tryCreateNotification,
  updateUserNotificationPreferences,
} from './notificationsService.js';
import {
  archiveInterviewSession,
  completeInterviewSession,
  completeInterviewSessionSchema,
  createInterviewSession,
  createInterviewSessionSchema,
  getLearnerResumeExportJson,
  getOrCreateLearnerResume,
  listInterviewSessions,
  ResumeInterviewError,
  upsertLearnerResume,
  upsertResumeSchema,
} from './resumeInterviewService.js';
import {
  PlacementDriveError,
  bookInterviewSlot,
  cancelLearnerInterviewSlot,
  createInterviewSlot,
  createInterviewSlotSchema,
  createPlacementDrive,
  createPlacementDriveSchema,
  listDriveSlotsForLearner,
  listPlacementDrivesForStaff,
  listPublishedDrivesForLearner,
  updateDriveStatusSchema,
  updatePlacementDriveStatus,
} from './placementDrivesService.js';
import {
  archiveLearnerTask,
  createLearnerTask,
  createLearnerTaskSchema,
  LearnerTaskError,
  listLearnerTasks,
  updateLearnerTask,
  updateLearnerTaskSchema,
} from './learnerTasksService.js';
import {
  getOrCreateCandidateOnboarding,
  OnboardingError,
  saveCandidateOnboarding,
  saveCandidateOnboardingSchema,
} from './onboardingService.js';
import {
  archiveCandidateSkill,
  listCandidateSkills,
  SkillProfileError,
  upsertCandidateSkills,
  upsertCandidateSkillsSchema,
} from './skillProfileService.js';
import {
  CareerRecommendationError,
  decideCareerRoleRecommendation,
  decideCareerRoleSchema,
  generateCareerRoleRecommendations,
  listCareerRoleRecommendations,
} from './careerRecommendationService.js';
import {
  archiveResumeFile,
  listResumeFiles,
  ResumeVaultError,
  setActiveResumeFile,
  streamResumeFileContent,
  uploadResumeFile,
} from './resumeVaultService.js';
import {
  parseResumeFileWithAi,
  ResumeParserError,
} from './resumeParserService.js';
import {
  getLinkedInImportStatus,
  importLinkedInProfile,
  LinkedInImportError,
  linkedInImportRequestSchema,
} from './linkedinImportService.js';
import {
  getOpportunityProvidersStatus,
  listRecentSyncRuns,
  syncExternalOpportunities,
  syncOpportunitiesSchema,
} from './opportunitySyncService.js';
import {
  archiveOpportunitySource,
  createOpportunitySource,
  createOpportunitySourceSchema,
  getAiUsageCostSummary,
  listOpportunitySources,
  OPPORTUNITY_SOURCE_TYPES,
  SOURCE_PERMISSION_STATUSES,
  updateOpportunitySource,
  updateOpportunitySourceSchema,
  type OpportunitySourceType,
  type SourcePermissionStatus,
} from './sourceRegistryService.js';
import {
  DISCOVERY_JOB_TYPES,
  enqueueDiscoveryJob,
  enqueueDueSourceSyncs,
  getDiscoveryQueueStats,
  listDiscoveryJobs,
  retryDiscoveryJob,
  runCrossSourceDedupeSweep,
  runExpiredListingsSweep,
} from './discoveryWorkerService.js';
import {
  archiveOpportunityBookmark,
  BOOKMARK_STAGES,
  type BookmarkStage,
  getPersonalizedOpportunitiesFeed,
  listCandidateBookmarks,
  MatchingError,
  opportunityFeedQuerySchema,
  upsertBookmarkSchema,
  upsertOpportunityBookmark,
} from './matchingService.js';
import {
  discoverAdultOptedInTalent,
  getRecruiterProfileForUser,
  listRecruiterProfilesForAdmin,
  RecruiterServiceError,
  reviewRecruiterProfile,
  reviewRecruiterProfileSchema,
  talentDiscoveryQuerySchema,
  upsertRecruiterProfile,
  upsertRecruiterProfileSchema,
} from './recruiterService.js';
import {
  getOrCreateBalaTalentProfile,
  listBalaTalentConsents,
  recordBalaTalentConsent,
  updateBalaTalentProfile,
} from './profileService.js';
import {
  createChallengeTestCaseSchema,
  createCodeSubmissionSchema,
  createCodingChallengeSchema,
  createCredentialTokenSchema,
  createJobPostingSchema,
  createLearningPathSchema,
  createMentorSessionSchema,
  createPathModuleSchema,
  createPortfolioProjectSchema,
  createSkillAssessmentSchema,
  createSkillSchema,
  listCodingChallengesQuerySchema,
  listJobPostingsQuerySchema,
  listLearningPathsQuerySchema,
  recordConsentSchema,
  reviewJobApplicationSchema,
  sendMentorMessageSchema,
  submitJobApplicationSchema,
  transitionChallengeStatusSchema,
  transitionJobPostingStatusSchema,
  transitionPathStatusSchema,
  transitionSkillAssessmentStatusSchema,
  updateCodingChallengeSchema,
  updateJobPostingSchema,
  updateLearningPathSchema,
  updateModuleProgressSchema,
  updatePathModuleSchema,
  updatePortfolioProjectSchema,
  updateProfileSchema,
  updateSkillAssessmentSchema,
} from './types.js';
import {
  evaluateCapabilities,
  requireAdultRecruitmentEligible,
  YouthSafetyViolationError,
} from './youthSafety.js';

function asyncRoute(handler: (request: AuthenticatedRequest, response: Response) => Promise<void>): RequestHandler {
  return (request: Request, response: Response, next: NextFunction) => {
    handler(request as AuthenticatedRequest, response).catch(next);
  };
}

function sendValidationError(response: Response, error: z.ZodError): void {
  response.status(400).json({
    error: 'Invalid request.',
    details: error.issues.map((issue) => ({ field: issue.path.join('.'), message: issue.message })),
  });
}

const resumeUploadLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 12,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: { error: 'Too many resume uploads. Please try again later.' },
});

const linkedInImportLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: { error: 'Too many LinkedIn import requests. Please try again later.' },
});

const opportunitySyncLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: { error: 'Too many opportunity sync requests. Please try again later.' },
});

export function createBalaTalentRouter(): express.Router {
  const router = express.Router();

  router.get(
    '/balatalent/me/profile',
    requireAuth,
    requireRoles('candidate'),
    asyncRoute(async (request, response) => {
      const user = request.user!;
      const profile = await getOrCreateBalaTalentProfile(user.id);
      response.json({
        profile,
        capabilities: evaluateCapabilities(profile),
      });
    }),
  );

  router.patch(
    '/balatalent/me/profile',
    requireAuth,
    requireRoles('candidate'),
    asyncRoute(async (request, response) => {
      const parsed = updateProfileSchema.safeParse(request.body);
      if (!parsed.success) {
        sendValidationError(response, parsed.error);
        return;
      }
      const user = request.user!;
      try {
        const profile = await updateBalaTalentProfile(user.id, parsed.data, auditActor(request));
        response.json({
          profile,
          capabilities: evaluateCapabilities(profile),
        });
      } catch (error) {
        if (error instanceof YouthSafetyViolationError) {
          response.status(error.status).json({ error: error.message, code: error.code });
          return;
        }
        throw error;
      }
    }),
  );

  router.get(
    '/balatalent/me/capabilities',
    requireAuth,
    requireRoles('candidate'),
    asyncRoute(async (request, response) => {
      const user = request.user!;
      const profile = await getOrCreateBalaTalentProfile(user.id);
      response.json({ capabilities: evaluateCapabilities(profile) });
    }),
  );

  router.get(
    '/balatalent/me/consents',
    requireAuth,
    requireRoles('candidate'),
    asyncRoute(async (request, response) => {
      const user = request.user!;
      const consents = await listBalaTalentConsents(user.id);
      response.json({ consents });
    }),
  );

  router.post(
    '/balatalent/me/consents',
    requireAuth,
    requireRoles('candidate'),
    asyncRoute(async (request, response) => {
      const parsed = recordConsentSchema.safeParse(request.body);
      if (!parsed.success) {
        sendValidationError(response, parsed.error);
        return;
      }
      const user = request.user!;
      const consent = await recordBalaTalentConsent(user.id, parsed.data, auditActor(request), user.id);
      response.status(201).json({ consent });
    }),
  );

  // Phase 006: Learning Paths & Skill Graph (always unlocked for all verified Student accounts).
  router.get(
    '/balatalent/learning/paths',
    requireAuth,
    requireRoles('candidate'),
    asyncRoute(async (request, response) => {
      const parsed = listLearningPathsQuerySchema.safeParse({
        track: typeof request.query.track === 'string' && request.query.track ? request.query.track : undefined,
        difficulty: typeof request.query.difficulty === 'string' && request.query.difficulty ? request.query.difficulty : undefined,
      });
      if (!parsed.success) {
        sendValidationError(response, parsed.error);
        return;
      }
      const paths = await listPublishedLearningPaths(request.user!.id, parsed.data);
      response.json({ paths });
    }),
  );

  router.get(
    '/balatalent/learning/paths/:pathId',
    requireAuth,
    requireRoles('candidate'),
    asyncRoute(async (request, response) => {
      try {
        const detail = await getLearningPathDetail(request.user!.id, String(request.params.pathId));
        response.json(detail);
      } catch (error) {
        if (error instanceof LearningResourceError) {
          response.status(error.status).json({ error: error.message, code: error.code });
          return;
        }
        throw error;
      }
    }),
  );

  router.get(
    '/balatalent/me/enrollments',
    requireAuth,
    requireRoles('candidate'),
    asyncRoute(async (request, response) => {
      const enrollments = await listLearnerEnrollments(request.user!.id);
      response.json({ enrollments });
    }),
  );

  router.post(
    '/balatalent/learning/paths/:pathId/enroll',
    requireAuth,
    requireRoles('candidate'),
    asyncRoute(async (request, response) => {
      try {
        const result = await enrollInLearningPath(
          request.user!.id,
          String(request.params.pathId),
          auditActor(request),
        );
        if (!result.alreadyEnrolled) {
          await tryCreateNotification({
            userId: request.user!.id,
            institutionId: result.enrollment.institutionId,
            category: 'learning',
            title: 'Enrolled in learning path',
            body: 'Your enrollment is active. Track module progress from the Learning Paths tab.',
            targetTab: 'learning',
          });
        }
        response.status(result.alreadyEnrolled ? 200 : 201).json(result);
      } catch (error) {
        if (error instanceof LearningResourceError) {
          response.status(error.status).json({ error: error.message, code: error.code });
          return;
        }
        throw error;
      }
    }),
  );

  router.put(
    '/balatalent/learning/paths/:pathId/modules/:moduleId/progress',
    requireAuth,
    requireRoles('candidate'),
    asyncRoute(async (request, response) => {
      const parsed = updateModuleProgressSchema.safeParse(request.body);
      if (!parsed.success) {
        sendValidationError(response, parsed.error);
        return;
      }
      try {
        const result = await recordModuleProgress(
          request.user!.id,
          String(request.params.pathId),
          String(request.params.moduleId),
          parsed.data,
          auditActor(request),
        );
        if (result.enrollment.status === 'completed') {
          await tryCreateNotification({
            userId: request.user!.id,
            institutionId: result.enrollment.institutionId,
            category: 'learning',
            title: 'Learning path completed',
            body: 'Congratulations! You completed all required modules in this learning path.',
            targetTab: 'learning',
          });
        }
        response.json(result);
      } catch (error) {
        if (error instanceof LearningResourceError) {
          response.status(error.status).json({ error: error.message, code: error.code });
          return;
        }
        throw error;
      }
    }),
  );

  // ---------------------------------------------------------------------------
  // Phase 008: Institution & Super Admin Learning Path Authoring / Publishing
  // ---------------------------------------------------------------------------
  const handleAuthoringError = (response: Response, error: unknown): boolean => {
    if (error instanceof AuthoringError) {
      response.status(error.status).json({ error: error.message, code: error.code });
      return true;
    }
    return false;
  };

  const centerScope = (request: AuthenticatedRequest): AuthoringScope => ({
    kind: 'institution',
    institutionId: request.user!.id,
  });
  const platformScope = (): AuthoringScope => ({ kind: 'platform' });

  // Institution (center role, institution surface — tenant-scoped to institution_id)
  router.get(
    '/center/balatalent/skills',
    requireAuth,
    requireRoles('center'),
    asyncRoute(async (_request, response) => {
      const skills = await listActiveSkills();
      response.json({ skills });
    }),
  );

  router.get(
    '/center/balatalent/learning/paths',
    requireAuth,
    requireRoles('center'),
    asyncRoute(async (request, response) => {
      const paths = await listAuthoredLearningPaths(centerScope(request));
      response.json({ paths });
    }),
  );

  router.post(
    '/center/balatalent/learning/paths',
    requireAuth,
    requireRoles('center'),
    asyncRoute(async (request, response) => {
      const parsed = createLearningPathSchema.safeParse(request.body);
      if (!parsed.success) {
        sendValidationError(response, parsed.error);
        return;
      }
      try {
        const path = await createAuthoredLearningPath(centerScope(request), parsed.data, auditActor(request));
        response.status(201).json({ path });
      } catch (error) {
        if (!handleAuthoringError(response, error)) throw error;
      }
    }),
  );

  router.patch(
    '/center/balatalent/learning/paths/:pathId',
    requireAuth,
    requireRoles('center'),
    asyncRoute(async (request, response) => {
      const parsed = updateLearningPathSchema.safeParse(request.body);
      if (!parsed.success) {
        sendValidationError(response, parsed.error);
        return;
      }
      try {
        const path = await updateAuthoredLearningPath(
          centerScope(request),
          String(request.params.pathId),
          parsed.data,
          auditActor(request),
        );
        response.json({ path });
      } catch (error) {
        if (!handleAuthoringError(response, error)) throw error;
      }
    }),
  );

  router.post(
    '/center/balatalent/learning/paths/:pathId/status',
    requireAuth,
    requireRoles('center'),
    asyncRoute(async (request, response) => {
      const parsed = transitionPathStatusSchema.safeParse(request.body);
      if (!parsed.success) {
        sendValidationError(response, parsed.error);
        return;
      }
      try {
        const path = await transitionAuthoredLearningPathStatus(
          centerScope(request),
          String(request.params.pathId),
          parsed.data.status,
          auditActor(request),
        );
        response.json({ path });
      } catch (error) {
        if (!handleAuthoringError(response, error)) throw error;
      }
    }),
  );

  router.post(
    '/center/balatalent/learning/paths/:pathId/modules',
    requireAuth,
    requireRoles('center'),
    asyncRoute(async (request, response) => {
      const parsed = createPathModuleSchema.safeParse(request.body);
      if (!parsed.success) {
        sendValidationError(response, parsed.error);
        return;
      }
      try {
        const module = await addModuleToAuthoredPath(
          centerScope(request),
          String(request.params.pathId),
          parsed.data,
          auditActor(request),
        );
        response.status(201).json({ module });
      } catch (error) {
        if (!handleAuthoringError(response, error)) throw error;
      }
    }),
  );

  router.patch(
    '/center/balatalent/learning/paths/:pathId/modules/:moduleId',
    requireAuth,
    requireRoles('center'),
    asyncRoute(async (request, response) => {
      const parsed = updatePathModuleSchema.safeParse(request.body);
      if (!parsed.success) {
        sendValidationError(response, parsed.error);
        return;
      }
      try {
        const result = await updateAuthoredModule(
          centerScope(request),
          String(request.params.pathId),
          String(request.params.moduleId),
          parsed.data,
          auditActor(request),
        );
        response.json(result);
      } catch (error) {
        if (!handleAuthoringError(response, error)) throw error;
      }
    }),
  );

  // Super Admin (admin surface — global skills & platform-wide learning paths)
  router.get(
    '/admin/balatalent/skills',
    requireAuth,
    requireRoles('official'),
    requireSuperAdmin,
    asyncRoute(async (_request, response) => {
      const skills = await listActiveSkills();
      response.json({ skills });
    }),
  );

  router.post(
    '/admin/balatalent/skills',
    requireAuth,
    requireRoles('official'),
    requireSuperAdmin,
    asyncRoute(async (request, response) => {
      const parsed = createSkillSchema.safeParse(request.body);
      if (!parsed.success) {
        sendValidationError(response, parsed.error);
        return;
      }
      try {
        const skill = await createSkill(parsed.data, auditActor(request));
        response.status(201).json({ skill });
      } catch (error) {
        if (!handleAuthoringError(response, error)) throw error;
      }
    }),
  );

  router.get(
    '/admin/balatalent/learning/paths',
    requireAuth,
    requireRoles('official'),
    requireSuperAdmin,
    asyncRoute(async (_request, response) => {
      const paths = await listAuthoredLearningPaths(platformScope());
      response.json({ paths });
    }),
  );

  router.post(
    '/admin/balatalent/learning/paths',
    requireAuth,
    requireRoles('official'),
    requireSuperAdmin,
    asyncRoute(async (request, response) => {
      const parsed = createLearningPathSchema.safeParse(request.body);
      if (!parsed.success) {
        sendValidationError(response, parsed.error);
        return;
      }
      try {
        const path = await createAuthoredLearningPath(platformScope(), parsed.data, auditActor(request));
        response.status(201).json({ path });
      } catch (error) {
        if (!handleAuthoringError(response, error)) throw error;
      }
    }),
  );

  router.patch(
    '/admin/balatalent/learning/paths/:pathId',
    requireAuth,
    requireRoles('official'),
    requireSuperAdmin,
    asyncRoute(async (request, response) => {
      const parsed = updateLearningPathSchema.safeParse(request.body);
      if (!parsed.success) {
        sendValidationError(response, parsed.error);
        return;
      }
      try {
        const path = await updateAuthoredLearningPath(
          platformScope(),
          String(request.params.pathId),
          parsed.data,
          auditActor(request),
        );
        response.json({ path });
      } catch (error) {
        if (!handleAuthoringError(response, error)) throw error;
      }
    }),
  );

  router.post(
    '/admin/balatalent/learning/paths/:pathId/status',
    requireAuth,
    requireRoles('official'),
    requireSuperAdmin,
    asyncRoute(async (request, response) => {
      const parsed = transitionPathStatusSchema.safeParse(request.body);
      if (!parsed.success) {
        sendValidationError(response, parsed.error);
        return;
      }
      try {
        const path = await transitionAuthoredLearningPathStatus(
          platformScope(),
          String(request.params.pathId),
          parsed.data.status,
          auditActor(request),
        );
        response.json({ path });
      } catch (error) {
        if (!handleAuthoringError(response, error)) throw error;
      }
    }),
  );

  router.post(
    '/admin/balatalent/learning/paths/:pathId/modules',
    requireAuth,
    requireRoles('official'),
    requireSuperAdmin,
    asyncRoute(async (request, response) => {
      const parsed = createPathModuleSchema.safeParse(request.body);
      if (!parsed.success) {
        sendValidationError(response, parsed.error);
        return;
      }
      try {
        const module = await addModuleToAuthoredPath(
          platformScope(),
          String(request.params.pathId),
          parsed.data,
          auditActor(request),
        );
        response.status(201).json({ module });
      } catch (error) {
        if (!handleAuthoringError(response, error)) throw error;
      }
    }),
  );

  router.patch(
    '/admin/balatalent/learning/paths/:pathId/modules/:moduleId',
    requireAuth,
    requireRoles('official'),
    requireSuperAdmin,
    asyncRoute(async (request, response) => {
      const parsed = updatePathModuleSchema.safeParse(request.body);
      if (!parsed.success) {
        sendValidationError(response, parsed.error);
        return;
      }
      try {
        const result = await updateAuthoredModule(
          platformScope(),
          String(request.params.pathId),
          String(request.params.moduleId),
          parsed.data,
          auditActor(request),
        );
        response.json(result);
      } catch (error) {
        if (!handleAuthoringError(response, error)) throw error;
      }
    }),
  );

  // ---------------------------------------------------------------------------
  // Phase 009: Coding Challenge Bank & Practice Submissions Foundation
  // ---------------------------------------------------------------------------
  const handleCodingError = (response: Response, error: unknown): boolean => {
    if (error instanceof CodingResourceError) {
      response.status(error.status).json({ error: error.message, code: error.code });
      return true;
    }
    return false;
  };

  // Learner (Exam surface — always unlocked regardless of age_band)
  router.get(
    '/balatalent/coding/challenges',
    requireAuth,
    requireRoles('candidate'),
    asyncRoute(async (request, response) => {
      const parsed = listCodingChallengesQuerySchema.safeParse({
        difficulty: typeof request.query.difficulty === 'string' && request.query.difficulty ? request.query.difficulty : undefined,
        language: typeof request.query.language === 'string' && request.query.language ? request.query.language : undefined,
      });
      if (!parsed.success) {
        sendValidationError(response, parsed.error);
        return;
      }
      const challenges = await listPublishedCodingChallenges(request.user!.id, parsed.data);
      response.json({ challenges });
    }),
  );

  router.get(
    '/balatalent/coding/challenges/:challengeId',
    requireAuth,
    requireRoles('candidate'),
    asyncRoute(async (request, response) => {
      try {
        const detail = await getPublishedCodingChallengeDetail(
          request.user!.id,
          String(request.params.challengeId),
        );
        response.json(detail);
      } catch (error) {
        if (!handleCodingError(response, error)) throw error;
      }
    }),
  );

  router.post(
    '/balatalent/coding/challenges/:challengeId/submissions',
    requireAuth,
    requireRoles('candidate'),
    asyncRoute(async (request, response) => {
      const parsed = createCodeSubmissionSchema.safeParse(request.body);
      if (!parsed.success) {
        sendValidationError(response, parsed.error);
        return;
      }
      try {
        const submission = await submitPracticeCode(
          request.user!.id,
          String(request.params.challengeId),
          parsed.data,
          auditActor(request),
        );
        await tryCreateNotification({
          userId: request.user!.id,
          institutionId: submission.institutionId,
          category: 'coding',
          title: 'Code submission queued',
          body: `Your ${submission.language} practice submission is queued for evaluation.`,
          targetTab: 'coding',
        });
        response.status(201).json({ submission });
      } catch (error) {
        if (!handleCodingError(response, error)) throw error;
      }
    }),
  );

  router.get(
    '/balatalent/me/code-submissions',
    requireAuth,
    requireRoles('candidate'),
    asyncRoute(async (request, response) => {
      const challengeId = typeof request.query.challengeId === 'string' && request.query.challengeId
        ? request.query.challengeId
        : undefined;
      const submissions = await listLearnerCodeSubmissions(request.user!.id, challengeId);
      response.json({ submissions });
    }),
  );

  // Institution (center role, institution surface — tenant-scoped)
  router.get(
    '/center/balatalent/coding/challenges',
    requireAuth,
    requireRoles('center'),
    asyncRoute(async (request, response) => {
      const challenges = await listAuthoredCodingChallenges(centerScope(request));
      response.json({ challenges });
    }),
  );

  router.post(
    '/center/balatalent/coding/challenges',
    requireAuth,
    requireRoles('center'),
    asyncRoute(async (request, response) => {
      const parsed = createCodingChallengeSchema.safeParse(request.body);
      if (!parsed.success) {
        sendValidationError(response, parsed.error);
        return;
      }
      try {
        const challenge = await createAuthoredCodingChallenge(
          centerScope(request),
          parsed.data,
          auditActor(request),
        );
        response.status(201).json({ challenge });
      } catch (error) {
        if (!handleCodingError(response, error)) throw error;
      }
    }),
  );

  router.patch(
    '/center/balatalent/coding/challenges/:challengeId',
    requireAuth,
    requireRoles('center'),
    asyncRoute(async (request, response) => {
      const parsed = updateCodingChallengeSchema.safeParse(request.body);
      if (!parsed.success) {
        sendValidationError(response, parsed.error);
        return;
      }
      try {
        const challenge = await updateAuthoredCodingChallenge(
          centerScope(request),
          String(request.params.challengeId),
          parsed.data,
          auditActor(request),
        );
        response.json({ challenge });
      } catch (error) {
        if (!handleCodingError(response, error)) throw error;
      }
    }),
  );

  router.post(
    '/center/balatalent/coding/challenges/:challengeId/status',
    requireAuth,
    requireRoles('center'),
    asyncRoute(async (request, response) => {
      const parsed = transitionChallengeStatusSchema.safeParse(request.body);
      if (!parsed.success) {
        sendValidationError(response, parsed.error);
        return;
      }
      try {
        const challenge = await transitionAuthoredCodingChallengeStatus(
          centerScope(request),
          String(request.params.challengeId),
          parsed.data.status,
          auditActor(request),
        );
        response.json({ challenge });
      } catch (error) {
        if (!handleCodingError(response, error)) throw error;
      }
    }),
  );

  router.post(
    '/center/balatalent/coding/challenges/:challengeId/test-cases',
    requireAuth,
    requireRoles('center'),
    asyncRoute(async (request, response) => {
      const parsed = createChallengeTestCaseSchema.safeParse(request.body);
      if (!parsed.success) {
        sendValidationError(response, parsed.error);
        return;
      }
      try {
        const testCase = await addTestCaseToAuthoredChallenge(
          centerScope(request),
          String(request.params.challengeId),
          parsed.data,
          auditActor(request),
        );
        response.status(201).json({ testCase });
      } catch (error) {
        if (!handleCodingError(response, error)) throw error;
      }
    }),
  );

  // Super Admin (admin surface — platform-wide coding challenge bank)
  router.get(
    '/admin/balatalent/coding/challenges',
    requireAuth,
    requireRoles('official'),
    requireSuperAdmin,
    asyncRoute(async (_request, response) => {
      const challenges = await listAuthoredCodingChallenges(platformScope());
      response.json({ challenges });
    }),
  );

  router.post(
    '/admin/balatalent/coding/challenges',
    requireAuth,
    requireRoles('official'),
    requireSuperAdmin,
    asyncRoute(async (request, response) => {
      const parsed = createCodingChallengeSchema.safeParse(request.body);
      if (!parsed.success) {
        sendValidationError(response, parsed.error);
        return;
      }
      try {
        const challenge = await createAuthoredCodingChallenge(
          platformScope(),
          parsed.data,
          auditActor(request),
        );
        response.status(201).json({ challenge });
      } catch (error) {
        if (!handleCodingError(response, error)) throw error;
      }
    }),
  );

  router.patch(
    '/admin/balatalent/coding/challenges/:challengeId',
    requireAuth,
    requireRoles('official'),
    requireSuperAdmin,
    asyncRoute(async (request, response) => {
      const parsed = updateCodingChallengeSchema.safeParse(request.body);
      if (!parsed.success) {
        sendValidationError(response, parsed.error);
        return;
      }
      try {
        const challenge = await updateAuthoredCodingChallenge(
          platformScope(),
          String(request.params.challengeId),
          parsed.data,
          auditActor(request),
        );
        response.json({ challenge });
      } catch (error) {
        if (!handleCodingError(response, error)) throw error;
      }
    }),
  );

  router.post(
    '/admin/balatalent/coding/challenges/:challengeId/status',
    requireAuth,
    requireRoles('official'),
    requireSuperAdmin,
    asyncRoute(async (request, response) => {
      const parsed = transitionChallengeStatusSchema.safeParse(request.body);
      if (!parsed.success) {
        sendValidationError(response, parsed.error);
        return;
      }
      try {
        const challenge = await transitionAuthoredCodingChallengeStatus(
          platformScope(),
          String(request.params.challengeId),
          parsed.data.status,
          auditActor(request),
        );
        response.json({ challenge });
      } catch (error) {
        if (!handleCodingError(response, error)) throw error;
      }
    }),
  );

  router.post(
    '/admin/balatalent/coding/challenges/:challengeId/test-cases',
    requireAuth,
    requireRoles('official'),
    requireSuperAdmin,
    asyncRoute(async (request, response) => {
      const parsed = createChallengeTestCaseSchema.safeParse(request.body);
      if (!parsed.success) {
        sendValidationError(response, parsed.error);
        return;
      }
      try {
        const testCase = await addTestCaseToAuthoredChallenge(
          platformScope(),
          String(request.params.challengeId),
          parsed.data,
          auditActor(request),
        );
        response.status(201).json({ testCase });
      } catch (error) {
        if (!handleCodingError(response, error)) throw error;
      }
    }),
  );

  // ---------------------------------------------------------------------------
  // Phase 012: AI Career Mentor & Study Coach Foundation (Exam surface, ADR-004)
  // ---------------------------------------------------------------------------
  const handleMentorError = (response: Response, error: unknown): boolean => {
    if (error instanceof MentorResourceError) {
      response.status(error.status).json({ error: error.message, code: error.code });
      return true;
    }
    if (error instanceof AiUnavailableError) {
      response.status(error.status).json({
        error: error.message,
        code: error.code,
        reason: error.reason,
        retryable: error.retryable,
      });
      return true;
    }
    return false;
  };

  router.get(
    '/balatalent/mentor/status',
    requireAuth,
    requireRoles('candidate'),
    asyncRoute(async (_request, response) => {
      response.json({ providerStatus: getMentorStatus() });
    }),
  );

  router.get(
    '/balatalent/mentor/sessions',
    requireAuth,
    requireRoles('candidate'),
    asyncRoute(async (request, response) => {
      const sessions = await listMentorSessions(request.user!.id);
      response.json({ sessions, providerStatus: getMentorStatus() });
    }),
  );

  router.post(
    '/balatalent/mentor/sessions',
    requireAuth,
    requireRoles('candidate'),
    asyncRoute(async (request, response) => {
      const parsed = createMentorSessionSchema.safeParse(request.body);
      if (!parsed.success) {
        sendValidationError(response, parsed.error);
        return;
      }
      const session = await createMentorSession(request.user!.id, parsed.data, auditActor(request));
      response.status(201).json({ session });
    }),
  );

  router.get(
    '/balatalent/mentor/sessions/:sessionId',
    requireAuth,
    requireRoles('candidate'),
    asyncRoute(async (request, response) => {
      try {
        const detail = await getMentorSessionDetail(
          request.user!.id,
          String(request.params.sessionId),
        );
        response.json(detail);
      } catch (error) {
        if (!handleMentorError(response, error)) throw error;
      }
    }),
  );

  router.post(
    '/balatalent/mentor/sessions/:sessionId/messages',
    requireAuth,
    requireRoles('candidate'),
    asyncRoute(async (request, response) => {
      const parsed = sendMentorMessageSchema.safeParse(request.body);
      if (!parsed.success) {
        sendValidationError(response, parsed.error);
        return;
      }
      try {
        const result = await sendMentorMessage(
          request.user!.id,
          String(request.params.sessionId),
          parsed.data,
          auditActor(request),
        );
        response.status(201).json(result);
      } catch (error) {
        if (!handleMentorError(response, error)) throw error;
      }
    }),
  );

  router.post(
    '/balatalent/mentor/sessions/:sessionId/archive',
    requireAuth,
    requireRoles('candidate'),
    asyncRoute(async (request, response) => {
      try {
        const session = await archiveMentorSession(
          request.user!.id,
          String(request.params.sessionId),
          auditActor(request),
        );
        response.json({ session });
      } catch (error) {
        if (!handleMentorError(response, error)) throw error;
      }
    }),
  );

  // ---------------------------------------------------------------------------
  // Phase 014: Adult-Only (18+) Job & Placement Board (ADR-002 & ADR-004)
  // ---------------------------------------------------------------------------
  const handleJobsBoardError = (response: Response, error: unknown): boolean => {
    if (error instanceof JobsBoardError) {
      response.status(error.status).json({ error: error.message, code: error.code });
      return true;
    }
    return false;
  };

  const requireAdultJobsAccess = (capability: string) =>
    requireAdultRecruitmentEligible(getOrCreateBalaTalentProfile, capability);

  // Adult Learner (Exam surface — strictly 18+ AND recruitment_enabled = true)
  router.get(
    '/balatalent/jobs',
    requireAuth,
    requireRoles('candidate'),
    requireAdultJobsAccess('job_board_browse'),
    asyncRoute(async (request, response) => {
      const rawIncludeExternal = typeof request.query.includeExternal === 'string'
        ? request.query.includeExternal.trim().toLowerCase()
        : undefined;
      const includeExternal = rawIncludeExternal === 'false' || rawIncludeExternal === '0'
        ? false
        : rawIncludeExternal === 'true' || rawIncludeExternal === '1'
          ? true
          : undefined;
      const parsed = listJobPostingsQuerySchema.safeParse({
        jobType: typeof request.query.jobType === 'string' && request.query.jobType ? request.query.jobType : undefined,
        workMode: typeof request.query.workMode === 'string' && request.query.workMode ? request.query.workMode : undefined,
        q: typeof request.query.q === 'string' && request.query.q.trim() ? request.query.q.trim() : undefined,
        location: typeof request.query.location === 'string' && request.query.location.trim() ? request.query.location.trim() : undefined,
        includeExternal,
      });
      if (!parsed.success) {
        sendValidationError(response, parsed.error);
        return;
      }
      const result = await listPublishedJobPostings(request.user!.id, parsed.data);
      response.json(result);
    }),
  );

  router.get(
    '/balatalent/jobs/:postingId',
    requireAuth,
    requireRoles('candidate'),
    requireAdultJobsAccess('job_board_detail'),
    asyncRoute(async (request, response) => {
      try {
        const result = await getPublishedJobPostingDetail(
          request.user!.id,
          String(request.params.postingId),
        );
        response.json(result);
      } catch (error) {
        if (!handleJobsBoardError(response, error)) throw error;
      }
    }),
  );

  router.post(
    '/balatalent/jobs/:postingId/apply',
    requireAuth,
    requireRoles('candidate'),
    requireAdultJobsAccess('job_board_apply'),
    asyncRoute(async (request, response) => {
      const parsed = submitJobApplicationSchema.safeParse(request.body);
      if (!parsed.success) {
        sendValidationError(response, parsed.error);
        return;
      }
      try {
        const application = await submitJobApplication(
          request.user!.id,
          String(request.params.postingId),
          parsed.data,
          auditActor(request),
        );
        await tryCreateNotification({
          userId: request.user!.id,
          institutionId: application.institutionId,
          category: 'jobs',
          title: 'Job application submitted',
          body: 'Your application has been recorded and is awaiting review.',
          targetTab: 'jobs',
        });
        if (application.institutionId) {
          await tryCreateNotification({
            userId: application.institutionId,
            institutionId: application.institutionId,
            category: 'jobs',
            title: 'New job application received',
            body: 'An eligible learner submitted an application to one of your job postings.',
            targetTab: 'jobs',
          });
        }
        response.status(201).json({ application });
      } catch (error) {
        if (!handleJobsBoardError(response, error)) throw error;
      }
    }),
  );

  router.get(
    '/balatalent/me/job-applications',
    requireAuth,
    requireRoles('candidate'),
    requireAdultJobsAccess('job_applications_list'),
    asyncRoute(async (request, response) => {
      const applications = await listLearnerJobApplications(request.user!.id);
      response.json({ applications });
    }),
  );

  router.post(
    '/balatalent/me/job-applications/:applicationId/withdraw',
    requireAuth,
    requireRoles('candidate'),
    requireAdultJobsAccess('job_application_withdraw'),
    asyncRoute(async (request, response) => {
      try {
        const application = await withdrawJobApplication(
          request.user!.id,
          String(request.params.applicationId),
          auditActor(request),
        );
        response.json({ application });
      } catch (error) {
        if (!handleJobsBoardError(response, error)) throw error;
      }
    }),
  );

  // Institution Placement Cell (Institution surface, center role, tenant-scoped)
  router.get(
    '/center/balatalent/jobs',
    requireAuth,
    requireRoles('center'),
    asyncRoute(async (request, response) => {
      const postings = await listManagedJobPostings(centerScope(request));
      response.json({ postings });
    }),
  );

  router.post(
    '/center/balatalent/jobs',
    requireAuth,
    requireRoles('center'),
    asyncRoute(async (request, response) => {
      const parsed = createJobPostingSchema.safeParse(request.body);
      if (!parsed.success) {
        sendValidationError(response, parsed.error);
        return;
      }
      try {
        const posting = await createManagedJobPosting(
          centerScope(request),
          parsed.data,
          request.user!.id,
          auditActor(request),
        );
        response.status(201).json({ posting });
      } catch (error) {
        if (!handleJobsBoardError(response, error)) throw error;
      }
    }),
  );

  router.patch(
    '/center/balatalent/jobs/:postingId',
    requireAuth,
    requireRoles('center'),
    asyncRoute(async (request, response) => {
      const parsed = updateJobPostingSchema.safeParse(request.body);
      if (!parsed.success) {
        sendValidationError(response, parsed.error);
        return;
      }
      try {
        const posting = await updateManagedJobPosting(
          centerScope(request),
          String(request.params.postingId),
          parsed.data,
          auditActor(request),
        );
        response.json({ posting });
      } catch (error) {
        if (!handleJobsBoardError(response, error)) throw error;
      }
    }),
  );

  router.post(
    '/center/balatalent/jobs/:postingId/status',
    requireAuth,
    requireRoles('center'),
    asyncRoute(async (request, response) => {
      const parsed = transitionJobPostingStatusSchema.safeParse(request.body);
      if (!parsed.success) {
        sendValidationError(response, parsed.error);
        return;
      }
      try {
        const posting = await transitionManagedJobPostingStatus(
          centerScope(request),
          String(request.params.postingId),
          parsed.data.status,
          auditActor(request),
        );
        response.json({ posting });
      } catch (error) {
        if (!handleJobsBoardError(response, error)) throw error;
      }
    }),
  );

  router.get(
    '/center/balatalent/jobs/:postingId/applications',
    requireAuth,
    requireRoles('center'),
    asyncRoute(async (request, response) => {
      try {
        const applications = await listPostingApplications(
          centerScope(request),
          String(request.params.postingId),
        );
        response.json({ applications });
      } catch (error) {
        if (!handleJobsBoardError(response, error)) throw error;
      }
    }),
  );

  router.post(
    '/center/balatalent/jobs/:postingId/applications/:applicationId/review',
    requireAuth,
    requireRoles('center'),
    asyncRoute(async (request, response) => {
      const parsed = reviewJobApplicationSchema.safeParse(request.body);
      if (!parsed.success) {
        sendValidationError(response, parsed.error);
        return;
      }
      try {
        const application = await reviewPostingApplication(
          centerScope(request),
          String(request.params.postingId),
          String(request.params.applicationId),
          parsed.data,
          request.user!.id,
          auditActor(request),
        );
        await tryCreateNotification({
          userId: application.userId,
          institutionId: application.institutionId,
          category: 'jobs',
          title: 'Application status updated',
          body: `Your job application is now marked as ${application.status.replace(/_/g, ' ')}.`,
          targetTab: 'jobs',
        });
        response.json({ application });
      } catch (error) {
        if (!handleJobsBoardError(response, error)) throw error;
      }
    }),
  );

  // Super Admin Platform Placement Board (Admin surface, requireSuperAdmin)
  router.get(
    '/admin/balatalent/jobs',
    requireAuth,
    requireRoles('official'),
    requireSuperAdmin,
    asyncRoute(async (_request, response) => {
      const postings = await listManagedJobPostings(platformScope());
      response.json({ postings });
    }),
  );

  router.post(
    '/admin/balatalent/jobs',
    requireAuth,
    requireRoles('official'),
    requireSuperAdmin,
    asyncRoute(async (request, response) => {
      const parsed = createJobPostingSchema.safeParse(request.body);
      if (!parsed.success) {
        sendValidationError(response, parsed.error);
        return;
      }
      try {
        const posting = await createManagedJobPosting(
          platformScope(),
          parsed.data,
          request.user!.id,
          auditActor(request),
        );
        response.status(201).json({ posting });
      } catch (error) {
        if (!handleJobsBoardError(response, error)) throw error;
      }
    }),
  );

  router.patch(
    '/admin/balatalent/jobs/:postingId',
    requireAuth,
    requireRoles('official'),
    requireSuperAdmin,
    asyncRoute(async (request, response) => {
      const parsed = updateJobPostingSchema.safeParse(request.body);
      if (!parsed.success) {
        sendValidationError(response, parsed.error);
        return;
      }
      try {
        const posting = await updateManagedJobPosting(
          platformScope(),
          String(request.params.postingId),
          parsed.data,
          auditActor(request),
        );
        response.json({ posting });
      } catch (error) {
        if (!handleJobsBoardError(response, error)) throw error;
      }
    }),
  );

  router.post(
    '/admin/balatalent/jobs/:postingId/status',
    requireAuth,
    requireRoles('official'),
    requireSuperAdmin,
    asyncRoute(async (request, response) => {
      const parsed = transitionJobPostingStatusSchema.safeParse(request.body);
      if (!parsed.success) {
        sendValidationError(response, parsed.error);
        return;
      }
      try {
        const posting = await transitionManagedJobPostingStatus(
          platformScope(),
          String(request.params.postingId),
          parsed.data.status,
          auditActor(request),
        );
        response.json({ posting });
      } catch (error) {
        if (!handleJobsBoardError(response, error)) throw error;
      }
    }),
  );

  router.get(
    '/admin/balatalent/jobs/:postingId/applications',
    requireAuth,
    requireRoles('official'),
    requireSuperAdmin,
    asyncRoute(async (request, response) => {
      try {
        const applications = await listPostingApplications(
          platformScope(),
          String(request.params.postingId),
        );
        response.json({ applications });
      } catch (error) {
        if (!handleJobsBoardError(response, error)) throw error;
      }
    }),
  );

  router.post(
    '/admin/balatalent/jobs/:postingId/applications/:applicationId/review',
    requireAuth,
    requireRoles('official'),
    requireSuperAdmin,
    asyncRoute(async (request, response) => {
      const parsed = reviewJobApplicationSchema.safeParse(request.body);
      if (!parsed.success) {
        sendValidationError(response, parsed.error);
        return;
      }
      try {
        const application = await reviewPostingApplication(
          platformScope(),
          String(request.params.postingId),
          String(request.params.applicationId),
          parsed.data,
          request.user!.id,
          auditActor(request),
        );
        await tryCreateNotification({
          userId: application.userId,
          institutionId: application.institutionId,
          category: 'jobs',
          title: 'Application status updated',
          body: `Your job application is now marked as ${application.status.replace(/_/g, ' ')}.`,
          targetTab: 'jobs',
        });
        response.json({ application });
      } catch (error) {
        if (!handleJobsBoardError(response, error)) throw error;
      }
    }),
  );

  // ---------------------------------------------------------------------------
  // Phase 016: CBT / MCQ Skill Assessment Bridge (Exam, Institution & Admin)
  // ---------------------------------------------------------------------------
  const handleAssessmentBridgeError = (response: Response, error: unknown): boolean => {
    if (error instanceof AssessmentBridgeError) {
      response.status(error.status).json({ error: error.message, code: error.code });
      return true;
    }
    return false;
  };

  // Learner (Exam surface — always unlocked regardless of age_band, ADR-002)
  router.get(
    '/balatalent/assessments',
    requireAuth,
    requireRoles('candidate'),
    asyncRoute(async (request, response) => {
      const assessments = await listPublishedSkillAssessments(request.user!.id);
      response.json({ assessments });
    }),
  );

  router.post(
    '/balatalent/assessments/:assessmentId/claim-verification',
    requireAuth,
    requireRoles('candidate'),
    asyncRoute(async (request, response) => {
      try {
        const result = await claimSkillVerificationFromAttempt(
          request.user!.id,
          String(request.params.assessmentId),
          auditActor(request),
        );
        if (!result.alreadyVerified) {
          const badgeTitle = result.verification.skillName || result.verification.assessmentTitle || result.verification.examCode;
          await tryCreateNotification({
            userId: request.user!.id,
            institutionId: result.verification.institutionId,
            category: 'assessment',
            title: 'Skill verification earned',
            body: `You verified "${badgeTitle}" with a score of ${result.verification.scorePct}%.`,
            targetTab: 'assessments',
          });
        }
        response.status(result.alreadyVerified ? 200 : 201).json(result);
      } catch (error) {
        if (!handleAssessmentBridgeError(response, error)) throw error;
      }
    }),
  );

  router.get(
    '/balatalent/me/skill-verifications',
    requireAuth,
    requireRoles('candidate'),
    asyncRoute(async (request, response) => {
      const verifications = await listLearnerSkillVerifications(request.user!.id);
      response.json({ verifications });
    }),
  );

  // Institution (Institution surface, center role, tenant-scoped)
  router.get(
    '/center/balatalent/assessments',
    requireAuth,
    requireRoles('center'),
    asyncRoute(async (request, response) => {
      const assessments = await listManagedSkillAssessments(centerScope(request));
      response.json({ assessments });
    }),
  );

  router.post(
    '/center/balatalent/assessments',
    requireAuth,
    requireRoles('center'),
    asyncRoute(async (request, response) => {
      const parsed = createSkillAssessmentSchema.safeParse(request.body);
      if (!parsed.success) {
        sendValidationError(response, parsed.error);
        return;
      }
      try {
        const assessment = await createManagedSkillAssessment(
          centerScope(request),
          parsed.data,
          request.user!.id,
          auditActor(request),
        );
        response.status(201).json({ assessment });
      } catch (error) {
        if (!handleAssessmentBridgeError(response, error)) throw error;
      }
    }),
  );

  router.patch(
    '/center/balatalent/assessments/:assessmentId',
    requireAuth,
    requireRoles('center'),
    asyncRoute(async (request, response) => {
      const parsed = updateSkillAssessmentSchema.safeParse(request.body);
      if (!parsed.success) {
        sendValidationError(response, parsed.error);
        return;
      }
      try {
        const assessment = await updateManagedSkillAssessment(
          centerScope(request),
          String(request.params.assessmentId),
          parsed.data,
          auditActor(request),
        );
        response.json({ assessment });
      } catch (error) {
        if (!handleAssessmentBridgeError(response, error)) throw error;
      }
    }),
  );

  router.post(
    '/center/balatalent/assessments/:assessmentId/status',
    requireAuth,
    requireRoles('center'),
    asyncRoute(async (request, response) => {
      const parsed = transitionSkillAssessmentStatusSchema.safeParse(request.body);
      if (!parsed.success) {
        sendValidationError(response, parsed.error);
        return;
      }
      try {
        const assessment = await transitionManagedSkillAssessmentStatus(
          centerScope(request),
          String(request.params.assessmentId),
          parsed.data.status,
          auditActor(request),
        );
        response.json({ assessment });
      } catch (error) {
        if (!handleAssessmentBridgeError(response, error)) throw error;
      }
    }),
  );

  // Super Admin (Admin surface, requireSuperAdmin)
  router.get(
    '/admin/balatalent/assessments',
    requireAuth,
    requireRoles('official'),
    requireSuperAdmin,
    asyncRoute(async (_request, response) => {
      const assessments = await listManagedSkillAssessments(platformScope());
      response.json({ assessments });
    }),
  );

  router.post(
    '/admin/balatalent/assessments',
    requireAuth,
    requireRoles('official'),
    requireSuperAdmin,
    asyncRoute(async (request, response) => {
      const parsed = createSkillAssessmentSchema.safeParse(request.body);
      if (!parsed.success) {
        sendValidationError(response, parsed.error);
        return;
      }
      try {
        const assessment = await createManagedSkillAssessment(
          platformScope(),
          parsed.data,
          request.user!.id,
          auditActor(request),
        );
        response.status(201).json({ assessment });
      } catch (error) {
        if (!handleAssessmentBridgeError(response, error)) throw error;
      }
    }),
  );

  router.patch(
    '/admin/balatalent/assessments/:assessmentId',
    requireAuth,
    requireRoles('official'),
    requireSuperAdmin,
    asyncRoute(async (request, response) => {
      const parsed = updateSkillAssessmentSchema.safeParse(request.body);
      if (!parsed.success) {
        sendValidationError(response, parsed.error);
        return;
      }
      try {
        const assessment = await updateManagedSkillAssessment(
          platformScope(),
          String(request.params.assessmentId),
          parsed.data,
          auditActor(request),
        );
        response.json({ assessment });
      } catch (error) {
        if (!handleAssessmentBridgeError(response, error)) throw error;
      }
    }),
  );

  router.post(
    '/admin/balatalent/assessments/:assessmentId/status',
    requireAuth,
    requireRoles('official'),
    requireSuperAdmin,
    asyncRoute(async (request, response) => {
      const parsed = transitionSkillAssessmentStatusSchema.safeParse(request.body);
      if (!parsed.success) {
        sendValidationError(response, parsed.error);
        return;
      }
      try {
        const assessment = await transitionManagedSkillAssessmentStatus(
          platformScope(),
          String(request.params.assessmentId),
          parsed.data.status,
          auditActor(request),
        );
        response.json({ assessment });
      } catch (error) {
        if (!handleAssessmentBridgeError(response, error)) throw error;
      }
    }),
  );

  // ---------------------------------------------------------------------------
  // Phase 018: Verified Skill Portfolio & Public Credential Verification (ADR-002)
  // ---------------------------------------------------------------------------
  const handlePortfolioError = (response: Response, error: unknown): boolean => {
    if (error instanceof PortfolioError) {
      response.status(error.status).json({ error: error.message, code: error.code });
      return true;
    }
    return false;
  };

  // Personal portfolio project tracking (Exam surface — always unlocked regardless of age_band)
  router.get(
    '/balatalent/me/portfolio/projects',
    requireAuth,
    requireRoles('candidate'),
    asyncRoute(async (request, response) => {
      const projects = await listLearnerPortfolioProjects(request.user!.id);
      response.json({ projects });
    }),
  );

  router.post(
    '/balatalent/me/portfolio/projects',
    requireAuth,
    requireRoles('candidate'),
    asyncRoute(async (request, response) => {
      const parsed = createPortfolioProjectSchema.safeParse(request.body);
      if (!parsed.success) {
        sendValidationError(response, parsed.error);
        return;
      }
      try {
        const project = await createPortfolioProject(request.user!.id, parsed.data, auditActor(request));
        response.status(201).json({ project });
      } catch (error) {
        if (!handlePortfolioError(response, error)) throw error;
      }
    }),
  );

  router.patch(
    '/balatalent/me/portfolio/projects/:projectId',
    requireAuth,
    requireRoles('candidate'),
    asyncRoute(async (request, response) => {
      const parsed = updatePortfolioProjectSchema.safeParse(request.body);
      if (!parsed.success) {
        sendValidationError(response, parsed.error);
        return;
      }
      try {
        const project = await updatePortfolioProject(
          request.user!.id,
          String(request.params.projectId),
          parsed.data,
          auditActor(request),
        );
        response.json({ project });
      } catch (error) {
        if (!handlePortfolioError(response, error)) throw error;
      }
    }),
  );

  router.post(
    '/balatalent/me/portfolio/projects/:projectId/archive',
    requireAuth,
    requireRoles('candidate'),
    asyncRoute(async (request, response) => {
      try {
        const project = await archivePortfolioProject(
          request.user!.id,
          String(request.params.projectId),
          auditActor(request),
        );
        response.json({ project });
      } catch (error) {
        if (!handlePortfolioError(response, error)) throw error;
      }
    }),
  );

  // Public credential verification tokens (Exam surface — creation strictly 18+ adult & public visibility)
  router.get(
    '/balatalent/me/credential-tokens',
    requireAuth,
    requireRoles('candidate'),
    asyncRoute(async (request, response) => {
      const tokens = await listLearnerCredentialTokens(request.user!.id);
      response.json({ tokens });
    }),
  );

  router.post(
    '/balatalent/me/credential-tokens',
    requireAuth,
    requireRoles('candidate'),
    asyncRoute(async (request, response) => {
      const parsed = createCredentialTokenSchema.safeParse(request.body);
      if (!parsed.success) {
        sendValidationError(response, parsed.error);
        return;
      }
      try {
        const token = await createCredentialToken(request.user!.id, parsed.data, auditActor(request));
        await tryCreateNotification({
          userId: request.user!.id,
          institutionId: token.institutionId,
          category: 'portfolio',
          title: 'Credential share link created',
          body: `Your verification link "${token.label}" is now active.`,
          targetTab: 'portfolio',
        });
        response.status(201).json({ token });
      } catch (error) {
        if (!handlePortfolioError(response, error)) throw error;
      }
    }),
  );

  router.post(
    '/balatalent/me/credential-tokens/:tokenId/revoke',
    requireAuth,
    requireRoles('candidate'),
    asyncRoute(async (request, response) => {
      try {
        const token = await revokeCredentialToken(
          request.user!.id,
          String(request.params.tokenId),
          auditActor(request),
        );
        await tryCreateNotification({
          userId: request.user!.id,
          institutionId: token.institutionId,
          category: 'portfolio',
          title: 'Credential share link revoked',
          body: `Your verification link "${token.label}" has been revoked and can no longer be verified publicly.`,
          targetTab: 'portfolio',
        });
        response.json({ token });
      } catch (error) {
        if (!handlePortfolioError(response, error)) throw error;
      }
    }),
  );

  // Anonymous public credential verification (marketing & exam surfaces, zero PII, live ADR-002 re-check)
  router.get(
    '/balatalent/public/credentials/:credentialCode',
    asyncRoute(async (request, response) => {
      try {
        const credential = await verifyPublicCredentialByCode(String(request.params.credentialCode));
        response.json({ credential });
      } catch (error) {
        if (!handlePortfolioError(response, error)) throw error;
      }
    }),
  );

  // ---------------------------------------------------------------------------
  // Phase 020: Learner Progress & Institutional Readiness Analytics (Zero-PII)
  // ---------------------------------------------------------------------------
  router.get(
    '/balatalent/me/analytics/summary',
    requireAuth,
    requireRoles('candidate'),
    asyncRoute(async (request, response) => {
      const summary = await getLearnerAnalyticsSummary(request.user!.id);
      response.json({ summary });
    }),
  );

  router.get(
    '/balatalent/me/analytics/summary/export',
    requireAuth,
    requireRoles('candidate'),
    asyncRoute(async (request, response) => {
      const summary = await getLearnerAnalyticsSummary(request.user!.id);
      const json = formatLearnerAnalyticsExportJson(summary);
      response.setHeader('Content-Type', 'application/json; charset=utf-8');
      response.setHeader('Content-Disposition', 'attachment; filename="balatalent-readiness-summary.json"');
      response.setHeader('X-Content-Type-Options', 'nosniff');
      response.send(json);
    }),
  );

  router.get(
    '/center/balatalent/analytics/overview',
    requireAuth,
    requireRoles('center'),
    asyncRoute(async (request, response) => {
      const overview = await getReadinessAnalyticsOverview({
        kind: 'institution',
        institutionId: request.user!.id,
      });
      response.json({ overview });
    }),
  );

  router.get(
    '/center/balatalent/analytics/overview/export',
    requireAuth,
    requireRoles('center'),
    asyncRoute(async (request, response) => {
      const overview = await getReadinessAnalyticsOverview({
        kind: 'institution',
        institutionId: request.user!.id,
      });
      const csv = formatReadinessOverviewCsv(overview);
      response.setHeader('Content-Type', 'text/csv; charset=utf-8');
      response.setHeader('Content-Disposition', 'attachment; filename="balatalent-readiness-institution.csv"');
      response.setHeader('X-Content-Type-Options', 'nosniff');
      response.send(csv);
    }),
  );

  router.get(
    '/admin/balatalent/analytics/overview',
    requireAuth,
    requireRoles('official'),
    requireSuperAdmin,
    asyncRoute(async (_request, response) => {
      const overview = await getReadinessAnalyticsOverview({ kind: 'platform' });
      response.json({ overview });
    }),
  );

  router.get(
    '/admin/balatalent/analytics/overview/export',
    requireAuth,
    requireRoles('official'),
    requireSuperAdmin,
    asyncRoute(async (_request, response) => {
      const overview = await getReadinessAnalyticsOverview({ kind: 'platform' });
      const csv = formatReadinessOverviewCsv(overview);
      response.setHeader('Content-Type', 'text/csv; charset=utf-8');
      response.setHeader('Content-Disposition', 'attachment; filename="balatalent-readiness-platform.csv"');
      response.setHeader('X-Content-Type-Options', 'nosniff');
      response.send(csv);
    }),
  );

  // ---------------------------------------------------------------------------
  // Phase 028: Learner & Institution Notifications Foundation
  // ---------------------------------------------------------------------------
  const handleNotificationError = (response: Response, error: unknown): boolean => {
    if (error instanceof NotificationError) {
      response.status(error.status).json({ error: error.message, code: error.code });
      return true;
    }
    return false;
  };

  // Learner notifications (Exam surface — own account only)
  router.get(
    '/balatalent/me/notifications',
    requireAuth,
    requireRoles('candidate'),
    asyncRoute(async (request, response) => {
      const result = await listUserNotifications(request.user!.id, request.query.limit);
      response.json(result);
    }),
  );

  router.get(
    '/balatalent/me/notifications/unread-summary',
    requireAuth,
    requireRoles('candidate'),
    asyncRoute(async (request, response) => {
      const summary = await getUnreadNotificationSummary(request.user!.id);
      response.json({ summary });
    }),
  );

  router.get(
    '/balatalent/me/notifications/preferences',
    requireAuth,
    requireRoles('candidate'),
    asyncRoute(async (request, response) => {
      const preferences = await getUserNotificationPreferences(request.user!.id);
      response.json({ preferences });
    }),
  );

  router.put(
    '/balatalent/me/notifications/preferences',
    requireAuth,
    requireRoles('candidate'),
    asyncRoute(async (request, response) => {
      try {
        const preferences = await updateUserNotificationPreferences(
          request.user!.id,
          request.body,
          auditActor(request),
        );
        response.json({ preferences });
      } catch (error) {
        if (!handleNotificationError(response, error)) throw error;
      }
    }),
  );

  router.post(
    '/balatalent/me/notifications/read-all',
    requireAuth,
    requireRoles('candidate'),
    asyncRoute(async (request, response) => {
      const result = await markAllNotificationsRead(request.user!.id, auditActor(request));
      response.json(result);
    }),
  );

  router.post(
    '/balatalent/me/notifications/:notificationId/read',
    requireAuth,
    requireRoles('candidate'),
    asyncRoute(async (request, response) => {
      try {
        const result = await markNotificationRead(
          request.user!.id,
          String(request.params.notificationId),
          auditActor(request),
        );
        response.json(result);
      } catch (error) {
        if (!handleNotificationError(response, error)) throw error;
      }
    }),
  );

  // Institution notifications (Institution surface — own account only)
  router.get(
    '/center/balatalent/notifications',
    requireAuth,
    requireRoles('center'),
    asyncRoute(async (request, response) => {
      const result = await listUserNotifications(request.user!.id, request.query.limit);
      response.json(result);
    }),
  );

  router.get(
    '/center/balatalent/notifications/unread-summary',
    requireAuth,
    requireRoles('center'),
    asyncRoute(async (request, response) => {
      const summary = await getUnreadNotificationSummary(request.user!.id);
      response.json({ summary });
    }),
  );

  router.get(
    '/center/balatalent/notifications/preferences',
    requireAuth,
    requireRoles('center'),
    asyncRoute(async (request, response) => {
      const preferences = await getUserNotificationPreferences(request.user!.id);
      response.json({ preferences });
    }),
  );

  router.put(
    '/center/balatalent/notifications/preferences',
    requireAuth,
    requireRoles('center'),
    asyncRoute(async (request, response) => {
      try {
        const preferences = await updateUserNotificationPreferences(
          request.user!.id,
          request.body,
          auditActor(request),
        );
        response.json({ preferences });
      } catch (error) {
        if (!handleNotificationError(response, error)) throw error;
      }
    }),
  );

  router.post(
    '/center/balatalent/notifications/read-all',
    requireAuth,
    requireRoles('center'),
    asyncRoute(async (request, response) => {
      const result = await markAllNotificationsRead(request.user!.id, auditActor(request));
      response.json(result);
    }),
  );

  router.post(
    '/center/balatalent/notifications/:notificationId/read',
    requireAuth,
    requireRoles('center'),
    asyncRoute(async (request, response) => {
      try {
        const result = await markNotificationRead(
          request.user!.id,
          String(request.params.notificationId),
          auditActor(request),
        );
        response.json(result);
      } catch (error) {
        if (!handleNotificationError(response, error)) throw error;
      }
    }),
  );

  // ---------------------------------------------------------------------------
  // Phase 036: Platform Admin Notification Broadcast Drafts (Super Admin only)
  // ---------------------------------------------------------------------------
  router.get(
    '/admin/balatalent/notifications/broadcasts',
    requireAuth,
    requireRoles('official'),
    requireSuperAdmin,
    asyncRoute(async (request, response) => {
      const broadcasts = await listBroadcastDrafts(request.query.limit);
      response.json({ broadcasts });
    }),
  );

  router.post(
    '/admin/balatalent/notifications/broadcasts',
    requireAuth,
    requireRoles('official'),
    requireSuperAdmin,
    asyncRoute(async (request, response) => {
      try {
        const broadcast = await createBroadcastDraft(
          request.body,
          request.user!.id,
          auditActor(request),
        );
        response.status(201).json({ broadcast });
      } catch (error) {
        if (!handleNotificationError(response, error)) throw error;
      }
    }),
  );

  router.post(
    '/admin/balatalent/notifications/broadcasts/:broadcastId/status',
    requireAuth,
    requireRoles('official'),
    requireSuperAdmin,
    asyncRoute(async (request, response) => {
      try {
        const broadcast = await transitionBroadcastDraftStatus(
          String(request.params.broadcastId),
          request.body?.status,
          auditActor(request),
        );
        response.json({ broadcast });
      } catch (error) {
        if (!handleNotificationError(response, error)) throw error;
      }
    }),
  );

  // ---------------------------------------------------------------------------
  // Phase 051: Structured Resume Builder & Mock Interview Prep Foundation
  // ---------------------------------------------------------------------------
  const handleResumeInterviewError = (response: Response, error: unknown): boolean => {
    if (error instanceof ResumeInterviewError) {
      response.status(error.status).json({ error: error.message, code: error.code });
      return true;
    }
    return false;
  };

  router.get(
    '/balatalent/me/resume',
    requireAuth,
    requireRoles('candidate'),
    asyncRoute(async (request, response) => {
      const resume = await getOrCreateLearnerResume(request.user!.id);
      response.json({ resume });
    }),
  );

  router.put(
    '/balatalent/me/resume',
    requireAuth,
    requireRoles('candidate'),
    asyncRoute(async (request, response) => {
      const parsed = upsertResumeSchema.safeParse(request.body);
      if (!parsed.success) {
        sendValidationError(response, parsed.error);
        return;
      }
      try {
        const resume = await upsertLearnerResume(request.user!.id, parsed.data, auditActor(request));
        response.json({ resume });
      } catch (error) {
        if (!handleResumeInterviewError(response, error)) throw error;
      }
    }),
  );

  router.get(
    '/balatalent/me/resume/export',
    requireAuth,
    requireRoles('candidate'),
    asyncRoute(async (request, response) => {
      const json = await getLearnerResumeExportJson(request.user!.id);
      response.setHeader('Content-Type', 'application/json; charset=utf-8');
      response.setHeader('Content-Disposition', 'attachment; filename="balatalent-resume.json"');
      response.setHeader('X-Content-Type-Options', 'nosniff');
      response.send(json);
    }),
  );

  router.get(
    '/balatalent/me/interviews',
    requireAuth,
    requireRoles('candidate'),
    asyncRoute(async (request, response) => {
      const sessions = await listInterviewSessions(request.user!.id);
      response.json({ sessions });
    }),
  );

  router.post(
    '/balatalent/me/interviews',
    requireAuth,
    requireRoles('candidate'),
    asyncRoute(async (request, response) => {
      const parsed = createInterviewSessionSchema.safeParse(request.body);
      if (!parsed.success) {
        sendValidationError(response, parsed.error);
        return;
      }
      try {
        const session = await createInterviewSession(request.user!.id, parsed.data, auditActor(request));
        response.status(201).json({ session });
      } catch (error) {
        if (!handleResumeInterviewError(response, error)) throw error;
      }
    }),
  );

  router.post(
    '/balatalent/me/interviews/:sessionId/complete',
    requireAuth,
    requireRoles('candidate'),
    asyncRoute(async (request, response) => {
      const parsed = completeInterviewSessionSchema.safeParse(request.body);
      if (!parsed.success) {
        sendValidationError(response, parsed.error);
        return;
      }
      try {
        const session = await completeInterviewSession(
          request.user!.id,
          String(request.params.sessionId),
          parsed.data,
          auditActor(request),
        );
        response.json({ session });
      } catch (error) {
        if (!handleResumeInterviewError(response, error)) throw error;
      }
    }),
  );

  router.post(
    '/balatalent/me/interviews/:sessionId/archive',
    requireAuth,
    requireRoles('candidate'),
    asyncRoute(async (request, response) => {
      try {
        const session = await archiveInterviewSession(
          request.user!.id,
          String(request.params.sessionId),
          auditActor(request),
        );
        response.json({ session });
      } catch (error) {
        if (!handleResumeInterviewError(response, error)) throw error;
      }
    }),
  );

  // ---------------------------------------------------------------------------
  // Phase 054: Placement-Cell Drives & Interview Slot Scheduling (ADR-002 18+)
  // ---------------------------------------------------------------------------
  const handlePlacementDriveError = (response: Response, error: unknown): boolean => {
    if (error instanceof PlacementDriveError) {
      response.status(error.status).json({ error: error.message, code: error.code });
      return true;
    }
    return false;
  };

  router.get(
    '/balatalent/drives',
    requireAuth,
    requireRoles('candidate'),
    asyncRoute(async (request, response) => {
      try {
        const drives = await listPublishedDrivesForLearner(request.user!.id);
        response.json({ drives });
      } catch (error) {
        if (!handlePlacementDriveError(response, error)) throw error;
      }
    }),
  );

  router.get(
    '/balatalent/drives/:driveId/slots',
    requireAuth,
    requireRoles('candidate'),
    asyncRoute(async (request, response) => {
      try {
        const slots = await listDriveSlotsForLearner(request.user!.id, String(request.params.driveId));
        response.json({ slots });
      } catch (error) {
        if (!handlePlacementDriveError(response, error)) throw error;
      }
    }),
  );

  router.post(
    '/balatalent/drives/:driveId/slots/:slotId/book',
    requireAuth,
    requireRoles('candidate'),
    asyncRoute(async (request, response) => {
      try {
        const slot = await bookInterviewSlot(
          request.user!.id,
          String(request.params.driveId),
          String(request.params.slotId),
          auditActor(request),
        );
        await tryCreateNotification({
          userId: request.user!.id,
          institutionId: slot.institutionId,
          category: 'jobs',
          title: 'Interview slot booked',
          body: 'Your interview slot is confirmed. Check the Jobs & Placements tab for drive details.',
          targetTab: 'jobs',
        });
        if (slot.institutionId) {
          await tryCreateNotification({
            userId: slot.institutionId,
            institutionId: slot.institutionId,
            category: 'jobs',
            title: 'Placement interview slot booked',
            body: 'An eligible 18+ learner booked an open interview slot in one of your published drives.',
            targetTab: 'drives',
          });
        }
        response.json({ slot });
      } catch (error) {
        if (!handlePlacementDriveError(response, error)) throw error;
      }
    }),
  );

  router.post(
    '/balatalent/me/interview-slots/:slotId/cancel',
    requireAuth,
    requireRoles('candidate'),
    asyncRoute(async (request, response) => {
      try {
        const slot = await cancelLearnerInterviewSlot(
          request.user!.id,
          String(request.params.slotId),
          auditActor(request),
        );
        await tryCreateNotification({
          userId: request.user!.id,
          institutionId: slot.institutionId,
          category: 'jobs',
          title: 'Interview slot cancelled',
          body: 'Your interview slot booking was cancelled and released back to open availability.',
          targetTab: 'jobs',
        });
        if (slot.institutionId) {
          await tryCreateNotification({
            userId: slot.institutionId,
            institutionId: slot.institutionId,
            category: 'jobs',
            title: 'Placement interview slot reopened',
            body: 'A learner cancelled their booking; the interview slot is now open again.',
            targetTab: 'drives',
          });
        }
        response.json({ slot });
      } catch (error) {
        if (!handlePlacementDriveError(response, error)) throw error;
      }
    }),
  );

  router.get(
    '/center/balatalent/drives',
    requireAuth,
    requireRoles('center'),
    asyncRoute(async (request, response) => {
      const drives = await listPlacementDrivesForStaff(request.user!.id);
      response.json({ drives });
    }),
  );

  router.post(
    '/center/balatalent/drives',
    requireAuth,
    requireRoles('center'),
    asyncRoute(async (request, response) => {
      const parsed = createPlacementDriveSchema.safeParse(request.body);
      if (!parsed.success) {
        sendValidationError(response, parsed.error);
        return;
      }
      try {
        const drive = await createPlacementDrive(
          parsed.data,
          request.user!.id,
          request.user!.id,
          auditActor(request),
        );
        response.status(201).json({ drive });
      } catch (error) {
        if (!handlePlacementDriveError(response, error)) throw error;
      }
    }),
  );

  router.post(
    '/center/balatalent/drives/:driveId/status',
    requireAuth,
    requireRoles('center'),
    asyncRoute(async (request, response) => {
      const parsed = updateDriveStatusSchema.safeParse(request.body);
      if (!parsed.success) {
        sendValidationError(response, parsed.error);
        return;
      }
      try {
        const drive = await updatePlacementDriveStatus(
          String(request.params.driveId),
          parsed.data.status,
          request.user!.id,
          auditActor(request),
        );
        response.json({ drive });
      } catch (error) {
        if (!handlePlacementDriveError(response, error)) throw error;
      }
    }),
  );

  router.post(
    '/center/balatalent/drives/:driveId/slots',
    requireAuth,
    requireRoles('center'),
    asyncRoute(async (request, response) => {
      const parsed = createInterviewSlotSchema.safeParse(request.body);
      if (!parsed.success) {
        sendValidationError(response, parsed.error);
        return;
      }
      try {
        const slot = await createInterviewSlot(
          String(request.params.driveId),
          parsed.data,
          request.user!.id,
          auditActor(request),
        );
        response.status(201).json({ slot });
      } catch (error) {
        if (!handlePlacementDriveError(response, error)) throw error;
      }
    }),
  );

  // ---------------------------------------------------------------------------
  // Phase 5: Learner Tasks Checklist (Exam surface, zero DELETE, soft-archive)
  // ---------------------------------------------------------------------------
  const handleLearnerTaskError = (response: Response, error: unknown): boolean => {
    if (error instanceof LearnerTaskError) {
      response.status(error.status).json({ error: error.message, code: error.code });
      return true;
    }
    return false;
  };

  router.get(
    '/balatalent/me/tasks',
    requireAuth,
    requireRoles('candidate'),
    asyncRoute(async (request, response) => {
      const tasks = await listLearnerTasks(request.user!.id);
      response.json({ tasks });
    }),
  );

  router.post(
    '/balatalent/me/tasks',
    requireAuth,
    requireRoles('candidate'),
    asyncRoute(async (request, response) => {
      const parsed = createLearnerTaskSchema.safeParse(request.body);
      if (!parsed.success) {
        sendValidationError(response, parsed.error);
        return;
      }
      try {
        const task = await createLearnerTask(request.user!.id, parsed.data, auditActor(request));
        response.status(201).json({ task });
      } catch (error) {
        if (!handleLearnerTaskError(response, error)) throw error;
      }
    }),
  );

  router.patch(
    '/balatalent/me/tasks/:taskId',
    requireAuth,
    requireRoles('candidate'),
    asyncRoute(async (request, response) => {
      const parsed = updateLearnerTaskSchema.safeParse(request.body);
      if (!parsed.success) {
        sendValidationError(response, parsed.error);
        return;
      }
      try {
        const task = await updateLearnerTask(
          request.user!.id,
          String(request.params.taskId),
          parsed.data,
          auditActor(request),
        );
        response.json({ task });
      } catch (error) {
        if (!handleLearnerTaskError(response, error)) throw error;
      }
    }),
  );

  router.post(
    '/balatalent/me/tasks/:taskId/archive',
    requireAuth,
    requireRoles('candidate'),
    asyncRoute(async (request, response) => {
      try {
        const task = await archiveLearnerTask(
          request.user!.id,
          String(request.params.taskId),
          auditActor(request),
        );
        response.json({ task });
      } catch (error) {
        if (!handleLearnerTaskError(response, error)) throw error;
      }
    }),
  );

  // ---------------------------------------------------------------------------
  // Career Intelligence Phase 04: Multi-Step Onboarding, Skills & AI Career Roles
  // ---------------------------------------------------------------------------
  router.get(
    '/balatalent/me/onboarding',
    requireAuth,
    requireRoles('candidate'),
    asyncRoute(async (request, response) => {
      const onboarding = await getOrCreateCandidateOnboarding(request.user!.id);
      response.json({ onboarding });
    }),
  );

  router.put(
    '/balatalent/me/onboarding',
    requireAuth,
    requireRoles('candidate'),
    asyncRoute(async (request, response) => {
      const parsed = saveCandidateOnboardingSchema.safeParse(request.body);
      if (!parsed.success) {
        sendValidationError(response, parsed.error);
        return;
      }
      try {
        const onboarding = await saveCandidateOnboarding(request.user!.id, parsed.data, auditActor(request));
        response.json({ onboarding });
      } catch (error) {
        if (error instanceof OnboardingError) {
          response.status(error.status).json({ error: error.message, code: error.code });
          return;
        }
        throw error;
      }
    }),
  );

  router.get(
    '/balatalent/me/skills',
    requireAuth,
    requireRoles('candidate'),
    asyncRoute(async (request, response) => {
      const skills = await listCandidateSkills(request.user!.id);
      response.json({ skills });
    }),
  );

  router.put(
    '/balatalent/me/skills',
    requireAuth,
    requireRoles('candidate'),
    asyncRoute(async (request, response) => {
      const parsed = upsertCandidateSkillsSchema.safeParse(request.body);
      if (!parsed.success) {
        sendValidationError(response, parsed.error);
        return;
      }
      try {
        const skills = await upsertCandidateSkills(request.user!.id, parsed.data.skills, auditActor(request));
        response.json({ skills });
      } catch (error) {
        if (error instanceof SkillProfileError) {
          response.status(error.status).json({ error: error.message, code: error.code });
          return;
        }
        throw error;
      }
    }),
  );

  router.post(
    '/balatalent/me/skills/:skillRowId/archive',
    requireAuth,
    requireRoles('candidate'),
    asyncRoute(async (request, response) => {
      try {
        const skill = await archiveCandidateSkill(
          request.user!.id,
          String(request.params.skillRowId),
          auditActor(request),
        );
        response.json({ skill });
      } catch (error) {
        if (error instanceof SkillProfileError) {
          response.status(error.status).json({ error: error.message, code: error.code });
          return;
        }
        throw error;
      }
    }),
  );

  router.get(
    '/balatalent/me/career-roles',
    requireAuth,
    requireRoles('candidate'),
    asyncRoute(async (request, response) => {
      const recommendations = await listCareerRoleRecommendations(request.user!.id);
      response.json({ recommendations });
    }),
  );

  router.post(
    '/balatalent/me/career-roles/generate',
    requireAuth,
    requireRoles('candidate'),
    asyncRoute(async (request, response) => {
      try {
        const result = await generateCareerRoleRecommendations(request.user!.id, auditActor(request));
        response.status(201).json(result);
      } catch (error) {
        if (error instanceof CareerRecommendationError) {
          response.status(error.status).json({ error: error.message, code: error.code });
          return;
        }
        if (error instanceof AiUnavailableError) {
          response.status(error.status).json({
            error: error.message,
            code: error.code,
            reason: error.reason,
            retryable: error.retryable,
          });
          return;
        }
        throw error;
      }
    }),
  );

  router.patch(
    '/balatalent/me/career-roles/:recommendationId',
    requireAuth,
    requireRoles('candidate'),
    asyncRoute(async (request, response) => {
      const parsed = decideCareerRoleSchema.safeParse(request.body);
      if (!parsed.success) {
        sendValidationError(response, parsed.error);
        return;
      }
      try {
        const recommendation = await decideCareerRoleRecommendation(
          request.user!.id,
          String(request.params.recommendationId),
          parsed.data,
          auditActor(request),
        );
        response.json({ recommendation });
      } catch (error) {
        if (error instanceof CareerRecommendationError) {
          response.status(error.status).json({ error: error.message, code: error.code });
          return;
        }
        throw error;
      }
    }),
  );

  // ---------------------------------------------------------------------------
  // Career Intelligence Phase 05: Private Resume Vault, AI Extraction & LinkedIn Import
  // ---------------------------------------------------------------------------
  router.get(
    '/balatalent/me/resume-files',
    requireAuth,
    requireRoles('candidate'),
    asyncRoute(async (request, response) => {
      const files = await listResumeFiles(request.user!.id);
      response.set('Cache-Control', 'no-store').json({ files });
    }),
  );

  router.post(
    '/balatalent/me/resume-files',
    requireAuth,
    requireRoles('candidate'),
    resumeUploadLimiter,
    asyncRoute(async (request, response) => {
      try {
        const file = await uploadResumeFile(request, request.user!.id, auditActor(request));
        response.status(201).json({ file });
      } catch (error) {
        if (error instanceof ResumeVaultError) {
          response.status(error.status).json({ error: error.message, code: error.code });
          return;
        }
        throw error;
      }
    }),
  );

  router.get(
    '/balatalent/me/resume-files/:fileId/content',
    requireAuth,
    requireRoles('candidate'),
    asyncRoute(async (request, response) => {
      const download = request.query.download === '1' || request.query.download === 'true';
      try {
        await streamResumeFileContent(response, request.user!.id, String(request.params.fileId), download);
      } catch (error) {
        if (error instanceof ResumeVaultError) {
          response.status(error.status).json({ error: error.message, code: error.code });
          return;
        }
        throw error;
      }
    }),
  );

  router.post(
    '/balatalent/me/resume-files/:fileId/activate',
    requireAuth,
    requireRoles('candidate'),
    asyncRoute(async (request, response) => {
      try {
        const file = await setActiveResumeFile(request.user!.id, String(request.params.fileId), auditActor(request));
        response.json({ file });
      } catch (error) {
        if (error instanceof ResumeVaultError) {
          response.status(error.status).json({ error: error.message, code: error.code });
          return;
        }
        throw error;
      }
    }),
  );

  router.post(
    '/balatalent/me/resume-files/:fileId/archive',
    requireAuth,
    requireRoles('candidate'),
    asyncRoute(async (request, response) => {
      try {
        const file = await archiveResumeFile(request.user!.id, String(request.params.fileId), auditActor(request));
        response.json({ file });
      } catch (error) {
        if (error instanceof ResumeVaultError) {
          response.status(error.status).json({ error: error.message, code: error.code });
          return;
        }
        throw error;
      }
    }),
  );

  router.post(
    '/balatalent/me/resume-files/:fileId/extract',
    requireAuth,
    requireRoles('candidate'),
    asyncRoute(async (request, response) => {
      try {
        const result = await parseResumeFileWithAi(request.user!.id, String(request.params.fileId), auditActor(request));
        response.json(result);
      } catch (error) {
        if (error instanceof ResumeVaultError || error instanceof ResumeParserError) {
          response.status(error.status).json({ error: error.message, code: error.code });
          return;
        }
        if (error instanceof AiUnavailableError) {
          response.status(error.status).json({
            error: error.message,
            code: error.code,
            reason: error.reason,
            retryable: error.retryable,
          });
          return;
        }
        throw error;
      }
    }),
  );

  router.get(
    '/balatalent/me/linkedin-import/status',
    requireAuth,
    requireRoles('candidate'),
    asyncRoute(async (_request, response) => {
      response.json({ status: getLinkedInImportStatus() });
    }),
  );

  router.post(
    '/balatalent/me/linkedin-import',
    requireAuth,
    requireRoles('candidate'),
    linkedInImportLimiter,
    asyncRoute(async (request, response) => {
      const parsed = linkedInImportRequestSchema.safeParse(request.body);
      if (!parsed.success) {
        sendValidationError(response, parsed.error);
        return;
      }
      try {
        const result = await importLinkedInProfile(request.user!.id, parsed.data, auditActor(request));
        response.json(result);
      } catch (error) {
        if (error instanceof LinkedInImportError) {
          response.status(error.status).json({ error: error.message, code: error.code });
          return;
        }
        throw error;
      }
    }),
  );

  // ---------------------------------------------------------------------------
  // Career Intelligence Phase 07: External Opportunity Sync & 7-Factor Hybrid Matching
  // ---------------------------------------------------------------------------
  const handleMatchingError = (response: Response, error: unknown): boolean => {
    if (error instanceof MatchingError) {
      response.status(error.status).json({ error: error.message, code: error.code });
      return true;
    }
    return false;
  };

  router.get(
    '/balatalent/opportunities/providers',
    requireAuth,
    requireRoles('candidate'),
    asyncRoute(async (_request, response) => {
      response.json({ providers: getOpportunityProvidersStatus() });
    }),
  );

  router.get(
    '/balatalent/opportunities/feed',
    requireAuth,
    requireRoles('candidate'),
    requireAdultJobsAccess('opportunities_feed'),
    asyncRoute(async (request, response) => {
      const rawIncludeDismissed = typeof request.query.includeDismissed === 'string'
        ? request.query.includeDismissed.trim().toLowerCase()
        : undefined;
      const includeDismissed = rawIncludeDismissed === 'true' || rawIncludeDismissed === '1';
      const parsed = opportunityFeedQuerySchema.safeParse({
        sourceType: typeof request.query.sourceType === 'string' && request.query.sourceType ? request.query.sourceType : undefined,
        provider: typeof request.query.provider === 'string' && request.query.provider ? request.query.provider : undefined,
        workMode: typeof request.query.workMode === 'string' && request.query.workMode ? request.query.workMode : undefined,
        opportunityType: typeof request.query.opportunityType === 'string' && request.query.opportunityType ? request.query.opportunityType : undefined,
        q: typeof request.query.q === 'string' && request.query.q.trim() ? request.query.q.trim() : undefined,
        location: typeof request.query.location === 'string' && request.query.location.trim() ? request.query.location.trim() : undefined,
        searchMode: typeof request.query.searchMode === 'string' && request.query.searchMode ? request.query.searchMode : undefined,
        sortBy: typeof request.query.sortBy === 'string' && request.query.sortBy ? request.query.sortBy : undefined,
        minScore: request.query.minScore !== undefined ? request.query.minScore : undefined,
        includeDismissed,
        limit: request.query.limit !== undefined ? request.query.limit : undefined,
      });
      if (!parsed.success) {
        sendValidationError(response, parsed.error);
        return;
      }
      try {
        const result = await getPersonalizedOpportunitiesFeed(request.user!.id, parsed.data);
        response.json(result);
      } catch (error) {
        if (!handleMatchingError(response, error)) throw error;
      }
    }),
  );

  router.get(
    '/balatalent/me/bookmarks',
    requireAuth,
    requireRoles('candidate'),
    requireAdultJobsAccess('opportunities_bookmarks_list'),
    asyncRoute(async (request, response) => {
      const rawStage = typeof request.query.stage === 'string' && request.query.stage ? request.query.stage : undefined;
      if (rawStage && !(BOOKMARK_STAGES as readonly string[]).includes(rawStage)) {
        response.status(400).json({ error: 'Invalid bookmark stage filter.' });
        return;
      }
      const bookmarks = await listCandidateBookmarks(request.user!.id, rawStage as BookmarkStage | undefined);
      response.json({ bookmarks });
    }),
  );

  router.post(
    '/balatalent/me/bookmarks',
    requireAuth,
    requireRoles('candidate'),
    requireAdultJobsAccess('opportunities_bookmarks_write'),
    asyncRoute(async (request, response) => {
      const parsed = upsertBookmarkSchema.safeParse(request.body);
      if (!parsed.success) {
        sendValidationError(response, parsed.error);
        return;
      }
      try {
        const bookmark = await upsertOpportunityBookmark(request.user!.id, parsed.data, auditActor(request));
        response.status(201).json({ bookmark });
      } catch (error) {
        if (!handleMatchingError(response, error)) throw error;
      }
    }),
  );

  router.post(
    '/balatalent/me/bookmarks/:bookmarkId/archive',
    requireAuth,
    requireRoles('candidate'),
    requireAdultJobsAccess('opportunities_bookmarks_archive'),
    asyncRoute(async (request, response) => {
      try {
        const bookmark = await archiveOpportunityBookmark(
          request.user!.id,
          String(request.params.bookmarkId),
          auditActor(request),
        );
        response.json({ bookmark });
      } catch (error) {
        if (!handleMatchingError(response, error)) throw error;
      }
    }),
  );

  router.get(
    '/admin/balatalent/opportunities/sync-runs',
    requireAuth,
    requireRoles('official'),
    requireSuperAdmin,
    asyncRoute(async (request, response) => {
      const rawLimit = typeof request.query.limit === 'string' ? Number(request.query.limit) : 25;
      const limit = Number.isFinite(rawLimit) ? rawLimit : 25;
      const [runs, providers] = await Promise.all([
        listRecentSyncRuns(limit),
        Promise.resolve(getOpportunityProvidersStatus()),
      ]);
      response.json({ runs, providers });
    }),
  );

  router.post(
    '/admin/balatalent/opportunities/sync',
    requireAuth,
    requireRoles('official'),
    requireSuperAdmin,
    opportunitySyncLimiter,
    asyncRoute(async (request, response) => {
      const parsed = syncOpportunitiesSchema.safeParse(request.body ?? {});
      if (!parsed.success) {
        sendValidationError(response, parsed.error);
        return;
      }
      const result = await syncExternalOpportunities(parsed.data, auditActor(request));
      response.status(201).json(result);
    }),
  );

  // ---------------------------------------------------------------------------
  // Hybrid Discovery Engine Admin Controls (Phase 5 — api_admin safe, zero DELETE)
  // ---------------------------------------------------------------------------
  const enqueueDiscoveryJobSchema = z.object({
    jobType: z.enum(DISCOVERY_JOB_TYPES),
    sourceId: z.string().trim().min(1).max(120).nullable().optional(),
    payloadJson: z.record(z.string(), z.unknown()).optional(),
    maxAttempts: z.number().int().min(1).max(10).optional(),
  }).strict();

  const expireSweepBodySchema = z.object({
    staleDays: z.coerce.number().int().min(7).max(180).optional(),
  }).strict();

  router.get(
    '/admin/balatalent/discovery/overview',
    requireAuth,
    requireRoles('official'),
    requireSuperAdmin,
    asyncRoute(async (request, response) => {
      const rawWindow = typeof request.query.windowDays === 'string' ? Number(request.query.windowDays) : 30;
      const windowDays = Number.isFinite(rawWindow) ? rawWindow : 30;
      const [stats, aiCosts] = await Promise.all([
        getDiscoveryQueueStats(),
        getAiUsageCostSummary(windowDays),
      ]);
      response.json({ stats, aiCosts });
    }),
  );

  router.get(
    '/admin/balatalent/discovery/sources',
    requireAuth,
    requireRoles('official'),
    requireSuperAdmin,
    asyncRoute(async (request, response) => {
      const rawSourceType = typeof request.query.sourceType === 'string' && request.query.sourceType
        ? request.query.sourceType
        : undefined;
      const rawPerm = typeof request.query.permissionStatus === 'string' && request.query.permissionStatus
        ? request.query.permissionStatus
        : undefined;
      const enabledOnly = request.query.enabledOnly === 'true' || request.query.enabledOnly === '1';
      if (rawSourceType && !(OPPORTUNITY_SOURCE_TYPES as readonly string[]).includes(rawSourceType)) {
        response.status(400).json({ error: 'Invalid sourceType filter.' });
        return;
      }
      if (rawPerm && !(SOURCE_PERMISSION_STATUSES as readonly string[]).includes(rawPerm)) {
        response.status(400).json({ error: 'Invalid permissionStatus filter.' });
        return;
      }
      const sources = await listOpportunitySources({
        sourceType: rawSourceType as OpportunitySourceType | undefined,
        permissionStatus: rawPerm as SourcePermissionStatus | undefined,
        enabledOnly: enabledOnly || undefined,
      });
      response.json({ sources });
    }),
  );

  router.post(
    '/admin/balatalent/discovery/sources',
    requireAuth,
    requireRoles('official'),
    requireSuperAdmin,
    asyncRoute(async (request, response) => {
      const parsed = createOpportunitySourceSchema.safeParse(request.body ?? {});
      if (!parsed.success) {
        sendValidationError(response, parsed.error);
        return;
      }
      try {
        const source = await createOpportunitySource(parsed.data, auditActor(request));
        response.status(201).json({ source });
      } catch (error) {
        const err = error as { code?: string; message?: string };
        if (err?.code === '23505') {
          response.status(409).json({ error: 'A source with this provider and domain already exists.' });
          return;
        }
        throw error;
      }
    }),
  );

  router.patch(
    '/admin/balatalent/discovery/sources/:sourceId',
    requireAuth,
    requireRoles('official'),
    requireSuperAdmin,
    asyncRoute(async (request, response) => {
      const parsed = updateOpportunitySourceSchema.safeParse(request.body ?? {});
      if (!parsed.success) {
        sendValidationError(response, parsed.error);
        return;
      }
      try {
        const source = await updateOpportunitySource(
          String(request.params.sourceId),
          parsed.data,
          auditActor(request),
        );
        if (!source) {
          response.status(404).json({ error: 'Opportunity source not found.' });
          return;
        }
        response.json({ source });
      } catch (error) {
        if (error instanceof Error && (error.message.includes('Cannot enable') || error.message.includes('Playwright') || error.message.includes('public HTTPS URL'))) {
          response.status(400).json({ error: error.message });
          return;
        }
        throw error;
      }
    }),
  );

  router.post(
    '/admin/balatalent/discovery/sources/:sourceId/archive',
    requireAuth,
    requireRoles('official'),
    requireSuperAdmin,
    asyncRoute(async (request, response) => {
      const archived = await archiveOpportunitySource(
        String(request.params.sourceId),
        auditActor(request),
      );
      if (!archived) {
        response.status(404).json({ error: 'Opportunity source not found.' });
        return;
      }
      response.json({ archived: true });
    }),
  );

  router.get(
    '/admin/balatalent/discovery/jobs',
    requireAuth,
    requireRoles('official'),
    requireSuperAdmin,
    asyncRoute(async (request, response) => {
      const rawLimit = typeof request.query.limit === 'string' ? Number(request.query.limit) : 40;
      const limit = Number.isFinite(rawLimit) ? rawLimit : 40;
      const jobs = await listDiscoveryJobs(limit);
      response.json({ jobs });
    }),
  );

  router.post(
    '/admin/balatalent/discovery/jobs',
    requireAuth,
    requireRoles('official'),
    requireSuperAdmin,
    opportunitySyncLimiter,
    asyncRoute(async (request, response) => {
      const parsed = enqueueDiscoveryJobSchema.safeParse(request.body ?? {});
      if (!parsed.success) {
        sendValidationError(response, parsed.error);
        return;
      }
      const job = await enqueueDiscoveryJob(parsed.data, auditActor(request));
      response.status(201).json({ job });
    }),
  );

  router.post(
    '/admin/balatalent/discovery/jobs/:jobId/retry',
    requireAuth,
    requireRoles('official'),
    requireSuperAdmin,
    asyncRoute(async (request, response) => {
      const job = await retryDiscoveryJob(String(request.params.jobId));
      if (!job) {
        response.status(404).json({ error: 'Retryable discovery job not found.' });
        return;
      }
      response.json({ job });
    }),
  );

  router.post(
    '/admin/balatalent/discovery/enqueue-due',
    requireAuth,
    requireRoles('official'),
    requireSuperAdmin,
    opportunitySyncLimiter,
    asyncRoute(async (request, response) => {
      const enqueuedCount = await enqueueDueSourceSyncs(auditActor(request));
      response.status(201).json({ enqueuedCount });
    }),
  );

  router.post(
    '/admin/balatalent/discovery/maintenance/dedupe',
    requireAuth,
    requireRoles('official'),
    requireSuperAdmin,
    asyncRoute(async (_request, response) => {
      const result = await runCrossSourceDedupeSweep();
      response.json(result);
    }),
  );

  router.post(
    '/admin/balatalent/discovery/maintenance/expire',
    requireAuth,
    requireRoles('official'),
    requireSuperAdmin,
    asyncRoute(async (request, response) => {
      const parsed = expireSweepBodySchema.safeParse(request.body ?? {});
      if (!parsed.success) {
        sendValidationError(response, parsed.error);
        return;
      }
      const result = await runExpiredListingsSweep(parsed.data.staleDays);
      response.json(result);
    }),
  );

  // ---------------------------------------------------------------------------
  // Career Intelligence Phase 09: Recruiter Portal & Adult-Only (18+) Talent Discovery
  // ---------------------------------------------------------------------------
  const handleRecruiterError = (response: Response, error: unknown): boolean => {
    if (error instanceof RecruiterServiceError) {
      response.status(error.status).json({ error: error.message, code: error.code });
      return true;
    }
    return false;
  };

  router.get(
    '/center/balatalent/recruiter/profile',
    requireAuth,
    requireRoles('center'),
    asyncRoute(async (request, response) => {
      const profile = await getRecruiterProfileForUser(request.user!.id);
      response.json({ profile });
    }),
  );

  router.put(
    '/center/balatalent/recruiter/profile',
    requireAuth,
    requireRoles('center'),
    asyncRoute(async (request, response) => {
      const parsed = upsertRecruiterProfileSchema.safeParse(request.body);
      if (!parsed.success) {
        sendValidationError(response, parsed.error);
        return;
      }
      try {
        const profile = await upsertRecruiterProfile(request.user!.id, parsed.data, auditActor(request));
        response.json({ profile });
      } catch (error) {
        if (!handleRecruiterError(response, error)) throw error;
      }
    }),
  );

  router.get(
    '/center/balatalent/recruiter/talent',
    requireAuth,
    requireRoles('center'),
    asyncRoute(async (request, response) => {
      const parsed = talentDiscoveryQuerySchema.safeParse({
        q: typeof request.query.q === 'string' && request.query.q.trim() ? request.query.q.trim() : undefined,
        skill: typeof request.query.skill === 'string' && request.query.skill.trim() ? request.query.skill.trim() : undefined,
        workMode: typeof request.query.workMode === 'string' && request.query.workMode ? request.query.workMode : undefined,
        experienceLevel: typeof request.query.experienceLevel === 'string' && request.query.experienceLevel ? request.query.experienceLevel : undefined,
        limit: request.query.limit !== undefined ? request.query.limit : undefined,
      });
      if (!parsed.success) {
        sendValidationError(response, parsed.error);
        return;
      }
      try {
        const result = await discoverAdultOptedInTalent(
          { mode: 'institution', institutionUserId: request.user!.id },
          parsed.data,
        );
        response.json(result);
      } catch (error) {
        if (!handleRecruiterError(response, error)) throw error;
      }
    }),
  );

  router.get(
    '/admin/balatalent/recruiters',
    requireAuth,
    requireRoles('official'),
    requireSuperAdmin,
    asyncRoute(async (_request, response) => {
      const profiles = await listRecruiterProfilesForAdmin();
      response.json({ profiles });
    }),
  );

  router.post(
    '/admin/balatalent/recruiters/:profileId/review',
    requireAuth,
    requireRoles('official'),
    requireSuperAdmin,
    asyncRoute(async (request, response) => {
      const parsed = reviewRecruiterProfileSchema.safeParse(request.body);
      if (!parsed.success) {
        sendValidationError(response, parsed.error);
        return;
      }
      try {
        const profile = await reviewRecruiterProfile(
          String(request.params.profileId),
          parsed.data,
          auditActor(request),
        );
        response.json({ profile });
      } catch (error) {
        if (!handleRecruiterError(response, error)) throw error;
      }
    }),
  );

  router.get(
    '/admin/balatalent/recruiter/talent',
    requireAuth,
    requireRoles('official'),
    requireSuperAdmin,
    asyncRoute(async (request, response) => {
      const parsed = talentDiscoveryQuerySchema.safeParse({
        q: typeof request.query.q === 'string' && request.query.q.trim() ? request.query.q.trim() : undefined,
        skill: typeof request.query.skill === 'string' && request.query.skill.trim() ? request.query.skill.trim() : undefined,
        workMode: typeof request.query.workMode === 'string' && request.query.workMode ? request.query.workMode : undefined,
        experienceLevel: typeof request.query.experienceLevel === 'string' && request.query.experienceLevel ? request.query.experienceLevel : undefined,
        limit: request.query.limit !== undefined ? request.query.limit : undefined,
      });
      if (!parsed.success) {
        sendValidationError(response, parsed.error);
        return;
      }
      try {
        const result = await discoverAdultOptedInTalent({ mode: 'platform' }, parsed.data);
        response.json(result);
      } catch (error) {
        if (!handleRecruiterError(response, error)) throw error;
      }
    }),
  );

  return router;
}
