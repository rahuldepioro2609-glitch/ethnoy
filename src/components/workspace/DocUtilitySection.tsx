import React, { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  Download,
  FileSpreadsheet,
  FileText,
  Image as ImageIcon,
  Layers,
  Lock,
  RefreshCw,
  Sparkles,
  Upload,
} from 'lucide-react';
import { apiRequest } from '../../api';
import {
  DOC_UTILITY_ANNUAL_FEE_INR,
  DOC_UTILITY_MAX_BATCH_FILES,
  DOC_UTILITY_MAX_FILE_BYTES,
  DOC_UTILITY_TOOL_META,
  type DocUtilityConversionKind,
  type ResolvedDocUtilityPack,
} from '../../utils/docUtility';

interface StatusResponse {
  pack: ResolvedDocUtilityPack;
  paymentGateway: {
    upiId: string;
    upiPayeeName: string;
  };
}

interface ConvertResponse {
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  base64: string;
  summary: string;
  pack: ResolvedDocUtilityPack;
}

function readFileAsBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const idx = result.indexOf(',');
      resolve(idx >= 0 ? result.slice(idx + 1) : result);
    };
    reader.onerror = () => reject(new Error(`Could not read ${file.name}`));
    reader.readAsDataURL(file);
  });
}

function downloadBase64File(base64: string, mimeType: string, fileName: string) {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  const blob = new Blob([bytes], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

const TOOL_ORDER: DocUtilityConversionKind[] = [
  'docx_to_pdf',
  'pdf_to_docx',
  'images_to_pdf',
  'merge_pdf',
  'text_to_pdf',
  'text_to_docx',
];

const TOOL_ICONS: Record<DocUtilityConversionKind, React.ComponentType<{ className?: string }>> = {
  docx_to_pdf: FileText,
  pdf_to_docx: FileSpreadsheet,
  images_to_pdf: ImageIcon,
  merge_pdf: Layers,
  text_to_pdf: FileText,
  text_to_docx: FileText,
};

export const DocUtilitySection: React.FC = () => {
  const [pack, setPack] = useState<ResolvedDocUtilityPack | null>(null);
  const [upi, setUpi] = useState<{ upiId: string; upiPayeeName: string }>({
    upiId: '8816876007@jio',
    upiPayeeName: 'ELTNOY',
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Payment activation form
  const [utrNumber, setUtrNumber] = useState('');
  const [payerName, setPayerName] = useState('');
  const [paymentDate, setPaymentDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [submittingPayment, setSubmittingPayment] = useState(false);

  // Converter state
  const [activeKind, setActiveKind] = useState<DocUtilityConversionKind>('docx_to_pdf');
  const [docTitle, setDocTitle] = useState('');
  const [docText, setDocText] = useState('');
  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
  const [converting, setConverting] = useState(false);
  const [lastOutput, setLastOutput] = useState<ConvertResponse | null>(null);

  const loadStatus = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiRequest<StatusResponse>('/api/center/doc-utility/status');
      setPack(res.pack);
      if (res.paymentGateway) setUpi(res.paymentGateway);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load Document Utility status.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadStatus();
  }, [loadStatus]);

  const handleActivateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setSubmittingPayment(true);
    try {
      const res = await apiRequest<{ pack: ResolvedDocUtilityPack }>('/api/center/doc-utility/activate-request', {
        method: 'POST',
        body: JSON.stringify({
          utrNumber: utrNumber.trim(),
          payerName: payerName.trim(),
          paymentDate,
        }),
      });
      setPack(res.pack);
      setUtrNumber('');
      setNotice('Payment proof submitted! Super Admin will verify your ₹300 annual payment and activate your pack for 365 days.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not submit payment details.');
    } finally {
      setSubmittingPayment(false);
    }
  };

  const handleFilesChange = (fileList: FileList | null) => {
    if (!fileList) {
      setSelectedFiles([]);
      return;
    }
    const files = Array.from(fileList).slice(0, DOC_UTILITY_MAX_BATCH_FILES);
    const oversized = files.find((f) => f.size > DOC_UTILITY_MAX_FILE_BYTES);
    if (oversized) {
      setError(`"${oversized.name}" exceeds the 12 MB per-file limit.`);
      return;
    }
    setError(null);
    setSelectedFiles(files);
  };

  const handleConvert = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setLastOutput(null);

    const isTextTool = activeKind === 'text_to_pdf' || activeKind === 'text_to_docx';
    if (isTextTool && !docText.trim()) {
      setError('Enter the text or notice content you want to convert.');
      return;
    }
    if (!isTextTool && selectedFiles.length === 0) {
      setError('Select at least one file to convert.');
      return;
    }
    if (activeKind === 'merge_pdf' && selectedFiles.length < 2) {
      setError('Select at least 2 PDF files to merge.');
      return;
    }

    setConverting(true);
    try {
      const filesPayload = isTextTool
        ? undefined
        : await Promise.all(
            selectedFiles.map(async (f) => ({
              name: f.name,
              mimeType: f.type || undefined,
              base64: await readFileAsBase64(f),
            })),
          );

      const res = await apiRequest<ConvertResponse>('/api/center/doc-utility/convert', {
        method: 'POST',
        body: JSON.stringify({
          kind: activeKind,
          title: docTitle.trim() || undefined,
          text: isTextTool ? docText : undefined,
          files: filesPayload,
        }),
      });
      setPack(res.pack);
      setLastOutput(res);
      setNotice(res.summary);
      downloadBase64File(res.base64, res.mimeType, res.fileName);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Conversion failed.');
    } finally {
      setConverting(false);
    }
  };

  const toolMetaByKind = Object.fromEntries(DOC_UTILITY_TOOL_META.map((m) => [m.kind, m])) as Record<DocUtilityConversionKind, (typeof DOC_UTILITY_TOOL_META)[number]>;
  const currentMeta = toolMetaByKind[activeKind];
  const isTextTool = activeKind === 'text_to_pdf' || activeKind === 'text_to_docx';

  return (
    <div className="space-y-5">
      {/* Header & Pack Status Banner */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-1.5 rounded-full bg-brand-50 px-3 py-1 text-xs font-extrabold text-brand-800">
              <Sparkles className="h-3.5 w-3.5" /> Annual Add-On · ₹{DOC_UTILITY_ANNUAL_FEE_INR}/year (One-Time Yearly Fee)
            </div>
            <h2 className="mt-2 text-xl font-black text-eltnoy-navy-800">Document Utility Pack — Word ↔ PDF &amp; Office Converters</h2>
            <p className="mt-1 text-sm text-slate-600">
              Convert Word (.docx) to PDF, PDF to Word (.docx), Images to PDF, merge PDFs, and export official notices — right inside your dashboard with unlimited conversions for 1 full year.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void loadStatus()}
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-60"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} /> Refresh
          </button>
        </div>

        {pack && (
          <div className="mt-4 grid gap-3 sm:grid-cols-3">
            <div className={`rounded-xl border p-3.5 ${pack.isActive ? 'border-emerald-200 bg-emerald-50/70' : pack.status === 'pending_verification' ? 'border-amber-200 bg-amber-50/70' : 'border-slate-200 bg-slate-50'}`}>
              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Pack Status</p>
              <p className={`mt-1 flex items-center gap-1.5 text-sm font-black capitalize ${pack.isActive ? 'text-emerald-800' : pack.status === 'pending_verification' ? 'text-amber-800' : 'text-slate-800'}`}>
                {pack.isActive ? <CheckCircle2 className="h-4 w-4" /> : pack.status === 'pending_verification' ? <Clock className="h-4 w-4" /> : <Lock className="h-4 w-4" />}
                {pack.status.replace(/_/g, ' ')}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Annual Validity</p>
              <p className="mt-1 text-sm font-black text-eltnoy-navy-800">
                {pack.isActive ? `${pack.daysRemaining} days remaining` : `₹${DOC_UTILITY_ANNUAL_FEE_INR} / 365 days`}
              </p>
              {pack.expiresAt && (
                <p className="mt-0.5 text-[11px] text-slate-500">Expires {new Date(pack.expiresAt).toLocaleDateString('en-IN')}</p>
              )}
            </div>
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Total Conversions</p>
              <p className="mt-1 text-sm font-black text-eltnoy-navy-800">{pack.totalConversions}</p>
              <p className="mt-0.5 text-[11px] text-slate-500">Unlimited while pack is active</p>
            </div>
          </div>
        )}
      </section>

      {error && (
        <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-800">
          {error}
        </div>
      )}
      {notice && (
        <div role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-900">
          {notice}
        </div>
      )}

      {/* Activation / Payment Gate when not active */}
      {pack && !pack.isActive && (
        <section className="rounded-2xl border border-brand-200 bg-gradient-to-br from-brand-50/60 via-white to-sky-50/40 p-5 shadow-sm">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="max-w-xl">
              <h3 className="text-base font-extrabold text-eltnoy-navy-800">
                {pack.status === 'pending_verification'
                  ? 'Payment Under Verification (₹300/year)'
                  : pack.status === 'expired'
                    ? 'Renew Document Utility Pack — ₹300/year'
                    : 'Unlock All 6 Document Converters — ₹300/year'}
              </h3>
              <p className="mt-1 text-sm text-slate-600">
                Pay <strong>₹{DOC_UTILITY_ANNUAL_FEE_INR}</strong> once per year via UPI and enter your UTR number below. Super Admin verifies within minutes and unlocks unlimited conversions for 365 days.
              </p>
              {pack.decisionNote && (
                <p className="mt-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-800">
                  Admin Note: {pack.decisionNote}
                </p>
              )}
            </div>
            <div className="rounded-xl border border-slate-200 bg-white px-4 py-3 text-xs shadow-xs">
              <p className="font-bold uppercase tracking-wider text-slate-500">ELTNOY UPI Payment</p>
              <p className="mt-1 font-mono text-sm font-black text-brand-800">{upi.upiId}</p>
              <p className="text-slate-600">Payee: <strong>{upi.upiPayeeName}</strong> · Amount: <strong>₹{DOC_UTILITY_ANNUAL_FEE_INR}</strong></p>
            </div>
          </div>

          {pack.status === 'pending_verification' ? (
            <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-950">
              <p className="font-bold">Activation request received!</p>
              <p className="mt-1 text-xs">
                UTR: <strong className="font-mono">{pack.utrNumber}</strong> · Payer: <strong>{pack.payerName}</strong> · Date: <strong>{pack.paymentDate}</strong>
              </p>
              <p className="mt-1 text-xs text-amber-800">Once Super Admin approves this UTR, all 6 converters below will unlock automatically.</p>
            </div>
          ) : (
            <form onSubmit={(e) => void handleActivateSubmit(e)} className="mt-4 grid gap-3 sm:grid-cols-4">
              <label className="text-xs font-bold text-slate-700">
                UPI UTR / Transaction ID *
                <input
                  required
                  minLength={6}
                  maxLength={60}
                  value={utrNumber}
                  onChange={(e) => setUtrNumber(e.target.value)}
                  placeholder="e.g. 434512987654"
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-normal"
                />
              </label>
              <label className="text-xs font-bold text-slate-700">
                Payer / Account Name *
                <input
                  required
                  minLength={2}
                  maxLength={120}
                  value={payerName}
                  onChange={(e) => setPayerName(e.target.value)}
                  placeholder="Name on UPI app"
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-normal"
                />
              </label>
              <label className="text-xs font-bold text-slate-700">
                Payment Date *
                <input
                  required
                  type="date"
                  value={paymentDate}
                  onChange={(e) => setPaymentDate(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-normal"
                />
              </label>
              <div className="flex items-end">
                <button
                  type="submit"
                  disabled={submittingPayment}
                  className="w-full rounded-lg bg-brand-700 px-4 py-2.5 text-xs font-extrabold text-white hover:bg-brand-600 disabled:opacity-60"
                >
                  {submittingPayment ? 'Submitting…' : 'Submit ₹300 Payment Proof'}
                </button>
              </div>
            </form>
          )}
        </section>
      )}

      {/* 6 Converter Tool Tabs & Workspace */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {TOOL_ORDER.map((kind) => {
            const meta = toolMetaByKind[kind];
            const Icon = TOOL_ICONS[kind];
            const selected = activeKind === kind;
            return (
              <button
                key={kind}
                type="button"
                onClick={() => {
                  setActiveKind(kind);
                  setSelectedFiles([]);
                  setLastOutput(null);
                  setError(null);
                }}
                className={`flex items-start gap-3 rounded-xl border p-3.5 text-left transition ${
                  selected
                    ? 'border-brand-600 bg-brand-50/70 ring-1 ring-brand-600'
                    : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50'
                }`}
              >
                <div className={`rounded-lg p-2 ${selected ? 'bg-brand-700 text-white' : 'bg-slate-100 text-slate-700'}`}>
                  <Icon className="h-4 w-4" />
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-extrabold text-eltnoy-navy-800">{meta.label}</p>
                  <p className="mt-0.5 text-xs text-slate-500">{meta.description}</p>
                </div>
              </button>
            );
          })}
        </div>

        <form onSubmit={(e) => void handleConvert(e)} className="mt-5 space-y-4 rounded-xl border border-slate-200 bg-slate-50/60 p-4 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-base font-extrabold text-eltnoy-navy-800">{currentMeta.label}</h3>
              <p className="text-xs text-slate-600">{currentMeta.description}</p>
            </div>
            {!pack?.isActive && (
              <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-1 text-[11px] font-bold text-amber-900">
                <Lock className="h-3 w-3" /> Requires Active ₹300/yr Pack
              </span>
            )}
          </div>

          <label className="block text-xs font-bold text-slate-700">
            Output Document Title (optional)
            <input
              type="text"
              maxLength={140}
              value={docTitle}
              onChange={(e) => setDocTitle(e.target.value)}
              placeholder="e.g. Annual Scholarship Circular 2026"
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-normal"
            />
          </label>

          {isTextTool ? (
            <label className="block text-xs font-bold text-slate-700">
              Document / Notice Content *
              <textarea
                rows={8}
                required
                value={docText}
                onChange={(e) => setDocText(e.target.value)}
                placeholder="Type or paste your notice, circular, letter, or report text here. Use blank lines to separate paragraphs."
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm font-normal"
              />
            </label>
          ) : (
            <div className="rounded-xl border-2 border-dashed border-slate-300 bg-white p-5 text-center">
              <Upload className="mx-auto h-6 w-6 text-brand-700" />
              <p className="mt-2 text-sm font-bold text-slate-800">
                {currentMeta.multiple ? 'Select multiple files (up to 15)' : 'Select a file to convert'}
              </p>
              <p className="mt-0.5 text-xs text-slate-500">Accepted: {currentMeta.accept} · Max 12 MB per file</p>
              <label className="mt-3 inline-flex cursor-pointer items-center gap-2 rounded-lg bg-brand-700 px-4 py-2 text-xs font-extrabold text-white hover:bg-brand-600">
                Choose File{currentMeta.multiple ? 's' : ''}
                <input
                  type="file"
                  accept={currentMeta.accept}
                  multiple={currentMeta.multiple}
                  className="sr-only"
                  onChange={(e) => handleFilesChange(e.target.files)}
                />
              </label>
              {selectedFiles.length > 0 && (
                <ul className="mt-3 space-y-1 text-left text-xs text-slate-700">
                  {selectedFiles.map((f, idx) => (
                    <li key={`${f.name}-${idx}`} className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-1.5">
                      <span className="truncate font-semibold">{f.name}</span>
                      <span className="ml-2 shrink-0 text-slate-500">{formatBytes(f.size)}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="submit"
              disabled={converting || !pack?.isActive}
              className="inline-flex items-center gap-2 rounded-lg bg-eltnoy-navy-800 px-5 py-2.5 text-sm font-extrabold text-white hover:bg-brand-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {converting ? 'Converting…' : `Convert & Download (${currentMeta.outputExt.toUpperCase()})`}
            </button>
            {lastOutput && (
              <button
                type="button"
                onClick={() => downloadBase64File(lastOutput.base64, lastOutput.mimeType, lastOutput.fileName)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-300 bg-emerald-50 px-4 py-2.5 text-xs font-extrabold text-emerald-900 hover:bg-emerald-100"
              >
                <Download className="h-4 w-4" /> Download {lastOutput.fileName} ({formatBytes(lastOutput.sizeBytes)})
              </button>
            )}
          </div>
        </form>
      </section>

      {/* Recent Conversion History */}
      {pack && pack.recentHistory.length > 0 && (
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <h3 className="text-base font-extrabold text-eltnoy-navy-800">Recent Conversions</h3>
          <div className="mt-3 overflow-x-auto">
            <table className="w-full min-w-[560px] text-left text-xs">
              <thead className="bg-slate-50 uppercase text-slate-500">
                <tr>
                  <th className="p-2.5">Tool</th>
                  <th className="p-2.5">Input</th>
                  <th className="p-2.5">Output File</th>
                  <th className="p-2.5">Size</th>
                  <th className="p-2.5">Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {pack.recentHistory.map((h) => (
                  <tr key={h.id}>
                    <td className="p-2.5 font-bold text-eltnoy-navy-800">{toolMetaByKind[h.kind]?.label ?? h.kind}</td>
                    <td className="p-2.5 text-slate-600">{h.inputName}</td>
                    <td className="p-2.5 font-mono text-slate-800">{h.outputName}</td>
                    <td className="p-2.5 text-slate-500">{formatBytes(h.outputBytes)}</td>
                    <td className="p-2.5 text-slate-500">{new Date(h.at).toLocaleString('en-IN')}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
};
