// Phase 3: NGO Funding Engine
// 1. Live "Proof-of-Impact" QR & Transparency Ledger
// 2. 1-Click Auto CSR Pitch & Utilization PDF Generator
// 3. Peer-to-Peer "My Cause" Micro-Fundraisers
//
// State is stored in `website_content.draft_json -> 'ngoFundingEngine'` (zero-migration pattern,
// tenant-isolated per institute). The public read-only endpoint exposes ONLY published ledger
// entries and active peer fundraisers with zero private/PII fields.
import { randomBytes, randomUUID } from 'node:crypto';
import express, { type NextFunction, type Request, type RequestHandler, type Response, type Router } from 'express';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import { requireAuth, requireRoles, type AuthenticatedRequest } from './auth.js';
import { auditActor, recordAuditEvent, runAuditedTransaction } from './audit.js';
import { pool } from './db.js';
import { buildPdfFromBlocks } from './docUtility.js';
import {
  buildCsrPitchPdfBlocks,
  buildPublicImpactLedgerUrl,
  computeUtilizationPercent,
  normalizeNgoFundingEngineState,
  type ImpactLedgerCategory,
  type ImpactLedgerEntry,
  type NgoFundingEngineState,
  type NgoFundingLiveMetrics,
  type PeerFundraiser,
  type PeerFundraiserStatus,
} from '../src/utils/ngoFundingEngine.js';

type Row = Record<string, unknown>;
interface QueryClient {
  query(text: string, values?: unknown[]): Promise<{ rows: Row[]; rowCount?: number | null }>;
}
export interface NgoFundingPool extends QueryClient {
  connect(): Promise<QueryClient & { release(): void }>;
}

const CENTER = [requireAuth, requireRoles('center')] as const;

const createLedgerSchema = z.object({
  title: z.string().trim().min(3, 'Enter a milestone title (min 3 characters).').max(180),
  category: z.enum([
    'education',
    'healthcare',
    'nutrition',
    'livelihood',
    'disaster_relief',
    'environment',
    'operations',
    'other',
  ]),
  amountInr: z.coerce.number().min(1, 'Amount must be at least ₹1.').max(100_000_000),
  beneficiariesCount: z.coerce.number().int().min(0).max(10_000_000).default(0),
  location: z.string().trim().max(140).optional().default(''),
  spentDate: z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD date format.'),
  voucherRef: z.string().trim().max(80).optional().default(''),
  proofNotes: z.string().trim().max(600).optional().default(''),
  isPublished: z.boolean().optional().default(true),
}).strict();

const patchLedgerSchema = z.object({
  title: z.string().trim().min(3).max(180).optional(),
  category: z.enum([
    'education',
    'healthcare',
    'nutrition',
    'livelihood',
    'disaster_relief',
    'environment',
    'operations',
    'other',
  ]).optional(),
  amountInr: z.coerce.number().min(1).max(100_000_000).optional(),
  beneficiariesCount: z.coerce.number().int().min(0).max(10_000_000).optional(),
  location: z.string().trim().max(140).optional(),
  spentDate: z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  voucherRef: z.string().trim().max(80).optional(),
  proofNotes: z.string().trim().max(600).optional(),
  isPublished: z.boolean().optional(),
  remove: z.boolean().optional(),
}).strict();

const createP2pSchema = z.object({
  championName: z.string().trim().min(2, 'Enter champion name.').max(120),
  championRole: z.string().trim().max(80).optional().default('Community Champion'),
  title: z.string().trim().min(4, 'Enter fundraiser title.').max(180),
  story: z.string().trim().max(600).optional().default(''),
  linkedCause: z.string().trim().max(140).optional().default('General NGO Impact Fund'),
  goalInr: z.coerce.number().min(100, 'Goal must be at least ₹100.').max(100_000_000),
}).strict();

const patchP2pSchema = z.object({
  championName: z.string().trim().min(2).max(120).optional(),
  championRole: z.string().trim().max(80).optional(),
  title: z.string().trim().min(4).max(180).optional(),
  story: z.string().trim().max(600).optional(),
  linkedCause: z.string().trim().max(140).optional(),
  goalInr: z.coerce.number().min(100).max(100_000_000).optional(),
  raisedInr: z.coerce.number().min(0).max(100_000_000).optional(),
  addRaisedInr: z.coerce.number().min(1).max(100_000_000).optional(),
  supportersCount: z.coerce.number().int().min(0).max(1_000_000).optional(),
  status: z.enum(['active', 'paused', 'completed']).optional(),
  remove: z.boolean().optional(),
}).strict();

const csrPitchSchema = z.object({
  targetCompany: z.string().trim().min(2, 'Enter the target corporate / CSR committee name.').max(140),
  csrFocusArea: z.string().trim().min(2).max(140).optional().default('Education & Scholarships'),
  proposedAskInr: z.coerce.number().min(1000, 'Proposed CSR ask must be at least ₹1,000.').max(500_000_000),
  projectTimeline: z.string().trim().max(80).optional().default('12 Months'),
  customExecutiveNote: z.string().trim().max(1200).optional().default(''),
  csr1Number: z.string().trim().max(60).optional(),
  darpanId: z.string().trim().max(60).optional(),
  has80G: z.boolean().optional(),
  has12A: z.boolean().optional(),
  contactPerson: z.string().trim().max(120).optional(),
  contactPhone: z.string().trim().max(30).optional(),
  saveDefaults: z.boolean().optional().default(true),
}).strict();

function asyncRoute(handler: (request: Request, response: Response) => Promise<void>): RequestHandler {
  return (request, response, next: NextFunction) => {
    void handler(request, response).catch(next);
  };
}

function generateShortCode(prefix: 'IMP' | 'P2P'): string {
  const year = new Date().getFullYear();
  const suffix = randomBytes(3).toString('hex').toUpperCase();
  return `${prefix}-${year}-${suffix}`;
}

function resolveRequestOrigin(request: Request): string {
  const proto = request.protocol === 'https' || request.get('x-forwarded-proto') === 'https' ? 'https' : 'http';
  const rawHost = String(
    request.get('x-eltnoy-original-host') || request.get('x-forwarded-host') || request.get('host') || 'eltnoy.com',
  ).split(',')[0].trim();
  const host = /^[a-z0-9.-]+(?::\d{1,5})?$/i.test(rawHost) ? rawHost : 'eltnoy.com';
  return `${proto}://${host}`;
}

async function loadFundingState(
  db: QueryClient,
  instituteId: string,
  options?: { forUpdate?: boolean },
): Promise<{ state: NgoFundingEngineState }> {
  if (options?.forUpdate) {
    await db.query(
      `INSERT INTO website_content (institute_id, draft_json, updated_at)
       VALUES ($1, '{}'::jsonb, NOW())
       ON CONFLICT (institute_id) DO NOTHING`,
      [instituteId],
    );
  }
  const { rows } = await db.query(
    `SELECT draft_json -> 'ngoFundingEngine' AS raw FROM website_content WHERE institute_id = $1 LIMIT 1${options?.forUpdate ? ' FOR UPDATE' : ''}`,
    [instituteId],
  );
  return {
    state: normalizeNgoFundingEngineState(rows[0]?.raw),
  };
}

async function saveFundingState(
  db: QueryClient,
  instituteId: string,
  nextState: NgoFundingEngineState,
): Promise<void> {
  await db.query(
    `INSERT INTO website_content (institute_id, draft_json, updated_at)
     VALUES ($1, jsonb_build_object('ngoFundingEngine', $2::jsonb), NOW())
     ON CONFLICT (institute_id) DO UPDATE SET
       draft_json = jsonb_set(
         COALESCE(website_content.draft_json, '{}'::jsonb),
         '{ngoFundingEngine}',
         $2::jsonb,
         true
       ),
       updated_at = NOW()`,
    [instituteId, JSON.stringify(nextState)],
  );
}

async function computeLiveMetrics(
  db: QueryClient,
  instituteId: string,
  state: NgoFundingEngineState,
): Promise<NgoFundingLiveMetrics> {
  const [userRes, siteRes, donRes, campRes, stuRes, volRes, memRes] = await Promise.all([
    db.query(
      `SELECT display_name, registration_number, contact_email, registered_address
       FROM users WHERE id = $1 LIMIT 1`,
      [instituteId],
    ).catch(() => ({ rows: [] as Row[] })),
    db.query(
      `SELECT slug, title FROM institute_websites WHERE institute_id = $1 LIMIT 1`,
      [instituteId],
    ).catch(() => ({ rows: [] as Row[] })),
    db.query(
      `SELECT COUNT(*)::int AS cnt, COALESCE(SUM(amount_paise), 0)::bigint AS total_paise
       FROM ngo_donations
       WHERE institute_id = $1
         AND status = 'verified'
         AND COALESCE(purpose, '') NOT ILIKE 'Job Fee:%'
         AND COALESCE(purpose, '') NOT ILIKE '%Scholarship%'
         AND COALESCE(purpose, '') NOT ILIKE '%Free Education%'
         AND COALESCE(purpose, '') NOT ILIKE '%Membership%'
         AND COALESCE(purpose, '') NOT ILIKE '%Volunteer%'
         AND COALESCE(purpose, '') NOT ILIKE '%Partnership%'
         AND COALESCE(purpose, '') NOT ILIKE '%Collaboration%'
         AND COALESCE(purpose, '') NOT ILIKE '%Internship%'`,
      [instituteId],
    ).catch(() => ({ rows: [{ cnt: 0, total_paise: 0 }] as Row[] })),
    db.query(
      `SELECT COUNT(*) FILTER (WHERE status = 'active')::int AS active_cnt,
              COALESCE(SUM(goal_paise) FILTER (WHERE status = 'active'), 0)::bigint AS goal_paise,
              COALESCE(SUM(raised_paise) FILTER (WHERE status = 'active'), 0)::bigint AS raised_paise
       FROM ngo_crowdfunding_campaigns WHERE institute_id = $1`,
      [instituteId],
    ).catch(() => ({ rows: [{ active_cnt: 0, goal_paise: 0, raised_paise: 0 }] as Row[] })),
    db.query(
      `SELECT COUNT(*)::int AS cnt FROM student_profiles WHERE institute_id = $1 AND verification_status = 'verified'`,
      [instituteId],
    ).catch(() => ({ rows: [{ cnt: 0 }] as Row[] })),
    db.query(
      `SELECT COUNT(*)::int AS cnt FROM volunteer_profiles WHERE institute_id = $1 AND verification_status = 'verified'`,
      [instituteId],
    ).catch(() => ({ rows: [{ cnt: 0 }] as Row[] })),
    db.query(
      `SELECT COUNT(*)::int AS cnt FROM ngo_memberships WHERE institute_id = $1 AND status = 'approved'`,
      [instituteId],
    ).catch(() => ({ rows: [{ cnt: 0 }] as Row[] })),
  ]);

  const user = userRes.rows[0] ?? {};
  const site = siteRes.rows[0] ?? {};
  const don = donRes.rows[0] ?? {};
  const camp = campRes.rows[0] ?? {};

  const verifiedDonationsPaise = Number(don.total_paise ?? 0) || 0;
  const verifiedDonationsCount = Number(don.cnt ?? 0) || 0;
  const utilizedFundsPaise = state.ledgerEntries.reduce((sum, e) => sum + e.amountPaise, 0);
  const publishedUtilizedFundsPaise = state.ledgerEntries
    .filter((e) => e.isPublished)
    .reduce((sum, e) => sum + e.amountPaise, 0);
  const totalBeneficiariesReached = state.ledgerEntries.reduce((sum, e) => sum + e.beneficiariesCount, 0);
  const activePeerFundraisers = state.peerFundraisers.filter((p) => p.status === 'active');
  const peerRaisedPaise = state.peerFundraisers.reduce((sum, p) => sum + p.raisedPaise, 0);
  const peerGoalPaise = activePeerFundraisers.reduce((sum, p) => sum + p.goalPaise, 0);

  return {
    ngoName: String(site.title || user.display_name || 'NGO Partner').trim(),
    slug: String(site.slug || '').trim(),
    registrationNumber: String(user.registration_number || '').trim(),
    contactEmail: String(user.contact_email || '').trim(),
    registeredAddress: String(user.registered_address || '').trim(),
    verifiedDonationsPaise,
    verifiedDonationsCount,
    utilizedFundsPaise,
    publishedUtilizedFundsPaise,
    utilizationPercent: computeUtilizationPercent(verifiedDonationsPaise, utilizedFundsPaise),
    totalBeneficiariesReached,
    activeCampaignsCount: Number(camp.active_cnt ?? 0) || 0,
    campaignsGoalPaise: Number(camp.goal_paise ?? 0) || 0,
    campaignsRaisedPaise: Number(camp.raised_paise ?? 0) || 0,
    verifiedStudentsCount: Number(stuRes.rows[0]?.cnt ?? 0) || 0,
    verifiedVolunteersCount: Number(volRes.rows[0]?.cnt ?? 0) || 0,
    approvedMembersCount: Number(memRes.rows[0]?.cnt ?? 0) || 0,
    activePeerFundraisersCount: activePeerFundraisers.length,
    peerRaisedPaise,
    peerGoalPaise,
  };
}

function sanitizeFileSlug(text: string): string {
  const clean = text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 48);
  return clean || 'csr-pitch';
}

export function createNgoFundingEngineRouter(database: NgoFundingPool = pool): Router {
  const router = express.Router();
  const csrPdfLimiter = rateLimit({
    windowMs: 60 * 1000,
    max: 15,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Too many CSR Pitch PDF requests. Please wait a minute.' },
  });

  // 1. Load complete NGO Funding Engine state + live metrics
  router.get('/ngo/admin/funding-engine', ...CENTER, asyncRoute(async (request, response) => {
    const user = (request as AuthenticatedRequest).user!;
    const { state } = await loadFundingState(database, user.id);
    const metrics = await computeLiveMetrics(database, user.id, state);
    const origin = resolveRequestOrigin(request);
    const publicLedgerUrl = metrics.slug ? buildPublicImpactLedgerUrl(origin, metrics.slug) : '';
    response.set('Cache-Control', 'no-store').json({ state, metrics, publicLedgerUrl });
  }));

  // 2. Create a Proof-of-Impact Ledger entry (generates IMP-YYYY-XXXXXX proof code)
  router.post('/ngo/admin/funding-engine/ledger', ...CENTER, asyncRoute(async (request, response) => {
    const user = (request as AuthenticatedRequest).user!;
    const parsed = createLedgerSchema.safeParse(request.body ?? {});
    if (!parsed.success) {
      response.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid impact entry.' });
      return;
    }
    const nowIso = new Date().toISOString();
    const amountPaise = Math.round(parsed.data.amountInr * 100);
    const newEntry: ImpactLedgerEntry = {
      id: randomUUID(),
      proofCode: generateShortCode('IMP'),
      title: parsed.data.title,
      category: parsed.data.category as ImpactLedgerCategory,
      amountPaise,
      beneficiariesCount: parsed.data.beneficiariesCount,
      location: parsed.data.location,
      spentDate: parsed.data.spentDate,
      voucherRef: parsed.data.voucherRef,
      proofNotes: parsed.data.proofNotes,
      isPublished: parsed.data.isPublished,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    const nextState = await runAuditedTransaction(database, async (client) => {
      const { state } = await loadFundingState(client, user.id, { forUpdate: true });
      const updatedState: NgoFundingEngineState = {
        ...state,
        ledgerEntries: [newEntry, ...state.ledgerEntries].slice(0, 200),
      };
      await saveFundingState(client, user.id, updatedState);
      await recordAuditEvent(client, {
        action: 'ngo_funding.ledger_created',
        actor: auditActor(request),
        organizationId: user.id,
        resourceId: newEntry.id,
        metadata: {
          proof_code: newEntry.proofCode,
          category: newEntry.category,
          amount_paise: newEntry.amountPaise,
        },
      });
      return updatedState;
    });
    const metrics = await computeLiveMetrics(database, user.id, nextState);
    response.status(201).json({ entry: newEntry, state: nextState, metrics });
  }));

  // 3. Update, toggle publish, or remove a Proof-of-Impact Ledger entry
  router.patch('/ngo/admin/funding-engine/ledger/:entryId', ...CENTER, asyncRoute(async (request, response) => {
    const user = (request as AuthenticatedRequest).user!;
    const entryId = String(request.params.entryId || '').trim();
    const parsed = patchLedgerSchema.safeParse(request.body ?? {});
    if (!parsed.success) {
      response.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid update.' });
      return;
    }
    const removed = parsed.data.remove === true;
    const nowIso = new Date().toISOString();
    const txResult = await runAuditedTransaction(database, async (client) => {
      const { state } = await loadFundingState(client, user.id, { forUpdate: true });
      const existing = state.ledgerEntries.find((e) => e.id === entryId);
      if (!existing) return null;
      let updatedEntry = null as ImpactLedgerEntry | null;
      const nextEntries = removed
        ? state.ledgerEntries.filter((e) => e.id !== entryId)
        : state.ledgerEntries.map((e) => {
            if (e.id !== entryId) return e;
            updatedEntry = {
              ...e,
              title: parsed.data.title ?? e.title,
              category: (parsed.data.category as ImpactLedgerCategory | undefined) ?? e.category,
              amountPaise: parsed.data.amountInr !== undefined ? Math.round(parsed.data.amountInr * 100) : e.amountPaise,
              beneficiariesCount: parsed.data.beneficiariesCount ?? e.beneficiariesCount,
              location: parsed.data.location ?? e.location,
              spentDate: parsed.data.spentDate ?? e.spentDate,
              voucherRef: parsed.data.voucherRef ?? e.voucherRef,
              proofNotes: parsed.data.proofNotes ?? e.proofNotes,
              isPublished: parsed.data.isPublished ?? e.isPublished,
              updatedAt: nowIso,
            };
            return updatedEntry;
          });
      const nextState: NgoFundingEngineState = { ...state, ledgerEntries: nextEntries };
      await saveFundingState(client, user.id, nextState);
      await recordAuditEvent(client, {
        action: 'ngo_funding.ledger_updated',
        actor: auditActor(request),
        organizationId: user.id,
        resourceId: entryId,
        metadata: {
          proof_code: existing.proofCode,
          is_published: updatedEntry ? updatedEntry.isPublished : false,
          removed,
        },
      });
      return { updatedEntry, nextState };
    });
    if (!txResult) {
      response.status(404).json({ error: 'Impact ledger entry not found.' });
      return;
    }
    const metrics = await computeLiveMetrics(database, user.id, txResult.nextState);
    response.status(200).json({ entry: txResult.updatedEntry, removed, state: txResult.nextState, metrics });
  }));

  // 4. Create a Peer-to-Peer "My Cause" micro-fundraiser
  router.post('/ngo/admin/funding-engine/peer-fundraisers', ...CENTER, asyncRoute(async (request, response) => {
    const user = (request as AuthenticatedRequest).user!;
    const parsed = createP2pSchema.safeParse(request.body ?? {});
    if (!parsed.success) {
      response.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid fundraiser details.' });
      return;
    }
    const nowIso = new Date().toISOString();
    const goalPaise = Math.round(parsed.data.goalInr * 100);
    const newFundraiser: PeerFundraiser = {
      id: randomUUID(),
      fundraiserCode: generateShortCode('P2P'),
      championName: parsed.data.championName,
      championRole: parsed.data.championRole || 'Community Champion',
      title: parsed.data.title,
      story: parsed.data.story,
      linkedCause: parsed.data.linkedCause || 'General NGO Impact Fund',
      goalPaise,
      raisedPaise: 0,
      supportersCount: 0,
      status: 'active',
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    const nextState = await runAuditedTransaction(database, async (client) => {
      const { state } = await loadFundingState(client, user.id, { forUpdate: true });
      const updatedState: NgoFundingEngineState = {
        ...state,
        peerFundraisers: [newFundraiser, ...state.peerFundraisers].slice(0, 150),
      };
      await saveFundingState(client, user.id, updatedState);
      await recordAuditEvent(client, {
        action: 'ngo_funding.p2p_created',
        actor: auditActor(request),
        organizationId: user.id,
        resourceId: newFundraiser.id,
        metadata: {
          fundraiser_code: newFundraiser.fundraiserCode,
          goal_paise: newFundraiser.goalPaise,
        },
      });
      return updatedState;
    });
    const metrics = await computeLiveMetrics(database, user.id, nextState);
    response.status(201).json({ fundraiser: newFundraiser, state: nextState, metrics });
  }));

  // 5. Update a Peer-to-Peer micro-fundraiser (log contribution, change status, or remove)
  router.patch('/ngo/admin/funding-engine/peer-fundraisers/:fundraiserId', ...CENTER, asyncRoute(async (request, response) => {
    const user = (request as AuthenticatedRequest).user!;
    const fundraiserId = String(request.params.fundraiserId || '').trim();
    const parsed = patchP2pSchema.safeParse(request.body ?? {});
    if (!parsed.success) {
      response.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid fundraiser update.' });
      return;
    }
    const removed = parsed.data.remove === true;
    const nowIso = new Date().toISOString();
    const txResult = await runAuditedTransaction(database, async (client) => {
      const { state } = await loadFundingState(client, user.id, { forUpdate: true });
      const existing = state.peerFundraisers.find((f) => f.id === fundraiserId);
      if (!existing) return null;
      let updated = null as PeerFundraiser | null;
      const nextList = removed
        ? state.peerFundraisers.filter((f) => f.id !== fundraiserId)
        : state.peerFundraisers.map((f) => {
            if (f.id !== fundraiserId) return f;
            const nextRaised = parsed.data.addRaisedInr !== undefined
              ? f.raisedPaise + Math.round(parsed.data.addRaisedInr * 100)
              : parsed.data.raisedInr !== undefined
                ? Math.round(parsed.data.raisedInr * 100)
                : f.raisedPaise;
            const nextSupporters = parsed.data.supportersCount !== undefined
              ? parsed.data.supportersCount
              : parsed.data.addRaisedInr !== undefined
                ? f.supportersCount + 1
                : f.supportersCount;
            updated = {
              ...f,
              championName: parsed.data.championName ?? f.championName,
              championRole: parsed.data.championRole ?? f.championRole,
              title: parsed.data.title ?? f.title,
              story: parsed.data.story ?? f.story,
              linkedCause: parsed.data.linkedCause ?? f.linkedCause,
              goalPaise: parsed.data.goalInr !== undefined ? Math.round(parsed.data.goalInr * 100) : f.goalPaise,
              raisedPaise: nextRaised,
              supportersCount: nextSupporters,
              status: (parsed.data.status as PeerFundraiserStatus | undefined) ?? f.status,
              updatedAt: nowIso,
            };
            return updated;
          });
      const nextState: NgoFundingEngineState = { ...state, peerFundraisers: nextList };
      await saveFundingState(client, user.id, nextState);
      await recordAuditEvent(client, {
        action: 'ngo_funding.p2p_updated',
        actor: auditActor(request),
        organizationId: user.id,
        resourceId: fundraiserId,
        metadata: {
          fundraiser_code: existing.fundraiserCode,
          status: removed ? 'removed' : (updated?.status ?? existing.status),
          raised_paise: updated?.raisedPaise ?? existing.raisedPaise,
        },
      });
      return { updated, nextState };
    });
    if (!txResult) {
      response.status(404).json({ error: 'Peer fundraiser not found.' });
      return;
    }
    const metrics = await computeLiveMetrics(database, user.id, txResult.nextState);
    response.status(200).json({ fundraiser: txResult.updated, removed, state: txResult.nextState, metrics });
  }));

  // 6. 1-Click Auto CSR Pitch & Utilization PDF Generator
  router.post('/ngo/admin/funding-engine/csr-pitch-pdf', ...CENTER, csrPdfLimiter, asyncRoute(async (request, response) => {
    const user = (request as AuthenticatedRequest).user!;
    const parsed = csrPitchSchema.safeParse(request.body ?? {});
    if (!parsed.success) {
      response.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid CSR pitch parameters.' });
      return;
    }

    const proposedAskPaise = Math.round(parsed.data.proposedAskInr * 100);
    const effectiveState = await runAuditedTransaction(database, async (client) => {
      const { state } = await loadFundingState(client, user.id, { forUpdate: parsed.data.saveDefaults });
      const nextCsrDefaults = {
        ...state.csrDefaults,
        csr1Number: parsed.data.csr1Number !== undefined ? parsed.data.csr1Number : state.csrDefaults.csr1Number,
        darpanId: parsed.data.darpanId !== undefined ? parsed.data.darpanId : state.csrDefaults.darpanId,
        has80G: parsed.data.has80G !== undefined ? parsed.data.has80G : state.csrDefaults.has80G,
        has12A: parsed.data.has12A !== undefined ? parsed.data.has12A : state.csrDefaults.has12A,
        contactPerson: parsed.data.contactPerson !== undefined ? parsed.data.contactPerson : state.csrDefaults.contactPerson,
        contactPhone: parsed.data.contactPhone !== undefined ? parsed.data.contactPhone : state.csrDefaults.contactPhone,
      };
      const nextState: NgoFundingEngineState = { ...state, csrDefaults: nextCsrDefaults };
      if (parsed.data.saveDefaults) {
        await saveFundingState(client, user.id, nextState);
      }
      await recordAuditEvent(client, {
        action: 'ngo_funding.csr_pitch_generated',
        actor: auditActor(request),
        organizationId: user.id,
        resourceId: user.id,
        metadata: {
          target_company: parsed.data.targetCompany,
          ask_paise: proposedAskPaise,
        },
      });
      return nextState;
    });

    const metrics = await computeLiveMetrics(database, user.id, effectiveState);
    const origin = resolveRequestOrigin(request);
    const publicLedgerUrl = metrics.slug
      ? buildPublicImpactLedgerUrl(origin, metrics.slug)
      : `${origin}/i/your-ngo`;

    const blocks = buildCsrPitchPdfBlocks({
      metrics,
      state: effectiveState,
      targetCompany: parsed.data.targetCompany,
      csrFocusArea: parsed.data.csrFocusArea,
      proposedAskPaise,
      projectTimeline: parsed.data.projectTimeline,
      customExecutiveNote: parsed.data.customExecutiveNote,
      generatedDateIso: new Date().toISOString(),
      publicLedgerUrl,
    });
    const pdfBuffer = buildPdfFromBlocks(blocks, `${metrics.ngoName} - CSR Partnership Proposal`);
    const fileName = `${sanitizeFileSlug(metrics.ngoName)}-csr-pitch-${sanitizeFileSlug(parsed.data.targetCompany)}.pdf`;

    response.status(200).json({
      fileName,
      mimeType: 'application/pdf',
      sizeBytes: pdfBuffer.length,
      base64: pdfBuffer.toString('base64'),
      state: effectiveState,
      metrics,
    });
  }));

  // 7. Public Donor-Verifiable Proof-of-Impact Transparency Ledger (read-only, zero PII)
  router.get('/public/sites/:username/impact-ledger', asyncRoute(async (request, response) => {
    const username = String(request.params.username || '').trim().toLowerCase();
    if (!username || username.length > 80) {
      response.status(404).json({ error: 'Public impact ledger not found.' });
      return;
    }
    const { rows } = await database.query(
      `SELECT u.id AS institute_id, u.display_name, u.registration_number,
              w.slug, w.title, w.tagline,
              wc.draft_json->'ngoFundingEngine' AS funding_engine
       FROM institute_websites w
       JOIN users u ON u.id = w.institute_id
       LEFT JOIN institute_verifications iv ON iv.institution_id = u.id
       LEFT JOIN website_content wc ON wc.institute_id = u.id
       WHERE lower(w.slug) = lower($1)
         AND w.status = 'active'
         AND u.role = 'center'
         AND u.account_status = 'approved'
         AND iv.suspended_at IS NULL
       LIMIT 1`,
      [username],
    );
    const site = rows[0];
    if (!site) {
      response.status(404).json({ error: 'Public impact ledger not found.' });
      return;
    }
    const instituteId = String(site.institute_id);
    const state = normalizeNgoFundingEngineState(site.funding_engine);
    const metrics = await computeLiveMetrics(database, instituteId, state);

    const publishedLedger = state.ledgerEntries
      .filter((e) => e.isPublished)
      .map((e) => ({
        proofCode: e.proofCode,
        title: e.title,
        category: e.category,
        amountPaise: e.amountPaise,
        beneficiariesCount: e.beneficiariesCount,
        location: e.location,
        spentDate: e.spentDate,
        voucherRef: e.voucherRef,
        proofNotes: e.proofNotes,
      }));

    const activePeerFundraisers = state.peerFundraisers
      .filter((p) => p.status === 'active')
      .map((p) => ({
        fundraiserCode: p.fundraiserCode,
        championName: p.championName,
        championRole: p.championRole,
        title: p.title,
        story: p.story,
        linkedCause: p.linkedCause,
        goalPaise: p.goalPaise,
        raisedPaise: p.raisedPaise,
        supportersCount: p.supportersCount,
      }));

    const proofQuery = typeof request.query.proof === 'string' ? request.query.proof.trim().toUpperCase() : '';
    const highlightedProof = proofQuery
      ? publishedLedger.find((e) => e.proofCode.toUpperCase() === proofQuery) ?? null
      : null;

    response.set('Cache-Control', 'public, max-age=60').json({
      organization: {
        name: String(site.title || site.display_name || ''),
        slug: String(site.slug || ''),
        tagline: String(site.tagline || ''),
        registrationNumber: String(site.registration_number || ''),
        compliance: {
          csr1Number: state.csrDefaults.csr1Number,
          darpanId: state.csrDefaults.darpanId,
          has80G: state.csrDefaults.has80G,
          has12A: state.csrDefaults.has12A,
        },
      },
      summary: {
        verifiedDonationsPaise: metrics.verifiedDonationsPaise,
        verifiedDonationsCount: metrics.verifiedDonationsCount,
        publishedUtilizedFundsPaise: metrics.publishedUtilizedFundsPaise,
        utilizationPercent: computeUtilizationPercent(
          metrics.verifiedDonationsPaise,
          metrics.publishedUtilizedFundsPaise,
        ),
        totalBeneficiariesReached: publishedLedger.reduce((sum, e) => sum + e.beneficiariesCount, 0),
        publishedEntriesCount: publishedLedger.length,
        activePeerFundraisersCount: activePeerFundraisers.length,
      },
      highlightedProof,
      ledger: publishedLedger,
      peerFundraisers: activePeerFundraisers,
    });
  }));

  return router;
}
