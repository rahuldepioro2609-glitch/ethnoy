import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { describe, it } from 'node:test';
import {
  computePdfCreatorPayout,
  evaluatePdfAccess,
  verifyPdfRazorpaySignature,
} from './pdfMart.js';

describe('PDF Mart V2 — Creator Payout Calculation', () => {
  it('computes exact 90/10 creator payout and platform commission', () => {
    const res = computePdfCreatorPayout(10000); // ₹100.00
    assert.equal(res.amountPaise, 10000);
    assert.equal(res.platformFeePaise, 1000);
    assert.equal(res.creatorSharePaise, 9000);
    assert.equal(res.commissionPercent, 10);
  });

  it('returns zero payout and fee for free publications', () => {
    const res = computePdfCreatorPayout(0);
    assert.equal(res.amountPaise, 0);
    assert.equal(res.platformFeePaise, 0);
    assert.equal(res.creatorSharePaise, 0);
  });

  it('clamps negative amounts to zero', () => {
    const res = computePdfCreatorPayout(-500);
    assert.equal(res.amountPaise, 0);
    assert.equal(res.creatorSharePaise, 0);
  });
});

describe('PDF Mart V2 — Razorpay Payment Signature Verification', () => {
  const secret = 'rzp_test_secret_123456';
  const orderId = 'order_Q123456789';
  const paymentId = 'pay_Q987654321';

  it('accepts a valid HMAC-SHA256 signature', () => {
    const validSig = createHmac('sha256', secret)
      .update(`${orderId}|${paymentId}`)
      .digest('hex');
    assert.equal(verifyPdfRazorpaySignature(orderId, paymentId, validSig, secret), true);
  });

  it('rejects a tampered signature or mismatched order/payment ID', () => {
    const validSig = createHmac('sha256', secret)
      .update(`${orderId}|${paymentId}`)
      .digest('hex');
    assert.equal(verifyPdfRazorpaySignature(orderId, 'pay_TAMPERED', validSig, secret), false);
    assert.equal(verifyPdfRazorpaySignature('order_TAMPERED', paymentId, validSig, secret), false);
    assert.equal(verifyPdfRazorpaySignature(orderId, paymentId, 'deadbeef', secret), false);
    assert.equal(verifyPdfRazorpaySignature(orderId, paymentId, validSig, ''), false);
  });
});

describe('PDF Mart V2 — Server-Side Access & Entitlement Gating', () => {
  it('hides draft publications from guests and non-owner students', () => {
    const decision = evaluatePdfAccess({
      isActive: false,
      pricePaise: 0,
      previewPageLimit: 3,
      allowDownload: true,
      teacherId: 'teacher-1',
      actorId: 'student-9',
      hasPaidEntitlement: false,
    });
    assert.equal(decision.canViewMetadata, false);
    assert.equal(decision.hasFullAccess, false);
    assert.equal(decision.maxAllowedPage, 0);
    assert.equal(decision.canDownload, false);
  });

  it('always allows full access to the owning creator even for paid drafts', () => {
    const decision = evaluatePdfAccess({
      isActive: false,
      pricePaise: 9900,
      previewPageLimit: 2,
      allowDownload: false,
      teacherId: 'teacher-1',
      actorId: 'teacher-1',
      hasPaidEntitlement: false,
    });
    assert.equal(decision.canViewMetadata, true);
    assert.equal(decision.hasFullAccess, true);
    assert.equal(decision.maxAllowedPage, null);
    assert.equal(decision.canDownload, true);
  });

  it('caps unpaid student access on paid publications to previewPageLimit and denies download', () => {
    const decision = evaluatePdfAccess({
      isActive: true,
      pricePaise: 4900,
      previewPageLimit: 4,
      allowDownload: true,
      teacherId: 'teacher-1',
      actorId: 'student-9',
      hasPaidEntitlement: false,
    });
    assert.equal(decision.canViewMetadata, true);
    assert.equal(decision.hasFullAccess, false);
    assert.equal(decision.maxAllowedPage, 4);
    assert.equal(decision.canDownload, false);
  });

  it('unlocks full access and respects allowDownload once student has verified entitlement', () => {
    const withDownload = evaluatePdfAccess({
      isActive: true,
      pricePaise: 4900,
      previewPageLimit: 4,
      allowDownload: true,
      teacherId: 'teacher-1',
      actorId: 'student-9',
      hasPaidEntitlement: true,
    });
    assert.equal(withDownload.hasFullAccess, true);
    assert.equal(withDownload.maxAllowedPage, null);
    assert.equal(withDownload.canDownload, true);

    const withoutDownload = evaluatePdfAccess({
      isActive: true,
      pricePaise: 4900,
      previewPageLimit: 4,
      allowDownload: false,
      teacherId: 'teacher-1',
      actorId: 'student-9',
      hasPaidEntitlement: true,
    });
    assert.equal(withoutDownload.hasFullAccess, true);
    assert.equal(withoutDownload.canDownload, false);
  });

  it('grants full access to published free publications while enforcing allowDownload', () => {
    const decision = evaluatePdfAccess({
      isActive: true,
      pricePaise: 0,
      previewPageLimit: 3,
      allowDownload: false,
      teacherId: 'teacher-1',
      actorId: null,
      hasPaidEntitlement: false,
    });
    assert.equal(decision.canViewMetadata, true);
    assert.equal(decision.hasFullAccess, true);
    assert.equal(decision.maxAllowedPage, null);
    assert.equal(decision.canDownload, false);
  });

  it('blocks non-owners from private publications while allowing the owning creator', () => {
    const blocked = evaluatePdfAccess({
      isActive: true,
      visibility: 'private',
      pricePaise: 0,
      previewPageLimit: 3,
      allowDownload: true,
      teacherId: 'teacher-1',
      actorId: 'student-9',
      hasPaidEntitlement: false,
    });
    assert.equal(blocked.canViewMetadata, false);
    assert.equal(blocked.hasFullAccess, false);
    assert.equal(blocked.maxAllowedPage, 0);
    assert.equal(blocked.canDownload, false);

    const owner = evaluatePdfAccess({
      isActive: true,
      visibility: 'private',
      pricePaise: 0,
      previewPageLimit: 3,
      allowDownload: true,
      teacherId: 'teacher-1',
      actorId: 'teacher-1',
      hasPaidEntitlement: false,
    });
    assert.equal(owner.canViewMetadata, true);
    assert.equal(owner.hasFullAccess, true);
    assert.equal(owner.maxAllowedPage, null);
    assert.equal(owner.canDownload, true);
  });

  it('blocks anonymous visitors from students_only publications while allowing signed-in students', () => {
    const anon = evaluatePdfAccess({
      isActive: true,
      visibility: 'students_only',
      pricePaise: 0,
      previewPageLimit: 3,
      allowDownload: false,
      teacherId: 'teacher-1',
      actorId: null,
      hasPaidEntitlement: false,
    });
    assert.equal(anon.canViewMetadata, false);
    assert.equal(anon.hasFullAccess, false);
    assert.equal(anon.maxAllowedPage, 0);

    const student = evaluatePdfAccess({
      isActive: true,
      visibility: 'students_only',
      pricePaise: 0,
      previewPageLimit: 3,
      allowDownload: false,
      teacherId: 'teacher-1',
      actorId: 'student-9',
      hasPaidEntitlement: false,
    });
    assert.equal(student.canViewMetadata, true);
    assert.equal(student.hasFullAccess, true);
    assert.equal(student.maxAllowedPage, null);
  });
});

describe('PDF Mart V2 — Schema, Grants & Surface Isolation Integrity', () => {
  it('defines all 6 PDF Mart V2 tables in mcqStudioMigration.sql and databaseGrantsMigration.sql', async () => {
    const root = path.resolve(import.meta.dirname, '..');
    const [migrationSql, grantsSql, surfaceTs] = await Promise.all([
      fs.readFile(path.join(root, 'server/mcqStudioMigration.sql'), 'utf8'),
      fs.readFile(path.join(root, 'server/databaseGrantsMigration.sql'), 'utf8'),
      fs.readFile(path.join(root, 'server/surface.ts'), 'utf8'),
    ]);

    const expectedTables = [
      'mcq_studio_pdf_collections',
      'mcq_studio_pdf_purchases',
      'mcq_studio_pdf_reading_progress',
      'mcq_studio_pdf_bookmarks',
      'mcq_studio_pdf_wishlist',
      'mcq_studio_pdf_storefront_settings',
    ];

    for (const table of expectedTables) {
      assert.ok(
        migrationSql.includes(`CREATE TABLE IF NOT EXISTS ${table}`),
        `Missing CREATE TABLE for ${table} in server/mcqStudioMigration.sql`,
      );
      assert.ok(
        grantsSql.includes(table),
        `Missing least-privilege GRANT for ${table} in server/databaseGrantsMigration.sql`,
      );
    }

    const expectedSurfaceRoutes = [
      '/api/mcq-studio/pdf-mart/collections',
      '/api/mcq-studio/pdf-mart/analytics',
      '/api/mcq-studio/pdf-mart/storefront-settings',
      '/api/mcq-studio/pdf-mart/:id/replace-file',
      '/api/mcq-studio/pdf-mart/purchases/:purchaseId/decision',
      '/api/public/mcq-studio/pdf-mart/:id/thumbnail',
      '/api/public/mcq-studio/pdf-mart/:id/search',
      '/api/public/mcq-studio/pdf-mart/:id/pages',
      '/api/public/mcq-studio/pdf-mart/:id/page/:pageNum',
      '/api/public/mcq-studio/pdf-mart/storefront/:handle',
    ];

    for (const route of expectedSurfaceRoutes) {
      assert.ok(
        surfaceTs.includes(route),
        `Missing PDF Mart route ${route} in server/surface.ts`,
      );
    }
  });
});
