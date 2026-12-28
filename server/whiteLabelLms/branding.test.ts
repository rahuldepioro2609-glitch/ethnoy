import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildDefaultBrandingDto,
  institutionBrandingPatchSchema,
  mapBrandingRow,
  normalizeBrandingSlug,
  sanitizeStudentFacingText,
} from './branding.js';

describe('white-label LMS branding module', () => {
  it('normalizes slugs into lowercase hyphenated identifiers', () => {
    assert.equal(normalizeBrandingSlug('The Cadet Campus Institute!'), 'the-cadet-campus-institute');
    assert.equal(normalizeBrandingSlug('  AB  '), 'institute-ab');
  });

  it('strips accidental provider brand leakage from student-facing text', () => {
    assert.equal(
      sanitizeStudentFacingText('Powered by ELTNOY Academy', 'The Cadet Campus Institute'),
      'Powered by The Cadet Campus Institute Academy',
    );
    assert.equal(
      sanitizeStudentFacingText('eltnoy student portal', 'The Cadet Campus Institute'),
      'The Cadet Campus Institute student portal',
    );
  });

  it('validates branding patches and rejects invalid colors or javascript URLs', () => {
    const valid = institutionBrandingPatchSchema.safeParse({
      instituteName: 'The Cadet Campus Institute',
      primaryColor: '#155EEF',
      navyColor: '#071B50',
      logoUrl: '/assets/logo.png',
      studentIdPrefix: 'TCCI',
      rewardsEnabled: true,
      referralCreditInr: 10,
      couponThresholdCredits: 1000,
      couponValueInr: 500,
    });
    assert.equal(valid.success, true);

    const badColor = institutionBrandingPatchSchema.safeParse({ primaryColor: 'blue' });
    assert.equal(badColor.success, false);

    const badUrl = institutionBrandingPatchSchema.safeParse({ logoUrl: 'javascript:alert(1)' });
    assert.equal(badUrl.success, false);
  });

  it('builds a clean default DTO with zero ELTNOY branding', () => {
    const dto = buildDefaultBrandingDto('inst-1', 'The Cadet Campus Institute');
    assert.equal(dto.slug, 'the-cadet-campus-institute');
    assert.equal(dto.studentIdPrefix, 'TCCI');
    assert.equal(JSON.stringify(dto).toLowerCase().includes('eltnoy'), false);
  });

  it('maps database rows and sanitizes footer/tagline text', () => {
    const dto = mapBrandingRow({
      institute_id: 'inst-1',
      slug: 'the-cadet-campus-institute',
      institute_name: 'The Cadet Campus Institute',
      short_name: 'Cadet Campus',
      tagline: 'Learn · Practice · Achieve',
      logo_url: null,
      favicon_url: null,
      building_image_url: null,
      login_background_url: null,
      primary_color: '#155EEF',
      navy_color: '#071B50',
      secondary_color: '#0B2A6F',
      accent_color: '#FACC15',
      background_color: '#F5F7FC',
      support_email: 'support@example.com',
      support_phone: '+91 9876543210',
      website_url: '/portal',
      social_links_json: { youtube: '/social/youtube' },
      student_id_prefix: 'TCCI',
      student_id_format: '{PREFIX}{YY}{SEQ}',
      footer_text: 'Copyright ELTNOY',
      privacy_policy_url: null,
      terms_url: null,
      custom_domain: 'portal.example.com',
      rewards_enabled: true,
      referral_credit_inr: 10,
      coupon_threshold_credits: 1000,
      coupon_value_inr: 500,
      rewards_terms_text: 'Earn credits with ELTNOY',
      default_language: 'en',
      updated_at: '2026-12-28T07:00:00.000Z',
    });
    assert.equal(dto.footerText, 'Copyright The Cadet Campus Institute');
    assert.equal(dto.rewards.termsText, 'Earn credits with The Cadet Campus Institute');
    assert.equal(JSON.stringify(dto).toLowerCase().includes('eltnoy'), false);
  });
});
