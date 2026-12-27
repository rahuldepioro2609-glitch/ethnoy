import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  BookOpen,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  CloudUpload,
  ExternalLink,
  Eye,
  FileText,
  FileUp,
  ImagePlus,
  IndianRupee,
  Info,
  Layers,
  ListChecks,
  Lock,
  Maximize2,
  Printer,
  RefreshCw,
  Rocket,
  Save,
  ShieldCheck,
  Tag,
  Trash2,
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

interface CoverTemplate {
  id: string;
  name: string;
  spineBg: string;
  frontBg: string;
  titleColor: string;
  accentBg: string;
  accentText: string;
  ribbonBg: string;
  bottomBandBg: string;
  textMuted: string;
}

const COVER_TEMPLATES: CoverTemplate[] = [
  {
    id: 'ivory-gold',
    name: 'Classic Ivory & Gold',
    spineBg: 'linear-gradient(180deg, #4A2512 0%, #2B1308 100%)',
    frontBg: 'linear-gradient(155deg, #FFFDF8 0%, #FBF3E4 58%, #E9C182 100%)',
    titleColor: '#4A1F0E',
    accentBg: '#7A3E18',
    accentText: '#FFF4D8',
    ribbonBg: 'linear-gradient(180deg, #C86A22 0%, #8E3F10 100%)',
    bottomBandBg: 'linear-gradient(90deg, #592811 0%, #8A4519 100%)',
    textMuted: '#6B4226',
  },
  {
    id: 'royal-mahogany',
    name: 'Royal Mahogany',
    spineBg: 'linear-gradient(180deg, #2A0F08 0%, #190804 100%)',
    frontBg: 'linear-gradient(155deg, #5C2816 0%, #3E190C 55%, #240D06 100%)',
    titleColor: '#FFF4D8',
    accentBg: '#D4AF37',
    accentText: '#2A1208',
    ribbonBg: 'linear-gradient(180deg, #D4AF37 0%, #A47E1B 100%)',
    bottomBandBg: 'linear-gradient(90deg, #230D06 0%, #431B0E 100%)',
    textMuted: '#E5CAA0',
  },
  {
    id: 'emerald-academy',
    name: 'Emerald Academic',
    spineBg: 'linear-gradient(180deg, #063C2B 0%, #03241A 100%)',
    frontBg: 'linear-gradient(155deg, #0B6A4C 0%, #07523A 55%, #043223 100%)',
    titleColor: '#FFF4D8',
    accentBg: '#D4AF37',
    accentText: '#052E21',
    ribbonBg: 'linear-gradient(180deg, #D4AF37 0%, #9E7818 100%)',
    bottomBandBg: 'linear-gradient(90deg, #042A1E 0%, #09543C 100%)',
    textMuted: '#CDE9DD',
  },
  {
    id: 'sapphire-exam',
    name: 'Sapphire Exam Guide',
    spineBg: 'linear-gradient(180deg, #10254D 0%, #091630 100%)',
    frontBg: 'linear-gradient(155deg, #1A3E7A 0%, #132C59 55%, #0B1B3B 100%)',
    titleColor: '#FFF4D8',
    accentBg: '#D4AF37',
    accentText: '#0C1F42',
    ribbonBg: 'linear-gradient(180deg, #D4AF37 0%, #9E7818 100%)',
    bottomBandBg: 'linear-gradient(90deg, #091733 0%, #17376E 100%)',
    textMuted: '#CBD9F2',
  },
];

const PREVIEW_PAGE_OPTIONS = [0, 1, 2, 3, 5, 10, 15, 20];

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
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const lastPublishIntentRef = useRef<boolean>(true);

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
  const [templateIdx, setTemplateIdx] = useState(0);
  const [fullscreenCover, setFullscreenCover] = useState(false);

  // Step 3 state
  const [pricingType, setPricingType] = useState<'free' | 'paid'>('paid');
  const [priceInr, setPriceInr] = useState('149');
  const [previewPageLimit, setPreviewPageLimit] = useState('3');
  const [allowDownload] = useState(false);
  const [allowPrint, setAllowPrint] = useState(false);
  const [visibility, setVisibility] = useState<'public' | 'unlisted' | 'students_only'>('public');
  const [studentAccess, setStudentAccess] = useState<'all' | 'enrolled' | 'purchasers'>('all');

  // Step 4 state
  const [rightsConfirmed, setRightsConfirmed] = useState(false);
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
    setAuthorName((prev) => prev || academyName || '');
  }, [open, defaultCollectionId, defaultSubject, collections, academyName]);

  // Create local preview URL for the selected PDF file ("View PDF")
  const localPdfBlobUrl = useMemo(() => {
    if (!selectedFile) return '';
    return URL.createObjectURL(selectedFile);
  }, [selectedFile]);

  useEffect(() => {
    return () => {
      if (localPdfBlobUrl) URL.revokeObjectURL(localPdfBlobUrl);
    };
  }, [localPdfBlobUrl]);

  const resetAndClose = () => {
    if (xhrRef.current) {
      xhrRef.current.abort();
      xhrRef.current = null;
    }
    setStep(1);
    setSourceMode('upload');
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
    setTemplateIdx(0);
    setFullscreenCover(false);
    setPricingType('paid');
    setPriceInr('149');
    setPreviewPageLimit('3');
    setAllowPrint(false);
    setVisibility('public');
    setStudentAccess('all');
    setRightsConfirmed(false);
    setSuccessBanner('');
    onClose();
  };

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (fullscreenCover) {
        setFullscreenCover(false);
      } else if (!submitting) {
        resetAndClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, fullscreenCover, submitting]);

  if (!open) return null;

  const targetCollectionName = collectionId
    ? collections.find((c) => c.id === collectionId)?.name || ''
    : '';

  const parsedPrice = Number(priceInr);
  const isPaidPriceValid =
    pricingType === 'free' ||
    (priceInr.trim() !== '' && Number.isFinite(parsedPrice) && parsedPrice >= 1 && parsedPrice <= 50000);
  const effectivePrice = pricingType === 'paid' ? (isPaidPriceValid ? Math.round(parsedPrice) : 0) : 0;
  const payout = computeCreatorPayoutInr(effectivePrice, MCQ_PLATFORM_COMMISSION_PERCENT);
  const previewPagesNum = Math.max(0, Math.min(50, Number(previewPageLimit) || 0));
  const parsedTags = tagsInput
    .split(',')
    .map((t) => t.trim())
    .filter(Boolean)
    .slice(0, 15);

  const activeTemplate = COVER_TEMPLATES[templateIdx % COVER_TEMPLATES.length];
  const currentYear = new Date().getFullYear();

  const handleSelectFile = (file: File | null) => {
    if (!file) return;
    setUploadState('idle');
    setUploadPct(0);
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
      setTitle(file.name.replace(/\.pdf$/i, '').replace(/[_-]+/g, ' ').trim().slice(0, 100));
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
  const canPublish = canProceedStep1 && canProceedStep2;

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
    if (submitting) return;
    lastPublishIntentRef.current = publishNow;
    if (!canProceedStep1) {
      setStep(1);
      setUploadError(
        sourceMode === 'upload'
          ? 'Please select a PDF file before saving or publishing.'
          : 'Please enter a valid external PDF URL.',
      );
      return;
    }
    if (!canProceedStep2) {
      setStep(2);
      setUploadError('Please enter a book title (at least 2 characters).');
      return;
    }
    if (!isPaidPriceValid) {
      setUploadError('Please enter a valid selling price between ₹1 and ₹50,000, or switch to Free.');
      return;
    }
    if (publishNow && !rightsConfirmed) {
      setStep(4);
      setUploadError('Please confirm that you hold publishing rights to this PDF before publishing.');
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
            previewPageLimit: previewPagesNum,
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
            previewPageLimit: previewPagesNum,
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
            ? `"${createdItem.title}" is now live in your Digital Library!`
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

  const stepsMeta = [
    { n: 1 as WizardStep, label: '1. Upload PDF', icon: CloudUpload },
    { n: 2 as WizardStep, label: '2. Book Details & Rack', icon: ListChecks },
    { n: 3 as WizardStep, label: '3. Pricing & Preview', icon: Tag },
    { n: 4 as WizardStep, label: '4. Publish', icon: Rocket },
  ];

  // Live 3D Hardcover Book Component (reused in normal & fullscreen modal)
  const render3DBookPreview = (large = false) => {
    const displayTitle = title.trim() || 'Untitled Study Book';
    const displaySubject = subject.trim() || 'General';
    const displayAuthor = authorName.trim() || academyName || 'ELTNOY Digital Library';

    return (
      <div className="relative flex flex-col items-center justify-end">
        {/* Warm studio glow behind book */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-6 left-1/2 h-44 w-44 -translate-x-1/2 rounded-full blur-2xl"
          style={{ background: 'radial-gradient(circle, rgba(212,175,55,0.28) 0%, rgba(255,244,216,0) 70%)' }}
        />

        {/* 3D Hardcover Book */}
        <div
          className={`relative z-10 flex transition-transform duration-300 ${
            large ? 'h-80 w-60 sm:h-96 sm:w-72' : 'h-60 w-44 sm:h-64 sm:w-48'
          }`}
          style={{
            filter: 'drop-shadow(0 18px 20px rgba(38,16,6,0.38))',
            transform: 'perspective(900px) rotateY(-8deg)',
          }}
        >
          {/* Left 3D Spine */}
          <div
            className="relative flex w-7 shrink-0 flex-col items-center justify-between rounded-l-[5px] border-y border-l border-[#D4AF37]/40 py-3 px-0.5 text-[#FFF4D8]"
            style={{ background: activeTemplate.spineBg }}
          >
            <div className="grid h-4 w-4 place-items-center rounded bg-[#D4AF37]/20 text-[#D4AF37]">
              <BookOpen className="h-2.5 w-2.5" />
            </div>
            <span
              className="max-h-[155px] overflow-hidden text-ellipsis whitespace-nowrap text-[9px] font-bold tracking-wide text-[#FFF4D8]/90"
              style={{ writingMode: 'vertical-rl', transform: 'rotate(180deg)' }}
            >
              {displayTitle}
            </span>
            <span className="h-2 w-2 rounded-full bg-[#D4AF37]/60" />
          </div>

          {/* Front Cover */}
          <div
            className="relative flex flex-1 flex-col justify-between overflow-hidden rounded-r-[7px] border-y border-r border-[#D4AF37]/45"
            style={{ background: activeTemplate.frontBg }}
          >
            {coverImageUrl ? (
              <>
                <img
                  src={coverImageUrl}
                  alt={displayTitle}
                  className="absolute inset-0 h-full w-full object-cover"
                />
                <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 via-black/40 to-transparent p-3 text-white">
                  <p className="line-clamp-2 text-xs font-extrabold leading-tight">{displayTitle}</p>
                  <p className="mt-0.5 truncate text-[9.5px] text-[#FFF4D8]/85">{displayAuthor}</p>
                </div>
              </>
            ) : (
              <>
                {/* Top Header + Edition Ribbon */}
                <div className="flex items-start justify-between px-3 pt-3">
                  <div className="min-w-0 pr-1">
                    <p
                      className="text-[8px] font-black uppercase tracking-wider"
                      style={{ color: activeTemplate.titleColor }}
                    >
                      ELTNOY
                    </p>
                    <p
                      className="text-[6.5px] font-bold uppercase tracking-widest opacity-80"
                      style={{ color: activeTemplate.textMuted }}
                    >
                      DIGITAL LIBRARY
                    </p>
                  </div>
                  <div
                    className="-mt-3 shrink-0 rounded-b-md px-2 py-1 text-center text-[8px] font-extrabold leading-tight text-white shadow-sm"
                    style={{ background: activeTemplate.ribbonBg }}
                  >
                    <div>{currentYear}</div>
                    <div className="text-[6.5px] font-semibold opacity-90">Edition</div>
                  </div>
                </div>

                {/* Title & Subject Pill */}
                <div className="px-3 py-2 text-center">
                  <h4
                    className={`line-clamp-3 font-extrabold leading-tight ${
                      large ? 'text-lg' : 'text-[15px]'
                    }`}
                    style={{ color: activeTemplate.titleColor }}
                  >
                    {displayTitle}
                  </h4>
                  <div
                    className="mx-auto mt-2 inline-block max-w-full truncate rounded-full px-2.5 py-0.5 text-[9px] font-bold shadow-2xs"
                    style={{
                      backgroundColor: activeTemplate.accentBg,
                      color: activeTemplate.accentText,
                    }}
                  >
                    {displaySubject}
                  </div>
                </div>

                {/* Highlights / Meta */}
                <div className="px-3.5 pb-1.5 space-y-1 text-[8.5px]" style={{ color: activeTemplate.textMuted }}>
                  <div className="flex items-center gap-1.5 truncate">
                    <Check className="h-2.5 w-2.5 shrink-0 text-[#D4AF37]" />
                    <span className="truncate">{examCategory || 'Exam-Focused Notes'}</span>
                  </div>
                  <div className="flex items-center gap-1.5 truncate">
                    <Check className="h-2.5 w-2.5 shrink-0 text-[#D4AF37]" />
                    <span className="truncate">{language} Medium</span>
                  </div>
                  <div className="flex items-center gap-1.5 truncate">
                    <Check className="h-2.5 w-2.5 shrink-0 text-[#D4AF37]" />
                    <span className="truncate">
                      {effectivePrice > 0 ? `₹${effectivePrice} · ${previewPagesNum}p Free Preview` : 'Free Flipbook Access'}
                    </span>
                  </div>
                </div>

                {/* Bottom Wooden/Gold Band */}
                <div
                  className="px-2.5 py-1.5 text-center text-[8px] font-bold text-[#FFF4D8] truncate"
                  style={{ background: activeTemplate.bottomBandBg }}
                >
                  {displayAuthor}
                </div>
              </>
            )}

            {/* Spine crease sheen */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-y-0 left-0 w-2.5"
              style={{
                background: 'linear-gradient(90deg, rgba(0,0,0,0.28) 0%, rgba(255,255,255,0.16) 55%, rgba(0,0,0,0) 100%)',
              }}
            />
          </div>

          {/* Subtle stacked page edge on right */}
          <div
            aria-hidden="true"
            className="my-[3px] w-[5px] shrink-0 rounded-r-[2px] border-y border-r border-[#C9B79C]"
            style={{
              background: 'repeating-linear-gradient(90deg, #FAF4E6 0px, #FAF4E6 1px, #DFD1B8 2px)',
            }}
          />
        </div>

        {/* Circular Wooden Pedestal */}
        <div className={`relative -mt-3 ${large ? 'w-64' : 'w-52'}`}>
          <div
            className="h-4 w-full rounded-[50%] border border-[#D4AF37]/45"
            style={{
              background: 'linear-gradient(90deg, #7A4B22 0%, #C68B50 48%, #7A4B22 100%)',
            }}
          />
          <div
            className="-mt-2 h-3.5 w-full rounded-b-[50%] shadow-[0_10px_18px_rgba(50,25,15,0.35)]"
            style={{
              background: 'linear-gradient(90deg, #4D2A13 0%, #8E5629 50%, #3E1F0D 100%)',
            }}
          />
        </div>
      </div>
    );
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Publish New Book to Digital Library"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#180B05]/80 p-2.5 sm:p-5 backdrop-blur-sm"
      onClick={() => !submitting && resetAndClose()}
    >
      <div
        className="flex max-h-[95vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border-2 border-[#D4AF37]/80 bg-[#FAF7F2] shadow-[0_28px_80px_rgba(0,0,0,0.68)]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Dark Mahogany & Gold Header */}
        <header
          className="relative flex items-center justify-between gap-3 border-b border-[#D4AF37]/60 px-5 py-3.5 text-[#FFF4D8] sm:px-6"
          style={{
            background:
              'linear-gradient(110deg, #2D150B 0%, #4E2714 52%, #7D4B24 72%, #32190F 100%)',
          }}
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="grid h-10 w-10 shrink-0 place-items-center rounded-full border-2 border-[#D4AF37] bg-[#2D150B] text-[#FFF4D8] shadow-inner">
              <BookOpen className="h-5 w-5 text-[#F6D365]" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="truncate text-base font-extrabold tracking-tight text-white sm:text-lg">
                  Publish New Book to Digital Library
                </h2>
                {targetCollectionName && (
                  <span className="rounded-full border border-[#D4AF37]/70 bg-[#FFF4D8]/15 px-2.5 py-0.5 text-[10.5px] font-bold text-[#FFF4D8]">
                    Rack: {targetCollectionName}
                  </span>
                )}
              </div>
              <p className="truncate text-[11.5px] text-[#F2D9B3]">
                Upload your PDF, add details, set price and publish to your library.
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={submitting}
            onClick={resetAndClose}
            aria-label="Close publishing modal"
            className="grid h-8 w-8 shrink-0 place-items-center rounded-full border border-[#D4AF37]/40 bg-white/10 text-[#FFF4D8] transition hover:bg-white/20 hover:text-white cursor-pointer"
          >
            <X className="h-4.5 w-4.5" />
          </button>
        </header>

        {/* 4-Step Pill Stepper */}
        <nav
          aria-label="Publishing steps"
          className="border-b border-[#E5D5BC] bg-[#F5EFE4] px-4 py-3 sm:px-6"
        >
          <ol className="flex flex-wrap items-center justify-between gap-2">
            {stepsMeta.map((s, idx) => {
              const Icon = s.icon;
              const isActive = step === s.n;
              const isDone =
                (s.n === 1 && canProceedStep1 && step > 1) ||
                (s.n === 2 && canProceedStep2 && step > 2) ||
                (s.n === 3 && step > 3);

              return (
                <React.Fragment key={s.n}>
                  <li className="flex-1 min-w-[130px]">
                    <button
                      type="button"
                      disabled={submitting}
                      onClick={() => {
                        if (s.n === 1 || (s.n === 2 && canProceedStep1) || (s.n >= 3 && canProceedStep1 && canProceedStep2) || s.n < step) {
                          setStep(s.n);
                        }
                      }}
                      className={`flex w-full items-center justify-center gap-2 rounded-full border px-3 py-2 text-xs font-extrabold transition cursor-pointer ${
                        isActive
                          ? 'border-[#D4AF37] text-[#FFF4D8] shadow-md'
                          : isDone
                            ? 'border-[#075E42]/40 bg-[#E8F5EE] text-[#075E42] hover:bg-[#DCF0E5]'
                            : 'border-[#DCC8AA] bg-[#FAF7F2] text-[#4E2A17] hover:bg-[#F3E9D8]'
                      }`}
                      style={
                        isActive
                          ? { background: 'linear-gradient(180deg, #68361B 0%, #3E1E0F 100%)' }
                          : undefined
                      }
                    >
                      {isDone ? (
                        <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-[#075E42]" />
                      ) : (
                        <Icon className={`h-3.5 w-3.5 shrink-0 ${isActive ? 'text-[#F6D365]' : 'text-[#7A4B22]'}`} />
                      )}
                      <span className="truncate">{s.label}</span>
                    </button>
                  </li>
                  {idx < stepsMeta.length - 1 && (
                    <ChevronRight className="hidden h-4 w-4 shrink-0 text-[#A66B38] md:block" />
                  )}
                </React.Fragment>
              );
            })}
          </ol>
        </nav>

        {/* Scrollable 2-Column Body */}
        <div className="flex-1 overflow-y-auto px-4 py-4 sm:px-6 sm:py-5 space-y-4">
          {successBanner && (
            <div className="flex items-center gap-2.5 rounded-xl border border-[#075E42]/35 bg-[#E7F6EE] px-4 py-3 text-xs font-bold text-[#075E42]">
              <CheckCircle2 className="h-4.5 w-4.5 shrink-0" />
              {successBanner}
            </div>
          )}

          {uploadError && (
            <div className="flex items-center justify-between gap-2 rounded-xl border border-rose-300 bg-rose-50 px-4 py-3 text-xs font-semibold text-rose-800">
              <div className="flex items-center gap-2">
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>{uploadError}</span>
              </div>
              {uploadState === 'error' && (
                <button
                  type="button"
                  onClick={() => void handleFinalSubmit(lastPublishIntentRef.current)}
                  className="inline-flex items-center gap-1 rounded-lg bg-rose-700 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-rose-800 cursor-pointer"
                >
                  <RefreshCw className="h-3 w-3" /> Retry
                </button>
              )}
            </div>
          )}

          <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
            {/* LEFT COLUMN: PDF Upload Card + Live 3D Book Preview on Pedestal */}
            <div className="lg:col-span-5 flex flex-col gap-4 rounded-2xl border border-[#E5D5BC] bg-white/80 p-4 shadow-xs">
              {/* Source Mode Mini Switcher */}
              <div className="grid grid-cols-2 gap-1.5 rounded-xl border border-[#E5D5BC] bg-[#FAF7F2] p-1">
                <button
                  type="button"
                  onClick={() => {
                    setSourceMode('upload');
                    setUploadState('idle');
                    setUploadPct(0);
                    setUploadError('');
                  }}
                  className={`flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-[11px] font-extrabold transition cursor-pointer ${
                    sourceMode === 'upload'
                      ? 'bg-[#32190F] text-[#FFF4D8] shadow-xs'
                      : 'text-[#6B4226] hover:text-[#32190F]'
                  }`}
                >
                  <FileUp className="h-3.5 w-3.5" /> Upload PDF
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSourceMode('link');
                    setUploadState('idle');
                    setUploadPct(0);
                    setUploadError('');
                  }}
                  className={`flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-[11px] font-extrabold transition cursor-pointer ${
                    sourceMode === 'link'
                      ? 'bg-[#32190F] text-[#FFF4D8] shadow-xs'
                      : 'text-[#6B4226] hover:text-[#32190F]'
                  }`}
                >
                  <ExternalLink className="h-3.5 w-3.5" /> External Link
                </button>
              </div>

              {/* Hidden PDF File Input */}
              <input
                ref={fileInputRef}
                id="wizard-pdf-file"
                type="file"
                accept=".pdf,application/pdf"
                onChange={(e) => {
                  handleSelectFile(e.target.files?.[0] ?? null);
                  e.target.value = '';
                }}
                className="hidden"
              />

              {/* PDF Upload Dropzone or Selected File Card */}
              {sourceMode === 'upload' ? (
                selectedFile ? (
                  <div className="rounded-xl border border-dashed border-[#C9AF89] bg-[#FAF7F2] p-3.5 space-y-3">
                    <div className="flex items-start gap-3">
                      <div className="relative grid h-14 w-12 shrink-0 place-items-center rounded-lg border border-[#E2D4BE] bg-white shadow-2xs">
                        <div className="grid h-9 w-8 place-items-center rounded bg-[#DC2626] text-[9px] font-black text-white">
                          PDF
                        </div>
                        <span className="absolute -right-1 -top-1 grid h-4.5 w-4.5 place-items-center rounded-full bg-[#16A34A] text-white ring-2 ring-[#FAF7F2]">
                          <Check className="h-2.5 w-2.5" />
                        </span>
                      </div>

                      <div className="min-w-0 flex-1">
                        <p className="truncate text-xs font-extrabold text-[#2B150A]">
                          {selectedFile.name}
                        </p>
                        <p className="mt-0.5 text-[11px] font-semibold text-[#6B4226]">
                          {formatBytes(selectedFile.size)} · Ready for auto-compression
                        </p>
                      </div>

                      <CheckCircle2 className="h-5 w-5 shrink-0 text-[#16A34A]" />
                    </div>

                    {/* Replace / View / Remove buttons matching reference */}
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        className="inline-flex items-center gap-1 rounded-lg border border-[#D8C5A8] bg-white px-2.5 py-1.5 text-[11px] font-bold text-[#32190F] hover:bg-[#FFF4D8] cursor-pointer"
                      >
                        <RefreshCw className="h-3 w-3" /> Replace PDF
                      </button>
                      {localPdfBlobUrl && (
                        <a
                          href={localPdfBlobUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 rounded-lg border border-[#D8C5A8] bg-white px-2.5 py-1.5 text-[11px] font-bold text-[#32190F] hover:bg-[#FFF4D8]"
                        >
                          <Eye className="h-3 w-3" /> View PDF
                        </a>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedFile(null);
                          setUploadState('idle');
                          setUploadPct(0);
                          setUploadError('');
                        }}
                        className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-[11px] font-bold text-rose-700 hover:bg-rose-100 cursor-pointer"
                      >
                        <Trash2 className="h-3 w-3" /> Remove
                      </button>
                    </div>
                  </div>
                ) : (
                  <div
                    onDragOver={(e) => {
                      e.preventDefault();
                      setDragActive(true);
                    }}
                    onDragLeave={() => setDragActive(false)}
                    onDrop={(e) => {
                      e.preventDefault();
                      setDragActive(false);
                      handleSelectFile(e.dataTransfer.files?.[0] ?? null);
                    }}
                    className={`rounded-xl border-2 border-dashed p-5 text-center transition ${
                      dragActive
                        ? 'border-[#D4AF37] bg-[#FFF4D8]'
                        : 'border-[#D5BFA0] bg-[#FAF7F2] hover:border-[#A66B38]'
                    }`}
                  >
                    <div className="mx-auto grid h-11 w-11 place-items-center rounded-xl bg-[#32190F] text-[#F6D365] shadow-xs">
                      <Upload className="h-5 w-5" />
                    </div>
                    <p className="mt-2.5 text-xs font-extrabold text-[#32190F]">
                      Drag &amp; drop your PDF here
                    </p>
                    <p className="mt-1 text-[10.5px] text-[#7A553A]">
                      Up to {PDF_MART_MAX_UPLOAD_MB} MB · Auto-compressed on server · Page-1 cover
                    </p>
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="mt-3 inline-flex items-center gap-1.5 rounded-xl border border-[#D4AF37] bg-[#32190F] px-4 py-2 text-xs font-bold text-[#FFF4D8] shadow-xs hover:bg-[#4E2714] cursor-pointer"
                    >
                      <Upload className="h-3.5 w-3.5 text-[#F6D365]" /> Browse PDF File
                    </button>
                  </div>
                )
              ) : (
                <div className="rounded-xl border border-[#D5BFA0] bg-[#FAF7F2] p-3.5 space-y-1.5">
                  <label className="text-[11px] font-extrabold text-[#32190F]">
                    External PDF or Google Drive Link *
                  </label>
                  <input
                    value={externalUrl}
                    onChange={(e) => setExternalUrl(e.target.value)}
                    placeholder="https://drive.google.com/file/d/..."
                    className="w-full rounded-lg border border-[#D5BFA0] bg-white px-3 py-2 text-xs text-[#2B150A] focus:border-[#A66B38] focus:outline-none"
                  />
                  <p className="text-[10.5px] text-[#7A553A]">
                    Direct PDF upload is recommended for full Flipbook page-turning, text search, and preview gating.
                  </p>
                </div>
              )}

              {/* Live 3D Book Cover Showcase on Wooden Pedestal */}
              <div className="relative flex flex-1 flex-col items-center justify-between rounded-xl border border-[#EADBC4] bg-gradient-to-b from-[#FAF7F2] via-[#F6EEE0] to-[#EDE0CB] px-3 py-5">
                <div className="flex w-full items-center justify-between gap-2">
                  <button
                    type="button"
                    aria-label="Previous cover style"
                    onClick={() => {
                      setCoverImageUrl('');
                      setTemplateIdx((i) => (i - 1 + COVER_TEMPLATES.length) % COVER_TEMPLATES.length);
                    }}
                    className="grid h-8 w-8 shrink-0 place-items-center rounded-full border border-[#DECBAE] bg-white text-[#4E2714] shadow-xs hover:bg-[#FFF4D8] cursor-pointer"
                  >
                    <ChevronLeft className="h-4 w-4" />
                  </button>

                  <div className="py-1">{render3DBookPreview(false)}</div>

                  <button
                    type="button"
                    aria-label="Next cover style"
                    onClick={() => {
                      setCoverImageUrl('');
                      setTemplateIdx((i) => (i + 1) % COVER_TEMPLATES.length);
                    }}
                    className="grid h-8 w-8 shrink-0 place-items-center rounded-full border border-[#DECBAE] bg-white text-[#4E2714] shadow-xs hover:bg-[#FFF4D8] cursor-pointer"
                  >
                    <ChevronRight className="h-4 w-4" />
                  </button>
                </div>

                {/* Dots + Custom Cover Upload + Fullscreen button */}
                <div className="mt-4 flex w-full items-center justify-between gap-2">
                  <div>
                    <input
                      id="wizard-cover-img"
                      type="file"
                      accept="image/*"
                      onChange={(e) => {
                        void handleCoverPick(e.target.files?.[0] ?? null);
                        e.target.value = '';
                      }}
                      className="hidden"
                    />
                    <label
                      htmlFor="wizard-cover-img"
                      className="inline-flex items-center gap-1 rounded-lg border border-[#D8C5A8] bg-white px-2.5 py-1 text-[10.5px] font-bold text-[#4E2714] hover:bg-[#FFF4D8] cursor-pointer"
                    >
                      <ImagePlus className="h-3 w-3 text-[#A66B38]" />
                      {coverImageUrl ? 'Change Cover' : 'Custom Cover'}
                    </label>
                    {coverImageUrl && (
                      <button
                        type="button"
                        onClick={() => setCoverImageUrl('')}
                        className="ml-1 rounded-md px-1.5 py-1 text-[10px] font-bold text-rose-700 hover:bg-rose-50 cursor-pointer"
                      >
                        Reset
                      </button>
                    )}
                  </div>

                  {/* Pagination Dots */}
                  <div className="flex items-center gap-1.5">
                    {COVER_TEMPLATES.map((tpl, idx) => (
                      <button
                        key={tpl.id}
                        type="button"
                        title={tpl.name}
                        onClick={() => {
                          setCoverImageUrl('');
                          setTemplateIdx(idx);
                        }}
                        className={`h-2 rounded-full transition-all cursor-pointer ${
                          !coverImageUrl && templateIdx === idx
                            ? 'w-4 bg-[#32190F]'
                            : 'w-2 bg-[#C8B294] hover:bg-[#8E5B32]'
                        }`}
                      />
                    ))}
                  </div>

                  <button
                    type="button"
                    onClick={() => setFullscreenCover(true)}
                    title="Enlarge cover preview"
                    className="grid h-7 w-7 place-items-center rounded-lg border border-[#D8C5A8] bg-white text-[#4E2714] shadow-2xs hover:bg-[#FFF4D8] cursor-pointer"
                  >
                    <Maximize2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            </div>

            {/* RIGHT COLUMN: Book Details & Publishing Settings */}
            <div className="lg:col-span-7 flex flex-col justify-between rounded-2xl border border-[#E5D5BC] bg-white p-4 sm:p-5 shadow-xs space-y-4">
              {/* Section Heading */}
              <div className="flex items-center justify-between gap-2 border-b border-[#EFE3D0] pb-3">
                <div className="flex items-center gap-2.5">
                  <div className="grid h-7 w-7 place-items-center rounded-lg border border-[#D4AF37]/60 bg-[#FFF4D8] text-[#59321D]">
                    <FileText className="h-4 w-4" />
                  </div>
                  <h3 className="text-sm font-extrabold text-[#32190F] sm:text-[15px]">
                    {step === 4
                      ? 'Final Review & Publishing Confirmation'
                      : step === 3
                        ? 'Pricing, Preview & Access Control'
                        : 'Book Details & Publishing Settings'}
                  </h3>
                </div>
                <span className="rounded-full bg-[#FAF7F2] border border-[#E5D5BC] px-2.5 py-0.5 text-[10.5px] font-bold text-[#7A4B22]">
                  Step {step} of 4
                </span>
              </div>

              {/* STEPS 1 & 2: Primary Reference Fields (always immediately usable) */}
              {(step === 1 || step === 2) && (
                <div className="space-y-3.5">
                  {/* Book Title with 0/100 counter */}
                  <div className="flex items-start gap-3">
                    <div className="mt-6 hidden h-8 w-8 shrink-0 place-items-center rounded-lg bg-[#FAF7F2] text-[#7A4B22] sm:grid">
                      <BookOpen className="h-4 w-4" />
                    </div>
                    <div className="flex-1">
                      <label className="text-xs font-extrabold text-[#32190F]">
                        Book Title <span className="text-rose-600">*</span>
                      </label>
                      <div className="relative mt-1">
                        <input
                          value={title}
                          maxLength={100}
                          onChange={(e) => setTitle(e.target.value)}
                          placeholder="e.g., Mathematics Complete Notes 2026 / गणित सम्पूर्ण नोट्स"
                          className="w-full rounded-xl border border-[#D9C7AC] bg-[#FFFEFA] py-2.5 pl-3.5 pr-16 text-xs font-bold text-[#2B150A] focus:border-[#A66B38] focus:outline-none"
                        />
                        <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[11px] font-semibold text-[#8E7358]">
                          {title.length}/100
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Select Wooden Rack */}
                  <div className="flex items-start gap-3">
                    <div className="mt-6 hidden h-8 w-8 shrink-0 place-items-center rounded-lg bg-[#FAF7F2] text-[#7A4B22] sm:grid">
                      <Layers className="h-4 w-4" />
                    </div>
                    <div className="flex-1">
                      <label className="text-xs font-extrabold text-[#32190F]">
                        Select Wooden Rack <span className="text-rose-600">*</span>
                      </label>
                      <select
                        value={collectionId}
                        onChange={(e) => setCollectionId(e.target.value)}
                        className="mt-1 w-full rounded-xl border border-[#D9C7AC] bg-[#FFFEFA] px-3.5 py-2.5 text-xs font-bold text-[#2B150A] focus:border-[#A66B38] focus:outline-none"
                      >
                        <option value="">Auto-Group by Subject (General Shelf)</option>
                        {collections.map((c) => (
                          <option key={c.id} value={c.id}>
                            📚 {c.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  {/* Subject */}
                  <div className="flex items-start gap-3">
                    <div className="mt-6 hidden h-8 w-8 shrink-0 place-items-center rounded-lg bg-[#FAF7F2] text-[#7A4B22] sm:grid">
                      <Tag className="h-4 w-4" />
                    </div>
                    <div className="flex-1">
                      <label className="text-xs font-extrabold text-[#32190F]">
                        Subject <span className="text-rose-600">*</span>
                      </label>
                      <input
                        value={subject}
                        onChange={(e) => setSubject(e.target.value)}
                        list="eltnoy-pdf-subjects"
                        placeholder="Mathematics, General Studies, Hindi..."
                        className="mt-1 w-full rounded-xl border border-[#D9C7AC] bg-[#FFFEFA] px-3.5 py-2.5 text-xs font-bold text-[#2B150A] focus:border-[#A66B38] focus:outline-none"
                      />
                      <datalist id="eltnoy-pdf-subjects">
                        {QUICK_SUBJECTS.map((s) => (
                          <option key={s} value={s} />
                        ))}
                      </datalist>
                    </div>
                  </div>

                  {/* Selling Price + Live 90% Creator Share Pill */}
                  <div className="flex items-start gap-3">
                    <div className="mt-6 hidden h-8 w-8 shrink-0 place-items-center rounded-lg bg-[#FAF7F2] text-[#7A4B22] sm:grid">
                      <IndianRupee className="h-4 w-4" />
                    </div>
                    <div className="flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <label className="text-xs font-extrabold text-[#32190F]">
                          Selling Price <span className="text-rose-600">*</span>
                        </label>
                        <div className="inline-flex rounded-lg border border-[#E5D5BC] bg-[#FAF7F2] p-0.5 text-[10.5px] font-bold">
                          <button
                            type="button"
                            onClick={() => setPricingType('free')}
                            className={`rounded-md px-2 py-0.5 cursor-pointer ${
                              pricingType === 'free' ? 'bg-[#075E42] text-white' : 'text-[#6B4226]'
                            }`}
                          >
                            Free
                          </button>
                          <button
                            type="button"
                            onClick={() => setPricingType('paid')}
                            className={`rounded-md px-2 py-0.5 cursor-pointer ${
                              pricingType === 'paid' ? 'bg-[#32190F] text-[#FFF4D8]' : 'text-[#6B4226]'
                            }`}
                          >
                            Paid (₹)
                          </button>
                        </div>
                      </div>

                      <div className="mt-1.5 grid grid-cols-1 gap-2 sm:grid-cols-2">
                        <div className="relative">
                          <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-xs font-black text-[#59321D]">
                            ₹
                          </span>
                          <input
                            type="number"
                            min={pricingType === 'paid' ? 1 : 0}
                            max={50000}
                            disabled={pricingType === 'free'}
                            value={pricingType === 'free' ? '0' : priceInr}
                            onChange={(e) => setPriceInr(e.target.value)}
                            className="w-full rounded-xl border border-[#D9C7AC] bg-[#FFFEFA] py-2 pl-7 pr-3 text-sm font-black text-[#2B150A] disabled:bg-[#F3ECE1] disabled:text-[#8E7358] focus:border-[#A66B38] focus:outline-none"
                          />
                        </div>

                        <div
                          title={`Gross creator share (${100 - payout.commissionPct}%) before any applicable payment gateway or tax deductions. Platform fee: ${payout.commissionPct}%.`}
                          className="flex items-center justify-between gap-2 rounded-xl border border-[#075E42]/25 bg-[#E3F5E8] px-3 py-2 text-xs font-extrabold text-[#075E42]"
                        >
                          <span className="truncate">
                            {pricingType === 'paid'
                              ? `You earn ₹${payout.creatorShareInr} (${100 - payout.commissionPct}%)`
                              : 'Free for Students'}
                          </span>
                          <Info className="h-3.5 w-3.5 shrink-0 opacity-75" />
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Free Preview Pages + Info Pill */}
                  <div className="flex items-start gap-3">
                    <div className="mt-6 hidden h-8 w-8 shrink-0 place-items-center rounded-lg bg-[#FAF7F2] text-[#7A4B22] sm:grid">
                      <Eye className="h-4 w-4" />
                    </div>
                    <div className="flex-1">
                      <label className="text-xs font-extrabold text-[#32190F]">
                        Free Preview Pages <span className="text-rose-600">*</span>
                      </label>
                      <div className="mt-1.5 grid grid-cols-1 gap-2 sm:grid-cols-2">
                        <select
                          value={previewPageLimit}
                          onChange={(e) => setPreviewPageLimit(e.target.value)}
                          className="w-full rounded-xl border border-[#D9C7AC] bg-[#FFFEFA] px-3 py-2 text-xs font-bold text-[#2B150A] focus:border-[#A66B38] focus:outline-none"
                        >
                          {PREVIEW_PAGE_OPTIONS.map((n) => (
                            <option key={n} value={String(n)}>
                              {n === 0 ? 'No free preview (0 pages)' : `${n} ${n === 1 ? 'page' : 'pages'}`}
                            </option>
                          ))}
                        </select>

                        <div className="flex items-center gap-2 rounded-xl border border-[#DFE6F0] bg-[#F3F6FA] px-3 py-2 text-[11px] font-semibold text-[#3B4A60]">
                          <Eye className="h-3.5 w-3.5 shrink-0 text-[#59321D]" />
                          <span>
                            {previewPagesNum > 0
                              ? `Students can preview the first ${previewPagesNum} ${previewPagesNum === 1 ? 'page' : 'pages'} before purchase.`
                              : 'No free preview pages enabled.'}
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Additional Details revealed cleanly on Step 2 */}
                  {step === 2 && (
                    <div className="space-y-3 rounded-xl border border-[#E9DAC3] bg-[#FAF7F2] p-3.5">
                      <p className="text-[11px] font-extrabold uppercase tracking-wider text-[#7A4B22]">
                        Optional Book Metadata
                      </p>
                      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                        <div>
                          <label className="text-[11px] font-bold text-[#4E2714]">Author / Educator</label>
                          <input
                            value={authorName}
                            onChange={(e) => setAuthorName(e.target.value)}
                            placeholder={academyName || 'Author name'}
                            className="mt-1 w-full rounded-lg border border-[#D9C7AC] bg-white px-2.5 py-1.5 text-xs text-[#2B150A]"
                          />
                        </div>
                        <div>
                          <label className="text-[11px] font-bold text-[#4E2714]">Exam Category</label>
                          <select
                            value={examCategory}
                            onChange={(e) => setExamCategory(e.target.value)}
                            className="mt-1 w-full rounded-lg border border-[#D9C7AC] bg-white px-2.5 py-1.5 text-xs text-[#2B150A]"
                          >
                            <option value="">Select Exam</option>
                            {EXAM_CATEGORIES.map((c) => (
                              <option key={c} value={c}>{c}</option>
                            ))}
                          </select>
                        </div>
                        <div>
                          <label className="text-[11px] font-bold text-[#4E2714]">Language</label>
                          <select
                            value={language}
                            onChange={(e) => setLanguage(e.target.value)}
                            className="mt-1 w-full rounded-lg border border-[#D9C7AC] bg-white px-2.5 py-1.5 text-xs text-[#2B150A]"
                          >
                            {PUBLICATION_LANGUAGES.map((l) => (
                              <option key={l} value={l}>{l}</option>
                            ))}
                          </select>
                        </div>
                      </div>

                      <div>
                        <label className="text-[11px] font-bold text-[#4E2714]">Description</label>
                        <textarea
                          rows={2}
                          value={description}
                          onChange={(e) => setDescription(e.target.value)}
                          placeholder="Chapters covered, solved PYQs, syllabus focus..."
                          className="mt-1 w-full rounded-lg border border-[#D9C7AC] bg-white px-2.5 py-1.5 text-xs text-[#2B150A]"
                        />
                      </div>

                      <div>
                        <label className="text-[11px] font-bold text-[#4E2714]">Tags (comma-separated)</label>
                        <input
                          value={tagsInput}
                          onChange={(e) => setTagsInput(e.target.value)}
                          placeholder="formula sheet, 2026 syllabus, hindi notes"
                          className="mt-1 w-full rounded-lg border border-[#D9C7AC] bg-white px-2.5 py-1.5 text-xs text-[#2B150A]"
                        />
                      </div>
                    </div>
                  )}

                  {/* Golden Flipbook Protection Banner (matches reference bottom bar) */}
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#D4AF37]/75 bg-[#FFF4D8] px-3.5 py-2.5 text-[11.5px] font-bold text-[#32190F]">
                    <span className="inline-flex items-center gap-1.5 font-extrabold">
                      <Lock className="h-4 w-4 text-[#59321D]" />
                      Flipbook Protection Enabled
                    </span>
                    <div className="flex flex-wrap items-center gap-3 text-[11px] font-semibold text-[#3D2414]">
                      <span className="inline-flex items-center gap-1">
                        <CheckCircle2 className="h-3.5 w-3.5 text-[#075E42]" /> No PDF Download
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <CheckCircle2 className="h-3.5 w-3.5 text-[#075E42]" /> {allowPrint ? 'Print Allowed' : 'No Print'}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <CheckCircle2 className="h-3.5 w-3.5 text-[#075E42]" /> No Copy
                      </span>
                    </div>
                  </div>
                </div>
              )}

              {/* STEP 3: FULL PRICING, QUICK CHIPS, PERMISSIONS & VISIBILITY */}
              {step === 3 && (
                <div className="space-y-4">
                  <div className="rounded-xl border border-[#E5D5BC] bg-[#FAF7F2] p-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-extrabold text-[#32190F]">Quick Price Presets</span>
                      <div className="flex flex-wrap gap-1.5">
                        <button
                          type="button"
                          onClick={() => setPricingType('free')}
                          className={`rounded-lg px-2.5 py-1 text-[11px] font-bold cursor-pointer ${
                            pricingType === 'free'
                              ? 'bg-[#075E42] text-white'
                              : 'border border-[#D9C7AC] bg-white text-[#4E2714]'
                          }`}
                        >
                          Free
                        </button>
                        {QUICK_PRICES.filter((p) => p > 0).map((p) => (
                          <button
                            key={p}
                            type="button"
                            onClick={() => {
                              setPricingType('paid');
                              setPriceInr(String(p));
                            }}
                            className={`rounded-lg px-2.5 py-1 text-[11px] font-bold cursor-pointer ${
                              pricingType === 'paid' && Number(priceInr) === p
                                ? 'bg-[#32190F] text-[#FFF4D8]'
                                : 'border border-[#D9C7AC] bg-white text-[#4E2714]'
                            }`}
                          >
                            ₹{p}
                          </button>
                        ))}
                      </div>
                    </div>

                    {pricingType === 'paid' && (
                      <div className="rounded-xl border border-[#075E42]/30 bg-[#E7F6EE] p-3 text-xs space-y-1">
                        <div className="flex items-center justify-between font-extrabold text-[#075E42]">
                          <span>Creator Gross Share ({100 - payout.commissionPct}%)</span>
                          <span className="text-sm">₹{payout.creatorShareInr}</span>
                        </div>
                        <div className="flex items-center justify-between text-[11px] text-[#355A4A]">
                          <span>ELTNOY Platform Fee ({payout.commissionPct}%)</span>
                          <span>₹{payout.platformFeeInr}</span>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Print & Flipbook Permissions */}
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div className="flex items-center justify-between rounded-xl border border-[#D4AF37]/60 bg-[#FFF4D8] p-3.5">
                      <div>
                        <p className="text-xs font-extrabold text-[#32190F]">Protected Flipbook Only</p>
                        <p className="text-[11px] text-[#6B4226]">Raw PDF download disabled</p>
                      </div>
                      <Lock className="h-4.5 w-4.5 text-[#59321D]" />
                    </div>

                    <button
                      type="button"
                      onClick={() => setAllowPrint((v) => !v)}
                      className={`flex items-center justify-between rounded-xl border p-3.5 text-left transition cursor-pointer ${
                        allowPrint
                          ? 'border-[#075E42]/50 bg-[#E7F6EE]'
                          : 'border-[#E5D5BC] bg-[#FAF7F2]'
                      }`}
                    >
                      <div>
                        <p className="text-xs font-extrabold text-[#32190F]">Print Permission</p>
                        <p className="text-[11px] text-[#6B4226]">
                          {allowPrint ? 'Print enabled in reader' : 'Print disabled in reader'}
                        </p>
                      </div>
                      {allowPrint ? (
                        <Printer className="h-4.5 w-4.5 text-[#075E42]" />
                      ) : (
                        <Lock className="h-4.5 w-4.5 text-[#8E7358]" />
                      )}
                    </button>
                  </div>

                  {/* Visibility & Access */}
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label className="text-xs font-extrabold text-[#32190F]">Storefront Visibility</label>
                      <select
                        value={visibility}
                        onChange={(e) => setVisibility(e.target.value as typeof visibility)}
                        className="mt-1 w-full rounded-xl border border-[#D9C7AC] bg-[#FFFEFA] px-3 py-2 text-xs font-semibold text-[#2B150A]"
                      >
                        <option value="public">Public Digital Bookstore</option>
                        <option value="unlisted">Unlisted (Direct Link Only)</option>
                        <option value="students_only">Signed-In Students Only</option>
                      </select>
                    </div>
                    <div>
                      <label className="text-xs font-extrabold text-[#32190F]">Student Access Rule</label>
                      <select
                        value={studentAccess}
                        onChange={(e) => setStudentAccess(e.target.value as typeof studentAccess)}
                        className="mt-1 w-full rounded-xl border border-[#D9C7AC] bg-[#FFFEFA] px-3 py-2 text-xs font-semibold text-[#2B150A]"
                      >
                        <option value="all">All Eligible Students</option>
                        <option value="enrolled">Enrolled Batch Students</option>
                        <option value="purchasers">Verified Purchasers Only</option>
                      </select>
                    </div>
                  </div>

                  <p className="rounded-xl border border-[#E5D5BC] bg-[#FAF7F2] px-3.5 py-2.5 text-[11px] leading-relaxed text-[#6B4226]">
                    {COPY_PROTECTION_HONEST_NOTE}
                  </p>
                </div>
              )}

              {/* STEP 4: SUMMARY, COPYRIGHT CONFIRMATION & UPLOAD PROGRESS */}
              {step === 4 && (
                <div className="space-y-4">
                  <div className="grid grid-cols-2 gap-2.5 rounded-xl border border-[#E5D5BC] bg-[#FAF7F2] p-4 text-xs">
                    <div>
                      <p className="text-[10.5px] font-bold uppercase text-[#8E7358]">Book Title</p>
                      <p className="mt-0.5 font-extrabold text-[#32190F]">{title || '—'}</p>
                    </div>
                    <div>
                      <p className="text-[10.5px] font-bold uppercase text-[#8E7358]">Wooden Rack</p>
                      <p className="mt-0.5 font-extrabold text-[#32190F]">{targetCollectionName || subject || 'General'}</p>
                    </div>
                    <div>
                      <p className="text-[10.5px] font-bold uppercase text-[#8E7358]">Price &amp; Share</p>
                      <p className="mt-0.5 font-extrabold text-[#075E42]">
                        {effectivePrice > 0 ? `₹${effectivePrice} (Creator ₹${payout.creatorShareInr})` : 'Free'}
                      </p>
                    </div>
                    <div>
                      <p className="text-[10.5px] font-bold uppercase text-[#8E7358]">Free Preview</p>
                      <p className="mt-0.5 font-extrabold text-[#32190F]">
                        {previewPagesNum > 0 ? `First ${previewPagesNum} pages` : 'Disabled'}
                      </p>
                    </div>
                    <div>
                      <p className="text-[10.5px] font-bold uppercase text-[#8E7358]">Source PDF</p>
                      <p className="mt-0.5 truncate font-bold text-[#4E2714]">
                        {sourceMode === 'upload'
                          ? selectedFile
                            ? `${selectedFile.name} (${formatBytes(selectedFile.size)})`
                            : 'No file selected'
                          : externalUrl || 'No URL provided'}
                      </p>
                    </div>
                    <div>
                      <p className="text-[10.5px] font-bold uppercase text-[#8E7358]">Protection</p>
                      <p className="mt-0.5 font-bold text-[#4E2714]">
                        Flipbook Only · {allowPrint ? 'Print Allowed' : 'No Print'}
                      </p>
                    </div>
                  </div>

                  {/* Copyright Ownership Declaration */}
                  <label className="flex items-start gap-2.5 rounded-xl border border-[#D4AF37]/75 bg-[#FFF4D8] p-3.5 text-xs text-[#32190F] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={rightsConfirmed}
                      onChange={(e) => setRightsConfirmed(e.target.checked)}
                      className="mt-0.5 h-4 w-4 accent-[#075E42] cursor-pointer"
                    />
                    <span className="leading-relaxed">
                      <strong className="font-extrabold">Publishing Rights Declaration:</strong> I confirm that our academy owns or holds legal rights to distribute this PDF on ELTNOY Digital Library.
                    </span>
                  </label>

                </div>
              )}

              {/* Upload & Compression Progress Bar (visible on all steps including Save as Draft) */}
              {(uploadState === 'uploading' || uploadState === 'compressing') && (
                <div className="rounded-xl border border-[#D4AF37] bg-[#FFF4D8] p-3.5 space-y-2">
                  <div className="flex items-center justify-between text-xs font-extrabold text-[#32190F]">
                    <span>
                      {uploadState === 'uploading'
                        ? `Uploading PDF… ${uploadPct}%`
                        : 'Compressing PDF & generating Page-1 cover on server…'}
                    </span>
                    <button
                      type="button"
                      onClick={cancelUpload}
                      className="text-rose-700 hover:underline cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-[#E6D1A8]">
                    <div
                      className="h-full bg-[#075E42] transition-all duration-200"
                      style={{ width: `${uploadPct}%` }}
                    />
                  </div>
                </div>
              )}

              {/* Bottom Action Bar inside Right Card (matching reference placement) */}
              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#EFE3D0] pt-3.5">
                <div>
                  {step > 1 ? (
                    <button
                      type="button"
                      disabled={submitting}
                      onClick={() => setStep((s) => (s - 1) as WizardStep)}
                      className="inline-flex items-center gap-1 rounded-xl border border-[#D9C7AC] bg-[#FAF7F2] px-3.5 py-2 text-xs font-bold text-[#4E2714] hover:bg-[#F2E6D3] cursor-pointer"
                    >
                      <ChevronLeft className="h-3.5 w-3.5" /> Back
                    </button>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#7A553A]">
                      <ShieldCheck className="h-3.5 w-3.5 text-[#075E42]" /> Server-validated PDF
                    </span>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={submitting || !canPublish}
                    onClick={() => void handleFinalSubmit(false)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-[#D5C2A5] bg-white px-4 py-2 text-xs font-extrabold text-[#32190F] shadow-2xs hover:bg-[#FAF7F2] disabled:opacity-45 cursor-pointer"
                  >
                    <Save className="h-3.5 w-3.5 text-[#59321D]" /> Save as Draft
                  </button>

                  {step < 4 ? (
                    <button
                      type="button"
                      disabled={(step === 1 && !canProceedStep1) || (step === 2 && !canProceedStep2)}
                      onClick={() => setStep((s) => (s + 1) as WizardStep)}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-[#D4AF37] px-5 py-2 text-xs font-extrabold text-[#FFF4D8] shadow-md transition hover:brightness-110 disabled:opacity-45 cursor-pointer"
                      style={{ background: 'linear-gradient(180deg, #68361B 0%, #3A1B0D 100%)' }}
                    >
                      Continue <ChevronRight className="h-3.5 w-3.5 text-[#F6D365]" />
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={submitting || !canPublish || !rightsConfirmed}
                      onClick={() => void handleFinalSubmit(true)}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-[#D4AF37] px-5 py-2 text-xs font-extrabold text-[#FFF4D8] shadow-md transition hover:brightness-110 disabled:opacity-45 cursor-pointer"
                      style={{ background: 'linear-gradient(180deg, #68361B 0%, #3A1B0D 100%)' }}
                    >
                      <Rocket className="h-3.5 w-3.5 text-[#F6D365]" />
                      {submitting ? 'Publishing…' : 'Publish to Library'}
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Fullscreen Cover Preview Lightbox */}
      {fullscreenCover && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/80 p-6 backdrop-blur-sm"
          onClick={() => setFullscreenCover(false)}
        >
          <div
            className="relative flex flex-col items-center rounded-2xl border-2 border-[#D4AF37] bg-[#FAF7F2] px-10 py-8 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setFullscreenCover(false)}
              aria-label="Close cover preview"
              className="absolute right-3 top-3 grid h-8 w-8 place-items-center rounded-full bg-[#32190F] text-[#FFF4D8] hover:bg-[#59321D] cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
            {render3DBookPreview(true)}
            <p className="mt-4 text-xs font-bold text-[#59321D]">
              {coverImageUrl ? 'Custom Cover Preview' : `Template: ${activeTemplate.name}`}
            </p>
          </div>
        </div>
      )}
    </div>
  );
};
