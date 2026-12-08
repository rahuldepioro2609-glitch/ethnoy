// Strict allow-list validation and resolution for post-login Student (`candidate`) redirects.
// Prevents open redirects by accepting ONLY validated exam codes or allow-listed internal service keys.

export const CANDIDATE_REDIRECT_INTENT_KEY = 'eltnoy:candidate-redirect-intent';

export const ALLOWED_CANDIDATE_SERVICES = [
  'admit-card',
  'results',
  'scholarship',
  'free-education',
  'job',
  'member',
] as const;

export type CandidateServiceIntent = (typeof ALLOWED_CANDIDATE_SERVICES)[number];

export type CandidateRedirectIntent =
  | { exam: string }
  | { service: CandidateServiceIntent };

export type NgoStudentTab = 'profile' | 'applications' | 'documents' | 'notifications';
export type NgoStudentProgramType = 'scholarship' | 'free_education' | 'job';

export type ResolvedCandidateDestination =
  | { section: 'dashboard' }
  | { section: 'apply-exam'; examCode: string }
  | { section: 'admit-cards' }
  | { section: 'results' }
  | { section: 'ngo-programs'; ngoInitialTab: NgoStudentTab; ngoInitialProgram?: NgoStudentProgramType };

const EXAM_CODE_RE = /^[A-Za-z0-9._-]{1,100}$/;
const ALLOWED_SERVICE_SET = new Set<string>(ALLOWED_CANDIDATE_SERVICES);

export function isAllowedCandidateService(value: unknown): value is CandidateServiceIntent {
  return typeof value === 'string' && ALLOWED_SERVICE_SET.has(value);
}

export function isValidCandidateExamCode(value: unknown): value is string {
  return typeof value === 'string' && EXAM_CODE_RE.test(value) && !value.includes('..');
}

/**
 * Extracts a validated redirect intent from URL query parameters on `/login/candidate`.
 * Any arbitrary URL, protocol-relative path, path traversal, or unknown service is rejected (returns null).
 */
export function parseCandidateRedirectIntentFromSearch(search: string): CandidateRedirectIntent | null {
  const params = new URLSearchParams(search);
  const exam = params.get('exam')?.trim() ?? '';
  if (exam.length > 0) {
    return isValidCandidateExamCode(exam) ? { exam } : null;
  }
  const service = params.get('service')?.trim() ?? '';
  if (service.length > 0) {
    return isAllowedCandidateService(service) ? { service } : null;
  }
  return null;
}

/**
 * Parses and re-validates a stored JSON string from `sessionStorage`.
 * Returns null if the payload is missing, malformed, or tampered with.
 */
export function parseStoredCandidateRedirectIntent(raw: string | null): CandidateRedirectIntent | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null;
    const record = parsed as Record<string, unknown>;
    if (record.exam !== undefined) {
      return isValidCandidateExamCode(record.exam) ? { exam: record.exam } : null;
    }
    if (record.service !== undefined) {
      return isAllowedCandidateService(record.service) ? { service: record.service } : null;
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * Maps a validated redirect intent to an internal authorized Student dashboard section.
 * Returns `{ section: 'dashboard' }` when no valid intent is present (normal login fallback).
 */
export function resolveCandidateRedirectDestination(
  intent: CandidateRedirectIntent | null,
): ResolvedCandidateDestination {
  if (!intent) return { section: 'dashboard' };
  if ('exam' in intent) {
    return isValidCandidateExamCode(intent.exam)
      ? { section: 'apply-exam', examCode: intent.exam }
      : { section: 'dashboard' };
  }
  switch (intent.service) {
    case 'admit-card':
      return { section: 'admit-cards' };
    case 'results':
      return { section: 'results' };
    case 'scholarship':
      return { section: 'ngo-programs', ngoInitialTab: 'applications', ngoInitialProgram: 'scholarship' };
    case 'free-education':
      return { section: 'ngo-programs', ngoInitialTab: 'applications', ngoInitialProgram: 'free_education' };
    case 'job':
      return { section: 'ngo-programs', ngoInitialTab: 'applications', ngoInitialProgram: 'job' };
    case 'member':
      return { section: 'ngo-programs', ngoInitialTab: 'profile' };
    default:
      return { section: 'dashboard' };
  }
}
