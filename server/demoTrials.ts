/**
 * ELTNOY Demo Trial, Time-Slotted Demo Account, Live Meet Presenter CRM,
 * Post-Demo Company Rating, and Super Admin Follow-Up & Deal Close Engine.
 */
import { createHash, randomBytes, randomInt, randomUUID, timingSafeEqual } from 'node:crypto';
import { readFileSync } from 'node:fs';
import express, { type NextFunction, type Request, type RequestHandler, type Response, type Router } from 'express';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import { type AuthenticatedRequest, requireAuth, requireRoles, requireSuperAdmin } from './auth.js';
import { pool } from './db.js';
import { parseEgressAddress, postThroughEgressWithResponse } from './egressTransport.js';
import { verifyNgoLiveHostToken } from './ngoPortal.js';
import { PINNED_SURFACE_HOSTNAMES } from './surface.js';

type QueryClient = { query: typeof pool.query };

const RESEND_URL = new URL('https://api.resend.com/emails');
const OTP_TTL_MS = 10 * 60 * 1000;
const OTP_MAX_ATTEMPTS = 5;

const asyncRoute = (handler: (req: Request, res: Response) => Promise<void>): RequestHandler =>
  (req, res, next: NextFunction) => { handler(req, res).catch(next); };

function normalizeMobile(raw: string): string | null {
  const digits = raw.replace(/\D/g, '');
  if (digits.length === 10 && /^[6-9]/.test(digits)) return digits;
  if (digits.length === 12 && digits.startsWith('91') && /^[6-9]/.test(digits.slice(2))) return digits.slice(2);
  return null;
}

function sha256(value: string): string {
  return createHash('sha256').update(value).digest('hex');
}

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]!);
}

function pdfEscape(input: string): string {
  return input
    .replace(/₹/g, 'Rs. ')
    .replace(/[–—]/g, '-')
    .replace(/[^\x20-\x7E]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/\\/g, '\\\\')
    .replace(/\(/g, '\\(')
    .replace(/\)/g, '\\)');
}

function readResendApiKey(env: NodeJS.ProcessEnv = process.env): string | null {
  const direct = env.RESEND_API_KEY?.trim();
  if (direct && direct.length >= 16) return direct;
  const filePath = env.RESEND_API_KEY_FILE?.trim();
  if (!filePath || filePath === '/dev/null') return null;
  try {
    const key = readFileSync(filePath, 'utf8').trim();
    return key.length >= 16 ? key : null;
  } catch {
    return null;
  }
}

export interface DemoMailResult {
  status: 'sent' | 'not_configured' | 'failed';
  reason?: string;
}

async function sendResendEmail(params: {
  to: string;
  subject: string;
  text: string;
  html: string;
  idempotencyKey?: string;
  attachments?: Array<{ filename: string; content: string }>;
}): Promise<DemoMailResult> {
  const env = process.env;
  const from = env.RESEND_FROM_EMAIL?.trim() || env.RESEND_FROM?.trim();
  const apiKey = readResendApiKey(env);
  if (!from || !apiKey) {
    return { status: 'not_configured', reason: 'Email delivery provider is not configured on this server.' };
  }
  const egressSetting = env.RESEND_EGRESS_ADDRESS?.trim();
  const egress = egressSetting ? parseEgressAddress(egressSetting) : null;
  if (egressSetting && !egress) {
    return { status: 'failed', reason: 'Invalid email egress configuration.' };
  }

  const headers: Record<string, string> = {
    Authorization: `Bearer ${apiKey}`,
    'Content-Type': 'application/json',
    ...(params.idempotencyKey ? { 'Idempotency-Key': params.idempotencyKey } : {}),
  };
  const body = JSON.stringify({
    from,
    to: [params.to],
    subject: params.subject,
    text: params.text,
    html: params.html,
    ...(params.attachments?.length ? { attachments: params.attachments } : {}),
  });

  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 15_000);
    try {
      let status = 0;
      let responseText = '';
      if (egress) {
        const res = await postThroughEgressWithResponse(egress, RESEND_URL, headers, body, controller.signal);
        status = res.status;
        responseText = res.body;
      } else {
        const res = await fetch(RESEND_URL, { method: 'POST', headers, body, signal: controller.signal });
        status = res.status;
        responseText = await res.text().catch(() => '');
      }
      if (status >= 200 && status <= 299) return { status: 'sent' };
      console.error('[demo-trials] Resend email failed:', status, responseText.slice(0, 300));
      return { status: 'failed', reason: `Email provider returned HTTP ${status}.` };
    } finally {
      clearTimeout(timeout);
    }
  } catch (error) {
    const msg = error instanceof Error ? error.message : 'Email delivery error.';
    console.error('[demo-trials] Resend email exception:', msg);
    return { status: 'failed', reason: msg };
  }
}

// ---------------------------------------------------------------------------
// Pure-TypeScript A4 PDF generators for Send PDF (Brochure) & Send Price List
// ---------------------------------------------------------------------------

function buildSimplePdf(title: string, subtitle: string, sections: Array<{ heading: string; lines: string[] }>, footerNote: string): Buffer {
  const cmds: string[] = [];
  cmds.push('q 0.985 0.98 1.0 rg 0 0 595 842 re f Q');
  // Header banner (Royal Purple)
  cmds.push('q 0.23 0.08 0.50 rg 32 738 531 74 re f Q');
  cmds.push('q 0.96 0.72 0.12 rg 32 734 531 4 re f Q');
  cmds.push(`BT /F2 18 Tf 1 1 1 rg 48 784 Td (ELTNOY Technology Pvt. Ltd.) Tj ET`);
  cmds.push(`BT /F1 10 Tf 0.90 0.86 0.99 rg 48 766 Td (${pdfEscape(title)}) Tj ET`);
  cmds.push(`BT /F1 8.5 Tf 0.85 0.80 0.96 rg 48 750 Td (${pdfEscape(subtitle)}) Tj ET`);

  let y = 708;
  for (const sec of sections) {
    if (y < 110) break;
    cmds.push(`q 0.93 0.90 0.99 rg 32 ${y - 6} 531 22 re f Q`);
    cmds.push(`BT /F2 11 Tf 0.23 0.08 0.50 rg 42 ${y + 1} Td (${pdfEscape(sec.heading)}) Tj ET`);
    y -= 24;
    for (const line of sec.lines) {
      if (y < 95) break;
      cmds.push(`BT /F1 9.5 Tf 0.14 0.16 0.24 rg 44 ${y} Td (${pdfEscape(line.slice(0, 92))}) Tj ET`);
      y -= 15;
    }
    y -= 10;
  }

  // Footer
  cmds.push('q 0.84 0.80 0.93 RG 0.8 w 32 68 m 563 68 l S Q');
  cmds.push(`BT /F2 8.5 Tf 0.23 0.08 0.50 rg 32 52 Td (ELTNOY Technology Pvt. Ltd.  |  www.eltnoy.com  |  support@eltnoy.com  |  08062180615) Tj ET`);
  cmds.push(`BT /F1 8 Tf 0.40 0.44 0.54 rg 32 38 Td (${pdfEscape(footerNote)}) Tj ET`);

  const stream = `${cmds.join('\n')}\n`;
  const objects = [
    '1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj',
    '2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj',
    '3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R /F2 5 0 R >> >> /Contents 6 0 R >> endobj',
    '4 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> endobj',
    '5 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >> endobj',
    `6 0 obj << /Length ${Buffer.byteLength(stream, 'utf8')} >> stream\n${stream}endstream endobj`,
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

function generateBrochurePdf(ticket: { fullName: string; orgName: string; orgType: string; ticketNumber: string }): Buffer {
  return buildSimplePdf(
    'Official Product Brochure & Platform Overview',
    `Prepared for ${ticket.fullName} (${ticket.orgName} - ${ticket.orgType}) | Ref: ${ticket.ticketNumber}`,
    [
      {
        heading: '1. About ELTNOY Technology Platform',
        lines: [
          '- India\'s unified cloud ERP, LMS, Live Meet & Online Examination platform.',
          '- Trusted by 5,000+ Institutions, 20 Lakh+ Students, 2 Lakh+ Teachers & Staff.',
          '- 75 Lakh+ Online Exams Conducted | 10 Lakh+ Live Sessions | 99.9% Uptime SLA.',
        ],
      },
      {
        heading: '2. Complete Suite of 8 Integrated Products',
        lines: [
          '- NGO ERP: Member & Volunteer Portals, 80G Receipts, Crowdfunding, CSR Pitch & Scholarship Portal.',
          '- School ERP: Admissions, OTR, Fees & Auto Receipts, Attendance, Timetable, Transport & Hostel.',
          '- Academy ERP: Batch Management, Test Series, Student App, Merit Lists & Fee Ledger.',
          '- LMS & Live E-Class: Recorded Lectures, PDF Notes, Assignments, Online Tests & Cloud Storage.',
          '- Live Meet: Secure HD Classes, Webinars, Screen Sharing & Host Presenter Controls.',
          '- Podcast Studio & Social Media Manager: Multi-channel content scheduling & outreach.',
          '- ELTNOY AI Assistant: 24x7 Automated Helpdesk, Document Utility & Smart Reports.',
        ],
      },
      {
        heading: '3. Key Operational Highlights',
        lines: [
          '- Dedicated Custom Website + Domain Integration (e.g. yourinstitute.org).',
          '- Automated Admit Cards, OMR/CBT Exam Engine, Instant Results & QR Verification.',
          '- Role-Based Access Control (Admin, Staff, Teacher, Volunteer, Student & Parent).',
          '- 24x7 Dedicated Onboarding & Priority WhatsApp / Call Support.',
        ],
      },
    ],
    `Official ELTNOY Demo Brochure | Ticket ${ticket.ticketNumber} | Generated on ${new Date().toISOString().slice(0, 10)}`,
  );
}

function generatePriceListPdf(ticket: { fullName: string; orgName: string; orgType: string; ticketNumber: string }): Buffer {
  return buildSimplePdf(
    'ELTNOY ERP & Digital Solutions — Official Price List (2026-27)',
    `Prepared for ${ticket.fullName} (${ticket.orgName} - ${ticket.orgType}) | Ref: ${ticket.ticketNumber}`,
    [
      {
        heading: '1. Annual & Multi-Year Platform Packages (Excl. 18% GST)',
        lines: [
          '- Starter Plan (1 Year): Rs. 14,999 / year — Website + Basic ERP + Online Forms + Support.',
          '- Growth Plan (1 Year): Rs. 24,999 / year — Full ERP + LMS + Live Meet + Exams + Auto Receipts.',
          '- Enterprise 3-Year Pack: Rs. 59,999 (Save 20%) — All 8 Modules + Custom Domain + Priority SLA.',
          '- Enterprise 5-Year Pack: Rs. 89,999 (Most Popular) — Complete Suite + Custom Branding + AI Assistant.',
        ],
      },
      {
        heading: '2. Sector-Specific Modules Included',
        lines: [
          '- NGO ERP Suite: 80G Donation Portal, Scholarship & Job Forms, Volunteer/Member ID Cards.',
          '- School & Academy ERP: Student/Parent Portal, Fee Management, Attendance, Report Cards, LMS.',
          '- Online Exam & CBT Engine: Auto Admit Card, Merit List, Instant Scorecard & Answer Keys.',
        ],
      },
      {
        heading: '3. Optional Add-Ons & Enterprise Services',
        lines: [
          '- Custom Domain & SSL Setup: Free with 3-Year & 5-Year Plans (Rs. 1,999/yr on Starter).',
          '- Dedicated Android Mobile App (Custom Branded): Rs. 9,999 one-time setup.',
          '- Extra Cloud Recording & LMS Storage: Starts at Rs. 499 / 50 GB.',
          '- Live Exam Quota Packs: Custom volume slabs starting from 500 to 1,00,000+ candidates.',
        ],
      },
      {
        heading: '4. Onboarding & Payment Terms',
        lines: [
          '- Go-live within 24 to 48 hours of package confirmation.',
          '- Free Staff Training Session & Dedicated Account Manager included.',
          '- For custom quotes, reply to support@eltnoy.com or call 08062180615.',
        ],
      },
    ],
    `Official ELTNOY Price List | Ticket ${ticket.ticketNumber} | Prices valid for 15 days from ${new Date().toISOString().slice(0, 10)}`,
  );
}

// ---------------------------------------------------------------------------
// Time-slot parsing & strict window enforcement
// ---------------------------------------------------------------------------

export const DEMO_TIME_SLOTS = [
  { id: '10:00-11:00', label: '10:00 AM – 11:00 AM IST', startHour: 10, startMin: 0, endHour: 11, endMin: 0 },
  { id: '11:00-12:00', label: '11:00 AM – 12:00 PM IST', startHour: 11, startMin: 0, endHour: 12, endMin: 0 },
  { id: '12:00-13:00', label: '12:00 PM – 01:00 PM IST', startHour: 12, startMin: 0, endHour: 13, endMin: 0 },
  { id: '14:00-15:00', label: '02:00 PM – 03:00 PM IST', startHour: 14, startMin: 0, endHour: 15, endMin: 0 },
  { id: '15:00-16:00', label: '03:00 PM – 04:00 PM IST', startHour: 15, startMin: 0, endHour: 16, endMin: 0 },
  { id: '16:00-17:00', label: '04:00 PM – 05:00 PM IST', startHour: 16, startMin: 0, endHour: 17, endMin: 0 },
  { id: '17:00-18:00', label: '05:00 PM – 06:00 PM IST', startHour: 17, startMin: 0, endHour: 18, endMin: 0 },
  { id: '18:00-19:00', label: '06:00 PM – 07:00 PM IST', startHour: 18, startMin: 0, endHour: 19, endMin: 0 },
  { id: '19:00-20:00', label: '07:00 PM – 08:00 PM IST', startHour: 19, startMin: 0, endHour: 20, endMin: 0 },
  { id: '20:00-21:00', label: '08:00 PM – 09:00 PM IST', startHour: 20, startMin: 0, endHour: 21, endMin: 0 },
  { id: '21:00-22:00', label: '09:00 PM – 10:00 PM IST', startHour: 21, startMin: 0, endHour: 22, endMin: 0 },
  { id: 'instant-60m', label: 'Instant 60-Min Demo (Starts Now)', startHour: -1, startMin: 0, endHour: -1, endMin: 0 },
] as const;

export function parseSlotWindow(slotDate: string, slotId: string, now = new Date()): { slotLabel: string; startAt: Date; endAt: Date } | null {
  if (slotId === 'instant-60m') {
    const startAt = new Date(now.getTime());
    const endAt = new Date(now.getTime() + 60 * 60 * 1000);
    const fmt = (d: Date) =>
      d.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true, timeZone: 'Asia/Kolkata' });
    return { slotLabel: `${fmt(startAt)} – ${fmt(endAt)} IST (Instant)`, startAt, endAt };
  }
  const preset = DEMO_TIME_SLOTS.find((s) => s.id === slotId);
  if (preset && preset.startHour >= 0) {
    const pad = (n: number) => String(n).padStart(2, '0');
    const startIso = `${slotDate}T${pad(preset.startHour)}:${pad(preset.startMin)}:00+05:30`;
    const endIso = `${slotDate}T${pad(preset.endHour)}:${pad(preset.endMin)}:00+05:30`;
    const startAt = new Date(startIso);
    const endAt = new Date(endIso);
    if (Number.isNaN(startAt.getTime()) || Number.isNaN(endAt.getTime())) return null;
    return { slotLabel: preset.label, startAt, endAt };
  }
  // Custom HH:MM-HH:MM (IST)
  const match = /^(\d{2}):(\d{2})-(\d{2}):(\d{2})$/.exec(slotId.trim());
  if (!match) return null;
  const startAt = new Date(`${slotDate}T${match[1]}:${match[2]}:00+05:30`);
  const endAt = new Date(`${slotDate}T${match[3]}:${match[4]}:00+05:30`);
  if (Number.isNaN(startAt.getTime()) || Number.isNaN(endAt.getTime()) || endAt <= startAt) return null;
  return { slotLabel: `${match[1]}:${match[2]} – ${match[3]}:${match[4]} IST`, startAt, endAt };
}

export type SlotCheckResult =
  | { allowed: true; remainingSeconds: number }
  | { allowed: false; code: 'DEMO_SLOT_NOT_STARTED' | 'DEMO_SLOT_EXPIRED' | 'DEMO_ALREADY_COMPLETED'; message: string; startsInSeconds?: number };

export function evaluateDemoSlotWindow(
  slotStartAt: Date,
  slotEndAt: Date,
  demoStatus: string,
  now = new Date(),
): SlotCheckResult {
  if (demoStatus === 'completed') {
    return {
      allowed: false,
      code: 'DEMO_ALREADY_COMPLETED',
      message: 'Aapka demo session complete ho chuka hai. Demo khatam hone ke baad login allowed nahi hai.',
    };
  }
  const nowMs = now.getTime();
  const startMs = slotStartAt.getTime();
  const endMs = slotEndAt.getTime();
  if (nowMs < startMs) {
    const startsInSeconds = Math.ceil((startMs - nowMs) / 1000);
    const startDisplay = slotStartAt.toLocaleString('en-IN', {
      day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: true, timeZone: 'Asia/Kolkata',
    });
    return {
      allowed: false,
      code: 'DEMO_SLOT_NOT_STARTED',
      startsInSeconds,
      message: `Aapka Demo Account sirf booked time slot par hi open hoga (${startDisplay} IST se). Usse pehle login nahi hoga.`,
    };
  }
  if (nowMs > endMs) {
    return {
      allowed: false,
      code: 'DEMO_SLOT_EXPIRED',
      message: 'Aapka demo time slot khatam (expire) ho chuka hai. Time nikalne ke baad demo account me login nahi kar sakte.',
    };
  }
  return {
    allowed: true,
    remainingSeconds: Math.max(1, Math.floor((endMs - nowMs) / 1000)),
  };
}

// ---------------------------------------------------------------------------
// Auto-bootstrap schema
// ---------------------------------------------------------------------------

let schemaPromise: Promise<void> | null = null;

async function ensureSchema(db: QueryClient): Promise<void> {
  if (schemaPromise) return schemaPromise;
  schemaPromise = (async () => {
    const check = await db.query<{ t: string | null }>(`SELECT to_regclass('public.demo_trial_otps') AS t`);
    if (!check.rows[0]?.t) {
      await db.query(`
        CREATE TABLE IF NOT EXISTS demo_trial_otps (
          id TEXT PRIMARY KEY,
          email TEXT NOT NULL,
          otp_hash TEXT NOT NULL,
          expires_at TIMESTAMPTZ NOT NULL,
          attempts INTEGER NOT NULL DEFAULT 0,
          verified_at TIMESTAMPTZ,
          verification_token_hash TEXT,
          created_at TIMESTAMPTZ NOT NULL DEFAULT now()
        );
        CREATE INDEX IF NOT EXISTS idx_demo_trial_otps_email ON demo_trial_otps (lower(email), created_at DESC);

        CREATE TABLE IF NOT EXISTS demo_trial_tickets (
          id TEXT PRIMARY KEY,
          ticket_number TEXT NOT NULL UNIQUE,
          full_name TEXT NOT NULL,
          mobile_login_id TEXT NOT NULL,
          demo_pin TEXT NOT NULL,
          email TEXT NOT NULL,
          org_type TEXT NOT NULL,
          org_name TEXT NOT NULL,
          state TEXT NOT NULL,
          district TEXT NOT NULL,
          expected_users TEXT NOT NULL,
          slot_date TEXT NOT NULL,
          slot_label TEXT NOT NULL,
          slot_start_at TIMESTAMPTZ NOT NULL,
          slot_end_at TIMESTAMPTZ NOT NULL,
          meet_room_code TEXT NOT NULL,
          demo_status TEXT NOT NULL DEFAULT 'scheduled',
          deal_status TEXT NOT NULL DEFAULT 'open',
          deal_amount_inr NUMERIC(12, 2),
          deal_plan_name TEXT,
          deal_close_reason TEXT,
          deal_closed_at TIMESTAMPTZ,
          next_followup_at TIMESTAMPTZ,
          next_followup_note TEXT,
          rating_token TEXT NOT NULL,
          rating_stars INTEGER,
          rating_feedback TEXT,
          rated_at TIMESTAMPTZ,
          brochure_sent_at TIMESTAMPTZ,
          price_list_sent_at TIMESTAMPTZ,
          completion_mail_sent_at TIMESTAMPTZ,
          created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
          updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
        );
        CREATE INDEX IF NOT EXISTS idx_demo_trial_tickets_mobile ON demo_trial_tickets (mobile_login_id, created_at DESC);
        CREATE INDEX IF NOT EXISTS idx_demo_trial_tickets_deal ON demo_trial_tickets (deal_status, created_at DESC);

        CREATE TABLE IF NOT EXISTS demo_trial_followups (
          id TEXT PRIMARY KEY,
          ticket_id TEXT NOT NULL REFERENCES demo_trial_tickets(id) ON DELETE CASCADE,
          followup_at TIMESTAMPTZ NOT NULL,
          channel TEXT NOT NULL DEFAULT 'Call',
          note TEXT NOT NULL,
          outcome TEXT,
          created_by_role TEXT NOT NULL,
          created_by_name TEXT NOT NULL,
          created_at TIMESTAMPTZ NOT NULL DEFAULT now()
        );
        CREATE INDEX IF NOT EXISTS idx_demo_trial_followups_ticket ON demo_trial_followups (ticket_id, created_at DESC);

        CREATE TABLE IF NOT EXISTS demo_trial_mail_logs (
          id TEXT PRIMARY KEY,
          ticket_id TEXT NOT NULL REFERENCES demo_trial_tickets(id) ON DELETE CASCADE,
          mail_type TEXT NOT NULL,
          recipient_email TEXT NOT NULL,
          delivery_status TEXT NOT NULL,
          sent_by TEXT,
          created_at TIMESTAMPTZ NOT NULL DEFAULT now()
        );
        CREATE INDEX IF NOT EXISTS idx_demo_trial_mail_logs_ticket ON demo_trial_mail_logs (ticket_id, created_at DESC);
      `);
    }

    const availCheck = await db.query<{ t: string | null }>(`SELECT to_regclass('public.demo_trial_availability_settings') AS t`);
    if (!availCheck.rows[0]?.t) {
      await db.query(`
        CREATE TABLE IF NOT EXISTS demo_trial_availability_settings (
          id TEXT PRIMARY KEY,
          admin_notify_email TEXT,
          instant_demo_enabled BOOLEAN NOT NULL DEFAULT true,
          max_bookings_per_slot INTEGER NOT NULL DEFAULT 1,
          disabled_weekdays JSONB NOT NULL DEFAULT '[]'::jsonb,
          updated_by TEXT,
          updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
        );
        INSERT INTO demo_trial_availability_settings (id, instant_demo_enabled, max_bookings_per_slot, disabled_weekdays)
        VALUES ('default', true, 1, '[]'::jsonb)
        ON CONFLICT (id) DO NOTHING;

        CREATE TABLE IF NOT EXISTS demo_trial_slot_blocks (
          slot_date TEXT NOT NULL,
          slot_id TEXT NOT NULL,
          is_blocked BOOLEAN NOT NULL DEFAULT true,
          note TEXT,
          updated_by TEXT,
          updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
          PRIMARY KEY (slot_date, slot_id)
        );
        CREATE INDEX IF NOT EXISTS idx_demo_trial_slot_blocks_date ON demo_trial_slot_blocks (slot_date);
      `);
    }

    const schedCheck = await db.query<{ t: string | null }>(`SELECT to_regclass('public.live_meet_schedules') AS t`);
    if (!schedCheck.rows[0]?.t) {
      await db.query(`
        CREATE TABLE IF NOT EXISTS live_meet_schedules (
          id TEXT PRIMARY KEY,
          title TEXT NOT NULL,
          meeting_date TEXT NOT NULL,
          meeting_time TEXT NOT NULL,
          room_code TEXT NOT NULL UNIQUE,
          host_name TEXT NOT NULL DEFAULT 'ELTNOY Host',
          status TEXT NOT NULL DEFAULT 'Scheduled',
          created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
          updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
        );
        CREATE INDEX IF NOT EXISTS idx_live_meet_schedules_created ON live_meet_schedules (created_at DESC);
      `);
    }
  })().catch((err) => {
    schemaPromise = null;
    throw err;
  });
  return schemaPromise;
}

// ---------------------------------------------------------------------------
// Live Demo Availability & Admin Notification Email Helpers
// ---------------------------------------------------------------------------

interface DemoAvailabilitySettings {
  adminNotifyEmail: string;
  instantDemoEnabled: boolean;
  maxBookingsPerSlot: number;
  disabledWeekdays: number[];
  updatedBy: string | null;
  updatedAt: string | null;
}

function getTodayIstDate(now = new Date()): string {
  return now.toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
}

function addIstDays(baseDate: string, days: number): string {
  const dt = new Date(`${baseDate}T12:00:00+05:30`);
  dt.setUTCDate(dt.getUTCDate() + days);
  return dt.toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
}

function weekdayOfIstDate(slotDate: string): number {
  const dt = new Date(`${slotDate}T12:00:00+05:30`);
  return dt.getUTCDay();
}

function parseEmailList(raw: string | null | undefined): string[] {
  if (!raw) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const part of raw.split(/[,;\s]+/)) {
    const email = part.trim().toLowerCase();
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) continue;
    if (!seen.has(email)) {
      seen.add(email);
      out.push(email);
    }
  }
  return out;
}

async function getAvailabilitySettings(db: QueryClient): Promise<DemoAvailabilitySettings> {
  const { rows } = await db.query(
    `SELECT admin_notify_email, instant_demo_enabled, max_bookings_per_slot, disabled_weekdays, updated_by, updated_at
       FROM demo_trial_availability_settings
      WHERE id = 'default'
      LIMIT 1`,
  );
  const row = rows[0];
  if (!row) {
    return {
      adminNotifyEmail: '',
      instantDemoEnabled: true,
      maxBookingsPerSlot: 1,
      disabledWeekdays: [],
      updatedBy: null,
      updatedAt: null,
    };
  }
  const rawDays: unknown[] = Array.isArray(row.disabled_weekdays) ? row.disabled_weekdays : [];
  const disabledWeekdays = rawDays
    .map((d: unknown) => Number(d))
    .filter((d: number) => Number.isInteger(d) && d >= 0 && d <= 6);
  return {
    adminNotifyEmail: row.admin_notify_email ? String(row.admin_notify_email) : '',
    instantDemoEnabled: row.instant_demo_enabled !== false,
    maxBookingsPerSlot: Math.max(1, Math.min(20, Number(row.max_bookings_per_slot || 1))),
    disabledWeekdays,
    updatedBy: row.updated_by ? String(row.updated_by) : null,
    updatedAt: row.updated_at ? String(row.updated_at) : null,
  };
}

async function resolveAdminNotificationEmails(
  db: QueryClient,
  settings: DemoAvailabilitySettings,
): Promise<string[]> {
  const fromSettings = parseEmailList(settings.adminNotifyEmail);
  if (fromSettings.length > 0) return fromSettings;

  const fromEnv = parseEmailList([
    process.env.ADMIN_DEMO_NOTIFY_EMAIL,
    process.env.ADMIN_NOTIFICATION_EMAIL,
    process.env.SUPER_ADMIN_EMAIL,
  ].filter(Boolean).join(','));
  if (fromEnv.length > 0) return fromEnv;

  try {
    const { rows } = await db.query(
      `SELECT contact_email, login_id
         FROM users
        WHERE role = 'official' AND is_super_admin = true AND account_status = 'approved'`,
    );
    const fromUsers = parseEmailList(
      rows.flatMap((r) => [r.contact_email, r.login_id]).filter(Boolean).join(','),
    );
    if (fromUsers.length > 0) return fromUsers;
  } catch {
    // Fallback below if users table is unavailable in isolated tests
  }

  return ['support@eltnoy.com'];
}

async function computeDayAvailability(
  db: QueryClient,
  slotDate: string,
  settings: DemoAvailabilitySettings,
  includeTicketDetails: boolean,
  now = new Date(),
) {
  const todayIst = getTodayIstDate(now);
  const weekday = weekdayOfIstDate(slotDate);
  const isWeekdayDisabled = settings.disabledWeekdays.includes(weekday);

  const [blocksRes, ticketsRes] = await Promise.all([
    db.query(
      `SELECT slot_id, is_blocked, note, updated_by, updated_at
         FROM demo_trial_slot_blocks
        WHERE slot_date = $1`,
      [slotDate],
    ),
    db.query(
      `SELECT id, ticket_number, full_name, mobile_login_id, email, org_type, org_name,
              slot_label, slot_start_at, slot_end_at, meet_room_code, demo_status, deal_status
         FROM demo_trial_tickets
        WHERE slot_date = $1
        ORDER BY slot_start_at ASC, created_at ASC`,
      [slotDate],
    ),
  ]);

  const blockMap = new Map<string, { isBlocked: boolean; note: string | null }>();
  for (const b of blocksRes.rows) {
    blockMap.set(String(b.slot_id), {
      isBlocked: Boolean(b.is_blocked),
      note: b.note ? String(b.note) : null,
    });
  }

  const slotRows = DEMO_TIME_SLOTS.map((slot) => {
    const isInstant = slot.id === 'instant-60m';
    const blockInfo = blockMap.get(slot.id);
    const matchedTickets = ticketsRes.rows.filter((t) => {
      const lbl = String(t.slot_label || '');
      if (isInstant) return lbl.includes('(Instant)');
      return lbl === slot.label;
    });
    const bookedCount = matchedTickets.length;
    const capacity = isInstant ? 99 : settings.maxBookingsPerSlot;

    let status: 'available' | 'booked' | 'blocked' | 'past' | 'unavailable' = 'available';
    let note: string | null = blockInfo?.note ?? null;

    if (isInstant) {
      if (!settings.instantDemoEnabled || blockInfo?.isBlocked) {
        status = 'blocked';
        note = note || (!settings.instantDemoEnabled ? 'Instant demo disabled by Super Admin' : 'Blocked by Super Admin');
      } else if (slotDate !== todayIst) {
        status = 'unavailable';
        note = 'Instant demo is only available for today';
      } else if (isWeekdayDisabled) {
        status = 'blocked';
        note = 'Day marked unavailable by Super Admin';
      }
    } else {
      const win = parseSlotWindow(slotDate, slot.id, now);
      if (win && win.endAt.getTime() <= now.getTime()) {
        status = 'past';
      } else if (blockInfo?.isBlocked) {
        status = 'blocked';
        note = note || 'Blocked by Super Admin';
      } else if (isWeekdayDisabled) {
        status = 'blocked';
        note = 'Day marked unavailable by Super Admin';
      } else if (bookedCount >= settings.maxBookingsPerSlot) {
        status = 'booked';
      }
    }

    return {
      id: slot.id,
      label: slot.label,
      isInstant,
      status,
      isBlockedByAdmin: Boolean(blockInfo?.isBlocked),
      bookedCount,
      capacity,
      note,
      ...(includeTicketDetails
        ? {
            bookings: matchedTickets.map((t) => ({
              id: String(t.id),
              ticketNumber: String(t.ticket_number),
              fullName: String(t.full_name),
              mobileLoginId: String(t.mobile_login_id),
              email: String(t.email),
              orgType: String(t.org_type),
              orgName: String(t.org_name),
              meetRoomCode: String(t.meet_room_code),
              demoStatus: computeEffectiveDemoStatus(t, now),
              dealStatus: String(t.deal_status),
            })),
          }
        : {}),
    };
  });

  const timedSlots = slotRows.filter((s) => !s.isInstant);
  return {
    date: slotDate,
    weekday,
    isWeekdayDisabled,
    instantDemoEnabled: settings.instantDemoEnabled,
    maxBookingsPerSlot: settings.maxBookingsPerSlot,
    availableCount: timedSlots.filter((s) => s.status === 'available').length,
    bookedCount: timedSlots.reduce((sum, s) => sum + s.bookedCount, 0),
    blockedCount: timedSlots.filter((s) => s.status === 'blocked').length,
    slots: slotRows,
  };
}

function resolvePublicOrigin(req: Request): string {
  const configuredOrigin = process.env.PUBLIC_APP_ORIGIN?.trim();
  if (configuredOrigin) return configuredOrigin.replace(/\/+$/, '');
  const rawHost = (
    req.get('x-eltnoy-original-host')
    || req.get('x-forwarded-host')
    || req.get('host')
    || PINNED_SURFACE_HOSTNAMES.marketing
  ).split(',')[0].trim();
  const hostnameOnly = rawHost.replace(/:\d+$/, '').toLowerCase();
  const adminHost = (process.env.SURFACE_ADMIN_HOST || PINNED_SURFACE_HOSTNAMES.admin).trim().toLowerCase();
  const marketingHost = (process.env.SURFACE_MARKETING_HOST || PINNED_SURFACE_HOSTNAMES.marketing).trim().toLowerCase();
  if (hostnameOnly === adminHost || hostnameOnly.startsWith('admin.')) {
    return `https://${marketingHost}`;
  }
  const proto = req.protocol === 'https' || req.get('x-forwarded-proto') === 'https' ? 'https' : 'http';
  return `${proto}://${rawHost}`;
}

function formatSlotIst(start: Date, end: Date): string {
  const datePart = start.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata' });
  const t1 = start.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true, timeZone: 'Asia/Kolkata' });
  const t2 = end.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true, timeZone: 'Asia/Kolkata' });
  return `${datePart}, ${t1} – ${t2} IST`;
}

function computeEffectiveDemoStatus(row: Record<string, unknown>, now = new Date()): string {
  const raw = String(row.demo_status || 'scheduled');
  if (raw === 'completed') return 'completed';
  const start = new Date(String(row.slot_start_at));
  const end = new Date(String(row.slot_end_at));
  if (now > end) return 'expired';
  if (now >= start && now <= end) return raw === 'live' ? 'live' : 'active_window';
  return 'scheduled';
}

function serializeTicket(row: Record<string, unknown>) {
  return {
    id: String(row.id),
    ticketNumber: String(row.ticket_number),
    fullName: String(row.full_name),
    mobileLoginId: String(row.mobile_login_id),
    demoPin: String(row.demo_pin),
    email: String(row.email),
    orgType: String(row.org_type),
    orgName: String(row.org_name),
    state: String(row.state),
    district: String(row.district),
    expectedUsers: String(row.expected_users),
    slotDate: String(row.slot_date),
    slotLabel: String(row.slot_label),
    slotStartAt: row.slot_start_at,
    slotEndAt: row.slot_end_at,
    meetRoomCode: String(row.meet_room_code),
    demoStatus: computeEffectiveDemoStatus(row),
    rawDemoStatus: String(row.demo_status),
    dealStatus: String(row.deal_status),
    dealAmountInr: row.deal_amount_inr !== null && row.deal_amount_inr !== undefined ? Number(row.deal_amount_inr) : null,
    dealPlanName: row.deal_plan_name ? String(row.deal_plan_name) : null,
    dealCloseReason: row.deal_close_reason ? String(row.deal_close_reason) : null,
    dealClosedAt: row.deal_closed_at ?? null,
    nextFollowupAt: row.next_followup_at ?? null,
    nextFollowupNote: row.next_followup_note ? String(row.next_followup_note) : null,
    ratingStars: row.rating_stars !== null && row.rating_stars !== undefined ? Number(row.rating_stars) : null,
    ratingFeedback: row.rating_feedback ? String(row.rating_feedback) : null,
    ratedAt: row.rated_at ?? null,
    brochureSentAt: row.brochure_sent_at ?? null,
    priceListSentAt: row.price_list_sent_at ?? null,
    completionMailSentAt: row.completion_mail_sent_at ?? null,
    followupCount: row.followup_count !== undefined ? Number(row.followup_count) : undefined,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

// ---------------------------------------------------------------------------
// Router Factory
// ---------------------------------------------------------------------------

export function createDemoTrialsRouter(database: QueryClient = pool): Router {
  const router = express.Router();

  const publicDemoLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 60,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: { error: 'Too many demo requests. Please try again in a few minutes.' },
  });

  // 0. Public Live Demo Slot Availability for a selected date (YYYY-MM-DD)
  router.get('/public/demo-trials/availability', publicDemoLimiter, asyncRoute(async (req, res) => {
    await ensureSchema(database);
    const rawDate = String(req.query.date || '').trim();
    const slotDate = /^\d{4}-\d{2}-\d{2}$/.test(rawDate) ? rawDate : getTodayIstDate();
    const settings = await getAvailabilitySettings(database);
    const day = await computeDayAvailability(database, slotDate, settings, false);
    res.json(day);
  }));

  // 1. Send 6-digit Email OTP before Demo Account creation
  router.post('/public/demo-trials/send-otp', publicDemoLimiter, asyncRoute(async (req, res) => {
    await ensureSchema(database);
    const parsed = z.object({
      email: z.string().trim().email('Enter a valid email address.').max(254),
      fullName: z.string().trim().max(120).optional(),
    }).safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid email address.' });
      return;
    }

    const email = parsed.data.email.toLowerCase();
    const otpId = randomUUID();
    const otpCode = String(randomInt(100000, 1_000_000));
    const otpHash = sha256(`${otpId}:${otpCode}`);
    const expiresAt = new Date(Date.now() + OTP_TTL_MS);

    await database.query(
      `INSERT INTO demo_trial_otps (id, email, otp_hash, expires_at) VALUES ($1, $2, $3, $4)`,
      [otpId, email, otpHash, expiresAt.toISOString()],
    );

    const safeName = escapeHtml(parsed.data.fullName?.trim() || 'Guest');
    const mailResult = await sendResendEmail({
      to: email,
      subject: `ELTNOY Free Demo — Email Verification OTP (${otpCode})`,
      idempotencyKey: `demo-otp-${otpId}`,
      text: [
        `Dear ${parsed.data.fullName?.trim() || 'Guest'},`,
        '',
        `Your 6-digit Email Verification OTP to create your ELTNOY ERP Demo Account is: ${otpCode}`,
        'Valid for 10 minutes. Do not share this code with anyone.',
        '',
        '— ELTNOY Technology Pvt. Ltd. (www.eltnoy.com)',
      ].join('\n'),
      html: `<div style="font-family:Arial,sans-serif;max-width:580px;margin:0 auto;color:#1e293b;">
        <div style="background:linear-gradient(135deg,#3b1578,#6d28d9);color:#fff;padding:20px 24px;border-radius:12px 12px 0 0;">
          <div style="font-size:19px;font-weight:800;">ELTNOY® Technology Pvt. Ltd.</div>
          <div style="font-size:12px;color:#e9d5ff;margin-top:3px;">FREE ERP Demo Account · Email OTP Verification</div>
        </div>
        <div style="border:1px solid #e2e8f0;border-top:0;padding:22px 24px;border-radius:0 0 12px 12px;background:#fff;">
          <p style="margin-top:0;">Dear <strong>${safeName}</strong>,</p>
          <p>Use the 6-digit OTP below to verify your email and activate your time-slotted ELTNOY Demo Account:</p>
          <div style="background:#f5f3ff;border:1px solid #ddd6fe;border-radius:10px;padding:16px;text-align:center;margin:18px 0;">
            <div style="font-size:11px;text-transform:uppercase;color:#6d28d9;font-weight:700;">Email Verification OTP</div>
            <div style="font-size:30px;letter-spacing:8px;font-family:monospace;font-weight:900;color:#2e1065;margin-top:6px;">${otpCode}</div>
          </div>
          <p style="font-size:12px;color:#475569;margin-bottom:0;">This OTP expires in 10 minutes. Powered by ELTNOY Technology (www.eltnoy.com).</p>
        </div>
      </div>`,
    });

    if (mailResult.status === 'failed') {
      res.status(503).json({
        ok: false,
        error: `Email OTP send nahi ho paya (${mailResult.reason || 'email delivery error'}). Please check your email address or try again.`,
        emailDelivery: mailResult.status,
      });
      return;
    }

    res.status(200).json({
      ok: true,
      otpId,
      expiresInSeconds: Math.floor(OTP_TTL_MS / 1000),
      emailDelivery: mailResult.status,
      // Only expose dev fallback OTP when mail provider is not configured locally
      ...(mailResult.status === 'not_configured' ? { devOtpPreview: otpCode } : {}),
      message: mailResult.status === 'sent'
        ? `6-digit OTP has been sent to ${email}. Check your inbox or spam folder.`
        : `Email provider not configured in local dev — use OTP ${otpCode} to verify.`,
    });
  }));

  // 2. Verify 6-digit Email OTP
  router.post('/public/demo-trials/verify-otp', publicDemoLimiter, asyncRoute(async (req, res) => {
    await ensureSchema(database);
    const parsed = z.object({
      otpId: z.string().uuid(),
      otpCode: z.string().trim().regex(/^\d{6}$/, 'Enter the 6-digit OTP sent to your email.'),
    }).safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid OTP.' });
      return;
    }

    const { rows } = await database.query(
      `SELECT id, email, otp_hash, expires_at, attempts, verified_at FROM demo_trial_otps WHERE id = $1 LIMIT 1`,
      [parsed.data.otpId],
    );
    const row = rows[0];
    if (!row) {
      res.status(400).json({ error: 'OTP session not found. Please request a new OTP.' });
      return;
    }
    if (new Date(String(row.expires_at)).getTime() <= Date.now()) {
      res.status(400).json({ error: 'OTP has expired. Please request a fresh OTP.' });
      return;
    }
    if (Number(row.attempts) >= OTP_MAX_ATTEMPTS) {
      res.status(429).json({ error: 'Too many wrong OTP attempts. Please request a new OTP.' });
      return;
    }

    const expectedHash = sha256(`${parsed.data.otpId}:${parsed.data.otpCode}`);
    if (expectedHash !== String(row.otp_hash)) {
      await database.query(`UPDATE demo_trial_otps SET attempts = attempts + 1 WHERE id = $1`, [parsed.data.otpId]);
      res.status(400).json({ error: 'Incorrect OTP. Please check your email and try again.' });
      return;
    }

    const verificationToken = randomUUID();
    await database.query(
      `UPDATE demo_trial_otps SET verified_at = now(), verification_token_hash = $2 WHERE id = $1`,
      [parsed.data.otpId, sha256(`${parsed.data.otpId}:${verificationToken}`)],
    );

    res.json({
      ok: true,
      email: String(row.email),
      verificationToken,
      message: 'Email verified successfully! Now choose your demo slot and create your Demo Account.',
    });
  }));

  // 3. Book Demo Slot & Create Time-Slotted Demo Account (Mobile = Login ID) + Send Confirmation Mail
  router.post('/public/demo-trials/book', publicDemoLimiter, asyncRoute(async (req, res) => {
    await ensureSchema(database);
    const parsed = z.object({
      otpId: z.string().uuid(),
      verificationToken: z.string().uuid(),
      fullName: z.string().trim().min(2, 'Full name is required.').max(120),
      mobile: z.string().trim().min(10, 'Enter a valid 10-digit mobile number.').max(20),
      email: z.string().trim().email('Enter a valid email address.').max(254),
      orgType: z.enum(['NGO', 'School', 'Academy', 'Other']),
      orgName: z.string().trim().min(2, 'Organisation / Institute name is required.').max(160),
      state: z.string().trim().min(2, 'State is required.').max(80),
      district: z.string().trim().min(2, 'District is required.').max(80),
      expectedUsers: z.string().trim().min(1, 'Expected users is required.').max(80),
      slotDate: z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/, 'Select a valid demo date.'),
      slotId: z.string().trim().min(3).max(40),
    }).safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Please fill all required fields.' });
      return;
    }

    const data = parsed.data;
    const mobileLoginId = normalizeMobile(data.mobile);
    if (!mobileLoginId) {
      res.status(400).json({ error: 'Enter a valid 10-digit Indian mobile number (becomes your Demo Account ID).' });
      return;
    }
    const email = data.email.toLowerCase();

    // Verify OTP token
    const otpRes = await database.query(
      `SELECT id, email, verified_at, verification_token_hash, expires_at FROM demo_trial_otps WHERE id = $1 LIMIT 1`,
      [data.otpId],
    );
    const otpRow = otpRes.rows[0];
    if (
      !otpRow
      || !otpRow.verified_at
      || String(otpRow.email).toLowerCase() !== email
      || String(otpRow.verification_token_hash) !== sha256(`${data.otpId}:${data.verificationToken}`)
    ) {
      res.status(400).json({ error: 'Please verify your email via OTP before booking your Demo Account.' });
      return;
    }

    const slotWindow = parseSlotWindow(data.slotDate, data.slotId);
    if (!slotWindow) {
      res.status(400).json({ error: 'Invalid demo date or time slot selected.' });
      return;
    }
    if (slotWindow.endAt.getTime() <= Date.now()) {
      res.status(400).json({ error: 'Selected time slot has already passed. Please choose an upcoming time slot or Instant Demo.' });
      return;
    }

    // Enforce Super Admin live demo availability schedule & slot capacity
    const availabilitySettings = await getAvailabilitySettings(database);
    const dayAvailability = await computeDayAvailability(database, data.slotDate, availabilitySettings, false);
    const matchedSlot = dayAvailability.slots.find((s) => s.id === data.slotId);
    if (matchedSlot) {
      if (matchedSlot.status === 'blocked' || matchedSlot.status === 'unavailable') {
        res.status(409).json({
          error: matchedSlot.note
            ? `Yeh demo slot abhi available nahi hai (${matchedSlot.note}). Kripya koi aur available time slot choose karein.`
            : 'Yeh demo slot Super Admin dwara unavailable mark kiya gaya hai. Kripya koi aur available time slot choose karein.',
        });
        return;
      }
      if (matchedSlot.status === 'booked') {
        res.status(409).json({
          error: 'Yeh demo time slot already booked hai. Kripya koi aur available time slot choose karein.',
        });
        return;
      }
    } else if (availabilitySettings.disabledWeekdays.includes(weekdayOfIstDate(data.slotDate))) {
      res.status(409).json({
        error: 'Selected date par Live Demo available nahi hai. Kripya koi aur date choose karein.',
      });
      return;
    }

    const id = randomUUID();
    const todayCompact = new Date().toISOString().slice(0, 10).replace(/-/g, '');
    const ticketNumber = `DEMO-${todayCompact}-${randomInt(1000, 9999)}`;
    const demoPin = String(randomInt(100000, 999999));
    const meetRoomCode = `ELT-DEMO-${randomInt(1000, 9999)}`;
    const ratingToken = randomUUID().replace(/-/g, '');

    const { rows } = await database.query(
      `INSERT INTO demo_trial_tickets (
         id, ticket_number, full_name, mobile_login_id, demo_pin, email,
         org_type, org_name, state, district, expected_users,
         slot_date, slot_label, slot_start_at, slot_end_at, meet_room_code, rating_token
       ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17)
       RETURNING *`,
      [
        id, ticketNumber, data.fullName, mobileLoginId, demoPin, email,
        data.orgType, data.orgName, data.state, data.district, data.expectedUsers,
        data.slotDate, slotWindow.slotLabel, slotWindow.startAt.toISOString(), slotWindow.endAt.toISOString(),
        meetRoomCode, ratingToken,
      ],
    );
    const ticket = rows[0];

    const origin = resolvePublicOrigin(req);
    const liveMeetUrl = `${origin}/live-meet?demoMobile=${encodeURIComponent(mobileLoginId)}&ticket=${encodeURIComponent(ticketNumber)}`;
    const hostMeetUrl = `${origin}/live-meet?hostMode=1&ticket=${encodeURIComponent(ticketNumber)}&room=${encodeURIComponent(meetRoomCode)}`;
    const slotIstText = formatSlotIst(slotWindow.startAt, slotWindow.endAt);

    const mailResult = await sendResendEmail({
      to: email,
      subject: `ELTNOY ERP Demo Confirmed — Ticket ${ticketNumber} (${slotWindow.slotLabel})`,
      idempotencyKey: `demo-confirm-${ticketNumber}`,
      text: [
        `Dear ${data.fullName},`,
        '',
        'Your ELTNOY ERP Free Demo Account has been created and confirmed!',
        '',
        `Ticket Number: ${ticketNumber}`,
        `Demo Account Login ID (Mobile Number): ${mobileLoginId}`,
        `Demo Access PIN: ${demoPin}`,
        `Organisation: ${data.orgName} (${data.orgType})`,
        `Booked Demo Slot: ${slotIstText}`,
        `Live Meet Room Code: ${meetRoomCode}`,
        `Join Demo Portal: ${liveMeetUrl}`,
        '',
        'IMPORTANT: Your Demo Account will open ONLY during your booked time slot. You cannot log in before the slot starts or after the slot ends.',
        '',
        '— ELTNOY Technology Pvt. Ltd. | www.eltnoy.com | support@eltnoy.com | 08062180615',
      ].join('\n'),
      html: `<div style="font-family:Arial,sans-serif;max-width:620px;margin:0 auto;color:#1e293b;">
        <div style="background:linear-gradient(135deg,#2e1065,#6d28d9);color:#fff;padding:22px 26px;border-radius:14px 14px 0 0;">
          <div style="font-size:20px;font-weight:800;">ELTNOY® Technology Pvt. Ltd.</div>
          <div style="font-size:12px;color:#e9d5ff;margin-top:4px;">Your FREE ERP Demo Account is Confirmed!</div>
        </div>
        <div style="border:1px solid #e2e8f0;border-top:0;padding:24px 26px;border-radius:0 0 14px 14px;background:#fff;">
          <p style="margin-top:0;">Dear <strong>${escapeHtml(data.fullName)}</strong>,</p>
          <p>Thank you for booking a live demo of <strong>ELTNOY ERP</strong> for <strong>${escapeHtml(data.orgName)}</strong> (${escapeHtml(data.orgType)}). Your Mobile Number has been activated as your Demo Account Login ID.</p>
          <div style="background:#f5f3ff;border:1px solid #c4b5fd;border-radius:12px;padding:16px 18px;margin:18px 0;">
            <table style="width:100%;border-collapse:collapse;font-size:13px;">
              <tr><td style="padding:6px 0;color:#5b21b6;font-weight:700;">Ticket Number</td><td style="padding:6px 0;font-family:monospace;font-weight:900;color:#1e1b4b;">${ticketNumber}</td></tr>
              <tr><td style="padding:6px 0;color:#5b21b6;font-weight:700;">Demo Account ID (Mobile)</td><td style="padding:6px 0;font-family:monospace;font-weight:900;color:#1e1b4b;">${mobileLoginId}</td></tr>
              <tr><td style="padding:6px 0;color:#5b21b6;font-weight:700;">Demo Access PIN</td><td style="padding:6px 0;font-family:monospace;font-weight:900;color:#1e1b4b;">${demoPin}</td></tr>
              <tr><td style="padding:6px 0;color:#5b21b6;font-weight:700;">Booked Time Slot</td><td style="padding:6px 0;font-weight:800;color:#0f172a;">${escapeHtml(slotIstText)}</td></tr>
              <tr><td style="padding:6px 0;color:#5b21b6;font-weight:700;">Live Meet Room Code</td><td style="padding:6px 0;font-family:monospace;font-weight:700;">${meetRoomCode}</td></tr>
            </table>
          </div>
          <div style="background:#fffbeb;border:1px solid #fde68a;border-radius:10px;padding:12px 14px;font-size:12px;color:#92400e;margin-bottom:18px;">
            <strong>Time-Slot Access Policy:</strong> Your Demo Account will open <strong>strictly within your booked time slot</strong>. Login is automatically disabled before the slot begins and once the slot ends.
          </div>
          <p style="text-align:center;margin:20px 0;">
            <a href="${liveMeetUrl}" style="display:inline-block;background:#6d28d9;color:#fff;text-decoration:none;font-weight:800;padding:12px 24px;border-radius:10px;font-size:14px;">Open ELTNOY Demo Live Meet →</a>
          </p>
          <p style="font-size:11px;color:#64748b;margin-bottom:0;">Need help? Call 08062180615 or write to support@eltnoy.com · www.eltnoy.com</p>
        </div>
      </div>`,
    });

    await database.query(
      `INSERT INTO demo_trial_mail_logs (id, ticket_id, mail_type, recipient_email, delivery_status, sent_by)
       VALUES ($1, $2, 'confirmation', $3, $4, 'system')`,
      [randomUUID(), id, email, mailResult.status],
    );

    // Send automatic Admin Notification Email to configured Super Admin email(s)
    const adminEmails = await resolveAdminNotificationEmails(database, availabilitySettings);
    let adminEmailDelivery: DemoMailResult['status'] = 'not_configured';
    for (const adminEmail of adminEmails) {
      const adminMail = await sendResendEmail({
        to: adminEmail,
        subject: `New Live Demo Registered — ${data.orgName} (${data.orgType}) | ${ticketNumber}`,
        idempotencyKey: `demo-admin-notify-${ticketNumber}-${sha256(adminEmail).slice(0, 12)}`,
        text: [
          'New Live Demo Registration Alert (ELTNOY Technology)',
          '',
          `Ticket Number: ${ticketNumber}`,
          `Visitor Name: ${data.fullName}`,
          `Mobile Number (Demo ID): ${mobileLoginId}`,
          `Email: ${email}`,
          `Organisation: ${data.orgName} (${data.orgType})`,
          `Location: ${data.district}, ${data.state}`,
          `Expected Users: ${data.expectedUsers}`,
          `Booked Demo Slot: ${slotIstText}`,
          `Live Meet Room Code: ${meetRoomCode}`,
          `Demo Access PIN: ${demoPin}`,
          `Admin Host Live Meet Link: ${hostMeetUrl}`,
          `Visitor Join Link: ${liveMeetUrl}`,
          '',
          'Open Super Admin Dashboard -> Demo Trials CRM to view schedule, follow-ups, and availability.',
        ].join('\n'),
        html: `<div style="font-family:Arial,sans-serif;max-width:620px;margin:0 auto;color:#1e293b;">
          <div style="background:linear-gradient(135deg,#1e1b4b,#4c1d95);color:#fff;padding:20px 24px;border-radius:14px 14px 0 0;">
            <div style="font-size:18px;font-weight:800;">New Live Demo Registered!</div>
            <div style="font-size:12px;color:#fde68a;margin-top:4px;">Ticket ${ticketNumber} · ${escapeHtml(data.orgName)} (${escapeHtml(data.orgType)})</div>
          </div>
          <div style="border:1px solid #e2e8f0;border-top:0;padding:22px 24px;border-radius:0 0 14px 14px;background:#fff;">
            <p style="margin-top:0;">A new visitor has registered for a <strong>Live ERP Demo</strong>. Details below:</p>
            <div style="background:#f8fafc;border:1px solid #cbd5e1;border-radius:12px;padding:14px 16px;margin:14px 0;">
              <table style="width:100%;border-collapse:collapse;font-size:13px;">
                <tr><td style="padding:5px 0;color:#475569;font-weight:700;">Ticket Number</td><td style="padding:5px 0;font-family:monospace;font-weight:900;color:#1e1b4b;">${ticketNumber}</td></tr>
                <tr><td style="padding:5px 0;color:#475569;font-weight:700;">Visitor Name</td><td style="padding:5px 0;font-weight:800;">${escapeHtml(data.fullName)}</td></tr>
                <tr><td style="padding:5px 0;color:#475569;font-weight:700;">Mobile (Demo ID)</td><td style="padding:5px 0;font-family:monospace;font-weight:800;">${mobileLoginId}</td></tr>
                <tr><td style="padding:5px 0;color:#475569;font-weight:700;">Email</td><td style="padding:5px 0;">${escapeHtml(email)}</td></tr>
                <tr><td style="padding:5px 0;color:#475569;font-weight:700;">Organisation</td><td style="padding:5px 0;font-weight:800;">${escapeHtml(data.orgName)} (${escapeHtml(data.orgType)})</td></tr>
                <tr><td style="padding:5px 0;color:#475569;font-weight:700;">Location</td><td style="padding:5px 0;">${escapeHtml(data.district)}, ${escapeHtml(data.state)}</td></tr>
                <tr><td style="padding:5px 0;color:#475569;font-weight:700;">Expected Users</td><td style="padding:5px 0;">${escapeHtml(data.expectedUsers)}</td></tr>
                <tr><td style="padding:5px 0;color:#475569;font-weight:700;">Booked Slot (IST)</td><td style="padding:5px 0;font-weight:900;color:#5b21b6;">${escapeHtml(slotIstText)}</td></tr>
                <tr><td style="padding:5px 0;color:#475569;font-weight:700;">Live Meet Room</td><td style="padding:5px 0;font-family:monospace;font-weight:700;">${meetRoomCode} (PIN: ${demoPin})</td></tr>
              </table>
            </div>
            <p style="text-align:center;margin:18px 0 8px;">
              <a href="${hostMeetUrl}" style="display:inline-block;background:#059669;color:#fff;text-decoration:none;font-weight:800;padding:11px 22px;border-radius:10px;font-size:13px;">Attend Live Meet as Admin Host →</a>
            </p>
            <p style="font-size:11px;color:#64748b;margin-bottom:0;">Sent automatically by ELTNOY Live Demo Notification Engine.</p>
          </div>
        </div>`,
      });
      if (adminMail.status === 'sent' || adminEmailDelivery === 'not_configured') {
        adminEmailDelivery = adminMail.status;
      }
      await database.query(
        `INSERT INTO demo_trial_mail_logs (id, ticket_id, mail_type, recipient_email, delivery_status, sent_by)
         VALUES ($1, $2, 'admin_notification', $3, $4, 'system')`,
        [randomUUID(), id, adminEmail, adminMail.status],
      );
    }

    res.status(201).json({
      ok: true,
      ticket: serializeTicket(ticket),
      liveMeetUrl,
      emailDelivery: mailResult.status,
      adminEmailDelivery,
      message: 'Demo Account created successfully! Confirmation details have been emailed to you.',
    });
  }));

  // 4. Strict Time-Slotted Demo Account Login (Mobile Number + optional PIN)
  router.post('/public/demo-trials/login', publicDemoLimiter, asyncRoute(async (req, res) => {
    await ensureSchema(database);
    const parsed = z.object({
      mobile: z.string().trim().min(10, 'Enter your registered 10-digit mobile number.').max(20),
      demoPin: z.string().trim().max(12).optional(),
    }).safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Enter your registered mobile number.' });
      return;
    }

    const mobileLoginId = normalizeMobile(parsed.data.mobile);
    if (!mobileLoginId) {
      res.status(400).json({ error: 'Enter a valid 10-digit mobile number.' });
      return;
    }

    const { rows } = await database.query(
      `SELECT * FROM demo_trial_tickets WHERE mobile_login_id = $1 ORDER BY created_at DESC LIMIT 10`,
      [mobileLoginId],
    );
    if (rows.length === 0) {
      res.status(404).json({
        code: 'DEMO_ACCOUNT_NOT_FOUND',
        error: 'Is mobile number se koi Demo Account booked nahi hai. Pehle Free Demo form bharkar apna time slot book karein.',
      });
      return;
    }

    const enteredPin = parsed.data.demoPin?.trim() || '';
    let ticket = rows[0];
    if (enteredPin.length > 0) {
      const pinMatch = rows.find((r) => String(r.demo_pin) === enteredPin);
      if (!pinMatch) {
        res.status(401).json({
          code: 'INVALID_DEMO_PIN',
          error: 'Galat Demo PIN. Apne confirmation email me bheja gaya 6-digit Demo PIN enter karein.',
        });
        return;
      }
      ticket = pinMatch;
    } else {
      // Prefer a ticket whose booked slot is currently active right now
      const activeTicket = rows.find((r) =>
        evaluateDemoSlotWindow(new Date(String(r.slot_start_at)), new Date(String(r.slot_end_at)), String(r.demo_status)).allowed,
      );
      if (activeTicket) ticket = activeTicket;
    }

    const check = evaluateDemoSlotWindow(
      new Date(String(ticket.slot_start_at)),
      new Date(String(ticket.slot_end_at)),
      String(ticket.demo_status),
    );
    if (!check.allowed) {
      if (check.code === 'DEMO_SLOT_EXPIRED' && String(ticket.demo_status) !== 'expired' && String(ticket.demo_status) !== 'completed') {
        await database.query(`UPDATE demo_trial_tickets SET demo_status = 'expired', updated_at = now() WHERE id = $1`, [ticket.id]);
      }
      res.status(403).json({
        code: check.code,
        error: check.message,
        startsInSeconds: check.startsInSeconds ?? null,
        slotLabel: String(ticket.slot_label),
        slotStartAt: ticket.slot_start_at,
        slotEndAt: ticket.slot_end_at,
        ticketNumber: String(ticket.ticket_number),
      });
      return;
    }

    if (String(ticket.demo_status) === 'scheduled') {
      await database.query(`UPDATE demo_trial_tickets SET demo_status = 'live', updated_at = now() WHERE id = $1`, [ticket.id]);
      ticket.demo_status = 'live';
    }

    res.json({
      ok: true,
      remainingSeconds: check.remainingSeconds,
      demoSession: serializeTicket(ticket),
    });
  }));

  // 5. Public Post-Demo Company Rating — GET ticket info & POST rating
  router.get('/public/demo-trials/rating/:ticketNumber', asyncRoute(async (req, res) => {
    await ensureSchema(database);
    const ticketNumber = String(req.params.ticketNumber || '').trim().toUpperCase();
    const token = String(req.query.token || '').trim();
    const { rows } = await database.query(
      `SELECT ticket_number, full_name, org_name, org_type, slot_label, rating_token, rating_stars, rating_feedback, rated_at
         FROM demo_trial_tickets WHERE upper(ticket_number) = $1 LIMIT 1`,
      [ticketNumber],
    );
    const row = rows[0];
    if (!row || !token || String(row.rating_token) !== token) {
      res.status(404).json({ error: 'Invalid or expired rating link.' });
      return;
    }
    res.json({
      ticketNumber: String(row.ticket_number),
      fullName: String(row.full_name),
      orgName: String(row.org_name),
      orgType: String(row.org_type),
      slotLabel: String(row.slot_label),
      alreadyRated: Boolean(row.rated_at),
      ratingStars: row.rating_stars !== null ? Number(row.rating_stars) : null,
      ratingFeedback: row.rating_feedback ? String(row.rating_feedback) : '',
    });
  }));

  router.post('/public/demo-trials/rating', publicDemoLimiter, asyncRoute(async (req, res) => {
    await ensureSchema(database);
    const parsed = z.object({
      ticketNumber: z.string().trim().min(4).max(40),
      token: z.string().trim().min(10).max(80),
      stars: z.number().int().min(1).max(5),
      feedback: z.string().trim().max(1500).optional().default(''),
    }).safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Please select a star rating between 1 and 5.' });
      return;
    }

    const { rows } = await database.query(
      `UPDATE demo_trial_tickets
          SET rating_stars = $3, rating_feedback = $4, rated_at = now(), updated_at = now()
        WHERE upper(ticket_number) = upper($1) AND rating_token = $2
        RETURNING ticket_number, rating_stars, rating_feedback, rated_at`,
      [parsed.data.ticketNumber, parsed.data.token, parsed.data.stars, parsed.data.feedback],
    );
    if (!rows[0]) {
      res.status(404).json({ error: 'Invalid or expired rating link.' });
      return;
    }
    res.json({ ok: true, rating: rows[0], message: 'Thank you for rating ELTNOY Technology!' });
  }));

  // -------------------------------------------------------------------------
  // Shared helper for sending Brochure PDF / Price List / Completion+Rating mail
  // -------------------------------------------------------------------------
  async function sendDemoDocumentMail(
    ticket: Record<string, unknown>,
    docType: 'brochure_pdf' | 'price_list',
    sentBy: string,
  ): Promise<DemoMailResult> {
    const meta = {
      fullName: String(ticket.full_name),
      orgName: String(ticket.org_name),
      orgType: String(ticket.org_type),
      ticketNumber: String(ticket.ticket_number),
    };
    const isBrochure = docType === 'brochure_pdf';
    const pdfBuffer = isBrochure ? generateBrochurePdf(meta) : generatePriceListPdf(meta);
    const filename = isBrochure
      ? `ELTNOY-ERP-Brochure-${meta.ticketNumber}.pdf`
      : `ELTNOY-Price-List-${meta.ticketNumber}.pdf`;
    const subject = isBrochure
      ? `ELTNOY ERP Product Brochure PDF — ${meta.orgName} (${meta.ticketNumber})`
      : `ELTNOY ERP Official Price List & Packages — ${meta.orgName} (${meta.ticketNumber})`;

    const mailResult = await sendResendEmail({
      to: String(ticket.email),
      subject,
      text: [
        `Dear ${meta.fullName},`,
        '',
        isBrochure
          ? `As discussed during your live ELTNOY ERP demo, please find attached our official ELTNOY Technology Product Brochure PDF for ${meta.orgName}.`
          : `As discussed during your live ELTNOY ERP demo, please find attached our official ELTNOY Plans & Price List PDF for ${meta.orgName}.`,
        '',
        `Demo Ticket Number: ${meta.ticketNumber}`,
        'For quick activation or custom requirements, reply to this email or call 08062180615.',
        '',
        '— ELTNOY Technology Pvt. Ltd. | www.eltnoy.com | support@eltnoy.com',
      ].join('\n'),
      html: `<div style="font-family:Arial,sans-serif;max-width:600px;margin:0 auto;color:#1e293b;">
        <div style="background:linear-gradient(135deg,#2e1065,#6d28d9);color:#fff;padding:20px 24px;border-radius:12px 12px 0 0;">
          <div style="font-size:19px;font-weight:800;">ELTNOY® Technology Pvt. Ltd.</div>
          <div style="font-size:12px;color:#e9d5ff;margin-top:3px;">${isBrochure ? 'Official Product Brochure PDF' : 'Official Plans & Price List PDF'}</div>
        </div>
        <div style="border:1px solid #e2e8f0;border-top:0;padding:22px 24px;border-radius:0 0 12px 12px;background:#fff;">
          <p style="margin-top:0;">Dear <strong>${escapeHtml(meta.fullName)}</strong>,</p>
          <p>${isBrochure
            ? `Thank you for attending the live ELTNOY ERP presentation! Please find attached our complete <strong>Product Brochure PDF</strong> tailored for <strong>${escapeHtml(meta.orgName)}</strong>.`
            : `Thank you for your interest in ELTNOY ERP! Please find attached our <strong>Official Plans & Price List PDF</strong> for <strong>${escapeHtml(meta.orgName)}</strong>.`
          }</p>
          <p style="font-size:13px;background:#f8fafc;border:1px solid #e2e8f0;padding:12px 14px;border-radius:8px;">
            <strong>Ticket Number:</strong> ${meta.ticketNumber}<br/>
            <strong>Attached File:</strong> ${filename}
          </p>
          <p style="font-size:12px;color:#475569;margin-bottom:0;">Need a custom quote? Call <strong>08062180615</strong> or reply to <strong>support@eltnoy.com</strong>.</p>
        </div>
      </div>`,
      attachments: [{ filename, content: pdfBuffer.toString('base64') }],
    });

    await database.query(
      isBrochure
        ? `UPDATE demo_trial_tickets SET brochure_sent_at = now(), updated_at = now() WHERE id = $1`
        : `UPDATE demo_trial_tickets SET price_list_sent_at = now(), updated_at = now() WHERE id = $1`,
      [ticket.id],
    );
    await database.query(
      `INSERT INTO demo_trial_mail_logs (id, ticket_id, mail_type, recipient_email, delivery_status, sent_by)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [randomUUID(), ticket.id, docType, String(ticket.email), mailResult.status, sentBy],
    );
    return mailResult;
  }

  async function completeDemoAndSendRatingMail(
    ticket: Record<string, unknown>,
    req: Request,
    sentBy: string,
  ): Promise<{ mailResult: DemoMailResult; ratingUrl: string }> {
    const origin = resolvePublicOrigin(req);
    const ticketNumber = String(ticket.ticket_number);
    const ratingUrl = `${origin}/demo-rating?ticket=${encodeURIComponent(ticketNumber)}&token=${encodeURIComponent(String(ticket.rating_token))}`;

    await database.query(
      `UPDATE demo_trial_tickets
          SET demo_status = 'completed', completion_mail_sent_at = now(), updated_at = now()
        WHERE id = $1`,
      [ticket.id],
    );

    const mailResult = await sendResendEmail({
      to: String(ticket.email),
      subject: `Thank You for Attending ELTNOY ERP Demo — Rate Your Experience (${ticketNumber})`,
      idempotencyKey: `demo-complete-${ticketNumber}`,
      text: [
        `Dear ${String(ticket.full_name)},`,
        '',
        `Thank you for completing your live ELTNOY ERP demo for ${String(ticket.org_name)}!`,
        `Demo Ticket Number: ${ticketNumber}`,
        '',
        'We would love to hear your feedback. Please take 30 seconds to rate ELTNOY Technology:',
        ratingUrl,
        '',
        'Note: Your time-slotted Demo Account session has now concluded.',
        '',
        '— ELTNOY Technology Pvt. Ltd. | www.eltnoy.com | support@eltnoy.com | 08062180615',
      ].join('\n'),
      html: `<div style="font-family:Arial,sans-serif;max-width:600px;margin:0 auto;color:#1e293b;">
        <div style="background:linear-gradient(135deg,#2e1065,#6d28d9);color:#fff;padding:22px 24px;border-radius:12px 12px 0 0;">
          <div style="font-size:20px;font-weight:800;">Thank You for Attending Your ELTNOY Demo!</div>
          <div style="font-size:12px;color:#e9d5ff;margin-top:4px;">Ticket ${ticketNumber} · ELTNOY® Technology Pvt. Ltd.</div>
        </div>
        <div style="border:1px solid #e2e8f0;border-top:0;padding:24px;border-radius:0 0 12px 12px;background:#fff;">
          <p style="margin-top:0;">Dear <strong>${escapeHtml(String(ticket.full_name))}</strong>,</p>
          <p>Your live demo session for <strong>${escapeHtml(String(ticket.org_name))}</strong> has been completed. We hope you enjoyed experiencing the power of ELTNOY ERP.</p>
          <div style="background:#faf5ff;border:1px solid #d8b4fe;border-radius:12px;padding:18px;text-align:center;margin:20px 0;">
            <div style="font-size:14px;font-weight:800;color:#3b0764;">How was your experience with ELTNOY Technology?</div>
            <div style="font-size:22px;margin:8px 0;">★ ★ ★ ★ ★</div>
            <a href="${ratingUrl}" style="display:inline-block;background:#f59e0b;color:#1e1b4b;text-decoration:none;font-weight:800;padding:12px 24px;border-radius:10px;font-size:14px;margin-top:6px;">Rate ELTNOY Company Now →</a>
          </div>
          <p style="font-size:12px;color:#64748b;margin-bottom:0;">If the button doesn't open, copy this link: ${ratingUrl}</p>
        </div>
      </div>`,
    });

    await database.query(
      `INSERT INTO demo_trial_mail_logs (id, ticket_id, mail_type, recipient_email, delivery_status, sent_by)
       VALUES ($1, $2, 'completion_rating', $3, $4, $5)`,
      [randomUUID(), ticket.id, String(ticket.email), mailResult.status, sentBy],
    );

    return { mailResult, ratingUrl };
  }

  // -------------------------------------------------------------------------
  // 6. Live Meet Host Console Endpoints (Presenter CRM during Live Demo)
  // -------------------------------------------------------------------------
  router.get('/public/demo-trials/live-host/tickets', asyncRoute(async (req, res) => {
    await ensureSchema(database);
    const q = String(req.query.q || '').trim();
    const { rows } = q
      ? await database.query(
        `SELECT t.*, (SELECT count(*)::int FROM demo_trial_followups f WHERE f.ticket_id = t.id) AS followup_count
           FROM demo_trial_tickets t
          WHERE t.ticket_number ILIKE $1 OR t.mobile_login_id ILIKE $1 OR t.full_name ILIKE $1 OR t.org_name ILIKE $1 OR t.email ILIKE $1
          ORDER BY t.created_at DESC LIMIT 30`,
        [`%${q}%`],
      )
      : await database.query(
        `SELECT t.*, (SELECT count(*)::int FROM demo_trial_followups f WHERE f.ticket_id = t.id) AS followup_count
           FROM demo_trial_tickets t
          ORDER BY t.created_at DESC LIMIT 30`,
      );
    res.json({ tickets: rows.map(serializeTicket) });
  }));

  router.post('/public/demo-trials/live-host/:ticketNumber/send-doc', publicDemoLimiter, asyncRoute(async (req, res) => {
    await ensureSchema(database);
    const parsed = z.object({
      docType: z.enum(['brochure_pdf', 'price_list']),
      hostName: z.string().trim().max(120).optional(),
    }).safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid document type.' });
      return;
    }
    const { rows } = await database.query(
      `SELECT * FROM demo_trial_tickets WHERE upper(ticket_number) = upper($1) LIMIT 1`,
      [req.params.ticketNumber],
    );
    if (!rows[0]) {
      res.status(404).json({ error: 'Demo ticket not found.' });
      return;
    }
    const mailResult = await sendDemoDocumentMail(rows[0], parsed.data.docType, parsed.data.hostName || 'Live Meet Host');
    res.json({
      ok: true,
      docType: parsed.data.docType,
      recipientEmail: String(rows[0].email),
      emailDelivery: mailResult.status,
      message: mailResult.status === 'sent'
        ? `${parsed.data.docType === 'brochure_pdf' ? 'Brochure PDF' : 'Price List PDF'} emailed to ${rows[0].email}!`
        : `${parsed.data.docType === 'brochure_pdf' ? 'Brochure PDF' : 'Price List PDF'} logged (${mailResult.reason || mailResult.status}).`,
    });
  }));

  router.post('/public/demo-trials/live-host/:ticketNumber/followups', publicDemoLimiter, asyncRoute(async (req, res) => {
    await ensureSchema(database);
    const parsed = z.object({
      followupAt: z.string().trim().min(8, 'Select next follow-up date & time.'),
      channel: z.enum(['Call', 'WhatsApp', 'Email', 'Live Meet', 'Visit']).default('Call'),
      note: z.string().trim().min(2, 'Enter follow-up notes.').max(1500),
      hostName: z.string().trim().max(120).optional(),
    }).safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid follow-up details.' });
      return;
    }
    const followupDate = new Date(parsed.data.followupAt);
    if (Number.isNaN(followupDate.getTime())) {
      res.status(400).json({ error: 'Invalid follow-up date & time.' });
      return;
    }
    const { rows } = await database.query(
      `SELECT * FROM demo_trial_tickets WHERE upper(ticket_number) = upper($1) LIMIT 1`,
      [req.params.ticketNumber],
    );
    if (!rows[0]) {
      res.status(404).json({ error: 'Demo ticket not found.' });
      return;
    }
    const ticket = rows[0];
    const followupId = randomUUID();
    await database.query(
      `INSERT INTO demo_trial_followups (id, ticket_id, followup_at, channel, note, created_by_role, created_by_name)
       VALUES ($1, $2, $3, $4, $5, 'live_meet_host', $6)`,
      [followupId, ticket.id, followupDate.toISOString(), parsed.data.channel, parsed.data.note, parsed.data.hostName || 'Live Meet Presenter'],
    );
    await database.query(
      `UPDATE demo_trial_tickets
          SET next_followup_at = $2,
              next_followup_note = $3,
              deal_status = CASE WHEN deal_status = 'open' THEN 'follow_up' ELSE deal_status END,
              updated_at = now()
        WHERE id = $1`,
      [ticket.id, followupDate.toISOString(), parsed.data.note],
    );
    res.status(201).json({
      ok: true,
      followupId,
      ticketNumber: String(ticket.ticket_number),
      message: `Next follow-up saved to Super Admin under Ticket ${ticket.ticket_number}!`,
    });
  }));

  router.post('/public/demo-trials/live-host/:ticketNumber/complete', publicDemoLimiter, asyncRoute(async (req, res) => {
    await ensureSchema(database);
    const parsed = z.object({
      hostName: z.string().trim().max(120).optional(),
    }).safeParse(req.body ?? {});
    const hostName = parsed.success ? parsed.data.hostName || 'Live Meet Host' : 'Live Meet Host';
    const { rows } = await database.query(
      `SELECT * FROM demo_trial_tickets WHERE upper(ticket_number) = upper($1) LIMIT 1`,
      [req.params.ticketNumber],
    );
    if (!rows[0]) {
      res.status(404).json({ error: 'Demo ticket not found.' });
      return;
    }
    const { mailResult, ratingUrl } = await completeDemoAndSendRatingMail(rows[0], req, hostName);
    res.json({
      ok: true,
      ticketNumber: String(rows[0].ticket_number),
      emailDelivery: mailResult.status,
      ratingUrl,
      message: mailResult.status === 'sent'
        ? `Demo marked completed & Company Rating email sent to ${rows[0].email}!`
        : `Demo marked completed! Rating link ready (${mailResult.status}).`,
    });
  }));

  // -------------------------------------------------------------------------
  // 7. Super Admin CRM Routes (Unlimited Follow-Ups, Close Deal, Close with Deal)
  // -------------------------------------------------------------------------
  router.get('/admin/demo-trials', requireAuth, requireRoles('official'), requireSuperAdmin, asyncRoute(async (req, res) => {
    await ensureSchema(database);
    const q = String(req.query.q || '').trim();
    const statusFilter = String(req.query.dealStatus || '').trim();
    const params: unknown[] = [];
    const where: string[] = [];
    if (q) {
      params.push(`%${q}%`);
      where.push(`(t.ticket_number ILIKE $${params.length} OR t.mobile_login_id ILIKE $${params.length} OR t.full_name ILIKE $${params.length} OR t.org_name ILIKE $${params.length} OR t.email ILIKE $${params.length})`);
    }
    if (statusFilter && ['open', 'follow_up', 'closed_lost', 'closed_won'].includes(statusFilter)) {
      params.push(statusFilter);
      where.push(`t.deal_status = $${params.length}`);
    }
    const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
    const [ticketsRes, summaryRes] = await Promise.all([
      database.query(
        `SELECT t.*, (SELECT count(*)::int FROM demo_trial_followups f WHERE f.ticket_id = t.id) AS followup_count
           FROM demo_trial_tickets t
           ${whereSql}
          ORDER BY t.created_at DESC LIMIT 500`,
        params,
      ),
      database.query(
        `SELECT
           count(*)::int AS total,
           count(*) FILTER (WHERE deal_status = 'open')::int AS open_count,
           count(*) FILTER (WHERE deal_status = 'follow_up')::int AS followup_count,
           count(*) FILTER (WHERE deal_status = 'closed_won')::int AS won_count,
           count(*) FILTER (WHERE deal_status = 'closed_lost')::int AS lost_count,
           COALESCE(sum(deal_amount_inr) FILTER (WHERE deal_status = 'closed_won'), 0)::numeric AS total_won_inr,
           ROUND(AVG(rating_stars)::numeric, 1) AS avg_rating
         FROM demo_trial_tickets`,
      ),
    ]);
    const s = summaryRes.rows[0] ?? {};
    res.json({
      tickets: ticketsRes.rows.map(serializeTicket),
      summary: {
        total: Number(s.total || 0),
        open: Number(s.open_count || 0),
        followUp: Number(s.followup_count || 0),
        closedWon: Number(s.won_count || 0),
        closedLost: Number(s.lost_count || 0),
        totalWonInr: Number(s.total_won_inr || 0),
        avgRating: s.avg_rating !== null && s.avg_rating !== undefined ? Number(s.avg_rating) : null,
      },
    });
  }));

  // Super Admin Live Demo Availability & Schedule Manager
  router.get('/admin/demo-trials/availability', requireAuth, requireRoles('official'), requireSuperAdmin, asyncRoute(async (req, res) => {
    await ensureSchema(database);
    const rawDate = String(req.query.date || '').trim();
    const todayIst = getTodayIstDate();
    const selectedDate = /^\d{4}-\d{2}-\d{2}$/.test(rawDate) ? rawDate : todayIst;
    const settings = await getAvailabilitySettings(database);
    const resolvedAdminEmails = await resolveAdminNotificationEmails(database, settings);
    const selectedDay = await computeDayAvailability(database, selectedDate, settings, true);
    const upcomingDates = Array.from({ length: 7 }, (_, idx) => addIstDays(todayIst, idx));
    const upcomingDays = await Promise.all(
      upcomingDates.map(async (d) => {
        const day = d === selectedDate
          ? selectedDay
          : await computeDayAvailability(database, d, settings, false);
        return {
          date: day.date,
          weekday: day.weekday,
          isWeekdayDisabled: day.isWeekdayDisabled,
          availableCount: day.availableCount,
          bookedCount: day.bookedCount,
          blockedCount: day.blockedCount,
        };
      }),
    );
    res.json({
      settings,
      resolvedAdminEmails,
      selectedDay,
      upcomingDays,
    });
  }));

  router.put('/admin/demo-trials/availability/settings', requireAuth, requireRoles('official'), requireSuperAdmin, asyncRoute(async (req, res) => {
    await ensureSchema(database);
    const parsed = z.object({
      adminNotifyEmail: z.string().trim().max(500).optional().default(''),
      instantDemoEnabled: z.boolean(),
      maxBookingsPerSlot: z.coerce.number().int().min(1).max(20).default(1),
      disabledWeekdays: z.array(z.number().int().min(0).max(6)).max(7).default([]),
    }).safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid availability settings.' });
      return;
    }
    const rawEmail = parsed.data.adminNotifyEmail.trim();
    if (rawEmail.length > 0 && parseEmailList(rawEmail).length === 0) {
      res.status(400).json({ error: 'Enter at least one valid admin email address (comma-separated for multiple).' });
      return;
    }
    const normalizedEmails = rawEmail.length > 0 ? parseEmailList(rawEmail).join(', ') : null;
    const uniqueDays = Array.from(new Set(parsed.data.disabledWeekdays)).sort((a, b) => a - b);
    const user = (req as AuthenticatedRequest).user;
    await database.query(
      `INSERT INTO demo_trial_availability_settings (
         id, admin_notify_email, instant_demo_enabled, max_bookings_per_slot, disabled_weekdays, updated_by, updated_at
       ) VALUES ('default', $1, $2, $3, $4::jsonb, $5, now())
       ON CONFLICT (id) DO UPDATE SET
         admin_notify_email = EXCLUDED.admin_notify_email,
         instant_demo_enabled = EXCLUDED.instant_demo_enabled,
         max_bookings_per_slot = EXCLUDED.max_bookings_per_slot,
         disabled_weekdays = EXCLUDED.disabled_weekdays,
         updated_by = EXCLUDED.updated_by,
         updated_at = now()`,
      [
        normalizedEmails,
        parsed.data.instantDemoEnabled,
        parsed.data.maxBookingsPerSlot,
        JSON.stringify(uniqueDays),
        user?.name || 'Super Admin',
      ],
    );
    const settings = await getAvailabilitySettings(database);
    const resolvedAdminEmails = await resolveAdminNotificationEmails(database, settings);
    res.json({
      ok: true,
      settings,
      resolvedAdminEmails,
      message: 'Live Demo availability & Admin Notification Email settings saved.',
    });
  }));

  router.put('/admin/demo-trials/availability/slot', requireAuth, requireRoles('official'), requireSuperAdmin, asyncRoute(async (req, res) => {
    await ensureSchema(database);
    const parsed = z.object({
      slotDate: z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/, 'Select a valid date.'),
      slotId: z.string().trim().min(3).max(40),
      isBlocked: z.boolean(),
      note: z.string().trim().max(240).optional().default(''),
    }).safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid slot update.' });
      return;
    }
    if (!DEMO_TIME_SLOTS.some((s) => s.id === parsed.data.slotId)) {
      res.status(400).json({ error: 'Unknown demo time slot.' });
      return;
    }
    const user = (req as AuthenticatedRequest).user;
    await database.query(
      `INSERT INTO demo_trial_slot_blocks (slot_date, slot_id, is_blocked, note, updated_by, updated_at)
       VALUES ($1, $2, $3, $4, $5, now())
       ON CONFLICT (slot_date, slot_id) DO UPDATE SET
         is_blocked = EXCLUDED.is_blocked,
         note = EXCLUDED.note,
         updated_by = EXCLUDED.updated_by,
         updated_at = now()`,
      [
        parsed.data.slotDate,
        parsed.data.slotId,
        parsed.data.isBlocked,
        parsed.data.note || null,
        user?.name || 'Super Admin',
      ],
    );
    const settings = await getAvailabilitySettings(database);
    const selectedDay = await computeDayAvailability(database, parsed.data.slotDate, settings, true);
    res.json({
      ok: true,
      selectedDay,
      message: parsed.data.isBlocked ? 'Slot marked Unavailable (Blocked).' : 'Slot marked Available for Live Demo.',
    });
  }));

  router.get('/admin/demo-trials/:id', requireAuth, requireRoles('official'), requireSuperAdmin, asyncRoute(async (req, res) => {
    await ensureSchema(database);
    const [ticketRes, followupsRes, mailsRes] = await Promise.all([
      database.query(`SELECT * FROM demo_trial_tickets WHERE id = $1 LIMIT 1`, [req.params.id]),
      database.query(`SELECT * FROM demo_trial_followups WHERE ticket_id = $1 ORDER BY created_at DESC`, [req.params.id]),
      database.query(`SELECT * FROM demo_trial_mail_logs WHERE ticket_id = $1 ORDER BY created_at DESC`, [req.params.id]),
    ]);
    if (!ticketRes.rows[0]) {
      res.status(404).json({ error: 'Demo ticket not found.' });
      return;
    }
    const origin = resolvePublicOrigin(req);
    const row = ticketRes.rows[0];
    res.json({
      ticket: serializeTicket(row),
      ratingUrl: `${origin}/demo-rating?ticket=${encodeURIComponent(String(row.ticket_number))}&token=${encodeURIComponent(String(row.rating_token))}`,
      followups: followupsRes.rows.map((f) => ({
        id: String(f.id),
        followupAt: f.followup_at,
        channel: String(f.channel),
        note: String(f.note),
        outcome: f.outcome ? String(f.outcome) : null,
        createdByRole: String(f.created_by_role),
        createdByName: String(f.created_by_name),
        createdAt: f.created_at,
      })),
      mailLogs: mailsRes.rows.map((m) => ({
        id: String(m.id),
        mailType: String(m.mail_type),
        recipientEmail: String(m.recipient_email),
        deliveryStatus: String(m.delivery_status),
        sentBy: m.sent_by ? String(m.sent_by) : null,
        createdAt: m.created_at,
      })),
    });
  }));

  router.post('/admin/demo-trials/:id/followups', requireAuth, requireRoles('official'), requireSuperAdmin, asyncRoute(async (req, res) => {
    await ensureSchema(database);
    const parsed = z.object({
      followupAt: z.string().trim().min(8),
      channel: z.enum(['Call', 'WhatsApp', 'Email', 'Live Meet', 'Visit']).default('Call'),
      note: z.string().trim().min(2).max(1500),
      outcome: z.string().trim().max(300).optional(),
    }).safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid follow-up.' });
      return;
    }
    const followupDate = new Date(parsed.data.followupAt);
    if (Number.isNaN(followupDate.getTime())) {
      res.status(400).json({ error: 'Invalid follow-up date/time.' });
      return;
    }
    const { rows } = await database.query(`SELECT id, ticket_number FROM demo_trial_tickets WHERE id = $1 LIMIT 1`, [req.params.id]);
    if (!rows[0]) {
      res.status(404).json({ error: 'Demo ticket not found.' });
      return;
    }
    const user = (req as AuthenticatedRequest).user;
    const id = randomUUID();
    await database.query(
      `INSERT INTO demo_trial_followups (id, ticket_id, followup_at, channel, note, outcome, created_by_role, created_by_name)
       VALUES ($1, $2, $3, $4, $5, $6, 'super_admin', $7)`,
      [id, req.params.id, followupDate.toISOString(), parsed.data.channel, parsed.data.note, parsed.data.outcome || null, user?.name || 'Super Admin'],
    );
    await database.query(
      `UPDATE demo_trial_tickets
          SET next_followup_at = $2,
              next_followup_note = $3,
              deal_status = CASE WHEN deal_status = 'open' THEN 'follow_up' ELSE deal_status END,
              updated_at = now()
        WHERE id = $1`,
      [req.params.id, followupDate.toISOString(), parsed.data.note],
    );
    res.status(201).json({ ok: true, id });
  }));

  router.patch('/admin/demo-trials/:id/deal', requireAuth, requireRoles('official'), requireSuperAdmin, asyncRoute(async (req, res) => {
    await ensureSchema(database);
    const parsed = z.object({
      dealStatus: z.enum(['open', 'follow_up', 'closed_lost', 'closed_won']),
      dealAmountInr: z.coerce.number().min(0).max(100_000_000).optional().nullable(),
      dealPlanName: z.string().trim().max(160).optional().nullable(),
      dealCloseReason: z.string().trim().max(1000).optional().nullable(),
    }).safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid deal update.' });
      return;
    }
    const { dealStatus, dealAmountInr, dealPlanName, dealCloseReason } = parsed.data;
    const isClosed = dealStatus === 'closed_lost' || dealStatus === 'closed_won';
    const { rows } = await database.query(
      `UPDATE demo_trial_tickets
          SET deal_status = $2,
              deal_amount_inr = COALESCE($3, deal_amount_inr),
              deal_plan_name = COALESCE($4, deal_plan_name),
              deal_close_reason = COALESCE($5, deal_close_reason),
              deal_closed_at = CASE WHEN $6 THEN now() ELSE NULL END,
              updated_at = now()
        WHERE id = $1
        RETURNING *`,
      [req.params.id, dealStatus, dealAmountInr ?? null, dealPlanName ?? null, dealCloseReason ?? null, isClosed],
    );
    if (!rows[0]) {
      res.status(404).json({ error: 'Demo ticket not found.' });
      return;
    }
    res.json({ ok: true, ticket: serializeTicket(rows[0]) });
  }));

  router.post('/admin/demo-trials/:id/send-doc', requireAuth, requireRoles('official'), requireSuperAdmin, asyncRoute(async (req, res) => {
    await ensureSchema(database);
    const parsed = z.object({ docType: z.enum(['brochure_pdf', 'price_list']) }).safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid document type.' });
      return;
    }
    const { rows } = await database.query(`SELECT * FROM demo_trial_tickets WHERE id = $1 LIMIT 1`, [req.params.id]);
    if (!rows[0]) {
      res.status(404).json({ error: 'Demo ticket not found.' });
      return;
    }
    const user = (req as AuthenticatedRequest).user;
    const mailResult = await sendDemoDocumentMail(rows[0], parsed.data.docType, user?.name || 'Super Admin');
    res.json({ ok: true, emailDelivery: mailResult.status });
  }));

  router.post('/admin/demo-trials/:id/complete', requireAuth, requireRoles('official'), requireSuperAdmin, asyncRoute(async (req, res) => {
    await ensureSchema(database);
    const { rows } = await database.query(`SELECT * FROM demo_trial_tickets WHERE id = $1 LIMIT 1`, [req.params.id]);
    if (!rows[0]) {
      res.status(404).json({ error: 'Demo ticket not found.' });
      return;
    }
    const user = (req as AuthenticatedRequest).user;
    const { mailResult, ratingUrl } = await completeDemoAndSendRatingMail(rows[0], req, user?.name || 'Super Admin');
    res.json({ ok: true, emailDelivery: mailResult.status, ratingUrl });
  }));

  // -------------------------------------------------------------------------
  // 8. Real-Time Live Meet WebRTC Signaling, TURN ICE Config, Moderation & Persistent Schedules
  // -------------------------------------------------------------------------
  interface LiveMeetPeerRecord {
    peerId: string;
    name: string;
    role: 'host' | 'participant';
    roleLabel: string;
    micOn: boolean;
    camOn: boolean;
    screenSharing: boolean;
    handRaised: boolean;
    lastSeen: number;
  }

  interface LiveMeetSignalRecord {
    id: string;
    fromPeerId: string;
    toPeerId: string;
    type: 'offer' | 'answer' | 'ice';
    payload: unknown;
    createdAt: number;
  }

  interface LiveMeetModerationCommand {
    id: string;
    type: 'mute' | 'kick';
    fromName: string;
  }

  interface LiveMeetChatRecord {
    id: string;
    sender: string;
    time: string;
    text: string;
    ts: number;
  }

  interface LiveMeetWaitingPeerRecord {
    peerId: string;
    name: string;
    roleLabel: string;
    micOn: boolean;
    camOn: boolean;
    joinedAt: number;
    lastSeen: number;
  }

  interface LiveMeetPollRecord {
    id: string;
    question: string;
    options: string[];
    votes: Record<string, number>;
    closed: boolean;
    createdBy: string;
    createdAt: string;
  }

  interface LiveMeetWhiteboardStrokeRecord {
    id: string;
    peerId: string;
    author: string;
    color: string;
    width: number;
    points: Array<{ x: number; y: number }>;
  }

  interface LiveMeetRoomState {
    peers: Map<string, LiveMeetPeerRecord>;
    peerTokens: Map<string, string>;
    hostPeerId: string | null;
    signals: Map<string, LiveMeetSignalRecord[]>;
    commands: Map<string, LiveMeetModerationCommand[]>;
    kickedPeers: Set<string>;
    waitingRoomEnabled: boolean;
    waitingPeers: Map<string, LiveMeetWaitingPeerRecord>;
    admittedPeers: Set<string>;
    rejectedPeers: Set<string>;
    polls: LiveMeetPollRecord[];
    whiteboardStrokes: LiveMeetWhiteboardStrokeRecord[];
    locked: boolean;
    messages: LiveMeetChatRecord[];
    updatedAt: number;
  }

  const PEER_STALE_MS = 20_000;
  const MAX_SIGNALS_PER_PEER = 200;
  const MAX_CHAT_MESSAGES = 100;
  const liveMeetRooms = new Map<string, LiveMeetRoomState>();

  function buildLiveMeetIceConfig(): { iceServers: Array<{ urls: string | string[]; username?: string; credential?: string }>; hasTurn: boolean } {
    const servers: Array<{ urls: string | string[]; username?: string; credential?: string }> = [
      { urls: 'stun:stun.l.google.com:19302' },
      { urls: 'stun:stun1.l.google.com:19302' },
      { urls: 'stun:stun2.l.google.com:19302' },
      { urls: 'stun:stun3.l.google.com:19302' },
      { urls: 'stun:stun4.l.google.com:19302' },
    ];
    let hasTurn = false;
    const rawJson = process.env.LIVE_MEET_ICE_SERVERS_JSON?.trim();
    if (rawJson) {
      try {
        const parsed = JSON.parse(rawJson);
        if (Array.isArray(parsed)) {
          for (const item of parsed) {
            if (item && (typeof item.urls === 'string' || Array.isArray(item.urls))) {
              servers.push(item);
              const urlList = Array.isArray(item.urls) ? item.urls : [item.urls];
              if (urlList.some((u: unknown) => typeof u === 'string' && /^turns?:/i.test(u))) hasTurn = true;
            }
          }
        }
      } catch {
        // ignore malformed JSON
      }
    }
    const turnUrlsRaw = process.env.LIVE_MEET_TURN_URLS?.trim();
    if (turnUrlsRaw) {
      const urls = turnUrlsRaw.split(',').map((s) => s.trim()).filter(Boolean);
      if (urls.length > 0) {
        const username = process.env.LIVE_MEET_TURN_USERNAME?.trim();
        const credential = process.env.LIVE_MEET_TURN_CREDENTIAL?.trim();
        servers.push({
          urls,
          ...(username ? { username } : {}),
          ...(credential ? { credential } : {}),
        });
        hasTurn = true;
      }
    }
    return { iceServers: servers, hasTurn };
  }

  function normalizeRoomCode(raw: string): string | null {
    const clean = String(raw || '').trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
    if (clean.length < 3 || clean.length > 64) return null;
    return clean;
  }

  function getOrCreateLiveRoom(roomCode: string): LiveMeetRoomState {
    let room = liveMeetRooms.get(roomCode);
    if (!room) {
      room = {
        peers: new Map(),
        peerTokens: new Map(),
        hostPeerId: null,
        signals: new Map(),
        commands: new Map(),
        kickedPeers: new Set(),
        waitingRoomEnabled: false,
        waitingPeers: new Map(),
        admittedPeers: new Set(),
        rejectedPeers: new Set(),
        polls: [],
        whiteboardStrokes: [],
        locked: false,
        messages: [],
        updatedAt: Date.now(),
      };
      liveMeetRooms.set(roomCode, room);
    }
    return room;
  }

  function verifyRoomPeerToken(room: LiveMeetRoomState, peerId: string, providedToken: unknown): boolean {
    const expected = room.peerTokens.get(peerId);
    if (!expected || typeof providedToken !== 'string') return false;
    const actual = providedToken.trim();
    if (!actual) return false;
    const a = Buffer.from(expected, 'utf8');
    const b = Buffer.from(actual, 'utf8');
    if (a.length !== b.length) return false;
    return timingSafeEqual(a, b);
  }

  function pruneRoomPeers(roomCode: string, room: LiveMeetRoomState): void {
    const cutoff = Date.now() - PEER_STALE_MS;
    for (const [pid, peer] of room.peers.entries()) {
      if (peer.lastSeen < cutoff) {
        room.peers.delete(pid);
        room.peerTokens.delete(pid);
        room.signals.delete(pid);
        room.commands.delete(pid);
        if (room.hostPeerId === pid) room.hostPeerId = null;
      }
    }
    for (const [pid, wp] of room.waitingPeers.entries()) {
      if (wp.lastSeen < cutoff) {
        room.waitingPeers.delete(pid);
        if (!room.peers.has(pid)) room.peerTokens.delete(pid);
      }
    }
    if (room.peers.size === 0 && room.waitingPeers.size === 0 && Date.now() - room.updatedAt > 5 * 60_000) {
      liveMeetRooms.delete(roomCode);
    }
  }

  function serializeWaitingPeers(room: LiveMeetRoomState) {
    return Array.from(room.waitingPeers.values()).map((wp) => ({
      peerId: wp.peerId,
      name: wp.name,
      roleLabel: wp.roleLabel,
      joinedAt: wp.joinedAt,
    }));
  }

  function serializeRoomPeers(room: LiveMeetRoomState) {
    return Array.from(room.peers.values()).map((p) => ({
      peerId: p.peerId,
      name: p.name,
      role: p.role,
      roleLabel: p.roleLabel,
      micOn: p.micOn,
      camOn: p.camOn,
      screenSharing: p.screenSharing,
      handRaised: p.handRaised,
    }));
  }

  // Periodic garbage collection for abandoned Live Meet rooms so memory never leaks
  const roomGcInterval = setInterval(() => {
    for (const [code, rm] of liveMeetRooms.entries()) {
      pruneRoomPeers(code, rm);
    }
  }, 60_000);
  roomGcInterval.unref?.();

  const liveMeetRtcLimiter = rateLimit({
    windowMs: 60 * 1000,
    limit: 1200,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: { error: 'Too many Live Meet signaling requests. Please wait a moment.' },
  });

  // 8a. TURN / STUN ICE server configuration for strict corporate & mobile NAT reliability
  router.get('/public/live-meet/ice-config', liveMeetRtcLimiter, (_req, res) => {
    res.json(buildLiveMeetIceConfig());
  });

  // 8b. Persistent Scheduled Meetings (PostgreSQL)
  router.get('/public/live-meet/schedules', publicDemoLimiter, asyncRoute(async (_req, res) => {
    await ensureSchema(database);
    const { rows } = await database.query(
      `SELECT id, title, meeting_date, meeting_time, room_code, host_name, status, created_at
         FROM live_meet_schedules
        WHERE status <> 'Cancelled'
        ORDER BY created_at DESC
        LIMIT 50`,
    );
    res.json({
      schedules: rows.map((r) => ({
        id: String(r.id),
        title: String(r.title),
        date: String(r.meeting_date),
        time: String(r.meeting_time),
        code: String(r.room_code),
        hostName: String(r.host_name || 'ELTNOY Host'),
        status: String(r.status || 'Scheduled'),
      })),
    });
  }));

  router.post('/public/live-meet/schedules', publicDemoLimiter, asyncRoute(async (req, res) => {
    await ensureSchema(database);
    const parsed = z.object({
      title: z.string().trim().min(2, 'Meeting title is required.').max(160),
      date: z.string().trim().min(4).max(32),
      time: z.string().trim().min(2).max(32),
      hostName: z.string().trim().max(120).optional().default('ELTNOY Host'),
      code: z.string().trim().max(64).optional(),
    }).safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid meeting schedule.' });
      return;
    }
    const id = randomUUID();
    const roomCode = normalizeRoomCode(parsed.data.code || '') || `ELT-${randomInt(1000, 9999)}`;
    const { rows } = await database.query(
      `INSERT INTO live_meet_schedules (id, title, meeting_date, meeting_time, room_code, host_name, status)
       VALUES ($1, $2, $3, $4, $5, $6, 'Scheduled')
       RETURNING id, title, meeting_date, meeting_time, room_code, host_name, status`,
      [id, parsed.data.title, parsed.data.date, parsed.data.time, roomCode, parsed.data.hostName],
    );
    const r = rows[0];
    res.status(201).json({
      ok: true,
      schedule: {
        id: String(r.id),
        title: String(r.title),
        date: String(r.meeting_date),
        time: String(r.meeting_time),
        code: String(r.room_code),
        hostName: String(r.host_name),
        status: String(r.status),
      },
    });
  }));

  router.patch('/public/live-meet/schedules/:id', publicDemoLimiter, asyncRoute(async (req, res) => {
    await ensureSchema(database);
    const parsed = z.object({
      status: z.enum(['Scheduled', 'LIVE', 'Ended', 'Cancelled']),
    }).safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid schedule status.' });
      return;
    }
    const { rows } = await database.query(
      `UPDATE live_meet_schedules SET status = $2, updated_at = now() WHERE id = $1 RETURNING id, status`,
      [req.params.id, parsed.data.status],
    );
    if (!rows[0]) {
      res.status(404).json({ error: 'Scheduled meeting not found.' });
      return;
    }
    res.json({ ok: true, id: String(rows[0].id), status: String(rows[0].status) });
  }));

  router.post('/public/live-meet/rooms/:roomCode/join', liveMeetRtcLimiter, asyncRoute(async (req, res) => {
    const roomCode = normalizeRoomCode(req.params.roomCode);
    if (!roomCode) {
      res.status(400).json({ error: 'Invalid Live Meet room code.' });
      return;
    }
    const parsed = z.object({
      peerId: z.string().trim().min(4).max(120),
      name: z.string().trim().min(1).max(120),
      role: z.enum(['host', 'participant']).default('participant'),
      roleLabel: z.string().trim().max(120).optional().default('Participant'),
      micOn: z.boolean().optional().default(false),
      camOn: z.boolean().optional().default(false),
      screenSharing: z.boolean().optional().default(false),
      handRaised: z.boolean().optional().default(false),
      hostToken: z.string().trim().max(2048).optional(),
      peerToken: z.string().trim().max(256).optional(),
    }).safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid Live Meet join payload.' });
      return;
    }

    const room = getOrCreateLiveRoom(roomCode);
    pruneRoomPeers(roomCode, room);

    // Block previously kicked peers from re-entering the room.
    if (room.kickedPeers.has(parsed.data.peerId)) {
      res.status(403).json({
        code: 'KICKED',
        error: 'Host ne aapko is Live Meet se remove kar diya hai.',
      });
      return;
    }

    // Prevent unauthenticated host impersonation & hijacking.
    if (parsed.data.role === 'host') {
      const ngoMeetingRes = await database.query(
        `SELECT institute_id FROM ngo_live_meetings WHERE lower(room_code) = lower($1) LIMIT 1`,
        [roomCode],
      ).catch(() => ({ rows: [] as Record<string, unknown>[] }));
      const ngoInstituteId = ngoMeetingRes.rows[0]?.institute_id ? String(ngoMeetingRes.rows[0].institute_id) : '';
      if (ngoInstituteId) {
        const suppliedHostToken = String(req.headers['x-live-meet-host-token'] || parsed.data.hostToken || '').trim();
        const verifiedHost = verifyNgoLiveHostToken(suppliedHostToken, ngoInstituteId);
        if (!verifiedHost) {
          res.status(403).json({
            code: 'HOST_AUTH_REQUIRED',
            error: 'Valid Organization Host session required to join this Live Meet as Host.',
          });
          return;
        }
      }
      if (room.hostPeerId && room.hostPeerId !== parsed.data.peerId && room.peers.has(room.hostPeerId)) {
        res.status(403).json({
          code: 'HOST_ALREADY_ACTIVE',
          error: 'Is Live Meet room me Host pehle se active hai. Participant ke roop me join karein.',
        });
        return;
      }
    }

    // Prevent hijacking an existing active peerId without its matching peerToken.
    if (room.peers.has(parsed.data.peerId) && !verifyRoomPeerToken(room, parsed.data.peerId, parsed.data.peerToken)) {
      res.status(403).json({
        code: 'PEER_ID_IN_USE',
        error: 'This session ID is already active in the room. Please refresh and rejoin.',
      });
      return;
    }

    if (room.locked && parsed.data.role !== 'host') {
      res.status(403).json({
        code: 'ROOM_LOCKED',
        error: 'Yeh Live Meet room abhi Host ne lock kar rakha hai. Host se room unlock karne ko kahein.',
      });
      return;
    }
    const now = Date.now();
    const existingToken = room.peerTokens.get(parsed.data.peerId);
    const peerToken = existingToken && verifyRoomPeerToken(room, parsed.data.peerId, parsed.data.peerToken)
      ? existingToken
      : randomBytes(24).toString('hex');
    room.peerTokens.set(parsed.data.peerId, peerToken);

    if (parsed.data.role !== 'host' && room.waitingRoomEnabled && !room.admittedPeers.has(parsed.data.peerId)) {
      if (room.rejectedPeers.has(parsed.data.peerId)) {
        room.peerTokens.delete(parsed.data.peerId);
        res.status(403).json({
          code: 'WAITING_REJECTED',
          error: 'Host ne aapki join request decline kar di hai.',
        });
        return;
      }
      room.waitingPeers.set(parsed.data.peerId, {
        peerId: parsed.data.peerId,
        name: parsed.data.name,
        roleLabel: parsed.data.roleLabel,
        micOn: parsed.data.micOn,
        camOn: parsed.data.camOn,
        joinedAt: room.waitingPeers.get(parsed.data.peerId)?.joinedAt ?? now,
        lastSeen: now,
      });
      room.updatedAt = now;
      res.json({
        ok: true,
        roomCode,
        peerToken,
        waiting: true,
        waitingRoomEnabled: true,
        locked: room.locked,
        peers: [],
        messages: [],
        polls: [],
        whiteboard: [],
      });
      return;
    }
    room.rejectedPeers.delete(parsed.data.peerId);
    room.waitingPeers.delete(parsed.data.peerId);
    if (parsed.data.role === 'host') {
      room.hostPeerId = parsed.data.peerId;
    }
    room.peers.set(parsed.data.peerId, {
      peerId: parsed.data.peerId,
      name: parsed.data.name,
      role: parsed.data.role,
      roleLabel: parsed.data.roleLabel,
      micOn: parsed.data.micOn,
      camOn: parsed.data.camOn,
      screenSharing: parsed.data.screenSharing,
      handRaised: parsed.data.handRaised,
      lastSeen: now,
    });
    if (!room.signals.has(parsed.data.peerId)) {
      room.signals.set(parsed.data.peerId, []);
    }
    if (!room.commands.has(parsed.data.peerId)) {
      room.commands.set(parsed.data.peerId, []);
    }
    room.updatedAt = now;

    res.json({
      ok: true,
      roomCode,
      peerToken,
      waiting: false,
      waitingRoomEnabled: room.waitingRoomEnabled,
      waitingPeers: parsed.data.role === 'host' ? serializeWaitingPeers(room) : [],
      locked: room.locked,
      peers: serializeRoomPeers(room),
      messages: room.messages,
      polls: room.polls,
      whiteboard: room.whiteboardStrokes,
    });
  }));

  router.get('/public/live-meet/rooms/:roomCode/poll', liveMeetRtcLimiter, (req, res) => {
    const roomCode = normalizeRoomCode(req.params.roomCode);
    const peerId = String(req.query.peerId || '').trim();
    const peerToken = String(req.headers['x-live-meet-peer-token'] || req.query.peerToken || '').trim();
    if (!roomCode || peerId.length < 4 || peerId.length > 120) {
      res.status(400).json({ error: 'Invalid room code or peer ID.' });
      return;
    }

    const room = getOrCreateLiveRoom(roomCode);
    if (!verifyRoomPeerToken(room, peerId, peerToken)) {
      res.status(401).json({
        code: 'PEER_AUTH_REQUIRED',
        error: 'Session expired or not joined. Please rejoin the Live Meet room.',
      });
      return;
    }
    if (room.rejectedPeers.has(peerId)) {
      room.peerTokens.delete(peerId);
      res.status(403).json({
        code: 'WAITING_REJECTED',
        error: 'Host ne aapki join request decline kar di hai.',
      });
      return;
    }
    if (room.kickedPeers.has(peerId)) {
      const queuedCommands = room.commands.get(peerId) ?? [];
      room.commands.delete(peerId);
      room.peerTokens.delete(peerId);
      res.json({
        ok: true,
        kicked: true,
        locked: room.locked,
        waitingRoomEnabled: room.waitingRoomEnabled,
        peers: [],
        signals: [],
        messages: [],
        commands: queuedCommands,
      });
      return;
    }

    const now = Date.now();
    const existing = room.peers.get(peerId);
    // Never allow /poll to escalate a non-host peer to 'host'.
    const effectiveRole: 'host' | 'participant' = existing?.role === 'host' ? 'host' : 'participant';
    if (!existing && room.locked) {
      res.status(403).json({
        code: 'ROOM_LOCKED',
        error: 'This Live Meet room is locked by the Host.',
      });
      return;
    }
    const waitingEntry = room.waitingPeers.get(peerId);
    const nameParam = String(req.query.name || '').trim().slice(0, 120) || existing?.name || waitingEntry?.name || 'Participant';
    const roleLabelParam = String(req.query.roleLabel || '').trim().slice(0, 120) || existing?.roleLabel || waitingEntry?.roleLabel || 'Participant';

    if (!existing && room.waitingRoomEnabled && !room.admittedPeers.has(peerId)) {
      room.waitingPeers.set(peerId, {
        peerId,
        name: nameParam,
        roleLabel: roleLabelParam,
        micOn: req.query.micOn === '1',
        camOn: req.query.camOn === '1',
        joinedAt: waitingEntry?.joinedAt ?? now,
        lastSeen: now,
      });
      room.updatedAt = now;
      pruneRoomPeers(roomCode, room);
      res.json({
        ok: true,
        waiting: true,
        waitingRoomEnabled: true,
        locked: room.locked,
        peers: [],
        signals: [],
        messages: [],
        commands: [],
        polls: [],
        whiteboard: [],
      });
      return;
    }

    room.waitingPeers.delete(peerId);
    room.peers.set(peerId, {
      peerId,
      name: nameParam,
      role: effectiveRole,
      roleLabel: roleLabelParam,
      micOn: req.query.micOn === '1',
      camOn: req.query.camOn === '1',
      screenSharing: req.query.screenSharing === '1',
      handRaised: req.query.handRaised === '1',
      lastSeen: now,
    });
    room.updatedAt = now;
    pruneRoomPeers(roomCode, room);

    const queuedSignals = room.signals.get(peerId) ?? [];
    room.signals.set(peerId, []);
    const queuedCommands = room.commands.get(peerId) ?? [];
    room.commands.set(peerId, []);

    const sinceTs = Number(req.query.since || 0) || 0;
    const newMessages = sinceTs > 0
      ? room.messages.filter((m) => m.ts > sinceTs)
      : room.messages;

    res.json({
      ok: true,
      waiting: false,
      waitingRoomEnabled: room.waitingRoomEnabled,
      waitingPeers: effectiveRole === 'host' ? serializeWaitingPeers(room) : [],
      locked: room.locked,
      peers: serializeRoomPeers(room),
      signals: queuedSignals,
      messages: newMessages,
      commands: queuedCommands,
      polls: room.polls,
      whiteboard: room.whiteboardStrokes,
    });
  });

  router.post('/public/live-meet/rooms/:roomCode/moderate', liveMeetRtcLimiter, (req, res) => {
    const roomCode = normalizeRoomCode(req.params.roomCode);
    if (!roomCode) {
      res.status(400).json({ error: 'Invalid room code.' });
      return;
    }
    const parsed = z.object({
      hostPeerId: z.string().trim().min(4).max(120),
      peerToken: z.string().trim().max(256).optional(),
      action: z.enum(['mute', 'mute_all', 'kick', 'lock', 'unlock', 'waiting_on', 'waiting_off', 'admit', 'admit_all', 'reject']),
      targetPeerId: z.string().trim().min(4).max(120).optional(),
    }).safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid moderation payload.' });
      return;
    }

    const room = getOrCreateLiveRoom(roomCode);
    const token = req.headers['x-live-meet-peer-token'] || parsed.data.peerToken;
    const hostPeer = room.peers.get(parsed.data.hostPeerId);
    if (!hostPeer || hostPeer.role !== 'host' || !verifyRoomPeerToken(room, parsed.data.hostPeerId, token)) {
      res.status(403).json({ error: 'Only an authenticated active Host can moderate this room.' });
      return;
    }

    const fromName = hostPeer.name || 'Host';
    if (parsed.data.action === 'lock') {
      room.locked = true;
      room.updatedAt = Date.now();
      res.json({ ok: true, locked: true });
      return;
    }
    if (parsed.data.action === 'unlock') {
      room.locked = false;
      room.updatedAt = Date.now();
      res.json({ ok: true, locked: false });
      return;
    }
    if (parsed.data.action === 'waiting_on') {
      room.waitingRoomEnabled = true;
      room.updatedAt = Date.now();
      res.json({ ok: true, waitingRoomEnabled: true, waitingPeers: serializeWaitingPeers(room) });
      return;
    }
    if (parsed.data.action === 'waiting_off') {
      room.waitingRoomEnabled = false;
      for (const pid of room.waitingPeers.keys()) {
        room.admittedPeers.add(pid);
      }
      room.waitingPeers.clear();
      room.updatedAt = Date.now();
      res.json({ ok: true, waitingRoomEnabled: false, waitingPeers: [] });
      return;
    }
    if (parsed.data.action === 'admit_all') {
      for (const pid of room.waitingPeers.keys()) {
        room.admittedPeers.add(pid);
        room.rejectedPeers.delete(pid);
      }
      room.waitingPeers.clear();
      room.updatedAt = Date.now();
      res.json({ ok: true, waitingPeers: [] });
      return;
    }
    if (parsed.data.action === 'mute_all') {
      let affected = 0;
      for (const [pid, peer] of room.peers.entries()) {
        if (pid === parsed.data.hostPeerId || peer.role === 'host') continue;
        const q = room.commands.get(pid) ?? [];
        q.push({ id: randomUUID(), type: 'mute', fromName });
        room.commands.set(pid, q);
        peer.micOn = false;
        affected += 1;
      }
      room.updatedAt = Date.now();
      res.json({ ok: true, affected });
      return;
    }
    const targetId = parsed.data.targetPeerId;
    if (!targetId || targetId === parsed.data.hostPeerId) {
      res.status(400).json({ error: 'Select a valid participant to moderate.' });
      return;
    }
    if (parsed.data.action === 'admit') {
      room.admittedPeers.add(targetId);
      room.rejectedPeers.delete(targetId);
      room.waitingPeers.delete(targetId);
      room.updatedAt = Date.now();
      res.json({ ok: true, waitingPeers: serializeWaitingPeers(room) });
      return;
    }
    if (parsed.data.action === 'reject') {
      room.rejectedPeers.add(targetId);
      room.admittedPeers.delete(targetId);
      room.waitingPeers.delete(targetId);
      room.updatedAt = Date.now();
      res.json({ ok: true, waitingPeers: serializeWaitingPeers(room) });
      return;
    }
    if (parsed.data.action === 'mute') {
      const target = room.peers.get(targetId);
      if (target) {
        const q = room.commands.get(targetId) ?? [];
        q.push({ id: randomUUID(), type: 'mute', fromName });
        room.commands.set(targetId, q);
        target.micOn = false;
      }
      res.json({ ok: true });
      return;
    }
    if (parsed.data.action === 'kick') {
      room.kickedPeers.add(targetId);
      room.peers.delete(targetId);
      room.signals.delete(targetId);
      const q = room.commands.get(targetId) ?? [];
      q.push({ id: randomUUID(), type: 'kick', fromName });
      room.commands.set(targetId, q);
      room.updatedAt = Date.now();
      res.json({ ok: true, peers: serializeRoomPeers(room) });
      return;
    }
    res.json({ ok: true });
  });

  router.post('/public/live-meet/rooms/:roomCode/polls', liveMeetRtcLimiter, (req, res) => {
    const roomCode = normalizeRoomCode(req.params.roomCode);
    if (!roomCode) {
      res.status(400).json({ error: 'Invalid room code.' });
      return;
    }
    const parsed = z.object({
      peerId: z.string().trim().min(4).max(120),
      peerToken: z.string().trim().max(256).optional(),
      action: z.enum(['create', 'vote', 'close']),
      question: z.string().trim().min(2).max(240).optional(),
      options: z.array(z.string().trim().min(1).max(120)).min(2).max(6).optional(),
      pollId: z.string().trim().min(4).max(120).optional(),
      optionIndex: z.number().int().min(0).max(5).optional(),
    }).safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid poll payload.' });
      return;
    }
    const room = getOrCreateLiveRoom(roomCode);
    const token = req.headers['x-live-meet-peer-token'] || parsed.data.peerToken;
    const caller = room.peers.get(parsed.data.peerId);
    if (!caller || !verifyRoomPeerToken(room, parsed.data.peerId, token)) {
      res.status(403).json({ error: 'Join the room before interacting with polls.' });
      return;
    }
    if (parsed.data.action === 'create') {
      if (caller.role !== 'host') {
        res.status(403).json({ error: 'Only Host can create live polls.' });
        return;
      }
      if (!parsed.data.question || !parsed.data.options || parsed.data.options.length < 2) {
        res.status(400).json({ error: 'Provide a poll question and at least 2 options.' });
        return;
      }
      const poll: LiveMeetPollRecord = {
        id: randomUUID(),
        question: parsed.data.question,
        options: parsed.data.options,
        votes: {},
        closed: false,
        createdBy: caller.name || 'Host',
        createdAt: new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }),
      };
      room.polls = [poll, ...room.polls].slice(0, 20);
      room.updatedAt = Date.now();
      res.status(201).json({ ok: true, polls: room.polls });
      return;
    }
    const targetPoll = room.polls.find((p) => p.id === parsed.data.pollId);
    if (!targetPoll) {
      res.status(404).json({ error: 'Poll not found.' });
      return;
    }
    if (parsed.data.action === 'close') {
      if (caller.role !== 'host') {
        res.status(403).json({ error: 'Only Host can close polls.' });
        return;
      }
      targetPoll.closed = true;
      room.updatedAt = Date.now();
      res.json({ ok: true, polls: room.polls });
      return;
    }
    if (parsed.data.action === 'vote') {
      if (targetPoll.closed) {
        res.status(400).json({ error: 'This poll is already closed.' });
        return;
      }
      const idx = parsed.data.optionIndex;
      if (typeof idx !== 'number' || idx < 0 || idx >= targetPoll.options.length) {
        res.status(400).json({ error: 'Invalid poll option.' });
        return;
      }
      targetPoll.votes[parsed.data.peerId] = idx;
      room.updatedAt = Date.now();
      res.json({ ok: true, polls: room.polls });
      return;
    }
    res.json({ ok: true, polls: room.polls });
  });

  router.post('/public/live-meet/rooms/:roomCode/whiteboard', liveMeetRtcLimiter, (req, res) => {
    const roomCode = normalizeRoomCode(req.params.roomCode);
    if (!roomCode) {
      res.status(400).json({ error: 'Invalid room code.' });
      return;
    }
    const parsed = z.object({
      peerId: z.string().trim().min(4).max(120),
      peerToken: z.string().trim().max(256).optional(),
      action: z.enum(['stroke', 'undo', 'clear']),
      stroke: z.object({
        color: z.string().trim().min(3).max(32),
        width: z.number().min(1).max(24),
        points: z.array(z.object({
          x: z.number().min(0).max(1),
          y: z.number().min(0).max(1),
        })).min(2).max(500),
      }).optional(),
    }).safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid whiteboard payload.' });
      return;
    }
    const room = getOrCreateLiveRoom(roomCode);
    const token = req.headers['x-live-meet-peer-token'] || parsed.data.peerToken;
    const caller = room.peers.get(parsed.data.peerId);
    if (!caller || !verifyRoomPeerToken(room, parsed.data.peerId, token)) {
      res.status(403).json({ error: 'Join the room before using the whiteboard.' });
      return;
    }
    if (parsed.data.action === 'clear') {
      if (caller.role !== 'host') {
        res.status(403).json({ error: 'Only Host can clear the whiteboard.' });
        return;
      }
      room.whiteboardStrokes = [];
      room.updatedAt = Date.now();
      res.json({ ok: true, whiteboard: room.whiteboardStrokes });
      return;
    }
    if (parsed.data.action === 'undo') {
      for (let i = room.whiteboardStrokes.length - 1; i >= 0; i -= 1) {
        if (caller.role === 'host' || room.whiteboardStrokes[i].peerId === parsed.data.peerId) {
          room.whiteboardStrokes.splice(i, 1);
          break;
        }
      }
      room.updatedAt = Date.now();
      res.json({ ok: true, whiteboard: room.whiteboardStrokes });
      return;
    }
    if (parsed.data.action === 'stroke' && parsed.data.stroke) {
      room.whiteboardStrokes.push({
        id: randomUUID(),
        peerId: parsed.data.peerId,
        author: caller.name || 'Host',
        color: parsed.data.stroke.color,
        width: parsed.data.stroke.width,
        points: parsed.data.stroke.points,
      });
      if (room.whiteboardStrokes.length > 300) {
        room.whiteboardStrokes = room.whiteboardStrokes.slice(-300);
      }
      room.updatedAt = Date.now();
      res.status(201).json({ ok: true, whiteboard: room.whiteboardStrokes });
      return;
    }
    res.json({ ok: true, whiteboard: room.whiteboardStrokes });
  });

  router.post('/public/live-meet/rooms/:roomCode/signal', liveMeetRtcLimiter, (req, res) => {
    const roomCode = normalizeRoomCode(req.params.roomCode);
    if (!roomCode) {
      res.status(400).json({ error: 'Invalid room code.' });
      return;
    }
    const parsed = z.object({
      fromPeerId: z.string().trim().min(4).max(120),
      peerToken: z.string().trim().max(256).optional(),
      toPeerId: z.string().trim().min(4).max(120),
      type: z.enum(['offer', 'answer', 'ice']),
      payload: z.unknown(),
    }).safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid WebRTC signal payload.' });
      return;
    }

    const room = getOrCreateLiveRoom(roomCode);
    const token = req.headers['x-live-meet-peer-token'] || parsed.data.peerToken;
    if (!room.peers.has(parsed.data.fromPeerId) || !verifyRoomPeerToken(room, parsed.data.fromPeerId, token)) {
      res.status(403).json({ error: 'Only active joined peers can exchange WebRTC signals.' });
      return;
    }
    if (room.peers.has(parsed.data.toPeerId)) {
      const queue = room.signals.get(parsed.data.toPeerId) ?? [];
      queue.push({
        id: randomUUID(),
        fromPeerId: parsed.data.fromPeerId,
        toPeerId: parsed.data.toPeerId,
        type: parsed.data.type,
        payload: parsed.data.payload,
        createdAt: Date.now(),
      });
      if (queue.length > MAX_SIGNALS_PER_PEER) {
        queue.splice(0, queue.length - MAX_SIGNALS_PER_PEER);
      }
      room.signals.set(parsed.data.toPeerId, queue);
      room.updatedAt = Date.now();
    }
    res.json({ ok: true });
  });

  router.post('/public/live-meet/rooms/:roomCode/chat', liveMeetRtcLimiter, (req, res) => {
    const roomCode = normalizeRoomCode(req.params.roomCode);
    if (!roomCode) {
      res.status(400).json({ error: 'Invalid room code.' });
      return;
    }
    const parsed = z.object({
      peerId: z.string().trim().min(4).max(120),
      peerToken: z.string().trim().max(256).optional(),
      sender: z.string().trim().min(1).max(120),
      text: z.string().trim().min(1).max(1000),
    }).safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid chat message.' });
      return;
    }

    const room = getOrCreateLiveRoom(roomCode);
    const token = req.headers['x-live-meet-peer-token'] || parsed.data.peerToken;
    const caller = room.peers.get(parsed.data.peerId);
    if (!caller || !verifyRoomPeerToken(room, parsed.data.peerId, token)) {
      res.status(403).json({ error: 'Join the room before sending chat messages.' });
      return;
    }
    const now = Date.now();
    const canonicalSender = caller.role === 'host' ? `${caller.name} (Host)` : caller.name;
    const message: LiveMeetChatRecord = {
      id: randomUUID(),
      sender: canonicalSender || parsed.data.sender,
      time: new Date(now).toLocaleTimeString('en-IN', {
        hour: '2-digit',
        minute: '2-digit',
        hour12: true,
        timeZone: 'Asia/Kolkata',
      }),
      text: parsed.data.text,
      ts: now,
    };
    room.messages.push(message);
    if (room.messages.length > MAX_CHAT_MESSAGES) {
      room.messages.splice(0, room.messages.length - MAX_CHAT_MESSAGES);
    }
    room.updatedAt = now;
    res.status(201).json({ ok: true, message });
  });

  router.post('/public/live-meet/rooms/:roomCode/leave', liveMeetRtcLimiter, (req, res) => {
    const roomCode = normalizeRoomCode(req.params.roomCode);
    const peerId = typeof req.body?.peerId === 'string' ? req.body.peerId.trim() : '';
    const peerToken = req.headers['x-live-meet-peer-token'] || (typeof req.body?.peerToken === 'string' ? req.body.peerToken : '');
    if (roomCode && peerId) {
      const room = liveMeetRooms.get(roomCode);
      if (room && verifyRoomPeerToken(room, peerId, peerToken)) {
        room.peers.delete(peerId);
        room.waitingPeers.delete(peerId);
        room.peerTokens.delete(peerId);
        room.signals.delete(peerId);
        room.commands.delete(peerId);
        if (room.hostPeerId === peerId) room.hostPeerId = null;
        if (room.peers.size === 0 && room.waitingPeers.size === 0) {
          liveMeetRooms.delete(roomCode);
        }
      }
    }
    res.json({ ok: true });
  });

  return router;
}
