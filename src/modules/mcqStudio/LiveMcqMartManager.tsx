import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Award,
  BarChart3,
  BookOpen,
  Building2,
  Calculator,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Edit3,
  Eye,
  FileText,
  FlaskConical,
  Folder,
  FolderOpen,
  FolderPlus,
  Gift,
  Globe,
  GraduationCap,
  Heart,
  ImagePlus,
  Import,
  IndianRupee,
  Info,
  Layers,
  LayoutGrid,
  List,
  ListChecks,
  Lock,
  Monitor,
  Percent,
  Play,
  Plus,
  Search,
  Share2,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Trash2,
  Users,
  X,
  Zap,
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

const VALIDITY_PRESETS: Array<{ days: number; label: string }> = [
  { days: 0, label: 'Lifetime' },
  { days: 30, label: '1 Month (30d)' },
  { days: 90, label: '3 Months (90d)' },
  { days: 180, label: '6 Months (180d)' },
  { days: 365, label: '1 Year (365d)' },
  { days: 730, label: '2 Years (730d)' },
];

export const formatValidityLabel = (days?: number): string => {
  const d = Math.max(0, Math.round(Number(days) || 0));
  if (d === 0) return 'Lifetime';
  if (d === 30) return '1 Month';
  if (d === 90) return '3 Months';
  if (d === 180) return '6 Months';
  if (d === 365) return '1 Year';
  if (d === 730) return '2 Years';
  return `${d} Days`;
};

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
  academyBannerUrl?: string;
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
      b2bSharePercent?: number;
      b2bDemoTestIds?: string[];
      validityDays?: number;
      freeDemoDays?: number;
      isPublished?: boolean;
    },
  ) => Promise<void>;
  onDeleteFolder: (folderId: string) => Promise<void>;
  onImportTestsToFolder: (folderId: string, testIds: string[]) => Promise<boolean | void>;
  onRemoveTestFromFolder: (folderId: string, testId: string) => Promise<void>;
  onOpenTestEditor: (testId: string) => void;
  notify: (kind: 'ok' | 'err', text: string) => void;
}

export const LiveMcqMartManager: React.FC<LiveMcqMartManagerProps> = ({
  channel,
  academyBannerUrl,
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
    Record<string, { sellB2c: boolean; b2cPriceInr: string; sellB2b: boolean; b2bSharePercent: string; validityDays: string; freeDemoDays: string }>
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
        b2bSharePercent: String(folder.b2bSharePercent ?? 40),
        validityDays: String(folder.validityDays ?? 0),
        freeDemoDays: String(folder.freeDemoDays ?? 0),
      }
    );
  };

  const setDraftPricing = (
    folder: McqMartFolderItem,
    patch: Partial<{ sellB2c: boolean; b2cPriceInr: string; sellB2b: boolean; b2bSharePercent: string; validityDays: string; freeDemoDays: string }>,
  ) => {
    const prev = getDraftPricing(folder);
    setPricingDrafts((all) => ({
      ...all,
      [folder.id]: { ...prev, ...patch },
    }));
  };

  const handleSavePricingAndPublish = async (folder: McqMartFolderItem, publishFlag?: boolean) => {
    const draft = getDraftPricing(folder);
    const b2cPriceInr = Math.max(0, Number(draft.b2cPriceInr) || 0);
    const minFloorPaise = folder.minFloorPricePaise ?? 0;
    if (folder.isImportedB2b && minFloorPaise > 0 && Math.round(b2cPriceInr * 100) < minFloorPaise) {
      notify('err', `Minimum price is locked at ₹${Math.round(minFloorPaise / 100)} by the original creator. You can increase it, not lower it.`);
      return;
    }
    const sharePct = Math.max(0, Math.min(90, Math.round(Number(draft.b2bSharePercent) || 0)));
    const validityDays = Math.max(0, Math.min(3650, Math.round(Number(draft.validityDays) || 0)));
    const freeDemoDays = Math.max(0, Math.min(90, Math.round(Number(draft.freeDemoDays) || 0)));
    await onUpdateFolder(folder.id, {
      sellB2c: draft.sellB2c,
      b2cPriceInr,
      sellB2b: folder.isImportedB2b ? false : draft.sellB2b,
      b2bPriceInr: 0,
      b2bSharePercent: sharePct,
      validityDays,
      freeDemoDays,
      ...(publishFlag !== undefined ? { isPublished: publishFlag } : {}),
    });
  };

  const handleToggleB2bDemoTest = async (rootFolder: McqMartFolderItem, testId: string) => {
    const cur = rootFolder.b2bDemoTestIds ?? [];
    const next = cur.includes(testId) ? cur.filter((id) => id !== testId) : [...cur, testId];
    await onUpdateFolder(rootFolder.id, { b2bDemoTestIds: next });
    notify('ok', cur.includes(testId) ? 'Removed from B2B Demo Tests.' : 'Marked as B2B Demo Test for partner academies!');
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
              academyBannerUrl={academyBannerUrl || channel?.bannerUrl || ''}
              academyLogoUrl={channel?.logoUrl || ''}
              martFolders={martFolders}
              onAttemptTest={(testId) => onOpenTestEditor(testId)}
              onShareFolder={(name) => notify('ok', `Share preview for "${name}"`)}
              onExitPreview={() => setPreviewStudentView(false)}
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

                  {/* Root Folder Pricing, Validity, Free Demo & Universe Mela Split Controls */}
                  {isRoot && (() => {
                    const isLockedB2b = Boolean(folder.isImportedB2b);
                    const minFloorInr = Math.round((folder.minFloorPricePaise ?? 0) / 100);
                    const currentPriceNum = Math.max(0, Number(draft.b2cPriceInr) || 0);
                    const creatorPct = Math.max(0, Math.min(90, Math.round(Number(draft.b2bSharePercent) || folder.b2bSharePercent || 40)));
                    const creatorCut = Math.round((currentPriceNum * creatorPct) / 100);
                    const partnerCut = Math.max(0, currentPriceNum - creatorCut);
                    return (
                      <div className="mt-3 space-y-2.5 rounded-2xl border border-slate-200 bg-slate-50/80 p-3">
                        <p className="text-[10px] font-black uppercase tracking-wider text-slate-500">
                          Course Pricing, Validity &amp; Free Demo
                        </p>

                        {isLockedB2b && (
                          <div className="rounded-xl border border-amber-200 bg-amber-50/90 px-2.5 py-2 text-[10px] font-bold text-amber-900 space-y-1">
                            <p className="inline-flex items-center gap-1 font-black text-amber-950">
                              <Lock className="h-3 w-3 text-amber-700" /> Partner Pack (Creator Terms Locked)
                            </p>
                            <p>
                              Min Price: <strong>₹{minFloorInr}</strong> · Validity: <strong>{formatValidityLabel(folder.validityDays)}</strong> · Free Demo: <strong>{(folder.freeDemoDays ?? 0) > 0 ? `${folder.freeDemoDays} Days` : 'None'}</strong>
                            </p>
                          </div>
                        )}

                        {/* B2C Student Price */}
                        <div className="flex items-center justify-between gap-2">
                          <label className="flex items-center gap-1.5 text-[11px] font-extrabold text-slate-700 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={draft.sellB2c}
                              onChange={(e) => setDraftPricing(folder, { sellB2c: e.target.checked })}
                              className="h-3.5 w-3.5 accent-[#1D5CE5]"
                            />
                            <Users className="h-3.5 w-3.5 text-blue-600" /> Student Price
                          </label>
                          {draft.sellB2c && (
                            <div className="flex items-center gap-1">
                              <span className="text-[11px] font-bold text-slate-500">₹</span>
                              <input
                                type="number"
                                min={isLockedB2b ? minFloorInr : 0}
                                value={draft.b2cPriceInr}
                                onChange={(e) => setDraftPricing(folder, { b2cPriceInr: e.target.value })}
                                className="w-20 rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs font-bold"
                                placeholder="0"
                              />
                            </div>
                          )}
                        </div>

                        {/* Live Revenue Split Preview for Partner Imported Courses */}
                        {isLockedB2b && draft.sellB2c && currentPriceNum > 0 && (
                          <div className="rounded-xl border border-purple-200 bg-purple-50/70 px-2.5 py-1.5 text-[10px] font-bold text-purple-900">
                            At <strong>₹{currentPriceNum}</strong>: Creator gets <strong>₹{creatorCut} ({creatorPct}%)</strong> · You keep <strong>₹{partnerCut} ({100 - creatorPct}%)</strong>
                          </div>
                        )}

                        {/* Course Validity Period + Free Demo Trial Days */}
                        {!isLockedB2b && (
                          <div className="grid grid-cols-2 gap-2">
                            <div>
                              <label className="flex items-center gap-1 text-[10px] font-extrabold text-slate-600">
                                <Clock className="h-3 w-3 text-indigo-600" /> Course Validity
                              </label>
                              <select
                                value={draft.validityDays}
                                onChange={(e) => setDraftPricing(folder, { validityDays: e.target.value })}
                                className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] font-bold text-slate-800"
                              >
                                {VALIDITY_PRESETS.map((p) => (
                                  <option key={p.days} value={String(p.days)}>
                                    {p.label}
                                  </option>
                                ))}
                              </select>
                            </div>
                            <div>
                              <label className="flex items-center gap-1 text-[10px] font-extrabold text-slate-600">
                                <Gift className="h-3 w-3 text-emerald-600" /> Free Demo (Days)
                              </label>
                              <input
                                type="number"
                                min="0"
                                max="90"
                                value={draft.freeDemoDays}
                                onChange={(e) => setDraftPricing(folder, { freeDemoDays: e.target.value })}
                                className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] font-bold text-slate-800"
                                placeholder="0 (e.g. 7)"
                                title="Number of days a student can try this course for ₹0 before payment"
                              />
                            </div>
                          </div>
                        )}

                        {/* Universe Mela B2B Pure Revenue Split % */}
                        {!isLockedB2b && (
                          <div className="space-y-1.5">
                            <label className="flex items-center gap-1.5 text-[11px] font-extrabold text-slate-700 cursor-pointer">
                              <input
                                type="checkbox"
                                checked={draft.sellB2b}
                                onChange={(e) => setDraftPricing(folder, { sellB2b: e.target.checked })}
                                className="h-3.5 w-3.5 accent-purple-600"
                              />
                              <Building2 className="h-3.5 w-3.5 text-purple-600" /> List on Universe Mela (Partner Split %)
                            </label>
                            {draft.sellB2b && (
                              <div className="space-y-1 rounded-xl border border-purple-200 bg-purple-50/70 px-2.5 py-1.5">
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <span className="inline-flex items-center gap-1 text-[10px] font-extrabold text-purple-900">
                                    <Percent className="h-3 w-3 text-purple-600" /> Creator Split
                                  </span>
                                  <div className="flex items-center gap-1.5">
                                    <input
                                      type="number"
                                      min="0"
                                      max="90"
                                      value={draft.b2bSharePercent}
                                      onChange={(e) => setDraftPricing(folder, { b2bSharePercent: e.target.value })}
                                      className="w-14 rounded-lg border border-purple-200 bg-white px-2 py-0.5 text-xs font-black text-purple-900"
                                    />
                                    <span className="text-[10px] font-bold text-purple-700">
                                      % You / {Math.max(0, 100 - creatorPct)}% Partner
                                    </span>
                                  </div>
                                </div>
                                <p className="text-[9.5px] font-semibold text-purple-800">
                                  ₹0 upfront · Min price ₹{currentPriceNum}, validity &amp; demo days stay locked for partners.
                                </p>
                              </div>
                            )}
                          </div>
                        )}

                        <div className="flex items-center gap-2 pt-1">
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void handleSavePricingAndPublish(folder)}
                            className="flex-1 rounded-xl border border-slate-200 bg-white py-1.5 text-[11px] font-extrabold text-slate-700 hover:bg-slate-100 cursor-pointer"
                          >
                            Save Settings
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
                    );
                  })()}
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
              {(currentFolder.tests ?? []).map((t) => {
                const isB2bDemo = Boolean(activeRootFolder?.b2bDemoTestIds?.includes(t.id));
                return (
                  <div
                    key={t.id}
                    className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-slate-50 p-3.5"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-1">
                          <span className="rounded-full bg-blue-100 px-2 py-0.5 text-[10px] font-black text-blue-900">
                            {t.examLevel || t.subject}
                          </span>
                          {isB2bDemo && (
                            <span className="rounded-full bg-purple-100 px-2 py-0.5 text-[10px] font-black text-purple-800">
                              B2B Demo
                            </span>
                          )}
                        </div>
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
                    <div className="mt-3 flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => onOpenTestEditor(t.id)}
                        className="flex-1 rounded-xl border border-slate-200 bg-white py-1.5 text-[11px] font-extrabold text-[#1D5CE5] hover:bg-blue-50 cursor-pointer"
                      >
                        Edit Questions
                      </button>
                      {activeRootFolder && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleToggleB2bDemoTest(activeRootFolder, t.id)}
                          className={`inline-flex items-center gap-1 rounded-xl border px-2.5 py-1.5 text-[10.5px] font-extrabold transition cursor-pointer ${
                            isB2bDemo
                              ? 'border-purple-300 bg-purple-600 text-white hover:bg-purple-700'
                              : 'border-purple-200 bg-purple-50 text-purple-700 hover:bg-purple-100'
                          }`}
                          title="Mark this test as a B2B Demo Test so partner academies can preview it before importing"
                        >
                          <Eye className="h-3 w-3" /> {isB2bDemo ? 'Demo ✓' : 'B2B Demo'}
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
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
  academyBannerUrl?: string;
  academyLogoUrl?: string;
  martFolders: McqMartFolderItem[];
  onAttemptTest: (testId: string) => void;
  onShareFolder: (folderName: string) => void;
  onExitPreview?: () => void;
}

type StorefrontCategory = 'all' | 'school' | 'defence' | 'competitive' | 'entrance' | 'custom';
type StorefrontSort = 'latest' | 'most-tests' | 'name-az' | 'free-first';

const classifyStorefrontCategory = (folder: McqMartFolderItem): Exclude<StorefrontCategory, 'all'> => {
  const hay = `${folder.name} ${folder.description || ''} ${(folder.tests ?? []).map((t) => `${t.examLevel} ${t.subject}`).join(' ')}`.toLowerCase();
  if (/(sainik|rms|rimc|nda|cds|afcat|agniveer|army|navy|airforce|military|defence|defense|cadet)/.test(hay)) {
    return 'defence';
  }
  if (/(nvs|navodaya|jnv|entrance|neet|jee|cuet|clat|olympiad|chs|bhu|amu)/.test(hay)) {
    return 'entrance';
  }
  if (/(ssc|upsc|bank|ibps|rrb|railway|psc|mppsc|uppsc|patwari|police|vyapam|competitive|cgl|chsl|mts|tet|ctet)/.test(hay)) {
    return 'competitive';
  }
  if (/(class\s*\d|school|cbse|icse|ncert|board|6th|7th|8th|9th|10th|11th|12th|foundation)/.test(hay)) {
    return 'school';
  }
  return 'custom';
};

export const StudentChannelMartFolders: React.FC<StudentChannelMartFoldersProps> = ({
  channelName,
  academyBannerUrl,
  academyLogoUrl,
  martFolders,
  onAttemptTest,
  onShareFolder,
  onExitPreview,
}) => {
  const [openFolderId, setOpenFolderId] = useState<string | null>(null);
  const [studentSearch, setStudentSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<StorefrontCategory>('all');
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [sortBy, setSortBy] = useState<StorefrontSort>('latest');
  const [savedFolderIds, setSavedFolderIds] = useState<Set<string>>(new Set());
  const [infoFolderId, setInfoFolderId] = useState<string | null>(null);
  const [bannerSlide, setBannerSlide] = useState(0);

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

  const countNested = useMemo(() => {
    const cache = new Map<string, { subFolders: number; totalTests: number }>();
    const compute = (rootId: string) => {
      const hit = cache.get(rootId);
      if (hit) return hit;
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
      const res = { subFolders, totalTests };
      cache.set(rootId, res);
      return res;
    };
    return compute;
  }, [martFolders, folderById]);

  const rootFolders = useMemo(() => martFolders.filter((f) => !f.parentFolderId), [martFolders]);
  const rootCount = rootFolders.length;
  const totalStoreTests = useMemo(
    () => martFolders.reduce((sum, f) => sum + ((f.tests ?? []).length || f.testIds.length), 0),
    [martFolders],
  );

  const categoryCounts = useMemo(() => {
    const counts: Record<StorefrontCategory, number> = {
      all: rootFolders.length,
      school: 0,
      defence: 0,
      competitive: 0,
      entrance: 0,
      custom: 0,
    };
    for (const f of rootFolders) {
      counts[classifyStorefrontCategory(f)] += 1;
    }
    return counts;
  }, [rootFolders]);

  const visibleFolders = useMemo(() => {
    const q = studentSearch.trim().toLowerCase();
    const list = martFolders.filter((f) => {
      if ((f.parentFolderId || null) !== openFolderId) return false;
      if (openFolderId === null && categoryFilter !== 'all' && classifyStorefrontCategory(f) !== categoryFilter) {
        return false;
      }
      if (!q) return true;
      return f.name.toLowerCase().includes(q) || (f.description || '').toLowerCase().includes(q);
    });
    const sorted = [...list];
    if (sortBy === 'most-tests') {
      sorted.sort((a, b) => countNested(b.id).totalTests - countNested(a.id).totalTests);
    } else if (sortBy === 'name-az') {
      sorted.sort((a, b) => a.name.localeCompare(b.name));
    } else if (sortBy === 'free-first') {
      sorted.sort((a, b) => (a.b2cPricePaise || 0) - (b.b2cPricePaise || 0));
    }
    return sorted;
  }, [martFolders, openFolderId, categoryFilter, studentSearch, sortBy, countNested]);

  const [demoTick, setDemoTick] = useState(0);

  const getDemoTrialStatus = (folderId: string, freeDemoDays: number): { status: 'none' | 'active' | 'expired'; daysLeft: number } => {
    void demoTick;
    if (freeDemoDays <= 0 || typeof window === 'undefined') return { status: 'none', daysLeft: 0 };
    try {
      const raw = window.localStorage.getItem(`eltnoy_demo_trial_${folderId}`);
      if (!raw) return { status: 'none', daysLeft: freeDemoDays };
      const parsed = JSON.parse(raw) as { startedAt?: number; days?: number };
      const startedAt = Number(parsed.startedAt ?? 0);
      const days = Math.max(1, Number(parsed.days ?? freeDemoDays));
      if (!startedAt) return { status: 'none', daysLeft: freeDemoDays };
      const msLeft = startedAt + days * 24 * 60 * 60 * 1000 - Date.now();
      if (msLeft <= 0) return { status: 'expired', daysLeft: 0 };
      return { status: 'active', daysLeft: Math.max(1, Math.ceil(msLeft / (24 * 60 * 60 * 1000))) };
    } catch {
      return { status: 'none', daysLeft: freeDemoDays };
    }
  };

  const startDemoTrial = (folderId: string, freeDemoDays: number) => {
    try {
      window.localStorage.setItem(
        `eltnoy_demo_trial_${folderId}`,
        JSON.stringify({ startedAt: Date.now(), days: freeDemoDays }),
      );
      setDemoTick((t) => t + 1);
    } catch {
      // ignore storage errors
    }
    setOpenFolderId(folderId);
  };

  const toggleSaved = (id: string) => {
    setSavedFolderIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  if (martFolders.length === 0) return null;

  const firstCourseId = rootFolders[0]?.id ?? null;

  return (
    <div className="space-y-4">
      {/* 1. Top Academy Hero Banner Strip (Uploaded Academy Banner + Highlight Cards) */}
      {!openFolder && (
        <div className="relative overflow-hidden rounded-3xl border border-indigo-200/70 bg-gradient-to-r from-[#0B1942] via-[#1E1B4B] to-[#312E81] p-3 shadow-md">
          <div className="grid grid-cols-1 gap-3 lg:grid-cols-12">
            {/* Primary Academy Banner */}
            <div className="relative overflow-hidden rounded-2xl bg-gradient-to-r from-[#0F2460] via-[#1D4ED8] to-[#0EA5E9] lg:col-span-7 min-h-[155px] flex items-center">
              {academyBannerUrl ? (
                <div className="relative h-full w-full min-h-[155px]">
                  <img
                    src={academyBannerUrl}
                    alt={`${channelName} Banner`}
                    className="h-full max-h-[190px] w-full object-cover"
                  />
                  <div className="absolute inset-0 bg-gradient-to-r from-[#0B1942]/80 via-[#0B1942]/35 to-transparent" />
                  <div className="absolute inset-0 flex flex-col justify-between p-4 sm:p-5 text-white">
                    <div className="flex items-center gap-2.5">
                      {academyLogoUrl ? (
                        <img
                          src={academyLogoUrl}
                          alt={channelName}
                          className="h-11 w-11 rounded-full border-2 border-amber-300 bg-white object-cover shadow-md"
                        />
                      ) : (
                        <div className="flex h-11 w-11 items-center justify-center rounded-full border-2 border-amber-300 bg-[#0B1942]/80 text-amber-300">
                          <GraduationCap className="h-6 w-6" />
                        </div>
                      )}
                      <div>
                        <p className="text-[10px] font-black uppercase tracking-wider text-amber-300">
                          Official Online Test Series
                        </p>
                        <h2 className="text-lg font-black leading-tight sm:text-xl">{channelName}</h2>
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 pt-2">
                      <span className="rounded-full bg-amber-400 px-3 py-1 text-[10.5px] font-black text-[#0B1942]">
                        Online Test Series · Study Material · Expert Guidance
                      </span>
                      {firstCourseId && (
                        <button
                          type="button"
                          onClick={() => setOpenFolderId(firstCourseId)}
                          className="inline-flex items-center gap-1 rounded-full bg-white px-3.5 py-1 text-[11px] font-black text-[#1E1B4B] shadow-sm hover:bg-amber-50 cursor-pointer"
                        >
                          Enter Test Series <ArrowRight className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              ) : (
                <div className="flex w-full flex-col justify-between gap-3 p-5 text-white">
                  <div className="flex items-center gap-3">
                    {academyLogoUrl ? (
                      <img
                        src={academyLogoUrl}
                        alt={channelName}
                        className="h-12 w-12 rounded-full border-2 border-amber-300 bg-white object-cover shadow-md"
                      />
                    ) : (
                      <div className="flex h-12 w-12 items-center justify-center rounded-full border-2 border-amber-300 bg-white/10 text-amber-300">
                        <Award className="h-6 w-6" />
                      </div>
                    )}
                    <div>
                      <span className="inline-flex items-center gap-1 rounded-full bg-amber-400 px-2.5 py-0.5 text-[9.5px] font-black uppercase tracking-wider text-[#0B1942]">
                        <Sparkles className="h-2.5 w-2.5" /> Official Test Series Store
                      </span>
                      <h2 className="mt-1 text-xl font-black tracking-tight sm:text-2xl">{channelName}</h2>
                    </div>
                  </div>
                  <p className="text-xs font-medium text-blue-100">
                    Your Gateway to Top Ranks — Full-Length CBT Mock Tests, Chapterwise MCQs &amp; Instant Analytics.
                  </p>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-full bg-amber-400/95 px-3 py-1 text-[10.5px] font-black text-[#0B1942]">
                      Online Test Series · Study Material · Expert Guidance
                    </span>
                    {firstCourseId && (
                      <button
                        type="button"
                        onClick={() => setOpenFolderId(firstCourseId)}
                        className="inline-flex items-center gap-1 rounded-full bg-white px-3.5 py-1 text-[11px] font-black text-[#1E1B4B] shadow-sm hover:bg-amber-50 cursor-pointer"
                      >
                        Enter Test Series <ArrowRight className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Right-side Promo Highlight Cards (matching mockup carousel tiles) */}
            <div className="grid grid-cols-2 gap-3 lg:col-span-5">
              <div className="flex flex-col justify-between rounded-2xl bg-gradient-to-br from-emerald-800 via-teal-800 to-emerald-950 p-4 text-white">
                <div>
                  <p className="text-sm font-black leading-snug text-amber-300">
                    {bannerSlide % 2 === 0 ? 'Real Exam CBT' : 'Topic-Wise Mastery'}
                  </p>
                  <p className="text-[11px] font-bold text-emerald-100">Complete Test Prep</p>
                </div>
                <ul className="mt-2.5 space-y-1 text-[10.5px] font-semibold text-emerald-50">
                  <li className="flex items-center gap-1.5">
                    <Check className="h-3 w-3 text-amber-300" /> Full Mock Tests
                  </li>
                  <li className="flex items-center gap-1.5">
                    <Check className="h-3 w-3 text-amber-300" /> Chapterwise MCQs
                  </li>
                  <li className="flex items-center gap-1.5">
                    <Check className="h-3 w-3 text-amber-300" /> Previous Year Papers
                  </li>
                </ul>
              </div>

              <div className="flex flex-col justify-between rounded-2xl bg-gradient-to-br from-amber-500 via-orange-500 to-rose-600 p-4 text-white">
                <div>
                  <p className="text-sm font-black leading-snug">
                    {bannerSlide % 2 === 0 ? 'Smart Performance' : 'Instant Solutions'}
                  </p>
                  <p className="text-[11px] font-bold text-amber-100">All-India Rank &amp; Score</p>
                </div>
                <div className="mt-3 rounded-xl bg-[#0B1942]/80 px-2.5 py-1.5 text-center text-[10px] font-black tracking-wide text-amber-200">
                  Practice · Analyze · Improve
                </div>
              </div>
            </div>
          </div>

          {/* Subtle carousel controls */}
          <div className="mt-2.5 flex items-center justify-center gap-2">
            <button
              type="button"
              onClick={() => setBannerSlide((s) => (s === 0 ? 1 : 0))}
              className="rounded-full bg-white/15 p-1 text-white hover:bg-white/25 cursor-pointer"
              aria-label="Previous highlight"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
            </button>
            {[0, 1].map((dot) => (
              <button
                key={dot}
                type="button"
                onClick={() => setBannerSlide(dot)}
                className={`h-1.5 rounded-full transition-all cursor-pointer ${
                  bannerSlide === dot ? 'w-5 bg-amber-300' : 'w-1.5 bg-white/40'
                }`}
                aria-label={`Slide ${dot + 1}`}
              />
            ))}
            <button
              type="button"
              onClick={() => setBannerSlide((s) => (s === 0 ? 1 : 0))}
              className="rounded-full bg-white/15 p-1 text-white hover:bg-white/25 cursor-pointer"
              aria-label="Next highlight"
            >
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* 2. Storefront Header Row with Courses & CBT Tests Counters (Student-Only Pills) */}
      <div className="rounded-3xl border border-slate-200 bg-white p-4 sm:p-5 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2.5">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-purple-100 text-[#6D28D9]">
                <FolderOpen className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-lg font-black text-[#0B1942] sm:text-xl">
                  Live MCQ Mart <span className="text-[#6D28D9]">Folders</span>
                </h2>
                <p className="text-xs font-medium text-slate-500">
                  Browse structured course folders, attempt real CBT mock tests, and track your instant rank &amp; percentile.
                </p>
              </div>
            </div>
            <div className="mt-3 flex flex-wrap items-center gap-1.5">
              <span className="inline-flex items-center gap-1 rounded-full bg-purple-50 px-2.5 py-1 text-[10.5px] font-extrabold text-[#6D28D9]">
                <ShoppingBag className="h-3 w-3" /> Live Student Storefront
              </span>
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-1 text-[10.5px] font-extrabold text-emerald-700">
                <BarChart3 className="h-3 w-3" /> Instant Rank &amp; Percentile
              </span>
              <span className="inline-flex items-center gap-1 rounded-full bg-blue-50 px-2.5 py-1 text-[10.5px] font-extrabold text-[#1D5CE5]">
                <Layers className="h-3 w-3" /> Topic &amp; Full Mock Series
              </span>
              <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-1 text-[10.5px] font-extrabold text-amber-800">
                <BookOpen className="h-3 w-3" /> Detailed Explanations
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="flex items-center gap-2 rounded-2xl border border-amber-200 bg-amber-50/60 px-4 py-2 text-center">
              <Award className="h-5 w-5 text-amber-500" />
              <div className="text-left">
                <p className="text-lg font-black leading-none text-[#0B1942]">{rootCount}</p>
                <p className="mt-0.5 text-[10px] font-extrabold text-slate-500">Courses</p>
              </div>
            </div>
            <div className="flex items-center gap-2 rounded-2xl border border-purple-200 bg-purple-50/60 px-4 py-2 text-center">
              <FileText className="h-5 w-5 text-[#6D28D9]" />
              <div className="text-left">
                <p className="text-lg font-black leading-none text-[#0B1942]">{totalStoreTests}</p>
                <p className="mt-0.5 text-[10px] font-extrabold text-slate-500">CBT Tests</p>
              </div>
            </div>
            {onExitPreview && (
              <button
                type="button"
                onClick={onExitPreview}
                className="inline-flex items-center gap-1.5 rounded-2xl bg-gradient-to-r from-[#6D28D9] to-[#4F46E5] px-4 py-2.5 text-xs font-black text-white shadow-sm hover:brightness-105 cursor-pointer"
              >
                <Eye className="h-3.5 w-3.5" /> Exit Student Preview
              </button>
            )}
          </div>
        </div>
      </div>

      {/* 3. Dark Indigo Academy Search & Student Feature Bar */}
      <div className="rounded-3xl bg-gradient-to-r from-[#17124A] via-[#281A6E] to-[#3B1E8C] p-4 text-white shadow-md">
        <div className="flex flex-col gap-3.5 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-center gap-3 min-w-0">
            {academyLogoUrl ? (
              <img
                src={academyLogoUrl}
                alt={channelName}
                className="h-11 w-11 shrink-0 rounded-full border-2 border-amber-300 bg-white object-cover"
              />
            ) : (
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border-2 border-amber-300/80 bg-white/10 text-amber-300">
                <Award className="h-5 w-5" />
              </div>
            )}
            <div className="min-w-0">
              <h3 className="truncate text-base font-black sm:text-lg">
                {channelName} <span className="text-amber-300">Live MCQ Mart</span>
              </h3>
              <p className="truncate text-[11px] font-medium text-indigo-200">
                Real CBT Exam Interface | Instant Rank &amp; Percentile | Detailed Explanations
              </p>
            </div>
          </div>

          <div className="relative flex-1 lg:max-w-md">
            <input
              type="text"
              value={studentSearch}
              onChange={(e) => setStudentSearch(e.target.value)}
              placeholder="Search courses, batches, or test series..."
              className="w-full rounded-full border border-white/20 bg-white py-2.5 pl-4 pr-12 text-xs font-semibold text-slate-800 placeholder:text-slate-400 shadow-xs focus:border-amber-300 focus:outline-none"
            />
            <span className="pointer-events-none absolute right-1.5 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full bg-gradient-to-r from-[#7C3AED] to-[#4F46E5] text-white">
              <Search className="h-3.5 w-3.5" />
            </span>
          </div>

          <div className="hidden items-center gap-4 xl:flex">
            <div className="flex flex-col items-center text-center">
              <Monitor className="h-4 w-4 text-amber-300" />
              <span className="mt-1 text-[9.5px] font-bold leading-tight text-indigo-100">Real CBT<br />Interface</span>
            </div>
            <div className="flex flex-col items-center text-center">
              <BarChart3 className="h-4 w-4 text-emerald-300" />
              <span className="mt-1 text-[9.5px] font-bold leading-tight text-indigo-100">Instant Rank<br />&amp; Percentile</span>
            </div>
            <div className="flex flex-col items-center text-center">
              <BookOpen className="h-4 w-4 text-sky-300" />
              <span className="mt-1 text-[9.5px] font-bold leading-tight text-indigo-100">Detailed<br />Explanations</span>
            </div>
          </div>
        </div>
      </div>

      {/* 4. Category Filter Pills + Grid/List View Toggle + Sort Dropdown */}
      {!openFolder ? (
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: 'all', label: 'All Courses' },
                { id: 'school', label: 'School' },
                { id: 'defence', label: 'Defence' },
                { id: 'competitive', label: 'Competitive' },
                { id: 'entrance', label: 'Entrance' },
                { id: 'custom', label: 'Custom' },
              ] as Array<{ id: StorefrontCategory; label: string }>
            ).map((cat) => {
              const active = categoryFilter === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setCategoryFilter(cat.id)}
                  className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-extrabold transition cursor-pointer ${
                    active
                      ? 'border-[#6D28D9] bg-gradient-to-r from-[#6D28D9] to-[#4F46E5] text-white shadow-xs'
                      : 'border-slate-200 bg-white text-slate-700 hover:border-purple-200 hover:bg-purple-50/50'
                  }`}
                >
                  <span>{cat.label}</span>
                  <span
                    className={`rounded-full px-1.5 py-0.2 text-[10px] font-black ${
                      active ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-500'
                    }`}
                  >
                    {categoryCounts[cat.id]}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-2">
            <div className="inline-flex rounded-xl border border-slate-200 bg-white p-0.5">
              <button
                type="button"
                onClick={() => setViewMode('grid')}
                className={`rounded-lg p-1.5 transition cursor-pointer ${
                  viewMode === 'grid' ? 'bg-[#6D28D9] text-white' : 'text-slate-500 hover:text-slate-800'
                }`}
                title="Grid View"
              >
                <LayoutGrid className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setViewMode('list')}
                className={`rounded-lg p-1.5 transition cursor-pointer ${
                  viewMode === 'list' ? 'bg-[#6D28D9] text-white' : 'text-slate-500 hover:text-slate-800'
                }`}
                title="List View"
              >
                <List className="h-3.5 w-3.5" />
              </button>
            </div>
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as StorefrontSort)}
              className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 focus:border-[#6D28D9] focus:outline-none"
            >
              <option value="latest">Sort: Latest</option>
              <option value="most-tests">Sort: Most Tests</option>
              <option value="name-az">Sort: Name A–Z</option>
              <option value="free-first">Sort: Free First</option>
            </select>
          </div>
        </div>
      ) : (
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

      {/* 5. Rich Course Pack Cards (Mockup Horizontal Split Card Layout — ZERO B2B Badges/Prices) */}
      {visibleFolders.length > 0 ? (
        <div
          className={
            viewMode === 'list'
              ? 'space-y-3'
              : 'grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3'
          }
        >
          {visibleFolders.map((folder, idx) => {
            const stats = countNested(folder.id);
            const isRoot = !folder.parentFolderId;
            const b2cPrice = Math.round(folder.b2cPricePaise) / 100;
            const isSaved = savedFolderIds.has(folder.id);
            const showInfo = infoFolderId === folder.id;
            const themeBorder = [
              'border-purple-200 hover:border-purple-400',
              'border-teal-200 hover:border-teal-400',
              'border-amber-200 hover:border-amber-400',
              'border-blue-200 hover:border-blue-400',
            ][idx % 4];
            const thumbGrad = [
              'from-[#1E1B4B] via-[#4338CA] to-[#7C3AED]',
              'from-[#064E3B] via-[#0F766E] to-[#14B8A6]',
              'from-[#7C2D12] via-[#C2410C] to-[#F59E0B]',
              'from-[#0B1942] via-[#1D4ED8] to-[#3B82F6]',
            ][idx % 4];
            return (
              <div
                key={folder.id}
                className={`group overflow-hidden rounded-2xl border bg-white shadow-xs transition duration-200 hover:-translate-y-0.5 hover:shadow-md ${themeBorder}`}
              >
                <div className="flex flex-col sm:flex-row">
                  {/* Left Visual Thumbnail */}
                  <div
                    className={`relative flex shrink-0 items-center justify-center overflow-hidden bg-gradient-to-br ${thumbGrad} ${
                      viewMode === 'list' ? 'h-28 sm:h-auto sm:w-40' : 'h-28 sm:h-auto sm:w-32'
                    }`}
                  >
                    {folder.logoUrl ? (
                      <img
                        src={folder.logoUrl}
                        alt={folder.name}
                        className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
                      />
                    ) : (
                      <div className="flex flex-col items-center justify-center p-3 text-center text-white">
                        {renderFolderVisual(folder.iconKey, '', 'h-12 w-12', 'h-6 w-6')}
                        <span className="mt-1.5 rounded-full bg-white/15 px-2 py-0.5 text-[9px] font-black uppercase tracking-wider text-white/95">
                          {isRoot ? 'Test Series' : 'Module'}
                        </span>
                      </div>
                    )}
                  </div>

                  {/* Right Course Body */}
                  <div className="flex min-w-0 flex-1 flex-col justify-between p-3.5">
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <span className="inline-flex items-center rounded-md bg-purple-100 px-2 py-0.5 text-[9px] font-black uppercase tracking-wider text-[#6D28D9]">
                            {isRoot ? 'Course Pack' : 'Sub-Module'}
                          </span>
                          <h3 className="mt-1 truncate text-sm font-black text-[#0B1942] group-hover:text-[#6D28D9] sm:text-[15px]">
                            {folder.name}
                          </h3>
                          <p className="truncate text-[11px] font-medium text-slate-500">
                            {folder.description || `${channelName} Official CBT Test Series`}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => toggleSaved(folder.id)}
                          className={`shrink-0 rounded-full p-1.5 transition cursor-pointer ${
                            isSaved ? 'bg-rose-50 text-rose-500' : 'text-purple-400 hover:bg-purple-50 hover:text-purple-600'
                          }`}
                          title={isSaved ? 'Saved' : 'Save Course'}
                        >
                          <Heart className={`h-4 w-4 ${isSaved ? 'fill-current' : ''}`} />
                        </button>
                      </div>

                      {/* Counts, Student-Only B2C Price, Validity & Free Demo Trial Pills (NO B2B BADGE!) */}
                      <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                        <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 text-[10.5px] font-extrabold text-slate-700">
                          <FileText className="h-3 w-3 text-[#6D28D9]" /> {stats.totalTests} Test{stats.totalTests === 1 ? '' : 's'}
                        </span>
                        {stats.subFolders > 0 && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 text-[10.5px] font-extrabold text-slate-700">
                            <Layers className="h-3 w-3 text-[#1D5CE5]" /> {stats.subFolders} Modules
                          </span>
                        )}
                        {isRoot && folder.sellB2c && (
                          <span className="inline-flex items-center gap-0.5 rounded-full bg-emerald-100 px-2.5 py-0.5 text-[10.5px] font-black text-emerald-800">
                            {b2cPrice > 0 ? (
                              <>
                                <IndianRupee className="h-3 w-3" /> {b2cPrice} Full Pack
                              </>
                            ) : (
                              'FREE Access'
                            )}
                          </span>
                        )}
                        {isRoot && (folder.validityDays ?? 0) > 0 && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-indigo-50 px-2 py-0.5 text-[10px] font-extrabold text-indigo-800">
                            <Clock className="h-2.5 w-2.5" /> {formatValidityLabel(folder.validityDays)}
                          </span>
                        )}
                        {isRoot && b2cPrice > 0 && (folder.freeDemoDays ?? 0) > 0 && (() => {
                          const tr = getDemoTrialStatus(folder.id, folder.freeDemoDays ?? 0);
                          return (
                            <span
                              className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-black ${
                                tr.status === 'active'
                                  ? 'bg-emerald-600 text-white'
                                  : tr.status === 'expired'
                                  ? 'bg-rose-100 text-rose-800'
                                  : 'bg-amber-100 text-amber-900'
                              }`}
                            >
                              <Gift className="h-2.5 w-2.5" />
                              {tr.status === 'active'
                                ? `Demo Active · ${tr.daysLeft}d left`
                                : tr.status === 'expired'
                                ? 'Demo Ended'
                                : `${folder.freeDemoDays}d Free Demo (₹0)`}
                            </span>
                          );
                        })()}
                      </div>
                    </div>

                    {/* Action Row: Free Demo Trial / Explore & Attempt CTA + Share + Info */}
                    <div className="mt-3 flex items-center gap-1.5">
                      {isRoot && b2cPrice > 0 && (folder.freeDemoDays ?? 0) > 0 ? (() => {
                        const demoDays = folder.freeDemoDays ?? 0;
                        const tr = getDemoTrialStatus(folder.id, demoDays);
                        if (tr.status === 'none') {
                          return (
                            <button
                              type="button"
                              onClick={() => startDemoTrial(folder.id, demoDays)}
                              className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-full bg-gradient-to-r from-emerald-600 to-teal-600 px-3 py-2 text-[11px] font-black text-white shadow-xs transition hover:brightness-110 cursor-pointer"
                            >
                              <Gift className="h-3 w-3" /> Start {demoDays}d Free Demo (₹0) <ArrowRight className="h-3 w-3" />
                            </button>
                          );
                        }
                        if (tr.status === 'active') {
                          return (
                            <button
                              type="button"
                              onClick={() => setOpenFolderId(folder.id)}
                              className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-full bg-gradient-to-r from-[#6D28D9] to-[#4F46E5] px-3 py-2 text-[11px] font-black text-white shadow-xs transition hover:brightness-110 cursor-pointer"
                            >
                              <Play className="h-3 w-3 fill-current" /> Continue Demo ({tr.daysLeft}d left) <ArrowRight className="h-3 w-3" />
                            </button>
                          );
                        }
                        return (
                          <button
                            type="button"
                            onClick={() => setOpenFolderId(folder.id)}
                            className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-full bg-gradient-to-r from-amber-500 to-orange-600 px-3 py-2 text-[11px] font-black text-white shadow-xs transition hover:brightness-110 cursor-pointer"
                          >
                            <IndianRupee className="h-3 w-3" /> Unlock Full Pack (₹{b2cPrice}) <ArrowRight className="h-3 w-3" />
                          </button>
                        );
                      })() : (
                        <button
                          type="button"
                          onClick={() => setOpenFolderId(folder.id)}
                          className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-full bg-gradient-to-r from-[#6D28D9] to-[#4F46E5] px-3 py-2 text-[11.5px] font-black text-white shadow-xs transition hover:brightness-110 cursor-pointer"
                        >
                          <Play className="h-3 w-3 fill-current" /> Explore &amp; Attempt <ArrowRight className="h-3 w-3" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => onShareFolder(folder.name)}
                        className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-emerald-200 bg-emerald-50/70 text-emerald-700 hover:bg-emerald-100 cursor-pointer"
                        title="Share Course"
                      >
                        <Share2 className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setInfoFolderId((cur) => (cur === folder.id ? null : folder.id))}
                        className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full border transition cursor-pointer ${
                          showInfo
                            ? 'border-[#6D28D9] bg-[#6D28D9] text-white'
                            : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                        }`}
                        title="Course Details"
                      >
                        <Info className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                </div>

                {showInfo && (
                  <div className="border-t border-slate-100 bg-purple-50/50 px-4 py-2.5 text-[11px] font-medium text-slate-600">
                    <p className="font-bold text-[#0B1942]">{folder.name}</p>
                    <p className="mt-0.5">
                      {folder.description || 'Structured CBT test series with instant score analysis, rank, and detailed answer explanations.'}
                    </p>
                    <p className="mt-1 text-[10.5px] font-bold text-[#6D28D9]">
                      Includes {stats.totalTests} CBT tests across {Math.max(1, stats.subFolders)} module(s).
                    </p>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      ) : !openFolder ? (
        <div className="rounded-2xl border border-dashed border-slate-200 bg-white p-8 text-center">
          <FolderOpen className="mx-auto h-8 w-8 text-slate-300" />
          <p className="mt-2 text-sm font-black text-[#0B1942]">No courses match this filter</p>
          <p className="mt-0.5 text-xs text-slate-500">Try clearing your search or switching back to All Courses.</p>
        </div>
      ) : null}

      {/* 6. Tests inside the Opened Folder */}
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

      {/* 7. Bottom Student-Only Feature Strip ("Why Choose ELTNOY MCQ Mart?") */}
      {!openFolder && (
        <div className="rounded-3xl border border-slate-200 bg-white px-5 py-4 shadow-xs">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6 items-center">
            <div className="flex items-center gap-2.5">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-amber-100 text-amber-600">
                <Award className="h-5 w-5" />
              </div>
              <div>
                <p className="text-xs font-black text-[#0B1942]">Why Choose</p>
                <p className="text-[11px] font-black text-[#6D28D9]">ELTNOY MCQ Mart?</p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <Monitor className="h-4 w-4 shrink-0 text-[#6D28D9]" />
              <div>
                <p className="text-[11px] font-black text-[#0B1942]">Real CBT Experience</p>
                <p className="text-[10px] text-slate-500">Exam-like interface</p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <BarChart3 className="h-4 w-4 shrink-0 text-emerald-600" />
              <div>
                <p className="text-[11px] font-black text-[#0B1942]">Rank &amp; Percentile</p>
                <p className="text-[10px] text-slate-500">Know your position</p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <BookOpen className="h-4 w-4 shrink-0 text-blue-600" />
              <div>
                <p className="text-[11px] font-black text-[#0B1942]">Detailed Explanations</p>
                <p className="text-[10px] text-slate-500">Learn with concepts</p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <Zap className="h-4 w-4 shrink-0 text-amber-500" />
              <div>
                <p className="text-[11px] font-black text-[#0B1942]">Instant Access</p>
                <p className="text-[10px] text-slate-500">Practice anytime</p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 shrink-0 text-purple-600" />
              <div>
                <p className="text-[11px] font-black text-[#0B1942]">Trusted by Students</p>
                <p className="text-[10px] text-slate-500">School &amp; Exam Prep</p>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
