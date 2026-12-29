// Self-service Visual Website Editor for ELTNOY Website Management.
// Allows NGOs, Schools, Colleges, Institutes, and Hospitals to edit every section independently
// (Hero, Mission & Impact, Two Form-Link Tables, Donation & Volunteer, Projects, Testimonials,
// Events, News/Blog, Hospital Doctors, Contact & Newsletter) with Media Library image selection.
import React, { useEffect, useState } from 'react';
import {
  ArrowDown, ArrowUp, CheckCircle2, Globe, Image as ImageIcon, Lock, Palette, Plus, Send, Table2, Trash2, Upload,
} from 'lucide-react';
import { apiRequest } from '../../../api';
import {
  ORGANIZATION_TYPES, WEBSITE_TEMPLATES, WEBSITE_THEME_PRESETS, defaultBuilderContent, resolveWebsiteTheme,
  type BuilderContentPayload, type OrgTypeCode, type TemplateFamily,
} from '../../../utils/websiteBuilder';
import { Panel } from '../finance/parts';

export interface BuilderEditorState {
  instituteCode: string | null;
  organizationTypeCode: OrgTypeCode;
  templateFamily: TemplateFamily;
  publishStatus: string;
  completion: { percent: number; missingItems: string[]; readyForSubmission: boolean };
  draft: BuilderContentPayload;
}

export interface MediaAssetItem {
  id: string;
  kind: string;
  mediaType?: string;
  sizeBytes: number;
  uploadedAt: string | null;
}

type SectionTab =
  | 'template'
  | 'navigation'
  | 'hero'
  | 'mission'
  | 'forms'
  | 'donation'
  | 'projects'
  | 'staff'
  | 'testimonials'
  | 'events'
  | 'industry'
  | 'contact';

const inputCls = 'mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-brand-600 focus:outline-none focus:ring-2 focus:ring-brand-100';
const uid = (prefix: string) => `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;

const MediaPicker: React.FC<{
  label: string;
  value: string;
  media: MediaAssetItem[];
  mediaUrl: (id: string) => string;
  onChange: (id: string) => void;
}> = ({ label, value, media, mediaUrl, onChange }) => {
  const images = media.filter((m) => m.kind !== 'video');
  return (
    <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3">
      <div className="flex items-center justify-between gap-2">
        <span className="flex items-center gap-1.5 text-xs font-bold text-slate-700">
          <ImageIcon className="h-3.5 w-3.5 text-brand-700" /> {label}
        </span>
        {value && (
          <button type="button" onClick={() => onChange('')} className="text-[11px] font-bold text-rose-700 hover:underline">
            Clear image
          </button>
        )}
      </div>
      {images.length === 0 ? (
        <p className="mt-1.5 text-[11px] text-slate-500">Upload photos in the <strong>Photos</strong> tab or via <strong>Upload Photo</strong>, then pick any image here.</p>
      ) : (
        <div className="mt-2 flex gap-2 overflow-x-auto pb-1">
          {images.map((m) => {
            const active = value === m.id;
            return (
              <button
                key={m.id}
                type="button"
                onClick={() => onChange(active ? '' : m.id)}
                className={`relative h-14 w-20 shrink-0 overflow-hidden rounded-lg border-2 transition ${active ? 'border-brand-600 ring-2 ring-brand-500/30' : 'border-slate-200 hover:border-brand-300'}`}
              >
                <img src={mediaUrl(m.id)} alt={m.kind} className="h-full w-full object-cover" />
                {active && (
                  <span className="absolute right-0.5 top-0.5 rounded-full bg-brand-700 p-0.5 text-white">
                    <CheckCircle2 className="h-3 w-3" />
                  </span>
                )}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};

export const VisualBuilderEditor: React.FC<{
  mode?: 'institute' | 'super_admin';
  instituteId?: string;
  builder: BuilderEditorState | null;
  media: MediaAssetItem[];
  fallbackName: string;
  done: (text: string) => void;
  fail: (error: unknown) => void;
  mediaUrl?: (id: string) => string;
  uploadMediaEndpoint?: string;
  uploadsEnabled?: boolean;
  onMediaUploaded?: (media: MediaAssetItem) => void;
  onSaved?: () => void;
  onOpenPublishRequest?: () => void;
}> = ({
  mode = 'institute',
  instituteId,
  builder,
  media,
  fallbackName,
  done,
  fail,
  mediaUrl,
  uploadMediaEndpoint,
  uploadsEnabled = true,
  onMediaUploaded,
  onSaved,
  onOpenPublishRequest,
}) => {
  const isSuperAdmin = mode === 'super_admin' && Boolean(instituteId);
  const resolveMediaUrl = mediaUrl ?? ((id: string) => `/api/center/website/media/${encodeURIComponent(id)}/content`);
  const resolveUploadEndpoint = uploadMediaEndpoint ?? '/api/center/website/media';
  const initialDraft = builder?.draft ?? defaultBuilderContent('ET-001', fallbackName);
  const [section, setSection] = useState<SectionTab>('template');
  const [orgCode, setOrgCode] = useState<OrgTypeCode>(builder?.organizationTypeCode ?? 'ET-001');
  const [templateFamily, setTemplateFamily] = useState<TemplateFamily>(builder?.templateFamily ?? 'premium_modern');
  const [form, setForm] = useState<BuilderContentPayload>(initialDraft);
  const [localMedia, setLocalMedia] = useState<MediaAssetItem[]>(media);
  const [facilitiesText, setFacilitiesText] = useState((initialDraft.facilities ?? []).join(', '));
  const [bulletsText, setBulletsText] = useState((initialDraft.missionBullets ?? []).join('\n'));
  const [amountsText, setAmountsText] = useState((initialDraft.donation?.amounts ?? ['₹500', '₹1,000', '₹2,500', '₹5,000']).join(', '));
  const [focusAreasText, setFocusAreasText] = useState((initialDraft.focusAreas ?? []).join(', '));
  const [saving, setSaving] = useState<'draft' | 'publish' | 'submit' | null>(null);
  const [uploadingMemberId, setUploadingMemberId] = useState<string | null>(null);

  useEffect(() => {
    setLocalMedia(media);
  }, [media]);

  useEffect(() => {
    if (!builder) return;
    setOrgCode(builder.organizationTypeCode);
    setTemplateFamily(builder.templateFamily);
    setForm(builder.draft);
    setFacilitiesText((builder.draft.facilities ?? []).join(', '));
    setBulletsText((builder.draft.missionBullets ?? []).join('\n'));
    setAmountsText((builder.draft.donation?.amounts ?? ['₹500', '₹1,000', '₹2,500', '₹5,000']).join(', '));
    setFocusAreasText((builder.draft.focusAreas ?? []).join(', '));
  }, [builder]);

  const hero = form.hero ?? {
    eyebrow: '', heading: '', highlightWord: '', description: '',
    primaryCtaLabel: '', primaryCtaHref: '', secondaryCtaLabel: '', secondaryCtaHref: '', imageId: '',
  };
  const donation = form.donation ?? {
    enabled: false, heading: 'Your Donation Can Change Lives', description: '', amounts: [], buttonLabel: 'Donate Now', paymentUrl: '',
  };
  const volunteer = form.volunteer ?? {
    enabled: true, heading: 'Become A Volunteer', description: '', buttonLabel: 'Join As Volunteer', contactLink: '',
  };
  const newsletter = form.newsletter ?? {
    enabled: false, heading: 'Subscribe To Our Newsletter', description: '',
  };
  const formTables = form.formTables ?? {
    table1Title: 'Active Application & Scholarship Forms',
    table1Rows: [],
    table2Title: 'Important Portal & Download Links',
    table2Rows: [],
  };

  const handleUploadMemberPhoto = async (memberIdx: number, memberId: string, file: File) => {
    setUploadingMemberId(memberId);
    try {
      const res = await fetch(`${resolveUploadEndpoint}?kind=gallery`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/octet-stream' },
        body: file,
      });
      const body = await res.json().catch(() => ({})) as { media?: MediaAssetItem; error?: string };
      if (!res.ok || !body.media?.id) {
        throw new Error(body.error ?? `Upload failed (${res.status}).`);
      }
      const created = body.media;
      setLocalMedia((prev) => [created, ...prev.filter((item) => item.id !== created.id)]);
      setForm((prev) => ({
        ...prev,
        staffMembers: (prev.staffMembers ?? []).map((m, i) => (i === memberIdx ? { ...m, imageId: created.id } : m)),
      }));
      onMediaUploaded?.(created);
      done('Team member photo uploaded! Click Save to publish your changes.');
    } catch (e) {
      fail(e);
    } finally {
      setUploadingMemberId(null);
    }
  };

  const moveStaffMember = (idx: number, delta: -1 | 1) => {
    setForm((prev) => {
      const list = [...(prev.staffMembers ?? [])];
      const target = idx + delta;
      if (target < 0 || target >= list.length) return prev;
      const [item] = list.splice(idx, 1);
      list.splice(target, 0, item);
      return { ...prev, staffMembers: list };
    });
  };

  const buildPayload = () => {
    const facilities = facilitiesText.split(/[,\n]+/).map((s) => s.trim()).filter(Boolean).slice(0, 24);
    const missionBullets = bulletsText.split('\n').map((s) => s.trim()).filter(Boolean).slice(0, 8);
    const amounts = amountsText.split(',').map((s) => s.trim()).filter(Boolean).slice(0, 6);
    const focusAreas = focusAreasText.split(/[,\n]+/).map((s) => s.trim()).filter(Boolean).slice(0, 12);
    const navTabs = (form.navTabs ?? []).filter((t) => t.label.trim()).slice(0, 16);
    const trustBadges = (form.trustBadges ?? []).filter((b) => b.title.trim()).slice(0, 6);
    const staffMembers = (form.staffMembers ?? []).filter((m) => m.name.trim()).slice(0, 30);
    const doctors = (form.doctors ?? []).filter((d) => d.name.trim()).slice(0, 30);
    const impactMetrics = (form.impactMetrics ?? []).filter((m) => m.value.trim() && m.label.trim()).slice(0, 8);
    const projects = (form.projects ?? []).filter((p) => p.title.trim()).slice(0, 20);
    const testimonials = (form.testimonials ?? []).filter((t) => t.name.trim() && t.quote.trim()).slice(0, 12);
    const events = (form.events ?? []).filter((e) => e.title.trim()).slice(0, 20);
    const articles = (form.articles ?? []).filter((a) => a.title.trim()).slice(0, 20);
    const cleanTable1Rows = formTables.table1Rows.filter((r) => r.name.trim()).slice(0, 30);
    const cleanTable2Rows = formTables.table2Rows.filter((r) => r.name.trim()).slice(0, 30);

    return {
      organizationTypeCode: orgCode,
      templateFamily,
      ...form,
      theme: resolveWebsiteTheme(form.theme),
      hero,
      missionBullets,
      impactMetrics,
      donation: { ...donation, amounts },
      volunteer,
      projects,
      testimonials,
      events,
      articles,
      newsletter,
      navTabs,
      trustBadges,
      focusAreas,
      staffMembers,
      whatsappNumber: form.whatsappNumber ?? '',
      formTables: {
        table1Title: formTables.table1Title || 'Active Application & Scholarship Forms',
        table1Rows: cleanTable1Rows,
        table2Title: formTables.table2Title || 'Important Portal & Download Links',
        table2Rows: cleanTable2Rows,
      },
      doctors,
      emergencyPhone: form.emergencyPhone ?? '',
      appointmentHours: form.appointmentHours ?? '',
      facilities,
    };
  };

  const saveContent = async (opts: { publishNow?: boolean; submitForApproval?: boolean } = {}) => {
    const modeTag: 'draft' | 'publish' | 'submit' = opts.publishNow ? 'publish' : opts.submitForApproval ? 'submit' : 'draft';
    setSaving(modeTag);
    try {
      const payload = buildPayload();
      if (isSuperAdmin && instituteId) {
        await apiRequest(`/api/admin/website-builder/${encodeURIComponent(instituteId)}/content`, {
          method: 'PUT',
          body: JSON.stringify({ ...payload, publishNow: Boolean(opts.publishNow) }),
        });
        onSaved?.();
        done(opts.publishNow
          ? 'Website updated and published live immediately!'
          : 'Website draft saved (live public site unchanged until published).');
      } else {
        const res = await apiRequest<{ publishedLive?: boolean }>('/api/center/website-builder/draft', {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
        if (opts.submitForApproval && !res?.publishedLive) {
          await apiRequest('/api/center/website-builder/publish-request', {
            method: 'POST',
            body: JSON.stringify({}),
          });
          onSaved?.();
          done('Website changes saved and sent to Super Admin for first-time publish approval.');
        } else if (res?.publishedLive || builder?.publishStatus === 'published') {
          onSaved?.();
          done('Website updated and published live immediately!');
        } else {
          onSaved?.();
          done('Website draft saved! Submit for approval once ready to go live.');
        }
      }
    } catch (e) {
      fail(e);
    } finally {
      setSaving(null);
    }
  };

  const currentOrgMeta = ORGANIZATION_TYPES.find((org) => org.code === orgCode) ?? ORGANIZATION_TYPES[0];
  const sections: Array<[SectionTab, string]> = [
    ['template', isSuperAdmin ? '1. Org Type & Template' : '1. Website Template & Theme'],
    ['navigation', '2. Header Tabs & Badges'],
    ['hero', '3. Hero Banner'],
    ['mission', '4. About, Mission & Impact'],
    ['forms', '5. Two Form-Link Tables'],
    ...(orgCode === 'ET-002' || isSuperAdmin ? [['donation', '6. Donation & Volunteer'] as [SectionTab, string]] : []),
    ['projects', '7. Projects & Causes'],
    ['staff', '8. Team Members (Photo & Bio)'],
    ['testimonials', '9. Testimonials'],
    ['events', '10. Events & News / Blog'],
    ['industry', orgCode === 'ET-003' ? '11. Hospital Doctors & OPD' : '11. Courses & Facilities'],
    ['contact', '12. Contact & WhatsApp'],
  ];

  return (
    <form onSubmit={(e) => { e.preventDefault(); void saveContent({ publishNow: isSuperAdmin }); }} className="space-y-4">
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[240px_minmax(0,1fr)]">
        {/* Left Visual Section Picker */}
        <aside className="rounded-2xl border border-slate-200 bg-white p-3 shadow-xs">
          <p className="px-2 pb-2 text-[11px] font-extrabold uppercase tracking-wider text-slate-500">Website Sections</p>
          <ul className="space-y-1">
            {sections.map(([key, label]) => (
              <li key={key}>
                <button
                  type="button"
                  onClick={() => setSection(key)}
                  className={`w-full rounded-xl px-3 py-2 text-left text-xs font-bold transition ${section === key ? 'bg-brand-700 text-white shadow-xs' : 'text-slate-700 hover:bg-slate-100'}`}
                >
                  {label}
                </button>
              </li>
            ))}
          </ul>
        </aside>

        {/* Right Section Editor */}
        <div className="space-y-4">
          {section === 'template' && (
            <Panel
              title={isSuperAdmin ? 'Organization Type, Theme Palette & Website Template' : 'Theme Palette & Website Layout'}
              description={isSuperAdmin ? 'Select NGO (ET-002) for the ELTNOY-themed NGO Website, Hospital (ET-003) for Healthcare, or School/College/Academy for Education.' : 'Customize your website theme colors and layout style. Your organization category is locked to your registration.'}
            >
              <div className="grid gap-3 sm:grid-cols-2">
                {isSuperAdmin ? (
                  <label className="block text-xs font-bold text-slate-700">Organization Type
                    <select className={inputCls} value={orgCode} onChange={(e) => setOrgCode(e.target.value as OrgTypeCode)}>
                      {ORGANIZATION_TYPES.map((org) => (
                        <option key={org.code} value={org.code}>{org.name} ({org.code}) — {org.idExample}</option>
                      ))}
                    </select>
                  </label>
                ) : (
                  <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-3 text-xs">
                    <p className="inline-flex items-center gap-1 font-bold text-slate-800">
                      <Lock className="h-3.5 w-3.5 text-amber-700" /> Registered Category (Locked)
                    </p>
                    <p className="mt-1 text-sm font-extrabold text-brand-900">{currentOrgMeta.name} ({currentOrgMeta.code})</p>
                    <p className="mt-0.5 text-[11px] text-amber-900">Only ELTNOY Super Admin can change your registered organization category.</p>
                  </div>
                )}
                <div className="rounded-xl border border-brand-100 bg-brand-50/50 p-3 text-xs">
                  <p className="font-bold text-brand-900">
                    Active Website Type: {orgCode === 'ET-002' ? 'NGO / Foundation' : orgCode === 'ET-003' ? 'Hospital & Healthcare' : orgCode === 'ET-001' ? 'School Website' : orgCode === 'ET-005' ? 'Kids Academy / Coaching' : 'Education / Organisation'}
                  </p>
                  <p className="mt-1 text-slate-600">Completion: <strong>{builder?.completion.percent ?? 0}%</strong>. Customize exact hex colors &amp; photos anytime in the <strong>Theme &amp; Photos</strong> tab.</p>
                </div>
              </div>
              <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50/70 p-3">
                <div className="flex items-center gap-1.5 text-xs font-extrabold text-slate-800">
                  <Palette className="h-3.5 w-3.5 text-brand-700" /> Quick Theme Color Palette
                </div>
                <div className="mt-2.5 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
                  {WEBSITE_THEME_PRESETS.map((preset) => {
                    const currentTheme = resolveWebsiteTheme(form.theme);
                    const active =
                      currentTheme.primaryColor.toLowerCase() === preset.primaryColor.toLowerCase() &&
                      currentTheme.accentColor.toLowerCase() === preset.accentColor.toLowerCase();
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => setForm({ ...form, theme: { ...currentTheme, primaryColor: preset.primaryColor, secondaryColor: preset.secondaryColor, accentColor: preset.accentColor } })}
                        className={`rounded-lg border-2 p-2 text-left transition ${active ? 'border-brand-600 bg-white shadow-xs' : 'border-slate-200 bg-white hover:border-slate-300'}`}
                      >
                        <div className="flex items-center gap-1">
                          <span className="h-4 w-4 rounded-full border border-black/10" style={{ backgroundColor: preset.primaryColor }} />
                          <span className="h-4 w-4 rounded-full border border-black/10" style={{ backgroundColor: preset.secondaryColor }} />
                          <span className="h-4 w-4 rounded-full border border-black/10" style={{ backgroundColor: preset.accentColor }} />
                        </div>
                        <p className="mt-1.5 text-[11px] font-extrabold text-slate-900">{preset.name}</p>
                      </button>
                    );
                  })}
                </div>
              </div>
              <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
                {WEBSITE_TEMPLATES.map((tpl) => {
                  const active = templateFamily === tpl.key;
                  return (
                    <button key={tpl.key} type="button" onClick={() => setTemplateFamily(tpl.key)} className={`overflow-hidden rounded-xl border-2 text-left transition ${active ? 'border-brand-600 ring-2 ring-brand-600/20' : 'border-slate-200 hover:border-brand-300'}`}>
                      <div className={`bg-gradient-to-r ${tpl.heroGradient} px-3 py-2.5 text-white`}>
                        <div className="flex items-center justify-between text-[10px] font-black uppercase">
                          <span>{tpl.shortTag}</span>
                          {active && <CheckCircle2 className="h-3.5 w-3.5" />}
                        </div>
                        <p className="mt-0.5 text-xs font-extrabold">{tpl.name}</p>
                      </div>
                      <p className="p-2 text-[11px] leading-4 text-slate-600">{tpl.description}</p>
                    </button>
                  );
                })}
              </div>
            </Panel>
          )}

          {section === 'navigation' && (
            <Panel title="Header Navigation Tabs, Trust Badges & Focus Areas" description="Customize every tab shown in your website navigation bar, government/trust registration badges, and the 8-item focus strip.">
              <div className="space-y-5">
                <fieldset className="space-y-2 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
                  <legend className="text-xs font-extrabold text-brand-900">Navigation Bar Tabs (Editable by Client)</legend>
                  <p className="text-[11px] text-slate-500">Leave empty to use default tabs (Home, About Us, Our Projects, Our Impact, Scholarship, Free Education, Volunteer, Gallery, Contact Us). Add custom tabs or rename/hide any tab below.</p>
                  {(form.navTabs ?? []).map((tab, idx) => (
                    <div key={tab.id} className="grid grid-cols-1 gap-2 rounded-lg border border-slate-200 bg-white p-2.5 sm:grid-cols-[1fr_1.2fr_auto_auto]">
                      <input className={inputCls} placeholder="Tab Label (e.g. Scholarship)" value={tab.label} onChange={(e) => setForm({ ...form, navTabs: (form.navTabs ?? []).map((t, i) => (i === idx ? { ...t, label: e.target.value } : t)) })} />
                      <input className={inputCls} placeholder="#ngo-forms, #ngo-projects, or https://..." value={tab.href} onChange={(e) => setForm({ ...form, navTabs: (form.navTabs ?? []).map((t, i) => (i === idx ? { ...t, href: e.target.value } : t)) })} />
                      <label className="mt-1 flex items-center gap-1.5 rounded-lg border border-slate-200 px-2.5 text-xs font-bold text-slate-700">
                        <input type="checkbox" checked={tab.visible} onChange={(e) => setForm({ ...form, navTabs: (form.navTabs ?? []).map((t, i) => (i === idx ? { ...t, visible: e.target.checked } : t)) })} />
                        Show
                      </label>
                      <button type="button" onClick={() => setForm({ ...form, navTabs: (form.navTabs ?? []).filter((_, i) => i !== idx) })} className="mt-1 rounded-lg border border-rose-200 px-2 text-rose-700 hover:bg-rose-50"><Trash2 className="h-4 w-4" /></button>
                    </div>
                  ))}
                  {(form.navTabs ?? []).length < 16 && (
                    <button type="button" onClick={() => setForm({ ...form, navTabs: [...(form.navTabs ?? []), { id: uid('tab'), label: '', href: '#ngo-top', visible: true }] })} className="inline-flex items-center gap-1 text-xs font-bold text-brand-700">
                      <Plus className="h-3.5 w-3.5" /> Add Navigation Tab
                    </button>
                  )}
                </fieldset>

                <fieldset className="space-y-2 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
                  <legend className="text-xs font-extrabold text-brand-900">Top Header Trust &amp; Registration Badges (up to 4)</legend>
                  {(form.trustBadges ?? []).map((badge, idx) => (
                    <div key={badge.id} className="grid grid-cols-1 gap-2 rounded-lg border border-slate-200 bg-white p-2.5 sm:grid-cols-[1fr_1.3fr_auto]">
                      <input className={inputCls} placeholder="Badge Title (e.g. MSME Recognized)" value={badge.title} onChange={(e) => setForm({ ...form, trustBadges: (form.trustBadges ?? []).map((b, i) => (i === idx ? { ...b, title: e.target.value } : b)) })} />
                      <input className={inputCls} placeholder="Subtitle / Reg. Code" value={badge.subtitle} onChange={(e) => setForm({ ...form, trustBadges: (form.trustBadges ?? []).map((b, i) => (i === idx ? { ...b, subtitle: e.target.value } : b)) })} />
                      <button type="button" onClick={() => setForm({ ...form, trustBadges: (form.trustBadges ?? []).filter((_, i) => i !== idx) })} className="mt-1 rounded-lg border border-rose-200 px-2 text-rose-700 hover:bg-rose-50"><Trash2 className="h-4 w-4" /></button>
                    </div>
                  ))}
                  {(form.trustBadges ?? []).length < 6 && (
                    <button type="button" onClick={() => setForm({ ...form, trustBadges: [...(form.trustBadges ?? []), { id: uid('badge'), title: '', subtitle: '' }] })} className="inline-flex items-center gap-1 text-xs font-bold text-brand-700">
                      <Plus className="h-3.5 w-3.5" /> Add Trust Badge
                    </button>
                  )}
                </fieldset>

                <label className="block text-xs font-bold text-slate-700">Focus Areas Strip (comma-separated, up to 8 shown below hero)
                  <input className={inputCls} value={focusAreasText} onChange={(e) => setFocusAreasText(e.target.value)} placeholder="Education for All, Scholarship Programme, Women Empowerment, Child Welfare, Rural Development, Health & Awareness, Environment & Sustainability, Skill Development" />
                </label>
              </div>
            </Panel>
          )}

          {section === 'hero' && (
            <Panel title="Hero Section" description="Customize your hero heading, highlight text, buttons, and background photograph.">
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="block text-xs font-bold text-slate-700">Top Label / Eyebrow
                  <input className={inputCls} maxLength={100} value={hero.eyebrow} onChange={(e) => setForm({ ...form, hero: { ...hero, eyebrow: e.target.value } })} placeholder="TOGETHER WE CAN" />
                </label>
                <label className="block text-xs font-bold text-slate-700">Main Heading
                  <input className={inputCls} maxLength={160} value={hero.heading} onChange={(e) => setForm({ ...form, hero: { ...hero, heading: e.target.value } })} placeholder="Build A Better" />
                </label>
                <label className="block text-xs font-bold text-slate-700">Highlighted Accent Word
                  <input className={inputCls} maxLength={80} value={hero.highlightWord} onChange={(e) => setForm({ ...form, hero: { ...hero, highlightWord: e.target.value } })} placeholder="Tomorrow" />
                </label>
                <label className="block text-xs font-bold text-slate-700">Hero Tagline
                  <input className={inputCls} maxLength={220} value={form.tagline} onChange={(e) => setForm({ ...form, tagline: e.target.value })} placeholder="Together We Can Make a Difference" />
                </label>
                <label className="block text-xs font-bold text-slate-700 sm:col-span-2">Hero Description
                  <textarea className={inputCls} rows={3} maxLength={600} value={hero.description} onChange={(e) => setForm({ ...form, hero: { ...hero, description: e.target.value } })} placeholder="Short description of your organization and mission..." />
                </label>
                <label className="block text-xs font-bold text-slate-700">Primary Button Label
                  <input className={inputCls} maxLength={60} value={hero.primaryCtaLabel} onChange={(e) => setForm({ ...form, hero: { ...hero, primaryCtaLabel: e.target.value } })} placeholder="Donate Now / Apply Online" />
                </label>
                <label className="block text-xs font-bold text-slate-700">Primary Button Link (optional)
                  <input className={inputCls} maxLength={500} value={hero.primaryCtaHref} onChange={(e) => setForm({ ...form, hero: { ...hero, primaryCtaHref: e.target.value } })} placeholder="#ngo-forms or https://..." />
                </label>
                <label className="block text-xs font-bold text-slate-700">Secondary Button Label
                  <input className={inputCls} maxLength={60} value={hero.secondaryCtaLabel} onChange={(e) => setForm({ ...form, hero: { ...hero, secondaryCtaLabel: e.target.value } })} placeholder="Learn More" />
                </label>
                <label className="block text-xs font-bold text-slate-700">Secondary Button Link (optional)
                  <input className={inputCls} maxLength={500} value={hero.secondaryCtaHref} onChange={(e) => setForm({ ...form, hero: { ...hero, secondaryCtaHref: e.target.value } })} placeholder="#ngo-mission" />
                </label>
                <div className="sm:col-span-2">
                  <MediaPicker label="Hero Background Photograph (from Media Library)" value={hero.imageId} media={localMedia} mediaUrl={resolveMediaUrl} onChange={(imageId) => setForm({ ...form, hero: { ...hero, imageId } })} />
                </div>
              </div>
            </Panel>
          )}

          {section === 'mission' && (
            <Panel title="About, Mission & Impact Metrics" description="Edit your organization overview, mission bullets, and verified impact statistics.">
              <div className="space-y-3">
                <label className="block text-xs font-bold text-slate-700">
                  <span className="inline-flex items-center gap-1">
                    {!isSuperAdmin && <Lock className="h-3.5 w-3.5 text-amber-700" />}
                    Organization Display Name {!isSuperAdmin && '(Locked to Super Admin)'}
                  </span>
                  <input
                    className={`${inputCls} ${!isSuperAdmin ? 'cursor-not-allowed bg-slate-100 text-slate-600' : ''}`}
                    maxLength={160}
                    value={form.instituteName}
                    readOnly={!isSuperAdmin}
                    disabled={!isSuperAdmin}
                    onChange={(e) => { if (isSuperAdmin) setForm({ ...form, instituteName: e.target.value }); }}
                  />
                </label>
                <label className="block text-xs font-bold text-slate-700">About Organization
                  <textarea className={inputCls} rows={4} maxLength={5000} value={form.about} onChange={(e) => setForm({ ...form, about: e.target.value })} />
                </label>
                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="block text-xs font-bold text-slate-700">Mission Statement
                    <textarea className={inputCls} rows={3} maxLength={2000} value={form.mission} onChange={(e) => setForm({ ...form, mission: e.target.value })} />
                  </label>
                  <label className="block text-xs font-bold text-slate-700">Vision Statement
                    <textarea className={inputCls} rows={3} maxLength={2000} value={form.vision} onChange={(e) => setForm({ ...form, vision: e.target.value })} />
                  </label>
                </div>
                <label className="block text-xs font-bold text-slate-700">Mission Bullet Points (one per line)
                  <textarea className={inputCls} rows={3} value={bulletsText} onChange={(e) => setBulletsText(e.target.value)} placeholder={'Quality Education for Every Child\nHealthcare & Nutrition Support\nCommunity Development Programs'} />
                </label>
                <fieldset className="space-y-2 rounded-xl border border-slate-200 bg-slate-50/70 p-3">
                  <legend className="text-xs font-extrabold text-slate-700">Impact Statistics (up to 4 shown in 2×2 grid)</legend>
                  {(form.impactMetrics ?? []).map((m, idx) => (
                    <div key={idx} className="grid grid-cols-1 gap-2 sm:grid-cols-[140px_1fr_auto]">
                      <input className={inputCls} placeholder="e.g. 25,000+" value={m.value} onChange={(e) => setForm({ ...form, impactMetrics: (form.impactMetrics ?? []).map((item, i) => (i === idx ? { ...item, value: e.target.value } : item)) })} />
                      <input className={inputCls} placeholder="e.g. Children Educated" value={m.label} onChange={(e) => setForm({ ...form, impactMetrics: (form.impactMetrics ?? []).map((item, i) => (i === idx ? { ...item, label: e.target.value } : item)) })} />
                      <button type="button" onClick={() => setForm({ ...form, impactMetrics: (form.impactMetrics ?? []).filter((_, i) => i !== idx) })} className="mt-1 rounded-lg border border-slate-300 bg-white px-2 text-rose-700"><Trash2 className="h-4 w-4" /></button>
                    </div>
                  ))}
                  {(form.impactMetrics ?? []).length < 8 && (
                    <button type="button" onClick={() => setForm({ ...form, impactMetrics: [...(form.impactMetrics ?? []), { value: '', label: '' }] })} className="inline-flex items-center gap-1 text-xs font-bold text-brand-700">
                      <Plus className="h-3.5 w-3.5" /> Add Impact Metric
                    </button>
                  )}
                </fieldset>
              </div>
            </Panel>
          )}

          {section === 'forms' && (
            <Panel title="Two Form-Link Tables (Preserved & Editable)" description="Live examinations, Admit Card, Check Result, and Important Links appear automatically. Add or edit custom form rows below.">
              <div className="space-y-5">
                {(['table1', 'table2'] as const).map((tKey) => {
                  const isFirst = tKey === 'table1';
                  const titleVal = isFirst ? formTables.table1Title : formTables.table2Title;
                  const rows = isFirst ? formTables.table1Rows : formTables.table2Rows;
                  const setRows = (nextRows: typeof rows) => setForm({
                    ...form,
                    formTables: isFirst
                      ? { ...formTables, table1Rows: nextRows }
                      : { ...formTables, table2Rows: nextRows },
                  });
                  return (
                    <div key={tKey} className="space-y-2.5 rounded-xl border border-slate-200 bg-slate-50/70 p-4">
                      <div className="flex items-center gap-2 text-xs font-extrabold text-brand-900">
                        <Table2 className="h-4 w-4 text-brand-700" />
                        {isFirst ? 'Table 1: Application & Scholarship Form Links' : 'Table 2: Important Portal & Download Form Links'}
                      </div>
                      <label className="block text-xs font-bold text-slate-700">Table Heading
                        <input
                          className={inputCls}
                          maxLength={120}
                          value={titleVal}
                          onChange={(e) => setForm({
                            ...form,
                            formTables: isFirst
                              ? { ...formTables, table1Title: e.target.value }
                              : { ...formTables, table2Title: e.target.value },
                          })}
                        />
                      </label>
                      {rows.map((row, idx) => (
                        <div key={row.id} className="grid grid-cols-1 gap-2 rounded-lg border border-slate-200 bg-white p-2.5 sm:grid-cols-[1.2fr_0.8fr_0.7fr_1.3fr_auto]">
                          <input className={inputCls} placeholder="Form Name *" value={row.name} onChange={(e) => setRows(rows.map((r, i) => (i === idx ? { ...r, name: e.target.value } : r)))} />
                          <input className={inputCls} placeholder="Category" value={row.category} onChange={(e) => setRows(rows.map((r, i) => (i === idx ? { ...r, category: e.target.value } : r)))} />
                          <input className={inputCls} placeholder="Deadline / Status" value={row.deadline} onChange={(e) => setRows(rows.map((r, i) => (i === idx ? { ...r, deadline: e.target.value } : r)))} />
                          <input className={inputCls} placeholder="https://... or /login/candidate" value={row.url} onChange={(e) => setRows(rows.map((r, i) => (i === idx ? { ...r, url: e.target.value } : r)))} />
                          <button
                            type="button"
                            onClick={() => { if (window.confirm(`Delete form row "${row.name || 'this row'}"?`)) setRows(rows.filter((_, i) => i !== idx)); }}
                            className="mt-1 rounded-lg border border-rose-200 px-2 text-rose-700 hover:bg-rose-50"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      ))}
                      {rows.length < 30 && (
                        <button
                          type="button"
                          onClick={() => setRows([...rows, { id: uid('row'), name: '', category: '', deadline: '', url: '' }])}
                          className="inline-flex items-center gap-1 text-xs font-bold text-brand-700"
                        >
                          <Plus className="h-3.5 w-3.5" /> Add Form Link Row
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </Panel>
          )}

          {section === 'donation' && (
            <Panel title="Donation & Volunteer Section" description="Enable or customize the split Donation (Blue) and Volunteer (Green) section on your NGO website.">
              <div className="grid gap-4 md:grid-cols-2">
                <div className="space-y-2.5 rounded-xl border border-blue-200 bg-blue-50/40 p-4">
                  <label className="flex items-center gap-2 text-xs font-extrabold text-blue-950">
                    <input type="checkbox" checked={donation.enabled} onChange={(e) => setForm({ ...form, donation: { ...donation, enabled: e.target.checked } })} />
                    Enable Donation Section &amp; Donate Button
                  </label>
                  <label className="block text-xs font-bold text-slate-700">Heading
                    <input className={inputCls} maxLength={140} value={donation.heading} onChange={(e) => setForm({ ...form, donation: { ...donation, heading: e.target.value } })} />
                  </label>
                  <label className="block text-xs font-bold text-slate-700">Description
                    <textarea className={inputCls} rows={2} maxLength={500} value={donation.description} onChange={(e) => setForm({ ...form, donation: { ...donation, description: e.target.value } })} />
                  </label>
                  <label className="block text-xs font-bold text-slate-700">Preset Amounts (comma-separated)
                    <input className={inputCls} value={amountsText} onChange={(e) => setAmountsText(e.target.value)} placeholder="₹500, ₹1,000, ₹2,500, ₹5,000" />
                  </label>
                  <label className="block text-xs font-bold text-slate-700">Donation Payment / UPI Link (optional https://)
                    <input className={inputCls} maxLength={500} value={donation.paymentUrl} onChange={(e) => setForm({ ...form, donation: { ...donation, paymentUrl: e.target.value } })} placeholder="https://..." />
                  </label>
                </div>

                <div className="space-y-2.5 rounded-xl border border-emerald-200 bg-emerald-50/40 p-4">
                  <label className="flex items-center gap-2 text-xs font-extrabold text-emerald-950">
                    <input type="checkbox" checked={volunteer.enabled} onChange={(e) => setForm({ ...form, volunteer: { ...volunteer, enabled: e.target.checked } })} />
                    Enable Volunteer Section
                  </label>
                  <label className="block text-xs font-bold text-slate-700">Heading
                    <input className={inputCls} maxLength={140} value={volunteer.heading} onChange={(e) => setForm({ ...form, volunteer: { ...volunteer, heading: e.target.value } })} />
                  </label>
                  <label className="block text-xs font-bold text-slate-700">Description
                    <textarea className={inputCls} rows={2} maxLength={500} value={volunteer.description} onChange={(e) => setForm({ ...form, volunteer: { ...volunteer, description: e.target.value } })} />
                  </label>
                  <label className="block text-xs font-bold text-slate-700">Button Label
                    <input className={inputCls} maxLength={50} value={volunteer.buttonLabel} onChange={(e) => setForm({ ...form, volunteer: { ...volunteer, buttonLabel: e.target.value } })} />
                  </label>
                  <label className="block text-xs font-bold text-slate-700">External Volunteer Form URL (optional)
                    <input className={inputCls} maxLength={500} value={volunteer.contactLink} onChange={(e) => setForm({ ...form, volunteer: { ...volunteer, contactLink: e.target.value } })} placeholder="https://..." />
                  </label>
                </div>
              </div>
            </Panel>
          )}

          {section === 'projects' && (
            <Panel title="Our Projects & Causes" description="Add projects with title, description, image from your Media Library, and optional link.">
              <div className="space-y-3">
                {(form.projects ?? []).map((proj, idx) => (
                  <div key={proj.id} className="space-y-2.5 rounded-xl border border-slate-200 bg-slate-50/60 p-3.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-extrabold text-slate-700">Project #{idx + 1}</span>
                      <button
                        type="button"
                        onClick={() => { if (window.confirm(`Delete project "${proj.title || 'this project'}"?`)) setForm({ ...form, projects: (form.projects ?? []).filter((_, i) => i !== idx) }); }}
                        className="inline-flex items-center gap-1 text-xs font-bold text-rose-700 hover:underline"
                      >
                        <Trash2 className="h-3.5 w-3.5" /> Delete
                      </button>
                    </div>
                    <div className="grid gap-2 sm:grid-cols-2">
                      <input className={inputCls} placeholder="Project Title *" value={proj.title} onChange={(e) => setForm({ ...form, projects: (form.projects ?? []).map((p, i) => (i === idx ? { ...p, title: e.target.value } : p)) })} />
                      <input className={inputCls} placeholder="Learn More URL (optional)" value={proj.linkUrl} onChange={(e) => setForm({ ...form, projects: (form.projects ?? []).map((p, i) => (i === idx ? { ...p, linkUrl: e.target.value } : p)) })} />
                    </div>
                    <textarea className={inputCls} rows={2} placeholder="Short project description..." value={proj.description} onChange={(e) => setForm({ ...form, projects: (form.projects ?? []).map((p, i) => (i === idx ? { ...p, description: e.target.value } : p)) })} />
                    <MediaPicker label="Project Photograph" value={proj.imageId} media={localMedia} mediaUrl={resolveMediaUrl} onChange={(imageId) => setForm({ ...form, projects: (form.projects ?? []).map((p, i) => (i === idx ? { ...p, imageId } : p)) })} />
                  </div>
                ))}
                {(form.projects ?? []).length < 20 && (
                  <button type="button" onClick={() => setForm({ ...form, projects: [...(form.projects ?? []), { id: uid('proj'), title: '', description: '', imageId: '', linkUrl: '' }] })} className="inline-flex items-center gap-1.5 rounded-lg border border-brand-200 bg-brand-50 px-3 py-2 text-xs font-bold text-brand-800">
                    <Plus className="h-3.5 w-3.5" /> Add Project
                  </button>
                )}
              </div>
            </Panel>
          )}

          {section === 'staff' && (
            <Panel title="Team Members & Leadership (Photo, Name & Bio)" description="Add, reorder, or edit founders, directors, coordinators, and team members with portrait photo, designation, and short bio. These appear live in the Our Team section and About Us page.">
              <div className="space-y-3.5">
                {(form.staffMembers ?? []).map((member, idx) => {
                  const previewSrc = member.imageId
                    ? resolveMediaUrl(member.imageId)
                    : (member.photoUrl?.trim() || '');
                  const total = (form.staffMembers ?? []).length;
                  return (
                    <div key={member.id} className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/70 p-4">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-3">
                          <div className="h-12 w-12 shrink-0 overflow-hidden rounded-full border-2 border-brand-200 bg-white flex items-center justify-center text-sm font-black text-brand-800">
                            {previewSrc ? (
                              <img src={previewSrc} alt={member.name || `Member ${idx + 1}`} className="h-full w-full object-cover" />
                            ) : (
                              (member.name || 'TM').slice(0, 2).toUpperCase()
                            )}
                          </div>
                          <div>
                            <span className="text-xs font-extrabold text-slate-900">Member #{idx + 1}{member.name ? ` · ${member.name}` : ''}</span>
                            <p className="text-[11px] text-slate-500">{member.role || 'Add designation, photo & bio below'}</p>
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5">
                          {uploadsEnabled && (
                            <label className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-brand-200 bg-white px-2.5 py-1.5 text-xs font-bold text-brand-800 hover:bg-brand-50">
                              <Upload className="h-3.5 w-3.5" />
                              {uploadingMemberId === member.id ? 'Uploading…' : 'Upload Photo'}
                              <input
                                type="file"
                                accept="image/png,image/jpeg,image/webp"
                                className="hidden"
                                disabled={uploadingMemberId === member.id}
                                onChange={(e) => {
                                  const file = e.target.files?.[0];
                                  e.target.value = '';
                                  if (file) void handleUploadMemberPhoto(idx, member.id, file);
                                }}
                              />
                            </label>
                          )}
                          <button
                            type="button"
                            disabled={idx === 0}
                            onClick={() => moveStaffMember(idx, -1)}
                            title="Move up"
                            className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-600 hover:bg-slate-100 disabled:opacity-40"
                          >
                            <ArrowUp className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={idx === total - 1}
                            onClick={() => moveStaffMember(idx, 1)}
                            title="Move down"
                            className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-600 hover:bg-slate-100 disabled:opacity-40"
                          >
                            <ArrowDown className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setForm({ ...form, staffMembers: (form.staffMembers ?? []).filter((_, i) => i !== idx) })}
                            className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-white px-2.5 py-1.5 text-xs font-bold text-rose-700 hover:bg-rose-50"
                          >
                            <Trash2 className="h-3.5 w-3.5" /> Delete
                          </button>
                        </div>
                      </div>
                      <div className="grid gap-2.5 sm:grid-cols-2">
                        <label className="block text-xs font-bold text-slate-700">Full Name *
                          <input className={inputCls} maxLength={100} placeholder="e.g. Mr. Rahul Dhakad" value={member.name} onChange={(e) => setForm({ ...form, staffMembers: (form.staffMembers ?? []).map((m, i) => (i === idx ? { ...m, name: e.target.value } : m)) })} />
                        </label>
                        <label className="block text-xs font-bold text-slate-700">Designation / Role
                          <input className={inputCls} maxLength={100} placeholder="e.g. Founder & President" value={member.role} onChange={(e) => setForm({ ...form, staffMembers: (form.staffMembers ?? []).map((m, i) => (i === idx ? { ...m, role: e.target.value } : m)) })} />
                        </label>
                      </div>
                      <label className="block text-xs font-bold text-slate-700">Bio / Short Profile
                        <textarea
                          className={inputCls}
                          rows={2}
                          maxLength={1000}
                          placeholder="Brief background, qualifications, or message (shown on team card & profile modal)..."
                          value={member.bio ?? ''}
                          onChange={(e) => setForm({ ...form, staffMembers: (form.staffMembers ?? []).map((m, i) => (i === idx ? { ...m, bio: e.target.value } : m)) })}
                        />
                      </label>
                      <label className="block text-xs font-bold text-slate-700">Direct Photo URL (optional — or pick/upload below)
                        <input
                          className={inputCls}
                          maxLength={500}
                          placeholder="https://... (leave blank if using uploaded photo below)"
                          value={member.photoUrl ?? ''}
                          onChange={(e) => setForm({ ...form, staffMembers: (form.staffMembers ?? []).map((m, i) => (i === idx ? { ...m, photoUrl: e.target.value } : m)) })}
                        />
                      </label>
                      <MediaPicker
                        label="Or Pick Uploaded Portrait from Media Library"
                        value={member.imageId}
                        media={localMedia}
                        mediaUrl={resolveMediaUrl}
                        onChange={(imageId) => setForm({ ...form, staffMembers: (form.staffMembers ?? []).map((m, i) => (i === idx ? { ...m, imageId } : m)) })}
                      />
                    </div>
                  );
                })}
                {(form.staffMembers ?? []).length < 30 && (
                  <button
                    type="button"
                    onClick={() => setForm({ ...form, staffMembers: [...(form.staffMembers ?? []), { id: uid('staff'), name: '', role: '', imageId: '', photoUrl: '', bio: '' }] })}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-brand-200 bg-brand-50 px-3.5 py-2 text-xs font-bold text-brand-800 hover:bg-brand-100"
                  >
                    <Plus className="h-3.5 w-3.5" /> Add Team Member
                  </button>
                )}
              </div>
            </Panel>
          )}

          {section === 'testimonials' && (
            <Panel title="Testimonials (Stories of Hope and Change)" description="Add real beneficiary, student, parent, or volunteer testimonials with optional photo.">
              <div className="space-y-3">
                {(form.testimonials ?? []).map((item, idx) => (
                  <div key={item.id} className="space-y-2.5 rounded-xl border border-slate-200 bg-slate-50/60 p-3.5">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-extrabold text-slate-700">Testimonial #{idx + 1}</span>
                      <button type="button" onClick={() => setForm({ ...form, testimonials: (form.testimonials ?? []).filter((_, i) => i !== idx) })} className="text-xs font-bold text-rose-700">Delete</button>
                    </div>
                    <div className="grid gap-2 sm:grid-cols-2">
                      <input className={inputCls} placeholder="Person's Name *" value={item.name} onChange={(e) => setForm({ ...form, testimonials: (form.testimonials ?? []).map((t, i) => (i === idx ? { ...t, name: e.target.value } : t)) })} />
                      <input className={inputCls} placeholder="Designation (e.g. Student, Volunteer)" value={item.designation} onChange={(e) => setForm({ ...form, testimonials: (form.testimonials ?? []).map((t, i) => (i === idx ? { ...t, designation: e.target.value } : t)) })} />
                    </div>
                    <textarea className={inputCls} rows={2} placeholder="Testimonial quote..." value={item.quote} onChange={(e) => setForm({ ...form, testimonials: (form.testimonials ?? []).map((t, i) => (i === idx ? { ...t, quote: e.target.value } : t)) })} />
                    <MediaPicker label="Person Photograph (optional)" value={item.imageId} media={localMedia} mediaUrl={resolveMediaUrl} onChange={(imageId) => setForm({ ...form, testimonials: (form.testimonials ?? []).map((t, i) => (i === idx ? { ...t, imageId } : t)) })} />
                  </div>
                ))}
                {(form.testimonials ?? []).length < 12 && (
                  <button type="button" onClick={() => setForm({ ...form, testimonials: [...(form.testimonials ?? []), { id: uid('test'), name: '', designation: '', quote: '', imageId: '' }] })} className="inline-flex items-center gap-1.5 rounded-lg border border-brand-200 bg-brand-50 px-3 py-2 text-xs font-bold text-brand-800">
                    <Plus className="h-3.5 w-3.5" /> Add Testimonial
                  </button>
                )}
              </div>
            </Panel>
          )}

          {section === 'events' && (
            <div className="space-y-4">
              <Panel title="Upcoming Events" description="Add upcoming drives, workshops, health camps, or awareness events.">
                <div className="space-y-3">
                  {(form.events ?? []).map((ev, idx) => (
                    <div key={ev.id} className="space-y-2 rounded-xl border border-slate-200 bg-slate-50/60 p-3">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-extrabold text-slate-700">Event #{idx + 1}</span>
                        <button type="button" onClick={() => setForm({ ...form, events: (form.events ?? []).filter((_, i) => i !== idx) })} className="text-xs font-bold text-rose-700">Delete</button>
                      </div>
                      <div className="grid gap-2 sm:grid-cols-2">
                        <input className={inputCls} placeholder="Event Title *" value={ev.title} onChange={(e) => setForm({ ...form, events: (form.events ?? []).map((x, i) => (i === idx ? { ...x, title: e.target.value } : x)) })} />
                        <input className={inputCls} type="date" value={ev.date} onChange={(e) => setForm({ ...form, events: (form.events ?? []).map((x, i) => (i === idx ? { ...x, date: e.target.value } : x)) })} />
                        <input className={inputCls} placeholder="Time (e.g. 10:00 AM – 2:00 PM)" value={ev.time} onChange={(e) => setForm({ ...form, events: (form.events ?? []).map((x, i) => (i === idx ? { ...x, time: e.target.value } : x)) })} />
                        <input className={inputCls} placeholder="Location / Venue" value={ev.location} onChange={(e) => setForm({ ...form, events: (form.events ?? []).map((x, i) => (i === idx ? { ...x, location: e.target.value } : x)) })} />
                      </div>
                    </div>
                  ))}
                  {(form.events ?? []).length < 20 && (
                    <button type="button" onClick={() => setForm({ ...form, events: [...(form.events ?? []), { id: uid('evt'), title: '', date: '', time: '', location: '', description: '', imageId: '' }] })} className="inline-flex items-center gap-1 text-xs font-bold text-brand-700">
                      <Plus className="h-3.5 w-3.5" /> Add Event
                    </button>
                  )}
                </div>
              </Panel>

              <Panel title="Latest News / Blog Articles" description="Publish articles or save drafts with featured photos from your Media Library.">
                <div className="space-y-3">
                  {(form.articles ?? []).map((art, idx) => (
                    <div key={art.id} className="space-y-2 rounded-xl border border-slate-200 bg-slate-50/60 p-3">
                      <div className="flex items-center justify-between">
                        <label className="flex items-center gap-2 text-xs font-bold text-slate-700">
                          <input type="checkbox" checked={art.published} onChange={(e) => setForm({ ...form, articles: (form.articles ?? []).map((a, i) => (i === idx ? { ...a, published: e.target.checked } : a)) })} />
                          Published
                        </label>
                        <button type="button" onClick={() => setForm({ ...form, articles: (form.articles ?? []).filter((_, i) => i !== idx) })} className="text-xs font-bold text-rose-700">Delete</button>
                      </div>
                      <div className="grid gap-2 sm:grid-cols-2">
                        <input className={inputCls} placeholder="Article Title *" value={art.title} onChange={(e) => setForm({ ...form, articles: (form.articles ?? []).map((a, i) => (i === idx ? { ...a, title: e.target.value } : a)) })} />
                        <input className={inputCls} type="date" value={art.date} onChange={(e) => setForm({ ...form, articles: (form.articles ?? []).map((a, i) => (i === idx ? { ...a, date: e.target.value } : a)) })} />
                      </div>
                      <input className={inputCls} placeholder="Short summary..." value={art.excerpt} onChange={(e) => setForm({ ...form, articles: (form.articles ?? []).map((a, i) => (i === idx ? { ...a, excerpt: e.target.value } : a)) })} />
                      <textarea className={inputCls} rows={3} placeholder="Full article content..." value={art.content} onChange={(e) => setForm({ ...form, articles: (form.articles ?? []).map((a, i) => (i === idx ? { ...a, content: e.target.value } : a)) })} />
                      <MediaPicker label="Featured Article Photograph" value={art.imageId} media={localMedia} mediaUrl={resolveMediaUrl} onChange={(imageId) => setForm({ ...form, articles: (form.articles ?? []).map((a, i) => (i === idx ? { ...a, imageId } : a)) })} />
                    </div>
                  ))}
                  {(form.articles ?? []).length < 20 && (
                    <button type="button" onClick={() => setForm({ ...form, articles: [...(form.articles ?? []), { id: uid('art'), title: '', date: '', excerpt: '', content: '', imageId: '', published: true }] })} className="inline-flex items-center gap-1 text-xs font-bold text-brand-700">
                      <Plus className="h-3.5 w-3.5" /> Add News / Blog Article
                    </button>
                  )}
                </div>
              </Panel>
            </div>
          )}

          {section === 'industry' && (
            <Panel title={orgCode === 'ET-003' ? 'Hospital Doctors, OPD & Emergency' : 'Courses, Services & Facilities'}>
              <div className="space-y-4">
                {orgCode === 'ET-003' && (
                  <div className="space-y-3 rounded-xl border border-purple-200 bg-purple-50/40 p-3">
                    <div className="grid gap-2 sm:grid-cols-2">
                      <label className="block text-xs font-bold text-slate-700">24/7 Emergency Phone
                        <input className={inputCls} maxLength={40} value={form.emergencyPhone ?? ''} onChange={(e) => setForm({ ...form, emergencyPhone: e.target.value })} />
                      </label>
                      <label className="block text-xs font-bold text-slate-700">OPD / Appointment Hours
                        <input className={inputCls} maxLength={160} value={form.appointmentHours ?? ''} onChange={(e) => setForm({ ...form, appointmentHours: e.target.value })} />
                      </label>
                    </div>
                    <fieldset className="space-y-2">
                      <legend className="text-xs font-bold text-slate-700">Doctors &amp; Specialists</legend>
                      {(form.doctors ?? []).map((doc, idx) => (
                        <div key={idx} className="grid grid-cols-1 gap-2 sm:grid-cols-[1fr_1fr_1fr_auto]">
                          <input className={inputCls} placeholder="Doctor name" value={doc.name} onChange={(e) => setForm({ ...form, doctors: (form.doctors ?? []).map((d, i) => (i === idx ? { ...d, name: e.target.value } : d)) })} />
                          <input className={inputCls} placeholder="Specialty" value={doc.specialty} onChange={(e) => setForm({ ...form, doctors: (form.doctors ?? []).map((d, i) => (i === idx ? { ...d, specialty: e.target.value } : d)) })} />
                          <input className={inputCls} placeholder="Qualification" value={doc.qualification} onChange={(e) => setForm({ ...form, doctors: (form.doctors ?? []).map((d, i) => (i === idx ? { ...d, qualification: e.target.value } : d)) })} />
                          <button type="button" onClick={() => setForm({ ...form, doctors: (form.doctors ?? []).filter((_, i) => i !== idx) })} className="mt-1 rounded-lg border border-slate-300 px-2 text-rose-700"><Trash2 className="h-4 w-4" /></button>
                        </div>
                      ))}
                      {(form.doctors ?? []).length < 30 && (
                        <button type="button" onClick={() => setForm({ ...form, doctors: [...(form.doctors ?? []), { name: '', specialty: '', qualification: '' }] })} className="inline-flex items-center gap-1 text-xs font-bold text-brand-700">
                          <Plus className="h-3.5 w-3.5" /> Add Doctor
                        </button>
                      )}
                    </fieldset>
                  </div>
                )}
                <label className="block text-xs font-bold text-slate-700">Facilities (comma-separated)
                  <input className={inputCls} value={facilitiesText} onChange={(e) => setFacilitiesText(e.target.value)} placeholder="Smart Classrooms, Library, Computer Lab, Sports Complex" />
                </label>
                <fieldset className="space-y-2">
                  <legend className="text-xs font-bold text-slate-700">Courses / Programs</legend>
                  {form.courses.map((course, idx) => (
                    <div key={idx} className="grid grid-cols-1 gap-2 sm:grid-cols-[1fr_1.4fr_auto]">
                      <input className={inputCls} placeholder="Course / Program title" value={course.title} onChange={(e) => setForm({ ...form, courses: form.courses.map((c, i) => (i === idx ? { ...c, title: e.target.value } : c)) })} />
                      <input className={inputCls} placeholder="Details / eligibility" value={course.detail} onChange={(e) => setForm({ ...form, courses: form.courses.map((c, i) => (i === idx ? { ...c, detail: e.target.value } : c)) })} />
                      <button type="button" onClick={() => setForm({ ...form, courses: form.courses.filter((_, i) => i !== idx) })} className="mt-1 rounded-lg border border-slate-300 px-2 text-rose-700"><Trash2 className="h-4 w-4" /></button>
                    </div>
                  ))}
                  {form.courses.length < 30 && (
                    <button type="button" onClick={() => setForm({ ...form, courses: [...form.courses, { title: '', detail: '' }] })} className="inline-flex items-center gap-1 text-xs font-bold text-brand-700">
                      <Plus className="h-3.5 w-3.5" /> Add Course / Program
                    </button>
                  )}
                </fieldset>
              </div>
            </Panel>
          )}

          {section === 'contact' && (
            <Panel title="Contact Details, WhatsApp, Newsletter & Footer">
              <div className="space-y-3">
                <div className="grid gap-3 sm:grid-cols-3">
                  <label className="block text-xs font-bold text-slate-700">Contact Email
                    <input className={inputCls} type="email" maxLength={254} value={form.contactEmail} onChange={(e) => setForm({ ...form, contactEmail: e.target.value })} />
                  </label>
                  <label className="block text-xs font-bold text-slate-700">Contact Phone
                    <input className={inputCls} maxLength={40} value={form.contactPhone} onChange={(e) => setForm({ ...form, contactPhone: e.target.value })} />
                  </label>
                  <label className="block text-xs font-bold text-slate-700">WhatsApp Number (with country code)
                    <input className={inputCls} maxLength={30} value={form.whatsappNumber ?? ''} onChange={(e) => setForm({ ...form, whatsappNumber: e.target.value })} placeholder="+91 9876543210" />
                  </label>
                </div>
                <label className="block text-xs font-bold text-slate-700">Address
                  <textarea className={inputCls} rows={2} maxLength={500} value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} />
                </label>
                <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50/70 p-3">
                  <label className="flex items-center gap-2 text-xs font-extrabold text-slate-800">
                    <input type="checkbox" checked={newsletter.enabled} onChange={(e) => setForm({ ...form, newsletter: { ...newsletter, enabled: e.target.checked } })} />
                    Show Newsletter Subscription Bar
                  </label>
                  <input className={inputCls} placeholder="Newsletter Heading" value={newsletter.heading} onChange={(e) => setForm({ ...form, newsletter: { ...newsletter, heading: e.target.value } })} />
                  <input className={inputCls} placeholder="Newsletter Description" value={newsletter.description} onChange={(e) => setForm({ ...form, newsletter: { ...newsletter, description: e.target.value } })} />
                </div>
                <label className="block text-xs font-bold text-slate-700">Footer Note
                  <input className={inputCls} maxLength={400} value={form.footerText} onChange={(e) => setForm({ ...form, footerText: e.target.value })} placeholder="e.g. Registered Non-Profit · Office Hours 10 AM – 6 PM" />
                </label>
              </div>
            </Panel>
          )}
        </div>
      </div>

      {/* Save / Publish Footer Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
        <p className="text-xs text-slate-600">
          {isSuperAdmin
            ? 'Super Admin edit mode: Save & Publish Live updates the public website immediately, or Save Draft Only to hold changes.'
            : builder?.publishStatus === 'published'
              ? 'Live self-service mode: Your changes publish live immediately (no Super Admin approval needed). Logo, Name & Registration Number remain locked.'
              : 'Initial setup mode: Save draft or submit for first-time publish approval. Once live, all future edits publish immediately.'}
        </p>
        <div className="flex flex-wrap gap-2">
          {isSuperAdmin ? (
            <>
              <button
                type="button"
                disabled={saving !== null}
                onClick={() => void saveContent({ publishNow: false })}
                className="rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-bold text-slate-800 hover:bg-slate-50 disabled:opacity-50"
              >
                {saving === 'draft' ? 'Saving Draft…' : 'Save Draft Only'}
              </button>
              <button
                type="submit"
                disabled={saving !== null}
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 px-5 py-2.5 text-sm font-extrabold text-white shadow-sm hover:bg-emerald-600 disabled:opacity-50"
              >
                <Globe className="h-4 w-4" />
                {saving === 'publish' ? 'Publishing Live…' : 'Save & Publish Live'}
              </button>
            </>
          ) : builder?.publishStatus === 'published' ? (
            <button
              type="submit"
              disabled={saving !== null}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 px-5 py-2.5 text-sm font-extrabold text-white shadow-sm hover:bg-emerald-600 disabled:opacity-50"
            >
              <Globe className="h-4 w-4" />
              {saving !== null ? 'Publishing Live…' : 'Save & Publish Live'}
            </button>
          ) : (
            <>
              <button
                type="submit"
                disabled={saving !== null}
                className="rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-bold text-slate-800 hover:bg-slate-50 disabled:opacity-50"
              >
                {saving === 'draft' ? 'Saving Draft…' : 'Save Website Draft'}
              </button>
              <button
                type="button"
                disabled={saving !== null}
                onClick={() => void saveContent({ submitForApproval: true })}
                className="inline-flex items-center gap-1.5 rounded-xl bg-brand-700 px-5 py-2.5 text-sm font-extrabold text-white shadow-sm hover:bg-brand-600 disabled:opacity-50"
              >
                <Send className="h-4 w-4" />
                {saving === 'submit' ? 'Submitting…' : 'Save & Submit for Admin Approval'}
              </button>
              {onOpenPublishRequest && (
                <button
                  type="button"
                  onClick={onOpenPublishRequest}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-brand-200 bg-brand-50 px-3.5 py-2.5 text-sm font-bold text-brand-800 hover:bg-brand-100"
                >
                  Publish Status
                </button>
              )}
            </>
          )}
        </div>
      </div>
    </form>
  );
};
