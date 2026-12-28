import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  Archive,
  Bell,
  Bot,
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
    enrolledCount: number;
    solvedCount: number;
    activeTasksCount?: number;
    verifiedSkillsCount: number;
  };
  onAskMentor: (prompt: string) => void;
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
  onAskMentor,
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

  const pendingTasks = tasks.filter((t) => !t.completed).length;

  return (
    <aside aria-label="BalaTalent assistant widgets" className="space-y-4">
      {/* Primary CTA button */}
      <button
        type="button"
        onClick={() => onNavigateTab('mentor')}
        className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-zinc-950 px-4 py-2.5 text-xs font-bold text-white transition hover:bg-zinc-800 dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-200"
      >
        <Sparkles className="h-3.5 w-3.5" /> Open AI Mentor
      </button>

      {/* Live Stats 2x2 Grid (SkillMeet style) */}
      <section className="rounded-2xl border border-zinc-200 bg-white p-4 dark:border-[#2A2D36] dark:bg-[#16181D]">
        <div className="flex items-center gap-2">
          <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" aria-hidden="true" />
          <h2 className="text-[11px] font-bold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
            Live Stats
          </h2>
        </div>
        <div className="mt-3 grid grid-cols-2 gap-2.5">
          {[
            { label: 'Paths Active', value: liveStats.enrolledCount },
            { label: 'Solved', value: liveStats.solvedCount },
            { label: 'Open Tasks', value: pendingTasks },
            { label: 'Verified', value: liveStats.verifiedSkillsCount },
          ].map((stat) => (
            <div
              key={stat.label}
              className="rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2.5 text-center dark:border-[#2A2D36] dark:bg-[#1E2028]"
            >
              <p className="text-xl font-black text-zinc-950 dark:text-white">{stat.value}</p>
              <p className="mt-0.5 text-[10px] font-semibold uppercase tracking-wide text-zinc-500 dark:text-zinc-400">
                {stat.label}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* AI Mentor Quick Launcher (Prefills Mentor Tab — Zero Fake Replies) */}
      <section className="rounded-2xl border border-zinc-200 bg-white p-4 dark:border-[#2A2D36] dark:bg-[#16181D]">
        <div className="flex items-center gap-2.5">
          <span className="grid h-8 w-8 place-items-center rounded-lg border border-zinc-200 bg-zinc-100 text-zinc-900 dark:border-[#2A2D36] dark:bg-[#1E2028] dark:text-white">
            <Bot className="h-4 w-4" />
          </span>
          <div>
            <h2 className="text-xs font-bold text-zinc-950 dark:text-white">AI Mentor</h2>
            <p className="text-[10px] text-zinc-500 dark:text-zinc-400">Live session composer</p>
          </div>
        </div>
        <form
          onSubmit={handleMentorSubmit}
          className="mt-3 flex items-center gap-1.5 rounded-xl border border-zinc-200 bg-zinc-50 p-1 pl-3 dark:border-[#2A2D36] dark:bg-[#0D0E12]"
        >
          <input
            type="text"
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            maxLength={400}
            placeholder="Ask BalaTalent AI…"
            aria-label="Ask AI Mentor"
            className="min-w-0 flex-1 bg-transparent text-xs text-zinc-900 placeholder:text-zinc-400 focus:outline-none dark:text-white dark:placeholder:text-zinc-500"
          />
          <button
            type="submit"
            disabled={!prompt.trim()}
            aria-label="Open AI Mentor with prompt"
            className="grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-zinc-950 text-white hover:bg-zinc-800 disabled:opacity-40 dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-200"
          >
            <Send className="h-3.5 w-3.5" />
          </button>
        </form>
      </section>

      {/* DB-Backed Today's Tasks */}
      <section className="rounded-2xl border border-zinc-200 bg-white p-4 dark:border-[#2A2D36] dark:bg-[#16181D]">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <ListTodo className="h-3.5 w-3.5 text-zinc-600 dark:text-zinc-300" />
            <h2 className="text-[11px] font-bold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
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
            className="min-w-0 flex-1 rounded-lg border border-zinc-200 bg-zinc-50 px-2.5 py-1.5 text-xs text-zinc-900 placeholder:text-zinc-400 focus:border-zinc-500 focus:outline-none dark:border-[#2A2D36] dark:bg-[#0D0E12] dark:text-white dark:placeholder:text-zinc-500"
          />
          <button
            type="submit"
            disabled={creatingTask || newTaskTitle.trim().length < 2}
            aria-label="Create task"
            className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-zinc-950 text-white hover:bg-zinc-800 disabled:opacity-40 dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-200"
          >
            <Plus className="h-4 w-4" />
          </button>
        </form>

        <div className="mt-3 max-h-56 space-y-1.5 overflow-y-auto pr-0.5">
          {tasksLoading && tasks.length === 0 ? (
            <p className="text-[11px] text-zinc-500 dark:text-zinc-400">Loading tasks…</p>
          ) : tasks.length === 0 ? (
            <p className="rounded-xl border border-dashed border-zinc-200 bg-zinc-50 p-3 text-center text-[11px] text-zinc-500 dark:border-[#2A2D36] dark:bg-[#0D0E12] dark:text-zinc-400">
              No tasks yet. Add your next goal above.
            </p>
          ) : (
            tasks.map((task) => {
              const busy = busyTaskId === task.id;
              return (
                <div
                  key={task.id}
                  className="flex items-center gap-2 rounded-xl border border-zinc-200 bg-zinc-50 px-2.5 py-2 text-xs dark:border-[#2A2D36] dark:bg-[#1E2028]"
                >
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleToggleTask(task)}
                    className="flex min-w-0 flex-1 items-center gap-2 text-left disabled:opacity-50"
                  >
                    {task.completed ? (
                      <CheckCircle2 className="h-4 w-4 shrink-0 text-zinc-900 dark:text-white" />
                    ) : (
                      <Circle className="h-4 w-4 shrink-0 text-zinc-400 dark:text-zinc-500" />
                    )}
                    <span
                      className={`truncate text-[11px] font-medium ${
                        task.completed
                          ? 'text-zinc-400 line-through dark:text-zinc-500'
                          : 'text-zinc-900 dark:text-zinc-100'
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
                    className="grid h-6 w-6 shrink-0 place-items-center rounded-md text-zinc-400 hover:bg-zinc-200 hover:text-zinc-800 disabled:opacity-50 dark:text-zinc-500 dark:hover:bg-zinc-800 dark:hover:text-zinc-200"
                  >
                    <Archive className="h-3 w-3" />
                  </button>
                </div>
              );
            })
          )}
        </div>
      </section>

      {/* Latest Notifications */}
      <section className="rounded-2xl border border-zinc-200 bg-white p-4 dark:border-[#2A2D36] dark:bg-[#16181D]">
        <div className="flex items-center gap-2">
          <Bell className="h-3.5 w-3.5 text-zinc-600 dark:text-zinc-300" />
          <h2 className="text-[11px] font-bold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
            Notifications
          </h2>
        </div>
        <div className="mt-3 space-y-2">
          {notifications.length === 0 ? (
            <p className="rounded-xl border border-dashed border-zinc-200 bg-zinc-50 p-3 text-center text-[11px] text-zinc-500 dark:border-[#2A2D36] dark:bg-[#0D0E12] dark:text-zinc-400">
              All caught up. No new notifications.
            </p>
          ) : (
            notifications.slice(0, 5).map((n) => (
              <button
                key={n.id}
                type="button"
                onClick={() => {
                  if (n.targetTab) onNavigateTab(n.targetTab);
                }}
                className="flex w-full items-start gap-2.5 rounded-xl border border-zinc-200 bg-zinc-50 p-2.5 text-left transition hover:border-zinc-400 dark:border-[#2A2D36] dark:bg-[#1E2028] dark:hover:border-zinc-500"
              >
                <span
                  className={`mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full ${
                    n.readAt ? 'bg-zinc-300 dark:bg-zinc-600' : 'bg-zinc-950 dark:bg-white'
                  }`}
                  aria-hidden="true"
                />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[11px] font-semibold text-zinc-950 dark:text-white">{n.title}</p>
                  <p className="mt-0.5 line-clamp-2 text-[10px] text-zinc-500 dark:text-zinc-400">{n.body}</p>
                  <p className="mt-1 text-[10px] text-zinc-400 dark:text-zinc-500">{formatRelativeTime(n.createdAt)}</p>
                </div>
              </button>
            ))
          )}
        </div>
      </section>
    </aside>
  );
}
