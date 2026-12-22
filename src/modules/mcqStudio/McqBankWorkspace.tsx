import React, { useMemo, useState } from 'react';
import {
  BookOpen,
  CheckCircle2,
  CheckSquare,
  Copy,
  Download,
  Eye,
  FileUp,
  Folder,
  FolderPlus,
  Globe,
  ImagePlus,
  Lock,
  Plus,
  Shuffle,
  ShoppingCart,
  Sparkles,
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
  // Custom subjects / chapters added by teacher
  const [customSubjects, setCustomSubjects] = useState<string[]>([]);
  const [customChapters, setCustomChapters] = useState<string[]>([]);
  const [addingSubject, setAddingSubject] = useState(false);
  const [newSubjectInput, setNewSubjectInput] = useState('');
  const [addingChapter, setAddingChapter] = useState(false);
  const [newChapterInput, setNewChapterInput] = useState('');

  // New folder quick modal
  const [showNewFolderForm, setShowNewFolderForm] = useState(false);
  const [newFolderName, setNewFolderName] = useState('');
  const [newFolderSubject, setNewFolderSubject] = useState('Common / All Subjects');
  const [newFolderChapter, setNewFolderChapter] = useState('');
  const [newFolderExamLevel, setNewFolderExamLevel] = useState('Class 10');

  // Import format toolbar
  const [importFormat, setImportFormat] = useState<McqImportFormat>('classplus');
  const [showBulkPaste, setShowBulkPaste] = useState(false);
  const [bulkText, setBulkText] = useState('');

  // Single question editor (with inline Question Image & per-Option A/B/C/D Images)
  const [qText, setQText] = useState('');
  const [qImageUrl, setQImageUrl] = useState('');
  const [qOptions, setQOptions] = useState<string[]>(['', '', '', '']);
  const [qOptionImages, setQOptionImages] = useState<string[]>(['', '', '', '']);
  const [qCorrectIndex, setQCorrectIndex] = useState<number>(0);
  const [qExplanation, setQExplanation] = useState('');
  const [qDifficulty, setQDifficulty] = useState('Medium');
  const [qPoints, setQPoints] = useState('1');

  // Shuffle Preview modal
  const [shuffledPreview, setShuffledPreview] = useState<McqBankQuestionItem[] | null>(null);

  const visibleFolders = useMemo(() => {
    if (mode === 'bank') return folders;
    return folders.filter((f) => f.category === mode);
  }, [folders, mode]);

  const activeFolder = useMemo(() => {
    return (
      visibleFolders.find((f) => f.id === selectedFolderId) ??
      visibleFolders[0] ??
      null
    );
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
    const base = COMMON_CHAPTERS[subj] ?? ['Chapter 1', 'Chapter 2', 'Chapter 3', 'Full Syllabus'];
    return Array.from(new Set([...base, ...customChapters]));
  }, [activeFolder?.subject, newFolderSubject, customChapters]);

  // Estimate storage used (in MB) across all bank images (free starter tier = 10 MB)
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
      notify('err', 'Enter question text or attach a question image.');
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
        notify('err', `No valid MCQs found for ${importFormat.toUpperCase()} format. Download the sample template to verify columns.`);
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

  const headingTitle =
    mode === 'mock_test'
      ? 'Free Mock Tests (Drive Student Traffic)'
      : mode === 'pyq'
        ? 'Previous Year Papers (PYQ Bank & Marketplace)'
        : 'Create Your Question Bank';

  const shareUrl = activeFolder
    ? `${window.location.origin}/mcq-studio?bank=${encodeURIComponent(activeFolder.shareSlug || activeFolder.id)}`
    : '';

  return (
    <div className="space-y-5">
      {/* Header Row */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-[11px] font-bold text-slate-500">
            Creator Studio /{' '}
            <span className="text-[#231059]">
              {mode === 'mock_test' ? 'Mock Tests' : mode === 'pyq' ? 'Previous Papers (PYQ)' : 'My MCQ Banks'}
            </span>
          </p>
          <h1 className="text-xl font-black text-[#0B1942]">{headingTitle}</h1>
        </div>
        <button
          type="button"
          onClick={() => setShowNewFolderForm((v) => !v)}
          className="inline-flex items-center gap-1.5 rounded-xl bg-[#2563EB] px-4 py-2 text-xs font-extrabold text-white shadow-xs hover:bg-[#1D4ED8] cursor-pointer"
        >
          <Plus className="h-4 w-4" />
          {mode === 'mock_test' ? 'New Free Mock Test' : mode === 'pyq' ? 'New PYQ Paper' : 'New MCQ Bank / Folder'}
        </button>
      </div>

      {/* Quick Create Folder / Bank Form */}
      {showNewFolderForm && (
        <div className="grid grid-cols-1 gap-3 rounded-2xl border border-blue-200 bg-blue-50/60 p-4 sm:grid-cols-2 lg:grid-cols-5">
          <input
            value={newFolderName}
            onChange={(e) => setNewFolderName(e.target.value)}
            placeholder={mode === 'pyq' ? 'e.g., CTET 2025 Paper 1' : 'Folder / Bank Title (e.g., Class 10 Maths)'}
            className="rounded-xl border border-blue-200 bg-white px-3 py-2 text-xs font-semibold"
          />
          <select
            value={newFolderSubject}
            onChange={(e) => setNewFolderSubject(e.target.value)}
            className="rounded-xl border border-blue-200 bg-white px-3 py-2 text-xs font-semibold"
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
            placeholder="Chapter / Topic (optional)"
            className="rounded-xl border border-blue-200 bg-white px-3 py-2 text-xs"
          />
          <select
            value={newFolderExamLevel}
            onChange={(e) => setNewFolderExamLevel(e.target.value)}
            className="rounded-xl border border-blue-200 bg-white px-3 py-2 text-xs font-semibold"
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
                notify('err', 'Enter a folder or test bank title.');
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
            className="rounded-xl bg-[#0B1942] px-4 py-2 text-xs font-extrabold text-white hover:bg-slate-800 disabled:opacity-60 cursor-pointer"
          >
            {busy ? 'Creating...' : 'Create Folder'}
          </button>
        </div>
      )}

      {/* Top Bank Cards Strip (Matches Mockup) */}
      {visibleFolders.length > 0 && (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
          {visibleFolders.slice(0, 6).map((f) => {
            const isSelected = activeFolder?.id === f.id;
            return (
              <div
                key={f.id}
                onClick={() => onSelectFolder(f.id)}
                className={`rounded-2xl border p-4 transition cursor-pointer ${
                  isSelected
                    ? 'border-[#2563EB] bg-blue-50/40 shadow-sm ring-1 ring-blue-200'
                    : 'border-slate-200 bg-white hover:border-blue-300'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-blue-100 text-[#2563EB]">
                      <BookOpen className="h-5 w-5" />
                    </div>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-black text-[#0B1942]">{f.name}</p>
                      <p className="truncate text-[11px] text-slate-500">
                        {f.subject} · {f.questionCount} Questions
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      void onDeleteFolder(f.id, f.name);
                    }}
                    className="rounded-lg p-1 text-rose-500 hover:bg-rose-50 cursor-pointer"
                    title="Delete folder"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
                <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                  <span
                    className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-black ${
                      f.isPublished ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-100 text-slate-600'
                    }`}
                  >
                    {f.isPublished ? <CheckCircle2 className="h-3 w-3" /> : null}
                    {f.isPublished ? 'Published (MCQ Mart)' : 'Draft'}
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onOpenConverterImport(f.id);
                      }}
                      className="rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[10px] font-extrabold text-emerald-800 cursor-pointer"
                    >
                      Use in Studio
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* PYQ Marketplace Strip (Only in Previous Papers mode) */}
      {mode === 'pyq' && (
        <div className="rounded-2xl border border-amber-200 bg-amber-50/50 p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="flex items-center gap-1.5 text-sm font-black text-amber-950">
                <ShoppingCart className="h-4 w-4 text-amber-600" /> PYQ Marketplace — Import Verified Papers from Other Academies
              </h2>
              <p className="text-[11px] text-amber-900/80">
                Save time: browse published PYQ sets (CTET, SSC, State Exams) and import them straight into your Question Bank.
              </p>
            </div>
          </div>
          {pyqMarketplace.length === 0 ? (
            <p className="text-xs text-amber-900/70">
              No public PYQ sets published by other academies yet. Publish your own PYQ folder below with &ldquo;Allow PYQ Purchase&rdquo; to list it here!
            </p>
          ) : (
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
              {pyqMarketplace.map((item) => (
                <div key={item.id} className="rounded-xl border border-amber-200 bg-white p-3 flex flex-col justify-between gap-2">
                  <div>
                    <p className="text-xs font-black text-[#0B1942]">{item.name}</p>
                    <p className="text-[11px] text-slate-500">
                      {item.subject} · {item.examLevel} · {item.questionCount} Qs
                    </p>
                    <p className="text-[10px] text-slate-400 mt-0.5">Created by {item.academyName}</p>
                  </div>
                  <div className="flex items-center justify-between pt-2 border-t border-slate-100">
                    <span className="text-xs font-black text-emerald-700">
                      {item.pricePaise > 0 ? `₹${Math.round(item.pricePaise) / 100}` : 'FREE'}
                    </span>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void onImportPyqFromMarket(item.id)}
                      className="rounded-lg bg-[#0B1942] px-3 py-1 text-[11px] font-extrabold text-white hover:bg-slate-800 cursor-pointer"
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

      {/* Action Toolbar (Import by Format + Download Template + Export PDF + Publish to MCQ Mart) */}
      {activeFolder ? (
        <>
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-200 bg-white p-3 shadow-xs">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 text-sm font-black text-[#0B1942]">
                <BookOpen className="h-4 w-4 text-[#2563EB]" />
                {activeFolder.name}
              </span>
              <select
                value={importFormat}
                onChange={(e) => setImportFormat(e.target.value as McqImportFormat)}
                className="rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-bold text-[#0B1942]"
              >
                {IMPORT_FORMAT_META.map((fmt) => (
                  <option key={fmt.id} value={fmt.id}>
                    Import: {fmt.label}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => downloadSampleTemplate(importFormat)}
                className="inline-flex items-center gap-1 rounded-xl border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-extrabold text-[#1D4ED8] hover:bg-blue-100 cursor-pointer"
              >
                <Download className="h-3.5 w-3.5" /> Download Template
              </button>
              <label className="inline-flex items-center gap-1 rounded-xl bg-[#2563EB] px-3 py-1.5 text-xs font-extrabold text-white hover:bg-[#1D4ED8] cursor-pointer">
                <Upload className="h-3.5 w-3.5" /> Import File
                <input type="file" accept=".csv,.txt,text/plain" onChange={handleFileImport} className="hidden" />
              </label>
              <button
                type="button"
                onClick={() => setShowBulkPaste((v) => !v)}
                className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                <FileUp className="h-3.5 w-3.5" /> Bulk Paste
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => exportQuestionBankPdf(activeFolder, folderQuestions, academyName)}
                className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-extrabold text-[#0B1942] hover:bg-slate-50 cursor-pointer"
              >
                <Download className="h-3.5 w-3.5" /> Export PDF
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => void onUpdateFolder(activeFolder.id, { isPublished: !activeFolder.isPublished })}
                className={`inline-flex items-center gap-1 rounded-xl px-3.5 py-1.5 text-xs font-extrabold text-white cursor-pointer ${
                  activeFolder.isPublished ? 'bg-slate-700 hover:bg-slate-800' : 'bg-emerald-600 hover:bg-emerald-700'
                }`}
              >
                <Sparkles className="h-3.5 w-3.5" />
                {activeFolder.isPublished ? 'Published in MCQ Mart ✓' : 'Publish to MCQ Mart'}
              </button>
            </div>
          </div>

          {showBulkPaste && (
            <div className="rounded-2xl border-2 border-dashed border-blue-200 bg-blue-50/40 p-4 space-y-2">
              <p className="text-xs font-extrabold text-[#0B1942]">
                Paste MCQs ({IMPORT_FORMAT_META.find((m) => m.id === importFormat)?.hint})
              </p>
              <textarea
                rows={4}
                value={bulkText}
                onChange={(e) => setBulkText(e.target.value)}
                placeholder="Paste rows here..."
                className="w-full rounded-xl border border-blue-200 bg-white p-2.5 text-xs"
              />
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleBulkPasteImport()}
                className="rounded-xl bg-[#0B1942] px-4 py-2 text-xs font-extrabold text-white cursor-pointer"
              >
                {busy ? 'Importing...' : 'Import Pasted MCQs'}
              </button>
            </div>
          )}

          {/* 3-Column Workspace (Matches Attached Mockup!) */}
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
            {/* LEFT COLUMN (3 cols): Chapters & Folders Tree */}
            <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 lg:col-span-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="flex items-center gap-1.5 text-xs font-black text-[#0B1942]">
                  <Folder className="h-4 w-4 text-[#2563EB]" /> Folders &amp; Chapters
                </h3>
                <button
                  type="button"
                  onClick={() => setShowNewFolderForm(true)}
                  className="inline-flex items-center gap-1 rounded-lg border border-blue-200 bg-blue-50 px-2 py-1 text-[10px] font-extrabold text-[#1D4ED8] cursor-pointer"
                >
                  <FolderPlus className="h-3 w-3" /> + Folder
                </button>
              </div>

              <div className="space-y-1.5 max-h-[420px] overflow-y-auto pr-1">
                {visibleFolders.map((f) => {
                  const selected = f.id === activeFolder.id;
                  return (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => onSelectFolder(f.id)}
                      className={`flex w-full items-center justify-between gap-2 rounded-xl px-3 py-2 text-left text-xs transition cursor-pointer ${
                        selected
                          ? 'bg-blue-50 font-black text-[#1D4ED8] border border-blue-200'
                          : 'bg-slate-50 font-semibold text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      <div className="min-w-0">
                        <p className="truncate">{f.name}</p>
                        <p className="truncate text-[10px] font-normal text-slate-500">
                          {f.subject}
                          {f.chapterName ? ` · ${f.chapterName}` : ''}
                        </p>
                      </div>
                      <span className="shrink-0 rounded-full bg-white px-2 py-0.5 text-[10px] font-black text-slate-600 border border-slate-200">
                        {f.questionCount}
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* Storage Quota Bar (Free 10 MB starter tier) */}
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-1.5">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="font-black text-[#0B1942]">Free Bank Storage</span>
                  <span className="font-bold text-slate-600">{usedStorageMb} / 10 MB</span>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-200">
                  <div
                    className="h-full rounded-full bg-[#2563EB]"
                    style={{ width: `${Math.min(100, Math.round((usedStorageMb / 10) * 100))}%` }}
                  />
                </div>
                <p className="text-[10px] text-slate-500">10 MB free included for diagram images. Upgrade anytime to 50 MB / 200 MB.</p>
              </div>
            </div>

            {/* CENTER COLUMN (5 cols): Add New Question (with inline Question & Option Images!) + Saved Questions */}
            <div className="space-y-4 lg:col-span-5">
              <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4">
                <h3 className="text-sm font-black text-[#0B1942]">Add New Question</h3>

                {/* Question Text + Inline Add Image button */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label className="text-[11px] font-bold text-slate-700">Question *</label>
                    <label className="inline-flex items-center gap-1 rounded-lg border border-blue-200 bg-blue-50 px-2 py-1 text-[10px] font-extrabold text-[#1D4ED8] cursor-pointer hover:bg-blue-100">
                      <ImagePlus className="h-3 w-3" /> Add Image
                      <input
                        type="file"
                        accept="image/*"
                        onChange={(e) => void handleUploadImage(e.target.files?.[0], 'question')}
                        className="hidden"
                      />
                    </label>
                  </div>
                  <textarea
                    rows={2}
                    value={qText}
                    onChange={(e) => setQText(e.target.value)}
                    placeholder="Type question (or attach Reasoning / Math diagram image)..."
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
                  />
                  {qImageUrl && (
                    <div className="relative inline-block">
                      <img src={qImageUrl} alt="Question diagram" className="max-h-28 rounded-xl border border-slate-200" />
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

                {/* Options A, B, C, D — each with inline Add Image button! */}
                <div className="space-y-2">
                  <label className="text-[11px] font-bold text-slate-700">Options * (Text or Image per Option)</label>
                  {qOptions.map((opt, idx) => (
                    <div key={idx} className="space-y-1">
                      <div className="flex items-center gap-1.5">
                        <span className="grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-slate-100 text-xs font-black text-[#0B1942]">
                          {LETTERS[idx]}
                        </span>
                        <input
                          value={opt}
                          onChange={(e) => setQOptions((prev) => prev.map((v, i) => (i === idx ? e.target.value : v)))}
                          placeholder={`Option ${LETTERS[idx]}`}
                          className="flex-1 rounded-xl border border-slate-200 px-2.5 py-1.5 text-xs"
                        />
                        <label
                          title={`Add image to Option ${LETTERS[idx]}`}
                          className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2 py-1.5 text-[10px] font-bold text-slate-700 hover:border-blue-300 cursor-pointer"
                        >
                          <ImagePlus className="h-3.5 w-3.5 text-[#2563EB]" />
                          <input
                            type="file"
                            accept="image/*"
                            onChange={(e) => void handleUploadImage(e.target.files?.[0], idx)}
                            className="hidden"
                          />
                        </label>
                      </div>
                      {qOptionImages[idx] && (
                        <div className="relative ml-8 inline-block">
                          <img src={qOptionImages[idx]} alt={`Option ${LETTERS[idx]}`} className="max-h-16 rounded-lg border border-slate-200" />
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

                {/* Correct Answer Radio */}
                <div className="flex flex-wrap items-center gap-3">
                  <span className="text-[11px] font-bold text-slate-700">Correct Answer *</span>
                  {LETTERS.map((letter, idx) => (
                    <label key={letter} className="inline-flex items-center gap-1 text-xs font-bold text-slate-700 cursor-pointer">
                      <input
                        type="radio"
                        name="qb-correct-option"
                        checked={qCorrectIndex === idx}
                        onChange={() => setQCorrectIndex(idx)}
                        className="accent-[#2563EB]"
                      />
                      {letter}
                    </label>
                  ))}
                </div>

                {/* Explanation + Difficulty + Points */}
                <textarea
                  rows={2}
                  value={qExplanation}
                  onChange={(e) => setQExplanation(e.target.value)}
                  placeholder="Explanation / Solution (shown privately to teacher & after test)"
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
                />

                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <select
                      value={qDifficulty}
                      onChange={(e) => setQDifficulty(e.target.value)}
                      className="rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-bold"
                    >
                      <option value="Easy">Easy</option>
                      <option value="Medium">Medium</option>
                      <option value="Hard">Hard</option>
                    </select>
                    <select
                      value={qPoints}
                      onChange={(e) => setQPoints(e.target.value)}
                      className="rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-bold"
                    >
                      <option value="1">1 Mark</option>
                      <option value="2">2 Marks</option>
                      <option value="4">4 Marks</option>
                    </select>
                  </div>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleSaveSingleQuestion()}
                    className="rounded-xl bg-[#2563EB] px-4 py-2 text-xs font-extrabold text-white hover:bg-[#1D4ED8] disabled:opacity-60 cursor-pointer"
                  >
                    {busy ? 'Saving...' : 'Save Question'}
                  </button>
                </div>
              </div>

              {/* Saved Questions List */}
              <div className="space-y-2.5 rounded-2xl border border-slate-200 bg-white p-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-black text-[#0B1942]">
                    Saved Questions in &ldquo;{activeFolder.name}&rdquo; ({folderQuestions.length})
                  </h3>
                  <button
                    type="button"
                    onClick={() => onOpenConverterImport(activeFolder.id)}
                    className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1 text-[10px] font-extrabold text-white cursor-pointer"
                  >
                    <CheckSquare className="h-3 w-3" /> Import into Live Class
                  </button>
                </div>

                {folderQuestions.length === 0 ? (
                  <p className="py-5 text-center text-xs text-slate-500">
                    No questions saved yet. Add a question above or import via Classplus / V3-V4 / CSV file.
                  </p>
                ) : (
                  <div className="max-h-[380px] space-y-2 overflow-y-auto pr-1">
                    {folderQuestions.map((q, idx) => (
                      <div key={q.id} className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="text-xs font-black text-[#0B1942]">
                              <span className="mr-1 text-[#2563EB]">Q{idx + 1}.</span>
                              {q.questionText}
                            </p>
                            {q.questionImageUrl && (
                              <img src={q.questionImageUrl} alt="Q" className="mt-1.5 max-h-24 rounded-lg border border-slate-200" />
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
                        <div className="mt-2 grid grid-cols-1 gap-1 sm:grid-cols-2">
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
                                <img src={q.optionImages[oIdx]} alt={`Opt ${LETTERS[oIdx]}`} className="mt-1 max-h-12 rounded" />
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

            {/* RIGHT COLUMN (4 cols): Bank Details + Visibility (Private Free/Paid vs Public) + Shuffle Settings */}
            <div className="space-y-4 lg:col-span-4">
              <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4">
                <h3 className="text-sm font-black text-[#0B1942]">Bank Details</h3>

                <div className="space-y-2 text-xs">
                  <div>
                    <label className="text-[11px] font-bold text-slate-500">Academy</label>
                    <input
                      value={academyName || 'My Coaching Academy'}
                      readOnly
                      className="mt-0.5 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 font-bold text-slate-700"
                    />
                  </div>

                  <div>
                    <label className="text-[11px] font-bold text-slate-500">Bank / Test Title</label>
                    <input
                      key={`name-${activeFolder.id}`}
                      defaultValue={activeFolder.name}
                      onBlur={(e) => {
                        const val = e.target.value.trim();
                        if (val && val !== activeFolder.name) void onUpdateFolder(activeFolder.id, { name: val });
                      }}
                      className="mt-0.5 w-full rounded-xl border border-slate-200 px-3 py-1.5 font-semibold"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="text-[11px] font-bold text-slate-500">Exam / Class</label>
                      <select
                        value={activeFolder.examLevel}
                        onChange={(e) => void onUpdateFolder(activeFolder.id, { examLevel: e.target.value })}
                        className="mt-0.5 w-full rounded-xl border border-slate-200 bg-white px-2 py-1.5 text-xs font-semibold"
                      >
                        {EXAM_LEVELS.map((lvl) => (
                          <option key={lvl} value={lvl}>
                            {lvl}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="text-[11px] font-bold text-slate-500">Language</label>
                      <select
                        value={activeFolder.language}
                        onChange={(e) => void onUpdateFolder(activeFolder.id, { language: e.target.value })}
                        className="mt-0.5 w-full rounded-xl border border-slate-200 bg-white px-2 py-1.5 text-xs font-semibold"
                      >
                        {BANK_LANGUAGES.map((lang) => (
                          <option key={lang} value={lang}>
                            {lang}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  {/* Subject (Optional — supports Common / All Subjects + Add Custom Subject) */}
                  <div>
                    <div className="flex items-center justify-between">
                      <label className="text-[11px] font-bold text-slate-500">Subject (Optional)</label>
                      <button
                        type="button"
                        onClick={() => setAddingSubject((v) => !v)}
                        className="text-[10px] font-extrabold text-[#2563EB] cursor-pointer"
                      >
                        + Add Subject
                      </button>
                    </div>
                    {addingSubject ? (
                      <div className="mt-1 flex gap-1.5">
                        <input
                          value={newSubjectInput}
                          onChange={(e) => setNewSubjectInput(e.target.value)}
                          placeholder="Custom subject name..."
                          className="flex-1 rounded-xl border border-blue-200 px-2.5 py-1.5 text-xs"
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
                          className="rounded-xl bg-[#2563EB] px-3 py-1.5 text-[11px] font-extrabold text-white cursor-pointer"
                        >
                          Add
                        </button>
                      </div>
                    ) : (
                      <select
                        value={activeFolder.subject}
                        onChange={(e) => void onUpdateFolder(activeFolder.id, { subject: e.target.value })}
                        className="mt-0.5 w-full rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold"
                      >
                        {allSubjects.map((s) => (
                          <option key={s} value={s}>
                            {s}
                          </option>
                        ))}
                      </select>
                    )}
                  </div>

                  {/* Chapter (with + Add Custom Chapter) */}
                  <div>
                    <div className="flex items-center justify-between">
                      <label className="text-[11px] font-bold text-slate-500">Chapter / Topic</label>
                      <button
                        type="button"
                        onClick={() => setAddingChapter((v) => !v)}
                        className="text-[10px] font-extrabold text-[#2563EB] cursor-pointer"
                      >
                        + Add Chapter
                      </button>
                    </div>
                    {addingChapter ? (
                      <div className="mt-1 flex gap-1.5">
                        <input
                          value={newChapterInput}
                          onChange={(e) => setNewChapterInput(e.target.value)}
                          placeholder="Custom chapter name..."
                          className="flex-1 rounded-xl border border-blue-200 px-2.5 py-1.5 text-xs"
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
                          className="rounded-xl bg-[#2563EB] px-3 py-1.5 text-[11px] font-extrabold text-white cursor-pointer"
                        >
                          Add
                        </button>
                      </div>
                    ) : (
                      <select
                        value={activeFolder.chapterName}
                        onChange={(e) => void onUpdateFolder(activeFolder.id, { chapterName: e.target.value })}
                        className="mt-0.5 w-full rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold"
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

                  {/* Category */}
                  <div>
                    <label className="text-[11px] font-bold text-slate-500">Paper Type</label>
                    <select
                      value={activeFolder.category}
                      onChange={(e) => void onUpdateFolder(activeFolder.id, { category: e.target.value as McqBankCategory })}
                      className="mt-0.5 w-full rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold"
                    >
                      <option value="bank">Question Bank / Class Test</option>
                      <option value="mock_test">Free Mock Test (Traffic Booster)</option>
                      <option value="pyq">Previous Year Paper (PYQ)</option>
                    </select>
                  </div>

                  {/* Visibility: Private vs Public */}
                  <div className="pt-1">
                    <label className="text-[11px] font-bold text-slate-500">Visibility</label>
                    <div className="mt-1 grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => void onUpdateFolder(activeFolder.id, { visibility: 'private' })}
                        className={`flex items-center justify-center gap-1.5 rounded-xl border py-2 text-xs font-extrabold cursor-pointer ${
                          activeFolder.visibility === 'private'
                            ? 'border-[#2563EB] bg-blue-50 text-[#1D4ED8]'
                            : 'border-slate-200 text-slate-600'
                        }`}
                      >
                        <Lock className="h-3.5 w-3.5" /> Private Link
                      </button>
                      <button
                        type="button"
                        onClick={() => void onUpdateFolder(activeFolder.id, { visibility: 'public', isFree: true, priceInr: 0 })}
                        className={`flex items-center justify-center gap-1.5 rounded-xl border py-2 text-xs font-extrabold cursor-pointer ${
                          activeFolder.visibility === 'public'
                            ? 'border-emerald-500 bg-emerald-50 text-emerald-800'
                            : 'border-slate-200 text-slate-600'
                        }`}
                      >
                        <Globe className="h-3.5 w-3.5" /> Public (Mart)
                      </button>
                    </div>
                  </div>

                  {/* Private Mode: Free vs Paid toggle + Private Share Link */}
                  {activeFolder.visibility === 'private' ? (
                    <div className="space-y-2 rounded-xl border border-blue-200 bg-blue-50/50 p-3">
                      <p className="text-[11px] font-black text-[#1D4ED8]">Private WhatsApp / School Batch Test</p>
                      <div className="grid grid-cols-2 gap-1.5">
                        <button
                          type="button"
                          onClick={() => void onUpdateFolder(activeFolder.id, { isFree: true, priceInr: 0 })}
                          className={`rounded-lg py-1.5 text-[11px] font-extrabold cursor-pointer ${
                            activeFolder.isFree ? 'bg-[#0B1942] text-white' : 'bg-white text-slate-600 border border-slate-200'
                          }`}
                        >
                          Free Test
                        </button>
                        <button
                          type="button"
                          onClick={() => void onUpdateFolder(activeFolder.id, { isFree: false, priceInr: Math.max(10, Math.round(activeFolder.pricePaise / 100) || 10) })}
                          className={`rounded-lg py-1.5 text-[11px] font-extrabold cursor-pointer ${
                            !activeFolder.isFree ? 'bg-emerald-600 text-white' : 'bg-white text-slate-600 border border-slate-200'
                          }`}
                        >
                          Paid Test (₹)
                        </button>
                      </div>
                      {!activeFolder.isFree && (
                        <div className="flex items-center gap-2">
                          <span className="text-[11px] font-bold text-slate-600">Test Fee (₹):</span>
                          <input
                            type="number"
                            min="1"
                            key={`price-${activeFolder.id}-${activeFolder.pricePaise}`}
                            defaultValue={Math.round(activeFolder.pricePaise / 100) || 10}
                            onBlur={(e) => void onUpdateFolder(activeFolder.id, { isFree: false, priceInr: Math.max(1, Number(e.target.value) || 1) })}
                            className="w-24 rounded-lg border border-blue-200 bg-white px-2 py-1 text-xs font-black"
                          />
                        </div>
                      )}
                      <div className="flex items-center gap-1.5 pt-1">
                        <input
                          readOnly
                          value={shareUrl}
                          className="min-w-0 flex-1 rounded-lg border border-blue-200 bg-white px-2 py-1 text-[10px] font-mono text-slate-600"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            void navigator.clipboard.writeText(shareUrl);
                            notify('ok', 'Private test link copied! Share on WhatsApp for Email-OTP verified attempts.');
                          }}
                          className="shrink-0 rounded-lg bg-[#2563EB] p-1.5 text-white cursor-pointer"
                          title="Copy Private Test Link"
                        >
                          <Copy className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3 text-[11px] text-emerald-900">
                      <p className="font-black">Public MCQ Mart Listing</p>
                      <p className="mt-0.5 text-emerald-800/80">
                        Visible on your Channel &amp; MCQ Mart (students unlock via Mart Pass, e.g. ₹100 for 500 tests).
                      </p>
                    </div>
                  )}

                  {activeFolder.category === 'pyq' && (
                    <label className="flex items-center justify-between rounded-xl border border-amber-200 bg-amber-50/60 px-3 py-2 text-[11px] font-bold text-amber-950 cursor-pointer">
                      <span>List in PYQ Marketplace (Other Academies can import)</span>
                      <input
                        type="checkbox"
                        checked={activeFolder.allowPyqPurchase}
                        onChange={(e) => void onUpdateFolder(activeFolder.id, { allowPyqPurchase: e.target.checked })}
                        className="h-4 w-4 accent-amber-600"
                      />
                    </label>
                  )}
                </div>
              </div>

              {/* Shuffle Settings Card (Matches Mockup!) */}
              <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="flex items-center gap-1.5 text-xs font-black text-[#0B1942]">
                    <Shuffle className="h-4 w-4 text-[#2563EB]" /> Shuffle Settings
                  </h3>
                  <button
                    type="button"
                    disabled={folderQuestions.length === 0}
                    onClick={() =>
                      setShuffledPreview(
                        shuffleBankQuestions(folderQuestions, activeFolder.shuffleQuestions, activeFolder.shuffleOptions),
                      )
                    }
                    className="inline-flex items-center gap-1 rounded-lg border border-blue-200 bg-blue-50 px-2.5 py-1 text-[10px] font-extrabold text-[#1D4ED8] disabled:opacity-50 cursor-pointer"
                  >
                    <Eye className="h-3 w-3" /> Preview Shuffled
                  </button>
                </div>

                <label className="flex items-center justify-between text-xs font-bold text-slate-700 cursor-pointer">
                  <span>Shuffle Questions (Anti-Cheating)</span>
                  <input
                    type="checkbox"
                    checked={activeFolder.shuffleQuestions}
                    onChange={(e) => void onUpdateFolder(activeFolder.id, { shuffleQuestions: e.target.checked })}
                    className="h-4 w-4 accent-[#2563EB]"
                  />
                </label>

                <label className="flex items-center justify-between text-xs font-bold text-slate-700 cursor-pointer">
                  <span>Shuffle Answer Options (A/B/C/D)</span>
                  <input
                    type="checkbox"
                    checked={activeFolder.shuffleOptions}
                    onChange={(e) => void onUpdateFolder(activeFolder.id, { shuffleOptions: e.target.checked })}
                    className="h-4 w-4 accent-[#2563EB]"
                  />
                </label>

                <p className="text-[10px] text-slate-500">
                  Correct answers stay linked to their options automatically so every student gets a unique paper order.
                </p>
              </div>
            </div>
          </div>
        </>
      ) : (
        <div className="rounded-3xl border border-dashed border-slate-300 bg-white p-10 text-center space-y-3">
          <Folder className="mx-auto h-10 w-10 text-slate-300" />
          <p className="text-sm font-black text-[#0B1942]">No Folders in This Section Yet</p>
          <p className="text-xs text-slate-500">
            Click &ldquo;+ New MCQ Bank / Folder&rdquo; above to organize your MCQs by Subject, Chapter, Exam Level, and Language.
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
              <div key={`${q.id}-${idx}`} className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs">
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
