import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowUpDown,
  BarChart3,
  BookOpen,
  CheckCircle2,
  ChevronLeft,
  Download,
  Edit3,
  Eye,
  EyeOff,
  FileText,
  FileUp,
  Folder,
  FolderOpen,
  FolderPlus,
  HardDrive,
  ImagePlus,
  IndianRupee,
  LayoutGrid,
  Library,
  List,
  Lock,
  Plus,
  Printer,
  RefreshCw,
  Save,
  Search,
  Settings,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  Upload,
  Users,
  X,
} from 'lucide-react';
import { readImageFileAsDataUrl } from './mcqFormats';
import {
  MCQ_PLATFORM_COMMISSION_PERCENT,
  type McqPdfAnalyticsSummary,
  type McqPdfCollection,
  type McqPdfMartItem,
  type McqPdfPublicationAnalytics,
  type McqPdfPurchaseRecord,
  type McqPdfStorefrontSettings,
} from './types';
import { PdfFlipbookReader } from './pdfMart/PdfFlipbookReader';
import { getBookSpineIcon, PdfMartBookshelf, SPINE_PALETTE } from './pdfMart/PdfMartBookshelf';
import { PdfPublishWizard } from './pdfMart/PdfPublishWizard';
import { PdfMartStorefront } from './pdfMart/PdfMartStorefront';
import {
  computeCreatorPayoutInr,
  COPY_PROTECTION_HONEST_NOTE,
  EXAM_CATEGORIES,
  formatBytes,
  formatDateShort,
  formatInrFromPaise,
  loadSavedViewMode,
  PDF_MART_MAX_UPLOAD_BYTES,
  PDF_MART_MAX_UPLOAD_MB,
  PUBLICATION_LANGUAGES,
  saveViewMode,
  toAbsoluteUrl,
  type PdfMartViewMode,
} from './pdfMart/pdfMartUtils';

export {
  PdfMartStorefront as PdfMartStudentStorefront,
  type PdfMartStudentStorefrontProps,
} from './pdfMart/PdfMartStorefront';

export interface PdfMartExtraPayload {
  authorName?: string;
  coverImageUrl?: string;
  batchName?: string;
  isActive?: boolean;
}

export interface PdfMartTeacherWorkspaceProps {
  items: McqPdfMartItem[];
  academyName?: string;
  academyLogoUrl?: string;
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

type WorkspaceTab = 'library' | 'collections' | 'published' | 'drafts' | 'analytics' | 'settings';

const DEFAULT_SETTINGS: McqPdfStorefrontSettings = {
  headline: 'Digital Study Library',
  subheadline: 'Browse interactive PDF books, notes, and exam guides.',
  featuredPdfId: null,
  accentColor: '#7C3AED',
  showFreeShelf: true,
  showPopularShelf: true,
  defaultPreviewPages: 3,
};

export const PdfMartTeacherWorkspace: React.FC<PdfMartTeacherWorkspaceProps> = ({
  items,
  academyName,
  academyLogoUrl,
  academyBannerUrl,
  martBusy,
  onDeleteItem,
  onNotify,
}) => {
  // Local mirror of items so wizard publish / V2 PATCH / replace-PDF reflect immediately
  const [localItems, setLocalItems] = useState<McqPdfMartItem[]>(items);
  useEffect(() => {
    setLocalItems(items);
  }, [items]);

  const [activeTab, setActiveTab] = useState<WorkspaceTab>('library');
  const [viewMode, setViewMode] = useState<PdfMartViewMode>(() => loadSavedViewMode());
  const [groupBy, setGroupBy] = useState<'subject' | 'collection' | 'exam'>('collection');
  const [searchQuery, setSearchQuery] = useState('');
  const [subjectFilter, setSubjectFilter] = useState('ALL');
  const [collectionFilter, setCollectionFilter] = useState('ALL');
  const [priceFilter, setPriceFilter] = useState<'all' | 'free' | 'paid'>('all');
  const [sortBy, setSortBy] = useState<'newest' | 'price-asc' | 'price-desc' | 'title'>('newest');

  // Preview storefront mode
  const [previewStorefront, setPreviewStorefront] = useState(false);

  // Remote V2 data states
  const [loadingV2, setLoadingV2] = useState(true);
  const [networkError, setNetworkError] = useState('');
  const [collections, setCollections] = useState<McqPdfCollection[]>([]);
  const [analyticsSummary, setAnalyticsSummary] = useState<McqPdfAnalyticsSummary | null>(null);
  const [publicationAnalytics, setPublicationAnalytics] = useState<McqPdfPublicationAnalytics[]>([]);
  const [recentPurchases, setRecentPurchases] = useState<McqPdfPurchaseRecord[]>([]);
  const [highlightedAnalyticsId, setHighlightedAnalyticsId] = useState<string | null>(null);

  const [storefrontSettings, setStorefrontSettings] = useState<McqPdfStorefrontSettings>(DEFAULT_SETTINGS);
  const [savingSettings, setSavingSettings] = useState(false);

  // Modals
  const [wizardOpen, setWizardOpen] = useState(false);
  const [wizardDefaults, setWizardDefaults] = useState<{ collectionId?: string; subject?: string }>({});

  const openUploadWizard = useCallback(
    (target?: { collectionId?: string; subject?: string }) => {
      const targetColId =
        target?.collectionId ?? (collectionFilter !== 'ALL' ? collectionFilter : undefined);
      const targetCol = targetColId ? collections.find((c) => c.id === targetColId) : undefined;
      const targetSubj =
        target?.subject ??
        targetCol?.subject ??
        (subjectFilter !== 'ALL' ? subjectFilter : undefined);
      setWizardDefaults({
        collectionId: targetColId,
        subject: targetSubj,
      });
      setWizardOpen(true);
    },
    [collectionFilter, collections, subjectFilter],
  );
  const [previewItem, setPreviewItem] = useState<McqPdfMartItem | null>(null);
  const [actionBusy, setActionBusy] = useState(false);

  // Collection modal
  const [collectionModalOpen, setCollectionModalOpen] = useState(false);
  const [editingCollection, setEditingCollection] = useState<McqPdfCollection | null>(null);
  const [colName, setColName] = useState('');
  const [colDesc, setColDesc] = useState('');
  const [colSubject, setColSubject] = useState('');
  const [colExam, setColExam] = useState('');
  const [colPublished, setColPublished] = useState(true);
  const [colSaving, setColSaving] = useState(false);

  // Edit publication modal (full V2 fields)
  const [editingItem, setEditingItem] = useState<McqPdfMartItem | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editAuthor, setEditAuthor] = useState('');
  const [editSubject, setEditSubject] = useState('');
  const [editExam, setEditExam] = useState('');
  const [editLanguage, setEditLanguage] = useState('English');
  const [editTags, setEditTags] = useState('');
  const [editCollectionId, setEditCollectionId] = useState('');
  const [editCoverUrl, setEditCoverUrl] = useState('');
  const [editDesc, setEditDesc] = useState('');
  const [editPriceInr, setEditPriceInr] = useState('0');
  const [editPreviewPages, setEditPreviewPages] = useState('3');
  const [editAllowDownload, setEditAllowDownload] = useState(false);
  const [editAllowPrint, setEditAllowPrint] = useState(false);
  const [editVisibility, setEditVisibility] = useState<'public' | 'unlisted' | 'students_only'>('public');
  const [editStudentAccess, setEditStudentAccess] = useState<'all' | 'enrolled' | 'purchasers'>('all');
  const [editActive, setEditActive] = useState(true);

  // Replace PDF modal
  const [replaceTarget, setReplaceTarget] = useState<McqPdfMartItem | null>(null);
  const [replaceFile, setReplaceFile] = useState<File | null>(null);
  const [replacePct, setReplacePct] = useState(0);
  const [replaceBusy, setReplaceBusy] = useState(false);
  const [replaceErr, setReplaceErr] = useState('');
  const replaceXhrRef = useRef<XMLHttpRequest | null>(null);

  const handleSetViewMode = (mode: PdfMartViewMode) => {
    setViewMode(mode);
    saveViewMode(mode);
  };

  const fetchV2Data = useCallback(async () => {
    setLoadingV2(true);
    setNetworkError('');
    try {
      const [colRes, anaRes, setRes] = await Promise.all([
        fetch('/api/mcq-studio/pdf-mart/collections', { credentials: 'include' }),
        fetch('/api/mcq-studio/pdf-mart/analytics', { credentials: 'include' }),
        fetch('/api/mcq-studio/pdf-mart/storefront-settings', { credentials: 'include' }),
      ]);

      if (!colRes.ok && !anaRes.ok) {
        if (colRes.status === 401 || anaRes.status === 401) {
          setNetworkError('Session expired or unauthorized. Please sign in to manage PDF Mart.');
        } else {
          setNetworkError('Unable to load PDF Mart analytics and collections right now.');
        }
        return;
      }

      if (colRes.ok) {
        const d = (await colRes.json()) as { collections?: McqPdfCollection[] };
        setCollections(d.collections ?? []);
      }
      if (anaRes.ok) {
        const d = (await anaRes.json()) as {
          summary?: McqPdfAnalyticsSummary;
          publications?: McqPdfPublicationAnalytics[];
          recentPurchases?: McqPdfPurchaseRecord[];
        };
        if (d.summary) setAnalyticsSummary(d.summary);
        setPublicationAnalytics(d.publications ?? []);
        setRecentPurchases(d.recentPurchases ?? []);
      }
      if (setRes.ok) {
        const d = (await setRes.json()) as { settings?: Partial<McqPdfStorefrontSettings> };
        if (d.settings) {
          setStorefrontSettings({ ...DEFAULT_SETTINGS, ...d.settings });
        }
      }
    } catch {
      setNetworkError('Network error while connecting to PDF Mart services. Check your connection and retry.');
    } finally {
      setLoadingV2(false);
    }
  }, []);

  useEffect(() => {
    void fetchV2Data();
  }, [fetchV2Data]);

  // Real-data KPI computation (merges live analytics with localItems fallback while loading)
  const kpis = useMemo(() => {
    const totalPublications = analyticsSummary?.totalPublications ?? localItems.length;
    const publishedCount =
      analyticsSummary?.publishedCount ?? localItems.filter((i) => i.isActive !== false).length;
    const draftCount = analyticsSummary?.draftCount ?? totalPublications - publishedCount;
    const freeCount =
      analyticsSummary?.freeCount ?? localItems.filter((i) => i.defaultPricePaise <= 0).length;
    const paidCount =
      analyticsSummary?.paidCount ?? localItems.filter((i) => i.defaultPricePaise > 0).length;
    const totalReaders = analyticsSummary?.totalReaders ?? 0;
    const totalCreatorEarningsPaise = analyticsSummary?.totalCreatorEarningsPaise ?? 0;
    const storageUsedBytes =
      analyticsSummary?.storageUsedBytes ??
      localItems.reduce((sum, i) => sum + Number(i.compressedSizeBytes ?? 0), 0);
    const storageSavedBytes = analyticsSummary?.storageSavedBytes ?? 0;

    return {
      totalPublications,
      publishedCount,
      draftCount,
      freeCount,
      paidCount,
      totalReaders,
      totalCreatorEarningsPaise,
      storageUsedBytes,
      storageSavedBytes,
    };
  }, [analyticsSummary, localItems]);

  const subjects = useMemo(
    () => Array.from(new Set(localItems.map((i) => i.subject || 'General').filter(Boolean))),
    [localItems],
  );

  // Filtered library list depending on active tab
  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = localItems.filter((it) => {
      if (activeTab === 'published' && it.isActive === false) return false;
      if (activeTab === 'drafts' && it.isActive !== false) return false;
      if (subjectFilter !== 'ALL' && (it.subject || 'General') !== subjectFilter) return false;
      if (collectionFilter !== 'ALL' && (it.collectionId || '') !== collectionFilter) return false;
      if (priceFilter === 'free' && it.defaultPricePaise > 0) return false;
      if (priceFilter === 'paid' && it.defaultPricePaise <= 0) return false;
      if (!q) return true;
      return (
        it.title.toLowerCase().includes(q) ||
        (it.authorName || '').toLowerCase().includes(q) ||
        (it.subject || '').toLowerCase().includes(q) ||
        (it.examCategory || '').toLowerCase().includes(q) ||
        (it.description || '').toLowerCase().includes(q)
      );
    });

    const sorted = [...list];
    if (sortBy === 'price-asc') sorted.sort((a, b) => a.defaultPricePaise - b.defaultPricePaise);
    else if (sortBy === 'price-desc') sorted.sort((a, b) => b.defaultPricePaise - a.defaultPricePaise);
    else if (sortBy === 'title') sorted.sort((a, b) => a.title.localeCompare(b.title));
    else sorted.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    return sorted;
  }, [localItems, activeTab, subjectFilter, collectionFilter, priceFilter, searchQuery, sortBy]);

  // Direct V2 PATCH helper
  const patchPublication = async (itemId: string, body: Record<string, unknown>): Promise<McqPdfMartItem | null> => {
    setActionBusy(true);
    try {
      const res = await fetch(`/api/mcq-studio/pdf-mart/${encodeURIComponent(itemId)}`, {
        method: 'PATCH',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const data = (await res.json()) as { item?: McqPdfMartItem; error?: string };
      if (!res.ok || !data.item) {
        onNotify('err', data.error || 'Could not update publication.');
        return null;
      }
      setLocalItems((prev) => prev.map((it) => (it.id === itemId ? data.item! : it)));
      void fetchV2Data();
      return data.item;
    } catch {
      onNotify('err', 'Network error while updating publication.');
      return null;
    } finally {
      setActionBusy(false);
    }
  };

  const handleTogglePublish = async (item: McqPdfMartItem) => {
    const nextActive = item.isActive === false;
    const updated = await patchPublication(item.id, { isActive: nextActive });
    if (updated) {
      onNotify('ok', nextActive ? `"${item.title}" is now published live.` : `"${item.title}" moved to Drafts.`);
    }
  };

  const handleMoveToCollection = async (item: McqPdfMartItem, targetCollectionId: string | null) => {
    const updated = await patchPublication(item.id, { collectionId: targetCollectionId });
    if (updated) {
      const targetName = targetCollectionId
        ? collections.find((c) => c.id === targetCollectionId)?.name || 'selected rack'
        : 'General Library';
      onNotify('ok', `Moved "${item.title}" to ${targetName}.`);
      void fetchV2Data();
    }
  };

  const handleShareItem = async (item: McqPdfMartItem) => {
    const url = toAbsoluteUrl(item.fileUrl);
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(url);
      }
      onNotify('ok', `Copied publication link for "${item.title}".`);
    } catch {
      onNotify('err', 'Could not copy link to clipboard.');
    }
  };

  const handleDelete = async (item: McqPdfMartItem) => {
    if (!window.confirm(`Delete "${item.title}" from your PDF Mart library? This cannot be undone.`)) return;
    await onDeleteItem(item.id);
    setLocalItems((prev) => prev.filter((it) => it.id !== item.id));
    void fetchV2Data();
  };

  const openEditModal = (item: McqPdfMartItem) => {
    setEditingItem(item);
    setEditTitle(item.title);
    setEditAuthor(item.authorName || '');
    setEditSubject(item.subject || 'General');
    setEditExam(item.examCategory || '');
    setEditLanguage(item.language || 'English');
    setEditTags((item.tags ?? []).join(', '));
    setEditCollectionId(item.collectionId || '');
    setEditCoverUrl(item.coverImageUrl || '');
    setEditDesc(item.description || '');
    setEditPriceInr(String(Math.round(item.defaultPricePaise) / 100));
    setEditPreviewPages(String(item.previewPageLimit ?? 3));
    setEditAllowDownload(Boolean(item.allowDownload));
    setEditAllowPrint(Boolean(item.allowPrint ?? item.isPrintable));
    const vis = item.visibility;
    setEditVisibility(vis === 'unlisted' || vis === 'students_only' ? vis : 'public');
    const acc = item.studentAccess;
    setEditStudentAccess(acc === 'enrolled' || acc === 'purchasers' ? acc : 'all');
    setEditActive(item.isActive !== false);
  };

  const handleSaveEdit = async () => {
    if (!editingItem) return;
    if (!editTitle.trim()) {
      onNotify('err', 'Publication title is required.');
      return;
    }
    const tags = editTags
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean)
      .slice(0, 15);
    const updated = await patchPublication(editingItem.id, {
      title: editTitle.trim(),
      authorName: editAuthor.trim(),
      subject: editSubject.trim() || 'General',
      examCategory: editExam.trim(),
      language: editLanguage,
      tags,
      collectionId: editCollectionId || null,
      coverImageUrl: editCoverUrl,
      description: editDesc.trim(),
      priceInr: Math.max(0, Number(editPriceInr) || 0),
      previewPageLimit: Math.max(0, Math.min(50, Number(editPreviewPages) || 3)),
      allowDownload: false,
      allowPrint: editAllowPrint,
      isPrintable: editAllowPrint,
      visibility: editVisibility,
      studentAccess: editStudentAccess,
      isActive: editActive,
    });
    if (updated) {
      onNotify('ok', `Saved changes to "${updated.title}".`);
      setEditingItem(null);
    }
  };

  // Replace PDF binary handler
  const handleReplacePdfUpload = async () => {
    if (!replaceTarget || !replaceFile) return;
    setReplaceBusy(true);
    setReplaceErr('');
    setReplacePct(5);
    try {
      const updated = await new Promise<McqPdfMartItem>((resolve, reject) => {
        const xhr = new XMLHttpRequest();
        replaceXhrRef.current = xhr;
        xhr.open('POST', `/api/mcq-studio/pdf-mart/${encodeURIComponent(replaceTarget.id)}/replace-file`, true);
        xhr.withCredentials = true;
        xhr.setRequestHeader('Content-Type', 'application/pdf');
        xhr.upload.onprogress = (ev) => {
          if (ev.lengthComputable && ev.total > 0) {
            setReplacePct(Math.min(94, Math.round((ev.loaded / ev.total) * 94)));
          }
        };
        xhr.onload = () => {
          replaceXhrRef.current = null;
          if (xhr.status >= 200 && xhr.status < 300) {
            try {
              const parsed = JSON.parse(xhr.responseText) as {
                item?: McqPdfMartItem;
                replaced?: boolean;
                fileUrl?: string;
                originalSizeBytes?: number;
                compressedSizeBytes?: number;
                compressionRatioPercent?: number;
                pageCount?: number;
              };
              if (parsed.item) {
                resolve(parsed.item);
              } else if (parsed.replaced) {
                resolve({
                  ...replaceTarget,
                  fileUrl: parsed.fileUrl ?? replaceTarget.fileUrl,
                  originalSizeBytes: parsed.originalSizeBytes ?? replaceTarget.originalSizeBytes,
                  compressedSizeBytes: parsed.compressedSizeBytes ?? replaceTarget.compressedSizeBytes,
                  compressionRatioPercent: parsed.compressionRatioPercent ?? replaceTarget.compressionRatioPercent,
                  pageCount: parsed.pageCount ?? replaceTarget.pageCount,
                  updatedAt: new Date().toISOString(),
                });
              } else {
                reject(new Error('Invalid server response.'));
              }
            } catch {
              reject(new Error('Invalid server response.'));
            }
          } else {
            let msg = 'Could not replace PDF file.';
            try {
              const parsed = JSON.parse(xhr.responseText);
              if (parsed?.error) msg = parsed.error;
            } catch {
              // ignore
            }
            reject(new Error(msg));
          }
        };
        xhr.onerror = () => {
          replaceXhrRef.current = null;
          reject(new Error('Network error while uploading replacement PDF.'));
        };
        xhr.onabort = () => {
          replaceXhrRef.current = null;
          reject(new Error('Upload cancelled.'));
        };
        xhr.send(replaceFile);
      });

      setReplacePct(100);
      setLocalItems((prev) => prev.map((it) => (it.id === updated.id ? updated : it)));
      onNotify('ok', `Replaced PDF for "${updated.title}" and regenerated Page-1 cover.`);
      setReplaceTarget(null);
      setReplaceFile(null);
      void fetchV2Data();
    } catch (err: unknown) {
      setReplaceErr(err instanceof Error ? err.message : 'Replacement failed.');
    } finally {
      setReplaceBusy(false);
    }
  };

  // Collections CRUD
  const openCollectionModal = (col?: McqPdfCollection) => {
    if (col) {
      setEditingCollection(col);
      setColName(col.name);
      setColDesc(col.description || '');
      setColSubject(col.subject || '');
      setColExam(col.examCategory || '');
      setColPublished(col.isPublished !== false);
    } else {
      setEditingCollection(null);
      setColName('');
      setColDesc('');
      setColSubject('');
      setColExam('');
      setColPublished(true);
    }
    setCollectionModalOpen(true);
  };

  const handleSaveCollection = async () => {
    if (colName.trim().length < 2) {
      onNotify('err', 'Collection name must be at least 2 characters.');
      return;
    }
    setColSaving(true);
    try {
      const url = editingCollection
        ? `/api/mcq-studio/pdf-mart/collections/${encodeURIComponent(editingCollection.id)}`
        : '/api/mcq-studio/pdf-mart/collections';
      const method = editingCollection ? 'PATCH' : 'POST';
      const res = await fetch(url, {
        method,
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: colName.trim(),
          description: colDesc.trim(),
          subject: colSubject.trim(),
          examCategory: colExam.trim(),
          isPublished: colPublished,
        }),
      });
      const data = (await res.json()) as { collection?: McqPdfCollection; error?: string };
      if (!res.ok) {
        onNotify('err', data.error || 'Could not save collection.');
        return;
      }
      onNotify('ok', editingCollection ? 'Collection updated.' : 'Collection created.');
      setCollectionModalOpen(false);
      void fetchV2Data();
    } catch {
      onNotify('err', 'Network error while saving collection.');
    } finally {
      setColSaving(false);
    }
  };

  const handleDeleteCollection = async (col: McqPdfCollection) => {
    if (!window.confirm(`Delete collection "${col.name}"? Books inside will remain in your library.`)) return;
    try {
      const res = await fetch(`/api/mcq-studio/pdf-mart/collections/${encodeURIComponent(col.id)}`, {
        method: 'DELETE',
        credentials: 'include',
      });
      if (!res.ok) {
        onNotify('err', 'Could not delete collection.');
        return;
      }
      onNotify('ok', `Deleted collection "${col.name}".`);
      if (collectionFilter === col.id) setCollectionFilter('ALL');
      void fetchV2Data();
    } catch {
      onNotify('err', 'Network error while deleting collection.');
    }
  };

  // Creator Approve / Reject pending UPI UTR purchase
  const handlePurchaseDecision = async (purchaseId: string, decision: 'approved' | 'rejected') => {
    try {
      const res = await fetch(`/api/mcq-studio/pdf-mart/purchases/${encodeURIComponent(purchaseId)}/decision`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ decision }),
      });
      if (!res.ok) {
        const err = (await res.json().catch(() => null)) as { error?: string } | null;
        onNotify('err', err?.error || 'Could not update purchase status.');
        return;
      }
      onNotify('ok', decision === 'approved' ? 'Purchase approved and student access unlocked.' : 'Purchase marked as rejected.');
      void fetchV2Data();
    } catch {
      onNotify('err', 'Network error while updating purchase status.');
    }
  };

  // Storefront Settings save
  const handleSaveStorefrontSettings = async () => {
    setSavingSettings(true);
    try {
      const res = await fetch('/api/mcq-studio/pdf-mart/storefront-settings', {
        method: 'PUT',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(storefrontSettings),
      });
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        onNotify('err', d?.error || 'Could not save storefront settings.');
        return;
      }
      onNotify('ok', 'Storefront settings saved.');
    } catch {
      onNotify('err', 'Network error while saving settings.');
    } finally {
      setSavingSettings(false);
    }
  };

  // Preview Student Storefront Mode (zero creator controls)
  if (previewStorefront) {
    return (
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-purple-200 bg-purple-50 px-4 py-3">
          <div className="flex items-center gap-2.5">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#101B3F] px-3 py-1 text-[10px] font-black uppercase tracking-wider text-white">
              <Eye className="h-3 w-3 text-emerald-300" /> Student Storefront Preview
            </span>
            <p className="text-xs font-semibold text-[#172033]">
              Previewing how students browse and purchase your published publications.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setPreviewStorefront(false)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#101B3F] px-4 py-2 text-xs font-extrabold text-white hover:bg-[#1E2E5E] cursor-pointer"
          >
            <ChevronLeft className="h-3.5 w-3.5" /> Back to PDF Mart Library
          </button>
        </div>

        <PdfMartStorefront
          channelName={academyName || 'ELTNOY Academy'}
          academyBannerUrl={academyBannerUrl}
          pdfMartItems={localItems}
          sessionNotes={[]}
          storefrontSettings={storefrontSettings}
        />
      </div>
    );
  }

  const editPayout = computeCreatorPayoutInr(Math.max(0, Number(editPriceInr) || 0), MCQ_PLATFORM_COMMISSION_PERCENT);
  const academyDisplayName = academyName || 'ELTNOY Academy';
  const academyInitials = academyDisplayName
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? '')
    .join('') || 'EA';

  return (
    <div className="w-full text-[#172033]">
      <div className="grid gap-5 lg:grid-cols-12 lg:items-start">
        {/* ================= LEFT SIDEBAR (Matches MCQ Question Bank Hub) ================= */}
        <aside className="space-y-4 lg:col-span-3 xl:col-span-2 lg:sticky lg:top-4">
          {/* Creator 1:1 Logo & Academy Name Card */}
          <div className="rounded-2xl border border-slate-200 bg-white p-4 text-center shadow-2xs">
            <div className="mx-auto flex aspect-square w-28 max-w-full items-center justify-center overflow-hidden rounded-2xl border-2 border-[#EDE6FF] bg-gradient-to-br from-[#F5F0FF] to-[#EDE6FF] shadow-inner">
              {academyLogoUrl ? (
                <img src={academyLogoUrl} alt={academyDisplayName} className="h-full w-full object-cover" />
              ) : (
                <span className="text-2xl font-black tracking-tight text-[#6D28D9]">{academyInitials}</span>
              )}
            </div>
            <h2 className="mt-2.5 truncate text-sm font-black text-[#101B3F]" title={academyDisplayName}>
              {academyDisplayName}
            </h2>
            <p className="mt-0.5 text-[11px] font-semibold text-slate-500">PDF Mart Library</p>
          </div>

          {/* Digital Library Wooden Bookcase Sidebar (Stacked Hardcover Spines) */}
          <div
            className="overflow-hidden rounded-[22px] border-[5px] border-[#8B4F1E] shadow-[0_14px_30px_rgba(32,16,4,0.3)]"
            style={{ background: 'linear-gradient(180deg, #9F5F27 0%, #6D3B14 15%, #4B250B 100%)' }}
          >
            {/* Top Carved Plaque */}
            <div
              className="border-b-[4px] border-[#5E2E0D] px-2.5 pt-2.5 pb-2 text-center"
              style={{ background: 'linear-gradient(180deg, #C78440 0%, #9E5C23 55%, #774115 100%)' }}
            >
              <button
                type="button"
                onClick={() => {
                  setCollectionFilter('ALL');
                  setSubjectFilter('ALL');
                  if (activeTab !== 'library' && activeTab !== 'published' && activeTab !== 'drafts') {
                    setActiveTab('library');
                  }
                }}
                title="Show all collections & books"
                className="w-full rounded-xl border-2 border-[#EBC574] bg-gradient-to-b from-[#4B230B] to-[#2B1204] px-2.5 py-2 text-[#FFFDF5] shadow-md transition hover:brightness-110 cursor-pointer"
              >
                <div className="flex items-center justify-center gap-1.5">
                  <BookOpen className="h-4 w-4 text-[#FDE68A]" />
                  <h3 className="font-serif text-sm font-black tracking-wide">Digital Library</h3>
                </div>
                <p className="mt-1 inline-block rounded-full bg-[#FDF2CE] px-2.5 py-0.5 text-[9.5px] font-extrabold text-[#3B1D08]">
                  Collections ({collections.length})
                </p>
              </button>
            </div>

            {/* Recessed Bookcase Cavity with Warm Overhead Spotlights */}
            <div
              className="space-y-1.5 p-2"
              style={{
                background:
                  'radial-gradient(ellipse 35% 12% at 25% 0%, rgba(255,214,120,0.45), transparent 72%), radial-gradient(ellipse 35% 12% at 75% 0%, rgba(255,214,120,0.45), transparent 72%), linear-gradient(180deg, #3A1D0A 0%, #241005 100%)',
              }}
            >
              {/* Stacked Collection Book Spines */}
              {collections.map((col, idx) => {
                const active = collectionFilter === col.id;
                const count = localItems.filter((it) => it.collectionId === col.id).length;
                const palette = SPINE_PALETTE[idx % SPINE_PALETTE.length];
                const SpineIcon = getBookSpineIcon(col.subject, col.name);
                const numStr = String(idx + 1).padStart(2, '0');
                return (
                  <div key={col.id} className="group border-b-[3px] border-[#9E5C23] pb-1">
                    <div
                      style={{ background: palette.bg }}
                      className={`relative flex w-full items-center gap-1.5 overflow-hidden rounded-[6px] border border-[#E9C679]/70 px-2 py-2 text-left text-white shadow-[0_3px_8px_rgba(0,0,0,0.5)] transition ${
                        active ? 'ring-2 ring-[#FDE047] shadow-[0_0_12px_rgba(253,224,71,0.45)]' : 'hover:brightness-110'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => {
                          setCollectionFilter(active ? 'ALL' : col.id);
                          setSubjectFilter('ALL');
                          setActiveTab('library');
                        }}
                        className="flex min-w-0 flex-1 items-center gap-2 text-left cursor-pointer"
                      >
                        <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-[#FDF2CE] text-[10px] font-black text-[#1A120B] shadow-xs">
                          {numStr}
                        </span>
                        <span className="min-w-0 flex-1 truncate font-serif text-xs font-black tracking-tight drop-shadow-xs">
                          {col.name}
                        </span>
                      </button>
                      <div className="flex shrink-0 items-center gap-1">
                        <span
                          className={`inline-flex items-center gap-1 text-[#FDE68A] ${
                            active ? 'hidden' : 'group-hover:hidden'
                          }`}
                        >
                          <span className="text-[9.5px] font-black">{count}</span>
                          <SpineIcon className="h-3.5 w-3.5 opacity-90" />
                        </span>
                        <div
                          className={`${
                            active ? 'flex' : 'hidden group-hover:flex group-focus-within:flex'
                          } items-center gap-0.5`}
                        >
                          <button
                            type="button"
                            title={`Add PDF to ${col.name}`}
                            aria-label={`Add PDF to ${col.name}`}
                            onClick={() => openUploadWizard({ collectionId: col.id, subject: col.subject || col.name })}
                            className="rounded bg-[#FDF2CE] p-1 text-[#14532D] hover:bg-white cursor-pointer"
                          >
                            <Plus className="h-3 w-3" />
                          </button>
                          <button
                            type="button"
                            title={`Edit ${col.name}`}
                            aria-label={`Edit ${col.name}`}
                            onClick={() => openCollectionModal(col)}
                            className="rounded bg-black/35 p-1 text-[#FDE68A] hover:bg-black/55 cursor-pointer"
                          >
                            <Edit3 className="h-3 w-3" />
                          </button>
                          <button
                            type="button"
                            title={`Delete ${col.name}`}
                            aria-label={`Delete ${col.name}`}
                            onClick={() => void handleDeleteCollection(col)}
                            className="rounded bg-rose-600/90 p-1 text-white hover:bg-rose-500 cursor-pointer"
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}

              {/* Stacked Subject Book Spines */}
              {subjects.length > 0 && (
                <div className="pt-1">
                  <p className="mb-1 px-1 text-[9.5px] font-black uppercase tracking-wider text-[#E9C679]/85">
                    Subjects
                  </p>
                  <div className="space-y-1.5">
                    {subjects.slice(0, 8).map((subj, idx) => {
                      const active = subjectFilter === subj;
                      const count = localItems.filter((it) => (it.subject || 'General') === subj).length;
                      const palette = SPINE_PALETTE[(collections.length + idx) % SPINE_PALETTE.length];
                      const SpineIcon = getBookSpineIcon(subj, subj);
                      const numStr = String(collections.length + idx + 1).padStart(2, '0');
                      return (
                        <div key={subj} className="border-b-[3px] border-[#9E5C23] pb-1">
                          <button
                            type="button"
                            onClick={() => {
                              setSubjectFilter(active ? 'ALL' : subj);
                              setCollectionFilter('ALL');
                              setActiveTab('library');
                            }}
                            style={{ background: palette.bg }}
                            className={`relative flex w-full items-center gap-2 overflow-hidden rounded-[6px] border border-[#E9C679]/65 px-2 py-1.5 text-left text-white shadow-[0_3px_8px_rgba(0,0,0,0.45)] transition cursor-pointer ${
                              active ? 'ring-2 ring-[#FDE047] shadow-[0_0_12px_rgba(253,224,71,0.45)]' : 'hover:brightness-110'
                            }`}
                          >
                            <span className="flex h-5 w-6 shrink-0 items-center justify-center rounded-md bg-[#FDF2CE] text-[9.5px] font-black text-[#1A120B]">
                              {numStr}
                            </span>
                            <span className="min-w-0 flex-1 truncate font-serif text-[11.5px] font-bold tracking-tight">
                              {subj}
                            </span>
                            <span className="inline-flex shrink-0 items-center gap-1 text-[#FDE68A]">
                              <span className="text-[9.5px] font-black">{count}</span>
                              <SpineIcon className="h-3 w-3 opacity-90" />
                            </span>
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Bottom Cream Dashed Actions (+ Add New Book & + New Collection) */}
              <div className="space-y-1.5 pt-1.5">
                <button
                  type="button"
                  onClick={() => openUploadWizard()}
                  className="flex w-full items-center justify-center gap-2 rounded-xl border-2 border-dashed border-[#8E5B2A] bg-[#FDF2CE] px-3 py-2 font-serif text-xs font-black text-[#123D1B] shadow-inner transition hover:bg-[#F9E7AD] cursor-pointer"
                >
                  <span className="flex h-5 w-5 items-center justify-center rounded-full bg-[#14532D] text-[#FFFDF5]">
                    <Plus className="h-3.5 w-3.5" />
                  </span>
                  <span>Add New Book</span>
                </button>
                <button
                  type="button"
                  onClick={() => openCollectionModal()}
                  className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-[#E6BD68]/60 bg-[#4B230B]/90 px-3 py-1.5 text-[10.5px] font-extrabold text-[#FDF2CE] transition hover:bg-[#61310F] cursor-pointer"
                >
                  <FolderPlus className="h-3.5 w-3.5 text-[#FDE68A]" /> New Collection
                </button>
              </div>
            </div>
          </div>
        </aside>

        {/* ================= RIGHT MAIN WORKSPACE ================= */}
        <div className="space-y-5 lg:col-span-9 xl:col-span-10 min-w-0">
          {academyBannerUrl && (
            <div className="relative h-28 sm:h-32 w-full overflow-hidden rounded-2xl border border-[#E5E7EB] bg-[#101B3F] shadow-2xs">
              <img src={academyBannerUrl} alt={`${academyDisplayName} Banner`} className="h-full w-full object-cover" />
              <div className="absolute inset-0 bg-gradient-to-r from-[#101B3F]/75 via-[#101B3F]/35 to-transparent" />
              <div className="absolute inset-y-0 left-5 flex flex-col justify-center text-white">
                <span className="w-fit rounded-full bg-white/15 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider backdrop-blur-xs">
                  ELTNOY MCQCast · PDF Mart
                </span>
                <p className="mt-1 text-lg font-black tracking-tight">{academyDisplayName}</p>
              </div>
            </div>
          )}

      {/* 1. COMPACT HEADER */}
      <header className="rounded-2xl border border-[#E5E7EB] bg-white p-5 shadow-2xs">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="grid h-9 w-9 place-items-center rounded-xl bg-purple-50 text-[#7C3AED]">
                <BookOpen className="h-5 w-5" />
              </span>
              <div>
                <h1 className="text-xl font-black tracking-tight text-[#101B3F]">PDF Mart Library</h1>
                <p className="text-xs text-slate-500">
                  Manage your interactive flipbooks, subject bookshelves, collections, and student storefront.
                </p>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setPreviewStorefront(true)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#E5E7EB] bg-white px-3.5 py-2 text-xs font-bold text-[#101B3F] transition hover:border-[#7C3AED] hover:text-[#7C3AED] cursor-pointer"
            >
              <Eye className="h-3.5 w-3.5" /> Preview Storefront
            </button>
            <button
              type="button"
              onClick={() => openCollectionModal()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#E5E7EB] bg-[#F7F8FC] px-3.5 py-2 text-xs font-bold text-[#101B3F] transition hover:border-[#7C3AED] hover:bg-purple-50 hover:text-[#7C3AED] cursor-pointer"
            >
              <FolderPlus className="h-3.5 w-3.5" /> Create Collection
            </button>
            <button
              type="button"
              onClick={() => openUploadWizard()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#7C3AED] px-4 py-2 text-xs font-extrabold text-white shadow-xs transition hover:bg-[#6D28D9] cursor-pointer"
            >
              <Upload className="h-3.5 w-3.5" /> Upload PDF
            </button>
          </div>
        </div>

        {/* 2. COMPACT 6 REAL-DATA KPI STRIP */}
        {loadingV2 && !analyticsSummary ? (
          <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
            {Array.from({ length: 6 }).map((_, idx) => (
              <div key={idx} className="h-18 animate-pulse rounded-xl border border-[#E5E7EB] bg-[#F7F8FC] p-3" />
            ))}
          </div>
        ) : (
          <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
            <div className="rounded-xl border border-[#E5E7EB] bg-[#F7F8FC] px-3.5 py-2.5">
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Publications</p>
              <p className="mt-1 text-lg font-black text-[#101B3F]">{kpis.totalPublications}</p>
              <p className="text-[10px] text-slate-500">{collections.length} collections</p>
            </div>
            <div className="rounded-xl border border-[#E5E7EB] bg-[#F7F8FC] px-3.5 py-2.5">
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Published</p>
              <p className="mt-1 text-lg font-black text-[#059669]">{kpis.publishedCount}</p>
              <p className="text-[10px] text-slate-500">{kpis.draftCount} in drafts</p>
            </div>
            <div className="rounded-xl border border-[#E5E7EB] bg-[#F7F8FC] px-3.5 py-2.5">
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Free &amp; Paid</p>
              <p className="mt-1 text-lg font-black text-[#101B3F]">
                {kpis.freeCount} <span className="text-xs font-semibold text-slate-400">/</span> {kpis.paidCount}
              </p>
              <p className="text-[10px] text-slate-500">Free / Paid split</p>
            </div>
            <div className="rounded-xl border border-[#E5E7EB] bg-[#F7F8FC] px-3.5 py-2.5">
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Total Readers</p>
              <p className="mt-1 flex items-center gap-1 text-lg font-black text-[#7C3AED]">
                <Users className="h-4 w-4" /> {kpis.totalReaders}
              </p>
              <p className="text-[10px] text-slate-500">{analyticsSummary?.totalViews ?? 0} total views</p>
            </div>
            <div className="rounded-xl border border-[#E5E7EB] bg-[#F7F8FC] px-3.5 py-2.5">
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Creator Earnings</p>
              <p className="mt-1 text-lg font-black text-[#059669]">
                {formatInrFromPaise(kpis.totalCreatorEarningsPaise)}
              </p>
              <p className="text-[10px] text-slate-500">{analyticsSummary?.totalSalesCount ?? 0} verified sales</p>
            </div>
            <div className="rounded-xl border border-[#E5E7EB] bg-[#F7F8FC] px-3.5 py-2.5">
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Storage Used</p>
              <p className="mt-1 flex items-center gap-1 text-lg font-black text-[#101B3F]">
                <HardDrive className="h-4 w-4 text-slate-400" /> {formatBytes(kpis.storageUsedBytes)}
              </p>
              <p className="text-[10px] text-[#059669]">
                {kpis.storageSavedBytes > 0 ? `Saved ${formatBytes(kpis.storageSavedBytes)}` : 'Auto-compressed'}
              </p>
            </div>
          </div>
        )}
      </header>

      {/* Network Error Banner */}
      {networkError && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-semibold text-rose-700">
          <div className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{networkError}</span>
          </div>
          <button
            type="button"
            onClick={() => void fetchV2Data()}
            className="inline-flex items-center gap-1 rounded-lg bg-rose-600 px-3 py-1.5 text-[11px] font-bold text-white hover:bg-rose-700 cursor-pointer"
          >
            <RefreshCw className="h-3 w-3" /> Retry
          </button>
        </div>
      )}

      {/* 3. 6 NAVIGATION TABS */}
      <nav
        aria-label="PDF Mart Sections"
        className="flex items-center gap-1.5 overflow-x-auto rounded-2xl border border-[#E5E7EB] bg-white p-1.5 shadow-2xs"
      >
        {(
          [
            { id: 'library', label: 'My Library', icon: Library, badge: kpis.totalPublications },
            { id: 'collections', label: 'Collections', icon: FolderOpen, badge: collections.length },
            { id: 'published', label: 'Published', icon: Eye, badge: kpis.publishedCount },
            { id: 'drafts', label: 'Drafts', icon: EyeOff, badge: kpis.draftCount },
            { id: 'analytics', label: 'Sales & Analytics', icon: BarChart3, badge: null },
            { id: 'settings', label: 'Storefront Settings', icon: Settings, badge: null },
          ] as const
        ).map(({ id, label, icon: Icon, badge }) => (
          <button
            key={id}
            type="button"
            onClick={() => setActiveTab(id)}
            className={`inline-flex shrink-0 items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition cursor-pointer ${
              activeTab === id
                ? 'bg-[#7C3AED] text-white shadow-xs'
                : 'text-slate-600 hover:bg-[#F7F8FC] hover:text-[#101B3F]'
            }`}
          >
            <Icon className="h-3.5 w-3.5" />
            {label}
            {badge !== null && (
              <span
                className={`rounded-full px-1.5 py-0.2 text-[10px] font-extrabold ${
                  activeTab === id ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-600'
                }`}
              >
                {badge}
              </span>
            )}
          </button>
        ))}
      </nav>

      {/* ==================== LIBRARY / PUBLISHED / DRAFTS TABS ==================== */}
      {(activeTab === 'library' || activeTab === 'published' || activeTab === 'drafts') && (
        <div className="space-y-4">
          {/* Toolbar: Search + Filters + Group-By + Bookshelf/Grid/List Switch */}
          <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-2xl border border-[#E5E7EB] bg-white p-3.5 shadow-2xs">
            <div className="relative min-w-[220px] flex-1 max-w-md">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search publications, authors, subjects, exams…"
                className="w-full rounded-xl border border-[#E5E7EB] bg-[#F7F8FC] py-2 pl-9 pr-3 text-xs focus:border-[#7C3AED] focus:bg-white focus:outline-none"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {subjects.length > 0 && (
                <select
                  value={subjectFilter}
                  onChange={(e) => setSubjectFilter(e.target.value)}
                  aria-label="Filter by subject"
                  className="rounded-xl border border-[#E5E7EB] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#172033]"
                >
                  <option value="ALL">All Subjects</option>
                  {subjects.map((s) => (
                    <option key={s} value={s}>{s}</option>
                  ))}
                </select>
              )}

              {collections.length > 0 && (
                <select
                  value={collectionFilter}
                  onChange={(e) => setCollectionFilter(e.target.value)}
                  aria-label="Filter by collection"
                  className="rounded-xl border border-[#E5E7EB] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#172033]"
                >
                  <option value="ALL">All Collections</option>
                  {collections.map((c) => (
                    <option key={c.id} value={c.id}>{c.name}</option>
                  ))}
                </select>
              )}

              <div className="inline-flex rounded-xl bg-[#F7F8FC] p-0.5 border border-[#E5E7EB]">
                {(['all', 'free', 'paid'] as const).map((pf) => (
                  <button
                    key={pf}
                    type="button"
                    onClick={() => setPriceFilter(pf)}
                    className={`rounded-lg px-2.5 py-1 text-[11px] font-bold capitalize cursor-pointer ${
                      priceFilter === pf ? 'bg-white text-[#101B3F] shadow-2xs' : 'text-slate-500'
                    }`}
                  >
                    {pf}
                  </button>
                ))}
              </div>

              {viewMode === 'bookshelf' && (
                <div className="inline-flex items-center gap-1 rounded-xl border border-[#E5E7EB] bg-white px-2.5 py-1.5">
                  <SlidersHorizontal className="h-3.5 w-3.5 text-slate-400" />
                  <select
                    value={groupBy}
                    onChange={(e) => setGroupBy(e.target.value as typeof groupBy)}
                    aria-label="Group shelves by"
                    className="bg-transparent text-[11px] font-bold text-[#172033] focus:outline-none cursor-pointer"
                  >
                    <option value="subject">Shelf by Subject</option>
                    <option value="collection">Shelf by Collection</option>
                    <option value="exam">Shelf by Exam</option>
                  </select>
                </div>
              )}

              <div className="inline-flex items-center gap-1 rounded-xl border border-[#E5E7EB] bg-white px-2.5 py-1.5">
                <ArrowUpDown className="h-3.5 w-3.5 text-slate-400" />
                <select
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
                  aria-label="Sort publications"
                  className="bg-transparent text-[11px] font-bold text-[#172033] focus:outline-none cursor-pointer"
                >
                  <option value="newest">Newest</option>
                  <option value="title">Title A–Z</option>
                  <option value="price-asc">Price Low–High</option>
                  <option value="price-desc">Price High–Low</option>
                </select>
              </div>

              {/* Bookshelf / Grid / List Switcher */}
              <div className="inline-flex rounded-xl border border-[#E5E7EB] bg-[#F7F8FC] p-0.5">
                <button
                  type="button"
                  onClick={() => handleSetViewMode('bookshelf')}
                  title="Bookshelf view"
                  aria-label="Bookshelf view"
                  className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-bold cursor-pointer ${
                    viewMode === 'bookshelf' ? 'bg-[#7C3AED] text-white shadow-2xs' : 'text-slate-600 hover:text-[#101B3F]'
                  }`}
                >
                  <BookOpen className="h-3.5 w-3.5" /> Shelf
                </button>
                <button
                  type="button"
                  onClick={() => handleSetViewMode('grid')}
                  title="Grid view"
                  aria-label="Grid view"
                  className={`rounded-lg p-1.5 cursor-pointer ${
                    viewMode === 'grid' ? 'bg-[#7C3AED] text-white shadow-2xs' : 'text-slate-500 hover:text-[#101B3F]'
                  }`}
                >
                  <LayoutGrid className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => handleSetViewMode('list')}
                  title="List view"
                  aria-label="List view"
                  className={`rounded-lg p-1.5 cursor-pointer ${
                    viewMode === 'list' ? 'bg-[#7C3AED] text-white shadow-2xs' : 'text-slate-500 hover:text-[#101B3F]'
                  }`}
                >
                  <List className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          </div>

          {/* Empty Library vs No Search Results vs Bookshelf */}
          {localItems.length === 0 && collections.length === 0 ? (
            <div className="rounded-2xl border-2 border-dashed border-[#E5E7EB] bg-white p-12 text-center">
              <div className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-purple-50 text-[#7C3AED]">
                <BookOpen className="h-7 w-7" />
              </div>
              <h2 className="mt-4 text-base font-black text-[#101B3F]">Your PDF Mart Bookshelf is Empty</h2>
              <p className="mx-auto mt-1.5 max-w-md text-xs text-slate-500">
                Upload your first PDF study book, formula sheet, or solved paper pack (up to {PDF_MART_MAX_UPLOAD_MB} MB) to launch your interactive flipbook library.
              </p>
              <button
                type="button"
                onClick={() => openUploadWizard()}
                className="mt-5 inline-flex items-center gap-2 rounded-xl bg-[#7C3AED] px-5 py-2.5 text-xs font-extrabold text-white shadow-xs hover:bg-[#6D28D9] cursor-pointer"
              >
                <Upload className="h-4 w-4" /> Upload Your First PDF
              </button>
            </div>
          ) : viewMode === 'bookshelf' &&
            activeTab === 'library' &&
            !(searchQuery.trim() && filteredItems.length === 0 && !collections.some((c) => c.name.toLowerCase().includes(searchQuery.trim().toLowerCase()))) ? (
            <PdfMartBookshelf
              items={filteredItems}
              collections={collections}
              viewMode={viewMode}
              groupBy={groupBy}
              activeCollectionId={collectionFilter !== 'ALL' ? collectionFilter : undefined}
              busy={martBusy || actionBusy}
              academyName={academyDisplayName}
              searchQuery={searchQuery}
              onSearchChange={setSearchQuery}
              onPreview={setPreviewItem}
              onEdit={openEditModal}
              onTogglePublish={(it) => void handleTogglePublish(it)}
              onMoveToCollection={(it, colId) => void handleMoveToCollection(it, colId)}
              onShare={(it) => void handleShareItem(it)}
              onReplacePdf={(it) => {
                setReplaceTarget(it);
                setReplaceFile(null);
                setReplaceErr('');
                setReplacePct(0);
              }}
              onAnalytics={(it) => {
                setHighlightedAnalyticsId(it.id);
                setActiveTab('analytics');
              }}
              onDelete={(it) => void handleDelete(it)}
              onCreateCollection={() => openCollectionModal()}
              onEditCollection={(col) => openCollectionModal(col)}
              onDeleteCollection={(col) => void handleDeleteCollection(col)}
              onUploadPdf={(target) => openUploadWizard(target)}
              onManageCollections={() => setActiveTab('collections')}
            />
          ) : filteredItems.length === 0 ? (
            (() => {
              const activeCol = collectionFilter !== 'ALL' ? collections.find((c) => c.id === collectionFilter) : undefined;
              return (
                <div className="rounded-2xl border border-[#E5E7EB] bg-white p-10 text-center">
                  <p className="text-sm font-extrabold text-[#101B3F]">
                    {activeCol
                      ? `No PDFs in "${activeCol.name}" yet`
                      : activeTab === 'drafts'
                        ? 'No draft publications'
                        : activeTab === 'published'
                          ? 'No published publications match your filter'
                          : 'No publications match your search'}
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    {activeCol
                      ? 'Upload a PDF directly into this collection, or delete the empty collection.'
                      : 'Try clearing your filters or upload a new publication.'}
                  </p>
                  <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
                    <button
                      type="button"
                      onClick={() => openUploadWizard(activeCol ? { collectionId: activeCol.id, subject: activeCol.subject || activeCol.name } : undefined)}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-[#7C3AED] px-4 py-2 text-xs font-extrabold text-white hover:bg-[#6D28D9] cursor-pointer"
                    >
                      <Upload className="h-3.5 w-3.5" /> {activeCol ? `Upload PDF to ${activeCol.name}` : 'Upload PDF'}
                    </button>
                    {activeCol && (
                      <button
                        type="button"
                        onClick={() => void handleDeleteCollection(activeCol)}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-2 text-xs font-bold text-rose-600 hover:bg-rose-100 cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" /> Delete Collection
                      </button>
                    )}
                    {(searchQuery || subjectFilter !== 'ALL' || collectionFilter !== 'ALL' || priceFilter !== 'all') && (
                      <button
                        type="button"
                        onClick={() => {
                          setSearchQuery('');
                          setSubjectFilter('ALL');
                          setCollectionFilter('ALL');
                          setPriceFilter('all');
                        }}
                        className="rounded-xl bg-[#F7F8FC] border border-[#E5E7EB] px-4 py-2 text-xs font-bold text-[#101B3F] hover:bg-slate-100 cursor-pointer"
                      >
                        Reset Filters
                      </button>
                    )}
                  </div>
                </div>
              );
            })()
          ) : (
            <PdfMartBookshelf
              items={filteredItems}
              collections={collections}
              viewMode={viewMode}
              groupBy={groupBy}
              activeCollectionId={collectionFilter !== 'ALL' ? collectionFilter : undefined}
              busy={martBusy || actionBusy}
              academyName={academyDisplayName}
              searchQuery={searchQuery}
              onSearchChange={setSearchQuery}
              onPreview={setPreviewItem}
              onEdit={openEditModal}
              onTogglePublish={(it) => void handleTogglePublish(it)}
              onMoveToCollection={(it, colId) => void handleMoveToCollection(it, colId)}
              onShare={(it) => void handleShareItem(it)}
              onReplacePdf={(it) => {
                setReplaceTarget(it);
                setReplaceFile(null);
                setReplaceErr('');
                setReplacePct(0);
              }}
              onAnalytics={(it) => {
                setHighlightedAnalyticsId(it.id);
                setActiveTab('analytics');
              }}
              onDelete={(it) => void handleDelete(it)}
              onCreateCollection={() => openCollectionModal()}
              onEditCollection={(col) => openCollectionModal(col)}
              onDeleteCollection={(col) => void handleDeleteCollection(col)}
              onUploadPdf={(target) => openUploadWizard(target)}
              onManageCollections={() => setActiveTab('collections')}
            />
          )}
        </div>
      )}

      {/* ==================== COLLECTIONS TAB ==================== */}
      {activeTab === 'collections' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-extrabold text-[#101B3F]">Collections &amp; Bookshelf Categories</h2>
              <p className="text-xs text-slate-500">Organize books into exam courses, batches, or subject shelves.</p>
            </div>
            <button
              type="button"
              onClick={() => openCollectionModal()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#7C3AED] px-4 py-2 text-xs font-extrabold text-white hover:bg-[#6D28D9] cursor-pointer"
            >
              <FolderPlus className="h-3.5 w-3.5" /> New Collection
            </button>
          </div>

          {collections.length === 0 ? (
            <div className="rounded-2xl border-2 border-dashed border-[#E5E7EB] bg-white p-10 text-center">
              <FolderOpen className="mx-auto h-9 w-9 text-slate-300" />
              <p className="mt-3 text-sm font-extrabold text-[#101B3F]">No Collections Created Yet</p>
              <p className="mt-1 text-xs text-slate-500">
                Group related books together (e.g., “SSC CGL 2026 Tier-1”, “Class 12 Physics Series”).
              </p>
              <button
                type="button"
                onClick={() => openCollectionModal()}
                className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-[#7C3AED] px-4 py-2 text-xs font-bold text-white cursor-pointer"
              >
                <FolderPlus className="h-3.5 w-3.5" /> Create First Collection
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {collections.map((col) => (
                <article
                  key={col.id}
                  className="flex flex-col justify-between rounded-2xl border border-[#E5E7EB] bg-white p-4 shadow-2xs"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <span className="grid h-10 w-10 place-items-center rounded-xl bg-purple-50 text-[#7C3AED]">
                        <FolderOpen className="h-5 w-5" />
                      </span>
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                          col.isPublished ? 'bg-emerald-50 text-[#059669]' : 'bg-slate-100 text-slate-500'
                        }`}
                      >
                        {col.isPublished ? 'Visible' : 'Hidden'}
                      </span>
                    </div>
                    <h3 className="mt-3 text-sm font-extrabold text-[#101B3F]">{col.name}</h3>
                    <p className="mt-1 line-clamp-2 text-xs text-slate-500">
                      {col.description || 'Curated publication shelf.'}
                    </p>
                    <div className="mt-2.5 flex flex-wrap gap-1.5 text-[10.5px] font-semibold text-slate-600">
                      <span className="rounded-md bg-[#F7F8FC] border border-[#E5E7EB] px-2 py-0.5">
                        {col.bookCount} {col.bookCount === 1 ? 'book' : 'books'}
                      </span>
                      {col.subject && (
                        <span className="rounded-md bg-purple-50 px-2 py-0.5 text-[#7C3AED]">{col.subject}</span>
                      )}
                      {col.examCategory && (
                        <span className="rounded-md bg-slate-100 px-2 py-0.5">{col.examCategory}</span>
                      )}
                    </div>
                  </div>

                  <div className="mt-4 flex items-center gap-2 border-t border-[#E5E7EB] pt-3">
                    <button
                      type="button"
                      onClick={() => openUploadWizard({ collectionId: col.id, subject: col.subject || col.name })}
                      className="inline-flex items-center justify-center gap-1 rounded-xl bg-[#7C3AED] px-3 py-1.5 text-xs font-extrabold text-white hover:bg-[#6D28D9] cursor-pointer"
                    >
                      <Plus className="h-3.5 w-3.5" /> Add PDF
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setCollectionFilter(col.id);
                        setActiveTab('library');
                      }}
                      className="flex-1 rounded-xl bg-[#F7F8FC] border border-[#E5E7EB] py-1.5 text-xs font-bold text-[#101B3F] hover:border-[#7C3AED] hover:text-[#7C3AED] cursor-pointer"
                    >
                      View Books
                    </button>
                    <button
                      type="button"
                      onClick={() => openCollectionModal(col)}
                      aria-label={`Edit ${col.name}`}
                      className="rounded-xl border border-[#E5E7EB] p-1.5 text-slate-600 hover:text-[#7C3AED] cursor-pointer"
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDeleteCollection(col)}
                      aria-label={`Delete ${col.name}`}
                      className="rounded-xl border border-[#E5E7EB] p-1.5 text-rose-500 hover:bg-rose-50 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </article>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ==================== SALES & ANALYTICS TAB ==================== */}
      {activeTab === 'analytics' && (
        <div className="space-y-5">
          <div className="rounded-2xl border border-[#E5E7EB] bg-white p-5 shadow-2xs">
            <div className="mb-3 flex items-center justify-between">
              <div>
                <h2 className="text-sm font-extrabold text-[#101B3F]">Publication Performance</h2>
                <p className="text-xs text-slate-500">Live reader counts, completion progress, and verified sales.</p>
              </div>
              <button
                type="button"
                onClick={() => void fetchV2Data()}
                className="inline-flex items-center gap-1 rounded-xl border border-[#E5E7EB] px-3 py-1.5 text-xs font-bold text-slate-600 hover:border-[#7C3AED] hover:text-[#7C3AED] cursor-pointer"
              >
                <RefreshCw className="h-3.5 w-3.5" /> Refresh
              </button>
            </div>

            {publicationAnalytics.length === 0 ? (
              <p className="py-8 text-center text-xs text-slate-500">No publications yet to track analytics.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[720px] text-left text-xs">
                  <thead className="border-b border-[#E5E7EB] bg-[#F7F8FC] text-[10.5px] font-extrabold uppercase tracking-wider text-slate-500">
                    <tr>
                      <th className="px-3 py-2.5">Publication</th>
                      <th className="px-3 py-2.5">Price</th>
                      <th className="px-3 py-2.5">Views / Readers</th>
                      <th className="px-3 py-2.5">Avg Progress</th>
                      <th className="px-3 py-2.5">Sales</th>
                      <th className="px-3 py-2.5">Creator Earnings</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E5E7EB]">
                    {publicationAnalytics.map((row) => (
                      <tr
                        key={row.id}
                        className={highlightedAnalyticsId === row.id ? 'bg-purple-50/70' : 'hover:bg-[#F7F8FC]/60'}
                      >
                        <td className="px-3 py-2.5">
                          <p className="font-bold text-[#101B3F]">{row.title}</p>
                          <p className="text-[10.5px] text-slate-500">
                            {row.subject} · {row.isActive ? 'Published' : 'Draft'}
                          </p>
                        </td>
                        <td className="px-3 py-2.5 font-bold">
                          {row.pricePaise > 0 ? formatInrFromPaise(row.pricePaise) : <span className="text-[#059669]">Free</span>}
                        </td>
                        <td className="px-3 py-2.5 text-slate-600">
                          {row.viewCount} views · <strong className="text-[#101B3F]">{row.readerCount}</strong> readers
                        </td>
                        <td className="px-3 py-2.5">
                          <div className="flex items-center gap-2">
                            <div className="h-1.5 w-20 overflow-hidden rounded-full bg-slate-100">
                              <div className="h-full bg-[#7C3AED]" style={{ width: `${row.avgReadingProgress}%` }} />
                            </div>
                            <span className="text-[11px] font-semibold">{row.avgReadingProgress}%</span>
                          </div>
                        </td>
                        <td className="px-3 py-2.5 font-bold text-[#101B3F]">{row.salesCount}</td>
                        <td className="px-3 py-2.5 font-extrabold text-[#059669]">
                          {formatInrFromPaise(row.creatorSharePaise)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Recent Purchases Ledger */}
          <div className="rounded-2xl border border-[#E5E7EB] bg-white p-5 shadow-2xs">
            <h2 className="text-sm font-extrabold text-[#101B3F]">Recent Student Purchases</h2>
            {recentPurchases.length === 0 ? (
              <p className="py-6 text-center text-xs text-slate-500">
                No paid purchases recorded yet. Verified student orders will appear here automatically.
              </p>
            ) : (
              <div className="mt-3 overflow-x-auto">
                <table className="w-full min-w-[680px] text-left text-xs">
                  <thead className="border-b border-[#E5E7EB] bg-[#F7F8FC] text-[10.5px] font-extrabold uppercase tracking-wider text-slate-500">
                    <tr>
                      <th className="px-3 py-2.5">Student</th>
                      <th className="px-3 py-2.5">Publication</th>
                      <th className="px-3 py-2.5">Paid</th>
                      <th className="px-3 py-2.5">Your Payout</th>
                      <th className="px-3 py-2.5">Status &amp; Action</th>
                      <th className="px-3 py-2.5">Date</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E5E7EB]">
                    {recentPurchases.map((p) => (
                      <tr key={p.id}>
                        <td className="px-3 py-2.5">
                          <p className="font-bold text-[#172033]">{p.studentName || 'Student'}</p>
                          <p className="text-[10.5px] text-slate-500">{p.studentEmail}</p>
                          {p.utrNumber && (
                            <p className="mt-0.5 font-mono text-[10px] font-semibold text-[#7C3AED]">UTR: {p.utrNumber}</p>
                          )}
                        </td>
                        <td className="px-3 py-2.5 font-semibold text-[#101B3F]">{p.pdfTitle}</td>
                        <td className="px-3 py-2.5 font-bold">{formatInrFromPaise(p.amountPaise)}</td>
                        <td className="px-3 py-2.5 font-extrabold text-[#059669]">{formatInrFromPaise(p.creatorSharePaise)}</td>
                        <td className="px-3 py-2.5">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span
                              className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                                p.status === 'paid'
                                  ? 'bg-emerald-50 text-[#059669]'
                                  : p.status === 'pending_verification'
                                    ? 'bg-amber-50 text-amber-700'
                                    : 'bg-slate-100 text-slate-600'
                              }`}
                            >
                              {p.status.replace('_', ' ')}
                            </span>
                            {p.status === 'pending_verification' && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => void handlePurchaseDecision(p.id, 'approved')}
                                  className="rounded-lg bg-[#059669] px-2 py-0.5 text-[10px] font-extrabold text-white hover:bg-emerald-700 cursor-pointer"
                                >
                                  Approve
                                </button>
                                <button
                                  type="button"
                                  onClick={() => void handlePurchaseDecision(p.id, 'rejected')}
                                  className="rounded-lg border border-rose-200 bg-rose-50 px-2 py-0.5 text-[10px] font-extrabold text-rose-700 hover:bg-rose-100 cursor-pointer"
                                >
                                  Reject
                                </button>
                              </>
                            )}
                          </div>
                        </td>
                        <td className="px-3 py-2.5 text-slate-500">{formatDateShort(p.createdAt)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ==================== STOREFRONT SETTINGS TAB ==================== */}
      {activeTab === 'settings' && (
        <div className="rounded-2xl border border-[#E5E7EB] bg-white p-6 shadow-2xs space-y-5 max-w-3xl">
          <div>
            <h2 className="text-base font-extrabold text-[#101B3F]">Student Storefront Settings</h2>
            <p className="text-xs text-slate-500">
              Customize how your digital bookstore appears to students on your academy channel.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="text-xs font-bold text-[#172033]">Storefront Headline</label>
              <input
                value={storefrontSettings.headline}
                onChange={(e) => setStorefrontSettings((s) => ({ ...s, headline: e.target.value }))}
                className="mt-1 w-full rounded-xl border border-[#E5E7EB] px-3.5 py-2 text-xs focus:border-[#7C3AED] focus:outline-none"
              />
            </div>
            <div>
              <label className="text-xs font-bold text-[#172033]">Featured Publication</label>
              <select
                value={storefrontSettings.featuredPdfId || ''}
                onChange={(e) =>
                  setStorefrontSettings((s) => ({ ...s, featuredPdfId: e.target.value || null }))
                }
                className="mt-1 w-full rounded-xl border border-[#E5E7EB] bg-white px-3 py-2 text-xs focus:border-[#7C3AED] focus:outline-none"
              >
                <option value="">Auto-select Latest Published Book</option>
                {localItems
                  .filter((i) => i.isActive !== false)
                  .map((i) => (
                    <option key={i.id} value={i.id}>{i.title}</option>
                  ))}
              </select>
            </div>
          </div>

          <div>
            <label className="text-xs font-bold text-[#172033]">Storefront Subheadline</label>
            <textarea
              rows={2}
              value={storefrontSettings.subheadline}
              onChange={(e) => setStorefrontSettings((s) => ({ ...s, subheadline: e.target.value }))}
              className="mt-1 w-full rounded-xl border border-[#E5E7EB] px-3.5 py-2 text-xs focus:border-[#7C3AED] focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label className="text-xs font-bold text-[#172033]">Brand Accent Color</label>
              <div className="mt-1 flex items-center gap-2">
                <input
                  type="color"
                  value={storefrontSettings.accentColor}
                  onChange={(e) => setStorefrontSettings((s) => ({ ...s, accentColor: e.target.value }))}
                  className="h-9 w-12 cursor-pointer rounded-lg border border-[#E5E7EB]"
                />
                <span className="text-xs font-mono text-slate-600">{storefrontSettings.accentColor}</span>
              </div>
            </div>
            <div>
              <label className="text-xs font-bold text-[#172033]">Default Preview Pages</label>
              <input
                type="number"
                min={0}
                max={50}
                value={storefrontSettings.defaultPreviewPages}
                onChange={(e) =>
                  setStorefrontSettings((s) => ({
                    ...s,
                    defaultPreviewPages: Math.max(0, Math.min(50, Number(e.target.value) || 0)),
                  }))
                }
                className="mt-1 w-full rounded-xl border border-[#E5E7EB] px-3 py-2 text-xs font-bold"
              />
            </div>
          </div>

          <div className="flex flex-wrap gap-3">
            <label className="flex items-center gap-2 rounded-xl border border-[#E5E7EB] bg-[#F7F8FC] px-3.5 py-2.5 text-xs font-bold cursor-pointer">
              <input
                type="checkbox"
                checked={storefrontSettings.showFreeShelf}
                onChange={(e) => setStorefrontSettings((s) => ({ ...s, showFreeShelf: e.target.checked }))}
                className="accent-[#7C3AED]"
              />
              Show Free Materials Shelf
            </label>
            <label className="flex items-center gap-2 rounded-xl border border-[#E5E7EB] bg-[#F7F8FC] px-3.5 py-2.5 text-xs font-bold cursor-pointer">
              <input
                type="checkbox"
                checked={storefrontSettings.showPopularShelf}
                onChange={(e) => setStorefrontSettings((s) => ({ ...s, showPopularShelf: e.target.checked }))}
                className="accent-[#7C3AED]"
              />
              Show Popular Publications Shelf
            </label>
          </div>

          <div className="flex items-center justify-end gap-2 border-t border-[#E5E7EB] pt-4">
            <button
              type="button"
              onClick={() => setPreviewStorefront(true)}
              className="rounded-xl border border-[#E5E7EB] px-4 py-2 text-xs font-bold text-[#101B3F] hover:bg-slate-50 cursor-pointer"
            >
              Preview Storefront
            </button>
            <button
              type="button"
              disabled={savingSettings}
              onClick={() => void handleSaveStorefrontSettings()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#7C3AED] px-5 py-2 text-xs font-extrabold text-white shadow-xs hover:bg-[#6D28D9] disabled:opacity-50 cursor-pointer"
            >
              <Save className="h-3.5 w-3.5" /> {savingSettings ? 'Saving…' : 'Save Storefront Settings'}
            </button>
          </div>
        </div>
      )}

      {/* ==================== 4-STEP PUBLISHING WIZARD ==================== */}
      <PdfPublishWizard
        open={wizardOpen}
        academyName={academyName || 'ELTNOY Academy'}
        collections={collections}
        defaultCollectionId={wizardDefaults.collectionId}
        defaultSubject={wizardDefaults.subject}
        onClose={() => {
          setWizardOpen(false);
          setWizardDefaults({});
        }}
        onPublished={(newItem, isPublished) => {
          setLocalItems((prev) => [newItem, ...prev.filter((x) => x.id !== newItem.id)]);
          onNotify('ok', isPublished ? `"${newItem.title}" published to PDF Mart!` : `"${newItem.title}" saved as Draft.`);
          void fetchV2Data();
        }}
        onNotify={onNotify}
      />

      {/* ==================== CREATE / EDIT COLLECTION MODAL ==================== */}
      {collectionModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={editingCollection ? 'Edit Collection' : 'Create Collection'}
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#101B3F]/70 p-4 backdrop-blur-xs"
          onClick={() => !colSaving && setCollectionModalOpen(false)}
        >
          <div className="w-full max-w-md rounded-2xl border border-[#E5E7EB] bg-white p-6 shadow-2xl space-y-4" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between">
              <h3 className="text-base font-extrabold text-[#101B3F]">
                {editingCollection ? 'Edit Collection' : 'Create Collection'}
              </h3>
              <button type="button" onClick={() => setCollectionModalOpen(false)} className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 cursor-pointer">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div>
              <label className="text-xs font-bold text-[#172033]">Collection Name *</label>
              <input
                value={colName}
                onChange={(e) => setColName(e.target.value)}
                placeholder="e.g., SSC CGL 2026 Tier-1 Complete Books"
                className="mt-1 w-full rounded-xl border border-[#E5E7EB] px-3 py-2 text-xs font-semibold"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-bold text-[#172033]">Subject</label>
                <input
                  value={colSubject}
                  onChange={(e) => setColSubject(e.target.value)}
                  placeholder="Mathematics"
                  className="mt-1 w-full rounded-xl border border-[#E5E7EB] px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label className="text-xs font-bold text-[#172033]">Exam Category</label>
                <select
                  value={colExam}
                  onChange={(e) => setColExam(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-[#E5E7EB] bg-white px-2.5 py-2 text-xs"
                >
                  <option value="">Any Exam</option>
                  {EXAM_CATEGORIES.map((e) => (
                    <option key={e} value={e}>{e}</option>
                  ))}
                </select>
              </div>
            </div>
            <div>
              <label className="text-xs font-bold text-[#172033]">Description</label>
              <textarea
                rows={2}
                value={colDesc}
                onChange={(e) => setColDesc(e.target.value)}
                className="mt-1 w-full rounded-xl border border-[#E5E7EB] px-3 py-2 text-xs"
              />
            </div>
            <label className="flex items-center gap-2 text-xs font-bold cursor-pointer">
              <input type="checkbox" checked={colPublished} onChange={(e) => setColPublished(e.target.checked)} className="accent-[#7C3AED]" />
              Visible on Student Storefront
            </label>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setCollectionModalOpen(false)} className="rounded-xl border border-[#E5E7EB] px-4 py-2 text-xs font-bold text-slate-600 cursor-pointer">
                Cancel
              </button>
              <button
                type="button"
                disabled={colSaving}
                onClick={() => void handleSaveCollection()}
                className="rounded-xl bg-[#7C3AED] px-5 py-2 text-xs font-extrabold text-white hover:bg-[#6D28D9] disabled:opacity-50 cursor-pointer"
              >
                {colSaving ? 'Saving…' : editingCollection ? 'Update' : 'Create'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ==================== EDIT PUBLICATION MODAL ==================== */}
      {editingItem && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Edit Publication Details"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#101B3F]/70 p-4 backdrop-blur-xs"
          onClick={() => !actionBusy && setEditingItem(null)}
        >
          <div
            className="max-h-[92vh] w-full max-w-xl overflow-y-auto rounded-2xl border border-[#E5E7EB] bg-white p-6 shadow-2xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-[#E5E7EB] pb-3">
              <h3 className="text-base font-extrabold text-[#101B3F]">Edit Publication</h3>
              <button type="button" onClick={() => setEditingItem(null)} className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 cursor-pointer">
                <X className="h-4.5 w-4.5" />
              </button>
            </div>

            <div>
              <label className="text-xs font-bold text-[#172033]">Title *</label>
              <input value={editTitle} onChange={(e) => setEditTitle(e.target.value)} className="mt-1 w-full rounded-xl border border-[#E5E7EB] px-3 py-2 text-xs font-semibold" />
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="text-xs font-bold text-[#172033]">Author</label>
                <input value={editAuthor} onChange={(e) => setEditAuthor(e.target.value)} className="mt-1 w-full rounded-xl border border-[#E5E7EB] px-3 py-2 text-xs" />
              </div>
              <div>
                <label className="text-xs font-bold text-[#172033]">Collection</label>
                <select value={editCollectionId} onChange={(e) => setEditCollectionId(e.target.value)} className="mt-1 w-full rounded-xl border border-[#E5E7EB] bg-white px-3 py-2 text-xs">
                  <option value="">None</option>
                  {collections.map((c) => (
                    <option key={c.id} value={c.id}>{c.name}</option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div>
                <label className="text-xs font-bold text-[#172033]">Subject</label>
                <input value={editSubject} onChange={(e) => setEditSubject(e.target.value)} className="mt-1 w-full rounded-xl border border-[#E5E7EB] px-3 py-2 text-xs" />
              </div>
              <div>
                <label className="text-xs font-bold text-[#172033]">Exam Category</label>
                <select value={editExam} onChange={(e) => setEditExam(e.target.value)} className="mt-1 w-full rounded-xl border border-[#E5E7EB] bg-white px-2.5 py-2 text-xs">
                  <option value="">Select</option>
                  {EXAM_CATEGORIES.map((e) => (
                    <option key={e} value={e}>{e}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-xs font-bold text-[#172033]">Language</label>
                <select value={editLanguage} onChange={(e) => setEditLanguage(e.target.value)} className="mt-1 w-full rounded-xl border border-[#E5E7EB] bg-white px-2.5 py-2 text-xs">
                  {PUBLICATION_LANGUAGES.map((l) => (
                    <option key={l} value={l}>{l}</option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="text-xs font-bold text-[#172033]">Description</label>
              <textarea rows={2} value={editDesc} onChange={(e) => setEditDesc(e.target.value)} className="mt-1 w-full rounded-xl border border-[#E5E7EB] px-3 py-2 text-xs" />
            </div>

            <div>
              <label className="text-xs font-bold text-[#172033]">Tags (comma-separated)</label>
              <input value={editTags} onChange={(e) => setEditTags(e.target.value)} className="mt-1 w-full rounded-xl border border-[#E5E7EB] px-3 py-2 text-xs" />
            </div>

            {/* Cover Image */}
            <div className="flex items-center justify-between gap-3 rounded-xl border border-[#E5E7EB] bg-[#F7F8FC] p-3">
              <div className="flex items-center gap-3">
                {editCoverUrl ? (
                  <img src={editCoverUrl} alt="Cover" className="h-12 w-9 rounded object-cover ring-1 ring-slate-300" />
                ) : (
                  <div className="grid h-12 w-9 place-items-center rounded border border-dashed border-slate-300 bg-white text-slate-400">
                    <ImagePlus className="h-4 w-4" />
                  </div>
                )}
                <div className="text-xs">
                  <p className="font-bold text-[#101B3F]">Custom Cover Image</p>
                  <p className="text-[10.5px] text-slate-500">Leave blank to use auto Page-1 thumbnail</p>
                </div>
              </div>
              <div className="flex items-center gap-1.5">
                <input
                  id="edit-pub-cover"
                  type="file"
                  accept="image/*"
                  onChange={async (e) => {
                    const file = e.target.files?.[0];
                    e.target.value = '';
                    if (!file) return;
                    try {
                      setEditCoverUrl(await readImageFileAsDataUrl(file));
                    } catch {
                      onNotify('err', 'Could not read cover image.');
                    }
                  }}
                  className="hidden"
                />
                <label htmlFor="edit-pub-cover" className="rounded-lg border border-purple-200 bg-white px-2.5 py-1 text-[11px] font-bold text-[#7C3AED] cursor-pointer">
                  {editCoverUrl ? 'Change' : 'Upload'}
                </label>
                {editCoverUrl && (
                  <button type="button" onClick={() => setEditCoverUrl('')} className="rounded-lg border border-[#E5E7EB] bg-white p-1 text-slate-500 hover:text-rose-600 cursor-pointer">
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-bold text-[#172033]">Selling Price (₹, 0 = Free)</label>
                <div className="relative mt-1">
                  <IndianRupee className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                  <input type="number" min="0" value={editPriceInr} onChange={(e) => setEditPriceInr(e.target.value)} className="w-full rounded-xl border border-[#E5E7EB] py-2 pl-7 pr-3 text-xs font-bold" />
                </div>
                {editPayout.priceInr > 0 && (
                  <p className="mt-1 text-[10.5px] font-semibold text-[#059669]">
                    Creator payout: ₹{editPayout.creatorShareInr} ({100 - editPayout.commissionPct}%)
                  </p>
                )}
              </div>
              <div>
                <label className="text-xs font-bold text-[#172033]">Preview Page Limit</label>
                <input type="number" min="0" max="50" value={editPreviewPages} onChange={(e) => setEditPreviewPages(e.target.value)} className="mt-1 w-full rounded-xl border border-[#E5E7EB] px-3 py-2 text-xs font-bold" />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="flex items-center justify-between rounded-xl border border-purple-200 bg-purple-50/50 px-3 py-2 text-xs font-bold text-[#7C3AED]">
                <span>Flipbook Only</span>
                <Lock className="h-3.5 w-3.5" />
              </div>
              <button
                type="button"
                onClick={() => setEditAllowPrint((v) => !v)}
                className={`flex items-center justify-between rounded-xl border px-3 py-2 text-xs font-bold cursor-pointer ${
                  editAllowPrint ? 'border-emerald-300 bg-emerald-50 text-[#059669]' : 'border-[#E5E7EB] text-slate-600'
                }`}
              >
                <span>Print</span>
                {editAllowPrint ? <Printer className="h-3.5 w-3.5" /> : <Lock className="h-3.5 w-3.5" />}
              </button>
            </div>

            <div className="grid grid-cols-3 gap-2">
              <select value={editVisibility} onChange={(e) => setEditVisibility(e.target.value as typeof editVisibility)} className="rounded-xl border border-[#E5E7EB] bg-white px-2.5 py-2 text-xs">
                <option value="public">Public</option>
                <option value="unlisted">Unlisted</option>
                <option value="students_only">Students Only</option>
              </select>
              <select value={editStudentAccess} onChange={(e) => setEditStudentAccess(e.target.value as typeof editStudentAccess)} className="rounded-xl border border-[#E5E7EB] bg-white px-2.5 py-2 text-xs">
                <option value="all">All Eligible</option>
                <option value="enrolled">Enrolled</option>
                <option value="purchasers">Purchasers</option>
              </select>
              <button
                type="button"
                onClick={() => setEditActive((v) => !v)}
                className={`rounded-xl border px-2.5 py-2 text-xs font-bold cursor-pointer ${
                  editActive ? 'border-emerald-300 bg-emerald-50 text-[#059669]' : 'border-[#E5E7EB] bg-slate-100 text-slate-600'
                }`}
              >
                {editActive ? 'Published' : 'Draft'}
              </button>
            </div>

            <p className="text-[10.5px] text-slate-500">{COPY_PROTECTION_HONEST_NOTE}</p>

            <div className="flex justify-end gap-2 border-t border-[#E5E7EB] pt-3">
              <button type="button" onClick={() => setEditingItem(null)} className="rounded-xl border border-[#E5E7EB] px-4 py-2 text-xs font-bold text-slate-600 cursor-pointer">
                Cancel
              </button>
              <button
                type="button"
                disabled={actionBusy}
                onClick={() => void handleSaveEdit()}
                className="rounded-xl bg-[#7C3AED] px-5 py-2 text-xs font-extrabold text-white hover:bg-[#6D28D9] disabled:opacity-50 cursor-pointer"
              >
                {actionBusy ? 'Saving…' : 'Save Changes'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ==================== REPLACE PDF MODAL ==================== */}
      {replaceTarget && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Replace PDF File"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#101B3F]/70 p-4 backdrop-blur-xs"
          onClick={() => !replaceBusy && setReplaceTarget(null)}
        >
          <div className="w-full max-w-md rounded-2xl border border-[#E5E7EB] bg-white p-6 shadow-2xl space-y-4" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between">
              <h3 className="flex items-center gap-2 text-base font-extrabold text-[#101B3F]">
                <FileUp className="h-4.5 w-4.5 text-[#7C3AED]" /> Replace PDF File
              </h3>
              <button type="button" disabled={replaceBusy} onClick={() => setReplaceTarget(null)} className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 cursor-pointer">
                <X className="h-4 w-4" />
              </button>
            </div>

            <p className="text-xs text-slate-600">
              Replace the PDF for <strong className="text-[#101B3F]">{replaceTarget.title}</strong> while keeping its URL, price, and existing student purchases intact.
            </p>

            <div className="rounded-xl border-2 border-dashed border-purple-200 bg-[#F7F8FC] p-5 text-center">
              <input
                id="replace-pdf-input"
                type="file"
                accept=".pdf,application/pdf"
                onChange={(e) => {
                  const f = e.target.files?.[0] ?? null;
                  setReplaceErr('');
                  if (f && f.size > PDF_MART_MAX_UPLOAD_BYTES) {
                    setReplaceErr(`File exceeds ${PDF_MART_MAX_UPLOAD_MB} MB limit.`);
                    return;
                  }
                  setReplaceFile(f);
                }}
                className="hidden"
              />
              <label htmlFor="replace-pdf-input" className="inline-flex items-center gap-1.5 rounded-xl bg-white border border-purple-200 px-4 py-2 text-xs font-bold text-[#7C3AED] hover:bg-purple-50 cursor-pointer">
                <Upload className="h-3.5 w-3.5" /> {replaceFile ? 'Choose Another PDF' : 'Select New PDF'}
              </label>
              {replaceFile && (
                <p className="mt-2 truncate text-xs font-bold text-[#101B3F]">
                  {replaceFile.name} ({formatBytes(replaceFile.size)})
                </p>
              )}
            </div>

            {replaceBusy && (
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs font-bold text-[#7C3AED]">
                  <span>Uploading &amp; compressing… {replacePct}%</span>
                  <button type="button" onClick={() => replaceXhrRef.current?.abort()} className="text-rose-600 hover:underline cursor-pointer">
                    Cancel
                  </button>
                </div>
                <div className="h-2 overflow-hidden rounded-full bg-purple-100">
                  <div className="h-full bg-[#7C3AED] transition-all" style={{ width: `${replacePct}%` }} />
                </div>
              </div>
            )}

            {replaceErr && (
              <p className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700">
                {replaceErr}
              </p>
            )}

            <div className="flex justify-end gap-2">
              <button type="button" disabled={replaceBusy} onClick={() => setReplaceTarget(null)} className="rounded-xl border border-[#E5E7EB] px-4 py-2 text-xs font-bold text-slate-600 cursor-pointer">
                Cancel
              </button>
              <button
                type="button"
                disabled={!replaceFile || replaceBusy}
                onClick={() => void handleReplacePdfUpload()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#7C3AED] px-5 py-2 text-xs font-extrabold text-white hover:bg-[#6D28D9] disabled:opacity-50 cursor-pointer"
              >
                <CheckCircle2 className="h-3.5 w-3.5" /> {replaceBusy ? 'Replacing…' : 'Replace PDF'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ==================== INTEGRATED FLIPBOOK READER ==================== */}
      {previewItem && (
        <PdfFlipbookReader
          pdfId={previewItem.id}
          title={previewItem.title}
          authorName={previewItem.authorName}
          subject={previewItem.subject || 'General'}
          description={previewItem.description}
          fileUrl={previewItem.fileUrl}
          priceInr={Math.round(previewItem.defaultPricePaise) / 100}
          sizeBytes={previewItem.compressedSizeBytes}
          academyName={academyName || 'ELTNOY Academy'}
          isPrintable={Boolean(previewItem.allowPrint ?? previewItem.isPrintable)}
          allowDownload={false}
          isTeacherPreview
          onClose={() => setPreviewItem(null)}
        />
      )}
        </div>
      </div>
    </div>
  );
};
