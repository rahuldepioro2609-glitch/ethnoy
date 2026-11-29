// One institute document (or identity image): status, dates, view / download, upload / re-upload and history.
import React, { useRef, useState } from 'react';
import { Download, Eye, FileText, History, Upload } from 'lucide-react';
import { DOCUMENT_HINTS, DOCUMENT_STATUS_LABEL } from '../../../utils/instituteSettings';
import { DOCUMENT_TONE, MEDIA_LABEL, dateText, dateTimeText, extensionFor, formatBytes } from '../../../utils/settingsView';
import { apiRequest } from '../../../api';
import { Badge } from '../finance/parts';
import { ACCEPT_DOCUMENTS, ACCEPT_IMAGES, openStoredFile, uploadFile, type DocumentCardData } from './settingsApi';

interface HistoryVersion { versionId: string; version: number; mediaType: string; sizeBytes: number; uploadedAt: string | null; status: string; decisions: Array<{ decision: string; validTill: string | null; reason: string; decidedAt: string | null }> }

export const DocumentCard: React.FC<{
  doc: DocumentCardData; imagesOnly?: boolean; uploadsEnabled: boolean; replacementEnabled: boolean;
  onChanged: (text: string) => void; onError: (text: string) => void;
}> = ({ doc, imagesOnly = false, uploadsEnabled, replacementEnabled, onChanged, onError }) => {
  const input = useRef<HTMLInputElement>(null);
  const [progress, setProgress] = useState<number | null>(null);
  const [history, setHistory] = useState<HistoryVersion[] | null>(null);
  const [busy, setBusy] = useState(false);
  const canUpload = uploadsEnabled && (doc.documentId === null || replacementEnabled);
  const replacing = doc.documentId !== null;

  const choose = async (file: File | undefined) => {
    if (!file) return;
    setProgress(0);
    try {
      const endpoint = replacing ? `/api/center/documents/${encodeURIComponent(doc.documentId!)}/versions` : `/api/center/documents?category=${encodeURIComponent(doc.category)}`;
      await uploadFile(endpoint, replacing ? 'PUT' : 'POST', file, setProgress);
      onChanged(replacing ? `${doc.category}: new version uploaded. Earlier versions and their decisions are kept.` : `${doc.category} uploaded and submitted for verification.`);
    } catch (error) {
      onError(error instanceof Error ? error.message : 'The file could not be uploaded.');
    } finally {
      setProgress(null);
    }
  };
  const open = async (mode: 'view' | 'download', versionId = doc.current?.versionId, mediaType = doc.current?.mediaType) => {
    if (!versionId || !mediaType) return;
    setBusy(true);
    try {
      await openStoredFile(`/api/center/documents/versions/${encodeURIComponent(versionId)}/content`, mediaType, `${doc.category.replace(/[^A-Za-z0-9]+/g, '-')}.${extensionFor(mediaType)}`, mode);
    } catch (error) {
      onError(error instanceof Error ? error.message : 'The file could not be opened.');
    } finally {
      setBusy(false);
    }
  };
  const toggleHistory = async () => {
    if (history) { setHistory(null); return; }
    try {
      const reply = await apiRequest<{ versions: HistoryVersion[] }>(`/api/center/settings/documents/${encodeURIComponent(doc.documentId!)}/history`);
      setHistory(reply.versions);
    } catch (error) {
      onError(error instanceof Error ? error.message : 'The history could not be loaded.');
    }
  };

  return (
    <article className="flex flex-col rounded-xl border border-slate-200 bg-white p-4 shadow-sm" aria-label={doc.category}>
      <div className="flex items-start gap-3">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-emerald-50 text-emerald-700" aria-hidden="true"><FileText className="h-5 w-5" /></span>
        <div className="min-w-0 flex-1">
          <h4 className="text-sm font-extrabold text-slate-900">{doc.category}</h4>
          <p className="text-xs text-slate-500">{DOCUMENT_HINTS[doc.category]}</p>
        </div>
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <Badge tone={doc.current ? 'green' : 'slate'}>{doc.current ? 'Uploaded' : 'Not Uploaded'}</Badge>
        {doc.current && <Badge tone={DOCUMENT_TONE[doc.status]}>{DOCUMENT_STATUS_LABEL[doc.status]}</Badge>}
      </div>
      <dl className="mt-2 grid grid-cols-1 gap-x-3 gap-y-0.5 text-xs text-slate-600 sm:grid-cols-2">
        <div><dt className="inline font-semibold">Uploaded: </dt><dd className="inline">{doc.current ? dateText(doc.current.uploadedAt) : '—'}</dd></div>
        <div><dt className="inline font-semibold">Valid till: </dt><dd className="inline">{doc.validTill ? dateText(doc.validTill) : doc.status === 'verified' ? 'No expiry' : '—'}</dd></div>
        {doc.current && <div className="sm:col-span-2"><dt className="inline font-semibold">File: </dt><dd className="inline">{MEDIA_LABEL[doc.current.mediaType] ?? 'File'}, {formatBytes(doc.current.sizeBytes)} · version {doc.current.version}</dd></div>}
      </dl>
      {doc.rejectionReason && <p className="mt-2 rounded-lg bg-rose-50 p-2 text-xs text-rose-900"><span className="font-bold">Rejected: </span>{doc.rejectionReason}{/[.!?]$/.test(doc.rejectionReason.trim()) ? '' : '.'} Upload a corrected file.</p>}
      {doc.status === 'expired' && <p className="mt-2 rounded-lg bg-rose-50 p-2 text-xs text-rose-900">This document has expired. Upload the current one.</p>}
      {progress !== null && <div className="mt-2 h-1.5 rounded-full bg-slate-100" role="progressbar" aria-valuenow={progress} aria-valuemin={0} aria-valuemax={100} aria-label={`Uploading ${doc.category}`}><div className="h-1.5 rounded-full bg-brand-600" style={{ width: `${progress}%` }} /></div>}
      <div className="mt-auto flex flex-wrap items-center gap-2 pt-3">
        {doc.current && <>
          <button type="button" disabled={busy} onClick={() => void open('view')} className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-bold text-slate-700"><Eye className="h-3.5 w-3.5" aria-hidden="true" />View</button>
          <button type="button" disabled={busy} onClick={() => void open('download')} className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-bold text-slate-700"><Download className="h-3.5 w-3.5" aria-hidden="true" />Download</button>
        </>}
        {canUpload && <>
          <button type="button" disabled={progress !== null} onClick={() => input.current?.click()} className="inline-flex items-center gap-1 rounded-lg bg-brand-700 px-2.5 py-1.5 text-xs font-bold text-white disabled:opacity-60"><Upload className="h-3.5 w-3.5" aria-hidden="true" />{replacing ? 'Re-upload' : 'Upload'}</button>
          <input ref={input} type="file" className="sr-only" tabIndex={-1} aria-label={`Choose file for ${doc.category}`} accept={imagesOnly ? ACCEPT_IMAGES : ACCEPT_DOCUMENTS} onChange={(event) => { void choose(event.target.files?.[0]); event.target.value = ''; }} />
        </>}
        {doc.documentId && doc.versionCount > 0 && <button type="button" onClick={() => void toggleHistory()} aria-expanded={history !== null} className="inline-flex items-center gap-1 text-xs font-bold text-blue-800"><History className="h-3.5 w-3.5" aria-hidden="true" />History ({doc.versionCount})</button>}
      </div>
      {history && (
        <ol className="mt-3 space-y-2 border-t border-slate-100 pt-3 text-xs" aria-label={`${doc.category} history`}>
          {history.map((version) => (
            <li key={version.versionId} className="rounded-lg bg-slate-50 p-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-bold text-slate-800">Version {version.version} · {dateTimeText(version.uploadedAt)}</span>
                <span className="flex items-center gap-2"><Badge tone={DOCUMENT_TONE[version.status as keyof typeof DOCUMENT_TONE] ?? 'slate'}>{DOCUMENT_STATUS_LABEL[version.status as keyof typeof DOCUMENT_STATUS_LABEL] ?? version.status}</Badge>
                  <button type="button" onClick={() => void open('download', version.versionId, version.mediaType)} className="font-bold text-blue-800">Download</button></span>
              </div>
              {version.decisions.map((decision, index) => <p key={index} className="mt-1 text-slate-600">{dateTimeText(decision.decidedAt)}: {DOCUMENT_STATUS_LABEL[decision.decision as keyof typeof DOCUMENT_STATUS_LABEL] ?? decision.decision}{decision.validTill ? ` (valid till ${dateText(decision.validTill)})` : ''}{decision.reason ? ` · ${decision.reason}` : ''}</p>)}
            </li>
          ))}
        </ol>
      )}
    </article>
  );
};
