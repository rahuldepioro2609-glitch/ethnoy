import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  BookOpen,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Download,
  ExternalLink,
  FileUp,
  ImagePlus,
  IndianRupee,
  Lock,
  Printer,
  RefreshCw,
  Smartphone,
  Sparkles,
  Upload,
  X,
} from 'lucide-react';
import { readImageFileAsDataUrl } from '../mcqFormats';
import {
  MCQ_PLATFORM_COMMISSION_PERCENT,
  type McqPdfCollection,
  type McqPdfMartItem,
} from '../types';
import {
  computeCreatorPayoutInr,
  COPY_PROTECTION_HONEST_NOTE,
  EXAM_CATEGORIES,
  formatBytes,
  getSubjectTheme,
  PDF_MART_MAX_UPLOAD_BYTES,
  PDF_MART_MAX_UPLOAD_MB,
  PUBLICATION_LANGUAGES,
  QUICK_PRICES,
  QUICK_SUBJECTS,
} from './pdfMartUtils';

export interface PdfPublishWizardProps {
  open: boolean;
  academyName: string;
  collections: McqPdfCollection[];
  defaultCollectionId?: string;
  defaultSubject?: string;
  onClose: () => void;
  onPublished: (item: McqPdfMartItem, isPublished: boolean) => void;
  onNotify: (type: 'ok' | 'err', msg: string) => void;
}

type WizardStep = 1 | 2 | 3 | 4;
type SourceMode = 'upload' | 'link';
type PreviewMode = 'bookshelf' | 'flipbook' | 'mobile';

export const PdfPublishWizard: React.FC<PdfPublishWizardProps> = ({
  open,
  academyName,
  collections,
  defaultCollectionId = '',
  defaultSubject = '',
  onClose,
  onPublished,
  onNotify,
}) => {
  const xhrRef = useRef<XMLHttpRequest | null>(null);

  const [step, setStep] = useState<WizardStep>(1);
  const [sourceMode, setSourceMode] = useState<SourceMode>('upload');
  const [dragActive, setDragActive] = useState(false);

  // Step 1 state
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [externalUrl, setExternalUrl] = useState('');
  const [uploadState, setUploadState] = useState<'idle' | 'uploading' | 'compressing' | 'done' | 'error'>('idle');
  const [uploadPct, setUploadPct] = useState(0);
  const [uploadError, setUploadError] = useState('');

  // Step 2 state
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [authorName, setAuthorName] = useState(academyName || '');
  const [subject, setSubject] = useState(defaultSubject || 'General');
  const [examCategory, setExamCategory] = useState('');
  const [language, setLanguage] = useState('English');
  const [tagsInput, setTagsInput] = useState('');
  const [collectionId, setCollectionId] = useState(defaultCollectionId || '');
  const [coverImageUrl, setCoverImageUrl] = useState('');

  // Step 3 state
  const [pricingType, setPricingType] = useState<'free' | 'paid'>('free');
  const [priceInr, setPriceInr] = useState('49');
  const [previewPageLimit, setPreviewPageLimit] = useState('3');
  const [allowDownload, setAllowDownload] = useState(false);
  const [allowPrint, setAllowPrint] = useState(false);
  const [visibility, setVisibility] = useState<'public' | 'unlisted' | 'students_only'>('public');
  const [studentAccess, setStudentAccess] = useState<'all' | 'enrolled' | 'purchasers'>('all');

  // Step 4 state
  const [previewMode, setPreviewMode] = useState<PreviewMode>('bookshelf');
  const [submitting, setSubmitting] = useState(false);
  const [successBanner, setSuccessBanner] = useState('');

  // Pre-fill target collection & subject whenever wizard opens from a specific rack
  useEffect(() => {
    if (!open) return;
    setCollectionId(defaultCollectionId || '');
    if (defaultSubject && defaultSubject.trim()) {
      setSubject(defaultSubject.trim());
    } else if (defaultCollectionId) {
      const targetCol = collections.find((c) => c.id === defaultCollectionId);
      setSubject(targetCol?.subject?.trim() || targetCol?.name?.trim() || 'General');
    } else {
      setSubject('General');
    }
  }, [open, defaultCollectionId, defaultSubject, collections]);

  if (!open) return null;

  const targetCollectionName = collectionId
    ? collections.find((c) => c.id === collectionId)?.name || ''
    : '';

  const effectivePrice = pricingType === 'paid' ? Math.max(1, Number(priceInr) || 0) : 0;
  const payout = computeCreatorPayoutInr(effectivePrice, MCQ_PLATFORM_COMMISSION_PERCENT);
  const parsedTags = tagsInput
    .split(',')
    .map((t) => t.trim())
    .filter(Boolean)
    .slice(0, 15);
  const theme = getSubjectTheme(subject);

  const resetAndClose = () => {
    if (xhrRef.current) {
      xhrRef.current.abort();
      xhrRef.current = null;
    }
    setStep(1);
    setSelectedFile(null);
    setExternalUrl('');
    setUploadState('idle');
    setUploadPct(0);
    setUploadError('');
    setTitle('');
    setDescription('');
    setAuthorName(academyName || '');
    setSubject('General');
    setExamCategory('');
    setLanguage('English');
    setTagsInput('');
    setCollectionId('');
    setCoverImageUrl('');
    setPricingType('free');
    setPriceInr('49');
    setPreviewPageLimit('3');
    setAllowDownload(false);
    setAllowPrint(false);
    setVisibility('public');
    setStudentAccess('all');
    setSuccessBanner('');
    onClose();
  };

  const handleSelectFile = (file: File | null) => {
    if (!file) return;
    setUploadError('');
    if (!file.name.toLowerCase().endsWith('.pdf') && file.type !== 'application/pdf') {
      setUploadError('Only valid .pdf files are supported.');
      return;
    }
    if (file.size > PDF_MART_MAX_UPLOAD_BYTES) {
      setUploadError(`File exceeds the ${PDF_MART_MAX_UPLOAD_MB} MB upload limit.`);
      return;
    }
    setSelectedFile(file);
    if (!title.trim()) {
      setTitle(file.name.replace(/\.pdf$/i, '').replace(/[_-]+/g, ' ').trim());
    }
  };

  const handleCoverPick = async (file: File | null) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      onNotify('err', 'Please select a PNG, JPG, or WebP cover image.');
      return;
    }
    if (file.size > 4 * 1024 * 1024) {
      onNotify('err', 'Cover image must be under 4 MB.');
      return;
    }
    try {
      const dataUrl = await readImageFileAsDataUrl(file);
      setCoverImageUrl(dataUrl);
    } catch {
      onNotify('err', 'Failed to read cover image.');
    }
  };

  const canProceedStep1 =
    sourceMode === 'upload' ? Boolean(selectedFile) : externalUrl.trim().length >= 8;
  const canProceedStep2 = title.trim().length >= 2;

  const cancelUpload = () => {
    if (xhrRef.current) {
      xhrRef.current.abort();
      xhrRef.current = null;
    }
    setUploadState('idle');
    setUploadPct(0);
    setSubmitting(false);
    setUploadError('Upload cancelled. You can retry whenever ready.');
  };

  const handleFinalSubmit = async (publishNow: boolean) => {
    if (!canProceedStep1 || !canProceedStep2) {
      onNotify('err', 'Please complete the PDF source and publication title.');
      return;
    }
    setSubmitting(true);
    setUploadError('');

    try {
      let createdItem: McqPdfMartItem | null = null;

      if (sourceMode === 'upload' && selectedFile) {
        setUploadState('uploading');
        setUploadPct(5);

        const uploadResponse = await new Promise<{ item: McqPdfMartItem }>((resolve, reject) => {
          const xhr = new XMLHttpRequest();
          xhrRef.current = xhr;
          xhr.open('POST', '/api/mcq-studio/pdf-mart/upload', true);
          xhr.withCredentials = true;
          xhr.setRequestHeader('Content-Type', 'application/pdf');
          xhr.setRequestHeader('x-pdf-title', encodeURIComponent(title.trim()));
          xhr.setRequestHeader('x-pdf-subject', encodeURIComponent(subject.trim() || 'General'));
          xhr.setRequestHeader('x-pdf-description', encodeURIComponent(description.trim()));
          xhr.setRequestHeader('x-pdf-author', encodeURIComponent(authorName.trim()));
          xhr.setRequestHeader('x-pdf-price-inr', String(effectivePrice));
          xhr.setRequestHeader('x-pdf-printable', allowPrint ? '1' : '0');
          xhr.setRequestHeader('x-pdf-active', '0');

          xhr.upload.onprogress = (ev) => {
            if (ev.lengthComputable && ev.total > 0) {
              const pct = Math.min(92, Math.round((ev.loaded / ev.total) * 92));
              setUploadPct(pct);
              if (pct >= 90) setUploadState('compressing');
            }
          };

          xhr.onload = () => {
            xhrRef.current = null;
            if (xhr.status >= 200 && xhr.status < 300) {
              try {
                resolve(JSON.parse(xhr.responseText));
              } catch {
                reject(new Error('Invalid server response after PDF upload.'));
              }
            } else {
              let msg = 'PDF upload failed on server.';
              try {
                const parsed = JSON.parse(xhr.responseText);
                if (parsed?.error) msg = parsed.error;
              } catch {
                // ignore
              }
              reject(new Error(msg));
            }
          };

          xhr.onerror = () => {
            xhrRef.current = null;
            reject(new Error('Network error during upload. Check your connection and retry.'));
          };

          xhr.onabort = () => {
            xhrRef.current = null;
            reject(new Error('Upload cancelled.'));
          };

          xhr.send(selectedFile);
        });

        createdItem = uploadResponse.item;
        setUploadPct(96);

        // Apply extended V2 metadata via PATCH
        const patchRes = await fetch(`/api/mcq-studio/pdf-mart/${encodeURIComponent(createdItem.id)}`, {
          method: 'PATCH',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            title: title.trim(),
            subject: subject.trim() || 'General',
            description: description.trim(),
            authorName: authorName.trim(),
            examCategory: examCategory.trim(),
            language,
            tags: parsedTags,
            collectionId: collectionId || null,
            coverImageUrl: coverImageUrl || '',
            priceInr: effectivePrice,
            previewPageLimit: Math.max(0, Math.min(50, Number(previewPageLimit) || 3)),
            allowDownload,
            allowPrint,
            isPrintable: allowPrint,
            visibility,
            studentAccess,
            isActive: publishNow,
          }),
        });
        if (!patchRes.ok) {
          const patchErr = (await patchRes.json().catch(() => null)) as { error?: string } | null;
          throw new Error(patchErr?.error || 'PDF uploaded as draft, but saving publication settings failed.');
        }
        const patched = (await patchRes.json()) as { item?: McqPdfMartItem };
        if (patched.item) createdItem = patched.item;
        setUploadPct(100);
        setUploadState('done');
      } else {
        const res = await fetch('/api/mcq-studio/pdf-mart', {
          method: 'POST',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            title: title.trim(),
            subject: subject.trim() || 'General',
            description: description.trim(),
            fileUrl: externalUrl.trim(),
            authorName: authorName.trim(),
            examCategory: examCategory.trim(),
            language,
            tags: parsedTags,
            collectionId: collectionId || null,
            coverImageUrl: coverImageUrl || '',
            priceInr: effectivePrice,
            previewPageLimit: Math.max(0, Math.min(50, Number(previewPageLimit) || 3)),
            allowDownload,
            allowPrint,
            isPrintable: allowPrint,
            visibility,
            studentAccess,
            isActive: publishNow,
          }),
        });
        const data = (await res.json()) as { item?: McqPdfMartItem; error?: string };
        if (!res.ok || !data.item) {
          throw new Error(data.error || 'Failed to save publication.');
        }
        createdItem = data.item;
      }

      if (createdItem) {
        setSuccessBanner(
          publishNow
            ? `"${createdItem.title}" is now live on your PDF Mart bookshelf!`
            : `"${createdItem.title}" saved as a draft.`,
        );
        onPublished(createdItem, publishNow);
        window.setTimeout(() => {
          resetAndClose();
        }, 900);
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Processing failed. Please retry.';
      setUploadState('error');
      setUploadError(msg);
      onNotify('err', msg);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="PDF Publishing Wizard"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#101B3F]/70 p-3 sm:p-5 backdrop-blur-xs"
      onClick={() => !submitting && resetAndClose()}
    >
      <div
        className="flex max-h-[94vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-[#E5E7EB] bg-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Wizard Header + Stepper */}
        <header className="border-b border-[#E5E7EB] bg-[#F7F8FC] px-6 py-4">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="flex flex-wrap items-center gap-2 text-base font-extrabold text-[#101B3F]">
                <Sparkles className="h-4.5 w-4.5 text-[#7C3AED]" /> Publish PDF to Mart
                {targetCollectionName && (
                  <span className="rounded-full border border-purple-200 bg-purple-50 px-2.5 py-0.5 text-[11px] font-bold text-[#6D28D9]">
                    Rack: {targetCollectionName}
                  </span>
                )}
              </h2>
              <p className="text-[11px] text-slate-500">
                4-step creator workflow · Auto-compression · Page-1 cover generation
              </p>
            </div>
            <button
              type="button"
              disabled={submitting}
              onClick={resetAndClose}
              aria-label="Close wizard"
              className="rounded-xl p-1.5 text-slate-400 hover:bg-white hover:text-slate-700 cursor-pointer"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          <ol className="mt-4 grid grid-cols-4 gap-2">
            {(
              [
                { n: 1, label: 'Upload PDF' },
                { n: 2, label: 'Details' },
                { n: 3, label: 'Pricing & Access' },
                { n: 4, label: 'Preview & Publish' },
              ] as const
            ).map((s) => {
              const done = step > s.n;
              const active = step === s.n;
              return (
                <li
                  key={s.n}
                  className={`flex items-center gap-2 rounded-xl border px-2.5 py-2 text-xs font-bold transition ${
                    active
                      ? 'border-[#7C3AED] bg-purple-50 text-[#7C3AED]'
                      : done
                        ? 'border-emerald-200 bg-emerald-50 text-[#059669]'
                        : 'border-[#E5E7EB] bg-white text-slate-400'
                  }`}
                >
                  <span
                    className={`grid h-5 w-5 shrink-0 place-items-center rounded-full text-[10px] font-black ${
                      active
                        ? 'bg-[#7C3AED] text-white'
                        : done
                          ? 'bg-[#059669] text-white'
                          : 'bg-slate-200 text-slate-600'
                    }`}
                  >
                    {done ? <Check className="h-3 w-3" /> : s.n}
                  </span>
                  <span className="hidden truncate sm:inline">{s.label}</span>
                </li>
              );
            })}
          </ol>
        </header>

        {/* Wizard Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-5">
          {successBanner && (
            <div className="flex items-center gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-bold text-[#059669]">
              <CheckCircle2 className="h-4.5 w-4.5 shrink-0" />
              {successBanner}
            </div>
          )}

          {uploadError && (
            <div className="flex items-center justify-between gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-semibold text-rose-700">
              <div className="flex items-center gap-2">
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>{uploadError}</span>
              </div>
              {uploadState === 'error' && (
                <button
                  type="button"
                  onClick={() => void handleFinalSubmit(true)}
                  className="inline-flex items-center gap-1 rounded-lg bg-rose-600 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-rose-700 cursor-pointer"
                >
                  <RefreshCw className="h-3 w-3" /> Retry
                </button>
              )}
            </div>
          )}

          {/* STEP 1: UPLOAD PDF */}
          {step === 1 && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-2 rounded-xl bg-[#F7F8FC] p-1 border border-[#E5E7EB]">
                <button
                  type="button"
                  onClick={() => setSourceMode('upload')}
                  className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-extrabold transition cursor-pointer ${
                    sourceMode === 'upload' ? 'bg-white text-[#101B3F] shadow-xs' : 'text-slate-500 hover:text-[#172033]'
                  }`}
                >
                  <FileUp className="h-4 w-4 text-[#7C3AED]" /> Direct PDF Upload (Recommended)
                </button>
                <button
                  type="button"
                  onClick={() => setSourceMode('link')}
                  className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-extrabold transition cursor-pointer ${
                    sourceMode === 'link' ? 'bg-white text-[#101B3F] shadow-xs' : 'text-slate-500 hover:text-[#172033]'
                  }`}
                >
                  <ExternalLink className="h-4 w-4 text-slate-500" /> External PDF / Drive Link
                </button>
              </div>

              {sourceMode === 'upload' ? (
                <div
                  onDragOver={(e) => { e.preventDefault(); setDragActive(true); }}
                  onDragLeave={() => setDragActive(false)}
                  onDrop={(e) => {
                    e.preventDefault();
                    setDragActive(false);
                    handleSelectFile(e.dataTransfer.files?.[0] ?? null);
                  }}
                  className={`rounded-2xl border-2 border-dashed p-8 text-center transition ${
                    dragActive ? 'border-[#7C3AED] bg-purple-50' : 'border-purple-200 bg-[#F7F8FC] hover:border-[#8B5CF6]'
                  }`}
                >
                  <input
                    id="wizard-pdf-file"
                    type="file"
                    accept=".pdf,application/pdf"
                    onChange={(e) => handleSelectFile(e.target.files?.[0] ?? null)}
                    className="hidden"
                  />
                  <div className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-purple-100 text-[#7C3AED]">
                    <Upload className="h-7 w-7" />
                  </div>
                  <p className="mt-3 text-sm font-extrabold text-[#101B3F]">
                    Drag &amp; drop your PDF here
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    Supports up to {PDF_MART_MAX_UPLOAD_MB} MB · Server-validated magic bytes · Automatic compression &amp; Page-1 thumbnail
                  </p>
                  <label
                    htmlFor="wizard-pdf-file"
                    className="mt-4 inline-flex items-center gap-2 rounded-xl bg-[#7C3AED] px-5 py-2.5 text-xs font-bold text-white shadow-xs hover:bg-[#6D28D9] cursor-pointer"
                  >
                    <Upload className="h-3.5 w-3.5" /> {selectedFile ? 'Choose Another PDF' : 'Browse PDF File'}
                  </label>

                  {selectedFile && (
                    <div className="mx-auto mt-5 flex max-w-md items-center justify-between gap-3 rounded-xl border border-purple-200 bg-white px-4 py-3 text-left">
                      <div className="min-w-0">
                        <p className="truncate text-xs font-extrabold text-[#172033]">{selectedFile.name}</p>
                        <p className="text-[11px] font-semibold text-[#7C3AED]">
                          {formatBytes(selectedFile.size)} · Ready for upload &amp; compression
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setSelectedFile(null)}
                        aria-label="Remove selected file"
                        className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-rose-600 cursor-pointer"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </div>
                  )}
                </div>
              ) : (
                <div className="space-y-2 rounded-2xl border border-[#E5E7EB] bg-[#F7F8FC] p-5">
                  <label className="text-xs font-bold text-[#172033]">PDF or Google Drive URL *</label>
                  <input
                    value={externalUrl}
                    onChange={(e) => setExternalUrl(e.target.value)}
                    placeholder="https://drive.google.com/file/d/..."
                    className="w-full rounded-xl border border-[#E5E7EB] bg-white px-3.5 py-2.5 text-xs focus:border-[#7C3AED] focus:outline-none"
                  />
                  <p className="text-[11px] text-slate-500">
                    Note: Direct PDF upload is recommended for full Flipbook page-turning, text search, and sample preview gating.
                  </p>
                </div>
              )}
            </div>
          )}

          {/* STEP 2: PUBLICATION DETAILS */}
          {step === 2 && (
            <div className="space-y-4">
              <div>
                <label className="text-xs font-bold text-[#172033]">Publication Title (English or हिन्दी) *</label>
                <input
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g., संपूर्ण भौतिक विज्ञान सूत्र संग्रह / Complete Physics Formula Book"
                  className="mt-1 w-full rounded-xl border border-[#E5E7EB] px-3.5 py-2.5 text-xs font-semibold focus:border-[#7C3AED] focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="text-xs font-bold text-[#172033]">Author / Educator</label>
                  <input
                    value={authorName}
                    onChange={(e) => setAuthorName(e.target.value)}
                    placeholder={academyName || 'Author name'}
                    className="mt-1 w-full rounded-xl border border-[#E5E7EB] px-3.5 py-2 text-xs focus:border-[#7C3AED] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="text-xs font-bold text-[#172033]">Collection / Shelf</label>
                  <select
                    value={collectionId}
                    onChange={(e) => setCollectionId(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-[#E5E7EB] bg-white px-3 py-2 text-xs focus:border-[#7C3AED] focus:outline-none"
                  >
                    <option value="">No Collection (Group by Subject)</option>
                    {collections.map((c) => (
                      <option key={c.id} value={c.id}>{c.name}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <label className="text-xs font-bold text-[#172033]">Subject</label>
                  <input
                    value={subject}
                    onChange={(e) => setSubject(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-[#E5E7EB] px-3 py-2 text-xs focus:border-[#7C3AED] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="text-xs font-bold text-[#172033]">Exam Category</label>
                  <select
                    value={examCategory}
                    onChange={(e) => setExamCategory(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-[#E5E7EB] bg-white px-3 py-2 text-xs focus:border-[#7C3AED] focus:outline-none"
                  >
                    <option value="">Select Exam Category</option>
                    {EXAM_CATEGORIES.map((e) => (
                      <option key={e} value={e}>{e}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="text-xs font-bold text-[#172033]">Language</label>
                  <select
                    value={language}
                    onChange={(e) => setLanguage(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-[#E5E7EB] bg-white px-3 py-2 text-xs focus:border-[#7C3AED] focus:outline-none"
                  >
                    {PUBLICATION_LANGUAGES.map((l) => (
                      <option key={l} value={l}>{l}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {QUICK_SUBJECTS.map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => setSubject(s)}
                    className={`rounded-full px-2.5 py-1 text-[10.5px] font-bold transition cursor-pointer ${
                      subject === s ? 'bg-[#7C3AED] text-white' : 'bg-[#F7F8FC] text-slate-600 hover:bg-purple-50'
                    }`}
                  >
                    {s}
                  </button>
                ))}
              </div>

              <div>
                <label className="text-xs font-bold text-[#172033]">Description</label>
                <textarea
                  rows={3}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Describe chapters, solved PYQs, or exam focus..."
                  className="mt-1 w-full rounded-xl border border-[#E5E7EB] px-3.5 py-2 text-xs focus:border-[#7C3AED] focus:outline-none"
                />
              </div>

              <div>
                <label className="text-xs font-bold text-[#172033]">Tags (comma-separated)</label>
                <input
                  value={tagsInput}
                  onChange={(e) => setTagsInput(e.target.value)}
                  placeholder="e.g., formula sheet, 2026 syllabus, hindi notes"
                  className="mt-1 w-full rounded-xl border border-[#E5E7EB] px-3.5 py-2 text-xs focus:border-[#7C3AED] focus:outline-none"
                />
              </div>

              {/* Custom Cover Upload */}
              <div className="flex items-center justify-between gap-3 rounded-2xl border border-[#E5E7EB] bg-[#F7F8FC] p-3.5">
                <div className="flex items-center gap-3">
                  {coverImageUrl ? (
                    <img src={coverImageUrl} alt="Custom cover preview" className="h-14 w-11 rounded-lg object-cover ring-1 ring-slate-300" />
                  ) : (
                    <div className="grid h-14 w-11 place-items-center rounded-lg border border-dashed border-slate-300 bg-white text-slate-400">
                      <ImagePlus className="h-5 w-5" />
                    </div>
                  )}
                  <div>
                    <p className="text-xs font-extrabold text-[#101B3F]">Custom Book Cover (Optional)</p>
                    <p className="text-[11px] text-slate-500">
                      Leave empty to auto-generate the cover thumbnail from Page 1 of your PDF.
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-1.5">
                  <input
                    id="wizard-cover-img"
                    type="file"
                    accept="image/*"
                    onChange={(e) => { void handleCoverPick(e.target.files?.[0] ?? null); e.target.value = ''; }}
                    className="hidden"
                  />
                  <label
                    htmlFor="wizard-cover-img"
                    className="rounded-xl border border-purple-200 bg-white px-3 py-1.5 text-xs font-bold text-[#7C3AED] hover:bg-purple-50 cursor-pointer"
                  >
                    {coverImageUrl ? 'Change' : 'Upload Cover'}
                  </label>
                  {coverImageUrl && (
                    <button
                      type="button"
                      onClick={() => setCoverImageUrl('')}
                      className="rounded-xl border border-[#E5E7EB] bg-white p-1.5 text-slate-500 hover:text-rose-600 cursor-pointer"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* STEP 3: PRICING & PERMISSIONS */}
          {step === 3 && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-2 rounded-xl bg-[#F7F8FC] p-1 border border-[#E5E7EB]">
                <button
                  type="button"
                  onClick={() => setPricingType('free')}
                  className={`rounded-lg py-2 text-xs font-extrabold transition cursor-pointer ${
                    pricingType === 'free' ? 'bg-white text-[#059669] shadow-xs' : 'text-slate-500'
                  }`}
                >
                  Free Publication
                </button>
                <button
                  type="button"
                  onClick={() => setPricingType('paid')}
                  className={`rounded-lg py-2 text-xs font-extrabold transition cursor-pointer ${
                    pricingType === 'paid' ? 'bg-white text-[#7C3AED] shadow-xs' : 'text-slate-500'
                  }`}
                >
                  Paid Publication (₹)
                </button>
              </div>

              {pricingType === 'paid' && (
                <div className="space-y-3 rounded-2xl border border-[#E5E7EB] bg-[#F7F8FC] p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label className="text-xs font-bold text-[#172033]">Selling Price (₹)</label>
                    <div className="flex flex-wrap gap-1">
                      {QUICK_PRICES.filter((p) => p > 0).map((p) => (
                        <button
                          key={p}
                          type="button"
                          onClick={() => setPriceInr(String(p))}
                          className={`rounded-lg px-2.5 py-1 text-[11px] font-bold cursor-pointer ${
                            Number(priceInr) === p ? 'bg-[#7C3AED] text-white' : 'bg-white border border-[#E5E7EB] text-slate-700'
                          }`}
                        >
                          ₹{p}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div className="relative">
                      <IndianRupee className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                      <input
                        type="number"
                        min="1"
                        max="50000"
                        value={priceInr}
                        onChange={(e) => setPriceInr(e.target.value)}
                        className="w-full rounded-xl border border-[#E5E7EB] bg-white py-2 pl-8 pr-3 text-sm font-black text-[#101B3F]"
                      />
                    </div>
                    <div>
                      <label className="text-[11px] font-bold text-slate-600">Free Sample Preview Pages</label>
                      <input
                        type="number"
                        min="0"
                        max="50"
                        value={previewPageLimit}
                        onChange={(e) => setPreviewPageLimit(e.target.value)}
                        className="mt-0.5 w-full rounded-xl border border-[#E5E7EB] bg-white px-3 py-1.5 text-xs font-bold"
                      />
                    </div>
                  </div>

                  {/* Transparent 90/10 Creator Payout Calculation */}
                  <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs">
                    <div className="flex items-center justify-between font-extrabold text-emerald-950">
                      <span>Creator Payout ({100 - payout.commissionPct}%)</span>
                      <span className="text-sm text-[#059669]">₹{payout.creatorShareInr}</span>
                    </div>
                    <div className="mt-1 flex items-center justify-between text-[11px] text-slate-600">
                      <span>ELTNOY Platform Commission ({payout.commissionPct}%)</span>
                      <span>₹{payout.platformFeeInr}</span>
                    </div>
                  </div>
                </div>
              )}

              {/* Permissions Grid (Read-Only Flipbook — Download Disabled) */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="flex items-center justify-between rounded-xl border border-purple-200 bg-purple-50/50 p-3.5 text-left">
                  <div>
                    <p className="text-xs font-extrabold text-[#101B3F]">Interactive Flipbook Only</p>
                    <p className="text-[11px] text-slate-600">Book download is disabled for students</p>
                  </div>
                  <Lock className="h-4.5 w-4.5 text-[#7C3AED]" />
                </div>

                <button
                  type="button"
                  onClick={() => setAllowPrint((v) => !v)}
                  className={`flex items-center justify-between rounded-xl border p-3.5 text-left transition cursor-pointer ${
                    allowPrint ? 'border-emerald-300 bg-emerald-50/70' : 'border-[#E5E7EB] bg-white'
                  }`}
                >
                  <div>
                    <p className="text-xs font-extrabold text-[#172033]">Print Permission</p>
                    <p className="text-[11px] text-slate-500">{allowPrint ? 'Print button enabled in reader' : 'Print button disabled'}</p>
                  </div>
                  {allowPrint ? <Printer className="h-4.5 w-4.5 text-[#059669]" /> : <Lock className="h-4.5 w-4.5 text-slate-400" />}
                </button>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="text-xs font-bold text-[#172033]">Storefront Visibility</label>
                  <select
                    value={visibility}
                    onChange={(e) => setVisibility(e.target.value as typeof visibility)}
                    className="mt-1 w-full rounded-xl border border-[#E5E7EB] bg-white px-3 py-2 text-xs"
                  >
                    <option value="public">Public Storefront</option>
                    <option value="unlisted">Unlisted (Direct Link Only)</option>
                    <option value="students_only">Signed-In Students Only</option>
                  </select>
                </div>
                <div>
                  <label className="text-xs font-bold text-[#172033]">Student Access Rule</label>
                  <select
                    value={studentAccess}
                    onChange={(e) => setStudentAccess(e.target.value as typeof studentAccess)}
                    className="mt-1 w-full rounded-xl border border-[#E5E7EB] bg-white px-3 py-2 text-xs"
                  >
                    <option value="all">All Eligible Students</option>
                    <option value="enrolled">Enrolled Batch Students</option>
                    <option value="purchasers">Verified Purchasers Only</option>
                  </select>
                </div>
              </div>

              <p className="rounded-xl bg-[#F7F8FC] border border-[#E5E7EB] px-3.5 py-2 text-[11px] text-slate-500">
                {COPY_PROTECTION_HONEST_NOTE}
              </p>
            </div>
          )}

          {/* STEP 4: PREVIEW & PUBLISH */}
          {step === 4 && (
            <div className="space-y-4">
              {/* Preview Mode Tabs */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-extrabold text-[#101B3F]">Live Storefront &amp; Reader Preview</p>
                <div className="inline-flex rounded-xl border border-[#E5E7EB] bg-[#F7F8FC] p-0.5">
                  {(
                    [
                      { id: 'bookshelf', label: 'Bookshelf', icon: BookOpen },
                      { id: 'flipbook', label: 'Flipbook', icon: Sparkles },
                      { id: 'mobile', label: 'Mobile', icon: Smartphone },
                    ] as const
                  ).map(({ id, label, icon: Icon }) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setPreviewMode(id)}
                      className={`inline-flex items-center gap-1 rounded-lg px-3 py-1 text-[11px] font-bold cursor-pointer ${
                        previewMode === id ? 'bg-white text-[#7C3AED] shadow-2xs' : 'text-slate-600'
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5" /> {label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Preview Stage */}
              <div className="rounded-2xl border border-[#E5E7EB] bg-[#F7F8FC] p-6">
                {previewMode === 'bookshelf' && (
                  <div className="flex flex-col items-center">
                    <div className="relative h-56 w-40">
                      <div style={{ backgroundColor: theme.spine }} className="absolute inset-y-0 left-0 w-3 rounded-l-md" />
                      <div className="relative ml-2.5 flex h-full flex-col justify-between overflow-hidden rounded-r-xl bg-gradient-to-br from-[#101B3F] to-[#7C3AED] p-3 text-white shadow-xl">
                        {coverImageUrl ? (
                          <img src={coverImageUrl} alt={title} className="absolute inset-0 h-full w-full object-cover" />
                        ) : null}
                        <span className="relative z-10 w-fit rounded bg-black/40 px-1.5 py-0.5 text-[9px] font-bold">{subject}</span>
                        <div className="relative z-10 rounded-lg bg-black/45 p-2 backdrop-blur-xs">
                          <p className="line-clamp-2 text-xs font-black">{title || 'Untitled Publication'}</p>
                          <p className="text-[10px] opacity-85">{authorName || academyName}</p>
                        </div>
                      </div>
                    </div>
                    <div className="mt-3 h-3 w-72 rounded-md bg-gradient-to-b from-[#D7C3AA] to-[#8C6D4B] shadow-md" />
                  </div>
                )}

                {previewMode === 'flipbook' && (
                  <div className="mx-auto max-w-lg rounded-xl bg-[#101B3F] p-4 text-white shadow-lg">
                    <div className="grid grid-cols-2 gap-1 rounded-lg bg-white p-2 text-[#172033]">
                      <div className="flex h-40 flex-col justify-between rounded border border-slate-200 bg-slate-50 p-3">
                        <span className="text-[9px] font-bold text-[#7C3AED]">Page 1 · Cover</span>
                        <p className="text-xs font-black line-clamp-2">{title}</p>
                        <span className="text-[9px] text-slate-400">{authorName || academyName}</span>
                      </div>
                      <div className="flex h-40 flex-col justify-between rounded border border-slate-200 bg-white p-3">
                        <span className="text-[9px] font-bold text-slate-400">Page 2 · Inside</span>
                        <div className="space-y-1.5">
                          <div className="h-2 w-4/5 rounded bg-slate-200" />
                          <div className="h-2 w-full rounded bg-slate-200" />
                          <div className="h-2 w-3/5 rounded bg-slate-200" />
                        </div>
                        <span className="text-[9px] text-slate-400">
                          {pricingType === 'paid' ? `Preview limit: ${previewPageLimit}p` : 'Full access'}
                        </span>
                      </div>
                    </div>
                  </div>
                )}

                {previewMode === 'mobile' && (
                  <div className="mx-auto w-56 rounded-3xl border-4 border-[#101B3F] bg-white p-3 shadow-lg">
                    <div className="mx-auto mb-2 h-1.5 w-12 rounded-full bg-slate-200" />
                    <div className={`h-32 rounded-xl bg-gradient-to-br ${theme.gradient} p-3 text-white flex flex-col justify-end`}>
                      <p className="text-xs font-black line-clamp-2">{title}</p>
                    </div>
                    <div className="mt-2 flex items-center justify-between text-[11px] font-bold">
                      <span className="text-slate-600">{subject}</span>
                      <span className="text-[#059669]">{effectivePrice > 0 ? `₹${effectivePrice}` : 'FREE'}</span>
                    </div>
                    <div className="mt-2 rounded-lg bg-[#7C3AED] py-1.5 text-center text-[10px] font-bold text-white">
                      Open Flipbook
                    </div>
                  </div>
                )}
              </div>

              {/* Upload & Compression Progress Bar */}
              {(uploadState === 'uploading' || uploadState === 'compressing') && (
                <div className="rounded-xl border border-purple-200 bg-purple-50 p-4 space-y-2">
                  <div className="flex items-center justify-between text-xs font-bold text-[#7C3AED]">
                    <span>
                      {uploadState === 'uploading' ? `Uploading PDF… ${uploadPct}%` : 'Compressing PDF & generating Page-1 cover…'}
                    </span>
                    <button
                      type="button"
                      onClick={cancelUpload}
                      className="text-rose-600 hover:underline cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-purple-200">
                    <div className="h-full bg-[#7C3AED] transition-all duration-200" style={{ width: `${uploadPct}%` }} />
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Wizard Footer Navigation */}
        <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E5E7EB] bg-[#F7F8FC] px-6 py-3.5">
          <div>
            {step > 1 && (
              <button
                type="button"
                disabled={submitting}
                onClick={() => setStep((s) => (s - 1) as WizardStep)}
                className="inline-flex items-center gap-1 rounded-xl border border-[#E5E7EB] bg-white px-4 py-2 text-xs font-bold text-[#172033] hover:bg-slate-50 cursor-pointer"
              >
                <ChevronLeft className="h-3.5 w-3.5" /> Back
              </button>
            )}
          </div>

          <div className="flex items-center gap-2">
            {step < 4 ? (
              <button
                type="button"
                disabled={(step === 1 && !canProceedStep1) || (step === 2 && !canProceedStep2)}
                onClick={() => setStep((s) => (s + 1) as WizardStep)}
                className="inline-flex items-center gap-1 rounded-xl bg-[#7C3AED] px-5 py-2 text-xs font-extrabold text-white shadow-xs hover:bg-[#6D28D9] disabled:opacity-45 cursor-pointer"
              >
                Continue <ChevronRight className="h-3.5 w-3.5" />
              </button>
            ) : (
              <>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => void handleFinalSubmit(false)}
                  className="rounded-xl border border-[#E5E7EB] bg-white px-4 py-2 text-xs font-bold text-[#172033] hover:bg-slate-50 disabled:opacity-50 cursor-pointer"
                >
                  Save Draft
                </button>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => void handleFinalSubmit(true)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#059669] px-5 py-2 text-xs font-extrabold text-white shadow-sm hover:bg-emerald-700 disabled:opacity-50 cursor-pointer"
                >
                  <CheckCircle2 className="h-4 w-4" />
                  {submitting ? 'Publishing…' : 'Publish to Storefront'}
                </button>
              </>
            )}
          </div>
        </footer>
      </div>
    </div>
  );
};
