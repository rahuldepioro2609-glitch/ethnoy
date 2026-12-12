import React, { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  Download,
  FileImage,
  FileSpreadsheet,
  FileText,
  Image as ImageIcon,
  Layers,
  Lock,
  RefreshCw,
  Sliders,
  Sparkles,
  Upload,
} from 'lucide-react';
import { apiRequest } from '../../api';
import {
  DOC_UTILITY_ANNUAL_FEE_INR,
  DOC_UTILITY_MAX_BATCH_FILES,
  DOC_UTILITY_MAX_FILE_BYTES,
  DOC_UTILITY_PLANS,
  DOC_UTILITY_TOOL_META,
  type DocUtilityConversionKind,
  type DocUtilityPlanId,
  type ResolvedDocUtilityPack,
} from '../../utils/docUtility';

interface StatusResponse {
  pack: ResolvedDocUtilityPack;
  paymentGateway: {
    upiId: string;
    upiPayeeName: string;
  };
}

interface PdfJpgPage {
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  base64: string;
}

interface ConvertResponse {
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  base64: string;
  renderMode?: 'direct' | 'embedded_jpeg' | 'canvas_text' | 'client_canvas';
  pages?: PdfJpgPage[];
  pageTextBlocks?: string[][];
  summary: string;
  pack: ResolvedDocUtilityPack;
}

export interface DocUtilitySectionProps {
  initialTool?: DocUtilityConversionKind;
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

function renderTextLinesToJpegBase64(lines: string[], pageNum: number, totalPages: number, heading: string): PdfJpgPage {
  const canvas = document.createElement('canvas');
  canvas.width = 1240;
  canvas.height = 1754;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas is unavailable in this browser.');

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Subtle top accent bar
  ctx.fillStyle = '#0B2A6B';
  ctx.fillRect(0, 0, canvas.width, 16);

  ctx.fillStyle = '#0B224B';
  ctx.font = 'bold 34px system-ui, -apple-system, sans-serif';
  ctx.fillText(heading.slice(0, 56) || 'Converted PDF Document', 80, 95);

  ctx.strokeStyle = '#E2E8F0';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(80, 120);
  ctx.lineTo(canvas.width - 80, 120);
  ctx.stroke();

  ctx.fillStyle = '#1E293B';
  ctx.font = '24px system-ui, -apple-system, sans-serif';
  let y = 175;
  const maxWidth = canvas.width - 160;
  for (const rawLine of lines) {
    const words = rawLine.split(/\s+/);
    let current = '';
    for (const word of words) {
      const test = current ? `${current} ${word}` : word;
      if (ctx.measureText(test).width > maxWidth && current) {
        if (y < canvas.height - 100) ctx.fillText(current, 80, y);
        y += 38;
        current = word;
      } else {
        current = test;
      }
    }
    if (current && y < canvas.height - 100) {
      ctx.fillText(current, 80, y);
      y += 44;
    }
  }

  ctx.fillStyle = '#64748B';
  ctx.font = '20px system-ui, -apple-system, sans-serif';
  ctx.fillText(`ELTNOY Document Utility · Page ${pageNum} of ${totalPages}`, 80, canvas.height - 46);

  const dataUrl = canvas.toDataURL('image/jpeg', 0.92);
  const base64 = dataUrl.split(',')[1] ?? '';
  const sizeBytes = Math.round((base64.length * 3) / 4);
  const safeBase = (heading || 'pdf-page').replace(/[^a-zA-Z0-9_-]+/g, '-').replace(/^-|-$/g, '').slice(0, 50) || 'pdf-page';
  return {
    fileName: totalPages === 1 ? `${safeBase}.jpg` : `${safeBase}-page-${pageNum}.jpg`,
    mimeType: 'image/jpeg',
    sizeBytes,
    base64,
  };
}

function convertImageInBrowser(
  file: File,
  targetFormat: 'image/jpeg' | 'image/png' | 'image/webp',
  quality: number,
  maxWidth: number,
): Promise<{ fileName: string; mimeType: string; base64: string; sizeBytes: number }> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      try {
        let w = img.naturalWidth || img.width;
        let h = img.naturalHeight || img.height;
        if (maxWidth > 0 && w > maxWidth) {
          h = Math.round((h * maxWidth) / w);
          w = maxWidth;
        }
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, w);
        canvas.height = Math.max(1, h);
        const ctx = canvas.getContext('2d');
        if (!ctx) throw new Error('Canvas unavailable.');
        if (targetFormat === 'image/jpeg') {
          ctx.fillStyle = '#FFFFFF';
          ctx.fillRect(0, 0, canvas.width, canvas.height);
        }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        const dataUrl = canvas.toDataURL(targetFormat, quality);
        const base64 = dataUrl.split(',')[1] ?? '';
        const sizeBytes = Math.round((base64.length * 3) / 4);
        const ext = targetFormat === 'image/png' ? '.png' : targetFormat === 'image/webp' ? '.webp' : '.jpg';
        const base = file.name.replace(/\.[a-z0-9]{2,5}$/i, '').replace(/[^a-zA-Z0-9_-]+/g, '-').slice(0, 60) || 'converted-image';
        URL.revokeObjectURL(url);
        resolve({ fileName: `${base}${ext}`, mimeType: targetFormat, base64, sizeBytes });
      } catch (err) {
        URL.revokeObjectURL(url);
        reject(err);
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Could not decode the selected image.'));
    };
    img.src = url;
  });
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

const TOOL_ORDER: DocUtilityConversionKind[] = [
  'images_to_pdf',
  'pdf_to_jpg',
  'docx_to_pdf',
  'pdf_to_docx',
  'merge_pdf',
  'image_convert',
  'text_to_pdf',
  'text_to_docx',
];

const TOOL_ICONS: Record<DocUtilityConversionKind, React.ComponentType<{ className?: string }>> = {
  images_to_pdf: ImageIcon,
  pdf_to_jpg: FileImage,
  docx_to_pdf: FileText,
  pdf_to_docx: FileSpreadsheet,
  merge_pdf: Layers,
  image_convert: Sliders,
  text_to_pdf: FileText,
  text_to_docx: FileText,
};

export const DocUtilitySection: React.FC<DocUtilitySectionProps> = ({ initialTool }) => {
  const [pack, setPack] = useState<ResolvedDocUtilityPack | null>(null);
  const [upi, setUpi] = useState<{ upiId: string; upiPayeeName: string }>({
    upiId: '8816876007@jio',
    upiPayeeName: 'ELTNOY',
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Payment activation form
  const [selectedPlan, setSelectedPlan] = useState<DocUtilityPlanId>('1_year');
  const [utrNumber, setUtrNumber] = useState('');
  const [payerName, setPayerName] = useState('');
  const [paymentDate, setPaymentDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [submittingPayment, setSubmittingPayment] = useState(false);

  // Converter state
  const [activeKind, setActiveKind] = useState<DocUtilityConversionKind>(initialTool ?? 'images_to_pdf');
  const [docTitle, setDocTitle] = useState('');
  const [docText, setDocText] = useState('');
  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
  const [converting, setConverting] = useState(false);
  const [lastOutput, setLastOutput] = useState<ConvertResponse | null>(null);
  const [renderedJpgPages, setRenderedJpgPages] = useState<PdfJpgPage[]>([]);

  // Image converter options
  const [imgFormat, setImgFormat] = useState<'image/jpeg' | 'image/png' | 'image/webp'>('image/jpeg');
  const [imgQuality, setImgQuality] = useState<number>(0.82);
  const [imgMaxWidth, setImgMaxWidth] = useState<number>(0);

  useEffect(() => {
    if (initialTool) {
      setActiveKind(initialTool);
      setSelectedFiles([]);
      setLastOutput(null);
      setRenderedJpgPages([]);
      setError(null);
    }
  }, [initialTool]);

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

  const activePlanSpec = DOC_UTILITY_PLANS[selectedPlan];

  const handleActivateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setSubmittingPayment(true);
    try {
      const res = await apiRequest<{ pack: ResolvedDocUtilityPack }>('/api/center/doc-utility/activate-request', {
        method: 'POST',
        body: JSON.stringify({
          planId: selectedPlan,
          utrNumber: utrNumber.trim(),
          payerName: payerName.trim(),
          paymentDate,
        }),
      });
      setPack(res.pack);
      setUtrNumber('');
      setNotice(
        `Payment proof submitted for ${activePlanSpec.label} (₹${activePlanSpec.feeInr})! Super Admin will verify your UTR and activate unlimited conversions for ${activePlanSpec.validityDays} days.`,
      );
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
    setRenderedJpgPages([]);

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
      if (activeKind === 'image_convert') {
        const converted = await convertImageInBrowser(selectedFiles[0], imgFormat, imgQuality, imgMaxWidth);
        const res = await apiRequest<ConvertResponse>('/api/center/doc-utility/convert', {
          method: 'POST',
          body: JSON.stringify({
            kind: 'image_convert',
            title: selectedFiles[0].name,
            clientOutputName: converted.fileName,
            clientOutputBytes: converted.sizeBytes,
          }),
        });
        setPack(res.pack);
        const mergedOut: ConvertResponse = {
          ...res,
          fileName: converted.fileName,
          mimeType: converted.mimeType,
          sizeBytes: converted.sizeBytes,
          base64: converted.base64,
        };
        setLastOutput(mergedOut);
        setNotice(`Converted ${selectedFiles[0].name} → ${converted.fileName} (${formatBytes(converted.sizeBytes)}).`);
        downloadBase64File(converted.base64, converted.mimeType, converted.fileName);
        return;
      }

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

      if (activeKind === 'pdf_to_jpg') {
        let jpgPages: PdfJpgPage[] = [];
        if (res.renderMode === 'embedded_jpeg' && res.pages && res.pages.length > 0) {
          jpgPages = res.pages;
        } else if (res.renderMode === 'canvas_text' && res.pageTextBlocks && res.pageTextBlocks.length > 0) {
          const heading = docTitle.trim() || selectedFiles[0]?.name.replace(/\.pdf$/i, '') || 'PDF Page';
          jpgPages = res.pageTextBlocks.map((lines, idx) =>
            renderTextLinesToJpegBase64(lines, idx + 1, res.pageTextBlocks!.length, heading),
          );
        }
        if (jpgPages.length > 0) {
          setRenderedJpgPages(jpgPages);
          setLastOutput({
            ...res,
            fileName: jpgPages[0].fileName,
            mimeType: jpgPages[0].mimeType,
            sizeBytes: jpgPages[0].sizeBytes,
            base64: jpgPages[0].base64,
          });
          setNotice(`Converted PDF into ${jpgPages.length} JPG image(s). Page 1 downloaded automatically.`);
          downloadBase64File(jpgPages[0].base64, jpgPages[0].mimeType, jpgPages[0].fileName);
          return;
        }
      }

      setLastOutput(res);
      setNotice(res.summary);
      if (res.base64) {
        downloadBase64File(res.base64, res.mimeType, res.fileName);
      }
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
              <Sparkles className="h-3.5 w-3.5" /> One-Time Utility Pack · ₹199 (6 Months) or ₹{DOC_UTILITY_ANNUAL_FEE_INR} (1 Year)
            </div>
            <h2 className="mt-2 text-xl font-black text-eltnoy-navy-800">Document Utility Suite — JPG ↔ PDF, Word ↔ PDF &amp; Converters</h2>
            <p className="mt-1 text-sm text-slate-600">
              Convert JPG to PDF, PDF to JPG, Word to PDF, PDF to Word, merge PDFs, compress/convert images, and export official notices — all inside one fast workspace.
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
              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Plan Validity</p>
              <p className="mt-1 text-sm font-black text-eltnoy-navy-800">
                {pack.isActive ? `${pack.daysRemaining} days remaining` : `₹${pack.feeInr} / ${pack.validityDays} days`}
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
                  ? `Payment Under Verification (₹${pack.feeInr} · ${pack.validityDays} Days)`
                  : pack.status === 'expired'
                    ? 'Renew Document Utility Pack — Activate Now'
                    : 'Activate Now — Unlock All 8 Document & Image Converters'}
              </h3>
              <p className="mt-1 text-sm text-slate-600">
                Choose a 6-month or 1-year one-time pack, pay via UPI, and submit your UTR below. Super Admin verifies within minutes and unlocks unlimited conversions.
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
              <p className="text-slate-600">
                Payee: <strong>{upi.upiPayeeName}</strong> · Amount: <strong>₹{activePlanSpec.feeInr}</strong>
              </p>
            </div>
          </div>

          {pack.status !== 'pending_verification' && (
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              {(['6_months', '1_year'] as const).map((planId) => {
                const spec = DOC_UTILITY_PLANS[planId];
                const isSelected = selectedPlan === planId;
                return (
                  <button
                    key={planId}
                    type="button"
                    onClick={() => setSelectedPlan(planId)}
                    className={`flex items-center justify-between rounded-xl border p-3.5 text-left transition ${
                      isSelected
                        ? 'border-brand-700 bg-white ring-2 ring-brand-600/30 shadow-xs'
                        : 'border-slate-200 bg-white/70 hover:border-slate-300'
                    }`}
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-black text-eltnoy-navy-800">{spec.label}</span>
                        {spec.badge && (
                          <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-extrabold text-emerald-800">
                            {spec.badge}
                          </span>
                        )}
                      </div>
                      <p className="mt-0.5 text-xs text-slate-500">Unlimited conversions for {spec.validityDays} days · One-time fee</p>
                    </div>
                    <div className="text-right">
                      <span className="text-lg font-black text-brand-800">₹{spec.feeInr}</span>
                    </div>
                  </button>
                );
              })}
            </div>
          )}

          {pack.status === 'pending_verification' ? (
            <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-950">
              <p className="font-bold">Activation request received!</p>
              <p className="mt-1 text-xs">
                Plan: <strong>{DOC_UTILITY_PLANS[pack.planId].label} (₹{pack.feeInr})</strong> · UTR: <strong className="font-mono">{pack.utrNumber}</strong> · Payer: <strong>{pack.payerName}</strong> · Date: <strong>{pack.paymentDate}</strong>
              </p>
              <p className="mt-1 text-xs text-amber-800">Once Super Admin approves this UTR, all 8 converters below will unlock automatically.</p>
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
                  {submittingPayment ? 'Submitting…' : `Activate Now (₹${activePlanSpec.feeInr})`}
                </button>
              </div>
            </form>
          )}
        </section>
      )}

      {/* 8 Converter Tool Tabs & Workspace */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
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
                  setRenderedJpgPages([]);
                  setError(null);
                }}
                className={`flex items-start gap-2.5 rounded-xl border p-3 text-left transition ${
                  selected
                    ? 'border-brand-600 bg-brand-50/70 ring-1 ring-brand-600'
                    : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50'
                }`}
              >
                <div className={`rounded-lg p-2 ${selected ? 'bg-brand-700 text-white' : 'bg-slate-100 text-slate-700'}`}>
                  <Icon className="h-4 w-4" />
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-extrabold text-eltnoy-navy-800">{meta.label}</p>
                  <p className="mt-0.5 line-clamp-2 text-[11px] text-slate-500">{meta.description}</p>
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
                <Lock className="h-3 w-3" /> Activate Utility Pack (₹199 / ₹300)
              </span>
            )}
          </div>

          {activeKind === 'image_convert' && (
            <div className="grid gap-3 rounded-xl border border-slate-200 bg-white p-3.5 sm:grid-cols-3">
              <label className="text-xs font-bold text-slate-700">
                Output Format
                <select
                  value={imgFormat}
                  onChange={(e) => setImgFormat(e.target.value as 'image/jpeg' | 'image/png' | 'image/webp')}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs font-semibold"
                >
                  <option value="image/jpeg">JPG (.jpg) — Best for forms</option>
                  <option value="image/png">PNG (.png) — Lossless</option>
                  <option value="image/webp">WebP (.webp) — Ultra small</option>
                </select>
              </label>
              <label className="text-xs font-bold text-slate-700">
                Compression Quality ({Math.round(imgQuality * 100)}%)
                <input
                  type="range"
                  min={0.4}
                  max={1}
                  step={0.05}
                  value={imgQuality}
                  onChange={(e) => setImgQuality(Number(e.target.value))}
                  className="mt-2.5 w-full accent-brand-700"
                />
              </label>
              <label className="text-xs font-bold text-slate-700">
                Resize Max Width
                <select
                  value={imgMaxWidth}
                  onChange={(e) => setImgMaxWidth(Number(e.target.value))}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs font-semibold"
                >
                  <option value={0}>Keep original dimensions</option>
                  <option value={1600}>1600 px (HD Document)</option>
                  <option value={1080}>1080 px (Web / Social)</option>
                  <option value={600}>600 px (Passport / Portal)</option>
                </select>
              </label>
            </div>
          )}

          {activeKind !== 'image_convert' && (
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
          )}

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
              {converting
                ? 'Converting…'
                : activeKind === 'image_convert'
                  ? `Convert & Download (${imgFormat.split('/')[1].toUpperCase()})`
                  : `Convert & Download (${currentMeta.outputExt.toUpperCase()})`}
            </button>
            {lastOutput && lastOutput.base64 && (
              <button
                type="button"
                onClick={() => downloadBase64File(lastOutput.base64, lastOutput.mimeType, lastOutput.fileName)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-300 bg-emerald-50 px-4 py-2.5 text-xs font-extrabold text-emerald-900 hover:bg-emerald-100"
              >
                <Download className="h-4 w-4" /> Download {lastOutput.fileName} ({formatBytes(lastOutput.sizeBytes)})
              </button>
            )}
          </div>

          {renderedJpgPages.length > 1 && (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-3.5">
              <p className="text-xs font-extrabold text-emerald-900">
                All Extracted JPG Pages ({renderedJpgPages.length})
              </p>
              <div className="mt-2 flex flex-wrap gap-2">
                {renderedJpgPages.map((pg, idx) => (
                  <button
                    key={`${pg.fileName}-${idx}`}
                    type="button"
                    onClick={() => downloadBase64File(pg.base64, pg.mimeType, pg.fileName)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-300 bg-white px-3 py-1.5 text-xs font-bold text-emerald-900 hover:bg-emerald-100"
                  >
                    <Download className="h-3.5 w-3.5" /> Page {idx + 1} ({formatBytes(pg.sizeBytes)})
                  </button>
                ))}
              </div>
            </div>
          )}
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
