import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  BookOpen,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  FileText,
  Flame,
  GraduationCap,
  Heart,
  Library,
  Lock,
  Printer,
  Search,
  Share2,
  ShoppingCart,
  Sparkles,
  User,
  X,
} from 'lucide-react';
import type { McqNoteItem, McqPdfMartItem, McqPdfReadingProgress, McqPdfStorefrontSettings } from '../types';
import { PdfFlipbookReader } from './PdfFlipbookReader';
import { formatBytes, formatDateShort, getPdfThumbnailUrl, getSubjectTheme } from './pdfMartUtils';

export interface PdfMartStudentStorefrontProps {
  channelName: string;
  channelHandle?: string;
  academyBannerUrl?: string;
  pdfMartItems: McqPdfMartItem[];
  sessionNotes: McqNoteItem[];
  storefrontSettings?: Partial<McqPdfStorefrontSettings>;
  onShare?: (label: string, path: string, text: string) => void;
}

interface UnifiedStudentBook {
  id: string;
  rawPdfId?: string;
  title: string;
  authorName: string;
  coverImageUrl?: string;
  hasStoredPdf: boolean;
  subject: string;
  examCategory?: string;
  language?: string;
  description: string;
  fileUrl: string;
  priceInr: number;
  pageCount: number;
  previewPageLimit: number;
  sizeBytes?: number;
  allowPrint: boolean;
  allowDownload: boolean;
  readerCount: number;
  viewCount: number;
  createdAt: string;
  updatedAt?: string;
}

type StoreTab = 'browse' | 'purchased' | 'continue' | 'wishlist';

const StudentBookCover: React.FC<{ book: UnifiedStudentBook; className?: string }> = ({ book, className = '' }) => {
  const [thumbErr, setThumbErr] = useState(false);
  useEffect(() => {
    setThumbErr(false);
  }, [book.id, book.coverImageUrl, book.updatedAt]);
  const theme = getSubjectTheme(book.subject);
  const autoThumb = book.rawPdfId ? getPdfThumbnailUrl(book.rawPdfId, book.hasStoredPdf, book.updatedAt) : null;
  const src = book.coverImageUrl || (!thumbErr ? autoThumb : null);

  if (src) {
    return (
      <img
        src={src}
        alt={book.title}
        loading="lazy"
        onError={() => setThumbErr(true)}
        className={`h-full w-full bg-white object-cover ${className}`}
      />
    );
  }
  return (
    <div
      className={`flex h-full w-full flex-col justify-between bg-gradient-to-br ${theme.gradient} p-3 text-[#FFF4D8] ${className}`}
    >
      <span className="w-fit rounded bg-black/25 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide text-[#FDE68A]">
        {book.subject}
      </span>
      <div className="my-auto text-center">
        <p className="line-clamp-3 font-serif text-xs font-black leading-snug drop-shadow-xs">{book.title}</p>
        <p className="mt-1 truncate text-[9px] text-[#FFF4D8]/80">{book.authorName}</p>
      </div>
      <div className="mx-auto flex h-7 w-7 items-center justify-center rounded-full border border-[#FDE68A]/50 bg-black/20">
        <BookOpen className="h-3.5 w-3.5 text-[#FDE68A]" />
      </div>
    </div>
  );
};

/* ============================================================================
 * WARM WOODEN BOOKCASE SHELF (Matches Luxurious Digital Bookstore Reference)
 * ========================================================================== */
const WoodenStorefrontShelf: React.FC<{
  title: string;
  subtitle?: string;
  books: UnifiedStudentBook[];
  purchasedSet: Set<string>;
  wishlistSet: Set<string>;
  progressMap: Map<string, McqPdfReadingProgress>;
  onSelectBook: (b: UnifiedStudentBook) => void;
  onToggleWishlist: (b: UnifiedStudentBook) => void;
}> = ({ title, subtitle, books, purchasedSet, wishlistSet, progressMap, onSelectBook, onToggleWishlist }) => {
  const scrollerRef = useRef<HTMLDivElement | null>(null);
  if (books.length === 0) return null;

  const scroll = (dir: 'left' | 'right') => {
    scrollerRef.current?.scrollBy({ left: dir === 'left' ? -420 : 420, behavior: 'smooth' });
  };

  return (
    <section
      className="relative overflow-hidden rounded-[22px] border-[4px] border-[#7A441B] shadow-[0_18px_40px_rgba(24,10,3,0.45)]"
      style={{
        background:
          'radial-gradient(ellipse 35% 18% at 22% 0%, rgba(255,222,135,0.45), transparent 72%), radial-gradient(ellipse 35% 18% at 50% 0%, rgba(255,222,135,0.45), transparent 72%), radial-gradient(ellipse 35% 18% at 78% 0%, rgba(255,222,135,0.45), transparent 72%), linear-gradient(180deg, #4B250F 0%, #341809 78%, #251006 100%)',
      }}
    >
      {/* Top Wooden Trim & Category Plaque Row */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 pt-3.5 pb-1">
        <div className="flex items-center gap-3">
          {/* Dark Emerald & Gold Category Plaque */}
          <div className="inline-flex items-center gap-2 rounded-full border-2 border-[#E2B857] bg-gradient-to-b from-[#0E3F30] to-[#062219] px-4 py-1.5 text-[#FFF4D8] shadow-[0_4px_12px_rgba(0,0,0,0.5)]">
            <BookOpen className="h-4 w-4 text-[#FDE68A]" />
            <h3 className="font-serif text-sm font-black tracking-wide">{title}</h3>
            <span className="rounded-full bg-[#FDE68A]/20 px-1.5 py-0.2 text-[10px] font-bold text-[#FDE68A]">
              {books.length}
            </span>
          </div>
          {subtitle && <p className="hidden sm:block text-xs font-medium text-[#FFF4D8]/75">{subtitle}</p>}
        </div>

        {books.length > 4 && (
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => scroll('left')}
              aria-label={`Scroll ${title} left`}
              className="grid h-8 w-8 place-items-center rounded-full border border-[#E2B857]/75 bg-[#2A1308] text-[#FDE68A] shadow-md hover:bg-[#492412] cursor-pointer"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => scroll('right')}
              aria-label={`Scroll ${title} right`}
              className="grid h-8 w-8 place-items-center rounded-full border border-[#E2B857]/75 bg-[#2A1308] text-[#FDE68A] shadow-md hover:bg-[#492412] cursor-pointer"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        )}
      </div>

      {/* Standing 3D Hardcover Books Row */}
      <div
        ref={scrollerRef}
        className="flex items-end gap-5 overflow-x-auto px-5 pt-4 pb-3 scroll-smooth"
        style={{ scrollbarWidth: 'thin' }}
      >
        {books.map((book) => {
          const theme = getSubjectTheme(book.subject);
          const owned = book.priceInr === 0 || (book.rawPdfId ? purchasedSet.has(book.rawPdfId) : false);
          const wishlisted = book.rawPdfId ? wishlistSet.has(book.rawPdfId) : false;
          const prog = book.rawPdfId ? progressMap.get(book.rawPdfId) : undefined;

          return (
            <article key={book.id} className="group flex w-36 sm:w-40 shrink-0 flex-col items-center">
              {/* Overhead Mini Spotlight Glow */}
              <div
                aria-hidden="true"
                className="mb-1.5 h-1.5 w-16 rounded-full bg-[#FDE68A]/70 blur-[3px] transition-opacity group-hover:opacity-100 opacity-75"
              />

              {/* 3D Standing Hardcover Book */}
              <div className="relative h-52 w-36 transition-transform duration-200 group-hover:-translate-y-2">
                {/* Left Spine */}
                <div
                  style={{ backgroundColor: theme.spine }}
                  className="absolute inset-y-0 left-0 w-3 rounded-l-md border-r border-black/30 shadow-inner"
                />
                {/* Right Stacked Pages */}
                <div className="absolute inset-y-1 -right-1.5 w-1.5 rounded-r-xs bg-[repeating-linear-gradient(90deg,#f8f3e8_0px,#d6c7af_1px,#efe6d5_2px)] shadow-md" />

                <button
                  type="button"
                  onClick={() => onSelectBook(book)}
                  className="relative ml-2.5 h-full w-[calc(100%-10px)] overflow-hidden rounded-r-xl rounded-l-[2px] border border-[#E6C068]/50 bg-white shadow-[0_14px_24px_rgba(0,0,0,0.65)] cursor-pointer text-left"
                >
                  <StudentBookCover book={book} />

                  {/* Bottom Price / Free / Owned Pill Resting on Cover Base */}
                  <div className="absolute inset-x-2 bottom-2 flex justify-center">
                    <span
                      className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-0.5 text-[11px] font-black shadow-md ${
                        book.priceInr === 0
                          ? 'border-emerald-300 bg-[#DCFCE7] text-[#065F46]'
                          : owned
                            ? 'border-amber-300 bg-[#FEF3C7] text-[#78350F]'
                            : 'border-[#D4AF37] bg-[#FFF4D8] text-[#32190F]'
                      }`}
                    >
                      {book.priceInr > 0 && !owned && <ShoppingCart className="h-3 w-3 text-[#075E42]" />}
                      {owned && book.priceInr > 0 ? 'Owned' : book.priceInr > 0 ? `₹${book.priceInr}` : 'Free'}
                    </span>
                  </div>
                </button>

                {/* Wishlist Heart Button */}
                {book.rawPdfId && (
                  <button
                    type="button"
                    aria-label={wishlisted ? 'Remove from wishlist' : 'Add to wishlist'}
                    onClick={() => onToggleWishlist(book)}
                    className={`absolute right-2 top-2 rounded-full p-1.5 shadow-md backdrop-blur-xs transition cursor-pointer ${
                      wishlisted
                        ? 'bg-rose-500 text-white'
                        : 'bg-[#2B140A]/75 text-[#FFF4D8] opacity-85 hover:bg-rose-500 hover:text-white group-hover:opacity-100'
                    }`}
                  >
                    <Heart className={`h-3 w-3 ${wishlisted ? 'fill-current' : ''}`} />
                  </button>
                )}
              </div>

              {/* Reading Progress Bar if started */}
              {prog && prog.progressPercent > 0 && (
                <div className="mt-2 h-1.5 w-32 overflow-hidden rounded-full bg-black/45">
                  <div
                    className="h-full bg-gradient-to-r from-[#D4AF37] to-[#FDE68A]"
                    style={{ width: `${prog.progressPercent}%` }}
                  />
                </div>
              )}

              {/* Book Title & Author below book */}
              <button
                type="button"
                onClick={() => onSelectBook(book)}
                className="mt-2 w-full text-center cursor-pointer"
              >
                <h4 className="line-clamp-1 text-xs font-extrabold text-[#FFF4D8] group-hover:text-[#FDE68A]">
                  {book.title}
                </h4>
                <p className="truncate text-[10px] text-[#FFF4D8]/65">
                  {book.authorName}
                  {book.pageCount > 0 ? ` · ${book.pageCount}p` : ''}
                </p>
              </button>
            </article>
          );
        })}
      </div>

      {/* Realistic Wooden Shelf Plank Lip */}
      <div
        aria-hidden="true"
        className="h-4 w-full border-t border-[#E6B87A]/45 shadow-[inset_0_4px_8px_rgba(255,220,160,0.22),0_-4px_12px_rgba(0,0,0,0.5)]"
        style={{ background: 'linear-gradient(180deg, #B5753C 0%, #864D20 55%, #5A2F11 100%)' }}
      />
    </section>
  );
};

export const PdfMartStorefront: React.FC<PdfMartStudentStorefrontProps> = ({
  channelName,
  channelHandle,
  academyBannerUrl,
  pdfMartItems,
  sessionNotes,
  storefrontSettings,
  onShare,
}) => {
  const [remoteSettings, setRemoteSettings] = useState<Partial<McqPdfStorefrontSettings> | undefined>(undefined);
  const effectiveSettings = storefrontSettings ?? remoteSettings;
  const [activeTab, setActiveTab] = useState<StoreTab>('browse');
  const [searchQuery, setSearchQuery] = useState('');
  const [subjectFilter, setSubjectFilter] = useState('ALL');
  const [heroIndex, setHeroIndex] = useState(0);

  const [purchasedIds, setPurchasedIds] = useState<string[]>([]);
  const [pendingIds, setPendingIds] = useState<string[]>([]);
  const [wishlistedIds, setWishlistedIds] = useState<string[]>([]);
  const [readingProgress, setReadingProgress] = useState<McqPdfReadingProgress[]>([]);

  const [selectedBook, setSelectedBook] = useState<UnifiedStudentBook | null>(null);
  const [readingBook, setReadingBook] = useState<UnifiedStudentBook | null>(null);

  // Purchase modal state
  const [purchaseBook, setPurchaseBook] = useState<UnifiedStudentBook | null>(null);
  const [purchaseMethod, setPurchaseMethod] = useState<'razorpay' | 'upi_utr'>('upi_utr');
  const [utrInput, setUtrInput] = useState('');
  const [purchaseState, setPurchaseState] = useState<'idle' | 'processing' | 'pending' | 'success' | 'error'>('idle');
  const [purchaseMsg, setPurchaseMsg] = useState('');

  const loadStudentLibrary = useCallback(async () => {
    try {
      const res = await fetch('/api/mcq-studio/pdf-mart/student/library', { credentials: 'include' });
      if (!res.ok) return;
      const data = (await res.json()) as {
        purchasedPdfIds?: string[];
        pendingPdfIds?: string[];
        wishlistedPdfIds?: string[];
        readingProgress?: McqPdfReadingProgress[];
      };
      setPurchasedIds(data.purchasedPdfIds ?? []);
      setPendingIds(data.pendingPdfIds ?? []);
      setWishlistedIds(data.wishlistedPdfIds ?? []);
      setReadingProgress(data.readingProgress ?? []);
    } catch {
      // Guest viewer
    }
  }, []);

  useEffect(() => {
    void loadStudentLibrary();
  }, [loadStudentLibrary]);

  useEffect(() => {
    if (storefrontSettings || !channelHandle) return;
    let cancelled = false;
    fetch(`/api/public/mcq-studio/pdf-mart/storefront/${encodeURIComponent(channelHandle)}`, { credentials: 'include' })
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { settings?: Partial<McqPdfStorefrontSettings> } | null) => {
        if (!cancelled && d?.settings) setRemoteSettings(d.settings);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [channelHandle, storefrontSettings]);

  const allBooks: UnifiedStudentBook[] = useMemo(() => {
    const seen = new Set<string>();
    const out: UnifiedStudentBook[] = [];
    for (const p of pdfMartItems) {
      if (p.isActive === false) continue;
      seen.add(p.fileUrl);
      out.push({
        id: `mart-${p.id}`,
        rawPdfId: p.id,
        title: p.title,
        authorName: (p.authorName || '').trim() || channelName,
        coverImageUrl: p.coverImageUrl,
        hasStoredPdf: Boolean(p.storageKey),
        subject: p.subject || 'General',
        examCategory: p.examCategory || '',
        language: p.language || 'English',
        description: p.description || '',
        fileUrl: p.fileUrl,
        priceInr: Math.round(p.defaultPricePaise) / 100,
        pageCount: Number(p.pageCount ?? 0),
        previewPageLimit: Number(p.previewPageLimit ?? 3),
        sizeBytes: p.compressedSizeBytes,
        allowPrint: Boolean(p.allowPrint ?? p.isPrintable),
        allowDownload: Boolean(p.allowDownload),
        readerCount: Number(p.readerCount ?? 0),
        viewCount: Number(p.viewCount ?? 0),
        createdAt: p.createdAt,
        updatedAt: p.updatedAt,
      });
    }
    for (const n of sessionNotes) {
      if (seen.has(n.fileUrl)) continue;
      out.push({
        id: `note-${n.id}`,
        title: n.title,
        authorName: channelName,
        hasStoredPdf: false,
        subject: 'Class Notes',
        language: 'English',
        description: n.description || '',
        fileUrl: n.fileUrl,
        priceInr: Math.round(n.pricePaise) / 100,
        pageCount: 0,
        previewPageLimit: 3,
        allowPrint: false,
        allowDownload: false,
        readerCount: 0,
        viewCount: 0,
        createdAt: n.createdAt,
      });
    }
    return out;
  }, [pdfMartItems, sessionNotes, channelName]);

  const purchasedSet = useMemo(() => new Set(purchasedIds), [purchasedIds]);
  const pendingSet = useMemo(() => new Set(pendingIds), [pendingIds]);
  const wishlistSet = useMemo(() => new Set(wishlistedIds), [wishlistedIds]);
  const progressMap = useMemo(() => {
    const m = new Map<string, McqPdfReadingProgress>();
    for (const pr of readingProgress) m.set(pr.pdfId, pr);
    return m;
  }, [readingProgress]);

  const subjects = useMemo(() => Array.from(new Set(allBooks.map((b) => b.subject))), [allBooks]);

  const filteredBooks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return allBooks.filter((b) => {
      if (subjectFilter !== 'ALL' && b.subject !== subjectFilter) return false;
      if (!q) return true;
      return (
        b.title.toLowerCase().includes(q) ||
        b.authorName.toLowerCase().includes(q) ||
        b.subject.toLowerCase().includes(q) ||
        (b.examCategory || '').toLowerCase().includes(q)
      );
    });
  }, [allBooks, searchQuery, subjectFilter]);

  const freeBooks = useMemo(() => filteredBooks.filter((b) => b.priceInr === 0), [filteredBooks]);
  const latestBooks = useMemo(
    () => [...filteredBooks].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()).slice(0, 12),
    [filteredBooks],
  );
  const popularBooks = useMemo(
    () =>
      [...filteredBooks]
        .filter((b) => b.readerCount > 0 || b.viewCount > 0)
        .sort((a, b) => b.readerCount + b.viewCount - (a.readerCount + a.viewCount))
        .slice(0, 12),
    [filteredBooks],
  );
  const booksBySubject = useMemo(() => {
    const map = new Map<string, UnifiedStudentBook[]>();
    for (const b of filteredBooks) {
      const list = map.get(b.subject) ?? [];
      list.push(b);
      map.set(b.subject, list);
    }
    return Array.from(map.entries());
  }, [filteredBooks]);

  const purchasedBooks = useMemo(
    () => allBooks.filter((b) => b.rawPdfId && purchasedSet.has(b.rawPdfId)),
    [allBooks, purchasedSet],
  );
  const continueReadingBooks = useMemo(
    () => allBooks.filter((b) => b.rawPdfId && progressMap.has(b.rawPdfId)),
    [allBooks, progressMap],
  );
  const wishlistedBooks = useMemo(
    () => allBooks.filter((b) => b.rawPdfId && wishlistSet.has(b.rawPdfId)),
    [allBooks, wishlistSet],
  );

  // Featured carousel list (up to 4 real books, pinned featured first)
  const featuredList = useMemo(() => {
    const list: UnifiedStudentBook[] = [];
    if (effectiveSettings?.featuredPdfId) {
      const pinned = allBooks.find((b) => b.rawPdfId === effectiveSettings.featuredPdfId);
      if (pinned) list.push(pinned);
    }
    for (const b of allBooks) {
      if (list.length >= 4) break;
      if (!list.some((x) => x.id === b.id)) list.push(b);
    }
    return list;
  }, [allBooks, effectiveSettings?.featuredPdfId]);

  const safeHeroIdx = featuredList.length > 0 ? heroIndex % featuredList.length : 0;
  const heroBook = featuredList[safeHeroIdx] ?? null;

  const relatedBooks = useMemo(() => {
    if (!selectedBook) return [];
    return allBooks
      .filter((b) => b.id !== selectedBook.id && b.subject === selectedBook.subject)
      .slice(0, 4);
  }, [allBooks, selectedBook]);

  useEffect(() => {
    if (readingBook || (!selectedBook && !purchaseBook)) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (purchaseBook) {
        if (purchaseState !== 'processing') setPurchaseBook(null);
      } else if (selectedBook) {
        setSelectedBook(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [readingBook, selectedBook, purchaseBook, purchaseState]);

  const handleToggleWishlist = async (book: UnifiedStudentBook) => {
    if (!book.rawPdfId) return;
    const pdfId = book.rawPdfId;
    const currently = wishlistSet.has(pdfId);
    setWishlistedIds((prev) => (currently ? prev.filter((id) => id !== pdfId) : [...prev, pdfId]));
    try {
      const res = await fetch(`/api/mcq-studio/pdf-mart/${encodeURIComponent(pdfId)}/wishlist`, {
        method: 'POST',
        credentials: 'include',
      });
      if (!res.ok) {
        setWishlistedIds((prev) => (currently ? [...prev, pdfId] : prev.filter((id) => id !== pdfId)));
      }
    } catch {
      setWishlistedIds((prev) => (currently ? [...prev, pdfId] : prev.filter((id) => id !== pdfId)));
    }
  };

  const handleConfirmPurchase = async () => {
    if (!purchaseBook?.rawPdfId) return;
    setPurchaseState('processing');
    setPurchaseMsg('');
    try {
      const res = await fetch(`/api/mcq-studio/pdf-mart/${encodeURIComponent(purchaseBook.rawPdfId)}/purchase/order`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          gateway: purchaseMethod,
          utrNumber: purchaseMethod === 'upi_utr' ? utrInput.trim() : undefined,
        }),
      });
      const data = (await res.json()) as {
        status?: string;
        alreadyOwned?: boolean;
        orderId?: string;
        message?: string;
        error?: string;
        razorpay?: { keyId: string; orderId: string; amount: number; currency: string; name: string; description: string };
      };
      if (!res.ok) {
        setPurchaseState('error');
        setPurchaseMsg(data.error || 'Could not initiate payment. Please sign in as a student and try again.');
        return;
      }

      if (data.alreadyOwned || data.status === 'paid') {
        setPurchaseState('success');
        setPurchaseMsg('Access unlocked! You can now read the complete publication.');
        await loadStudentLibrary();
        return;
      }

      if (data.status === 'pending_verification') {
        setPurchaseState('pending');
        setPurchaseMsg(data.message || 'UTR submitted. Your access will unlock once payment is verified.');
        await loadStudentLibrary();
        return;
      }

      if (data.razorpay && data.orderId) {
        const RazorpayCtor = (window as unknown as { Razorpay?: new (opts: Record<string, unknown>) => { open: () => void } }).Razorpay;
        if (!RazorpayCtor) {
          setPurchaseState('error');
          setPurchaseMsg('Razorpay script is unavailable in this browser. Switch to UPI/UTR verification below.');
          return;
        }
        const rzp = new RazorpayCtor({
          key: data.razorpay.keyId,
          amount: data.razorpay.amount,
          currency: data.razorpay.currency,
          name: data.razorpay.name,
          description: data.razorpay.description,
          order_id: data.razorpay.orderId,
          handler: async (resp: { razorpay_order_id: string; razorpay_payment_id: string; razorpay_signature: string }) => {
            const vRes = await fetch(`/api/mcq-studio/pdf-mart/${encodeURIComponent(purchaseBook.rawPdfId!)}/purchase/verify`, {
              method: 'POST',
              credentials: 'include',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                orderId: data.orderId,
                razorpayOrderId: resp.razorpay_order_id,
                razorpayPaymentId: resp.razorpay_payment_id,
                razorpaySignature: resp.razorpay_signature,
              }),
            });
            if (vRes.ok) {
              setPurchaseState('success');
              setPurchaseMsg('Payment verified! Full book unlocked.');
              await loadStudentLibrary();
            } else {
              const errData = await vRes.json().catch(() => ({}));
              setPurchaseState('error');
              setPurchaseMsg(errData?.error || 'Server payment signature verification failed.');
            }
          },
          modal: {
            ondismiss: () => {
              setPurchaseState('idle');
            },
          },
        });
        rzp.open();
      }
    } catch {
      setPurchaseState('error');
      setPurchaseMsg('Network error while creating payment order.');
    }
  };

  return (
    <div
      className="space-y-5 rounded-[26px] border-[4px] border-[#6E3C19] p-3 sm:p-5 text-[#FFF4D8] shadow-[0_24px_60px_rgba(24,10,3,0.45)]"
      style={{ background: 'linear-gradient(180deg, #32190F 0%, #442212 35%, #2B140A 100%)' }}
    >
      {/* ==================== TOP DIGITAL BOOKSTORE HEADER BAR ==================== */}
      <header
        className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#D4AF37]/45 px-4 py-3 shadow-[0_8px_24px_rgba(0,0,0,0.4)]"
        style={{ background: 'linear-gradient(180deg, #4B2512 0%, #2B1308 100%)' }}
      >
        {/* Left: ELTNOY Digital Bookstore + Academy Name */}
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2">
            <div className="grid h-9 w-9 place-items-center rounded-xl border border-[#D4AF37]/75 bg-gradient-to-b from-[#6B3B1E] to-[#32190F] text-[#FDE68A] shadow-inner">
              <BookOpen className="h-4.5 w-4.5" />
            </div>
            <div className="leading-tight">
              <p className="font-serif text-sm font-black tracking-wider text-[#FFF4D8]">ELTNOY</p>
              <p className="text-[10px] font-semibold text-[#D4AF37]">Digital Bookstore</p>
            </div>
          </div>

          <span className="hidden sm:inline-block h-6 w-px bg-[#D4AF37]/35" />

          <div className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-extrabold text-[#FFF4D8]">
            <GraduationCap className="h-4 w-4 text-[#FDE68A]" />
            <span>{channelName}</span>
          </div>
        </div>

        {/* Center: Pill Search Bar */}
        <div className="relative min-w-[200px] flex-1 max-w-md">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#D4AF37]" />
          <input
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search Books, Subjects, Exams..."
            className="w-full rounded-full border border-[#D4AF37]/60 bg-[#221008]/90 py-2 pl-10 pr-4 text-xs text-[#FFF4D8] placeholder:text-[#FFF4D8]/55 focus:border-[#FDE68A] focus:outline-none"
          />
        </div>

        {/* Right: My Purchased Books + Wishlist + Continue Reading */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setActiveTab((t) => (t === 'purchased' ? 'browse' : 'purchased'))}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-extrabold transition cursor-pointer ${
              activeTab === 'purchased'
                ? 'border-[#FDE68A] bg-[#D4AF37] text-[#2B140A]'
                : 'border-[#D4AF37]/70 bg-[#221008]/90 text-[#FFF4D8] hover:bg-[#3E2012]'
            }`}
          >
            <Library className="h-3.5 w-3.5 text-[#FDE68A]" />
            <span>My Purchased Books</span>
            {purchasedBooks.length > 0 && (
              <span className="rounded-full bg-[#075E42] px-1.5 py-0.2 text-[10px] text-white">
                {purchasedBooks.length}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setActiveTab((t) => (t === 'wishlist' ? 'browse' : 'wishlist'))}
            title="Saved Wishlist"
            aria-label="Wishlist"
            className={`relative grid h-9 w-9 place-items-center rounded-xl border transition cursor-pointer ${
              activeTab === 'wishlist'
                ? 'border-[#FDE68A] bg-rose-600 text-white'
                : 'border-[#D4AF37]/55 bg-[#221008]/90 text-[#FDE68A] hover:bg-[#3E2012]'
            }`}
          >
            <Heart className={`h-4 w-4 ${activeTab === 'wishlist' ? 'fill-current' : ''}`} />
            {wishlistedBooks.length > 0 && (
              <span className="absolute -right-1 -top-1 grid h-4 min-w-[16px] place-items-center rounded-full bg-rose-500 px-1 text-[9px] font-black text-white">
                {wishlistedBooks.length}
              </span>
            )}
          </button>

          {continueReadingBooks.length > 0 && (
            <button
              type="button"
              onClick={() => setActiveTab((t) => (t === 'continue' ? 'browse' : 'continue'))}
              title="Continue Reading"
              className={`inline-flex items-center gap-1 rounded-xl border px-3 py-2 text-xs font-bold transition cursor-pointer ${
                activeTab === 'continue'
                  ? 'border-[#FDE68A] bg-[#D4AF37] text-[#2B140A]'
                  : 'border-[#D4AF37]/50 bg-[#221008]/90 text-[#FFF4D8] hover:bg-[#3E2012]'
              }`}
            >
              <Clock className="h-3.5 w-3.5 text-[#FDE68A]" />
              <span className="hidden md:inline">Continue</span>
            </button>
          )}
        </div>
      </header>

      {/* ==================== HERO FEATURED BOOK SHOWCASE BANNER ==================== */}
      {activeTab === 'browse' && heroBook && (
        <section
          className="relative overflow-hidden rounded-[22px] border-2 border-[#D4AF37]/50 shadow-[0_18px_42px_rgba(0,0,0,0.55)]"
          style={{
            background: academyBannerUrl
              ? `linear-gradient(95deg, rgba(16,32,26,0.92) 0%, rgba(12,42,33,0.88) 55%, rgba(42,20,10,0.92) 100%), url(${academyBannerUrl}) center/cover`
              : 'radial-gradient(ellipse 60% 80% at 32% 45%, rgba(212,175,55,0.22) 0%, rgba(7,46,35,0.92) 48%, rgba(26,14,8,0.98) 100%)',
          }}
        >
          {/* Carousel Arrows */}
          {featuredList.length > 1 && (
            <>
              <button
                type="button"
                onClick={() => setHeroIndex((i) => (i - 1 + featuredList.length) % featuredList.length)}
                aria-label="Previous featured book"
                className="absolute left-3 top-1/2 z-20 grid h-9 w-9 -translate-y-1/2 place-items-center rounded-full border border-[#E2B857] bg-[#FFF4D8]/90 text-[#32190F] shadow-lg hover:bg-white cursor-pointer"
              >
                <ChevronLeft className="h-5 w-5" />
              </button>
              <button
                type="button"
                onClick={() => setHeroIndex((i) => (i + 1) % featuredList.length)}
                aria-label="Next featured book"
                className="absolute right-3 top-1/2 z-20 grid h-9 w-9 -translate-y-1/2 place-items-center rounded-full border border-[#E2B857] bg-[#FFF4D8]/90 text-[#32190F] shadow-lg hover:bg-white cursor-pointer"
              >
                <ChevronRight className="h-5 w-5" />
              </button>
            </>
          )}

          <div className="relative z-10 grid grid-cols-1 items-center gap-6 px-10 py-6 md:grid-cols-[220px_minmax(0,1fr)] lg:px-16">
            {/* 3D Hero Hardcover Book */}
            <div className="mx-auto flex flex-col items-center">
              <div className="relative h-60 w-44">
                <div
                  style={{ backgroundColor: getSubjectTheme(heroBook.subject).spine }}
                  className="absolute inset-y-0 left-0 w-4 rounded-l-lg border-r border-black/35 shadow-inner"
                />
                <div className="absolute inset-y-1.5 -right-2 w-2 rounded-r-xs bg-[repeating-linear-gradient(90deg,#f8f3e8_0px,#d6c7af_1px,#efe6d5_2px)] shadow-md" />
                <button
                  type="button"
                  onClick={() => setSelectedBook(heroBook)}
                  className="relative ml-3.5 h-full w-[calc(100%-14px)] overflow-hidden rounded-r-xl rounded-l-[2px] border border-[#E6C068]/70 bg-white shadow-[0_20px_40px_rgba(0,0,0,0.7)] cursor-pointer text-left"
                >
                  <StudentBookCover book={heroBook} />
                </button>
              </div>
            </div>

            {/* Right Featured Details & CTAs */}
            <div className="space-y-3 text-center md:text-left">
              <div className="flex flex-wrap items-center justify-center gap-2 md:justify-start">
                <span className="inline-flex items-center gap-1 rounded-full border border-[#FDE68A] bg-gradient-to-r from-[#D4AF37] to-[#B8891F] px-3 py-0.5 text-[11px] font-black text-[#2B140A] shadow-sm">
                  {heroBook.readerCount > 0 || heroBook.viewCount > 0 ? (
                    <>
                      <Flame className="h-3.5 w-3.5" /> Popular Pick
                    </>
                  ) : (
                    <>
                      <Sparkles className="h-3.5 w-3.5" /> Featured Book
                    </>
                  )}
                </span>
                <span className="rounded-full border border-[#D4AF37]/45 bg-black/30 px-2.5 py-0.5 text-[10.5px] font-bold text-[#FDE68A]">
                  {heroBook.subject}
                </span>
                {heroBook.examCategory && (
                  <span className="rounded-full border border-white/15 bg-black/25 px-2.5 py-0.5 text-[10.5px] font-semibold text-[#FFF4D8]/85">
                    {heroBook.examCategory}
                  </span>
                )}
              </div>

              <h2 className="font-serif text-xl font-black tracking-tight text-[#FFF4D8] sm:text-3xl drop-shadow-xs">
                {heroBook.title}
              </h2>

              <p className="line-clamp-2 max-w-2xl text-xs sm:text-sm text-[#FFF4D8]/85">
                {heroBook.description ||
                  effectiveSettings?.subheadline?.trim() ||
                  `Official digital study publication by ${heroBook.authorName} on ${channelName}.`}
              </p>

              {/* 2x2 Real Metadata Selling Points */}
              <div className="grid max-w-xl grid-cols-1 gap-x-6 gap-y-1.5 text-xs font-semibold text-[#FFF4D8]/90 sm:grid-cols-2 mx-auto md:mx-0">
                <div className="flex items-center gap-1.5">
                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-[#FDE68A]" />
                  <span>Interactive 3D Flipbook Reader</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-[#FDE68A]" />
                  <span>
                    {heroBook.pageCount > 0 ? `${heroBook.pageCount} Full Pages` : 'Instant Online Reading'}
                  </span>
                </div>
                <div className="flex items-center gap-1.5">
                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-[#FDE68A]" />
                  <span>Language: {heroBook.language || 'English'}</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-[#FDE68A]" />
                  <span>
                    {heroBook.priceInr === 0
                      ? '100% Free Access'
                      : `Free ${heroBook.previewPageLimit}-Page Sample Preview`}
                  </span>
                </div>
              </div>

              {/* Action Buttons (Cream Preview + Emerald-Gold Buy) */}
              {(() => {
                const owned =
                  heroBook.priceInr === 0 || (heroBook.rawPdfId ? purchasedSet.has(heroBook.rawPdfId) : false);
                const pending = heroBook.rawPdfId ? pendingSet.has(heroBook.rawPdfId) : false;
                return (
                  <div className="flex flex-wrap items-center justify-center gap-3 pt-1 md:justify-start">
                    <button
                      type="button"
                      onClick={() => setReadingBook(heroBook)}
                      className="inline-flex items-center gap-2 rounded-full border-2 border-[#E6C068] bg-gradient-to-b from-[#FFF7E2] to-[#F3DFB1] px-5 py-2.5 text-xs sm:text-sm font-black text-[#32190F] shadow-lg transition hover:brightness-105 cursor-pointer"
                    >
                      <BookOpen className="h-4 w-4 text-[#59321D]" />
                      {owned
                        ? 'Read Full Book Now'
                        : `Read Free Preview (${heroBook.previewPageLimit} Pages)`}
                    </button>

                    {!owned && heroBook.priceInr > 0 && (
                      <button
                        type="button"
                        disabled={pending}
                        onClick={() => {
                          setPurchaseState('idle');
                          setPurchaseMsg('');
                          setUtrInput('');
                          setPurchaseBook(heroBook);
                        }}
                        className="inline-flex items-center gap-2 rounded-full border-2 border-[#E6C068] bg-gradient-to-b from-[#0A7D58] to-[#064A34] px-5 py-2.5 text-xs sm:text-sm font-black text-[#FFF4D8] shadow-lg transition hover:brightness-110 disabled:opacity-60 cursor-pointer"
                      >
                        <ShoppingCart className="h-4 w-4 text-[#FDE68A]" />
                        {pending ? 'Verification Pending' : `Buy Full Book · ₹${heroBook.priceInr}`}
                      </button>
                    )}
                  </div>
                );
              })()}
            </div>
          </div>

          {/* Pagination Dots + Wooden Tabletop Base */}
          {featuredList.length > 1 && (
            <div className="relative z-10 flex justify-center gap-1.5 pb-3">
              {featuredList.map((b, i) => (
                <button
                  key={b.id}
                  type="button"
                  onClick={() => setHeroIndex(i)}
                  aria-label={`View featured book ${i + 1}`}
                  className={`h-2 rounded-full transition-all cursor-pointer ${
                    i === safeHeroIdx ? 'w-6 bg-[#FDE68A]' : 'w-2 bg-[#FFF4D8]/40 hover:bg-[#FFF4D8]/75'
                  }`}
                />
              ))}
            </div>
          )}
          <div
            aria-hidden="true"
            className="h-3.5 w-full border-t border-[#E6B87A]/40"
            style={{ background: 'linear-gradient(180deg, #B5753C 0%, #864D20 60%, #5A2F11 100%)' }}
          />
        </section>
      )}

      {/* Filter Pills Row (Subject Filter + Tab Indicator) */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-1">
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              { id: 'browse', label: 'All Shelves', count: allBooks.length },
              { id: 'continue', label: 'Continue Reading', count: continueReadingBooks.length },
              { id: 'purchased', label: 'Purchased', count: purchasedBooks.length },
              { id: 'wishlist', label: 'Wishlist', count: wishlistedBooks.length },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`rounded-full border px-3.5 py-1 text-xs font-bold transition cursor-pointer ${
                activeTab === tab.id
                  ? 'border-[#FDE68A] bg-[#D4AF37] text-[#2B140A]'
                  : 'border-[#D4AF37]/40 bg-[#221008]/75 text-[#FFF4D8]/85 hover:border-[#FDE68A]'
              }`}
            >
              {tab.label} ({tab.count})
            </button>
          ))}
        </div>

        {subjects.length > 1 && activeTab === 'browse' && (
          <select
            value={subjectFilter}
            onChange={(e) => setSubjectFilter(e.target.value)}
            aria-label="Filter by subject"
            className="rounded-full border border-[#D4AF37]/55 bg-[#221008] px-3.5 py-1 text-xs font-bold text-[#FFF4D8] focus:border-[#FDE68A] focus:outline-none"
          >
            <option value="ALL">All Subjects</option>
            {subjects.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        )}
      </div>

      {/* ==================== MAIN WOODEN BOOKCASE SHELVES ==================== */}
      {allBooks.length === 0 ? (
        <div className="rounded-2xl border-2 border-dashed border-[#D4AF37]/40 bg-[#2A1308]/80 p-12 text-center">
          <BookOpen className="mx-auto h-10 w-10 text-[#D4AF37]/70" />
          <p className="mt-3 font-serif text-base font-black text-[#FFF4D8]">No Publications Available Yet</p>
          <p className="mt-1 text-xs text-[#FFF4D8]/70">
            Check back soon for new PDF study materials from {channelName}.
          </p>
        </div>
      ) : activeTab === 'purchased' ? (
        purchasedBooks.length === 0 ? (
          <div className="rounded-2xl border border-[#D4AF37]/35 bg-[#2A1308]/80 p-10 text-center">
            <Library className="mx-auto h-9 w-9 text-[#D4AF37]/70" />
            <p className="mt-2 font-serif text-sm font-extrabold text-[#FFF4D8]">No Purchased Books Yet</p>
            <p className="mt-1 text-xs text-[#FFF4D8]/70">
              Books you unlock will appear on your personal wooden shelf for instant reading.
            </p>
          </div>
        ) : (
          <WoodenStorefrontShelf
            title="My Purchased Books"
            books={purchasedBooks}
            purchasedSet={purchasedSet}
            wishlistSet={wishlistSet}
            progressMap={progressMap}
            onSelectBook={setSelectedBook}
            onToggleWishlist={handleToggleWishlist}
          />
        )
      ) : activeTab === 'continue' ? (
        continueReadingBooks.length === 0 ? (
          <div className="rounded-2xl border border-[#D4AF37]/35 bg-[#2A1308]/80 p-10 text-center">
            <Clock className="mx-auto h-9 w-9 text-[#D4AF37]/70" />
            <p className="mt-2 font-serif text-sm font-extrabold text-[#FFF4D8]">Start Reading a Book</p>
            <p className="mt-1 text-xs text-[#FFF4D8]/70">
              Your last read page and progress bar will automatically appear here.
            </p>
          </div>
        ) : (
          <WoodenStorefrontShelf
            title="Continue Reading"
            subtitle="Pick up right where you left off"
            books={continueReadingBooks}
            purchasedSet={purchasedSet}
            wishlistSet={wishlistSet}
            progressMap={progressMap}
            onSelectBook={setSelectedBook}
            onToggleWishlist={handleToggleWishlist}
          />
        )
      ) : activeTab === 'wishlist' ? (
        wishlistedBooks.length === 0 ? (
          <div className="rounded-2xl border border-[#D4AF37]/35 bg-[#2A1308]/80 p-10 text-center">
            <Heart className="mx-auto h-9 w-9 text-[#D4AF37]/70" />
            <p className="mt-2 font-serif text-sm font-extrabold text-[#FFF4D8]">Your Wishlist is Empty</p>
            <p className="mt-1 text-xs text-[#FFF4D8]/70">Tap the heart icon on any book to save it for later.</p>
          </div>
        ) : (
          <WoodenStorefrontShelf
            title="Saved Wishlist"
            books={wishlistedBooks}
            purchasedSet={purchasedSet}
            wishlistSet={wishlistSet}
            progressMap={progressMap}
            onSelectBook={setSelectedBook}
            onToggleWishlist={handleToggleWishlist}
          />
        )
      ) : filteredBooks.length === 0 ? (
        <div className="rounded-2xl border border-[#D4AF37]/35 bg-[#2A1308]/80 p-10 text-center">
          <p className="font-serif text-sm font-extrabold text-[#FFF4D8]">No matching publications found</p>
          <p className="mt-1 text-xs text-[#FFF4D8]/70">Try a different keyword or clear the subject filter.</p>
        </div>
      ) : (
        <div className="space-y-5">
          {continueReadingBooks.length > 0 && (
            <WoodenStorefrontShelf
              title="Continue Reading"
              books={continueReadingBooks}
              purchasedSet={purchasedSet}
              wishlistSet={wishlistSet}
              progressMap={progressMap}
              onSelectBook={setSelectedBook}
              onToggleWishlist={handleToggleWishlist}
            />
          )}

          {effectiveSettings?.showPopularShelf !== false && popularBooks.length > 0 && (
            <WoodenStorefrontShelf
              title="Popular Publications"
              subtitle="Most read by students"
              books={popularBooks}
              purchasedSet={purchasedSet}
              wishlistSet={wishlistSet}
              progressMap={progressMap}
              onSelectBook={setSelectedBook}
              onToggleWishlist={handleToggleWishlist}
            />
          )}

          <WoodenStorefrontShelf
            title="Latest Publications"
            books={latestBooks}
            purchasedSet={purchasedSet}
            wishlistSet={wishlistSet}
            progressMap={progressMap}
            onSelectBook={setSelectedBook}
            onToggleWishlist={handleToggleWishlist}
          />

          {effectiveSettings?.showFreeShelf !== false && freeBooks.length > 0 && (
            <WoodenStorefrontShelf
              title="Free Study Materials"
              books={freeBooks}
              purchasedSet={purchasedSet}
              wishlistSet={wishlistSet}
              progressMap={progressMap}
              onSelectBook={setSelectedBook}
              onToggleWishlist={handleToggleWishlist}
            />
          )}

          {booksBySubject.map(([subj, list]) => (
            <WoodenStorefrontShelf
              key={subj}
              title={subj}
              books={list}
              purchasedSet={purchasedSet}
              wishlistSet={wishlistSet}
              progressMap={progressMap}
              onSelectBook={setSelectedBook}
              onToggleWishlist={handleToggleWishlist}
            />
          ))}
        </div>
      )}

      {/* ==================== BOOK DETAILS MODAL (WARM IVORY & MAHOGANY) ==================== */}
      {selectedBook && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={selectedBook.title}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
          onClick={() => setSelectedBook(null)}
        >
          <div
            className="relative max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-[22px] border-2 border-[#D4AF37] bg-[#FAF7F2] text-[#32190F] shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setSelectedBook(null)}
              aria-label="Close book details"
              className="absolute right-3.5 top-3.5 z-10 grid h-8 w-8 place-items-center rounded-full border border-[#D4AF37]/60 bg-[#32190F] text-[#FFF4D8] hover:bg-[#59321D] cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>

            <div className="grid grid-cols-1 sm:grid-cols-[240px_minmax(0,1fr)]">
              {/* Left Wooden Display Pedestal */}
              <div
                className="flex flex-col items-center justify-center p-6"
                style={{ background: 'radial-gradient(circle at 50% 35%, #59321D 0%, #32190F 100%)' }}
              >
                <div className="relative h-64 w-44">
                  <div
                    style={{ backgroundColor: getSubjectTheme(selectedBook.subject).spine }}
                    className="absolute inset-y-0 left-0 w-3.5 rounded-l-md border-r border-black/30"
                  />
                  <div className="relative ml-3 h-full w-[calc(100%-12px)] overflow-hidden rounded-r-xl rounded-l-xs border border-[#E6C068]/60 bg-white shadow-[0_20px_40px_rgba(0,0,0,0.65)]">
                    <StudentBookCover book={selectedBook} />
                  </div>
                </div>
                <div className="mt-3 h-3 w-48 rounded-full bg-gradient-to-b from-[#C78440] to-[#6B3A14] shadow-lg" />
              </div>

              {/* Right Details */}
              <div className="flex flex-col justify-between p-6">
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center gap-1.5 pr-8">
                    <span className="rounded-full bg-[#FFF4D8] border border-[#D4AF37]/60 px-2.5 py-0.5 text-[10.5px] font-extrabold text-[#59321D]">
                      {selectedBook.subject}
                    </span>
                    {selectedBook.examCategory && (
                      <span className="rounded-full bg-[#F2E9DB] px-2.5 py-0.5 text-[10.5px] font-bold text-[#59321D]">
                        {selectedBook.examCategory}
                      </span>
                    )}
                    {selectedBook.language && (
                      <span className="rounded-full bg-[#F2E9DB] px-2.5 py-0.5 text-[10.5px] font-semibold text-[#59321D]">
                        {selectedBook.language}
                      </span>
                    )}
                  </div>

                  <div>
                    <h3 className="font-serif text-xl font-black text-[#32190F]">{selectedBook.title}</h3>
                    <p className="mt-0.5 inline-flex items-center gap-1 text-xs font-semibold text-[#59321D]/80">
                      <User className="h-3.5 w-3.5 text-[#A66B38]" /> {selectedBook.authorName} · {channelName}
                    </p>
                  </div>

                  <p className="text-xs leading-relaxed text-[#59321D]/90">
                    {selectedBook.description || `Digital study material published by ${channelName}.`}
                  </p>

                  <div className="flex flex-wrap gap-2 text-[11px] font-semibold text-[#59321D]">
                    {selectedBook.pageCount > 0 && (
                      <span className="inline-flex items-center gap-1 rounded-lg border border-[#E5D5B7] bg-white px-2.5 py-1">
                        <FileText className="h-3.5 w-3.5 text-[#A66B38]" /> {selectedBook.pageCount} pages
                      </span>
                    )}
                    {selectedBook.sizeBytes ? (
                      <span className="inline-flex items-center gap-1 rounded-lg border border-[#E5D5B7] bg-white px-2.5 py-1">
                        {formatBytes(selectedBook.sizeBytes)}
                      </span>
                    ) : null}
                    {selectedBook.updatedAt && (
                      <span className="inline-flex items-center gap-1 rounded-lg border border-[#E5D5B7] bg-white px-2.5 py-1">
                        Updated {formatDateShort(selectedBook.updatedAt)}
                      </span>
                    )}
                    <span className="inline-flex items-center gap-1 rounded-lg border border-[#E5D5B7] bg-white px-2.5 py-1">
                      {selectedBook.allowPrint ? (
                        <Printer className="h-3.5 w-3.5 text-[#075E42]" />
                      ) : (
                        <Lock className="h-3.5 w-3.5 text-[#A66B38]" />
                      )}
                      {selectedBook.allowPrint ? 'Print Allowed' : 'Protected Flipbook'}
                    </span>
                  </div>
                </div>

                {/* Action Row */}
                <div className="mt-5 flex flex-wrap items-center gap-2 border-t border-[#E5D5B7] pt-4">
                  {(() => {
                    const owned =
                      selectedBook.priceInr === 0 ||
                      (selectedBook.rawPdfId ? purchasedSet.has(selectedBook.rawPdfId) : false);
                    const pending = selectedBook.rawPdfId ? pendingSet.has(selectedBook.rawPdfId) : false;
                    return (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            const target = selectedBook;
                            setSelectedBook(null);
                            setReadingBook(target);
                          }}
                          className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-[#D4AF37] bg-[#FFF4D8] px-4 py-2.5 text-xs font-black text-[#32190F] shadow-xs hover:brightness-95 cursor-pointer"
                        >
                          <BookOpen className="h-4 w-4 text-[#59321D]" />
                          {owned ? 'Read Full Book' : `Free Preview (${selectedBook.previewPageLimit}p)`}
                        </button>

                        {!owned && selectedBook.priceInr > 0 && (
                          <button
                            type="button"
                            disabled={pending}
                            onClick={() => {
                              const target = selectedBook;
                              setSelectedBook(null);
                              setPurchaseState('idle');
                              setPurchaseMsg('');
                              setUtrInput('');
                              setPurchaseBook(target);
                            }}
                            className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#D4AF37] bg-[#075E42] px-4 py-2.5 text-xs font-black text-[#FFF4D8] shadow-sm hover:brightness-110 disabled:opacity-60 cursor-pointer"
                          >
                            <ShoppingCart className="h-4 w-4 text-[#FDE68A]" />
                            {pending ? 'Pending' : `Buy ₹${selectedBook.priceInr}`}
                          </button>
                        )}
                      </>
                    );
                  })()}

                  {selectedBook.rawPdfId && (
                    <button
                      type="button"
                      onClick={() => void handleToggleWishlist(selectedBook)}
                      aria-label="Toggle wishlist"
                      className={`rounded-xl border p-2.5 cursor-pointer ${
                        wishlistSet.has(selectedBook.rawPdfId)
                          ? 'border-rose-400 bg-rose-50 text-rose-600'
                          : 'border-[#E5D5B7] bg-white text-[#59321D] hover:text-rose-500'
                      }`}
                    >
                      <Heart
                        className={`h-4 w-4 ${wishlistSet.has(selectedBook.rawPdfId) ? 'fill-current' : ''}`}
                      />
                    </button>
                  )}

                  {onShare && (
                    <button
                      type="button"
                      onClick={() =>
                        onShare(
                          'PDF Book',
                          window.location.pathname + window.location.search,
                          `Check out "${selectedBook.title}" on ELTNOY Digital Bookstore`,
                        )
                      }
                      aria-label="Share book"
                      className="rounded-xl border border-[#E5D5B7] bg-white p-2.5 text-[#59321D] hover:border-[#D4AF37] cursor-pointer"
                    >
                      <Share2 className="h-4 w-4" />
                    </button>
                  )}
                </div>
              </div>
            </div>

            {/* Related Books Strip */}
            {relatedBooks.length > 0 && (
              <div className="border-t border-[#E5D5B7] bg-[#F5EFE4] px-6 py-4">
                <p className="mb-2.5 text-xs font-extrabold uppercase tracking-wider text-[#59321D]">
                  More in {selectedBook.subject}
                </p>
                <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                  {relatedBooks.map((rb) => (
                    <button
                      key={rb.id}
                      type="button"
                      onClick={() => setSelectedBook(rb)}
                      className="flex items-center gap-2 rounded-xl border border-[#E5D5B7] bg-white p-2 text-left transition hover:border-[#D4AF37] cursor-pointer"
                    >
                      <div className="h-12 w-9 shrink-0 overflow-hidden rounded">
                        <StudentBookCover book={rb} />
                      </div>
                      <div className="min-w-0">
                        <p className="line-clamp-2 text-[11px] font-bold text-[#32190F]">{rb.title}</p>
                        <p className="text-[10px] font-extrabold text-[#075E42]">
                          {rb.priceInr > 0 ? `₹${rb.priceInr}` : 'Free'}
                        </p>
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ==================== SERVER-VALIDATED PURCHASE MODAL ==================== */}
      {purchaseBook && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Purchase ${purchaseBook.title}`}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
          onClick={() => purchaseState !== 'processing' && setPurchaseBook(null)}
        >
          <div
            className="w-full max-w-md overflow-hidden rounded-[22px] border-2 border-[#D4AF37] bg-[#FAF7F2] text-[#32190F] shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div
              className="flex items-center justify-between px-5 py-3.5 text-[#FFF4D8]"
              style={{ background: 'linear-gradient(90deg, #32190F 0%, #59321D 100%)' }}
            >
              <h3 className="font-serif text-base font-black">Unlock Full Publication</h3>
              <button
                type="button"
                disabled={purchaseState === 'processing'}
                aria-label="Close purchase dialog"
                onClick={() => purchaseState !== 'processing' && setPurchaseBook(null)}
                className="rounded-full p-1 text-[#FDE68A] hover:bg-white/10 disabled:opacity-40 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="p-5">
              <div className="rounded-xl border border-[#E5D5B7] bg-white p-3.5 text-xs">
                <p className="font-extrabold text-[#32190F]">{purchaseBook.title}</p>
                <p className="mt-0.5 text-[#59321D]/75">by {purchaseBook.authorName}</p>
                <p className="mt-2 text-lg font-black text-[#075E42]">₹{purchaseBook.priceInr}</p>
              </div>

              {purchaseState === 'success' ? (
                <div className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-center">
                  <CheckCircle2 className="mx-auto h-8 w-8 text-[#075E42]" />
                  <p className="mt-2 text-xs font-bold text-[#075E42]">{purchaseMsg}</p>
                  <button
                    type="button"
                    onClick={() => {
                      const target = purchaseBook;
                      setPurchaseBook(null);
                      setReadingBook(target);
                    }}
                    className="mt-3 w-full rounded-xl bg-[#075E42] py-2.5 text-xs font-extrabold text-[#FFF4D8] cursor-pointer"
                  >
                    Open Full Flipbook
                  </button>
                </div>
              ) : purchaseState === 'pending' ? (
                <div className="mt-4 rounded-xl border border-amber-300 bg-amber-50 p-4 text-center">
                  <Clock className="mx-auto h-8 w-8 text-amber-700" />
                  <p className="mt-2 text-xs font-bold text-amber-900">{purchaseMsg}</p>
                  <button
                    type="button"
                    onClick={() => setPurchaseBook(null)}
                    className="mt-3 w-full rounded-xl bg-[#32190F] py-2 text-xs font-bold text-[#FFF4D8] cursor-pointer"
                  >
                    Done
                  </button>
                </div>
              ) : (
                <div className="mt-4 space-y-3">
                  <div className="grid grid-cols-2 gap-1.5 rounded-xl border border-[#E5D5B7] bg-[#F2E9DB] p-1">
                    <button
                      type="button"
                      onClick={() => setPurchaseMethod('razorpay')}
                      className={`rounded-lg py-1.5 text-xs font-bold cursor-pointer ${
                        purchaseMethod === 'razorpay' ? 'bg-white text-[#32190F] shadow-2xs' : 'text-[#59321D]/75'
                      }`}
                    >
                      Razorpay Checkout
                    </button>
                    <button
                      type="button"
                      onClick={() => setPurchaseMethod('upi_utr')}
                      className={`rounded-lg py-1.5 text-xs font-bold cursor-pointer ${
                        purchaseMethod === 'upi_utr' ? 'bg-white text-[#32190F] shadow-2xs' : 'text-[#59321D]/75'
                      }`}
                    >
                      UPI / UTR Verify
                    </button>
                  </div>

                  {purchaseMethod === 'upi_utr' && (
                    <div>
                      <label className="text-[11px] font-bold text-[#59321D]">
                        UPI Transaction / UTR Reference *
                      </label>
                      <input
                        value={utrInput}
                        onChange={(e) => setUtrInput(e.target.value)}
                        placeholder="Enter 12-digit UTR number"
                        className="mt-1 w-full rounded-xl border border-[#D8C6A8] bg-white px-3 py-2 text-xs text-[#32190F] focus:border-[#A66B38] focus:outline-none"
                      />
                    </div>
                  )}

                  {purchaseState === 'error' && purchaseMsg && (
                    <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs font-semibold text-rose-700">
                      <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                      <span>{purchaseMsg}</span>
                    </div>
                  )}

                  <button
                    type="button"
                    disabled={purchaseState === 'processing'}
                    onClick={() => void handleConfirmPurchase()}
                    className="w-full rounded-xl border border-[#D4AF37] bg-gradient-to-b from-[#0A7D58] to-[#064A34] py-2.5 text-xs font-black text-[#FFF4D8] shadow-md hover:brightness-110 disabled:opacity-50 cursor-pointer"
                  >
                    {purchaseState === 'processing'
                      ? 'Verifying with Server…'
                      : purchaseMethod === 'razorpay'
                        ? `Pay ₹${purchaseBook.priceInr} Securely`
                        : `Submit UTR for ₹${purchaseBook.priceInr}`}
                  </button>
                  <p className="text-center text-[10.5px] text-[#59321D]/70">
                    Access unlocks only after server-side payment verification.
                  </p>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ==================== INTEGRATED OPEN-BOOK FLIPBOOK READER ==================== */}
      {readingBook && (
        <PdfFlipbookReader
          pdfId={readingBook.rawPdfId}
          title={readingBook.title}
          authorName={readingBook.authorName}
          subject={readingBook.subject}
          description={readingBook.description}
          fileUrl={readingBook.fileUrl}
          priceInr={readingBook.priceInr}
          sizeBytes={readingBook.sizeBytes}
          academyName={channelName}
          isPrintable={readingBook.allowPrint}
          allowDownload={false}
          initialPage={readingBook.rawPdfId ? progressMap.get(readingBook.rawPdfId)?.currentPage : undefined}
          onRequestPurchase={() => {
            const target = readingBook;
            setReadingBook(null);
            setUtrInput('');
            setPurchaseState('idle');
            setPurchaseMsg('');
            setPurchaseBook(target);
          }}
          onClose={() => {
            setReadingBook(null);
            void loadStudentLibrary();
          }}
        />
      )}
    </div>
  );
};
