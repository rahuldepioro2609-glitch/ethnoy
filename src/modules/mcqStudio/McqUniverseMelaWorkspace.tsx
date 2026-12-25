import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Building2,
  CheckCircle2,
  Copy,
  CreditCard,
  Download,
  ExternalLink,
  FileText,
  Folder,
  IndianRupee,
  Loader2,
  QrCode,
  RefreshCw,
  Search,
  ShoppingBag,
  Sparkles,
  Store,
  Wallet,
  X,
} from 'lucide-react';
import { apiRequest } from '../../api';
import { buildUpiUri } from '../../utils/subscription';
import { generateQrSvgMarkup } from '../../utils/qrCode';
import type { McqMartFolderItem, McqQuestionBankFolder, McqBankQuestionItem, McqWallet } from './types';

export interface UniverseMelaItem {
  sourceType: 'folder' | 'test';
  id: string;
  title: string;
  description: string;
  subject: string;
  examLevel: string;
  b2bPricePaise: number;
  testCount: number;
  questionCount: number;
  sampleTests: Array<{
    id: string;
    name: string;
    subject: string;
    examLevel: string;
    questionCount: number;
  }>;
  academyName: string;
  academyLogoUrl: string;
  channelHandle: string;
  teacherName: string;
  isOwn: boolean;
  updatedAt: string | null;
}

interface McqUniverseMelaWorkspaceProps {
  myFolders: McqMartFolderItem[];
  walletBalancePaise: number;
  upiId?: string;
  upiPayeeName?: string;
  onOpenRecharge?: () => void;
  onImported: (result: {
    importedTests: McqQuestionBankFolder[];
    importedQuestions: McqBankQuestionItem[];
    folders: McqMartFolderItem[];
    wallet?: McqWallet;
    targetFolderId: string | null;
  }) => void;
  onOpenMyLibrary: () => void;
  notify: (kind: 'ok' | 'err', text: string) => void;
}

export const McqUniverseMelaWorkspace: React.FC<McqUniverseMelaWorkspaceProps> = ({
  myFolders,
  walletBalancePaise,
  upiId = '8816876007@jio',
  upiPayeeName = 'ELTNOY Technology',
  onOpenRecharge,
  onImported,
  onOpenMyLibrary,
  notify,
}) => {
  const [items, setItems] = useState<UniverseMelaItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<'all' | 'folder' | 'test'>('all');
  const [priceFilter, setPriceFilter] = useState<'all' | 'free' | 'paid'>('all');

  const [buyingItem, setBuyingItem] = useState<UniverseMelaItem | null>(null);
  const [selectedTargetFolderId, setSelectedTargetFolderId] = useState('');
  const [paymentMode, setPaymentMode] = useState<'wallet' | 'gateway'>('wallet');
  const [purchasing, setPurchasing] = useState(false);

  const buyingUpiUri = useMemo(() => {
    if (!buyingItem || buyingItem.b2bPricePaise <= 0) return '';
    return buildUpiUri({
      upiId,
      payeeName: upiPayeeName,
      amountPaise: Math.max(100, Math.round(buyingItem.b2bPricePaise)),
      note: `ELTNOY B2B ${buyingItem.title}`.slice(0, 48),
    });
  }, [buyingItem, upiId, upiPayeeName]);

  const buyingQrSvg = useMemo(() => {
    if (!buyingUpiUri) return '';
    return generateQrSvgMarkup(buyingUpiUri, 152);
  }, [buyingUpiUri]);

  const copyUpiSafely = async (value: string) => {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(value);
        notify('ok', `UPI ID copied: ${value}`);
        return;
      }
      const ta = document.createElement('textarea');
      ta.value = value;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
      notify('ok', `UPI ID copied: ${value}`);
    } catch {
      notify('err', `Could not copy automatically. UPI ID: ${value}`);
    }
  };

  useEffect(() => {
    if (!buyingItem) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !purchasing) setBuyingItem(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [buyingItem, purchasing]);

  const loadMela = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiRequest<{ items: UniverseMelaItem[] }>('/api/mcq-studio/universe-mela');
      setItems(res.items ?? []);
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Could not load MCQ Universe Mela.');
    } finally {
      setLoading(false);
    }
  }, [notify]);

  useEffect(() => {
    void loadMela();
  }, [loadMela]);

  const folderPaths = useMemo(() => {
    const byId = new Map(myFolders.map((f) => [f.id, f]));
    return myFolders.map((mf) => {
      const parts = [mf.name];
      let cur = mf.parentFolderId;
      const seen = new Set<string>([mf.id]);
      while (cur && !seen.has(cur)) {
        seen.add(cur);
        const parent = byId.get(cur);
        if (!parent) break;
        parts.unshift(parent.name);
        cur = parent.parentFolderId;
      }
      return { id: mf.id, label: parts.join(' / ') };
    });
  }, [myFolders]);

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((item) => {
      if (typeFilter !== 'all' && item.sourceType !== typeFilter) return false;
      if (priceFilter === 'free' && item.b2bPricePaise > 0) return false;
      if (priceFilter === 'paid' && item.b2bPricePaise <= 0) return false;
      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        item.academyName.toLowerCase().includes(q) ||
        item.subject.toLowerCase().includes(q) ||
        item.examLevel.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q)
      );
    });
  }, [items, search, typeFilter, priceFilter]);

  const handleConfirmPurchase = async () => {
    if (!buyingItem) return;
    setPurchasing(true);
    try {
      const res = await apiRequest<{
        importedTestCount: number;
        importedQuestionCount: number;
        importedTests: McqQuestionBankFolder[];
        importedQuestions: McqBankQuestionItem[];
        folders: McqMartFolderItem[];
        wallet?: McqWallet;
      }>('/api/mcq-studio/universe-mela/purchase-import', {
        method: 'POST',
        body: JSON.stringify({
          sourceType: buyingItem.sourceType,
          sourceId: buyingItem.id,
          targetFolderId: selectedTargetFolderId || null,
        }),
      });
      onImported({
        importedTests: res.importedTests ?? [],
        importedQuestions: res.importedQuestions ?? [],
        folders: res.folders ?? myFolders,
        wallet: res.wallet,
        targetFolderId: selectedTargetFolderId || null,
      });
      const destLabel = selectedTargetFolderId
        ? folderPaths.find((f) => f.id === selectedTargetFolderId)?.label || 'selected folder'
        : 'Test List';
      notify(
        'ok',
        `Imported ${res.importedTestCount} test(s) (${res.importedQuestionCount} MCQs) into ${destLabel}!`,
      );
      setBuyingItem(null);
      setSelectedTargetFolderId('');
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Purchase & import failed.');
    } finally {
      setPurchasing(false);
    }
  };

  const walletInr = Math.round(walletBalancePaise) / 100;

  return (
    <div className="mx-auto max-w-7xl space-y-5">
      {/* Hero Banner */}
      <div className="overflow-hidden rounded-3xl border border-[#D8C7FF] bg-gradient-to-r from-[#0B1942] via-[#2E1065] to-[#1D5CE5] p-6 text-white shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="max-w-2xl">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-400 px-3 py-1 text-[10px] font-black uppercase tracking-wider text-[#0B1942]">
              <Store className="h-3.5 w-3.5" /> B2B Creator Exchange
            </span>
            <h1 className="mt-2.5 text-2xl font-black tracking-tight sm:text-3xl">
              MCQ <span className="text-amber-300">Universe Mela</span>
            </h1>
            <p className="mt-1 text-xs font-medium text-blue-100/90 leading-relaxed">
              Explore verified B2B MCQ Packs, Course Batches &amp; PYQ sets shared by educators across MCQCast. Purchase &amp; import any test directly into your own Course Folder in 1 click.
            </p>
          </div>
          <div className="flex flex-col items-end gap-2">
            <div className="rounded-2xl border border-white/20 bg-white/10 px-4 py-2.5 text-right backdrop-blur-xs">
              <p className="text-[10px] font-bold uppercase tracking-wider text-blue-100">
                MCQ Wallet Balance
              </p>
              <p className="text-lg font-black text-amber-300">₹{walletInr.toFixed(0)}</p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onOpenMyLibrary}
                className="inline-flex items-center gap-1 rounded-xl bg-white/15 px-3 py-1.5 text-[11px] font-extrabold text-white hover:bg-white/25 cursor-pointer"
              >
                <Folder className="h-3.5 w-3.5" /> My Course Library
              </button>
              <button
                type="button"
                disabled={loading}
                onClick={() => void loadMela()}
                className="inline-flex items-center gap-1 rounded-xl bg-white px-3 py-1.5 text-[11px] font-black text-[#0B1942] hover:bg-blue-50 cursor-pointer"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} /> Refresh
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Filters Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-3.5 shadow-xs">
        <div className="relative min-w-[240px] flex-1 max-w-md">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by exam, subject, creator academy, or pack name..."
            className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-xs font-semibold focus:border-[#7C3AED] focus:bg-white focus:outline-none"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-xl border border-slate-200 bg-slate-100 p-0.5 text-[11px] font-bold">
            {(
              [
                { id: 'all', label: 'All B2B' },
                { id: 'folder', label: 'Course Folders' },
                { id: 'test', label: 'Single Tests / PYQ' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setTypeFilter(opt.id)}
                className={`rounded-lg px-2.5 py-1 cursor-pointer ${
                  typeFilter === opt.id ? 'bg-white text-[#0B1942] shadow-xs' : 'text-slate-600'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <div className="inline-flex rounded-xl border border-slate-200 bg-slate-100 p-0.5 text-[11px] font-bold">
            {(
              [
                { id: 'all', label: 'Any Price' },
                { id: 'free', label: 'Free B2B' },
                { id: 'paid', label: 'Paid B2B' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setPriceFilter(opt.id)}
                className={`rounded-lg px-2.5 py-1 cursor-pointer ${
                  priceFilter === opt.id ? 'bg-white text-[#0B1942] shadow-xs' : 'text-slate-600'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Marketplace Cards */}
      {loading ? (
        <div className="flex min-h-[240px] items-center justify-center rounded-3xl border border-slate-200 bg-white">
          <div className="flex items-center gap-2 text-xs font-bold text-slate-500">
            <Loader2 className="h-5 w-5 animate-spin text-[#7C3AED]" /> Loading MCQ Universe Mela...
          </div>
        </div>
      ) : filteredItems.length === 0 ? (
        <div className="flex min-h-[260px] flex-col items-center justify-center rounded-3xl border-2 border-dashed border-[#D8C7FF] bg-[#FAF8FF] p-8 text-center">
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[#EDE6FF] text-[#6D28D9]">
            <ShoppingBag className="h-7 w-7" />
          </div>
          <h2 className="mt-3 text-base font-black text-[#0B1942]">
            No B2B MCQ Material Found
          </h2>
          <p className="mt-1 max-w-md text-xs font-medium text-slate-500">
            Creators who enable <strong>Sell B2B</strong> on their Live MCQ Mart folders or tests appear here automatically so other academies can purchase &amp; import them.
          </p>
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {filteredItems.map((item) => {
            const priceInr = Math.round(item.b2bPricePaise) / 100;
            return (
              <div
                key={`${item.sourceType}-${item.id}`}
                className="group flex flex-col justify-between overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-xs transition hover:-translate-y-0.5 hover:border-[#C4B5FD] hover:shadow-md"
              >
                <div>
                  {/* Top Accent Strip */}
                  <div
                    className={`h-1.5 w-full ${
                      item.sourceType === 'folder'
                        ? 'bg-gradient-to-r from-[#7C3AED] to-[#1D5CE5]'
                        : 'bg-gradient-to-r from-emerald-500 to-teal-500'
                    }`}
                  />
                  <div className="p-4 space-y-3">
                    {/* Creator Identity + Type Badge */}
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <div className="flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-slate-200 bg-[#F5F0FF] text-[11px] font-black text-[#6D28D9]">
                          {item.academyLogoUrl ? (
                            <img
                              src={item.academyLogoUrl}
                              alt={item.academyName}
                              className="h-full w-full object-cover"
                            />
                          ) : (
                            item.academyName.slice(0, 2).toUpperCase()
                          )}
                        </div>
                        <div className="min-w-0">
                          <p className="truncate text-[11px] font-black text-[#0B1942]">
                            {item.academyName}
                          </p>
                          <p className="truncate text-[10px] font-semibold text-slate-500">
                            by {item.teacherName}
                          </p>
                        </div>
                      </div>
                      <span
                        className={`shrink-0 rounded-full px-2.5 py-0.5 text-[10px] font-black ${
                          item.sourceType === 'folder'
                            ? 'bg-purple-100 text-purple-800'
                            : 'bg-emerald-100 text-emerald-800'
                        }`}
                      >
                        {item.sourceType === 'folder' ? 'B2B Folder Pack' : 'B2B Test'}
                      </span>
                    </div>

                    {/* Title & Description */}
                    <div>
                      <h3 className="line-clamp-2 text-sm font-black text-[#0B1942]">
                        {item.title}
                      </h3>
                      {item.description && (
                        <p className="mt-1 line-clamp-2 text-[11px] font-medium text-slate-500">
                          {item.description}
                        </p>
                      )}
                    </div>

                    {/* Meta Pills */}
                    <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-bold">
                      <span className="rounded-full bg-blue-50 px-2.5 py-0.5 text-[#1D5CE5]">
                        {item.examLevel}
                      </span>
                      <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-slate-700">
                        {item.testCount} Test{item.testCount === 1 ? '' : 's'} · {item.questionCount} MCQs
                      </span>
                    </div>

                    {/* Sample Included Tests */}
                    {item.sampleTests.length > 0 && (
                      <div className="rounded-2xl border border-slate-100 bg-slate-50/80 p-2.5 space-y-1">
                        <p className="text-[10px] font-black uppercase tracking-wider text-slate-400">
                          Included Preview
                        </p>
                        {item.sampleTests.slice(0, 3).map((st) => (
                          <div
                            key={st.id}
                            className="flex items-center justify-between gap-2 text-[11px] font-semibold text-slate-700"
                          >
                            <span className="inline-flex min-w-0 items-center gap-1.5">
                              <FileText className="h-3 w-3 shrink-0 text-[#7C3AED]" />
                              <span className="truncate">{st.name}</span>
                            </span>
                            <span className="shrink-0 text-[10px] font-bold text-slate-500">
                              {st.questionCount} Qs
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                {/* Footer Price + Action */}
                <div className="flex items-center justify-between gap-2 border-t border-slate-100 bg-slate-50/50 px-4 py-3">
                  <div>
                    <p className="text-[10px] font-bold uppercase text-slate-400">B2B License</p>
                    <p className="inline-flex items-center text-base font-black text-[#0B1942]">
                      {priceInr > 0 ? (
                        <>
                          <IndianRupee className="h-3.5 w-3.5" />
                          {priceInr}
                        </>
                      ) : (
                        <span className="text-emerald-600">FREE B2B</span>
                      )}
                    </p>
                  </div>

                  {item.isOwn ? (
                    <span className="inline-flex items-center gap-1 rounded-xl bg-slate-200/80 px-3 py-2 text-[11px] font-black text-slate-600">
                      <CheckCircle2 className="h-3.5 w-3.5" /> Your Listing
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setBuyingItem(item);
                        setSelectedTargetFolderId('');
                        setPaymentMode(item.b2bPricePaise > 0 && walletBalancePaise < item.b2bPricePaise ? 'gateway' : 'wallet');
                      }}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-[#7C3AED] px-4 py-2 text-xs font-black text-white shadow-xs hover:bg-[#6D28D9] cursor-pointer"
                    >
                      <Download className="h-3.5 w-3.5" />
                      {priceInr > 0 ? 'Buy & Import' : 'Import Free'}
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* ================= PURCHASE & IMPORT TO FOLDER MODAL ================= */}
      {buyingItem && (
        <div
          onClick={(e) => { if (e.target === e.currentTarget && !purchasing) setBuyingItem(null); }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 p-4 backdrop-blur-xs"
        >
          <div className="w-full max-w-md rounded-3xl border border-[#D8C7FF] bg-white p-5 shadow-2xl space-y-4">
            <div className="flex items-start justify-between gap-2">
              <div>
                <span className="inline-flex items-center gap-1 rounded-full bg-purple-100 px-2.5 py-0.5 text-[10px] font-black text-purple-800">
                  <Building2 className="h-3 w-3" /> B2B Import
                </span>
                <h3 className="mt-1.5 text-base font-black text-[#0B1942]">
                  {buyingItem.title}
                </h3>
                <p className="text-[11px] font-semibold text-slate-500">
                  by {buyingItem.academyName} · {buyingItem.testCount} Test(s) · {buyingItem.questionCount} MCQs
                </p>
              </div>
              <button
                type="button"
                onClick={() => setBuyingItem(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3.5 flex items-center justify-between">
              <div>
                <p className="text-[11px] font-bold text-slate-500">B2B Import Price</p>
                <p className="text-lg font-black text-[#0B1942]">
                  {buyingItem.b2bPricePaise > 0
                    ? `₹${Math.round(buyingItem.b2bPricePaise) / 100}`
                    : 'FREE'}
                </p>
              </div>
              <div className="text-right">
                <p className="text-[11px] font-bold text-slate-500">Your Wallet</p>
                <p
                  className={`text-sm font-black ${
                    walletBalancePaise >= buyingItem.b2bPricePaise
                      ? 'text-emerald-700'
                      : 'text-rose-600'
                  }`}
                >
                  ₹{walletInr.toFixed(0)}
                </p>
              </div>
            </div>

            {buyingItem.b2bPricePaise > 0 && (
              <div className="space-y-3">
                <div className="grid grid-cols-2 gap-2 rounded-2xl bg-slate-100 p-1">
                  <button
                    type="button"
                    onClick={() => setPaymentMode('wallet')}
                    className={`inline-flex items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-extrabold transition cursor-pointer ${
                      paymentMode === 'wallet'
                        ? 'bg-white text-[#0B1942] shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <Wallet className="h-3.5 w-3.5 text-emerald-600" />
                    MCQ Wallet
                  </button>
                  <button
                    type="button"
                    onClick={() => setPaymentMode('gateway')}
                    className={`inline-flex items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-extrabold transition cursor-pointer ${
                      paymentMode === 'gateway'
                        ? 'bg-white text-[#0B1942] shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <CreditCard className="h-3.5 w-3.5 text-[#1D5CE5]" />
                    ELTNOY Gateway
                  </button>
                </div>

                {paymentMode === 'gateway' && (
                  <div className="rounded-2xl border border-[#C7D7FE] bg-[#F8FAFF] p-3.5 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-xs font-black text-[#0B1942]">
                        <QrCode className="h-4 w-4 text-[#1D5CE5]" />
                        ELTNOY UPI Payment Gateway
                      </span>
                      <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-black text-emerald-800">
                        0% Gateway Fee
                      </span>
                    </div>

                    <div className="flex flex-col sm:flex-row items-center gap-3.5">
                      {buyingQrSvg && (
                        <div
                          className="shrink-0 rounded-xl border border-slate-200 bg-white p-2 shadow-xs"
                          dangerouslySetInnerHTML={{ __html: buyingQrSvg }}
                        />
                      )}
                      <div className="flex-1 space-y-2 text-center sm:text-left">
                        <p className="text-[11px] font-bold text-slate-600">
                          Scan &amp; pay{' '}
                          <span className="font-black text-[#0B1942]">
                            ₹{Math.round(buyingItem.b2bPricePaise / 100)}
                          </span>{' '}
                          via PhonePe, GPay, Paytm, or any UPI app to credit your ELTNOY Wallet.
                        </p>
                        <div className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5">
                          <span className="truncate font-mono text-[11px] font-bold text-[#0B1942]">
                            {upiId}
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              void copyUpiSafely(upiId);
                            }}
                            className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-slate-100 px-2 py-1 text-[10px] font-extrabold text-slate-700 hover:bg-slate-200 cursor-pointer"
                          >
                            <Copy className="h-3 w-3" /> Copy
                          </button>
                        </div>
                        {onOpenRecharge && (
                          <button
                            type="button"
                            onClick={() => {
                              setBuyingItem(null);
                              onOpenRecharge();
                            }}
                            className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-[#1D5CE5] px-3 py-2 text-[11px] font-black text-white shadow-xs hover:bg-[#174BC0] cursor-pointer"
                          >
                            Open Payment Gateway &amp; Submit UTR
                            <ExternalLink className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}

            <div className="space-y-1.5">
              <label className="block text-xs font-extrabold text-[#0B1942]">
                Import Directly into Your Folder (Optional)
              </label>
              <select
                value={selectedTargetFolderId}
                onChange={(e) => setSelectedTargetFolderId(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-xs font-bold text-[#0B1942] focus:border-[#7C3AED] focus:outline-none"
              >
                <option value="">Save in My Test List only</option>
                {folderPaths.map((fp) => (
                  <option key={fp.id} value={fp.id}>
                    {fp.label}
                  </option>
                ))}
              </select>
              <p className="text-[10.5px] font-medium text-slate-500">
                Imported tests are cloned into your account so you can edit questions, rename, or publish to your own students.
              </p>
            </div>

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setBuyingItem(null)}
                className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-bold text-slate-600 hover:bg-slate-50 cursor-pointer"
              >
                Cancel
              </button>
              {paymentMode === 'gateway' && buyingItem.b2bPricePaise > 0 && walletBalancePaise < buyingItem.b2bPricePaise ? (
                onOpenRecharge && (
                  <button
                    type="button"
                    onClick={() => {
                      setBuyingItem(null);
                      onOpenRecharge();
                    }}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#1D5CE5] px-5 py-2 text-xs font-black text-white shadow-xs hover:bg-[#174BC0] cursor-pointer"
                  >
                    <CreditCard className="h-3.5 w-3.5" />
                    Complete Payment &amp; Recharge
                  </button>
                )
              ) : (
                <button
                  type="button"
                  disabled={purchasing || walletBalancePaise < buyingItem.b2bPricePaise}
                  onClick={() => void handleConfirmPurchase()}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#7C3AED] px-5 py-2 text-xs font-black text-white shadow-xs hover:bg-[#6D28D9] disabled:opacity-50 cursor-pointer"
                >
                  {purchasing ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin" /> Importing...
                    </>
                  ) : (
                    <>
                      <Sparkles className="h-3.5 w-3.5" />
                      {buyingItem.b2bPricePaise > 0 ? 'Confirm Buy & Import' : 'Import Now'}
                    </>
                  )}
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
