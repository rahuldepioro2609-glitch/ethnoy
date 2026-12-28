import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Copy,
  Download,
  Edit3,
  ExternalLink,
  Eye,
  FileText,
  Folder,
  FolderOpen,
  FolderPlus,
  HelpCircle,
  ImagePlus,
  Instagram,
  Layers,
  Link2,
  ListChecks,
  Mail,
  Plus,
  Search,
  Share2,
  Trash2,
  X,
} from 'lucide-react';
import { buildCleanTestShareUrl } from './LiveMcqMartManager';
import type { McqMartFolderItem, McqQuestionBankFolder } from './types';

interface McqQuestionBankHubProps {
  academyName: string;
  academyHandle?: string;
  academyLogoUrl?: string;
  academyBannerUrl?: string;
  brandingLoaded?: boolean;
  teacherId?: string;
  folders: McqMartFolderItem[];
  allTests: McqQuestionBankFolder[];
  busy: boolean;
  onCreateFolder: (payload: {
    parentFolderId: string | null;
    name: string;
    description: string;
    iconKey: string;
    logoUrl: string;
    sellB2c: boolean;
    b2cPriceInr: number;
    sellB2b: boolean;
    b2bPriceInr: number;
    isPublished: boolean;
  }) => Promise<void>;
  onUpdateFolder: (
    folderId: string,
    payload: {
      name?: string;
      description?: string;
      iconKey?: string;
      logoUrl?: string;
      sellB2c?: boolean;
      b2cPriceInr?: number;
      sellB2b?: boolean;
      b2bPriceInr?: number;
      isPublished?: boolean;
    },
  ) => Promise<void>;
  onDeleteFolder: (folderId: string) => Promise<void>;
  onImportTests: (folderId: string, testIds: string[]) => Promise<boolean | void>;
  onImportFolders?: (targetFolderId: string, sourceFolderIds: string[], interconnected: boolean) => Promise<void>;
  onRemoveTestFromFolder: (folderId: string, testId: string) => Promise<void>;
  onUpdateTestPricing?: (
    testId: string,
    payload: { isFree: boolean; priceInr: number; validityMode: 'period' | 'days' | 'month' | 'lifetime'; validityDays?: number | null; expiresAt?: string | null },
  ) => Promise<{ folder: McqQuestionBankFolder; serialNumber?: number | null; validityMode?: 'period' | 'days' | 'month' | 'lifetime'; validityDays?: number | null; expiresAt?: string | null } | McqQuestionBankFolder | void>;
  onSaveBranding?: (patch: { bannerUrl?: string; logoUrl?: string }) => Promise<void>;
  onOpenTestEditor: (testId: string) => void;
  onPreviewTest: (testId: string) => void;
  notify: (kind: 'ok' | 'err', text: string) => void;
}

const BANNER_STORAGE_PREFIX = 'mcqcast_qb_banner_v1_';
const LOGO_STORAGE_PREFIX = 'mcqcast_qb_logo_v1_';

const LOGO_LIMITS = {
  maxBytes: 300 * 1024,
  minW: 150,
  minH: 150,
  maxW: 512,
  maxH: 512,
  outSize: 300,
};

const FOLDER_ICON_LIMITS = {
  maxBytes: 50 * 1024, // 50 KB max, 1:2 vertical icon/image
};

const CATEGORY_PRESETS = [
  'School Entrance',
  'Competitive Exam',
  'SSC / Banking',
  'Railway',
  'Board Exam',
  'State PSC',
  'Engineering / Diploma',
  'Medical / NEET',
] as const;

async function readFolderIconDataUrl(file: File): Promise<string> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Please upload a JPG, PNG, or WebP image for the folder icon.');
  }
  if (file.size > FOLDER_ICON_LIMITS.maxBytes) {
    const kb = Math.ceil(file.size / 1024);
    throw new Error(
      `Folder image/icon is ${kb} KB — maximum allowed size is 50 KB (1:2 ratio).`,
    );
  }
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Could not read the selected image file.'));
    reader.readAsDataURL(file);
  });
}

const BANNER_LIMITS = {
  maxBytes: 3 * 1024 * 1024,
  minW: 600,
  minH: 180,
  maxW: 3000,
  maxH: 1200,
  outW: 1200,
  outH: 360,
};

const CARD_HEADER_GRADIENTS = [
  'from-[#3B5BFF] via-[#4C6BFF] to-[#6384FF]',
  'from-[#0D9488] via-[#109D92] to-[#14B8A6]',
  'from-[#7C3AED] via-[#8B5CF6] to-[#A855F7]',
  'from-[#1D5CE5] via-[#2563EB] to-[#3B82F6]',
  'from-[#059669] via-[#10B981] to-[#34D399]',
  'from-[#6D28D9] via-[#7C3AED] to-[#9333EA]',
];

function validateAndCompressImage(
  file: File,
  kind: 'logo' | 'banner',
): Promise<string> {
  return new Promise((resolve, reject) => {
    const allowed = ['image/jpeg', 'image/png', 'image/webp'];
    if (!allowed.includes(file.type)) {
      reject(new Error('Only JPG, PNG, or WebP images are allowed.'));
      return;
    }
    const maxBytes = kind === 'logo' ? LOGO_LIMITS.maxBytes : BANNER_LIMITS.maxBytes;
    if (file.size > maxBytes) {
      const limitLabel = maxBytes < 1024 * 1024 ? `${Math.round(maxBytes / 1024)} KB` : `${Math.round(maxBytes / (1024 * 1024))} MB`;
      const actualLabel = file.size < 1024 * 1024 ? `${Math.round(file.size / 1024)} KB` : `${(file.size / (1024 * 1024)).toFixed(2)} MB`;
      reject(
        new Error(
          `${kind === 'logo' ? 'Logo' : 'Banner'} size must be under ${limitLabel} (selected: ${actualLabel}).`,
        ),
      );
      return;
    }
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read image file.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid image file.'));
      img.onload = () => {
        if (kind === 'logo') {
          if (img.width < LOGO_LIMITS.minW || img.height < LOGO_LIMITS.minH) {
            reject(new Error(`Logo must be at least ${LOGO_LIMITS.minW}×${LOGO_LIMITS.minH}px (got ${img.width}×${img.height}px).`));
            return;
          }
          if (img.width > LOGO_LIMITS.maxW || img.height > LOGO_LIMITS.maxH) {
            reject(new Error(`Logo must be at most ${LOGO_LIMITS.maxW}×${LOGO_LIMITS.maxH}px (got ${img.width}×${img.height}px).`));
            return;
          }
          const ratio = img.width / img.height;
          if (ratio < 0.75 || ratio > 1.35) {
            reject(new Error(`Logo must be 1:1 square (got ${img.width}×${img.height}px).`));
            return;
          }
          const side = Math.min(img.width, img.height);
          const sx = Math.floor((img.width - side) / 2);
          const sy = Math.floor((img.height - side) / 2);
          const canvas = document.createElement('canvas');
          canvas.width = LOGO_LIMITS.outSize;
          canvas.height = LOGO_LIMITS.outSize;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            resolve(String(reader.result || ''));
            return;
          }
          ctx.drawImage(img, sx, sy, side, side, 0, 0, LOGO_LIMITS.outSize, LOGO_LIMITS.outSize);
          resolve(canvas.toDataURL('image/jpeg', 0.86));
        } else {
          if (img.width < BANNER_LIMITS.minW || img.height < BANNER_LIMITS.minH) {
            reject(new Error(`Banner must be at least ${BANNER_LIMITS.minW}×${BANNER_LIMITS.minH}px (got ${img.width}×${img.height}px).`));
            return;
          }
          if (img.width > BANNER_LIMITS.maxW || img.height > BANNER_LIMITS.maxH) {
            reject(new Error(`Banner must be at most ${BANNER_LIMITS.maxW}×${BANNER_LIMITS.maxH}px (got ${img.width}×${img.height}px).`));
            return;
          }
          if (img.width <= img.height) {
            reject(new Error('Banner must be landscape (width > height, recommended 1200×360px).'));
            return;
          }
          const scale = Math.min(1, BANNER_LIMITS.outW / img.width, BANNER_LIMITS.outH / img.height);
          const w = Math.max(1, Math.round(img.width * scale));
          const h = Math.max(1, Math.round(img.height * scale));
          const canvas = document.createElement('canvas');
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            resolve(String(reader.result || ''));
            return;
          }
          ctx.drawImage(img, 0, 0, w, h);
          resolve(canvas.toDataURL('image/jpeg', 0.84));
        }
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  });
}

async function copyTextSafely(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(ta);
    return ok;
  } catch {
    return false;
  }
}

export const McqQuestionBankHub: React.FC<McqQuestionBankHubProps> = ({
  academyName,
  academyHandle,
  academyLogoUrl,
  academyBannerUrl,
  brandingLoaded = false,
  teacherId,
  folders,
  allTests,
  busy,
  onCreateFolder,
  onUpdateFolder,
  onDeleteFolder,
  onImportTests,
  onImportFolders,
  onRemoveTestFromFolder,
  onUpdateTestPricing,
  onSaveBranding,
  onOpenTestEditor,
  onPreviewTest,
  notify,
}) => {
  const bannerStorageKey = `${BANNER_STORAGE_PREFIX}${teacherId || academyName || 'default'}`;
  const logoStorageKey = `${LOGO_STORAGE_PREFIX}${teacherId || academyName || 'default'}`;
  const bannerInputRef = useRef<HTMLInputElement | null>(null);
  const logoInputRef = useRef<HTMLInputElement | null>(null);

  const [bannerUrl, setBannerUrl] = useState<string>('');
  const [customLogoUrl, setCustomLogoUrl] = useState<string>('');
  const [activeFolderId, setActiveFolderId] = useState<string | null>(null);
  const [selectedSubFolderId, setSelectedSubFolderId] = useState<string | null>(null);

  // Batch filters (matching reference design)
  const [batchSearch, setBatchSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'draft'>('all');

  // Create Folder / Course Modal
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [createParentId, setCreateParentId] = useState<string | null>(null);
  const [newFolderName, setNewFolderName] = useState('');
  const [newFolderDesc, setNewFolderDesc] = useState('');
  const [newFolderLogoUrl, setNewFolderLogoUrl] = useState('');

  // Edit / Rename Folder Modal
  const [renamingFolder, setRenamingFolder] = useState<McqMartFolderItem | null>(null);
  const [renameValue, setRenameValue] = useState('');
  const [renameDesc, setRenameDesc] = useState('');
  const [renameLogoUrl, setRenameLogoUrl] = useState('');

  // Import Test / Folder Modal
  const [showImportModal, setShowImportModal] = useState(false);
  const [importMode, setImportMode] = useState<'tests' | 'folders'>('tests');
  const [importSearch, setImportSearch] = useState('');
  const [importCategoryFilter, setImportCategoryFilter] = useState('all');
  const [selectedImportTestIds, setSelectedImportTestIds] = useState<Set<string>>(() => new Set());
  const [selectedImportFolderIds, setSelectedImportFolderIds] = useState<Set<string>>(() => new Set());
  const [expandedImportFolderIds, setExpandedImportFolderIds] = useState<Set<string>>(() => new Set());
  const [importInterconnected, setImportInterconnected] = useState(true);

  // Inline "Create Private Link" panel state per test
  const [privateLinkTestId, setPrivateLinkTestId] = useState<string | null>(null);
  const [privateLinkMode, setPrivateLinkMode] = useState<'free' | 'paid'>('free');
  const [privateLinkAmount, setPrivateLinkAmount] = useState('49');
  const [privateLinkValidity, setPrivateLinkValidity] = useState<'period' | 'days' | 'lifetime'>('lifetime');
  const [privateLinkDays, setPrivateLinkDays] = useState('7');
  const [privateLinkExpiresAt, setPrivateLinkExpiresAt] = useState(() => {
    const d = new Date(Date.now() + 24 * 60 * 60 * 1000);
    return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
  });
  const [privateLinkGeneratedUrl, setPrivateLinkGeneratedUrl] = useState('');
  const [privateLinkSerial, setPrivateLinkSerial] = useState<number | null>(null);
  const [privateLinkSaving, setPrivateLinkSaving] = useState(false);
  const [privateLinkCopied, setPrivateLinkCopied] = useState(false);

  // Sync persisted banner & logo from server (works across all Chrome profiles/devices) + localStorage fallback
  useEffect(() => {
    if (brandingLoaded) {
      const next = academyBannerUrl || '';
      setBannerUrl(next);
      try {
        if (next) window.localStorage.setItem(bannerStorageKey, next);
        else window.localStorage.removeItem(bannerStorageKey);
      } catch { /* ignore */ }
      return;
    }
    if (academyBannerUrl) {
      setBannerUrl(academyBannerUrl);
      try { window.localStorage.setItem(bannerStorageKey, academyBannerUrl); } catch { /* ignore */ }
    } else {
      try {
        setBannerUrl(window.localStorage.getItem(bannerStorageKey) || '');
      } catch {
        setBannerUrl('');
      }
    }
  }, [academyBannerUrl, bannerStorageKey, brandingLoaded]);

  useEffect(() => {
    if (brandingLoaded) {
      const next = academyLogoUrl || '';
      setCustomLogoUrl(next);
      try {
        if (next) window.localStorage.setItem(logoStorageKey, next);
        else window.localStorage.removeItem(logoStorageKey);
      } catch { /* ignore */ }
      return;
    }
    if (academyLogoUrl) {
      setCustomLogoUrl(academyLogoUrl);
      try { window.localStorage.setItem(logoStorageKey, academyLogoUrl); } catch { /* ignore */ }
    } else {
      try {
        setCustomLogoUrl(window.localStorage.getItem(logoStorageKey) || '');
      } catch {
        setCustomLogoUrl('');
      }
    }
  }, [academyLogoUrl, logoStorageKey, brandingLoaded]);

  // If the currently opened folder or selected sub-folder was deleted, step back safely
  useEffect(() => {
    if (activeFolderId && !folders.some((f) => f.id === activeFolderId)) {
      setActiveFolderId(null);
      setSelectedSubFolderId(null);
    } else if (selectedSubFolderId && !folders.some((f) => f.id === selectedSubFolderId)) {
      setSelectedSubFolderId(null);
    }
  }, [activeFolderId, selectedSubFolderId, folders]);

  useEffect(() => {
    setSelectedSubFolderId(null);
    setPrivateLinkTestId(null);
    setPrivateLinkGeneratedUrl('');
  }, [activeFolderId]);

  // Close open modals cleanly on Escape key (unless a save/import is in-flight)
  useEffect(() => {
    if (!showCreateModal && !renamingFolder && !showImportModal) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || busy) return;
      if (showImportModal) setShowImportModal(false);
      else if (renamingFolder) setRenamingFolder(null);
      else if (showCreateModal) setShowCreateModal(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [showCreateModal, renamingFolder, showImportModal, busy]);

  const folderById = useMemo(() => {
    const map = new Map<string, McqMartFolderItem>();
    for (const f of folders) map.set(f.id, f);
    return map;
  }, [folders]);

  const testById = useMemo(() => {
    const map = new Map<string, McqQuestionBankFolder>();
    for (const t of allTests) map.set(t.id, t);
    return map;
  }, [allTests]);

  const rootFolders = useMemo(
    () => folders.filter((f) => !f.parentFolderId),
    [folders],
  );

  const activeFolder = activeFolderId ? folderById.get(activeFolderId) ?? null : null;

  const breadcrumbs = useMemo(() => {
    const chain: McqMartFolderItem[] = [];
    let cur = activeFolder;
    const seen = new Set<string>();
    while (cur && !seen.has(cur.id)) {
      seen.add(cur.id);
      chain.unshift(cur);
      cur = cur.parentFolderId ? folderById.get(cur.parentFolderId) ?? null : null;
    }
    return chain;
  }, [activeFolder, folderById]);

  const activeRootId = breadcrumbs[0]?.id ?? null;

  const childFolders = useMemo(
    () => folders.filter((f) => (f.parentFolderId || null) === (activeFolder?.id ?? null)),
    [folders, activeFolder],
  );

  // Rich per-folder stats (subFolders, tests, mcqs, subjects, primary category & all categories)
  const folderStats = useMemo(() => {
    const compute = (
      fid: string,
      visited = new Set<string>(),
    ): { subFolders: number; tests: number; mcqs: number; subjects: string[]; category: string; categories: string[] } => {
      if (visited.has(fid)) return { subFolders: 0, tests: 0, mcqs: 0, subjects: [], category: '', categories: [] };
      visited.add(fid);
      const node = folderById.get(fid);
      if (!node) return { subFolders: 0, tests: 0, mcqs: 0, subjects: [], category: '', categories: [] };
      const children = folders.filter((f) => f.parentFolderId === fid);
      let subFolders = children.length;
      const seenTests = new Set<string>();
      const subjectSet = new Set<string>();
      const categorySet = new Set<string>();
      let mcqs = 0;
      const ownDesc = (node.description || '').trim();
      if (ownDesc) categorySet.add(ownDesc);
      let primaryCategory = ownDesc;

      for (const tid of node.testIds) {
        if (seenTests.has(tid)) continue;
        seenTests.add(tid);
        const full = testById.get(tid);
        const summary = node.tests?.find((t) => t.id === tid);
        mcqs += full?.questionCount ?? summary?.questionCount ?? 0;
        const subj = (full?.subject || summary?.subject || '').trim();
        if (subj) subjectSet.add(subj);
        const examCat = String(full?.examLevel || summary?.examLevel || '').trim();
        if (examCat) {
          categorySet.add(examCat);
          if (!primaryCategory) primaryCategory = examCat;
        }
      }

      let tests = seenTests.size;
      for (const c of children) {
        const sub = compute(c.id, visited);
        subFolders += sub.subFolders;
        tests += sub.tests;
        mcqs += sub.mcqs;
        for (const s of sub.subjects) subjectSet.add(s);
        for (const cat of sub.categories) categorySet.add(cat);
        if (!primaryCategory && sub.category && sub.category !== 'Course Batch') {
          primaryCategory = sub.category;
        }
      }
      const finalCategory = primaryCategory || 'Course Batch';
      categorySet.add(finalCategory);
      return {
        subFolders,
        tests,
        mcqs,
        subjects: Array.from(subjectSet),
        category: finalCategory,
        categories: Array.from(categorySet),
      };
    };
    const out = new Map<
      string,
      { subFolders: number; tests: number; mcqs: number; subjects: string[]; category: string; categories: string[] }
    >();
    for (const f of folders) out.set(f.id, compute(f.id));
    return out;
  }, [folders, folderById, testById]);

  // Top 4 KPI Metrics (matching Screenshot #2)
  const kpiStats = useMemo(() => {
    const totalBatches = rootFolders.length;
    const activeBatches = rootFolders.filter((f) => f.isPublished).length;
    const draftBatches = totalBatches - activeBatches;
    const totalMcqs = allTests.reduce((sum, t) => sum + (t.questionCount || 0), 0);
    const testsCreated = allTests.length;
    return { totalBatches, activeBatches, draftBatches, totalMcqs, testsCreated };
  }, [rootFolders, allTests]);

  const categoryEntries = useMemo(() => {
    const labelByKey = new Map<string, string>();
    const countByKey = new Map<string, number>();
    const registerLabel = (val: string | undefined | null) => {
      const clean = (val || '').trim();
      if (!clean) return null;
      const key = clean.toLowerCase();
      if (!labelByKey.has(key)) labelByKey.set(key, clean);
      return key;
    };
    for (const rf of rootFolders) {
      const st = folderStats.get(rf.id);
      const seenForFolder = new Set<string>();
      const rawCats = [
        rf.description,
        st?.category && st.category !== 'Course Batch' ? st.category : '',
        ...(st?.categories ?? []).filter((c) => c !== 'Course Batch'),
      ];
      for (const c of rawCats) {
        const key = registerLabel(c);
        if (key && !seenForFolder.has(key)) {
          seenForFolder.add(key);
          countByKey.set(key, (countByKey.get(key) ?? 0) + 1);
        }
      }
    }
    return Array.from(labelByKey.entries())
      .map(([key, label]) => ({ key, label, count: countByKey.get(key) ?? 0 }))
      .sort((a, b) => a.label.localeCompare(b.label));
  }, [rootFolders, folderStats]);

  useEffect(() => {
    if (
      categoryFilter !== 'all' &&
      !categoryEntries.some((c) => c.key === categoryFilter.toLowerCase())
    ) {
      setCategoryFilter('all');
    }
  }, [categoryFilter, categoryEntries]);

  const filteredRootFolders = useMemo(() => {
    const q = batchSearch.trim().toLowerCase();
    const catLc = categoryFilter.trim().toLowerCase();
    return rootFolders.filter((f) => {
      if (statusFilter === 'active' && !f.isPublished) return false;
      if (statusFilter === 'draft' && f.isPublished) return false;
      const st = folderStats.get(f.id);
      if (categoryFilter !== 'all') {
        const folderCats = [
          (f.description || '').trim(),
          st?.category || 'Course Batch',
          ...(st?.categories ?? []),
        ]
          .filter(Boolean)
          .map((c) => c.toLowerCase());
        if (!folderCats.includes(catLc)) {
          return false;
        }
      }
      if (!q) return true;
      return (
        f.name.toLowerCase().includes(q) ||
        (f.description || '').toLowerCase().includes(q) ||
        (st?.category || '').toLowerCase().includes(q) ||
        (st?.categories || []).some((c) => c.toLowerCase().includes(q)) ||
        (st?.subjects || []).some((s) => s.toLowerCase().includes(q))
      );
    });
  }, [rootFolders, batchSearch, statusFilter, categoryFilter, folderStats]);

  const activeFolderTests = useMemo(() => {
    if (!activeFolder) return [];
    return activeFolder.testIds.map((tid) => {
      const full = testById.get(tid);
      const summary = activeFolder.tests?.find((t) => t.id === tid);
      return {
        id: tid,
        name: full?.name || summary?.name || 'Untitled Test',
        subject: full?.subject || summary?.subject || 'General',
        examLevel: full?.examLevel || summary?.examLevel || '',
        questionCount: full?.questionCount ?? summary?.questionCount ?? 0,
        durationMinutes: full?.durationMinutes ?? 0,
        shareSlug: full?.shareSlug || '',
        fullTest: full ?? null,
      };
    });
  }, [activeFolder, testById]);

  const importTestCategories = useMemo(() => {
    const set = new Set<string>();
    for (const t of allTests) {
      const cat = (t.examLevel || '').trim() || 'General';
      set.add(cat);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [allTests]);

  const filteredImportTests = useMemo(() => {
    const q = importSearch.trim().toLowerCase();
    return allTests.filter((t) => {
      const cat = (t.examLevel || '').trim() || 'General';
      if (importCategoryFilter !== 'all' && cat !== importCategoryFilter) return false;
      if (!q) return true;
      return (
        t.name.toLowerCase().includes(q) ||
        (t.subject || '').toLowerCase().includes(q) ||
        cat.toLowerCase().includes(q) ||
        (t.chapterName || '').toLowerCase().includes(q)
      );
    });
  }, [allTests, importSearch, importCategoryFilter]);

  const activeFolderAncestorIds = useMemo(() => {
    const ids = new Set<string>();
    let cur = activeFolder;
    while (cur && !ids.has(cur.id)) {
      ids.add(cur.id);
      cur = cur.parentFolderId ? folderById.get(cur.parentFolderId) ?? null : null;
    }
    return ids;
  }, [activeFolder, folderById]);

  const importableFolders = useMemo(() => {
    const buildPath = (f: McqMartFolderItem): string => {
      const chain: string[] = [];
      let cur: McqMartFolderItem | undefined = f;
      const seen = new Set<string>();
      while (cur && !seen.has(cur.id)) {
        seen.add(cur.id);
        chain.unshift(cur.name);
        cur = cur.parentFolderId ? folderById.get(cur.parentFolderId) : undefined;
      }
      return chain.join(' › ');
    };
    const q = importSearch.trim().toLowerCase();
    return folders
      .filter((f) => !activeFolderAncestorIds.has(f.id))
      .map((f) => {
        const st = folderStats.get(f.id);
        const category = (f.description || '').trim() || st?.category || 'Course Folder';
        return {
          folder: f,
          pathLabel: buildPath(f),
          category,
          testsCount: st?.tests ?? f.testIds.length,
          subFoldersCount: st?.subFolders ?? 0,
        };
      })
      .filter((entry) => {
        if (importCategoryFilter !== 'all' && entry.category !== importCategoryFilter) return false;
        if (!q) return true;
        return (
          entry.folder.name.toLowerCase().includes(q) ||
          entry.pathLabel.toLowerCase().includes(q) ||
          entry.category.toLowerCase().includes(q)
        );
      });
  }, [folders, activeFolderAncestorIds, folderById, folderStats, importSearch, importCategoryFilter]);

  const importFolderCategories = useMemo(() => {
    const set = new Set<string>();
    for (const f of folders) {
      if (activeFolderAncestorIds.has(f.id)) continue;
      const st = folderStats.get(f.id);
      set.add((f.description || '').trim() || st?.category || 'Course Folder');
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [folders, activeFolderAncestorIds, folderStats]);

  const handleLogoUpload = async (ev: React.ChangeEvent<HTMLInputElement>) => {
    const file = ev.target.files?.[0];
    ev.target.value = '';
    if (!file) return;
    try {
      const dataUrl = await validateAndCompressImage(file, 'logo');
      setCustomLogoUrl(dataUrl);
      try { window.localStorage.setItem(logoStorageKey, dataUrl); } catch { /* ignore */ }
      if (onSaveBranding) {
        await onSaveBranding({ logoUrl: dataUrl });
      }
      notify('ok', 'Creator 1:1 logo saved to your account!');
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Could not save logo.');
    }
  };

  const handleRemoveLogo = async () => {
    try { window.localStorage.removeItem(logoStorageKey); } catch { /* ignore */ }
    setCustomLogoUrl('');
    if (onSaveBranding) {
      try { await onSaveBranding({ logoUrl: '' }); } catch { /* ignore */ }
    }
    notify('ok', 'Custom logo removed.');
  };

  const handleBannerUpload = async (ev: React.ChangeEvent<HTMLInputElement>) => {
    const file = ev.target.files?.[0];
    ev.target.value = '';
    if (!file) return;
    try {
      const dataUrl = await validateAndCompressImage(file, 'banner');
      setBannerUrl(dataUrl);
      try { window.localStorage.setItem(bannerStorageKey, dataUrl); } catch { /* ignore */ }
      if (onSaveBranding) {
        await onSaveBranding({ bannerUrl: dataUrl });
      }
      notify('ok', 'Academy banner saved to your account!');
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Could not save banner.');
    }
  };

  const handleRemoveBanner = async () => {
    try { window.localStorage.removeItem(bannerStorageKey); } catch { /* ignore */ }
    setBannerUrl('');
    if (onSaveBranding) {
      try { await onSaveBranding({ bannerUrl: '' }); } catch { /* ignore */ }
    }
    notify('ok', 'Banner removed.');
  };

  const openCreateModal = (parentId: string | null) => {
    setCreateParentId(parentId);
    setNewFolderName('');
    setNewFolderDesc('');
    setNewFolderLogoUrl('');
    setShowCreateModal(true);
  };

  const handleCreateFolderIconUpload = async (ev: React.ChangeEvent<HTMLInputElement>) => {
    const file = ev.target.files?.[0];
    ev.target.value = '';
    if (!file) return;
    try {
      const dataUrl = await readFolderIconDataUrl(file);
      setNewFolderLogoUrl(dataUrl);
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Could not load folder icon.');
    }
  };

  const handleEditFolderIconUpload = async (ev: React.ChangeEvent<HTMLInputElement>) => {
    const file = ev.target.files?.[0];
    ev.target.value = '';
    if (!file) return;
    try {
      const dataUrl = await readFolderIconDataUrl(file);
      setRenameLogoUrl(dataUrl);
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Could not load folder icon.');
    }
  };

  const submitCreateFolder = async (ev: React.FormEvent) => {
    ev.preventDefault();
    const trimmed = newFolderName.trim();
    if (!trimmed) {
      notify('err', 'Please enter a folder / course name.');
      return;
    }
    await onCreateFolder({
      parentFolderId: createParentId,
      name: trimmed,
      description: newFolderDesc.trim(),
      iconKey: 'folder',
      logoUrl: newFolderLogoUrl,
      sellB2c: false,
      b2cPriceInr: 0,
      sellB2b: false,
      b2bPriceInr: 0,
      isPublished: false,
    });
    setShowCreateModal(false);
    setNewFolderName('');
    setNewFolderDesc('');
    setNewFolderLogoUrl('');
  };

  const openRenameForTarget = (target: McqMartFolderItem | null) => {
    if (!target) return;
    setRenamingFolder(target);
    setRenameValue(target.name);
    setRenameDesc(target.description || '');
    setRenameLogoUrl(target.logoUrl || '');
  };

  const submitRename = async (ev: React.FormEvent) => {
    ev.preventDefault();
    if (!renamingFolder) return;
    const trimmed = renameValue.trim();
    if (!trimmed) {
      notify('err', 'Folder name cannot be empty.');
      return;
    }
    await onUpdateFolder(renamingFolder.id, {
      name: trimmed,
      description: renameDesc.trim(),
      logoUrl: renameLogoUrl,
    });
    setRenamingFolder(null);
    setRenameValue('');
    setRenameDesc('');
    setRenameLogoUrl('');
  };

  const openImportModal = () => {
    setImportMode('tests');
    setImportSearch('');
    setImportCategoryFilter('all');
    setSelectedImportTestIds(new Set());
    setSelectedImportFolderIds(new Set());
    setExpandedImportFolderIds(new Set());
    setImportInterconnected(true);
    setShowImportModal(true);
  };

  const toggleExpandImportFolder = (fid: string) => {
    setExpandedImportFolderIds((prev) => {
      const next = new Set(prev);
      if (next.has(fid)) next.delete(fid);
      else next.add(fid);
      return next;
    });
  };

  const toggleImportTestId = (tid: string) => {
    setSelectedImportTestIds((prev) => {
      const next = new Set(prev);
      if (next.has(tid)) next.delete(tid);
      else next.add(tid);
      return next;
    });
  };

  const toggleImportFolderId = (fid: string) => {
    setSelectedImportFolderIds((prev) => {
      const next = new Set(prev);
      if (next.has(fid)) next.delete(fid);
      else next.add(fid);
      return next;
    });
  };

  const submitImportTests = async () => {
    if (!activeFolder || selectedImportTestIds.size === 0) return;
    await onImportTests(activeFolder.id, Array.from(selectedImportTestIds));
    setShowImportModal(false);
    setSelectedImportTestIds(new Set());
  };

  const submitImportFolders = async () => {
    if (!activeFolder || !onImportFolders || selectedImportFolderIds.size === 0) return;
    const selected = selectedImportFolderIds;
    const prunedIds = Array.from(selected).filter((fid) => {
      let cur = folderById.get(fid)?.parentFolderId ?? null;
      const seen = new Set<string>();
      while (cur && !seen.has(cur)) {
        seen.add(cur);
        if (selected.has(cur)) return false;
        cur = folderById.get(cur)?.parentFolderId ?? null;
      }
      return true;
    });
    await onImportFolders(activeFolder.id, prunedIds, importInterconnected);
    setShowImportModal(false);
    setSelectedImportFolderIds(new Set());
  };

  const openCreatePrivateLink = (test: {
    id: string;
    name: string;
    fullTest: McqQuestionBankFolder | null;
  }) => {
    if (privateLinkTestId === test.id) {
      setPrivateLinkTestId(null);
      setPrivateLinkGeneratedUrl('');
      return;
    }
    const priceInr = Math.round(Number(test.fullTest?.pricePaise ?? 0) / 100);
    const isPaid = test.fullTest ? (!test.fullTest.isFree && priceInr > 0) : false;
    setPrivateLinkTestId(test.id);
    setPrivateLinkMode(isPaid ? 'paid' : 'free');
    setPrivateLinkAmount(priceInr > 0 ? String(priceInr) : '49');
    setPrivateLinkValidity('lifetime');
    setPrivateLinkDays('7');
    const d = new Date(Date.now() + 24 * 60 * 60 * 1000);
    setPrivateLinkExpiresAt(new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16));
    setPrivateLinkGeneratedUrl('');
    setPrivateLinkSerial(null);
    setPrivateLinkCopied(false);
  };

  const handleGeneratePrivateLink = async (test: {
    id: string;
    name: string;
    fullTest: McqQuestionBankFolder | null;
  }) => {
    const isFree = privateLinkMode === 'free';
    const rawAmount = Math.round(Number(privateLinkAmount));
    if (!isFree && (!Number.isFinite(rawAmount) || rawAmount < 1)) {
      notify('err', 'Please enter a valid Paid amount (₹1 or more).');
      return;
    }
    let expiresIso: string | null = null;
    let daysNum: number | null = null;
    if (privateLinkValidity === 'days') {
      const parsedDays = Math.round(Number(privateLinkDays));
      if (!Number.isFinite(parsedDays) || parsedDays < 1 || parsedDays > 3650) {
        notify('err', 'Please enter a valid number of days (1 to 3650).');
        return;
      }
      daysNum = parsedDays;
    } else if (privateLinkValidity === 'period') {
      const parsed = Date.parse(privateLinkExpiresAt);
      if (!privateLinkExpiresAt || !Number.isFinite(parsed) || parsed <= Date.now() + 60_000) {
        notify('err', 'Please select a valid future expiry date and time.');
        return;
      }
      expiresIso = new Date(parsed).toISOString();
    }
    const amountNum = isFree ? 0 : Math.min(50_000, rawAmount);
    setPrivateLinkSaving(true);
    try {
      let latestTest = test.fullTest;
      let serialNum: number | null = null;
      if (onUpdateTestPricing) {
        const updated = await onUpdateTestPricing(test.id, {
          isFree,
          priceInr: amountNum,
          validityMode: privateLinkValidity,
          validityDays: daysNum,
          expiresAt: expiresIso,
        });
        if (updated && 'folder' in updated) {
          latestTest = updated.folder;
          serialNum = updated.serialNumber ?? null;
        } else if (updated) {
          latestTest = updated;
        }
      }
      const link = latestTest
        ? buildCleanTestShareUrl(latestTest, academyHandle || '', academyName)
        : `${window.location.origin}/mcq-studio?test=${encodeURIComponent(test.id)}`;
      setPrivateLinkGeneratedUrl(link);
      setPrivateLinkSerial(serialNum);
      setPrivateLinkCopied(false);
      const validLabel =
        privateLinkValidity === 'lifetime'
          ? 'Lifetime'
          : privateLinkValidity === 'days'
            ? `${daysNum} Day${daysNum === 1 ? '' : 's'}`
            : 'Custom Period';
      notify(
        'ok',
        `Private ${isFree ? 'Free' : `Paid (₹${amountNum})`} link${serialNum ? ` (#${serialNum})` : ''} created (${validLabel}) for "${test.name}"!`,
      );
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Could not create private link.');
    } finally {
      setPrivateLinkSaving(false);
    }
  };

  const copyPrivateLink = async (url: string) => {
    const ok = await copyTextSafely(url);
    if (ok) {
      setPrivateLinkCopied(true);
      notify('ok', 'Private test link copied!');
      window.setTimeout(() => setPrivateLinkCopied(false), 2500);
    } else {
      window.prompt('Copy private test link:', url);
    }
  };

  const academyInitials = useMemo(() => {
    const parts = (academyName || 'Academy').trim().split(/\s+/).filter(Boolean);
    return parts
      .slice(0, 2)
      .map((p) => p[0]?.toUpperCase() || '')
      .join('') || 'AC';
  }, [academyName]);

  const renameTargetInsideFolder =
    (selectedSubFolderId ? folderById.get(selectedSubFolderId) ?? null : null) || activeFolder;

  return (
    <div className="w-full bg-white">
      <div className="grid gap-5 lg:grid-cols-12 lg:items-start">
        {/* ================= LEFT SIDEBAR: 1:1 LOGO + ACADEMY NAME + COURSE LIST ================= */}
        <aside className="space-y-4 lg:col-span-3 xl:col-span-2 lg:h-[calc(100vh-175px)] lg:overflow-y-auto lg:pr-1">
          {/* Creator 1:1 Logo & Academy Name Card */}
          <div className="rounded-2xl border border-slate-200 bg-white p-4 text-center shadow-xs">
            <input
              ref={logoInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={handleLogoUpload}
              className="hidden"
            />
            <div className="mx-auto aspect-square w-32 max-w-full overflow-hidden rounded-2xl border-2 border-[#EDE6FF] bg-gradient-to-br from-[#F5F0FF] to-[#EDE6FF] shadow-inner flex items-center justify-center">
              {(customLogoUrl || academyLogoUrl) ? (
                <img
                  src={customLogoUrl || academyLogoUrl}
                  alt={academyName}
                  className="h-full w-full object-cover"
                />
              ) : (
                <span className="text-3xl font-black tracking-tight text-[#6D28D9]">
                  {academyInitials}
                </span>
              )}
            </div>
            <div className="mt-2.5 flex items-center justify-center gap-1.5">
              <button
                type="button"
                onClick={() => logoInputRef.current?.click()}
                className="inline-flex items-center gap-1 rounded-lg border border-[#D8C7FF] bg-[#FAF8FF] px-2.5 py-1 text-[10px] font-extrabold text-[#6D28D9] hover:bg-[#EDE6FF] cursor-pointer"
              >
                <ImagePlus className="h-3 w-3" /> {customLogoUrl || academyLogoUrl ? 'Change Logo' : 'Upload Logo'}
              </button>
              {customLogoUrl && (
                <button
                  type="button"
                  onClick={handleRemoveLogo}
                  className="rounded-lg border border-rose-200 p-1 text-rose-500 hover:bg-rose-50 cursor-pointer"
                  title="Remove Custom Logo"
                >
                  <X className="h-3 w-3" />
                </button>
              )}
            </div>
            <p className="mt-1 text-[9.5px] font-semibold text-slate-400">
              Logo: 1:1 · 150–512px · Max 300KB
            </p>
            <h2 className="mt-2 truncate text-sm font-black text-[#0B1942]" title={academyName}>
              {academyName}
            </h2>
            <p className="mt-0.5 text-[11px] font-semibold text-slate-500">
              MCQ Question Bank
            </p>
          </div>

          {/* Course List (Auto-Synced Folders) */}
          <div className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-xs">
            <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
              <h3 className="text-xs font-black uppercase tracking-wider text-[#0B1942]">
                Course List
              </h3>
              <span className="rounded-full bg-[#F5F0FF] px-2 py-0.5 text-[10px] font-black text-[#6D28D9]">
                {rootFolders.length}
              </span>
            </div>

            <div className="mt-2.5 space-y-1">
              <button
                type="button"
                onClick={() => setActiveFolderId(null)}
                className={`flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-xs font-bold transition cursor-pointer ${
                  activeFolderId === null
                    ? 'bg-[#3B5BFF] text-white shadow-xs'
                    : 'text-slate-700 hover:bg-slate-50'
                }`}
              >
                <span className="inline-flex items-center gap-2 truncate">
                  <FolderOpen className="h-3.5 w-3.5 shrink-0" />
                  <span className="truncate">All Courses</span>
                </span>
                <span
                  className={`rounded-full px-1.5 py-0.5 text-[10px] font-black ${
                    activeFolderId === null
                      ? 'bg-white/20 text-white'
                      : 'bg-slate-100 text-slate-600'
                  }`}
                >
                  {rootFolders.length}
                </span>
              </button>

              {rootFolders.length === 0 ? (
                <p className="px-2 py-4 text-center text-[11px] font-medium text-slate-400">
                  No courses yet. Create a Batch / Course to see it here automatically.
                </p>
              ) : (
                rootFolders.map((folder) => {
                  const isActive = activeRootId === folder.id;
                  const st = folderStats.get(folder.id);
                  return (
                    <button
                      key={folder.id}
                      type="button"
                      onClick={() => setActiveFolderId(folder.id)}
                      className={`flex w-full items-center justify-between gap-2 rounded-xl px-3 py-2 text-left text-xs font-bold transition cursor-pointer ${
                        isActive
                          ? 'bg-blue-50 text-[#1D5CE5] ring-1 ring-blue-200'
                          : 'text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      <span className="inline-flex min-w-0 items-center gap-2">
                        {folder.logoUrl ? (
                          <img
                            src={folder.logoUrl}
                            alt={folder.name}
                            className="h-8 w-4 shrink-0 rounded-[4px] border border-slate-200 object-cover"
                          />
                        ) : isActive ? (
                          <FolderOpen className="h-3.5 w-3.5 shrink-0 text-[#3B5BFF]" />
                        ) : (
                          <Folder className="h-3.5 w-3.5 shrink-0 text-amber-500" />
                        )}
                        <span className="truncate">{folder.name}</span>
                      </span>
                      <span className="shrink-0 rounded-full bg-white px-1.5 py-0.5 text-[10px] font-black text-slate-500 ring-1 ring-slate-200">
                        {st?.tests ?? 0}
                      </span>
                    </button>
                  );
                })
              )}
            </div>
          </div>
        </aside>

        {/* ================= RIGHT FULL-WIDTH WHITE WORKSPACE (FIXED TOP + SCROLLABLE INNER AREA) ================= */}
        <div className="flex flex-col lg:col-span-9 xl:col-span-10 lg:h-[calc(100vh-175px)] lg:overflow-hidden">
          {/* FIXED UPPER SECTION: Banner + 1:1 Ad Slot + 4 KPI Cards */}
          <div className="shrink-0 space-y-4 pb-3">
            {/* Top Row: Wider Creator Custom Banner + 1:1 Square Reserved Ad Space */}
            <div className="flex flex-col gap-4 md:flex-row md:items-end">
              {/* Creator's Own Banner (Wider) */}
              <div className="min-w-0 flex-1 space-y-1.5">
                {/* Banner Spec + Upload/Update Trigger Placed ABOVE the Banner (No Overlay on Image) */}
                <div className="flex flex-wrap items-center justify-between gap-2 px-0.5">
                  <p className="text-[10.5px] font-semibold text-slate-400">
                    Banner Spec: Recommended <strong className="text-slate-600">1200×360px</strong> (Landscape) · Min 600×180px · Max <strong className="text-slate-600">3 MB</strong> (JPG/PNG/WebP)
                  </p>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => bannerInputRef.current?.click()}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-bold text-[#3B5BFF] hover:border-[#3B5BFF] hover:bg-blue-50/50 cursor-pointer"
                    >
                      <ImagePlus className="h-3.5 w-3.5" />
                      {bannerUrl ? 'Update Banner' : 'Upload Banner'}
                    </button>
                    {bannerUrl && (
                      <button
                        type="button"
                        onClick={handleRemoveBanner}
                        className="inline-flex items-center justify-center rounded-lg border border-rose-200 bg-white p-1 text-rose-500 hover:bg-rose-50 cursor-pointer"
                        title="Remove Banner"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                <div
                  className={`relative overflow-hidden rounded-2xl border border-slate-200 h-[175px] lg:h-[190px] shadow-xs ${
                    bannerUrl
                      ? 'bg-slate-50'
                      : 'bg-gradient-to-r from-[#0B1942] via-[#3B0764] to-[#3B5BFF]'
                  }`}
                >
                  <input
                    ref={bannerInputRef}
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={handleBannerUpload}
                    className="hidden"
                  />
                  {bannerUrl ? (
                    <img
                      src={bannerUrl}
                      alt={`${academyName} Banner`}
                      className="h-full w-full object-cover object-center"
                    />
                  ) : (
                    <div className="flex h-full flex-col items-start justify-between p-5 text-white">
                      <div>
                        <span className="inline-flex items-center rounded-full bg-white/15 px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-blue-100">
                          Academy Banner
                        </span>
                        <h2 className="mt-2 text-lg font-black tracking-tight sm:text-xl">
                          {academyName}
                        </h2>
                        <p className="mt-0.5 text-xs font-medium text-blue-100/90">
                          Upload your coaching banner here to personalize your Question Bank library.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => bannerInputRef.current?.click()}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-white px-3.5 py-1.5 text-xs font-black text-[#0B1942] shadow-xs hover:bg-blue-50 cursor-pointer"
                      >
                        <ImagePlus className="h-3.5 w-3.5 text-[#3B5BFF]" /> Upload Your Banner
                      </button>
                    </div>
                  )}
                </div>
              </div>

              {/* Blank 1:1 Square Reserved Ad Space */}
              <div
                aria-label="Reserved ad space 1:1"
                className="aspect-square w-full shrink-0 rounded-2xl border border-dashed border-slate-200 bg-slate-50/40 md:w-[175px] lg:w-[190px]"
              />
            </div>

            {/* ================= 4 KPI STAT CARDS (BELOW BANNER — SCREENSHOT #2 STYLE) ================= */}
            <div className="grid grid-cols-2 gap-3.5 xl:grid-cols-4">
              <div className="flex items-center gap-3.5 rounded-2xl border border-slate-200/90 bg-white p-3.5 shadow-xs">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-[#3B5BFF]">
                  <Layers className="h-5 w-5" />
                </div>
                <div>
                  <p className="text-[11px] font-semibold text-slate-500">Total Batches</p>
                  <p className="mt-0.5 text-xl font-black text-[#0B1942]">{kpiStats.totalBatches}</p>
                </div>
              </div>

              <div className="flex items-center gap-3.5 rounded-2xl border border-slate-200/90 bg-white p-3.5 shadow-xs">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
                  <CheckCircle2 className="h-5 w-5" />
                </div>
                <div>
                  <p className="text-[11px] font-semibold text-slate-500">Active Batches</p>
                  <p className="mt-0.5 text-xl font-black text-[#0B1942]">{kpiStats.activeBatches}</p>
                </div>
              </div>

              <div className="flex items-center gap-3.5 rounded-2xl border border-slate-200/90 bg-white p-3.5 shadow-xs">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-purple-50 text-[#7C3AED]">
                  <HelpCircle className="h-5 w-5" />
                </div>
                <div>
                  <p className="text-[11px] font-semibold text-slate-500">Total MCQs</p>
                  <p className="mt-0.5 text-xl font-black text-[#0B1942]">{kpiStats.totalMcqs}</p>
                </div>
              </div>

              <div className="flex items-center gap-3.5 rounded-2xl border border-slate-200/90 bg-white p-3.5 shadow-xs">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-amber-600">
                  <ListChecks className="h-5 w-5" />
                </div>
                <div>
                  <p className="text-[11px] font-semibold text-slate-500">Tests Created</p>
                  <p className="mt-0.5 text-xl font-black text-[#0B1942]">{kpiStats.testsCreated}</p>
                </div>
              </div>
            </div>
          </div>

          {/* ================= MAIN WORKSPACE: FIXED FILTER BAR + SCROLLABLE BATCH CARDS ================= */}
          {!activeFolder ? (
            <div className="flex min-h-0 flex-1 flex-col">
              {/* FIXED: Your Batches Header + Search + Category Dropdown + Status Tabs */}
              <div className="shrink-0 space-y-3 bg-white pt-1">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-lg font-black text-[#0B1942]">Your Batches</h2>
                  <p className="text-xs font-medium text-slate-500">
                    Manage all your learning batches, courses, and folders in one place.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2.5">
                  <div className="relative min-w-[200px] sm:w-56">
                    <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                    <input
                      type="text"
                      value={batchSearch}
                      onChange={(e) => setBatchSearch(e.target.value)}
                      placeholder="Search batches..."
                      className="w-full rounded-xl border border-slate-200 bg-white py-2 pl-8 pr-3 text-xs font-medium text-slate-800 focus:border-[#3B5BFF] focus:outline-none"
                    />
                  </div>
                  <select
                    aria-label="Filter batches by category"
                    value={categoryFilter}
                    onChange={(e) => setCategoryFilter(e.target.value)}
                    className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 focus:border-[#3B5BFF] focus:outline-none cursor-pointer"
                  >
                    <option value="all">All Categories ({rootFolders.length})</option>
                    {categoryEntries.map((cat) => (
                      <option key={cat.key} value={cat.label}>
                        {cat.label} ({cat.count})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Status Tabs: All Batches | Active | Draft (Screenshot #2) */}
              <div className="flex flex-wrap items-center gap-5 border-b border-slate-200 text-xs font-bold">
                {(
                  [
                    { id: 'all', label: 'All Batches', count: kpiStats.totalBatches },
                    { id: 'active', label: 'Active', count: kpiStats.activeBatches },
                    { id: 'draft', label: 'Draft', count: kpiStats.draftBatches },
                  ] as const
                ).map((t) => {
                  const isSel = statusFilter === t.id;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setStatusFilter(t.id)}
                      className={`inline-flex items-center gap-1.5 border-b-2 pb-2.5 transition cursor-pointer ${
                        isSel
                          ? 'border-[#3B5BFF] text-[#3B5BFF]'
                          : 'border-transparent text-slate-500 hover:text-slate-800'
                      }`}
                    >
                      <span>{t.label}</span>
                      <span
                        className={`rounded-full px-1.5 py-0.5 text-[10px] font-black ${
                          isSel
                            ? 'bg-blue-50 text-[#3B5BFF]'
                            : 'bg-slate-100 text-slate-500'
                        }`}
                      >
                        {t.count}
                      </span>
                    </button>
                  );
                })}
              </div>
              </div>

              {/* SCROLLABLE ONLY: 3-Column Batch Cards Grid + Dashed "Create a New Batch" Card */}
              <div className="mt-4 min-h-0 flex-1 max-h-[72vh] lg:max-h-none overflow-y-auto pr-1 pb-6">
              {filteredRootFolders.length === 0 && (categoryFilter !== 'all' || statusFilter !== 'all' || batchSearch.trim()) && (
                <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-amber-200 bg-amber-50/70 px-4 py-3 text-xs">
                  <p className="font-bold text-amber-900">
                    No batches match your current filter{categoryFilter !== 'all' ? ` (Category: "${categoryFilter}")` : ''}.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setCategoryFilter('all');
                      setStatusFilter('all');
                      setBatchSearch('');
                    }}
                    className="rounded-lg bg-white px-3 py-1 font-extrabold text-[#3B5BFF] border border-blue-200 hover:bg-blue-50 cursor-pointer"
                  >
                    Reset Filters
                  </button>
                </div>
              )}
              <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
                {filteredRootFolders.map((folder, idx) => {
                  const st = folderStats.get(folder.id) ?? {
                    subFolders: 0,
                    tests: 0,
                    mcqs: 0,
                    subjects: [],
                    category: 'Course Batch',
                  };
                  const headerGrad = CARD_HEADER_GRADIENTS[idx % CARD_HEADER_GRADIENTS.length];
                  return (
                    <div
                      key={folder.id}
                      className="flex flex-col justify-between overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs transition hover:border-slate-300 hover:shadow-md"
                    >
                      <div>
                        {/* Colored Gradient Top Banner with Concentric Arcs + Optional 1:2 Icon */}
                        <div
                          onClick={() => setActiveFolderId(folder.id)}
                          className={`relative overflow-hidden bg-gradient-to-r ${headerGrad} px-5 py-4 text-white cursor-pointer`}
                        >
                          <div className="pointer-events-none absolute -right-8 -top-8 h-32 w-32 rounded-full border border-white/15" />
                          <div className="pointer-events-none absolute -right-2 -top-2 h-24 w-24 rounded-full border border-white/10" />
                          <div className="relative flex items-start justify-between gap-2.5">
                            <div className="flex min-w-0 items-center gap-3">
                              {folder.logoUrl && (
                                <img
                                  src={folder.logoUrl}
                                  alt={folder.name}
                                  className="h-16 w-8 shrink-0 rounded-lg border border-white/35 bg-white/15 object-cover shadow-xs"
                                />
                              )}
                              <div className="min-w-0">
                                <h3 className="truncate text-xl font-black tracking-tight">
                                  {folder.name}
                                </h3>
                                <p className="mt-0.5 truncate text-xs font-medium text-white/85">
                                  {st.category}
                                </p>
                              </div>
                            </div>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={(e) => {
                                e.stopPropagation();
                                void onUpdateFolder(folder.id, { isPublished: !folder.isPublished });
                              }}
                              title="Click to switch Active / Draft"
                              className={`shrink-0 rounded-full px-2.5 py-0.5 text-[10.5px] font-extrabold shadow-xs transition cursor-pointer ${
                                folder.isPublished
                                  ? 'bg-white text-emerald-700 hover:bg-emerald-50'
                                  : 'bg-amber-50 text-amber-800 hover:bg-amber-100'
                              }`}
                            >
                              {folder.isPublished ? 'Active' : 'Draft'}
                            </button>
                          </div>
                        </div>

                        {/* White Card Body */}
                        <div className="p-5">
                          <h4 className="truncate text-sm font-black text-[#0B1942]">
                            {folder.description || folder.name}
                          </h4>
                          <p className="mt-0.5 text-[11.5px] font-medium text-slate-500">
                            {st.subFolders > 0 ? `${st.subFolders} sub-folder${st.subFolders === 1 ? '' : 's'} · ` : ''}
                            {st.subjects.length} subject{st.subjects.length === 1 ? '' : 's'}
                          </p>

                          {/* Subject Pills */}
                          <div className="mt-3 flex min-h-[26px] flex-wrap items-center gap-1.5">
                            {st.subjects.length > 0 ? (
                              st.subjects.slice(0, 4).map((subj) => (
                                <span
                                  key={subj}
                                  className="rounded-md border border-slate-200/80 bg-slate-50 px-2 py-0.5 text-[10.5px] font-semibold text-slate-600"
                                >
                                  {subj}
                                </span>
                              ))
                            ) : (
                              <span className="rounded-md border border-dashed border-slate-200 px-2 py-0.5 text-[10.5px] font-medium text-slate-400">
                                Ready for tests &amp; MCQs
                              </span>
                            )}
                            {st.subjects.length > 4 && (
                              <span className="text-[10.5px] font-bold text-slate-400">
                                +{st.subjects.length - 4}
                              </span>
                            )}
                          </div>

                          {/* 3-Column Metrics Row: MCQs | Tests | Subjects */}
                          <div className="mt-4 grid grid-cols-3 gap-2 border-t border-slate-100 pt-3.5">
                            <div>
                              <p className="text-base font-black text-[#0B1942]">{st.mcqs}</p>
                              <p className="text-[11px] font-medium text-slate-500">MCQs</p>
                            </div>
                            <div>
                              <p className="text-base font-black text-[#0B1942]">{st.tests}</p>
                              <p className="text-[11px] font-medium text-slate-500">Tests</p>
                            </div>
                            <div>
                              <p className="text-base font-black text-[#0B1942]">{st.subjects.length}</p>
                              <p className="text-[11px] font-medium text-slate-500">Subjects</p>
                            </div>
                          </div>
                        </div>
                      </div>

                      {/* Bottom Action Row: Manage Batch + Edit + Delete */}
                      <div className="flex items-center gap-2 px-5 pb-4">
                        <button
                          type="button"
                          onClick={() => setActiveFolderId(folder.id)}
                          className="flex-1 rounded-xl border border-slate-200 bg-white py-2 text-xs font-extrabold text-[#0B1942] transition hover:border-[#3B5BFF] hover:bg-blue-50/40 hover:text-[#3B5BFF] cursor-pointer"
                        >
                          Enter Batch
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => openRenameForTarget(folder)}
                          className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 hover:text-[#0B1942] cursor-pointer"
                          title="Rename Batch / Folder"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => {
                            if (
                              window.confirm(
                                `Delete batch/folder "${folder.name}" (${st.subFolders} sub-folder(s), ${st.tests} linked test(s))? Original tests in Test List remain safe.`,
                              )
                            ) {
                              void onDeleteFolder(folder.id);
                            }
                          }}
                          className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-rose-200 bg-white text-rose-500 hover:bg-rose-50 cursor-pointer"
                          title="Delete Batch / Folder"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}

                {/* Dashed "Create a New Batch" Card (Screenshot #1) */}
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => openCreateModal(null)}
                  className="flex min-h-[290px] flex-col items-center justify-center rounded-2xl border-2 border-dashed border-slate-300 bg-white p-6 text-center transition hover:border-[#3B5BFF] hover:bg-blue-50/20 cursor-pointer"
                >
                  <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-indigo-50 text-[#3B5BFF]">
                    <Plus className="h-6 w-6" />
                  </div>
                  <h3 className="mt-3.5 text-sm font-black text-[#0B1942]">
                    Create a New Batch
                  </h3>
                  <p className="mt-1 max-w-[210px] text-xs font-medium text-slate-500">
                    Set up your batch / course / folder and start adding your MCQs.
                  </p>
                  <span className="mt-3 inline-flex items-center gap-1 text-xs font-extrabold text-[#3B5BFF]">
                    + Create Batch / Folder
                  </span>
                </button>
              </div>
              </div>
            </div>
          ) : (
            /* ================= INSIDE OPENED FOLDER VIEW (FIXED HEADER + SCROLLABLE SUB-FOLDERS & TESTS) ================= */
            <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white">
              {/* FIXED Back Button + Breadcrumb + Action Buttons */}
              <div className="shrink-0 flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-4">
                <div className="flex min-w-0 items-center gap-3">
                  <button
                    type="button"
                    onClick={() => setActiveFolderId(activeFolder.parentFolderId || null)}
                    className="inline-flex shrink-0 items-center gap-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-extrabold text-[#0B1942] hover:border-[#3B5BFF] hover:bg-blue-50 hover:text-[#3B5BFF] cursor-pointer"
                    title={activeFolder.parentFolderId ? 'Go back to parent folder' : 'Back to All Batches'}
                  >
                    <ArrowLeft className="h-3.5 w-3.5" /> Back
                  </button>
                  {activeFolder.logoUrl && (
                    <img
                      src={activeFolder.logoUrl}
                      alt={activeFolder.name}
                      className="h-12 w-6 shrink-0 rounded-md border border-slate-200 object-cover"
                    />
                  )}
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1 text-[11px] font-bold text-slate-500">
                      <button
                        type="button"
                        onClick={() => setActiveFolderId(null)}
                        className="inline-flex items-center gap-1 text-[#3B5BFF] hover:underline cursor-pointer"
                      >
                        <ArrowLeft className="h-3 w-3" /> All Batches
                      </button>
                      {breadcrumbs.map((crumb, idx) => (
                        <React.Fragment key={crumb.id}>
                          <ChevronRight className="h-3 w-3 text-slate-400" />
                          <button
                            type="button"
                            onClick={() => setActiveFolderId(crumb.id)}
                            className={`truncate max-w-[160px] cursor-pointer ${
                              idx === breadcrumbs.length - 1
                                ? 'font-black text-[#0B1942]'
                                : 'hover:text-[#3B5BFF]'
                            }`}
                          >
                            {crumb.name}
                          </button>
                        </React.Fragment>
                      ))}
                    </div>
                    <h2 className="mt-1 truncate text-lg font-black text-[#0B1942]">
                      {activeFolder.name}
                    </h2>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => {
                      const nextSynced = activeFolder.iconKey !== 'folder:sync';
                      void onUpdateFolder(activeFolder.id, { iconKey: nextSynced ? 'folder:sync' : 'folder' });
                    }}
                    title="Interconnected Auto-Sync: When ON, adding/removing a test here automatically syncs to all other interconnected copies of this folder."
                    className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-extrabold transition cursor-pointer disabled:opacity-60 ${
                      activeFolder.iconKey === 'folder:sync'
                        ? 'border-emerald-300 bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                        : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    <Link2 className="h-3.5 w-3.5" />
                    {activeFolder.iconKey === 'folder:sync' ? 'Interconnected: ON' : 'Interconnected: OFF'}
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => openCreateModal(activeFolder.id)}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#7C3AED] px-3.5 py-2 text-xs font-extrabold text-white shadow-xs hover:bg-[#6D28D9] disabled:opacity-60 cursor-pointer"
                  >
                    <FolderPlus className="h-3.5 w-3.5" /> Create Folder
                  </button>
                  <button
                    type="button"
                    disabled={busy || !renameTargetInsideFolder}
                    onClick={() => openRenameForTarget(renameTargetInsideFolder)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs font-extrabold text-[#0B1942] hover:bg-slate-100 disabled:opacity-60 cursor-pointer"
                  >
                    <Edit3 className="h-3.5 w-3.5" />
                    {selectedSubFolderId && renameTargetInsideFolder
                      ? `Edit "${renameTargetInsideFolder.name}"`
                      : 'Edit Folder'}
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={openImportModal}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#1D5CE5] px-3.5 py-2 text-xs font-extrabold text-white shadow-xs hover:bg-[#174BC2] disabled:opacity-60 cursor-pointer"
                  >
                    <Download className="h-3.5 w-3.5" /> Import Test / Folder
                  </button>
                  <button
                    type="button"
                    disabled={busy || !renameTargetInsideFolder}
                    onClick={() => {
                      if (!renameTargetInsideFolder) return;
                      const st = folderStats.get(renameTargetInsideFolder.id);
                      if (
                        window.confirm(
                          `Delete folder "${renameTargetInsideFolder.name}" (${st?.subFolders ?? 0} sub-folder(s), ${st?.tests ?? 0} linked test(s))? Deleted folders stay in MCQ Bin for 1 day.`,
                        )
                      ) {
                        const targetId = renameTargetInsideFolder.id;
                        const nextParentId = targetId === activeFolder.id ? (activeFolder.parentFolderId || null) : activeFolder.id;
                        void onDeleteFolder(targetId).then(() => {
                          if (targetId === activeFolder.id) setActiveFolderId(nextParentId);
                        });
                      }
                    }}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs font-extrabold text-rose-600 hover:bg-rose-100 disabled:opacity-60 cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    {selectedSubFolderId && renameTargetInsideFolder ? 'Delete Selected' : 'Delete Folder'}
                  </button>
                </div>
              </div>

              {/* SCROLLABLE ONLY: Sub-Folders & Tests inside this Folder */}
              <div className="min-h-0 flex-1 max-h-[72vh] lg:max-h-none overflow-y-auto px-5 py-4 space-y-5">
              {/* Sub-Folders inside this Folder */}
              {childFolders.length > 0 && (
                <div className="space-y-2.5">
                  <p className="text-[11px] font-black uppercase tracking-wider text-slate-500">
                    Sub-Folders ({childFolders.length}) — click to select or Open
                  </p>
                  <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                    {childFolders.map((sub) => {
                      const st = folderStats.get(sub.id);
                      const isSelected = selectedSubFolderId === sub.id;
                      return (
                        <div
                          key={sub.id}
                          onClick={() =>
                            setSelectedSubFolderId((cur) => (cur === sub.id ? null : sub.id))
                          }
                          onDoubleClick={() => setActiveFolderId(sub.id)}
                          className={`flex items-center justify-between gap-2 rounded-2xl border p-3.5 transition cursor-pointer ${
                            isSelected
                              ? 'border-[#3B5BFF] bg-blue-50/40 ring-1 ring-blue-200'
                              : 'border-slate-200 bg-white hover:border-blue-300'
                          }`}
                        >
                          <div className="flex min-w-0 items-center gap-2.5">
                            {sub.logoUrl ? (
                              <img
                                src={sub.logoUrl}
                                alt={sub.name}
                                className="h-10 w-5 shrink-0 rounded-md border border-slate-200 object-cover"
                              />
                            ) : (
                              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-amber-600">
                                <Folder className="h-4 w-4" />
                              </div>
                            )}
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5">
                                <p className="truncate text-xs font-black text-[#0B1942]">
                                  {sub.name}
                                </p>
                                {sub.iconKey === 'folder:sync' && (
                                  <span
                                    title="Interconnected Auto-Sync ON"
                                    className="inline-flex shrink-0 items-center gap-0.5 rounded-full bg-emerald-50 px-1.5 py-0.5 text-[9px] font-black text-emerald-700 border border-emerald-200"
                                  >
                                    <Link2 className="h-2.5 w-2.5" /> Sync
                                  </span>
                                )}
                              </div>
                              <p className="text-[10px] font-semibold text-slate-500">
                                {st?.subFolders ?? 0} Sub · {st?.tests ?? 0} Tests · {st?.mcqs ?? 0} MCQs
                              </p>
                            </div>
                          </div>
                          <div className="flex shrink-0 items-center gap-1">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setActiveFolderId(sub.id);
                              }}
                              className="rounded-lg bg-blue-50 px-2.5 py-1 text-[10px] font-black text-[#1D5CE5] hover:bg-blue-100 cursor-pointer"
                            >
                              Open
                            </button>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={(e) => {
                                e.stopPropagation();
                                if (
                                  window.confirm(
                                    `Delete sub-folder "${sub.name}" (${st?.subFolders ?? 0} sub-folder(s), ${st?.tests ?? 0} linked test(s))?`,
                                  )
                                ) {
                                  void onDeleteFolder(sub.id);
                                }
                              }}
                              className="rounded-lg p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600 cursor-pointer"
                              title="Delete Sub-Folder"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Tests inside this Folder — with Manage, Preview Test, Share Private Link, Remove */}
              <div className="space-y-2.5">
                <p className="text-[11px] font-black uppercase tracking-wider text-slate-500">
                  Tests in this Folder ({activeFolderTests.length})
                </p>

                {activeFolderTests.length === 0 ? (
                  <div className="rounded-2xl border-2 border-dashed border-slate-200 bg-slate-50/70 p-6 text-center">
                    <p className="text-xs font-bold text-slate-600">
                      No tests inside &ldquo;{activeFolder.name}&rdquo; yet.
                    </p>
                    <p className="mt-1 text-[11px] font-medium text-slate-500">
                      Click <strong>Import Test</strong> above to bring tests from your Test List, or create a new test in <strong>Create MCQ</strong> / <strong>Create MCQ by AI</strong>.
                    </p>
                  </div>
                ) : (
                  <div className="divide-y divide-slate-100 rounded-2xl border border-slate-200 bg-white">
                    {activeFolderTests.map((t) => {
                      const isLinkOpen = privateLinkTestId === t.id;
                      const validityDaysNum = Math.max(1, Math.round(Number(privateLinkDays) || 1));
                      const validityText =
                        privateLinkValidity === 'lifetime'
                          ? 'Valid Lifetime'
                          : privateLinkValidity === 'days'
                            ? `Valid for ${validityDaysNum} Day${validityDaysNum === 1 ? '' : 's'}`
                            : `Valid till ${new Date(privateLinkExpiresAt).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}`;
                      const shareText = `${t.name} (${privateLinkMode === 'free' ? 'Free Test' : `₹${privateLinkAmount}`} · ${validityText}) — Attempt here: ${privateLinkGeneratedUrl}`;
                      return (
                      <div key={t.id} className="px-4 py-3.5 space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <div className="flex min-w-0 items-center gap-3">
                            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-[#1D5CE5]">
                              <FileText className="h-4 w-4" />
                            </div>
                            <div className="min-w-0">
                              <p className="truncate text-xs font-black text-[#0B1942]">{t.name}</p>
                              <p className="text-[11px] font-semibold text-slate-500">
                                {t.examLevel ? `${t.examLevel} · ` : ''}
                                {t.subject} · {t.questionCount} MCQs
                                {t.durationMinutes ? ` · ${t.durationMinutes} min` : ''}
                              </p>
                            </div>
                          </div>

                          <div className="flex flex-wrap shrink-0 items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => onOpenTestEditor(t.id)}
                              className="inline-flex items-center gap-1 rounded-lg bg-[#7C3AED] px-3 py-1.5 text-[11px] font-extrabold text-white hover:bg-[#6D28D9] cursor-pointer"
                            >
                              <Edit3 className="h-3 w-3" /> Manage
                            </button>
                            <button
                              type="button"
                              onClick={() => onPreviewTest(t.id)}
                              className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-[11px] font-extrabold text-emerald-700 hover:bg-emerald-100 cursor-pointer"
                            >
                              <Eye className="h-3 w-3" /> Preview Test
                            </button>
                            <button
                              type="button"
                              onClick={() => openCreatePrivateLink(t)}
                              className={`inline-flex items-center gap-1 rounded-lg border px-3 py-1.5 text-[11px] font-extrabold transition cursor-pointer ${
                                isLinkOpen
                                  ? 'border-[#1D5CE5] bg-[#1D5CE5] text-white'
                                  : 'border-blue-200 bg-blue-50 text-[#1D5CE5] hover:bg-blue-100'
                              }`}
                            >
                              <Link2 className="h-3 w-3" /> Create Private Link
                            </button>
                            {folders.filter((f) => f.id !== activeFolder.id).length > 0 && (
                              <>
                                <select
                                  aria-label="Copy test to another section"
                                  defaultValue=""
                                  disabled={busy}
                                  onChange={(e) => {
                                    const targetId = e.target.value;
                                    e.target.value = '';
                                    if (!targetId) return;
                                    const targetFolder = folders.find((f) => f.id === targetId);
                                    void (async () => {
                                      const imported = await onImportTests(targetId, [t.id]);
                                      if (imported === false) return;
                                      notify('ok', `Copied "${t.name}" to "${targetFolder?.name || 'selected folder'}".`);
                                    })();
                                  }}
                                  className="rounded-lg border border-emerald-200 bg-emerald-50/70 px-2.5 py-1.5 text-[11px] font-bold text-emerald-800 hover:border-emerald-400 disabled:opacity-50 cursor-pointer"
                                  title="Copy this test to another section / folder (keeps it here too)"
                                >
                                  <option value="">Copy to section…</option>
                                  {folders
                                    .filter((f) => f.id !== activeFolder.id)
                                    .map((f) => (
                                      <option key={f.id} value={f.id}>
                                        {f.name}
                                      </option>
                                    ))}
                                </select>
                                <select
                                  aria-label="Move test to another section"
                                  defaultValue=""
                                  disabled={busy}
                                  onChange={(e) => {
                                    const targetId = e.target.value;
                                    e.target.value = '';
                                    if (!targetId) return;
                                    const targetFolder = folders.find((f) => f.id === targetId);
                                    void (async () => {
                                      const imported = await onImportTests(targetId, [t.id]);
                                      if (imported === false) return;
                                      await onRemoveTestFromFolder(activeFolder.id, t.id);
                                      notify('ok', `Moved "${t.name}" to "${targetFolder?.name || 'selected folder'}".`);
                                    })();
                                  }}
                                  className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-bold text-slate-700 hover:border-violet-300 disabled:opacity-50 cursor-pointer"
                                  title="Move this test to another section / folder"
                                >
                                  <option value="">Move to section…</option>
                                  {folders
                                    .filter((f) => f.id !== activeFolder.id)
                                    .map((f) => (
                                      <option key={f.id} value={f.id}>
                                        {f.name}
                                      </option>
                                    ))}
                                </select>
                              </>
                            )}
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => void onRemoveTestFromFolder(activeFolder.id, t.id)}
                              className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-white px-2.5 py-1.5 text-[11px] font-bold text-rose-600 hover:bg-rose-50 disabled:opacity-50 cursor-pointer"
                              title="Remove from this folder (stays safe in Test List)"
                            >
                              <Trash2 className="h-3 w-3" /> Remove
                            </button>
                          </div>
                        </div>

                        {/* Inline Create Private Link Drawer (Free / Paid + Amount + Generated Link + Copy + Share) */}
                        {isLinkOpen && (
                          <div className="rounded-xl border border-blue-200 bg-blue-50/40 p-3.5 space-y-3">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div>
                                <p className="text-xs font-black text-[#0B1942]">
                                  Create Private Test Link (Google Form Style Class Test)
                                </p>
                                <p className="text-[11px] font-medium text-slate-600">
                                  Choose Free or Paid access for students who open this private link. Results &amp; reports appear automatically in Exam Analytics.
                                </p>
                              </div>
                              <button
                                type="button"
                                onClick={() => setPrivateLinkTestId(null)}
                                className="rounded-lg p-1 text-slate-400 hover:bg-white cursor-pointer"
                              >
                                <X className="h-3.5 w-3.5" />
                              </button>
                            </div>

                            <div className="flex flex-wrap items-center gap-2">
                              <button
                                type="button"
                                onClick={() => {
                                  setPrivateLinkMode('free');
                                  setPrivateLinkGeneratedUrl('');
                                }}
                                className={`rounded-xl border px-3.5 py-1.5 text-xs font-extrabold transition cursor-pointer ${
                                  privateLinkMode === 'free'
                                    ? 'border-emerald-600 bg-emerald-600 text-white'
                                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                                }`}
                              >
                                Free (₹0)
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setPrivateLinkMode('paid');
                                  setPrivateLinkGeneratedUrl('');
                                }}
                                className={`rounded-xl border px-3.5 py-1.5 text-xs font-extrabold transition cursor-pointer ${
                                  privateLinkMode === 'paid'
                                    ? 'border-[#7C3AED] bg-[#7C3AED] text-white'
                                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                                }`}
                              >
                                Paid (₹)
                              </button>

                              {privateLinkMode === 'paid' && (
                                <div className="flex items-center gap-1.5">
                                  <span className="text-xs font-black text-slate-700">₹</span>
                                  <input
                                    type="number"
                                    min={1}
                                    max={50000}
                                    value={privateLinkAmount}
                                    onChange={(e) => {
                                      setPrivateLinkAmount(e.target.value);
                                      setPrivateLinkGeneratedUrl('');
                                    }}
                                    placeholder="Amount"
                                    className="w-24 rounded-xl border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-black text-slate-900 focus:border-[#7C3AED] focus:outline-none"
                                  />
                                </div>
                              )}

                              <button
                                type="button"
                                disabled={privateLinkSaving}
                                onClick={() => void handleGeneratePrivateLink(t)}
                                className="inline-flex items-center gap-1.5 rounded-xl bg-[#1D5CE5] px-4 py-1.5 text-xs font-extrabold text-white shadow-xs hover:bg-[#174BC2] disabled:opacity-60 cursor-pointer"
                              >
                                <Link2 className="h-3.5 w-3.5" />
                                {privateLinkSaving ? 'Creating...' : 'Generate Link'}
                              </button>
                            </div>

                            {/* Link Validity Selector: Time Period / Valid for Days / Lifetime */}
                            <div className="space-y-2 pt-0.5">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="text-[11px] font-extrabold text-slate-600">Link Validity:</span>
                                {(
                                  [
                                    { id: 'period', label: 'Valid for Time Period' },
                                    { id: 'days', label: 'Valid for Days' },
                                    { id: 'lifetime', label: 'Valid for Lifetime' },
                                  ] as const
                                ).map((opt) => (
                                  <button
                                    key={opt.id}
                                    type="button"
                                    onClick={() => {
                                      setPrivateLinkValidity(opt.id);
                                      setPrivateLinkGeneratedUrl('');
                                    }}
                                    className={`rounded-lg border px-2.5 py-1 text-[11px] font-extrabold transition cursor-pointer ${
                                      privateLinkValidity === opt.id
                                        ? 'border-[#1D5CE5] bg-[#1D5CE5] text-white'
                                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                                    }`}
                                  >
                                    {opt.label}
                                  </button>
                                ))}
                                {privateLinkValidity === 'period' && (
                                  <input
                                    type="datetime-local"
                                    value={privateLinkExpiresAt}
                                    onChange={(e) => {
                                      setPrivateLinkExpiresAt(e.target.value);
                                      setPrivateLinkGeneratedUrl('');
                                    }}
                                    className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-bold text-slate-800 focus:border-[#1D5CE5] focus:outline-none"
                                  />
                                )}
                              </div>

                              {privateLinkValidity === 'days' && (
                                <div className="flex flex-wrap items-center gap-2 rounded-lg border border-blue-200 bg-white px-3 py-2">
                                  <span className="text-[11px] font-extrabold text-slate-700">Set Days:</span>
                                  <input
                                    type="number"
                                    min={1}
                                    max={3650}
                                    value={privateLinkDays}
                                    onChange={(e) => {
                                      setPrivateLinkDays(e.target.value);
                                      setPrivateLinkGeneratedUrl('');
                                    }}
                                    placeholder="Days"
                                    className="w-20 rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-1 text-xs font-black text-slate-900 focus:border-[#1D5CE5] focus:bg-white focus:outline-none"
                                  />
                                  <span className="text-[11px] font-bold text-slate-500">
                                    {validityDaysNum === 1 ? 'Day' : 'Days'}
                                  </span>
                                  <div className="flex flex-wrap items-center gap-1">
                                    {[1, 3, 7, 15, 30].map((d) => (
                                      <button
                                        key={d}
                                        type="button"
                                        onClick={() => {
                                          setPrivateLinkDays(String(d));
                                          setPrivateLinkGeneratedUrl('');
                                        }}
                                        className={`rounded-md border px-2 py-0.5 text-[10.5px] font-extrabold transition cursor-pointer ${
                                          Number(privateLinkDays) === d
                                            ? 'border-[#1D5CE5] bg-blue-50 text-[#1D5CE5]'
                                            : 'border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100'
                                        }`}
                                      >
                                        {d}d
                                      </button>
                                    ))}
                                  </div>
                                </div>
                              )}
                            </div>

                            {privateLinkGeneratedUrl && (
                              <div className="space-y-2 pt-1">
                                <div className="flex flex-wrap items-center gap-2 text-[11px] font-extrabold">
                                  {privateLinkSerial !== null && (
                                    <span className="rounded-full bg-[#0B1942] px-2.5 py-0.5 text-white">
                                      Serial #{privateLinkSerial}
                                    </span>
                                  )}
                                  <span className="rounded-full bg-blue-100 px-2.5 py-0.5 text-blue-800">
                                    {privateLinkValidity === 'lifetime'
                                      ? 'Valid for Lifetime'
                                      : privateLinkValidity === 'days'
                                        ? `Valid for ${validityDaysNum} ${validityDaysNum === 1 ? 'Day' : 'Days'}`
                                        : `Valid till ${new Date(privateLinkExpiresAt).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}`}
                                  </span>
                                  <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-amber-800">
                                    1 Attempt / Email ID
                                  </span>
                                </div>
                                <div className="flex flex-wrap items-center gap-2">
                                  <input
                                    type="text"
                                    readOnly
                                    value={privateLinkGeneratedUrl}
                                    onFocus={(e) => e.currentTarget.select()}
                                    className="min-w-[200px] flex-1 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800"
                                  />
                                  <button
                                    type="button"
                                    onClick={() => void copyPrivateLink(privateLinkGeneratedUrl)}
                                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#0B1942] px-3.5 py-2 text-xs font-extrabold text-white hover:bg-slate-800 cursor-pointer"
                                  >
                                    {privateLinkCopied ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
                                    {privateLinkCopied ? 'Copied!' : 'Copy'}
                                  </button>
                                </div>
                                <div className="flex flex-wrap items-center gap-2">
                                  <a
                                    href={`https://wa.me/?text=${encodeURIComponent(shareText)}`}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#25D366] px-3.5 py-1.5 text-xs font-extrabold text-white hover:opacity-90"
                                  >
                                    <Share2 className="h-3.5 w-3.5" /> Share on WhatsApp
                                  </a>
                                  <a
                                    href={`https://t.me/share/url?url=${encodeURIComponent(privateLinkGeneratedUrl)}&text=${encodeURIComponent(t.name)}`}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#229ED9] px-3.5 py-1.5 text-xs font-extrabold text-white hover:opacity-90"
                                  >
                                    <Share2 className="h-3.5 w-3.5" /> Share on Telegram
                                  </a>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      if (navigator.share) {
                                        void navigator.share({ title: t.name, text: shareText, url: privateLinkGeneratedUrl }).catch(() => {
                                          void copyTextSafely(shareText);
                                          notify('ok', 'Test link copied! Paste it in Instagram DM or Story.');
                                        });
                                      } else {
                                        void copyTextSafely(shareText);
                                        notify('ok', 'Test link copied! Paste it in Instagram DM or Story.');
                                      }
                                    }}
                                    className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#833AB4] via-[#FD1D1D] to-[#F77737] px-3.5 py-1.5 text-xs font-extrabold text-white hover:opacity-90 cursor-pointer"
                                  >
                                    <Instagram className="h-3.5 w-3.5" /> Share on Instagram
                                  </button>
                                  <a
                                    href={`mailto:?subject=${encodeURIComponent(`Private Test: ${t.name}`)}&body=${encodeURIComponent(shareText)}`}
                                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#EA4335] px-3.5 py-1.5 text-xs font-extrabold text-white hover:opacity-90"
                                  >
                                    <Mail className="h-3.5 w-3.5" /> Share on Gmail
                                  </a>
                                  <a
                                    href={privateLinkGeneratedUrl}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-1.5 text-xs font-extrabold text-slate-800 hover:bg-slate-50"
                                  >
                                    <ExternalLink className="h-3.5 w-3.5" /> Open in New Tab
                                  </a>
                                </div>
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
            </div>
          )}
        </div>
      </div>

      {/* ================= CREATE COURSE / BATCH / FOLDER MODAL ================= */}
      {showCreateModal && (
        <div
          onClick={(e) => { if (e.target === e.currentTarget && !busy) setShowCreateModal(false); }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs"
        >
          <form
            onSubmit={submitCreateFolder}
            className="w-full max-w-md rounded-3xl border border-slate-200 bg-white p-5 shadow-xl space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-black text-[#0B1942]">
                {createParentId ? 'Create Sub-Folder' : 'Create Course / Batch / Folder'}
              </h3>
              <button
                type="button"
                onClick={() => setShowCreateModal(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="space-y-3">
              <div>
                <label className="block text-xs font-extrabold text-[#0B1942]">
                  {createParentId ? 'Folder Name *' : 'Course / Batch / Folder Name *'}
                </label>
                <input
                  type="text"
                  autoFocus
                  required
                  value={newFolderName}
                  onChange={(e) => setNewFolderName(e.target.value)}
                  placeholder={createParentId ? 'e.g. Chapter 1, Mock Set A' : 'e.g. Class 6, SSC CGL 2026, Diploma'}
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-bold text-slate-900 focus:border-[#3B5BFF] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-extrabold text-[#0B1942]">
                  Category / Exam Type (Optional)
                </label>
                <input
                  type="text"
                  value={newFolderDesc}
                  onChange={(e) => setNewFolderDesc(e.target.value)}
                  placeholder="e.g. School Entrance, Competitive Exam, SSC / Banking"
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-medium text-slate-900 focus:border-[#3B5BFF] focus:outline-none"
                />
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {CATEGORY_PRESETS.map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setNewFolderDesc(preset)}
                      className={`rounded-full border px-2 py-0.5 text-[10px] font-bold transition cursor-pointer ${
                        newFolderDesc.trim().toLowerCase() === preset.toLowerCase()
                          ? 'border-[#3B5BFF] bg-blue-50 text-[#3B5BFF]'
                          : 'border-slate-200 bg-slate-50 text-slate-600 hover:border-slate-300'
                      }`}
                    >
                      {preset}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <label className="block text-xs font-extrabold text-[#0B1942]">
                  Folder Image / Icon (Optional · 1:2 Ratio · Max 50 KB)
                </label>
                <div className="mt-1.5 flex items-center gap-3 rounded-xl border border-dashed border-slate-300 bg-slate-50/70 p-3">
                  <div className="flex h-16 w-8 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-slate-200 bg-white">
                    {newFolderLogoUrl ? (
                      <img
                        src={newFolderLogoUrl}
                        alt="Folder icon preview"
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <ImagePlus className="h-3.5 w-3.5 text-slate-400" />
                    )}
                  </div>
                  <div className="min-w-0 flex-1 space-y-1">
                    <p className="text-[11px] font-semibold text-slate-600">
                      Upload 1:2 vertical icon/image (JPG, PNG, WebP · max 50 KB)
                    </p>
                    <div className="flex flex-wrap items-center gap-2">
                      <label className="inline-flex items-center gap-1 rounded-lg bg-[#3B5BFF] px-2.5 py-1 text-[11px] font-extrabold text-white hover:bg-[#2E4CE0] cursor-pointer">
                        <ImagePlus className="h-3 w-3" />
                        {newFolderLogoUrl ? 'Change Image' : 'Upload Image'}
                        <input
                          type="file"
                          accept="image/jpeg,image/png,image/webp"
                          onChange={handleCreateFolderIconUpload}
                          className="hidden"
                        />
                      </label>
                      {newFolderLogoUrl && (
                        <button
                          type="button"
                          onClick={() => setNewFolderLogoUrl('')}
                          className="rounded-lg border border-rose-200 bg-white px-2.5 py-1 text-[11px] font-bold text-rose-600 hover:bg-rose-50 cursor-pointer"
                        >
                          Remove
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setShowCreateModal(false)}
                className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-bold text-slate-600 hover:bg-slate-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busy}
                className="rounded-xl bg-[#3B5BFF] px-4 py-2 text-xs font-black text-white hover:bg-[#2E4CE0] disabled:opacity-60 cursor-pointer"
              >
                {busy ? 'Creating...' : 'Create'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* ================= EDIT BATCH / FOLDER MODAL (NAME + CATEGORY + 1:2 ICON) ================= */}
      {renamingFolder && (
        <div
          onClick={(e) => { if (e.target === e.currentTarget && !busy) setRenamingFolder(null); }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs"
        >
          <form
            onSubmit={submitRename}
            className="w-full max-w-md rounded-3xl border border-slate-200 bg-white p-5 shadow-xl space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-black text-[#0B1942]">Edit Batch / Folder</h3>
              <button
                type="button"
                onClick={() => setRenamingFolder(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="space-y-3">
              <div>
                <label className="block text-xs font-extrabold text-[#0B1942]">Folder / Batch Name *</label>
                <input
                  type="text"
                  autoFocus
                  required
                  value={renameValue}
                  onChange={(e) => setRenameValue(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-bold text-slate-900 focus:border-[#3B5BFF] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-extrabold text-[#0B1942]">
                  Category / Exam Type (Optional)
                </label>
                <input
                  type="text"
                  value={renameDesc}
                  onChange={(e) => setRenameDesc(e.target.value)}
                  placeholder="e.g. School Entrance, Competitive Exam, SSC / Banking"
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-medium text-slate-900 focus:border-[#3B5BFF] focus:outline-none"
                />
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {CATEGORY_PRESETS.map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setRenameDesc(preset)}
                      className={`rounded-full border px-2 py-0.5 text-[10px] font-bold transition cursor-pointer ${
                        renameDesc.trim().toLowerCase() === preset.toLowerCase()
                          ? 'border-[#3B5BFF] bg-blue-50 text-[#3B5BFF]'
                          : 'border-slate-200 bg-slate-50 text-slate-600 hover:border-slate-300'
                      }`}
                    >
                      {preset}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <label className="block text-xs font-extrabold text-[#0B1942]">
                  Folder Image / Icon (1:2 Ratio · Max 50 KB)
                </label>
                <div className="mt-1.5 flex items-center gap-3 rounded-xl border border-dashed border-slate-300 bg-slate-50/70 p-3">
                  <div className="flex h-16 w-8 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-slate-200 bg-white">
                    {renameLogoUrl ? (
                      <img
                        src={renameLogoUrl}
                        alt="Folder icon preview"
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <ImagePlus className="h-3.5 w-3.5 text-slate-400" />
                    )}
                  </div>
                  <div className="min-w-0 flex-1 space-y-1">
                    <p className="text-[11px] font-semibold text-slate-600">
                      Upload 1:2 vertical icon/image (JPG, PNG, WebP · max 50 KB)
                    </p>
                    <div className="flex flex-wrap items-center gap-2">
                      <label className="inline-flex items-center gap-1 rounded-lg bg-[#3B5BFF] px-2.5 py-1 text-[11px] font-extrabold text-white hover:bg-[#2E4CE0] cursor-pointer">
                        <ImagePlus className="h-3 w-3" />
                        {renameLogoUrl ? 'Change Image' : 'Upload Image'}
                        <input
                          type="file"
                          accept="image/jpeg,image/png,image/webp"
                          onChange={handleEditFolderIconUpload}
                          className="hidden"
                        />
                      </label>
                      {renameLogoUrl && (
                        <button
                          type="button"
                          onClick={() => setRenameLogoUrl('')}
                          className="rounded-lg border border-rose-200 bg-white px-2.5 py-1 text-[11px] font-bold text-rose-600 hover:bg-rose-50 cursor-pointer"
                        >
                          Remove
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setRenamingFolder(null)}
                className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-bold text-slate-600 hover:bg-slate-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busy}
                className="rounded-xl bg-[#3B5BFF] px-4 py-2 text-xs font-black text-white hover:bg-[#2E4CE0] disabled:opacity-60 cursor-pointer"
              >
                {busy ? 'Saving...' : 'Save Changes'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* ================= IMPORT TEST / IMPORT FOLDER MODAL ================= */}
      {showImportModal && activeFolder && (
        <div
          onClick={(e) => { if (e.target === e.currentTarget && !busy) setShowImportModal(false); }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs"
        >
          <div className="flex max-h-[86vh] w-full max-w-2xl flex-col rounded-3xl border border-slate-200 bg-white p-5 shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-base font-black text-[#0B1942]">
                  Import into &ldquo;{activeFolder.name}&rdquo;
                </h3>
                <p className="text-[11px] font-medium text-slate-500">
                  Import individual tests from your Test List or reuse any existing folder across courses.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowImportModal(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Mode Switcher: Import Tests | Import Folder */}
            <div className="mt-3 grid grid-cols-2 gap-2 rounded-2xl bg-slate-100 p-1">
              <button
                type="button"
                onClick={() => {
                  setImportMode('tests');
                  setImportCategoryFilter('all');
                }}
                className={`inline-flex items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-extrabold transition cursor-pointer ${
                  importMode === 'tests'
                    ? 'bg-white text-[#0B1942] shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <FileText className="h-3.5 w-3.5 text-[#1D5CE5]" />
                Import Tests ({allTests.length})
              </button>
              <button
                type="button"
                onClick={() => {
                  setImportMode('folders');
                  setImportCategoryFilter('all');
                }}
                className={`inline-flex items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-extrabold transition cursor-pointer ${
                  importMode === 'folders'
                    ? 'bg-white text-[#0B1942] shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <FolderPlus className="h-3.5 w-3.5 text-[#7C3AED]" />
                Import Folder ({Math.max(0, folders.length - activeFolderAncestorIds.size)})
              </button>
            </div>

            {/* Search + Category Filter */}
            <div className="mt-3 flex flex-col gap-2 sm:flex-row">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={importSearch}
                  onChange={(e) => setImportSearch(e.target.value)}
                  placeholder={
                    importMode === 'tests'
                      ? 'Search Test List by name, category, or subject...'
                      : 'Search folders by name, course path, or category...'
                  }
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-xs font-semibold focus:border-[#3B5BFF] focus:bg-white focus:outline-none"
                />
              </div>
              <select
                value={importCategoryFilter}
                onChange={(e) => setImportCategoryFilter(e.target.value)}
                className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-700 focus:border-[#3B5BFF] focus:outline-none sm:w-48"
              >
                <option value="all">All Categories</option>
                {(importMode === 'tests' ? importTestCategories : importFolderCategories).map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>

            {importMode === 'folders' && (
              <label className="mt-2.5 flex items-start gap-2.5 rounded-xl border border-purple-200 bg-purple-50/70 px-3 py-2.5 text-[11px] cursor-pointer">
                <input
                  type="checkbox"
                  checked={importInterconnected}
                  onChange={(e) => setImportInterconnected(e.target.checked)}
                  className="mt-0.5 h-4 w-4 rounded border-purple-300 text-[#7C3AED] focus:ring-[#7C3AED]"
                />
                <span className="font-semibold text-purple-950">
                  <strong className="font-black">Interconnect imported folder(s) (Auto-Sync)</strong> — When checked, adding or removing a test in one copy automatically syncs to all interconnected copies. Uncheck for an independent copy.
                </span>
              </label>
            )}

            <div className="mt-3 flex-1 overflow-y-auto space-y-2 pr-1">
              {importMode === 'tests' ? (
                filteredImportTests.length === 0 ? (
                  <p className="py-8 text-center text-xs font-semibold text-slate-400">
                    No tests found matching your search/category.
                  </p>
                ) : (
                  filteredImportTests.map((t) => {
                    const alreadyIn = activeFolder.testIds.includes(t.id);
                    const checked = selectedImportTestIds.has(t.id);
                    const categoryLabel = (t.examLevel || '').trim() || 'General';
                    return (
                      <button
                        key={t.id}
                        type="button"
                        disabled={alreadyIn}
                        onClick={() => toggleImportTestId(t.id)}
                        className={`flex w-full items-center justify-between gap-3 rounded-xl border px-3 py-2.5 text-left transition ${
                          alreadyIn
                            ? 'border-emerald-200 bg-emerald-50/50 opacity-70 cursor-not-allowed'
                            : checked
                              ? 'border-[#3B5BFF] bg-blue-50/40 ring-1 ring-blue-200 cursor-pointer'
                              : 'border-slate-200 bg-white hover:bg-slate-50 cursor-pointer'
                        }`}
                      >
                        <div className="min-w-0">
                          <p className="truncate text-xs font-black text-[#0B1942]">{t.name}</p>
                          <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[10.5px] font-bold">
                            <span className="rounded-md bg-indigo-50 px-2 py-0.5 text-[#3B5BFF]">
                              Category: {categoryLabel}
                            </span>
                            {t.subject && (
                              <span className="rounded-md bg-slate-100 px-2 py-0.5 text-slate-600">
                                {t.subject}
                              </span>
                            )}
                            <span className="text-slate-500">{t.questionCount} Qs</span>
                          </div>
                        </div>
                        {alreadyIn ? (
                          <span className="shrink-0 rounded-full bg-emerald-100 px-2.5 py-0.5 text-[10px] font-black text-emerald-800">
                            Added
                          </span>
                        ) : (
                          <span
                            className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md border ${
                              checked
                                ? 'border-[#3B5BFF] bg-[#3B5BFF] text-white'
                                : 'border-slate-300 bg-white'
                            }`}
                          >
                            {checked && <Check className="h-3.5 w-3.5" />}
                          </span>
                        )}
                      </button>
                    );
                  })
                )
              ) : importableFolders.length === 0 ? (
                <p className="py-8 text-center text-xs font-semibold text-slate-400">
                  No other folders available to import.
                </p>
              ) : (() => {
                const matchedIdSet = new Set(importableFolders.map((e) => e.folder.id));
                const isFiltering = Boolean(importSearch.trim() || importCategoryFilter !== 'all');
                const visibleIdSet = new Set<string>(matchedIdSet);
                for (const id of matchedIdSet) {
                  let cur = folderById.get(id)?.parentFolderId ?? null;
                  const seen = new Set<string>();
                  while (cur && !seen.has(cur)) {
                    seen.add(cur);
                    visibleIdSet.add(cur);
                    cur = folderById.get(cur)?.parentFolderId ?? null;
                  }
                }
                const childrenByParent = new Map<string | null, McqMartFolderItem[]>();
                for (const f of folders) {
                  if (!visibleIdSet.has(f.id)) continue;
                  const pid = f.parentFolderId && visibleIdSet.has(f.parentFolderId) ? f.parentFolderId : null;
                  const list = childrenByParent.get(pid) ?? [];
                  list.push(f);
                  childrenByParent.set(pid, list);
                }
                const renderTreeNodes = (parentId: string | null, depth: number): React.ReactNode => {
                  const nodes = childrenByParent.get(parentId) ?? [];
                  return nodes.map((folder) => {
                    const kids = childrenByParent.get(folder.id) ?? [];
                    const hasKids = kids.length > 0;
                    const isExpanded = isFiltering || expandedImportFolderIds.has(folder.id);
                    const isBlockedSelfOrAncestor = activeFolderAncestorIds.has(folder.id);
                    const checked = selectedImportFolderIds.has(folder.id);
                    const st = folderStats.get(folder.id);
                    const catLabel = (folder.description || '').trim();
                    return (
                      <div key={folder.id} className="space-y-1">
                        <div
                          style={{ marginLeft: `${depth * 18}px` }}
                          className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2 transition ${
                            checked
                              ? 'border-[#7C3AED] bg-purple-50/50 ring-1 ring-purple-200'
                              : 'border-slate-200 bg-white hover:bg-slate-50'
                          }`}
                        >
                          <div className="flex min-w-0 flex-1 items-center gap-2">
                            {hasKids ? (
                              <button
                                type="button"
                                onClick={() => toggleExpandImportFolder(folder.id)}
                                className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-slate-500 hover:bg-slate-200/70 cursor-pointer"
                                title={isExpanded ? 'Collapse sub-folders' : 'Expand sub-folders'}
                              >
                                {isExpanded ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
                              </button>
                            ) : (
                              <span className="h-6 w-6 shrink-0" />
                            )}
                            <div
                              onClick={() => {
                                if (!isBlockedSelfOrAncestor) toggleImportFolderId(folder.id);
                                else if (hasKids) toggleExpandImportFolder(folder.id);
                              }}
                              className="flex min-w-0 flex-1 items-center gap-2 cursor-pointer"
                            >
                              <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-amber-50 text-amber-600">
                                <Folder className="h-3.5 w-3.5" />
                              </div>
                              <div className="min-w-0">
                                <p className="truncate text-xs font-black text-[#0B1942]">{folder.name}</p>
                                <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-bold text-slate-500">
                                  {catLabel && (
                                    <span className="rounded bg-purple-50 px-1.5 py-0.5 text-[#7C3AED]">{catLabel}</span>
                                  )}
                                  <span>{st?.tests ?? folder.testIds.length} Test(s)</span>
                                  {hasKids && <span>· {kids.length} Sub-folder(s)</span>}
                                  {folder.iconKey === 'folder:sync' && (
                                    <span className="text-emerald-700">· Interconnected</span>
                                  )}
                                </div>
                              </div>
                            </div>
                          </div>

                          {!isBlockedSelfOrAncestor ? (
                            <button
                              type="button"
                              onClick={() => toggleImportFolderId(folder.id)}
                              className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md border cursor-pointer ${
                                checked
                                  ? 'border-[#7C3AED] bg-[#7C3AED] text-white'
                                  : 'border-slate-300 bg-white'
                              }`}
                            >
                              {checked && <Check className="h-3.5 w-3.5" />}
                            </button>
                          ) : (
                            <span className="shrink-0 rounded-md bg-slate-100 px-2 py-0.5 text-[9.5px] font-bold text-slate-400">
                              Current
                            </span>
                          )}
                        </div>
                        {hasKids && isExpanded && (
                          <div className="space-y-1">{renderTreeNodes(folder.id, depth + 1)}</div>
                        )}
                      </div>
                    );
                  });
                };
                return <div className="space-y-1.5">{renderTreeNodes(null, 0)}</div>;
              })()}
            </div>

            <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3">
              <span className="text-xs font-bold text-slate-500">
                {importMode === 'tests'
                  ? `${selectedImportTestIds.size} test${selectedImportTestIds.size === 1 ? '' : 's'} selected`
                  : `${selectedImportFolderIds.size} folder${selectedImportFolderIds.size === 1 ? '' : 's'} selected`}
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowImportModal(false)}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-bold text-slate-600 hover:bg-slate-50 cursor-pointer"
                >
                  Cancel
                </button>
                {importMode === 'tests' ? (
                  <button
                    type="button"
                    disabled={busy || selectedImportTestIds.size === 0}
                    onClick={() => void submitImportTests()}
                    className="rounded-xl bg-[#1D5CE5] px-4 py-2 text-xs font-black text-white hover:bg-[#174BC2] disabled:opacity-50 cursor-pointer"
                  >
                    {busy ? 'Importing...' : `Import Tests (${selectedImportTestIds.size})`}
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={busy || !onImportFolders || selectedImportFolderIds.size === 0}
                    onClick={() => void submitImportFolders()}
                    className="rounded-xl bg-[#7C3AED] px-4 py-2 text-xs font-black text-white hover:bg-[#6D28D9] disabled:opacity-50 cursor-pointer"
                  >
                    {busy ? 'Importing...' : `Import Folder (${selectedImportFolderIds.size})`}
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
