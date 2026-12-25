import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Bookmark,
  BookmarkCheck,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  Download,
  FileText,
  Layers,
  ListTree,
  Lock,
  Maximize2,
  Minimize2,
  Moon,
  Pause,
  Play,
  Printer,
  ScrollText,
  Search,
  ShoppingCart,
  Sun,
  Trash2,
  Volume2,
  VolumeX,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type { McqPdfBookmark } from '../types';
import { COPY_PROTECTION_HONEST_NOTE, formatBytes, playPageTurnSound } from './pdfMartUtils';

export interface PdfFlipbookReaderProps {
  pdfId?: string;
  title: string;
  authorName?: string;
  subject: string;
  description?: string;
  fileUrl: string;
  priceInr: number;
  sizeBytes?: number;
  academyName: string;
  isPrintable?: boolean;
  allowDownload?: boolean;
  isTeacherPreview?: boolean;
  initialPage?: number;
  onRequestPurchase?: () => void;
  onProgressChange?: (currentPage: number, totalPages: number) => void;
  onClose: () => void;
}

type SidebarTab = 'none' | 'thumbnails' | 'toc' | 'search' | 'bookmarks';
type ReaderMode = 'flipbook' | 'scroll';
type ReaderTheme = 'wood' | 'cream' | 'midnight' | 'light';

const READER_BACKGROUNDS: Record<ReaderTheme, { label: string; swatch: string; stageClass: string; stageStyle?: React.CSSProperties; isDark: boolean; bookFrame: string }> = {
  wood: {
    label: 'Library Wood',
    swatch: '#5C3A21',
    stageClass: 'text-amber-50',
    stageStyle: {
      backgroundImage: 'radial-gradient(ellipse at 50% 35%, rgba(146, 98, 57, 0.42) 0%, rgba(58, 35, 20, 0.94) 68%, #21130A 100%)',
    },
    isDark: true,
    bookFrame: 'border-[#7C5233]/70 bg-gradient-to-b from-[#3E2414] via-[#2C180D] to-[#1E1008] shadow-[0_28px_70px_rgba(0,0,0,0.65)]',
  },
  cream: {
    label: 'Warm Paper',
    swatch: '#EFE6D5',
    stageClass: 'text-[#2C241B]',
    stageStyle: {
      backgroundImage: 'radial-gradient(circle at 50% 30%, #FAF5EB 0%, #EFE6D5 65%, #E4D7BF 100%)',
    },
    isDark: false,
    bookFrame: 'border-[#CBB89D] bg-gradient-to-b from-[#7B5E42] via-[#5E452F] to-[#4A3523] shadow-[0_24px_60px_rgba(68,45,20,0.28)]',
  },
  midnight: {
    label: 'Midnight',
    swatch: '#131D42',
    stageClass: 'text-white',
    stageStyle: {
      backgroundImage: 'radial-gradient(ellipse at 50% 25%, rgba(124, 58, 237, 0.25) 0%, rgba(16, 27, 63, 0.96) 60%, #070D1F 100%)',
    },
    isDark: true,
    bookFrame: 'border-white/20 bg-gradient-to-b from-[#1A2756] via-[#101B3F] to-[#0B1228] shadow-[0_28px_70px_rgba(0,0,0,0.7)]',
  },
  light: {
    label: 'Clean Studio',
    swatch: '#F7F8FC',
    stageClass: 'bg-[#F7F8FC] text-[#172033]',
    isDark: false,
    bookFrame: 'border-slate-300 bg-gradient-to-b from-[#334155] via-[#1E293B] to-[#0F172A] shadow-[0_24px_55px_rgba(15,23,42,0.22)]',
  },
};

interface SearchMatch {
  page: number;
  snippet: string;
}

function toEmbeddableExternalUrl(rawUrl: string): string {
  const u = (rawUrl || '').trim();
  if (!u) return '';
  const driveMatch = u.match(/drive\.google\.com\/file\/d\/([^/?#]+)/i);
  if (driveMatch?.[1]) return `https://drive.google.com/file/d/${driveMatch[1]}/preview`;
  const base = u.split('#')[0];
  return `${base}#toolbar=0&navpanes=0`;
}

function localProgressKey(pdfId: string) {
  return `eltnoy_pdf_progress_${pdfId}`;
}

function localBookmarksKey(pdfId: string) {
  return `eltnoy_pdf_bookmarks_${pdfId}`;
}

export const PdfFlipbookReader: React.FC<PdfFlipbookReaderProps> = ({
  pdfId,
  title,
  authorName,
  subject,
  description,
  fileUrl,
  priceInr,
  sizeBytes,
  academyName,
  isPrintable = false,
  allowDownload = false,
  isTeacherPreview = false,
  initialPage,
  onRequestPurchase,
  onProgressChange,
  onClose,
}) => {
  const modalRef = useRef<HTMLDivElement | null>(null);
  const touchStartXRef = useRef<number | null>(null);
  const progressTimerRef = useRef<number | null>(null);
  const flipTimerRef = useRef<number | null>(null);

  const [loadingMeta, setLoadingMeta] = useState(Boolean(pdfId));
  const [loadError, setLoadError] = useState('');
  const [hasStoredPdf, setHasStoredPdf] = useState(false);
  const [pageCount, setPageCount] = useState(0);
  const [resolvedAcademy, setResolvedAcademy] = useState(academyName || 'ELTNOY Academy');
  const [resolvedPrintable, setResolvedPrintable] = useState(Boolean(isPrintable));
  const [resolvedDownloadable, setResolvedDownloadable] = useState(Boolean(allowDownload));
  const [hasFullAccess, setHasFullAccess] = useState(isTeacherPreview || priceInr <= 0);
  const [maxAllowedPage, setMaxAllowedPage] = useState<number | null>(null);

  const [currentPage, setCurrentPage] = useState(initialPage && initialPage > 0 ? initialPage : 1);
  const [pageInput, setPageInput] = useState(String(initialPage && initialPage > 0 ? initialPage : 1));
  const [zoom, setZoom] = useState(100);
  const [isMobile, setIsMobile] = useState(() => (typeof window !== 'undefined' ? window.innerWidth < 768 : false));
  const [spreadMode, setSpreadMode] = useState<'double' | 'single'>('double');
  const [readerMode, setReaderMode] = useState<ReaderMode>('flipbook');
  const [readerTheme, setReaderTheme] = useState<ReaderTheme>('wood');
  const [soundEnabled, setSoundEnabled] = useState(false);
  const [flipDir, setFlipDir] = useState<'next' | 'prev' | null>(null);
  const [autoFlip, setAutoFlip] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [sidebarTab, setSidebarTab] = useState<SidebarTab>('none');
  const [notice, setNotice] = useState('');
  const [pageImgError, setPageImgError] = useState<Record<number, boolean>>({});
  const [reducedMotion, setReducedMotion] = useState(false);

  // Search state
  const [searchQuery, setSearchQuery] = useState('');
  const [searchLoading, setSearchLoading] = useState(false);
  const [searchMatches, setSearchMatches] = useState<SearchMatch[]>([]);
  const [searchExecuted, setSearchExecuted] = useState(false);

  // Bookmarks state
  const [bookmarks, setBookmarks] = useState<McqPdfBookmark[]>([]);
  const [bookmarkLabel, setBookmarkLabel] = useState('');

  const effectiveSpread = !isMobile && spreadMode === 'double' && pageCount > 1 && readerMode === 'flipbook' ? 'double' : 'single';
  const stepSize = effectiveSpread === 'double' ? 2 : 1;
  const rightPageNum = effectiveSpread === 'double' && currentPage + 1 <= pageCount ? currentPage + 1 : null;
  const furthestVisiblePage = rightPageNum ?? currentPage;
  const watermarkText = `ELTNOY Technology · ${resolvedAcademy || 'ELTNOY Academy'}`;
  const activeBg = READER_BACKGROUNDS[readerTheme];
  const isDark = activeBg.isDark;

  const showTempNotice = useCallback((msg: string) => {
    setNotice(msg);
    window.setTimeout(() => {
      setNotice((cur) => (cur === msg ? '' : cur));
    }, 3000);
  }, []);

  useEffect(() => {
    const onResize = () => setIsMobile(window.innerWidth < 768);
    window.addEventListener('resize', onResize);
    if (typeof window !== 'undefined' && window.matchMedia) {
      setReducedMotion(window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    }
    return () => window.removeEventListener('resize', onResize);
  }, []);

  useEffect(() => {
    const onFsChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  // Load publication reader metadata + resume progress + bookmarks
  useEffect(() => {
    let cancelled = false;
    if (!pdfId) {
      setLoadingMeta(false);
      setHasStoredPdf(false);
      return;
    }
    setLoadingMeta(true);
    setLoadError('');
    fetch(`/api/public/mcq-studio/pdf-mart/${encodeURIComponent(pdfId)}/pages`, { credentials: 'include' })
      .then(async (r) => {
        if (!r.ok) {
          const err = await r.json().catch(() => ({}));
          throw new Error(err?.error || 'This publication is currently unavailable.');
        }
        return r.json();
      })
      .then((data: {
        hasStoredPdf?: boolean;
        pageCount?: number;
        academyName?: string;
        isPrintable?: boolean;
        allowPrint?: boolean;
        allowDownload?: boolean;
        hasFullAccess?: boolean;
        maxAllowedPage?: number | null;
        readingProgress?: { currentPage: number; progressPercent: number } | null;
        bookmarks?: McqPdfBookmark[];
      }) => {
        if (cancelled) return;
        const total = Math.max(0, Number(data.pageCount ?? 0));
        setHasStoredPdf(Boolean(data.hasStoredPdf && total > 0));
        setPageCount(total);
        if (data.academyName) setResolvedAcademy(data.academyName);
        if (typeof data.allowPrint === 'boolean') setResolvedPrintable(data.allowPrint);
        else if (typeof data.isPrintable === 'boolean') setResolvedPrintable(data.isPrintable);
        if (typeof data.allowDownload === 'boolean') setResolvedDownloadable(data.allowDownload);
        if (typeof data.hasFullAccess === 'boolean') setHasFullAccess(data.hasFullAccess);
        setMaxAllowedPage(data.maxAllowedPage ?? null);

        // Resume reading from server progress or localStorage
        let resumePage = initialPage && initialPage > 0 ? initialPage : 1;
        if (!initialPage && data.readingProgress?.currentPage && data.readingProgress.currentPage > 1) {
          resumePage = data.readingProgress.currentPage;
        } else if (!initialPage) {
          try {
            const saved = Number(window.localStorage.getItem(localProgressKey(pdfId)) || 0);
            if (saved > 1 && saved <= total) resumePage = saved;
          } catch {
            // ignore
          }
        }
        if (total > 0) {
          const clamped = Math.max(1, Math.min(total, resumePage));
          setCurrentPage(clamped);
          setPageInput(String(clamped));
        }

        // Load bookmarks
        if (Array.isArray(data.bookmarks) && data.bookmarks.length > 0) {
          setBookmarks(data.bookmarks);
        } else {
          try {
            const raw = window.localStorage.getItem(localBookmarksKey(pdfId));
            if (raw) {
              const parsed = JSON.parse(raw);
              if (Array.isArray(parsed)) setBookmarks(parsed);
            }
          } catch {
            // ignore
          }
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setHasStoredPdf(false);
          setLoadError(err instanceof Error ? err.message : 'Unable to open publication.');
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingMeta(false);
      });

    return () => {
      cancelled = true;
    };
  }, [pdfId, initialPage]);

  // Persist reading progress (debounced server save + immediate localStorage)
  useEffect(() => {
    if (!pdfId || pageCount <= 0) return;
    try {
      window.localStorage.setItem(localProgressKey(pdfId), String(furthestVisiblePage));
    } catch {
      // ignore
    }
    onProgressChange?.(furthestVisiblePage, pageCount);
    if (progressTimerRef.current) window.clearTimeout(progressTimerRef.current);
    progressTimerRef.current = window.setTimeout(() => {
      fetch(`/api/mcq-studio/pdf-mart/${encodeURIComponent(pdfId)}/progress`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ currentPage: furthestVisiblePage, totalPages: pageCount }),
      }).catch(() => {});
    }, 900);
    return () => {
      if (progressTimerRef.current) window.clearTimeout(progressTimerRef.current);
    };
  }, [pdfId, furthestVisiblePage, pageCount, onProgressChange]);

  const goToPage = useCallback(
    (target: number, dir?: 'next' | 'prev') => {
      if (pageCount <= 0) return;
      let clamped = Math.max(1, Math.min(pageCount, Math.floor(target)));
      if (effectiveSpread === 'double' && clamped % 2 === 0 && clamped > 1) {
        clamped -= 1;
      }
      if (dir && !reducedMotion && readerMode === 'flipbook') {
        if (flipTimerRef.current) window.clearTimeout(flipTimerRef.current);
        setFlipDir(dir);
        flipTimerRef.current = window.setTimeout(() => {
          setFlipDir(null);
          flipTimerRef.current = null;
        }, 620);
      }
      if (dir && soundEnabled) {
        playPageTurnSound();
      }
      setCurrentPage(clamped);
      setPageInput(String(clamped));
    },
    [effectiveSpread, pageCount, reducedMotion, readerMode, soundEnabled],
  );

  const handlePrev = useCallback(() => {
    if (currentPage <= 1) return;
    goToPage(currentPage - stepSize, 'prev');
  }, [currentPage, goToPage, stepSize]);

  const handleNext = useCallback(() => {
    if (currentPage + stepSize > pageCount) return;
    goToPage(currentPage + stepSize, 'next');
  }, [currentPage, goToPage, pageCount, stepSize]);

  // Clear flip animation timer on unmount
  useEffect(() => {
    return () => {
      if (flipTimerRef.current) window.clearTimeout(flipTimerRef.current);
    };
  }, []);

  // Auto-flip timer
  useEffect(() => {
    if (!autoFlip || !hasStoredPdf || pageCount <= 1 || readerMode !== 'flipbook') return;
    const timer = window.setInterval(() => {
      if (currentPage + stepSize > pageCount) setAutoFlip(false);
      else goToPage(currentPage + stepSize, 'next');
    }, 4500);
    return () => window.clearInterval(timer);
  }, [autoFlip, currentPage, goToPage, hasStoredPdf, pageCount, stepSize, readerMode]);

  // Lazy preload ONLY next 2 allowed pages (strict memory efficiency)
  useEffect(() => {
    if (!hasStoredPdf || !pdfId || pageCount <= 0) return;
    const preload = [currentPage + 1, currentPage + 2].filter(
      (p) => p <= pageCount && (maxAllowedPage === null || p <= maxAllowedPage),
    );
    const imgs: HTMLImageElement[] = [];
    preload.forEach((p) => {
      const img = new Image();
      img.src = `/api/public/mcq-studio/pdf-mart/${encodeURIComponent(pdfId)}/page/${p}`;
      imgs.push(img);
    });
    return () => {
      imgs.forEach((img) => {
        img.src = '';
      });
    };
  }, [currentPage, hasStoredPdf, pageCount, pdfId, maxAllowedPage]);

  // Keyboard navigation
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const key = e.key.toLowerCase();
      if ((e.ctrlKey || e.metaKey) && key === 's') {
        e.preventDefault();
        showTempNotice('Book download is disabled in ELTNOY PDF Mart reader.');
        return;
      }
      if ((e.ctrlKey || e.metaKey) && key === 'p' && !resolvedPrintable) {
        e.preventDefault();
        showTempNotice('Printing is disabled by the creator for this publication.');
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
      } else if (e.key === '+' || e.key === '=') {
        setZoom((z) => Math.min(180, z + 15));
      } else if (e.key === '-') {
        setZoom((z) => Math.max(70, z - 15));
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleNext, handlePrev, onClose, resolvedDownloadable, resolvedPrintable, showTempNotice]);

  // Mobile swipe gestures
  const handleTouchStart = (e: React.TouchEvent) => {
    touchStartXRef.current = e.touches[0]?.clientX ?? null;
  };
  const handleTouchEnd = (e: React.TouchEvent) => {
    if (touchStartXRef.current === null || readerMode !== 'flipbook') return;
    const endX = e.changedTouches[0]?.clientX ?? touchStartXRef.current;
    const delta = endX - touchStartXRef.current;
    touchStartXRef.current = null;
    if (Math.abs(delta) < 48) return;
    setAutoFlip(false);
    if (delta < 0) handleNext();
    else handlePrev();
  };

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

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pdfId || searchQuery.trim().length < 2) return;
    setSearchLoading(true);
    setSearchExecuted(true);
    try {
      const res = await fetch(
        `/api/public/mcq-studio/pdf-mart/${encodeURIComponent(pdfId)}/search?q=${encodeURIComponent(searchQuery.trim())}`,
        { credentials: 'include' },
      );
      if (res.ok) {
        const data = (await res.json()) as { matches?: SearchMatch[] };
        setSearchMatches(data.matches ?? []);
      } else {
        setSearchMatches([]);
      }
    } catch {
      setSearchMatches([]);
    } finally {
      setSearchLoading(false);
    }
  };

  const handleAddBookmark = async () => {
    if (!pdfId) return;
    const label = bookmarkLabel.trim() || `Page ${currentPage}`;
    const optimistic: McqPdfBookmark = { id: `local-${Date.now()}`, pdfId, pageNumber: currentPage, label };
    try {
      const res = await fetch(`/api/mcq-studio/pdf-mart/${encodeURIComponent(pdfId)}/bookmarks`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pageNumber: currentPage, label }),
      });
      const saved = res.ok ? ((await res.json()) as { bookmark?: McqPdfBookmark }).bookmark : null;
      const next = [...bookmarks, saved || optimistic].sort((a, b) => a.pageNumber - b.pageNumber);
      setBookmarks(next);
      window.localStorage.setItem(localBookmarksKey(pdfId), JSON.stringify(next));
      setBookmarkLabel('');
      showTempNotice(`Bookmarked Page ${currentPage}`);
    } catch {
      const next = [...bookmarks, optimistic].sort((a, b) => a.pageNumber - b.pageNumber);
      setBookmarks(next);
      setBookmarkLabel('');
    }
  };

  const handleRemoveBookmark = async (bmId: string) => {
    if (!pdfId) return;
    const next = bookmarks.filter((b) => b.id !== bmId);
    setBookmarks(next);
    try {
      window.localStorage.setItem(localBookmarksKey(pdfId), JSON.stringify(next));
      await fetch(`/api/mcq-studio/pdf-mart/${encodeURIComponent(pdfId)}/bookmarks/${encodeURIComponent(bmId)}`, {
        method: 'DELETE',
        credentials: 'include',
      });
    } catch {
      // ignore
    }
  };

  const handlePrint = () => {
    if (!resolvedPrintable) {
      showTempNotice('Printing is disabled by the creator for this publication.');
      return;
    }
    if (!hasStoredPdf || !pdfId || pageCount <= 0) {
      window.print();
      return;
    }
    const maxPrint = maxAllowedPage !== null ? Math.min(pageCount, maxAllowedPage) : pageCount;
    const printWin = window.open('', '_blank', 'width=900,height=1100');
    if (!printWin) {
      showTempNotice('Allow pop-ups briefly to open the printable view.');
      return;
    }
    const esc = (s: string) => s.replace(/[<>&"]/g, (ch) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' }[ch] || ch));
    const pagesHtml = Array.from({ length: maxPrint }, (_, i) => {
      const p = i + 1;
      const src = `${window.location.origin}/api/public/mcq-studio/pdf-mart/${encodeURIComponent(pdfId)}/page/${p}`;
      return `<div class="sheet"><img src="${src}" alt="Page ${p}" /><div class="wm">${esc(watermarkText)} · Page ${p}/${maxPrint}</div></div>`;
    }).join('');
    printWin.document.write(`<!doctype html><html><head><title>${esc(title)}</title><style>
      *{box-sizing:border-box;margin:0;padding:0;}
      body{background:#fff;font-family:Inter,system-ui,sans-serif;}
      .sheet{position:relative;page-break-after:always;display:flex;align-items:center;justify-content:center;min-height:98vh;padding:8px;}
      .sheet img{max-width:100%;max-height:95vh;object-fit:contain;}
      .wm{position:absolute;bottom:10px;right:12px;font-size:10px;font-weight:700;color:rgba(16,27,63,0.45);}
    </style></head><body>${pagesHtml}</body></html>`);
    printWin.document.close();
    window.setTimeout(() => {
      if (!printWin.closed) {
        printWin.focus();
        printWin.print();
      }
    }, 900);
  };

  // Auto-generated chapter/section TOC markers for quick navigation
  const tocItems = useMemo(() => {
    if (pageCount <= 0) return [];
    const items: Array<{ label: string; page: number }> = [{ label: 'Cover & Front Matter', page: 1 }];
    if (pageCount >= 4) {
      const step = Math.max(5, Math.ceil(pageCount / 8));
      for (let p = step; p < pageCount; p += step) {
        items.push({ label: `Section · Page ${p}`, page: p });
      }
      items.push({ label: `End / Appendix · Page ${pageCount}`, page: pageCount });
    }
    return items;
  }, [pageCount]);

  const isPageLocked = useCallback(
    (pNum: number) => maxAllowedPage !== null && pNum > maxAllowedPage,
    [maxAllowedPage],
  );

  const visiblePages = rightPageNum ? [currentPage, rightPageNum] : [currentPage];
  const progressPct = pageCount > 0 ? Math.min(100, Math.round((furthestVisiblePage / pageCount) * 100)) : 0;
  const isCurrentBookmarked = bookmarks.some((b) => b.pageNumber === currentPage);

  // For conventional scroll mode, render a bounded window around currentPage to keep memory clean
  const scrollWindowPages = useMemo(() => {
    if (pageCount <= 0) return [];
    const start = Math.max(1, currentPage - 3);
    const end = Math.min(pageCount, currentPage + 6);
    const arr: number[] = [];
    for (let p = start; p <= end; p += 1) arr.push(p);
    return arr;
  }, [currentPage, pageCount]);

  return (
    <div
      ref={modalRef}
      role="dialog"
      aria-modal="true"
      aria-label={`Flipbook Reader: ${title}`}
      onContextMenu={(e) => e.preventDefault()}
      style={activeBg.stageStyle}
      className={`fixed inset-0 z-50 flex flex-col select-none transition-colors duration-500 ${activeBg.stageClass}`}
    >
      <style>{`
        @keyframes eltnoyPageTurnNext {
          0% { transform: perspective(2400px) rotateY(-22deg) rotateX(2deg) scale(0.975); filter: brightness(0.92); }
          45% { transform: perspective(2400px) rotateY(4deg) rotateX(0.6deg) scale(1.01); filter: brightness(1.03); }
          100% { transform: perspective(2400px) rotateY(0deg) rotateX(0deg) scale(1); filter: brightness(1); }
        }
        @keyframes eltnoyPageTurnPrev {
          0% { transform: perspective(2400px) rotateY(22deg) rotateX(2deg) scale(0.975); filter: brightness(0.92); }
          45% { transform: perspective(2400px) rotateY(-4deg) rotateX(0.6deg) scale(1.01); filter: brightness(1.03); }
          100% { transform: perspective(2400px) rotateY(0deg) rotateX(0deg) scale(1); filter: brightness(1); }
        }
        @keyframes eltnoyFlipLeafNext {
          0% { transform: perspective(2200px) rotateY(0deg); opacity: 0.92; }
          50% { transform: perspective(2200px) rotateY(-95deg); opacity: 0.85; }
          100% { transform: perspective(2200px) rotateY(-180deg); opacity: 0; }
        }
        @keyframes eltnoyFlipLeafPrev {
          0% { transform: perspective(2200px) rotateY(0deg); opacity: 0.92; }
          50% { transform: perspective(2200px) rotateY(95deg); opacity: 0.85; }
          100% { transform: perspective(2200px) rotateY(180deg); opacity: 0; }
        }
        @keyframes eltnoyBookFloat {
          0%, 100% { transform: translateY(0px); }
          50% { transform: translateY(-4px); }
        }
        .eltnoy-turn-next { animation: eltnoyPageTurnNext 0.62s cubic-bezier(0.22, 1, 0.36, 1); transform-style: preserve-3d; }
        .eltnoy-turn-prev { animation: eltnoyPageTurnPrev 0.62s cubic-bezier(0.22, 1, 0.36, 1); transform-style: preserve-3d; }
        .eltnoy-leaf-next { transform-origin: left center; animation: eltnoyFlipLeafNext 0.6s cubic-bezier(0.42, 0, 0.22, 1) forwards; }
        .eltnoy-leaf-prev { transform-origin: right center; animation: eltnoyFlipLeafPrev 0.6s cubic-bezier(0.42, 0, 0.22, 1) forwards; }
        .eltnoy-book-float { animation: eltnoyBookFloat 5.5s ease-in-out infinite; }
        @media (prefers-reduced-motion: reduce) {
          .eltnoy-book-float, .eltnoy-turn-next, .eltnoy-turn-prev, .eltnoy-leaf-next, .eltnoy-leaf-prev { animation: none !important; }
        }
      `}</style>

      {/* Top Reader Toolbar */}
      <header
        className={`flex flex-wrap items-center justify-between gap-2 border-b px-4 py-2.5 shadow-xs ${
          isDark ? 'border-white/10 bg-[#101B3F] text-white' : 'border-[#E5E7EB] bg-white text-[#172033]'
        }`}
      >
        <div className="flex min-w-0 flex-1 items-center gap-3">
          <div className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-[#7C3AED] text-white shadow-xs">
            <BookOpen className="h-4.5 w-4.5" />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              <h2 className="truncate text-xs font-extrabold sm:text-sm">{title}</h2>
              <span className="rounded-full bg-[#7C3AED]/15 px-2 py-0.5 text-[10px] font-bold text-[#8B5CF6]">
                {subject}
              </span>
              {!hasFullAccess && maxAllowedPage !== null && (
                <span className="rounded-full bg-amber-500/20 px-2 py-0.5 text-[10px] font-bold text-amber-400">
                  Preview ({maxAllowedPage} pages)
                </span>
              )}
            </div>
            <p className={`truncate text-[11px] ${isDark ? 'text-slate-300' : 'text-slate-500'}`}>
              {authorName ? `by ${authorName} · ` : ''}
              {resolvedAcademy}
              {sizeBytes ? ` · ${formatBytes(sizeBytes)}` : ''}
            </p>
          </div>
        </div>

        {/* Right Utility Controls */}
        <div className="flex flex-wrap items-center gap-1.5">
          {/* Sidebar Panel Toggles */}
          {hasStoredPdf && (
            <div className={`flex items-center gap-0.5 rounded-xl p-0.5 ${isDark ? 'bg-white/10' : 'bg-slate-100'}`}>
              {(
                [
                  { id: 'thumbnails', icon: Layers, label: 'Thumbnails' },
                  { id: 'toc', icon: ListTree, label: 'Contents' },
                  { id: 'search', icon: Search, label: 'Search' },
                  { id: 'bookmarks', icon: Bookmark, label: 'Bookmarks' },
                ] as const
              ).map(({ id, icon: Icon, label }) => (
                <button
                  key={id}
                  type="button"
                  title={label}
                  aria-label={label}
                  aria-pressed={sidebarTab === id}
                  onClick={() => setSidebarTab((cur) => (cur === id ? 'none' : id))}
                  className={`rounded-lg p-1.5 transition cursor-pointer ${
                    sidebarTab === id
                      ? 'bg-[#7C3AED] text-white'
                      : isDark
                        ? 'text-slate-200 hover:bg-white/15'
                        : 'text-slate-600 hover:bg-white'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                </button>
              ))}
            </div>
          )}

          {/* Flipbook vs Conventional Accessible Scroll View */}
          {hasStoredPdf && (
            <button
              type="button"
              onClick={() => setReaderMode((m) => (m === 'flipbook' ? 'scroll' : 'flipbook'))}
              title={readerMode === 'flipbook' ? 'Switch to Conventional Accessible PDF Scroll View' : 'Switch to Interactive Flipbook View'}
              className={`inline-flex items-center gap-1 rounded-xl border px-2.5 py-1.5 text-[11px] font-bold transition cursor-pointer ${
                isDark
                  ? 'border-white/15 bg-white/10 text-slate-100 hover:bg-white/20'
                  : 'border-[#E5E7EB] bg-white text-[#172033] hover:bg-slate-50'
              }`}
            >
              {readerMode === 'flipbook' ? <ScrollText className="h-3.5 w-3.5" /> : <BookOpen className="h-3.5 w-3.5" />}
              <span className="hidden sm:inline">{readerMode === 'flipbook' ? 'Scroll View' : 'Flipbook'}</span>
            </button>
          )}

          {/* Book Background Switcher (Wood / Cream / Midnight / Clean) */}
          <div
            className={`flex items-center gap-1 rounded-xl border px-1.5 py-1 ${
              isDark ? 'border-white/15 bg-white/10' : 'border-[#E5E7EB] bg-slate-100'
            }`}
            title="Change Book Background"
          >
            {(['wood', 'cream', 'midnight', 'light'] as const).map((bgKey) => {
              const opt = READER_BACKGROUNDS[bgKey];
              const active = readerTheme === bgKey;
              return (
                <button
                  key={bgKey}
                  type="button"
                  onClick={() => setReaderTheme(bgKey)}
                  title={`Background: ${opt.label}`}
                  aria-label={`Set ${opt.label} background`}
                  style={{ backgroundColor: opt.swatch }}
                  className={`h-4 w-4 rounded-full border transition cursor-pointer ${
                    active
                      ? 'scale-110 border-[#7C3AED] ring-2 ring-[#7C3AED]/60'
                      : 'border-white/50 opacity-75 hover:opacity-100'
                  }`}
                />
              );
            })}
          </div>

          {/* Auto Motion Flip Toggle */}
          {hasStoredPdf && readerMode === 'flipbook' && pageCount > 1 && (
            <button
              type="button"
              onClick={() => setAutoFlip((v) => !v)}
              title={autoFlip ? 'Pause Auto-Flip Motion' : 'Start Automatic Page-Flip Motion'}
              className={`inline-flex items-center gap-1 rounded-xl border px-2.5 py-1.5 text-[11px] font-bold transition cursor-pointer ${
                autoFlip
                  ? 'border-emerald-400 bg-[#059669] text-white shadow-xs'
                  : isDark
                    ? 'border-white/15 bg-white/10 text-slate-100 hover:bg-white/20'
                    : 'border-[#E5E7EB] bg-white text-[#172033] hover:bg-slate-50'
              }`}
            >
              {autoFlip ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
              <span className="hidden sm:inline">{autoFlip ? 'Motion On' : 'Auto Motion'}</span>
            </button>
          )}

          {/* Optional Page-Turn Sound */}
          <button
            type="button"
            onClick={() => setSoundEnabled((s) => !s)}
            title={soundEnabled ? 'Mute page-turn sound' : 'Enable subtle page-turn sound'}
            aria-label="Toggle page-turn sound"
            className={`rounded-xl border p-1.5 transition cursor-pointer ${
              soundEnabled
                ? 'border-[#7C3AED] bg-[#7C3AED]/20 text-[#8B5CF6]'
                : isDark
                  ? 'border-white/15 bg-white/10 text-slate-300 hover:bg-white/20'
                  : 'border-[#E5E7EB] bg-white text-slate-600 hover:bg-slate-100'
            }`}
          >
            {soundEnabled ? <Volume2 className="h-3.5 w-3.5" /> : <VolumeX className="h-3.5 w-3.5" />}
          </button>

          {/* Print Button (Permission Controlled) */}
          {resolvedPrintable && (
            <button
              type="button"
              onClick={handlePrint}
              className="inline-flex items-center gap-1 rounded-xl bg-[#7C3AED] px-2.5 py-1.5 text-[11px] font-bold text-white hover:bg-[#6D28D9] cursor-pointer"
            >
              <Printer className="h-3.5 w-3.5" /> <span className="hidden sm:inline">Print</span>
            </button>
          )}

          {/* Purchase CTA if preview-limited */}
          {!hasFullAccess && priceInr > 0 && onRequestPurchase && (
            <button
              type="button"
              onClick={onRequestPurchase}
              className="inline-flex items-center gap-1 rounded-xl bg-amber-400 px-3 py-1.5 text-[11px] font-black text-[#101B3F] hover:bg-amber-300 cursor-pointer"
            >
              <ShoppingCart className="h-3.5 w-3.5" /> Buy ₹{priceInr}
            </button>
          )}

          <button
            type="button"
            onClick={() => void toggleFullscreen()}
            aria-label={isFullscreen ? 'Exit Fullscreen' : 'Enter Fullscreen'}
            className={`rounded-xl border p-1.5 cursor-pointer ${
              isDark ? 'border-white/15 bg-white/10 text-slate-200 hover:bg-white/20' : 'border-[#E5E7EB] bg-white text-slate-700 hover:bg-slate-100'
            }`}
          >
            {isFullscreen ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
          </button>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close reader"
            className="rounded-xl bg-rose-500/90 p-1.5 text-white hover:bg-rose-600 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </header>

      {/* Reading Progress Bar */}
      {pageCount > 0 && (
        <div className="h-1 w-full bg-slate-700/30">
          <div
            className="h-full bg-gradient-to-r from-[#7C3AED] to-[#059669] transition-all duration-300"
            style={{ width: `${progressPct}%` }}
          />
        </div>
      )}

      {notice && (
        <div className="mx-auto mt-2 rounded-full border border-[#7C3AED]/40 bg-[#7C3AED]/20 px-4 py-1 text-[11px] font-bold">
          {notice}
        </div>
      )}

      {/* Body: Optional Left Sidebar + Main Stage */}
      <div className="flex min-h-0 flex-1 overflow-hidden">
        {sidebarTab !== 'none' && hasStoredPdf && pdfId && (
          <aside
            className={`flex w-64 shrink-0 flex-col border-r overflow-y-auto p-3 ${
              isDark ? 'border-white/10 bg-[#101B3F]/95' : 'border-[#E5E7EB] bg-white'
            }`}
          >
            <div className="mb-3 flex items-center justify-between">
              <span className="text-xs font-extrabold uppercase tracking-wider">
                {sidebarTab === 'thumbnails' && 'Page Thumbnails'}
                {sidebarTab === 'toc' && 'Table of Contents'}
                {sidebarTab === 'search' && 'Search Inside PDF'}
                {sidebarTab === 'bookmarks' && 'Bookmarks'}
              </span>
              <button
                type="button"
                onClick={() => setSidebarTab('none')}
                className="rounded-lg p-1 opacity-70 hover:opacity-100 cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>

            {sidebarTab === 'thumbnails' && (
              <div className="grid grid-cols-2 gap-2.5">
                {Array.from({ length: Math.min(pageCount, 80) }, (_, i) => i + 1).map((p) => {
                  const locked = isPageLocked(p);
                  const active = visiblePages.includes(p);
                  return (
                    <button
                      key={p}
                      type="button"
                      onClick={() => goToPage(p)}
                      className={`group flex flex-col items-center rounded-xl border p-1.5 transition cursor-pointer ${
                        active
                          ? 'border-[#7C3AED] bg-[#7C3AED]/15 ring-1 ring-[#7C3AED]'
                          : isDark
                            ? 'border-white/10 hover:border-white/30'
                            : 'border-[#E5E7EB] hover:border-[#7C3AED]/40'
                      }`}
                    >
                      {locked ? (
                        <div className="grid h-24 w-full place-items-center rounded-lg bg-slate-800/40 text-amber-400">
                          <Lock className="h-4 w-4" />
                        </div>
                      ) : (
                        <img
                          src={`/api/public/mcq-studio/pdf-mart/${encodeURIComponent(pdfId)}/page/${p}`}
                          alt={`Thumbnail page ${p}`}
                          loading="lazy"
                          className="h-24 w-full rounded-lg object-cover bg-white"
                        />
                      )}
                      <span className="mt-1 text-[10px] font-bold">Page {p}</span>
                    </button>
                  );
                })}
              </div>
            )}

            {sidebarTab === 'toc' && (
              <div className="space-y-1.5">
                {tocItems.map((item) => (
                  <button
                    key={item.page}
                    type="button"
                    onClick={() => goToPage(item.page)}
                    className={`flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-xs font-semibold transition cursor-pointer ${
                      currentPage === item.page
                        ? 'bg-[#7C3AED] text-white'
                        : isDark
                          ? 'hover:bg-white/10'
                          : 'hover:bg-slate-100'
                    }`}
                  >
                    <span className="truncate">{item.label}</span>
                    <span className="ml-2 text-[10px] opacity-75">p.{item.page}</span>
                  </button>
                ))}
              </div>
            )}

            {sidebarTab === 'search' && (
              <div className="space-y-3">
                <form onSubmit={(e) => void handleSearch(e)} className="flex gap-1.5">
                  <input
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search text..."
                    className={`min-w-0 flex-1 rounded-xl border px-2.5 py-1.5 text-xs focus:border-[#7C3AED] focus:outline-none ${
                      isDark ? 'border-white/15 bg-white/10 text-white placeholder:text-slate-400' : 'border-[#E5E7EB] bg-slate-50 text-[#172033]'
                    }`}
                  />
                  <button
                    type="submit"
                    disabled={searchLoading}
                    className="rounded-xl bg-[#7C3AED] px-2.5 py-1.5 text-xs font-bold text-white hover:bg-[#6D28D9] cursor-pointer"
                  >
                    Go
                  </button>
                </form>
                {searchLoading ? (
                  <p className="text-xs opacity-75">Searching pages…</p>
                ) : searchExecuted && searchMatches.length === 0 ? (
                  <p className="text-xs opacity-75">No matching text found in accessible pages.</p>
                ) : (
                  <div className="space-y-2">
                    {searchMatches.map((m, i) => (
                      <button
                        key={`${m.page}-${i}`}
                        type="button"
                        onClick={() => goToPage(m.page)}
                        className={`w-full rounded-xl border p-2.5 text-left text-xs transition cursor-pointer ${
                          isDark ? 'border-white/10 bg-white/5 hover:bg-white/15' : 'border-[#E5E7EB] bg-slate-50 hover:bg-purple-50'
                        }`}
                      >
                        <p className="font-bold text-[#8B5CF6]">Page {m.page}</p>
                        <p className="mt-0.5 line-clamp-3 text-[11px] opacity-85">{m.snippet}</p>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

            {sidebarTab === 'bookmarks' && (
              <div className="space-y-3">
                <div className="flex gap-1.5">
                  <input
                    value={bookmarkLabel}
                    onChange={(e) => setBookmarkLabel(e.target.value)}
                    placeholder={`Note for p.${currentPage}`}
                    className={`min-w-0 flex-1 rounded-xl border px-2.5 py-1.5 text-xs focus:border-[#7C3AED] focus:outline-none ${
                      isDark ? 'border-white/15 bg-white/10 text-white placeholder:text-slate-400' : 'border-[#E5E7EB] bg-slate-50 text-[#172033]'
                    }`}
                  />
                  <button
                    type="button"
                    onClick={() => void handleAddBookmark()}
                    className="rounded-xl bg-[#7C3AED] px-2.5 py-1.5 text-xs font-bold text-white hover:bg-[#6D28D9] cursor-pointer"
                  >
                    Save
                  </button>
                </div>
                {bookmarks.length === 0 ? (
                  <p className="text-xs opacity-70">No bookmarks saved yet. Click Save to bookmark this page.</p>
                ) : (
                  <div className="space-y-1.5">
                    {bookmarks.map((bm) => (
                      <div
                        key={bm.id}
                        className={`flex items-center justify-between gap-2 rounded-xl border px-2.5 py-2 text-xs ${
                          isDark ? 'border-white/10 bg-white/5' : 'border-[#E5E7EB] bg-slate-50'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => goToPage(bm.pageNumber)}
                          className="min-w-0 flex-1 text-left cursor-pointer"
                        >
                          <p className="truncate font-bold">{bm.label}</p>
                          <p className="text-[10px] opacity-70">Page {bm.pageNumber}</p>
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleRemoveBookmark(bm.id)}
                          aria-label="Remove bookmark"
                          className="rounded-lg p-1 text-rose-400 hover:bg-rose-500/20 cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </aside>
        )}

        {/* Main Flipbook / Conventional Scroll Stage */}
        <main
          onTouchStart={handleTouchStart}
          onTouchEnd={handleTouchEnd}
          className="relative flex flex-1 flex-col items-center justify-center overflow-auto p-3 sm:p-6"
        >
          {loadingMeta ? (
            <div className="flex flex-col items-center gap-3 text-center">
              <div className="h-10 w-10 animate-spin rounded-full border-4 border-[#7C3AED]/30 border-t-[#7C3AED]" />
              <p className="text-xs font-bold opacity-80">Preparing flipbook pages…</p>
            </div>
          ) : loadError ? (
            <div className="max-w-md rounded-2xl border border-rose-400/30 bg-rose-500/10 p-6 text-center">
              <AlertCircle className="mx-auto h-8 w-8 text-rose-400" />
              <p className="mt-2 text-sm font-bold">Publication Unavailable</p>
              <p className="mt-1 text-xs opacity-80">{loadError}</p>
            </div>
          ) : hasStoredPdf && pdfId && pageCount > 0 ? (
            readerMode === 'scroll' ? (
              /* Accessible Conventional PDF Scroll View (Lazy Windowed) */
              <div className="flex w-full max-w-3xl flex-col items-center gap-5 py-2">
                {scrollWindowPages.length > 0 && scrollWindowPages[0] > 1 && (
                  <button
                    type="button"
                    onClick={() => goToPage(Math.max(1, scrollWindowPages[0] - 1), 'prev')}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-[#7C3AED]/30 bg-white px-4 py-2 text-xs font-extrabold text-[#7C3AED] shadow-xs hover:bg-purple-50 cursor-pointer"
                  >
                    <ChevronLeft className="h-3.5 w-3.5" /> Load Previous Pages (Page {Math.max(1, scrollWindowPages[0] - 1)})
                  </button>
                )}
                {scrollWindowPages.map((pNum) => (
                  <div key={pNum} className="w-full overflow-hidden rounded-2xl border border-slate-300/40 bg-white shadow-md">
                    <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-3 py-1.5 text-[11px] font-bold text-slate-600">
                      <span>Page {pNum} of {pageCount}</span>
                      <span>{watermarkText}</span>
                    </div>
                    {isPageLocked(pNum) ? (
                      <div className="flex flex-col items-center justify-center gap-3 p-10 text-center text-[#172033]">
                        <Lock className="h-8 w-8 text-[#7C3AED]" />
                        <p className="text-sm font-extrabold">Sample Preview Ended at Page {maxAllowedPage}</p>
                        <p className="text-xs text-slate-500">Purchase this publication to unlock all {pageCount} pages.</p>
                        {onRequestPurchase && (
                          <button
                            type="button"
                            onClick={onRequestPurchase}
                            className="rounded-xl bg-[#7C3AED] px-4 py-2 text-xs font-extrabold text-white hover:bg-[#6D28D9] cursor-pointer"
                          >
                            Unlock Full Book — ₹{priceInr}
                          </button>
                        )}
                      </div>
                    ) : (
                      <img
                        src={`/api/public/mcq-studio/pdf-mart/${encodeURIComponent(pdfId)}/page/${pNum}`}
                        alt={`${title} — Page ${pNum}`}
                        loading="lazy"
                        style={{ width: `${zoom}%`, margin: '0 auto' }}
                        className="block max-w-full object-contain"
                      />
                    )}
                  </div>
                ))}
                {scrollWindowPages.length > 0 && scrollWindowPages[scrollWindowPages.length - 1] < pageCount && (
                  <button
                    type="button"
                    onClick={() => goToPage(Math.min(pageCount, scrollWindowPages[scrollWindowPages.length - 1] + 1), 'next')}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#7C3AED] px-4 py-2 text-xs font-extrabold text-white shadow-xs hover:bg-[#6D28D9] cursor-pointer"
                  >
                    Load Next Pages (Page {Math.min(pageCount, scrollWindowPages[scrollWindowPages.length - 1] + 1)}) <ChevronRight className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            ) : (
              /* Interactive 3D Flipbook Spread Stage */
              <div className="relative flex w-full max-w-6xl items-center justify-center gap-2 sm:gap-4">
                <button
                  type="button"
                  disabled={currentPage <= 1}
                  onClick={() => { setAutoFlip(false); handlePrev(); }}
                  aria-label="Previous page"
                  className={`z-10 grid h-11 w-11 shrink-0 place-items-center rounded-full border shadow-md transition disabled:opacity-25 cursor-pointer ${
                    isDark ? 'border-white/15 bg-white/10 text-white hover:bg-white/25' : 'border-[#E5E7EB] bg-white text-[#172033] hover:bg-purple-50'
                  }`}
                >
                  <ChevronLeft className="h-5 w-5" />
                </button>

                <div
                  style={{ transform: `scale(${zoom / 100})`, transformOrigin: 'center center', perspective: '2400px' }}
                  className="transition-transform duration-200"
                >
                <div className={flipDir ? '' : 'eltnoy-book-float'}>
                <div
                  key={`${currentPage}-${effectiveSpread}`}
                  className={`relative flex items-stretch justify-center rounded-2xl border-2 p-2.5 sm:p-3.5 transition-all duration-300 ${activeBg.bookFrame} ${
                    flipDir === 'next' ? 'eltnoy-turn-next' : flipDir === 'prev' ? 'eltnoy-turn-prev' : ''
                  }`}
                >
                  {/* Realistic Stacked Paper Edges on Left & Right */}
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-y-3 left-1 w-1.5 rounded-l-sm bg-[repeating-linear-gradient(90deg,#e2e8f0_0px,#cbd5e1_1px,#f8fafc_2px)] opacity-85"
                  />
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-y-3 right-1 w-1.5 rounded-r-sm bg-[repeating-linear-gradient(90deg,#f8fafc_0px,#cbd5e1_1px,#e2e8f0_2px)] opacity-85"
                  />

                  <div
                    className={`relative grid gap-0 overflow-hidden rounded-lg bg-[#FFFDF9] shadow-inner ${
                      effectiveSpread === 'double' && rightPageNum ? 'grid-cols-2' : 'grid-cols-1'
                    }`}
                  >
                    {/* Realistic Center Book Spine Crease */}
                    {effectiveSpread === 'double' && rightPageNum && (
                      <div
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-y-0 left-1/2 z-30 w-7 -translate-x-1/2 bg-gradient-to-r from-transparent via-slate-950/30 to-transparent"
                      />
                    )}

                    {/* Animated 3D Turning Page Leaf Overlay */}
                    {flipDir === 'next' && (
                      <div
                        aria-hidden="true"
                        className={`eltnoy-leaf-next pointer-events-none absolute inset-y-0 right-0 z-40 ${
                          effectiveSpread === 'double' && rightPageNum ? 'w-1/2' : 'w-full'
                        } bg-gradient-to-l from-amber-50/95 via-white/90 to-slate-300/80 shadow-[-16px_0_32px_rgba(0,0,0,0.28)]`}
                      />
                    )}
                    {flipDir === 'prev' && (
                      <div
                        aria-hidden="true"
                        className={`eltnoy-leaf-prev pointer-events-none absolute inset-y-0 left-0 z-40 ${
                          effectiveSpread === 'double' && rightPageNum ? 'w-1/2' : 'w-full'
                        } bg-gradient-to-r from-amber-50/95 via-white/90 to-slate-300/80 shadow-[16px_0_32px_rgba(0,0,0,0.28)]`}
                      />
                    )}

                    {visiblePages.map((pNum, idx) => (
                      <div
                        key={pNum}
                        className={`relative flex min-h-[52vh] min-w-[260px] items-center justify-center bg-white ${
                          effectiveSpread === 'double' && idx === 0 && rightPageNum
                            ? 'border-r border-slate-300/80 shadow-[inset_-14px_0_24px_-14px_rgba(15,23,42,0.28)]'
                            : effectiveSpread === 'double' && idx === 1
                              ? 'shadow-[inset_14px_0_24px_-14px_rgba(15,23,42,0.28)]'
                              : ''
                        }`}
                      >
                        {isPageLocked(pNum) ? (
                          <div className="flex max-w-xs flex-col items-center justify-center gap-3 p-8 text-center text-[#172033]">
                            <div className="grid h-12 w-12 place-items-center rounded-2xl bg-purple-50 text-[#7C3AED]">
                              <Lock className="h-6 w-6" />
                            </div>
                            <h3 className="text-sm font-black">Preview Limit Reached</h3>
                            <p className="text-xs text-slate-600">
                              Free preview includes the first {maxAllowedPage} pages. Purchase to read all {pageCount} pages.
                            </p>
                            {onRequestPurchase && (
                              <button
                                type="button"
                                onClick={onRequestPurchase}
                                className="rounded-xl bg-[#7C3AED] px-4 py-2 text-xs font-extrabold text-white shadow-sm hover:bg-[#6D28D9] cursor-pointer"
                              >
                                Unlock Full Book — ₹{priceInr}
                              </button>
                            )}
                          </div>
                        ) : pageImgError[pNum] ? (
                          <div className="flex flex-col items-center justify-center p-8 text-center text-slate-500">
                            <FileText className="h-8 w-8 text-slate-300" />
                            <p className="mt-2 text-xs font-bold">Page {pNum} could not be rendered.</p>
                          </div>
                        ) : (
                          <img
                            src={`/api/public/mcq-studio/pdf-mart/${encodeURIComponent(pdfId)}/page/${pNum}`}
                            alt={`${title} — Page ${pNum}`}
                            draggable={false}
                            onError={() => setPageImgError((prev) => ({ ...prev, [pNum]: true }))}
                            className="block max-h-[64vh] w-auto max-w-[82vw] sm:max-w-[42vw] object-contain"
                          />
                        )}

                        <div className="pointer-events-none absolute bottom-2 right-2 z-20 rounded-md bg-[#101B3F]/65 px-2 py-0.5 text-[9px] font-bold text-white">
                          {watermarkText} · p.{pNum}
                        </div>
                      </div>
                    ))}

                    {/* Interactive Clickable Page-Turn Corners */}
                    {currentPage > 1 && (
                      <button
                        type="button"
                        onClick={() => { setAutoFlip(false); handlePrev(); }}
                        title="Flip to previous page"
                        aria-label="Flip to previous page"
                        className="group/corner absolute bottom-0 left-0 z-30 h-14 w-14 cursor-pointer focus:outline-none"
                      >
                        <span className="block h-full w-full rounded-tr-2xl bg-gradient-to-tr from-slate-900/20 via-white/70 to-transparent opacity-0 transition-all duration-200 group-hover/corner:opacity-100 group-hover/corner:scale-110" />
                      </button>
                    )}
                    {currentPage + stepSize <= pageCount && (
                      <button
                        type="button"
                        onClick={() => { setAutoFlip(false); handleNext(); }}
                        title="Flip to next page"
                        aria-label="Flip to next page"
                        className="group/corner absolute bottom-0 right-0 z-30 h-14 w-14 cursor-pointer focus:outline-none"
                      >
                        <span className="block h-full w-full rounded-tl-2xl bg-gradient-to-tl from-slate-900/20 via-white/70 to-transparent opacity-0 transition-all duration-200 group-hover/corner:opacity-100 group-hover/corner:scale-110" />
                      </button>
                    )}
                  </div>
                </div>
                </div>
                </div>

                <button
                  type="button"
                  disabled={currentPage + stepSize > pageCount}
                  onClick={() => { setAutoFlip(false); handleNext(); }}
                  aria-label="Next page"
                  className={`z-10 grid h-11 w-11 shrink-0 place-items-center rounded-full border shadow-md transition disabled:opacity-25 cursor-pointer ${
                    isDark ? 'border-white/15 bg-white/10 text-white hover:bg-white/25' : 'border-[#E5E7EB] bg-white text-[#172033] hover:bg-purple-50'
                  }`}
                >
                  <ChevronRight className="h-5 w-5" />
                </button>
              </div>
            )
          ) : (
            /* External Link Fallback */
            <div className="relative flex h-[68vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-[#E5E7EB] bg-white shadow-xl">
              <iframe
                src={toEmbeddableExternalUrl(fileUrl)}
                title={title}
                sandbox="allow-scripts allow-same-origin"
                className="h-full w-full border-0"
              />
            </div>
          )}

          {description && (
            <p className={`mt-2 max-w-2xl truncate text-center text-[11px] ${isDark ? 'text-slate-300' : 'text-slate-600'}`}>
              {description}
            </p>
          )}
        </main>
      </div>

      {/* Bottom Controls Bar */}
      {hasStoredPdf && pageCount > 0 && (
        <footer
          className={`flex flex-col gap-2 border-t px-4 py-2.5 text-xs ${
            isDark ? 'border-white/10 bg-[#101B3F]' : 'border-[#E5E7EB] bg-white'
          }`}
        >
          {pageCount > 1 && (
            <div className="mx-auto flex w-full max-w-2xl items-center gap-3">
              <span className="text-[10px] font-bold opacity-70">1</span>
              <input
                type="range"
                min={1}
                max={pageCount}
                value={currentPage}
                onChange={(e) => { setAutoFlip(false); goToPage(Number(e.target.value)); }}
                aria-label="Page slider"
                className="h-1.5 flex-1 cursor-pointer accent-[#7C3AED]"
              />
              <span className="text-[10px] font-bold opacity-70">{pageCount} ({progressPct}%)</span>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-center gap-2">
            <div className="flex items-center gap-1">
              <button
                type="button"
                disabled={currentPage <= 1}
                onClick={() => goToPage(1, 'prev')}
                aria-label="First page"
                className="rounded-lg bg-[#7C3AED]/15 p-1.5 hover:bg-[#7C3AED]/25 disabled:opacity-30 cursor-pointer"
              >
                <ChevronsLeft className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                disabled={currentPage <= 1}
                onClick={handlePrev}
                className="inline-flex items-center gap-1 rounded-lg bg-[#7C3AED]/15 px-2.5 py-1 text-[11px] font-bold hover:bg-[#7C3AED]/25 disabled:opacity-30 cursor-pointer"
              >
                <ChevronLeft className="h-3.5 w-3.5" /> Prev
              </button>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const parsed = parseInt(pageInput, 10);
                  if (Number.isFinite(parsed)) goToPage(parsed);
                }}
                className="flex items-center gap-1.5 rounded-lg bg-[#7C3AED]/10 px-2.5 py-1"
              >
                <input
                  type="number"
                  min={1}
                  max={pageCount}
                  value={pageInput}
                  onChange={(e) => setPageInput(e.target.value)}
                  aria-label="Jump to page number"
                  className={`w-11 rounded px-1 py-0.5 text-center text-[11px] font-extrabold focus:outline-none ${
                    isDark ? 'bg-slate-900 text-white' : 'bg-white text-[#172033] border border-[#E5E7EB]'
                  }`}
                />
                <span className="text-[11px] opacity-75">
                  {rightPageNum ? `–${rightPageNum}` : ''} / {pageCount}
                </span>
              </form>
              <button
                type="button"
                disabled={currentPage + stepSize > pageCount}
                onClick={handleNext}
                className="inline-flex items-center gap-1 rounded-lg bg-[#7C3AED]/15 px-2.5 py-1 text-[11px] font-bold hover:bg-[#7C3AED]/25 disabled:opacity-30 cursor-pointer"
              >
                Next <ChevronRight className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                disabled={currentPage + stepSize > pageCount}
                onClick={() => goToPage(pageCount, 'next')}
                aria-label="Last page"
                className="rounded-lg bg-[#7C3AED]/15 p-1.5 hover:bg-[#7C3AED]/25 disabled:opacity-30 cursor-pointer"
              >
                <ChevronsRight className="h-3.5 w-3.5" />
              </button>
            </div>

            <button
              type="button"
              onClick={() => void handleAddBookmark()}
              className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-bold cursor-pointer ${
                isCurrentBookmarked
                  ? 'border-[#059669] bg-[#059669]/15 text-[#059669]'
                  : isDark
                    ? 'border-white/15 bg-white/10 hover:bg-white/20'
                    : 'border-[#E5E7EB] bg-slate-50 hover:bg-slate-100'
              }`}
            >
              {isCurrentBookmarked ? <BookmarkCheck className="h-3.5 w-3.5" /> : <Bookmark className="h-3.5 w-3.5" />}
              Bookmark
            </button>

            <div className="flex items-center gap-1 rounded-lg bg-[#7C3AED]/10 p-0.5">
              <button type="button" onClick={() => setZoom((z) => Math.max(70, z - 15))} aria-label="Zoom out" className="rounded p-1 hover:bg-[#7C3AED]/20 cursor-pointer">
                <ZoomOut className="h-3.5 w-3.5" />
              </button>
              <button type="button" onClick={() => setZoom(100)} className="px-1.5 text-[11px] font-bold cursor-pointer">
                {zoom}%
              </button>
              <button type="button" onClick={() => setZoom((z) => Math.min(180, z + 15))} aria-label="Zoom in" className="rounded p-1 hover:bg-[#7C3AED]/20 cursor-pointer">
                <ZoomIn className="h-3.5 w-3.5" />
              </button>
            </div>

            {!isMobile && pageCount > 1 && readerMode === 'flipbook' && (
              <>
                <button
                  type="button"
                  onClick={() => setSpreadMode((m) => (m === 'double' ? 'single' : 'double'))}
                  className="rounded-lg border border-[#7C3AED]/30 bg-[#7C3AED]/10 px-2.5 py-1 text-[11px] font-bold hover:bg-[#7C3AED]/20 cursor-pointer"
                >
                  {effectiveSpread === 'double' ? '2-Page Spread' : '1-Page View'}
                </button>
                <button
                  type="button"
                  onClick={() => setAutoFlip((v) => !v)}
                  className="inline-flex items-center gap-1 rounded-lg border border-[#7C3AED]/30 bg-[#7C3AED]/10 px-2.5 py-1 text-[11px] font-bold hover:bg-[#7C3AED]/20 cursor-pointer"
                >
                  {autoFlip ? <Pause className="h-3 w-3" /> : <Play className="h-3 w-3" />}
                  {autoFlip ? 'Pause' : 'Auto-Flip'}
                </button>
              </>
            )}
          </div>

          {(!resolvedDownloadable || !resolvedPrintable) && (
            <p className="text-center text-[10px] opacity-60">{COPY_PROTECTION_HONEST_NOTE}</p>
          )}
        </footer>
      )}
    </div>
  );
};
