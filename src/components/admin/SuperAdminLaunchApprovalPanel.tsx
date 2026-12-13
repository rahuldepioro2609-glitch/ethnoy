import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Briefcase,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  GraduationCap,
  IndianRupee,
  RefreshCw,
  Save,
  Search,
  Sparkles,
  XCircle,
} from 'lucide-react';
import { apiRequest } from '../../api';
import {
  DEFAULT_AI_PDF_FEE_INR,
  calculateLaunchServiceEstimate,
  resolveDepartmentLabel,
  resolveLaunchTitle,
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
  const [feedback, setFeedback] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);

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
      await loadData();
    } catch (err) {
      setFeedback({ tone: 'error', text: err instanceof Error ? err.message : 'Failed to extend quota.' });
    } finally {
      setBusyKey(null);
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

    setBusyKey(rowKey);
    setFeedback(null);
    try {
      await apiRequest<{ item: LaunchPortalRecord }>(
        `/api/admin/launch-portal/${encodeURIComponent(row.instituteId)}/${encodeURIComponent(row.item.id)}/decision`,
        {
          method: 'POST',
          body: JSON.stringify({ status: decision, remarks }),
        },
      );
      setFeedback({
        tone: 'success',
        text: `${row.item.referenceCode} marked as ${STATUS_BADGE[decision].label}.`,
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
            placeholder="Search institute, title, ref code…"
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
                              className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-[11px] font-semibold text-slate-700"
                            >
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
                      <div className="mt-3 flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleDecision(row, 'approved')}
                          className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-black text-white hover:bg-emerald-700 disabled:opacity-60"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          Approve Launch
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
    </div>
  );
};
