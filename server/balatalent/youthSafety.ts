import type { NextFunction, Response } from 'express';
import type { AuthenticatedRequest } from '../auth.js';
import { auditActor, recordRefusedAuditEvent } from '../audit.js';
import { pool } from '../db.js';
import type {
  AgeBand,
  BalaTalentCapabilities,
  BalaTalentProfile,
  ProfileVisibility,
  UpdateProfileInput,
} from './types.js';

export type YouthSafetyViolationCode =
  | 'MINOR_PROFILE_MUST_BE_PRIVATE'
  | 'MINOR_RECRUITMENT_FORBIDDEN'
  | 'DOB_AGE_BAND_MISMATCH'
  | 'INVALID_DATE_OF_BIRTH';

export class YouthSafetyViolationError extends Error {
  readonly status = 403;
  readonly code: YouthSafetyViolationCode;

  constructor(code: YouthSafetyViolationCode, message: string) {
    super(message);
    this.name = 'YouthSafetyViolationError';
    this.code = code;
  }
}

/**
 * Computes age band from an ISO YYYY-MM-DD date of birth using UTC calendar dates.
 * Fails closed on future or malformed dates.
 */
export function deriveAgeBandFromDob(dobIso: string, now: Date = new Date()): 'minor_under_18' | 'adult_18_plus' {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dobIso);
  if (!match) {
    throw new YouthSafetyViolationError('INVALID_DATE_OF_BIRTH', 'Date of birth must be in YYYY-MM-DD format.');
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const dobUtc = Date.UTC(year, month - 1, day);
  const check = new Date(dobUtc);
  if (
    Number.isNaN(dobUtc)
    || check.getUTCFullYear() !== year
    || check.getUTCMonth() !== month - 1
    || check.getUTCDate() !== day
  ) {
    throw new YouthSafetyViolationError('INVALID_DATE_OF_BIRTH', 'Date of birth is not a valid calendar date.');
  }
  const todayUtc = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  if (dobUtc > todayUtc) {
    throw new YouthSafetyViolationError('INVALID_DATE_OF_BIRTH', 'Date of birth cannot be in the future.');
  }
  const eighteenthBirthdayUtc = Date.UTC(year + 18, month - 1, day);
  return todayUtc >= eighteenthBirthdayUtc ? 'adult_18_plus' : 'minor_under_18';
}

/**
 * Pure capability evaluator (ADR-002):
 * - Learning, coding practice, and AI career mentorship are available to all authenticated learners.
 * - Recruitment, public portfolios, and employer discovery require age_band === 'adult_18_plus'.
 */
export function evaluateCapabilities(
  profile: Pick<BalaTalentProfile, 'ageBand' | 'guardianConsentStatus' | 'profileVisibility' | 'recruitmentEnabled'>,
): BalaTalentCapabilities {
  const isAdult = profile.ageBand === 'adult_18_plus';
  const recruitmentActive = isAdult && profile.recruitmentEnabled;
  return {
    ageBand: profile.ageBand,
    learningEnabled: true,
    codingPracticeEnabled: true,
    aiCareerMentorEnabled: true,
    recruitmentEligible: isAdult,
    recruitmentActive,
    publicPortfolioAllowed: isAdult,
    employerDiscoveryAllowed: recruitmentActive && profile.profileVisibility !== 'private',
    requiresAgeVerification: profile.ageBand === 'unknown',
  };
}

export interface ValidatedProfileUpdate {
  ageBand: AgeBand;
  dateOfBirth: string | null;
  profileVisibility: ProfileVisibility;
  recruitmentEnabled: boolean;
  headline: string;
  bio: string;
  changedFields: string[];
}

/**
 * Enforces ADR-002 youth-safety invariants before any profile mutation reaches PostgreSQL.
 */
export function validateProfileMutation(
  current: Pick<BalaTalentProfile, 'ageBand' | 'dateOfBirth' | 'profileVisibility' | 'recruitmentEnabled' | 'headline' | 'bio'>,
  patch: UpdateProfileInput,
  now: Date = new Date(),
): ValidatedProfileUpdate {
  const nextDob = patch.dateOfBirth !== undefined ? patch.dateOfBirth : current.dateOfBirth;
  let nextAgeBand: AgeBand = patch.ageBand ?? current.ageBand;

  if (nextDob !== null) {
    const derived = deriveAgeBandFromDob(nextDob, now);
    if (patch.ageBand !== undefined && patch.ageBand !== derived) {
      throw new YouthSafetyViolationError(
        'DOB_AGE_BAND_MISMATCH',
        'Declared age band does not match the provided date of birth.',
      );
    }
    nextAgeBand = derived;
  }

  let nextVisibility: ProfileVisibility = patch.profileVisibility ?? current.profileVisibility;
  let nextRecruitmentEnabled: boolean = patch.recruitmentEnabled ?? current.recruitmentEnabled;

  if (nextAgeBand !== 'adult_18_plus') {
    if (patch.profileVisibility !== undefined && patch.profileVisibility !== 'private') {
      throw new YouthSafetyViolationError(
        'MINOR_PROFILE_MUST_BE_PRIVATE',
        'Learner profiles for minors or unverified age accounts must remain private.',
      );
    }
    if (patch.recruitmentEnabled === true) {
      throw new YouthSafetyViolationError(
        'MINOR_RECRUITMENT_FORBIDDEN',
        'Recruitment and job-application features are restricted to verified 18+ learners.',
      );
    }
    // Automatically lock down if an existing profile transitions to minor/unknown.
    nextVisibility = 'private';
    nextRecruitmentEnabled = false;
  }

  const nextHeadline = patch.headline !== undefined ? patch.headline : current.headline;
  const nextBio = patch.bio !== undefined ? patch.bio : current.bio;

  const changedFields: string[] = [];
  if (nextAgeBand !== current.ageBand) changedFields.push('age_band');
  if (nextDob !== current.dateOfBirth) changedFields.push('date_of_birth');
  if (nextVisibility !== current.profileVisibility) changedFields.push('profile_visibility');
  if (nextRecruitmentEnabled !== current.recruitmentEnabled) changedFields.push('recruitment_enabled');
  if (nextHeadline !== current.headline) changedFields.push('headline');
  if (nextBio !== current.bio) changedFields.push('bio');

  return {
    ageBand: nextAgeBand,
    dateOfBirth: nextDob,
    profileVisibility: nextVisibility,
    recruitmentEnabled: nextRecruitmentEnabled,
    headline: nextHeadline,
    bio: nextBio,
    changedFields,
  };
}

/**
 * Reusable Express middleware for age-gated recruitment routes (Phases 096+).
 * Fails closed with HTTP 403 and records a denied audit event.
 */
export function requireAdultRecruitmentEligible(
  loadProfile: (userId: string) => Promise<Pick<BalaTalentProfile, 'id' | 'institutionId' | 'ageBand' | 'recruitmentEnabled'> | null>,
  targetCapability: string,
) {
  return async (request: AuthenticatedRequest, response: Response, next: NextFunction): Promise<void> => {
    try {
      const user = request.user;
      if (!user) {
        response.status(401).json({ error: 'Sign in is required.' });
        return;
      }
      const profile = await loadProfile(user.id);
      if (!profile || profile.ageBand !== 'adult_18_plus' || !profile.recruitmentEnabled) {
        await recordRefusedAuditEvent(pool, {
          action: 'balatalent.recruitment_gate_denied',
          outcome: 'denied',
          reasonCode: !profile || profile.ageBand !== 'adult_18_plus' ? 'age_gate_blocked' : 'recruitment_not_enabled',
          actor: auditActor(request),
          organizationId: profile?.institutionId ?? null,
          resourceId: profile?.id ?? user.id,
          metadata: {
            age_band: profile?.ageBand ?? 'unknown',
            target_capability: targetCapability,
          },
        });
        response.status(403).json({
          error: 'Recruitment features are available only to verified 18+ learners who have opted in.',
          code: 'RECRUITMENT_AGE_GATE_BLOCKED',
        });
        return;
      }
      next();
    } catch (error) {
      next(error);
    }
  };
}
