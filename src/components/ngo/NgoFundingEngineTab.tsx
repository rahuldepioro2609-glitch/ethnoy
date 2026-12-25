import React, { useCallback, useEffect, useState } from 'react';
import {
  Building2,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  FileText,
  IndianRupee,
  Plus,
  QrCode,
  RefreshCw,
  Share2,
  ShieldCheck,
  Sparkles,
  Trash2,
  Users,
} from 'lucide-react';
import { apiRequest } from '../../api';
import { generateQrSvgMarkup } from '../../utils/qrCode';
import {
  IMPACT_LEDGER_CATEGORIES,
  buildPeerFundraiserShareUrl,
  buildPublicImpactLedgerUrl,
  formatRupeesFromPaise,
  type ImpactLedgerCategory,
  type ImpactLedgerEntry,
  type NgoFundingEngineState,
  type NgoFundingLiveMetrics,
  type PeerFundraiser,
  type PeerFundraiserStatus,
} from '../../utils/ngoFundingEngine';

type SubTab = 'ledger' | 'csr-pdf' | 'p2p';

interface FundingEngineResponse {
  state: NgoFundingEngineState;
  metrics: NgoFundingLiveMetrics;
  publicLedgerUrl: string;
}

function triggerBase64Download(base64: string, fileName: string, mimeType: string) {
  const bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
  const blob = new Blob([bytes], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export const NgoFundingEngineTab: React.FC = () => {
  const [subTab, setSubTab] = useState<SubTab>('ledger');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [state, setState] = useState<NgoFundingEngineState | null>(null);
  const [metrics, setMetrics] = useState<NgoFundingLiveMetrics | null>(null);
  const [publicLedgerUrl, setPublicLedgerUrl] = useState('');

  // Proof-of-Impact Ledger state
  const [ledgerSaving, setLedgerSaving] = useState(false);
  const [expandedQrId, setExpandedQrId] = useState<string | null>(null);
  const [ledgerForm, setLedgerForm] = useState({
    title: '',
    category: 'education' as ImpactLedgerCategory,
    amountInr: '',
    beneficiariesCount: '',
    location: '',
    spentDate: new Date().toISOString().slice(0, 10),
    voucherRef: '',
    proofNotes: '',
    isPublished: true,
  });

  // 1-Click CSR Pitch PDF state
  const [csrGenerating, setCsrGenerating] = useState(false);
  const [csrForm, setCsrForm] = useState({
    targetCompany: '',
    csrFocusArea: 'Education & Scholarships',
    proposedAskInr: '500000',
    projectTimeline: '12 Months',
    customExecutiveNote: '',
    csr1Number: '',
    darpanId: '',
    has80G: false,
    has12A: false,
    contactPerson: '',
    contactPhone: '',
    saveDefaults: true,
  });

  // Peer-to-Peer "My Cause" state
  const [p2pSaving, setP2pSaving] = useState(false);
  const [p2pContributionInputs, setP2pContributionInputs] = useState<Record<string, string>>({});
  const [p2pForm, setP2pForm] = useState({
    championName: '',
    championRole: 'Community Champion',
    title: '',
    linkedCause: 'Education & Scholarships',
    goalInr: '25000',
    story: '',
  });

  const loadEngine = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiRequest<FundingEngineResponse>('/api/ngo/admin/funding-engine');
      setState(res.state);
      setMetrics(res.metrics);
      setPublicLedgerUrl(res.publicLedgerUrl || '');
      setCsrForm((prev) => ({
        ...prev,
        csr1Number: prev.csr1Number || res.state.csrDefaults.csr1Number || '',
        darpanId: prev.darpanId || res.state.csrDefaults.darpanId || '',
        has80G: res.state.csrDefaults.has80G,
        has12A: res.state.csrDefaults.has12A,
        contactPerson: prev.contactPerson || res.state.csrDefaults.contactPerson || '',
        contactPhone: prev.contactPhone || res.state.csrDefaults.contactPhone || '',
      }));
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not load NGO Funding Engine.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadEngine();
  }, [loadEngine]);

  const handleCreateLedger = async (e: React.FormEvent) => {
    e.preventDefault();
    setLedgerSaving(true);
    setError(null);
    setNotice(null);
    try {
      const res = await apiRequest<{ entry: ImpactLedgerEntry; state: NgoFundingEngineState; metrics: NgoFundingLiveMetrics }>(
        '/api/ngo/admin/funding-engine/ledger',
        {
          method: 'POST',
          body: JSON.stringify({
            title: ledgerForm.title.trim(),
            category: ledgerForm.category,
            amountInr: Number(ledgerForm.amountInr),
            beneficiariesCount: Number(ledgerForm.beneficiariesCount) || 0,
            location: ledgerForm.location.trim(),
            spentDate: ledgerForm.spentDate,
            voucherRef: ledgerForm.voucherRef.trim(),
            proofNotes: ledgerForm.proofNotes.trim(),
            isPublished: ledgerForm.isPublished,
          }),
        },
      );
      setState(res.state);
      setMetrics(res.metrics);
      setExpandedQrId(res.entry.id);
      setLedgerForm({
        title: '',
        category: 'education',
        amountInr: '',
        beneficiariesCount: '',
        location: '',
        spentDate: new Date().toISOString().slice(0, 10),
        voucherRef: '',
        proofNotes: '',
        isPublished: true,
      });
      setNotice(`Proof-of-Impact milestone logged (${res.entry.proofCode}). Scannable QR is ready below.`);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not log impact milestone.');
    } finally {
      setLedgerSaving(false);
    }
  };

  const handlePatchLedger = async (entryId: string, patch: { isPublished?: boolean; remove?: boolean }) => {
    setError(null);
    setNotice(null);
    try {
      const res = await apiRequest<{ state: NgoFundingEngineState; metrics: NgoFundingLiveMetrics }>(
        `/api/ngo/admin/funding-engine/ledger/${encodeURIComponent(entryId)}`,
        {
          method: 'PATCH',
          body: JSON.stringify(patch),
        },
      );
      setState(res.state);
      setMetrics(res.metrics);
      setNotice(patch.remove ? 'Impact entry removed.' : 'Impact visibility updated.');
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not update impact entry.');
    }
  };

  const handleGenerateCsrPdf = async (e: React.FormEvent) => {
    e.preventDefault();
    setCsrGenerating(true);
    setError(null);
    setNotice(null);
    try {
      const res = await apiRequest<{
        fileName: string;
        mimeType: string;
        sizeBytes: number;
        base64: string;
        state: NgoFundingEngineState;
        metrics: NgoFundingLiveMetrics;
      }>('/api/ngo/admin/funding-engine/csr-pitch-pdf', {
        method: 'POST',
        body: JSON.stringify({
          targetCompany: csrForm.targetCompany.trim(),
          csrFocusArea: csrForm.csrFocusArea.trim(),
          proposedAskInr: Number(csrForm.proposedAskInr) || 500000,
          projectTimeline: csrForm.projectTimeline.trim() || '12 Months',
          customExecutiveNote: csrForm.customExecutiveNote.trim(),
          csr1Number: csrForm.csr1Number.trim(),
          darpanId: csrForm.darpanId.trim(),
          has80G: csrForm.has80G,
          has12A: csrForm.has12A,
          contactPerson: csrForm.contactPerson.trim(),
          contactPhone: csrForm.contactPhone.trim(),
          saveDefaults: csrForm.saveDefaults,
        }),
      });
      setState(res.state);
      setMetrics(res.metrics);
      triggerBase64Download(res.base64, res.fileName, res.mimeType);
      setNotice(`Board-Ready CSR Pitch PDF downloaded (${res.fileName}, ${Math.round(res.sizeBytes / 1024)} KB).`);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not generate CSR Pitch PDF.');
    } finally {
      setCsrGenerating(false);
    }
  };

  const handleCreateP2p = async (e: React.FormEvent) => {
    e.preventDefault();
    setP2pSaving(true);
    setError(null);
    setNotice(null);
    try {
      const res = await apiRequest<{ fundraiser: PeerFundraiser; state: NgoFundingEngineState; metrics: NgoFundingLiveMetrics }>(
        '/api/ngo/admin/funding-engine/peer-fundraisers',
        {
          method: 'POST',
          body: JSON.stringify({
            championName: p2pForm.championName.trim(),
            championRole: p2pForm.championRole.trim() || 'Community Champion',
            title: p2pForm.title.trim(),
            linkedCause: p2pForm.linkedCause.trim() || 'General NGO Impact Fund',
            goalInr: Number(p2pForm.goalInr) || 25000,
            story: p2pForm.story.trim(),
          }),
        },
      );
      setState(res.state);
      setMetrics(res.metrics);
      setP2pForm({
        championName: '',
        championRole: 'Community Champion',
        title: '',
        linkedCause: 'Education & Scholarships',
        goalInr: '25000',
        story: '',
      });
      setNotice(`Peer-to-Peer micro-fundraiser launched (${res.fundraiser.fundraiserCode}).`);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not create peer fundraiser.');
    } finally {
      setP2pSaving(false);
    }
  };

  const handlePatchP2p = async (
    fundraiserId: string,
    patch: { status?: PeerFundraiserStatus; addRaisedInr?: number; remove?: boolean },
  ) => {
    setError(null);
    setNotice(null);
    try {
      const res = await apiRequest<{ state: NgoFundingEngineState; metrics: NgoFundingLiveMetrics }>(
        `/api/ngo/admin/funding-engine/peer-fundraisers/${encodeURIComponent(fundraiserId)}`,
        {
          method: 'PATCH',
          body: JSON.stringify(patch),
        },
      );
      setState(res.state);
      setMetrics(res.metrics);
      if (patch.addRaisedInr) {
        setP2pContributionInputs((prev) => ({ ...prev, [fundraiserId]: '' }));
        setNotice(`Added ₹${patch.addRaisedInr.toLocaleString('en-IN')} contribution to peer fundraiser.`);
      } else if (patch.remove) {
        setNotice('Peer fundraiser removed.');
      } else if (patch.status) {
        setNotice(`Peer fundraiser marked as ${patch.status}.`);
      }
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not update peer fundraiser.');
    }
  };

  const copyText = (text: string, label: string) => {
    navigator.clipboard?.writeText(text).catch(() => undefined);
    setNotice(`${label} copied to clipboard.`);
  };

  const origin = typeof window !== 'undefined' ? window.location.origin : 'https://eltnoy.com';
  const slug = metrics?.slug || '';

  return (
    <div className="space-y-5">
      {/* Header Banner */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-indigo-200 bg-gradient-to-r from-[#0B2545] via-[#133C68] to-[#087A35] p-5 text-white shadow-sm">
        <div className="flex items-center gap-3">
          <span className="grid h-12 w-12 place-items-center rounded-xl bg-white/15">
            <QrCode className="h-6 w-6 text-amber-300" />
          </span>
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-emerald-200">
              Funding Accelerator &amp; Corporate CSR Readiness
            </p>
            <h3 className="text-lg font-black">NGO Funding Engine — Proof-of-Impact QR, CSR Pitch PDF &amp; Peer Fundraisers</h3>
            <p className="mt-0.5 text-xs text-slate-200">
              Give corporate CSR boards and retail donors instant QR-verified fund transparency, 1-click CSR grant dossiers, and supporter-led micro-campaigns.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => void loadEngine()}
          disabled={loading}
          className="inline-flex items-center gap-1.5 rounded-lg bg-white/15 px-3 py-1.5 text-xs font-bold text-white hover:bg-white/25 disabled:opacity-60"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} /> Refresh
        </button>
      </div>

      {notice && (
        <div role="status" className="flex items-center justify-between rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-bold text-emerald-900">
          <span className="flex items-center gap-2"><CheckCircle2 className="h-4 w-4 text-emerald-700" /> {notice}</span>
          <button type="button" onClick={() => setNotice(null)} className="underline">Dismiss</button>
        </div>
      )}
      {error && (
        <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-bold text-rose-800">
          {error}
        </div>
      )}

      {/* Live Metrics Strip */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs">
          <p className="text-[11px] font-bold uppercase tracking-wide text-slate-500">Verified Donations</p>
          <p className="mt-1.5 text-xl font-black text-[#087A35]">
            {formatRupeesFromPaise(metrics?.verifiedDonationsPaise ?? 0)}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-500">{metrics?.verifiedDonationsCount ?? 0} verified receipts</p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs">
          <p className="text-[11px] font-bold uppercase tracking-wide text-slate-500">Proof-of-Impact Utilized</p>
          <p className="mt-1.5 text-xl font-black text-[#0B2545]">
            {formatRupeesFromPaise(metrics?.utilizedFundsPaise ?? 0)}
          </p>
          <p className="mt-0.5 text-[11px] font-semibold text-emerald-700">
            {metrics?.utilizationPercent ?? 0}% utilization rate
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs">
          <p className="text-[11px] font-bold uppercase tracking-wide text-slate-500">Beneficiaries Documented</p>
          <p className="mt-1.5 text-xl font-black text-indigo-700">
            {(metrics?.totalBeneficiariesReached ?? 0).toLocaleString('en-IN')}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-500">
            {state?.ledgerEntries.filter((e) => e.isPublished).length ?? 0} public QR milestones
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs">
          <p className="text-[11px] font-bold uppercase tracking-wide text-slate-500">Peer-to-Peer Raised</p>
          <p className="mt-1.5 text-xl font-black text-purple-700">
            {formatRupeesFromPaise(metrics?.peerRaisedPaise ?? 0)}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-500">
            {metrics?.activePeerFundraisersCount ?? 0} active champions
          </p>
        </div>
      </div>

      {/* Sub-tab Switcher */}
      <div className="flex flex-wrap gap-2">
        {([
          { id: 'ledger', label: `1. Proof-of-Impact QR Ledger (${state?.ledgerEntries.length ?? 0})`, icon: QrCode },
          { id: 'csr-pdf', label: '2. 1-Click Auto CSR Pitch PDF', icon: FileText },
          { id: 'p2p', label: `3. Peer-to-Peer "My Cause" (${state?.peerFundraisers.length ?? 0})`, icon: Users },
        ] as const).map((tab) => {
          const Icon = tab.icon;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSubTab(tab.id)}
              className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-extrabold transition ${
                subTab === tab.id
                  ? 'bg-[#0B2545] text-white shadow-xs'
                  : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              <Icon className="h-4 w-4" /> {tab.label}
            </button>
          );
        })}
      </div>

      {/* TAB 1: PROOF-OF-IMPACT QR LEDGER */}
      {subTab === 'ledger' && (
        <div className="space-y-5">
          {publicLedgerUrl && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-emerald-200 bg-emerald-50/60 px-4 py-3 text-xs">
              <div className="flex items-center gap-2 text-emerald-900">
                <ShieldCheck className="h-4 w-4 shrink-0 text-[#087A35]" />
                <span>
                  <strong>Public Donor-Verifiable Ledger API:</strong>{' '}
                  <code className="rounded bg-white px-1.5 py-0.5 font-mono text-[11px] text-slate-700">{publicLedgerUrl}</code>
                </span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => copyText(publicLedgerUrl, 'Public ledger URL')}
                  className="inline-flex items-center gap-1 rounded-lg border border-emerald-300 bg-white px-2.5 py-1 text-[11px] font-bold text-[#087A35] hover:bg-emerald-100"
                >
                  <Copy className="h-3.5 w-3.5" /> Copy URL
                </button>
                <a
                  href={publicLedgerUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 rounded-lg bg-[#087A35] px-2.5 py-1 text-[11px] font-bold text-white hover:bg-[#06622A]"
                >
                  <ExternalLink className="h-3.5 w-3.5" /> Open JSON
                </a>
              </div>
            </div>
          )}

          <form onSubmit={(e) => void handleCreateLedger(e)} className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
            <div>
              <h4 className="flex items-center gap-2 text-base font-extrabold text-[#0B2545]">
                <Plus className="h-4 w-4 text-[#087A35]" /> Log Fund Utilization Milestone &amp; Generate Proof QR
              </h4>
              <p className="mt-0.5 text-xs text-slate-500">
                Every logged milestone receives a unique <code className="font-mono">IMP-...</code> code and scannable QR badge you can print on banners, reports, or WhatsApp receipts.
              </p>
            </div>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              <label className="text-xs font-bold text-slate-700 sm:col-span-2">
                Utilization Milestone Title *
                <input
                  required
                  minLength={3}
                  value={ledgerForm.title}
                  onChange={(e) => setLedgerForm((f) => ({ ...f, title: e.target.value }))}
                  placeholder="e.g., Distributed 120 School Kits in Indore District"
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-normal"
                />
              </label>
              <label className="text-xs font-bold text-slate-700">
                Category *
                <select
                  value={ledgerForm.category}
                  onChange={(e) => setLedgerForm((f) => ({ ...f, category: e.target.value as ImpactLedgerCategory }))}
                  className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-normal"
                >
                  {IMPACT_LEDGER_CATEGORIES.map((c) => (
                    <option key={c.value} value={c.value}>{c.label}</option>
                  ))}
                </select>
              </label>
              <label className="text-xs font-bold text-slate-700">
                Amount Utilized (₹) *
                <input
                  required
                  type="number"
                  min={1}
                  value={ledgerForm.amountInr}
                  onChange={(e) => setLedgerForm((f) => ({ ...f, amountInr: e.target.value }))}
                  placeholder="e.g., 45000"
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-normal"
                />
              </label>
              <label className="text-xs font-bold text-slate-700">
                Beneficiaries Reached
                <input
                  type="number"
                  min={0}
                  value={ledgerForm.beneficiariesCount}
                  onChange={(e) => setLedgerForm((f) => ({ ...f, beneficiariesCount: e.target.value }))}
                  placeholder="e.g., 120"
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-normal"
                />
              </label>
              <label className="text-xs font-bold text-slate-700">
                Date of Utilization *
                <input
                  required
                  type="date"
                  value={ledgerForm.spentDate}
                  onChange={(e) => setLedgerForm((f) => ({ ...f, spentDate: e.target.value }))}
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-normal"
                />
              </label>
              <label className="text-xs font-bold text-slate-700">
                Field Location
                <input
                  value={ledgerForm.location}
                  onChange={(e) => setLedgerForm((f) => ({ ...f, location: e.target.value }))}
                  placeholder="e.g., Dewas / Indore, MP"
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-normal"
                />
              </label>
              <label className="text-xs font-bold text-slate-700">
                Voucher / Bill Reference
                <input
                  value={ledgerForm.voucherRef}
                  onChange={(e) => setLedgerForm((f) => ({ ...f, voucherRef: e.target.value }))}
                  placeholder="e.g., VCH-2026-084"
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-normal"
                />
              </label>
              <label className="flex items-center gap-2 self-end rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-xs font-bold text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={ledgerForm.isPublished}
                  onChange={(e) => setLedgerForm((f) => ({ ...f, isPublished: e.target.checked }))}
                  className="h-4 w-4 accent-[#087A35]"
                />
                Publish on Public QR Ledger
              </label>
            </div>
            <label className="block text-xs font-bold text-slate-700">
              Verification / Field Proof Notes
              <textarea
                rows={2}
                value={ledgerForm.proofNotes}
                onChange={(e) => setLedgerForm((f) => ({ ...f, proofNotes: e.target.value }))}
                placeholder="e.g., Vendor invoice verified by Treasurer; signed beneficiary attendance sheet archived."
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-normal"
              />
            </label>
            <button
              type="submit"
              disabled={ledgerSaving}
              className="inline-flex items-center gap-2 rounded-xl bg-[#087A35] px-5 py-2.5 text-xs font-extrabold text-white hover:bg-[#06622A] disabled:opacity-60"
            >
              <QrCode className="h-4 w-4" /> {ledgerSaving ? 'Saving…' : 'Log Milestone & Generate Proof QR'}
            </button>
          </form>

          <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
            <h4 className="text-sm font-extrabold text-[#0B2545]">
              Logged Proof-of-Impact Milestones ({state?.ledgerEntries.length ?? 0})
            </h4>
            {!state || state.ledgerEntries.length === 0 ? (
              <p className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-6 text-center text-xs text-slate-500">
                No impact milestones logged yet. Add your first fund utilization record above to generate a live scannable Proof-of-Impact QR.
              </p>
            ) : (
              <div className="space-y-3">
                {state.ledgerEntries.map((entry) => {
                  const verifyUrl = slug
                    ? buildPublicImpactLedgerUrl(origin, slug, entry.proofCode)
                    : `${origin}/api/public/sites/ngo/impact-ledger?proof=${encodeURIComponent(entry.proofCode)}`;
                  const isQrOpen = expandedQrId === entry.id;
                  const qrSvg = isQrOpen ? generateQrSvgMarkup(verifyUrl, 3) : '';
                  return (
                    <article key={entry.id} className="rounded-xl border border-slate-200 bg-slate-50/50 p-4 space-y-3">
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="rounded bg-[#0B2545] px-2 py-0.5 font-mono text-[11px] font-bold text-white">
                              {entry.proofCode}
                            </span>
                            <span className={`rounded-full px-2.5 py-0.5 text-[10px] font-extrabold uppercase ${
                              entry.isPublished ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-200 text-slate-600'
                            }`}>
                              {entry.isPublished ? 'Public Verified' : 'Private Draft'}
                            </span>
                            <span className="text-[11px] font-bold text-slate-500">{entry.spentDate}</span>
                          </div>
                          <h5 className="text-sm font-extrabold text-[#0B2545]">{entry.title}</h5>
                          <p className="text-xs text-slate-600">
                            <strong className="text-[#087A35]">{formatRupeesFromPaise(entry.amountPaise)}</strong>
                            {' · '}{entry.beneficiariesCount.toLocaleString('en-IN')} beneficiaries
                            {entry.location ? ` · ${entry.location}` : ''}
                            {entry.voucherRef ? ` · Ref: ${entry.voucherRef}` : ''}
                          </p>
                          {entry.proofNotes && <p className="text-xs text-slate-500">{entry.proofNotes}</p>}
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() => setExpandedQrId(isQrOpen ? null : entry.id)}
                            className="inline-flex items-center gap-1 rounded-lg bg-[#0B2545] px-3 py-1.5 text-[11px] font-bold text-white hover:bg-[#133C68]"
                          >
                            <QrCode className="h-3.5 w-3.5" /> {isQrOpen ? 'Hide QR' : 'Show Proof QR'}
                          </button>
                          <button
                            type="button"
                            onClick={() => copyText(verifyUrl, `Proof link ${entry.proofCode}`)}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-[11px] font-bold text-slate-700 hover:bg-slate-50"
                          >
                            <Copy className="h-3.5 w-3.5" /> Link
                          </button>
                          <button
                            type="button"
                            onClick={() => void handlePatchLedger(entry.id, { isPublished: !entry.isPublished })}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-[11px] font-bold text-slate-700 hover:bg-slate-50"
                          >
                            {entry.isPublished ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                            {entry.isPublished ? 'Unpublish' : 'Publish'}
                          </button>
                          <button
                            type="button"
                            onClick={() => void handlePatchLedger(entry.id, { remove: true })}
                            aria-label={`Remove ${entry.proofCode}`}
                            className="rounded-lg border border-rose-200 bg-white p-1.5 text-rose-600 hover:bg-rose-50"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>

                      {isQrOpen && (
                        <div className="flex flex-wrap items-center gap-4 rounded-xl border border-emerald-200 bg-white p-4">
                          <div
                            className="h-36 w-36 shrink-0 rounded-lg border border-slate-200 bg-white p-2"
                            dangerouslySetInnerHTML={{ __html: qrSvg }}
                          />
                          <div className="min-w-0 flex-1 space-y-1.5 text-xs">
                            <p className="font-extrabold text-[#0B2545]">Scannable Donor Proof-of-Impact Badge</p>
                            <p className="text-slate-600">
                              Anyone scanning this QR code can verify <strong>{entry.proofCode}</strong> ({formatRupeesFromPaise(entry.amountPaise)} · {entry.beneficiariesCount} beneficiaries) directly on your live public ledger.
                            </p>
                            <p className="break-all font-mono text-[11px] text-slate-500">{verifyUrl}</p>
                          </div>
                        </div>
                      )}
                    </article>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: 1-CLICK AUTO CSR PITCH PDF */}
      {subTab === 'csr-pdf' && (
        <form onSubmit={(e) => void handleGenerateCsrPdf(e)} className="space-y-5 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div>
            <h4 className="flex items-center gap-2 text-base font-extrabold text-[#0B2545]">
              <Building2 className="h-5 w-5 text-[#087A35]" /> 1-Click Corporate CSR Pitch &amp; Utilization Dossier (PDF)
            </h4>
            <p className="mt-0.5 text-xs text-slate-600">
              Automatically pulls your live verified donations, Proof-of-Impact ledger entries, beneficiary counts, students, volunteers, and compliance badges into a ready-to-email Board PDF.
            </p>
          </div>

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <label className="text-xs font-bold text-slate-700 sm:col-span-2">
              Target Company / CSR Foundation Name *
              <input
                required
                minLength={2}
                value={csrForm.targetCompany}
                onChange={(e) => setCsrForm((f) => ({ ...f, targetCompany: e.target.value }))}
                placeholder="e.g., Infosys Foundation / HDFC Parivartan CSR"
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-normal"
              />
            </label>
            <label className="text-xs font-bold text-slate-700">
              Proposed CSR Grant Ask (₹) *
              <input
                required
                type="number"
                min={1000}
                step={1000}
                value={csrForm.proposedAskInr}
                onChange={(e) => setCsrForm((f) => ({ ...f, proposedAskInr: e.target.value }))}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-normal"
              />
            </label>
            <label className="text-xs font-bold text-slate-700 sm:col-span-2">
              Schedule VII CSR Focus Area
              <input
                value={csrForm.csrFocusArea}
                onChange={(e) => setCsrForm((f) => ({ ...f, csrFocusArea: e.target.value }))}
                placeholder="e.g., Promoting Education, Skill Development & Rural Healthcare"
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-normal"
              />
            </label>
            <label className="text-xs font-bold text-slate-700">
              Project Timeline
              <input
                value={csrForm.projectTimeline}
                onChange={(e) => setCsrForm((f) => ({ ...f, projectTimeline: e.target.value }))}
                placeholder="e.g., 12 Months (FY 2026-27)"
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-normal"
              />
            </label>
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-3">
            <p className="text-xs font-extrabold uppercase tracking-wide text-[#0B2545]">
              Statutory Compliance Credentials (Saved for Future Pitches)
            </p>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <label className="text-xs font-bold text-slate-700">
                MCA CSR-1 Number
                <input
                  value={csrForm.csr1Number}
                  onChange={(e) => setCsrForm((f) => ({ ...f, csr1Number: e.target.value }))}
                  placeholder="e.g., CSR00012345"
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-normal"
                />
              </label>
              <label className="text-xs font-bold text-slate-700">
                NITI Aayog Darpan ID
                <input
                  value={csrForm.darpanId}
                  onChange={(e) => setCsrForm((f) => ({ ...f, darpanId: e.target.value }))}
                  placeholder="e.g., MP/2023/0123456"
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-normal"
                />
              </label>
              <label className="text-xs font-bold text-slate-700">
                CSR Contact Person
                <input
                  value={csrForm.contactPerson}
                  onChange={(e) => setCsrForm((f) => ({ ...f, contactPerson: e.target.value }))}
                  placeholder="Director / Coordinator Name"
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-normal"
                />
              </label>
              <label className="text-xs font-bold text-slate-700">
                CSR Desk Phone
                <input
                  value={csrForm.contactPhone}
                  onChange={(e) => setCsrForm((f) => ({ ...f, contactPhone: e.target.value }))}
                  placeholder="10-digit mobile"
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-normal"
                />
              </label>
            </div>
            <div className="flex flex-wrap gap-4 pt-1">
              <label className="flex cursor-pointer items-center gap-2 text-xs font-bold text-slate-700">
                <input
                  type="checkbox"
                  checked={csrForm.has12A}
                  onChange={(e) => setCsrForm((f) => ({ ...f, has12A: e.target.checked }))}
                  className="h-4 w-4 accent-[#087A35]"
                />
                12A Registered
              </label>
              <label className="flex cursor-pointer items-center gap-2 text-xs font-bold text-slate-700">
                <input
                  type="checkbox"
                  checked={csrForm.has80G}
                  onChange={(e) => setCsrForm((f) => ({ ...f, has80G: e.target.checked }))}
                  className="h-4 w-4 accent-[#087A35]"
                />
                80G Tax-Exempt Certified
              </label>
              <label className="flex cursor-pointer items-center gap-2 text-xs font-bold text-slate-700">
                <input
                  type="checkbox"
                  checked={csrForm.saveDefaults}
                  onChange={(e) => setCsrForm((f) => ({ ...f, saveDefaults: e.target.checked }))}
                  className="h-4 w-4 accent-[#087A35]"
                />
                Remember compliance details
              </label>
            </div>
          </div>

          <label className="block text-xs font-bold text-slate-700">
            Custom Executive Pitch Note (Optional — leave blank for auto-written Schedule VII summary)
            <textarea
              rows={3}
              value={csrForm.customExecutiveNote}
              onChange={(e) => setCsrForm((f) => ({ ...f, customExecutiveNote: e.target.value }))}
              placeholder="Optional custom note addressing the company's CSR focus or district impact goals…"
              className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-normal"
            />
          </label>

          <button
            type="submit"
            disabled={csrGenerating}
            className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#0B2545] to-[#087A35] px-5 py-3 text-xs font-extrabold text-white shadow-sm hover:brightness-110 disabled:opacity-60"
          >
            <Download className="h-4 w-4" />
            {csrGenerating ? 'Compiling Board-Ready PDF…' : 'Generate & Download CSR Pitch PDF'}
          </button>
        </form>
      )}

      {/* TAB 3: PEER-TO-PEER "MY CAUSE" MICRO-FUNDRAISERS */}
      {subTab === 'p2p' && (
        <div className="space-y-5">
          <form onSubmit={(e) => void handleCreateP2p(e)} className="space-y-4 rounded-2xl border border-purple-200 bg-white p-5 shadow-xs">
            <div>
              <h4 className="flex items-center gap-2 text-base font-extrabold text-[#0B2545]">
                <Sparkles className="h-5 w-5 text-purple-700" /> Launch Peer-to-Peer &ldquo;My Cause&rdquo; Micro-Fundraiser
              </h4>
              <p className="mt-0.5 text-xs text-slate-600">
                Empower volunteers, staff, alumni, or birthday donors to raise funds in their own network with a dedicated <code className="font-mono">P2P-...</code> link that rolls directly into your NGO.
              </p>
            </div>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              <label className="text-xs font-bold text-slate-700">
                Champion / Supporter Name *
                <input
                  required
                  value={p2pForm.championName}
                  onChange={(e) => setP2pForm((f) => ({ ...f, championName: e.target.value }))}
                  placeholder="e.g., Ananya Verma"
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-normal"
                />
              </label>
              <label className="text-xs font-bold text-slate-700">
                Role / Relation
                <input
                  value={p2pForm.championRole}
                  onChange={(e) => setP2pForm((f) => ({ ...f, championRole: e.target.value }))}
                  placeholder="e.g., Youth Volunteer / Birthday Host"
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-normal"
                />
              </label>
              <label className="text-xs font-bold text-slate-700">
                Target Goal (₹) *
                <input
                  required
                  type="number"
                  min={100}
                  step={500}
                  value={p2pForm.goalInr}
                  onChange={(e) => setP2pForm((f) => ({ ...f, goalInr: e.target.value }))}
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-normal"
                />
              </label>
              <label className="text-xs font-bold text-slate-700 sm:col-span-2">
                Micro-Campaign Title *
                <input
                  required
                  minLength={4}
                  value={p2pForm.title}
                  onChange={(e) => setP2pForm((f) => ({ ...f, title: e.target.value }))}
                  placeholder="e.g., Ananya's Birthday Drive: 50 School Bags for Rural Kids"
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-normal"
                />
              </label>
              <label className="text-xs font-bold text-slate-700">
                Linked NGO Cause
                <input
                  value={p2pForm.linkedCause}
                  onChange={(e) => setP2pForm((f) => ({ ...f, linkedCause: e.target.value }))}
                  placeholder="e.g., Education & Scholarships"
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-normal"
                />
              </label>
            </div>
            <label className="block text-xs font-bold text-slate-700">
              Personal Appeal Story
              <textarea
                rows={2}
                value={p2pForm.story}
                onChange={(e) => setP2pForm((f) => ({ ...f, story: e.target.value }))}
                placeholder="Short appeal message supporters will see on WhatsApp and the NGO page…"
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-normal"
              />
            </label>
            <button
              type="submit"
              disabled={p2pSaving}
              className="inline-flex items-center gap-2 rounded-xl bg-purple-700 px-5 py-2.5 text-xs font-extrabold text-white hover:bg-purple-800 disabled:opacity-60"
            >
              <Plus className="h-4 w-4" /> {p2pSaving ? 'Launching…' : 'Launch Peer Micro-Fundraiser'}
            </button>
          </form>

          <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
            <h4 className="text-sm font-extrabold text-[#0B2545]">
              Active &amp; Past Peer Fundraisers ({state?.peerFundraisers.length ?? 0})
            </h4>
            {!state || state.peerFundraisers.length === 0 ? (
              <p className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-6 text-center text-xs text-slate-500">
                No peer-to-peer fundraisers yet. Create one above for your volunteers or supporters.
              </p>
            ) : (
              <div className="grid gap-4 md:grid-cols-2">
                {state.peerFundraisers.map((f) => {
                  const pct = Math.min(100, Math.round((f.raisedPaise / Math.max(1, f.goalPaise)) * 100));
                  const shareUrl = slug
                    ? buildPeerFundraiserShareUrl(origin, slug, f.fundraiserCode)
                    : `${origin}/?cause=${encodeURIComponent(f.fundraiserCode)}`;
                  const waText = encodeURIComponent(
                    `Support ${f.championName}'s fundraiser "${f.title}" for ${metrics?.ngoName || 'our NGO'} (${f.linkedCause}). Every contribution counts! ${shareUrl}`,
                  );
                  return (
                    <article key={f.id} className="space-y-3 rounded-2xl border border-slate-200 bg-slate-50/60 p-4">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="font-mono text-[10px] font-bold text-purple-700">
                            {f.fundraiserCode} · {f.championName} ({f.championRole})
                          </p>
                          <h5 className="text-sm font-extrabold text-[#0B2545]">{f.title}</h5>
                          <p className="text-[11px] text-slate-500">Cause: {f.linkedCause}</p>
                        </div>
                        <span className={`rounded-full px-2.5 py-0.5 text-[10px] font-black uppercase ${
                          f.status === 'active'
                            ? 'bg-emerald-100 text-emerald-800'
                            : f.status === 'completed'
                              ? 'bg-sky-100 text-sky-800'
                              : 'bg-amber-100 text-amber-800'
                        }`}>
                          {f.status}
                        </span>
                      </div>

                      {f.story && <p className="text-xs text-slate-600">{f.story}</p>}

                      <div>
                        <div className="flex items-center justify-between text-xs font-bold text-slate-700">
                          <span>{formatRupeesFromPaise(f.raisedPaise)} raised of {formatRupeesFromPaise(f.goalPaise)}</span>
                          <span>{pct}%</span>
                        </div>
                        <div className="mt-1 h-2 w-full overflow-hidden rounded-full bg-purple-100">
                          <div className="h-full rounded-full bg-gradient-to-r from-purple-700 to-emerald-600" style={{ width: `${pct}%` }} />
                        </div>
                        <p className="mt-1 text-[11px] font-semibold text-slate-500">{f.supportersCount} supporters</p>
                      </div>

                      {/* Quick log contribution */}
                      <div className="flex items-center gap-2">
                        <div className="relative flex-1">
                          <IndianRupee className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-slate-400" />
                          <input
                            type="number"
                            min={1}
                            placeholder="Log verified amount (₹)"
                            value={p2pContributionInputs[f.id] ?? ''}
                            onChange={(e) => setP2pContributionInputs((prev) => ({ ...prev, [f.id]: e.target.value }))}
                            className="w-full rounded-lg border border-slate-300 bg-white py-1.5 pl-7 pr-2 text-xs"
                          />
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            const amt = Number(p2pContributionInputs[f.id]);
                            if (amt > 0) void handlePatchP2p(f.id, { addRaisedInr: amt });
                          }}
                          className="rounded-lg bg-[#087A35] px-3 py-1.5 text-[11px] font-bold text-white hover:bg-[#06622A]"
                        >
                          + Credit
                        </button>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => copyText(shareUrl, `Fundraiser link ${f.fundraiserCode}`)}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-bold text-slate-700 hover:bg-slate-50"
                        >
                          <Copy className="h-3 w-3" /> Copy Link
                        </button>
                        <a
                          href={`https://wa.me/?text=${waText}`}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-emerald-700"
                        >
                          <Share2 className="h-3 w-3" /> WhatsApp
                        </a>
                        {f.status !== 'active' && (
                          <button
                            type="button"
                            onClick={() => void handlePatchP2p(f.id, { status: 'active' })}
                            className="rounded-lg bg-emerald-100 px-2.5 py-1 text-[11px] font-bold text-emerald-800"
                          >
                            Activate
                          </button>
                        )}
                        {f.status === 'active' && (
                          <button
                            type="button"
                            onClick={() => void handlePatchP2p(f.id, { status: 'paused' })}
                            className="rounded-lg bg-amber-100 px-2.5 py-1 text-[11px] font-bold text-amber-800"
                          >
                            Pause
                          </button>
                        )}
                        {f.status !== 'completed' && (
                          <button
                            type="button"
                            onClick={() => void handlePatchP2p(f.id, { status: 'completed' })}
                            className="rounded-lg bg-sky-100 px-2.5 py-1 text-[11px] font-bold text-sky-800"
                          >
                            Complete
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => void handlePatchP2p(f.id, { remove: true })}
                          aria-label={`Remove ${f.fundraiserCode}`}
                          className="ml-auto rounded-lg border border-rose-200 bg-white p-1 text-rose-600 hover:bg-rose-50"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
