import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Briefcase,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Download,
  ExternalLink,
  Eye,
  FileCheck2,
  GraduationCap,
  IndianRupee,
  RefreshCw,
  Save,
  Search,
  ShieldCheck,
  Sparkles,
  X,
  XCircle,
} from 'lucide-react';
import { apiRequest } from '../../api';
import {
  DEFAULT_AI_PDF_FEE_INR,
  calculateLaunchServiceEstimate,
  resolveDepartmentLabel,
  resolveLaunchTitle,
  type DocumentCheckStatus,
  type LaunchApplicationRecord,
  type LaunchPortalRecord,
  type LaunchStatus,
} from '../../utils/launchPortal';

interface AdminLaunchRow {
  instituteId: string;
  instituteName: string;
  email: string;
  websiteUrl: string;
  applicationsCount?: number;
  item: LaunchPortalRecord;
}

interface AdminLaunchListResponse {
  items: AdminLaunchRow[];
  settings: {
    aiPdfFeeInr: number;
  };
}

const STATUS_BADGE: Record<LaunchStatus, { label: string; cls: string }> = {
  draft: { label: 'Draft', cls: 'bg-slate-100 text-slate-700 border-slate-200' },
  pending_approval: { label: 'Pending Approval', cls: 'bg-amber-50 text-amber-800 border-amber-200' },
  approved: { label: 'Approved', cls: 'bg-emerald-50 text-emerald-800 border-emerald-200' },
  changes_requested: { label: 'Changes Requested', cls: 'bg-orange-50 text-orange-800 border-orange-200' },
  rejected: { label: 'Rejected', cls: 'bg-rose-50 text-rose-800 border-rose-200' },
};

const DOC_CHECK_BADGE: Record<DocumentCheckStatus, { label: string; cls: string }> = {
  pending: { label: 'Pending Check', cls: 'bg-amber-50 text-amber-800 border-amber-200' },
  verified: { label: 'Verified (Cross-Checked)', cls: 'bg-emerald-50 text-emerald-800 border-emerald-200' },
  reupload_required: { label: 'Re-upload Required', cls: 'bg-rose-50 text-rose-800 border-rose-200' },
};

export const SuperAdminLaunchApprovalPanel: React.FC = () => {
  const [rows, setRows] = useState<AdminLaunchRow[]>([]);
  const [feeInput, setFeeInput] = useState<number>(DEFAULT_AI_PDF_FEE_INR);
  const [loading, setLoading] = useState<boolean>(true);
  const [savingFee, setSavingFee] = useState<boolean>(false);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<'all' | LaunchStatus>('all');
  const [search, setSearch] = useState<string>('');
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [remarksByKey, setRemarksByKey] = useState<Record<string, string>>({});
  const [downloadAccessByKey, setDownloadAccessByKey] = useState<Record<string, boolean>>({});
  const [feedback, setFeedback] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);
  const [uploadCheckRow, setUploadCheckRow] = useState<AdminLaunchRow | null>(null);
  const [uploadCheckApps, setUploadCheckApps] = useState<LaunchApplicationRecord[]>([]);
  const [uploadCheckLoading, setUploadCheckLoading] = useState<boolean>(false);
  const [uploadCheckError, setUploadCheckError] = useState<string | null>(null);
  const [uploadCheckSavingId, setUploadCheckSavingId] = useState<string | null>(null);
  const [uploadCheckRemarks, setUploadCheckRemarks] = useState<Record<string, string>>({});
  const [previewDoc, setPreviewDoc] = useState<{ label: string; name: string; dataUrl: string } | null>(null);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiRequest<AdminLaunchListResponse>('/api/admin/launch-portal/items');
      setRows(Array.isArray(res.items) ? res.items : []);
      if (res.settings && typeof res.settings.aiPdfFeeInr === 'number') {
        setFeeInput(res.settings.aiPdfFeeInr);
      }
    } catch (err) {
      setFeedback({
        tone: 'error',
        text: err instanceof Error ? err.message : 'Failed to load launch approval queue.',
      });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const counts = useMemo(() => {
    const map: Record<'all' | LaunchStatus, number> = {
      all: rows.length,
      draft: 0,
      pending_approval: 0,
      approved: 0,
      changes_requested: 0,
      rejected: 0,
    };
    rows.forEach((r) => {
      map[r.item.status] = (map[r.item.status] || 0) + 1;
    });
    return map;
  }, [rows]);

  const filteredRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rows.filter((row) => {
      if (statusFilter !== 'all' && row.item.status !== statusFilter) return false;
      if (!q) return true;
      const title = resolveLaunchTitle(row.item.data).toLowerCase();
      return (
        row.instituteName.toLowerCase().includes(q) ||
        row.email.toLowerCase().includes(q) ||
        row.item.referenceCode.toLowerCase().includes(q) ||
        title.includes(q)
      );
    });
  }, [rows, statusFilter, search]);

  const handleSaveFee = async () => {
    const clamped = Math.max(0, Math.min(50000, Math.round(Number(feeInput) || 0)));
    setSavingFee(true);
    setFeedback(null);
    try {
      const res = await apiRequest<{ settings: { aiPdfFeeInr: number } }>(
        '/api/admin/launch-portal/settings',
        {
          method: 'PUT',
          body: JSON.stringify({ aiPdfFeeInr: clamped }),
        },
      );
      setFeeInput(res.settings.aiPdfFeeInr);
      setFeedback({
        tone: 'success',
        text: `AI Official Notification PDF fee updated to ₹${res.settings.aiPdfFeeInr} across all organisations.`,
      });
    } catch (err) {
      setFeedback({
        tone: 'error',
        text: err instanceof Error ? err.message : 'Could not update AI PDF fee.',
      });
    } finally {
      setSavingFee(false);
    }
  };

  const handleGrantQuota = async (row: AdminLaunchRow, addForms: number) => {
    const key = `${row.instituteId}:${row.item.id}`;
    setBusyKey(key);
    setFeedback(null);
    try {
      await apiRequest(`/api/admin/launch-portal/${encodeURIComponent(row.instituteId)}/${encodeURIComponent(row.item.id)}/quota`, {
        method: 'POST',
        body: JSON.stringify({ addForms }),
      });
      setFeedback({ tone: 'success', text: `Granted +${addForms} extra form quota for ${row.item.referenceCode}.` });
      await loadAll();
    } catch (err) {
      setFeedback({ tone: 'error', text: err instanceof Error ? err.message : 'Failed to extend quota.' });
    } finally {
      setBusyKey(null);
    }
  };

  const openUploadCheckModal = async (row: AdminLaunchRow) => {
    setUploadCheckRow(row);
    setUploadCheckApps([]);
    setUploadCheckError(null);
    setUploadCheckLoading(true);
    try {
      const res = await apiRequest<{ item: LaunchPortalRecord; applications: LaunchApplicationRecord[] }>(
        `/api/admin/launch-portal/${encodeURIComponent(row.instituteId)}/${encodeURIComponent(row.item.id)}/applications`,
      );
      const apps = Array.isArray(res.applications) ? res.applications : [];
      setUploadCheckApps(apps);
      const nextRemarks: Record<string, string> = {};
      apps.forEach((a) => {
        nextRemarks[a.id] = a.documentCheckRemarks || '';
      });
      setUploadCheckRemarks(nextRemarks);
    } catch (err) {
      setUploadCheckError(err instanceof Error ? err.message : 'Could not load applications.');
    } finally {
      setUploadCheckLoading(false);
    }
  };

  const handleSaveUploadCheck = async (appId: string, status: DocumentCheckStatus) => {
    if (!uploadCheckRow) return;
    setUploadCheckSavingId(appId);
    setUploadCheckError(null);
    try {
      const remarks = (uploadCheckRemarks[appId] || '').trim();
      const res = await apiRequest<{ application: LaunchApplicationRecord }>(
        `/api/admin/launch-portal/${encodeURIComponent(uploadCheckRow.instituteId)}/${encodeURIComponent(uploadCheckRow.item.id)}/applications/${encodeURIComponent(appId)}/upload-check`,
        {
          method: 'PATCH',
          body: JSON.stringify({ status, remarks }),
        },
      );
      setUploadCheckApps((prev) => prev.map((a) => (a.id === appId ? res.application : a)));
    } catch (err) {
      setUploadCheckError(err instanceof Error ? err.message : 'Could not save upload check status.');
    } finally {
      setUploadCheckSavingId(null);
    }
  };

  const handleDecision = async (
    row: AdminLaunchRow,
    decision: 'approved' | 'changes_requested' | 'rejected',
  ) => {
    const rowKey = `${row.instituteId}:${row.item.id}`;
    const remarks = (remarksByKey[rowKey] ?? row.item.adminRemarks ?? '').trim();
    if (decision !== 'approved' && !remarks) {
      setFeedback({
        tone: 'error',
        text: 'Please enter remarks explaining the requested changes or rejection reason.',
      });
      return;
    }

    const allowPdfDownload =
      decision === 'approved'
        ? (downloadAccessByKey[rowKey] ?? row.item.allowPdfDownload ?? true)
        : false;

    setBusyKey(rowKey);
    setFeedback(null);
    try {
      await apiRequest<{ item: LaunchPortalRecord }>(
        `/api/admin/launch-portal/${encodeURIComponent(row.instituteId)}/${encodeURIComponent(row.item.id)}/decision`,
        {
          method: 'POST',
          body: JSON.stringify({ status: decision, remarks, allowPdfDownload }),
        },
      );
      setFeedback({
        tone: 'success',
        text: decision === 'approved'
          ? `${row.item.referenceCode} approved & email sent! PDF Download: ${allowPdfDownload ? 'Allowed' : 'Locked'}.`
          : `${row.item.referenceCode} marked as ${STATUS_BADGE[decision].label}.`,
      });
      await loadAll();
    } catch (err) {
      setFeedback({
        tone: 'error',
        text: err instanceof Error ? err.message : 'Could not record approval decision.',
      });
    } finally {
      setBusyKey(null);
    }
  };

  const handleToggleDownloadAccess = async (row: AdminLaunchRow, nextAllowed: boolean) => {
    const rowKey = `${row.instituteId}:${row.item.id}`;
    setBusyKey(rowKey);
    setFeedback(null);
    try {
      await apiRequest<{ item: LaunchPortalRecord }>(
        `/api/admin/launch-portal/${encodeURIComponent(row.instituteId)}/${encodeURIComponent(row.item.id)}/download-access`,
        {
          method: 'PATCH',
          body: JSON.stringify({ allowPdfDownload: nextAllowed }),
        },
      );
      setDownloadAccessByKey((prev) => ({ ...prev, [rowKey]: nextAllowed }));
      setFeedback({
        tone: 'success',
        text: `${row.item.referenceCode}: PDF download access ${nextAllowed ? 'ENABLED (Allowed)' : 'LOCKED (Disabled)'}.`,
      });
      await loadAll();
    } catch (err) {
      setFeedback({
        tone: 'error',
        text: err instanceof Error ? err.message : 'Could not update PDF download access.',
      });
    } finally {
      setBusyKey(null);
    }
  };

  return (
    <div className="space-y-5">
      {/* Header + AI PDF Pricing Control */}
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1.4fr)_minmax(300px,1fr)]">
        <div
          className="rounded-2xl p-5 text-white shadow-sm"
          style={{ background: 'linear-gradient(125deg, #0b2545 0%, #1d4ed8 100%)' }}
        >
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-2.5 py-0.5 text-[11px] font-black uppercase tracking-wider">
                <Sparkles className="h-3.5 w-3.5" />
                Super Admin Approval Desk
              </span>
              <h2 className="mt-2 text-lg font-black sm:text-xl">
                Scholarship &amp; Job Launch Approvals
              </h2>
              <p className="mt-1 text-xs text-blue-100">
                Review organisation-created Scholarship Exams &amp; Job Recruitments. Approving unlocks Post-Approval Test / Selection Columns for the organisation.
              </p>
            </div>
            <button
              type="button"
              onClick={() => void loadAll()}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-white/15 px-3 py-2 text-xs font-extrabold text-white hover:bg-white/25"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
              Refresh
            </button>
          </div>
        </div>

        {/* Global AI PDF Fee Control */}
        <div className="rounded-2xl border border-indigo-200 bg-white p-4 shadow-xs">
          <p className="flex items-center gap-1.5 text-xs font-black text-[#0b2545]">
            <IndianRupee className="h-4 w-4 text-indigo-600" />
            AI Official Notification PDF Pricing
          </p>
          <p className="mt-1 text-[11px] text-slate-500">
            Set the fee charged to organisations to unlock &amp; download AI-generated A4 Notification PDFs (set ₹0 for free).
          </p>
          <div className="mt-3 flex items-center gap-2">
            <div className="relative flex-1">
              <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-xs font-black text-slate-500">
                ₹
              </span>
              <input
                type="number"
                min={0}
                max={50000}
                value={feeInput}
                onChange={(e) => setFeeInput(Math.max(0, Number(e.target.value) || 0))}
                className="w-full rounded-xl border border-slate-300 py-2 pl-7 pr-3 text-sm font-black text-slate-900"
              />
            </div>
            <button
              type="button"
              disabled={savingFee}
              onClick={() => void handleSaveFee()}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-black text-white hover:bg-indigo-700 disabled:opacity-60"
            >
              <Save className="h-3.5 w-3.5" />
              {savingFee ? 'Saving…' : 'Save Fee'}
            </button>
          </div>
        </div>
      </div>

      {feedback && (
        <div
          role="status"
          className={`flex items-center gap-2 rounded-2xl border px-4 py-3 text-xs font-semibold ${
            feedback.tone === 'success'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
              : 'border-rose-200 bg-rose-50 text-rose-800'
          }`}
        >
          {feedback.tone === 'success' ? (
            <CheckCircle2 className="h-4 w-4 shrink-0" />
          ) : (
            <AlertCircle className="h-4 w-4 shrink-0" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}

      {/* Filter Tabs & Search */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-3.5 shadow-xs">
        <div className="flex flex-wrap gap-1.5">
          {(
            [
              { id: 'all', label: 'All' },
              { id: 'pending_approval', label: 'Pending' },
              { id: 'approved', label: 'Approved' },
              { id: 'changes_requested', label: 'Changes Requested' },
              { id: 'rejected', label: 'Rejected' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setStatusFilter(tab.id)}
              className={`cursor-pointer rounded-xl px-3 py-1.5 text-xs font-extrabold transition ${
                statusFilter === tab.id
                  ? 'bg-[#0b2545] text-white'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              {tab.label} ({counts[tab.id] || 0})
            </button>
          ))}
        </div>
        <div className="relative min-w-[220px] flex-1 sm:max-w-xs">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search organisation, title, ref code…"
            className="w-full rounded-xl border border-slate-300 py-1.5 pl-8 pr-3 text-xs font-medium text-slate-900"
          />
        </div>
      </div>

      {/* Queue List */}
      {loading ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-xs text-slate-500">
          Loading launch requests…
        </div>
      ) : filteredRows.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-xs text-slate-500">
          No launch requests match your current filter.
        </div>
      ) : (
        <div className="space-y-3.5">
          {filteredRows.map((row) => {
            const rowKey = `${row.instituteId}:${row.item.id}`;
            const isExpanded = expandedId === rowKey;
            const d = row.item.data;
            const badge = STATUS_BADGE[row.item.status];
            const remarkValue = remarksByKey[rowKey] ?? row.item.adminRemarks ?? '';
            const isBusy = busyKey === rowKey;

            return (
              <div key={rowKey} className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
                <div className="flex flex-wrap items-start justify-between gap-3 p-4">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-md bg-slate-100 px-2 py-0.5 font-mono text-[11px] font-black text-slate-800">
                        {row.item.referenceCode}
                      </span>
                      <span
                        className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-extrabold ${
                          row.item.kind === 'scholarship'
                            ? 'bg-violet-50 text-violet-700'
                            : 'bg-sky-50 text-sky-700'
                        }`}
                      >
                        {row.item.kind === 'scholarship' ? (
                          <GraduationCap className="h-3 w-3" />
                        ) : (
                          <Briefcase className="h-3 w-3" />
                        )}
                        {row.item.kind === 'scholarship' ? 'Scholarship Exam' : 'Job Recruitment'}
                      </span>
                      <span className={`rounded-full border px-2.5 py-0.5 text-[10px] font-extrabold ${badge.cls}`}>
                        {badge.label}
                      </span>
                      {row.item.pdfPayment?.unlocked && (
                        <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-extrabold text-emerald-700">
                          PDF Paid {row.item.pdfPayment.utrNumber ? `(${row.item.pdfPayment.utrNumber})` : ''}
                        </span>
                      )}
                      {(() => {
                        const est = calculateLaunchServiceEstimate(d.billing);
                        const used = row.applicationsCount || 0;
                        const locked = used >= est.formQuantity;
                        return (
                          <>
                            <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 text-[10px] font-extrabold text-indigo-800">
                              {est.modeLabel} · Used {used}/{est.formQuantity} · Est. ₹{est.grandTotalInr.toLocaleString('en-IN')} (incl. 18% GST)
                              {d.billing?.orderPaymentUtr ? ` · UTR: ${d.billing.orderPaymentUtr}` : ''}
                            </span>
                            {(locked || row.item.quotaRequest) && (
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => void handleGrantQuota(row, row.item.quotaRequest?.requestedExtraForms || 500)}
                                className="cursor-pointer rounded-full bg-rose-600 px-2.5 py-0.5 text-[10px] font-black text-white hover:bg-rose-700 disabled:opacity-60"
                              >
                                {row.item.quotaRequest
                                  ? `Approve +${row.item.quotaRequest.requestedExtraForms} Quota${row.item.quotaRequest.utrNumber ? ` (UTR: ${row.item.quotaRequest.utrNumber})` : ''}`
                                  : 'Quota Full — Unlock +500 Forms'}
                              </button>
                            )}
                          </>
                        );
                      })()}
                    </div>

                    <h3 className="mt-1.5 text-sm font-black text-[#0b2545]">
                      {resolveLaunchTitle(d)}
                    </h3>
                    <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600">
                      <span>
                        <strong>Organisation:</strong> {row.instituteName}
                      </span>
                      <span>
                        <strong>Fee:</strong>{' '}
                        {d.feeType === 'free' || d.applicationFeeInr <= 0 ? 'Free' : `₹${d.applicationFeeInr}`}
                      </span>
                      {row.websiteUrl && (
                        <a
                          href={row.websiteUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 font-bold text-blue-700 hover:underline"
                        >
                          Website <ExternalLink className="h-3 w-3" />
                        </a>
                      )}
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => setExpandedId(isExpanded ? null : rowKey)}
                    className="inline-flex cursor-pointer items-center gap-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-extrabold text-slate-700 hover:bg-slate-100"
                  >
                    {isExpanded ? 'Hide Details' : 'Inspect & Review'}
                    {isExpanded ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
                  </button>
                </div>

                {isExpanded && (
                  <div className="space-y-4 border-t border-slate-100 bg-slate-50/60 p-4 text-xs">
                    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                      <div className="rounded-xl border border-slate-200 bg-white p-3">
                        <p className="text-[10px] font-bold uppercase text-slate-500">
                          {row.item.kind === 'scholarship' ? 'Sub-Section / Level' : 'Department / Category'}
                        </p>
                        <p className="mt-1 font-bold text-slate-900">
                          {row.item.kind === 'scholarship'
                            ? `${d.subSectionName || '-'} · ${d.classOrLevel || '-'}`
                            : `${resolveDepartmentLabel(d)} · ${d.jobCategory}`}
                        </p>
                      </div>
                      <div className="rounded-xl border border-slate-200 bg-white p-3">
                        <p className="text-[10px] font-bold uppercase text-slate-500">Registration Window</p>
                        <p className="mt-1 font-bold text-slate-900">
                          {d.registrationStartDate || 'TBA'} → {d.registrationEndDate || 'TBA'}
                        </p>
                      </div>
                      <div className="rounded-xl border border-slate-200 bg-white p-3">
                        <p className="text-[10px] font-bold uppercase text-slate-500">Exam / Interview Date</p>
                        <p className="mt-1 font-bold text-slate-900">
                          {d.examOrInterviewDate || 'TBA'} (Result: {d.resultDate || 'TBA'})
                        </p>
                      </div>
                      <div className="rounded-xl border border-slate-200 bg-white p-3">
                        <p className="text-[10px] font-bold uppercase text-slate-500">Age &amp; Fee</p>
                        <p className="mt-1 font-bold text-slate-900">
                          {d.minAge}–{d.maxAge} yrs · {d.feeType === 'free' ? 'Free' : `₹${d.applicationFeeInr}`}
                        </p>
                      </div>
                    </div>

                    {row.item.kind === 'scholarship' && (d.subExamCategories?.length ?? 0) > 0 && (
                      <div className="rounded-xl border border-violet-200 bg-white p-3">
                        <p className="font-black text-[#0b2545]">
                          Sub Exam Categories ({d.subExamCategories!.length})
                        </p>
                        <div className="mt-2 divide-y divide-slate-100">
                          {d.subExamCategories!.map((cat) => (
                            <div key={cat.id} className="flex flex-wrap items-center justify-between gap-2 py-1.5">
                              <span className="font-bold text-slate-900">{cat.name}</span>
                              <span className="text-slate-600">
                                Age: {cat.minAge}–{cat.maxAge} yrs · Qualification: {cat.qualification || '-'}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {(d.examCities?.length ?? 0) > 0 && (
                      <div className="rounded-xl border border-sky-200 bg-white p-3">
                        <p className="font-black text-[#0b2545]">
                          Exam Cities ({d.examCities!.length})
                        </p>
                        <div className="mt-2 flex flex-wrap gap-1.5">
                          {d.examCities!.map((c) => (
                            <span
                              key={c.id}
                              className="rounded-full border border-sky-200 bg-sky-50 px-2.5 py-0.5 text-[11px] font-bold text-sky-900"
                            >
                              {c.city}, {c.state}
                            </span>
                          ))}
                        </div>
                      </div>
                    )}

                    {row.item.kind === 'job' && d.posts.length > 0 && (
                      <div className="rounded-xl border border-slate-200 bg-white p-3">
                        <p className="font-black text-[#0b2545]">Posts &amp; Vacancies ({d.posts.length})</p>
                        <div className="mt-2 divide-y divide-slate-100">
                          {d.posts.map((p) => (
                            <div key={p.id} className="flex flex-wrap items-center justify-between gap-2 py-1.5">
                              <span className="font-bold text-slate-900">
                                {p.postName} ({p.vacancies} seats)
                              </span>
                              <span className="text-slate-600">
                                {p.salaryOrStipend || '-'} · {p.location || '-'} · {p.qualification || '-'}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Payment Receipt & Upload Check Controls */}
                    <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-indigo-200 bg-indigo-50/50 p-3">
                      <div className="space-y-1">
                        <p className="font-black text-[#0b2545]">
                          Payment Proof &amp; Candidate Upload Cross-Check
                        </p>
                        <p className="text-[11px] text-slate-600">
                          UTR: <strong className="font-mono text-slate-900">{d.billing?.orderPaymentUtr || 'Not Provided'}</strong>
                          {' · '}
                          Required Document Uploads:{' '}
                          <strong>{d.applicantFields.filter((f) => f.enabled && f.type === 'file').length}</strong>
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        {d.billing?.orderPaymentReceiptDataUrl && (
                          <button
                            type="button"
                            onClick={() =>
                              setPreviewDoc({
                                label: `Payment Receipt — ${row.instituteName}`,
                                name: d.billing?.orderPaymentReceiptName || 'payment-receipt',
                                dataUrl: d.billing?.orderPaymentReceiptDataUrl || '',
                              })
                            }
                            className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-blue-300 bg-white px-3 py-1.5 text-xs font-extrabold text-blue-700 hover:bg-blue-50"
                          >
                            <Eye className="h-3.5 w-3.5" />
                            View Payment Screenshot
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleToggleDownloadAccess(row, !(row.item.allowPdfDownload === true))}
                          className={`inline-flex cursor-pointer items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-black transition disabled:opacity-60 ${
                            row.item.allowPdfDownload
                              ? 'border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                              : 'border-rose-300 bg-rose-50 text-rose-800 hover:bg-rose-100'
                          }`}
                        >
                          {row.item.allowPdfDownload ? 'PDF Download: Allowed ✓ (Click to Lock)' : 'PDF Download: Locked 🔒 (Click to Allow)'}
                        </button>
                        <button
                          type="button"
                          onClick={() => void openUploadCheckModal(row)}
                          className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-1.5 text-xs font-black text-white hover:bg-indigo-700"
                        >
                          <ShieldCheck className="h-3.5 w-3.5" />
                          Upload Check ({row.applicationsCount || 0})
                        </button>
                      </div>
                    </div>

                    <div className="rounded-xl border border-slate-200 bg-white p-3">
                      <p className="font-black text-[#0b2545]">
                        Enabled Applicant Fields ({d.applicantFields.filter((f) => f.enabled).length})
                      </p>
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {d.applicantFields
                          .filter((f) => f.enabled)
                          .map((f) => (
                            <span
                              key={f.id}
                              className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                                f.type === 'file'
                                  ? 'border-emerald-300 bg-emerald-50 text-emerald-800'
                                  : 'border-slate-200 bg-slate-50 text-slate-700'
                              }`}
                            >
                              {f.type === 'file' ? '📎 ' : ''}
                              {f.label}
                              {f.required ? ' *' : ''}
                            </span>
                          ))}
                      </div>
                    </div>

                    {d.testColumns.length > 0 && (
                      <div className="rounded-xl border border-slate-200 bg-white p-3">
                        <p className="font-black text-[#0b2545]">Test / Selection Columns ({d.testColumns.length})</p>
                        <div className="mt-2 divide-y divide-slate-100">
                          {d.testColumns.map((col) => (
                            <div key={col.id} className="flex flex-wrap items-center justify-between gap-2 py-1.5">
                              <span className="font-bold text-slate-900">{col.sectionName}</span>
                              <span className="text-slate-600">
                                {col.mode} · {col.questionsCount} Qs · {col.maxMarks} Marks · {col.durationMinutes} min
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Decision Controls */}
                    <div className="rounded-xl border border-slate-200 bg-white p-3.5">
                      <label className="block text-xs font-black text-slate-700">
                        Super Admin Review Remarks
                        <textarea
                          rows={2}
                          value={remarkValue}
                          onChange={(e) =>
                            setRemarksByKey((prev) => ({ ...prev, [rowKey]: e.target.value }))
                          }
                          placeholder="Add approval note, required changes, or rejection reason..."
                          className="mt-1.5 w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-medium text-slate-900"
                        />
                      </label>
                      <label className="mt-3 flex cursor-pointer items-center gap-2 rounded-xl border border-indigo-200 bg-indigo-50/70 px-3 py-2 text-xs font-bold text-indigo-950">
                        <input
                          type="checkbox"
                          checked={downloadAccessByKey[rowKey] ?? row.item.allowPdfDownload ?? true}
                          onChange={(e) =>
                            setDownloadAccessByKey((prev) => ({ ...prev, [rowKey]: e.target.checked }))
                          }
                          className="h-4 w-4 rounded border-indigo-400 text-indigo-600"
                        />
                        <span>Allow Organization to Download Project Report / Notification PDF (Approval Email will also be sent)</span>
                      </label>
                      <div className="mt-3 flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleDecision(row, 'approved')}
                          className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-black text-white hover:bg-emerald-700 disabled:opacity-60"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          Approve Launch &amp; Send Mail
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleDecision(row, 'changes_requested')}
                          className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-amber-500 px-4 py-2 text-xs font-black text-white hover:bg-amber-600 disabled:opacity-60"
                        >
                          <AlertCircle className="h-3.5 w-3.5" />
                          Request Changes
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleDecision(row, 'rejected')}
                          className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-rose-600 px-4 py-2 text-xs font-black text-white hover:bg-rose-700 disabled:opacity-60"
                        >
                          <XCircle className="h-3.5 w-3.5" />
                          Reject
                        </button>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Super Admin Upload Check Modal */}
      {uploadCheckRow && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-3 sm:p-6"
          role="dialog"
          aria-modal="true"
          aria-label="Super Admin Upload Check"
        >
          <div className="flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
            <div
              className="flex items-center justify-between gap-3 px-5 py-4 text-white"
              style={{ background: 'linear-gradient(125deg, #0b2545 0%, #1d4ed8 100%)' }}
            >
              <div className="min-w-0">
                <span className="inline-flex items-center gap-1.5 text-[10px] font-black uppercase tracking-wider text-blue-200">
                  <ShieldCheck className="h-3.5 w-3.5" />
                  Super Admin Upload Check / Cross-Check
                </span>
                <h3 className="truncate text-sm font-black sm:text-base">
                  {resolveLaunchTitle(uploadCheckRow.item.data)} — {uploadCheckRow.instituteName}
                </h3>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => void openUploadCheckModal(uploadCheckRow)}
                  className="inline-flex cursor-pointer items-center gap-1 rounded-lg bg-white/15 px-2.5 py-1.5 text-xs font-bold text-white hover:bg-white/25"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${uploadCheckLoading ? 'animate-spin' : ''}`} />
                  Refresh
                </button>
                <button
                  type="button"
                  onClick={() => setUploadCheckRow(null)}
                  className="cursor-pointer rounded-lg bg-white/15 p-1.5 text-white hover:bg-white/25"
                  aria-label="Close Upload Check"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 bg-slate-50 px-5 py-2.5 text-[11px] font-bold">
              <span className="rounded-full bg-slate-200 px-2.5 py-0.5 text-slate-800">
                Total Applications: {uploadCheckApps.length}
              </span>
              <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-emerald-800">
                Verified: {uploadCheckApps.filter((a) => a.documentCheckStatus === 'verified').length}
              </span>
              <span className="rounded-full bg-rose-100 px-2.5 py-0.5 text-rose-800">
                Re-upload Required: {uploadCheckApps.filter((a) => a.documentCheckStatus === 'reupload_required').length}
              </span>
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-4">
              {uploadCheckError && (
                <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-semibold text-rose-800">
                  <AlertCircle className="h-4 w-4 shrink-0" />
                  {uploadCheckError}
                </div>
              )}

              {uploadCheckLoading ? (
                <p className="py-10 text-center text-xs font-semibold text-slate-500">Loading applications…</p>
              ) : uploadCheckApps.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-slate-300 bg-slate-50 p-8 text-center">
                  <FileCheck2 className="mx-auto h-8 w-8 text-slate-400" />
                  <p className="mt-2 text-xs font-black text-slate-700">No applications submitted yet</p>
                </div>
              ) : (
                uploadCheckApps.map((app) => {
                  const statusKey: DocumentCheckStatus = app.documentCheckStatus || 'pending';
                  const statusBadge = DOC_CHECK_BADGE[statusKey] || DOC_CHECK_BADGE.pending;
                  const fileFields = (uploadCheckRow.item.data.applicantFields || []).filter(
                    (f) => f.enabled && f.type === 'file',
                  );
                  const isSavingThis = uploadCheckSavingId === app.id;

                  return (
                    <div key={app.id} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs space-y-3">
                      <div className="flex flex-wrap items-start justify-between gap-2 border-b border-slate-100 pb-2.5">
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-mono text-[11px] font-black text-blue-700">{app.applicationCode || app.id}</span>
                            {app.otrRegistrationNumber && (
                              <span className="rounded-md bg-indigo-50 px-2 py-0.5 font-mono text-[10px] font-bold text-indigo-800">
                                OTR: {app.otrRegistrationNumber}
                              </span>
                            )}
                            <span className={`rounded-full border px-2 py-0.5 text-[10px] font-extrabold ${statusBadge.cls}`}>
                              {statusBadge.label}
                            </span>
                            {app.answers?.sub_exam_category && (
                              <span className="rounded-full border border-violet-200 bg-violet-50 px-2 py-0.5 text-[10px] font-bold text-violet-800">
                                Category: {app.answers.sub_exam_category}
                              </span>
                            )}
                            {app.answers?.preferred_exam_city && (
                              <span className="rounded-full border border-sky-200 bg-sky-50 px-2 py-0.5 text-[10px] font-bold text-sky-800">
                                City: {app.answers.preferred_exam_city}
                              </span>
                            )}
                          </div>
                          <p className="mt-1 text-xs font-black text-slate-900">
                            {app.applicantName || 'Candidate'}{' '}
                            <span className="font-semibold text-slate-500">
                              {app.mobile ? `· ${app.mobile}` : ''} {app.email ? `· ${app.email}` : ''}
                            </span>
                          </p>
                        </div>
                        <span className="text-[10px] font-semibold text-slate-500">
                          {app.submittedAt ? new Date(app.submittedAt).toLocaleString('en-IN') : ''}
                        </span>
                      </div>

                      <div className="grid gap-2 sm:grid-cols-2">
                        {fileFields.map((field) => {
                          const rawVal = app.answers?.[field.id] || '';
                          const fileName = app.answers?.[`${field.id}__name`] || field.label;
                          const isDataUrl = rawVal.startsWith('data:');
                          return (
                            <div
                              key={field.id}
                              className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2 text-xs"
                            >
                              <div className="min-w-0">
                                <p className="truncate font-bold text-slate-800">
                                  {field.label} {field.required ? <span className="text-rose-600">*</span> : null}
                                </p>
                                <p className="truncate text-[10px] text-slate-500">
                                  {rawVal ? (isDataUrl ? fileName : rawVal) : 'Not Uploaded'}
                                </p>
                              </div>
                              {isDataUrl ? (
                                <div className="flex shrink-0 items-center gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() => setPreviewDoc({ label: field.label, name: fileName, dataUrl: rawVal })}
                                    className="inline-flex cursor-pointer items-center gap-1 rounded-lg bg-blue-600 px-2 py-1 text-[10px] font-extrabold text-white hover:bg-blue-700"
                                  >
                                    <Eye className="h-3 w-3" />
                                    Check
                                  </button>
                                  <a
                                    href={rawVal}
                                    download={fileName}
                                    className="inline-flex items-center rounded-lg border border-slate-300 bg-white p-1 text-slate-700 hover:bg-slate-100"
                                    title="Download"
                                  >
                                    <Download className="h-3 w-3" />
                                  </a>
                                </div>
                              ) : (
                                <span className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold ${rawVal ? 'bg-blue-50 text-blue-700' : 'bg-rose-50 text-rose-700'}`}>
                                  {rawVal ? 'Text Ref' : 'Missing'}
                                </span>
                              )}
                            </div>
                          );
                        })}
                      </div>

                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        <input
                          type="text"
                          value={uploadCheckRemarks[app.id] ?? ''}
                          onChange={(e) =>
                            setUploadCheckRemarks((prev) => ({ ...prev, [app.id]: e.target.value }))
                          }
                          placeholder="Super Admin cross-check remarks..."
                          className="min-w-[220px] flex-1 rounded-lg border border-slate-300 px-3 py-1.5 text-xs text-slate-900"
                        />
                        <button
                          type="button"
                          disabled={isSavingThis}
                          onClick={() => void handleSaveUploadCheck(app.id, 'verified')}
                          className="inline-flex cursor-pointer items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-[11px] font-black text-white hover:bg-emerald-700 disabled:opacity-60"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          Verify (OK)
                        </button>
                        <button
                          type="button"
                          disabled={isSavingThis}
                          onClick={() => void handleSaveUploadCheck(app.id, 'reupload_required')}
                          className="inline-flex cursor-pointer items-center gap-1 rounded-lg bg-rose-600 px-3 py-1.5 text-[11px] font-black text-white hover:bg-rose-700 disabled:opacity-60"
                        >
                          <AlertCircle className="h-3.5 w-3.5" />
                          Re-upload Required
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}

      {/* Document Preview Lightbox */}
      {previewDoc && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/75 p-4"
          role="dialog"
          aria-modal="true"
          aria-label={previewDoc.label}
        >
          <div className="flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
            <div className="flex items-center justify-between gap-2 border-b border-slate-200 px-4 py-3">
              <div className="min-w-0">
                <p className="truncate text-xs font-black text-slate-900">{previewDoc.label}</p>
                <p className="truncate text-[11px] text-slate-500">{previewDoc.name}</p>
              </div>
              <div className="flex items-center gap-2">
                <a
                  href={previewDoc.dataUrl}
                  download={previewDoc.name}
                  className="inline-flex items-center gap-1 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-extrabold text-white hover:bg-blue-700"
                >
                  <Download className="h-3.5 w-3.5" />
                  Download
                </a>
                <button
                  type="button"
                  onClick={() => setPreviewDoc(null)}
                  className="cursor-pointer rounded-lg bg-slate-100 p-1.5 text-slate-700 hover:bg-slate-200"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>
            <div className="flex-1 overflow-auto bg-slate-100 p-4 flex items-center justify-center">
              {previewDoc.dataUrl.startsWith('data:image/') ? (
                <img
                  src={previewDoc.dataUrl}
                  alt={previewDoc.label}
                  className="max-h-[72vh] max-w-full rounded-lg object-contain shadow-sm"
                />
              ) : (
                <iframe
                  src={previewDoc.dataUrl}
                  title={previewDoc.label}
                  className="h-[72vh] w-full rounded-lg border border-slate-200 bg-white"
                />
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
