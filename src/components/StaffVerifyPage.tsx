import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  BadgeCheck,
  Briefcase,
  Building2,
  Calendar,
  Loader2,
  Mail,
  Phone,
  Printer,
  Search,
  ShieldAlert,
  ShieldCheck,
  User,
} from 'lucide-react';

interface VerifiedStaffRecord {
  staffId: string;
  displayName: string;
  status: string;
  verified: boolean;
  departmentName: string;
  designation: string;
  roles: string[];
  contactEmail: string;
  contactPhone: string;
  joiningDate: string;
  photoDataUrl: string;
  issuedAt: string;
  organization: string;
}

interface StaffVerifyPageProps {
  onBackHome: () => void;
}

export const StaffVerifyPage: React.FC<StaffVerifyPageProps> = ({ onBackHome }) => {
  const [staffIdInput, setStaffIdInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [record, setRecord] = useState<VerifiedStaffRecord | null>(null);

  const verifyStaffId = async (rawId: string) => {
    const cleaned = rawId.trim().toUpperCase();
    if (!cleaned) {
      setError('Please enter an ELTNOY Staff ID to verify.');
      return;
    }
    setLoading(true);
    setError('');
    setRecord(null);
    try {
      const res = await fetch(`/api/public/staff-verify/${encodeURIComponent(cleaned)}`);
      const data = (await res.json().catch(() => ({}))) as { staff?: VerifiedStaffRecord; error?: string };
      if (!res.ok || !data.staff) {
        throw new Error(data.error || `No ELTNOY Staff ID record found for "${cleaned}".`);
      }
      setRecord(data.staff);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to verify Staff ID right now.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const idFromQuery = params.get('id') || params.get('staffId') || '';
    if (idFromQuery.trim()) {
      setStaffIdInput(idFromQuery.trim().toUpperCase());
      void verifyStaffId(idFromQuery);
    }
  }, []);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void verifyStaffId(staffIdInput);
  };

  const formatDate = (value: string) => {
    if (!value) return '—';
    const d = new Date(value);
    if (Number.isNaN(d.getTime())) return value;
    return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 via-purple-50/40 to-indigo-50/50 text-slate-900">
      {/* Top Bar */}
      <header className="border-b border-slate-200/80 bg-white/90 backdrop-blur-md print:hidden">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-3.5 sm:px-6">
          <div className="flex items-center gap-3">
            <img src="/assets/eltnoy-logo.png" alt="ELTNOY Technology" className="h-9 w-auto object-contain" />
            <div>
              <p className="text-sm font-black tracking-tight text-[#1E1442]">ELTNOY Technology Pvt. Ltd.</p>
              <p className="text-[11px] font-semibold text-slate-500">Official Staff ID Online Verification</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onBackHome}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Back to Home
          </button>
        </div>
      </header>

      <main className="mx-auto max-w-3xl px-4 py-10 sm:px-6 space-y-6">
        {/* Search Box */}
        <section className="rounded-3xl border border-purple-200/70 bg-white p-6 sm:p-8 shadow-sm print:hidden">
          <div className="flex items-center gap-3">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-purple-100 text-purple-700">
              <ShieldCheck className="h-6 w-6" />
            </div>
            <div>
              <h1 className="text-xl sm:text-2xl font-black text-[#1E1442]">Verify ELTNOY Staff ID</h1>
              <p className="text-xs sm:text-sm text-slate-600">
                Enter an official Staff ID or scan the QR code on an ELTNOY Staff ID Card to verify active employment status.
              </p>
            </div>
          </div>

          <form onSubmit={handleSubmit} className="mt-5 flex flex-col sm:flex-row gap-3">
            <input
              type="text"
              value={staffIdInput}
              onChange={(e) => setStaffIdInput(e.target.value)}
              placeholder="Enter Staff ID (e.g. ELT-STF-001)"
              className="flex-1 rounded-xl border border-slate-300 px-4 py-3 text-sm font-mono font-bold uppercase tracking-wider text-slate-900 focus:border-purple-600 focus:outline-none focus:ring-2 focus:ring-purple-200"
            />
            <button
              type="submit"
              disabled={loading}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#4C1D95] to-[#7C3AED] px-6 py-3 text-sm font-extrabold text-white shadow-sm hover:opacity-95 disabled:opacity-60"
            >
              {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />}
              {loading ? 'Verifying...' : 'Verify Staff ID'}
            </button>
          </form>

          {error && (
            <div className="mt-4 flex items-center gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs sm:text-sm font-semibold text-rose-700">
              <ShieldAlert className="h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}
        </section>

        {/* Verified Record Card */}
        {record && (
          <section className="overflow-hidden rounded-3xl border-2 border-purple-200 bg-white shadow-md">
            <div
              className={`px-6 py-5 text-white flex flex-wrap items-center justify-between gap-3 ${
                record.verified
                  ? 'bg-gradient-to-r from-[#1E1442] via-[#4C1D95] to-[#6D28D9]'
                  : 'bg-gradient-to-r from-slate-700 to-rose-800'
              }`}
            >
              <div className="flex items-center gap-3">
                {record.verified ? (
                  <BadgeCheck className="h-8 w-8 text-emerald-300 shrink-0" />
                ) : (
                  <ShieldAlert className="h-8 w-8 text-rose-200 shrink-0" />
                )}
                <div>
                  <p className="text-[11px] font-extrabold uppercase tracking-widest text-purple-200">
                    {record.organization}
                  </p>
                  <h2 className="text-lg sm:text-xl font-black">
                    {record.verified ? 'Verified Active Staff Member' : 'Staff Account Inactive / Deactivated'}
                  </h2>
                </div>
              </div>
              <span
                className={`rounded-full px-3.5 py-1 text-xs font-extrabold uppercase tracking-wider ${
                  record.verified ? 'bg-emerald-400/20 text-emerald-100 border border-emerald-300/40' : 'bg-rose-400/20 text-rose-100 border border-rose-300/40'
                }`}
              >
                {record.status}
              </span>
            </div>

            <div className="p-6 sm:p-8 space-y-6">
              <div className="flex flex-col sm:flex-row items-center sm:items-start gap-6">
                <div className="h-28 w-24 shrink-0 overflow-hidden rounded-2xl border-2 border-purple-200 bg-slate-100 flex items-center justify-center">
                  {record.photoDataUrl ? (
                    <img src={record.photoDataUrl} alt={record.displayName} className="h-full w-full object-cover" />
                  ) : (
                    <User className="h-10 w-10 text-slate-400" />
                  )}
                </div>

                <div className="flex-1 text-center sm:text-left space-y-1.5">
                  <h3 className="text-2xl font-black text-[#1E1442]">{record.displayName}</h3>
                  <p className="text-sm font-bold text-purple-700">
                    {record.designation || 'Platform Staff Official'}
                  </p>
                  <div className="inline-flex items-center gap-2 rounded-lg bg-purple-50 border border-purple-200 px-3 py-1 text-xs font-mono font-black text-purple-900">
                    STAFF ID: {record.staffId}
                  </div>
                </div>
              </div>

              <div className="grid sm:grid-cols-2 gap-4 border-t border-slate-100 pt-5 text-sm">
                <div className="flex items-start gap-3 rounded-xl bg-slate-50 p-3.5">
                  <Building2 className="h-4 w-4 text-purple-600 mt-0.5 shrink-0" />
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Department</p>
                    <p className="font-bold text-slate-900">{record.departmentName}</p>
                  </div>
                </div>

                <div className="flex items-start gap-3 rounded-xl bg-slate-50 p-3.5">
                  <Briefcase className="h-4 w-4 text-purple-600 mt-0.5 shrink-0" />
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Assigned Roles</p>
                    <p className="font-bold text-slate-900">
                      {record.roles.length > 0 ? record.roles.join(', ') : 'Platform Operations'}
                    </p>
                  </div>
                </div>

                <div className="flex items-start gap-3 rounded-xl bg-slate-50 p-3.5">
                  <Calendar className="h-4 w-4 text-purple-600 mt-0.5 shrink-0" />
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Joining / Issue Date</p>
                    <p className="font-bold text-slate-900">
                      {record.joiningDate ? formatDate(record.joiningDate) : formatDate(record.issuedAt)}
                    </p>
                  </div>
                </div>

                {record.contactEmail && (
                  <div className="flex items-start gap-3 rounded-xl bg-slate-50 p-3.5">
                    <Mail className="h-4 w-4 text-purple-600 mt-0.5 shrink-0" />
                    <div>
                      <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Official Email</p>
                      <p className="font-bold text-slate-900 break-all">{record.contactEmail}</p>
                    </div>
                  </div>
                )}

                {record.contactPhone && (
                  <div className="flex items-start gap-3 rounded-xl bg-slate-50 p-3.5">
                    <Phone className="h-4 w-4 text-purple-600 mt-0.5 shrink-0" />
                    <div>
                      <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Official Contact</p>
                      <p className="font-bold text-slate-900">{record.contactPhone}</p>
                    </div>
                  </div>
                )}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4 print:hidden">
                <p className="text-xs text-slate-500">
                  Verified directly from ELTNOY Technology Pvt. Ltd. live staff registry.
                </p>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-purple-200 bg-purple-50 px-4 py-2 text-xs font-extrabold text-purple-800 hover:bg-purple-100"
                >
                  <Printer className="h-3.5 w-3.5" /> Print Verification Record
                </button>
              </div>
            </div>
          </section>
        )}
      </main>
    </div>
  );
};
