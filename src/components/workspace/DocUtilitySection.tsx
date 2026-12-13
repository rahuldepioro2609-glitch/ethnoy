import React, { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  Coins,
  Download,
  ExternalLink,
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
  DOC_UTILITY_CREDITS_PER_FILE,
  DOC_UTILITY_CREDIT_PRICE_INR,
  DOC_UTILITY_FREE_FILES,
  DOC_UTILITY_MAX_BATCH_FILES,
  DOC_UTILITY_MAX_FILE_BYTES,
  DOC_UTILITY_PLANS,
  DOC_UTILITY_PURCHASE_PLAN_IDS,
  DOC_UTILITY_TOOL_META,
  DOC_UTILITY_YEARLY_UNLIMITED_INR,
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

  // Free trial & credit purchase flyer state
  const [activatingTrial, setActivatingTrial] = useState(false);
  const [showPurchaseFlyer, setShowPurchaseFlyer] = useState(false);
  const [selectedPlan, setSelectedPlan] = useState<DocUtilityPlanId>('credits_300');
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

  const handleActivateFreeTrial = async () => {
    setError(null);
    setNotice(null);
    setActivatingTrial(true);
    try {
      const res = await apiRequest<{ pack: ResolvedDocUtilityPack }>('/api/center/doc-utility/activate-request', {
        method: 'POST',
        body: JSON.stringify({ mode: 'free_trial' }),
      });
      setPack(res.pack);
      setNotice(`Utility Tool Suite activated! You now have ${DOC_UTILITY_FREE_FILES} free file conversions.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not activate free trial.');
    } finally {
      setActivatingTrial(false);
    }
  };

  const handlePurchaseSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setSubmittingPayment(true);
    try {
      const res = await apiRequest<{ pack: ResolvedDocUtilityPack }>('/api/center/doc-utility/activate-request', {
        method: 'POST',
        body: JSON.stringify({
          mode: 'purchase',
          planId: selectedPlan,
          utrNumber: utrNumber.trim(),
          payerName: payerName.trim(),
          paymentDate,
        }),
      });
      setPack(res.pack);
      setUtrNumber('');
      setNotice(
        `Payment proof submitted for ${activePlanSpec.shortLabel} (₹${activePlanSpec.subtotalInr} + ₹${activePlanSpec.gstInr} GST = ₹${activePlanSpec.totalInr})! Super Admin will verify your UTR and ${
          activePlanSpec.kind === 'credits'
            ? `add ${activePlanSpec.credits} credits to your balance.`
            : `unlock 1-year unlimited access (${activePlanSpec.validityDays} days).`
        }`,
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

  const needsTrialActivation = Boolean(
    pack && !pack.trialActivated && !pack.isUnlimitedActive && pack.creditsBalance < pack.creditsPerFile,
  );
  const shouldShowFlyer = Boolean(
    pack && (pack.needsCreditPurchase || Boolean(pack.pendingPurchase) || showPurchaseFlyer),
  );

  return (
    <div className="space-y-5">
      {/* Header & Pack Status Strip */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-1.5 rounded-full bg-brand-50 px-3 py-1 text-xs font-extrabold text-brand-800">
              <Sparkles className="h-3.5 w-3.5" /> {DOC_UTILITY_FREE_FILES} Free Files · ₹{DOC_UTILITY_CREDIT_PRICE_INR}/Credit ({DOC_UTILITY_CREDITS_PER_FILE} Credits/File) · ₹{DOC_UTILITY_YEARLY_UNLIMITED_INR}/Yr Unlimited (+18% GST)
            </div>
            <h2 className="mt-2 text-xl font-black text-eltnoy-navy-800">Document Utility Suite — JPG ↔ PDF, Word ↔ PDF &amp; Converters</h2>
            <p className="mt-1 text-sm text-slate-600">
              Convert JPG to PDF, PDF to JPG, Word to PDF, PDF to Word, merge PDFs, compress/convert images, and export official notices inside one fast workspace.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {pack && pack.trialActivated && !pack.isUnlimitedActive && (
              <button
                type="button"
                onClick={() => setShowPurchaseFlyer((prev) => !prev)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-brand-700 px-3.5 py-2 text-xs font-extrabold text-white hover:bg-brand-600"
              >
                <Coins className="h-3.5 w-3.5" /> {shouldShowFlyer && !pack.needsCreditPurchase && !pack.pendingPurchase ? 'Hide Credit Plans' : 'Buy Credits / Upgrade'}
              </button>
            )}
            <button
              type="button"
              onClick={() => void loadStatus()}
              disabled={loading}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-60"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} /> Refresh
            </button>
          </div>
        </div>

        {pack && (
          <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className={`rounded-xl border p-3.5 ${pack.canConvert ? 'border-emerald-200 bg-emerald-50/70' : pack.pendingPurchase ? 'border-amber-200 bg-amber-50/70' : 'border-slate-200 bg-slate-50'}`}>
              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Suite Status</p>
              <p className={`mt-1 flex items-center gap-1.5 text-sm font-black capitalize ${pack.canConvert ? 'text-emerald-800' : pack.pendingPurchase ? 'text-amber-800' : 'text-slate-800'}`}>
                {pack.canConvert ? <CheckCircle2 className="h-4 w-4" /> : pack.pendingPurchase ? <Clock className="h-4 w-4" /> : <Lock className="h-4 w-4" />}
                {pack.isUnlimitedActive ? 'Yearly Unlimited' : pack.canConvert ? 'Active' : pack.pendingPurchase ? 'Purchase Pending' : 'Activation Needed'}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Free Files</p>
              <p className="mt-1 text-sm font-black text-eltnoy-navy-800">
                {pack.freeFilesRemaining} / {pack.freeFilesTotal} left
              </p>
              <p className="mt-0.5 text-[11px] text-slate-500">
                {pack.trialActivated ? `${pack.freeFilesUsed} used after activation` : 'Activate to unlock 5 free files'}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Credit Balance</p>
              <p className="mt-1 text-sm font-black text-eltnoy-navy-800">
                {pack.isUnlimitedActive
                  ? `Unlimited · ${pack.daysRemaining}d left`
                  : `${pack.creditsBalance} credits`}
              </p>
              <p className="mt-0.5 text-[11px] text-slate-500">
                {pack.isUnlimitedActive
                  ? (pack.unlimitedExpiresAt ? `Expires ${new Date(pack.unlimitedExpiresAt).toLocaleDateString('en-IN')}` : '1-year unlimited active')
                  : `${pack.creditsPerFile} credits per file · ₹${pack.creditPriceInr}/credit`}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Total Conversions</p>
              <p className="mt-1 text-sm font-black text-eltnoy-navy-800">{pack.totalConversions}</p>
              <p className="mt-0.5 text-[11px] text-slate-500">All 8 document &amp; image tools</p>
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

      {/* State 1: Activate 5 Free Files Trial */}
      {needsTrialActivation && (
        <section className="rounded-2xl border border-emerald-200 bg-gradient-to-br from-emerald-50/80 via-white to-sky-50/50 p-5 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="max-w-2xl">
              <div className="inline-flex items-center gap-1.5 rounded-full bg-emerald-100 px-3 py-1 text-[11px] font-extrabold text-emerald-900">
                <Sparkles className="h-3.5 w-3.5" /> Free Trial Activation · 5 Free File Conversions
              </div>
              <h3 className="mt-2 text-lg font-black text-eltnoy-navy-800">
                Activate Utility Tool Suite — Get {DOC_UTILITY_FREE_FILES} Files Completely Free
              </h3>
              <p className="mt-1 text-sm text-slate-600">
                Activate once to unlock <strong>{DOC_UTILITY_FREE_FILES} free file conversions</strong> across all 8 tools immediately. After your 5 free files, purchase credits at <strong>1 Credit = ₹{DOC_UTILITY_CREDIT_PRICE_INR}</strong> (<strong>{DOC_UTILITY_CREDITS_PER_FILE} credits per file</strong>, packs of 300 / 600 / 900 credits) or unlock <strong>1 Year Unlimited Access for ₹{DOC_UTILITY_YEARLY_UNLIMITED_INR}</strong>. <strong>+18% GST</strong> applies on every payment.
              </p>
            </div>
            <div className="flex flex-col items-stretch gap-2 sm:items-end">
              <button
                type="button"
                disabled={activatingTrial}
                onClick={() => void handleActivateFreeTrial()}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-700 px-5 py-3 text-sm font-extrabold text-white shadow-sm hover:bg-emerald-600 disabled:opacity-60"
              >
                <Sparkles className="h-4 w-4" /> {activatingTrial ? 'Activating…' : 'Activate Now (5 Free Files)'}
              </button>
              <button
                type="button"
                onClick={() => setShowPurchaseFlyer(true)}
                className="text-xs font-bold text-brand-700 underline hover:text-brand-800"
              >
                Or purchase credits / yearly unlimited directly
              </button>
            </div>
          </div>
        </section>
      )}

      {/* State 2: Purchase Credits / Yearly Unlimited Flyer (+18% GST) */}
      {pack && shouldShowFlyer && (
        <section className="rounded-2xl border-2 border-brand-300 bg-gradient-to-br from-brand-50/70 via-white to-amber-50/40 p-5 shadow-md">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="max-w-2xl">
              <div className="inline-flex items-center gap-1.5 rounded-full bg-amber-100 px-3 py-1 text-[11px] font-extrabold text-amber-950">
                <Coins className="h-3.5 w-3.5" /> Purchase Credits Flyer · 1 Credit = ₹{DOC_UTILITY_CREDIT_PRICE_INR} · {DOC_UTILITY_CREDITS_PER_FILE} Credits / File · +18% GST
              </div>
              <h3 className="mt-2 text-lg font-black text-eltnoy-navy-800">
                {pack.needsCreditPurchase
                  ? 'Your 5 Free Files Are Used — Purchase Credits or Yearly Unlimited to Continue'
                  : 'Purchase Utility Credits or Upgrade to 1-Year Unlimited Access'}
              </h3>
              <p className="mt-1 text-sm text-slate-600">
                Every credit costs <strong>₹1</strong> and is added 1:1 to your balance upon verification. Each file conversion uses <strong>1.5 credits</strong>. Minimum credit pack is <strong>300 credits</strong> (300 / 600 / 900) or choose <strong>One-Time Yearly Unlimited (₹2,000)</strong>. <strong>18% GST</strong> is applied on every payment.
              </p>
              {pack.decisionNote && (
                <p className="mt-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-800">
                  Admin Note: {pack.decisionNote}
                </p>
              )}
            </div>
            <div className="rounded-xl border border-slate-200 bg-white px-4 py-3 text-xs shadow-xs">
              <p className="font-bold uppercase tracking-wider text-slate-500">ELTNOY UPI Payment (GST Included)</p>
              <p className="mt-1 font-mono text-sm font-black text-brand-800">{upi.upiId}</p>
              <p className="text-slate-600">Payee: <strong>{upi.upiPayeeName}</strong></p>
              <div className="mt-2 space-y-0.5 border-t border-slate-100 pt-2 text-[11px] text-slate-700">
                <div className="flex justify-between gap-4">
                  <span>Base ({activePlanSpec.shortLabel}):</span>
                  <span className="font-bold">₹{activePlanSpec.subtotalInr.toLocaleString('en-IN')}</span>
                </div>
                <div className="flex justify-between gap-4">
                  <span>GST (18%):</span>
                  <span className="font-bold">₹{activePlanSpec.gstInr.toLocaleString('en-IN')}</span>
                </div>
                <div className="flex justify-between gap-4 border-t border-slate-100 pt-1 text-xs font-black text-brand-800">
                  <span>Total Payable:</span>
                  <span>₹{activePlanSpec.totalInr.toLocaleString('en-IN')}</span>
                </div>
              </div>
            </div>
          </div>

          {/* 4 Plan Cards: 300, 600, 900 Credits + ₹2,000 Yearly Unlimited */}
          {!pack.pendingPurchase && (
            <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {DOC_UTILITY_PURCHASE_PLAN_IDS.map((planId) => {
                const spec = DOC_UTILITY_PLANS[planId];
                const isSelected = selectedPlan === planId;
                const estFiles = spec.kind === 'credits' ? Math.floor(spec.credits / DOC_UTILITY_CREDITS_PER_FILE) : null;
                return (
                  <button
                    key={planId}
                    type="button"
                    onClick={() => setSelectedPlan(planId)}
                    className={`flex flex-col justify-between rounded-xl border p-3.5 text-left transition ${
                      isSelected
                        ? 'border-brand-700 bg-white ring-2 ring-brand-600/30 shadow-sm'
                        : 'border-slate-200 bg-white/80 hover:border-slate-300'
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-black text-eltnoy-navy-800">{spec.shortLabel}</span>
                        {spec.badge && (
                          <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-extrabold text-emerald-800">
                            {spec.badge}
                          </span>
                        )}
                      </div>
                      <p className="mt-1 text-[11px] text-slate-600">
                        {spec.kind === 'credits'
                          ? `${spec.credits} credits added · ~${estFiles} files (1.5 cr/file)`
                          : `Unlimited conversions for ${spec.validityDays} days`}
                      </p>
                    </div>
                    <div className="mt-3 border-t border-slate-100 pt-2">
                      <p className="text-base font-black text-brand-800">₹{spec.totalInr.toLocaleString('en-IN')}</p>
                      <p className="text-[10px] font-semibold text-slate-500">
                        ₹{spec.subtotalInr.toLocaleString('en-IN')} + ₹{spec.gstInr.toLocaleString('en-IN')} (18% GST)
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          )}

          {pack.pendingPurchase ? (
            <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-950">
              <p className="font-bold">Credit / Plan purchase request is under verification!</p>
              <p className="mt-1 text-xs">
                Plan: <strong>{DOC_UTILITY_PLANS[pack.pendingPurchase.planId].shortLabel}</strong> · Amount: <strong>₹{pack.pendingPurchase.subtotalInr} + ₹{pack.pendingPurchase.gstInr} (18% GST) = ₹{pack.pendingPurchase.totalInr}</strong> · UTR: <strong className="font-mono">{pack.pendingPurchase.utrNumber}</strong> · Payer: <strong>{pack.pendingPurchase.payerName}</strong> · Date: <strong>{pack.pendingPurchase.paymentDate}</strong>
              </p>
              <p className="mt-1 text-xs text-amber-800">Once Super Admin approves this UTR, your credits / unlimited plan will be added automatically.</p>
            </div>
          ) : (
            <form onSubmit={(e) => void handlePurchaseSubmit(e)} className="mt-4 grid gap-3 sm:grid-cols-4">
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
                  {submittingPayment ? 'Submitting…' : `Submit UTR (₹${activePlanSpec.totalInr.toLocaleString('en-IN')})`}
                </button>
              </div>
            </form>
          )}

          {pack.requisitionFormUrl && (
            <div className="mt-3 flex items-center justify-between rounded-xl border border-brand-200 bg-white px-4 py-2.5 text-xs">
              <span className="font-semibold text-slate-700">Prefer submitting via the ELTNOY Requisition Form?</span>
              <a
                href={pack.requisitionFormUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 rounded-lg bg-eltnoy-navy-800 px-3 py-1.5 font-bold text-white hover:bg-brand-700"
              >
                Open Requisition Form <ExternalLink className="h-3.5 w-3.5" />
              </a>
            </div>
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
            {pack && !pack.canConvert ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-1 text-[11px] font-bold text-amber-900">
                <Lock className="h-3 w-3" /> {pack.trialActivated ? 'Purchase Credits (1.5 cr/file)' : 'Activate 5 Free Files Above'}
              </span>
            ) : pack ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-1 text-[11px] font-bold text-emerald-900">
                {pack.isUnlimitedActive
                  ? 'Unlimited Access Active'
                  : pack.freeFilesRemaining > 0
                    ? `Free Trial (${pack.freeFilesRemaining} free left)`
                    : `Uses ${pack.creditsPerFile} credits (${pack.creditsBalance} left)`}
              </span>
            ) : null}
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
              disabled={converting || !pack?.canConvert}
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
