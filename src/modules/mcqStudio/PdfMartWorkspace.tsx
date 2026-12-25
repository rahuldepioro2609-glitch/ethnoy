import React, { useMemo, useState } from 'react';
import {
  ArrowUpDown,
  BookOpen,
  Check,
  Copy,
  Download,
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
  Plus,
  Search,
  Share2,
  ShoppingBag,
  Sparkles,
  Trash2,
  Upload,
  X,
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
 * SHARED IN-APP PDF PREVIEW MODAL
 * ========================================================================== */
interface PdfPreviewModalProps {
  title: string;
  subject: string;
  description?: string;
  fileUrl: string;
  priceInr: number;
  sizeBytes?: number;
  onClose: () => void;
}

const PdfPreviewModal: React.FC<PdfPreviewModalProps> = ({
  title,
  subject,
  description,
  fileUrl,
  priceInr,
  sizeBytes,
  onClose,
}) => {
  const isDirectPdf =
    fileUrl.includes('/pdf-mart/') ||
    /\.pdf(\?|#|$)/i.test(fileUrl);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title}
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-3 sm:p-6 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="flex h-[88vh] w-full max-w-5xl flex-col overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-[#0B1942] px-5 py-3.5 text-white">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-full bg-white/15 px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-indigo-100">
                {subject || 'General'}
              </span>
              <span className="rounded-full bg-emerald-400/20 px-2.5 py-0.5 text-[10px] font-black text-emerald-200">
                {priceInr > 0 ? `₹${priceInr}` : 'FREE'}
              </span>
              {Boolean(sizeBytes) && (
                <span className="text-[10px] font-semibold text-slate-300">
                  {formatBytes(sizeBytes || 0)}
                </span>
              )}
            </div>
            <h3 className="mt-1 truncate text-sm font-black sm:text-base">{title}</h3>
          </div>
          <div className="flex items-center gap-2">
            <a
              href={fileUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-xl bg-white/15 px-3 py-1.5 text-xs font-extrabold text-white hover:bg-white/25"
            >
              <ExternalLink className="h-3.5 w-3.5" /> New Tab
            </a>
            <a
              href={fileUrl}
              download
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-3 py-1.5 text-xs font-extrabold text-white hover:bg-emerald-600"
            >
              <Download className="h-3.5 w-3.5" /> Download
            </a>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close preview"
              className="rounded-xl p-1.5 text-slate-300 hover:bg-white/15 hover:text-white cursor-pointer"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {description && (
          <div className="border-b border-slate-100 bg-slate-50 px-5 py-2 text-xs text-slate-600">
            {description}
          </div>
        )}

        <div className="relative flex-1 bg-slate-100">
          {isDirectPdf ? (
            <iframe
              src={fileUrl}
              title={title}
              className="h-full w-full border-0"
            />
          ) : (
            <div className="flex h-full flex-col items-center justify-center p-8 text-center">
              <div className="grid h-16 w-16 place-items-center rounded-2xl bg-purple-100 text-[#6D28D9]">
                <FileText className="h-8 w-8" />
              </div>
              <p className="mt-4 text-sm font-black text-[#0B1942]">External Document Link</p>
              <p className="mt-1 max-w-md text-xs text-slate-500">
                This study material is hosted externally (Google Drive or external URL). Open it directly in a new tab to read or download.
              </p>
              <a
                href={fileUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-4 inline-flex items-center gap-2 rounded-xl bg-[#6D28D9] px-5 py-2.5 text-xs font-extrabold text-white hover:bg-[#5B21B6]"
              >
                <ExternalLink className="h-4 w-4" /> Open Study Material
              </a>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

/* ============================================================================
 * 1. TEACHER STUDIO — PDF MART WORKSPACE
 * ========================================================================== */
export interface PdfMartTeacherWorkspaceProps {
  items: McqPdfMartItem[];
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
    },
  ) => Promise<boolean>;
  onDeleteItem: (itemId: string) => Promise<void>;
  onNotify: (type: 'ok' | 'err', msg: string) => void;
}

export const PdfMartTeacherWorkspace: React.FC<PdfMartTeacherWorkspaceProps> = ({
  items,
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

      {/* ==================== IN-APP PDF PREVIEW MODAL ==================== */}
      {previewItem && (
        <PdfPreviewModal
          title={previewItem.title}
          subject={previewItem.subject || 'General'}
          description={previewItem.description}
          fileUrl={previewItem.fileUrl}
          priceInr={Math.round(previewItem.defaultPricePaise) / 100}
          sizeBytes={previewItem.compressedSizeBytes}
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
  title: string;
  subject: string;
  description: string;
  fileUrl: string;
  priceInr: number;
  sizeBytes?: number;
  savedPercent?: number;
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
        title: pdf.title,
        subject: pdf.subject || 'General',
        description: pdf.description || '',
        fileUrl: pdf.fileUrl,
        priceInr: Math.round(pdf.defaultPricePaise) / 100,
        sizeBytes: pdf.compressedSizeBytes,
        savedPercent: pdf.compressionRatioPercent,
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
              <BookOpen className="h-3 w-3" /> Study Material &amp; Notes
            </span>
            <h2 className="mt-1.5 text-lg font-black">{channelName} — PDF Mart</h2>
            <p className="mt-0.5 text-xs text-indigo-100/90">
              Fast-loading, compressed PDF notes, formula sheets &amp; solved booklets published by this academy.
            </p>
          </div>
          <div className="rounded-2xl border border-white/15 bg-white/10 px-4 py-2 text-right backdrop-blur-xs">
            <p className="text-[10px] font-bold uppercase tracking-wider text-indigo-200">Library</p>
            <p className="text-base font-black text-emerald-300">{allPdfs.length} PDFs</p>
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
          <p className="mt-1 text-xs text-slate-500">Check back soon for notes and downloadable PDFs from {channelName}.</p>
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
                      <Eye className="h-3.5 w-3.5" /> Read PDF
                    </button>
                    <a
                      href={pdf.fileUrl}
                      download
                      target="_blank"
                      rel="noopener noreferrer"
                      title="Download PDF"
                      className="inline-flex items-center justify-center rounded-xl border border-slate-200 bg-white p-2 text-slate-700 hover:border-emerald-300 hover:text-emerald-700"
                    >
                      <Download className="h-4 w-4" />
                    </a>
                    {onShare && (
                      <button
                        type="button"
                        onClick={() =>
                          onShare(
                            'PDF Study Material',
                            pdf.fileUrl,
                            `Check out "${pdf.title}" by ${channelName} on MCQCast PDF Mart:`,
                          )
                        }
                        title="Share PDF"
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
        <PdfPreviewModal
          title={previewPdf.title}
          subject={previewPdf.subject}
          description={previewPdf.description}
          fileUrl={previewPdf.fileUrl}
          priceInr={previewPdf.priceInr}
          sizeBytes={previewPdf.sizeBytes}
          onClose={() => setPreviewPdf(null)}
        />
      )}
    </section>
  );
};
