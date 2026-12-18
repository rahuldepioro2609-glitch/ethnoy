/**
 * Watermarked Registration Confirmation PDF generator + Resend email delivery.
 *
 * Client rules enforced here:
 * - Pure TypeScript PDF 1.4 output (zero native/external dependencies).
 * - Full-page diagonal ELTNOY Technology logo watermark across the entire page.
 * - Header contains ONLY: ELTNOY logo emblem, company name ("ELTNOY Technology"), and official email.
 * - NO mobile number anywhere in the header or footer.
 */
import { readFileSync } from 'node:fs';
import { parseEgressAddress, postThroughEgress } from './egressTransport.js';

export interface RegistrationPdfPayload {
  applicationNumber: string;
  examCode: string;
  examName: string;
  candidateName: string;
  fatherName: string;
  dateOfBirth: string;
  gender: string;
  category: string;
  candidateEmail: string;
  firstCityPreference: string;
  secondCityPreference: string;
  languageMedium: string;
  feeLabel: string;
  feeStatus: 'standard' | 'waived_nil' | 'paid';
  couponCode?: string | null;
  paymentChannel?: string | null;
  submittedAt: string;
  companyName?: string;
  companyEmail?: string;
}

const DEFAULT_COMPANY_NAME = 'ELTNOY Technology';
const DEFAULT_COMPANY_EMAIL = 'support@eltnoy.com';

function pdfEscape(input: string): string {
  // Keep ASCII printable range for standard Type1 Helvetica encoding and escape PDF literals.
  const ascii = input
    .replace(/₹/g, 'Rs. ')
    .replace(/[–—]/g, '-')
    .replace(/[^\x20-\x7E]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return ascii.replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');
}

function wrapText(text: string, maxChars: number): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  if (words.length === 0) return [''];
  const lines: string[] = [];
  let current = '';
  for (const word of words) {
    if (!current) {
      current = word;
    } else if (current.length + 1 + word.length <= maxChars) {
      current += ` ${word}`;
    } else {
      lines.push(current);
      current = word;
    }
  }
  if (current) lines.push(current);
  return lines;
}

/**
 * Generates a real A4 PDF (595 x 842 pt) with:
 * - Full-page tiled diagonal ELTNOY Technology watermark
 * - Vector ELTNOY brand logo + "ELTNOY Technology" + official email ONLY in header (NO mobile number)
 * - Structured registration confirmation & fee/coupon summary
 */
export function generateRegistrationConfirmationPdf(payload: RegistrationPdfPayload): Buffer {
  const companyName = (payload.companyName || DEFAULT_COMPANY_NAME).trim();
  const companyEmail = (payload.companyEmail || DEFAULT_COMPANY_EMAIL).trim();
  const submittedLabel = payload.submittedAt.replace('T', ' ').slice(0, 19) + ' UTC';
  const feeDisplay = payload.feeStatus === 'waived_nil'
    ? `Rs. 0 (NIL - Waived via Single-Use Coupon ${payload.couponCode || ''})`.trim()
    : payload.feeLabel || 'Standard Form Fee';
  const paymentMode = payload.feeStatus === 'waived_nil'
    ? `Offline Payment Coupon (${(payload.paymentChannel || 'cash/paytm').replace('_', ' ').toUpperCase()})`
    : 'Portal Registration';

  const cmds: string[] = [];

  // 1. Subtle full-page background tint
  cmds.push('q 0.985 0.985 0.996 rg 0 0 595 842 re f Q');

  // 2. Full-page diagonal ELTNOY logo + text watermark grid (drawn first so text sits cleanly on top)
  // Using light lavender-grey (0.91, 0.89, 0.96) rotated 35 deg across the entire page.
  const cos35 = 0.8192;
  const sin35 = 0.5736;
  const watermarkRows = [120, 260, 400, 540, 680];
  const watermarkCols = [40, 240, 430];
  for (let r = 0; r < watermarkRows.length; r += 1) {
    const y = watermarkRows[r];
    for (let c = 0; c < watermarkCols.length; c += 1) {
      const x = watermarkCols[c] + (r % 2 === 1 ? 55 : 0);
      cmds.push('q');
      cmds.push(`${cos35} ${sin35} ${-sin35} ${cos35} ${x} ${y} cm`);
      // Geometric watermark emblem (diamond + inner ring)
      cmds.push('0.90 0.87 0.96 RG 1.4 w');
      cmds.push('0 10 m 12 22 l 24 10 l 12 -2 l h S');
      cmds.push('6 10 m 12 16 l 18 10 l 12 4 l h S');
      // Watermark brand text
      cmds.push('BT /F2 17 Tf 0.90 0.87 0.96 rg 30 4 Td (ELTNOY TECHNOLOGY) Tj ET');
      cmds.push('Q');
    }
  }

  // 3. Large centered diagonal centerpiece watermark
  cmds.push('q');
  cmds.push(`${cos35} ${sin35} ${-sin35} ${cos35} 125 275 cm`);
  cmds.push('0.92 0.89 0.97 RG 2.2 w 0 18 m 22 40 l 44 18 l 22 -4 l h S');
  cmds.push('BT /F2 42 Tf 0.92 0.89 0.97 rg 56 4 Td (ELTNOY TECHNOLOGY) Tj ET');
  cmds.push('Q');

  // 4. Header banner: ELTNOY vector logo + Company Name + Official Email ONLY (NO mobile number!)
  cmds.push('q 0.16 0.10 0.36 rg 36 734 523 76 re f Q');
  cmds.push('q 0.48 0.24 0.85 rg 36 730 523 4 re f Q');

  // Vector ELTNOY Logo inside header (left side)
  cmds.push('q');
  cmds.push('0.48 0.24 0.85 rg 52 748 44 44 re f');
  cmds.push('1 1 1 RG 2.2 w 74 784 m 88 770 l 74 756 l 60 770 l h S');
  cmds.push('0.82 0.72 0.99 rg 74 776 m 80 770 l 74 764 l 68 770 l h f');
  cmds.push('Q');

  // Header text: ONLY Company Name and Official Email (strictly no phone/mobile number)
  cmds.push(`BT /F2 19 Tf 1 1 1 rg 108 774 Td (${pdfEscape(companyName)}) Tj ET`);
  cmds.push(`BT /F1 10.5 Tf 0.86 0.82 0.98 rg 108 754 Td (${pdfEscape(companyEmail)}) Tj ET`);
  cmds.push(`BT /F2 9.5 Tf 0.86 0.82 0.98 rg 370 774 Td (OFFICIAL REGISTRATION RECEIPT) Tj ET`);
  cmds.push(`BT /F1 8.5 Tf 0.76 0.72 0.92 rg 370 758 Td (SYSTEM GENERATED & WATERMARKED) Tj ET`);

  // 5. Confirmation title bar
  cmds.push('q 1 1 1 rg 0.84 0.81 0.93 RG 1 w 36 658 523 58 re B Q');
  cmds.push('q 0.95 0.93 0.99 rg 37 659 521 56 re f Q');
  cmds.push(`BT /F2 14 Tf 0.16 0.10 0.36 rg 52 694 Td (Registration Confirmation) Tj ET`);
  cmds.push(`BT /F1 10 Tf 0.30 0.32 0.42 rg 52 674 Td (Application No: ${pdfEscape(payload.applicationNumber)}   |   Submitted: ${pdfEscape(submittedLabel)}) Tj ET`);

  // Status pill on right
  const pillFill = payload.feeStatus === 'waived_nil' ? '0.88 0.97 0.92' : '0.93 0.90 0.99';
  const pillText = payload.feeStatus === 'waived_nil' ? '0.06 0.46 0.25' : '0.35 0.16 0.65';
  const pillLabel = payload.feeStatus === 'waived_nil' ? 'FEE WAIVED (NIL)' : 'SUBMITTED';
  cmds.push(`q ${pillFill} rg 425 676 120 24 re f Q`);
  cmds.push(`BT /F2 9 Tf ${pillText} rg 438 685 Td (${pdfEscape(pillLabel)}) Tj ET`);

  // 6. Structured Candidate & Examination Details Table
  const rows: Array<[string, string]> = [
    ['Application Number', payload.applicationNumber],
    ['Examination', `${payload.examName} (${payload.examCode})`],
    ['Candidate Name', payload.candidateName.toUpperCase()],
    ['Father / Guardian Name', payload.fatherName],
    ['Date of Birth', payload.dateOfBirth],
    ['Gender / Category', `${payload.gender}  |  ${payload.category}`],
    ['Registered Email', payload.candidateEmail],
    ['1st Choice Exam City', payload.firstCityPreference],
    ['2nd Choice Exam City', payload.secondCityPreference],
    ['Question Paper Medium', payload.languageMedium],
    ['Form Fee Payable', feeDisplay],
    ['Payment Mode', paymentMode],
  ];
  if (payload.couponCode) {
    rows.push(['Single-Use Coupon Code', `${payload.couponCode} (Redeemed - One-Time Use Complete)`]);
  }

  let cursorY = 636;
  const rowHeight = 30;
  cmds.push('q 0.85 0.83 0.92 RG 0.8 w 36 ' + (cursorY - rows.length * rowHeight) + ' 523 ' + (rows.length * rowHeight) + ' re S Q');

  rows.forEach(([label, value], index) => {
    const rowBottom = cursorY - rowHeight;
    if (index % 2 === 0) {
      cmds.push(`q 0.97 0.96 1.00 rg 36.5 ${rowBottom + 0.5} 522 ${rowHeight - 1} re f Q`);
    } else {
      cmds.push(`q 1 1 1 rg 36.5 ${rowBottom + 0.5} 522 ${rowHeight - 1} re f Q`);
    }
    cmds.push(`q 0.89 0.87 0.95 RG 0.5 w 36 ${rowBottom} m 559 ${rowBottom} l S Q`);
    cmds.push(`q 0.89 0.87 0.95 RG 0.5 w 205 ${rowBottom} m 205 ${cursorY} l S Q`);

    cmds.push(`BT /F2 9.5 Tf 0.28 0.25 0.42 rg 48 ${rowBottom + 11} Td (${pdfEscape(label)}) Tj ET`);
    const wrapped = wrapText(value, 54);
    if (wrapped.length === 1) {
      cmds.push(`BT /F1 9.5 Tf 0.12 0.14 0.22 rg 216 ${rowBottom + 11} Td (${pdfEscape(wrapped[0])}) Tj ET`);
    } else {
      cmds.push(`BT /F1 8.5 Tf 0.12 0.14 0.22 rg 216 ${rowBottom + 16} Td (${pdfEscape(wrapped[0])}) Tj ET`);
      cmds.push(`BT /F1 8.5 Tf 0.12 0.14 0.22 rg 216 ${rowBottom + 5} Td (${pdfEscape(wrapped.slice(1).join(' ').slice(0, 58))}) Tj ET`);
    }
    cursorY = rowBottom;
  });

  // 7. Verification Notice Box
  const noteTop = Math.max(cursorY - 22, 130);
  cmds.push(`q 0.95 0.94 0.99 rg 0.82 0.78 0.94 RG 0.8 w 36 ${noteTop - 62} 523 62 re B Q`);
  cmds.push(`BT /F2 9.5 Tf 0.24 0.14 0.48 rg 48 ${noteTop - 20} Td (Important Instructions & Authenticity) Tj ET`);
  cmds.push(`BT /F1 8.5 Tf 0.28 0.30 0.40 rg 48 ${noteTop - 36} Td (1. This document is system-generated and watermarked with the official ELTNOY Technology emblem.) Tj ET`);
  cmds.push(`BT /F1 8.5 Tf 0.28 0.30 0.40 rg 48 ${noteTop - 50} Td (2. Keep Application No. ${pdfEscape(payload.applicationNumber)} for admit card, examination & result verification.) Tj ET`);

  // 8. Footer (Company Name & Email only — NO mobile number)
  cmds.push('q 0.85 0.83 0.92 RG 0.8 w 36 62 m 559 62 l S Q');
  cmds.push(`BT /F2 8.5 Tf 0.28 0.25 0.42 rg 36 46 Td (${pdfEscape(companyName)}) Tj ET`);
  cmds.push(`BT /F1 8.5 Tf 0.40 0.42 0.52 rg 130 46 Td (|   ${pdfEscape(companyEmail)}   |   Official Watermarked Registration Confirmation) Tj ET`);

  const streamContent = cmds.join('\n') + '\n';
  const streamBytes = Buffer.byteLength(streamContent, 'utf8');

  const objects: string[] = [
    '1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n',
    '2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n',
    '3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R /F2 5 0 R >> >> /Contents 6 0 R >>\nendobj\n',
    '4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n',
    '5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>\nendobj\n',
    `6 0 obj\n<< /Length ${streamBytes} >>\nstream\n${streamContent}endstream\nendobj\n`,
  ];

  let pdf = '%PDF-1.4\n%\xE2\xE3\xCF\xD3\n';
  const offsets: number[] = [0];
  for (const obj of objects) {
    offsets.push(Buffer.byteLength(pdf, 'utf8'));
    pdf += obj;
  }
  const xrefStart = Buffer.byteLength(pdf, 'utf8');
  pdf += `xref\n0 ${objects.length + 1}\n`;
  pdf += '0000000000 65535 f \n';
  for (let i = 1; i <= objects.length; i += 1) {
    pdf += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF\n`;
  return Buffer.from(pdf, 'utf8');
}

export interface EmailPdfResult {
  status: 'sent' | 'not_configured' | 'failed';
  reason?: string;
}

const RESEND_URL = new URL('https://api.resend.com/emails');

function readResendApiKey(env: NodeJS.ProcessEnv): string | null {
  const filePath = env.RESEND_API_KEY_FILE?.trim();
  if (!filePath || filePath === '/dev/null') return null;
  try {
    const key = readFileSync(filePath, 'utf8').trim();
    return key.length >= 16 ? key : null;
  } catch {
    return null;
  }
}

/**
 * Emails the watermarked registration confirmation PDF via the configured Resend adapter/egress.
 * Never throws: returns a clear delivery status so the registration transaction stays committed.
 */
export async function sendRegistrationPdfEmail(
  payload: RegistrationPdfPayload,
  pdfBuffer: Buffer,
  env: NodeJS.ProcessEnv = process.env,
): Promise<EmailPdfResult> {
  const from = env.RESEND_FROM_EMAIL?.trim();
  const apiKey = readResendApiKey(env);
  if (!from || !apiKey) {
    return { status: 'not_configured', reason: 'Email delivery is not configured on this server.' };
  }
  const egressSetting = env.RESEND_EGRESS_ADDRESS?.trim();
  const egress = egressSetting ? parseEgressAddress(egressSetting) : null;
  if (egressSetting && !egress) {
    return { status: 'failed', reason: 'Invalid email egress configuration.' };
  }

  const escapeHtml = (value: string) =>
    value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const companyName = (payload.companyName || DEFAULT_COMPANY_NAME).trim();
  const companyEmail = (payload.companyEmail || from || DEFAULT_COMPANY_EMAIL).trim();
  const safeAppNo = payload.applicationNumber.replace(/[^A-Za-z0-9._-]/g, '_');
  const feeLine = payload.feeStatus === 'waived_nil'
    ? `Fee Payable: Rs. 0 (NIL - Single-Use Coupon ${payload.couponCode || ''} applied)`
    : `Fee: ${payload.feeLabel || 'Standard Form Fee'}`;

  const headers = {
    Authorization: `Bearer ${apiKey}`,
    'Content-Type': 'application/json',
    'Idempotency-Key': `reg-pdf-${safeAppNo}`,
  };
  const body = JSON.stringify({
    from,
    to: [payload.candidateEmail],
    subject: `${companyName} — Registration Confirmation (${payload.applicationNumber})`,
    text: [
      `${companyName} (${companyEmail})`,
      '',
      `Dear ${payload.candidateName},`,
      `Your registration for ${payload.examName} (${payload.examCode}) has been submitted successfully.`,
      `Application Number: ${payload.applicationNumber}`,
      feeLine,
      '',
      'Your official watermarked PDF registration receipt is attached to this email.',
    ].join('\n'),
    html: `<div style="font-family:Arial,sans-serif;max-width:600px;margin:0 auto;color:#1e293b;">
      <div style="background:#29195c;color:#ffffff;padding:18px 22px;border-radius:10px 10px 0 0;">
        <div style="font-size:18px;font-weight:700;">${escapeHtml(companyName)}</div>
        <div style="font-size:12px;color:#d8ccf8;margin-top:2px;">${escapeHtml(companyEmail)}</div>
      </div>
      <div style="border:1px solid #e2e8f0;border-top:0;padding:20px 22px;border-radius:0 0 10px 10px;">
        <p style="margin-top:0;">Dear <strong>${escapeHtml(payload.candidateName)}</strong>,</p>
        <p>Your registration for <strong>${escapeHtml(payload.examName)} (${escapeHtml(payload.examCode)})</strong> has been submitted successfully.</p>
        <p><strong>Application Number:</strong> ${escapeHtml(payload.applicationNumber)}<br/><strong>${escapeHtml(feeLine)}</strong></p>
        <p style="font-size:13px;color:#475569;">Please find your official watermarked PDF registration confirmation attached to this email.</p>
      </div>
    </div>`,
    attachments: [
      {
        filename: `ELTNOY-Registration-${safeAppNo}.pdf`,
        content: pdfBuffer.toString('base64'),
      },
    ],
  });

  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 12_000);
    try {
      const status = egress
        ? await postThroughEgress(egress, RESEND_URL, headers, body, controller.signal)
        : (await fetch(RESEND_URL, { method: 'POST', headers, body, signal: controller.signal })).status;
      if (status >= 200 && status <= 299) {
        return { status: 'sent' };
      }
      return { status: 'failed', reason: `Email provider returned HTTP ${status}.` };
    } finally {
      clearTimeout(timeout);
    }
  } catch (error) {
    return { status: 'failed', reason: error instanceof Error ? error.message : 'Email delivery error.' };
  }
}

export interface OtrRegistrationEmailPayload {
  registrationNumber: string;
  studentName: string;
  email: string;
  organizationName: string;
}

/**
 * Emails the Student One Time Registration (OTR) Registration Number to the candidate
 * so they can sign in with Registration Number + Password to select Test Category,
 * Exam Center, and Paper Language.
 */
export async function sendOtrRegistrationEmail(
  payload: OtrRegistrationEmailPayload,
  env: NodeJS.ProcessEnv = process.env,
): Promise<EmailPdfResult> {
  const from = env.RESEND_FROM_EMAIL?.trim();
  const apiKey = readResendApiKey(env);
  if (!from || !apiKey) {
    return { status: 'not_configured', reason: 'Email delivery is not configured on this server.' };
  }
  const egressSetting = env.RESEND_EGRESS_ADDRESS?.trim();
  const egress = egressSetting ? parseEgressAddress(egressSetting) : null;
  if (egressSetting && !egress) {
    return { status: 'failed', reason: 'Invalid email egress configuration.' };
  }

  const companyName = DEFAULT_COMPANY_NAME;
  const safeRegNo = payload.registrationNumber.replace(/[^A-Za-z0-9._-]/g, '_');
  const safeName = payload.studentName.replace(/[<>&]/g, '');
  const safeOrg = payload.organizationName.replace(/[<>&]/g, '');

  const headers = {
    Authorization: `Bearer ${apiKey}`,
    'Content-Type': 'application/json',
    'Idempotency-Key': `otr-reg-${safeRegNo}`,
  };
  const body = JSON.stringify({
    from,
    to: [payload.email],
    subject: `${safeOrg} — Your OTR Registration Number (${payload.registrationNumber})`,
    text: [
      `Dear ${payload.studentName},`,
      '',
      `Your One Time Registration (OTR) for ${payload.organizationName} is complete.`,
      `Registration Number: ${payload.registrationNumber}`,
      '',
      'Use this Registration Number along with the password you created to sign in on the Student Portal and choose your Test Category, Exam Center, and Paper Language.',
      '',
      `— ${companyName}`,
    ].join('\n'),
    html: `<div style="font-family:Arial,sans-serif;max-width:600px;margin:0 auto;color:#1e293b;">
      <div style="background:#29195c;color:#ffffff;padding:18px 22px;border-radius:10px 10px 0 0;">
        <div style="font-size:18px;font-weight:700;">${safeOrg}</div>
        <div style="font-size:12px;color:#d8ccf8;margin-top:2px;">Student One Time Registration (OTR) · ${companyName}</div>
      </div>
      <div style="border:1px solid #e2e8f0;border-top:0;padding:20px 22px;border-radius:0 0 10px 10px;">
        <p style="margin-top:0;">Dear <strong>${safeName}</strong>,</p>
        <p>Your Student One Time Registration (OTR) profile has been created successfully.</p>
        <div style="background:#f5f3ff;border:1px solid #ddd6fe;border-radius:8px;padding:14px 16px;margin:16px 0;">
          <div style="font-size:11px;text-transform:uppercase;color:#5b21b6;font-weight:700;">Your Registration Number</div>
          <div style="font-size:22px;font-family:monospace;font-weight:900;color:#1e1b4b;margin-top:4px;">${payload.registrationNumber}</div>
        </div>
        <p style="font-size:13px;color:#334155;">Sign in on the Student Portal using this <strong>Registration Number</strong> and the <strong>password</strong> you created to choose your <strong>Test Category</strong>, <strong>Exam Center</strong>, and <strong>Paper Language</strong>.</p>
      </div>
    </div>`,
  });

  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 12_000);
    try {
      const status = egress
        ? await postThroughEgress(egress, RESEND_URL, headers, body, controller.signal)
        : (await fetch(RESEND_URL, { method: 'POST', headers, body, signal: controller.signal })).status;
      if (status >= 200 && status <= 299) {
        return { status: 'sent' };
      }
      return { status: 'failed', reason: `Email provider returned HTTP ${status}.` };
    } finally {
      clearTimeout(timeout);
    }
  } catch (error) {
    return { status: 'failed', reason: error instanceof Error ? error.message : 'Email delivery error.' };
  }
}

export interface ScholarshipOtpEmailPayload {
  email: string;
  studentName: string;
  otpCode: string;
  organizationName: string;
}

/**
 * Emails a 6-digit OTP verification code during NGO Scholarship OTR registration.
 */
export async function sendScholarshipOtpEmail(
  payload: ScholarshipOtpEmailPayload,
  env: NodeJS.ProcessEnv = process.env,
): Promise<EmailPdfResult> {
  const from = env.RESEND_FROM_EMAIL?.trim();
  const apiKey = readResendApiKey(env);
  if (!from || !apiKey) {
    return { status: 'not_configured', reason: 'Email delivery is not configured on this server.' };
  }
  const egressSetting = env.RESEND_EGRESS_ADDRESS?.trim();
  const egress = egressSetting ? parseEgressAddress(egressSetting) : null;
  if (egressSetting && !egress) {
    return { status: 'failed', reason: 'Invalid email egress configuration.' };
  }

  const companyName = DEFAULT_COMPANY_NAME;
  const safeName = payload.studentName.replace(/[<>&]/g, '');
  const safeOrg = payload.organizationName.replace(/[<>&]/g, '');

  const headers = {
    Authorization: `Bearer ${apiKey}`,
    'Content-Type': 'application/json',
    'Idempotency-Key': `sch-otp-${Date.now()}-${payload.otpCode}`,
  };
  const body = JSON.stringify({
    from,
    to: [payload.email],
    subject: `${safeOrg} — Email Verification OTP (${payload.otpCode})`,
    text: [
      `Dear ${payload.studentName},`,
      '',
      `Your 6-digit Email Verification OTP for ${payload.organizationName} Scholarship Examination Portal (OTR) is: ${payload.otpCode}`,
      '',
      'This OTP is valid for 10 minutes. Do not share it with anyone.',
      '',
      `— ${companyName}`,
    ].join('\n'),
    html: `<div style="font-family:Arial,sans-serif;max-width:600px;margin:0 auto;color:#1e293b;">
      <div style="background:#29195c;color:#ffffff;padding:18px 22px;border-radius:10px 10px 0 0;">
        <div style="font-size:18px;font-weight:700;">${safeOrg}</div>
        <div style="font-size:12px;color:#d8ccf8;margin-top:2px;">Scholarship Examination Portal · Email OTP Verification</div>
      </div>
      <div style="border:1px solid #e2e8f0;border-top:0;padding:20px 22px;border-radius:0 0 10px 10px;">
        <p style="margin-top:0;">Dear <strong>${safeName}</strong>,</p>
        <p>Use the 6-digit verification code below to complete your One Time Registration (OTR):</p>
        <div style="background:#f5f3ff;border:1px solid #ddd6fe;border-radius:8px;padding:14px 16px;margin:16px 0;text-align:center;">
          <div style="font-size:11px;text-transform:uppercase;color:#5b21b6;font-weight:700;">Email Verification OTP</div>
          <div style="font-size:28px;letter-spacing:8px;font-family:monospace;font-weight:900;color:#1e1b4b;margin-top:6px;">${payload.otpCode}</div>
        </div>
        <p style="font-size:12px;color:#475569;">This OTP expires in 10 minutes. Powered by ${companyName}.</p>
      </div>
    </div>`,
  });

  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 12_000);
    try {
      const status = egress
        ? await postThroughEgress(egress, RESEND_URL, headers, body, controller.signal)
        : (await fetch(RESEND_URL, { method: 'POST', headers, body, signal: controller.signal })).status;
      if (status >= 200 && status <= 299) {
        return { status: 'sent' };
      }
      return { status: 'failed', reason: `Email provider returned HTTP ${status}.` };
    } finally {
      clearTimeout(timeout);
    }
  } catch (error) {
    return { status: 'failed', reason: error instanceof Error ? error.message : 'Email delivery error.' };
  }
}

export interface PasswordResetOtpEmailPayload {
  email: string;
  studentName: string;
  otpCode: string;
  registrationNumber?: string;
}

/**
 * Emails a 6-digit OTP verification code for Student Forgot Password flow.
 */
export async function sendPasswordResetOtpEmail(
  payload: PasswordResetOtpEmailPayload,
  env: NodeJS.ProcessEnv = process.env,
): Promise<EmailPdfResult> {
  const from = env.RESEND_FROM_EMAIL?.trim();
  const apiKey = readResendApiKey(env);
  if (!from || !apiKey) {
    return { status: 'not_configured', reason: 'Email delivery is not configured on this server.' };
  }
  const egressSetting = env.RESEND_EGRESS_ADDRESS?.trim();
  const egress = egressSetting ? parseEgressAddress(egressSetting) : null;
  if (egressSetting && !egress) {
    return { status: 'failed', reason: 'Invalid email egress configuration.' };
  }

  const companyName = DEFAULT_COMPANY_NAME;
  const safeName = payload.studentName.replace(/[<>&]/g, '');
  const safeReg = payload.registrationNumber ? payload.registrationNumber.replace(/[<>&]/g, '') : '';

  const headers = {
    Authorization: `Bearer ${apiKey}`,
    'Content-Type': 'application/json',
    'Idempotency-Key': `pwd-reset-${Date.now()}-${payload.otpCode}`,
  };
  const body = JSON.stringify({
    from,
    to: [payload.email],
    subject: `${companyName} — Password Reset OTP (${payload.otpCode})`,
    text: [
      `Dear ${payload.studentName},`,
      '',
      `We received a request to reset the password for your Student Portal account${payload.registrationNumber ? ` (${payload.registrationNumber})` : ''}.`,
      `Your 6-digit Password Reset OTP is: ${payload.otpCode}`,
      '',
      'This OTP is valid for 10 minutes. If you did not request a password reset, you can safely ignore this email.',
      '',
      `— ${companyName}`,
    ].join('\n'),
    html: `<div style="font-family:Arial,sans-serif;max-width:600px;margin:0 auto;color:#1e293b;">
      <div style="background:#29195c;color:#ffffff;padding:18px 22px;border-radius:10px 10px 0 0;">
        <div style="font-size:18px;font-weight:700;">${companyName}</div>
        <div style="font-size:12px;color:#d8ccf8;margin-top:2px;">Student Portal · Password Reset Request</div>
      </div>
      <div style="border:1px solid #e2e8f0;border-top:0;padding:20px 22px;border-radius:0 0 10px 10px;">
        <p style="margin-top:0;">Dear <strong>${safeName}</strong>,</p>
        <p>We received a request to reset the password for your Student Portal account${safeReg ? ` (<strong>${safeReg}</strong>)` : ''}.</p>
        <div style="background:#f5f3ff;border:1px solid #ddd6fe;border-radius:8px;padding:14px 16px;margin:16px 0;text-align:center;">
          <div style="font-size:11px;text-transform:uppercase;color:#5b21b6;font-weight:700;">Password Reset OTP</div>
          <div style="font-size:28px;letter-spacing:8px;font-family:monospace;font-weight:900;color:#1e1b4b;margin-top:6px;">${payload.otpCode}</div>
        </div>
        <p style="font-size:12px;color:#475569;">This OTP expires in 10 minutes. If you did not request a password reset, please ignore this email.</p>
      </div>
    </div>`,
  });

  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 12_000);
    try {
      const status = egress
        ? await postThroughEgress(egress, RESEND_URL, headers, body, controller.signal)
        : (await fetch(RESEND_URL, { method: 'POST', headers, body, signal: controller.signal })).status;
      if (status >= 200 && status <= 299) {
        return { status: 'sent' };
      }
      return { status: 'failed', reason: `Email provider returned HTTP ${status}.` };
    } finally {
      clearTimeout(timeout);
    }
  } catch (error) {
    return { status: 'failed', reason: error instanceof Error ? error.message : 'Email delivery error.' };
  }
}

export interface AccountRecoveryEmailPayload {
  email: string;
  studentName: string;
  registrationNumbers: string[];
  applications: Array<{
    applicationNumber: string;
    label: string;
    status: string;
  }>;
}

/**
 * Emails the student's OTR Registration Number(s) and submitted Application Number(s)
 * for the Student Portal "Forgot Application / OTR Number" flow.
 */
export async function sendAccountRecoveryEmail(
  payload: AccountRecoveryEmailPayload,
  env: NodeJS.ProcessEnv = process.env,
): Promise<EmailPdfResult> {
  const from = env.RESEND_FROM_EMAIL?.trim();
  const apiKey = readResendApiKey(env);
  if (!from || !apiKey) {
    return { status: 'not_configured', reason: 'Email delivery is not configured on this server.' };
  }
  const egressSetting = env.RESEND_EGRESS_ADDRESS?.trim();
  const egress = egressSetting ? parseEgressAddress(egressSetting) : null;
  if (egressSetting && !egress) {
    return { status: 'failed', reason: 'Invalid email egress configuration.' };
  }

  const companyName = DEFAULT_COMPANY_NAME;
  const safeName = payload.studentName.replace(/[<>&]/g, '');
  const regList = payload.registrationNumbers.filter(Boolean);
  const appList = payload.applications.filter((item) => Boolean(item.applicationNumber));

  const textLines: string[] = [
    `Dear ${payload.studentName},`,
    '',
    'Here are the registration and application details linked to your Student Portal account:',
    '',
  ];
  if (regList.length > 0) {
    textLines.push(`OTR / Registration Number(s): ${regList.join(', ')}`);
  }
  if (appList.length > 0) {
    textLines.push('', 'Submitted Application Number(s):');
    for (const app of appList) {
      textLines.push(`- ${app.applicationNumber} (${app.label} — ${app.status})`);
    }
  }
  textLines.push(
    '',
    'You can use your Registration Number, Email, or Mobile Number with your password to sign in on the Student Portal.',
    '',
    `— ${companyName}`,
  );

  const regHtml = regList.length > 0
    ? `<div style="background:#f5f3ff;border:1px solid #ddd6fe;border-radius:8px;padding:14px 16px;margin:16px 0;">
        <div style="font-size:11px;text-transform:uppercase;color:#5b21b6;font-weight:700;">OTR / Registration Number${regList.length > 1 ? 's' : ''}</div>
        <div style="font-size:20px;font-family:monospace;font-weight:900;color:#1e1b4b;margin-top:6px;">${regList.map((r) => r.replace(/[<>&]/g, '')).join('<br/>')}</div>
      </div>`
    : '';

  const appHtml = appList.length > 0
    ? `<div style="margin:16px 0;">
        <div style="font-size:12px;text-transform:uppercase;color:#475569;font-weight:700;margin-bottom:8px;">Submitted Application Number${appList.length > 1 ? 's' : ''}</div>
        <table style="width:100%;border-collapse:collapse;font-size:13px;">
          <thead>
            <tr style="background:#f8fafc;border-bottom:1px solid #e2e8f0;">
              <th style="text-align:left;padding:8px 10px;color:#334155;">Application No.</th>
              <th style="text-align:left;padding:8px 10px;color:#334155;">Program / Exam</th>
              <th style="text-align:left;padding:8px 10px;color:#334155;">Status</th>
            </tr>
          </thead>
          <tbody>
            ${appList.map((app) => `<tr style="border-bottom:1px solid #f1f5f9;">
              <td style="padding:8px 10px;font-family:monospace;font-weight:700;color:#1e1b4b;">${app.applicationNumber.replace(/[<>&]/g, '')}</td>
              <td style="padding:8px 10px;color:#334155;">${app.label.replace(/[<>&]/g, '')}</td>
              <td style="padding:8px 10px;color:#475569;text-transform:capitalize;">${app.status.replace(/[<>&]/g, '')}</td>
            </tr>`).join('')}
          </tbody>
        </table>
      </div>`
    : '';

  const headers = {
    Authorization: `Bearer ${apiKey}`,
    'Content-Type': 'application/json',
    'Idempotency-Key': `acct-rec-${Date.now()}-${payload.email.replace(/[^A-Za-z0-9]/g, '').slice(0, 16)}`,
  };
  const body = JSON.stringify({
    from,
    to: [payload.email],
    subject: `${companyName} — Your Application & OTR Registration Details`,
    text: textLines.join('\n'),
    html: `<div style="font-family:Arial,sans-serif;max-width:600px;margin:0 auto;color:#1e293b;">
      <div style="background:#29195c;color:#ffffff;padding:18px 22px;border-radius:10px 10px 0 0;">
        <div style="font-size:18px;font-weight:700;">${companyName}</div>
        <div style="font-size:12px;color:#d8ccf8;margin-top:2px;">Student Portal · Application &amp; OTR Recovery</div>
      </div>
      <div style="border:1px solid #e2e8f0;border-top:0;padding:20px 22px;border-radius:0 0 10px 10px;">
        <p style="margin-top:0;">Dear <strong>${safeName}</strong>,</p>
        <p>Here are the registration and application details linked to your Student Portal account:</p>
        ${regHtml}
        ${appHtml}
        <p style="font-size:12px;color:#475569;margin-bottom:0;">Use your Registration Number, Email, or Mobile Number with your password to sign in on the Student Portal.</p>
      </div>
    </div>`,
  });

  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 12_000);
    try {
      const status = egress
        ? await postThroughEgress(egress, RESEND_URL, headers, body, controller.signal)
        : (await fetch(RESEND_URL, { method: 'POST', headers, body, signal: controller.signal })).status;
      if (status >= 200 && status <= 299) {
        return { status: 'sent' };
      }
      return { status: 'failed', reason: `Email provider returned HTTP ${status}.` };
    } finally {
      clearTimeout(timeout);
    }
  } catch (error) {
    return { status: 'failed', reason: error instanceof Error ? error.message : 'Email delivery error.' };
  }
}

export interface VolunteerOtpEmailPayload {
  email: string;
  fullName: string;
  otpCode: string;
  organizationName: string;
}

/**
 * Emails a 6-digit OTP verification code during NGO Volunteer Registration.
 */
export async function sendVolunteerOtpEmail(
  payload: VolunteerOtpEmailPayload,
  env: NodeJS.ProcessEnv = process.env,
): Promise<EmailPdfResult> {
  const from = env.RESEND_FROM_EMAIL?.trim();
  const apiKey = readResendApiKey(env);
  if (!from || !apiKey) {
    return { status: 'not_configured', reason: 'Email delivery is not configured on this server.' };
  }
  const egressSetting = env.RESEND_EGRESS_ADDRESS?.trim();
  const egress = egressSetting ? parseEgressAddress(egressSetting) : null;
  if (egressSetting && !egress) {
    return { status: 'failed', reason: 'Invalid email egress configuration.' };
  }

  const companyName = DEFAULT_COMPANY_NAME;
  const safeName = (payload.fullName || 'Volunteer').replace(/[<>&]/g, '');
  const safeOrg = payload.organizationName.replace(/[<>&]/g, '');

  const headers = {
    Authorization: `Bearer ${apiKey}`,
    'Content-Type': 'application/json',
    'Idempotency-Key': `vol-otp-${Date.now()}-${payload.otpCode}`,
  };
  const body = JSON.stringify({
    from,
    to: [payload.email],
    subject: `${safeOrg} — Volunteer Email Verification OTP (${payload.otpCode})`,
    text: [
      `Dear ${payload.fullName || 'Volunteer'},`,
      '',
      `Your 6-digit Email Verification OTP for ${payload.organizationName} Volunteer Registration is: ${payload.otpCode}`,
      '',
      'This OTP is valid for 10 minutes. Do not share it with anyone.',
      '',
      `— ${companyName}`,
    ].join('\n'),
    html: `<div style="font-family:Arial,sans-serif;max-width:600px;margin:0 auto;color:#1e293b;">
      <div style="background:#581c87;color:#ffffff;padding:18px 22px;border-radius:10px 10px 0 0;">
        <div style="font-size:18px;font-weight:700;">${safeOrg}</div>
        <div style="font-size:12px;color:#e9d5ff;margin-top:2px;">Volunteer Registration Portal · Email OTP Verification</div>
      </div>
      <div style="border:1px solid #e2e8f0;border-top:0;padding:20px 22px;border-radius:0 0 10px 10px;">
        <p style="margin-top:0;">Dear <strong>${safeName}</strong>,</p>
        <p>Use the 6-digit verification code below to verify your email address for Volunteer Registration:</p>
        <div style="background:#faf5ff;border:1px solid #e9d5ff;border-radius:8px;padding:14px 16px;margin:16px 0;text-align:center;">
          <div style="font-size:11px;text-transform:uppercase;color:#6b21a8;font-weight:700;">Email Verification OTP</div>
          <div style="font-size:28px;letter-spacing:8px;font-family:monospace;font-weight:900;color:#3b0764;margin-top:6px;">${payload.otpCode}</div>
        </div>
        <p style="font-size:12px;color:#475569;">This OTP expires in 10 minutes. Powered by ${companyName}.</p>
      </div>
    </div>`,
  });

  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 12_000);
    try {
      const status = egress
        ? await postThroughEgress(egress, RESEND_URL, headers, body, controller.signal)
        : (await fetch(RESEND_URL, { method: 'POST', headers, body, signal: controller.signal })).status;
      if (status >= 200 && status <= 299) {
        return { status: 'sent' };
      }
      return { status: 'failed', reason: `Email provider returned HTTP ${status}.` };
    } finally {
      clearTimeout(timeout);
    }
  } catch (error) {
    return { status: 'failed', reason: error instanceof Error ? error.message : 'Email delivery error.' };
  }
}

export interface VolunteerRegistrationDetailsEmailPayload {
  email: string;
  fullName: string;
  volunteerCode: string;
  username: string;
  mobile: string;
  state: string;
  district: string;
  workAreas: string[];
  feeInr: number;
  organizationName: string;
}

/**
 * Emails volunteer registration details (Volunteer ID, username, selected work areas, fee status)
 * upon successful Volunteer Registration.
 */
export async function sendVolunteerRegistrationDetailsEmail(
  payload: VolunteerRegistrationDetailsEmailPayload,
  env: NodeJS.ProcessEnv = process.env,
): Promise<EmailPdfResult> {
  const from = env.RESEND_FROM_EMAIL?.trim();
  const apiKey = readResendApiKey(env);
  if (!from || !apiKey) {
    return { status: 'not_configured', reason: 'Email delivery is not configured on this server.' };
  }
  const egressSetting = env.RESEND_EGRESS_ADDRESS?.trim();
  const egress = egressSetting ? parseEgressAddress(egressSetting) : null;
  if (egressSetting && !egress) {
    return { status: 'failed', reason: 'Invalid email egress configuration.' };
  }

  const companyName = DEFAULT_COMPANY_NAME;
  const safeName = payload.fullName.replace(/[<>&]/g, '');
  const safeOrg = payload.organizationName.replace(/[<>&]/g, '');
  const safeUsername = payload.username.replace(/[<>&]/g, '');
  const safeCode = payload.volunteerCode.replace(/[<>&]/g, '');
  const safeMobile = payload.mobile.replace(/[<>&]/g, '');
  const locationText = [payload.district, payload.state].filter(Boolean).join(', ') || 'Not specified';
  const safeLocation = locationText.replace(/[<>&]/g, '');
  const areasText = payload.workAreas.length > 0 ? payload.workAreas.join(', ') : 'General Volunteering';
  const safeAreas = areasText.replace(/[<>&]/g, '');

  const headers = {
    Authorization: `Bearer ${apiKey}`,
    'Content-Type': 'application/json',
    'Idempotency-Key': `vol-reg-${safeCode}`,
  };
  const body = JSON.stringify({
    from,
    to: [payload.email],
    subject: `${safeOrg} — Volunteer Registration Details (${safeCode})`,
    text: [
      `Dear ${payload.fullName},`,
      '',
      `Thank you for registering as a volunteer with ${payload.organizationName}!`,
      '',
      `Volunteer ID: ${payload.volunteerCode}`,
      `Portal Username: ${payload.username}`,
      `Email: ${payload.email}`,
      `Mobile: ${payload.mobile}`,
      `Location: ${locationText}`,
      `Selected Work Areas: ${areasText}`,
      `Registration Form Fee: Rs. ${payload.feeInr} (ELTNOY UPI Payment — credited to institute wallet upon verification)`,
      '',
      'Please complete the UPI QR payment step and submit your UTR number if you have not already done so.',
      '',
      `— ${companyName}`,
    ].join('\n'),
    html: `<div style="font-family:Arial,sans-serif;max-width:600px;margin:0 auto;color:#1e293b;">
      <div style="background:#581c87;color:#ffffff;padding:18px 22px;border-radius:10px 10px 0 0;">
        <div style="font-size:18px;font-weight:700;">${safeOrg}</div>
        <div style="font-size:12px;color:#e9d5ff;margin-top:2px;">Volunteer Registration Confirmation · Powered by ${companyName}</div>
      </div>
      <div style="border:1px solid #e2e8f0;border-top:0;padding:20px 22px;border-radius:0 0 10px 10px;">
        <p style="margin-top:0;">Dear <strong>${safeName}</strong>,</p>
        <p>Your volunteer registration has been created successfully. Here are your registration details:</p>
        <div style="background:#faf5ff;border:1px solid #e9d5ff;border-radius:8px;padding:14px 16px;margin:16px 0;">
          <div style="font-size:11px;text-transform:uppercase;color:#6b21a8;font-weight:700;">Official Volunteer ID</div>
          <div style="font-size:22px;font-family:monospace;font-weight:900;color:#3b0764;margin-top:4px;">${safeCode}</div>
        </div>
        <table style="width:100%;border-collapse:collapse;font-size:13px;margin:14px 0;">
          <tr style="border-bottom:1px solid #f1f5f9;"><td style="padding:7px 8px;color:#64748b;font-weight:700;">Portal Username</td><td style="padding:7px 8px;font-family:monospace;font-weight:700;">${safeUsername}</td></tr>
          <tr style="border-bottom:1px solid #f1f5f9;"><td style="padding:7px 8px;color:#64748b;font-weight:700;">Mobile</td><td style="padding:7px 8px;">${safeMobile}</td></tr>
          <tr style="border-bottom:1px solid #f1f5f9;"><td style="padding:7px 8px;color:#64748b;font-weight:700;">Location</td><td style="padding:7px 8px;">${safeLocation}</td></tr>
          <tr style="border-bottom:1px solid #f1f5f9;"><td style="padding:7px 8px;color:#64748b;font-weight:700;">Work Areas</td><td style="padding:7px 8px;">${safeAreas}</td></tr>
          <tr><td style="padding:7px 8px;color:#64748b;font-weight:700;">Form Fee</td><td style="padding:7px 8px;font-weight:700;color:#087a35;">Rs. ${payload.feeInr} (ELTNOY UPI · Wallet credit upon verification)</td></tr>
        </table>
        <p style="font-size:12px;color:#475569;margin-bottom:0;">Please complete the UPI QR payment step and submit your UTR number to finalize verification.</p>
      </div>
    </div>`,
  });

  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 12_000);
    try {
      const status = egress
        ? await postThroughEgress(egress, RESEND_URL, headers, body, controller.signal)
        : (await fetch(RESEND_URL, { method: 'POST', headers, body, signal: controller.signal })).status;
      if (status >= 200 && status <= 299) {
        return { status: 'sent' };
      }
      return { status: 'failed', reason: `Email provider returned HTTP ${status}.` };
    } finally {
      clearTimeout(timeout);
    }
  } catch (error) {
    return { status: 'failed', reason: error instanceof Error ? error.message : 'Email delivery error.' };
  }
}

export interface MembershipRenewalEmailPayload {
  to: string;
  memberName: string;
  membershipCode: string;
  categoryLabel: string;
  expiredAtText: string;
  organizationName: string;
  renewUrl: string;
}

export async function sendMembershipRenewalReminderEmail(
  payload: MembershipRenewalEmailPayload,
): Promise<{ status: 'sent' | 'not_configured' | 'failed'; reason?: string }> {
  const env = process.env;
  const from = env.RESEND_FROM_EMAIL?.trim() || env.RESEND_FROM?.trim();
  const apiKey = readResendApiKey(env);
  if (!from || !apiKey) {
    return { status: 'not_configured', reason: 'Email delivery is not configured on this server.' };
  }
  const egressSetting = env.RESEND_EGRESS_ADDRESS?.trim();
  const egress = egressSetting ? parseEgressAddress(egressSetting) : null;
  if (egressSetting && !egress) {
    return { status: 'failed', reason: 'Invalid email egress configuration.' };
  }
  const companyName = DEFAULT_COMPANY_NAME;
  const safeOrg = payload.organizationName.replace(/[<>&]/g, '');
  const safeName = payload.memberName.replace(/[<>&]/g, '');
  const safeCode = payload.membershipCode.replace(/[<>&]/g, '');
  const safeCategory = payload.categoryLabel.replace(/[<>&]/g, '');
  const safeExpired = payload.expiredAtText.replace(/[<>&]/g, '');
  const safeRenewUrl = payload.renewUrl.replace(/["'<>]/g, '');

  const headers: Record<string, string> = {
    Authorization: `Bearer ${apiKey}`,
    'Content-Type': 'application/json',
  };
  const body = JSON.stringify({
    from,
    to: [payload.to],
    subject: `${safeOrg} — Membership Certificate Expired (${safeCode}) • Renew Now`,
    text: [
      `Dear ${payload.memberName},`,
      '',
      `Your ${payload.categoryLabel} certificate (${payload.membershipCode}) with ${payload.organizationName} expired on ${payload.expiredAtText}.`,
      '',
      `Renew your membership now to automatically extend your Certificate & ID Card validity:`,
      payload.renewUrl,
      '',
      `— ${payload.organizationName} (${companyName})`,
    ].join('\n'),
    html: `<div style="font-family:Arial,sans-serif;max-width:600px;margin:0 auto;color:#1e293b;">
      <div style="background:#087A35;color:#ffffff;padding:18px 22px;border-radius:10px 10px 0 0;">
        <div style="font-size:18px;font-weight:700;">${safeOrg}</div>
        <div style="font-size:12px;color:#d1fae5;margin-top:2px;">Membership Validity Renewal Notice</div>
      </div>
      <div style="border:1px solid #e2e8f0;border-top:0;padding:22px;border-radius:0 0 10px 10px;">
        <p style="margin-top:0;">Dear <strong>${safeName}</strong>,</p>
        <p>Your <strong>${safeCategory}</strong> certificate validity with <strong>${safeOrg}</strong> has expired on <strong>${safeExpired}</strong>.</p>
        <div style="background:#f0fdf4;border:1px solid #bbf7d0;border-radius:8px;padding:14px 16px;margin:16px 0;">
          <div style="font-size:11px;text-transform:uppercase;color:#166534;font-weight:700;">Membership No.</div>
          <div style="font-size:20px;font-family:monospace;font-weight:900;color:#064e3b;margin-top:4px;">${safeCode}</div>
        </div>
        <p style="font-size:13px;color:#334155;">Click below to sign in to your Member Dashboard and renew your membership. Your Certificate &amp; ID Card validity date will be extended immediately upon renewal.</p>
        <p style="margin:20px 0;">
          <a href="${safeRenewUrl}" style="display:inline-block;background:#087A35;color:#ffffff;text-decoration:none;font-weight:700;padding:12px 22px;border-radius:8px;font-size:14px;">Renew Membership Now</a>
        </p>
        <p style="font-size:11px;color:#64748b;margin-bottom:0;">If the button does not work, open: ${safeRenewUrl}</p>
      </div>
    </div>`,
  });

  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 12_000);
    try {
      const status = egress
        ? await postThroughEgress(egress, RESEND_URL, headers, body, controller.signal)
        : (await fetch(RESEND_URL, { method: 'POST', headers, body, signal: controller.signal })).status;
      if (status >= 200 && status <= 299) {
        return { status: 'sent' };
      }
      return { status: 'failed', reason: `Email provider returned HTTP ${status}.` };
    } finally {
      clearTimeout(timeout);
    }
  } catch (error) {
    return { status: 'failed', reason: error instanceof Error ? error.message : 'Email delivery error.' };
  }
}

export interface GenericReceiptPdfPayload {
  receiptType:
    | 'Donation Receipt'
    | 'Membership Confirmation'
    | 'Live E-Class Enrollment'
    | 'Fee Receipt'
    | 'Launch Submission Request'
    | 'Launch Approval Confirmation'
    | 'Hospital Billing Invoice';
  referenceCode: string;
  organizationName: string;
  organizationRegNo?: string;
  recipientName: string;
  recipientEmail?: string;
  recipientPhone?: string;
  amountLabel: string;
  paymentMode?: string;
  paymentReference?: string;
  statusLabel: string;
  details: Array<{ label: string; value: string }>;
  issuedAt: string;
}

/**
 * Generates a pure-TypeScript A4 PDF 1.4 receipt (zero external dependencies)
 * with diagonal ELTNOY Technology watermark and structured payment/registration details.
 */
export function generateReceiptPdf(payload: GenericReceiptPdfPayload): Buffer {
  const companyName = DEFAULT_COMPANY_NAME;
  const companyEmail = DEFAULT_COMPANY_EMAIL;
  const lines: string[] = [];

  // Full-page light watermark
  lines.push('q');
  lines.push('0.94 0.94 0.97 rg');
  for (let y = 80; y <= 760; y += 170) {
    for (let x = 35; x <= 440; x += 220) {
      lines.push(`BT /F2 20 Tf 0.85 0.52 -0.52 0.85 ${x} ${y} Tm (${pdfEscape(companyName)}) Tj ET`);
    }
  }
  lines.push('Q');

  // Header bar
  const orgTitleSize = payload.organizationName.length > 38 ? 14 : 17;
  lines.push('0.208 0.063 0.471 rg 36 742 523 68 re f');
  lines.push(`1 1 1 rg BT /F2 ${orgTitleSize} Tf 1 0 0 1 52 782 Tm (${pdfEscape(payload.organizationName)}) Tj ET`);
  lines.push(`0.88 0.86 0.98 rg BT /F1 10 Tf 1 0 0 1 52 764 Tm (${pdfEscape(payload.receiptType)}  |  Powered by ${pdfEscape(companyName)}) Tj ET`);
  lines.push(`0.88 0.86 0.98 rg BT /F1 9 Tf 1 0 0 1 52 750 Tm (${pdfEscape(companyEmail)}${payload.organizationRegNo ? `  |  Reg: ${pdfEscape(payload.organizationRegNo)}` : ''}) Tj ET`);

  // Reference & Amount highlight box
  lines.push('0.95 0.97 0.96 rg 36 664 523 64 re f');
  lines.push('0.80 0.88 0.83 RG 1 w 36 664 523 64 re S');
  lines.push(`0.05 0.48 0.21 rg BT /F2 10 Tf 1 0 0 1 52 708 Tm (REFERENCE / RECEIPT NO.) Tj ET`);
  lines.push(`0.06 0.14 0.30 rg BT /F2 16 Tf 1 0 0 1 52 686 Tm (${pdfEscape(payload.referenceCode)}) Tj ET`);
  lines.push(`0.05 0.48 0.21 rg BT /F2 10 Tf 1 0 0 1 360 708 Tm (AMOUNT / FEE) Tj ET`);
  lines.push(`0.06 0.14 0.30 rg BT /F2 16 Tf 1 0 0 1 360 686 Tm (${pdfEscape(payload.amountLabel)}) Tj ET`);

  // Details table
  const rows: Array<{ label: string; value: string }> = [
    { label: 'Recipient Name', value: payload.recipientName },
    ...(payload.recipientEmail ? [{ label: 'Email Address', value: payload.recipientEmail }] : []),
    ...(payload.recipientPhone ? [{ label: 'Mobile Number', value: payload.recipientPhone }] : []),
    { label: 'Status', value: payload.statusLabel },
    ...(payload.paymentMode ? [{ label: 'Payment Mode', value: payload.paymentMode }] : []),
    ...(payload.paymentReference ? [{ label: 'Payment / UTR Ref', value: payload.paymentReference }] : []),
    { label: 'Issued Date', value: payload.issuedAt },
    ...payload.details,
  ];

  let cursorY = 632;
  for (const row of rows.slice(0, 14)) {
    lines.push(`0.92 0.94 0.96 RG 0.5 w 36 ${cursorY - 8} m 559 ${cursorY - 8} l S`);
    lines.push(`0.35 0.40 0.48 rg BT /F2 10 Tf 1 0 0 1 48 ${cursorY} Tm (${pdfEscape(row.label)}) Tj ET`);
    const wrapped = wrapText(row.value || '-', 54).slice(0, 2);
    wrapped.forEach((line, idx) => {
      lines.push(`0.08 0.12 0.20 rg BT /F1 10 Tf 1 0 0 1 210 ${cursorY - idx * 13} Tm (${pdfEscape(line)}) Tj ET`);
    });
    cursorY -= wrapped.length > 1 ? 36 : 26;
    if (cursorY < 110) break;
  }

  // Footer
  lines.push('0.85 0.88 0.92 RG 0.8 w 36 86 m 559 86 l S');
  lines.push(`0.40 0.45 0.52 rg BT /F1 8.5 Tf 1 0 0 1 48 68 Tm (This is a system-generated digital receipt issued via ${pdfEscape(companyName)} - ${pdfEscape(companyEmail)}.) Tj ET`);
  lines.push(`0.40 0.45 0.52 rg BT /F1 8.5 Tf 1 0 0 1 48 54 Tm (Keep Reference No. ${pdfEscape(payload.referenceCode)} safely for verification and future records.) Tj ET`);

  const stream = lines.join('\n');
  const objects: string[] = [
    '1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj',
    '2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj',
    '3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R /F2 5 0 R >> >> /Contents 6 0 R >> endobj',
    '4 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> endobj',
    '5 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >> endobj',
    `6 0 obj << /Length ${Buffer.byteLength(stream, 'utf8')} >> stream\n${stream}\nendstream endobj`,
  ];

  let pdf = '%PDF-1.4\n';
  const offsets: number[] = [0];
  for (const obj of objects) {
    offsets.push(Buffer.byteLength(pdf, 'utf8'));
    pdf += `${obj}\n`;
  }
  const xrefPos = Buffer.byteLength(pdf, 'utf8');
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i <= objects.length; i += 1) {
    pdf += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }
  pdf += `trailer << /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefPos}\n%%EOF\n`;
  return Buffer.from(pdf, 'utf8');
}

export function buildWhatsAppReceiptUrl(phone: string | null | undefined, message: string): string {
  const digits = String(phone || '').replace(/[^0-9]/g, '');
  const normalized = digits.length === 10 ? `91${digits}` : digits;
  const encoded = encodeURIComponent(message.trim());
  return normalized.length >= 11 ? `https://wa.me/${normalized}?text=${encoded}` : `https://wa.me/?text=${encoded}`;
}

export async function sendReceiptEmail(
  payload: GenericReceiptPdfPayload,
  pdfBuffer: Buffer,
): Promise<EmailPdfResult> {
  if (!payload.recipientEmail || !payload.recipientEmail.includes('@')) {
    return { status: 'not_configured', reason: 'Recipient email address is missing.' };
  }
  const env = process.env;
  const from = env.RESEND_FROM_EMAIL?.trim() || env.RESEND_FROM?.trim();
  const apiKey = readResendApiKey(env);
  if (!from || !apiKey) {
    return { status: 'not_configured', reason: 'Email delivery is not configured on this server.' };
  }
  const egressSetting = env.RESEND_EGRESS_ADDRESS?.trim();
  const egress = egressSetting ? parseEgressAddress(egressSetting) : null;
  if (egressSetting && !egress) {
    return { status: 'failed', reason: 'Invalid email egress configuration.' };
  }

  const safeOrg = payload.organizationName.replace(/[<>&]/g, '');
  const safeName = payload.recipientName.replace(/[<>&]/g, '');
  const safeRef = payload.referenceCode.replace(/[<>&]/g, '');
  const safeAmount = payload.amountLabel.replace(/[<>&]/g, '');
  const safeType = payload.receiptType.replace(/[<>&]/g, '');
  const safeStatus = payload.statusLabel.replace(/[<>&]/g, '');
  const detailRowsHtml = payload.details
    .map((d) => `<tr><td style="padding:6px 10px;border-bottom:1px solid #e2e8f0;color:#64748b;font-size:12px;">${d.label.replace(/[<>&]/g, '')}</td><td style="padding:6px 10px;border-bottom:1px solid #e2e8f0;color:#0f172a;font-size:12px;font-weight:700;">${d.value.replace(/[<>&]/g, '')}</td></tr>`)
    .join('');

  const headers: Record<string, string> = {
    Authorization: `Bearer ${apiKey}`,
    'Content-Type': 'application/json',
  };
  const body = JSON.stringify({
    from,
    to: [payload.recipientEmail],
    subject: `${safeOrg} — ${safeType} (${safeRef})`,
    text: [
      `Dear ${payload.recipientName},`,
      '',
      `Thank you! Your ${payload.receiptType} has been generated by ${payload.organizationName}.`,
      `Reference No.: ${payload.referenceCode}`,
      `Amount: ${payload.amountLabel}`,
      `Status: ${payload.statusLabel}`,
      ...payload.details.map((d) => `${d.label}: ${d.value}`),
      '',
      'Your official PDF receipt is attached to this email.',
      `— ${payload.organizationName} (${DEFAULT_COMPANY_NAME})`,
    ].join('\n'),
    html: `<div style="font-family:Arial,sans-serif;max-width:600px;margin:0 auto;color:#1e293b;">
      <div style="background:#351078;color:#ffffff;padding:18px 22px;border-radius:10px 10px 0 0;">
        <div style="font-size:18px;font-weight:700;">${safeOrg}</div>
        <div style="font-size:12px;color:#ddd6fe;margin-top:2px;">${safeType}</div>
      </div>
      <div style="border:1px solid #e2e8f0;border-top:0;padding:22px;border-radius:0 0 10px 10px;">
        <p style="margin-top:0;">Dear <strong>${safeName}</strong>,</p>
        <p>Your official <strong>${safeType}</strong> PDF is attached below.</p>
        <div style="background:#f0fdf4;border:1px solid #bbf7d0;border-radius:8px;padding:14px 16px;margin:16px 0;">
          <div style="font-size:11px;text-transform:uppercase;color:#166534;font-weight:700;">Reference No. · ${safeStatus}</div>
          <div style="font-size:20px;font-family:monospace;font-weight:900;color:#064e3b;margin-top:4px;">${safeRef} — ${safeAmount}</div>
        </div>
        <table style="width:100%;border-collapse:collapse;margin-top:12px;">${detailRowsHtml}</table>
        <p style="font-size:11px;color:#64748b;margin-top:18px;margin-bottom:0;">Issued via ${DEFAULT_COMPANY_NAME} (${DEFAULT_COMPANY_EMAIL}).</p>
      </div>
    </div>`,
    attachments: [
      {
        filename: `Receipt-${payload.referenceCode.replace(/[^A-Za-z0-9._-]/g, '_')}.pdf`,
        content: pdfBuffer.toString('base64'),
      },
    ],
  });

  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 12_000);
    try {
      const status = egress
        ? await postThroughEgress(egress, RESEND_URL, headers, body, controller.signal)
        : (await fetch(RESEND_URL, { method: 'POST', headers, body, signal: controller.signal })).status;
      if (status >= 200 && status <= 299) return { status: 'sent' };
      return { status: 'failed', reason: `Email provider returned HTTP ${status}.` };
    } finally {
      clearTimeout(timeout);
    }
  } catch (error) {
    return { status: 'failed', reason: error instanceof Error ? error.message : 'Email delivery error.' };
  }
}

export interface SuperAdminDigestEmailPayload {
  to: string;
  generatedAtText: string;
  totals: {
    pendingAccounts: number;
    pendingWebsites: number;
    pendingExams: number;
    pendingDonations: number;
    pendingWithdrawals: number;
  };
  topInstitutes: Array<{ name: string; pendingCount: number; summary: string }>;
}

export async function sendSuperAdminDigestEmail(
  payload: SuperAdminDigestEmailPayload,
): Promise<{ status: 'sent' | 'not_configured' | 'failed'; reason?: string }> {
  const env = process.env;
  const from = env.RESEND_FROM_EMAIL?.trim() || env.RESEND_FROM?.trim();
  const apiKey = readResendApiKey(env);
  if (!from || !apiKey) {
    return { status: 'not_configured', reason: 'Email delivery is not configured on this server.' };
  }
  const egressSetting = env.RESEND_EGRESS_ADDRESS?.trim();
  const egress = egressSetting ? parseEgressAddress(egressSetting) : null;
  if (egressSetting && !egress) {
    return { status: 'failed', reason: 'Invalid email egress configuration.' };
  }

  const t = payload.totals;
  const totalPending =
    t.pendingAccounts + t.pendingWebsites + t.pendingExams + t.pendingDonations + t.pendingWithdrawals;
  const rowsHtml = payload.topInstitutes.length
    ? payload.topInstitutes
        .map((i) => `<tr><td style="padding:7px 10px;border-bottom:1px solid #e2e8f0;font-weight:700;color:#0f172a;font-size:12px;">${i.name.replace(/[<>&]/g, '')}</td><td style="padding:7px 10px;border-bottom:1px solid #e2e8f0;color:#b45309;font-weight:800;font-size:12px;">${i.pendingCount}</td><td style="padding:7px 10px;border-bottom:1px solid #e2e8f0;color:#475569;font-size:12px;">${i.summary.replace(/[<>&]/g, '')}</td></tr>`)
        .join('')
    : '<tr><td colspan="3" style="padding:10px;color:#059669;font-size:12px;font-weight:700;">All clear — no pending institution approvals right now!</td></tr>';

  const headers: Record<string, string> = {
    Authorization: `Bearer ${apiKey}`,
    'Content-Type': 'application/json',
  };
  const body = JSON.stringify({
    from,
    to: [payload.to],
    subject: `ELTNOY Super Admin Digest — ${totalPending} Pending Approval${totalPending === 1 ? '' : 's'}`,
    text: [
      `ELTNOY Super Admin Pending Approvals Digest (${payload.generatedAtText})`,
      `Total Pending Items: ${totalPending}`,
      `- Pending Accounts: ${t.pendingAccounts}`,
      `- Pending Websites: ${t.pendingWebsites}`,
      `- Pending Exams: ${t.pendingExams}`,
      `- Pending Donations: ${t.pendingDonations}`,
      `- Pending Withdrawals: ${t.pendingWithdrawals}`,
      '',
      ...payload.topInstitutes.map((i) => `• ${i.name}: ${i.pendingCount} pending (${i.summary})`),
    ].join('\n'),
    html: `<div style="font-family:Arial,sans-serif;max-width:640px;margin:0 auto;color:#1e293b;">
      <div style="background:#1e1b4b;color:#ffffff;padding:18px 22px;border-radius:10px 10px 0 0;">
        <div style="font-size:18px;font-weight:700;">ELTNOY Super Admin — Pending Approvals Digest</div>
        <div style="font-size:12px;color:#c7d2fe;margin-top:2px;">${payload.generatedAtText.replace(/[<>&]/g, '')} · ${totalPending} total item(s)</div>
      </div>
      <div style="border:1px solid #e2e8f0;border-top:0;padding:20px;border-radius:0 0 10px 10px;">
        <p style="margin-top:0;font-size:13px;">
          Accounts: <strong>${t.pendingAccounts}</strong> ·
          Websites: <strong>${t.pendingWebsites}</strong> ·
          Exams: <strong>${t.pendingExams}</strong> ·
          Donations: <strong>${t.pendingDonations}</strong> ·
          Withdrawals: <strong>${t.pendingWithdrawals}</strong>
        </p>
        <table style="width:100%;border-collapse:collapse;margin-top:12px;">
          <thead><tr style="background:#f8fafc;text-align:left;"><th style="padding:7px 10px;font-size:11px;color:#64748b;">Institution</th><th style="padding:7px 10px;font-size:11px;color:#64748b;">Pending</th><th style="padding:7px 10px;font-size:11px;color:#64748b;">Breakdown</th></tr></thead>
          <tbody>${rowsHtml}</tbody>
        </table>
      </div>
    </div>`,
  });

  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 12_000);
    try {
      const status = egress
        ? await postThroughEgress(egress, RESEND_URL, headers, body, controller.signal)
        : (await fetch(RESEND_URL, { method: 'POST', headers, body, signal: controller.signal })).status;
      if (status >= 200 && status <= 299) return { status: 'sent' };
      return { status: 'failed', reason: `Email provider returned HTTP ${status}.` };
    } finally {
      clearTimeout(timeout);
    }
  } catch (error) {
    return { status: 'failed', reason: error instanceof Error ? error.message : 'Email delivery error.' };
  }
}
