import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Award,
  BookOpen,
  Building2,
  Calculator,
  Check,
  CheckCircle2,
  ChevronRight,
  Edit3,
  FileText,
  FlaskConical,
  Folder,
  FolderOpen,
  FolderPlus,
  Globe,
  GraduationCap,
  ImagePlus,
  Import,
  IndianRupee,
  Layers,
  ListChecks,
  Play,
  Plus,
  Search,
  Share2,
  ShoppingBag,
  Sparkles,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import type {
  McqChannelProfile,
  McqMartFolderItem,
  McqQuestionBankFolder,
  McqQuestionReportItem,
} from './types';
import { readImageFileAsDataUrl } from './mcqFormats';

export const MART_FOLDER_ICONS: Array<{ key: string; label: string; Icon: React.FC<{ className?: string }> }> = [
  { key: 'folder', label: 'Folder', Icon: Folder },
  { key: 'book', label: 'Course / Book', Icon: BookOpen },
  { key: 'math', label: 'Mathematics', Icon: Calculator },
  { key: 'science', label: 'Science', Icon: FlaskConical },
  { key: 'gs', label: 'GK / UPSC', Icon: Globe },
  { key: 'exam', label: 'Exam / SSC', Icon: Award },
  { key: 'school', label: 'School', Icon: GraduationCap },
  { key: 'layers', label: 'Chapters', Icon: Layers },
];

export const renderFolderVisual = (
  iconKey: string,
  logoUrl: string,
  sizeClass = 'h-12 w-12',
  iconClass = 'h-6 w-6',
) => {
  if (logoUrl) {
    return (
      <img
        src={logoUrl}
        alt="Folder logo"
        className={`${sizeClass} rounded-xl border border-slate-200 bg-white object-cover shadow-xs`}
      />
    );
  }
  const found = MART_FOLDER_ICONS.find((i) => i.key === iconKey) ?? MART_FOLDER_ICONS[0];
  const IconComp = found.Icon;
  return (
    <div
      className={`flex ${sizeClass} items-center justify-center rounded-xl bg-gradient-to-br from-[#1D5CE5] to-[#0B1942] text-white shadow-xs`}
    >
      <IconComp className={iconClass} />
    </div>
  );
};

// ============================================================================
// 1. TEST LIST (EXAM LIST) — ALL CREATED TESTS BY TEACHER
// ============================================================================
export interface TestListViewProps {
  tests: McqQuestionBankFolder[];
  questionReports?: McqQuestionReportItem[];
  academyName?: string;
  academyHandle?: string;
  busy: boolean;
  onCreateNewTest: () => void;
  onOpenTestEditor: (testId: string) => void;
  onUpdateTest?: (
    testId: string,
    payload: Partial<{
      visibility: 'private' | 'public';
      testMode: 'single' | 'group';
      isPublished: boolean;
      distributionMode: 'private' | 'b2b' | 'b2c' | 'both' | 'free';
    }>,
  ) => Promise<void>;
  onDeleteTest: (testId: string) => Promise<void>;
  onOpenLiveMart: () => void;
  notify?: (kind: 'ok' | 'err', msg: string) => void;
}

const slugifyAcademy = (handle?: string, name?: string): string => {
  const base = (handle || name || 'academy').trim().toLowerCase();
  return base.replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'academy';
};

export const buildCleanTestShareUrl = (test: McqQuestionBankFolder, academyHandle?: string, academyName?: string): string => {
  const slug = slugifyAcademy(academyHandle, academyName);
  const rawCode = (test.shareSlug || test.id).trim();
  const code = /^t-[a-z0-9-]+$/i.test(rawCode) ? rawCode : `t-${rawCode}`;
  return `${window.location.origin}/${slug}/${encodeURIComponent(code)}`;
};

export const TestListView: React.FC<TestListViewProps> = ({
  tests,
  questionReports = [],
  academyName,
  academyHandle,
  busy,
  onCreateNewTest,
  onOpenTestEditor,
  onUpdateTest,
  onDeleteTest,
  onOpenLiveMart,
  notify,
}) => {
  const [search, setSearch] = useState('');
  const [courseFilter, setCourseFilter] = useState('ALL');

  const courses = useMemo(() => {
    const set = new Set<string>();
    tests.forEach((t) => {
      if (t.examLevel) set.add(t.examLevel);
    });
    return Array.from(set);
  }, [tests]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return tests.filter((t) => {
      if (courseFilter !== 'ALL' && t.examLevel !== courseFilter) return false;
      if (!q) return true;
      return (
        t.name.toLowerCase().includes(q) ||
        t.subject.toLowerCase().includes(q) ||
        (t.examLevel || '').toLowerCase().includes(q) ||
        (t.chapterName || '').toLowerCase().includes(q)
      );
    });
  }, [tests, search, courseFilter]);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-3xl border border-slate-200 bg-white p-5 shadow-xs">
        <div>
          <p className="text-[11px] font-extrabold uppercase tracking-wider text-[#1D5CE5]">
            Exam List · All Created Tests
          </p>
          <h1 className="mt-0.5 text-xl font-black text-[#0B1942]">
            Test List ({tests.length})
          </h1>
          <p className="mt-0.5 text-xs text-slate-500">
            Manage Single/Group mode, Private/Public visibility, share links, or import tests into{' '}
            <button
              type="button"
              onClick={onOpenLiveMart}
              className="font-extrabold text-[#1D5CE5] underline cursor-pointer"
            >
              Live MCQ Mart
            </button>{' '}
            folders.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onOpenLiveMart}
            className="inline-flex items-center gap-1.5 rounded-xl border border-blue-200 bg-blue-50 px-4 py-2.5 text-xs font-extrabold text-[#1D5CE5] hover:bg-blue-100 cursor-pointer"
          >
            <ShoppingBag className="h-4 w-4" /> Open Live MCQ Mart
          </button>
          <button
            type="button"
            onClick={onCreateNewTest}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#1D5CE5] px-4 py-2.5 text-xs font-extrabold text-white shadow-sm hover:bg-[#174BC2] cursor-pointer"
          >
            <Plus className="h-4 w-4" /> Create Test Own Self
          </button>
        </div>
      </div>

      {/* Search & Course Filters */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="relative min-w-[240px] flex-1 max-w-md">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by Test Name, Course, Subject, or Chapter..."
            className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pl-9 pr-3 text-xs"
          />
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setCourseFilter('ALL')}
            className={`rounded-full px-3 py-1.5 text-[11px] font-extrabold transition cursor-pointer ${
              courseFilter === 'ALL'
                ? 'bg-[#0B1942] text-white'
                : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
            }`}
          >
            All Courses ({tests.length})
          </button>
          {courses.map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => setCourseFilter(c)}
              className={`rounded-full px-3 py-1.5 text-[11px] font-extrabold transition cursor-pointer ${
                courseFilter === c
                  ? 'bg-[#1D5CE5] text-white'
                  : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
              }`}
            >
              {c}
            </button>
          ))}
        </div>
      </div>

      {/* Tests Grid / Table */}
      {filtered.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-slate-300 bg-white p-12 text-center">
          <ListChecks className="mx-auto h-10 w-10 text-slate-300" />
          <p className="mt-3 text-base font-black text-[#0B1942]">
            {tests.length === 0 ? 'No Tests Created Yet' : 'No Matching Tests Found'}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Create your first test by selecting Course, Subject, optional Chapter, Number of Questions, and Test Name.
          </p>
          <button
            type="button"
            onClick={onCreateNewTest}
            className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-[#1D5CE5] px-5 py-2.5 text-xs font-extrabold text-white hover:bg-[#174BC2] cursor-pointer"
          >
            <Plus className="h-4 w-4" /> Create Your First Test
          </button>
        </div>
      ) : (
        <div className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-xs">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[780px] border-collapse text-left">
              <thead>
                <tr className="border-b border-slate-100 bg-slate-50 text-[11px] font-extrabold uppercase tracking-wider text-slate-500">
                  <th className="px-4 py-3">Test Name</th>
                  <th className="px-4 py-3">Course &amp; Subject</th>
                  <th className="px-4 py-3">Type &amp; Visibility</th>
                  <th className="px-4 py-3">Questions</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {filtered.map((test) => {
                  const link = buildCleanTestShareUrl(test, academyHandle, academyName);
                  return (
                    <tr key={test.id} className="hover:bg-blue-50/30">
                      <td className="px-4 py-3.5">
                        <p className="font-black text-[#0B1942]">{test.name}</p>
                        <div className="mt-1 flex flex-wrap items-center gap-1 text-[10px] font-bold">
                          <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-emerald-700">
                            {test.durationMinutes || 30} min
                          </span>
                          <span className="rounded-full bg-slate-100 px-2 py-0.5 text-slate-700">
                            {test.pricePaise > 0 ? `₹${Math.round(test.pricePaise / 100)}` : 'Free'}
                          </span>
                          {(test.distributionMode === 'b2b' || test.distributionMode === 'both') && (
                            <span className="rounded-full bg-indigo-50 px-2 py-0.5 text-indigo-700">
                              B2B: {test.b2bSharePercent ?? 40}%
                            </span>
                          )}
                          {test.launchAt && (
                            <span className="rounded-full bg-indigo-50 px-2 py-0.5 text-indigo-700">
                              Launch: {new Date(test.launchAt).toLocaleString('en-IN', { dateStyle: 'short', timeStyle: 'short' })}
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-3.5">
                        <span className="rounded-full bg-blue-50 px-2.5 py-0.5 text-[11px] font-extrabold text-blue-800">
                          {test.examLevel || 'General'}
                        </span>
                        <p className="mt-1 font-bold text-slate-700">{test.subject}</p>
                        {test.chapterName && (
                          <p className="text-[10px] text-slate-500">{test.chapterName}</p>
                        )}
                      </td>
                      <td className="px-4 py-3.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <button
                            type="button"
                            disabled={busy || !onUpdateTest}
                            onClick={() =>
                              onUpdateTest &&
                              void onUpdateTest(test.id, {
                                testMode: test.testMode === 'group' ? 'single' : 'group',
                              })
                            }
                            title="Click to switch Single / Group Test"
                            className={`rounded-full px-2.5 py-1 text-[10px] font-extrabold transition cursor-pointer ${
                              test.testMode === 'group'
                                ? 'bg-purple-100 text-purple-800 hover:bg-purple-200'
                                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                            }`}
                          >
                            {test.testMode === 'group' ? 'Group Test' : 'Single Test'}
                          </button>
                          {test.isPublished ? (
                            <button
                              type="button"
                              disabled={busy || !onUpdateTest}
                              onClick={() => {
                                if (!onUpdateTest) return;
                                const isPriv = (test.distributionMode || test.visibility) === 'private';
                                void onUpdateTest(test.id, {
                                  visibility: isPriv ? 'public' : 'private',
                                  distributionMode: isPriv ? 'b2c' : 'private',
                                });
                              }}
                              title="Click to switch Private Link / Public"
                              className={`rounded-full px-2.5 py-1 text-[10px] font-extrabold transition cursor-pointer ${
                                (test.distributionMode || test.visibility) === 'private'
                                  ? 'bg-amber-100 text-amber-800 hover:bg-amber-200'
                                  : test.distributionMode === 'free'
                                    ? 'bg-emerald-100 text-emerald-800 hover:bg-emerald-200'
                                    : 'bg-sky-100 text-sky-800 hover:bg-sky-200'
                              }`}
                            >
                              {test.distributionMode === 'free'
                                ? 'Free Test'
                                : test.distributionMode === 'b2b'
                                  ? 'B2B'
                                  : test.distributionMode === 'both'
                                    ? 'B2B + B2C'
                                    : test.distributionMode === 'b2c'
                                      ? 'B2C'
                                      : test.visibility === 'private'
                                        ? 'Private Link'
                                        : 'Public'}
                            </button>
                          ) : (
                            <span className="rounded-full bg-slate-100 px-2.5 py-1 text-[10px] font-extrabold text-slate-500">
                              Draft
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-3.5">
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-black text-emerald-800">
                          {test.questionCount} / {test.targetQuestionCount || 25} Qs
                        </span>
                      </td>
                      <td className="px-4 py-3.5 text-right">
                        <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                          {(() => {
                            const openReps = questionReports.filter((r) => r.testId === test.id && r.status === 'open').length;
                            const totalReps = questionReports.filter((r) => r.testId === test.id).length;
                            if (totalReps === 0) return null;
                            return (
                              <button
                                type="button"
                                onClick={() => onOpenTestEditor(test.id)}
                                className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-[11px] font-extrabold cursor-pointer ${
                                  openReps > 0
                                    ? 'border-rose-300 bg-rose-50 text-rose-700 hover:bg-rose-100'
                                    : 'border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100'
                                }`}
                                title="View & edit student reported questions"
                              >
                                <AlertTriangle className="h-3.5 w-3.5" /> Report ({openReps > 0 ? openReps : totalReps})
                              </button>
                            );
                          })()}
                          {test.isPublished && (test.distributionMode || test.visibility) === 'private' && (
                            <button
                              type="button"
                              onClick={async () => {
                                try {
                                  if (navigator.clipboard?.writeText) {
                                    await navigator.clipboard.writeText(link);
                                  } else {
                                    const ta = document.createElement('textarea');
                                    ta.value = link;
                                    ta.style.position = 'fixed';
                                    ta.style.opacity = '0';
                                    document.body.appendChild(ta);
                                    ta.select();
                                    document.execCommand('copy');
                                    document.body.removeChild(ta);
                                  }
                                  if (notify) notify('ok', `Private share link copied: ${link}`);
                                } catch {
                                  if (notify) notify('err', `Could not copy automatically. Link: ${link}`);
                                }
                              }}
                              className="inline-flex items-center gap-1 rounded-lg border border-purple-200 bg-purple-50 px-2.5 py-1.5 text-[11px] font-extrabold text-[#7C3AED] hover:bg-purple-100 cursor-pointer"
                              title={link}
                            >
                              <Share2 className="h-3.5 w-3.5" /> Link
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => onOpenTestEditor(test.id)}
                            className="inline-flex items-center gap-1 rounded-lg bg-[#8B5CF6] px-3 py-1.5 text-[11px] font-extrabold text-white hover:bg-[#7C3AED] cursor-pointer"
                          >
                            <Edit3 className="h-3.5 w-3.5" /> Manage Qs
                          </button>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void onDeleteTest(test.id)}
                            className="rounded-lg border border-rose-200 p-1.5 text-rose-600 hover:bg-rose-50 cursor-pointer"
                            title="Delete Test"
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
        </div>
      )}
    </div>
  );
};

// ============================================================================
// 2. LIVE MCQ MART — NESTED FOLDERS, ICON/LOGO, IMPORT TESTS, B2C/B2B PRICING, PUBLISH
// ============================================================================
export interface LiveMcqMartManagerProps {
  channel: McqChannelProfile | null;
  martFolders: McqMartFolderItem[];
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
  onImportTestsToFolder: (folderId: string, testIds: string[]) => Promise<void>;
  onRemoveTestFromFolder: (folderId: string, testId: string) => Promise<void>;
  onOpenTestEditor: (testId: string) => void;
  notify: (kind: 'ok' | 'err', text: string) => void;
}

export const LiveMcqMartManager: React.FC<LiveMcqMartManagerProps> = ({
  channel,
  martFolders,
  allTests,
  busy,
  onCreateFolder,
  onUpdateFolder,
  onDeleteFolder,
  onImportTestsToFolder,
  onRemoveTestFromFolder,
  onOpenTestEditor,
  notify,
}) => {
  const [currentFolderId, setCurrentFolderId] = useState<string | null>(null);
  const [showFolderModal, setShowFolderModal] = useState(false);
  const [editingFolder, setEditingFolder] = useState<McqMartFolderItem | null>(null);

  // Create/Edit Folder form state
  const [fName, setFName] = useState('');
  const [fDesc, setFDesc] = useState('');
  const [fIconKey, setFIconKey] = useState('folder');
  const [fLogoUrl, setFLogoUrl] = useState('');

  // Import Tests modal state
  const [showImportModal, setShowImportModal] = useState(false);
  const [importSearch, setImportSearch] = useState('');
  const [selectedImportTestIds, setSelectedImportTestIds] = useState<Set<string>>(new Set());
  const [previewStudentView, setPreviewStudentView] = useState(false);

  // Root folder pricing editor state (keyed by folderId)
  const [pricingDrafts, setPricingDrafts] = useState<
    Record<string, { sellB2c: boolean; b2cPriceInr: string; sellB2b: boolean; b2bPriceInr: string }>
  >({});

  const folderById = useMemo(() => new Map(martFolders.map((f) => [f.id, f])), [martFolders]);
  const currentFolder = currentFolderId ? folderById.get(currentFolderId) ?? null : null;

  // Breadcrumb trail from root to currentFolder
  const breadcrumbs = useMemo(() => {
    const trail: McqMartFolderItem[] = [];
    let cur = currentFolder;
    const seen = new Set<string>();
    while (cur && !seen.has(cur.id)) {
      seen.add(cur.id);
      trail.unshift(cur);
      cur = cur.parentFolderId ? folderById.get(cur.parentFolderId) ?? null : null;
    }
    return trail;
  }, [currentFolder, folderById]);

  // Root package for the current view (if inside a nested folder)
  const activeRootFolder = breadcrumbs.length > 0 ? breadcrumbs[0] : null;

  const childFolders = useMemo(
    () => martFolders.filter((f) => (f.parentFolderId || null) === currentFolderId),
    [martFolders, currentFolderId],
  );

  // Count all nested sub-folders & tests inside any folder
  const getFolderStats = (rootId: string) => {
    let subFolders = 0;
    let totalTests = 0;
    const queue = [rootId];
    const visited = new Set<string>();
    while (queue.length > 0) {
      const id = queue.shift()!;
      if (visited.has(id)) continue;
      visited.add(id);
      const f = folderById.get(id);
      if (f) totalTests += f.testIds.length;
      for (const child of martFolders) {
        if (child.parentFolderId === id) {
          subFolders += 1;
          queue.push(child.id);
        }
      }
    }
    return { subFolders, totalTests };
  };

  const openCreateModal = () => {
    setEditingFolder(null);
    setFName('');
    setFDesc('');
    setFIconKey(currentFolderId ? 'layers' : 'book');
    setFLogoUrl('');
    setShowFolderModal(true);
  };

  const openEditModal = (folder: McqMartFolderItem) => {
    setEditingFolder(folder);
    setFName(folder.name);
    setFDesc(folder.description);
    setFIconKey(folder.iconKey || 'folder');
    setFLogoUrl(folder.logoUrl || '');
    setShowFolderModal(true);
  };

  const handleSaveFolderModal = async () => {
    if (!fName.trim()) {
      notify('err', 'Please enter a folder name.');
      return;
    }
    if (editingFolder) {
      await onUpdateFolder(editingFolder.id, {
        name: fName.trim(),
        description: fDesc.trim(),
        iconKey: fIconKey,
        logoUrl: fLogoUrl,
      });
    } else {
      await onCreateFolder({
        parentFolderId: currentFolderId,
        name: fName.trim(),
        description: fDesc.trim(),
        iconKey: fIconKey,
        logoUrl: fLogoUrl,
        sellB2c: true,
        b2cPriceInr: 0,
        sellB2b: false,
        b2bPriceInr: 0,
        isPublished: false,
      });
    }
    setShowFolderModal(false);
  };

  const handleLogoFileUpload = async (file: File | null) => {
    if (!file) return;
    try {
      const dataUrl = await readImageFileAsDataUrl(file);
      setFLogoUrl(dataUrl);
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Could not load image.');
    }
  };

  const getDraftPricing = (folder: McqMartFolderItem) => {
    return (
      pricingDrafts[folder.id] ?? {
        sellB2c: folder.sellB2c,
        b2cPriceInr: String(Math.round(folder.b2cPricePaise) / 100),
        sellB2b: folder.sellB2b,
        b2bPriceInr: String(Math.round(folder.b2bPricePaise) / 100),
      }
    );
  };

  const setDraftPricing = (
    folder: McqMartFolderItem,
    patch: Partial<{ sellB2c: boolean; b2cPriceInr: string; sellB2b: boolean; b2bPriceInr: string }>,
  ) => {
    const prev = getDraftPricing(folder);
    setPricingDrafts((all) => ({
      ...all,
      [folder.id]: { ...prev, ...patch },
    }));
  };

  const handleSavePricingAndPublish = async (folder: McqMartFolderItem, publishFlag?: boolean) => {
    const draft = getDraftPricing(folder);
    await onUpdateFolder(folder.id, {
      sellB2c: draft.sellB2c,
      b2cPriceInr: Math.max(0, Number(draft.b2cPriceInr) || 0),
      sellB2b: draft.sellB2b,
      b2bPriceInr: Math.max(0, Number(draft.b2bPriceInr) || 0),
      ...(publishFlag !== undefined ? { isPublished: publishFlag } : {}),
    });
  };

  const filteredImportTests = useMemo(() => {
    const q = importSearch.trim().toLowerCase();
    return allTests.filter((t) => {
      if (!q) return true;
      return (
        t.name.toLowerCase().includes(q) ||
        t.subject.toLowerCase().includes(q) ||
        (t.examLevel || '').toLowerCase().includes(q) ||
        (t.chapterName || '').toLowerCase().includes(q)
      );
    });
  }, [allTests, importSearch]);

  const handleConfirmImport = async () => {
    if (!currentFolderId) return;
    const ids = Array.from(selectedImportTestIds);
    if (ids.length === 0) {
      notify('err', 'Select at least one test to import.');
      return;
    }
    await onImportTestsToFolder(currentFolderId, ids);
    setSelectedImportTestIds(new Set());
    setShowImportModal(false);
  };

  return (
    <div className="space-y-5">
      {/* Header + Breadcrumbs */}
      <div className="rounded-3xl border border-slate-200 bg-white p-5 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-[11px] font-extrabold uppercase tracking-wider text-[#1D5CE5]">
              Live MCQ Mart · Nested Course Folders &amp; B2C / B2B Packaging
            </p>
            <h1 className="mt-0.5 text-xl font-black text-[#0B1942]">
              {currentFolder ? currentFolder.name : 'Live MCQ Mart Folders'}
            </h1>
            <p className="mt-0.5 text-xs text-slate-500">
              {currentFolder
                ? 'Create sub-folders inside (e.g. Math → Chapter-wise) or import tests from your Test List.'
                : 'Create course folders (e.g. SSC, UPSC, School), customize folder icons/logos, import tests inside, set folder-level B2C/B2B price, and Publish.'}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setPreviewStudentView((v) => !v)}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2.5 text-xs font-extrabold transition cursor-pointer ${
                previewStudentView
                  ? 'border-[#7C3AED] bg-[#7C3AED] text-white shadow-sm'
                  : 'border-[#D8C7FF] bg-[#FAF8FF] text-[#6D28D9] hover:bg-[#EDE6FF]'
              }`}
            >
              <Sparkles className="h-4 w-4" />
              {previewStudentView ? 'Exit Student Preview' : 'Preview Student Storefront'}
            </button>
            {!previewStudentView && currentFolder && (
              <button
                type="button"
                onClick={() => {
                  setSelectedImportTestIds(new Set());
                  setImportSearch('');
                  setShowImportModal(true);
                }}
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-extrabold text-white shadow-sm hover:bg-emerald-700 cursor-pointer"
              >
                <Import className="h-4 w-4" /> Import Test
              </button>
            )}
            {!previewStudentView && (
              <button
                type="button"
                onClick={openCreateModal}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#1D5CE5] px-4 py-2.5 text-xs font-extrabold text-white shadow-sm hover:bg-[#174BC2] cursor-pointer"
              >
                <FolderPlus className="h-4 w-4" />
                {currentFolder ? 'New Sub-Folder' : 'New Folder'}
              </button>
            )}
          </div>
        </div>

        {previewStudentView && (
          <div className="mt-5 border-t border-slate-100 pt-5">
            <div className="mb-3 flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-purple-100 px-3 py-1 text-[10px] font-black uppercase tracking-wider text-purple-800">
                Live Student Storefront Preview — Exactly what your students see
              </span>
            </div>
            <StudentChannelMartFolders
              channelName={channel?.channelName || 'My Academy'}
              channelHandle={channel?.handle || ''}
              martFolders={martFolders}
              onAttemptTest={(testId) => onOpenTestEditor(testId)}
              onShareFolder={(name) => notify('ok', `Share preview for "${name}"`)}
            />
          </div>
        )}

        {/* Breadcrumb Bar */}
        <div className="mt-4 flex flex-wrap items-center gap-1.5 border-t border-slate-100 pt-3 text-xs font-bold">
          <button
            type="button"
            onClick={() => setCurrentFolderId(null)}
            className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 transition cursor-pointer ${
              currentFolderId === null
                ? 'bg-blue-50 text-[#1D5CE5]'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            <ShoppingBag className="h-3.5 w-3.5" /> Live MCQ Mart
          </button>
          {breadcrumbs.map((crumb, idx) => (
            <React.Fragment key={crumb.id}>
              <ChevronRight className="h-3.5 w-3.5 text-slate-400" />
              <button
                type="button"
                onClick={() => setCurrentFolderId(crumb.id)}
                className={`rounded-lg px-2.5 py-1 transition cursor-pointer ${
                  idx === breadcrumbs.length - 1
                    ? 'bg-blue-50 text-[#1D5CE5]'
                    : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                {crumb.name}
              </button>
            </React.Fragment>
          ))}
        </div>
      </div>

      {/* Folders / Sub-folders Grid */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-black text-[#0B1942]">
            {currentFolder ? `Sub-Folders inside "${currentFolder.name}"` : 'Your Folders'} ({childFolders.length})
          </h2>
        </div>

        {childFolders.length === 0 ? (
          <div className="rounded-3xl border border-dashed border-slate-300 bg-white p-8 text-center">
            <FolderOpen className="mx-auto h-9 w-9 text-slate-300" />
            <p className="mt-2 text-sm font-black text-[#0B1942]">
              {currentFolder ? 'No Sub-Folders Here Yet' : 'No Folders Created Yet'}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              {currentFolder
                ? 'Click "New Sub-Folder" (e.g. Math, Reasoning, Chapter-1) or click "Import Test" to add tests directly here.'
                : 'Click "New Folder" to create your first course folder (e.g. SSC, UPSC, Class 10), then open it to add sub-folders and import tests.'}
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
            {childFolders.map((folder) => {
              const stats = getFolderStats(folder.id);
              const isRoot = !folder.parentFolderId;
              const draft = getDraftPricing(folder);
              const b2cPrice = Math.round(folder.b2cPricePaise) / 100;
              const b2bPrice = Math.round(folder.b2bPricePaise) / 100;

              return (
                <div
                  key={folder.id}
                  className="flex flex-col justify-between rounded-3xl border border-slate-200 bg-white p-4 shadow-xs transition hover:border-blue-300"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => setCurrentFolderId(folder.id)}
                        className="flex flex-1 items-center gap-3 text-left cursor-pointer"
                      >
                        {renderFolderVisual(folder.iconKey, folder.logoUrl)}
                        <div className="min-w-0">
                          <h3 className="truncate text-sm font-black text-[#0B1942] hover:text-[#1D5CE5]">
                            {folder.name}
                          </h3>
                          <p className="mt-0.5 text-[11px] font-semibold text-slate-500">
                            {stats.subFolders} Sub-folders · {stats.totalTests} Tests
                          </p>
                        </div>
                      </button>

                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => openEditModal(folder)}
                          className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 cursor-pointer"
                          title="Edit Folder / Icon / Logo"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => {
                            const detail = stats.subFolders > 0 || stats.totalTests > 0
                              ? ` (${stats.subFolders} sub-folder(s), ${stats.totalTests} linked test(s))`
                              : '';
                            if (window.confirm(`Delete folder "${folder.name}"${detail}? Original tests in Test List remain safe.`)) {
                              void onDeleteFolder(folder.id);
                            }
                          }}
                          className="rounded-lg p-1.5 text-rose-500 hover:bg-rose-50 cursor-pointer"
                          title="Delete Folder"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>

                    {folder.description && (
                      <p className="mt-2 line-clamp-2 text-[11px] text-slate-600">{folder.description}</p>
                    )}

                    <div className="mt-3 flex flex-wrap items-center gap-1.5">
                      {isRoot && (
                        <span
                          className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-black ${
                            folder.isPublished
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-slate-100 text-slate-600'
                          }`}
                        >
                          <CheckCircle2 className="h-3 w-3" />
                          {folder.isPublished ? 'Published on Channel' : 'Draft'}
                        </span>
                      )}
                      {isRoot && folder.sellB2c && (
                        <span className="rounded-full bg-blue-50 px-2.5 py-0.5 text-[10px] font-black text-blue-800">
                          B2C: {b2cPrice > 0 ? `₹${b2cPrice}` : 'FREE'}
                        </span>
                      )}
                      {isRoot && folder.sellB2b && (
                        <span className="rounded-full bg-purple-50 px-2.5 py-0.5 text-[10px] font-black text-purple-800">
                          B2B Academy: ₹{b2bPrice}
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Open Folder Button */}
                  <button
                    type="button"
                    onClick={() => setCurrentFolderId(folder.id)}
                    className="mt-3 flex w-full items-center justify-center gap-1.5 rounded-xl bg-slate-100 py-2 text-xs font-extrabold text-[#0B1942] hover:bg-blue-50 hover:text-[#1D5CE5] cursor-pointer"
                  >
                    <FolderOpen className="h-3.5 w-3.5" /> Open Folder (Add Sub-Folders / Import Tests)
                  </button>

                  {/* Root Folder Pricing (B2C + B2B) & Publish Controls RIGHT BELOW THE FOLDER */}
                  {isRoot && (
                    <div className="mt-3 space-y-2.5 rounded-2xl border border-slate-200 bg-slate-50/80 p-3">
                      <p className="text-[10px] font-black uppercase tracking-wider text-slate-500">
                        Folder Package Pricing (Total Folder Price)
                      </p>

                      {/* B2C Option */}
                      <div className="flex items-center justify-between gap-2">
                        <label className="flex items-center gap-1.5 text-[11px] font-extrabold text-slate-700 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={draft.sellB2c}
                            onChange={(e) => setDraftPricing(folder, { sellB2c: e.target.checked })}
                            className="h-3.5 w-3.5 accent-[#1D5CE5]"
                          />
                          <Users className="h-3.5 w-3.5 text-blue-600" /> B2C (Students)
                        </label>
                        {draft.sellB2c && (
                          <div className="flex items-center gap-1">
                            <span className="text-[11px] font-bold text-slate-500">₹</span>
                            <input
                              type="number"
                              min="0"
                              value={draft.b2cPriceInr}
                              onChange={(e) => setDraftPricing(folder, { b2cPriceInr: e.target.value })}
                              className="w-20 rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs font-bold"
                              placeholder="0"
                            />
                          </div>
                        )}
                      </div>

                      {/* B2B Option */}
                      <div className="flex items-center justify-between gap-2">
                        <label className="flex items-center gap-1.5 text-[11px] font-extrabold text-slate-700 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={draft.sellB2b}
                            onChange={(e) => setDraftPricing(folder, { sellB2b: e.target.checked })}
                            className="h-3.5 w-3.5 accent-purple-600"
                          />
                          <Building2 className="h-3.5 w-3.5 text-purple-600" /> B2B (Other Academies)
                        </label>
                        {draft.sellB2b && (
                          <div className="flex items-center gap-1">
                            <span className="text-[11px] font-bold text-slate-500">₹</span>
                            <input
                              type="number"
                              min="0"
                              value={draft.b2bPriceInr}
                              onChange={(e) => setDraftPricing(folder, { b2bPriceInr: e.target.value })}
                              className="w-20 rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs font-bold"
                              placeholder="999"
                            />
                          </div>
                        )}
                      </div>

                      <div className="flex items-center gap-2 pt-1">
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleSavePricingAndPublish(folder)}
                          className="flex-1 rounded-xl border border-slate-200 bg-white py-1.5 text-[11px] font-extrabold text-slate-700 hover:bg-slate-100 cursor-pointer"
                        >
                          Save Price
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleSavePricingAndPublish(folder, !folder.isPublished)}
                          className={`flex-1 rounded-xl py-1.5 text-[11px] font-extrabold text-white cursor-pointer ${
                            folder.isPublished
                              ? 'bg-slate-600 hover:bg-slate-700'
                              : 'bg-emerald-600 hover:bg-emerald-700'
                          }`}
                        >
                          {folder.isPublished ? 'Unpublish' : 'Publish Folder'}
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Imported Tests inside Current Open Folder */}
      {currentFolder && (
        <div className="space-y-3 rounded-3xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-black text-[#0B1942]">
                Imported Tests in &ldquo;{currentFolder.name}&rdquo; ({(currentFolder.tests ?? []).length})
              </h2>
              <p className="text-[11px] text-slate-500">
                Students open this folder to attempt these tests. Pricing is controlled at the top folder level (
                {activeRootFolder?.name}).
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setSelectedImportTestIds(new Set());
                setImportSearch('');
                setShowImportModal(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-extrabold text-white hover:bg-emerald-700 cursor-pointer"
            >
              <Import className="h-3.5 w-3.5" /> Import Test from Test List
            </button>
          </div>

          {(currentFolder.tests ?? []).length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-200 p-6 text-center text-xs text-slate-500">
              No tests imported into this folder yet. Click <strong>Import Test</strong> above to pick tests from your Exam / Test List.
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {(currentFolder.tests ?? []).map((t) => (
                <div
                  key={t.id}
                  className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-slate-50 p-3.5"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <span className="rounded-full bg-blue-100 px-2 py-0.5 text-[10px] font-black text-blue-900">
                        {t.examLevel || t.subject}
                      </span>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void onRemoveTestFromFolder(currentFolder.id, t.id)}
                        className="rounded-lg p-1 text-rose-500 hover:bg-rose-50 cursor-pointer"
                        title="Remove from this folder"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    <h3 className="mt-2 text-xs font-black text-[#0B1942]">{t.name}</h3>
                    <p className="mt-0.5 text-[11px] font-semibold text-slate-500">
                      {t.subject}
                      {t.chapterName ? ` · ${t.chapterName}` : ''} · {t.questionCount} Qs
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onOpenTestEditor(t.id)}
                    className="mt-3 w-full rounded-xl border border-slate-200 bg-white py-1.5 text-[11px] font-extrabold text-[#1D5CE5] hover:bg-blue-50 cursor-pointer"
                  >
                    Edit Questions
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Create / Edit Folder Modal (with Icon + Academy Logo + Custom Subject Logo) */}
      {showFolderModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-lg rounded-3xl border border-slate-200 bg-white p-6 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-black text-[#0B1942]">
                {editingFolder
                  ? `Edit Folder: ${editingFolder.name}`
                  : currentFolder
                    ? `New Sub-Folder inside "${currentFolder.name}"`
                    : 'Create New Live MCQ Mart Folder'}
              </h3>
              <button
                type="button"
                onClick={() => setShowFolderModal(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 space-y-3.5">
              <div>
                <label className="text-[11px] font-extrabold text-slate-700">Folder Name *</label>
                <input
                  value={fName}
                  onChange={(e) => setFName(e.target.value)}
                  placeholder={currentFolder ? 'e.g. Mathematics, Percentage, Chapter 1' : 'e.g. SSC CGL 2026 Complete Pack'}
                  className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2.5 text-xs font-bold"
                />
              </div>

              <div>
                <label className="text-[11px] font-extrabold text-slate-700">Short Description (Optional)</label>
                <input
                  value={fDesc}
                  onChange={(e) => setFDesc(e.target.value)}
                  placeholder="e.g. Chapter-wise + Full Mock Tests with Solutions"
                  className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
                />
              </div>

              {/* Icon & Custom Logo Picker */}
              <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-black text-[#0B1942]">Folder Icon / Academy or Subject Logo</span>
                  {renderFolderVisual(fIconKey, fLogoUrl, 'h-10 w-10', 'h-5 w-5')}
                </div>

                <div className="mt-2.5 grid grid-cols-4 gap-1.5">
                  {MART_FOLDER_ICONS.map(({ key, label, Icon }) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => {
                        setFIconKey(key);
                        setFLogoUrl('');
                      }}
                      className={`flex flex-col items-center gap-1 rounded-xl border py-2 text-[10px] font-bold transition cursor-pointer ${
                        !fLogoUrl && fIconKey === key
                          ? 'border-[#1D5CE5] bg-blue-50 text-[#1D5CE5]'
                          : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-100'
                      }`}
                    >
                      <Icon className="h-4 w-4" />
                      <span>{label}</span>
                    </button>
                  ))}
                </div>

                <div className="mt-3 flex flex-wrap items-center gap-2">
                  {channel?.logoUrl && (
                    <button
                      type="button"
                      onClick={() => setFLogoUrl(channel.logoUrl || '')}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-blue-200 bg-blue-50 px-3 py-1.5 text-[11px] font-extrabold text-blue-800 hover:bg-blue-100 cursor-pointer"
                    >
                      <Award className="h-3.5 w-3.5" /> Use Academy Logo
                    </button>
                  )}
                  <label className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-[11px] font-extrabold text-slate-700 hover:bg-slate-100 cursor-pointer">
                    <ImagePlus className="h-3.5 w-3.5 text-[#1D5CE5]" /> Upload Subject / Custom Logo
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      className="hidden"
                      onChange={(e) => void handleLogoFileUpload(e.target.files?.[0] ?? null)}
                    />
                  </label>
                  {fLogoUrl && (
                    <button
                      type="button"
                      onClick={() => setFLogoUrl('')}
                      className="text-[11px] font-bold text-rose-600 hover:underline cursor-pointer"
                    >
                      Remove Logo
                    </button>
                  )}
                </div>
              </div>
            </div>

            <div className="mt-5 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowFolderModal(false)}
                className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-bold text-slate-600 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleSaveFolderModal()}
                className="rounded-xl bg-[#1D5CE5] px-5 py-2 text-xs font-extrabold text-white hover:bg-[#174BC2] disabled:opacity-60 cursor-pointer"
              >
                {busy ? 'Saving...' : editingFolder ? 'Save Changes' : 'Create Folder'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Import Test Modal (Scrollable Exam / Test List Picker) */}
      {showImportModal && currentFolder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs">
          <div className="flex max-h-[85vh] w-full max-w-2xl flex-col rounded-3xl border border-slate-200 bg-white p-6 shadow-2xl">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="text-base font-black text-[#0B1942]">
                  Import Tests into &ldquo;{currentFolder.name}&rdquo;
                </h3>
                <p className="text-[11px] text-slate-500">
                  Scroll and select tests from your Test List (Exam List) to import into this folder.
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
                value={importSearch}
                onChange={(e) => setImportSearch(e.target.value)}
                placeholder="Search tests by name, course, subject, or chapter..."
                className="w-full rounded-xl border border-slate-200 py-2 pl-9 pr-3 text-xs"
              />
            </div>

            <div className="mt-3 flex-1 space-y-2 overflow-y-auto pr-1">
              {filteredImportTests.length === 0 ? (
                <p className="py-10 text-center text-xs text-slate-500">
                  No tests available. Create a test first in MCQ Question Bank.
                </p>
              ) : (
                filteredImportTests.map((t) => {
                  const alreadyInFolder = currentFolder.testIds.includes(t.id);
                  const checked = selectedImportTestIds.has(t.id);
                  return (
                    <label
                      key={t.id}
                      className={`flex items-center justify-between gap-3 rounded-2xl border p-3 transition ${
                        alreadyInFolder
                          ? 'border-emerald-200 bg-emerald-50/50 opacity-75'
                          : checked
                            ? 'border-[#1D5CE5] bg-blue-50/60 cursor-pointer'
                            : 'border-slate-200 bg-white hover:bg-slate-50 cursor-pointer'
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <input
                          type="checkbox"
                          disabled={alreadyInFolder}
                          checked={alreadyInFolder || checked}
                          onChange={(e) => {
                            setSelectedImportTestIds((prev) => {
                              const next = new Set(prev);
                              if (e.target.checked) next.add(t.id);
                              else next.delete(t.id);
                              return next;
                            });
                          }}
                          className="h-4 w-4 accent-[#1D5CE5]"
                        />
                        <div className="min-w-0">
                          <p className="truncate text-xs font-black text-[#0B1942]">{t.name}</p>
                          <p className="text-[11px] font-semibold text-slate-500">
                            {t.examLevel || 'Course'} · {t.subject}
                            {t.chapterName ? ` · ${t.chapterName}` : ''} · {t.questionCount} Qs
                          </p>
                        </div>
                      </div>
                      {alreadyInFolder ? (
                        <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-[10px] font-black text-emerald-800">
                          <Check className="h-3 w-3" /> Imported
                        </span>
                      ) : (
                        <span className="shrink-0 rounded-full bg-slate-100 px-2.5 py-0.5 text-[10px] font-bold text-slate-600">
                          {t.questionCount} / {t.targetQuestionCount || 25} Qs
                        </span>
                      )}
                    </label>
                  );
                })
              )}
            </div>

            <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3">
              <span className="text-xs font-bold text-slate-600">
                Selected: {selectedImportTestIds.size} test(s)
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowImportModal(false)}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-bold text-slate-600 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={busy || selectedImportTestIds.size === 0}
                  onClick={() => void handleConfirmImport()}
                  className="rounded-xl bg-emerald-600 px-5 py-2 text-xs font-extrabold text-white hover:bg-emerald-700 disabled:opacity-50 cursor-pointer"
                >
                  {busy ? 'Importing...' : `Import ${selectedImportTestIds.size || ''} Test(s)`}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

// ============================================================================
// 3. STUDENT-FACING CHANNEL MCQ MART FOLDER EXPLORER (SHOWS PUBLISHED FOLDERS ONLY!)
// ============================================================================
export interface StudentChannelMartFoldersProps {
  channelName: string;
  channelHandle: string;
  martFolders: McqMartFolderItem[];
  onAttemptTest: (testId: string) => void;
  onShareFolder: (folderName: string) => void;
}

export const StudentChannelMartFolders: React.FC<StudentChannelMartFoldersProps> = ({
  channelName,
  martFolders,
  onAttemptTest,
  onShareFolder,
}) => {
  const [openFolderId, setOpenFolderId] = useState<string | null>(null);
  const [studentSearch, setStudentSearch] = useState('');
  const folderById = useMemo(() => new Map(martFolders.map((f) => [f.id, f])), [martFolders]);
  const openFolder = openFolderId ? folderById.get(openFolderId) ?? null : null;

  const breadcrumbs = useMemo(() => {
    const trail: McqMartFolderItem[] = [];
    let cur = openFolder;
    const seen = new Set<string>();
    while (cur && !seen.has(cur.id)) {
      seen.add(cur.id);
      trail.unshift(cur);
      cur = cur.parentFolderId ? folderById.get(cur.parentFolderId) ?? null : null;
    }
    return trail;
  }, [openFolder, folderById]);

  const visibleFolders = useMemo(() => {
    const q = studentSearch.trim().toLowerCase();
    return martFolders.filter((f) => {
      if ((f.parentFolderId || null) !== openFolderId) return false;
      if (!q) return true;
      return f.name.toLowerCase().includes(q) || (f.description || '').toLowerCase().includes(q);
    });
  }, [martFolders, openFolderId, studentSearch]);

  const countNested = (rootId: string) => {
    let subFolders = 0;
    let totalTests = 0;
    const queue = [rootId];
    const visited = new Set<string>();
    while (queue.length > 0) {
      const id = queue.shift()!;
      if (visited.has(id)) continue;
      visited.add(id);
      const f = folderById.get(id);
      if (f) totalTests += (f.tests ?? []).length || f.testIds.length;
      for (const child of martFolders) {
        if (child.parentFolderId === id) {
          subFolders += 1;
          queue.push(child.id);
        }
      }
    }
    return { subFolders, totalTests };
  };

  const rootCount = useMemo(() => martFolders.filter((f) => !f.parentFolderId).length, [martFolders]);
  const totalStoreTests = useMemo(
    () => martFolders.reduce((sum, f) => sum + ((f.tests ?? []).length || f.testIds.length), 0),
    [martFolders],
  );

  if (martFolders.length === 0) return null;

  return (
    <div className="space-y-5">
      {/* Attractive Student Storefront Hero */}
      <div className="overflow-hidden rounded-3xl border border-[#C4B5FD]/60 bg-gradient-to-r from-[#0B1942] via-[#2E1065] to-[#1D5CE5] p-5 text-white shadow-md">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-400 px-3 py-0.5 text-[10px] font-black uppercase tracking-wider text-[#0B1942]">
              <Sparkles className="h-3 w-3" /> Official Test Series Store
            </span>
            <h2 className="mt-2 text-xl font-black tracking-tight sm:text-2xl">
              {channelName} <span className="text-amber-300">Live MCQ Mart</span>
            </h2>
            <p className="mt-1 text-xs font-medium text-blue-100/90">
              Real CBT Exam Interface · Instant Rank &amp; Percentile · Detailed Explanations
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="rounded-2xl border border-white/15 bg-white/10 px-3.5 py-2 text-center backdrop-blur-xs">
              <p className="text-base font-black text-amber-300">{rootCount}</p>
              <p className="text-[10px] font-bold uppercase text-blue-100">Courses</p>
            </div>
            <div className="rounded-2xl border border-white/15 bg-white/10 px-3.5 py-2 text-center backdrop-blur-xs">
              <p className="text-base font-black text-emerald-300">{totalStoreTests}</p>
              <p className="text-[10px] font-bold uppercase text-blue-100">CBT Tests</p>
            </div>
          </div>
        </div>

        {/* Search Bar inside Hero */}
        <div className="relative mt-4 max-w-md">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-purple-200" />
          <input
            type="text"
            value={studentSearch}
            onChange={(e) => setStudentSearch(e.target.value)}
            placeholder="Search courses, batches, or test series..."
            className="w-full rounded-2xl border border-white/20 bg-white/10 py-2.5 pl-10 pr-4 text-xs font-semibold text-white placeholder:text-purple-200/80 backdrop-blur-xs focus:border-amber-300 focus:bg-white/15 focus:outline-none"
          />
        </div>
      </div>

      {/* Breadcrumb if student drilled inside a folder */}
      {openFolder && (
        <div className="flex flex-wrap items-center gap-1.5 rounded-2xl border border-[#D8C7FF] bg-[#FAF8FF] px-4 py-2.5 text-xs font-bold">
          <button
            type="button"
            onClick={() => setOpenFolderId(null)}
            className="inline-flex items-center gap-1.5 text-[#6D28D9] hover:underline cursor-pointer"
          >
            <ShoppingBag className="h-3.5 w-3.5" /> All Courses
          </button>
          {breadcrumbs.map((crumb) => (
            <React.Fragment key={crumb.id}>
              <ChevronRight className="h-3.5 w-3.5 text-slate-400" />
              <button
                type="button"
                onClick={() => setOpenFolderId(crumb.id)}
                className="text-[#0B1942] hover:underline cursor-pointer"
              >
                {crumb.name}
              </button>
            </React.Fragment>
          ))}
        </div>
      )}

      {/* Attractive Course / Batch Folder Cards */}
      {visibleFolders.length > 0 && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {visibleFolders.map((folder, idx) => {
            const stats = countNested(folder.id);
            const isRoot = !folder.parentFolderId;
            const b2cPrice = Math.round(folder.b2cPricePaise) / 100;
            const b2bPrice = Math.round(folder.b2bPricePaise) / 100;
            const accentGrad = [
              'from-[#7C3AED] to-[#1D5CE5]',
              'from-emerald-500 to-teal-600',
              'from-amber-500 to-orange-600',
              'from-rose-500 to-purple-600',
            ][idx % 4];
            return (
              <div
                key={folder.id}
                className="group flex flex-col justify-between overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-xs transition duration-200 hover:-translate-y-1 hover:border-[#C4B5FD] hover:shadow-lg"
              >
                <div>
                  <div className={`h-2 w-full bg-gradient-to-r ${accentGrad}`} />
                  <div className="p-5">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        {renderFolderVisual(folder.iconKey, folder.logoUrl, 'h-14 w-14', 'h-7 w-7')}
                        <div className="min-w-0">
                          <span className="inline-flex items-center rounded-full bg-[#F5F0FF] px-2 py-0.5 text-[9.5px] font-black uppercase tracking-wider text-[#6D28D9]">
                            {isRoot ? 'Course Pack' : 'Sub-Module'}
                          </span>
                          <h3 className="mt-1 truncate text-base font-black text-[#0B1942] group-hover:text-[#6D28D9]">
                            {folder.name}
                          </h3>
                        </div>
                      </div>
                    </div>

                    {folder.description && (
                      <p className="mt-2.5 line-clamp-2 text-xs font-medium leading-relaxed text-slate-600">
                        {folder.description}
                      </p>
                    )}

                    <div className="mt-3.5 flex flex-wrap items-center gap-1.5">
                      <span className="inline-flex items-center gap-1 rounded-full bg-blue-50 px-2.5 py-1 text-[10.5px] font-extrabold text-[#1D5CE5]">
                        <FileText className="h-3 w-3" /> {stats.totalTests} Test{stats.totalTests === 1 ? '' : 's'}
                      </span>
                      {stats.subFolders > 0 && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-1 text-[10.5px] font-extrabold text-slate-700">
                          <FolderOpen className="h-3 w-3" /> {stats.subFolders} Modules
                        </span>
                      )}
                      {isRoot && folder.sellB2c && (
                        <span className="inline-flex items-center gap-0.5 rounded-full bg-emerald-100 px-2.5 py-1 text-[10.5px] font-black text-emerald-800">
                          {b2cPrice > 0 ? (
                            <>
                              <IndianRupee className="h-3 w-3" /> {b2cPrice} Full Pack
                            </>
                          ) : (
                            'FREE Access'
                          )}
                        </span>
                      )}
                      {isRoot && folder.sellB2b && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-purple-100 px-2.5 py-1 text-[10px] font-black text-purple-800">
                          <Building2 className="h-3 w-3" /> B2B ₹{b2bPrice}
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2 border-t border-slate-100 bg-slate-50/70 px-5 py-3.5">
                  <button
                    type="button"
                    onClick={() => setOpenFolderId(folder.id)}
                    className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-[#7C3AED] to-[#1D5CE5] py-2.5 text-xs font-black text-white shadow-xs hover:brightness-105 cursor-pointer"
                  >
                    <FolderOpen className="h-3.5 w-3.5" /> Explore &amp; Attempt
                  </button>
                  <button
                    type="button"
                    onClick={() => onShareFolder(folder.name)}
                    className="inline-flex items-center justify-center rounded-xl border border-emerald-200 bg-white p-2.5 text-emerald-700 hover:bg-emerald-50 cursor-pointer"
                    title="Share Course on WhatsApp"
                  >
                    <Share2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Tests inside the Opened Folder */}
      {openFolder && (openFolder.tests ?? []).length > 0 && (
        <div className="space-y-3 pt-2">
          <h3 className="flex items-center gap-2 text-sm font-black text-[#0B1942]">
            <FileText className="h-4 w-4 text-[#7C3AED]" />
            Available CBT Tests in &ldquo;{openFolder.name}&rdquo; ({(openFolder.tests ?? []).length})
          </h3>
          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
            {(openFolder.tests ?? []).map((t) => (
              <div
                key={t.id}
                className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-4 shadow-xs transition hover:border-emerald-300 hover:shadow-md"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="rounded-full bg-[#F5F0FF] px-2.5 py-0.5 text-[10px] font-black text-[#6D28D9]">
                      {t.subject}
                    </span>
                    <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-extrabold text-emerald-700">
                      {t.questionCount} MCQs
                    </span>
                  </div>
                  <h4 className="mt-2.5 text-sm font-black text-[#0B1942]">{t.name}</h4>
                  <p className="mt-1 text-[11px] font-semibold text-slate-500">
                    {t.examLevel ? `${t.examLevel}` : 'Online CBT Mock'}
                    {t.chapterName ? ` · ${t.chapterName}` : ''}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onAttemptTest(t.id)}
                  className="mt-4 inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-emerald-600 py-2.5 text-xs font-black text-white shadow-xs hover:bg-emerald-700 cursor-pointer"
                >
                  <Play className="h-3.5 w-3.5" /> Start CBT Test
                </button>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
