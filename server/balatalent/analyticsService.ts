import { pool } from '../db.js';
import type {
  AgeBand,
  LearnerAnalyticsSummary,
  ReadinessAnalyticsOverview,
} from './types.js';

export type AnalyticsScope =
  | { kind: 'institution'; institutionId: string }
  | { kind: 'platform' };

export function toSafeInt(value: unknown): number {
  const num = Number(value ?? 0);
  if (!Number.isFinite(num) || num < 0) return 0;
  return Math.trunc(num);
}

export function toRoundedAvg(value: unknown): number | null {
  if (value === null || value === undefined || value === '') return null;
  const num = Number(value);
  if (!Number.isFinite(num)) return null;
  return Math.round(num);
}

export function buildEmptyJobApplicationMetrics(eligible: boolean): LearnerAnalyticsSummary['jobApplications'] {
  return {
    eligible,
    total: 0,
    submitted: 0,
    underReview: 0,
    shortlisted: 0,
    offered: 0,
    rejected: 0,
    withdrawn: 0,
  };
}

/**
 * Pure helper to assert that an analytics summary respects ADR-002 youth-safety:
 * non-adult learners always receive eligible: false and zeroed job metrics.
 */
export function finalizeLearnerJobMetrics(
  ageBand: AgeBand,
  raw: Omit<LearnerAnalyticsSummary['jobApplications'], 'eligible'>,
): LearnerAnalyticsSummary['jobApplications'] {
  if (ageBand !== 'adult_18_plus') {
    return buildEmptyJobApplicationMetrics(false);
  }
  return {
    eligible: true,
    total: toSafeInt(raw.total),
    submitted: toSafeInt(raw.submitted),
    underReview: toSafeInt(raw.underReview),
    shortlisted: toSafeInt(raw.shortlisted),
    offered: toSafeInt(raw.offered),
    rejected: toSafeInt(raw.rejected),
    withdrawn: toSafeInt(raw.withdrawn),
  };
}

export async function getLearnerAnalyticsSummary(userId: string): Promise<LearnerAnalyticsSummary> {
  const profileRes = await pool.query<{ age_band: AgeBand }>(
    `SELECT age_band
     FROM balatalent_profiles
     WHERE user_id = $1 AND removed_at IS NULL
     LIMIT 1`,
    [userId],
  );
  const ageBand: AgeBand = profileRes.rows[0]?.age_band ?? 'unknown';

  const [
    enrollmentRes,
    moduleRes,
    codingRes,
    verificationRes,
    mentorSessionRes,
    mentorMessageRes,
    portfolioRes,
    tokenRes,
    jobsRes,
  ] = await Promise.all([
    pool.query(
      `SELECT
         COUNT(*)::int AS total,
         COUNT(*) FILTER (WHERE status = 'active')::int AS active,
         COUNT(*) FILTER (WHERE status = 'completed')::int AS completed,
         AVG(progress_pct) AS avg_progress_pct
       FROM balatalent_learner_enrollments
       WHERE user_id = $1 AND removed_at IS NULL`,
      [userId],
    ),
    pool.query(
      `SELECT
         COUNT(*) FILTER (WHERE status = 'completed')::int AS completed_modules,
         COALESCE(SUM(time_spent_seconds), 0)::bigint AS total_time_spent_seconds
       FROM balatalent_module_progress
       WHERE user_id = $1`,
      [userId],
    ),
    pool.query(
      `SELECT
         COUNT(*)::int AS total_submissions,
         COUNT(*) FILTER (WHERE status = 'passed')::int AS passed_submissions,
         COUNT(*) FILTER (WHERE status = 'queued')::int AS queued_submissions
       FROM balatalent_code_submissions
       WHERE user_id = $1`,
      [userId],
    ),
    pool.query(
      `SELECT
         COUNT(*)::int AS total_verified,
         AVG(score_pct) AS avg_score_pct
       FROM balatalent_skill_verifications
       WHERE user_id = $1 AND status = 'verified'`,
      [userId],
    ),
    pool.query(
      `SELECT
         COUNT(*)::int AS total_sessions,
         COUNT(*) FILTER (WHERE status = 'active')::int AS active_sessions
       FROM balatalent_mentor_sessions
       WHERE user_id = $1 AND removed_at IS NULL`,
      [userId],
    ),
    pool.query(
      `SELECT
         COUNT(*) FILTER (WHERE role = 'user')::int AS total_user_messages
       FROM balatalent_mentor_messages
       WHERE user_id = $1`,
      [userId],
    ),
    pool.query(
      `SELECT
         COUNT(*) FILTER (WHERE status = 'active')::int AS active_projects,
         COUNT(*) FILTER (WHERE status = 'active' AND is_featured = true)::int AS featured_projects,
         COUNT(*) FILTER (WHERE status = 'archived')::int AS archived_projects
       FROM balatalent_portfolio_projects
       WHERE user_id = $1 AND removed_at IS NULL`,
      [userId],
    ),
    pool.query(
      `SELECT
         COUNT(*) FILTER (WHERE status = 'active')::int AS active_tokens,
         COUNT(*) FILTER (WHERE status = 'revoked')::int AS revoked_tokens
       FROM balatalent_credential_tokens
       WHERE user_id = $1`,
      [userId],
    ),
    ageBand === 'adult_18_plus'
      ? pool.query(
          `SELECT
             COUNT(*)::int AS total,
             COUNT(*) FILTER (WHERE status = 'submitted')::int AS submitted,
             COUNT(*) FILTER (WHERE status = 'under_review')::int AS under_review,
             COUNT(*) FILTER (WHERE status = 'shortlisted')::int AS shortlisted,
             COUNT(*) FILTER (WHERE status = 'offered')::int AS offered,
             COUNT(*) FILTER (WHERE status = 'rejected')::int AS rejected,
             COUNT(*) FILTER (WHERE status = 'withdrawn')::int AS withdrawn
           FROM balatalent_job_applications
           WHERE user_id = $1`,
          [userId],
        )
      : Promise.resolve({ rows: [] as Record<string, unknown>[] }),
  ]);

  const enrollRow = enrollmentRes.rows[0] ?? {};
  const moduleRow = moduleRes.rows[0] ?? {};
  const codingRow = codingRes.rows[0] ?? {};
  const verifRow = verificationRes.rows[0] ?? {};
  const mentorSessRow = mentorSessionRes.rows[0] ?? {};
  const mentorMsgRow = mentorMessageRes.rows[0] ?? {};
  const portRow = portfolioRes.rows[0] ?? {};
  const tokenRow = tokenRes.rows[0] ?? {};
  const jobsRow = jobsRes.rows[0] ?? {};

  return {
    generatedAt: new Date().toISOString(),
    ageBand,
    learning: {
      totalEnrollments: toSafeInt(enrollRow.total),
      activeEnrollments: toSafeInt(enrollRow.active),
      completedEnrollments: toSafeInt(enrollRow.completed),
      averageProgressPct: toRoundedAvg(enrollRow.avg_progress_pct),
      completedModules: toSafeInt(moduleRow.completed_modules),
      totalTimeSpentSeconds: toSafeInt(moduleRow.total_time_spent_seconds),
    },
    coding: {
      totalSubmissions: toSafeInt(codingRow.total_submissions),
      passedSubmissions: toSafeInt(codingRow.passed_submissions),
      queuedSubmissions: toSafeInt(codingRow.queued_submissions),
    },
    assessments: {
      verifiedSkillBadges: toSafeInt(verifRow.total_verified),
      averageVerifiedScorePct: toRoundedAvg(verifRow.avg_score_pct),
    },
    mentor: {
      totalSessions: toSafeInt(mentorSessRow.total_sessions),
      activeSessions: toSafeInt(mentorSessRow.active_sessions),
      totalUserMessages: toSafeInt(mentorMsgRow.total_user_messages),
    },
    portfolio: {
      activeProjects: toSafeInt(portRow.active_projects),
      featuredProjects: toSafeInt(portRow.featured_projects),
      archivedProjects: toSafeInt(portRow.archived_projects),
      activeCredentialTokens: toSafeInt(tokenRow.active_tokens),
      revokedCredentialTokens: toSafeInt(tokenRow.revoked_tokens),
    },
    jobApplications: finalizeLearnerJobMetrics(ageBand, {
      total: toSafeInt(jobsRow.total),
      submitted: toSafeInt(jobsRow.submitted),
      underReview: toSafeInt(jobsRow.under_review),
      shortlisted: toSafeInt(jobsRow.shortlisted),
      offered: toSafeInt(jobsRow.offered),
      rejected: toSafeInt(jobsRow.rejected),
      withdrawn: toSafeInt(jobsRow.withdrawn),
    }),
  };
}

/**
 * Zero-PII aggregate readiness analytics for Institution placement cells (tenant-scoped to
 * institution_id) and Super Admins (platform-wide). Never returns learner names, emails,
 * phones, dates of birth, or user IDs.
 */
export async function getReadinessAnalyticsOverview(
  scope: AnalyticsScope,
): Promise<ReadinessAnalyticsOverview> {
  const isInstitution = scope.kind === 'institution';
  const params = isInstitution ? [scope.institutionId] : [];
  const instClause = (alias?: string) => {
    if (!isInstitution) return '';
    const col = alias ? `${alias}.institution_id` : 'institution_id';
    return ` AND ${col} = $1`;
  };

  const [
    learnersRes,
    pathsRes,
    enrollmentsRes,
    challengesRes,
    submissionsRes,
    assessmentsRes,
    verificationsRes,
    mentorSessionsRes,
    mentorMessagesRes,
    portfolioRes,
    tokensRes,
    postingsRes,
    applicationsRes,
  ] = await Promise.all([
    pool.query(
      `SELECT
         COUNT(*)::int AS total,
         COUNT(*) FILTER (WHERE age_band = 'adult_18_plus')::int AS adult_18_plus,
         COUNT(*) FILTER (WHERE age_band = 'minor_under_18')::int AS minor_under_18,
         COUNT(*) FILTER (WHERE age_band = 'unknown')::int AS unknown_age_band,
         COUNT(*) FILTER (WHERE age_band = 'adult_18_plus' AND recruitment_enabled = true)::int AS recruitment_opted_in,
         COUNT(*) FILTER (WHERE age_band = 'adult_18_plus' AND profile_visibility = 'public')::int AS public_profiles
       FROM balatalent_profiles
       WHERE removed_at IS NULL${instClause()}`,
      params,
    ),
    pool.query(
      `SELECT
         COUNT(*) FILTER (WHERE status = 'draft')::int AS draft,
         COUNT(*) FILTER (WHERE status = 'published')::int AS published,
         COUNT(*) FILTER (WHERE status = 'archived')::int AS archived
       FROM balatalent_learning_paths
       WHERE removed_at IS NULL${instClause()}`,
      params,
    ),
    pool.query(
      `SELECT
         COUNT(*)::int AS total_enrollments,
         COUNT(*) FILTER (WHERE status = 'completed')::int AS completed_enrollments
       FROM balatalent_learner_enrollments
       WHERE removed_at IS NULL${instClause()}`,
      params,
    ),
    pool.query(
      `SELECT
         COUNT(*) FILTER (WHERE status = 'published')::int AS published_challenges
       FROM balatalent_coding_challenges
       WHERE removed_at IS NULL${instClause()}`,
      params,
    ),
    pool.query(
      `SELECT
         COUNT(*)::int AS total_submissions,
         COUNT(*) FILTER (WHERE status = 'passed')::int AS passed_submissions,
         COUNT(*) FILTER (WHERE status = 'queued')::int AS queued_submissions
       FROM balatalent_code_submissions
       WHERE 1 = 1${instClause()}`,
      params,
    ),
    pool.query(
      `SELECT
         COUNT(*) FILTER (WHERE status = 'published')::int AS published_assessments
       FROM balatalent_skill_assessments
       WHERE removed_at IS NULL${instClause()}`,
      params,
    ),
    pool.query(
      `SELECT
         COUNT(*)::int AS verified_skill_badges,
         AVG(score_pct) AS avg_score_pct
       FROM balatalent_skill_verifications
       WHERE status = 'verified'${instClause()}`,
      params,
    ),
    pool.query(
      `SELECT COUNT(*)::int AS total_sessions
       FROM balatalent_mentor_sessions
       WHERE removed_at IS NULL${instClause()}`,
      params,
    ),
    pool.query(
      isInstitution
        ? `SELECT COUNT(*)::int AS total_messages
           FROM balatalent_mentor_messages m
           INNER JOIN balatalent_mentor_sessions s ON s.id = m.session_id
           WHERE s.removed_at IS NULL AND s.institution_id = $1`
        : `SELECT COUNT(*)::int AS total_messages
           FROM balatalent_mentor_messages`,
      params,
    ),
    pool.query(
      `SELECT
         COUNT(*) FILTER (WHERE status = 'active')::int AS active_projects,
         COUNT(*) FILTER (WHERE status = 'active' AND is_featured = true)::int AS featured_projects
       FROM balatalent_portfolio_projects
       WHERE removed_at IS NULL${instClause()}`,
      params,
    ),
    pool.query(
      `SELECT COUNT(*) FILTER (WHERE status = 'active')::int AS active_credential_tokens
       FROM balatalent_credential_tokens
       WHERE 1 = 1${instClause()}`,
      params,
    ),
    pool.query(
      `SELECT
         COUNT(*) FILTER (WHERE status = 'draft')::int AS draft_postings,
         COUNT(*) FILTER (WHERE status = 'published')::int AS published_postings,
         COUNT(*) FILTER (WHERE status = 'closed')::int AS closed_postings
       FROM balatalent_job_postings
       WHERE removed_at IS NULL${instClause()}`,
      params,
    ),
    pool.query(
      `SELECT
         COUNT(*)::int AS total_applications,
         COUNT(*) FILTER (WHERE status = 'shortlisted')::int AS shortlisted_applications,
         COUNT(*) FILTER (WHERE status = 'offered')::int AS offered_applications
       FROM balatalent_job_applications
       WHERE 1 = 1${instClause()}`,
      params,
    ),
  ]);

  const lRow = learnersRes.rows[0] ?? {};
  const pRow = pathsRes.rows[0] ?? {};
  const eRow = enrollmentsRes.rows[0] ?? {};
  const chRow = challengesRes.rows[0] ?? {};
  const sRow = submissionsRes.rows[0] ?? {};
  const aRow = assessmentsRes.rows[0] ?? {};
  const vRow = verificationsRes.rows[0] ?? {};
  const msRow = mentorSessionsRes.rows[0] ?? {};
  const mmRow = mentorMessagesRes.rows[0] ?? {};
  const portRow = portfolioRes.rows[0] ?? {};
  const tRow = tokensRes.rows[0] ?? {};
  const jpRow = postingsRes.rows[0] ?? {};
  const jaRow = applicationsRes.rows[0] ?? {};

  return {
    scope: scope.kind,
    generatedAt: new Date().toISOString(),
    learners: {
      total: toSafeInt(lRow.total),
      adult18Plus: toSafeInt(lRow.adult_18_plus),
      minorUnder18: toSafeInt(lRow.minor_under_18),
      unknownAgeBand: toSafeInt(lRow.unknown_age_band),
      recruitmentOptedIn: toSafeInt(lRow.recruitment_opted_in),
      publicProfiles: toSafeInt(lRow.public_profiles),
    },
    learningPaths: {
      draft: toSafeInt(pRow.draft),
      published: toSafeInt(pRow.published),
      archived: toSafeInt(pRow.archived),
      totalEnrollments: toSafeInt(eRow.total_enrollments),
      completedEnrollments: toSafeInt(eRow.completed_enrollments),
    },
    coding: {
      publishedChallenges: toSafeInt(chRow.published_challenges),
      totalSubmissions: toSafeInt(sRow.total_submissions),
      passedSubmissions: toSafeInt(sRow.passed_submissions),
      queuedSubmissions: toSafeInt(sRow.queued_submissions),
    },
    assessments: {
      publishedAssessments: toSafeInt(aRow.published_assessments),
      verifiedSkillBadges: toSafeInt(vRow.verified_skill_badges),
      averageVerifiedScorePct: toRoundedAvg(vRow.avg_score_pct),
    },
    mentor: {
      totalSessions: toSafeInt(msRow.total_sessions),
      totalMessages: toSafeInt(mmRow.total_messages),
    },
    portfolio: {
      activeProjects: toSafeInt(portRow.active_projects),
      featuredProjects: toSafeInt(portRow.featured_projects),
      activeCredentialTokens: toSafeInt(tRow.active_credential_tokens),
    },
    jobs: {
      draftPostings: toSafeInt(jpRow.draft_postings),
      publishedPostings: toSafeInt(jpRow.published_postings),
      closedPostings: toSafeInt(jpRow.closed_postings),
      totalApplications: toSafeInt(jaRow.total_applications),
      shortlistedApplications: toSafeInt(jaRow.shortlisted_applications),
      offeredApplications: toSafeInt(jaRow.offered_applications),
    },
  };
}

const CSV_FORMULA_PREFIX = /^[=+\-@\t\r]/;

/**
 * RFC 4180 CSV cell escaping with formula-injection neutralization for spreadsheet apps.
 */
export function escapeCsvCell(value: unknown): string {
  if (value === null || value === undefined) return '';
  let text = String(value);
  if (CSV_FORMULA_PREFIX.test(text)) {
    text = `'${text}`;
  }
  if (/[",\r\n]/.test(text)) {
    return `"${text.replace(/"/g, '""')}"`;
  }
  return text;
}

/**
 * Formats a zero-PII ReadinessAnalyticsOverview into a deterministic CSV document.
 * Contains only aggregate counts and rounded averages — never learner names, emails, or IDs.
 */
export function formatReadinessOverviewCsv(overview: ReadinessAnalyticsOverview): string {
  const rows: Array<[string, string, number | string | null]> = [
    ['learners', 'total', overview.learners.total],
    ['learners', 'adult_18_plus', overview.learners.adult18Plus],
    ['learners', 'minor_under_18', overview.learners.minorUnder18],
    ['learners', 'unknown_age_band', overview.learners.unknownAgeBand],
    ['learners', 'recruitment_opted_in', overview.learners.recruitmentOptedIn],
    ['learners', 'public_profiles', overview.learners.publicProfiles],
    ['learning_paths', 'draft', overview.learningPaths.draft],
    ['learning_paths', 'published', overview.learningPaths.published],
    ['learning_paths', 'archived', overview.learningPaths.archived],
    ['learning_paths', 'total_enrollments', overview.learningPaths.totalEnrollments],
    ['learning_paths', 'completed_enrollments', overview.learningPaths.completedEnrollments],
    ['coding', 'published_challenges', overview.coding.publishedChallenges],
    ['coding', 'total_submissions', overview.coding.totalSubmissions],
    ['coding', 'passed_submissions', overview.coding.passedSubmissions],
    ['coding', 'queued_submissions', overview.coding.queuedSubmissions],
    ['assessments', 'published_assessments', overview.assessments.publishedAssessments],
    ['assessments', 'verified_skill_badges', overview.assessments.verifiedSkillBadges],
    ['assessments', 'average_verified_score_pct', overview.assessments.averageVerifiedScorePct],
    ['mentor', 'total_sessions', overview.mentor.totalSessions],
    ['mentor', 'total_messages', overview.mentor.totalMessages],
    ['portfolio', 'active_projects', overview.portfolio.activeProjects],
    ['portfolio', 'featured_projects', overview.portfolio.featuredProjects],
    ['portfolio', 'active_credential_tokens', overview.portfolio.activeCredentialTokens],
    ['jobs', 'draft_postings', overview.jobs.draftPostings],
    ['jobs', 'published_postings', overview.jobs.publishedPostings],
    ['jobs', 'closed_postings', overview.jobs.closedPostings],
    ['jobs', 'total_applications', overview.jobs.totalApplications],
    ['jobs', 'shortlisted_applications', overview.jobs.shortlistedApplications],
    ['jobs', 'offered_applications', overview.jobs.offeredApplications],
  ];

  const header = ['scope', 'generated_at', 'category', 'metric', 'value'].join(',');
  const lines = rows.map(([category, metric, value]) =>
    [
      escapeCsvCell(overview.scope),
      escapeCsvCell(overview.generatedAt),
      escapeCsvCell(category),
      escapeCsvCell(metric),
      escapeCsvCell(value),
    ].join(','),
  );
  return `${[header, ...lines].join('\n')}\n`;
}

export interface LearnerReadinessJsonExport {
  schemaVersion: 'balatalent.learner_readiness.v1';
  zeroSecretNotice: true;
  generatedAt: string;
  ageBand: AgeBand;
  learning: LearnerAnalyticsSummary['learning'];
  coding: LearnerAnalyticsSummary['coding'];
  assessments: LearnerAnalyticsSummary['assessments'];
  mentor: LearnerAnalyticsSummary['mentor'];
  portfolio: LearnerAnalyticsSummary['portfolio'];
  jobApplications: LearnerAnalyticsSummary['jobApplications'];
}

/**
 * Formats a learner's own readiness summary into a deterministic, zero-secret JSON export.
 * Re-applies ADR-002 youth-safety masking and omits raw tokens, credentials, and contact PII.
 */
export function formatLearnerAnalyticsExportJson(summary: LearnerAnalyticsSummary): string {
  const payload: LearnerReadinessJsonExport = {
    schemaVersion: 'balatalent.learner_readiness.v1',
    zeroSecretNotice: true,
    generatedAt: summary.generatedAt,
    ageBand: summary.ageBand,
    learning: {
      totalEnrollments: toSafeInt(summary.learning.totalEnrollments),
      activeEnrollments: toSafeInt(summary.learning.activeEnrollments),
      completedEnrollments: toSafeInt(summary.learning.completedEnrollments),
      averageProgressPct: toRoundedAvg(summary.learning.averageProgressPct),
      completedModules: toSafeInt(summary.learning.completedModules),
      totalTimeSpentSeconds: toSafeInt(summary.learning.totalTimeSpentSeconds),
    },
    coding: {
      totalSubmissions: toSafeInt(summary.coding.totalSubmissions),
      passedSubmissions: toSafeInt(summary.coding.passedSubmissions),
      queuedSubmissions: toSafeInt(summary.coding.queuedSubmissions),
    },
    assessments: {
      verifiedSkillBadges: toSafeInt(summary.assessments.verifiedSkillBadges),
      averageVerifiedScorePct: toRoundedAvg(summary.assessments.averageVerifiedScorePct),
    },
    mentor: {
      totalSessions: toSafeInt(summary.mentor.totalSessions),
      activeSessions: toSafeInt(summary.mentor.activeSessions),
      totalUserMessages: toSafeInt(summary.mentor.totalUserMessages),
    },
    portfolio: {
      activeProjects: toSafeInt(summary.portfolio.activeProjects),
      featuredProjects: toSafeInt(summary.portfolio.featuredProjects),
      archivedProjects: toSafeInt(summary.portfolio.archivedProjects),
      activeCredentialTokens: toSafeInt(summary.portfolio.activeCredentialTokens),
      revokedCredentialTokens: toSafeInt(summary.portfolio.revokedCredentialTokens),
    },
    jobApplications: finalizeLearnerJobMetrics(summary.ageBand, {
      total: summary.jobApplications.total,
      submitted: summary.jobApplications.submitted,
      underReview: summary.jobApplications.underReview,
      shortlisted: summary.jobApplications.shortlisted,
      offered: summary.jobApplications.offered,
      rejected: summary.jobApplications.rejected,
      withdrawn: summary.jobApplications.withdrawn,
    }),
  };
  return `${JSON.stringify(payload, null, 2)}\n`;
}
