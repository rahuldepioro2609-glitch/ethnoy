import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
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
  Search,
  Upload,
  Users,
  X,
} from 'lucide-react';
import type {
  McqBankCategory,
  McqBankQuestionItem,
  McqBankVisibility,
  McqDistributionMode,
  McqMartFolderItem,
  McqMartBankItem,
  McqQuestionBankFolder,
  McqQuestionReportItem,
} from './types';
import {
  COMMON_SUBJECTS,
  EXAM_LEVELS,
  IMPORT_FORMAT_META,
  composePassageQuestion,
  downloadSampleTemplate,
  exportQuestionBankPdf,
  parseMcqsByFormat,
  parsePassageQuestion,
  readImageFileAsDataUrl,
  shuffleBankQuestions,
  type McqImportFormat,
  type ParsedBankQuestion,
} from './mcqFormats';
import { openOfflineQuestionPaperPdf } from './solutionSheetExport';
import {
  buildPromoCaption,
  downloadPromoCardPng,
  generatePromoCardDataUrl,
  sharePromoOnFacebook,
  sharePromoOnInstagram,
  sharePromoOnWhatsApp,
} from './promoCardGenerator';

const LETTERS = ['A', 'B', 'C', 'D'];
const LANGUAGE_OPTIONS = ['English', 'Hindi', 'Hindi + English'];
const DEFAULT_SECTIONS = ['Section A', 'Section B', 'Section C', 'Section D'];
const PYQ_MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
  'Annual',
];
const PYQ_YEARS = Array.from({ length: 51 }, (_, idx) => String(2000 + idx)); // 2000 to 2050
const DEFAULT_PYQ_CATEGORIES = [
  'CTET Previous Year Paper',
  'SSC GD',
  'SSC CHSL',
  'SSC CGL',
  'UPSC Prelims',
  'Railway NTPC',
  'Banking IBPS',
  'State PCS PYQ',
];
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
  teacherName?: string;
  academyLogoUrl?: string;
  folders: McqQuestionBankFolder[];
  martFolders?: McqMartFolderItem[];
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
    description?: string;
    targetQuestionCount?: number;
    durationMinutes?: number;
    launchAt?: string | null;
    testMode?: 'single' | 'group';
    distributionMode?: McqDistributionMode;
    b2bSharePercent?: number;
    targetMartFolderId?: string | null;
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
      description: string;
      targetQuestionCount: number;
      durationMinutes: number;
      launchAt: string | null;
      testMode: 'single' | 'group';
      distributionMode: McqDistributionMode;
      b2bSharePercent: number;
    }>,
  ) => Promise<void>;
  onDeleteFolder: (folderId: string, folderName: string, silent?: boolean) => Promise<void>;
  onAddQuestions: (folderId: string, items: ParsedBankQuestion[]) => Promise<void>;
  onUpdateQuestion?: (questionId: string, item: ParsedBankQuestion) => Promise<void>;
  onDeleteQuestion: (questionId: string) => Promise<void>;
  onOpenConverterImport: (folderId: string) => void;
  onImportPyqFromMarket: (sourceFolderId: string) => Promise<void>;
  questionReports?: McqQuestionReportItem[];
  onResolveReport?: (reportId: string) => Promise<void>;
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
  teacherName,
  academyLogoUrl,
  folders,
  martFolders = [],
  questions,
  pyqMarketplace,
  selectedFolderId,
  busy,
  onSelectFolder,
  onCreateFolder,
  onUpdateFolder,
  onDeleteFolder,
  onAddQuestions,
  onUpdateQuestion,
  onDeleteQuestion,
  onImportPyqFromMarket,
  questionReports = [],
  onResolveReport,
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

  // Top Create New Test Form (3-checkbox unified bar: Create Test / PYQ / Add Instructions)
  const [showNewFolderForm, setShowNewFolderForm] = useState(() => folders.length === 0);
  const [createKind, setCreateKind] = useState<'test' | 'pyq'>(mode === 'pyq' ? 'pyq' : 'test');
  const [includeInstructions, setIncludeInstructions] = useState(false);
  const [newFolderInstructions, setNewFolderInstructions] = useState('');
  const [localPyqCategories, setLocalPyqCategories] = useState<string[]>(DEFAULT_PYQ_CATEGORIES);
  const [addingPyqCat, setAddingPyqCat] = useState(false);
  const [newPyqCatInput, setNewPyqCatInput] = useState('');
  const [newFolderPyqCategory, setNewFolderPyqCategory] = useState('CTET Previous Year Paper');
  const [pyqMonth, setPyqMonth] = useState('March');
  const [pyqYear, setPyqYear] = useState(() => {
    const y = new Date().getFullYear();
    return String(Math.min(2050, Math.max(2000, y)));
  });
  const [newFolderName, setNewFolderName] = useState('');
  const [newTestTargetMartFolderId, setNewTestTargetMartFolderId] = useState('');
  const [cascadeRootFolderId, setCascadeRootFolderId] = useState('');
  const [cascadeSubFolderId, setCascadeSubFolderId] = useState('');
  const [cascadeChapterFolderId, setCascadeChapterFolderId] = useState('');

  useEffect(() => {
    const ids = new Set(martFolders.map((mf) => mf.id));
    if (cascadeRootFolderId && !ids.has(cascadeRootFolderId)) {
      setCascadeRootFolderId('');
      setCascadeSubFolderId('');
      setCascadeChapterFolderId('');
      setNewTestTargetMartFolderId('');
    } else if (cascadeSubFolderId && !ids.has(cascadeSubFolderId)) {
      setCascadeSubFolderId('');
      setCascadeChapterFolderId('');
      setNewTestTargetMartFolderId(cascadeRootFolderId);
    } else if (cascadeChapterFolderId && !ids.has(cascadeChapterFolderId)) {
      setCascadeChapterFolderId('');
      setNewTestTargetMartFolderId(cascadeSubFolderId || cascadeRootFolderId);
    }
  }, [martFolders, cascadeRootFolderId, cascadeSubFolderId, cascadeChapterFolderId]);
  const [newFolderSubject, setNewFolderSubject] = useState('Mathematics');
  const [newFolderChapter, setNewFolderChapter] = useState('');
  const [addingChapter, setAddingChapter] = useState(false);
  const [newChapterInput, setNewChapterInput] = useState('');
  const [customChaptersBySubject, setCustomChaptersBySubject] = useState<Record<string, string[]>>(() => {
    try {
      const raw = window.localStorage.getItem('mcqcast_subject_chapters_v1');
      if (!raw) return {};
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === 'object' ? (parsed as Record<string, string[]>) : {};
    } catch {
      return {};
    }
  });

  const saveChapterForSubject = (subjectName: string, chapterName: string) => {
    const subjKey = (subjectName || 'General').trim().toLowerCase();
    const cleanCh = chapterName.trim();
    if (!subjKey || !cleanCh) return;
    setCustomChaptersBySubject((prev) => {
      const list = prev[subjKey] ?? [];
      if (list.some((c) => c.toLowerCase() === cleanCh.toLowerCase())) return prev;
      const next = { ...prev, [subjKey]: [...list, cleanCh] };
      try {
        window.localStorage.setItem('mcqcast_subject_chapters_v1', JSON.stringify(next));
      } catch {
        // ignore storage quota errors
      }
      return next;
    });
  };
  const [newFolderExamLevel, setNewFolderExamLevel] = useState('SSC');
  const [newFolderQuestionCount, setNewFolderQuestionCount] = useState('25');
  const [newFolderDuration, setNewFolderDuration] = useState('25');
  const [newFolderLaunchAt, setNewFolderLaunchAt] = useState('');
  const [newFolderPriceInr, setNewFolderPriceInr] = useState('0');
  const [draftLanguage, setDraftLanguage] = useState('English');

  // Auto-generate Test Name for PYQ whenever Category, Month, or Year changes
  useEffect(() => {
    if (createKind !== 'pyq') return;
    const cat = newFolderPyqCategory.trim() || 'Previous Year Paper';
    const period = pyqMonth === 'Annual' ? pyqYear : `${pyqMonth} ${pyqYear}`;
    setNewFolderName(`${period} - ${cat}`);
  }, [createKind, newFolderPyqCategory, pyqMonth, pyqYear]);

  // 4 Exam Sections Bar (Section A-D + inline rename + Add Section; empty sections auto-omitted)
  const [sections, setSections] = useState<string[]>(DEFAULT_SECTIONS);
  const [activeSection, setActiveSection] = useState<string>('Section A');
  const [previewAllSections, setPreviewAllSections] = useState(false);
  const [renamingSectionIdx, setRenamingSectionIdx] = useState<number | null>(null);
  const [renameSectionInput, setRenameSectionInput] = useState('');
  const [addingSection, setAddingSection] = useState(false);
  const [newSectionInput, setNewSectionInput] = useState('');

  // Import from Gallery Modal state (Test-List first: '' means show test list before questions)
  const [showGalleryModal, setShowGalleryModal] = useState(false);
  const [gallerySourceFolderId, setGallerySourceFolderId] = useState<string>('');
  const [gallerySearch, setGallerySearch] = useState('');
  const [gallerySelectedIds, setGallerySelectedIds] = useState<string[]>([]);

  // Import toolbar state
  const [importFormat, setImportFormat] = useState<McqImportFormat>('classplus');

  // Inline Preview Tab below workspace (auto-opens when clicking any created test in left box)
  const [showTestPreviewTab, setShowTestPreviewTab] = useState(true);

  // Final Submit & Publish Modal state + 1:1 Promo Card state
  const [showFinalSubmitModal, setShowFinalSubmitModal] = useState(false);
  const [submitTestMode, setSubmitTestMode] = useState<'single' | 'group'>('single');
  const [submitDistribution, setSubmitDistribution] = useState<McqDistributionMode>('private');
  const [submitPriceInr, setSubmitPriceInr] = useState('0');
  const [submitB2bSharePercent, setSubmitB2bSharePercent] = useState('40');
  const [finalSubmitted, setFinalSubmitted] = useState(false);
  const [submittedFolderSnapshot, setSubmittedFolderSnapshot] = useState<McqQuestionBankFolder | null>(null);
  const [promoTeacherPhotoUrl, setPromoTeacherPhotoUrl] = useState<string>('');
  const [promoCardDataUrl, setPromoCardDataUrl] = useState<string>('');
  const [promoGenerating, setPromoGenerating] = useState(false);

  // Center form: Add / Edit Question
  const [editingQuestionId, setEditingQuestionId] = useState<string | null>(null);
  const [reportModalFolderId, setReportModalFolderId] = useState<string | null>(null);
  const questionEditorRef = useRef<HTMLDivElement | null>(null);
  const [qText, setQText] = useState('');
  const [qHasPassage, setQHasPassage] = useState(false);
  const [qPassageGroupId, setQPassageGroupId] = useState('');
  const [qPassageTitle, setQPassageTitle] = useState('');
  const [qPassageText, setQPassageText] = useState('');
  const [keepPassageForNext, setKeepPassageForNext] = useState(true);
  const [offlineCoverImageUrl, setOfflineCoverImageUrl] = useState('');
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

  // Subject-scoped Auto-Saved Chapters with test count in brackets e.g. Profit & Loss (10)
  const savedChapters = useMemo(() => {
    const subjKey = (newFolderSubject || '').trim().toLowerCase();
    const map = new Map<string, { name: string; count: number }>();
    for (const f of folders) {
      if (subjKey && (f.subject || '').trim().toLowerCase() !== subjKey) continue;
      const ch = (f.chapterName || '').trim();
      if (!ch) continue;
      const key = ch.toLowerCase();
      const existing = map.get(key);
      if (existing) {
        existing.count += 1;
      } else {
        map.set(key, { name: ch, count: 1 });
      }
    }
    for (const ch of customChaptersBySubject[subjKey] ?? []) {
      const clean = ch.trim();
      if (!clean) continue;
      const key = clean.toLowerCase();
      if (!map.has(key)) {
        map.set(key, { name: clean, count: 0 });
      }
    }
    return Array.from(map.values()).sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
  }, [folders, newFolderSubject, customChaptersBySubject]);

  // Reset selected chapter if teacher switches to a different subject
  useEffect(() => {
    if (!newFolderChapter) return;
    const exists = savedChapters.some((c) => c.name.toLowerCase() === newFolderChapter.trim().toLowerCase());
    if (!exists) setNewFolderChapter('');
  }, [newFolderSubject, savedChapters]);

  const reportsByTestId = useMemo(() => {
    const map = new Map<string, McqQuestionReportItem[]>();
    for (const r of questionReports) {
      const arr = map.get(r.testId) ?? [];
      arr.push(r);
      map.set(r.testId, arr);
    }
    return map;
  }, [questionReports]);

  // Auto-remove stale empty placeholder folders literally named "Create Test" on page refresh
  const cleanedPlaceholderRef = useRef<Set<string>>(new Set());
  useEffect(() => {
    const stalePlaceholders = folders.filter(
      (f) =>
        !f.isPublished &&
        (f.questionCount ?? 0) === 0 &&
        /^create\s+test$/i.test((f.name || '').trim()) &&
        !cleanedPlaceholderRef.current.has(f.id),
    );
    if (stalePlaceholders.length === 0) return;
    stalePlaceholders.forEach((f) => {
      cleanedPlaceholderRef.current.add(f.id);
      void onDeleteFolder(f.id, f.name, true);
    });
  }, [folders, onDeleteFolder]);

  const realVisibleFolders = useMemo(() => {
    const base = folders.filter(
      (f) => !(!f.isPublished && (f.questionCount ?? 0) === 0 && /^create\s+test$/i.test((f.name || '').trim())),
    );
    if (mode === 'bank') return base;
    return base.filter((f) => f.category === mode);
  }, [folders, mode]);

  const activeFolder = useMemo<McqQuestionBankFolder | null>(() => {
    if (!selectedFolderId) return null;
    return realVisibleFolders.find((f) => f.id === selectedFolderId) ?? null;
  }, [realVisibleFolders, selectedFolderId]);

  const folderQuestions = useMemo(() => {
    if (!activeFolder) return [];
    return questions.filter((q) => q.folderId === activeFolder.id);
  }, [questions, activeFolder]);

  const existingPassages = useMemo(() => {
    const map = new Map<string, { groupId: string; title: string; text: string; count: number }>();
    for (const q of folderQuestions) {
      const parsed = parsePassageQuestion(q.questionText);
      if (parsed.passageGroupId && parsed.passageText) {
        const existing = map.get(parsed.passageGroupId);
        if (existing) {
          existing.count += 1;
        } else {
          map.set(parsed.passageGroupId, {
            groupId: parsed.passageGroupId,
            title: parsed.passageTitle || 'Comprehension Passage',
            text: parsed.passageText,
            count: 1,
          });
        }
      }
    }
    return Array.from(map.values());
  }, [folderQuestions]);

  const savedSectionKey = useMemo(
    () =>
      Array.from(new Set(folderQuestions.map((q) => (q.sectionName || 'Section A').trim()).filter(Boolean))).join('|'),
    [folderQuestions],
  );

  // Merge default Section A-D with any saved custom section names (also reacts when questions load after refresh)
  useEffect(() => {
    const savedNames = savedSectionKey ? savedSectionKey.split('|').filter(Boolean) : [];
    const merged = Array.from(new Set([...DEFAULT_SECTIONS, ...savedNames]));
    setSections(merged);
    setActiveSection((prev) => (merged.includes(prev) ? prev : merged[0] || 'Section A'));
    setRenamingSectionIdx(null);
  }, [activeFolder?.id, savedSectionKey]);

  const handleCommitSectionRename = async (sIdx: number, oldName: string) => {
    const trimmed = renameSectionInput.trim();
    setRenamingSectionIdx(null);
    if (!trimmed || trimmed === oldName) return;
    setSections((prev) => prev.map((item, i) => (i === sIdx ? trimmed : item)));
    if (activeSection === oldName) setActiveSection(trimmed);
    // Persist rename to any questions already saved under oldName so refresh won't duplicate sections
    if (onUpdateQuestion) {
      const affected = folderQuestions.filter((q) => ((q.sectionName || 'Section A').trim() || 'Section A') === oldName);
      for (const q of affected) {
        await onUpdateQuestion(q.id, {
          questionText: q.questionText,
          questionImageUrl: q.questionImageUrl || '',
          options: q.options,
          optionImages: q.optionImages || [],
          correctIndex: q.correctIndex,
          explanation: q.explanation || '',
          difficulty: q.difficulty || 'Medium',
          points: q.points || 1,
          negativeMarks: q.negativeMarks ?? 0,
          sectionName: trimmed,
        });
      }
    }
  };

  // Non-empty sections (auto-omits empty sections in preview & finalized test summary)
  const nonEmptySections = useMemo(() => {
    const counts = new Map<string, number>();
    for (const q of folderQuestions) {
      const sec = (q.sectionName || 'Section A').trim() || 'Section A';
      counts.set(sec, (counts.get(sec) || 0) + 1);
    }
    return Array.from(counts.entries()).map(([name, count]) => ({ name, count }));
  }, [folderQuestions]);

  const sectionCountMap = useMemo(() => {
    const m = new Map<string, number>();
    for (const q of folderQuestions) {
      const sec = (q.sectionName || 'Section A').trim() || 'Section A';
      m.set(sec, (m.get(sec) || 0) + 1);
    }
    return m;
  }, [folderQuestions]);

  // Gallery Picker: show list of OTHER tests first; show questions ONLY after teacher picks a test
  const galleryOtherFolders = useMemo(
    () => realVisibleFolders.filter((f) => f.id !== activeFolder?.id),
    [realVisibleFolders, activeFolder?.id],
  );
  const gallerySelectedFolder = useMemo(
    () => galleryOtherFolders.find((f) => f.id === gallerySourceFolderId) ?? null,
    [galleryOtherFolders, gallerySourceFolderId],
  );
  const galleryVisibleQuestions = useMemo(() => {
    if (!gallerySourceFolderId) return [];
    const needle = gallerySearch.trim().toLowerCase();
    return questions.filter((q) => {
      if (activeFolder && q.folderId === activeFolder.id) return false;
      if (q.folderId !== gallerySourceFolderId) return false;
      if (needle && !q.questionText.toLowerCase().includes(needle)) return false;
      return true;
    });
  }, [questions, activeFolder, gallerySourceFolderId, gallerySearch]);

  // Auto-synced display values (never stale Math!)
  const syncedCourse = activeFolder ? activeFolder.examLevel : newFolderExamLevel;
  const syncedSubject = activeFolder ? activeFolder.subject : newFolderSubject;
  const syncedChapter = activeFolder ? activeFolder.chapterName : newFolderChapter;
  const syncedLanguage = activeFolder ? activeFolder.language : draftLanguage;

  // Clean Academy-Branded Share Link: https://<domain>/<academy-slug>/<test-code> (ONLY for Private mode)
  const academySlug = useMemo(() => slugifyAcademy(academyHandle, academyName), [academyHandle, academyName]);
  const modalFolder = submittedFolderSnapshot || activeFolder;
  const shareUrl = useMemo(() => {
    if (!modalFolder) return '';
    const rawCode = (modalFolder.shareSlug || modalFolder.id).trim();
    const code = /^t-[a-z0-9-]+$/i.test(rawCode) ? rawCode : `t-${rawCode}`;
    return `${window.location.origin}/${academySlug}/${encodeURIComponent(code)}`;
  }, [modalFolder, academySlug]);
  const academyPageUrl = useMemo(
    () => `${window.location.origin}/mcq-studio/channel/${encodeURIComponent(academySlug)}`,
    [academySlug],
  );

  // Auto-generate 1:1 Social Promo Card whenever Final Submit modal is open or settings/photo change
  useEffect(() => {
    if (!showFinalSubmitModal || !modalFolder) return;
    let cancelled = false;
    const linkForCard = submitDistribution === 'private' ? shareUrl : academyPageUrl;
    const qCount = modalFolder.questionCount || folderQuestions.length || modalFolder.targetQuestionCount || 25;
    const priceVal = Number(submitPriceInr) || 0;
    const badgeText =
      submitDistribution === 'free'
        ? 'FREE TEST'
        : submitDistribution === 'b2b'
          ? `B2B · ${submitB2bSharePercent}% SHARE`
          : priceVal > 0
            ? `₹${priceVal} · ${qCount} MCQs`
            : `${qCount} MCQs · FREE`;
    setPromoGenerating(true);
    void generatePromoCardDataUrl({
      academyName: academyName || 'My Coaching Academy',
      teacherName: teacherName || '',
      subjectOrField: `${modalFolder.examLevel} · ${modalFolder.subject}`,
      title: modalFolder.name,
      subtitle: `${submitTestMode === 'group' ? 'Group Rank Test' : 'Online CBT Mock Test'} · ${modalFolder.durationMinutes || 30} Min`,
      badgeText,
      linkUrl: linkForCard,
      academyLogoUrl,
      teacherPhotoUrl: promoTeacherPhotoUrl,
    }).then((url) => {
      if (!cancelled) {
        setPromoCardDataUrl(url);
        setPromoGenerating(false);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [
    showFinalSubmitModal,
    modalFolder,
    submitDistribution,
    submitPriceInr,
    submitB2bSharePercent,
    submitTestMode,
    shareUrl,
    academyPageUrl,
    academyName,
    teacherName,
    academyLogoUrl,
    promoTeacherPhotoUrl,
    folderQuestions.length,
  ]);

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

  // Clear active question edit mode if user switches to a different test or deletes that question
  useEffect(() => {
    if (!editingQuestionId) return;
    const stillInActiveFolder = folderQuestions.some((q) => q.id === editingQuestionId);
    if (!stillInActiveFolder) {
      setEditingQuestionId(null);
      setQText('');
      setQImageUrl('');
      setQOptions(['', '', '', '']);
      setQOptionImages(['', '', '', '']);
      setQCorrectIndex(0);
      setQExplanation('');
    }
  }, [activeFolder?.id, editingQuestionId, folderQuestions]);

  const startEditQuestion = (q: McqBankQuestionItem) => {
    if (q.folderId && q.folderId !== selectedFolderId) {
      onSelectFolder(q.folderId);
    }
    const parsed = parsePassageQuestion(q.questionText || '');
    setEditingQuestionId(q.id);
    setQText(parsed.questionBody || '');
    setQHasPassage(Boolean(parsed.passageText));
    setQPassageGroupId(parsed.passageGroupId || '');
    setQPassageTitle(parsed.passageTitle || '');
    setQPassageText(parsed.passageText || '');
    setQImageUrl(q.questionImageUrl || '');
    const paddedOpts = [0, 1, 2, 3].map((i) => q.options?.[i] ?? '');
    const paddedImgs = [0, 1, 2, 3].map((i) => q.optionImages?.[i] ?? '');
    setQOptions(paddedOpts);
    setQOptionImages(paddedImgs);
    setQCorrectIndex(Math.min(Math.max(0, q.correctIndex ?? 0), 3));
    setQExplanation(q.explanation || '');
    setQDifficulty(q.difficulty || 'Medium');
    setQMarks(String(q.points ?? 1));
    setQNegativeMarks(String(q.negativeMarks ?? 0));
    if (q.sectionName) setActiveSection(q.sectionName);
    setTimeout(() => {
      questionEditorRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 50);
  };

  const cancelEditQuestion = () => {
    setEditingQuestionId(null);
    setQText('');
    setQHasPassage(false);
    setQPassageGroupId('');
    setQPassageTitle('');
    setQPassageText('');
    setQImageUrl('');
    setQOptions(['', '', '', '']);
    setQOptionImages(['', '', '', '']);
    setQCorrectIndex(0);
    setQExplanation('');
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
    const rawEntries = qOptions
      .map((o, idx) => ({
        text: o.trim() || (qOptionImages[idx] ? `Option ${LETTERS[idx]} (Image)` : ''),
        img: qOptionImages[idx] || '',
        origIdx: idx,
      }))
      .filter((entry) => Boolean(entry.text));
    if (rawEntries.length < 2) {
      notify('err', 'Fill at least 2 options (text or image).');
      return;
    }
    const mappedCorrect = rawEntries.findIndex((e) => e.origIdx === qCorrectIndex);
    const passageActive = qHasPassage && Boolean(qPassageText.trim());
    const groupId = passageActive ? (qPassageGroupId || `p-${Date.now().toString(36)}`) : '';
    const finalQuestionText = passageActive
      ? composePassageQuestion(
          groupId,
          qPassageTitle.trim() || 'Comprehension Passage',
          qPassageText.trim(),
          qText.trim() || 'Image Question',
        )
      : qText.trim() || 'Image Question';
    const payload: ParsedBankQuestion = {
      questionText: finalQuestionText,
      questionImageUrl: qImageUrl,
      options: rawEntries.map((e) => e.text),
      optionImages: rawEntries.map((e) => e.img),
      correctIndex: mappedCorrect >= 0 ? mappedCorrect : 0,
      explanation: qExplanation.trim(),
      difficulty: qDifficulty,
      points: Math.max(1, Number(qMarks) || 1),
      negativeMarks: Math.max(0, Number(qNegativeMarks) || 0),
      sectionName: activeSection || 'Section A',
    };
    const wasEditing = Boolean(editingQuestionId && onUpdateQuestion);
    if (editingQuestionId && onUpdateQuestion) {
      await onUpdateQuestion(editingQuestionId, payload);
      setEditingQuestionId(null);
    } else {
      await onAddQuestions(activeFolder.id, [payload]);
    }
    setQText('');
    setQImageUrl('');
    setQOptions(['', '', '', '']);
    setQOptionImages(['', '', '', '']);
    setQCorrectIndex(0);
    setQExplanation('');
    if (wasEditing || !keepPassageForNext || !passageActive) {
      setQHasPassage(false);
      setQPassageGroupId('');
      setQPassageTitle('');
      setQPassageText('');
    } else {
      setQHasPassage(true);
      setQPassageGroupId(groupId);
    }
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
        parsed.map((item) => ({
          ...item,
          negativeMarks: item.negativeMarks ?? negVal,
          sectionName: activeSection || 'Section A',
        })),
      );
    };
    reader.readAsText(file);
    ev.target.value = '';
  };


  const handleImportFromGallery = async () => {
    if (!activeFolder) {
      setShowNewFolderForm(true);
      notify('err', 'Create a test first before importing from Gallery.');
      return;
    }
    if (gallerySelectedIds.length === 0) {
      notify('err', 'Select at least 1 question to import.');
      return;
    }
    const selectedItems = questions
      .filter((q) => gallerySelectedIds.includes(q.id))
      .map<ParsedBankQuestion>((q) => ({
        questionText: q.questionText,
        questionImageUrl: q.questionImageUrl || '',
        options: q.options,
        optionImages: q.optionImages || [],
        correctIndex: q.correctIndex,
        explanation: q.explanation || '',
        difficulty: q.difficulty || 'Medium',
        points: q.points || 1,
        negativeMarks: q.negativeMarks ?? 0,
        sectionName: activeSection || 'Section A',
      }));
    await onAddQuestions(activeFolder.id, selectedItems);
    notify('ok', `Imported ${selectedItems.length} question(s) into "${activeSection}"!`);
    setGallerySelectedIds([]);
    setShowGalleryModal(false);
  };

  const openFinalSubmitModal = () => {
    if (!activeFolder) {
      setShowNewFolderForm(true);
      notify('err', 'Create a test first before final submit.');
      return;
    }
    if (folderQuestions.length === 0) {
      notify('err', 'Add at least 1 question before Final Submit & Publishing.');
      questionEditorRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }
    setSubmittedFolderSnapshot(null);
    setSubmitTestMode(activeFolder.testMode === 'group' ? 'group' : 'single');
    setSubmitDistribution(
      activeFolder.distributionMode ||
        (activeFolder.visibility === 'public' ? (activeFolder.isFree ? 'free' : activeFolder.allowPyqPurchase ? 'both' : 'b2c') : 'private'),
    );
    setSubmitPriceInr(String(Math.round((activeFolder.pricePaise || 0) / 100)));
    setSubmitB2bSharePercent(String(activeFolder.b2bSharePercent ?? 40));
    setFinalSubmitted(false);
    setShowFinalSubmitModal(true);
  };

  const handleConfirmFinalSubmit = async () => {
    const target = modalFolder;
    if (!target) return;
    const isFreeMode = submitDistribution === 'free';
    const isPrivateMode = submitDistribution === 'private';
    const isB2bOnly = submitDistribution === 'b2b';
    const priceInr = isFreeMode || isB2bOnly ? 0 : Math.max(0, Number(submitPriceInr) || 0);
    const rawShare = submitB2bSharePercent.trim() === '' ? 40 : Number(submitB2bSharePercent);
    const sharePct = Number.isFinite(rawShare) ? Math.max(0, Math.min(100, Math.round(rawShare))) : 40;
    await onUpdateFolder(target.id, {
      testMode: submitTestMode,
      visibility: isPrivateMode ? 'private' : 'public',
      distributionMode: submitDistribution,
      isFree: isFreeMode || (priceInr === 0 && !isB2bOnly),
      priceInr,
      b2bSharePercent: sharePct,
      allowPyqPurchase: submitDistribution === 'b2b' || submitDistribution === 'both',
      isPublished: true,
    });
    setSubmittedFolderSnapshot({
      ...target,
      testMode: submitTestMode,
      visibility: isPrivateMode ? 'private' : 'public',
      distributionMode: submitDistribution,
      pricePaise: Math.round(priceInr * 100),
      b2bSharePercent: sharePct,
      isPublished: true,
      questionCount: folderQuestions.length || target.questionCount,
    });
    setFinalSubmitted(true);
    // Reset workspace to blank/fresh state ready for the next test
    onSelectFolder('');
    setActiveSection('Section A');
    setEditingQuestionId(null);
    setQText('');
    setQHasPassage(false);
    setQPassageGroupId('');
    setQPassageTitle('');
    setQPassageText('');
    setQImageUrl('');
    setQOptions(['', '', '', '']);
    setQOptionImages(['', '', '', '']);
    setQCorrectIndex(0);
    setQExplanation('');
    setShowNewFolderForm(true);
    const modeLabels: Record<McqDistributionMode, string> = {
      private: 'Private (Share Link Only)',
      b2b: `B2B (${sharePct}% Creator Share)`,
      b2c: `B2C (₹${priceInr} on Web Page)`,
      both: `B2B (${sharePct}%) + B2C (₹${priceInr})`,
      free: 'Free Test (Open Traffic)',
    };
    notify('ok', `Test finalized as ${submitTestMode === 'group' ? 'Group' : 'Single'} · ${modeLabels[submitDistribution]}! Workspace reset for your next test.`);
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
              {mode === 'mock_test' ? 'Mock Tests' : mode === 'pyq' ? 'Previous Papers' : 'Create MCQ'}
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
                Create <span className="text-[#1D5CE5]">MCQ</span>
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
          <Plus className="h-4 w-4" /> Create Test Own Self
        </button>
      </div>

      {/* ================= 2. UNIFIED 3-CHECKBOX CREATE TEST BAR (Create Test / PYQ / Add Instructions) ================= */}
      {showNewFolderForm && (
        <div className="space-y-3 rounded-2xl border border-[#D8C7FF] bg-[#F5F0FF]/85 p-4 shadow-xs">
          {/* 3 Checkboxes Row */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#D8C7FF]/70 pb-2.5">
            <div className="flex flex-wrap items-center gap-2.5">
              <label
                className={`inline-flex items-center gap-2 rounded-xl border px-3 py-1.5 text-xs font-black transition cursor-pointer ${
                  createKind === 'test'
                    ? 'border-[#7C3AED] bg-[#7C3AED] text-white shadow-xs'
                    : 'border-[#D8C7FF] bg-white text-[#2E1065] hover:bg-[#EDE6FF]'
                }`}
              >
                <input
                  type="checkbox"
                  checked={createKind === 'test'}
                  onChange={() => setCreateKind('test')}
                  className="h-3.5 w-3.5 accent-white"
                />
                Create Test Own Self
              </label>
              <label
                className={`inline-flex items-center gap-2 rounded-xl border px-3 py-1.5 text-xs font-black transition cursor-pointer ${
                  createKind === 'pyq'
                    ? 'border-amber-600 bg-amber-600 text-white shadow-xs'
                    : 'border-[#D8C7FF] bg-white text-[#2E1065] hover:bg-amber-50'
                }`}
              >
                <input
                  type="checkbox"
                  checked={createKind === 'pyq'}
                  onChange={() => setCreateKind('pyq')}
                  className="h-3.5 w-3.5 accent-white"
                />
                Previous Year Paper (PYQ)
              </label>
              <label
                className={`inline-flex items-center gap-2 rounded-xl border px-3 py-1.5 text-xs font-black transition cursor-pointer ${
                  includeInstructions
                    ? 'border-emerald-600 bg-emerald-600 text-white shadow-xs'
                    : 'border-[#D8C7FF] bg-white text-[#2E1065] hover:bg-emerald-50'
                }`}
              >
                <input
                  type="checkbox"
                  checked={includeInstructions}
                  onChange={(e) => setIncludeInstructions(e.target.checked)}
                  className="h-3.5 w-3.5 accent-white"
                />
                Add Instructions
              </label>
            </div>
            <span className="text-[10px] font-bold text-[#6D28D9]">
              Choose Single/Group &amp; Private/B2B/B2C/Free at Final Submit
            </span>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
            {/* 1. Select Course OR PYQ Category */}
            {createKind === 'pyq' ? (
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label className="text-[11px] font-extrabold text-amber-900">1. PYQ Category *</label>
                  <button
                    type="button"
                    onClick={() => setAddingPyqCat((v) => !v)}
                    className="text-[10px] font-extrabold text-amber-700 hover:underline cursor-pointer"
                  >
                    {addingPyqCat ? 'Close' : '+ Add PYQ'}
                  </button>
                </div>
                <select
                  value={newFolderPyqCategory}
                  onChange={(e) => setNewFolderPyqCategory(e.target.value)}
                  className="w-full rounded-xl border border-amber-300 bg-white px-3 py-2 text-xs font-semibold"
                >
                  {localPyqCategories.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
                {addingPyqCat && (
                  <div className="flex items-center gap-1">
                    <input
                      value={newPyqCatInput}
                      onChange={(e) => setNewPyqCatInput(e.target.value)}
                      placeholder="e.g. UPTET PYQ"
                      className="min-w-0 flex-1 rounded-lg border border-amber-300 bg-white px-2.5 py-1.5 text-[11px]"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        const trimmed = newPyqCatInput.trim();
                        if (!trimmed) return;
                        setLocalPyqCategories((prev) => (prev.includes(trimmed) ? prev : [...prev, trimmed]));
                        setNewFolderPyqCategory(trimmed);
                        setNewPyqCatInput('');
                        setAddingPyqCat(false);
                      }}
                      className="rounded-lg bg-amber-600 px-2.5 py-1.5 text-[10px] font-extrabold text-white cursor-pointer"
                    >
                      Save
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label className="text-[11px] font-extrabold text-[#0B1942]">1. Select Course *</label>
                  <button
                    type="button"
                    onClick={() => setAddingCourse((v) => !v)}
                    className="text-[10px] font-extrabold text-[#7C3AED] hover:underline cursor-pointer"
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
                      className="rounded-lg bg-[#7C3AED] px-2.5 py-1.5 text-[10px] font-extrabold text-white cursor-pointer"
                    >
                      Save
                    </button>
                  </div>
                )}
              </div>
            )}

            {/* 2. Select Subject (Normal) OR Select Month (PYQ) */}
            {createKind === 'pyq' ? (
              <div className="space-y-1.5">
                <label className="block text-[11px] font-extrabold text-amber-900">2. Exam Month *</label>
                <select
                  value={pyqMonth}
                  onChange={(e) => setPyqMonth(e.target.value)}
                  className="w-full rounded-xl border border-amber-300 bg-white px-3 py-2 text-xs font-semibold"
                >
                  {PYQ_MONTHS.map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </select>
              </div>
            ) : (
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
            )}

            {/* 3. Chapter Name (Normal) OR Exam Year 2000-2050 (PYQ) */}
            {createKind === 'pyq' ? (
              <div className="space-y-1.5">
                <label className="block text-[11px] font-extrabold text-amber-900">3. Exam Year (2000–2050) *</label>
                <select
                  value={pyqYear}
                  onChange={(e) => setPyqYear(e.target.value)}
                  className="w-full rounded-xl border border-amber-300 bg-white px-3 py-2 text-xs font-semibold"
                >
                  {PYQ_YEARS.map((y) => (
                    <option key={y} value={y}>
                      {y}
                    </option>
                  ))}
                </select>
              </div>
            ) : (
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-1">
                  <label className="block text-[11px] font-extrabold text-[#0B1942]">3. Chapter Name (Optional)</label>
                  <button
                    type="button"
                    onClick={() => setAddingChapter((v) => !v)}
                    className="text-[10px] font-extrabold text-[#7C3AED] hover:underline cursor-pointer"
                  >
                    {addingChapter ? 'Close' : '+ Add Chapter'}
                  </button>
                </div>
                <select
                  value={newFolderChapter}
                  onChange={(e) => setNewFolderChapter(e.target.value)}
                  className="w-full rounded-xl border border-[#C7DAFA] bg-white px-3 py-2 text-xs font-semibold"
                >
                  <option value="">-- Select Chapter (Optional) --</option>
                  {savedChapters.map((ch) => (
                    <option key={ch.name} value={ch.name}>
                      {ch.name} ({ch.count})
                    </option>
                  ))}
                </select>
                {addingChapter && (
                  <div className="flex items-center gap-1">
                    <input
                      value={newChapterInput}
                      onChange={(e) => setNewChapterInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          const trimmed = newChapterInput.trim();
                          if (!trimmed) return;
                          saveChapterForSubject(newFolderSubject, trimmed);
                          setNewFolderChapter(trimmed);
                          setNewChapterInput('');
                          setAddingChapter(false);
                        }
                      }}
                      placeholder={`New chapter for ${newFolderSubject}...`}
                      className="min-w-0 flex-1 rounded-lg border border-[#D8C7FF] bg-white px-2.5 py-1.5 text-[11px]"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        const trimmed = newChapterInput.trim();
                        if (!trimmed) return;
                        saveChapterForSubject(newFolderSubject, trimmed);
                        setNewFolderChapter(trimmed);
                        setNewChapterInput('');
                        setAddingChapter(false);
                      }}
                      className="rounded-lg bg-[#7C3AED] px-2.5 py-1.5 text-[10px] font-extrabold text-white cursor-pointer"
                    >
                      Save
                    </button>
                  </div>
                )}
              </div>
            )}

            {/* 4. Test Name (Auto-Generated in PYQ mode from Month + Year + Category) */}
            <div className="space-y-1.5 sm:col-span-2 lg:col-span-2">
              <div className="flex items-center justify-between">
                <label className="block text-[11px] font-extrabold text-[#0B1942]">4. Test Name *</label>
                {createKind === 'pyq' && (
                  <span className="text-[10px] font-bold text-amber-700">Auto-filled from Month + Year</span>
                )}
              </div>
              <input
                value={newFolderName}
                onChange={(e) => setNewFolderName(e.target.value)}
                placeholder={createKind === 'pyq' ? 'e.g. March 2019 - CTET Previous Year Paper' : 'e.g. Class 7 Computer Mock Test 01'}
                className="w-full rounded-xl border border-[#C7DAFA] bg-white px-3 py-2 text-xs font-semibold"
              />
            </div>
          </div>

          {/* Row 2: 5. No. of Questions (Auto-linked 1 min/Q), 6. Duration (+/-10m), 7. Launch Date & Time, 8. Per-Test Cost */}
          <div className="grid grid-cols-1 gap-3 border-t border-[#C7DAFA]/70 pt-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="space-y-1">
              <div className="flex items-center justify-between">
                <label className="block text-[11px] font-extrabold text-[#0B1942]">5. No. of Questions</label>
                <span className="text-[9.5px] font-bold text-emerald-700">1 Q = 1 min auto</span>
              </div>
              <input
                type="number"
                min={1}
                max={500}
                value={newFolderQuestionCount}
                onChange={(e) => {
                  const val = e.target.value;
                  setNewFolderQuestionCount(val);
                  const parsedNum = Number(val);
                  if (Number.isFinite(parsedNum) && parsedNum >= 1) {
                    setNewFolderDuration(String(Math.min(360, Math.round(parsedNum))));
                  }
                }}
                placeholder="25"
                className="w-full rounded-xl border border-[#C7DAFA] bg-white px-3 py-2 text-xs font-bold"
              />
            </div>

            <div className="space-y-1">
              <label className="block text-[11px] font-extrabold text-[#0B1942]">6. Test Duration (Minutes)</label>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    const cur = Number(newFolderDuration) || 25;
                    setNewFolderDuration(String(Math.max(1, cur - 10)));
                  }}
                  className="shrink-0 rounded-xl border border-[#BFD5FA] bg-white px-2.5 py-2 text-[11px] font-black text-[#1D5CE5] hover:bg-[#EEF5FF] cursor-pointer"
                  title="Decrease 10 minutes"
                >
                  -10m
                </button>
                <input
                  type="number"
                  min={1}
                  max={360}
                  value={newFolderDuration}
                  onChange={(e) => setNewFolderDuration(e.target.value)}
                  placeholder="25"
                  className="w-full min-w-0 rounded-xl border border-[#C7DAFA] bg-white px-2.5 py-2 text-center text-xs font-bold"
                />
                <button
                  type="button"
                  onClick={() => {
                    const cur = Number(newFolderDuration) || 25;
                    setNewFolderDuration(String(Math.min(360, cur + 10)));
                  }}
                  className="shrink-0 rounded-xl border border-[#BFD5FA] bg-white px-2.5 py-2 text-[11px] font-black text-[#1D5CE5] hover:bg-[#EEF5FF] cursor-pointer"
                  title="Increase 10 minutes"
                >
                  +10m
                </button>
              </div>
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

            {(() => {
              const activeCourseName = (createKind === 'pyq' ? newFolderPyqCategory : newFolderExamLevel).trim().toLowerCase();
              const autoMatchedFolder = !newTestTargetMartFolderId && activeCourseName
                ? martFolders.find((mf) => mf.name.trim().toLowerCase() === activeCourseName) ?? null
                : null;
              const effectiveFolderId = newTestTargetMartFolderId || autoMatchedFolder?.id || '';
              const getFolderPath = (mf: (typeof martFolders)[number]) => {
                const parts = [mf.name];
                let curParentId = mf.parentFolderId;
                const seen = new Set<string>([mf.id]);
                while (curParentId && !seen.has(curParentId)) {
                  seen.add(curParentId);
                  const parent = martFolders.find((p) => p.id === curParentId);
                  if (!parent) break;
                  parts.unshift(parent.name);
                  curParentId = parent.parentFolderId;
                }
                return parts.join(' / ');
              };
              return (
                <>
                  <div className="space-y-1">
                    <label className="block text-[11px] font-extrabold text-[#0B1942]">
                      8. Per-Test Cost (₹)
                      {effectiveFolderId && (
                        <span className="ml-1 text-[10px] font-bold text-purple-700">(Folder package price applies)</span>
                      )}
                    </label>
                    <input
                      type="number"
                      min={0}
                      disabled={Boolean(effectiveFolderId)}
                      value={effectiveFolderId ? '0' : newFolderPriceInr}
                      onChange={(e) => setNewFolderPriceInr(e.target.value)}
                      placeholder="0 = Free"
                      className="w-full rounded-xl border border-[#C7DAFA] bg-white px-3 py-2 text-xs font-bold disabled:bg-slate-100 disabled:text-slate-400"
                    />
                  </div>

                  {(() => {
                    const rootFolders = martFolders.filter((mf) => !mf.parentFolderId);
                    const subFolders = cascadeRootFolderId
                      ? martFolders.filter((mf) => mf.parentFolderId === cascadeRootFolderId)
                      : [];
                    const chapterFolders = cascadeSubFolderId
                      ? martFolders.filter((mf) => mf.parentFolderId === cascadeSubFolderId)
                      : [];
                    const chosenFolder = newTestTargetMartFolderId
                      ? martFolders.find((mf) => mf.id === newTestTargetMartFolderId) ?? null
                      : null;
                    return (
                      <div className="space-y-2 sm:col-span-2 lg:col-span-4 rounded-xl border border-[#D8C7FF] bg-white/90 p-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <label className="text-[11px] font-extrabold text-[#0B1942]">
                            9. Select Destination Folder (Course &rarr; Subject &rarr; Chapter)
                          </label>
                          {chosenFolder ? (
                            <span className="rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 text-[10px] font-extrabold text-emerald-800">
                              Saving in: {getFolderPath(chosenFolder)}
                            </span>
                          ) : autoMatchedFolder ? (
                            <span className="rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 text-[10px] font-extrabold text-emerald-800">
                              Auto-linked: {autoMatchedFolder.name} + Test List
                            </span>
                          ) : null}
                        </div>
                        <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                          <div className="space-y-1">
                            <span className="block text-[10px] font-extrabold text-slate-500">Course / Batch Folder</span>
                            <select
                              value={cascadeRootFolderId}
                              onChange={(e) => {
                                const nextRoot = e.target.value;
                                setCascadeRootFolderId(nextRoot);
                                setCascadeSubFolderId('');
                                setCascadeChapterFolderId('');
                                setNewTestTargetMartFolderId(nextRoot);
                              }}
                              className="w-full rounded-xl border border-[#C7DAFA] bg-white px-3 py-2 text-xs font-bold text-[#0B1942]"
                            >
                              <option value="">
                                {autoMatchedFolder
                                  ? `Auto: ${autoMatchedFolder.name}`
                                  : '-- Select Course Folder --'}
                              </option>
                              {rootFolders.map((mf) => (
                                <option key={mf.id} value={mf.id}>
                                  {mf.name}
                                </option>
                              ))}
                            </select>
                          </div>

                          <div className="space-y-1">
                            <span className="block text-[10px] font-extrabold text-slate-500">
                              Subject Folder {subFolders.length > 0 ? `(${subFolders.length})` : ''}
                            </span>
                            <select
                              value={cascadeSubFolderId}
                              disabled={!cascadeRootFolderId || subFolders.length === 0}
                              onChange={(e) => {
                                const nextSub = e.target.value;
                                setCascadeSubFolderId(nextSub);
                                setCascadeChapterFolderId('');
                                setNewTestTargetMartFolderId(nextSub || cascadeRootFolderId);
                              }}
                              className="w-full rounded-xl border border-[#C7DAFA] bg-white px-3 py-2 text-xs font-bold text-[#0B1942] disabled:bg-slate-100 disabled:text-slate-400"
                            >
                              <option value="">
                                {!cascadeRootFolderId
                                  ? 'Select Course first'
                                  : subFolders.length === 0
                                    ? 'No Subject sub-folders'
                                    : '-- All / Course Root --'}
                              </option>
                              {subFolders.map((mf) => (
                                <option key={mf.id} value={mf.id}>
                                  {mf.name}
                                </option>
                              ))}
                            </select>
                          </div>

                          <div className="space-y-1">
                            <span className="block text-[10px] font-extrabold text-slate-500">
                              Chapter / Topic Folder {chapterFolders.length > 0 ? `(${chapterFolders.length})` : ''}
                            </span>
                            <select
                              value={cascadeChapterFolderId}
                              disabled={!cascadeSubFolderId || chapterFolders.length === 0}
                              onChange={(e) => {
                                const nextCh = e.target.value;
                                setCascadeChapterFolderId(nextCh);
                                setNewTestTargetMartFolderId(nextCh || cascadeSubFolderId || cascadeRootFolderId);
                              }}
                              className="w-full rounded-xl border border-[#C7DAFA] bg-white px-3 py-2 text-xs font-bold text-[#0B1942] disabled:bg-slate-100 disabled:text-slate-400"
                            >
                              <option value="">
                                {!cascadeSubFolderId
                                  ? 'Select Subject first'
                                  : chapterFolders.length === 0
                                    ? 'No Chapter sub-folders'
                                    : '-- Subject Root --'}
                              </option>
                              {chapterFolders.map((mf) => (
                                <option key={mf.id} value={mf.id}>
                                  {mf.name}
                                </option>
                              ))}
                            </select>
                          </div>
                        </div>
                      </div>
                    );
                  })()}
                </>
              );
            })()}
          </div>

          {includeInstructions && (
            <div className="space-y-1 rounded-xl border border-emerald-200 bg-white p-3">
              <label className="block text-[11px] font-extrabold text-emerald-900">
                Exam Instructions (Shown to students before starting the test)
              </label>
              <textarea
                rows={3}
                value={newFolderInstructions}
                onChange={(e) => setNewFolderInstructions(e.target.value)}
                placeholder="e.g. All questions are compulsory. +1 for correct, -0.25 for wrong answer. Do not switch tabs during the test."
                className="w-full rounded-lg border border-emerald-200 bg-emerald-50/30 p-2 text-xs font-medium text-slate-800 focus:outline-none focus:border-emerald-500"
              />
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-[10px] font-semibold text-slate-600">
              Launch Time locks links until start time. Importing a test into a Live MCQ Mart Folder auto-erases per-test cost.
            </p>
            <button
              type="button"
              disabled={busy}
              onClick={async () => {
                const resolvedExamLevel = createKind === 'pyq' ? newFolderPyqCategory.trim() : newFolderExamLevel.trim();
                if (!resolvedExamLevel) {
                  notify('err', createKind === 'pyq' ? 'Please select or add a PYQ Category.' : 'Please select or add a Course.');
                  return;
                }
                const resolvedSubject = createKind === 'pyq' ? pyqYear : newFolderSubject.trim();
                const resolvedChapter = createKind === 'pyq' ? (pyqMonth === 'Annual' ? '' : pyqMonth) : newFolderChapter.trim();
                if (!resolvedSubject) {
                  notify('err', createKind === 'pyq' ? 'Please select Exam Year.' : 'Please select or add a Subject.');
                  return;
                }
                if (!newFolderName.trim()) {
                  notify('err', createKind === 'pyq' ? 'Please enter a Paper / Year Name.' : 'Please enter a Test Name.');
                  return;
                }
                if (includeInstructions && !newFolderInstructions.trim()) {
                  notify('err', 'Please enter Exam Instructions or uncheck Add Instructions.');
                  return;
                }
                const targetCount = Math.max(1, Math.min(500, Number(newFolderQuestionCount) || 25));
                const durationMin = Math.max(1, Math.min(360, Number(newFolderDuration) || targetCount));
                const priceInr = Math.max(0, Number(newFolderPriceInr) || 0);
                const parsedLaunch = newFolderLaunchAt ? new Date(newFolderLaunchAt) : null;
                const safeLaunchIso = parsedLaunch && !Number.isNaN(parsedLaunch.getTime()) ? parsedLaunch.toISOString() : null;
                await onCreateFolder({
                  name: newFolderName.trim(),
                  subject: resolvedSubject,
                  chapterName: resolvedChapter,
                  examLevel: resolvedExamLevel,
                  language: draftLanguage,
                  visibility: 'private',
                  isFree: priceInr === 0,
                  priceInr,
                  category: createKind === 'pyq' ? 'pyq' : mode,
                  shuffleQuestions: true,
                  shuffleOptions: true,
                  allowPyqPurchase: createKind === 'pyq',
                  description: includeInstructions ? newFolderInstructions.trim() : '',
                  targetQuestionCount: targetCount,
                  durationMinutes: durationMin,
                  launchAt: safeLaunchIso,
                  testMode: 'single',
                  distributionMode: 'private',
                  targetMartFolderId:
                    newTestTargetMartFolderId ||
                    martFolders.find(
                      (mf) => mf.name.trim().toLowerCase() === resolvedExamLevel.trim().toLowerCase(),
                    )?.id ||
                    null,
                });
                setNewFolderName('');
                setNewTestTargetMartFolderId('');
                setCascadeRootFolderId('');
                setCascadeSubFolderId('');
                setCascadeChapterFolderId('');
                setNewFolderChapter('');
                setNewFolderPriceInr('0');
                setNewFolderLaunchAt('');
                setNewFolderInstructions('');
                setIncludeInstructions(false);
                setShowNewFolderForm(false);
                setShowTestPreviewTab(true);
              }}
              className="rounded-xl bg-[#7C3AED] px-5 py-2 text-xs font-extrabold text-white shadow-xs hover:bg-[#6D28D9] disabled:opacity-60 cursor-pointer"
            >
              {busy ? 'Creating...' : createKind === 'pyq' ? 'Create PYQ Paper & Save' : 'Create Test & Save to Test List'}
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

      {/* ================= 2.5 EXAM SECTIONS BAR (Section A-D + Inline Rename + Add Section; empty sections auto-omitted) ================= */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#D8C7FF] bg-[#F5F0FF]/70 px-3.5 py-2.5 shadow-2xs">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="mr-1 text-[11px] font-black uppercase tracking-wider text-[#6D28D9]">Sections:</span>
          {sections.map((sec, sIdx) => {
            const isActive = activeSection === sec;
            const qCount = sectionCountMap.get(sec) || 0;
            const isRenaming = renamingSectionIdx === sIdx;
            return isRenaming ? (
              <div key={`${sec}-${sIdx}`} className="inline-flex items-center gap-1 rounded-xl border border-[#8B5CF6] bg-white px-2 py-1">
                <input
                  autoFocus
                  value={renameSectionInput}
                  onChange={(e) => setRenameSectionInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      void handleCommitSectionRename(sIdx, sec);
                    } else if (e.key === 'Escape') {
                      setRenamingSectionIdx(null);
                    }
                  }}
                  className="w-28 bg-transparent text-xs font-bold text-[#2E1065] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => void handleCommitSectionRename(sIdx, sec)}
                  className="rounded bg-[#7C3AED] px-1.5 py-0.5 text-[10px] font-extrabold text-white cursor-pointer"
                >
                  OK
                </button>
              </div>
            ) : (
              <div
                key={`${sec}-${sIdx}`}
                className={`inline-flex items-center gap-1 rounded-xl border px-2.5 py-1 text-xs font-extrabold transition ${
                  isActive
                    ? 'border-[#7C3AED] bg-[#7C3AED] text-white shadow-xs'
                    : 'border-[#D8C7FF] bg-white text-[#2E1065] hover:bg-[#EDE6FF]'
                }`}
              >
                <button
                  type="button"
                  onClick={() => setActiveSection(sec)}
                  className="inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <span>{sec}</span>
                  <span
                    className={`rounded-full px-1.5 py-0.2 text-[10px] font-black ${
                      isActive ? 'bg-white/20 text-white' : 'bg-[#F5F0FF] text-[#6D28D9]'
                    }`}
                  >
                    {qCount}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setRenamingSectionIdx(sIdx);
                    setRenameSectionInput(sec);
                  }}
                  title="Rename Section (e.g. Maths, Reasoning)"
                  className={`rounded p-0.5 cursor-pointer ${
                    isActive ? 'text-white/80 hover:bg-white/20 hover:text-white' : 'text-slate-400 hover:bg-[#EDE6FF] hover:text-[#6D28D9]'
                  }`}
                >
                  <Edit3 className="h-3 w-3" />
                </button>
              </div>
            );
          })}

          {addingSection ? (
            <div className="inline-flex items-center gap-1 rounded-xl border border-[#8B5CF6] bg-white px-2 py-1">
              <input
                autoFocus
                value={newSectionInput}
                onChange={(e) => setNewSectionInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    const trimmed = newSectionInput.trim() || `Section ${String.fromCharCode(65 + sections.length)}`;
                    if (!sections.includes(trimmed)) setSections((prev) => [...prev, trimmed]);
                    setActiveSection(trimmed);
                    setNewSectionInput('');
                    setAddingSection(false);
                  } else if (e.key === 'Escape') {
                    setAddingSection(false);
                  }
                }}
                placeholder="e.g. Pedagogy"
                className="w-28 bg-transparent text-xs font-bold text-[#2E1065] focus:outline-none"
              />
              <button
                type="button"
                onClick={() => {
                  const trimmed = newSectionInput.trim() || `Section ${String.fromCharCode(65 + sections.length)}`;
                  if (!sections.includes(trimmed)) setSections((prev) => [...prev, trimmed]);
                  setActiveSection(trimmed);
                  setNewSectionInput('');
                  setAddingSection(false);
                }}
                className="rounded bg-[#7C3AED] px-2 py-0.5 text-[10px] font-extrabold text-white cursor-pointer"
              >
                Add
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setAddingSection(true)}
              className="inline-flex items-center gap-1 rounded-xl border border-dashed border-[#8B5CF6] bg-white px-2.5 py-1 text-xs font-extrabold text-[#7C3AED] hover:bg-[#EDE6FF] cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" /> Add Section
            </button>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[#8B5CF6]/40 bg-white px-2.5 py-0.5 text-[11px] font-black text-[#5B21B6]">
            Active: {activeSection} · {sectionCountMap.get(activeSection) || 0} Qs uploaded
          </span>
          <span className="text-[10px] font-bold text-[#6D28D9]/80">
            Empty sections auto-removed on publish
          </span>
        </div>
      </div>

      {/* ================= 3. WHITE ACTION TOOLBAR (Auto-Synced — No Stale Math!) ================= */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#DCE6F5] bg-white px-4 py-2.5 shadow-[0_2px_8px_rgba(15,35,95,0.04)]">
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-2 pr-1">
            <BookOpen className="h-5 w-5 text-[#7C3AED]" />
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

          <button
            type="button"
            disabled={!activeFolder}
            onClick={() => {
              setGallerySelectedIds([]);
              setGallerySearch('');
              setGallerySourceFolderId('');
              setShowGalleryModal(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#7C3AED] px-3.5 py-2 text-xs font-extrabold text-white shadow-xs hover:bg-[#6D28D9] disabled:opacity-50 cursor-pointer"
          >
            <ListChecks className="h-3.5 w-3.5" /> Import from Gallery
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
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

      {/* ================= 4. 2-COLUMN WORKSPACE (7 / 5 — Test List sits cleanly below in Light-Green Box) ================= */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* LEFT COLUMN (7 cols): Add / Edit Question Card */}
        <div ref={questionEditorRef} className="space-y-4 lg:col-span-7">
          <div className={`space-y-3.5 rounded-2xl border bg-white p-5 shadow-[0_2px_8px_rgba(15,35,95,0.04)] ${editingQuestionId ? 'border-amber-400 ring-2 ring-amber-200/70' : 'border-[#DCE6F5]'}`}>
            <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-2.5">
              <h3 className="flex items-center gap-1.5 text-sm font-black text-[#0B1942]">
                <Edit3 className={`h-4 w-4 ${editingQuestionId ? 'text-amber-600' : 'text-[#1D5CE5]'}`} />
                {editingQuestionId ? 'Edit Question' : 'Add New Question'}
              </h3>
              <div className="flex items-center gap-1.5">
                {editingQuestionId && (
                  <button
                    type="button"
                    onClick={cancelEditQuestion}
                    className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-[10px] font-extrabold text-slate-600 hover:bg-slate-100 cursor-pointer"
                  >
                    Cancel Edit
                  </button>
                )}
                <span className="rounded-full border border-[#D8C7FF] bg-[#F5F0FF] px-2.5 py-0.5 text-[10px] font-extrabold text-[#6D28D9]">
                  {activeSection} · {sectionCountMap.get(activeSection) || 0} Qs uploaded
                </span>
                {activeFolder && (
                  <span className="rounded-full bg-blue-50 px-2.5 py-0.5 text-[10px] font-extrabold text-[#1D5CE5]">
                    {activeFolder.name}
                  </span>
                )}
              </div>
            </div>

            {/* Optional Paragraph / Comprehension Passage Block */}
            <div className="rounded-xl border border-indigo-200/80 bg-indigo-50/45 p-3 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="inline-flex items-center gap-2 text-xs font-black text-indigo-950 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={qHasPassage}
                    onChange={(e) => {
                      const next = e.target.checked;
                      setQHasPassage(next);
                      if (!next) {
                        setQPassageGroupId('');
                        setQPassageTitle('');
                        setQPassageText('');
                      }
                    }}
                    className="h-3.5 w-3.5 accent-indigo-600"
                  />
                  <span>Add Paragraph / Comprehension Passage (Optional)</span>
                </label>
                <span className="text-[10px] font-bold text-indigo-700">
                  Grouped Qs stay together even when shuffled
                </span>
              </div>

              {qHasPassage && (
                <div className="space-y-2 border-t border-indigo-200/70 pt-2.5">
                  {existingPassages.length > 0 && (
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-[11px] font-extrabold text-indigo-900">Attach to Existing Paragraph:</span>
                      <select
                        value={qPassageGroupId}
                        onChange={(e) => {
                          const gid = e.target.value;
                          setQPassageGroupId(gid);
                          const found = existingPassages.find((p) => p.groupId === gid);
                          if (found) {
                            setQPassageTitle(found.title);
                            setQPassageText(found.text);
                          } else {
                            setQPassageTitle('');
                            setQPassageText('');
                          }
                        }}
                        className="flex-1 min-w-[180px] rounded-lg border border-indigo-200 bg-white px-2.5 py-1.5 text-[11px] font-bold text-[#0B1942]"
                      >
                        <option value="">-- New Paragraph --</option>
                        {existingPassages.map((p, idx) => (
                          <option key={p.groupId} value={p.groupId}>
                            Passage #{idx + 1}: {p.title.slice(0, 40)} ({p.count} Qs)
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                  <input
                    value={qPassageTitle}
                    onChange={(e) => setQPassageTitle(e.target.value)}
                    placeholder="Paragraph Heading / Directions (e.g. Read the passage and answer the questions below)"
                    className="w-full rounded-lg border border-indigo-200 bg-white px-3 py-1.5 text-xs font-bold text-[#0B1942] focus:border-indigo-500 focus:outline-none"
                  />
                  <textarea
                    rows={3}
                    value={qPassageText}
                    onChange={(e) => setQPassageText(e.target.value)}
                    placeholder="Paste or type the full English / Comprehension / Case-Study paragraph here..."
                    className="w-full rounded-lg border border-indigo-200 bg-white px-3 py-2 text-xs font-medium text-slate-800 focus:border-indigo-500 focus:outline-none"
                  />
                  <label className="inline-flex items-center gap-2 text-[11px] font-bold text-indigo-900 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={keepPassageForNext}
                      onChange={(e) => setKeepPassageForNext(e.target.checked)}
                      className="h-3.5 w-3.5 accent-indigo-600"
                    />
                    Keep this paragraph active for next question (add Q2–Q5 linked to the same paragraph)
                  </label>
                </div>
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
                className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-extrabold text-white shadow-xs disabled:opacity-60 cursor-pointer ${
                  editingQuestionId ? 'bg-amber-600 hover:bg-amber-700' : 'bg-[#1D5CE5] hover:bg-[#174BC2]'
                }`}
              >
                <Save className="h-3.5 w-3.5" /> {busy ? 'Saving...' : editingQuestionId ? 'Update Question' : 'Save Question'}
              </button>
            </div>

            {showSinglePreview && (qText || qImageUrl) && (
              <div className="rounded-xl border border-[#BFD5FA] bg-[#F4F8FF] p-3 text-xs space-y-2">
                {qHasPassage && qPassageText.trim() && (
                  <div className="rounded-lg border border-indigo-200 bg-indigo-50/80 p-2.5 text-[11px] text-indigo-950">
                    <p className="font-black text-indigo-900">{qPassageTitle.trim() || 'Comprehension Passage'}</p>
                    <p className="mt-1 whitespace-pre-line leading-relaxed text-slate-700">{qPassageText}</p>
                  </div>
                )}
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

        {/* RIGHT COLUMN (5 cols): Clean Test Settings (Fixed Academy, Auto-Synced Course/Subject, Language & Shuffle) */}
        <div className="rounded-2xl border border-[#DCE6F5] bg-white p-4 shadow-[0_2px_8px_rgba(15,35,95,0.04)] lg:col-span-5 space-y-4">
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
              Correct answers stay linked to their options. Grouped paragraph questions stay together.
            </p>
          </div>

          {/* Offline Printable Question Paper + OMR + Auto Answer Key PDF (Day-Boarding / Offline Batches) */}
          <div className="space-y-2.5 border-t border-slate-200 pt-3.5">
            <div className="flex items-center justify-between gap-2">
              <h3 className="flex items-center gap-1.5 text-sm font-black text-[#0B1942]">
                <FileText className="h-4 w-4 text-emerald-600" /> Offline Paper + OMR + Answer Key
              </h3>
              <span className="rounded-full bg-emerald-50 border border-emerald-200 px-2 py-0.5 text-[10px] font-extrabold text-emerald-800">
                Print Ready
              </span>
            </div>
            <p className="text-[11px] text-slate-600 leading-relaxed">
              Page 1 Academy Cover + Page 2+ two-column Question Booklet + OMR Bubble Sheet + Official Answer Key.
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <label className="inline-flex items-center gap-1.5 rounded-xl border border-[#C7DAFA] bg-[#F4F8FF] px-3 py-1.5 text-[11px] font-extrabold text-[#1D5CE5] hover:bg-[#E8F1FF] cursor-pointer">
                <ImagePlus className="h-3.5 w-3.5" />
                {offlineCoverImageUrl ? 'Change Page-1 Cover' : 'Upload Page-1 Cover (Optional)'}
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (!file) return;
                    void readImageFileAsDataUrl(file, 1200)
                      .then((url) => setOfflineCoverImageUrl(url))
                      .catch((err) => notify('err', err instanceof Error ? err.message : 'Could not read cover image.'));
                    e.target.value = '';
                  }}
                />
              </label>
              {offlineCoverImageUrl && (
                <div className="relative inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 p-1 pr-2">
                  <img src={offlineCoverImageUrl} alt="Page 1 Cover" className="h-8 w-8 rounded object-cover" />
                  <span className="text-[10px] font-bold text-slate-600">Cover Ready</span>
                  <button
                    type="button"
                    onClick={() => setOfflineCoverImageUrl('')}
                    className="rounded-full bg-rose-500 px-1.5 py-0.5 text-[9px] font-black text-white cursor-pointer"
                    title="Remove Cover Image"
                  >
                    ×
                  </button>
                </div>
              )}
            </div>
            <button
              type="button"
              disabled={!activeFolder || folderQuestions.length === 0}
              onClick={() => {
                if (!activeFolder || folderQuestions.length === 0) return;
                openOfflineQuestionPaperPdf({
                  academyName: academyName || 'My Coaching Academy',
                  academyLogoUrl,
                  coverImageDataUrl: offlineCoverImageUrl || undefined,
                  testTitle: activeFolder.name,
                  subject: activeFolder.subject,
                  examLevel: activeFolder.examLevel,
                  durationMinutes: activeFolder.durationMinutes || 30,
                  questions: folderQuestions.map((q) => ({
                    id: q.id,
                    questionText: q.questionText,
                    questionImageUrl: q.questionImageUrl,
                    options: q.options,
                    optionImages: q.optionImages,
                    correctIndex: q.correctIndex,
                    sectionName: q.sectionName,
                    points: q.points,
                    negativeMarks: q.negativeMarks,
                  })),
                });
              }}
              className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2.5 text-xs font-extrabold text-white shadow-xs hover:bg-emerald-700 disabled:opacity-50 cursor-pointer"
            >
              <Download className="h-3.5 w-3.5" /> Download Offline Paper + OMR + Answer Key PDF
            </button>
          </div>

          {/* Distribution & Final Submit CTA (Direct Share Link ONLY for Private mode!) */}
          {activeFolder && (
            <div className="space-y-2.5 border-t border-slate-200 pt-3.5">
              {activeFolder.isPublished ? (
                (activeFolder.distributionMode || (activeFolder.visibility === 'private' ? 'private' : 'b2c')) === 'private' ? (
                  <>
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-extrabold text-[#0B1942]">Private Test Share Link</span>
                      <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-extrabold text-amber-800">
                        {activeFolder.testMode === 'group' ? 'Group' : 'Single'} · Private
                      </span>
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
                          notify('ok', 'Private share link copied!');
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
                  </>
                ) : (
                  <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-2.5 text-[11px] text-emerald-950">
                    <p className="font-extrabold">
                      Published on Academy Page ({(activeFolder.distributionMode || 'public').toUpperCase()})
                    </p>
                    <p className="mt-0.5 text-[10px] text-emerald-800">
                      Direct test link is hidden for public B2B/B2C/Free tests. Share your Academy Web Page instead.
                    </p>
                  </div>
                )
              ) : (
                <p className="rounded-xl border border-dashed border-[#D8C7FF] bg-[#F5F0FF]/60 p-2.5 text-[11px] font-semibold text-[#5B21B6]">
                  Use <strong>Final Submit &amp; Publish</strong> in the toolbar above to choose Single/Group and Private Link, B2B, B2C, or Free Test.
                </p>
              )}
            </div>
          )}
        </div>
      </div>

      {/* ================= 5. SIDE-BY-SIDE: LIGHT-PURPLE PREVIEW BOX + LIGHT-GREEN TEST LIST BOX ================= */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* LEFT HALF (6 cols): Light-Purple Test Preview Box */}
        <div className="rounded-2xl border border-[#D8C7FF] bg-[#F5F0FF]/75 shadow-[0_2px_8px_rgba(124,58,237,0.05)] overflow-hidden lg:col-span-6">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#D8C7FF]/80 bg-[#EDE6FF] px-4 py-3">
            <div className="flex flex-wrap items-center gap-2">
              <Eye className="h-4 w-4 text-[#7C3AED]" />
              <h3 className="text-sm font-black text-[#2E1065]">
                {activeFolder ? `Test Preview: ${activeFolder.name}` : 'Test Preview'}
              </h3>
              {activeFolder && (
                <>
                  <span className="rounded-full bg-white px-2 py-0.5 text-[10px] font-extrabold text-[#7C3AED] border border-[#D8C7FF]">
                    {activeFolder.examLevel} · {activeFolder.subject}
                  </span>
                  <span className="inline-flex items-center gap-1 rounded-full bg-white px-2 py-0.5 text-[10px] font-extrabold text-emerald-800 border border-emerald-200">
                    <Clock className="h-3 w-3" /> {activeFolder.durationMinutes || 25} min
                  </span>
                  <span className="rounded-full bg-white px-2 py-0.5 text-[10px] font-extrabold text-slate-700 border border-slate-200">
                    {folderQuestions.length} / {activeFolder.targetQuestionCount || 25} Qs
                  </span>
                </>
              )}
            </div>
            <button
              type="button"
              onClick={() => setShowTestPreviewTab((v) => !v)}
              className="rounded-lg border border-[#D8C7FF] bg-white px-2.5 py-1 text-[11px] font-bold text-[#7C3AED] hover:bg-[#F5F0FF] cursor-pointer"
            >
              {showTestPreviewTab ? 'Hide' : 'Show'}
            </button>
          </div>

          {showTestPreviewTab && (
            <div className="max-h-[460px] overflow-y-auto p-4">
              {!activeFolder ? (
                <p className="py-8 text-center text-xs font-semibold text-slate-500">
                  Select or create a test to preview its questions here.
                </p>
              ) : folderQuestions.length === 0 ? (
                <p className="py-8 text-center text-xs font-semibold text-slate-500">
                  No questions added to <strong>{activeFolder.name}</strong> yet. Add questions using the editor above.
                </p>
              ) : (
                <div className="space-y-3">
                  {activeFolder.description && (
                    <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 px-3 py-2 text-[11px] text-emerald-950">
                      <span className="font-black">Instructions: </span>
                      {activeFolder.description}
                    </div>
                  )}
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setPreviewAllSections(false)}
                        className={`rounded-full border px-2.5 py-0.5 text-[10px] font-extrabold transition cursor-pointer ${
                          !previewAllSections
                            ? 'border-[#7C3AED] bg-[#7C3AED] text-white'
                            : 'border-[#D8C7FF] bg-white text-[#5B21B6] hover:bg-[#EDE6FF]'
                        }`}
                      >
                        {activeSection} ({sectionCountMap.get(activeSection) || 0} Qs)
                      </button>
                      <button
                        type="button"
                        onClick={() => setPreviewAllSections(true)}
                        className={`rounded-full border px-2.5 py-0.5 text-[10px] font-extrabold transition cursor-pointer ${
                          previewAllSections
                            ? 'border-[#7C3AED] bg-[#7C3AED] text-white'
                            : 'border-[#D8C7FF] bg-white text-[#5B21B6] hover:bg-[#EDE6FF]'
                        }`}
                      >
                        All Sections ({folderQuestions.length})
                      </button>
                    </div>
                    {nonEmptySections.length > 0 && (
                      <div className="flex flex-wrap items-center gap-1">
                        {nonEmptySections.map((s) => (
                          <button
                            key={s.name}
                            type="button"
                            onClick={() => {
                              setActiveSection(s.name);
                              setPreviewAllSections(false);
                            }}
                            className={`rounded-full border px-2 py-0.5 text-[10px] font-extrabold cursor-pointer ${
                              !previewAllSections && activeSection === s.name
                                ? 'border-[#7C3AED] bg-[#EDE6FF] text-[#5B21B6]'
                                : 'border-[#D8C7FF] bg-white text-slate-600 hover:bg-[#F5F0FF]'
                            }`}
                          >
                            {s.name}: {s.count}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                  {(() => {
                    const visiblePreviewQs = previewAllSections
                      ? folderQuestions
                      : folderQuestions.filter((q) => ((q.sectionName || 'Section A').trim() || 'Section A') === activeSection);
                    if (visiblePreviewQs.length === 0) {
                      return (
                        <p className="rounded-xl border border-dashed border-[#D8C7FF] bg-white/80 py-6 text-center text-xs font-semibold text-[#5B21B6]">
                          No questions uploaded in <strong>{activeSection}</strong> yet. Add or Import questions above to save them in <strong>{activeSection}</strong>.
                        </p>
                      );
                    }
                    return visiblePreviewQs.map((q, idx) => {
                      const parsed = parsePassageQuestion(q.questionText);
                      return (
                    <div key={q.id} className="rounded-xl border border-[#D4E3FC] bg-white p-3.5 space-y-2 shadow-2xs">
                      {parsed.passageText && (
                        <div className="rounded-lg border border-indigo-200 bg-indigo-50/75 p-2.5 text-[11px] text-indigo-950">
                          <p className="font-black text-indigo-900">{parsed.passageTitle || 'Comprehension Passage'}</p>
                          <p className="mt-1 whitespace-pre-line leading-relaxed text-slate-700">{parsed.passageText}</p>
                        </div>
                      )}
                      <div className="flex items-start justify-between gap-2">
                        <p className="text-xs font-black text-[#0B1942]">
                          <span className="mr-1.5 rounded bg-[#EDE6FF] px-1.5 py-0.5 text-[10px] font-extrabold text-[#6D28D9]">
                            {q.sectionName || 'Section A'}
                          </span>
                          <span className="mr-1.5 text-[#1D5CE5]">Q{idx + 1}.</span>
                          {parsed.questionBody}
                        </p>
                        <div className="flex shrink-0 items-center gap-1">
                          <span className="rounded-full bg-slate-50 px-2 py-0.5 text-[10px] font-bold text-slate-600 border border-slate-200">
                            +{q.points} / -{q.negativeMarks ?? 0}
                          </span>
                          <button
                            type="button"
                            onClick={() => startEditQuestion(q)}
                            className="rounded p-1 text-[#1D5CE5] hover:bg-blue-50 cursor-pointer"
                            title="Edit Question"
                          >
                            <Edit3 className="h-3.5 w-3.5" />
                          </button>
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
                                : 'bg-slate-50 text-slate-700 border border-slate-200/70'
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
                      );
                    });
                  })()}
                </div>
              )}
            </div>
          )}
        </div>

        {/* RIGHT HALF (6 cols): Light-Green Test List Box (Edit, Preview, Report) */}
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 shadow-[0_2px_8px_rgba(15,35,95,0.04)] overflow-hidden lg:col-span-6">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-emerald-200/80 bg-emerald-100/70 px-4 py-3">
            <div className="flex items-center gap-2">
              <ListChecks className="h-4 w-4 text-emerald-700" />
              <h3 className="text-sm font-black text-emerald-950">Test List</h3>
              <span className="rounded-full bg-white px-2.5 py-0.5 text-[10px] font-extrabold text-emerald-800 border border-emerald-200">
                {realVisibleFolders.length} Tests
              </span>
            </div>
            <span className="text-[10.5px] font-bold text-emerald-800/80">
              Edit · Preview · Student Reports
            </span>
          </div>

          <div className="max-h-[460px] overflow-y-auto p-4">
            {realVisibleFolders.length === 0 ? (
              <p className="py-8 text-center text-xs font-semibold text-emerald-800/70">
                No tests created yet. Use the form above to create your first test.
              </p>
            ) : (
              <div className="space-y-2.5">
                {realVisibleFolders.map((folder) => {
                  const isSelected = activeFolder?.id === folder.id;
                  const testReports = reportsByTestId.get(folder.id) ?? [];
                  const openReportsCount = testReports.filter((r) => r.status === 'open').length;
                  return (
                    <div
                      key={folder.id}
                      className={`rounded-xl border bg-white p-3 transition shadow-2xs ${
                        isSelected ? 'border-emerald-500 ring-1 ring-emerald-300' : 'border-emerald-200/80 hover:border-emerald-400'
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div
                          className="min-w-0 flex-1 cursor-pointer"
                          onClick={() => {
                            onSelectFolder(folder.id);
                            setShowTestPreviewTab(true);
                          }}
                        >
                          <div className="flex flex-wrap items-center gap-1.5">
                            <p className="truncate text-xs font-black text-[#0B1942]">{folder.name}</p>
                            {folder.category === 'pyq' && (
                              <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[9.5px] font-extrabold text-amber-900">PYQ</span>
                            )}
                            {folder.isPublished ? (
                              <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[9.5px] font-extrabold text-emerald-800">
                                {folder.testMode === 'group' ? 'Group' : 'Single'} · {(folder.distributionMode || 'private').toUpperCase()}
                              </span>
                            ) : (
                              <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[9.5px] font-extrabold text-slate-500">Draft</span>
                            )}
                          </div>
                          <p className="mt-0.5 text-[10.5px] font-semibold text-slate-500">
                            {folder.examLevel} · {folder.subject}
                            {folder.chapterName ? ` · ${folder.chapterName}` : ''} · {folder.questionCount}/{folder.targetQuestionCount || 25} Qs ·{' '}
                            {folder.durationMinutes || 25} min
                          </p>
                        </div>
                        <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              onSelectFolder(folder.id);
                              questionEditorRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                            }}
                            className="inline-flex items-center gap-1 rounded-lg border border-blue-200 bg-blue-50 px-2.5 py-1 text-[11px] font-extrabold text-[#1D5CE5] hover:bg-blue-100 cursor-pointer"
                          >
                            <Edit3 className="h-3 w-3" /> Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              onSelectFolder(folder.id);
                              setShowTestPreviewTab(true);
                            }}
                            className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[11px] font-extrabold text-emerald-800 hover:bg-emerald-100 cursor-pointer"
                          >
                            <Eye className="h-3 w-3" /> Preview
                          </button>
                          <button
                            type="button"
                            onClick={() => setReportModalFolderId(folder.id)}
                            className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-extrabold transition cursor-pointer ${
                              openReportsCount > 0
                                ? 'border-rose-300 bg-rose-50 text-rose-700 hover:bg-rose-100'
                                : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                            }`}
                          >
                            <AlertTriangle className="h-3 w-3" />
                            {openReportsCount > 0 ? `Report (${openReportsCount})` : testReports.length > 0 ? `Report (${testReports.length})` : 'Report'}
                          </button>
                          <button
                            type="button"
                            onClick={() => void onDeleteFolder(folder.id, folder.name)}
                            title="Delete Test"
                            className="inline-flex items-center rounded-lg border border-rose-200 bg-rose-50/70 p-1.5 text-rose-600 hover:bg-rose-100 cursor-pointer"
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* ================= 5B. STUDENT QUESTION REPORTS INSPECTOR MODAL ================= */}
      {reportModalFolderId && (() => {
        const targetFolder = folders.find((f) => f.id === reportModalFolderId) ?? null;
        const testReports = reportsByTestId.get(reportModalFolderId) ?? [];
        const folderQs = questions.filter((q) => q.folderId === reportModalFolderId);
        return (
          <div className="fixed inset-0 z-50 grid place-items-center bg-slate-900/60 p-4 backdrop-blur-xs">
            <div className="w-full max-w-2xl rounded-3xl border border-slate-200 bg-white p-6 shadow-2xl space-y-4">
              <div className="flex items-start justify-between gap-2 border-b border-slate-100 pb-3">
                <div>
                  <p className="inline-flex items-center gap-1 text-[11px] font-extrabold uppercase tracking-wider text-rose-600">
                    <AlertTriangle className="h-3.5 w-3.5" /> Student Question Reports
                  </p>
                  <h3 className="mt-0.5 text-lg font-black text-[#0B1942]">
                    {targetFolder?.name || 'Test Reports'}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setReportModalFolderId(null)}
                  className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              {testReports.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-emerald-200 bg-emerald-50/50 p-8 text-center">
                  <CheckCircle2 className="mx-auto h-7 w-7 text-emerald-600" />
                  <p className="mt-2 text-sm font-black text-emerald-950">No student reports for this test!</p>
                  <p className="mt-1 text-xs text-emerald-800/80">
                    Whenever a student flags a wrong answer or typo during this test, the exact Question Number will appear here.
                  </p>
                </div>
              ) : (
                <div className="max-h-[420px] space-y-3 overflow-y-auto pr-1">
                  {testReports.map((rep) => {
                    const matchedIdx = folderQs.findIndex((q) => q.id === rep.questionId);
                    const matchedQ =
                      matchedIdx >= 0
                        ? folderQs[matchedIdx]
                        : rep.questionNumber >= 1
                          ? folderQs[rep.questionNumber - 1]
                          : undefined;
                    const canonicalQNum = matchedIdx >= 0 ? matchedIdx + 1 : rep.questionNumber;
                    return (
                      <div
                        key={rep.id}
                        className={`rounded-2xl border p-3.5 space-y-2 ${
                          rep.status === 'open'
                            ? 'border-rose-200 bg-rose-50/50'
                            : 'border-slate-200 bg-slate-50/70 opacity-80'
                        }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="rounded-lg bg-rose-600 px-2 py-0.5 text-[11px] font-black text-white">
                              Q.{canonicalQNum}
                            </span>
                            {matchedIdx >= 0 && rep.questionNumber !== canonicalQNum && (
                              <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-600">
                                Student saw #{rep.questionNumber}
                              </span>
                            )}
                            <span className="rounded-full bg-white px-2.5 py-0.5 text-[11px] font-extrabold text-rose-800 border border-rose-200">
                              {rep.reason}
                            </span>
                            <span className="text-[10.5px] font-semibold text-slate-500">
                              by {rep.reporterName || 'Student'}
                            </span>
                          </div>
                          <span
                            className={`rounded-full px-2 py-0.5 text-[10px] font-black uppercase ${
                              rep.status === 'open'
                                ? 'bg-amber-100 text-amber-800'
                                : 'bg-emerald-100 text-emerald-800'
                            }`}
                          >
                            {rep.status}
                          </span>
                        </div>
                        {matchedQ && (
                          <p className="rounded-lg bg-white px-2.5 py-1.5 text-xs font-bold text-[#0B1942] border border-slate-200/80">
                            {parsePassageQuestion(matchedQ.questionText).questionBody}
                          </p>
                        )}
                        {rep.details && (
                          <p className="text-xs text-slate-700">
                            <strong>Student Note:</strong> {rep.details}
                          </p>
                        )}
                        <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                          {matchedQ && (
                            <button
                              type="button"
                              onClick={() => {
                                setReportModalFolderId(null);
                                startEditQuestion(matchedQ);
                              }}
                              className="inline-flex items-center gap-1 rounded-xl bg-[#1D5CE5] px-3 py-1.5 text-[11px] font-extrabold text-white hover:bg-[#174BC2] cursor-pointer"
                            >
                              <Edit3 className="h-3 w-3" /> Edit Q.{canonicalQNum}
                            </button>
                          )}
                          {rep.status === 'open' && onResolveReport && (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => void onResolveReport(rep.id)}
                              className="inline-flex items-center gap-1 rounded-xl border border-emerald-300 bg-emerald-600 px-3 py-1.5 text-[11px] font-extrabold text-white hover:bg-emerald-700 disabled:opacity-50 cursor-pointer"
                            >
                              <CheckCircle2 className="h-3 w-3" /> Mark Resolved
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        );
      })()}

      {/* ================= 6. FINAL SUBMIT & DISTRIBUTION MODAL ================= */}
      {showFinalSubmitModal && modalFolder && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-slate-900/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-2xl max-h-[92vh] overflow-y-auto rounded-3xl border border-slate-200 bg-white p-6 shadow-2xl space-y-4">
            <div className="flex items-start justify-between gap-2 border-b border-slate-100 pb-3">
              <div>
                <p className="text-[11px] font-extrabold uppercase tracking-wider text-[#16A34A]">
                  Final Submit &amp; Distribution
                </p>
                <h3 className="mt-0.5 text-lg font-black text-[#0B1942]">{modalFolder.name}</h3>
                <p className="text-[11px] text-slate-500">
                  {modalFolder.examLevel} · {modalFolder.subject} · {modalFolder.questionCount || folderQuestions.length} Questions · {modalFolder.durationMinutes || 30} min
                </p>
                {nonEmptySections.length > 0 && (
                  <div className="mt-1.5 flex flex-wrap items-center gap-1">
                    <span className="text-[10px] font-extrabold text-[#6D28D9]">Active Sections:</span>
                    {nonEmptySections.map((s) => (
                      <span key={s.name} className="rounded-full bg-[#F5F0FF] px-2 py-0.5 text-[10px] font-bold text-[#5B21B6]">
                        {s.name} ({s.count})
                      </span>
                    ))}
                  </div>
                )}
              </div>
              <button
                type="button"
                onClick={() => {
                  setShowFinalSubmitModal(false);
                  setSubmittedFolderSnapshot(null);
                }}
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

            {/* 2. Distribution Channel: Private vs B2B vs B2C vs B2B+B2C vs Free Test */}
            <div className="space-y-1.5">
              <label className="text-xs font-black text-[#0B1942]">2. Select Distribution Mode</label>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {(
                  [
                    { id: 'private' as McqDistributionMode, label: 'Private (Share Link Only)', desc: 'Generates direct academy test link', icon: <Lock className="h-4 w-4" />, active: 'border-[#7C3AED] bg-[#7C3AED] text-white' },
                    { id: 'b2b' as McqDistributionMode, label: 'B2B (Revenue Share %)', desc: 'Institutes resell & share royalty %', icon: <ShoppingCart className="h-4 w-4" />, active: 'border-indigo-600 bg-indigo-600 text-white' },
                    { id: 'b2c' as McqDistributionMode, label: 'B2C (Direct ₹ Price)', desc: 'Students buy directly on Web Page', icon: <Globe className="h-4 w-4" />, active: 'border-[#1D5CE5] bg-[#1D5CE5] text-white' },
                    { id: 'both' as McqDistributionMode, label: 'B2B + B2C (Both)', desc: 'Set both B2C ₹ Price & B2B % Share', icon: <Users className="h-4 w-4" />, active: 'border-purple-700 bg-purple-700 text-white' },
                    { id: 'free' as McqDistributionMode, label: 'Free Test (Open Traffic)', desc: '₹0 Free on Web Page to grow traffic', icon: <CheckCircle2 className="h-4 w-4" />, active: 'border-[#16A34A] bg-[#16A34A] text-white' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      setSubmitDistribution(opt.id);
                      if (opt.id === 'free') setSubmitPriceInr('0');
                    }}
                    className={`flex items-start gap-2 rounded-xl border p-2.5 text-left transition cursor-pointer ${opt.id === 'free' ? 'sm:col-span-2' : ''} ${
                      submitDistribution === opt.id ? opt.active : 'border-slate-200 bg-white text-slate-800 hover:bg-slate-50'
                    }`}
                  >
                    <span className="mt-0.5 shrink-0">{opt.icon}</span>
                    <span>
                      <span className="block text-xs font-extrabold">{opt.label}</span>
                      <span className={`block text-[10px] ${submitDistribution === opt.id ? 'text-white/85' : 'text-slate-500'}`}>
                        {opt.desc}
                      </span>
                    </span>
                  </button>
                ))}
              </div>
            </div>

            {/* 3. Dynamic Pricing: B2C Direct Price (₹) vs B2B Revenue Share (%) */}
            <div className="space-y-2 rounded-2xl border border-slate-200 bg-slate-50/70 p-3.5">
              <label className="block text-xs font-black text-[#0B1942]">3. Pricing &amp; Revenue Share</label>
              {submitDistribution === 'free' ? (
                <div className="flex items-center justify-between rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-extrabold text-emerald-900">
                  <span>Free Test (Open Traffic)</span>
                  <span>₹0 (Auto)</span>
                </div>
              ) : (
                <div className={`grid grid-cols-1 gap-3 ${submitDistribution === 'both' ? 'sm:grid-cols-2' : ''}`}>
                  {(submitDistribution === 'private' || submitDistribution === 'b2c' || submitDistribution === 'both') && (
                    <div className="space-y-1">
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] font-extrabold text-[#0B1942]">
                          {submitDistribution === 'private' ? 'Private Test Price (₹)' : 'B2C Student Price (₹)'}
                        </span>
                        <span className="text-[10px] font-semibold text-slate-500">0 = Free</span>
                      </div>
                      <input
                        type="number"
                        min={0}
                        value={submitPriceInr}
                        onChange={(e) => setSubmitPriceInr(e.target.value)}
                        placeholder="e.g. 2 or 49"
                        className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-[#0B1942]"
                      />
                    </div>
                  )}

                  {(submitDistribution === 'b2b' || submitDistribution === 'both') && (() => {
                    const pct = Math.max(0, Math.min(100, Math.round(Number(submitB2bSharePercent) || 0)));
                    const resellerPct = 100 - pct;
                    return (
                      <div className="space-y-1">
                        <div className="flex items-center justify-between">
                          <span className="text-[11px] font-extrabold text-indigo-900">B2B Creator Share (%)</span>
                          <span className="text-[10px] font-extrabold text-indigo-700">
                            You: {pct}% · Partner: {resellerPct}%
                          </span>
                        </div>
                        <input
                          type="number"
                          min={0}
                          max={100}
                          value={submitB2bSharePercent}
                          onChange={(e) => setSubmitB2bSharePercent(e.target.value)}
                          placeholder="40"
                          className="w-full rounded-xl border border-indigo-200 bg-white px-3 py-2 text-xs font-bold text-indigo-950"
                        />
                        <p className="text-[10px] font-semibold text-indigo-800/90">
                          Example: If a B2B partner sells this test for ₹2, you get ₹{((2 * pct) / 100).toFixed(2)} ({pct}%) &amp; partner keeps ₹{((2 * resellerPct) / 100).toFixed(2)} ({resellerPct}%).
                        </p>
                      </div>
                    );
                  })()}
                </div>
              )}
            </div>

            {/* Share Link Box — ONLY shown when Private is selected! */}
            {submitDistribution === 'private' ? (
              <div className="rounded-2xl border border-[#D8C7FF] bg-[#F5F0FF] p-3.5 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-black text-[#2E1065]">
                    {finalSubmitted ? '✅ Private Test Ready — Share Your Link:' : 'Your Private Academy Test Link:'}
                  </span>
                  {finalSubmitted && (
                    <span className="inline-flex items-center gap-1 text-[10px] font-extrabold text-emerald-700">
                      <CheckCircle2 className="h-3.5 w-3.5" /> Saved &amp; Workspace Reset
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-1.5">
                  <input
                    readOnly
                    value={shareUrl}
                    className="min-w-0 flex-1 rounded-xl border border-[#C4B5FD] bg-white px-3 py-2 text-[11px] font-mono font-bold text-[#0B1942]"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      void navigator.clipboard.writeText(shareUrl);
                      notify('ok', 'Private test link copied!');
                    }}
                    className="inline-flex items-center gap-1 rounded-xl bg-[#7C3AED] px-3 py-2 text-xs font-extrabold text-white hover:bg-[#6D28D9] cursor-pointer"
                  >
                    <Copy className="h-3.5 w-3.5" /> Copy
                  </button>
                  <button
                    type="button"
                    onClick={() => handleWhatsAppShare(shareUrl, modalFolder.name)}
                    className="inline-flex items-center gap-1 rounded-xl bg-emerald-600 px-3 py-2 text-xs font-extrabold text-white hover:bg-emerald-700 cursor-pointer"
                  >
                    <Share2 className="h-3.5 w-3.5" /> WhatsApp
                  </button>
                </div>
              </div>
            ) : (
              <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-3.5 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-black text-emerald-950">
                    No Private Link — Live on Your Academy Web Page
                  </span>
                  {finalSubmitted && (
                    <span className="inline-flex items-center gap-1 text-[10px] font-extrabold text-emerald-700">
                      <CheckCircle2 className="h-3.5 w-3.5" /> Published &amp; Workspace Reset
                    </span>
                  )}
                </div>
                <p className="text-[11px] text-emerald-900">
                  Students &amp; institutes can access this test directly on your Academy Channel page. Share your channel page to grow traffic:
                </p>
                <div className="flex items-center gap-1.5">
                  <input
                    readOnly
                    value={academyPageUrl}
                    className="min-w-0 flex-1 rounded-xl border border-emerald-200 bg-white px-3 py-1.5 text-[11px] font-mono font-semibold text-emerald-950"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      void navigator.clipboard.writeText(academyPageUrl);
                      notify('ok', 'Academy Web Page link copied!');
                    }}
                    className="inline-flex items-center gap-1 rounded-xl bg-emerald-600 px-3 py-1.5 text-xs font-extrabold text-white hover:bg-emerald-700 cursor-pointer"
                  >
                    <Copy className="h-3.5 w-3.5" /> Copy Page
                  </button>
                </div>
              </div>
            )}

            {/* Auto-Generated 1:1 Social Promo Card (Instagram / Facebook / WhatsApp) */}
            <div className="rounded-2xl border border-[#D8C7FF] bg-gradient-to-br from-[#F5F0FF] to-white p-3.5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-xs font-black text-[#2E1065]">1:1 Social Promo Card (Auto-Generated)</p>
                  <p className="text-[10.5px] font-medium text-slate-600">
                    Includes Academy Logo, Name, Subject, Link &amp; MCQCast Branding — ready for Instagram, Facebook &amp; WhatsApp!
                  </p>
                </div>
                <label className="inline-flex items-center gap-1 rounded-xl border border-[#C4B5FD] bg-white px-2.5 py-1.5 text-[11px] font-extrabold text-[#6D28D9] hover:bg-[#EDE6FF] cursor-pointer">
                  <ImagePlus className="h-3.5 w-3.5" />
                  {promoTeacherPhotoUrl ? 'Change Photo' : '+ Teacher Photo'}
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (!file) return;
                      void readImageFileAsDataUrl(file, 480).then((url) => setPromoTeacherPhotoUrl(url));
                      e.target.value = '';
                    }}
                  />
                </label>
              </div>
              <div className="flex flex-col items-center gap-3 sm:flex-row sm:items-start">
                <div className="h-36 w-36 shrink-0 overflow-hidden rounded-2xl border border-[#D8C7FF] bg-[#1E1044] shadow-sm">
                  {promoCardDataUrl && !promoGenerating ? (
                    <img src={promoCardDataUrl} alt="1:1 Promo Card" className="h-full w-full object-cover" />
                  ) : (
                    <div className="grid h-full w-full place-items-center text-[10px] font-bold text-purple-200">
                      Generating 1:1...
                    </div>
                  )}
                </div>
                <div className="flex flex-1 flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={!promoCardDataUrl}
                    onClick={() => {
                      downloadPromoCardPng(promoCardDataUrl, `${modalFolder.name.replace(/[^a-z0-9]+/gi, '-')}-promo-1x1.png`);
                      notify('ok', '1:1 Promo Image downloaded!');
                    }}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#0B1942] px-3 py-2 text-[11px] font-extrabold text-white hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
                  >
                    <Download className="h-3.5 w-3.5" /> Download 1:1 PNG
                  </button>
                  <button
                    type="button"
                    disabled={!promoCardDataUrl}
                    onClick={() => {
                      const linkUrl = submitDistribution === 'private' ? shareUrl : academyPageUrl;
                      const caption = buildPromoCaption({
                        title: modalFolder.name,
                        academyName: academyName || 'My Coaching Academy',
                        teacherName,
                        subjectOrField: `${modalFolder.examLevel} · ${modalFolder.subject}`,
                        linkUrl,
                      });
                      void sharePromoOnInstagram(promoCardDataUrl, `${modalFolder.name.replace(/[^a-z0-9]+/gi, '-')}-insta.png`, caption);
                      notify('ok', '1:1 PNG downloaded & Instagram caption copied! Opening Instagram...');
                    }}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#E1306C] via-[#C13584] to-[#833AB4] px-3 py-2 text-[11px] font-extrabold text-white shadow-xs hover:opacity-95 disabled:opacity-50 cursor-pointer"
                  >
                    <Share2 className="h-3.5 w-3.5" /> Instagram
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const linkUrl = submitDistribution === 'private' ? shareUrl : academyPageUrl;
                      const caption = buildPromoCaption({
                        title: modalFolder.name,
                        academyName: academyName || 'My Coaching Academy',
                        teacherName,
                        subjectOrField: `${modalFolder.examLevel} · ${modalFolder.subject}`,
                        linkUrl,
                      });
                      sharePromoOnFacebook(linkUrl, caption);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#1877F2] px-3 py-2 text-[11px] font-extrabold text-white shadow-xs hover:opacity-95 cursor-pointer"
                  >
                    <Share2 className="h-3.5 w-3.5" /> Facebook
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const linkUrl = submitDistribution === 'private' ? shareUrl : academyPageUrl;
                      const caption = buildPromoCaption({
                        title: modalFolder.name,
                        academyName: academyName || 'My Coaching Academy',
                        teacherName,
                        subjectOrField: `${modalFolder.examLevel} · ${modalFolder.subject}`,
                        linkUrl,
                      });
                      sharePromoOnWhatsApp(caption);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#16A34A] px-3 py-2 text-[11px] font-extrabold text-white shadow-xs hover:bg-[#15803D] cursor-pointer"
                  >
                    <Share2 className="h-3.5 w-3.5" /> WhatsApp
                  </button>
                </div>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  setShowFinalSubmitModal(false);
                  setSubmittedFolderSnapshot(null);
                }}
                className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-bold text-slate-600 cursor-pointer"
              >
                {finalSubmitted ? 'Done & Create Next Test' : 'Close'}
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

      {/* ================= 6.5 IMPORT FROM GALLERY MODAL (TEST-LIST FIRST!) ================= */}
      {showGalleryModal && activeFolder && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-slate-900/60 p-4 backdrop-blur-xs">
          <div className="flex max-h-[88vh] w-full max-w-3xl flex-col rounded-3xl border border-[#D8C7FF] bg-white p-5 shadow-2xl">
            <div className="flex items-start justify-between gap-2 border-b border-slate-100 pb-3">
              <div>
                <p className="text-[11px] font-extrabold uppercase tracking-wider text-[#7C3AED]">
                  Import Questions from Gallery → {activeSection}
                </p>
                <h3 className="mt-0.5 text-base font-black text-[#0B1942]">
                  {gallerySelectedFolder
                    ? `Questions in "${gallerySelectedFolder.name}"`
                    : `Step 1: Select a Test to Pick Questions into "${activeFolder.name}"`}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowGalleryModal(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {!gallerySourceFolderId ? (
              /* STEP 1: Show ONLY the list of existing tests (zero questions dumped!) */
              <div className="mt-3 flex-1 space-y-2 overflow-y-auto pr-1">
                {galleryOtherFolders.length === 0 ? (
                  <div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50 p-8 text-center text-xs font-semibold text-slate-500">
                    No other tests available yet. Create chapter tests first to import questions from them!
                  </div>
                ) : (
                  galleryOtherFolders.map((f) => {
                    const qCount = questions.filter((q) => q.folderId === f.id).length;
                    return (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => {
                          setGallerySourceFolderId(f.id);
                          setGallerySearch('');
                        }}
                        className="flex w-full items-center justify-between gap-3 rounded-2xl border border-[#D8C7FF] bg-[#F5F0FF]/50 px-4 py-3 text-left transition hover:border-[#7C3AED] hover:bg-[#EDE6FF]/70 cursor-pointer"
                      >
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-xs font-black text-[#0B1942]">{f.name}</p>
                          <p className="mt-0.5 text-[11px] font-semibold text-slate-500">
                            {f.examLevel} · {f.subject}
                            {f.chapterName ? ` · ${f.chapterName}` : ''}
                          </p>
                        </div>
                        <span className="shrink-0 rounded-full bg-[#7C3AED] px-3 py-1 text-[11px] font-extrabold text-white">
                          {qCount} Qs →
                        </span>
                      </button>
                    );
                  })
                )}
              </div>
            ) : (
              /* STEP 2: Show ONLY the selected test's questions */
              <>
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setGallerySourceFolderId('');
                      setGallerySearch('');
                    }}
                    className="rounded-xl border border-[#D8C7FF] bg-[#F5F0FF] px-3 py-2 text-xs font-extrabold text-[#5B21B6] hover:bg-[#EDE6FF] cursor-pointer"
                  >
                    ← All Tests ({galleryOtherFolders.length})
                  </button>
                  <div className="flex min-w-[200px] flex-1 items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5">
                    <Search className="h-3.5 w-3.5 text-slate-400" />
                    <input
                      value={gallerySearch}
                      onChange={(e) => setGallerySearch(e.target.value)}
                      placeholder="Search inside this test..."
                      className="min-w-0 flex-1 bg-transparent text-xs font-semibold text-slate-800 focus:outline-none"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      const visIds = galleryVisibleQuestions.map((q) => q.id);
                      const allSelected = visIds.length > 0 && visIds.every((id) => gallerySelectedIds.includes(id));
                      setGallerySelectedIds(
                        allSelected
                          ? gallerySelectedIds.filter((id) => !visIds.includes(id))
                          : Array.from(new Set([...gallerySelectedIds, ...visIds])),
                      );
                    }}
                    className="rounded-xl border border-[#D8C7FF] bg-white px-3 py-2 text-xs font-extrabold text-[#7C3AED] hover:bg-[#F5F0FF] cursor-pointer"
                  >
                    {galleryVisibleQuestions.length > 0 && galleryVisibleQuestions.every((q) => gallerySelectedIds.includes(q.id))
                      ? 'Unselect Test'
                      : `Select All (${galleryVisibleQuestions.length})`}
                  </button>
                </div>

                <div className="mt-3 flex-1 space-y-2 overflow-y-auto pr-1">
                  {galleryVisibleQuestions.length === 0 ? (
                    <div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50 p-8 text-center text-xs font-semibold text-slate-500">
                      No questions found in this test.
                    </div>
                  ) : (
                    galleryVisibleQuestions.map((q, idx) => {
                      const checked = gallerySelectedIds.includes(q.id);
                      const parsed = parsePassageQuestion(q.questionText);
                      return (
                        <label
                          key={q.id}
                          className={`flex items-start gap-2.5 rounded-xl border p-3 transition cursor-pointer ${
                            checked ? 'border-[#7C3AED] bg-[#F5F0FF]/80' : 'border-slate-200 bg-white hover:bg-slate-50'
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={(e) => {
                              setGallerySelectedIds((prev) =>
                                e.target.checked ? [...prev, q.id] : prev.filter((id) => id !== q.id),
                              );
                            }}
                            className="mt-0.5 h-4 w-4 accent-[#7C3AED]"
                          />
                          <div className="min-w-0 flex-1">
                            {parsed.passageText && (
                              <span className="mb-1 inline-block rounded bg-indigo-100 px-1.5 py-0.5 text-[9.5px] font-extrabold text-indigo-800">
                                Passage: {parsed.passageTitle || 'Comprehension'}
                              </span>
                            )}
                            <p className="text-xs font-black text-[#0B1942]">
                              <span className="mr-1 text-[#7C3AED]">Q{idx + 1}.</span> {parsed.questionBody}
                            </p>
                            <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[10px] font-bold text-slate-500">
                              <span>{q.sectionName || 'Section A'}</span>
                              <span>· {q.options.length} Options</span>
                              <span>· Ans: {LETTERS[q.correctIndex] || 'A'}</span>
                            </div>
                          </div>
                        </label>
                      );
                    })
                  )}
                </div>
              </>
            )}

            <div className="mt-4 flex items-center justify-between gap-2 border-t border-slate-100 pt-3">
              <span className="text-xs font-extrabold text-[#6D28D9]">
                {gallerySelectedIds.length} question(s) selected → Target: {activeSection}
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowGalleryModal(false)}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-bold text-slate-600 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={busy || gallerySelectedIds.length === 0}
                  onClick={() => void handleImportFromGallery()}
                  className="rounded-xl bg-[#7C3AED] px-5 py-2 text-xs font-extrabold text-white shadow-xs hover:bg-[#6D28D9] disabled:opacity-50 cursor-pointer"
                >
                  {busy ? 'Importing...' : `Import ${gallerySelectedIds.length} to ${activeSection}`}
                </button>
              </div>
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
            {shuffledPreview.map((q, idx) => {
              const parsed = parsePassageQuestion(q.questionText);
              return (
                <div key={`${q.id}-${idx}`} className="rounded-xl border border-[#DCE6F5] bg-[#F8FAFE] p-3 text-xs space-y-1.5">
                  {parsed.passageText && (
                    <div className="rounded-lg border border-indigo-200 bg-indigo-50/80 p-2 text-[11px] text-indigo-950">
                      <p className="font-black text-indigo-900">{parsed.passageTitle || 'Comprehension Passage'}</p>
                      <p className="mt-0.5 whitespace-pre-line leading-relaxed text-slate-700">{parsed.passageText}</p>
                    </div>
                  )}
                  <p className="font-black text-[#0B1942]">
                    Q{idx + 1}. {parsed.questionBody}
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
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
