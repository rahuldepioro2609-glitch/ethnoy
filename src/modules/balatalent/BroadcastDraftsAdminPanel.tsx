import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Archive,
  CheckCircle2,
  Megaphone,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldCheck,
  X,
} from 'lucide-react';
import { NOTIFICATION_CATEGORIES, type NotificationCategory } from './api';
import {
  BROADCAST_AUDIENCES,
  BROADCAST_SCOPES,
  BROADCAST_STATUSES,
  createAdminBroadcastDraft,
  fetchAdminBroadcastDrafts,
  formatAuthoringError,
  transitionAdminBroadcastDraftStatus,
  type BroadcastAudienceRole,
  type BroadcastScope,
  type BroadcastStatus,
  type NotificationBroadcastDraft,
} from './authoringApi';

export interface BroadcastDraftsAdminPanelProps {
  onCountChange?: (count: number) => void;
}

const STATUS_BADGE: Record<BroadcastStatus, string> = {
  draft: 'bg-amber-100 text-amber-900 border-amber-200',
  ready_for_review: 'bg-indigo-100 text-indigo-900 border-indigo-200',
  archived: 'bg-slate-200 text-slate-700 border-slate-300',
};

const SCOPE_LABELS: Record<BroadcastScope, string> = {
  platform: 'Platform-wide',
  institution: 'Institution-scoped',
};

const AUDIENCE_LABELS: Record<BroadcastAudienceRole, string> = {
  candidate: 'Learners (candidates)',
  center: 'Institution admins (centers)',
  all: 'All roles',
};

const TARGET_TAB_OPTIONS = [
  '',
  'learning',
  'coding',
  'assessments',
  'jobs',
  'portfolio',
  'analytics',
  'profile',
] as const;

function formatLabel(value: string): string {
  return value.replace(/_/g, ' ').replace(/\b\w/g, (char) => char.toUpperCase());
}

export function BroadcastDraftsAdminPanel({ onCountChange }: BroadcastDraftsAdminPanelProps) {
  const [broadcasts, setBroadcasts] = useState<NotificationBroadcastDraft[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [transitioningId, setTransitioningId] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<'all' | BroadcastStatus>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [announcement, setAnnouncement] = useState('');

  const noticeRef = useRef<HTMLDivElement | null>(null);
  const cardHeadingRefs = useRef<Record<string, HTMLHeadingElement | null>>({});
  const pendingFocusTargetRef = useRef<{ type: 'heading'; id: string } | { type: 'notice' } | null>(null);

  // Create draft form state
  const [scope, setScope] = useState<BroadcastScope>('platform');
  const [institutionId, setInstitutionId] = useState('');
  const [category, setCategory] = useState<NotificationCategory>('system');
  const [audienceRole, setAudienceRole] = useState<BroadcastAudienceRole>('all');
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [targetTab, setTargetTab] = useState('');

  const effectiveAudience: BroadcastAudienceRole =
    category === 'jobs' ? 'center' : audienceRole;

  const statusCounts = useMemo(() => {
    const counts: Record<'all' | BroadcastStatus, number> = {
      all: broadcasts.length,
      draft: 0,
      ready_for_review: 0,
      archived: 0,
    };
    for (const item of broadcasts) {
      counts[item.status] += 1;
    }
    return counts;
  }, [broadcasts]);

  const normalizedQuery = searchQuery.trim().toLowerCase();
  const filteredBroadcasts = useMemo(() => {
    return broadcasts.filter((item) => {
      if (statusFilter !== 'all' && item.status !== statusFilter) {
        return false;
      }
      if (!normalizedQuery) {
        return true;
      }
      const haystack = [
        item.title,
        item.body,
        item.category,
        item.scope,
        item.institutionId ?? '',
        item.audienceRole,
        item.targetTab ?? '',
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(normalizedQuery);
    });
  }, [broadcasts, statusFilter, normalizedQuery]);

  const hasActiveFilters = statusFilter !== 'all' || normalizedQuery.length > 0;

  const loadBroadcasts = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchAdminBroadcastDrafts(50);
      setBroadcasts(res.broadcasts);
      onCountChange?.(res.broadcasts.length);
    } catch (err) {
      setError(formatAuthoringError(err));
    } finally {
      setLoading(false);
    }
  }, [onCountChange]);

  useEffect(() => {
    void loadBroadcasts();
  }, [loadBroadcasts]);

  useEffect(() => {
    const target = pendingFocusTargetRef.current;
    if (!target) {
      return;
    }
    pendingFocusTargetRef.current = null;
    if (target.type === 'heading') {
      const heading = cardHeadingRefs.current[target.id];
      if (heading) {
        heading.focus();
        return;
      }
    }
    noticeRef.current?.focus();
  }, [broadcasts, notice, statusFilter]);

  const handleCategoryChange = (nextCategory: NotificationCategory) => {
    setCategory(nextCategory);
    if (nextCategory === 'jobs') {
      setAudienceRole('center');
    }
  };

  const handleCreateDraft = async (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);
    setNotice(null);

    if (scope === 'institution' && !institutionId.trim()) {
      setError('Please enter a valid Institution ID for an institution-scoped broadcast draft.');
      return;
    }

    if (category === 'jobs' && effectiveAudience !== 'center') {
      setError('Youth-safety policy (ADR-002): "jobs" broadcast drafts are restricted to institution admins (center).');
      return;
    }

    setCreating(true);
    try {
      const { broadcast } = await createAdminBroadcastDraft({
        scope,
        institutionId: scope === 'institution' ? institutionId.trim() : undefined,
        audienceRole: effectiveAudience,
        category,
        title: title.trim(),
        body: body.trim() || undefined,
        targetTab: targetTab || undefined,
      });
      setBroadcasts((prev) => {
        const next = [broadcast, ...prev];
        onCountChange?.(next.length);
        return next;
      });
      setTitle('');
      setBody('');
      setTargetTab('');
      if (scope === 'institution') {
        setInstitutionId('');
      }
      const message = `Draft broadcast "${broadcast.title}" created. No notifications were sent.`;
      setNotice(message);
      setAnnouncement(message);
      pendingFocusTargetRef.current = { type: 'notice' };
    } catch (err) {
      setError(formatAuthoringError(err));
    } finally {
      setCreating(false);
    }
  };

  const handleTransitionStatus = async (
    broadcastId: string,
    nextStatus: BroadcastStatus,
  ) => {
    setTransitioningId(broadcastId);
    setError(null);
    setNotice(null);
    try {
      const { broadcast } = await transitionAdminBroadcastDraftStatus(broadcastId, nextStatus);
      setBroadcasts((prev) =>
        prev.map((item) => (item.id === broadcast.id ? broadcast : item)),
      );
      const remainsVisible = statusFilter === 'all' || statusFilter === broadcast.status;
      const message = remainsVisible
        ? `Broadcast "${broadcast.title}" moved to ${formatLabel(broadcast.status)}.`
        : `Broadcast "${broadcast.title}" moved to ${formatLabel(broadcast.status)} and hidden by the active status filter.`;
      setNotice(message);
      setAnnouncement(message);
      pendingFocusTargetRef.current = remainsVisible
        ? { type: 'heading', id: broadcast.id }
        : { type: 'notice' };
    } catch (err) {
      setError(formatAuthoringError(err));
    } finally {
      setTransitioningId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
        <div className="flex items-start gap-3">
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-indigo-50 text-indigo-700">
            <Megaphone className="h-5 w-5" />
          </span>
          <div>
            <h2 className="text-base font-black text-slate-900">
              Notification Broadcast Drafts
            </h2>
            <p className="mt-0.5 text-xs text-slate-600">
              Super Admin review queue for platform-wide or institution-scoped announcements.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => void loadBroadcasts()}
          disabled={loading}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-60"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          Refresh
        </button>
      </div>

      <div className="flex items-start gap-2 rounded-xl border border-sky-200 bg-sky-50 px-4 py-3 text-xs text-sky-950">
        <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-sky-700" />
        <p>
          <strong>Draft &amp; Review Only (ADR-002):</strong> Saving or marking a broadcast as{' '}
          <em>Ready for Review</em> does <strong>not</strong> perform mass fan-out delivery. Broadcasts in the{' '}
          <code>jobs</code> category are strictly locked to the <code>center</code> (institution admin) audience
          to protect learners under 18. Avoid including personal data or secrets in titles or bodies.
        </p>
      </div>

      {error && (
        <div
          role="alert"
          className="flex items-start justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-900"
        >
          <div className="flex items-start gap-2">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-700" />
            <span>{error}</span>
          </div>
          <button
            type="button"
            onClick={() => void loadBroadcasts()}
            className="shrink-0 rounded-lg border border-rose-300 bg-white px-2.5 py-1 text-xs font-bold text-rose-800 hover:bg-rose-100"
          >
            Retry
          </button>
        </div>
      )}

      <p className="sr-only" role="status" aria-live="polite" aria-atomic="true">
        {announcement}
      </p>

      {notice && (
        <div
          ref={noticeRef}
          tabIndex={-1}
          role="status"
          aria-live="polite"
          className="flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900 focus:outline-none focus:ring-2 focus:ring-emerald-400"
        >
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" />
          <span>{notice}</span>
        </div>
      )}

      <form
        onSubmit={(e) => void handleCreateDraft(e)}
        className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs"
      >
        <h3 className="flex items-center gap-2 text-sm font-black text-slate-900">
          <Plus className="h-4 w-4 text-indigo-700" />
          Create Broadcast Draft
        </h3>

        <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <label className="block text-xs font-bold text-slate-700">
            Scope
            <select
              value={scope}
              onChange={(e) => setScope(e.target.value as BroadcastScope)}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-normal"
            >
              {BROADCAST_SCOPES.map((item) => (
                <option key={item} value={item}>
                  {SCOPE_LABELS[item]}
                </option>
              ))}
            </select>
          </label>

          {scope === 'institution' && (
            <label className="block text-xs font-bold text-slate-700">
              Institution ID
              <input
                type="text"
                required
                minLength={2}
                maxLength={120}
                placeholder="inst_..."
                value={institutionId}
                onChange={(e) => setInstitutionId(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal"
              />
            </label>
          )}

          <label className="block text-xs font-bold text-slate-700">
            Category
            <select
              value={category}
              onChange={(e) => handleCategoryChange(e.target.value as NotificationCategory)}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-normal"
            >
              {NOTIFICATION_CATEGORIES.map((item) => (
                <option key={item} value={item}>
                  {formatLabel(item)}
                </option>
              ))}
            </select>
          </label>

          <label className="block text-xs font-bold text-slate-700">
            Audience Role
            <select
              value={effectiveAudience}
              disabled={category === 'jobs'}
              onChange={(e) => setAudienceRole(e.target.value as BroadcastAudienceRole)}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-normal disabled:bg-slate-100 disabled:text-slate-600"
            >
              {BROADCAST_AUDIENCES.map((item) => (
                <option key={item} value={item}>
                  {AUDIENCE_LABELS[item]}
                </option>
              ))}
            </select>
            {category === 'jobs' && (
              <span className="mt-1 block text-[11px] font-medium text-sky-800">
                Locked to Institution Admins (ADR-002 youth-safety policy).
              </span>
            )}
          </label>

          <label className="block text-xs font-bold text-slate-700 sm:col-span-2">
            Title
            <input
              type="text"
              required
              minLength={3}
              maxLength={160}
              placeholder="Scheduled maintenance window on Sunday"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal"
            />
          </label>

          <label className="block text-xs font-bold text-slate-700">
            Target Tab (optional)
            <select
              value={targetTab}
              onChange={(e) => setTargetTab(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-normal"
            >
              {TARGET_TAB_OPTIONS.map((item) => (
                <option key={item || 'none'} value={item}>
                  {item ? formatLabel(item) : 'None'}
                </option>
              ))}
            </select>
          </label>
        </div>

        <label className="mt-4 block text-xs font-bold text-slate-700">
          Message Body (optional, max 1000 characters)
          <textarea
            rows={3}
            maxLength={1000}
            value={body}
            onChange={(e) => setBody(e.target.value)}
            placeholder="Write a concise, non-PII announcement for review."
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal"
          />
        </label>

        <div className="mt-4">
          <button
            type="submit"
            disabled={creating}
            className="rounded-lg bg-indigo-700 px-4 py-2 text-xs font-bold text-white hover:bg-indigo-600 disabled:opacity-60"
          >
            {creating ? 'Saving Draft…' : 'Create Broadcast Draft'}
          </button>
        </div>
      </form>

      {!loading && broadcasts.length > 0 && (
        <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div
              role="group"
              aria-label="Filter broadcast drafts by status"
              className="flex flex-wrap gap-2"
            >
              {(['all', ...BROADCAST_STATUSES] as const).map((statusOption) => {
                const active = statusFilter === statusOption;
                return (
                  <button
                    key={statusOption}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setStatusFilter(statusOption)}
                    className={`rounded-full border px-3 py-1 text-xs font-bold transition ${
                      active
                        ? 'border-indigo-700 bg-indigo-700 text-white'
                        : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    {statusOption === 'all' ? 'All' : formatLabel(statusOption)} ({statusCounts[statusOption]})
                  </button>
                );
              })}
            </div>

            {hasActiveFilters && (
              <button
                type="button"
                onClick={() => {
                  setStatusFilter('all');
                  setSearchQuery('');
                }}
                className="text-xs font-bold text-indigo-700 hover:underline"
              >
                Clear filters
              </button>
            )}
          </div>

          <label className="relative block">
            <span className="sr-only">Search broadcast drafts</span>
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Escape' && searchQuery) {
                  e.preventDefault();
                  e.stopPropagation();
                  setSearchQuery('');
                  setAnnouncement('Search cleared.');
                }
              }}
              placeholder="Search drafts by title, body, category, or institution ID…"
              className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-9 text-sm font-normal"
            />
            {searchQuery && (
              <button
                type="button"
                aria-label="Clear search query"
                onClick={() => setSearchQuery('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-0.5 text-slate-500 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </label>
        </div>
      )}

      {loading ? (
        <div
          role="status"
          aria-live="polite"
          className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-600"
        >
          Loading broadcast drafts…
        </div>
      ) : broadcasts.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-600">
          No notification broadcast drafts created yet. Use the form above to draft your first announcement.
        </div>
      ) : filteredBroadcasts.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-600">
          <p>No broadcast drafts match the active status filter or search query.</p>
          <button
            type="button"
            onClick={() => {
              setStatusFilter('all');
              setSearchQuery('');
            }}
            className="mt-3 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-50"
          >
            Clear filters
          </button>
        </div>
      ) : (
        <div className="space-y-4">
          {filteredBroadcasts.map((item) => {
            const busy = transitioningId === item.id;
            return (
              <article
                key={item.id}
                className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3
                        ref={(el) => {
                          cardHeadingRefs.current[item.id] = el;
                        }}
                        tabIndex={-1}
                        className="rounded text-base font-black text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-400"
                      >
                        {item.title}
                      </h3>
                      <span
                        className={`rounded-full border px-2.5 py-0.5 text-[11px] font-bold uppercase ${STATUS_BADGE[item.status]}`}
                      >
                        {formatLabel(item.status)}
                      </span>
                      <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-bold text-slate-700">
                        {formatLabel(item.category)}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-slate-600">
                      {SCOPE_LABELS[item.scope]}
                      {item.institutionId ? ` (${item.institutionId})` : ''} · Audience:{' '}
                      <strong>{AUDIENCE_LABELS[item.audienceRole]}</strong>
                      {item.targetTab ? ` · Tab: ${formatLabel(item.targetTab)}` : ''}
                    </p>
                    {item.body && (
                      <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-slate-700">
                        {item.body}
                      </p>
                    )}
                    <p className="mt-2 text-[11px] text-slate-500">
                      Updated{' '}
                      <time dateTime={item.updatedAt} title={item.updatedAt}>
                        {new Date(item.updatedAt).toLocaleString()}
                      </time>
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {item.status === 'draft' && (
                      <>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleTransitionStatus(item.id, 'ready_for_review')}
                          className="rounded-lg bg-indigo-700 px-3 py-1.5 text-xs font-bold text-white hover:bg-indigo-600 disabled:opacity-60"
                        >
                          Mark Ready for Review
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleTransitionStatus(item.id, 'archived')}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-bold text-slate-600 hover:bg-slate-100 disabled:opacity-60"
                        >
                          <Archive className="h-3.5 w-3.5" />
                          Archive
                        </button>
                      </>
                    )}

                    {item.status === 'ready_for_review' && (
                      <>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleTransitionStatus(item.id, 'draft')}
                          className="inline-flex items-center gap-1 rounded-lg border border-amber-300 bg-amber-50 px-3 py-1.5 text-xs font-bold text-amber-900 hover:bg-amber-100 disabled:opacity-60"
                        >
                          <RotateCcw className="h-3.5 w-3.5" />
                          Return to Draft
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleTransitionStatus(item.id, 'archived')}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-bold text-slate-600 hover:bg-slate-100 disabled:opacity-60"
                        >
                          <Archive className="h-3.5 w-3.5" />
                          Archive
                        </button>
                      </>
                    )}

                    {item.status === 'archived' && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleTransitionStatus(item.id, 'draft')}
                        className="inline-flex items-center gap-1 rounded-lg border border-amber-300 bg-amber-50 px-3 py-1.5 text-xs font-bold text-amber-900 hover:bg-amber-100 disabled:opacity-60"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                        Reopen as Draft
                      </button>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
