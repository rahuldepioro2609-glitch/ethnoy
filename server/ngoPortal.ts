// ELTNOY NGO Portal — Phase 1 Backend APIs (Public, Student, Volunteer, Institute Admin).
// Reuses existing `users`, `auth_sessions`, `institute_websites`, `website_content`,
// `institute_website_notices`, `audit_events`, and private file storage (`institutionDocuments.ts`).
import { createHash, createHmac, randomBytes, randomInt, randomUUID, timingSafeEqual } from 'node:crypto';
import { mkdir, unlink, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import bcrypt from 'bcryptjs';
import express, { type NextFunction, type Request, type RequestHandler, type Response } from 'express';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import {
  type AuthenticatedRequest,
  SESSION_COOKIE,
  SESSION_TTL_MS,
  hashSessionToken,
  newSessionToken,
  registrationPasswordSchema,
  requireAuth,
  requireRoles,
  setSessionCookie,
} from './auth.js';
import { auditActor, recordAuditEvent } from './audit.js';
import {
  getPublicCaptchaConfig,
  verifyCaptchaToken,
  type CaptchaVerifier,
  type PublicCaptchaConfig,
} from './captcha.js';
import { pool } from './db.js';
import { parseEgressAddress, postThroughEgressWithResponse } from './egressTransport.js';
import { computeMembershipValidity, getMembershipCategory } from '../src/utils/ngoMembership.js';
import {
  evaluateFormLimitStatus,
  resolvePortalControls,
  type BuilderContentPayload,
  type ProgramLimitFormKey,
} from '../src/utils/websiteBuilder.js';
import {
  DocumentHttpError,
  SUPPORTED_DOCUMENT_MEDIA_TYPES,
  cleanupUpload,
  detectDocumentMediaType,
  finalizeStagedFile,
  getInstitutionDocumentPolicy,
  stageUpload,
  streamStoredObject,
} from './institutionDocuments.js';
import {
  OTR_ALLOWED_IMAGE_MIMES,
  OTR_CATEGORIES,
  OTR_GENDERS,
  OTR_PHOTO_MAX_BYTES,
  OTR_SIGNATURE_MAX_BYTES,
  isValidDateOfBirth,
  isValidEmailAddress,
  normalizeAadhaarDigits,
  normalizeTenDigitMobile,
  sanitizeOtrText,
  type OtrFieldErrors,
} from '../src/utils/otrValidation.js';
import { calculateFormFeeWithPlatformFee, calculateNgoScholarshipFeeSplit, formatInrFromPaise, isValidUtr, NGO_SCHOLARSHIP_FORM_FEE_PAISE, normalizeUtr } from '../src/utils/subscription.js';
import { buildWhatsAppReceiptUrl, generateReceiptPdf, generateRegistrationConfirmationPdf, sendMembershipRenewalReminderEmail, sendOtrRegistrationEmail, sendPasswordResetOtpEmail, sendReceiptEmail, sendRegistrationPdfEmail, sendScholarshipOtpEmail, sendVolunteerOtpEmail, sendVolunteerRegistrationDetailsEmail } from './registrationPdf.js';
import { registerNgoErpRoutes } from './ngoErp.js';

export const DEFAULT_GROW_INDIA_TEAM: ReadonlyArray<{ fullName: string; designation: string; displayOrder: number }> = [
  { fullName: 'Deevan Singh Dhakad', designation: 'National President / मुख्य संरक्षक', displayOrder: 1 },
  { fullName: 'Dharmendra Dhakad', designation: 'Director · Madhya Pradesh', displayOrder: 2 },
  { fullName: 'Mahendra Singh Dhakad', designation: 'Deputy Director · Madhya Pradesh', displayOrder: 3 },
  { fullName: 'Ankit Dhakad', designation: 'Project Manager · Madhya Pradesh', displayOrder: 4 },
  { fullName: 'Mrs. Roshni Jaiswal', designation: 'Project Head · Madhya Pradesh', displayOrder: 5 },
];

export function verifyRazorpaySignature(
  orderId: string,
  paymentId: string,
  signature: string,
  secret: string,
): boolean {
  if (!orderId || !paymentId || !signature || !secret) return false;
  const expected = createHmac('sha256', secret).update(`${orderId}|${paymentId}`).digest('hex');
  const expectedBuf = Buffer.from(expected, 'utf8');
  const actualBuf = Buffer.from(signature.trim(), 'utf8');
  if (expectedBuf.length !== actualBuf.length) return false;
  return timingSafeEqual(expectedBuf, actualBuf);
}

export function verifyRazorpayWebhookSignature(
  rawBody: string,
  signature: string,
  webhookSecret: string,
): boolean {
  if (!rawBody || !signature || !webhookSecret) return false;
  const expected = createHmac('sha256', webhookSecret).update(rawBody).digest('hex');
  const expectedBuf = Buffer.from(expected, 'utf8');
  const actualBuf = Buffer.from(signature.trim(), 'utf8');
  if (expectedBuf.length !== actualBuf.length) return false;
  return timingSafeEqual(expectedBuf, actualBuf);
}

const EPHEMERAL_NGO_LIVE_MEET_SECRET = randomBytes(32).toString('hex');

const liveMeetHostSecret = () =>
  (process.env.SESSION_SECRET || process.env.JWT_SECRET || EPHEMERAL_NGO_LIVE_MEET_SECRET).trim();

export function signNgoLiveHostToken(payload: { instituteId: string; loginId: string; name: string }): string {
  const body = Buffer.from(
    JSON.stringify({ ...payload, exp: Date.now() + 6 * 60 * 60 * 1000 }),
    'utf8',
  ).toString('base64url');
  const sig = createHmac('sha256', liveMeetHostSecret()).update(body).digest('base64url');
  return `${body}.${sig}`;
}

export function verifyNgoLiveHostToken(
  token: string | undefined,
  expectedInstituteId: string,
): { instituteId: string; loginId: string; name: string } | null {
  if (!token || typeof token !== 'string') return null;
  const parts = token.trim().split('.');
  if (parts.length !== 2) return null;
  const [body, sig] = parts;
  if (!body || !sig) return null;
  const expectedSig = createHmac('sha256', liveMeetHostSecret()).update(body).digest('base64url');
  const a = Buffer.from(sig, 'utf8');
  const b = Buffer.from(expectedSig, 'utf8');
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as {
      instituteId?: string;
      loginId?: string;
      name?: string;
      exp?: number;
    };
    if (!parsed.instituteId || parsed.instituteId !== expectedInstituteId) return null;
    if (!parsed.exp || parsed.exp < Date.now()) return null;
    return {
      instituteId: parsed.instituteId,
      loginId: String(parsed.loginId || ''),
      name: String(parsed.name || 'Host'),
    };
  } catch {
    return null;
  }
}

const SAFE_RASTER_IMAGE_DATA_URL_RE = /^data:image\/(png|jpe?g|webp|gif);base64,/i;

export function isRazorpayAllowedForSlug(slug: string): boolean {
  const normalized = slug.trim().toLowerCase();
  if (!normalized) return false;
  const rawAllowed = (process.env.RAZORPAY_ALLOWED_SLUGS || 'growindiango,growindia').trim();
  const allowed = rawAllowed
    .split(',')
    .map((entry) => entry.trim().toLowerCase())
    .filter(Boolean);
  return allowed.includes(normalized);
}

async function isRazorpayPaymentAlreadyConsumed(
  database: NgoDbPool,
  instituteId: string,
  paymentRef: string,
): Promise<boolean> {
  const clean = paymentRef.trim();
  if (!clean) return false;
  const [progRes, memRes, walletRes, contactRes] = await Promise.all([
    database.query(
      `SELECT 1 FROM ngo_program_applications WHERE institute_id = $1 AND utr_number = $2 LIMIT 1`,
      [instituteId, clean],
    ).catch(() => ({ rows: [] })),
    database.query(
      `SELECT 1 FROM ngo_memberships
        WHERE institute_id = $1
          AND (
            utr_number = $2
            OR EXISTS (
              SELECT 1
                FROM jsonb_array_elements(COALESCE(application_data->'renewals', '[]'::jsonb)) AS r
               WHERE r->>'utrNumber' = $2
            )
            OR COALESCE(application_data->'usedPaymentRefs', '[]'::jsonb) ? $2
          )
        LIMIT 1`,
      [instituteId, clean],
    ).catch(() => ({ rows: [] })),
    database.query(
      `SELECT 1 FROM institute_wallet_entries WHERE institute_id = $1 AND payment_reference IN ($2, $3) LIMIT 1`,
      [instituteId, `APP-RZP-${clean}`, `APP-UPI-${clean}`],
    ).catch(() => ({ rows: [] })),
    database.query(
      `SELECT 1 FROM ngo_contact_enquiries WHERE institute_id = $1 AND message LIKE $2 LIMIT 1`,
      [instituteId, `%[RZP-PAY:${clean}]%`],
    ).catch(() => ({ rows: [] })),
  ]);
  return Boolean(progRes.rows[0] || memRes.rows[0] || walletRes.rows[0] || contactRes.rows[0]);
}

export interface NgoDbClient {
  query(text: string, values?: unknown[]): Promise<{ rows: Record<string, unknown>[]; rowCount?: number | null }>;
  release(): void;
}

export interface NgoDbPool {
  query(text: string, values?: unknown[]): Promise<{ rows: Record<string, unknown>[]; rowCount?: number | null }>;
  connect(): Promise<NgoDbClient>;
}

export interface VolunteerUser {
  id: string;
  loginId: string;
  name: string;
  role: 'volunteer';
  volunteerCode: string;
  instituteId: string | null;
}

export interface VolunteerRequest extends Request {
  volunteer?: VolunteerUser;
  volunteerSessionTokenHash?: string;
}

export const NGO_STAFF_COOKIE = 'eltnoy_ngo_staff_session';

export interface NgoStaffUser {
  id: string;
  staffCode: string;
  instituteId: string;
  username: string;
  fullName: string;
  email: string;
  mobile: string;
  designation: string;
  department: string;
  location: string;
  roleLabel: string;
  status: string;
}

export interface NgoStaffRequest extends Request {
  ngoStaff?: NgoStaffUser;
  ngoStaffSessionTokenHash?: string;
}

const SLUG_RE = /^[a-z0-9](?:[a-z0-9-]{1,28}[a-z0-9])$/i;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const CODE_RE = /^[A-Z0-9-]{4,40}$/;

function generateUniqueCode(prefix: string): string {
  const year = new Date().getUTCFullYear();
  const suffix = randomBytes(3).toString('hex').toUpperCase();
  return `${prefix}-${year}-${suffix}`;
}

function derivePaymentRefPrefix(purpose: string): string {
  const p = String(purpose || '').trim().toLowerCase();
  if (p.startsWith('job fee') || p.includes('job application') || p.includes('recruitment')) return 'JOB';
  if (p.includes('scholarship')) return 'SCH';
  if (p.includes('free education')) return 'EDU';
  if (p.includes('membership')) return 'MEM';
  if (p.includes('volunteer')) return 'VOL';
  if (p.includes('partnership') || p.includes('collaboration')) return 'PRT';
  if (p.includes('internship')) return 'INT';
  return 'DON';
}

const PURE_DONATION_SQL_FILTER = `
  COALESCE(purpose, '') NOT ILIKE 'Job Fee:%'
  AND COALESCE(purpose, '') NOT ILIKE '%Scholarship%'
  AND COALESCE(purpose, '') NOT ILIKE '%Free Education%'
  AND COALESCE(purpose, '') NOT ILIKE '%Membership%'
  AND COALESCE(purpose, '') NOT ILIKE '%Volunteer%'
  AND COALESCE(purpose, '') NOT ILIKE '%Partnership%'
  AND COALESCE(purpose, '') NOT ILIKE '%Collaboration%'
  AND COALESCE(purpose, '') NOT ILIKE '%Internship%'
`;

function getSessionTokenFromCookie(request: Request): string | undefined {
  return request.headers.cookie
    ?.split(';')
    .map((part) => part.trim())
    .find((part) => part.startsWith(`${SESSION_COOKIE}=`))
    ?.slice(SESSION_COOKIE.length + 1);
}

function clearSessionCookie(response: Response): void {
  response.clearCookie(SESSION_COOKIE, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
  });
}

function getNgoStaffSessionTokenFromCookie(request: Request): string | undefined {
  return request.headers.cookie
    ?.split(';')
    .map((part) => part.trim())
    .find((part) => part.startsWith(`${NGO_STAFF_COOKIE}=`))
    ?.slice(NGO_STAFF_COOKIE.length + 1);
}

function setNgoStaffSessionCookie(response: Response, token: string): void {
  response.cookie(NGO_STAFF_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: SESSION_TTL_MS,
  });
}

function clearNgoStaffSessionCookie(response: Response): void {
  response.clearCookie(NGO_STAFF_COOKIE, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
  });
}

const NGO_MEMBER_COOKIE = 'eltnoy_ngo_member_session';

function getNgoMemberSessionTokenFromCookie(request: Request): string | undefined {
  return request.headers.cookie
    ?.split(';')
    .map((part) => part.trim())
    .find((part) => part.startsWith(`${NGO_MEMBER_COOKIE}=`))
    ?.slice(NGO_MEMBER_COOKIE.length + 1);
}

function setNgoMemberSessionCookie(response: Response, token: string): void {
  response.cookie(NGO_MEMBER_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: SESSION_TTL_MS,
  });
}

function clearNgoMemberSessionCookie(response: Response): void {
  response.clearCookie(NGO_MEMBER_COOKIE, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
  });
}

async function findExistingCandidateUserId(
  db: Pick<NgoDbClient, 'query'>,
  emailLower: string,
  mobileTenDigits: string,
): Promise<string | null> {
  const { rows } = await db.query(
    `SELECT u.id
     FROM users u
     LEFT JOIN student_profiles sp ON sp.user_id = u.id
     WHERE u.role = 'candidate'
       AND u.account_status = 'approved'
       AND (
         lower(COALESCE(u.contact_email, '')) = $1
         OR ($2 <> '' AND right(regexp_replace(COALESCE(sp.mobile, ''), '[^0-9]', '', 'g'), 10) = $2)
       )
     ORDER BY u.created_at DESC
     LIMIT 1`,
    [emailLower, mobileTenDigits],
  );
  return rows[0] ? String(rows[0].id) : null;
}

async function linkPendingApplicationsToCandidate(
  client: NgoDbClient,
  userId: string,
  emailLower: string,
  mobileTenDigits: string,
): Promise<{ examApplicationsLinked: number; programApplicationsLinked: number }> {
  const examRes = await client.query(
    `UPDATE applications
     SET user_id = $1
     WHERE user_id IS NULL
       AND (
         lower(COALESCE(email, '')) = $2
         OR ($3 <> '' AND right(regexp_replace(COALESCE(phone, ''), '[^0-9]', '', 'g'), 10) = $3)
       )`,
    [userId, emailLower, mobileTenDigits],
  );
  const programRes = await client.query(
    `UPDATE ngo_program_applications
     SET user_id = $1, updated_at = now()
     WHERE user_id IS NULL
       AND (
         lower(COALESCE(applicant_email, '')) = $2
         OR ($3 <> '' AND right(regexp_replace(COALESCE(applicant_mobile, ''), '[^0-9]', '', 'g'), 10) = $3)
       )`,
    [userId, emailLower, mobileTenDigits],
  );
  return {
    examApplicationsLinked: Number(examRes.rowCount ?? 0),
    programApplicationsLinked: Number(programRes.rowCount ?? 0),
  };
}

export function computeStudentProfileCompletion(profile: Record<string, unknown>): number {
  const fields = [
    profile.date_of_birth,
    profile.gender,
    profile.father_name,
    profile.mother_name,
    profile.address,
    profile.state,
    profile.district,
    profile.city,
    profile.pin_code,
    profile.education_level,
    profile.class_or_course,
    profile.institution_name,
    profile.board_or_university,
    profile.academic_year,
    profile.previous_qualification,
    profile.academic_score,
  ];
  const filled = fields.filter((v) => v !== null && v !== undefined && String(v).trim().length > 0).length;
  return Math.round((filled / fields.length) * 100);
}

// ---------------------------------------------------------------------------
// Zod Validation Schemas
// ---------------------------------------------------------------------------

const contactEnquirySchema = z.object({
  fullName: z.string().trim().min(2, 'Full name is required.').max(160),
  mobile: z.string().trim().regex(/^[0-9+\-\s]{7,25}$/, 'Enter a valid mobile number.'),
  email: z.string().trim().email('Enter a valid email address.').max(254),
  subject: z.string().trim().min(2, 'Subject is required.').max(160),
  message: z.string().trim().min(5, 'Message must be at least 5 characters.').max(2000),
  razorpayOrderId: z.string().trim().max(80).optional(),
  razorpayPaymentId: z.string().trim().max(80).optional(),
  expectedFeePaise: z.coerce.number().int().min(0).max(50_000_000).optional(),
}).strict();

const donationSubmitSchema = z.object({
  donorName: z.string().trim().min(2, 'Donor full name is required.').max(160),
  mobile: z.string().trim().regex(/^$|^[0-9+\-\s]{7,25}$/, 'Enter a valid mobile number.').optional().default(''),
  email: z.union([z.literal(''), z.string().trim().email('Enter a valid email address.').max(254)]).optional().default(''),
  amountInr: z.coerce.number().finite().min(10, 'Minimum donation amount is ₹10.').max(500000, 'Maximum single donation is ₹5,00,000.'),
  purpose: z.string().trim().min(2).max(120).optional().default('General Donation'),
  utrNumber: z.string().trim().min(6, 'Enter a valid UPI UTR / Transaction ID.').max(40),
  donorPan: z.string().trim().max(20).optional().default(''),
  donorAddress: z.string().trim().max(320).optional().default(''),
  donorType: z.enum(['Individual', 'Organization / CSR', 'Anonymous Donation']).optional().default('Individual'),
  want80G: z.boolean().optional().default(true),
  campaignId: z.string().trim().max(80).optional().default(''),
}).strict();

const publicDirectExamApplySchema = z.object({
  examCode: z.string().trim().min(2, 'Exam code is required.').max(30),
  candidateName: z.string().trim().min(2, 'Full name is required.').max(120),
  fatherName: z.string().trim().min(2, 'Father / Guardian name is required.').max(120),
  dateOfBirth: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Enter a valid date of birth.'),
  gender: z.enum(['Male', 'Female', 'Other']),
  category: z.enum(['General', 'OBC-NCL', 'SC', 'ST', 'Gen-EWS']),
  email: z.string().trim().email('A valid email address is mandatory.').max(254),
  phone: z.string().trim().regex(/^[0-9+\-\s]{7,24}$/, 'Enter a valid mobile number.'),
  firstCityPreference: z.string().trim().min(2).max(100).default('New Delhi'),
  secondCityPreference: z.string().trim().min(2).max(100).default('Noida / Greater Noida'),
  languageMedium: z.string().trim().min(2).max(60).default('English'),
  utrNumber: z.string().trim().max(60).optional().default(''),
  razorpayOrderId: z.string().trim().max(80).optional().default(''),
  razorpayPaymentId: z.string().trim().max(80).optional().default(''),
}).strict();

const uploadedJobDocSchema = z.object({
  fileName: z.string().trim().min(1).max(160),
  mimeType: z.string().trim().min(1).max(120),
  dataBase64: z.string().min(20).max(7_500_000),
}).nullable().optional();

const publicDirectFormApplySchema = z.object({
  programType: z.enum(['scholarship', 'free_education', 'job']),
  formTitle: z.string().trim().max(160).optional().default(''),
  formId: z.string().trim().max(80).optional().default(''),
  jobPost: z.enum(['', 'District Coordinator', 'Block Coordinator']).optional().default(''),
  fullName: z.string().trim().min(2, 'Full name is required.').max(160),
  email: z.string().trim().email('A valid email address is mandatory.').max(254),
  mobile: z.string().trim().regex(/^[0-9+\-\s]{7,25}$/, 'Enter a valid mobile number.'),
  alternateMobile: z.string().trim().max(25).optional().default(''),
  fatherName: z.string().trim().max(120).optional().default(''),
  motherName: z.string().trim().max(120).optional().default(''),
  aadhaarNumber: z.string().trim().max(20).optional().default(''),
  dateOfBirth: z.union([z.literal(''), z.string().regex(/^\d{4}-\d{2}-\d{2}$/)]).optional().default(''),
  gender: z.enum(['', 'Male', 'Female', 'Other']).optional().default(''),
  category: z.string().trim().max(40).optional().default(''),
  tenthMarks: z.string().trim().max(40).optional().default(''),
  tenthBoard: z.string().trim().max(140).optional().default(''),
  tenthPassingYear: z.string().trim().max(10).optional().default(''),
  twelfthMarks: z.string().trim().max(40).optional().default(''),
  twelfthBoard: z.string().trim().max(140).optional().default(''),
  twelfthPassingYear: z.string().trim().max(10).optional().default(''),
  ugDegree: z.string().trim().max(120).optional().default(''),
  ugUniversity: z.string().trim().max(160).optional().default(''),
  ugPassingYear: z.string().trim().max(10).optional().default(''),
  ugMarks: z.string().trim().max(40).optional().default(''),
  pgDegree: z.string().trim().max(120).optional().default(''),
  pgUniversity: z.string().trim().max(160).optional().default(''),
  pgPassingYear: z.string().trim().max(10).optional().default(''),
  pgMarks: z.string().trim().max(40).optional().default(''),
  diplomaItiType: z.string().trim().max(60).optional().default(''),
  diplomaItiDetails: z.string().trim().max(160).optional().default(''),
  diplomaItiBoard: z.string().trim().max(140).optional().default(''),
  diplomaItiPassingYear: z.string().trim().max(10).optional().default(''),
  qualification: z.string().trim().max(160).optional().default(''),
  experienceCategory: z.string().trim().max(80).optional().default(''),
  experience: z.string().trim().max(200).optional().default(''),
  city: z.string().trim().max(80).optional().default(''),
  district: z.string().trim().max(80).optional().default(''),
  block: z.string().trim().max(100).optional().default(''),
  state: z.string().trim().max(80).optional().default(''),
  pinCode: z.string().trim().max(10).optional().default(''),
  address: z.string().trim().max(500).optional().default(''),
  notes: z.string().trim().max(1000).optional().default(''),
  utrNumber: z.string().trim().max(60).optional().default(''),
  razorpayOrderId: z.string().trim().max(80).optional().default(''),
  razorpayPaymentId: z.string().trim().max(80).optional().default(''),
  photo: uploadedJobDocSchema,
  signature: uploadedJobDocSchema,
  resume: uploadedJobDocSchema,
}).strict();

interface ValidatedOtrImage {
  buffer: Buffer;
  mediaType: 'image/jpeg' | 'image/png';
  safeFileName: string;
  sizeBytes: number;
}

interface ValidatedOtrRegistration {
  fullName: string;
  gender: (typeof OTR_GENDERS)[number];
  dateOfBirth: string;
  mobile: string;
  alternateMobile: string;
  email: string;
  aadhaarNumber: string;
  fatherName: string;
  motherName: string;
  category: (typeof OTR_CATEGORIES)[number];
  classOrCourse: string;
  institutionName: string;
  state: string;
  district: string;
  city: string;
  address: string;
  pinCode: string;
  password: string;
  referralCode: string;
  photo: ValidatedOtrImage;
  signature: ValidatedOtrImage;
  captchaToken: string;
  examCode: string;
  programTitle: string;
}

function parseOtrImagePayload(
  raw: unknown,
  label: string,
  maxBytes: number,
): { ok: true; image: ValidatedOtrImage } | { ok: false; error: string } {
  if (!raw || typeof raw !== 'object') {
    return { ok: false, error: `${label} is required (JPG/PNG, max ${Math.round(maxBytes / (1024 * 1024))} MB).` };
  }
  const rec = raw as Record<string, unknown>;
  const rawFileName = typeof rec.fileName === 'string' ? rec.fileName.trim() : '';
  const declaredMime = typeof rec.mimeType === 'string' ? rec.mimeType.trim().toLowerCase() : '';
  let rawBase64 = typeof rec.dataBase64 === 'string' ? rec.dataBase64.trim() : '';
  if (!rawBase64) {
    return { ok: false, error: `${label} is required (JPG/PNG, max ${Math.round(maxBytes / (1024 * 1024))} MB).` };
  }

  const dataUrlMatch = /^data:([^;,]+);base64,(.+)$/i.exec(rawBase64);
  let effectiveDeclaredMime = declaredMime;
  if (dataUrlMatch) {
    effectiveDeclaredMime = dataUrlMatch[1].toLowerCase();
    rawBase64 = dataUrlMatch[2];
  }
  if (effectiveDeclaredMime && !(OTR_ALLOWED_IMAGE_MIMES as readonly string[]).includes(effectiveDeclaredMime)) {
    return { ok: false, error: `${label} must be a JPG, JPEG, or PNG image.` };
  }

  const compactBase64 = rawBase64.replace(/\s+/g, '');
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(compactBase64) || compactBase64.length % 4 !== 0) {
    return { ok: false, error: `${label} file encoding is invalid. Please re-upload a JPG or PNG image.` };
  }
  const estimatedBytes = Math.floor((compactBase64.length * 3) / 4);
  if (estimatedBytes > maxBytes + 4) {
    return { ok: false, error: `${label} must not exceed ${Math.round(maxBytes / (1024 * 1024))} MB.` };
  }

  const buffer = Buffer.from(compactBase64, 'base64');
  if (buffer.length === 0) {
    return { ok: false, error: `${label} file is empty. Please upload a valid JPG or PNG image.` };
  }
  if (buffer.length > maxBytes) {
    return { ok: false, error: `${label} must not exceed ${Math.round(maxBytes / (1024 * 1024))} MB.` };
  }

  const prefix = buffer.subarray(0, Math.min(16, buffer.length));
  const tail = buffer.subarray(Math.max(0, buffer.length - 16));
  const detected = detectDocumentMediaType(prefix, tail);
  if (detected !== 'image/jpeg' && detected !== 'image/png') {
    return { ok: false, error: `${label} must be a valid JPG, JPEG, or PNG image file.` };
  }

  const ext = detected === 'image/png' ? 'png' : 'jpg';
  const safeFileName = (rawFileName.replace(/[^A-Za-z0-9._ -]/g, '_').slice(0, 140) || `${label.toLowerCase().replace(/\s+/g, '_')}.${ext}`);
  return {
    ok: true,
    image: {
      buffer,
      mediaType: detected,
      safeFileName,
      sizeBytes: buffer.length,
    },
  };
}

function validateOtrRegistrationBody(
  rawBody: unknown,
): { ok: true; data: ValidatedOtrRegistration } | { ok: false; error: string; fieldErrors: OtrFieldErrors } {
  const body = rawBody && typeof rawBody === 'object' ? (rawBody as Record<string, unknown>) : {};
  const fieldErrors: OtrFieldErrors = {};
  const str = (key: string) => (typeof body[key] === 'string' ? body[key] : '');

  const fullName = sanitizeOtrText(str('fullName'));
  if (!fullName) fieldErrors.fullName = 'Student full name is required.';
  else if (fullName.length < 2) fieldErrors.fullName = 'Student full name must be at least 2 characters.';
  else if (fullName.length > 160) fieldErrors.fullName = 'Student full name cannot exceed 160 characters.';

  const genderRaw = str('gender').trim();
  if (!(OTR_GENDERS as readonly string[]).includes(genderRaw)) {
    fieldErrors.gender = 'Please select a valid gender.';
  }

  const dateOfBirth = str('dateOfBirth').trim();
  if (!dateOfBirth) {
    fieldErrors.dateOfBirth = 'Date of birth is required.';
  } else {
    const dobCheck = isValidDateOfBirth(dateOfBirth);
    if (!dobCheck.ok) fieldErrors.dateOfBirth = dobCheck.reason || 'Enter a valid date of birth.';
  }

  const mobileDigits = normalizeTenDigitMobile(str('mobile'));
  if (!mobileDigits) fieldErrors.mobile = 'Mobile number is required.';
  else if (!/^\d{10}$/.test(mobileDigits)) fieldErrors.mobile = 'Mobile number must be exactly 10 digits.';

  const rawAltMobile = str('alternateMobile').trim();
  const altMobileDigits = normalizeTenDigitMobile(rawAltMobile);
  if (rawAltMobile && !/^\d{10}$/.test(altMobileDigits)) {
    fieldErrors.alternateMobile = 'Alternate mobile number must be exactly 10 digits.';
  }

  const emailRaw = str('email').trim();
  if (!emailRaw) fieldErrors.email = 'Email address is required.';
  else if (!isValidEmailAddress(emailRaw)) fieldErrors.email = 'Please enter a valid email address.';

  const aadhaarDigits = normalizeAadhaarDigits(str('aadhaarNumber'));
  if (!aadhaarDigits) fieldErrors.aadhaarNumber = 'Aadhaar number is required.';
  else if (!/^\d{12}$/.test(aadhaarDigits)) fieldErrors.aadhaarNumber = 'Aadhaar number must be exactly 12 digits.';

  const fatherName = sanitizeOtrText(str('fatherName'));
  if (!fatherName) fieldErrors.fatherName = "Father's name is required.";
  else if (fatherName.length < 2) fieldErrors.fatherName = "Father's name must be at least 2 characters.";
  else if (fatherName.length > 120) fieldErrors.fatherName = "Father's name cannot exceed 120 characters.";

  const motherName = sanitizeOtrText(str('motherName'));
  if (!motherName) fieldErrors.motherName = "Mother's name is required.";
  else if (motherName.length < 2) fieldErrors.motherName = "Mother's name must be at least 2 characters.";
  else if (motherName.length > 120) fieldErrors.motherName = "Mother's name cannot exceed 120 characters.";

  const categoryRaw = str('category').trim();
  if (!(OTR_CATEGORIES as readonly string[]).includes(categoryRaw)) {
    fieldErrors.category = 'Please select a valid category.';
  }

  const classOrCourse = sanitizeOtrText(str('classOrCourse'));
  if (!classOrCourse) fieldErrors.classOrCourse = 'Class / course selection is required.';
  else if (classOrCourse.length > 120) fieldErrors.classOrCourse = 'Class / course is too long.';

  const institutionName = sanitizeOtrText(str('institutionName'));
  if (!institutionName) fieldErrors.institutionName = 'School / college name is required.';
  else if (institutionName.length < 2) fieldErrors.institutionName = 'School / college name must be at least 2 characters.';
  else if (institutionName.length > 160) fieldErrors.institutionName = 'School / college name cannot exceed 160 characters.';

  const state = sanitizeOtrText(str('state'));
  if (!state || state.length < 2) fieldErrors.state = 'State is required.';
  else if (state.length > 80) fieldErrors.state = 'State name is too long.';

  const district = sanitizeOtrText(str('district'));
  if (!district) fieldErrors.district = 'District is required.';
  else if (district.length < 2) fieldErrors.district = 'District must be at least 2 characters.';
  else if (district.length > 80) fieldErrors.district = 'District name is too long.';

  const city = sanitizeOtrText(str('city'));
  if (!city) fieldErrors.city = 'City is required.';
  else if (city.length < 2) fieldErrors.city = 'City must be at least 2 characters.';
  else if (city.length > 80) fieldErrors.city = 'City name is too long.';

  const address = sanitizeOtrText(str('address'));
  if (!address) fieldErrors.address = 'Full address is required.';
  else if (address.length < 5) fieldErrors.address = 'Full address must be at least 5 characters.';
  else if (address.length > 250) fieldErrors.address = 'Full address cannot exceed 250 characters.';

  const pinCode = str('pinCode').trim();
  if (!pinCode) fieldErrors.pinCode = 'PIN code is required.';
  else if (!/^\d{6}$/.test(pinCode)) fieldErrors.pinCode = 'PIN code must be exactly 6 digits.';

  const password = str('password');
  if (!password) fieldErrors.password = 'Password is required.';
  else if (password.length < 8) fieldErrors.password = 'Password must be at least 8 characters long.';
  else if (password.length > 128) fieldErrors.password = 'Password cannot exceed 128 characters.';

  const confirmPassword = str('confirmPassword');
  if (!confirmPassword) fieldErrors.confirmPassword = 'Confirm password is required.';
  else if (password !== confirmPassword) fieldErrors.confirmPassword = 'Passwords do not match.';

  const referralCode = sanitizeOtrText(str('referralCode')).toUpperCase();
  if (referralCode.length > 40) fieldErrors.referralCode = 'Referral code cannot exceed 40 characters.';

  const photoCheck = parseOtrImagePayload(body.photo, 'Passport-size photograph', OTR_PHOTO_MAX_BYTES);
  if (!photoCheck.ok) fieldErrors.photo = photoCheck.error;

  const signatureCheck = parseOtrImagePayload(body.signature, 'Student signature', OTR_SIGNATURE_MAX_BYTES);
  if (!signatureCheck.ok) fieldErrors.signature = signatureCheck.error;

  if (body.declarationAccepted !== true) {
    fieldErrors.declarationAccepted = 'You must accept the declaration before registering.';
  }

  const captchaToken = str('captchaToken').trim();

  const errorKeys = Object.keys(fieldErrors);
  if (errorKeys.length > 0 || !photoCheck.ok || !signatureCheck.ok) {
    const firstMessage = fieldErrors[errorKeys[0] as keyof OtrFieldErrors] ?? 'Please correct the highlighted fields.';
    return {
      ok: false,
      error: errorKeys.length === 1
        ? firstMessage
        : `Please fix ${errorKeys.length} highlighted fields before submitting. ${firstMessage}`,
      fieldErrors,
    };
  }

  return {
    ok: true,
    data: {
      fullName,
      gender: genderRaw as (typeof OTR_GENDERS)[number],
      dateOfBirth,
      mobile: mobileDigits,
      alternateMobile: rawAltMobile ? altMobileDigits : '',
      email: emailRaw.toLowerCase(),
      aadhaarNumber: aadhaarDigits,
      fatherName,
      motherName,
      category: categoryRaw as (typeof OTR_CATEGORIES)[number],
      classOrCourse,
      institutionName,
      state,
      district,
      city,
      address,
      pinCode,
      password,
      referralCode,
      photo: photoCheck.image,
      signature: signatureCheck.image,
      captchaToken,
      examCode: sanitizeOtrText(str('examCode')).slice(0, 40),
      programTitle: sanitizeOtrText(str('programTitle')).slice(0, 160),
    },
  };
}

const SCHOLARSHIP_CLASSES = ['Class 3', 'Class 4', 'Class 5', 'Class 6', 'Class 7', 'Class 8', 'Class 9', 'Class 10'] as const;

const scholarshipOtrStartSchema = z.object({
  fullName: z.string().trim().min(2, 'Candidate full name is required.').max(160),
  dateOfBirth: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Enter a valid date of birth.'),
  gender: z.enum(['Male', 'Female', 'Other']),
  email: z.string().trim().email('A valid email address is required.').max(254),
  mobile: z.string().trim().regex(/^[0-9+\-\s]{10,20}$/, 'Enter a valid 10-digit mobile number.'),
  password: z.string().min(8, 'Password must be at least 8 characters.').max(128),
}).strict();

const scholarshipOtrVerifySchema = z.object({
  otpId: z.string().uuid('Invalid OTP session.'),
  otpCode: z.string().trim().regex(/^\d{6}$/, 'Enter the 6-digit OTP sent to your email.'),
}).strict();

const scholarshipLoginSchema = z.object({
  identifier: z.string().trim().min(3, 'Enter your Registration Number or Email ID.').max(254),
  password: z.string().min(1, 'Enter your password.').max(128),
}).strict();

const scholarshipApplySchema = z.object({
  registrationNumber: z.string().trim().min(4).max(60),
  candidateName: z.string().trim().min(2).max(160),
  dateOfBirth: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  gender: z.enum(['Male', 'Female', 'Other']),
  category: z.enum(['General', 'OBC', 'OBC-NCL', 'SC', 'ST', 'EWS', 'Gen-EWS']),
  nationality: z.string().trim().min(2).max(60).default('Indian'),
  aadhaarNumber: z.string().trim().max(20).optional().default(''),
  email: z.string().trim().email().max(254),
  mobile: z.string().trim().regex(/^[0-9+\-\s]{10,20}$/),
  fatherName: z.string().trim().min(2, 'Father name is required.').max(120),
  motherName: z.string().trim().min(2, 'Mother name is required.').max(120),
  parentOccupation: z.string().trim().min(2).max(120),
  annualIncome: z.string().trim().min(2).max(80),
  address: z.string().trim().min(5).max(400),
  state: z.string().trim().min(2).max(80),
  district: z.string().trim().min(2).max(80),
  city: z.string().trim().min(2).max(80),
  pinCode: z.string().trim().regex(/^\d{6}$/, 'Enter a valid 6-digit PIN code.'),
  currentClass: z.string().trim().min(1).max(40),
  schoolName: z.string().trim().min(2).max(180),
  schoolType: z.enum(['Government', 'Private', 'Other']),
  lastPassingYear: z.string().trim().min(4).max(10),
  selectedClasses: z.array(z.enum(SCHOLARSHIP_CLASSES)).min(1, 'Select at least one class (Class 3 to Class 10) in Scholarship Scheme.'),
  testType: z.enum(['Online (CBT)', 'Offline (OMR)']),
  examCentreFirst: z.string().trim().min(2).max(120),
  examCentreSecond: z.string().trim().min(2).max(120),
  examMedium: z.string().trim().min(2).max(60),
  documents: z.object({
    photograph: z.string().trim().max(200).optional().default(''),
    signature: z.string().trim().max(200).optional().default(''),
    incomeCertificate: z.string().trim().max(200).optional().default(''),
    lastMarksheet: z.string().trim().max(200).optional().default(''),
    categoryCertificate: z.string().trim().max(200).optional().default(''),
  }).optional().default({ photograph: '', signature: '', incomeCertificate: '', lastMarksheet: '', categoryCertificate: '' }),
  paymentMethod: z.enum(['Razorpay', 'UPI', 'Card', 'NetBanking']).default('UPI'),
  utrNumber: z.string().trim().max(60).optional().default(''),
  razorpayOrderId: z.string().trim().max(80).optional().default(''),
  razorpayPaymentId: z.string().trim().max(80).optional().default(''),
  declarationAccepted: z.literal(true, { error: 'Please accept the declaration.' }),
}).strict();

const studentProfileUpdateSchema = z.object({
  instituteUsername: z.string().trim().regex(SLUG_RE, 'Invalid institute username.').optional(),
  dateOfBirth: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD date format.').nullable().optional(),
  gender: z.enum(['', 'Male', 'Female', 'Other']).optional(),
  fatherName: z.string().trim().max(120).optional(),
  motherName: z.string().trim().max(120).optional(),
  address: z.string().trim().max(500).optional(),
  state: z.string().trim().max(80).optional(),
  district: z.string().trim().max(80).optional(),
  city: z.string().trim().max(80).optional(),
  pinCode: z.string().trim().regex(/^$|^[0-9]{6}$/, 'PIN code must be 6 digits.').optional(),
  educationLevel: z.string().trim().max(80).optional(),
  classOrCourse: z.string().trim().max(120).optional(),
  institutionName: z.string().trim().max(160).optional(),
  boardOrUniversity: z.string().trim().max(160).optional(),
  academicYear: z.string().trim().max(40).optional(),
  previousQualification: z.string().trim().max(160).optional(),
  academicScore: z.string().trim().max(40).optional(),
}).strict();

const studentApplicationSchema = z.object({
  instituteUsername: z.string().trim().regex(SLUG_RE, 'Valid institute username is required.'),
  programType: z.enum(['scholarship', 'free_education', 'job']),
  subCategory: z.string().trim().max(80).default(''),
  formData: z.record(z.string().max(64), z.union([z.string().max(1000), z.number(), z.boolean(), z.null()])).default({}),
}).strict();

const volunteerSendOtpSchema = z.object({
  email: z.string().trim().email('Enter a valid email address.').max(254),
  fullName: z.string().trim().max(160).optional().default('Volunteer'),
  instituteUsername: z.string().trim().regex(SLUG_RE, 'Valid institute username is required.').optional(),
}).strict();

const volunteerVerifyOtpSchema = z.object({
  email: z.string().trim().email('Enter a valid email address.').max(254),
  otpCode: z.string().trim().regex(/^\d{6}$/, 'Enter the 6-digit OTP sent to your email.'),
}).strict();

const volunteerRegisterSchema = z.object({
  instituteUsername: z.string().trim().regex(SLUG_RE, 'Valid institute username is required.').optional(),
  username: z.string().trim().min(3).max(60).regex(/^[a-zA-Z0-9._-]+$/, 'Username may contain letters, numbers, ., _, -'),
  email: z.string().trim().email('Valid email is required.').max(254),
  password: registrationPasswordSchema,
  fullName: z.string().trim().min(2).max(160),
  dateOfBirth: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
  gender: z.enum(['', 'Male', 'Female', 'Other']).default(''),
  mobile: z.string().trim().regex(/^[0-9+\-\s]{7,25}$/, 'Valid mobile number is required.'),
  address: z.string().trim().max(500).default(''),
  state: z.string().trim().max(80).default(''),
  district: z.string().trim().max(80).default(''),
  city: z.string().trim().max(80).default(''),
  pinCode: z.string().trim().regex(/^$|^[0-9]{6}$/).default(''),
  qualification: z.string().trim().max(160).default(''),
  occupation: z.string().trim().max(120).default(''),
  skills: z.array(z.string().trim().min(1).max(60)).max(20).default([]),
  experience: z.string().trim().max(500).default(''),
  interests: z.array(z.string().trim().min(1).max(60)).max(20).default([]),
  preferredLocation: z.string().trim().max(160).default(''),
  availability: z.string().trim().max(120).default(''),
}).strict();

const volunteerLoginSchema = z.object({
  identifier: z.string().trim().min(3).max(254),
  password: z.string().min(1).max(128),
}).strict();

const volunteerProfileUpdateSchema = z.object({
  fullName: z.string().trim().min(2).max(160).optional(),
  dateOfBirth: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
  gender: z.enum(['', 'Male', 'Female', 'Other']).optional(),
  address: z.string().trim().max(500).optional(),
  state: z.string().trim().max(80).optional(),
  district: z.string().trim().max(80).optional(),
  city: z.string().trim().max(80).optional(),
  pinCode: z.string().trim().regex(/^$|^[0-9]{6}$/).optional(),
  qualification: z.string().trim().max(160).optional(),
  occupation: z.string().trim().max(120).optional(),
  skills: z.array(z.string().trim().min(1).max(60)).max(20).optional(),
  experience: z.string().trim().max(500).optional(),
  interests: z.array(z.string().trim().min(1).max(60)).max(20).optional(),
  preferredLocation: z.string().trim().max(160).optional(),
  availability: z.string().trim().max(120).optional(),
}).strict();

const adminApplicationStatusSchema = z.object({
  status: z.enum(['under_review', 'approved', 'rejected']),
  reviewNotes: z.string().trim().max(1000).default(''),
}).strict();

const adminVerificationSchema = z.object({
  verificationStatus: z.enum(['pending', 'verified', 'rejected']),
}).strict();

const adminAssignmentSchema = z.object({
  projectTitle: z.string().trim().min(2).max(200),
  roleTitle: z.string().trim().min(2).max(120).default('Volunteer'),
  location: z.string().trim().max(160).default(''),
  status: z.enum(['assigned', 'active', 'completed', 'cancelled']).default('assigned'),
  hoursLogged: z.number().int().min(0).max(10000).default(0),
  activityNotes: z.string().trim().max(1000).default(''),
}).strict();

const adminCertificateSchema = z.object({
  userId: z.string().trim().min(1).max(120),
  recipientRole: z.enum(['candidate', 'volunteer', 'member']),
  certificateType: z.enum(['membership', 'scholarship', 'free_education', 'volunteer', 'appreciation']),
  title: z.string().trim().min(3).max(200),
}).strict();

const adminNotificationSchema = z.object({
  userId: z.string().trim().min(1).max(120),
  title: z.string().trim().min(2).max(160),
  body: z.string().trim().min(2).max(2000),
  category: z.string().trim().min(2).max(40).default('general'),
}).strict();

const razorpayOrderSchema = z.object({
  donorName: z.string().trim().min(2, 'Donor full name is required.').max(160),
  mobile: z.string().trim().regex(/^$|^[0-9+\-\s]{7,25}$/, 'Enter a valid mobile number.').optional().default(''),
  email: z.union([z.literal(''), z.string().trim().email('Enter a valid email address.').max(254)]).optional().default(''),
  amountInr: z.coerce.number().finite().min(1, 'Minimum payment amount is ₹1 (100 paise).').max(500000, 'Maximum single payment is ₹5,00,000.'),
  purpose: z.string().trim().min(2).max(120).optional().default('General Donation'),
  donorPan: z.string().trim().max(20).optional().default(''),
  donorAddress: z.string().trim().max(320).optional().default(''),
  donorType: z.enum(['Individual', 'Organization / CSR', 'Anonymous Donation']).optional().default('Individual'),
  want80G: z.boolean().optional().default(true),
  campaignId: z.string().trim().max(80).optional().default(''),
}).strict();

const razorpayVerifySchema = z.object({
  orderId: z.string().trim().min(6).max(120),
  paymentId: z.string().trim().min(6).max(120),
  signature: z.string().trim().min(32).max(200),
}).strict();

const adminEnquiryUpdateSchema = z.object({
  status: z.enum(['new', 'in_progress', 'resolved', 'closed']),
  adminNotes: z.string().trim().max(2000).optional().default(''),
}).strict();

const safeUrlSchema = z.union([
  z.literal(''),
  z.string().trim().max(500).refine((v) => /^(https?:\/\/|\/)/i.test(v), 'URL must start with https://, http://, or /'),
]);

const adminTeamMemberCreateSchema = z.object({
  fullName: z.string().trim().min(2, 'Full name is required.').max(120),
  designation: z.string().trim().min(2, 'Designation is required.').max(80),
  photoUrl: safeUrlSchema.optional().default(''),
  bio: z.string().trim().max(600).optional().default(''),
  displayOrder: z.coerce.number().int().min(0).max(999).optional().default(0),
  isActive: z.boolean().optional().default(true),
}).strict();

const adminTeamMemberUpdateSchema = z.object({
  fullName: z.string().trim().min(2).max(120).optional(),
  designation: z.string().trim().min(2).max(80).optional(),
  photoUrl: safeUrlSchema.optional(),
  bio: z.string().trim().max(600).optional(),
  displayOrder: z.coerce.number().int().min(0).max(999).optional(),
  isActive: z.boolean().optional(),
  removed: z.boolean().optional(),
}).strict();

const adminStoryCreateSchema = z.object({
  title: z.string().trim().min(3, 'Story title is required.').max(180),
  summary: z.string().trim().max(1200).optional().default(''),
  studentName: z.string().trim().max(120).optional().default(''),
  imageUrl: safeUrlSchema.optional().default(''),
  videoUrl: safeUrlSchema.optional().default(''),
  displayOrder: z.coerce.number().int().min(0).max(999).optional().default(0),
  isPublished: z.boolean().optional().default(true),
}).strict();

const adminStoryUpdateSchema = z.object({
  title: z.string().trim().min(3).max(180).optional(),
  summary: z.string().trim().max(1200).optional(),
  studentName: z.string().trim().max(120).optional(),
  imageUrl: safeUrlSchema.optional(),
  videoUrl: safeUrlSchema.optional(),
  displayOrder: z.coerce.number().int().min(0).max(999).optional(),
  isPublished: z.boolean().optional(),
  removed: z.boolean().optional(),
}).strict();

const adminUpdateCreateSchema = z.object({
  title: z.string().trim().min(3, 'Update title is required.').max(200),
  category: z.enum(['announcement', 'scholarship', 'recruitment', 'event', 'news']).optional().default('announcement'),
  summary: z.string().trim().max(1200).optional().default(''),
  badgeText: z.string().trim().max(24).optional().default('New'),
  linkUrl: safeUrlSchema.optional().default(''),
  publishedDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD date format.').optional(),
  isPublished: z.boolean().optional().default(true),
}).strict();

const adminUpdatePatchSchema = z.object({
  title: z.string().trim().min(3).max(200).optional(),
  category: z.enum(['announcement', 'scholarship', 'recruitment', 'event', 'news']).optional(),
  summary: z.string().trim().max(1200).optional(),
  badgeText: z.string().trim().max(24).optional(),
  linkUrl: safeUrlSchema.optional(),
  publishedDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  isPublished: z.boolean().optional(),
  removed: z.boolean().optional(),
}).strict();

const DOC_TYPES = ['photo', 'signature', 'id_proof', 'marksheet', 'bonafide', 'resume', 'other'] as const;

// ---------------------------------------------------------------------------
// Volunteer Session Guard (reuses `users` + `auth_sessions`, isolated from candidate/center/official)
// ---------------------------------------------------------------------------

export function createVolunteerAuthGuard(database: NgoDbPool): RequestHandler {
  return async (request: Request, response: Response, next: NextFunction): Promise<void> => {
    try {
      const rawToken = getSessionTokenFromCookie(request);
      if (typeof rawToken !== 'string' || rawToken.length < 32 || rawToken.length > 128) {
        response.status(401).json({ error: 'Volunteer sign in is required.' });
        return;
      }
      const tokenHash = hashSessionToken(rawToken);
      const { rows } = await database.query(
        `SELECT u.id, u.login_id, u.display_name, u.role, u.account_status,
                vp.volunteer_code, vp.institute_id
         FROM auth_sessions s
         JOIN users u ON u.id = s.user_id
         LEFT JOIN volunteer_profiles vp ON vp.user_id = u.id
         WHERE s.token_hash = $1 AND s.revoked_at IS NULL AND s.expires_at > now()`,
        [tokenHash],
      );
      const row = rows[0];
      if (!row) {
        clearSessionCookie(response);
        response.status(401).json({ error: 'Your volunteer session has expired. Please sign in again.' });
        return;
      }
      if (row.role !== 'volunteer') {
        response.status(403).json({ error: 'This endpoint is restricted to volunteer accounts.' });
        return;
      }
      if (row.account_status !== 'approved') {
        response.status(403).json({ error: 'Volunteer account is not active.' });
        return;
      }
      const req = request as VolunteerRequest;
      req.volunteer = {
        id: String(row.id),
        loginId: String(row.login_id),
        name: String(row.display_name),
        role: 'volunteer',
        volunteerCode: String(row.volunteer_code || ''),
        instituteId: row.institute_id ? String(row.institute_id) : null,
      };
      req.volunteerSessionTokenHash = tokenHash;
      next();
    } catch (error) {
      next(error);
    }
  };
}

const volunteerAssignmentLogSchema = z.object({
  hoursLogged: z.coerce.number().min(0).max(500),
  activityNotes: z.string().trim().max(1500).optional(),
  status: z.enum(['assigned', 'in_progress', 'completed']).optional(),
});

const staffRegisterSchema = z.object({
  siteSlug: z.string().trim().min(2).max(60),
  fullName: z.string().trim().min(2).max(120),
  username: z.string().trim().min(3).max(60).regex(/^[a-z0-9._-]+$/i, 'Username can only contain letters, numbers, dots, underscores, and hyphens.'),
  email: z.string().trim().email().max(160),
  mobile: z.string().trim().min(7).max(20),
  designation: z.string().trim().max(100).optional().default('Field Coordinator'),
  department: z.string().trim().max(100).optional().default('Operations'),
  location: z.string().trim().max(120).optional().default(''),
  roleLabel: z.enum(['staff', 'coordinator', 'manager', 'accountant']).optional().default('staff'),
  password: registrationPasswordSchema,
});

const staffLoginSchema = z.object({
  identifier: z.string().trim().min(2).max(160),
  password: z.string().min(1).max(200),
  siteSlug: z.string().trim().max(60).optional(),
});

const staffProfileUpdateSchema = z.object({
  fullName: z.string().trim().min(2).max(120).optional(),
  mobile: z.string().trim().min(7).max(20).optional(),
  designation: z.string().trim().max(100).optional(),
  department: z.string().trim().max(100).optional(),
  location: z.string().trim().max(120).optional(),
});

const staffReportCreateSchema = z.object({
  title: z.string().trim().min(3).max(180),
  category: z.enum(['field_visit', 'office_work', 'event', 'outreach', 'support']).optional().default('field_visit'),
  summary: z.string().trim().min(5).max(3000),
  location: z.string().trim().max(160).optional().default(''),
  beneficiariesCount: z.coerce.number().int().min(0).max(100000).optional().default(0),
});

const adminStaffCreateSchema = z.object({
  fullName: z.string().trim().min(2).max(120),
  username: z.string().trim().min(3).max(60).regex(/^[a-z0-9._-]+$/i, 'Username can only contain letters, numbers, dots, underscores, and hyphens.'),
  email: z.string().trim().email().max(160),
  mobile: z.string().trim().min(7).max(20),
  designation: z.string().trim().max(100).optional().default('Staff Member'),
  department: z.string().trim().max(100).optional().default('Operations'),
  location: z.string().trim().max(120).optional().default(''),
  roleLabel: z.enum(['staff', 'coordinator', 'manager', 'accountant']).optional().default('staff'),
  password: registrationPasswordSchema,
});

const adminStaffUpdateSchema = z.object({
  status: z.enum(['pending', 'active', 'suspended']).optional(),
  statusReason: z.string().trim().max(300).optional(),
  designation: z.string().trim().max(100).optional(),
  department: z.string().trim().max(100).optional(),
  location: z.string().trim().max(120).optional(),
  roleLabel: z.enum(['staff', 'coordinator', 'manager', 'accountant']).optional(),
});

const adminStaffReportReviewSchema = z.object({
  status: z.enum(['submitted', 'reviewed']).default('reviewed'),
  reviewNotes: z.string().trim().max(1000).optional().default(''),
});

export function createNgoStaffAuthGuard(database: NgoDbPool): RequestHandler {
  return async (request, response, next) => {
    try {
      const rawToken = getNgoStaffSessionTokenFromCookie(request);
      if (!rawToken) {
        response.status(401).json({ error: 'Staff authentication required.' });
        return;
      }
      const tokenHash = hashSessionToken(rawToken);
      const { rows } = await database.query(
        `SELECT s.id, s.staff_code, s.institute_id, s.username, s.full_name, s.email, s.mobile,
                s.designation, s.department, s.location, s.role_label, s.status
         FROM ngo_staff_sessions ss
         JOIN ngo_staff_members s ON s.id = ss.staff_id
         WHERE ss.token_hash = $1
           AND ss.revoked_at IS NULL
           AND ss.expires_at > now()
         LIMIT 1`,
        [tokenHash],
      );
      const row = rows[0];
      if (!row) {
        response.status(401).json({ error: 'Staff session expired or invalid.' });
        return;
      }
      if (row.status !== 'active') {
        response.status(403).json({ error: 'Staff account is not active. Please contact your NGO admin or Super Admin.' });
        return;
      }
      const req = request as NgoStaffRequest;
      req.ngoStaff = {
        id: String(row.id),
        staffCode: String(row.staff_code),
        instituteId: String(row.institute_id),
        username: String(row.username),
        fullName: String(row.full_name),
        email: String(row.email),
        mobile: String(row.mobile || ''),
        designation: String(row.designation || ''),
        department: String(row.department || ''),
        location: String(row.location || ''),
        roleLabel: String(row.role_label || 'staff'),
        status: String(row.status),
      };
      req.ngoStaffSessionTokenHash = tokenHash;
      next();
    } catch (error) {
      next(error);
    }
  };
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

async function resolveLiveInstituteBySlug(
  database: NgoDbPool,
  username: string,
): Promise<{ instituteId: string; instituteName: string; slug: string } | null> {
  if (!SLUG_RE.test(username)) return null;
  const { rows } = await database.query(
    `SELECT w.institute_id, w.slug, u.display_name
     FROM institute_websites w
     JOIN users u ON u.id = w.institute_id
     LEFT JOIN institute_verifications iv ON iv.institution_id = u.id
     WHERE lower(w.slug) = lower($1)
       AND w.status = 'active'
       AND u.role = 'center'
       AND u.account_status = 'approved'
       AND iv.suspended_at IS NULL
     LIMIT 1`,
    [username],
  );
  if (!rows[0]) return null;
  return {
    instituteId: String(rows[0].institute_id),
    instituteName: String(rows[0].display_name || ''),
    slug: String(rows[0].slug),
  };
}

const PROGRAM_TYPE_TO_LIMIT_KEY: Record<'scholarship' | 'free_education' | 'job', ProgramLimitFormKey> = {
  scholarship: 'scholarship',
  free_education: 'freeEducation',
  job: 'job',
};

async function assertProgramFormAllowed(
  database: NgoDbPool,
  instituteId: string,
  programType: 'scholarship' | 'free_education' | 'job',
  applicant: { email?: string; mobile?: string; userId?: string },
): Promise<{ allowed: true; portalControls: ReturnType<typeof resolvePortalControls> } | { allowed: false; status: number; error: string }> {
  const limitKey = PROGRAM_TYPE_TO_LIMIT_KEY[programType];
  const contentRes = await database.query(
    `SELECT published_json, draft_json FROM website_content WHERE institute_id = $1 LIMIT 1`,
    [instituteId],
  ).catch(() => ({ rows: [] as Record<string, unknown>[] }));
  const contentRow = contentRes.rows[0];
  const payload = (contentRow?.published_json ?? contentRow?.draft_json ?? null) as Partial<BuilderContentPayload> | null;
  const portalControls = resolvePortalControls(payload);

  if (portalControls.forms[limitKey] === false) {
    return { allowed: false, status: 403, error: portalControls.closedNotice };
  }

  const countRes = await database.query(
    `SELECT COUNT(*)::int AS n FROM ngo_program_applications
     WHERE institute_id = $1 AND program_type = $2 AND status <> 'rejected'`,
    [instituteId, programType],
  ).catch(() => ({ rows: [{ n: 0 }] as Record<string, unknown>[] }));
  const usedCount = Number(countRes.rows[0]?.n ?? 0) || 0;
  const evaluation = evaluateFormLimitStatus(portalControls.limits[limitKey], usedCount);
  if (!evaluation.open) {
    return {
      allowed: false,
      status: 409,
      error: evaluation.reason || portalControls.closedNotice,
    };
  }

  if (evaluation.onePerApplicant || programType === 'job') {
    const emailLower = (applicant.email ?? '').trim().toLowerCase();
    const mobile10 = (applicant.mobile ?? '').replace(/[^0-9]/g, '').slice(-10);
    const userId = (applicant.userId ?? '').trim();
    if (emailLower || mobile10 || userId) {
      const dupRes = await database.query(
        `SELECT id, application_code FROM ngo_program_applications
         WHERE institute_id = $1
           AND program_type = $2
           AND status <> 'rejected'
           AND (
             ($3 <> '' AND lower(COALESCE(applicant_email, '')) = $3)
             OR ($4 <> '' AND right(regexp_replace(COALESCE(applicant_mobile, ''), '[^0-9]', '', 'g'), 10) = $4)
             OR ($5 <> '' AND user_id::text = $5)
           )
         LIMIT 1`,
        [instituteId, programType, emailLower, mobile10, userId],
      ).catch(() => ({ rows: [] as Record<string, unknown>[] }));
      if (dupRes.rows.length > 0) {
        const existingCode = String(dupRes.rows[0]?.application_code ?? '').trim();
        return {
          allowed: false,
          status: 409,
          error: existingCode
            ? `This Email ID or Mobile Number has already been used for Application No. ${existingCode}. Only one application is allowed per email or mobile number.`
            : 'This Email ID or Mobile Number has already been used to submit an application. Only one application is allowed per email or mobile number.',
        };
      }
    }
  }

  return { allowed: true, portalControls };
}

function asyncRoute(handler: (request: Request, response: Response) => Promise<void>): RequestHandler {
  return (request, response, next) => {
    void handler(request, response).catch((error: unknown) => {
      if (error instanceof DocumentHttpError) {
        response.status(error.status).json({ error: error.message });
        return;
      }
      next(error);
    });
  };
}

export interface NgoPortalRouterOptions {
  database?: NgoDbPool;
  studentAuth?: RequestHandler[];
  adminAuth?: RequestHandler[];
  disableRateLimit?: boolean;
  verifyCaptcha?: CaptchaVerifier;
  getCaptchaConfig?: () => PublicCaptchaConfig;
  otrStorageDir?: string;
}

export function createNgoPortalRouter(options: NgoPortalRouterOptions = {}): express.Router {
  const database = options.database ?? pool;
  const getCaptchaConfigFn = options.getCaptchaConfig ?? (() => getPublicCaptchaConfig());
  const router = express.Router();

  const passThrough: RequestHandler = (_req, _res, next) => next();
  const contactLimiter = options.disableRateLimit ? passThrough : rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 10,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: { error: 'Too many enquiries submitted. Please try again later.' },
  });
  const donateLimiter = options.disableRateLimit ? passThrough : rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 15,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: { error: 'Too many donation submissions. Please try again later.' },
  });
  const volunteerAuthLimiter = options.disableRateLimit ? passThrough : rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 15,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: { error: 'Too many authentication attempts. Please try again later.' },
  });
  const docUploadLimiter = options.disableRateLimit ? passThrough : rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 15,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: { error: 'Too many document uploads. Please try again later.' },
  });

  const studentGuard = options.studentAuth ?? [requireAuth, requireRoles('candidate')];
  const volunteerGuard = createVolunteerAuthGuard(database);
  const ngoStaffGuard = createNgoStaffAuthGuard(database);
  const adminGuard = options.adminAuth ?? [requireAuth, requireRoles('center')];

  // =========================================================================
  // 1. PUBLIC NGO APIs
  // =========================================================================

  router.post('/ngo/:username/contact', contactLimiter, asyncRoute(async (request, response) => {
    const institute = await resolveLiveInstituteBySlug(database, String(request.params.username || ''));
    if (!institute) {
      response.status(404).json({ error: 'Organization website not found.' });
      return;
    }
    const parsed = contactEnquirySchema.safeParse(request.body);
    if (!parsed.success) {
      response.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid contact enquiry.' });
      return;
    }
    const id = randomUUID();
    const { fullName, mobile, email, subject, message, razorpayOrderId, razorpayPaymentId, expectedFeePaise } = parsed.data;
    let storedMessage = message;
    if (razorpayOrderId && razorpayPaymentId) {
      const payCheck = await database.query(
        `SELECT id, amount_paise FROM ngo_donations
         WHERE institute_id = $1 AND razorpay_order_id = $2 AND razorpay_payment_id = $3 AND status = 'verified'
         LIMIT 1`,
        [institute.instituteId, razorpayOrderId, razorpayPaymentId],
      );
      const paidPaise = Number(payCheck.rows[0]?.amount_paise ?? 0);
      const requiredPaise = Math.max(100, Number(expectedFeePaise ?? 0));
      if (!payCheck.rows[0] || paidPaise < requiredPaise) {
        response.status(402).json({ error: 'Razorpay payment could not be verified or paid amount is insufficient.' });
        return;
      }
      if (await isRazorpayPaymentAlreadyConsumed(database, institute.instituteId, razorpayPaymentId)) {
        response.status(409).json({ error: 'This Razorpay payment has already been used for another application.' });
        return;
      }
      const payTag = `[RZP-PAY:${razorpayPaymentId}]`;
      if (!storedMessage.includes(payTag)) { storedMessage = `${storedMessage.slice(0, 1940)} ${payTag}`; }
    }
    await database.query(
      `INSERT INTO ngo_contact_enquiries (id, institute_id, full_name, mobile, email, subject, message)
       VALUES ($1, $2, $3, $4, $5, $6, $7)`,
      [id, institute.instituteId, fullName, mobile, email.toLowerCase(), subject, storedMessage],
    );
    response.status(201).json({
      enquiryId: id,
      status: 'new',
      message: 'Your enquiry has been received.',
    });
  }));

  router.post('/ngo/:username/donate', donateLimiter, asyncRoute(async (request, response) => {
    const institute = await resolveLiveInstituteBySlug(database, String(request.params.username || ''));
    if (!institute) {
      response.status(404).json({ error: 'Organization website not found.' });
      return;
    }
    const parsed = donationSubmitSchema.safeParse(request.body);
    if (!parsed.success) {
      response.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid donation details.' });
      return;
    }
    const {
      donorName,
      mobile,
      email,
      amountInr,
      purpose,
      utrNumber,
      donorPan,
      donorAddress,
      donorType,
      want80G,
      campaignId,
    } = parsed.data;
    if (!isValidUtr(utrNumber)) {
      response.status(400).json({ error: 'Enter a valid 6-40 character alphanumeric UPI UTR / Transaction ID.' });
      return;
    }
    const normalizedUtr = normalizeUtr(utrNumber);
    const normalizedPan = donorPan.replace(/[^A-Za-z0-9]/g, '').toUpperCase().slice(0, 10);
    const cleanCampaignId = campaignId && UUID_RE.test(campaignId) ? campaignId : null;
    if (cleanCampaignId) {
      const campCheck = await database.query(
        `SELECT id FROM ngo_crowdfunding_campaigns WHERE id = $1 AND institute_id = $2 LIMIT 1`,
        [cleanCampaignId, institute.instituteId],
      );
      if (!campCheck.rows[0]) {
        response.status(400).json({ error: 'Selected fundraising campaign was not found for this organization.' });
        return;
      }
    }
    const amountPaise = Math.round(amountInr * 100);
    if (!Number.isSafeInteger(amountPaise) || amountPaise <= 0) {
      response.status(400).json({ error: 'Invalid donation amount.' });
      return;
    }
    const id = randomUUID();
    const donationCode = generateUniqueCode(derivePaymentRefPrefix(purpose));
    const legacyPaymentRef = `NGO-DON-${normalizedUtr}`;
    const existingWallet = await database.query(
      'SELECT 1 FROM institute_wallet_entries WHERE payment_reference = $1 LIMIT 1',
      [legacyPaymentRef],
    );
    if (existingWallet.rows[0]) {
      response.status(409).json({ error: 'This UPI UTR / Transaction ID has already been submitted.' });
      return;
    }
    const { rows } = await database.query(
      `INSERT INTO ngo_donations
       (id, donation_code, institute_id, donor_name, donor_mobile, donor_email, purpose, amount_paise, utr_number, status,
        donor_pan, donor_address, donor_type, want_80g, campaign_id)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, 'pending_verification', $10, $11, $12, $13, $14)
       ON CONFLICT (utr_number) DO NOTHING
       RETURNING id, donation_code, amount_paise, utr_number, status, created_at`,
      [
        id,
        donationCode,
        institute.instituteId,
        donorName,
        mobile,
        email.toLowerCase(),
        purpose,
        amountPaise,
        normalizedUtr,
        normalizedPan,
        donorAddress,
        donorType,
        want80G,
        cleanCampaignId,
      ],
    );
    if (!rows[0]) {
      response.status(409).json({ error: 'This UPI UTR / Transaction ID has already been submitted.' });
      return;
    }
    // Note: Manual UPI donations stay in 'pending_verification' until an NGO Admin verifies them;
    // crowdfunding campaign totals are only incremented upon verification.
    const orgMeta = await resolveInstituteOrgMeta(institute.instituteId, institute.instituteName).catch(() => null);
    const resolvedOrgName = orgMeta?.name || institute.instituteName;
    const refCode = String(rows[0].donation_code);
    const amountLabel = formatInrFromPaise(Number(rows[0].amount_paise));
    const receiptPayload = {
      receiptType: 'Donation Receipt' as const,
      referenceCode: refCode,
      organizationName: resolvedOrgName,
      organizationRegNo: orgMeta?.registrationNumber || '',
      recipientName: donorName,
      recipientEmail: email.toLowerCase(),
      recipientPhone: mobile,
      amountLabel,
      paymentMode: 'UPI / QR',
      paymentReference: normalizedUtr,
      statusLabel: 'Submitted for Verification',
      details: [
        { label: 'Purpose / Cause', value: purpose || 'General Welfare' },
        { label: 'Donor Type', value: donorType || 'Individual' },
        ...(normalizedPan ? [{ label: 'PAN (80G)', value: normalizedPan }] : []),
      ],
      issuedAt: new Date().toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' }),
    };
    let emailResult: { status: string } = { status: 'skipped' };
    try {
      const receiptPdf = generateReceiptPdf(receiptPayload);
      emailResult = await sendReceiptEmail(receiptPayload, receiptPdf).catch(() => ({ status: 'failed' as const }));
    } catch (pdfErr) {
      console.warn('[donate] receipt PDF/email generation skipped:', pdfErr instanceof Error ? pdfErr.message : pdfErr);
    }
    const whatsappReceiptUrl = buildWhatsAppReceiptUrl(
      mobile,
      `Thank you ${donorName}! Your donation of ${amountLabel} to ${resolvedOrgName} has been received.\nReceipt No: ${refCode}\nUTR: ${normalizedUtr}\nStatus: Submitted for Verification`,
    );
    response.status(201).json({
      donation: {
        id: String(rows[0].id),
        referenceNumber: refCode,
        utrNumber: normalizedUtr,
        donorName,
        donorPan: normalizedPan,
        donorAddress,
        donorType,
        want80G,
        campaignId: cleanCampaignId,
        purpose,
        amountPaise: Number(rows[0].amount_paise),
        instituteName: resolvedOrgName,
        orgRegistrationNumber: orgMeta?.registrationNumber || '',
        orgEmail: orgMeta?.email || '',
        orgPhone: orgMeta?.phone || '',
        orgAddress: orgMeta?.address || '',
        orgManagerName: orgMeta?.managerName || '',
        orgLogoUrl: orgMeta?.logoUrl || '',
        status: String(rows[0].status),
        creditedToWallet: false,
        createdAt: rows[0].created_at,
      },
      emailStatus: emailResult.status,
      whatsappReceiptUrl,
      message: 'Thank you! Your donation has been submitted for verification and will be credited to the organization wallet once verified by the organization.',
    });
  }));

  async function handleDirectExamApply(
    request: Request,
    response: Response,
    institute: { instituteId: string; instituteName: string; slug: string } | null,
  ): Promise<void> {
    const parsed = publicDirectExamApplySchema.safeParse(request.body ?? {});
    if (!parsed.success) {
      response.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid application details.' });
      return;
    }
    const input = parsed.data;
    const examCode = input.examCode.toUpperCase();
    const emailLower = input.email.toLowerCase();

    let examInstituteId: string | null = institute ? institute.instituteId : null;
    let examName = examCode;
    let baseFeePaise = 0;

    if (institute) {
      const instExamRes = await database.query(
        `SELECT id, exam_code, title, fee_paise, lifecycle_status
           FROM institute_exams
          WHERE institute_id = $1 AND upper(exam_code) = $2
            AND lifecycle_status IN ('published', 'registration_open')
          LIMIT 1`,
        [institute.instituteId, examCode],
      );
      const instExam = instExamRes.rows[0];
      if (!instExam) {
        response.status(404).json({ error: 'This examination form is not currently accepting applications.' });
        return;
      }
      examName = String(instExam.title ?? examCode);
      baseFeePaise = Math.max(0, Number(instExam.fee_paise ?? 0));
    } else {
      const instExamRes = await database.query(
        `SELECT id, institute_id, exam_code, title, fee_paise, lifecycle_status
           FROM institute_exams
          WHERE upper(exam_code) = $1
            AND lifecycle_status IN ('published', 'registration_open')
          LIMIT 1`,
        [examCode],
      );
      const instExam = instExamRes.rows[0];
      if (instExam) {
        examInstituteId = instExam.institute_id ? String(instExam.institute_id) : null;
        examName = String(instExam.title ?? examCode);
        baseFeePaise = Math.max(0, Number(instExam.fee_paise ?? 0));
      } else {
        const publicExamRes = await database.query(
          `SELECT code, name
             FROM exams
            WHERE upper(code) = $1 AND is_published = true
            LIMIT 1`,
          [examCode],
        );
        const publicExam = publicExamRes.rows[0];
        if (!publicExam) {
          response.status(404).json({ error: 'This examination form is not currently accepting applications.' });
          return;
        }
        examInstituteId = null;
        examName = String(publicExam.name ?? examCode);
        baseFeePaise = 0;
      }
    }

    const feeBreakdown = calculateFormFeeWithPlatformFee(baseFeePaise);
    const rawUtr = (input.utrNumber ?? '').trim();
    const razorpayOrderId = (input.razorpayOrderId ?? '').trim();
    const razorpayPaymentId = (input.razorpayPaymentId ?? '').trim();
    const requiresUpiPayment = feeBreakdown.totalPayablePaise > 0;
    let isRazorpayPayment = false;
    let normalizedPaymentRef = '';
    if (requiresUpiPayment) {
      if (razorpayOrderId && razorpayPaymentId) {
        if (!examInstituteId) {
          response.status(400).json({ error: 'Razorpay payment verification requires a valid organization context.' });
          return;
        }
        const rzpCheck = await database.query(
          `SELECT amount_paise FROM ngo_donations
            WHERE institute_id = $1 AND razorpay_order_id = $2 AND razorpay_payment_id = $3 AND status = 'verified'
            LIMIT 1`,
          [examInstituteId, razorpayOrderId, razorpayPaymentId],
        );
        if (!rzpCheck.rows[0] || Number(rzpCheck.rows[0].amount_paise ?? 0) < feeBreakdown.totalPayablePaise) {
          response.status(400).json({ error: 'Razorpay payment could not be verified or amount is insufficient.' });
          return;
        }
        if (await isRazorpayPaymentAlreadyConsumed(database, examInstituteId, razorpayPaymentId)) {
          response.status(409).json({ error: 'This Razorpay payment has already been used for another application.' });
          return;
        }
        isRazorpayPayment = true;
        normalizedPaymentRef = razorpayPaymentId;
      } else if (
        isRazorpayAllowedForSlug(String(request.params.username || ''))
        && Boolean((process.env.RAZORPAY_KEY_ID || '').trim() && (process.env.RAZORPAY_KEY_SECRET || '').trim())
      ) {
        response.status(402).json({ error: 'Please complete the application fee payment via Razorpay Checkout to submit this form.' });
        return;
      } else if (isValidUtr(rawUtr)) {
        normalizedPaymentRef = normalizeUtr(rawUtr);
      } else {
        response.status(400).json({ error: 'Complete payment via Grow India Razorpay Checkout or scan the UPI QR code and enter a valid UPI UTR to submit this form.' });
        return;
      }
    }

    const client = await database.connect();
    let committedRow: Record<string, unknown> | undefined;
    try {
      await client.query('BEGIN');
      const dupCheck = await client.query(
        `SELECT application_number FROM applications
          WHERE lower(email) = $1 AND upper(exam_code) = $2 LIMIT 1`,
        [emailLower, examCode],
      );
      if (dupCheck.rows[0]) {
        await client.query('ROLLBACK');
        response.status(409).json({
          error: `An application (${String(dupCheck.rows[0].application_number)}) has already been submitted with this email for ${examCode}.`,
        });
        return;
      }

      const phoneTenDigits = normalizeTenDigitMobile(input.phone);
      const existingCandidateId = await findExistingCandidateUserId(client, emailLower, phoneTenDigits);

      const year = new Date().getUTCFullYear();
      const feeStatus = requiresUpiPayment ? 'paid' : 'standard';
      let inserted: Record<string, unknown> | undefined;
      for (let attempt = 0; attempt < 5; attempt += 1) {
        const appNo = `APP-${year}-${randomInt(100000, 1_000_000)}`;
        const { rows } = await client.query(
          `INSERT INTO applications
           (id, user_id, application_number, exam_code, candidate_name, father_name, date_of_birth,
            gender, category, email, phone, first_city_preference, second_city_preference,
            language_medium, fee_status, fee_payable_paise)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16)
           ON CONFLICT (application_number) DO NOTHING
           RETURNING id, application_number, exam_code, candidate_name, father_name, date_of_birth,
                     gender, category, email, phone, first_city_preference, second_city_preference,
                     language_medium, status, created_at`,
          [
            randomUUID(), existingCandidateId, appNo, examCode, input.candidateName, input.fatherName, input.dateOfBirth,
            input.gender, input.category, emailLower, input.phone, input.firstCityPreference,
            input.secondCityPreference, input.languageMedium, feeStatus, feeBreakdown.totalPayablePaise,
          ],
        );
        if (rows[0]) {
          inserted = rows[0];
          break;
        }
      }
      if (!inserted) {
        await client.query('ROLLBACK');
        response.status(500).json({ error: 'Could not allocate an application number. Please try again.' });
        return;
      }

      if (examInstituteId && requiresUpiPayment && feeBreakdown.baseFeePaise > 0) {
        const paymentRef = isRazorpayPayment
          ? `APP-RZP-${normalizedPaymentRef}`
          : `APP-UPI-${normalizedPaymentRef}`;
        const refTag = isRazorpayPayment ? `Razorpay ${normalizedPaymentRef}` : `UTR ${normalizedPaymentRef}`;
        const walletRes = await client.query(
          `INSERT INTO institute_wallet_entries
           (id, institute_id, entry_type, amount_paise, description, payment_reference, created_by)
           VALUES ($1, $2, 'credit', $3, $4, $5, NULL)
           ON CONFLICT (payment_reference) DO NOTHING
           RETURNING id`,
          [
            randomUUID(),
            examInstituteId,
            feeBreakdown.baseFeePaise,
            `Direct form fee (${examCode} · ${String(inserted.application_number)} · ${refTag})`,
            paymentRef,
          ],
        );
        if (!walletRes.rows[0]) {
          await client.query('ROLLBACK');
          response.status(409).json({ error: 'This payment reference has already been used for another form payment.' });
          return;
        }
        if (feeBreakdown.platformFeePaise > 0) {
          await client.query(
            `INSERT INTO eltnoy_platform_wallet_entries
             (id, institute_id, source_type, application_id, application_code, exam_or_scheme, candidate_name,
              gross_fee_paise, commission_bps, commission_paise, exam_conduct_fee_paise,
              total_eltnoy_credit_paise, client_net_paise, payment_reference, description)
             VALUES ($1, $2, 'exam_form', $3, $4, $5, $6, $7, $8, $9, 0, $9, $10, $11, $12)
             ON CONFLICT (payment_reference) DO NOTHING`,
            [
              randomUUID(),
              examInstituteId,
              String(inserted.id),
              String(inserted.application_number),
              examCode,
              input.candidateName,
              feeBreakdown.totalPayablePaise,
              feeBreakdown.platformFeeBps,
              feeBreakdown.platformFeePaise,
              feeBreakdown.baseFeePaise,
              `ELTNOY-EXAM-${normalizedPaymentRef}`,
              `Platform fee (${feeBreakdown.platformFeePercent}%) on direct exam form ${examCode} (${String(inserted.application_number)})`,
            ],
          );
        }
      }

      committedRow = inserted;
      await client.query('COMMIT');
    } catch (error) {
      await client.query('ROLLBACK').catch(() => undefined);
      throw error;
    } finally {
      client.release();
    }

    const feeLabel = requiresUpiPayment
      ? `${formatInrFromPaise(feeBreakdown.totalPayablePaise)} (${isRazorpayPayment ? 'Razorpay' : 'UTR'} ${normalizedPaymentRef})`
      : 'Free / ₹0';
    const createdAtIso = committedRow.created_at instanceof Date
      ? committedRow.created_at.toISOString()
      : String(committedRow.created_at ?? new Date().toISOString());
    const pdfPayload = {
      applicationNumber: String(committedRow.application_number),
      examCode,
      examName,
      candidateName: String(committedRow.candidate_name),
      fatherName: String(committedRow.father_name),
      dateOfBirth: String(committedRow.date_of_birth).slice(0, 10),
      gender: String(committedRow.gender),
      category: String(committedRow.category),
      candidateEmail: emailLower,
      firstCityPreference: String(committedRow.first_city_preference),
      secondCityPreference: String(committedRow.second_city_preference),
      languageMedium: String(committedRow.language_medium),
      feeLabel,
      feeStatus: 'standard' as const,
      couponCode: null,
      paymentChannel: isRazorpayPayment ? 'Razorpay' : (requiresUpiPayment ? 'UPI' : null),
      submittedAt: createdAtIso,
      companyName: institute?.instituteName || 'ELTNOY Technology',
      companyEmail: process.env.RESEND_FROM_EMAIL?.trim() || 'support@eltnoy.com',
    };
    const pdfBuffer = generateRegistrationConfirmationPdf(pdfPayload);
    const emailResult = await sendRegistrationPdfEmail(pdfPayload, pdfBuffer).catch(() => ({ status: 'failed' as const }));

    response.status(201).json({
      application: {
        id: String(committedRow.id),
        applicationNumber: String(committedRow.application_number),
        examCode,
        examName,
        status: String(committedRow.status),
        feeLabel,
        emailDelivery: emailResult.status,
        pdfBase64: pdfBuffer.toString('base64'),
        createdAt: committedRow.created_at,
      },
      message: 'Application submitted successfully! You can create a Student Account anytime later using the same email and mobile number.',
    });
  }

  router.post('/public/apply-exam', donateLimiter, asyncRoute(async (request, response) => {
    await handleDirectExamApply(request, response, null);
  }));

  router.post('/public/sites/:username/apply-exam', donateLimiter, asyncRoute(async (request, response) => {
    const institute = await resolveLiveInstituteBySlug(database, String(request.params.username || ''));
    if (!institute) {
      response.status(404).json({ error: 'Organization website not found.' });
      return;
    }
    await handleDirectExamApply(request, response, institute);
  }));

  router.post('/public/sites/:username/apply-form/check-eligibility', donateLimiter, asyncRoute(async (request, response) => {
    const institute = await resolveLiveInstituteBySlug(database, String(request.params.username || ''));
    if (!institute) {
      response.status(404).json({ error: 'Organization website not found.' });
      return;
    }
    const rawBody = (request.body ?? {}) as Record<string, unknown>;
    const programTypeRaw = String(rawBody.programType ?? 'job');
    const programType = programTypeRaw === 'scholarship' || programTypeRaw === 'free_education' ? programTypeRaw : 'job';
    const email = String(rawBody.email ?? '').trim().toLowerCase();
    const mobile = normalizeTenDigitMobile(String(rawBody.mobile ?? ''));
    const limitCheck = await assertProgramFormAllowed(database, institute.instituteId, programType, {
      email,
      mobile,
    });
    if (!limitCheck.allowed) {
      response.status(limitCheck.status).json({ allowed: false, error: limitCheck.error });
      return;
    }
    response.json({ allowed: true });
  }));

  router.post('/public/sites/:username/apply-form', donateLimiter, asyncRoute(async (request, response) => {
    const institute = await resolveLiveInstituteBySlug(database, String(request.params.username || ''));
    if (!institute) {
      response.status(404).json({ error: 'Organization website not found.' });
      return;
    }
    const parsed = publicDirectFormApplySchema.safeParse(request.body ?? {});
    if (!parsed.success) {
      response.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid form details.' });
      return;
    }
    const d = parsed.data;
    const limitCheck = await assertProgramFormAllowed(database, institute.instituteId, d.programType, {
      email: d.email.toLowerCase(),
      mobile: normalizeTenDigitMobile(d.mobile),
    });
    if (!limitCheck.allowed) {
      response.status(limitCheck.status).json({ error: limitCheck.error });
      return;
    }
    const id = randomUUID();
    const isJobApplication = d.programType === 'job';
    let computedFeePaise = 0;
    let verifiedPaymentRef: string | null = null;
    let verifiedGateway: 'razorpay' | 'upi_qr' | null = null;

    if (isJobApplication) {
      if (!d.jobPost) {
        response.status(400).json({ error: 'Please select a post: District Coordinator or Block Coordinator.' });
        return;
      }
      if (!d.category) {
        response.status(400).json({ error: 'Please select your category (General / OBC / SC / ST / EWS).' });
        return;
      }
      if (!d.photo?.dataBase64 || !d.signature?.dataBase64 || !d.resume?.dataBase64) {
        response.status(400).json({ error: 'Passport Photo, Signature, and Resume are mandatory for job applications.' });
        return;
      }
      const normalizedCat = d.category.trim().toUpperCase();
      const customJobFeeInr = limitCheck.portalControls.fees.jobFeeInr;
      computedFeePaise = typeof customJobFeeInr === 'number' && Number.isFinite(customJobFeeInr) && customJobFeeInr >= 0
        ? Math.round(customJobFeeInr * 100)
        : (normalizedCat === 'SC' || normalizedCat === 'ST' ? 35000 : 40000);

      const rzpEnabled = isRazorpayAllowedForSlug(institute.slug)
        && Boolean((process.env.RAZORPAY_KEY_ID || '').trim() && (process.env.RAZORPAY_KEY_SECRET || '').trim());

      if (computedFeePaise === 0) {
        verifiedPaymentRef = 'FREE_FORM';
        verifiedGateway = null;
      } else if (d.razorpayOrderId && d.razorpayPaymentId) {
        const payCheck = await database.query(
          `SELECT id, amount_paise, razorpay_payment_id, status
           FROM ngo_donations
           WHERE institute_id = $1
             AND razorpay_order_id = $2
             AND razorpay_payment_id = $3
             AND status = 'verified'
           LIMIT 1`,
          [institute.instituteId, d.razorpayOrderId, d.razorpayPaymentId],
        );
        if (payCheck.rows.length === 0) {
          response.status(402).json({ error: 'Razorpay payment could not be verified. Please complete payment before submitting.' });
          return;
        }
        const paidPaise = Number(payCheck.rows[0].amount_paise || 0);
        if (paidPaise < computedFeePaise) {
          response.status(402).json({
            error: `Paid amount (₹${Math.round(paidPaise / 100)}) is less than the required application fee (₹${Math.round(computedFeePaise / 100)}).`,
          });
          return;
        }
        if (await isRazorpayPaymentAlreadyConsumed(database, institute.instituteId, d.razorpayPaymentId)) {
          response.status(409).json({ error: 'This Razorpay payment has already been used for another application.' });
          return;
        }
        verifiedPaymentRef = d.razorpayPaymentId;
        verifiedGateway = 'razorpay';
      } else if (rzpEnabled) {
        response.status(402).json({ error: 'Please complete the application fee payment via Razorpay to submit your job application.' });
        return;
      } else {
        const cleanedUtr = d.utrNumber.trim().toUpperCase();
        if (cleanedUtr.length < 6 || cleanedUtr.length > 40) {
          response.status(400).json({ error: 'Please enter a valid 6–40 character UPI UTR / Transaction Reference.' });
          return;
        }
        verifiedPaymentRef = cleanedUtr;
        verifiedGateway = 'upi_qr';
      }
    }

    const prefix = d.programType === 'scholarship' ? 'SCH' : d.programType === 'free_education' ? 'EDU' : 'JOB';
    const applicationCode = isJobApplication
      ? `EL-GROWNGO-${randomInt(100000000, 1000000000)}`
      : generateUniqueCode(prefix);

    const formData = {
      formId: d.formId || null,
      formTitle: d.formTitle || d.programType.replace(/_/g, ' '),
      jobPost: d.jobPost || null,
      fullName: d.fullName,
      email: d.email.toLowerCase(),
      mobile: d.mobile,
      alternateMobile: d.alternateMobile || '',
      fatherName: d.fatherName,
      motherName: d.motherName,
      aadhaarNumber: d.aadhaarNumber ? d.aadhaarNumber.replace(/\s+/g, '') : '',
      dateOfBirth: d.dateOfBirth,
      gender: d.gender,
      category: d.category,
      tenthMarks: d.tenthMarks || '',
      tenthBoard: d.tenthBoard || '',
      tenthPassingYear: d.tenthPassingYear || '',
      twelfthMarks: d.twelfthMarks || '',
      twelfthBoard: d.twelfthBoard || '',
      twelfthPassingYear: d.twelfthPassingYear || '',
      ugDegree: d.ugDegree || '',
      ugUniversity: d.ugUniversity || '',
      ugPassingYear: d.ugPassingYear || '',
      ugMarks: d.ugMarks || '',
      pgDegree: d.pgDegree || '',
      pgUniversity: d.pgUniversity || '',
      pgPassingYear: d.pgPassingYear || '',
      pgMarks: d.pgMarks || '',
      diplomaItiType: d.diplomaItiType || '',
      diplomaItiDetails: d.diplomaItiDetails || '',
      diplomaItiBoard: d.diplomaItiBoard || '',
      diplomaItiPassingYear: d.diplomaItiPassingYear || '',
      qualification: d.qualification,
      experienceCategory: d.experienceCategory || '',
      experience: d.experience,
      city: d.city,
      district: d.district,
      block: d.block || '',
      state: d.state,
      pinCode: d.pinCode,
      address: d.address,
      notes: d.notes,
      feeRupees: Math.round(computedFeePaise / 100),
      paymentGateway: verifiedGateway,
      razorpayOrderId: d.razorpayOrderId || null,
      razorpayPaymentId: d.razorpayPaymentId || null,
      documents: isJobApplication
        ? {
            photo: d.photo ? { fileName: d.photo.fileName, mimeType: d.photo.mimeType, dataBase64: d.photo.dataBase64 } : null,
            signature: d.signature ? { fileName: d.signature.fileName, mimeType: d.signature.mimeType, dataBase64: d.signature.dataBase64 } : null,
            resume: d.resume ? { fileName: d.resume.fileName, mimeType: d.resume.mimeType, dataBase64: d.resume.dataBase64 } : null,
          }
        : undefined,
      submissionMode: isJobApplication ? 'job_recruitment_portal' : 'direct_public_form',
    };
    const existingCandidateId = await findExistingCandidateUserId(
      database,
      d.email.toLowerCase(),
      normalizeTenDigitMobile(d.mobile),
    );
    const { rows } = await database.query(
      `INSERT INTO ngo_program_applications
       (id, application_code, institute_id, user_id, program_type, sub_category,
        applicant_name, applicant_email, applicant_mobile, form_data, fee_paise, utr_number)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10::jsonb, $11, $12)
       RETURNING id, application_code, program_type, sub_category, status, fee_paise, utr_number, created_at`,
      [
        id, applicationCode, institute.instituteId, existingCandidateId, d.programType,
        (d.jobPost || d.formTitle || d.programType).slice(0, 80),
        d.fullName, d.email.toLowerCase(), d.mobile, JSON.stringify(formData),
        computedFeePaise, verifiedPaymentRef,
      ],
    );
    response.status(201).json({
      application: {
        id: String(rows[0].id),
        applicationNumber: String(rows[0].application_code),
        programType: String(rows[0].program_type),
        jobPost: d.jobPost || undefined,
        category: d.category || undefined,
        feePaise: Number(rows[0].fee_paise || 0),
        paymentReference: rows[0].utr_number ? String(rows[0].utr_number) : undefined,
        formTitle: d.formTitle || d.programType.replace(/_/g, ' '),
        status: String(rows[0].status),
        createdAt: rows[0].created_at,
      },
      message: isJobApplication
        ? `Job application submitted! Your Application ID is ${String(rows[0].application_code)}.`
        : 'Application submitted successfully! You can create a Student Account anytime later using the same email and mobile number.',
    });
  }));

  router.get('/public/captcha-config', (_request, response) => {
    response.set('Cache-Control', 'no-store').json(getCaptchaConfigFn());
  });

  async function handleOtrRegistration(
    request: Request,
    response: Response,
    target: { instituteId: string | null; organizationName: string },
  ): Promise<void> {
    const validated = validateOtrRegistrationBody(request.body ?? {});
    if (!validated.ok) {
      response.status(400).json({
        error: validated.error,
        fieldErrors: validated.fieldErrors,
        captchaReset: true,
      });
      return;
    }
    const d = validated.data;

    const emailLower = d.email;
    const mobileClean = d.mobile;
    const altMobileClean = d.alternateMobile;
    const aadhaarLast4 = d.aadhaarNumber.slice(-4);
    const aadhaarHash = createHash('sha256').update(d.aadhaarNumber).digest('hex');
    const passwordHash = await bcrypt.hash(d.password, 12);

    const storageDir = (options.otrStorageDir ?? process.env.INSTITUTION_DOCUMENT_STORAGE_DIR ?? '').trim();
    const writtenFilePaths: string[] = [];
    const photoDocId = randomUUID();
    const photoStorageKey = randomUUID();
    const signatureDocId = randomUUID();
    const signatureStorageKey = randomUUID();

    const client = await database.connect();
    let registrationNumber = '';
    let userId = '';
    let linkedCounts = { examApplicationsLinked: 0, programApplicationsLinked: 0 };
    try {
      await client.query('BEGIN');
      const existingEmail = await client.query(
        `SELECT login_id FROM users WHERE lower(contact_email) = $1 AND role = 'candidate' LIMIT 1`,
        [emailLower],
      );
      if (existingEmail.rows[0]) {
        await client.query('ROLLBACK');
        const msg = `An OTR account (${String(existingEmail.rows[0].login_id)}) is already registered with this email. Please login using your Registration Number and password.`;
        response.status(409).json({
          error: msg,
          fieldErrors: { email: 'This email address is already registered.' },
          captchaReset: true,
        });
        return;
      }

      const existingMobile = await client.query(
        `SELECT student_code FROM student_profiles WHERE regexp_replace(mobile, '[^0-9]', '', 'g') = $1 LIMIT 1`,
        [mobileClean],
      );
      if (existingMobile.rows[0]) {
        await client.query('ROLLBACK');
        const msg = `An OTR account (${String(existingMobile.rows[0].student_code)}) is already registered with this mobile number. Please login using your Registration Number and password.`;
        response.status(409).json({
          error: msg,
          fieldErrors: { mobile: 'This mobile number is already registered.' },
          captchaReset: true,
        });
        return;
      }

      userId = randomUUID();
      let created = false;
      for (let attempt = 0; attempt < 5; attempt += 1) {
        const candidateRegNo = generateUniqueCode('OTR');
        const inserted = await client.query(
          `INSERT INTO users (id, login_id, display_name, role, password_hash, contact_email, account_status)
           VALUES ($1, $2, $3, 'candidate', $4, $5, 'approved')
           ON CONFLICT (login_id) DO NOTHING
           RETURNING id, login_id`,
          [userId, candidateRegNo, d.fullName, passwordHash, emailLower],
        );
        if (inserted.rows[0]) {
          registrationNumber = String(inserted.rows[0].login_id);
          created = true;
          break;
        }
      }
      if (!created) {
        await client.query('ROLLBACK');
        response.status(500).json({ error: 'Could not generate a unique Registration Number. Please try again.', captchaReset: true });
        return;
      }

      if (storageDir) {
        const objectsDir = resolve(storageDir, 'objects');
        await mkdir(objectsDir, { recursive: true, mode: 0o700 });
        const photoPath = resolve(objectsDir, photoStorageKey);
        await writeFile(photoPath, d.photo.buffer, { mode: 0o600 });
        writtenFilePaths.push(photoPath);
        const signaturePath = resolve(objectsDir, signatureStorageKey);
        await writeFile(signaturePath, d.signature.buffer, { mode: 0o600 });
        writtenFilePaths.push(signaturePath);
      }

      await client.query(
        `INSERT INTO ngo_user_documents
         (id, user_id, owner_role, doc_type, file_name, mime_type, size_bytes, storage_key)
         VALUES ($1, $2, 'candidate', 'photo', $3, $4, $5, $6)`,
        [photoDocId, userId, d.photo.safeFileName, d.photo.mediaType, d.photo.sizeBytes, photoStorageKey],
      );

      await client.query(
        `INSERT INTO ngo_user_documents
         (id, user_id, owner_role, doc_type, file_name, mime_type, size_bytes, storage_key)
         VALUES ($1, $2, 'candidate', 'signature', $3, $4, $5, $6)`,
        [signatureDocId, userId, d.signature.safeFileName, d.signature.mediaType, d.signature.sizeBytes, signatureStorageKey],
      );

      const profileCompletion = computeStudentProfileCompletion({
        date_of_birth: d.dateOfBirth,
        gender: d.gender,
        father_name: d.fatherName,
        mother_name: d.motherName,
        address: d.address,
        state: d.state,
        district: d.district,
        city: d.city,
        pin_code: d.pinCode,
        education_level: d.classOrCourse,
        class_or_course: d.classOrCourse,
        institution_name: d.institutionName,
        board_or_university: '',
        academic_year: String(new Date().getUTCFullYear()),
        previous_qualification: '',
        academic_score: '',
      });

      await client.query(
        `INSERT INTO student_profiles
         (user_id, student_code, institute_id, date_of_birth, gender, father_name, mother_name,
          address, state, district, city, pin_code, education_level, class_or_course, institution_name,
          mobile, alternate_mobile, aadhaar_last4, aadhaar_hash, category, referral_code,
          profile_photo_document_id, signature_document_id, profile_completion_pct)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, $20, $21, $22, $23, $24)`,
        [
          userId, registrationNumber, target.instituteId, d.dateOfBirth, d.gender, d.fatherName, d.motherName,
          d.address, d.state, d.district, d.city, d.pinCode, d.classOrCourse, d.classOrCourse, d.institutionName,
          mobileClean, altMobileClean, aadhaarLast4, aadhaarHash, d.category, d.referralCode,
          photoDocId, signatureDocId, profileCompletion,
        ],
      );

      linkedCounts = await linkPendingApplicationsToCandidate(client, userId, emailLower, mobileClean);

      await client.query('COMMIT');
    } catch (error) {
      await client.query('ROLLBACK').catch(() => undefined);
      for (const filePath of writtenFilePaths) {
        await unlink(filePath).catch(() => undefined);
      }
      throw error;
    } finally {
      client.release();
    }

    const emailResult = await sendOtrRegistrationEmail({
      registrationNumber,
      studentName: d.fullName,
      email: emailLower,
      organizationName: target.organizationName,
    }).catch(() => ({ status: 'failed' as const }));

    response.status(201).json({
      registration: {
        userId,
        registrationNumber,
        studentName: d.fullName,
        email: emailLower,
        mobile: mobileClean,
        organizationName: target.organizationName,
        photoDocumentId: photoDocId,
        signatureDocumentId: signatureDocId,
        emailDelivery: emailResult.status,
        linkedExamApplicationsCount: linkedCounts.examApplicationsLinked,
        linkedProgramApplicationsCount: linkedCounts.programApplicationsLinked,
      },
      message: linkedCounts.examApplicationsLinked > 0
        ? `OTR registration successful! Your Registration Number is ${registrationNumber}. ${linkedCounts.examApplicationsLinked} existing exam application(s) matching your email/mobile have been automatically linked to your Student Portal.`
        : `OTR registration successful! Your Registration Number is ${registrationNumber}. Use this Registration Number and your password to login and select your Test Category, Exam Center, and Paper Language.`,
    });
  }

  router.post('/public/otr-register', volunteerAuthLimiter, asyncRoute(async (request, response) => {
    await handleOtrRegistration(request, response, {
      instituteId: null,
      organizationName: 'ELTNOY Examination Portal',
    });
  }));

  router.post('/public/sites/:username/otr-register', volunteerAuthLimiter, asyncRoute(async (request, response) => {
    const institute = await resolveLiveInstituteBySlug(database, String(request.params.username || ''));
    if (!institute) {
      response.status(404).json({ error: 'Organization website not found.' });
      return;
    }
    await handleOtrRegistration(request, response, {
      instituteId: institute.instituteId,
      organizationName: institute.instituteName,
    });
  }));

  // =========================================================================
  // 1B. DEDICATED NGO SCHOLARSHIP PORTAL APIs (OTR + Email OTP + Login + ₹400 Split)
  // =========================================================================

  router.post('/public/sites/:username/scholarship-otr/start', volunteerAuthLimiter, asyncRoute(async (request, response) => {
    const institute = await resolveLiveInstituteBySlug(database, String(request.params.username || ''));
    if (!institute) {
      response.status(404).json({ error: 'Organization website not found.' });
      return;
    }
    const parsed = scholarshipOtrStartSchema.safeParse(request.body ?? {});
    if (!parsed.success) {
      response.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid registration details.' });
      return;
    }
    const d = parsed.data;
    const emailLower = d.email.toLowerCase();
    const existing = await database.query(
      `SELECT login_id FROM users WHERE lower(contact_email) = $1 AND role = 'candidate' LIMIT 1`,
      [emailLower],
    );
    if (existing.rows[0]) {
      response.status(409).json({
        error: 'This email is already registered. Please use Registered Candidate Login or Forgot Password to recover your OTR number.',
      });
      return;
    }

    const otpId = randomUUID();
    const otpCode = String(randomInt(100000, 1_000_000));
    const otpHash = createHash('sha256').update(`${otpId}:${otpCode}`).digest('hex');
    const passwordHash = await bcrypt.hash(d.password, 12);
    const mobileClean = d.mobile.replace(/[^0-9+]/g, '').slice(0, 20);
    const pendingPayload = {
      fullName: d.fullName,
      dateOfBirth: d.dateOfBirth,
      gender: d.gender,
      email: emailLower,
      mobile: mobileClean,
      passwordHash,
    };

    await database.query(
      `INSERT INTO ngo_scholarship_email_otps (id, institute_id, email, otp_hash, payload_json, expires_at)
       VALUES ($1, $2, $3, $4, $5::jsonb, now() + interval '10 minutes')`,
      [otpId, institute.instituteId, emailLower, otpHash, JSON.stringify(pendingPayload)],
    );

    const emailResult = await sendScholarshipOtpEmail({
      email: emailLower,
      studentName: d.fullName,
      otpCode,
      organizationName: institute.instituteName,
    }).catch(() => ({ status: 'failed' as const }));

    if (emailResult.status !== 'sent' && process.env.NODE_ENV !== 'test') {
      response.status(503).json({
        error: 'Unable to send OTP email right now. Please try again in a few minutes.',
      });
      return;
    }

    response.status(201).json({
      otpId,
      email: emailLower,
      emailDelivery: emailResult.status,
      expiresInSeconds: 600,
      message: `A 6-digit OTP has been sent to ${emailLower}.`,
    });
  }));

  router.post('/public/sites/:username/scholarship-otr/verify', volunteerAuthLimiter, asyncRoute(async (request, response) => {
    const institute = await resolveLiveInstituteBySlug(database, String(request.params.username || ''));
    if (!institute) {
      response.status(404).json({ error: 'Organization website not found.' });
      return;
    }
    const parsed = scholarshipOtrVerifySchema.safeParse(request.body ?? {});
    if (!parsed.success) {
      response.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid OTP input.' });
      return;
    }
    const { otpId, otpCode } = parsed.data;
    const expectedHash = createHash('sha256').update(`${otpId}:${otpCode}`).digest('hex');

    const client = await database.connect();
    let registrationNumber = '';
    let userId = '';
    let pending: Record<string, string> = {};
    try {
      await client.query('BEGIN');
      const otpRes = await client.query(
        `SELECT id, institute_id, email, otp_hash, payload_json, attempts, expires_at, verified_at
           FROM ngo_scholarship_email_otps
          WHERE id = $1 AND institute_id = $2
          FOR UPDATE`,
        [otpId, institute.instituteId],
      );
      const row = otpRes.rows[0];
      if (!row) {
        await client.query('ROLLBACK');
        response.status(404).json({ error: 'OTP session not found. Please start registration again.' });
        return;
      }
      if (row.verified_at) {
        await client.query('ROLLBACK');
        response.status(409).json({ error: 'This OTP has already been verified. Please login with your Registration Number.' });
        return;
      }
      if (new Date(String(row.expires_at)).getTime() <= Date.now()) {
        await client.query('ROLLBACK');
        response.status(410).json({ error: 'This OTP has expired. Please click Resend OTP.' });
        return;
      }
      if (Number(row.attempts ?? 0) >= 5) {
        await client.query('ROLLBACK');
        response.status(429).json({ error: 'Too many invalid OTP attempts. Please request a new OTP.' });
        return;
      }
      if (String(row.otp_hash) !== expectedHash) {
        await client.query('UPDATE ngo_scholarship_email_otps SET attempts = attempts + 1 WHERE id = $1', [otpId]);
        await client.query('COMMIT');
        response.status(400).json({ error: 'Incorrect 6-digit OTP. Please check your email and try again.' });
        return;
      }

      pending = (row.payload_json && typeof row.payload_json === 'object' ? row.payload_json : {}) as Record<string, string>;
      const emailLower = String(row.email).toLowerCase();
      const existing = await client.query(
        `SELECT login_id FROM users WHERE lower(contact_email) = $1 AND role = 'candidate' LIMIT 1`,
        [emailLower],
      );
      if (existing.rows[0]) {
        await client.query('ROLLBACK');
        response.status(409).json({
          error: `An OTR account (${String(existing.rows[0].login_id)}) already exists for this email. Please login.`,
        });
        return;
      }

      userId = randomUUID();
      let created = false;
      for (let attempt = 0; attempt < 5; attempt += 1) {
        const candidateRegNo = generateUniqueCode('OTR');
        const ins = await client.query(
          `INSERT INTO users (id, login_id, display_name, role, password_hash, contact_email, account_status)
           VALUES ($1, $2, $3, 'candidate', $4, $5, 'approved')
           ON CONFLICT (login_id) DO NOTHING
           RETURNING id, login_id`,
          [userId, candidateRegNo, pending.fullName || 'Student', pending.passwordHash, emailLower],
        );
        if (ins.rows[0]) {
          registrationNumber = String(ins.rows[0].login_id);
          created = true;
          break;
        }
      }
      if (!created) {
        await client.query('ROLLBACK');
        response.status(500).json({ error: 'Could not allocate Registration Number. Please try again.' });
        return;
      }

      await client.query(
        `INSERT INTO student_profiles
         (user_id, student_code, institute_id, date_of_birth, gender, mobile, profile_completion_pct)
         VALUES ($1, $2, $3, $4, $5, $6, 25)`,
        [userId, registrationNumber, institute.instituteId, pending.dateOfBirth || null, pending.gender || '', pending.mobile || ''],
      );
      await linkPendingApplicationsToCandidate(client, userId, emailLower, normalizeTenDigitMobile(pending.mobile || ''));
      await client.query('UPDATE ngo_scholarship_email_otps SET verified_at = now() WHERE id = $1', [otpId]);
      await client.query('COMMIT');
    } catch (error) {
      await client.query('ROLLBACK').catch(() => undefined);
      throw error;
    } finally {
      client.release();
    }

    const emailResult = await sendOtrRegistrationEmail({
      registrationNumber,
      studentName: pending.fullName || 'Student',
      email: pending.email || '',
      organizationName: institute.instituteName,
    }).catch(() => ({ status: 'failed' as const }));

    response.status(201).json({
      registration: {
        userId,
        registrationNumber,
        fullName: pending.fullName || 'Student',
        dateOfBirth: pending.dateOfBirth || '',
        gender: pending.gender || '',
        email: pending.email || '',
        mobile: pending.mobile || '',
        organizationName: institute.instituteName,
        emailDelivery: emailResult.status,
      },
      message: `Email verified! Your OTR Registration Number is ${registrationNumber}.`,
    });
  }));

  router.post('/public/sites/:username/scholarship-login', volunteerAuthLimiter, asyncRoute(async (request, response) => {
    const institute = await resolveLiveInstituteBySlug(database, String(request.params.username || ''));
    if (!institute) {
      response.status(404).json({ error: 'Organization website not found.' });
      return;
    }
    const parsed = scholarshipLoginSchema.safeParse(request.body ?? {});
    if (!parsed.success) {
      response.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Enter your credentials.' });
      return;
    }
    const identifier = parsed.data.identifier.trim();
    const { rows } = await database.query(
      `SELECT u.id, u.login_id, u.display_name, u.contact_email, u.password_hash, u.account_status,
              sp.student_code, sp.date_of_birth, sp.gender, sp.mobile, sp.father_name, sp.mother_name,
              sp.category, sp.address, sp.state, sp.district, sp.city, sp.pin_code, sp.class_or_course, sp.institution_name
         FROM users u
         LEFT JOIN student_profiles sp ON sp.user_id = u.id
        WHERE u.role = 'candidate'
          AND (upper(u.login_id) = upper($1) OR lower(u.contact_email) = lower($1))
        LIMIT 1`,
      [identifier],
    );
    const u = rows[0];
    if (!u || !(await bcrypt.compare(parsed.data.password, String(u.password_hash)))) {
      response.status(401).json({ error: 'Invalid Registration Number / Email or Password.' });
      return;
    }
    if (String(u.account_status) !== 'approved') {
      response.status(403).json({ error: 'This candidate account is not active.' });
      return;
    }

    const appsRes = await database.query(
      `SELECT id, application_code, sub_category, status, fee_paise, utr_number, form_data, created_at
         FROM ngo_program_applications
        WHERE institute_id = $1 AND program_type = 'scholarship'
          AND (user_id = $2 OR lower(applicant_email) = lower($3))
        ORDER BY created_at DESC
        LIMIT 20`,
      [institute.instituteId, u.id, String(u.contact_email || '')],
    );

    response.json({
      candidate: {
        userId: String(u.id),
        registrationNumber: String(u.student_code || u.login_id),
        fullName: String(u.display_name),
        email: String(u.contact_email || ''),
        mobile: String(u.mobile || ''),
        dateOfBirth: u.date_of_birth ? String(u.date_of_birth).slice(0, 10) : '',
        gender: String(u.gender || ''),
        fatherName: String(u.father_name || ''),
        motherName: String(u.mother_name || ''),
        category: String(u.category || ''),
        address: String(u.address || ''),
        state: String(u.state || ''),
        district: String(u.district || ''),
        city: String(u.city || ''),
        pinCode: String(u.pin_code || ''),
        currentClass: String(u.class_or_course || ''),
        schoolName: String(u.institution_name || ''),
      },
      applications: appsRes.rows.map((a) => ({
        id: String(a.id),
        applicationCode: String(a.application_code),
        subCategory: String(a.sub_category || ''),
        status: String(a.status),
        feePaise: Number(a.fee_paise ?? 0),
        utrNumber: a.utr_number ? String(a.utr_number) : null,
        formData: a.form_data,
        createdAt: a.created_at,
      })),
    });
  }));

  router.post('/public/sites/:username/scholarship-apply', donateLimiter, asyncRoute(async (request, response) => {
    const institute = await resolveLiveInstituteBySlug(database, String(request.params.username || ''));
    if (!institute) {
      response.status(404).json({ error: 'Organization website not found.' });
      return;
    }
    const parsed = scholarshipApplySchema.safeParse(request.body ?? {});
    if (!parsed.success) {
      response.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid scholarship application details.' });
      return;
    }
    const d = parsed.data;
    const emailLower = d.email.toLowerCase();
    const limitCheck = await assertProgramFormAllowed(database, institute.instituteId, 'scholarship', {
      email: emailLower,
      mobile: normalizeTenDigitMobile(d.mobile),
    });
    if (!limitCheck.allowed) {
      response.status(limitCheck.status).json({ error: limitCheck.error });
      return;
    }
    const customScholarshipFeeInr = limitCheck.portalControls.fees.scholarshipFeeInr;
    const effectiveScholarshipFeePaise = typeof customScholarshipFeeInr === 'number' && Number.isFinite(customScholarshipFeeInr) && customScholarshipFeeInr >= 0
      ? Math.round(customScholarshipFeeInr * 100)
      : NGO_SCHOLARSHIP_FORM_FEE_PAISE;
    const split = calculateNgoScholarshipFeeSplit(effectiveScholarshipFeePaise);
    const razorpayOrderId = (d.razorpayOrderId ?? '').trim();
    const razorpayPaymentId = (d.razorpayPaymentId ?? '').trim();
    let isRazorpayPayment = false;
    let paymentRef = '';
    const rzpRequiredForScholarship = isRazorpayAllowedForSlug(institute.slug)
      && Boolean((process.env.RAZORPAY_KEY_ID || '').trim() && (process.env.RAZORPAY_KEY_SECRET || '').trim());
    if (split.grossFeePaise === 0) {
      paymentRef = 'FREE_FORM';
    } else if (razorpayOrderId && razorpayPaymentId) {
      const rzpCheck = await database.query(
        `SELECT amount_paise FROM ngo_donations
          WHERE institute_id = $1 AND razorpay_order_id = $2 AND razorpay_payment_id = $3 AND status = 'verified'
          LIMIT 1`,
        [institute.instituteId, razorpayOrderId, razorpayPaymentId],
      );
      if (!rzpCheck.rows[0] || Number(rzpCheck.rows[0].amount_paise ?? 0) < split.grossFeePaise) {
        response.status(400).json({ error: 'Razorpay payment could not be verified or amount is insufficient.' });
        return;
      }
      if (await isRazorpayPaymentAlreadyConsumed(database, institute.instituteId, razorpayPaymentId)) {
        response.status(409).json({ error: 'This Razorpay payment has already been used for another application.' });
        return;
      }
      isRazorpayPayment = true;
      paymentRef = razorpayPaymentId;
    } else if (rzpRequiredForScholarship) {
      response.status(402).json({ error: 'Please complete the scholarship fee payment via Razorpay Checkout to submit this form.' });
      return;
    } else if (isValidUtr(d.utrNumber)) {
      paymentRef = normalizeUtr(d.utrNumber);
    } else {
      response.status(400).json({ error: 'Complete payment via Razorpay or enter a valid 6-40 character alphanumeric UPI UTR / Transaction ID.' });
      return;
    }
    const aadhaarDigits = (d.aadhaarNumber || '').replace(/[^0-9]/g, '');
    const aadhaarLast4 = aadhaarDigits.length === 12 ? aadhaarDigits.slice(-4) : '';
    const aadhaarHash = aadhaarDigits.length === 12 ? createHash('sha256').update(aadhaarDigits).digest('hex') : '';

    const client = await database.connect();
    let insertedApp: Record<string, unknown> | undefined;
    try {
      await client.query('BEGIN');
      const userRes = await client.query(
        `SELECT id FROM users WHERE role = 'candidate' AND (upper(login_id) = upper($1) OR lower(contact_email) = $2) LIMIT 1`,
        [d.registrationNumber, emailLower],
      );
      const candidateUserId = userRes.rows[0] ? String(userRes.rows[0].id) : null;

      const appId = randomUUID();
      const applicationCode = generateUniqueCode('SCH');
      const schemeSummary = d.selectedClasses.join(', ');
      const formData = {
        registrationNumber: d.registrationNumber,
        candidateName: d.candidateName,
        dateOfBirth: d.dateOfBirth,
        gender: d.gender,
        category: d.category,
        nationality: d.nationality,
        aadhaarLast4,
        email: emailLower,
        mobile: d.mobile,
        fatherName: d.fatherName,
        motherName: d.motherName,
        parentOccupation: d.parentOccupation,
        annualIncome: d.annualIncome,
        address: d.address,
        state: d.state,
        district: d.district,
        city: d.city,
        pinCode: d.pinCode,
        currentClass: d.currentClass,
        schoolName: d.schoolName,
        schoolType: d.schoolType,
        lastPassingYear: d.lastPassingYear,
        selectedClasses: d.selectedClasses,
        testType: d.testType,
        examCentreFirst: d.examCentreFirst,
        examCentreSecond: d.examCentreSecond,
        examMedium: d.examMedium,
        documents: d.documents,
        paymentMethod: isRazorpayPayment ? 'Razorpay' : d.paymentMethod,
        utrNumber: paymentRef,
        paymentRef,
        razorpayOrderId: isRazorpayPayment ? razorpayOrderId : null,
        razorpayPaymentId: isRazorpayPayment ? razorpayPaymentId : null,
        feeSplit: split,
        submissionMode: 'ngo_scholarship_portal',
      };

      // 1. Credit Client / NGO Wallet with Net Share (₹272 on ₹400) — UNIQUE payment_reference blocks reuse
      const clientPaymentRef = isRazorpayPayment ? `SCH-RZP-${paymentRef}` : `SCH-UPI-${paymentRef}`;
      const paymentTag = isRazorpayPayment ? `Razorpay ${paymentRef}` : `UTR ${paymentRef}`;
      const clientWalletRes = await client.query(
        `INSERT INTO institute_wallet_entries
         (id, institute_id, entry_type, amount_paise, description, payment_reference, created_by)
         VALUES ($1, $2, 'credit', $3, $4, $5, NULL)
         ON CONFLICT (payment_reference) DO NOTHING
         RETURNING id`,
        [
          randomUUID(),
          institute.instituteId,
          split.clientNetPaise,
          `Scholarship form net share (${applicationCode} · ${schemeSummary} · Gross ${formatInrFromPaise(split.grossFeePaise)} - ELTNOY ${formatInrFromPaise(split.totalEltnoyFeePaise)} · ${paymentTag})`.slice(0, 295),
          clientPaymentRef,
        ],
      );
      if (!clientWalletRes.rows[0]) {
        await client.query('ROLLBACK');
        response.status(409).json({ error: 'This payment reference has already been used for another payment.' });
        return;
      }

      // 2. Credit ELTNOY Platform Wallet (Super Admin) with 7% commission (₹28) + ₹100 Exam Conduct = ₹128
      const eltnoyPaymentRef = `ELTNOY-SCH-${paymentRef}`;
      const eltnoyWalletRes = await client.query(
        `INSERT INTO eltnoy_platform_wallet_entries
         (id, institute_id, source_type, application_id, application_code, exam_or_scheme, candidate_name,
          gross_fee_paise, commission_bps, commission_paise, exam_conduct_fee_paise,
          total_eltnoy_credit_paise, client_net_paise, payment_reference, description)
         VALUES ($1, $2, 'ngo_scholarship_form', $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)
         ON CONFLICT (payment_reference) DO NOTHING
         RETURNING id`,
        [
          randomUUID(),
          institute.instituteId,
          appId,
          applicationCode,
          `Scholarship (${schemeSummary})`.slice(0, 140),
          d.candidateName,
          split.grossFeePaise,
          split.commissionBps,
          split.commissionPaise,
          split.examConductFeePaise,
          split.totalEltnoyFeePaise,
          split.clientNetPaise,
          eltnoyPaymentRef,
          `7% Commission (${formatInrFromPaise(split.commissionPaise)}) + Exam Conduct (${formatInrFromPaise(split.examConductFeePaise)}) on ${formatInrFromPaise(split.grossFeePaise)} NGO Scholarship Form (${applicationCode} · ${paymentTag})`,
        ],
      );
      if (!eltnoyWalletRes.rows[0]) {
        await client.query('ROLLBACK');
        response.status(409).json({ error: 'This payment reference has already been recorded.' });
        return;
      }

      // 3. Persist the scholarship application
      const appRes = await client.query(
        `INSERT INTO ngo_program_applications
         (id, application_code, institute_id, user_id, program_type, sub_category,
          applicant_name, applicant_email, applicant_mobile, form_data, fee_paise, utr_number)
         VALUES ($1, $2, $3, $4, 'scholarship', $5, $6, $7, $8, $9::jsonb, $10, $11)
         RETURNING id, application_code, sub_category, status, fee_paise, utr_number, created_at`,
        [
          appId,
          applicationCode,
          institute.instituteId,
          candidateUserId,
          schemeSummary.slice(0, 80),
          d.candidateName,
          emailLower,
          d.mobile,
          JSON.stringify(formData),
          split.grossFeePaise,
          paymentRef,
        ],
      );
      insertedApp = appRes.rows[0];

      // 4. Sync OTR student profile with the newly submitted details
      if (candidateUserId) {
        await client.query(
          `UPDATE student_profiles
              SET father_name = $2, mother_name = $3, category = $4, address = $5, state = $6,
                  district = $7, city = $8, pin_code = $9, class_or_course = $10, institution_name = $11,
                  aadhaar_last4 = COALESCE(NULLIF($12, ''), aadhaar_last4),
                  aadhaar_hash = COALESCE(NULLIF($13, ''), aadhaar_hash),
                  profile_completion_pct = 100, updated_at = now()
            WHERE user_id = $1`,
          [
            candidateUserId, d.fatherName, d.motherName, d.category, d.address, d.state,
            d.district, d.city, d.pinCode, d.currentClass, d.schoolName, aadhaarLast4, aadhaarHash,
          ],
        );
      }

      await client.query('COMMIT');
    } catch (error) {
      await client.query('ROLLBACK').catch(() => undefined);
      throw error;
    } finally {
      client.release();
    }

    response.status(201).json({
      application: {
        id: String(insertedApp!.id),
        applicationCode: String(insertedApp!.application_code),
        subCategory: String(insertedApp!.sub_category),
        selectedClasses: d.selectedClasses,
        examMedium: d.examMedium,
        testType: d.testType,
        examCentreFirst: d.examCentreFirst,
        status: String(insertedApp!.status),
        feePaise: Number(insertedApp!.fee_paise),
        utrNumber: String(insertedApp!.utr_number),
        feeSplit: split,
        createdAt: insertedApp!.created_at,
      },
      message: split.grossFeePaise > 0
        ? `Scholarship application ${String(insertedApp!.application_code)} submitted and ₹${Math.round(split.grossFeePaise / 100)} payment recorded!`
        : `Scholarship application ${String(insertedApp!.application_code)} submitted successfully!`,
    });
  }));

  router.get('/ngo/:username/content', asyncRoute(async (request, response) => {
    const institute = await resolveLiveInstituteBySlug(database, String(request.params.username || ''));
    if (!institute) {
      response.status(404).json({ error: 'Organization website not found.' });
      return;
    }
    const { rows } = await database.query(
      `SELECT w.slug, w.title, w.tagline, w.about, w.organization_type_code, w.template_family,
              w.social_links, w.important_links, w.show_sections, w.branding_removed,
              wc.published_json
       FROM institute_websites w
       LEFT JOIN website_content wc ON wc.institute_id = w.institute_id
       WHERE w.institute_id = $1 AND w.status = 'active'`,
      [institute.instituteId],
    );
    if (!rows[0]) {
      response.status(404).json({ error: 'Published content is unavailable.' });
      return;
    }
    response.set('Cache-Control', 'no-store').json({
      instituteName: institute.instituteName,
      slug: institute.slug,
      content: rows[0],
    });
  }));

  router.get('/ngo/:username/notices', asyncRoute(async (request, response) => {
    const institute = await resolveLiveInstituteBySlug(database, String(request.params.username || ''));
    if (!institute) {
      response.status(404).json({ error: 'Organization website not found.' });
      return;
    }
    const { rows } = await database.query(
      `SELECT id, title, body, link_url, published_at, created_at
       FROM institute_website_notices
       WHERE institute_id = $1 AND is_published = true AND removed_at IS NULL
       ORDER BY COALESCE(published_at, created_at) DESC
       LIMIT 50`,
      [institute.instituteId],
    );
    response.set('Cache-Control', 'no-store').json({ notices: rows });
  }));

  router.get('/ngo/:username/statistics', asyncRoute(async (request, response) => {
    const institute = await resolveLiveInstituteBySlug(database, String(request.params.username || ''));
    if (!institute) {
      response.status(404).json({ error: 'Organization website not found.' });
      return;
    }
    const [appsRes, memRes, volRes, noticesRes, contentRes, paymentRes] = await Promise.all([
      database.query(
        `SELECT program_type, COUNT(*)::int AS total
         FROM ngo_program_applications
         WHERE institute_id = $1 AND status = 'approved'
         GROUP BY program_type`,
        [institute.instituteId],
      ),
      database.query(
        `SELECT COUNT(*)::int AS total FROM ngo_memberships WHERE institute_id = $1 AND status = 'approved'`,
        [institute.instituteId],
      ),
      database.query(
        `SELECT COUNT(*)::int AS total FROM volunteer_profiles WHERE institute_id = $1 AND verification_status = 'verified'`,
        [institute.instituteId],
      ),
      database.query(
        `SELECT COUNT(*)::int AS total FROM institute_website_notices WHERE institute_id = $1 AND is_published = true AND removed_at IS NULL`,
        [institute.instituteId],
      ),
      database.query(
        `SELECT published_json->'impactMetrics' AS impact_metrics FROM website_content WHERE institute_id = $1`,
        [institute.instituteId],
      ),
      database.query(
        `SELECT upi_id, upi_payee_name FROM subscription_settings WHERE id = 'default' LIMIT 1`,
      ),
    ]);
    const byType = Object.fromEntries(appsRes.rows.map((r) => [String(r.program_type), Number(r.total)]));
    const upiRow = paymentRes.rows[0];
    const razorpayExclusive = isRazorpayAllowedForSlug(institute.slug);
    response.set('Cache-Control', 'no-store').json({
      verifiedCounts: {
        approvedScholarships: byType.scholarship ?? 0,
        approvedFreeEducation: byType.free_education ?? 0,
        approvedJobs: byType.job ?? 0,
        approvedMembers: Number(memRes.rows[0]?.total ?? 0),
        verifiedVolunteers: Number(volRes.rows[0]?.total ?? 0),
        publishedNotices: Number(noticesRes.rows[0]?.total ?? 0),
      },
      approvedImpactMetrics: Array.isArray(contentRes.rows[0]?.impact_metrics) ? contentRes.rows[0].impact_metrics : [],
      paymentGateway: razorpayExclusive
        ? {
            upiId: '',
            upiPayeeName: String(institute.instituteName || 'Organization'),
          }
        : {
            upiId: String(upiRow?.upi_id || ''),
            upiPayeeName: String(upiRow?.upi_payee_name || institute.instituteName || 'Organization'),
          },
    });
  }));

  router.get('/ngo/certificates/verify/:code', asyncRoute(async (request, response) => {
    const code = String(request.params.code || '').trim().toUpperCase();
    if (!CODE_RE.test(code)) {
      response.status(404).json({ valid: false, error: 'Certificate not found.' });
      return;
    }
    const { rows } = await database.query(
      `SELECT c.certificate_code, c.certificate_type, c.title, c.recipient_role, c.issued_at,
              u.display_name AS institute_name
       FROM ngo_certificates c
       JOIN users u ON u.id = c.institute_id
       WHERE upper(c.certificate_code) = $1
       LIMIT 1`,
      [code],
    );
    if (!rows[0]) {
      response.status(404).json({ valid: false, error: 'Certificate not found.' });
      return;
    }
    // Minimal public verification info only — never expose private student/volunteer personal details.
    response.set('Cache-Control', 'no-store').json({
      valid: true,
      certificate: {
        certificateCode: rows[0].certificate_code,
        certificateType: rows[0].certificate_type,
        title: rows[0].title,
        recipientRole: rows[0].recipient_role,
        issuedAt: rows[0].issued_at,
        instituteName: rows[0].institute_name,
      },
    });
  }));

  // =========================================================================
  // 2. STUDENT APIs (authenticated `candidate` role; reuses `users` + `auth_sessions`)
  // =========================================================================

  router.get('/ngo/student/profile', ...studentGuard, asyncRoute(async (request, response) => {
    const user = (request as AuthenticatedRequest).user!;
    let { rows } = await database.query(
      `SELECT sp.*, u.display_name, u.login_id, u.contact_email
       FROM student_profiles sp
       JOIN users u ON u.id = sp.user_id
       WHERE sp.user_id = $1`,
      [user.id],
    );
    if (!rows[0]) {
      const studentCode = generateUniqueCode('STU');
      await database.query(
        `INSERT INTO student_profiles (user_id, student_code)
         VALUES ($1, $2)
         ON CONFLICT (user_id) DO NOTHING`,
        [user.id, studentCode],
      );
      ({ rows } = await database.query(
        `SELECT sp.*, u.display_name, u.login_id, u.contact_email
         FROM student_profiles sp
         JOIN users u ON u.id = sp.user_id
         WHERE sp.user_id = $1`,
        [user.id],
      ));
    }
    response.set('Cache-Control', 'no-store').json({ profile: rows[0] });
  }));

  router.put('/ngo/student/profile', ...studentGuard, asyncRoute(async (request, response) => {
    const user = (request as AuthenticatedRequest).user!;
    const parsed = studentProfileUpdateSchema.safeParse(request.body);
    if (!parsed.success) {
      response.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid profile data.' });
      return;
    }
    const data = parsed.data;
    let instituteId: string | null | undefined = undefined;
    if (data.instituteUsername) {
      const inst = await resolveLiveInstituteBySlug(database, data.instituteUsername);
      if (!inst) {
        response.status(404).json({ error: 'Selected organization website not found.' });
        return;
      }
      instituteId = inst.instituteId;
    }

    const existingRes = await database.query('SELECT * FROM student_profiles WHERE user_id = $1', [user.id]);
    const existing = existingRes.rows[0];
    if (!existing) {
      await database.query(
        'INSERT INTO student_profiles (user_id, student_code) VALUES ($1, $2) ON CONFLICT (user_id) DO NOTHING',
        [user.id, generateUniqueCode('STU')],
      );
    }
    const merged = {
      institute_id: instituteId !== undefined ? instituteId : (existing?.institute_id ?? null),
      date_of_birth: data.dateOfBirth !== undefined ? data.dateOfBirth : (existing?.date_of_birth ?? null),
      gender: data.gender ?? existing?.gender ?? '',
      father_name: data.fatherName ?? existing?.father_name ?? '',
      mother_name: data.motherName ?? existing?.mother_name ?? '',
      address: data.address ?? existing?.address ?? '',
      state: data.state ?? existing?.state ?? '',
      district: data.district ?? existing?.district ?? '',
      city: data.city ?? existing?.city ?? '',
      pin_code: data.pinCode ?? existing?.pin_code ?? '',
      education_level: data.educationLevel ?? existing?.education_level ?? '',
      class_or_course: data.classOrCourse ?? existing?.class_or_course ?? '',
      institution_name: data.institutionName ?? existing?.institution_name ?? '',
      board_or_university: data.boardOrUniversity ?? existing?.board_or_university ?? '',
      academic_year: data.academicYear ?? existing?.academic_year ?? '',
      previous_qualification: data.previousQualification ?? existing?.previous_qualification ?? '',
      academic_score: data.academicScore ?? existing?.academic_score ?? '',
    };
    const completionPct = computeStudentProfileCompletion(merged);
    const { rows } = await database.query(
      `UPDATE student_profiles
       SET institute_id = $2, date_of_birth = $3, gender = $4, father_name = $5, mother_name = $6,
           address = $7, state = $8, district = $9, city = $10, pin_code = $11,
           education_level = $12, class_or_course = $13, institution_name = $14,
           board_or_university = $15, academic_year = $16, previous_qualification = $17,
           academic_score = $18, profile_completion_pct = $19, updated_at = now()
       WHERE user_id = $1
       RETURNING *`,
      [
        user.id, merged.institute_id, merged.date_of_birth, merged.gender, merged.father_name,
        merged.mother_name, merged.address, merged.state, merged.district, merged.city, merged.pin_code,
        merged.education_level, merged.class_or_course, merged.institution_name, merged.board_or_university,
        merged.academic_year, merged.previous_qualification, merged.academic_score, completionPct,
      ],
    );
    response.set('Cache-Control', 'no-store').json({ profile: rows[0] });
  }));

  router.get('/ngo/student/applications', ...studentGuard, asyncRoute(async (request, response) => {
    const user = (request as AuthenticatedRequest).user!;
    const { rows } = await database.query(
      `SELECT a.id, a.application_code, a.institute_id, u.display_name AS institute_name,
              a.program_type, a.sub_category, a.form_data, a.status, a.review_notes,
              a.fee_paise, a.created_at, a.updated_at
       FROM ngo_program_applications a
       JOIN users u ON u.id = a.institute_id
       WHERE a.user_id = $1
       ORDER BY a.created_at DESC`,
      [user.id],
    );
    response.set('Cache-Control', 'no-store').json({ applications: rows });
  }));

  router.post('/ngo/student/applications', ...studentGuard, asyncRoute(async (request, response) => {
    const user = (request as AuthenticatedRequest).user!;
    const parsed = studentApplicationSchema.safeParse(request.body);
    if (!parsed.success) {
      response.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid application payload.' });
      return;
    }
    const { instituteUsername, programType, subCategory, formData } = parsed.data;
    const institute = await resolveLiveInstituteBySlug(database, instituteUsername);
    if (!institute) {
      response.status(404).json({ error: 'Target organization website not found.' });
      return;
    }
    const limitCheck = await assertProgramFormAllowed(database, institute.instituteId, programType, {
      userId: user.id,
      email: typeof formData.email === 'string' ? formData.email.toLowerCase() : '',
      mobile: typeof formData.mobile === 'string' ? normalizeTenDigitMobile(formData.mobile) : '',
    });
    if (!limitCheck.allowed) {
      response.status(limitCheck.status).json({ error: limitCheck.error });
      return;
    }
    const id = randomUUID();
    const prefix = programType === 'scholarship' ? 'SCH' : programType === 'free_education' ? 'EDU' : 'JOB';
    const applicationCode = generateUniqueCode(prefix);
    // Payment safety: zero automatic charges for scholarship, free education, or job applications.
    const { rows } = await database.query(
      `INSERT INTO ngo_program_applications
       (id, application_code, institute_id, user_id, program_type, sub_category, form_data, fee_paise)
       VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb, 0)
       RETURNING id, application_code, institute_id, program_type, sub_category, status, fee_paise, created_at`,
      [id, applicationCode, institute.instituteId, user.id, programType, subCategory, JSON.stringify(formData)],
    );
    response.status(201).json({ application: rows[0] });
  }));

  router.get('/ngo/student/documents', ...studentGuard, asyncRoute(async (request, response) => {
    const user = (request as AuthenticatedRequest).user!;
    const { rows } = await database.query(
      `SELECT id, doc_type, file_name, mime_type, size_bytes, verified, uploaded_at
       FROM ngo_user_documents
       WHERE user_id = $1 AND owner_role = 'candidate'
       ORDER BY uploaded_at DESC`,
      [user.id],
    );
    response.set('Cache-Control', 'no-store').json({ documents: rows });
  }));

  router.post('/ngo/student/documents', ...studentGuard, docUploadLimiter, asyncRoute(async (request, response) => {
    const user = (request as AuthenticatedRequest).user!;
    const policy = getInstitutionDocumentPolicy();
    if (!policy.uploadEnabled) {
      throw new DocumentHttpError(503, 'Private document storage is currently unavailable.');
    }
    const docType = String(request.query.docType || 'other');
    if (!(DOC_TYPES as readonly string[]).includes(docType)) {
      throw new DocumentHttpError(400, 'Invalid document type.');
    }
    if (request.headers['content-type'] !== 'application/octet-stream') {
      throw new DocumentHttpError(415, 'Upload the file as application/octet-stream.');
    }
    const staged = await stageUpload(request, {
      maxBytes: Math.min(policy.maxBytes ?? 5 * 1024 * 1024, 5 * 1024 * 1024),
      allowedMediaTypes: SUPPORTED_DOCUMENT_MEDIA_TYPES,
    });
    const storageKey = randomUUID();
    const id = randomUUID();
    const rawFilename = typeof request.query.filename === 'string' ? request.query.filename : `${docType}.bin`;
    const safeFileName = rawFilename.replace(/[^A-Za-z0-9._ -]/g, '_').slice(0, 180) || `${docType}.bin`;
    let finalPath: string | undefined;
    try {
      finalPath = await finalizeStagedFile(staged.quarantinePath, storageKey);
      const { rows } = await database.query(
        `INSERT INTO ngo_user_documents
         (id, user_id, owner_role, doc_type, file_name, mime_type, size_bytes, storage_key)
         VALUES ($1, $2, 'candidate', $3, $4, $5, $6, $7)
         RETURNING id, doc_type, file_name, mime_type, size_bytes, verified, uploaded_at`,
        [id, user.id, docType, safeFileName, staged.detectedMediaType, staged.fileSizeBytes, storageKey],
      );
      if (docType === 'photo') {
        await database.query(
          `UPDATE student_profiles SET profile_photo_document_id = $2, updated_at = now() WHERE user_id = $1`,
          [user.id, id],
        );
      }
      response.status(201).json({ document: rows[0] });
    } catch (error) {
      await cleanupUpload(staged, finalPath);
      throw error;
    }
  }));

  router.get('/ngo/student/documents/:id/content', ...studentGuard, asyncRoute(async (request, response) => {
    const user = (request as AuthenticatedRequest).user!;
    const docId = String(request.params.id || '');
    if (!UUID_RE.test(docId)) {
      response.status(404).json({ error: 'Document not found.' });
      return;
    }
    const { rows } = await database.query(
      `SELECT storage_key, mime_type FROM ngo_user_documents
       WHERE id = $1 AND user_id = $2 AND owner_role = 'candidate'`,
      [docId, user.id],
    );
    if (!rows[0]) {
      response.status(404).json({ error: 'Document not found.' });
      return;
    }
    await streamStoredObject(response, String(rows[0].storage_key), String(rows[0].mime_type));
  }));

  router.get('/ngo/student/notifications', ...studentGuard, asyncRoute(async (request, response) => {
    const user = (request as AuthenticatedRequest).user!;
    const { rows } = await database.query(
      `SELECT id, title, body, category, is_read, created_at
       FROM ngo_notifications
       WHERE user_id = $1
       ORDER BY created_at DESC
       LIMIT 50`,
      [user.id],
    );
    response.set('Cache-Control', 'no-store').json({ notifications: rows });
  }));

  router.put('/ngo/student/notifications/:id/read', ...studentGuard, asyncRoute(async (request, response) => {
    const user = (request as AuthenticatedRequest).user!;
    const notifId = String(request.params.id || '');
    if (!UUID_RE.test(notifId)) {
      response.status(404).json({ error: 'Notification not found.' });
      return;
    }
    const { rows } = await database.query(
      `UPDATE ngo_notifications SET is_read = true
       WHERE id = $1 AND user_id = $2
       RETURNING id, is_read`,
      [notifId, user.id],
    );
    if (!rows[0]) {
      response.status(404).json({ error: 'Notification not found.' });
      return;
    }
    response.json({ notification: rows[0] });
  }));

  // =========================================================================
  // 3. VOLUNTEER APIs (separate `volunteer` role on `users` + `auth_sessions`)
  // =========================================================================

  // Fallback in-memory OTP store only when an institute_id cannot be resolved for DB persistence.
  const volunteerEmailOtps = new Map<string, { otpHash: string; expiresAt: number; attempts: number; verified: boolean }>();

  router.post('/ngo/volunteer/send-otp', volunteerAuthLimiter, asyncRoute(async (request, response) => {
    const parsed = volunteerSendOtpSchema.safeParse(request.body ?? {});
    if (!parsed.success) {
      response.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Enter a valid email address.' });
      return;
    }
    const { email, fullName, instituteUsername } = parsed.data;
    const emailLower = email.toLowerCase();
    let organizationName = 'Grow India Education and Social Welfare Foundation';
    let instituteId: string | null = null;
    if (instituteUsername) {
      const inst = await resolveLiveInstituteBySlug(database, instituteUsername);
      if (inst?.instituteName) organizationName = inst.instituteName;
      if (inst?.instituteId) instituteId = inst.instituteId;
    }
    if (!instituteId) {
      const fallbackInst = await database.query(
        `SELECT u.id, u.display_name FROM users u WHERE u.role = 'center' ORDER BY u.created_at ASC LIMIT 1`,
      );
      if (fallbackInst.rows[0]?.id) instituteId = String(fallbackInst.rows[0].id);
    }
    const now = Date.now();
    const otpCode = String(randomInt(100000, 1_000_000));
    const otpHash = createHash('sha256').update(`${emailLower}:${otpCode}`).digest('hex');
    const expiresAt = new Date(now + 10 * 60 * 1000);

    if (instituteId) {
      await database.query(
        `INSERT INTO ngo_scholarship_email_otps (id, institute_id, email, otp_hash, payload_json, expires_at)
         VALUES ($1, $2, $3, $4, $5::jsonb, $6)`,
        [randomUUID(), instituteId, emailLower, otpHash, JSON.stringify({ purpose: 'volunteer_registration' }), expiresAt],
      );
    } else {
      for (const [key, rec] of volunteerEmailOtps.entries()) {
        if (rec.expiresAt <= now) volunteerEmailOtps.delete(key);
      }
      volunteerEmailOtps.set(emailLower, {
        otpHash,
        expiresAt: expiresAt.getTime(),
        attempts: 0,
        verified: false,
      });
    }

    const emailResult = await sendVolunteerOtpEmail({
      email: emailLower,
      fullName: fullName || 'Volunteer',
      otpCode,
      organizationName,
    }).catch(() => ({ status: 'failed' as const }));

    if (emailResult.status !== 'sent' && process.env.NODE_ENV !== 'test') {
      response.status(503).json({
        error: 'Unable to send OTP email right now. Please try again in a few minutes.',
      });
      return;
    }

    response.status(201).json({
      ok: true,
      email: emailLower,
      emailDelivery: emailResult.status,
      expiresInSeconds: 600,
      message: `A 6-digit OTP has been sent to ${emailLower}.`,
    });
  }));

  router.post('/ngo/volunteer/verify-otp', volunteerAuthLimiter, asyncRoute(async (request, response) => {
    const parsed = volunteerVerifyOtpSchema.safeParse(request.body ?? {});
    if (!parsed.success) {
      response.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Enter a valid 6-digit OTP.' });
      return;
    }
    const emailLower = parsed.data.email.toLowerCase();
    const expectedHash = createHash('sha256').update(`${emailLower}:${parsed.data.otpCode}`).digest('hex');

    const dbOtp = await database.query(
      `SELECT id, otp_hash, attempts, expires_at, verified_at
       FROM ngo_scholarship_email_otps
       WHERE lower(email) = $1 AND payload_json->>'purpose' = 'volunteer_registration'
       ORDER BY created_at DESC
       LIMIT 1`,
      [emailLower],
    );
    const row = dbOtp.rows[0] as { id: string; otp_hash: string; attempts: number; expires_at: string; verified_at: string | null } | undefined;
    if (row) {
      if (row.verified_at) {
        response.json({ verified: true, email: emailLower, message: 'Email OTP verified successfully.' });
        return;
      }
      if (new Date(row.expires_at).getTime() <= Date.now()) {
        response.status(410).json({ error: 'This OTP has expired. Please click Resend OTP.' });
        return;
      }
      if (Number(row.attempts) >= 5) {
        response.status(429).json({ error: 'Too many incorrect attempts. Please request a new OTP.' });
        return;
      }
      if (row.otp_hash !== expectedHash) {
        await database.query('UPDATE ngo_scholarship_email_otps SET attempts = attempts + 1 WHERE id = $1', [row.id]);
        response.status(400).json({ error: 'Incorrect 6-digit OTP. Please check your email and try again.' });
        return;
      }
      await database.query('UPDATE ngo_scholarship_email_otps SET verified_at = now() WHERE id = $1', [row.id]);
      response.json({
        verified: true,
        email: emailLower,
        message: 'Email OTP verified successfully.',
      });
      return;
    }

    const rec = volunteerEmailOtps.get(emailLower);
    if (!rec) {
      response.status(404).json({ error: 'No active OTP found for this email. Please click Send OTP first.' });
      return;
    }
    if (rec.expiresAt <= Date.now()) {
      volunteerEmailOtps.delete(emailLower);
      response.status(410).json({ error: 'This OTP has expired. Please click Resend OTP.' });
      return;
    }
    if (rec.attempts >= 5) {
      volunteerEmailOtps.delete(emailLower);
      response.status(429).json({ error: 'Too many incorrect attempts. Please request a new OTP.' });
      return;
    }
    if (rec.otpHash !== expectedHash) {
      rec.attempts += 1;
      response.status(400).json({ error: 'Incorrect 6-digit OTP. Please check your email and try again.' });
      return;
    }
    rec.verified = true;
    response.json({
      verified: true,
      email: emailLower,
      message: 'Email OTP verified successfully.',
    });
  }));

  router.post('/ngo/volunteer/register', volunteerAuthLimiter, asyncRoute(async (request, response) => {
    const parsed = volunteerRegisterSchema.safeParse(request.body);
    if (!parsed.success) {
      response.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid volunteer registration data.' });
      return;
    }
    const data = parsed.data;
    let instituteId: string | null = null;
    let organizationName = 'Organization';
    if (data.instituteUsername) {
      const inst = await resolveLiveInstituteBySlug(database, data.instituteUsername);
      if (!inst) {
        response.status(404).json({ error: 'Target organization website not found.' });
        return;
      }
      instituteId = inst.instituteId;
      if (inst.instituteName) organizationName = inst.instituteName;
    }
    const loginId = data.username.toLowerCase();
    const email = data.email.toLowerCase();
    const verifiedDbOtp = await database.query(
      `SELECT id FROM ngo_scholarship_email_otps
       WHERE lower(email) = $1
         AND payload_json->>'purpose' = 'volunteer_registration'
         AND verified_at IS NOT NULL
         AND verified_at > now() - interval '30 minutes'
       ORDER BY verified_at DESC
       LIMIT 1`,
      [email],
    );
    const memOtp = volunteerEmailOtps.get(email);
    const isMemVerified = Boolean(memOtp && memOtp.verified && memOtp.expiresAt + 20 * 60 * 1000 > Date.now());
    if (!verifiedDbOtp.rows[0] && !isMemVerified) {
      response.status(400).json({ error: 'Please verify your Email OTP before completing volunteer registration.' });
      return;
    }
    const passwordHash = await bcrypt.hash(data.password, 12);
    const userId = randomUUID();
    const volunteerCode = generateUniqueCode('VOL');
    const rawToken = newSessionToken();
    const tokenHash = hashSessionToken(rawToken);
    const expiresAt = new Date(Date.now() + SESSION_TTL_MS);

    const client = await database.connect();
    try {
      await client.query('BEGIN');
      const dupCheck = await client.query(
        'SELECT id FROM users WHERE lower(login_id) = $1 OR lower(contact_email) = $2 LIMIT 1',
        [loginId, email],
      );
      if (dupCheck.rows[0]) {
        await client.query('ROLLBACK');
        response.status(409).json({ error: 'An account with this username or email already exists.' });
        return;
      }
      await client.query(
        `INSERT INTO users (id, login_id, display_name, role, password_hash, contact_email, account_status)
         VALUES ($1, $2, $3, 'volunteer', $4, $5, 'approved')`,
        [userId, loginId, data.fullName, passwordHash, email],
      );
      await client.query(
        `INSERT INTO volunteer_profiles
         (user_id, volunteer_code, institute_id, date_of_birth, gender, address, state, district,
          city, pin_code, qualification, occupation, skills, experience, interests, preferred_location, availability)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17)`,
        [
          userId, volunteerCode, instituteId, data.dateOfBirth ?? null, data.gender,
          data.address, data.state, data.district, data.city, data.pinCode,
          data.qualification, data.occupation, data.skills, data.experience,
          data.interests, data.preferredLocation, data.availability,
        ],
      );
      await client.query(
        'INSERT INTO auth_sessions (token_hash, user_id, expires_at) VALUES ($1, $2, $3)',
        [tokenHash, userId, expiresAt],
      );
      await client.query('COMMIT');
    } catch (error) {
      await client.query('ROLLBACK').catch(() => undefined);
      throw error;
    } finally {
      client.release();
    }

    volunteerEmailOtps.delete(email);
    const emailResult = await sendVolunteerRegistrationDetailsEmail({
      email,
      fullName: data.fullName,
      volunteerCode,
      username: loginId,
      mobile: data.mobile,
      state: data.state,
      district: data.district,
      workAreas: data.interests,
      feeInr: 500,
      organizationName,
    }).catch(() => ({ status: 'failed' as const }));

    setSessionCookie(response, rawToken);
    response.status(201).json({
      volunteer: {
        id: userId,
        volunteerCode,
        username: loginId,
        fullName: data.fullName,
        email,
        role: 'volunteer',
        instituteId,
      },
      emailDelivery: emailResult.status,
    });
  }));

  router.post('/ngo/volunteer/login', volunteerAuthLimiter, asyncRoute(async (request, response) => {
    const parsed = volunteerLoginSchema.safeParse(request.body);
    if (!parsed.success) {
      response.status(400).json({ error: 'Enter your username/email and password.' });
      return;
    }
    const identifier = parsed.data.identifier.toLowerCase();
    const { rows } = await database.query(
      `SELECT u.id, u.login_id, u.display_name, u.contact_email, u.password_hash, u.role, u.account_status,
              vp.volunteer_code, vp.institute_id
       FROM users u
       LEFT JOIN volunteer_profiles vp ON vp.user_id = u.id
       WHERE (lower(u.login_id) = $1 OR lower(u.contact_email) = $1) AND u.role = 'volunteer'
       LIMIT 1`,
      [identifier],
    );
    const user = rows[0];
    if (!user || !(await bcrypt.compare(parsed.data.password, String(user.password_hash)))) {
      response.status(401).json({ error: 'Invalid volunteer credentials.' });
      return;
    }
    if (user.account_status !== 'approved') {
      response.status(403).json({ error: 'This volunteer account is not active.' });
      return;
    }
    const rawToken = newSessionToken();
    const tokenHash = hashSessionToken(rawToken);
    const expiresAt = new Date(Date.now() + SESSION_TTL_MS);
    // Single active session per volunteer account.
    await database.query(
      'UPDATE auth_sessions SET revoked_at = now() WHERE user_id = $1 AND revoked_at IS NULL',
      [user.id],
    );
    await database.query(
      'INSERT INTO auth_sessions (token_hash, user_id, expires_at) VALUES ($1, $2, $3)',
      [tokenHash, user.id, expiresAt],
    );
    setSessionCookie(response, rawToken);
    response.json({
      volunteer: {
        id: user.id,
        volunteerCode: user.volunteer_code,
        username: user.login_id,
        fullName: user.display_name,
        email: user.contact_email,
        role: 'volunteer',
        instituteId: user.institute_id,
      },
    });
  }));

  router.post('/ngo/volunteer/logout', volunteerGuard, asyncRoute(async (request, response) => {
    const req = request as VolunteerRequest;
    if (req.volunteerSessionTokenHash) {
      await database.query(
        'UPDATE auth_sessions SET revoked_at = now() WHERE token_hash = $1 AND revoked_at IS NULL',
        [req.volunteerSessionTokenHash],
      );
    }
    clearSessionCookie(response);
    response.json({ ok: true });
  }));

  router.get('/ngo/volunteer/profile', volunteerGuard, asyncRoute(async (request, response) => {
    const vol = (request as VolunteerRequest).volunteer!;
    const { rows } = await database.query(
      `SELECT vp.*, u.display_name, u.login_id, u.contact_email,
              inst.display_name AS institute_name,
              inst.registration_number AS institute_registration_number,
              inst.contact_email AS institute_email,
              inst.registered_address AS institute_address,
              inst.website AS institute_website,
              iw.slug AS institute_slug,
              iw.tagline AS institute_tagline,
              ip.official_phone AS institute_phone,
              ip.head_name AS institute_head_name,
              ip.head_designation AS institute_head_designation,
              ip.authorized_person_name AS institute_auth_name,
              ip.authorized_person_designation AS institute_auth_designation,
              (
                SELECT m.id
                FROM institute_website_media m
                WHERE m.institute_id = vp.institute_id
                  AND m.kind = 'logo'
                  AND m.removed_at IS NULL
                ORDER BY m.created_at DESC
                LIMIT 1
              ) AS institute_logo_id
       FROM volunteer_profiles vp
       JOIN users u ON u.id = vp.user_id
       LEFT JOIN users inst ON inst.id = vp.institute_id
       LEFT JOIN institute_websites iw ON iw.institute_id = vp.institute_id
       LEFT JOIN institute_identity_profiles ip ON ip.institute_id = vp.institute_id
       WHERE vp.user_id = $1`,
      [vol.id],
    );
    const rawProfile = (rows[0] ?? null) as Record<string, unknown> | null;
    const slug = rawProfile?.institute_slug ? String(rawProfile.institute_slug) : '';
    const logoId = rawProfile?.institute_logo_id ? String(rawProfile.institute_logo_id) : '';
    const profile: Record<string, unknown> | null = rawProfile
      ? {
          ...rawProfile,
          institute_logo_url: slug && logoId ? `/api/public/sites/${encodeURIComponent(slug)}/media/${encodeURIComponent(logoId)}` : null,
          institute_manager_name: String(rawProfile.institute_head_name || rawProfile.institute_auth_name || rawProfile.institute_name || '').trim() || null,
          institute_manager_designation: String(rawProfile.institute_head_designation || rawProfile.institute_auth_designation || 'Manager').trim() || 'Manager',
        }
      : null;
    let payment: Record<string, unknown> | null = null;
    if (profile && profile.institute_id) {
      const code = String(profile.volunteer_code || '').toLowerCase();
      const email = String(profile.contact_email || '').toLowerCase();
      const payRes = await database.query(
        `SELECT id, donation_code, amount_paise, utr_number, status, purpose, created_at
         FROM ngo_donations
         WHERE institute_id = $1
           AND NOT (COALESCE(payment_gateway, 'upi') = 'razorpay' AND status = 'pending_verification')
           AND (
             lower(purpose) LIKE '%' || $2 || '%'
             OR lower(donor_name) LIKE '%' || $2 || '%'
             OR ($3 <> '' AND lower(donor_email) = $3 AND lower(purpose) LIKE '%volunteer%')
           )
         ORDER BY (status = 'verified') DESC, created_at DESC
         LIMIT 1`,
        [profile.institute_id, code, email],
      );
      payment = payRes.rows[0] ?? null;
    }
    response.set('Cache-Control', 'no-store').json({ profile, payment });
  }));

  router.put('/ngo/volunteer/profile', volunteerGuard, asyncRoute(async (request, response) => {
    const vol = (request as VolunteerRequest).volunteer!;
    const parsed = volunteerProfileUpdateSchema.safeParse(request.body);
    if (!parsed.success) {
      response.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid profile update.' });
      return;
    }
    const data = parsed.data;
    const existingRes = await database.query('SELECT * FROM volunteer_profiles WHERE user_id = $1', [vol.id]);
    const existing = existingRes.rows[0];
    if (!existing) {
      response.status(404).json({ error: 'Volunteer profile not found.' });
      return;
    }
    if (data.fullName) {
      await database.query('UPDATE users SET display_name = $2 WHERE id = $1', [vol.id, data.fullName]);
    }
    const { rows } = await database.query(
      `UPDATE volunteer_profiles
       SET date_of_birth = $2, gender = $3, address = $4, state = $5, district = $6,
           city = $7, pin_code = $8, qualification = $9, occupation = $10, skills = $11,
           experience = $12, interests = $13, preferred_location = $14, availability = $15,
           updated_at = now()
       WHERE user_id = $1
       RETURNING *`,
      [
        vol.id,
        data.dateOfBirth !== undefined ? data.dateOfBirth : existing.date_of_birth,
        data.gender ?? existing.gender,
        data.address ?? existing.address,
        data.state ?? existing.state,
        data.district ?? existing.district,
        data.city ?? existing.city,
        data.pinCode ?? existing.pin_code,
        data.qualification ?? existing.qualification,
        data.occupation ?? existing.occupation,
        data.skills ?? existing.skills,
        data.experience ?? existing.experience,
        data.interests ?? existing.interests,
        data.preferredLocation ?? existing.preferred_location,
        data.availability ?? existing.availability,
      ],
    );
    response.set('Cache-Control', 'no-store').json({ profile: rows[0] });
  }));

  router.get('/ngo/volunteer/assignments', volunteerGuard, asyncRoute(async (request, response) => {
    const vol = (request as VolunteerRequest).volunteer!;
    const { rows } = await database.query(
      `SELECT id, institute_id, project_title, role_title, location, status, hours_logged, activity_notes, created_at, updated_at
       FROM ngo_volunteer_assignments
       WHERE volunteer_user_id = $1
       ORDER BY created_at DESC`,
      [vol.id],
    );
    response.set('Cache-Control', 'no-store').json({ assignments: rows });
  }));

  router.post('/ngo/volunteer/assignments/:id/log', volunteerGuard, asyncRoute(async (request, response) => {
    const vol = (request as VolunteerRequest).volunteer!;
    const assignmentId = String(request.params.id || '');
    if (!UUID_RE.test(assignmentId)) {
      response.status(400).json({ error: 'Invalid assignment ID.' });
      return;
    }
    const parsed = volunteerAssignmentLogSchema.safeParse(request.body);
    if (!parsed.success) {
      response.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid hours or activity log.' });
      return;
    }
    const existingRes = await database.query(
      `SELECT id, hours_logged, activity_notes, status FROM ngo_volunteer_assignments WHERE id = $1 AND volunteer_user_id = $2 LIMIT 1`,
      [assignmentId, vol.id],
    );
    const existing = existingRes.rows[0];
    if (!existing) {
      response.status(404).json({ error: 'Assignment not found.' });
      return;
    }
    const nextStatus = parsed.data.status ?? existing.status;
    const nextNotes = parsed.data.activityNotes !== undefined ? parsed.data.activityNotes : String(existing.activity_notes || '');
    const { rows } = await database.query(
      `UPDATE ngo_volunteer_assignments
       SET hours_logged = $3, activity_notes = $4, status = $5, updated_at = now()
       WHERE id = $1 AND volunteer_user_id = $2
       RETURNING id, institute_id, project_title, role_title, location, status, hours_logged, activity_notes, created_at, updated_at`,
      [assignmentId, vol.id, parsed.data.hoursLogged, nextNotes, nextStatus],
    );
    response.set('Cache-Control', 'no-store').json({ assignment: rows[0] });
  }));

  router.get('/ngo/volunteer/activities', volunteerGuard, asyncRoute(async (request, response) => {
    const vol = (request as VolunteerRequest).volunteer!;
    const { rows } = await database.query(
      `SELECT id, project_title, role_title, status, hours_logged, activity_notes, updated_at
       FROM ngo_volunteer_assignments
       WHERE volunteer_user_id = $1 AND (hours_logged > 0 OR activity_notes <> '')
       ORDER BY updated_at DESC`,
      [vol.id],
    );
    const totalHours = rows.reduce((sum, r) => sum + Number(r.hours_logged || 0), 0);
    response.set('Cache-Control', 'no-store').json({ totalHours, activities: rows });
  }));

  router.get('/ngo/volunteer/certificates', volunteerGuard, asyncRoute(async (request, response) => {
    const vol = (request as VolunteerRequest).volunteer!;
    const { rows } = await database.query(
      `SELECT id, certificate_code, certificate_type, title, issued_at
       FROM ngo_certificates
       WHERE user_id = $1 AND recipient_role = 'volunteer'
       ORDER BY issued_at DESC`,
      [vol.id],
    );
    response.set('Cache-Control', 'no-store').json({ certificates: rows });
  }));

  router.get('/ngo/volunteer/notifications', volunteerGuard, asyncRoute(async (request, response) => {
    const vol = (request as VolunteerRequest).volunteer!;
    const { rows } = await database.query(
      `SELECT id, title, body, category, is_read, created_at
       FROM ngo_notifications
       WHERE user_id = $1
       ORDER BY created_at DESC
       LIMIT 50`,
      [vol.id],
    );
    response.set('Cache-Control', 'no-store').json({ notifications: rows });
  }));

  router.put('/ngo/volunteer/notifications/:id/read', volunteerGuard, asyncRoute(async (request, response) => {
    const vol = (request as VolunteerRequest).volunteer!;
    const notifId = String(request.params.id || '');
    if (!UUID_RE.test(notifId)) {
      response.status(400).json({ error: 'Invalid notification ID.' });
      return;
    }
    await database.query(
      `UPDATE ngo_notifications SET is_read = true WHERE id = $1 AND user_id = $2`,
      [notifId, vol.id],
    );
    response.json({ ok: true });
  }));

  // =========================================================================
  // 4. INSTITUTE ADMIN APIs (`center` role, strict `institute_id` tenant isolation, audited)
  // =========================================================================

  router.get('/ngo/admin/overview', ...adminGuard, asyncRoute(async (request, response) => {
    const instituteId = (request as AuthenticatedRequest).user!.id;
    const [students, volunteers, memberships, apps, enquiries, donations, team, stories, updates] = await Promise.all([
      database.query(
        `SELECT COUNT(*)::int AS total,
                COUNT(*) FILTER (WHERE verification_status = 'pending')::int AS pending
         FROM student_profiles WHERE institute_id = $1`,
        [instituteId],
      ),
      database.query(
        `SELECT COUNT(*)::int AS total,
                COUNT(*) FILTER (WHERE verification_status = 'pending')::int AS pending
         FROM volunteer_profiles WHERE institute_id = $1`,
        [instituteId],
      ),
      database.query('SELECT COUNT(*)::int AS total FROM ngo_memberships WHERE institute_id = $1', [instituteId]),
      database.query(
        `SELECT program_type, status, COUNT(*)::int AS total,
                COALESCE(SUM(fee_paise), 0)::bigint AS total_fee_paise,
                COUNT(*) FILTER (WHERE fee_paise > 0)::int AS paid_count
         FROM ngo_program_applications WHERE institute_id = $1 AND status <> 'rejected'
         GROUP BY program_type, status`,
        [instituteId],
      ),
      database.query(
        `SELECT status, COUNT(*)::int AS total
         FROM ngo_contact_enquiries WHERE institute_id = $1
         GROUP BY status`,
        [instituteId],
      ),
      database.query(
        `SELECT COUNT(*) FILTER (WHERE status = 'verified')::int AS verified_count,
                COALESCE(SUM(amount_paise) FILTER (WHERE status = 'verified'), 0)::bigint AS verified_paise,
                COUNT(*)::int AS total_count
         FROM ngo_donations
         WHERE institute_id = $1
           AND status <> 'rejected'
           AND NOT (COALESCE(payment_gateway, 'upi_qr') = 'razorpay' AND status = 'pending_verification')
           AND ${PURE_DONATION_SQL_FILTER}`,
        [instituteId],
      ),
      database.query(
        'SELECT COUNT(*)::int AS total FROM ngo_team_members WHERE institute_id = $1 AND removed_at IS NULL',
        [instituteId],
      ),
      database.query(
        'SELECT COUNT(*)::int AS total FROM ngo_success_stories WHERE institute_id = $1 AND removed_at IS NULL',
        [instituteId],
      ),
      database.query(
        'SELECT COUNT(*)::int AS total FROM ngo_latest_updates WHERE institute_id = $1 AND removed_at IS NULL',
        [instituteId],
      ),
    ]);
    let scholarshipApplications = 0;
    let freeEducationApplications = 0;
    let jobApplications = 0;
    let jobFeesPaise = 0;
    let jobFeesPaidCount = 0;
    let scholarshipFeesPaise = 0;
    let scholarshipFeesPaidCount = 0;
    let freeEducationFeesPaise = 0;
    let pendingApprovals = 0;
    for (const r of apps.rows) {
      const count = Number(r.total || 0);
      const feePaise = Number(r.total_fee_paise || 0);
      const paidCount = Number(r.paid_count || 0);
      if (r.program_type === 'scholarship') {
        scholarshipApplications += count;
        scholarshipFeesPaise += feePaise;
        scholarshipFeesPaidCount += paidCount;
      }
      if (r.program_type === 'free_education') {
        freeEducationApplications += count;
        freeEducationFeesPaise += feePaise;
      }
      if (r.program_type === 'job') {
        jobApplications += count;
        jobFeesPaise += feePaise;
        jobFeesPaidCount += paidCount;
      }
      if (r.status === 'submitted' || r.status === 'under_review') pendingApprovals += count;
    }
    pendingApprovals += Number(students.rows[0]?.pending ?? 0) + Number(volunteers.rows[0]?.pending ?? 0);
    const contactEnquiries = enquiries.rows.reduce((sum, r) => sum + Number(r.total || 0), 0);
    const totalDonationsPaise = Number(donations.rows[0]?.verified_paise ?? 0);
    const grandTotalFundPaise = jobFeesPaise + scholarshipFeesPaise + freeEducationFeesPaise + totalDonationsPaise;
    response.set('Cache-Control', 'no-store').json({
      overview: {
        totalStudents: Number(students.rows[0]?.total ?? 0),
        totalVolunteers: Number(volunteers.rows[0]?.total ?? 0),
        totalMembers: Number(memberships.rows[0]?.total ?? 0),
        scholarshipApplications,
        freeEducationApplications,
        jobApplications,
        jobFeesPaise,
        jobFeesPaidCount,
        scholarshipFeesPaise,
        scholarshipFeesPaidCount,
        freeEducationFeesPaise,
        grandTotalFundPaise,
        contactEnquiries,
        pendingApprovals,
        totalDonationsCount: Number(donations.rows[0]?.total_count ?? 0),
        verifiedDonationsCount: Number(donations.rows[0]?.verified_count ?? 0),
        totalDonationsPaise,
        teamMembersCount: Number(team.rows[0]?.total ?? 0),
        storiesCount: Number(stories.rows[0]?.total ?? 0),
        updatesCount: Number(updates.rows[0]?.total ?? 0),
      },
    });
  }));

  router.get('/ngo/admin/students', ...adminGuard, asyncRoute(async (request, response) => {
    const instituteId = (request as AuthenticatedRequest).user!.id;
    const { rows } = await database.query(
      `SELECT sp.user_id, sp.student_code, u.display_name, u.contact_email, sp.education_level,
              sp.class_or_course, sp.city, sp.state, sp.profile_completion_pct, sp.verification_status, sp.created_at
       FROM student_profiles sp
       JOIN users u ON u.id = sp.user_id
       WHERE sp.institute_id = $1 AND sp.verification_status = 'verified'
       ORDER BY sp.created_at DESC
       LIMIT 200`,
      [instituteId],
    );
    response.set('Cache-Control', 'no-store').json({ students: rows });
  }));

  router.get('/ngo/admin/volunteers', ...adminGuard, asyncRoute(async (request, response) => {
    const instituteId = (request as AuthenticatedRequest).user!.id;
    const { rows } = await database.query(
      `SELECT vp.user_id, vp.volunteer_code, u.display_name, u.contact_email, vp.qualification,
              vp.occupation, vp.skills, vp.preferred_location, vp.availability, vp.verification_status, vp.created_at
       FROM volunteer_profiles vp
       JOIN users u ON u.id = vp.user_id
       WHERE vp.institute_id = $1 AND vp.verification_status = 'verified'
       ORDER BY vp.created_at DESC
       LIMIT 200`,
      [instituteId],
    );
    response.set('Cache-Control', 'no-store').json({ volunteers: rows });
  }));

  router.get('/ngo/admin/applications', ...adminGuard, asyncRoute(async (request, response) => {
    const instituteId = (request as AuthenticatedRequest).user!.id;
    const programType = typeof request.query.programType === 'string' ? request.query.programType : '';
    const values: unknown[] = [instituteId];
    const typeFilter = ['scholarship', 'free_education', 'job'].includes(programType)
      ? (values.push(programType), 'AND a.program_type = $2')
      : '';
    const { rows } = await database.query(
      `SELECT a.id, a.application_code, a.user_id,
              COALESCE(NULLIF(a.applicant_name, ''), u.display_name, '') AS applicant_name,
              COALESCE(NULLIF(a.applicant_email, ''), u.contact_email, '') AS contact_email,
              COALESCE(a.applicant_mobile, '') AS applicant_mobile,
              a.program_type, a.sub_category, a.form_data, a.status, a.review_notes, a.fee_paise, a.utr_number, a.created_at, a.updated_at
       FROM ngo_program_applications a
       LEFT JOIN users u ON u.id = a.user_id
       WHERE a.institute_id = $1 AND a.status <> 'rejected' ${typeFilter}
       ORDER BY a.created_at DESC
       LIMIT 200`,
      values,
    );
    response.set('Cache-Control', 'no-store').json({ applications: rows });
  }));

  router.get('/ngo/admin/enquiries', ...adminGuard, asyncRoute(async (request, response) => {
    const instituteId = (request as AuthenticatedRequest).user!.id;
    const { rows } = await database.query(
      `SELECT id, full_name, mobile, email, subject, message, status, admin_notes, created_at, updated_at
       FROM ngo_contact_enquiries
       WHERE institute_id = $1
         AND (subject NOT ILIKE 'Partnership Application%' OR status = 'resolved')
       ORDER BY created_at DESC
       LIMIT 200`,
      [instituteId],
    );
    response.set('Cache-Control', 'no-store').json({ enquiries: rows });
  }));

  router.patch('/ngo/admin/applications/:id/status', ...adminGuard, asyncRoute(async (request, response) => {
    const instituteId = (request as AuthenticatedRequest).user!.id;
    const appId = String(request.params.id || '');
    if (!UUID_RE.test(appId)) {
      response.status(404).json({ error: 'Application not found.' });
      return;
    }
    const parsed = adminApplicationStatusSchema.safeParse(request.body);
    if (!parsed.success) {
      response.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid status update.' });
      return;
    }
    const client = await database.connect();
    try {
      await client.query('BEGIN');
      const existing = await client.query(
        `SELECT id, application_code, program_type, status, user_id
         FROM ngo_program_applications
         WHERE id = $1 AND institute_id = $2 FOR UPDATE`,
        [appId, instituteId],
      );
      if (!existing.rows[0]) {
        await client.query('ROLLBACK');
        response.status(404).json({ error: 'Application not found.' });
        return;
      }
      const prev = existing.rows[0];
      if (String(prev.status) === 'approved') {
        await client.query('ROLLBACK');
        response.status(409).json({ error: 'Approved application is locked and cannot be reverted or modified.' });
        return;
      }
      const { rows } = await client.query(
        `UPDATE ngo_program_applications
         SET status = $3, review_notes = $4, reviewed_by = $2, updated_at = now()
         WHERE id = $1 AND institute_id = $2
         RETURNING id, application_code, program_type, status, review_notes, updated_at`,
        [appId, instituteId, parsed.data.status, parsed.data.reviewNotes],
      );
      await recordAuditEvent(client, {
        action: 'ngo_application.status_changed',
        actor: auditActor(request),
        organizationId: instituteId,
        resourceId: appId,
        metadata: {
          application_code: String(prev.application_code),
          program_type: String(prev.program_type),
          previous_status: String(prev.status),
          new_status: parsed.data.status,
        },
      });
      await client.query('COMMIT');
      response.json({ application: rows[0] });
    } catch (error) {
      await client.query('ROLLBACK').catch(() => undefined);
      throw error;
    } finally {
      client.release();
    }
  }));

  router.patch('/ngo/admin/students/:id/verification', ...adminGuard, asyncRoute(async (request, response) => {
    const instituteId = (request as AuthenticatedRequest).user!.id;
    const studentUserId = String(request.params.id || '');
    const parsed = adminVerificationSchema.safeParse(request.body);
    if (!parsed.success) {
      response.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid verification status.' });
      return;
    }
    const client = await database.connect();
    try {
      await client.query('BEGIN');
      const { rows } = await client.query(
        `UPDATE student_profiles
         SET verification_status = $3, updated_at = now()
         WHERE user_id = $1 AND institute_id = $2
         RETURNING user_id, student_code, verification_status, updated_at`,
        [studentUserId, instituteId, parsed.data.verificationStatus],
      );
      if (!rows[0]) {
        await client.query('ROLLBACK');
        response.status(404).json({ error: 'Student not found for your organization.' });
        return;
      }
      await recordAuditEvent(client, {
        action: 'ngo_student.verification_changed',
        actor: auditActor(request),
        organizationId: instituteId,
        resourceId: studentUserId,
        metadata: {
          student_code: String(rows[0].student_code),
          new_status: parsed.data.verificationStatus,
        },
      });
      await client.query('COMMIT');
      response.json({ student: rows[0] });
    } catch (error) {
      await client.query('ROLLBACK').catch(() => undefined);
      throw error;
    } finally {
      client.release();
    }
  }));

  router.patch('/ngo/admin/volunteers/:id/verification', ...adminGuard, asyncRoute(async (request, response) => {
    const instituteId = (request as AuthenticatedRequest).user!.id;
    const volunteerUserId = String(request.params.id || '');
    const parsed = adminVerificationSchema.safeParse(request.body);
    if (!parsed.success) {
      response.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid verification status.' });
      return;
    }
    const client = await database.connect();
    try {
      await client.query('BEGIN');
      const { rows } = await client.query(
        `UPDATE volunteer_profiles
         SET verification_status = $3, updated_at = now()
         WHERE user_id = $1 AND institute_id = $2
         RETURNING user_id, volunteer_code, verification_status, updated_at`,
        [volunteerUserId, instituteId, parsed.data.verificationStatus],
      );
      if (!rows[0]) {
        await client.query('ROLLBACK');
        response.status(404).json({ error: 'Volunteer not found for your organization.' });
        return;
      }
      await recordAuditEvent(client, {
        action: 'ngo_volunteer.verification_changed',
        actor: auditActor(request),
        organizationId: instituteId,
        resourceId: volunteerUserId,
        metadata: {
          volunteer_code: String(rows[0].volunteer_code),
          new_status: parsed.data.verificationStatus,
        },
      });
      await client.query('COMMIT');
      response.json({ volunteer: rows[0] });
    } catch (error) {
      await client.query('ROLLBACK').catch(() => undefined);
      throw error;
    } finally {
      client.release();
    }
  }));

  router.post('/ngo/admin/volunteers/:id/assignments', ...adminGuard, asyncRoute(async (request, response) => {
    const instituteId = (request as AuthenticatedRequest).user!.id;
    const volunteerUserId = String(request.params.id || '');
    const parsed = adminAssignmentSchema.safeParse(request.body);
    if (!parsed.success) {
      response.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid assignment details.' });
      return;
    }
    const client = await database.connect();
    try {
      await client.query('BEGIN');
      const volCheck = await client.query(
        'SELECT volunteer_code FROM volunteer_profiles WHERE user_id = $1 AND institute_id = $2',
        [volunteerUserId, instituteId],
      );
      if (!volCheck.rows[0]) {
        await client.query('ROLLBACK');
        response.status(404).json({ error: 'Volunteer not found for your organization.' });
        return;
      }
      const id = randomUUID();
      const d = parsed.data;
      const { rows } = await client.query(
        `INSERT INTO ngo_volunteer_assignments
         (id, institute_id, volunteer_user_id, project_title, role_title, location, status, hours_logged, activity_notes)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
         RETURNING *`,
        [id, instituteId, volunteerUserId, d.projectTitle, d.roleTitle, d.location, d.status, d.hoursLogged, d.activityNotes],
      );
      await recordAuditEvent(client, {
        action: 'ngo_volunteer.assignment_created',
        actor: auditActor(request),
        organizationId: instituteId,
        resourceId: id,
        metadata: {
          volunteer_code: String(volCheck.rows[0].volunteer_code),
          status: d.status,
        },
      });
      await client.query('COMMIT');
      response.status(201).json({ assignment: rows[0] });
    } catch (error) {
      await client.query('ROLLBACK').catch(() => undefined);
      throw error;
    } finally {
      client.release();
    }
  }));

  router.post('/ngo/admin/certificates', ...adminGuard, asyncRoute(async (request, response) => {
    const instituteId = (request as AuthenticatedRequest).user!.id;
    const parsed = adminCertificateSchema.safeParse(request.body);
    if (!parsed.success) {
      response.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid certificate details.' });
      return;
    }
    const d = parsed.data;
    const id = randomUUID();
    const certificateCode = generateUniqueCode('CERT');
    const client = await database.connect();
    try {
      await client.query('BEGIN');
      const { rows } = await client.query(
        `INSERT INTO ngo_certificates
         (id, certificate_code, institute_id, user_id, recipient_role, certificate_type, title, issued_by)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $3)
         RETURNING *`,
        [id, certificateCode, instituteId, d.userId, d.recipientRole, d.certificateType, d.title],
      );
      await recordAuditEvent(client, {
        action: 'ngo_certificate.issued',
        actor: auditActor(request),
        organizationId: instituteId,
        resourceId: id,
        metadata: {
          certificate_code: certificateCode,
          certificate_type: d.certificateType,
          recipient_role: d.recipientRole,
        },
      });
      await client.query('COMMIT');
      response.status(201).json({ certificate: rows[0] });
    } catch (error) {
      await client.query('ROLLBACK').catch(() => undefined);
      throw error;
    } finally {
      client.release();
    }
  }));

  router.post('/ngo/admin/notifications', ...adminGuard, asyncRoute(async (request, response) => {
    const instituteId = (request as AuthenticatedRequest).user!.id;
    const parsed = adminNotificationSchema.safeParse(request.body);
    if (!parsed.success) {
      response.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid notification payload.' });
      return;
    }
    const d = parsed.data;
    const id = randomUUID();
    const client = await database.connect();
    try {
      await client.query('BEGIN');
      const { rows } = await client.query(
        `INSERT INTO ngo_notifications (id, institute_id, user_id, title, body, category)
         VALUES ($1, $2, $3, $4, $5, $6)
         RETURNING *`,
        [id, instituteId, d.userId, d.title, d.body, d.category],
      );
      await recordAuditEvent(client, {
        action: 'ngo_notification.sent',
        actor: auditActor(request),
        organizationId: instituteId,
        resourceId: id,
        metadata: { category: d.category },
      });
      await client.query('COMMIT');
      response.status(201).json({ notification: rows[0] });
    } catch (error) {
      await client.query('ROLLBACK').catch(() => undefined);
      throw error;
    } finally {
      client.release();
    }
  }));

  // =========================================================================
  // 5. GROW INDIA DYNAMIC HOMEPAGE FEED, RAZORPAY DONATIONS & CMS ADMIN APIs
  // =========================================================================

  router.get('/ngo/:username/homepage-feed', asyncRoute(async (request, response) => {
    const institute = await resolveLiveInstituteBySlug(database, String(request.params.username || ''));
    if (!institute) {
      response.status(404).json({ error: 'Organization website not found.' });
      return;
    }
    const [teamRes, storiesRes, updatesRes] = await Promise.all([
      database.query(
        `SELECT id, full_name, designation, photo_url, bio, display_order
         FROM ngo_team_members
         WHERE institute_id = $1 AND is_active = true AND removed_at IS NULL
         ORDER BY display_order ASC, created_at ASC
         LIMIT 50`,
        [institute.instituteId],
      ),
      database.query(
        `SELECT id, title, summary, student_name, image_url, video_url, display_order, published_at
         FROM ngo_success_stories
         WHERE institute_id = $1 AND is_published = true AND removed_at IS NULL
         ORDER BY display_order ASC, published_at DESC
         LIMIT 20`,
        [institute.instituteId],
      ),
      database.query(
        `SELECT id, title, category, summary, badge_text, link_url, published_date
         FROM ngo_latest_updates
         WHERE institute_id = $1 AND is_published = true AND removed_at IS NULL
         ORDER BY published_date DESC, created_at DESC
         LIMIT 20`,
        [institute.instituteId],
      ),
    ]);
    const razorpayKeyId = (process.env.RAZORPAY_KEY_ID || '').trim();
    const razorpayEnabled = isRazorpayAllowedForSlug(institute.slug)
      && Boolean(razorpayKeyId && (process.env.RAZORPAY_KEY_SECRET || '').trim());
    response.set('Cache-Control', 'no-store').json({
      instituteName: institute.instituteName,
      slug: institute.slug,
      teamMembers: teamRes.rows.map((r) => ({
        id: String(r.id),
        fullName: String(r.full_name),
        designation: String(r.designation),
        photoUrl: String(r.photo_url || ''),
        bio: String(r.bio || ''),
        displayOrder: Number(r.display_order ?? 0),
      })),
      successStories: storiesRes.rows.map((r) => ({
        id: String(r.id),
        title: String(r.title),
        summary: String(r.summary || ''),
        studentName: String(r.student_name || ''),
        imageUrl: String(r.image_url || ''),
        videoUrl: String(r.video_url || ''),
        displayOrder: Number(r.display_order ?? 0),
        publishedAt: r.published_at,
      })),
      latestUpdates: updatesRes.rows.map((r) => ({
        id: String(r.id),
        title: String(r.title),
        category: String(r.category || 'announcement'),
        summary: String(r.summary || ''),
        badgeText: String(r.badge_text || ''),
        linkUrl: String(r.link_url || ''),
        publishedDate: r.published_date ? String(r.published_date).slice(0, 10) : '',
      })),
      razorpay: {
        enabled: razorpayEnabled,
        keyId: razorpayEnabled ? razorpayKeyId : null,
      },
    });
  }));

  router.post('/ngo/:username/donations/razorpay/order', donateLimiter, asyncRoute(async (request, response) => {
    const institute = await resolveLiveInstituteBySlug(database, String(request.params.username || ''));
    if (!institute) {
      response.status(404).json({ error: 'Organization website not found.' });
      return;
    }
    if (!isRazorpayAllowedForSlug(institute.slug)) {
      response.status(403).json({
        error: 'Razorpay online checkout is only enabled for Grow India. Please use the Verified UPI QR donation option.',
      });
      return;
    }
    const keyId = (process.env.RAZORPAY_KEY_ID || '').trim();
    const keySecret = (process.env.RAZORPAY_KEY_SECRET || '').trim();
    if (!keyId || !keySecret) {
      response.status(503).json({
        error: 'Razorpay online checkout is not configured on this server. Please use the Verified UPI QR donation option.',
      });
      return;
    }
    const parsed = razorpayOrderSchema.safeParse(request.body ?? {});
    if (!parsed.success) {
      response.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid donation details.' });
      return;
    }
    const {
      donorName,
      mobile,
      email,
      amountInr,
      purpose,
      donorPan,
      donorAddress,
      donorType,
      want80G,
      campaignId,
    } = parsed.data;
    const normalizedPan = donorPan.replace(/[^A-Za-z0-9]/g, '').toUpperCase().slice(0, 10);
    const cleanCampaignId = campaignId && UUID_RE.test(campaignId) ? campaignId : null;
    if (cleanCampaignId) {
      const campCheck = await database.query(
        `SELECT id FROM ngo_crowdfunding_campaigns WHERE id = $1 AND institute_id = $2 LIMIT 1`,
        [cleanCampaignId, institute.instituteId],
      );
      if (!campCheck.rows[0]) {
        response.status(400).json({ error: 'Selected fundraising campaign was not found for this organization.' });
        return;
      }
    }
    const amountPaise = Math.round(amountInr * 100);
    if (!Number.isSafeInteger(amountPaise) || amountPaise < 100) {
      response.status(400).json({ error: 'Minimum payment amount is ₹1 (100 paise).' });
      return;
    }
    const donationCode = generateUniqueCode(derivePaymentRefPrefix(purpose));
    const authHeader = `Basic ${Buffer.from(`${keyId}:${keySecret}`).toString('base64')}`;
    const rzpEndpoint = 'https://api.razorpay.com/v1/orders';
    const rzpHeaders = {
      Authorization: authHeader,
      'Content-Type': 'application/json',
    };
    const rzpPayload = JSON.stringify({
      amount: amountPaise,
      currency: 'INR',
      receipt: donationCode,
      notes: {
        institute_id: institute.instituteId,
        institute_slug: institute.slug,
        purpose,
        donor_name: donorName,
      },
    });
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 15000);
    let rzpStatus = 0;
    let rzpRawBody = '';
    try {
      const egress = parseEgressAddress(process.env.RESEND_EGRESS_ADDRESS ?? '');
      if (egress) {
        const res = await postThroughEgressWithResponse(
          egress,
          new URL(rzpEndpoint),
          rzpHeaders,
          rzpPayload,
          controller.signal,
        );
        rzpStatus = res.status;
        rzpRawBody = res.body;
      } else {
        const rzpRes = await fetch(rzpEndpoint, {
          method: 'POST',
          headers: rzpHeaders,
          signal: controller.signal,
          body: rzpPayload,
        });
        rzpStatus = rzpRes.status;
        rzpRawBody = await rzpRes.text();
      }
    } catch (caught) {
      console.warn('[razorpay] order API request failed:', caught instanceof Error ? caught.message : caught);
      response.status(502).json({ error: 'Could not reach Razorpay payment gateway. Please try again in a moment.' });
      return;
    } finally {
      clearTimeout(timeout);
    }
    if (rzpStatus < 200 || rzpStatus > 299) {
      console.warn(`[razorpay] order API HTTP ${rzpStatus}: ${rzpRawBody.slice(0, 260)}`);
      if (rzpStatus === 401) {
        response.status(401).json({ error: 'Razorpay authentication failed. Please verify RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET.' });
        return;
      }
      response.status(500).json({ error: 'Could not create Razorpay payment order. Please try again.' });
      return;
    }
    let order: { id?: string; amount?: number; currency?: string } = {};
    try {
      order = JSON.parse(rzpRawBody) as { id?: string; amount?: number; currency?: string };
    } catch {
      order = {};
    }
    if (!order.id) {
      response.status(500).json({ error: 'Invalid response from Razorpay order API.' });
      return;
    }
    const id = randomUUID();
    await database.query(
      `INSERT INTO ngo_donations
       (id, donation_code, institute_id, donor_name, donor_mobile, donor_email, purpose, amount_paise,
        utr_number, status, payment_gateway, razorpay_order_id,
        donor_pan, donor_address, donor_type, want_80g, campaign_id)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, 'pending_verification', 'razorpay', $10, $11, $12, $13, $14, $15)`,
      [
        id, donationCode, institute.instituteId, donorName, mobile, email.toLowerCase(),
        purpose, amountPaise, `RZP-${order.id}`, order.id,
        normalizedPan, donorAddress, donorType, want80G, cleanCampaignId,
      ],
    );
    response.status(201).json({
      keyId,
      orderId: order.id,
      order_id: order.id,
      amount: amountPaise,
      amountPaise,
      currency: order.currency || 'INR',
      donationCode,
      instituteName: institute.instituteName,
    });
  }));

  router.post('/ngo/:username/donations/razorpay/verify', donateLimiter, asyncRoute(async (request, response) => {
    const institute = await resolveLiveInstituteBySlug(database, String(request.params.username || ''));
    if (!institute) {
      response.status(404).json({ error: 'Organization website not found.' });
      return;
    }
    if (!isRazorpayAllowedForSlug(institute.slug)) {
      response.status(403).json({ error: 'Razorpay online checkout is only enabled for Grow India.' });
      return;
    }
    const keySecret = (process.env.RAZORPAY_KEY_SECRET || '').trim();
    if (!keySecret) {
      response.status(503).json({ error: 'Razorpay verification is not configured on this server.' });
      return;
    }
    const parsed = razorpayVerifySchema.safeParse(request.body ?? {});
    if (!parsed.success) {
      response.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid payment verification payload.' });
      return;
    }
    const { orderId, paymentId, signature } = parsed.data;
    if (!verifyRazorpaySignature(orderId, paymentId, signature, keySecret)) {
      response.status(400).json({ error: 'Payment signature verification failed. No donation was marked as paid.' });
      return;
    }
    // Atomically transition from non-verified -> verified so concurrent webhook + client /verify never double-credit campaigns.
    let rows: Record<string, unknown>[] = [];
    let transitionedToVerified = false;
    try {
      const res = await database.query(
        `UPDATE ngo_donations
         SET status = 'verified',
             utr_number = $3,
             razorpay_payment_id = $3,
             razorpay_signature = $4,
             verified_at = COALESCE(verified_at, now()),
             review_notes = 'Verified cryptographically via Razorpay HMAC-SHA256',
             updated_at = now()
         WHERE institute_id = $1 AND razorpay_order_id = $2 AND payment_gateway = 'razorpay' AND status <> 'verified'
         RETURNING id, donation_code, donor_name, donor_mobile, donor_email, donor_pan, donor_address,
                   donor_type, want_80g, campaign_id, purpose, amount_paise, status, razorpay_payment_id,
                   created_at, verified_at`,
        [institute.instituteId, orderId, paymentId, signature],
      );
      rows = res.rows;
      transitionedToVerified = rows.length > 0;
    } catch (caught: unknown) {
      if ((caught as { code?: string })?.code !== '42501') throw caught;
      const fallbackRes = await database.query(
        `UPDATE ngo_donations
         SET status = 'verified',
             razorpay_payment_id = $3,
             razorpay_signature = $4,
             verified_at = COALESCE(verified_at, now()),
             review_notes = 'Verified cryptographically via Razorpay HMAC-SHA256',
             updated_at = now()
         WHERE institute_id = $1 AND razorpay_order_id = $2 AND payment_gateway = 'razorpay' AND status <> 'verified'
         RETURNING id, donation_code, donor_name, donor_mobile, donor_email, donor_pan, donor_address,
                   donor_type, want_80g, campaign_id, purpose, amount_paise, status, razorpay_payment_id,
                   created_at, verified_at`,
        [institute.instituteId, orderId, paymentId, signature],
      );
      rows = fallbackRes.rows;
      transitionedToVerified = rows.length > 0;
    }
    if (!rows[0]) {
      const existingRes = await database.query(
        `SELECT id, donation_code, donor_name, donor_mobile, donor_email, donor_pan, donor_address,
                donor_type, want_80g, campaign_id, purpose, amount_paise, status, razorpay_payment_id,
                created_at, verified_at
         FROM ngo_donations
         WHERE institute_id = $1 AND razorpay_order_id = $2 AND payment_gateway = 'razorpay'
         LIMIT 1`,
        [institute.instituteId, orderId],
      );
      rows = existingRes.rows;
    }
    if (!rows[0]) {
      response.status(404).json({ error: 'Matching Razorpay donation order was not found.' });
      return;
    }
    const row = rows[0];
    if (transitionedToVerified && row.campaign_id) {
      await database.query(
        `UPDATE ngo_crowdfunding_campaigns
         SET raised_paise = raised_paise + $1,
             supporters_count = supporters_count + 1,
             updated_at = now()
         WHERE id = $2 AND institute_id = $3 AND status = 'active'`,
        [Number(row.amount_paise), String(row.campaign_id), institute.instituteId],
      ).catch(() => undefined);
    }
    const orgMeta = await resolveInstituteOrgMeta(institute.instituteId, institute.instituteName).catch(() => null);
    const resolvedOrgName = orgMeta?.name || institute.instituteName;
    const refCode = String(row.donation_code);
    const amountLabel = formatInrFromPaise(Number(row.amount_paise));
    if (transitionedToVerified && row.donor_email) {
      const receiptPayload = {
        receiptType: 'Donation Receipt' as const,
        referenceCode: refCode,
        organizationName: resolvedOrgName,
        organizationRegNo: orgMeta?.registrationNumber || '',
        recipientName: String(row.donor_name),
        recipientEmail: String(row.donor_email),
        recipientPhone: String(row.donor_mobile || ''),
        amountLabel,
        paymentMode: 'Razorpay Online',
        paymentReference: paymentId,
        statusLabel: 'VERIFIED & CREDITED',
        details: [
          { label: 'Purpose / Cause', value: String(row.purpose || 'General Welfare') },
          { label: 'Donor Type', value: String(row.donor_type || 'Individual') },
          ...(row.donor_pan ? [{ label: 'PAN (80G)', value: String(row.donor_pan) }] : []),
        ],
        issuedAt: new Date().toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' }),
      };
      try {
        const receiptPdf = generateReceiptPdf(receiptPayload);
        await sendReceiptEmail(receiptPayload, receiptPdf).catch(() => undefined);
      } catch (pdfErr) {
        console.warn('[razorpay] receipt PDF/email generation skipped:', pdfErr instanceof Error ? pdfErr.message : pdfErr);
      }
    }
    response.json({
      verified: true,
      donation: {
        id: String(row.id),
        referenceNumber: refCode,
        utrNumber: String(row.razorpay_payment_id || paymentId),
        donorName: String(row.donor_name),
        donorPan: String(row.donor_pan || ''),
        donorAddress: String(row.donor_address || ''),
        donorType: String(row.donor_type || 'Individual'),
        want80G: Boolean(row.want_80g ?? true),
        purpose: String(row.purpose),
        amountPaise: Number(row.amount_paise),
        status: String(row.status),
        razorpayPaymentId: String(row.razorpay_payment_id),
        createdAt: row.created_at,
        verifiedAt: row.verified_at,
        instituteName: resolvedOrgName,
        orgRegistrationNumber: orgMeta?.registrationNumber || '',
        orgEmail: orgMeta?.email || '',
        orgPhone: orgMeta?.phone || '',
        orgAddress: orgMeta?.address || '',
        orgManagerName: orgMeta?.managerName || '',
        orgLogoUrl: orgMeta?.logoUrl || '',
      },
      message: 'Donation payment verified successfully! Your 80G receipt is ready below.',
    });
  }));

  router.post('/ngo/webhooks/razorpay', asyncRoute(async (request, response) => {
    const webhookSecret = (process.env.RAZORPAY_WEBHOOK_SECRET || '').trim();
    if (!webhookSecret) {
      response.status(503).json({ error: 'Razorpay webhook secret is not configured.' });
      return;
    }
    const sig = String(request.headers['x-razorpay-signature'] || '');
    const capturedRaw = (request as Request & { rawBody?: string }).rawBody;
    const rawBody = typeof capturedRaw === 'string' && capturedRaw.length > 0
      ? capturedRaw
      : (typeof request.body === 'string' ? request.body : JSON.stringify(request.body ?? {}));
    if (!verifyRazorpayWebhookSignature(rawBody, sig, webhookSecret)) {
      response.status(400).json({ error: 'Invalid Razorpay webhook signature.' });
      return;
    }
    const event = (request.body && typeof request.body === 'object' ? request.body : {}) as Record<string, unknown>;
    if (event.event === 'payment.captured') {
      const payload = (event.payload as Record<string, unknown> | undefined) ?? {};
      const paymentWrap = (payload.payment as Record<string, unknown> | undefined) ?? {};
      const entity = (paymentWrap.entity as Record<string, unknown> | undefined) ?? {};
      const orderId = typeof entity.order_id === 'string' ? entity.order_id : '';
      const paymentId = typeof entity.id === 'string' ? entity.id : '';
      if (orderId && paymentId) {
        let transitionedRow: Record<string, unknown> | undefined;
        try {
          const whRes = await database.query(
            `UPDATE ngo_donations
             SET status = 'verified',
                 utr_number = CASE WHEN utr_number LIKE 'RZP-%' THEN $2 ELSE utr_number END,
                 razorpay_payment_id = COALESCE(razorpay_payment_id, $2),
                 verified_at = COALESCE(verified_at, now()),
                 review_notes = 'Captured via verified Razorpay webhook',
                 updated_at = now()
             WHERE razorpay_order_id = $1 AND payment_gateway = 'razorpay' AND status <> 'verified'
             RETURNING id, institute_id, campaign_id, amount_paise`,
            [orderId, paymentId],
          );
          transitionedRow = whRes.rows[0] as Record<string, unknown> | undefined;
        } catch (caught: unknown) {
          if ((caught as { code?: string })?.code !== '42501') throw caught;
          const whFallback = await database.query(
            `UPDATE ngo_donations
             SET status = 'verified',
                 razorpay_payment_id = COALESCE(razorpay_payment_id, $2),
                 verified_at = COALESCE(verified_at, now()),
                 review_notes = 'Captured via verified Razorpay webhook',
                 updated_at = now()
             WHERE razorpay_order_id = $1 AND payment_gateway = 'razorpay' AND status <> 'verified'
             RETURNING id, institute_id, campaign_id, amount_paise`,
            [orderId, paymentId],
          );
          transitionedRow = whFallback.rows[0] as Record<string, unknown> | undefined;
        }
        // Credit linked crowdfunding campaign atomically if webhook verified this donation first.
        if (transitionedRow && transitionedRow.campaign_id) {
          await database.query(
            `UPDATE ngo_crowdfunding_campaigns
             SET raised_paise = raised_paise + $1,
                 supporters_count = supporters_count + 1,
                 updated_at = now()
             WHERE id = $2 AND institute_id = $3`,
            [Number(transitionedRow.amount_paise || 0), String(transitionedRow.campaign_id), String(transitionedRow.institute_id)],
          ).catch(() => {});
        }
      }
    }
    response.json({ received: true });
  }));

  router.get('/ngo/admin/donations', ...adminGuard, asyncRoute(async (request, response) => {
    const instituteId = (request as AuthenticatedRequest).user!.id;
    const { rows } = await database.query(
      `SELECT id, donation_code, donor_name, donor_mobile, donor_email, donor_pan, donor_address,
              donor_type, want_80g, purpose, amount_paise,
              utr_number, payment_gateway, razorpay_order_id, razorpay_payment_id,
              status, review_notes, verified_at, created_at
       FROM ngo_donations
       WHERE institute_id = $1
         AND status <> 'rejected'
         AND NOT (COALESCE(payment_gateway, 'upi_qr') = 'razorpay' AND status = 'pending_verification')
         AND ${PURE_DONATION_SQL_FILTER}
       ORDER BY created_at DESC
       LIMIT 200`,
      [instituteId],
    );
    const totalVerifiedPaise = rows
      .filter((r) => r.status === 'verified')
      .reduce((sum, r) => sum + Number(r.amount_paise || 0), 0);
    response.set('Cache-Control', 'no-store').json({ donations: rows, totalVerifiedPaise });
  }));

  router.patch('/ngo/admin/donations/:id/status', ...adminGuard, asyncRoute(async (request, response) => {
    const adminUser = (request as AuthenticatedRequest).user!;
    const instituteId = adminUser.id;
    const donationId = String(request.params.id || '');
    if (!UUID_RE.test(donationId)) {
      response.status(400).json({ error: 'Invalid donation ID.' });
      return;
    }
    const rawStatus = String((request.body as Record<string, unknown>)?.status || '').trim();
    if (rawStatus !== 'verified' && rawStatus !== 'rejected') {
      response.status(400).json({ error: 'Status must be "verified" or "rejected".' });
      return;
    }
    const reviewNotes = String((request.body as Record<string, unknown>)?.reviewNotes || '').trim().slice(0, 500);
    const existingRes = await database.query(
      `SELECT id, status FROM ngo_donations WHERE id = $1 AND institute_id = $2 LIMIT 1`,
      [donationId, instituteId],
    );
    if (!existingRes.rows[0]) {
      response.status(404).json({ error: 'Donation record not found.' });
      return;
    }
    const wasAlreadyVerified = String(existingRes.rows[0].status) === 'verified';
    const { rows } = await database.query(
      `UPDATE ngo_donations
       SET status = $3,
           verified_by = $4,
           verified_at = CASE WHEN $3 = 'verified' THEN COALESCE(verified_at, now()) ELSE verified_at END,
           review_notes = CASE WHEN $5 <> '' THEN $5 ELSE COALESCE(NULLIF(review_notes, ''), CASE WHEN $3 = 'verified' THEN 'Verified by NGO Admin' ELSE 'Rejected by NGO Admin' END) END,
           updated_at = now()
       WHERE id = $1 AND institute_id = $2
       RETURNING id, donation_code, donor_name, donor_mobile, donor_email, donor_pan, donor_address,
                 donor_type, want_80g, campaign_id, purpose, amount_paise,
                 utr_number, payment_gateway, razorpay_order_id, razorpay_payment_id,
                 status, review_notes, verified_at, created_at`,
      [donationId, instituteId, rawStatus, adminUser.id, reviewNotes],
    );
    const row = rows[0];
    if (!row) {
      response.status(404).json({ error: 'Donation record not found.' });
      return;
    }
    if (rawStatus === 'verified' && !wasAlreadyVerified && row.campaign_id) {
      await database.query(
        `UPDATE ngo_crowdfunding_campaigns
         SET raised_paise = raised_paise + $1,
             supporters_count = supporters_count + 1,
             updated_at = now()
         WHERE id = $2 AND institute_id = $3 AND status = 'active'`,
        [Number(row.amount_paise || 0), String(row.campaign_id), instituteId],
      ).catch(() => undefined);
    }
    if (rawStatus === 'verified' && !wasAlreadyVerified && row.donor_email) {
      const orgMeta = await resolveInstituteOrgMeta(instituteId, adminUser.name || 'Organization').catch(() => null);
      const resolvedOrgName = orgMeta?.name || adminUser.name || 'Organization';
      const refCode = String(row.donation_code);
      const rawPan = String(row.donor_pan || '');
      const maskedPan = rawPan.length >= 6 ? `${rawPan.slice(0, 2)}****${rawPan.slice(-4)}` : rawPan;
      const isRazorpay = String(row.payment_gateway || '') === 'razorpay' || String(row.utr_number || '').startsWith('pay_');
      const receiptPayload = {
        receiptType: 'Donation Receipt' as const,
        referenceCode: refCode,
        organizationName: resolvedOrgName,
        organizationRegNo: orgMeta?.registrationNumber || '',
        recipientName: String(row.donor_type) === 'Anonymous Donation' ? 'Well-Wisher (Anonymous)' : String(row.donor_name),
        recipientEmail: String(row.donor_email),
        recipientPhone: String(row.donor_mobile || ''),
        amountLabel: formatInrFromPaise(Number(row.amount_paise)),
        paymentMode: isRazorpay ? 'Razorpay Online' : 'UPI / QR',
        paymentReference: String(row.razorpay_payment_id || row.utr_number || ''),
        statusLabel: 'VERIFIED & CREDITED',
        details: [
          { label: 'Purpose / Cause', value: String(row.purpose || 'General Welfare') },
          { label: 'Donor Type', value: String(row.donor_type || 'Individual') },
          ...(maskedPan ? [{ label: 'PAN (80G)', value: maskedPan }] : []),
          ...(row.donor_address ? [{ label: 'Address', value: String(row.donor_address) }] : []),
        ],
        issuedAt: row.created_at
          ? new Date(String(row.created_at)).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })
          : new Date().toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' }),
      };
      try {
        const pdfBuf = generateReceiptPdf(receiptPayload);
        await sendReceiptEmail(receiptPayload, pdfBuf).catch(() => undefined);
      } catch {
        // non-fatal email delivery failure
      }
    }
    response.set('Cache-Control', 'no-store').json({ donation: row });
  }));

  router.get('/ngo/admin/donations/:id/receipt-pdf', ...adminGuard, asyncRoute(async (request, response) => {
    const adminUser = (request as AuthenticatedRequest).user!;
    const instituteId = adminUser.id;
    const donationId = String(request.params.id || '');
    if (!UUID_RE.test(donationId)) {
      response.status(400).json({ error: 'Invalid donation ID.' });
      return;
    }
    const { rows } = await database.query(
      `SELECT id, donation_code, donor_name, donor_email, donor_mobile, purpose, amount_paise, utr_number,
              payment_gateway, razorpay_payment_id, status, donor_pan, donor_address, donor_type, want_80g, verified_at, created_at
       FROM ngo_donations
       WHERE id = $1 AND institute_id = $2
       LIMIT 1`,
      [donationId, instituteId],
    );
    const row = rows[0];
    if (!row) {
      response.status(404).json({ error: 'Donation receipt not found.' });
      return;
    }
    const orgMeta = await resolveInstituteOrgMeta(instituteId, adminUser.name || 'Organization').catch(() => null);
    const resolvedOrgName = orgMeta?.name || adminUser.name || 'Organization';
    const refCode = String(row.donation_code);
    const rawPan = String(row.donor_pan || '');
    const maskedPan = rawPan.length >= 6 ? `${rawPan.slice(0, 2)}****${rawPan.slice(-4)}` : rawPan;
    const isRazorpay = String(row.payment_gateway || '') === 'razorpay' || String(row.utr_number || '').startsWith('pay_');
    const issuedDate = row.created_at
      ? new Date(String(row.created_at)).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })
      : new Date().toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' });
    const pdfBuffer = generateReceiptPdf({
      receiptType: 'Donation Receipt',
      referenceCode: refCode,
      organizationName: resolvedOrgName,
      organizationRegNo: orgMeta?.registrationNumber || '',
      recipientName: String(row.donor_type) === 'Anonymous Donation' ? 'Well-Wisher (Anonymous)' : String(row.donor_name),
      recipientEmail: String(row.donor_email || ''),
      recipientPhone: String(row.donor_mobile || ''),
      amountLabel: formatInrFromPaise(Number(row.amount_paise)),
      paymentMode: isRazorpay ? 'Razorpay Online' : 'UPI / QR',
      paymentReference: String(row.razorpay_payment_id || row.utr_number || ''),
      statusLabel: String(row.status) === 'verified' ? 'VERIFIED & CREDITED' : String(row.status) === 'rejected' ? 'REJECTED' : 'RECORDED (PENDING VERIFICATION)',
      details: [
        { label: 'Purpose / Cause', value: String(row.purpose || 'General Welfare') },
        { label: 'Donor Type', value: String(row.donor_type || 'Individual') },
        ...(maskedPan ? [{ label: 'PAN (80G)', value: maskedPan }] : []),
        ...(row.donor_address ? [{ label: 'Address', value: String(row.donor_address) }] : []),
      ],
      issuedAt: issuedDate,
    });
    const safeFileName = `80G-Receipt-${refCode.replace(/[^A-Za-z0-9_-]/g, '')}.pdf`;
    response.set({
      'Content-Type': 'application/pdf',
      'Content-Disposition': `attachment; filename="${safeFileName}"`,
      'Cache-Control': 'no-store',
    });
    response.send(pdfBuffer);
  }));

  router.patch('/ngo/admin/enquiries/:id', ...adminGuard, asyncRoute(async (request, response) => {
    const instituteId = (request as AuthenticatedRequest).user!.id;
    const enquiryId = String(request.params.id || '');
    if (!UUID_RE.test(enquiryId)) {
      response.status(404).json({ error: 'Enquiry not found.' });
      return;
    }
    const parsed = adminEnquiryUpdateSchema.safeParse(request.body ?? {});
    if (!parsed.success) {
      response.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid enquiry update.' });
      return;
    }
    const { rows } = await database.query(
      `UPDATE ngo_contact_enquiries
       SET status = $3, admin_notes = $4, updated_at = now()
       WHERE id = $1 AND institute_id = $2
       RETURNING id, full_name, subject, status, admin_notes, updated_at`,
      [enquiryId, instituteId, parsed.data.status, parsed.data.adminNotes],
    );
    if (!rows[0]) {
      response.status(404).json({ error: 'Enquiry not found.' });
      return;
    }
    response.json({ enquiry: rows[0] });
  }));

  // --- Admin Team Members CRUD (soft-delete via removed_at) ---
  router.get('/ngo/admin/team', ...adminGuard, asyncRoute(async (request, response) => {
    const instituteId = (request as AuthenticatedRequest).user!.id;
    const { rows } = await database.query(
      `SELECT id, full_name, designation, photo_url, bio, display_order, is_active, created_at, updated_at
       FROM ngo_team_members
       WHERE institute_id = $1 AND removed_at IS NULL
       ORDER BY display_order ASC, created_at ASC
       LIMIT 100`,
      [instituteId],
    );
    response.set('Cache-Control', 'no-store').json({ teamMembers: rows });
  }));

  router.post('/ngo/admin/team', ...adminGuard, asyncRoute(async (request, response) => {
    const instituteId = (request as AuthenticatedRequest).user!.id;
    const parsed = adminTeamMemberCreateSchema.safeParse(request.body ?? {});
    if (!parsed.success) {
      response.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid team member details.' });
      return;
    }
    const d = parsed.data;
    const id = randomUUID();
    const { rows } = await database.query(
      `INSERT INTO ngo_team_members
       (id, institute_id, full_name, designation, photo_url, bio, display_order, is_active)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
       RETURNING id, full_name, designation, photo_url, bio, display_order, is_active, created_at, updated_at`,
      [id, instituteId, d.fullName, d.designation, d.photoUrl, d.bio, d.displayOrder, d.isActive],
    );
    response.status(201).json({ teamMember: rows[0] });
  }));

  router.post('/ngo/admin/team/seed-defaults', ...adminGuard, asyncRoute(async (request, response) => {
    const instituteId = (request as AuthenticatedRequest).user!.id;
    const existing = await database.query(
      'SELECT full_name FROM ngo_team_members WHERE institute_id = $1 AND removed_at IS NULL',
      [instituteId],
    );
    const existingNames = new Set(existing.rows.map((r) => String(r.full_name).toLowerCase()));
    let inserted = 0;
    for (const member of DEFAULT_GROW_INDIA_TEAM) {
      if (existingNames.has(member.fullName.toLowerCase())) continue;
      await database.query(
        `INSERT INTO ngo_team_members
         (id, institute_id, full_name, designation, photo_url, bio, display_order, is_active)
         VALUES ($1, $2, $3, $4, '', '', $5, true)`,
        [randomUUID(), instituteId, member.fullName, member.designation, member.displayOrder],
      );
      inserted += 1;
    }
    const { rows } = await database.query(
      `SELECT id, full_name, designation, photo_url, bio, display_order, is_active, created_at, updated_at
       FROM ngo_team_members
       WHERE institute_id = $1 AND removed_at IS NULL
       ORDER BY display_order ASC, created_at ASC`,
      [instituteId],
    );
    response.status(201).json({ inserted, teamMembers: rows });
  }));

  router.patch('/ngo/admin/team/:id', ...adminGuard, asyncRoute(async (request, response) => {
    const instituteId = (request as AuthenticatedRequest).user!.id;
    const memberId = String(request.params.id || '');
    if (!UUID_RE.test(memberId)) {
      response.status(404).json({ error: 'Team member not found.' });
      return;
    }
    const parsed = adminTeamMemberUpdateSchema.safeParse(request.body ?? {});
    if (!parsed.success) {
      response.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid team member update.' });
      return;
    }
    const existingRes = await database.query(
      'SELECT * FROM ngo_team_members WHERE id = $1 AND institute_id = $2 AND removed_at IS NULL',
      [memberId, instituteId],
    );
    const existing = existingRes.rows[0];
    if (!existing) {
      response.status(404).json({ error: 'Team member not found.' });
      return;
    }
    const d = parsed.data;
    const { rows } = await database.query(
      `UPDATE ngo_team_members
       SET full_name = $3, designation = $4, photo_url = $5, bio = $6,
           display_order = $7, is_active = $8,
           removed_at = CASE WHEN $9 THEN now() ELSE removed_at END,
           updated_at = now()
       WHERE id = $1 AND institute_id = $2
       RETURNING id, full_name, designation, photo_url, bio, display_order, is_active, removed_at, updated_at`,
      [
        memberId,
        instituteId,
        d.fullName ?? existing.full_name,
        d.designation ?? existing.designation,
        d.photoUrl ?? existing.photo_url,
        d.bio ?? existing.bio,
        d.displayOrder ?? existing.display_order,
        d.isActive ?? existing.is_active,
        Boolean(d.removed),
      ],
    );
    response.json({ teamMember: rows[0] });
  }));

  // --- Admin Success Stories CRUD ---
  router.get('/ngo/admin/stories', ...adminGuard, asyncRoute(async (request, response) => {
    const instituteId = (request as AuthenticatedRequest).user!.id;
    const { rows } = await database.query(
      `SELECT id, title, summary, student_name, image_url, video_url, display_order, is_published, published_at, created_at, updated_at
       FROM ngo_success_stories
       WHERE institute_id = $1 AND removed_at IS NULL
       ORDER BY display_order ASC, published_at DESC
       LIMIT 100`,
      [instituteId],
    );
    response.set('Cache-Control', 'no-store').json({ stories: rows });
  }));

  router.post('/ngo/admin/stories', ...adminGuard, asyncRoute(async (request, response) => {
    const instituteId = (request as AuthenticatedRequest).user!.id;
    const parsed = adminStoryCreateSchema.safeParse(request.body ?? {});
    if (!parsed.success) {
      response.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid story details.' });
      return;
    }
    const d = parsed.data;
    const id = randomUUID();
    const { rows } = await database.query(
      `INSERT INTO ngo_success_stories
       (id, institute_id, title, summary, student_name, image_url, video_url, display_order, is_published)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
       RETURNING id, title, summary, student_name, image_url, video_url, display_order, is_published, published_at, created_at`,
      [id, instituteId, d.title, d.summary, d.studentName, d.imageUrl, d.videoUrl, d.displayOrder, d.isPublished],
    );
    response.status(201).json({ story: rows[0] });
  }));

  router.patch('/ngo/admin/stories/:id', ...adminGuard, asyncRoute(async (request, response) => {
    const instituteId = (request as AuthenticatedRequest).user!.id;
    const storyId = String(request.params.id || '');
    if (!UUID_RE.test(storyId)) {
      response.status(404).json({ error: 'Success story not found.' });
      return;
    }
    const parsed = adminStoryUpdateSchema.safeParse(request.body ?? {});
    if (!parsed.success) {
      response.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid story update.' });
      return;
    }
    const existingRes = await database.query(
      'SELECT * FROM ngo_success_stories WHERE id = $1 AND institute_id = $2 AND removed_at IS NULL',
      [storyId, instituteId],
    );
    const existing = existingRes.rows[0];
    if (!existing) {
      response.status(404).json({ error: 'Success story not found.' });
      return;
    }
    const d = parsed.data;
    const { rows } = await database.query(
      `UPDATE ngo_success_stories
       SET title = $3, summary = $4, student_name = $5, image_url = $6, video_url = $7,
           display_order = $8, is_published = $9,
           removed_at = CASE WHEN $10 THEN now() ELSE removed_at END,
           updated_at = now()
       WHERE id = $1 AND institute_id = $2
       RETURNING id, title, summary, student_name, image_url, video_url, display_order, is_published, removed_at, updated_at`,
      [
        storyId,
        instituteId,
        d.title ?? existing.title,
        d.summary ?? existing.summary,
        d.studentName ?? existing.student_name,
        d.imageUrl ?? existing.image_url,
        d.videoUrl ?? existing.video_url,
        d.displayOrder ?? existing.display_order,
        d.isPublished ?? existing.is_published,
        Boolean(d.removed),
      ],
    );
    response.json({ story: rows[0] });
  }));

  // --- Admin Latest Updates CRUD ---
  router.get('/ngo/admin/updates', ...adminGuard, asyncRoute(async (request, response) => {
    const instituteId = (request as AuthenticatedRequest).user!.id;
    const { rows } = await database.query(
      `SELECT id, title, category, summary, badge_text, link_url, published_date, is_published, created_at, updated_at
       FROM ngo_latest_updates
       WHERE institute_id = $1 AND removed_at IS NULL
       ORDER BY published_date DESC, created_at DESC
       LIMIT 100`,
      [instituteId],
    );
    response.set('Cache-Control', 'no-store').json({ updates: rows });
  }));

  router.post('/ngo/admin/updates', ...adminGuard, asyncRoute(async (request, response) => {
    const instituteId = (request as AuthenticatedRequest).user!.id;
    const parsed = adminUpdateCreateSchema.safeParse(request.body ?? {});
    if (!parsed.success) {
      response.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid update details.' });
      return;
    }
    const d = parsed.data;
    const id = randomUUID();
    const pubDate = d.publishedDate || new Date().toISOString().slice(0, 10);
    const { rows } = await database.query(
      `INSERT INTO ngo_latest_updates
       (id, institute_id, title, category, summary, badge_text, link_url, published_date, is_published)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
       RETURNING id, title, category, summary, badge_text, link_url, published_date, is_published, created_at`,
      [id, instituteId, d.title, d.category, d.summary, d.badgeText, d.linkUrl, pubDate, d.isPublished],
    );
    response.status(201).json({ update: rows[0] });
  }));

  router.patch('/ngo/admin/updates/:id', ...adminGuard, asyncRoute(async (request, response) => {
    const instituteId = (request as AuthenticatedRequest).user!.id;
    const updateId = String(request.params.id || '');
    if (!UUID_RE.test(updateId)) {
      response.status(404).json({ error: 'Update not found.' });
      return;
    }
    const parsed = adminUpdatePatchSchema.safeParse(request.body ?? {});
    if (!parsed.success) {
      response.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid update patch.' });
      return;
    }
    const existingRes = await database.query(
      'SELECT * FROM ngo_latest_updates WHERE id = $1 AND institute_id = $2 AND removed_at IS NULL',
      [updateId, instituteId],
    );
    const existing = existingRes.rows[0];
    if (!existing) {
      response.status(404).json({ error: 'Update not found.' });
      return;
    }
    const d = parsed.data;
    const { rows } = await database.query(
      `UPDATE ngo_latest_updates
       SET title = $3, category = $4, summary = $5, badge_text = $6, link_url = $7,
           published_date = $8, is_published = $9,
           removed_at = CASE WHEN $10 THEN now() ELSE removed_at END,
           updated_at = now()
       WHERE id = $1 AND institute_id = $2
       RETURNING id, title, category, summary, badge_text, link_url, published_date, is_published, removed_at, updated_at`,
      [
        updateId,
        instituteId,
        d.title ?? existing.title,
        d.category ?? existing.category,
        d.summary ?? existing.summary,
        d.badgeText ?? existing.badge_text,
        d.linkUrl ?? existing.link_url,
        d.publishedDate ?? existing.published_date,
        d.isPublished ?? existing.is_published,
        Boolean(d.removed),
      ],
    );
    response.json({ update: rows[0] });
  }));

  // =========================================================================
  // 5. DEDICATED NGO STAFF PORTAL APIs (Self-Registration, Login, Dashboard, Reports)
  // =========================================================================

  router.post('/ngo/staff/register', volunteerAuthLimiter, asyncRoute(async (request, response) => {
    const parsed = staffRegisterSchema.safeParse(request.body);
    if (!parsed.success) {
      response.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid staff registration details.' });
      return;
    }
    const d = parsed.data;
    const institute = await resolveLiveInstituteBySlug(database, d.siteSlug);
    if (!institute) {
      response.status(404).json({ error: 'NGO site not found or inactive.' });
      return;
    }
    const existingRes = await database.query(
      `SELECT id FROM ngo_staff_members
       WHERE institute_id = $1 AND (lower(username) = lower($2) OR lower(email) = lower($3))
       LIMIT 1`,
      [institute.instituteId, d.username, d.email],
    );
    if (existingRes.rows.length > 0) {
      response.status(409).json({ error: 'A staff account with this username or email already exists for this NGO.' });
      return;
    }
    const staffId = randomUUID();
    const staffCode = generateUniqueCode('STF');
    const passwordHash = await bcrypt.hash(d.password, 12);
    const { rows } = await database.query(
      `INSERT INTO ngo_staff_members (
         id, staff_code, institute_id, username, full_name, email, mobile,
         designation, department, location, role_label, password_hash, status
       ) VALUES ($1, $2, $3, lower($4), $5, lower($6), $7, $8, $9, $10, $11, $12, 'pending')
       RETURNING id, staff_code, institute_id, username, full_name, email, mobile, designation, department, location, role_label, status, created_at`,
      [
        staffId, staffCode, institute.instituteId, d.username, d.fullName, d.email, d.mobile,
        d.designation, d.department, d.location, d.roleLabel, passwordHash,
      ],
    );
    response.status(201).json({
      staff: rows[0],
      message: 'Staff registration submitted. Your account will be active once approved by your NGO Admin or Super Admin.',
    });
  }));

  router.post('/ngo/staff/login', volunteerAuthLimiter, asyncRoute(async (request, response) => {
    const parsed = staffLoginSchema.safeParse(request.body);
    if (!parsed.success) {
      response.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid login credentials.' });
      return;
    }
    const identifier = parsed.data.identifier.trim();
    const siteSlug = parsed.data.siteSlug?.trim();
    let instituteFilterId: string | null = null;
    if (siteSlug) {
      const inst = await resolveLiveInstituteBySlug(database, siteSlug);
      if (!inst) {
        response.status(404).json({ error: 'Organization website not found.' });
        return;
      }
      instituteFilterId = inst.instituteId;
    }
    const { rows } = await database.query(
      `SELECT s.*, u.display_name AS institute_name, iw.slug AS institute_slug
       FROM ngo_staff_members s
       JOIN users u ON u.id = s.institute_id
       LEFT JOIN institute_websites iw ON iw.institute_id = s.institute_id
       WHERE (lower(s.username) = lower($1) OR lower(s.email) = lower($1) OR upper(s.staff_code) = upper($1))
         AND ($2::uuid IS NULL OR s.institute_id = $2::uuid)
       ORDER BY s.created_at DESC
       LIMIT 1`,
      [identifier, instituteFilterId],
    );
    const staff = rows[0];
    if (!staff) {
      response.status(401).json({ error: 'Invalid Staff ID, username, email, or password.' });
      return;
    }
    const passwordOk = await bcrypt.compare(parsed.data.password, String(staff.password_hash));
    if (!passwordOk) {
      response.status(401).json({ error: 'Invalid Staff ID, username, email, or password.' });
      return;
    }
    if (staff.status === 'pending') {
      response.status(403).json({ error: 'Your staff account is pending approval by your NGO Admin or Super Admin.' });
      return;
    }
    if (staff.status !== 'active') {
      response.status(403).json({ error: staff.status_reason ? `Account suspended: ${String(staff.status_reason)}` : 'Your staff account is currently suspended.' });
      return;
    }
    const token = newSessionToken();
    const tokenHash = hashSessionToken(token);
    const expiresAt = new Date(Date.now() + SESSION_TTL_MS);
    // Single active session per NGO staff account.
    await database.query(
      `UPDATE ngo_staff_sessions SET revoked_at = now() WHERE staff_id = $1 AND revoked_at IS NULL`,
      [staff.id],
    );
    await database.query(
      `INSERT INTO ngo_staff_sessions (token_hash, staff_id, expires_at) VALUES ($1, $2, $3)`,
      [tokenHash, staff.id, expiresAt],
    );
    await database.query(
      `UPDATE ngo_staff_members SET last_login_at = now(), login_count = login_count + 1, updated_at = now() WHERE id = $1`,
      [staff.id],
    );
    setNgoStaffSessionCookie(response, token);
    response.set('Cache-Control', 'no-store').json({
      staff: {
        id: String(staff.id),
        staffCode: String(staff.staff_code),
        instituteId: String(staff.institute_id),
        instituteName: String(staff.institute_name || ''),
        instituteSlug: String(staff.institute_slug || ''),
        username: String(staff.username),
        fullName: String(staff.full_name),
        email: String(staff.email),
        mobile: String(staff.mobile || ''),
        designation: String(staff.designation || ''),
        department: String(staff.department || ''),
        location: String(staff.location || ''),
        roleLabel: String(staff.role_label || 'staff'),
        status: String(staff.status),
        loginCount: Number(staff.login_count || 0) + 1,
      },
    });
  }));

  router.post('/ngo/staff/logout', asyncRoute(async (request, response) => {
    const rawToken = getNgoStaffSessionTokenFromCookie(request);
    if (rawToken) {
      const tokenHash = hashSessionToken(rawToken);
      await database.query('UPDATE ngo_staff_sessions SET revoked_at = now() WHERE token_hash = $1', [tokenHash]).catch(() => {});
    }
    clearNgoStaffSessionCookie(response);
    response.json({ ok: true });
  }));

  router.get('/ngo/staff/dashboard', ngoStaffGuard, asyncRoute(async (request, response) => {
    const staff = (request as NgoStaffRequest).ngoStaff!;
    const [staffRowRes, instRes, studentsCountRes, volunteersRes, noticesRes, reportsRes, donationsCountRes] = await Promise.all([
      database.query(
        `SELECT id, staff_code, institute_id, username, full_name, email, mobile, designation, department, location, role_label, status, last_login_at, login_count, created_at
         FROM ngo_staff_members WHERE id = $1 LIMIT 1`,
        [staff.id],
      ),
      database.query(
        `SELECT u.id, u.display_name, iw.slug, iw.title, iw.tagline
         FROM users u
         LEFT JOIN institute_websites iw ON iw.institute_id = u.id
         WHERE u.id = $1 LIMIT 1`,
        [staff.instituteId],
      ),
      database.query(
        `SELECT sp.user_id, sp.student_code, u.display_name AS full_name, sp.class_or_course, sp.city, sp.state, sp.verification_status, sp.created_at
         FROM student_profiles sp
         JOIN users u ON u.id = sp.user_id
         WHERE sp.institute_id = $1
         ORDER BY sp.created_at DESC
         LIMIT 60`,
        [staff.instituteId],
      ),
      database.query(
        `SELECT vp.user_id, vp.volunteer_code, u.display_name, u.contact_email, vp.city, vp.state, vp.occupation, vp.availability, vp.verification_status, vp.created_at
         FROM volunteer_profiles vp
         JOIN users u ON u.id = vp.user_id
         WHERE vp.institute_id = $1
         ORDER BY vp.created_at DESC
         LIMIT 60`,
        [staff.instituteId],
      ),
      database.query(
        `SELECT id, title, category, summary, badge_text, published_date, created_at
         FROM ngo_latest_updates
         WHERE institute_id = $1 AND is_published = true AND removed_at IS NULL
         ORDER BY created_at DESC
         LIMIT 15`,
        [staff.instituteId],
      ),
      database.query(
        `SELECT id, title, category, summary, location, beneficiaries_count, status, review_notes, created_at, updated_at
         FROM ngo_staff_reports
         WHERE staff_id = $1
         ORDER BY created_at DESC
         LIMIT 50`,
        [staff.id],
      ),
      database.query(
        `SELECT COUNT(*)::int AS total_count, COALESCE(SUM(CASE WHEN status = 'verified' THEN amount_paise ELSE 0 END), 0)::bigint AS verified_paise
         FROM ngo_donations
         WHERE institute_id = $1
           AND ${PURE_DONATION_SQL_FILTER}`,
        [staff.instituteId],
      ),
    ]);
    const sRow = staffRowRes.rows[0];
    const instRow = instRes.rows[0];
    response.set('Cache-Control', 'no-store').json({
      staff: sRow,
      institute: instRow ? {
        id: String(instRow.id),
        name: String(instRow.title || instRow.display_name || ''),
        slug: String(instRow.slug || ''),
        tagline: String(instRow.tagline || ''),
      } : null,
      stats: {
        studentsCount: studentsCountRes.rows.length,
        volunteersCount: volunteersRes.rows.length,
        reportsCount: reportsRes.rows.length,
        reviewedReportsCount: reportsRes.rows.filter((r) => r.status === 'reviewed').length,
        noticesCount: noticesRes.rows.length,
        verifiedDonationsPaise: Number(donationsCountRes.rows[0]?.verified_paise ?? 0),
      },
      students: studentsCountRes.rows,
      volunteers: volunteersRes.rows,
      recentNotices: noticesRes.rows,
      reports: reportsRes.rows,
    });
  }));

  router.put('/ngo/staff/profile', ngoStaffGuard, asyncRoute(async (request, response) => {
    const staff = (request as NgoStaffRequest).ngoStaff!;
    const parsed = staffProfileUpdateSchema.safeParse(request.body);
    if (!parsed.success) {
      response.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid profile update.' });
      return;
    }
    const d = parsed.data;
    const { rows } = await database.query(
      `UPDATE ngo_staff_members
       SET full_name = COALESCE($2, full_name),
           mobile = COALESCE($3, mobile),
           designation = COALESCE($4, designation),
           department = COALESCE($5, department),
           location = COALESCE($6, location),
           updated_at = now()
       WHERE id = $1
       RETURNING id, staff_code, institute_id, username, full_name, email, mobile, designation, department, location, role_label, status, last_login_at, login_count, created_at`,
      [staff.id, d.fullName ?? null, d.mobile ?? null, d.designation ?? null, d.department ?? null, d.location ?? null],
    );
    response.set('Cache-Control', 'no-store').json({ staff: rows[0] });
  }));

  router.post('/ngo/staff/reports', ngoStaffGuard, asyncRoute(async (request, response) => {
    const staff = (request as NgoStaffRequest).ngoStaff!;
    const parsed = staffReportCreateSchema.safeParse(request.body);
    if (!parsed.success) {
      response.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid report payload.' });
      return;
    }
    const d = parsed.data;
    const { rows } = await database.query(
      `INSERT INTO ngo_staff_reports (id, institute_id, staff_id, title, category, summary, location, beneficiaries_count)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
       RETURNING id, title, category, summary, location, beneficiaries_count, status, review_notes, created_at, updated_at`,
      [randomUUID(), staff.instituteId, staff.id, d.title, d.category, d.summary, d.location, d.beneficiariesCount],
    );
    response.status(201).json({ report: rows[0] });
  }));

  // =========================================================================
  // 6. INSTITUTE ADMIN STAFF MANAGEMENT APIs (`center` role)
  // =========================================================================

  router.get('/ngo/admin/staff', ...adminGuard, asyncRoute(async (request, response) => {
    const instituteId = (request as AuthenticatedRequest).user!.id;
    const [staffRes, reportsRes] = await Promise.all([
      database.query(
        `SELECT s.id, s.staff_code, s.username, s.full_name, s.email, s.mobile,
                s.designation, s.department, s.location, s.role_label, s.status, s.status_reason,
                s.last_login_at, s.login_count, s.approved_at, s.created_at,
                (SELECT COUNT(*)::int FROM ngo_staff_reports r WHERE r.staff_id = s.id) AS reports_count
         FROM ngo_staff_members s
         WHERE s.institute_id = $1
         ORDER BY CASE WHEN s.status = 'pending' THEN 0 WHEN s.status = 'active' THEN 1 ELSE 2 END, s.created_at DESC`,
        [instituteId],
      ),
      database.query(
        `SELECT r.id, r.staff_id, s.full_name AS staff_name, s.staff_code, s.designation,
                r.title, r.category, r.summary, r.location, r.beneficiaries_count,
                r.status, r.review_notes, r.created_at, r.updated_at
         FROM ngo_staff_reports r
         JOIN ngo_staff_members s ON s.id = r.staff_id
         WHERE r.institute_id = $1
         ORDER BY CASE WHEN r.status = 'submitted' THEN 0 ELSE 1 END, r.created_at DESC
         LIMIT 100`,
        [instituteId],
      ),
    ]);
    response.set('Cache-Control', 'no-store').json({ staff: staffRes.rows, reports: reportsRes.rows });
  }));

  router.post('/ngo/admin/staff', ...adminGuard, asyncRoute(async (request, response) => {
    const instituteId = (request as AuthenticatedRequest).user!.id;
    const parsed = adminStaffCreateSchema.safeParse(request.body);
    if (!parsed.success) {
      response.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid staff details.' });
      return;
    }
    const d = parsed.data;
    const dup = await database.query(
      `SELECT id FROM ngo_staff_members WHERE institute_id = $1 AND (lower(username) = lower($2) OR lower(email) = lower($3)) LIMIT 1`,
      [instituteId, d.username, d.email],
    );
    if (dup.rows.length > 0) {
      response.status(409).json({ error: 'A staff member with this username or email already exists.' });
      return;
    }
    const staffId = randomUUID();
    const staffCode = generateUniqueCode('STF');
    const passwordHash = await bcrypt.hash(d.password, 10);
    const { rows } = await database.query(
      `INSERT INTO ngo_staff_members (
         id, staff_code, institute_id, username, full_name, email, mobile,
         designation, department, location, role_label, password_hash, status, approved_by, approved_at
       ) VALUES ($1, $2, $3, lower($4), $5, lower($6), $7, $8, $9, $10, $11, $12, 'active', $3, now())
       RETURNING id, staff_code, username, full_name, email, mobile, designation, department, location, role_label, status, created_at`,
      [
        staffId, staffCode, instituteId, d.username, d.fullName, d.email, d.mobile,
        d.designation, d.department, d.location, d.roleLabel, passwordHash,
      ],
    );
    await recordAuditEvent(database as Parameters<typeof recordAuditEvent>[0], {
      actor: auditActor(request),
      action: 'ngo_staff.created',
      resourceId: staffId,
      metadata: { staff_code: staffCode, role_label: d.roleLabel },
    });
    response.status(201).json({ staff: rows[0] });
  }));

  router.patch('/ngo/admin/staff/:id', ...adminGuard, asyncRoute(async (request, response) => {
    const instituteId = (request as AuthenticatedRequest).user!.id;
    const staffId = String(request.params.id || '');
    if (!UUID_RE.test(staffId)) {
      response.status(400).json({ error: 'Invalid staff ID.' });
      return;
    }
    const parsed = adminStaffUpdateSchema.safeParse(request.body);
    if (!parsed.success) {
      response.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid staff update.' });
      return;
    }
    const d = parsed.data;
    const { rows } = await database.query(
      `UPDATE ngo_staff_members
       SET status = COALESCE($3, status),
           status_reason = COALESCE($4, status_reason),
           designation = COALESCE($5, designation),
           department = COALESCE($6, department),
           location = COALESCE($7, location),
           role_label = COALESCE($8, role_label),
           approved_by = CASE WHEN $3 = 'active' THEN $2 ELSE approved_by END,
           approved_at = CASE WHEN $3 = 'active' THEN COALESCE(approved_at, now()) ELSE approved_at END,
           updated_at = now()
       WHERE id = $1 AND institute_id = $2
       RETURNING id, staff_code, username, full_name, email, mobile, designation, department, location, role_label, status, status_reason, last_login_at, login_count, approved_at, created_at`,
      [staffId, instituteId, d.status ?? null, d.statusReason ?? null, d.designation ?? null, d.department ?? null, d.location ?? null, d.roleLabel ?? null],
    );
    if (!rows[0]) {
      response.status(404).json({ error: 'Staff member not found.' });
      return;
    }
    if (d.status === 'suspended') {
      await database.query('UPDATE ngo_staff_sessions SET revoked_at = now() WHERE staff_id = $1 AND revoked_at IS NULL', [staffId]);
    }
    response.json({ staff: rows[0] });
  }));

  router.patch('/ngo/admin/staff-reports/:id/review', ...adminGuard, asyncRoute(async (request, response) => {
    const instituteId = (request as AuthenticatedRequest).user!.id;
    const reportId = String(request.params.id || '');
    if (!UUID_RE.test(reportId)) {
      response.status(400).json({ error: 'Invalid report ID.' });
      return;
    }
    const parsed = adminStaffReportReviewSchema.safeParse(request.body);
    if (!parsed.success) {
      response.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid review payload.' });
      return;
    }
    const { rows } = await database.query(
      `UPDATE ngo_staff_reports
       SET status = $3, review_notes = $4, reviewed_by = $2, updated_at = now()
       WHERE id = $1 AND institute_id = $2
       RETURNING id, status, review_notes, updated_at`,
      [reportId, instituteId, parsed.data.status, parsed.data.reviewNotes],
    );
    if (!rows[0]) {
      response.status(404).json({ error: 'Staff report not found.' });
      return;
    }
    response.json({ report: rows[0] });
  }));

  // =========================================================================
  // NGO Membership 5-Category Subscriptions, QR Verification & Admin Management
  // =========================================================================
  const qualificationDocItemSchema = z.object({
    docKey: z.string().trim().min(1).max(60),
    docLabel: z.string().trim().min(1).max(120),
    fileName: z.string().trim().min(1).max(160),
    mimeType: z.string().trim().min(1).max(80),
    sizeBytes: z.number().int().min(1).max(200 * 1024, 'Each qualification document must be 200 KB or smaller.'),
    dataUrl: z.string().max(300000, 'Each qualification document must be 200 KB or smaller.'),
  });

  const membershipCreateSchema = z.object({
    applicantName: z.string().trim().min(2, 'Full name is required.').max(160),
    category: z.enum(['basic', 'general', 'active', 'silver', 'gold', 'platinum', 'lifetime']),
    fatherName: z.string().trim().max(160).optional().default(''),
    gender: z.string().trim().max(30).optional().default(''),
    bloodGroup: z.string().trim().max(15).optional().default(''),
    occupation: z.string().trim().max(120).optional().default(''),
    qualification: z.string().trim().max(120).optional().default(''),
    qualificationDocuments: z.array(qualificationDocItemSchema).max(4).optional().default([]),
    mobile: z.string().trim().min(7, 'Valid mobile number is required.').max(25),
    email: z.string().trim().email('Valid email address is required.').max(254),
    dateOfBirth: z.string().trim().max(40).optional().default(''),
    address: z.string().trim().max(400).optional().default(''),
    city: z.string().trim().max(100).optional().default(''),
    state: z.string().trim().max(100).optional().default(''),
    pinCode: z.string().trim().max(15).optional().default(''),
    paymentMode: z.string().trim().max(40).optional().default(''),
    utrNumber: z.string().trim().max(80).optional().default(''),
    photoDataUrl: z.string().max(300000, 'Member photo must be 200 KB or smaller.').optional().default(''),
    password: z.string().min(6, 'Password must be at least 6 characters.').max(120).optional().or(z.literal('')),
  });

  const membershipStatusSchema = z.object({
    status: z.enum(['pending', 'under_review', 'approved', 'rejected']),
  });

  interface ResolvedOrgMeta {
    name: string;
    registrationNumber?: string;
    email?: string;
    phone?: string;
    address?: string;
    website?: string;
    managerName?: string;
    managerDesignation?: string;
    logoUrl?: string;
    tagline?: string;
    siteSlug?: string;
  }

  const resolveInstituteOrgMeta = async (instituteId: string, fallbackName = 'Organization'): Promise<ResolvedOrgMeta> => {
    try {
      const { rows } = await database.query(
        `SELECT
           u.display_name,
           u.registration_number,
           u.contact_email,
           u.registered_address,
           u.website,
           p.head_name,
           p.head_designation,
           p.authorized_person_name,
           p.authorized_person_designation,
           p.official_phone,
           w.slug AS site_slug,
           w.tagline AS site_tagline,
           (
             SELECT m.id
             FROM institute_website_media m
             WHERE m.institute_id = u.id
               AND m.kind = 'logo'
               AND m.removed_at IS NULL
             ORDER BY m.created_at DESC
             LIMIT 1
           ) AS logo_media_id
         FROM users u
         LEFT JOIN institute_identity_profiles p ON p.institute_id = u.id
         LEFT JOIN institute_websites w ON w.institute_id = u.id
         WHERE u.id = $1
         LIMIT 1`,
        [instituteId],
      );
      const r = (rows[0] ?? {}) as Record<string, unknown>;
      const name = String(r.display_name || fallbackName || 'Organization').trim();
      const slug = r.site_slug ? String(r.site_slug) : undefined;
      const logoId = r.logo_media_id ? String(r.logo_media_id) : '';
      const logoUrl = slug && logoId ? `/api/public/sites/${encodeURIComponent(slug)}/media/${encodeURIComponent(logoId)}` : undefined;
      const creatorName = String(r.head_name || r.authorized_person_name || name).trim();
      const creatorDesig = String(r.head_designation || r.authorized_person_designation || 'Manager').trim();
      return {
        name,
        registrationNumber: r.registration_number ? String(r.registration_number) : undefined,
        email: r.contact_email ? String(r.contact_email) : undefined,
        phone: r.official_phone ? String(r.official_phone) : undefined,
        address: r.registered_address ? String(r.registered_address) : undefined,
        website: r.website ? String(r.website) : undefined,
        managerName: creatorName || name,
        managerDesignation: creatorDesig || 'Manager',
        logoUrl,
        tagline: r.site_tagline ? String(r.site_tagline) : undefined,
        siteSlug: slug,
      };
    } catch {
      return { name: fallbackName || 'Organization', managerName: fallbackName || 'Manager', managerDesignation: 'Manager' };
    }
  };

  const getMembershipIssueYear = (issuedAtInput: Date | string = new Date()): number => {
    const parsed = issuedAtInput instanceof Date ? issuedAtInput : new Date(issuedAtInput);
    const safeDate = Number.isNaN(parsed.getTime()) ? new Date() : parsed;
    try {
      const yearStr = new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Asia/Kolkata',
        year: 'numeric',
      }).format(safeDate);
      const y = Number.parseInt(yearStr, 10);
      if (Number.isFinite(y) && y >= 2000 && y <= 2100) return y;
    } catch {
      // Fallback to UTC year
    }
    return safeDate.getUTCFullYear();
  };

  const buildOrgPrefix = (orgName: string, instituteId: string): string => {
    if (/grow\s*india/i.test(orgName)) {
      return 'GIESWF';
    }
    const letters = orgName
      .split(/[^A-Za-z]+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((w) => w[0]?.toUpperCase() || '')
      .join('')
      .padEnd(2, 'N');
    // Deterministic 3-char organization tag so two NGOs with identical initials never collide
    const orgTag = createHash('sha256').update(instituteId).digest('hex').slice(0, 3).toUpperCase();
    return `${letters}${orgTag}`;
  };

  const generateMembershipCode = async (
    instituteId: string,
    orgName: string,
    issuedAtInput: Date | string = new Date(),
    offset = 0,
  ): Promise<string> => {
    const prefix = buildOrgPrefix(orgName, instituteId);
    const year = getMembershipIssueYear(issuedAtInput);
    const yearStr = String(year);
    const yearRowsRes = await database.query(
      `SELECT membership_code
       FROM ngo_memberships
       WHERE institute_id = $1
         AND (
           EXTRACT(YEAR FROM COALESCE(issued_at, created_at) AT TIME ZONE 'Asia/Kolkata')::int = $2
           OR membership_code ILIKE $3
         )`,
      [instituteId, year, `%-${yearStr}-%`],
    );
    const yearSeqPattern = new RegExp(`-${yearStr}-(\\d+)$`, 'i');
    let maxSeq = 0;
    for (const row of yearRowsRes.rows as Array<{ membership_code?: string }>) {
      const match = String(row.membership_code || '').trim().match(yearSeqPattern);
      if (match) {
        const parsedSeq = Number.parseInt(match[1], 10);
        if (Number.isFinite(parsedSeq) && parsedSeq > maxSeq) {
          maxSeq = parsedSeq;
        }
      }
    }
    const seq = Math.max(maxSeq, yearRowsRes.rows.length) + 1 + offset;
    for (let attempt = 0; attempt < 25; attempt++) {
      const candidate = `${prefix}-${yearStr}-${String(seq + attempt).padStart(2, '0')}`;
      const exists = await database.query(
        'SELECT 1 FROM ngo_memberships WHERE lower(membership_code) = lower($1) LIMIT 1',
        [candidate],
      );
      if (!exists.rows[0]) return candidate;
    }
    return `${prefix}-${yearStr}-${String(randomInt(1000, 9999))}`;
  };

  const formatMembershipRow = (
    row: Record<string, unknown>,
    org?: ResolvedOrgMeta,
  ) => {
    const cat = getMembershipCategory(String(row.category || 'general'));
    const issuedAt = row.issued_at
      ? new Date(String(row.issued_at)).toISOString()
      : new Date(String(row.created_at || new Date().toISOString())).toISOString();
    const isLifetime = Boolean(row.is_lifetime ?? cat.isLifetime);
    const expiresAt = isLifetime
      ? null
      : row.expires_at
        ? new Date(String(row.expires_at)).toISOString()
        : computeMembershipValidity(cat.id, issuedAt).expiresAtIso;
    const isExpired = !isLifetime && Boolean(expiresAt && new Date(expiresAt).getTime() < Date.now());
    const appData = (row.application_data && typeof row.application_data === 'object'
      ? row.application_data
      : {}) as Record<string, unknown>;
    return {
      id: String(row.id),
      membershipCode: String(row.membership_code),
      category: cat.id,
      categoryLabel: cat.label,
      validityLabel: String(row.validity_label || cat.validityLabel),
      applicantName: String(row.applicant_name),
      fatherName: typeof appData.fatherName === 'string' ? appData.fatherName : '',
      gender: typeof appData.gender === 'string' ? appData.gender : '',
      bloodGroup: typeof appData.bloodGroup === 'string' ? appData.bloodGroup : '',
      occupation: typeof appData.occupation === 'string' ? appData.occupation : '',
      qualification: typeof appData.qualification === 'string' ? appData.qualification : '',
      mobile: String(row.mobile),
      email: String(row.email),
      dateOfBirth: row.date_of_birth
        ? String(row.date_of_birth)
        : typeof appData.dateOfBirth === 'string'
          ? appData.dateOfBirth
          : '',
      photoDataUrl: row.photo_data_url ? String(row.photo_data_url) : '',
      address: typeof appData.address === 'string' ? appData.address : '',
      city: typeof appData.city === 'string' ? appData.city : '',
      state: typeof appData.state === 'string' ? appData.state : '',
      pinCode: typeof appData.pinCode === 'string' ? appData.pinCode : '',
      paymentMode: typeof appData.paymentMode === 'string' ? appData.paymentMode : '',
      status: String(row.status || 'approved'),
      feePaise: Number(row.fee_paise ?? cat.feePaise),
      utrNumber: row.utr_number ? String(row.utr_number) : null,
      issuedAt,
      expiresAt,
      isLifetime,
      isExpired,
      createdAt: row.created_at ? new Date(String(row.created_at)).toISOString() : issuedAt,
      organizationName: org?.name || undefined,
      registrationNumber: org?.registrationNumber || undefined,
      contactEmail: org?.email || undefined,
      contactPhone: org?.phone || undefined,
      orgAddress: org?.address || undefined,
      orgWebsite: org?.website || undefined,
      managerName: org?.managerName || undefined,
      managerDesignation: org?.managerDesignation || undefined,
      logoUrl: org?.logoUrl || undefined,
      tagline: org?.tagline || undefined,
      siteSlug: org?.siteSlug || undefined,
      renewalCount: Number(row.renewal_count ?? 0),
      lastRenewedAt: row.last_renewed_at ? new Date(String(row.last_renewed_at)).toISOString() : null,
    };
  };

  const insertMembershipWithUniqueCode = async (
    instituteId: string,
    orgName: string,
    issuedAtInput: Date | string,
    execInsert: (membershipCode: string) => Promise<Record<string, unknown>>,
  ): Promise<Record<string, unknown>> => {
    for (let attempt = 0; attempt < 6; attempt++) {
      const code = await generateMembershipCode(instituteId, orgName, issuedAtInput, attempt);
      try {
        return await execInsert(code);
      } catch (err: unknown) {
        const pgCode = (err as { code?: string })?.code;
        if (pgCode === '23505' && attempt < 5) continue;
        throw err;
      }
    }
    throw new Error('Could not generate a unique membership code.');
  };

  // NGO Admin: List all memberships
  router.get('/ngo/admin/memberships', ...adminGuard, asyncRoute(async (request, response) => {
    const instituteId = (request as AuthenticatedRequest).user!.id;
    const [orgMeta, { rows }] = await Promise.all([
      resolveInstituteOrgMeta(instituteId),
      database.query(
        `SELECT *
         FROM ngo_memberships
         WHERE institute_id = $1
         ORDER BY created_at DESC
         LIMIT 300`,
        [instituteId],
      ),
    ]);
    response.json({
      memberships: rows.map((row) => formatMembershipRow(row as Record<string, unknown>, orgMeta)),
    });
  }));

  // NGO Admin: Directly issue a new Membership (auto-approved with automatic issue & expiry dates)
  router.post('/ngo/admin/memberships', ...adminGuard, asyncRoute(async (request, response) => {
    const authUser = (request as AuthenticatedRequest).user!;
    const instituteId = authUser.id;
    const parsed = membershipCreateSchema.safeParse(request.body);
    if (!parsed.success) {
      response.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid membership details.' });
      return;
    }
    const d = parsed.data;
    const safePhoto = d.photoDataUrl && SAFE_RASTER_IMAGE_DATA_URL_RE.test(d.photoDataUrl) ? d.photoDataUrl : null;
    const orgMeta = await resolveInstituteOrgMeta(instituteId);
    const validity = computeMembershipValidity(d.category, new Date());
    const id = randomUUID();
    const insertedRow = await insertMembershipWithUniqueCode(instituteId, orgMeta.name, validity.issuedAtIso, async (membershipCode) => {
      const { rows } = await database.query(
        `INSERT INTO ngo_memberships (
           id, membership_code, institute_id, category, applicant_name, mobile, email,
           application_data, status, reviewed_by, fee_paise, utr_number,
           issued_at, expires_at, is_lifetime, validity_label, date_of_birth, photo_data_url
         )
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8::jsonb, 'approved', $9, $10, $11, $12, $13, $14, $15, $16, $17)
         RETURNING *`,
        [
          id,
          membershipCode,
          instituteId,
          validity.category.id,
          d.applicantName,
          d.mobile,
          d.email,
          JSON.stringify({
            fatherName: d.fatherName,
            gender: d.gender,
            bloodGroup: d.bloodGroup,
            occupation: d.occupation,
            qualification: d.qualification,
            address: d.address,
            city: d.city,
            state: d.state,
            pinCode: d.pinCode,
            paymentMode: d.paymentMode || (validity.category.feeInr === 0 ? 'Free' : 'Admin Issued'),
            dateOfBirth: d.dateOfBirth,
          }),
          instituteId,
          validity.category.feePaise,
          d.utrNumber || null,
          validity.issuedAtIso,
          validity.expiresAtIso,
          validity.isLifetime,
          validity.validityLabel,
          d.dateOfBirth || null,
          safePhoto,
        ],
      );
      return rows[0] as Record<string, unknown>;
    });
    response.status(201).json({
      member: formatMembershipRow(insertedRow, orgMeta),
    });
  }));

  // Public: Subscribe / Register as NGO Member (categories with automatic issue & expiry dates)
  router.post('/ngo/:username/memberships', donateLimiter, asyncRoute(async (request, response) => {
    const institute = await resolveLiveInstituteBySlug(database, String(request.params.username || ''));
    if (!institute) {
      response.status(404).json({ error: 'Organization website not found.' });
      return;
    }
    const parsed = membershipCreateSchema.safeParse(request.body);
    if (!parsed.success) {
      response.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid membership details.' });
      return;
    }
    const d = parsed.data;
    const safePhoto = d.photoDataUrl && SAFE_RASTER_IMAGE_DATA_URL_RE.test(d.photoDataUrl) ? d.photoDataUrl : null;
    const rawPassword = (d.password && d.password.trim()) || d.mobile.replace(/\D/g, '').slice(-10) || 'Member@123';
    const passwordHash = await bcrypt.hash(rawPassword, 10);
    const validity = computeMembershipValidity(d.category, new Date());
    const razorpayConfigured = Boolean((process.env.RAZORPAY_KEY_ID || '').trim() && (process.env.RAZORPAY_KEY_SECRET || '').trim());
    if (razorpayConfigured && isRazorpayAllowedForSlug(String(request.params.username || '')) && validity.category.feePaise > 0) {
      const paymentRef = (d.utrNumber || '').trim();
      if (!paymentRef) {
        response.status(400).json({ error: `Please complete the ₹${validity.category.feeInr.toLocaleString('en-IN')} Razorpay payment before submitting.` });
        return;
      }
      const verifiedPay = await database.query(
        `SELECT id, amount_paise FROM ngo_donations
         WHERE institute_id = $1 AND razorpay_payment_id = $2 AND status = 'verified'
         LIMIT 1`,
        [institute.instituteId, paymentRef],
      );
      const payRow = verifiedPay.rows[0] as { id: string; amount_paise: string | number } | undefined;
      if (!payRow || Number(payRow.amount_paise) < validity.category.feePaise) {
        response.status(400).json({ error: `Verified Razorpay payment of at least ₹${validity.category.feeInr.toLocaleString('en-IN')} is required for ${validity.category.label}.` });
        return;
      }
      if (await isRazorpayPaymentAlreadyConsumed(database, institute.instituteId, paymentRef)) {
        response.status(409).json({ error: 'This Razorpay payment has already been used for another application or membership.' });
        return;
      }
    }
    const orgMeta = await resolveInstituteOrgMeta(institute.instituteId, institute.instituteName || 'Organization');
    const id = randomUUID();
    const insertedRow = await insertMembershipWithUniqueCode(institute.instituteId, orgMeta.name, validity.issuedAtIso, async (membershipCode) => {
      const { rows } = await database.query(
        `INSERT INTO ngo_memberships (
           id, membership_code, institute_id, category, applicant_name, mobile, email,
           application_data, status, fee_paise, utr_number,
           issued_at, expires_at, is_lifetime, validity_label, date_of_birth, photo_data_url, password_hash
         )
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8::jsonb, 'approved', $9, $10, $11, $12, $13, $14, $15, $16, $17)
         RETURNING *`,
        [
          id,
          membershipCode,
          institute.instituteId,
          validity.category.id,
          d.applicantName,
          d.mobile,
          d.email,
          JSON.stringify({
            fatherName: d.fatherName,
            gender: d.gender,
            bloodGroup: d.bloodGroup,
            occupation: d.occupation,
            qualification: d.qualification,
            qualificationDocuments: (d.qualificationDocuments || []).filter(
              (doc) => SAFE_RASTER_IMAGE_DATA_URL_RE.test(doc.dataUrl) || doc.dataUrl.startsWith('data:application/pdf;base64,'),
            ),
            address: d.address,
            city: d.city,
            state: d.state,
            pinCode: d.pinCode,
            paymentMode: d.paymentMode || (validity.category.feeInr === 0 ? 'Free' : 'UPI / Online'),
            dateOfBirth: d.dateOfBirth,
          }),
          validity.category.feePaise,
          d.utrNumber || null,
          validity.issuedAtIso,
          validity.expiresAtIso,
          validity.isLifetime,
          validity.validityLabel,
          d.dateOfBirth || null,
          safePhoto,
          passwordHash,
        ],
      );
      return rows[0] as Record<string, unknown>;
    });
    const token = newSessionToken();
    await database.query(
      `INSERT INTO ngo_member_sessions (token_hash, member_id, expires_at) VALUES ($1, $2, $3)`,
      [hashSessionToken(token), id, new Date(Date.now() + SESSION_TTL_MS)],
    );
    setNgoMemberSessionCookie(response, token);
    const formattedMember = formatMembershipRow(insertedRow, orgMeta);
    const memberFeeLabel = validity.category.feeInr > 0 ? `Rs. ${validity.category.feeInr.toLocaleString('en-IN')}` : 'Free';
    const resolvedPaymentMode = d.paymentMode || (validity.category.feeInr === 0 ? 'Free' : 'Online');
    const memberReceiptPayload = {
      receiptType: 'Membership Confirmation' as const,
      referenceCode: String(insertedRow.membership_code),
      organizationName: orgMeta.name,
      organizationRegNo: orgMeta.registrationNumber || '',
      recipientName: String(insertedRow.applicant_name),
      recipientEmail: String(insertedRow.email || ''),
      recipientPhone: String(insertedRow.mobile || ''),
      amountLabel: memberFeeLabel,
      paymentMode: resolvedPaymentMode,
      paymentReference: String(insertedRow.utr_number || ''),
      statusLabel: String(insertedRow.status || 'approved').toUpperCase(),
      details: [
        { label: 'Membership Category', value: validity.category.label },
        { label: 'Valid Until', value: validity.isLifetime || !validity.expiresAtIso ? 'Lifetime' : new Date(validity.expiresAtIso).toLocaleDateString('en-IN') },
      ],
      issuedAt: new Date().toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' }),
    };
    let emailResult: { status: string } = { status: 'skipped' };
    try {
      const memberReceiptPdf = generateReceiptPdf(memberReceiptPayload);
      emailResult = await sendReceiptEmail(memberReceiptPayload, memberReceiptPdf).catch(() => ({ status: 'failed' as const }));
    } catch (pdfErr) {
      console.warn('[membership] receipt PDF/email generation skipped:', pdfErr instanceof Error ? pdfErr.message : pdfErr);
    }
    const whatsappReceiptUrl = buildWhatsAppReceiptUrl(
      String(insertedRow.mobile || ''),
      `Welcome ${String(insertedRow.applicant_name)}! Your ${orgMeta.name} Membership is registered.\nMembership No: ${String(insertedRow.membership_code)}\nCategory: ${validity.category.label}\nFee: ${memberFeeLabel}`,
    );
    response.status(201).json({
      member: formattedMember,
      emailStatus: emailResult.status,
      whatsappReceiptUrl,
    });
  }));

  // Public: Verify / Search Member ID (opened automatically when scanning Certificate or ID Card QR)
  router.get('/ngo/:username/memberships/verify', asyncRoute(async (request, response) => {
    const institute = await resolveLiveInstituteBySlug(database, String(request.params.username || ''));
    if (!institute) {
      response.status(404).json({ error: 'Organization website not found.' });
      return;
    }
    const rawCode = String(request.query.code || request.query.id || '').trim();
    if (!rawCode || rawCode.length < 3 || rawCode.length > 60) {
      response.status(400).json({ error: 'Please enter a valid Membership No. (e.g., GI-M000001).' });
      return;
    }
    const { rows } = await database.query(
      `SELECT *
       FROM ngo_memberships
       WHERE institute_id = $1
         AND lower(membership_code) = lower($2)
       LIMIT 1`,
      [institute.instituteId, rawCode],
    );
    if (!rows[0]) {
      response.status(404).json({ error: `No registered member found for ${institute.instituteName} with Membership No. "${rawCode}".` });
      return;
    }
    const orgMeta = await resolveInstituteOrgMeta(institute.instituteId, institute.instituteName);
    const fullMember = formatMembershipRow(rows[0] as Record<string, unknown>, orgMeta);
    const rawDigits = String(fullMember.mobile || '').replace(/\D/g, '');
    const maskedMobile = rawDigits.length >= 4 ? `${'*'.repeat(Math.max(6, rawDigits.length - 4))}${rawDigits.slice(-4)}` : '';
    const rawEmail = String(fullMember.email || '').trim();
    const atIdx = rawEmail.indexOf('@');
    const maskedEmail = atIdx > 1 ? `${rawEmail[0]}${'*'.repeat(Math.min(5, atIdx - 1))}${rawEmail.slice(atIdx)}` : '';
    // Public verification masks sensitive PII (phone, email, DOB, UTR) while preserving address, ID card & certificate display.
    response.set('Cache-Control', 'no-store').json({
      verified: String(rows[0].status) === 'approved',
      member: {
        ...fullMember,
        mobile: maskedMobile,
        email: maskedEmail,
        dateOfBirth: '',
        utrNumber: null,
      },
    });
  }));

  // NGO Admin: Update membership status (recomputes validity dates on approval if missing)
  router.patch('/ngo/admin/memberships/:id/status', ...adminGuard, asyncRoute(async (request, response) => {
    const instituteId = (request as AuthenticatedRequest).user!.id;
    const membershipId = String(request.params.id || '');
    if (!UUID_RE.test(membershipId)) {
      response.status(400).json({ error: 'Invalid membership ID.' });
      return;
    }
    const parsed = membershipStatusSchema.safeParse(request.body);
    if (!parsed.success) {
      response.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid status.' });
      return;
    }
    const existing = await database.query(
      'SELECT * FROM ngo_memberships WHERE id = $1 AND institute_id = $2 LIMIT 1',
      [membershipId, instituteId],
    );
    if (!existing.rows[0]) {
      response.status(404).json({ error: 'Membership not found.' });
      return;
    }
    const row = existing.rows[0] as Record<string, unknown>;
    const nextStatus = parsed.data.status;
    let issuedAt = row.issued_at ? new Date(String(row.issued_at)).toISOString() : null;
    let expiresAt = row.expires_at ? new Date(String(row.expires_at)).toISOString() : null;
    let isLifetime = Boolean(row.is_lifetime);
    let validityLabel = row.validity_label ? String(row.validity_label) : null;
    if (nextStatus === 'approved' && !issuedAt) {
      const validity = computeMembershipValidity(String(row.category || 'general'), new Date());
      issuedAt = validity.issuedAtIso;
      expiresAt = validity.expiresAtIso;
      isLifetime = validity.isLifetime;
      validityLabel = validity.validityLabel;
    }
    const { rows } = await database.query(
      `UPDATE ngo_memberships
       SET status = $3,
           reviewed_by = $2,
           issued_at = COALESCE($4, issued_at),
           expires_at = $5,
           is_lifetime = $6,
           validity_label = COALESCE($7, validity_label),
           updated_at = now()
       WHERE id = $1 AND institute_id = $2
       RETURNING *`,
      [membershipId, instituteId, nextStatus, issuedAt, expiresAt, isLifetime, validityLabel],
    );
    const orgMeta = await resolveInstituteOrgMeta(instituteId);
    response.json({
      member: formatMembershipRow(rows[0] as Record<string, unknown>, orgMeta),
    });
  }));

  // =========================================================================
  // NGO Member Portal Auth & Dashboard (Login, Profile, Photo Update, Password)
  // =========================================================================
  const memberLoginSchema = z.object({
    identifier: z.string().trim().min(2, 'Enter Membership No., Email, or Mobile.').max(160),
    password: z.string().min(1, 'Password is required.').max(200),
  });

  const memberProfileUpdateSchema = z.object({
    applicantName: z.string().trim().min(2).max(160).optional(),
    fatherName: z.string().trim().max(160).optional(),
    gender: z.string().trim().max(30).optional(),
    bloodGroup: z.string().trim().max(15).optional(),
    occupation: z.string().trim().max(120).optional(),
    qualification: z.string().trim().max(120).optional(),
    mobile: z.string().trim().min(7).max(25).optional(),
    email: z.string().trim().email().max(254).optional(),
    dateOfBirth: z.string().trim().max(40).optional(),
    address: z.string().trim().max(400).optional(),
    city: z.string().trim().max(100).optional(),
    state: z.string().trim().max(100).optional(),
    pinCode: z.string().trim().max(15).optional(),
    photoDataUrl: z.string().max(450000).optional(),
  });

  const memberChangePasswordSchema = z.object({
    currentPassword: z.string().min(1, 'Current password is required.').max(200),
    newPassword: z.string().min(6, 'New password must be at least 6 characters.').max(120),
  });

  const resolveMemberFromSession = async (request: Request) => {
    const rawToken = getNgoMemberSessionTokenFromCookie(request);
    if (!rawToken) return null;
    const tokenHash = hashSessionToken(rawToken);
    const { rows } = await database.query(
      `SELECT m.*, u.display_name AS org_display_name
       FROM ngo_member_sessions ms
       JOIN ngo_memberships m ON m.id = ms.member_id
       LEFT JOIN users u ON u.id = m.institute_id
       WHERE ms.token_hash = $1
         AND ms.revoked_at IS NULL
         AND ms.expires_at > now()
       LIMIT 1`,
      [tokenHash],
    );
    if (!rows[0]) return null;
    return { row: rows[0] as Record<string, unknown>, tokenHash };
  };

  router.post('/ngo/:username/member/login', volunteerAuthLimiter, asyncRoute(async (request, response) => {
    const institute = await resolveLiveInstituteBySlug(database, String(request.params.username || ''));
    if (!institute) {
      response.status(404).json({ error: 'Organization website not found.' });
      return;
    }
    const parsed = memberLoginSchema.safeParse(request.body);
    if (!parsed.success) {
      response.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid login credentials.' });
      return;
    }
    const identifier = parsed.data.identifier.trim();
    const password = parsed.data.password;
    const mobileDigits = identifier.replace(/\D/g, '').slice(-10);
    const { rows } = await database.query(
      `SELECT *
       FROM ngo_memberships
       WHERE institute_id = $1
         AND (
           lower(membership_code) = lower($2)
           OR lower(email) = lower($2)
           OR ($3 <> '' AND right(regexp_replace(mobile, '\\D', '', 'g'), 10) = $3)
         )
       ORDER BY created_at DESC
       LIMIT 1`,
      [institute.instituteId, identifier, mobileDigits],
    );
    const row = rows[0] as Record<string, unknown> | undefined;
    if (!row) {
      response.status(401).json({ error: 'Invalid Membership No., Email, Mobile, or Password.' });
      return;
    }
    if (String(row.status) === 'rejected') {
      response.status(403).json({ error: 'This membership application was rejected. Please contact the organization.' });
      return;
    }
    const storedHash = row.password_hash ? String(row.password_hash) : '';
    let passwordOk = false;
    if (storedHash) {
      passwordOk = await bcrypt.compare(password, storedHash);
    } else {
      const fallbackMobile = String(row.mobile || '').replace(/\D/g, '').slice(-10);
      passwordOk = Boolean(fallbackMobile && password.replace(/\D/g, '').slice(-10) === fallbackMobile);
    }
    if (!passwordOk) {
      response.status(401).json({ error: 'Invalid Membership No., Email, Mobile, or Password.' });
      return;
    }
    const token = newSessionToken();
    // Single active session per NGO member account.
    await database.query(
      `UPDATE ngo_member_sessions SET revoked_at = now() WHERE member_id = $1 AND revoked_at IS NULL`,
      [String(row.id)],
    );
    await database.query(
      `INSERT INTO ngo_member_sessions (token_hash, member_id, expires_at) VALUES ($1, $2, $3)`,
      [hashSessionToken(token), String(row.id), new Date(Date.now() + SESSION_TTL_MS)],
    );
    await database.query(
      `UPDATE ngo_memberships SET last_login_at = now(), login_count = login_count + 1, updated_at = now() WHERE id = $1`,
      [String(row.id)],
    );
    setNgoMemberSessionCookie(response, token);
    const orgMeta = await resolveInstituteOrgMeta(institute.instituteId, institute.instituteName);
    response.json({
      member: formatMembershipRow(row, orgMeta),
    });
  }));

  router.post('/ngo/member/logout', asyncRoute(async (request, response) => {
    const rawToken = getNgoMemberSessionTokenFromCookie(request);
    if (rawToken) {
      await database.query('UPDATE ngo_member_sessions SET revoked_at = now() WHERE token_hash = $1', [hashSessionToken(rawToken)]).catch(() => {});
    }
    clearNgoMemberSessionCookie(response);
    response.json({ ok: true });
  }));

  router.get('/ngo/member/me', asyncRoute(async (request, response) => {
    const session = await resolveMemberFromSession(request);
    if (!session) {
      response.status(401).json({ error: 'Please sign in to access your Member Dashboard.' });
      return;
    }
    const orgMeta = await resolveInstituteOrgMeta(String(session.row.institute_id), session.row.org_display_name ? String(session.row.org_display_name) : 'Organization');
    response.json({
      member: formatMembershipRow(session.row, orgMeta),
    });
  }));

  router.patch('/ngo/member/profile', asyncRoute(async (request, response) => {
    const session = await resolveMemberFromSession(request);
    if (!session) {
      response.status(401).json({ error: 'Session expired. Please sign in again.' });
      return;
    }
    const parsed = memberProfileUpdateSchema.safeParse(request.body);
    if (!parsed.success) {
      response.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid profile data.' });
      return;
    }
    const row = session.row;
    const d = parsed.data;
    const existingAppData = (row.application_data && typeof row.application_data === 'object' ? row.application_data : {}) as Record<string, unknown>;
    const nextAppData = {
      ...existingAppData,
      ...(d.fatherName !== undefined ? { fatherName: d.fatherName } : {}),
      ...(d.gender !== undefined ? { gender: d.gender } : {}),
      ...(d.bloodGroup !== undefined ? { bloodGroup: d.bloodGroup } : {}),
      ...(d.occupation !== undefined ? { occupation: d.occupation } : {}),
      ...(d.qualification !== undefined ? { qualification: d.qualification } : {}),
      ...(d.address !== undefined ? { address: d.address } : {}),
      ...(d.city !== undefined ? { city: d.city } : {}),
      ...(d.state !== undefined ? { state: d.state } : {}),
      ...(d.pinCode !== undefined ? { pinCode: d.pinCode } : {}),
      ...(d.dateOfBirth !== undefined ? { dateOfBirth: d.dateOfBirth } : {}),
    };
    const nextPhoto = d.photoDataUrl !== undefined
      ? (d.photoDataUrl && SAFE_RASTER_IMAGE_DATA_URL_RE.test(d.photoDataUrl) ? d.photoDataUrl : null)
      : (row.photo_data_url ? String(row.photo_data_url) : null);

    const { rows } = await database.query(
      `UPDATE ngo_memberships
       SET applicant_name = COALESCE($2, applicant_name),
           mobile = COALESCE($3, mobile),
           email = COALESCE($4, email),
           date_of_birth = COALESCE($5, date_of_birth),
           photo_data_url = $6,
           application_data = $7::jsonb,
           updated_at = now()
       WHERE id = $1
       RETURNING *`,
      [
        String(row.id),
        d.applicantName ?? null,
        d.mobile ?? null,
        d.email ?? null,
        d.dateOfBirth !== undefined ? (d.dateOfBirth || null) : null,
        nextPhoto,
        JSON.stringify(nextAppData),
      ],
    );
    const orgMeta = await resolveInstituteOrgMeta(String(row.institute_id), row.org_display_name ? String(row.org_display_name) : 'Organization');
    response.json({
      member: formatMembershipRow(rows[0] as Record<string, unknown>, orgMeta),
    });
  }));

  router.post('/ngo/member/change-password', volunteerAuthLimiter, asyncRoute(async (request, response) => {
    const session = await resolveMemberFromSession(request);
    if (!session) {
      response.status(401).json({ error: 'Session expired. Please sign in again.' });
      return;
    }
    const parsed = memberChangePasswordSchema.safeParse(request.body);
    if (!parsed.success) {
      response.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid password.' });
      return;
    }
    const row = session.row;
    const storedHash = row.password_hash ? String(row.password_hash) : '';
    let currentOk = false;
    if (storedHash) {
      currentOk = await bcrypt.compare(parsed.data.currentPassword, storedHash);
    } else {
      const fallbackMobile = String(row.mobile || '').replace(/\D/g, '').slice(-10);
      currentOk = Boolean(fallbackMobile && parsed.data.currentPassword.replace(/\D/g, '').slice(-10) === fallbackMobile);
    }
    if (!currentOk) {
      response.status(400).json({ error: 'Current password is incorrect.' });
      return;
    }
    const newHash = await bcrypt.hash(parsed.data.newPassword, 12);
    await database.query(
      'UPDATE ngo_memberships SET password_hash = $2, updated_at = now() WHERE id = $1',
      [String(row.id), newHash],
    );
    // Revoke all other active sessions for this member while keeping current session valid.
    await database.query(
      'UPDATE ngo_member_sessions SET revoked_at = now() WHERE member_id = $1 AND revoked_at IS NULL AND token_hash <> $2',
      [String(row.id), session.tokenHash],
    );
    response.json({ ok: true, message: 'Password updated successfully.' });
  }));

  const memberRenewSchema = z.object({
    category: z.enum(['basic', 'general', 'active', 'silver', 'gold', 'platinum', 'lifetime']).optional(),
    paymentMode: z.string().trim().max(40).optional().default(''),
    utrNumber: z.string().trim().max(60).optional().default(''),
  });

  const applyMemberRenewal = async (existingRow: Record<string, unknown>, payload: z.infer<typeof memberRenewSchema>) => {
    const nextCatId = payload.category || String(existingRow.category || 'general');
    const currentExpires = existingRow.expires_at ? new Date(String(existingRow.expires_at)) : null;
    const baseDate = currentExpires && !Number.isNaN(currentExpires.getTime()) && currentExpires.getTime() > Date.now()
      ? currentExpires
      : new Date();
    const validity = computeMembershipValidity(nextCatId, baseDate);
    const existingAppData = (existingRow.application_data && typeof existingRow.application_data === 'object'
      ? existingRow.application_data
      : {}) as Record<string, unknown>;
    const prevRenewals = Array.isArray(existingAppData.renewals) ? existingAppData.renewals : [];
    const prevUsedRefs = Array.isArray(existingAppData.usedPaymentRefs)
      ? existingAppData.usedPaymentRefs.map((x) => String(x || '').trim()).filter(Boolean)
      : [];
    const existingUtr = existingRow.utr_number ? String(existingRow.utr_number).trim() : '';
    const nextUtr = (payload.utrNumber || '').trim();
    const usedPaymentRefs = Array.from(new Set([
      ...prevUsedRefs,
      ...(existingUtr ? [existingUtr] : []),
      ...(nextUtr ? [nextUtr] : []),
    ]));
    const nextAppData = {
      ...existingAppData,
      paymentMode: payload.paymentMode || existingAppData.paymentMode || (validity.category.feeInr === 0 ? 'Free' : 'UPI / Online'),
      usedPaymentRefs,
      renewals: [
        ...prevRenewals,
        {
          renewedAt: new Date().toISOString(),
          category: validity.category.id,
          feePaise: validity.category.feePaise,
          utrNumber: payload.utrNumber || null,
          newExpiresAt: validity.expiresAtIso,
        },
      ],
    };
    const { rows } = await database.query(
      `UPDATE ngo_memberships
       SET category = $2,
           fee_paise = $3,
           utr_number = COALESCE(NULLIF($4, ''), utr_number),
           expires_at = $5,
           is_lifetime = $6,
           validity_label = $7,
           application_data = $8::jsonb,
           renewal_count = renewal_count + 1,
           last_renewed_at = now(),
           renewal_reminder_sent_at = NULL,
           renewal_reminder_for_expires_at = NULL,
           updated_at = now()
       WHERE id = $1
       RETURNING *`,
      [
        String(existingRow.id),
        validity.category.id,
        validity.category.feePaise,
        payload.utrNumber || '',
        validity.expiresAtIso,
        validity.isLifetime,
        validity.validityLabel,
        JSON.stringify(nextAppData),
      ],
    );
    return rows[0] as Record<string, unknown>;
  };

  // Member Portal: Renew membership (extends validity date from current expiry or today)
  router.post('/ngo/member/renew', donateLimiter, asyncRoute(async (request, response) => {
    const session = await resolveMemberFromSession(request);
    if (!session) {
      response.status(401).json({ error: 'Session expired. Please sign in again.' });
      return;
    }
    const parsed = memberRenewSchema.safeParse(request.body ?? {});
    if (!parsed.success) {
      response.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid renewal request.' });
      return;
    }
    const instituteId = String(session.row.institute_id);
    const orgMeta = await resolveInstituteOrgMeta(
      instituteId,
      session.row.org_display_name ? String(session.row.org_display_name) : 'Organization',
    );
    const nextCatId = parsed.data.category || String(session.row.category || 'general');
    const nextCat = getMembershipCategory(nextCatId);
    const razorpayConfigured = Boolean((process.env.RAZORPAY_KEY_ID || '').trim() && (process.env.RAZORPAY_KEY_SECRET || '').trim());
    if (razorpayConfigured && isRazorpayAllowedForSlug(orgMeta.siteSlug || '') && nextCat.feePaise > 0) {
      const paymentRef = (parsed.data.utrNumber || '').trim();
      if (!paymentRef) {
        response.status(400).json({ error: `Please complete the ₹${nextCat.feeInr.toLocaleString('en-IN')} Razorpay renewal payment before submitting.` });
        return;
      }
      const verifiedPay = await database.query(
        `SELECT id, amount_paise FROM ngo_donations
         WHERE institute_id = $1 AND razorpay_payment_id = $2 AND status = 'verified'
         LIMIT 1`,
        [instituteId, paymentRef],
      );
      const payRow = verifiedPay.rows[0] as { id: string; amount_paise: string | number } | undefined;
      if (!payRow || Number(payRow.amount_paise) < nextCat.feePaise) {
        response.status(400).json({ error: `Verified Razorpay payment of at least ₹${nextCat.feeInr.toLocaleString('en-IN')} is required for ${nextCat.label} renewal.` });
        return;
      }
      if (await isRazorpayPaymentAlreadyConsumed(database, instituteId, paymentRef)) {
        response.status(409).json({ error: 'This Razorpay payment has already been used for another application or membership.' });
        return;
      }
    }
    const updatedRow = await applyMemberRenewal(session.row, parsed.data);
    response.json({
      member: formatMembershipRow(updatedRow, orgMeta),
      message: 'Membership renewed! Your certificate and ID card validity has been extended.',
    });
  }));

  // NGO Admin: Renew a member's certificate validity
  router.post('/ngo/admin/memberships/:id/renew', ...adminGuard, asyncRoute(async (request, response) => {
    const instituteId = (request as AuthenticatedRequest).user!.id;
    const membershipId = String(request.params.id || '');
    if (!UUID_RE.test(membershipId)) {
      response.status(400).json({ error: 'Invalid membership ID.' });
      return;
    }
    const parsed = memberRenewSchema.safeParse(request.body ?? {});
    if (!parsed.success) {
      response.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid renewal request.' });
      return;
    }
    const existing = await database.query(
      'SELECT * FROM ngo_memberships WHERE id = $1 AND institute_id = $2 LIMIT 1',
      [membershipId, instituteId],
    );
    if (!existing.rows[0]) {
      response.status(404).json({ error: 'Membership not found.' });
      return;
    }
    const updatedRow = await applyMemberRenewal(existing.rows[0] as Record<string, unknown>, parsed.data);
    const orgMeta = await resolveInstituteOrgMeta(instituteId);
    response.json({
      member: formatMembershipRow(updatedRow, orgMeta),
      message: 'Membership validity extended successfully.',
    });
  }));

  // =========================================================================
  // 8. NGO LIVE MEET (Strictly Institute-Created & Host-Activated Sessions)
  // =========================================================================

  const LIVE_MEET_DB_ROLES = ['member', 'volunteer', 'employee', 'trainee', 'interviewer', 'candidate'] as const;
  type LiveMeetDbRole = (typeof LIVE_MEET_DB_ROLES)[number];

  const normalizeLiveMeetRole = (role: string): LiveMeetDbRole => {
    const clean = role.trim().toLowerCase();
    if (clean === 'internship') return 'trainee';
    if ((LIVE_MEET_DB_ROLES as readonly string[]).includes(clean)) {
      return clean as LiveMeetDbRole;
    }
    return 'candidate';
  };

  const liveMeetRoleInputSchema = z.enum(['member', 'volunteer', 'employee', 'trainee', 'internship', 'interviewer', 'candidate']);

  const liveMeetCreateSchema = z.object({
    title: z.string().trim().min(3, 'Meeting title must be at least 3 characters.').max(200),
    description: z.string().trim().max(1000).optional().default(''),
    hostName: z.string().trim().max(160).optional().default(''),
    allowedRoles: z.array(liveMeetRoleInputSchema).min(1, 'Select at least one allowed role.').optional(),
    passcode: z.string().trim().max(40).optional().default(''),
    requireVerifiedId: z.boolean().optional().default(false),
    scheduledAt: z.string().trim().max(60).optional().nullable(),
    startNow: z.boolean().optional().default(false),
  }).strict();

  const liveMeetStatusSchema = z.object({
    status: z.enum(['scheduled', 'live', 'ended', 'cancelled']),
  }).strict();

  const liveMeetJoinSchema = z.object({
    roomCode: z.string().trim().min(4, 'Room code is required.').max(40),
    role: liveMeetRoleInputSchema,
    participantId: z.string().trim().min(2, 'Participant ID is required.').max(80),
    participantName: z.string().trim().max(160).optional().default(''),
    passcode: z.string().trim().max(40).optional().default(''),
  }).strict();

  const liveMeetHostLoginSchema = z.object({
    identifier: z.string().trim().min(2, 'Enter your Organization Login ID, Registration No., or Email.').max(254),
    password: z.string().min(1, 'Password is required.').max(200),
  }).strict();

  // signNgoLiveHostToken & verifyNgoLiveHostToken are exported at module scope above.

  const formatPublicLiveMeet = (row: Record<string, unknown>) => ({
    id: String(row.id),
    roomCode: String(row.room_code),
    title: String(row.title),
    description: String(row.description || ''),
    hostName: String(row.host_name || ''),
    allowedRoles: Array.isArray(row.allowed_roles) ? row.allowed_roles.map(String) : [...LIVE_MEET_DB_ROLES],
    requiresPasscode: Boolean(String(row.passcode || '').trim().length > 0),
    requireVerifiedId: Boolean(row.require_verified_id),
    status: String(row.status),
    scheduledAt: row.scheduled_at ? new Date(String(row.scheduled_at)).toISOString() : null,
    startedAt: row.started_at ? new Date(String(row.started_at)).toISOString() : null,
    endedAt: row.ended_at ? new Date(String(row.ended_at)).toISOString() : null,
    attendeeCount: Number(row.attendees_count ?? row.attendee_count ?? 0),
    createdAt: row.created_at ? new Date(String(row.created_at)).toISOString() : null,
  });

  const formatAdminLiveMeet = (row: Record<string, unknown>) => ({
    ...formatPublicLiveMeet(row),
    passcode: String(row.passcode || ''),
  });

  const verifyNgoLiveMeetParticipant = async (
    instituteId: string,
    role: LiveMeetDbRole,
    participantId: string,
  ): Promise<{ verified: boolean; resolvedName: string | null; photoUrl: string | null }> => {
    const cleanId = participantId.trim();
    if (!cleanId) return { verified: false, resolvedName: null, photoUrl: null };
    if (role === 'member') {
      const { rows } = await database.query(
        `SELECT applicant_name, photo_data_url
         FROM ngo_memberships
         WHERE institute_id = $1 AND lower(membership_code) = lower($2) AND status = 'approved'
         LIMIT 1`,
        [instituteId, cleanId],
      );
      if (rows[0]) {
        return {
          verified: true,
          resolvedName: String(rows[0].applicant_name || ''),
          photoUrl: rows[0].photo_data_url ? String(rows[0].photo_data_url) : null,
        };
      }
      return { verified: false, resolvedName: null, photoUrl: null };
    }
    if (role === 'volunteer') {
      const { rows } = await database.query(
        `SELECT u.display_name
         FROM volunteer_profiles vp
         JOIN users u ON u.id = vp.user_id
         WHERE vp.institute_id = $1
           AND (lower(vp.volunteer_code) = lower($2) OR lower(u.login_id) = lower($2))
         LIMIT 1`,
        [instituteId, cleanId],
      );
      if (rows[0]) {
        return { verified: true, resolvedName: String(rows[0].display_name || ''), photoUrl: null };
      }
      return { verified: false, resolvedName: null, photoUrl: null };
    }
    if (role === 'employee' || role === 'interviewer') {
      const { rows } = await database.query(
        `SELECT full_name
         FROM ngo_staff_members
         WHERE institute_id = $1
           AND status = 'active'
           AND (lower(staff_code) = lower($2) OR lower(username) = lower($2))
         LIMIT 1`,
        [instituteId, cleanId],
      );
      if (rows[0]) {
        return { verified: true, resolvedName: String(rows[0].full_name || ''), photoUrl: null };
      }
      return { verified: false, resolvedName: null, photoUrl: null };
    }
    // candidate or trainee
    const stuRes = await database.query(
      `SELECT u.display_name
       FROM student_profiles sp
       JOIN users u ON u.id = sp.user_id
       WHERE (sp.institute_id = $1 OR sp.institute_id IS NULL)
         AND (lower(sp.student_code) = lower($2) OR lower(u.login_id) = lower($2))
       LIMIT 1`,
      [instituteId, cleanId],
    );
    if (stuRes.rows[0]) {
      return { verified: true, resolvedName: String(stuRes.rows[0].display_name || ''), photoUrl: null };
    }
    const appRes = await database.query(
      `SELECT applicant_name
       FROM ngo_program_applications
       WHERE institute_id = $1 AND lower(application_code) = lower($2)
       LIMIT 1`,
      [instituteId, cleanId],
    );
    if (appRes.rows[0]) {
      return { verified: true, resolvedName: String(appRes.rows[0].applicant_name || ''), photoUrl: null };
    }
    return { verified: false, resolvedName: null, photoUrl: null };
  };

  const createLiveMeetingRecord = async (
    instituteId: string,
    createdBy: string | null,
    input: z.infer<typeof liveMeetCreateSchema>,
    fallbackHostName: string,
  ) => {
    const id = randomUUID();
    const roomCode = generateUniqueCode('MEET');
    const normalizedRoles = Array.from(
      new Set((input.allowedRoles ?? [...LIVE_MEET_DB_ROLES]).map(normalizeLiveMeetRole)),
    );
    const status = input.startNow ? 'live' : 'scheduled';
    const scheduledAtIso = input.scheduledAt && !Number.isNaN(Date.parse(input.scheduledAt))
      ? new Date(input.scheduledAt).toISOString()
      : null;
    const hostName = input.hostName.trim() || fallbackHostName || 'Organization Host';
    const { rows } = await database.query(
      `INSERT INTO ngo_live_meetings (
         id, institute_id, room_code, title, description, host_name,
         allowed_roles, passcode, require_verified_id, status,
         scheduled_at, started_at, created_by
       )
       VALUES ($1, $2, $3, $4, $5, $6, $7::text[], $8, $9, $10, $11, CASE WHEN $10 = 'live' THEN now() ELSE NULL END, $12)
       RETURNING *, 0::int AS attendees_count`,
      [
        id,
        instituteId,
        roomCode,
        input.title,
        input.description,
        hostName,
        normalizedRoles,
        input.passcode,
        input.requireVerifiedId,
        status,
        scheduledAtIso,
        createdBy,
      ],
    );
    return rows[0] as Record<string, unknown>;
  };

  const updateLiveMeetingStatusRecord = async (
    instituteId: string,
    meetingId: string,
    nextStatus: 'scheduled' | 'live' | 'ended' | 'cancelled',
  ) => {
    const { rows } = await database.query(
      `UPDATE ngo_live_meetings
       SET status = $3,
           started_at = CASE WHEN $3 = 'live' THEN COALESCE(started_at, now()) ELSE started_at END,
           ended_at = CASE WHEN $3 IN ('ended', 'cancelled') THEN now() WHEN $3 = 'live' THEN NULL ELSE ended_at END,
           updated_at = now()
       WHERE id = $1 AND institute_id = $2
       RETURNING *, (SELECT COUNT(*)::int FROM ngo_live_meeting_attendees a WHERE a.meeting_id = ngo_live_meetings.id) AS attendees_count`,
      [meetingId, instituteId, nextStatus],
    );
    return rows[0] as Record<string, unknown> | undefined;
  };

  // --- Institute Admin Live Meet Endpoints ---
  router.get('/ngo/admin/live-meets', ...adminGuard, asyncRoute(async (request, response) => {
    const instituteId = (request as AuthenticatedRequest).user!.id;
    const { rows } = await database.query(
      `SELECT m.*,
              (SELECT COUNT(*)::int FROM ngo_live_meeting_attendees a WHERE a.meeting_id = m.id) AS attendees_count
       FROM ngo_live_meetings m
       WHERE m.institute_id = $1
       ORDER BY CASE m.status WHEN 'live' THEN 0 WHEN 'scheduled' THEN 1 WHEN 'ended' THEN 2 ELSE 3 END,
                COALESCE(m.started_at, m.scheduled_at, m.created_at) DESC
       LIMIT 100`,
      [instituteId],
    );
    response.set('Cache-Control', 'no-store').json({
      meetings: rows.map((r) => formatAdminLiveMeet(r as Record<string, unknown>)),
    });
  }));

  router.post('/ngo/admin/live-meets', ...adminGuard, asyncRoute(async (request, response) => {
    const authUser = (request as AuthenticatedRequest).user!;
    const parsed = liveMeetCreateSchema.safeParse(request.body ?? {});
    if (!parsed.success) {
      response.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid Live Meet details.' });
      return;
    }
    const row = await createLiveMeetingRecord(authUser.id, authUser.id, parsed.data, authUser.name || 'Organization Host');
    await recordAuditEvent(database as Parameters<typeof recordAuditEvent>[0], {
      actor: auditActor(request),
      action: 'ngo_live_meet.created',
      organizationId: authUser.id,
      resourceId: String(row.id),
      metadata: { room_code: String(row.room_code), status: String(row.status) },
    }).catch(() => undefined);
    response.status(201).json({
      meeting: formatAdminLiveMeet(row),
      message: parsed.data.startNow
        ? `Live Meet started! Room Code: ${String(row.room_code)}`
        : `Live Meet scheduled! Room Code: ${String(row.room_code)}`,
    });
  }));

  router.patch('/ngo/admin/live-meets/:id/status', ...adminGuard, asyncRoute(async (request, response) => {
    const instituteId = (request as AuthenticatedRequest).user!.id;
    const meetingId = String(request.params.id || '');
    if (!UUID_RE.test(meetingId)) {
      response.status(400).json({ error: 'Invalid Live Meet ID.' });
      return;
    }
    const parsed = liveMeetStatusSchema.safeParse(request.body ?? {});
    if (!parsed.success) {
      response.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid status.' });
      return;
    }
    const updated = await updateLiveMeetingStatusRecord(instituteId, meetingId, parsed.data.status);
    if (!updated) {
      response.status(404).json({ error: 'Live Meet not found.' });
      return;
    }
    await recordAuditEvent(database as Parameters<typeof recordAuditEvent>[0], {
      actor: auditActor(request),
      action: 'ngo_live_meet.status_changed',
      organizationId: instituteId,
      resourceId: meetingId,
      metadata: { room_code: String(updated.room_code), status: parsed.data.status },
    }).catch(() => undefined);
    response.json({ meeting: formatAdminLiveMeet(updated) });
  }));

  router.get('/ngo/admin/live-meets/:id/attendees', ...adminGuard, asyncRoute(async (request, response) => {
    const instituteId = (request as AuthenticatedRequest).user!.id;
    const meetingId = String(request.params.id || '');
    if (!UUID_RE.test(meetingId)) {
      response.status(400).json({ error: 'Invalid Live Meet ID.' });
      return;
    }
    const check = await database.query(
      'SELECT id, room_code, title, status FROM ngo_live_meetings WHERE id = $1 AND institute_id = $2 LIMIT 1',
      [meetingId, instituteId],
    );
    if (!check.rows[0]) {
      response.status(404).json({ error: 'Live Meet not found.' });
      return;
    }
    const { rows } = await database.query(
      `SELECT id, participant_name, participant_id, role, is_verified, joined_at, left_at
       FROM ngo_live_meeting_attendees
       WHERE meeting_id = $1 AND institute_id = $2
       ORDER BY joined_at DESC
       LIMIT 300`,
      [meetingId, instituteId],
    );
    response.set('Cache-Control', 'no-store').json({
      attendees: rows.map((r) => ({
        id: String(r.id),
        participantName: String(r.participant_name),
        participantId: String(r.participant_id),
        role: String(r.role),
        isVerified: Boolean(r.is_verified),
        joinedAt: r.joined_at ? new Date(String(r.joined_at)).toISOString() : null,
        leftAt: r.left_at ? new Date(String(r.left_at)).toISOString() : null,
      })),
    });
  }));

  // --- Public NGO Website Live Meet Endpoints ---
  router.get('/ngo/:username/live-meets', asyncRoute(async (request, response) => {
    const institute = await resolveLiveInstituteBySlug(database, String(request.params.username || ''));
    if (!institute) {
      response.status(404).json({ error: 'Organization website not found.' });
      return;
    }
    const { rows } = await database.query(
      `SELECT m.id, m.room_code, m.title, m.description, m.host_name, m.allowed_roles,
              m.passcode, m.require_verified_id, m.status, m.scheduled_at, m.started_at, m.ended_at, m.created_at,
              (SELECT COUNT(*)::int FROM ngo_live_meeting_attendees a WHERE a.meeting_id = m.id) AS attendees_count
       FROM ngo_live_meetings m
       WHERE m.institute_id = $1 AND m.status IN ('live', 'scheduled')
       ORDER BY CASE m.status WHEN 'live' THEN 0 ELSE 1 END,
                COALESCE(m.started_at, m.scheduled_at, m.created_at) ASC
       LIMIT 30`,
      [institute.instituteId],
    );
    response.set('Cache-Control', 'no-store').json({
      meetings: rows.map((r) => formatPublicLiveMeet(r as Record<string, unknown>)),
    });
  }));

  router.get('/ngo/:username/live-meets/:roomCode/status', asyncRoute(async (request, response) => {
    const institute = await resolveLiveInstituteBySlug(database, String(request.params.username || ''));
    if (!institute) {
      response.status(404).json({ error: 'Organization website not found.' });
      return;
    }
    const roomCode = String(request.params.roomCode || '').trim();
    if (!roomCode || roomCode.length > 40) {
      response.status(400).json({ error: 'Invalid room code.' });
      return;
    }
    const { rows } = await database.query(
      `SELECT m.id, m.room_code, m.title, m.host_name, m.status, m.started_at, m.ended_at,
              (SELECT COUNT(*)::int FROM ngo_live_meeting_attendees a WHERE a.meeting_id = m.id) AS attendees_count
       FROM ngo_live_meetings m
       WHERE m.institute_id = $1 AND lower(m.room_code) = lower($2)
       LIMIT 1`,
      [institute.instituteId, roomCode],
    );
    if (!rows[0]) {
      response.status(404).json({ error: 'Live Meet room not found.' });
      return;
    }
    const r = rows[0];
    response.set('Cache-Control', 'no-store').json({
      status: String(r.status),
      roomCode: String(r.room_code),
      title: String(r.title),
      hostName: String(r.host_name || ''),
      attendeeCount: Number(r.attendees_count ?? 0),
      startedAt: r.started_at ? new Date(String(r.started_at)).toISOString() : null,
      endedAt: r.ended_at ? new Date(String(r.ended_at)).toISOString() : null,
    });
  }));

  router.post('/ngo/:username/live-meets/join', volunteerAuthLimiter, asyncRoute(async (request, response) => {
    const institute = await resolveLiveInstituteBySlug(database, String(request.params.username || ''));
    if (!institute) {
      response.status(404).json({ error: 'Organization website not found.' });
      return;
    }
    const parsed = liveMeetJoinSchema.safeParse(request.body ?? {});
    if (!parsed.success) {
      response.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid join details.' });
      return;
    }
    const d = parsed.data;
    const normalizedRole = normalizeLiveMeetRole(d.role);

    const { rows } = await database.query(
      `SELECT m.*,
              (SELECT COUNT(*)::int FROM ngo_live_meeting_attendees a WHERE a.meeting_id = m.id) AS attendees_count
       FROM ngo_live_meetings m
       WHERE m.institute_id = $1 AND lower(m.room_code) = lower($2)
       LIMIT 1`,
      [institute.instituteId, d.roomCode],
    );
    const meeting = rows[0] as Record<string, unknown> | undefined;
    if (!meeting) {
      response.status(404).json({
        error: 'No Live Meet exists with this Room Code. Please wait for the organization to create and start a Live Meet.',
      });
      return;
    }

    const status = String(meeting.status);
    if (status === 'scheduled') {
      response.status(403).json({
        error: 'This meeting is scheduled but has NOT been started by the host yet. Please wait until the host clicks Go Live.',
      });
      return;
    }
    if (status === 'ended') {
      response.status(410).json({ error: 'This Live Meet has already ended.' });
      return;
    }
    if (status === 'cancelled') {
      response.status(410).json({ error: 'This Live Meet was cancelled by the organization.' });
      return;
    }
    if (status !== 'live') {
      response.status(403).json({ error: 'This Live Meet is not currently active.' });
      return;
    }

    const allowedRoles = Array.isArray(meeting.allowed_roles)
      ? meeting.allowed_roles.map((r) => normalizeLiveMeetRole(String(r)))
      : [...LIVE_MEET_DB_ROLES];
    if (!allowedRoles.includes(normalizedRole)) {
      response.status(403).json({
        error: `This Live Meet is not open for "${normalizedRole}" role. Allowed roles: ${allowedRoles.join(', ')}.`,
      });
      return;
    }

    const expectedPasscode = String(meeting.passcode || '').trim();
    if (expectedPasscode) {
      const actualBuf = Buffer.from(d.passcode.trim(), 'utf8');
      const expectedBuf = Buffer.from(expectedPasscode, 'utf8');
      if (actualBuf.length !== expectedBuf.length || !timingSafeEqual(actualBuf, expectedBuf)) {
        response.status(403).json({ error: 'Incorrect meeting passcode. Please check with the organization host.' });
        return;
      }
    }

    const verification = await verifyNgoLiveMeetParticipant(institute.instituteId, normalizedRole, d.participantId);
    if (Boolean(meeting.require_verified_id) && !verification.verified) {
      response.status(403).json({
        error: `Verified ${normalizedRole} ID is required for this Live Meet. "${d.participantId}" was not found in ${institute.instituteName}'s registered records.`,
      });
      return;
    }

    const finalName = (verification.resolvedName || d.participantName.trim() || `${normalizedRole.toUpperCase()} (${d.participantId.toUpperCase()})`).slice(0, 160);
    const attendeeId = randomUUID();
    await database.query(
      `INSERT INTO ngo_live_meeting_attendees (
         id, meeting_id, institute_id, participant_name, participant_id, role, is_verified
       )
       VALUES ($1, $2, $3, $4, $5, $6, $7)`,
      [
        attendeeId,
        String(meeting.id),
        institute.instituteId,
        finalName,
        d.participantId.trim().toUpperCase(),
        normalizedRole,
        verification.verified,
      ],
    );

    const attendeesRes = await database.query(
      `SELECT id, participant_name, participant_id, role, is_verified, joined_at
       FROM ngo_live_meeting_attendees
       WHERE meeting_id = $1 AND institute_id = $2
       ORDER BY joined_at DESC
       LIMIT 100`,
      [String(meeting.id), institute.instituteId],
    );

    response.status(201).json({
      meeting: {
        ...formatPublicLiveMeet(meeting),
        attendeeCount: Number(meeting.attendees_count ?? 0) + 1,
      },
      participant: {
        attendeeId,
        name: finalName,
        participantId: d.participantId.trim().toUpperCase(),
        role: normalizedRole,
        isVerified: verification.verified,
        photoUrl: verification.photoUrl,
      },
      attendees: attendeesRes.rows.map((a) => ({
        id: String(a.id),
        name: String(a.participant_name),
        participantId: String(a.participant_id),
        role: String(a.role),
        isVerified: Boolean(a.is_verified),
        joinedAt: a.joined_at ? new Date(String(a.joined_at)).toISOString() : null,
      })),
    });
  }));

  router.post('/ngo/:username/live-meets/host-login', volunteerAuthLimiter, asyncRoute(async (request, response) => {
    const institute = await resolveLiveInstituteBySlug(database, String(request.params.username || ''));
    if (!institute) {
      response.status(404).json({ error: 'Organization website not found.' });
      return;
    }
    const parsed = liveMeetHostLoginSchema.safeParse(request.body ?? {});
    if (!parsed.success) {
      response.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Enter your Organization credentials.' });
      return;
    }
    const { identifier, password } = parsed.data;
    const { rows } = await database.query(
      `SELECT u.id, u.login_id, u.display_name, u.password_hash, u.registration_number, u.contact_email,
              p.head_name, p.head_designation
       FROM users u
       LEFT JOIN institute_identity_profiles p ON p.institute_id = u.id
       WHERE u.id = $1
         AND u.role = 'center'
         AND u.account_status = 'approved'
         AND (
           lower(u.login_id) = lower($2)
           OR lower(COALESCE(u.contact_email, '')) = lower($2)
           OR lower(COALESCE(u.registration_number, '')) = lower($2)
         )
       LIMIT 1`,
      [institute.instituteId, identifier],
    );
    const user = rows[0];
    if (!user || !(await bcrypt.compare(password, String(user.password_hash)))) {
      response.status(401).json({
        error: 'Invalid Organization Login ID / Registration No. or Password. Use your actual Institute / NGO dashboard credentials.',
      });
      return;
    }

    const hostName = String(user.head_name || user.display_name || institute.instituteName);
    const hostDesignation = String(user.head_designation || 'Director');
    const hostToken = signNgoLiveHostToken({
      instituteId: institute.instituteId,
      loginId: String(user.login_id),
      name: hostName,
    });

    const meetingsRes = await database.query(
      `SELECT m.*,
              (SELECT COUNT(*)::int FROM ngo_live_meeting_attendees a WHERE a.meeting_id = m.id) AS attendees_count
       FROM ngo_live_meetings m
       WHERE m.institute_id = $1
       ORDER BY CASE m.status WHEN 'live' THEN 0 WHEN 'scheduled' THEN 1 WHEN 'ended' THEN 2 ELSE 3 END,
                COALESCE(m.started_at, m.scheduled_at, m.created_at) DESC
       LIMIT 50`,
      [institute.instituteId],
    );

    response.set('Cache-Control', 'no-store').json({
      hostToken,
      host: {
        name: hostName,
        designation: hostDesignation,
        loginId: String(user.login_id),
        registrationNumber: String(user.registration_number || ''),
      },
      meetings: meetingsRes.rows.map((r) => formatAdminLiveMeet(r as Record<string, unknown>)),
    });
  }));

  router.post('/ngo/:username/live-meets/host-create', volunteerAuthLimiter, asyncRoute(async (request, response) => {
    const institute = await resolveLiveInstituteBySlug(database, String(request.params.username || ''));
    if (!institute) {
      response.status(404).json({ error: 'Organization website not found.' });
      return;
    }
    const tokenHeader = String(request.headers['x-live-meet-host-token'] || '');
    const host = verifyNgoLiveHostToken(tokenHeader, institute.instituteId);
    if (!host) {
      response.status(401).json({ error: 'Host session expired or invalid. Please sign in again as Organization Host.' });
      return;
    }
    const parsed = liveMeetCreateSchema.safeParse(request.body ?? {});
    if (!parsed.success) {
      response.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid Live Meet details.' });
      return;
    }
    const row = await createLiveMeetingRecord(institute.instituteId, institute.instituteId, parsed.data, host.name);
    response.status(201).json({
      meeting: formatAdminLiveMeet(row),
    });
  }));

  router.patch('/ngo/:username/live-meets/:id/host-status', volunteerAuthLimiter, asyncRoute(async (request, response) => {
    const institute = await resolveLiveInstituteBySlug(database, String(request.params.username || ''));
    if (!institute) {
      response.status(404).json({ error: 'Organization website not found.' });
      return;
    }
    const tokenHeader = String(request.headers['x-live-meet-host-token'] || '');
    const host = verifyNgoLiveHostToken(tokenHeader, institute.instituteId);
    if (!host) {
      response.status(401).json({ error: 'Host session expired or invalid. Please sign in again as Organization Host.' });
      return;
    }
    const meetingId = String(request.params.id || '');
    if (!UUID_RE.test(meetingId)) {
      response.status(400).json({ error: 'Invalid Live Meet ID.' });
      return;
    }
    const parsed = liveMeetStatusSchema.safeParse(request.body ?? {});
    if (!parsed.success) {
      response.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid status.' });
      return;
    }
    const updated = await updateLiveMeetingStatusRecord(institute.instituteId, meetingId, parsed.data.status);
    if (!updated) {
      response.status(404).json({ error: 'Live Meet not found.' });
      return;
    }
    response.json({ meeting: formatAdminLiveMeet(updated) });
  }));

  // =========================================================================
  // 9. 80G Donation Verification, Verified Donors Wall & Crowdfunding Engine
  // =========================================================================
  const campaignPillarValues = [
    'Education Support',
    'Health & Nutrition',
    'Women Empowerment',
    'Livelihood & Skills',
    'Community Development',
  ] as const;

  const campaignCreateSchema = z.object({
    title: z.string().trim().min(3, 'Campaign title is required.').max(200),
    pillar: z.enum(campaignPillarValues).default('Education Support'),
    summary: z.string().trim().max(400).optional().default(''),
    story: z.string().trim().max(4000).optional().default(''),
    imageUrl: safeUrlSchema.optional().default(''),
    goalInr: z.coerce.number().finite().min(1000, 'Minimum campaign goal is ₹1,000.').max(50000000, 'Maximum campaign goal is ₹5,00,00,000.'),
    suggestedAmountInr: z.coerce.number().int().min(10).max(500000).optional().default(1000),
    beneficiaryInfo: z.string().trim().max(240).optional().default(''),
    endDate: z.union([z.literal(''), z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD for end date.')]).optional().default(''),
    isFeatured: z.boolean().optional().default(false),
  }).strict();

  const campaignUpdateSchema = z.object({
    title: z.string().trim().min(3).max(200).optional(),
    pillar: z.enum(campaignPillarValues).optional(),
    summary: z.string().trim().max(400).optional(),
    story: z.string().trim().max(4000).optional(),
    imageUrl: safeUrlSchema.optional(),
    goalInr: z.coerce.number().finite().min(1000).max(50000000).optional(),
    suggestedAmountInr: z.coerce.number().int().min(10).max(500000).optional(),
    beneficiaryInfo: z.string().trim().max(240).optional(),
    endDate: z.union([z.literal(''), z.string().regex(/^\d{4}-\d{2}-\d{2}$/)]).optional(),
    status: z.enum(['active', 'paused', 'completed', 'archived']).optional(),
    isFeatured: z.boolean().optional(),
  }).strict();

  function formatCampaignRow(row: Record<string, unknown>) {
    const goalPaise = Number(row.goal_paise ?? 0);
    const raisedPaise = Number(row.raised_paise ?? 0);
    const percent = goalPaise > 0 ? Math.min(100, Math.round((raisedPaise / goalPaise) * 100)) : 0;
    const endDateRaw = row.end_date ? String(row.end_date).slice(0, 10) : null;
    let daysLeft = 30;
    if (endDateRaw) {
      const diffMs = new Date(`${endDateRaw}T23:59:59Z`).getTime() - Date.now();
      daysLeft = Math.max(0, Math.ceil(diffMs / 86_400_000));
    }
    return {
      id: String(row.id),
      campaignCode: String(row.campaign_code),
      title: String(row.title),
      pillar: String(row.pillar),
      summary: String(row.summary || ''),
      story: String(row.story || ''),
      imageUrl: String(row.image_url || ''),
      goalPaise,
      raisedPaise,
      goalInr: Math.round(goalPaise / 100),
      raisedInr: Math.round(raisedPaise / 100),
      percent,
      supportersCount: Number(row.supporters_count ?? 0),
      suggestedAmountInr: Number(row.suggested_amount_inr ?? 1000),
      beneficiaryInfo: String(row.beneficiary_info || ''),
      endDate: endDateRaw,
      daysLeft,
      status: String(row.status),
      isFeatured: Boolean(row.is_featured),
      createdAt: row.created_at ? new Date(String(row.created_at)).toISOString() : null,
      updatedAt: row.updated_at ? new Date(String(row.updated_at)).toISOString() : null,
    };
  }

  async function findDonationForPublicVerification(
    instituteId: string,
    rawInput: string,
  ): Promise<{ row: Record<string, unknown> } | { status: number; error: string }> {
    const normalized = rawInput.trim().replace(/\s+/g, '').toUpperCase();
    if (!normalized || normalized.length < 6 || normalized.length > 64) {
      return {
        status: 400,
        error: 'Enter a valid Donation Receipt Code (e.g. DON-2026-XXXXXX), UPI UTR, or Razorpay Payment ID.',
      };
    }
    const strippedPrefix = normalized.replace(/^(?:NGO-DON-|RZP-)/, '');
    const compact = strippedPrefix.replace(/[^A-Z0-9]/g, '');
    const { rows } = await database.query(
      `SELECT id, donation_code, donor_name, donor_email, donor_mobile, purpose, amount_paise, utr_number,
              payment_gateway, razorpay_order_id, razorpay_payment_id, status,
              donor_pan, donor_address, donor_type, want_80g, campaign_id, verified_at, created_at
       FROM ngo_donations
       WHERE institute_id = $1
         AND (
           upper(donation_code) = $2
           OR upper(donation_code) = $3
           OR regexp_replace(upper(donation_code), '[^A-Z0-9]', '', 'g') = $4
           OR upper(utr_number) = $2
           OR upper(utr_number) = $3
           OR regexp_replace(upper(utr_number), '[^A-Z0-9]', '', 'g') = $4
           OR upper(COALESCE(razorpay_payment_id, '')) = $2
           OR upper(COALESCE(razorpay_payment_id, '')) = $3
           OR upper(COALESCE(razorpay_order_id, '')) = $2
           OR upper(COALESCE(razorpay_order_id, '')) = $3
           OR upper(id) = $2
         )
       ORDER BY (status = 'verified') DESC, created_at DESC
       LIMIT 1`,
      [instituteId, normalized, strippedPrefix, compact],
    );
    const row = rows[0];
    if (row) {
      const st = String(row.status || '');
      if (st === 'rejected') {
        return {
          status: 404,
          error: 'This donation was marked as rejected during verification. Please contact the organization.',
        };
      }
      const isRazorpay = String(row.payment_gateway || '') === 'razorpay';
      const hasRazorpayPayment = Boolean(String(row.razorpay_payment_id || '').trim());
      if (isRazorpay && st === 'pending_verification' && !hasRazorpayPayment) {
        return {
          status: 404,
          error: 'This online payment order was not completed. If money was deducted, please contact the organization with your Payment ID.',
        };
      }
      return { row };
    }
    // Fallback: check legacy verified donations stored only in institute_wallet_entries (NGO-DON-<UTR>)
    const legacyRef = `NGO-DON-${strippedPrefix}`;
    const legacyRes = await database.query(
      `SELECT id, amount_paise, description, payment_reference, created_at
       FROM institute_wallet_entries
       WHERE institute_id = $1
         AND entry_type = 'credit'
         AND (
           upper(COALESCE(payment_reference, '')) = $2
           OR upper(COALESCE(payment_reference, '')) = $3
         )
       ORDER BY created_at DESC
       LIMIT 1`,
      [instituteId, normalized, legacyRef],
    ).catch(() => ({ rows: [] as Record<string, unknown>[] }));
    const legacy = legacyRes.rows[0];
    if (legacy) {
      const refStr = String(legacy.payment_reference || legacyRef);
      const utrVal = refStr.replace(/^NGO-DON-/i, '') || strippedPrefix;
      const desc = String(legacy.description || '');
      const byMatch = /by\s+([^—(]+)/i.exec(desc);
      return {
        row: {
          id: String(legacy.id),
          donation_code: refStr,
          donor_name: byMatch ? byMatch[1].trim() : 'Verified Donor',
          donor_email: '',
          donor_mobile: '',
          purpose: 'General Donation',
          amount_paise: Number(legacy.amount_paise || 0),
          utr_number: utrVal,
          payment_gateway: 'upi_qr',
          razorpay_payment_id: null,
          status: 'verified',
          donor_pan: '',
          donor_address: '',
          donor_type: 'Individual',
          want_80g: true,
          verified_at: legacy.created_at,
          created_at: legacy.created_at,
        },
      };
    }
    return {
      status: 404,
      error: 'No donation receipt found for this Receipt Code, UTR, or Payment ID.',
    };
  }

  // Public 80G Donation Receipt Verification (by Receipt Code DON-..., UPI UTR, or Razorpay Payment/Order ID)
  router.get('/ngo/:username/donations/verify', asyncRoute(async (request, response) => {
    const institute = await resolveLiveInstituteBySlug(database, String(request.params.username || ''));
    if (!institute) {
      response.status(404).json({ error: 'Organization website not found.' });
      return;
    }
    const lookup = await findDonationForPublicVerification(
      institute.instituteId,
      String(request.query.code || request.query.utr || request.query.id || ''),
    );
    if ('error' in lookup) {
      response.status(lookup.status).json({ error: lookup.error });
      return;
    }
    const { row } = lookup;
    const orgMeta = await resolveInstituteOrgMeta(institute.instituteId, institute.instituteName).catch(() => null);
    const isAnonymous = String(row.donor_type) === 'Anonymous Donation';
    const rawPan = String(row.donor_pan || '');
    const maskedPan = isAnonymous ? '' : (rawPan.length >= 6 ? `${rawPan.slice(0, 2)}****${rawPan.slice(-4)}` : rawPan);
    response.set('Cache-Control', 'no-store').json({
      receipt: {
        id: String(row.id),
        referenceNumber: String(row.donation_code),
        utrNumber: String(row.razorpay_payment_id || row.utr_number || ''),
        donorName: isAnonymous ? 'Well-Wisher (Anonymous)' : String(row.donor_name),
        donorPanMasked: maskedPan,
        donorAddress: '',
        donorType: String(row.donor_type || 'Individual'),
        want80G: Boolean(row.want_80g),
        purpose: String(row.purpose || 'General Donation'),
        amountPaise: Number(row.amount_paise),
        status: String(row.status),
        verifiedAt: row.verified_at ? new Date(String(row.verified_at)).toISOString() : null,
        createdAt: row.created_at ? new Date(String(row.created_at)).toISOString() : null,
        instituteName: orgMeta?.name || institute.instituteName,
        orgRegistrationNumber: orgMeta?.registrationNumber || '',
        orgEmail: orgMeta?.email || '',
        orgPhone: orgMeta?.phone || '',
        orgAddress: orgMeta?.address || '',
        orgManagerName: orgMeta?.managerName || '',
        orgLogoUrl: orgMeta?.logoUrl || '',
      },
    });
  }));

  // Public 80G Donation Receipt PDF Download (by Receipt Code DON-..., UPI UTR, or Razorpay Payment/Order ID)
  router.get('/ngo/:username/donations/receipt-pdf', asyncRoute(async (request, response) => {
    const institute = await resolveLiveInstituteBySlug(database, String(request.params.username || ''));
    if (!institute) {
      response.status(404).json({ error: 'Organization website not found.' });
      return;
    }
    const lookup = await findDonationForPublicVerification(
      institute.instituteId,
      String(request.query.code || request.query.utr || request.query.id || ''),
    );
    if ('error' in lookup) {
      response.status(lookup.status).json({ error: lookup.error });
      return;
    }
    const { row } = lookup;
    const orgMeta = await resolveInstituteOrgMeta(institute.instituteId, institute.instituteName).catch(() => null);
    const resolvedOrgName = orgMeta?.name || institute.instituteName;
    const refCode = String(row.donation_code);
    const isAnonymous = String(row.donor_type) === 'Anonymous Donation';
    const rawPan = String(row.donor_pan || '');
    const maskedPan = !isAnonymous && rawPan.length >= 6 ? `${rawPan.slice(0, 2)}****${rawPan.slice(-4)}` : '';
    const rawEmail = String(row.donor_email || '').trim();
    const atIdx = rawEmail.indexOf('@');
    const maskedEmail = !isAnonymous && atIdx > 1
      ? `${rawEmail[0]}${'*'.repeat(Math.min(5, atIdx - 1))}${rawEmail.slice(atIdx)}`
      : '';
    const rawDigits = String(row.donor_mobile || '').replace(/\D/g, '');
    const maskedMobile = !isAnonymous && rawDigits.length >= 4
      ? `${'*'.repeat(Math.max(6, rawDigits.length - 4))}${rawDigits.slice(-4)}`
      : '';
    const isRazorpay = String(row.payment_gateway || '') === 'razorpay' || String(row.utr_number || '').startsWith('pay_');
    const issuedDate = row.created_at
      ? new Date(String(row.created_at)).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })
      : new Date().toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' });
    const pdfBuffer = generateReceiptPdf({
      receiptType: 'Donation Receipt',
      referenceCode: refCode,
      organizationName: resolvedOrgName,
      organizationRegNo: orgMeta?.registrationNumber || '',
      recipientName: isAnonymous ? 'Well-Wisher (Anonymous)' : String(row.donor_name),
      recipientEmail: maskedEmail,
      recipientPhone: maskedMobile,
      amountLabel: formatInrFromPaise(Number(row.amount_paise)),
      paymentMode: isRazorpay ? 'Razorpay Online' : 'UPI / QR',
      paymentReference: String(row.utr_number || ''),
      statusLabel: String(row.status) === 'verified' ? 'VERIFIED & CREDITED' : 'RECORDED (PENDING VERIFICATION)',
      details: [
        { label: 'Purpose / Cause', value: String(row.purpose || 'General Welfare') },
        { label: 'Donor Type', value: String(row.donor_type || 'Individual') },
        ...(maskedPan ? [{ label: 'PAN (80G)', value: maskedPan }] : []),
      ],
      issuedAt: issuedDate,
    });
    const safeFileName = `80G-Receipt-${refCode.replace(/[^A-Za-z0-9_-]/g, '')}.pdf`;
    response.set({
      'Content-Type': 'application/pdf',
      'Content-Disposition': `attachment; filename="${safeFileName}"`,
      'Cache-Control': 'no-store',
    });
    response.send(pdfBuffer);
  }));

  // Public Verified Donors & Transparency Wall (verified donations only; privacy-safe)
  router.get('/ngo/:username/donations/recent', asyncRoute(async (request, response) => {
    const institute = await resolveLiveInstituteBySlug(database, String(request.params.username || ''));
    if (!institute) {
      response.status(404).json({ error: 'Organization website not found.' });
      return;
    }
    const [donorsRes, statsRes] = await Promise.all([
      database.query(
        `SELECT donation_code, donor_name, donor_type, purpose, amount_paise, status, created_at
         FROM ngo_donations
         WHERE institute_id = $1
           AND status = 'verified'
           AND ${PURE_DONATION_SQL_FILTER}
         ORDER BY created_at DESC
         LIMIT 16`,
        [institute.instituteId],
      ),
      database.query(
        `SELECT
           COUNT(*)::int AS total_count,
           COALESCE(SUM(amount_paise), 0)::bigint AS total_paise,
           COUNT(*) FILTER (WHERE status = 'verified')::int AS verified_count,
           COALESCE(SUM(amount_paise) FILTER (WHERE status = 'verified'), 0)::bigint AS verified_paise
         FROM ngo_donations
         WHERE institute_id = $1
           AND status = 'verified'
           AND ${PURE_DONATION_SQL_FILTER}`,
        [institute.instituteId],
      ),
    ]);
    const statsRow = statsRes.rows[0] ?? {};
    response.set('Cache-Control', 'no-store').json({
      stats: {
        totalDonations: Number(statsRow.total_count ?? 0),
        totalAmountPaise: Number(statsRow.total_paise ?? 0),
        verifiedDonations: Number(statsRow.verified_count ?? 0),
        verifiedAmountPaise: Number(statsRow.verified_paise ?? 0),
      },
      donors: donorsRes.rows.map((r) => ({
        referenceNumber: String(r.donation_code),
        donorName: String(r.donor_type) === 'Anonymous Donation' ? 'Anonymous Well-Wisher' : String(r.donor_name),
        donorType: String(r.donor_type || 'Individual'),
        purpose: String(r.purpose || 'General Donation'),
        amountPaise: Number(r.amount_paise),
        status: String(r.status),
        createdAt: r.created_at ? new Date(String(r.created_at)).toISOString() : null,
      })),
    });
  }));

  // Institute Admin: List Crowdfunding Campaigns
  router.get('/ngo/admin/campaigns', ...adminGuard, asyncRoute(async (request, response) => {
    const instituteId = (request as AuthenticatedRequest).user!.id;
    const { rows } = await database.query(
      `SELECT id, campaign_code, title, pillar, summary, story, image_url,
              goal_paise, raised_paise, supporters_count, suggested_amount_inr,
              beneficiary_info, end_date, status, is_featured, created_at, updated_at
       FROM ngo_crowdfunding_campaigns
       WHERE institute_id = $1 AND status <> 'archived'
       ORDER BY created_at DESC
       LIMIT 100`,
      [instituteId],
    );
    response.set('Cache-Control', 'no-store').json({
      campaigns: rows.map((r) => formatCampaignRow(r as Record<string, unknown>)),
    });
  }));

  // Public Live Crowdfunding Campaigns
  router.get('/ngo/:username/campaigns', asyncRoute(async (request, response) => {
    const institute = await resolveLiveInstituteBySlug(database, String(request.params.username || ''));
    if (!institute) {
      response.status(404).json({ error: 'Organization website not found.' });
      return;
    }
    const { rows } = await database.query(
      `SELECT id, campaign_code, title, pillar, summary, story, image_url,
              goal_paise, raised_paise, supporters_count, suggested_amount_inr,
              beneficiary_info, end_date, status, is_featured, created_at, updated_at
       FROM ngo_crowdfunding_campaigns
       WHERE institute_id = $1 AND status IN ('active', 'completed')
       ORDER BY CASE status WHEN 'active' THEN 0 ELSE 1 END, is_featured DESC, created_at DESC
       LIMIT 40`,
      [institute.instituteId],
    );
    const campaigns = rows.map((r) => formatCampaignRow(r as Record<string, unknown>));
    const totalRaisedPaise = campaigns.reduce((sum, c) => sum + c.raisedPaise, 0);
    const totalSupporters = campaigns.reduce((sum, c) => sum + c.supportersCount, 0);
    const activeCount = campaigns.filter((c) => c.status === 'active').length;
    const completedCount = campaigns.filter((c) => c.status === 'completed').length;
    response.set('Cache-Control', 'no-store').json({
      campaigns,
      summary: {
        totalRaisedPaise,
        totalSupporters,
        activeCount,
        completedCount,
      },
    });
  }));

  // Institute Admin: Create Crowdfunding Campaign
  router.post('/ngo/admin/campaigns', ...adminGuard, asyncRoute(async (request, response) => {
    const instituteId = (request as AuthenticatedRequest).user!.id;
    const parsed = campaignCreateSchema.safeParse(request.body ?? {});
    if (!parsed.success) {
      response.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid campaign details.' });
      return;
    }
    const d = parsed.data;
    const id = randomUUID();
    const campaignCode = generateUniqueCode('CF');
    const goalPaise = Math.round(d.goalInr * 100);
    const { rows } = await database.query(
      `INSERT INTO ngo_crowdfunding_campaigns
       (id, institute_id, campaign_code, title, pillar, summary, story, image_url,
        goal_paise, suggested_amount_inr, beneficiary_info, end_date, status, is_featured, created_by)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, NULLIF($12, '')::date, 'active', $13, $2)
       RETURNING id, campaign_code, title, pillar, summary, story, image_url,
                 goal_paise, raised_paise, supporters_count, suggested_amount_inr,
                 beneficiary_info, end_date, status, is_featured, created_at, updated_at`,
      [
        id,
        instituteId,
        campaignCode,
        d.title,
        d.pillar,
        d.summary,
        d.story,
        d.imageUrl,
        goalPaise,
        d.suggestedAmountInr,
        d.beneficiaryInfo,
        d.endDate,
        d.isFeatured,
      ],
    );
    await recordAuditEvent(database as Parameters<typeof recordAuditEvent>[0], {
      actor: auditActor(request),
      action: 'ngo_campaign.created',
      organizationId: instituteId,
      resourceId: id,
      metadata: { campaign_code: campaignCode, pillar: d.pillar, goal_paise: goalPaise },
    }).catch(() => undefined);
    response.status(201).json({ campaign: formatCampaignRow(rows[0] as Record<string, unknown>) });
  }));

  // Institute Admin: Update Crowdfunding Campaign
  router.patch('/ngo/admin/campaigns/:id', ...adminGuard, asyncRoute(async (request, response) => {
    const instituteId = (request as AuthenticatedRequest).user!.id;
    const campaignId = String(request.params.id || '');
    if (!UUID_RE.test(campaignId)) {
      response.status(400).json({ error: 'Invalid campaign ID.' });
      return;
    }
    const parsed = campaignUpdateSchema.safeParse(request.body ?? {});
    if (!parsed.success) {
      response.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid campaign update.' });
      return;
    }
    const d = parsed.data;
    const existingRes = await database.query(
      `SELECT id, campaign_code, title, pillar, summary, story, image_url,
              goal_paise, suggested_amount_inr, beneficiary_info, end_date, status, is_featured
       FROM ngo_crowdfunding_campaigns
       WHERE id = $1 AND institute_id = $2
       LIMIT 1`,
      [campaignId, instituteId],
    );
    const existing = existingRes.rows[0];
    if (!existing) {
      response.status(404).json({ error: 'Campaign not found.' });
      return;
    }
    const nextGoalPaise = d.goalInr !== undefined ? Math.round(d.goalInr * 100) : Number(existing.goal_paise);
    const nextEndDate = d.endDate !== undefined ? d.endDate : (existing.end_date ? String(existing.end_date).slice(0, 10) : '');
    const { rows } = await database.query(
      `UPDATE ngo_crowdfunding_campaigns
       SET title = $1,
           pillar = $2,
           summary = $3,
           story = $4,
           image_url = $5,
           goal_paise = $6,
           suggested_amount_inr = $7,
           beneficiary_info = $8,
           end_date = NULLIF($9, '')::date,
           status = $10,
           is_featured = $11,
           updated_at = now()
       WHERE id = $12 AND institute_id = $13
       RETURNING id, campaign_code, title, pillar, summary, story, image_url,
                 goal_paise, raised_paise, supporters_count, suggested_amount_inr,
                 beneficiary_info, end_date, status, is_featured, created_at, updated_at`,
      [
        d.title ?? String(existing.title),
        d.pillar ?? String(existing.pillar),
        d.summary ?? String(existing.summary || ''),
        d.story ?? String(existing.story || ''),
        d.imageUrl ?? String(existing.image_url || ''),
        nextGoalPaise,
        d.suggestedAmountInr ?? Number(existing.suggested_amount_inr ?? 1000),
        d.beneficiaryInfo ?? String(existing.beneficiary_info || ''),
        nextEndDate,
        d.status ?? String(existing.status),
        d.isFeatured !== undefined ? d.isFeatured : Boolean(existing.is_featured),
        campaignId,
        instituteId,
      ],
    );
    await recordAuditEvent(database as Parameters<typeof recordAuditEvent>[0], {
      actor: auditActor(request),
      action: 'ngo_campaign.updated',
      organizationId: instituteId,
      resourceId: campaignId,
      metadata: { campaign_code: String(existing.campaign_code), status: d.status ?? String(existing.status) },
    }).catch(() => undefined);
    response.json({ campaign: formatCampaignRow(rows[0] as Record<string, unknown>) });
  }));

  // =========================================================================
  // NGO Website Forgot Password (Email OTP -> Reset) for Member, Staff, Volunteer & Scholarship
  // =========================================================================
  type NgoResetScope = 'member' | 'staff' | 'volunteer' | 'scholarship';
  interface NgoPasswordResetChallenge {
    scope: NgoResetScope;
    targetId: string;
    instituteId?: string;
    email: string;
    otpHash: string;
    expiresAt: number;
    attempts: number;
  }
  const ngoPasswordResetOtps = new Map<string, NgoPasswordResetChallenge>();

  const maskResetEmail = (email: string): string => {
    const trimmed = email.trim();
    const at = trimmed.indexOf('@');
    if (at <= 1) return trimmed;
    const local = trimmed.slice(0, at);
    const domain = trimmed.slice(at);
    const head = local.slice(0, Math.min(2, local.length));
    return `${head}${'*'.repeat(Math.max(2, local.length - head.length))}${domain}`;
  };

  const ngoForgotStartSchema = z.object({
    identifier: z.string().trim().min(2, 'Please enter your registered ID, username, email, or mobile.').max(254),
    siteSlug: z.string().trim().max(80).optional(),
  });

  const ngoForgotConfirmSchema = (minLen: number) =>
    z.object({
      resetId: z.string().uuid('Invalid or expired reset session. Please request a new OTP.'),
      otpCode: z.string().trim().regex(/^\d{6}$/, 'Enter the 6-digit OTP sent to your email.'),
      newPassword: z.string().min(minLen, `New password must be at least ${minLen} characters long.`).max(128),
      siteSlug: z.string().trim().max(80).optional(),
    });

  const issueNgoPasswordResetOtp = async (params: {
    scope: NgoResetScope;
    targetId: string;
    instituteId?: string;
    email: string;
    displayName: string;
    accountCode: string;
  }) => {
    const now = Date.now();
    for (const [k, v] of ngoPasswordResetOtps.entries()) {
      if (v.expiresAt <= now) ngoPasswordResetOtps.delete(k);
    }
    const resetId = randomUUID();
    const otpCode = String(randomInt(100000, 1_000_000));
    const otpHash = createHash('sha256').update(`${resetId}:${otpCode}`).digest('hex');
    ngoPasswordResetOtps.set(resetId, {
      scope: params.scope,
      targetId: params.targetId,
      instituteId: params.instituteId,
      email: params.email.toLowerCase(),
      otpHash,
      expiresAt: now + 10 * 60 * 1000,
      attempts: 0,
    });
    const emailResult = await sendPasswordResetOtpEmail({
      email: params.email.toLowerCase(),
      studentName: params.displayName || 'User',
      otpCode,
      registrationNumber: params.accountCode,
    }).catch(() => ({ status: 'failed' as const }));
    const maskedEmail = maskResetEmail(params.email);
    if (emailResult.status !== 'sent' && process.env.NODE_ENV !== 'test') {
      ngoPasswordResetOtps.delete(resetId);
      return {
        deliveryFailed: true as const,
        error: `Could not send OTP email to ${maskedEmail}. Please try again in a moment.`,
      };
    }
    return {
      deliveryFailed: false as const,
      resetId,
      maskedEmail,
      emailDelivery: emailResult.status,
      message: `A 6-digit password reset OTP has been sent to ${maskedEmail}.`,
    };
  };

  const verifyNgoPasswordResetOtp = (
    scope: NgoResetScope,
    resetId: string,
    otpCode: string,
    response: Response,
  ): NgoPasswordResetChallenge | null => {
    const rec = ngoPasswordResetOtps.get(resetId);
    if (!rec || rec.scope !== scope) {
      response.status(404).json({ error: 'Reset session not found or expired. Please request a new OTP.' });
      return null;
    }
    if (rec.expiresAt <= Date.now()) {
      ngoPasswordResetOtps.delete(resetId);
      response.status(410).json({ error: 'This OTP has expired. Please request a new OTP.' });
      return null;
    }
    if (rec.attempts >= 5) {
      ngoPasswordResetOtps.delete(resetId);
      response.status(429).json({ error: 'Too many invalid OTP attempts. Please request a new OTP.' });
      return null;
    }
    const expectedHash = createHash('sha256').update(`${resetId}:${otpCode}`).digest('hex');
    if (rec.otpHash !== expectedHash) {
      rec.attempts += 1;
      response.status(400).json({ error: 'Incorrect 6-digit OTP. Please check your email and try again.' });
      return null;
    }
    ngoPasswordResetOtps.delete(resetId);
    return rec;
  };

  // 1. NGO Member Forgot Password
  router.post('/ngo/:username/member/forgot-password/start', volunteerAuthLimiter, asyncRoute(async (request, response) => {
    const institute = await resolveLiveInstituteBySlug(database, String(request.params.username || ''));
    if (!institute) {
      response.status(404).json({ error: 'Organization website not found.' });
      return;
    }
    const parsed = ngoForgotStartSchema.safeParse(request.body ?? {});
    if (!parsed.success) {
      response.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Enter your Membership No., Email, or Mobile.' });
      return;
    }
    const identifier = parsed.data.identifier.trim();
    const mobileDigits = identifier.replace(/\D/g, '').slice(-10);
    const { rows } = await database.query(
      `SELECT id, membership_code, applicant_name, email, status
       FROM ngo_memberships
       WHERE institute_id = $1
         AND (
           lower(membership_code) = lower($2)
           OR lower(email) = lower($2)
           OR ($3 <> '' AND right(regexp_replace(mobile, '\\D', '', 'g'), 10) = $3)
         )
       ORDER BY created_at DESC
       LIMIT 1`,
      [institute.instituteId, identifier, mobileDigits],
    );
    const row = rows[0] as Record<string, unknown> | undefined;
    if (!row) {
      response.status(404).json({ error: 'No member account found for that Membership No., Email, or Mobile.' });
      return;
    }
    if (String(row.status) === 'rejected') {
      response.status(403).json({ error: 'This membership application was rejected. Please contact the organization.' });
      return;
    }
    const email = String(row.email || '').trim();
    if (!email || !email.includes('@')) {
      response.status(400).json({ error: 'No valid email address is linked with this membership. Please contact the NGO office.' });
      return;
    }
    const payload = await issueNgoPasswordResetOtp({
      scope: 'member',
      targetId: String(row.id),
      instituteId: institute.instituteId,
      email,
      displayName: String(row.applicant_name || 'Member'),
      accountCode: String(row.membership_code || ''),
    });
    if (payload.deliveryFailed) { response.status(503).json({ error: payload.error }); return; }
    response.json(payload);
  }));

  router.post('/ngo/:username/member/forgot-password/confirm', volunteerAuthLimiter, asyncRoute(async (request, response) => {
    const institute = await resolveLiveInstituteBySlug(database, String(request.params.username || ''));
    if (!institute) {
      response.status(404).json({ error: 'Organization website not found.' });
      return;
    }
    const parsed = ngoForgotConfirmSchema(6).safeParse(request.body ?? {});
    if (!parsed.success) {
      response.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid password reset request.' });
      return;
    }
    const rec = verifyNgoPasswordResetOtp('member', parsed.data.resetId, parsed.data.otpCode, response);
    if (!rec) return;
    if (rec.instituteId && rec.instituteId !== institute.instituteId) {
      response.status(403).json({ error: 'Reset session does not match this organization.' });
      return;
    }
    const newHash = await bcrypt.hash(parsed.data.newPassword, 12);
    await database.query(
      `UPDATE ngo_memberships SET password_hash = $2, updated_at = now() WHERE id = $1 AND institute_id = $3`,
      [rec.targetId, newHash, institute.instituteId],
    );
    await database.query(
      `UPDATE ngo_member_sessions SET revoked_at = now() WHERE member_id = $1 AND revoked_at IS NULL`,
      [rec.targetId],
    );
    response.json({ ok: true, message: 'Member password updated successfully! Please sign in with your new password.' });
  }));

  // 2. NGO Staff Forgot Password
  router.post('/ngo/staff/forgot-password/start', volunteerAuthLimiter, asyncRoute(async (request, response) => {
    const parsed = ngoForgotStartSchema.safeParse(request.body ?? {});
    if (!parsed.success) {
      response.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Enter your Staff ID, Username, or Email.' });
      return;
    }
    const identifier = parsed.data.identifier.trim();
    const siteSlug = parsed.data.siteSlug?.trim();
    let instituteFilterId: string | null = null;
    if (siteSlug) {
      const inst = await resolveLiveInstituteBySlug(database, siteSlug);
      if (!inst) {
        response.status(404).json({ error: 'Organization website not found.' });
        return;
      }
      instituteFilterId = inst.instituteId;
    }
    const { rows } = await database.query(
      `SELECT id, staff_code, full_name, email, status, institute_id
       FROM ngo_staff_members
       WHERE (lower(username) = lower($1) OR lower(email) = lower($1) OR upper(staff_code) = upper($1))
         AND ($2::uuid IS NULL OR institute_id = $2::uuid)
       ORDER BY created_at DESC
       LIMIT 1`,
      [identifier, instituteFilterId],
    );
    const staff = rows[0] as Record<string, unknown> | undefined;
    if (!staff) {
      response.status(404).json({ error: 'No staff account found for that Staff ID, Username, or Email.' });
      return;
    }
    if (String(staff.status) !== 'active') {
      response.status(403).json({ error: 'Your staff account is not active yet. Please contact your NGO Admin.' });
      return;
    }
    const email = String(staff.email || '').trim();
    if (!email || !email.includes('@')) {
      response.status(400).json({ error: 'No valid email address is linked with this staff account.' });
      return;
    }
    const payload = await issueNgoPasswordResetOtp({
      scope: 'staff',
      targetId: String(staff.id),
      instituteId: String(staff.institute_id || ''),
      email,
      displayName: String(staff.full_name || 'Staff Member'),
      accountCode: String(staff.staff_code || ''),
    });
    if (payload.deliveryFailed) { response.status(503).json({ error: payload.error }); return; }
    response.json(payload);
  }));

  router.post('/ngo/staff/forgot-password/confirm', volunteerAuthLimiter, asyncRoute(async (request, response) => {
    const parsed = ngoForgotConfirmSchema(8).safeParse(request.body ?? {});
    if (!parsed.success) {
      response.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid password reset request.' });
      return;
    }
    const rec = verifyNgoPasswordResetOtp('staff', parsed.data.resetId, parsed.data.otpCode, response);
    if (!rec) return;
    const newHash = await bcrypt.hash(parsed.data.newPassword, 12);
    await database.query(
      `UPDATE ngo_staff_members SET password_hash = $2, updated_at = now() WHERE id = $1`,
      [rec.targetId, newHash],
    );
    await database.query(
      `UPDATE ngo_staff_sessions SET revoked_at = now() WHERE staff_id = $1 AND revoked_at IS NULL`,
      [rec.targetId],
    );
    response.json({ ok: true, message: 'Staff password updated successfully! Please sign in with your new password.' });
  }));

  // 3. NGO Volunteer Forgot Password
  router.post('/ngo/volunteer/forgot-password/start', volunteerAuthLimiter, asyncRoute(async (request, response) => {
    const parsed = ngoForgotStartSchema.safeParse(request.body ?? {});
    if (!parsed.success) {
      response.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Enter your Volunteer Username, Code, or Email.' });
      return;
    }
    const identifier = parsed.data.identifier.trim();
    const { rows } = await database.query(
      `SELECT u.id, u.login_id, u.display_name, u.contact_email, u.account_status, vp.volunteer_code
       FROM users u
       LEFT JOIN volunteer_profiles vp ON vp.user_id = u.id
       WHERE u.role = 'volunteer'
         AND (lower(u.login_id) = lower($1) OR lower(COALESCE(u.contact_email, '')) = lower($1) OR upper(COALESCE(vp.volunteer_code, '')) = upper($1))
       LIMIT 1`,
      [identifier],
    );
    const user = rows[0] as Record<string, unknown> | undefined;
    if (!user) {
      response.status(404).json({ error: 'No volunteer account found for that Username, Volunteer Code, or Email.' });
      return;
    }
    if (String(user.account_status) !== 'approved') {
      response.status(403).json({ error: 'This volunteer account is not active.' });
      return;
    }
    const email = String(user.contact_email || '').trim();
    if (!email || !email.includes('@')) {
      response.status(400).json({ error: 'No valid email address is linked with this volunteer account.' });
      return;
    }
    const payload = await issueNgoPasswordResetOtp({
      scope: 'volunteer',
      targetId: String(user.id),
      email,
      displayName: String(user.display_name || 'Volunteer'),
      accountCode: String(user.volunteer_code || user.login_id || ''),
    });
    if (payload.deliveryFailed) { response.status(503).json({ error: payload.error }); return; }
    response.json(payload);
  }));

  router.post('/ngo/volunteer/forgot-password/confirm', volunteerAuthLimiter, asyncRoute(async (request, response) => {
    const parsed = ngoForgotConfirmSchema(8).safeParse(request.body ?? {});
    if (!parsed.success) {
      response.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid password reset request.' });
      return;
    }
    const rec = verifyNgoPasswordResetOtp('volunteer', parsed.data.resetId, parsed.data.otpCode, response);
    if (!rec) return;
    const newHash = await bcrypt.hash(parsed.data.newPassword, 12);
    const { rows } = await database.query(
      `SELECT public.reset_candidate_password_hash($1, $2) AS updated`,
      [rec.targetId, newHash],
    );
    if (!rows[0]?.updated) {
      response.status(400).json({ error: 'Could not update volunteer password. Please contact support.' });
      return;
    }
    await database.query(
      `UPDATE auth_sessions SET revoked_at = now() WHERE user_id = $1 AND revoked_at IS NULL`,
      [rec.targetId],
    );
    response.json({ ok: true, message: 'Volunteer password updated successfully! Please sign in with your new password.' });
  }));

  // 4. NGO Scholarship / Student Portal Forgot Password
  router.post('/public/sites/:username/scholarship-forgot-password/start', volunteerAuthLimiter, asyncRoute(async (request, response) => {
    const institute = await resolveLiveInstituteBySlug(database, String(request.params.username || ''));
    if (!institute) {
      response.status(404).json({ error: 'Organization website not found.' });
      return;
    }
    const parsed = ngoForgotStartSchema.safeParse(request.body ?? {});
    if (!parsed.success) {
      response.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Enter your OTR Registration Number or Email ID.' });
      return;
    }
    const identifier = parsed.data.identifier.trim();
    const { rows } = await database.query(
      `SELECT u.id, u.login_id, u.display_name, u.contact_email, u.account_status, sp.student_code
       FROM users u
       LEFT JOIN student_profiles sp ON sp.user_id = u.id
       WHERE u.role = 'candidate'
         AND (upper(u.login_id) = upper($1) OR lower(COALESCE(u.contact_email, '')) = lower($1) OR upper(COALESCE(sp.student_code, '')) = upper($1))
       LIMIT 1`,
      [identifier],
    );
    const user = rows[0] as Record<string, unknown> | undefined;
    if (!user) {
      response.status(404).json({ error: 'No registered candidate found for that OTR Registration Number or Email ID.' });
      return;
    }
    if (String(user.account_status) !== 'approved') {
      response.status(403).json({ error: 'This candidate account is not active.' });
      return;
    }
    const email = String(user.contact_email || '').trim();
    if (!email || !email.includes('@')) {
      response.status(400).json({ error: 'No valid email address is linked with this candidate account.' });
      return;
    }
    const payload = await issueNgoPasswordResetOtp({
      scope: 'scholarship',
      targetId: String(user.id),
      instituteId: institute.instituteId,
      email,
      displayName: String(user.display_name || 'Student'),
      accountCode: String(user.student_code || user.login_id || ''),
    });
    if (payload.deliveryFailed) { response.status(503).json({ error: payload.error }); return; }
    response.json(payload);
  }));

  router.post('/public/sites/:username/scholarship-forgot-password/confirm', volunteerAuthLimiter, asyncRoute(async (request, response) => {
    const institute = await resolveLiveInstituteBySlug(database, String(request.params.username || ''));
    if (!institute) {
      response.status(404).json({ error: 'Organization website not found.' });
      return;
    }
    const parsed = ngoForgotConfirmSchema(8).safeParse(request.body ?? {});
    if (!parsed.success) {
      response.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid password reset request.' });
      return;
    }
    const rec = verifyNgoPasswordResetOtp('scholarship', parsed.data.resetId, parsed.data.otpCode, response);
    if (!rec) return;
    if (rec.instituteId && rec.instituteId !== institute.instituteId) {
      response.status(403).json({ error: 'Reset session does not match this organization.' });
      return;
    }
    const newHash = await bcrypt.hash(parsed.data.newPassword, 12);
    const { rows } = await database.query(
      `SELECT public.reset_candidate_password_hash($1, $2) AS updated`,
      [rec.targetId, newHash],
    );
    if (!rows[0]?.updated) {
      response.status(400).json({ error: 'Could not update candidate password. Please contact support.' });
      return;
    }
    await database.query(
      `UPDATE auth_sessions SET revoked_at = now() WHERE user_id = $1 AND revoked_at IS NULL`,
      [rec.targetId],
    );
    response.json({ ok: true, message: 'Candidate password updated successfully! Please sign in with your new password.' });
  }));

  registerNgoErpRoutes(router, {
    database,
    adminGuard,
    asyncRoute,
    generateUniqueCode,
    UUID_RE,
  });

  return router;
}

// Background sweep: sends a one-time renewal email to expired non-lifetime NGO Members (NEVER to Volunteers)
export async function runMembershipExpiryRenewalSweep(database: NgoDbPool = pool): Promise<{ checked: number; emailed: number }> {
  const { rows } = await database.query(
    `SELECT m.id, m.membership_code, m.category, m.applicant_name, m.email, m.expires_at,
            u.display_name AS org_name, w.slug AS site_slug, w.custom_domain, w.custom_domain_status
     FROM ngo_memberships m
     JOIN users u ON u.id = m.institute_id
     LEFT JOIN institute_websites w ON w.institute_id = m.institute_id
     WHERE m.is_lifetime = false
       AND m.status = 'approved'
       AND m.expires_at IS NOT NULL
       AND m.expires_at <= now()
       AND m.email IS NOT NULL
       AND m.email <> ''
       AND (m.renewal_reminder_for_expires_at IS NULL OR m.renewal_reminder_for_expires_at < m.expires_at)
     ORDER BY m.expires_at ASC
     LIMIT 25`,
  );
  let emailed = 0;
  const baseOrigin = (process.env.PUBLIC_SITE_ORIGIN?.trim() || 'https://eltnoy.com').replace(/\/+$/, '');
  for (const r of rows) {
    const cat = getMembershipCategory(String(r.category || 'general'));
    const expiredIso = new Date(String(r.expires_at)).toISOString();
    const expiredAtText = new Date(expiredIso).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
    const customDomain = r.custom_domain && String(r.custom_domain_status || '') === 'active' ? String(r.custom_domain) : '';
    const slug = r.site_slug ? String(r.site_slug).trim() : '';
    const renewUrl = customDomain
      ? `https://${customDomain}/?page=member-portal&renew=1`
      : slug
        ? `${baseOrigin}/i/${encodeURIComponent(slug)}?page=member-portal&renew=1`
        : `${baseOrigin}/?page=member-portal&renew=1`;
    const result = await sendMembershipRenewalReminderEmail({
      to: String(r.email),
      memberName: String(r.applicant_name || 'Member'),
      membershipCode: String(r.membership_code),
      categoryLabel: cat.label,
      expiredAtText,
      organizationName: String(r.org_name || 'Organization'),
      renewUrl,
    });
    if (result.status === 'sent') {
      emailed += 1;
      await database.query(
        `UPDATE ngo_memberships
         SET renewal_reminder_sent_at = now(),
             renewal_reminder_for_expires_at = $2,
             updated_at = now()
         WHERE id = $1`,
        [String(r.id), r.expires_at],
      ).catch(() => {});
    }
  }
  return { checked: rows.length, emailed };
}
