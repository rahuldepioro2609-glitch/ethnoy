import React, { useMemo, useState } from 'react';
import {
  BookOpen,
  CheckCircle2,
  Clock,
  Copy,
  Download,
  Edit3,
  Eye,
  FileText,
  Globe,
  ImagePlus,
  Info,
  Link2,
  ListChecks,
  Lock,
  Plus,
  Save,
  Send,
  Share2,
  ShoppingCart,
  Shuffle,
  Trash2,
  Upload,
  Users,
  X,
} from 'lucide-react';
import type {
  McqBankCategory,
  McqBankQuestionItem,
  McqBankVisibility,
  McqMartBankItem,
  McqQuestionBankFolder,
} from './types';
import {
  COMMON_SUBJECTS,
  EXAM_LEVELS,
  IMPORT_FORMAT_META,
  downloadSampleTemplate,
  exportQuestionBankPdf,
  parseMcqsByFormat,
  readImageFileAsDataUrl,
  shuffleBankQuestions,
  type McqImportFormat,
  type ParsedBankQuestion,
} from './mcqFormats';

const LETTERS = ['A', 'B', 'C', 'D'];
const LANGUAGE_OPTIONS = ['English', 'Hindi', 'Hindi + English'];
const NEGATIVE_MARKING_OPTIONS = [
  { value: '0', label: '0 (None)' },
  { value: '0.25', label: '-0.25' },
  { value: '0.33', label: '-0.33' },
  { value: '0.5', label: '-0.50' },
  { value: '1', label: '-1.00' },
];

export interface McqBankWorkspaceProps {
  mode: McqBankCategory; // 'bank' | 'mock_test' | 'pyq'
  academyName: string;
  academyHandle?: string;
  folders: McqQuestionBankFolder[];
  questions: McqBankQuestionItem[];
  pyqMarketplace: McqMartBankItem[];
  selectedFolderId: string;
  busy: boolean;
  onSelectFolder: (id: string) => void;
  onCreateFolder: (payload: {
    name: string;
    subject: string;
    chapterName: string;
    examLevel: string;
    language: string;
    visibility: McqBankVisibility;
    isFree: boolean;
    priceInr: number;
    category: McqBankCategory;
    shuffleQuestions: boolean;
    shuffleOptions: boolean;
    allowPyqPurchase: boolean;
    targetQuestionCount?: number;
    durationMinutes?: number;
    launchAt?: string | null;
    testMode?: 'single' | 'group';
  }) => Promise<void>;
  onUpdateFolder: (
    folderId: string,
    payload: Partial<{
      name: string;
      subject: string;
      chapterName: string;
      examLevel: string;
      language: string;
      visibility: McqBankVisibility;
      isFree: boolean;
      priceInr: number;
      category: McqBankCategory;
      shuffleQuestions: boolean;
      shuffleOptions: boolean;
      isPublished: boolean;
      allowPyqPurchase: boolean;
      targetQuestionCount: number;
      durationMinutes: number;
      launchAt: string | null;
      testMode: 'single' | 'group';
    }>,
  ) => Promise<void>;
  onDeleteFolder: (folderId: string, folderName: string) => Promise<void>;
  onAddQuestions: (folderId: string, items: ParsedBankQuestion[]) => Promise<void>;
  onDeleteQuestion: (questionId: string) => Promise<void>;
  onOpenConverterImport: (folderId: string) => void;
  onImportPyqFromMarket: (sourceFolderId: string) => Promise<void>;
  courses?: string[];
  subjects?: string[];
  onAddTaxonomy?: (kind: 'course' | 'subject', name: string) => Promise<void>;
  notify: (kind: 'ok' | 'err', msg: string) => void;
}

const ToggleSwitch: React.FC<{ checked: boolean; onChange: (next: boolean) => void }> = ({ checked, onChange }) => (
  <button
    type="button"
    role="switch"
    aria-checked={checked}
    onClick={() => onChange(!checked)}
    className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors cursor-pointer ${
      checked ? 'bg-[#1D5CE5]' : 'bg-slate-300'
    }`}
  >
    <span
      className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${
        checked ? 'translate-x-6' : 'translate-x-1'
      }`}
    />
  </button>
);

const slugifyAcademy = (handle?: string, name?: string): string => {
  const base = (handle || name || 'academy').trim().toLowerCase();
  return base.replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'academy';
};

export const McqBankWorkspace: React.FC<McqBankWorkspaceProps> = ({
  mode,
  academyName,
  academyHandle,
  folders,
  questions,
  pyqMarketplace,
  selectedFolderId,
  busy,
  onSelectFolder,
  onCreateFolder,
  onUpdateFolder,
  onDeleteFolder,
  onAddQuestions,
  onDeleteQuestion,
  onImportPyqFromMarket,
  courses,
  subjects,
  onAddTaxonomy,
  notify,
}) => {
  const [localCourses, setLocalCourses] = useState<string[]>([]);
  const [customSubjects, setCustomSubjects] = useState<string[]>([]);
  const [addingCourse, setAddingCourse] = useState(false);
  const [newCourseInput, setNewCourseInput] = useState('');
  const [addingSubject, setAddingSubject] = useState(false);
  const [newSubjectInput, setNewSubjectInput] = useState('');

  // Top Create New Test Form (1-8 only; Test Type & Visibility moved to Final Submit & Test List)
  const [showNewFolderForm, setShowNewFolderForm] = useState(true);
  const [newFolderName, setNewFolderName] = useState('');
  const [newFolderSubject, setNewFolderSubject] = useState('Mathematics');
  const [newFolderChapter, setNewFolderChapter] = useState('');
  const [newFolderExamLevel, setNewFolderExamLevel] = useState('SSC');
  const [newFolderQuestionCount, setNewFolderQuestionCount] = useState('25');
  const [newFolderDuration, setNewFolderDuration] = useState('30');
  const [newFolderLaunchAt, setNewFolderLaunchAt] = useState('');
  const [newFolderPriceInr, setNewFolderPriceInr] = useState('0');
  const [draftLanguage, setDraftLanguage] = useState('English');

  // Import toolbar state
  const [importFormat, setImportFormat] = useState<McqImportFormat>('classplus');
  const [showBulkPaste, setShowBulkPaste] = useState(false);
  const [bulkText, setBulkText] = useState('');

  // Inline Preview Tab below workspace (auto-opens when clicking any created test in left box)
  const [showTestPreviewTab, setShowTestPreviewTab] = useState(true);

  // Final Submit & Publish Modal state
  const [showFinalSubmitModal, setShowFinalSubmitModal] = useState(false);
  const [submitTestMode, setSubmitTestMode] = useState<'single' | 'group'>('single');
  const [submitVisibility, setSubmitVisibility] = useState<McqBankVisibility>('private');
  const [submitPriceInr, setSubmitPriceInr] = useState('0');
  const [finalSubmitted, setFinalSubmitted] = useState(false);

  // Center form: Add New Question
  const [qText, setQText] = useState('');
  const [qImageUrl, setQImageUrl] = useState('');
  const [qOptions, setQOptions] = useState<string[]>(['', '', '', '']);
  const [qOptionImages, setQOptionImages] = useState<string[]>(['', '', '', '']);
  const [qCorrectIndex, setQCorrectIndex] = useState<number>(0);
  const [qExplanation, setQExplanation] = useState('');
  const [qDifficulty, setQDifficulty] = useState('Medium');
  const [qMarks, setQMarks] = useState('1');
  const [qNegativeMarks, setQNegativeMarks] = useState('0');
  const [showSinglePreview, setShowSinglePreview] = useState(false);
  const [shuffledPreview, setShuffledPreview] = useState<McqBankQuestionItem[] | null>(null);

  const allCourses = useMemo(
    () =>
      Array.from(
        new Set([
          ...(courses && courses.length
            ? courses
            : ['SSC', 'UPSC', 'School', 'Banking', 'Railway', 'NEET / JEE', 'State PCS']),
          ...EXAM_LEVELS,
          ...localCourses,
        ]),
      ),
    [courses, localCourses],
  );

  const allSubjects = useMemo(
    () =>
      Array.from(
        new Set([
          ...(subjects && subjects.length ? subjects : COMMON_SUBJECTS),
          ...COMMON_SUBJECTS,
          ...customSubjects,
          ...folders.map((f) => f.subject).filter(Boolean),
        ]),
      ),
    [subjects, customSubjects, folders],
  );

  const realVisibleFolders = useMemo(() => {
    if (mode === 'bank') return folders;
    return folders.filter((f) => f.category === mode);
  }, [folders, mode]);

  const activeFolder = useMemo<McqQuestionBankFolder | null>(() => {
    if (realVisibleFolders.length === 0) return null;
    return realVisibleFolders.find((f) => f.id === selectedFolderId) ?? realVisibleFolders[0];
  }, [realVisibleFolders, selectedFolderId]);

  const folderQuestions = useMemo(() => {
    if (!activeFolder) return [];
    return questions.filter((q) => q.folderId === activeFolder.id);
  }, [questions, activeFolder]);

  // Auto-synced display values (never stale Math!)
  const syncedCourse = activeFolder ? activeFolder.examLevel : newFolderExamLevel;
  const syncedSubject = activeFolder ? activeFolder.subject : newFolderSubject;
  const syncedChapter = activeFolder ? activeFolder.chapterName : newFolderChapter;
  const syncedLanguage = activeFolder ? activeFolder.language : draftLanguage;

  // Clean Academy-Branded Share Link: https://<domain>/<academy-slug>/<test-code>
  const academySlug = useMemo(() => slugifyAcademy(academyHandle, academyName), [academyHandle, academyName]);
  const shareUrl = useMemo(() => {
    if (!activeFolder) return '';
    const rawCode = (activeFolder.shareSlug || activeFolder.id).trim();
    const code = /^t-[a-z0-9-]+$/i.test(rawCode) ? rawCode : `t-${rawCode}`;
    return `${window.location.origin}/${academySlug}/${encodeURIComponent(code)}`;
  }, [activeFolder, academySlug]);

  const handleUploadImage = async (file: File | undefined, target: 'question' | number) => {
    if (!file) return;
    if (file.size > 2.5 * 1024 * 1024) {
      notify('err', 'Image must be under 2.5 MB.');
      return;
    }
    try {
      const dataUrl = await readImageFileAsDataUrl(file, target === 'question' ? 680 : 360);
      if (target === 'question') {
        setQImageUrl(dataUrl);
      } else {
        setQOptionImages((prev) => prev.map((v, i) => (i === target ? dataUrl : v)));
      }
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Could not load image.');
    }
  };

  const handleSaveSingleQuestion = async () => {
    if (!activeFolder) {
      setShowNewFolderForm(true);
      notify('err', 'Create a test above first to save questions.');
      return;
    }
    if (!qText.trim() && !qImageUrl) {
      notify('err', 'Enter question text or attach an image.');
      return;
    }
    const cleanOptions = qOptions.map(
      (o, idx) => o.trim() || (qOptionImages[idx] ? `Option ${LETTERS[idx]} (Image)` : ''),
    );
    if (cleanOptions.filter(Boolean).length < 2) {
      notify('err', 'Fill at least 2 options (text or image).');
      return;
    }
    await onAddQuestions(activeFolder.id, [
      {
        questionText: qText.trim() || 'Image Question',
        questionImageUrl: qImageUrl,
        options: cleanOptions,
        optionImages: qOptionImages,
        correctIndex: qCorrectIndex,
        explanation: qExplanation.trim(),
        difficulty: qDifficulty,
        points: Math.max(1, Number(qMarks) || 1),
        negativeMarks: Math.max(0, Number(qNegativeMarks) || 0),
      },
    ]);
    setQText('');
    setQImageUrl('');
    setQOptions(['', '', '', '']);
    setQOptionImages(['', '', '', '']);
    setQCorrectIndex(0);
    setQExplanation('');
  };

  const handleFileImport = (ev: React.ChangeEvent<HTMLInputElement>) => {
    const file = ev.target.files?.[0];
    if (!file) return;
    if (!activeFolder) {
      setShowNewFolderForm(true);
      notify('err', 'Create a test above first before importing questions.');
      ev.target.value = '';
      return;
    }
    const reader = new FileReader();
    reader.onload = async () => {
      const parsed = parseMcqsByFormat(String(reader.result ?? ''), importFormat);
      if (parsed.length === 0) {
        notify('err', `No valid MCQs found for this format. Download the sample template to verify.`);
        return;
      }
      const negVal = Math.max(0, Number(qNegativeMarks) || 0);
      await onAddQuestions(
        activeFolder.id,
        parsed.map((item) => ({ ...item, negativeMarks: item.negativeMarks ?? negVal })),
      );
    };
    reader.readAsText(file);
    ev.target.value = '';
  };

  const handleBulkPasteImport = async () => {
    if (!activeFolder) {
      setShowNewFolderForm(true);
      notify('err', 'Create a test above first.');
      return;
    }
    const parsed = parseMcqsByFormat(bulkText, importFormat);
    if (parsed.length === 0) {
      notify('err', 'Could not parse MCQs. Check format or download sample template.');
      return;
    }
    const negVal = Math.max(0, Number(qNegativeMarks) || 0);
    await onAddQuestions(
      activeFolder.id,
      parsed.map((item) => ({ ...item, negativeMarks: item.negativeMarks ?? negVal })),
    );
    setBulkText('');
    setShowBulkPaste(false);
  };

  const openFinalSubmitModal = () => {
    if (!activeFolder) {
      setShowNewFolderForm(true);
      notify('err', 'Create a test first before final submit.');
      return;
    }
    setSubmitTestMode(activeFolder.testMode === 'group' ? 'group' : 'single');
    setSubmitVisibility(activeFolder.visibility || 'private');
    setSubmitPriceInr(String(Math.round((activeFolder.pricePaise || 0) / 100)));
    setFinalSubmitted(false);
    setShowFinalSubmitModal(true);
  };

  const handleConfirmFinalSubmit = async () => {
    if (!activeFolder) return;
    const priceInr = Math.max(0, Number(submitPriceInr) || 0);
    await onUpdateFolder(activeFolder.id, {
      testMode: submitTestMode,
      visibility: submitVisibility,
      isFree: priceInr === 0,
      priceInr,
      isPublished: true,
    });
    setFinalSubmitted(true);
    notify('ok', `Test finalized as ${submitTestMode === 'group' ? 'Group' : 'Single'} (${submitVisibility})! Share link is ready.`);
  };

  const handleWhatsAppShare = (url: string, testTitle: string) => {
    const text = `Attempt "${testTitle}" by ${academyName || 'our Academy'}:\n${url}`;
    window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank', 'noopener,noreferrer');
  };

  return (
    <div className="space-y-4">
      {/* ================= 1. HEADER ROW ================= */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs font-semibold text-slate-500">
            <span className="text-[#1D5CE5]">Creator Studio</span>
            <span className="mx-1.5 text-slate-400">/</span>
            <span className="font-bold text-[#0B1942]">
              {mode === 'mock_test' ? 'Mock Tests' : mode === 'pyq' ? 'Previous Papers' : 'Create Test / MCQ'}
            </span>
          </p>
          <h1 className="mt-1 text-[26px] font-black leading-tight tracking-tight text-[#0B1942] sm:text-[30px]">
            {mode === 'mock_test' ? (
              <>
                Create your <span className="text-[#1D5CE5]">mock tests</span>
              </>
            ) : mode === 'pyq' ? (
              <>
                Previous year <span className="text-[#1D5CE5]">papers (PYQ)</span>
              </>
            ) : (
              <>
                Create your <span className="text-[#1D5CE5]">question bank</span>
              </>
            )}
          </h1>
          <div className="mt-1.5 h-[3px] w-28 rounded-full bg-gradient-to-r from-[#10B981] via-[#06B6D4] to-[#1D5CE5]" />
        </div>

        <button
          type="button"
          onClick={() => setShowNewFolderForm((v) => !v)}
          className="inline-flex items-center gap-1.5 rounded-xl bg-[#1D5CE5] px-5 py-2.5 text-xs font-extrabold text-white shadow-[0_4px_12px_rgba(29,92,229,0.28)] hover:bg-[#174BC2] cursor-pointer"
        >
          <Plus className="h-4 w-4" /> Create New Test
        </button>
      </div>

      {/* ================= 2. CREATE NEW TEST STRUCTURED BAR (Fields 1–8; Type & Visibility moved to Final Submit) ================= */}
      {showNewFolderForm && (
        <div className="space-y-3 rounded-2xl border border-[#BFD5FA] bg-[#EEF5FF] p-4 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs font-black text-[#0B1942]">
              Create New Test (Auto-saves to Created Tests box, Test List &amp; Live MCQ Mart)
            </p>
            <span className="text-[10px] font-bold text-[#1D5CE5]">
              Course &amp; Subject required · Choose Single/Group &amp; Private/Public at Final Submit
            </span>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
            {/* 1. Select Course */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label className="text-[11px] font-extrabold text-[#0B1942]">1. Select Course *</label>
                <button
                  type="button"
                  onClick={() => setAddingCourse((v) => !v)}
                  className="text-[10px] font-extrabold text-[#1D5CE5] hover:underline cursor-pointer"
                >
                  {addingCourse ? 'Close' : '+ Add Course'}
                </button>
              </div>
              <select
                value={newFolderExamLevel}
                onChange={(e) => setNewFolderExamLevel(e.target.value)}
                className="w-full rounded-xl border border-[#C7DAFA] bg-white px-3 py-2 text-xs font-semibold"
              >
                {allCourses.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
              {addingCourse && (
                <div className="flex items-center gap-1">
                  <input
                    value={newCourseInput}
                    onChange={(e) => setNewCourseInput(e.target.value)}
                    placeholder="New Course (e.g. MPPSC)"
                    className="min-w-0 flex-1 rounded-lg border border-[#C7DAFA] bg-white px-2.5 py-1.5 text-[11px]"
                  />
                  <button
                    type="button"
                    disabled={busy}
                    onClick={async () => {
                      const trimmed = newCourseInput.trim();
                      if (!trimmed) return;
                      if (onAddTaxonomy) await onAddTaxonomy('course', trimmed);
                      else setLocalCourses((prev) => (prev.includes(trimmed) ? prev : [...prev, trimmed]));
                      setNewFolderExamLevel(trimmed);
                      setNewCourseInput('');
                      setAddingCourse(false);
                    }}
                    className="rounded-lg bg-[#1D5CE5] px-2.5 py-1.5 text-[10px] font-extrabold text-white cursor-pointer"
                  >
                    Save
                  </button>
                </div>
              )}
            </div>

            {/* 2. Select Subject */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label className="text-[11px] font-extrabold text-[#0B1942]">2. Select Subject *</label>
                <button
                  type="button"
                  onClick={() => setAddingSubject((v) => !v)}
                  className="text-[10px] font-extrabold text-[#1D5CE5] hover:underline cursor-pointer"
                >
                  {addingSubject ? 'Close' : '+ Add Subject'}
                </button>
              </div>
              <select
                value={newFolderSubject}
                onChange={(e) => setNewFolderSubject(e.target.value)}
                className="w-full rounded-xl border border-[#C7DAFA] bg-white px-3 py-2 text-xs font-semibold"
              >
                {allSubjects.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
              {addingSubject && (
                <div className="flex items-center gap-1">
                  <input
                    value={newSubjectInput}
                    onChange={(e) => setNewSubjectInput(e.target.value)}
                    placeholder="New Subject (e.g. Polity)"
                    className="min-w-0 flex-1 rounded-lg border border-[#C7DAFA] bg-white px-2.5 py-1.5 text-[11px]"
                  />
                  <button
                    type="button"
                    disabled={busy}
                    onClick={async () => {
                      const trimmed = newSubjectInput.trim();
                      if (!trimmed) return;
                      if (onAddTaxonomy) await onAddTaxonomy('subject', trimmed);
                      else setCustomSubjects((prev) => (prev.includes(trimmed) ? prev : [...prev, trimmed]));
                      setNewFolderSubject(trimmed);
                      setNewSubjectInput('');
                      setAddingSubject(false);
                    }}
                    className="rounded-lg bg-[#1D5CE5] px-2.5 py-1.5 text-[10px] font-extrabold text-white cursor-pointer"
                  >
                    Save
                  </button>
                </div>
              )}
            </div>

            {/* 3. Chapter Name (Optional) */}
            <div className="space-y-1.5">
              <label className="block text-[11px] font-extrabold text-[#0B1942]">3. Chapter Name (Optional)</label>
              <input
                value={newFolderChapter}
                onChange={(e) => setNewFolderChapter(e.target.value)}
                placeholder="Add Chapter Name (Optional)"
                className="w-full rounded-xl border border-[#C7DAFA] bg-white px-3 py-2 text-xs"
              />
            </div>

            {/* 4. Test Name */}
            <div className="space-y-1.5 sm:col-span-2 lg:col-span-2">
              <label className="block text-[11px] font-extrabold text-[#0B1942]">4. Test Name *</label>
              <input
                value={newFolderName}
                onChange={(e) => setNewFolderName(e.target.value)}
                placeholder={mode === 'pyq' ? 'e.g. SSC CGL 2025 Paper 1' : 'e.g. Class 7 Computer Mock Test 01'}
                className="w-full rounded-xl border border-[#C7DAFA] bg-white px-3 py-2 text-xs font-semibold"
              />
            </div>
          </div>

          {/* Row 2: 5. No. of Questions, 6. Duration, 7. Launch Date & Time, 8. Per-Test Cost */}
          <div className="grid grid-cols-1 gap-3 border-t border-[#C7DAFA]/70 pt-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="space-y-1">
              <label className="block text-[11px] font-extrabold text-[#0B1942]">5. No. of Questions</label>
              <input
                type="number"
                min={1}
                max={500}
                value={newFolderQuestionCount}
                onChange={(e) => setNewFolderQuestionCount(e.target.value)}
                placeholder="25"
                className="w-full rounded-xl border border-[#C7DAFA] bg-white px-3 py-2 text-xs font-bold"
              />
            </div>

            <div className="space-y-1">
              <label className="block text-[11px] font-extrabold text-[#0B1942]">6. Test Duration (Minutes)</label>
              <input
                type="number"
                min={1}
                max={360}
                value={newFolderDuration}
                onChange={(e) => setNewFolderDuration(e.target.value)}
                placeholder="30"
                className="w-full rounded-xl border border-[#C7DAFA] bg-white px-3 py-2 text-xs font-bold"
              />
            </div>

            <div className="space-y-1">
              <label className="block text-[11px] font-extrabold text-[#0B1942]">7. Test Launch Date &amp; Time</label>
              <input
                type="datetime-local"
                value={newFolderLaunchAt}
                onChange={(e) => setNewFolderLaunchAt(e.target.value)}
                className="w-full rounded-xl border border-[#C7DAFA] bg-white px-2.5 py-2 text-[11px] font-semibold"
              />
            </div>

            <div className="space-y-1">
              <label className="block text-[11px] font-extrabold text-[#0B1942]">8. Per-Test Cost (₹)</label>
              <input
                type="number"
                min={0}
                value={newFolderPriceInr}
                onChange={(e) => setNewFolderPriceInr(e.target.value)}
                placeholder="0 = Free"
                className="w-full rounded-xl border border-[#C7DAFA] bg-white px-3 py-2 text-xs font-bold"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-[10px] font-semibold text-slate-600">
              Launch Time locks links until start time. Importing a test into a Live MCQ Mart Folder auto-erases per-test cost.
            </p>
            <button
              type="button"
              disabled={busy}
              onClick={async () => {
                if (!newFolderExamLevel.trim()) {
                  notify('err', 'Please select or add a Course.');
                  return;
                }
                if (!newFolderSubject.trim()) {
                  notify('err', 'Please select or add a Subject.');
                  return;
                }
                if (!newFolderName.trim()) {
                  notify('err', 'Please enter a Test Name.');
                  return;
                }
                const targetCount = Math.max(1, Math.min(500, Number(newFolderQuestionCount) || 25));
                const durationMin = Math.max(1, Math.min(360, Number(newFolderDuration) || 30));
                const priceInr = Math.max(0, Number(newFolderPriceInr) || 0);
                await onCreateFolder({
                  name: newFolderName.trim(),
                  subject: newFolderSubject.trim(),
                  chapterName: newFolderChapter.trim(),
                  examLevel: newFolderExamLevel.trim(),
                  language: draftLanguage,
                  visibility: 'private',
                  isFree: priceInr === 0,
                  priceInr,
                  category: mode,
                  shuffleQuestions: true,
                  shuffleOptions: true,
                  allowPyqPurchase: mode === 'pyq',
                  targetQuestionCount: targetCount,
                  durationMinutes: durationMin,
                  launchAt: newFolderLaunchAt ? new Date(newFolderLaunchAt).toISOString() : null,
                  testMode: 'single',
                });
                setNewFolderName('');
                setNewFolderChapter('');
                setNewFolderPriceInr('0');
                setNewFolderLaunchAt('');
                setShowTestPreviewTab(true);
              }}
              className="rounded-xl bg-[#1D5CE5] px-5 py-2 text-xs font-extrabold text-white shadow-xs hover:bg-[#174BC2] disabled:opacity-60 cursor-pointer"
            >
              {busy ? 'Creating Test...' : 'Create Test & Save to Test List'}
            </button>
          </div>
        </div>
      )}

      {/* PYQ Marketplace Strip (Only in Previous Papers mode) */}
      {mode === 'pyq' && (
        <div className="rounded-2xl border border-amber-200 bg-amber-50/70 p-4 space-y-2.5">
          <h2 className="flex items-center gap-1.5 text-sm font-black text-amber-950">
            <ShoppingCart className="h-4 w-4 text-amber-600" /> PYQ Marketplace — Purchase &amp; Import Verified Papers
          </h2>
          {pyqMarketplace.length === 0 ? (
            <p className="text-xs text-amber-900/75">
              No public PYQ sets from other academies yet. Publish your own PYQ bank with PYQ Marketplace enabled to list it here.
            </p>
          ) : (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              {pyqMarketplace.map((item) => (
                <div key={item.id} className="rounded-xl border border-amber-200 bg-white p-3 flex flex-col justify-between gap-2">
                  <div>
                    <p className="text-xs font-black text-[#0B1942]">{item.name}</p>
                    <p className="text-[11px] text-slate-500">
                      {item.subject} · {item.questionCount} Qs · By {item.academyName}
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void onImportPyqFromMarket(item.id)}
                    className="rounded-lg bg-[#1D5CE5] px-3 py-1.5 text-[11px] font-extrabold text-white cursor-pointer"
                  >
                    {item.pricePaise > 0 ? `Purchase ₹${Math.round(item.pricePaise) / 100} & Import` : 'Import PYQ Free'}
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ================= 3. WHITE ACTION TOOLBAR (Auto-Synced — No Stale Math!) ================= */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#DCE6F5] bg-white px-4 py-2.5 shadow-[0_2px_8px_rgba(15,35,95,0.04)]">
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-2 pr-1">
            <BookOpen className="h-5 w-5 text-[#1D5CE5]" />
            {activeFolder ? (
              <select
                value={activeFolder.id}
                onChange={(e) => {
                  onSelectFolder(e.target.value);
                  setShowTestPreviewTab(true);
                }}
                className="bg-transparent text-sm font-black text-[#0B1942] focus:outline-none cursor-pointer"
              >
                {realVisibleFolders.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.name} ({f.examLevel} · {f.subject})
                  </option>
                ))}
              </select>
            ) : (
              <span className="text-sm font-black text-[#0B1942]">
                {newFolderName.trim() || `${syncedSubject} — ${syncedCourse}`}
                <span className="ml-2 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-extrabold text-amber-800">
                  Unsaved Draft
                </span>
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-[#93B4F5] bg-[#F4F8FF] p-1">
            <span className="inline-flex items-center gap-1 px-2 text-xs font-bold text-[#1D5CE5]">
              <Upload className="h-3.5 w-3.5" /> Import by Format
            </span>
            <select
              value={importFormat}
              onChange={(e) => setImportFormat(e.target.value as McqImportFormat)}
              className="rounded-lg border border-[#C7DAFA] bg-white px-2.5 py-1.5 text-xs font-bold text-[#0B1942]"
            >
              {IMPORT_FORMAT_META.map((fmt) => (
                <option key={fmt.id} value={fmt.id}>
                  {fmt.label}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => downloadSampleTemplate(importFormat)}
              className="inline-flex items-center gap-1 rounded-lg border border-[#93B4F5] bg-white px-2.5 py-1.5 text-xs font-bold text-[#1D5CE5] hover:bg-[#EEF5FF] cursor-pointer"
            >
              <Download className="h-3.5 w-3.5" /> Template
            </button>
            <label className="inline-flex items-center gap-1 rounded-lg bg-[#1D5CE5] px-3 py-1.5 text-xs font-extrabold text-white hover:bg-[#174BC2] cursor-pointer">
              <Upload className="h-3.5 w-3.5" /> Import File
              <input type="file" accept=".csv,.txt,text/plain" onChange={handleFileImport} className="hidden" />
            </label>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setShowBulkPaste((v) => !v)}
            className="inline-flex items-center gap-1 rounded-xl border border-[#BFD5FA] bg-white px-3 py-2 text-xs font-extrabold text-[#1D5CE5] hover:bg-[#EEF5FF] cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" /> Bulk Paste
          </button>
          <button
            type="button"
            disabled={!activeFolder}
            onClick={() => activeFolder && exportQuestionBankPdf(activeFolder, folderQuestions, academyName)}
            className="inline-flex items-center gap-1 rounded-xl border border-[#BFD5FA] bg-white px-3 py-2 text-xs font-bold text-[#1D5CE5] hover:bg-[#EEF5FF] disabled:opacity-50 cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" /> Export PDF
          </button>
          <button
            type="button"
            disabled={busy || !activeFolder}
            onClick={openFinalSubmitModal}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#16A34A] px-4 py-2 text-xs font-extrabold text-white shadow-xs hover:bg-[#15803D] disabled:opacity-50 cursor-pointer"
          >
            <Send className="h-3.5 w-3.5" /> Final Submit &amp; Publish
          </button>
        </div>
      </div>

      {showBulkPaste && (
        <div className="rounded-2xl border-2 border-dashed border-[#93B4F5] bg-[#EEF5FF]/70 p-4 space-y-2">
          <p className="text-xs font-extrabold text-[#0B1942]">
            Bulk Paste MCQs ({IMPORT_FORMAT_META.find((m) => m.id === importFormat)?.hint})
          </p>
          <textarea
            rows={4}
            value={bulkText}
            onChange={(e) => setBulkText(e.target.value)}
            placeholder="Paste rows here..."
            className="w-full rounded-xl border border-[#C7DAFA] bg-white p-2.5 text-xs"
          />
          <button
            type="button"
            disabled={busy}
            onClick={() => void handleBulkPasteImport()}
            className="rounded-xl bg-[#1D5CE5] px-4 py-2 text-xs font-extrabold text-white cursor-pointer"
          >
            {busy ? 'Importing...' : 'Import Pasted MCQs'}
          </button>
        </div>
      )}

      {/* ================= 4. 3-COLUMN WORKSPACE (3 / 5 / 4) ================= */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* LEFT COLUMN (3 cols): Auto-Populating Created Tests Box */}
        <div className="rounded-2xl border border-[#DCE6F5] bg-white p-4 shadow-[0_2px_8px_rgba(15,35,95,0.04)] lg:col-span-3 flex flex-col">
          <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
            <h3 className="flex items-center gap-1.5 text-sm font-black text-[#0B1942]">
              <ListChecks className="h-4 w-4 text-[#1D5CE5]" /> Created Tests ({realVisibleFolders.length})
            </h3>
            <button
              type="button"
              onClick={() => setShowNewFolderForm(true)}
              className="inline-flex items-center gap-1 rounded-lg border border-[#BFD5FA] bg-white px-2 py-1 text-[10px] font-extrabold text-[#1D5CE5] hover:bg-[#EEF5FF] cursor-pointer"
            >
              <Plus className="h-3 w-3" /> New
            </button>
          </div>

          <div className="mt-3 flex-1 space-y-2 max-h-[520px] overflow-y-auto pr-0.5">
            {realVisibleFolders.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/70 p-4 text-center">
                <FileText className="mx-auto h-7 w-7 text-slate-300" />
                <p className="mt-2 text-xs font-black text-[#0B1942]">No Tests Created Yet</p>
                <p className="mt-1 text-[11px] text-slate-500">
                  Fill Course, Subject &amp; Test Name above and click <strong>Create Test</strong>. Every test will appear here automatically.
                </p>
              </div>
            ) : (
              realVisibleFolders.map((f) => {
                const selected = activeFolder?.id === f.id;
                return (
                  <div
                    key={f.id}
                    onClick={() => {
                      onSelectFolder(f.id);
                      setShowTestPreviewTab(true);
                    }}
                    className={`rounded-xl border p-2.5 transition cursor-pointer ${
                      selected
                        ? 'border-[#1D5CE5] bg-[#EBF3FF] shadow-xs'
                        : 'border-slate-200 bg-white hover:border-[#BFD5FA] hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-1.5">
                      <p className={`text-xs font-black leading-snug ${selected ? 'text-[#1D5CE5]' : 'text-[#0B1942]'}`}>
                        {f.name}
                      </p>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          if (window.confirm(`Delete test "${f.name}"?`)) {
                            void onDeleteFolder(f.id, f.name);
                          }
                        }}
                        className="shrink-0 rounded p-0.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 cursor-pointer"
                        title="Delete Test"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </div>
                    <p className="mt-0.5 text-[10px] font-bold text-slate-500">
                      {f.examLevel} · {f.subject}
                      {f.chapterName ? ` · ${f.chapterName}` : ''}
                    </p>
                    <div className="mt-1.5 flex flex-wrap items-center gap-1 text-[9px] font-extrabold">
                      <span className="rounded-full bg-white px-2 py-0.5 text-[#0B1942] border border-slate-200">
                        {f.questionCount}/{f.targetQuestionCount || 25} Qs
                      </span>
                      <span
                        className={`rounded-full px-2 py-0.5 ${
                          f.testMode === 'group' ? 'bg-purple-100 text-purple-800' : 'bg-slate-100 text-slate-600'
                        }`}
                      >
                        {f.testMode === 'group' ? 'Group' : 'Single'}
                      </span>
                      <span
                        className={`rounded-full px-2 py-0.5 ${
                          f.visibility === 'private' ? 'bg-amber-100 text-amber-800' : 'bg-emerald-100 text-emerald-800'
                        }`}
                      >
                        {f.visibility === 'private' ? 'Private' : 'Public'}
                      </span>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* CENTER COLUMN (5 cols): Add New Question Card */}
        <div className="space-y-4 lg:col-span-5">
          <div className="space-y-3.5 rounded-2xl border border-[#DCE6F5] bg-white p-5 shadow-[0_2px_8px_rgba(15,35,95,0.04)]">
            <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
              <h3 className="flex items-center gap-1.5 text-sm font-black text-[#0B1942]">
                <Edit3 className="h-4 w-4 text-[#1D5CE5]" /> Add New Question
              </h3>
              {activeFolder && (
                <span className="rounded-full bg-blue-50 px-2.5 py-0.5 text-[10px] font-extrabold text-[#1D5CE5]">
                  {activeFolder.name}
                </span>
              )}
            </div>

            {/* Question Row with inline Add Image */}
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-12 sm:items-start">
              <label className="pt-2 text-xs font-bold text-[#0B1942] sm:col-span-3">
                Question <span className="text-rose-500">*</span>
              </label>
              <div className="space-y-1.5 sm:col-span-9">
                <div className="flex items-center gap-1.5">
                  <input
                    value={qText}
                    onChange={(e) => setQText(e.target.value)}
                    placeholder="Type your MCQ question here..."
                    className="flex-1 rounded-xl border border-[#D4DFEF] bg-white px-3 py-2 text-xs font-medium text-[#0B1942] focus:border-[#1D5CE5] focus:outline-none"
                  />
                  <label
                    title="Add Question Image (Reasoning/Diagram)"
                    className="inline-flex shrink-0 items-center gap-1 rounded-xl border border-[#BFD5FA] bg-[#EEF5FF] px-2.5 py-2 text-[11px] font-bold text-[#1D5CE5] hover:bg-[#DCEBFF] cursor-pointer"
                  >
                    <ImagePlus className="h-3.5 w-3.5" /> Image
                    <input
                      type="file"
                      accept="image/*"
                      onChange={(e) => void handleUploadImage(e.target.files?.[0], 'question')}
                      className="hidden"
                    />
                  </label>
                </div>
                {qImageUrl && (
                  <div className="relative inline-block">
                    <img src={qImageUrl} alt="Question" className="max-h-24 rounded-lg border border-[#D4DFEF]" />
                    <button
                      type="button"
                      onClick={() => setQImageUrl('')}
                      className="absolute -right-2 -top-2 rounded-full bg-rose-600 px-1.5 py-0.5 text-[10px] font-black text-white cursor-pointer"
                    >
                      ×
                    </button>
                  </div>
                )}
              </div>
            </div>

            {/* Options A, B, C, D with inline Add Image per option */}
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-12 sm:items-start">
              <label className="pt-2 text-xs font-bold text-[#0B1942] sm:col-span-3">
                Options <span className="text-rose-500">*</span>
              </label>
              <div className="space-y-2 sm:col-span-9">
                {qOptions.map((opt, idx) => (
                  <div key={idx} className="space-y-1">
                    <div className="flex items-center overflow-hidden rounded-xl border border-[#D4DFEF] bg-white focus-within:border-[#1D5CE5]">
                      <span className="grid h-8 w-8 shrink-0 place-items-center border-r border-[#E2EAF5] bg-[#F8FAFE] text-xs font-black text-[#0B1942]">
                        {LETTERS[idx]}.
                      </span>
                      <input
                        value={opt}
                        onChange={(e) => setQOptions((prev) => prev.map((v, i) => (i === idx ? e.target.value : v)))}
                        placeholder={`Option ${LETTERS[idx]}`}
                        className="min-w-0 flex-1 px-2.5 py-1.5 text-xs text-[#0B1942] focus:outline-none"
                      />
                      <label
                        title={`Add image to Option ${LETTERS[idx]}`}
                        className="inline-flex shrink-0 items-center border-l border-[#E2EAF5] bg-[#F8FAFE] px-2.5 py-1.5 text-[#1D5CE5] hover:bg-[#EEF5FF] cursor-pointer"
                      >
                        <ImagePlus className="h-3.5 w-3.5" />
                        <input
                          type="file"
                          accept="image/*"
                          onChange={(e) => void handleUploadImage(e.target.files?.[0], idx)}
                          className="hidden"
                        />
                      </label>
                    </div>
                    {qOptionImages[idx] && (
                      <div className="relative inline-block">
                        <img src={qOptionImages[idx]} alt={`Opt ${LETTERS[idx]}`} className="max-h-14 rounded-lg border border-[#D4DFEF]" />
                        <button
                          type="button"
                          onClick={() => setQOptionImages((prev) => prev.map((v, i) => (i === idx ? '' : v)))}
                          className="absolute -right-2 -top-2 rounded-full bg-rose-600 px-1 text-[9px] font-black text-white cursor-pointer"
                        >
                          ×
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>

            {/* Correct Answer Radios */}
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-12 sm:items-center">
              <label className="text-xs font-bold text-[#0B1942] sm:col-span-3">
                Correct Answer <span className="text-rose-500">*</span>
              </label>
              <div className="flex flex-wrap items-center gap-3 sm:col-span-9">
                {LETTERS.map((letter, idx) => (
                  <label key={letter} className="inline-flex items-center gap-1.5 text-xs font-bold text-[#0B1942] cursor-pointer">
                    <input
                      type="radio"
                      name="qb-correct-option"
                      checked={qCorrectIndex === idx}
                      onChange={() => setQCorrectIndex(idx)}
                      className="h-3.5 w-3.5 accent-[#1D5CE5]"
                    />
                    <span className="max-w-[90px] truncate">
                      {letter}. {qOptions[idx] || `Option ${letter}`}
                    </span>
                  </label>
                ))}
              </div>
            </div>

            {/* Explanation */}
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-12 sm:items-start">
              <label className="pt-2 text-xs font-bold text-[#0B1942] sm:col-span-3">Explanation</label>
              <textarea
                rows={2}
                value={qExplanation}
                onChange={(e) => setQExplanation(e.target.value)}
                placeholder="Write step-by-step solution (optional)..."
                className="rounded-xl border border-[#D4DFEF] bg-white px-3 py-2 text-xs text-[#0B1942] focus:border-[#1D5CE5] focus:outline-none sm:col-span-9"
              />
            </div>

            {/* Difficulty, Marks (1/2/3/4) & Negative Marking */}
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3 border-t border-slate-100 pt-3">
              <div>
                <label className="block text-[11px] font-extrabold text-[#0B1942] mb-1">Difficulty</label>
                <select
                  value={qDifficulty}
                  onChange={(e) => setQDifficulty(e.target.value)}
                  className="w-full rounded-xl border border-[#D4DFEF] bg-white px-2.5 py-1.5 text-xs font-bold text-[#0B1942]"
                >
                  <option value="Easy">Easy</option>
                  <option value="Medium">Medium</option>
                  <option value="Hard">Hard</option>
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-extrabold text-[#0B1942] mb-1">Marks</label>
                <select
                  value={qMarks}
                  onChange={(e) => setQMarks(e.target.value)}
                  className="w-full rounded-xl border border-[#D4DFEF] bg-white px-2.5 py-1.5 text-xs font-bold text-[#0B1942]"
                >
                  <option value="1">1 Mark</option>
                  <option value="2">2 Marks</option>
                  <option value="3">3 Marks</option>
                  <option value="4">4 Marks</option>
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-extrabold text-[#0B1942] mb-1">Negative Marking</label>
                <select
                  value={qNegativeMarks}
                  onChange={(e) => setQNegativeMarks(e.target.value)}
                  className="w-full rounded-xl border border-[#D4DFEF] bg-white px-2.5 py-1.5 text-xs font-bold text-[#0B1942]"
                >
                  {NEGATIVE_MARKING_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Footer Action Buttons (Preview + Save Question) */}
            <div className="flex items-center justify-end gap-2 border-t border-slate-100 pt-3">
              <button
                type="button"
                onClick={() => setShowSinglePreview((v) => !v)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#BFD5FA] bg-white px-4 py-2 text-xs font-bold text-[#1D5CE5] hover:bg-[#EEF5FF] cursor-pointer"
              >
                <Eye className="h-3.5 w-3.5" /> Preview
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleSaveSingleQuestion()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#1D5CE5] px-4 py-2 text-xs font-extrabold text-white shadow-xs hover:bg-[#174BC2] disabled:opacity-60 cursor-pointer"
              >
                <Save className="h-3.5 w-3.5" /> {busy ? 'Saving...' : 'Save Question'}
              </button>
            </div>

            {showSinglePreview && (qText || qImageUrl) && (
              <div className="rounded-xl border border-[#BFD5FA] bg-[#F4F8FF] p-3 text-xs space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <p className="font-black text-[#0B1942]">Preview: {qText || 'Image Question'}</p>
                  <span className="shrink-0 rounded-full bg-white px-2 py-0.5 text-[10px] font-bold text-slate-600 border border-slate-200">
                    +{qMarks} / -{qNegativeMarks}
                  </span>
                </div>
                {qImageUrl && <img src={qImageUrl} alt="Preview" className="max-h-24 rounded-lg" />}
                <div className="grid grid-cols-2 gap-1.5">
                  {qOptions.map((o, i) => (
                    <div
                      key={i}
                      className={`rounded-lg px-2 py-1 text-[11px] ${
                        i === qCorrectIndex ? 'bg-emerald-100 font-bold text-emerald-900' : 'bg-white text-slate-700'
                      }`}
                    >
                      <strong>{LETTERS[i]}.</strong> {o || (qOptionImages[i] ? '[Image]' : '—')}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* RIGHT COLUMN (4 cols): Clean Test Settings (No "Bank details" heading, Fixed Academy, Auto-Synced Course/Subject, Language & Shuffle) */}
        <div className="rounded-2xl border border-[#DCE6F5] bg-white p-4 shadow-[0_2px_8px_rgba(15,35,95,0.04)] lg:col-span-4 space-y-4">
          {/* Fixed Academy & Auto-Synced Test Info */}
          <div className="space-y-2.5 text-xs">
            <div className="rounded-xl border border-[#DCE6F5] bg-[#F8FAFE] p-3 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400">Academy</span>
                <span className="rounded-full bg-blue-50 px-2 py-0.5 text-[10px] font-bold text-[#1D5CE5]">Fixed</span>
              </div>
              <p className="text-sm font-black text-[#0B1942]">{academyName || 'My Coaching Academy'}</p>

              <div className="grid grid-cols-2 gap-2 border-t border-slate-200/80 pt-2">
                <div>
                  <span className="block text-[10px] font-bold text-slate-400">Course</span>
                  <span className="font-extrabold text-[#0B1942]">{syncedCourse || '—'}</span>
                </div>
                <div>
                  <span className="block text-[10px] font-bold text-slate-400">Subject</span>
                  <span className="font-extrabold text-[#0B1942]">{syncedSubject || '—'}</span>
                </div>
              </div>
              {syncedChapter && (
                <div className="border-t border-slate-200/80 pt-1.5">
                  <span className="text-[10px] font-bold text-slate-400">Chapter: </span>
                  <span className="font-bold text-slate-700">{syncedChapter}</span>
                </div>
              )}
            </div>

            {/* Language Selector (Hindi / English) */}
            <div className="grid grid-cols-12 items-center gap-2">
              <label className="col-span-4 font-bold text-[#0B1942]">Language</label>
              <select
                value={LANGUAGE_OPTIONS.includes(syncedLanguage) ? syncedLanguage : 'English'}
                onChange={(e) => {
                  if (activeFolder) {
                    void onUpdateFolder(activeFolder.id, { language: e.target.value });
                  } else {
                    setDraftLanguage(e.target.value);
                  }
                }}
                className="col-span-8 rounded-xl border border-[#D4DFEF] bg-white px-2.5 py-1.5 font-semibold text-[#0B1942]"
              >
                {LANGUAGE_OPTIONS.map((lang) => (
                  <option key={lang} value={lang}>
                    {lang}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Shuffle Settings */}
          <div className="space-y-3 border-t border-slate-200 pt-3.5">
            <div className="flex items-center justify-between gap-2">
              <h3 className="flex items-center gap-1.5 text-sm font-black text-[#0B1942]">
                <Shuffle className="h-4 w-4 text-[#1D5CE5]" /> Shuffle Settings
              </h3>
              <button
                type="button"
                disabled={folderQuestions.length === 0 || !activeFolder}
                onClick={() =>
                  activeFolder &&
                  setShuffledPreview(
                    shuffleBankQuestions(folderQuestions, activeFolder.shuffleQuestions, activeFolder.shuffleOptions),
                  )
                }
                className="inline-flex items-center gap-1 rounded-lg border border-[#BFD5FA] bg-white px-2.5 py-1 text-[11px] font-bold text-[#1D5CE5] hover:bg-[#EEF5FF] disabled:opacity-50 cursor-pointer"
              >
                <Eye className="h-3 w-3" /> Preview Shuffled
              </button>
            </div>

            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-[#0B1942]">Shuffle Questions</span>
              <ToggleSwitch
                checked={activeFolder ? activeFolder.shuffleQuestions : true}
                onChange={(next) => activeFolder && void onUpdateFolder(activeFolder.id, { shuffleQuestions: next })}
              />
            </div>

            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-[#0B1942]">Shuffle Answer Options</span>
              <ToggleSwitch
                checked={activeFolder ? activeFolder.shuffleOptions : true}
                onChange={(next) => activeFolder && void onUpdateFolder(activeFolder.id, { shuffleOptions: next })}
              />
            </div>

            <p className="flex items-center gap-1.5 text-[11px] text-slate-500">
              <Info className="h-3.5 w-3.5 shrink-0 text-[#1D5CE5]" />
              Correct answers stay linked to their options.
            </p>
          </div>

          {/* Share Link & Final Submit CTA */}
          {activeFolder && (
            <div className="space-y-2.5 border-t border-slate-200 pt-3.5">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-extrabold text-[#0B1942]">Test Share Link</span>
                <div className="flex items-center gap-1">
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10px] font-extrabold ${
                      activeFolder.testMode === 'group' ? 'bg-purple-100 text-purple-800' : 'bg-slate-100 text-slate-700'
                    }`}
                  >
                    {activeFolder.testMode === 'group' ? 'Group' : 'Single'}
                  </span>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10px] font-extrabold ${
                      activeFolder.visibility === 'private' ? 'bg-amber-100 text-amber-800' : 'bg-emerald-100 text-emerald-800'
                    }`}
                  >
                    {activeFolder.visibility === 'private' ? 'Private' : 'Public'}
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-1.5">
                <div className="flex min-w-0 flex-1 items-center gap-1.5 rounded-xl border border-[#D4DFEF] bg-[#F8FAFE] px-2.5 py-1.5">
                  <Link2 className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                  <input
                    readOnly
                    value={shareUrl}
                    className="min-w-0 flex-1 bg-transparent text-[11px] font-mono text-slate-700 focus:outline-none"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => {
                    void navigator.clipboard.writeText(shareUrl);
                    notify('ok', 'Share link copied!');
                  }}
                  title="Copy Link"
                  className="grid h-8 w-8 shrink-0 place-items-center rounded-xl border border-[#BFD5FA] bg-white text-[#1D5CE5] hover:bg-[#EEF5FF] cursor-pointer"
                >
                  <Copy className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => handleWhatsAppShare(shareUrl, activeFolder.name)}
                  title="Share on WhatsApp"
                  className="grid h-8 w-8 shrink-0 place-items-center rounded-xl border border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 cursor-pointer"
                >
                  <Share2 className="h-3.5 w-3.5" />
                </button>
              </div>

              <button
                type="button"
                onClick={openFinalSubmitModal}
                className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-[#16A34A] py-2.5 text-xs font-extrabold text-white shadow-xs hover:bg-[#15803D] cursor-pointer"
              >
                <Send className="h-3.5 w-3.5" /> Final Submit (Single / Group &amp; Link)
              </button>
            </div>
          )}
        </div>
      </div>

      {/* ================= 5. INLINE TEST PREVIEW TAB BELOW WORKSPACE ================= */}
      {activeFolder && (
        <div className="rounded-2xl border border-[#DCE6F5] bg-white shadow-[0_2px_8px_rgba(15,35,95,0.04)] overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 bg-[#F8FAFE] px-5 py-3">
            <div className="flex flex-wrap items-center gap-2">
              <Eye className="h-4 w-4 text-[#1D5CE5]" />
              <h3 className="text-sm font-black text-[#0B1942]">
                Test Preview: {activeFolder.name}
              </h3>
              <span className="rounded-full bg-blue-100 px-2.5 py-0.5 text-[10px] font-extrabold text-blue-800">
                {activeFolder.examLevel} · {activeFolder.subject}
              </span>
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-[10px] font-extrabold text-emerald-800">
                <Clock className="h-3 w-3" /> {activeFolder.durationMinutes || 30} min
              </span>
              <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[10px] font-extrabold text-slate-700">
                {folderQuestions.length} / {activeFolder.targetQuestionCount || 25} Questions Added
              </span>
            </div>
            <button
              type="button"
              onClick={() => setShowTestPreviewTab((v) => !v)}
              className="rounded-lg border border-[#BFD5FA] bg-white px-3 py-1 text-[11px] font-bold text-[#1D5CE5] hover:bg-[#EEF5FF] cursor-pointer"
            >
              {showTestPreviewTab ? 'Hide Preview' : 'Show Preview'}
            </button>
          </div>

          {showTestPreviewTab && (
            <div className="p-5">
              {folderQuestions.length === 0 ? (
                <p className="py-6 text-center text-xs font-semibold text-slate-500">
                  No questions added to <strong>{activeFolder.name}</strong> yet. Add questions using the form above or upload a CSV/Text file.
                </p>
              ) : (
                <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                  {folderQuestions.map((q, idx) => (
                    <div key={q.id} className="rounded-xl border border-[#E2EAF5] bg-[#F8FAFE] p-3.5 space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <p className="text-xs font-black text-[#0B1942]">
                          <span className="mr-1.5 text-[#1D5CE5]">Q{idx + 1}.</span>
                          {q.questionText}
                        </p>
                        <div className="flex shrink-0 items-center gap-1.5">
                          <span className="rounded-full bg-white px-2 py-0.5 text-[10px] font-bold text-slate-600 border border-slate-200">
                            +{q.points} / -{q.negativeMarks ?? 0}
                          </span>
                          <button
                            type="button"
                            onClick={() => void onDeleteQuestion(q.id)}
                            className="rounded p-1 text-rose-500 hover:bg-rose-50 cursor-pointer"
                            title="Delete Question"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                      {q.questionImageUrl && (
                        <img src={q.questionImageUrl} alt="Question" className="max-h-24 rounded-lg border border-slate-200" />
                      )}
                      <div className="grid grid-cols-2 gap-1.5">
                        {q.options.map((opt, oIdx) => (
                          <div
                            key={oIdx}
                            className={`rounded-lg px-2.5 py-1 text-[11px] ${
                              oIdx === q.correctIndex
                                ? 'bg-emerald-100 font-extrabold text-emerald-900'
                                : 'bg-white text-slate-700 border border-slate-200/70'
                            }`}
                          >
                            <strong>{LETTERS[oIdx]}.</strong> {opt}
                          </div>
                        ))}
                      </div>
                      {q.explanation && (
                        <p className="text-[11px] text-slate-600">
                          <strong>Explanation:</strong> {q.explanation}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* ================= 6. FINAL SUBMIT & PUBLISH MODAL ================= */}
      {showFinalSubmitModal && activeFolder && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-slate-900/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-lg rounded-3xl border border-slate-200 bg-white p-6 shadow-2xl space-y-4">
            <div className="flex items-start justify-between gap-2 border-b border-slate-100 pb-3">
              <div>
                <p className="text-[11px] font-extrabold uppercase tracking-wider text-[#16A34A]">
                  Final Submit &amp; Generate Share Link
                </p>
                <h3 className="mt-0.5 text-lg font-black text-[#0B1942]">{activeFolder.name}</h3>
                <p className="text-[11px] text-slate-500">
                  {activeFolder.examLevel} · {activeFolder.subject} · {folderQuestions.length} Questions · {activeFolder.durationMinutes || 30} min
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowFinalSubmitModal(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* 1. Test Type: Single vs Group */}
            <div className="space-y-1.5">
              <label className="text-xs font-black text-[#0B1942]">1. Select Test Type</label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setSubmitTestMode('single')}
                  className={`flex items-center justify-center gap-1.5 rounded-xl border py-2.5 text-xs font-extrabold transition cursor-pointer ${
                    submitTestMode === 'single'
                      ? 'border-[#0B1942] bg-[#0B1942] text-white'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <FileText className="h-4 w-4" /> Single Test
                </button>
                <button
                  type="button"
                  onClick={() => setSubmitTestMode('group')}
                  className={`flex items-center justify-center gap-1.5 rounded-xl border py-2.5 text-xs font-extrabold transition cursor-pointer ${
                    submitTestMode === 'group'
                      ? 'border-[#6D28D9] bg-[#6D28D9] text-white'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <Users className="h-4 w-4" /> Group Test (Rank)
                </button>
              </div>
            </div>

            {/* 2. Visibility: Private vs Public */}
            <div className="space-y-1.5">
              <label className="text-xs font-black text-[#0B1942]">2. Select Visibility</label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setSubmitVisibility('private')}
                  className={`flex items-center justify-center gap-1.5 rounded-xl border py-2.5 text-xs font-extrabold transition cursor-pointer ${
                    submitVisibility === 'private'
                      ? 'border-[#1D5CE5] bg-[#1D5CE5] text-white'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <Lock className="h-4 w-4" /> Private (Link Only)
                </button>
                <button
                  type="button"
                  onClick={() => setSubmitVisibility('public')}
                  className={`flex items-center justify-center gap-1.5 rounded-xl border py-2.5 text-xs font-extrabold transition cursor-pointer ${
                    submitVisibility === 'public'
                      ? 'border-[#16A34A] bg-[#16A34A] text-white'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <Globe className="h-4 w-4" /> Public (MCQ Mart)
                </button>
              </div>
            </div>

            {/* 3. Per-Test Cost */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label className="text-xs font-black text-[#0B1942]">3. Per-Test Cost (₹)</label>
                <span className="text-[10px] font-semibold text-slate-500">0 = Free · Auto-erased inside Mart Folder</span>
              </div>
              <input
                type="number"
                min={0}
                value={submitPriceInr}
                onChange={(e) => setSubmitPriceInr(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs font-bold"
              />
            </div>

            {/* Branded Share Link Box */}
            <div className="rounded-2xl border border-[#BFD5FA] bg-[#EEF5FF] p-3.5 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-black text-[#0B1942]">
                  {finalSubmitted ? '✅ Test Ready — Share Your Link:' : 'Your Academy Test Link:'}
                </span>
                {finalSubmitted && (
                  <span className="inline-flex items-center gap-1 text-[10px] font-extrabold text-emerald-700">
                    <CheckCircle2 className="h-3.5 w-3.5" /> Saved
                  </span>
                )}
              </div>
              <div className="flex items-center gap-1.5">
                <input
                  readOnly
                  value={shareUrl}
                  className="min-w-0 flex-1 rounded-xl border border-[#C7DAFA] bg-white px-3 py-2 text-[11px] font-mono font-bold text-[#0B1942]"
                />
                <button
                  type="button"
                  onClick={() => {
                    void navigator.clipboard.writeText(shareUrl);
                    notify('ok', 'Test link copied!');
                  }}
                  className="inline-flex items-center gap-1 rounded-xl bg-[#1D5CE5] px-3 py-2 text-xs font-extrabold text-white hover:bg-[#174BC2] cursor-pointer"
                >
                  <Copy className="h-3.5 w-3.5" /> Copy
                </button>
                <button
                  type="button"
                  onClick={() => handleWhatsAppShare(shareUrl, activeFolder.name)}
                  className="inline-flex items-center gap-1 rounded-xl bg-emerald-600 px-3 py-2 text-xs font-extrabold text-white hover:bg-emerald-700 cursor-pointer"
                >
                  <Share2 className="h-3.5 w-3.5" /> Share
                </button>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setShowFinalSubmitModal(false)}
                className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-bold text-slate-600 cursor-pointer"
              >
                Close
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleConfirmFinalSubmit()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#16A34A] px-5 py-2 text-xs font-extrabold text-white hover:bg-[#15803D] disabled:opacity-60 cursor-pointer"
              >
                <CheckCircle2 className="h-4 w-4" />
                {busy ? 'Saving...' : finalSubmitted ? 'Update Settings' : 'Confirm Final Submit'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Shuffled Preview Modal */}
      {shuffledPreview && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-black/50 p-4">
          <div className="max-h-[82vh] w-full max-w-2xl overflow-y-auto rounded-3xl bg-white p-5 shadow-2xl space-y-3">
            <div className="flex items-center justify-between border-b border-slate-100 pb-2">
              <h3 className="text-sm font-black text-[#0B1942]">
                Shuffled Paper Preview ({shuffledPreview.length} MCQs)
              </h3>
              <button
                type="button"
                onClick={() => setShuffledPreview(null)}
                className="rounded-lg bg-slate-100 px-3 py-1 text-xs font-bold text-slate-700 cursor-pointer"
              >
                Close
              </button>
            </div>
            {shuffledPreview.map((q, idx) => (
              <div key={`${q.id}-${idx}`} className="rounded-xl border border-[#DCE6F5] bg-[#F8FAFE] p-3 text-xs">
                <p className="font-black text-[#0B1942]">
                  Q{idx + 1}. {q.questionText}
                </p>
                <div className="mt-1.5 grid grid-cols-2 gap-1.5">
                  {q.options.map((opt, oIdx) => (
                    <div
                      key={oIdx}
                      className={`rounded-lg px-2 py-1 text-[11px] ${
                        oIdx === q.correctIndex ? 'bg-emerald-100 font-bold text-emerald-900' : 'bg-white text-slate-700'
                      }`}
                    >
                      <strong>{LETTERS[oIdx]}.</strong> {opt}
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
