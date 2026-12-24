import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Check,
  ChevronRight,
  Download,
  Edit3,
  FileText,
  Folder,
  FolderOpen,
  FolderPlus,
  ImagePlus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import type { McqMartFolderItem, McqQuestionBankFolder } from './types';

interface McqQuestionBankHubProps {
  academyName: string;
  academyLogoUrl?: string;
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
  onImportTests: (folderId: string, testIds: string[]) => Promise<void>;
  onRemoveTestFromFolder: (folderId: string, testId: string) => Promise<void>;
  onOpenTestEditor: (testId: string) => void;
  notify: (kind: 'ok' | 'err', text: string) => void;
}

const BANNER_STORAGE_PREFIX = 'mcqcast_qb_banner_v1_';
const LOGO_STORAGE_PREFIX = 'mcqcast_qb_logo_v1_';

const LOGO_LIMITS = {
  maxBytes: 2 * 1024 * 1024,
  minW: 150,
  minH: 150,
  maxW: 2000,
  maxH: 2000,
  outSize: 400,
};

const BANNER_LIMITS = {
  maxBytes: 3 * 1024 * 1024,
  minW: 600,
  minH: 180,
  maxW: 3000,
  maxH: 1200,
  outW: 1200,
  outH: 360,
};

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
      reject(
        new Error(
          `${kind === 'logo' ? 'Logo' : 'Banner'} size must be under ${Math.round(maxBytes / (1024 * 1024))} MB (selected: ${(file.size / (1024 * 1024)).toFixed(2)} MB).`,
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

export const McqQuestionBankHub: React.FC<McqQuestionBankHubProps> = ({
  academyName,
  academyLogoUrl,
  teacherId,
  folders,
  allTests,
  busy,
  onCreateFolder,
  onUpdateFolder,
  onDeleteFolder,
  onImportTests,
  onRemoveTestFromFolder,
  onOpenTestEditor,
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

  // Create Folder / Course Modal
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [createParentId, setCreateParentId] = useState<string | null>(null);
  const [newFolderName, setNewFolderName] = useState('');
  const [newFolderDesc, setNewFolderDesc] = useState('');

  // Rename Folder Modal
  const [renamingFolder, setRenamingFolder] = useState<McqMartFolderItem | null>(null);
  const [renameValue, setRenameValue] = useState('');

  // Import Test Modal
  const [showImportModal, setShowImportModal] = useState(false);
  const [importSearch, setImportSearch] = useState('');
  const [selectedImportTestIds, setSelectedImportTestIds] = useState<Set<string>>(() => new Set());

  // Load persisted custom banner & logo
  useEffect(() => {
    try {
      setBannerUrl(window.localStorage.getItem(bannerStorageKey) || '');
      setCustomLogoUrl(window.localStorage.getItem(logoStorageKey) || '');
    } catch {
      setBannerUrl('');
      setCustomLogoUrl('');
    }
  }, [bannerStorageKey, logoStorageKey]);

  // If the currently opened folder was deleted, step back safely
  useEffect(() => {
    if (activeFolderId && !folders.some((f) => f.id === activeFolderId)) {
      setActiveFolderId(null);
      setSelectedSubFolderId(null);
    }
  }, [activeFolderId, folders]);

  useEffect(() => {
    setSelectedSubFolderId(null);
  }, [activeFolderId]);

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

  const folderStats = useMemo(() => {
    const compute = (fid: string, visited = new Set<string>()): { subFolders: number; tests: number } => {
      if (visited.has(fid)) return { subFolders: 0, tests: 0 };
      visited.add(fid);
      const node = folderById.get(fid);
      if (!node) return { subFolders: 0, tests: 0 };
      const children = folders.filter((f) => f.parentFolderId === fid);
      let subFolders = children.length;
      let tests = node.testIds.length;
      for (const c of children) {
        const sub = compute(c.id, visited);
        subFolders += sub.subFolders;
        tests += sub.tests;
      }
      return { subFolders, tests };
    };
    const out = new Map<string, { subFolders: number; tests: number }>();
    for (const f of folders) out.set(f.id, compute(f.id));
    return out;
  }, [folders, folderById]);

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
      };
    });
  }, [activeFolder, testById]);

  const filteredImportTests = useMemo(() => {
    const q = importSearch.trim().toLowerCase();
    return allTests.filter((t) => {
      if (!q) return true;
      return (
        t.name.toLowerCase().includes(q) ||
        (t.subject || '').toLowerCase().includes(q) ||
        (t.examLevel || '').toLowerCase().includes(q) ||
        (t.chapterName || '').toLowerCase().includes(q)
      );
    });
  }, [allTests, importSearch]);

  const handleLogoUpload = async (ev: React.ChangeEvent<HTMLInputElement>) => {
    const file = ev.target.files?.[0];
    ev.target.value = '';
    if (!file) return;
    try {
      const dataUrl = await validateAndCompressImage(file, 'logo');
      window.localStorage.setItem(logoStorageKey, dataUrl);
      setCustomLogoUrl(dataUrl);
      notify('ok', 'Creator 1:1 logo updated!');
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Could not save logo.');
    }
  };

  const handleRemoveLogo = () => {
    try {
      window.localStorage.removeItem(logoStorageKey);
    } catch {
      // ignore
    }
    setCustomLogoUrl('');
    notify('ok', 'Custom logo removed.');
  };

  const handleBannerUpload = async (ev: React.ChangeEvent<HTMLInputElement>) => {
    const file = ev.target.files?.[0];
    ev.target.value = '';
    if (!file) return;
    try {
      const dataUrl = await validateAndCompressImage(file, 'banner');
      window.localStorage.setItem(bannerStorageKey, dataUrl);
      setBannerUrl(dataUrl);
      notify('ok', 'Academy banner updated!');
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Could not save banner.');
    }
  };

  const handleRemoveBanner = () => {
    try {
      window.localStorage.removeItem(bannerStorageKey);
    } catch {
      // ignore
    }
    setBannerUrl('');
    notify('ok', 'Banner removed.');
  };

  const openCreateModal = (parentId: string | null) => {
    setCreateParentId(parentId);
    setNewFolderName('');
    setNewFolderDesc('');
    setShowCreateModal(true);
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
      logoUrl: '',
      sellB2c: false,
      b2cPriceInr: 0,
      sellB2b: false,
      b2bPriceInr: 0,
      isPublished: false,
    });
    setShowCreateModal(false);
    setNewFolderName('');
    setNewFolderDesc('');
  };

  const openRenameForTarget = (target: McqMartFolderItem | null) => {
    if (!target) return;
    setRenamingFolder(target);
    setRenameValue(target.name);
  };

  const submitRename = async (ev: React.FormEvent) => {
    ev.preventDefault();
    if (!renamingFolder) return;
    const trimmed = renameValue.trim();
    if (!trimmed) {
      notify('err', 'Folder name cannot be empty.');
      return;
    }
    await onUpdateFolder(renamingFolder.id, { name: trimmed });
    setRenamingFolder(null);
    setRenameValue('');
  };

  const openImportModal = () => {
    setImportSearch('');
    setSelectedImportTestIds(new Set());
    setShowImportModal(true);
  };

  const toggleImportTestId = (tid: string) => {
    setSelectedImportTestIds((prev) => {
      const next = new Set(prev);
      if (next.has(tid)) next.delete(tid);
      else next.add(tid);
      return next;
    });
  };

  const submitImportTests = async () => {
    if (!activeFolder || selectedImportTestIds.size === 0) return;
    await onImportTests(activeFolder.id, Array.from(selectedImportTestIds));
    setShowImportModal(false);
    setSelectedImportTestIds(new Set());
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
    <div className="mx-auto max-w-7xl">
      <div className="grid gap-5 lg:grid-cols-12">
        {/* ================= LEFT SIDEBAR: 1:1 LOGO + ACADEMY NAME + COURSE LIST ================= */}
        <aside className="space-y-4 lg:col-span-3">
          {/* Creator 1:1 Logo & Academy Name Card */}
          <div className="rounded-3xl border border-[#D8C7FF] bg-white p-4 text-center shadow-xs">
            <input
              ref={logoInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={handleLogoUpload}
              className="hidden"
            />
            <div className="mx-auto aspect-square w-36 max-w-full overflow-hidden rounded-2xl border-2 border-[#EDE6FF] bg-gradient-to-br from-[#F5F0FF] to-[#EDE6FF] shadow-inner flex items-center justify-center">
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
              1:1 Square · 150–2000px · Max 2MB
            </p>
            <h2 className="mt-2 truncate text-sm font-black text-[#0B1942]" title={academyName}>
              {academyName}
            </h2>
            <p className="mt-0.5 text-[11px] font-semibold text-slate-500">
              MCQ Question Bank Library
            </p>
          </div>

          {/* Course List (Auto-Synced Folders) */}
          <div className="rounded-3xl border border-[#D8C7FF] bg-white p-3.5 shadow-xs">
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
                    ? 'bg-[#7C3AED] text-white shadow-xs'
                    : 'text-slate-700 hover:bg-[#F5F0FF]'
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
                  No courses yet. Create a Course / Batch / Folder to see it here automatically.
                </p>
              ) : (
                rootFolders.map((folder) => {
                  const isActive = activeRootId === folder.id;
                  const st = folderStats.get(folder.id) ?? { subFolders: 0, tests: 0 };
                  return (
                    <button
                      key={folder.id}
                      type="button"
                      onClick={() => setActiveFolderId(folder.id)}
                      className={`flex w-full items-center justify-between gap-2 rounded-xl px-3 py-2 text-left text-xs font-bold transition cursor-pointer ${
                        isActive
                          ? 'bg-[#EDE6FF] text-[#4C1D95] ring-1 ring-[#C4B5FD]'
                          : 'text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      <span className="inline-flex min-w-0 items-center gap-2">
                        {isActive ? (
                          <FolderOpen className="h-3.5 w-3.5 shrink-0 text-[#7C3AED]" />
                        ) : (
                          <Folder className="h-3.5 w-3.5 shrink-0 text-amber-500" />
                        )}
                        <span className="truncate">{folder.name}</span>
                      </span>
                      <span className="shrink-0 rounded-full bg-white px-1.5 py-0.5 text-[10px] font-black text-slate-500 ring-1 ring-slate-200">
                        {st.tests}
                      </span>
                    </button>
                  );
                })
              )}
            </div>
          </div>
        </aside>

        {/* ================= RIGHT MAIN WORKSPACE ================= */}
        <div className="space-y-5 lg:col-span-9">
          {/* Top Row: Creator Custom Banner (~70%) + Blank Reserved Ad Space (~30%) */}
          <div className="grid gap-4 md:grid-cols-12">
            {/* Creator's Own Banner */}
            <div className="relative overflow-hidden rounded-3xl border border-[#D8C7FF] bg-gradient-to-r from-[#0B1942] via-[#3B0764] to-[#6D28D9] md:col-span-8 min-h-[155px] shadow-xs">
              <input
                ref={bannerInputRef}
                type="file"
                accept="image/*"
                onChange={handleBannerUpload}
                className="hidden"
              />
              {bannerUrl ? (
                <>
                  <img
                    src={bannerUrl}
                    alt={`${academyName} Banner`}
                    className="h-full min-h-[155px] max-h-[210px] w-full object-cover"
                  />
                  <div className="absolute right-3 top-3 flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => bannerInputRef.current?.click()}
                      className="inline-flex items-center gap-1 rounded-xl bg-black/65 px-2.5 py-1.5 text-[11px] font-bold text-white backdrop-blur-xs hover:bg-black/80 cursor-pointer"
                    >
                      <ImagePlus className="h-3.5 w-3.5" /> Change Banner
                    </button>
                    <button
                      type="button"
                      onClick={handleRemoveBanner}
                      className="inline-flex items-center justify-center rounded-xl bg-black/65 p-1.5 text-white backdrop-blur-xs hover:bg-rose-600 cursor-pointer"
                      title="Remove Banner"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </>
              ) : (
                <div className="flex h-full min-h-[155px] flex-col items-start justify-between p-5 text-white">
                  <div>
                    <span className="inline-flex items-center rounded-full bg-white/15 px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-purple-100">
                      Academy Banner
                    </span>
                    <h2 className="mt-2 text-lg font-black tracking-tight sm:text-xl">
                      {academyName}
                    </h2>
                    <p className="mt-0.5 text-xs font-medium text-purple-100/90">
                      Upload your own coaching banner (Landscape · 1200×360px recommended · 600×180–3000×1200px · Max 3MB).
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => bannerInputRef.current?.click()}
                    className="mt-3 inline-flex items-center gap-1.5 rounded-xl bg-white px-3.5 py-2 text-xs font-black text-[#0B1942] shadow-xs hover:bg-purple-50 cursor-pointer"
                  >
                    <ImagePlus className="h-3.5 w-3.5 text-[#7C3AED]" /> Upload Your Banner
                  </button>
                </div>
              )}
            </div>

            {/* Blank Reserved Ad Space (Intentionally Blank for Platform Ads) */}
            <div
              aria-label="Reserved space"
              className="min-h-[155px] rounded-3xl border border-dashed border-slate-200 bg-slate-50/50 md:col-span-4"
            />
          </div>

          {/* ================= FOLDER LIBRARY WORKSPACE ================= */}
          <div className="rounded-3xl border border-[#D8C7FF] bg-white p-5 shadow-xs space-y-5">
            {!activeFolder ? (
              /* ---------- ROOT VIEW: Create Course / Batch / Folder ---------- */
              <>
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
                  <div>
                    <h2 className="text-lg font-black text-[#0B1942]">
                      Courses / Batches / Folders
                    </h2>
                    <p className="mt-0.5 text-xs font-medium text-slate-500">
                      Every folder you create here automatically appears in Course List and in Create MCQ &rarr; Select Folder.
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => openCreateModal(null)}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#7C3AED] px-4 py-2.5 text-xs font-black text-white shadow-xs hover:bg-[#6D28D9] disabled:opacity-60 cursor-pointer"
                  >
                    <FolderPlus className="h-4 w-4" /> Create Course / Batch / Folder
                  </button>
                </div>

                {rootFolders.length === 0 ? (
                  <div className="flex min-h-[220px] flex-col items-center justify-center rounded-2xl border-2 border-dashed border-[#D8C7FF] bg-[#FAF8FF] p-8 text-center">
                    <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#EDE6FF] text-[#6D28D9]">
                      <FolderPlus className="h-6 w-6" />
                    </div>
                    <h3 className="mt-3 text-sm font-black text-[#0B1942]">
                      Start Your Course Library
                    </h3>
                    <p className="mt-1 max-w-sm text-xs font-medium text-slate-500">
                      Create your first Course, Batch, or Folder to organize tests and sub-folders cleanly.
                    </p>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => openCreateModal(null)}
                      className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-[#7C3AED] px-4 py-2 text-xs font-black text-white hover:bg-[#6D28D9] cursor-pointer"
                    >
                      <FolderPlus className="h-4 w-4" /> Create Course / Batch / Folder
                    </button>
                  </div>
                ) : (
                  <div className="grid gap-3.5 sm:grid-cols-2 xl:grid-cols-3">
                    {rootFolders.map((folder) => {
                      const st = folderStats.get(folder.id) ?? { subFolders: 0, tests: 0 };
                      return (
                        <div
                          key={folder.id}
                          className="group flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-4 transition hover:border-[#C4B5FD] hover:shadow-sm"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <button
                              type="button"
                              onClick={() => setActiveFolderId(folder.id)}
                              className="flex min-w-0 flex-1 items-center gap-3 text-left cursor-pointer"
                            >
                              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-amber-600 ring-1 ring-amber-200/70">
                                <Folder className="h-5 w-5" />
                              </div>
                              <div className="min-w-0">
                                <p className="truncate text-sm font-black text-[#0B1942] group-hover:text-[#6D28D9]">
                                  {folder.name}
                                </p>
                                <p className="mt-0.5 text-[11px] font-semibold text-slate-500">
                                  {st.subFolders} Sub-folder{st.subFolders === 1 ? '' : 's'} · {st.tests} Test{st.tests === 1 ? '' : 's'}
                                </p>
                              </div>
                            </button>
                            <div className="flex shrink-0 items-center gap-1">
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => openRenameForTarget(folder)}
                                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-[#0B1942] cursor-pointer"
                                title="Rename Folder"
                              >
                                <Edit3 className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => {
                                  if (
                                    window.confirm(
                                      `Delete folder "${folder.name}" (${st.subFolders} sub-folder(s), ${st.tests} linked test(s))? Original tests in Test List remain safe.`,
                                    )
                                  ) {
                                    void onDeleteFolder(folder.id);
                                  }
                                }}
                                className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 cursor-pointer"
                                title="Delete Folder"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </div>
                          {folder.description && (
                            <p className="mt-2.5 line-clamp-2 text-[11px] font-medium text-slate-500">
                              {folder.description}
                            </p>
                          )}
                          <button
                            type="button"
                            onClick={() => setActiveFolderId(folder.id)}
                            className="mt-3 inline-flex items-center justify-center gap-1 rounded-xl border border-[#D8C7FF] bg-[#FAF8FF] px-3 py-1.5 text-[11px] font-extrabold text-[#6D28D9] hover:bg-[#EDE6FF] cursor-pointer"
                          >
                            Open Folder <ChevronRight className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </>
            ) : (
              /* ---------- INSIDE OPENED FOLDER VIEW ---------- */
              <>
                {/* Breadcrumb + 3 Action Buttons (Create Folder, Rename Folder, Import Test) */}
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1 text-[11px] font-bold text-slate-500">
                      <button
                        type="button"
                        onClick={() => setActiveFolderId(null)}
                        className="inline-flex items-center gap-1 text-[#6D28D9] hover:underline cursor-pointer"
                      >
                        <ArrowLeft className="h-3 w-3" /> Course List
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
                                : 'hover:text-[#6D28D9]'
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

                  {/* 3 Dedicated Inside-Folder Action Buttons */}
                  <div className="flex flex-wrap items-center gap-2">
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
                      title={
                        selectedSubFolderId && renameTargetInsideFolder
                          ? `Rename selected sub-folder "${renameTargetInsideFolder.name}"`
                          : `Rename current folder "${activeFolder.name}"`
                      }
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                      {selectedSubFolderId && renameTargetInsideFolder
                        ? `Rename "${renameTargetInsideFolder.name}"`
                        : 'Rename Folder'}
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={openImportModal}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-[#1D5CE5] px-3.5 py-2 text-xs font-extrabold text-white shadow-xs hover:bg-[#174BC2] disabled:opacity-60 cursor-pointer"
                    >
                      <Download className="h-3.5 w-3.5" /> Import Test
                    </button>
                    <button
                      type="button"
                      disabled={busy || !renameTargetInsideFolder}
                      onClick={() => {
                        if (!renameTargetInsideFolder) return;
                        const st = folderStats.get(renameTargetInsideFolder.id) ?? { subFolders: 0, tests: 0 };
                        if (
                          window.confirm(
                            `Delete folder "${renameTargetInsideFolder.name}" (${st.subFolders} sub-folder(s), ${st.tests} linked test(s))? Original tests in Test List remain safe.`,
                          )
                        ) {
                          void onDeleteFolder(renameTargetInsideFolder.id);
                        }
                      }}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs font-extrabold text-rose-600 hover:bg-rose-100 disabled:opacity-60 cursor-pointer"
                      title="Delete Folder"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      {selectedSubFolderId && renameTargetInsideFolder ? 'Delete Selected' : 'Delete Folder'}
                    </button>
                  </div>
                </div>

                {/* Sub-Folders inside this Folder */}
                {childFolders.length > 0 && (
                  <div className="space-y-2.5">
                    <p className="text-[11px] font-black uppercase tracking-wider text-slate-500">
                      Sub-Folders ({childFolders.length}) — click to select or double-click / Open
                    </p>
                    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                      {childFolders.map((sub) => {
                        const st = folderStats.get(sub.id) ?? { subFolders: 0, tests: 0 };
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
                                ? 'border-[#7C3AED] bg-[#FAF8FF] ring-1 ring-[#C4B5FD]'
                                : 'border-slate-200 bg-white hover:border-[#C4B5FD]'
                            }`}
                          >
                            <div className="flex min-w-0 items-center gap-2.5">
                              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-amber-600">
                                <Folder className="h-4 w-4" />
                              </div>
                              <div className="min-w-0">
                                <p className="truncate text-xs font-black text-[#0B1942]">
                                  {sub.name}
                                </p>
                                <p className="text-[10px] font-semibold text-slate-500">
                                  {st.subFolders} Sub · {st.tests} Tests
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
                                className="rounded-lg bg-[#EDE6FF] px-2.5 py-1 text-[10px] font-black text-[#6D28D9] hover:bg-[#DDD6FE] cursor-pointer"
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
                                      `Delete sub-folder "${sub.name}" (${st.subFolders} sub-folder(s), ${st.tests} linked test(s))?`,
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

                {/* Tests inside this Folder */}
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between">
                    <p className="text-[11px] font-black uppercase tracking-wider text-slate-500">
                      Tests in this Folder ({activeFolderTests.length})
                    </p>
                  </div>

                  {activeFolderTests.length === 0 ? (
                    <div className="rounded-2xl border-2 border-dashed border-slate-200 bg-slate-50/70 p-6 text-center">
                      <p className="text-xs font-bold text-slate-600">
                        No tests inside "{activeFolder.name}" yet.
                      </p>
                      <p className="mt-1 text-[11px] font-medium text-slate-500">
                        Click <strong>Import Test</strong> above to bring tests from your Test List, or create a new test in <strong>Create MCQ</strong> and select this folder.
                      </p>
                    </div>
                  ) : (
                    <div className="divide-y divide-slate-100 rounded-2xl border border-slate-200 bg-white">
                      {activeFolderTests.map((t) => (
                        <div
                          key={t.id}
                          className="flex flex-wrap items-center justify-between gap-2 px-4 py-3"
                        >
                          <div className="flex min-w-0 items-center gap-3">
                            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-[#1D5CE5]">
                              <FileText className="h-4 w-4" />
                            </div>
                            <div className="min-w-0">
                              <p className="truncate text-xs font-black text-[#0B1942]">{t.name}</p>
                              <p className="text-[11px] font-semibold text-slate-500">
                                {t.examLevel ? `${t.examLevel} · ` : ''}
                                {t.subject} · {t.questionCount} Qs
                                {t.durationMinutes ? ` · ${t.durationMinutes} min` : ''}
                              </p>
                            </div>
                          </div>
                          <div className="flex shrink-0 items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => onOpenTestEditor(t.id)}
                              className="inline-flex items-center gap-1 rounded-lg bg-[#8B5CF6] px-2.5 py-1.5 text-[11px] font-extrabold text-white hover:bg-[#7C3AED] cursor-pointer"
                            >
                              <Edit3 className="h-3 w-3" /> Manage Qs
                            </button>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => void onRemoveTestFromFolder(activeFolder.id, t.id)}
                              className="rounded-lg border border-rose-200 px-2.5 py-1.5 text-[11px] font-bold text-rose-600 hover:bg-rose-50 disabled:opacity-50 cursor-pointer"
                              title="Remove from this folder (stays safe in Test List)"
                            >
                              Remove
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </>
            )}
          </div>
        </div>
      </div>

      {/* ================= CREATE COURSE / BATCH / FOLDER MODAL ================= */}
      {showCreateModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
          <form
            onSubmit={submitCreateFolder}
            className="w-full max-w-md rounded-3xl border border-[#D8C7FF] bg-white p-5 shadow-xl space-y-4"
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
                  placeholder={createParentId ? 'e.g. Chapter 1, Mock Set A' : 'e.g. SSC CGL 2026, MPPSC Prelims'}
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-bold text-slate-900 focus:border-[#7C3AED] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-extrabold text-[#0B1942]">
                  Short Note (Optional)
                </label>
                <input
                  type="text"
                  value={newFolderDesc}
                  onChange={(e) => setNewFolderDesc(e.target.value)}
                  placeholder="Optional description"
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-medium text-slate-900 focus:border-[#7C3AED] focus:outline-none"
                />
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
                className="rounded-xl bg-[#7C3AED] px-4 py-2 text-xs font-black text-white hover:bg-[#6D28D9] disabled:opacity-60 cursor-pointer"
              >
                {busy ? 'Creating...' : 'Create'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* ================= RENAME FOLDER MODAL ================= */}
      {renamingFolder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
          <form
            onSubmit={submitRename}
            className="w-full max-w-md rounded-3xl border border-[#D8C7FF] bg-white p-5 shadow-xl space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-black text-[#0B1942]">Rename Folder</h3>
              <button
                type="button"
                onClick={() => setRenamingFolder(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div>
              <label className="block text-xs font-extrabold text-[#0B1942]">New Folder Name *</label>
              <input
                type="text"
                autoFocus
                required
                value={renameValue}
                onChange={(e) => setRenameValue(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-bold text-slate-900 focus:border-[#7C3AED] focus:outline-none"
              />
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
                className="rounded-xl bg-[#7C3AED] px-4 py-2 text-xs font-black text-white hover:bg-[#6D28D9] disabled:opacity-60 cursor-pointer"
              >
                {busy ? 'Saving...' : 'Save Name'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* ================= IMPORT TEST FROM TEST LIST MODAL ================= */}
      {showImportModal && activeFolder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
          <div className="flex max-h-[85vh] w-full max-w-xl flex-col rounded-3xl border border-[#D8C7FF] bg-white p-5 shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-base font-black text-[#0B1942]">
                  Import Tests into "{activeFolder.name}"
                </h3>
                <p className="text-[11px] font-medium text-slate-500">
                  Select tests from your Test List to add them into this folder.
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

            <div className="relative mt-3">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={importSearch}
                onChange={(e) => setImportSearch(e.target.value)}
                placeholder="Search Test List by test name, course, or subject..."
                className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-xs font-semibold focus:border-[#7C3AED] focus:bg-white focus:outline-none"
              />
            </div>

            <div className="mt-3 flex-1 overflow-y-auto space-y-2 pr-1">
              {filteredImportTests.length === 0 ? (
                <p className="py-8 text-center text-xs font-semibold text-slate-400">
                  No tests found in your Test List.
                </p>
              ) : (
                filteredImportTests.map((t) => {
                  const alreadyIn = activeFolder.testIds.includes(t.id);
                  const checked = selectedImportTestIds.has(t.id);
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
                            ? 'border-[#7C3AED] bg-[#FAF8FF] ring-1 ring-[#C4B5FD] cursor-pointer'
                            : 'border-slate-200 bg-white hover:bg-slate-50 cursor-pointer'
                      }`}
                    >
                      <div className="min-w-0">
                        <p className="truncate text-xs font-black text-[#0B1942]">{t.name}</p>
                        <p className="text-[11px] font-semibold text-slate-500">
                          {t.examLevel || 'General'} · {t.subject} · {t.questionCount} Qs
                        </p>
                      </div>
                      {alreadyIn ? (
                        <span className="shrink-0 rounded-full bg-emerald-100 px-2.5 py-0.5 text-[10px] font-black text-emerald-800">
                          Added
                        </span>
                      ) : (
                        <span
                          className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md border ${
                            checked
                              ? 'border-[#7C3AED] bg-[#7C3AED] text-white'
                              : 'border-slate-300 bg-white'
                          }`}
                        >
                          {checked && <Check className="h-3.5 w-3.5" />}
                        </span>
                      )}
                    </button>
                  );
                })
              )}
            </div>

            <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3">
              <span className="text-xs font-bold text-slate-500">
                {selectedImportTestIds.size} test{selectedImportTestIds.size === 1 ? '' : 's'} selected
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowImportModal(false)}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-bold text-slate-600 hover:bg-slate-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={busy || selectedImportTestIds.size === 0}
                  onClick={() => void submitImportTests()}
                  className="rounded-xl bg-[#1D5CE5] px-4 py-2 text-xs font-black text-white hover:bg-[#174BC2] disabled:opacity-50 cursor-pointer"
                >
                  {busy ? 'Importing...' : `Import (${selectedImportTestIds.size})`}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
