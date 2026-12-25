import React, { useMemo, useState, useEffect } from 'react';
import {
  Cloud,
  Image as ImageIcon,
  Video,
  FileText,
  Upload,
  Share2,
  Copy,
  Check,
  Trash2,
  ShieldCheck,
  HardDrive,
  Sparkles,
  Lock,
  Globe,
  X,
} from 'lucide-react';

interface NgoCloudStorageSectionProps {
  instituteCode: string;
  instituteName: string;
}

type MediaBucket = 'images' | 'videos' | 'pdfs';
type BillingCycle = 'monthly' | 'quarterly' | 'half_yearly' | 'yearly';

interface StoredFileItem {
  id: string;
  name: string;
  bucket: MediaBucket;
  sizeMb: number;
  uploadedAt: string;
  sharedWithTeam: boolean;
  shareUrl: string;
}

interface StorageTier {
  id: string;
  name: string;
  totalGb: number;
  monthlyPrice: number;
  breakdown: string;
  popular?: boolean;
  tag: string;
}

interface BucketAddon {
  id: string;
  bucket: MediaBucket;
  title: string;
  baseQuotaMb: number;
  addonGb: number;
  monthlyPrice: number;
  description: string;
}

const BILLING_CYCLES: {
  id: BillingCycle;
  label: string;
  months: number;
  discountPct: number;
  badge: string;
}[] = [
  { id: 'monthly', label: 'Monthly', months: 1, discountPct: 0, badge: '2.4x Margin' },
  { id: 'quarterly', label: 'Quarterly (3M)', months: 3, discountPct: 5, badge: 'Save 5%' },
  { id: 'half_yearly', label: 'Half-Yearly (6M)', months: 6, discountPct: 10, badge: 'Save 10%' },
  { id: 'yearly', label: 'Yearly (12M)', months: 12, discountPct: 15, badge: 'Best Value · 2x+ Revenue' },
];

const STORAGE_TIERS: StorageTier[] = [
  {
    id: 'basic',
    name: 'Basic Starter',
    totalGb: 5,
    monthlyPrice: 99,
    breakdown: '500 MB Images · 2 GB Videos · 2 GB PDFs & Docs',
    tag: 'Starter Pack',
  },
  {
    id: 'standard',
    name: 'Standard Cloud',
    totalGb: 25,
    monthlyPrice: 199,
    breakdown: '5 GB Images · 12 GB Videos · 8 GB PDFs & Docs',
    popular: true,
    tag: 'Most Popular',
  },
  {
    id: 'professional',
    name: 'Professional Vault',
    totalGb: 100,
    monthlyPrice: 599,
    breakdown: '20 GB Images · 55 GB Videos · 25 GB PDFs & Docs',
    tag: 'Growing NGOs',
  },
  {
    id: 'enterprise',
    name: 'Enterprise Archive',
    totalGb: 500,
    monthlyPrice: 1999,
    breakdown: '100 GB Images · 280 GB Videos · 120 GB PDFs & Docs',
    tag: 'Multi-Branch',
  },
];

const BUCKET_ADDONS: BucketAddon[] = [
  {
    id: 'addon-images',
    bucket: 'images',
    title: 'Images Bucket',
    baseQuotaMb: 500,
    addonGb: 5,
    monthlyPrice: 79,
    description: 'Event photos, donor receipts, field visit galleries & ID scans.',
  },
  {
    id: 'addon-videos',
    bucket: 'videos',
    title: 'Videos Bucket',
    baseQuotaMb: 2048,
    addonGb: 10,
    monthlyPrice: 149,
    description: 'Blood camp reels, awareness videos, training recordings & testimonials.',
  },
  {
    id: 'addon-pdfs',
    bucket: 'pdfs',
    title: 'PDFs & Documents Bucket',
    baseQuotaMb: 2048,
    addonGb: 10,
    monthlyPrice: 99,
    description: '80G/12A certificates, CSR proposals, audit reports & volunteer forms.',
  },
];

function computeCyclePrice(monthlyPrice: number, cycle: BillingCycle): number {
  const cfg = BILLING_CYCLES.find((c) => c.id === cycle) || BILLING_CYCLES[0];
  const raw = monthlyPrice * cfg.months;
  return Math.round(raw * (1 - cfg.discountPct / 100));
}

function formatInr(amount: number): string {
  return `₹${Math.round(amount).toLocaleString('en-IN')}`;
}

export const NgoCloudStorageSection: React.FC<NgoCloudStorageSectionProps> = ({
  instituteCode,
  instituteName,
}) => {
  const filesKey = `eltnoy_ngo_cloud_files_${instituteCode || 'default'}`;
  const planKey = `eltnoy_ngo_cloud_plan_${instituteCode || 'default'}`;

  const [billingCycle, setBillingCycle] = useState<BillingCycle>('yearly');
  const [activeTierId, setActiveTierId] = useState<string>(() => {
    try {
      return localStorage.getItem(planKey) || 'basic';
    } catch {
      return 'basic';
    }
  });

  const [extraQuotasMb, setExtraQuotasMb] = useState<Record<MediaBucket, number>>({
    images: 0,
    videos: 0,
    pdfs: 0,
  });

  const [files, setFiles] = useState<StoredFileItem[]>(() => {
    try {
      const raw = localStorage.getItem(filesKey);
      if (raw) return JSON.parse(raw);
    } catch {
      // ignore
    }
    const origin = typeof window !== 'undefined' ? window.location.origin : '';
    const baseDomain = `${origin}/share/${instituteCode || 'ngo'}`;
    return [
      {
        id: 'cf-1',
        name: 'Health_Camp_Gwalior_Photos_Batch1.jpg',
        bucket: 'images',
        sizeMb: 42,
        uploadedAt: new Date().toISOString().slice(0, 10),
        sharedWithTeam: true,
        shareUrl: `${baseDomain}/img-camp-01`,
      },
      {
        id: 'cf-2',
        name: 'Annual_CSR_Impact_Documentary_HD.mp4',
        bucket: 'videos',
        sizeMb: 380,
        uploadedAt: new Date().toISOString().slice(0, 10),
        sharedWithTeam: true,
        shareUrl: `${baseDomain}/vid-csr-02`,
      },
      {
        id: 'cf-3',
        name: '12A_80G_Registration_and_Audit_FY26.pdf',
        bucket: 'pdfs',
        sizeMb: 18,
        uploadedAt: new Date().toISOString().slice(0, 10),
        sharedWithTeam: false,
        shareUrl: `${baseDomain}/pdf-audit-03`,
      },
    ];
  });

  const [selectedBucketTab, setSelectedBucketTab] = useState<MediaBucket | 'all'>('all');
  const [uploadBucket, setUploadBucket] = useState<MediaBucket>('images');
  const [uploadFileName, setUploadFileName] = useState<string>('');
  const [uploadSizeMb, setUploadSizeMb] = useState<string>('12');
  const [copiedId, setCopiedId] = useState<string>('');
  const [notice, setNotice] = useState<string>('');

  const [checkoutItem, setCheckoutItem] = useState<{
    title: string;
    price: number;
    cycleLabel: string;
    tierId?: string;
    addonBucket?: MediaBucket;
    addonGb?: number;
  } | null>(null);
  const [utrNumber, setUtrNumber] = useState<string>('');

  useEffect(() => {
    try {
      localStorage.setItem(filesKey, JSON.stringify(files));
    } catch {
      // ignore
    }
  }, [files, filesKey]);

  const tierMultiplier = useMemo(() => {
    switch (activeTierId) {
      case 'standard':
        return { images: 5120, videos: 12288, pdfs: 8192 };
      case 'professional':
        return { images: 20480, videos: 56320, pdfs: 25600 };
      case 'enterprise':
        return { images: 102400, videos: 286720, pdfs: 122880 };
      default:
        return { images: 500, videos: 2048, pdfs: 2048 };
    }
  }, [activeTierId]);

  const bucketUsage = useMemo(() => {
    const used: Record<MediaBucket, number> = { images: 0, videos: 0, pdfs: 0 };
    for (const f of files) {
      used[f.bucket] += f.sizeMb;
    }
    return {
      images: { used: used.images, limit: tierMultiplier.images + extraQuotasMb.images },
      videos: { used: used.videos, limit: tierMultiplier.videos + extraQuotasMb.videos },
      pdfs: { used: used.pdfs, limit: tierMultiplier.pdfs + extraQuotasMb.pdfs },
    };
  }, [files, tierMultiplier, extraQuotasMb]);

  const handleFileInput = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadFileName(file.name);
    const mb = Math.max(1, Math.round((file.size / (1024 * 1024)) * 10) / 10);
    setUploadSizeMb(String(mb));
    if (file.type.startsWith('image/')) setUploadBucket('images');
    else if (file.type.startsWith('video/')) setUploadBucket('videos');
    else setUploadBucket('pdfs');
  };

  const handleUploadFile = (e: React.FormEvent) => {
    e.preventDefault();
    const size = Number(uploadSizeMb);
    if (!uploadFileName.trim() || !Number.isFinite(size) || size <= 0) return;

    const bucketInfo = bucketUsage[uploadBucket];
    if (bucketInfo.used + size > bucketInfo.limit) {
      setNotice(`Storage limit reached for ${uploadBucket.toUpperCase()} bucket! Please upgrade your Cloud Storage plan below.`);
      return;
    }

    const token = Math.random().toString(36).slice(2, 8);
    const origin = typeof window !== 'undefined' ? window.location.origin : '';
    const item: StoredFileItem = {
      id: `cf-${Date.now()}`,
      name: uploadFileName.trim(),
      bucket: uploadBucket,
      sizeMb: size,
      uploadedAt: new Date().toISOString().slice(0, 10),
      sharedWithTeam: true,
      shareUrl: `${origin}/share/${instituteCode || 'ngo'}/${uploadBucket}-${token}`,
    };
    setFiles((prev) => [item, ...prev]);
    setUploadFileName('');
    setNotice(`"${item.name}" stored in ${uploadBucket.toUpperCase()} vault with team share link ready.`);
    setTimeout(() => setNotice(''), 3500);
  };

  const handleCopyShareLink = (item: StoredFileItem) => {
    if (navigator.clipboard) {
      navigator.clipboard.writeText(item.shareUrl).catch(() => {});
    }
    setCopiedId(item.id);
    setTimeout(() => setCopiedId(''), 2000);
  };

  const handleToggleShare = (id: string) => {
    setFiles((prev) =>
      prev.map((f) => (f.id === id ? { ...f, sharedWithTeam: !f.sharedWithTeam } : f))
    );
  };

  const handleDeleteFile = (id: string) => {
    setFiles((prev) => prev.filter((f) => f.id !== id));
  };

  const handleConfirmUpgrade = (e: React.FormEvent) => {
    e.preventDefault();
    if (!checkoutItem || utrNumber.trim().length < 6) return;
    if (checkoutItem.tierId) {
      setActiveTierId(checkoutItem.tierId);
      try {
        localStorage.setItem(planKey, checkoutItem.tierId);
      } catch {
        // ignore
      }
    }
    if (checkoutItem.addonBucket && checkoutItem.addonGb) {
      const b = checkoutItem.addonBucket;
      const addMb = checkoutItem.addonGb * 1024;
      setExtraQuotasMb((prev) => ({ ...prev, [b]: prev[b] + addMb }));
    }
    void fetch('/api/ngo/admin/revenue-orders', {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        module: 'cloud_storage',
        itemTitle: checkoutItem.title,
        billingCycle: checkoutItem.cycleLabel,
        amountInr: Math.round(checkoutItem.price),
        utrNumber: utrNumber.trim(),
        instituteCode,
        instituteName,
        metadata: {
          tierId: checkoutItem.tierId ?? null,
          addonBucket: checkoutItem.addonBucket ?? null,
          addonGb: checkoutItem.addonGb ?? null,
        },
      }),
    }).catch(() => {});
    setNotice(
      `Cloud Storage upgraded (${checkoutItem.title} · ${checkoutItem.cycleLabel})! UTR ${utrNumber.trim()} logged for ELTNOY verification.`
    );
    setCheckoutItem(null);
    setUtrNumber('');
  };

  const visibleFiles =
    selectedBucketTab === 'all'
      ? files
      : files.filter((f) => f.bucket === selectedBucketTab);

  const activeTier = STORAGE_TIERS.find((t) => t.id === activeTierId) || STORAGE_TIERS[0];
  const cycleInfo = BILLING_CYCLES.find((c) => c.id === billingCycle) || BILLING_CYCLES[0];

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="rounded-3xl bg-gradient-to-r from-sky-700 via-indigo-700 to-violet-700 p-6 text-white shadow-lg">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-2 rounded-full bg-white/15 px-3 py-1 text-xs font-semibold uppercase tracking-wider">
              <Cloud className="h-3.5 w-3.5" />
              ELTNOY NGO Cloud Storage &amp; Team Share Vault
            </div>
            <h2 className="mt-2 text-2xl font-bold tracking-tight">
              {instituteName || 'NGO Organisation'} — Cloud Storage Packages
            </h2>
            <p className="mt-1 text-sm text-sky-100">
              Dedicated vaults for Images (500 MB+), Videos (2 GB+) &amp; PDFs (2 GB+) with instant team sharing links &amp; flexible Monthly to Yearly plans.
            </p>
          </div>
          <div className="rounded-2xl bg-white/15 px-4 py-3 text-right backdrop-blur-sm">
            <p className="text-[11px] uppercase tracking-wider text-sky-100">Active Plan</p>
            <p className="text-lg font-extrabold">{activeTier.name}</p>
            <p className="text-xs text-sky-100">{activeTier.totalGb} GB Total Vault</p>
          </div>
        </div>
      </div>

      {notice && (
        <div className="flex items-center justify-between rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-medium text-emerald-800">
          <span>{notice}</span>
          <button type="button" onClick={() => setNotice('')}>
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* 3 Separate Media Buckets (Images 500MB, Videos 2GB, PDFs 2GB) */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        {BUCKET_ADDONS.map((addon) => {
          const stat = bucketUsage[addon.bucket];
          const pct = Math.min(100, Math.round((stat.used / Math.max(1, stat.limit)) * 100));
          const Icon =
            addon.bucket === 'images'
              ? ImageIcon
              : addon.bucket === 'videos'
                ? Video
                : FileText;
          const colorCls =
            addon.bucket === 'images'
              ? 'text-indigo-600 bg-indigo-50 border-indigo-200'
              : addon.bucket === 'videos'
                ? 'text-rose-600 bg-rose-50 border-rose-200'
                : 'text-amber-600 bg-amber-50 border-amber-200';
          const barCls =
            addon.bucket === 'images'
              ? 'bg-indigo-600'
              : addon.bucket === 'videos'
                ? 'bg-rose-600'
                : 'bg-amber-500';
          const cyclePrice = computeCyclePrice(addon.monthlyPrice, billingCycle);

          return (
            <div key={addon.id} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between">
                  <span className={`inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1 text-xs font-bold ${colorCls}`}>
                    <Icon className="h-4 w-4" />
                    {addon.title}
                  </span>
                  <span className="text-xs font-bold text-slate-500">
                    {stat.limit >= 1024 ? `${(stat.limit / 1024).toFixed(1)} GB` : `${stat.limit} MB`}
                  </span>
                </div>
                <p className="mt-2 text-xs text-slate-600">{addon.description}</p>
                <div className="mt-4">
                  <div className="flex justify-between text-[11px] font-semibold text-slate-600 mb-1">
                    <span>Used: {stat.used} MB</span>
                    <span>{pct}%</span>
                  </div>
                  <div className="h-2 w-full rounded-full bg-slate-100 overflow-hidden">
                    <div className={`h-full rounded-full ${barCls}`} style={{ width: `${pct}%` }} />
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={() =>
                  setCheckoutItem({
                    title: `+${addon.addonGb} GB ${addon.title} Add-On`,
                    price: cyclePrice,
                    cycleLabel: cycleInfo.label,
                    addonBucket: addon.bucket,
                    addonGb: addon.addonGb,
                  })
                }
                className="mt-4 w-full rounded-xl border border-slate-200 bg-slate-50 py-2 text-xs font-bold text-slate-800 hover:border-indigo-400 hover:bg-indigo-50 hover:text-indigo-700 transition"
              >
                Add +{addon.addonGb} GB ({formatInr(cyclePrice)} / {cycleInfo.label})
              </button>
            </div>
          );
        })}
      </div>

      {/* Billing Cycle Selector + 4 Upgradeable Storage Packages */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
          <div>
            <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <HardDrive className="h-5 w-5 text-indigo-600" />
              Upgrade Total Cloud Storage Package (2x+ Revenue Margin)
            </h3>
            <p className="text-xs text-slate-500">
              Choose Monthly, Quarterly, Half-Yearly, or Yearly billing. Includes automatic daily backup &amp; team link sharing.
            </p>
          </div>
          <div className="flex flex-wrap gap-1.5 rounded-2xl bg-slate-100 p-1">
            {BILLING_CYCLES.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => setBillingCycle(c.id)}
                className={`rounded-xl px-3 py-1.5 text-xs font-bold transition ${
                  billingCycle === c.id
                    ? 'bg-indigo-600 text-white shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {c.label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {STORAGE_TIERS.map((tier) => {
            const totalPayable = computeCyclePrice(tier.monthlyPrice, billingCycle);
            const isCurrent = tier.id === activeTierId;
            return (
              <div
                key={tier.id}
                className={`relative rounded-2xl border p-5 flex flex-col justify-between transition ${
                  tier.popular
                    ? 'border-indigo-500 bg-indigo-50/40 shadow-md'
                    : 'border-slate-200 bg-white'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="rounded-full bg-indigo-100 px-2.5 py-0.5 text-[10px] font-bold uppercase text-indigo-700">
                      {tier.tag}
                    </span>
                    {isCurrent && (
                      <span className="text-[11px] font-bold text-emerald-600">Active</span>
                    )}
                  </div>
                  <h4 className="mt-3 text-base font-bold text-slate-900">{tier.name}</h4>
                  <p className="text-xs font-semibold text-indigo-600">{tier.totalGb} GB Cloud Storage</p>
                  <p className="mt-3 text-2xl font-extrabold text-slate-900">
                    {formatInr(totalPayable)}
                  </p>
                  <p className="text-[11px] text-slate-500">
                    per {cycleInfo.label} (base ₹{tier.monthlyPrice}/mo)
                  </p>
                  <p className="mt-3 text-xs text-slate-600">{tier.breakdown}</p>
                </div>

                <button
                  type="button"
                  onClick={() =>
                    setCheckoutItem({
                      title: `${tier.name} (${tier.totalGb} GB)`,
                      price: totalPayable,
                      cycleLabel: cycleInfo.label,
                      tierId: tier.id,
                    })
                  }
                  className={`mt-5 w-full rounded-xl py-2.5 text-xs font-bold transition ${
                    isCurrent
                      ? 'bg-emerald-600 text-white hover:bg-emerald-700'
                      : 'bg-slate-900 text-white hover:bg-indigo-600'
                  }`}
                >
                  {isCurrent ? 'Renew / Extend Plan' : `Upgrade to ${tier.totalGb} GB`}
                </button>
              </div>
            );
          })}
        </div>
        <p className="mt-3 text-[11px] text-slate-500">
          * Indicative pricing configured for ELTNOY 2x+ gross margin over cloud server, backup &amp; bandwidth costs.
        </p>
      </div>

      {/* Team File Upload & Share Vault */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-5">
        <form
          onSubmit={handleUploadFile}
          className="lg:col-span-2 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-3"
        >
          <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
            <Upload className="h-5 w-5 text-indigo-600" />
            Store File &amp; Generate Team Share Link
          </h3>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1" htmlFor="ngo-ngocloudstoragesection-1">Select File (Optional Auto-Fill)</label>
            <input id="ngo-ngocloudstoragesection-1"
              type="file"
              onChange={handleFileInput}
              className="w-full rounded-xl border border-dashed border-slate-300 bg-slate-50 px-3 py-2 text-xs"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1" htmlFor="ngo-ngocloudstoragesection-2">Vault Bucket</label>
            <select id="ngo-ngocloudstoragesection-2"
              value={uploadBucket}
              onChange={(e) => setUploadBucket(e.target.value as MediaBucket)}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs focus:border-indigo-500 focus:outline-none"
            >
              <option value="images">Images Vault (500 MB+)</option>
              <option value="videos">Videos Vault (2 GB+)</option>
              <option value="pdfs">PDFs &amp; Documents Vault (2 GB+)</option>
            </select>
          </div>
          <div className="grid grid-cols-3 gap-2">
            <div className="col-span-2">
              <label className="block text-xs font-semibold text-slate-600 mb-1" htmlFor="ngo-ngocloudstoragesection-3">File Name</label>
              <input id="ngo-ngocloudstoragesection-3"
                type="text"
                placeholder="e.g. CSR_Deck_2026.pdf"
                value={uploadFileName}
                onChange={(e) => setUploadFileName(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs focus:border-indigo-500 focus:outline-none"
                required
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1" htmlFor="ngo-ngocloudstoragesection-4">Size (MB)</label>
              <input id="ngo-ngocloudstoragesection-4"
                type="number"
                min="1"
                step="0.5"
                value={uploadSizeMb}
                onChange={(e) => setUploadSizeMb(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs focus:border-indigo-500 focus:outline-none"
                required
              />
            </div>
          </div>
          <button
            type="submit"
            className="w-full rounded-xl bg-indigo-600 py-2.5 text-xs font-bold text-white hover:bg-indigo-700 transition"
          >
            Save to NGO Cloud Vault
          </button>
        </form>

        <div className="lg:col-span-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <Share2 className="h-4 w-4 text-indigo-600" />
              Team Cloud Files ({visibleFiles.length})
            </h3>
            <div className="flex gap-1 text-xs">
              {(['all', 'images', 'videos', 'pdfs'] as const).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setSelectedBucketTab(tab)}
                  className={`rounded-lg px-2.5 py-1 font-semibold capitalize ${
                    selectedBucketTab === tab
                      ? 'bg-indigo-600 text-white'
                      : 'bg-slate-100 text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {tab}
                </button>
              ))}
            </div>
          </div>

          <div className="divide-y divide-slate-100 max-h-72 overflow-y-auto">
            {visibleFiles.map((f) => (
              <div key={f.id} className="flex flex-wrap items-center justify-between gap-2 py-3 text-xs">
                <div className="min-w-0">
                  <p className="font-semibold text-slate-900 truncate">{f.name}</p>
                  <p className="text-[11px] text-slate-500">
                    {f.bucket.toUpperCase()} · {f.sizeMb} MB · {f.uploadedAt}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleToggleShare(f.id)}
                    className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold ${
                      f.sharedWithTeam
                        ? 'bg-emerald-50 text-emerald-700'
                        : 'bg-slate-100 text-slate-600'
                    }`}
                  >
                    {f.sharedWithTeam ? <Globe className="h-3 w-3" /> : <Lock className="h-3 w-3" />}
                    {f.sharedWithTeam ? 'Team Link On' : 'Private'}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleCopyShareLink(f)}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2 py-1 text-[11px] font-semibold text-slate-700 hover:bg-indigo-50 hover:text-indigo-700"
                  >
                    {copiedId === f.id ? <Check className="h-3 w-3 text-emerald-600" /> : <Copy className="h-3 w-3" />}
                    {copiedId === f.id ? 'Copied' : 'Share Link'}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteFile(f.id)}
                    className="text-slate-400 hover:text-rose-600"
                    title="Delete file"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* UPI Upgrade Modal */}
      {checkoutItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-3xl bg-white p-6 shadow-2xl">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-indigo-50 px-3 py-1 text-xs font-semibold text-indigo-700">
                <Sparkles className="h-3.5 w-3.5" />
                Cloud Storage Activation
              </span>
              <button
                type="button"
                onClick={() => setCheckoutItem(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <h3 className="mt-3 text-lg font-bold text-slate-900">{checkoutItem.title}</h3>
            <p className="text-xs text-slate-500">Billing Cycle: {checkoutItem.cycleLabel}</p>

            <div className="mt-4 rounded-2xl border border-indigo-100 bg-indigo-50/70 p-4 text-xs space-y-1.5">
              <div className="flex justify-between">
                <span className="text-slate-600">Total Payable:</span>
                <span className="text-base font-extrabold text-indigo-700">{formatInr(checkoutItem.price)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-600">ELTNOY UPI ID:</span>
                <span className="font-mono font-bold text-slate-900">eltnoy@upi</span>
              </div>
            </div>

            <form onSubmit={handleConfirmUpgrade} className="mt-4 space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1" htmlFor="ngo-ngocloudstoragesection-5">Enter UPI UTR Reference</label>
                <input id="ngo-ngocloudstoragesection-5"
                  type="text"
                  placeholder="12-digit UTR number"
                  value={utrNumber}
                  onChange={(e) => setUtrNumber(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs font-mono focus:border-indigo-500 focus:outline-none"
                  required
                />
              </div>
              <button
                type="submit"
                className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 py-2.5 text-xs font-bold text-white hover:bg-indigo-700 transition"
              >
                <ShieldCheck className="h-4 w-4" />
                Confirm Payment &amp; Activate Storage
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default NgoCloudStorageSection;
