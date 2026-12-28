import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  BookOpen,
  CheckCircle2,
  ChevronRight,
  Clock,
  Code2,
  FileText,
  FolderGit2,
  GraduationCap,
  HelpCircle,
  Layers,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import {
  LEARNING_TRACKS,
  MODULE_PROGRESS_STATUSES,
  SKILL_LEVELS,
  enrollInLearningPath,
  fetchLearnerEnrollments,
  fetchLearningPathDetail,
  fetchLearningPaths,
  formatBalaTalentError,
  updateModuleProgress,
  type BalaTalentEnrollmentWithPath,
  type BalaTalentLearningPathDetail,
  type BalaTalentLearningPathWithEnrollment,
  type LearningTrack,
  type ModuleProgressStatus,
  type ModuleType,
  type SkillLevel,
} from './api';

const TRACK_LABELS: Record<LearningTrack, string> = {
  coding: 'Coding & DSA',
  ai_ml: 'AI & Machine Learning',
  web_dev: 'Web Development',
  data_science: 'Data Science',
  competitive_exam: 'Competitive Exams',
  career_foundations: 'Career Foundations',
};

const LEVEL_LABELS: Record<SkillLevel, string> = {
  beginner: 'Beginner',
  intermediate: 'Intermediate',
  advanced: 'Advanced',
};

const MODULE_TYPE_LABELS: Record<ModuleType, string> = {
  lesson: 'Lesson',
  coding_lab: 'Coding Lab',
  quiz: 'Quiz',
  project: 'Project',
  reading: 'Reading',
};

const PROGRESS_LABELS: Record<ModuleProgressStatus, string> = {
  not_started: 'Not Started',
  in_progress: 'In Progress',
  completed: 'Completed',
};

function ModuleTypeIcon({ type }: { type: ModuleType }) {
  switch (type) {
    case 'coding_lab':
      return <Code2 className="h-4 w-4 text-brand-700" />;
    case 'quiz':
      return <HelpCircle className="h-4 w-4 text-amber-700" />;
    case 'project':
      return <FolderGit2 className="h-4 w-4 text-emerald-700" />;
    case 'reading':
      return <FileText className="h-4 w-4 text-slate-600" />;
    default:
      return <BookOpen className="h-4 w-4 text-sky-700" />;
  }
}

export function LearningPathsPanel() {
  const [trackFilter, setTrackFilter] = useState<LearningTrack | ''>('');
  const [difficultyFilter, setDifficultyFilter] = useState<SkillLevel | ''>('');

  const [paths, setPaths] = useState<BalaTalentLearningPathWithEnrollment[]>([]);
  const [enrollments, setEnrollments] = useState<BalaTalentEnrollmentWithPath[]>([]);
  const [loadingCatalog, setLoadingCatalog] = useState(false);
  const [catalogError, setCatalogError] = useState<string | null>(null);

  const [selectedPathId, setSelectedPathId] = useState<string | null>(null);
  const [detail, setDetail] = useState<BalaTalentLearningPathDetail | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [detailError, setDetailError] = useState<string | null>(null);

  const [enrollingPathId, setEnrollingPathId] = useState<string | null>(null);
  const [savingModuleId, setSavingModuleId] = useState<string | null>(null);
  const [actionBanner, setActionBanner] = useState<{ kind: 'success' | 'error'; message: string } | null>(null);

  const loadCatalog = useCallback(async () => {
    setLoadingCatalog(true);
    setCatalogError(null);
    try {
      const [pathsRes, enrollmentsRes] = await Promise.all([
        fetchLearningPaths({
          track: trackFilter || undefined,
          difficulty: difficultyFilter || undefined,
        }),
        fetchLearnerEnrollments(),
      ]);
      setPaths(pathsRes.paths);
      setEnrollments(enrollmentsRes.enrollments);
    } catch (error) {
      setCatalogError(formatBalaTalentError(error));
    } finally {
      setLoadingCatalog(false);
    }
  }, [trackFilter, difficultyFilter]);

  useEffect(() => {
    void loadCatalog();
  }, [loadCatalog]);

  const loadDetail = useCallback(async (pathId: string) => {
    setSelectedPathId(pathId);
    setLoadingDetail(true);
    setDetailError(null);
    setActionBanner(null);
    try {
      const data = await fetchLearningPathDetail(pathId);
      setDetail(data);
    } catch (error) {
      setDetail(null);
      setDetailError(formatBalaTalentError(error));
    } finally {
      setLoadingDetail(false);
    }
  }, []);

  const progressByModule = useMemo(() => {
    const map = new Map<string, ModuleProgressStatus>();
    if (!detail) return map;
    for (const item of detail.moduleProgress) {
      map.set(item.moduleId, item.status);
    }
    return map;
  }, [detail]);

  const handleEnroll = async (pathId: string) => {
    setEnrollingPathId(pathId);
    setActionBanner(null);
    try {
      const result = await enrollInLearningPath(pathId);
      setActionBanner({
        kind: 'success',
        message: result.alreadyEnrolled
          ? 'You are already enrolled in this learning path.'
          : 'Enrolled successfully! You can now track module completion below.',
      });
      await Promise.all([loadCatalog(), loadDetail(pathId)]);
    } catch (error) {
      setActionBanner({
        kind: 'error',
        message: formatBalaTalentError(error),
      });
    } finally {
      setEnrollingPathId(null);
    }
  };

  const handleModuleStatusChange = async (pathId: string, moduleId: string, nextStatus: ModuleProgressStatus) => {
    setSavingModuleId(moduleId);
    setActionBanner(null);
    try {
      const result = await updateModuleProgress(pathId, moduleId, { status: nextStatus });
      setDetail((prev) => {
        if (!prev || prev.path.id !== pathId) return prev;
        const nextProgress = prev.moduleProgress.filter((item) => item.moduleId !== moduleId);
        nextProgress.push(result.progress);
        return {
          ...prev,
          enrollment: result.enrollment,
          moduleProgress: nextProgress,
        };
      });
      setPaths((prev) =>
        prev.map((item) => (item.id === pathId ? { ...item, enrollment: result.enrollment } : item)),
      );
      setEnrollments((prev) =>
        prev.map((item) => (item.pathId === pathId ? { ...item, ...result.enrollment } : item)),
      );
      setActionBanner({
        kind: 'success',
        message: `Updated module status to ${PROGRESS_LABELS[nextStatus]} (${result.enrollment.progressPct}% path completion).`,
      });
    } catch (error) {
      setActionBanner({
        kind: 'error',
        message: formatBalaTalentError(error),
      });
    } finally {
      setSavingModuleId(null);
    }
  };

  return (
    <div className="space-y-6">
      {catalogError && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-900"
        >
          <div className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0 text-red-600" />
            <span>{catalogError}</span>
          </div>
          <button
            type="button"
            onClick={() => void loadCatalog()}
            className="rounded-lg bg-red-700 px-3 py-1.5 text-xs font-bold text-white hover:bg-red-800"
          >
            Retry
          </button>
        </div>
      )}

      {actionBanner && (
        <div
          role={actionBanner.kind === 'error' ? 'alert' : 'status'}
          aria-live="assertive"
          className={`flex items-start gap-2 rounded-xl border px-4 py-3 text-xs font-medium ${
            actionBanner.kind === 'success'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
              : 'border-red-200 bg-red-50 text-red-900'
          }`}
        >
          {actionBanner.kind === 'success' ? (
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
          ) : (
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
          )}
          <span>{actionBanner.message}</span>
        </div>
      )}

      {/* Active Enrollments Strip */}
      <section aria-labelledby="enrollments-heading" className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <GraduationCap className="h-4 w-4 text-brand-700" />
            <h2 id="enrollments-heading" className="text-sm font-black text-eltnoy-navy-800">
              My Enrolled Learning Paths ({enrollments.length})
            </h2>
          </div>
          <button
            type="button"
            onClick={() => void loadCatalog()}
            disabled={loadingCatalog}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
          >
            <RefreshCw className={`h-3 w-3 ${loadingCatalog ? 'animate-spin' : ''}`} /> Refresh
          </button>
        </div>

        {enrollments.length === 0 ? (
          <p className="mt-3 rounded-xl border border-dashed border-slate-200 bg-slate-50 p-4 text-center text-xs text-slate-500">
            You have not enrolled in any learning paths yet. Browse published paths below to start tracking skill progress.
          </p>
        ) : (
          <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {enrollments.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => void loadDetail(item.pathId)}
                className={`rounded-xl border p-3.5 text-left transition hover:border-brand-400 ${
                  selectedPathId === item.pathId
                    ? 'border-brand-600 bg-brand-50/40'
                    : 'border-slate-200 bg-slate-50/60'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-brand-700">
                    {TRACK_LABELS[item.path.track]}
                  </span>
                  <span className="rounded-full bg-white px-2 py-0.5 text-[10px] font-bold text-slate-700 border border-slate-200">
                    {item.progressPct}%
                  </span>
                </div>
                <p className="mt-1 text-sm font-bold text-eltnoy-navy-800 line-clamp-1">{item.path.title}</p>
                <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-200">
                  <div
                    className="h-full rounded-full bg-brand-700 transition-all"
                    style={{ width: `${item.progressPct}%` }}
                  />
                </div>
              </button>
            ))}
          </div>
        )}
      </section>

      {/* Catalog + Path Detail Split */}
      <div className="grid gap-6 lg:grid-cols-12">
        {/* Catalog Column */}
        <section
          aria-labelledby="catalog-heading"
          className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs lg:col-span-6 space-y-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
            <div>
              <h2 id="catalog-heading" className="text-base font-black text-eltnoy-navy-800">
                Published Learning Paths
              </h2>
              <p className="text-xs text-slate-500">
                Open to all learners regardless of age band.
              </p>
            </div>
          </div>

          {/* Filters */}
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="bt-filter-track" className="block text-[11px] font-bold text-slate-600">
                Track
              </label>
              <select
                id="bt-filter-track"
                value={trackFilter}
                onChange={(e) => setTrackFilter(e.target.value as LearningTrack | '')}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-800"
              >
                <option value="">All Tracks</option>
                {LEARNING_TRACKS.map((tr) => (
                  <option key={tr} value={tr}>
                    {TRACK_LABELS[tr]}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="bt-filter-level" className="block text-[11px] font-bold text-slate-600">
                Difficulty
              </label>
              <select
                id="bt-filter-level"
                value={difficultyFilter}
                onChange={(e) => setDifficultyFilter(e.target.value as SkillLevel | '')}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-800"
              >
                <option value="">All Levels</option>
                {SKILL_LEVELS.map((lvl) => (
                  <option key={lvl} value={lvl}>
                    {LEVEL_LABELS[lvl]}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {loadingCatalog && paths.length === 0 ? (
            <p className="py-6 text-center text-xs text-slate-500">Loading published learning paths…</p>
          ) : paths.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50 p-6 text-center">
              <Layers className="mx-auto h-6 w-6 text-slate-400" />
              <p className="mt-2 text-xs font-bold text-slate-700">No published learning paths available yet</p>
              <p className="mt-1 text-[11px] text-slate-500">
                Once your institution or platform publishes curriculum paths matching these filters, they will appear here automatically.
              </p>
            </div>
          ) : (
            <ul className="space-y-3">
              {paths.map((item) => {
                const isSelected = selectedPathId === item.id;
                return (
                  <li
                    key={item.id}
                    className={`rounded-xl border p-4 transition ${
                      isSelected ? 'border-brand-600 bg-brand-50/30' : 'border-slate-200 bg-white'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                          <span className="rounded-md bg-brand-50 px-2 py-0.5 font-bold text-brand-700">
                            {TRACK_LABELS[item.track]}
                          </span>
                          <span className="rounded-md bg-slate-100 px-2 py-0.5 font-semibold text-slate-600">
                            {LEVEL_LABELS[item.difficulty]}
                          </span>
                          {item.youthSafe && (
                            <span className="inline-flex items-center gap-1 rounded-md bg-emerald-50 px-2 py-0.5 font-semibold text-emerald-700">
                              <ShieldCheck className="h-3 w-3" /> Youth-Safe
                            </span>
                          )}
                        </div>
                        <h3 className="mt-1.5 text-sm font-black text-eltnoy-navy-800">{item.title}</h3>
                      </div>
                    </div>

                    {item.summary && (
                      <p className="mt-1.5 text-xs leading-5 text-slate-600 line-clamp-2">{item.summary}</p>
                    )}

                    <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
                      <div className="flex items-center gap-3 text-[11px] text-slate-500">
                        <span className="inline-flex items-center gap-1">
                          <Clock className="h-3.5 w-3.5" /> {item.estimatedHours}h
                        </span>
                        <span>{item.moduleCount ?? 0} modules</span>
                      </div>

                      <div className="flex items-center gap-2">
                        {!item.enrollment && (
                          <button
                            type="button"
                            disabled={enrollingPathId === item.id}
                            onClick={() => void handleEnroll(item.id)}
                            className="rounded-lg bg-brand-700 px-3 py-1.5 text-xs font-bold text-white hover:bg-brand-600 disabled:opacity-50"
                          >
                            {enrollingPathId === item.id ? 'Enrolling…' : 'Enroll'}
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => void loadDetail(item.id)}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                        >
                          {item.enrollment ? `Continue (${item.enrollment.progressPct}%)` : 'View Modules'}
                          <ChevronRight className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        {/* Path Detail & Module Progress Column */}
        <section
          aria-labelledby="path-detail-heading"
          className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs lg:col-span-6"
        >
          <h2 id="path-detail-heading" className="text-base font-black text-eltnoy-navy-800 border-b border-slate-100 pb-4">
            Path Modules &amp; Progress
          </h2>

          {!selectedPathId ? (
            <div className="py-12 text-center">
              <BookOpen className="mx-auto h-7 w-7 text-slate-300" />
              <p className="mt-2 text-xs font-semibold text-slate-600">
                Select a learning path to view its modules and update progress.
              </p>
            </div>
          ) : loadingDetail ? (
            <p className="py-10 text-center text-xs text-slate-500">Loading path modules…</p>
          ) : detailError ? (
            <div role="alert" className="mt-4 rounded-xl border border-red-200 bg-red-50 p-4 text-xs text-red-900">
              {detailError}
            </div>
          ) : detail ? (
            <div className="mt-4 space-y-4">
              <div className="rounded-xl bg-slate-50 p-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-black text-eltnoy-navy-800">{detail.path.title}</h3>
                    <p className="mt-1 text-xs text-slate-600">{detail.path.summary || 'Structured skill progression path.'}</p>
                  </div>
                  {!detail.enrollment ? (
                    <button
                      type="button"
                      disabled={enrollingPathId === detail.path.id}
                      onClick={() => void handleEnroll(detail.path.id)}
                      className="rounded-lg bg-brand-700 px-3.5 py-2 text-xs font-bold text-white hover:bg-brand-600 disabled:opacity-50"
                    >
                      {enrollingPathId === detail.path.id ? 'Enrolling…' : 'Enroll in Path'}
                    </button>
                  ) : (
                    <span className="rounded-full bg-emerald-100 px-3 py-1 text-xs font-bold text-emerald-800">
                      {detail.enrollment.progressPct}% Complete
                    </span>
                  )}
                </div>

                {detail.enrollment && (
                  <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-slate-200">
                    <div
                      className="h-full rounded-full bg-emerald-600 transition-all"
                      style={{ width: `${detail.enrollment.progressPct}%` }}
                    />
                  </div>
                )}
              </div>

              {detail.modules.length === 0 ? (
                <p className="rounded-xl border border-dashed border-slate-200 bg-slate-50 p-4 text-center text-xs text-slate-500">
                  No modules have been added to this path yet.
                </p>
              ) : (
                <ol className="space-y-2.5">
                  {detail.modules.map((mod) => {
                    const currentStatus = progressByModule.get(mod.id) ?? 'not_started';
                    return (
                      <li
                        key={mod.id}
                        className="rounded-xl border border-slate-200 bg-white p-3.5"
                      >
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <div className="flex items-start gap-2.5">
                            <span className="mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-slate-100 text-xs font-bold text-slate-700">
                              {mod.position}
                            </span>
                            <div>
                              <div className="flex flex-wrap items-center gap-1.5">
                                <ModuleTypeIcon type={mod.moduleType} />
                                <span className="text-xs font-bold text-eltnoy-navy-800">{mod.title}</span>
                                <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600">
                                  {MODULE_TYPE_LABELS[mod.moduleType]}
                                </span>
                                {!mod.isRequired && (
                                  <span className="rounded bg-amber-50 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800">
                                    Optional
                                  </span>
                                )}
                              </div>
                              {mod.summary && (
                                <p className="mt-1 text-[11px] text-slate-600">{mod.summary}</p>
                              )}
                              <p className="mt-1 text-[11px] text-slate-400">
                                Est. {mod.estimatedMinutes} min
                              </p>
                            </div>
                          </div>

                          {detail.enrollment && (
                            <div className="shrink-0">
                              <label htmlFor={`mod-status-${mod.id}`} className="sr-only">
                                Status for {mod.title}
                              </label>
                              <select
                                id={`mod-status-${mod.id}`}
                                value={currentStatus}
                                disabled={savingModuleId === mod.id}
                                onChange={(e) =>
                                  void handleModuleStatusChange(
                                    detail.path.id,
                                    mod.id,
                                    e.target.value as ModuleProgressStatus,
                                  )
                                }
                                className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-800 disabled:opacity-50"
                              >
                                {MODULE_PROGRESS_STATUSES.map((st) => (
                                  <option key={st} value={st}>
                                    {PROGRESS_LABELS[st]}
                                  </option>
                                ))}
                              </select>
                            </div>
                          )}
                        </div>
                      </li>
                    );
                  })}
                </ol>
              )}
            </div>
          ) : null}
        </section>
      </div>
    </div>
  );
}
