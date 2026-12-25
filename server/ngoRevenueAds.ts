// DB-backed NGO Revenue Orders (UPI UTR approval queue) & 1:1 Sidebar Promo/Monetization Ads Manager
import { randomUUID } from 'node:crypto';
import express, { type Request, type Response, type NextFunction, type Router } from 'express';
import { pool } from './db.js';
import { requireAuth, requireRoles, requireSuperAdmin, type AuthenticatedRequest } from './auth.js';
import { requireCenterPermission } from './centerRbac.js';

const CENTER = [requireAuth, requireRoles('center')] as const;
const SUPER_ADMIN = [requireAuth, requireRoles('official'), requireSuperAdmin] as const;

const VALID_TAGS = new Set(['NEW LAUNCH', 'MONETIZATION AD']);
const VALID_MODULES = new Set([
  'ai_mentor',
  'paid_reports',
  'cloud_storage',
  'marketing_services',
  'services_store',
  'utility_tools',
]);
const VALID_ORDER_STATUSES = new Set(['pending_verification', 'approved', 'completed', 'rejected']);

const asyncRoute =
  (fn: (req: Request, res: Response, next: NextFunction) => Promise<unknown>) =>
  (req: Request, res: Response, next: NextFunction) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };

function cleanStr(value: unknown, maxLen: number): string {
  return String(value ?? '').trim().slice(0, maxLen);
}

function cleanOptionalUrl(value: unknown): string | null {
  const s = String(value ?? '').trim().slice(0, 500);
  if (!s) return null;
  if (/^https?:\/\//i.test(s)) return s;
  return null;
}

const NGO_ONLY_PROMO_RE = /\bngo\b|csr\s*funding|csr\s*\/\s*project|80g|12a|fcra|non-profit|institute-ngo-portal|csr-project-file|ngo-mobile-app/i;

export interface SidebarPromoCandidate {
  id: string;
  badge?: string | null;
  title?: string | null;
  subtitle?: string | null;
  targetSectionId?: string | null;
  externalUrl?: string | null;
  imageUrl?: string | null;
  sponsorName?: string | null;
  [key: string]: unknown;
}

/**
 * Enforces organization-type eligibility server-side:
 * ET-001 (School) and other non-NGO orgs must never receive NGO-only promos.
 * ET-002 (NGO) may receive eligible NGO and general institutional promos.
 */
export function isSidebarPromoEligibleForOrg(ad: SidebarPromoCandidate, orgTypeCode: string): boolean {
  const code = String(orgTypeCode || 'ET-001').trim().toUpperCase();
  if (code === 'ET-002') return true;
  const corpus = [
    ad.id,
    ad.badge,
    ad.title,
    ad.subtitle,
    ad.targetSectionId,
    ad.imageUrl,
    ad.sponsorName,
  ]
    .filter(Boolean)
    .join(' ');
  return !NGO_ONLY_PROMO_RE.test(corpus);
}

export function sanitizeSidebarPromoUrls<T extends SidebarPromoCandidate>(ad: T): T {
  const rawImg = typeof ad.imageUrl === 'string' ? ad.imageUrl.trim() : '';
  const validImg = rawImg && (/^\/assets\/[a-z0-9/_.-]+$/i.test(rawImg) || /^https:\/\//i.test(rawImg))
    ? rawImg
    : null;
  const rawExt = typeof ad.externalUrl === 'string' ? ad.externalUrl.trim() : '';
  const validExt = rawExt && /^https?:\/\//i.test(rawExt) ? rawExt : null;
  return {
    ...ad,
    imageUrl: validImg,
    externalUrl: validExt,
  };
}

function cleanOptionalImage(value: unknown): string | null {
  const s = String(value ?? '').trim();
  if (!s) return null;
  // Allow safe relative asset path, https URL, or base64 image data URL (up to ~1.8 MB encoded)
  if (s.startsWith('/assets/') && s.length <= 240) return s;
  if (/^https?:\/\//i.test(s) && s.length <= 600) return s;
  if (/^data:image\/(png|jpeg|jpg|webp|gif);base64,/i.test(s) && s.length <= 2_200_000) return s;
  return null;
}

function mapAdRow(row: Record<string, unknown>) {
  return {
    id: String(row.id),
    badge: String(row.badge ?? ''),
    tag: row.tag === 'MONETIZATION AD' ? 'MONETIZATION AD' : 'NEW LAUNCH',
    title: String(row.title ?? ''),
    subtitle: String(row.subtitle ?? ''),
    ctaLabel: String(row.cta_label ?? 'Explore'),
    targetSectionId: String(row.target_section_id ?? 'institute-eltnoy-services'),
    externalUrl: row.external_url ? String(row.external_url) : null,
    imageUrl: row.image_url ? String(row.image_url) : null,
    gradient: String(row.gradient ?? 'from-violet-600 via-indigo-600 to-blue-700'),
    accentCls: String(row.accent_cls ?? 'bg-amber-300 text-slate-950'),
    sponsorName: String(row.sponsor_name ?? ''),
    monthlyRateInr: Number(row.monthly_rate_inr ?? 0) || 0,
    displayOrder: Number(row.display_order ?? 1) || 1,
    isActive: Boolean(row.is_active),
    clicksCount: Number(row.clicks_count ?? 0) || 0,
    startsAt: row.starts_at ? String(row.starts_at) : null,
    endsAt: row.ends_at ? String(row.ends_at) : null,
    createdAt: row.created_at ? String(row.created_at) : null,
    updatedAt: row.updated_at ? String(row.updated_at) : null,
  };
}

function mapOrderRow(row: Record<string, unknown>) {
  return {
    id: String(row.id),
    instituteUserId: String(row.institute_user_id ?? ''),
    instituteCode: String(row.institute_code ?? ''),
    instituteName: String(row.institute_name ?? ''),
    module: String(row.module ?? 'services_store'),
    itemTitle: String(row.item_title ?? ''),
    billingCycle: String(row.billing_cycle ?? 'one_time'),
    amountInr: Number(row.amount_inr ?? 0) || 0,
    utrNumber: String(row.utr_number ?? ''),
    metadata: (row.metadata_json && typeof row.metadata_json === 'object' ? row.metadata_json : {}) as Record<string, unknown>,
    status: String(row.status ?? 'pending_verification'),
    adminNotes: String(row.admin_notes ?? ''),
    reviewedBy: row.reviewed_by ? String(row.reviewed_by) : null,
    reviewedAt: row.reviewed_at ? String(row.reviewed_at) : null,
    createdAt: row.created_at ? String(row.created_at) : null,
    updatedAt: row.updated_at ? String(row.updated_at) : null,
  };
}

export function createNgoRevenueAdsRouter(): Router {
  const router = express.Router();

  // =========================================================================
  // PUBLIC PORTAL ADS (MCQCast Private Test Side Rails & 30s Rewarded Ad Gate)
  // Powered directly by Super Admin → Revenue & Ads (`ngo_sidebar_promo_ads`)
  // =========================================================================

  router.get(
    '/public/revenue-ads',
    asyncRoute(async (_request, response) => {
      try {
        const result = await pool.query(
          `SELECT id, badge, tag, title, subtitle, cta_label, target_section_id, external_url, image_url,
                  gradient, accent_cls, sponsor_name, monthly_rate_inr, display_order, is_active, clicks_count,
                  starts_at, ends_at, created_at, updated_at
             FROM ngo_sidebar_promo_ads
            WHERE id NOT IN ('__global_marquee__', '__launch_portal_settings__')
              AND is_active = TRUE
              AND (starts_at IS NULL OR starts_at <= NOW())
              AND (ends_at IS NULL OR ends_at >= NOW())
            ORDER BY display_order ASC, created_at DESC
            LIMIT 24`,
        );
        const ads = result.rows
          .map(mapAdRow)
          .filter((ad) => isSidebarPromoEligibleForOrg(ad, 'ET-001'))
          .map((ad) => {
            const rawImg = typeof ad.imageUrl === 'string' ? ad.imageUrl.trim() : '';
            const safeImg =
              rawImg &&
              (/^\/assets\/[a-z0-9/_.-]+$/i.test(rawImg) ||
                /^https?:\/\//i.test(rawImg) ||
                /^data:image\/(png|jpeg|jpg|webp|gif);base64,/i.test(rawImg))
                ? rawImg
                : null;
            const rawExt = typeof ad.externalUrl === 'string' ? ad.externalUrl.trim() : '';
            const safeExt = rawExt && /^https?:\/\//i.test(rawExt) ? rawExt : null;
            return {
              id: ad.id,
              badge: ad.badge,
              tag: ad.tag,
              title: ad.title,
              subtitle: ad.subtitle,
              ctaLabel: ad.ctaLabel,
              externalUrl: safeExt,
              imageUrl: safeImg,
              gradient: ad.gradient,
              accentCls: ad.accentCls,
              sponsorName: ad.sponsorName,
              displayOrder: ad.displayOrder,
            };
          })
          .slice(0, 12);
        return response.json({ ads });
      } catch {
        return response.json({ ads: [] });
      }
    }),
  );

  router.post(
    '/public/revenue-ads/:id/click',
    asyncRoute(async (request, response) => {
      const id = cleanStr(request.params.id, 80);
      if (!id || id === '__global_marquee__' || id === '__launch_portal_settings__') {
        return response.status(400).json({ error: 'Invalid ad id.' });
      }
      try {
        await pool.query(
          `UPDATE ngo_sidebar_promo_ads
              SET clicks_count = clicks_count + 1, updated_at = NOW()
            WHERE id = $1
              AND id NOT IN ('__global_marquee__', '__launch_portal_settings__')`,
          [id],
        );
      } catch {
        // ignore unknown/demo ad ids
      }
      return response.json({ ok: true });
    }),
  );

  // =========================================================================
  // INSTITUTION (NGO DASHBOARD) ENDPOINTS
  // =========================================================================

  router.get(
    '/ngo/admin/sidebar-promos',
    ...CENTER,
    asyncRoute(async (request, response) => {
      const authUser = (request as AuthenticatedRequest).user!;
      let orgTypeCode = 'ET-001';
      try {
        const [webRes, idRes] = await Promise.all([
          pool.query('SELECT organization_type_code FROM institute_websites WHERE institute_id = $1 LIMIT 1', [authUser.id]).catch(() => ({ rows: [] as Record<string, unknown>[] })),
          pool.query('SELECT organization_type_code FROM institute_identifiers WHERE institute_id = $1 LIMIT 1', [authUser.id]).catch(() => ({ rows: [] as Record<string, unknown>[] })),
        ]);
        const resolved = String(webRes.rows[0]?.organization_type_code ?? idRes.rows[0]?.organization_type_code ?? '').trim().toUpperCase();
        if (resolved) orgTypeCode = resolved;
      } catch {
        // default ET-001
      }
      try {
        const result = await pool.query(
          `SELECT id, badge, tag, title, subtitle, cta_label, target_section_id, external_url, image_url,
                  gradient, accent_cls, sponsor_name, monthly_rate_inr, display_order, is_active, clicks_count,
                  starts_at, ends_at, created_at, updated_at
             FROM ngo_sidebar_promo_ads
            WHERE id NOT IN ('__global_marquee__', '__launch_portal_settings__')
              AND is_active = TRUE
              AND (starts_at IS NULL OR starts_at <= NOW())
              AND (ends_at IS NULL OR ends_at >= NOW())
            ORDER BY display_order ASC, created_at DESC
            LIMIT 24`,
        );
        const filtered = result.rows
          .map(mapAdRow)
          .filter((ad) => isSidebarPromoEligibleForOrg(ad, orgTypeCode))
          .map(sanitizeSidebarPromoUrls)
          .slice(0, 12);
        return response.json({ ads: filtered, orgTypeCode });
      } catch {
        return response.json({ ads: [], orgTypeCode });
      }
    }),
  );

  router.post(
    '/ngo/admin/sidebar-promos/:id/click',
    ...CENTER,
    asyncRoute(async (request, response) => {
      const id = cleanStr(request.params.id, 80);
      if (!id || id === '__global_marquee__' || id === '__launch_portal_settings__') {
        return response.status(400).json({ error: 'Invalid promo id.' });
      }
      try {
        await pool.query(
          `UPDATE ngo_sidebar_promo_ads
              SET clicks_count = clicks_count + 1, updated_at = NOW()
            WHERE id = $1
              AND id NOT IN ('__global_marquee__', '__launch_portal_settings__')`,
          [id],
        );
      } catch {
        // ignore non-existent default slide ids
      }
      return response.json({ ok: true });
    }),
  );

  router.get(
    '/ngo/admin/revenue-orders',
    ...CENTER,
    asyncRoute(async (request, response) => {
      const authUser = (request as AuthenticatedRequest).user!;
      const result = await pool.query(
        `SELECT id, institute_user_id, institute_code, institute_name, module, item_title, billing_cycle,
                amount_inr, utr_number, metadata_json, status, admin_notes, reviewed_by, reviewed_at,
                created_at, updated_at
           FROM ngo_revenue_orders
          WHERE institute_user_id = $1
          ORDER BY created_at DESC
          LIMIT 100`,
        [authUser.id],
      );
      return response.json({ orders: result.rows.map(mapOrderRow) });
    }),
  );

  router.post(
    '/ngo/admin/revenue-orders',
    ...CENTER,
    asyncRoute(async (request, response) => {
      const authUser = (request as AuthenticatedRequest).user!;
      const body = (request.body ?? {}) as Record<string, unknown>;
      const moduleName = cleanStr(body.module, 40);
      if (!VALID_MODULES.has(moduleName)) {
        return response.status(400).json({ error: 'Invalid revenue module.' });
      }

      const itemTitle = cleanStr(body.itemTitle, 180);
      if (!itemTitle) {
        return response.status(400).json({ error: 'Item title is required.' });
      }

      const amountInr = Math.max(0, Math.round(Number(body.amountInr ?? 0) || 0));
      const utrNumber = cleanStr(body.utrNumber, 80);
      const billingCycle = cleanStr(body.billingCycle || 'one_time', 40) || 'one_time';
      const instituteCode = cleanStr(body.instituteCode || authUser.loginId || authUser.id, 64);
      const instituteName = cleanStr(body.instituteName || authUser.name || 'NGO Institute', 160);
      const metadata =
        body.metadata && typeof body.metadata === 'object' && !Array.isArray(body.metadata)
          ? body.metadata
          : {};

      const id = `REV-${Date.now().toString(36).toUpperCase()}-${randomUUID().slice(0, 6).toUpperCase()}`;

      const inserted = await pool.query(
        `INSERT INTO ngo_revenue_orders (
           id, institute_user_id, institute_code, institute_name, module, item_title,
           billing_cycle, amount_inr, utr_number, metadata_json, status
         ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10::jsonb, 'pending_verification')
         RETURNING id, institute_user_id, institute_code, institute_name, module, item_title, billing_cycle,
                   amount_inr, utr_number, metadata_json, status, admin_notes, reviewed_by, reviewed_at,
                   created_at, updated_at`,
        [
          id,
          authUser.id,
          instituteCode,
          instituteName,
          moduleName,
          itemTitle,
          billingCycle,
          amountInr,
          utrNumber,
          JSON.stringify(metadata),
        ],
      );

      return response.status(201).json({ order: mapOrderRow(inserted.rows[0]) });
    }),
  );

  // =========================================================================
  // SUPER ADMIN ENDPOINTS
  // =========================================================================

  router.get(
    '/admin/revenue-ads/overview',
    ...SUPER_ADMIN,
    asyncRoute(async (_request, response) => {
      const [adsRes, ordersRes] = await Promise.all([
        pool.query(
          `SELECT id, badge, tag, title, subtitle, cta_label, target_section_id, external_url, image_url,
                  gradient, accent_cls, sponsor_name, monthly_rate_inr, display_order, is_active, clicks_count,
                  starts_at, ends_at, created_at, updated_at
             FROM ngo_sidebar_promo_ads
            WHERE id NOT IN ('__global_marquee__', '__launch_portal_settings__')
            ORDER BY display_order ASC, created_at DESC`,
        ),
        pool.query(
          `SELECT id, institute_user_id, institute_code, institute_name, module, item_title, billing_cycle,
                  amount_inr, utr_number, metadata_json, status, admin_notes, reviewed_by, reviewed_at,
                  created_at, updated_at
             FROM ngo_revenue_orders
            ORDER BY created_at DESC
            LIMIT 300`,
        ),
      ]);

      const ads = adsRes.rows.map(mapAdRow);
      const orders = ordersRes.rows.map(mapOrderRow);

      let approvedRevenueInr = 0;
      let pendingRevenueInr = 0;
      let pendingCount = 0;
      const byModule: Record<string, { count: number; approvedInr: number; pendingInr: number }> = {};

      for (const order of orders) {
        if (!byModule[order.module]) {
          byModule[order.module] = { count: 0, approvedInr: 0, pendingInr: 0 };
        }
        byModule[order.module].count += 1;
        if (order.status === 'approved' || order.status === 'completed') {
          approvedRevenueInr += order.amountInr;
          byModule[order.module].approvedInr += order.amountInr;
        } else if (order.status === 'pending_verification') {
          pendingRevenueInr += order.amountInr;
          pendingCount += 1;
          byModule[order.module].pendingInr += order.amountInr;
        }
      }

      const activeAds = ads.filter((a) => a.isActive);
      const activeAdMonthlyRevenueInr = activeAds.reduce((sum, a) => sum + a.monthlyRateInr, 0);
      const totalAdClicks = ads.reduce((sum, a) => sum + a.clicksCount, 0);

      return response.json({
        summary: {
          approvedRevenueInr,
          pendingRevenueInr,
          pendingCount,
          totalOrders: orders.length,
          activeAdsCount: activeAds.length,
          totalAdsCount: ads.length,
          activeAdMonthlyRevenueInr,
          totalAdClicks,
          byModule,
        },
        ads,
        orders,
      });
    }),
  );

  router.post(
    '/admin/revenue-ads/ads',
    ...SUPER_ADMIN,
    asyncRoute(async (request, response) => {
      const authUser = (request as AuthenticatedRequest).user!;
      const body = (request.body ?? {}) as Record<string, unknown>;

      const title = cleanStr(body.title, 90);
      const subtitle = cleanStr(body.subtitle, 220);
      if (!title || !subtitle) {
        return response.status(400).json({ error: 'Title and subtitle are required.' });
      }

      const tag = VALID_TAGS.has(String(body.tag ?? '')) ? String(body.tag) : 'NEW LAUNCH';
      const badge = cleanStr(body.badge || (tag === 'MONETIZATION AD' ? 'Sponsored · 1:1 Ad' : 'New Launch'), 48);
      const ctaLabel = cleanStr(body.ctaLabel || 'Explore Now', 40);
      const targetSectionId = cleanStr(body.targetSectionId || 'institute-eltnoy-services', 80);
      const externalUrl = cleanOptionalUrl(body.externalUrl);
      const imageUrl = cleanOptionalImage(body.imageUrl);
      const gradient = cleanStr(body.gradient || 'from-violet-600 via-indigo-600 to-blue-700', 120);
      const accentCls = cleanStr(body.accentCls || 'bg-amber-300 text-slate-950', 80);
      const sponsorName = cleanStr(body.sponsorName, 120);
      const monthlyRateInr = Math.max(0, Math.round(Number(body.monthlyRateInr ?? 0) || 0));
      const displayOrder = Math.max(1, Math.min(999, Math.round(Number(body.displayOrder ?? 1) || 1)));
      const isActive = body.isActive !== false;

      const id = `AD-${Date.now().toString(36).toUpperCase()}-${randomUUID().slice(0, 6).toUpperCase()}`;

      const inserted = await pool.query(
        `INSERT INTO ngo_sidebar_promo_ads (
           id, badge, tag, title, subtitle, cta_label, target_section_id, external_url, image_url,
           gradient, accent_cls, sponsor_name, monthly_rate_inr, display_order, is_active,
           created_by, updated_by
         ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$16)
         RETURNING id, badge, tag, title, subtitle, cta_label, target_section_id, external_url, image_url,
                   gradient, accent_cls, sponsor_name, monthly_rate_inr, display_order, is_active, clicks_count,
                   starts_at, ends_at, created_at, updated_at`,
        [
          id,
          badge,
          tag,
          title,
          subtitle,
          ctaLabel,
          targetSectionId,
          externalUrl,
          imageUrl,
          gradient,
          accentCls,
          sponsorName,
          monthlyRateInr,
          displayOrder,
          isActive,
          authUser.loginId || authUser.id,
        ],
      );

      return response.status(201).json({ ad: mapAdRow(inserted.rows[0]) });
    }),
  );

  router.patch(
    '/admin/revenue-ads/ads/:id',
    ...SUPER_ADMIN,
    asyncRoute(async (request, response) => {
      const authUser = (request as AuthenticatedRequest).user!;
      const id = cleanStr(request.params.id, 80);
      if (!id) return response.status(400).json({ error: 'Invalid ad id.' });

      const existingRes = await pool.query(
        `SELECT id, badge, tag, title, subtitle, cta_label, target_section_id, external_url, image_url,
                gradient, accent_cls, sponsor_name, monthly_rate_inr, display_order, is_active, clicks_count,
                starts_at, ends_at, created_at, updated_at
           FROM ngo_sidebar_promo_ads WHERE id = $1`,
        [id],
      );
      if (existingRes.rowCount === 0) {
        return response.status(404).json({ error: 'Promo ad not found.' });
      }
      const cur = existingRes.rows[0] as Record<string, unknown>;
      const body = (request.body ?? {}) as Record<string, unknown>;

      const nextTag = body.tag !== undefined && VALID_TAGS.has(String(body.tag)) ? String(body.tag) : String(cur.tag);
      const nextBadge = body.badge !== undefined ? cleanStr(body.badge, 48) || String(cur.badge) : String(cur.badge);
      const nextTitle = body.title !== undefined ? cleanStr(body.title, 90) || String(cur.title) : String(cur.title);
      const nextSubtitle = body.subtitle !== undefined ? cleanStr(body.subtitle, 220) || String(cur.subtitle) : String(cur.subtitle);
      const nextCta = body.ctaLabel !== undefined ? cleanStr(body.ctaLabel, 40) || String(cur.cta_label) : String(cur.cta_label);
      const nextTarget = body.targetSectionId !== undefined ? cleanStr(body.targetSectionId, 80) : String(cur.target_section_id);
      const nextExternal = body.externalUrl !== undefined ? cleanOptionalUrl(body.externalUrl) : (cur.external_url ? String(cur.external_url) : null);
      const nextImage = body.imageUrl !== undefined ? cleanOptionalImage(body.imageUrl) : (cur.image_url ? String(cur.image_url) : null);
      const nextGradient = body.gradient !== undefined ? cleanStr(body.gradient, 120) : String(cur.gradient);
      const nextAccent = body.accentCls !== undefined ? cleanStr(body.accentCls, 80) : String(cur.accent_cls);
      const nextSponsor = body.sponsorName !== undefined ? cleanStr(body.sponsorName, 120) : String(cur.sponsor_name ?? '');
      const nextRate = body.monthlyRateInr !== undefined ? Math.max(0, Math.round(Number(body.monthlyRateInr) || 0)) : Number(cur.monthly_rate_inr ?? 0);
      const nextOrder = body.displayOrder !== undefined ? Math.max(1, Math.min(999, Math.round(Number(body.displayOrder) || 1))) : Number(cur.display_order ?? 1);
      const nextActive = body.isActive !== undefined ? Boolean(body.isActive) : Boolean(cur.is_active);

      const updated = await pool.query(
        `UPDATE ngo_sidebar_promo_ads
            SET badge = $2, tag = $3, title = $4, subtitle = $5, cta_label = $6,
                target_section_id = $7, external_url = $8, image_url = $9, gradient = $10,
                accent_cls = $11, sponsor_name = $12, monthly_rate_inr = $13, display_order = $14,
                is_active = $15, updated_by = $16, updated_at = NOW()
          WHERE id = $1
          RETURNING id, badge, tag, title, subtitle, cta_label, target_section_id, external_url, image_url,
                    gradient, accent_cls, sponsor_name, monthly_rate_inr, display_order, is_active, clicks_count,
                    starts_at, ends_at, created_at, updated_at`,
        [
          id,
          nextBadge,
          nextTag,
          nextTitle,
          nextSubtitle,
          nextCta,
          nextTarget,
          nextExternal,
          nextImage,
          nextGradient,
          nextAccent,
          nextSponsor,
          nextRate,
          nextOrder,
          nextActive,
          authUser.loginId || authUser.id,
        ],
      );

      return response.json({ ad: mapAdRow(updated.rows[0]) });
    }),
  );

  router.patch(
    '/admin/revenue-ads/orders/:id',
    ...SUPER_ADMIN,
    asyncRoute(async (request, response) => {
      const authUser = (request as AuthenticatedRequest).user!;
      const id = cleanStr(request.params.id, 80);
      const body = (request.body ?? {}) as Record<string, unknown>;
      const status = cleanStr(body.status, 40);
      if (!VALID_ORDER_STATUSES.has(status)) {
        return response.status(400).json({ error: 'Invalid order status.' });
      }
      const adminNotes = cleanStr(body.adminNotes, 400);

      const updated = await pool.query(
        `UPDATE ngo_revenue_orders
            SET status = $2,
                admin_notes = $3,
                reviewed_by = $4,
                reviewed_at = NOW(),
                updated_at = NOW()
          WHERE id = $1
          RETURNING id, institute_user_id, institute_code, institute_name, module, item_title, billing_cycle,
                    amount_inr, utr_number, metadata_json, status, admin_notes, reviewed_by, reviewed_at,
                    created_at, updated_at`,
        [id, status, adminNotes, authUser.loginId || authUser.id],
      );

      if (updated.rowCount === 0) {
        return response.status(404).json({ error: 'Revenue order not found.' });
      }

      return response.json({ order: mapOrderRow(updated.rows[0]) });
    }),
  );

  // =========================================================================
  // GLOBAL ANNOUNCEMENT MARQUEE (stored in granted ngo_sidebar_promo_ads row)
  // =========================================================================

  const GLOBAL_MARQUEE_ID = '__global_marquee__';
  const DEFAULT_MARQUEE = {
    message: '★ Happy New Year 2027 to All Our Partners! ★',
    badgeLabel: 'News & Updates',
    isActive: true,
  };

  async function readGlobalMarquee() {
    try {
      const { rows } = await pool.query(
        `SELECT title, badge, is_active, updated_by, updated_at
           FROM ngo_sidebar_promo_ads
          WHERE id = $1
          LIMIT 1`,
        [GLOBAL_MARQUEE_ID],
      );
      if (rows[0]) {
        return {
          message: String(rows[0].title ?? DEFAULT_MARQUEE.message),
          badgeLabel: String(rows[0].badge ?? DEFAULT_MARQUEE.badgeLabel),
          isActive: Boolean(rows[0].is_active),
          updatedBy: rows[0].updated_by ? String(rows[0].updated_by) : null,
          updatedAt: rows[0].updated_at ? String(rows[0].updated_at) : null,
        };
      }
    } catch {
      // fall through to default
    }
    return {
      ...DEFAULT_MARQUEE,
      updatedBy: null,
      updatedAt: null,
    };
  }

  router.get(
    '/center/global-marquee',
    ...CENTER, requireCenterPermission('dashboard:read'),
    asyncRoute(async (_request, response) => {
      const marquee = await readGlobalMarquee();
      return response.json({ marquee });
    }),
  );

  router.get(
    '/admin/global-marquee',
    ...SUPER_ADMIN,
    asyncRoute(async (_request, response) => {
      const marquee = await readGlobalMarquee();
      return response.json({ marquee });
    }),
  );

  router.put(
    '/admin/global-marquee',
    ...SUPER_ADMIN,
    asyncRoute(async (request, response) => {
      const authUser = (request as AuthenticatedRequest).user!;
      const body = (request.body ?? {}) as Record<string, unknown>;
      const message = cleanStr(body.message, 320);
      if (!message) {
        return response.status(400).json({ error: 'Marquee announcement message is required.' });
      }
      const badgeLabel = cleanStr(body.badgeLabel || DEFAULT_MARQUEE.badgeLabel, 48) || DEFAULT_MARQUEE.badgeLabel;
      const isActive = body.isActive !== false;
      const actor = authUser.loginId || authUser.id;

      const { rows } = await pool.query(
        `INSERT INTO ngo_sidebar_promo_ads (
           id, badge, tag, title, subtitle, cta_label, target_section_id,
           display_order, is_active, created_by, updated_by, updated_at
         )
         VALUES ($1, $2, 'NEW LAUNCH', $3, 'GLOBAL_MARQUEE_CONFIG', 'GLOBAL_MARQUEE', 'institute-overview', 9999, $4, $5, $5, NOW())
         ON CONFLICT (id) DO UPDATE SET
           badge = EXCLUDED.badge,
           title = EXCLUDED.title,
           is_active = EXCLUDED.is_active,
           updated_by = EXCLUDED.updated_by,
           updated_at = NOW()
         RETURNING title, badge, is_active, updated_by, updated_at`,
        [GLOBAL_MARQUEE_ID, badgeLabel, message, isActive, actor],
      );

      return response.json({
        marquee: {
          message: String(rows[0].title),
          badgeLabel: String(rows[0].badge),
          isActive: Boolean(rows[0].is_active),
          updatedBy: rows[0].updated_by ? String(rows[0].updated_by) : null,
          updatedAt: rows[0].updated_at ? String(rows[0].updated_at) : null,
        },
      });
    }),
  );

  // ── Per-Organisation Custom Dashboard Hero Banner (stored in granted website_content.draft_json) ──
  router.get(
    '/center/dashboard-banner',
    ...CENTER, requireCenterPermission('dashboard:read'),
    asyncRoute(async (request, response) => {
      const authUser = (request as AuthenticatedRequest).user!;
      try {
        const { rows } = await pool.query(
          `SELECT draft_json, updated_at FROM website_content WHERE institute_id = $1 LIMIT 1`,
          [authUser.id],
        );
        const draft = rows[0]?.draft_json && typeof rows[0].draft_json === 'object' && !Array.isArray(rows[0].draft_json)
          ? (rows[0].draft_json as Record<string, unknown>)
          : {};
        const bannerUrl = typeof draft.dashboardBannerUrl === 'string' && draft.dashboardBannerUrl.trim()
          ? draft.dashboardBannerUrl.trim()
          : null;
        const updatedAt = typeof draft.dashboardBannerUpdatedAt === 'string'
          ? draft.dashboardBannerUpdatedAt
          : (rows[0]?.updated_at ? String(rows[0].updated_at) : null);
        return response.json({ bannerUrl, updatedAt });
      } catch {
        return response.json({ bannerUrl: null, updatedAt: null });
      }
    }),
  );

  router.put(
    '/center/dashboard-banner',
    ...CENTER, requireCenterPermission('website:write'),
    asyncRoute(async (request, response) => {
      const authUser = (request as AuthenticatedRequest).user!;
      const body = (request.body ?? {}) as Record<string, unknown>;
      const rawUrl = typeof body.bannerUrl === 'string' ? body.bannerUrl.trim() : '';

      if (rawUrl) {
        const isDataImage = /^data:image\/(png|jpe?g|webp|gif);base64,[A-Za-z0-9+/=\s]+$/i.test(rawUrl);
        const isHttpUrl = /^https?:\/\//i.test(rawUrl);
        if (!isDataImage && !isHttpUrl) {
          return response.status(400).json({ error: 'Please upload a valid PNG, JPG, or WebP banner image.' });
        }
        if (rawUrl.length > 3_200_000) {
          return response.status(400).json({ error: 'Banner image is too large. Please keep it under 2 MB (recommended 1200 × 220 px).' });
        }
      }

      const updatedAt = new Date().toISOString();
      const nextValue = rawUrl || null;
      const patchObj = {
        dashboardBannerUrl: nextValue,
        dashboardBannerUpdatedAt: updatedAt,
      };

      await pool.query(
        `INSERT INTO website_content (institute_id, draft_json, updated_at)
         VALUES ($1, $2::jsonb, NOW())
         ON CONFLICT (institute_id) DO UPDATE SET
           draft_json = COALESCE(website_content.draft_json, '{}'::jsonb) || $2::jsonb,
           updated_at = NOW()`,
        [authUser.id, JSON.stringify(patchObj)],
      );

      return response.json({
        bannerUrl: nextValue,
        updatedAt,
      });
    }),
  );

  return router;
}
