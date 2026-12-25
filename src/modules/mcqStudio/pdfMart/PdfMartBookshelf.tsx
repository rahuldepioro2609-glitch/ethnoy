import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  BarChart3,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Edit3,
  Eye,
  EyeOff,
  FileText,
  FileUp,
  MoreVertical,
  Share2,
  Trash2,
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
  onPreview: (item: McqPdfMartItem) => void;
  onEdit: (item: McqPdfMartItem) => void;
  onTogglePublish: (item: McqPdfMartItem) => void;
  onShare: (item: McqPdfMartItem) => void;
  onReplacePdf: (item: McqPdfMartItem) => void;
  onAnalytics: (item: McqPdfMartItem) => void;
  onDelete: (item: McqPdfMartItem) => void;
}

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
              <BookOpen className="h-3.5 w-3.5 text-[#7C3AED]" /> Preview Flipbook
            </button>
            <button
              type="button"
              role="menuitem"
              onClick={() => { setOpen(false); onEdit(); }}
              className="flex w-full items-center gap-2 px-3 py-2 text-left font-semibold text-[#172033] hover:bg-[#F7F8FC] cursor-pointer"
            >
              <Edit3 className="h-3.5 w-3.5 text-slate-500" /> Edit Details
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

/* Horizontal Scrollable Bookshelf Row */
const HorizontalShelfRow: React.FC<{
  shelfTitle: string;
  books: McqPdfMartItem[];
  busy?: boolean;
  onPreview: (item: McqPdfMartItem) => void;
  onEdit: (item: McqPdfMartItem) => void;
  onTogglePublish: (item: McqPdfMartItem) => void;
  onShare: (item: McqPdfMartItem) => void;
  onReplacePdf: (item: McqPdfMartItem) => void;
  onAnalytics: (item: McqPdfMartItem) => void;
  onDelete: (item: McqPdfMartItem) => void;
}> = ({ shelfTitle, books, busy, onPreview, onEdit, onTogglePublish, onShare, onReplacePdf, onAnalytics, onDelete }) => {
  const scrollRef = useRef<HTMLDivElement | null>(null);

  const scrollShelf = (dir: 'left' | 'right') => {
    const el = scrollRef.current;
    if (!el) return;
    el.scrollBy({ left: dir === 'left' ? -360 : 360, behavior: 'smooth' });
  };

  return (
    <section className="rounded-2xl border border-[#E5E7EB] bg-white p-4 shadow-2xs">
      <div className="mb-3 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <h3 className="truncate text-sm font-extrabold text-[#101B3F]">{shelfTitle}</h3>
          <span className="rounded-full bg-[#F7F8FC] border border-[#E5E7EB] px-2 py-0.5 text-[10px] font-bold text-slate-600">
            {books.length} {books.length === 1 ? 'book' : 'books'}
          </span>
        </div>
        {books.length > 3 && (
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => scrollShelf('left')}
              aria-label={`Scroll ${shelfTitle} left`}
              className="rounded-lg border border-[#E5E7EB] bg-white p-1.5 text-slate-600 hover:border-[#7C3AED] hover:text-[#7C3AED] cursor-pointer"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => scrollShelf('right')}
              aria-label={`Scroll ${shelfTitle} right`}
              className="rounded-lg border border-[#E5E7EB] bg-white p-1.5 text-slate-600 hover:border-[#7C3AED] hover:text-[#7C3AED] cursor-pointer"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        )}
      </div>

      {/* Shelf Container with Warm Recessed Bookcase Backdrop & 3D Book Hover Motion */}
      <div className="relative rounded-2xl border border-[#E5D7C4] bg-gradient-to-b from-[#FBF7F1] via-[#F4ECE0] to-[#EADBC6] p-3 shadow-inner">
        <div
          ref={scrollRef}
          className="flex gap-6 overflow-x-auto px-2 pt-3 pb-4 scroll-smooth"
          style={{ scrollbarWidth: 'thin', perspective: '1200px' }}
        >
          {books.map((item) => {
            const theme = getSubjectTheme(item.subject);
            const priceInr = Math.round(item.defaultPricePaise) / 100;
            const isActive = item.isActive !== false;

            return (
              <article key={item.id} className="group flex w-44 shrink-0 flex-col">
                {/* Upright 3D Hardcover Book with Smooth Pull-Out Motion */}
                <button
                  type="button"
                  onClick={() => onPreview(item)}
                  className="relative mx-auto h-56 w-40 text-left transition-all duration-300 ease-out group-hover:-translate-y-2.5 group-hover:scale-[1.04] group-hover:[transform:perspective(900px)_rotateY(-10deg)_translateY(-10px)] cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#7C3AED] rounded-r-xl"
                >
                  {/* 3D Left Spine */}
                  <div
                    aria-hidden="true"
                    style={{ backgroundColor: theme.spine }}
                    className="absolute inset-y-0 left-0 w-3 rounded-l-md shadow-[inset_-2px_0_4px_rgba(0,0,0,0.4)]"
                  />
                  {/* Stacked Paper Pages Edge */}
                  <div
                    aria-hidden="true"
                    className="absolute inset-y-1 -right-1.5 w-2 rounded-r-xs bg-[repeating-linear-gradient(90deg,#f8fafc_0px,#cbd5e1_1px,#e2e8f0_2px)] shadow-md"
                  />
                  {/* Cover Surface */}
                  <div className="relative ml-2.5 h-full overflow-hidden rounded-r-xl rounded-l-xs border border-slate-200/80 bg-white shadow-[0_12px_24px_rgba(16,27,63,0.22)]">
                    <BookCoverImage item={item} />
                    {/* Status & Price Overlay Pills */}
                    <div className="absolute left-2 top-2 flex flex-col gap-1">
                      <span
                        className={`w-fit rounded-md px-1.5 py-0.5 text-[9px] font-black shadow-xs ${
                          isActive ? 'bg-[#059669] text-white' : 'bg-slate-800/85 text-slate-100'
                        }`}
                      >
                        {isActive ? 'Published' : 'Draft'}
                      </span>
                    </div>
                    <span className="absolute right-2 top-2 rounded-md bg-white/95 px-2 py-0.5 text-[10px] font-black text-[#101B3F] shadow-xs">
                      {priceInr > 0 ? `₹${priceInr}` : 'FREE'}
                    </span>
                  </div>
                </button>

                {/* Book Metadata & Controls */}
                <div className="mt-3 flex flex-1 flex-col justify-between">
                  <div>
                    <h4 className="line-clamp-2 text-xs font-extrabold leading-snug text-[#172033]" title={item.title}>
                      {item.title}
                    </h4>
                    <p className="mt-0.5 truncate text-[10.5px] font-medium text-slate-500">
                      {item.subject || 'General'}
                      {item.pageCount ? ` · ${item.pageCount}p` : ''}
                    </p>
                  </div>

                  <div className="mt-2.5 flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => onPreview(item)}
                      className="flex-1 rounded-xl bg-[#7C3AED] px-2.5 py-1.5 text-[11px] font-bold text-white transition hover:bg-[#6D28D9] cursor-pointer"
                    >
                      Preview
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

        {/* Realistic Subtle Wooden/Architectural Shelf Plank */}
        <div
          aria-hidden="true"
          className="h-3 w-full rounded-lg bg-gradient-to-b from-[#D7C3AA] via-[#B89B78] to-[#8C6D4B] shadow-[0_6px_14px_rgba(16,27,63,0.14)]"
        />
      </div>
    </section>
  );
};

export const PdfMartBookshelf: React.FC<PdfMartBookshelfProps> = ({
  items,
  collections,
  viewMode,
  groupBy,
  busy,
  onPreview,
  onEdit,
  onTogglePublish,
  onShare,
  onReplacePdf,
  onAnalytics,
  onDelete,
}) => {
  const collectionNameById = useMemo(() => {
    const map = new Map<string, string>();
    for (const c of collections) map.set(c.id, c.name);
    return map;
  }, [collections]);

  const groupedShelves = useMemo(() => {
    const map = new Map<string, McqPdfMartItem[]>();
    for (const item of items) {
      let key = 'General Library';
      if (groupBy === 'collection') {
        key = (item.collectionId && collectionNameById.get(item.collectionId)) || item.batchName || 'Uncategorized Books';
      } else if (groupBy === 'exam') {
        key = item.examCategory || item.subject || 'General Exams';
      } else {
        key = item.subject || 'General';
      }
      const list = map.get(key) ?? [];
      list.push(item);
      map.set(key, list);
    }
    return Array.from(map.entries());
  }, [items, groupBy, collectionNameById]);

  if (viewMode === 'bookshelf') {
    return (
      <div className="space-y-5">
        {groupedShelves.map(([shelfTitle, shelfBooks]) => (
          <HorizontalShelfRow
            key={shelfTitle}
            shelfTitle={shelfTitle}
            books={shelfBooks}
            busy={busy}
            onPreview={onPreview}
            onEdit={onEdit}
            onTogglePublish={onTogglePublish}
            onShare={onShare}
            onReplacePdf={onReplacePdf}
            onAnalytics={onAnalytics}
            onDelete={onDelete}
          />
        ))}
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
                    Preview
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
                      Preview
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
