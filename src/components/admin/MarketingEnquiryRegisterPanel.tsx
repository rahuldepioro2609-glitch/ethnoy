import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  BellRing,
  Calendar,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  ExternalLink,
  FileText,
  Flame,
  Loader2,
  MapPin,
  Phone,
  Plus,
  RefreshCw,
  Search,
  X,
} from 'lucide-react';

interface MarketingEnquiry {
  id: string;
  enquiryCode: string;
  visitorName: string;
  phone: string;
  email: string;
  organizationType: string;
  planInterest: string;
  startTimeline: string[];
  address: string;
  city: string;
  state: string;
  pinCode: string;
  latitude: number | null;
  longitude: number | null;
  demoDate: string | null;
  demoTime: string;
  isFreeDemo: boolean;
  source: string;
  visitorNotes: string;
  status: 'new' | 'contacted' | 'demo_scheduled' | 'follow_up' | 'converted' | 'lost';
  followUpDate: string | null;
  nextFollowUpDate: string | null;
  reminderNote: string;
  reportNotes: string;
  updatedBy: string | null;
  createdAt: string | null;
  updatedAt: string | null;
}

interface SummaryStats {
  total: number;
  newCount: number;
  demoScheduledCount: number;
  followUpCount: number;
  convertedCount: number;
  hotLeadsCount: number;
  dueTodayCount: number;
  overdueCount: number;
}

const TIMELINE_LABELS: Record<string, string> = {
  within_3_days: 'Within 3 Days',
  in_a_week: 'In a Week',
  in_15_days: 'In 15 Days',
  in_a_month: 'In a Month',
};

const STATUS_META: Record<MarketingEnquiry['status'], { label: string; badge: string }> = {
  new: { label: 'New Enquiry', badge: 'bg-blue-50 text-blue-800 border-blue-200' },
  contacted: { label: 'Contacted', badge: 'bg-indigo-50 text-indigo-800 border-indigo-200' },
  demo_scheduled: { label: 'Demo Scheduled', badge: 'bg-purple-50 text-purple-800 border-purple-200' },
  follow_up: { label: 'Follow Up', badge: 'bg-amber-50 text-amber-800 border-amber-200' },
  converted: { label: 'Converted', badge: 'bg-emerald-50 text-emerald-800 border-emerald-200' },
  lost: { label: 'Not Interested', badge: 'bg-slate-100 text-slate-600 border-slate-200' },
};

function addDaysIso(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}

export const MarketingEnquiryRegisterPanel: React.FC = () => {
  const [enquiries, setEnquiries] = useState<MarketingEnquiry[]>([]);
  const [summary, setSummary] = useState<SummaryStats>({
    total: 0,
    newCount: 0,
    demoScheduledCount: 0,
    followUpCount: 0,
    convertedCount: 0,
    hotLeadsCount: 0,
    dueTodayCount: 0,
    overdueCount: 0,
  });
  const [today, setToday] = useState(() => new Date().toISOString().slice(0, 10));
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [reminderFilter, setReminderFilter] = useState<'all' | 'overdue' | 'today' | 'upcoming'>('all');
  const [copiedLink, setCopiedLink] = useState(false);

  const [editing, setEditing] = useState<MarketingEnquiry | null>(null);
  const [editStatus, setEditStatus] = useState<MarketingEnquiry['status']>('follow_up');
  const [editFollowUpDate, setEditFollowUpDate] = useState('');
  const [editNextFollowUpDate, setEditNextFollowUpDate] = useState('');
  const [editReminderNote, setEditReminderNote] = useState('');
  const [editReportNotes, setEditReportNotes] = useState('');
  const [editDemoDate, setEditDemoDate] = useState('');
  const [editDemoTime, setEditDemoTime] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);

  const [addingManual, setAddingManual] = useState(false);
  const [manualName, setManualName] = useState('');
  const [manualPhone, setManualPhone] = useState('');
  const [manualEmail, setManualEmail] = useState('');
  const [manualOrgType, setManualOrgType] = useState('NGO / Social Welfare Foundation');
  const [manualPlan, setManualPlan] = useState('Monthly Plan (₹1,500/mo + ₹5,000 One-Time Setup)');
  const [manualTimeline, setManualTimeline] = useState<string[]>(['within_3_days']);
  const [manualAddress, setManualAddress] = useState('');
  const [manualDemoDate, setManualDemoDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [manualDemoTime, setManualDemoTime] = useState('11:00 AM');
  const [manualNotes, setManualNotes] = useState('');
  const [savingManual, setSavingManual] = useState(false);

  const publicFormUrl = `${window.location.origin.replace('://admin.', '://')}/visitor-enquiry`;

  const loadEnquiries = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/admin/marketing/enquiries', { credentials: 'include' });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error || 'Could not load enquiry register.');
      setEnquiries(Array.isArray(body.enquiries) ? body.enquiries : []);
      if (body.summary) setSummary(body.summary);
      if (body.today) setToday(String(body.today));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load enquiries.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadEnquiries();
  }, [loadEnquiries]);

  const openEditModal = (item: MarketingEnquiry) => {
    setEditing(item);
    setEditStatus(item.status);
    setEditFollowUpDate(item.followUpDate ?? today);
    setEditNextFollowUpDate(item.nextFollowUpDate ?? '');
    setEditReminderNote(item.reminderNote ?? '');
    setEditReportNotes(item.reportNotes ?? '');
    setEditDemoDate(item.demoDate ?? '');
    setEditDemoTime(item.demoTime ?? '');
    setEditError(null);
  };

  const handleSaveEdit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!editing) return;
    setSavingEdit(true);
    setEditError(null);
    try {
      const res = await fetch(`/api/admin/marketing/enquiries/${encodeURIComponent(editing.id)}`, {
        method: 'PATCH',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          status: editStatus,
          followUpDate: editFollowUpDate || null,
          nextFollowUpDate: editNextFollowUpDate || null,
          reminderNote: editReminderNote.trim(),
          reportNotes: editReportNotes.trim(),
          demoDate: editDemoDate || null,
          demoTime: editDemoTime.trim(),
        }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error || 'Could not update enquiry.');
      setEditing(null);
      await loadEnquiries();
    } catch (err) {
      setEditError(err instanceof Error ? err.message : 'Update failed.');
    } finally {
      setSavingEdit(false);
    }
  };

  const handleCreateManual = async (event: React.FormEvent) => {
    event.preventDefault();
    setSavingManual(true);
    try {
      const res = await fetch('/api/admin/marketing/enquiries', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          visitorName: manualName.trim(),
          phone: manualPhone.trim(),
          email: manualEmail.trim(),
          organizationType: manualOrgType,
          planInterest: manualPlan,
          startTimeline: manualTimeline,
          address: manualAddress.trim(),
          demoDate: manualDemoDate,
          demoTime: manualDemoTime,
          visitorNotes: manualNotes.trim(),
          source: 'admin_manual',
        }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error || 'Could not add enquiry.');
      setAddingManual(false);
      setManualName('');
      setManualPhone('');
      setManualEmail('');
      setManualAddress('');
      setManualNotes('');
      await loadEnquiries();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create enquiry.');
    } finally {
      setSavingManual(false);
    }
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return enquiries.filter((e) => {
      if (statusFilter !== 'all' && e.status !== statusFilter) return false;
      if (reminderFilter === 'overdue') {
        if (!e.nextFollowUpDate || e.nextFollowUpDate >= today || e.status === 'converted' || e.status === 'lost') return false;
      } else if (reminderFilter === 'today') {
        if (e.nextFollowUpDate !== today || e.status === 'converted' || e.status === 'lost') return false;
      } else if (reminderFilter === 'upcoming') {
        if (!e.nextFollowUpDate || e.nextFollowUpDate <= today || e.status === 'converted' || e.status === 'lost') return false;
      }
      if (!q) return true;
      return [
        e.enquiryCode,
        e.visitorName,
        e.phone,
        e.email,
        e.organizationType,
        e.planInterest,
        e.address,
        e.city,
        e.reportNotes,
        e.reminderNote,
      ].some((v) => v.toLowerCase().includes(q));
    });
  }, [enquiries, search, statusFilter, reminderFilter, today]);

  const dueReminders = useMemo(
    () =>
      enquiries.filter(
        (e) =>
          Boolean(e.nextFollowUpDate && e.nextFollowUpDate <= today) &&
          e.status !== 'converted' &&
          e.status !== 'lost',
      ),
    [enquiries, today],
  );

  return (
    <div className="space-y-5">
      <div className="rounded-2xl border border-purple-200 bg-gradient-to-r from-[#1E1450] via-[#4C1D95] to-[#2A1B6B] p-5 text-white shadow-md">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-[11px] font-extrabold uppercase tracking-[0.16em] text-purple-200">
              Marketing Management · Sub Menu
            </p>
            <h2 className="mt-1 text-2xl font-black">Enquiry Register &amp; Follow-Up Tracker</h2>
            <p className="mt-1 text-xs text-purple-100/90">
              Share the Free Demo Visitor Form link on WhatsApp — all leads, demo slots, reports, and follow-up reminders appear here.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                void navigator.clipboard.writeText(publicFormUrl);
                setCopiedLink(true);
                window.setTimeout(() => setCopiedLink(false), 2000);
              }}
              className="inline-flex items-center gap-1.5 rounded-xl bg-white/15 px-3.5 py-2 text-xs font-extrabold text-white hover:bg-white/25"
            >
              {copiedLink ? <Check className="h-4 w-4 text-emerald-300" /> : <Copy className="h-4 w-4" />}
              {copiedLink ? 'Form Link Copied!' : 'Copy Visitor Form Link'}
            </button>
            <a
              href={publicFormUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/25 px-3 py-2 text-xs font-bold text-purple-100 hover:bg-white/10"
            >
              <ExternalLink className="h-3.5 w-3.5" /> Open Form
            </a>
          </div>
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-2 rounded-xl bg-white/10 px-3 py-2 text-xs">
          <span className="font-bold text-purple-200">Shareable Link:</span>
          <code className="font-mono font-bold text-white">{publicFormUrl}</code>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
          <p className="text-[11px] font-bold uppercase text-slate-500">Total Enquiries</p>
          <p className="mt-1 text-2xl font-black text-eltnoy-navy-800">{summary.total}</p>
        </div>
        <button
          type="button"
          onClick={() => setReminderFilter(reminderFilter === 'overdue' ? 'all' : 'overdue')}
          className={`rounded-2xl border p-4 text-left shadow-xs transition ${
            summary.overdueCount > 0 ? 'border-rose-200 bg-rose-50/70' : 'border-slate-200 bg-white'
          }`}
        >
          <p className="flex items-center gap-1 text-[11px] font-bold uppercase text-rose-700">
            <BellRing className="h-3.5 w-3.5" /> Overdue Follow-Up
          </p>
          <p className="mt-1 text-2xl font-black text-rose-700">{summary.overdueCount}</p>
        </button>
        <button
          type="button"
          onClick={() => setReminderFilter(reminderFilter === 'today' ? 'all' : 'today')}
          className={`rounded-2xl border p-4 text-left shadow-xs transition ${
            summary.dueTodayCount > 0 ? 'border-amber-300 bg-amber-50' : 'border-slate-200 bg-white'
          }`}
        >
          <p className="flex items-center gap-1 text-[11px] font-bold uppercase text-amber-800">
            <Clock className="h-3.5 w-3.5" /> Due Today
          </p>
          <p className="mt-1 text-2xl font-black text-amber-800">{summary.dueTodayCount}</p>
        </button>
        <div className="rounded-2xl border border-purple-200 bg-purple-50/50 p-4 shadow-xs">
          <p className="text-[11px] font-bold uppercase text-purple-700">Demo Scheduled</p>
          <p className="mt-1 text-2xl font-black text-purple-800">{summary.demoScheduledCount}</p>
        </div>
        <div className="rounded-2xl border border-orange-200 bg-orange-50/60 p-4 shadow-xs">
          <p className="flex items-center gap-1 text-[11px] font-bold uppercase text-orange-700">
            <Flame className="h-3.5 w-3.5" /> Hot (&le; 3 Days)
          </p>
          <p className="mt-1 text-2xl font-black text-orange-700">{summary.hotLeadsCount}</p>
        </div>
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50/60 p-4 shadow-xs">
          <p className="text-[11px] font-bold uppercase text-emerald-700">Converted</p>
          <p className="mt-1 text-2xl font-black text-emerald-800">{summary.convertedCount}</p>
        </div>
      </div>

      {dueReminders.length > 0 && (
        <div className="rounded-2xl border border-amber-300 bg-amber-50 p-4">
          <div className="flex items-center gap-2 text-sm font-extrabold text-amber-900">
            <BellRing className="h-4 w-4 text-amber-700" />
            <span>Follow-Up Reminders Due ({dueReminders.length})</span>
          </div>
          <div className="mt-2.5 flex flex-wrap gap-2">
            {dueReminders.slice(0, 6).map((r) => (
              <button
                key={r.id}
                type="button"
                onClick={() => openEditModal(r)}
                className="inline-flex items-center gap-2 rounded-xl border border-amber-200 bg-white px-3 py-1.5 text-xs font-bold text-slate-800 hover:bg-amber-100/50"
              >
                <span className={r.nextFollowUpDate && r.nextFollowUpDate < today ? 'text-rose-700' : 'text-amber-700'}>
                  {r.nextFollowUpDate && r.nextFollowUpDate < today ? 'Overdue' : 'Today'} ({r.nextFollowUpDate})
                </span>
                <span>·</span>
                <span>{r.visitorName}</span>
                <span className="text-slate-500">({r.phone})</span>
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
        <div className="flex flex-wrap items-center gap-2.5 flex-1">
          <div className="relative min-w-[220px] flex-1 max-w-sm">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name, phone, city, code, notes…"
              className="w-full rounded-xl border border-slate-200 py-2 pl-9 pr-3 text-xs outline-none focus:border-brand-600"
            />
          </div>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700"
          >
            <option value="all">All Statuses</option>
            {Object.entries(STATUS_META).map(([k, v]) => (
              <option key={k} value={k}>{v.label}</option>
            ))}
          </select>
          <select
            value={reminderFilter}
            onChange={(e) => setReminderFilter(e.target.value as 'all' | 'overdue' | 'today' | 'upcoming')}
            className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700"
          >
            <option value="all">All Reminders</option>
            <option value="overdue">Overdue Follow-Ups</option>
            <option value="today">Due Today</option>
            <option value="upcoming">Upcoming Follow-Ups</option>
          </select>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setAddingManual(true)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-brand-700 px-3.5 py-2 text-xs font-extrabold text-white hover:bg-brand-600"
          >
            <Plus className="h-4 w-4" /> Add Enquiry
          </button>
          <button
            type="button"
            onClick={() => void loadEnquiries()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} /> Refresh
          </button>
        </div>
      </div>

      {error && (
        <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-bold text-rose-800">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
        {loading ? (
          <div className="flex items-center justify-center gap-2 p-12 text-sm font-semibold text-slate-500">
            <Loader2 className="h-5 w-5 animate-spin text-brand-700" /> Loading Enquiry Register…
          </div>
        ) : filtered.length === 0 ? (
          <div className="p-12 text-center">
            <p className="text-sm font-bold text-slate-700">No enquiries match the current filter.</p>
            <p className="mt-1 text-xs text-slate-500">
              Share <code className="font-mono text-purple-700">{publicFormUrl}</code> on WhatsApp to start receiving demo enquiries.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[1100px] text-left text-xs">
              <thead className="bg-purple-50/80 text-[11px] font-extrabold uppercase tracking-wide text-purple-900">
                <tr>
                  <th className="px-4 py-3">Client &amp; Contact</th>
                  <th className="px-4 py-3">Org &amp; Plan Interest</th>
                  <th className="px-4 py-3">Start Timeline &amp; Demo</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Follow-Up &amp; Reminder</th>
                  <th className="px-4 py-3">Report / Notes</th>
                  <th className="px-4 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((item) => {
                  const st = STATUS_META[item.status] ?? STATUS_META.new;
                  const isClosed = item.status === 'converted' || item.status === 'lost';
                  const isOverdue = Boolean(item.nextFollowUpDate && item.nextFollowUpDate < today && !isClosed);
                  const isDueToday = Boolean(item.nextFollowUpDate && item.nextFollowUpDate === today && !isClosed);
                  return (
                    <tr key={item.id} className="hover:bg-purple-50/30 align-top">
                      <td className="px-4 py-3.5">
                        <div className="flex items-center gap-2">
                          <span className="font-extrabold text-eltnoy-navy-800">{item.visitorName}</span>
                          <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] font-bold text-slate-600">
                            {item.enquiryCode}
                          </span>
                        </div>
                        <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] font-semibold text-slate-700">
                          <span className="inline-flex items-center gap-1">
                            <Phone className="h-3 w-3 text-slate-400" /> {item.phone}
                          </span>
                        </div>
                        {item.email && <p className="mt-0.5 text-[11px] text-slate-500">{item.email}</p>}
                        {(item.city || item.address) && (
                          <p className="mt-1 flex items-start gap-1 text-[11px] text-slate-500 max-w-[230px]">
                            <MapPin className="mt-0.5 h-3 w-3 shrink-0 text-slate-400" />
                            <span className="line-clamp-2">{item.city ? `${item.city}${item.state ? `, ${item.state}` : ''}` : item.address}</span>
                          </p>
                        )}
                      </td>

                      <td className="px-4 py-3.5">
                        <p className="font-bold text-slate-800">{item.organizationType}</p>
                        <p className="mt-1 text-[11px] font-semibold text-purple-800">{item.planInterest}</p>
                        <span className="mt-1 inline-block rounded-full bg-amber-50 border border-amber-200 px-2 py-0.5 text-[10px] font-bold text-amber-800">
                          Domain: Self-Purchased
                        </span>
                      </td>

                      <td className="px-4 py-3.5">
                        <div className="flex flex-wrap gap-1">
                          {item.startTimeline.map((t) => (
                            <span
                              key={t}
                              className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                                t === 'within_3_days'
                                  ? 'bg-orange-100 text-orange-800'
                                  : 'bg-slate-100 text-slate-700'
                              }`}
                            >
                              {TIMELINE_LABELS[t] ?? t}
                            </span>
                          ))}
                        </div>
                        {item.demoDate && (
                          <p className="mt-2 inline-flex items-center gap-1 text-[11px] font-bold text-purple-800">
                            <Calendar className="h-3.5 w-3.5" />
                            Demo: {item.demoDate} {item.demoTime ? `· ${item.demoTime}` : ''}
                          </p>
                        )}
                      </td>

                      <td className="px-4 py-3.5">
                        <span className={`inline-block rounded-full border px-2.5 py-1 text-[11px] font-extrabold ${st.badge}`}>
                          {st.label}
                        </span>
                        {item.createdAt && (
                          <p className="mt-1 text-[10px] text-slate-400">
                            Added: {item.createdAt.slice(0, 10)}
                          </p>
                        )}
                      </td>

                      <td className="px-4 py-3.5 space-y-1">
                        <p className="text-[11px] text-slate-600">
                          Last Follow-Up: <strong className="text-slate-800">{item.followUpDate ?? '—'}</strong>
                        </p>
                        <p className="text-[11px] text-slate-600">
                          Next Follow-Up: <strong className="text-slate-900">{item.nextFollowUpDate ?? '—'}</strong>
                        </p>
                        {isOverdue && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-rose-100 px-2 py-0.5 text-[10px] font-extrabold text-rose-800">
                            <BellRing className="h-3 w-3" /> Overdue Reminder
                          </span>
                        )}
                        {isDueToday && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-extrabold text-amber-900">
                            <BellRing className="h-3 w-3" /> Follow Up Today
                          </span>
                        )}
                        {item.reminderNote && (
                          <p className="text-[11px] italic text-amber-900 max-w-[200px] line-clamp-2">
                            {item.reminderNote}
                          </p>
                        )}
                      </td>

                      <td className="px-4 py-3.5 max-w-[240px]">
                        {item.reportNotes ? (
                          <p className="text-[11px] leading-4 text-slate-700 line-clamp-3">{item.reportNotes}</p>
                        ) : item.visitorNotes ? (
                          <p className="text-[11px] leading-4 text-slate-500 line-clamp-3">Visitor: {item.visitorNotes}</p>
                        ) : (
                          <span className="text-[11px] text-slate-400">No report yet</span>
                        )}
                      </td>

                      <td className="px-4 py-3.5 text-right">
                        <button
                          type="button"
                          onClick={() => openEditModal(item)}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-brand-700 px-3 py-2 text-[11px] font-extrabold text-white hover:bg-brand-600"
                        >
                          <FileText className="h-3.5 w-3.5" /> Report / Follow-Up
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {editing && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-eltnoy-navy-950/75 p-4" role="dialog" aria-modal="true">
          <div className="w-full max-w-xl overflow-hidden rounded-2xl bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-200 bg-purple-50/70 px-5 py-4">
              <div>
                <h3 className="text-base font-black text-eltnoy-navy-800">
                  Update Follow-Up &amp; Report — {editing.visitorName}
                </h3>
                <p className="text-xs text-slate-600">
                  {editing.enquiryCode} · {editing.phone} · {editing.organizationType}
                </p>
              </div>
              <button type="button" onClick={() => setEditing(null)} className="rounded-lg p-1.5 text-slate-500 hover:bg-white">
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSaveEdit} className="max-h-[78vh] overflow-y-auto p-5 space-y-4">
              {editError && (
                <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-bold text-rose-800">{editError}</div>
              )}

              <div className="grid gap-3 sm:grid-cols-2">
                <label className="block text-xs font-bold text-slate-700">
                  Lead Status
                  <select
                    value={editStatus}
                    onChange={(e) => setEditStatus(e.target.value as MarketingEnquiry['status'])}
                    className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-xs font-semibold"
                  >
                    {Object.entries(STATUS_META).map(([k, v]) => (
                      <option key={k} value={k}>{v.label}</option>
                    ))}
                  </select>
                </label>

                <label className="block text-xs font-bold text-slate-700">
                  Follow-Up Date (Today / Last Call)
                  <input
                    type="date"
                    value={editFollowUpDate}
                    onChange={(e) => setEditFollowUpDate(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
                  />
                </label>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-bold text-slate-700">
                    Next Follow-Up Date (Reminder Trigger)
                    <input
                      type="date"
                      value={editNextFollowUpDate}
                      onChange={(e) => setEditNextFollowUpDate(e.target.value)}
                      className="mt-1 w-full rounded-xl border border-amber-300 bg-amber-50/40 px-3 py-2 text-xs font-semibold"
                    />
                  </label>
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    {[
                      { label: 'Tomorrow', days: 1 },
                      { label: '+3 Days', days: 3 },
                      { label: '+7 Days', days: 7 },
                      { label: '+15 Days', days: 15 },
                    ].map((q) => (
                      <button
                        key={q.label}
                        type="button"
                        onClick={() => setEditNextFollowUpDate(addDaysIso(q.days))}
                        className="rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1 text-[11px] font-bold text-amber-900 hover:bg-amber-100"
                      >
                        {q.label}
                      </button>
                    ))}
                  </div>
                </div>

                <label className="block text-xs font-bold text-slate-700">
                  Demo Date
                  <input
                    type="date"
                    value={editDemoDate}
                    onChange={(e) => setEditDemoDate(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
                  />
                </label>

                <label className="block text-xs font-bold text-slate-700">
                  Demo Time
                  <input
                    type="text"
                    value={editDemoTime}
                    onChange={(e) => setEditDemoTime(e.target.value)}
                    placeholder="e.g. 11:00 AM"
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
                  />
                </label>

                <label className="block text-xs font-bold text-slate-700 sm:col-span-2">
                  Reminder Note
                  <input
                    type="text"
                    value={editReminderNote}
                    onChange={(e) => setEditReminderNote(e.target.value)}
                    placeholder="e.g. Call regarding yearly plan & custom domain setup"
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
                  />
                </label>

                <label className="block text-xs font-bold text-slate-700 sm:col-span-2">
                  Call / Demo Report Notes
                  <textarea
                    rows={4}
                    value={editReportNotes}
                    onChange={(e) => setEditReportNotes(e.target.value)}
                    placeholder="Write detailed call summary, demo feedback, client requirements, pricing discussed…"
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
                  />
                </label>
              </div>

              <div className="flex justify-end gap-2 border-t border-slate-100 pt-4">
                <button
                  type="button"
                  onClick={() => setEditing(null)}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingEdit}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-brand-700 px-5 py-2 text-xs font-extrabold text-white hover:bg-brand-600 disabled:opacity-60"
                >
                  {savingEdit ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <CheckCircle2 className="h-3.5 w-3.5" />}
                  {savingEdit ? 'Saving…' : 'Save Follow-Up & Report'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {addingManual && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-eltnoy-navy-950/75 p-4" role="dialog" aria-modal="true">
          <div className="w-full max-w-lg overflow-hidden rounded-2xl bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-200 bg-purple-50/70 px-5 py-4">
              <h3 className="text-base font-black text-eltnoy-navy-800">Add Manual Enquiry to Register</h3>
              <button type="button" onClick={() => setAddingManual(false)} className="rounded-lg p-1.5 text-slate-500 hover:bg-white">
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleCreateManual} className="max-h-[78vh] overflow-y-auto p-5 space-y-3">
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="block text-xs font-bold text-slate-700">
                  Client Name *
                  <input required value={manualName} onChange={(e) => setManualName(e.target.value)} className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-xs" />
                </label>
                <label className="block text-xs font-bold text-slate-700">
                  Phone Number *
                  <input required value={manualPhone} onChange={(e) => setManualPhone(e.target.value)} className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-xs" />
                </label>
                <label className="block text-xs font-bold text-slate-700">
                  Email
                  <input type="email" value={manualEmail} onChange={(e) => setManualEmail(e.target.value)} className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-xs" />
                </label>
                <label className="block text-xs font-bold text-slate-700">
                  Organisation Type
                  <input value={manualOrgType} onChange={(e) => setManualOrgType(e.target.value)} className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-xs" />
                </label>
                <label className="block text-xs font-bold text-slate-700 sm:col-span-2">
                  Plan Interest
                  <select value={manualPlan} onChange={(e) => setManualPlan(e.target.value)} className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs">
                    <option value="Monthly Plan (₹1,500/mo + ₹5,000 One-Time Setup)">Monthly Plan (₹1,500/mo + ₹5,000 One-Time Setup)</option>
                    <option value="Yearly Plan (₹10,000/year)">Yearly Plan (₹10,000/year)</option>
                    <option value="3-Year Plan (₹25,000 / 3 yrs)">3-Year Plan (₹25,000 / 3 yrs)</option>
                    <option value="10-Year Plan (₹50,000 / 10 yrs)">10-Year Plan (₹50,000 / 10 yrs)</option>
                    <option value="One-Time Setup (₹1,00,000 Lifetime)">One-Time Setup (₹1,00,000 Lifetime)</option>
                  </select>
                </label>
                <div className="sm:col-span-2">
                  <span className="block text-xs font-bold text-slate-700">Start Project Timeline</span>
                  <div className="mt-1.5 flex flex-wrap gap-2">
                    {Object.entries(TIMELINE_LABELS).map(([id, label]) => (
                      <label key={id} className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-semibold">
                        <input
                          type="checkbox"
                          checked={manualTimeline.includes(id)}
                          onChange={() => setManualTimeline((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]))}
                          className="accent-brand-700"
                        />
                        {label}
                      </label>
                    ))}
                  </div>
                </div>
                <label className="block text-xs font-bold text-slate-700">
                  Demo Date
                  <input type="date" value={manualDemoDate} onChange={(e) => setManualDemoDate(e.target.value)} className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-xs" />
                </label>
                <label className="block text-xs font-bold text-slate-700">
                  Demo Time
                  <input value={manualDemoTime} onChange={(e) => setManualDemoTime(e.target.value)} className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-xs" />
                </label>
                <label className="block text-xs font-bold text-slate-700 sm:col-span-2">
                  Address
                  <input value={manualAddress} onChange={(e) => setManualAddress(e.target.value)} className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-xs" />
                </label>
                <label className="block text-xs font-bold text-slate-700 sm:col-span-2">
                  Notes
                  <textarea rows={2} value={manualNotes} onChange={(e) => setManualNotes(e.target.value)} className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-xs" />
                </label>
              </div>
              <div className="flex justify-end gap-2 border-t border-slate-100 pt-3">
                <button type="button" onClick={() => setAddingManual(false)} className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-bold text-slate-700">Cancel</button>
                <button type="submit" disabled={savingManual} className="rounded-xl bg-brand-700 px-5 py-2 text-xs font-extrabold text-white hover:bg-brand-600 disabled:opacity-60">
                  {savingManual ? 'Adding…' : 'Add to Register'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
