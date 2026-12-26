import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  FileText,
  Folder,
  ImagePlus,
  Layers,
  Loader2,
  Plus,
  Sparkles,
  Trash2,
  Upload,
  Wand2,
  X,
} from 'lucide-react';
import { apiRequest } from '../../api';
import { readImageFileAsDataUrl } from './mcqFormats';
import type { McqMartFolderItem } from './types';

export interface AiGeneratedMcqDraft {
  questionText: string;
  options: [string, string, string, string];
  correctIndex: number;
  explanation: string;
  difficulty: 'Easy' | 'Medium' | 'Hard';
  sectionName?: string;
}

interface AiSectionPlan {
  id: string;
  sectionName: string;
  subject: string;
  topic: string;
  count: string;
}

const DEFAULT_MULTI_SECTIONS: AiSectionPlan[] = [
  { id: 'sec-1', sectionName: 'Section A — Mathematics', subject: 'Mathematics', topic: 'Percentage, Ratio, Profit & Loss, Time & Work', count: '10' },
  { id: 'sec-2', sectionName: 'Section B — Reasoning', subject: 'Reasoning', topic: 'Coding-Decoding, Analogy, Series & Blood Relations', count: '10' },
  { id: 'sec-3', sectionName: 'Section C — English', subject: 'English', topic: 'Grammar, Synonyms, Antonyms & Error Detection', count: '10' },
  { id: 'sec-4', sectionName: 'Section D — General Knowledge', subject: 'General Knowledge', topic: 'Indian History, Polity, Geography & General Science', count: '10' },
];

interface CreateMcqByAiWorkspaceProps {
  courses: string[];
  subjects: string[];
  martFolders: McqMartFolderItem[];
  busy: boolean;
  onAddTaxonomy?: (kind: 'course' | 'subject', name: string) => Promise<void>;
  onCreateTestWithQuestions: (payload: {
    name: string;
    course: string;
    subject: string;
    language: string;
    durationMinutes: number;
    targetMartFolderId: string | null;
    questions: AiGeneratedMcqDraft[];
    silent?: boolean;
  }) => Promise<boolean>;
  notify: (kind: 'ok' | 'err', text: string) => void;
}

const QUESTION_COUNT_OPTIONS = [5, 10, 15, 20, 25, 30, 35, 50, 100, 150, 200] as const;
const SPLIT_PRESETS = [10, 20, 25, 30, 50] as const;

export const CreateMcqByAiWorkspace: React.FC<CreateMcqByAiWorkspaceProps> = ({
  courses,
  subjects,
  martFolders,
  busy,
  onAddTaxonomy,
  onCreateTestWithQuestions,
  notify,
}) => {
  const [localCourses, setLocalCourses] = useState<string[]>([]);
  const [localSubjects, setLocalSubjects] = useState<string[]>([]);
  const [addingCourse, setAddingCourse] = useState(false);
  const [newCourseInput, setNewCourseInput] = useState('');
  const [addingSubject, setAddingSubject] = useState(false);
  const [newSubjectInput, setNewSubjectInput] = useState('');

  const allCourses = useMemo(
    () => Array.from(new Set([...(courses.length ? courses : ['SSC', 'UPSC', 'School', 'Banking', 'Railway', 'NEET / JEE']), ...localCourses])),
    [courses, localCourses],
  );
  const allSubjects = useMemo(
    () => Array.from(new Set([...(subjects.length ? subjects : ['General Knowledge', 'Mathematics', 'Reasoning', 'English', 'Science']), ...localSubjects])),
    [subjects, localSubjects],
  );

  // Top Course / Subject / Test / Destination Folder
  const [course, setCourse] = useState(allCourses[0] || 'SSC');
  const [subject, setSubject] = useState(allSubjects[0] || 'General Knowledge');
  const [testName, setTestName] = useState('');
  const [targetMartFolderId, setTargetMartFolderId] = useState('');
  const [cascadeRootFolderId, setCascadeRootFolderId] = useState('');
  const [cascadeSubFolderId, setCascadeSubFolderId] = useState('');
  const [cascadeChapterFolderId, setCascadeChapterFolderId] = useState('');

  // 3 Source Modes: Topic/Notes | Image (Photocopy) | PDF Upload
  const [sourceMode, setSourceMode] = useState<'topic' | 'image' | 'pdf'>('topic');
  const [topic, setTopic] = useState('');
  const [notesText, setNotesText] = useState('');
  const [imageDataUrl, setImageDataUrl] = useState('');
  const [imageFileName, setImageFileName] = useState('');
  const [pdfDataUrl, setPdfDataUrl] = useState('');
  const [pdfFileName, setPdfFileName] = useState('');
  const [pdfSizeKb, setPdfSizeKb] = useState(0);

  // Section-Wise Generation Settings
  const [sectionMode, setSectionMode] = useState<'single' | 'multi'>('single');
  const [singleSectionName, setSingleSectionName] = useState('Section A');
  const [appendToDrafts, setAppendToDrafts] = useState(false);
  const [sectionPlans, setSectionPlans] = useState<AiSectionPlan[]>(DEFAULT_MULTI_SECTIONS);
  const [activeReviewSection, setActiveReviewSection] = useState<string>('ALL');
  const [selectedDraftIndices, setSelectedDraftIndices] = useState<number[]>([]);

  // Generation Settings
  const [questionType, setQuestionType] = useState<string>('Standard Conceptual MCQ');
  const [questionCount, setQuestionCount] = useState('10');
  const [durationMinutes, setDurationMinutes] = useState('10');
  const [difficulty, setDifficulty] = useState<'Easy' | 'Medium' | 'Hard' | 'Mixed'>('Medium');
  const [language, setLanguage] = useState<'English' | 'Hindi' | 'Bilingual'>('English');

  // Auto-Split Save Mode (1 Mega Test vs Equal Test Series Sets e.g. 25-25 Qs)
  const [saveMode, setSaveMode] = useState<'mega' | 'split'>('mega');
  const [splitSetSize, setSplitSetSize] = useState('25');

  useEffect(() => {
    const ids = new Set(martFolders.map((mf) => mf.id));
    if (cascadeRootFolderId && !ids.has(cascadeRootFolderId)) {
      setCascadeRootFolderId('');
      setCascadeSubFolderId('');
      setCascadeChapterFolderId('');
      setTargetMartFolderId('');
    } else if (cascadeSubFolderId && !ids.has(cascadeSubFolderId)) {
      setCascadeSubFolderId('');
      setCascadeChapterFolderId('');
      setTargetMartFolderId(cascadeRootFolderId);
    } else if (cascadeChapterFolderId && !ids.has(cascadeChapterFolderId)) {
      setCascadeChapterFolderId('');
      setTargetMartFolderId(cascadeSubFolderId || cascadeRootFolderId);
    }
  }, [martFolders, cascadeRootFolderId, cascadeSubFolderId, cascadeChapterFolderId]);

  const [generating, setGenerating] = useState(false);
  const [generatingStatus, setGeneratingStatus] = useState('');
  const [generateError, setGenerateError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [aiSource, setAiSource] = useState<'openai' | 'gemini' | 'smart_local' | null>(null);
  const [draftQuestions, setDraftQuestions] = useState<AiGeneratedMcqDraft[]>([]);

  const folderPaths = useMemo(() => {
    const byId = new Map(martFolders.map((f) => [f.id, f]));
    return martFolders.map((mf) => {
      const parts = [mf.name];
      let cur = mf.parentFolderId;
      const seen = new Set<string>([mf.id]);
      while (cur && !seen.has(cur)) {
        seen.add(cur);
        const parent = byId.get(cur);
        if (!parent) break;
        parts.unshift(parent.name);
        cur = parent.parentFolderId;
      }
      return { id: mf.id, label: parts.join(' / '), name: mf.name };
    });
  }, [martFolders]);

  const autoMatchedFolder = useMemo(() => {
    if (targetMartFolderId || !course.trim()) return null;
    const lc = course.trim().toLowerCase();
    return martFolders.find((f) => f.name.trim().toLowerCase() === lc) ?? null;
  }, [targetMartFolderId, course, martFolders]);

  const handleQuestionCountChange = (val: string) => {
    setQuestionCount(val);
    const parsed = Number(val);
    if (Number.isFinite(parsed) && parsed >= 1) {
      setDurationMinutes(String(Math.min(360, Math.round(parsed))));
    }
  };

  const handleImageFileSelect = async (file: File | undefined) => {
    if (!file) return;
    if (file.size > 6 * 1024 * 1024) {
      notify('err', 'Image size must be under 6 MB.');
      return;
    }
    try {
      const dataUrl = await readImageFileAsDataUrl(file, 1400);
      setImageDataUrl(dataUrl);
      setImageFileName(file.name);
      if (!testName.trim()) {
        const cleanBase = file.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim();
        if (cleanBase) setTestName(`${cleanBase} — Extracted Paper`.slice(0, 120));
      }
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Could not read image file.');
    }
  };

  const handlePdfFileSelect = (file: File | undefined) => {
    if (!file) return;
    if (!file.name.toLowerCase().endsWith('.pdf') && file.type !== 'application/pdf') {
      notify('err', 'Please upload a valid .pdf document.');
      return;
    }
    if (file.size > 7 * 1024 * 1024) {
      notify('err', 'PDF file must be under 7 MB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result ?? '');
      if (!result.startsWith('data:application/pdf;base64,')) {
        notify('err', 'Could not read PDF file as base64.');
        return;
      }
      setPdfDataUrl(result);
      setPdfFileName(file.name);
      setPdfSizeKb(Math.max(1, Math.round(file.size / 1024)));
      if (!testName.trim()) {
        const cleanBase = file.name.replace(/\.pdf$/i, '').replace(/[_-]+/g, ' ').trim();
        if (cleanBase) setTestName(`${cleanBase} — AI Test Series`.slice(0, 120));
      }
    };
    reader.onerror = () => notify('err', 'Failed to read PDF file.');
    reader.readAsDataURL(file);
  };

  const updateSectionPlan = (id: string, patch: Partial<AiSectionPlan>) => {
    setSectionPlans((prev) => prev.map((s) => (s.id === id ? { ...s, ...patch } : s)));
  };

  const addSectionPlan = () => {
    if (sectionPlans.length >= 8) return;
    const letter = String.fromCharCode(65 + sectionPlans.length);
    setSectionPlans((prev) => [
      ...prev,
      {
        id: `sec-${Date.now()}-${prev.length + 1}`,
        sectionName: `Section ${letter}`,
        subject: allSubjects[prev.length % allSubjects.length] || 'General Knowledge',
        topic: '',
        count: '10',
      },
    ]);
  };

  const removeSectionPlan = (id: string) => {
    if (sectionPlans.length <= 1) return;
    setSectionPlans((prev) => prev.filter((s) => s.id !== id));
  };

  const multiSectionTotalCount = useMemo(
    () => sectionPlans.reduce((sum, s) => sum + Math.max(1, Math.min(50, Math.floor(Number(s.count) || 10))), 0),
    [sectionPlans],
  );

  const handleGenerate = async (ev: React.FormEvent) => {
    ev.preventDefault();
    if (sectionMode === 'multi' && sourceMode === 'topic') {
      const validPlans = sectionPlans.filter((s) => s.sectionName.trim() && (s.topic.trim() || s.subject.trim()));
      if (validPlans.length === 0) {
        notify('err', 'Please fill at least 1 section with a Section Name and Subject/Topic.');
        return;
      }
      setGenerateError(null);
      setGenerating(true);
      const allGenerated: AiGeneratedMcqDraft[] = [];
      let lastSource: 'openai' | 'gemini' | 'smart_local' = 'gemini';
      const sectionErrors: string[] = [];
      try {
        for (let i = 0; i < validPlans.length; i += 1) {
          const sec = validPlans[i];
          const secCount = Math.max(1, Math.min(50, Math.floor(Number(sec.count) || 10)));
          setGeneratingStatus(`Generating Section ${i + 1}/${validPlans.length}: ${sec.sectionName} (${secCount} MCQs)...`);
          try {
            const res = await apiRequest<{
              source: 'openai' | 'gemini' | 'smart_local';
              questions: AiGeneratedMcqDraft[];
            }>('/api/mcq-studio/ai/generate-mcqs', {
              method: 'POST',
              body: JSON.stringify({
                sourceMode: 'topic',
                course: course.trim() || 'Competitive Exam',
                subject: sec.subject.trim() || subject.trim() || 'General',
                topic: sec.topic.trim() || `${sec.subject.trim() || sec.sectionName} important exam questions`,
                questionType,
                notesText: '',
                count: secCount,
                difficulty,
                language,
              }),
            });
            lastSource = res.source;
            const tagged = (res.questions ?? []).map((q) => ({
              ...q,
              sectionName: sec.sectionName.trim() || `Section ${String.fromCharCode(65 + i)}`,
            }));
            allGenerated.push(...tagged);
          } catch (secErr) {
            sectionErrors.push(`${sec.sectionName}: ${secErr instanceof Error ? secErr.message : 'failed'}`);
          }
        }
        if (allGenerated.length === 0) {
          const msg = sectionErrors.join(' | ') || 'AI MCQ generation failed for all sections.';
          setGenerateError(msg);
          notify('err', msg);
          return;
        }
        setDraftQuestions((prev) => (appendToDrafts && prev.length > 0 ? [...prev, ...allGenerated] : allGenerated));
        setSelectedDraftIndices([]);
        setActiveReviewSection('ALL');
        setAiSource(lastSource);
        setDurationMinutes(String(Math.min(360, allGenerated.length)));
        if (!testName.trim()) {
          setTestName(`${course.trim() || 'Mock'} — ${validPlans.length}-Section Full Test`.slice(0, 120));
        }
        if (sectionErrors.length > 0) {
          setGenerateError(`Some sections had issues: ${sectionErrors.join(' | ')}`);
        }
        notify(
          'ok',
          `Generated ${allGenerated.length} MCQs across ${validPlans.length} sections! Review, delete/edit any question, and save.`,
        );
      } finally {
        setGenerating(false);
        setGeneratingStatus('');
      }
      return;
    }

    if (sourceMode === 'image' && !imageDataUrl) {
      notify('err', 'Please upload a photocopy or question paper image first.');
      return;
    }
    if (sourceMode === 'pdf' && !pdfDataUrl) {
      notify('err', 'Please upload a PDF document first.');
      return;
    }
    if (sourceMode === 'topic' && !topic.trim() && !notesText.trim()) {
      notify('err', 'Please enter a Topic / Syllabus prompt or paste Study Notes.');
      return;
    }

    const reqCount = sourceMode === 'image' ? 200 : Math.max(1, Math.min(200, Number(questionCount) || 10));
    const targetSec = singleSectionName.trim() || 'Section A';
    setGenerateError(null);
    setGenerating(true);
    setGeneratingStatus(sourceMode === 'image' ? `Extracting into ${targetSec}...` : `Generating ${reqCount} MCQs for ${targetSec}...`);
    try {
      const res = await apiRequest<{
        source: 'openai' | 'gemini' | 'smart_local';
        questions: AiGeneratedMcqDraft[];
      }>('/api/mcq-studio/ai/generate-mcqs', {
        method: 'POST',
        body: JSON.stringify({
          sourceMode,
          course: course.trim() || 'Competitive Exam',
          subject: subject.trim() || 'General',
          topic: topic.trim(),
          questionType,
          notesText: sourceMode === 'topic' ? notesText.trim() : '',
          imageDataUrl: sourceMode === 'image' ? imageDataUrl : '',
          pdfDataUrl: sourceMode === 'pdf' ? pdfDataUrl : '',
          pdfFileName: sourceMode === 'pdf' ? pdfFileName : '',
          count: reqCount,
          difficulty,
          language,
        }),
      });
      const generated = (res.questions ?? []).map((q) => ({ ...q, sectionName: targetSec }));
      setDraftQuestions((prev) => (appendToDrafts && prev.length > 0 ? [...prev, ...generated] : generated));
      setSelectedDraftIndices([]);
      setActiveReviewSection('ALL');
      setAiSource(res.source);

      // Auto-scale duration for extracted/generated count
      if (generated.length > 0 && sourceMode === 'image') {
        setDurationMinutes(String(Math.min(360, generated.length)));
      }
      if (!testName.trim()) {
        const fallbackTitle =
          sourceMode === 'image'
            ? `${subject.trim()} — Extracted Paper`
            : sourceMode === 'pdf'
              ? `${pdfFileName.replace(/\.pdf$/i, '') || subject.trim()} — AI Test`
              : `${topic.trim() || subject.trim()} — AI Practice Test`;
        setTestName(fallbackTitle.slice(0, 120));
      }
      notify(
        'ok',
        appendToDrafts && draftQuestions.length > 0
          ? `Added ${generated.length} MCQs to "${targetSec}"! Review & save below.`
          : sourceMode === 'image'
            ? `Extracted ${generated.length} exact question(s) into "${targetSec}"! Review & save.`
            : res.source === 'openai'
              ? `ChatGPT generated ${generated.length} ${difficulty} MCQs (${targetSec})! Review or delete any question below.`
              : res.source === 'gemini'
                ? `Gemini AI generated ${generated.length} ${difficulty} MCQs (${targetSec})! Review or delete any question below.`
                : `Generated ${generated.length} structured draft MCQs! Review & save to your folder.`,
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'AI MCQ generation failed.';
      setGenerateError(msg);
      notify('err', msg);
    } finally {
      setGenerating(false);
      setGeneratingStatus('');
    }
  };

  const updateQuestion = (idx: number, patch: Partial<AiGeneratedMcqDraft>) => {
    setDraftQuestions((prev) => prev.map((q, i) => (i === idx ? { ...q, ...patch } : q)));
  };

  const updateOption = (qIdx: number, optIdx: number, value: string) => {
    setDraftQuestions((prev) =>
      prev.map((q, i) => {
        if (i !== qIdx) return q;
        const nextOpts = [...q.options] as [string, string, string, string];
        nextOpts[optIdx] = value;
        return { ...q, options: nextOpts };
      }),
    );
  };

  const removeQuestion = (idx: number) => {
    setDraftQuestions((prev) => prev.filter((_, i) => i !== idx));
    setSelectedDraftIndices((prev) =>
      prev.filter((i) => i !== idx).map((i) => (i > idx ? i - 1 : i)),
    );
  };

  const toggleSelectDraft = (idx: number) => {
    setSelectedDraftIndices((prev) => (prev.includes(idx) ? prev.filter((i) => i !== idx) : [...prev, idx]));
  };

  const removeSelectedQuestions = () => {
    if (selectedDraftIndices.length === 0) return;
    const toDelete = new Set(selectedDraftIndices);
    setDraftQuestions((prev) => prev.filter((_, i) => !toDelete.has(i)));
    setSelectedDraftIndices([]);
    notify('ok', `Deleted ${toDelete.size} selected question(s).`);
  };

  const removeSectionQuestions = (secName: string) => {
    setDraftQuestions((prev) => prev.filter((q) => (q.sectionName?.trim() || 'Section A') !== secName));
    setSelectedDraftIndices([]);
    setActiveReviewSection('ALL');
    notify('ok', `Removed all questions from "${secName}".`);
  };

  const draftSectionsSummary = useMemo(() => {
    const counts = new Map<string, number>();
    for (const q of draftQuestions) {
      const sec = q.sectionName?.trim() || 'Section A';
      counts.set(sec, (counts.get(sec) ?? 0) + 1);
    }
    return Array.from(counts.entries()).map(([name, count]) => ({ name, count }));
  }, [draftQuestions]);

  const splitBreakdown = useMemo(() => {
    const total = draftQuestions.length;
    const perSet = Math.max(1, Math.min(200, Math.floor(Number(splitSetSize) || 25)));
    if (total === 0) return { perSet, setCount: 0, chunks: [] as AiGeneratedMcqDraft[][] };
    const chunks: AiGeneratedMcqDraft[][] = [];
    for (let i = 0; i < total; i += perSet) {
      chunks.push(draftQuestions.slice(i, i + perSet));
    }
    return { perSet, setCount: chunks.length, chunks };
  }, [draftQuestions, splitSetSize]);

  const handleSaveTest = async () => {
    if (draftQuestions.length === 0) {
      notify('err', 'Generate at least 1 MCQ first.');
      return;
    }
    for (let i = 0; i < draftQuestions.length; i += 1) {
      const q = draftQuestions[i];
      if (!q.questionText.trim()) {
        notify('err', `Question #${i + 1} has empty question text. Please fill or remove it.`);
        return;
      }
      const nonEmptyOpts = q.options.filter((opt) => opt.trim().length > 0);
      if (nonEmptyOpts.length < 2) {
        notify('err', `Question #${i + 1} needs at least 2 non-empty options.`);
        return;
      }
      if (!q.options[q.correctIndex]?.trim()) {
        notify('err', `Question #${i + 1}'s selected correct answer option is empty.`);
        return;
      }
    }

    const finalName = testName.trim() || `${topic.trim() || subject.trim()} — AI Test`;
    const resolvedFolderId = targetMartFolderId || autoMatchedFolder?.id || null;
    const totalDuration = Math.max(1, Math.min(360, Number(durationMinutes) || draftQuestions.length));

    setSaving(true);
    try {
      if (saveMode === 'split' && splitBreakdown.chunks.length > 1) {
        let savedSets = 0;
        let savedTotalQs = 0;
        let cursor = 1;
        for (let idx = 0; idx < splitBreakdown.chunks.length; idx += 1) {
          const chunk = splitBreakdown.chunks[idx];
          const startQ = cursor;
          const endQ = cursor + chunk.length - 1;
          cursor += chunk.length;
          const setDuration = Math.max(
            1,
            Math.min(360, Math.round((totalDuration * chunk.length) / draftQuestions.length) || chunk.length),
          );
          const ok = await onCreateTestWithQuestions({
            name: `${finalName} — Set ${idx + 1} (Q${startQ}–Q${endQ})`,
            course: course.trim() || 'Competitive Exam',
            subject: subject.trim() || 'General',
            language,
            durationMinutes: setDuration,
            targetMartFolderId: resolvedFolderId,
            questions: chunk,
            silent: true,
          });
          if (ok) {
            savedSets += 1;
            savedTotalQs += chunk.length;
          }
        }
        if (savedSets > 0) {
          notify(
            'ok',
            `Saved ${savedSets} Test Series sets (${savedTotalQs} MCQs total) into the same folder & Test List!`,
          );
          setDraftQuestions([]);
          setTestName('');
          setTopic('');
          setNotesText('');
          setImageDataUrl('');
          setImageFileName('');
          setPdfDataUrl('');
          setPdfFileName('');
          setPdfSizeKb(0);
        }
      } else {
        const ok = await onCreateTestWithQuestions({
          name: finalName,
          course: course.trim() || 'Competitive Exam',
          subject: subject.trim() || 'General',
          language,
          durationMinutes: totalDuration,
          targetMartFolderId: resolvedFolderId,
          questions: draftQuestions,
        });
        if (ok) {
          setDraftQuestions([]);
          setTestName('');
          setTopic('');
          setNotesText('');
          setImageDataUrl('');
          setImageFileName('');
          setPdfDataUrl('');
          setPdfFileName('');
          setPdfSizeKb(0);
        }
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="mx-auto max-w-6xl space-y-5">
      {/* Hero Header */}
      <div className="overflow-hidden rounded-3xl border border-[#D8C7FF] bg-gradient-to-r from-[#0B1942] via-[#3B0764] to-[#6D28D9] p-5 text-white shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-[10px] font-black uppercase tracking-wider text-purple-100">
              <Sparkles className="h-3 w-3 text-amber-300" /> AI Test Series Engine
            </span>
            <h1 className="mt-2 text-2xl font-black tracking-tight sm:text-3xl">
              Create MCQ <span className="text-amber-300">by AI</span>
            </h1>
            <p className="mt-1 max-w-2xl text-xs font-medium text-purple-100/90">
              Select your Course &amp; Folder at the top, then generate up to 200 MCQs from a Topic, PDF Book, or Photocopy Image — and save as 1 Mega Test or auto-split into 25-25 Test Series sets.
            </p>
          </div>
          <div className="flex items-center gap-2 rounded-2xl bg-white/10 px-4 py-2.5 text-xs font-bold backdrop-blur-xs">
            <Wand2 className="h-4 w-4 text-amber-300" />
            <span>Up to 200 MCQs · Auto-Split Sets</span>
          </div>
        </div>
      </div>

      {/* Generator Form */}
      <form
        onSubmit={handleGenerate}
        className="rounded-3xl border border-[#D8C7FF] bg-white p-5 shadow-xs space-y-5"
      >
        {/* ================= STEP 1 (TOP): SELECT COURSE, SUBJECT & DESTINATION FOLDER ================= */}
        <div className="rounded-2xl border border-[#D8C7FF] bg-[#F5F0FF]/80 p-4 space-y-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#D8C7FF]/70 pb-2">
            <span className="text-xs font-black text-[#2E1065]">
              1. Select Course, Subject &amp; Destination Folder
            </span>
            <span className="text-[10.5px] font-bold text-[#6D28D9]">
              All generated tests &amp; split sets auto-save here
            </span>
          </div>

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {/* 1. Select Course */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label className="text-[11px] font-extrabold text-[#0B1942]">Select Course *</label>
                <button
                  type="button"
                  onClick={() => setAddingCourse((v) => !v)}
                  className="text-[10px] font-extrabold text-[#7C3AED] hover:underline cursor-pointer"
                >
                  {addingCourse ? 'Close' : '+ Add Course'}
                </button>
              </div>
              <select
                value={allCourses.includes(course) ? course : allCourses[0] || ''}
                onChange={(e) => setCourse(e.target.value)}
                className="w-full rounded-xl border border-[#C7DAFA] bg-white px-3 py-2 text-xs font-bold text-[#0B1942] focus:border-[#7C3AED] focus:outline-none"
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
                    placeholder="New Course (e.g. Sainik School)"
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
                      setCourse(trimmed);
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

            {/* 2. Select Subject */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label className="text-[11px] font-extrabold text-[#0B1942]">Select Subject *</label>
                <button
                  type="button"
                  onClick={() => setAddingSubject((v) => !v)}
                  className="text-[10px] font-extrabold text-[#1D5CE5] hover:underline cursor-pointer"
                >
                  {addingSubject ? 'Close' : '+ Add Subject'}
                </button>
              </div>
              <select
                value={allSubjects.includes(subject) ? subject : allSubjects[0] || ''}
                onChange={(e) => setSubject(e.target.value)}
                className="w-full rounded-xl border border-[#C7DAFA] bg-white px-3 py-2 text-xs font-bold text-[#0B1942] focus:border-[#7C3AED] focus:outline-none"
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
                      else setLocalSubjects((prev) => (prev.includes(trimmed) ? prev : [...prev, trimmed]));
                      setSubject(trimmed);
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

            {/* 3. Test / Series Name */}
            <div className="space-y-1.5">
              <label className="block text-[11px] font-extrabold text-[#0B1942]">Test / Series Base Name</label>
              <input
                type="text"
                value={testName}
                onChange={(e) => setTestName(e.target.value)}
                placeholder="e.g. Indian Polity — Mega Series"
                className="w-full rounded-xl border border-[#C7DAFA] bg-white px-3 py-2 text-xs font-bold text-[#0B1942] focus:border-[#7C3AED] focus:outline-none"
              />
            </div>
          </div>

          {/* Cascading Destination Folder (Course -> Subject -> Chapter) */}
          {(() => {
            const rootFolders = martFolders.filter((mf) => !mf.parentFolderId);
            const subFolders = cascadeRootFolderId
              ? martFolders.filter((mf) => mf.parentFolderId === cascadeRootFolderId)
              : [];
            const chapterFolders = cascadeSubFolderId
              ? martFolders.filter((mf) => mf.parentFolderId === cascadeSubFolderId)
              : [];
            const selectedPath = folderPaths.find((fp) => fp.id === targetMartFolderId)?.label || '';
            return (
              <div className="space-y-2 rounded-xl border border-[#D8C7FF] bg-white p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="text-[11px] font-extrabold text-[#0B1942]">
                    Destination Folder (Course &rarr; Subject &rarr; Chapter)
                  </label>
                  {selectedPath ? (
                    <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[10px] font-extrabold text-emerald-800">
                      Saving in: {selectedPath}
                    </span>
                  ) : autoMatchedFolder ? (
                    <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[10px] font-extrabold text-emerald-800">
                      Auto-linked: {autoMatchedFolder.name}
                    </span>
                  ) : null}
                </div>
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                  <select
                    value={cascadeRootFolderId}
                    onChange={(e) => {
                      const nextRoot = e.target.value;
                      setCascadeRootFolderId(nextRoot);
                      setCascadeSubFolderId('');
                      setCascadeChapterFolderId('');
                      setTargetMartFolderId(nextRoot);
                    }}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-bold text-[#0B1942] focus:border-[#7C3AED] focus:bg-white focus:outline-none"
                  >
                    <option value="">
                      {autoMatchedFolder ? `Auto: ${autoMatchedFolder.name}` : '-- Select Course Folder --'}
                    </option>
                    {rootFolders.map((mf) => (
                      <option key={mf.id} value={mf.id}>
                        {mf.name}
                      </option>
                    ))}
                  </select>

                  <select
                    value={cascadeSubFolderId}
                    disabled={!cascadeRootFolderId || subFolders.length === 0}
                    onChange={(e) => {
                      const nextSub = e.target.value;
                      setCascadeSubFolderId(nextSub);
                      setCascadeChapterFolderId('');
                      setTargetMartFolderId(nextSub || cascadeRootFolderId);
                    }}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-bold text-[#0B1942] focus:border-[#7C3AED] focus:bg-white focus:outline-none disabled:bg-slate-100 disabled:text-slate-400"
                  >
                    <option value="">
                      {!cascadeRootFolderId
                        ? 'Select Course first'
                        : subFolders.length === 0
                          ? 'No Subject sub-folders'
                          : '-- Course Root --'}
                    </option>
                    {subFolders.map((mf) => (
                      <option key={mf.id} value={mf.id}>
                        {mf.name}
                      </option>
                    ))}
                  </select>

                  <select
                    value={cascadeChapterFolderId}
                    disabled={!cascadeSubFolderId || chapterFolders.length === 0}
                    onChange={(e) => {
                      const nextCh = e.target.value;
                      setCascadeChapterFolderId(nextCh);
                      setTargetMartFolderId(nextCh || cascadeSubFolderId || cascadeRootFolderId);
                    }}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-bold text-[#0B1942] focus:border-[#7C3AED] focus:bg-white focus:outline-none disabled:bg-slate-100 disabled:text-slate-400"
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
            );
          })()}
        </div>

        {/* ================= STEP 2: SOURCE MODE TABS (TOPIC / IMAGE PHOTOCOPY / PDF) ================= */}
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            {(
              [
                { id: 'topic', label: 'Topic / Class Notes', icon: Sparkles },
                { id: 'image', label: 'Upload Image (Photocopy / Paper)', icon: ImagePlus },
                { id: 'pdf', label: 'Upload PDF Book / Notes', icon: FileText },
              ] as const
            ).map((tabItem) => {
              const Icon = tabItem.icon;
              const active = sourceMode === tabItem.id;
              return (
                <button
                  key={tabItem.id}
                  type="button"
                  onClick={() => setSourceMode(tabItem.id)}
                  className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-extrabold transition cursor-pointer ${
                    active
                      ? 'border-[#7C3AED] bg-[#7C3AED] text-white shadow-xs'
                      : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-[#F5F0FF]'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" /> {tabItem.label}
                </button>
              );
            })}
          </div>

          {sourceMode === 'image' && (
            <div className="rounded-2xl border border-indigo-200 bg-indigo-50/50 p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-xs font-black text-indigo-950">
                    Photocopy / Question Paper Image &rarr; Exact MCQ Extraction
                  </p>
                  <p className="text-[11px] font-semibold text-indigo-800/85">
                    Upload a clear photo or scan of any paper/copy. AI extracts ONLY the exact questions visible inside the image (no extra made-up questions).
                  </p>
                </div>
                <label className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-extrabold text-white shadow-xs hover:bg-indigo-700 cursor-pointer">
                  <Upload className="h-3.5 w-3.5" />
                  {imageDataUrl ? 'Change Image' : 'Upload Paper Photo'}
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => {
                      void handleImageFileSelect(e.target.files?.[0]);
                      e.target.value = '';
                    }}
                  />
                </label>
              </div>
              {imageDataUrl && (
                <div className="flex flex-wrap items-center gap-3 rounded-xl border border-indigo-200 bg-white p-2.5">
                  <img
                    src={imageDataUrl}
                    alt="Uploaded paper preview"
                    className="h-24 w-24 rounded-lg border border-slate-200 object-cover"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-black text-[#0B1942]">{imageFileName || 'Uploaded Image'}</p>
                    <p className="mt-0.5 text-[11px] font-semibold text-emerald-700">
                      Ready for exact OCR &amp; question extraction
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setImageDataUrl('');
                      setImageFileName('');
                    }}
                    className="rounded-lg border border-rose-200 bg-rose-50 p-1.5 text-rose-600 hover:bg-rose-100 cursor-pointer"
                    title="Remove image"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              )}
              <input
                type="text"
                value={topic}
                onChange={(e) => setTopic(e.target.value)}
                placeholder="Optional note (e.g. Extract Q.1 to Q.20 only, or ignore rough notes)"
                className="w-full rounded-xl border border-indigo-200 bg-white px-3 py-2 text-xs font-semibold text-[#0B1942] focus:border-indigo-500 focus:outline-none"
              />
            </div>
          )}

          {sourceMode === 'pdf' && (
            <div className="rounded-2xl border border-emerald-200 bg-emerald-50/50 p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-xs font-black text-emerald-950">
                    Upload PDF Study Material / Question Bank (5 to 200 MCQs)
                  </p>
                  <p className="text-[11px] font-semibold text-emerald-800/85">
                    Upload a PDF chapter or notes (max 7 MB), select 5 to 200 questions &amp; Easy/Medium/Hard difficulty, then split into equal sets if needed.
                  </p>
                </div>
                <label className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-extrabold text-white shadow-xs hover:bg-emerald-700 cursor-pointer">
                  <Upload className="h-3.5 w-3.5" />
                  {pdfDataUrl ? 'Change PDF' : 'Upload PDF File'}
                  <input
                    type="file"
                    accept="application/pdf,.pdf"
                    className="hidden"
                    onChange={(e) => {
                      handlePdfFileSelect(e.target.files?.[0]);
                      e.target.value = '';
                    }}
                  />
                </label>
              </div>
              {pdfDataUrl && (
                <div className="flex items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-white px-3.5 py-2.5">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <FileText className="h-5 w-5 shrink-0 text-emerald-600" />
                    <div className="min-w-0">
                      <p className="truncate text-xs font-black text-[#0B1942]">{pdfFileName}</p>
                      <p className="text-[10.5px] font-bold text-emerald-700">{pdfSizeKb} KB · Ready for AI MCQ Generation</p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setPdfDataUrl('');
                      setPdfFileName('');
                      setPdfSizeKb(0);
                    }}
                    className="rounded-lg border border-rose-200 bg-rose-50 p-1.5 text-rose-600 hover:bg-rose-100 cursor-pointer"
                    title="Remove PDF"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              )}
              <input
                type="text"
                value={topic}
                onChange={(e) => setTopic(e.target.value)}
                placeholder="Optional focus inside PDF (e.g. Focus on Chapter 3 formulas and PYQ traps)"
                className="w-full rounded-xl border border-emerald-200 bg-white px-3 py-2 text-xs font-semibold text-[#0B1942] focus:border-emerald-500 focus:outline-none"
              />
            </div>
          )}

          {/* Section Mode Selector (Single Section vs Section-Wise 4+ Sections) */}
          <div className="rounded-2xl border border-[#D8C7FF] bg-[#FAF7FF] p-3.5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[11px] font-black text-[#2E1065]">Section Mode:</span>
                <button
                  type="button"
                  onClick={() => setSectionMode('single')}
                  className={`rounded-xl border px-3 py-1.5 text-[11px] font-extrabold transition cursor-pointer ${
                    sectionMode === 'single'
                      ? 'border-[#7C3AED] bg-[#7C3AED] text-white shadow-xs'
                      : 'border-[#D8C7FF] bg-white text-[#2E1065] hover:bg-[#F5F0FF]'
                  }`}
                >
                  Single Section
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSectionMode('multi');
                    setSourceMode('topic');
                  }}
                  className={`inline-flex items-center gap-1 rounded-xl border px-3 py-1.5 text-[11px] font-extrabold transition cursor-pointer ${
                    sectionMode === 'multi'
                      ? 'border-[#7C3AED] bg-[#7C3AED] text-white shadow-xs'
                      : 'border-[#D8C7FF] bg-white text-[#2E1065] hover:bg-[#F5F0FF]'
                  }`}
                >
                  <Layers className="h-3.5 w-3.5" />
                  Section-Wise (4 Sections / Multi)
                </button>
              </div>
              {draftQuestions.length > 0 && (
                <label className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[11px] font-extrabold text-emerald-800 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={appendToDrafts}
                    onChange={(e) => setAppendToDrafts(e.target.checked)}
                    className="h-3.5 w-3.5 accent-emerald-600"
                  />
                  Append to existing {draftQuestions.length} MCQs
                </label>
              )}
            </div>

            {sectionMode === 'single' ? (
              <div className="flex flex-wrap items-center gap-2">
                <label className="text-[11px] font-extrabold text-[#0B1942]">Section Name:</label>
                <input
                  type="text"
                  value={singleSectionName}
                  onChange={(e) => setSingleSectionName(e.target.value)}
                  placeholder="e.g. Section A — Mathematics"
                  className="min-w-[180px] flex-1 rounded-xl border border-[#C7DAFA] bg-white px-3 py-1.5 text-xs font-bold text-[#0B1942] focus:border-[#7C3AED] focus:outline-none"
                />
                <div className="flex flex-wrap items-center gap-1">
                  {['Section A', 'Section B', 'Section C', 'Section D'].map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setSingleSectionName(preset)}
                      className={`rounded-lg border px-2 py-1 text-[10px] font-extrabold cursor-pointer ${
                        singleSectionName === preset
                          ? 'border-[#7C3AED] bg-[#7C3AED] text-white'
                          : 'border-slate-200 bg-white text-slate-600 hover:bg-[#F5F0FF]'
                      }`}
                    >
                      {preset}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <div className="space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-[11px] font-semibold text-[#4C1D95]">
                    Configure all sections below — AI will generate MCQs for each section automatically and tag them section-wise.
                  </p>
                  <div className="flex items-center gap-2">
                    <span className="rounded-full border border-[#D8C7FF] bg-white px-2.5 py-0.5 text-[10.5px] font-black text-[#6D28D9]">
                      {sectionPlans.length} Sections · {multiSectionTotalCount} Total MCQs
                    </span>
                    <button
                      type="button"
                      onClick={addSectionPlan}
                      disabled={sectionPlans.length >= 8}
                      className="inline-flex items-center gap-1 rounded-lg bg-[#7C3AED] px-2.5 py-1 text-[10.5px] font-extrabold text-white hover:bg-[#6D28D9] disabled:opacity-50 cursor-pointer"
                    >
                      <Plus className="h-3 w-3" /> Add Section
                    </button>
                  </div>
                </div>

                <datalist id="ai-section-subjects-list">
                  {allSubjects.map((s) => (
                    <option key={s} value={s} />
                  ))}
                </datalist>

                <div className="space-y-2">
                  {sectionPlans.map((sec, sIdx) => (
                    <div
                      key={sec.id}
                      className="grid grid-cols-1 gap-2 rounded-xl border border-[#D8C7FF]/80 bg-white p-2.5 sm:grid-cols-12 sm:items-center"
                    >
                      <div className="sm:col-span-3">
                        <label className="block text-[9.5px] font-extrabold uppercase text-slate-500">
                          Section {sIdx + 1} Name
                        </label>
                        <input
                          type="text"
                          value={sec.sectionName}
                          onChange={(e) => updateSectionPlan(sec.id, { sectionName: e.target.value })}
                          placeholder={`Section ${String.fromCharCode(65 + sIdx)}`}
                          className="mt-0.5 w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-bold text-[#0B1942] focus:border-[#7C3AED] focus:bg-white focus:outline-none"
                        />
                      </div>
                      <div className="sm:col-span-2">
                        <label className="block text-[9.5px] font-extrabold uppercase text-slate-500">
                          Subject
                        </label>
                        <input
                          type="text"
                          list="ai-section-subjects-list"
                          value={sec.subject}
                          onChange={(e) => updateSectionPlan(sec.id, { subject: e.target.value })}
                          placeholder="Subject"
                          className="mt-0.5 w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-bold text-[#0B1942] focus:border-[#7C3AED] focus:bg-white focus:outline-none"
                        />
                      </div>
                      <div className="sm:col-span-5">
                        <label className="block text-[9.5px] font-extrabold uppercase text-slate-500">
                          Topic / Syllabus
                        </label>
                        <input
                          type="text"
                          value={sec.topic}
                          onChange={(e) => updateSectionPlan(sec.id, { topic: e.target.value })}
                          placeholder="e.g. Algebra, Geometry, Trigonometry"
                          className="mt-0.5 w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-semibold text-slate-800 focus:border-[#7C3AED] focus:bg-white focus:outline-none"
                        />
                      </div>
                      <div className="flex items-end gap-1.5 sm:col-span-2">
                        <div className="flex-1">
                          <label className="block text-[9.5px] font-extrabold uppercase text-slate-500">
                            MCQs
                          </label>
                          <input
                            type="number"
                            min={1}
                            max={50}
                            value={sec.count}
                            onChange={(e) => updateSectionPlan(sec.id, { count: e.target.value })}
                            className="mt-0.5 w-full rounded-lg border border-slate-200 bg-slate-50 px-2 py-1.5 text-center text-xs font-black text-[#0B1942] focus:border-[#7C3AED] focus:bg-white focus:outline-none"
                          />
                        </div>
                        <button
                          type="button"
                          onClick={() => removeSectionPlan(sec.id)}
                          disabled={sectionPlans.length <= 1}
                          className="mb-0.5 rounded-lg border border-rose-200 bg-rose-50 p-1.5 text-rose-600 hover:bg-rose-100 disabled:opacity-40 cursor-pointer"
                          title="Remove section"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {sourceMode === 'topic' && sectionMode === 'single' && (
            <div className="space-y-3">
              <div className="space-y-1">
                <label className="block text-[11px] font-extrabold text-[#0B1942]">
                  Topic / Chapter / Syllabus Prompt *
                </label>
                <input
                  type="text"
                  value={topic}
                  onChange={(e) => setTopic(e.target.value)}
                  placeholder="e.g. Articles 12 to 35 Fundamental Rights with PYQ-style tricky questions"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-bold text-[#0B1942] focus:border-[#7C3AED] focus:bg-white focus:outline-none"
                />
              </div>
              <div className="space-y-1">
                <label className="block text-[11px] font-extrabold text-[#0B1942]">
                  Optional: Paste Class Notes / Chapter Paragraph (Notes &rarr; MCQ)
                </label>
                <textarea
                  rows={3}
                  value={notesText}
                  onChange={(e) => setNotesText(e.target.value)}
                  placeholder="Paste study notes, NCERT paragraph, or current affairs bullet points here..."
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs font-medium text-slate-800 focus:border-[#7C3AED] focus:bg-white focus:outline-none"
                />
              </div>
            </div>
          )}
        </div>

        {/* ================= STEP 3: QUESTION COUNT (5–200), AUTO-SCALING TIMER, DIFFICULTY & TYPE ================= */}
        <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-5 border-t border-slate-100 pt-4">
          {sectionMode === 'multi' && sourceMode === 'topic' ? (
            <div className="space-y-1">
              <label className="block text-[11px] font-extrabold text-[#0B1942]">Section-Wise Total</label>
              <div className="rounded-xl border border-[#D8C7FF] bg-[#F5F0FF] px-3 py-2 text-[11px] font-black text-[#5B21B6]">
                {multiSectionTotalCount} MCQs · {sectionPlans.length} Sections
              </div>
            </div>
          ) : sourceMode !== 'image' ? (
            <div className="space-y-1">
              <div className="flex items-center justify-between">
                <label className="block text-[11px] font-extrabold text-[#0B1942]">No. of Questions</label>
                <span className="text-[9.5px] font-bold text-emerald-700">Up to 200</span>
              </div>
              <select
                value={questionCount}
                onChange={(e) => handleQuestionCountChange(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs font-bold text-[#0B1942]"
              >
                {QUESTION_COUNT_OPTIONS.map((n) => (
                  <option key={n} value={String(n)}>
                    {n} MCQs
                  </option>
                ))}
              </select>
            </div>
          ) : (
            <div className="space-y-1">
              <label className="block text-[11px] font-extrabold text-[#0B1942]">Question Count</label>
              <div className="rounded-xl border border-indigo-200 bg-indigo-50 px-3 py-2 text-[11px] font-extrabold text-indigo-900">
                Auto (Exact from Image)
              </div>
            </div>
          )}

          <div className="space-y-1">
            <div className="flex items-center justify-between">
              <label className="block text-[11px] font-extrabold text-[#0B1942]">Auto Timer (min)</label>
              <span className="text-[9.5px] font-bold text-emerald-700">1 Q = 1 min</span>
            </div>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setDurationMinutes(String(Math.max(1, (Number(durationMinutes) || 10) - 10)))}
                className="rounded-lg border border-[#BFD5FA] bg-white px-2 py-2 text-[10px] font-black text-[#1D5CE5] hover:bg-[#EEF5FF] cursor-pointer"
              >
                -10
              </button>
              <input
                type="number"
                min={1}
                max={360}
                value={durationMinutes}
                onChange={(e) => setDurationMinutes(e.target.value)}
                className="w-full min-w-0 rounded-xl border border-slate-200 bg-slate-50 px-2 py-2 text-center text-xs font-bold text-[#0B1942]"
              />
              <button
                type="button"
                onClick={() => setDurationMinutes(String(Math.min(360, (Number(durationMinutes) || 10) + 10)))}
                className="rounded-lg border border-[#BFD5FA] bg-white px-2 py-2 text-[10px] font-black text-[#1D5CE5] hover:bg-[#EEF5FF] cursor-pointer"
              >
                +10
              </button>
            </div>
          </div>

          <div className="space-y-1">
            <label className="block text-[11px] font-extrabold text-[#0B1942]">Difficulty</label>
            <select
              value={difficulty}
              onChange={(e) => setDifficulty(e.target.value as 'Easy' | 'Medium' | 'Hard' | 'Mixed')}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs font-bold text-[#0B1942]"
            >
              <option value="Easy">Easy (Strictly Easy)</option>
              <option value="Medium">Medium (Exam Standard)</option>
              <option value="Hard">Hard (Advanced / Tricky)</option>
              <option value="Mixed">Mixed (Balanced)</option>
            </select>
          </div>

          <div className="space-y-1">
            <label className="block text-[11px] font-extrabold text-[#0B1942]">Language</label>
            <select
              value={language}
              onChange={(e) => setLanguage(e.target.value as 'English' | 'Hindi' | 'Bilingual')}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs font-bold text-[#0B1942]"
            >
              <option value="English">English</option>
              <option value="Hindi">Hindi</option>
              <option value="Bilingual">Bilingual</option>
            </select>
          </div>

          <div className="space-y-1">
            <label className="block text-[11px] font-extrabold text-[#0B1942]">Question Type</label>
            <select
              value={questionType}
              onChange={(e) => setQuestionType(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs font-bold text-[#0B1942]"
            >
              <option value="Standard Conceptual MCQ">Standard MCQ</option>
              <option value="Numerical / Problem Solving">Numerical / Math</option>
              <option value="Assertion & Reason">Assertion &amp; Reason</option>
              <option value="Statement-Based (I & II)">Statement (I &amp; II)</option>
              <option value="Fill in the Blank">Fill in the Blank</option>
              <option value="Previous Year (PYQ) Style">PYQ Style</option>
              <option value="Mixed Exam Pattern">Mixed Pattern</option>
            </select>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <p className="text-[11px] font-semibold text-slate-500">
            {autoMatchedFolder && !targetMartFolderId ? (
              <span className="inline-flex items-center gap-1 text-emerald-700 font-bold">
                <Folder className="h-3.5 w-3.5" /> Auto-linked to folder &quot;{autoMatchedFolder.name}&quot; + Test List
              </span>
            ) : (
              'Large requests (100–200 MCQs) generate in smart parallel batches and can be auto-split into 25-25 sets.'
            )}
          </p>
          <button
            type="submit"
            disabled={generating || busy}
            className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#7C3AED] to-[#1D5CE5] px-5 py-2.5 text-xs font-black text-white shadow-sm hover:brightness-105 disabled:opacity-60 cursor-pointer"
          >
            {generating ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                {generatingStatus ||
                  (sourceMode === 'image'
                    ? 'Extracting Questions from Image...'
                    : `Generating ${questionCount} MCQs...`)}
              </>
            ) : (
              <>
                <Sparkles className="h-4 w-4" />
                {sectionMode === 'multi' && sourceMode === 'topic'
                  ? `Generate ${multiSectionTotalCount} MCQs (${sectionPlans.length} Sections)`
                  : sourceMode === 'image'
                    ? 'Extract Exact MCQs from Image'
                    : sourceMode === 'pdf'
                      ? `Generate ${questionCount} MCQs from PDF`
                      : `Generate ${questionCount} MCQs by AI`}
              </>
            )}
          </button>
        </div>
        {generateError && (
          <div className="mt-3 flex items-start justify-between gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-[11.5px] font-semibold text-rose-800">
            <span>{generateError}</span>
            <button
              type="button"
              onClick={() => setGenerateError(null)}
              className="shrink-0 rounded-md p-0.5 text-rose-500 hover:bg-rose-100 hover:text-rose-700 cursor-pointer"
              aria-label="Dismiss error"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}
      </form>

      {/* Editable AI Generated Questions Preview + Mega Test / Split into Equal Sets */}
      {draftQuestions.length > 0 && (
        <div className="rounded-3xl border border-[#D8C7FF] bg-white p-5 shadow-xs space-y-4">
          {/* Auto-Split / Mega Test Selector Card */}
          <div className="rounded-2xl border border-emerald-200 bg-emerald-50/60 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Layers className="h-4 w-4 text-emerald-700" />
                <h3 className="text-xs font-black text-emerald-950">
                  Save Mode: 1 Mega Test OR Auto-Split into Equal Test Series Sets
                </h3>
              </div>
              <span className="inline-flex items-center gap-1 rounded-full bg-white border border-emerald-200 px-2.5 py-0.5 text-[10.5px] font-extrabold text-emerald-800">
                <Clock className="h-3 w-3" /> {draftQuestions.length} Total MCQs · {durationMinutes} min total
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setSaveMode('mega')}
                className={`rounded-xl border px-3.5 py-2 text-xs font-extrabold transition cursor-pointer ${
                  saveMode === 'mega'
                    ? 'border-emerald-600 bg-emerald-600 text-white shadow-xs'
                    : 'border-emerald-200 bg-white text-emerald-900 hover:bg-emerald-100/60'
                }`}
              >
                1 Mega Test ({draftQuestions.length} Qs)
              </button>
              <button
                type="button"
                onClick={() => setSaveMode('split')}
                className={`rounded-xl border px-3.5 py-2 text-xs font-extrabold transition cursor-pointer ${
                  saveMode === 'split'
                    ? 'border-[#7C3AED] bg-[#7C3AED] text-white shadow-xs'
                    : 'border-emerald-200 bg-white text-emerald-900 hover:bg-[#F5F0FF]'
                }`}
              >
                Split into Equal Sets (Test Series)
              </button>
            </div>

            {saveMode === 'split' && (
              <div className="flex flex-wrap items-center gap-2 rounded-xl border border-[#D8C7FF] bg-white p-3">
                <span className="text-[11px] font-extrabold text-[#0B1942]">Questions per Set:</span>
                {SPLIT_PRESETS.map((sz) => (
                  <button
                    key={sz}
                    type="button"
                    onClick={() => setSplitSetSize(String(sz))}
                    className={`rounded-lg border px-2.5 py-1 text-[11px] font-black cursor-pointer ${
                      Number(splitSetSize) === sz
                        ? 'border-[#7C3AED] bg-[#7C3AED] text-white'
                        : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-[#F5F0FF]'
                    }`}
                  >
                    {sz} Qs
                  </button>
                ))}
                <input
                  type="number"
                  min={1}
                  max={200}
                  value={splitSetSize}
                  onChange={(e) => setSplitSetSize(e.target.value)}
                  className="w-16 rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-center text-xs font-black text-[#0B1942]"
                  title="Custom questions per set"
                />
                <span className="ml-auto rounded-full bg-[#F5F0FF] border border-[#D8C7FF] px-3 py-1 text-[11px] font-black text-[#5B21B6]">
                  {draftQuestions.length} Qs &rarr; {splitBreakdown.setCount} Test{splitBreakdown.setCount === 1 ? '' : 's'} (auto-saved in same folder)
                </span>
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
            <div>
              <h2 className="text-base font-black text-[#0B1942]">
                Review &amp; Edit Generated MCQs ({draftQuestions.length})
              </h2>
              <p className="text-[11px] font-semibold text-slate-500">
                {aiSource === 'openai'
                  ? 'Powered by ChatGPT (OpenAI) — edit, reassign section, or delete any question before saving.'
                  : aiSource === 'gemini'
                    ? 'Powered by Gemini AI — edit, reassign section, or delete any question before saving.'
                    : 'Smart Draft Mode — edit, reassign section, or delete any question before saving.'}
              </p>
            </div>
            <button
              type="button"
              disabled={saving || busy}
              onClick={() => void handleSaveTest()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-5 py-2.5 text-xs font-black text-white shadow-xs hover:bg-emerald-700 disabled:opacity-60 cursor-pointer"
            >
              {saving ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" /> Saving...
                </>
              ) : saveMode === 'split' && splitBreakdown.setCount > 1 ? (
                <>
                  <CheckCircle2 className="h-4 w-4" /> Save {splitBreakdown.setCount} Sets ({draftQuestions.length} Qs)
                </>
              ) : (
                <>
                  <CheckCircle2 className="h-4 w-4" /> Save Mega Test ({draftQuestions.length} Qs)
                </>
              )}
            </button>
          </div>

          {/* Section Filter Tabs + Bulk Delete Toolbar */}
          {(() => {
            const visibleEntries = draftQuestions
              .map((q, idx) => ({ q, idx }))
              .filter(
                ({ q }) =>
                  activeReviewSection === 'ALL' ||
                  (q.sectionName?.trim() || 'Section A') === activeReviewSection,
              );
            const allVisibleSelected =
              visibleEntries.length > 0 &&
              visibleEntries.every(({ idx }) => selectedDraftIndices.includes(idx));

            return (
              <>
                <div className="space-y-2.5">
                  {draftSectionsSummary.length > 0 && (
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setActiveReviewSection('ALL')}
                        className={`rounded-xl border px-3 py-1.5 text-[11px] font-extrabold transition cursor-pointer ${
                          activeReviewSection === 'ALL'
                            ? 'border-[#7C3AED] bg-[#7C3AED] text-white shadow-xs'
                            : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-[#F5F0FF]'
                        }`}
                      >
                        All Sections ({draftQuestions.length})
                      </button>
                      {draftSectionsSummary.map((sec) => (
                        <button
                          key={sec.name}
                          type="button"
                          onClick={() => setActiveReviewSection(sec.name)}
                          className={`rounded-xl border px-3 py-1.5 text-[11px] font-extrabold transition cursor-pointer ${
                            activeReviewSection === sec.name
                              ? 'border-[#7C3AED] bg-[#7C3AED] text-white shadow-xs'
                              : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-[#F5F0FF]'
                          }`}
                        >
                          {sec.name} ({sec.count})
                        </button>
                      ))}
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2">
                    <label className="inline-flex items-center gap-2 text-[11px] font-extrabold text-[#0B1942] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={allVisibleSelected}
                        onChange={() => {
                          if (allVisibleSelected) {
                            const visibleSet = new Set(visibleEntries.map((v) => v.idx));
                            setSelectedDraftIndices((prev) => prev.filter((i) => !visibleSet.has(i)));
                          } else {
                            const merged = new Set([
                              ...selectedDraftIndices,
                              ...visibleEntries.map((v) => v.idx),
                            ]);
                            setSelectedDraftIndices(Array.from(merged));
                          }
                        }}
                        className="h-3.5 w-3.5 accent-[#7C3AED]"
                      />
                      Select All Visible ({visibleEntries.length})
                    </label>

                    <div className="flex flex-wrap items-center gap-2">
                      {selectedDraftIndices.length > 0 && (
                        <button
                          type="button"
                          onClick={removeSelectedQuestions}
                          className="inline-flex items-center gap-1 rounded-lg bg-rose-600 px-3 py-1.5 text-[11px] font-black text-white shadow-xs hover:bg-rose-700 cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" /> Delete Selected ({selectedDraftIndices.length})
                        </button>
                      )}
                      {activeReviewSection !== 'ALL' && (
                        <button
                          type="button"
                          onClick={() => removeSectionQuestions(activeReviewSection)}
                          className="inline-flex items-center gap-1 rounded-lg border border-rose-300 bg-rose-50 px-3 py-1.5 text-[11px] font-extrabold text-rose-700 hover:bg-rose-100 cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" /> Delete Section
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          setDraftQuestions([]);
                          setSelectedDraftIndices([]);
                          setActiveReviewSection('ALL');
                          notify('ok', 'Cleared all generated draft questions.');
                        }}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-[11px] font-extrabold text-slate-700 hover:bg-rose-50 hover:border-rose-200 hover:text-rose-700 cursor-pointer"
                      >
                        <X className="h-3.5 w-3.5" /> Clear All
                      </button>
                    </div>
                  </div>
                </div>

                <div className="space-y-3.5 max-h-[620px] overflow-y-auto pr-1">
                  {visibleEntries.map(({ q, idx }) => {
                    const isSelected = selectedDraftIndices.includes(idx);
                    return (
                      <div
                        key={idx}
                        className={`rounded-2xl border p-4 space-y-3 transition ${
                          isSelected
                            ? 'border-rose-300 bg-rose-50/40'
                            : 'border-slate-200 bg-slate-50/60'
                        }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-2">
                            <input
                              type="checkbox"
                              checked={isSelected}
                              onChange={() => toggleSelectDraft(idx)}
                              aria-label={`Select Question ${idx + 1}`}
                              className="h-4 w-4 accent-rose-600 cursor-pointer"
                            />
                            <span className="rounded-full bg-[#EDE6FF] px-2.5 py-0.5 text-[10px] font-black text-[#6D28D9]">
                              Q{idx + 1} · {q.difficulty}
                            </span>
                            <input
                              type="text"
                              value={q.sectionName ?? 'Section A'}
                              onChange={(e) => updateQuestion(idx, { sectionName: e.target.value })}
                              placeholder="Section Name"
                              title="Edit section name for this question"
                              className="w-44 rounded-lg border border-[#D8C7FF] bg-white px-2 py-0.5 text-[10.5px] font-extrabold text-[#4C1D95] focus:border-[#7C3AED] focus:outline-none"
                            />
                            {saveMode === 'split' && splitBreakdown.setCount > 1 && (
                              <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-extrabold text-emerald-800">
                                Set {Math.floor(idx / splitBreakdown.perSet) + 1}
                              </span>
                            )}
                          </div>
                          <button
                            type="button"
                            onClick={() => removeQuestion(idx)}
                            className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1 text-[11px] font-extrabold text-rose-700 hover:bg-rose-600 hover:text-white transition cursor-pointer"
                            title="Delete this question"
                          >
                            <Trash2 className="h-3.5 w-3.5" /> Delete
                          </button>
                        </div>

                        <textarea
                          rows={2}
                          value={q.questionText}
                          onChange={(e) => updateQuestion(idx, { questionText: e.target.value })}
                          className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-[#0B1942] focus:border-[#7C3AED] focus:outline-none"
                        />

                        <div className="grid gap-2 sm:grid-cols-2">
                          {q.options.map((opt, oIdx) => {
                            const isCorrect = q.correctIndex === oIdx;
                            const letter = String.fromCharCode(65 + oIdx);
                            return (
                              <div
                                key={oIdx}
                                className={`flex items-center gap-2 rounded-xl border px-2.5 py-1.5 ${
                                  isCorrect
                                    ? 'border-emerald-400 bg-emerald-50/70'
                                    : 'border-slate-200 bg-white'
                                }`}
                              >
                                <button
                                  type="button"
                                  onClick={() => updateQuestion(idx, { correctIndex: oIdx })}
                                  className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-lg text-[11px] font-black cursor-pointer ${
                                    isCorrect
                                      ? 'bg-emerald-600 text-white'
                                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                                  }`}
                                  title="Mark as Correct Answer"
                                >
                                  {letter}
                                </button>
                                <input
                                  type="text"
                                  value={opt}
                                  onChange={(e) => updateOption(idx, oIdx, e.target.value)}
                                  className="w-full bg-transparent text-xs font-semibold text-slate-800 focus:outline-none"
                                />
                              </div>
                            );
                          })}
                        </div>

                        <input
                          type="text"
                          value={q.explanation}
                          onChange={(e) => updateQuestion(idx, { explanation: e.target.value })}
                          placeholder="Explanation (optional)"
                          className="w-full rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-[11px] font-medium text-slate-600 focus:border-[#7C3AED] focus:outline-none"
                        />
                      </div>
                    );
                  })}
                </div>
              </>
            );
          })()}

          <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
            <button
              type="button"
              onClick={() =>
                setDraftQuestions((prev) => [
                  ...prev,
                  {
                    questionText: '',
                    options: ['Option A', 'Option B', 'Option C', 'Option D'],
                    correctIndex: 0,
                    explanation: '',
                    difficulty: 'Medium',
                    sectionName:
                      activeReviewSection !== 'ALL'
                        ? activeReviewSection
                        : singleSectionName.trim() || 'Section A',
                  },
                ])
              }
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#D8C7FF] bg-[#FAF8FF] px-3.5 py-2 text-xs font-extrabold text-[#6D28D9] hover:bg-[#EDE6FF] cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" /> Add Blank Question
            </button>
            <button
              type="button"
              disabled={saving || busy}
              onClick={() => void handleSaveTest()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-5 py-2.5 text-xs font-black text-white shadow-xs hover:bg-emerald-700 disabled:opacity-60 cursor-pointer"
            >
              <CheckCircle2 className="h-4 w-4" />
              {saveMode === 'split' && splitBreakdown.setCount > 1
                ? `Save All ${splitBreakdown.setCount} Equal Sets to Folder`
                : 'Save Test to Folder & Test List'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
