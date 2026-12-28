import React, { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  Eye,
  ImagePlus,
  LayoutTemplate,
  Palette,
  Plus,
  RefreshCw,
  Save,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import type { PortalBranding } from './types';

interface AdminBannerRow {
  id: string;
  title: string;
  subtitle: string;
  highlights_json: string[];
  cta_label: string;
  cta_destination: string;
  desktop_image_url: string | null;
  mobile_image_url: string | null;
  display_priority: number;
  is_active: boolean;
  impressions_count: number;
  clicks_count: number;
  created_at: string;
}

interface BrandingFormState {
  instituteName: string;
  shortName: string;
  slug: string;
  tagline: string;
  logoUrl: string;
  faviconUrl: string;
  buildingImageUrl: string;
  loginBackgroundUrl: string;
  primaryColor: string;
  navyColor: string;
  secondaryColor: string;
  accentColor: string;
  backgroundColor: string;
  supportEmail: string;
  supportPhone: string;
  websiteUrl: string;
  studentIdPrefix: string;
  studentIdFormat: string;
  footerText: string;
  privacyPolicyUrl: string;
  termsUrl: string;
  customDomain: string;
  rewardsEnabled: boolean;
  referralCreditInr: number;
  couponThresholdCredits: number;
  couponValueInr: number;
  rewardsTermsText: string;
  defaultLanguage: 'en' | 'hi';
}

function brandingToForm(b: PortalBranding): BrandingFormState {
  return {
    instituteName: b.instituteName || '',
    shortName: b.shortName || '',
    slug: b.slug || '',
    tagline: b.tagline || '',
    logoUrl: b.logoUrl || '',
    faviconUrl: b.faviconUrl || '',
    buildingImageUrl: b.buildingImageUrl || '',
    loginBackgroundUrl: b.loginBackgroundUrl || '',
    primaryColor: b.colors.primary || '#155EEF',
    navyColor: b.colors.navy || '#071B50',
    secondaryColor: b.colors.secondary || '#0B2A6F',
    accentColor: b.colors.accent || '#FACC15',
    backgroundColor: b.colors.background || '#F5F7FC',
    supportEmail: b.supportEmail || '',
    supportPhone: b.supportPhone || '',
    websiteUrl: b.websiteUrl || '',
    studentIdPrefix: b.studentIdPrefix || 'STU',
    studentIdFormat: b.studentIdFormat || '{PREFIX}{YY}{SEQ:3}',
    footerText: b.footerText || '',
    privacyPolicyUrl: b.privacyPolicyUrl || '',
    termsUrl: b.termsUrl || '',
    customDomain: b.customDomain || '',
    rewardsEnabled: Boolean(b.rewards.enabled),
    referralCreditInr: Number(b.rewards.referralCreditInr || 10),
    couponThresholdCredits: Number(b.rewards.couponThresholdCredits || 1000),
    couponValueInr: Number(b.rewards.couponValueInr || 500),
    rewardsTermsText: b.rewards.termsText || '',
    defaultLanguage: b.defaultLanguage || 'en',
  };
}

export const PortalBrandingAdminView: React.FC = () => {
  const [section, setSection] = useState<'branding' | 'banners'>('branding');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const [form, setForm] = useState<BrandingFormState | null>(null);
  const [banners, setBanners] = useState<AdminBannerRow[]>([]);
  const [bannerTitle, setBannerTitle] = useState('');
  const [bannerSubtitle, setBannerSubtitle] = useState('');
  const [bannerHighlights, setBannerHighlights] = useState('');
  const [bannerCtaLabel, setBannerCtaLabel] = useState('Enroll Now');
  const [bannerCtaDestination, setBannerCtaDestination] = useState('/portal/courses');
  const [bannerDesktopUrl, setBannerDesktopUrl] = useState('');
  const [bannerPriority, setBannerPriority] = useState(100);
  const [creatingBanner, setCreatingBanner] = useState(false);

  const notify = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(null), 3500);
  };

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [brandRes, bannerRes] = await Promise.all([
        fetch('/api/institution/portal/branding', { credentials: 'include' }),
        fetch('/api/institution/portal/banners', { credentials: 'include' }),
      ]);
      const brandBody = await brandRes.json().catch(() => ({}));
      const bannerBody = await bannerRes.json().catch(() => ({}));
      if (!brandRes.ok) {
        throw new Error(brandBody.error || 'Unable to load portal branding settings.');
      }
      if (!bannerRes.ok) {
        throw new Error(bannerBody.error || 'Unable to load portal banners.');
      }
      setForm(brandingToForm(brandBody.branding as PortalBranding));
      setBanners(Array.isArray(bannerBody.banners) ? (bannerBody.banners as AdminBannerRow[]) : []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load portal admin configuration.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const handleSaveBranding = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!form) return;
    setSaving(true);
    setError(null);
    try {
      const res = await fetch('/api/institution/portal/branding', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          instituteName: form.instituteName.trim(),
          shortName: form.shortName.trim(),
          slug: form.slug.trim().toLowerCase(),
          tagline: form.tagline.trim(),
          logoUrl: form.logoUrl.trim() || null,
          faviconUrl: form.faviconUrl.trim() || null,
          buildingImageUrl: form.buildingImageUrl.trim() || null,
          loginBackgroundUrl: form.loginBackgroundUrl.trim() || null,
          primaryColor: form.primaryColor,
          navyColor: form.navyColor,
          secondaryColor: form.secondaryColor,
          accentColor: form.accentColor,
          backgroundColor: form.backgroundColor,
          supportEmail: form.supportEmail.trim() || null,
          supportPhone: form.supportPhone.trim() || null,
          websiteUrl: form.websiteUrl.trim() || null,
          studentIdPrefix: form.studentIdPrefix.trim().toUpperCase(),
          studentIdFormat: form.studentIdFormat.trim(),
          footerText: form.footerText.trim() || null,
          privacyPolicyUrl: form.privacyPolicyUrl.trim() || null,
          termsUrl: form.termsUrl.trim() || null,
          customDomain: form.customDomain.trim() || null,
          rewardsEnabled: form.rewardsEnabled,
          referralCreditInr: Number(form.referralCreditInr),
          couponThresholdCredits: Number(form.couponThresholdCredits),
          couponValueInr: Number(form.couponValueInr),
          rewardsTermsText: form.rewardsTermsText.trim() || null,
          defaultLanguage: form.defaultLanguage,
        }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(body.error || 'Could not save branding configuration.');
      }
      setForm(brandingToForm(body.branding as PortalBranding));
      notify('White-label branding saved successfully.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save branding configuration.');
    } finally {
      setSaving(false);
    }
  };

  const handleCreateBanner = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!bannerTitle.trim()) return;
    setCreatingBanner(true);
    setError(null);
    try {
      const highlights = bannerHighlights
        .split(',')
        .map((item) => item.trim())
        .filter(Boolean)
        .slice(0, 6);
      const res = await fetch('/api/institution/portal/banners', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          title: bannerTitle.trim(),
          subtitle: bannerSubtitle.trim(),
          highlights,
          ctaLabel: bannerCtaLabel.trim() || 'Enroll Now',
          ctaDestination: bannerCtaDestination.trim() || '/portal/courses',
          desktopImageUrl: bannerDesktopUrl.trim() || null,
          displayPriority: Number(bannerPriority) || 100,
          isActive: true,
        }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(body.error || 'Could not create portal banner.');
      }
      setBannerTitle('');
      setBannerSubtitle('');
      setBannerHighlights('');
      setBannerCtaLabel('Enroll Now');
      setBannerCtaDestination('/portal/courses');
      setBannerDesktopUrl('');
      setBannerPriority(100);
      setBanners((prev) => [body.banner as AdminBannerRow, ...prev]);
      notify('Portal banner published.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create portal banner.');
    } finally {
      setCreatingBanner(false);
    }
  };

  if (loading) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-600">
        Loading white-label portal settings...
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
        <div>
          <div className="inline-flex items-center gap-1.5 rounded-full bg-blue-50 px-2.5 py-1 text-[11px] font-bold text-blue-700">
            <ShieldCheck className="h-3.5 w-3.5" /> White-Label Student Portal Admin
          </div>
          <h1 className="mt-2 text-xl font-extrabold text-slate-900">
            Branding & Hero Banners
          </h1>
          <p className="text-xs text-slate-500">
            Configure your institute identity, colors, student ID format, rewards policy, and student dashboard banners.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setSection('branding')}
            className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold transition ${
              section === 'branding'
                ? 'bg-slate-900 text-white'
                : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
            }`}
          >
            <Palette className="h-4 w-4" /> Branding
          </button>
          <button
            type="button"
            onClick={() => setSection('banners')}
            className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold transition ${
              section === 'banners'
                ? 'bg-slate-900 text-white'
                : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
            }`}
          >
            <LayoutTemplate className="h-4 w-4" /> Banners ({banners.length})
          </button>
          {form?.slug && (
            <a
              href={`/portal/${encodeURIComponent(form.slug)}`}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 rounded-xl border border-blue-200 bg-blue-50 px-3.5 py-2 text-xs font-bold text-blue-700 hover:bg-blue-100"
            >
              <Eye className="h-4 w-4" /> Preview Portal
            </a>
          )}
          <button
            type="button"
            onClick={() => void loadAll()}
            className="rounded-xl border border-slate-200 p-2 text-slate-600 hover:bg-slate-50"
            aria-label="Refresh settings"
          >
            <RefreshCw className="h-4 w-4" />
          </button>
        </div>
      </div>

      {toast && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-semibold text-emerald-800">
          <CheckCircle2 className="h-4 w-4 shrink-0" /> {toast}
        </div>
      )}

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-semibold text-rose-700">
          {error}
        </div>
      )}

      {section === 'branding' && form && (
        <form onSubmit={(e) => void handleSaveBranding(e)} className="grid grid-cols-1 gap-5 xl:grid-cols-12">
          {/* Left Form Columns */}
          <div className="space-y-5 xl:col-span-8">
            <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
              <h2 className="text-sm font-bold text-slate-900">Identity & Portal URL</h2>
              <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
                <label className="block text-xs font-semibold text-slate-700">
                  Institute Name
                  <input
                    required
                    value={form.instituteName}
                    onChange={(e) => setForm({ ...form, instituteName: e.target.value })}
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-100"
                  />
                </label>
                <label className="block text-xs font-semibold text-slate-700">
                  Short Name
                  <input
                    value={form.shortName}
                    onChange={(e) => setForm({ ...form, shortName: e.target.value })}
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-100"
                  />
                </label>
                <label className="block text-xs font-semibold text-slate-700">
                  Portal Slug (/portal/slug)
                  <input
                    required
                    value={form.slug}
                    onChange={(e) => setForm({ ...form, slug: e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, '') })}
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 font-mono text-sm text-slate-900 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-100"
                  />
                </label>
                <label className="block text-xs font-semibold text-slate-700">
                  Tagline
                  <input
                    value={form.tagline}
                    onChange={(e) => setForm({ ...form, tagline: e.target.value })}
                    placeholder="Learn · Practice · Achieve"
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-100"
                  />
                </label>
                <label className="block text-xs font-semibold text-slate-700">
                  Default Language
                  <select
                    value={form.defaultLanguage}
                    onChange={(e) => setForm({ ...form, defaultLanguage: e.target.value === 'hi' ? 'hi' : 'en' })}
                    className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-100"
                  >
                    <option value="en">English</option>
                    <option value="hi">हिन्दी</option>
                  </select>
                </label>
                <label className="block text-xs font-semibold text-slate-700">
                  Custom Domain (optional)
                  <input
                    value={form.customDomain}
                    onChange={(e) => setForm({ ...form, customDomain: e.target.value })}
                    placeholder="portal.youracademy.edu"
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-100"
                  />
                </label>
              </div>
            </section>

            <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
              <h2 className="text-sm font-bold text-slate-900">Brand Assets & Support</h2>
              <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
                <label className="block text-xs font-semibold text-slate-700">
                  Logo URL
                  <input
                    value={form.logoUrl}
                    onChange={(e) => setForm({ ...form, logoUrl: e.target.value })}
                    placeholder="/assets/logo.png or https://..."
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-900"
                  />
                </label>
                <label className="block text-xs font-semibold text-slate-700">
                  Favicon URL
                  <input
                    value={form.faviconUrl}
                    onChange={(e) => setForm({ ...form, faviconUrl: e.target.value })}
                    placeholder="/assets/favicon.png"
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-900"
                  />
                </label>
                <label className="block text-xs font-semibold text-slate-700">
                  Campus Building Image URL
                  <input
                    value={form.buildingImageUrl}
                    onChange={(e) => setForm({ ...form, buildingImageUrl: e.target.value })}
                    placeholder="/assets/campus.jpg"
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-900"
                  />
                </label>
                <label className="block text-xs font-semibold text-slate-700">
                  Login Background URL
                  <input
                    value={form.loginBackgroundUrl}
                    onChange={(e) => setForm({ ...form, loginBackgroundUrl: e.target.value })}
                    placeholder="/assets/login-bg.jpg"
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-900"
                  />
                </label>
                <label className="block text-xs font-semibold text-slate-700">
                  Support Email
                  <input
                    type="email"
                    value={form.supportEmail}
                    onChange={(e) => setForm({ ...form, supportEmail: e.target.value })}
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-900"
                  />
                </label>
                <label className="block text-xs font-semibold text-slate-700">
                  Support Phone
                  <input
                    value={form.supportPhone}
                    onChange={(e) => setForm({ ...form, supportPhone: e.target.value })}
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-900"
                  />
                </label>
                <label className="block text-xs font-semibold text-slate-700">
                  Student ID Prefix
                  <input
                    value={form.studentIdPrefix}
                    onChange={(e) => setForm({ ...form, studentIdPrefix: e.target.value.toUpperCase() })}
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 font-mono text-sm text-slate-900"
                  />
                </label>
                <label className="block text-xs font-semibold text-slate-700">
                  Student ID Format
                  <input
                    value={form.studentIdFormat}
                    onChange={(e) => setForm({ ...form, studentIdFormat: e.target.value })}
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 font-mono text-sm text-slate-900"
                  />
                </label>
                <label className="block text-xs font-semibold text-slate-700 sm:col-span-2">
                  Footer Copyright Text
                  <input
                    value={form.footerText}
                    onChange={(e) => setForm({ ...form, footerText: e.target.value })}
                    placeholder="© 2026 Your Academy Name. All rights reserved."
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-900"
                  />
                </label>
                <label className="block text-xs font-semibold text-slate-700">
                  Privacy Policy URL
                  <input
                    value={form.privacyPolicyUrl}
                    onChange={(e) => setForm({ ...form, privacyPolicyUrl: e.target.value })}
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-900"
                  />
                </label>
                <label className="block text-xs font-semibold text-slate-700">
                  Terms & Conditions URL
                  <input
                    value={form.termsUrl}
                    onChange={(e) => setForm({ ...form, termsUrl: e.target.value })}
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-900"
                  />
                </label>
              </div>
            </section>

            <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
              <div className="flex items-center justify-between gap-3">
                <h2 className="text-sm font-bold text-slate-900">Share & Earn Rewards Policy</h2>
                <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700">
                  <input
                    type="checkbox"
                    checked={form.rewardsEnabled}
                    onChange={(e) => setForm({ ...form, rewardsEnabled: e.target.checked })}
                    className="h-4 w-4 rounded border-slate-300 text-blue-600"
                  />
                  Enable Rewards
                </label>
              </div>
              <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-3">
                <label className="block text-xs font-semibold text-slate-700">
                  Credit per Referral (₹)
                  <input
                    type="number"
                    min={0}
                    max={10000}
                    value={form.referralCreditInr}
                    onChange={(e) => setForm({ ...form, referralCreditInr: Number(e.target.value) })}
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-900"
                  />
                </label>
                <label className="block text-xs font-semibold text-slate-700">
                  Coupon Threshold (Credits)
                  <input
                    type="number"
                    min={10}
                    max={100000}
                    value={form.couponThresholdCredits}
                    onChange={(e) => setForm({ ...form, couponThresholdCredits: Number(e.target.value) })}
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-900"
                  />
                </label>
                <label className="block text-xs font-semibold text-slate-700">
                  Coupon Value (₹)
                  <input
                    type="number"
                    min={1}
                    max={50000}
                    value={form.couponValueInr}
                    onChange={(e) => setForm({ ...form, couponValueInr: Number(e.target.value) })}
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-900"
                  />
                </label>
              </div>
              <label className="mt-4 block text-xs font-semibold text-slate-700">
                Rewards Terms Note
                <textarea
                  rows={2}
                  value={form.rewardsTermsText}
                  onChange={(e) => setForm({ ...form, rewardsTermsText: e.target.value })}
                  placeholder="Non-cash promotional credits valid only for institute courses and test series."
                  className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-900"
                />
              </label>
            </section>
          </div>

          {/* Right Column: Theme Palette & Live Preview */}
          <div className="space-y-5 xl:col-span-4">
            <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
              <h2 className="text-sm font-bold text-slate-900">Theme Colors</h2>
              <div className="mt-4 space-y-3">
                {(
                  [
                    ['navyColor', 'Sidebar Navy'],
                    ['primaryColor', 'Primary Button / Brand'],
                    ['secondaryColor', 'Secondary Surface'],
                    ['accentColor', 'Highlight Accent'],
                    ['backgroundColor', 'Canvas Background'],
                  ] as const
                ).map(([field, label]) => (
                  <label key={field} className="flex items-center justify-between gap-3 text-xs font-semibold text-slate-700">
                    <span>{label}</span>
                    <div className="flex items-center gap-2">
                      <input
                        type="color"
                        value={form[field]}
                        onChange={(e) => setForm({ ...form, [field]: e.target.value })}
                        className="h-8 w-10 cursor-pointer rounded border border-slate-200"
                      />
                      <span className="w-16 font-mono text-[11px] uppercase text-slate-500">{form[field]}</span>
                    </div>
                  </label>
                ))}
              </div>
            </section>

            {/* Live Brand Swatch Preview */}
            <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
              <div
                className="flex items-center gap-3 p-4 text-white"
                style={{ backgroundColor: form.navyColor }}
              >
                {form.logoUrl ? (
                  <img src={form.logoUrl} alt="Logo preview" className="h-10 w-10 rounded-xl bg-white object-contain p-1" />
                ) : (
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/15 font-extrabold" style={{ color: form.accentColor }}>
                    {(form.shortName || form.instituteName || 'A').slice(0, 2).toUpperCase()}
                  </div>
                )}
                <div className="min-w-0">
                  <div className="truncate text-sm font-bold">{form.instituteName || 'Academy Name'}</div>
                  <div className="truncate text-[11px] text-white/80">{form.tagline || 'Learn · Practice · Achieve'}</div>
                </div>
              </div>
              <div className="p-4" style={{ backgroundColor: form.backgroundColor }}>
                <div className="rounded-xl bg-white p-3 shadow-xs">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-900">Student Portal Preview</span>
                    <span className="rounded-full px-2 py-0.5 text-[10px] font-bold text-slate-900" style={{ backgroundColor: form.accentColor }}>
                      <Sparkles className="mr-0.5 inline h-3 w-3" /> Live
                    </span>
                  </div>
                  <button
                    type="button"
                    className="mt-3 w-full rounded-lg py-2 text-xs font-bold text-white"
                    style={{ backgroundColor: form.primaryColor }}
                  >
                    Sample Action Button
                  </button>
                </div>
              </div>
            </section>

            <button
              type="submit"
              disabled={saving}
              className="flex w-full items-center justify-center gap-2 rounded-2xl bg-blue-600 px-5 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-blue-700 disabled:opacity-60"
            >
              <Save className="h-4 w-4" />
              {saving ? 'Saving Branding...' : 'Save Branding Configuration'}
            </button>
          </div>
        </form>
      )}

      {section === 'banners' && (
        <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
          {/* Add Banner Form */}
          <form onSubmit={(e) => void handleCreateBanner(e)} className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs xl:col-span-5">
            <div className="flex items-center gap-2">
              <ImagePlus className="h-5 w-5 text-blue-600" />
              <h2 className="text-sm font-bold text-slate-900">Publish New Hero Banner</h2>
            </div>
            <label className="block text-xs font-semibold text-slate-700">
              Headline Title
              <input
                required
                value={bannerTitle}
                onChange={(e) => setBannerTitle(e.target.value)}
                placeholder="New Batch Admission Open"
                className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-900"
              />
            </label>
            <label className="block text-xs font-semibold text-slate-700">
              Subtitle
              <textarea
                rows={2}
                value={bannerSubtitle}
                onChange={(e) => setBannerSubtitle(e.target.value)}
                placeholder="For Competitive & Academic Exams"
                className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-900"
              />
            </label>
            <label className="block text-xs font-semibold text-slate-700">
              Highlight Chips (comma separated)
              <input
                value={bannerHighlights}
                onChange={(e) => setBannerHighlights(e.target.value)}
                placeholder="Live Classes, Test Series, Study Material"
                className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-900"
              />
            </label>
            <div className="grid grid-cols-2 gap-3">
              <label className="block text-xs font-semibold text-slate-700">
                CTA Label
                <input
                  value={bannerCtaLabel}
                  onChange={(e) => setBannerCtaLabel(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-900"
                />
              </label>
              <label className="block text-xs font-semibold text-slate-700">
                Priority (lower = first)
                <input
                  type="number"
                  min={1}
                  max={9999}
                  value={bannerPriority}
                  onChange={(e) => setBannerPriority(Number(e.target.value))}
                  className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-900"
                />
              </label>
            </div>
            <label className="block text-xs font-semibold text-slate-700">
              CTA Destination Path
              <input
                value={bannerCtaDestination}
                onChange={(e) => setBannerCtaDestination(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 font-mono text-sm text-slate-900"
              />
            </label>
            <label className="block text-xs font-semibold text-slate-700">
              Desktop Banner Image URL (optional)
              <input
                value={bannerDesktopUrl}
                onChange={(e) => setBannerDesktopUrl(e.target.value)}
                placeholder="/assets/banner-batch.jpg"
                className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-900"
              />
            </label>
            <button
              type="submit"
              disabled={creatingBanner}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-xs font-bold text-white hover:bg-blue-700 disabled:opacity-60"
            >
              <Plus className="h-4 w-4" />
              {creatingBanner ? 'Publishing...' : 'Publish Banner'}
            </button>
          </form>

          {/* Existing Banners List */}
          <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs xl:col-span-7">
            <h2 className="text-sm font-bold text-slate-900">Active Banners</h2>
            {banners.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50 p-10 text-center text-xs text-slate-500">
                No portal banners published yet. Create your first banner using the form on the left.
              </div>
            ) : (
              <div className="space-y-3">
                {banners.map((b) => (
                  <div key={b.id} className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-4 sm:flex-row sm:items-center sm:justify-between">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="truncate text-sm font-bold text-slate-900">{b.title}</span>
                        <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${b.is_active ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-200 text-slate-600'}`}>
                          {b.is_active ? 'Active' : 'Paused'}
                        </span>
                      </div>
                      <p className="mt-1 line-clamp-2 text-xs text-slate-600">{b.subtitle}</p>
                      <div className="mt-2 flex flex-wrap gap-3 text-[11px] text-slate-500">
                        <span>Priority: <strong>{b.display_priority}</strong></span>
                        <span>CTA: <strong>{b.cta_label}</strong></span>
                        <span>Impressions: <strong>{b.impressions_count}</strong></span>
                        <span>Clicks: <strong>{b.clicks_count}</strong></span>
                      </div>
                    </div>
                    {b.desktop_image_url && (
                      <img
                        src={b.desktop_image_url}
                        alt={b.title}
                        className="h-16 w-28 shrink-0 rounded-lg object-cover ring-1 ring-slate-200"
                        loading="lazy"
                      />
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
