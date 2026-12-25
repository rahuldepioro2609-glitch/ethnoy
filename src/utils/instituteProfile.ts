// My Institute profile: the fields an Institute may ask to change, their validation, and the request workflow rules.
// Shared by the server (server/instituteProfile.ts) and the screens. No React.
import { z } from 'zod';

export type ProfileSource = 'users' | 'identity';
export interface ProfileFieldDef {
  key: string; label: string; group: ProfileGroup; source: ProfileSource; column: string;
  schema: z.ZodType<string>; placeholder?: string; multiline?: boolean; inputType?: 'text' | 'email' | 'tel' | 'url' | 'date';
}
export type ProfileGroup = 'details' | 'address' | 'contact' | 'head' | 'authorized';
export const PROFILE_GROUPS: ReadonlyArray<{ key: ProfileGroup; label: string; request: string }> = [
  { key: 'details', label: 'Organisation details', request: 'Update Organisation Details' },
  { key: 'address', label: 'Registered address', request: 'Update Registered Address' },
  { key: 'contact', label: 'Official contact', request: 'Update Contact Details' },
  { key: 'head', label: 'Principal / head of organisation', request: 'Update Principal / Head Details' },
  { key: 'authorized', label: 'Authorized official', request: 'Update Authorized Official Details' },
];

const text = (min: number, max: number) => z.string().trim().min(min, `At least ${min} characters.`).max(max, `At most ${max} characters.`);
const name = (max: number) => text(2, max).regex(/^[\p{L}\p{M} .,'&()/-]+$/u, 'Letters, spaces and . , \' & ( ) / - only.');
const phone = z.string().trim().regex(/^\+?[0-9][0-9 -]{6,19}$/, 'Use digits, spaces, - and an optional leading +.');
const email = z.string().trim().toLowerCase().email('Enter a valid e-mail address.').max(254);
const istToday = () => new Date(Date.now() + 330 * 60_000).toISOString().slice(0, 10);
const isRealCalendarDate = (v: string) => {
  const ms = Date.parse(`${v}T00:00:00Z`);
  return !Number.isNaN(ms) && new Date(ms).toISOString().slice(0, 10) === v;
};
const pastDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use a date like 2021-01-10.')
  .refine((v) => isRealCalendarDate(v) && v <= istToday() && v >= '1800-01-01', 'Enter a real past date.');
const website = z.string().trim().max(200).refine((v) => {
  if (v === '') return true;
  if (!/^https?:\/\/[^\s]+\.[^\s]+$/.test(v)) return false;
  try {
    const u = new URL(v);
    return (u.protocol === 'https:' || u.protocol === 'http:') && !u.username && !u.password;
  } catch {
    return false;
  }
}, 'Use a full link starting with https://, or leave empty to remove it.');

export const PROFILE_FIELDS: readonly ProfileFieldDef[] = [
  { key: 'instituteName', label: 'Organisation name', group: 'details', source: 'users', column: 'display_name', schema: text(2, 150) },
  { key: 'instituteType', label: 'Organisation type', group: 'details', source: 'identity', column: 'institute_type', schema: text(2, 80), placeholder: 'e.g. Govt. Recognized / Registered' },
  { key: 'registrationNumber', label: 'Registration / recognition number', group: 'details', source: 'users', column: 'registration_number', schema: text(3, 100).regex(/^[A-Za-z0-9 ./_-]+$/, 'Letters, digits and . / _ - only.') },
  { key: 'recognitionAuthority', label: 'Recognition authority', group: 'details', source: 'identity', column: 'recognition_authority', schema: text(2, 150) },
  { key: 'registrationDate', label: 'Registration date', group: 'details', source: 'identity', column: 'registration_date', schema: pastDate, inputType: 'date' },
  { key: 'affiliationDetails', label: 'Affiliation / recognition details', group: 'details', source: 'identity', column: 'affiliation_details', schema: text(2, 300), multiline: true },
  { key: 'registeredAddress', label: 'Registered address', group: 'address', source: 'users', column: 'registered_address', schema: text(10, 500), multiline: true },
  { key: 'state', label: 'State', group: 'address', source: 'identity', column: 'state', schema: name(60) },
  { key: 'district', label: 'District', group: 'address', source: 'identity', column: 'district', schema: name(60) },
  { key: 'pinCode', label: 'PIN code', group: 'address', source: 'identity', column: 'pin_code', schema: z.string().trim().regex(/^[1-9][0-9]{5}$/, 'A 6-digit PIN code.') },
  { key: 'contactEmail', label: 'Official e-mail', group: 'contact', source: 'users', column: 'contact_email', schema: email, inputType: 'email' },
  { key: 'officialPhone', label: 'Official contact number', group: 'contact', source: 'identity', column: 'official_phone', schema: phone, inputType: 'tel' },
  { key: 'website', label: 'Website', group: 'contact', source: 'users', column: 'website', schema: website, inputType: 'url', placeholder: 'https://' },
  { key: 'headName', label: 'Principal / head name', group: 'head', source: 'identity', column: 'head_name', schema: name(120) },
  { key: 'headDesignation', label: 'Principal / head designation', group: 'head', source: 'identity', column: 'head_designation', schema: text(2, 120) },
  { key: 'authorizedPersonName', label: 'Authorized official name', group: 'authorized', source: 'identity', column: 'authorized_person_name', schema: name(120) },
  { key: 'authorizedPersonDesignation', label: 'Authorized official designation', group: 'authorized', source: 'identity', column: 'authorized_person_designation', schema: text(2, 120) },
  { key: 'authorizedPersonEmail', label: 'Authorized official e-mail', group: 'authorized', source: 'identity', column: 'authorized_person_email', schema: email, inputType: 'email' },
  { key: 'authorizedPersonPhone', label: 'Authorized official phone', group: 'authorized', source: 'identity', column: 'authorized_person_phone', schema: phone, inputType: 'tel' },
];
export const PROFILE_FIELD_KEYS = PROFILE_FIELDS.map((f) => f.key);
export const fieldByKey = (key: string) => PROFILE_FIELDS.find((f) => f.key === key);

export const REQUEST_STATUSES = ['pending', 'under_review', 'clarification_required', 'approved', 'rejected', 'withdrawn'] as const;
export type RequestStatus = typeof REQUEST_STATUSES[number];
export const OPEN_REQUEST_STATUSES: readonly RequestStatus[] = ['pending', 'under_review', 'clarification_required'];
export const REQUEST_STATUS_LABEL: Readonly<Record<RequestStatus, string>> = Object.freeze({
  pending: 'Pending', under_review: 'Under Review', clarification_required: 'Clarification Required', approved: 'Approved', rejected: 'Rejected', withdrawn: 'Withdrawn',
});
/** Which ELTNOY actions are allowed from a status (the server repeats this with compare-and-set). */
export const ADMIN_TRANSITIONS: Readonly<Record<'review' | 'clarify' | 'approve' | 'reject', readonly RequestStatus[]>> = Object.freeze({
  review: ['pending'],
  clarify: ['pending', 'under_review'],
  approve: ['pending', 'under_review'],
  reject: ['pending', 'under_review', 'clarification_required'],
});
export const INSTITUTE_TRANSITIONS: Readonly<Record<'withdraw' | 'respond', readonly RequestStatus[]>> = Object.freeze({
  withdraw: ['pending', 'clarification_required'],
  respond: ['clarification_required'],
});

/** Normalises a stored value for comparison (dates as YYYY-MM-DD, null/undefined as ''). */
export function normaliseValue(value: unknown): string {
  if (value === null || value === undefined) return '';
  if (value instanceof Date) return new Date(value.getTime() + 330 * 60_000).toISOString().slice(0, 10);
  return String(value).trim();
}

/** Validates a requested change set: known fields only, each valid and different from the current value. */
export function validateChanges(changes: Record<string, unknown>, current: Record<string, string>): { ok: true; values: Record<string, string> } | { ok: false; issues: Array<{ field: string; message: string }> } {
  const issues: Array<{ field: string; message: string }> = [];
  const values: Record<string, string> = {};
  const keys = Object.keys(changes);
  if (!keys.length) issues.push({ field: 'changes', message: 'Choose at least one field to update.' });
  for (const key of keys) {
    const def = fieldByKey(key);
    if (!def) { issues.push({ field: key, message: 'This field cannot be changed by request.' }); continue; }
    const raw = changes[key];
    if (typeof raw !== 'string') { issues.push({ field: key, message: 'Enter the new value as text.' }); continue; }
    const parsed = def.schema.safeParse(raw);
    if (!parsed.success) { issues.push({ field: key, message: parsed.error.issues[0]?.message ?? 'Invalid value.' }); continue; }
    if (normaliseValue(parsed.data).toLowerCase() === normaliseValue(current[key]).toLowerCase()) { issues.push({ field: key, message: 'The new value is the same as the approved value.' }); continue; }
    values[key] = parsed.data;
  }
  return issues.length ? { ok: false, issues } : { ok: true, values };
}

/** "Update Institute Details" when one group changes, otherwise "Update N profile sections". */
export function requestTitle(fields: readonly string[]): string {
  const groups = [...new Set(fields.map((f) => fieldByKey(f)?.group).filter(Boolean))] as ProfileGroup[];
  if (groups.length === 1) return PROFILE_GROUPS.find((g) => g.key === groups[0])!.request;
  return `Update ${groups.length} profile sections`;
}

export const PROFILE_REQUEST_NUMBER = /^PRQ-\d{4}-[0-9A-F]{8}$/;
