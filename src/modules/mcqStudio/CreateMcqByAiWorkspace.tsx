import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Folder,
  Loader2,
  Plus,
  Sparkles,
  Trash2,
  Wand2,
} from 'lucide-react';
import { apiRequest } from '../../api';
import type { McqMartFolderItem } from './types';

export interface AiGeneratedMcqDraft {
  questionText: string;
  options: [string, string, string, string];
  correctIndex: number;
  explanation: string;
  difficulty: 'Easy' | 'Medium' | 'Hard';
}

interface CreateMcqByAiWorkspaceProps {
  courses: string[];
  subjects: string[];
  martFolders: McqMartFolderItem[];
  busy: boolean;
  onCreateTestWithQuestions: (payload: {
    name: string;
    course: string;
    subject: string;
    language: string;
    durationMinutes: number;
    targetMartFolderId: string | null;
    questions: AiGeneratedMcqDraft[];
  }) => Promise<boolean>;
  notify: (kind: 'ok' | 'err', text: string) => void;
}

export const CreateMcqByAiWorkspace: React.FC<CreateMcqByAiWorkspaceProps> = ({
  courses,
  subjects,
  martFolders,
  busy,
  onCreateTestWithQuestions,
  notify,
}) => {
  const [testName, setTestName] = useState('');
  const [course, setCourse] = useState(courses[0] || 'Competitive Exam');
  const [subject, setSubject] = useState(subjects[0] || 'General Knowledge');
  const [topic, setTopic] = useState('');
  const [notesText, setNotesText] = useState('');
  const [questionType, setQuestionType] = useState<string>('Standard Conceptual MCQ');
  const [questionCount, setQuestionCount] = useState('10');
  const [durationMinutes, setDurationMinutes] = useState('15');
  const [difficulty, setDifficulty] = useState<'Easy' | 'Medium' | 'Hard' | 'Mixed'>('Medium');
  const [language, setLanguage] = useState<'English' | 'Hindi' | 'Bilingual'>('English');
  const [targetMartFolderId, setTargetMartFolderId] = useState('');
  const [cascadeRootFolderId, setCascadeRootFolderId] = useState('');
  const [cascadeSubFolderId, setCascadeSubFolderId] = useState('');
  const [cascadeChapterFolderId, setCascadeChapterFolderId] = useState('');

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

  const handleGenerate = async (ev: React.FormEvent) => {
    ev.preventDefault();
    if (!topic.trim() && !notesText.trim()) {
      notify('err', 'Please enter a Topic / Syllabus prompt or paste Study Notes.');
      return;
    }
    setGenerating(true);
    try {
      const res = await apiRequest<{
        source: 'openai' | 'gemini' | 'smart_local';
        questions: AiGeneratedMcqDraft[];
      }>('/api/mcq-studio/ai/generate-mcqs', {
        method: 'POST',
        body: JSON.stringify({
          course: course.trim() || 'Competitive Exam',
          subject: subject.trim() || 'General',
          topic: topic.trim(),
          questionType,
          notesText: notesText.trim(),
          count: Math.max(1, Math.min(30, Number(questionCount) || 10)),
          difficulty,
          language,
        }),
      });
      setDraftQuestions(res.questions ?? []);
      setAiSource(res.source);
      if (!testName.trim()) {
        setTestName(`${topic.trim() || subject.trim()} — AI Practice Test`.slice(0, 120));
      }
      notify(
        'ok',
        res.source === 'openai'
          ? `ChatGPT generated ${res.questions.length} exam MCQs! Review & save to your folder.`
          : res.source === 'gemini'
            ? `AI generated ${res.questions.length} exam MCQs! Review & save to your folder.`
            : `Generated ${res.questions.length} structured draft MCQs! Review, tweak, and save to your folder.`,
      );
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'AI MCQ generation failed.');
    } finally {
      setGenerating(false);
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
  };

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
    setSaving(true);
    try {
      const ok = await onCreateTestWithQuestions({
        name: finalName,
        course: course.trim() || 'Competitive Exam',
        subject: subject.trim() || 'General',
        language,
        durationMinutes: Math.max(1, Math.min(360, Number(durationMinutes) || draftQuestions.length)),
        targetMartFolderId: targetMartFolderId || autoMatchedFolder?.id || null,
        questions: draftQuestions,
      });
      if (ok) {
        setDraftQuestions([]);
        setTestName('');
        setTopic('');
        setNotesText('');
        setTargetMartFolderId('');
        setCascadeRootFolderId('');
        setCascadeSubFolderId('');
        setCascadeChapterFolderId('');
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
              <Sparkles className="h-3 w-3 text-amber-300" /> AI Test Generator
            </span>
            <h1 className="mt-2 text-2xl font-black tracking-tight sm:text-3xl">
              Create MCQ <span className="text-amber-300">by AI</span>
            </h1>
            <p className="mt-1 max-w-2xl text-xs font-medium text-purple-100/90">
              Enter any exam topic or paste your class notes — AI builds a complete MCQ test with 4 options, answer key, and explanations, ready to save into your Course Folder &amp; Test List.
            </p>
          </div>
          <div className="flex items-center gap-2 rounded-2xl bg-white/10 px-4 py-2.5 text-xs font-bold backdrop-blur-xs">
            <Wand2 className="h-4 w-4 text-amber-300" />
            <span>Auto-syncs to Folder &amp; Test List</span>
          </div>
        </div>
      </div>

      {/* Generator Form */}
      <form
        onSubmit={handleGenerate}
        className="rounded-3xl border border-[#D8C7FF] bg-white p-5 shadow-xs space-y-4"
      >
        <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
          <div className="space-y-1">
            <label className="block text-[11px] font-extrabold text-[#0B1942]">Test Name</label>
            <input
              type="text"
              value={testName}
              onChange={(e) => setTestName(e.target.value)}
              placeholder="e.g. Indian Polity — Fundamental Rights"
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-bold text-[#0B1942] focus:border-[#7C3AED] focus:bg-white focus:outline-none"
            />
          </div>

          <div className="space-y-1">
            <label className="block text-[11px] font-extrabold text-[#0B1942]">Course / Exam</label>
            <input
              type="text"
              list="ai-course-suggestions"
              value={course}
              onChange={(e) => setCourse(e.target.value)}
              placeholder="e.g. SSC CGL, MPPSC, NEET"
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-bold text-[#0B1942] focus:border-[#7C3AED] focus:bg-white focus:outline-none"
            />
            <datalist id="ai-course-suggestions">
              {courses.map((c) => (
                <option key={c} value={c} />
              ))}
            </datalist>
          </div>

          <div className="space-y-1">
            <label className="block text-[11px] font-extrabold text-[#0B1942]">Subject</label>
            <input
              type="text"
              list="ai-subject-suggestions"
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              placeholder="e.g. Polity, Physics, Reasoning"
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-bold text-[#0B1942] focus:border-[#7C3AED] focus:bg-white focus:outline-none"
            />
            <datalist id="ai-subject-suggestions">
              {subjects.map((s) => (
                <option key={s} value={s} />
              ))}
            </datalist>
          </div>

          <div className="space-y-1">
            <label className="block text-[11px] font-extrabold text-[#0B1942]">Question Type</label>
            <select
              value={questionType}
              onChange={(e) => setQuestionType(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-bold text-[#0B1942] focus:border-[#7C3AED] focus:bg-white focus:outline-none"
            >
              <option value="Standard Conceptual MCQ">Standard Conceptual MCQ</option>
              <option value="Numerical / Problem Solving">Numerical / Problem Solving</option>
              <option value="Assertion & Reason">Assertion &amp; Reason</option>
              <option value="Statement-Based (I & II)">Statement-Based (I &amp; II)</option>
              <option value="Fill in the Blank">Fill in the Blank</option>
              <option value="Previous Year (PYQ) Style">Previous Year (PYQ) Style</option>
              <option value="Mixed Exam Pattern">Mixed Exam Pattern</option>
            </select>
          </div>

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
              <div className="space-y-2 sm:col-span-2 lg:col-span-4 rounded-2xl border border-[#D8C7FF] bg-[#FAF8FF] p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="text-[11px] font-extrabold text-[#0B1942]">
                    Select Destination Folder (Course &rarr; Subject &rarr; Chapter)
                  </label>
                  {selectedPath && (
                    <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[10px] font-extrabold text-emerald-800">
                      Saving in: {selectedPath}
                    </span>
                  )}
                </div>
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                  <div className="space-y-1">
                    <span className="block text-[10px] font-extrabold text-slate-500">Course / Batch Folder</span>
                    <select
                      value={cascadeRootFolderId}
                      onChange={(e) => {
                        const nextRoot = e.target.value;
                        setCascadeRootFolderId(nextRoot);
                        setCascadeSubFolderId('');
                        setCascadeChapterFolderId('');
                        setTargetMartFolderId(nextRoot);
                      }}
                      className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-[#0B1942] focus:border-[#7C3AED] focus:outline-none"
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
                        setTargetMartFolderId(nextSub || cascadeRootFolderId);
                      }}
                      className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-[#0B1942] focus:border-[#7C3AED] focus:outline-none disabled:bg-slate-100 disabled:text-slate-400"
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
                        setTargetMartFolderId(nextCh || cascadeSubFolderId || cascadeRootFolderId);
                      }}
                      className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-[#0B1942] focus:border-[#7C3AED] focus:outline-none disabled:bg-slate-100 disabled:text-slate-400"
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
        </div>

        <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
          <div className="space-y-1 sm:col-span-2">
            <label className="block text-[11px] font-extrabold text-[#0B1942]">
              Topic / Chapter / Prompt *
            </label>
            <input
              type="text"
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              placeholder="e.g. Articles 12 to 35 Fundamental Rights with PYQ-style tricky questions"
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-bold text-[#0B1942] focus:border-[#7C3AED] focus:bg-white focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div className="space-y-1">
              <label className="block text-[11px] font-extrabold text-[#0B1942]">Questions</label>
              <select
                value={questionCount}
                onChange={(e) => setQuestionCount(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs font-bold text-[#0B1942]"
              >
                {[5, 10, 15, 20, 25, 30].map((n) => (
                  <option key={n} value={String(n)}>
                    {n} MCQs
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1">
              <label className="block text-[11px] font-extrabold text-[#0B1942]">Duration (min)</label>
              <input
                type="number"
                min={1}
                max={360}
                value={durationMinutes}
                onChange={(e) => setDurationMinutes(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs font-bold text-[#0B1942]"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div className="space-y-1">
              <label className="block text-[11px] font-extrabold text-[#0B1942]">Difficulty</label>
              <select
                value={difficulty}
                onChange={(e) => setDifficulty(e.target.value as 'Easy' | 'Medium' | 'Hard' | 'Mixed')}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs font-bold text-[#0B1942]"
              >
                <option value="Easy">Easy</option>
                <option value="Medium">Medium</option>
                <option value="Hard">Hard</option>
                <option value="Mixed">Mixed</option>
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
          </div>
        </div>

        <div className="space-y-1">
          <label className="block text-[11px] font-extrabold text-[#0B1942]">
            Optional: Paste Class Notes / Chapter Paragraph (Notes &rarr; MCQ)
          </label>
          <textarea
            rows={3}
            value={notesText}
            onChange={(e) => setNotesText(e.target.value)}
            placeholder="Paste study notes, NCERT paragraph, or current affairs bullet points here to generate MCQs directly from your notes..."
            className="w-full rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs font-medium text-slate-800 focus:border-[#7C3AED] focus:bg-white focus:outline-none"
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <p className="text-[11px] font-semibold text-slate-500">
            {autoMatchedFolder && !targetMartFolderId ? (
              <span className="inline-flex items-center gap-1 text-emerald-700 font-bold">
                <Folder className="h-3.5 w-3.5" /> Auto-linked to folder &quot;{autoMatchedFolder.name}&quot; + Test List
              </span>
            ) : (
              'Every generated question is 100% editable before saving.'
            )}
          </p>
          <button
            type="submit"
            disabled={generating || busy}
            className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#7C3AED] to-[#1D5CE5] px-5 py-2.5 text-xs font-black text-white shadow-sm hover:brightness-105 disabled:opacity-60 cursor-pointer"
          >
            {generating ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" /> Generating MCQs...
              </>
            ) : (
              <>
                <Sparkles className="h-4 w-4" /> Generate MCQs by AI
              </>
            )}
          </button>
        </div>
      </form>

      {/* Editable AI Generated Questions Preview */}
      {draftQuestions.length > 0 && (
        <div className="rounded-3xl border border-[#D8C7FF] bg-white p-5 shadow-xs space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
            <div>
              <h2 className="text-base font-black text-[#0B1942]">
                Review &amp; Edit Generated MCQs ({draftQuestions.length})
              </h2>
              <p className="text-[11px] font-semibold text-slate-500">
                {aiSource === 'openai'
                  ? 'Powered by ChatGPT (OpenAI) — click any option badge to change the correct answer.'
                  : aiSource === 'gemini'
                    ? 'Powered by Gemini AI — click any option badge to change the correct answer.'
                    : 'Smart Draft Mode — refine any question/options and click Save Test.'}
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
                  <Loader2 className="h-4 w-4 animate-spin" /> Saving Test...
                </>
              ) : (
                <>
                  <CheckCircle2 className="h-4 w-4" /> Save Test ({draftQuestions.length} Qs)
                </>
              )}
            </button>
          </div>

          <div className="space-y-3.5">
            {draftQuestions.map((q, idx) => (
              <div
                key={idx}
                className="rounded-2xl border border-slate-200 bg-slate-50/60 p-4 space-y-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <span className="rounded-full bg-[#EDE6FF] px-2.5 py-0.5 text-[10px] font-black text-[#6D28D9]">
                    Q{idx + 1} · {q.difficulty}
                  </span>
                  <button
                    type="button"
                    onClick={() => removeQuestion(idx)}
                    className="rounded-lg p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600 cursor-pointer"
                    title="Remove Question"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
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
            ))}
          </div>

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
              <CheckCircle2 className="h-4 w-4" /> Save Test to Folder &amp; Test List
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
