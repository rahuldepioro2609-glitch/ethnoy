import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  BookOpen,
  CheckCircle2,
  Clock,
  Code2,
  FileText,
  FolderGit2,
  HelpCircle,
  Layers,
  RefreshCw,
  ShieldCheck,
  X,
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
      return <Code2 className="h-4 w-4 text-[#0284C7] dark:text-[#38BDF8]" />;
    case 'quiz':
      return <HelpCircle className="h-4 w-4 text-amber-600 dark:text-amber-400" />;
    case 'project':
      return <FolderGit2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />;
    case 'reading':
      return <FileText className="h-4 w-4 text-[#656D76] dark:text-[#8B949E]" />;
    default:
      return <BookOpen className="h-4 w-4 text-[#0284C7] dark:text-[#38BDF8]" />;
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
    <div className="space-y-5">
      {catalogError && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-400/50 bg-red-500/10 px-4 py-3 text-sm text-red-900 dark:text-red-200"
        >
          <div className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0 text-red-500" />
            <span>{catalogError}</span>
          </div>
          <button
            type="button"
            onClick={() => void loadCatalog()}
            className="rounded-lg bg-red-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-red-700"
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
              ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-900 dark:text-emerald-200'
              : 'border-red-500/40 bg-red-500/10 text-red-900 dark:text-red-200'
          }`}
        >
          {actionBanner.kind === 'success' ? (
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-500" />
          ) : (
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-500" />
          )}
          <span>{actionBanner.message}</span>
        </div>
      )}

      {/* Header + Filter Controls (SkillMeet Roadmaps bar) */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 id="catalog-heading" className="text-base font-black text-[#1F2328] dark:text-white">
            Learning Roadmaps ({paths.length})
          </h2>
          <p className="text-xs text-[#656D76] dark:text-[#8B949E]">
            {enrollments.length} enrolled · Structured youth-safe skill tracks open to all learners.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <label htmlFor="bt-filter-track" className="sr-only">
            Track
          </label>
          <select
            id="bt-filter-track"
            value={trackFilter}
            onChange={(e) => setTrackFilter(e.target.value as LearningTrack | '')}
            className="rounded-lg border border-[#D0D7DE] bg-white px-2.5 py-1.5 text-xs font-medium text-[#1F2328] dark:border-[#2D333B] dark:bg-[#161B22] dark:text-[#F0F6FC]"
          >
            <option value="">All Tracks</option>
            {LEARNING_TRACKS.map((tr) => (
              <option key={tr} value={tr}>
                {TRACK_LABELS[tr]}
              </option>
            ))}
          </select>

          <label htmlFor="bt-filter-level" className="sr-only">
            Difficulty
          </label>
          <select
            id="bt-filter-level"
            value={difficultyFilter}
            onChange={(e) => setDifficultyFilter(e.target.value as SkillLevel | '')}
            className="rounded-lg border border-[#D0D7DE] bg-white px-2.5 py-1.5 text-xs font-medium text-[#1F2328] dark:border-[#2D333B] dark:bg-[#161B22] dark:text-[#F0F6FC]"
          >
            <option value="">All Levels</option>
            {SKILL_LEVELS.map((lvl) => (
              <option key={lvl} value={lvl}>
                {LEVEL_LABELS[lvl]}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => void loadCatalog()}
            disabled={loadingCatalog}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#D0D7DE] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#1F2328] hover:border-[#38BDF8] disabled:opacity-50 dark:border-[#2D333B] dark:bg-[#161B22] dark:text-[#F0F6FC]"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loadingCatalog ? 'animate-spin' : ''}`} /> Refresh
          </button>
        </div>
      </div>

      {/* SkillMeet 3-Column Roadmaps Card Grid */}
      {loadingCatalog && paths.length === 0 ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3].map((n) => (
            <div
              key={n}
              className="h-44 animate-pulse rounded-2xl border border-[#D0D7DE] bg-white dark:border-[#2D333B] dark:bg-[#161B22]"
            />
          ))}
        </div>
      ) : paths.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[#D0D7DE] bg-white p-10 text-center dark:border-[#2D333B] dark:bg-[#161B22]">
          <Layers className="mx-auto h-7 w-7 text-[#8B949E]" />
          <p className="mt-2.5 text-sm font-bold text-[#1F2328] dark:text-white">
            No published learning paths available yet
          </p>
          <p className="mt-1 text-xs text-[#656D76] dark:text-[#8B949E]">
            Once curriculum paths matching these filters are published, they will appear here automatically.
          </p>
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {paths.map((item) => {
            const isSelected = selectedPathId === item.id;
            const pct = item.enrollment?.progressPct ?? 0;
            const statusLabel = item.enrollment
              ? pct >= 100
                ? 'COMPLETED · 100%'
                : `IN PROGRESS · ${pct}%`
              : 'READY TO START';
            const statusTone = item.enrollment
              ? pct >= 100
                ? 'text-emerald-600 dark:text-emerald-400'
                : 'text-[#0284C7] dark:text-[#38BDF8]'
              : 'text-[#656D76] dark:text-[#8B949E]';

            return (
              <article
                key={item.id}
                onClick={() => void loadDetail(item.id)}
                className={`flex cursor-pointer flex-col justify-between rounded-2xl border bg-white p-4 transition hover:border-[#2EB4F0] dark:bg-[#161B22] ${
                  isSelected
                    ? 'border-[#2EB4F0] ring-1 ring-[#2EB4F0]/40'
                    : 'border-[#D0D7DE] dark:border-[#2D333B]'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className={`text-[10px] font-extrabold uppercase tracking-wider ${statusTone}`}>
                      {statusLabel}
                    </span>
                    <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-[#656D76] dark:text-[#8B949E]">
                      {item.youthSafe && <ShieldCheck className="h-3 w-3 text-emerald-500" />}
                      {LEVEL_LABELS[item.difficulty]}
                    </span>
                  </div>

                  <h3 className="mt-2 line-clamp-2 text-[15px] font-bold leading-snug text-[#1F2328] dark:text-white">
                    {item.title}
                  </h3>
                  <p className="mt-1 line-clamp-1 text-xs text-[#656D76] dark:text-[#8B949E]">
                    {item.summary || `${TRACK_LABELS[item.track]} structured learning track`}
                  </p>

                  {/* Thin SkillMeet progress bar */}
                  <div className="mt-3.5 h-1.5 w-full overflow-hidden rounded-full bg-[#EBEDF0] dark:bg-[#21262D]">
                    <div
                      className={`h-full rounded-full transition-all ${
                        pct >= 100 ? 'bg-emerald-500' : 'bg-[#2EB4F0]'
                      }`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>

                <div className="mt-3.5 flex items-center justify-between gap-2 pt-1 text-[11px] text-[#656D76] dark:text-[#8B949E]">
                  <div className="flex min-w-0 items-center gap-2">
                    <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-[#2EB4F0]/15 text-[10px] font-black text-[#0284C7] dark:text-[#38BDF8]">
                      {TRACK_LABELS[item.track].slice(0, 2).toUpperCase()}
                    </span>
                    <span className="truncate font-medium text-[#1F2328] dark:text-[#C9D1D9]">
                      {TRACK_LABELS[item.track]}
                    </span>
                  </div>
                  <span className="shrink-0">
                    {item.moduleCount ?? 0} modules · {item.estimatedHours}h
                  </span>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Selected Path Modules & Progress Drawer/Card */}
      {selectedPathId && (
        <section
          aria-labelledby="path-detail-heading"
          className="rounded-2xl border border-[#2EB4F0]/50 bg-white p-5 dark:border-[#2EB4F0]/40 dark:bg-[#161B22]"
        >
          <div className="flex items-center justify-between gap-3 border-b border-[#D0D7DE] pb-4 dark:border-[#2D333B]">
            <h2 id="path-detail-heading" className="text-base font-black text-[#1F2328] dark:text-white">
              Path Modules &amp; Progress
            </h2>
            <button
              type="button"
              onClick={() => {
                setSelectedPathId(null);
                setDetail(null);
              }}
              aria-label="Close path details"
              className="grid h-7 w-7 place-items-center rounded-lg text-[#656D76] hover:bg-black/5 dark:text-[#8B949E] dark:hover:bg-white/10"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {loadingDetail ? (
            <p className="py-10 text-center text-xs text-[#656D76] dark:text-[#8B949E]">
              Loading path modules…
            </p>
          ) : detailError ? (
            <div role="alert" className="mt-4 rounded-xl border border-red-400/50 bg-red-500/10 p-4 text-xs text-red-900 dark:text-red-200">
              {detailError}
            </div>
          ) : detail ? (
            <div className="mt-4 space-y-4">
              <div className="rounded-xl border border-[#D0D7DE] bg-[#F6F8FA] p-4 dark:border-[#2D333B] dark:bg-[#1C2128]">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h3 className="text-sm font-black text-[#1F2328] dark:text-white">{detail.path.title}</h3>
                    <p className="mt-1 text-xs text-[#656D76] dark:text-[#8B949E]">
                      {detail.path.summary || 'Structured skill progression path.'}
                    </p>
                    <p className="mt-1.5 inline-flex items-center gap-2 text-[11px] text-[#656D76] dark:text-[#8B949E]">
                      <Clock className="h-3.5 w-3.5" /> {detail.path.estimatedHours} hrs · {detail.modules.length} modules
                    </p>
                  </div>
                  {!detail.enrollment ? (
                    <button
                      type="button"
                      disabled={enrollingPathId === detail.path.id}
                      onClick={() => void handleEnroll(detail.path.id)}
                      className="rounded-lg bg-[#2EB4F0] px-4 py-2 text-xs font-bold text-[#07111A] hover:bg-[#49C2F7] disabled:opacity-50"
                    >
                      {enrollingPathId === detail.path.id ? 'Enrolling…' : 'Enroll in Path'}
                    </button>
                  ) : (
                    <span className="rounded-full bg-emerald-500/15 px-3 py-1 text-xs font-bold text-emerald-700 dark:text-emerald-400">
                      {detail.enrollment.progressPct}% Complete
                    </span>
                  )}
                </div>

                {detail.enrollment && (
                  <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-[#D0D7DE] dark:bg-[#2D333B]">
                    <div
                      className="h-full rounded-full bg-emerald-500 transition-all"
                      style={{ width: `${detail.enrollment.progressPct}%` }}
                    />
                  </div>
                )}
              </div>

              {detail.modules.length === 0 ? (
                <p className="rounded-xl border border-dashed border-[#D0D7DE] bg-[#F6F8FA] p-4 text-center text-xs text-[#656D76] dark:border-[#2D333B] dark:bg-[#0E1217] dark:text-[#8B949E]">
                  No modules have been added to this path yet.
                </p>
              ) : (
                <ol className="space-y-2.5">
                  {detail.modules.map((mod) => {
                    const currentStatus = progressByModule.get(mod.id) ?? 'not_started';
                    return (
                      <li
                        key={mod.id}
                        className="rounded-xl border border-[#D0D7DE] bg-white p-3.5 dark:border-[#2D333B] dark:bg-[#1C2128]"
                      >
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <div className="flex items-start gap-2.5">
                            <span className="mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-[#F6F8FA] text-xs font-bold text-[#1F2328] dark:bg-[#0E1217] dark:text-[#F0F6FC]">
                              {mod.position}
                            </span>
                            <div>
                              <div className="flex flex-wrap items-center gap-1.5">
                                <ModuleTypeIcon type={mod.moduleType} />
                                <span className="text-xs font-bold text-[#1F2328] dark:text-white">
                                  {mod.title}
                                </span>
                                <span className="rounded bg-[#F6F8FA] px-1.5 py-0.5 text-[10px] font-semibold text-[#656D76] dark:bg-[#0E1217] dark:text-[#8B949E]">
                                  {MODULE_TYPE_LABELS[mod.moduleType]}
                                </span>
                                {!mod.isRequired && (
                                  <span className="rounded bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800 dark:text-amber-300">
                                    Optional
                                  </span>
                                )}
                              </div>
                              {mod.summary && (
                                <p className="mt-1 text-[11px] text-[#656D76] dark:text-[#8B949E]">
                                  {mod.summary}
                                </p>
                              )}
                              <p className="mt-1 text-[11px] text-[#8B949E]">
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
                                className="rounded-lg border border-[#D0D7DE] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#1F2328] disabled:opacity-50 dark:border-[#2D333B] dark:bg-[#0E1217] dark:text-white"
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
      )}
    </div>
  );
}
