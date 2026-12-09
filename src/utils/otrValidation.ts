// Shared Student One Time Registration (OTR) validation rules & constants.
// Used by both frontend (PublicDirectApplyModal.tsx) and backend (server/ngoPortal.ts)
// so client UX and server enforcement stay 100% aligned.

export const OTR_PHOTO_MAX_BYTES = 2 * 1024 * 1024; // 2 MB
export const OTR_SIGNATURE_MAX_BYTES = 1 * 1024 * 1024; // 1 MB
export const OTR_ALLOWED_IMAGE_MIMES = ['image/jpeg', 'image/png'] as const;

export const OTR_GENDERS = ['Male', 'Female', 'Other'] as const;
export const OTR_CATEGORIES = ['General', 'OBC', 'OBC-NCL', 'SC', 'ST', 'EWS', 'Gen-EWS'] as const;

export type OtrFieldKey =
  | 'fullName'
  | 'gender'
  | 'dateOfBirth'
  | 'mobile'
  | 'alternateMobile'
  | 'email'
  | 'aadhaarNumber'
  | 'fatherName'
  | 'motherName'
  | 'category'
  | 'classOrCourse'
  | 'institutionName'
  | 'state'
  | 'district'
  | 'city'
  | 'address'
  | 'pinCode'
  | 'password'
  | 'confirmPassword'
  | 'referralCode'
  | 'photo'
  | 'signature'
  | 'declarationAccepted'
  | 'captchaToken';

export type OtrFieldErrors = Partial<Record<OtrFieldKey, string>>;

/** Strips control characters and HTML angle brackets to mitigate XSS/injection while preserving names/addresses. */
export function sanitizeOtrText(value: string): string {
  return value
    .replace(/[\u0000-\u001F\u007F]/g, ' ')
    .replace(/[<>]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function normalizeTenDigitMobile(value: string): string {
  return value.replace(/\D/g, '');
}

export function normalizeAadhaarDigits(value: string): string {
  return value.replace(/[\s-]/g, '');
}

export function isValidEmailAddress(value: string): boolean {
  const trimmed = value.trim();
  if (trimmed.length < 5 || trimmed.length > 254) return false;
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(trimmed);
}

export function isValidDateOfBirth(value: string, now: Date = new Date()): { ok: boolean; reason?: string } {
  const trimmed = value.trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    return { ok: false, reason: 'Please select a valid date of birth.' };
  }
  const [yStr, mStr, dStr] = trimmed.split('-');
  const year = Number(yStr);
  const month = Number(mStr);
  const day = Number(dStr);
  const parsed = new Date(Date.UTC(year, month - 1, day));
  if (
    Number.isNaN(parsed.getTime())
    || parsed.getUTCFullYear() !== year
    || parsed.getUTCMonth() !== month - 1
    || parsed.getUTCDate() !== day
  ) {
    return { ok: false, reason: 'Please enter a valid calendar date of birth.' };
  }
  const todayUtc = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  if (parsed.getTime() >= todayUtc) {
    return { ok: false, reason: 'Date of birth cannot be today or in the future.' };
  }
  const minYear = now.getUTCFullYear() - 100;
  const maxYear = now.getUTCFullYear() - 3;
  if (year < minYear) {
    return { ok: false, reason: 'Please enter a valid date of birth.' };
  }
  if (year > maxYear) {
    return { ok: false, reason: 'Candidate must be at least 3 years old to register.' };
  }
  return { ok: true };
}

export interface OtrClientFormInput {
  fullName: string;
  gender: string;
  dateOfBirth: string;
  mobile: string;
  alternateMobile: string;
  email: string;
  aadhaarNumber: string;
  fatherName: string;
  motherName: string;
  category: string;
  classOrCourse: string;
  institutionName: string;
  state: string;
  district: string;
  city: string;
  address: string;
  pinCode: string;
  password: string;
  confirmPassword: string;
  referralCode: string;
  hasPhoto: boolean;
  photoError?: string | null;
  hasSignature: boolean;
  signatureError?: string | null;
  declarationAccepted: boolean;
  captchaToken: string;
}

export function validateOtrClientForm(input: OtrClientFormInput): OtrFieldErrors {
  const errors: OtrFieldErrors = {};

  const fullName = sanitizeOtrText(input.fullName);
  if (!fullName) errors.fullName = 'Student full name is required.';
  else if (fullName.length < 2) errors.fullName = 'Student full name must be at least 2 characters.';
  else if (fullName.length > 160) errors.fullName = 'Student full name cannot exceed 160 characters.';

  if (!(OTR_GENDERS as readonly string[]).includes(input.gender)) {
    errors.gender = 'Please select a gender.';
  }

  if (!input.dateOfBirth.trim()) {
    errors.dateOfBirth = 'Date of birth is required.';
  } else {
    const dobCheck = isValidDateOfBirth(input.dateOfBirth);
    if (!dobCheck.ok) errors.dateOfBirth = dobCheck.reason || 'Enter a valid date of birth.';
  }

  const mobileDigits = normalizeTenDigitMobile(input.mobile);
  if (!mobileDigits) errors.mobile = 'Mobile number is required.';
  else if (!/^\d{10}$/.test(mobileDigits)) errors.mobile = 'Mobile number must be exactly 10 digits.';

  const altDigits = normalizeTenDigitMobile(input.alternateMobile);
  if (input.alternateMobile.trim() && !/^\d{10}$/.test(altDigits)) {
    errors.alternateMobile = 'Alternate mobile number must be exactly 10 digits.';
  }

  if (!input.email.trim()) errors.email = 'Email address is required.';
  else if (!isValidEmailAddress(input.email)) errors.email = 'Please enter a valid email address.';

  const aadhaarDigits = normalizeAadhaarDigits(input.aadhaarNumber);
  if (!aadhaarDigits) errors.aadhaarNumber = 'Aadhaar number is required.';
  else if (!/^\d{12}$/.test(aadhaarDigits)) errors.aadhaarNumber = 'Aadhaar number must be exactly 12 digits.';

  const fatherName = sanitizeOtrText(input.fatherName);
  if (!fatherName) errors.fatherName = "Father's name is required.";
  else if (fatherName.length < 2) errors.fatherName = "Father's name must be at least 2 characters.";
  else if (fatherName.length > 120) errors.fatherName = "Father's name cannot exceed 120 characters.";

  const motherName = sanitizeOtrText(input.motherName);
  if (!motherName) errors.motherName = "Mother's name is required.";
  else if (motherName.length < 2) errors.motherName = "Mother's name must be at least 2 characters.";
  else if (motherName.length > 120) errors.motherName = "Mother's name cannot exceed 120 characters.";

  if (!(OTR_CATEGORIES as readonly string[]).includes(input.category)) {
    errors.category = 'Please select a category.';
  }

  const classOrCourse = sanitizeOtrText(input.classOrCourse);
  if (!classOrCourse) errors.classOrCourse = 'Please select your class / course.';

  const institutionName = sanitizeOtrText(input.institutionName);
  if (!institutionName) errors.institutionName = 'School / college name is required.';
  else if (institutionName.length < 2) errors.institutionName = 'School / college name must be at least 2 characters.';

  const state = sanitizeOtrText(input.state);
  if (!state || state.length < 2) errors.state = 'Please select your state.';

  const district = sanitizeOtrText(input.district);
  if (!district) errors.district = 'District is required.';
  else if (district.length < 2) errors.district = 'District must be at least 2 characters.';

  const city = sanitizeOtrText(input.city);
  if (!city) errors.city = 'City / town / village is required.';
  else if (city.length < 2) errors.city = 'City must be at least 2 characters.';

  const address = sanitizeOtrText(input.address);
  if (!address) errors.address = 'Full address is required.';
  else if (address.length < 5) errors.address = 'Full address must be at least 5 characters.';
  else if (address.length > 250) errors.address = 'Full address cannot exceed 250 characters.';

  const pin = input.pinCode.trim();
  if (!pin) errors.pinCode = 'PIN code is required.';
  else if (!/^\d{6}$/.test(pin)) errors.pinCode = 'PIN code must be exactly 6 digits.';

  if (!input.password) errors.password = 'Password is required.';
  else if (input.password.length < 8) errors.password = 'Password must be at least 8 characters long.';
  else if (input.password.length > 128) errors.password = 'Password cannot exceed 128 characters.';

  if (!input.confirmPassword) errors.confirmPassword = 'Confirm password is required.';
  else if (input.password !== input.confirmPassword) errors.confirmPassword = 'Passwords do not match.';

  if (input.referralCode.trim().length > 40) {
    errors.referralCode = 'Referral code cannot exceed 40 characters.';
  }

  if (input.photoError) errors.photo = input.photoError;
  else if (!input.hasPhoto) errors.photo = 'Passport-size student photograph is required (JPG/PNG, max 2 MB).';

  if (input.signatureError) errors.signature = input.signatureError;
  else if (!input.hasSignature) errors.signature = 'Student signature upload is required (JPG/PNG, max 1 MB).';

  if (!input.declarationAccepted) {
    errors.declarationAccepted = 'You must accept the declaration before registering.';
  }

  if (!input.captchaToken.trim()) {
    errors.captchaToken = 'Please complete the CAPTCHA verification.';
  }

  return errors;
}

export const OTR_FIELD_ORDER: readonly OtrFieldKey[] = [
  'fullName',
  'gender',
  'dateOfBirth',
  'mobile',
  'alternateMobile',
  'email',
  'aadhaarNumber',
  'category',
  'fatherName',
  'institutionName',
  'motherName',
  'district',
  'classOrCourse',
  'state',
  'address',
  'city',
  'pinCode',
  'password',
  'confirmPassword',
  'referralCode',
  'photo',
  'signature',
  'declarationAccepted',
  'captchaToken',
] as const;
