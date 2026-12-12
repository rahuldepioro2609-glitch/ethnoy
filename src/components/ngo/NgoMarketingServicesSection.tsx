import React, { useEffect, useState } from 'react';
import {
  Megaphone,
  Link2,
  MapPin,
  Clock,
  Upload,
  CheckCircle2,
  ShieldCheck,
  Sparkles,
  Image as ImageIcon,
  Video,
  IndianRupee,
  X,
} from 'lucide-react';

interface NgoMarketingServicesSectionProps {
  instituteCode: string;
  instituteName: string;
  initialChannel?: string;
}

export type MarketingChannelId =
  | 'instagram'
  | 'facebook'
  | 'whatsapp'
  | 'fb_whatsapp'
  | 'youtube'
  | 'google_ads';

interface ChannelConfig {
  id: MarketingChannelId;
  label: string;
  shortLabel: string;
  tagline: string;
  accountPlaceholder: string;
  minBudget: number;
  feePct: number;
  accent: string;
}

interface MarketingCampaignOrder {
  id: string;
  channel: MarketingChannelId;
  channelLabel: string;
  accountUrl: string;
  campaignTitle: string;
  adBudget: number;
  serviceFee: number;
  totalPayable: number;
  mediaType: 'image' | 'video';
  mediaName: string;
  targetLocation: string;
  startDate: string;
  endDate: string;
  timeSlot: string;
  utr: string;
  status: 'Submitted · Review' | 'Scheduled' | 'Live';
  createdAt: string;
}

export const MARKETING_CHANNELS: ChannelConfig[] = [
  {
    id: 'instagram',
    label: 'Instagram Services & Ads',
    shortLabel: 'Instagram Ads',
    tagline: 'Reels Boost, Donor Awareness, Volunteer Signups & Story Ads',
    accountPlaceholder: '@your_ngo_handle or Meta Ad Account ID',
    minBudget: 1000,
    feePct: 25,
    accent: 'from-pink-600 to-rose-600',
  },
  {
    id: 'facebook',
    label: 'Facebook Ads & Page Growth',
    shortLabel: 'Facebook Ads',
    tagline: 'Targeted District Campaigns, Donation Lead Forms & Event Reach',
    accountPlaceholder: 'Facebook Page Name / URL or Ad Account ID',
    minBudget: 1000,
    feePct: 25,
    accent: 'from-blue-600 to-indigo-600',
  },
  {
    id: 'whatsapp',
    label: 'WhatsApp Bulk & Broadcast Ads',
    shortLabel: 'WhatsApp Ads',
    tagline: 'Official Click-to-WhatsApp Campaigns, Camp Invites & Donor Alerts',
    accountPlaceholder: 'WhatsApp Business Number (e.g. +91-98XXXXXXXX)',
    minBudget: 1500,
    feePct: 25,
    accent: 'from-emerald-600 to-teal-600',
  },
  {
    id: 'fb_whatsapp',
    label: 'Facebook + WhatsApp Combo',
    shortLabel: 'FB + WhatsApp',
    tagline: 'Dual Meta Funnel: Facebook Lead Ad directly into WhatsApp Chat',
    accountPlaceholder: 'Meta Business Suite Page + Linked WhatsApp Number',
    minBudget: 2000,
    feePct: 22,
    accent: 'from-indigo-600 to-emerald-600',
  },
  {
    id: 'youtube',
    label: 'YouTube Promotion & Video Ads',
    shortLabel: 'YouTube Ads',
    tagline: 'In-Stream Video Ads, NGO Documentary Promotion & Channel Growth',
    accountPlaceholder: 'YouTube Channel Handle (@your_ngo) or Google Ads ID',
    minBudget: 2500,
    feePct: 25,
    accent: 'from-red-600 to-rose-700',
  },
  {
    id: 'google_ads',
    label: 'Google Ads & AdSense',
    shortLabel: 'Google Ads / AdSense',
    tagline: 'Search Ads for NGO Donations, Scholarship Drives & AdSense Setup',
    accountPlaceholder: 'Google Ads Customer ID (XXX-XXX-XXXX) or Website Domain',
    minBudget: 3000,
    feePct: 25,
    accent: 'from-amber-500 to-orange-600',
  },
];

function formatInr(amount: number): string {
  return `₹${Math.round(amount).toLocaleString('en-IN')}`;
}

export const NgoMarketingServicesSection: React.FC<NgoMarketingServicesSectionProps> = ({
  instituteCode,
  instituteName,
  initialChannel,
}) => {
  const validInitial = MARKETING_CHANNELS.some((c) => c.id === initialChannel)
    ? (initialChannel as MarketingChannelId)
    : 'instagram';

  const accountsKey = `eltnoy_ngo_mkt_accounts_${instituteCode || 'default'}`;
  const ordersKey = `eltnoy_ngo_mkt_orders_${instituteCode || 'default'}`;

  const [activeChannel, setActiveChannel] = useState<MarketingChannelId>(validInitial);
  const [linkedAccounts, setLinkedAccounts] = useState<Record<string, string>>(() => {
    try {
      const raw = localStorage.getItem(accountsKey);
      return raw ? JSON.parse(raw) : {};
    } catch {
      return {};
    }
  });

  const [orders, setOrders] = useState<MarketingCampaignOrder[]>(() => {
    try {
      const raw = localStorage.getItem(ordersKey);
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    if (initialChannel && MARKETING_CHANNELS.some((c) => c.id === initialChannel)) {
      setActiveChannel(initialChannel as MarketingChannelId);
    }
  }, [initialChannel]);

  useEffect(() => {
    try {
      localStorage.setItem(accountsKey, JSON.stringify(linkedAccounts));
    } catch {
      // ignore
    }
  }, [linkedAccounts, accountsKey]);

  useEffect(() => {
    try {
      localStorage.setItem(ordersKey, JSON.stringify(orders));
    } catch {
      // ignore
    }
  }, [orders, ordersKey]);

  const currentCfg =
    MARKETING_CHANNELS.find((c) => c.id === activeChannel) || MARKETING_CHANNELS[0];

  const [campaignTitle, setCampaignTitle] = useState<string>('');
  const [adBudget, setAdBudget] = useState<string>(String(currentCfg.minBudget));
  const [mediaType, setMediaType] = useState<'image' | 'video'>('image');
  const [mediaName, setMediaName] = useState<string>('');
  const [mediaPreviewUrl, setMediaPreviewUrl] = useState<string>('');
  const [adCopy, setAdCopy] = useState<string>('');
  const [targetLocation, setTargetLocation] = useState<string>('Indore, Madhya Pradesh (+25 km)');
  const [startDate, setStartDate] = useState<string>(() => new Date().toISOString().slice(0, 10));
  const [endDate, setEndDate] = useState<string>(() => {
    const d = new Date();
    d.setDate(d.getDate() + 7);
    return d.toISOString().slice(0, 10);
  });
  const [timeSlot, setTimeSlot] = useState<string>('09:00 AM – 09:00 PM (Peak Hours)');
  const [utrInput, setUtrInput] = useState<string>('');
  const [showCheckout, setShowCheckout] = useState<boolean>(false);
  const [bannerNotice, setBannerNotice] = useState<string>('');

  const numericBudget = Math.max(currentCfg.minBudget, Number(adBudget) || currentCfg.minBudget);
  const serviceFee = Math.round((numericBudget * currentCfg.feePct) / 100);
  const totalPayable = numericBudget + serviceFee;

  const handleMediaFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setMediaName(file.name);
    const isVid = file.type.startsWith('video/');
    setMediaType(isVid ? 'video' : 'image');
    const url = URL.createObjectURL(file);
    setMediaPreviewUrl(url);
  };

  const handleOpenBooking = (e: React.FormEvent) => {
    e.preventDefault();
    if (!campaignTitle.trim() || !targetLocation.trim()) {
      setBannerNotice('Please enter Campaign Title and Target Location before proceeding.');
      return;
    }
    setBannerNotice('');
    setShowCheckout(true);
  };

  const handleConfirmBooking = (e: React.FormEvent) => {
    e.preventDefault();
    if (utrInput.trim().length < 6) return;
    const newOrder: MarketingCampaignOrder = {
      id: `mkt-${Date.now()}`,
      channel: activeChannel,
      channelLabel: currentCfg.label,
      accountUrl: linkedAccounts[activeChannel] || 'To be linked by ELTNOY Manager',
      campaignTitle: campaignTitle.trim(),
      adBudget: numericBudget,
      serviceFee,
      totalPayable,
      mediaType,
      mediaName: mediaName || `${mediaType === 'image' ? 'Ad_Creative.jpg' : 'Ad_Reel.mp4'}`,
      targetLocation: targetLocation.trim(),
      startDate,
      endDate,
      timeSlot,
      utr: utrInput.trim(),
      status: 'Submitted · Review',
      createdAt: new Date().toLocaleString('en-IN'),
    };
    setOrders((prev) => [newOrder, ...prev]);
    void fetch('/api/ngo/admin/revenue-orders', {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        module: 'marketing_services',
        itemTitle: `${currentCfg.shortLabel}: ${newOrder.campaignTitle}`,
        billingCycle: `${startDate} to ${endDate}`,
        amountInr: Math.round(totalPayable),
        utrNumber: newOrder.utr,
        instituteCode,
        instituteName,
        metadata: {
          channel: activeChannel,
          adBudget: numericBudget,
          serviceFee,
          targetLocation: newOrder.targetLocation,
          timeSlot,
          accountUrl: newOrder.accountUrl,
          mediaType,
          mediaName: newOrder.mediaName,
        },
      }),
    }).catch(() => {});
    setShowCheckout(false);
    setUtrInput('');
    setCampaignTitle('');
    setAdCopy('');
    setBannerNotice(
      `Campaign booked on ${currentCfg.label}! UTR ${newOrder.utr} submitted — ELTNOY Ads Team will launch on ${startDate}.`
    );
  };

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className={`rounded-3xl bg-gradient-to-r ${currentCfg.accent} p-6 text-white shadow-lg`}>
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-2 rounded-full bg-white/15 px-3 py-1 text-xs font-semibold uppercase tracking-wider">
              <Megaphone className="h-3.5 w-3.5" />
              ELTNOY Paid Marketing &amp; Ad Services
            </div>
            <h2 className="mt-2 text-2xl font-bold tracking-tight">{currentCfg.label}</h2>
            <p className="mt-1 text-sm text-white/90">{currentCfg.tagline}</p>
          </div>
          <div className="rounded-2xl bg-white/15 px-4 py-3 text-right backdrop-blur-sm">
            <p className="text-[11px] uppercase tracking-wider text-white/80">ELTNOY Service Fee</p>
            <p className="text-lg font-extrabold">{currentCfg.feePct}% Management</p>
            <p className="text-xs text-white/80">Min Ad Budget {formatInr(currentCfg.minBudget)}</p>
          </div>
        </div>
      </div>

      {/* Channel Switcher Pills */}
      <div className="flex flex-wrap gap-2">
        {MARKETING_CHANNELS.map((ch) => (
          <button
            key={ch.id}
            type="button"
            onClick={() => {
              setActiveChannel(ch.id);
              setAdBudget(String(ch.minBudget));
            }}
            className={`rounded-xl px-3.5 py-2 text-xs font-bold border transition ${
              activeChannel === ch.id
                ? 'border-indigo-600 bg-indigo-600 text-white shadow-sm'
                : 'border-slate-200 bg-white text-slate-700 hover:border-indigo-300'
            }`}
          >
            {ch.shortLabel}
          </button>
        ))}
      </div>

      {bannerNotice && (
        <div className="flex items-center justify-between rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-medium text-emerald-800">
          <span className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
            {bannerNotice}
          </span>
          <button type="button" onClick={() => setBannerNotice('')}>
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Main Campaign Builder + Live Orders */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-5">
        <form
          onSubmit={handleOpenBooking}
          className="lg:col-span-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-4"
        >
          <h3 className="text-base font-bold text-slate-900">
            Configure {currentCfg.shortLabel} Campaign for {instituteName || 'NGO'}
          </h3>

          {/* 1. Link Ad Account */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1 flex items-center gap-1.5">
              <Link2 className="h-3.5 w-3.5 text-indigo-600" />
              Link Your {currentCfg.shortLabel} Account / Page / Channel Link
            </label>
            <input
              type="text"
              placeholder={currentCfg.accountPlaceholder}
              value={linkedAccounts[activeChannel] || ''}
              onChange={(e) =>
                setLinkedAccounts((prev) => ({ ...prev, [activeChannel]: e.target.value }))
              }
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs focus:border-indigo-500 focus:outline-none"
            />
          </div>

          {/* 2. Campaign Title & Budget */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Campaign Name / Objective
              </label>
              <input
                type="text"
                placeholder="e.g. Gwalior Blood Camp Registration Drive"
                value={campaignTitle}
                onChange={(e) => setCampaignTitle(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs focus:border-indigo-500 focus:outline-none"
                required
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1 flex items-center gap-1">
                <IndianRupee className="h-3.5 w-3.5 text-indigo-600" />
                Ad Spend Budget (₹)
              </label>
              <input
                type="number"
                min={currentCfg.minBudget}
                step="500"
                value={adBudget}
                onChange={(e) => setAdBudget(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold focus:border-indigo-500 focus:outline-none"
                required
              />
            </div>
          </div>

          {/* 3. Upload Ad Creative (JPG or Video) */}
          <div className="rounded-2xl border border-dashed border-slate-300 bg-slate-50 p-4 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                <Upload className="h-4 w-4 text-indigo-600" />
                Upload Ad Material (JPG/PNG Poster or MP4 Video)
              </label>
              <div className="flex gap-1.5 text-[11px]">
                <button
                  type="button"
                  onClick={() => setMediaType('image')}
                  className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 font-semibold ${
                    mediaType === 'image' ? 'bg-indigo-600 text-white' : 'bg-white text-slate-600 border'
                  }`}
                >
                  <ImageIcon className="h-3 w-3" /> JPG / Image
                </button>
                <button
                  type="button"
                  onClick={() => setMediaType('video')}
                  className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 font-semibold ${
                    mediaType === 'video' ? 'bg-indigo-600 text-white' : 'bg-white text-slate-600 border'
                  }`}
                >
                  <Video className="h-3 w-3" /> Video Reel
                </button>
              </div>
            </div>
            <input
              type="file"
              accept="image/*,video/*"
              onChange={handleMediaFileChange}
              className="w-full text-xs text-slate-600"
            />
            {mediaName && (
              <p className="text-[11px] font-semibold text-emerald-700">
                Selected Creative: {mediaName} ({mediaType.toUpperCase()})
              </p>
            )}
            {mediaPreviewUrl && mediaType === 'image' && (
              <img
                src={mediaPreviewUrl}
                alt="Ad preview"
                className="mt-2 h-32 w-auto rounded-xl border border-slate-200 object-cover"
              />
            )}
          </div>

          {/* 4. Schedule Date/Time & Target Location */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1 flex items-center gap-1.5">
                <MapPin className="h-3.5 w-3.5 text-indigo-600" />
                Target Location (City / State / Pin / Radius)
              </label>
              <input
                type="text"
                placeholder="e.g. Indore & Ujjain, MP (+30 km)"
                value={targetLocation}
                onChange={(e) => setTargetLocation(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs focus:border-indigo-500 focus:outline-none"
                required
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1 flex items-center gap-1.5">
                <Clock className="h-3.5 w-3.5 text-indigo-600" />
                Daily Ad Time Window
              </label>
              <select
                value={timeSlot}
                onChange={(e) => setTimeSlot(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs focus:border-indigo-500 focus:outline-none"
              >
                <option value="09:00 AM – 09:00 PM (Peak Hours)">09:00 AM – 09:00 PM (Peak Hours)</option>
                <option value="06:00 PM – 11:00 PM (Evening Surge)">06:00 PM – 11:00 PM (Evening Surge)</option>
                <option value="24x7 Continuous Delivery">24x7 Continuous Delivery</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Start Date</label>
              <input
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs focus:border-indigo-500 focus:outline-none"
                required
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">End Date</label>
              <input
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs focus:border-indigo-500 focus:outline-none"
                required
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Ad Caption / Call-to-Action (Optional)
            </label>
            <textarea
              rows={2}
              placeholder="Write short ad caption, WhatsApp CTA, or registration link..."
              value={adCopy}
              onChange={(e) => setAdCopy(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs focus:border-indigo-500 focus:outline-none"
            />
          </div>

          {/* Live Pricing Summary */}
          <div className="rounded-2xl bg-indigo-50 border border-indigo-100 p-4 text-xs space-y-1">
            <div className="flex justify-between text-slate-600">
              <span>Platform Ad Spend Budget:</span>
              <span className="font-semibold text-slate-900">{formatInr(numericBudget)}</span>
            </div>
            <div className="flex justify-between text-slate-600">
              <span>ELTNOY Campaign Setup &amp; Management Fee ({currentCfg.feePct}%):</span>
              <span className="font-semibold text-indigo-700">+{formatInr(serviceFee)}</span>
            </div>
            <div className="flex justify-between pt-1.5 border-t border-indigo-200 text-sm font-extrabold text-slate-900">
              <span>Total Payable:</span>
              <span className="text-indigo-700">{formatInr(totalPayable)}</span>
            </div>
          </div>

          <button
            type="submit"
            className="w-full rounded-xl bg-slate-900 py-3 text-xs font-bold text-white hover:bg-indigo-600 transition"
          >
            Book {currentCfg.shortLabel} Campaign ({formatInr(totalPayable)})
          </button>
        </form>

        {/* Booked Campaigns Tracker */}
        <div className="lg:col-span-2 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <h3 className="text-base font-bold text-slate-900 mb-3">
            Booked Ad Campaigns ({orders.length})
          </h3>
          {orders.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-200 p-6 text-center text-xs text-slate-500">
              No marketing campaigns booked yet. Choose Instagram, Facebook, WhatsApp, YouTube, or Google Ads to launch your first paid NGO campaign.
            </div>
          ) : (
            <div className="space-y-3 max-h-[520px] overflow-y-auto">
              {orders.map((ord) => (
                <div key={ord.id} className="rounded-2xl border border-slate-200 p-3.5 text-xs space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 text-[10px] font-bold text-indigo-700">
                      {ord.channelLabel}
                    </span>
                    <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-bold text-amber-700">
                      {ord.status}
                    </span>
                  </div>
                  <p className="font-bold text-slate-900">{ord.campaignTitle}</p>
                  <p className="text-[11px] text-slate-600">
                    Location: {ord.targetLocation}
                  </p>
                  <p className="text-[11px] text-slate-500">
                    Schedule: {ord.startDate} to {ord.endDate} · {ord.timeSlot}
                  </p>
                  <p className="text-[11px] text-slate-500">
                    Creative: {ord.mediaName} · UTR: <span className="font-mono">{ord.utr}</span>
                  </p>
                  <div className="flex justify-between pt-1 border-t border-slate-100 font-bold text-slate-900">
                    <span>Budget {formatInr(ord.adBudget)} + Fee {formatInr(ord.serviceFee)}</span>
                    <span className="text-indigo-700">{formatInr(ord.totalPayable)}</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* UPI Payment Modal */}
      {showCheckout && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-3xl bg-white p-6 shadow-2xl">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-indigo-50 px-3 py-1 text-xs font-semibold text-indigo-700">
                <Sparkles className="h-3.5 w-3.5" />
                ELTNOY Marketing Payout
              </span>
              <button
                type="button"
                onClick={() => setShowCheckout(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <h3 className="mt-3 text-lg font-bold text-slate-900">{campaignTitle}</h3>
            <p className="text-xs text-slate-500">{currentCfg.label} · {targetLocation}</p>

            <div className="mt-4 rounded-2xl border border-indigo-100 bg-indigo-50/70 p-4 text-xs space-y-1.5">
              <div className="flex justify-between">
                <span className="text-slate-600">Total Payable (Budget + Fee):</span>
                <span className="text-base font-extrabold text-indigo-700">{formatInr(totalPayable)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-600">ELTNOY UPI ID:</span>
                <span className="font-mono font-bold text-slate-900">eltnoy@upi</span>
              </div>
            </div>

            <form onSubmit={handleConfirmBooking} className="mt-4 space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Enter UPI UTR / Transaction ID
                </label>
                <input
                  type="text"
                  placeholder="12-digit UTR number"
                  value={utrInput}
                  onChange={(e) => setUtrInput(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs font-mono focus:border-indigo-500 focus:outline-none"
                  required
                />
              </div>
              <button
                type="submit"
                className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 py-2.5 text-xs font-bold text-white hover:bg-indigo-700 transition"
              >
                <ShieldCheck className="h-4 w-4" />
                Confirm Payment &amp; Schedule Campaign
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default NgoMarketingServicesSection;
