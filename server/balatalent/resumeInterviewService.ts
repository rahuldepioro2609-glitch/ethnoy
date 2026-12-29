import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import {
  type AuditActor,
  recordAuditEvent,
  runAuditedTransaction,
} from '../audit.js';
import { pool } from '../db.js';
import { getOrCreateBalaTalentProfile } from './profileService.js';

export class ResumeInterviewError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = 'ResumeInterviewError';
    this.status = status;
    this.code = code;
  }
}

export const INTERVIEW_TRACKS = ['frontend', 'backend', 'fullstack', 'data_ai', 'general_cs'] as const;
export type InterviewTrack = (typeof INTERVIEW_TRACKS)[number];

export const INTERVIEW_DIFFICULTIES = ['beginner', 'intermediate', 'advanced'] as const;
export type InterviewDifficulty = (typeof INTERVIEW_DIFFICULTIES)[number];

export const INTERVIEW_STATUSES = ['active', 'completed', 'archived'] as const;
export type InterviewStatus = (typeof INTERVIEW_STATUSES)[number];

const educationEntrySchema = z.object({
  institution: z.string().trim().min(1).max(160),
  degree: z.string().trim().min(1).max(160),
  field: z.string().trim().max(120).default(''),
  startYear: z.number().int().min(1970).max(2040).nullable().default(null),
  endYear: z.number().int().min(1970).max(2045).nullable().default(null),
  scoreLabel: z.string().trim().max(40).default(''),
}).strict();

const experienceEntrySchema = z.object({
  organization: z.string().trim().min(1).max(160),
  role: z.string().trim().min(1).max(160),
  period: z.string().trim().max(80).default(''),
  highlights: z.array(z.string().trim().min(1).max(240)).max(6).default([]),
}).strict();

const resumeLinkSchema = z.object({
  label: z.string().trim().min(1).max(60),
  url: z.string().trim().min(1).max(500),
}).strict();

export const upsertResumeSchema = z.object({
  fullNameDisplay: z.string().trim().max(120).optional(),
  targetRole: z.string().trim().max(120).optional(),
  locationLabel: z.string().trim().max(120).optional(),
  summary: z.string().trim().max(1200).optional(),
  education: z.array(educationEntrySchema).max(10).optional(),
  experience: z.array(experienceEntrySchema).max(15).optional(),
  links: z.array(resumeLinkSchema).max(8).optional(),
}).strict();

export const createInterviewSessionSchema = z.object({
  targetRole: z.string().trim().min(2).max(120),
  track: z.enum(INTERVIEW_TRACKS),
  difficulty: z.enum(INTERVIEW_DIFFICULTIES),
}).strict();

const rubricScoreItemSchema = z.object({
  questionId: z.string().trim().min(1).max(40),
  score: z.number().int().min(1).max(5),
  note: z.string().trim().max(400).default(''),
}).strict();

export const completeInterviewSessionSchema = z.object({
  rubricScores: z.array(rubricScoreItemSchema).min(1).max(10),
  selfReflection: z.string().trim().max(1200).default(''),
}).strict();

export type ResumeEducationEntry = z.infer<typeof educationEntrySchema>;
export type ResumeExperienceEntry = z.infer<typeof experienceEntrySchema>;
export type ResumeLinkEntry = z.infer<typeof resumeLinkSchema>;
export type UpsertResumeInput = z.infer<typeof upsertResumeSchema>;
export type CreateInterviewSessionInput = z.infer<typeof createInterviewSessionSchema>;
export type InterviewRubricScore = z.infer<typeof rubricScoreItemSchema>;
export type CompleteInterviewSessionInput = z.infer<typeof completeInterviewSessionSchema>;

export interface InterviewQuestionPrompt {
  id: string;
  category: 'fundamentals' | 'problem_solving' | 'architecture' | 'communication';
  prompt: string;
  focusArea: string;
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

export interface ResumeExportVerifiedSkill {
  skillName: string;
  assessmentTitle: string;
  examCode: string;
  scorePct: number;
  verifiedAt: string;
}

export interface ResumeExportProject {
  title: string;
  summary: string;
  techStack: string[];
  repoUrl: string | null;
  demoUrl: string | null;
}

/**
 * Pure helper: validates that resume URLs are strictly https:// without embedded credentials.
 */
export function sanitizeResumeHttpsUrl(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 500) {
    throw new ResumeInterviewError(400, 'invalid_resume_url', 'Resume link URL must be 1–500 characters.');
  }
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new ResumeInterviewError(400, 'invalid_resume_url', 'Resume link URL is malformed.');
  }
  if (parsed.protocol !== 'https:' || parsed.username || parsed.password) {
    throw new ResumeInterviewError(
      400,
      'invalid_resume_url',
      'Only https:// URLs without embedded credentials are permitted in resume links.',
    );
  }
  return trimmed;
}

/**
 * Pure helper: deterministic starter rubric prompts (zero fake AI claims per ADR-004).
 */
export function buildDefaultInterviewQuestions(
  track: InterviewTrack,
  difficulty: InterviewDifficulty,
): InterviewQuestionPrompt[] {
  const depthLabel = difficulty === 'beginner'
    ? 'core concepts'
    : difficulty === 'intermediate'
      ? 'trade-offs and debugging'
      : 'scale, resilience, and edge cases';

  const trackQuestions: Record<InterviewTrack, InterviewQuestionPrompt[]> = {
    frontend: [
      { id: 'q1', category: 'fundamentals', prompt: `Explain state management and rendering performance focusing on ${depthLabel}.`, focusArea: 'React & UI Rendering' },
      { id: 'q2', category: 'problem_solving', prompt: 'Walk through how you would make a complex filterable table keyboard-accessible and responsive.', focusArea: 'Accessibility & UX' },
      { id: 'q3', category: 'architecture', prompt: 'How do you structure API error handling, caching, and optimistic UI updates safely?', focusArea: 'Client Data Layer' },
    ],
    backend: [
      { id: 'q1', category: 'fundamentals', prompt: `Describe SQL indexing, transactions, and query optimization with focus on ${depthLabel}.`, focusArea: 'PostgreSQL & Data' },
      { id: 'q2', category: 'problem_solving', prompt: 'How would you design an idempotent REST API endpoint that processes critical state changes?', focusArea: 'API Reliability' },
      { id: 'q3', category: 'architecture', prompt: 'Explain least-privilege RBAC and audit logging across multi-tenant services.', focusArea: 'Security & Auditing' },
    ],
    fullstack: [
      { id: 'q1', category: 'fundamentals', prompt: `Trace a full request lifecycle from browser click to database commit, emphasizing ${depthLabel}.`, focusArea: 'End-to-End Flow' },
      { id: 'q2', category: 'problem_solving', prompt: 'How do you keep TypeScript contracts aligned between frontend clients and backend validation?', focusArea: 'Contract Safety' },
      { id: 'q3', category: 'architecture', prompt: 'Describe how you would roll out an additive schema migration with zero downtime.', focusArea: 'Migrations & Ops' },
    ],
    data_ai: [
      { id: 'q1', category: 'fundamentals', prompt: `Explain evaluation metrics and overfitting prevention with focus on ${depthLabel}.`, focusArea: 'Model Evaluation' },
      { id: 'q2', category: 'problem_solving', prompt: 'How do you validate incoming data quality and detect schema drift in a pipeline?', focusArea: 'Data Reliability' },
      { id: 'q3', category: 'architecture', prompt: 'How would you handle graceful fallback when an external AI provider times out or is unavailable?', focusArea: 'Resilient AI Systems' },
    ],
    general_cs: [
      { id: 'q1', category: 'fundamentals', prompt: `Compare arrays, hash maps, and trees for real-world lookups focusing on ${depthLabel}.`, focusArea: 'Data Structures' },
      { id: 'q2', category: 'problem_solving', prompt: 'Describe how you break down an ambiguous problem into testable milestones.', focusArea: 'Structured Reasoning' },
      { id: 'q3', category: 'architecture', prompt: 'Explain concurrency hazards (race conditions, deadlocks) and how to prevent them.', focusArea: 'Systems Basics' },
    ],
  };

  return [
    ...trackQuestions[track],
    {
      id: 'q4',
      category: 'communication',
      prompt: 'Walk through a project or bug you solved recently: context, constraints, action, and measurable outcome.',
      focusArea: 'Project Storytelling',
    },
  ];
}

/**
 * Pure helper: converts 1–5 self-evaluation rubric ratings into a rounded 0–100 percentage.
 */
export function computeInterviewScorePct(rubricScores: readonly InterviewRubricScore[]): number {
  if (rubricScores.length === 0) return 0;
  const sum = rubricScores.reduce((acc, item) => acc + item.score, 0);
  const pct = (sum / (rubricScores.length * 5)) * 100;
  return Math.max(0, Math.min(100, Math.round(pct)));
}

/**
 * Pure helper: formats a zero-secret JSON export of the learner's resume + verified skills + featured projects.
 */
export function formatResumeExportJson(input: {
  resume: BalaTalentResume;
  verifiedSkills: ResumeExportVerifiedSkill[];
  featuredProjects: ResumeExportProject[];
}): string {
  const payload = {
    schemaVersion: 'balatalent.resume.v1',
    exportedAt: new Date().toISOString(),
    profile: {
      fullNameDisplay: input.resume.fullNameDisplay,
      targetRole: input.resume.targetRole,
      locationLabel: input.resume.locationLabel,
      summary: input.resume.summary,
    },
    education: input.resume.education,
    experience: input.resume.experience,
    links: input.resume.links,
    verifiedSkills: input.verifiedSkills,
    featuredProjects: input.featuredProjects,
    zeroSecretNotice: 'This export contains no passwords, session tokens, internal IDs, or private audit metadata.',
  };
  return JSON.stringify(payload, null, 2);
}

interface ResumeRow {
  id: string;
  user_id: string;
  institution_id: string | null;
  full_name_display: string;
  target_role: string;
  location_label: string;
  summary: string;
  education_json: unknown;
  experience_json: unknown;
  links_json: unknown;
  created_at: Date | string;
  updated_at: Date | string;
}

interface InterviewSessionRow {
  id: string;
  user_id: string;
  institution_id: string | null;
  target_role: string;
  track: InterviewTrack;
  difficulty: InterviewDifficulty;
  status: InterviewStatus;
  questions_json: unknown;
  rubric_scores_json: unknown;
  overall_score_pct: number | null;
  self_reflection: string;
  completed_at: Date | string | null;
  created_at: Date | string;
  updated_at: Date | string;
}

function toIso(value: Date | string | null): string | null {
  if (value === null) return null;
  return value instanceof Date ? value.toISOString() : String(value);
}

function mapResume(row: ResumeRow): BalaTalentResume {
  return {
    id: row.id,
    userId: row.user_id,
    institutionId: row.institution_id,
    fullNameDisplay: row.full_name_display,
    targetRole: row.target_role,
    locationLabel: row.location_label,
    summary: row.summary,
    education: Array.isArray(row.education_json) ? (row.education_json as ResumeEducationEntry[]) : [],
    experience: Array.isArray(row.experience_json) ? (row.experience_json as ResumeExperienceEntry[]) : [],
    links: Array.isArray(row.links_json) ? (row.links_json as ResumeLinkEntry[]) : [],
    createdAt: toIso(row.created_at)!,
    updatedAt: toIso(row.updated_at)!,
  };
}

function mapInterviewSession(row: InterviewSessionRow): BalaTalentInterviewSession {
  return {
    id: row.id,
    userId: row.user_id,
    institutionId: row.institution_id,
    targetRole: row.target_role,
    track: row.track,
    difficulty: row.difficulty,
    status: row.status,
    questions: Array.isArray(row.questions_json) ? (row.questions_json as InterviewQuestionPrompt[]) : [],
    rubricScores: Array.isArray(row.rubric_scores_json) ? (row.rubric_scores_json as InterviewRubricScore[]) : [],
    overallScorePct: row.overall_score_pct === null ? null : Number(row.overall_score_pct),
    selfReflection: row.self_reflection,
    completedAt: toIso(row.completed_at),
    createdAt: toIso(row.created_at)!,
    updatedAt: toIso(row.updated_at)!,
  };
}

// ---------------------------------------------------------------------------
// DB-backed Resume Builder
// ---------------------------------------------------------------------------

export async function getOrCreateLearnerResume(userId: string): Promise<BalaTalentResume> {
  const existing = await pool.query<ResumeRow>(
    `SELECT id, user_id, institution_id, full_name_display, target_role, location_label,
            summary, education_json, experience_json, links_json, created_at, updated_at
       FROM balatalent_resumes
      WHERE user_id = $1
      LIMIT 1`,
    [userId],
  );
  if (existing.rows[0]) {
    return mapResume(existing.rows[0]);
  }
  const profile = await getOrCreateBalaTalentProfile(userId);
  const id = `btrsm_${randomUUID()}`;
  const inserted = await pool.query<ResumeRow>(
    `INSERT INTO balatalent_resumes (id, user_id, institution_id, target_role, summary)
     VALUES ($1, $2, $3, $4, $5)
     ON CONFLICT (user_id) DO UPDATE SET updated_at = balatalent_resumes.updated_at
     RETURNING id, user_id, institution_id, full_name_display, target_role, location_label,
               summary, education_json, experience_json, links_json, created_at, updated_at`,
    [id, userId, profile.institutionId, profile.headline.slice(0, 120), profile.bio.slice(0, 1200)],
  );
  return mapResume(inserted.rows[0]);
}

export async function upsertLearnerResume(
  userId: string,
  input: UpsertResumeInput,
  actor: AuditActor,
): Promise<BalaTalentResume> {
  const sanitizedLinks = input.links !== undefined
    ? input.links.map((link) => ({ label: link.label, url: sanitizeResumeHttpsUrl(link.url) }))
    : undefined;

  const current = await getOrCreateLearnerResume(userId);
  const profile = await getOrCreateBalaTalentProfile(userId);

  return runAuditedTransaction(pool, async (client) => {
    const changedFields: string[] = [];
    const nextFullName = input.fullNameDisplay ?? current.fullNameDisplay;
    if (input.fullNameDisplay !== undefined) changedFields.push('full_name_display');
    const nextTargetRole = input.targetRole ?? current.targetRole;
    if (input.targetRole !== undefined) changedFields.push('target_role');
    const nextLocation = input.locationLabel ?? current.locationLabel;
    if (input.locationLabel !== undefined) changedFields.push('location_label');
    const nextSummary = input.summary ?? current.summary;
    if (input.summary !== undefined) changedFields.push('summary');
    const nextEducation = input.education ?? current.education;
    if (input.education !== undefined) changedFields.push('education');
    const nextExperience = input.experience ?? current.experience;
    if (input.experience !== undefined) changedFields.push('experience');
    const nextLinks = sanitizedLinks ?? current.links;
    if (sanitizedLinks !== undefined) changedFields.push('links');

    const updatedRes = await client.query<ResumeRow>(
      `UPDATE balatalent_resumes
          SET full_name_display = $2,
              target_role = $3,
              location_label = $4,
              summary = $5,
              education_json = $6::jsonb,
              experience_json = $7::jsonb,
              links_json = $8::jsonb,
              updated_at = now()
        WHERE user_id = $1
      RETURNING id, user_id, institution_id, full_name_display, target_role, location_label,
                summary, education_json, experience_json, links_json, created_at, updated_at`,
      [
        userId,
        nextFullName,
        nextTargetRole,
        nextLocation,
        nextSummary,
        JSON.stringify(nextEducation),
        JSON.stringify(nextExperience),
        JSON.stringify(nextLinks),
      ],
    );

    const resume = mapResume(updatedRes.rows[0]);
    await recordAuditEvent(client, {
      action: 'balatalent.resume_updated',
      actor,
      organizationId: profile.institutionId,
      resourceId: resume.id,
      metadata: {
        target_role: resume.targetRole || 'unspecified',
        changed_fields: changedFields.length > 0 ? changedFields : ['none'],
      },
    });
    return resume;
  });
}

export async function getLearnerResumeExportJson(userId: string): Promise<string> {
  const resume = await getOrCreateLearnerResume(userId);
  const skillsRes = await pool.query<{
    skill_name: string;
    assessment_title: string;
    exam_code: string;
    score_pct: number;
    verified_at: Date | string;
  }>(
    `SELECT s.name AS skill_name, a.title AS assessment_title, v.exam_code, v.score_pct, v.verified_at
       FROM balatalent_skill_verifications v
       JOIN balatalent_skills s ON s.id = v.skill_id
       JOIN balatalent_skill_assessments a ON a.id = v.assessment_id
      WHERE v.user_id = $1 AND v.status = 'verified' AND v.passed = true
      ORDER BY v.verified_at DESC
      LIMIT 50`,
    [userId],
  );
  const projectsRes = await pool.query<{
    title: string;
    summary: string;
    tech_stack: unknown;
    repo_url: string | null;
    demo_url: string | null;
  }>(
    `SELECT title, summary, tech_stack, repo_url, demo_url
       FROM balatalent_portfolio_projects
      WHERE user_id = $1 AND status = 'active' AND removed_at IS NULL AND is_featured = true
      ORDER BY updated_at DESC
      LIMIT 20`,
    [userId],
  );

  return formatResumeExportJson({
    resume,
    verifiedSkills: skillsRes.rows.map((r) => ({
      skillName: r.skill_name,
      assessmentTitle: r.assessment_title,
      examCode: r.exam_code,
      scorePct: Number(r.score_pct),
      verifiedAt: toIso(r.verified_at)!,
    })),
    featuredProjects: projectsRes.rows.map((r) => ({
      title: r.title,
      summary: r.summary,
      techStack: Array.isArray(r.tech_stack) ? r.tech_stack.filter((i): i is string => typeof i === 'string') : [],
      repoUrl: r.repo_url,
      demoUrl: r.demo_url,
    })),
  });
}

// ---------------------------------------------------------------------------
// DB-backed Mock Interview Prep Sessions
// ---------------------------------------------------------------------------

export async function listInterviewSessions(userId: string): Promise<BalaTalentInterviewSession[]> {
  const res = await pool.query<InterviewSessionRow>(
    `SELECT id, user_id, institution_id, target_role, track, difficulty, status,
            questions_json, rubric_scores_json, overall_score_pct, self_reflection,
            completed_at, created_at, updated_at
       FROM balatalent_interview_sessions
      WHERE user_id = $1 AND removed_at IS NULL
      ORDER BY updated_at DESC
      LIMIT 50`,
    [userId],
  );
  return res.rows.map(mapInterviewSession);
}

export async function createInterviewSession(
  userId: string,
  input: CreateInterviewSessionInput,
  actor: AuditActor,
): Promise<BalaTalentInterviewSession> {
  const profile = await getOrCreateBalaTalentProfile(userId);
  const questions = buildDefaultInterviewQuestions(input.track, input.difficulty);

  return runAuditedTransaction(pool, async (client) => {
    const id = `btint_${randomUUID()}`;
    const insertedRes = await client.query<InterviewSessionRow>(
      `INSERT INTO balatalent_interview_sessions
         (id, user_id, institution_id, target_role, track, difficulty, status, questions_json)
       VALUES ($1, $2, $3, $4, $5, $6, 'active', $7::jsonb)
       RETURNING id, user_id, institution_id, target_role, track, difficulty, status,
                 questions_json, rubric_scores_json, overall_score_pct, self_reflection,
                 completed_at, created_at, updated_at`,
      [id, userId, profile.institutionId, input.targetRole, input.track, input.difficulty, JSON.stringify(questions)],
    );
    const session = mapInterviewSession(insertedRes.rows[0]);
    await recordAuditEvent(client, {
      action: 'balatalent.interview_session_created',
      actor,
      organizationId: profile.institutionId,
      resourceId: session.id,
      metadata: {
        track: session.track,
        difficulty: session.difficulty,
      },
    });
    return session;
  });
}

export async function completeInterviewSession(
  userId: string,
  sessionId: string,
  input: CompleteInterviewSessionInput,
  actor: AuditActor,
): Promise<BalaTalentInterviewSession> {
  const scorePct = computeInterviewScorePct(input.rubricScores);

  return runAuditedTransaction(pool, async (client) => {
    const existingRes = await client.query<InterviewSessionRow>(
      `SELECT id, user_id, institution_id, target_role, track, difficulty, status,
              questions_json, rubric_scores_json, overall_score_pct, self_reflection,
              completed_at, created_at, updated_at
         FROM balatalent_interview_sessions
        WHERE id = $1 AND user_id = $2 AND removed_at IS NULL
        FOR UPDATE`,
      [sessionId, userId],
    );
    const current = existingRes.rows[0];
    if (!current) {
      throw new ResumeInterviewError(404, 'interview_session_not_found', 'Mock interview session not found.');
    }
    if (current.status === 'archived') {
      throw new ResumeInterviewError(409, 'interview_session_archived', 'Archived sessions cannot be completed.');
    }

    const updatedRes = await client.query<InterviewSessionRow>(
      `UPDATE balatalent_interview_sessions
          SET status = 'completed',
              rubric_scores_json = $3::jsonb,
              overall_score_pct = $4,
              self_reflection = $5,
              completed_at = now(),
              updated_at = now()
        WHERE id = $1 AND user_id = $2
      RETURNING id, user_id, institution_id, target_role, track, difficulty, status,
                questions_json, rubric_scores_json, overall_score_pct, self_reflection,
                completed_at, created_at, updated_at`,
      [sessionId, userId, JSON.stringify(input.rubricScores), scorePct, input.selfReflection],
    );

    const session = mapInterviewSession(updatedRes.rows[0]);
    await recordAuditEvent(client, {
      action: 'balatalent.interview_session_completed',
      actor,
      organizationId: current.institution_id,
      resourceId: session.id,
      metadata: {
        track: session.track,
        difficulty: session.difficulty,
        overall_score_pct: scorePct,
      },
    });
    return session;
  });
}

export async function archiveInterviewSession(
  userId: string,
  sessionId: string,
  actor: AuditActor,
): Promise<BalaTalentInterviewSession> {
  return runAuditedTransaction(pool, async (client) => {
    const existingRes = await client.query<InterviewSessionRow>(
      `SELECT id, user_id, institution_id, target_role, track, difficulty, status,
              questions_json, rubric_scores_json, overall_score_pct, self_reflection,
              completed_at, created_at, updated_at
         FROM balatalent_interview_sessions
        WHERE id = $1 AND user_id = $2 AND removed_at IS NULL
        FOR UPDATE`,
      [sessionId, userId],
    );
    const current = existingRes.rows[0];
    if (!current) {
      throw new ResumeInterviewError(404, 'interview_session_not_found', 'Mock interview session not found.');
    }
    if (current.status === 'archived') {
      return mapInterviewSession(current);
    }

    const updatedRes = await client.query<InterviewSessionRow>(
      `UPDATE balatalent_interview_sessions
          SET status = 'archived',
              updated_at = now()
        WHERE id = $1 AND user_id = $2
      RETURNING id, user_id, institution_id, target_role, track, difficulty, status,
                questions_json, rubric_scores_json, overall_score_pct, self_reflection,
                completed_at, created_at, updated_at`,
      [sessionId, userId],
    );

    const session = mapInterviewSession(updatedRes.rows[0]);
    await recordAuditEvent(client, {
      action: 'balatalent.interview_session_archived',
      actor,
      organizationId: current.institution_id,
      resourceId: session.id,
      metadata: {
        track: session.track,
      },
    });
    return session;
  });
}
