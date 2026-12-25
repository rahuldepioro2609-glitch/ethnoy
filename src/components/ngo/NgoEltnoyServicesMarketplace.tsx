import React, { useEffect, useState } from 'react';
import {
  Store,
  Printer,
  FileCheck2,
  Briefcase,
  Smartphone,
  HeartPulse,
  Sparkles,
  CheckCircle2,
  ShieldCheck,
  Package,
  X,
} from 'lucide-react';

interface NgoEltnoyServicesMarketplaceProps {
  instituteCode: string;
  instituteName: string;
}

type ServiceCategory =
  | 'all'
  | 'printing'
  | 'legal'
  | 'hr_training'
  | 'tech_design'
  | 'camp_addons';

interface MarketplaceService {
  id: string;
  title: string;
  category: Exclude<ServiceCategory, 'all'>;
  priceLabel: string;
  indicativePrice: number;
  commissionLabel: string;
  description: string;
  deliveryEta: string;
  tag: string;
}

interface ServiceOrder {
  id: string;
  serviceId: string;
  serviceTitle: string;
  quantity: number;
  estimatedTotal: number;
  deliveryCity: string;
  brief: string;
  utr: string;
  status: 'Order Placed' | 'Vendor Assigned' | 'In Production' | 'Delivered';
  createdAt: string;
}

const MARKETPLACE_SERVICES: MarketplaceService[] = [
  // Printing & Branding (Vendor Commission)
  {
    id: 'id-card-printing',
    title: 'ID Card Printing (PVC + Lanyard)',
    category: 'printing',
    priceLabel: '₹49 / card',
    indicativePrice: 49,
    commissionLabel: 'Vendor Fulfilled · 25% Margin',
    description: 'High-gloss QR verified volunteer, staff & member PVC ID cards with printed NGO lanyard.',
    deliveryEta: '4–6 Days',
    tag: 'Printing',
  },
  {
    id: 'book-printing',
    title: 'Book, Annual Report & Brochure Printing',
    category: 'printing',
    priceLabel: '₹120 / copy',
    indicativePrice: 120,
    commissionLabel: 'Vendor Fulfilled · 22% Margin',
    description: 'Bulk NGO annual reports, scholarship booklets, donor brochures & training manuals.',
    deliveryEta: '5–7 Days',
    tag: 'Printing',
  },
  {
    id: 'tshirt-printing',
    title: 'T-Shirt, Cap & Volunteer Uniform Printing',
    category: 'printing',
    priceLabel: '₹249 / piece',
    indicativePrice: 249,
    commissionLabel: 'Vendor Fulfilled · 25% Margin',
    description: 'Custom screen/DTF printed NGO logo T-shirts & field jackets for health & awareness camps.',
    deliveryEta: '5–8 Days',
    tag: 'Merchandise',
  },
  // Legal, CSR & Compliance
  {
    id: 'csr-file-order',
    title: 'CSR Project File & Proposal Preparation',
    category: 'legal',
    priceLabel: '₹2,499 / file',
    indicativePrice: 2499,
    commissionLabel: 'Expert Partner · 30% Margin',
    description: 'Complete corporate-ready CSR funding proposal, budget sheet, impact framework & CSR-1 dossier.',
    deliveryEta: '3–5 Days',
    tag: 'CSR & Grants',
  },
  {
    id: 'roc-filing-services',
    title: 'ROC / 12A / 80G / FCRA & NGO Registration',
    category: 'legal',
    priceLabel: '₹3,999 onwards',
    indicativePrice: 3999,
    commissionLabel: 'CA/CS Partner · 25% Margin',
    description: 'Section 8 ROC annual filing, Society/Trust registration, 12A/80G renewal & NITI Aayog Darpan.',
    deliveryEta: '5–10 Days',
    tag: 'Compliance',
  },
  // HR, Survey, Training & Testing
  {
    id: 'online-survey',
    title: 'ELTNOY Online Survey Services',
    category: 'hr_training',
    priceLabel: '₹1,499 / survey',
    indicativePrice: 1499,
    commissionLabel: 'ELTNOY Managed · High Margin',
    description: 'District beneficiary impact surveys with mobile forms, GPS tagging & compiled analytics sheet.',
    deliveryEta: '2–3 Days',
    tag: 'Research',
  },
  {
    id: 'online-training',
    title: 'ELTNOY Online Training Services',
    category: 'hr_training',
    priceLabel: '₹1,999 / batch',
    indicativePrice: 1999,
    commissionLabel: 'Trainer Partner · 30% Margin',
    description: 'Live & recorded volunteer onboarding, CSR fundraising, and field coordinator training workshops.',
    deliveryEta: 'Scheduled',
    tag: 'Training',
  },
  {
    id: 'interview-services',
    title: 'ELTNOY Interview Services',
    category: 'hr_training',
    priceLabel: '₹999 / drive',
    indicativePrice: 999,
    commissionLabel: 'HR Partner · 30% Margin',
    description: 'Structured online panel interviews & candidate shortlisting scorecards for NGO staff roles.',
    deliveryEta: '3–4 Days',
    tag: 'HR & Hiring',
  },
  {
    id: 'online-test-services',
    title: 'ELTNOY Online Test & Scholarship Exam Setup',
    category: 'hr_training',
    priceLabel: '₹1,499 / exam',
    indicativePrice: 1499,
    commissionLabel: 'ELTNOY Managed · High Margin',
    description: 'End-to-end MCQ test paper setup, admit cards, merit list generation & branded e-certificates.',
    deliveryEta: '2 Days',
    tag: 'Exams',
  },
  {
    id: 'recruitment-services',
    title: 'NGO Recruitment & Staffing Services',
    category: 'hr_training',
    priceLabel: '₹2,999 / role',
    indicativePrice: 2999,
    commissionLabel: 'Agency Partner · 25% Margin',
    description: 'Verified hiring support for District Coordinators, Project Managers, Accountants & Field Staff.',
    deliveryEta: '7–14 Days',
    tag: 'Recruitment',
  },
  // Tech & Brand Design
  {
    id: 'logo-designing',
    title: 'Logo, Letterhead & Brand Identity Design',
    category: 'tech_design',
    priceLabel: '₹1,499 / kit',
    indicativePrice: 1499,
    commissionLabel: 'Design Partner · 35% Margin',
    description: 'Professional NGO logo, official seal, letterhead, social media kit & certificate template.',
    deliveryEta: '3 Days',
    tag: 'Design',
  },
  {
    id: 'mobile-app-order',
    title: 'NGO Branded Mobile App Order (Android/iOS)',
    category: 'tech_design',
    priceLabel: '₹14,999 onwards',
    indicativePrice: 14999,
    commissionLabel: 'Tech Partner · 30% Margin',
    description: 'Custom Play Store NGO app connected to your website for donations, volunteer signup & alerts.',
    deliveryEta: '14–21 Days',
    tag: 'Mobile App',
  },
  // Blood Camp ERP & High-Margin NGO Add-Ons (from user's revenue model)
  {
    id: 'blood-camp-erp',
    title: 'Blood Camp ERP Subscription',
    category: 'camp_addons',
    priceLabel: '₹999 / month',
    indicativePrice: 999,
    commissionLabel: 'Recurring SaaS · 80%+ Margin',
    description: 'Donor registration, attendance, blood bank verification, post-donation certificates & camp analytics.',
    deliveryEta: 'Instant Activation',
    tag: 'Blood Camp ERP',
  },
  {
    id: 'one-time-blood-camp',
    title: 'One-Time Blood / Health Camp Management',
    category: 'camp_addons',
    priceLabel: '₹499 / camp',
    indicativePrice: 499,
    commissionLabel: 'Pay-per-Camp · High Margin',
    description: 'Single-event digital registration portal, QR check-in, donor certificate issuer & camp summary.',
    deliveryEta: '24 Hours',
    tag: 'Blood Camp ERP',
  },
  {
    id: 'custom-camp-website',
    title: 'Custom Camp Website & Registration Page',
    category: 'camp_addons',
    priceLabel: '₹1,499 onwards',
    indicativePrice: 1499,
    commissionLabel: 'High Margin Add-On',
    description: 'Dedicated event microsite with live donor counter, camp map, schedule & instant WhatsApp share.',
    deliveryEta: '2–3 Days',
    tag: 'Camp Website',
  },
  {
    id: 'ngo-branded-camp-portal',
    title: 'NGO-Branded Multi-Camp Portal',
    category: 'camp_addons',
    priceLabel: '₹2,999 onwards',
    indicativePrice: 2999,
    commissionLabel: 'Premium SaaS · High Margin',
    description: 'Custom-branded district & state blood/health camp management portal under your NGO domain.',
    deliveryEta: '3–5 Days',
    tag: 'Custom Branded',
  },
  {
    id: 'grant-tender-alerts',
    title: 'NGO Grant, CSR & Govt Tender Alerts',
    category: 'camp_addons',
    priceLabel: '₹499 / month',
    indicativePrice: 499,
    commissionLabel: 'Recurring Subscription',
    description: 'Curated monthly alerts for government schemes, CSR funding calls & sector-specific NGO tenders.',
    deliveryEta: 'Instant Activation',
    tag: 'New Revenue Idea',
  },
  {
    id: 'digital-resource-library',
    title: 'NGO Digital Resource Library Access',
    category: 'camp_addons',
    priceLabel: '₹299 / month',
    indicativePrice: 299,
    commissionLabel: 'Recurring Subscription',
    description: 'Ready-to-use survey forms, CSR templates, MoU drafts, SOPs & annual report formats.',
    deliveryEta: 'Instant Activation',
    tag: 'Templates',
  },
  {
    id: 'ai-proposal-review',
    title: 'AI CSR Proposal & Budget Review',
    category: 'camp_addons',
    priceLabel: '₹399 / report',
    indicativePrice: 399,
    commissionLabel: 'Pay-per-Report',
    description: 'Upload your grant proposal for automated budget audit, missing compliance checks & scoring tips.',
    deliveryEta: 'Same Day',
    tag: 'AI Review',
  },
  {
    id: 'impact-verification',
    title: 'Third-Party Impact Verification & Audit',
    category: 'camp_addons',
    priceLabel: '₹4,999 (Custom Quote)',
    indicativePrice: 4999,
    commissionLabel: 'Expert Partner · High Value',
    description: 'Independent field & document verification certificate to strengthen corporate CSR trust.',
    deliveryEta: '7–10 Days',
    tag: 'Premium',
  },
  {
    id: 'partnership-marketplace',
    title: 'NGO Partnership & Collaboration Matchmaking',
    category: 'camp_addons',
    priceLabel: '₹999 / quarter',
    indicativePrice: 999,
    commissionLabel: 'Coordination Fee',
    description: 'Connect with verified partner NGOs for joint Education, Health & Rural Development projects.',
    deliveryEta: 'Active Access',
    tag: 'Collaboration',
  },
  {
    id: 'ai-donor-assistant',
    title: 'AI Donor Communication Assistant',
    category: 'camp_addons',
    priceLabel: '₹499 / month',
    indicativePrice: 499,
    commissionLabel: 'Recurring Subscription',
    description: 'Draft personalized thank-you messages, project updates & annual donor reports with NGO approval.',
    deliveryEta: 'Instant Activation',
    tag: 'AI Assistant',
  },
  {
    id: 'equipment-rental-directory',
    title: 'NGO Event Equipment Rental Directory',
    category: 'camp_addons',
    priceLabel: '₹299 / booking',
    indicativePrice: 299,
    commissionLabel: 'Vendor Listing / Booking Fee',
    description: 'Book verified local vendors for camp tents, projectors, sound systems, ambulances & vehicles.',
    deliveryEta: 'Local Vendor Match',
    tag: 'Rental Network',
  },
];

const CATEGORY_TABS: { id: ServiceCategory; label: string }[] = [
  { id: 'all', label: 'All Services (23)' },
  { id: 'printing', label: 'Printing & Merch' },
  { id: 'legal', label: 'CSR & ROC Legal' },
  { id: 'hr_training', label: 'HR, Survey & Tests' },
  { id: 'tech_design', label: 'Logo & Mobile App' },
  { id: 'camp_addons', label: 'Blood Camp ERP & Add-Ons' },
];

function formatInr(amount: number): string {
  return `₹${Math.round(amount).toLocaleString('en-IN')}`;
}

export const NgoEltnoyServicesMarketplace: React.FC<NgoEltnoyServicesMarketplaceProps> = ({
  instituteCode,
  instituteName,
}) => {
  const ordersKey = `eltnoy_ngo_marketplace_orders_${instituteCode || 'default'}`;

  const [activeCategory, setActiveCategory] = useState<ServiceCategory>('all');
  const [orders, setOrders] = useState<ServiceOrder[]>(() => {
    try {
      const raw = localStorage.getItem(ordersKey);
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  });

  const [selectedService, setSelectedService] = useState<MarketplaceService | null>(null);
  const [quantity, setQuantity] = useState<string>('1');
  const [deliveryCity, setDeliveryCity] = useState<string>('Indore, Madhya Pradesh');
  const [brief, setBrief] = useState<string>('');
  const [utrInput, setUtrInput] = useState<string>('');
  const [notice, setNotice] = useState<string>('');

  useEffect(() => {
    try {
      localStorage.setItem(ordersKey, JSON.stringify(orders));
    } catch {
      // ignore
    }
  }, [orders, ordersKey]);

  const visibleServices =
    activeCategory === 'all'
      ? MARKETPLACE_SERVICES
      : MARKETPLACE_SERVICES.filter((s) => s.category === activeCategory);

  const handleOpenOrder = (srv: MarketplaceService) => {
    setSelectedService(srv);
    setQuantity(srv.category === 'printing' ? '50' : '1');
    setBrief('');
    setUtrInput('');
  };

  const handleSubmitOrder = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedService || utrInput.trim().length < 6) return;
    const qty = Math.max(1, Number(quantity) || 1);
    const estTotal = selectedService.indicativePrice * qty;

    const newOrder: ServiceOrder = {
      id: `ord-${Date.now()}`,
      serviceId: selectedService.id,
      serviceTitle: selectedService.title,
      quantity: qty,
      estimatedTotal: estTotal,
      deliveryCity: deliveryCity.trim() || 'India',
      brief: brief.trim() || 'Standard NGO specification',
      utr: utrInput.trim(),
      status: 'Order Placed',
      createdAt: new Date().toLocaleString('en-IN'),
    };
    setOrders((prev) => [newOrder, ...prev]);
    void fetch('/api/ngo/admin/revenue-orders', {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        module: 'services_store',
        itemTitle: `${selectedService.title} (Qty ${qty})`,
        billingCycle: selectedService.tag,
        amountInr: Math.round(estTotal),
        utrNumber: newOrder.utr,
        instituteCode,
        instituteName,
        metadata: {
          serviceId: selectedService.id,
          category: selectedService.category,
          quantity: qty,
          deliveryCity: newOrder.deliveryCity,
          brief: newOrder.brief,
        },
      }),
    }).catch(() => {});
    setSelectedService(null);
    setNotice(
      `Order placed for "${newOrder.serviceTitle}" (UTR: ${newOrder.utr}). ELTNOY will assign an empanelled vendor & confirm dispatch.`
    );
  };

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="rounded-3xl bg-gradient-to-r from-violet-700 via-indigo-700 to-blue-700 p-6 text-white shadow-lg">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-2 rounded-full bg-white/15 px-3 py-1 text-xs font-semibold uppercase tracking-wider">
              <Store className="h-3.5 w-3.5" />
              ELTNOY Paid Services &amp; Vendor Fulfillment Store
            </div>
            <h2 className="mt-2 text-2xl font-bold tracking-tight">
              {instituteName || 'NGO Organisation'} — One-Stop Services Marketplace
            </h2>
            <p className="mt-1 text-sm text-indigo-100">
              Order ID Cards, Books, T-Shirts, CSR Files, ROC Filings, Online Surveys, Recruitment, Mobile Apps &amp; Blood Camp ERP — fulfilled via verified ELTNOY vendors.
            </p>
          </div>
          <div className="rounded-2xl bg-white/15 px-4 py-3 text-right backdrop-blur-sm">
            <p className="text-[11px] uppercase tracking-wider text-indigo-100">Placed Orders</p>
            <p className="text-xl font-extrabold">{orders.length}</p>
            <p className="text-xs text-indigo-100">Zero Hassle · Vendor Managed</p>
          </div>
        </div>
      </div>

      {notice && (
        <div className="flex items-center justify-between rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-medium text-emerald-800">
          <span className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
            {notice}
          </span>
          <button type="button" onClick={() => setNotice('')}>
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Category Filter Pills */}
      <div className="flex flex-wrap gap-2">
        {CATEGORY_TABS.map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveCategory(tab.id)}
            className={`rounded-xl px-3.5 py-2 text-xs font-bold border transition ${
              activeCategory === tab.id
                ? 'border-indigo-600 bg-indigo-600 text-white shadow-sm'
                : 'border-slate-200 bg-white text-slate-700 hover:border-indigo-300'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Services Grid */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
        {visibleServices.map((srv) => {
          const Icon =
            srv.category === 'printing'
              ? Printer
              : srv.category === 'legal'
                ? FileCheck2
                : srv.category === 'hr_training'
                  ? Briefcase
                  : srv.category === 'tech_design'
                    ? Smartphone
                    : HeartPulse;

          return (
            <div
              key={srv.id}
              className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-sm hover:border-indigo-300 transition"
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-indigo-50 px-2.5 py-0.5 text-[11px] font-bold text-indigo-700">
                    <Icon className="h-3.5 w-3.5" />
                    {srv.tag}
                  </span>
                  <span className="text-sm font-extrabold text-slate-900">{srv.priceLabel}</span>
                </div>
                <h3 className="mt-3 text-sm font-bold text-slate-900">{srv.title}</h3>
                <p className="mt-1 text-xs text-slate-600 leading-relaxed">{srv.description}</p>
                <div className="mt-3 flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
                  <span className="rounded-lg bg-slate-100 px-2 py-0.5 font-medium">
                    ETA: {srv.deliveryEta}
                  </span>
                  <span className="rounded-lg bg-emerald-50 px-2 py-0.5 font-medium text-emerald-700">
                    {srv.commissionLabel}
                  </span>
                </div>
              </div>

              <button
                type="button"
                onClick={() => handleOpenOrder(srv)}
                className="mt-4 w-full rounded-xl bg-slate-900 py-2.5 text-xs font-bold text-white hover:bg-indigo-600 transition"
              >
                Place Order via ELTNOY
              </button>
            </div>
          );
        })}
      </div>

      {/* Order Status Tracker */}
      {orders.length > 0 && (
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <h3 className="text-base font-bold text-slate-900 flex items-center gap-2 mb-3">
            <Package className="h-5 w-5 text-indigo-600" />
            Your ELTNOY Service Orders ({orders.length})
          </h3>
          <div className="divide-y divide-slate-100">
            {orders.map((ord) => (
              <div key={ord.id} className="flex flex-wrap items-center justify-between gap-3 py-3 text-xs">
                <div>
                  <p className="font-bold text-slate-900">
                    {ord.serviceTitle} (Qty: {ord.quantity})
                  </p>
                  <p className="text-[11px] text-slate-500">
                    City: {ord.deliveryCity} · Brief: {ord.brief} · UTR: <span className="font-mono">{ord.utr}</span>
                  </p>
                </div>
                <div className="text-right">
                  <p className="font-extrabold text-indigo-700">{formatInr(ord.estimatedTotal)}</p>
                  <span className="inline-block mt-1 rounded-full bg-amber-50 px-2.5 py-0.5 text-[10px] font-bold text-amber-700">
                    {ord.status}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Order Modal */}
      {selectedService && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-3xl bg-white p-6 shadow-2xl">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-indigo-50 px-3 py-1 text-xs font-semibold text-indigo-700">
                <Sparkles className="h-3.5 w-3.5" />
                ELTNOY Vendor Order Desk
              </span>
              <button
                type="button"
                onClick={() => setSelectedService(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <h3 className="mt-3 text-lg font-bold text-slate-900">{selectedService.title}</h3>
            <p className="text-xs text-slate-500">{selectedService.description}</p>

            <form onSubmit={handleSubmitOrder} className="mt-4 space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1" htmlFor="ngo-ngoeltnoyservicesmarketplace-1">Quantity / Units</label>
                  <input id="ngo-ngoeltnoyservicesmarketplace-1"
                    type="number"
                    min="1"
                    value={quantity}
                    onChange={(e) => setQuantity(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs focus:border-indigo-500 focus:outline-none"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1" htmlFor="ngo-ngoeltnoyservicesmarketplace-2">Delivery City / District</label>
                  <input id="ngo-ngoeltnoyservicesmarketplace-2"
                    type="text"
                    value={deliveryCity}
                    onChange={(e) => setDeliveryCity(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs focus:border-indigo-500 focus:outline-none"
                    required
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Order Requirements / Artwork / Notes
                </label>
                <textarea
                  rows={2}
                  placeholder="Sizes, colors, deadline, or file reference..."
                  value={brief}
                  onChange={(e) => setBrief(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs focus:border-indigo-500 focus:outline-none"
                />
              </div>

              <div className="rounded-2xl border border-indigo-100 bg-indigo-50/70 p-3.5 text-xs space-y-1">
                <div className="flex justify-between">
                  <span className="text-slate-600">Estimated Total:</span>
                  <span className="text-base font-extrabold text-indigo-700">
                    {formatInr(selectedService.indicativePrice * Math.max(1, Number(quantity) || 1))}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-600">ELTNOY UPI ID:</span>
                  <span className="font-mono font-bold text-slate-900">eltnoy@upi</span>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Advance / Order Payment UTR Reference
                </label>
                <input
                  type="text"
                  placeholder="Enter 12-digit UPI UTR number"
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
                Submit Order to ELTNOY Vendor Desk
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default NgoEltnoyServicesMarketplace;
