import React, { useMemo, useState } from 'react';
import {
  Award,
  BarChart3,
  BookOpen,
  Calendar,
  CheckCircle2,
  ClipboardCheck,
  Copyright,
  Download,
  FileText,
  Headphones,
  Image as ImageIcon,
  Info,
  Laptop,
  Megaphone,
  Search,
  ShieldCheck,
  X,
} from 'lucide-react';
import type { NgoPageId } from './NgoSubPages';

interface DownloadCategory {
  id: string;
  title: string;
  desc: string;
  icon: React.ComponentType<{ className?: string }>;
  cardCls: string;
  iconCls: string;
  btnCls: string;
  action: 'notices' | 'guidelines' | 'terms' | 'policies' | 'gallery' | 'impact';
}

const DOWNLOAD_CATEGORIES: DownloadCategory[] = [
  {
    id: 'forms',
    title: 'Forms',
    desc: 'Registration, Application and Other Forms',
    icon: FileText,
    cardCls: 'border-sky-200 bg-sky-50/70',
    iconCls: 'text-[#1D4ED8]',
    btnCls: 'from-[#0B2545] to-[#1D4ED8]',
    action: 'notices',
  },
  {
    id: 'guidelines',
    title: 'Guidelines',
    desc: 'Program, Scheme and Process Guidelines',
    icon: Info,
    cardCls: 'border-pink-200 bg-pink-50/70',
    iconCls: 'text-[#BE185D]',
    btnCls: 'from-[#9D174D] to-[#DB2777]',
    action: 'guidelines',
  },
  {
    id: 'policies',
    title: 'Policies',
    desc: 'Organization Policies, Code & Compliance',
    icon: ClipboardCheck,
    cardCls: 'border-amber-200 bg-amber-50/70',
    iconCls: 'text-[#D97706]',
    btnCls: 'from-[#C2410C] to-[#F59E0B]',
    action: 'policies',
  },
  {
    id: 'certificates',
    title: 'Certificates',
    desc: 'Templates and Certificate Formats',
    icon: Award,
    cardCls: 'border-emerald-200 bg-emerald-50/70',
    iconCls: 'text-[#087A35]',
    btnCls: 'from-[#065F2A] to-[#16A34A]',
    action: 'terms',
  },
  {
    id: 'resources',
    title: 'Resources',
    desc: 'Study Material, Toolkit and Awareness Content',
    icon: BookOpen,
    cardCls: 'border-purple-200 bg-purple-50/70',
    iconCls: 'text-[#6B21A8]',
    btnCls: 'from-[#581C87] to-[#7E22CE]',
    action: 'notices',
  },
  {
    id: 'reports',
    title: 'Reports',
    desc: 'Annual Reports, Activity & Impact Reports',
    icon: BarChart3,
    cardCls: 'border-blue-200 bg-blue-50/70',
    iconCls: 'text-[#1D4ED8]',
    btnCls: 'from-[#0B2545] to-[#1D4ED8]',
    action: 'impact',
  },
  {
    id: 'notices',
    title: 'Notices',
    desc: 'Latest Notices, Circulars and Announcements',
    icon: Megaphone,
    cardCls: 'border-rose-200 bg-rose-50/70',
    iconCls: 'text-[#BE185D]',
    btnCls: 'from-[#9D174D] to-[#DB2777]',
    action: 'notices',
  },
  {
    id: 'media',
    title: 'Media',
    desc: 'Posters, Banners, Brochures and Awareness Material',
    icon: ImageIcon,
    cardCls: 'border-violet-200 bg-violet-50/70',
    iconCls: 'text-[#6B21A8]',
    btnCls: 'from-[#581C87] to-[#7E22CE]',
    action: 'gallery',
  },
];

// Exact 8 Hindi Download Center Guidelines from reference image
const HINDI_GUIDELINES: Array<{
  num: number;
  badgeCls: string;
  rowCls: string;
  icon: React.ComponentType<{ className?: string }>;
  iconCls: string;
  content: React.ReactNode;
}> = [
  {
    num: 1,
    badgeCls: 'bg-[#581C87]',
    rowCls: 'border-purple-200 bg-purple-50/70',
    icon: Laptop,
    iconCls: 'text-[#581C87]',
    content: (
      <>
        यह <strong className="text-[#581C87]">Download Center</strong> केवल <strong className="text-[#0B2545]">Grow India NGO</strong> द्वारा जारी किए गए आधिकारिक दस्तावेजों (Forms, Guidelines, Policies, Reports आदि) के लिए है।
      </>
    ),
  },
  {
    num: 2,
    badgeCls: 'bg-[#1D4ED8]',
    rowCls: 'border-sky-200 bg-sky-50/70',
    icon: Search,
    iconCls: 'text-[#1D4ED8]',
    content: (
      <>
        आवश्यक दस्तावेज खोजने के लिए <strong className="text-[#581C87]">Search Bar</strong> या संबंधित <strong className="text-[#581C87]">Category</strong> का उपयोग करें।
      </>
    ),
  },
  {
    num: 3,
    badgeCls: 'bg-[#087A35]',
    rowCls: 'border-emerald-200 bg-emerald-50/70',
    icon: Download,
    iconCls: 'text-[#087A35]',
    content: (
      <>
        किसी भी दस्तावेज को <strong className="text-[#087A35]">Download</strong> करने के लिए उसके सामने दिए गए <strong className="text-[#087A35]">&ldquo;Check Now / Download&rdquo;</strong> बटन पर क्लिक करें।
      </>
    ),
  },
  {
    num: 4,
    badgeCls: 'bg-[#EA580C]',
    rowCls: 'border-amber-200 bg-amber-50/70',
    icon: FileText,
    iconCls: 'text-rose-600',
    content: (
      <>
        अधिकांश दस्तावेज <strong className="text-[#0B2545]">PDF format</strong> में उपलब्ध हैं। इन्हें देखने और प्रिंट करने के लिए अपने डिवाइस में <strong className="text-[#581C87]">PDF Reader</strong> (जैसे Adobe Reader) स्थापित रखें।
      </>
    ),
  },
  {
    num: 5,
    badgeCls: 'bg-[#6B21A8]',
    rowCls: 'border-purple-200 bg-purple-50/70',
    icon: Calendar,
    iconCls: 'text-[#6B21A8]',
    content: (
      <>
        सभी दस्तावेजों का नवीनतम (<strong className="text-[#0B2545]">Latest</strong>) संस्करण ही मान्य होगा।
      </>
    ),
  },
  {
    num: 6,
    badgeCls: 'bg-[#1D4ED8]',
    rowCls: 'border-sky-200 bg-sky-50/70',
    icon: Copyright,
    iconCls: 'text-[#1D4ED8]',
    content: (
      <>
        Download Center पर उपलब्ध सभी सामग्री <strong className="text-[#0B2545]">Grow India NGO</strong> की बौद्धिक संपदा (<strong className="text-[#0B2545]">Intellectual Property</strong>) है। बिना अनुमति इसके किसी भी भाग का व्यावसायिक उपयोग, पुनर्प्रकाशन या वितरण वर्जित है।
      </>
    ),
  },
  {
    num: 7,
    badgeCls: 'bg-[#087A35]',
    rowCls: 'border-emerald-200 bg-emerald-50/70',
    icon: ClipboardCheck,
    iconCls: 'text-[#087A35]',
    content: (
      <>
        <strong className="text-[#087A35]">Forms</strong> का उपयोग निर्धारित उद्देश्य (जैसे – Registration, आवेदन, सहयोग, इंटर्नशिप आदि) के लिए ही करें और सभी निर्देशों को ध्यानपूर्वक पढ़कर ही उन्हें भरें।
      </>
    ),
  },
  {
    num: 8,
    badgeCls: 'bg-[#EA580C]',
    rowCls: 'border-orange-200 bg-orange-50/70',
    icon: Headphones,
    iconCls: 'text-[#EA580C]',
    content: (
      <>
        किसी भी समस्या, दस्तावेज न मिलने या डाउनलोड संबंधी तकनीकी सहायता के लिए हमारी आधिकारिक <strong className="text-[#581C87]">ईमेल</strong> एवं <strong className="text-[#581C87]">हेल्पलाइन</strong> से संपर्क करें।
      </>
    ),
  },
];

export const NgoDownloadCenter: React.FC<{
  orgName: string;
  logoSrc: string;
  onNavigatePage: (page: NgoPageId) => void;
}> = ({ orgName, logoSrc, onNavigatePage }) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [showGuidelines, setShowGuidelines] = useState(false);

  const filteredCategories = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return DOWNLOAD_CATEGORIES;
    return DOWNLOAD_CATEGORIES.filter(
      (cat) => cat.title.toLowerCase().includes(q) || cat.desc.toLowerCase().includes(q),
    );
  }, [searchQuery]);

  const handleCardAction = (cat: DownloadCategory) => {
    if (cat.action === 'guidelines') {
      setShowGuidelines(true);
      return;
    }
    onNavigatePage(cat.action);
  };

  return (
    <div className="space-y-6">
      <section className="mx-auto max-w-6xl overflow-hidden rounded-3xl border-2 border-sky-100 bg-white shadow-xl">
        {/* Top Brand Row */}
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-100 bg-white px-5 py-4 sm:px-8">
          <div className="flex items-center gap-3">
            <img
              src={logoSrc}
              alt={orgName}
              onError={(e) => {
                const img = e.currentTarget as HTMLImageElement;
                if (!img.src.endsWith('/assets/grow-india-logo.svg')) img.src = '/assets/grow-india-logo.svg';
              }}
              className="h-14 w-14 shrink-0 object-contain"
            />
            <div>
              <p className="text-2xl font-black leading-none text-[#0B2545]">Grow India</p>
              <p className="mt-1 text-xs font-extrabold text-slate-700">Education and Social Welfare Foundation</p>
            </div>
          </div>
          <p className="text-xs font-extrabold italic text-[#0B2545] sm:text-base">
            Resources <span className="text-[#087A35]">•</span> Forms <span className="text-[#087A35]">•</span> Guidelines <span className="text-[#087A35]">•</span> Reports
          </p>
        </div>

        {/* Blue Hero Banner */}
        <div className="grid items-center gap-5 bg-gradient-to-r from-[#0B2545] via-[#1D4ED8] to-[#0284C7] px-5 py-7 text-white sm:px-8 lg:grid-cols-12">
          <div className="space-y-2 lg:col-span-7">
            <div className="flex items-center gap-3">
              <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-white/15 text-white shadow">
                <Download className="h-7 w-7" />
              </span>
              <h1 className="text-3xl font-black tracking-tight sm:text-4xl">
                Download <span className="text-[#FACC15]">Center</span>
              </h1>
            </div>
            <p className="text-sm font-bold text-sky-100 sm:text-base">
              Get Important Documents, Forms, Guidelines, Reports and Resources in One Place
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-3 lg:col-span-5 lg:justify-end">
            {[
              { label: 'PDF', bg: 'bg-rose-600' },
              { label: 'DOC', bg: 'bg-blue-600' },
              { label: 'XLS', bg: 'bg-emerald-600' },
              { label: 'PPT', bg: 'bg-orange-500' },
            ].map((fmt) => (
              <div key={fmt.label} className={`grid h-14 w-14 place-items-center rounded-2xl border-2 border-white/50 text-sm font-black text-white shadow-lg ${fmt.bg}`}>
                {fmt.label}
              </div>
            ))}
          </div>
        </div>

        {/* Search Bar + 8 Category Cards */}
        <div className="p-5 sm:p-8">
          <div className="mx-auto flex max-w-3xl overflow-hidden rounded-full border-2 border-purple-200 bg-white p-1.5 shadow-sm focus-within:border-[#581C87]">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-4 top-2.5 h-5 w-5 text-slate-400" />
              <input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search Downloads (e.g. Forms, Guidelines, Reports...)"
                className="w-full py-2 pl-12 pr-3 text-sm font-semibold text-[#0B2545] focus:outline-hidden"
              />
            </div>
            <button
              type="button"
              onClick={() => setSearchQuery((q) => q.trim())}
              className="cursor-pointer rounded-full bg-gradient-to-r from-[#581C87] to-[#7E22CE] px-6 py-2 text-xs font-black text-white shadow-xs hover:brightness-110 sm:text-sm"
            >
              Search
            </button>
          </div>

          {/* 4x2 Grid of Category Cards with "Check Now" Buttons */}
          {filteredCategories.length === 0 ? (
            <div className="mt-7 rounded-2xl border border-slate-200 bg-slate-50 px-6 py-8 text-center">
              <p className="text-sm font-bold text-slate-700">No download category matched &ldquo;{searchQuery.trim()}&rdquo;.</p>
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="mt-3 cursor-pointer rounded-full bg-[#581C87] px-5 py-2 text-xs font-black text-white hover:brightness-110"
              >
                Show All Categories
              </button>
            </div>
          ) : (
          <div className="mt-7 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {filteredCategories.map((cat) => {
              const CIcon = cat.icon;
              return (
                <article
                  key={cat.id}
                  className={`flex flex-col items-center justify-between rounded-3xl border-2 p-5 text-center shadow-xs transition hover:-translate-y-0.5 hover:shadow-md ${cat.cardCls}`}
                >
                  <div className="flex flex-col items-center">
                    <CIcon className={`h-11 w-11 ${cat.iconCls}`} />
                    <h2 className="mt-3 text-lg font-black text-[#0B2545]">{cat.title}</h2>
                    <p className="mt-1 text-xs font-semibold leading-5 text-slate-600">{cat.desc}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleCardAction(cat)}
                    className={`mt-4 inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-full bg-gradient-to-r px-4 py-2 text-xs font-black text-white shadow-sm transition hover:brightness-110 ${cat.btnCls}`}
                  >
                    <CheckCircle2 className="h-4 w-4 shrink-0" />
                    <span>Check Now</span>
                  </button>
                </article>
              );
            })}
          </div>
          )}

          {/* Inline Guidelines Viewer when user clicks Check Now on Guidelines */}
          {showGuidelines && (
            <div className="mt-7 rounded-3xl border-2 border-pink-200 bg-white p-5 shadow-lg sm:p-6">
              <div className="mb-4 flex items-center justify-between gap-3 border-b border-slate-100 pb-3">
                <div className="flex items-center gap-2.5">
                  <span className="grid h-9 w-9 place-items-center rounded-xl bg-gradient-to-r from-[#9D174D] to-[#DB2777] text-white">
                    <ShieldCheck className="h-5 w-5" />
                  </span>
                  <div>
                    <h3 className="text-base font-black text-[#0B2545]">Download Center Guidelines (दिशा-निर्देश)</h3>
                    <p className="text-xs font-semibold text-slate-500">Grow India Education and Social Welfare Foundation</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setShowGuidelines(false)}
                  aria-label="Close guidelines"
                  className="grid h-8 w-8 cursor-pointer place-items-center rounded-full bg-slate-100 text-slate-700 hover:bg-slate-200"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="space-y-2.5">
                {HINDI_GUIDELINES.map((item) => {
                  const GIcon = item.icon;
                  return (
                    <div
                      key={item.num}
                      className={`flex items-center gap-3 rounded-2xl border px-3.5 py-3 shadow-2xs ${item.rowCls}`}
                    >
                      <span className={`grid h-8 w-8 shrink-0 place-items-center rounded-lg text-sm font-black text-white shadow-xs ${item.badgeCls}`}>
                        {item.num}
                      </span>
                      <GIcon className={`h-6 w-6 shrink-0 ${item.iconCls}`} />
                      <div className="h-7 w-px shrink-0 bg-slate-300/80" />
                      <p className="text-xs font-semibold leading-6 text-slate-800 sm:text-sm">{item.content}</p>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Bottom Tagline Pill */}
          <div className="mt-7 flex justify-center">
            <div className="inline-flex items-center gap-3 rounded-full border border-sky-200 bg-sky-50/70 px-6 py-2.5 text-sm font-black italic text-[#0B2545] shadow-2xs">
              <span className="grid h-8 w-8 place-items-center rounded-full bg-[#1D4ED8] text-white">
                <Download className="h-4 w-4" />
              </span>
              <span>Download the Documents You Need, Anytime!</span>
            </div>
          </div>
        </div>

        <div aria-hidden="true" className="h-2 w-full bg-gradient-to-r from-[#0B2545] via-[#FF8A00] to-[#087A35]" />
      </section>
    </div>
  );
};
