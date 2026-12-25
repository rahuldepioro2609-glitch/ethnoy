import React, { useEffect, useMemo, useState } from 'react';
import {
  Award,
  Bell,
  CalendarClock,
  CalendarDays,
  CheckCircle2,
  Clock,
  Copy,
  ExternalLink,
  FileText,
  IndianRupee,
  Lock,
  Mail,
  MessageSquarePlus,
  Phone,
  ReceiptText,
  RefreshCw,
  Save,
  Search,
  Send,
  Star,
  Ticket,
  TrendingUp,
  Unlock,
  UserCheck,
  Video,
  XCircle,
} from 'lucide-react';
import { apiRequest } from '../../api';

interface DemoTicketItem {
  id: string;
  ticketNumber: string;
  fullName: string;
  mobileLoginId: string;
  demoPin: string;
  email: string;
  orgType: string;
  orgName: string;
  state: string;
  district: string;
  expectedUsers: string;
  slotDate: string;
  slotLabel: string;
  slotStartAt: string;
  slotEndAt: string;
  meetRoomCode: string;
  demoStatus: string;
  dealStatus: 'open' | 'follow_up' | 'closed_lost' | 'closed_won';
  dealAmountInr: number | null;
  dealPlanName: string | null;
  dealCloseReason: string | null;
  dealClosedAt: string | null;
  nextFollowupAt: string | null;
  nextFollowupNote: string | null;
  ratingStars: number | null;
  ratingFeedback: string | null;
  ratedAt: string | null;
  brochureSentAt: string | null;
  priceListSentAt: string | null;
  completionMailSentAt: string | null;
  followupCount?: number;
  createdAt: string;
}

interface FollowupItem {
  id: string;
  followupAt: string;
  channel: string;
  note: string;
  outcome: string | null;
  createdByRole: string;
  createdByName: string;
  createdAt: string;
}

interface MailLogItem {
  id: string;
  mailType: string;
  recipientEmail: string;
  deliveryStatus: string;
  sentBy: string | null;
  createdAt: string;
}

interface DemoSummary {
  total: number;
  open: number;
  followUp: number;
  closedWon: number;
  closedLost: number;
  totalWonInr: number;
  avgRating: number | null;
}

interface DemoAvailabilitySlotBooking {
  id: string;
  ticketNumber: string;
  fullName: string;
  mobileLoginId: string;
  email: string;
  orgType: string;
  orgName: string;
  meetRoomCode: string;
  demoStatus: string;
  dealStatus: string;
}

interface DemoAvailabilitySlot {
  id: string;
  label: string;
  isInstant: boolean;
  status: 'available' | 'booked' | 'blocked' | 'past' | 'unavailable' | 'disabled';
  isBlockedByAdmin: boolean;
  bookedCount: number;
  capacity: number;
  note: string | null;
  bookings?: DemoAvailabilitySlotBooking[];
}

interface DemoAvailabilityDay {
  date: string;
  weekday: number;
  isWeekdayDisabled: boolean;
  instantDemoEnabled: boolean;
  maxBookingsPerSlot: number;
  availableCount: number;
  bookedCount: number;
  blockedCount: number;
  slots: DemoAvailabilitySlot[];
}

interface DemoAvailabilitySettings {
  adminNotifyEmail: string;
  instantDemoEnabled: boolean;
  maxBookingsPerSlot: number;
  disabledWeekdays: number[];
  updatedBy: string | null;
  updatedAt: string | null;
}

interface DemoUpcomingDay {
  date: string;
  weekday: number;
  isWeekdayDisabled: boolean;
  availableCount: number;
  bookedCount: number;
  blockedCount: number;
}

interface AdminAvailabilityResponse {
  settings: DemoAvailabilitySettings;
  resolvedAdminEmails: string[];
  selectedDay: DemoAvailabilityDay;
  upcomingDays: DemoUpcomingDay[];
}

type DealTab = 'all' | 'open' | 'follow_up' | 'closed_won' | 'closed_lost';

const WEEKDAY_OPTIONS = [
  { idx: 0, short: 'Sun', full: 'Sunday' },
  { idx: 1, short: 'Mon', full: 'Monday' },
  { idx: 2, short: 'Tue', full: 'Tuesday' },
  { idx: 3, short: 'Wed', full: 'Wednesday' },
  { idx: 4, short: 'Thu', full: 'Thursday' },
  { idx: 5, short: 'Fri', full: 'Friday' },
  { idx: 6, short: 'Sat', full: 'Saturday' },
];

function getTodayIstDate(): string {
  return new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
}

function formatShortDay(ymd: string): string {
  const d = new Date(`${ymd}T00:00:00+05:30`);
  if (Number.isNaN(d.getTime())) return ymd;
  return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', timeZone: 'Asia/Kolkata' });
}

function fmtDateTime(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('en-IN', {
    day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: true,
  });
}

function formatMeetTimeRange(startIso: string | null | undefined, endIso: string | null | undefined, fallbackLabel: string): string {
  if (!startIso || !endIso) return fallbackLabel;
  const s = new Date(startIso);
  const e = new Date(endIso);
  if (Number.isNaN(s.getTime()) || Number.isNaN(e.getTime())) return fallbackLabel;
  const datePart = s.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata' });
  const t1 = s.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true, timeZone: 'Asia/Kolkata' });
  const t2 = e.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true, timeZone: 'Asia/Kolkata' });
  return `${datePart} · ${t1} – ${t2} IST`;
}

function getMeetTimingInfo(startIso: string, endIso: string, demoStatus: string): {
  label: string;
  subtext: string;
  badgeClass: string;
  isLive: boolean;
} {
  const now = Date.now();
  const s = new Date(startIso).getTime();
  const e = new Date(endIso).getTime();
  if (demoStatus === 'completed') {
    return { label: 'Completed', subtext: 'Demo session marked completed', badgeClass: 'bg-emerald-100 text-emerald-800 border-emerald-200', isLive: false };
  }
  if (!Number.isNaN(s) && !Number.isNaN(e)) {
    if (now >= s && now <= e) {
      const minsLeft = Math.max(1, Math.ceil((e - now) / 60000));
      return { label: 'LIVE NOW', subtext: `${minsLeft} min remaining in slot`, badgeClass: 'bg-emerald-600 text-white border-emerald-600 animate-pulse', isLive: true };
    }
    if (now < s) {
      const minsUntil = Math.max(1, Math.ceil((s - now) / 60000));
      const hrs = Math.floor(minsUntil / 60);
      const mins = minsUntil % 60;
      const countdown = hrs > 0 ? `Starts in ${hrs}h ${mins}m` : `Starts in ${mins}m`;
      return { label: 'Upcoming', subtext: countdown, badgeClass: 'bg-indigo-100 text-indigo-800 border-indigo-200', isLive: false };
    }
    return { label: 'Slot Ended', subtext: 'Scheduled time window has passed', badgeClass: 'bg-slate-200 text-slate-700 border-slate-300', isLive: false };
  }
  return { label: demoStatus.replace('_', ' '), subtext: '', badgeClass: 'bg-slate-100 text-slate-700 border-slate-200', isLive: false };
}

function getInitialMarketingOrigin(): string {
  if (typeof window === 'undefined') return '';
  const host = window.location.hostname.toLowerCase();
  if (host === 'localhost' || host === '127.0.0.1') return window.location.origin;
  if (host.startsWith('admin.')) {
    const baseDomain = host.slice('admin.'.length).replace(/\.in$/, '.com');
    return `${window.location.protocol}//${baseDomain}`;
  }
  return window.location.origin;
}

function buildHostMeetUrl(ticketNumber: string, meetRoomCode: string, marketingOrigin: string): string {
  const base = marketingOrigin ? marketingOrigin.replace(/\/+$/, '') : '';
  return `${base}/live-meet?hostMode=1&ticket=${encodeURIComponent(ticketNumber)}&room=${encodeURIComponent(meetRoomCode)}`;
}

function buildVisitorMeetUrl(
  ticket: Pick<DemoTicketItem, 'mobileLoginId' | 'ticketNumber' | 'demoPin'>,
  marketingOrigin: string,
): string {
  const base = marketingOrigin ? marketingOrigin.replace(/\/+$/, '') : (typeof window !== 'undefined' ? window.location.origin : '');
  return `${base}/live-meet?demoMobile=${encodeURIComponent(ticket.mobileLoginId)}&ticket=${encodeURIComponent(ticket.ticketNumber)}&pin=${encodeURIComponent(ticket.demoPin)}`;
}

function defaultNextFollowupLocal(): string {
  const d = new Date(Date.now() + 24 * 60 * 60 * 1000);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T11:00`;
}

export const SuperAdminDemoCrmPanel: React.FC = () => {
  const [activeView, setActiveView] = useState<'crm' | 'availability'>('crm');
  const [publicMarketingOrigin, setPublicMarketingOrigin] = useState<string>(getInitialMarketingOrigin);
  const [tickets, setTickets] = useState<DemoTicketItem[]>([]);
  const [summary, setSummary] = useState<DemoSummary>({
    total: 0, open: 0, followUp: 0, closedWon: 0, closedLost: 0, totalWonInr: 0, avgRating: null,
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [tab, setTab] = useState<DealTab>('all');
  const [search, setSearch] = useState('');

  // Selected ticket detail state
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [selectedDetail, setSelectedDetail] = useState<{
    ticket: DemoTicketItem;
    ratingUrl: string;
    followups: FollowupItem[];
    mailLogs: MailLogItem[];
  } | null>(null);

  // Follow-up form state (unlimited follow-ups)
  const [followupAt, setFollowupAt] = useState(defaultNextFollowupLocal);
  const [followupChannel, setFollowupChannel] = useState<'Call' | 'WhatsApp' | 'Email' | 'Live Meet' | 'Visit'>('Call');
  const [followupNote, setFollowupNote] = useState('');
  const [followupOutcome, setFollowupOutcome] = useState('');
  const [savingFollowup, setSavingFollowup] = useState(false);

  // Deal close form state
  const [dealActionMode, setDealActionMode] = useState<'none' | 'won' | 'lost'>('none');
  const [dealAmount, setDealAmount] = useState('');
  const [dealPlan, setDealPlan] = useState('Enterprise 3-Year Pack');
  const [dealReason, setDealReason] = useState('');
  const [savingDeal, setSavingDeal] = useState(false);
  const [actionBusy, setActionBusy] = useState<string | null>(null);

  // Live Demo Availability & Admin Mail Settings state
  const [availabilityDate, setAvailabilityDate] = useState<string>(getTodayIstDate);
  const [availabilityLoading, setAvailabilityLoading] = useState(false);
  const [availabilityData, setAvailabilityData] = useState<AdminAvailabilityResponse | null>(null);
  const [adminNotifyEmailInput, setAdminNotifyEmailInput] = useState('');
  const [instantDemoEnabledInput, setInstantDemoEnabledInput] = useState(true);
  const [maxBookingsPerSlotInput, setMaxBookingsPerSlotInput] = useState(1);
  const [disabledWeekdaysInput, setDisabledWeekdaysInput] = useState<number[]>([]);
  const [savingSettings, setSavingSettings] = useState(false);
  const [slotBusyId, setSlotBusyId] = useState<string | null>(null);

  const loadList = async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await apiRequest<{ tickets: DemoTicketItem[]; summary: DemoSummary }>('/api/admin/demo-trials');
      setTickets(data.tickets);
      setSummary(data.summary);
      if (!selectedId && data.tickets[0]) {
        setSelectedId(data.tickets[0].id);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load demo tickets.');
    } finally {
      setLoading(false);
    }
  };

  const loadAvailability = async (dateOverride?: string) => {
    const targetDate = dateOverride || availabilityDate;
    setAvailabilityLoading(true);
    try {
      const data = await apiRequest<AdminAvailabilityResponse>(
        `/api/admin/demo-trials/availability?date=${encodeURIComponent(targetDate)}`,
      );
      setAvailabilityData(data);
      setAdminNotifyEmailInput(data.settings.adminNotifyEmail || '');
      setInstantDemoEnabledInput(data.settings.instantDemoEnabled);
      setMaxBookingsPerSlotInput(data.settings.maxBookingsPerSlot);
      setDisabledWeekdaysInput(data.settings.disabledWeekdays || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load live demo availability.');
    } finally {
      setAvailabilityLoading(false);
    }
  };

  const handleSaveAvailabilitySettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingSettings(true);
    setError(null);
    setNotice(null);
    try {
      const res = await apiRequest<{
        ok: boolean;
        settings: DemoAvailabilitySettings;
        resolvedAdminEmails: string[];
        message: string;
      }>('/api/admin/demo-trials/availability/settings', {
        method: 'PUT',
        body: JSON.stringify({
          adminNotifyEmail: adminNotifyEmailInput.trim(),
          instantDemoEnabled: instantDemoEnabledInput,
          maxBookingsPerSlot: maxBookingsPerSlotInput,
          disabledWeekdays: disabledWeekdaysInput,
        }),
      });
      setNotice(res.message || 'Live Demo availability & Admin Notification Email settings saved.');
      await loadAvailability(availabilityDate);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save availability settings.');
    } finally {
      setSavingSettings(false);
    }
  };

  const handleToggleSlotBlock = async (slot: DemoAvailabilitySlot) => {
    setSlotBusyId(slot.id);
    setError(null);
    setNotice(null);
    try {
      const nextBlocked = !slot.isBlockedByAdmin;
      await apiRequest('/api/admin/demo-trials/availability/slot', {
        method: 'PUT',
        body: JSON.stringify({
          slotDate: availabilityDate,
          slotId: slot.id,
          isBlocked: nextBlocked,
          note: nextBlocked ? 'Marked unavailable by Super Admin' : '',
        }),
      });
      setNotice(
        nextBlocked
          ? `Slot ${slot.label} (${availabilityDate}) blocked for public bookings.`
          : `Slot ${slot.label} (${availabilityDate}) marked AVAILABLE for live demo.`,
      );
      await loadAvailability(availabilityDate);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update slot availability.');
    } finally {
      setSlotBusyId(null);
    }
  };

  const toggleDisabledWeekday = (dayIdx: number) => {
    setDisabledWeekdaysInput((prev) =>
      prev.includes(dayIdx) ? prev.filter((d) => d !== dayIdx) : [...prev, dayIdx].sort(),
    );
  };

  const openTicketInCrm = (ticketId: string) => {
    setSelectedId(ticketId);
    setActiveView('crm');
  };

  const loadDetail = async (id: string) => {
    setDetailLoading(true);
    try {
      const data = await apiRequest<{
        ticket: DemoTicketItem;
        ratingUrl: string;
        followups: FollowupItem[];
        mailLogs: MailLogItem[];
      }>(`/api/admin/demo-trials/${encodeURIComponent(id)}`);
      setSelectedDetail(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load ticket details.');
    } finally {
      setDetailLoading(false);
    }
  };

  useEffect(() => {
    void loadList();
    if (typeof window !== 'undefined') {
      const host = window.location.hostname.toLowerCase();
      if (host !== 'localhost' && host !== '127.0.0.1') {
        apiRequest<{ hostnames?: { marketing?: string } }>('/api/surface-hostnames')
          .then((res) => {
            const marketingHost = res?.hostnames?.marketing?.trim();
            if (marketingHost) {
              setPublicMarketingOrigin(`${window.location.protocol}//${marketingHost}`);
            }
          })
          .catch(() => {});
      }
    }
  }, []);

  useEffect(() => {
    void loadAvailability(availabilityDate);
  }, [availabilityDate]);

  useEffect(() => {
    if (selectedId) {
      setDealActionMode('none');
      void loadDetail(selectedId);
    }
  }, [selectedId]);

  const filteredTickets = useMemo(() => {
    const q = search.trim().toLowerCase();
    return tickets.filter((t) => {
      if (tab !== 'all' && t.dealStatus !== tab) return false;
      if (!q) return true;
      return (
        t.ticketNumber.toLowerCase().includes(q)
        || t.fullName.toLowerCase().includes(q)
        || t.mobileLoginId.includes(q)
        || t.orgName.toLowerCase().includes(q)
        || t.email.toLowerCase().includes(q)
      );
    });
  }, [tickets, tab, search]);

  const handleAddFollowup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedDetail || !followupNote.trim()) return;
    setSavingFollowup(true);
    setNotice(null);
    setError(null);
    try {
      await apiRequest(`/api/admin/demo-trials/${encodeURIComponent(selectedDetail.ticket.id)}/followups`, {
        method: 'POST',
        body: JSON.stringify({
          followupAt: new Date(followupAt).toISOString(),
          channel: followupChannel,
          note: followupNote.trim(),
          outcome: followupOutcome.trim() || undefined,
        }),
      });
      setFollowupNote('');
      setFollowupOutcome('');
      setNotice(`Follow-up added on Ticket ${selectedDetail.ticket.ticketNumber}.`);
      await Promise.all([loadList(), loadDetail(selectedDetail.ticket.id)]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save follow-up.');
    } finally {
      setSavingFollowup(false);
    }
  };

  const handleUpdateDeal = async (status: 'open' | 'follow_up' | 'closed_lost' | 'closed_won') => {
    if (!selectedDetail) return;
    setSavingDeal(true);
    setNotice(null);
    setError(null);
    try {
      await apiRequest(`/api/admin/demo-trials/${encodeURIComponent(selectedDetail.ticket.id)}/deal`, {
        method: 'PATCH',
        body: JSON.stringify({
          dealStatus: status,
          dealAmountInr: status === 'closed_won' && dealAmount ? Number(dealAmount) : undefined,
          dealPlanName: status === 'closed_won' ? dealPlan.trim() || undefined : undefined,
          dealCloseReason: dealReason.trim() || undefined,
        }),
      });
      setDealActionMode('none');
      setDealReason('');
      setDealAmount('');
      setNotice(
        status === 'closed_won'
          ? `Deal marked SUCCESSFUL (Close with Deal) for ${selectedDetail.ticket.ticketNumber}!`
          : status === 'closed_lost'
            ? `Deal marked CLOSED (Not Converted) for ${selectedDetail.ticket.ticketNumber}.`
            : `Ticket ${selectedDetail.ticket.ticketNumber} moved back to Follow-Up.`,
      );
      await Promise.all([loadList(), loadDetail(selectedDetail.ticket.id)]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update deal status.');
    } finally {
      setSavingDeal(false);
    }
  };

  const handleSendDoc = async (docType: 'brochure_pdf' | 'price_list') => {
    if (!selectedDetail) return;
    setActionBusy(docType);
    setNotice(null);
    setError(null);
    try {
      const res = await apiRequest<{ ok: boolean; emailDelivery: string }>(
        `/api/admin/demo-trials/${encodeURIComponent(selectedDetail.ticket.id)}/send-doc`,
        { method: 'POST', body: JSON.stringify({ docType }) },
      );
      setNotice(
        `${docType === 'brochure_pdf' ? 'Brochure PDF' : 'Price List PDF'} sent to ${selectedDetail.ticket.email} (${res.emailDelivery}).`,
      );
      await loadDetail(selectedDetail.ticket.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not send document.');
    } finally {
      setActionBusy(null);
    }
  };

  const handleCompleteDemo = async () => {
    if (!selectedDetail) return;
    setActionBusy('complete');
    setNotice(null);
    setError(null);
    try {
      const res = await apiRequest<{ ok: boolean; emailDelivery: string }>(
        `/api/admin/demo-trials/${encodeURIComponent(selectedDetail.ticket.id)}/complete`,
        { method: 'POST' },
      );
      setNotice(`Demo completed & Company Rating email sent to ${selectedDetail.ticket.email} (${res.emailDelivery}).`);
      await Promise.all([loadList(), loadDetail(selectedDetail.ticket.id)]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not complete demo.');
    } finally {
      setActionBusy(null);
    }
  };

  const dealBadge = (status: DemoTicketItem['dealStatus']) => {
    if (status === 'closed_won') return 'bg-emerald-100 text-emerald-800 border-emerald-200';
    if (status === 'closed_lost') return 'bg-rose-100 text-rose-800 border-rose-200';
    if (status === 'follow_up') return 'bg-amber-100 text-amber-900 border-amber-200';
    return 'bg-indigo-100 text-indigo-800 border-indigo-200';
  };

  const dealLabel = (status: DemoTicketItem['dealStatus']) => {
    if (status === 'closed_won') return 'Close with Deal (Won)';
    if (status === 'closed_lost') return 'Close Deal (Lost)';
    if (status === 'follow_up') return 'Follow-Up';
    return 'Open / Scheduled';
  };

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="rounded-3xl bg-gradient-to-r from-[#2e1065] via-[#4c1d95] to-[#6d28d9] p-6 text-white shadow-lg">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-[11px] font-bold text-amber-300">
              <Ticket className="h-3.5 w-3.5" /> Demo Trial &amp; Follow-Up CRM
            </div>
            <h2 className="mt-2 text-2xl font-black">Demo Accounts, Tickets, Unlimited Follow-Ups &amp; Deal Closure</h2>
            <p className="mt-1 text-xs text-purple-100">
              Track time-slotted Demo Accounts, Live Meet follow-ups, PDF / Price List emails, Company Ratings, Close Deal (Lost), and Close with Deal (Won).
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-xl bg-black/25 p-1 text-xs font-extrabold">
              <button
                type="button"
                onClick={() => setActiveView('crm')}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 transition ${
                  activeView === 'crm' ? 'bg-white text-purple-950 shadow' : 'text-purple-100 hover:bg-white/10'
                }`}
              >
                <Ticket className="h-3.5 w-3.5" /> Demo Tickets &amp; CRM
              </button>
              <button
                type="button"
                onClick={() => setActiveView('availability')}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 transition ${
                  activeView === 'availability' ? 'bg-amber-400 text-purple-950 shadow' : 'text-purple-100 hover:bg-white/10'
                }`}
              >
                <CalendarDays className="h-3.5 w-3.5" /> Live Demo Availability &amp; Mail
              </button>
            </div>
            <button
              type="button"
              onClick={() => {
                void loadList();
                void loadAvailability(availabilityDate);
              }}
              className="inline-flex items-center gap-2 rounded-xl bg-white/15 px-4 py-2 text-xs font-bold text-white hover:bg-white/25"
            >
              <RefreshCw className={`h-4 w-4 ${loading || availabilityLoading ? 'animate-spin' : ''}`} /> Refresh
            </button>
          </div>
        </div>

        {/* KPI Cards */}
        <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          {[
            { label: 'Total Tickets', value: String(summary.total), icon: Ticket },
            { label: 'Scheduled / Open', value: String(summary.open), icon: Clock },
            { label: 'Active Follow-Up', value: String(summary.followUp), icon: CalendarClock },
            { label: 'Close with Deal (Won)', value: String(summary.closedWon), icon: Award },
            { label: 'Close Deal (Lost)', value: String(summary.closedLost), icon: XCircle },
            { label: 'Won Revenue / Rating', value: `₹${summary.totalWonInr.toLocaleString('en-IN')}${summary.avgRating ? ` · ${summary.avgRating}★` : ''}`, icon: TrendingUp },
          ].map((kpi) => {
            const Icon = kpi.icon;
            return (
              <div key={kpi.label} className="rounded-2xl border border-white/15 bg-white/10 p-3 backdrop-blur">
                <div className="flex items-center gap-1.5 text-[11px] font-semibold text-purple-200">
                  <Icon className="h-3.5 w-3.5 text-amber-300" /> {kpi.label}
                </div>
                <div className="mt-1 text-lg font-black text-white">{kpi.value}</div>
              </div>
            );
          })}
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-bold text-rose-800">{error}</div>
      )}
      {notice && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-bold text-emerald-800">{notice}</div>
      )}

      {activeView === 'availability' ? (
        <div className="space-y-6">
          {/* Admin Notification Email & Schedule Rules */}
          <form
            onSubmit={handleSaveAvailabilitySettings}
            className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm"
          >
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
              <div>
                <div className="inline-flex items-center gap-1.5 rounded-full bg-purple-100 px-3 py-1 text-[11px] font-black text-purple-900">
                  <Bell className="h-3.5 w-3.5" /> Admin Registration Alerts &amp; Demo Rules
                </div>
                <h3 className="mt-1.5 text-base font-black text-slate-900">
                  Admin Notification Email &amp; Live Demo Capacity Settings
                </h3>
                <p className="mt-0.5 text-xs text-slate-500">
                  Jab bhi koi visitor Live Demo register karega, booking details &amp; Live Meet link automatically neeche diye Admin Email(s) par bheja jayega.
                </p>
              </div>
              <button
                type="submit"
                disabled={savingSettings}
                className="inline-flex items-center gap-1.5 rounded-xl bg-purple-700 px-4 py-2 text-xs font-black text-white shadow hover:bg-purple-800 disabled:opacity-60"
              >
                <Save className="h-3.5 w-3.5" />
                {savingSettings ? 'Saving…' : 'Save Settings'}
              </button>
            </div>

            <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-12">
              <div className="lg:col-span-5">
                <label className="block text-xs font-black text-slate-700">
                  Admin Notification Email(s) (comma separated)
                </label>
                <div className="relative mt-1.5">
                  <Mail className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-purple-600" />
                  <input
                    type="text"
                    value={adminNotifyEmailInput}
                    onChange={(e) => setAdminNotifyEmailInput(e.target.value)}
                    placeholder="admin@eltnoy.com, sales@eltnoy.com"
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-xs font-semibold text-slate-900 focus:border-purple-500 focus:bg-white focus:outline-none"
                  />
                </div>
                <p className="mt-1.5 text-[11px] font-semibold text-emerald-700">
                  Active alert recipients:{' '}
                  <span className="font-mono">
                    {availabilityData?.resolvedAdminEmails?.join(', ') || 'support@eltnoy.com'}
                  </span>
                </p>
              </div>

              <div className="lg:col-span-3">
                <label className="block text-xs font-black text-slate-700">
                  Max Demos per Time Slot
                </label>
                <select
                  value={maxBookingsPerSlotInput}
                  onChange={(e) => setMaxBookingsPerSlotInput(Number(e.target.value))}
                  className="mt-1.5 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-bold text-slate-900 focus:border-purple-500 focus:bg-white focus:outline-none"
                >
                  {[1, 2, 3, 4, 5].map((n) => (
                    <option key={n} value={n}>
                      {n} {n === 1 ? 'Demo / Slot (Exclusive)' : 'Demos / Slot'}
                    </option>
                  ))}
                </select>
                <label className="mt-2.5 inline-flex cursor-pointer items-center gap-2 text-xs font-bold text-slate-700">
                  <input
                    type="checkbox"
                    checked={instantDemoEnabledInput}
                    onChange={(e) => setInstantDemoEnabledInput(e.target.checked)}
                    className="h-4 w-4 accent-purple-700"
                  />
                  Allow Instant 60-Min Demo
                </label>
              </div>

              <div className="lg:col-span-4">
                <label className="block text-xs font-black text-slate-700">
                  Weekly Off Days (No Live Demo Bookings)
                </label>
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {WEEKDAY_OPTIONS.map((day) => {
                    const isOff = disabledWeekdaysInput.includes(day.idx);
                    return (
                      <button
                        key={day.idx}
                        type="button"
                        onClick={() => toggleDisabledWeekday(day.idx)}
                        className={`rounded-lg border px-2.5 py-1.5 text-xs font-extrabold transition ${
                          isOff
                            ? 'border-rose-300 bg-rose-100 text-rose-800'
                            : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-purple-50'
                        }`}
                      >
                        {day.short}
                      </button>
                    );
                  })}
                </div>
                <p className="mt-1.5 text-[11px] text-slate-500">
                  Red = Weekly Off (visitors cannot book on that weekday).
                </p>
              </div>
            </div>
          </form>

          {/* 7-Day Live Demo Schedule Strip + Date Picker */}
          <div className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="flex items-center gap-2 text-base font-black text-slate-900">
                  <CalendarDays className="h-5 w-5 text-purple-700" />
                  Live Demo Availability Calendar (IST)
                </h3>
                <p className="text-xs text-slate-500">
                  Select any date to see kab live demo de sakte hain, booked visitor slots, and block/unblock individual time slots.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="date"
                  value={availabilityDate}
                  onChange={(e) => setAvailabilityDate(e.target.value)}
                  className="rounded-xl border border-purple-200 bg-purple-50/60 px-3 py-2 text-xs font-black text-purple-950 focus:border-purple-500 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setAvailabilityDate(getTodayIstDate())}
                  className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50"
                >
                  Today
                </button>
              </div>
            </div>

            {/* Next 7 Days Quick Strip */}
            {availabilityData?.upcomingDays && (
              <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-7">
                {availabilityData.upcomingDays.map((day) => {
                  const active = day.date === availabilityDate;
                  const weekdayLabel = WEEKDAY_OPTIONS[day.weekday]?.short || '';
                  return (
                    <button
                      key={day.date}
                      type="button"
                      onClick={() => setAvailabilityDate(day.date)}
                      className={`rounded-2xl border p-3 text-left transition ${
                        active
                          ? 'border-purple-600 bg-purple-600 text-white shadow-md'
                          : day.isWeekdayDisabled
                            ? 'border-rose-200 bg-rose-50/70 text-rose-900 hover:border-rose-300'
                            : 'border-slate-200 bg-slate-50/70 text-slate-900 hover:border-purple-300 hover:bg-purple-50/40'
                      }`}
                    >
                      <div className="flex items-center justify-between text-[11px] font-bold">
                        <span className={active ? 'text-amber-300' : 'text-purple-700'}>{weekdayLabel}</span>
                        <span>{formatShortDay(day.date)}</span>
                      </div>
                      {day.isWeekdayDisabled ? (
                        <div className={`mt-2 text-[11px] font-black ${active ? 'text-rose-200' : 'text-rose-700'}`}>Weekly Off</div>
                      ) : (
                        <div className="mt-2 space-y-0.5 text-[11px] font-bold">
                          <div className={active ? 'text-emerald-200' : 'text-emerald-700'}>
                            {day.availableCount} Free
                          </div>
                          <div className={active ? 'text-purple-100' : 'text-slate-600'}>
                            {day.bookedCount} Booked{day.blockedCount > 0 ? ` · ${day.blockedCount} Off` : ''}
                          </div>
                        </div>
                      )}
                    </button>
                  );
                })}
              </div>
            )}

            {/* Selected Day Slot Grid */}
            <div className="mt-5">
              {availabilityLoading || !availabilityData ? (
                <div className="rounded-2xl border border-slate-200 bg-slate-50 p-8 text-center text-xs font-semibold text-slate-500">
                  Loading live demo slots for {availabilityDate}…
                </div>
              ) : (
                <>
                  <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                    <div className="text-xs font-black text-slate-800">
                      Slots for <span className="text-purple-800">{availabilityData.selectedDay.date}</span> ({WEEKDAY_OPTIONS[availabilityData.selectedDay.weekday]?.full})
                      {availabilityData.selectedDay.isWeekdayDisabled && (
                        <span className="ml-2 rounded-full bg-rose-100 px-2.5 py-0.5 text-[10px] font-black text-rose-700">
                          WEEKLY OFF
                        </span>
                      )}
                    </div>
                    <div className="flex flex-wrap gap-2 text-[11px] font-bold">
                      <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-emerald-800">
                        Available: {availabilityData.selectedDay.availableCount}
                      </span>
                      <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-amber-900">
                        Booked: {availabilityData.selectedDay.bookedCount}
                      </span>
                      <span className="rounded-full bg-rose-100 px-2.5 py-0.5 text-rose-800">
                        Blocked: {availabilityData.selectedDay.blockedCount}
                      </span>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
                    {availabilityData.selectedDay.slots.map((slot) => {
                      const statusStyle =
                        slot.status === 'available'
                          ? 'border-emerald-200 bg-emerald-50/50'
                          : slot.status === 'booked'
                            ? 'border-amber-300 bg-amber-50/60'
                            : slot.status === 'blocked'
                              ? 'border-rose-200 bg-rose-50/60'
                              : 'border-slate-200 bg-slate-50/80';
                      const badgeStyle =
                        slot.status === 'available'
                          ? 'bg-emerald-600 text-white'
                          : slot.status === 'booked'
                            ? 'bg-amber-500 text-slate-950'
                            : slot.status === 'blocked'
                              ? 'bg-rose-600 text-white'
                              : 'bg-slate-300 text-slate-800';
                      const badgeLabel =
                        slot.status === 'available'
                          ? 'Available'
                          : slot.status === 'booked'
                            ? 'Booked'
                            : slot.status === 'blocked'
                              ? 'Blocked'
                              : slot.status === 'past'
                                ? 'Passed'
                                : 'Off';

                      return (
                        <div key={slot.id} className={`flex flex-col justify-between rounded-2xl border p-4 ${statusStyle}`}>
                          <div>
                            <div className="flex items-start justify-between gap-2">
                              <div>
                                <div className="text-xs font-black text-slate-900">{slot.label}</div>
                                <div className="mt-0.5 text-[11px] font-semibold text-slate-600">
                                  Bookings: {slot.bookedCount} / {slot.capacity}
                                </div>
                              </div>
                              <span className={`rounded-full px-2.5 py-0.5 text-[10px] font-black uppercase ${badgeStyle}`}>
                                {badgeLabel}
                              </span>
                            </div>

                            {slot.bookings && slot.bookings.length > 0 && (
                              <div className="mt-3 space-y-2">
                                {slot.bookings.map((b) => (
                                  <div
                                    key={b.id}
                                    className="w-full rounded-xl border border-purple-200 bg-white p-2.5 text-left transition hover:border-purple-400 hover:shadow-sm"
                                  >
                                    <button
                                      type="button"
                                      onClick={() => openTicketInCrm(b.id)}
                                      className="w-full text-left"
                                    >
                                      <div className="flex items-center justify-between gap-1 text-[11px]">
                                        <span className="font-mono font-black text-purple-900">{b.ticketNumber}</span>
                                        <span className="inline-flex items-center gap-1 font-bold text-purple-700">
                                          <Video className="h-3 w-3" /> {b.meetRoomCode}
                                        </span>
                                      </div>
                                      <div className="mt-1 text-xs font-black text-slate-900">
                                        {b.fullName} · {b.orgName} ({b.orgType})
                                      </div>
                                      <div className="mt-0.5 text-[10px] font-semibold text-slate-600">
                                        {b.mobileLoginId} · {b.email}
                                      </div>
                                    </button>
                                    <div className="mt-2 flex items-center gap-1.5 border-t border-slate-100 pt-2">
                                      <a
                                        href={buildHostMeetUrl(b.ticketNumber, b.meetRoomCode, publicMarketingOrigin)}
                                        target="_blank"
                                        rel="noreferrer"
                                        className="inline-flex flex-1 items-center justify-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1 text-[11px] font-black text-white hover:bg-emerald-700"
                                      >
                                        <Video className="h-3 w-3" /> Attend Live Meet
                                      </a>
                                      <button
                                        type="button"
                                        onClick={() => openTicketInCrm(b.id)}
                                        className="rounded-lg border border-purple-200 bg-purple-50 px-2.5 py-1 text-[11px] font-bold text-purple-800 hover:bg-purple-100"
                                      >
                                        Open CRM
                                      </button>
                                    </div>
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>

                          <div className="mt-3 flex items-center justify-between gap-2 border-t border-black/5 pt-2.5">
                            <span className="text-[10px] font-semibold text-slate-500">
                              {slot.isBlockedByAdmin ? 'Blocked by Admin' : slot.isInstant ? 'Instant Demo Slot' : 'Scheduled Slot'}
                            </span>
                            <button
                              type="button"
                              disabled={slotBusyId === slot.id}
                              onClick={() => void handleToggleSlotBlock(slot)}
                              className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-extrabold transition disabled:opacity-50 ${
                                slot.isBlockedByAdmin
                                  ? 'bg-emerald-600 text-white hover:bg-emerald-700'
                                  : 'bg-white text-rose-700 border border-rose-200 hover:bg-rose-50'
                              }`}
                            >
                              {slot.isBlockedByAdmin ? (
                                <><Unlock className="h-3 w-3" /> Mark Available</>
                              ) : (
                                <><Lock className="h-3 w-3" /> Block Slot</>
                              )}
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      ) : (
      <>
      {/* Filter Tabs + Search */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-3.5 shadow-sm">
        <div className="flex flex-wrap gap-1.5">
          {([
            { id: 'all', label: `All (${summary.total})` },
            { id: 'open', label: `Open / Scheduled (${summary.open})` },
            { id: 'follow_up', label: `Follow-Up (${summary.followUp})` },
            { id: 'closed_won', label: `Close with Deal (${summary.closedWon})` },
            { id: 'closed_lost', label: `Close Deal (${summary.closedLost})` },
          ] as Array<{ id: DealTab; label: string }>).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`rounded-full px-3.5 py-1.5 text-xs font-extrabold transition ${
                tab === item.id ? 'bg-purple-700 text-white shadow' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
        <div className="relative w-full sm:w-72">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search ticket, mobile, name, org…"
            className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-xs font-semibold text-slate-800 focus:border-purple-500 focus:bg-white focus:outline-none"
          />
        </div>
      </div>

      {/* Main Split View: Ticket List + Detail / Follow-Up CRM */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left: Ticket List */}
        <div className="space-y-2.5 lg:col-span-5">
          {loading ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-xs font-semibold text-slate-500">
              Loading demo tickets…
            </div>
          ) : filteredTickets.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-xs font-semibold text-slate-500">
              No demo tickets match this filter yet.
            </div>
          ) : (
            filteredTickets.map((t) => {
              const meetTiming = getMeetTimingInfo(t.slotStartAt, t.slotEndAt, t.demoStatus);
              return (
                <div
                  key={t.id}
                  role="button"
                  tabIndex={0}
                  onClick={() => setSelectedId(t.id)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setSelectedId(t.id);
                    }
                  }}
                  className={`w-full cursor-pointer rounded-2xl border p-4 text-left transition ${
                    selectedId === t.id
                      ? 'border-purple-500 bg-purple-50/70 shadow-md'
                      : 'border-slate-200 bg-white hover:border-purple-300'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-mono text-xs font-black text-purple-900">{t.ticketNumber}</span>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className={`rounded-full border px-2 py-0.5 text-[10px] font-black ${meetTiming.badgeClass}`}>
                        {meetTiming.label}
                      </span>
                      <span className={`rounded-full border px-2.5 py-0.5 text-[10px] font-extrabold ${dealBadge(t.dealStatus)}`}>
                        {dealLabel(t.dealStatus)}
                      </span>
                    </div>
                  </div>
                  <div className="mt-1.5 text-sm font-black text-slate-900">{t.fullName} · {t.orgName}</div>
                  <div className="mt-1 flex flex-wrap items-center gap-3 text-[11px] font-semibold text-slate-600">
                    <span><Phone className="mr-1 inline h-3 w-3 text-purple-600" />{t.mobileLoginId}</span>
                    <span>{t.orgType}</span>
                  </div>
                  <div className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-purple-100 bg-white/90 px-2.5 py-1.5 text-[11px]">
                    <span className="inline-flex items-center gap-1.5 font-extrabold text-purple-950">
                      <Clock className="h-3.5 w-3.5 shrink-0 text-purple-600" />
                      {formatMeetTimeRange(t.slotStartAt, t.slotEndAt, `${t.slotDate} · ${t.slotLabel}`)}
                    </span>
                    <a
                      href={buildHostMeetUrl(t.ticketNumber, t.meetRoomCode, publicMarketingOrigin)}
                      target="_blank"
                      rel="noreferrer"
                      onClick={(e) => e.stopPropagation()}
                      className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1 text-[10px] font-black text-white hover:bg-emerald-700"
                    >
                      <Video className="h-3 w-3" /> Attend Meet
                    </a>
                  </div>
                  <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                    <span className="font-bold text-slate-500">
                      Follow-ups: <strong className="text-slate-900">{t.followupCount ?? 0}</strong>
                      {t.nextFollowupAt ? ` · Next: ${fmtDateTime(t.nextFollowupAt)}` : ''}
                    </span>
                    {t.ratingStars && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 font-black text-amber-800">
                        <Star className="h-3 w-3 fill-amber-500 text-amber-500" /> {t.ratingStars}/5
                      </span>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Right: Ticket Inspector, Unlimited Follow-Up Form & Deal Closure */}
        <div className="lg:col-span-7">
          {!selectedId ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-sm font-semibold text-slate-500">
              Select a Demo Ticket on the left to manage follow-ups, emails &amp; deal closure.
            </div>
          ) : detailLoading || !selectedDetail ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-sm font-semibold text-slate-500">
              Loading ticket details…
            </div>
          ) : (
            <div className="space-y-5 rounded-3xl border border-slate-200 bg-white p-5 shadow-sm">
              {/* Ticket Header */}
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-4">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-lg bg-purple-100 px-2.5 py-1 font-mono text-xs font-black text-purple-900">
                      {selectedDetail.ticket.ticketNumber}
                    </span>
                    <span className={`rounded-full border px-2.5 py-0.5 text-[11px] font-extrabold ${dealBadge(selectedDetail.ticket.dealStatus)}`}>
                      {dealLabel(selectedDetail.ticket.dealStatus)}
                    </span>
                    <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-bold uppercase text-slate-700">
                      Slot: {selectedDetail.ticket.demoStatus.replace('_', ' ')}
                    </span>
                  </div>
                  <h3 className="mt-2 text-lg font-black text-slate-900">
                    {selectedDetail.ticket.fullName} — {selectedDetail.ticket.orgName} ({selectedDetail.ticket.orgType})
                  </h3>
                  <p className="mt-0.5 text-xs font-semibold text-slate-600">
                    Mobile ID: <span className="font-mono font-bold text-slate-900">{selectedDetail.ticket.mobileLoginId}</span> ·
                    PIN: <span className="font-mono font-bold text-slate-900">{selectedDetail.ticket.demoPin}</span> ·
                    Email: <span className="text-slate-900">{selectedDetail.ticket.email}</span>
                  </p>
                  <p className="mt-0.5 text-xs text-slate-500">
                    {selectedDetail.ticket.district}, {selectedDetail.ticket.state} · Expected Users: {selectedDetail.ticket.expectedUsers} · Slot: {selectedDetail.ticket.slotDate} ({selectedDetail.ticket.slotLabel})
                  </p>
                </div>
              </div>

              {/* Live Meet Schedule & Attend Banner */}
              {(() => {
                const t = selectedDetail.ticket;
                const timing = getMeetTimingInfo(t.slotStartAt, t.slotEndAt, t.demoStatus);
                const hostUrl = buildHostMeetUrl(t.ticketNumber, t.meetRoomCode, publicMarketingOrigin);
                const visitorUrl = buildVisitorMeetUrl(t, publicMarketingOrigin);
                return (
                  <div className="rounded-2xl border border-purple-200 bg-gradient-to-r from-purple-50 via-indigo-50/70 to-emerald-50/60 p-4">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="inline-flex items-center gap-1 text-xs font-black uppercase tracking-wide text-purple-900">
                            <Video className="h-4 w-4 text-purple-700" /> Live Meet Schedule
                          </span>
                          <span className={`rounded-full border px-2.5 py-0.5 text-[10px] font-black ${timing.badgeClass}`}>
                            {timing.label}
                          </span>
                          {timing.subtext && (
                            <span className="text-[11px] font-bold text-slate-600">{timing.subtext}</span>
                          )}
                        </div>
                        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs font-extrabold text-slate-900">
                          <span className="inline-flex items-center gap-1.5">
                            <Clock className="h-3.5 w-3.5 text-purple-700" />
                            {formatMeetTimeRange(t.slotStartAt, t.slotEndAt, `${t.slotDate} · ${t.slotLabel}`)}
                          </span>
                          <span className="font-mono text-purple-900">Room: {t.meetRoomCode}</span>
                          <span className="font-mono text-slate-700">PIN: {t.demoPin}</span>
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <a
                          href={hostUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-black text-white shadow-sm hover:bg-emerald-700"
                        >
                          <Video className="h-4 w-4" /> Attend Live Meet (Host)
                          <ExternalLink className="h-3.5 w-3.5" />
                        </a>
                        <button
                          type="button"
                          onClick={() => {
                            navigator.clipboard?.writeText(visitorUrl).catch(() => {});
                            setNotice(`Visitor Live Meet link copied for ${t.ticketNumber}.`);
                          }}
                          className="inline-flex items-center gap-1.5 rounded-xl border border-purple-200 bg-white px-3 py-2 text-xs font-bold text-purple-900 hover:bg-purple-50"
                        >
                          <Copy className="h-3.5 w-3.5" /> Copy Visitor Meet Link
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })()}

              {/* One-Click Email Actions */}
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={actionBusy !== null}
                  onClick={() => void handleSendDoc('brochure_pdf')}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-extrabold text-white hover:bg-indigo-700 disabled:opacity-60"
                >
                  <FileText className="h-3.5 w-3.5" />
                  {actionBusy === 'brochure_pdf' ? 'Sending PDF…' : 'Send PDF'}
                </button>
                <button
                  type="button"
                  disabled={actionBusy !== null}
                  onClick={() => void handleSendDoc('price_list')}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-amber-500 px-3.5 py-2 text-xs font-extrabold text-slate-950 hover:bg-amber-400 disabled:opacity-60"
                >
                  <ReceiptText className="h-3.5 w-3.5" />
                  {actionBusy === 'price_list' ? 'Sending Price List…' : 'Send Price List'}
                </button>
                <button
                  type="button"
                  disabled={actionBusy !== null}
                  onClick={() => void handleCompleteDemo()}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-purple-700 px-3.5 py-2 text-xs font-extrabold text-white hover:bg-purple-800 disabled:opacity-60"
                >
                  <Mail className="h-3.5 w-3.5" />
                  {actionBusy === 'complete' ? 'Sending…' : 'Complete Demo & Send Rating Mail'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard?.writeText(selectedDetail.ratingUrl).catch(() => {});
                    setNotice('Company Rating link copied to clipboard.');
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50"
                >
                  <Copy className="h-3.5 w-3.5" /> Copy Rating Link
                </button>
              </div>

              {/* Client Company Rating Card (if rated) */}
              {selectedDetail.ticket.ratingStars && (
                <div className="rounded-2xl border border-amber-200 bg-amber-50 p-3.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-black text-amber-950">Client Company Rating</span>
                    <span className="inline-flex items-center gap-1 font-black text-amber-700">
                      {Array.from({ length: selectedDetail.ticket.ratingStars }).map((_, idx) => (
                        <Star key={idx} className="h-4 w-4 fill-amber-400 text-amber-500" />
                      ))}
                      <span className="ml-1 text-xs">{selectedDetail.ticket.ratingStars}/5</span>
                    </span>
                  </div>
                  {selectedDetail.ticket.ratingFeedback && (
                    <p className="mt-1.5 text-xs text-amber-900">&ldquo;{selectedDetail.ticket.ratingFeedback}&rdquo;</p>
                  )}
                </div>
              )}

              {/* Deal Closure Section: Close Deal (Lost) vs Close with Deal (Successful) */}
              <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-xs font-black uppercase tracking-wide text-slate-700">Deal Outcome &amp; Closure</div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => setDealActionMode(dealActionMode === 'won' ? 'none' : 'won')}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-1.5 text-xs font-black text-white hover:bg-emerald-700"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" /> Close with Deal (Successful)
                    </button>
                    <button
                      type="button"
                      onClick={() => setDealActionMode(dealActionMode === 'lost' ? 'none' : 'lost')}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-3.5 py-1.5 text-xs font-black text-white hover:bg-rose-700"
                    >
                      <XCircle className="h-3.5 w-3.5" /> Close Deal (Not Converted)
                    </button>
                    {(selectedDetail.ticket.dealStatus === 'closed_lost' || selectedDetail.ticket.dealStatus === 'closed_won') && (
                      <button
                        type="button"
                        disabled={savingDeal}
                        onClick={() => void handleUpdateDeal('follow_up')}
                        className="rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-100"
                      >
                        Reopen Follow-Up
                      </button>
                    )}
                  </div>
                </div>

                {selectedDetail.ticket.dealStatus === 'closed_won' && (
                  <div className="mt-3 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-950">
                    <div className="font-black text-emerald-800">
                      Deal Won! {selectedDetail.ticket.dealAmountInr ? `₹${selectedDetail.ticket.dealAmountInr.toLocaleString('en-IN')}` : ''} {selectedDetail.ticket.dealPlanName ? `· ${selectedDetail.ticket.dealPlanName}` : ''}
                    </div>
                    {selectedDetail.ticket.dealCloseReason && <p className="mt-1">{selectedDetail.ticket.dealCloseReason}</p>}
                  </div>
                )}

                {selectedDetail.ticket.dealStatus === 'closed_lost' && (
                  <div className="mt-3 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-950">
                    <div className="font-black text-rose-800">Deal Closed (Not Converted)</div>
                    {selectedDetail.ticket.dealCloseReason && <p className="mt-1">Reason: {selectedDetail.ticket.dealCloseReason}</p>}
                  </div>
                )}

                {dealActionMode === 'won' && (
                  <div className="mt-3 space-y-2.5 rounded-xl border border-emerald-300 bg-white p-3.5">
                    <div className="text-xs font-black text-emerald-800">Confirm Close with Deal (Successful)</div>
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      <div className="relative">
                        <IndianRupee className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-emerald-700" />
                        <input
                          type="number"
                          min={0}
                          value={dealAmount}
                          onChange={(e) => setDealAmount(e.target.value)}
                          placeholder="Deal Amount (INR)"
                          className="w-full rounded-lg border border-slate-200 py-2 pl-8 pr-3 text-xs font-bold focus:border-emerald-500 focus:outline-none"
                        />
                      </div>
                      <input
                        type="text"
                        value={dealPlan}
                        onChange={(e) => setDealPlan(e.target.value)}
                        placeholder="Package / Plan Name"
                        className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs font-bold focus:border-emerald-500 focus:outline-none"
                      />
                    </div>
                    <input
                      type="text"
                      value={dealReason}
                      onChange={(e) => setDealReason(e.target.value)}
                      placeholder="Closing notes / payment details…"
                      className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs focus:border-emerald-500 focus:outline-none"
                    />
                    <button
                      type="button"
                      disabled={savingDeal}
                      onClick={() => void handleUpdateDeal('closed_won')}
                      className="rounded-lg bg-emerald-600 px-4 py-2 text-xs font-black text-white hover:bg-emerald-700 disabled:opacity-60"
                    >
                      {savingDeal ? 'Saving…' : 'Confirm Deal Won'}
                    </button>
                  </div>
                )}

                {dealActionMode === 'lost' && (
                  <div className="mt-3 space-y-2.5 rounded-xl border border-rose-300 bg-white p-3.5">
                    <div className="text-xs font-black text-rose-800">Confirm Close Deal (Not Converted)</div>
                    <input
                      type="text"
                      value={dealReason}
                      onChange={(e) => setDealReason(e.target.value)}
                      placeholder="Reason for closing deal (e.g., Budget issue, Postponed, Not interested)…"
                      className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs focus:border-rose-500 focus:outline-none"
                    />
                    <button
                      type="button"
                      disabled={savingDeal}
                      onClick={() => void handleUpdateDeal('closed_lost')}
                      className="rounded-lg bg-rose-600 px-4 py-2 text-xs font-black text-white hover:bg-rose-700 disabled:opacity-60"
                    >
                      {savingDeal ? 'Saving…' : 'Confirm Close Deal'}
                    </button>
                  </div>
                )}
              </div>

              {/* Unlimited Follow-Ups Form */}
              <form onSubmit={handleAddFollowup} className="space-y-3 rounded-2xl border border-purple-200 bg-purple-50/50 p-4">
                <div className="flex items-center gap-1.5 text-xs font-black text-purple-950">
                  <MessageSquarePlus className="h-4 w-4 text-purple-700" />
                  Schedule Next Follow-Up (Unlimited Follow-Ups per Ticket)
                </div>
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  <input
                    type="datetime-local"
                    required
                    value={followupAt}
                    onChange={(e) => setFollowupAt(e.target.value)}
                    className="w-full rounded-xl border border-purple-200 bg-white px-3 py-2 text-xs font-bold text-slate-900 focus:border-purple-500 focus:outline-none"
                  />
                  <select
                    value={followupChannel}
                    onChange={(e) => setFollowupChannel(e.target.value as 'Call' | 'WhatsApp' | 'Email' | 'Live Meet' | 'Visit')}
                    className="w-full rounded-xl border border-purple-200 bg-white px-3 py-2 text-xs font-bold text-slate-900 focus:border-purple-500 focus:outline-none"
                  >
                    <option value="Call">Channel: Phone Call</option>
                    <option value="WhatsApp">Channel: WhatsApp</option>
                    <option value="Email">Channel: Email</option>
                    <option value="Live Meet">Channel: Live Meet</option>
                    <option value="Visit">Channel: Office Visit</option>
                  </select>
                </div>
                <textarea
                  rows={2}
                  required
                  value={followupNote}
                  onChange={(e) => setFollowupNote(e.target.value)}
                  placeholder="Next follow-up discussion notes / client requirements…"
                  className="w-full rounded-xl border border-purple-200 bg-white p-2.5 text-xs text-slate-900 focus:border-purple-500 focus:outline-none"
                />
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="text"
                    value={followupOutcome}
                    onChange={(e) => setFollowupOutcome(e.target.value)}
                    placeholder="Outcome / Tag (optional, e.g. Hot Lead, Asked for Quote)"
                    className="flex-1 rounded-xl border border-purple-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-purple-500 focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={savingFollowup}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-purple-700 px-4 py-2 text-xs font-black text-white hover:bg-purple-800 disabled:opacity-60"
                  >
                    <Send className="h-3.5 w-3.5" />
                    {savingFollowup ? 'Saving…' : 'Add Follow-Up'}
                  </button>
                </div>
              </form>

              {/* Follow-Up Timeline */}
              <div>
                <h4 className="mb-2 text-xs font-black uppercase tracking-wide text-slate-600">
                  Follow-Up History ({selectedDetail.followups.length})
                </h4>
                {selectedDetail.followups.length === 0 ? (
                  <p className="rounded-xl border border-dashed border-slate-200 p-4 text-center text-xs text-slate-500">
                    No follow-ups recorded yet. Add one above or from the Live Meet Host Console.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {selectedDetail.followups.map((f) => (
                      <div key={f.id} className="rounded-xl border border-slate-200 bg-white p-3 text-xs">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-1.5 font-black text-purple-900">
                            <UserCheck className="h-3.5 w-3.5 text-purple-600" />
                            {f.createdByName} ({f.createdByRole === 'live_meet_host' ? 'Live Meet' : 'Super Admin'}) · {f.channel}
                          </span>
                          <span className="font-mono text-[11px] font-bold text-amber-800">
                            Next: {fmtDateTime(f.followupAt)}
                          </span>
                        </div>
                        <p className="mt-1.5 text-slate-800">{f.note}</p>
                        {f.outcome && (
                          <span className="mt-1.5 inline-block rounded-full bg-slate-100 px-2.5 py-0.5 text-[10px] font-bold text-slate-700">
                            {f.outcome}
                          </span>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Email Delivery Logs */}
              {selectedDetail.mailLogs.length > 0 && (
                <div>
                  <h4 className="mb-2 text-xs font-black uppercase tracking-wide text-slate-600">
                    Email Activity Log ({selectedDetail.mailLogs.length})
                  </h4>
                  <div className="flex flex-wrap gap-2">
                    {selectedDetail.mailLogs.map((m) => (
                      <span
                        key={m.id}
                        className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-[11px] font-bold text-slate-700"
                      >
                        <Mail className="h-3 w-3 text-purple-600" />
                        {m.mailType.replace(/_/g, ' ')} · {m.recipientEmail} · {m.deliveryStatus} · {fmtDateTime(m.createdAt)}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
      </>
      )}
    </div>
  );
};
