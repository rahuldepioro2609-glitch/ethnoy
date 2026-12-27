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
  Settings,
  Share2,
  Target,
  Trash2,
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
  activeCollectionId?: string;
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
  onEditCollection?: (col: McqPdfCollection) => void;
  onDeleteCollection?: (col: McqPdfCollection) => void;
  onUploadPdf?: (target?: { collectionId?: string; subject?: string }) => void;
  onManageCollections?: () => void;
}

/* Exact 10-color glossy jewel-tone hardcover book spine palette from Digital Library reference */
export const SPINE_PALETTE = [
  { bg: 'linear-gradient(180deg, #B91C36 0%, #8A0F23 50%, #580614 100%)', topGlow: '#F43F5E' },
  { bg: 'linear-gradient(180deg, #2558D4 0%, #173DA3 50%, #0C2366 100%)', topGlow: '#60A5FA' },
  { bg: 'linear-gradient(180deg, #1B873F 0%, #10602B 50%, #073B18 100%)', topGlow: '#4ADE80' },
  { bg: 'linear-gradient(180deg, #7C22CE 0%, #571499 50%, #340961 100%)', topGlow: '#C084FC' },
  { bg: 'linear-gradient(180deg, #C45A11 0%, #923F08 50%, #5C2403 100%)', topGlow: '#FB923C' },
  { bg: 'linear-gradient(180deg, #0E849E 0%, #095F73 50%, #053A47 100%)', topGlow: '#22D3EE' },
  { bg: 'linear-gradient(180deg, #B5175B 0%, #820E40 50%, #520627 100%)', topGlow: '#F472B6' },
  { bg: 'linear-gradient(180deg, #1D409E 0%, #132C70 50%, #091845 100%)', topGlow: '#818CF8' },
  { bg: 'linear-gradient(180deg, #12783C 0%, #0B5429 50%, #053318 100%)', topGlow: '#34D399' },
  { bg: 'linear-gradient(180deg, #1C3FA6 0%, #122B75 50%, #091747 100%)', topGlow: '#60A5FA' },
] as const;

/* Exact left Category Plaque themes (Crimson, Navy, Forest Green, Deep Purple) */
const RACK_PLAQUE_PALETTE = [
  { bg: 'linear-gradient(180deg, #73131E 0%, #4E0912 58%, #38050B 100%)', Icon: GraduationCap },
  { bg: 'linear-gradient(180deg, #132D61 0%, #0C1E45 58%, #07132E 100%)', Icon: GraduationCap },
  { bg: 'linear-gradient(180deg, #0E542D 0%, #08391E 58%, #042412 100%)', Icon: Target },
  { bg: 'linear-gradient(180deg, #351569 0%, #230C4A 58%, #150630 100%)', Icon: BookOpen },
  { bg: 'linear-gradient(180deg, #7A370A 0%, #522305 58%, #361502 100%)', Icon: Award },
] as const;

export const getBookSpineIcon = (subject?: string, title?: string): React.FC<{ className?: string }> => {
  const hay = `${subject || ''} ${title || ''}`.toLowerCase();
  if (/(history|polity|constitution|civics|upsc|ssc|psc|bpsc)/.test(hay)) return Landmark;
  if (/(geo|world|earth|env|evs)/.test(hay)) return Globe;
  if (/(math|quant|calc|algebra|geometry|arithmetic|aptitude)/.test(hay)) return Calculator;
  if (/(physics|atom|science|chem|bio)/.test(hay)) return hay.includes('chem') || hay.includes('bio') ? FlaskConical : Atom;
  if (/(current|news|affairs|gk|general knowledge)/.test(hay)) return Newspaper;
  if (/(computer|ict|tech|coding|it\b)/.test(hay)) return Laptop;
  if (/(child|pedagogy|psychology|teaching|tet|ctet|varg|reet|kvs)/.test(hay)) return Users;
  if (/(paper|model|practice|pyq|mock|test)/.test(hay)) return FileText;
  return BookOpen;
};

/* Decorative SVG: Left Hanging Potted Ivy Plant (top-left of bookcase) */
const LeftTrailingPlantSvg: React.FC = () => (
  <svg
    viewBox="0 0 110 120"
    className="pointer-events-none absolute -top-8 -left-4 z-30 h-24 w-24 select-none drop-shadow-[0_6px_8px_rgba(0,0,0,0.45)] sm:h-28 sm:w-28"
    aria-hidden="true"
  >
    {/* Terracotta Pot */}
    <path d="M24 38 L66 38 L60 56 L30 56 Z" fill="#8D4E25" stroke="#532B10" strokeWidth="2" />
    <rect x="20" y="33" width="50" height="7" rx="3" fill="#A96231" stroke="#532B10" strokeWidth="1.5" />
    {/* Bushy Top Leaves */}
    <ellipse cx="32" cy="26" rx="14" ry="8" transform="rotate(-24 32 26)" fill="#4D9A2A" />
    <ellipse cx="47" cy="20" rx="15" ry="9" transform="rotate(-6 47 20)" fill="#65B835" />
    <ellipse cx="62" cy="25" rx="14" ry="8" transform="rotate(20 62 25)" fill="#3C821E" />
    <ellipse cx="44" cy="29" rx="16" ry="8" fill="#77C941" />
    <ellipse cx="24" cy="32" rx="11" ry="6" transform="rotate(-40 24 32)" fill="#5AA930" />
    <ellipse cx="70" cy="31" rx="12" ry="6" transform="rotate(30 70 31)" fill="#4D9A2A" />
    {/* Trailing Ivy Vine Down Left Frame */}
    <path d="M26 38 C16 54, 15 74, 22 106" fill="none" stroke="#3B7A1E" strokeWidth="2.5" strokeLinecap="round" />
    <ellipse cx="15" cy="54" rx="8" ry="5" transform="rotate(-35 15 54)" fill="#6BC037" />
    <ellipse cx="26" cy="64" rx="8" ry="5" transform="rotate(28 26 64)" fill="#4D9A2A" />
    <ellipse cx="13" cy="75" rx="8" ry="4.5" transform="rotate(-30 13 75)" fill="#77C941" />
    <ellipse cx="24" cy="86" rx="7.5" ry="4.5" transform="rotate(24 24 86)" fill="#5AA930" />
    <ellipse cx="16" cy="98" rx="7" ry="4" transform="rotate(-20 16 98)" fill="#6BC037" />
    <ellipse cx="23" cy="108" rx="6" ry="3.5" transform="rotate(15 23 108)" fill="#4D9A2A" />
  </svg>
);

/* Decorative SVG: Right Stacked Books + White Potted Plant (top-right of bookcase) */
const RightBooksAndPlantSvg: React.FC = () => (
  <svg
    viewBox="0 0 140 62"
    className="pointer-events-none hidden h-14 w-32 shrink-0 select-none drop-shadow-[0_4px_6px_rgba(0,0,0,0.35)] lg:block"
    aria-hidden="true"
  >
    {/* Bottom Stacked Book */}
    <rect x="6" y="42" width="66" height="16" rx="3" fill="#2F5938" stroke="#1A3320" strokeWidth="1.5" />
    <rect x="10" y="45" width="54" height="10" rx="1.5" fill="#F5ECCE" />
    <line x1="12" y1="48" x2="62" y2="48" stroke="#D5C7A1" strokeWidth="1" />
    <line x1="12" y1="52" x2="62" y2="52" stroke="#D5C7A1" strokeWidth="1" />
    {/* Top Stacked Book */}
    <rect x="12" y="28" width="58" height="14" rx="3" fill="#9E6F2B" stroke="#5A3D12" strokeWidth="1.5" />
    <rect x="16" y="31" width="46" height="8" rx="1.5" fill="#FAF2D8" />
    {/* White Ceramic Pot */}
    <path d="M88 32 L126 32 L121 57 C120.5 59, 93.5 59, 93 57 Z" fill="#F8FAFC" stroke="#CBD5E1" strokeWidth="1.5" />
    {/* Green Plant Leaves */}
    <ellipse cx="95" cy="24" rx="13" ry="6" transform="rotate(-32 95 24)" fill="#4D9A2A" />
    <ellipse cx="107" cy="18" rx="12" ry="7" transform="rotate(-4 107 18)" fill="#6CC238" />
    <ellipse cx="119" cy="24" rx="13" ry="6" transform="rotate(30 119 24)" fill="#3F8820" />
    <ellipse cx="107" cy="26" rx="14" ry="6" fill="#7CD144" />
  </svg>
);

/* Decorative Golden Laurel Branch SVG for the Digital Library Plaque */
const LaurelSvg: React.FC<{ flip?: boolean }> = ({ flip = false }) => (
  <svg
    viewBox="0 0 36 52"
    className={`h-10 w-7 shrink-0 text-[#F2C96B] sm:h-11 sm:w-8 ${flip ? '-scale-x-100' : ''}`}
    aria-hidden="true"
  >
    <path d="M26 48 C14 38, 10 22, 16 6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
    <ellipse cx="11" cy="14" rx="5" ry="2.5" transform="rotate(-45 11 14)" fill="currentColor" />
    <ellipse cx="19" cy="14" rx="4.5" ry="2.3" transform="rotate(35 19 14)" fill="currentColor" />
    <ellipse cx="9" cy="23" rx="5.5" ry="2.6" transform="rotate(-40 9 23)" fill="currentColor" />
    <ellipse cx="18" cy="23" rx="4.8" ry="2.4" transform="rotate(32 18 23)" fill="currentColor" />
    <ellipse cx="11" cy="33" rx="5.5" ry="2.6" transform="rotate(-32 11 33)" fill="currentColor" />
    <ellipse cx="20" cy="33" rx="4.8" ry="2.4" transform="rotate(28 20 33)" fill="currentColor" />
    <ellipse cx="17" cy="42" rx="5.2" ry="2.5" transform="rotate(-20 17 42)" fill="currentColor" />
  </svg>
);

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
 * STANDING HARDCOVER BOOK SPINE (ZERO PUBLISH BADGE AT REST; EXPANDS ON HOVER)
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
  const containerRef = useRef<HTMLDivElement | null>(null);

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

  useEffect(() => {
    if (!expanded) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setExpanded(false);
        setShowMoveMenu(false);
      }
    };
    const onOutsidePointer = (e: MouseEvent | TouchEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setExpanded(false);
        setShowMoveMenu(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    document.addEventListener('mousedown', onOutsidePointer);
    document.addEventListener('touchstart', onOutsidePointer, { passive: true });
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('mousedown', onOutsidePointer);
      document.removeEventListener('touchstart', onOutsidePointer);
    };
  }, [expanded]);

  // Smart horizontal alignment so expanded card never clips outside the bookcase
  const popoverPositionClass =
    slotIndex <= 1
      ? 'left-0'
      : slotIndex >= Math.max(2, totalInPage - 2)
        ? 'right-0'
        : 'left-1/2 -translate-x-1/2';

  return (
    <div
      ref={containerRef}
      className={`relative min-w-[70px] flex-1 max-w-[92px] ${expanded ? 'z-50' : 'z-10'}`}
      onMouseEnter={openCard}
      onMouseLeave={scheduleClose}
    >
      {/* RESTING BOOK SPINE — Clean glossy hardcover spine with ZERO publish badges or buttons */}
      <button
        type="button"
        onClick={() => setExpanded((v) => !v)}
        onFocus={openCard}
        aria-expanded={expanded}
        aria-label={`${item.title} — hover or click to expand book options`}
        style={{ background: palette.bg }}
        className={`group relative flex h-[154px] w-full flex-col items-center justify-between overflow-hidden rounded-[6px] border border-[#000000]/45 px-1.5 py-2 text-center text-white shadow-[2px_6px_12px_rgba(0,0,0,0.62),inset_0_2px_2px_rgba(255,255,255,0.28)] transition-all duration-200 cursor-pointer focus:outline-none ${
          expanded ? '-translate-y-2 scale-[1.05] ring-2 ring-[#FDE047]' : 'hover:-translate-y-1.5'
        }`}
      >
        {/* 3D Cylindrical Spine Highlight & Shadow */}
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[linear-gradient(90deg,rgba(0,0,0,0.38)_0%,rgba(255,255,255,0.20)_16%,rgba(255,255,255,0.04)_48%,rgba(0,0,0,0.16)_84%,rgba(0,0,0,0.46)_100%)]"
        />
        {/* Glossy Top Edge Sheen */}
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-2 bg-gradient-to-b from-white/30 to-transparent"
        />
        {/* Double Embossed Gold Horizontal Spine Bands (Top) */}
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-[6px] h-[1.5px] bg-gradient-to-r from-[#875C1D] via-[#FCE192] to-[#875C1D] opacity-90"
        />
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-[10px] h-[1px] bg-gradient-to-r from-[#875C1D] via-[#FCE192] to-[#875C1D] opacity-65"
        />
        {/* Double Embossed Gold Horizontal Spine Bands (Bottom) */}
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 bottom-[10px] h-[1px] bg-gradient-to-r from-[#875C1D] via-[#FCE192] to-[#875C1D] opacity-65"
        />
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 bottom-[6px] h-[1.5px] bg-gradient-to-r from-[#875C1D] via-[#FCE192] to-[#875C1D] opacity-90"
        />

        {/* White Circular Number Badge (01, 02, ...) */}
        <span className="relative z-10 mt-1.5 flex h-[22px] w-[22px] items-center justify-center rounded-full bg-[#FFFFFF] text-[10px] font-black text-[#1B120B] shadow-[0_2px_4px_rgba(0,0,0,0.45)]">
          {numStr}
        </span>

        {/* Crisp Book Title on Spine */}
        <span className="relative z-10 my-auto line-clamp-3 px-0.5 text-[10px] font-extrabold leading-[1.18] tracking-tight text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.9)]">
          {item.title}
        </span>

        {/* Bottom Subject Icon on Spine */}
        <span className="relative z-10 mb-1.5 flex h-8 w-8 items-center justify-center text-[#FDE9B6] drop-shadow-[0_2px_3px_rgba(0,0,0,0.6)]">
          <SpineIcon className="h-6 w-6 stroke-[1.9]" />
        </span>
      </button>

      {/* EXPANDED BOOK CARD ON HOVER / CLICK — Expanded Cover Image + Open, Edit, Publish, Move, Delete */}
      {expanded && (
        <div
          onMouseEnter={openCard}
          onMouseLeave={scheduleClose}
          className={`absolute bottom-0 ${popoverPositionClass} z-50 w-64 origin-bottom animate-[fadeIn_140ms_ease-out] overflow-hidden rounded-2xl border-2 border-[#E6BE6C] bg-[#FFFDF7] shadow-[0_22px_50px_rgba(12,6,2,0.78)]`}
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
            {/* 1. Open PDF */}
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

interface ShelfRackEntry {
  key: string;
  title: string;
  subtitle?: string;
  collection?: McqPdfCollection;
  subject?: string;
  books: McqPdfMartItem[];
}

const WoodenRackRow: React.FC<{
  rackIndex: number;
  rackTitle: string;
  rackSubtitle?: string;
  rackCollection?: McqPdfCollection;
  rackSubject?: string;
  books: McqPdfMartItem[];
  collections: McqPdfCollection[];
  busy?: boolean;
  onPreview: (item: McqPdfMartItem) => void;
  onEdit: (item: McqPdfMartItem) => void;
  onTogglePublish: (item: McqPdfMartItem) => void;
  onMoveToCollection?: (item: McqPdfMartItem, collectionId: string | null) => void;
  onDelete: (item: McqPdfMartItem) => void;
  onUploadPdf?: (target?: { collectionId?: string; subject?: string }) => void;
  onEditCollection?: (col: McqPdfCollection) => void;
  onDeleteCollection?: (col: McqPdfCollection) => void;
}> = ({
  rackIndex,
  rackTitle,
  rackSubtitle,
  rackCollection,
  rackSubject,
  books,
  collections,
  busy,
  onPreview,
  onEdit,
  onTogglePublish,
  onMoveToCollection,
  onDelete,
  onUploadPdf,
  onEditCollection,
  onDeleteCollection,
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
      ? '0 – 0'
      : `${startIdx + 1} – ${Math.min(startIdx + BOOKS_PER_PAGE, books.length)}`;

  const plaqueTheme = RACK_PLAQUE_PALETTE[rackIndex % RACK_PLAQUE_PALETTE.length];
  const PlaqueIcon = plaqueTheme.Icon;

  const uploadTarget = {
    collectionId: rackCollection?.id,
    subject: rackSubject || rackCollection?.subject || (rackTitle !== 'General Books' && rackTitle !== 'General Studies' ? rackTitle : undefined),
  };

  return (
    <div className="relative">
      {/* Recessed Dark Walnut Shelf Cavity with 5 Glowing Overhead Spotlight Pucks */}
      <div
        className="relative px-3 pt-4 pb-2 sm:px-4"
        style={{
          background:
            'radial-gradient(ellipse 14% 44% at 10% 0%, rgba(255,220,125,0.52), transparent 72%), radial-gradient(ellipse 14% 44% at 30% 0%, rgba(255,220,125,0.48), transparent 72%), radial-gradient(ellipse 14% 44% at 50% 0%, rgba(255,220,125,0.48), transparent 72%), radial-gradient(ellipse 14% 44% at 70% 0%, rgba(255,220,125,0.48), transparent 72%), radial-gradient(ellipse 14% 44% at 90% 0%, rgba(255,220,125,0.52), transparent 72%), linear-gradient(180deg, #3C1D09 0%, #241005 58%, #1A0B03 100%)',
        }}
      >
        {/* Glowing Oval Recessed Spotlight Pucks Along Ceiling of Shelf */}
        <div aria-hidden="true" className="pointer-events-none absolute inset-x-10 top-0.5 flex justify-between">
          {[0, 1, 2, 3, 4].map((lamp) => (
            <span
              key={lamp}
              className="h-1.5 w-8 rounded-full bg-[#FFF7D6] shadow-[0_0_12px_3px_rgba(255,216,108,0.85)] opacity-90"
            />
          ))}
        </div>

        <div className="relative z-10 flex flex-col gap-3 xl:flex-row xl:items-center">
          {/* LEFT: Ornate Double-Gold Category Plaque with Quick Upload / Edit / Delete Rack Controls */}
          <div
            style={{ background: plaqueTheme.bg }}
            className="relative flex shrink-0 flex-col justify-between gap-2 rounded-[18px] border-[2.5px] border-[#E8BE63] px-3.5 py-3 text-white shadow-[0_8px_18px_rgba(0,0,0,0.62),inset_0_1px_1px_rgba(255,244,204,0.42)] xl:w-[178px] xl:min-h-[126px]"
          >
            {/* Subtle Inner Gold Frame Line */}
            <span
              aria-hidden="true"
              className="pointer-events-none absolute inset-[4px] rounded-[13px] border border-[#F5D98E]/35"
            />
            <div className="relative z-10 flex items-center gap-2.5">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center text-[#FFF3CE] drop-shadow-[0_2px_4px_rgba(0,0,0,0.5)]">
                <PlaqueIcon className="h-7 w-7 stroke-[1.8]" />
              </div>
              <div className="min-w-0 flex-1">
                <h3 className="line-clamp-2 font-serif text-[14.5px] font-black leading-[1.15] tracking-tight text-[#FFFFFF] drop-shadow-[0_1px_2px_rgba(0,0,0,0.8)]">
                  {rackTitle}
                </h3>
                <p className="mt-0.5 truncate text-[10px] font-bold text-[#F5DC9C]">
                  {rackSubtitle || `(${books.length} ${books.length === 1 ? 'book' : 'books'})`}
                </p>
              </div>
            </div>

            {/* Rack Quick Actions: Add PDF directly into this rack, Edit Rack, Delete Rack */}
            <div className="relative z-10 flex items-center gap-1 pt-1 border-t border-[#F5D98E]/20">
              {onUploadPdf && (
                <button
                  type="button"
                  onClick={() => onUploadPdf(uploadTarget)}
                  title={`Upload PDF into ${rackTitle}`}
                  className="inline-flex flex-1 items-center justify-center gap-1 rounded-lg bg-[#FDF2CE] px-2 py-1 text-[10px] font-black text-[#3B1D08] shadow-xs transition hover:bg-[#FDE68A] cursor-pointer"
                >
                  <Plus className="h-3 w-3 stroke-[2.8]" /> Add PDF
                </button>
              )}
              {rackCollection && onEditCollection && (
                <button
                  type="button"
                  onClick={() => onEditCollection(rackCollection)}
                  title={`Edit ${rackTitle} rack`}
                  aria-label={`Edit ${rackTitle} rack`}
                  className="rounded-lg border border-[#F5D98E]/40 bg-black/25 p-1 text-[#FFF3CE] transition hover:bg-black/45 cursor-pointer"
                >
                  <Edit3 className="h-3 w-3" />
                </button>
              )}
              {rackCollection && onDeleteCollection && (
                <button
                  type="button"
                  onClick={() => onDeleteCollection(rackCollection)}
                  title={`Delete ${rackTitle} rack`}
                  aria-label={`Delete ${rackTitle} rack`}
                  className="rounded-lg border border-rose-300/40 bg-rose-950/55 p-1 text-rose-200 transition hover:bg-rose-700 hover:text-white cursor-pointer"
                >
                  <Trash2 className="h-3 w-3" />
                </button>
              )}
            </div>
          </div>

          {/* CENTER: Flush Row of up to 10 Standing Vertical Hardcover Books */}
          <div className="flex min-w-0 flex-1 items-end gap-[5px] overflow-x-auto pb-0.5 pt-2 xl:overflow-visible">
            {pageBooks.length === 0 ? (
              <div className="flex h-[154px] w-full items-center justify-center rounded-xl border border-dashed border-[#C78A45]/60 bg-black/25 px-4 text-center">
                <div className="space-y-2">
                  <p className="text-xs font-bold text-[#F5D99B]">
                    No PDF files in <span className="text-white">{rackTitle}</span> yet
                  </p>
                  <div className="flex flex-wrap items-center justify-center gap-2">
                    {onUploadPdf && (
                      <button
                        type="button"
                        onClick={() => onUploadPdf(uploadTarget)}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-[#FDF2CE] px-3.5 py-1.5 text-[11px] font-black text-[#3B1D08] shadow-sm hover:bg-[#FDE68A] cursor-pointer"
                      >
                        <Plus className="h-3.5 w-3.5 stroke-[2.8]" /> Upload PDF Here
                      </button>
                    )}
                    {rackCollection && onDeleteCollection && (
                      <button
                        type="button"
                        onClick={() => onDeleteCollection(rackCollection)}
                        className="inline-flex items-center gap-1 rounded-lg border border-rose-400/50 bg-rose-950/60 px-3 py-1.5 text-[11px] font-bold text-rose-100 hover:bg-rose-800 cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" /> Delete Rack
                      </button>
                    )}
                  </div>
                </div>
              </div>
            ) : (
              <>
                {pageBooks.map((item, idx) => (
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
                ))}
                {onUploadPdf && pageBooks.length < BOOKS_PER_PAGE && (
                  <button
                    type="button"
                    onClick={() => onUploadPdf(uploadTarget)}
                    title={`Upload another PDF into ${rackTitle}`}
                    className="flex h-[154px] min-w-[64px] max-w-[84px] flex-1 flex-col items-center justify-center gap-1.5 rounded-[6px] border-2 border-dashed border-[#D8A15A]/55 bg-black/25 px-1.5 text-center text-[#F5D99B] transition hover:border-[#FDE047] hover:bg-black/40 hover:text-[#FFFDF5] cursor-pointer"
                  >
                    <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[#FDF2CE]/15 border border-[#F5D99B]/50">
                      <Plus className="h-4 w-4" />
                    </span>
                    <span className="text-[9.5px] font-extrabold leading-tight">Add PDF</span>
                  </button>
                )}
              </>
            )}
          </div>

          {/* RIGHT: Rack Pagination (< dark brown | > bright yellow + range + 5 dots) */}
          <div className="flex shrink-0 items-center justify-end gap-2 xl:w-[88px] xl:flex-col xl:justify-center">
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={safePage === 0}
                onClick={() => setPage((p) => Math.max(0, p - 1))}
                aria-label={`Previous books in ${rackTitle}`}
                className="flex h-8 w-8 items-center justify-center rounded-full border-2 border-[#E6BE6B] bg-[#301607] text-[#FFFDF5] shadow-[0_3px_8px_rgba(0,0,0,0.5)] transition hover:bg-[#4A250E] disabled:opacity-45 cursor-pointer"
              >
                <ChevronLeft className="h-4 w-4 stroke-[2.6]" />
              </button>
              <button
                type="button"
                disabled={safePage >= totalPages - 1}
                onClick={() => setPage((p) => Math.min(totalPages - 1, p + 1))}
                aria-label={`Next books in ${rackTitle}`}
                className="flex h-8 w-8 items-center justify-center rounded-full border-2 border-[#FFF3B0] bg-[#FACC15] text-[#2B1204] shadow-[0_3px_8px_rgba(0,0,0,0.5)] transition hover:bg-[#FDE047] disabled:opacity-45 cursor-pointer"
              >
                <ChevronRight className="h-4 w-4 stroke-[2.8]" />
              </button>
            </div>
            <span className="text-[11px] font-black tracking-wide text-[#FFF3D1] drop-shadow-xs">{rangeLabel}</span>
            <div className="flex items-center gap-1.5">
              {(() => {
                const windowStart = totalPages > 5 ? Math.max(0, Math.min(safePage - 2, totalPages - 5)) : 0;
                return Array.from({ length: 5 }).map((_, idx) => {
                  const targetPage = windowStart + idx;
                  const isClickable = targetPage < totalPages;
                  const isActiveDot = safePage === targetPage;
                  return (
                    <button
                      key={targetPage}
                      type="button"
                      disabled={!isClickable}
                      onClick={() => isClickable && setPage(targetPage)}
                      aria-label={`Page ${targetPage + 1}`}
                      className={`h-2 w-2 rounded-full transition ${
                        isActiveDot
                          ? 'bg-[#FACC15] scale-110 shadow-[0_0_6px_rgba(250,204,21,0.9)]'
                          : isClickable
                            ? 'bg-[#D9B684]/80 hover:bg-[#FFF3D1] cursor-pointer'
                            : 'bg-[#D9B684]/40 cursor-default'
                      }`}
                    />
                  );
                });
              })()}
            </div>
          </div>
        </div>
      </div>

      {/* Beveled Honey-Oak Horizontal Shelf Plank */}
      <div
        aria-hidden="true"
        className="h-3.5 w-full border-t border-[#F0B870]/85 border-b border-[#4E2409] shadow-[0_6px_14px_rgba(0,0,0,0.55)]"
        style={{
          background: 'linear-gradient(180deg, #E2A156 0%, #BD732D 45%, #8C4D18 82%, #63320C 100%)',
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
  activeCollectionId,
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
  onEditCollection,
  onDeleteCollection,
  onUploadPdf,
  onManageCollections,
}) => {
  const collectionById = useMemo(() => {
    const map = new Map<string, McqPdfCollection>();
    for (const c of collections) map.set(c.id, c);
    return map;
  }, [collections]);

  const groupedShelves = useMemo<ShelfRackEntry[]>(() => {
    // When a specific collection rack is selected in the sidebar/filter, always render that rack (even if 0 books)
    if (activeCollectionId && activeCollectionId !== 'ALL') {
      const activeCol = collectionById.get(activeCollectionId);
      if (activeCol) {
        return [
          {
            key: `col-${activeCol.id}`,
            title: activeCol.name,
            collection: activeCol,
            subject: activeCol.subject || activeCol.name,
            books: items,
          },
        ];
      }
    }

    const shelves = new Map<string, ShelfRackEntry>();

    if (groupBy === 'collection') {
      for (const col of collections) {
        shelves.set(`col-${col.id}`, {
          key: `col-${col.id}`,
          title: col.name,
          collection: col,
          subject: col.subject || col.name,
          books: [],
        });
      }
      for (const item of items) {
        const col = item.collectionId ? collectionById.get(item.collectionId) : undefined;
        if (col) {
          shelves.get(`col-${col.id}`)?.books.push(item);
        } else {
          const fallbackKey = 'general-books';
          const existing = shelves.get(fallbackKey);
          if (existing) {
            existing.books.push(item);
          } else {
            shelves.set(fallbackKey, {
              key: fallbackKey,
              title: 'General Books',
              subject: 'General',
              books: [item],
            });
          }
        }
      }
    } else if (groupBy === 'exam') {
      for (const item of items) {
        const title = item.examCategory || item.subject || 'Competitive Exams';
        const existing = shelves.get(title);
        if (existing) existing.books.push(item);
        else shelves.set(title, { key: title, title, subject: item.subject || title, books: [item] });
      }
    } else {
      for (const item of items) {
        const title = item.subject || 'General Books';
        const existing = shelves.get(title);
        if (existing) existing.books.push(item);
        else shelves.set(title, { key: title, title, subject: title, books: [item] });
      }
    }

    const entries = Array.from(shelves.values());
    if (searchQuery && searchQuery.trim()) {
      const q = searchQuery.trim().toLowerCase();
      return entries.filter((s) => s.books.length > 0 || s.title.toLowerCase().includes(q));
    }
    return entries;
  }, [items, collections, groupBy, activeCollectionId, collectionById, searchQuery]);

  if (viewMode === 'bookshelf') {
    return (
      <div className="relative pt-6">
        {/* TOP CROWN ROW OVERHANGING THE WOODEN CABINET (Plant + Ornate Digital Library Plaque + Search Bar + Stacked Books & Plant) */}
        <div className="relative z-20 mx-auto flex flex-wrap items-end justify-between gap-3 px-4 sm:px-8 -mb-3">
          {/* Left Spacer for Hanging Plant */}
          <div className="hidden w-12 sm:block" />

          {/* Center-Left Ornate Scalloped Digital Library Plaque with Laurel Wreaths */}
          <div className="relative flex items-center gap-2 rounded-[26px] border-[3px] border-[#EBC56E] bg-gradient-to-b from-[#4E230B] via-[#3A1906] to-[#260F03] px-4 py-2 text-[#FFFDF5] shadow-[0_10px_24px_rgba(0,0,0,0.52),inset_0_1px_1px_rgba(255,244,200,0.4)] sm:px-6">
            <LaurelSvg />
            <div className="text-center">
              <div className="flex items-center justify-center gap-2">
                <span className="flex h-7 w-8 items-center justify-center rounded-md bg-[#FDF2CE] text-[#5C2A0B] shadow-inner">
                  <BookOpen className="h-4 w-4 stroke-[2.3]" />
                </span>
                <h2 className="font-serif text-xl font-black leading-none tracking-wide text-[#FFFDF5] drop-shadow-[0_2px_3px_rgba(0,0,0,0.85)] sm:text-2xl">
                  Digital Library
                </h2>
              </div>
              <p className="mt-1.5 inline-block rounded-full bg-[#FDF0C8] px-3.5 py-0.5 text-[10.5px] font-black text-[#2E1505] shadow-inner sm:text-[11px]">
                {academyName ? `${academyName} · General Studies & Preparation` : 'General Studies & Competitive Preparation'}
              </p>
            </div>
            <LaurelSvg flip />
          </div>

          {/* Center-Right Dark-Rimmed Cream Search Pill */}
          {onSearchChange && (
            <div className="relative mb-2 min-w-[210px] flex-1 max-w-xs">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#4B230B]" />
              <input
                type="search"
                value={searchQuery ?? ''}
                onChange={(e) => onSearchChange(e.target.value)}
                placeholder="Search Books, Subject, or Category..."
                className="w-full rounded-full border-[3px] border-[#4B230B] bg-[#FFFDF7] py-2 pl-10 pr-4 text-xs font-bold text-[#2D1506] placeholder:text-[#7D5836] shadow-[0_5px_12px_rgba(0,0,0,0.35),0_0_0_1.5px_#E6BE6B] focus:border-[#FACC15] focus:outline-none"
              />
            </div>
          )}

          {/* Far-Right Stacked Books + White Potted Plant */}
          <RightBooksAndPlantSvg />
        </div>

        {/* MAIN HONEY-OAK WOODEN BOOKCASE CABINET */}
        <div className="relative overflow-visible rounded-[18px] shadow-[0_22px_48px_rgba(24,11,3,0.48)]">
          {/* Hanging Green Ivy Plant on Top-Left Corner */}
          <LeftTrailingPlantSvg />

          {/* Top Beveled Wooden Cornice Ledge */}
          <div
            aria-hidden="true"
            className="h-4 w-full rounded-t-[14px] border-t border-[#F4C484] border-b-2 border-[#59290A] shadow-[0_4px_10px_rgba(0,0,0,0.45)]"
            style={{
              background: 'linear-gradient(180deg, #E8AC62 0%, #C77E35 50%, #8F4F19 100%)',
            }}
          />

          {/* Cabinet Body with Thick Honey-Oak Vertical Side Pillars */}
          <div className="flex">
            {/* Left Wooden Pillar */}
            <div
              aria-hidden="true"
              className="w-3 shrink-0 border-r border-[#552709] sm:w-4"
              style={{
                background: 'linear-gradient(90deg, #6E3910 0%, #C9823A 28%, #E19E53 54%, #A55E20 82%, #5C2E0B 100%)',
              }}
            />

            {/* Interior Multi-Rack Shelves + Bottom Cream Action Shelf */}
            <div className="min-w-0 flex-1 bg-[#2A1306]">
              {groupedShelves.map((shelf, idx) => (
                <WoodenRackRow
                  key={shelf.key}
                  rackIndex={idx}
                  rackTitle={shelf.title}
                  rackSubtitle={shelf.subtitle}
                  rackCollection={shelf.collection}
                  rackSubject={shelf.subject}
                  books={shelf.books}
                  collections={collections}
                  busy={busy}
                  onPreview={onPreview}
                  onEdit={onEdit}
                  onTogglePublish={onTogglePublish}
                  onMoveToCollection={onMoveToCollection}
                  onDelete={onDelete}
                  onUploadPdf={onUploadPdf}
                  onEditCollection={onEditCollection}
                  onDeleteCollection={onDeleteCollection}
                />
              ))}

              {/* BOTTOM RACK: Cream Parchment Dashed Action Bar (Add More Rack | Create New Category | Add Book Rack | Manage Racks) */}
              <div
                className="px-3 py-3 sm:px-4"
                style={{
                  background: 'linear-gradient(180deg, #3C1E0B 0%, #2B1306 100%)',
                }}
              >
                <div className="rounded-[14px] border-2 border-[#B98548] bg-[#FCF2D4] p-1 shadow-[0_6px_14px_rgba(0,0,0,0.42)]">
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-[10px] border-2 border-dashed border-[#8E5B2A] px-4 py-2">
                    {/* Left Highlight CTA: = (+) Add More Rack = */}
                    <button
                      type="button"
                      onClick={onCreateCollection}
                      className="inline-flex items-center gap-2.5 text-left font-serif text-lg font-black text-[#11421C] transition hover:text-[#1B612B] cursor-pointer sm:text-xl"
                    >
                      <span aria-hidden="true" className="hidden text-[#D97724] sm:inline-flex flex-col gap-0.5">
                        <span className="h-[2.5px] w-3 -rotate-12 rounded-full bg-current" />
                        <span className="h-[2.5px] w-3.5 rounded-full bg-current" />
                        <span className="h-[2.5px] w-3 rotate-12 rounded-full bg-current" />
                      </span>
                      <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[#14532D] text-[#FFFDF5] shadow-xs">
                        <Plus className="h-4 w-4 stroke-[3]" />
                      </span>
                      <span>Add More Rack</span>
                      <span aria-hidden="true" className="hidden text-[#D97724] sm:inline-flex flex-col gap-0.5">
                        <span className="h-[2.5px] w-3 rotate-12 rounded-full bg-current" />
                        <span className="h-[2.5px] w-3.5 rounded-full bg-current" />
                        <span className="h-[2.5px] w-3 -rotate-12 rounded-full bg-current" />
                      </span>
                    </button>

                    {/* Right 3 Divided Utility Buttons */}
                    <div className="flex flex-wrap items-center divide-x divide-[#C9A26B] text-xs font-extrabold text-[#2B1506] sm:text-[13px]">
                      {onCreateCollection && (
                        <button
                          type="button"
                          onClick={onCreateCollection}
                          className="inline-flex items-center gap-1.5 px-3 py-1 transition hover:text-[#7C4415] cursor-pointer"
                        >
                          <FolderPlus className="h-4 w-4 text-[#3B1D08]" /> Create New Category
                        </button>
                      )}
                      {onUploadPdf && (
                        <button
                          type="button"
                          onClick={() => onUploadPdf(activeCollectionId && activeCollectionId !== 'ALL' ? { collectionId: activeCollectionId } : undefined)}
                          className="inline-flex items-center gap-1.5 px-3 py-1 transition hover:text-[#7C4415] cursor-pointer"
                        >
                          <LayoutGrid className="h-4 w-4 text-[#3B1D08]" /> Add Book Rack
                        </button>
                      )}
                      {onManageCollections && (
                        <button
                          type="button"
                          onClick={onManageCollections}
                          className="inline-flex items-center gap-1.5 px-3 py-1 transition hover:text-[#7C4415] cursor-pointer"
                        >
                          <Settings className="h-4 w-4 text-[#3B1D08]" /> Manage Racks
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Right Wooden Pillar */}
            <div
              aria-hidden="true"
              className="w-3 shrink-0 border-l border-[#552709] sm:w-4"
              style={{
                background: 'linear-gradient(90deg, #5C2E0B 0%, #A55E20 18%, #E19E53 46%, #C9823A 72%, #6E3910 100%)',
              }}
            />
          </div>

          {/* Bottom Solid Wooden Cabinet Base Plinth */}
          <div
            aria-hidden="true"
            className="h-4 w-full rounded-b-[14px] border-t border-[#F0B870]/85 border-b-2 border-[#4A2208]"
            style={{
              background: 'linear-gradient(180deg, #DF9D52 0%, #B36A27 52%, #753D12 100%)',
            }}
          />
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
