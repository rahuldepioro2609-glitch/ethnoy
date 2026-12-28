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

  return (
    <aside aria-label="BalaTalent assistant widgets" className="space-y-4">
      {/* AI Mentor Quick Launcher (Prefills Mentor Tab — Zero Fake Replies) */}
      <section className="rounded-2xl border border-[#E7E3EF] bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-[#17132E]">
        <div className="flex items-center gap-2.5">
          <span className="grid h-9 w-9 place-items-center rounded-xl bg-gradient-to-br from-[#6525D9] to-[#8B5CF6] text-white">
            <Sparkles className="h-4.5 w-4.5" />
          </span>
          <div>
            <h2 className="text-sm font-black text-[#17132B] dark:text-white">AI Mentor</h2>
            <p className="text-[11px] text-[#64748B] dark:text-slate-400">Live session composer</p>
          </div>
        </div>
        <p className="mt-2.5 text-xs leading-5 text-[#64748B] dark:text-slate-400">
          Ask anything about learning, coding hints, exams, or career planning.
        </p>
        <form onSubmit={handleMentorSubmit} className="mt-3 flex items-center gap-1.5 rounded-full border border-[#E7E3EF] bg-[#F8F7FC] p-1 pl-3 dark:border-slate-700 dark:bg-slate-900">
          <input
            type="text"
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            maxLength={400}
            placeholder="Ask BalaTalent AI…"
            aria-label="Ask AI Mentor"
            className="min-w-0 flex-1 bg-transparent text-xs text-[#17132B] placeholder:text-slate-400 focus:outline-none dark:text-white"
          />
          <button
            type="submit"
            disabled={!prompt.trim()}
            aria-label="Open AI Mentor with prompt"
            className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-[#6525D9] text-white hover:bg-[#4C1D95] disabled:opacity-40"
          >
            <Send className="h-3.5 w-3.5" />
          </button>
        </form>
        <button
          type="button"
          onClick={() => onNavigateTab('mentor')}
          className="mt-2.5 inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-[#F6F2FF] py-1.5 text-[11px] font-bold text-[#6525D9] hover:bg-purple-100 dark:bg-purple-950/50 dark:text-purple-300"
        >
          <Bot className="h-3.5 w-3.5" /> Open Mentor Workspace
        </button>
      </section>

      {/* DB-Backed Today's Tasks */}
      <section className="rounded-2xl border border-[#E7E3EF] bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-[#17132E]">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <ListTodo className="h-4 w-4 text-[#6525D9] dark:text-purple-300" />
            <h2 className="text-sm font-black text-[#17132B] dark:text-white">
              Today&apos;s Tasks ({tasks.length})
            </h2>
          </div>
        </div>

        {tasksError && (
          <div
            role="alert"
            className="mt-2 flex items-center gap-1.5 rounded-lg border border-red-200 bg-red-50 px-2.5 py-1.5 text-[11px] text-red-800"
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
            className="min-w-0 flex-1 rounded-lg border border-[#E7E3EF] bg-[#F8F7FC] px-2.5 py-1.5 text-xs text-[#17132B] placeholder:text-slate-400 focus:border-[#6525D9] focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
          />
          <button
            type="submit"
            disabled={creatingTask || newTaskTitle.trim().length < 2}
            aria-label="Create task"
            className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-[#6525D9] text-white hover:bg-[#4C1D95] disabled:opacity-40"
          >
            <Plus className="h-4 w-4" />
          </button>
        </form>

        <div className="mt-3 max-h-56 space-y-1.5 overflow-y-auto pr-0.5">
          {tasksLoading && tasks.length === 0 ? (
            <p className="text-[11px] text-[#64748B]">Loading tasks…</p>
          ) : tasks.length === 0 ? (
            <p className="rounded-xl border border-dashed border-[#E7E3EF] bg-[#F8F7FC] p-3 text-center text-[11px] text-[#64748B] dark:border-slate-700 dark:bg-slate-900/50">
              No tasks yet. Add your next goal above.
            </p>
          ) : (
            tasks.map((task) => {
              const busy = busyTaskId === task.id;
              return (
                <div
                  key={task.id}
                  className="flex items-center gap-2 rounded-xl border border-[#E7E3EF] bg-[#F8F7FC] px-2.5 py-2 text-xs dark:border-slate-700 dark:bg-slate-900/60"
                >
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleToggleTask(task)}
                    className="flex min-w-0 flex-1 items-center gap-2 text-left disabled:opacity-50"
                  >
                    {task.completed ? (
                      <CheckCircle2 className="h-4 w-4 shrink-0 text-[#6525D9]" />
                    ) : (
                      <Circle className="h-4 w-4 shrink-0 text-slate-400" />
                    )}
                    <span
                      className={`truncate text-[11px] font-semibold ${
                        task.completed ? 'text-slate-400 line-through' : 'text-[#17132B] dark:text-slate-200'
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
                    className="grid h-6 w-6 shrink-0 place-items-center rounded-md text-slate-400 hover:bg-slate-200 hover:text-slate-700 disabled:opacity-50 dark:hover:bg-slate-800"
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
      <section className="rounded-2xl border border-[#E7E3EF] bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-[#17132E]">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Bell className="h-4 w-4 text-[#6525D9] dark:text-purple-300" />
            <h2 className="text-sm font-black text-[#17132B] dark:text-white">Latest Notifications</h2>
          </div>
        </div>
        <div className="mt-3 space-y-2">
          {notifications.length === 0 ? (
            <p className="rounded-xl border border-dashed border-[#E7E3EF] bg-[#F8F7FC] p-3 text-center text-[11px] text-[#64748B] dark:border-slate-700 dark:bg-slate-900/50">
              You&apos;re all caught up. No recent notifications.
            </p>
          ) : (
            notifications.slice(0, 5).map((n) => (
              <button
                key={n.id}
                type="button"
                onClick={() => {
                  if (n.targetTab) onNavigateTab(n.targetTab);
                }}
                className="flex w-full items-start gap-2.5 rounded-xl border border-[#E7E3EF] bg-[#F8F7FC] p-2.5 text-left hover:border-[#C4B5FD] dark:border-slate-700 dark:bg-slate-900/60"
              >
                <span
                  className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${
                    n.readAt ? 'bg-slate-300 dark:bg-slate-600' : 'bg-[#6525D9]'
                  }`}
                  aria-hidden="true"
                />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[11px] font-bold text-[#17132B] dark:text-white">{n.title}</p>
                  <p className="mt-0.5 line-clamp-2 text-[10px] text-[#64748B] dark:text-slate-400">{n.body}</p>
                  <p className="mt-1 text-[10px] font-medium text-slate-400">{formatRelativeTime(n.createdAt)}</p>
                </div>
              </button>
            ))
          )}
        </div>
      </section>
    </aside>
  );
}
