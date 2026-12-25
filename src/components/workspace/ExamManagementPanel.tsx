// Institute Workspace: examinations prepared by the Institute (GET /api/center/exams, the Create Examination
// wizard for creating and editing drafts, POST /api/center/exams/:id/transition, and personal website
// visibility permission PATCH /api/center/exams/:id/website-visibility).
import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft, Check, ClipboardList, Copy, ExternalLink, Eye, FileText, Globe, GlobeLock, ShieldCheck,
} from 'lucide-react';
import { ApiError, apiRequest } from '../../api';
import { EXAM_MODE_INFO, EXAM_TYPE_INFO, formFieldCounts } from '../../utils/examConfig';
import { draftFromExam, type ExamForEdit } from '../../utils/examWizard';
import {
  examStatusLabel, formatPaise, instituteExamActions, isInstituteEditableExam, type InstituteExamAction,
} from '../../utils/workspaceExams';
import { CreateExamWizard } from './CreateExamWizard';
import { ApplicantFormPreview } from './examWizard/ApplicantFormPreview';
import { NoticePreview } from './examWizard/StepPreview';
import { sendWorkspaceWrite, useWorkspaceResource } from './useWorkspaceResource';

interface ExamRow {
  id: string; exam_code: string; title: string; category: string; mode: string; lifecycle_status: string;
  app_open_date: string; app_close_date: string; exam_date: string; fee_paise: number | string; application_count: number;
  status_reason?: string; exam_config_json?: unknown; show_on_personal_website?: boolean;
}
interface WebsiteSummary {
  slug: string | null;
  requestedSlug: string | null;
  status: string;
  publishStatus: string;
}
interface ExamsResponse {
  exams: ExamRow[];
  summary: { total: number; registration_open: number; scheduled_live: number; closed_archived: number };
  website?: WebsiteSummary | null;
}

interface ExamDetailResponse {
  exam: ExamForEdit & { fee_paise?: string | number; show_on_personal_website?: boolean };
}

const inputClass = 'w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-100';
const dateOnly = (value: unknown) => (typeof value === 'string' ? value.slice(0, 10) : '—');
const errorText = (error: unknown) => (error instanceof ApiError || error instanceof Error ? error.message : 'The request could not be completed.');
const PUBLISHED_STATES = new Set(['published', 'registration_open', 'closed']);

/** The exact examination type and mode chosen in the wizard, when the examination has a configuration. */
function configLabels(config: unknown): { type: string; mode: string } | null {
  if (!config || typeof config !== 'object' || !('basics' in config)) return null;
  const basics = (config as { basics?: { examType?: string; mode?: string } }).basics;
  const type = basics?.examType && basics.examType in EXAM_TYPE_INFO ? EXAM_TYPE_INFO[basics.examType as keyof typeof EXAM_TYPE_INFO].label : null;
  const mode = basics?.mode && basics.mode in EXAM_MODE_INFO ? EXAM_MODE_INFO[basics.mode as keyof typeof EXAM_MODE_INFO].label : null;
  return type && mode ? { type, mode } : null;
}

function isAllowedOnWebsite(exam: { show_on_personal_website?: boolean; exam_config_json?: unknown }): boolean {
  if (typeof exam.show_on_personal_website === 'boolean') return exam.show_on_personal_website;
  if (exam.exam_config_json && typeof exam.exam_config_json === 'object' && 'showOnPersonalWebsite' in exam.exam_config_json) {
    const val = (exam.exam_config_json as { showOnPersonalWebsite?: unknown }).showOnPersonalWebsite;
    if (typeof val === 'boolean') return val;
  }
  return true;
}

function buildPublicSiteUrl(slug: string): string {
  const host = typeof window !== 'undefined' ? window.location.hostname : '';
  const encoded = encodeURIComponent(slug);
  if (host === 'institution.eltnoy.com' || host.endsWith('.eltnoy.com') || host === 'eltnoy.com') {
    return ['https://eltnoy.com/i/', encoded].join('');
  }
  return ['/i/', encoded].join('');
}

/**
 * `startWizard` opens the same Create Examination wizard straight away (the sidebar "Create Examination" entry);
 * `onWizardExit` then decides where closing it leads, with the save message when the wizard closed after saving.
 * Without them (Exam Management) the wizard opens from the button and closes back to the list, as before.
 */
export const ExamManagementPanel: React.FC<{ startWizard?: boolean; onWizardExit?: (message?: string) => void; onWizardOpenChange?: (open: boolean) => void }> = ({ startWizard = false, onWizardExit, onWizardOpenChange }) => {
  const { state, reload } = useWorkspaceResource<ExamsResponse>('/api/center/exams');
  // The Create Examination wizard: null = closed; 'new' = a new examination; otherwise the exam id being edited.
  const [wizard, setWizard] = useState<null | 'new' | string>(startWizard ? 'new' : null);
  useEffect(() => { onWizardOpenChange?.(wizard !== null); }, [wizard, onWizardOpenChange]);
  const [notice, setNotice] = useState<string | null>(null);
  const [pending, setPending] = useState<{ exam: ExamRow; action: InstituteExamAction; reason: string } | null>(null);
  const [acting, setActing] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  // Personal website visibility toggle state per exam
  const [togglingId, setTogglingId] = useState<string | null>(null);
  const [visibilityError, setVisibilityError] = useState<string | null>(null);

  // Exam Form Details drawer/view state
  const [detailExamId, setDetailExamId] = useState<string | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState<string | null>(null);
  const [detailData, setDetailData] = useState<(ExamForEdit & { fee_paise?: string | number; show_on_personal_website?: boolean }) | null>(null);
  const [detailTab, setDetailTab] = useState<'summary' | 'notice' | 'form'>('summary');
  const [copiedUrl, setCopiedUrl] = useState(false);

  const openExamDetails = async (examId: string) => {
    setDetailExamId(examId);
    setDetailTab('summary');
    setDetailLoading(true);
    setDetailError(null);
    setDetailData(null);
    setCopiedUrl(false);
    try {
      const result = await apiRequest<ExamDetailResponse>(`/api/center/exams/${encodeURIComponent(examId)}`);
      setDetailData(result.exam);
    } catch (error) {
      setDetailError(errorText(error));
    } finally {
      setDetailLoading(false);
    }
  };

  const toggleWebsiteVisibility = async (examId: string, examCode: string, nextValue: boolean) => {
    setTogglingId(examId);
    setVisibilityError(null);
    setNotice(null);
    try {
      await sendWorkspaceWrite<{ showOnPersonalWebsite: boolean }>(
        `/api/center/exams/${encodeURIComponent(examId)}/website-visibility`,
        'PATCH',
        { showOnPersonalWebsite: nextValue },
      );
      setNotice(
        nextValue
          ? `${examCode}: Personal website display permission enabled.`
          : `${examCode}: Hidden from your personal website (ELTNOY portal status unchanged).`,
      );
      if (detailData && detailData.id === examId) {
        setDetailData({ ...detailData, show_on_personal_website: nextValue });
      }
      reload();
    } catch (error) {
      setVisibilityError(errorText(error));
    } finally {
      setTogglingId(null);
    }
  };

  const runAction = async () => {
    if (!pending) return;
    setActing(true);
    setActionError(null);
    setNotice(null);
    try {
      const result = await sendWorkspaceWrite<{ exam: ExamRow }>(`/api/center/exams/${encodeURIComponent(pending.exam.id)}/transition`, 'POST', {
        status: pending.action.to, reason: pending.reason.trim(),
      });
      setNotice(`${result.exam.exam_code}: ${examStatusLabel(result.exam.lifecycle_status)}.`);
      setPending(null);
      reload();
    } catch (error) {
      setActionError(errorText(error));
    } finally {
      setActing(false);
    }
  };

  const detailDraft = useMemo(() => (detailData ? draftFromExam(detailData) : null), [detailData]);

  if (wizard !== null) {
    return (
      <CreateExamWizard
        key={wizard}
        examId={wizard === 'new' ? null : wizard}
        onClose={() => { if (onWizardExit) { onWizardExit(); return; } setWizard(null); reload(); }}
        onSaved={(message, closed) => {
          if (closed && onWizardExit) { onWizardExit(message); return; }
          setNotice(message);
          if (closed) { setWizard(null); reload(); }
        }}
      />
    );
  }

  const website = state.status === 'success' ? state.data.website ?? null : null;
  const activeSlug = website?.status === 'active' && website.slug ? website.slug : null;
  const activeSiteUrl = activeSlug ? buildPublicSiteUrl(activeSlug) : null;

  // Full Exam Form Details & Personal Website Permission view
  if (detailExamId) {
    const listRow = state.status === 'success' ? state.data.exams.find((item) => item.id === detailExamId) : undefined;
    const allowedOnSite = detailData ? isAllowedOnWebsite(detailData) : listRow ? isAllowedOnWebsite(listRow) : true;
    const lifecycle = detailData?.lifecycle_status ?? listRow?.lifecycle_status ?? '';
    const isPublishedOnPortal = PUBLISHED_STATES.has(lifecycle);
    const isLiveOnPersonalWebsite = isPublishedOnPortal && allowedOnSite && Boolean(activeSlug);
    const fieldCounts = detailDraft ? formFieldCounts(detailDraft.config) : null;

    const copySiteUrl = async () => {
      if (!activeSiteUrl) return;
      try {
        await navigator.clipboard.writeText(activeSiteUrl);
        setCopiedUrl(true);
        setTimeout(() => setCopiedUrl(false), 2000);
      } catch {
        // Ignore clipboard denial.
      }
    };

    return (
      <section className="space-y-5 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6" aria-label="Examination form details">
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-4">
          <div className="min-w-0">
            <button
              type="button"
              onClick={() => { setDetailExamId(null); setDetailData(null); setDetailError(null); }}
              className="inline-flex items-center gap-1.5 text-xs font-bold text-brand-700 hover:text-brand-800"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              Back to Examinations
            </button>
            <h2 className="mt-2 text-lg font-extrabold text-eltnoy-navy-800">
              {detailData?.title ?? listRow?.title ?? 'Examination Form Details'}
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              {detailData?.exam_code ?? listRow?.exam_code ?? '—'}
              {' · '}
              {configLabels(detailData?.exam_config_json ?? listRow?.exam_config_json)?.type ?? detailData?.category ?? listRow?.category ?? 'Examination'}
              {' · '}
              {configLabels(detailData?.exam_config_json ?? listRow?.exam_config_json)?.mode ?? detailData?.mode ?? listRow?.mode ?? '—'}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-bold text-slate-700">
              {lifecycle ? examStatusLabel(lifecycle) : 'Loading…'}
            </span>
            {detailData && isInstituteEditableExam(detailData.lifecycle_status) && (
              <button
                type="button"
                onClick={() => { setDetailExamId(null); setWizard(detailData.id); }}
                className="rounded-lg bg-brand-700 px-3 py-1.5 text-xs font-bold text-white hover:bg-brand-600"
              >
                Edit exam form
              </button>
            )}
          </div>
        </div>

        {notice && <p role="status" className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-900">{notice}</p>}
        {visibilityError && <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">{visibilityError}</p>}

        {/* Dual-Channel Publishing & Personal Website Permission Card */}
        <div className="rounded-2xl border border-brand-200 bg-gradient-to-br from-brand-50/60 via-white to-slate-50 p-4 sm:p-5">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <Globe className="h-4 w-4 text-brand-700" aria-hidden="true" />
                <h3 className="text-sm font-extrabold text-eltnoy-navy-800">
                  Personal Website &amp; Publishing Permission
                </h3>
              </div>
              <p className="mt-1 text-xs text-slate-600">
                Control whether this examination form is displayed on your institute&apos;s personal website in addition to the ELTNOY portal.
              </p>
            </div>

            <button
              type="button"
              disabled={togglingId === detailExamId}
              onClick={() => void toggleWebsiteVisibility(detailExamId, detailData?.exam_code ?? listRow?.exam_code ?? 'Exam', !allowedOnSite)}
              className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold shadow-sm transition disabled:opacity-50 ${
                allowedOnSite
                  ? 'border border-emerald-300 bg-emerald-600 text-white hover:bg-emerald-700'
                  : 'border border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
              }`}
              aria-pressed={allowedOnSite}
            >
              {allowedOnSite ? <Globe className="h-3.5 w-3.5" aria-hidden="true" /> : <GlobeLock className="h-3.5 w-3.5" aria-hidden="true" />}
              {togglingId === detailExamId
                ? 'Updating…'
                : allowedOnSite
                  ? 'Allowed on Personal Website (Turn Off)'
                  : 'Hidden from Personal Website (Allow)'}
            </button>
          </div>

          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            <div className="rounded-xl border border-slate-200 bg-white p-3">
              <div className="flex items-center gap-2 text-xs font-bold text-slate-500">
                <ShieldCheck className="h-3.5 w-3.5 text-brand-700" aria-hidden="true" />
                Channel 1 · ELTNOY Portal
              </div>
              <p className="mt-1 text-sm font-bold text-slate-900">
                {lifecycle ? examStatusLabel(lifecycle) : '—'}
              </p>
              <p className="mt-0.5 text-xs text-slate-500">
                {isPublishedOnPortal
                  ? 'Approved and published by ELTNOY Super Admin.'
                  : 'Waiting for ELTNOY approval before public display.'}
              </p>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-3">
              <div className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-2 text-xs font-bold text-slate-500">
                  {allowedOnSite ? <Globe className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" /> : <GlobeLock className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />}
                  Channel 2 · Institute Personal Website
                </span>
                <span className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${
                  isLiveOnPersonalWebsite
                    ? 'bg-emerald-100 text-emerald-800'
                    : allowedOnSite
                      ? 'bg-amber-100 text-amber-800'
                      : 'bg-slate-100 text-slate-600'
                }`}>
                  {isLiveOnPersonalWebsite
                    ? 'Live on Personal Website'
                    : allowedOnSite
                      ? 'Permission Allowed'
                      : 'Hidden by Organisation'}
                </span>
              </div>

              {activeSiteUrl ? (
                <div className="mt-1.5 flex flex-wrap items-center gap-2">
                  <code className="truncate rounded bg-slate-100 px-2 py-0.5 text-xs text-slate-700">{activeSiteUrl}</code>
                  <a
                    href={activeSiteUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-xs font-bold text-brand-700 hover:underline"
                  >
                    Open <ExternalLink className="h-3 w-3" aria-hidden="true" />
                  </a>
                  <button
                    type="button"
                    onClick={() => void copySiteUrl()}
                    className="inline-flex items-center gap-1 text-xs font-bold text-slate-600 hover:text-slate-900"
                  >
                    {copiedUrl ? <Check className="h-3 w-3 text-emerald-600" aria-hidden="true" /> : <Copy className="h-3 w-3" aria-hidden="true" />}
                    {copiedUrl ? 'Copied' : 'Copy'}
                  </button>
                </div>
              ) : (
                <p className="mt-1 text-xs text-slate-500">
                  {website?.requestedSlug || website?.slug
                    ? `Personal website (/i/${website.slug ?? website.requestedSlug}) status: ${website.status.replace(/_/g, ' ')}. Once live, allowed exams appear automatically.`
                    : 'Set up and publish your site under “My Website” to show allowed exam forms on your personal website.'}
                </p>
              )}
            </div>
          </div>
        </div>

        {detailLoading && <p role="status" className="rounded-xl bg-slate-50 p-5 text-sm text-slate-600">Loading examination form details…</p>}
        {detailError && (
          <div role="alert" className="rounded-xl bg-rose-50 p-4 text-sm text-rose-800">
            Could not load full exam details: {detailError}
            <button type="button" onClick={() => void openExamDetails(detailExamId)} className="ml-3 font-bold underline">Try again</button>
          </div>
        )}

        {detailData && detailDraft && (
          <>
            <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-3" role="tablist" aria-label="Exam form detail views">
              {[
                { key: 'summary' as const, label: 'Exam & Form Summary', icon: ClipboardList },
                { key: 'notice' as const, label: 'Examination Notice', icon: FileText },
                { key: 'form' as const, label: 'Applicant Form Details', icon: Eye },
              ].map(({ key, label, icon: Icon }) => (
                <button
                  key={key}
                  type="button"
                  role="tab"
                  aria-selected={detailTab === key}
                  onClick={() => setDetailTab(key)}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-bold transition ${
                    detailTab === key
                      ? 'bg-eltnoy-navy-800 text-white shadow-sm'
                      : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                  {label}
                </button>
              ))}
            </div>

            {detailTab === 'summary' && (
              <div className="grid gap-4 lg:grid-cols-2">
                <div className="rounded-xl border border-slate-200 p-4">
                  <h4 className="text-sm font-extrabold text-eltnoy-navy-800">Examination Information</h4>
                  <dl className="mt-3 divide-y divide-slate-100 text-sm">
                    <div className="flex justify-between gap-3 py-2"><dt className="text-slate-500">Exam Code</dt><dd className="font-bold text-slate-900">{detailData.exam_code}</dd></div>
                    <div className="flex justify-between gap-3 py-2"><dt className="text-slate-500">Academic Year</dt><dd className="font-semibold text-slate-900">{detailData.academic_year || '—'}</dd></div>
                    <div className="flex justify-between gap-3 py-2"><dt className="text-slate-500">Application Dates</dt><dd className="font-semibold text-slate-900">{dateOnly(detailData.app_open_date)} to {dateOnly(detailData.app_close_date)}</dd></div>
                    <div className="flex justify-between gap-3 py-2"><dt className="text-slate-500">Exam Date &amp; Time</dt><dd className="font-semibold text-slate-900">{dateOnly(detailData.exam_date)} · {detailData.exam_time || '10:00'} ({detailData.duration_minutes} min)</dd></div>
                    <div className="flex justify-between gap-3 py-2"><dt className="text-slate-500">Base Fee</dt><dd className="font-semibold text-slate-900">{formatPaise(detailData.fee_paise ?? listRow?.fee_paise ?? 0)}</dd></div>
                    <div className="flex justify-between gap-3 py-2"><dt className="text-slate-500">Applications Received</dt><dd className="font-semibold text-slate-900">{listRow?.application_count ?? 0}</dd></div>
                  </dl>
                </div>

                <div className="rounded-xl border border-slate-200 p-4">
                  <h4 className="text-sm font-extrabold text-eltnoy-navy-800">Form Configuration &amp; Eligibility</h4>
                  <dl className="mt-3 divide-y divide-slate-100 text-sm">
                    <div className="flex justify-between gap-3 py-2">
                      <dt className="text-slate-500">Enabled Form Sections</dt>
                      <dd className="font-semibold text-slate-900">{detailDraft.config.form.sections.filter((s) => s.enabled).length}</dd>
                    </div>
                    <div className="flex justify-between gap-3 py-2">
                      <dt className="text-slate-500">Applicant Fields</dt>
                      <dd className="font-semibold text-slate-900">{fieldCounts ? `${fieldCounts.enabled} fields (${fieldCounts.required} required)` : '—'}</dd>
                    </div>
                    <div className="flex justify-between gap-3 py-2">
                      <dt className="text-slate-500">Required Documents</dt>
                      <dd className="font-semibold text-slate-900">{detailDraft.config.documents.length}</dd>
                    </div>
                    <div className="py-2">
                      <dt className="text-slate-500">Eligibility</dt>
                      <dd className="mt-1 font-medium text-slate-800">{detailData.eligibility || '—'}</dd>
                    </div>
                    {detailData.instructions && (
                      <div className="py-2">
                        <dt className="text-slate-500">Instructions</dt>
                        <dd className="mt-1 whitespace-pre-line text-xs text-slate-700">{detailData.instructions}</dd>
                      </div>
                    )}
                  </dl>
                </div>
              </div>
            )}

            {detailTab === 'notice' && <NoticePreview draft={detailDraft} />}
            {detailTab === 'form' && <ApplicantFormPreview config={detailDraft.config} title={detailDraft.title} />}
          </>
        )}
      </section>
    );
  }

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6" aria-labelledby="workspace-exams-heading">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 id="workspace-exams-heading" className="text-lg font-extrabold text-eltnoy-navy-800">Examinations</h2>
          <p className="mt-1 text-sm text-slate-600">Prepare an examination, admission or recruitment notice and configure its application form, then submit it for review. ELTNOY approves and publishes it; you can inspect form details and manage personal website display permission for each exam here.</p>
        </div>
        <button type="button" onClick={() => { setNotice(null); setWizard('new'); }} className="rounded-lg bg-brand-700 px-4 py-2.5 text-sm font-bold text-white hover:bg-brand-600">
          Create examination
        </button>
      </div>

      {notice && <p role="status" className="mt-4 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-900">{notice}</p>}
      {visibilityError && <p role="alert" className="mt-4 rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">{visibilityError}</p>}

      {pending && (
        <div role="dialog" aria-label="Confirm examination action" className="mt-5 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm">
          <p className="font-semibold text-amber-900">{pending.action.label}: {pending.exam.exam_code}</p>
          {pending.action.needsReason && (
            <label className="mt-2 block text-xs font-semibold text-amber-900">Reason (at least 5 characters)
              <input className={inputClass} value={pending.reason} onChange={(event) => setPending({ ...pending, reason: event.target.value })} maxLength={500} />
            </label>
          )}
          {actionError && <p role="alert" className="mt-2 text-rose-800">{actionError}</p>}
          <div className="mt-3 flex gap-2">
            <button type="button" disabled={acting || (pending.action.needsReason && pending.reason.trim().length < 5)} onClick={() => void runAction()} className="rounded-lg bg-eltnoy-navy-800 px-3 py-1.5 text-xs font-bold text-white disabled:opacity-50">{acting ? 'Working…' : 'Confirm'}</button>
            <button type="button" onClick={() => { setPending(null); setActionError(null); }} className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-slate-700">Cancel</button>
          </div>
        </div>
      )}

      {state.status === 'loading' && <p role="status" className="mt-5 rounded-xl bg-slate-50 p-5 text-sm text-slate-600">Loading examinations…</p>}
      {state.status === 'error' && (
        <div role="alert" className="mt-5 rounded-xl bg-rose-50 p-5 text-sm text-rose-800">
          Examinations could not be loaded: {state.message}
          <button type="button" onClick={reload} className="ml-3 font-bold underline">Try again</button>
        </div>
      )}
      {state.status === 'success' && (
        <>
          <dl className="mt-5 grid gap-3 sm:grid-cols-4">
            {[
              ['Total', state.data.summary.total], ['Approved or published', state.data.summary.scheduled_live],
              ['Registration open', state.data.summary.registration_open], ['Closed or archived', state.data.summary.closed_archived],
            ].map(([label, value]) => (
              <div key={String(label)} className="rounded-xl border border-slate-200 p-3"><dt className="text-xs font-semibold text-slate-500">{label}</dt><dd className="mt-1 text-xl font-black text-eltnoy-navy-800">{value}</dd></div>
            ))}
          </dl>
          {state.data.exams.length === 0 ? (
            <p className="mt-5 rounded-xl border border-dashed border-slate-300 bg-slate-50 p-6 text-sm text-slate-600">No examinations yet. Use “Create examination” to prepare one.</p>
          ) : (
            <div className="mt-5 overflow-x-auto">
              <table className="w-full min-w-[900px] text-left text-sm">
                <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                  <tr>
                    <th className="p-3">Exam</th>
                    <th className="p-3">Dates</th>
                    <th className="p-3">Fee</th>
                    <th className="p-3">Applications</th>
                    <th className="p-3">ELTNOY Status</th>
                    <th className="p-3">Personal Website</th>
                    <th className="p-3">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {state.data.exams.map((exam) => {
                    const allowed = isAllowedOnWebsite(exam);
                    const published = PUBLISHED_STATES.has(exam.lifecycle_status);
                    return (
                      <tr key={exam.id} className="hover:bg-slate-50/60">
                        <td className="p-3">
                          <p className="font-bold text-slate-900">{exam.title}</p>
                          <p className="text-xs text-slate-500">{exam.exam_code} · {configLabels(exam.exam_config_json)?.type ?? exam.category} · {configLabels(exam.exam_config_json)?.mode ?? exam.mode}</p>
                        </td>
                        <td className="p-3 text-xs text-slate-600">Applications {dateOnly(exam.app_open_date)} to {dateOnly(exam.app_close_date)}<br />Exam {dateOnly(exam.exam_date)}</td>
                        <td className="p-3 text-slate-700">{formatPaise(exam.fee_paise)}</td>
                        <td className="p-3 text-slate-700">{exam.application_count}</td>
                        <td className="p-3">
                          <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-bold text-slate-700">{examStatusLabel(exam.lifecycle_status)}</span>
                          {exam.status_reason ? <p className="mt-1 text-xs text-slate-500">{exam.status_reason}</p> : null}
                        </td>
                        <td className="p-3">
                          <button
                            type="button"
                            disabled={togglingId === exam.id}
                            onClick={() => void toggleWebsiteVisibility(exam.id, exam.exam_code, !allowed)}
                            className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-bold transition disabled:opacity-50 ${
                              allowed
                                ? 'border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                                : 'border-slate-200 bg-slate-100 text-slate-600 hover:bg-slate-200'
                            }`}
                            title={allowed ? 'Click to hide this exam from your personal website' : 'Click to allow this exam on your personal website'}
                          >
                            {allowed ? <Globe className="h-3 w-3" aria-hidden="true" /> : <GlobeLock className="h-3 w-3" aria-hidden="true" />}
                            {togglingId === exam.id ? 'Saving…' : allowed ? 'Allowed' : 'Hidden'}
                          </button>
                          <p className="mt-1 text-[11px] text-slate-500">
                            {!allowed
                              ? 'Not shown on personal site'
                              : published && activeSlug
                                ? 'Live on your website'
                                : published
                                  ? 'Ready (activate My Website)'
                                  : 'Shows after ELTNOY publishes'}
                          </p>
                        </td>
                        <td className="p-3">
                          <div className="flex flex-wrap gap-1.5">
                            <button
                              type="button"
                              onClick={() => void openExamDetails(exam.id)}
                              className="inline-flex items-center gap-1 rounded-md border border-brand-200 bg-brand-50 px-2.5 py-1 text-xs font-bold text-brand-800 hover:bg-brand-100"
                            >
                              <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                              Form details
                            </button>
                            {isInstituteEditableExam(exam.lifecycle_status) && (
                              <button type="button" onClick={() => { setNotice(null); setWizard(exam.id); }} className="rounded-md bg-brand-700 px-2.5 py-1 text-xs font-bold text-white hover:bg-brand-600">Edit</button>
                            )}
                            {instituteExamActions(exam.lifecycle_status).map((action) => (
                              <button key={action.to} type="button" onClick={() => { setPending({ exam, action, reason: '' }); setActionError(null); }} className="rounded-md border border-slate-300 px-2 py-1 text-xs font-bold text-slate-700 hover:bg-slate-50">{action.label}</button>
                            ))}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
    </section>
  );
};
