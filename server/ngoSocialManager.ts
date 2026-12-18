// Phase 4: Paid Social Media Manager inside NGO Dashboard (server/ngoSocialManager.ts)
// Zero-migration persistence inside website_content.draft_json -> 'ngoSocialManager'
// All mutations run inside runAuditedTransaction with recordAuditEvent.
import crypto from 'node:crypto';
import express, { type Request, type Response, type NextFunction, type Router } from 'express';
import { pool } from './db.js';
import { requireAuth, requireRoles, requireSuperAdmin, type AuthenticatedRequest } from './auth.js';
import { auditActor, recordAuditEvent, runAuditedTransaction } from './audit.js';
import {
  SOCIAL_MANAGER_PLANS,
  VALID_SOCIAL_PLANS,
  VALID_SOCIAL_PLATFORMS,
  VALID_SOCIAL_POST_STATUSES,
  normalizeNgoSocialManagerState,
  resolveSocialSubscription,
  type NgoSocialManagerState,
  type SocialPlanId,
  type SocialPlatformId,
  type SocialPostRecord,
  type SocialPostStatus,
} from '../src/utils/ngoSocialManager.js';

const CENTER = [requireAuth, requireRoles('center')];
const SUPER_ADMIN = [requireAuth, requireRoles('official'), requireSuperAdmin];

const asyncRoute =
  (fn: (req: Request, res: Response, next: NextFunction) => Promise<unknown>) =>
  (req: Request, res: Response, next: NextFunction) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function sanitizeHttpUrl(value: unknown, maxLen = 400): string {
  const s = String(value ?? '').trim().slice(0, maxLen);
  if (!s) return '';
  return /^https?:\/\//i.test(s) ? s : '';
}

function generatePostCode(): string {
  const year = new Date().getFullYear();
  const suffix = crypto.randomBytes(3).toString('hex').toUpperCase();
  return `SM-${year}-${suffix}`;
}

async function ensureWebsiteRow(client: { query: (sql: string, params?: unknown[]) => Promise<{ rows: Record<string, unknown>[] }> }, institutionId: string) {
  await client.query(
    `INSERT INTO website_content (institute_id, draft_json, updated_at)
     VALUES ($1, '{}'::jsonb, NOW())
     ON CONFLICT (institute_id) DO NOTHING`,
    [institutionId],
  );
}

async function readSocialState(
  client: { query: (sql: string, params?: unknown[]) => Promise<{ rows: Record<string, unknown>[] }> },
  institutionId: string,
  options?: { forUpdate?: boolean },
): Promise<{ state: NgoSocialManagerState; ngoName: string; username: string | null }> {
  if (options?.forUpdate) {
    await ensureWebsiteRow(client, institutionId);
    const locked = await client.query(
      `SELECT draft_json -> 'ngoSocialManager' AS social_json
         FROM website_content
        WHERE institute_id = $1
        FOR UPDATE`,
      [institutionId],
    );
    return {
      state: normalizeNgoSocialManagerState(locked.rows[0]?.social_json),
      ngoName: 'NGO Organization',
      username: null,
    };
  }
  const res = await client.query(
    `SELECT u.display_name AS ngo_name,
            iw.slug AS username,
            wc.draft_json -> 'ngoSocialManager' AS social_json
       FROM users u
       LEFT JOIN institute_websites iw ON iw.institute_id = u.id
       LEFT JOIN website_content wc ON wc.institute_id = u.id
      WHERE u.id = $1
      LIMIT 1`,
    [institutionId],
  );
  const row = res.rows[0] ?? {};
  const state = normalizeNgoSocialManagerState(row.social_json);
  return {
    state,
    ngoName: typeof row.ngo_name === 'string' && row.ngo_name.trim() ? row.ngo_name.trim() : 'NGO Organization',
    username: typeof row.username === 'string' && row.username.trim() ? row.username.trim() : null,
  };
}

async function writeSocialState(
  client: { query: (sql: string, params?: unknown[]) => Promise<{ rows: Record<string, unknown>[] }> },
  institutionId: string,
  state: NgoSocialManagerState,
) {
  await ensureWebsiteRow(client, institutionId);
  await client.query(
    `UPDATE website_content
        SET draft_json = jsonb_set(COALESCE(draft_json, '{}'::jsonb), '{ngoSocialManager}', $2::jsonb, true),
            updated_at = NOW()
      WHERE institute_id = $1`,
    [institutionId, JSON.stringify(state)],
  );
}

function summarizePosts(posts: SocialPostRecord[], channels: NgoSocialManagerState['channels']) {
  const activeChannels = (['instagram', 'facebook', 'whatsapp', 'x', 'linkedin', 'youtube'] as const).filter(
    (k) => Boolean(channels[k]?.trim()),
  ).length;
  let scheduledCount = 0;
  let publishedCount = 0;
  let draftCount = 0;
  let totalReach = 0;
  let totalEngagement = 0;
  for (const p of posts) {
    if (p.status === 'scheduled') scheduledCount += 1;
    else if (p.status === 'published') publishedCount += 1;
    else if (p.status === 'draft') draftCount += 1;
    totalReach += p.metrics.reach;
    totalEngagement += p.metrics.likes + p.metrics.shares + p.metrics.clicks;
  }
  return {
    totalPosts: posts.length,
    scheduledCount,
    publishedCount,
    draftCount,
    activeChannels,
    totalReach,
    totalEngagement,
  };
}

export function createNgoSocialManagerRouter(): Router {
  const router = express.Router();

  // 1. GET /api/ngo/admin/social-manager — Full workspace snapshot for NGO Admin
  router.get(
    '/ngo/admin/social-manager',
    ...CENTER,
    asyncRoute(async (request, response) => {
      const institutionId = (request as AuthenticatedRequest).user!.id;
      const { state, ngoName, username } = await readSocialState(pool, institutionId);
      const subscription = resolveSocialSubscription(state.subscription);
      response.json({
        ngoName,
        username,
        subscription,
        channels: state.channels,
        posts: state.posts,
        summary: summarizePosts(state.posts, state.channels),
      });
    }),
  );

  // 2. POST /api/ngo/admin/social-manager/activate-request — NGO submits paid add-on request
  router.post(
    '/ngo/admin/social-manager/activate-request',
    ...CENTER,
    asyncRoute(async (request, response) => {
      const institutionId = (request as AuthenticatedRequest).user!.id;
      const body = (request.body ?? {}) as Record<string, unknown>;
      const planId = String(body.planId ?? 'annual').trim() as SocialPlanId;
      if (!VALID_SOCIAL_PLANS.has(planId)) {
        return response.status(400).json({ error: 'Invalid plan selected. Choose monthly or annual.' });
      }
      const utrNumber = String(body.utrNumber ?? '').trim().slice(0, 64);
      const payerName = String(body.payerName ?? '').trim().slice(0, 120);
      const paymentDate = String(body.paymentDate ?? '').trim().slice(0, 32);
      if (utrNumber.length < 6) {
        return response.status(400).json({ error: 'Please enter a valid UPI / Bank UTR reference (at least 6 characters).' });
      }
      if (payerName.length < 2) {
        return response.status(400).json({ error: 'Please enter the payer or organisation account name.' });
      }
      const plan = SOCIAL_MANAGER_PLANS[planId];

      const updatedSub = await runAuditedTransaction(pool, async (client) => {
        const { state } = await readSocialState(client, institutionId, { forUpdate: true });
        const nowIso = new Date().toISOString();
        state.subscription = {
          ...state.subscription,
          status: 'pending_verification',
          planId,
          feePaise: plan.feePaise,
          utrNumber,
          payerName,
          paymentDate: paymentDate || nowIso.slice(0, 10),
          requestedAt: nowIso,
          decisionNote: '',
        };
        await writeSocialState(client, institutionId, state);
        await recordAuditEvent(client, {
          action: 'ngo_social.activation_requested',
          actor: auditActor(request),
          organizationId: institutionId,
          resourceId: institutionId,
          metadata: { plan_id: planId, utr_number: utrNumber, fee_paise: plan.feePaise },
        });
        return resolveSocialSubscription(state.subscription);
      });

      response.json({ subscription: updatedSub });
    }),
  );

  // 3. PUT /api/ngo/admin/social-manager/channels — Update connected handles & brand kit
  router.put(
    '/ngo/admin/social-manager/channels',
    ...CENTER,
    asyncRoute(async (request, response) => {
      const institutionId = (request as AuthenticatedRequest).user!.id;
      const body = (request.body ?? {}) as Record<string, unknown>;

      const updated = await runAuditedTransaction(pool, async (client) => {
        const { state } = await readSocialState(client, institutionId, { forUpdate: true });
        const sub = resolveSocialSubscription(state.subscription);
        if (!sub.isActive) {
          return { locked: true as const };
        }
        const cleanHex = (v: unknown) => {
          const s = String(v ?? '').trim();
          return /^#[0-9a-fA-F]{6}$/.test(s) ? s.toUpperCase() : state.channels.brandColorHex;
        };
        state.channels = {
          instagram: String(body.instagram ?? state.channels.instagram).trim().slice(0, 260),
          facebook: String(body.facebook ?? state.channels.facebook).trim().slice(0, 260),
          whatsapp: String(body.whatsapp ?? state.channels.whatsapp).trim().slice(0, 260),
          x: String(body.x ?? state.channels.x).trim().slice(0, 260),
          linkedin: String(body.linkedin ?? state.channels.linkedin).trim().slice(0, 260),
          youtube: String(body.youtube ?? state.channels.youtube).trim().slice(0, 260),
          defaultHashtags: String(body.defaultHashtags ?? state.channels.defaultHashtags).trim().slice(0, 400),
          defaultCtaUrl: body.defaultCtaUrl !== undefined ? sanitizeHttpUrl(body.defaultCtaUrl, 300) : sanitizeHttpUrl(state.channels.defaultCtaUrl, 300),
          brandColorHex: cleanHex(body.brandColorHex),
        };
        await writeSocialState(client, institutionId, state);
        const connectedCount = (['instagram', 'facebook', 'whatsapp', 'x', 'linkedin', 'youtube'] as const).filter(
          (k) => Boolean(state.channels[k]),
        ).length;
        await recordAuditEvent(client, {
          action: 'ngo_social.channels_updated',
          actor: auditActor(request),
          organizationId: institutionId,
          resourceId: institutionId,
          metadata: { connected_count: connectedCount },
        });
        return { locked: false as const, channels: state.channels, summary: summarizePosts(state.posts, state.channels) };
      });

      if (updated.locked) {
        return response.status(402).json({ error: 'Social Media Manager pack is not active. Please activate your paid plan first.' });
      }
      response.json({ channels: updated.channels, summary: updated.summary });
    }),
  );

  // 4. POST /api/ngo/admin/social-manager/posts — Create / schedule a new multi-platform post
  router.post(
    '/ngo/admin/social-manager/posts',
    ...CENTER,
    asyncRoute(async (request, response) => {
      const institutionId = (request as AuthenticatedRequest).user!.id;
      const body = (request.body ?? {}) as Record<string, unknown>;
      const title = String(body.title ?? '').trim().slice(0, 140);
      const caption = String(body.caption ?? '').trim().slice(0, 4000);
      if (title.length < 3) return response.status(400).json({ error: 'Post title must be at least 3 characters.' });
      if (caption.length < 5) return response.status(400).json({ error: 'Post caption must be at least 5 characters.' });

      const rawPlatforms = Array.isArray(body.platforms) ? body.platforms : ['instagram'];
      const platforms = rawPlatforms
        .map((p) => String(p).trim() as SocialPlatformId)
        .filter((p) => VALID_SOCIAL_PLATFORMS.has(p));
      if (platforms.length === 0) {
        return response.status(400).json({ error: 'Select at least one social media platform.' });
      }
      const statusRaw = String(body.status ?? 'scheduled').trim() as SocialPostStatus;
      const status: SocialPostStatus = VALID_SOCIAL_POST_STATUSES.has(statusRaw) ? statusRaw : 'scheduled';
      const scheduledFor = String(body.scheduledFor ?? '').trim().slice(0, 64) || null;

      const result = await runAuditedTransaction(pool, async (client) => {
        const { state } = await readSocialState(client, institutionId, { forUpdate: true });
        const sub = resolveSocialSubscription(state.subscription);
        if (!sub.isActive) return { locked: true as const };

        const nowIso = new Date().toISOString();
        const post: SocialPostRecord = {
          id: crypto.randomUUID(),
          postCode: generatePostCode(),
          title,
          caption,
          hashtags: String(body.hashtags ?? state.channels.defaultHashtags).trim().slice(0, 400),
          ctaUrl: sanitizeHttpUrl(body.ctaUrl ?? state.channels.defaultCtaUrl, 300),
          mediaUrl: sanitizeHttpUrl(body.mediaUrl ?? '', 400),
          posterHeadline: String(body.posterHeadline ?? title).trim().slice(0, 120),
          posterSubtext: String(body.posterSubtext ?? '').trim().slice(0, 220),
          posterBadge: String(body.posterBadge ?? 'NGO UPDATE').trim().slice(0, 60),
          platforms,
          status,
          scheduledFor,
          publishedAt: status === 'published' ? nowIso : null,
          livePostUrl: sanitizeHttpUrl(body.livePostUrl ?? '', 400),
          campaignTag: String(body.campaignTag ?? 'General').trim().slice(0, 64),
          metrics: { reach: 0, likes: 0, shares: 0, clicks: 0 },
          createdAt: nowIso,
          updatedAt: nowIso,
        };
        state.posts = [post, ...state.posts].slice(0, 200);
        await writeSocialState(client, institutionId, state);
        await recordAuditEvent(client, {
          action: 'ngo_social.post_created',
          actor: auditActor(request),
          organizationId: institutionId,
          resourceId: post.id,
          metadata: { post_code: post.postCode, status: post.status, platforms: post.platforms },
        });
        return { locked: false as const, post, summary: summarizePosts(state.posts, state.channels) };
      });

      if (result.locked) {
        return response.status(402).json({ error: 'Social Media Manager pack is not active. Please activate your paid plan first.' });
      }
      response.status(201).json({ post: result.post, summary: result.summary });
    }),
  );

  // 5. PATCH /api/ngo/admin/social-manager/posts/:postId — Update status, metrics, or delete post
  router.patch(
    '/ngo/admin/social-manager/posts/:postId',
    ...CENTER,
    asyncRoute(async (request, response) => {
      const institutionId = (request as AuthenticatedRequest).user!.id;
      const postId = String(request.params.postId ?? '').trim();
      const body = (request.body ?? {}) as Record<string, unknown>;
      if (!postId) return response.status(400).json({ error: 'Post ID is required.' });

      const result = await runAuditedTransaction(pool, async (client) => {
        const { state } = await readSocialState(client, institutionId, { forUpdate: true });
        const sub = resolveSocialSubscription(state.subscription);
        if (!sub.isActive) return { locked: true as const };

        const idx = state.posts.findIndex((p) => p.id === postId);
        if (idx === -1) return { locked: false as const, notFound: true as const };

        const existing = state.posts[idx];
        const remove = body.remove === true;
        if (remove) {
          state.posts.splice(idx, 1);
          await writeSocialState(client, institutionId, state);
          await recordAuditEvent(client, {
            action: 'ngo_social.post_updated',
            actor: auditActor(request),
            organizationId: institutionId,
            resourceId: existing.id,
            metadata: { post_code: existing.postCode, status: 'deleted', removed: true },
          });
          return { locked: false as const, notFound: false as const, removed: true as const, summary: summarizePosts(state.posts, state.channels) };
        }

        const nextStatusRaw = body.status !== undefined ? String(body.status).trim() as SocialPostStatus : existing.status;
        const nextStatus: SocialPostStatus = VALID_SOCIAL_POST_STATUSES.has(nextStatusRaw) ? nextStatusRaw : existing.status;
        const rawMetrics = (body.metrics && typeof body.metrics === 'object' ? body.metrics : null) as Record<string, unknown> | null;
        const toInt = (v: unknown, fb: number) => {
          const n = Number(v);
          return Number.isFinite(n) && n >= 0 ? Math.min(1_000_000_000, Math.round(n)) : fb;
        };

        const updatedPost: SocialPostRecord = {
          ...existing,
          title: body.title !== undefined ? String(body.title).trim().slice(0, 140) || existing.title : existing.title,
          caption: body.caption !== undefined ? String(body.caption).trim().slice(0, 4000) : existing.caption,
          hashtags: body.hashtags !== undefined ? String(body.hashtags).trim().slice(0, 400) : existing.hashtags,
          ctaUrl: body.ctaUrl !== undefined ? sanitizeHttpUrl(body.ctaUrl, 300) : existing.ctaUrl,
          scheduledFor: body.scheduledFor !== undefined ? (String(body.scheduledFor).trim().slice(0, 64) || null) : existing.scheduledFor,
          livePostUrl: body.livePostUrl !== undefined ? sanitizeHttpUrl(body.livePostUrl, 400) : existing.livePostUrl,
          status: nextStatus,
          publishedAt: nextStatus === 'published' && !existing.publishedAt ? new Date().toISOString() : existing.publishedAt,
          metrics: rawMetrics
            ? {
                reach: toInt(rawMetrics.reach, existing.metrics.reach),
                likes: toInt(rawMetrics.likes, existing.metrics.likes),
                shares: toInt(rawMetrics.shares, existing.metrics.shares),
                clicks: toInt(rawMetrics.clicks, existing.metrics.clicks),
              }
            : existing.metrics,
          updatedAt: new Date().toISOString(),
        };
        state.posts[idx] = updatedPost;
        await writeSocialState(client, institutionId, state);
        await recordAuditEvent(client, {
          action: 'ngo_social.post_updated',
          actor: auditActor(request),
          organizationId: institutionId,
          resourceId: updatedPost.id,
          metadata: { post_code: updatedPost.postCode, status: updatedPost.status, removed: false },
        });
        return { locked: false as const, notFound: false as const, removed: false as const, post: updatedPost, summary: summarizePosts(state.posts, state.channels) };
      });

      if (result.locked) {
        return response.status(402).json({ error: 'Social Media Manager pack is not active.' });
      }
      if (result.notFound) {
        return response.status(404).json({ error: 'Social post not found.' });
      }
      response.json({
        removed: result.removed,
        post: result.removed ? null : result.post,
        summary: result.summary,
      });
    }),
  );

  // 6. GET /api/admin/ngo-social-manager/requests — Super Admin list of all NGO Social Media Manager requests
  router.get(
    '/admin/ngo-social-manager/requests',
    ...SUPER_ADMIN,
    asyncRoute(async (_request, response) => {
      const res = await pool.query(
        `SELECT u.id AS institute_id,
                u.display_name AS institute_name,
                u.contact_email AS email,
                wc.draft_json -> 'ngoSocialManager' AS social_json
           FROM website_content wc
           JOIN users u ON u.id = wc.institute_id
          WHERE wc.draft_json ? 'ngoSocialManager'
          ORDER BY wc.updated_at DESC
          LIMIT 250`,
      );
      const items = res.rows
        .map((row) => {
          const state = normalizeNgoSocialManagerState(row.social_json);
          const subscription = resolveSocialSubscription(state.subscription);
          return {
            instituteId: String(row.institute_id),
            instituteName: String(row.institute_name ?? ''),
            email: String(row.email ?? ''),
            subscription,
            postCount: state.posts.length,
          };
        })
        .filter((item) => item.subscription.status !== 'inactive' || item.postCount > 0);
      response.json({ items });
    }),
  );

  // 7. POST /api/admin/ngo-social-manager/:institutionId/decision — Super Admin Approve / Reject / Revoke
  router.post(
    '/admin/ngo-social-manager/:institutionId/decision',
    ...SUPER_ADMIN,
    asyncRoute(async (request, response) => {
      const institutionId = String(request.params.institutionId ?? '').trim();
      const body = (request.body ?? {}) as Record<string, unknown>;
      const action = String(body.action ?? '').trim() as 'approve' | 'reject' | 'revoke';
      const note = String(body.note ?? '').trim().slice(0, 300);
      if (!UUID_RE.test(institutionId)) return response.status(400).json({ error: 'Valid Institution ID is required.' });
      if (!['approve', 'reject', 'revoke'].includes(action)) {
        return response.status(400).json({ error: 'Action must be approve, reject, or revoke.' });
      }
      const instCheck = await pool.query('SELECT id FROM users WHERE id = $1 LIMIT 1', [institutionId]);
      if (!instCheck.rows[0]) return response.status(404).json({ error: 'Institution not found.' });

      const resolved = await runAuditedTransaction(pool, async (client) => {
        const { state } = await readSocialState(client, institutionId, { forUpdate: true });
        const plan = SOCIAL_MANAGER_PLANS[state.subscription.planId] ?? SOCIAL_MANAGER_PLANS.annual;
        const now = new Date();
        let expiresAtIso = '';

        if (action === 'approve') {
          const expires = new Date(now.getTime() + plan.durationDays * 24 * 60 * 60 * 1000);
          expiresAtIso = expires.toISOString();
          state.subscription = {
            ...state.subscription,
            status: 'active',
            activatedAt: now.toISOString(),
            expiresAt: expiresAtIso,
            decisionNote: note,
          };
        } else if (action === 'reject') {
          state.subscription = {
            ...state.subscription,
            status: 'rejected',
            decisionNote: note,
          };
        } else {
          state.subscription = {
            ...state.subscription,
            status: 'revoked',
            expiresAt: now.toISOString(),
            decisionNote: note,
          };
        }

        await writeSocialState(client, institutionId, state);
        const auditAction = action === 'approve' ? 'ngo_social.approve' : action === 'reject' ? 'ngo_social.reject' : 'ngo_social.revoke';
        await recordAuditEvent(client, {
          action: auditAction,
          actor: auditActor(request),
          organizationId: institutionId,
          resourceId: institutionId,
          metadata: { action, plan_id: state.subscription.planId, note, expires_at: expiresAtIso },
        });
        return resolveSocialSubscription(state.subscription);
      });

      response.json({ subscription: resolved });
    }),
  );

  return router;
}
