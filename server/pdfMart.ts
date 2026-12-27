import { createHmac, randomUUID, timingSafeEqual } from 'node:crypto';
import { execFile } from 'node:child_process';
import { createReadStream, createWriteStream } from 'node:fs';
import fs from 'node:fs/promises';
import path from 'node:path';
import { promisify } from 'node:util';
import type { Request, RequestHandler, Response, Router } from 'express';
import { z } from 'zod';
export class HttpError extends Error {
  constructor(
    public readonly status: number,
    message: string,
    public readonly code: string,
  ) {
    super(message);
  }
}

const execFileAsync = promisify(execFile);

export const PDF_MART_COMMISSION_PERCENT = 10;
export const PDF_MART_MAX_UPLOAD_BYTES = 150 * 1024 * 1024;
const UUID_OR_ID = /^[a-zA-Z0-9_-]{4,80}$/;

export interface PdfMartDbClient {
  query: (text: string, params?: unknown[]) => Promise<{ rows: Array<Record<string, unknown>>; rowCount?: number | null }>;
  release?: () => void;
}

export interface PdfMartDbPool {
  query: (text: string, params?: unknown[]) => Promise<{ rows: Array<Record<string, unknown>>; rowCount?: number | null }>;
  connect?: () => Promise<PdfMartDbClient>;
}

async function withPdfTx<T>(database: PdfMartDbPool, fn: (client: PdfMartDbClient) => Promise<T>): Promise<T> {
  if (typeof database.connect !== 'function') {
    return fn(database);
  }
  const client = await database.connect();
  try {
    await client.query('BEGIN');
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    await client.query('ROLLBACK').catch(() => undefined);
    throw err;
  } finally {
    client.release?.();
  }
}

export interface PdfMartActor {
  id: string;
  email?: string;
  displayName?: string;
  isTeacher?: boolean;
  isStudent?: boolean;
}

export interface PdfMartRouteDeps {
  router: Router;
  database: PdfMartDbPool;
  publicLimiter: RequestHandler;
  writeLimiter: RequestHandler;
  requireMcqAuth: RequestHandler;
  requireMcqTeacher?: RequestHandler;
  asyncRoute: (handler: (req: Request, res: Response) => Promise<void>) => RequestHandler;
  userOf: (req: Request) => { id: string; loginId?: string; name?: string; email?: string; displayName?: string };
  resolveActorFromCookies: (req: Request) => Promise<PdfMartActor | null>;
  pdfMartDir: () => string;
  compressPdfWithGhostscript: (inputPath: string, outputPath: string, originalBytes: number) => Promise<boolean>;
  getPdfPageCount: (pdfPath: string) => Promise<number>;
  renderPdfPageJpeg: (pdfPath: string, pdfId: string, pageNum: number) => Promise<string>;
}

/* ============================================================================
 * PURE DOMAIN HELPERS (Exported for unit testing)
 * ========================================================================== */

export function computePdfCreatorPayout(amountPaise: number, commissionPercent = PDF_MART_COMMISSION_PERCENT): {
  amountPaise: number;
  platformFeePaise: number;
  creatorSharePaise: number;
  commissionPercent: number;
} {
  const safeAmount = Math.max(0, Math.round(Number(amountPaise) || 0));
  const safePct = Math.max(0, Math.min(100, Math.round(Number(commissionPercent) || PDF_MART_COMMISSION_PERCENT)));
  const platformFeePaise = Math.round((safeAmount * safePct) / 100);
  const creatorSharePaise = Math.max(0, safeAmount - platformFeePaise);
  return {
    amountPaise: safeAmount,
    platformFeePaise,
    creatorSharePaise,
    commissionPercent: safePct,
  };
}

export function verifyPdfRazorpaySignature(
  orderId: string,
  paymentId: string,
  signature: string,
  secret: string,
): boolean {
  if (!orderId || !paymentId || !signature || !secret) return false;
  const expected = createHmac('sha256', secret).update(`${orderId}|${paymentId}`).digest('hex');
  try {
    const a = Buffer.from(expected, 'utf8');
    const b = Buffer.from(signature.trim(), 'utf8');
    if (a.length !== b.length) return false;
    return timingSafeEqual(a, b);
  } catch {
    return false;
  }
}

export interface PdfAccessCheckInput {
  isActive: boolean;
  visibility?: string;
  pricePaise: number;
  previewPageLimit: number;
  allowDownload: boolean;
  teacherId: string;
  actorId?: string | null;
  hasPaidEntitlement: boolean;
}

export interface PdfAccessDecision {
  canViewMetadata: boolean;
  hasFullAccess: boolean;
  maxAllowedPage: number | null; // null means unlimited
  canDownload: boolean;
}

export function evaluatePdfAccess(input: PdfAccessCheckInput): PdfAccessDecision {
  const isOwner = Boolean(input.actorId && input.actorId === input.teacherId);
  if (isOwner) {
    return {
      canViewMetadata: true,
      hasFullAccess: true,
      maxAllowedPage: null,
      canDownload: true,
    };
  }
  if (!input.isActive) {
    return {
      canViewMetadata: false,
      hasFullAccess: false,
      maxAllowedPage: 0,
      canDownload: false,
    };
  }
  if (input.visibility === 'private') {
    return {
      canViewMetadata: false,
      hasFullAccess: false,
      maxAllowedPage: 0,
      canDownload: false,
    };
  }
  if (input.visibility === 'students_only' && !input.actorId) {
    return {
      canViewMetadata: false,
      hasFullAccess: false,
      maxAllowedPage: 0,
      canDownload: false,
    };
  }
  const isFree = Math.max(0, Number(input.pricePaise) || 0) === 0;
  const hasFullAccess = isFree || Boolean(input.hasPaidEntitlement);
  const parsedLimit = Number(input.previewPageLimit);
  const previewLimit = Math.max(0, Math.min(50, Math.floor(Number.isFinite(parsedLimit) ? parsedLimit : 3)));
  return {
    canViewMetadata: true,
    hasFullAccess,
    maxAllowedPage: hasFullAccess ? null : previewLimit,
    canDownload: hasFullAccess && Boolean(input.allowDownload),
  };
}

export async function extractPdfTextSearchMatches(
  pdfPath: string,
  query: string,
  maxAllowedPage: number | null,
): Promise<Array<{ page: number; snippet: string }>> {
  const q = query.trim().toLowerCase();
  if (q.length < 2) return [];
  try {
    const { stdout } = await execFileAsync('pdftotext', ['-enc', 'UTF-8', pdfPath, '-'], {
      timeout: 15_000,
      maxBuffer: 8 * 1024 * 1024,
    });
    const pages = String(stdout ?? '').split('\f');
    const results: Array<{ page: number; snippet: string }> = [];
    for (let i = 0; i < pages.length; i += 1) {
      const pageNum = i + 1;
      if (maxAllowedPage !== null && pageNum > maxAllowedPage) break;
      const text = pages[i].replace(/\s+/g, ' ').trim();
      if (!text) continue;
      const idx = text.toLowerCase().indexOf(q);
      if (idx !== -1) {
        const start = Math.max(0, idx - 55);
        const end = Math.min(text.length, idx + q.length + 75);
        const snippet = `${start > 0 ? '…' : ''}${text.slice(start, end)}${end < text.length ? '…' : ''}`;
        results.push({ page: pageNum, snippet });
        if (results.length >= 30) break;
      }
    }
    return results;
  } catch {
    return [];
  }
}

/* ============================================================================
 * ZOD SCHEMAS
 * ========================================================================== */

const collectionCreateSchema = z.object({
  name: z.string().trim().min(2).max(120),
  description: z.string().trim().max(500).optional().default(''),
  subject: z.string().trim().max(80).optional().default('General'),
  examCategory: z.string().trim().max(80).optional().default(''),
  coverImageUrl: z.string().trim().max(600_000).optional().default(''),
  sortOrder: z.number().int().min(0).max(9999).optional().default(0),
  isPublished: z.boolean().optional().default(true),
});

const collectionPatchSchema = z.object({
  name: z.string().trim().min(2).max(120).optional(),
  description: z.string().trim().max(500).optional(),
  subject: z.string().trim().max(80).optional(),
  examCategory: z.string().trim().max(80).optional(),
  coverImageUrl: z.string().trim().max(600_000).optional(),
  sortOrder: z.number().int().min(0).max(9999).optional(),
  isPublished: z.boolean().optional(),
});

const storefrontSettingsSchema = z.object({
  headline: z.string().trim().max(160).optional().default(''),
  subheadline: z.string().trim().max(320).optional().default(''),
  featuredPdfId: z.string().trim().max(80).nullable().optional(),
  accentColor: z.string().trim().regex(/^#[0-9a-fA-F]{6}$/).optional().default('#7C3AED'),
  showFreeShelf: z.boolean().optional().default(true),
  showPopularShelf: z.boolean().optional().default(true),
  defaultPreviewPages: z.number().int().min(0).max(50).optional().default(3),
});

const progressSchema = z.object({
  currentPage: z.number().int().min(1).max(5000),
  totalPages: z.number().int().min(0).max(5000).optional().default(0),
});

const bookmarkCreateSchema = z.object({
  pageNumber: z.number().int().min(1).max(5000),
  label: z.string().trim().max(160).optional().default(''),
});

const purchaseOrderSchema = z.object({
  gateway: z.enum(['razorpay', 'upi_utr']).optional().default('razorpay'),
  utrNumber: z.string().trim().max(80).optional(),
});

const purchaseVerifySchema = z.object({
  orderId: z.string().trim().min(4).max(120),
  razorpayOrderId: z.string().trim().min(4).max(120),
  razorpayPaymentId: z.string().trim().min(4).max(120),
  razorpaySignature: z.string().trim().min(16).max(256),
});

const purchaseDecisionSchema = z.object({
  decision: z.enum(['approved', 'rejected']),
});

function parseBody<T>(schema: z.ZodType<T>, req: Request): T {
  const parsed = schema.safeParse(req.body ?? {});
  if (!parsed.success) {
    throw new HttpError(400, parsed.error.issues[0]?.message || 'Invalid request payload.', 'INVALID_PAYLOAD');
  }
  return parsed.data;
}

/* ============================================================================
 * ROW MAPPERS
 * ========================================================================== */

function mapCollectionRow(row: Record<string, unknown>) {
  return {
    id: String(row.id),
    teacherId: String(row.teacher_id),
    name: String(row.name ?? ''),
    description: String(row.description ?? ''),
    subject: String(row.subject ?? 'General'),
    examCategory: String(row.exam_category ?? ''),
    coverImageUrl: String(row.cover_image_url ?? ''),
    sortOrder: Number(row.sort_order ?? 0),
    isPublished: row.is_published !== false,
    bookCount: Number(row.book_count ?? 0),
    createdAt: row.created_at instanceof Date ? row.created_at.toISOString() : String(row.created_at ?? ''),
    updatedAt: row.updated_at instanceof Date ? row.updated_at.toISOString() : String(row.updated_at ?? ''),
  };
}

/* ============================================================================
 * REGISTER PDF MART V2 ROUTES
 * ========================================================================== */

export function registerPdfMartV2Routes(deps: PdfMartRouteDeps): void {
  const {
    router,
    database,
    publicLimiter,
    writeLimiter,
    requireMcqAuth,
    requireMcqTeacher = requireMcqAuth,
    asyncRoute,
    userOf,
    resolveActorFromCookies,
    pdfMartDir,
    compressPdfWithGhostscript,
    getPdfPageCount,
    renderPdfPageJpeg,
  } = deps;

  async function hasStudentPaidForPdf(studentId: string | undefined, pdfId: string): Promise<boolean> {
    if (!studentId) return false;
    try {
      const { rows } = await database.query(
        `SELECT 1 FROM mcq_studio_pdf_purchases
          WHERE student_id = $1 AND pdf_id = $2 AND status = 'paid'
          LIMIT 1`,
        [studentId, pdfId],
      );
      return rows.length > 0;
    } catch {
      return false;
    }
  }

  /* --------------------------------------------------------------------------
   * 1. CREATOR COLLECTIONS CRUD
   * ------------------------------------------------------------------------*/
  router.get('/mcq-studio/pdf-mart/collections', requireMcqTeacher, asyncRoute(async (request, response) => {
    const user = userOf(request);
    try {
      const { rows } = await database.query(
        `SELECT c.*,
                (SELECT COUNT(*)::int FROM mcq_studio_pdf_mart p
                  WHERE p.teacher_id = c.teacher_id AND p.collection_id = c.id) AS book_count
           FROM mcq_studio_pdf_collections c
          WHERE c.teacher_id = $1 AND c.is_deleted = false
          ORDER BY c.sort_order ASC, c.updated_at DESC
          LIMIT 100`,
        [user.id],
      );
      response.set('Cache-Control', 'no-store').json({
        collections: rows.map(mapCollectionRow),
      });
    } catch {
      response.set('Cache-Control', 'no-store').json({ collections: [] });
    }
  }));

  router.post('/mcq-studio/pdf-mart/collections', requireMcqTeacher, writeLimiter, asyncRoute(async (request, response) => {
    const user = userOf(request);
    const data = parseBody(collectionCreateSchema, request);
    const id = `pdfcol-${randomUUID().slice(0, 12)}`;
    const { rows } = await database.query(
      `INSERT INTO mcq_studio_pdf_collections (
         id, teacher_id, name, description, subject, exam_category, cover_image_url, sort_order, is_published
       ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)
       RETURNING *`,
      [id, user.id, data.name, data.description, data.subject, data.examCategory, data.coverImageUrl, data.sortOrder, data.isPublished],
    );
    response.status(201).json({ collection: mapCollectionRow({ ...rows[0], book_count: 0 }) });
  }));

  router.patch('/mcq-studio/pdf-mart/collections/:id', requireMcqTeacher, writeLimiter, asyncRoute(async (request, response) => {
    const user = userOf(request);
    const id = String(request.params.id ?? '').trim();
    if (!UUID_OR_ID.test(id)) throw new HttpError(404, 'Collection not found.', 'NOT_FOUND');
    const data = parseBody(collectionPatchSchema, request);
    const existing = await database.query(
      `SELECT * FROM mcq_studio_pdf_collections WHERE id = $1 AND teacher_id = $2 AND is_deleted = false LIMIT 1`,
      [id, user.id],
    );
    if (!existing.rows[0]) throw new HttpError(404, 'Collection not found.', 'NOT_FOUND');
    const cur = existing.rows[0];
    const { rows } = await database.query(
      `UPDATE mcq_studio_pdf_collections
          SET name = $3,
              description = $4,
              subject = $5,
              exam_category = $6,
              cover_image_url = $7,
              sort_order = $8,
              is_published = $9,
              updated_at = now()
        WHERE id = $1 AND teacher_id = $2
        RETURNING *`,
      [
        id,
        user.id,
        data.name ?? cur.name,
        data.description ?? cur.description,
        data.subject ?? cur.subject,
        data.examCategory ?? cur.exam_category,
        data.coverImageUrl ?? cur.cover_image_url,
        data.sortOrder ?? cur.sort_order,
        data.isPublished ?? cur.is_published,
      ],
    );
    response.json({ collection: mapCollectionRow(rows[0]) });
  }));

  router.delete('/mcq-studio/pdf-mart/collections/:id', requireMcqTeacher, writeLimiter, asyncRoute(async (request, response) => {
    const user = userOf(request);
    const id = String(request.params.id ?? '').trim();
    if (!UUID_OR_ID.test(id)) throw new HttpError(404, 'Collection not found.', 'NOT_FOUND');
    const { rowCount } = await database.query(
      `UPDATE mcq_studio_pdf_collections SET is_deleted = true, updated_at = now()
        WHERE id = $1 AND teacher_id = $2 AND is_deleted = false`,
      [id, user.id],
    );
    if (!rowCount) throw new HttpError(404, 'Collection not found.', 'NOT_FOUND');
    await database.query(
      `UPDATE mcq_studio_pdf_mart SET collection_id = NULL, updated_at = now()
        WHERE teacher_id = $1 AND collection_id = $2`,
      [user.id, id],
    ).catch(() => {});
    response.json({ deleted: true, id });
  }));

  /* --------------------------------------------------------------------------
   * 2. CREATOR ANALYTICS & EARNINGS (100% REAL DATABASE AGGREGATES)
   * ------------------------------------------------------------------------*/
  router.get('/mcq-studio/pdf-mart/analytics', requireMcqTeacher, asyncRoute(async (request, response) => {
    const user = userOf(request);
    const [pubRes, readerRes, purchaseRes, recentRes] = await Promise.all([
      database.query(
        `SELECT id, title, subject, default_price_paise, is_active,
                COALESCE(compressed_size_bytes, 0) AS compressed_size_bytes,
                COALESCE(original_size_bytes, 0) AS original_size_bytes,
                COALESCE(page_count, 0) AS page_count,
                COALESCE(view_count, 0) AS view_count,
                created_at
           FROM mcq_studio_pdf_mart
          WHERE teacher_id = $1
          ORDER BY updated_at DESC`,
        [user.id],
      ),
      database.query(
        `SELECT rp.pdf_id,
                COUNT(DISTINCT rp.student_id)::int AS reader_count,
                COALESCE(ROUND(AVG(rp.progress_percent)), 0)::int AS avg_progress
           FROM mcq_studio_pdf_reading_progress rp
           INNER JOIN mcq_studio_pdf_mart p ON p.id = rp.pdf_id
          WHERE p.teacher_id = $1
          GROUP BY rp.pdf_id`,
        [user.id],
      ).catch(() => ({ rows: [] })),
      database.query(
        `SELECT pdf_id,
                COUNT(*)::int AS sales_count,
                COALESCE(SUM(amount_paise), 0)::bigint AS gross_paise,
                COALESCE(SUM(creator_share_paise), 0)::bigint AS creator_share_paise
           FROM mcq_studio_pdf_purchases
          WHERE teacher_id = $1 AND status = 'paid'
          GROUP BY pdf_id`,
        [user.id],
      ).catch(() => ({ rows: [] })),
      database.query(
        `SELECT pu.id, pu.pdf_id, p.title AS pdf_title, pu.student_name, pu.student_email,
                pu.amount_paise, pu.creator_share_paise, pu.gateway, pu.utr_number, pu.status, pu.created_at
           FROM mcq_studio_pdf_purchases pu
           INNER JOIN mcq_studio_pdf_mart p ON p.id = pu.pdf_id
          WHERE pu.teacher_id = $1
          ORDER BY pu.created_at DESC
          LIMIT 25`,
        [user.id],
      ).catch(() => ({ rows: [] })),
    ]);

    const readerMap = new Map<string, { readerCount: number; avgProgress: number }>();
    for (const r of readerRes.rows) {
      readerMap.set(String(r.pdf_id), {
        readerCount: Number(r.reader_count ?? 0),
        avgProgress: Number(r.avg_progress ?? 0),
      });
    }
    const salesMap = new Map<string, { salesCount: number; grossPaise: number; creatorSharePaise: number }>();
    for (const s of purchaseRes.rows) {
      salesMap.set(String(s.pdf_id), {
        salesCount: Number(s.sales_count ?? 0),
        grossPaise: Number(s.gross_paise ?? 0),
        creatorSharePaise: Number(s.creator_share_paise ?? 0),
      });
    }

    let publishedCount = 0;
    let draftCount = 0;
    let freeCount = 0;
    let paidCount = 0;
    let totalViews = 0;
    let totalReaders = 0;
    let totalSalesCount = 0;
    let totalGrossPaise = 0;
    let totalCreatorEarningsPaise = 0;
    let storageUsedBytes = 0;
    let storageSavedBytes = 0;

    const perPublication = pubRes.rows.map((p) => {
      const id = String(p.id);
      const isActive = p.is_active !== false;
      const pricePaise = Number(p.default_price_paise ?? 0);
      const compBytes = Number(p.compressed_size_bytes ?? 0);
      const origBytes = Number(p.original_size_bytes ?? 0);
      const views = Number(p.view_count ?? 0);
      const rInfo = readerMap.get(id) ?? { readerCount: 0, avgProgress: 0 };
      const sInfo = salesMap.get(id) ?? { salesCount: 0, grossPaise: 0, creatorSharePaise: 0 };

      if (isActive) publishedCount += 1;
      else draftCount += 1;
      if (pricePaise > 0) paidCount += 1;
      else freeCount += 1;

      totalViews += views;
      totalReaders += rInfo.readerCount;
      totalSalesCount += sInfo.salesCount;
      totalGrossPaise += sInfo.grossPaise;
      totalCreatorEarningsPaise += sInfo.creatorSharePaise;
      storageUsedBytes += compBytes;
      if (origBytes > compBytes) storageSavedBytes += origBytes - compBytes;

      return {
        id,
        title: String(p.title ?? ''),
        subject: String(p.subject ?? 'General'),
        isActive,
        pricePaise,
        pageCount: Number(p.page_count ?? 0),
        viewCount: views,
        readerCount: rInfo.readerCount,
        avgReadingProgress: rInfo.avgProgress,
        salesCount: sInfo.salesCount,
        grossPaise: sInfo.grossPaise,
        creatorSharePaise: sInfo.creatorSharePaise,
        storageBytes: compBytes,
      };
    });

    response.set('Cache-Control', 'no-store').json({
      summary: {
        totalPublications: pubRes.rows.length,
        publishedCount,
        draftCount,
        freeCount,
        paidCount,
        totalViews,
        totalReaders,
        totalSalesCount,
        totalGrossPaise,
        totalCreatorEarningsPaise,
        storageUsedBytes,
        storageSavedBytes,
      },
      publications: perPublication,
      recentPurchases: recentRes.rows.map((r) => ({
        id: String(r.id),
        pdfId: String(r.pdf_id),
        pdfTitle: String(r.pdf_title ?? ''),
        studentName: String(r.student_name ?? 'Student'),
        studentEmail: String(r.student_email ?? ''),
        amountPaise: Number(r.amount_paise ?? 0),
        creatorSharePaise: Number(r.creator_share_paise ?? 0),
        gateway: String(r.gateway ?? 'free'),
        utrNumber: r.utr_number ? String(r.utr_number) : null,
        status: String(r.status ?? 'pending'),
        createdAt: r.created_at instanceof Date ? r.created_at.toISOString() : String(r.created_at ?? ''),
      })),
    });
  }));

  /* --------------------------------------------------------------------------
   * 3. STOREFRONT SETTINGS (GET / PUT)
   * ------------------------------------------------------------------------*/
  router.get('/mcq-studio/pdf-mart/storefront-settings', requireMcqTeacher, asyncRoute(async (request, response) => {
    const user = userOf(request);
    try {
      const { rows } = await database.query(
        `SELECT * FROM mcq_studio_pdf_storefront_settings WHERE teacher_id = $1 LIMIT 1`,
        [user.id],
      );
      const r = rows[0];
      response.set('Cache-Control', 'no-store').json({
        settings: r
          ? {
              headline: String(r.headline ?? ''),
              subheadline: String(r.subheadline ?? ''),
              featuredPdfId: r.featured_pdf_id ? String(r.featured_pdf_id) : null,
              accentColor: String(r.accent_color ?? '#7C3AED'),
              showFreeShelf: r.show_free_shelf !== false,
              showPopularShelf: r.show_popular_shelf !== false,
              defaultPreviewPages: Number(r.default_preview_pages ?? 3),
            }
          : {
              headline: '',
              subheadline: '',
              featuredPdfId: null,
              accentColor: '#7C3AED',
              showFreeShelf: true,
              showPopularShelf: true,
              defaultPreviewPages: 3,
            },
      });
    } catch {
      response.set('Cache-Control', 'no-store').json({
        settings: {
          headline: '',
          subheadline: '',
          featuredPdfId: null,
          accentColor: '#7C3AED',
          showFreeShelf: true,
          showPopularShelf: true,
          defaultPreviewPages: 3,
        },
      });
    }
  }));

  router.put('/mcq-studio/pdf-mart/storefront-settings', requireMcqTeacher, writeLimiter, asyncRoute(async (request, response) => {
    const user = userOf(request);
    const data = parseBody(storefrontSettingsSchema, request);
    await database.query(
      `INSERT INTO mcq_studio_pdf_storefront_settings (
         teacher_id, headline, subheadline, featured_pdf_id, accent_color,
         show_free_shelf, show_popular_shelf, default_preview_pages, updated_at
       ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,now())
       ON CONFLICT (teacher_id) DO UPDATE SET
         headline = EXCLUDED.headline,
         subheadline = EXCLUDED.subheadline,
         featured_pdf_id = EXCLUDED.featured_pdf_id,
         accent_color = EXCLUDED.accent_color,
         show_free_shelf = EXCLUDED.show_free_shelf,
         show_popular_shelf = EXCLUDED.show_popular_shelf,
         default_preview_pages = EXCLUDED.default_preview_pages,
         updated_at = now()`,
      [
        user.id,
        data.headline,
        data.subheadline,
        data.featuredPdfId ?? null,
        data.accentColor,
        data.showFreeShelf,
        data.showPopularShelf,
        data.defaultPreviewPages,
      ],
    );
    response.json({ settings: data });
  }));

  /* --------------------------------------------------------------------------
   * 4. REPLACE PDF BINARY (Preserves Publication ID, Purchases & Metadata)
   * ------------------------------------------------------------------------*/
  router.post('/mcq-studio/pdf-mart/:id/replace-file', requireMcqTeacher, writeLimiter, asyncRoute(async (request, response) => {
    const user = userOf(request);
    const id = String(request.params.id ?? '').trim();
    if (!UUID_OR_ID.test(id)) throw new HttpError(404, 'Publication not found.', 'NOT_FOUND');

    const existingRes = await database.query(
      `SELECT id, storage_key FROM mcq_studio_pdf_mart WHERE id = $1 AND teacher_id = $2 LIMIT 1`,
      [id, user.id],
    );
    const existing = existingRes.rows[0];
    if (!existing) throw new HttpError(404, 'Publication not found.', 'NOT_FOUND');

    const contentLength = Number(request.headers['content-length'] ?? 0);
    if (contentLength > PDF_MART_MAX_UPLOAD_BYTES) {
      throw new HttpError(413, 'PDF exceeds maximum 150 MB limit.', 'FILE_TOO_LARGE');
    }

    const dir = pdfMartDir();
    await fs.mkdir(dir, { recursive: true });
    const rawKey = `${id}-rep-raw-${Date.now()}.pdf`;
    const finalKey = `${id}-${Date.now()}.pdf`;
    const rawPath = path.join(dir, rawKey);
    const finalPath = path.join(dir, finalKey);

    let received = 0;
    let headerBuf = Buffer.alloc(0);
    try {
      await new Promise<void>((resolve, reject) => {
        const ws = createWriteStream(rawPath);
        let failed = false;
        const fail = (err: Error) => {
          if (failed) return;
          failed = true;
          ws.destroy();
          reject(err);
        };
        request.on('data', (chunk: Buffer) => {
          received += chunk.length;
          if (headerBuf.length < 8) {
            headerBuf = Buffer.concat([headerBuf, chunk.subarray(0, 8 - headerBuf.length)]);
          }
          if (received > PDF_MART_MAX_UPLOAD_BYTES) {
            fail(new HttpError(413, 'PDF exceeds 150 MB limit.', 'FILE_TOO_LARGE'));
            request.resume();
            return;
          }
          if (!ws.write(chunk)) {
            request.pause();
            ws.once('drain', () => request.resume());
          }
        });
        request.on('end', () => ws.end());
        request.on('error', fail);
        ws.on('finish', () => { if (!failed) resolve(); });
        ws.on('error', fail);
      });

      if (received < 16 || !headerBuf.subarray(0, 5).equals(Buffer.from('%PDF-'))) {
        throw new HttpError(400, 'Invalid PDF file. Please upload a genuine .pdf document.', 'INVALID_PDF');
      }

      await compressPdfWithGhostscript(rawPath, finalPath, received);
      const hasFinal = await fs.stat(finalPath).then((s) => s.size > 0).catch(() => false);
      if (!hasFinal) {
        await fs.rename(rawPath, finalPath);
      }
      await fs.unlink(rawPath).catch(() => {});

      const finalStat = await fs.stat(finalPath);
      const compressedBytes = finalStat.size;
      const ratio = received > 0 && compressedBytes < received
        ? Math.round(((received - compressedBytes) / received) * 100)
        : 0;
      const pageCount = await getPdfPageCount(finalPath).catch(() => 0);
      const fileUrl = `/api/public/mcq-studio/pdf-mart/${encodeURIComponent(id)}/file`;

      await database.query(
        `UPDATE mcq_studio_pdf_mart
            SET file_url = $3,
                storage_key = $4,
                original_size_bytes = $5,
                compressed_size_bytes = $6,
                compression_ratio_percent = $7,
                page_count = $8,
                updated_at = now()
          WHERE id = $1 AND teacher_id = $2`,
        [id, user.id, fileUrl, finalKey, received, compressedBytes, ratio, pageCount],
      );

      // Remove old stored PDF and stale rendered page JPEG cache
      if (existing.storage_key) {
        await fs.unlink(path.join(dir, path.basename(String(existing.storage_key)))).catch(() => {});
      }
      await fs.rm(path.join(dir, 'pages', path.basename(id)), { recursive: true, force: true }).catch(() => {});

      // Pre-warm Page 1 thumbnail asynchronously
      renderPdfPageJpeg(finalPath, id, 1).catch(() => {});

      response.json({
        replaced: true,
        id,
        fileUrl,
        originalSizeBytes: received,
        compressedSizeBytes: compressedBytes,
        compressionRatioPercent: ratio,
        pageCount,
      });
    } catch (err) {
      await fs.unlink(rawPath).catch(() => {});
      await fs.unlink(finalPath).catch(() => {});
      throw err;
    }
  }));

  /* --------------------------------------------------------------------------
   * 5. AUTO-GENERATED PAGE-1 COVER THUMBNAIL (Public for active books)
   * ------------------------------------------------------------------------*/
  router.get('/public/mcq-studio/pdf-mart/:id/thumbnail', publicLimiter, asyncRoute(async (request, response) => {
    const id = String(request.params.id ?? '').trim();
    if (!UUID_OR_ID.test(id)) throw new HttpError(404, 'Thumbnail not found.', 'NOT_FOUND');

    const { rows } = await database.query(
      `SELECT id, teacher_id, storage_key, is_active, COALESCE(visibility, 'public') AS visibility FROM mcq_studio_pdf_mart WHERE id = $1 LIMIT 1`,
      [id],
    );
    const row = rows[0];
    if (!row || !row.storage_key) throw new HttpError(404, 'Thumbnail not found.', 'NOT_FOUND');
    const visibility = String(row.visibility ?? 'public');
    if (!row.is_active || visibility === 'private' || visibility === 'students_only') {
      const actor = await resolveActorFromCookies(request);
      const isOwner = Boolean(actor && actor.id === String(row.teacher_id));
      if (!row.is_active || visibility === 'private') {
        if (!isOwner) throw new HttpError(404, 'Thumbnail not found.', 'NOT_FOUND');
      } else if (visibility === 'students_only' && !actor?.id) {
        throw new HttpError(404, 'Thumbnail not found.', 'NOT_FOUND');
      }
    }

    const pdfPath = path.join(pdfMartDir(), path.basename(String(row.storage_key)));
    try {
      await fs.stat(pdfPath);
      const imgPath = await renderPdfPageJpeg(pdfPath, id, 1);
      const stat = await fs.stat(imgPath);
      response.setHeader('Content-Type', 'image/jpeg');
      response.setHeader('Content-Length', String(stat.size));
      response.setHeader('Cache-Control', row.is_active && visibility === 'public' ? 'public, max-age=86400' : 'private, no-store');
      const stream = createReadStream(imgPath);
      response.on('close', () => {
        if (!stream.destroyed) stream.destroy();
      });
      stream.on('error', () => { if (!response.headersSent) response.status(404).end(); });
      stream.pipe(response);
    } catch {
      throw new HttpError(404, 'Thumbnail unavailable.', 'THUMBNAIL_UNAVAILABLE');
    }
  }));

  /* --------------------------------------------------------------------------
   * 6. PDF TEXT SEARCH (Respects Paid Preview Limit!)
   * ------------------------------------------------------------------------*/
  router.get('/public/mcq-studio/pdf-mart/:id/search', publicLimiter, asyncRoute(async (request, response) => {
    const id = String(request.params.id ?? '').trim();
    const q = String(request.query.q ?? '').trim();
    if (!UUID_OR_ID.test(id)) throw new HttpError(404, 'PDF not found.', 'NOT_FOUND');
    if (q.length < 2) {
      response.json({ query: q, matches: [] });
      return;
    }

    const { rows } = await database.query(
      `SELECT id, teacher_id, storage_key, is_active, default_price_paise,
              COALESCE(visibility, 'public') AS visibility,
              COALESCE(preview_page_limit, 3) AS preview_page_limit,
              COALESCE(allow_download, false) AS allow_download
         FROM mcq_studio_pdf_mart WHERE id = $1 LIMIT 1`,
      [id],
    );
    const row = rows[0];
    if (!row || !row.storage_key) throw new HttpError(404, 'PDF not found.', 'NOT_FOUND');

    const actor = await resolveActorFromCookies(request);
    const hasPaid = await hasStudentPaidForPdf(actor?.id, id);
    const decision = evaluatePdfAccess({
      isActive: row.is_active !== false,
      visibility: String(row.visibility ?? 'public'),
      pricePaise: Number(row.default_price_paise ?? 0),
      previewPageLimit: Number(row.preview_page_limit ?? 3),
      allowDownload: Boolean(row.allow_download),
      teacherId: String(row.teacher_id),
      actorId: actor?.id,
      hasPaidEntitlement: hasPaid,
    });
    if (!decision.canViewMetadata) throw new HttpError(404, 'PDF not found.', 'NOT_FOUND');

    const pdfPath = path.join(pdfMartDir(), path.basename(String(row.storage_key)));
    const matches = await extractPdfTextSearchMatches(pdfPath, q, decision.maxAllowedPage);
    response.set('Cache-Control', 'private, max-age=60').json({
      query: q,
      matches,
      restrictedToPreviewPages: decision.maxAllowedPage,
    });
  }));

  /* --------------------------------------------------------------------------
   * 7. STUDENT READING PROGRESS, BOOKMARKS, WISHLIST & PERSONAL LIBRARY
   * ------------------------------------------------------------------------*/
  router.post('/mcq-studio/pdf-mart/:id/progress', requireMcqAuth, writeLimiter, asyncRoute(async (request, response) => {
    const user = userOf(request);
    const id = String(request.params.id ?? '').trim();
    if (!UUID_OR_ID.test(id)) throw new HttpError(404, 'PDF not found.', 'NOT_FOUND');
    const data = parseBody(progressSchema, request);
    const pct = data.totalPages > 0
      ? Math.max(0, Math.min(100, Math.round((data.currentPage / data.totalPages) * 100)))
      : 0;
    await database.query(
      `INSERT INTO mcq_studio_pdf_reading_progress (
         student_id, pdf_id, current_page, total_pages, progress_percent, last_read_at, updated_at
       ) VALUES ($1,$2,$3,$4,$5,now(),now())
       ON CONFLICT (student_id, pdf_id) DO UPDATE SET
         current_page = EXCLUDED.current_page,
         total_pages = GREATEST(mcq_studio_pdf_reading_progress.total_pages, EXCLUDED.total_pages),
         progress_percent = EXCLUDED.progress_percent,
         last_read_at = now(),
         updated_at = now()`,
      [user.id, id, data.currentPage, data.totalPages, pct],
    );
    response.json({ pdfId: id, currentPage: data.currentPage, totalPages: data.totalPages, progressPercent: pct });
  }));

  router.get('/mcq-studio/pdf-mart/:id/bookmarks', requireMcqAuth, asyncRoute(async (request, response) => {
    const user = userOf(request);
    const id = String(request.params.id ?? '').trim();
    if (!UUID_OR_ID.test(id)) throw new HttpError(404, 'PDF not found.', 'NOT_FOUND');
    const { rows } = await database.query(
      `SELECT id, pdf_id, page_number, label, created_at
         FROM mcq_studio_pdf_bookmarks
        WHERE student_id = $1 AND pdf_id = $2 AND is_deleted = false
        ORDER BY page_number ASC, created_at ASC`,
      [user.id, id],
    );
    response.set('Cache-Control', 'no-store').json({
      bookmarks: rows.map((r) => ({
        id: String(r.id),
        pdfId: String(r.pdf_id),
        pageNumber: Number(r.page_number ?? 1),
        label: String(r.label ?? ''),
        createdAt: r.created_at instanceof Date ? r.created_at.toISOString() : String(r.created_at ?? ''),
      })),
    });
  }));

  router.post('/mcq-studio/pdf-mart/:id/bookmarks', requireMcqAuth, writeLimiter, asyncRoute(async (request, response) => {
    const user = userOf(request);
    const id = String(request.params.id ?? '').trim();
    if (!UUID_OR_ID.test(id)) throw new HttpError(404, 'PDF not found.', 'NOT_FOUND');
    const data = parseBody(bookmarkCreateSchema, request);
    const bmId = `pdfbm-${randomUUID().slice(0, 12)}`;
    const { rows } = await database.query(
      `INSERT INTO mcq_studio_pdf_bookmarks (id, student_id, pdf_id, page_number, label)
       VALUES ($1,$2,$3,$4,$5)
       RETURNING id, pdf_id, page_number, label, created_at`,
      [bmId, user.id, id, data.pageNumber, data.label || `Page ${data.pageNumber}`],
    );
    const r = rows[0];
    response.status(201).json({
      bookmark: {
        id: String(r.id),
        pdfId: String(r.pdf_id),
        pageNumber: Number(r.page_number ?? 1),
        label: String(r.label ?? ''),
        createdAt: r.created_at instanceof Date ? r.created_at.toISOString() : String(r.created_at ?? ''),
      },
    });
  }));

  router.delete('/mcq-studio/pdf-mart/:id/bookmarks/:bookmarkId', requireMcqAuth, writeLimiter, asyncRoute(async (request, response) => {
    const user = userOf(request);
    const id = String(request.params.id ?? '').trim();
    const bmId = String(request.params.bookmarkId ?? '').trim();
    await database.query(
      `UPDATE mcq_studio_pdf_bookmarks SET is_deleted = true, updated_at = now()
        WHERE id = $1 AND student_id = $2 AND pdf_id = $3`,
      [bmId, user.id, id],
    );
    response.json({ deleted: true, id: bmId });
  }));

  router.post('/mcq-studio/pdf-mart/:id/wishlist', requireMcqAuth, writeLimiter, asyncRoute(async (request, response) => {
    const user = userOf(request);
    const id = String(request.params.id ?? '').trim();
    if (!UUID_OR_ID.test(id)) throw new HttpError(404, 'PDF not found.', 'NOT_FOUND');
    const existing = await database.query(
      `SELECT status FROM mcq_studio_pdf_wishlist WHERE student_id = $1 AND pdf_id = $2 LIMIT 1`,
      [user.id, id],
    );
    const nextStatus = existing.rows[0]?.status === 'active' ? 'removed' : 'active';
    await database.query(
      `INSERT INTO mcq_studio_pdf_wishlist (student_id, pdf_id, status, updated_at)
       VALUES ($1,$2,$3,now())
       ON CONFLICT (student_id, pdf_id) DO UPDATE SET status = EXCLUDED.status, updated_at = now()`,
      [user.id, id, nextStatus],
    );
    response.json({ pdfId: id, wishlisted: nextStatus === 'active' });
  }));

  router.get('/mcq-studio/pdf-mart/student/library', requireMcqAuth, asyncRoute(async (request, response) => {
    const user = userOf(request);
    const [purchasedRes, progressRes, wishlistRes] = await Promise.all([
      database.query(
        `SELECT DISTINCT pu.pdf_id, pu.status, pu.amount_paise, pu.created_at
           FROM mcq_studio_pdf_purchases pu
          WHERE pu.student_id = $1 AND pu.status IN ('paid', 'pending_verification')
          ORDER BY pu.created_at DESC`,
        [user.id],
      ).catch(() => ({ rows: [] })),
      database.query(
        `SELECT pdf_id, current_page, total_pages, progress_percent, last_read_at
           FROM mcq_studio_pdf_reading_progress
          WHERE student_id = $1
          ORDER BY last_read_at DESC
          LIMIT 50`,
        [user.id],
      ).catch(() => ({ rows: [] })),
      database.query(
        `SELECT pdf_id FROM mcq_studio_pdf_wishlist
          WHERE student_id = $1 AND status = 'active'`,
        [user.id],
      ).catch(() => ({ rows: [] })),
    ]);

    response.set('Cache-Control', 'no-store').json({
      purchasedPdfIds: purchasedRes.rows.filter((r) => r.status === 'paid').map((r) => String(r.pdf_id)),
      pendingPdfIds: purchasedRes.rows.filter((r) => r.status === 'pending_verification').map((r) => String(r.pdf_id)),
      readingProgress: progressRes.rows.map((r) => ({
        pdfId: String(r.pdf_id),
        currentPage: Number(r.current_page ?? 1),
        totalPages: Number(r.total_pages ?? 0),
        progressPercent: Number(r.progress_percent ?? 0),
        lastReadAt: r.last_read_at instanceof Date ? r.last_read_at.toISOString() : String(r.last_read_at ?? ''),
      })),
      wishlistedPdfIds: wishlistRes.rows.map((r) => String(r.pdf_id)),
    });
  }));

  /* --------------------------------------------------------------------------
   * 8. SERVER-VALIDATED PAID PDF PURCHASE (Razorpay HMAC + UPI/UTR Verification)
   * ------------------------------------------------------------------------*/
  router.post('/mcq-studio/pdf-mart/:id/purchase/order', requireMcqAuth, writeLimiter, asyncRoute(async (request, response) => {
    const user = userOf(request);
    const id = String(request.params.id ?? '').trim();
    if (!UUID_OR_ID.test(id)) throw new HttpError(404, 'Publication not found.', 'NOT_FOUND');
    const body = parseBody(purchaseOrderSchema, request);

    const { rows } = await database.query(
      `SELECT id, teacher_id, title, default_price_paise, platform_commission_percent, is_active,
              COALESCE(visibility, 'public') AS visibility
         FROM mcq_studio_pdf_mart WHERE id = $1 LIMIT 1`,
      [id],
    );
    const pdf = rows[0];
    if (!pdf || pdf.is_active === false || String(pdf.visibility ?? 'public') === 'private') {
      throw new HttpError(404, 'Publication is unavailable for purchase.', 'NOT_FOUND');
    }

    const pricePaise = Math.max(0, Number(pdf.default_price_paise ?? 0));
    const commissionPct = Number(pdf.platform_commission_percent ?? PDF_MART_COMMISSION_PERCENT);
    const payout = computePdfCreatorPayout(pricePaise, commissionPct);

    // Check if already purchased
    const alreadyPaid = await hasStudentPaidForPdf(user.id, id);
    if (alreadyPaid) {
      response.json({ alreadyOwned: true, status: 'paid', pdfId: id });
      return;
    }

    const orderId = `pdford-${randomUUID().slice(0, 12)}`;
    const studentEmail = user.email || user.loginId || '';
    const studentName = user.displayName || user.name || 'Student';

    // Free book: immediately grant entitlement atomically (prevent duplicate paid rows on concurrent clicks)
    if (pricePaise === 0) {
      const result = await withPdfTx(database, async (tx) => {
        await tx.query(`SELECT pg_advisory_xact_lock(hashtext($1))`, [`pdf_free:${user.id}:${id}`]);
        const existing = await tx.query(
          `SELECT id FROM mcq_studio_pdf_purchases WHERE student_id = $1 AND pdf_id = $2 AND status = 'paid' LIMIT 1`,
          [user.id, id],
        );
        if (existing.rows[0]) {
          return { alreadyOwned: true, orderId: String(existing.rows[0].id) };
        }
        await tx.query(
          `INSERT INTO mcq_studio_pdf_purchases (
             id, pdf_id, teacher_id, student_id, student_email, student_name,
             amount_paise, platform_fee_paise, creator_share_paise, gateway, status, verified_at
           ) VALUES ($1,$2,$3,$4,$5,$6,0,0,0,'free','paid',now())`,
          [orderId, id, String(pdf.teacher_id), user.id, studentEmail, studentName],
        );
        return { alreadyOwned: false, orderId };
      });
      if (result.alreadyOwned) {
        response.json({ alreadyOwned: true, orderId: result.orderId, status: 'paid', pdfId: id, gateway: 'free', amountPaise: 0 });
        return;
      }
      response.status(201).json({ orderId: result.orderId, status: 'paid', pdfId: id, gateway: 'free', amountPaise: 0 });
      return;
    }

    // UPI / UTR manual verification flow (with cross-table UTR replay protection)
    if (body.gateway === 'upi_utr') {
      const utr = (body.utrNumber || '').trim();
      if (utr.length < 6) {
        throw new HttpError(400, 'Please enter a valid UPI UTR / Transaction reference (min 6 characters).', 'INVALID_UTR');
      }
      const utrResult = await withPdfTx(database, async (tx) => {
        await tx.query(`SELECT pg_advisory_xact_lock(hashtext($1))`, [`utr:${utr.toLowerCase()}`]);
        const existingPending = await tx.query(
          `SELECT id, utr_number FROM mcq_studio_pdf_purchases
            WHERE student_id = $1 AND pdf_id = $2 AND status = 'pending_verification'
            ORDER BY created_at DESC LIMIT 1`,
          [user.id, id],
        );
        if (existingPending.rows[0]) {
          return { alreadyPending: true, orderId: String(existingPending.rows[0].id) };
        }
        const dupUtr = await tx.query(
          `SELECT 1 FROM mcq_studio_pdf_purchases WHERE LOWER(TRIM(utr_number)) = LOWER($1) AND status <> 'rejected'
           UNION ALL
           SELECT 1 FROM mcq_studio_student_pass_orders WHERE LOWER(TRIM(utr_number)) = LOWER($1) AND status <> 'rejected'
           UNION ALL
           SELECT 1 FROM mcq_studio_recharge_orders WHERE LOWER(TRIM(utr_number)) = LOWER($1) AND status <> 'rejected'
           UNION ALL
           SELECT 1 FROM mcq_studio_storage_orders WHERE LOWER(TRIM(utr_number)) = LOWER($1) AND status <> 'rejected'
           LIMIT 1`,
          [utr],
        );
        if (dupUtr.rows[0]) {
          throw new HttpError(409, 'This UPI UTR / transaction reference has already been submitted. Please enter a unique payment reference.', 'DUPLICATE_UTR');
        }
        await tx.query(
          `INSERT INTO mcq_studio_pdf_purchases (
             id, pdf_id, teacher_id, student_id, student_email, student_name,
             amount_paise, platform_fee_paise, creator_share_paise, gateway, utr_number, status
           ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,'upi_utr',$10,'pending_verification')`,
          [
            orderId,
            id,
            String(pdf.teacher_id),
            user.id,
            studentEmail,
            studentName,
            payout.amountPaise,
            payout.platformFeePaise,
            payout.creatorSharePaise,
            utr,
          ],
        );
        return { alreadyPending: false, orderId };
      });
      if (utrResult.alreadyPending) {
        response.status(200).json({
          orderId: utrResult.orderId,
          status: 'pending_verification',
          alreadyPending: true,
          gateway: 'upi_utr',
          amountPaise: payout.amountPaise,
          message: 'Your payment reference is already submitted and awaiting creator verification.',
        });
        return;
      }
      response.status(201).json({
        orderId: utrResult.orderId,
        status: 'pending_verification',
        gateway: 'upi_utr',
        amountPaise: payout.amountPaise,
        message: 'Payment reference submitted. Access unlocks once verified.',
      });
      return;
    }

    // Razorpay server-side order creation
    const keyId = process.env.RAZORPAY_KEY_ID?.trim();
    const keySecret = process.env.RAZORPAY_KEY_SECRET?.trim();
    if (!keyId || !keySecret) {
      throw new HttpError(
        503,
        'Online Razorpay checkout is not configured on this server. Please use UPI/UTR verification instead.',
        'RAZORPAY_NOT_CONFIGURED',
      );
    }

    const rzpBase = process.env.RAZORPAY_API_BASE?.trim() || 'https://api.razorpay.com/v1';
    const authHeader = `Basic ${Buffer.from(`${keyId}:${keySecret}`).toString('base64')}`;
    const rzpRes = await fetch(`${rzpBase}/orders`, {
      method: 'POST',
      headers: {
        Authorization: authHeader,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        amount: payout.amountPaise,
        currency: 'INR',
        receipt: orderId,
        notes: { pdfId: id, teacherId: String(pdf.teacher_id), studentId: user.id },
      }),
    });
    if (!rzpRes.ok) {
      throw new HttpError(502, 'Unable to initiate Razorpay checkout order. Please try again.', 'GATEWAY_ERROR');
    }
    const rzpOrder = (await rzpRes.json()) as { id?: string };
    if (!rzpOrder.id) {
      throw new HttpError(502, 'Invalid gateway order response.', 'GATEWAY_ERROR');
    }

    await database.query(
      `INSERT INTO mcq_studio_pdf_purchases (
         id, pdf_id, teacher_id, student_id, student_email, student_name,
         amount_paise, platform_fee_paise, creator_share_paise, gateway, razorpay_order_id, status
       ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,'razorpay',$10,'pending')`,
      [
        orderId,
        id,
        String(pdf.teacher_id),
        user.id,
        studentEmail,
        studentName,
        payout.amountPaise,
        payout.platformFeePaise,
        payout.creatorSharePaise,
        rzpOrder.id,
      ],
    );

    response.status(201).json({
      orderId,
      status: 'pending',
      gateway: 'razorpay',
      amountPaise: payout.amountPaise,
      razorpay: {
        keyId,
        orderId: rzpOrder.id,
        amount: payout.amountPaise,
        currency: 'INR',
        name: 'ELTNOY MCQCast PDF Mart',
        description: String(pdf.title ?? 'PDF Publication'),
      },
    });
  }));

  router.post('/mcq-studio/pdf-mart/:id/purchase/verify', requireMcqAuth, writeLimiter, asyncRoute(async (request, response) => {
    const user = userOf(request);
    const id = String(request.params.id ?? '').trim();
    const data = parseBody(purchaseVerifySchema, request);

    const keySecret = process.env.RAZORPAY_KEY_SECRET?.trim();
    if (!keySecret) {
      throw new HttpError(503, 'Payment verification secret is not configured.', 'RAZORPAY_NOT_CONFIGURED');
    }

    const orderRes = await database.query(
      `SELECT * FROM mcq_studio_pdf_purchases
        WHERE id = $1 AND pdf_id = $2 AND student_id = $3 AND razorpay_order_id = $4
        LIMIT 1`,
      [data.orderId, id, user.id, data.razorpayOrderId],
    );
    const order = orderRes.rows[0];
    if (!order) {
      throw new HttpError(404, 'Purchase order not found.', 'ORDER_NOT_FOUND');
    }
    if (order.status === 'paid') {
      response.json({ verified: true, status: 'paid', pdfId: id });
      return;
    }

    const validSig = verifyPdfRazorpaySignature(
      data.razorpayOrderId,
      data.razorpayPaymentId,
      data.razorpaySignature,
      keySecret,
    );
    if (!validSig) {
      await database.query(
        `UPDATE mcq_studio_pdf_purchases SET status = 'failed', updated_at = now() WHERE id = $1`,
        [data.orderId],
      );
      throw new HttpError(400, 'Payment signature verification failed. Access was not unlocked.', 'INVALID_SIGNATURE');
    }

    // Atomically mark paid (only once) + credit 90% creator share in a single DB transaction
    await withPdfTx(database, async (tx) => {
      const upd = await tx.query(
        `UPDATE mcq_studio_pdf_purchases
            SET razorpay_payment_id = $2,
                razorpay_signature = $3,
                status = 'paid',
                verified_at = now(),
                updated_at = now()
          WHERE id = $1 AND status <> 'paid'
          RETURNING teacher_id, creator_share_paise`,
        [data.orderId, data.razorpayPaymentId, data.razorpaySignature],
      );
      const paidRow = upd.rows[0];
      if (!paidRow) {
        // Already marked paid by a concurrent verify call; skip duplicate wallet credit
        return;
      }
      const sharePaise = Number(paidRow.creator_share_paise ?? 0);
      if (sharePaise > 0) {
        await tx.query(
          `INSERT INTO mcq_studio_wallets (user_id, earnings_paise, updated_at)
           VALUES ($1, $2, now())
           ON CONFLICT (user_id) DO UPDATE
             SET earnings_paise = mcq_studio_wallets.earnings_paise + EXCLUDED.earnings_paise,
                 updated_at = now()`,
          [String(paidRow.teacher_id), sharePaise],
        );
      }
    });

    response.json({ verified: true, status: 'paid', pdfId: id });
  }));

  router.post('/mcq-studio/pdf-mart/purchases/:purchaseId/decision', requireMcqTeacher, writeLimiter, asyncRoute(async (request, response) => {
    const user = userOf(request);
    const purchaseId = String(request.params.purchaseId ?? '').trim();
    if (!UUID_OR_ID.test(purchaseId)) throw new HttpError(404, 'Purchase not found.', 'NOT_FOUND');
    const data = parseBody(purchaseDecisionSchema, request);
    const nextStatus = data.decision === 'approved' ? 'paid' : 'rejected';

    await withPdfTx(database, async (tx) => {
      const { rows } = await tx.query(
        `UPDATE mcq_studio_pdf_purchases
            SET status = $3,
                verified_at = CASE WHEN $3 = 'paid' THEN now() ELSE verified_at END,
                updated_at = now()
          WHERE id = $1 AND teacher_id = $2 AND status = 'pending_verification'
          RETURNING *`,
        [purchaseId, user.id, nextStatus],
      );
      const updated = rows[0];
      if (!updated) {
        throw new HttpError(404, 'Pending purchase not found or already processed.', 'NOT_FOUND');
      }

      if (nextStatus === 'paid') {
        const sharePaise = Number(updated.creator_share_paise ?? 0);
        if (sharePaise > 0) {
          await tx.query(
            `INSERT INTO mcq_studio_wallets (user_id, earnings_paise, updated_at)
             VALUES ($1, $2, now())
             ON CONFLICT (user_id) DO UPDATE
               SET earnings_paise = mcq_studio_wallets.earnings_paise + EXCLUDED.earnings_paise,
                   updated_at = now()`,
            [user.id, sharePaise],
          );
        }
      }
    });

    response.json({ ok: true, id: purchaseId, status: nextStatus });
  }));

  /* --------------------------------------------------------------------------
   * 9. PUBLIC STUDENT STOREFRONT FEED (Real Data Only)
   * ------------------------------------------------------------------------*/
  router.get('/public/mcq-studio/pdf-mart/storefront/:handle', publicLimiter, asyncRoute(async (request, response) => {
    const handle = String(request.params.handle ?? '').trim().toLowerCase();
    if (!handle || handle.length > 80) throw new HttpError(404, 'Storefront not found.', 'NOT_FOUND');

    const chRes = await database.query(
      `SELECT user_id, handle, channel_name, tagline, bio, logo_url, accent_color
         FROM mcq_studio_channels
        WHERE lower(handle) = $1 AND is_public = true
        LIMIT 1`,
      [handle],
    );
    const channel = chRes.rows[0];
    if (!channel) throw new HttpError(404, 'Storefront not found.', 'NOT_FOUND');
    const teacherId = String(channel.user_id);

    const [settingsRes, collectionsRes, booksRes] = await Promise.all([
      database.query(
        `SELECT * FROM mcq_studio_pdf_storefront_settings WHERE teacher_id = $1 LIMIT 1`,
        [teacherId],
      ).catch(() => ({ rows: [] })),
      database.query(
        `SELECT * FROM mcq_studio_pdf_collections
          WHERE teacher_id = $1 AND is_deleted = false AND is_published = true
          ORDER BY sort_order ASC, created_at DESC`,
        [teacherId],
      ).catch(() => ({ rows: [] })),
      database.query(
        `SELECT p.*,
                (SELECT COUNT(DISTINCT rp.student_id)::int FROM mcq_studio_pdf_reading_progress rp WHERE rp.pdf_id = p.id) AS reader_count
           FROM mcq_studio_pdf_mart p
          WHERE p.teacher_id = $1 AND p.is_active = true AND COALESCE(p.visibility, 'public') IN ('public', 'students_only')
          ORDER BY p.created_at DESC
          LIMIT 150`,
        [teacherId],
      ),
    ]);

    const actor = await resolveActorFromCookies(request);
    let purchasedIds: string[] = [];
    let wishlistedIds: string[] = [];
    let progressList: Array<{ pdfId: string; currentPage: number; totalPages: number; progressPercent: number }> = [];

    if (actor?.id) {
      const [puRes, wlRes, prRes] = await Promise.all([
        database.query(
          `SELECT pdf_id FROM mcq_studio_pdf_purchases WHERE student_id = $1 AND status = 'paid'`,
          [actor.id],
        ).catch(() => ({ rows: [] })),
        database.query(
          `SELECT pdf_id FROM mcq_studio_pdf_wishlist WHERE student_id = $1 AND status = 'active'`,
          [actor.id],
        ).catch(() => ({ rows: [] })),
        database.query(
          `SELECT pdf_id, current_page, total_pages, progress_percent
             FROM mcq_studio_pdf_reading_progress WHERE student_id = $1 ORDER BY last_read_at DESC`,
          [actor.id],
        ).catch(() => ({ rows: [] })),
      ]);
      purchasedIds = puRes.rows.map((r) => String(r.pdf_id));
      wishlistedIds = wlRes.rows.map((r) => String(r.pdf_id));
      progressList = prRes.rows.map((r) => ({
        pdfId: String(r.pdf_id),
        currentPage: Number(r.current_page ?? 1),
        totalPages: Number(r.total_pages ?? 0),
        progressPercent: Number(r.progress_percent ?? 0),
      }));
    }

    const s = settingsRes.rows[0];
    response.set('Cache-Control', 'private, max-age=30').json({
      academy: {
        teacherId,
        handle: String(channel.handle),
        channelName: String(channel.channel_name),
        tagline: String(channel.tagline ?? ''),
        bio: String(channel.bio ?? ''),
        logoUrl: String(channel.logo_url ?? ''),
        accentColor: String(s?.accent_color || channel.accent_color || '#7C3AED'),
      },
      settings: {
        headline: String(s?.headline ?? ''),
        subheadline: String(s?.subheadline ?? ''),
        featuredPdfId: s?.featured_pdf_id ? String(s.featured_pdf_id) : null,
        showFreeShelf: s?.show_free_shelf !== false,
        showPopularShelf: s?.show_popular_shelf !== false,
      },
      collections: collectionsRes.rows.map(mapCollectionRow),
      publications: booksRes.rows.map((r) => ({
        id: String(r.id),
        teacherId: String(r.teacher_id),
        title: String(r.title ?? ''),
        subject: String(r.subject ?? 'General'),
        description: String(r.description ?? ''),
        fileUrl: String(r.file_url ?? ''),
        defaultPricePaise: Number(r.default_price_paise ?? 0),
        platformCommissionPercent: Number(r.platform_commission_percent ?? PDF_MART_COMMISSION_PERCENT),
        storageKey: r.storage_key ? String(r.storage_key) : null,
        originalSizeBytes: Number(r.original_size_bytes ?? 0),
        compressedSizeBytes: Number(r.compressed_size_bytes ?? 0),
        compressionRatioPercent: Number(r.compression_ratio_percent ?? 0),
        isActive: r.is_active !== false,
        authorName: String(r.author_name ?? ''),
        examCategory: String(r.exam_category ?? ''),
        language: String(r.language ?? 'English'),
        tags: Array.isArray(r.tags_json) ? r.tags_json.map(String) : [],
        collectionId: r.collection_id ? String(r.collection_id) : null,
        coverImageUrl: String(r.cover_image_url ?? ''),
        pageCount: Number(r.page_count ?? 0),
        previewPageLimit: Number(r.preview_page_limit ?? 3),
        allowDownload: Boolean(r.allow_download),
        allowPrint: Boolean(r.allow_print),
        isPrintable: Boolean(r.allow_print),
        visibility: String(r.visibility ?? 'public'),
        studentAccess: String(r.student_access ?? 'all'),
        viewCount: Number(r.view_count ?? 0),
        readerCount: Number(r.reader_count ?? 0),
        createdAt: r.created_at instanceof Date ? r.created_at.toISOString() : String(r.created_at ?? ''),
        updatedAt: r.updated_at instanceof Date ? r.updated_at.toISOString() : String(r.updated_at ?? ''),
      })),
      studentState: {
        isAuthenticated: Boolean(actor?.id),
        purchasedPdfIds: purchasedIds,
        wishlistedPdfIds: wishlistedIds,
        readingProgress: progressList,
      },
    });
  }));
}
