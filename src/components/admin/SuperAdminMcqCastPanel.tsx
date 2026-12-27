import React, { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  Copy,
  HardDrive,
  IndianRupee,
  Mail,
  QrCode,
  RefreshCw,
  UserCheck,
  Video,
  Wallet,
  XCircle,
  Radio,
} from 'lucide-react';
import type { McqTeacherAccount } from '../../modules/mcqStudio/types';
import { generateQrSvgMarkup } from '../../utils/qrCode';
import { buildUpiUri } from '../../utils/subscription';

interface AdminRechargeOrder {
  id: string;
  teacherId: string;
  teacherName: string;
  teacherEmail: string | null;
  packCode: string;
  hours: number;
  seconds: number;
  amountPaise: number;
  utrNumber: string | null;
  status: 'pending_verification' | 'approved' | 'rejected';
  createdAt: string;
}

interface AdminStorageOrder {
  id: string;
  teacherId: string;
  teacherName: string;
  teacherEmail: string | null;
  packCode: string;
  gb: number;
  bytes: number;
  amountPaise: number;
  utrNumber: string | null;
  status: 'pending_verification' | 'approved' | 'rejected';
  createdAt: string;
}

interface AdminPayoutRequest {
  id: string;
  teacherId: string;
  teacherName: string;
  teacherEmail: string | null;
  amountPaise: number;
  payoutMethod: 'upi' | 'bank';
  upiId: string | null;
  bankAccountHolder: string | null;
  bankAccountNumber: string | null;
  bankIfsc: string | null;
  status: 'pending' | 'approved' | 'paid' | 'rejected';
  adminNote: string;
  createdAt: string;
}

interface AdminStudentPassOrder {
  id: string;
  studentId: string;
  studentName: string;
  studentEmail: string;
  amountPaise: number;
  days: number;
  utrNumber: string | null;
  status: 'pending_verification' | 'approved' | 'rejected';
  createdAt: string;
}

interface McqCastOpsOverview {
  stats: {
    channelsCount: number;
    sessionsCount: number;
    recordingsCount: number;
    totalStorageBytes: number;
    pendingTeachersCount?: number;
    approvedTeachersCount?: number;
    pendingStudentPassesCount?: number;
  };
  teachers?: McqTeacherAccount[];
  recharges: AdminRechargeOrder[];
  storageOrders: AdminStorageOrder[];
  payouts: AdminPayoutRequest[];
  studentPassOrders?: AdminStudentPassOrder[];
}

function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return '0 MB';
  const gb = bytes / (1024 * 1024 * 1024);
  if (gb >= 1) return `${gb.toFixed(2)} GB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function formatInr(paise: number): string {
  return `₹${(paise / 100).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
}

export const SuperAdminMcqCastPanel: React.FC = () => {
  const [data, setData] = useState<McqCastOpsOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [subTab, setSubTab] = useState<'teachers' | 'recharges' | 'storage' | 'payouts' | 'student-passes'>('recharges');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [teacherNotes, setTeacherNotes] = useState<Record<string, string>>({});
  const [qrPayoutId, setQrPayoutId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/admin/mcq-studio/overview', { credentials: 'include' });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json?.error || json?.message || `Failed to load MCQCast Ops (HTTP ${res.status})`);
      setData(json);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load MCQCast Ops');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const decideTeacher = async (id: string, decision: 'approved' | 'rejected') => {
    setBusyId(id);
    setError(null);
    setNotice(null);
    try {
      const adminNote = (teacherNotes[id] ?? '').trim();
      const res = await fetch(`/api/admin/mcq-studio/teachers/${id}/decision`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ decision, adminNote }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json?.error || json?.message || `Action failed (HTTP ${res.status})`);
      setNotice(
        decision === 'approved'
          ? 'Teacher approved! Channel published and approval email sent to teacher.'
          : 'Teacher request rejected and notification email sent to teacher.',
      );
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Action failed');
    } finally {
      setBusyId(null);
    }
  };

  const decideRecharge = async (id: string, decision: 'approved' | 'rejected') => {
    setBusyId(id);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch(`/api/admin/mcq-studio/recharges/${id}/decision`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ decision }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json?.error || json?.message || `Action failed (HTTP ${res.status})`);
      setNotice(decision === 'approved' ? 'Recharge approved and seconds credited to teacher wallet.' : 'Recharge rejected.');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Action failed');
    } finally {
      setBusyId(null);
    }
  };

  const decideStorage = async (id: string, decision: 'approved' | 'rejected') => {
    setBusyId(id);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch(`/api/admin/mcq-studio/storage-orders/${id}/decision`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ decision }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json?.error || json?.message || `Action failed (HTTP ${res.status})`);
      setNotice(decision === 'approved' ? 'Cloud Storage pack approved and quota unlocked.' : 'Storage order rejected.');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Action failed');
    } finally {
      setBusyId(null);
    }
  };

  const decidePayout = async (id: string, decision: 'approved' | 'paid' | 'rejected') => {
    setBusyId(id);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch(`/api/admin/mcq-studio/payouts/${id}/decision`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ decision, adminNote: decision === 'paid' ? 'Paid by ELTNOY Super Admin' : '' }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json?.error || json?.message || `Action failed (HTTP ${res.status})`);
      setNotice(`Payout marked as ${decision}.`);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Action failed');
    } finally {
      setBusyId(null);
    }
  };

  const decideStudentPass = async (id: string, decision: 'approved' | 'rejected') => {
    setBusyId(id);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch(`/api/admin/mcq-studio/student-pass-orders/${id}/decision`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ decision }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json?.error || json?.message || `Action failed (HTTP ${res.status})`);
      setNotice(
        decision === 'approved'
          ? 'Student ₹200/mo Pass approved and activated for 30 days!'
          : 'Student pass order rejected.',
      );
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Action failed');
    } finally {
      setBusyId(null);
    }
  };

  const pendingTeachers = (data?.teachers ?? []).filter((t) => t.status === 'pending_approval').length;
  const pendingRecharges = (data?.recharges ?? []).filter((r) => r.status === 'pending_verification').length;
  const pendingStorage = (data?.storageOrders ?? []).filter((r) => r.status === 'pending_verification').length;
  const pendingPayouts = (data?.payouts ?? []).filter((p) => p.status === 'pending' || p.status === 'approved').length;
  const pendingStudentPasses =
    data?.stats.pendingStudentPassesCount ??
    (data?.studentPassOrders ?? []).filter((o) => o.status === 'pending_verification').length;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-gradient-to-br from-[#0B1736] to-[#0D9488] text-white">
            <Video className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-lg font-extrabold text-slate-900">MCQCast Ops & Approvals</h2>
            <p className="text-xs text-slate-500">
              Approve teacher onboarding requests (email-notified), live-hours recharges (₹199 = 108,000 sec), cloud video storage packs, and ₹1,000+ payouts.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => void load()}
          disabled={loading}
          className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs font-bold text-slate-700 hover:bg-slate-100 disabled:opacity-50"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          Refresh
        </button>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700">
          {error}
        </div>
      )}
      {notice && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-700">
          {notice}
        </div>
      )}

      {/* KPI Strip */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <div className="rounded-2xl border border-purple-200 bg-purple-50/60 p-4 shadow-sm">
          <div className="flex items-center justify-between text-xs font-semibold text-purple-900">
            <span>Teacher Requests</span>
            <UserCheck className="h-4 w-4 text-purple-600" />
          </div>
          <p className="mt-1 text-2xl font-extrabold text-purple-950">{pendingTeachers}</p>
          <p className="text-[11px] text-purple-700">
            {data?.stats.approvedTeachersCount ?? 0} approved teachers
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>Public Channels</span>
            <Radio className="h-4 w-4 text-emerald-600" />
          </div>
          <p className="mt-1 text-2xl font-extrabold text-slate-900">{data?.stats.channelsCount ?? 0}</p>
          <p className="text-[11px] text-slate-500">{data?.stats.sessionsCount ?? 0} total MCQ classes</p>
        </div>
        <div className="rounded-2xl border border-amber-200 bg-amber-50/50 p-4 shadow-sm">
          <div className="flex items-center justify-between text-xs font-semibold text-amber-800">
            <span>Pending Recharges</span>
            <Clock className="h-4 w-4 text-amber-600" />
          </div>
          <p className="mt-1 text-2xl font-extrabold text-amber-900">{pendingRecharges}</p>
          <p className="text-[11px] text-amber-700">₹199 / ₹299 / ₹499 packs</p>
        </div>
        <div className="rounded-2xl border border-indigo-200 bg-indigo-50/50 p-4 shadow-sm">
          <div className="flex items-center justify-between text-xs font-semibold text-indigo-800">
            <span>Pending Cloud Storage</span>
            <HardDrive className="h-4 w-4 text-indigo-600" />
          </div>
          <p className="mt-1 text-2xl font-extrabold text-indigo-900">{pendingStorage}</p>
          <p className="text-[11px] text-indigo-700">
            {data?.stats.recordingsCount ?? 0} videos · {formatBytes(data?.stats.totalStorageBytes ?? 0)}
          </p>
        </div>
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50/50 p-4 shadow-sm">
          <div className="flex items-center justify-between text-xs font-semibold text-emerald-800">
            <span>Open Payouts</span>
            <Wallet className="h-4 w-4 text-emerald-600" />
          </div>
          <p className="mt-1 text-2xl font-extrabold text-emerald-900">{pendingPayouts}</p>
          <p className="text-[11px] text-emerald-700">Min ₹1,000 · 10% commission</p>
        </div>
      </div>

      {/* Sub-tabs */}
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => setSubTab('teachers')}
          className={`rounded-xl px-4 py-2 text-xs font-bold transition ${
            subTab === 'teachers' ? 'bg-slate-900 text-white' : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
          }`}
        >
          Teacher Requests ({pendingTeachers} pending)
        </button>
        <button
          type="button"
          onClick={() => setSubTab('recharges')}
          className={`rounded-xl px-4 py-2 text-xs font-bold transition ${
            subTab === 'recharges' ? 'bg-slate-900 text-white' : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
          }`}
        >
          Live Hours Recharges ({pendingRecharges} pending)
        </button>
        <button
          type="button"
          onClick={() => setSubTab('storage')}
          className={`rounded-xl px-4 py-2 text-xs font-bold transition ${
            subTab === 'storage' ? 'bg-slate-900 text-white' : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
          }`}
        >
          Cloud Video Storage Orders ({pendingStorage} pending)
        </button>
        <button
          type="button"
          onClick={() => setSubTab('payouts')}
          className={`rounded-xl px-4 py-2 text-xs font-bold transition ${
            subTab === 'payouts' ? 'bg-slate-900 text-white' : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
          }`}
        >
          Teacher Payouts ({pendingPayouts} open)
        </button>
        <button
          type="button"
          onClick={() => setSubTab('student-passes')}
          className={`rounded-xl px-4 py-2 text-xs font-bold transition ${
            subTab === 'student-passes' ? 'bg-slate-900 text-white' : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
          }`}
        >
          Student ₹200 Passes ({pendingStudentPasses} pending)
        </button>
      </div>

      {/* Table Area */}
      <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm">
        {subTab === 'teachers' && (
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 text-[11px] uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">Teacher &amp; Channel</th>
                <th className="px-4 py-3">Email &amp; Phone</th>
                <th className="px-4 py-3">Subject &amp; Bio</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Admin Note</th>
                <th className="px-4 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {(data?.teachers ?? []).length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-slate-400">
                    No MCQCast teacher registrations yet.
                  </td>
                </tr>
              ) : (
                (data?.teachers ?? []).map((t) => (
                  <tr key={t.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3">
                      <p className="font-bold text-slate-900">{t.fullName}</p>
                      <p className="text-[11px] font-semibold text-purple-700">{t.channelName}</p>
                    </td>
                    <td className="px-4 py-3">
                      <p className="inline-flex items-center gap-1 font-medium text-slate-800">
                        <Mail className="h-3 w-3 text-slate-400" /> {t.email}
                      </p>
                      <div className="mt-1 flex flex-wrap items-center gap-1.5">
                        {t.emailVerified && (
                          <span className="inline-flex items-center gap-0.5 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
                            <CheckCircle2 className="h-2.5 w-2.5" /> Email OTP Verified
                          </span>
                        )}
                        {t.phone && <span className="text-[11px] text-slate-500">{t.phone}</span>}
                      </div>
                      {t.aadhaarLast4 && (
                        <p className="mt-1 font-mono text-[10.5px] font-semibold text-indigo-800">
                          Aadhaar KYC: XXXX XXXX {t.aadhaarLast4}
                          {t.aadhaarName ? ` · ${t.aadhaarName}` : ''}
                        </p>
                      )}
                    </td>
                    <td className="px-4 py-3 max-w-[240px]">
                      <p className="font-semibold text-slate-800">{t.subject || 'General'}</p>
                      {t.bio && <p className="line-clamp-2 text-[11px] text-slate-500">{t.bio}</p>}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                          t.status === 'approved'
                            ? 'bg-emerald-100 text-emerald-800'
                            : t.status === 'rejected'
                            ? 'bg-rose-100 text-rose-700'
                            : 'bg-amber-100 text-amber-800'
                        }`}
                      >
                        {t.status}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      {t.status === 'pending_approval' ? (
                        <input
                          value={teacherNotes[t.id] ?? t.adminNote ?? ''}
                          onChange={(e) => setTeacherNotes((prev) => ({ ...prev, [t.id]: e.target.value }))}
                          placeholder="Optional note emailed to teacher"
                          className="w-44 rounded-lg border border-slate-200 px-2.5 py-1.5 text-[11px]"
                        />
                      ) : (
                        <span className="text-[11px] text-slate-500">{t.adminNote || '—'}</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex gap-1.5">
                        {t.status !== 'approved' && (
                          <button
                            type="button"
                            disabled={busyId === t.id}
                            onClick={() => void decideTeacher(t.id, 'approved')}
                            className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1.5 font-bold text-white hover:bg-emerald-700 disabled:opacity-50"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" /> Approve
                          </button>
                        )}
                        {t.status !== 'rejected' && (
                          <button
                            type="button"
                            disabled={busyId === t.id}
                            onClick={() => void decideTeacher(t.id, 'rejected')}
                            className="inline-flex items-center gap-1 rounded-lg bg-rose-600 px-2.5 py-1.5 font-bold text-white hover:bg-rose-700 disabled:opacity-50"
                          >
                            <XCircle className="h-3.5 w-3.5" /> Reject
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        )}

        {subTab === 'recharges' && (
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 text-[11px] uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">Teacher</th>
                <th className="px-4 py-3">Pack</th>
                <th className="px-4 py-3">Amount</th>
                <th className="px-4 py-3">UTR</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {(data?.recharges ?? []).length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-slate-400">
                    No MCQCast recharge orders yet.
                  </td>
                </tr>
              ) : (
                (data?.recharges ?? []).map((order) => (
                  <tr key={order.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3">
                      <p className="font-bold text-slate-900">{order.teacherName}</p>
                      <p className="text-[11px] text-slate-500">{order.teacherEmail || order.teacherId}</p>
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-semibold text-slate-800">{order.hours} hrs</p>
                      <p className="text-[11px] text-slate-500">{order.seconds.toLocaleString('en-IN')} sec</p>
                    </td>
                    <td className="px-4 py-3 font-bold text-slate-900">{formatInr(order.amountPaise)}</td>
                    <td className="px-4 py-3 font-mono text-[11px] text-slate-700">{order.utrNumber || '—'}</td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                          order.status === 'approved'
                            ? 'bg-emerald-100 text-emerald-800'
                            : order.status === 'rejected'
                            ? 'bg-rose-100 text-rose-700'
                            : 'bg-amber-100 text-amber-800'
                        }`}
                      >
                        {order.status}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right">
                      {order.status === 'pending_verification' ? (
                        <div className="inline-flex gap-1.5">
                          <button
                            type="button"
                            disabled={busyId === order.id}
                            onClick={() => void decideRecharge(order.id, 'approved')}
                            className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1.5 font-bold text-white hover:bg-emerald-700 disabled:opacity-50"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" /> Approve
                          </button>
                          <button
                            type="button"
                            disabled={busyId === order.id}
                            onClick={() => void decideRecharge(order.id, 'rejected')}
                            className="inline-flex items-center gap-1 rounded-lg bg-rose-600 px-2.5 py-1.5 font-bold text-white hover:bg-rose-700 disabled:opacity-50"
                          >
                            <XCircle className="h-3.5 w-3.5" /> Reject
                          </button>
                        </div>
                      ) : (
                        <span className="text-[11px] text-slate-400">Finalized</span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        )}

        {subTab === 'storage' && (
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 text-[11px] uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">Teacher</th>
                <th className="px-4 py-3">Storage Pack</th>
                <th className="px-4 py-3">Amount</th>
                <th className="px-4 py-3">UTR</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {(data?.storageOrders ?? []).length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-slate-400">
                    No Cloud Video Storage orders yet.
                  </td>
                </tr>
              ) : (
                (data?.storageOrders ?? []).map((order) => (
                  <tr key={order.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3">
                      <p className="font-bold text-slate-900">{order.teacherName}</p>
                      <p className="text-[11px] text-slate-500">{order.teacherEmail || order.teacherId}</p>
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-semibold text-indigo-700">{order.gb} GB Cloud</p>
                      <p className="text-[11px] text-slate-500">{order.packCode}</p>
                    </td>
                    <td className="px-4 py-3 font-bold text-slate-900">{formatInr(order.amountPaise)}</td>
                    <td className="px-4 py-3 font-mono text-[11px] text-slate-700">{order.utrNumber || '—'}</td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                          order.status === 'approved'
                            ? 'bg-emerald-100 text-emerald-800'
                            : order.status === 'rejected'
                            ? 'bg-rose-100 text-rose-700'
                            : 'bg-amber-100 text-amber-800'
                        }`}
                      >
                        {order.status}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right">
                      {order.status === 'pending_verification' ? (
                        <div className="inline-flex gap-1.5">
                          <button
                            type="button"
                            disabled={busyId === order.id}
                            onClick={() => void decideStorage(order.id, 'approved')}
                            className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1.5 font-bold text-white hover:bg-emerald-700 disabled:opacity-50"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" /> Approve & Unlock
                          </button>
                          <button
                            type="button"
                            disabled={busyId === order.id}
                            onClick={() => void decideStorage(order.id, 'rejected')}
                            className="inline-flex items-center gap-1 rounded-lg bg-rose-600 px-2.5 py-1.5 font-bold text-white hover:bg-rose-700 disabled:opacity-50"
                          >
                            <XCircle className="h-3.5 w-3.5" /> Reject
                          </button>
                        </div>
                      ) : (
                        <span className="text-[11px] text-slate-400">Finalized</span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        )}

        {subTab === 'payouts' && (
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 text-[11px] uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">Teacher</th>
                <th className="px-4 py-3">Amount</th>
                <th className="px-4 py-3">Destination</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {(data?.payouts ?? []).length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-slate-400">
                    No teacher payout requests yet.
                  </td>
                </tr>
              ) : (
                (data?.payouts ?? []).map((p) => (
                  <tr key={p.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3">
                      <p className="font-bold text-slate-900">{p.teacherName}</p>
                      <p className="text-[11px] text-slate-500">{p.teacherEmail || p.teacherId}</p>
                    </td>
                    <td className="px-4 py-3 font-extrabold text-emerald-700">
                      <span className="inline-flex items-center gap-0.5">
                        <IndianRupee className="h-3 w-3" />
                        {(p.amountPaise / 100).toLocaleString('en-IN')}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-[11px] text-slate-700">
                      <div className="flex flex-wrap items-center gap-1.5">
                        {p.payoutMethod === 'upi' ? (
                          <span className="font-mono font-bold text-slate-900">UPI: {p.upiId}</span>
                        ) : (
                          <span>
                            {p.bankAccountHolder} · {p.bankAccountNumber} ({p.bankIfsc})
                          </span>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            const txt = p.payoutMethod === 'upi' ? (p.upiId ?? '') : `${p.bankAccountHolder} | ${p.bankAccountNumber} | ${p.bankIfsc}`;
                            void navigator.clipboard?.writeText(txt);
                            setNotice(`Copied payout details for ${p.teacherName}`);
                          }}
                          className="inline-flex items-center gap-0.5 rounded border border-slate-200 bg-white px-1.5 py-0.5 text-[10px] font-bold text-slate-600 hover:bg-slate-100 cursor-pointer"
                        >
                          <Copy className="h-3 w-3" /> Copy
                        </button>
                        {p.payoutMethod === 'upi' && p.upiId && (p.status === 'pending' || p.status === 'approved') && (
                          <button
                            type="button"
                            onClick={() => setQrPayoutId((cur) => (cur === p.id ? null : p.id))}
                            className="inline-flex items-center gap-1 rounded bg-purple-100 px-2 py-0.5 text-[10px] font-black text-purple-800 hover:bg-purple-200 cursor-pointer"
                          >
                            <QrCode className="h-3 w-3" /> {qrPayoutId === p.id ? 'Hide QR' : 'Scan & Pay QR'}
                          </button>
                        )}
                      </div>
                      {qrPayoutId === p.id && p.payoutMethod === 'upi' && p.upiId && (
                        <div className="mt-2.5 flex items-center gap-3 rounded-xl border border-purple-200 bg-purple-50/70 p-3">
                          <div
                            className="h-28 w-28 shrink-0 overflow-hidden rounded-lg border border-slate-200 bg-white p-1.5 [&_svg]:h-full [&_svg]:w-full"
                            dangerouslySetInnerHTML={{
                              __html: generateQrSvgMarkup(
                                buildUpiUri({
                                  upiId: p.upiId,
                                  payeeName: p.teacherName || 'MCQCast Teacher',
                                  amountPaise: p.amountPaise,
                                  note: `MCQCast Payout ${p.id.slice(0, 8)}`,
                                }),
                              ),
                            }}
                          />
                          <div className="space-y-1 text-[11px]">
                            <p className="font-black text-slate-900">Pay ₹{(p.amountPaise / 100).toLocaleString('en-IN')} to {p.teacherName}</p>
                            <p className="font-mono text-purple-800">{p.upiId}</p>
                            <p className="text-slate-600">Scan from PhonePe / GPay / Paytm, then click <strong>Mark Paid</strong>.</p>
                          </div>
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                          p.status === 'paid'
                            ? 'bg-emerald-100 text-emerald-800'
                            : p.status === 'approved'
                            ? 'bg-sky-100 text-sky-800'
                            : p.status === 'rejected'
                            ? 'bg-rose-100 text-rose-700'
                            : 'bg-amber-100 text-amber-800'
                        }`}
                      >
                        {p.status}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right">
                      {p.status === 'pending' || p.status === 'approved' ? (
                        <div className="inline-flex gap-1.5">
                          {p.status === 'pending' && (
                            <button
                              type="button"
                              disabled={busyId === p.id}
                              onClick={() => void decidePayout(p.id, 'approved')}
                              className="rounded-lg bg-sky-600 px-2.5 py-1.5 font-bold text-white hover:bg-sky-700 disabled:opacity-50 cursor-pointer"
                            >
                              Approve
                            </button>
                          )}
                          <button
                            type="button"
                            disabled={busyId === p.id}
                            onClick={() => void decidePayout(p.id, 'paid')}
                            className="rounded-lg bg-emerald-600 px-2.5 py-1.5 font-bold text-white hover:bg-emerald-700 disabled:opacity-50 cursor-pointer"
                          >
                            Mark Paid
                          </button>
                          <button
                            type="button"
                            disabled={busyId === p.id}
                            onClick={() => void decidePayout(p.id, 'rejected')}
                            className="rounded-lg bg-rose-600 px-2.5 py-1.5 font-bold text-white hover:bg-rose-700 disabled:opacity-50 cursor-pointer"
                          >
                            Reject
                          </button>
                        </div>
                      ) : (
                        <span className="text-[11px] text-slate-400">Finalized</span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        )}

        {subTab === 'student-passes' && (
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 text-[11px] uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">Student</th>
                <th className="px-4 py-3">Pass Plan</th>
                <th className="px-4 py-3">Amount</th>
                <th className="px-4 py-3">UTR</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {(data?.studentPassOrders ?? []).length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-slate-400">
                    No student ₹200/month pass orders yet.
                  </td>
                </tr>
              ) : (
                (data?.studentPassOrders ?? []).map((order) => (
                  <tr key={order.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3">
                      <p className="font-bold text-slate-900">{order.studentName}</p>
                      <p className="text-[11px] text-slate-500">{order.studentEmail}</p>
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-semibold text-teal-700">{order.days} days</p>
                      <p className="text-[11px] text-slate-500">Student Test Pass</p>
                    </td>
                    <td className="px-4 py-3 font-bold text-slate-900">{formatInr(order.amountPaise)}</td>
                    <td className="px-4 py-3 font-mono text-[11px] text-slate-700">{order.utrNumber || '—'}</td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                          order.status === 'approved'
                            ? 'bg-emerald-100 text-emerald-800'
                            : order.status === 'rejected'
                            ? 'bg-rose-100 text-rose-700'
                            : 'bg-amber-100 text-amber-800'
                        }`}
                      >
                        {order.status}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right">
                      {order.status === 'pending_verification' ? (
                        <div className="inline-flex gap-1.5">
                          <button
                            type="button"
                            disabled={busyId === order.id}
                            onClick={() => void decideStudentPass(order.id, 'approved')}
                            className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1.5 font-bold text-white hover:bg-emerald-700 disabled:opacity-50"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" /> Approve &amp; Activate
                          </button>
                          <button
                            type="button"
                            disabled={busyId === order.id}
                            onClick={() => void decideStudentPass(order.id, 'rejected')}
                            className="inline-flex items-center gap-1 rounded-lg bg-rose-600 px-2.5 py-1.5 font-bold text-white hover:bg-rose-700 disabled:opacity-50"
                          >
                            <XCircle className="h-3.5 w-3.5" /> Reject
                          </button>
                        </div>
                      ) : (
                        <span className="text-[11px] text-slate-400">Finalized</span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
};
