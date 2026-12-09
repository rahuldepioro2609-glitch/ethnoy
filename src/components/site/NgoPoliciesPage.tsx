import React, { useState } from 'react';
import {
  ArrowLeft,
  ClipboardCheck,
  Eye,
  FileText,
  GraduationCap,
  HeartHandshake,
  Laptop,
  Lock,
  Megaphone,
  RefreshCw,
  ShieldCheck,
  Sprout,
  UserCheck,
  Users,
  X,
} from 'lucide-react';

export interface NgoPolicyItem {
  num: string;
  title: string;
  descHi: string;
  imageUrl?: string;
  icon: React.ComponentType<{ className?: string }>;
  badgeCls: string;
  cardCls: string;
  iconBgCls: string;
}

export const NGO_POLICIES: NgoPolicyItem[] = [
  {
    num: '01',
    title: 'Membership Policy',
    descHi: 'सदस्यता (Member) से संबंधित पात्रता, प्रक्रिया, अधिकार एवं कर्तव्यों के नियम।',
    icon: Users,
    badgeCls: 'bg-[#6B21A8]',
    cardCls: 'border-purple-200 bg-purple-50/70 hover:border-purple-400',
    iconBgCls: 'bg-[#6B21A8] text-white',
  },
  {
    num: '02',
    title: 'Volunteer Policy',
    descHi: 'स्वयंसेवक (Volunteer) के पंजीकरण, चयन, प्रशिक्षण, आचरण और जिम्मेदारियों से संबंधित नियम।',
    icon: ClipboardCheck,
    badgeCls: 'bg-[#087A35]',
    cardCls: 'border-emerald-200 bg-emerald-50/70 hover:border-emerald-400',
    iconBgCls: 'bg-[#087A35] text-white',
  },
  {
    num: '03',
    title: 'Donation Policy',
    descHi: 'दान (Donation) प्राप्त करने, उपयोग, लेखांकन और रसीद (80G) जारी करने की पारदर्शी प्रक्रिया।',
    icon: Sprout,
    badgeCls: 'bg-[#1D4ED8]',
    cardCls: 'border-sky-200 bg-sky-50/70 hover:border-sky-400',
    iconBgCls: 'bg-[#1D4ED8] text-white',
  },
  {
    num: '04',
    title: 'Partnership & Collaboration Policy',
    descHi: 'संस्थागत सहयोग, CSR, शैक्षणिक एवं सामाजिक साझेदारी के लिए दिशा-निर्देश और नियम।',
    icon: HeartHandshake,
    badgeCls: 'bg-[#EA580C]',
    cardCls: 'border-amber-200 bg-amber-50/70 hover:border-amber-400',
    iconBgCls: 'bg-[#EA580C] text-white',
  },
  {
    num: '05',
    title: 'Scholarship Policy',
    descHi: 'छात्रवृत्ति (Scholarship) योजनाओं की पात्रता, चयन प्रक्रिया, परीक्षण एवं लाभ वितरण के नियम।',
    icon: GraduationCap,
    badgeCls: 'bg-[#BE185D]',
    cardCls: 'border-pink-200 bg-pink-50/70 hover:border-pink-400',
    iconBgCls: 'bg-[#BE185D] text-white',
  },
  {
    num: '06',
    title: 'Internship Policy',
    descHi: 'इंटर्नशिप के लिए आवेदन, चयन, अवधि, कार्य-जिम्मेदारी एवं प्रमाणपत्र जारी करने के नियम।',
    icon: Laptop,
    badgeCls: 'bg-[#7E22CE]',
    cardCls: 'border-purple-200 bg-purple-50/70 hover:border-purple-400',
    iconBgCls: 'bg-[#7E22CE] text-white',
  },
  {
    num: '07',
    title: 'Recruitment Policy',
    descHi: 'कर्मचारियों के चयन, नियुक्ति, कार्य-आचरण, सेवा-शर्तों एवं अनुशासन संबंधी नियम।',
    icon: UserCheck,
    badgeCls: 'bg-[#087A35]',
    cardCls: 'border-emerald-200 bg-emerald-50/70 hover:border-emerald-400',
    iconBgCls: 'bg-[#087A35] text-white',
  },
  {
    num: '08',
    title: 'Data Privacy & Security Policy',
    descHi: 'व्यक्तिगत सूचना (Personal Data) की गोपनीयता, सुरक्षा, उपयोग एवं संरक्षण के नियम।',
    icon: Lock,
    badgeCls: 'bg-[#1D4ED8]',
    cardCls: 'border-sky-200 bg-sky-50/70 hover:border-sky-400',
    iconBgCls: 'bg-[#1D4ED8] text-white',
  },
  {
    num: '09',
    title: 'Code of Conduct',
    descHi: 'सदस्यों, स्वयंसेवकों, कर्मचारियों एवं साझेदारों के लिए आचार संहिता (Code of Conduct) एवं नैतिक मानदंड।',
    icon: ShieldCheck,
    badgeCls: 'bg-[#EA580C]',
    cardCls: 'border-orange-200 bg-orange-50/70 hover:border-orange-400',
    iconBgCls: 'bg-[#EA580C] text-white',
  },
  {
    num: '10',
    title: 'Amendment Policy',
    descHi: 'आवश्यकतानुसार नीतियों में संशोधन (Update) करने, लागू करने एवं सूचना प्रसारित करने की प्रक्रिया।',
    icon: RefreshCw,
    badgeCls: 'bg-[#BE185D]',
    cardCls: 'border-rose-200 bg-rose-50/70 hover:border-rose-400',
    iconBgCls: 'bg-[#BE185D] text-white',
  },
];

export const NgoPoliciesPage: React.FC<{
  orgName: string;
  logoSrc: string;
  onBack: () => void;
}> = ({ orgName, logoSrc, onBack }) => {
  const [hoveredNum, setHoveredNum] = useState<string | null>(null);
  const [zoomNum, setZoomNum] = useState<string | null>(null);

  const hoveredPolicy = NGO_POLICIES.find((p) => p.num === hoveredNum) ?? null;
  const zoomedPolicy = NGO_POLICIES.find((p) => p.num === zoomNum) ?? null;

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-slate-200 bg-white px-4 py-1.5 text-xs font-extrabold text-[#0B2545] shadow-2xs transition hover:border-[#087A35] hover:text-[#087A35]"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>Back to Download Center</span>
        </button>
      </div>

      <section
        className="mx-auto max-w-5xl overflow-hidden rounded-3xl border-2 border-sky-100 bg-white shadow-xl"
        onMouseLeave={() => setHoveredNum(null)}
      >
        {/* Header */}
        <div className="border-b border-slate-100 bg-gradient-to-b from-white via-sky-50/30 to-white px-5 pt-6 pb-5 sm:px-8">
          <div className="flex flex-wrap items-center justify-between gap-4">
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

            <span className="inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-[#0B2545] to-[#1D4ED8] px-5 py-2 text-xs font-black text-white shadow-md sm:text-sm">
              <Megaphone className="h-4 w-4 text-sky-200" />
              <span>NGO Official Policy</span>
            </span>
          </div>

          {/* Policies Ribbon */}
          <div className="mt-5 flex flex-col items-center justify-center gap-3 sm:flex-row">
            <div className="inline-flex items-center gap-3 rounded-full border-l-8 border-[#FF8A00] bg-gradient-to-r from-[#0B2545] via-[#1D4ED8] to-[#0B2545] px-7 py-2.5 text-2xl font-black text-white shadow-md sm:text-3xl">
              <FileText className="h-7 w-7 text-sky-200" />
              <span>Policies</span>
            </div>
            <div className="rounded-2xl border border-amber-200 bg-amber-50/90 px-5 py-2 text-center shadow-2xs">
              <p className="text-sm font-black text-[#0B2545] sm:text-base">
                Grow India NGO की प्रमुख नीतियाँ एवं कार्यप्रणाली
              </p>
            </div>
          </div>

          <p className="mx-auto mt-4 max-w-3xl text-center text-xs font-extrabold leading-6 text-[#0B2545] sm:text-sm">
            Grow India Education and Social Welfare Foundation (NGO) की पारदर्शिता, जिम्मेदारी, सुरक्षा तथा प्रभावी संचालन हेतु निम्नलिखित नीतियाँ (Policies) निर्धारित की गई हैं :
          </p>
        </div>

        {/* 10 Policy Cards Grid */}
        <div className="p-5 sm:p-8">
          <div className="grid gap-4 md:grid-cols-2">
            {NGO_POLICIES.map((pol) => {
              const PIcon = pol.icon;
              const isHovered = hoveredNum === pol.num;
              return (
                <button
                  key={pol.num}
                  type="button"
                  onMouseEnter={() => setHoveredNum(pol.num)}
                  onFocus={() => setHoveredNum(pol.num)}
                  onClick={() => setZoomNum(pol.num)}
                  className={`group relative flex w-full cursor-pointer items-center gap-4 overflow-hidden rounded-3xl border-2 px-5 py-4 text-left transition ${pol.cardCls} ${isHovered ? 'scale-[1.01] shadow-md ring-2 ring-[#1D4ED8]/25' : 'shadow-2xs'}`}
                >
                  <span className={`absolute left-0 top-0 rounded-br-2xl px-3 py-1 text-xs font-black text-white ${pol.badgeCls}`}>
                    {pol.num}
                  </span>
                  <span className={`ml-3 grid h-14 w-14 shrink-0 place-items-center rounded-full shadow-sm ${pol.iconBgCls}`}>
                    <PIcon className="h-7 w-7" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <h2 className="text-base font-black text-[#0B2545] sm:text-lg">{pol.title}</h2>
                    <p className="mt-1 text-xs font-semibold leading-5 text-slate-700">{pol.descHi}</p>
                  </div>
                  <Eye className="h-4 w-4 shrink-0 text-slate-400 transition group-hover:text-[#087A35]" />
                </button>
              );
            })}
          </div>

          {/* Bottom Note Strip */}
          <div className="mt-6 flex flex-col items-center gap-3 rounded-2xl border border-sky-200 bg-sky-50/70 p-4 sm:flex-row">
            <span className="inline-flex shrink-0 items-center gap-2 rounded-full bg-gradient-to-r from-[#0B2545] to-[#1D4ED8] px-5 py-2 text-sm font-black text-white shadow-xs">
              <FileText className="h-4 w-4" /> नोट :
            </span>
            <p className="text-xs font-bold leading-6 text-[#0B2545] sm:text-sm">
              सभी नीतियाँ समय-समय पर संशोधित की जा सकती हैं। नवीनतम एवं विस्तृत जानकारी के लिए कृपया हमारी आधिकारिक वेबसाइट / डाउनलोड सेंटर देखें।
            </p>
          </div>

          <div className="mt-5 flex justify-center">
            <span className="rounded-full bg-gradient-to-r from-[#0B2545] via-[#1D4ED8] to-[#0B2545] px-7 py-2 text-xs font-black text-white shadow-md sm:text-sm">
              Grow India Education and Social Welfare Foundation (NGO)
            </span>
          </div>
        </div>

        <div aria-hidden="true" className="h-2 w-full bg-gradient-to-r from-[#FF8A00] via-white to-[#087A35]" />
      </section>

      {/* Hover Preview Popover (Desktop) */}
      {hoveredPolicy?.imageUrl && (
        <div
          role="tooltip"
          className="pointer-events-none fixed left-1/2 top-1/2 z-50 hidden max-w-[90vw] -translate-x-1/2 -translate-y-1/2 rounded-3xl border-2 border-[#087A35]/30 bg-white p-3.5 shadow-2xl ring-4 ring-black/15 lg:block"
        >
          <div className="mb-2 flex items-center justify-between gap-4 px-1">
            <div>
              <p className="text-sm font-black text-[#0B2545]">{hoveredPolicy.num}. {hoveredPolicy.title}</p>
              <p className="text-[11px] font-semibold text-[#087A35]">Official NGO Policy · Click card for full screen</p>
            </div>
            <span className={`rounded-full px-2.5 py-0.5 text-[10px] font-black text-white ${hoveredPolicy.badgeCls}`}>
              Policy {hoveredPolicy.num}
            </span>
          </div>
          <img
            src={hoveredPolicy.imageUrl}
            alt={hoveredPolicy.title}
            className="mx-auto max-h-[75vh] w-auto max-w-[78vw] rounded-2xl border border-slate-200 bg-white object-contain shadow-sm"
          />
        </div>
      )}

      {/* Full-Screen Policy Modal (Click / Mobile Tap) */}
      {zoomedPolicy && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={zoomedPolicy.title}
          className="fixed inset-0 z-50 flex flex-col items-center justify-center gap-3 bg-black/80 p-4 backdrop-blur-xs"
          onClick={() => setZoomNum(null)}
        >
          <div className="relative w-full max-w-3xl rounded-3xl bg-white p-5 shadow-2xl" onClick={(e) => e.stopPropagation()}>
            <div className="mb-3 flex items-center justify-between gap-2">
              <div>
                <h3 className="text-base font-black text-[#0B2545]">{zoomedPolicy.num}. {zoomedPolicy.title}</h3>
                <p className="text-xs font-semibold text-[#087A35]">{orgName}</p>
              </div>
              <button
                type="button"
                onClick={() => setZoomNum(null)}
                aria-label="Close policy"
                className="grid h-9 w-9 cursor-pointer place-items-center rounded-full bg-slate-100 text-slate-700 hover:bg-slate-200"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            {zoomedPolicy.imageUrl ? (
              <img
                src={zoomedPolicy.imageUrl}
                alt={zoomedPolicy.title}
                className="mx-auto max-h-[78vh] w-auto max-w-full rounded-2xl border border-slate-200 object-contain"
              />
            ) : (
              <div className="rounded-2xl border border-slate-200 bg-slate-50 p-6 text-center">
                <p className="text-sm font-bold text-[#0B2545]">{zoomedPolicy.descHi}</p>
                <p className="mt-2 text-xs text-slate-500">Policy document image will appear here once attached.</p>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
