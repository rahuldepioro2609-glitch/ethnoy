import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Atom,
  Award,
  BarChart3,
  BookOpen,
  Calculator,
  Check,
  ChevronLeft,
  ChevronRight,
  Edit3,
  Eye,
  EyeOff,
  FileText,
  FileUp,
  FlaskConical,
  Folder,
  FolderInput,
  FolderPlus,
  Globe,
  GraduationCap,
  Landmark,
  Laptop,
  LayoutGrid,
  MoreVertical,
  Newspaper,
  Plus,
  Search,
  Settings2,
  Share2,
  Target,
  Trash2,
  Upload,
  Users,
  X,
} from 'lucide-react';
import type { McqPdfCollection, McqPdfMartItem } from '../types';
import {
  formatBytes,
  formatDateShort,
  getPdfThumbnailUrl,
  getSubjectTheme,
  type PdfMartViewMode,
} from './pdfMartUtils';

export interface PdfMartBookshelfProps {
  items: McqPdfMartItem[];
  collections: McqPdfCollection[];
  viewMode: PdfMartViewMode;
  groupBy: 'subject' | 'collection' | 'exam';
  busy?: boolean;
  academyName?: string;
  searchQuery?: string;
  onSearchChange?: (q: string) => void;
  onPreview: (item: McqPdfMartItem) => void;
  onEdit: (item: McqPdfMartItem) => void;
  onTogglePublish: (item: McqPdfMartItem) => void;
  onMoveToCollection?: (item: McqPdfMartItem, collectionId: string | null) => void;
  onShare: (item: McqPdfMartItem) => void;
  onReplacePdf: (item: McqPdfMartItem) => void;
  onAnalytics: (item: McqPdfMartItem) => void;
  onDelete: (item: McqPdfMartItem) => void;
  onCreateCollection?: () => void;
  onUploadPdf?: () => void;
  onManageCollections?: () => void;
}

/* Rich jewel-tone hardcover leather/cloth book spine palette matching the Digital Library design */
export const SPINE_PALETTE = [
  { bg: 'linear-gradient(180deg, #A31B2E 0%, #7C0F1F 52%, #4F0712 100%)', border: '#E9C679', accent: '#FCE7B2' },
  { bg: 'linear-gradient(180deg, #1E4FC6 0%, #153A99 52%, #0C2363 100%)', border: '#E9C679', accent: '#DBEAFE' },
  { bg: 'linear-gradient(180deg, #167D3C 0%, #0F5C2B 52%, #083B1B 100%)', border: '#E9C679', accent: '#DCFCE7' },
  { bg: 'linear-gradient(180deg, #6E23C9 0%, #4E1596 52%, #310B63 100%)', border: '#E9C679', accent: '#F3E8FF' },
  { bg: 'linear-gradient(180deg, #B54F10 0%, #8A3908 52%, #592304 100%)', border: '#E9C679', accent: '#FFEDD5' },
  { bg: 'linear-gradient(180deg, #0D7A96 0%, #09596E 52%, #053847 100%)', border: '#E9C679', accent: '#CFFAFE' },
  { bg: 'linear-gradient(180deg, #A31750 0%, #750E38 52%, #4A0722 100%)', border: '#E9C679', accent: '#FCE7F3' },
  { bg: 'linear-gradient(180deg, #1D3B8C 0%, #142A66 52%, #0B1940 100%)', border: '#E9C679', accent: '#E0E7FF' },
  { bg: 'linear-gradient(180deg, #127048 0%, #0B4F32 52%, #06301E 100%)', border: '#E9C679', accent: '#D1FAE5' },
  { bg: 'linear-gradient(180deg, #3C2FA3 0%, #291F78 52%, #18114D 100%)', border: '#E9C679', accent: '#EDE9FE' },
] as const;

const RACK_PLAQUE_PALETTE = [
  { bg: 'linear-gradient(180deg, #6A1420 0%, #460B13 100%)', Icon: GraduationCap },
  { bg: 'linear-gradient(180deg, #142B5E 0%, #0B193B 100%)', Icon: Award },
  { bg: 'linear-gradient(180deg, #0E4D2B 0%, #08301B 100%)', Icon: Target },
  { bg: 'linear-gradient(180deg, #321663 0%, #1E0B40 100%)', Icon: BookOpen },
  { bg: 'linear-gradient(180deg, #73340B 0%, #4A1F05 100%)', Icon: Folder },
] as const;

export const getBookSpineIcon = (subject?: string, title?: string): React.FC<{ className?: string }> => {
  const hay = `${subject || ''} ${title || ''}`.toLowerCase();
  if (/(history|polity|constitution|civics|upsc|ssc|psc)/.test(hay)) return Landmark;
  if (/(geo|world|earth|env|evs)/.test(hay)) return Globe;
  if (/(math|quant|calc|algebra|geometry|arithmetic|aptitude)/.test(hay)) return Calculator;
  if (/(physics|atom|science|chem|bio)/.test(hay)) return hay.includes('chem') || hay.includes('bio') ? FlaskConical : Atom;
  if (/(current|news|affairs|gk|general knowledge)/.test(hay)) return Newspaper;
  if (/(computer|ict|tech|coding|it\b)/.test(hay)) return Laptop;
  if (/(child|pedagogy|psychology|teaching|tet|ctet|varg)/.test(hay)) return Users;
  if (/(paper|model|practice|pyq|mock|test)/.test(hay)) return FileText;
  return BookOpen;
};

const BookCoverImage: React.FC<{
  item: McqPdfMartItem;
  className?: string;
}> = ({ item, className = '' }) => {
  const [thumbFailed, setThumbFailed] = useState(false);
  useEffect(() => {
    setThumbFailed(false);
  }, [item.id, item.coverImageUrl, item.updatedAt]);
  const theme = getSubjectTheme(item.subject);
  const autoThumb = getPdfThumbnailUrl(item.id, Boolean(item.storageKey), item.updatedAt);
  const coverSrc = item.coverImageUrl || (!thumbFailed ? autoThumb : null);

  if (coverSrc) {
    return (
      <img
        src={coverSrc}
        alt={item.title}
        loading="lazy"
        onError={() => setThumbFailed(true)}
        className={`h-full w-full object-cover bg-white ${className}`}
      />
    );
  }

  return (
    <div className={`flex h-full w-full flex-col justify-between bg-gradient-to-br ${theme.gradient} p-3 text-white ${className}`}>
      <span className="w-fit rounded-md bg-white/15 px-1.5 py-0.5 text-[9px] font-extrabold uppercase tracking-wider">
        {item.subject || 'General'}
      </span>
      <div className="my-auto text-center">
        <BookOpen className="mx-auto h-6 w-6 text-white/80" />
      </div>
      <div>
        <p className="line-clamp-2 text-[11px] font-black leading-snug">{item.title}</p>
        {item.authorName && <p className="mt-0.5 truncate text-[9px] text-white/80">{item.authorName}</p>}
      </div>
    </div>
  );
};

const BookActionMenu: React.FC<{
  item: McqPdfMartItem;
  busy?: boolean;
  onPreview: () => void;
  onEdit: () => void;
  onTogglePublish: () => void;
  onShare: () => void;
  onReplacePdf: () => void;
  onAnalytics: () => void;
  onDelete: () => void;
}> = ({ item, busy, onPreview, onEdit, onTogglePublish, onShare, onReplacePdf, onAnalytics, onDelete }) => {
  const [open, setOpen] = useState(false);
  const isActive = item.isActive !== false;

  return (
    <div className="relative">
      <button
        type="button"
        aria-label={`Actions for ${item.title}`}
        aria-expanded={open}
        onClick={(e) => {
          e.stopPropagation();
          setOpen((v) => !v);
        }}
        className="rounded-lg border border-[#E5E7EB] bg-white p-1.5 text-slate-600 transition hover:border-[#7C3AED] hover:text-[#7C3AED] cursor-pointer"
      >
        <MoreVertical className="h-3.5 w-3.5" />
      </button>

      {open && (
        <>
          <div className="fixed inset-0 z-30" onClick={() => setOpen(false)} />
          <div
            role="menu"
            className="absolute right-0 bottom-full z-40 mb-1.5 w-44 overflow-hidden rounded-xl border border-[#E5E7EB] bg-white py-1 text-xs shadow-xl"
          >
            <button
              type="button"
              role="menuitem"
              onClick={() => { setOpen(false); onPreview(); }}
              className="flex w-full items-center gap-2 px-3 py-2 text-left font-semibold text-[#172033] hover:bg-[#F7F8FC] cursor-pointer"
            >
              <BookOpen className="h-3.5 w-3.5 text-[#7C3AED]" /> Open PDF
            </button>
            <button
              type="button"
              role="menuitem"
              onClick={() => { setOpen(false); onEdit(); }}
              className="flex w-full items-center gap-2 px-3 py-2 text-left font-semibold text-[#172033] hover:bg-[#F7F8FC] cursor-pointer"
            >
              <Edit3 className="h-3.5 w-3.5 text-slate-500" /> Edit PDF
            </button>
            <button
              type="button"
              role="menuitem"
              disabled={busy}
              onClick={() => { setOpen(false); onTogglePublish(); }}
              className="flex w-full items-center gap-2 px-3 py-2 text-left font-semibold text-[#172033] hover:bg-[#F7F8FC] cursor-pointer"
            >
              {isActive ? <EyeOff className="h-3.5 w-3.5 text-amber-600" /> : <Eye className="h-3.5 w-3.5 text-[#059669]" />}
              {isActive ? 'Unpublish (Draft)' : 'Publish Live'}
            </button>
            <button
              type="button"
              role="menuitem"
              onClick={() => { setOpen(false); onShare(); }}
              className="flex w-full items-center gap-2 px-3 py-2 text-left font-semibold text-[#172033] hover:bg-[#F7F8FC] cursor-pointer"
            >
              <Share2 className="h-3.5 w-3.5 text-slate-500" /> Share Link
            </button>
            <button
              type="button"
              role="menuitem"
              onClick={() => { setOpen(false); onReplacePdf(); }}
              className="flex w-full items-center gap-2 px-3 py-2 text-left font-semibold text-[#172033] hover:bg-[#F7F8FC] cursor-pointer"
            >
              <FileUp className="h-3.5 w-3.5 text-[#7C3AED]" /> Replace PDF
            </button>
            <button
              type="button"
              role="menuitem"
              onClick={() => { setOpen(false); onAnalytics(); }}
              className="flex w-full items-center gap-2 px-3 py-2 text-left font-semibold text-[#172033] hover:bg-[#F7F8FC] cursor-pointer"
            >
              <BarChart3 className="h-3.5 w-3.5 text-[#059669]" /> View Analytics
            </button>
            <div className="my-1 border-t border-[#E5E7EB]" />
            <button
              type="button"
              role="menuitem"
              disabled={busy}
              onClick={() => { setOpen(false); onDelete(); }}
              className="flex w-full items-center gap-2 px-3 py-2 text-left font-semibold text-rose-600 hover:bg-rose-50 cursor-pointer"
            >
              <Trash2 className="h-3.5 w-3.5" /> Delete
            </button>
          </div>
        </>
      )}
    </div>
  );
};

/* ============================================================================
 * STANDING HARDCOVER BOOK SPINE (NO PUBLISH BADGE AT REST; EXPANDS ON HOVER)
 * ============================================================================ */
const StandingBookSpine: React.FC<{
  item: McqPdfMartItem;
  displayIndex: number; // 1-based index on rack
  slotIndex: number; // 0..9 position within current visible page for smart popover alignment
  totalInPage: number;
  collections: McqPdfCollection[];
  busy?: boolean;
  onPreview: (item: McqPdfMartItem) => void;
  onEdit: (item: McqPdfMartItem) => void;
  onTogglePublish: (item: McqPdfMartItem) => void;
  onMoveToCollection?: (item: McqPdfMartItem, collectionId: string | null) => void;
  onDelete: (item: McqPdfMartItem) => void;
}> = ({
  item,
  displayIndex,
  slotIndex,
  totalInPage,
  collections,
  busy,
  onPreview,
  onEdit,
  onTogglePublish,
  onMoveToCollection,
  onDelete,
}) => {
  const [expanded, setExpanded] = useState(false);
  const [showMoveMenu, setShowMoveMenu] = useState(false);
  const closeTimerRef = useRef<number | null>(null);

  const palette = SPINE_PALETTE[(displayIndex - 1) % SPINE_PALETTE.length];
  const SpineIcon = getBookSpineIcon(item.subject, item.title);
  const numStr = String(displayIndex).padStart(2, '0');
  const priceInr = Math.round(item.defaultPricePaise) / 100;
  const isActive = item.isActive !== false;

  const openCard = () => {
    if (closeTimerRef.current) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
    setExpanded(true);
  };

  const scheduleClose = () => {
    if (closeTimerRef.current) window.clearTimeout(closeTimerRef.current);
    closeTimerRef.current = window.setTimeout(() => {
      setExpanded(false);
      setShowMoveMenu(false);
    }, 150);
  };

  useEffect(() => {
    return () => {
      if (closeTimerRef.current) window.clearTimeout(closeTimerRef.current);
    };
  }, []);

  // Smart horizontal alignment so expanded card never clips outside the bookcase
  const popoverPositionClass =
    slotIndex <= 1
      ? 'left-0'
      : slotIndex >= Math.max(2, totalInPage - 2)
        ? 'right-0'
        : 'left-1/2 -translate-x-1/2';

  return (
    <div
      className={`relative shrink-0 ${expanded ? 'z-50' : 'z-10'}`}
      onMouseEnter={openCard}
      onMouseLeave={scheduleClose}
    >
      {/* RESTING BOOK SPINE — Clean hardcover spine with ZERO publish badges or buttons */}
      <button
        type="button"
        onClick={() => setExpanded((v) => !v)}
        onFocus={openCard}
        aria-expanded={expanded}
        aria-label={`${item.title} — hover or click to expand book options`}
        style={{ background: palette.bg }}
        className={`group relative flex h-[156px] w-[76px] sm:w-[82px] flex-col items-center justify-between overflow-hidden rounded-[6px] border border-[#E9C679]/70 px-1.5 py-2 text-center text-white shadow-[3px_6px_12px_rgba(0,0,0,0.55),inset_0_1px_1px_rgba(255,255,255,0.28)] transition-all duration-200 cursor-pointer focus:outline-none ${
          expanded ? '-translate-y-2 scale-[1.06] ring-2 ring-[#FDE047]' : 'hover:-translate-y-1.5'
        }`}
      >
        {/* 3D Cylindrical Book Spine Lighting */}
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[linear-gradient(90deg,rgba(0,0,0,0.34)_0%,rgba(255,255,255,0.16)_18%,rgba(255,255,255,0.03)_50%,rgba(0,0,0,0.18)_84%,rgba(0,0,0,0.42)_100%)]"
        />
        {/* Embossed Gold Horizontal Spine Bands (Top & Bottom) */}
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-[7px] h-[2px] bg-gradient-to-r from-[#8E6524] via-[#F9DF92] to-[#8E6524] opacity-85"
        />
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 bottom-[7px] h-[2px] bg-gradient-to-r from-[#8E6524] via-[#F9DF92] to-[#8E6524] opacity-85"
        />

        {/* Number Badge (01, 02, ...) */}
        <span className="relative z-10 mt-1 flex h-6 w-6 items-center justify-center rounded-full bg-[#FFFDF5] text-[10.5px] font-black text-[#1A120B] shadow-sm ring-1 ring-[#D4A64E]">
          {numStr}
        </span>

        {/* Crisp Book Title on Spine */}
        <span className="relative z-10 my-auto line-clamp-3 px-0.5 text-[10px] font-extrabold leading-[1.2] tracking-tight text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.85)]">
          {item.title}
        </span>

        {/* Bottom Subject Icon on Spine */}
        <span className="relative z-10 mb-1 flex h-7 w-7 items-center justify-center rounded-lg bg-black/20 text-[#FCE7B2] ring-1 ring-[#E9C679]/40">
          <SpineIcon className="h-4 w-4" />
        </span>
      </button>

      {/* EXPANDED BOOK CARD ON HOVER / CLICK — Shows Expanded Cover Image + Open, Edit, Publish, Move, Delete */}
      {expanded && (
        <div
          onMouseEnter={openCard}
          onMouseLeave={scheduleClose}
          className={`absolute bottom-0 ${popoverPositionClass} z-50 w-64 origin-bottom animate-[fadeIn_140ms_ease-out] overflow-hidden rounded-2xl border-2 border-[#E6BE6C] bg-[#FFFDF7] shadow-[0_22px_50px_rgba(12,6,2,0.72)]`}
        >
          {/* Expanded Book Cover Image */}
          <div className="relative h-40 w-full overflow-hidden bg-[#2C1507]">
            <BookCoverImage item={item} className="transition duration-300 hover:scale-105" />
            <div className="pointer-events-none absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-black/80 via-black/35 to-transparent" />
            <div className="absolute left-2.5 top-2.5 flex items-center gap-1.5">
              <span className="rounded-full bg-[#FFFDF5]/95 px-2 py-0.5 text-[10px] font-black text-[#3B1D08] shadow-xs">
                #{numStr}
              </span>
              <span
                className={`rounded-full px-2 py-0.5 text-[9.5px] font-black shadow-xs ${
                  isActive ? 'bg-emerald-600 text-white' : 'bg-amber-500 text-white'
                }`}
              >
                {isActive ? 'Published' : 'Draft'}
              </span>
            </div>
            <span className="absolute right-2.5 top-2.5 rounded-full bg-white/95 px-2 py-0.5 text-[10px] font-black text-[#101B3F] shadow-xs">
              {priceInr > 0 ? `₹${priceInr}` : 'FREE'}
            </span>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setExpanded(false);
                setShowMoveMenu(false);
              }}
              aria-label="Close book preview"
              className="absolute right-2 bottom-2 rounded-full bg-black/50 p-1 text-white hover:bg-black/75 cursor-pointer sm:hidden"
            >
              <X className="h-3 w-3" />
            </button>
            <div className="absolute inset-x-2.5 bottom-2 text-left text-white">
              <p className="line-clamp-1 text-xs font-black drop-shadow-xs">{item.title}</p>
              <p className="truncate text-[10px] font-semibold text-amber-100/95">
                {item.subject || 'General'}
                {item.pageCount ? ` · ${item.pageCount} pages` : ''}
              </p>
            </div>
          </div>

          {/* Creator Action Controls inside Expanded Card */}
          <div className="space-y-1.5 p-2.5">
            {/* 1. Open PDF (Primary) */}
            <button
              type="button"
              onClick={() => {
                setExpanded(false);
                onPreview(item);
              }}
              className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-[#7C3AED] to-[#5B21B6] px-3 py-2 text-xs font-extrabold text-white shadow-xs transition hover:brightness-110 cursor-pointer"
            >
              <BookOpen className="h-3.5 w-3.5" /> Open PDF
            </button>

            {/* 2. Edit PDF + 3. Publish / Unpublish */}
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={() => {
                  setExpanded(false);
                  onEdit(item);
                }}
                className="inline-flex items-center justify-center gap-1 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-extrabold text-slate-800 hover:border-[#7C3AED] hover:text-[#7C3AED] cursor-pointer"
              >
                <Edit3 className="h-3.5 w-3.5" /> Edit PDF
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => onTogglePublish(item)}
                className={`inline-flex items-center justify-center gap-1 rounded-xl border px-2.5 py-1.5 text-[11px] font-extrabold transition cursor-pointer disabled:opacity-50 ${
                  isActive
                    ? 'border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100'
                    : 'border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                }`}
              >
                {isActive ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                {isActive ? 'Unpublish' : 'Publish'}
              </button>
            </div>

            {/* 4. Move + 5. Delete */}
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                disabled={busy}
                onClick={() => setShowMoveMenu((v) => !v)}
                className={`inline-flex items-center justify-center gap-1 rounded-xl border px-2.5 py-1.5 text-[11px] font-extrabold transition cursor-pointer ${
                  showMoveMenu
                    ? 'border-indigo-500 bg-indigo-50 text-indigo-700'
                    : 'border-slate-200 bg-white text-slate-700 hover:border-indigo-400 hover:text-indigo-700'
                }`}
              >
                <FolderInput className="h-3.5 w-3.5" /> Move
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => {
                  setExpanded(false);
                  onDelete(item);
                }}
                className="inline-flex items-center justify-center gap-1 rounded-xl border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-[11px] font-extrabold text-rose-700 hover:bg-rose-100 cursor-pointer disabled:opacity-50"
              >
                <Trash2 className="h-3.5 w-3.5" /> Delete
              </button>
            </div>

            {/* Inline Move-to-Rack Picker */}
            {showMoveMenu && (
              <div className="mt-1 rounded-xl border border-indigo-200 bg-indigo-50/70 p-2">
                <p className="mb-1.5 text-[10px] font-black uppercase tracking-wider text-indigo-900">
                  Move to Rack / Collection
                </p>
                <div className="max-h-32 space-y-1 overflow-y-auto pr-0.5">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => {
                      onMoveToCollection?.(item, null);
                      setShowMoveMenu(false);
                      setExpanded(false);
                    }}
                    className={`flex w-full items-center justify-between rounded-lg px-2 py-1 text-left text-[11px] font-bold transition cursor-pointer ${
                      !item.collectionId
                        ? 'bg-indigo-600 text-white'
                        : 'bg-white text-slate-700 hover:bg-indigo-100'
                    }`}
                  >
                    <span className="truncate">General / Uncategorized</span>
                    {!item.collectionId && <Check className="h-3 w-3 shrink-0" />}
                  </button>
                  {collections.map((col) => {
                    const isCurrent = item.collectionId === col.id;
                    return (
                      <button
                        key={col.id}
                        type="button"
                        disabled={busy}
                        onClick={() => {
                          onMoveToCollection?.(item, col.id);
                          setShowMoveMenu(false);
                          setExpanded(false);
                        }}
                        className={`flex w-full items-center justify-between rounded-lg px-2 py-1 text-left text-[11px] font-bold transition cursor-pointer ${
                          isCurrent
                            ? 'bg-indigo-600 text-white'
                            : 'bg-white text-slate-700 hover:bg-indigo-100'
                        }`}
                      >
                        <span className="truncate">{col.name}</span>
                        {isCurrent && <Check className="h-3 w-3 shrink-0" />}
                      </button>
                    );
                  })}
                  {collections.length === 0 && (
                    <p className="px-1 py-1 text-[10px] text-slate-500">
                      Create a collection rack first to move books into it.
                    </p>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

/* ============================================================================
 * SINGLE WOODEN RACK ROW INSIDE THE MULTI-RACK DIGITAL LIBRARY BOOKCASE
 * ============================================================================ */
const BOOKS_PER_PAGE = 10;

const WoodenRackRow: React.FC<{
  rackIndex: number;
  rackTitle: string;
  rackSubtitle?: string;
  books: McqPdfMartItem[];
  collections: McqPdfCollection[];
  busy?: boolean;
  onPreview: (item: McqPdfMartItem) => void;
  onEdit: (item: McqPdfMartItem) => void;
  onTogglePublish: (item: McqPdfMartItem) => void;
  onMoveToCollection?: (item: McqPdfMartItem, collectionId: string | null) => void;
  onDelete: (item: McqPdfMartItem) => void;
  onUploadPdf?: () => void;
}> = ({
  rackIndex,
  rackTitle,
  rackSubtitle,
  books,
  collections,
  busy,
  onPreview,
  onEdit,
  onTogglePublish,
  onMoveToCollection,
  onDelete,
  onUploadPdf,
}) => {
  const [page, setPage] = useState(0);
  const totalPages = Math.max(1, Math.ceil(books.length / BOOKS_PER_PAGE));
  const safePage = Math.min(page, totalPages - 1);

  useEffect(() => {
    if (page > totalPages - 1) setPage(0);
  }, [page, totalPages]);

  const startIdx = safePage * BOOKS_PER_PAGE;
  const pageBooks = books.slice(startIdx, startIdx + BOOKS_PER_PAGE);
  const rangeLabel =
    books.length === 0
      ? '0 books'
      : `${startIdx + 1} – ${Math.min(startIdx + BOOKS_PER_PAGE, books.length)}`;

  const plaqueTheme = RACK_PLAQUE_PALETTE[rackIndex % RACK_PLAQUE_PALETTE.length];
  const PlaqueIcon = plaqueTheme.Icon;

  return (
    <div className="relative">
      {/* Recessed Dark Walnut Shelf Cavity with Warm Overhead Spotlights */}
      <div
        className="relative px-3 pt-4 pb-2.5 sm:px-4"
        style={{
          background:
            'radial-gradient(ellipse 18% 40% at 15% 0%, rgba(255,214,120,0.42), transparent 72%), radial-gradient(ellipse 18% 40% at 45% 0%, rgba(255,214,120,0.38), transparent 72%), radial-gradient(ellipse 18% 40% at 75% 0%, rgba(255,214,120,0.38), transparent 72%), linear-gradient(180deg, #3A1D0A 0%, #261206 55%, #1D0D04 100%)',
        }}
      >
        <div className="flex flex-col gap-3 xl:flex-row xl:items-center">
          {/* LEFT: Category Plaque (matches General Studies / Teaching Exams / Competitive Exams) */}
          <div
            style={{ background: plaqueTheme.bg }}
            className="flex shrink-0 items-center gap-2.5 rounded-2xl border-2 border-[#E6BD68] px-3.5 py-3 text-white shadow-[0_6px_16px_rgba(0,0,0,0.55),inset_0_1px_0_rgba(255,240,196,0.35)] xl:w-[172px] xl:min-h-[118px]"
          >
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-black/25 text-[#FDE68A] ring-1 ring-[#E6BD68]/50">
              <PlaqueIcon className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <h3 className="line-clamp-2 font-serif text-sm font-black leading-tight tracking-tight text-[#FFFDF5]">
                {rackTitle}
              </h3>
              <p className="mt-1 truncate text-[10px] font-bold text-[#F6D78B]">
                {rackSubtitle || `${books.length} ${books.length === 1 ? 'Book' : 'Books'}`}
              </p>
            </div>
          </div>

          {/* CENTER: Standing Vertical Hardcover Books (up to 10 per page) */}
          <div className="flex min-w-0 flex-1 items-end gap-1.5 overflow-x-auto pb-1 pt-2 xl:overflow-visible">
            {pageBooks.length === 0 ? (
              <div className="flex h-[156px] w-full items-center justify-center rounded-xl border border-dashed border-[#B67C3E]/50 bg-black/20 px-4 text-center">
                <div>
                  <p className="text-xs font-bold text-[#F5D99B]">No books in this rack yet</p>
                  {onUploadPdf && (
                    <button
                      type="button"
                      onClick={onUploadPdf}
                      className="mt-2 inline-flex items-center gap-1 rounded-lg bg-[#FDF2CE] px-3 py-1.5 text-[11px] font-extrabold text-[#3B1D08] hover:bg-amber-100 cursor-pointer"
                    >
                      <Plus className="h-3.5 w-3.5" /> Add Book
                    </button>
                  )}
                </div>
              </div>
            ) : (
              pageBooks.map((item, idx) => (
                <StandingBookSpine
                  key={item.id}
                  item={item}
                  displayIndex={startIdx + idx + 1}
                  slotIndex={idx}
                  totalInPage={pageBooks.length}
                  collections={collections}
                  busy={busy}
                  onPreview={onPreview}
                  onEdit={onEdit}
                  onTogglePublish={onTogglePublish}
                  onMoveToCollection={onMoveToCollection}
                  onDelete={onDelete}
                />
              ))
            )}
          </div>

          {/* RIGHT: Rack Pagination (< > + Range + Page Dots) */}
          <div className="flex shrink-0 items-center justify-end gap-2 xl:w-[92px] xl:flex-col xl:justify-center">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={safePage === 0}
                onClick={() => setPage((p) => Math.max(0, p - 1))}
                aria-label={`Previous books in ${rackTitle}`}
                className="flex h-8 w-8 items-center justify-center rounded-full border border-[#E6BD68]/70 bg-[#2C1407] text-[#FDE68A] shadow-sm transition hover:bg-[#4A250E] disabled:opacity-35 cursor-pointer"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <button
                type="button"
                disabled={safePage >= totalPages - 1}
                onClick={() => setPage((p) => Math.min(totalPages - 1, p + 1))}
                aria-label={`Next books in ${rackTitle}`}
                className="flex h-8 w-8 items-center justify-center rounded-full border border-[#FDE047] bg-[#FACC15] text-[#2C1407] shadow-sm transition hover:bg-[#FDE047] disabled:opacity-35 cursor-pointer"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
            <span className="text-[10.5px] font-extrabold text-[#F5DEB3]">{rangeLabel}</span>
            {totalPages > 1 && (
              <div className="flex items-center gap-1">
                {Array.from({ length: Math.min(5, totalPages) }).map((_, dotIdx) => (
                  <button
                    key={dotIdx}
                    type="button"
                    onClick={() => setPage(dotIdx)}
                    aria-label={`Page ${dotIdx + 1}`}
                    className={`h-1.5 w-1.5 rounded-full transition cursor-pointer ${
                      safePage === dotIdx ? 'bg-[#FACC15] scale-125' : 'bg-[#F5DEB3]/35'
                    }`}
                  />
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Realistic Wooden Shelf Plank */}
      <div
        aria-hidden="true"
        className="h-3.5 w-full border-y border-[#B97A3C]/80 shadow-[0_6px_14px_rgba(0,0,0,0.5)]"
        style={{
          background: 'linear-gradient(180deg, #D28F4A 0%, #A96426 48%, #733D12 100%)',
        }}
      />
    </div>
  );
};

/* ============================================================================
 * MAIN EXPORTED BOOKSHELF / GRID / LIST COMPONENT
 * ============================================================================ */
export const PdfMartBookshelf: React.FC<PdfMartBookshelfProps> = ({
  items,
  collections,
  viewMode,
  groupBy,
  busy,
  academyName,
  searchQuery,
  onSearchChange,
  onPreview,
  onEdit,
  onTogglePublish,
  onMoveToCollection,
  onShare,
  onReplacePdf,
  onAnalytics,
  onDelete,
  onCreateCollection,
  onUploadPdf,
  onManageCollections,
}) => {
  const collectionNameById = useMemo(() => {
    const map = new Map<string, string>();
    for (const c of collections) map.set(c.id, c.name);
    return map;
  }, [collections]);

  const groupedShelves = useMemo(() => {
    const map = new Map<string, McqPdfMartItem[]>();
    if (groupBy === 'collection') {
      // Preserve collection order even if a collection rack is currently empty
      for (const col of collections) {
        map.set(col.name, []);
      }
    }
    for (const item of items) {
      let key = 'General Studies';
      if (groupBy === 'collection') {
        key = (item.collectionId && collectionNameById.get(item.collectionId)) || item.batchName || 'General Library';
      } else if (groupBy === 'exam') {
        key = item.examCategory || item.subject || 'Competitive Exams';
      } else {
        key = item.subject || 'General';
      }
      const list = map.get(key) ?? [];
      list.push(item);
      map.set(key, list);
    }
    // If collection grouping had empty collections AND user filtered/searched to a subset, drop empty racks when searching
    const entries = Array.from(map.entries());
    if (searchQuery && searchQuery.trim()) {
      return entries.filter(([, arr]) => arr.length > 0);
    }
    return entries;
  }, [items, collections, groupBy, collectionNameById, searchQuery]);

  if (viewMode === 'bookshelf') {
    return (
      <div
        className="overflow-visible rounded-[26px] border-[7px] border-[#8B4F1E] shadow-[0_18px_42px_rgba(32,16,4,0.34)]"
        style={{
          background: 'linear-gradient(180deg, #9F5F27 0%, #6D3B14 14%, #4D270C 100%)',
        }}
      >
        {/* TOP WOODEN CORNICE WITH DIGITAL LIBRARY PLAQUE + SEARCH BAR */}
        <div
          className="relative flex flex-wrap items-center justify-between gap-3 border-b-[5px] border-[#61310F] px-4 py-3 sm:px-6"
          style={{
            background: 'linear-gradient(180deg, #C78440 0%, #9E5C23 48%, #774115 100%)',
          }}
        >
          {/* Carved Digital Library Shield Plaque */}
          <div className="flex items-center gap-3 rounded-2xl border-2 border-[#EBC574] bg-gradient-to-b from-[#4B230B] to-[#2B1204] px-4 py-2 text-[#FFFDF5] shadow-[0_6px_14px_rgba(0,0,0,0.45)]">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#FDF2CE] text-[#5C2A0B] shadow-inner">
              <BookOpen className="h-5 w-5" />
            </div>
            <div>
              <h2 className="font-serif text-lg font-black leading-none tracking-wide text-[#FFFDF5] sm:text-xl">
                Digital Library
              </h2>
              <p className="mt-1 inline-block rounded-full bg-[#FDF2CE] px-2.5 py-0.5 text-[10px] font-extrabold text-[#3B1D08]">
                {academyName ? `${academyName} · Study Collection` : 'General Studies & Competitive Preparation'}
              </p>
            </div>
          </div>

          {/* Search Pill inside Bookcase Header */}
          {onSearchChange && (
            <div className="relative min-w-[210px] flex-1 max-w-xs">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6B3E17]" />
              <input
                type="search"
                value={searchQuery ?? ''}
                onChange={(e) => onSearchChange(e.target.value)}
                placeholder="Search Books, Subject, or Category..."
                className="w-full rounded-full border-2 border-[#6A3812] bg-[#FFFDF5] py-2 pl-10 pr-4 text-xs font-bold text-[#2D1506] placeholder:text-[#8E6844] shadow-inner focus:border-[#FACC15] focus:outline-none"
              />
            </div>
          )}
        </div>

        {/* MULTI-RACK SHELVES */}
        <div>
          {groupedShelves.map(([shelfTitle, shelfBooks], idx) => (
            <WoodenRackRow
              key={shelfTitle}
              rackIndex={idx}
              rackTitle={shelfTitle}
              books={shelfBooks}
              collections={collections}
              busy={busy}
              onPreview={onPreview}
              onEdit={onEdit}
              onTogglePublish={onTogglePublish}
              onMoveToCollection={onMoveToCollection}
              onDelete={onDelete}
              onUploadPdf={onUploadPdf}
            />
          ))}
        </div>

        {/* BOTTOM WOODEN BASE WITH CREAM DASHED ACTION BAR (+ Add More Rack | Create New Category | Add Book | Manage Racks) */}
        <div
          className="px-4 py-3.5 sm:px-5"
          style={{
            background: 'linear-gradient(180deg, #5C2F0F 0%, #44210A 100%)',
          }}
        >
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border-2 border-dashed border-[#8E5B2A] bg-[#FDF2CE] px-4 py-2.5 shadow-inner">
            <button
              type="button"
              onClick={onCreateCollection}
              className="inline-flex items-center gap-2.5 text-left font-serif text-base font-black text-[#123D1B] transition hover:text-[#1D5E2A] cursor-pointer"
            >
              <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[#14532D] text-[#FFFDF5] shadow-xs">
                <Plus className="h-4 w-4" />
              </span>
              <span>Add More Rack</span>
            </button>

            <div className="flex flex-wrap items-center gap-2 sm:gap-3 text-xs font-extrabold text-[#3B1D08]">
              {onCreateCollection && (
                <button
                  type="button"
                  onClick={onCreateCollection}
                  className="inline-flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 transition hover:bg-[#F5E1A4] cursor-pointer"
                >
                  <FolderPlus className="h-4 w-4 text-[#7C4415]" /> Create New Category
                </button>
              )}
              {onUploadPdf && (
                <button
                  type="button"
                  onClick={onUploadPdf}
                  className="inline-flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 transition hover:bg-[#F5E1A4] cursor-pointer"
                >
                  <Upload className="h-4 w-4 text-[#7C4415]" /> Add Book
                </button>
              )}
              {onManageCollections && (
                <button
                  type="button"
                  onClick={onManageCollections}
                  className="inline-flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 transition hover:bg-[#F5E1A4] cursor-pointer"
                >
                  <Settings2 className="h-4 w-4 text-[#7C4415]" /> Manage Racks
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (viewMode === 'grid') {
    return (
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {items.map((item) => {
          const priceInr = Math.round(item.defaultPricePaise) / 100;
          const isActive = item.isActive !== false;
          return (
            <article
              key={item.id}
              className="flex flex-col overflow-hidden rounded-2xl border border-[#E5E7EB] bg-white shadow-2xs transition hover:shadow-md"
            >
              <button
                type="button"
                onClick={() => onPreview(item)}
                className="relative h-48 w-full overflow-hidden bg-slate-100 text-left cursor-pointer"
              >
                <BookCoverImage item={item} />
                <span
                  className={`absolute left-2.5 top-2.5 rounded-md px-2 py-0.5 text-[10px] font-black ${
                    isActive ? 'bg-[#059669] text-white' : 'bg-slate-800/85 text-white'
                  }`}
                >
                  {isActive ? 'Published' : 'Draft'}
                </span>
                <span className="absolute right-2.5 top-2.5 rounded-md bg-white/95 px-2 py-0.5 text-[11px] font-black text-[#101B3F] shadow-xs">
                  {priceInr > 0 ? `₹${priceInr}` : 'FREE'}
                </span>
              </button>

              <div className="flex flex-1 flex-col justify-between p-4">
                <div>
                  <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-bold text-slate-500">
                    <span className="rounded-md bg-purple-50 px-2 py-0.5 text-[#7C3AED]">{item.subject || 'General'}</span>
                    {item.pageCount ? <span>{item.pageCount} pages</span> : null}
                    {item.language ? <span>· {item.language}</span> : null}
                  </div>
                  <h4 className="mt-1.5 line-clamp-2 text-sm font-extrabold text-[#172033]">{item.title}</h4>
                  {item.authorName && <p className="mt-0.5 truncate text-[11px] text-slate-500">by {item.authorName}</p>}
                </div>

                <div className="mt-3 flex items-center gap-2 border-t border-[#E5E7EB] pt-3">
                  <button
                    type="button"
                    onClick={() => onPreview(item)}
                    className="flex-1 rounded-xl bg-[#7C3AED] py-2 text-xs font-bold text-white hover:bg-[#6D28D9] cursor-pointer"
                  >
                    Open PDF
                  </button>
                  <BookActionMenu
                    item={item}
                    busy={busy}
                    onPreview={() => onPreview(item)}
                    onEdit={() => onEdit(item)}
                    onTogglePublish={() => onTogglePublish(item)}
                    onShare={() => onShare(item)}
                    onReplacePdf={() => onReplacePdf(item)}
                    onAnalytics={() => onAnalytics(item)}
                    onDelete={() => onDelete(item)}
                  />
                </div>
              </div>
            </article>
          );
        })}
      </div>
    );
  }

  /* List View */
  return (
    <div className="overflow-x-auto rounded-2xl border border-[#E5E7EB] bg-white shadow-2xs">
      <table className="w-full min-w-[760px] text-left text-xs">
        <thead className="border-b border-[#E5E7EB] bg-[#F7F8FC] text-[10.5px] font-extrabold uppercase tracking-wider text-slate-500">
          <tr>
            <th className="px-4 py-3">Publication</th>
            <th className="px-4 py-3">Subject &amp; Exam</th>
            <th className="px-4 py-3">Pages / Size</th>
            <th className="px-4 py-3">Price</th>
            <th className="px-4 py-3">Status</th>
            <th className="px-4 py-3 text-right">Actions</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-[#E5E7EB]">
          {items.map((item) => {
            const priceInr = Math.round(item.defaultPricePaise) / 100;
            const isActive = item.isActive !== false;
            return (
              <tr key={item.id} className="hover:bg-[#F7F8FC]/70">
                <td className="px-4 py-3">
                  <div className="flex items-center gap-3">
                    <div className="h-12 w-9 shrink-0 overflow-hidden rounded-lg border border-[#E5E7EB]">
                      <BookCoverImage item={item} />
                    </div>
                    <div className="min-w-0">
                      <p className="truncate font-extrabold text-[#172033]">{item.title}</p>
                      <p className="truncate text-[11px] text-slate-500">
                        {item.authorName ? `by ${item.authorName}` : formatDateShort(item.createdAt)}
                      </p>
                    </div>
                  </div>
                </td>
                <td className="px-4 py-3">
                  <span className="inline-block rounded-full bg-purple-50 px-2.5 py-0.5 text-[10.5px] font-bold text-[#7C3AED]">
                    {item.subject || 'General'}
                  </span>
                  {item.examCategory && <p className="mt-0.5 text-[10.5px] text-slate-500">{item.examCategory}</p>}
                </td>
                <td className="px-4 py-3 text-[11px] text-slate-600">
                  <span className="inline-flex items-center gap-1 font-semibold">
                    <FileText className="h-3 w-3 text-slate-400" />
                    {item.pageCount ? `${item.pageCount} pages` : 'PDF'}
                  </span>
                  {item.compressedSizeBytes ? (
                    <p className="text-[10.5px] text-slate-400">{formatBytes(item.compressedSizeBytes)}</p>
                  ) : null}
                </td>
                <td className="px-4 py-3 font-extrabold text-[#101B3F]">
                  {priceInr > 0 ? `₹${priceInr}` : <span className="text-[#059669]">Free</span>}
                </td>
                <td className="px-4 py-3">
                  <span
                    className={`inline-flex rounded-full px-2.5 py-0.5 text-[10.5px] font-bold ${
                      isActive ? 'bg-emerald-50 text-[#059669]' : 'bg-slate-100 text-slate-600'
                    }`}
                  >
                    {isActive ? 'Published' : 'Draft'}
                  </span>
                </td>
                <td className="px-4 py-3 text-right">
                  <div className="inline-flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => onPreview(item)}
                      className="rounded-lg bg-[#7C3AED] px-2.5 py-1.5 text-[11px] font-bold text-white hover:bg-[#6D28D9] cursor-pointer"
                    >
                      Open PDF
                    </button>
                    <BookActionMenu
                      item={item}
                      busy={busy}
                      onPreview={() => onPreview(item)}
                      onEdit={() => onEdit(item)}
                      onTogglePublish={() => onTogglePublish(item)}
                      onShare={() => onShare(item)}
                      onReplacePdf={() => onReplacePdf(item)}
                      onAnalytics={() => onAnalytics(item)}
                      onDelete={() => onDelete(item)}
                    />
                  </div>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
};
