import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ClipboardCheck,
  Plus,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import type {
  AssessmentBridgeStatus,
  BalaTalentLearningPath,
  BalaTalentSkillAssessment,
} from './api';
import {
  createManagedSkillAssessment,
  fetchManagedSkillAssessments,
  formatAuthoringError,
  transitionManagedSkillAssessmentStatus,
  updateManagedSkillAssessment,
  type AuthoringMode,
  type BalaTalentSkill,
} from './authoringApi';

export interface SkillAssessmentsAdminPanelProps {
  mode: AuthoringMode;
  skills: BalaTalentSkill[];
  paths: BalaTalentLearningPath[];
  onCountChange?: (count: number) => void;
}

const STATUS_BADGE: Record<AssessmentBridgeStatus, string> = {
  draft: 'bg-amber-100 text-amber-900 border-amber-200',
  published: 'bg-emerald-100 text-emerald-900 border-emerald-200',
  archived: 'bg-slate-200 text-slate-700 border-slate-300',
};

export function SkillAssessmentsAdminPanel({
  mode,
  skills,
  paths,
  onCountChange,
}: SkillAssessmentsAdminPanelProps) {
  const [assessments, setAssessments] = useState<BalaTalentSkillAssessment[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Create draft form
  const [slug, setSlug] = useState('');
  const [title, setTitle] = useState('');
  const [skillId, setSkillId] = useState('');
  const [pathId, setPathId] = useState('');
  const [examCode, setExamCode] = useState('');
  const [passingPercentage, setPassingPercentage] = useState(70);
  const [youthSafe, setYouthSafe] = useState(true);
  const [description, setDescription] = useState('');
  const [creating, setCreating] = useState(false);

  // Inline edit state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editSkillId, setEditSkillId] = useState('');
  const [editPathId, setEditPathId] = useState('');
  const [editExamCode, setEditExamCode] = useState('');
  const [editPassingPercentage, setEditPassingPercentage] = useState(70);
  const [editYouthSafe, setEditYouthSafe] = useState(true);
  const [editDescription, setEditDescription] = useState('');
  const [savingAction, setSavingAction] = useState(false);

  const loadAssessments = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchManagedSkillAssessments(mode);
      setAssessments(res.assessments);
      onCountChange?.(res.assessments.length);
    } catch (err) {
      setError(formatAuthoringError(err));
    } finally {
      setLoading(false);
    }
  }, [mode, onCountChange]);

  useEffect(() => {
    void loadAssessments();
  }, [loadAssessments]);

  const handleCreate = async (event: React.FormEvent) => {
    event.preventDefault();
    setCreating(true);
    setError(null);
    setNotice(null);
    try {
      const { assessment } = await createManagedSkillAssessment(mode, {
        slug: slug.trim().toLowerCase(),
        title: title.trim(),
        skillId,
        pathId: pathId || null,
        examCode: examCode.trim(),
        passingPercentage: Number(passingPercentage) || 70,
        youthSafe,
        description: description.trim(),
      });
      setAssessments((prev) => {
        const next = [assessment, ...prev];
        onCountChange?.(next.length);
        return next;
      });
      setSlug('');
      setTitle('');
      setExamCode('');
      setDescription('');
      setNotice(
        `Draft skill assessment "${assessment.title}" linked to CBT exam "${assessment.examCode}". Publish when ready.`,
      );
    } catch (err) {
      setError(formatAuthoringError(err));
    } finally {
      setCreating(false);
    }
  };

  const handleSaveEdit = async (assessmentId: string) => {
    setSavingAction(true);
    setError(null);
    setNotice(null);
    try {
      const { assessment } = await updateManagedSkillAssessment(mode, assessmentId, {
        title: editTitle.trim(),
        skillId: editSkillId || undefined,
        pathId: editPathId ? editPathId : null,
        examCode: editExamCode.trim(),
        passingPercentage: Number(editPassingPercentage) || 70,
        youthSafe: editYouthSafe,
        description: editDescription.trim(),
      });
      setAssessments((prev) =>
        prev.map((item) => (item.id === assessment.id ? { ...item, ...assessment } : item)),
      );
      setEditingId(null);
      setNotice(`Updated skill assessment "${assessment.title}".`);
    } catch (err) {
      setError(formatAuthoringError(err));
    } finally {
      setSavingAction(false);
    }
  };

  const handleTransitionStatus = async (
    assessmentId: string,
    nextStatus: AssessmentBridgeStatus,
  ) => {
    setSavingAction(true);
    setError(null);
    setNotice(null);
    try {
      const { assessment } = await transitionManagedSkillAssessmentStatus(
        mode,
        assessmentId,
        nextStatus,
      );
      setAssessments((prev) =>
        prev.map((item) => (item.id === assessment.id ? { ...item, ...assessment } : item)),
      );
      setNotice(`Skill assessment "${assessment.title}" is now ${assessment.status}.`);
    } catch (err) {
      setError(formatAuthoringError(err));
    } finally {
      setSavingAction(false);
    }
  };

  const resolveSkillLabel = (assessment: BalaTalentSkillAssessment): string => {
    if (assessment.skillName) return assessment.skillName;
    const found = skills.find((s) => s.id === assessment.skillId);
    return found ? found.name : assessment.skillId;
  };

  const resolvePathTitle = (targetPathId: string | null): string | null => {
    if (!targetPathId) return null;
    const found = paths.find((p) => p.id === targetPathId);
    return found ? found.title : targetPathId;
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-indigo-200 bg-indigo-50/70 px-4 py-3 text-xs text-indigo-950">
        <div>
          <strong>CBT / MCQ Assessment Bridge:</strong> Link any existing Eltnoy exam code (verified
          server-side against <code>exams</code> or <code>online_exam_questions</code>) to a BalaTalent
          skill. Finalized learner CBT scores automatically unlock verified skill claims without modifying
          Eltnoy&apos;s exam tables.
        </div>
        <button
          type="button"
          onClick={() => void loadAssessments()}
          disabled={loading}
          className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-300 bg-white px-3 py-1.5 text-xs font-bold text-indigo-900 hover:bg-indigo-50 disabled:opacity-60"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          Refresh
        </button>
      </div>

      {error && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-900"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-700" />
          <span>{error}</span>
        </div>
      )}

      {notice && (
        <div
          role="status"
          className="flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900"
        >
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" />
          <span>{notice}</span>
        </div>
      )}

      {/* Create Draft Skill Assessment Form */}
      <form
        onSubmit={(e) => void handleCreate(e)}
        className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs"
      >
        <h2 className="flex items-center gap-2 text-base font-black text-slate-900">
          <Plus className="h-4 w-4 text-indigo-700" />
          Create Draft Skill Assessment Link
        </h2>
        <p className="mt-1 text-xs text-slate-600">
          New assessment links start in <strong>draft</strong> status. Publish when the linked Eltnoy CBT
          exam is ready for learners.
        </p>

        <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <label className="block text-xs font-bold text-slate-700">
            Slug (lowercase, hyphens)
            <input
              type="text"
              required
              minLength={3}
              maxLength={80}
              placeholder="python-basics-cbt-v1"
              value={slug}
              onChange={(e) => setSlug(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal"
            />
          </label>

          <label className="block text-xs font-bold text-slate-700">
            Assessment Title
            <input
              type="text"
              required
              minLength={3}
              maxLength={160}
              placeholder="Python Foundations CBT Verification"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal"
            />
          </label>

          <label className="block text-xs font-bold text-slate-700">
            Eltnoy Exam Code
            <input
              type="text"
              required
              minLength={2}
              maxLength={80}
              placeholder="e.g. PY-101"
              value={examCode}
              onChange={(e) => setExamCode(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm font-normal"
            />
          </label>

          <label className="block text-xs font-bold text-slate-700">
            Target Skill
            <select
              required
              value={skillId}
              onChange={(e) => setSkillId(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal"
            >
              <option value="">Select a skill…</option>
              {skills.map((skill) => (
                <option key={skill.id} value={skill.id}>
                  {skill.name} ({skill.slug})
                </option>
              ))}
            </select>
          </label>

          <label className="block text-xs font-bold text-slate-700">
            Linked Learning Path (optional)
            <select
              value={pathId}
              onChange={(e) => setPathId(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal"
            >
              <option value="">None</option>
              {paths.map((path) => (
                <option key={path.id} value={path.id}>
                  {path.title}
                </option>
              ))}
            </select>
          </label>

          <label className="block text-xs font-bold text-slate-700">
            Passing Percentage (1–100)
            <input
              type="number"
              required
              min={1}
              max={100}
              value={passingPercentage}
              onChange={(e) => setPassingPercentage(Number(e.target.value))}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal"
            />
          </label>
        </div>

        <label className="mt-4 block text-xs font-bold text-slate-700">
          Description
          <textarea
            rows={2}
            maxLength={1500}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Describe syllabus topics and verification expectations for learners."
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal"
          />
        </label>

        <label className="mt-3 flex items-center gap-2 text-xs font-bold text-slate-700">
          <input
            type="checkbox"
            checked={youthSafe}
            onChange={(e) => setYouthSafe(e.target.checked)}
            className="h-4 w-4 rounded border-slate-300"
          />
          Youth-safe assessment (open to all learners regardless of age band)
        </label>

        <div className="mt-4">
          <button
            type="submit"
            disabled={creating || skills.length === 0}
            className="rounded-lg bg-indigo-700 px-4 py-2 text-xs font-bold text-white hover:bg-indigo-600 disabled:opacity-60"
          >
            {creating ? 'Creating Draft…' : 'Create Draft Assessment'}
          </button>
          {skills.length === 0 && (
            <span className="ml-3 text-xs text-amber-800">
              At least one active skill in the Skill Catalog is required before creating an assessment.
            </span>
          )}
        </div>
      </form>

      {/* Managed Skill Assessments List */}
      <div className="space-y-4">
        <h3 className="flex items-center gap-2 text-sm font-black text-slate-800">
          <ClipboardCheck className="h-4 w-4 text-indigo-700" />
          Managed Skill Assessments ({assessments.length})
        </h3>

        {assessments.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-600">
            No skill assessments authored in this scope yet. Link your first CBT exam above.
          </div>
        ) : (
          assessments.map((assessment) => {
            const isEditing = editingId === assessment.id;
            const linkedPath = resolvePathTitle(assessment.pathId);

            return (
              <article
                key={assessment.id}
                className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h4 className="text-base font-black text-slate-900">{assessment.title}</h4>
                      <span
                        className={`rounded-full border px-2.5 py-0.5 text-[11px] font-bold uppercase ${STATUS_BADGE[assessment.status]}`}
                      >
                        {assessment.status}
                      </span>
                      {assessment.youthSafe && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-sky-50 px-2.5 py-0.5 text-[11px] font-bold text-sky-800">
                          <ShieldCheck className="h-3 w-3" />
                          Youth Safe
                        </span>
                      )}
                    </div>
                    <p className="mt-1 text-xs text-slate-500">
                      <code>{assessment.slug}</code> · Skill:{' '}
                      <strong className="text-slate-700">{resolveSkillLabel(assessment)}</strong> · Exam:{' '}
                      <code className="font-semibold text-slate-800">{assessment.examCode}</code> · Pass:{' '}
                      <strong>{assessment.passingPercentage}%</strong>
                      {linkedPath ? ` · Path: ${linkedPath}` : ''}
                    </p>
                    {assessment.description && (
                      <p className="mt-2 text-sm text-slate-700">{assessment.description}</p>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        if (isEditing) {
                          setEditingId(null);
                        } else {
                          setEditingId(assessment.id);
                          setEditTitle(assessment.title);
                          setEditSkillId(assessment.skillId);
                          setEditPathId(assessment.pathId ?? '');
                          setEditExamCode(assessment.examCode);
                          setEditPassingPercentage(assessment.passingPercentage);
                          setEditYouthSafe(assessment.youthSafe);
                          setEditDescription(assessment.description);
                        }
                      }}
                      className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-50"
                    >
                      {isEditing ? 'Cancel Edit' : 'Edit'}
                    </button>

                    {assessment.status === 'draft' && (
                      <button
                        type="button"
                        disabled={savingAction}
                        onClick={() => void handleTransitionStatus(assessment.id, 'published')}
                        className="rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-bold text-white hover:bg-emerald-600 disabled:opacity-60"
                      >
                        Publish
                      </button>
                    )}
                    {(assessment.status === 'draft' || assessment.status === 'published') && (
                      <button
                        type="button"
                        disabled={savingAction}
                        onClick={() => void handleTransitionStatus(assessment.id, 'archived')}
                        className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-bold text-slate-600 hover:bg-slate-100 disabled:opacity-60"
                      >
                        Archive
                      </button>
                    )}
                    {assessment.status === 'archived' && (
                      <button
                        type="button"
                        disabled={savingAction}
                        onClick={() => void handleTransitionStatus(assessment.id, 'draft')}
                        className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-1.5 text-xs font-bold text-amber-900 hover:bg-amber-100 disabled:opacity-60"
                      >
                        Restore Draft
                      </button>
                    )}
                  </div>
                </div>

                {isEditing && (
                  <div className="mt-4 space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-4">
                    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                      <label className="block text-xs font-bold text-slate-700">
                        Title
                        <input
                          type="text"
                          value={editTitle}
                          onChange={(e) => setEditTitle(e.target.value)}
                          className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-normal"
                        />
                      </label>
                      <label className="block text-xs font-bold text-slate-700">
                        Eltnoy Exam Code
                        <input
                          type="text"
                          value={editExamCode}
                          onChange={(e) => setEditExamCode(e.target.value)}
                          className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-mono text-sm font-normal"
                        />
                      </label>
                      <label className="block text-xs font-bold text-slate-700">
                        Passing Percentage
                        <input
                          type="number"
                          min={1}
                          max={100}
                          value={editPassingPercentage}
                          onChange={(e) => setEditPassingPercentage(Number(e.target.value))}
                          className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-normal"
                        />
                      </label>
                      <label className="block text-xs font-bold text-slate-700">
                        Target Skill
                        <select
                          value={editSkillId}
                          onChange={(e) => setEditSkillId(e.target.value)}
                          className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-normal"
                        >
                          {skills.map((skill) => (
                            <option key={skill.id} value={skill.id}>
                              {skill.name}
                            </option>
                          ))}
                        </select>
                      </label>
                      <label className="block text-xs font-bold text-slate-700">
                        Linked Path (optional)
                        <select
                          value={editPathId}
                          onChange={(e) => setEditPathId(e.target.value)}
                          className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-normal"
                        >
                          <option value="">None</option>
                          {paths.map((path) => (
                            <option key={path.id} value={path.id}>
                              {path.title}
                            </option>
                          ))}
                        </select>
                      </label>
                      <label className="flex items-center gap-2 self-end pb-1.5 text-xs font-bold text-slate-700">
                        <input
                          type="checkbox"
                          checked={editYouthSafe}
                          onChange={(e) => setEditYouthSafe(e.target.checked)}
                          className="h-4 w-4 rounded border-slate-300"
                        />
                        Youth Safe
                      </label>
                    </div>
                    <label className="block text-xs font-bold text-slate-700">
                      Description
                      <textarea
                        rows={2}
                        value={editDescription}
                        onChange={(e) => setEditDescription(e.target.value)}
                        className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-normal"
                      />
                    </label>
                    <button
                      type="button"
                      disabled={savingAction}
                      onClick={() => void handleSaveEdit(assessment.id)}
                      className="rounded-lg bg-indigo-700 px-4 py-1.5 text-xs font-bold text-white hover:bg-indigo-600 disabled:opacity-60"
                    >
                      Save Changes
                    </button>
                  </div>
                )}
              </article>
            );
          })
        )}
      </div>
    </div>
  );
}
