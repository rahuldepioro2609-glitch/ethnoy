import React, { useEffect, useMemo, useState } from 'react';
import {
  Building2,
  CheckCircle2,
  Clock,
  Download,
  Eye,
  FileText,
  RefreshCw,
  Search,
  ShieldAlert,
  XCircle,
} from 'lucide-react';
import { apiRequest } from '../api';
import { SUPER_ADMIN_ONLY_TEXT } from '../utils/adminPermissions';
import {
  ALL_DOCUMENT_CATEGORIES,
  INSTITUTION_DOCUMENT_CATEGORIES,
  type InstitutionDocumentCategory,
} from '../utils/institutionDocuments';
import { DOCUMENT_STATUS_LABEL, allowedDocumentDecisions, istToday } from '../utils/instituteSettings';

type DocumentPolicy = {
  categories: readonly InstitutionDocumentCategory[];
  uploadEnabled: boolean;
  maxBytes: number | null;
  maxDocumentsPerCategory: number | null;
  allowedMediaTypes: string[];
  categoryCardinality: 'single' | 'multiple' | null;
  replacementEnabled: boolean;
  maxVersionsPerDocument: number | null;
  reviewDecisionCodes: string[];
};

type DocumentReview = {
  id: string;
  decision_code: string | null;
  decision?: 'under_review' | 'verified' | 'rejected' | null;
  valid_till?: string | null;
  reviewer_remarks: string;
  reviewed_at: string;
  reviewer_name: string;
};

type DocumentVersion = {
  version_id: string;
  document_id: string;
  institution_id: string;
  category: InstitutionDocumentCategory;
  version_number: number;
  detected_media_type: string;
  file_size_bytes: number;
  uploaded_at: string;
  institution_name?: string;
  institution_login_id?: string;
  reviews: DocumentReview[];
};

type InstituteDocSummary = {
  instituteId: string;
  loginId: string;
  displayName: string;
  instituteCode: string | null;
  organizationTypeName: string;
  accountStatus: string;
  reviewStatus: string;
  documents: {
    total: number;
    verified: number;
    rejected: number;
    pending: number;
  };
};

interface InstitutionDocumentManagementProps {
  role: 'center' | 'official';
  canOpenDocuments?: boolean;
  canReviewDocuments?: boolean;
}

function formatBytes(value: number): string {
  if (value < 1024) return `${value} bytes`;
  if (value < 1024 * 1024) return `${(value / 1024).toFixed(1)} KB`;
  return `${(value / (1024 * 1024)).toFixed(1)} MB`;
}

function fileExtension(mediaType: string): string {
  if (mediaType === 'application/pdf') return 'pdf';
  if (mediaType === 'image/png') return 'png';
  if (mediaType === 'image/jpeg') return 'jpg';
  return 'document';
}

function currentVersionStatus(version: DocumentVersion): 'pending' | 'under_review' | 'verified' | 'rejected' {
  const latestDecision = version.reviews.find((review) => review.decision)?.decision;
  if (latestDecision === 'verified' || latestDecision === 'rejected' || latestDecision === 'under_review') {
    return latestDecision;
  }
  return 'pending';
}

function statusBadgeClass(status: 'pending' | 'under_review' | 'verified' | 'rejected'): string {
  if (status === 'verified') return 'bg-emerald-50 text-emerald-700 border-emerald-200';
  if (status === 'rejected') return 'bg-rose-50 text-rose-700 border-rose-200';
  if (status === 'under_review') return 'bg-sky-50 text-sky-700 border-sky-200';
  return 'bg-amber-50 text-amber-800 border-amber-200';
}

function statusLabel(status: 'pending' | 'under_review' | 'verified' | 'rejected'): string {
  if (status === 'verified') return 'Verified';
  if (status === 'rejected') return 'Rejected';
  if (status === 'under_review') return 'Under Review';
  return 'Pending Review';
}

async function fetchDocumentBlob(version: DocumentVersion, isOfficial: boolean): Promise<Blob> {
  const endpoint = isOfficial
    ? `/api/admin/institution-documents/versions/${encodeURIComponent(version.version_id)}/content`
    : `/api/center/documents/versions/${encodeURIComponent(version.version_id)}/content`;
  const response = await fetch(endpoint, { credentials: 'same-origin' });
  if (!response.ok) {
    let message = `Document retrieval failed (${response.status}).`;
    try {
      const body = await response.json() as { error?: string };
      if (body.error) message = body.error;
    } catch {
      // Preserve the HTTP status when the server does not return JSON.
    }
    throw new Error(message);
  }
  const blob = await response.blob();
  if (blob.type !== version.detected_media_type) {
    throw new Error('The retrieved document type did not match its stored metadata.');
  }
  return blob;
}

function uploadDocument(
  endpoint: string,
  file: File,
  onProgress: (percentage: number) => void,
): Promise<void> {
  return new Promise((resolve, reject) => {
    const request = new XMLHttpRequest();
    request.open(endpoint.startsWith('/api/center/documents/') ? 'PUT' : 'POST', endpoint);
    request.withCredentials = true;
    request.setRequestHeader('Content-Type', 'application/octet-stream');
    request.upload.onprogress = (event) => {
      if (event.lengthComputable) onProgress(Math.round((event.loaded / event.total) * 100));
    };
    request.onerror = () => reject(new Error('The document upload could not reach the server.'));
    request.onabort = () => reject(new Error('The document upload was cancelled.'));
    request.onload = () => {
      if (request.status >= 200 && request.status < 300) {
        onProgress(100);
        resolve();
        return;
      }
      let message = `Document upload failed (${request.status}).`;
      try {
        const body = JSON.parse(request.responseText) as { error?: string };
        if (body.error) message = body.error;
      } catch {
        // Preserve the HTTP status when the server does not return JSON.
      }
      reject(new Error(message));
    };
    request.send(file);
  });
}

export const InstitutionDocumentManagement: React.FC<InstitutionDocumentManagementProps> = ({
  role,
  canOpenDocuments = false,
  canReviewDocuments = false,
}) => {
  const isOfficial = role === 'official';
  const canOpenContent = isOfficial ? canOpenDocuments : true;
  const canRecordReviews = isOfficial && canReviewDocuments;
  const policyPath = isOfficial
    ? '/api/admin/institution-documents/policy'
    : '/api/center/documents/policy';
  const documentsPath = isOfficial
    ? '/api/admin/institution-documents'
    : '/api/center/documents';

  const [policy, setPolicy] = useState<DocumentPolicy | null>(null);
  const [documents, setDocuments] = useState<DocumentVersion[]>([]);
  const [institutes, setInstitutes] = useState<InstituteDocSummary[]>([]);
  const [policyLoading, setPolicyLoading] = useState(true);
  const [documentsLoading, setDocumentsLoading] = useState(true);
  const [policyError, setPolicyError] = useState<string | null>(null);
  const [documentsError, setDocumentsError] = useState<string | null>(null);
  const [uploadingCategory, setUploadingCategory] = useState<string | null>(null);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [savingReview, setSavingReview] = useState<string | null>(null);
  const [reviewError, setReviewError] = useState<string | null>(null);
  const [preview, setPreview] = useState<{ url: string; mediaType: string; title: string } | null>(null);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'pending' | 'under_review' | 'verified' | 'rejected'>('all');
  const [activeView, setActiveView] = useState<'documents' | 'institutes'>('documents');
  const [verdicts, setVerdicts] = useState<Record<string, { decision: string; reason: string; validTill: string }>>({});

  const loadPolicy = async () => {
    setPolicyLoading(true);
    setPolicyError(null);
    try {
      setPolicy(await apiRequest<DocumentPolicy>(policyPath));
    } catch (loadError) {
      setPolicyError(loadError instanceof Error ? loadError.message : 'Could not load document policy.');
    } finally {
      setPolicyLoading(false);
    }
  };

  const loadDocuments = async () => {
    setDocumentsLoading(true);
    setDocumentsError(null);
    try {
      const [docsRes, regsRes] = await Promise.all([
        apiRequest<{ documents: DocumentVersion[] }>(documentsPath),
        isOfficial && canReviewDocuments
          ? apiRequest<{ registrations: InstituteDocSummary[] }>('/api/admin/registrations').catch(() => ({ registrations: [] }))
          : Promise.resolve({ registrations: [] as InstituteDocSummary[] }),
      ]);
      setDocuments(docsRes.documents);
      setInstitutes(regsRes.registrations);
    } catch (loadError) {
      setDocumentsError(loadError instanceof Error ? loadError.message : 'Could not load organisation documents.');
    } finally {
      setDocumentsLoading(false);
    }
  };

  useEffect(() => {
    void loadPolicy();
    void loadDocuments();
  }, [policyPath, documentsPath]);

  useEffect(() => () => {
    if (preview) URL.revokeObjectURL(preview.url);
  }, [preview]);

  const documentsByCategory = useMemo(() => {
    const grouped = new Map<InstitutionDocumentCategory, DocumentVersion[]>();
    for (const category of ALL_DOCUMENT_CATEGORIES) grouped.set(category as InstitutionDocumentCategory, []);
    for (const document of documents) {
      grouped.get(document.category)?.push(document);
    }
    return grouped;
  }, [documents]);

  const latestVersionIds = useMemo(() => {
    const latest = new Map<string, DocumentVersion>();
    for (const version of documents) {
      const seen = latest.get(version.document_id);
      if (!seen || version.version_number > seen.version_number) latest.set(version.document_id, version);
    }
    return new Set([...latest.values()].map((version) => version.version_id));
  }, [documents]);

  const latestDocuments = useMemo(
    () => documents.filter((doc) => latestVersionIds.has(doc.version_id)),
    [documents, latestVersionIds],
  );

  const officialMetrics = useMemo(() => {
    let verified = 0;
    let pending = 0;
    let rejected = 0;
    for (const doc of latestDocuments) {
      const st = currentVersionStatus(doc);
      if (st === 'verified') verified += 1;
      else if (st === 'rejected') rejected += 1;
      else pending += 1;
    }
    const institutesMissing = institutes.filter(
      (inst) => inst.documents.total < INSTITUTION_DOCUMENT_CATEGORIES.length,
    ).length;
    return {
      totalDocs: latestDocuments.length,
      pending,
      verified,
      rejected,
      totalInstitutes: institutes.length,
      institutesMissing,
    };
  }, [latestDocuments, institutes]);

  const filteredDocuments = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return documents.filter((doc) => {
      const st = currentVersionStatus(doc);
      if (statusFilter !== 'all' && st !== statusFilter) return false;
      if (!q) return true;
      const hay = `${doc.institution_name ?? ''} ${doc.institution_login_id ?? ''} ${doc.category} ${doc.detected_media_type}`.toLowerCase();
      return hay.includes(q);
    });
  }, [documents, searchQuery, statusFilter]);

  const filteredInstitutes = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return institutes;
    return institutes.filter((inst) => {
      const hay = `${inst.displayName} ${inst.loginId} ${inst.instituteCode ?? ''} ${inst.organizationTypeName}`.toLowerCase();
      return hay.includes(q);
    });
  }, [institutes, searchQuery]);

  const handleUpload = async (
    file: File,
    category: InstitutionDocumentCategory,
    documentId?: string,
  ) => {
    if (!policy?.uploadEnabled || !policy.maxBytes) {
      setUploadError('Uploads are disabled until storage, file type, size, and category policies are configured.');
      return;
    }
    if (file.size > policy.maxBytes) {
      setUploadError(`The selected file exceeds the configured ${formatBytes(policy.maxBytes)} limit.`);
      return;
    }

    setUploadingCategory(category);
    setUploadProgress(0);
    setUploadError(null);
    setSuccess(null);
    const endpoint = documentId
      ? `/api/center/documents/${encodeURIComponent(documentId)}/versions?filename=${encodeURIComponent(file.name)}`
      : `/api/center/documents?category=${encodeURIComponent(category)}&filename=${encodeURIComponent(file.name)}`;
    try {
      await uploadDocument(endpoint, file, setUploadProgress);
      setSuccess(`${category} document uploaded. The server validated the file content.`);
      await loadDocuments();
    } catch (uploadFailure) {
      setUploadError(uploadFailure instanceof Error ? uploadFailure.message : 'Could not upload the document.');
    } finally {
      setUploadingCategory(null);
      setUploadProgress(0);
    }
  };

  const retrieve = async (version: DocumentVersion, action: 'preview' | 'download') => {
    if (!canOpenContent) return;
    setPreviewError(null);
    try {
      const blob = await fetchDocumentBlob(version, isOfficial);
      const url = URL.createObjectURL(blob);
      if (action === 'download') {
        const link = document.createElement('a');
        link.href = url;
        link.download = `${version.category.replace(/[^A-Za-z0-9]+/g, '_')}-v${version.version_number}.${fileExtension(version.detected_media_type)}`;
        link.click();
        URL.revokeObjectURL(url);
      } else {
        if (preview) URL.revokeObjectURL(preview.url);
        setPreview({
          url,
          mediaType: version.detected_media_type,
          title: `${version.institution_name ? `${version.institution_name} · ` : ''}${version.category} · v${version.version_number}`,
        });
      }
    } catch (retrieveError) {
      setPreviewError(retrieveError instanceof Error ? retrieveError.message : 'Could not retrieve this document.');
    }
  };

  const submitDecision = async (versionId: string) => {
    const verdict = verdicts[versionId];
    if (!verdict?.decision) return;
    setSavingReview(versionId);
    setReviewError(null);
    setSuccess(null);
    try {
      await apiRequest(`/api/admin/institution-documents/versions/${encodeURIComponent(versionId)}/decision`, {
        method: 'POST',
        body: JSON.stringify({
          decision: verdict.decision,
          reason: verdict.reason.trim(),
          ...(verdict.decision === 'verified' && verdict.validTill ? { validTill: verdict.validTill } : {}),
        }),
      });
      setVerdicts((current) => ({ ...current, [versionId]: { decision: '', reason: '', validTill: '' } }));
      setSuccess('Verification decision recorded. The organisation sees it immediately in their dashboard.');
      await loadDocuments();
    } catch (saveError) {
      setReviewError(saveError instanceof Error ? saveError.message : 'Could not record the decision.');
    } finally {
      setSavingReview(null);
    }
  };

  const decisionBlock = (version: DocumentVersion) => {
    const current = version.reviews.find((review) => review.decision)?.decision ?? null;
    const allowed = latestVersionIds.has(version.version_id) ? allowedDocumentDecisions(current) : [];
    const verdict = verdicts[version.version_id] ?? { decision: '', reason: '', validTill: '' };
    const set = (patch: Partial<typeof verdict>) =>
      setVerdicts((all) => ({ ...all, [version.version_id]: { ...verdict, ...patch } }));
    return (
      <div className="mt-3 border-t border-slate-100 pt-3">
        <p className="text-xs font-semibold text-slate-700">
          Verification status: {current ? DOCUMENT_STATUS_LABEL[current] : 'Submitted (awaiting verification)'}
        </p>
        {allowed.length === 0 ? (
          <p className="mt-1 text-xs text-slate-500">
            {latestVersionIds.has(version.version_id)
              ? 'Final decision recorded. A new upload by the institute starts a fresh review.'
              : 'A newer version exists; record decisions on the latest version.'}
          </p>
        ) : (
          <form
            onSubmit={(event) => {
              event.preventDefault();
              void submitDecision(version.version_id);
            }}
            className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-3"
            aria-label={`Verification decision for ${version.category}`}
          >
            <label className="text-xs font-semibold text-slate-700">
              Decision
              <select
                value={verdict.decision}
                onChange={(event) =>
                  set({
                    decision: event.target.value,
                    validTill: event.target.value === 'verified' ? verdict.validTill : '',
                  })
                }
                className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                <option value="">Choose…</option>
                {allowed.map((decision) => (
                  <option key={decision} value={decision}>
                    {decision === 'under_review'
                      ? 'Mark Under Review'
                      : decision === 'verified'
                        ? 'Verify Document'
                        : 'Reject Document'}
                  </option>
                ))}
              </select>
            </label>
            <label className="text-xs font-semibold text-slate-700">
              Valid till (optional)
              <input
                type="date"
                min={istToday()}
                disabled={verdict.decision !== 'verified'}
                value={verdict.validTill}
                onChange={(event) => set({ validTill: event.target.value })}
                className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm disabled:bg-slate-100"
              />
            </label>
            <label className="text-xs font-semibold text-slate-700 sm:col-span-3">
              Remarks ({verdict.decision === 'rejected' ? 'at least 10 characters, shown to the institute' : 'at least 3 characters, shown to the organisation'})
              <textarea
                rows={2}
                maxLength={2000}
                value={verdict.reason}
                onChange={(event) => set({ reason: event.target.value })}
                placeholder={verdict.decision === 'rejected' ? 'Explain what is missing or needs re-upload…' : 'Verification note…'}
                className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </label>
            <div className="sm:col-span-3">
              <button
                type="submit"
                disabled={
                  !verdict.decision
                  || verdict.reason.trim().length < (verdict.decision === 'rejected' ? 10 : 3)
                  || savingReview === version.version_id
                }
                className="rounded-lg bg-brand-700 px-4 py-2 text-xs font-bold text-white hover:bg-brand-600 disabled:opacity-50"
              >
                {savingReview === version.version_id ? 'Saving…' : 'Save Decision'}
              </button>
            </div>
          </form>
        )}
      </div>
    );
  };

  const versionCard = (version: DocumentVersion, allowReview: boolean) => {
    const status = currentVersionStatus(version);
    return (
      <article key={version.version_id} className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            {allowReview && (
              <p className="text-sm font-extrabold text-eltnoy-navy-800">
                {version.institution_name} · <span className="font-mono text-xs text-slate-500">{version.institution_login_id}</span>
              </p>
            )}
            <div className="mt-0.5 flex flex-wrap items-center gap-2">
              <p className="text-sm font-bold text-slate-800">{version.category}</p>
              <span className={`rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${statusBadgeClass(status)}`}>
                {statusLabel(status)}
              </span>
            </div>
            <p className="mt-1 text-xs text-slate-500">
              Version {version.version_number} · {version.detected_media_type} · {formatBytes(Number(version.file_size_bytes))} · Uploaded {new Date(version.uploaded_at).toLocaleString('en-IN')}
            </p>
          </div>
          {canOpenContent && (
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => void retrieve(version, 'preview')}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-50"
              >
                <Eye className="h-3.5 w-3.5" /> Preview
              </button>
              <button
                type="button"
                onClick={() => void retrieve(version, 'download')}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-50"
              >
                <Download className="h-3.5 w-3.5" /> Download
              </button>
            </div>
          )}
        </div>

        {version.reviews.length > 0 && (
          <div className="mt-3 border-t border-slate-100 pt-3">
            <h4 className="text-[11px] font-bold uppercase tracking-wide text-slate-500">Review History</h4>
            <ol className="mt-2 space-y-2">
              {version.reviews.map((review) => (
                <li key={review.id} className="rounded-lg bg-slate-50 p-3 text-xs text-slate-700">
                  <p className="font-semibold text-slate-800">
                    {review.reviewer_name} · {new Date(review.reviewed_at).toLocaleString('en-IN')}
                    {review.decision ? ` · ${DOCUMENT_STATUS_LABEL[review.decision]}` : review.decision_code ? ` · ${review.decision_code}` : ''}
                    {review.valid_till ? ` · Valid till ${review.valid_till}` : ''}
                  </p>
                  <p className="mt-1 whitespace-pre-wrap text-slate-600">{review.reviewer_remarks}</p>
                </li>
              ))}
            </ol>
          </div>
        )}

        {allowReview && canRecordReviews && decisionBlock(version)}
      </article>
    );
  };

  return (
    <div className="space-y-5">
      {isOfficial && (
        <>
          {/* Live KPI Cards */}
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <article className="rounded-2xl border border-eltnoy-border bg-white p-4 shadow-sm">
              <div className="flex items-center justify-between">
                <p className="text-xs font-bold text-slate-500">Uploaded Documents</p>
                <FileText className="h-4 w-4 text-brand-700" />
              </div>
              <p className="mt-2 text-2xl font-black text-eltnoy-navy-800">
                {documentsLoading ? '—' : officialMetrics.totalDocs}
              </p>
            </article>
            <article className="rounded-2xl border border-eltnoy-border bg-white p-4 shadow-sm">
              <div className="flex items-center justify-between">
                <p className="text-xs font-bold text-slate-500">Pending Review</p>
                <Clock className="h-4 w-4 text-amber-600" />
              </div>
              <p className="mt-2 text-2xl font-black text-amber-700">
                {documentsLoading ? '—' : officialMetrics.pending}
              </p>
            </article>
            <article className="rounded-2xl border border-eltnoy-border bg-white p-4 shadow-sm">
              <div className="flex items-center justify-between">
                <p className="text-xs font-bold text-slate-500">Verified Documents</p>
                <CheckCircle2 className="h-4 w-4 text-emerald-600" />
              </div>
              <p className="mt-2 text-2xl font-black text-emerald-700">
                {documentsLoading ? '—' : officialMetrics.verified}
              </p>
            </article>
            <article className="rounded-2xl border border-eltnoy-border bg-white p-4 shadow-sm">
              <div className="flex items-center justify-between">
                <p className="text-xs font-bold text-slate-500">Organisations Missing Docs</p>
                <Building2 className="h-4 w-4 text-rose-600" />
              </div>
              <p className="mt-2 text-2xl font-black text-eltnoy-navy-800">
                {documentsLoading ? '—' : `${officialMetrics.institutesMissing} / ${officialMetrics.totalInstitutes}`}
              </p>
            </article>
          </div>

          {/* Search & View Controls */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-eltnoy-border bg-white p-3.5 shadow-sm">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setActiveView('documents')}
                className={`rounded-xl px-3.5 py-2 text-xs font-bold transition ${
                  activeView === 'documents'
                    ? 'bg-brand-700 text-white shadow-sm'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                Uploaded Documents ({documents.length})
              </button>
              <button
                type="button"
                onClick={() => setActiveView('institutes')}
                className={`rounded-xl px-3.5 py-2 text-xs font-bold transition ${
                  activeView === 'institutes'
                    ? 'bg-brand-700 text-white shadow-sm'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                Organisation Completeness ({institutes.length})
              </button>
            </div>

            <div className="flex flex-1 flex-wrap items-center justify-end gap-2">
              <label className="relative min-w-[220px] flex-1 sm:max-w-xs">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <span className="sr-only">Search organisation documents</span>
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(event) => setSearchQuery(event.target.value)}
                  placeholder="Search organisation, code, or category…"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-sm focus:border-brand-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-brand-100"
                />
              </label>
              {activeView === 'documents' && (
                <select
                  value={statusFilter}
                  onChange={(event) => setStatusFilter(event.target.value as typeof statusFilter)}
                  aria-label="Filter by document status"
                  className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-700"
                >
                  <option value="all">All Statuses</option>
                  <option value="pending">Pending Review</option>
                  <option value="under_review">Under Review</option>
                  <option value="verified">Verified</option>
                  <option value="rejected">Rejected</option>
                </select>
              )}
              <button
                type="button"
                onClick={() => void loadDocuments()}
                disabled={documentsLoading}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${documentsLoading ? 'animate-spin' : ''}`} /> Refresh
              </button>
            </div>
          </div>
        </>
      )}

      <section
        className="space-y-4 rounded-2xl border border-eltnoy-border bg-white p-5 shadow-sm"
        aria-labelledby={`institution-documents-${role}`}
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 id={`institution-documents-${role}`} className="text-lg font-extrabold text-eltnoy-navy-800">
              {isOfficial
                ? activeView === 'documents'
                  ? 'Organisation Document Review'
                  : 'Organisation Document Completeness'
                : 'Organisation Documents'}
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              {isOfficial
                ? 'Private institution documents stored securely outside public web paths. Preview, download, and verify or reject submitted files.'
                : 'Private documents are available only to your organisation and authorized ELTNOY Officials.'}
            </p>
          </div>
          {isOfficial && (!canOpenContent || !canRecordReviews) && (
            <p role="note" className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
              {SUPER_ADMIN_ONLY_TEXT.institutionDocuments}
            </p>
          )}
        </div>

        {success && (
          <p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm font-medium text-emerald-800">
            {success}
          </p>
        )}
        {uploadError && (
          <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">
            {uploadError}
          </p>
        )}
        {reviewError && (
          <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">
            {reviewError}
          </p>
        )}
        {previewError && (
          <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">
            {previewError}
          </p>
        )}

        {policyLoading ? (
          <p role="status" className="text-sm text-slate-500">Loading document policy…</p>
        ) : policyError ? (
          <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">
            <p>{policyError}</p>
            <button type="button" onClick={() => void loadPolicy()} className="mt-2 rounded-lg border border-rose-300 bg-white px-3 py-1 text-xs font-bold">
              Retry policy
            </button>
          </div>
        ) : null}

        {!isOfficial && (
          <div className="grid gap-3 sm:grid-cols-2">
            {INSTITUTION_DOCUMENT_CATEGORIES.map((category) => {
              const categoryDocuments = documentsByCategory.get(category) || [];
              const existing = new Set(categoryDocuments.map((version) => version.document_id));
              const latestVersionByDocument = new Set<string>();
              for (const version of categoryDocuments) {
                if (!latestVersionByDocument.has(version.document_id)) {
                  latestVersionByDocument.add(version.document_id);
                }
              }
              const categoryAtLimit = policy?.maxDocumentsPerCategory !== null
                && policy?.maxDocumentsPerCategory !== undefined
                && existing.size >= policy.maxDocumentsPerCategory;
              return (
                <section key={category} className="rounded-xl border border-slate-200 bg-slate-50/50 p-4">
                  <h3 className="font-bold text-slate-800">{category}</h3>
                  <label className="mt-3 block text-xs font-semibold text-slate-600">
                    Upload document
                    <input
                      type="file"
                      accept={policy?.allowedMediaTypes.join(',')}
                      disabled={!policy?.uploadEnabled || categoryAtLimit || uploadingCategory !== null}
                      onChange={(event) => {
                        const file = event.target.files?.[0];
                        if (file) void handleUpload(file, category);
                        event.currentTarget.value = '';
                      }}
                      className="mt-1 block w-full text-sm file:mr-3 file:rounded-lg file:border-0 file:bg-brand-50 file:px-3 file:py-2 file:font-semibold file:text-brand-800 disabled:opacity-50"
                    />
                  </label>
                  {!policy?.uploadEnabled && (
                    <p className="mt-2 text-xs text-amber-800">
                      Uploads are currently disabled on this server.
                    </p>
                  )}
                  {policy?.maxDocumentsPerCategory && (
                    <p className="mt-1 text-xs text-slate-500">
                      Category documents: {existing.size} / {policy.maxDocumentsPerCategory}
                    </p>
                  )}
                  {policy?.maxBytes && (
                    <p className="mt-1 text-xs text-slate-500">
                      Max size: {formatBytes(policy.maxBytes)} (PDF, JPG, PNG)
                    </p>
                  )}
                  {uploadingCategory === category && (
                    <div className="mt-2" role="status" aria-live="polite">
                      <p className="text-xs font-semibold text-brand-800">Uploading… {uploadProgress}%</p>
                      <progress className="mt-1 w-full" max={100} value={uploadProgress} />
                    </div>
                  )}
                  {categoryDocuments.map((version) => (
                    <div key={version.version_id} className="mt-3">
                      {versionCard(version, false)}
                      {policy?.replacementEnabled && latestVersionByDocument.has(version.version_id) ? (
                        <label className="mt-2 block text-xs font-semibold text-slate-600">
                          Upload updated version
                          <input
                            type="file"
                            accept={policy.allowedMediaTypes.join(',')}
                            disabled={!policy.uploadEnabled || uploadingCategory !== null}
                            onChange={(event) => {
                              const file = event.target.files?.[0];
                              if (file) void handleUpload(file, category, version.document_id);
                              event.currentTarget.value = '';
                            }}
                            className="mt-1 block w-full text-sm disabled:opacity-50"
                          />
                        </label>
                      ) : null}
                    </div>
                  ))}
                </section>
              );
            })}
          </div>
        )}

        {isOfficial && (
          documentsLoading ? (
            <p role="status" className="py-6 text-center text-sm text-slate-500">Loading organisation documents…</p>
          ) : documentsError ? (
            <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">
              <p>{documentsError}</p>
              <button type="button" onClick={() => void loadDocuments()} className="mt-2 rounded-lg border border-rose-300 bg-white px-3 py-1 text-xs font-bold">
                Retry documents
              </button>
            </div>
          ) : activeView === 'documents' ? (
            filteredDocuments.length > 0 ? (
              <div className="space-y-3">
                {filteredDocuments.map((version) => versionCard(version, true))}
              </div>
            ) : (
              <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50/70 p-8 text-center">
                <FileText className="mx-auto h-9 w-9 text-slate-400" />
                <p className="mt-3 text-sm font-bold text-slate-800">
                  {documents.length === 0
                    ? 'No organisation documents have been uploaded yet'
                    : 'No documents match your current search or status filter'}
                </p>
                <p className="mx-auto mt-1 max-w-lg text-xs text-slate-500">
                  {documents.length === 0
                    ? `Once organisations upload their registration documents (Registration Certificate, PAN Card, Address Proof, Affiliation Certificate, Authorized Person ID), they will appear here for preview and verification.`
                    : 'Try clearing the search box or switching the status filter to All Statuses.'}
                </p>
                {documents.length === 0 && institutes.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setActiveView('institutes')}
                    className="mt-4 inline-flex items-center gap-2 rounded-xl bg-brand-700 px-4 py-2 text-xs font-bold text-white hover:bg-brand-600"
                  >
                    <Building2 className="h-4 w-4" /> View {institutes.length} Registered Organisation{institutes.length === 1 ? '' : 's'}
                  </button>
                )}
              </div>
            )
          ) : filteredInstitutes.length > 0 ? (
            <div className="overflow-x-auto rounded-xl border border-slate-200">
              <table className="w-full min-w-[680px] text-left text-sm">
                <thead className="bg-slate-50 text-xs font-bold uppercase tracking-wide text-slate-500">
                  <tr>
                    <th className="px-4 py-3">Organisation</th>
                    <th className="px-4 py-3">Code / Type</th>
                    <th className="px-4 py-3">Account Status</th>
                    <th className="px-4 py-3">Uploaded</th>
                    <th className="px-4 py-3">Verified</th>
                    <th className="px-4 py-3">Pending / Missing</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredInstitutes.map((inst) => {
                    const missingCount = Math.max(0, INSTITUTION_DOCUMENT_CATEGORIES.length - inst.documents.total);
                    return (
                      <tr key={inst.instituteId} className="hover:bg-slate-50/70">
                        <td className="px-4 py-3">
                          <p className="font-bold text-slate-900">{inst.displayName}</p>
                          <p className="font-mono text-xs text-slate-500">{inst.loginId}</p>
                        </td>
                        <td className="px-4 py-3">
                          <p className="font-mono text-xs font-semibold text-brand-800">{inst.instituteCode ?? '—'}</p>
                          <p className="text-xs text-slate-500">{inst.organizationTypeName}</p>
                        </td>
                        <td className="px-4 py-3">
                          <span
                            className={`rounded-full px-2.5 py-1 text-xs font-bold capitalize ${
                              inst.accountStatus === 'approved'
                                ? 'bg-emerald-50 text-emerald-700'
                                : inst.accountStatus === 'rejected'
                                  ? 'bg-rose-50 text-rose-700'
                                  : 'bg-amber-50 text-amber-800'
                            }`}
                          >
                            {inst.accountStatus}
                          </span>
                        </td>
                        <td className="px-4 py-3 font-bold text-slate-800">
                          {inst.documents.total} / {INSTITUTION_DOCUMENT_CATEGORIES.length}
                        </td>
                        <td className="px-4 py-3 font-bold text-emerald-700">
                          {inst.documents.verified}
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex flex-wrap items-center gap-1.5 text-xs">
                            {inst.documents.pending > 0 && (
                              <span className="rounded-full bg-amber-50 px-2 py-0.5 font-bold text-amber-800">
                                {inst.documents.pending} pending review
                              </span>
                            )}
                            {inst.documents.rejected > 0 && (
                              <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 px-2 py-0.5 font-bold text-rose-700">
                                <XCircle className="h-3 w-3" /> {inst.documents.rejected} rejected
                              </span>
                            )}
                            {missingCount > 0 ? (
                              <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 font-semibold text-slate-600">
                                <ShieldAlert className="h-3 w-3" /> {missingCount} not uploaded
                              </span>
                            ) : (
                              <span className="rounded-full bg-emerald-50 px-2 py-0.5 font-bold text-emerald-700">
                                All mandatory uploaded
                              </span>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-6 text-center text-sm text-slate-500">
              No registered organisations match your search.
            </p>
          )
        )}

        <p className="text-xs text-slate-400">
          Server validates file magic bytes (PDF/JPEG/PNG) and configured size limits before storing documents in private storage.
        </p>

        {preview && (
          <div role="dialog" aria-modal="true" aria-label={preview.title} className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-3 sm:p-8">
            <section className="flex max-h-full w-full max-w-5xl flex-col rounded-2xl bg-white p-4 shadow-2xl">
              <div className="flex items-center justify-between gap-3 border-b border-slate-100 pb-3">
                <h3 className="font-extrabold text-eltnoy-navy-800">{preview.title}</h3>
                <button
                  type="button"
                  onClick={() => {
                    URL.revokeObjectURL(preview.url);
                    setPreview(null);
                  }}
                  className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-bold text-slate-700 hover:bg-slate-50"
                >
                  Close
                </button>
              </div>
              {preview.mediaType === 'application/pdf' ? (
                <iframe title={preview.title} src={preview.url} sandbox="" className="mt-3 min-h-[70vh] w-full rounded-lg border border-slate-200" />
              ) : (
                <img alt={preview.title} src={preview.url} className="mt-3 max-h-[75vh] max-w-full self-center rounded-lg object-contain" />
              )}
            </section>
          </div>
        )}
      </section>
    </div>
  );
};
