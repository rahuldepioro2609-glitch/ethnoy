import React, { useMemo, useState } from 'react';
import {
  BookOpen,
  Calculator,
  CheckCircle2,
  ChevronDown,
  CloudUpload,
  Copy,
  Download,
  Edit3,
  Eye,
  FileText,
  FlaskConical,
  Folder,
  Globe,
  ImagePlus,
  Info,
  Link2,
  Lock,
  MoreHorizontal,
  Plus,
  Save,
  Shuffle,
  ShoppingCart,
  Trash2,
  Upload,
} from 'lucide-react';
import type {
  McqBankCategory,
  McqBankQuestionItem,
  McqBankVisibility,
  McqMartBankItem,
  McqQuestionBankFolder,
} from './types';
import {
  BANK_LANGUAGES,
  COMMON_CHAPTERS,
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

const SAMPLE_BANKS: McqQuestionBankFolder[] = [
  {
    id: 'sample-math-10',
    teacherId: 'sample',
    name: 'Mathematics — Class 10',
    subject: 'Mathematics',
    chapterName: 'Percentage',
    examLevel: 'Class 10',
    language: 'English',
    visibility: 'public',
    isFree: true,
    pricePaise: 0,
    category: 'bank',
    shareSlug: 'brightlearn-math10',
    shuffleQuestions: true,
    shuffleOptions: true,
    isPublished: true,
    allowPyqPurchase: false,
    description: '12 Chapters · Sample Bank',
    questionCount: 240,
    createdAt: '',
    updatedAt: '',
  },
  {
    id: 'sample-gs',
    teacherId: 'sample',
    name: 'General Studies',
    subject: 'General Studies / GK',
    chapterName: 'Indian Polity',
    examLevel: 'Competitive Exam (General)',
    language: 'English',
    visibility: 'private',
    isFree: true,
    pricePaise: 0,
    category: 'bank',
    shareSlug: 'general-studies-sample',
    shuffleQuestions: true,
    shuffleOptions: true,
    isPublished: false,
    allowPyqPurchase: false,
    description: '8 Chapters · Sample Bank',
    questionCount: 160,
    createdAt: '',
    updatedAt: '',
  },
  {
    id: 'sample-english',
    teacherId: 'sample',
    name: 'English Grammar',
    subject: 'English Grammar',
    chapterName: 'Tenses',
    examLevel: 'Class 10',
    language: 'English',
    visibility: 'public',
    isFree: true,
    pricePaise: 0,
    category: 'bank',
    shareSlug: 'english-grammar-sample',
    shuffleQuestions: true,
    shuffleOptions: true,
    isPublished: true,
    allowPyqPurchase: false,
    description: '10 Chapters · Sample Bank',
    questionCount: 200,
    createdAt: '',
    updatedAt: '',
  },
];

const SAMPLE_CHAPTERS = [
  { name: 'Percentage', count: 24 },
  { name: 'Algebra', count: 96 },
  { name: 'Geometry', count: 120 },
];

export interface McqBankWorkspaceProps {
  mode: McqBankCategory; // 'bank' | 'mock_test' | 'pyq'
  academyName: string;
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

export const McqBankWorkspace: React.FC<McqBankWorkspaceProps> = ({
  mode,
  academyName,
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
  onOpenConverterImport,
  onImportPyqFromMarket,
  courses,
  subjects,
  onAddTaxonomy,
  notify,
}) => {
  const [localCourses, setLocalCourses] = useState<string[]>([]);
  const [customSubjects, setCustomSubjects] = useState<string[]>([]);
  const [customChapters, setCustomChapters] = useState<string[]>([]);
  const [addingCourse, setAddingCourse] = useState(false);
  const [newCourseInput, setNewCourseInput] = useState('');
  const [addingSubject, setAddingSubject] = useState(false);
  const [newSubjectInput, setNewSubjectInput] = useState('');
  const [addingChapter, setAddingChapter] = useState(false);
  const [newChapterInput, setNewChapterInput] = useState('');

  // New test / bank quick form (Course* -> Subject* -> Optional Chapter -> No. of Questions -> Test Name*)
  const [showNewFolderForm, setShowNewFolderForm] = useState(false);
  const [newFolderName, setNewFolderName] = useState('');
  const [newFolderSubject, setNewFolderSubject] = useState('Mathematics');
  const [newFolderChapter, setNewFolderChapter] = useState('');
  const [newFolderExamLevel, setNewFolderExamLevel] = useState('SSC');
  const [newFolderQuestionCount, setNewFolderQuestionCount] = useState('25');
  const [newFolderDuration, setNewFolderDuration] = useState('30');
  const [newFolderLaunchAt, setNewFolderLaunchAt] = useState('');
  const [newFolderPriceInr, setNewFolderPriceInr] = useState('0');
  const [newFolderTestMode, setNewFolderTestMode] = useState<'single' | 'group'>('single');
  const [newFolderVisibility, setNewFolderVisibility] = useState<McqBankVisibility>('private');

  const allCourses = useMemo(
    () => Array.from(new Set([...(courses && courses.length ? courses : ['SSC', 'UPSC', 'School', 'Banking', 'Railway', 'NEET / JEE', 'State PCS']), ...EXAM_LEVELS, ...localCourses])),
    [courses, localCourses],
  );

  // Import toolbar state
  const [importFormat, setImportFormat] = useState<McqImportFormat>('classplus');
  const [showBulkPaste, setShowBulkPaste] = useState(false);
  const [bulkText, setBulkText] = useState('');

  // Sample mode selection when DB has 0 banks
  const [sampleSelectedId, setSampleSelectedId] = useState<string>('sample-math-10');
  const [activeSampleChapter, setActiveSampleChapter] = useState<string>('Percentage');

  // Center form: Add New Question
  const [qText, setQText] = useState('');
  const [qImageUrl, setQImageUrl] = useState('');
  const [qOptions, setQOptions] = useState<string[]>(['', '', '', '']);
  const [qOptionImages, setQOptionImages] = useState<string[]>(['', '', '', '']);
  const [qCorrectIndex, setQCorrectIndex] = useState<number>(2);
  const [qExplanation, setQExplanation] = useState('');
  const [qDifficulty, setQDifficulty] = useState('Medium');
  const [qPoints, setQPoints] = useState('1');
  const [showSinglePreview, setShowSinglePreview] = useState(false);
  const [shuffledPreview, setShuffledPreview] = useState<McqBankQuestionItem[] | null>(null);

  const realVisibleFolders = useMemo(() => {
    if (mode === 'bank') return folders;
    return folders.filter((f) => f.category === mode);
  }, [folders, mode]);

  const isSampleMode = realVisibleFolders.length === 0;
  const displayFolders = isSampleMode ? SAMPLE_BANKS : realVisibleFolders;

  const activeFolder = useMemo(() => {
    const targetId = isSampleMode ? sampleSelectedId : selectedFolderId;
    return displayFolders.find((f) => f.id === targetId) ?? displayFolders[0];
  }, [displayFolders, isSampleMode, sampleSelectedId, selectedFolderId]);

  const folderQuestions = useMemo(() => {
    if (isSampleMode || !activeFolder) return [];
    return questions.filter((q) => q.folderId === activeFolder.id);
  }, [isSampleMode, questions, activeFolder]);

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

  const chaptersForActiveSubject = useMemo(() => {
    const subj = activeFolder?.subject ?? newFolderSubject;
    const base = COMMON_CHAPTERS[subj] ?? ['Percentage', 'Algebra', 'Geometry', 'Full Syllabus'];
    return Array.from(new Set([...base, ...customChapters]));
  }, [activeFolder?.subject, newFolderSubject, customChapters]);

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
    if (isSampleMode) {
      setShowNewFolderForm(true);
      notify('err', 'Click "Create Bank" above first to save your own questions permanently.');
      return;
    }
    if (!qText.trim() && !qImageUrl) {
      notify('err', 'Enter question text or attach an image.');
      return;
    }
    const cleanOptions = qOptions.map((o, idx) => o.trim() || (qOptionImages[idx] ? `Option ${LETTERS[idx]} (Image)` : ''));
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
        points: Math.max(1, Number(qPoints) || 1),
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
    if (isSampleMode) {
      setShowNewFolderForm(true);
      notify('err', 'Create your first MCQ Bank folder above before importing a file.');
      ev.target.value = '';
      return;
    }
    const reader = new FileReader();
    reader.onload = async () => {
      const parsed = parseMcqsByFormat(String(reader.result ?? ''), importFormat);
      if (parsed.length === 0) {
        notify('err', `No valid MCQs found for ${importFormat.toUpperCase()} format. Download the sample template to verify.`);
        return;
      }
      await onAddQuestions(activeFolder.id, parsed);
    };
    reader.readAsText(file);
    ev.target.value = '';
  };

  const handleBulkPasteImport = async () => {
    if (isSampleMode) {
      setShowNewFolderForm(true);
      notify('err', 'Create your first MCQ Bank folder above first.');
      return;
    }
    const parsed = parseMcqsByFormat(bulkText, importFormat);
    if (parsed.length === 0) {
      notify('err', 'Could not parse MCQs. Check format or download sample template.');
      return;
    }
    await onAddQuestions(activeFolder.id, parsed);
    setBulkText('');
    setShowBulkPaste(false);
  };

  const shareUrl = `${window.location.origin}/mcq-studio?bank=${encodeURIComponent(activeFolder.shareSlug || activeFolder.id)}`;

  const renderCardIcon = (idx: number) => {
    if (idx % 3 === 0) {
      return (
        <div className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-[#1D5CE5] text-white shadow-xs">
          <Calculator className="h-6 w-6" />
        </div>
      );
    }
    if (idx % 3 === 1) {
      return (
        <div className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-[#DCFCE7] text-[#10B981]">
          <FlaskConical className="h-6 w-6" />
        </div>
      );
    }
    return (
      <div className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-[#EBF3FF] text-[#1D5CE5]">
        <BookOpen className="h-6 w-6" />
      </div>
    );
  };

  return (
    <div className="space-y-4">
      {/* ================= 1. HEADER ROW (Exact Match to Reference Image) ================= */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs font-semibold text-slate-500">
            <span className="text-[#1D5CE5]">Creator Studio</span>
            <span className="mx-1.5 text-slate-400">/</span>
            <span className="font-bold text-[#0B1942]">
              {mode === 'mock_test' ? 'Mock Tests' : mode === 'pyq' ? 'Previous Papers' : 'My MCQ Banks'}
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

      {/* Create New Test Structured Bar (Course* -> Subject* -> Chapter (Optional) -> No. of Questions -> Test Name*) */}
      {showNewFolderForm && (
        <div className="space-y-3 rounded-2xl border border-[#BFD5FA] bg-[#EEF5FF] p-4 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs font-black text-[#0B1942]">
              Create New Test (Automatically saves to Test List &amp; Live MCQ Mart Import Picker)
            </p>
            <span className="text-[10px] font-bold text-[#1D5CE5]">
              Course &amp; Subject required · Chapter is optional
            </span>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
            {/* 1. Select the Course + Add Course */}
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

            {/* 2. Select the Subject + Add Subject */}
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

            {/* 3. Chapter Name (Optional - Teacher types own chapter name) */}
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
                placeholder={mode === 'pyq' ? 'e.g. SSC CGL 2025 Paper 1' : 'e.g. SSC Math Mock Test 01'}
                className="w-full rounded-xl border border-[#C7DAFA] bg-white px-3 py-2 text-xs font-semibold"
              />
            </div>
          </div>

          {/* Row 2: No. of Questions, Duration, Launch Time, Per-Test Cost, Single/Group & Private/Public */}
          <div className="grid grid-cols-1 gap-3 border-t border-[#C7DAFA]/70 pt-3 sm:grid-cols-2 lg:grid-cols-6">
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
              <label className="block text-[11px] font-extrabold text-[#0B1942]">6. Time (Minutes)</label>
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
              <label className="block text-[11px] font-extrabold text-[#0B1942]">7. Launch Time (Optional)</label>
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

            <div className="space-y-1">
              <label className="block text-[11px] font-extrabold text-[#0B1942]">9. Test Type</label>
              <div className="grid grid-cols-2 gap-1 rounded-xl border border-[#C7DAFA] bg-white p-1">
                <button
                  type="button"
                  onClick={() => setNewFolderTestMode('single')}
                  className={`rounded-lg py-1 text-[10px] font-extrabold cursor-pointer ${
                    newFolderTestMode === 'single' ? 'bg-[#0B1942] text-white' : 'text-slate-600'
                  }`}
                >
                  Single
                </button>
                <button
                  type="button"
                  onClick={() => setNewFolderTestMode('group')}
                  className={`rounded-lg py-1 text-[10px] font-extrabold cursor-pointer ${
                    newFolderTestMode === 'group' ? 'bg-[#6D28D9] text-white' : 'text-slate-600'
                  }`}
                >
                  Group
                </button>
              </div>
            </div>

            <div className="space-y-1">
              <label className="block text-[11px] font-extrabold text-[#0B1942]">10. Visibility</label>
              <div className="grid grid-cols-2 gap-1 rounded-xl border border-[#C7DAFA] bg-white p-1">
                <button
                  type="button"
                  onClick={() => setNewFolderVisibility('private')}
                  className={`rounded-lg py-1 text-[10px] font-extrabold cursor-pointer ${
                    newFolderVisibility === 'private' ? 'bg-[#1D5CE5] text-white' : 'text-slate-600'
                  }`}
                >
                  Private
                </button>
                <button
                  type="button"
                  onClick={() => setNewFolderVisibility('public')}
                  className={`rounded-lg py-1 text-[10px] font-extrabold cursor-pointer ${
                    newFolderVisibility === 'public' ? 'bg-emerald-600 text-white' : 'text-slate-600'
                  }`}
                >
                  Public
                </button>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-[10px] font-semibold text-slate-600">
              Note: Scheduled Launch Time locks Private/Public links until start time. Importing a test into a Live MCQ Mart Folder auto-erases per-test cost.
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
                  language: 'English',
                  visibility: newFolderVisibility,
                  isFree: priceInr === 0,
                  priceInr,
                  category: mode,
                  shuffleQuestions: true,
                  shuffleOptions: true,
                  allowPyqPurchase: mode === 'pyq',
                  targetQuestionCount: targetCount,
                  durationMinutes: durationMin,
                  launchAt: newFolderLaunchAt ? new Date(newFolderLaunchAt).toISOString() : null,
                  testMode: newFolderTestMode,
                });
                setNewFolderName('');
                setNewFolderChapter('');
                setNewFolderPriceInr('0');
                setNewFolderLaunchAt('');
                setShowNewFolderForm(false);
              }}
              className="rounded-xl bg-[#1D5CE5] px-5 py-2 text-xs font-extrabold text-white shadow-xs hover:bg-[#174BC2] disabled:opacity-60 cursor-pointer"
            >
              {busy ? 'Creating Test...' : 'Create Test & Save to Test List'}
            </button>
          </div>
        </div>
      )}

      {/* ================= 2. TOP 3 BANK CARDS (Exact Match to Reference Image) ================= */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        {displayFolders.slice(0, 3).map((f, idx) => {
          const isSelected = activeFolder.id === f.id;
          return (
            <div
              key={f.id}
              onClick={() => (isSampleMode ? setSampleSelectedId(f.id) : onSelectFolder(f.id))}
              className={`rounded-2xl bg-white p-4 transition cursor-pointer ${
                isSelected
                  ? 'border-2 border-[#1D5CE5] shadow-[0_6px_20px_rgba(29,92,229,0.12)]'
                  : 'border border-[#DCE6F5] shadow-[0_2px_8px_rgba(15,35,95,0.04)] hover:border-[#93B4F5]'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-3 min-w-0">
                  {renderCardIcon(idx)}
                  <div className="min-w-0">
                    <h3 className="truncate text-[16px] font-black text-[#0B1942]">
                      {f.name.split('—')[0].trim()}
                    </h3>
                    <p className="mt-0.5 truncate text-xs font-medium text-slate-500">
                      {isSampleMode
                        ? `${f.description.split('·')[0].trim()} | ${f.questionCount} Questions (Sample)`
                        : `${f.subject} | ${f.questionCount} Questions`}
                    </p>
                  </div>
                </div>
                {!isSampleMode && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      void onDeleteFolder(f.id, f.name);
                    }}
                    className="rounded-lg p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-500 cursor-pointer"
                    title="Delete bank"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>

              <div className="mt-4 flex items-center justify-between gap-2">
                <span
                  className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-bold ${
                    f.isPublished ? 'bg-[#DCFCE7] text-[#15803D]' : 'bg-slate-100 text-slate-600'
                  }`}
                >
                  {f.isPublished ? (
                    <CheckCircle2 className="h-3.5 w-3.5" />
                  ) : (
                    <span className="h-2 w-2 rounded-full bg-slate-400" />
                  )}
                  {f.isPublished ? 'Published' : 'Draft'}
                </span>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      if (isSampleMode) setShowNewFolderForm(true);
                      else onSelectFolder(f.id);
                    }}
                    className="inline-flex items-center gap-1 rounded-full border border-[#DCE6F5] bg-white px-3 py-1 text-[11px] font-bold text-[#1D5CE5] hover:bg-[#EEF5FF] cursor-pointer"
                  >
                    <Edit3 className="h-3 w-3" /> Edit
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      if (!isSampleMode) onOpenConverterImport(f.id);
                      else notify('ok', 'Sample bank preview active. Click "+ New MCQ Bank" to create your own!');
                    }}
                    className="inline-flex items-center gap-1 rounded-full border border-[#DCE6F5] bg-white px-3 py-1 text-[11px] font-bold text-[#1D5CE5] hover:bg-[#EEF5FF] cursor-pointer"
                  >
                    <Eye className="h-3 w-3" /> Preview
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>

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

      {/* ================= 3. WHITE ACTION TOOLBAR (Exact Match to Reference Image) ================= */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#DCE6F5] bg-white px-4 py-2.5 shadow-[0_2px_8px_rgba(15,35,95,0.04)]">
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-2 pr-1">
            <BookOpen className="h-5 w-5 text-[#1D5CE5]" />
            <select
              value={activeFolder.id}
              onChange={(e) => (isSampleMode ? setSampleSelectedId(e.target.value) : onSelectFolder(e.target.value))}
              className="bg-transparent text-sm font-black text-[#0B1942] focus:outline-none cursor-pointer"
            >
              {displayFolders.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.name}
                </option>
              ))}
            </select>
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
              <Download className="h-3.5 w-3.5" /> Download Template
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
            className="inline-flex items-center gap-1 rounded-xl bg-[#1D5CE5] px-3.5 py-2 text-xs font-extrabold text-white hover:bg-[#174BC2] cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" /> Add Question
          </button>
          <button
            type="button"
            onClick={() => exportQuestionBankPdf(activeFolder, folderQuestions, academyName)}
            className="inline-flex items-center gap-1 rounded-xl border border-[#BFD5FA] bg-white px-3.5 py-2 text-xs font-bold text-[#1D5CE5] hover:bg-[#EEF5FF] cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" /> Export
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => {
              if (isSampleMode) {
                setShowNewFolderForm(true);
                notify('err', 'Create your own MCQ Bank first to publish to MCQ Mart.');
                return;
              }
              void onUpdateFolder(activeFolder.id, { isPublished: !activeFolder.isPublished });
            }}
            className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-extrabold text-white shadow-xs cursor-pointer ${
              activeFolder.isPublished && !isSampleMode
                ? 'bg-slate-700 hover:bg-slate-800'
                : 'bg-[#16A34A] hover:bg-[#15803D]'
            }`}
          >
            <CloudUpload className="h-3.5 w-3.5" />
            {activeFolder.isPublished && !isSampleMode ? 'Published ✓' : 'Publish Bank'}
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

      {/* ================= 4. 3-COLUMN WORKSPACE (Exact Proportions: 3 / 5 / 4) ================= */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* LEFT COLUMN (3 cols): Chapters Tree Card */}
        <div className="rounded-2xl border border-[#DCE6F5] bg-white p-4 shadow-[0_2px_8px_rgba(15,35,95,0.04)] lg:col-span-3">
          <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
            <h3 className="flex items-center gap-1.5 text-sm font-black text-[#0B1942]">
              <Folder className="h-4 w-4 text-[#1D5CE5]" /> Chapters
            </h3>
            <button
              type="button"
              onClick={() => setShowNewFolderForm(true)}
              className="inline-flex items-center gap-1 rounded-lg border border-[#BFD5FA] bg-white px-2.5 py-1 text-[11px] font-bold text-[#1D5CE5] hover:bg-[#EEF5FF] cursor-pointer"
            >
              <Plus className="h-3 w-3" /> Chapter
            </button>
          </div>

          <div className="mt-3 space-y-1.5">
            <div className="flex items-center gap-1.5 px-1 text-xs font-black text-[#0B1942]">
              <ChevronDown className="h-3.5 w-3.5 text-slate-400" />
              <BookOpen className="h-4 w-4 text-[#1D5CE5]" />
              <span className="truncate">{activeFolder.name}</span>
            </div>

            <div className="ml-3 space-y-1 border-l border-slate-200 pl-2.5">
              {isSampleMode
                ? SAMPLE_CHAPTERS.map((ch) => {
                    const selected = activeSampleChapter === ch.name;
                    return (
                      <button
                        key={ch.name}
                        type="button"
                        onClick={() => setActiveSampleChapter(ch.name)}
                        className={`flex w-full items-center justify-between rounded-xl px-2.5 py-2 text-left text-xs transition cursor-pointer ${
                          selected
                            ? 'bg-[#EBF3FF] font-extrabold text-[#1D5CE5]'
                            : 'font-semibold text-[#0B1942] hover:bg-slate-50'
                        }`}
                      >
                        <span className="flex items-center gap-1.5 truncate">
                          <FileText className={`h-3.5 w-3.5 shrink-0 ${selected ? 'text-[#1D5CE5]' : 'text-slate-400'}`} />
                          <span>
                            {ch.name} <span className="font-normal text-slate-500">({ch.count})</span>
                          </span>
                        </span>
                        <MoreHorizontal className="h-3.5 w-3.5 text-slate-400" />
                      </button>
                    );
                  })
                : realVisibleFolders.map((f) => {
                    const selected = f.id === activeFolder.id;
                    return (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => onSelectFolder(f.id)}
                        className={`flex w-full items-center justify-between rounded-xl px-2.5 py-2 text-left text-xs transition cursor-pointer ${
                          selected
                            ? 'bg-[#EBF3FF] font-extrabold text-[#1D5CE5]'
                            : 'font-semibold text-[#0B1942] hover:bg-slate-50'
                        }`}
                      >
                        <span className="flex items-center gap-1.5 truncate">
                          <FileText className={`h-3.5 w-3.5 shrink-0 ${selected ? 'text-[#1D5CE5]' : 'text-slate-400'}`} />
                          <span className="truncate">
                            {f.chapterName || f.name} <span className="font-normal text-slate-500">({f.questionCount})</span>
                          </span>
                        </span>
                        <MoreHorizontal className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                      </button>
                    );
                  })}
            </div>
          </div>
        </div>

        {/* CENTER COLUMN (5 cols): Add New Question Card */}
        <div className="space-y-4 lg:col-span-5">
          <div className="space-y-3.5 rounded-2xl border border-[#DCE6F5] bg-white p-5 shadow-[0_2px_8px_rgba(15,35,95,0.04)]">
            <h3 className="flex items-center gap-1.5 border-b border-slate-100 pb-2.5 text-sm font-black text-[#0B1942]">
              <Edit3 className="h-4 w-4 text-[#1D5CE5]" /> Add New Question
            </h3>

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
                    placeholder="What is 15% of 200?"
                    className="flex-1 rounded-xl border border-[#D4DFEF] bg-white px-3 py-2 text-xs font-medium text-[#0B1942] focus:border-[#1D5CE5] focus:outline-none"
                  />
                  <label
                    title="Add Question Image (Reasoning/Diagram)"
                    className="inline-flex shrink-0 items-center gap-1 rounded-xl border border-[#BFD5FA] bg-[#EEF5FF] px-2.5 py-2 text-[11px] font-bold text-[#1D5CE5] hover:bg-[#DCEBFF] cursor-pointer"
                  >
                    <ImagePlus className="h-3.5 w-3.5" /> Add Image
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
                        placeholder={idx === 0 ? '15' : idx === 1 ? '20' : idx === 2 ? '30' : '40'}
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
                    <span className="max-w-[85px] truncate">
                      {letter}. {qOptions[idx] || (idx === 0 ? '15' : idx === 1 ? '20' : idx === 2 ? '30' : '40')}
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
                placeholder="15% of 200 = (15 ÷ 100) × 200 = 0.15 × 200 = 30."
                className="rounded-xl border border-[#D4DFEF] bg-white px-3 py-2 text-xs text-[#0B1942] focus:border-[#1D5CE5] focus:outline-none sm:col-span-9"
              />
            </div>

            {/* Difficulty & Points */}
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-12 sm:items-center">
              <label className="text-xs font-bold text-[#0B1942] sm:col-span-3">Difficulty</label>
              <div className="flex flex-wrap items-center gap-3 sm:col-span-9">
                <select
                  value={qDifficulty}
                  onChange={(e) => setQDifficulty(e.target.value)}
                  className="rounded-xl border border-[#D4DFEF] bg-white px-3 py-1.5 text-xs font-bold text-[#0B1942]"
                >
                  <option value="Easy">Easy</option>
                  <option value="Medium">Medium</option>
                  <option value="Hard">Hard</option>
                </select>
                <span className="text-xs font-bold text-[#0B1942]">Points</span>
                <select
                  value={qPoints}
                  onChange={(e) => setQPoints(e.target.value)}
                  className="rounded-xl border border-[#D4DFEF] bg-white px-3 py-1.5 text-xs font-bold text-[#0B1942]"
                >
                  <option value="1">1</option>
                  <option value="2">2</option>
                  <option value="4">4</option>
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
                <p className="font-black text-[#0B1942]">Preview: {qText || 'Image Question'}</p>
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

          {/* Saved Questions List (Shown when real questions exist) */}
          {folderQuestions.length > 0 && (
            <div className="space-y-2 rounded-2xl border border-[#DCE6F5] bg-white p-4 shadow-[0_2px_8px_rgba(15,35,95,0.04)]">
              <h3 className="text-xs font-black text-[#0B1942]">
                Saved Questions ({folderQuestions.length})
              </h3>
              <div className="max-h-[280px] space-y-2 overflow-y-auto pr-1">
                {folderQuestions.map((q, idx) => (
                  <div key={q.id} className="rounded-xl border border-[#E2EAF5] bg-[#F8FAFE] p-3">
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-xs font-black text-[#0B1942]">
                        <span className="mr-1 text-[#1D5CE5]">Q{idx + 1}.</span>
                        {q.questionText}
                      </p>
                      <button
                        type="button"
                        onClick={() => void onDeleteQuestion(q.id)}
                        className="shrink-0 rounded p-1 text-rose-500 hover:bg-rose-50 cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* RIGHT COLUMN (4 cols): Combined Bank Details + Shuffle Settings Card (Exact Reference Match!) */}
        <div className="rounded-2xl border border-[#DCE6F5] bg-white p-4 shadow-[0_2px_8px_rgba(15,35,95,0.04)] lg:col-span-4 space-y-4">
          {/* Bank details section */}
          <div className="space-y-2.5 text-xs">
            <h3 className="flex items-center gap-1.5 border-b border-slate-100 pb-2 text-sm font-black text-[#0B1942]">
              <Info className="h-4 w-4 text-[#1D5CE5]" /> Bank details
            </h3>

            <div className="grid grid-cols-12 items-center gap-2">
              <label className="col-span-4 font-bold text-[#0B1942]">Academy</label>
              <input
                readOnly
                value={academyName || 'BrightLearn Academy'}
                className="col-span-8 rounded-xl border border-[#D4DFEF] bg-[#F8FAFE] px-2.5 py-1.5 font-semibold text-slate-700"
              />
            </div>

            <div className="grid grid-cols-12 items-center gap-2">
              <label className="col-span-4 font-bold text-[#0B1942]">
                Bank Title <span className="text-rose-500">*</span>
              </label>
              <input
                key={`name-${activeFolder.id}`}
                defaultValue={activeFolder.name}
                disabled={isSampleMode}
                onBlur={(e) => {
                  const val = e.target.value.trim();
                  if (!isSampleMode && val && val !== activeFolder.name) void onUpdateFolder(activeFolder.id, { name: val });
                }}
                className="col-span-8 rounded-xl border border-[#D4DFEF] bg-white px-2.5 py-1.5 font-semibold text-[#0B1942]"
              />
            </div>

            <div className="grid grid-cols-12 items-center gap-2">
              <label className="col-span-4 font-bold text-[#0B1942]">
                Exam / Class <span className="text-rose-500">*</span>
              </label>
              <select
                value={activeFolder.examLevel}
                disabled={isSampleMode}
                onChange={(e) => !isSampleMode && void onUpdateFolder(activeFolder.id, { examLevel: e.target.value })}
                className="col-span-8 rounded-xl border border-[#D4DFEF] bg-white px-2.5 py-1.5 font-semibold text-[#0B1942]"
              >
                {EXAM_LEVELS.map((lvl) => (
                  <option key={lvl} value={lvl}>
                    {lvl}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-12 items-center gap-2">
              <div className="col-span-4">
                <label className="font-bold text-[#0B1942]">Subject</label>
                {!isSampleMode && (
                  <button
                    type="button"
                    onClick={() => setAddingSubject((v) => !v)}
                    className="block text-[10px] font-extrabold text-[#1D5CE5] cursor-pointer"
                  >
                    + Add
                  </button>
                )}
              </div>
              <div className="col-span-8">
                {addingSubject ? (
                  <div className="flex gap-1">
                    <input
                      value={newSubjectInput}
                      onChange={(e) => setNewSubjectInput(e.target.value)}
                      placeholder="Custom subject..."
                      className="min-w-0 flex-1 rounded-xl border border-[#93B4F5] px-2 py-1.5 text-xs"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        const val = newSubjectInput.trim();
                        if (!val) return;
                        setCustomSubjects((prev) => [...prev, val]);
                        void onUpdateFolder(activeFolder.id, { subject: val });
                        setNewSubjectInput('');
                        setAddingSubject(false);
                      }}
                      className="rounded-xl bg-[#1D5CE5] px-2.5 py-1 text-[11px] font-extrabold text-white cursor-pointer"
                    >
                      Add
                    </button>
                  </div>
                ) : (
                  <select
                    value={activeFolder.subject}
                    disabled={isSampleMode}
                    onChange={(e) => !isSampleMode && void onUpdateFolder(activeFolder.id, { subject: e.target.value })}
                    className="w-full rounded-xl border border-[#D4DFEF] bg-white px-2.5 py-1.5 font-semibold text-[#0B1942]"
                  >
                    {allSubjects.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                )}
              </div>
            </div>

            <div className="grid grid-cols-12 items-center gap-2">
              <label className="col-span-4 font-bold text-[#0B1942]">
                Language <span className="text-rose-500">*</span>
              </label>
              <select
                value={activeFolder.language}
                disabled={isSampleMode}
                onChange={(e) => !isSampleMode && void onUpdateFolder(activeFolder.id, { language: e.target.value })}
                className="col-span-8 rounded-xl border border-[#D4DFEF] bg-white px-2.5 py-1.5 font-semibold text-[#0B1942]"
              >
                {BANK_LANGUAGES.map((lang) => (
                  <option key={lang} value={lang}>
                    {lang}
                  </option>
                ))}
              </select>
            </div>

            {/* Visibility (Private / Public) */}
            <div className="grid grid-cols-12 items-center gap-2 pt-0.5">
              <label className="col-span-4 font-bold text-[#0B1942]">Visibility</label>
              <div className="col-span-8 flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    if (isSampleMode) {
                      notify('err', 'Create a real test first using "+ Create New Test" above to switch Private / Public.');
                      return;
                    }
                    void onUpdateFolder(activeFolder.id, { visibility: 'private' });
                  }}
                  className={`inline-flex flex-1 items-center justify-center gap-1 rounded-lg border py-1.5 text-[11px] font-extrabold transition cursor-pointer ${
                    activeFolder.visibility === 'private'
                      ? 'border-[#1D5CE5] bg-[#1D5CE5] text-white'
                      : 'border-[#D4DFEF] bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <Lock className="h-3 w-3" /> Private
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (isSampleMode) {
                      notify('err', 'Create a real test first using "+ Create New Test" above to switch Private / Public.');
                      return;
                    }
                    void onUpdateFolder(activeFolder.id, { visibility: 'public' });
                  }}
                  className={`inline-flex flex-1 items-center justify-center gap-1 rounded-lg border py-1.5 text-[11px] font-extrabold transition cursor-pointer ${
                    activeFolder.visibility === 'public'
                      ? 'border-[#1D5CE5] bg-[#1D5CE5] text-white'
                      : 'border-[#D4DFEF] bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <Globe className="h-3 w-3" /> Public
                </button>
              </div>
            </div>

            {/* Test Mode: Single Test vs Group Test */}
            {!isSampleMode && (
              <div className="grid grid-cols-12 items-center gap-2">
                <label className="col-span-4 font-bold text-[#0B1942]">Test Mode</label>
                <div className="col-span-8 grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() => void onUpdateFolder(activeFolder.id, { testMode: 'single' })}
                    className={`rounded-lg py-1 text-[11px] font-extrabold cursor-pointer ${
                      (activeFolder.testMode || 'single') === 'single'
                        ? 'bg-[#0B1942] text-white'
                        : 'border border-[#D4DFEF] bg-white text-slate-600'
                    }`}
                  >
                    Single Test
                  </button>
                  <button
                    type="button"
                    onClick={() => void onUpdateFolder(activeFolder.id, { testMode: 'group' })}
                    className={`rounded-lg py-1 text-[11px] font-extrabold cursor-pointer ${
                      activeFolder.testMode === 'group'
                        ? 'bg-[#6D28D9] text-white'
                        : 'border border-[#D4DFEF] bg-white text-slate-600'
                    }`}
                  >
                    Group Test
                  </button>
                </div>
              </div>
            )}

            {/* Duration & Scheduled Launch Time */}
            {!isSampleMode && (
              <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50/70 p-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-bold text-[#0B1942]">Duration (min):</span>
                  <input
                    type="number"
                    min="1"
                    max="360"
                    key={`dur-${activeFolder.id}-${activeFolder.durationMinutes ?? 30}`}
                    defaultValue={activeFolder.durationMinutes ?? 30}
                    onBlur={(e) =>
                      void onUpdateFolder(activeFolder.id, {
                        durationMinutes: Math.max(1, Math.min(360, Number(e.target.value) || 30)),
                      })
                    }
                    className="w-20 rounded-lg border border-[#C7DAFA] bg-white px-2 py-1 text-xs font-black"
                  />
                </div>
                <div className="space-y-1">
                  <span className="block text-[10px] font-bold text-[#0B1942]">
                    Launch Time (locked before start):
                  </span>
                  <input
                    type="datetime-local"
                    key={`launch-${activeFolder.id}-${activeFolder.launchAt ?? ''}`}
                    defaultValue={
                      activeFolder.launchAt
                        ? new Date(new Date(activeFolder.launchAt).getTime() - new Date().getTimezoneOffset() * 60000)
                            .toISOString()
                            .slice(0, 16)
                        : ''
                    }
                    onBlur={(e) =>
                      void onUpdateFolder(activeFolder.id, {
                        launchAt: e.target.value ? new Date(e.target.value).toISOString() : null,
                      })
                    }
                    className="w-full rounded-lg border border-[#C7DAFA] bg-white px-2 py-1 text-[11px] font-semibold"
                  />
                </div>
              </div>
            )}

            {/* Per-Test Pricing (Both Private & Public — auto-erased if imported into a Mart Folder) */}
            {!isSampleMode && (
              <div className="rounded-xl border border-[#C7DAFA] bg-[#EEF5FF] p-2.5 space-y-2">
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() => void onUpdateFolder(activeFolder.id, { isFree: true, priceInr: 0 })}
                    className={`rounded-lg py-1 text-[11px] font-extrabold cursor-pointer ${
                      activeFolder.isFree ? 'bg-[#1D5CE5] text-white' : 'bg-white text-slate-600 border border-[#D4DFEF]'
                    }`}
                  >
                    Free Test
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      void onUpdateFolder(activeFolder.id, {
                        isFree: false,
                        priceInr: Math.max(10, Math.round(activeFolder.pricePaise / 100) || 10),
                      })
                    }
                    className={`rounded-lg py-1 text-[11px] font-extrabold cursor-pointer ${
                      !activeFolder.isFree ? 'bg-[#16A34A] text-white' : 'bg-white text-slate-600 border border-[#D4DFEF]'
                    }`}
                  >
                    Paid Test (₹)
                  </button>
                </div>
                {!activeFolder.isFree && (
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-bold text-[#0B1942]">Per-Test Cost (₹):</span>
                    <input
                      type="number"
                      min="1"
                      key={`price-${activeFolder.id}-${activeFolder.pricePaise}`}
                      defaultValue={Math.round(activeFolder.pricePaise / 100) || 10}
                      onBlur={(e) =>
                        void onUpdateFolder(activeFolder.id, {
                          isFree: false,
                          priceInr: Math.max(1, Number(e.target.value) || 1),
                        })
                      }
                      className="w-24 rounded-lg border border-[#C7DAFA] bg-white px-2 py-1 text-xs font-black"
                    />
                  </div>
                )}
                <p className="text-[10px] leading-tight text-slate-500">
                  If imported into a Live MCQ Mart Folder, per-test cost auto-erases and folder price applies.
                </p>
              </div>
            )}

            {/* Share Link */}
            <div className="space-y-1 pt-0.5">
              <label className="text-[11px] font-bold text-[#0B1942]">Share Link</label>
              <div className="flex items-center gap-1.5">
                <div className="flex min-w-0 flex-1 items-center gap-1.5 rounded-xl border border-[#D4DFEF] bg-[#F8FAFE] px-2.5 py-1.5">
                  <Link2 className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                  <input
                    readOnly
                    value={shareUrl}
                    className="min-w-0 flex-1 bg-transparent text-[11px] font-mono text-slate-600 focus:outline-none"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => {
                    void navigator.clipboard.writeText(shareUrl);
                    notify('ok', 'Share link copied!');
                  }}
                  className="grid h-8 w-8 shrink-0 place-items-center rounded-xl border border-[#BFD5FA] bg-white text-[#1D5CE5] hover:bg-[#EEF5FF] cursor-pointer"
                >
                  <Copy className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          </div>

          {/* Shuffle Settings Section (Directly below Bank Details inside same card, exact mockup match!) */}
          <div className="space-y-3 border-t border-slate-200 pt-3.5">
            <div className="flex items-center justify-between gap-2">
              <h3 className="flex items-center gap-1.5 text-sm font-black text-[#0B1942]">
                <Shuffle className="h-4 w-4 text-[#1D5CE5]" /> Shuffle Settings
              </h3>
              <button
                type="button"
                disabled={folderQuestions.length === 0}
                onClick={() =>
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
                checked={activeFolder.shuffleQuestions}
                onChange={(next) => !isSampleMode && void onUpdateFolder(activeFolder.id, { shuffleQuestions: next })}
              />
            </div>

            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-[#0B1942]">Shuffle Answer Options</span>
              <ToggleSwitch
                checked={activeFolder.shuffleOptions}
                onChange={(next) => !isSampleMode && void onUpdateFolder(activeFolder.id, { shuffleOptions: next })}
              />
            </div>

            <p className="flex items-center gap-1.5 text-[11px] text-slate-500">
              <Info className="h-3.5 w-3.5 shrink-0 text-[#1D5CE5]" />
              Correct answers stay linked to their options.
            </p>
          </div>
        </div>
      </div>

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
