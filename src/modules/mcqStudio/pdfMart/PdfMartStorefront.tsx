import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  BookOpen,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Download,
  FileText,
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
import {
  formatBytes,
  getPdfThumbnailUrl,
  getSubjectTheme,
} from './pdfMartUtils';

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
        className={`h-full w-full object-cover bg-white ${className}`}
      />
    );
  }
  return (
    <div className={`flex h-full w-full flex-col justify-between bg-gradient-to-br ${theme.gradient} p-3 text-white ${className}`}>
      <span className="w-fit rounded bg-white/15 px-1.5 py-0.5 text-[9px] font-bold uppercase">{book.subject}</span>
      <BookOpen className="mx-auto h-6 w-6 text-white/80" />
      <div>
        <p className="line-clamp-2 text-[11px] font-black leading-snug">{book.title}</p>
        <p className="truncate text-[9px] opacity-80">{book.authorName}</p>
      </div>
    </div>
  );
};

const StoreHorizontalShelf: React.FC<{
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
    scrollerRef.current?.scrollBy({ left: dir === 'left' ? -360 : 360, behavior: 'smooth' });
  };

  return (
    <section className="rounded-2xl border border-[#E5E7EB] bg-white p-4 shadow-2xs">
      <div className="mb-3 flex items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-extrabold text-[#101B3F]">{title}</h3>
          {subtitle && <p className="text-[11px] text-slate-500">{subtitle}</p>}
        </div>
        {books.length > 3 && (
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => scroll('left')}
              aria-label={`Scroll ${title} left`}
              className="rounded-lg border border-[#E5E7EB] p-1.5 text-slate-600 hover:border-[#7C3AED] hover:text-[#7C3AED] cursor-pointer"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => scroll('right')}
              aria-label={`Scroll ${title} right`}
              className="rounded-lg border border-[#E5E7EB] p-1.5 text-slate-600 hover:border-[#7C3AED] hover:text-[#7C3AED] cursor-pointer"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        )}
      </div>

      <div ref={scrollerRef} className="flex gap-5 overflow-x-auto px-1 pt-2 pb-4 scroll-smooth" style={{ scrollbarWidth: 'thin' }}>
        {books.map((book) => {
          const theme = getSubjectTheme(book.subject);
          const owned = book.priceInr === 0 || (book.rawPdfId ? purchasedSet.has(book.rawPdfId) : false);
          const wishlisted = book.rawPdfId ? wishlistSet.has(book.rawPdfId) : false;
          const prog = book.rawPdfId ? progressMap.get(book.rawPdfId) : undefined;

          return (
            <article key={book.id} className="group flex w-40 shrink-0 flex-col">
              <div className="relative mx-auto h-52 w-36 transition-transform duration-200 group-hover:-translate-y-1.5">
                <div style={{ backgroundColor: theme.spine }} className="absolute inset-y-0 left-0 w-2.5 rounded-l-md" />
                <div className="absolute inset-y-1 -right-1.5 w-1.5 rounded-r-xs bg-[repeating-linear-gradient(90deg,#f8fafc_0px,#cbd5e1_1px,#e2e8f0_2px)] shadow-sm" />
                <button
                  type="button"
                  onClick={() => onSelectBook(book)}
                  className="relative ml-2 h-full w-full overflow-hidden rounded-r-xl rounded-l-xs border border-slate-200 bg-white shadow-md cursor-pointer text-left"
                >
                  <StudentBookCover book={book} />
                  <span className="absolute right-1.5 top-1.5 rounded-md bg-white/95 px-1.5 py-0.5 text-[10px] font-black text-[#101B3F] shadow-xs">
                    {owned && book.priceInr > 0 ? 'Owned' : book.priceInr > 0 ? `₹${book.priceInr}` : 'FREE'}
                  </span>
                </button>
                {book.rawPdfId && (
                  <button
                    type="button"
                    aria-label={wishlisted ? 'Remove from wishlist' : 'Add to wishlist'}
                    onClick={() => onToggleWishlist(book)}
                    className={`absolute left-4 top-1.5 rounded-full p-1 shadow-xs backdrop-blur-xs cursor-pointer ${
                      wishlisted ? 'bg-rose-500 text-white' : 'bg-white/85 text-slate-600 hover:text-rose-500'
                    }`}
                  >
                    <Heart className={`h-3 w-3 ${wishlisted ? 'fill-current' : ''}`} />
                  </button>
                )}
              </div>

              {prog && prog.progressPercent > 0 && (
                <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                  <div className="h-full bg-[#7C3AED]" style={{ width: `${prog.progressPercent}%` }} />
                </div>
              )}

              <button
                type="button"
                onClick={() => onSelectBook(book)}
                className="mt-2 text-left cursor-pointer"
              >
                <h4 className="line-clamp-2 text-xs font-extrabold leading-snug text-[#172033] group-hover:text-[#7C3AED]">
                  {book.title}
                </h4>
                <p className="mt-0.5 truncate text-[10.5px] text-slate-500">
                  {book.authorName}
                  {book.pageCount > 0 ? ` · ${book.pageCount}p` : ''}
                </p>
              </button>
            </article>
          );
        })}
      </div>

      <div aria-hidden="true" className="h-2.5 w-full rounded-lg bg-gradient-to-b from-[#D7C3AA] via-[#B89B78] to-[#8C6D4B] shadow-xs" />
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

  // Load authenticated student's personal library state (purchased, progress, wishlist)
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
      // Guest viewer — silently stay in public browse mode
    }
  }, []);

  useEffect(() => {
    void loadStudentLibrary();
  }, [loadStudentLibrary]);

  // Fetch live creator storefront settings when rendered on a public student channel
  useEffect(() => {
    if (storefrontSettings || !channelHandle) return;
    let cancelled = false;
    fetch(`/api/public/mcq-studio/pdf-mart/storefront/${encodeURIComponent(channelHandle)}`, { credentials: 'include' })
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { settings?: Partial<McqPdfStorefrontSettings> } | null) => {
        if (!cancelled && d?.settings) setRemoteSettings(d.settings);
      })
      .catch(() => {});
    return () => { cancelled = true; };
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
  const premiumBooks = useMemo(() => filteredBooks.filter((b) => b.priceInr > 0), [filteredBooks]);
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

  const featuredBook = useMemo(() => {
    if (effectiveSettings?.featuredPdfId) {
      const matched = allBooks.find((b) => b.rawPdfId === effectiveSettings.featuredPdfId);
      if (matched) return matched;
    }
    return allBooks[0] ?? null;
  }, [allBooks, effectiveSettings?.featuredPdfId]);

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
      // keep optimistic or ignore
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
        setPurchaseMsg(data.message || 'UTR submitted. Your access will unlock as soon as payment is verified.');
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
    <div className="space-y-5">
      {/* Academy Branding & Featured Banner */}
      <div
        className="relative overflow-hidden rounded-2xl border border-[#E5E7EB] bg-gradient-to-r from-[#101B3F] via-[#2E1065] to-[#7C3AED] p-6 text-white shadow-sm"
        style={
          academyBannerUrl
            ? {
                backgroundImage: `linear-gradient(95deg, rgba(16,27,63,0.92) 0%, rgba(124,58,237,0.78) 100%), url(${academyBannerUrl})`,
                backgroundSize: 'cover',
                backgroundPosition: 'center',
              }
            : undefined
        }
      >
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="max-w-xl">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-0.5 text-[10px] font-bold uppercase tracking-wider text-purple-100">
              <Sparkles className="h-3 w-3 text-amber-300" /> Digital Bookstore · {channelName}
            </span>
            <h2 className="mt-2 text-xl font-black tracking-tight sm:text-2xl">
              {effectiveSettings?.headline?.trim() || `${channelName} PDF Mart`}
            </h2>
            <p className="mt-1 text-xs text-purple-100/90">
              {effectiveSettings?.subheadline?.trim() || 'Explore curated notes, formula books, and exam guides. Preview sample pages instantly and continue reading from where you left off.'}
            </p>
          </div>

          {featuredBook && (
            <button
              type="button"
              onClick={() => setSelectedBook(featuredBook)}
              className="flex items-center gap-3 rounded-2xl border border-white/20 bg-white/10 p-3 text-left backdrop-blur-xs transition hover:bg-white/20 cursor-pointer max-w-xs"
            >
              <div className="h-16 w-12 shrink-0 overflow-hidden rounded-lg shadow-md">
                <StudentBookCover book={featuredBook} />
              </div>
              <div className="min-w-0">
                <span className="text-[9px] font-black uppercase tracking-wider text-amber-300">Featured</span>
                <p className="line-clamp-1 text-xs font-extrabold text-white">{featuredBook.title}</p>
                <p className="text-[10.5px] text-purple-100">
                  {featuredBook.priceInr > 0 ? `₹${featuredBook.priceInr}` : 'Free'} · {featuredBook.subject}
                </p>
              </div>
            </button>
          )}
        </div>
      </div>

      {/* Storefront Navigation Tabs & Search */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#E5E7EB] bg-white p-3 shadow-2xs">
        <nav aria-label="Student Bookstore Sections" className="flex flex-wrap items-center gap-1.5">
          {(
            [
              { id: 'browse', label: 'Storefront', icon: BookOpen, count: allBooks.length },
              { id: 'continue', label: 'Continue Reading', icon: Clock, count: continueReadingBooks.length },
              { id: 'purchased', label: 'My Books', icon: Library, count: purchasedBooks.length },
              { id: 'wishlist', label: 'Wishlist', icon: Heart, count: wishlistedBooks.length },
            ] as const
          ).map(({ id, label, icon: Icon, count }) => (
            <button
              key={id}
              type="button"
              onClick={() => setActiveTab(id)}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold transition cursor-pointer ${
                activeTab === id
                  ? 'bg-[#7C3AED] text-white shadow-xs'
                  : 'text-slate-600 hover:bg-[#F7F8FC] hover:text-[#172033]'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {label}
              {count > 0 && (
                <span className={`rounded-full px-1.5 py-0.2 text-[10px] ${activeTab === id ? 'bg-white/20' : 'bg-slate-100'}`}>
                  {count}
                </span>
              )}
            </button>
          ))}
        </nav>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative min-w-[200px]">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search books, authors, exams…"
              className="w-full rounded-xl border border-[#E5E7EB] bg-[#F7F8FC] py-1.5 pl-8 pr-3 text-xs focus:border-[#7C3AED] focus:bg-white focus:outline-none"
            />
          </div>
          {subjects.length > 1 && activeTab === 'browse' && (
            <select
              value={subjectFilter}
              onChange={(e) => setSubjectFilter(e.target.value)}
              aria-label="Filter by subject"
              className="rounded-xl border border-[#E5E7EB] bg-white px-3 py-1.5 text-xs font-semibold text-[#172033] focus:border-[#7C3AED] focus:outline-none"
            >
              <option value="ALL">All Subjects</option>
              {subjects.map((s) => (
                <option key={s} value={s}>{s}</option>
              ))}
            </select>
          )}
        </div>
      </div>

      {/* Main Content Area */}
      {allBooks.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[#E5E7EB] bg-white p-12 text-center">
          <BookOpen className="mx-auto h-10 w-10 text-slate-300" />
          <p className="mt-3 text-sm font-extrabold text-[#101B3F]">No Publications Available Yet</p>
          <p className="mt-1 text-xs text-slate-500">Check back soon for new PDF study materials from {channelName}.</p>
        </div>
      ) : activeTab === 'purchased' ? (
        purchasedBooks.length === 0 ? (
          <div className="rounded-2xl border border-[#E5E7EB] bg-white p-10 text-center">
            <Library className="mx-auto h-9 w-9 text-slate-300" />
            <p className="mt-2 text-sm font-extrabold text-[#101B3F]">No Purchased Books Yet</p>
            <p className="mt-1 text-xs text-slate-500">Books you purchase or unlock will appear here for instant reading.</p>
          </div>
        ) : (
          <StoreHorizontalShelf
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
          <div className="rounded-2xl border border-[#E5E7EB] bg-white p-10 text-center">
            <Clock className="mx-auto h-9 w-9 text-slate-300" />
            <p className="mt-2 text-sm font-extrabold text-[#101B3F]">Start Reading a Book</p>
            <p className="mt-1 text-xs text-slate-500">Your reading progress and last page will automatically appear here.</p>
          </div>
        ) : (
          <StoreHorizontalShelf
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
          <div className="rounded-2xl border border-[#E5E7EB] bg-white p-10 text-center">
            <Heart className="mx-auto h-9 w-9 text-slate-300" />
            <p className="mt-2 text-sm font-extrabold text-[#101B3F]">Your Wishlist is Empty</p>
            <p className="mt-1 text-xs text-slate-500">Tap the heart icon on any book to save it for later.</p>
          </div>
        ) : (
          <StoreHorizontalShelf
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
        <div className="rounded-2xl border border-[#E5E7EB] bg-white p-10 text-center">
          <p className="text-sm font-extrabold text-[#101B3F]">No matching publications found</p>
          <p className="mt-1 text-xs text-slate-500">Try a different keyword or clear the subject filter.</p>
        </div>
      ) : (
        <div className="space-y-5">
          {continueReadingBooks.length > 0 && (
            <StoreHorizontalShelf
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
            <StoreHorizontalShelf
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

          <StoreHorizontalShelf
            title="Latest Publications"
            books={latestBooks}
            purchasedSet={purchasedSet}
            wishlistSet={wishlistSet}
            progressMap={progressMap}
            onSelectBook={setSelectedBook}
            onToggleWishlist={handleToggleWishlist}
          />

          {effectiveSettings?.showFreeShelf !== false && freeBooks.length > 0 && (
            <StoreHorizontalShelf
              title="Free Study Materials"
              books={freeBooks}
              purchasedSet={purchasedSet}
              wishlistSet={wishlistSet}
              progressMap={progressMap}
              onSelectBook={setSelectedBook}
              onToggleWishlist={handleToggleWishlist}
            />
          )}

          {premiumBooks.length > 0 && (
            <StoreHorizontalShelf
              title="Premium Publications"
              books={premiumBooks}
              purchasedSet={purchasedSet}
              wishlistSet={wishlistSet}
              progressMap={progressMap}
              onSelectBook={setSelectedBook}
              onToggleWishlist={handleToggleWishlist}
            />
          )}

          {booksBySubject.map(([subj, list]) => (
            <StoreHorizontalShelf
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

      {/* BOOK DETAILS MODAL */}
      {selectedBook && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={selectedBook.title}
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#101B3F]/75 p-4 backdrop-blur-xs"
          onClick={() => setSelectedBook(null)}
        >
          <div
            className="relative grid w-full max-w-2xl grid-cols-1 overflow-hidden rounded-2xl border border-[#E5E7EB] bg-white shadow-2xl sm:grid-cols-[240px_minmax(0,1fr)]"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setSelectedBook(null)}
              aria-label="Close book details"
              className="absolute right-3 top-3 z-10 rounded-xl bg-slate-100 p-1.5 text-slate-500 hover:bg-slate-200 cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>

            <div className="flex items-center justify-center bg-[#101B3F] p-6">
              <div className="h-64 w-44 overflow-hidden rounded-r-xl rounded-l-xs shadow-2xl ring-1 ring-white/20">
                <StudentBookCover book={selectedBook} />
              </div>
            </div>

            <div className="flex flex-col justify-between p-6">
              <div className="space-y-3">
                <div className="flex flex-wrap items-center gap-1.5 pr-7">
                  <span className="rounded-full bg-purple-50 px-2.5 py-0.5 text-[10px] font-bold text-[#7C3AED]">
                    {selectedBook.subject}
                  </span>
                  {selectedBook.examCategory && (
                    <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[10px] font-bold text-slate-600">
                      {selectedBook.examCategory}
                    </span>
                  )}
                  {selectedBook.language && (
                    <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[10px] font-semibold text-slate-600">
                      {selectedBook.language}
                    </span>
                  )}
                </div>

                <div>
                  <h3 className="text-lg font-black text-[#101B3F]">{selectedBook.title}</h3>
                  <p className="mt-0.5 inline-flex items-center gap-1 text-xs font-semibold text-slate-600">
                    <User className="h-3.5 w-3.5 text-[#7C3AED]" /> {selectedBook.authorName}
                  </p>
                </div>

                <p className="text-xs leading-relaxed text-slate-600">
                  {selectedBook.description || `Digital study material published by ${channelName}.`}
                </p>

                <div className="flex flex-wrap gap-2 text-[11px] font-semibold text-slate-600">
                  {selectedBook.pageCount > 0 && (
                    <span className="inline-flex items-center gap-1 rounded-lg bg-[#F7F8FC] border border-[#E5E7EB] px-2.5 py-1">
                      <FileText className="h-3.5 w-3.5 text-[#7C3AED]" /> {selectedBook.pageCount} pages
                    </span>
                  )}
                  {selectedBook.sizeBytes ? (
                    <span className="inline-flex items-center gap-1 rounded-lg bg-[#F7F8FC] border border-[#E5E7EB] px-2.5 py-1">
                      {formatBytes(selectedBook.sizeBytes)}
                    </span>
                  ) : null}
                  <span className="inline-flex items-center gap-1 rounded-lg bg-purple-50 border border-purple-200 px-2.5 py-1 text-[#7C3AED]">
                    <BookOpen className="h-3.5 w-3.5" /> Interactive 3D Flipbook
                  </span>
                  <span className="inline-flex items-center gap-1 rounded-lg bg-[#F7F8FC] border border-[#E5E7EB] px-2.5 py-1">
                    {selectedBook.allowPrint ? <Printer className="h-3.5 w-3.5 text-[#059669]" /> : <Lock className="h-3.5 w-3.5 text-slate-400" />}
                    {selectedBook.allowPrint ? 'Print Allowed' : 'Read Only'}
                  </span>
                </div>
              </div>

              <div className="mt-6 flex flex-wrap items-center gap-2 border-t border-[#E5E7EB] pt-4">
                {(() => {
                  const owned = selectedBook.priceInr === 0 || (selectedBook.rawPdfId ? purchasedSet.has(selectedBook.rawPdfId) : false);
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
                        className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#7C3AED] px-4 py-2.5 text-xs font-extrabold text-white shadow-xs hover:bg-[#6D28D9] cursor-pointer"
                      >
                        <BookOpen className="h-4 w-4" />
                        {owned ? 'Read Now' : `Preview Sample (${selectedBook.previewPageLimit}p)`}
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
                          className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#059669] px-4 py-2.5 text-xs font-extrabold text-white hover:bg-emerald-700 disabled:opacity-60 cursor-pointer"
                        >
                          <ShoppingCart className="h-4 w-4" />
                          {pending ? 'Verification Pending' : `Buy ₹${selectedBook.priceInr}`}
                        </button>
                      )}
                    </>
                  );
                })()}

                {onShare && (
                  <button
                    type="button"
                    onClick={() => onShare('PDF Book', window.location.pathname + window.location.search, `Check out "${selectedBook.title}" on ELTNOY PDF Mart`)}
                    aria-label="Share book"
                    className="rounded-xl border border-[#E5E7EB] p-2.5 text-slate-600 hover:border-[#7C3AED] hover:text-[#7C3AED] cursor-pointer"
                  >
                    <Share2 className="h-4 w-4" />
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* SECURE SERVER-VALIDATED PURCHASE MODAL */}
      {purchaseBook && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Purchase ${purchaseBook.title}`}
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#101B3F]/75 p-4 backdrop-blur-xs"
          onClick={() => purchaseState !== 'processing' && setPurchaseBook(null)}
        >
          <div className="w-full max-w-md rounded-2xl border border-[#E5E7EB] bg-white p-6 shadow-2xl" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between">
              <h3 className="text-base font-extrabold text-[#101B3F]">Unlock Full Publication</h3>
              <button
                type="button"
                onClick={() => setPurchaseBook(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-3 rounded-xl bg-[#F7F8FC] border border-[#E5E7EB] p-3.5 text-xs">
              <p className="font-extrabold text-[#172033]">{purchaseBook.title}</p>
              <p className="mt-0.5 text-slate-500">by {purchaseBook.authorName}</p>
              <p className="mt-2 text-base font-black text-[#059669]">₹{purchaseBook.priceInr}</p>
            </div>

            {purchaseState === 'success' ? (
              <div className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-center">
                <CheckCircle2 className="mx-auto h-8 w-8 text-[#059669]" />
                <p className="mt-2 text-xs font-bold text-[#059669]">{purchaseMsg}</p>
                <button
                  type="button"
                  onClick={() => {
                    const target = purchaseBook;
                    setPurchaseBook(null);
                    setReadingBook(target);
                  }}
                  className="mt-3 w-full rounded-xl bg-[#7C3AED] py-2 text-xs font-extrabold text-white cursor-pointer"
                >
                  Open Full Flipbook
                </button>
              </div>
            ) : purchaseState === 'pending' ? (
              <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-4 text-center">
                <Clock className="mx-auto h-8 w-8 text-amber-600" />
                <p className="mt-2 text-xs font-bold text-amber-800">{purchaseMsg}</p>
                <button
                  type="button"
                  onClick={() => setPurchaseBook(null)}
                  className="mt-3 w-full rounded-xl bg-[#101B3F] py-2 text-xs font-bold text-white cursor-pointer"
                >
                  Done
                </button>
              </div>
            ) : (
              <div className="mt-4 space-y-3">
                <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-[#F7F8FC] p-1 border border-[#E5E7EB]">
                  <button
                    type="button"
                    onClick={() => setPurchaseMethod('razorpay')}
                    className={`rounded-lg py-1.5 text-xs font-bold cursor-pointer ${
                      purchaseMethod === 'razorpay' ? 'bg-white text-[#7C3AED] shadow-2xs' : 'text-slate-600'
                    }`}
                  >
                    Instant Checkout
                  </button>
                  <button
                    type="button"
                    onClick={() => setPurchaseMethod('upi_utr')}
                    className={`rounded-lg py-1.5 text-xs font-bold cursor-pointer ${
                      purchaseMethod === 'upi_utr' ? 'bg-white text-[#7C3AED] shadow-2xs' : 'text-slate-600'
                    }`}
                  >
                    UPI / UTR Verify
                  </button>
                </div>

                {purchaseMethod === 'upi_utr' && (
                  <div>
                    <label className="text-[11px] font-bold text-slate-600">UPI Transaction / UTR Reference *</label>
                    <input
                      value={utrInput}
                      onChange={(e) => setUtrInput(e.target.value)}
                      placeholder="Enter 12-digit UTR number"
                      className="mt-1 w-full rounded-xl border border-[#E5E7EB] px-3 py-2 text-xs focus:border-[#7C3AED] focus:outline-none"
                    />
                  </div>
                )}

                {purchaseState === 'error' && purchaseMsg && (
                  <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs font-semibold text-rose-700">
                    <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                    <span>{purchaseMsg}</span>
                  </div>
                )}

                <button
                  type="button"
                  disabled={purchaseState === 'processing'}
                  onClick={() => void handleConfirmPurchase()}
                  className="w-full rounded-xl bg-[#7C3AED] py-2.5 text-xs font-extrabold text-white shadow-xs hover:bg-[#6D28D9] disabled:opacity-50 cursor-pointer"
                >
                  {purchaseState === 'processing'
                    ? 'Verifying with Server…'
                    : purchaseMethod === 'razorpay'
                      ? `Pay ₹${purchaseBook.priceInr} Securely`
                      : `Submit UTR for ₹${purchaseBook.priceInr}`}
                </button>
                <p className="text-center text-[10.5px] text-slate-400">
                  Access is granted only after server-side payment verification.
                </p>
              </div>
            )}
          </div>
        </div>
      )}

      {/* INTEGRATED FLIPBOOK READER */}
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
