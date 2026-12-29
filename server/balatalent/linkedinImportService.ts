import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { type AuditActor, recordAuditEvent, runAuditedTransaction } from '../audit.js';
import { pool } from '../db.js';
import { getThroughEgressWithResponse, parseEgressAddress } from '../egressTransport.js';
import { getOrCreateCandidateOnboarding, saveCandidateOnboarding, type ExperienceLevel } from './onboardingService.js';
import { getOrCreateBalaTalentProfile } from './profileService.js';
import {
  getOrCreateLearnerResume,
  type ResumeEducationEntry,
  type ResumeExperienceEntry,
  upsertLearnerResume,
} from './resumeInterviewService.js';
import { normalizeSkillName, type SkillCategory } from './skillProfileService.js';

const DEFAULT_TIMEOUT_MS = 20_000;

export class LinkedInImportError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = 'LinkedInImportError';
    this.status = status;
    this.code = code;
  }
}

export const linkedInImportRequestSchema = z.object({
  profileUrlOrUsername: z.string().trim().min(2).max(300),
  overwriteExisting: z.boolean().default(false),
}).strict();

export type LinkedInImportRequest = z.infer<typeof linkedInImportRequestSchema>;

interface RawLinkedInDate {
  year?: number;
  month?: number;
  day?: number;
}

interface RawLinkedInEducation {
  schoolName?: string;
  degree?: string;
  fieldOfStudy?: string;
  grade?: string;
  start?: RawLinkedInDate;
  end?: RawLinkedInDate;
}

interface RawLinkedInPosition {
  companyName?: string;
  companyIndustry?: string;
  title?: string;
  location?: string;
  description?: string;
  start?: RawLinkedInDate;
  end?: RawLinkedInDate;
}

interface RawLinkedInSkill {
  name?: string;
  passedSkillAssessment?: boolean;
  endorsementsCount?: number;
}

export interface RawLinkedInProfilePayload {
  username?: string;
  firstName?: string;
  lastName?: string;
  headline?: string;
  summary?: string;
  geo?: {
    country?: string;
    city?: string;
    full?: string;
    countryCode?: string;
  };
  educations?: RawLinkedInEducation[];
  position?: RawLinkedInPosition[];
  fullPositions?: RawLinkedInPosition[];
  skills?: RawLinkedInSkill[];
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

function resolveRawEgressAddress(env: NodeJS.ProcessEnv = process.env): string {
  return (
    env.BALATALENT_EGRESS_PROXY
    || env.EGRESS_PROXY_ADDRESS
    || env.RESEND_EGRESS_ADDRESS
    || env.RESEND_EGRESS_PROXY
    || ''
  ).trim();
}

function resolveLinkedInConfig(env: NodeJS.ProcessEnv = process.env): {
  apiKey: string;
  host: string;
  endpointPath: string;
  queryParam: string;
} | null {
  const apiKey = env.LINKEDIN_RAPIDAPI_KEY?.trim() ?? '';
  const host = env.LINKEDIN_RAPIDAPI_HOST?.trim().toLowerCase() ?? '';
  if (!apiKey || !host || !/^[a-z0-9.-]+\.[a-z]{2,}$/.test(host)) {
    return null;
  }
  const rawPath = (env.LINKEDIN_RAPIDAPI_PATH?.trim() || '/');
  const endpointPath = rawPath.startsWith('/') ? rawPath : `/${rawPath}`;
  const queryParam = env.LINKEDIN_RAPIDAPI_QUERY_PARAM?.trim() || 'username';
  return { apiKey, host, endpointPath, queryParam };
}

export function getLinkedInImportStatus(env: NodeJS.ProcessEnv = process.env): LinkedInImportStatus {
  const cfg = resolveLinkedInConfig(env);
  const rawEgress = resolveRawEgressAddress(env);
  const parsedEgress = rawEgress ? parseEgressAddress(rawEgress) : null;
  return {
    configured: cfg !== null && (!rawEgress || parsedEgress !== null),
    hostConfigured: Boolean(env.LINKEDIN_RAPIDAPI_HOST?.trim()),
    viaEgressProxy: parsedEgress !== null,
  };
}

/**
 * Pure helper: accepts either a LinkedIn username (`adamselipsky`) or a full LinkedIn
 * profile URL (`https://www.linkedin.com/in/adamselipsky/`) and returns the clean username.
 */
export function parseLinkedInUsername(rawInput: string): string {
  const trimmed = rawInput.trim();
  if (!trimmed) {
    throw new LinkedInImportError(400, 'invalid_linkedin_identifier', 'Provide a LinkedIn username or profile URL.');
  }

  if (/^https?:\/\//i.test(trimmed) || trimmed.toLowerCase().includes('linkedin.com/')) {
    const withProtocol = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
    let parsed: URL;
    try {
      parsed = new URL(withProtocol);
    } catch {
      throw new LinkedInImportError(400, 'invalid_linkedin_url', 'LinkedIn profile URL is malformed.');
    }
    const hostname = parsed.hostname.toLowerCase();
    if (hostname !== 'linkedin.com' && !hostname.endsWith('.linkedin.com')) {
      throw new LinkedInImportError(400, 'invalid_linkedin_url', 'URL must point to linkedin.com/in/<username>.');
    }
    const match = /^\/in\/([A-Za-z0-9._%-]{2,100})/i.exec(parsed.pathname);
    if (!match) {
      throw new LinkedInImportError(400, 'invalid_linkedin_url', 'LinkedIn profile URL must follow https://www.linkedin.com/in/<username>.');
    }
    return decodeURIComponent(match[1]).replace(/\/+$/, '');
  }

  const handle = trimmed.replace(/^@/, '');
  if (!/^[A-Za-z0-9._-]{2,100}$/.test(handle)) {
    throw new LinkedInImportError(400, 'invalid_linkedin_username', 'LinkedIn username contains unsupported characters.');
  }
  return handle;
}

function validYear(value: unknown): number | null {
  if (typeof value !== 'number' || !Number.isInteger(value)) return null;
  return value >= 1970 && value <= 2045 ? value : null;
}

function formatPositionPeriod(start?: RawLinkedInDate, end?: RawLinkedInDate): string {
  const startYear = validYear(start?.year);
  const endYear = validYear(end?.year);
  if (!startYear && !endYear) return '';
  const startLabel = startYear
    ? (start?.month && start.month >= 1 && start.month <= 12 ? `${start.month}/${startYear}` : String(startYear))
    : '';
  const endLabel = endYear
    ? (end?.month && end.month >= 1 && end.month <= 12 ? `${end.month}/${endYear}` : String(endYear))
    : 'Present';
  return startLabel ? `${startLabel} – ${endLabel}` : endLabel;
}

function splitHighlights(description?: string): string[] {
  if (!description || typeof description !== 'string') return [];
  const cleaned = description.trim();
  if (!cleaned) return [];
  const lines = cleaned
    .split(/\r?\n|(?<=[.!?])\s+/)
    .map((line) => line.replace(/^[-•*]\s*/, '').trim())
    .filter((line) => line.length >= 8)
    .map((line) => line.slice(0, 240));
  return lines.slice(0, 6);
}

function inferSkillCategory(skillName: string): SkillCategory {
  const lower = skillName.toLowerCase();
  if (/\b(javascript|typescript|python|java|c\+\+|react|node|sql|html|css|golang|rust|kotlin|swift|git)\b/.test(lower)) return 'programming_development';
  if (/\b(ai|machine learning|deep learning|llm|nlp|computer vision|generative)\b/.test(lower)) return 'artificial_intelligence';
  if (/\b(data science|analytics|tableau|power bi|pandas|statistics|spark)\b/.test(lower)) return 'data_science';
  if (/\b(aws|azure|gcp|cloud|kubernetes|docker|devops|terraform|saas)\b/.test(lower)) return 'cloud_computing';
  if (/\b(security|cyber|penetration|soc|owasp|siem)\b/.test(lower)) return 'cybersecurity';
  if (/\b(ui|ux|figma|design|wireframe|prototype)\b/.test(lower)) return 'design_ui_ux';
  if (/\b(marketing|seo|sem|growth|go-to-market|brand)\b/.test(lower)) return 'digital_marketing';
  if (/\b(sales|business development|partnerships|crm)\b/.test(lower)) return 'sales';
  if (/\b(finance|accounting|m&a|mergers|valuation|audit)\b/.test(lower)) return 'finance';
  if (/\b(hr|recruiting|talent|human resources)\b/.test(lower)) return 'human_resources';
  if (/\b(management|leadership|strategy|program management|product management|entrepreneurship|start-ups)\b/.test(lower)) return 'management';
  if (/\b(operations|supply chain|logistics)\b/.test(lower)) return 'operations';
  return 'other';
}

function inferExperienceLevelFromPositions(positions: readonly RawLinkedInPosition[]): ExperienceLevel {
  const years = positions
    .map((p) => validYear(p.start?.year))
    .filter((y): y is number => y !== null);
  if (years.length === 0) return 'entry';
  const earliest = Math.min(...years);
  const span = Math.max(0, new Date().getUTCFullYear() - earliest);
  if (span >= 10) return 'lead';
  if (span >= 6) return 'senior';
  if (span >= 3) return 'mid';
  if (span >= 1) return 'junior';
  return 'entry';
}

/**
 * Pure mapper: transforms a RapidAPI Real-Time LinkedIn profile payload into
 * normalized BalaTalent onboarding, resume, and candidate skill data.
 * Expiring `media.licdn.com` image URLs are intentionally ignored.
 */
export function normalizeLinkedInPayload(
  payload: RawLinkedInProfilePayload,
  fallbackUsername: string,
): {
  username: string;
  fullName: string;
  headline: string;
  summary: string;
  city: string;
  preferredDomain: string;
  experienceLevel: ExperienceLevel;
  education: ResumeEducationEntry[];
  experience: ResumeExperienceEntry[];
  skills: Array<{ skillName: string; category: SkillCategory }>;
  linkedInProfileUrl: string;
} {
  const username = (payload.username?.trim() || fallbackUsername).slice(0, 100);
  const fullName = [payload.firstName?.trim(), payload.lastName?.trim()]
    .filter(Boolean)
    .join(' ')
    .slice(0, 120);
  const headline = (payload.headline ?? '').trim().slice(0, 120);
  const summary = (payload.summary ?? '').trim().slice(0, 1200);
  const city = (payload.geo?.city?.trim() || payload.geo?.full?.trim() || payload.geo?.country?.trim() || '').slice(0, 120);

  const education: ResumeEducationEntry[] = (Array.isArray(payload.educations) ? payload.educations : [])
    .filter((e) => Boolean(e?.schoolName?.trim()))
    .slice(0, 10)
    .map((e) => ({
      institution: String(e.schoolName ?? '').trim().slice(0, 160),
      degree: (String(e.degree ?? '').trim() || 'Degree').slice(0, 160),
      field: String(e.fieldOfStudy ?? '').trim().slice(0, 120),
      startYear: validYear(e.start?.year),
      endYear: validYear(e.end?.year),
      scoreLabel: String(e.grade ?? '').trim().slice(0, 40),
    }));

  const rawPositions = Array.isArray(payload.fullPositions) && payload.fullPositions.length > 0
    ? payload.fullPositions
    : Array.isArray(payload.position)
      ? payload.position
      : [];

  const experience: ResumeExperienceEntry[] = rawPositions
    .filter((p) => Boolean(p?.companyName?.trim() || p?.title?.trim()))
    .slice(0, 15)
    .map((p) => ({
      organization: (String(p.companyName ?? '').trim() || 'Organization').slice(0, 160),
      role: (String(p.title ?? '').trim() || 'Role').slice(0, 160),
      period: formatPositionPeriod(p.start, p.end).slice(0, 80),
      highlights: splitHighlights(p.description),
    }));

  const preferredDomain = (
    rawPositions.find((p) => p.companyIndustry?.trim())?.companyIndustry?.trim()
    || ''
  ).slice(0, 120);

  const dedupSkills = new Map<string, { skillName: string; category: SkillCategory }>();
  for (const s of Array.isArray(payload.skills) ? payload.skills : []) {
    const clean = typeof s?.name === 'string' ? s.name.trim() : '';
    const key = normalizeSkillName(clean);
    if (!key || dedupSkills.has(key)) continue;
    dedupSkills.set(key, { skillName: clean.slice(0, 100), category: inferSkillCategory(clean) });
  }

  return {
    username,
    fullName,
    headline,
    summary,
    city,
    preferredDomain,
    experienceLevel: inferExperienceLevelFromPositions(rawPositions),
    education,
    experience,
    skills: Array.from(dedupSkills.values()).slice(0, 50),
    linkedInProfileUrl: `https://www.linkedin.com/in/${encodeURIComponent(username)}/`,
  };
}

export async function importLinkedInProfile(
  userId: string,
  input: LinkedInImportRequest,
  actor: AuditActor,
  env: NodeJS.ProcessEnv = process.env,
): Promise<LinkedInImportResult> {
  const cfg = resolveLinkedInConfig(env);
  if (!cfg) {
    throw new LinkedInImportError(
      503,
      'linkedin_import_unconfigured',
      'LinkedIn Profile Import is unavailable until LINKEDIN_RAPIDAPI_HOST and LINKEDIN_RAPIDAPI_KEY are configured.',
    );
  }

  const rawEgress = resolveRawEgressAddress(env);
  const egress = rawEgress ? parseEgressAddress(rawEgress) : null;
  if (rawEgress && !egress) {
    throw new LinkedInImportError(503, 'egress_misconfigured', 'Egress proxy configuration is invalid.');
  }

  const username = parseLinkedInUsername(input.profileUrlOrUsername);
  const url = new URL(`https://${cfg.host}${cfg.endpointPath}`);
  if (cfg.queryParam === 'url') {
    url.searchParams.set('url', `https://www.linkedin.com/in/${username}/`);
  } else {
    url.searchParams.set(cfg.queryParam, username);
  }

  const headers: Record<string, string> = {
    Accept: 'application/json',
    'x-rapidapi-host': cfg.host,
    'x-rapidapi-key': cfg.apiKey,
  };

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), DEFAULT_TIMEOUT_MS);
  let statusCode = 0;
  let responseBody = '';
  try {
    if (egress) {
      const res = await getThroughEgressWithResponse(egress, url, headers, controller.signal);
      statusCode = res.status;
      responseBody = res.body;
    } else {
      const res = await fetch(url, { method: 'GET', headers, signal: controller.signal });
      statusCode = res.status;
      responseBody = await res.text();
    }
  } catch (error) {
    const isAbort = error instanceof Error && (error.name === 'AbortError' || error.message === 'aborted');
    throw new LinkedInImportError(
      503,
      isAbort ? 'linkedin_upstream_timeout' : 'linkedin_upstream_unreachable',
      isAbort
        ? 'Timed out waiting for the LinkedIn profile service.'
        : 'Unable to reach the LinkedIn profile service.',
    );
  } finally {
    clearTimeout(timer);
  }

  if (statusCode === 404) {
    throw new LinkedInImportError(404, 'linkedin_profile_not_found', 'No public LinkedIn profile matched that username or URL.');
  }
  if (statusCode < 200 || statusCode >= 300) {
    throw new LinkedInImportError(503, 'linkedin_upstream_error', `LinkedIn profile service returned HTTP ${statusCode}.`);
  }

  let parsedPayload: RawLinkedInProfilePayload;
  try {
    const raw = JSON.parse(responseBody) as { data?: RawLinkedInProfilePayload } & RawLinkedInProfilePayload;
    parsedPayload = raw.data && typeof raw.data === 'object' ? raw.data : raw;
  } catch {
    throw new LinkedInImportError(503, 'linkedin_malformed_response', 'LinkedIn profile service returned malformed JSON.');
  }

  if (!parsedPayload || (!parsedPayload.firstName && !parsedPayload.lastName && !parsedPayload.headline && !parsedPayload.skills)) {
    throw new LinkedInImportError(404, 'linkedin_profile_empty', 'No importable profile fields were returned for that LinkedIn handle.');
  }

  const normalized = normalizeLinkedInPayload(parsedPayload, username);
  const profile = await getOrCreateBalaTalentProfile(userId);
  const currentOnboarding = await getOrCreateCandidateOnboarding(userId);
  const currentResume = await getOrCreateLearnerResume(userId);

  const primaryEdu = normalized.education[0];
  await saveCandidateOnboarding(
    userId,
    {
      fullName: input.overwriteExisting || !currentOnboarding.fullName ? normalized.fullName : undefined,
      currentCity: input.overwriteExisting || !currentOnboarding.currentCity ? normalized.city : undefined,
      collegeOrUniversity: (input.overwriteExisting || !currentOnboarding.collegeOrUniversity) && primaryEdu
        ? primaryEdu.institution
        : undefined,
      degreeOrQualification: (input.overwriteExisting || !currentOnboarding.degreeOrQualification) && primaryEdu
        ? primaryEdu.degree
        : undefined,
      specialization: (input.overwriteExisting || !currentOnboarding.specialization) && primaryEdu?.field
        ? primaryEdu.field
        : undefined,
      graduationYear: (input.overwriteExisting || !currentOnboarding.graduationYear) && primaryEdu?.endYear
        ? primaryEdu.endYear
        : undefined,
      preferredCareerDomain: (input.overwriteExisting || !currentOnboarding.preferredCareerDomain) && normalized.preferredDomain
        ? normalized.preferredDomain
        : undefined,
      experienceLevel: input.overwriteExisting ? normalized.experienceLevel : undefined,
      careerObjectives: (input.overwriteExisting || !currentOnboarding.careerObjectives) && normalized.summary
        ? normalized.summary
        : undefined,
    },
    actor,
  );

  const existingLinks = currentResume.links.filter((l) => l.label.toLowerCase() !== 'linkedin');
  await upsertLearnerResume(
    userId,
    {
      fullNameDisplay: input.overwriteExisting || !currentResume.fullNameDisplay ? normalized.fullName : undefined,
      targetRole: input.overwriteExisting || !currentResume.targetRole ? normalized.headline : undefined,
      locationLabel: input.overwriteExisting || !currentResume.locationLabel ? normalized.city : undefined,
      summary: input.overwriteExisting || !currentResume.summary ? normalized.summary : undefined,
      education: input.overwriteExisting || currentResume.education.length === 0 ? normalized.education : undefined,
      experience: input.overwriteExisting || currentResume.experience.length === 0 ? normalized.experience : undefined,
      links: [...existingLinks, { label: 'LinkedIn', url: normalized.linkedInProfileUrl }].slice(0, 8),
    },
    actor,
  );

  // Insert imported skills strictly as `ai_inferred` so candidate explicitly reviews & confirms them (ADR-004).
  let skillsImported = 0;
  await runAuditedTransaction(pool, async (client) => {
    for (const skill of normalized.skills) {
      const normalizedName = normalizeSkillName(skill.skillName);
      if (!normalizedName) continue;
      const res = await client.query(
        `INSERT INTO balatalent_candidate_skills
           (id, user_id, institution_id, skill_name, normalized_name, category, source_kind, proficiency, years_experience)
         VALUES ($1, $2, $3, $4, $5, $6, 'ai_inferred', 'beginner', 0)
         ON CONFLICT (user_id, normalized_name) DO NOTHING`,
        [`btcsk_${randomUUID()}`, userId, profile.institutionId, skill.skillName, normalizedName, skill.category],
      );
      if ((res.rowCount ?? 0) > 0) skillsImported += 1;
    }

    await recordAuditEvent(client, {
      action: 'balatalent.linkedin_profile_imported',
      actor,
      organizationId: profile.institutionId,
      resourceId: profile.id,
      metadata: {
        skills_imported: skillsImported,
        positions_imported: normalized.experience.length,
        educations_imported: normalized.education.length,
      },
    });
  });

  return {
    username: normalized.username,
    fullName: normalized.fullName,
    headline: normalized.headline,
    city: normalized.city,
    educationsImported: normalized.education.length,
    positionsImported: normalized.experience.length,
    skillsImported,
    note: 'Imported skills are marked for your review before confirmation. Expiring external avatar URLs were not stored.',
  };
}
