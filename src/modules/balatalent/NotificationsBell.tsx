import React, { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { AlertCircle, Bell, CheckCheck, Lock, RefreshCw, SlidersHorizontal, X } from 'lucide-react';
import {
  fetchLearnerNotificationPreferences,
  fetchLearnerNotifications,
  fetchLearnerUnreadNotificationSummary,
  formatBalaTalentError,
  markAllLearnerNotificationsRead,
  markLearnerNotificationRead,
  NOTIFICATION_CATEGORIES,
  updateLearnerNotificationPreferences,
  type BalaTalentNotification,
  type NotificationCategory,
  type NotificationPreferences,
  type UnreadNotificationSummary,
} from './api';
import {
  fetchInstitutionNotificationPreferences,
  fetchInstitutionNotifications,
  fetchInstitutionUnreadNotificationSummary,
  formatAuthoringError,
  markAllInstitutionNotificationsRead,
  markInstitutionNotificationRead,
  updateInstitutionNotificationPreferences,
} from './authoringApi';

export interface NotificationsBellProps {
  scope: 'learner' | 'institution';
  onNavigateTab?: (tab: string) => void;
}

const CATEGORY_STYLES: Record<NotificationCategory, string> = {
  learning: 'bg-emerald-100 text-emerald-800',
  coding: 'bg-indigo-100 text-indigo-800',
  assessment: 'bg-sky-100 text-sky-800',
  portfolio: 'bg-violet-100 text-violet-800',
  mentor: 'bg-cyan-100 text-cyan-800',
  jobs: 'bg-amber-100 text-amber-900',
  safety: 'bg-rose-100 text-rose-800',
  system: 'bg-slate-200 text-slate-700',
};

function formatCategoryLabel(category: NotificationCategory): string {
  return category.charAt(0).toUpperCase() + category.slice(1);
}

function formatNotificationTime(iso: string): string {
  const parsed = new Date(iso);
  if (!Number.isFinite(parsed.getTime())) return iso;
  return parsed.toLocaleString(undefined, {
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function formatRelativeTime(iso: string): string {
  const parsed = new Date(iso);
  const ms = parsed.getTime();
  if (!Number.isFinite(ms)) return iso;
  const diffSeconds = Math.floor((Date.now() - ms) / 1000);
  if (diffSeconds < 0) return formatNotificationTime(iso);
  if (diffSeconds < 60) return 'Just now';
  const diffMinutes = Math.floor(diffSeconds / 60);
  if (diffMinutes < 60) return `${diffMinutes}m ago`;
  const diffHours = Math.floor(diffMinutes / 60);
  if (diffHours < 24) return `${diffHours}h ago`;
  const diffDays = Math.floor(diffHours / 24);
  if (diffDays < 7) return `${diffDays}d ago`;
  return formatNotificationTime(iso);
}

export function NotificationsBell({ scope, onNavigateTab }: NotificationsBellProps) {
  const panelId = useId();
  const containerRef = useRef<HTMLDivElement | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const [open, setOpen] = useState(false);
  const [showPreferences, setShowPreferences] = useState(false);
  const [selectedCategory, setSelectedCategory] = useState<'all' | NotificationCategory>('all');
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [notifications, setNotifications] = useState<BalaTalentNotification[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [unreadSummary, setUnreadSummary] = useState<UnreadNotificationSummary | null>(null);
  const [preferences, setPreferences] = useState<NotificationPreferences | null>(null);
  const [loading, setLoading] = useState(false);
  const [savingPref, setSavingPref] = useState<NotificationCategory | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [markingAll, setMarkingAll] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState('');

  const closeDrawer = useCallback((restoreFocus = false) => {
    setOpen(false);
    if (restoreFocus) {
      window.requestAnimationFrame(() => {
        triggerRef.current?.focus();
      });
    }
  }, []);

  const formatError = useCallback(
    (err: unknown) => (scope === 'learner' ? formatBalaTalentError(err) : formatAuthoringError(err)),
    [scope],
  );

  const loadNotifications = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [listRes, summaryRes] = await Promise.all([
        scope === 'learner'
          ? fetchLearnerNotifications(30)
          : fetchInstitutionNotifications(30),
        scope === 'learner'
          ? fetchLearnerUnreadNotificationSummary()
          : fetchInstitutionUnreadNotificationSummary(),
      ]);
      setNotifications(listRes.notifications);
      setUnreadCount(summaryRes.summary.totalUnread);
      setUnreadSummary(summaryRes.summary);
    } catch (err) {
      setError(formatError(err));
    } finally {
      setLoading(false);
    }
  }, [formatError, scope]);

  const loadPreferences = useCallback(async () => {
    try {
      const res =
        scope === 'learner'
          ? await fetchLearnerNotificationPreferences()
          : await fetchInstitutionNotificationPreferences();
      setPreferences(res.preferences);
    } catch (err) {
      setError(formatError(err));
    }
  }, [formatError, scope]);

  useEffect(() => {
    void loadNotifications();
  }, [loadNotifications]);

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        closeDrawer(true);
      }
    };
    const handleClickOutside = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        closeDrawer(false);
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    document.addEventListener('mousedown', handleClickOutside);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [closeDrawer, open]);

  const handleToggle = () => {
    setOpen((prev) => {
      const next = !prev;
      if (next) {
        void loadNotifications();
        void loadPreferences();
      }
      return next;
    });
  };

  const handleTogglePreferences = () => {
    setShowPreferences((prev) => {
      const next = !prev;
      if (next && !preferences) {
        void loadPreferences();
      }
      return next;
    });
  };

  const handleClearFilters = () => {
    setSelectedCategory('all');
    setUnreadOnly(false);
    setStatusMessage('Notification filters cleared.');
  };

  const handlePreferenceChange = async (category: NotificationCategory, nextEnabled: boolean) => {
    if (category === 'safety' || savingPref) return;
    setSavingPref(category);
    setError(null);
    try {
      const res =
        scope === 'learner'
          ? await updateLearnerNotificationPreferences({ [category]: nextEnabled })
          : await updateInstitutionNotificationPreferences({ [category]: nextEnabled });
      setPreferences(res.preferences);
      setStatusMessage(
        `${formatCategoryLabel(category)} notifications ${nextEnabled ? 'enabled' : 'muted'}.`,
      );
    } catch (err) {
      setError(formatError(err));
    } finally {
      setSavingPref(null);
    }
  };

  const handleMarkRead = async (item: BalaTalentNotification) => {
    if (item.readAt || busyId) return;
    setBusyId(item.id);
    setError(null);
    try {
      const res =
        scope === 'learner'
          ? await markLearnerNotificationRead(item.id)
          : await markInstitutionNotificationRead(item.id);
      setNotifications((prev) =>
        prev.map((row) => (row.id === item.id ? res.notification : row)),
      );
      if (!res.alreadyRead) {
        setUnreadCount((prev) => Math.max(0, prev - 1));
        setUnreadSummary((prev) => {
          if (!prev) return prev;
          const nextCount = Math.max(0, (prev.byCategory[item.category] ?? 0) - 1);
          return {
            totalUnread: Math.max(0, prev.totalUnread - 1),
            byCategory: {
              ...prev.byCategory,
              [item.category]: nextCount,
            },
          };
        });
        setStatusMessage(`Marked "${item.title}" as read.`);
      }
    } catch (err) {
      setError(formatError(err));
    } finally {
      setBusyId(null);
    }
  };

  const handleMarkAllRead = async () => {
    if (unreadCount === 0 || markingAll) return;
    setMarkingAll(true);
    setError(null);
    try {
      if (scope === 'learner') {
        await markAllLearnerNotificationsRead();
      } else {
        await markAllInstitutionNotificationsRead();
      }
      const nowIso = new Date().toISOString();
      setNotifications((prev) => prev.map((row) => (row.readAt ? row : { ...row, readAt: nowIso })));
      setUnreadCount(0);
      setUnreadSummary((prev) => {
        if (!prev) return prev;
        const cleared = Object.fromEntries(
          NOTIFICATION_CATEGORIES.map((category) => [category, 0]),
        ) as Record<NotificationCategory, number>;
        return { totalUnread: 0, byCategory: cleared };
      });
      setStatusMessage('All notifications marked as read.');
    } catch (err) {
      setError(formatError(err));
    } finally {
      setMarkingAll(false);
    }
  };

  const handleOpenItem = async (item: BalaTalentNotification) => {
    if (!item.readAt) {
      await handleMarkRead(item);
    }
    if (item.targetTab && onNavigateTab) {
      onNavigateTab(item.targetTab);
      closeDrawer(false);
    }
  };

  const bellAriaLabel =
    unreadCount > 0
      ? `Notifications (${unreadCount} unread)`
      : 'Notifications (no unread items)';

  const availableCategories = useMemo(() => {
    const present = new Set<NotificationCategory>();
    for (const item of notifications) {
      present.add(item.category);
    }
    if (unreadSummary) {
      for (const cat of NOTIFICATION_CATEGORIES) {
        if ((unreadSummary.byCategory[cat] ?? 0) > 0) {
          present.add(cat);
        }
      }
    }
    return NOTIFICATION_CATEGORIES.filter((cat) => present.has(cat));
  }, [notifications, unreadSummary]);

  const filteredNotifications = useMemo(
    () =>
      notifications.filter((item) => {
        if (unreadOnly && item.readAt) return false;
        if (selectedCategory !== 'all' && item.category !== selectedCategory) return false;
        return true;
      }),
    [notifications, selectedCategory, unreadOnly],
  );

  const hasActiveFilter = selectedCategory !== 'all' || unreadOnly;

  return (
    <div ref={containerRef} className="relative">
      <p role="status" aria-live="polite" className="sr-only">
        {statusMessage}
      </p>
      <button
        ref={triggerRef}
        type="button"
        onClick={handleToggle}
        aria-expanded={open}
        aria-controls={panelId}
        aria-label={bellAriaLabel}
        className="relative inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
      >
        <Bell className="h-3.5 w-3.5" aria-hidden="true" />
        <span className="hidden sm:inline">Notifications</span>
        {unreadCount > 0 && (
          <span
            aria-hidden="true"
            className="inline-flex min-w-[18px] items-center justify-center rounded-full bg-brand-700 px-1.5 py-0.5 text-[10px] font-bold leading-none text-white"
          >
            {unreadCount > 99 ? '99+' : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div
          id={panelId}
          role="region"
          aria-label="BalaTalent notifications drawer"
          className="absolute right-0 z-40 mt-2 w-80 sm:w-96 rounded-2xl border border-slate-200 bg-white shadow-xl"
        >
          <div className="flex items-center justify-between gap-2 border-b border-slate-100 px-4 py-3">
            <div>
              <h2 className="text-sm font-black text-slate-900">Notifications</h2>
              <p className="text-[11px] text-slate-500">
                {unreadCount > 0 ? `${unreadCount} unread` : 'All caught up'}
              </p>
            </div>
            <div className="flex items-center gap-1.5">
              {unreadCount > 0 && !showPreferences && (
                <button
                  type="button"
                  onClick={() => void handleMarkAllRead()}
                  disabled={markingAll || loading}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-bold text-slate-700 hover:bg-slate-100 disabled:opacity-50"
                >
                  <CheckCheck className="h-3 w-3" aria-hidden="true" />
                  {markingAll ? 'Marking…' : 'Mark all read'}
                </button>
              )}
              <button
                type="button"
                onClick={handleTogglePreferences}
                aria-pressed={showPreferences}
                aria-label="Notification preferences"
                className={`rounded-lg border p-1.5 ${
                  showPreferences
                    ? 'border-brand-300 bg-brand-50 text-brand-700'
                    : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                }`}
              >
                <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => void loadNotifications()}
                disabled={loading}
                aria-label="Refresh notifications"
                className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-50 disabled:opacity-50"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => closeDrawer(true)}
                aria-label="Close notifications"
                className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-50"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          </div>

          {!showPreferences && notifications.length > 0 && (
            <div
              aria-label="Filter notifications"
              className="flex flex-wrap items-center gap-1.5 border-b border-slate-100 bg-slate-50/70 px-4 py-2"
            >
              <button
                type="button"
                onClick={() => setSelectedCategory('all')}
                aria-pressed={selectedCategory === 'all'}
                className={`rounded-full px-2 py-0.5 text-[10px] font-bold transition ${
                  selectedCategory === 'all'
                    ? 'bg-slate-900 text-white'
                    : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-100'
                }`}
              >
                All
              </button>
              {availableCategories.map((cat) => {
                const unreadForCat = unreadSummary?.byCategory[cat] ?? 0;
                const active = selectedCategory === cat;
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setSelectedCategory(active ? 'all' : cat)}
                    aria-pressed={active}
                    className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold transition ${
                      active
                        ? 'ring-2 ring-slate-900 ' + CATEGORY_STYLES[cat]
                        : CATEGORY_STYLES[cat] + ' hover:opacity-85'
                    }`}
                  >
                    {formatCategoryLabel(cat)}
                    {unreadForCat > 0 && <span>{unreadForCat}</span>}
                  </button>
                );
              })}
              <button
                type="button"
                onClick={() => setUnreadOnly((prev) => !prev)}
                aria-pressed={unreadOnly}
                className={`ml-auto rounded-full px-2 py-0.5 text-[10px] font-bold transition ${
                  unreadOnly
                    ? 'bg-brand-700 text-white'
                    : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-100'
                }`}
              >
                Unread only
              </button>
            </div>
          )}

          <div className="max-h-96 overflow-y-auto p-3 space-y-2">
            {error && (
              <div
                role="alert"
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-900"
              >
                <span className="flex items-center gap-1.5">
                  <AlertCircle className="h-3.5 w-3.5 shrink-0 text-red-600" aria-hidden="true" />
                  {error}
                </span>
                <button
                  type="button"
                  onClick={() => (showPreferences ? void loadPreferences() : void loadNotifications())}
                  className="rounded bg-red-700 px-2 py-1 text-[11px] font-bold text-white hover:bg-red-800"
                >
                  Retry
                </button>
              </div>
            )}

            {showPreferences ? (
              <div className="space-y-2" aria-label="Notification category preferences">
                <p className="text-[11px] text-slate-600">
                  Choose which updates appear in your inbox. Safety notices stay enabled per youth-safety policy.
                </p>
                {NOTIFICATION_CATEGORIES.map((category) => {
                  const isSafety = category === 'safety';
                  const checked = isSafety ? true : preferences ? preferences[category] : true;
                  const disabled = isSafety || savingPref === category || !preferences;
                  return (
                    <label
                      key={category}
                      className={`flex items-center justify-between gap-3 rounded-xl border px-3 py-2 text-xs ${
                        isSafety
                          ? 'border-rose-200 bg-rose-50/50 text-rose-900'
                          : 'border-slate-200 bg-white text-slate-800'
                      }`}
                    >
                      <span className="flex items-center gap-2 font-semibold">
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${CATEGORY_STYLES[category]}`}
                        >
                          {formatCategoryLabel(category)}
                        </span>
                        {isSafety && (
                          <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-rose-700">
                            <Lock className="h-3 w-3" aria-hidden="true" />
                            Always on
                          </span>
                        )}
                      </span>
                      <input
                        type="checkbox"
                        checked={checked}
                        disabled={disabled}
                        onChange={(e) => void handlePreferenceChange(category, e.target.checked)}
                        aria-label={`${formatCategoryLabel(category)} notifications`}
                        className="h-4 w-4 rounded border-slate-300 text-brand-700 focus:ring-brand-500 disabled:opacity-60"
                      />
                    </label>
                  );
                })}
              </div>
            ) : loading && notifications.length === 0 ? (
              <p className="py-6 text-center text-xs text-slate-500">Loading notifications…</p>
            ) : notifications.length === 0 && !error ? (
              <p className="rounded-xl border border-dashed border-slate-200 bg-slate-50 px-4 py-6 text-center text-xs text-slate-500">
                No notifications yet. Activity updates for your account will appear here.
              </p>
            ) : filteredNotifications.length === 0 && hasActiveFilter ? (
              <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50 px-4 py-6 text-center text-xs text-slate-500">
                <p>No notifications match the current filters.</p>
                <button
                  type="button"
                  onClick={handleClearFilters}
                  className="mt-2 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100"
                >
                  Clear filters
                </button>
              </div>
            ) : (
              <ul className="space-y-2">
                {filteredNotifications.map((item) => {
                  const isUnread = !item.readAt;
                  return (
                    <li
                      key={item.id}
                      className={`rounded-xl border p-3 text-xs transition ${
                        isUnread
                          ? 'border-brand-200 bg-brand-50/40'
                          : 'border-slate-200 bg-white'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${CATEGORY_STYLES[item.category]}`}
                          >
                            {formatCategoryLabel(item.category)}
                          </span>
                          {isUnread && (
                            <span className="rounded-full bg-brand-700 px-1.5 py-0.5 text-[10px] font-bold text-white">
                              New
                            </span>
                          )}
                        </div>
                        <time
                          dateTime={item.createdAt}
                          title={formatNotificationTime(item.createdAt)}
                          className="shrink-0 text-[10px] text-slate-500"
                        >
                          {formatRelativeTime(item.createdAt)}
                        </time>
                      </div>

                      <p className="mt-1.5 font-bold text-slate-900">{item.title}</p>
                      <p className="mt-0.5 leading-5 text-slate-600">{item.body}</p>

                      <div className="mt-2 flex flex-wrap items-center gap-2">
                        {item.targetTab && onNavigateTab && (
                          <button
                            type="button"
                            onClick={() => void handleOpenItem(item)}
                            className="rounded-md bg-brand-700 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-brand-600"
                          >
                            Open {item.targetTab}
                          </button>
                        )}
                        {isUnread && (
                          <button
                            type="button"
                            onClick={() => void handleMarkRead(item)}
                            disabled={busyId === item.id}
                            className="rounded-md border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                          >
                            {busyId === item.id ? 'Saving…' : 'Mark read'}
                          </button>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
