import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Building2,
  CheckCircle2,
  Clock,
  CreditCard,
  Download,
  ExternalLink,
  Eye,
  FileCheck2,
  FileText,
  Globe2,
  History,
  Image as ImageIcon,
  MessageSquare,
  Phone,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldCheck,
  UserRound,
  X,
  XCircle,
} from 'lucide-react';
import { ApiError, apiRequest } from '../../api';
import { formatInrFromPaise } from '../../utils/subscription';
import { siteUrl, subdomainUrl } from '../../utils/instituteWebsite';
import { TEMPLATE_BY_KEY, type TemplateFamily } from '../../utils/websiteBuilder';

interface RegistrationListItem {
  instituteId: string;
  loginId: string;
  displayName: string;
  instituteCode: string | null;
  organizationTypeCode: string;
  organizationTypeName: string;
  contactEmail: string | null;
  contactMobile: string | null;
  ownerName: string | null;
  designation: string | null;
  registrationNumber: string | null;
  websiteUsername: string | null;
  primaryDomain: string | null;
  accountStatus: string;
  reviewStatus: string;
  institutionalStatus: string;
  createdAt: string | null;
  documents: { total: number; verified: number; rejected: number; pending: number };
  payment: {
    id: string;
    status: string;
    packageName: string;
    submittedAmountPaise: number;
    expectedTotalPaise: number;
    utrNumber: string;
    hasReceipt: boolean;
  } | null;
  website: { status: string; completionPercent: number };
}

interface ReviewDoc {
  documentId: string;
  versionId: string;
  category: string;
  versionNumber: number;
  originalFilename: string;
  mediaType: string;
  fileSizeBytes: number;
  uploadedAt: string | null;
  status: 'pending' | 'under_review' | 'verified' | 'rejected' | 'reupload_requested';
  latestReview: {
    id: string;
    decision: string | null;
    decisionCode: string | null;
    remarks: string;
    reviewerName: string | null;
    reviewedAt: string | null;
  } | null;
  reviewHistory: Array<{
    id: string;
    decision: string | null;
    decisionCode: string | null;
    remarks: string;
    reviewerName: string | null;
    reviewedAt: string | null;
  }>;
}

interface ReviewPayment {
  id: string;
  paymentReference: string;
  invoiceNumber: string;
  packageCode: string;
  packageName: string;
  validityYears: number;
  baseFeePaise: number;
  gstRateBps: number;
  gstAmountPaise: number;
  expectedTotalPaise: number;
  submittedAmountPaise: number;
  utrNumber: string;
  paymentDate: string;
  payerName: string;
  upiIdUsed: string;
  paymentType: string;
  status: string;
  adminNote: string | null;
  rejectionReason: string | null;
  verifiedByName: string | null;
  verifiedAt: string | null;
  createdAt: string | null;
  receipt: {
    id: string;
    originalFilename: string;
    mediaType: string;
    sizeBytes: number;
    createdAt: string | null;
  } | null;
}

interface RegistrationDetailPayload {
  registration: {
    instituteId: string;
    loginId: string;
    displayName: string;
    instituteCode: string | null;
    organizationTypeCode: string;
    organizationTypeName: string;
    registrationNumber: string | null;
    registrationAuthority: string | null;
    registrationDate: string | null;
    establishmentYear: string | null;
    panNumber: string | null;
    gstNumber: string | null;
    websiteUsername: string | null;
    primaryDomain: string | null;
    customDomain: string | null;
    websiteUrl: string | null;
    accountStatus: string;
    reviewStatus: string;
    adminRemarks: string | null;
    requestedChanges: string[];
    reviewedByName: string | null;
    reviewedAt: string | null;
    createdAt: string | null;
    logoVersionId: string | null;
    logoWebsiteMediaId: string | null;
    owner: {
      name: string | null;
      email: string | null;
      mobile: string | null;
      designation: string | null;
      alternateMobile: string | null;
      alternateEmail: string | null;
    };
    contact: {
      email: string | null;
      mobile: string | null;
      address: string | null;
      city: string | null;
      district: string | null;
      state: string | null;
      pinCode: string | null;
    };
    verification: {
      mobileVerified: boolean;
      emailVerified: boolean;
      institutionalStatus: string;
      suspendedAt: string | null;
    };
  };
  documents: ReviewDoc[];
  missingMandatoryCategories: string[];
  payment: ReviewPayment | null;
  paymentHistory: ReviewPayment[];
  website: {
    configured: boolean;
    username: string | null;
    primaryDomain: string | null;
    organizationTypeCode: string;
    organizationTypeName: string;
    templateFamily: string;
    status: string;
    publishStatus: string;
    completionPercent: number;
    title: string;
    tagline: string | null;
    about: string | null;
    media: Array<{ id: string; kind: string; mediaType: string; sizeBytes: number; caption: string | null; createdAt: string | null }>;
    publishRequest: {
      status: string;
      completionPercent: number;
      missingItems: string[];
      reviewNote: string | null;
      requestedAt: string | null;
      reviewedAt: string | null;
      publishedAt: string | null;
    } | null;
  };
  exams?: Array<{
    id: string;
    examCode: string;
    title: string;
    category: string;
    mode: string;
    academicYear: string;
    appOpenDate: string | null;
    appCloseDate: string | null;
    examDate: string | null;
    feePaise: number;
    lifecycleStatus: string;
    statusReason: string | null;
    showOnPersonalWebsite: boolean;
    applicationCount: number;
    createdAt: string | null;
    updatedAt: string | null;
  }>;
  publicListings?: Array<{
    id: string;
    formType: string;
    title: string;
    eligibility: string;
    applicationDeadline: string | null;
    externalUrl: string | null;
    status: string;
    createdAt: string | null;
    reviewedAt: string | null;
  }>;
  activityLog: Array<{
    id: string;
    action: string;
    summary: string;
    actorRole: string;
    actorName: string | null;
    createdAt: string;
    source: string;
  }>;
}

type ReviewTab = 'details' | 'documents' | 'payment' | 'website' | 'activity';

function fmtDate(value: string | null | undefined): string {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return value;
  return d.toLocaleString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}

function fmtSize(bytes: number): string {
  if (!bytes) return '0 KB';
  return bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function statusPill(status: string): string {
  switch (status) {
    case 'approved':
    case 'verified':
    case 'active':
      return 'bg-emerald-50 text-emerald-700 border-emerald-200';
    case 'rejected':
      return 'bg-rose-50 text-rose-700 border-rose-200';
    case 'changes_requested':
    case 'reupload_requested':
    case 'resubmission_required':
      return 'bg-amber-50 text-amber-800 border-amber-200';
    default:
      return 'bg-indigo-50 text-indigo-700 border-indigo-200';
  }
}

function prettyStatus(status: string): string {
  return status.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
}

export const RegistrationReviewPanel: React.FC<{ onDataChanged?: () => void }> = ({ onDataChanged }) => {
  const [list, setList] = useState<RegistrationListItem[]>([]);
  const [listLoading, setListLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState<'all' | 'pending' | 'changes_requested' | 'approved' | 'rejected'>('all');
  const [search, setSearch] = useState('');

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [detail, setDetail] = useState<RegistrationDetailPayload | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [activeTab, setActiveTab] = useState<ReviewTab>('details');
  const [activityFilter, setActivityFilter] = useState<'all' | 'exam' | 'website' | 'document' | 'payment' | 'workspace' | 'status'>('all');

  const [remarks, setRemarks] = useState('');
  const [busy, setBusy] = useState(false);
  const [banner, setBanner] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [missingChecks, setMissingChecks] = useState<string[] | null>(null);

  // Modals
  const [filePreview, setFilePreview] = useState<{ title: string; url: string; mediaType: string } | null>(null);
  const [docActionModal, setDocActionModal] = useState<{
    doc: ReviewDoc;
    mode: 'rejected' | 'reupload_requested';
    reason: string;
  } | null>(null);
  const [payActionModal, setPayActionModal] = useState<{
    payment: ReviewPayment;
    mode: 'reject' | 'request-resubmission';
    reason: string;
  } | null>(null);
  const [changesModal, setChangesModal] = useState<{
    open: boolean;
    affectedItems: string[];
    remarks: string;
  }>({ open: false, affectedItems: [], remarks: '' });
  const [rejectModal, setRejectModal] = useState<{ open: boolean; reason: string }>({ open: false, reason: '' });

  const loadList = useCallback(async () => {
    setListLoading(true);
    try {
      const qs = new URLSearchParams();
      if (statusFilter !== 'all') qs.set('status', statusFilter);
      if (search.trim()) qs.set('search', search.trim());
      const res = await apiRequest<{ registrations: RegistrationListItem[] }>(`/api/admin/registrations?${qs.toString()}`);
      setList(res.registrations ?? []);
    } catch (err) {
      setBanner({ kind: 'err', text: err instanceof ApiError ? err.message : 'Failed to load organisation registrations.' });
    } finally {
      setListLoading(false);
    }
  }, [statusFilter, search]);

  const loadDetail = useCallback(async (id: string) => {
    setDetailLoading(true);
    setBanner(null);
    setMissingChecks(null);
    try {
      const res = await apiRequest<RegistrationDetailPayload>(`/api/admin/registrations/${encodeURIComponent(id)}`);
      setDetail(res);
      setRemarks(res.registration.adminRemarks ?? '');
    } catch (err) {
      setBanner({ kind: 'err', text: err instanceof ApiError ? err.message : 'Failed to load registration details.' });
    } finally {
      setDetailLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadList();
  }, [loadList]);

  useEffect(() => {
    if (selectedId) void loadDetail(selectedId);
  }, [selectedId, loadDetail]);

  const handleDocDecision = async (doc: ReviewDoc, decision: 'verified' | 'rejected' | 'reupload_requested', reason?: string) => {
    if (!selectedId) return;
    setBusy(true);
    setBanner(null);
    try {
      await apiRequest(`/api/admin/registrations/${encodeURIComponent(selectedId)}/documents/${encodeURIComponent(doc.versionId)}/decision`, {
        method: 'POST',
        body: JSON.stringify({ decision, remarks: reason ?? '' }),
      });
      setDocActionModal(null);
      setBanner({ kind: 'ok', text: `${doc.category} marked ${prettyStatus(decision)}.` });
      await loadDetail(selectedId);
      void loadList();
    } catch (err) {
      setBanner({ kind: 'err', text: err instanceof ApiError ? err.message : 'Failed to update document status.' });
    } finally {
      setBusy(false);
    }
  };

  const handlePaymentVerify = async (payment: ReviewPayment, confirmAmountMismatch = false) => {
    if (!selectedId) return;
    setBusy(true);
    setBanner(null);
    try {
      await apiRequest(`/api/admin/subscriptions/payments/${encodeURIComponent(payment.id)}/verify`, {
        method: 'POST',
        body: JSON.stringify({ adminNote: remarks.trim(), confirmAmountMismatch }),
      });
      setBanner({ kind: 'ok', text: `Payment ${payment.paymentReference} verified and subscription activated.` });
      await loadDetail(selectedId);
      void loadList();
    } catch (err) {
      if (err instanceof ApiError && err.message.includes('confirmAmountMismatch')) {
        if (window.confirm(`${err.message}\n\nApprove this payment variance anyway?`)) {
          await handlePaymentVerify(payment, true);
          return;
        }
      }
      setBanner({ kind: 'err', text: err instanceof ApiError ? err.message : 'Payment verification failed.' });
    } finally {
      setBusy(false);
    }
  };

  const handlePaymentNegative = async () => {
    if (!selectedId || !payActionModal) return;
    setBusy(true);
    setBanner(null);
    try {
      await apiRequest(`/api/admin/subscriptions/payments/${encodeURIComponent(payActionModal.payment.id)}/${payActionModal.mode}`, {
        method: 'POST',
        body: JSON.stringify({ reason: payActionModal.reason.trim(), adminNote: remarks.trim() }),
      });
      setPayActionModal(null);
      setBanner({ kind: 'ok', text: 'Payment decision saved and organisation notified.' });
      await loadDetail(selectedId);
      void loadList();
    } catch (err) {
      setBanner({ kind: 'err', text: err instanceof ApiError ? err.message : 'Could not update payment status.' });
    } finally {
      setBusy(false);
    }
  };

  const handleApprove = async (forceOverride = false) => {
    if (!selectedId) return;
    setBusy(true);
    setBanner(null);
    setMissingChecks(null);
    try {
      await apiRequest(`/api/admin/registrations/${encodeURIComponent(selectedId)}/approve`, {
        method: 'POST',
        body: JSON.stringify({ remarks: remarks.trim(), forceOverride }),
      });
      setBanner({ kind: 'ok', text: 'Organisation registration approved successfully.' });
      await loadDetail(selectedId);
      void loadList();
      onDataChanged?.();
    } catch (err) {
      if (err instanceof ApiError && err.status === 409) {
        const checks = Array.isArray((err.payload as { missingChecks?: unknown[] } | undefined)?.missingChecks)
          ? ((err.payload as { missingChecks: unknown[] }).missingChecks.map(String))
          : ['Some verification checks (such as payment submission/verification) are still pending.'];
        setMissingChecks(checks);
        setBanner({ kind: 'err', text: err.message });
      } else {
        setBanner({ kind: 'err', text: err instanceof ApiError ? err.message : 'Approval failed.' });
      }
    } finally {
      setBusy(false);
    }
  };

  const handleReject = async () => {
    if (!selectedId) return;
    setBusy(true);
    setBanner(null);
    try {
      await apiRequest(`/api/admin/registrations/${encodeURIComponent(selectedId)}/reject`, {
        method: 'POST',
        body: JSON.stringify({ reason: rejectModal.reason.trim() }),
      });
      setRejectModal({ open: false, reason: '' });
      setBanner({ kind: 'ok', text: 'Organisation registration rejected and organisation notified.' });
      await loadDetail(selectedId);
      void loadList();
      onDataChanged?.();
    } catch (err) {
      setBanner({ kind: 'err', text: err instanceof ApiError ? err.message : 'Rejection failed.' });
    } finally {
      setBusy(false);
    }
  };

  const handleRequestChanges = async () => {
    if (!selectedId) return;
    setBusy(true);
    setBanner(null);
    try {
      await apiRequest(`/api/admin/registrations/${encodeURIComponent(selectedId)}/request-changes`, {
        method: 'POST',
        body: JSON.stringify({
          remarks: changesModal.remarks.trim(),
          affectedItems: changesModal.affectedItems,
        }),
      });
      setChangesModal({ open: false, affectedItems: [], remarks: '' });
      setBanner({ kind: 'ok', text: 'Change request sent to the organisation.' });
      await loadDetail(selectedId);
      void loadList();
    } catch (err) {
      setBanner({ kind: 'err', text: err instanceof ApiError ? err.message : 'Could not send change request.' });
    } finally {
      setBusy(false);
    }
  };

  const handleExamPublishDecision = async (examId: string, examCode: string, decision: 'publish' | 'unpublish') => {
    if (!selectedId) return;
    setBusy(true);
    setBanner(null);
    try {
      await apiRequest(`/api/admin/institute-workspace/exams/${encodeURIComponent(examId)}/decision`, {
        method: 'POST',
        body: JSON.stringify({ decision }),
      });
      setBanner({ kind: 'ok', text: decision === 'publish' ? `${examCode} published live on ELTNOY.` : `${examCode} unpublished and taken offline.` });
      await loadDetail(selectedId);
    } catch (err) {
      setBanner({ kind: 'err', text: err instanceof ApiError ? err.message : 'Failed to update exam publish status.' });
    } finally {
      setBusy(false);
    }
  };

  // =========================================================================
  // LIST VIEW
  // =========================================================================
  if (!selectedId) {
    const pendingCount = list.filter((i) => i.accountStatus === 'pending').length;
    return (
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-indigo-100 bg-gradient-to-r from-indigo-50/80 via-white to-purple-50/70 p-5">
          <div>
            <h2 className="text-xl font-black text-eltnoy-navy-800">Organisation Registration Review</h2>
            <p className="mt-0.5 text-xs text-slate-600">
              Review registration details, verify uploaded documents &amp; payment receipts, preview websites, and approve institutes.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <span className="rounded-full border border-amber-200 bg-amber-50 px-3 py-1 text-xs font-bold text-amber-800">
              {pendingCount} Pending Verification
            </span>
            <button
              type="button"
              onClick={() => void loadList()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${listLoading ? 'animate-spin' : ''}`} /> Refresh
            </button>
          </div>
        </div>

        {banner && (
          <div className={`rounded-xl border px-4 py-3 text-xs font-semibold ${banner.kind === 'ok' ? 'border-emerald-200 bg-emerald-50 text-emerald-800' : 'border-rose-200 bg-rose-50 text-rose-800'}`}>
            {banner.text}
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-1.5">
            {([
              ['all', 'All'],
              ['pending', 'Pending Verification'],
              ['changes_requested', 'Changes Requested'],
              ['approved', 'Approved'],
              ['rejected', 'Rejected'],
            ] as const).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setStatusFilter(key)}
                className={`rounded-xl px-3.5 py-2 text-xs font-bold transition ${statusFilter === key ? 'bg-brand-700 text-white shadow-sm' : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'}`}
              >
                {label}
              </button>
            ))}
          </div>
          <div className="relative min-w-[240px]">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search organisation, ID, email, UTR…"
              className="w-full rounded-xl border border-slate-200 bg-white py-2 pl-9 pr-3 text-xs outline-none focus:border-brand-600"
            />
          </div>
        </div>

        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          {listLoading ? (
            <div className="p-10 text-center text-sm text-slate-500">Loading organisation registrations…</div>
          ) : list.length === 0 ? (
            <div className="p-10 text-center text-sm text-slate-500">No organisation registrations match this filter.</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[820px] text-left text-xs">
                <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  <tr>
                    <th className="px-4 py-3">Organisation</th>
                    <th className="px-4 py-3">Owner / Contact</th>
                    <th className="px-4 py-3">Documents</th>
                    <th className="px-4 py-3">Payment</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {list.map((item) => (
                    <tr key={item.instituteId} className="hover:bg-indigo-50/30 transition">
                      <td className="px-4 py-3.5">
                        <p className="font-extrabold text-eltnoy-navy-800">{item.displayName}</p>
                        <p className="mt-0.5 font-mono text-[11px] text-slate-500">
                          {item.instituteCode || item.loginId} · {item.organizationTypeName} ({item.organizationTypeCode})
                        </p>
                        {item.primaryDomain && <p className="mt-0.5 text-[11px] text-brand-700">{item.primaryDomain}</p>}
                      </td>
                      <td className="px-4 py-3.5">
                        <p className="font-semibold text-slate-800">{item.ownerName || '—'}</p>
                        <p className="text-[11px] text-slate-500">{item.contactEmail || '—'}</p>
                        <p className="text-[11px] text-slate-500">{item.contactMobile || '—'}</p>
                      </td>
                      <td className="px-4 py-3.5">
                        <span className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${item.documents.total === 0 ? 'border-slate-200 bg-slate-50 text-slate-600' : item.documents.verified === item.documents.total ? 'border-emerald-200 bg-emerald-50 text-emerald-700' : 'border-amber-200 bg-amber-50 text-amber-800'}`}>
                          <FileText className="h-3 w-3" /> {item.documents.verified}/{item.documents.total} Verified
                        </span>
                        {item.documents.rejected > 0 && (
                          <span className="ml-1.5 inline-flex rounded-full bg-rose-50 px-2 py-0.5 text-[10px] font-bold text-rose-700">
                            {item.documents.rejected} Rejected
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3.5">
                        {item.payment ? (
                          <div>
                            <span className={`inline-flex rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${statusPill(item.payment.status)}`}>
                              {prettyStatus(item.payment.status)}
                            </span>
                            <p className="mt-0.5 text-[11px] font-semibold text-slate-700">
                              {formatInrFromPaise(item.payment.submittedAmountPaise)} · UTR {item.payment.utrNumber}
                            </p>
                          </div>
                        ) : (
                          <span className="text-[11px] font-medium text-slate-400">Not submitted</span>
                        )}
                      </td>
                      <td className="px-4 py-3.5">
                        <span className={`inline-flex rounded-full border px-2.5 py-1 text-[11px] font-bold ${statusPill(item.reviewStatus)}`}>
                          {prettyStatus(item.reviewStatus)}
                        </span>
                        <p className="mt-1 text-[10px] text-slate-400">{fmtDate(item.createdAt)}</p>
                      </td>
                      <td className="px-4 py-3.5 text-right">
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedId(item.instituteId);
                            setActiveTab('details');
                          }}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-brand-700 px-3.5 py-2 text-xs font-extrabold text-white shadow-sm hover:bg-brand-600"
                        >
                          Review →
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    );
  }

  // =========================================================================
  // 5-TAB DETAILED REGISTRATION REVIEW VIEW
  // =========================================================================
  const reg = detail?.registration;
  const docs = detail?.documents ?? [];
  const payment = detail?.payment ?? null;
  const website = detail?.website;
  const instituteExams = detail?.exams ?? [];
  const instituteListings = detail?.publicListings ?? [];
  const activity = detail?.activityLog ?? [];
  const filteredActivity = activityFilter === 'all'
    ? activity
    : activity.filter((ev) => (activityFilter === 'status' ? (ev.source === 'status' || ev.source === 'registration') : ev.source === activityFilter));
  const allDocsVerified = docs.length > 0 && docs.every((d) => d.status === 'verified');
  const logoSrc = reg?.logoVersionId
    ? `/api/admin/institution-documents/versions/${encodeURIComponent(reg.logoVersionId)}/content`
    : reg?.logoWebsiteMediaId
      ? `/api/admin/websites/${encodeURIComponent(reg.instituteId)}/media/${encodeURIComponent(reg.logoWebsiteMediaId)}/content`
      : null;

  return (
    <div className="space-y-5">
      {/* Header matching supplied UI reference */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-indigo-100 bg-gradient-to-r from-indigo-50/70 via-white to-purple-50/70 p-5 shadow-sm">
        <div className="flex items-center gap-3.5">
          <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-brand-700 text-white shadow-sm">
            <ShieldCheck className="h-6 w-6" />
          </div>
          <div>
            <h2 className="text-xl font-black text-eltnoy-navy-800">Organisation Registration Review</h2>
            <p className="text-xs text-slate-600">
              Review the registration details, uploaded documents, and payment information before approval.
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          {reg && (
            <span className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-extrabold ${statusPill(reg.reviewStatus)}`}>
              <Clock className="h-3.5 w-3.5" /> {prettyStatus(reg.reviewStatus)}
            </span>
          )}
          <button
            type="button"
            onClick={() => { setSelectedId(null); setDetail(null); setBanner(null); setMissingChecks(null); }}
            className="inline-flex items-center gap-1.5 rounded-xl bg-brand-700 px-4 py-2 text-xs font-extrabold text-white shadow-sm hover:bg-brand-600"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Back to List
          </button>
        </div>
      </div>

      {/* 5 Tabs */}
      <div className="flex flex-wrap gap-1 border-b border-slate-200 bg-white px-2 pt-2 rounded-t-2xl">
        {([
          { id: 'details', label: 'Registration Details', icon: UserRound },
          { id: 'documents', label: `Documents (${docs.length})`, icon: FileText },
          { id: 'payment', label: 'Payment Details', icon: CreditCard },
          { id: 'website', label: 'Website Preview', icon: Globe2 },
          { id: 'activity', label: `Activity & Forms (${activity.length})`, icon: History },
        ] as const).map(({ id, label, icon: Icon }) => {
          const active = activeTab === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => setActiveTab(id)}
              className={`inline-flex items-center gap-2 border-b-2 px-4 py-3 text-xs font-extrabold transition ${active ? 'border-brand-700 text-brand-700' : 'border-transparent text-slate-500 hover:text-slate-800'}`}
            >
              <Icon className="h-4 w-4" /> {label}
            </button>
          );
        })}
      </div>

      {banner && (
        <div className={`rounded-xl border px-4 py-3 text-xs font-semibold ${banner.kind === 'ok' ? 'border-emerald-200 bg-emerald-50 text-emerald-800' : 'border-rose-200 bg-rose-50 text-rose-800'}`}>
          <p>{banner.text}</p>
          {missingChecks && missingChecks.length > 0 && (
            <div className="mt-2 space-y-1.5">
              <ul className="list-disc pl-5 text-xs">
                {missingChecks.map((m) => <li key={m}>{m}</li>)}
              </ul>
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleApprove(true)}
                className="mt-2 inline-flex items-center gap-1.5 rounded-lg bg-rose-700 px-3 py-1.5 text-xs font-bold text-white hover:bg-rose-800"
              >
                Confirm Override &amp; Approve Anyway
              </button>
            </div>
          )}
        </div>
      )}

      {detailLoading || !reg ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-12 text-center text-sm text-slate-500">
          Loading registration record…
        </div>
      ) : (
        <>
          {/* =============================================================== */}
          {/* TAB 1: REGISTRATION DETAILS                                     */}
          {/* =============================================================== */}
          {activeTab === 'details' && (
            <div className="space-y-5">
              {/* Top 3-column info cards */}
              <div className="grid gap-4 lg:grid-cols-3">
                {/* Institute Information */}
                <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                  <div className="mb-4 flex items-center gap-2 text-sm font-black text-eltnoy-navy-800">
                    <Building2 className="h-4 w-4 text-brand-700" /> Organisation Information
                  </div>
                  <div className="flex items-start gap-3.5">
                    <div className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-slate-200 bg-indigo-50/50">
                      {logoSrc ? (
                        <img src={logoSrc} alt={reg.displayName} className="h-full w-full object-contain p-1" />
                      ) : (
                        <Building2 className="h-7 w-7 text-brand-700" />
                      )}
                    </div>
                    <dl className="min-w-0 flex-1 space-y-1.5 text-xs">
                      <div className="flex justify-between gap-2"><dt className="text-slate-500">Organisation Name</dt><dd className="text-right font-bold text-slate-900">{reg.displayName}</dd></div>
                      <div className="flex justify-between gap-2"><dt className="text-slate-500">Organisation ID</dt><dd className="text-right font-mono font-bold text-brand-700">{reg.instituteCode || reg.loginId}</dd></div>
                      <div className="flex justify-between gap-2"><dt className="text-slate-500">Org Type</dt><dd className="text-right font-semibold text-slate-800">{reg.organizationTypeName} ({reg.organizationTypeCode})</dd></div>
                      <div className="flex justify-between gap-2"><dt className="text-slate-500">Reg. No.</dt><dd className="text-right font-semibold text-slate-800">{reg.registrationNumber || '—'}</dd></div>
                      <div className="flex justify-between gap-2"><dt className="text-slate-500">Username</dt><dd className="text-right font-mono font-semibold text-slate-800">{reg.websiteUsername || '—'}</dd></div>
                      <div className="flex justify-between gap-2">
                        <dt className="text-slate-500">Domain</dt>
                        <dd className="text-right font-semibold text-brand-700">
                          {reg.websiteUsername ? (
                            <a href={siteUrl(reg.websiteUsername)} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 hover:underline">
                              {reg.primaryDomain || subdomainUrl(reg.websiteUsername)} <ExternalLink className="h-3 w-3" />
                            </a>
                          ) : '—'}
                        </dd>
                      </div>
                      <div className="flex justify-between gap-2"><dt className="text-slate-500">Registered</dt><dd className="text-right font-semibold text-slate-700">{fmtDate(reg.createdAt)}</dd></div>
                      {reg.panNumber && <div className="flex justify-between gap-2"><dt className="text-slate-500">PAN</dt><dd className="text-right font-mono font-semibold">{reg.panNumber}</dd></div>}
                      {reg.gstNumber && <div className="flex justify-between gap-2"><dt className="text-slate-500">GSTIN</dt><dd className="text-right font-mono font-semibold">{reg.gstNumber}</dd></div>}
                    </dl>
                  </div>
                </section>

                {/* Owner Details */}
                <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                  <div className="mb-4 flex items-center gap-2 text-sm font-black text-eltnoy-navy-800">
                    <UserRound className="h-4 w-4 text-brand-700" /> Owner / Authorized Person
                  </div>
                  <dl className="space-y-2.5 text-xs">
                    <div className="flex justify-between gap-2"><dt className="text-slate-500">Name</dt><dd className="text-right font-bold text-slate-900">{reg.owner.name || 'Not provided'}</dd></div>
                    <div className="flex justify-between gap-2"><dt className="text-slate-500">Email</dt><dd className="text-right font-semibold text-slate-800 break-all">{reg.owner.email || '—'}</dd></div>
                    <div className="flex justify-between gap-2"><dt className="text-slate-500">Mobile</dt><dd className="text-right font-semibold text-slate-800">{reg.owner.mobile || '—'}</dd></div>
                    <div className="flex justify-between gap-2"><dt className="text-slate-500">Designation</dt><dd className="text-right font-semibold text-slate-800">{reg.owner.designation || 'Not provided'}</dd></div>
                    {reg.registrationAuthority && <div className="flex justify-between gap-2"><dt className="text-slate-500">Authority</dt><dd className="text-right font-semibold text-slate-800">{reg.registrationAuthority}</dd></div>}
                    {reg.owner.alternateMobile && <div className="flex justify-between gap-2"><dt className="text-slate-500">Alt Mobile</dt><dd className="text-right font-semibold text-slate-700">{reg.owner.alternateMobile}</dd></div>}
                  </dl>
                </section>

                {/* Contact Information */}
                <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                  <div className="mb-4 flex items-center gap-2 text-sm font-black text-eltnoy-navy-800">
                    <Phone className="h-4 w-4 text-brand-700" /> Contact Information
                  </div>
                  <dl className="space-y-2.5 text-xs">
                    <div>
                      <dt className="text-slate-500">Registered Address</dt>
                      <dd className="mt-0.5 font-semibold text-slate-800 leading-5">{reg.contact.address || '—'}</dd>
                    </div>
                    <div className="flex justify-between gap-2"><dt className="text-slate-500">Phone</dt><dd className="text-right font-semibold text-slate-800">{reg.contact.mobile || '—'}</dd></div>
                    <div className="flex justify-between gap-2"><dt className="text-slate-500">Official Email</dt><dd className="text-right font-semibold text-slate-800 break-all">{reg.contact.email || '—'}</dd></div>
                    <div className="flex flex-wrap gap-1.5 pt-2 border-t border-slate-100">
                      <span className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${reg.verification.emailVerified ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-800'}`}>
                        Email: {reg.verification.emailVerified ? 'Verified' : 'Unverified'}
                      </span>
                      <span className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${reg.verification.mobileVerified ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-600'}`}>
                        Mobile: {reg.verification.mobileVerified ? 'Verified' : 'Pending'}
                      </span>
                    </div>
                  </dl>
                </section>
              </div>

              {/* Middle Row: Uploaded Documents Strip + Payment Details Card */}
              <div className="grid gap-4 lg:grid-cols-[1.45fr_1fr]">
                <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                  <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <FileCheck2 className="h-4 w-4 text-brand-700" />
                      <h3 className="text-sm font-black text-eltnoy-navy-800">Uploaded Documents ({docs.length})</h3>
                      <span className={`rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${allDocsVerified ? 'border-emerald-200 bg-emerald-50 text-emerald-700' : 'border-amber-200 bg-amber-50 text-amber-800'}`}>
                        {docs.length === 0 ? 'None Uploaded' : allDocsVerified ? 'All Documents Verified' : 'Review Pending'}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setActiveTab('documents')}
                      className="rounded-xl border border-brand-200 bg-brand-50/60 px-3 py-1.5 text-xs font-bold text-brand-700 hover:bg-brand-100"
                    >
                      View All Documents →
                    </button>
                  </div>
                  {docs.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50 p-6 text-center text-xs text-slate-500">
                      No registration documents have been uploaded by this organisation yet.
                    </div>
                  ) : (
                    <div className="grid gap-3 sm:grid-cols-3 xl:grid-cols-5">
                      {docs.slice(0, 5).map((doc) => {
                        const contentUrl = `/api/admin/institution-documents/versions/${encodeURIComponent(doc.versionId)}/content`;
                        const isImg = doc.mediaType.startsWith('image/');
                        return (
                          <button
                            key={doc.versionId}
                            type="button"
                            onClick={() => setFilePreview({ title: `${doc.category} — ${doc.originalFilename}`, url: contentUrl, mediaType: doc.mediaType })}
                            className="group relative flex flex-col items-center rounded-xl border border-slate-200 bg-slate-50/50 p-2.5 text-center transition hover:border-brand-400 hover:bg-white hover:shadow-sm"
                          >
                            <div className="relative flex h-20 w-full items-center justify-center overflow-hidden rounded-lg bg-white border border-slate-100">
                              {isImg ? (
                                <img src={contentUrl} alt={doc.category} className="h-full w-full object-cover" />
                              ) : (
                                <FileText className="h-8 w-8 text-brand-600" />
                              )}
                              <span className={`absolute bottom-1 right-1 flex h-5 w-5 items-center justify-center rounded-full text-white ${doc.status === 'verified' ? 'bg-emerald-600' : doc.status === 'rejected' || doc.status === 'reupload_requested' ? 'bg-rose-600' : 'bg-amber-500'}`}>
                                {doc.status === 'verified' ? <CheckCircle2 className="h-3.5 w-3.5" /> : doc.status === 'rejected' || doc.status === 'reupload_requested' ? <XCircle className="h-3.5 w-3.5" /> : <Clock className="h-3 w-3" />}
                              </span>
                            </div>
                            <p className="mt-2 line-clamp-2 text-[11px] font-bold text-slate-800">{doc.category}</p>
                            <span className="text-[10px] font-semibold uppercase text-slate-400">{doc.mediaType.split('/')[1]}</span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </section>

                {/* Payment Details Summary Card */}
                <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                  <div className="mb-4 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-sm font-black text-eltnoy-navy-800">
                      <CreditCard className="h-4 w-4 text-brand-700" /> Payment Details
                    </div>
                    {payment && (
                      <span className={`rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${statusPill(payment.status)}`}>
                        {prettyStatus(payment.status)}
                      </span>
                    )}
                  </div>
                  {!payment ? (
                    <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50 p-6 text-center text-xs text-slate-500">
                      Payment details not submitted.
                    </div>
                  ) : (
                    <div className="space-y-3">
                      <dl className="space-y-1.5 text-xs">
                        <div className="flex justify-between gap-2"><dt className="text-slate-500">Package Selected</dt><dd className="font-bold text-slate-900">{payment.packageName}</dd></div>
                        <div className="flex justify-between gap-2"><dt className="text-slate-500">Registration Fee</dt><dd className="font-semibold">{formatInrFromPaise(payment.baseFeePaise)}</dd></div>
                        <div className="flex justify-between gap-2"><dt className="text-slate-500">GST ({(payment.gstRateBps / 100).toFixed(0)}%)</dt><dd className="font-semibold">{formatInrFromPaise(payment.gstAmountPaise)}</dd></div>
                        <div className="flex justify-between gap-2"><dt className="text-slate-500">Total Payable</dt><dd className="font-black text-brand-800">{formatInrFromPaise(payment.expectedTotalPaise)}</dd></div>
                        <div className="flex justify-between gap-2"><dt className="text-slate-500">UTR / Transaction ID</dt><dd className="font-mono font-bold text-slate-900">{payment.utrNumber}</dd></div>
                        <div className="flex justify-between gap-2"><dt className="text-slate-500">Payment Date</dt><dd className="font-semibold">{payment.paymentDate}</dd></div>
                        <div className="flex justify-between gap-2"><dt className="text-slate-500">Payer Name</dt><dd className="font-semibold">{payment.payerName}</dd></div>
                      </dl>
                      <div className="flex flex-wrap gap-2 pt-2 border-t border-slate-100">
                        {payment.receipt ? (
                          <button
                            type="button"
                            onClick={() => setFilePreview({
                              title: `Payment Receipt — ${payment.receipt!.originalFilename}`,
                              url: `/api/admin/subscriptions/payments/${encodeURIComponent(payment.id)}/receipt`,
                              mediaType: payment.receipt!.mediaType,
                            })}
                            className="inline-flex items-center gap-1.5 rounded-xl bg-brand-700 px-3.5 py-2 text-xs font-extrabold text-white hover:bg-brand-600"
                          >
                            <Eye className="h-3.5 w-3.5" /> View Receipt
                          </button>
                        ) : (
                          <span className="text-[11px] text-amber-700 font-semibold self-center">No receipt file uploaded</span>
                        )}
                        <button
                          type="button"
                          onClick={() => setActiveTab('payment')}
                          className="rounded-xl border border-slate-200 px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50"
                        >
                          Manage Payment →
                        </button>
                      </div>
                    </div>
                  )}
                </section>
              </div>

              {/* Bottom Row: Website Information + Admin Remarks & Approval Actions */}
              <div className="grid gap-4 lg:grid-cols-2">
                <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                  <div className="mb-4 flex items-center gap-2 text-sm font-black text-eltnoy-navy-800">
                    <Globe2 className="h-4 w-4 text-brand-700" /> Website Information
                  </div>
                  <dl className="space-y-2 text-xs">
                    <div className="flex justify-between gap-2"><dt className="text-slate-500">Website Template</dt><dd className="font-bold text-slate-900">{TEMPLATE_BY_KEY[(website?.templateFamily as TemplateFamily) || 'premium_modern']?.name ?? website?.templateFamily ?? '—'}</dd></div>
                    <div className="flex justify-between gap-2">
                      <dt className="text-slate-500">Website Status</dt>
                      <dd><span className={`rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${statusPill(website?.publishStatus || 'draft')}`}>{prettyStatus(website?.publishStatus || 'draft')}</span></dd>
                    </div>
                    <div className="flex justify-between gap-2"><dt className="text-slate-500">Username</dt><dd className="font-mono font-semibold">{website?.username || '—'}</dd></div>
                    <div className="flex justify-between gap-2"><dt className="text-slate-500">Domain</dt><dd className="font-semibold text-brand-700">{website?.primaryDomain || '—'}</dd></div>
                    <div>
                      <div className="flex justify-between text-xs"><span className="text-slate-500">Completion</span><span className="font-bold text-emerald-700">{website?.completionPercent ?? 0}%</span></div>
                      <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-slate-100">
                        <div className="h-full rounded-full bg-emerald-500 transition-all" style={{ width: `${Math.min(100, website?.completionPercent ?? 0)}%` }} />
                      </div>
                    </div>
                  </dl>
                  <button
                    type="button"
                    onClick={() => setActiveTab('website')}
                    className="mt-4 inline-flex items-center gap-1.5 rounded-xl border border-brand-200 bg-brand-50/60 px-4 py-2 text-xs font-extrabold text-brand-700 hover:bg-brand-100"
                  >
                    View Website Preview →
                  </button>
                </section>

                <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm flex flex-col justify-between">
                  <div>
                    <div className="mb-3 flex items-center gap-2 text-sm font-black text-eltnoy-navy-800">
                      <MessageSquare className="h-4 w-4 text-brand-700" /> Admin Remarks
                    </div>
                    <textarea
                      rows={3}
                      value={remarks}
                      onChange={(e) => setRemarks(e.target.value)}
                      placeholder="Enter verification remarks, notes, or approval comments…"
                      className="w-full rounded-xl border border-slate-200 bg-slate-50/50 p-3 text-xs text-slate-800 outline-none focus:border-brand-600 focus:bg-white"
                    />
                  </div>
                  <div className="mt-4 flex flex-wrap gap-2.5">
                    <button
                      type="button"
                      disabled={busy || reg.accountStatus === 'approved'}
                      onClick={() => void handleApprove(false)}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-extrabold text-white shadow-sm hover:bg-emerald-700 disabled:opacity-50"
                    >
                      <CheckCircle2 className="h-4 w-4" /> {reg.accountStatus === 'approved' ? 'Approved' : 'Approve Registration'}
                    </button>
                    <button
                      type="button"
                      disabled={busy || reg.accountStatus === 'rejected'}
                      onClick={() => setRejectModal({ open: true, reason: remarks })}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-rose-300 bg-rose-50 px-4 py-2.5 text-xs font-extrabold text-rose-700 hover:bg-rose-100 disabled:opacity-50"
                    >
                      <XCircle className="h-4 w-4" /> Reject Registration
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => setChangesModal({ open: true, affectedItems: reg.requestedChanges ?? [], remarks })}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-300 bg-indigo-50 px-4 py-2.5 text-xs font-extrabold text-indigo-700 hover:bg-indigo-100 disabled:opacity-50"
                    >
                      <RotateCcw className="h-4 w-4" /> Request Changes
                    </button>
                  </div>
                </section>
              </div>
            </div>
          )}

          {/* =============================================================== */}
          {/* TAB 2: DOCUMENTS                                                */}
          {/* =============================================================== */}
          {activeTab === 'documents' && (
            <div className="space-y-4">
              <div className="rounded-2xl border border-slate-200 bg-white overflow-hidden shadow-sm">
                <div className="border-b border-slate-200 px-5 py-4 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-black text-eltnoy-navy-800">Submitted Registration Documents ({docs.length})</h3>
                    <p className="text-xs text-slate-500">Preview, download, and individually verify or reject each document. Uploaded documents are never auto-verified.</p>
                  </div>
                </div>
                {docs.length === 0 ? (
                  <div className="p-10 text-center text-sm text-slate-500">No documents have been uploaded yet.</div>
                ) : (
                  <div className="divide-y divide-slate-100">
                    {docs.map((doc) => {
                      const contentUrl = `/api/admin/institution-documents/versions/${encodeURIComponent(doc.versionId)}/content`;
                      return (
                        <div key={doc.versionId} className="flex flex-wrap items-center justify-between gap-4 p-4 hover:bg-slate-50/70">
                          <div className="flex items-start gap-3 min-w-0">
                            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-indigo-50/60 text-brand-700">
                              {doc.mediaType.startsWith('image/') ? <ImageIcon className="h-5 w-5" /> : <FileText className="h-5 w-5" />}
                            </div>
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-2">
                                <p className="text-sm font-extrabold text-eltnoy-navy-800">{doc.category}</p>
                                <span className={`rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${statusPill(doc.status)}`}>
                                  {prettyStatus(doc.status)}
                                </span>
                                <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] font-bold text-slate-600">v{doc.versionNumber}</span>
                              </div>
                              <p className="mt-0.5 truncate text-xs text-slate-600">
                                {doc.originalFilename} · {fmtSize(doc.fileSizeBytes)} · {doc.mediaType} · Uploaded {fmtDate(doc.uploadedAt)}
                              </p>
                              {doc.latestReview && (
                                <p className="mt-1 text-xs text-slate-500">
                                  Latest remark: <span className="font-semibold text-slate-700">{doc.latestReview.remarks}</span> ({doc.latestReview.reviewerName || 'Super Admin'}, {fmtDate(doc.latestReview.reviewedAt)})
                                </p>
                              )}
                            </div>
                          </div>
                          <div className="flex flex-wrap items-center gap-2">
                            <button
                              type="button"
                              onClick={() => setFilePreview({ title: `${doc.category} — ${doc.originalFilename}`, url: contentUrl, mediaType: doc.mediaType })}
                              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-50"
                            >
                              <Eye className="h-3.5 w-3.5" /> Preview
                            </button>
                            <a
                              href={contentUrl}
                              download={doc.originalFilename}
                              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-50"
                            >
                              <Download className="h-3.5 w-3.5" /> Download
                            </a>
                            <button
                              type="button"
                              disabled={busy || doc.status === 'verified'}
                              onClick={() => void handleDocDecision(doc, 'verified')}
                              className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-emerald-700 disabled:opacity-40"
                            >
                              <CheckCircle2 className="h-3.5 w-3.5" /> Verify
                            </button>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => setDocActionModal({ doc, mode: 'rejected', reason: '' })}
                              className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-bold text-rose-700 hover:bg-rose-100 disabled:opacity-40"
                            >
                              <XCircle className="h-3.5 w-3.5" /> Reject
                            </button>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => setDocActionModal({ doc, mode: 'reupload_requested', reason: '' })}
                              className="inline-flex items-center gap-1 rounded-lg border border-amber-200 bg-amber-50 px-3 py-1.5 text-xs font-bold text-amber-800 hover:bg-amber-100 disabled:opacity-40"
                            >
                              <RotateCcw className="h-3.5 w-3.5" /> Request Re-upload
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {detail.missingMandatoryCategories.length > 0 && (
                <div className="rounded-2xl border border-amber-200 bg-amber-50/80 p-4">
                  <p className="flex items-center gap-2 text-xs font-extrabold text-amber-900">
                    <AlertCircle className="h-4 w-4" /> Missing Mandatory Document Categories ({detail.missingMandatoryCategories.length})
                  </p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {detail.missingMandatoryCategories.map((cat) => (
                      <span key={cat} className="rounded-full border border-amber-300 bg-white px-3 py-1 text-xs font-semibold text-amber-900">{cat}</span>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* =============================================================== */}
          {/* TAB 3: PAYMENT DETAILS                                          */}
          {/* =============================================================== */}
          {activeTab === 'payment' && (
            <div className="space-y-4">
              {!payment ? (
                <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center">
                  <CreditCard className="mx-auto h-10 w-10 text-slate-300" />
                  <p className="mt-3 text-sm font-bold text-slate-700">Payment details not submitted.</p>
                  <p className="mt-1 text-xs text-slate-500">This organisation has not submitted a registration subscription payment record yet.</p>
                </div>
              ) : (
                <div className="grid gap-5 lg:grid-cols-[1.2fr_1fr]">
                  <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
                      <div>
                        <h3 className="text-base font-black text-eltnoy-navy-800">{payment.packageName}</h3>
                        <p className="font-mono text-xs text-slate-500">{payment.paymentReference} · Invoice {payment.invoiceNumber}</p>
                      </div>
                      <span className={`rounded-full border px-3 py-1 text-xs font-extrabold ${statusPill(payment.status)}`}>
                        {prettyStatus(payment.status)}
                      </span>
                    </div>

                    <dl className="grid gap-3 sm:grid-cols-2 text-xs">
                      <div className="rounded-xl bg-slate-50 p-3"><dt className="text-slate-500">Registration Fee</dt><dd className="mt-1 text-sm font-black text-slate-900">{formatInrFromPaise(payment.baseFeePaise)}</dd></div>
                      <div className="rounded-xl bg-slate-50 p-3"><dt className="text-slate-500">GST ({(payment.gstRateBps / 100).toFixed(0)}%)</dt><dd className="mt-1 text-sm font-black text-slate-900">{formatInrFromPaise(payment.gstAmountPaise)}</dd></div>
                      <div className="rounded-xl bg-indigo-50/70 p-3"><dt className="text-indigo-700">Total Payable</dt><dd className="mt-1 text-base font-black text-brand-800">{formatInrFromPaise(payment.expectedTotalPaise)}</dd></div>
                      <div className={`rounded-xl p-3 ${payment.submittedAmountPaise === payment.expectedTotalPaise ? 'bg-emerald-50' : 'bg-amber-50'}`}>
                        <dt className="text-slate-600">Amount Submitted</dt>
                        <dd className="mt-1 text-base font-black text-slate-900">{formatInrFromPaise(payment.submittedAmountPaise)}</dd>
                      </div>
                    </dl>

                    <dl className="space-y-2 border-t border-slate-100 pt-3 text-xs">
                      <div className="flex justify-between"><dt className="text-slate-500">UPI ID Used</dt><dd className="font-mono font-bold">{payment.upiIdUsed}</dd></div>
                      <div className="flex justify-between"><dt className="text-slate-500">UTR / Transaction ID</dt><dd className="font-mono font-bold text-brand-700">{payment.utrNumber}</dd></div>
                      <div className="flex justify-between"><dt className="text-slate-500">Payment Date</dt><dd className="font-semibold">{payment.paymentDate}</dd></div>
                      <div className="flex justify-between"><dt className="text-slate-500">Payer Name</dt><dd className="font-semibold">{payment.payerName}</dd></div>
                      <div className="flex justify-between"><dt className="text-slate-500">Submitted At</dt><dd className="font-semibold">{fmtDate(payment.createdAt)}</dd></div>
                      {payment.verifiedAt && <div className="flex justify-between"><dt className="text-slate-500">Verified By / At</dt><dd className="font-semibold">{payment.verifiedByName || 'Super Admin'} · {fmtDate(payment.verifiedAt)}</dd></div>}
                      {payment.rejectionReason && <div className="rounded-lg bg-rose-50 p-2.5 text-rose-800"><strong>Reason:</strong> {payment.rejectionReason}</div>}
                    </dl>

                    {payment.status === 'pending_verification' && (
                      <div className="flex flex-wrap gap-2.5 border-t border-slate-100 pt-4">
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handlePaymentVerify(payment)}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-extrabold text-white hover:bg-emerald-700 disabled:opacity-50"
                        >
                          <CheckCircle2 className="h-4 w-4" /> Verify Payment
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => setPayActionModal({ payment, mode: 'reject', reason: '' })}
                          className="inline-flex items-center gap-1.5 rounded-xl border border-rose-300 bg-rose-50 px-4 py-2.5 text-xs font-extrabold text-rose-700 hover:bg-rose-100"
                        >
                          <XCircle className="h-4 w-4" /> Reject Payment
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => setPayActionModal({ payment, mode: 'request-resubmission', reason: '' })}
                          className="inline-flex items-center gap-1.5 rounded-xl border border-amber-300 bg-amber-50 px-4 py-2.5 text-xs font-extrabold text-amber-800 hover:bg-amber-100"
                        >
                          <RotateCcw className="h-4 w-4" /> Request Resubmission
                        </button>
                      </div>
                    )}
                  </section>

                  <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm flex flex-col justify-between">
                    <div>
                      <h3 className="text-sm font-black text-eltnoy-navy-800">Uploaded Payment Receipt</h3>
                      {payment.receipt ? (
                        <div className="mt-3 space-y-3">
                          <div className="overflow-hidden rounded-xl border border-slate-200 bg-slate-50 flex items-center justify-center min-h-[220px]">
                            {payment.receipt.mediaType.startsWith('image/') ? (
                              <img
                                src={`/api/admin/subscriptions/payments/${encodeURIComponent(payment.id)}/receipt`}
                                alt="Payment receipt"
                                className="max-h-72 w-full object-contain"
                              />
                            ) : (
                              <div className="p-8 text-center">
                                <FileText className="mx-auto h-10 w-10 text-brand-700" />
                                <p className="mt-2 text-xs font-bold text-slate-700">{payment.receipt.originalFilename}</p>
                              </div>
                            )}
                          </div>
                          <p className="text-xs text-slate-500">
                            {payment.receipt.originalFilename} · {fmtSize(payment.receipt.sizeBytes)} · Uploaded {fmtDate(payment.receipt.createdAt)}
                          </p>
                          <div className="flex gap-2">
                            <button
                              type="button"
                              onClick={() => setFilePreview({
                                title: `Payment Receipt — ${payment.receipt!.originalFilename}`,
                                url: `/api/admin/subscriptions/payments/${encodeURIComponent(payment.id)}/receipt`,
                                mediaType: payment.receipt!.mediaType,
                              })}
                              className="inline-flex items-center gap-1.5 rounded-xl bg-brand-700 px-3.5 py-2 text-xs font-bold text-white hover:bg-brand-600"
                            >
                              <Eye className="h-3.5 w-3.5" /> Full Preview
                            </button>
                            <a
                              href={`/api/admin/subscriptions/payments/${encodeURIComponent(payment.id)}/receipt`}
                              download={payment.receipt.originalFilename}
                              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3.5 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50"
                            >
                              <Download className="h-3.5 w-3.5" /> Download
                            </a>
                          </div>
                        </div>
                      ) : (
                        <div className="mt-4 rounded-xl border border-dashed border-slate-200 bg-slate-50 p-8 text-center text-xs text-slate-500">
                          No receipt screenshot or PDF was uploaded with this payment.
                        </div>
                      )}
                    </div>
                  </section>
                </div>
              )}
            </div>
          )}

          {/* =============================================================== */}
          {/* TAB 4: WEBSITE PREVIEW                                          */}
          {/* =============================================================== */}
          {activeTab === 'website' && website && (
            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
                <div>
                  <h3 className="text-base font-black text-eltnoy-navy-800">{website.title}</h3>
                  <p className="text-xs text-slate-500">
                    {website.organizationTypeName} ({website.organizationTypeCode}) · Template: {TEMPLATE_BY_KEY[(website.templateFamily as TemplateFamily) || 'premium_modern']?.name ?? website.templateFamily}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <span className={`rounded-full border px-3 py-1 text-xs font-bold ${statusPill(website.publishStatus)}`}>
                    {prettyStatus(website.publishStatus)}
                  </span>
                  {website.username && (
                    <a
                      href={siteUrl(website.username)}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1.5 rounded-xl bg-brand-700 px-4 py-2 text-xs font-extrabold text-white hover:bg-brand-600"
                    >
                      Open Public Preview <ExternalLink className="h-3.5 w-3.5" />
                    </a>
                  )}
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-4 text-xs">
                <div className="rounded-xl bg-slate-50 p-3.5"><span className="text-slate-500 block">Username</span><strong className="mt-1 block font-mono text-slate-900">{website.username || 'Not reserved'}</strong></div>
                <div className="rounded-xl bg-slate-50 p-3.5"><span className="text-slate-500 block">Primary Domain</span><strong className="mt-1 block text-brand-700">{website.primaryDomain || '—'}</strong></div>
                <div className="rounded-xl bg-slate-50 p-3.5"><span className="text-slate-500 block">Website Completion</span><strong className="mt-1 block text-emerald-700">{website.completionPercent}%</strong></div>
                <div className="rounded-xl bg-slate-50 p-3.5"><span className="text-slate-500 block">Uploaded Media</span><strong className="mt-1 block text-slate-900">{website.media.length} file(s)</strong></div>
              </div>

              {website.about && (
                <div className="rounded-xl border border-slate-100 bg-slate-50/70 p-4 text-xs text-slate-700">
                  <p className="font-bold text-slate-900 mb-1">About Organization</p>
                  {website.about}
                </div>
              )}

              {website.media.length > 0 && (
                <div>
                  <p className="mb-2 text-xs font-bold text-slate-700">Uploaded Website Images</p>
                  <div className="grid gap-3 sm:grid-cols-4">
                    {website.media.map((m) => {
                      const mUrl = `/api/admin/websites/${encodeURIComponent(reg.instituteId)}/media/${encodeURIComponent(m.id)}/content`;
                      return (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => setFilePreview({ title: `Website ${m.kind}`, url: mUrl, mediaType: m.mediaType })}
                          className="overflow-hidden rounded-xl border border-slate-200 bg-slate-50 text-left hover:border-brand-400"
                        >
                          <img src={mUrl} alt={m.kind} className="h-28 w-full object-cover" />
                          <p className="px-2.5 py-1.5 text-[11px] font-bold capitalize text-slate-700">{m.kind}</p>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* =============================================================== */}
          {/* TAB 5: ACTIVITY & FORMS HISTORY                                 */}
          {/* =============================================================== */}
          {activeTab === 'activity' && (
            <div className="space-y-5">
              {/* Exams, Scholarship & Recruitment Forms created by this institute */}
              <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
                <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-black text-eltnoy-navy-800">
                      Exams, Scholarship &amp; Application Forms Created ({instituteExams.length + instituteListings.length})
                    </h3>
                    <p className="text-xs text-slate-500">
                      Every examination, scholarship, admission, recruitment form and public listing created by this organisation.
                    </p>
                  </div>
                </div>

                {instituteExams.length === 0 && instituteListings.length === 0 ? (
                  <p className="rounded-xl border border-dashed border-slate-200 bg-slate-50 p-5 text-xs text-slate-500">
                    This organisation has not created any examination or scholarship forms yet.
                  </p>
                ) : (
                  <div className="space-y-4">
                    {instituteExams.length > 0 && (
                      <div className="overflow-x-auto">
                        <table className="w-full min-w-[720px] text-left text-xs">
                          <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold uppercase text-slate-500">
                            <tr>
                              <th className="px-3 py-2.5">Form / Exam</th>
                              <th className="px-3 py-2.5">Dates</th>
                              <th className="px-3 py-2.5">Fee</th>
                              <th className="px-3 py-2.5">Apps</th>
                              <th className="px-3 py-2.5">ELTNOY Status</th>
                              <th className="px-3 py-2.5">Personal Website</th>
                              <th className="px-3 py-2.5">Created</th>
                              <th className="px-3 py-2.5 text-right">Action</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {instituteExams.map((ex) => (
                              <tr key={ex.id} className="hover:bg-slate-50/70">
                                <td className="px-3 py-2.5">
                                  <p className="font-bold text-slate-900">{ex.title}</p>
                                  <p className="text-[11px] text-slate-500">{ex.examCode} · {ex.category} · {ex.mode}</p>
                                </td>
                                <td className="px-3 py-2.5 text-[11px] text-slate-600">
                                  Apply: {ex.appOpenDate || '—'} to {ex.appCloseDate || '—'}<br />
                                  Exam: {ex.examDate || '—'}
                                </td>
                                <td className="px-3 py-2.5 font-semibold text-slate-700">{formatInrFromPaise(ex.feePaise)}</td>
                                <td className="px-3 py-2.5 font-semibold text-slate-700">{ex.applicationCount}</td>
                                <td className="px-3 py-2.5">
                                  <span className={`inline-flex rounded-full border px-2 py-0.5 text-[11px] font-bold ${statusPill(ex.lifecycleStatus === 'published' || ex.lifecycleStatus === 'registration_open' ? 'approved' : ex.lifecycleStatus)}`}>
                                    {prettyStatus(ex.lifecycleStatus)}
                                  </span>
                                </td>
                                <td className="px-3 py-2.5">
                                  <span className={`inline-flex rounded-full border px-2 py-0.5 text-[11px] font-bold ${ex.showOnPersonalWebsite ? 'border-emerald-200 bg-emerald-50 text-emerald-700' : 'border-slate-200 bg-slate-100 text-slate-600'}`}>
                                    {ex.showOnPersonalWebsite ? 'Allowed' : 'Hidden'}
                                  </span>
                                </td>
                                <td className="px-3 py-2.5 text-[11px] text-slate-500">{fmtDate(ex.createdAt)}</td>
                                <td className="px-3 py-2.5 text-right">
                                  {ex.lifecycleStatus === 'published' ? (
                                    <button
                                      type="button"
                                      disabled={busy}
                                      onClick={() => void handleExamPublishDecision(ex.id, ex.examCode, 'unpublish')}
                                      className="rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1 text-[11px] font-bold text-rose-700 hover:bg-rose-100 disabled:opacity-50"
                                    >
                                      Unpublish
                                    </button>
                                  ) : ex.lifecycleStatus === 'approved' ? (
                                    <button
                                      type="button"
                                      disabled={busy}
                                      onClick={() => void handleExamPublishDecision(ex.id, ex.examCode, 'publish')}
                                      className="rounded-lg bg-emerald-600 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-emerald-700 disabled:opacity-50"
                                    >
                                      Publish Live
                                    </button>
                                  ) : (
                                    <span className="text-[11px] text-slate-400">—</span>
                                  )}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}

                    {instituteListings.length > 0 && (
                      <div className="rounded-xl border border-slate-200 bg-slate-50/50 p-3.5">
                        <p className="mb-2 text-xs font-bold text-slate-700">Public External Listings ({instituteListings.length})</p>
                        <div className="space-y-2">
                          {instituteListings.map((l) => (
                            <div key={l.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-white px-3 py-2 text-xs border border-slate-100">
                              <div>
                                <p className="font-bold text-slate-900">{l.title}</p>
                                <p className="text-[11px] text-slate-500">{prettyStatus(l.formType)} · Deadline: {l.applicationDeadline || '—'}</p>
                              </div>
                              <span className={`rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${statusPill(l.status)}`}>{prettyStatus(l.status)}</span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Complete Chronological Institute Activity Log */}
              <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
                <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="text-sm font-black text-eltnoy-navy-800">Complete Organisation Activity History</h3>
                    <p className="text-xs text-slate-500">All forms created, website updates, document uploads, payments, and review actions.</p>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {([
                      ['all', `All (${activity.length})`],
                      ['exam', 'Exams & Forms'],
                      ['website', 'Website'],
                      ['document', 'Documents'],
                      ['payment', 'Payments'],
                      ['workspace', 'Workspace'],
                      ['status', 'Account & Reg'],
                    ] as const).map(([key, label]) => (
                      <button
                        key={key}
                        type="button"
                        onClick={() => setActivityFilter(key)}
                        className={`rounded-lg px-2.5 py-1 text-[11px] font-bold transition ${activityFilter === key ? 'bg-brand-700 text-white' : 'border border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100'}`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>

                {filteredActivity.length === 0 ? (
                  <p className="text-xs text-slate-500">No activity recorded for this category yet.</p>
                ) : (
                  <ol className="relative space-y-4 border-l-2 border-indigo-100 pl-5">
                    {filteredActivity.map((ev) => {
                      const sourceBadge: Record<string, string> = {
                        exam: 'border-purple-200 bg-purple-50 text-purple-800',
                        website: 'border-sky-200 bg-sky-50 text-sky-800',
                        document: 'border-amber-200 bg-amber-50 text-amber-800',
                        payment: 'border-emerald-200 bg-emerald-50 text-emerald-800',
                        workspace: 'border-indigo-200 bg-indigo-50 text-indigo-800',
                        status: 'border-slate-200 bg-slate-100 text-slate-700',
                        registration: 'border-slate-200 bg-slate-100 text-slate-700',
                      };
                      const sourceLabel: Record<string, string> = {
                        exam: 'Exam / Form',
                        website: 'Website',
                        document: 'Document',
                        payment: 'Payment',
                        workspace: 'Workspace',
                        status: 'Account Status',
                        registration: 'Registration',
                      };
                      return (
                        <li key={ev.id} className="relative">
                          <span className="absolute -left-[27px] top-1 h-3 w-3 rounded-full border-2 border-white bg-brand-600 shadow" />
                          <div className="rounded-xl border border-slate-100 bg-slate-50/70 p-3.5">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className={`rounded-full border px-2 py-0.5 text-[10px] font-bold ${sourceBadge[ev.source] ?? 'border-slate-200 bg-slate-100 text-slate-700'}`}>
                                  {sourceLabel[ev.source] ?? prettyStatus(ev.source)}
                                </span>
                                <span className="text-xs font-extrabold text-eltnoy-navy-800">{prettyStatus(ev.action.replace(/\./g, '_'))}</span>
                              </div>
                              <span className="text-[11px] text-slate-400">{fmtDate(ev.createdAt)}</span>
                            </div>
                            <p className="mt-1 text-xs text-slate-700">{ev.summary}</p>
                            <p className="mt-1 text-[11px] text-slate-500">
                              By <strong className="text-slate-700">{ev.actorName || prettyStatus(ev.actorRole)}</strong> · {prettyStatus(ev.actorRole)}
                            </p>
                          </div>
                        </li>
                      );
                    })}
                  </ol>
                )}
              </div>
            </div>
          )}
        </>
      )}

      {/* FILE / RECEIPT PREVIEW MODAL */}
      {filePreview && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4" onMouseDown={(e) => { if (e.target === e.currentTarget) setFilePreview(null); }}>
          <div className="flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
            <div className="flex items-center justify-between gap-3 border-b border-slate-200 px-5 py-3.5">
              <h3 className="truncate text-sm font-extrabold text-eltnoy-navy-800">{filePreview.title}</h3>
              <div className="flex items-center gap-2">
                <a href={filePreview.url} download className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-50">
                  <Download className="h-3.5 w-3.5" /> Download
                </a>
                <button type="button" onClick={() => setFilePreview(null)} className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100">
                  <X className="h-5 w-5" />
                </button>
              </div>
            </div>
            <div className="flex min-h-[300px] flex-1 items-center justify-center overflow-auto bg-slate-100 p-4">
              {filePreview.mediaType === 'application/pdf' ? (
                <iframe title={filePreview.title} src={filePreview.url} className="h-[75vh] w-full rounded-xl bg-white" />
              ) : (
                <img src={filePreview.url} alt={filePreview.title} className="max-h-[75vh] max-w-full rounded-xl object-contain" />
              )}
            </div>
          </div>
        </div>
      )}

      {/* DOCUMENT REJECT / REQUEST RE-UPLOAD MODAL */}
      {docActionModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl space-y-4">
            <h3 className="text-base font-black text-eltnoy-navy-800">
              {docActionModal.mode === 'rejected' ? 'Reject Document' : 'Request Document Re-upload'}
            </h3>
            <p className="text-xs text-slate-600">{docActionModal.doc.category} ({docActionModal.doc.originalFilename})</p>
            <textarea
              rows={3}
              value={docActionModal.reason}
              onChange={(e) => setDocActionModal({ ...docActionModal, reason: e.target.value })}
              placeholder="Enter clear reason (at least 5 characters)…"
              className="w-full rounded-xl border border-slate-200 p-3 text-xs outline-none focus:border-brand-600"
            />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setDocActionModal(null)} className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-bold text-slate-700">Cancel</button>
              <button
                type="button"
                disabled={busy || docActionModal.reason.trim().length < 5}
                onClick={() => void handleDocDecision(docActionModal.doc, docActionModal.mode, docActionModal.reason.trim())}
                className="rounded-xl bg-rose-600 px-4 py-2 text-xs font-extrabold text-white hover:bg-rose-700 disabled:opacity-50"
              >
                Confirm
              </button>
            </div>
          </div>
        </div>
      )}

      {/* PAYMENT REJECT / RESUBMISSION MODAL */}
      {payActionModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl space-y-4">
            <h3 className="text-base font-black text-eltnoy-navy-800">
              {payActionModal.mode === 'reject' ? 'Reject Payment' : 'Request Payment Resubmission'}
            </h3>
            <textarea
              rows={3}
              value={payActionModal.reason}
              onChange={(e) => setPayActionModal({ ...payActionModal, reason: e.target.value })}
              placeholder="Enter reason (at least 5 characters)…"
              className="w-full rounded-xl border border-slate-200 p-3 text-xs outline-none focus:border-brand-600"
            />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setPayActionModal(null)} className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-bold text-slate-700">Cancel</button>
              <button
                type="button"
                disabled={busy || payActionModal.reason.trim().length < 5}
                onClick={() => void handlePaymentNegative()}
                className="rounded-xl bg-rose-600 px-4 py-2 text-xs font-extrabold text-white hover:bg-rose-700 disabled:opacity-50"
              >
                Confirm
              </button>
            </div>
          </div>
        </div>
      )}

      {/* REJECT REGISTRATION MODAL */}
      {rejectModal.open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl space-y-4">
            <h3 className="text-base font-black text-rose-700">Reject Organisation Registration</h3>
            <p className="text-xs text-slate-600">Provide a clear reason (minimum 10 characters). This will be logged and sent to the institute.</p>
            <textarea
              rows={3}
              value={rejectModal.reason}
              onChange={(e) => setRejectModal({ ...rejectModal, reason: e.target.value })}
              placeholder="Reason for rejecting registration…"
              className="w-full rounded-xl border border-slate-200 p-3 text-xs outline-none focus:border-rose-500"
            />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setRejectModal({ open: false, reason: '' })} className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-bold text-slate-700">Cancel</button>
              <button
                type="button"
                disabled={busy || rejectModal.reason.trim().length < 10}
                onClick={() => void handleReject()}
                className="rounded-xl bg-rose-600 px-4 py-2 text-xs font-extrabold text-white hover:bg-rose-700 disabled:opacity-50"
              >
                Confirm Rejection
              </button>
            </div>
          </div>
        </div>
      )}

      {/* REQUEST CHANGES MODAL */}
      {changesModal.open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
          <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-2xl space-y-4">
            <h3 className="text-base font-black text-eltnoy-navy-800">Request Changes from Organisation</h3>
            <p className="text-xs text-slate-600">Select the affected documents or sections and provide instructions so the organisation can update only what is needed.</p>
            <div className="flex flex-wrap gap-2">
              {['Registration Certificate', 'PAN Card', 'Address Proof', 'Authorized Person’s ID Proof', 'Affiliation / Recognition Certificate', 'Organisation Logo', 'Payment Receipt / UTR', 'Organisation Profile Details'].map((item) => {
                const active = changesModal.affectedItems.includes(item);
                return (
                  <button
                    key={item}
                    type="button"
                    onClick={() => setChangesModal((cur) => ({
                      ...cur,
                      affectedItems: active ? cur.affectedItems.filter((x) => x !== item) : [...cur.affectedItems, item],
                    }))}
                    className={`rounded-full border px-3 py-1 text-xs font-bold transition ${active ? 'border-brand-600 bg-brand-600 text-white' : 'border-slate-200 bg-slate-50 text-slate-700'}`}
                  >
                    {item}
                  </button>
                );
              })}
            </div>
            <textarea
              rows={3}
              value={changesModal.remarks}
              onChange={(e) => setChangesModal({ ...changesModal, remarks: e.target.value })}
              placeholder="Explain clearly what the organisation needs to correct or re-upload…"
              className="w-full rounded-xl border border-slate-200 p-3 text-xs outline-none focus:border-brand-600"
            />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setChangesModal({ open: false, affectedItems: [], remarks: '' })} className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-bold text-slate-700">Cancel</button>
              <button
                type="button"
                disabled={busy || changesModal.remarks.trim().length < 5}
                onClick={() => void handleRequestChanges()}
                className="rounded-xl bg-brand-700 px-4 py-2 text-xs font-extrabold text-white hover:bg-brand-600 disabled:opacity-50"
              >
                Send Change Request
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
