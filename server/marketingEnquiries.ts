import { randomBytes, randomUUID } from 'node:crypto';
import express, { type NextFunction, type Request, type RequestHandler, type Response, type Router } from 'express';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import { requireAuth, requireRoles, requireSuperAdmin, type AuthenticatedRequest } from './auth.js';
import { pool } from './db.js';

type Row = Record<string, unknown>;
interface QueryClient {
  query(text: string, values?: unknown[]): Promise<{ rows: Row[] }>;
}

const SUPER_ADMIN = [requireAuth, requireRoles('official'), requireSuperAdmin] as const;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

const START_TIMELINES = ['within_3_days', 'in_a_week', 'in_15_days', 'in_a_month'] as const;
const ENQUIRY_STATUSES = ['new', 'contacted', 'demo_scheduled', 'follow_up', 'converted', 'lost'] as const;

function asyncRoute(handler: (request: Request, response: Response) => Promise<void>): RequestHandler {
  return (request, response, next: NextFunction) => {
    handler(request, response).catch(next);
  };
}

const iso = (value: unknown): string | null =>
  value instanceof Date ? value.toISOString() : value === null || value === undefined ? null : String(value);

const day = (value: unknown): string | null =>
  value instanceof Date ? value.toISOString().slice(0, 10) : value ? String(value).slice(0, 10) : null;

function generateEnquiryCode(): string {
  const stamp = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  const rand = randomBytes(2).toString('hex').toUpperCase();
  return `ENQ-${stamp}-${rand}`;
}

const createEnquirySchema = z.object({
  visitorName: z.string().trim().min(2, 'Please enter your name').max(120),
  phone: z.string().trim().regex(/^[0-9+\-\s]{10,16}$/, 'Please enter a valid 10-digit phone number'),
  email: z.string().trim().max(160).refine((v) => v === '' || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v), 'Please enter a valid email address').optional().default(''),
  organizationType: z.string().trim().min(2, 'Please select organization type').max(80),
  planInterest: z.string().trim().min(2, 'Please select a plan').max(80),
  startTimeline: z.array(z.enum(START_TIMELINES)).max(4).optional().default([]),
  address: z.string().trim().max(400).optional().default(''),
  city: z.string().trim().max(100).optional().default(''),
  state: z.string().trim().max(100).optional().default(''),
  pinCode: z.string().trim().max(12).optional().default(''),
  latitude: z.number().min(-90).max(90).nullable().optional().default(null),
  longitude: z.number().min(-180).max(180).nullable().optional().default(null),
  demoDate: z.string().trim().refine((v) => v === '' || DATE_RE.test(v), 'Invalid demo date').optional().default(''),
  demoTime: z.string().trim().max(40).optional().default(''),
  visitorNotes: z.string().trim().max(1000).optional().default(''),
  source: z.string().trim().max(60).optional().default('whatsapp_link'),
}).strict();

const updateEnquirySchema = z.object({
  status: z.enum(ENQUIRY_STATUSES).optional(),
  followUpDate: z.string().trim().refine((v) => v === '' || DATE_RE.test(v), 'Invalid follow-up date').nullable().optional(),
  nextFollowUpDate: z.string().trim().refine((v) => v === '' || DATE_RE.test(v), 'Invalid next follow-up date').nullable().optional(),
  reminderNote: z.string().trim().max(500).optional(),
  reportNotes: z.string().trim().max(3000).optional(),
  demoDate: z.string().trim().refine((v) => v === '' || DATE_RE.test(v), 'Invalid demo date').nullable().optional(),
  demoTime: z.string().trim().max(40).optional(),
}).strict();

function mapEnquiry(row: Row) {
  return {
    id: String(row.id),
    enquiryCode: String(row.enquiry_code),
    visitorName: String(row.visitor_name),
    phone: String(row.phone),
    email: String(row.email ?? ''),
    organizationType: String(row.organization_type),
    planInterest: String(row.plan_interest),
    startTimeline: Array.isArray(row.start_timeline) ? row.start_timeline.map(String) : [],
    address: String(row.address ?? ''),
    city: String(row.city ?? ''),
    state: String(row.state ?? ''),
    pinCode: String(row.pin_code ?? ''),
    latitude: row.latitude === null || row.latitude === undefined ? null : Number(row.latitude),
    longitude: row.longitude === null || row.longitude === undefined ? null : Number(row.longitude),
    demoDate: day(row.demo_date),
    demoTime: String(row.demo_time ?? ''),
    isFreeDemo: Boolean(row.is_free_demo ?? true),
    source: String(row.source ?? 'whatsapp_link'),
    visitorNotes: String(row.visitor_notes ?? ''),
    status: String(row.status ?? 'new'),
    followUpDate: day(row.follow_up_date),
    nextFollowUpDate: day(row.next_follow_up_date),
    reminderNote: String(row.reminder_note ?? ''),
    reportNotes: String(row.report_notes ?? ''),
    updatedBy: row.updated_by ? String(row.updated_by) : null,
    createdAt: iso(row.created_at),
    updatedAt: iso(row.updated_at),
  };
}

export function createMarketingEnquiriesRouter(database: QueryClient = pool): Router {
  const router = express.Router();

  const publicEnquiryLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 30,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Too many demo enquiries submitted from this network. Please try again in a few minutes.' },
  });

  // Public Visitor / Free Demo Enquiry Form submission (WhatsApp shareable link)
  router.post('/public/marketing/enquiries', publicEnquiryLimiter, asyncRoute(async (request, response) => {
    const parsed = createEnquirySchema.safeParse(request.body);
    if (!parsed.success) {
      response.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid enquiry details.' });
      return;
    }
    const d = parsed.data;
    const id = randomUUID();
    const enquiryCode = generateEnquiryCode();
    const initialStatus = d.demoDate ? 'demo_scheduled' : 'new';

    const { rows } = await database.query(
      `INSERT INTO marketing_enquiries (
         id, enquiry_code, visitor_name, phone, email, organization_type, plan_interest,
         start_timeline, address, city, state, pin_code, latitude, longitude,
         demo_date, demo_time, is_free_demo, source, visitor_notes, status
       ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,TRUE,$17,$18,$19)
       RETURNING *`,
      [
        id,
        enquiryCode,
        d.visitorName,
        d.phone,
        d.email,
        d.organizationType,
        d.planInterest,
        d.startTimeline,
        d.address,
        d.city,
        d.state,
        d.pinCode,
        d.latitude,
        d.longitude,
        d.demoDate || null,
        d.demoTime,
        d.source || 'whatsapp_link',
        d.visitorNotes,
        initialStatus,
      ],
    );

    response.status(201).json({
      enquiry: mapEnquiry(rows[0]),
      message: 'Free demo enquiry submitted successfully. Our team will contact you shortly.',
    });
  }));

  // Super Admin -> Marketing Management -> Enquiry Register (List + Reminders Summary)
  router.get('/admin/marketing/enquiries', ...SUPER_ADMIN, asyncRoute(async (request, response) => {
    const statusFilter = typeof request.query.status === 'string' ? request.query.status.trim() : '';
    const search = typeof request.query.q === 'string' ? request.query.q.trim() : '';

    const conditions: string[] = [];
    const params: unknown[] = [];

    if (statusFilter && (ENQUIRY_STATUSES as readonly string[]).includes(statusFilter)) {
      params.push(statusFilter);
      conditions.push(`status = $${params.length}`);
    }
    if (search) {
      const escapedSearch = search.replace(/[\\%_]/g, '\\$&');
      params.push(`%${escapedSearch}%`);
      const idx = params.length;
      conditions.push(
        `(visitor_name ILIKE $${idx} ESCAPE '\\' OR phone ILIKE $${idx} ESCAPE '\\' OR email ILIKE $${idx} ESCAPE '\\' OR enquiry_code ILIKE $${idx} ESCAPE '\\' OR organization_type ILIKE $${idx} ESCAPE '\\' OR city ILIKE $${idx} ESCAPE '\\' OR address ILIKE $${idx} ESCAPE '\\')`,
      );
    }

    const where = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const { rows } = await database.query(
      `SELECT * FROM marketing_enquiries ${where} ORDER BY created_at DESC LIMIT 500`,
      params,
    );

    const enquiries = rows.map(mapEnquiry);
    const today = new Date().toISOString().slice(0, 10);

    const summary = {
      total: enquiries.length,
      newCount: enquiries.filter((e) => e.status === 'new').length,
      demoScheduledCount: enquiries.filter((e) => e.status === 'demo_scheduled').length,
      followUpCount: enquiries.filter((e) => e.status === 'follow_up').length,
      convertedCount: enquiries.filter((e) => e.status === 'converted').length,
      hotLeadsCount: enquiries.filter((e) => e.startTimeline.includes('within_3_days') && e.status !== 'converted' && e.status !== 'lost').length,
      dueTodayCount: enquiries.filter((e) => e.nextFollowUpDate === today && e.status !== 'converted' && e.status !== 'lost').length,
      overdueCount: enquiries.filter((e) => Boolean(e.nextFollowUpDate && e.nextFollowUpDate < today) && e.status !== 'converted' && e.status !== 'lost').length,
    };

    response.json({ enquiries, summary, today });
  }));

  // Super Admin manual enquiry creation (walk-in / phone call)
  router.post('/admin/marketing/enquiries', ...SUPER_ADMIN, asyncRoute(async (request, response) => {
    const admin = (request as AuthenticatedRequest).user!;
    const parsed = createEnquirySchema.safeParse(request.body);
    if (!parsed.success) {
      response.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid enquiry details.' });
      return;
    }
    const d = parsed.data;
    const id = randomUUID();
    const enquiryCode = generateEnquiryCode();
    const initialStatus = d.demoDate ? 'demo_scheduled' : 'new';

    const { rows } = await database.query(
      `INSERT INTO marketing_enquiries (
         id, enquiry_code, visitor_name, phone, email, organization_type, plan_interest,
         start_timeline, address, city, state, pin_code, latitude, longitude,
         demo_date, demo_time, is_free_demo, source, visitor_notes, status, updated_by
       ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,TRUE,$17,$18,$19,$20)
       RETURNING *`,
      [
        id,
        enquiryCode,
        d.visitorName,
        d.phone,
        d.email,
        d.organizationType,
        d.planInterest,
        d.startTimeline,
        d.address,
        d.city,
        d.state,
        d.pinCode,
        d.latitude,
        d.longitude,
        d.demoDate || null,
        d.demoTime,
        d.source || 'admin_manual',
        d.visitorNotes,
        initialStatus,
        admin.id,
      ],
    );

    response.status(201).json({ enquiry: mapEnquiry(rows[0]) });
  }));

  // Super Admin update follow-up dates, reminder, status, and report notes
  router.patch('/admin/marketing/enquiries/:id', ...SUPER_ADMIN, asyncRoute(async (request, response) => {
    const admin = (request as AuthenticatedRequest).user!;
    const enquiryId = String(request.params.id ?? '');
    if (!UUID_RE.test(enquiryId)) {
      response.status(400).json({ error: 'Invalid enquiry ID.' });
      return;
    }
    const parsed = updateEnquirySchema.safeParse(request.body);
    if (!parsed.success) {
      response.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid update payload.' });
      return;
    }

    const d = parsed.data;
    const sets: string[] = [];
    const params: unknown[] = [];

    if (d.status !== undefined) {
      params.push(d.status);
      sets.push(`status = $${params.length}`);
    }
    if (d.followUpDate !== undefined) {
      params.push(d.followUpDate || null);
      sets.push(`follow_up_date = $${params.length}`);
    }
    if (d.nextFollowUpDate !== undefined) {
      params.push(d.nextFollowUpDate || null);
      sets.push(`next_follow_up_date = $${params.length}`);
    }
    if (d.reminderNote !== undefined) {
      params.push(d.reminderNote);
      sets.push(`reminder_note = $${params.length}`);
    }
    if (d.reportNotes !== undefined) {
      params.push(d.reportNotes);
      sets.push(`report_notes = $${params.length}`);
    }
    if (d.demoDate !== undefined) {
      params.push(d.demoDate || null);
      sets.push(`demo_date = $${params.length}`);
    }
    if (d.demoTime !== undefined) {
      params.push(d.demoTime);
      sets.push(`demo_time = $${params.length}`);
    }

    if (sets.length === 0) {
      response.status(400).json({ error: 'No fields to update.' });
      return;
    }

    params.push(admin.id);
    sets.push(`updated_by = $${params.length}`);
    sets.push('updated_at = NOW()');
    params.push(enquiryId);

    const { rows } = await database.query(
      `UPDATE marketing_enquiries SET ${sets.join(', ')} WHERE id = $${params.length} RETURNING *`,
      params,
    );
    if (!rows[0]) {
      response.status(404).json({ error: 'Enquiry not found.' });
      return;
    }

    response.json({ enquiry: mapEnquiry(rows[0]) });
  }));

  return router;
}
