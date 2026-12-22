import React, { useState } from 'react';
import {
  ArrowRight,
  Award,
  BookOpen,
  Calendar,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Download,
  FileText,
  GraduationCap,
  IndianRupee,
  Phone,
  Trophy,
} from 'lucide-react';

export const GROW_INDIA_SCHOLARSHIP_PDF_URL = '/assets/GROW_INDIA_Shourya_Pratibha_Pariksha_2027.pdf';

interface GrowIndiaScholarshipAdvertisementCardProps {
  onApply?: () => void;
  defaultExpanded?: boolean;
}

const PRIZE_ROWS = [
  { rank: 'Rank 1', amount: 'Laptop + Trophy + Certificate' },
  { rank: 'Rank 2', amount: 'Android Tablet + Trophy + Certificate' },
  { rank: 'Rank 3', amount: 'Bicycle + Trophy + Certificate' },
  { rank: 'Rank 4', amount: 'Study Table & Chair + Trophy + Certificate' },
  { rank: 'Rank 5', amount: 'Smartwatch + Medal + Certificate' },
  { rank: 'Rank 6', amount: 'Premium School Bag + Study Kit + Certificate' },
  { rank: 'Rank 7', amount: 'Wireless Headphone + Certificate' },
  { rank: 'Rank 8', amount: 'Educational Book Set + Certificate' },
  { rank: 'Rank 9', amount: 'Stationary Gift Hamper + Certificate' },
  { rank: 'Rank 10', amount: 'Certificate + Prize' },
];

export const GrowIndiaScholarshipAdvertisementCard: React.FC<GrowIndiaScholarshipAdvertisementCardProps> = ({
  onApply,
  defaultExpanded = false,
}) => {
  const [expanded, setExpanded] = useState(defaultExpanded);

  return (
    <section
      id="shourya-pratibha-pariksha-2027"
      className="overflow-hidden rounded-3xl border-2 border-indigo-200 bg-white shadow-md"
    >
      {/* Official Advertisement Poster Header */}
      <div className="bg-gradient-to-r from-[#0B2545] via-[#312E81] to-[#087A35] px-5 py-4 text-white sm:px-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1 rounded-full bg-rose-600 px-2.5 py-0.5 text-[10px] font-black uppercase tracking-wider text-white shadow-xs">
              OFFICIAL ADVERTISEMENT · SCHOLARSHIP
            </span>
            <span className="rounded-full bg-white/15 px-2.5 py-0.5 text-[11px] font-bold text-indigo-100">
              Notification: 30 Nov 2026
            </span>
            <span className="rounded-full bg-white/15 px-2.5 py-0.5 text-[11px] font-bold text-emerald-100">
              Sec 8 Licence: 182179
            </span>
          </div>
          <span className="inline-flex items-center gap-1 rounded-full bg-amber-400 px-3 py-0.5 text-[11px] font-black text-[#0B2545]">
            <Trophy className="h-3.5 w-3.5" /> 1st Prize: Laptop + Trophy (Each Level)
          </span>
        </div>

        <h2 className="mt-2.5 text-lg font-black leading-snug sm:text-xl">
          शौर्य प्रतिभा परीक्षा – Feb 2027 (Shourya Pratibha Pariksha · Information Bulletin)
        </h2>
        <p className="mt-1 text-xs font-medium text-indigo-100 sm:text-sm">
          GROW INDIA Education &amp; Social Welfare Foundation · CIN: U85500MP2026NPL082938 · MP DARPAN ID: MP/2026/1037267
        </p>
      </div>

      {/* 4 Key Advertisement Highlights */}
      <div className="grid gap-3 border-b border-slate-100 bg-indigo-50/40 p-4 sm:grid-cols-2 lg:grid-cols-4 sm:px-6">
        <div className="rounded-2xl border border-indigo-200 bg-white p-3">
          <p className="flex items-center gap-1.5 text-[11px] font-bold text-slate-500">
            <GraduationCap className="h-3.5 w-3.5 text-[#312E81]" /> Eligible Classes
          </p>
          <p className="mt-1 text-sm font-black text-[#0B2545]">Class 3rd to Class 10th</p>
          <p className="text-[11px] font-medium text-slate-600">3 Levels: Basic (3–5), Medium (6–8), Advanced (9–10)</p>
        </div>

        <div className="rounded-2xl border border-emerald-200 bg-white p-3">
          <p className="flex items-center gap-1.5 text-[11px] font-bold text-slate-500">
            <Calendar className="h-3.5 w-3.5 text-[#087A35]" /> Important Dates
          </p>
          <p className="mt-1 text-sm font-black text-[#0B2545]">15 Dec 2026 – 15 Jan 2027</p>
          <p className="text-[11px] font-bold text-rose-700">Last Date 11 PM · Exam: 7th Feb 2027</p>
        </div>

        <div className="rounded-2xl border border-amber-200 bg-white p-3">
          <p className="flex items-center gap-1.5 text-[11px] font-bold text-slate-500">
            <BookOpen className="h-3.5 w-3.5 text-[#EA580C]" /> Exam Pattern
          </p>
          <p className="mt-1 text-sm font-black text-[#0B2545]">100 MCQs · 100 Marks · 120 Min</p>
          <p className="text-[11px] font-medium text-slate-600">OMR Bilingual (Hindi/Eng) · No Negative Marking</p>
        </div>

        <div className="rounded-2xl border border-purple-200 bg-white p-3">
          <p className="flex items-center gap-1.5 text-[11px] font-bold text-slate-500">
            <IndianRupee className="h-3.5 w-3.5 text-[#7C3AED]" /> Form Fee &amp; Prizes
          </p>
          <p className="mt-1 text-sm font-black text-[#0B2545]">₹ 400 (GST Inclusive)</p>
          <p className="text-[11px] font-medium text-slate-600">Top 10 Rankers awarded at every level</p>
        </div>
      </div>

      {/* Action Buttons Row */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 sm:px-6">
        <div className="flex flex-wrap items-center gap-2.5">
          <a
            href={GROW_INDIA_SCHOLARSHIP_PDF_URL}
            target="_blank"
            rel="noopener noreferrer"
            download="GROW_INDIA_Shourya_Pratibha_Pariksha_2027.pdf"
            className="inline-flex items-center gap-2 rounded-full bg-[#B91C1C] px-4 py-2 text-xs font-black text-white shadow-sm transition hover:bg-[#991B1B]"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Download Official Bulletin PDF (5 Pages)</span>
          </a>

          <button
            type="button"
            onClick={() => setExpanded((prev) => !prev)}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-[#0B2545]/25 bg-slate-50 px-4 py-2 text-xs font-extrabold text-[#0B2545] transition hover:bg-slate-100"
          >
            <FileText className="h-3.5 w-3.5 text-[#312E81]" />
            <span>{expanded ? 'विज्ञापन संक्षिप्त करें' : 'पूरा विज्ञापन एवं विवरण देखें (Full Advertisement)'}</span>
            {expanded ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
          </button>

          {onApply && (
            <button
              type="button"
              onClick={onApply}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-gradient-to-r from-[#2E1065] via-[#5B21B6] to-[#087A35] px-5 py-2 text-xs font-black text-white shadow-sm transition hover:brightness-105"
            >
              <span>Apply Online Now</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        <a
          href="tel:9424487905"
          className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-600 hover:text-[#087A35]"
        >
          <Phone className="h-3.5 w-3.5 text-[#087A35]" />
          <span>Helpline / WhatsApp: 9424487905</span>
        </a>
      </div>

      {/* Expandable Full Advertisement Poster Layout */}
      {expanded && (
        <div className="space-y-5 border-t border-slate-200 bg-slate-50/70 px-5 py-5 text-xs leading-relaxed text-slate-700 sm:px-6">
          {/* 1. Level of Exam & Age Criteria */}
          <div className="rounded-2xl border border-slate-200 bg-white p-4">
            <h3 className="inline-flex items-center gap-2 text-sm font-black text-[#0B2545]">
              <GraduationCap className="h-4 w-4 text-[#312E81]" />
              1. Level of Exam &amp; Age Criteria
            </h3>
            <div className="mt-2.5 overflow-x-auto">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="bg-[#0B2545] text-white">
                    <th className="border border-slate-200 px-3 py-2">Level</th>
                    <th className="border border-slate-200 px-3 py-2">Grade / Class Criteria</th>
                    <th className="border border-slate-200 px-3 py-2">Date of Birth (Age Criteria)</th>
                  </tr>
                </thead>
                <tbody>
                  <tr className="bg-white">
                    <td className="border border-slate-200 px-3 py-2 font-black text-emerald-700">Basic (Level 1)</td>
                    <td className="border border-slate-200 px-3 py-2 font-semibold">Students studying in Class 3rd, 4th &amp; 5th</td>
                    <td className="border border-slate-200 px-3 py-2">1st April 2015 to 31st March 2017</td>
                  </tr>
                  <tr className="bg-slate-50/70">
                    <td className="border border-slate-200 px-3 py-2 font-black text-indigo-700">Medium (Level 2)</td>
                    <td className="border border-slate-200 px-3 py-2 font-semibold">Students studying in Class 6th, 7th &amp; 8th</td>
                    <td className="border border-slate-200 px-3 py-2">1st April 2012 to 31st March 2014</td>
                  </tr>
                  <tr className="bg-white">
                    <td className="border border-slate-200 px-3 py-2 font-black text-purple-700">Advanced (Level 3)</td>
                    <td className="border border-slate-200 px-3 py-2 font-semibold">Students studying in Class 9th &amp; 10th</td>
                    <td className="border border-slate-200 px-3 py-2">1st April 2011 to 31st March 2012</td>
                  </tr>
                </tbody>
              </table>
            </div>
            <p className="mt-2 text-[11px] font-semibold text-amber-800">
              Note: Age will be verified by Birth Certificate and Aadhaar Card (same date of birth required in both documents).
            </p>
          </div>

          {/* 2. Exam Pattern & Syllabus */}
          <div className="grid gap-4 md:grid-cols-2">
            <div className="rounded-2xl border border-slate-200 bg-white p-4">
              <h3 className="text-sm font-black text-[#0B2545]">2A. Exam Pattern — Level 1 (Class 3–5)</h3>
              <table className="mt-2 w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="bg-emerald-700 text-white">
                    <th className="border border-slate-200 px-2.5 py-1.5">Subject</th>
                    <th className="border border-slate-200 px-2.5 py-1.5 text-center">Questions</th>
                    <th className="border border-slate-200 px-2.5 py-1.5 text-center">Marks</th>
                  </tr>
                </thead>
                <tbody>
                  <tr><td className="border border-slate-200 px-2.5 py-1.5">1. Mathematics</td><td className="border border-slate-200 px-2.5 py-1.5 text-center">25</td><td className="border border-slate-200 px-2.5 py-1.5 text-center">25</td></tr>
                  <tr className="bg-slate-50"><td className="border border-slate-200 px-2.5 py-1.5">2. Reasoning</td><td className="border border-slate-200 px-2.5 py-1.5 text-center">25</td><td className="border border-slate-200 px-2.5 py-1.5 text-center">25</td></tr>
                  <tr><td className="border border-slate-200 px-2.5 py-1.5">3. Static General Knowledge</td><td className="border border-slate-200 px-2.5 py-1.5 text-center">20</td><td className="border border-slate-200 px-2.5 py-1.5 text-center">20</td></tr>
                  <tr className="bg-slate-50"><td className="border border-slate-200 px-2.5 py-1.5">4. English</td><td className="border border-slate-200 px-2.5 py-1.5 text-center">15</td><td className="border border-slate-200 px-2.5 py-1.5 text-center">15</td></tr>
                  <tr><td className="border border-slate-200 px-2.5 py-1.5">5. Hindi</td><td className="border border-slate-200 px-2.5 py-1.5 text-center">15</td><td className="border border-slate-200 px-2.5 py-1.5 text-center">15</td></tr>
                  <tr className="bg-emerald-50 font-black text-[#0B2545]"><td className="border border-slate-200 px-2.5 py-1.5">Total</td><td className="border border-slate-200 px-2.5 py-1.5 text-center">100</td><td className="border border-slate-200 px-2.5 py-1.5 text-center">100</td></tr>
                </tbody>
              </table>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-4">
              <h3 className="text-sm font-black text-[#0B2545]">2B. Exam Pattern — Level 2 &amp; 3 (Class 6–10)</h3>
              <table className="mt-2 w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="bg-[#312E81] text-white">
                    <th className="border border-slate-200 px-2.5 py-1.5">Subject</th>
                    <th className="border border-slate-200 px-2.5 py-1.5 text-center">Questions</th>
                    <th className="border border-slate-200 px-2.5 py-1.5 text-center">Marks</th>
                  </tr>
                </thead>
                <tbody>
                  <tr><td className="border border-slate-200 px-2.5 py-1.5">1. Mathematics</td><td className="border border-slate-200 px-2.5 py-1.5 text-center">25</td><td className="border border-slate-200 px-2.5 py-1.5 text-center">25</td></tr>
                  <tr className="bg-slate-50"><td className="border border-slate-200 px-2.5 py-1.5">2. Reasoning</td><td className="border border-slate-200 px-2.5 py-1.5 text-center">25</td><td className="border border-slate-200 px-2.5 py-1.5 text-center">25</td></tr>
                  <tr><td className="border border-slate-200 px-2.5 py-1.5">3. Science</td><td className="border border-slate-200 px-2.5 py-1.5 text-center">20</td><td className="border border-slate-200 px-2.5 py-1.5 text-center">20</td></tr>
                  <tr className="bg-slate-50"><td className="border border-slate-200 px-2.5 py-1.5">4. English</td><td className="border border-slate-200 px-2.5 py-1.5 text-center">15</td><td className="border border-slate-200 px-2.5 py-1.5 text-center">15</td></tr>
                  <tr><td className="border border-slate-200 px-2.5 py-1.5">5. Hindi</td><td className="border border-slate-200 px-2.5 py-1.5 text-center">15</td><td className="border border-slate-200 px-2.5 py-1.5 text-center">15</td></tr>
                  <tr className="bg-indigo-50 font-black text-[#0B2545]"><td className="border border-slate-200 px-2.5 py-1.5">Total</td><td className="border border-slate-200 px-2.5 py-1.5 text-center">100</td><td className="border border-slate-200 px-2.5 py-1.5 text-center">100</td></tr>
                </tbody>
              </table>
            </div>
          </div>

          {/* 3. Prize List for Rank Achievers (Each Level) */}
          <div className="rounded-2xl border border-amber-200 bg-white p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="inline-flex items-center gap-2 text-sm font-black text-[#0B2545]">
                <Award className="h-4 w-4 text-amber-600" />
                3. Prize List for Rank Achievers (Each Level — Basic, Medium &amp; Advanced)
              </h3>
              <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-extrabold text-emerald-800">
                Syllabus: As per NCERT Books
              </span>
            </div>
            <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-5">
              {PRIZE_ROWS.map((p, idx) => (
                <div
                  key={p.rank}
                  className={`rounded-xl border p-2.5 text-center ${
                    idx === 0
                      ? 'border-amber-300 bg-amber-50'
                      : idx < 3
                        ? 'border-indigo-200 bg-indigo-50/50'
                        : 'border-slate-200 bg-slate-50/60'
                  }`}
                >
                  <p className="text-[11px] font-bold text-slate-500">{p.rank}</p>
                  <p className="mt-0.5 text-xs font-black text-[#0B2545]">{p.amount}</p>
                </div>
              ))}
            </div>
          </div>

          {/* 4. Important Rules & Official Contact */}
          <div className="rounded-2xl border border-emerald-200 bg-emerald-50/60 p-4">
            <ul className="grid gap-1.5 sm:grid-cols-2">
              <li className="flex items-start gap-2"><CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#087A35]" /> <span><strong>Duration &amp; Mode:</strong> 120 Minutes, Paper-Pencil on OMR Answer Sheets (Centre as per Admit Card).</span></li>
              <li className="flex items-start gap-2"><CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#087A35]" /> <span><strong>Medium &amp; Marking:</strong> Bilingual (Hindi &amp; English), 1 mark per correct answer, <strong>No Negative Marking</strong>.</span></li>
              <li className="flex items-start gap-2"><CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#087A35]" /> <span><strong>Dates:</strong> Notification 30 Nov 2026 · Start 15 Dec 2026 · Last Date 15 Jan 2027 (11:00 PM) · Exam 7 Feb 2027.</span></li>
              <li className="flex items-start gap-2"><CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#087A35]" /> <span><strong>Official Portal &amp; Support:</strong> www.growindiango.org · growindia.ngo@gmail.com · WhatsApp: 9424487905</span></li>
            </ul>
          </div>
        </div>
      )}
    </section>
  );
};
