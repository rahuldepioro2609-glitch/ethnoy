import React, { useMemo, useState } from 'react';
import {
  BookOpen,
  CheckCircle2,
  CheckSquare,
  ChevronDown,
  CloudUpload,
  Copy,
  Download,
  Edit3,
  Eye,
  FileText,
  Folder,
  Globe,
  ImagePlus,
  Info,
  Link2,
  Lock,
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
    }>,
  ) => Promise<void>;
  onDeleteFolder: (folderId: string, folderName: string) => Promise<void>;
  onAddQuestions: (folderId: string, items: ParsedBankQuestion[]) => Promise<void>;
  onDeleteQuestion: (questionId: string) => Promise<void>;
  onOpenConverterImport: (folderId: string) => void;
  onImportPyqFromMarket: (sourceFolderId: string) => Promise<void>;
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
  notify,
}) => {
  const [customSubjects, setCustomSubjects] = useState<string[]>([]);
  const [customChapters, setCustomChapters] = useState<string[]>([]);
  const [addingSubject, setAddingSubject] = useState(false);
  const [newSubjectInput, setNewSubjectInput] = useState('');
  const [addingChapter, setAddingChapter] = useState(false);
  const [newChapterInput, setNewChapterInput] = useState('');

  // New bank / folder modal bar
  const [showNewFolderForm, setShowNewFolderForm] = useState(false);
  const [newFolderName, setNewFolderName] = useState('');
  const [newFolderSubject, setNewFolderSubject] = useState('Mathematics');
  const [newFolderChapter, setNewFolderChapter] = useState('');
  const [newFolderExamLevel, setNewFolderExamLevel] = useState('Class 10');

  // Import toolbar state
  const [importFormat, setImportFormat] = useState<McqImportFormat>('classplus');
  const [showBulkPaste, setShowBulkPaste] = useState(false);
  const [bulkText, setBulkText] = useState('');

  // Center form: Add New Question (with inline Question Image & per-Option A/B/C/D Images)
  const [qText, setQText] = useState('');
  const [qImageUrl, setQImageUrl] = useState('');
  const [qOptions, setQOptions] = useState<string[]>(['', '', '', '']);
  const [qOptionImages, setQOptionImages] = useState<string[]>(['', '', '', '']);
  const [qCorrectIndex, setQCorrectIndex] = useState<number>(0);
  const [qExplanation, setQExplanation] = useState('');
  const [qDifficulty, setQDifficulty] = useState('Medium');
  const [qPoints, setQPoints] = useState('1');
  const [showSinglePreview, setShowSinglePreview] = useState(false);

  // Shuffled Preview Modal
  const [shuffledPreview, setShuffledPreview] = useState<McqBankQuestionItem[] | null>(null);

  const visibleFolders = useMemo(() => {
    if (mode === 'bank') return folders;
    return folders.filter((f) => f.category === mode);
  }, [folders, mode]);

  const activeFolder = useMemo(() => {
    return visibleFolders.find((f) => f.id === selectedFolderId) ?? visibleFolders[0] ?? null;
  }, [visibleFolders, selectedFolderId]);

  const folderQuestions = useMemo(() => {
    if (!activeFolder) return [];
    return questions.filter((q) => q.folderId === activeFolder.id);
  }, [questions, activeFolder]);

  const allSubjects = useMemo(
    () => Array.from(new Set([...COMMON_SUBJECTS, ...customSubjects, ...folders.map((f) => f.subject).filter(Boolean)])),
    [customSubjects, folders],
  );

  const chaptersForActiveSubject = useMemo(() => {
    const subj = activeFolder?.subject ?? newFolderSubject;
    const base = COMMON_CHAPTERS[subj] ?? ['Percentage', 'Algebra', 'Geometry', 'Full Syllabus'];
    return Array.from(new Set([...base, ...customChapters]));
  }, [activeFolder?.subject, newFolderSubject, customChapters]);

  const usedStorageMb = useMemo(() => {
    let bytes = 0;
    for (const q of questions) {
      bytes += (q.questionImageUrl?.length ?? 0) * 0.75;
      for (const img of q.optionImages ?? []) bytes += (img?.length ?? 0) * 0.75;
    }
    return Math.round((bytes / (1024 * 1024)) * 100) / 100;
  }, [questions]);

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
      notify('err', 'Create or select a folder first.');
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
    if (!file || !activeFolder) return;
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
    if (!activeFolder) return;
    const parsed = parseMcqsByFormat(bulkText, importFormat);
    if (parsed.length === 0) {
      notify('err', 'Could not parse MCQs. Check format or download sample template.');
      return;
    }
    await onAddQuestions(activeFolder.id, parsed);
    setBulkText('');
    setShowBulkPaste(false);
  };

  const shareUrl = activeFolder
    ? `${window.location.origin}/mcq-studio?bank=${encodeURIComponent(activeFolder.shareSlug || activeFolder.id)}`
    : '';

  const cardAccentColors = [
    { bg: 'bg-[#1D5CE5]', light: 'bg-[#EBF3FF]', text: 'text-[#1D5CE5]' },
    { bg: 'bg-[#10B981]', light: 'bg-[#ECFDF5]', text: 'text-[#059669]' },
    { bg: 'bg-[#2563EB]', light: 'bg-[#EFF6FF]', text: 'text-[#1D4ED8]' },
  ];

  return (
    <div className="space-y-5">
      {/* ================= PAGE HEADER (Matches Reference Mockup) ================= */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs font-semibold text-slate-500">
            <span className="text-[#1D5CE5]">Creator Studio</span> /{' '}
            <span className="text-slate-700">
              {mode === 'mock_test' ? 'Mock Tests' : mode === 'pyq' ? 'Previous Papers (PYQ)' : 'My MCQ Banks'}
            </span>
          </p>
          <h1 className="mt-0.5 text-2xl font-black tracking-tight text-[#0B1942] sm:text-[26px]">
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
          <div className="mt-1.5 flex items-center gap-1">
            <span className="h-1 w-24 rounded-full bg-gradient-to-r from-[#10B981] to-[#1D5CE5]" />
          </div>
        </div>

        <button
          type="button"
          onClick={() => setShowNewFolderForm((v) => !v)}
          className="inline-flex items-center gap-1.5 rounded-xl bg-[#1D5CE5] px-4 py-2.5 text-xs font-extrabold text-white shadow-sm hover:bg-[#174BC2] cursor-pointer"
        >
          <Plus className="h-4 w-4" />
          {mode === 'mock_test' ? 'New Mock Test' : mode === 'pyq' ? 'New PYQ Bank' : 'New MCQ Bank'}
        </button>
      </div>

      {/* Quick Create Bank / Folder Form */}
      {showNewFolderForm && (
        <div className="grid grid-cols-1 gap-3 rounded-2xl border border-[#BFD5FA] bg-[#EEF5FF] p-4 shadow-xs sm:grid-cols-2 lg:grid-cols-5">
          <input
            value={newFolderName}
            onChange={(e) => setNewFolderName(e.target.value)}
            placeholder={mode === 'pyq' ? 'e.g., CTET 2025 Paper 1' : 'Bank Title (e.g., Mathematics — Class 10)'}
            className="rounded-xl border border-[#C7DAFA] bg-white px-3 py-2 text-xs font-semibold"
          />
          <select
            value={newFolderSubject}
            onChange={(e) => setNewFolderSubject(e.target.value)}
            className="rounded-xl border border-[#C7DAFA] bg-white px-3 py-2 text-xs font-semibold"
          >
            {allSubjects.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
          <input
            value={newFolderChapter}
            onChange={(e) => setNewFolderChapter(e.target.value)}
            placeholder="Chapter Name (optional)"
            className="rounded-xl border border-[#C7DAFA] bg-white px-3 py-2 text-xs"
          />
          <select
            value={newFolderExamLevel}
            onChange={(e) => setNewFolderExamLevel(e.target.value)}
            className="rounded-xl border border-[#C7DAFA] bg-white px-3 py-2 text-xs font-semibold"
          >
            {EXAM_LEVELS.map((lvl) => (
              <option key={lvl} value={lvl}>
                {lvl}
              </option>
            ))}
          </select>
          <button
            type="button"
            disabled={busy}
            onClick={async () => {
              if (!newFolderName.trim()) {
                notify('err', 'Enter a bank or folder title.');
                return;
              }
              await onCreateFolder({
                name: newFolderName.trim(),
                subject: newFolderSubject || 'Common / All Subjects',
                chapterName: newFolderChapter.trim(),
                examLevel: newFolderExamLevel,
                language: 'English',
                visibility: mode === 'mock_test' ? 'public' : 'private',
                isFree: true,
                priceInr: 0,
                category: mode,
                shuffleQuestions: true,
                shuffleOptions: true,
                allowPyqPurchase: mode === 'pyq',
              });
              setNewFolderName('');
              setNewFolderChapter('');
              setShowNewFolderForm(false);
            }}
            className="rounded-xl bg-[#1D5CE5] px-4 py-2 text-xs font-extrabold text-white hover:bg-[#174BC2] disabled:opacity-60 cursor-pointer"
          >
            {busy ? 'Creating...' : 'Create Bank'}
          </button>
        </div>
      )}

      {/* ================= TOP 3 BANK CARDS STRIP (Matches Reference Mockup) ================= */}
      {visibleFolders.length > 0 && (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          {visibleFolders.slice(0, 6).map((f, idx) => {
            const isSelected = activeFolder?.id === f.id;
            const accent = cardAccentColors[idx % cardAccentColors.length];
            return (
              <div
                key={f.id}
                onClick={() => onSelectFolder(f.id)}
                className={`rounded-2xl border bg-white p-4 transition cursor-pointer ${
                  isSelected
                    ? 'border-2 border-[#1D5CE5] bg-gradient-to-br from-white to-[#F2F7FF] shadow-[0_6px_20px_rgba(29,92,229,0.12)]'
                    : 'border-[#DCE6F5] shadow-[0_2px_10px_rgba(15,35,95,0.04)] hover:border-[#93B4F5]'
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className={`grid h-12 w-12 shrink-0 place-items-center rounded-xl ${accent.light} ${accent.text}`}>
                      <BookOpen className="h-6 w-6" />
                    </div>
                    <div className="min-w-0">
                      <h3 className="truncate text-[15px] font-black text-[#0B1942]">{f.name}</h3>
                      <p className="mt-0.5 truncate text-xs font-medium text-slate-500">
                        {f.subject} <span className="mx-1 text-slate-300">|</span> {f.questionCount} Questions
                      </p>
                    </div>
                  </div>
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
                </div>

                <div className="mt-4 flex items-center justify-between gap-2">
                  <span
                    className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-bold ${
                      f.isPublished
                        ? 'bg-[#DCFCE7] text-[#15803D]'
                        : 'bg-slate-100 text-slate-600'
                    }`}
                  >
                    {f.isPublished ? <CheckCircle2 className="h-3.5 w-3.5" /> : <span className="h-2 w-2 rounded-full bg-slate-400" />}
                    {f.isPublished ? 'Published' : 'Draft'}
                  </span>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onSelectFolder(f.id);
                      }}
                      className="inline-flex items-center gap-1 rounded-lg border border-[#DCE6F5] bg-white px-2.5 py-1 text-[11px] font-bold text-[#1D5CE5] hover:bg-[#EEF5FF] cursor-pointer"
                    >
                      <Edit3 className="h-3 w-3" /> Edit
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onOpenConverterImport(f.id);
                      }}
                      className="inline-flex items-center gap-1 rounded-lg border border-[#DCE6F5] bg-white px-2.5 py-1 text-[11px] font-bold text-slate-700 hover:bg-slate-50 cursor-pointer"
                    >
                      <Eye className="h-3 w-3" /> Preview
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* PYQ Marketplace (Shown in Previous Papers mode) */}
      {mode === 'pyq' && (
        <div className="rounded-2xl border border-amber-200 bg-amber-50/60 p-4 space-y-3">
          <div>
            <h2 className="flex items-center gap-1.5 text-sm font-black text-amber-950">
              <ShoppingCart className="h-4 w-4 text-amber-600" /> PYQ Marketplace — Purchase &amp; Import from Other Academies
            </h2>
            <p className="text-xs text-amber-900/80">
              Select verified PYQ sets (CTET, SSC, State Exams) and import them straight into your bank.
            </p>
          </div>
          {pyqMarketplace.length === 0 ? (
            <p className="text-xs text-amber-900/70">
              No public PYQ sets from other academies yet. Publish your own PYQ folder with &ldquo;List in PYQ Marketplace&rdquo; enabled!
            </p>
          ) : (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {pyqMarketplace.map((item) => (
                <div key={item.id} className="flex flex-col justify-between rounded-xl border border-amber-200 bg-white p-3.5">
                  <div>
                    <p className="text-xs font-black text-[#0B1942]">{item.name}</p>
                    <p className="text-[11px] text-slate-500">
                      {item.subject} · {item.examLevel} · {item.questionCount} Qs
                    </p>
                    <p className="mt-0.5 text-[10px] text-slate-400">By {item.academyName}</p>
                  </div>
                  <div className="mt-2.5 flex items-center justify-between border-t border-slate-100 pt-2">
                    <span className="text-xs font-black text-emerald-700">
                      {item.pricePaise > 0 ? `₹${Math.round(item.pricePaise) / 100}` : 'FREE'}
                    </span>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void onImportPyqFromMarket(item.id)}
                      className="rounded-lg bg-[#1D5CE5] px-3 py-1 text-[11px] font-extrabold text-white hover:bg-[#174BC2] cursor-pointer"
                    >
                      {item.pricePaise > 0 ? 'Purchase & Import' : 'Import PYQ'}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ================= MAIN TOOLBAR + 3-COLUMN WORKSPACE (Matches Reference Mockup) ================= */}
      {activeFolder ? (
        <>
          {/* White Action Toolbar Strip */}
          <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-2xl border border-[#DCE6F5] bg-white px-4 py-3 shadow-[0_2px_10px_rgba(15,35,95,0.04)]">
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-2 pr-2">
                <BookOpen className="h-5 w-5 text-[#1D5CE5]" />
                <select
                  value={activeFolder.id}
                  onChange={(e) => onSelectFolder(e.target.value)}
                  className="bg-transparent text-sm font-black text-[#0B1942] focus:outline-none cursor-pointer"
                >
                  {visibleFolders.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-[#DCE6F5] bg-[#F8FAFE] p-1">
                <span className="px-2 text-[11px] font-bold text-[#1D5CE5]">Import by Format</span>
                <select
                  value={importFormat}
                  onChange={(e) => setImportFormat(e.target.value as McqImportFormat)}
                  className="rounded-lg border border-[#DCE6F5] bg-white px-2.5 py-1.5 text-xs font-bold text-[#0B1942]"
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
                  className="inline-flex items-center gap-1 rounded-lg border border-[#BFD5FA] bg-white px-2.5 py-1.5 text-xs font-bold text-[#1D5CE5] hover:bg-[#EEF5FF] cursor-pointer"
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
                <Plus className="h-3.5 w-3.5" /> Bulk Add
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
                onClick={() => void onUpdateFolder(activeFolder.id, { isPublished: !activeFolder.isPublished })}
                className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-extrabold text-white shadow-xs cursor-pointer ${
                  activeFolder.isPublished ? 'bg-slate-700 hover:bg-slate-800' : 'bg-[#16A34A] hover:bg-[#15803D]'
                }`}
              >
                <CloudUpload className="h-3.5 w-3.5" />
                {activeFolder.isPublished ? 'Published (MCQ Mart)' : 'Publish Bank'}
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
                className="rounded-xl bg-[#1D5CE5] px-4 py-2 text-xs font-extrabold text-white hover:bg-[#174BC2] cursor-pointer"
              >
                {busy ? 'Importing...' : 'Import Pasted MCQs'}
              </button>
            </div>
          )}

          {/* 3-Column Grid (3 / 5 / 4) */}
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
            {/* LEFT COLUMN (3 cols): Chapters & Folders Tree */}
            <div className="flex flex-col justify-between space-y-4 rounded-2xl border border-[#DCE6F5] bg-white p-4 shadow-[0_2px_10px_rgba(15,35,95,0.04)] lg:col-span-3">
              <div className="space-y-3">
                <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
                  <h3 className="flex items-center gap-1.5 text-sm font-black text-[#0B1942]">
                    <Folder className="h-4 w-4 text-[#1D5CE5]" /> Chapters
                  </h3>
                  <button
                    type="button"
                    onClick={() => setShowNewFolderForm(true)}
                    className="inline-flex items-center gap-1 rounded-lg border border-[#BFD5FA] bg-white px-2.5 py-1 text-[11px] font-bold text-[#1D5CE5] hover:bg-[#EEF5FF] cursor-pointer"
                  >
                    <Plus className="h-3 w-3" /> Folder
                  </button>
                </div>

                {/* Collapsible Parent Header */}
                <div className="space-y-1">
                  <div className="flex items-center gap-1.5 px-1.5 py-1 text-xs font-black text-[#0B1942]">
                    <ChevronDown className="h-3.5 w-3.5 text-slate-400" />
                    <BookOpen className="h-3.5 w-3.5 text-[#1D5CE5]" />
                    <span className="truncate">{activeFolder.subject || 'All Subjects'}</span>
                  </div>

                  <div className="ml-3 space-y-1 border-l border-slate-200 pl-2.5 max-h-[380px] overflow-y-auto">
                    {visibleFolders.map((f) => {
                      const selected = f.id === activeFolder.id;
                      return (
                        <button
                          key={f.id}
                          type="button"
                          onClick={() => onSelectFolder(f.id)}
                          className={`flex w-full items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-left text-xs transition cursor-pointer ${
                            selected
                              ? 'bg-[#EBF3FF] font-extrabold text-[#1D5CE5]'
                              : 'font-semibold text-slate-700 hover:bg-slate-50'
                          }`}
                        >
                          <span className="flex items-center gap-1.5 truncate">
                            <FileText className={`h-3.5 w-3.5 shrink-0 ${selected ? 'text-[#1D5CE5]' : 'text-slate-400'}`} />
                            <span className="truncate">{f.chapterName || f.name}</span>
                          </span>
                          <span className={`shrink-0 text-[11px] font-bold ${selected ? 'text-[#1D5CE5]' : 'text-slate-400'}`}>
                            ({f.questionCount})
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Storage Quota Bar */}
              <div className="rounded-xl border border-[#DCE6F5] bg-[#F8FAFE] p-3 space-y-1.5">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="font-black text-[#0B1942]">Free Storage</span>
                  <span className="font-bold text-[#1D5CE5]">{usedStorageMb} / 10 MB</span>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-200">
                  <div
                    className="h-full rounded-full bg-[#1D5CE5]"
                    style={{ width: `${Math.min(100, Math.round((usedStorageMb / 10) * 100))}%` }}
                  />
                </div>
                <p className="text-[10px] text-slate-500">Upgrade to 50 MB / 200 MB anytime.</p>
              </div>
            </div>

            {/* CENTER COLUMN (5 cols): Add New Question (Exact Horizontal Label/Input Layout from Mockup!) */}
            <div className="space-y-4 lg:col-span-5">
              <div className="space-y-3.5 rounded-2xl border border-[#DCE6F5] bg-white p-5 shadow-[0_2px_10px_rgba(15,35,95,0.04)]">
                <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
                  <h3 className="flex items-center gap-1.5 text-sm font-black text-[#0B1942]">
                    <Edit3 className="h-4 w-4 text-[#1D5CE5]" /> Add New Question
                  </h3>
                  <button
                    type="button"
                    onClick={() => onOpenConverterImport(activeFolder.id)}
                    className="inline-flex items-center gap-1 rounded-lg bg-[#ECFDF5] px-2.5 py-1 text-[11px] font-extrabold text-[#15803D] hover:bg-[#DCFCE7] cursor-pointer"
                  >
                    <CheckSquare className="h-3 w-3" /> Use in Live Studio
                  </button>
                </div>

                {/* Question Row (with inline Add Image button!) */}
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
                        title="Add image to Question (Reasoning/Diagram)"
                        className="inline-flex shrink-0 items-center gap-1 rounded-xl border border-[#BFD5FA] bg-[#EEF5FF] px-2.5 py-2 text-[11px] font-extrabold text-[#1D5CE5] hover:bg-[#DCEBFF] cursor-pointer"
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
                        <img src={qImageUrl} alt="Question" className="max-h-24 rounded-xl border border-[#D4DFEF]" />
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

                {/* Options Row (with inline Add Image per Option A/B/C/D!) */}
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
                            className="inline-flex shrink-0 items-center gap-1 border-l border-[#E2EAF5] bg-[#F8FAFE] px-2 py-1.5 text-[10px] font-bold text-[#1D5CE5] hover:bg-[#EEF5FF] cursor-pointer"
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

                {/* Correct Answer Radio Row (shows live option text just like mockup!) */}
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
                          {letter}.{qOptions[idx] ? ` ${qOptions[idx]}` : ''}
                        </span>
                      </label>
                    ))}
                  </div>
                </div>

                {/* Explanation Row */}
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-12 sm:items-start">
                  <label className="pt-2 text-xs font-bold text-[#0B1942] sm:col-span-3">Explanation</label>
                  <textarea
                    rows={2}
                    value={qExplanation}
                    onChange={(e) => setQExplanation(e.target.value)}
                    placeholder="15% of 200 = (15 ÷ 100) × 200 = 30."
                    className="rounded-xl border border-[#D4DFEF] bg-white px-3 py-2 text-xs text-[#0B1942] focus:border-[#1D5CE5] focus:outline-none sm:col-span-9"
                  />
                </div>

                {/* Difficulty & Points Row */}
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

                {/* Bottom Action Buttons (Preview + Save Question — exact mockup match!) */}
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

              {/* Saved Questions List */}
              <div className="space-y-2.5 rounded-2xl border border-[#DCE6F5] bg-white p-4 shadow-[0_2px_10px_rgba(15,35,95,0.04)]">
                <h3 className="text-xs font-black text-[#0B1942]">
                  Saved Questions in &ldquo;{activeFolder.name}&rdquo; ({folderQuestions.length})
                </h3>
                {folderQuestions.length === 0 ? (
                  <p className="py-4 text-center text-xs text-slate-500">
                    No questions saved yet. Add one above or import using Classplus / V3-V4 / CSV format.
                  </p>
                ) : (
                  <div className="max-h-[320px] space-y-2 overflow-y-auto pr-1">
                    {folderQuestions.map((q, idx) => (
                      <div key={q.id} className="rounded-xl border border-[#E2EAF5] bg-[#F8FAFE] p-3">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="text-xs font-black text-[#0B1942]">
                              <span className="mr-1 text-[#1D5CE5]">Q{idx + 1}.</span>
                              {q.questionText}
                            </p>
                            {q.questionImageUrl && (
                              <img src={q.questionImageUrl} alt="Q" className="mt-1.5 max-h-20 rounded-lg border border-slate-200" />
                            )}
                          </div>
                          <button
                            type="button"
                            onClick={() => void onDeleteQuestion(q.id)}
                            className="shrink-0 rounded p-1 text-rose-500 hover:bg-rose-50 cursor-pointer"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                        <div className="mt-2 grid grid-cols-2 gap-1.5">
                          {q.options.map((opt, oIdx) => (
                            <div
                              key={oIdx}
                              className={`rounded-lg px-2 py-1 text-[11px] font-semibold ${
                                oIdx === q.correctIndex
                                  ? 'border border-emerald-300 bg-emerald-50 text-emerald-900'
                                  : 'border border-slate-200 bg-white text-slate-700'
                              }`}
                            >
                              <strong>{LETTERS[oIdx]}.</strong> {opt}
                              {q.optionImages?.[oIdx] && (
                                <img src={q.optionImages[oIdx]} alt={`Opt ${LETTERS[oIdx]}`} className="mt-1 max-h-10 rounded" />
                              )}
                            </div>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* RIGHT COLUMN (4 cols): Bank Details Card + Shuffle Settings Card (Exact Mockup Match!) */}
            <div className="space-y-4 lg:col-span-4">
              {/* Card 1: Bank details */}
              <div className="space-y-3 rounded-2xl border border-[#DCE6F5] bg-white p-4 shadow-[0_2px_10px_rgba(15,35,95,0.04)]">
                <h3 className="flex items-center gap-1.5 border-b border-slate-100 pb-2 text-sm font-black text-[#0B1942]">
                  <Info className="h-4 w-4 text-[#1D5CE5]" /> Bank details
                </h3>

                <div className="space-y-2.5 text-xs">
                  {/* Academy */}
                  <div className="grid grid-cols-12 items-center gap-2">
                    <label className="col-span-4 font-bold text-[#0B1942]">Academy</label>
                    <input
                      readOnly
                      value={academyName || 'My Coaching Academy'}
                      className="col-span-8 rounded-xl border border-[#D4DFEF] bg-[#F8FAFE] px-2.5 py-1.5 font-semibold text-slate-700"
                    />
                  </div>

                  {/* Bank Title */}
                  <div className="grid grid-cols-12 items-center gap-2">
                    <label className="col-span-4 font-bold text-[#0B1942]">
                      Bank Title <span className="text-rose-500">*</span>
                    </label>
                    <input
                      key={`name-${activeFolder.id}`}
                      defaultValue={activeFolder.name}
                      onBlur={(e) => {
                        const val = e.target.value.trim();
                        if (val && val !== activeFolder.name) void onUpdateFolder(activeFolder.id, { name: val });
                      }}
                      className="col-span-8 rounded-xl border border-[#D4DFEF] bg-white px-2.5 py-1.5 font-semibold text-[#0B1942]"
                    />
                  </div>

                  {/* Exam / Class */}
                  <div className="grid grid-cols-12 items-center gap-2">
                    <label className="col-span-4 font-bold text-[#0B1942]">
                      Exam / Class <span className="text-rose-500">*</span>
                    </label>
                    <select
                      value={activeFolder.examLevel}
                      onChange={(e) => void onUpdateFolder(activeFolder.id, { examLevel: e.target.value })}
                      className="col-span-8 rounded-xl border border-[#D4DFEF] bg-white px-2.5 py-1.5 font-semibold text-[#0B1942]"
                    >
                      {EXAM_LEVELS.map((lvl) => (
                        <option key={lvl} value={lvl}>
                          {lvl}
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Subject (Optional + Add Custom Subject) */}
                  <div className="grid grid-cols-12 items-center gap-2">
                    <div className="col-span-4">
                      <label className="font-bold text-[#0B1942]">Subject</label>
                      <button
                        type="button"
                        onClick={() => setAddingSubject((v) => !v)}
                        className="block text-[10px] font-extrabold text-[#1D5CE5] cursor-pointer"
                      >
                        + Add
                      </button>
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
                            Save
                          </button>
                        </div>
                      ) : (
                        <select
                          value={activeFolder.subject}
                          onChange={(e) => void onUpdateFolder(activeFolder.id, { subject: e.target.value })}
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

                  {/* Chapter */}
                  <div className="grid grid-cols-12 items-center gap-2">
                    <div className="col-span-4">
                      <label className="font-bold text-[#0B1942]">Chapter</label>
                      <button
                        type="button"
                        onClick={() => setAddingChapter((v) => !v)}
                        className="block text-[10px] font-extrabold text-[#1D5CE5] cursor-pointer"
                      >
                        + Add
                      </button>
                    </div>
                    <div className="col-span-8">
                      {addingChapter ? (
                        <div className="flex gap-1">
                          <input
                            value={newChapterInput}
                            onChange={(e) => setNewChapterInput(e.target.value)}
                            placeholder="Custom chapter..."
                            className="min-w-0 flex-1 rounded-xl border border-[#93B4F5] px-2 py-1.5 text-xs"
                          />
                          <button
                            type="button"
                            onClick={() => {
                              const val = newChapterInput.trim();
                              if (!val) return;
                              setCustomChapters((prev) => [...prev, val]);
                              void onUpdateFolder(activeFolder.id, { chapterName: val });
                              setNewChapterInput('');
                              setAddingChapter(false);
                            }}
                            className="rounded-xl bg-[#1D5CE5] px-2.5 py-1 text-[11px] font-extrabold text-white cursor-pointer"
                          >
                            Save
                          </button>
                        </div>
                      ) : (
                        <select
                          value={activeFolder.chapterName}
                          onChange={(e) => void onUpdateFolder(activeFolder.id, { chapterName: e.target.value })}
                          className="w-full rounded-xl border border-[#D4DFEF] bg-white px-2.5 py-1.5 font-semibold text-[#0B1942]"
                        >
                          <option value="">All Chapters / Mixed</option>
                          {chaptersForActiveSubject.map((ch) => (
                            <option key={ch} value={ch}>
                              {ch}
                            </option>
                          ))}
                        </select>
                      )}
                    </div>
                  </div>

                  {/* Language */}
                  <div className="grid grid-cols-12 items-center gap-2">
                    <label className="col-span-4 font-bold text-[#0B1942]">
                      Language <span className="text-rose-500">*</span>
                    </label>
                    <select
                      value={activeFolder.language}
                      onChange={(e) => void onUpdateFolder(activeFolder.id, { language: e.target.value })}
                      className="col-span-8 rounded-xl border border-[#D4DFEF] bg-white px-2.5 py-1.5 font-semibold text-[#0B1942]"
                    >
                      {BANK_LANGUAGES.map((lang) => (
                        <option key={lang} value={lang}>
                          {lang}
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Visibility Radio (Exact Mockup Match!) */}
                  <div className="grid grid-cols-12 items-center gap-2 pt-1">
                    <label className="col-span-4 font-bold text-[#0B1942]">Visibility</label>
                    <div className="col-span-8 flex items-center gap-4">
                      <label className="inline-flex items-center gap-1.5 font-bold text-[#0B1942] cursor-pointer">
                        <input
                          type="radio"
                          name={`vis-${activeFolder.id}`}
                          checked={activeFolder.visibility === 'private'}
                          onChange={() => void onUpdateFolder(activeFolder.id, { visibility: 'private' })}
                          className="accent-[#1D5CE5]"
                        />
                        <Lock className="h-3.5 w-3.5 text-slate-600" /> Private
                      </label>
                      <label className="inline-flex items-center gap-1.5 font-bold text-[#0B1942] cursor-pointer">
                        <input
                          type="radio"
                          name={`vis-${activeFolder.id}`}
                          checked={activeFolder.visibility === 'public'}
                          onChange={() => void onUpdateFolder(activeFolder.id, { visibility: 'public', isFree: true, priceInr: 0 })}
                          className="accent-[#1D5CE5]"
                        />
                        <Globe className="h-3.5 w-3.5 text-[#1D5CE5]" /> Public
                      </label>
                    </div>
                  </div>

                  {/* Private Free / Paid Option */}
                  {activeFolder.visibility === 'private' ? (
                    <div className="rounded-xl border border-[#C7DAFA] bg-[#EEF5FF] p-2.5 space-y-2">
                      <div className="grid grid-cols-2 gap-1.5">
                        <button
                          type="button"
                          onClick={() => void onUpdateFolder(activeFolder.id, { isFree: true, priceInr: 0 })}
                          className={`rounded-lg py-1 text-[11px] font-extrabold cursor-pointer ${
                            activeFolder.isFree ? 'bg-[#1D5CE5] text-white' : 'bg-white text-slate-600 border border-[#D4DFEF]'
                          }`}
                        >
                          Free (WhatsApp)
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
                          <span className="text-[11px] font-bold text-[#0B1942]">Student Fee (₹):</span>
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
                            className="w-24 rounded-lg border border-[#C7DAFA] bg-white px-2 py-1 text-xs font-black text-[#0B1942]"
                          />
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="rounded-xl border border-emerald-200 bg-[#ECFDF5] px-3 py-2 text-[11px] text-emerald-900">
                      <strong>Public MCQ Mart:</strong> Included in ₹100 = 500 Tests Pass.
                    </div>
                  )}

                  {/* Share Link (Exact Mockup Match!) */}
                  <div className="space-y-1 pt-1">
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
                          notify('ok', 'Test link copied! Share on WhatsApp for Email-OTP verified attempts.');
                        }}
                        className="grid h-8 w-8 shrink-0 place-items-center rounded-xl border border-[#BFD5FA] bg-white text-[#1D5CE5] hover:bg-[#EEF5FF] cursor-pointer"
                        title="Copy Share Link"
                      >
                        <Copy className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              </div>

              {/* Card 2: Shuffle Settings (Exact Mockup Match with Blue Toggle Switches!) */}
              <div className="space-y-3 rounded-2xl border border-[#DCE6F5] bg-white p-4 shadow-[0_2px_10px_rgba(15,35,95,0.04)]">
                <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-2">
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
                    onChange={(next) => void onUpdateFolder(activeFolder.id, { shuffleQuestions: next })}
                  />
                </div>

                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-[#0B1942]">Shuffle Answer Options</span>
                  <ToggleSwitch
                    checked={activeFolder.shuffleOptions}
                    onChange={(next) => void onUpdateFolder(activeFolder.id, { shuffleOptions: next })}
                  />
                </div>

                <p className="flex items-center gap-1.5 border-t border-slate-100 pt-2 text-[11px] text-slate-500">
                  <Info className="h-3.5 w-3.5 shrink-0 text-[#1D5CE5]" />
                  Correct answers stay linked to their options.
                </p>
              </div>
            </div>
          </div>
        </>
      ) : (
        <div className="rounded-3xl border border-dashed border-[#BFD5FA] bg-white p-10 text-center space-y-3">
          <Folder className="mx-auto h-10 w-10 text-[#93B4F5]" />
          <p className="text-sm font-black text-[#0B1942]">Create Your First MCQ Bank</p>
          <p className="text-xs text-slate-500">
            Click &ldquo;+ New MCQ Bank&rdquo; above to start adding chapters, questions with diagram images, and Classplus / V3-V4 imports.
          </p>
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
