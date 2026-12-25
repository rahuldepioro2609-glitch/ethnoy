import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowUpDown,
  BookOpen,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Edit3,
  ExternalLink,
  Eye,
  EyeOff,
  FileText,
  FileUp,
  HardDrive,
  IndianRupee,
  LayoutGrid,
  List,
  Lock,
  Maximize2,
  Minimize2,
  Plus,
  Printer,
  Search,
  Share2,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Trash2,
  Upload,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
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

const SUBJECT_THEMES: Array<{ keywords: string[]; gradient: string; badge: string; accent: string }> = [
  {
    keywords: ['math', 'quant', 'aptitude', 'algebra', 'geometry'],
    gradient: 'from-[#0F172A] via-[#1E3A8A] to-[#2563EB]',
    badge: 'bg-blue-50 text-blue-700 border-blue-200',
    accent: 'text-blue-200',
  },
  {
    keywords: ['science', 'physics', 'chem', 'bio', 'neet', 'jee'],
    gradient: 'from-[#064E3B] via-[#0F766E] to-[#0D9488]',
    badge: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    accent: 'text-emerald-200',
  },
  {
    keywords: ['gs', 'gk', 'history', 'polity', 'geo', 'upsc', 'psc', 'current'],
    gradient: 'from-[#451A03] via-[#92400E] to-[#B45309]',
    badge: 'bg-amber-50 text-amber-800 border-amber-200',
    accent: 'text-amber-200',
  },
  {
    keywords: ['english', 'hindi', 'sanskrit', 'grammar', 'ctet', 'tet'],
    gradient: 'from-[#4C1D95] via-[#6D28D9] to-[#7C3AED]',
    badge: 'bg-purple-50 text-purple-700 border-purple-200',
    accent: 'text-purple-200',
  },
  {
    keywords: ['reason', 'computer', 'ssc', 'rail', 'bank'],
    gradient: 'from-[#1E1B4B] via-[#312E81] to-[#4338CA]',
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
 * PROTECTED 3D BOOK-STYLE FLIPBOOK VIEWER (NO WEB DOWNLOAD, WATERMARK, AD SLOTS)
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
        window.setTimeout(() => setFlipDir(null), 320);
      }
      setCurrentPage(clamped);
      setPageInput(String(clamped));
    },
    [effectiveSpread, pageCount],
  );

  const handlePrev = useCallback(() => {
    if (currentPage <= 1) return;
    goToPage(currentPage - stepSize, 'prev');
  }, [currentPage, goToPage, stepSize]);

  const handleNext = useCallback(() => {
    if (currentPage + stepSize > pageCount) return;
    goToPage(currentPage + stepSize, 'next');
  }, [currentPage, goToPage, pageCount, stepSize]);

  // Preload next 2 pages for smooth book flipping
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
        handleNext();
      } else if (e.key === 'ArrowLeft' || e.key === 'PageUp') {
        e.preventDefault();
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
      className="fixed inset-0 z-50 flex flex-col bg-slate-950/92 text-white select-none backdrop-blur-xs"
    >
      <style>{`
        @keyframes eltnoyFlipNext {
          0% { transform: perspective(1800px) rotateY(-12deg) scale(0.985); opacity: 0.72; }
          100% { transform: perspective(1800px) rotateY(0deg) scale(1); opacity: 1; }
        }
        @keyframes eltnoyFlipPrev {
          0% { transform: perspective(1800px) rotateY(12deg) scale(0.985); opacity: 0.72; }
          100% { transform: perspective(1800px) rotateY(0deg) scale(1); opacity: 1; }
        }
        .eltnoy-flip-next { animation: eltnoyFlipNext 0.32s cubic-bezier(0.22, 1, 0.36, 1); }
        .eltnoy-flip-prev { animation: eltnoyFlipPrev 0.32s cubic-bezier(0.22, 1, 0.36, 1); }
      `}</style>

      {/* Top Reader Toolbar */}
      <header className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 bg-[#0B1942] px-4 py-2.5 shadow-md">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="inline-flex items-center gap-1 rounded-full bg-purple-500/25 px-2.5 py-0.5 text-[10px] font-black uppercase tracking-wider text-purple-200">
              <BookOpen className="h-3 w-3" /> Flipbook Reader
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
          <h3 className="mt-0.5 truncate text-xs font-black sm:text-sm">{title}</h3>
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

      {/* Centered 3D Book-Style Flipbook Stage */}
      <main className="relative flex flex-1 flex-col items-center justify-center overflow-auto px-3 py-3 sm:px-6">
        {loadingMeta ? (
          <div className="flex flex-col items-center justify-center gap-3 text-center">
            <div className="h-10 w-10 animate-spin rounded-full border-4 border-indigo-400/30 border-t-indigo-400" />
            <p className="text-xs font-bold text-indigo-100">Opening protected flipbook pages…</p>
          </div>
        ) : hasStoredPdf && pdfId && pageCount > 0 ? (
          <div className="relative flex w-full max-w-6xl items-center justify-center gap-2 sm:gap-4">
            {/* Prev Page Arrow */}
            <button
              type="button"
              disabled={!canPrev}
              onClick={handlePrev}
              aria-label="Previous page"
              className="z-10 grid h-11 w-11 shrink-0 place-items-center rounded-full border border-white/15 bg-white/10 text-white shadow-lg backdrop-blur-xs transition hover:bg-white/20 disabled:opacity-25 cursor-pointer"
            >
              <ChevronLeft className="h-5 w-5" />
            </button>

            {/* Book Spread Container */}
            <div
              key={`${currentPage}-${effectiveSpread}`}
              style={{ transform: `scale(${zoom / 100})`, transformOrigin: 'center center' }}
              className={`relative flex items-stretch justify-center rounded-2xl bg-slate-900/70 p-2 sm:p-3 shadow-[0_24px_60px_rgba(0,0,0,0.65)] ring-1 ring-white/15 transition-transform duration-200 ${
                flipDir === 'next' ? 'eltnoy-flip-next' : flipDir === 'prev' ? 'eltnoy-flip-prev' : ''
              }`}
            >
              <div className={`grid gap-0 overflow-hidden rounded-xl bg-white shadow-inner ${effectiveSpread === 'double' && rightPageNum ? 'grid-cols-2' : 'grid-cols-1'}`}>
                {visiblePages.map((pNum, idx) => (
                  <div
                    key={pNum}
                    className={`relative flex items-center justify-center bg-white ${
                      effectiveSpread === 'double' && idx === 0 && rightPageNum
                        ? 'border-r border-slate-300 shadow-[inset_-14px_0_24px_-14px_rgba(15,23,42,0.28)]'
                        : effectiveSpread === 'double' && idx === 1
                          ? 'shadow-[inset_14px_0_24px_-14px_rgba(15,23,42,0.28)]'
                          : ''
                    }`}
                  >
                    {pageImgError[pNum] ? (
                      <div className="flex h-[56vh] w-[38vw] max-w-[440px] flex-col items-center justify-center p-6 text-center text-slate-500">
                        <FileText className="h-8 w-8 text-slate-300" />
                        <p className="mt-2 text-xs font-bold">Page {pNum} could not be rendered.</p>
                      </div>
                    ) : (
                      <img
                        src={`/api/public/mcq-studio/pdf-mart/${encodeURIComponent(pdfId)}/page/${pNum}`}
                        alt={`${title} — Page ${pNum}`}
                        draggable={false}
                        onError={() => setPageImgError((prev) => ({ ...prev, [pNum]: true }))}
                        className="pointer-events-none block max-h-[60vh] w-auto max-w-[82vw] sm:max-w-[44vw] object-contain select-none"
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
            </div>

            {/* Next Page Arrow */}
            <button
              type="button"
              disabled={!canNext}
              onClick={handleNext}
              aria-label="Next page"
              className="z-10 grid h-11 w-11 shrink-0 place-items-center rounded-full border border-white/15 bg-white/10 text-white shadow-lg backdrop-blur-xs transition hover:bg-white/20 disabled:opacity-25 cursor-pointer"
            >
              <ChevronRight className="h-5 w-5" />
            </button>
          </div>
        ) : (
          /* Protected Centered Fallback Frame for External PDF / Drive Links */
          <div className="relative flex h-[62vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-white/15 bg-white shadow-2xl">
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

      {/* Bottom Flipbook Controls Bar */}
      {hasStoredPdf && pageCount > 0 && (
        <div className="flex flex-wrap items-center justify-center gap-3 border-t border-white/10 bg-[#0B1942]/95 px-4 py-2 text-xs">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={!canPrev}
              onClick={handlePrev}
              className="inline-flex items-center gap-1 rounded-lg bg-white/10 px-2.5 py-1 text-[11px] font-extrabold hover:bg-white/20 disabled:opacity-35 cursor-pointer"
            >
              <ChevronLeft className="h-3.5 w-3.5" /> Prev
            </button>
            <form
              onSubmit={(e) => {
                e.preventDefault();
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
              onClick={handleNext}
              className="inline-flex items-center gap-1 rounded-lg bg-white/10 px-2.5 py-1 text-[11px] font-extrabold hover:bg-white/20 disabled:opacity-35 cursor-pointer"
            >
              Next <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>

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
export interface PdfMartTeacherWorkspaceProps {
  items: McqPdfMartItem[];
  academyName?: string;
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
  onUploadPdf: () => Promise<boolean>;
  onCreateLink: () => Promise<boolean>;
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
    },
  ) => Promise<boolean>;
  onDeleteItem: (itemId: string) => Promise<void>;
  onNotify: (type: 'ok' | 'err', msg: string) => void;
}

export const PdfMartTeacherWorkspace: React.FC<PdfMartTeacherWorkspaceProps> = ({
  items,
  academyName,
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
  const [priceFilter, setPriceFilter] = useState<'all' | 'free' | 'paid'>('all');
  const [sortBy, setSortBy] = useState<'newest' | 'price-asc' | 'price-desc' | 'title'>('newest');
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');

  const [addModalOpen, setAddModalOpen] = useState(false);
  const [dragActive, setDragActive] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [previewItem, setPreviewItem] = useState<McqPdfMartItem | null>(null);

  const [editingItem, setEditingItem] = useState<McqPdfMartItem | null>(null);
  const [editTitle, setEditTitle] = useState('');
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
      if (priceFilter === 'free' && it.defaultPricePaise > 0) return false;
      if (priceFilter === 'paid' && it.defaultPricePaise <= 0) return false;
      if (!q) return true;
      return (
        it.title.toLowerCase().includes(q) ||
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
  }, [items, searchQuery, subjectFilter, priceFilter, sortBy]);

  const openEditModal = (item: McqPdfMartItem) => {
    setEditingItem(item);
    setEditTitle(item.title);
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
    const ok = martMode === 'upload' ? await onUploadPdf() : await onCreateLink();
    if (ok) setAddModalOpen(false);
  };

  const priceNum = Math.max(0, Number(martPriceInr) || 0);
  const feeNum = Math.round(priceNum * (MCQ_PLATFORM_COMMISSION_PERCENT / 100) * 100) / 100;
  const teacherShareNum = Math.round((priceNum - feeNum) * 100) / 100;

  return (
    <div className="space-y-5">
      {/* Storefront Hero Header */}
      <div className="relative overflow-hidden rounded-3xl border border-slate-200 bg-gradient-to-r from-[#0B1942] via-[#1E1B4B] to-[#3B1764] p-6 text-white shadow-sm">
        <div className="pointer-events-none absolute -right-12 -top-12 h-48 w-48 rounded-full bg-purple-400/20 blur-3xl" />
        <div className="relative flex flex-wrap items-center justify-between gap-4">
          <div className="max-w-xl">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-0.5 text-[10px] font-black uppercase tracking-wider text-purple-100">
              <Sparkles className="h-3 w-3 text-emerald-300" /> Digital Notes &amp; PDF Storefront
            </span>
            <h1 className="mt-2 text-2xl font-black tracking-tight">PDF Mart Library</h1>
            <p className="mt-1 text-xs leading-relaxed text-indigo-100/90">
              Publish formula sheets, chapter notes, and PYQ booklets with automatic server-side PDF compression and a transparent 90% creator payout.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setAddModalOpen(true)}
            className="inline-flex items-center gap-2 rounded-2xl bg-white px-5 py-3 text-xs font-black text-[#0B1942] shadow-md transition hover:bg-purple-50 cursor-pointer"
          >
            <Plus className="h-4 w-4 text-[#6D28D9]" /> Add PDF Material
          </button>
        </div>

        {/* 4 Clean KPI Cards */}
        <div className="relative mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-2xl border border-white/15 bg-white/10 px-4 py-3 backdrop-blur-xs">
            <p className="text-[10px] font-bold uppercase tracking-wider text-indigo-200">Total Materials</p>
            <p className="mt-1 text-xl font-black">{items.length}</p>
            <p className="text-[10px] text-emerald-200">{stats.activeCount} live on channel</p>
          </div>
          <div className="rounded-2xl border border-white/15 bg-white/10 px-4 py-3 backdrop-blur-xs">
            <p className="text-[10px] font-bold uppercase tracking-wider text-indigo-200">Catalog Split</p>
            <p className="mt-1 text-xl font-black">
              {stats.freeCount} <span className="text-xs font-bold text-indigo-200">Free</span> · {stats.paidCount}{' '}
              <span className="text-xs font-bold text-indigo-200">Paid</span>
            </p>
            <p className="text-[10px] text-indigo-200">Reusable across live classes</p>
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
              placeholder="Search PDFs by title, subject, or topic..."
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

        {/* Subject Pills */}
        {subjects.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5 border-t border-slate-100 pt-2.5">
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
          <h2 className="mt-4 text-base font-black text-[#0B1942]">Launch Your PDF Mart</h2>
          <p className="mx-auto mt-1.5 max-w-md text-xs leading-relaxed text-slate-500">
            Upload your coaching notes, formula sheets, or solved PYQ PDFs (up to 150 MB). Large PDFs are auto-compressed on our server and instantly appear on your public channel storefront.
          </p>
          <button
            type="button"
            onClick={() => setAddModalOpen(true)}
            className="mt-5 inline-flex items-center gap-2 rounded-2xl bg-[#6D28D9] px-5 py-2.5 text-xs font-extrabold text-white shadow-sm hover:bg-[#5B21B6] cursor-pointer"
          >
            <Upload className="h-4 w-4" /> Upload Your First PDF
          </button>
        </div>
      ) : filteredItems.length === 0 ? (
        <div className="rounded-3xl border border-slate-200 bg-white p-10 text-center">
          <p className="text-sm font-black text-[#0B1942]">No matching PDFs found</p>
          <p className="mt-1 text-xs text-slate-500">Try clearing your search or changing the subject/price filter.</p>
          <button
            type="button"
            onClick={() => {
              setSearchQuery('');
              setSubjectFilter('ALL');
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
                {/* Visual Document Cover Header */}
                <div className={`relative bg-gradient-to-br ${theme.gradient} p-4 text-white`}>
                  <div className="flex items-start justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 rounded-lg bg-white/15 px-2.5 py-1 text-[10px] font-black uppercase tracking-wider backdrop-blur-xs">
                      <FileText className="h-3 w-3" /> {item.subject || 'General'}
                    </span>
                    <button
                      type="button"
                      disabled={martBusy}
                      onClick={() => void onUpdateItem(item.id, { isActive: !isActive })}
                      title={isActive ? 'Visible on channel — click to hide' : 'Hidden from channel — click to publish'}
                      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-black backdrop-blur-xs transition cursor-pointer ${
                        isActive
                          ? 'bg-emerald-400/25 text-emerald-100 hover:bg-emerald-400/35'
                          : 'bg-slate-950/50 text-slate-200 hover:bg-slate-950/70'
                      }`}
                    >
                      {isActive ? <Eye className="h-3 w-3" /> : <EyeOff className="h-3 w-3" />}
                      {isActive ? 'Live' : 'Hidden'}
                    </button>
                  </div>

                  <div className="mt-4 flex items-end justify-between gap-2">
                    <div className="min-w-0">
                      <p className={`text-[10px] font-bold uppercase tracking-wider ${theme.accent}`}>
                        PDF Study Material
                      </p>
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
                      <Eye className="h-3.5 w-3.5" /> Preview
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
          <table className="w-full min-w-[700px] text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 text-[10.5px] font-black uppercase tracking-wider text-slate-500">
              <tr>
                <th className="px-4 py-3">Document</th>
                <th className="px-4 py-3">Subject</th>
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
                        <div className={`grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-gradient-to-br ${theme.gradient} text-white`}>
                          <FileText className="h-4 w-4" />
                        </div>
                        <div className="min-w-0">
                          <p className="truncate font-black text-[#0B1942]">{item.title}</p>
                          <p className="truncate text-[11px] text-slate-500">{item.description || 'PDF study material'}</p>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <span className={`inline-block rounded-full border px-2.5 py-0.5 text-[10px] font-extrabold ${theme.badge}`}>
                        {item.subject || 'General'}
                      </span>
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
                          {isActive ? 'Live' : 'Hidden'}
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
                          Preview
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
            className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-3xl border border-slate-200 bg-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
              <div>
                <h2 className="flex items-center gap-2 text-base font-black text-[#0B1942]">
                  <ShoppingBag className="h-4.5 w-4.5 text-[#6D28D9]" /> Add Material to PDF Mart
                </h2>
                <p className="mt-0.5 text-[11px] text-slate-500">
                  Auto-compressed PDF upload (up to 150 MB) or external Drive link.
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
                      Supports PDFs up to 150 MB. Automatically compressed for fast mobile downloads.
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

              {/* Title & Subject */}
              <div className="space-y-3">
                <div>
                  <label className="text-[11px] font-bold text-slate-600">Material Title *</label>
                  <input
                    value={martTitle}
                    onChange={(e) => setMartTitle(e.target.value)}
                    placeholder="e.g., Complete Physics Formula Sheet 2026"
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-xs font-semibold focus:border-[#6D28D9] focus:outline-none"
                  />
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
                    placeholder="What chapters or exam topics does this PDF cover?"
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
                {/* Per-PDF Print Permission Toggle (Web Download Always Disabled) */}
                <div className="flex items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-slate-50 px-3.5 py-2.5">
                  <div className="min-w-0">
                    <p className="text-[11px] font-black text-[#0B1942]">Allow Students to Print</p>
                    <p className="text-[10px] text-slate-500">
                      Web downloads are always disabled in Flipbook Reader. Enable only if students may print this PDF.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setMartPrintable(!martPrintable)}
                    className={`shrink-0 inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-[11px] font-extrabold transition cursor-pointer ${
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
                    ? 'Upload & Publish to PDF Mart'
                    : 'Save & Publish Link'}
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
            className="w-full max-w-md rounded-3xl border border-slate-200 bg-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
              <h2 className="text-sm font-black text-[#0B1942]">Edit PDF Details</h2>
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
                    {editActive ? 'Live on Channel' : 'Hidden'}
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
 * 2. STUDENT-FACING CHANNEL — PDF MART STOREFRONT
 * ========================================================================== */
export interface PdfMartStudentStorefrontProps {
  channelName: string;
  pdfMartItems: McqPdfMartItem[];
  sessionNotes: McqNoteItem[];
  onShare?: (label: string, path: string, text: string) => void;
}

interface UnifiedStudentPdf {
  id: string;
  rawPdfId?: string;
  title: string;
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

export const PdfMartStudentStorefront: React.FC<PdfMartStudentStorefrontProps> = ({
  channelName,
  pdfMartItems,
  sessionNotes,
  onShare,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [subjectFilter, setSubjectFilter] = useState('ALL');
  const [priceFilter, setPriceFilter] = useState<'all' | 'free' | 'paid'>('all');
  const [previewPdf, setPreviewPdf] = useState<UnifiedStudentPdf | null>(null);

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
  }, [pdfMartItems, sessionNotes]);

  const subjects = useMemo(
    () => Array.from(new Set(allPdfs.map((p) => p.subject).filter(Boolean))),
    [allPdfs],
  );

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return allPdfs.filter((p) => {
      if (subjectFilter !== 'ALL' && p.subject !== subjectFilter) return false;
      if (priceFilter === 'free' && p.priceInr > 0) return false;
      if (priceFilter === 'paid' && p.priceInr <= 0) return false;
      if (!q) return true;
      return (
        p.title.toLowerCase().includes(q) ||
        p.subject.toLowerCase().includes(q) ||
        p.description.toLowerCase().includes(q)
      );
    });
  }, [allPdfs, searchQuery, subjectFilter, priceFilter]);

  return (
    <section className="space-y-5">
      {/* Clean Storefront Header */}
      <div className="rounded-3xl border border-slate-200 bg-gradient-to-r from-[#0B1942] via-[#172554] to-[#312E81] p-5 text-white shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-400/20 px-2.5 py-0.5 text-[10px] font-black uppercase tracking-wider text-emerald-200">
              <BookOpen className="h-3 w-3" /> Protected Flipbook Library
            </span>
            <h2 className="mt-1.5 text-lg font-black">{channelName} — PDF Mart</h2>
            <p className="mt-0.5 text-xs text-indigo-100/90">
              Read official notes, formula sheets &amp; solved booklets in our book-style 3D Flipbook Reader.
            </p>
          </div>
          <div className="rounded-2xl border border-white/15 bg-white/10 px-4 py-2 text-right backdrop-blur-xs">
            <p className="text-[10px] font-bold uppercase tracking-wider text-indigo-200">Library</p>
            <p className="text-base font-black text-emerald-300">{allPdfs.length} Books</p>
          </div>
        </div>
      </div>

      {/* Search & Filters */}
      {allPdfs.length > 0 && (
        <div className="space-y-2.5 rounded-2xl border border-slate-200 bg-white p-3.5 shadow-2xs">
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="relative min-w-[200px] flex-1 max-w-md">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search study notes or chapters..."
                className="w-full rounded-xl border border-slate-200 bg-slate-50/70 py-1.5 pl-8 pr-3 text-xs focus:border-[#6D28D9] focus:bg-white focus:outline-none"
              />
            </div>

            <div className="inline-flex rounded-xl bg-slate-100 p-1">
              {(['all', 'free', 'paid'] as const).map((pf) => (
                <button
                  key={pf}
                  type="button"
                  onClick={() => setPriceFilter(pf)}
                  className={`rounded-lg px-3 py-1 text-[11px] font-extrabold capitalize cursor-pointer ${
                    priceFilter === pf ? 'bg-white text-[#0B1942] shadow-2xs' : 'text-slate-600'
                  }`}
                >
                  {pf}
                </button>
              ))}
            </div>
          </div>

          {subjects.length > 1 && (
            <div className="flex flex-wrap items-center gap-1.5 border-t border-slate-100 pt-2">
              <button
                type="button"
                onClick={() => setSubjectFilter('ALL')}
                className={`rounded-full px-3 py-1 text-[11px] font-extrabold cursor-pointer ${
                  subjectFilter === 'ALL' ? 'bg-[#0B1942] text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                All ({allPdfs.length})
              </button>
              {subjects.map((subj) => (
                <button
                  key={subj}
                  type="button"
                  onClick={() => setSubjectFilter(subj)}
                  className={`rounded-full px-3 py-1 text-[11px] font-extrabold cursor-pointer ${
                    subjectFilter === subj ? 'bg-[#6D28D9] text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  {subj}
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* PDF Cards Grid */}
      {allPdfs.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-slate-200 bg-white p-12 text-center">
          <FileText className="mx-auto h-10 w-10 text-slate-300" />
          <p className="mt-3 text-sm font-black text-[#0B1942]">No Study PDFs Published Yet</p>
          <p className="mt-1 text-xs text-slate-500">Check back soon for notes and study booklets from {channelName}.</p>
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-xs text-slate-500">
          No PDFs match your current search or filter.
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((pdf) => {
            const theme = getSubjectTheme(pdf.subject);
            return (
              <article
                key={pdf.id}
                className="group flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xs transition hover:-translate-y-0.5 hover:shadow-md"
              >
                <div className={`bg-gradient-to-br ${theme.gradient} p-4 text-white`}>
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1 rounded-lg bg-white/15 px-2.5 py-0.5 text-[10px] font-black uppercase tracking-wider">
                      <FileText className="h-3 w-3" /> {pdf.subject}
                    </span>
                    <span className="rounded-lg bg-white/95 px-2.5 py-0.5 text-xs font-black text-[#0B1942]">
                      {pdf.priceInr > 0 ? `₹${pdf.priceInr}` : 'FREE'}
                    </span>
                  </div>
                  <h3 className="mt-3 line-clamp-2 text-sm font-black leading-snug">{pdf.title}</h3>
                </div>

                <div className="flex flex-1 flex-col justify-between p-4">
                  <div>
                    {pdf.description ? (
                      <p className="line-clamp-2 text-xs leading-relaxed text-slate-600">{pdf.description}</p>
                    ) : (
                      <p className="text-[11px] text-slate-400">Official study material by {channelName}</p>
                    )}
                    <div className="mt-2.5 flex flex-wrap items-center gap-2 text-[10.5px]">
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
                        {pdf.isPrintable ? 'Flipbook · Printable' : 'Protected Flipbook'}
                      </span>
                      {pdf.createdAt && (
                        <span className="font-semibold text-slate-400">{formatDateShort(pdf.createdAt)}</span>
                      )}
                    </div>
                  </div>

                  <div className="mt-4 flex items-center gap-2 border-t border-slate-100 pt-3">
                    <button
                      type="button"
                      onClick={() => setPreviewPdf(pdf)}
                      className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#0B1942] py-2 text-xs font-extrabold text-white hover:bg-[#1A2D66] cursor-pointer"
                    >
                      <BookOpen className="h-3.5 w-3.5" /> Open Flipbook
                    </button>
                    {onShare && (
                      <button
                        type="button"
                        onClick={() =>
                          onShare(
                            'PDF Study Material',
                            window.location.pathname + window.location.search,
                            `Read "${pdf.title}" by ${channelName} in ELTNOY PDF Mart Flipbook:`,
                          )
                        }
                        title="Share Flipbook"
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

      {previewPdf && (
        <PdfFlipbookViewer
          pdfId={previewPdf.rawPdfId}
          title={previewPdf.title}
          subject={previewPdf.subject}
          description={previewPdf.description}
          fileUrl={previewPdf.fileUrl}
          priceInr={previewPdf.priceInr}
          sizeBytes={previewPdf.sizeBytes}
          academyName={channelName}
          isPrintable={previewPdf.isPrintable}
          onClose={() => setPreviewPdf(null)}
        />
      )}
    </section>
  );
};
