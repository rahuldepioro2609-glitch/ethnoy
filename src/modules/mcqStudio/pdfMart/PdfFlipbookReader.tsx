import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Bookmark,
  BookmarkCheck,
  BookOpen,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  FileText,
  LayoutGrid,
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
  Shield,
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
import { COPY_PROTECTION_HONEST_NOTE, formatBytes, playBookOpenSound, playBookmarkSound, playPageTurnSound } from './pdfMartUtils';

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
type ReaderTheme = 'mahogany' | 'sepia' | 'light';

const READER_THEMES: Record<
  ReaderTheme,
  {
    label: string;
    stageStyle: React.CSSProperties;
    deskSurfaceStyle: React.CSSProperties;
    pageFilter: string;
    pageBg: string;
    isDark: boolean;
  }
> = {
  mahogany: {
    label: 'Library Dark',
    stageStyle: {
      background:
        'radial-gradient(ellipse 65% 42% at 50% 18%, rgba(212, 175, 55, 0.22) 0%, rgba(89, 50, 29, 0.72) 44%, rgba(36, 17, 10, 0.98) 100%)',
    },
    deskSurfaceStyle: {
      background:
        'linear-gradient(180deg, rgba(114, 66, 35, 0.85) 0%, rgba(74, 39, 20, 0.96) 55%, #2A140B 100%)',
    },
    pageFilter: 'none',
    pageBg: '#FDFBF5',
    isDark: true,
  },
  sepia: {
    label: 'Warm Sepia',
    stageStyle: {
      background:
        'radial-gradient(ellipse 65% 45% at 50% 20%, rgba(255, 244, 216, 0.92) 0%, rgba(226, 202, 165, 0.96) 62%, rgba(166, 107, 56, 0.92) 100%)',
    },
    deskSurfaceStyle: {
      background: 'linear-gradient(180deg, #A66B38 0%, #6F411E 100%)',
    },
    pageFilter: 'sepia(0.28) contrast(0.96)',
    pageBg: '#F9F1DF',
    isDark: false,
  },
  light: {
    label: 'Daylight',
    stageStyle: {
      background:
        'radial-gradient(ellipse 70% 50% at 50% 25%, #FAF7F2 0%, #EFE6D8 70%, #DFCEB4 100%)',
    },
    deskSurfaceStyle: {
      background: 'linear-gradient(180deg, #B58250 0%, #7C4D27 100%)',
    },
    pageFilter: 'none',
    pageBg: '#FFFFFF',
    isDark: false,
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
  academyName: _academyName,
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
  const wheelLockRef = useRef<number>(0);
  const lastScrollSoundRef = useRef<number>(0);
  const lastScrollTopRef = useRef<number>(0);
  const soundEnabledRef = useRef<boolean>(true);
  const chapterMenuRef = useRef<HTMLDivElement | null>(null);

  const [loadingMeta, setLoadingMeta] = useState(Boolean(pdfId));
  const [loadError, setLoadError] = useState('');
  const [hasStoredPdf, setHasStoredPdf] = useState(false);
  const [pageCount, setPageCount] = useState(0);
  const [resolvedPrintable, setResolvedPrintable] = useState(Boolean(isPrintable));
  const [resolvedDownloadable, setResolvedDownloadable] = useState(Boolean(allowDownload));
  const [hasFullAccess, setHasFullAccess] = useState(isTeacherPreview || priceInr <= 0);
  const [maxAllowedPage, setMaxAllowedPage] = useState<number | null>(null);

  const [currentPage, setCurrentPage] = useState(initialPage && initialPage > 0 ? initialPage : 1);
  const [pageInput, setPageInput] = useState(String(initialPage && initialPage > 0 ? initialPage : 1));
  const [editingPageInput, setEditingPageInput] = useState(false);
  const [zoom, setZoom] = useState(100);
  const [isMobile, setIsMobile] = useState(() => (typeof window !== 'undefined' ? window.innerWidth < 768 : false));
  const [spreadMode, setSpreadMode] = useState<'double' | 'single'>('double');
  const [readerMode, setReaderMode] = useState<ReaderMode>('flipbook');
  const [readerTheme, setReaderTheme] = useState<ReaderTheme>('mahogany');
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [flipDir, setFlipDir] = useState<'next' | 'prev' | null>(null);
  const [autoFlip, setAutoFlip] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [sidebarTab, setSidebarTab] = useState<SidebarTab>('none');
  const [chapterMenuOpen, setChapterMenuOpen] = useState(false);
  const [notice, setNotice] = useState('');
  const [pageImgError, setPageImgError] = useState<Record<number, boolean>>({});
  const [pageRetryNonce, setPageRetryNonce] = useState<Record<number, number>>({});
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
  const themeObj = READER_THEMES[readerTheme];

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
    soundEnabledRef.current = soundEnabled;
  }, [soundEnabled]);

  useEffect(() => {
    if (!chapterMenuOpen) return;
    const onDocClick = (e: MouseEvent) => {
      if (chapterMenuRef.current && !chapterMenuRef.current.contains(e.target as Node)) {
        setChapterMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, [chapterMenuOpen]);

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
    setPageImgError({});
    setPageRetryNonce({});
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
        const ready = Boolean(data.hasStoredPdf && total > 0);
        setHasStoredPdf(ready);
        setPageCount(total);
        if (ready && soundEnabledRef.current) playBookOpenSound();
        if (typeof data.allowPrint === 'boolean') setResolvedPrintable(data.allowPrint);
        else if (typeof data.isPrintable === 'boolean') setResolvedPrintable(data.isPrintable);
        if (typeof data.allowDownload === 'boolean') setResolvedDownloadable(data.allowDownload);
        if (typeof data.hasFullAccess === 'boolean') setHasFullAccess(data.hasFullAccess);
        setMaxAllowedPage(data.maxAllowedPage ?? null);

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
          let clamped = Math.max(1, Math.min(total, resumePage));
          const willUseDouble = window.innerWidth >= 768 && total > 1;
          if (willUseDouble && clamped % 2 === 0 && clamped > 1) {
            clamped -= 1;
          }
          setCurrentPage(clamped);
          setPageInput(String(clamped));
        }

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
        }, 580);
      }
      if (clamped !== currentPage && soundEnabled) {
        playPageTurnSound(dir ?? (clamped > currentPage ? 'next' : 'prev'));
      }
      setCurrentPage(clamped);
      setPageInput(String(clamped));
    },
    [currentPage, effectiveSpread, pageCount, reducedMotion, readerMode, soundEnabled],
  );

  const handlePrev = useCallback(() => {
    if (currentPage <= 1) return;
    goToPage(currentPage - stepSize, 'prev');
  }, [currentPage, goToPage, stepSize]);

  const handleNext = useCallback(() => {
    if (currentPage + stepSize > pageCount) return;
    goToPage(currentPage + stepSize, 'next');
  }, [currentPage, goToPage, pageCount, stepSize]);

  useEffect(() => {
    return () => {
      if (flipTimerRef.current) window.clearTimeout(flipTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (!autoFlip || !hasStoredPdf || pageCount <= 1 || readerMode !== 'flipbook') return;
    const timer = window.setInterval(() => {
      if (currentPage + stepSize > pageCount) setAutoFlip(false);
      else goToPage(currentPage + stepSize, 'next');
    }, 4500);
    return () => window.clearInterval(timer);
  }, [autoFlip, currentPage, goToPage, hasStoredPdf, pageCount, stepSize, readerMode]);

  // Lazy preload ONLY next 2 allowed pages
  useEffect(() => {
    if (!hasStoredPdf || !pdfId || pageCount <= 0) return;
    const preload = [currentPage + 1, currentPage + 2].filter(
      (p) => p <= pageCount && (maxAllowedPage === null || p <= maxAllowedPage),
    );
    const imgs: HTMLImageElement[] = [];
    preload.forEach((p) => {
      const img = new Image();
      img.src = `/api/public/mcq-studio/pdf-mart/${encodeURIComponent(pdfId)}/page/${p}?v=240`;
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
        showTempNotice('Direct PDF download is disabled in Protected Flipbook mode.');
        return;
      }
      if ((e.ctrlKey || e.metaKey) && key === 'p' && !resolvedPrintable) {
        e.preventDefault();
        showTempNotice('Printing is disabled by the creator for this publication.');
        return;
      }
      if (e.key === 'Escape' && !document.fullscreenElement) {
        if (chapterMenuOpen) {
          setChapterMenuOpen(false);
          return;
        }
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
  }, [chapterMenuOpen, handleNext, handlePrev, onClose, resolvedDownloadable, resolvedPrintable, showTempNotice]);

  // Touch swipe gestures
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

  const handleWheel = (e: React.WheelEvent<HTMLElement>) => {
    if (readerMode !== 'flipbook' || !hasStoredPdf || pageCount <= 1 || zoom > 105) return;
    if (Math.abs(e.deltaY) < 24) return;
    const now = Date.now();
    if (now - wheelLockRef.current < 380) return;
    wheelLockRef.current = now;
    setAutoFlip(false);
    if (e.deltaY > 0) handleNext();
    else handlePrev();
  };

  const handleMainScroll = (e: React.UIEvent<HTMLElement>) => {
    if (readerMode !== 'scroll' || !soundEnabled) return;
    const el = e.currentTarget;
    const threshold = Math.max(220, el.clientHeight * 0.55);
    const now = Date.now();
    const deltaY = el.scrollTop - lastScrollTopRef.current;
    if (Math.abs(deltaY) >= threshold && now - lastScrollSoundRef.current >= 600) {
      lastScrollTopRef.current = el.scrollTop;
      lastScrollSoundRef.current = now;
      playPageTurnSound(deltaY >= 0 ? 'next' : 'prev');
    }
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
      if (soundEnabled) playBookmarkSound();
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
      const src = `${window.location.origin}/api/public/mcq-studio/pdf-mart/${encodeURIComponent(pdfId)}/page/${p}?v=240`;
      return `<div class="sheet"><img src="${src}" alt="Page ${p}" /><div class="wm">Page ${p}/${maxPrint}</div></div>`;
    }).join('');
    printWin.document.write(`<!doctype html><html><head><title>${esc(title)}</title><style>
      *{box-sizing:border-box;margin:0;padding:0;}
      body{background:#fff;font-family:Inter,system-ui,sans-serif;}
      .sheet{position:relative;page-break-after:always;display:flex;align-items:center;justify-content:center;min-height:98vh;padding:8px;}
      .sheet img{max-width:100%;max-height:95vh;object-fit:contain;}
      .wm{position:absolute;bottom:10px;right:12px;font-size:10px;font-weight:700;color:rgba(50,25,15,0.45);}
    </style></head><body>${pagesHtml}</body></html>`);
    printWin.document.close();
    window.setTimeout(() => {
      if (!printWin.closed) {
        printWin.focus();
        printWin.print();
      }
    }, 900);
  };

  // Auto-generated chapter/section markers for quick dropdown navigation
  const tocItems = useMemo(() => {
    if (pageCount <= 0) return [];
    const items: Array<{ label: string; page: number }> = [{ label: 'Sec. 01 : Cover & Start', page: 1 }];
    if (pageCount >= 4) {
      const step = Math.max(5, Math.ceil(pageCount / 8));
      let idx = 2;
      for (let p = step; p < pageCount; p += step) {
        items.push({ label: `Sec. ${String(idx).padStart(2, '0')} : Page ${p}`, page: p });
        idx += 1;
      }
      items.push({ label: `End · Page ${pageCount}`, page: pageCount });
    }
    return items;
  }, [pageCount]);

  const activeChapter = useMemo(() => {
    if (tocItems.length === 0) return subject || 'Contents';
    let best = tocItems[0];
    for (const item of tocItems) {
      if (item.page <= currentPage) best = item;
    }
    return best.label;
  }, [tocItems, currentPage, subject]);

  const isPageLocked = useCallback(
    (pNum: number) => maxAllowedPage !== null && pNum > maxAllowedPage,
    [maxAllowedPage],
  );

  const visiblePages = rightPageNum ? [currentPage, rightPageNum] : [currentPage];
  const progressPct = pageCount > 0 ? Math.min(100, Math.round((furthestVisiblePage / pageCount) * 100)) : 0;
  const isCurrentBookmarked = bookmarks.some((b) => b.pageNumber === currentPage);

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
      style={themeObj.stageStyle}
      className="fixed inset-0 z-50 flex flex-col select-none overflow-hidden text-[#FFF4D8] transition-all duration-300"
    >
      <style>{`
        @keyframes eltnoyPageTurnNext {
          0% { transform: perspective(2400px) rotateY(-20deg) rotateX(1.5deg) scale(0.98); filter: brightness(0.92); }
          45% { transform: perspective(2400px) rotateY(3deg) rotateX(0.4deg) scale(1.008); filter: brightness(1.02); }
          100% { transform: perspective(2400px) rotateY(0deg) rotateX(0deg) scale(1); filter: brightness(1); }
        }
        @keyframes eltnoyPageTurnPrev {
          0% { transform: perspective(2400px) rotateY(20deg) rotateX(1.5deg) scale(0.98); filter: brightness(0.92); }
          45% { transform: perspective(2400px) rotateY(-3deg) rotateX(0.4deg) scale(1.008); filter: brightness(1.02); }
          100% { transform: perspective(2400px) rotateY(0deg) rotateX(0deg) scale(1); filter: brightness(1); }
        }
        @keyframes eltnoyFlipLeafNext {
          0% { transform: perspective(2200px) rotateY(0deg); opacity: 0.9; }
          50% { transform: perspective(2200px) rotateY(-95deg); opacity: 0.85; }
          100% { transform: perspective(2200px) rotateY(-180deg); opacity: 0; }
        }
        @keyframes eltnoyFlipLeafPrev {
          0% { transform: perspective(2200px) rotateY(0deg); opacity: 0.9; }
          50% { transform: perspective(2200px) rotateY(95deg); opacity: 0.85; }
          100% { transform: perspective(2200px) rotateY(180deg); opacity: 0; }
        }
        .eltnoy-turn-next { animation: eltnoyPageTurnNext 0.56s cubic-bezier(0.22, 1, 0.36, 1); transform-style: preserve-3d; }
        .eltnoy-turn-prev { animation: eltnoyPageTurnPrev 0.56s cubic-bezier(0.22, 1, 0.36, 1); transform-style: preserve-3d; }
        .eltnoy-leaf-next { transform-origin: left center; animation: eltnoyFlipLeafNext 0.55s cubic-bezier(0.42, 0, 0.22, 1) forwards; }
        .eltnoy-leaf-prev { transform-origin: right center; animation: eltnoyFlipLeafPrev 0.55s cubic-bezier(0.42, 0, 0.22, 1) forwards; }
        .eltnoy-gold-slider::-webkit-slider-thumb {
          -webkit-appearance: none;
          width: 18px;
          height: 18px;
          border-radius: 9999px;
          background: radial-gradient(circle at 35% 35%, #FFF4D8, #E2B857 60%, #9E6D1F 100%);
          border: 2px solid #FFF4D8;
          box-shadow: 0 0 10px rgba(212,175,55,0.7);
          cursor: pointer;
        }
        @media (prefers-reduced-motion: reduce) {
          .eltnoy-turn-next, .eltnoy-turn-prev, .eltnoy-leaf-next, .eltnoy-leaf-prev { animation: none !important; }
        }
      `}</style>

      {/* Ambient Warm Desk Lamp Glow (Left) */}
      {readerTheme === 'mahogany' && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -left-24 top-16 h-96 w-96 rounded-full opacity-40 blur-3xl"
          style={{ background: 'radial-gradient(circle, rgba(255,213,115,0.75) 0%, rgba(212,175,55,0.18) 55%, transparent 75%)' }}
        />
      )}

      {/* ==================== TOP MAHOGANY & GOLD TOOLBAR ==================== */}
      <header
        className="relative z-30 flex flex-wrap items-center justify-between gap-2 border-b border-[#D4AF37]/40 px-3 py-2 sm:px-5 shadow-[0_6px_22px_rgba(0,0,0,0.45)]"
        style={{ background: 'linear-gradient(180deg, #3A1D10 0%, #271208 100%)' }}
      >
        {/* Left: Brand + Book Title + Chapter Dropdown */}
        <div className="flex min-w-0 items-center gap-2 sm:gap-3">
          <button
            type="button"
            onClick={() => setSidebarTab((c) => (c === 'toc' ? 'none' : 'toc'))}
            title="Table of Contents"
            aria-label="Toggle Table of Contents"
            className="grid h-8 w-8 shrink-0 place-items-center rounded-lg border border-[#D4AF37]/40 bg-[#4B2512] text-[#FDE68A] hover:bg-[#5E3018] cursor-pointer"
          >
            <ListTree className="h-4 w-4" />
          </button>

          <div className="hidden items-center gap-2 lg:flex shrink-0">
            <div className="grid h-8 w-8 place-items-center rounded-lg border border-[#D4AF37]/70 bg-gradient-to-b from-[#6B3B1E] to-[#32190F] text-[#FDE68A] shadow-inner">
              <BookOpen className="h-4 w-4" />
            </div>
            <div className="leading-tight">
              <p className="font-serif text-sm font-black tracking-wider text-[#FFF4D8]">ELTNOY</p>
              <p className="text-[9.5px] font-semibold text-[#D4AF37]">Digital Library — Flipbook Reader</p>
            </div>
          </div>

          {/* Book Title Pill */}
          <div
            title={`${title}${authorName ? ` · ${authorName}` : ''}`}
            className="flex max-w-[200px] sm:max-w-[260px] items-center gap-1.5 rounded-xl border border-[#D4AF37]/50 bg-[#221008]/90 px-3 py-1.5 shadow-inner"
          >
            <BookOpen className="h-3.5 w-3.5 shrink-0 text-[#FDE68A]" />
            <span className="truncate text-xs font-bold text-[#FFF4D8]">{title}</span>
          </div>

          {/* Chapter / Section Dropdown */}
          {hasStoredPdf && tocItems.length > 0 && (
            <div ref={chapterMenuRef} className="relative hidden md:block">
              <button
                type="button"
                onClick={() => setChapterMenuOpen((o) => !o)}
                className="inline-flex max-w-[190px] items-center gap-1.5 rounded-xl border border-[#D4AF37]/50 bg-[#221008]/90 px-3 py-1.5 text-xs font-semibold text-[#FFF4D8] hover:border-[#FDE68A] cursor-pointer"
              >
                <span className="truncate">{activeChapter}</span>
                <ChevronDown className="h-3.5 w-3.5 shrink-0 text-[#D4AF37]" />
              </button>
              {chapterMenuOpen && (
                <div className="absolute left-0 top-full z-40 mt-1.5 w-56 rounded-xl border border-[#D4AF37]/60 bg-[#2B140A] p-1.5 shadow-2xl">
                  {tocItems.map((item) => (
                    <button
                      key={item.page}
                      type="button"
                      onClick={() => {
                        goToPage(item.page);
                        setChapterMenuOpen(false);
                      }}
                      className={`flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-xs font-semibold transition cursor-pointer ${
                        currentPage === item.page
                          ? 'bg-[#D4AF37] text-[#2B140A]'
                          : 'text-[#FFF4D8] hover:bg-white/10'
                      }`}
                    >
                      <span className="truncate">{item.label}</span>
                      <span className="ml-2 text-[10px] opacity-75">p.{item.page}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          {!hasFullAccess && maxAllowedPage !== null && (
            <span className="hidden xl:inline-flex items-center gap-1 rounded-full border border-amber-400/50 bg-amber-500/20 px-2.5 py-0.5 text-[10px] font-bold text-amber-200">
              Preview ({maxAllowedPage}p)
            </span>
          )}
        </div>

        {/* Right: Search, Zoom, Single/Double, Bookmark, Theme, Print/Buy, Fullscreen, Close */}
        <div className="flex flex-wrap items-center gap-1.5">
          {/* Search Button */}
          {hasStoredPdf && (
            <button
              type="button"
              onClick={() => setSidebarTab((c) => (c === 'search' ? 'none' : 'search'))}
              title="Search inside PDF"
              aria-label="Search inside PDF"
              className={`grid h-8 w-8 place-items-center rounded-xl border transition cursor-pointer ${
                sidebarTab === 'search'
                  ? 'border-[#FDE68A] bg-[#D4AF37] text-[#2B140A]'
                  : 'border-[#D4AF37]/50 bg-[#221008]/90 text-[#FDE68A] hover:bg-[#3E2012]'
              }`}
            >
              <Search className="h-3.5 w-3.5" />
            </button>
          )}

          {/* Zoom Pill (- 100% +) */}
          <div className="hidden sm:flex items-center gap-1 rounded-xl border border-[#D4AF37]/50 bg-[#221008]/90 px-1.5 py-1 text-xs font-bold text-[#FFF4D8]">
            <button
              type="button"
              onClick={() => setZoom((z) => Math.max(70, z - 15))}
              aria-label="Zoom out"
              className="rounded-lg p-0.5 text-[#FDE68A] hover:bg-white/10 cursor-pointer"
            >
              <ZoomOut className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setZoom(100)}
              title="Reset zoom"
              className="min-w-[40px] text-center text-[11px] font-extrabold text-[#FFF4D8] cursor-pointer"
            >
              {zoom}%
            </button>
            <button
              type="button"
              onClick={() => setZoom((z) => Math.min(180, z + 15))}
              aria-label="Zoom in"
              className="rounded-lg p-0.5 text-[#FDE68A] hover:bg-white/10 cursor-pointer"
            >
              <ZoomIn className="h-3.5 w-3.5" />
            </button>
          </div>

          {/* Single / Double Spread Segmented Pill */}
          {hasStoredPdf && !isMobile && pageCount > 1 && readerMode === 'flipbook' && (
            <div className="inline-flex items-center rounded-xl border border-[#D4AF37]/55 bg-[#221008]/90 p-0.5 text-[11px] font-extrabold">
              <button
                type="button"
                onClick={() => setSpreadMode('single')}
                className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 transition cursor-pointer ${
                  spreadMode === 'single'
                    ? 'bg-gradient-to-b from-[#FDE68A] to-[#D4AF37] text-[#2B140A] shadow-xs'
                    : 'text-[#FFF4D8]/80 hover:text-white'
                }`}
              >
                <FileText className="h-3 w-3" /> Single
              </button>
              <button
                type="button"
                onClick={() => {
                  setSpreadMode('double');
                  setCurrentPage((p) => (p % 2 === 0 && p > 1 ? p - 1 : p));
                }}
                className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 transition cursor-pointer ${
                  spreadMode === 'double'
                    ? 'bg-gradient-to-b from-[#FDE68A] to-[#D4AF37] text-[#2B140A] shadow-xs'
                    : 'text-[#FFF4D8]/80 hover:text-white'
                }`}
              >
                <BookOpen className="h-3 w-3" /> Double
              </button>
            </div>
          )}

          {/* Accessible Scroll Mode Toggle */}
          {hasStoredPdf && (
            <button
              type="button"
              onClick={() => setReaderMode((m) => (m === 'flipbook' ? 'scroll' : 'flipbook'))}
              title={readerMode === 'flipbook' ? 'Switch to Continuous Scroll Mode' : 'Switch to Flipbook Mode'}
              className={`hidden md:inline-flex items-center gap-1 rounded-xl border px-2.5 py-1.5 text-[11px] font-bold transition cursor-pointer ${
                readerMode === 'scroll'
                  ? 'border-[#FDE68A] bg-[#D4AF37] text-[#2B140A]'
                  : 'border-[#D4AF37]/50 bg-[#221008]/90 text-[#FFF4D8] hover:bg-[#3E2012]'
              }`}
            >
              <ScrollText className="h-3.5 w-3.5" />
            </button>
          )}

          {/* Bookmark Button */}
          {hasStoredPdf && (
            <button
              type="button"
              onClick={() => setSidebarTab((c) => (c === 'bookmarks' ? 'none' : 'bookmarks'))}
              title="Bookmarks"
              aria-label="Bookmarks"
              className={`grid h-8 w-8 place-items-center rounded-xl border transition cursor-pointer ${
                sidebarTab === 'bookmarks' || isCurrentBookmarked
                  ? 'border-[#FDE68A] bg-[#D4AF37] text-[#2B140A]'
                  : 'border-[#D4AF37]/50 bg-[#221008]/90 text-[#FDE68A] hover:bg-[#3E2012]'
              }`}
            >
              {isCurrentBookmarked ? <BookmarkCheck className="h-3.5 w-3.5" /> : <Bookmark className="h-3.5 w-3.5" />}
            </button>
          )}

          {/* Dark / Sepia / Light Theme Toggle Pill */}
          <div className="inline-flex items-center rounded-full border border-[#D4AF37]/55 bg-[#221008]/90 p-0.5">
            <button
              type="button"
              onClick={() => setReaderTheme('mahogany')}
              title="Dark Library Mode"
              aria-label="Dark Library Mode"
              className={`grid h-6 w-6 place-items-center rounded-full transition cursor-pointer ${
                readerTheme === 'mahogany' ? 'bg-gradient-to-b from-[#FDE68A] to-[#D4AF37] text-[#2B140A]' : 'text-[#FDE68A]/75 hover:text-white'
              }`}
            >
              <Moon className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setReaderTheme('sepia')}
              title="Warm Sepia Mode"
              aria-label="Warm Sepia Mode"
              className={`grid h-6 w-6 place-items-center rounded-full text-[9px] font-black transition cursor-pointer ${
                readerTheme === 'sepia' ? 'bg-gradient-to-b from-[#FDE68A] to-[#D4AF37] text-[#2B140A]' : 'text-[#FDE68A]/75 hover:text-white'
              }`}
            >
              S
            </button>
            <button
              type="button"
              onClick={() => setReaderTheme('light')}
              title="Light Mode"
              aria-label="Light Mode"
              className={`grid h-6 w-6 place-items-center rounded-full transition cursor-pointer ${
                readerTheme === 'light' ? 'bg-gradient-to-b from-[#FDE68A] to-[#D4AF37] text-[#2B140A]' : 'text-[#FDE68A]/75 hover:text-white'
              }`}
            >
              <Sun className="h-3.5 w-3.5" />
            </button>
          </div>

          {/* Sound Toggle */}
          <button
            type="button"
            onClick={() => {
              setSoundEnabled((s) => {
                const next = !s;
                if (next) playBookmarkSound();
                return next;
              });
            }}
            title={soundEnabled ? 'Mute page turn sound' : 'Enable page turn sound'}
            aria-label="Toggle sound"
            className="hidden lg:grid h-8 w-8 place-items-center rounded-xl border border-[#D4AF37]/45 bg-[#221008]/90 text-[#FDE68A] hover:bg-[#3E2012] cursor-pointer"
          >
            {soundEnabled ? <Volume2 className="h-3.5 w-3.5" /> : <VolumeX className="h-3.5 w-3.5 opacity-60" />}
          </button>

          {/* Print (if permitted) */}
          {resolvedPrintable && (
            <button
              type="button"
              onClick={handlePrint}
              title="Print"
              className="hidden sm:inline-flex items-center gap-1 rounded-xl border border-[#D4AF37]/60 bg-[#075E42] px-2.5 py-1.5 text-[11px] font-bold text-[#FFF4D8] hover:brightness-110 cursor-pointer"
            >
              <Printer className="h-3.5 w-3.5" /> Print
            </button>
          )}

          {/* Purchase CTA if Preview-Limited */}
          {!hasFullAccess && priceInr > 0 && onRequestPurchase && (
            <button
              type="button"
              onClick={onRequestPurchase}
              className="inline-flex items-center gap-1 rounded-xl border border-[#FDE68A] bg-gradient-to-b from-[#0A7B56] to-[#075E42] px-3 py-1.5 text-[11px] font-black text-[#FFF4D8] shadow-md hover:brightness-110 cursor-pointer"
            >
              <ShoppingCart className="h-3.5 w-3.5 text-[#FDE68A]" /> Buy ₹{priceInr}
            </button>
          )}

          {/* Fullscreen */}
          <button
            type="button"
            onClick={() => void toggleFullscreen()}
            aria-label={isFullscreen ? 'Exit Fullscreen' : 'Enter Fullscreen'}
            className="hidden sm:grid h-8 w-8 place-items-center rounded-xl border border-[#D4AF37]/50 bg-[#221008]/90 text-[#FDE68A] hover:bg-[#3E2012] cursor-pointer"
          >
            {isFullscreen ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
          </button>

          {/* Close Reader */}
          <button
            type="button"
            onClick={onClose}
            aria-label="Close reader"
            className="grid h-8 w-8 place-items-center rounded-full border border-[#D4AF37]/65 bg-[#3A190C] text-[#FFF4D8] hover:bg-rose-700 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </header>

      {/* Thin Golden Progress Hairline */}
      {pageCount > 0 && (
        <div className="h-[3px] w-full bg-[#2A140B]">
          <div
            className="h-full bg-gradient-to-r from-[#D4AF37] via-[#FDE68A] to-[#D4AF37] transition-all duration-300"
            style={{ width: `${progressPct}%` }}
          />
        </div>
      )}

      {notice && (
        <div className="pointer-events-none absolute left-1/2 top-16 z-40 -translate-x-1/2 rounded-full border border-[#D4AF37]/70 bg-[#2B140A]/95 px-4 py-1.5 text-xs font-bold text-[#FFF4D8] shadow-xl">
          {notice}
        </div>
      )}

      {/* ==================== MAIN BODY: SIDEBAR + READING DESK STAGE ==================== */}
      <div className="relative flex min-h-0 flex-1 overflow-hidden">
        {/* Left Wooden Drawer Sidebar (Thumbnails / TOC / Search / Bookmarks) */}
        {sidebarTab !== 'none' && hasStoredPdf && pdfId && (
          <aside className="z-20 flex w-64 shrink-0 flex-col overflow-y-auto border-r border-[#D4AF37]/35 bg-[#2A140B]/95 p-3 text-[#FFF4D8] shadow-2xl backdrop-blur-sm">
            <div className="mb-3 flex items-center justify-between border-b border-[#D4AF37]/25 pb-2">
              <span className="font-serif text-xs font-black tracking-wide text-[#FDE68A]">
                {sidebarTab === 'thumbnails' && 'Page Thumbnails'}
                {sidebarTab === 'toc' && 'Chapters & Contents'}
                {sidebarTab === 'search' && 'Search Inside PDF'}
                {sidebarTab === 'bookmarks' && 'Saved Bookmarks'}
              </span>
              <button
                type="button"
                onClick={() => setSidebarTab('none')}
                className="rounded-lg p-1 text-[#FDE68A]/70 hover:bg-white/10 hover:text-white cursor-pointer"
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
                      className={`flex flex-col items-center rounded-xl border p-1.5 transition cursor-pointer ${
                        active
                          ? 'border-[#FDE68A] bg-[#D4AF37]/25 ring-1 ring-[#FDE68A]'
                          : 'border-[#D4AF37]/25 bg-black/25 hover:border-[#D4AF37]/60'
                      }`}
                    >
                      {locked ? (
                        <div className="grid h-24 w-full place-items-center rounded-lg bg-black/40 text-[#FDE68A]">
                          <Lock className="h-4 w-4" />
                        </div>
                      ) : (
                        <img
                          src={`/api/public/mcq-studio/pdf-mart/${encodeURIComponent(pdfId)}/page/${p}?v=240`}
                          alt={`Thumbnail page ${p}`}
                          loading="lazy"
                          className="h-24 w-full rounded-lg bg-white object-cover"
                        />
                      )}
                      <span className="mt-1 text-[10px] font-bold text-[#FFF4D8]">Page {p}</span>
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
                        ? 'bg-gradient-to-r from-[#D4AF37] to-[#B98D24] text-[#2B140A]'
                        : 'bg-white/5 text-[#FFF4D8] hover:bg-white/10'
                    }`}
                  >
                    <span className="truncate">{item.label}</span>
                    <span className="ml-2 text-[10px] opacity-80">p.{item.page}</span>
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
                    className="min-w-0 flex-1 rounded-xl border border-[#D4AF37]/40 bg-black/35 px-2.5 py-1.5 text-xs text-[#FFF4D8] placeholder:text-[#FFF4D8]/45 focus:border-[#FDE68A] focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={searchLoading}
                    className="rounded-xl bg-[#D4AF37] px-2.5 py-1.5 text-xs font-black text-[#2B140A] hover:brightness-110 cursor-pointer"
                  >
                    Go
                  </button>
                </form>
                {searchLoading ? (
                  <p className="text-xs text-[#FFF4D8]/70">Searching pages…</p>
                ) : searchExecuted && searchMatches.length === 0 ? (
                  <p className="text-xs text-[#FFF4D8]/70">No matching text found in accessible pages.</p>
                ) : (
                  <div className="space-y-2">
                    {searchMatches.map((m, i) => (
                      <button
                        key={`${m.page}-${i}`}
                        type="button"
                        onClick={() => goToPage(m.page)}
                        className="w-full rounded-xl border border-[#D4AF37]/25 bg-black/25 p-2.5 text-left text-xs transition hover:border-[#FDE68A] cursor-pointer"
                      >
                        <p className="font-bold text-[#FDE68A]">Page {m.page}</p>
                        <p className="mt-0.5 line-clamp-3 text-[11px] text-[#FFF4D8]/85">{m.snippet}</p>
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
                    className="min-w-0 flex-1 rounded-xl border border-[#D4AF37]/40 bg-black/35 px-2.5 py-1.5 text-xs text-[#FFF4D8] placeholder:text-[#FFF4D8]/45 focus:border-[#FDE68A] focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => void handleAddBookmark()}
                    className="rounded-xl bg-[#D4AF37] px-2.5 py-1.5 text-xs font-black text-[#2B140A] hover:brightness-110 cursor-pointer"
                  >
                    Save
                  </button>
                </div>
                {bookmarks.length === 0 ? (
                  <p className="text-xs text-[#FFF4D8]/65">No bookmarks yet. Save any page to jump back quickly.</p>
                ) : (
                  <div className="space-y-1.5">
                    {bookmarks.map((bm) => (
                      <div
                        key={bm.id}
                        className="flex items-center justify-between gap-2 rounded-xl border border-[#D4AF37]/25 bg-black/25 px-2.5 py-2 text-xs"
                      >
                        <button
                          type="button"
                          onClick={() => goToPage(bm.pageNumber)}
                          className="min-w-0 flex-1 text-left cursor-pointer"
                        >
                          <p className="truncate font-bold text-[#FFF4D8]">{bm.label}</p>
                          <p className="text-[10px] text-[#FDE68A]/80">Page {bm.pageNumber}</p>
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

        {/* Main Wooden Desk Stage */}
        <main
          onTouchStart={handleTouchStart}
          onTouchEnd={handleTouchEnd}
          onWheel={handleWheel}
          onScroll={handleMainScroll}
          className={`relative flex flex-1 flex-col overflow-auto px-2 py-2 sm:px-4 ${zoom > 100 && readerMode === 'flipbook' ? 'items-start justify-start' : 'items-center justify-center'}`}
        >
          {/* Subtle Wooden Desk Tabletop Horizon Strip at Bottom */}
          <div
            aria-hidden="true"
            style={themeObj.deskSurfaceStyle}
            className="pointer-events-none absolute inset-x-0 bottom-0 h-20 border-t border-[#D4AF37]/25 opacity-90 shadow-[inset_0_12px_28px_rgba(0,0,0,0.45)]"
          />

          {loadingMeta ? (
            <div className="relative z-10 flex flex-col items-center gap-3 text-center">
              <div className="h-10 w-10 animate-spin rounded-full border-4 border-[#D4AF37]/30 border-t-[#FDE68A]" />
              <p className="text-xs font-bold text-[#FFF4D8]">Opening hardcover flipbook…</p>
            </div>
          ) : loadError ? (
            <div className="relative z-10 max-w-md rounded-2xl border border-rose-400/40 bg-[#2B140A]/95 p-6 text-center shadow-2xl">
              <AlertCircle className="mx-auto h-8 w-8 text-rose-400" />
              <p className="mt-2 text-sm font-bold text-[#FFF4D8]">Publication Unavailable</p>
              <p className="mt-1 text-xs text-[#FFF4D8]/75">{loadError}</p>
            </div>
          ) : hasStoredPdf && pdfId && pageCount > 0 ? (
            readerMode === 'scroll' ? (
              /* Accessible Continuous Scroll Reading Mode */
              <div className="relative z-10 flex w-full max-w-3xl flex-col items-center gap-5 py-2">
                {scrollWindowPages.length > 0 && scrollWindowPages[0] > 1 && (
                  <button
                    type="button"
                    onClick={() => goToPage(Math.max(1, scrollWindowPages[0] - 1), 'prev')}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-[#D4AF37]/60 bg-[#2B140A] px-4 py-2 text-xs font-extrabold text-[#FDE68A] hover:bg-[#3E2012] cursor-pointer"
                  >
                    <ChevronLeft className="h-3.5 w-3.5" /> Load Previous Pages
                  </button>
                )}
                {scrollWindowPages.map((pNum) => (
                  <div key={pNum} className="w-full overflow-hidden rounded-2xl border border-[#D4AF37]/35 bg-[#FDFBF5] shadow-2xl">
                    <div className="flex items-center justify-between border-b border-[#E5D5B7] bg-[#FAF2E1] px-3.5 py-1.5 text-[11px] font-bold text-[#59321D]">
                      <span>Page {pNum} of {pageCount}</span>
                    </div>
                    {isPageLocked(pNum) ? (
                      <div className="flex flex-col items-center justify-center gap-3 p-10 text-center text-[#32190F]">
                        <Lock className="h-8 w-8 text-[#6528D7]" />
                        <p className="text-sm font-extrabold">Free Preview Ended at Page {maxAllowedPage}</p>
                        <p className="text-xs text-[#59321D]/80">Purchase this book to unlock all {pageCount} pages.</p>
                        {onRequestPurchase && (
                          <button
                            type="button"
                            onClick={onRequestPurchase}
                            className="rounded-xl bg-[#075E42] px-5 py-2 text-xs font-extrabold text-[#FFF4D8] hover:brightness-110 cursor-pointer"
                          >
                            Buy Full Book · ₹{priceInr}
                          </button>
                        )}
                      </div>
                    ) : (
                      <img
                        src={`/api/public/mcq-studio/pdf-mart/${encodeURIComponent(pdfId)}/page/${pNum}?v=240`}
                        alt={`${title} — Page ${pNum}`}
                        loading="lazy"
                        style={{ width: `${zoom}%`, margin: '0 auto', filter: themeObj.pageFilter }}
                        className="block max-w-full object-contain"
                      />
                    )}
                  </div>
                ))}
                {scrollWindowPages.length > 0 && scrollWindowPages[scrollWindowPages.length - 1] < pageCount && (
                  <button
                    type="button"
                    onClick={() => goToPage(Math.min(pageCount, scrollWindowPages[scrollWindowPages.length - 1] + 1), 'next')}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-b from-[#D4AF37] to-[#B58A21] px-4 py-2 text-xs font-black text-[#2B140A] shadow-lg cursor-pointer"
                  >
                    Load Next Pages <ChevronRight className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            ) : (
              /* Realistic Open Hardcover Book on Mahogany Desk */
              <div className={`relative z-10 flex items-center justify-center gap-2 sm:gap-3 ${zoom > 100 ? 'm-auto w-max px-12 py-4' : 'w-full max-w-[98vw]'}`}>
                {/* Left Golden Circular Arrow */}
                <button
                  type="button"
                  disabled={currentPage <= 1}
                  onClick={() => { setAutoFlip(false); handlePrev(); }}
                  aria-label="Previous page"
                  className={`fixed top-1/2 -translate-y-1/2 z-40 grid h-11 w-11 shrink-0 place-items-center rounded-full border-2 border-[#E6C068] bg-gradient-to-b from-[#4E2A14] to-[#261108] text-[#FFF4D8] shadow-[0_6px_18px_rgba(0,0,0,0.65)] transition hover:scale-105 hover:border-[#FFF4D8] disabled:opacity-25 cursor-pointer ${sidebarTab !== 'none' ? 'left-[17rem]' : 'left-3'}`}
                >
                  <ChevronLeft className="h-5 w-5" />
                </button>

                {/* Open Hardcover Book Wrapper */}
                <div
                  style={{ perspective: '2400px' }}
                  className="transition-all duration-200"
                >
                  <div
                    key={`${currentPage}-${effectiveSpread}`}
                    className={`relative rounded-[18px] border-[3px] border-[#6A3B1E] bg-gradient-to-b from-[#4E2814] via-[#34190C] to-[#1D0D06] p-1.5 sm:p-2 shadow-[0_32px_70px_rgba(0,0,0,0.75)] ${
                      flipDir === 'next' ? 'eltnoy-turn-next' : flipDir === 'prev' ? 'eltnoy-turn-prev' : ''
                    }`}
                  >
                    {/* Thick Stacked Page Edges (Left & Right) */}
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-y-3 left-1 w-2 rounded-l-sm bg-[repeating-linear-gradient(90deg,#d8ccb8_0px,#f5eee0_1px,#c8b99f_2px)] shadow-inner"
                    />
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-y-3 right-1 w-2 rounded-r-sm bg-[repeating-linear-gradient(90deg,#c8b99f_0px,#f5eee0_1px,#d8ccb8_2px)] shadow-inner"
                    />

                    {/* Cream Open Book Spread */}
                    <div
                      style={{ backgroundColor: themeObj.pageBg }}
                      className={`relative grid gap-0 overflow-hidden rounded-[8px] shadow-inner ${
                        effectiveSpread === 'double' && rightPageNum ? 'grid-cols-2' : 'grid-cols-1'
                      }`}
                    >
                      {/* Realistic Center Spine Crease Shadow */}
                      {effectiveSpread === 'double' && rightPageNum && (
                        <div
                          aria-hidden="true"
                          className="pointer-events-none absolute inset-y-0 left-1/2 z-30 w-9 -translate-x-1/2 bg-gradient-to-r from-transparent via-[#2A140B]/35 to-transparent"
                        />
                      )}

                      {/* 3D Turning Page Leaf */}
                      {flipDir === 'next' && (
                        <div
                          aria-hidden="true"
                          className={`eltnoy-leaf-next pointer-events-none absolute inset-y-0 right-0 z-40 ${
                            effectiveSpread === 'double' && rightPageNum ? 'w-1/2' : 'w-full'
                          } bg-gradient-to-l from-[#FFF4D8]/95 via-white/90 to-[#C8B99F]/80 shadow-[-18px_0_36px_rgba(0,0,0,0.32)]`}
                        />
                      )}
                      {flipDir === 'prev' && (
                        <div
                          aria-hidden="true"
                          className={`eltnoy-leaf-prev pointer-events-none absolute inset-y-0 left-0 z-40 ${
                            effectiveSpread === 'double' && rightPageNum ? 'w-1/2' : 'w-full'
                          } bg-gradient-to-r from-[#FFF4D8]/95 via-white/90 to-[#C8B99F]/80 shadow-[18px_0_36px_rgba(0,0,0,0.32)]`}
                        />
                      )}

                      {visiblePages.map((pNum, idx) => (
                        <div
                          key={pNum}
                          style={{ backgroundColor: themeObj.pageBg }}
                          className={`relative flex min-h-[68vh] min-w-[300px] items-center justify-center ${
                            effectiveSpread === 'double' && idx === 0 && rightPageNum
                              ? 'border-r border-[#D6C7AF] shadow-[inset_-16px_0_26px_-14px_rgba(50,25,15,0.3)]'
                              : effectiveSpread === 'double' && idx === 1
                                ? 'shadow-[inset_16px_0_26px_-14px_rgba(50,25,15,0.3)]'
                                : ''
                          }`}
                        >
                          {isPageLocked(pNum) ? (
                            <div className="flex max-w-xs flex-col items-center justify-center gap-3 p-8 text-center text-[#32190F]">
                              <div className="grid h-12 w-12 place-items-center rounded-2xl border border-[#D4AF37]/60 bg-[#FFF4D8] text-[#59321D]">
                                <Lock className="h-6 w-6" />
                              </div>
                              <h3 className="font-serif text-sm font-black">Free Preview Limit Reached</h3>
                              <p className="text-xs text-[#59321D]/85">
                                Preview includes the first {maxAllowedPage} pages. Purchase to unlock all {pageCount} pages.
                              </p>
                              {onRequestPurchase && (
                                <button
                                  type="button"
                                  onClick={onRequestPurchase}
                                  className="rounded-xl border border-[#D4AF37] bg-[#075E42] px-4 py-2 text-xs font-extrabold text-[#FFF4D8] shadow-md hover:brightness-110 cursor-pointer"
                                >
                                  Buy Full Book · ₹{priceInr}
                                </button>
                              )}
                            </div>
                          ) : pageImgError[pNum] ? (
                            <div className="flex flex-col items-center justify-center gap-2.5 p-8 text-center text-[#59321D]/80">
                              <FileText className="h-8 w-8" />
                              <p className="text-xs font-bold">Page {pNum} could not be rendered.</p>
                              <button
                                type="button"
                                onClick={() => {
                                  setPageImgError((prev) => ({ ...prev, [pNum]: false }));
                                  setPageRetryNonce((prev) => ({ ...prev, [pNum]: (prev[pNum] ?? 0) + 1 }));
                                }}
                                className="rounded-lg border border-[#D4AF37] bg-[#3A1D10] px-3 py-1 text-[11px] font-bold text-[#FFF4D8] hover:brightness-110 cursor-pointer"
                              >
                                Retry Page
                              </button>
                            </div>
                          ) : (
                            <img
                              src={`/api/public/mcq-studio/pdf-mart/${encodeURIComponent(pdfId)}/page/${pNum}?v=240${pageRetryNonce[pNum] ? `&r=${pageRetryNonce[pNum]}` : ''}`}
                              alt={`${title} — Page ${pNum}`}
                              draggable={false}
                              style={{
                                filter: themeObj.pageFilter,
                                ...(zoom !== 100
                                  ? {
                                      height: `${Math.round((effectiveSpread === 'double' && rightPageNum ? 80 : 82) * (zoom / 100))}vh`,
                                      maxHeight: 'none',
                                      maxWidth: 'none',
                                    }
                                  : {}),
                              }}
                              onError={() => setPageImgError((prev) => ({ ...prev, [pNum]: true }))}
                              className={`block w-auto object-contain ${zoom === 100 ? (effectiveSpread === 'double' && rightPageNum ? 'max-h-[80vh] max-w-[46vw]' : 'max-h-[82vh] max-w-[92vw]') : ''}`}
                            />
                          )}

                        </div>
                      ))}

                      {/* Interactive Page-Turn Corners */}
                      {currentPage > 1 && (
                        <button
                          type="button"
                          onClick={() => { setAutoFlip(false); handlePrev(); }}
                          title="Previous page"
                          aria-label="Flip to previous page"
                          className="group/corner absolute bottom-0 left-0 z-30 h-14 w-14 cursor-pointer focus:outline-none"
                        >
                          <span className="block h-full w-full rounded-tr-2xl bg-gradient-to-tr from-[#32190F]/25 via-[#FFF4D8]/80 to-transparent opacity-0 transition-all duration-200 group-hover/corner:opacity-100" />
                        </button>
                      )}
                      {currentPage + stepSize <= pageCount && (
                        <button
                          type="button"
                          onClick={() => { setAutoFlip(false); handleNext(); }}
                          title="Next page"
                          aria-label="Flip to next page"
                          className="group/corner absolute bottom-0 right-0 z-30 h-14 w-14 cursor-pointer focus:outline-none"
                        >
                          <span className="block h-full w-full rounded-tl-2xl bg-gradient-to-tl from-[#32190F]/25 via-[#FFF4D8]/80 to-transparent opacity-0 transition-all duration-200 group-hover/corner:opacity-100" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                {/* Right Golden Circular Arrow */}
                <button
                  type="button"
                  disabled={currentPage + stepSize > pageCount}
                  onClick={() => { setAutoFlip(false); handleNext(); }}
                  aria-label="Next page"
                  className="fixed right-3 top-1/2 -translate-y-1/2 z-40 grid h-11 w-11 shrink-0 place-items-center rounded-full border-2 border-[#E6C068] bg-gradient-to-b from-[#4E2A14] to-[#261108] text-[#FFF4D8] shadow-[0_6px_18px_rgba(0,0,0,0.65)] transition hover:scale-105 hover:border-[#FFF4D8] disabled:opacity-25 cursor-pointer"
                >
                  <ChevronRight className="h-5 w-5" />
                </button>
              </div>
            )
          ) : (
            /* External Link Fallback */
            <div className="relative z-10 flex h-[68vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border-2 border-[#D4AF37]/50 bg-white shadow-2xl">
              <iframe
                src={toEmbeddableExternalUrl(fileUrl)}
                title={title}
                sandbox="allow-scripts allow-same-origin"
                className="h-full w-full border-0"
              />
            </div>
          )}

          {description && (
            <p className="relative z-10 mt-2 max-w-2xl truncate text-center text-[11px] text-[#FFF4D8]/75">
              {description}
              {sizeBytes ? ` · ${formatBytes(sizeBytes)}` : ''}
            </p>
          )}
        </main>
      </div>

      {/* ==================== BOTTOM MAHOGANY & GOLD CONTROLS BAR ==================== */}
      {hasStoredPdf && pageCount > 0 && (
        <footer
          className="relative z-30 border-t border-[#D4AF37]/40 px-3 py-2.5 sm:px-6 shadow-[0_-8px_24px_rgba(0,0,0,0.5)]"
          style={{ background: 'linear-gradient(180deg, #3A1D10 0%, #241007 100%)' }}
        >
          <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2.5 sm:gap-4">
            {/* Left: « Previous */}
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={currentPage <= 1}
                onClick={() => goToPage(1, 'prev')}
                aria-label="First page"
                className="hidden sm:grid h-8 w-8 place-items-center rounded-xl border border-[#D4AF37]/45 bg-[#221008] text-[#FDE68A] hover:bg-[#3E2012] disabled:opacity-30 cursor-pointer"
              >
                <ChevronsLeft className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                disabled={currentPage <= 1}
                onClick={() => { setAutoFlip(false); handlePrev(); }}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#D4AF37]/65 bg-[#221008] px-3.5 py-1.5 text-xs font-bold text-[#FFF4D8] hover:border-[#FDE68A] hover:bg-[#3E2012] disabled:opacity-30 cursor-pointer"
              >
                <ChevronsLeft className="h-3.5 w-3.5 text-[#FDE68A]" /> Previous
              </button>
            </div>

            {/* Golden Page Progress Slider */}
            {pageCount > 1 && (
              <div className="flex min-w-[120px] flex-1 max-w-xs items-center gap-2">
                <input
                  type="range"
                  min={1}
                  max={pageCount}
                  value={currentPage}
                  onChange={(e) => { setAutoFlip(false); goToPage(Number(e.target.value)); }}
                  aria-label="Page slider"
                  className="eltnoy-gold-slider h-2 flex-1 appearance-none rounded-full bg-[#4E2A14] accent-[#D4AF37]"
                />
              </div>
            )}

            {/* Center: Page X of Y (click to jump) + Thumbnails Grid + Next » */}
            <div className="flex items-center gap-2">
              {editingPageInput ? (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    const parsed = parseInt(pageInput, 10);
                    if (Number.isFinite(parsed)) goToPage(parsed);
                    setEditingPageInput(false);
                  }}
                  className="flex items-center gap-1 rounded-xl border border-[#FDE68A] bg-[#221008] px-2.5 py-1 text-xs font-bold text-[#FFF4D8]"
                >
                  <span>Page</span>
                  <input
                    autoFocus
                    type="number"
                    min={1}
                    max={pageCount}
                    value={pageInput}
                    onBlur={() => setEditingPageInput(false)}
                    onChange={(e) => setPageInput(e.target.value)}
                    aria-label="Jump to page number"
                    className="w-12 rounded bg-black/50 px-1.5 py-0.5 text-center text-xs font-black text-[#FDE68A] focus:outline-none"
                  />
                  <span>of {pageCount}</span>
                </form>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setPageInput(String(currentPage));
                    setEditingPageInput(true);
                  }}
                  title="Click to jump to a specific page"
                  className="rounded-xl border border-[#D4AF37]/60 bg-[#221008] px-4 py-1.5 text-xs font-extrabold text-[#FFF4D8] hover:border-[#FDE68A] cursor-pointer"
                >
                  Page {currentPage}
                  {rightPageNum ? `–${rightPageNum}` : ''} of {pageCount}
                </button>
              )}

              {/* Page Thumbnails Grid Button */}
              <button
                type="button"
                onClick={() => setSidebarTab((c) => (c === 'thumbnails' ? 'none' : 'thumbnails'))}
                title="Page Thumbnails"
                aria-label="Page Thumbnails"
                className={`grid h-8 w-8 place-items-center rounded-xl border transition cursor-pointer ${
                  sidebarTab === 'thumbnails'
                    ? 'border-[#FDE68A] bg-[#D4AF37] text-[#2B140A]'
                    : 'border-[#D4AF37]/55 bg-[#221008] text-[#FDE68A] hover:bg-[#3E2012]'
                }`}
              >
                <LayoutGrid className="h-4 w-4" />
              </button>

              {/* Auto-flip play/pause */}
              {!isMobile && pageCount > 1 && readerMode === 'flipbook' && (
                <button
                  type="button"
                  onClick={() => setAutoFlip((v) => !v)}
                  title={autoFlip ? 'Pause Auto-Flip' : 'Auto-Flip Pages'}
                  className={`hidden md:grid h-8 w-8 place-items-center rounded-xl border transition cursor-pointer ${
                    autoFlip
                      ? 'border-emerald-300 bg-[#075E42] text-white'
                      : 'border-[#D4AF37]/50 bg-[#221008] text-[#FDE68A] hover:bg-[#3E2012]'
                  }`}
                >
                  {autoFlip ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                </button>
              )}

              {/* Next » */}
              <button
                type="button"
                disabled={currentPage + stepSize > pageCount}
                onClick={() => { setAutoFlip(false); handleNext(); }}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#D4AF37]/65 bg-[#221008] px-3.5 py-1.5 text-xs font-bold text-[#FFF4D8] hover:border-[#FDE68A] hover:bg-[#3E2012] disabled:opacity-30 cursor-pointer"
              >
                Next <ChevronsRight className="h-3.5 w-3.5 text-[#FDE68A]" />
              </button>
            </div>

            {/* Right: Protected Flipbook · ELTNOY Badge */}
            <div
              title={COPY_PROTECTION_HONEST_NOTE}
              className="hidden lg:inline-flex items-center gap-1.5 rounded-xl border border-[#D4AF37]/45 bg-[#221008]/90 px-3 py-1.5 text-[11px] font-bold text-[#FFF4D8]"
            >
              <Shield className="h-3.5 w-3.5 text-[#D4AF37]" />
              <span>Protected Flipbook · ELTNOY</span>
            </div>
          </div>
        </footer>
      )}
    </div>
  );
};
