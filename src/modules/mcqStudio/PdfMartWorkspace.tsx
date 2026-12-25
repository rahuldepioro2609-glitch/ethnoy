import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowUpDown,
  BookOpen,
  Check,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  Copy,
  Edit3,
  ExternalLink,
  Eye,
  EyeOff,
  FileText,
  FileUp,
  Folder,
  HardDrive,
  ImagePlus,
  IndianRupee,
  LayoutGrid,
  List,
  Lock,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  Plus,
  Printer,
  RotateCw,
  Search,
  Share2,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Trash2,
  Upload,
  User,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { readImageFileAsDataUrl } from './mcqFormats';
import {
  MCQ_PLATFORM_COMMISSION_PERCENT,
  type McqNoteItem,
  type McqPdfMartItem,
} from './types';

function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

function formatDateShort(iso: string): string {
  try {
    return new Date(iso).toLocaleDateString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
  } catch {
    return '';
  }
}

const SUBJECT_THEMES: Array<{
  keywords: string[];
  gradient: string;
  spine: string;
  badge: string;
  accent: string;
}> = [
  {
    keywords: ['math', 'quant', 'aptitude', 'algebra', 'geometry'],
    gradient: 'from-[#0F172A] via-[#1E3A8A] to-[#2563EB]',
    spine: '#0B1D4F',
    badge: 'bg-blue-50 text-blue-700 border-blue-200',
    accent: 'text-blue-200',
  },
  {
    keywords: ['science', 'physics', 'chem', 'bio', 'neet', 'jee'],
    gradient: 'from-[#064E3B] via-[#0F766E] to-[#0D9488]',
    spine: '#04382B',
    badge: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    accent: 'text-emerald-200',
  },
  {
    keywords: ['gs', 'gk', 'history', 'polity', 'geo', 'upsc', 'psc', 'current'],
    gradient: 'from-[#451A03] via-[#92400E] to-[#B45309]',
    spine: '#331202',
    badge: 'bg-amber-50 text-amber-800 border-amber-200',
    accent: 'text-amber-200',
  },
  {
    keywords: ['english', 'hindi', 'sanskrit', 'grammar', 'ctet', 'tet'],
    gradient: 'from-[#4C1D95] via-[#6D28D9] to-[#7C3AED]',
    spine: '#35126B',
    badge: 'bg-purple-50 text-purple-700 border-purple-200',
    accent: 'text-purple-200',
  },
  {
    keywords: ['reason', 'computer', 'ssc', 'rail', 'bank'],
    gradient: 'from-[#1E1B4B] via-[#312E81] to-[#4338CA]',
    spine: '#141136',
    badge: 'bg-indigo-50 text-indigo-700 border-indigo-200',
    accent: 'text-indigo-200',
  },
];

function getSubjectTheme(subject: string) {
  const s = (subject || '').toLowerCase();
  for (const t of SUBJECT_THEMES) {
    if (t.keywords.some((k) => s.includes(k))) return t;
  }
  return {
    gradient: 'from-[#0B1942] via-[#1E293B] to-[#334155]',
    spine: '#07102B',
    badge: 'bg-slate-100 text-slate-700 border-slate-200',
    accent: 'text-slate-300',
  };
}

const QUICK_SUBJECTS = [
  'Mathematics',
  'General Science',
  'General Studies / GK',
  'Reasoning',
  'English',
  'Hindi',
  'SSC / Railway',
  'CTET / TET',
  'NEET / JEE',
];

const QUICK_PRICES = [0, 19, 49, 99, 199];

function toAbsoluteUrl(url: string): string {
  if (!url) return '';
  if (/^https?:\/\//i.test(url)) return url;
  if (typeof window !== 'undefined') {
    return `${window.location.origin}${url.startsWith('/') ? '' : '/'}${url}`;
  }
  return url;
}

/* ============================================================================
 * PROTECTED 3D FLIPBUILDER-STYLE READABLE BOOK VIEWER
 * (NO WEB DOWNLOAD, CREATOR-CONTROLLED PRINT, WATERMARK, AUTO-FLIP, AD SLOTS)
 * ========================================================================== */
function toEmbeddableExternalUrl(rawUrl: string): string {
  const u = (rawUrl || '').trim();
  if (!u) return '';
  const driveMatch = u.match(/drive\.google\.com\/file\/d\/([^/?#]+)/i);
  if (driveMatch?.[1]) {
    return `https://drive.google.com/file/d/${driveMatch[1]}/preview`;
  }
  const base = u.split('#')[0];
  return `${base}#toolbar=0&navpanes=0&scrollbar=0`;
}

interface PdfFlipbookViewerProps {
  pdfId?: string;
  title: string;
  authorName?: string;
  subject: string;
  description?: string;
  fileUrl: string;
  priceInr: number;
  sizeBytes?: number;
  academyName: string;
  isPrintable: boolean;
  isTeacherPreview?: boolean;
  onClose: () => void;
}

const PdfFlipbookViewer: React.FC<PdfFlipbookViewerProps> = ({
  pdfId,
  title,
  authorName,
  subject,
  description,
  fileUrl,
  priceInr,
  sizeBytes,
  academyName,
  isPrintable,
  isTeacherPreview,
  onClose,
}) => {
  const modalRef = useRef<HTMLDivElement | null>(null);
  const [loadingMeta, setLoadingMeta] = useState(Boolean(pdfId));
  const [hasStoredPdf, setHasStoredPdf] = useState(false);
  const [pageCount, setPageCount] = useState(0);
  const [resolvedAcademy, setResolvedAcademy] = useState(academyName || 'ELTNOY Academy');
  const [resolvedPrintable, setResolvedPrintable] = useState(Boolean(isPrintable));
  const [currentPage, setCurrentPage] = useState(1);
  const [pageInput, setPageInput] = useState('1');
  const [zoom, setZoom] = useState(100);
  const [isMobile, setIsMobile] = useState(() => (typeof window !== 'undefined' ? window.innerWidth < 768 : false));
  const [spreadMode, setSpreadMode] = useState<'double' | 'single'>('double');
  const [flipDir, setFlipDir] = useState<'next' | 'prev' | null>(null);
  const [autoFlip, setAutoFlip] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [notice, setNotice] = useState('');
  const [pageImgError, setPageImgError] = useState<Record<number, boolean>>({});

  const effectiveSpread = !isMobile && spreadMode === 'double' && pageCount > 1 ? 'double' : 'single';
  const stepSize = effectiveSpread === 'double' ? 2 : 1;
  const watermarkText = `ELTNOY Technology · ${resolvedAcademy || 'ELTNOY Academy'}`;

  const showTempNotice = useCallback((msg: string) => {
    setNotice(msg);
    window.setTimeout(() => {
      setNotice((cur) => (cur === msg ? '' : cur));
    }, 2600);
  }, []);

  useEffect(() => {
    const onResize = () => setIsMobile(window.innerWidth < 768);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  useEffect(() => {
    const onFsChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  useEffect(() => {
    let cancelled = false;
    if (!pdfId) {
      setLoadingMeta(false);
      setHasStoredPdf(false);
      return;
    }
    setLoadingMeta(true);
    fetch(`/api/public/mcq-studio/pdf-mart/${encodeURIComponent(pdfId)}/pages`, { credentials: 'include' })
      .then((r) => (r.ok ? r.json() : null))
      .then((data: { hasStoredPdf?: boolean; pageCount?: number; academyName?: string; isPrintable?: boolean } | null) => {
        if (cancelled) return;
        if (data) {
          setHasStoredPdf(Boolean(data.hasStoredPdf && (data.pageCount ?? 0) > 0));
          setPageCount(Math.max(0, Number(data.pageCount ?? 0)));
          if (data.academyName) setResolvedAcademy(data.academyName);
          if (typeof data.isPrintable === 'boolean') setResolvedPrintable(data.isPrintable);
        } else {
          setHasStoredPdf(false);
        }
      })
      .catch(() => {
        if (!cancelled) setHasStoredPdf(false);
      })
      .finally(() => {
        if (!cancelled) setLoadingMeta(false);
      });
    return () => {
      cancelled = true;
    };
  }, [pdfId]);

  const goToPage = useCallback(
    (target: number, dir?: 'next' | 'prev') => {
      if (pageCount <= 0) return;
      let clamped = Math.max(1, Math.min(pageCount, Math.floor(target)));
      if (effectiveSpread === 'double' && clamped % 2 === 0 && clamped > 1) {
        clamped -= 1;
      }
      if (dir) {
        setFlipDir(dir);
        window.setTimeout(() => setFlipDir(null), 340);
      }
      setCurrentPage(clamped);
      setPageInput(String(clamped));
    },
    [effectiveSpread, pageCount],
  );

  const handleFirst = useCallback(() => {
    if (currentPage <= 1) return;
    setAutoFlip(false);
    goToPage(1, 'prev');
  }, [currentPage, goToPage]);

  const handleLast = useCallback(() => {
    if (pageCount <= 0 || currentPage + stepSize > pageCount) return;
    setAutoFlip(false);
    goToPage(pageCount, 'next');
  }, [currentPage, goToPage, pageCount, stepSize]);

  const handlePrev = useCallback(() => {
    if (currentPage <= 1) return;
    goToPage(currentPage - stepSize, 'prev');
  }, [currentPage, goToPage, stepSize]);

  const handleNext = useCallback(() => {
    if (currentPage + stepSize > pageCount) return;
    goToPage(currentPage + stepSize, 'next');
  }, [currentPage, goToPage, pageCount, stepSize]);

  // Auto-flip timer
  useEffect(() => {
    if (!autoFlip || !hasStoredPdf || pageCount <= 1) return;
    const timer = window.setInterval(() => {
      if (currentPage + stepSize > pageCount) {
        setAutoFlip(false);
      } else {
        goToPage(currentPage + stepSize, 'next');
      }
    }, 4000);
    return () => window.clearInterval(timer);
  }, [autoFlip, currentPage, goToPage, hasStoredPdf, pageCount, stepSize]);

  // Preload next 3 pages for smooth book flipping
  useEffect(() => {
    if (!hasStoredPdf || !pdfId || pageCount <= 0) return;
    const preloadPages = [currentPage + 1, currentPage + 2, currentPage + 3].filter((p) => p <= pageCount);
    preloadPages.forEach((p) => {
      const img = new Image();
      img.src = `/api/public/mcq-studio/pdf-mart/${encodeURIComponent(pdfId)}/page/${p}`;
    });
  }, [currentPage, hasStoredPdf, pageCount, pdfId]);

  // Keyboard navigation + anti-save / anti-print shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const key = e.key.toLowerCase();
      if ((e.ctrlKey || e.metaKey) && key === 's') {
        e.preventDefault();
        showTempNotice('Web download is disabled for protected PDF Mart books.');
        return;
      }
      if ((e.ctrlKey || e.metaKey) && key === 'p') {
        if (!resolvedPrintable) {
          e.preventDefault();
          showTempNotice('Printing is locked by the creator for this PDF.');
        }
        return;
      }
      if (e.key === 'Escape' && !document.fullscreenElement) {
        onClose();
        return;
      }
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      if (e.key === 'ArrowRight' || e.key === 'PageDown') {
        e.preventDefault();
        setAutoFlip(false);
        handleNext();
      } else if (e.key === 'ArrowLeft' || e.key === 'PageUp') {
        e.preventDefault();
        setAutoFlip(false);
        handlePrev();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleNext, handlePrev, onClose, resolvedPrintable, showTempNotice]);

  const toggleFullscreen = async () => {
    try {
      if (!document.fullscreenElement && modalRef.current?.requestFullscreen) {
        await modalRef.current.requestFullscreen();
      } else if (document.fullscreenElement && document.exitFullscreen) {
        await document.exitFullscreen();
      }
    } catch {
      // ignore
    }
  };

  const handlePrintFlipbook = () => {
    if (!resolvedPrintable) {
      showTempNotice('Printing is locked by the creator for this PDF.');
      return;
    }
    if (!hasStoredPdf || !pdfId || pageCount <= 0) {
      window.print();
      return;
    }
    const printWin = window.open('', '_blank', 'width=900,height=1100');
    if (!printWin) {
      showTempNotice('Allow pop-ups briefly to open the printable book sheet.');
      return;
    }
    const esc = (s: string) => s.replace(/[<>&"]/g, (ch) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' }[ch] || ch));
    const safeTitle = esc(title);
    const safeWm = esc(watermarkText);
    const pagesHtml = Array.from({ length: pageCount }, (_, i) => {
      const p = i + 1;
      const src = `${window.location.origin}/api/public/mcq-studio/pdf-mart/${encodeURIComponent(pdfId)}/page/${p}`;
      return `<div class="sheet"><img src="${src}" alt="Page ${p}" /><div class="wm tl">${safeWm}</div><div class="wm br">${safeWm} · Page ${p}/${pageCount}</div></div>`;
    }).join('');
    printWin.document.write(`<!doctype html><html><head><title>${safeTitle} — ELTNOY Technology</title><style>
      *{box-sizing:border-box;margin:0;padding:0;}
      body{background:#fff;font-family:system-ui,-apple-system,sans-serif;}
      .sheet{position:relative;page-break-after:always;display:flex;align-items:center;justify-content:center;width:100%;min-height:98vh;padding:8px;}
      .sheet:last-child{page-break-after:auto;}
      .sheet img{max-width:100%;max-height:96vh;object-fit:contain;}
      .wm{position:absolute;font-size:10px;font-weight:700;color:rgba(15,23,42,0.45);background:rgba(255,255,255,0.72);padding:3px 8px;border-radius:6px;letter-spacing:0.03em;}
      .wm.tl{top:12px;left:12px;}
      .wm.br{bottom:12px;right:12px;}
      @media print{@page{margin:6mm;}}
    </style></head><body>${pagesHtml}</body></html>`);
    printWin.document.close();
    let printed = false;
    const triggerPrint = () => {
      if (printed || printWin.closed) return;
      printed = true;
      printWin.focus();
      printWin.print();
    };
    printWin.addEventListener('load', () => window.setTimeout(triggerPrint, 350));
    window.setTimeout(triggerPrint, 1600);
  };

  const rightPageNum = effectiveSpread === 'double' && currentPage + 1 <= pageCount ? currentPage + 1 : null;
  const visiblePages = rightPageNum ? [currentPage, rightPageNum] : [currentPage];
  const canPrev = currentPage > 1;
  const canNext = currentPage + stepSize <= pageCount;
  const embedUrl = toEmbeddableExternalUrl(fileUrl);

  return (
    <div
      ref={modalRef}
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onContextMenu={(e) => e.preventDefault()}
      className="fixed inset-0 z-50 flex flex-col bg-[#080D1A]/96 text-white select-none backdrop-blur-xs"
    >
      <style>{`
        @keyframes eltnoyFlipNext {
          0% { transform: perspective(2000px) rotateY(-14deg) scale(0.985); opacity: 0.72; }
          100% { transform: perspective(2000px) rotateY(0deg) scale(1); opacity: 1; }
        }
        @keyframes eltnoyFlipPrev {
          0% { transform: perspective(2000px) rotateY(14deg) scale(0.985); opacity: 0.72; }
          100% { transform: perspective(2000px) rotateY(0deg) scale(1); opacity: 1; }
        }
        .eltnoy-flip-next { animation: eltnoyFlipNext 0.34s cubic-bezier(0.22, 1, 0.36, 1); }
        .eltnoy-flip-prev { animation: eltnoyFlipPrev 0.34s cubic-bezier(0.22, 1, 0.36, 1); }
      `}</style>

      {/* Top FlipBuilder-Style Reader Toolbar */}
      <header className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 bg-[#0B1942] px-4 py-2.5 shadow-md">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="inline-flex items-center gap-1 rounded-full bg-purple-500/30 px-2.5 py-0.5 text-[10px] font-black uppercase tracking-wider text-purple-100">
              <BookOpen className="h-3 w-3 text-amber-300" /> ELTNOY Technology · FlipBook
            </span>
            <span className="rounded-full bg-white/12 px-2 py-0.5 text-[10px] font-extrabold text-indigo-100">
              {subject || 'General'}
            </span>
            <span className="rounded-full bg-emerald-400/20 px-2 py-0.5 text-[10px] font-black text-emerald-200">
              {priceInr > 0 ? `₹${priceInr}` : 'FREE'}
            </span>
            {Boolean(sizeBytes) && (
              <span className="hidden sm:inline text-[10px] font-semibold text-slate-300">
                {formatBytes(sizeBytes || 0)}
              </span>
            )}
            {isTeacherPreview && (
              <span className="rounded-full bg-amber-400/20 px-2 py-0.5 text-[10px] font-black text-amber-200">
                Creator Preview
              </span>
            )}
          </div>
          <div className="mt-0.5 flex flex-wrap items-baseline gap-2">
            <h3 className="truncate text-xs font-black sm:text-sm">{title}</h3>
            {authorName && (
              <span className="truncate text-[11px] font-semibold text-indigo-200/85">
                by {authorName}
              </span>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <span
            title="Direct web downloads are disabled on ELTNOY PDF Mart"
            className="hidden md:inline-flex items-center gap-1 rounded-xl border border-emerald-400/25 bg-emerald-400/10 px-2.5 py-1.5 text-[10px] font-extrabold text-emerald-200"
          >
            <ShieldCheck className="h-3.5 w-3.5" /> Download Disabled
          </span>

          {resolvedPrintable ? (
            <button
              type="button"
              onClick={handlePrintFlipbook}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-3 py-1.5 text-xs font-extrabold text-white shadow-xs transition hover:bg-emerald-600 cursor-pointer"
            >
              <Printer className="h-3.5 w-3.5" /> Print
            </button>
          ) : (
            <span
              title="Printing is disabled by the creator for this PDF"
              className="inline-flex items-center gap-1 rounded-xl border border-white/15 bg-white/10 px-2.5 py-1.5 text-[11px] font-extrabold text-slate-300"
            >
              <Lock className="h-3 w-3 text-amber-300" /> Print Locked
            </span>
          )}

          <button
            type="button"
            onClick={() => void toggleFullscreen()}
            title={isFullscreen ? 'Exit Fullscreen' : 'Fullscreen'}
            className="rounded-xl border border-white/15 bg-white/10 p-1.5 text-slate-200 hover:bg-white/20 cursor-pointer"
          >
            {isFullscreen ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
          </button>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close flipbook"
            className="rounded-xl bg-white/10 p-1.5 text-slate-200 hover:bg-rose-500/80 hover:text-white cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </header>

      {/* Top Ad Slot Banner */}
      <div className="flex items-center justify-center border-b border-white/10 bg-slate-900/90 px-3 py-1.5">
        <div className="flex w-full max-w-3xl items-center justify-between gap-3 rounded-xl border border-dashed border-indigo-400/35 bg-gradient-to-r from-indigo-950/80 via-[#1E1B4B]/80 to-purple-950/80 px-4 py-1.5 text-[11px]">
          <div className="flex items-center gap-2 min-w-0">
            <span className="shrink-0 rounded bg-amber-400/20 px-1.5 py-0.5 text-[9px] font-black uppercase tracking-wider text-amber-300">
              Ad
            </span>
            <span className="truncate font-semibold text-indigo-100/90">
              ELTNOY Technology · Top Reader Banner Slot (728×90)
            </span>
          </div>
          <span className="hidden sm:inline shrink-0 text-[10px] font-bold text-indigo-300/80">
            Sponsored Placement
          </span>
        </div>
      </div>

      {notice && (
        <div className="mx-auto mt-2 rounded-full border border-amber-400/40 bg-amber-500/20 px-4 py-1 text-[11px] font-extrabold text-amber-200">
          {notice}
        </div>
      )}

      {/* Centered Realistic 3D Book-Style Flipbook Stage */}
      <main className="relative flex flex-1 flex-col items-center justify-center overflow-auto bg-[radial-gradient(ellipse_at_center,rgba(49,46,129,0.28)_0%,rgba(8,13,26,0.98)_75%)] px-3 py-3 sm:px-6">
        {loadingMeta ? (
          <div className="flex flex-col items-center justify-center gap-3 text-center">
            <div className="h-10 w-10 animate-spin rounded-full border-4 border-indigo-400/30 border-t-indigo-400" />
            <p className="text-xs font-bold text-indigo-100">Opening protected 3D flipbook pages…</p>
          </div>
        ) : hasStoredPdf && pdfId && pageCount > 0 ? (
          <div className="relative flex w-full max-w-6xl items-center justify-center gap-2 sm:gap-4">
            {/* Prev Page Arrow */}
            <button
              type="button"
              disabled={!canPrev}
              onClick={() => {
                setAutoFlip(false);
                handlePrev();
              }}
              aria-label="Previous page"
              className="z-10 grid h-11 w-11 shrink-0 place-items-center rounded-full border border-white/15 bg-white/10 text-white shadow-lg backdrop-blur-xs transition hover:bg-white/25 disabled:opacity-25 cursor-pointer"
            >
              <ChevronLeft className="h-5 w-5" />
            </button>

            {/* Realistic 3D Hardcover Book Frame with Stacked Outer Page Edges */}
            <div
              key={`${currentPage}-${effectiveSpread}`}
              style={{ transform: `scale(${zoom / 100})`, transformOrigin: 'center center' }}
              className={`relative flex items-stretch justify-center rounded-2xl border border-amber-200/15 bg-gradient-to-b from-[#231914] via-[#1A1310] to-[#120D0B] p-2 sm:p-3 shadow-[0_28px_70px_rgba(0,0,0,0.78)] transition-transform duration-200 ${
                flipDir === 'next' ? 'eltnoy-flip-next' : flipDir === 'prev' ? 'eltnoy-flip-prev' : ''
              }`}
            >
              {/* Left stacked page edge */}
              {effectiveSpread === 'double' && (
                <div
                  aria-hidden="true"
                  className="hidden sm:block w-2 shrink-0 rounded-l-md bg-[repeating-linear-gradient(90deg,#e2e8f0_0px,#cbd5e1_1px,#f8fafc_2px)] shadow-inner"
                />
              )}

              <div
                className={`relative grid gap-0 overflow-hidden rounded-lg bg-white shadow-inner ${
                  effectiveSpread === 'double' && rightPageNum ? 'grid-cols-2' : 'grid-cols-1'
                }`}
              >
                {/* Center Book Spine Crease */}
                {effectiveSpread === 'double' && rightPageNum && (
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-y-0 left-1/2 z-30 w-6 -translate-x-1/2 bg-gradient-to-r from-transparent via-slate-900/22 to-transparent"
                  />
                )}

                {visiblePages.map((pNum, idx) => (
                  <div
                    key={pNum}
                    className={`relative flex items-center justify-center bg-white ${
                      effectiveSpread === 'double' && idx === 0 && rightPageNum
                        ? 'border-r border-slate-300/80 shadow-[inset_-16px_0_26px_-14px_rgba(15,23,42,0.32)]'
                        : effectiveSpread === 'double' && idx === 1
                          ? 'shadow-[inset_16px_0_26px_-14px_rgba(15,23,42,0.32)]'
                          : ''
                    }`}
                  >
                    {pageImgError[pNum] ? (
                      <div className="flex h-[54vh] w-[38vw] max-w-[440px] flex-col items-center justify-center p-6 text-center text-slate-500">
                        <FileText className="h-8 w-8 text-slate-300" />
                        <p className="mt-2 text-xs font-bold">Page {pNum} could not be rendered.</p>
                      </div>
                    ) : (
                      <img
                        src={`/api/public/mcq-studio/pdf-mart/${encodeURIComponent(pdfId)}/page/${pNum}`}
                        alt={`${title} — Page ${pNum}`}
                        draggable={false}
                        onError={() => setPageImgError((prev) => ({ ...prev, [pNum]: true }))}
                        className="pointer-events-none block max-h-[58vh] w-auto max-w-[82vw] sm:max-w-[43vw] object-contain select-none"
                      />
                    )}

                    {/* Transparent anti-drag / anti-save shield */}
                    <div
                      className="absolute inset-0 z-10"
                      onContextMenu={(e) => e.preventDefault()}
                      onDragStart={(e) => e.preventDefault()}
                    />

                    {/* Top-Left Corner Watermark */}
                    <div className="pointer-events-none absolute left-2 top-2 z-20 rounded-md bg-slate-900/55 px-2 py-0.5 text-[9px] font-extrabold tracking-wide text-white/90 backdrop-blur-[1px]">
                      {watermarkText}
                    </div>

                    {/* Bottom-Right Corner Watermark + Page Number */}
                    <div className="pointer-events-none absolute bottom-2 right-2 z-20 rounded-md bg-slate-900/55 px-2 py-0.5 text-[9px] font-extrabold tracking-wide text-white/90 backdrop-blur-[1px]">
                      {watermarkText} · p.{pNum}
                    </div>
                  </div>
                ))}
              </div>

              {/* Right stacked page edge */}
              {effectiveSpread === 'double' && (
                <div
                  aria-hidden="true"
                  className="hidden sm:block w-2 shrink-0 rounded-r-md bg-[repeating-linear-gradient(90deg,#f8fafc_0px,#cbd5e1_1px,#e2e8f0_2px)] shadow-inner"
                />
              )}
            </div>

            {/* Next Page Arrow */}
            <button
              type="button"
              disabled={!canNext}
              onClick={() => {
                setAutoFlip(false);
                handleNext();
              }}
              aria-label="Next page"
              className="z-10 grid h-11 w-11 shrink-0 place-items-center rounded-full border border-white/15 bg-white/10 text-white shadow-lg backdrop-blur-xs transition hover:bg-white/25 disabled:opacity-25 cursor-pointer"
            >
              <ChevronRight className="h-5 w-5" />
            </button>
          </div>
        ) : (
          /* Protected Centered Fallback Frame for External PDF / Drive Links */
          <div className="relative flex h-[60vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-white/15 bg-white shadow-2xl">
            <iframe
              src={embedUrl}
              title={title}
              sandbox="allow-scripts allow-same-origin"
              className="h-full w-full border-0"
            />
            <div className="pointer-events-none absolute left-3 top-3 z-20 rounded-md bg-slate-900/65 px-2.5 py-1 text-[10px] font-extrabold text-white/95">
              {watermarkText}
            </div>
            <div className="pointer-events-none absolute bottom-3 right-3 z-20 rounded-md bg-slate-900/65 px-2.5 py-1 text-[10px] font-extrabold text-white/95">
              {watermarkText} · Protected View
            </div>
          </div>
        )}

        {description && (
          <p className="mt-2 max-w-2xl truncate text-center text-[11px] text-slate-300/90">
            {description}
          </p>
        )}
      </main>

      {/* Bottom FlipBuilder-Style Controls Bar (First/Prev/Jump/Scrubber/Next/Last/Auto-Flip/Zoom/Spread) */}
      {hasStoredPdf && pageCount > 0 && (
        <div className="flex flex-col gap-2 border-t border-white/10 bg-[#0B1942]/95 px-4 py-2 text-xs">
          {/* Interactive Page Scrubber */}
          {pageCount > 1 && (
            <div className="mx-auto flex w-full max-w-2xl items-center gap-3">
              <span className="text-[10px] font-bold text-indigo-200/80">1</span>
              <input
                type="range"
                min={1}
                max={pageCount}
                value={currentPage}
                onChange={(e) => {
                  setAutoFlip(false);
                  goToPage(Number(e.target.value));
                }}
                aria-label="Flipbook page scrubber"
                className="h-1.5 flex-1 cursor-pointer accent-purple-400"
              />
              <span className="text-[10px] font-bold text-indigo-200/80">{pageCount}</span>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-center gap-2.5">
            <div className="flex items-center gap-1">
              <button
                type="button"
                disabled={!canPrev}
                onClick={handleFirst}
                title="First page"
                className="rounded-lg bg-white/10 p-1.5 hover:bg-white/20 disabled:opacity-35 cursor-pointer"
              >
                <ChevronsLeft className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                disabled={!canPrev}
                onClick={() => {
                  setAutoFlip(false);
                  handlePrev();
                }}
                className="inline-flex items-center gap-1 rounded-lg bg-white/10 px-2.5 py-1 text-[11px] font-extrabold hover:bg-white/20 disabled:opacity-35 cursor-pointer"
              >
                <ChevronLeft className="h-3.5 w-3.5" /> Prev
              </button>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  setAutoFlip(false);
                  const parsed = parseInt(pageInput, 10);
                  if (Number.isFinite(parsed)) goToPage(parsed);
                }}
                className="flex items-center gap-1.5 rounded-lg bg-white/10 px-2.5 py-1"
              >
                <span className="text-[11px] text-slate-300">Page</span>
                <input
                  type="number"
                  min={1}
                  max={pageCount}
                  value={pageInput}
                  onChange={(e) => setPageInput(e.target.value)}
                  onBlur={() => {
                    const parsed = parseInt(pageInput, 10);
                    if (Number.isFinite(parsed)) goToPage(parsed);
                    else setPageInput(String(currentPage));
                  }}
                  className="w-11 rounded bg-slate-900/80 px-1.5 py-0.5 text-center text-[11px] font-black text-white focus:outline-none"
                />
                <span className="text-[11px] text-slate-300">
                  {rightPageNum ? `–${rightPageNum}` : ''} / {pageCount}
                </span>
              </form>
              <button
                type="button"
                disabled={!canNext}
                onClick={() => {
                  setAutoFlip(false);
                  handleNext();
                }}
                className="inline-flex items-center gap-1 rounded-lg bg-white/10 px-2.5 py-1 text-[11px] font-extrabold hover:bg-white/20 disabled:opacity-35 cursor-pointer"
              >
                Next <ChevronRight className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                disabled={!canNext}
                onClick={handleLast}
                title="Last page"
                className="rounded-lg bg-white/10 p-1.5 hover:bg-white/20 disabled:opacity-35 cursor-pointer"
              >
                <ChevronsRight className="h-3.5 w-3.5" />
              </button>
            </div>

            {pageCount > 1 && (
              <button
                type="button"
                onClick={() => setAutoFlip((v) => !v)}
                className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-extrabold transition cursor-pointer ${
                  autoFlip
                    ? 'border-amber-400/50 bg-amber-400/20 text-amber-200'
                    : 'border-white/15 bg-white/10 text-indigo-100 hover:bg-white/20'
                }`}
              >
                {autoFlip ? <Pause className="h-3 w-3" /> : <Play className="h-3 w-3" />}
                {autoFlip ? 'Auto-Flip On' : 'Auto-Flip'}
              </button>
            )}

            <div className="flex items-center gap-1 rounded-lg bg-white/10 p-0.5">
              <button
                type="button"
                onClick={() => setZoom((z) => Math.max(75, z - 15))}
                title="Zoom out"
                className="rounded-md p-1 hover:bg-white/15 cursor-pointer"
              >
                <ZoomOut className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setZoom(100)}
                className="px-1.5 text-[11px] font-extrabold text-indigo-100 cursor-pointer"
              >
                {zoom}%
              </button>
              <button
                type="button"
                onClick={() => setZoom((z) => Math.min(175, z + 15))}
                title="Zoom in"
                className="rounded-md p-1 hover:bg-white/15 cursor-pointer"
              >
                <ZoomIn className="h-3.5 w-3.5" />
              </button>
            </div>

            {!isMobile && pageCount > 1 && (
              <button
                type="button"
                onClick={() => {
                  setSpreadMode((m) => {
                    const next = m === 'double' ? 'single' : 'double';
                    if (next === 'double' && currentPage % 2 === 0 && currentPage > 1) {
                      setCurrentPage(currentPage - 1);
                      setPageInput(String(currentPage - 1));
                    }
                    return next;
                  });
                }}
                className="rounded-lg border border-white/15 bg-white/10 px-2.5 py-1 text-[11px] font-extrabold text-indigo-100 hover:bg-white/20 cursor-pointer"
              >
                {effectiveSpread === 'double' ? '2-Page Book' : '1-Page View'}
              </button>
            )}
          </div>
        </div>
      )}

      {/* Bottom Ad Slot Banner */}
      <footer className="flex items-center justify-center border-t border-white/10 bg-slate-900/95 px-3 py-1.5">
        <div className="flex w-full max-w-3xl items-center justify-between gap-3 rounded-xl border border-dashed border-purple-400/35 bg-gradient-to-r from-purple-950/80 via-[#1E1B4B]/80 to-slate-900/80 px-4 py-1.5 text-[11px]">
          <div className="flex items-center gap-2 min-w-0">
            <span className="shrink-0 rounded bg-amber-400/20 px-1.5 py-0.5 text-[9px] font-black uppercase tracking-wider text-amber-300">
              Ad
            </span>
            <span className="truncate font-semibold text-purple-100/90">
              ELTNOY Technology · Bottom Reader Banner Slot (728×90)
            </span>
          </div>
          <span className="hidden sm:inline shrink-0 text-[10px] font-bold text-purple-300/80">
            Protected Flipbook
          </span>
        </div>
      </footer>
    </div>
  );
};

/* ============================================================================
 * 1. TEACHER STUDIO — PDF MART WORKSPACE
 * ========================================================================== */
export interface PdfMartExtraPayload {
  authorName?: string;
  coverImageUrl?: string;
  batchName?: string;
  isActive?: boolean;
}

export interface PdfMartTeacherWorkspaceProps {
  items: McqPdfMartItem[];
  academyName?: string;
  academyBannerUrl?: string;
  martBusy: boolean;
  martMode: 'upload' | 'link';
  setMartMode: (mode: 'upload' | 'link') => void;
  martTitle: string;
  setMartTitle: (v: string) => void;
  martSubject: string;
  setMartSubject: (v: string) => void;
  martDesc: string;
  setMartDesc: (v: string) => void;
  martUrl: string;
  setMartUrl: (v: string) => void;
  martPriceInr: string;
  setMartPriceInr: (v: string) => void;
  martPrintable: boolean;
  setMartPrintable: (v: boolean) => void;
  martSelectedFile: File | null;
  setMartSelectedFile: (file: File | null) => void;
  martUploadStatus: string;
  onUploadPdf: (extra?: PdfMartExtraPayload) => Promise<boolean>;
  onCreateLink: (extra?: PdfMartExtraPayload) => Promise<boolean>;
  onUpdateItem: (
    itemId: string,
    payload: {
      title?: string;
      subject?: string;
      description?: string;
      fileUrl?: string;
      priceInr?: number;
      isActive?: boolean;
      isPrintable?: boolean;
      authorName?: string;
      coverImageUrl?: string;
      batchName?: string;
    },
  ) => Promise<boolean>;
  onDeleteItem: (itemId: string) => Promise<void>;
  onNotify: (type: 'ok' | 'err', msg: string) => void;
}

export const PdfMartTeacherWorkspace: React.FC<PdfMartTeacherWorkspaceProps> = ({
  items,
  academyName,
  academyBannerUrl,
  martBusy,
  martMode,
  setMartMode,
  martTitle,
  setMartTitle,
  martSubject,
  setMartSubject,
  martDesc,
  setMartDesc,
  martUrl,
  setMartUrl,
  martPriceInr,
  setMartPriceInr,
  martPrintable,
  setMartPrintable,
  martSelectedFile,
  setMartSelectedFile,
  martUploadStatus,
  onUploadPdf,
  onCreateLink,
  onUpdateItem,
  onDeleteItem,
  onNotify,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [subjectFilter, setSubjectFilter] = useState('ALL');
  const [batchFilter, setBatchFilter] = useState('ALL');
  const [priceFilter, setPriceFilter] = useState<'all' | 'free' | 'paid'>('all');
  const [sortBy, setSortBy] = useState<'newest' | 'price-asc' | 'price-desc' | 'title'>('newest');
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [previewStorefront, setPreviewStorefront] = useState(false);

  const [addModalOpen, setAddModalOpen] = useState(false);
  const [addAuthorName, setAddAuthorName] = useState('');
  const [addBatchName, setAddBatchName] = useState('');
  const [addCoverImageUrl, setAddCoverImageUrl] = useState('');
  const [addIsActive, setAddIsActive] = useState(true);

  const [dragActive, setDragActive] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [previewItem, setPreviewItem] = useState<McqPdfMartItem | null>(null);

  const [editingItem, setEditingItem] = useState<McqPdfMartItem | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editAuthorName, setEditAuthorName] = useState('');
  const [editBatchName, setEditBatchName] = useState('');
  const [editCoverImageUrl, setEditCoverImageUrl] = useState('');
  const [editSubject, setEditSubject] = useState('');
  const [editDesc, setEditDesc] = useState('');
  const [editPriceInr, setEditPriceInr] = useState('0');
  const [editFileUrl, setEditFileUrl] = useState('');
  const [editActive, setEditActive] = useState(true);
  const [editPrintable, setEditPrintable] = useState(false);

  const subjects = useMemo(
    () => Array.from(new Set(items.map((i) => i.subject || 'General').filter(Boolean))),
    [items],
  );

  const batches = useMemo(
    () => Array.from(new Set(items.map((i) => (i.batchName || '').trim()).filter(Boolean))),
    [items],
  );

  const stats = useMemo(() => {
    let freeCount = 0;
    let paidCount = 0;
    let activeCount = 0;
    let totalSavedBytes = 0;
    for (const it of items) {
      if (it.defaultPricePaise > 0) paidCount += 1;
      else freeCount += 1;
      if (it.isActive !== false) activeCount += 1;
      if (it.originalSizeBytes && it.compressedSizeBytes && it.originalSizeBytes > it.compressedSizeBytes) {
        totalSavedBytes += it.originalSizeBytes - it.compressedSizeBytes;
      }
    }
    return { freeCount, paidCount, activeCount, totalSavedBytes };
  }, [items]);

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = items.filter((it) => {
      if (subjectFilter !== 'ALL' && (it.subject || 'General') !== subjectFilter) return false;
      if (batchFilter !== 'ALL' && (it.batchName || '').trim() !== batchFilter) return false;
      if (priceFilter === 'free' && it.defaultPricePaise > 0) return false;
      if (priceFilter === 'paid' && it.defaultPricePaise <= 0) return false;
      if (!q) return true;
      return (
        it.title.toLowerCase().includes(q) ||
        (it.authorName || '').toLowerCase().includes(q) ||
        (it.batchName || '').toLowerCase().includes(q) ||
        (it.subject || '').toLowerCase().includes(q) ||
        (it.description || '').toLowerCase().includes(q)
      );
    });

    const sorted = [...list];
    if (sortBy === 'price-asc') {
      sorted.sort((a, b) => a.defaultPricePaise - b.defaultPricePaise);
    } else if (sortBy === 'price-desc') {
      sorted.sort((a, b) => b.defaultPricePaise - a.defaultPricePaise);
    } else if (sortBy === 'title') {
      sorted.sort((a, b) => a.title.localeCompare(b.title));
    } else {
      sorted.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    }
    return sorted;
  }, [items, searchQuery, subjectFilter, batchFilter, priceFilter, sortBy]);

  const handlePickCoverImage = async (
    file: File | null,
    setter: (dataUrl: string) => void,
  ) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      onNotify('err', 'Please select a valid image file (PNG, JPG, WebP).');
      return;
    }
    if (file.size > 4 * 1024 * 1024) {
      onNotify('err', 'Cover image must be under 4 MB.');
      return;
    }
    try {
      const dataUrl = await readImageFileAsDataUrl(file);
      setter(dataUrl);
    } catch {
      onNotify('err', 'Could not read cover image file.');
    }
  };

  const openEditModal = (item: McqPdfMartItem) => {
    setEditingItem(item);
    setEditTitle(item.title);
    setEditAuthorName(item.authorName || '');
    setEditBatchName(item.batchName || '');
    setEditCoverImageUrl(item.coverImageUrl || '');
    setEditSubject(item.subject || 'General');
    setEditDesc(item.description || '');
    setEditPriceInr(String(Math.round(item.defaultPricePaise) / 100));
    setEditFileUrl(item.fileUrl);
    setEditActive(item.isActive !== false);
    setEditPrintable(Boolean(item.isPrintable));
  };

  const handleSaveEdit = async () => {
    if (!editingItem) return;
    if (!editTitle.trim()) {
      onNotify('err', 'PDF title cannot be empty.');
      return;
    }
    const ok = await onUpdateItem(editingItem.id, {
      title: editTitle.trim(),
      authorName: editAuthorName.trim(),
      batchName: editBatchName.trim(),
      coverImageUrl: editCoverImageUrl,
      subject: editSubject.trim() || 'General',
      description: editDesc.trim(),
      priceInr: Math.max(0, Number(editPriceInr) || 0),
      fileUrl: editingItem.storageKey ? undefined : editFileUrl.trim() || editingItem.fileUrl,
      isActive: editActive,
      isPrintable: editPrintable,
    });
    if (ok) setEditingItem(null);
  };

  const handleCopyLink = async (item: McqPdfMartItem) => {
    const abs = toAbsoluteUrl(item.fileUrl);
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(abs);
      } else {
        const ta = document.createElement('textarea');
        ta.value = abs;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
      }
      setCopiedId(item.id);
      onNotify('ok', `Copied link for "${item.title}"!`);
      window.setTimeout(() => setCopiedId((cur) => (cur === item.id ? null : cur)), 2000);
    } catch {
      onNotify('err', 'Could not copy PDF link to clipboard.');
    }
  };

  const handleDropFile = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);
    const file = e.dataTransfer.files?.[0];
    if (!file) return;
    if (!file.name.toLowerCase().endsWith('.pdf') && file.type !== 'application/pdf') {
      onNotify('err', 'Please drop a valid .pdf file.');
      return;
    }
    setMartSelectedFile(file);
    if (!martTitle.trim()) {
      setMartTitle(file.name.replace(/\.pdf$/i, '').replace(/[_-]+/g, ' '));
    }
  };

  const handleSubmitAdd = async () => {
    const extra: PdfMartExtraPayload = {
      authorName: addAuthorName.trim() || undefined,
      batchName: addBatchName.trim() || undefined,
      coverImageUrl: addCoverImageUrl || undefined,
      isActive: addIsActive,
    };
    const ok = martMode === 'upload' ? await onUploadPdf(extra) : await onCreateLink(extra);
    if (ok) {
      setAddAuthorName('');
      setAddBatchName('');
      setAddCoverImageUrl('');
      setAddIsActive(true);
      setAddModalOpen(false);
    }
  };

  const priceNum = Math.max(0, Number(martPriceInr) || 0);
  const feeNum = Math.round(priceNum * (MCQ_PLATFORM_COMMISSION_PERCENT / 100) * 100) / 100;
  const teacherShareNum = Math.round((priceNum - feeNum) * 100) / 100;

  if (previewStorefront) {
    return (
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-indigo-200 bg-indigo-50/90 px-4 py-3">
          <div className="flex items-center gap-2.5">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#0B1942] px-3 py-1 text-[10px] font-black uppercase tracking-wider text-white">
              <Eye className="h-3 w-3 text-emerald-300" /> Student 3D Bookshelf Preview
            </span>
            <p className="text-xs font-semibold text-slate-700">
              Only Published (Live) books appear to students on the 3D Bookshelf.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setPreviewStorefront(false)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#0B1942] px-4 py-2 text-xs font-black text-white shadow-xs hover:bg-[#1A2D66] cursor-pointer"
          >
            <ChevronLeft className="h-3.5 w-3.5" /> Back to Teacher Studio
          </button>
        </div>

        <PdfMartStudentStorefront
          channelName={academyName || 'ELTNOY Academy'}
          academyBannerUrl={academyBannerUrl}
          pdfMartItems={items}
          sessionNotes={[]}
        />
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Storefront Hero Header */}
      <div className="relative overflow-hidden rounded-3xl border border-slate-200 bg-gradient-to-r from-[#0B1942] via-[#1E1B4B] to-[#3B1764] p-6 text-white shadow-sm">
        <div className="pointer-events-none absolute -right-12 -top-12 h-48 w-48 rounded-full bg-purple-400/20 blur-3xl" />
        <div className="relative flex flex-wrap items-center justify-between gap-4">
          <div className="max-w-xl">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-0.5 text-[10px] font-black uppercase tracking-wider text-purple-100">
              <Sparkles className="h-3 w-3 text-emerald-300" /> Digital Books &amp; 3D PDF Storefront
            </span>
            <h1 className="mt-2 text-2xl font-black tracking-tight">PDF Mart Library</h1>
            <p className="mt-1 text-xs leading-relaxed text-indigo-100/90">
              Upload books with custom covers, Author Name &amp; PDF Batches. Students browse your 3D Bookshelf and read inside the protected FlipBook Viewer (90% creator payout).
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setPreviewStorefront(true)}
              className="inline-flex items-center gap-2 rounded-2xl border border-white/25 bg-white/10 px-4 py-3 text-xs font-black text-white backdrop-blur-xs transition hover:bg-white/20 cursor-pointer"
            >
              <BookOpen className="h-4 w-4 text-amber-300" /> Preview 3D Bookshelf
            </button>
            <button
              type="button"
              onClick={() => setAddModalOpen(true)}
              className="inline-flex items-center gap-2 rounded-2xl bg-white px-5 py-3 text-xs font-black text-[#0B1942] shadow-md transition hover:bg-purple-50 cursor-pointer"
            >
              <Plus className="h-4 w-4 text-[#6D28D9]" /> Add PDF Material
            </button>
          </div>
        </div>

        {/* 4 Clean KPI Cards */}
        <div className="relative mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-2xl border border-white/15 bg-white/10 px-4 py-3 backdrop-blur-xs">
            <p className="text-[10px] font-bold uppercase tracking-wider text-indigo-200">Total Books</p>
            <p className="mt-1 text-xl font-black">{items.length}</p>
            <p className="text-[10px] text-emerald-200">{stats.activeCount} published live</p>
          </div>
          <div className="rounded-2xl border border-white/15 bg-white/10 px-4 py-3 backdrop-blur-xs">
            <p className="text-[10px] font-bold uppercase tracking-wider text-indigo-200">Catalog Split</p>
            <p className="mt-1 text-xl font-black">
              {stats.freeCount} <span className="text-xs font-bold text-indigo-200">Free</span> · {stats.paidCount}{' '}
              <span className="text-xs font-bold text-indigo-200">Paid</span>
            </p>
            <p className="text-[10px] text-indigo-200">{batches.length} PDF batches / shelves</p>
          </div>
          <div className="rounded-2xl border border-white/15 bg-white/10 px-4 py-3 backdrop-blur-xs">
            <p className="text-[10px] font-bold uppercase tracking-wider text-indigo-200">Space Saved</p>
            <p className="mt-1 text-xl font-black text-emerald-300">
              {stats.totalSavedBytes > 0 ? formatBytes(stats.totalSavedBytes) : 'Auto'}
            </p>
            <p className="text-[10px] text-indigo-200">Server PDF compression</p>
          </div>
          <div className="rounded-2xl border border-white/15 bg-white/10 px-4 py-3 backdrop-blur-xs">
            <p className="text-[10px] font-bold uppercase tracking-wider text-indigo-200">Creator Payout</p>
            <p className="mt-1 text-xl font-black text-amber-300">{100 - MCQ_PLATFORM_COMMISSION_PERCENT}%</p>
            <p className="text-[10px] text-indigo-200">{MCQ_PLATFORM_COMMISSION_PERCENT}% ELTNOY platform fee</p>
          </div>
        </div>
      </div>

      {/* Filter, Search & View Toolbar */}
      <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-3.5 shadow-2xs">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          {/* Search */}
          <div className="relative min-w-[220px] flex-1 max-w-md">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search books by title, author, batch, or subject..."
              className="w-full rounded-xl border border-slate-200 bg-slate-50/70 py-2 pl-9 pr-3 text-xs font-medium text-slate-800 placeholder:text-slate-400 focus:border-[#6D28D9] focus:bg-white focus:outline-none"
            />
          </div>

          {/* Right Controls: Price Segmented + Sort + Grid/List */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-xl bg-slate-100 p-1">
              {(['all', 'free', 'paid'] as const).map((pf) => (
                <button
                  key={pf}
                  type="button"
                  onClick={() => setPriceFilter(pf)}
                  className={`rounded-lg px-3 py-1 text-[11px] font-extrabold capitalize transition cursor-pointer ${
                    priceFilter === pf
                      ? 'bg-white text-[#0B1942] shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {pf}
                </button>
              ))}
            </div>

            <div className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5">
              <ArrowUpDown className="h-3.5 w-3.5 text-slate-400" />
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
                className="bg-transparent text-[11px] font-bold text-slate-700 focus:outline-none cursor-pointer"
              >
                <option value="newest">Newest First</option>
                <option value="price-asc">Price: Low to High</option>
                <option value="price-desc">Price: High to Low</option>
                <option value="title">Title: A–Z</option>
              </select>
            </div>

            <div className="inline-flex rounded-xl border border-slate-200 bg-slate-50 p-0.5">
              <button
                type="button"
                onClick={() => setViewMode('grid')}
                title="Grid view"
                className={`rounded-lg p-1.5 cursor-pointer ${
                  viewMode === 'grid' ? 'bg-white text-[#6D28D9] shadow-2xs' : 'text-slate-400 hover:text-slate-700'
                }`}
              >
                <LayoutGrid className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setViewMode('list')}
                title="List view"
                className={`rounded-lg p-1.5 cursor-pointer ${
                  viewMode === 'list' ? 'bg-white text-[#6D28D9] shadow-2xs' : 'text-slate-400 hover:text-slate-700'
                }`}
              >
                <List className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </div>

        {/* Batch & Subject Pills */}
        {(batches.length > 0 || subjects.length > 0) && (
          <div className="flex flex-wrap items-center gap-1.5 border-t border-slate-100 pt-2.5">
            {batches.length > 0 && (
              <>
                <button
                  type="button"
                  onClick={() => setBatchFilter('ALL')}
                  className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-[11px] font-extrabold transition cursor-pointer ${
                    batchFilter === 'ALL'
                      ? 'bg-amber-600 text-white'
                      : 'bg-amber-50 text-amber-800 hover:bg-amber-100'
                  }`}
                >
                  <Folder className="h-3 w-3" /> All Batches
                </button>
                {batches.map((b) => (
                  <button
                    key={b}
                    type="button"
                    onClick={() => setBatchFilter(b)}
                    className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-[11px] font-extrabold transition cursor-pointer ${
                      batchFilter === b
                        ? 'bg-amber-600 text-white'
                        : 'bg-amber-50 text-amber-800 hover:bg-amber-100'
                    }`}
                  >
                    <Folder className="h-3 w-3" /> {b}
                  </button>
                ))}
                <span className="mx-1 h-4 w-px bg-slate-200" />
              </>
            )}

            <button
              type="button"
              onClick={() => setSubjectFilter('ALL')}
              className={`rounded-full px-3 py-1 text-[11px] font-extrabold transition cursor-pointer ${
                subjectFilter === 'ALL'
                  ? 'bg-[#0B1942] text-white'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              All Subjects ({items.length})
            </button>
            {subjects.map((subj) => (
              <button
                key={subj}
                type="button"
                onClick={() => setSubjectFilter(subj)}
                className={`rounded-full px-3 py-1 text-[11px] font-extrabold transition cursor-pointer ${
                  subjectFilter === subj
                    ? 'bg-[#6D28D9] text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {subj}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Empty State vs Library Grid / List */}
      {items.length === 0 ? (
        <div className="rounded-3xl border-2 border-dashed border-slate-200 bg-white p-12 text-center">
          <div className="mx-auto grid h-16 w-16 place-items-center rounded-2xl bg-purple-50 text-[#6D28D9]">
            <ShoppingBag className="h-8 w-8" />
          </div>
          <h2 className="mt-4 text-base font-black text-[#0B1942]">Launch Your 3D PDF Mart</h2>
          <p className="mx-auto mt-1.5 max-w-md text-xs leading-relaxed text-slate-500">
            Upload your coaching books, formula sheets, or solved PYQ PDFs (up to 150 MB) with custom cover images, author name, and batch folders.
          </p>
          <button
            type="button"
            onClick={() => setAddModalOpen(true)}
            className="mt-5 inline-flex items-center gap-2 rounded-2xl bg-[#6D28D9] px-5 py-2.5 text-xs font-extrabold text-white shadow-sm hover:bg-[#5B21B6] cursor-pointer"
          >
            <Upload className="h-4 w-4" /> Upload Your First PDF Book
          </button>
        </div>
      ) : filteredItems.length === 0 ? (
        <div className="rounded-3xl border border-slate-200 bg-white p-10 text-center">
          <p className="text-sm font-black text-[#0B1942]">No matching PDFs found</p>
          <p className="mt-1 text-xs text-slate-500">Try clearing your search or changing the batch/subject/price filter.</p>
          <button
            type="button"
            onClick={() => {
              setSearchQuery('');
              setSubjectFilter('ALL');
              setBatchFilter('ALL');
              setPriceFilter('all');
            }}
            className="mt-3 rounded-xl bg-slate-100 px-3.5 py-1.5 text-xs font-extrabold text-slate-700 hover:bg-slate-200 cursor-pointer"
          >
            Reset Filters
          </button>
        </div>
      ) : viewMode === 'grid' ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {filteredItems.map((item) => {
            const theme = getSubjectTheme(item.subject);
            const priceInr = Math.round(item.defaultPricePaise) / 100;
            const commissionPct = item.platformCommissionPercent || MCQ_PLATFORM_COMMISSION_PERCENT;
            const teacherShare = Math.round(priceInr * ((100 - commissionPct) / 100) * 100) / 100;
            const hasCompressed = Boolean(item.originalSizeBytes && item.compressedSizeBytes);
            const isActive = item.isActive !== false;

            return (
              <article
                key={item.id}
                className={`group flex flex-col overflow-hidden rounded-2xl border bg-white shadow-2xs transition hover:-translate-y-0.5 hover:shadow-md ${
                  isActive ? 'border-slate-200' : 'border-slate-200/80 opacity-80'
                }`}
              >
                {/* Visual Book Cover Header (Custom Cover Image or Gradient Hardcover) */}
                <div
                  className={`relative overflow-hidden bg-gradient-to-br ${theme.gradient} p-4 text-white`}
                  style={
                    item.coverImageUrl
                      ? {
                          backgroundImage: `linear-gradient(180deg, rgba(11,25,66,0.52) 0%, rgba(11,25,66,0.88) 100%), url(${item.coverImageUrl})`,
                          backgroundSize: 'cover',
                          backgroundPosition: 'center',
                        }
                      : undefined
                  }
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="inline-flex items-center gap-1 rounded-lg bg-white/15 px-2 py-0.5 text-[10px] font-black uppercase tracking-wider backdrop-blur-xs">
                        <FileText className="h-3 w-3" /> {item.subject || 'General'}
                      </span>
                      {item.batchName && (
                        <span className="inline-flex items-center gap-1 rounded-lg bg-amber-400/25 px-2 py-0.5 text-[10px] font-black text-amber-100 backdrop-blur-xs">
                          <Folder className="h-3 w-3" /> {item.batchName}
                        </span>
                      )}
                    </div>
                    <button
                      type="button"
                      disabled={martBusy}
                      onClick={() => void onUpdateItem(item.id, { isActive: !isActive })}
                      title={isActive ? 'Published on 3D Bookshelf — click to switch to Draft' : 'Draft (Hidden) — click to Publish'}
                      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-black backdrop-blur-xs transition cursor-pointer ${
                        isActive
                          ? 'bg-emerald-400/25 text-emerald-100 hover:bg-emerald-400/35'
                          : 'bg-slate-950/60 text-slate-200 hover:bg-slate-950/80'
                      }`}
                    >
                      {isActive ? <Eye className="h-3 w-3" /> : <EyeOff className="h-3 w-3" />}
                      {isActive ? 'Published' : 'Draft'}
                    </button>
                  </div>

                  <div className="mt-5 flex items-end justify-between gap-2">
                    <div className="min-w-0">
                      {item.authorName ? (
                        <p className="inline-flex items-center gap-1 text-[10.5px] font-bold text-indigo-100/95">
                          <User className="h-3 w-3 text-amber-300" /> {item.authorName}
                        </p>
                      ) : (
                        <p className={`text-[10px] font-bold uppercase tracking-wider ${theme.accent}`}>
                          PDF Study Book
                        </p>
                      )}
                      <h3 className="mt-0.5 line-clamp-2 text-sm font-black leading-snug text-white">
                        {item.title}
                      </h3>
                    </div>
                    <span className="shrink-0 rounded-xl bg-white/95 px-2.5 py-1 text-xs font-black text-[#0B1942] shadow-xs">
                      {priceInr > 0 ? `₹${priceInr}` : 'FREE'}
                    </span>
                  </div>
                </div>

                {/* Card Body */}
                <div className="flex flex-1 flex-col justify-between p-4">
                  <div className="space-y-2.5">
                    {item.description ? (
                      <p className="line-clamp-2 text-xs leading-relaxed text-slate-600">
                        {item.description}
                      </p>
                    ) : (
                      <p className="text-[11px] italic text-slate-400">No description added yet.</p>
                    )}

                    <div className="flex flex-wrap items-center gap-2 text-[10.5px]">
                      {hasCompressed && (
                        <span className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2 py-0.5 font-bold text-emerald-800">
                          <HardDrive className="h-3 w-3" />
                          {formatBytes(item.compressedSizeBytes || 0)}
                          {(item.compressionRatioPercent || 0) > 0 && ` (-${item.compressionRatioPercent}%)`}
                        </span>
                      )}
                      {priceInr > 0 && (
                        <span className="inline-flex items-center gap-1 rounded-lg border border-purple-200 bg-purple-50 px-2 py-0.5 font-bold text-[#5B21B6]">
                          <IndianRupee className="h-3 w-3" /> Earn ₹{teacherShare} ({100 - commissionPct}%)
                        </span>
                      )}
                      {item.createdAt && (
                        <span className="text-slate-400 font-semibold">{formatDateShort(item.createdAt)}</span>
                      )}
                      <button
                        type="button"
                        disabled={martBusy}
                        onClick={() => void onUpdateItem(item.id, { isPrintable: !item.isPrintable })}
                        title={
                          item.isPrintable
                            ? 'Students can print this PDF — click to lock printing'
                            : 'Printing is locked for students — click to allow printing'
                        }
                        className={`inline-flex items-center gap-1 rounded-lg border px-2 py-0.5 font-bold transition cursor-pointer ${
                          item.isPrintable
                            ? 'border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                            : 'border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100'
                        }`}
                      >
                        {item.isPrintable ? <Printer className="h-3 w-3" /> : <Lock className="h-3 w-3" />}
                        {item.isPrintable ? 'Print Allowed' : 'Print Locked'}
                      </button>
                    </div>
                  </div>

                  {/* Card Actions */}
                  <div className="mt-4 flex items-center justify-between gap-1.5 border-t border-slate-100 pt-3">
                    <button
                      type="button"
                      onClick={() => setPreviewItem(item)}
                      className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#0B1942] px-3 py-2 text-[11px] font-extrabold text-white transition hover:bg-[#1A2D66] cursor-pointer"
                    >
                      <BookOpen className="h-3.5 w-3.5" /> FlipBook
                    </button>
                    <button
                      type="button"
                      onClick={() => openEditModal(item)}
                      title="Edit PDF details"
                      className="inline-flex items-center justify-center rounded-xl border border-slate-200 bg-white p-2 text-slate-600 hover:border-purple-300 hover:text-[#6D28D9] cursor-pointer"
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleCopyLink(item)}
                      title="Copy direct PDF link"
                      className="inline-flex items-center justify-center rounded-xl border border-slate-200 bg-white p-2 text-slate-600 hover:border-emerald-300 hover:text-emerald-700 cursor-pointer"
                    >
                      {copiedId === item.id ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
                    </button>
                    <button
                      type="button"
                      disabled={martBusy}
                      onClick={() => {
                        if (window.confirm(`Delete "${item.title}" from PDF Mart?`)) {
                          void onDeleteItem(item.id);
                        }
                      }}
                      title="Delete PDF"
                      className="inline-flex items-center justify-center rounded-xl border border-slate-200 bg-white p-2 text-rose-500 hover:border-rose-200 hover:bg-rose-50 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      ) : (
        /* Clean Table / List View */
        <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-2xs">
          <table className="w-full min-w-[740px] text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 text-[10.5px] font-black uppercase tracking-wider text-slate-500">
              <tr>
                <th className="px-4 py-3">Book / Author</th>
                <th className="px-4 py-3">Batch / Subject</th>
                <th className="px-4 py-3">Size</th>
                <th className="px-4 py-3">Price / Share</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredItems.map((item) => {
                const theme = getSubjectTheme(item.subject);
                const priceInr = Math.round(item.defaultPricePaise) / 100;
                const commissionPct = item.platformCommissionPercent || MCQ_PLATFORM_COMMISSION_PERCENT;
                const teacherShare = Math.round(priceInr * ((100 - commissionPct) / 100) * 100) / 100;
                const isActive = item.isActive !== false;
                return (
                  <tr key={item.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-3">
                        {item.coverImageUrl ? (
                          <img
                            src={item.coverImageUrl}
                            alt={item.title}
                            className="h-11 w-9 shrink-0 rounded-lg object-cover ring-1 ring-slate-200"
                          />
                        ) : (
                          <div className={`grid h-11 w-9 shrink-0 place-items-center rounded-lg bg-gradient-to-br ${theme.gradient} text-white`}>
                            <FileText className="h-4 w-4" />
                          </div>
                        )}
                        <div className="min-w-0">
                          <p className="truncate font-black text-[#0B1942]">{item.title}</p>
                          <p className="truncate text-[11px] text-slate-500">
                            {item.authorName ? `by ${item.authorName}` : item.description || 'PDF study book'}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-col gap-1">
                        <span className={`inline-block w-fit rounded-full border px-2.5 py-0.5 text-[10px] font-extrabold ${theme.badge}`}>
                          {item.subject || 'General'}
                        </span>
                        {item.batchName && (
                          <span className="inline-flex w-fit items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-bold text-amber-800">
                            <Folder className="h-2.5 w-2.5" /> {item.batchName}
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-[11px] font-semibold text-slate-600">
                      {item.compressedSizeBytes ? (
                        <>
                          {formatBytes(item.compressedSizeBytes)}
                          {(item.compressionRatioPercent || 0) > 0 && (
                            <span className="ml-1 text-emerald-700 font-bold">(-{item.compressionRatioPercent}%)</span>
                          )}
                        </>
                      ) : (
                        'External Link'
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-black text-emerald-700">{priceInr > 0 ? `₹${priceInr}` : 'FREE'}</p>
                      {priceInr > 0 && <p className="text-[10px] text-slate-500">You get ₹{teacherShare}</p>}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          disabled={martBusy}
                          onClick={() => void onUpdateItem(item.id, { isActive: !isActive })}
                          className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-black cursor-pointer ${
                            isActive ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-500'
                          }`}
                        >
                          {isActive ? 'Published' : 'Draft'}
                        </button>
                        <button
                          type="button"
                          disabled={martBusy}
                          onClick={() => void onUpdateItem(item.id, { isPrintable: !item.isPrintable })}
                          title={item.isPrintable ? 'Click to lock printing' : 'Click to allow student printing'}
                          className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-black cursor-pointer ${
                            item.isPrintable ? 'bg-indigo-50 text-indigo-700' : 'bg-amber-50 text-amber-800'
                          }`}
                        >
                          {item.isPrintable ? <Printer className="h-2.5 w-2.5" /> : <Lock className="h-2.5 w-2.5" />}
                          {item.isPrintable ? 'Print' : 'Locked'}
                        </button>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => setPreviewItem(item)}
                          className="rounded-lg bg-[#0B1942] px-2.5 py-1.5 text-[11px] font-extrabold text-white hover:bg-[#1A2D66] cursor-pointer"
                        >
                          FlipBook
                        </button>
                        <button
                          type="button"
                          onClick={() => openEditModal(item)}
                          className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:text-[#6D28D9] cursor-pointer"
                          title="Edit"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleCopyLink(item)}
                          className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:text-emerald-700 cursor-pointer"
                          title="Copy Link"
                        >
                          {copiedId === item.id ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
                        </button>
                        <button
                          type="button"
                          disabled={martBusy}
                          onClick={() => {
                            if (window.confirm(`Delete "${item.title}" from PDF Mart?`)) {
                              void onDeleteItem(item.id);
                            }
                          }}
                          className="rounded-lg border border-slate-200 p-1.5 text-rose-500 hover:bg-rose-50 cursor-pointer"
                          title="Delete"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* ==================== ADD PDF MATERIAL MODAL ==================== */}
      {addModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Add Material to PDF Mart"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-4 backdrop-blur-xs"
          onClick={() => !martBusy && setAddModalOpen(false)}
        >
          <div
            className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-3xl border border-slate-200 bg-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
              <div>
                <h2 className="flex items-center gap-2 text-base font-black text-[#0B1942]">
                  <ShoppingBag className="h-4.5 w-4.5 text-[#6D28D9]" /> Add Book to PDF Mart
                </h2>
                <p className="mt-0.5 text-[11px] text-slate-500">
                  Auto-compressed PDF upload (up to 150 MB) or external Drive link with 3D cover.
                </p>
              </div>
              <button
                type="button"
                disabled={martBusy}
                onClick={() => setAddModalOpen(false)}
                className="rounded-xl p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="space-y-4 p-6">
              {/* Mode Switch */}
              <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-slate-100 p-1">
                <button
                  type="button"
                  onClick={() => setMartMode('upload')}
                  className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-extrabold transition cursor-pointer ${
                    martMode === 'upload' ? 'bg-white text-[#0B1942] shadow-xs' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <FileUp className="h-3.5 w-3.5 text-[#6D28D9]" /> Upload PDF
                </button>
                <button
                  type="button"
                  onClick={() => setMartMode('link')}
                  className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-extrabold transition cursor-pointer ${
                    martMode === 'link' ? 'bg-white text-[#0B1942] shadow-xs' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <ExternalLink className="h-3.5 w-3.5 text-slate-500" /> Drive / Link
                </button>
              </div>

              {/* Drag & Drop Zone or URL Input */}
              {martMode === 'upload' ? (
                <div
                  onDragOver={(e) => {
                    e.preventDefault();
                    setDragActive(true);
                  }}
                  onDragLeave={() => setDragActive(false)}
                  onDrop={handleDropFile}
                  className={`rounded-2xl border-2 border-dashed p-5 text-center transition ${
                    dragActive
                      ? 'border-[#6D28D9] bg-purple-50'
                      : 'border-purple-200 bg-purple-50/40 hover:border-purple-300'
                  }`}
                >
                  <input
                    id="pdf-mart-modal-file"
                    type="file"
                    accept=".pdf,application/pdf"
                    onChange={(e) => {
                      const file = e.target.files?.[0] ?? null;
                      setMartSelectedFile(file);
                      if (file && !martTitle.trim()) {
                        setMartTitle(file.name.replace(/\.pdf$/i, '').replace(/[_-]+/g, ' '));
                      }
                    }}
                    className="hidden"
                  />
                  <label
                    htmlFor="pdf-mart-modal-file"
                    className="inline-flex items-center gap-2 rounded-xl bg-white px-4 py-2 text-xs font-extrabold text-[#231059] shadow-xs ring-1 ring-purple-200 hover:bg-purple-50 cursor-pointer"
                  >
                    <Upload className="h-4 w-4 text-[#6D28D9]" />
                    {martSelectedFile ? 'Change PDF File' : 'Drop PDF here or Browse'}
                  </label>
                  {martSelectedFile ? (
                    <div className="mt-3 rounded-xl bg-white px-3.5 py-2.5 text-left text-xs ring-1 ring-purple-100">
                      <p className="truncate font-extrabold text-[#0B1942]">{martSelectedFile.name}</p>
                      <p className="mt-0.5 text-[11px] font-semibold text-purple-700">
                        {formatBytes(martSelectedFile.size)} · Will auto-compress on server
                      </p>
                    </div>
                  ) : (
                    <p className="mt-2.5 text-[11px] text-slate-500">
                      Supports PDFs up to 150 MB. Automatically compressed &amp; rendered in 3D FlipBook.
                    </p>
                  )}
                  {martUploadStatus && (
                    <p className="mt-2 text-xs font-bold text-[#6D28D9]">{martUploadStatus}</p>
                  )}
                </div>
              ) : (
                <div>
                  <label className="text-[11px] font-bold text-slate-600">PDF / Google Drive Share URL</label>
                  <input
                    value={martUrl}
                    onChange={(e) => setMartUrl(e.target.value)}
                    placeholder="https://drive.google.com/file/d/..."
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-xs focus:border-[#6D28D9] focus:outline-none"
                  />
                </div>
              )}

              {/* Title, Author, Batch, Cover */}
              <div className="space-y-3">
                <div>
                  <label className="text-[11px] font-bold text-slate-600">Book / Material Title *</label>
                  <input
                    value={martTitle}
                    onChange={(e) => setMartTitle(e.target.value)}
                    placeholder="e.g., Complete Physics Formula Book 2026"
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-xs font-semibold focus:border-[#6D28D9] focus:outline-none"
                  />
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="text-[11px] font-bold text-slate-600">Author Name</label>
                    <input
                      value={addAuthorName}
                      onChange={(e) => setAddAuthorName(e.target.value)}
                      placeholder={academyName || 'e.g., Dr. R.K. Sharma'}
                      className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-xs focus:border-[#6D28D9] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] font-bold text-slate-600">PDF Batch / Shelf Folder</label>
                    <input
                      value={addBatchName}
                      onChange={(e) => setAddBatchName(e.target.value)}
                      placeholder="e.g., RMS Class 6, Sainik 2026"
                      className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-xs focus:border-[#6D28D9] focus:outline-none"
                    />
                  </div>
                </div>

                {batches.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1">
                    <span className="text-[10px] font-bold text-slate-400 mr-1">Batches:</span>
                    {batches.map((b) => (
                      <button
                        key={b}
                        type="button"
                        onClick={() => setAddBatchName(b)}
                        className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold transition cursor-pointer ${
                          addBatchName === b
                            ? 'bg-amber-600 text-white'
                            : 'bg-amber-50 text-amber-800 hover:bg-amber-100'
                        }`}
                      >
                        {b}
                      </button>
                    ))}
                  </div>
                )}

                {/* Front Cover Image Upload */}
                <div className="rounded-2xl border border-slate-200 bg-slate-50/80 p-3">
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      {addCoverImageUrl ? (
                        <img
                          src={addCoverImageUrl}
                          alt="Book front cover preview"
                          className="h-14 w-11 shrink-0 rounded-lg object-cover shadow-xs ring-1 ring-slate-300"
                        />
                      ) : (
                        <div className="grid h-14 w-11 shrink-0 place-items-center rounded-lg border border-dashed border-slate-300 bg-white text-slate-400">
                          <ImagePlus className="h-4 w-4" />
                        </div>
                      )}
                      <div className="min-w-0">
                        <p className="text-[11px] font-black text-[#0B1942]">Front Cover Image (Optional)</p>
                        <p className="text-[10px] text-slate-500">Shown on the 3D Wooden Bookshelf &amp; zoomed cover preview.</p>
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5">
                      <input
                        id="pdf-mart-add-cover"
                        type="file"
                        accept="image/*"
                        onChange={(e) => {
                          const file = e.target.files?.[0] ?? null;
                          void handlePickCoverImage(file, setAddCoverImageUrl);
                          e.target.value = '';
                        }}
                        className="hidden"
                      />
                      <label
                        htmlFor="pdf-mart-add-cover"
                        className="rounded-xl border border-purple-200 bg-white px-3 py-1.5 text-[11px] font-extrabold text-[#6D28D9] hover:bg-purple-50 cursor-pointer"
                      >
                        {addCoverImageUrl ? 'Change' : 'Upload Cover'}
                      </label>
                      {addCoverImageUrl && (
                        <button
                          type="button"
                          onClick={() => setAddCoverImageUrl('')}
                          className="rounded-xl border border-slate-200 bg-white p-1.5 text-slate-500 hover:text-rose-600 cursor-pointer"
                          title="Remove cover"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                <div>
                  <label className="text-[11px] font-bold text-slate-600">Subject / Category</label>
                  <input
                    value={martSubject}
                    onChange={(e) => setMartSubject(e.target.value)}
                    placeholder="e.g., Mathematics, SSC, NEET"
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-xs focus:border-[#6D28D9] focus:outline-none"
                  />
                  <div className="mt-1.5 flex flex-wrap gap-1">
                    {QUICK_SUBJECTS.map((s) => (
                      <button
                        key={s}
                        type="button"
                        onClick={() => setMartSubject(s)}
                        className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold transition cursor-pointer ${
                          martSubject === s
                            ? 'bg-[#6D28D9] text-white'
                            : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                        }`}
                      >
                        {s}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="text-[11px] font-bold text-slate-600">Short Description (optional)</label>
                  <textarea
                    rows={2}
                    value={martDesc}
                    onChange={(e) => setMartDesc(e.target.value)}
                    placeholder="What chapters or exam topics does this book cover?"
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3.5 py-2 text-xs focus:border-[#6D28D9] focus:outline-none"
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between">
                    <label className="text-[11px] font-bold text-slate-600">Price (₹ — 0 for Free)</label>
                    <div className="flex items-center gap-1">
                      {QUICK_PRICES.map((p) => (
                        <button
                          key={p}
                          type="button"
                          onClick={() => setMartPriceInr(String(p))}
                          className={`rounded-lg px-2 py-0.5 text-[10px] font-extrabold cursor-pointer ${
                            Number(martPriceInr) === p
                              ? 'bg-[#0B1942] text-white'
                              : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                          }`}
                        >
                          {p === 0 ? 'Free' : `₹${p}`}
                        </button>
                      ))}
                    </div>
                  </div>
                  <input
                    type="number"
                    min="0"
                    value={martPriceInr}
                    onChange={(e) => setMartPriceInr(e.target.value)}
                    className="mt-1.5 w-full rounded-xl border border-slate-200 px-3.5 py-2 text-xs font-black focus:border-[#6D28D9] focus:outline-none"
                  />
                </div>

                {/* Published vs Draft + Allow Print Toggles */}
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  <div className="flex items-center justify-between gap-2 rounded-2xl border border-slate-200 bg-slate-50 px-3 py-2.5">
                    <div className="min-w-0">
                      <p className="text-[11px] font-black text-[#0B1942]">Visibility</p>
                      <p className="text-[10px] text-slate-500">Show on 3D Shelf</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setAddIsActive((v) => !v)}
                      className={`shrink-0 inline-flex items-center gap-1 rounded-xl border px-2.5 py-1.5 text-[11px] font-extrabold cursor-pointer ${
                        addIsActive
                          ? 'border-emerald-300 bg-emerald-50 text-emerald-700'
                          : 'border-slate-300 bg-white text-slate-600'
                      }`}
                    >
                      {addIsActive ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
                      {addIsActive ? 'Published' : 'Draft'}
                    </button>
                  </div>

                  <div className="flex items-center justify-between gap-2 rounded-2xl border border-slate-200 bg-slate-50 px-3 py-2.5">
                    <div className="min-w-0">
                      <p className="text-[11px] font-black text-[#0B1942]">Student Print</p>
                      <p className="text-[10px] text-slate-500">Download always off</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setMartPrintable(!martPrintable)}
                      className={`shrink-0 inline-flex items-center gap-1 rounded-xl border px-2.5 py-1.5 text-[11px] font-extrabold cursor-pointer ${
                        martPrintable
                          ? 'border-emerald-300 bg-emerald-50 text-emerald-700'
                          : 'border-amber-200 bg-amber-50 text-amber-800'
                      }`}
                    >
                      {martPrintable ? <Printer className="h-3.5 w-3.5" /> : <Lock className="h-3.5 w-3.5" />}
                      {martPrintable ? 'Printable' : 'Locked'}
                    </button>
                  </div>
                </div>
              </div>

              {/* Revenue Split Box */}
              <div className="rounded-2xl border border-emerald-200 bg-emerald-50/80 p-3.5 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-black text-emerald-950">Your Payout ({100 - MCQ_PLATFORM_COMMISSION_PERCENT}%)</span>
                  <span className="text-sm font-black text-emerald-700">₹{teacherShareNum}</span>
                </div>
                <div className="mt-1 flex items-center justify-between text-[11px] text-slate-600">
                  <span>ELTNOY Platform Fee ({MCQ_PLATFORM_COMMISSION_PERCENT}%)</span>
                  <span className="font-bold">₹{feeNum}</span>
                </div>
              </div>

              <button
                type="button"
                disabled={martBusy}
                onClick={() => void handleSubmitAdd()}
                className="w-full rounded-2xl bg-[#6D28D9] py-3 text-xs font-black text-white shadow-sm transition hover:bg-[#5B21B6] disabled:opacity-60 cursor-pointer"
              >
                {martBusy
                  ? martMode === 'upload'
                    ? 'Uploading & Compressing PDF...'
                    : 'Saving...'
                  : martMode === 'upload'
                    ? addIsActive
                      ? 'Upload & Publish to 3D PDF Mart'
                      : 'Upload as Draft'
                    : addIsActive
                      ? 'Save & Publish Link'
                      : 'Save Link as Draft'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ==================== EDIT PDF MODAL ==================== */}
      {editingItem && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Edit PDF Material"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-4 backdrop-blur-xs"
          onClick={() => !martBusy && setEditingItem(null)}
        >
          <div
            className="max-h-[92vh] w-full max-w-md overflow-y-auto rounded-3xl border border-slate-200 bg-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
              <h2 className="text-sm font-black text-[#0B1942]">Edit PDF Book Details</h2>
              <button
                type="button"
                onClick={() => setEditingItem(null)}
                className="rounded-xl p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
              >
                <X className="h-4.5 w-4.5" />
              </button>
            </div>
            <div className="space-y-3.5 p-6">
              <div>
                <label className="text-[11px] font-bold text-slate-600">Title</label>
                <input
                  value={editTitle}
                  onChange={(e) => setEditTitle(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-[11px] font-bold text-slate-600">Author Name</label>
                  <input
                    value={editAuthorName}
                    onChange={(e) => setEditAuthorName(e.target.value)}
                    placeholder={academyName || 'Author'}
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-bold text-slate-600">PDF Batch / Folder</label>
                  <input
                    value={editBatchName}
                    onChange={(e) => setEditBatchName(e.target.value)}
                    placeholder="e.g., RMS Class 6"
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
                  />
                </div>
              </div>

              {batches.length > 0 && (
                <div className="flex flex-wrap gap-1">
                  {batches.map((b) => (
                    <button
                      key={b}
                      type="button"
                      onClick={() => setEditBatchName(b)}
                      className={`rounded-full px-2 py-0.5 text-[10px] font-bold cursor-pointer ${
                        editBatchName === b
                          ? 'bg-amber-600 text-white'
                          : 'bg-amber-50 text-amber-800 hover:bg-amber-100'
                      }`}
                    >
                      {b}
                    </button>
                  ))}
                </div>
              )}

              {/* Cover Image Editor */}
              <div className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 p-2.5">
                <div className="flex items-center gap-2.5 min-w-0">
                  {editCoverImageUrl ? (
                    <img
                      src={editCoverImageUrl}
                      alt="Cover preview"
                      className="h-12 w-9 shrink-0 rounded-md object-cover ring-1 ring-slate-300"
                    />
                  ) : (
                    <div className="grid h-12 w-9 shrink-0 place-items-center rounded-md border border-dashed border-slate-300 bg-white text-slate-400">
                      <ImagePlus className="h-4 w-4" />
                    </div>
                  )}
                  <div className="min-w-0">
                    <p className="text-[11px] font-black text-[#0B1942]">Front Cover Image</p>
                    <p className="text-[10px] text-slate-500">3D Bookshelf &amp; Cover Preview</p>
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  <input
                    id="pdf-mart-edit-cover"
                    type="file"
                    accept="image/*"
                    onChange={(e) => {
                      const file = e.target.files?.[0] ?? null;
                      void handlePickCoverImage(file, setEditCoverImageUrl);
                      e.target.value = '';
                    }}
                    className="hidden"
                  />
                  <label
                    htmlFor="pdf-mart-edit-cover"
                    className="rounded-lg border border-purple-200 bg-white px-2.5 py-1 text-[10.5px] font-extrabold text-[#6D28D9] hover:bg-purple-50 cursor-pointer"
                  >
                    {editCoverImageUrl ? 'Change' : 'Upload'}
                  </label>
                  {editCoverImageUrl && (
                    <button
                      type="button"
                      onClick={() => setEditCoverImageUrl('')}
                      className="rounded-lg border border-slate-200 bg-white p-1 text-slate-500 hover:text-rose-600 cursor-pointer"
                      title="Remove cover"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>

              <div>
                <label className="text-[11px] font-bold text-slate-600">Subject</label>
                <input
                  value={editSubject}
                  onChange={(e) => setEditSubject(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
                />
              </div>
              {!editingItem.storageKey && (
                <div>
                  <label className="text-[11px] font-bold text-slate-600">PDF Link URL</label>
                  <input
                    value={editFileUrl}
                    onChange={(e) => setEditFileUrl(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
                  />
                </div>
              )}
              <div>
                <label className="text-[11px] font-bold text-slate-600">Description</label>
                <textarea
                  rows={2}
                  value={editDesc}
                  onChange={(e) => setEditDesc(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-[11px] font-bold text-slate-600">Price (₹)</label>
                  <input
                    type="number"
                    min="0"
                    value={editPriceInr}
                    onChange={(e) => setEditPriceInr(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-xs font-bold"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-bold text-slate-600">Channel Visibility</label>
                  <button
                    type="button"
                    onClick={() => setEditActive((v) => !v)}
                    className={`mt-1 flex w-full items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-extrabold cursor-pointer ${
                      editActive
                        ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                        : 'border-slate-200 bg-slate-100 text-slate-600'
                    }`}
                  >
                    {editActive ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
                    {editActive ? 'Published' : 'Draft'}
                  </button>
                </div>
              </div>
              <div className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5">
                <div>
                  <p className="text-[11px] font-black text-[#0B1942]">Student Print Access</p>
                  <p className="text-[10px] text-slate-500">Web download stays disabled; toggle Print button.</p>
                </div>
                <button
                  type="button"
                  onClick={() => setEditPrintable((v) => !v)}
                  className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-[11px] font-extrabold cursor-pointer ${
                    editPrintable
                      ? 'border-emerald-300 bg-emerald-50 text-emerald-700'
                      : 'border-amber-200 bg-amber-50 text-amber-800'
                  }`}
                >
                  {editPrintable ? <Printer className="h-3.5 w-3.5" /> : <Lock className="h-3.5 w-3.5" />}
                  {editPrintable ? 'Allow Print' : 'Print Locked'}
                </button>
              </div>
              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditingItem(null)}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-bold text-slate-600 hover:bg-slate-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={martBusy}
                  onClick={() => void handleSaveEdit()}
                  className="rounded-xl bg-[#6D28D9] px-5 py-2 text-xs font-extrabold text-white hover:bg-[#5B21B6] disabled:opacity-60 cursor-pointer"
                >
                  {martBusy ? 'Saving...' : 'Save Changes'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ==================== IN-APP PROTECTED FLIPBOOK VIEWER ==================== */}
      {previewItem && (
        <PdfFlipbookViewer
          pdfId={previewItem.id}
          title={previewItem.title}
          authorName={previewItem.authorName}
          subject={previewItem.subject || 'General'}
          description={previewItem.description}
          fileUrl={previewItem.fileUrl}
          priceInr={Math.round(previewItem.defaultPricePaise) / 100}
          sizeBytes={previewItem.compressedSizeBytes}
          academyName={academyName || 'ELTNOY Academy'}
          isPrintable={Boolean(previewItem.isPrintable)}
          isTeacherPreview
          onClose={() => setPreviewItem(null)}
        />
      )}
    </div>
  );
};

/* ============================================================================
 * 2. STUDENT-FACING CHANNEL — 3D WOODEN BOOKSHELF PDF MART STOREFRONT
 * ========================================================================== */
export interface PdfMartStudentStorefrontProps {
  channelName: string;
  academyBannerUrl?: string;
  pdfMartItems: McqPdfMartItem[];
  sessionNotes: McqNoteItem[];
  onShare?: (label: string, path: string, text: string) => void;
}

interface UnifiedStudentPdf {
  id: string;
  rawPdfId?: string;
  title: string;
  authorName: string;
  coverImageUrl?: string;
  batchName?: string;
  subject: string;
  description: string;
  fileUrl: string;
  priceInr: number;
  sizeBytes?: number;
  savedPercent?: number;
  isPrintable: boolean;
  createdAt: string;
  source: 'mart' | 'note';
}

/* Reusable 3D Hardcover Book Visual (Front Cover + Spine + Stacked Paper Edge) */
const BookCover3D: React.FC<{
  book: UnifiedStudentPdf;
  size?: 'sm' | 'md' | 'lg';
  active?: boolean;
}> = ({ book, size = 'md', active = false }) => {
  const theme = getSubjectTheme(book.subject);
  const dims =
    size === 'lg'
      ? 'h-72 w-52 sm:h-80 sm:w-56'
      : size === 'sm'
        ? 'h-48 w-36'
        : 'h-56 w-40 sm:h-64 sm:w-44';

  return (
    <div className={`relative ${dims} select-none`} style={{ transformStyle: 'preserve-3d' }}>
      {/* Left 3D Hardcover Spine */}
      <div
        aria-hidden="true"
        style={{ backgroundColor: theme.spine }}
        className="absolute inset-y-0 left-0 w-3.5 rounded-l-md shadow-[inset_-3px_0_6px_rgba(0,0,0,0.45)]"
      />

      {/* Right Stacked Paper Page Edge */}
      <div
        aria-hidden="true"
        className="absolute inset-y-1.5 -right-2 w-2.5 rounded-r-xs bg-[repeating-linear-gradient(90deg,#f8fafc_0px,#cbd5e1_1px,#e2e8f0_2px)] shadow-[2px_4px_10px_rgba(0,0,0,0.35)]"
      />

      {/* Main Front Cover */}
      <div
        className={`relative ml-3 flex h-full flex-col justify-between overflow-hidden rounded-r-xl rounded-l-xs bg-gradient-to-br ${theme.gradient} p-3.5 text-white transition-shadow ${
          active
            ? 'shadow-[0_22px_44px_rgba(0,0,0,0.55)] ring-2 ring-amber-300/75'
            : 'shadow-[0_14px_28px_rgba(0,0,0,0.42)] ring-1 ring-white/20'
        }`}
        style={
          book.coverImageUrl
            ? {
                backgroundImage: `linear-gradient(180deg, rgba(11,25,66,0.28) 0%, rgba(11,25,66,0.12) 45%, rgba(11,25,66,0.88) 100%), url(${book.coverImageUrl})`,
                backgroundSize: 'cover',
                backgroundPosition: 'center',
              }
            : undefined
        }
      >
        {/* Subtle book hinge highlight */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 left-0 w-2 bg-gradient-to-r from-black/30 via-white/20 to-transparent"
        />

        {/* Top badges */}
        <div className="relative z-10 flex items-start justify-between gap-1.5">
          <span className="max-w-[68%] truncate rounded-md bg-black/35 px-2 py-0.5 text-[9px] font-black uppercase tracking-wider text-white/95 backdrop-blur-xs">
            {book.subject}
          </span>
          <span className="shrink-0 rounded-md bg-white/95 px-2 py-0.5 text-[10px] font-black text-[#0B1942] shadow-xs">
            {book.priceInr > 0 ? `₹${book.priceInr}` : 'FREE'}
          </span>
        </div>

        {/* Center decorative emblem when no custom cover image */}
        {!book.coverImageUrl && (
          <div className="relative z-10 my-auto flex flex-col items-center text-center opacity-90">
            <div className="grid h-10 w-10 place-items-center rounded-xl border border-white/20 bg-white/10 backdrop-blur-xs">
              <BookOpen className="h-5 w-5 text-amber-200" />
            </div>
            {book.batchName && (
              <span className="mt-2 rounded-full bg-amber-400/20 px-2 py-0.5 text-[9px] font-black uppercase tracking-wider text-amber-200">
                {book.batchName}
              </span>
            )}
          </div>
        )}

        {/* Bottom Title & Author on Cover */}
        <div className="relative z-10 text-left">
          <p className="line-clamp-2 text-xs font-black leading-snug text-white drop-shadow-xs">
            {book.title}
          </p>
          <p className="mt-0.5 truncate text-[10px] font-semibold text-indigo-100/90">
            {book.authorName}
          </p>
        </div>
      </div>
    </div>
  );
};

export const PdfMartStudentStorefront: React.FC<PdfMartStudentStorefrontProps> = ({
  channelName,
  academyBannerUrl,
  pdfMartItems,
  sessionNotes,
  onShare,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [batchFilter, setBatchFilter] = useState('ALL');
  const [subjectFilter, setSubjectFilter] = useState('ALL');
  const [priceFilter, setPriceFilter] = useState<'all' | 'free' | 'paid'>('all');
  const [shelfView, setShelfView] = useState<'3d' | 'grid'>('3d');
  const [activeIndex, setActiveIndex] = useState(0);
  const [autoRotate, setAutoRotate] = useState(true);
  const [hoverPaused, setHoverPaused] = useState(false);

  // Clicking any book opens the Zoomed 3D Front Cover Preview Modal first;
  // "Enter the Book" launches PdfFlipbookViewer.
  const [selectedBook, setSelectedBook] = useState<UnifiedStudentPdf | null>(null);
  const [readingBook, setReadingBook] = useState<UnifiedStudentPdf | null>(null);

  const allPdfs: UnifiedStudentPdf[] = useMemo(() => {
    const seenUrls = new Set<string>();
    const out: UnifiedStudentPdf[] = [];

    for (const pdf of pdfMartItems) {
      if (pdf.isActive === false) continue;
      seenUrls.add(pdf.fileUrl);
      out.push({
        id: `mart-${pdf.id}`,
        rawPdfId: pdf.id,
        title: pdf.title,
        authorName: (pdf.authorName || '').trim() || channelName,
        coverImageUrl: pdf.coverImageUrl,
        batchName: (pdf.batchName || '').trim() || undefined,
        subject: pdf.subject || 'General',
        description: pdf.description || '',
        fileUrl: pdf.fileUrl,
        priceInr: Math.round(pdf.defaultPricePaise) / 100,
        sizeBytes: pdf.compressedSizeBytes,
        savedPercent: pdf.compressionRatioPercent,
        isPrintable: Boolean(pdf.isPrintable),
        createdAt: pdf.createdAt,
        source: 'mart',
      });
    }

    for (const note of sessionNotes) {
      if (seenUrls.has(note.fileUrl)) continue;
      out.push({
        id: `note-${note.id}`,
        title: note.title,
        authorName: channelName,
        subject: 'Class Notes',
        description: note.description || '',
        fileUrl: note.fileUrl,
        priceInr: Math.round(note.pricePaise) / 100,
        isPrintable: false,
        createdAt: note.createdAt,
        source: 'note',
      });
    }

    return out;
  }, [pdfMartItems, sessionNotes, channelName]);

  const batches = useMemo(
    () => Array.from(new Set(allPdfs.map((p) => p.batchName).filter(Boolean) as string[])),
    [allPdfs],
  );

  const subjects = useMemo(
    () => Array.from(new Set(allPdfs.map((p) => p.subject).filter(Boolean))),
    [allPdfs],
  );

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return allPdfs.filter((p) => {
      if (batchFilter !== 'ALL' && p.batchName !== batchFilter) return false;
      if (subjectFilter !== 'ALL' && p.subject !== subjectFilter) return false;
      if (priceFilter === 'free' && p.priceInr > 0) return false;
      if (priceFilter === 'paid' && p.priceInr <= 0) return false;
      if (!q) return true;
      return (
        p.title.toLowerCase().includes(q) ||
        p.authorName.toLowerCase().includes(q) ||
        (p.batchName || '').toLowerCase().includes(q) ||
        p.subject.toLowerCase().includes(q) ||
        p.description.toLowerCase().includes(q)
      );
    });
  }, [allPdfs, searchQuery, batchFilter, subjectFilter, priceFilter]);

  // Keep activeIndex in bounds when filters change
  useEffect(() => {
    setActiveIndex(0);
  }, [batchFilter, subjectFilter, priceFilter, searchQuery]);

  const safeActiveIndex = filtered.length > 0 ? activeIndex % filtered.length : 0;

  const stepCarousel = useCallback(
    (delta: number) => {
      if (filtered.length <= 1) return;
      setActiveIndex((prev) => (prev + delta + filtered.length) % filtered.length);
    },
    [filtered.length],
  );

  // Auto-Rotate 3D Bookshelf every 4s (pauses on hover or open modal)
  useEffect(() => {
    if (!autoRotate || hoverPaused || shelfView !== '3d' || filtered.length <= 1 || selectedBook || readingBook) {
      return;
    }
    const timer = window.setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % filtered.length);
    }, 4000);
    return () => window.clearInterval(timer);
  }, [autoRotate, hoverPaused, shelfView, filtered.length, selectedBook, readingBook]);

  // Compute visible 3D stack slots around safeActiveIndex (-2, -1, 0, +1, +2)
  const carouselSlots = useMemo(() => {
    const n = filtered.length;
    if (n === 0) return [];
    const offsets =
      n === 1 ? [0] : n === 2 ? [0, 1] : n === 3 ? [-1, 0, 1] : n === 4 ? [-1, 0, 1, 2] : [-2, -1, 0, 1, 2];
    const seen = new Set<number>();
    const slots: Array<{ book: UnifiedStudentPdf; idx: number; offset: number }> = [];
    for (const off of offsets) {
      const idx = (safeActiveIndex + off + n) % n;
      if (seen.has(idx)) continue;
      seen.add(idx);
      slots.push({ book: filtered[idx], idx, offset: off });
    }
    return slots;
  }, [filtered, safeActiveIndex]);

  // Split filtered books into wooden shelf rows of 4
  const shelfRows = useMemo(() => {
    const rows: UnifiedStudentPdf[][] = [];
    for (let i = 0; i < filtered.length; i += 4) {
      rows.push(filtered.slice(i, i + 4));
    }
    return rows;
  }, [filtered]);

  return (
    <section className="space-y-5">
      {/* Top Academy Banner */}
      <div
        className="relative overflow-hidden rounded-3xl border border-slate-200 bg-gradient-to-r from-[#0B1942] via-[#1E1B4B] to-[#3B1764] p-6 text-white shadow-sm"
        style={
          academyBannerUrl
            ? {
                backgroundImage: `linear-gradient(95deg, rgba(11,25,66,0.92) 0%, rgba(30,27,75,0.82) 55%, rgba(59,23,100,0.75) 100%), url(${academyBannerUrl})`,
                backgroundSize: 'cover',
                backgroundPosition: 'center',
              }
            : undefined
        }
      >
        <div className="relative flex flex-wrap items-center justify-between gap-4">
          <div className="max-w-xl">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-400/20 px-3 py-0.5 text-[10px] font-black uppercase tracking-wider text-amber-200">
              <BookOpen className="h-3 w-3" /> ELTNOY Technology · 3D PDF Bookshelf
            </span>
            <h2 className="mt-2 text-xl font-black tracking-tight sm:text-2xl">
              {channelName} — PDF Mart
            </h2>
            <p className="mt-1 text-xs text-indigo-100/90">
              Browse books on our 3D wooden bookshelf, zoom into any cover, and click <strong className="text-white">Enter the Book</strong> to read in the protected FlipBook Viewer.
            </p>
          </div>

          <div className="flex items-center gap-2.5">
            <div className="rounded-2xl border border-white/15 bg-white/10 px-4 py-2.5 text-center backdrop-blur-xs">
              <p className="text-[10px] font-bold uppercase tracking-wider text-indigo-200">Books</p>
              <p className="text-lg font-black text-emerald-300">{allPdfs.length}</p>
            </div>
            {batches.length > 0 && (
              <div className="rounded-2xl border border-white/15 bg-white/10 px-4 py-2.5 text-center backdrop-blur-xs">
                <p className="text-[10px] font-bold uppercase tracking-wider text-indigo-200">Batches</p>
                <p className="text-lg font-black text-amber-300">{batches.length}</p>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Main Split: Left Side Icon / Batch / Subject Rail + Right 3D Bookshelf / Grid */}
      {allPdfs.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-slate-200 bg-white p-12 text-center">
          <BookOpen className="mx-auto h-10 w-10 text-slate-300" />
          <p className="mt-3 text-sm font-black text-[#0B1942]">No Study Books Published Yet</p>
          <p className="mt-1 text-xs text-slate-500">
            Check back soon for notes and study booklets from {channelName}.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-[235px_minmax(0,1fr)]">
          {/* Left Side Icon / Batch / Category Rail */}
          <aside className="space-y-4 rounded-3xl border border-slate-200 bg-white p-4 shadow-2xs h-fit">
            <div>
              <p className="text-[10px] font-black uppercase tracking-wider text-slate-400">Library Menu</p>
              <div className="mt-2 space-y-1">
                <button
                  type="button"
                  onClick={() => {
                    setBatchFilter('ALL');
                    setSubjectFilter('ALL');
                    setPriceFilter('all');
                  }}
                  className={`flex w-full items-center justify-between rounded-xl px-3 py-2 text-xs font-extrabold transition cursor-pointer ${
                    batchFilter === 'ALL' && subjectFilter === 'ALL' && priceFilter === 'all'
                      ? 'bg-[#0B1942] text-white shadow-xs'
                      : 'text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  <span className="inline-flex items-center gap-2">
                    <BookOpen className="h-3.5 w-3.5" /> All Books
                  </span>
                  <span className="rounded-full bg-white/15 px-2 py-0.5 text-[10px]">{allPdfs.length}</span>
                </button>

                <div className="grid grid-cols-3 gap-1 pt-1">
                  {(['all', 'free', 'paid'] as const).map((pf) => (
                    <button
                      key={pf}
                      type="button"
                      onClick={() => setPriceFilter(pf)}
                      className={`rounded-lg py-1.5 text-[10.5px] font-extrabold capitalize transition cursor-pointer ${
                        priceFilter === pf
                          ? 'bg-[#6D28D9] text-white shadow-2xs'
                          : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                      }`}
                    >
                      {pf}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {batches.length > 0 && (
              <div className="border-t border-slate-100 pt-3">
                <p className="text-[10px] font-black uppercase tracking-wider text-slate-400">PDF Batches</p>
                <div className="mt-2 space-y-1">
                  {batches.map((b) => {
                    const count = allPdfs.filter((p) => p.batchName === b).length;
                    const isSel = batchFilter === b;
                    return (
                      <button
                        key={b}
                        type="button"
                        onClick={() => setBatchFilter(isSel ? 'ALL' : b)}
                        className={`flex w-full items-center justify-between gap-2 rounded-xl px-3 py-2 text-left text-xs font-bold transition cursor-pointer ${
                          isSel
                            ? 'bg-amber-500 text-white shadow-xs'
                            : 'text-slate-700 hover:bg-amber-50 hover:text-amber-900'
                        }`}
                      >
                        <span className="inline-flex items-center gap-2 truncate">
                          <Folder className="h-3.5 w-3.5 shrink-0" />
                          <span className="truncate">{b}</span>
                        </span>
                        <span className={`shrink-0 text-[10px] font-black ${isSel ? 'text-white' : 'text-slate-400'}`}>
                          {count}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {subjects.length > 0 && (
              <div className="border-t border-slate-100 pt-3">
                <p className="text-[10px] font-black uppercase tracking-wider text-slate-400">Subjects</p>
                <div className="mt-2 space-y-1">
                  {subjects.map((subj) => {
                    const count = allPdfs.filter((p) => p.subject === subj).length;
                    const isSel = subjectFilter === subj;
                    return (
                      <button
                        key={subj}
                        type="button"
                        onClick={() => setSubjectFilter(isSel ? 'ALL' : subj)}
                        className={`flex w-full items-center justify-between gap-2 rounded-xl px-3 py-2 text-left text-xs font-bold transition cursor-pointer ${
                          isSel
                            ? 'bg-[#6D28D9] text-white shadow-xs'
                            : 'text-slate-700 hover:bg-purple-50 hover:text-[#6D28D9]'
                        }`}
                      >
                        <span className="inline-flex items-center gap-2 truncate">
                          <FileText className="h-3.5 w-3.5 shrink-0" />
                          <span className="truncate">{subj}</span>
                        </span>
                        <span className={`shrink-0 text-[10px] font-black ${isSel ? 'text-white' : 'text-slate-400'}`}>
                          {count}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </aside>

          {/* Right Main Showcase Area */}
          <div className="space-y-5 min-w-0">
            {/* Search & View Switch Toolbar */}
            <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-2xl border border-slate-200 bg-white p-3 shadow-2xs">
              <div className="relative min-w-[200px] flex-1 max-w-md">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                <input
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search book title, author, or batch..."
                  className="w-full rounded-xl border border-slate-200 bg-slate-50/70 py-1.5 pl-8 pr-3 text-xs focus:border-[#6D28D9] focus:bg-white focus:outline-none"
                />
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {shelfView === '3d' && filtered.length > 1 && (
                  <button
                    type="button"
                    onClick={() => setAutoRotate((v) => !v)}
                    className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-[11px] font-extrabold transition cursor-pointer ${
                      autoRotate
                        ? 'border-amber-300 bg-amber-50 text-amber-800'
                        : 'border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    <RotateCw className={`h-3.5 w-3.5 ${autoRotate && !hoverPaused ? 'animate-spin' : ''}`} style={{ animationDuration: '6s' }} />
                    {autoRotate ? 'Auto-Rotate On' : 'Auto-Rotate Off'}
                  </button>
                )}

                <div className="inline-flex rounded-xl border border-slate-200 bg-slate-50 p-0.5">
                  <button
                    type="button"
                    onClick={() => setShelfView('3d')}
                    className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-extrabold cursor-pointer ${
                      shelfView === '3d' ? 'bg-[#0B1942] text-white shadow-2xs' : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <BookOpen className="h-3.5 w-3.5" /> 3D Bookshelf
                  </button>
                  <button
                    type="button"
                    onClick={() => setShelfView('grid')}
                    className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-extrabold cursor-pointer ${
                      shelfView === 'grid' ? 'bg-[#0B1942] text-white shadow-2xs' : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <LayoutGrid className="h-3.5 w-3.5" /> Grid
                  </button>
                </div>
              </div>
            </div>

            {filtered.length === 0 ? (
              <div className="rounded-3xl border border-slate-200 bg-white p-10 text-center">
                <p className="text-sm font-black text-[#0B1942]">No books match your filter</p>
                <p className="mt-1 text-xs text-slate-500">Try clearing search or choosing All Books in the left menu.</p>
              </div>
            ) : shelfView === '3d' ? (
              <div className="space-y-6">
                {/* HERO 3D WOODEN BOOKSHELF STACK CAROUSEL */}
                <div
                  onMouseEnter={() => setHoverPaused(true)}
                  onMouseLeave={() => setHoverPaused(false)}
                  className="relative overflow-hidden rounded-3xl border border-amber-900/25 bg-gradient-to-b from-[#1E1410] via-[#2B1D16] to-[#1A110D] px-4 pt-6 pb-5 text-white shadow-lg"
                >
                  {/* Warm spotlight glow */}
                  <div className="pointer-events-none absolute inset-x-0 top-0 h-44 bg-[radial-gradient(ellipse_at_top,rgba(251,191,36,0.18)_0%,transparent_72%)]" />

                  <div className="relative flex items-center justify-between gap-2 mb-3">
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-[10px] font-black uppercase tracking-wider text-amber-200">
                      <Sparkles className="h-3 w-3" /> 3D Showcase Shelf · {safeActiveIndex + 1} / {filtered.length}
                    </span>
                    <span className="text-[11px] font-semibold text-amber-100/75">
                      Click any book to zoom cover &amp; enter
                    </span>
                  </div>

                  {/* 3D Perspective Stage */}
                  <div className="relative flex min-h-[300px] sm:min-h-[340px] items-center justify-center">
                    {filtered.length > 1 && (
                      <button
                        type="button"
                        onClick={() => stepCarousel(-1)}
                        aria-label="Previous book on shelf"
                        className="absolute left-0 sm:left-2 z-30 grid h-10 w-10 place-items-center rounded-full border border-amber-200/25 bg-black/45 text-white shadow-lg backdrop-blur-xs transition hover:bg-amber-500/80 cursor-pointer"
                      >
                        <ChevronLeft className="h-5 w-5" />
                      </button>
                    )}

                    <div
                      className="relative flex w-full items-center justify-center py-4"
                      style={{ perspective: '1400px' }}
                    >
                      <div className="relative flex items-center justify-center gap-2 sm:gap-4">
                        {carouselSlots.map(({ book, idx, offset }) => {
                          const absOff = Math.abs(offset);
                          const isCenter = offset === 0;
                          const rotateY = offset === 0 ? 0 : offset < 0 ? 28 : -28;
                          const scale = isCenter ? 1.04 : absOff === 1 ? 0.86 : 0.72;
                          const opacity = isCenter ? 1 : absOff === 1 ? 0.88 : 0.55;
                          const zIndex = 20 - absOff * 5;

                          return (
                            <button
                              key={`${book.id}-${offset}`}
                              type="button"
                              onClick={() => {
                                if (isCenter) {
                                  setSelectedBook(book);
                                } else {
                                  setActiveIndex(idx);
                                }
                              }}
                              style={{
                                transform: `scale(${scale}) rotateY(${rotateY}deg)`,
                                opacity,
                                zIndex,
                              }}
                              className={`group flex flex-col items-center transition-all duration-500 ease-out cursor-pointer focus:outline-none ${
                                absOff === 2 ? 'hidden md:flex' : absOff === 1 ? 'hidden sm:flex' : 'flex'
                              }`}
                            >
                              <BookCover3D book={book} size="md" active={isCenter} />
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {filtered.length > 1 && (
                      <button
                        type="button"
                        onClick={() => stepCarousel(1)}
                        aria-label="Next book on shelf"
                        className="absolute right-0 sm:right-2 z-30 grid h-10 w-10 place-items-center rounded-full border border-amber-200/25 bg-black/45 text-white shadow-lg backdrop-blur-xs transition hover:bg-amber-500/80 cursor-pointer"
                      >
                        <ChevronRight className="h-5 w-5" />
                      </button>
                    )}
                  </div>

                  {/* Realistic 3D Wooden Shelf Plank */}
                  <div className="relative mx-auto -mt-3 h-4 w-full max-w-4xl rounded-md bg-gradient-to-b from-[#9A6338] via-[#784824] to-[#4A2A12] shadow-[0_12px_24px_rgba(0,0,0,0.65)] ring-1 ring-amber-200/20" />
                  <div className="mx-auto h-2 w-[96%] max-w-3xl rounded-b-lg bg-[#2C180A]/90 shadow-inner" />

                  {/* Active Featured Book Name + Author + Quick Enter */}
                  {filtered[safeActiveIndex] && (
                    <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/10 bg-black/30 px-4 py-3 backdrop-blur-xs">
                      <div className="min-w-0">
                        <h3 className="truncate text-sm font-black text-white sm:text-base">
                          {filtered[safeActiveIndex].title}
                        </h3>
                        <p className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-amber-200/90">
                          <span className="inline-flex items-center gap-1 font-bold">
                            <User className="h-3.5 w-3.5" /> {filtered[safeActiveIndex].authorName}
                          </span>
                          {filtered[safeActiveIndex].batchName && (
                            <span className="rounded-full bg-amber-400/20 px-2 py-0.5 text-[10px] font-extrabold text-amber-200">
                              {filtered[safeActiveIndex].batchName}
                            </span>
                          )}
                          <span className="rounded-full bg-emerald-400/20 px-2 py-0.5 text-[10px] font-black text-emerald-200">
                            {filtered[safeActiveIndex].priceInr > 0 ? `₹${filtered[safeActiveIndex].priceInr}` : 'FREE'}
                          </span>
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setSelectedBook(filtered[safeActiveIndex])}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-amber-400 px-4 py-2 text-xs font-black text-[#1E1410] shadow-md transition hover:bg-amber-300 cursor-pointer"
                      >
                        <BookOpen className="h-3.5 w-3.5" /> Preview &amp; Enter Book
                      </button>
                    </div>
                  )}
                </div>

                {/* FULL LIBRARY ON WOODEN SHELF ROWS */}
                <div className="space-y-5">
                  {shelfRows.map((row, rowIdx) => (
                    <div
                      key={rowIdx}
                      className="rounded-3xl border border-amber-900/15 bg-gradient-to-b from-[#FBF7F2] to-[#F3EAE0] px-4 pt-6 pb-4 shadow-2xs"
                    >
                      <div className="grid grid-cols-2 gap-5 sm:grid-cols-3 md:grid-cols-4 justify-items-center">
                        {row.map((book) => (
                          <button
                            key={book.id}
                            type="button"
                            onClick={() => setSelectedBook(book)}
                            className="group flex flex-col items-center text-center transition hover:-translate-y-1.5 cursor-pointer focus:outline-none"
                          >
                            <BookCover3D book={book} size="sm" />
                            <div className="mt-3 w-36">
                              <p className="line-clamp-1 text-xs font-black text-[#0B1942] group-hover:text-[#6D28D9]">
                                {book.title}
                              </p>
                              <p className="mt-0.5 truncate text-[10.5px] font-semibold text-slate-500">
                                {book.authorName}
                              </p>
                            </div>
                          </button>
                        ))}
                      </div>
                      {/* Wooden Shelf Plank */}
                      <div className="mt-4 h-3.5 w-full rounded-md bg-gradient-to-b from-[#B47849] via-[#8B562D] to-[#5B3518] shadow-[0_8px_16px_rgba(74,42,18,0.32)]" />
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              /* Clean Grid View */
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
                {filtered.map((pdf) => {
                  const theme = getSubjectTheme(pdf.subject);
                  return (
                    <article
                      key={pdf.id}
                      onClick={() => setSelectedBook(pdf)}
                      className="group flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xs transition hover:-translate-y-0.5 hover:shadow-md cursor-pointer"
                    >
                      <div
                        className={`bg-gradient-to-br ${theme.gradient} p-4 text-white`}
                        style={
                          pdf.coverImageUrl
                            ? {
                                backgroundImage: `linear-gradient(180deg, rgba(11,25,66,0.45) 0%, rgba(11,25,66,0.88) 100%), url(${pdf.coverImageUrl})`,
                                backgroundSize: 'cover',
                                backgroundPosition: 'center',
                              }
                            : undefined
                        }
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-1 rounded-lg bg-white/15 px-2.5 py-0.5 text-[10px] font-black uppercase tracking-wider">
                            <FileText className="h-3 w-3" /> {pdf.subject}
                          </span>
                          <span className="rounded-lg bg-white/95 px-2.5 py-0.5 text-xs font-black text-[#0B1942]">
                            {pdf.priceInr > 0 ? `₹${pdf.priceInr}` : 'FREE'}
                          </span>
                        </div>
                        <h3 className="mt-3 line-clamp-2 text-sm font-black leading-snug">{pdf.title}</h3>
                        <p className="mt-0.5 truncate text-[11px] font-semibold text-indigo-100/90">
                          by {pdf.authorName}
                        </p>
                      </div>

                      <div className="flex flex-1 flex-col justify-between p-4">
                        <div>
                          {pdf.description ? (
                            <p className="line-clamp-2 text-xs leading-relaxed text-slate-600">{pdf.description}</p>
                          ) : (
                            <p className="text-[11px] text-slate-400">Official study book by {pdf.authorName}</p>
                          )}
                          <div className="mt-2.5 flex flex-wrap items-center gap-2 text-[10.5px]">
                            {pdf.batchName && (
                              <span className="inline-flex items-center gap-1 rounded-lg bg-amber-50 px-2 py-0.5 font-bold text-amber-800">
                                <Folder className="h-3 w-3" /> {pdf.batchName}
                              </span>
                            )}
                            {Boolean(pdf.sizeBytes) && (
                              <span className="inline-flex items-center gap-1 rounded-lg bg-emerald-50 px-2 py-0.5 font-bold text-emerald-700">
                                <HardDrive className="h-3 w-3" /> {formatBytes(pdf.sizeBytes || 0)}
                              </span>
                            )}
                            <span
                              className={`inline-flex items-center gap-1 rounded-lg px-2 py-0.5 font-bold ${
                                pdf.isPrintable ? 'bg-indigo-50 text-indigo-700' : 'bg-slate-100 text-slate-600'
                              }`}
                            >
                              {pdf.isPrintable ? <Printer className="h-3 w-3" /> : <ShieldCheck className="h-3 w-3" />}
                              {pdf.isPrintable ? 'Printable' : 'Protected'}
                            </span>
                          </div>
                        </div>

                        <div className="mt-4 flex items-center gap-2 border-t border-slate-100 pt-3">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setSelectedBook(pdf);
                            }}
                            className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#0B1942] py-2 text-xs font-extrabold text-white hover:bg-[#1A2D66] cursor-pointer"
                          >
                            <BookOpen className="h-3.5 w-3.5" /> Zoom &amp; Enter Book
                          </button>
                          {onShare && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                onShare(
                                  'PDF Study Book',
                                  window.location.pathname + window.location.search,
                                  `Read "${pdf.title}" by ${pdf.authorName} in ELTNOY PDF Mart FlipBook:`,
                                );
                              }}
                              title="Share FlipBook"
                              className="inline-flex items-center justify-center rounded-xl border border-slate-200 bg-white p-2 text-slate-700 hover:border-purple-300 hover:text-[#6D28D9] cursor-pointer"
                            >
                              <Share2 className="h-4 w-4" />
                            </button>
                          )}
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ==================== ZOOMED 3D FRONT COVER PREVIEW MODAL ==================== */}
      {selectedBook && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Preview ${selectedBook.title}`}
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-xs"
          onClick={() => setSelectedBook(null)}
        >
          <div
            className="relative grid w-full max-w-2xl grid-cols-1 overflow-hidden rounded-3xl border border-white/15 bg-white shadow-2xl sm:grid-cols-[260px_minmax(0,1fr)]"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setSelectedBook(null)}
              aria-label="Close cover preview"
              className="absolute right-3 top-3 z-20 rounded-xl bg-slate-100 p-1.5 text-slate-500 hover:bg-slate-200 hover:text-slate-800 cursor-pointer"
            >
              <X className="h-4.5 w-4.5" />
            </button>

            {/* Left 3D Zoomed Front Cover Stage */}
            <div
              className="flex items-center justify-center bg-gradient-to-br from-[#1E1410] via-[#2B1D16] to-[#0B1942] p-6"
              style={{ perspective: '1200px' }}
            >
              <div style={{ transform: 'rotateY(-12deg) scale(1.02)' }} className="transition-transform duration-300 hover:scale-105">
                <BookCover3D book={selectedBook} size="lg" active />
              </div>
            </div>

            {/* Right Book Info + "Enter the Book" CTA */}
            <div className="flex flex-col justify-between p-6">
              <div className="space-y-3">
                <div className="flex flex-wrap items-center gap-1.5 pr-7">
                  <span className="rounded-full bg-purple-100 px-2.5 py-0.5 text-[10px] font-black uppercase tracking-wider text-[#6D28D9]">
                    {selectedBook.subject}
                  </span>
                  {selectedBook.batchName && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-[10px] font-black text-amber-800">
                      <Folder className="h-3 w-3" /> {selectedBook.batchName}
                    </span>
                  )}
                  <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-[10px] font-black text-emerald-800">
                    {selectedBook.priceInr > 0 ? `₹${selectedBook.priceInr}` : 'FREE'}
                  </span>
                </div>

                <div>
                  <h3 className="text-lg font-black leading-snug text-[#0B1942]">
                    {selectedBook.title}
                  </h3>
                  <p className="mt-1 inline-flex items-center gap-1.5 text-xs font-bold text-slate-600">
                    <User className="h-3.5 w-3.5 text-[#6D28D9]" /> {selectedBook.authorName}
                  </p>
                </div>

                <p className="text-xs leading-relaxed text-slate-600">
                  {selectedBook.description ||
                    `Official protected FlipBook study material published by ${channelName} on ELTNOY Technology.`}
                </p>

                <div className="flex flex-wrap items-center gap-2 pt-1 text-[11px]">
                  <span className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1 font-bold text-emerald-800">
                    <ShieldCheck className="h-3.5 w-3.5" /> Web Download Disabled
                  </span>
                  <span
                    className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 font-bold ${
                      selectedBook.isPrintable
                        ? 'border-indigo-200 bg-indigo-50 text-indigo-700'
                        : 'border-amber-200 bg-amber-50 text-amber-800'
                    }`}
                  >
                    {selectedBook.isPrintable ? <Printer className="h-3.5 w-3.5" /> : <Lock className="h-3.5 w-3.5" />}
                    {selectedBook.isPrintable ? 'Print Allowed' : 'Print Locked'}
                  </span>
                  {Boolean(selectedBook.sizeBytes) && (
                    <span className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 font-bold text-slate-600">
                      <HardDrive className="h-3.5 w-3.5" /> {formatBytes(selectedBook.sizeBytes || 0)}
                    </span>
                  )}
                </div>
              </div>

              <div className="mt-6 flex items-center gap-2.5 border-t border-slate-100 pt-4">
                <button
                  type="button"
                  onClick={() => {
                    const bookToRead = selectedBook;
                    setSelectedBook(null);
                    setReadingBook(bookToRead);
                  }}
                  className="inline-flex flex-1 items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-[#0B1942] via-[#312E81] to-[#6D28D9] px-5 py-3 text-xs font-black text-white shadow-md transition hover:brightness-110 cursor-pointer"
                >
                  <BookOpen className="h-4 w-4 text-amber-300" /> Enter the Book
                </button>
                {onShare && (
                  <button
                    type="button"
                    onClick={() =>
                      onShare(
                        'PDF Study Book',
                        window.location.pathname + window.location.search,
                        `Read "${selectedBook.title}" by ${selectedBook.authorName} in ELTNOY PDF Mart FlipBook:`,
                      )
                    }
                    title="Share Book"
                    className="inline-flex items-center justify-center rounded-2xl border border-slate-200 bg-white p-3 text-slate-700 hover:border-purple-300 hover:text-[#6D28D9] cursor-pointer"
                  >
                    <Share2 className="h-4 w-4" />
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ==================== PROTECTED 3D FLIPBOOK READER ==================== */}
      {readingBook && (
        <PdfFlipbookViewer
          pdfId={readingBook.rawPdfId}
          title={readingBook.title}
          authorName={readingBook.authorName}
          subject={readingBook.subject}
          description={readingBook.description}
          fileUrl={readingBook.fileUrl}
          priceInr={readingBook.priceInr}
          sizeBytes={readingBook.sizeBytes}
          academyName={channelName}
          isPrintable={readingBook.isPrintable}
          onClose={() => setReadingBook(null)}
        />
      )}
    </section>
  );
};
