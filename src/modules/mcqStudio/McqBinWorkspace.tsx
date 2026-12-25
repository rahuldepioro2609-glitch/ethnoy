import React, { useEffect, useMemo, useState } from 'react';
import {
  Clock,
  FileText,
  Folder,
  RotateCcw,
  Search,
  Trash2,
} from 'lucide-react';
import type {
  McqBankQuestionItem,
  McqMartFolderItem,
  McqQuestionBankFolder,
} from './types';

export const MCQ_BIN_TTL_MS = 24 * 60 * 60 * 1000; // 1 day (24 hours)
const MCQ_BIN_STORAGE_PREFIX = 'mcqcast_bin_v1_';

export interface McqBinFolderNodeSnapshot {
  oldId: string;
  oldParentFolderId: string | null;
  name: string;
  description: string;
  iconKey: string;
  logoUrl: string;
  sellB2c: boolean;
  b2cPriceInr: number;
  sellB2b: boolean;
  b2bPriceInr: number;
  isPublished: boolean;
  testIds: string[];
}

export interface McqBinFolderItem {
  id: string;
  kind: 'folder';
  name: string;
  category: string;
  deletedAt: number;
  expiresAt: number;
  rootOldParentId: string | null;
  nodes: McqBinFolderNodeSnapshot[];
  subFolderCount: number;
  linkedTestCount: number;
  logoUrl?: string;
}

export interface McqBinTestItem {
  id: string;
  kind: 'test';
  name: string;
  subject: string;
  examLevel: string;
  deletedAt: number;
  expiresAt: number;
  folder: McqQuestionBankFolder;
  questions: McqBankQuestionItem[];
  linkedMartFolderIds: string[];
}

export type McqBinItem = McqBinFolderItem | McqBinTestItem;

function getBinStorageKey(teacherId?: string): string {
  return `${MCQ_BIN_STORAGE_PREFIX}${teacherId || 'default'}`;
}

export function loadMcqBinItems(teacherId?: string): McqBinItem[] {
  try {
    const raw = window.localStorage.getItem(getBinStorageKey(teacherId));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const now = Date.now();
    const valid = (parsed as McqBinItem[]).filter(
      (item) => item && typeof item.expiresAt === 'number' && item.expiresAt > now,
    );
    if (valid.length !== parsed.length) {
      saveMcqBinItems(teacherId, valid);
    }
    return valid.sort((a, b) => b.deletedAt - a.deletedAt);
  } catch {
    return [];
  }
}

export function saveMcqBinItems(teacherId: string | undefined, items: McqBinItem[]): void {
  const key = getBinStorageKey(teacherId);
  const now = Date.now();
  let list = items
    .filter((item) => item.expiresAt > now)
    .sort((a, b) => b.deletedAt - a.deletedAt);
  // Attempt to save; if localStorage quota is tight, trim oldest items gracefully
  while (list.length >= 0) {
    try {
      window.localStorage.setItem(key, JSON.stringify(list));
      return;
    } catch {
      if (list.length <= 1) return;
      list = list.slice(0, list.length - 1);
    }
  }
}

export function buildFolderBinSnapshot(
  rootFolderId: string,
  allMartFolders: McqMartFolderItem[],
): McqBinFolderItem | null {
  const byId = new Map<string, McqMartFolderItem>();
  for (const f of allMartFolders) byId.set(f.id, f);
  const root = byId.get(rootFolderId);
  if (!root) return null;

  // BFS topological order (parent before children) so restore recreates tree cleanly
  const nodes: McqBinFolderNodeSnapshot[] = [];
  const queue: McqMartFolderItem[] = [root];
  const visited = new Set<string>();
  const uniqueTestIds = new Set<string>();

  while (queue.length > 0) {
    const cur = queue.shift()!;
    if (visited.has(cur.id)) continue;
    visited.add(cur.id);
    for (const tid of cur.testIds ?? []) uniqueTestIds.add(tid);
    nodes.push({
      oldId: cur.id,
      oldParentFolderId: cur.parentFolderId || null,
      name: cur.name,
      description: cur.description || '',
      iconKey: cur.iconKey || 'folder',
      logoUrl: cur.logoUrl || '',
      sellB2c: Boolean(cur.sellB2c),
      b2cPriceInr: Math.round(Number(cur.b2cPricePaise || 0) / 100),
      sellB2b: Boolean(cur.sellB2b),
      b2bPriceInr: Math.round(Number(cur.b2bPricePaise || 0) / 100),
      isPublished: Boolean(cur.isPublished),
      testIds: [...(cur.testIds ?? [])],
    });
    for (const child of allMartFolders) {
      if (child.parentFolderId === cur.id && !visited.has(child.id)) {
        queue.push(child);
      }
    }
  }

  const now = Date.now();
  return {
    id: `bin-folder-${root.id}-${now}`,
    kind: 'folder',
    name: root.name,
    category: (root.description || '').trim() || 'Course Batch',
    deletedAt: now,
    expiresAt: now + MCQ_BIN_TTL_MS,
    rootOldParentId: root.parentFolderId || null,
    nodes,
    subFolderCount: Math.max(0, nodes.length - 1),
    linkedTestCount: uniqueTestIds.size,
    logoUrl: root.logoUrl || '',
  };
}

export function buildTestBinSnapshot(
  folder: McqQuestionBankFolder,
  questions: McqBankQuestionItem[],
  allMartFolders: McqMartFolderItem[],
): McqBinTestItem {
  const now = Date.now();
  const linkedMartFolderIds = allMartFolders
    .filter((mf) => (mf.testIds ?? []).includes(folder.id))
    .map((mf) => mf.id);

  return {
    id: `bin-test-${folder.id}-${now}`,
    kind: 'test',
    name: folder.name,
    subject: folder.subject || 'General',
    examLevel: folder.examLevel || '',
    deletedAt: now,
    expiresAt: now + MCQ_BIN_TTL_MS,
    folder: { ...folder },
    questions: questions.map((q) => ({ ...q })),
    linkedMartFolderIds,
  };
}

function formatRemainingTime(expiresAt: number, now: number): string {
  const diffMs = Math.max(0, expiresAt - now);
  const totalMinutes = Math.floor(diffMs / 60000);
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  if (hours > 0) return `${hours}h ${minutes}m left`;
  if (minutes > 0) return `${minutes}m left`;
  return 'Expiring soon';
}

interface McqBinWorkspaceProps {
  items: McqBinItem[];
  busy: boolean;
  onRestoreItem: (item: McqBinItem) => Promise<void>;
  onDeleteForever: (itemId: string) => void;
  onEmptyBin: () => void;
}

export const McqBinWorkspace: React.FC<McqBinWorkspaceProps> = ({
  items,
  busy,
  onRestoreItem,
  onDeleteForever,
  onEmptyBin,
}) => {
  const [filterKind, setFilterKind] = useState<'all' | 'folder' | 'test'>('all');
  const [search, setSearch] = useState('');
  const [restoringId, setRestoringId] = useState<string | null>(null);
  const [nowTick, setNowTick] = useState(() => Date.now());

  useEffect(() => {
    const timer = window.setInterval(() => setNowTick(Date.now()), 30_000);
    return () => window.clearInterval(timer);
  }, []);

  const activeItems = useMemo(
    () => items.filter((item) => item.expiresAt > nowTick),
    [items, nowTick],
  );

  const folderCount = useMemo(
    () => activeItems.filter((i) => i.kind === 'folder').length,
    [activeItems],
  );
  const testCount = useMemo(
    () => activeItems.filter((i) => i.kind === 'test').length,
    [activeItems],
  );

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return activeItems.filter((item) => {
      if (filterKind !== 'all' && item.kind !== filterKind) return false;
      if (!q) return true;
      if (item.name.toLowerCase().includes(q)) return true;
      if (item.kind === 'folder' && item.category.toLowerCase().includes(q)) return true;
      if (
        item.kind === 'test' &&
        (item.subject.toLowerCase().includes(q) || item.examLevel.toLowerCase().includes(q))
      ) {
        return true;
      }
      return false;
    });
  }, [activeItems, filterKind, search]);

  const handleRestore = async (item: McqBinItem) => {
    setRestoringId(item.id);
    try {
      await onRestoreItem(item);
    } finally {
      setRestoringId(null);
    }
  };

  return (
    <div className="w-full rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-xs space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-100 pb-4">
        <div className="flex items-start gap-3">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-rose-50 text-rose-600">
            <Trash2 className="h-5 w-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-lg font-black text-[#0B1942]">MCQ Bin</h2>
              <span className="rounded-full bg-amber-50 px-2.5 py-0.5 text-[10.5px] font-extrabold text-amber-700 border border-amber-200">
                24-Hour Auto-Restore Window
              </span>
            </div>
            <p className="mt-0.5 text-xs font-medium text-slate-500">
              Accidentally deleted tests and folders stay here for 1 day (24 hours) before permanent removal.
            </p>
          </div>
        </div>

        {activeItems.length > 0 && (
          <button
            type="button"
            disabled={busy || restoringId !== null}
            onClick={() => {
              if (window.confirm(`Permanently empty all ${activeItems.length} item(s) from MCQ Bin? This cannot be undone.`)) {
                onEmptyBin();
              }
            }}
            className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs font-extrabold text-rose-600 hover:bg-rose-100 disabled:opacity-50 cursor-pointer"
          >
            <Trash2 className="h-3.5 w-3.5" /> Empty Bin
          </button>
        )}
      </div>

      {/* Filter Tabs + Search */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          {(
            [
              { id: 'all', label: 'All Deleted', count: activeItems.length },
              { id: 'folder', label: 'Folders', count: folderCount },
              { id: 'test', label: 'Tests', count: testCount },
            ] as const
          ).map((t) => {
            const isSel = filterKind === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setFilterKind(t.id)}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-extrabold transition cursor-pointer ${
                  isSel
                    ? 'bg-[#7C3AED] text-white shadow-xs'
                    : 'border border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100'
                }`}
              >
                <span>{t.label}</span>
                <span
                  className={`rounded-full px-1.5 py-0.5 text-[10px] font-black ${
                    isSel ? 'bg-white/20 text-white' : 'bg-white text-slate-500'
                  }`}
                >
                  {t.count}
                </span>
              </button>
            );
          })}
        </div>

        <div className="relative min-w-[220px] sm:w-64">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search deleted folders or tests..."
            className="w-full rounded-xl border border-slate-200 bg-white py-2 pl-8 pr-3 text-xs font-medium text-slate-800 focus:border-[#7C3AED] focus:outline-none"
          />
        </div>
      </div>

      {/* Bin Items List */}
      {filteredItems.length === 0 ? (
        <div className="rounded-2xl border-2 border-dashed border-slate-200 bg-slate-50/70 px-6 py-12 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100 text-slate-400">
            <Trash2 className="h-5 w-5" />
          </div>
          <p className="mt-3 text-sm font-black text-[#0B1942]">
            {activeItems.length === 0 ? 'MCQ Bin is empty' : 'No matching items in MCQ Bin'}
          </p>
          <p className="mt-1 text-xs font-medium text-slate-500">
            {activeItems.length === 0
              ? 'Any test or folder you delete will appear here for 24 hours so you can restore it anytime.'
              : 'Try changing the search text or filter tab.'}
          </p>
        </div>
      ) : (
        <div className="divide-y divide-slate-100 rounded-2xl border border-slate-200 bg-white">
          {filteredItems.map((item) => {
            const isRestoring = restoringId === item.id;
            return (
              <div
                key={item.id}
                className="flex flex-wrap items-center justify-between gap-3 px-4 py-3.5 transition hover:bg-slate-50/60"
              >
                <div className="flex min-w-0 items-center gap-3">
                  {item.kind === 'folder' && item.logoUrl ? (
                    <img
                      src={item.logoUrl}
                      alt={item.name}
                      className="h-11 w-[22px] shrink-0 rounded-md border border-slate-200 object-cover"
                    />
                  ) : (
                    <div
                      className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
                        item.kind === 'folder'
                          ? 'bg-amber-50 text-amber-600'
                          : 'bg-blue-50 text-[#1D5CE5]'
                      }`}
                    >
                      {item.kind === 'folder' ? (
                        <Folder className="h-4 w-4" />
                      ) : (
                        <FileText className="h-4 w-4" />
                      )}
                    </div>
                  )}

                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className={`rounded-md px-1.5 py-0.5 text-[9.5px] font-black uppercase tracking-wide ${
                          item.kind === 'folder'
                            ? 'bg-amber-100 text-amber-800'
                            : 'bg-blue-100 text-blue-800'
                        }`}
                      >
                        {item.kind === 'folder' ? 'Folder' : 'Test'}
                      </span>
                      <p className="truncate text-xs font-black text-[#0B1942]">{item.name}</p>
                    </div>
                    <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[11px] font-semibold text-slate-500">
                      {item.kind === 'folder' ? (
                        <span>
                          {item.category} · {item.subFolderCount} Sub-folder(s) · {item.linkedTestCount} Linked Test(s)
                        </span>
                      ) : (
                        <span>
                          {item.examLevel ? `${item.examLevel} · ` : ''}
                          {item.subject} · {item.questions.length || item.folder.questionCount || 0} MCQs
                        </span>
                      )}
                      <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-bold text-amber-700">
                        <Clock className="h-2.5 w-2.5" />
                        {formatRemainingTime(item.expiresAt, nowTick)}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="flex shrink-0 items-center gap-2">
                  <button
                    type="button"
                    disabled={busy || restoringId !== null}
                    onClick={() => void handleRestore(item)}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-1.5 text-xs font-extrabold text-white shadow-xs hover:bg-emerald-700 disabled:opacity-50 cursor-pointer"
                  >
                    <RotateCcw className={`h-3.5 w-3.5 ${isRestoring ? 'animate-spin' : ''}`} />
                    {isRestoring ? 'Restoring...' : 'Restore'}
                  </button>
                  <button
                    type="button"
                    disabled={busy || restoringId !== null}
                    onClick={() => {
                      if (window.confirm(`Permanently delete "${item.name}" from MCQ Bin? This cannot be undone.`)) {
                        onDeleteForever(item.id);
                      }
                    }}
                    className="inline-flex items-center gap-1 rounded-xl border border-rose-200 bg-white px-2.5 py-1.5 text-xs font-extrabold text-rose-600 hover:bg-rose-50 disabled:opacity-50 cursor-pointer"
                    title="Delete Forever"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
