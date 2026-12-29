import { Router, type Request, type Response } from 'express';
import { randomBytes, randomUUID } from 'node:crypto';
import type { Pool } from 'pg';
import { z } from 'zod';
import {
  buildDefaultBrandingDto,
  institutionBrandingPatchSchema,
  mapBrandingRow,
  normalizeBrandingSlug,
  sanitizeStudentFacingText,
  type BrandingRow,
  type WhiteLabelBrandingDto,
} from './branding.js';
import {
  computeLearningProgress,
  computeStudyStreak,
  generateOpaqueCode,
} from './portalHelpers.js';

export interface WhiteLabelAuthContext {
  instituteId: string;
  studentUserId: string;
  studentName: string;
  studentCode: string;
  classLabel: string;
  batchLabel: string;
  photoUrl: string | null;
}

export interface WhiteLabelRouterOptions {
  resolveStudentContext: (req: Request) => Promise<WhiteLabelAuthContext | null>;
  resolveInstitutionAdminId: (req: Request) => Promise<string | null>;
}

const bannerCreateSchema = z.object({
  title: z.string().trim().min(2).max(120),
  subtitle: z.string().trim().max(240).optional().default(''),
  highlights: z.array(z.string().trim().min(1).max(60)).max(6).optional().default([]),
  ctaLabel: z.string().trim().min(1).max(40).optional().default('Enroll Now'),
  ctaDestination: z.string().trim().min(1).max(200).optional().default('/portal/courses'),
  desktopImageUrl: z.string().trim().max(500).nullable().optional(),
  mobileImageUrl: z.string().trim().max(500).nullable().optional(),
  displayPriority: z.number().int().min(1).max(9999).optional().default(100),
  startsAt: z.string().datetime().nullable().optional(),
  endsAt: z.string().datetime().nullable().optional(),
  isActive: z.boolean().optional().default(true),
});

const bannerTrackSchema = z.object({
  event: z.enum(['impression', 'click']),
});

const reminderSchema = z.object({
  enabled: z.boolean(),
});

async function loadInstituteBranding(
  pool: Pool,
  instituteId: string,
): Promise<WhiteLabelBrandingDto> {
  const existing = await pool.query<BrandingRow>(
    `SELECT * FROM lms_institution_branding WHERE institute_id = $1 AND is_active = true LIMIT 1`,
    [instituteId],
  );
  if (existing.rows[0]) {
    return mapBrandingRow(existing.rows[0]);
  }
  const userRes = await pool.query<{ display_name: string | null }>(
    `SELECT display_name FROM users WHERE id = $1 LIMIT 1`,
    [instituteId],
  );
  const name = userRes.rows[0]?.display_name?.trim() || 'Student Academy';
  return buildDefaultBrandingDto(instituteId, name);
}

export function createWhiteLabelLmsRouter(pool: Pool, options: WhiteLabelRouterOptions): Router {
  const router = Router();

  // Public branding bootstrap resolved strictly by institute slug (zero ELTNOY strings).
  router.get('/api/public/portal/:slug/bootstrap', async (req: Request, res: Response) => {
    try {
      const slug = normalizeBrandingSlug(String(req.params.slug || ''));
      const brandingRes = await pool.query<BrandingRow>(
        `SELECT * FROM lms_institution_branding WHERE slug = $1 AND is_active = true LIMIT 1`,
        [slug],
      );
      if (!brandingRes.rows[0]) {
        res.status(404).json({ error: 'Academy portal not found.' });
        return;
      }
      const branding = mapBrandingRow(brandingRes.rows[0]);
      const bannersRes = await pool.query(
        `SELECT id, title, subtitle, highlights_json, cta_label, cta_destination, desktop_image_url, mobile_image_url, display_priority
           FROM lms_portal_banners
          WHERE institute_id = $1
            AND removed_at IS NULL
            AND is_active = true
            AND (starts_at IS NULL OR starts_at <= now())
            AND (ends_at IS NULL OR ends_at >= now())
          ORDER BY display_priority ASC, created_at DESC
          LIMIT 8`,
        [branding.instituteId],
      );
      res.json({
        branding,
        banners: bannersRes.rows.map((b) => ({
          id: b.id,
          title: sanitizeStudentFacingText(b.title, branding.instituteName),
          subtitle: sanitizeStudentFacingText(b.subtitle, branding.instituteName),
          highlights: Array.isArray(b.highlights_json) ? b.highlights_json : [],
          ctaLabel: b.cta_label,
          ctaDestination: b.cta_destination,
          desktopImageUrl: b.desktop_image_url,
          mobileImageUrl: b.mobile_image_url,
        })),
      });
    } catch (error) {
      console.error('[whiteLabelLms] public bootstrap failed:', error);
      res.status(500).json({ error: 'Unable to load academy portal.' });
    }
  });

  // Authenticated student portal bootstrap.
  router.get('/api/student/portal/bootstrap', async (req: Request, res: Response) => {
    const ctx = await options.resolveStudentContext(req);
    if (!ctx) {
      res.status(401).json({ error: 'Please sign in to access the student portal.' });
      return;
    }
    try {
      const branding = await loadInstituteBranding(pool, ctx.instituteId);
      const [liveCountRes, unreadRes] = await Promise.all([
        pool.query<{ cnt: string }>(
          `SELECT count(*)::text AS cnt
             FROM institute_eclass_sessions
            WHERE institute_id = $1 AND status IN ('live', 'scheduled')`,
          [ctx.instituteId],
        ),
        pool.query<{ cnt: string }>(
          `SELECT count(*)::text AS cnt
             FROM portal_notifications n
            WHERE n.user_id = $1
              AND n.read_at IS NULL
              AND NOT EXISTS (
                SELECT 1 FROM lms_notification_reads r
                 WHERE r.institute_id = $2
                   AND r.student_user_id = $1
                   AND r.notification_id = n.id
              )`,
          [ctx.studentUserId, ctx.instituteId],
        ),
      ]);
      res.json({
        branding,
        student: {
          id: ctx.studentUserId,
          name: ctx.studentName,
          studentCode: ctx.studentCode,
          classLabel: ctx.classLabel,
          batchLabel: ctx.batchLabel,
          photoUrl: ctx.photoUrl,
        },
        badges: {
          liveClasses: Number(liveCountRes.rows[0]?.cnt ?? 0),
          unreadNotifications: Number(unreadRes.rows[0]?.cnt ?? 0),
          rewardsNew: branding.rewards.enabled,
        },
      });
    } catch (error) {
      console.error('[whiteLabelLms] student bootstrap failed:', error);
      res.status(500).json({ error: 'Unable to load portal bootstrap.' });
    }
  });

  // Aggregated real-DB dashboard endpoint.
  router.get('/api/student/portal/dashboard', async (req: Request, res: Response) => {
    const ctx = await options.resolveStudentContext(req);
    if (!ctx) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    try {
      const branding = await loadInstituteBranding(pool, ctx.instituteId);
      const [
        bannersRes,
        progressRes,
        liveRes,
        reportRes,
        resultRes,
        certRes,
        notifRes,
        activityRes,
        walletRes,
        codeRes,
      ] = await Promise.all([
        pool.query(
          `SELECT id, title, subtitle, highlights_json, cta_label, cta_destination, desktop_image_url, mobile_image_url
             FROM lms_portal_banners
            WHERE institute_id = $1 AND removed_at IS NULL AND is_active = true
              AND (starts_at IS NULL OR starts_at <= now())
              AND (ends_at IS NULL OR ends_at >= now())
            ORDER BY display_priority ASC, created_at DESC
            LIMIT 8`,
          [ctx.instituteId],
        ),
        pool.query<{ completed: string; in_progress: string; not_started: string }>(
          `SELECT
             count(*) FILTER (WHERE p.progress_pct >= 100)::text AS completed,
             count(*) FILTER (WHERE p.progress_pct > 0 AND p.progress_pct < 100)::text AS in_progress,
             count(*) FILTER (WHERE coalesce(p.progress_pct, 0) = 0)::text AS not_started
           FROM school_lessons l
           LEFT JOIN school_lesson_progress p
             ON p.lesson_id = l.id AND p.student_account_id = $2
           WHERE l.institute_id = $1`,
          [ctx.instituteId, ctx.studentUserId],
        ),
        pool.query(
          `SELECT s.id, s.title, s.instructor, s.schedule_label, s.status, s.started_at,
                  coalesce(r.is_enabled, false) AS reminder_enabled
             FROM institute_eclass_sessions s
             LEFT JOIN lms_live_class_reminders r
               ON r.institute_id = s.institute_id AND r.session_id = s.id AND r.student_user_id = $2
            WHERE s.institute_id = $1 AND s.status IN ('live', 'scheduled')
            ORDER BY CASE WHEN s.status = 'live' THEN 0 ELSE 1 END, s.started_at ASC
            LIMIT 5`,
          [ctx.instituteId, ctx.studentUserId],
        ),
        pool.query(
          `SELECT id, exam_title, subject, marks_obtained, max_marks, grade, updated_at
             FROM school_app_report_cards
            WHERE institute_id = $1 AND student_account_id = $2
            ORDER BY updated_at DESC
            LIMIT 1`,
          [ctx.instituteId, ctx.studentUserId],
        ),
        pool.query(
          `SELECT r.id, r.raw_score, r.max_score, r.percentage, r.qualifying_status, r.published_at
             FROM institute_exam_results r
             LEFT JOIN institute_candidate_applications a
               ON a.id = r.application_id AND a.institute_id = r.institute_id
            WHERE r.institute_id = $1
              AND r.published_at IS NOT NULL
              AND $2 <> ''
              AND (
                upper(r.roll_number) = upper($2)
                OR upper(COALESCE(a.application_number, '')) = upper($2)
                OR lower(COALESCE(a.candidate_email, '')) = lower($2)
              )
            ORDER BY r.published_at DESC
            LIMIT 1`,
          [ctx.instituteId, ctx.studentCode.trim()],
        ),
        pool.query(
          `SELECT id, certificate_number, verify_token, course_or_achievement, issued_at, status
             FROM lms_certificates
            WHERE institute_id = $1 AND student_user_id = $2 AND status = 'active'
            ORDER BY issued_at DESC
            LIMIT 1`,
          [ctx.instituteId, ctx.studentUserId],
        ),
        pool.query(
          `SELECT n.id, n.title, n.message, n.created_at,
                  (n.read_at IS NOT NULL OR r.read_at IS NOT NULL) AS is_read
             FROM portal_notifications n
             LEFT JOIN lms_notification_reads r
               ON r.institute_id = $2 AND r.student_user_id = $1 AND r.notification_id = n.id
            WHERE n.user_id = $1
            ORDER BY n.created_at DESC
            LIMIT 4`,
          [ctx.studentUserId, ctx.instituteId],
        ),
        pool.query<{ activity_date: string }>(
          `SELECT activity_date::text AS activity_date
             FROM lms_learning_activity
            WHERE institute_id = $1 AND student_user_id = $2
              AND (minutes_spent > 0 OR lessons_completed > 0 OR tests_completed > 0 OR mcq_answered > 0)
            ORDER BY activity_date DESC
            LIMIT 60`,
          [ctx.instituteId, ctx.studentUserId],
        ),
        pool.query<{ available_credits: number; pending_credits: number; redeemed_credits: number }>(
          `SELECT available_credits, pending_credits, redeemed_credits
             FROM lms_reward_wallets
            WHERE institute_id = $1 AND student_user_id = $2 LIMIT 1`,
          [ctx.instituteId, ctx.studentUserId],
        ),
        pool.query<{ code: string }>(
          `SELECT code FROM lms_referral_codes
            WHERE institute_id = $1 AND student_user_id = $2 AND is_active = true LIMIT 1`,
          [ctx.instituteId, ctx.studentUserId],
        ),
      ]);

      const progRow = progressRes.rows[0] ?? { completed: '0', in_progress: '0', not_started: '0' };
      const learningProgress = computeLearningProgress({
        completed: Number(progRow.completed),
        inProgress: Number(progRow.in_progress),
        notStarted: Number(progRow.not_started),
      });
      const studyStreak = computeStudyStreak(activityRes.rows.map((r) => r.activity_date));

      res.json({
        branding,
        banners: bannersRes.rows.map((b) => ({
          id: b.id,
          title: sanitizeStudentFacingText(b.title, branding.instituteName),
          subtitle: sanitizeStudentFacingText(b.subtitle, branding.instituteName),
          highlights: Array.isArray(b.highlights_json) ? b.highlights_json : [],
          ctaLabel: b.cta_label,
          ctaDestination: b.cta_destination,
          desktopImageUrl: b.desktop_image_url,
          mobileImageUrl: b.mobile_image_url,
        })),
        learningProgress,
        upcomingLiveClasses: liveRes.rows.map((s) => ({
          id: s.id,
          title: s.title,
          instructor: s.instructor,
          scheduleLabel: s.schedule_label,
          status: s.status,
          startedAt: s.started_at,
          reminderEnabled: Boolean(s.reminder_enabled),
        })),
        latestReportCard: reportRes.rows[0] ?? null,
        latestResult: resultRes.rows[0] ?? null,
        latestCertificate: certRes.rows[0] ?? null,
        notifications: notifRes.rows.map((n) => ({
          id: n.id,
          title: sanitizeStudentFacingText(n.title, branding.instituteName),
          message: sanitizeStudentFacingText(n.message, branding.instituteName),
          createdAt: n.created_at,
          isRead: Boolean(n.is_read),
        })),
        rewardsSummary: {
          enabled: branding.rewards.enabled,
          referralCode: codeRes.rows[0]?.code ?? null,
          availableCredits: walletRes.rows[0]?.available_credits ?? 0,
          pendingCredits: walletRes.rows[0]?.pending_credits ?? 0,
          redeemedCredits: walletRes.rows[0]?.redeemed_credits ?? 0,
          referralCreditInr: branding.rewards.referralCreditInr,
          couponThresholdCredits: branding.rewards.couponThresholdCredits,
          couponValueInr: branding.rewards.couponValueInr,
        },
        studyStreak,
      });
    } catch (error) {
      console.error('[whiteLabelLms] dashboard failed:', error);
      res.status(500).json({ error: 'Unable to load dashboard.' });
    }
  });

  // Track banner impressions/clicks (never grants credits).
  router.post('/api/student/portal/banners/:bannerId/track', async (req: Request, res: Response) => {
    const ctx = await options.resolveStudentContext(req);
    if (!ctx) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    const parsed = bannerTrackSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid tracking event.' });
      return;
    }
    const column = parsed.data.event === 'click' ? 'clicks_count' : 'impressions_count';
    await pool.query(
      `UPDATE lms_portal_banners
          SET ${column} = ${column} + 1, updated_at = now()
        WHERE id = $1 AND institute_id = $2 AND removed_at IS NULL`,
      [String(req.params.bannerId), ctx.instituteId],
    );
    res.json({ ok: true });
  });

  // Toggle "Remind Me" for an upcoming live class.
  router.post('/api/student/portal/live-classes/:sessionId/reminder', async (req: Request, res: Response) => {
    const ctx = await options.resolveStudentContext(req);
    if (!ctx) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    const parsed = reminderSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid reminder toggle.' });
      return;
    }
    await pool.query(
      `INSERT INTO lms_live_class_reminders (institute_id, student_user_id, session_id, is_enabled, updated_at)
       VALUES ($1, $2, $3, $4, now())
       ON CONFLICT (institute_id, student_user_id, session_id)
       DO UPDATE SET is_enabled = EXCLUDED.is_enabled, updated_at = now()`,
      [ctx.instituteId, ctx.studentUserId, String(req.params.sessionId), parsed.data.enabled],
    );
    res.json({ ok: true, enabled: parsed.data.enabled });
  });

  // Global tenant-scoped search.
  router.get('/api/student/portal/search', async (req: Request, res: Response) => {
    const ctx = await options.resolveStudentContext(req);
    if (!ctx) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    const q = String(req.query.q ?? '').trim();
    if (q.length < 2) {
      res.json({ results: [] });
      return;
    }
    const like = `%${q.slice(0, 80)}%`;
    try {
      const [lessonsRes, syllabusRes, sessionsRes] = await Promise.all([
        pool.query(
          `SELECT id, title, subject_name AS subtitle, 'course' AS type
             FROM school_lessons
            WHERE institute_id = $1 AND (title ILIKE $2 OR subject_name ILIKE $2)
            LIMIT 6`,
          [ctx.instituteId, like],
        ),
        pool.query(
          `SELECT id, title, subject AS subtitle, 'syllabus' AS type
             FROM lms_syllabuses
            WHERE institute_id = $1 AND removed_at IS NULL AND is_published = true
              AND (title ILIKE $2 OR subject ILIKE $2)
            LIMIT 6`,
          [ctx.instituteId, like],
        ),
        pool.query(
          `SELECT id, title, instructor AS subtitle, 'live_class' AS type
             FROM institute_eclass_sessions
            WHERE institute_id = $1 AND (title ILIKE $2 OR instructor ILIKE $2)
            LIMIT 6`,
          [ctx.instituteId, like],
        ),
      ]);
      res.json({
        results: [...lessonsRes.rows, ...syllabusRes.rows, ...sessionsRes.rows],
      });
    } catch (error) {
      console.error('[whiteLabelLms] search failed:', error);
      res.status(500).json({ error: 'Search failed.' });
    }
  });

  // Mark all notifications read for this student inside their institute.
  router.post('/api/student/portal/notifications/mark-all-read', async (req: Request, res: Response) => {
    const ctx = await options.resolveStudentContext(req);
    if (!ctx) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    await pool.query(
      `INSERT INTO lms_notification_reads (institute_id, student_user_id, notification_id, read_at)
       SELECT $1, $2, n.id, now()
         FROM portal_notifications n
        WHERE n.user_id = $2
       ON CONFLICT (institute_id, student_user_id, notification_id) DO NOTHING`,
      [ctx.instituteId, ctx.studentUserId],
    );
    res.json({ ok: true });
  });

  // Share & Earn Rewards wallet + referral code + coupons.
  router.get('/api/student/portal/rewards', async (req: Request, res: Response) => {
    const ctx = await options.resolveStudentContext(req);
    if (!ctx) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    const branding = await loadInstituteBranding(pool, ctx.instituteId);
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      let codeRes = await client.query<{ code: string }>(
        `SELECT code FROM lms_referral_codes WHERE institute_id = $1 AND student_user_id = $2 LIMIT 1`,
        [ctx.instituteId, ctx.studentUserId],
      );
      if (!codeRes.rows[0]) {
        const newCode = generateOpaqueCode(branding.studentIdPrefix, randomBytes(4).toString('hex'));
        codeRes = await client.query<{ code: string }>(
          `INSERT INTO lms_referral_codes (id, institute_id, student_user_id, code)
           VALUES ($1, $2, $3, $4)
           ON CONFLICT (institute_id, student_user_id) DO NOTHING
           RETURNING code`,
          [randomUUID(), ctx.instituteId, ctx.studentUserId, newCode],
        );
        if (!codeRes.rows[0]) {
          codeRes = await client.query<{ code: string }>(
            `SELECT code FROM lms_referral_codes WHERE institute_id = $1 AND student_user_id = $2 LIMIT 1`,
            [ctx.instituteId, ctx.studentUserId],
          );
        }
      }
      await client.query('COMMIT');

      const [walletRes, txnsRes, couponsRes, referralsRes] = await Promise.all([
        pool.query(
          `SELECT available_credits, pending_credits, redeemed_credits
             FROM lms_reward_wallets WHERE institute_id = $1 AND student_user_id = $2 LIMIT 1`,
          [ctx.instituteId, ctx.studentUserId],
        ),
        pool.query(
          `SELECT id, txn_type, credits_delta, note, created_at
             FROM lms_reward_transactions
            WHERE institute_id = $1 AND student_user_id = $2
            ORDER BY created_at DESC LIMIT 30`,
          [ctx.instituteId, ctx.studentUserId],
        ),
        pool.query(
          `SELECT id, code, discount_value_inr, credits_cost, status, expires_at, used_at, created_at
             FROM lms_coupons
            WHERE institute_id = $1 AND student_user_id = $2
            ORDER BY created_at DESC LIMIT 20`,
          [ctx.instituteId, ctx.studentUserId],
        ),
        pool.query(
          `SELECT id, status, credit_amount_inr, created_at, verified_at, credited_at
             FROM lms_referrals
            WHERE institute_id = $1 AND referrer_student_id = $2
            ORDER BY created_at DESC LIMIT 50`,
          [ctx.instituteId, ctx.studentUserId],
        ),
      ]);

      res.json({
        enabled: branding.rewards.enabled,
        referralCode: codeRes.rows[0]?.code ?? null,
        termsText: branding.rewards.termsText,
        rules: {
          referralCreditInr: branding.rewards.referralCreditInr,
          couponThresholdCredits: branding.rewards.couponThresholdCredits,
          couponValueInr: branding.rewards.couponValueInr,
        },
        wallet: {
          availableCredits: walletRes.rows[0]?.available_credits ?? 0,
          pendingCredits: walletRes.rows[0]?.pending_credits ?? 0,
          redeemedCredits: walletRes.rows[0]?.redeemed_credits ?? 0,
        },
        transactions: txnsRes.rows,
        coupons: couponsRes.rows,
        referrals: referralsRes.rows,
      });
    } catch (error) {
      await client.query('ROLLBACK').catch(() => {});
      console.error('[whiteLabelLms] rewards fetch failed:', error);
      res.status(500).json({ error: 'Unable to load rewards wallet.' });
    } finally {
      client.release();
    }
  });

  // Atomic coupon redemption (1000 credits -> ₹500 coupon).
  router.post('/api/student/portal/rewards/redeem-coupon', async (req: Request, res: Response) => {
    const ctx = await options.resolveStudentContext(req);
    if (!ctx) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    const branding = await loadInstituteBranding(pool, ctx.instituteId);
    if (!branding.rewards.enabled) {
      res.status(403).json({ error: 'Rewards program is currently disabled by your institute.' });
      return;
    }

    const cost = branding.rewards.couponThresholdCredits;
    const valueInr = branding.rewards.couponValueInr;
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const walletRes = await client.query<{ available_credits: number; redeemed_credits: number }>(
        `SELECT available_credits, redeemed_credits
           FROM lms_reward_wallets
          WHERE institute_id = $1 AND student_user_id = $2
          FOR UPDATE`,
        [ctx.instituteId, ctx.studentUserId],
      );
      const available = walletRes.rows[0]?.available_credits ?? 0;
      if (available < cost) {
        await client.query('ROLLBACK');
        res.status(409).json({
          error: `At least ${cost} promotional credits are required to unlock a ₹${valueInr} coupon.`,
          availableCredits: available,
          requiredCredits: cost,
        });
        return;
      }

      const couponId = randomUUID();
      const couponCode = generateOpaqueCode(branding.studentIdPrefix, randomBytes(4).toString('hex'));
      await client.query(
        `UPDATE lms_reward_wallets
            SET available_credits = available_credits - $3,
                redeemed_credits = redeemed_credits + $3,
                updated_at = now()
          WHERE institute_id = $1 AND student_user_id = $2`,
        [ctx.instituteId, ctx.studentUserId, cost],
      );
      await client.query(
        `INSERT INTO lms_reward_transactions (id, institute_id, student_user_id, txn_type, credits_delta, idempotency_key, note)
         VALUES ($1, $2, $3, 'coupon_redemption', $4, $5, $6)`,
        [
          randomUUID(),
          ctx.instituteId,
          ctx.studentUserId,
          -cost,
          `coupon:${couponId}`,
          `Unlocked ₹${valueInr} institute coupon (${couponCode})`,
        ],
      );
      const couponInsert = await client.query(
        `INSERT INTO lms_coupons (id, institute_id, student_user_id, code, discount_value_inr, credits_cost, status, expires_at)
         VALUES ($1, $2, $3, $4, $5, $6, 'available', now() + interval '180 days')
         RETURNING id, code, discount_value_inr, credits_cost, status, expires_at, created_at`,
        [couponId, ctx.instituteId, ctx.studentUserId, couponCode, valueInr, cost],
      );
      await client.query('COMMIT');
      res.status(201).json({ coupon: couponInsert.rows[0] });
    } catch (error) {
      await client.query('ROLLBACK').catch(() => {});
      console.error('[whiteLabelLms] coupon redemption failed:', error);
      res.status(500).json({ error: 'Unable to redeem coupon right now.' });
    } finally {
      client.release();
    }
  });

  // Institution Admin: Read & Update White-Label Branding.
  router.get('/api/institution/portal/branding', async (req: Request, res: Response) => {
    const instituteId = await options.resolveInstitutionAdminId(req);
    if (!instituteId) {
      res.status(401).json({ error: 'Institution admin authentication required.' });
      return;
    }
    const branding = await loadInstituteBranding(pool, instituteId);
    res.json({ branding });
  });

  router.patch('/api/institution/portal/branding', async (req: Request, res: Response) => {
    const instituteId = await options.resolveInstitutionAdminId(req);
    if (!instituteId) {
      res.status(401).json({ error: 'Institution admin authentication required.' });
      return;
    }
    const parsed = institutionBrandingPatchSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid branding fields.', details: parsed.error.flatten() });
      return;
    }
    const current = await loadInstituteBranding(pool, instituteId);
    const d = parsed.data;
    const nextName = d.instituteName ?? current.instituteName;
    const nextSlug = d.slug ?? current.slug;

    try {
      const saved = await pool.query<BrandingRow>(
        `INSERT INTO lms_institution_branding (
           institute_id, slug, institute_name, short_name, tagline,
           logo_url, favicon_url, building_image_url, login_background_url,
           primary_color, navy_color, secondary_color, accent_color, background_color,
           support_email, support_phone, website_url, social_links_json,
           student_id_prefix, student_id_format, footer_text, privacy_policy_url, terms_url,
           custom_domain, rewards_enabled, referral_credit_inr, coupon_threshold_credits,
           coupon_value_inr, rewards_terms_text, default_language, updated_by, updated_at
         ) VALUES (
           $1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18::jsonb,$19,$20,$21,$22,$23,$24,$25,$26,$27,$28,$29,$30,$31,now()
         )
         ON CONFLICT (institute_id) DO UPDATE SET
           slug = EXCLUDED.slug,
           institute_name = EXCLUDED.institute_name,
           short_name = EXCLUDED.short_name,
           tagline = EXCLUDED.tagline,
           logo_url = EXCLUDED.logo_url,
           favicon_url = EXCLUDED.favicon_url,
           building_image_url = EXCLUDED.building_image_url,
           login_background_url = EXCLUDED.login_background_url,
           primary_color = EXCLUDED.primary_color,
           navy_color = EXCLUDED.navy_color,
           secondary_color = EXCLUDED.secondary_color,
           accent_color = EXCLUDED.accent_color,
           background_color = EXCLUDED.background_color,
           support_email = EXCLUDED.support_email,
           support_phone = EXCLUDED.support_phone,
           website_url = EXCLUDED.website_url,
           social_links_json = EXCLUDED.social_links_json,
           student_id_prefix = EXCLUDED.student_id_prefix,
           student_id_format = EXCLUDED.student_id_format,
           footer_text = EXCLUDED.footer_text,
           privacy_policy_url = EXCLUDED.privacy_policy_url,
           terms_url = EXCLUDED.terms_url,
           custom_domain = EXCLUDED.custom_domain,
           rewards_enabled = EXCLUDED.rewards_enabled,
           referral_credit_inr = EXCLUDED.referral_credit_inr,
           coupon_threshold_credits = EXCLUDED.coupon_threshold_credits,
           coupon_value_inr = EXCLUDED.coupon_value_inr,
           rewards_terms_text = EXCLUDED.rewards_terms_text,
           default_language = EXCLUDED.default_language,
           updated_by = EXCLUDED.updated_by,
           updated_at = now()
         RETURNING *`,
        [
          instituteId,
          nextSlug,
          nextName,
          d.shortName ?? current.shortName,
          d.tagline ?? current.tagline,
          d.logoUrl !== undefined ? d.logoUrl : current.logoUrl,
          d.faviconUrl !== undefined ? d.faviconUrl : current.faviconUrl,
          d.buildingImageUrl !== undefined ? d.buildingImageUrl : current.buildingImageUrl,
          d.loginBackgroundUrl !== undefined ? d.loginBackgroundUrl : current.loginBackgroundUrl,
          d.primaryColor ?? current.colors.primary,
          d.navyColor ?? current.colors.navy,
          d.secondaryColor ?? current.colors.secondary,
          d.accentColor ?? current.colors.accent,
          d.backgroundColor ?? current.colors.background,
          d.supportEmail !== undefined ? d.supportEmail : current.supportEmail,
          d.supportPhone !== undefined ? d.supportPhone : current.supportPhone,
          d.websiteUrl !== undefined ? d.websiteUrl : current.websiteUrl,
          JSON.stringify(d.socialLinks ?? current.socialLinks),
          d.studentIdPrefix ?? current.studentIdPrefix,
          d.studentIdFormat ?? current.studentIdFormat,
          d.footerText !== undefined ? d.footerText : current.footerText,
          d.privacyPolicyUrl !== undefined ? d.privacyPolicyUrl : current.privacyPolicyUrl,
          d.termsUrl !== undefined ? d.termsUrl : current.termsUrl,
          d.customDomain !== undefined ? d.customDomain : current.customDomain,
          d.rewardsEnabled ?? current.rewards.enabled,
          d.referralCreditInr ?? current.rewards.referralCreditInr,
          d.couponThresholdCredits ?? current.rewards.couponThresholdCredits,
          d.couponValueInr ?? current.rewards.couponValueInr,
          d.rewardsTermsText !== undefined ? d.rewardsTermsText : current.rewards.termsText,
          d.defaultLanguage ?? current.defaultLanguage,
          instituteId,
        ],
      );
      res.json({ branding: mapBrandingRow(saved.rows[0]) });
    } catch (error) {
      console.error('[whiteLabelLms] branding update failed:', error);
      res.status(500).json({ error: 'Unable to save branding configuration.' });
    }
  });

  // Institution Admin: Manage Portal Banners.
  router.get('/api/institution/portal/banners', async (req: Request, res: Response) => {
    const instituteId = await options.resolveInstitutionAdminId(req);
    if (!instituteId) {
      res.status(401).json({ error: 'Institution admin authentication required.' });
      return;
    }
    const rows = await pool.query(
      `SELECT id, title, subtitle, highlights_json, cta_label, cta_destination,
              desktop_image_url, mobile_image_url, display_priority, starts_at, ends_at,
              is_active, impressions_count, clicks_count, created_at
         FROM lms_portal_banners
        WHERE institute_id = $1 AND removed_at IS NULL
        ORDER BY display_priority ASC, created_at DESC`,
      [instituteId],
    );
    res.json({ banners: rows.rows });
  });

  router.post('/api/institution/portal/banners', async (req: Request, res: Response) => {
    const instituteId = await options.resolveInstitutionAdminId(req);
    if (!instituteId) {
      res.status(401).json({ error: 'Institution admin authentication required.' });
      return;
    }
    const parsed = bannerCreateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid banner payload.', details: parsed.error.flatten() });
      return;
    }
    const d = parsed.data;
    const inserted = await pool.query(
      `INSERT INTO lms_portal_banners (
         id, institute_id, title, subtitle, highlights_json, cta_label, cta_destination,
         desktop_image_url, mobile_image_url, display_priority, starts_at, ends_at, is_active,
         created_by, updated_by
       ) VALUES ($1,$2,$3,$4,$5::jsonb,$6,$7,$8,$9,$10,$11,$12,$13,$14,$14)
       RETURNING *`,
      [
        randomUUID(),
        instituteId,
        d.title,
        d.subtitle,
        JSON.stringify(d.highlights),
        d.ctaLabel,
        d.ctaDestination,
        d.desktopImageUrl ?? null,
        d.mobileImageUrl ?? null,
        d.displayPriority,
        d.startsAt ?? null,
        d.endsAt ?? null,
        d.isActive,
        instituteId,
      ],
    );
    res.status(201).json({ banner: inserted.rows[0] });
  });

  return router;
}
