import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { type AuditActor, recordAuditEvent, runAuditedTransaction } from '../audit.js';
import { pool } from '../db.js';
import { getOrCreateBalaTalentProfile } from './profileService.js';

export class OnboardingError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = 'OnboardingError';
    this.status = status;
    this.code = code;
  }
}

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

export const WORK_MODE_OPTIONS = ['remote', 'hybrid', 'onsite'] as const;
export const WORK_SCHEDULE_OPTIONS = ['full_time', 'flexible', 'part_time'] as const;

const stringArray = (maxItems: number, maxLen: number) =>
  z.array(z.string().trim().min(1).max(maxLen)).max(maxItems);

export const saveCandidateOnboardingSchema = z.object({
  fullName: z.string().trim().max(120).optional(),
  currentCity: z.string().trim().max(120).optional(),
  candidateCategory: z.enum(CANDIDATE_CATEGORIES).optional(),
  educationLevel: z.string().trim().max(80).optional(),
  degreeOrQualification: z.string().trim().max(160).optional(),
  collegeOrUniversity: z.string().trim().max(200).optional(),
  specialization: z.string().trim().max(160).optional(),
  graduationYear: z.number().int().min(1970).max(2045).nullable().optional(),
  employmentStatus: z.string().trim().max(80).optional(),
  experienceLevel: z.enum(EXPERIENCE_LEVELS).optional(),
  preferredCareerDomain: z.string().trim().max(120).optional(),
  languages: stringArray(15, 40).optional(),
  careerObjectives: z.string().trim().max(1500).optional(),
  opportunityTypes: z.array(z.enum(OPPORTUNITY_TYPE_OPTIONS)).max(12).optional(),
  preferredIndustries: stringArray(15, 80).optional(),
  preferredJobRoles: stringArray(15, 100).optional(),
  preferredLocations: stringArray(15, 80).optional(),
  workModes: z.array(z.enum(WORK_MODE_OPTIONS)).max(3).optional(),
  expectedSalaryMin: z.number().int().min(0).max(100_000_000).nullable().optional(),
  expectedSalaryMax: z.number().int().min(0).max(100_000_000).nullable().optional(),
  expectedStipendMin: z.number().int().min(0).max(10_000_000).nullable().optional(),
  expectedStipendMax: z.number().int().min(0).max(10_000_000).nullable().optional(),
  salaryCurrency: z.string().trim().min(3).max(8).optional(),
  availability: z.string().trim().max(80).optional(),
  preferredInternshipDuration: z.string().trim().max(80).optional(),
  willingToRelocate: z.boolean().optional(),
  workSchedule: z.enum(WORK_SCHEDULE_OPTIONS).optional(),
  currentStep: z.number().int().min(1).max(6).optional(),
  markCompleted: z.boolean().optional(),
}).strict();

export type SaveCandidateOnboardingInput = z.infer<typeof saveCandidateOnboardingSchema>;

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
  workSchedule: (typeof WORK_SCHEDULE_OPTIONS)[number];
  currentStep: number;
  isCompleted: boolean;
  completedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

interface OnboardingRow {
  id: string;
  user_id: string;
  institution_id: string | null;
  full_name: string;
  current_city: string;
  candidate_category: CandidateCategory;
  education_level: string;
  degree_or_qualification: string;
  college_or_university: string;
  specialization: string;
  graduation_year: number | null;
  employment_status: string;
  experience_level: ExperienceLevel;
  preferred_career_domain: string;
  languages: string[];
  career_objectives: string;
  opportunity_types: string[];
  preferred_industries: string[];
  preferred_job_roles: string[];
  preferred_locations: string[];
  work_modes: string[];
  expected_salary_min: number | null;
  expected_salary_max: number | null;
  expected_stipend_min: number | null;
  expected_stipend_max: number | null;
  salary_currency: string;
  availability: string;
  preferred_internship_duration: string;
  willing_to_relocate: boolean;
  work_schedule: (typeof WORK_SCHEDULE_OPTIONS)[number];
  current_step: number;
  completed_at: Date | string | null;
  created_at: Date | string;
  updated_at: Date | string;
}

const SELECT_COLUMNS = `id, user_id, institution_id, full_name, current_city, candidate_category,
  education_level, degree_or_qualification, college_or_university, specialization, graduation_year,
  employment_status, experience_level, preferred_career_domain, languages, career_objectives,
  opportunity_types, preferred_industries, preferred_job_roles, preferred_locations, work_modes,
  expected_salary_min, expected_salary_max, expected_stipend_min, expected_stipend_max,
  salary_currency, availability, preferred_internship_duration, willing_to_relocate,
  work_schedule, current_step, completed_at, created_at, updated_at`;

function toIso(value: Date | string | null): string | null {
  if (value === null || value === undefined) return null;
  return value instanceof Date ? value.toISOString() : String(value);
}

function asStringArray(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : [];
}

function mapRow(row: OnboardingRow): CandidateOnboardingRecord {
  const completedAt = toIso(row.completed_at);
  return {
    id: row.id,
    userId: row.user_id,
    institutionId: row.institution_id,
    fullName: row.full_name,
    currentCity: row.current_city,
    candidateCategory: row.candidate_category,
    educationLevel: row.education_level,
    degreeOrQualification: row.degree_or_qualification,
    collegeOrUniversity: row.college_or_university,
    specialization: row.specialization,
    graduationYear: row.graduation_year === null ? null : Number(row.graduation_year),
    employmentStatus: row.employment_status,
    experienceLevel: row.experience_level,
    preferredCareerDomain: row.preferred_career_domain,
    languages: asStringArray(row.languages),
    careerObjectives: row.career_objectives,
    opportunityTypes: asStringArray(row.opportunity_types),
    preferredIndustries: asStringArray(row.preferred_industries),
    preferredJobRoles: asStringArray(row.preferred_job_roles),
    preferredLocations: asStringArray(row.preferred_locations),
    workModes: asStringArray(row.work_modes),
    expectedSalaryMin: row.expected_salary_min === null ? null : Number(row.expected_salary_min),
    expectedSalaryMax: row.expected_salary_max === null ? null : Number(row.expected_salary_max),
    expectedStipendMin: row.expected_stipend_min === null ? null : Number(row.expected_stipend_min),
    expectedStipendMax: row.expected_stipend_max === null ? null : Number(row.expected_stipend_max),
    salaryCurrency: row.salary_currency,
    availability: row.availability,
    preferredInternshipDuration: row.preferred_internship_duration,
    willingToRelocate: row.willing_to_relocate === true,
    workSchedule: row.work_schedule,
    currentStep: Number(row.current_step),
    isCompleted: completedAt !== null,
    completedAt,
    createdAt: toIso(row.created_at)!,
    updatedAt: toIso(row.updated_at)!,
  };
}

export async function getOrCreateCandidateOnboarding(userId: string): Promise<CandidateOnboardingRecord> {
  const existing = await pool.query<OnboardingRow>(
    `SELECT ${SELECT_COLUMNS}
       FROM balatalent_candidate_onboarding
      WHERE user_id = $1 AND removed_at IS NULL
      LIMIT 1`,
    [userId],
  );
  if (existing.rows[0]) {
    return mapRow(existing.rows[0]);
  }
  const profile = await getOrCreateBalaTalentProfile(userId);
  const id = `btonb_${randomUUID()}`;
  const inserted = await pool.query<OnboardingRow>(
    `INSERT INTO balatalent_candidate_onboarding (id, user_id, institution_id)
     VALUES ($1, $2, $3)
     ON CONFLICT (user_id) DO UPDATE SET updated_at = balatalent_candidate_onboarding.updated_at
     RETURNING ${SELECT_COLUMNS}`,
    [id, userId, profile.institutionId],
  );
  return mapRow(inserted.rows[0]);
}

export async function saveCandidateOnboarding(
  userId: string,
  input: SaveCandidateOnboardingInput,
  actor: AuditActor,
): Promise<CandidateOnboardingRecord> {
  if (
    input.expectedSalaryMin != null
    && input.expectedSalaryMax != null
    && input.expectedSalaryMin > input.expectedSalaryMax
  ) {
    throw new OnboardingError(400, 'invalid_salary_range', 'Minimum expected salary cannot exceed maximum expected salary.');
  }
  if (
    input.expectedStipendMin != null
    && input.expectedStipendMax != null
    && input.expectedStipendMin > input.expectedStipendMax
  ) {
    throw new OnboardingError(400, 'invalid_stipend_range', 'Minimum expected stipend cannot exceed maximum expected stipend.');
  }

  const current = await getOrCreateCandidateOnboarding(userId);

  return runAuditedTransaction(pool, async (client) => {
    const next = {
      fullName: input.fullName ?? current.fullName,
      currentCity: input.currentCity ?? current.currentCity,
      candidateCategory: input.candidateCategory ?? current.candidateCategory,
      educationLevel: input.educationLevel ?? current.educationLevel,
      degreeOrQualification: input.degreeOrQualification ?? current.degreeOrQualification,
      collegeOrUniversity: input.collegeOrUniversity ?? current.collegeOrUniversity,
      specialization: input.specialization ?? current.specialization,
      graduationYear: input.graduationYear !== undefined ? input.graduationYear : current.graduationYear,
      employmentStatus: input.employmentStatus ?? current.employmentStatus,
      experienceLevel: input.experienceLevel ?? current.experienceLevel,
      preferredCareerDomain: input.preferredCareerDomain ?? current.preferredCareerDomain,
      languages: input.languages ?? current.languages,
      careerObjectives: input.careerObjectives ?? current.careerObjectives,
      opportunityTypes: input.opportunityTypes ?? current.opportunityTypes,
      preferredIndustries: input.preferredIndustries ?? current.preferredIndustries,
      preferredJobRoles: input.preferredJobRoles ?? current.preferredJobRoles,
      preferredLocations: input.preferredLocations ?? current.preferredLocations,
      workModes: input.workModes ?? current.workModes,
      expectedSalaryMin: input.expectedSalaryMin !== undefined ? input.expectedSalaryMin : current.expectedSalaryMin,
      expectedSalaryMax: input.expectedSalaryMax !== undefined ? input.expectedSalaryMax : current.expectedSalaryMax,
      expectedStipendMin: input.expectedStipendMin !== undefined ? input.expectedStipendMin : current.expectedStipendMin,
      expectedStipendMax: input.expectedStipendMax !== undefined ? input.expectedStipendMax : current.expectedStipendMax,
      salaryCurrency: (input.salaryCurrency ?? current.salaryCurrency).toUpperCase(),
      availability: input.availability ?? current.availability,
      preferredInternshipDuration: input.preferredInternshipDuration ?? current.preferredInternshipDuration,
      willingToRelocate: input.willingToRelocate ?? current.willingToRelocate,
      workSchedule: input.workSchedule ?? current.workSchedule,
      currentStep: input.currentStep ?? current.currentStep,
    };

    const setCompleted = input.markCompleted === true && !current.completedAt;
    const { rows } = await client.query<OnboardingRow>(
      `UPDATE balatalent_candidate_onboarding
          SET full_name = $2,
              current_city = $3,
              candidate_category = $4,
              education_level = $5,
              degree_or_qualification = $6,
              college_or_university = $7,
              specialization = $8,
              graduation_year = $9,
              employment_status = $10,
              experience_level = $11,
              preferred_career_domain = $12,
              languages = $13::text[],
              career_objectives = $14,
              opportunity_types = $15::text[],
              preferred_industries = $16::text[],
              preferred_job_roles = $17::text[],
              preferred_locations = $18::text[],
              work_modes = $19::text[],
              expected_salary_min = $20,
              expected_salary_max = $21,
              expected_stipend_min = $22,
              expected_stipend_max = $23,
              salary_currency = $24,
              availability = $25,
              preferred_internship_duration = $26,
              willing_to_relocate = $27,
              work_schedule = $28,
              current_step = $29,
              completed_at = CASE WHEN $30 THEN COALESCE(completed_at, now()) ELSE completed_at END,
              updated_at = now()
        WHERE user_id = $1 AND removed_at IS NULL
      RETURNING ${SELECT_COLUMNS}`,
      [
        userId,
        next.fullName,
        next.currentCity,
        next.candidateCategory,
        next.educationLevel,
        next.degreeOrQualification,
        next.collegeOrUniversity,
        next.specialization,
        next.graduationYear,
        next.employmentStatus,
        next.experienceLevel,
        next.preferredCareerDomain,
        next.languages,
        next.careerObjectives,
        next.opportunityTypes,
        next.preferredIndustries,
        next.preferredJobRoles,
        next.preferredLocations,
        next.workModes,
        next.expectedSalaryMin,
        next.expectedSalaryMax,
        next.expectedStipendMin,
        next.expectedStipendMax,
        next.salaryCurrency,
        next.availability,
        next.preferredInternshipDuration,
        next.willingToRelocate,
        next.workSchedule,
        next.currentStep,
        setCompleted,
      ],
    );

    const saved = mapRow(rows[0]);
    await recordAuditEvent(client, {
      action: 'balatalent.onboarding_updated',
      actor,
      organizationId: saved.institutionId,
      resourceId: saved.id,
      metadata: {
        current_step: saved.currentStep,
        candidate_category: saved.candidateCategory,
        completed: saved.isCompleted,
      },
    });
    return saved;
  });
}
