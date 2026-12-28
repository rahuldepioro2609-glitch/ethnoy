import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  Archive,
  Bell,
  CheckCircle2,
  Circle,
  ListTodo,
  Plus,
  Send,
  Sparkles,
} from 'lucide-react';
import {
  archiveLearnerTask,
  createLearnerTask,
  fetchLearnerTasks,
  formatBalaTalentError,
  updateLearnerTask,
  type BalaTalentLearnerTask,
  type BalaTalentNotification,
} from './api';

export interface BalaTalentRightSidebarProps {
  notifications: BalaTalentNotification[];
  liveStats: {
    pathsLive: number;
    problemsLive: number;
    currentStreak: number;
    maxStreak: number;
  };
  trendingSkills: string[];
  onAskMentor: (prompt: string) => void;
  onSelectSkill?: (skill: string) => void;
  onNavigateTab: (tab: string) => void;
}

function formatRelativeTime(iso: string): string {
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return iso;
  const diffSec = Math.max(0, Math.floor((Date.now() - ms) / 1000));
  if (diffSec < 60) return 'just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  return `${Math.floor(diffHr / 24)}d ago`;
}

export function BalaTalentRightSidebar({
  notifications,
  liveStats,
  trendingSkills,
  onAskMentor,
  onSelectSkill,
  onNavigateTab,
}: BalaTalentRightSidebarProps) {
  const [prompt, setPrompt] = useState('');
  const [tasks, setTasks] = useState<BalaTalentLearnerTask[]>([]);
  const [tasksLoading, setTasksLoading] = useState(false);
  const [tasksError, setTasksError] = useState<string | null>(null);
  const [newTaskTitle, setNewTaskTitle] = useState('');
  const [creatingTask, setCreatingTask] = useState(false);
  const [busyTaskId, setBusyTaskId] = useState<string | null>(null);

  const loadTasks = useCallback(async () => {
    setTasksLoading(true);
    setTasksError(null);
    try {
      const res = await fetchLearnerTasks();
      setTasks(res.tasks);
    } catch (err) {
      setTasksError(formatBalaTalentError(err));
    } finally {
      setTasksLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadTasks();
  }, [loadTasks]);

  const handleMentorSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = prompt.trim();
    if (!trimmed) return;
    onAskMentor(trimmed);
    setPrompt('');
  };

  const handleAddTask = async (e: React.FormEvent) => {
    e.preventDefault();
    const title = newTaskTitle.trim();
    if (title.length < 2) return;
    setCreatingTask(true);
    setTasksError(null);
    try {
      const res = await createLearnerTask({ title });
      setTasks((prev) => [res.task, ...prev]);
      setNewTaskTitle('');
    } catch (err) {
      setTasksError(formatBalaTalentError(err));
    } finally {
      setCreatingTask(false);
    }
  };

  const handleToggleTask = async (task: BalaTalentLearnerTask) => {
    setBusyTaskId(task.id);
    setTasksError(null);
    try {
      const res = await updateLearnerTask(task.id, { completed: !task.completed });
      setTasks((prev) => prev.map((t) => (t.id === task.id ? res.task : t)));
    } catch (err) {
      setTasksError(formatBalaTalentError(err));
    } finally {
      setBusyTaskId(null);
    }
  };

  const handleArchiveTask = async (taskId: string) => {
    setBusyTaskId(taskId);
    setTasksError(null);
    try {
      await archiveLearnerTask(taskId);
      setTasks((prev) => prev.filter((t) => t.id !== taskId));
    } catch (err) {
      setTasksError(formatBalaTalentError(err));
    } finally {
      setBusyTaskId(null);
    }
  };

  return (
    <aside aria-label="BalaTalent assistant widgets" className="space-y-4">
      {/* Sky-blue full-width CTA (SkillMeet "Post a Job" style) */}
      <button
        type="button"
        onClick={() => onNavigateTab('mentor')}
        className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#2EB4F0] px-4 py-2.5 text-sm font-bold text-[#07111A] shadow-xs transition hover:bg-[#49C2F7]"
      >
        <Sparkles className="h-4 w-4" /> Ask AI Mentor
      </button>

      {/* Live Stats 2x2 Grid (exact SkillMeet style) */}
      <section className="rounded-2xl border border-[#D0D7DE] bg-white p-4 dark:border-[#2D333B] dark:bg-[#161B22]">
        <div className="flex items-center gap-2">
          <span className="h-2 w-2 rounded-full bg-emerald-400" aria-hidden="true" />
          <h2 className="text-[11px] font-bold uppercase tracking-wider text-[#656D76] dark:text-[#8B949E]">
            Live Stats
          </h2>
        </div>
        <div className="mt-3 grid grid-cols-2 gap-2.5">
          {[
            { label: 'Paths Live', value: liveStats.pathsLive },
            { label: 'Problems', value: liveStats.problemsLive },
            { label: 'Code Streak', value: liveStats.currentStreak },
            { label: 'Max Streak', value: liveStats.maxStreak },
          ].map((stat) => (
            <div
              key={stat.label}
              className="rounded-xl border border-[#D0D7DE] bg-[#F6F8FA] px-3 py-3 text-center dark:border-[#2D333B] dark:bg-[#1C2128]"
            >
              <p className="text-2xl font-black tracking-tight text-[#0284C7] dark:text-[#38BDF8]">
                {stat.value}
              </p>
              <p className="mt-0.5 text-[10px] font-semibold uppercase tracking-wide text-[#656D76] dark:text-[#8B949E]">
                {stat.label}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* AI Mentor Quick Prompt */}
      <section className="rounded-2xl border border-[#D0D7DE] bg-white p-4 dark:border-[#2D333B] dark:bg-[#161B22]">
        <div className="flex items-center gap-2">
          <span className="h-2 w-2 rounded-full bg-[#38BDF8]" aria-hidden="true" />
          <h2 className="text-[11px] font-bold uppercase tracking-wider text-[#656D76] dark:text-[#8B949E]">
            Quick Prompt
          </h2>
        </div>
        <form
          onSubmit={handleMentorSubmit}
          className="mt-3 flex items-center gap-1.5 rounded-xl border border-[#D0D7DE] bg-[#F6F8FA] p-1 pl-3 dark:border-[#2D333B] dark:bg-[#0E1217]"
        >
          <input
            type="text"
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            maxLength={400}
            placeholder="Ask BalaTalent AI…"
            aria-label="Ask AI Mentor"
            className="min-w-0 flex-1 bg-transparent text-xs text-[#1F2328] placeholder:text-[#656D76] focus:outline-none dark:text-[#F0F6FC] dark:placeholder:text-[#8B949E]"
          />
          <button
            type="submit"
            disabled={!prompt.trim()}
            aria-label="Open AI Mentor with prompt"
            className="grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-[#2EB4F0] text-[#07111A] hover:bg-[#49C2F7] disabled:opacity-40"
          >
            <Send className="h-3.5 w-3.5" />
          </button>
        </form>
      </section>

      {/* Today's Tasks (DB-backed) */}
      <section className="rounded-2xl border border-[#D0D7DE] bg-white p-4 dark:border-[#2D333B] dark:bg-[#161B22]">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <ListTodo className="h-3.5 w-3.5 text-[#0284C7] dark:text-[#38BDF8]" />
            <h2 className="text-[11px] font-bold uppercase tracking-wider text-[#656D76] dark:text-[#8B949E]">
              Today&apos;s Tasks ({tasks.length})
            </h2>
          </div>
        </div>

        {tasksError && (
          <div
            role="alert"
            className="mt-2 flex items-center gap-1.5 rounded-lg border border-red-300 bg-red-50 px-2.5 py-1.5 text-[11px] text-red-800 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300"
          >
            <AlertCircle className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">{tasksError}</span>
          </div>
        )}

        <form onSubmit={(e) => void handleAddTask(e)} className="mt-3 flex gap-1.5">
          <input
            type="text"
            value={newTaskTitle}
            onChange={(e) => setNewTaskTitle(e.target.value)}
            maxLength={160}
            placeholder="Add a task…"
            aria-label="Add new task"
            className="min-w-0 flex-1 rounded-lg border border-[#D0D7DE] bg-[#F6F8FA] px-2.5 py-1.5 text-xs text-[#1F2328] placeholder:text-[#656D76] focus:border-[#38BDF8] focus:outline-none dark:border-[#2D333B] dark:bg-[#0E1217] dark:text-[#F0F6FC] dark:placeholder:text-[#8B949E]"
          />
          <button
            type="submit"
            disabled={creatingTask || newTaskTitle.trim().length < 2}
            aria-label="Create task"
            className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-[#2EB4F0] text-[#07111A] hover:bg-[#49C2F7] disabled:opacity-40"
          >
            <Plus className="h-4 w-4" />
          </button>
        </form>

        <div className="mt-3 max-h-52 space-y-1.5 overflow-y-auto pr-0.5">
          {tasksLoading && tasks.length === 0 ? (
            <p className="text-[11px] text-[#656D76] dark:text-[#8B949E]">Loading tasks…</p>
          ) : tasks.length === 0 ? (
            <p className="rounded-xl border border-dashed border-[#D0D7DE] bg-[#F6F8FA] p-3 text-center text-[11px] text-[#656D76] dark:border-[#2D333B] dark:bg-[#0E1217] dark:text-[#8B949E]">
              No tasks yet. Add your next goal above.
            </p>
          ) : (
            tasks.map((task) => {
              const busy = busyTaskId === task.id;
              return (
                <div
                  key={task.id}
                  className="flex items-center gap-2 rounded-xl border border-[#D0D7DE] bg-[#F6F8FA] px-2.5 py-2 text-xs dark:border-[#2D333B] dark:bg-[#1C2128]"
                >
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleToggleTask(task)}
                    className="flex min-w-0 flex-1 items-center gap-2 text-left disabled:opacity-50"
                  >
                    {task.completed ? (
                      <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-500" />
                    ) : (
                      <Circle className="h-4 w-4 shrink-0 text-[#8B949E]" />
                    )}
                    <span
                      className={`truncate text-[11px] font-medium ${
                        task.completed
                          ? 'text-[#8B949E] line-through'
                          : 'text-[#1F2328] dark:text-[#F0F6FC]'
                      }`}
                    >
                      {task.title}
                    </span>
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleArchiveTask(task.id)}
                    aria-label={`Archive task ${task.title}`}
                    className="grid h-6 w-6 shrink-0 place-items-center rounded-md text-[#8B949E] hover:bg-black/10 hover:text-[#1F2328] disabled:opacity-50 dark:hover:bg-white/10 dark:hover:text-white"
                  >
                    <Archive className="h-3 w-3" />
                  </button>
                </div>
              );
            })
          )}
        </div>
      </section>

      {/* Trending Skills (exact SkillMeet green pill badges from real data) */}
      <section className="rounded-2xl border border-[#D0D7DE] bg-white p-4 dark:border-[#2D333B] dark:bg-[#161B22]">
        <h2 className="text-[11px] font-bold uppercase tracking-wider text-[#656D76] dark:text-[#8B949E]">
          Trending Skills
        </h2>
        {trendingSkills.length === 0 ? (
          <p className="mt-2.5 text-[11px] text-[#656D76] dark:text-[#8B949E]">
            Computed from active learning paths and postings.
          </p>
        ) : (
          <>
            <div className="mt-3 flex flex-wrap gap-1.5">
              {trendingSkills.slice(0, 12).map((skill) => (
                <button
                  key={skill}
                  type="button"
                  onClick={() => onSelectSkill?.(skill)}
                  className="rounded-md border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1 text-[11px] font-semibold text-emerald-700 transition hover:bg-emerald-500/20 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-300"
                >
                  {skill}
                </button>
              ))}
            </div>
            <p className="mt-2.5 text-[10px] text-[#656D76] dark:text-[#8B949E]">
              Computed from active paths &amp; postings
            </p>
          </>
        )}
      </section>

      {/* Notifications */}
      <section className="rounded-2xl border border-[#D0D7DE] bg-white p-4 dark:border-[#2D333B] dark:bg-[#161B22]">
        <div className="flex items-center gap-2">
          <Bell className="h-3.5 w-3.5 text-[#656D76] dark:text-[#8B949E]" />
          <h2 className="text-[11px] font-bold uppercase tracking-wider text-[#656D76] dark:text-[#8B949E]">
            Notifications
          </h2>
        </div>
        <div className="mt-3 space-y-2">
          {notifications.length === 0 ? (
            <p className="rounded-xl border border-dashed border-[#D0D7DE] bg-[#F6F8FA] p-3 text-center text-[11px] text-[#656D76] dark:border-[#2D333B] dark:bg-[#0E1217] dark:text-[#8B949E]">
              All caught up. No new notifications.
            </p>
          ) : (
            notifications.slice(0, 4).map((n) => (
              <button
                key={n.id}
                type="button"
                onClick={() => {
                  if (n.targetTab) onNavigateTab(n.targetTab);
                }}
                className="flex w-full items-start gap-2.5 rounded-xl border border-[#D0D7DE] bg-[#F6F8FA] p-2.5 text-left transition hover:border-[#38BDF8] dark:border-[#2D333B] dark:bg-[#1C2128]"
              >
                <span
                  className={`mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full ${
                    n.readAt ? 'bg-[#8B949E]/40' : 'bg-[#38BDF8]'
                  }`}
                  aria-hidden="true"
                />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[11px] font-semibold text-[#1F2328] dark:text-[#F0F6FC]">{n.title}</p>
                  <p className="mt-0.5 line-clamp-2 text-[10px] text-[#656D76] dark:text-[#8B949E]">{n.body}</p>
                  <p className="mt-1 text-[10px] text-[#8B949E]">{formatRelativeTime(n.createdAt)}</p>
                </div>
              </button>
            ))
          )}
        </div>
      </section>
    </aside>
  );
}
