import React, { useMemo, useState } from 'react';
import {
  Award,
  BarChart3,
  BookOpen,
  Globe,
  Lock,
  Search,
  Sparkles,
  Users,
} from 'lucide-react';
import type {
  McqChannelProfile,
  McqExamAnalyticsRow,
  McqExamAnalyticsSummary,
  McqMartBankItem,
} from './types';
import { printStudentCertificate } from './mcqFormats';

export interface McqMartViewProps {
  channel: McqChannelProfile | null;
  teacherName: string;
  banks: McqMartBankItem[];
  onOpenBankInEditor?: (bankId: string) => void;
}

export const McqMartView: React.FC<McqMartViewProps> = ({
  channel,
  teacherName,
  banks,
  onOpenBankInEditor,
}) => {
  const [selectedSubject, setSelectedSubject] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState('');

  const subjects = useMemo(
    () => Array.from(new Set(banks.map((b) => b.subject).filter(Boolean))),
    [banks],
  );

  const filteredBanks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return banks.filter((b) => {
      if (selectedSubject !== 'ALL' && b.subject !== selectedSubject) return false;
      if (!q) return true;
      return (
        b.name.toLowerCase().includes(q) ||
        b.subject.toLowerCase().includes(q) ||
        b.examLevel.toLowerCase().includes(q) ||
        b.academyName.toLowerCase().includes(q)
      );
    });
  }, [banks, selectedSubject, searchQuery]);

  const academyName = channel?.channelName || teacherName || 'Your Coaching Academy';

  return (
    <div className="space-y-5">
      {/* Academy Publicity Banner (Matches voice requirement: Banner + Logo + Teacher Photo + Academy Info) */}
      <div className="relative overflow-hidden rounded-3xl bg-gradient-to-r from-[#0B1942] via-[#1E1B4B] to-[#312E81] p-6 text-white shadow-md">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            {channel?.logoUrl ? (
              <img
                src={channel.logoUrl}
                alt={academyName}
                className="h-16 w-16 rounded-2xl border-2 border-white/30 bg-white object-cover shadow-md"
              />
            ) : (
              <div className="grid h-16 w-16 place-items-center rounded-2xl border-2 border-white/25 bg-white/10 text-xl font-black">
                {academyName.slice(0, 2).toUpperCase()}
              </div>
            )}
            <div>
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-400/20 px-2.5 py-0.5 text-[10px] font-black uppercase tracking-wider text-emerald-200">
                <Sparkles className="h-3 w-3" /> MCQ Mart Storefront
              </span>
              <h1 className="mt-1 text-xl font-black">{academyName}</h1>
              <p className="text-xs text-indigo-200">
                {channel?.tagline || `Educator: ${teacherName} · Subject-wise Test Banks, Mock Tests & PYQs`}
              </p>
            </div>
          </div>

          <div className="rounded-2xl border border-white/15 bg-white/10 px-4 py-2.5 text-right backdrop-blur-xs">
            <p className="text-[10px] font-bold uppercase tracking-wider text-indigo-200">Student Mart Pass</p>
            <p className="text-sm font-black text-emerald-300">₹100 = 500 Public Tests</p>
            <p className="text-[10px] text-indigo-100">{banks.length} Published Banks Live</p>
          </div>
        </div>
      </div>

      {/* Search & Subject Folder Pills */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-3">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setSelectedSubject('ALL')}
            className={`rounded-xl px-3 py-1.5 text-xs font-extrabold cursor-pointer ${
              selectedSubject === 'ALL' ? 'bg-[#0B1942] text-white' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            All Subjects ({banks.length})
          </button>
          {subjects.map((subj) => (
            <button
              key={subj}
              type="button"
              onClick={() => setSelectedSubject(subj)}
              className={`rounded-xl px-3 py-1.5 text-xs font-extrabold cursor-pointer ${
                selectedSubject === subj ? 'bg-[#6D28D9] text-white' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              {subj}
            </button>
          ))}
        </div>

        <div className="relative min-w-[220px]">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
          <input
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search test banks or exams..."
            className="w-full rounded-xl border border-slate-200 py-1.5 pl-8 pr-3 text-xs"
          />
        </div>
      </div>

      {/* Published Subject-Wise Banks Grid */}
      {filteredBanks.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-slate-300 bg-white p-10 text-center space-y-2">
          <BookOpen className="mx-auto h-9 w-9 text-slate-300" />
          <p className="text-sm font-black text-[#0B1942]">No Published Banks in MCQ Mart Yet</p>
          <p className="text-xs text-slate-500">
            Open any folder in Question Bank and click &ldquo;Publish to MCQ Mart&rdquo; to display it here for students.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {filteredBanks.map((bank) => (
            <div key={bank.id} className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-4 shadow-xs hover:border-purple-300 transition">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="rounded-full bg-purple-100 px-2.5 py-0.5 text-[10px] font-black text-[#231059]">
                    {bank.subject}
                  </span>
                  <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-600">
                    {bank.visibility === 'private' ? <Lock className="h-3 w-3" /> : <Globe className="h-3 w-3" />}
                    {bank.visibility === 'private' ? 'Private Link' : 'Public Mart'}
                  </span>
                </div>
                <h3 className="mt-2.5 text-sm font-black text-[#0B1942]">{bank.name}</h3>
                <p className="mt-1 text-[11px] text-slate-500">
                  {bank.examLevel} · {bank.language} · {bank.questionCount} MCQs
                </p>
                <p className="mt-1 text-[11px] font-semibold text-indigo-700">By {bank.academyName}</p>
              </div>
              <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-2.5">
                <span className="text-xs font-black text-emerald-700">
                  {bank.distributionMode === 'free' || (bank.isFree && bank.pricePaise === 0)
                    ? 'FREE'
                    : bank.distributionMode === 'b2b'
                      ? `B2B · ${bank.b2bSharePercent ?? 40}%`
                      : bank.distributionMode === 'both'
                        ? `₹${Math.round(bank.pricePaise / 100)} · B2B ${bank.b2bSharePercent ?? 40}%`
                        : bank.pricePaise > 0
                          ? `₹${Math.round(bank.pricePaise / 100)}`
                          : bank.visibility === 'public'
                            ? 'Mart Pass / Free'
                            : 'FREE'}
                </span>
                {onOpenBankInEditor && (
                  <button
                    type="button"
                    onClick={() => onOpenBankInEditor(bank.id)}
                    className="rounded-xl bg-[#0B1942] px-3 py-1.5 text-[11px] font-extrabold text-white hover:bg-slate-800 cursor-pointer"
                  >
                    Manage Bank
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export interface ExamAnalyticsViewProps {
  academyName: string;
  summary: McqExamAnalyticsSummary | null;
  attempts: McqExamAnalyticsRow[];
  onRefresh: () => Promise<void>;
}

export const ExamAnalyticsView: React.FC<ExamAnalyticsViewProps> = ({
  academyName,
  summary,
  attempts,
  onRefresh,
}) => {
  const [folderFilter, setFolderFilter] = useState<'all' | 'private' | 'public'>('all');
  const [search, setSearch] = useState('');

  const filteredAttempts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return attempts.filter((a) => {
      if (folderFilter !== 'all' && a.visibility !== folderFilter) return false;
      if (!q) return true;
      return (
        a.studentName.toLowerCase().includes(q) ||
        a.studentEmail.toLowerCase().includes(q) ||
        a.testTitle.toLowerCase().includes(q)
      );
    });
  }, [attempts, folderFilter, search]);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-xl font-black text-[#0B1942]">
            <BarChart3 className="h-5 w-5 text-[#6D28D9]" /> Exam Analytics &amp; Student Certificates
          </h1>
          <p className="text-xs text-slate-500">
            Track every student attempt across Private &amp; Public tests with marks, email ID, percentage, and instant Academy Certificates.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void onRefresh()}
          className="rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-extrabold text-[#0B1942] hover:bg-slate-50 cursor-pointer"
        >
          Refresh Analytics
        </button>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <p className="text-[11px] font-bold text-slate-500">Total Attempts</p>
          <p className="mt-1 text-2xl font-black text-[#0B1942]">{summary?.totalAttempts ?? 0}</p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <p className="flex items-center gap-1 text-[11px] font-bold text-slate-500">
            <Users className="h-3.5 w-3.5 text-[#6D28D9]" /> Unique Students
          </p>
          <p className="mt-1 text-2xl font-black text-[#6D28D9]">{summary?.uniqueStudents ?? 0}</p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <p className="text-[11px] font-bold text-slate-500">Average Score</p>
          <p className="mt-1 text-2xl font-black text-emerald-700">{summary?.avgPercentage ?? 0}%</p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <p className="text-[11px] font-bold text-slate-500">Highest Score</p>
          <p className="mt-1 text-2xl font-black text-blue-700">{summary?.highestPercentage ?? 0}%</p>
        </div>
      </div>

      {/* Private Tests vs Public Tests Folder Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-3">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setFolderFilter('all')}
            className={`rounded-xl px-3.5 py-1.5 text-xs font-extrabold cursor-pointer ${
              folderFilter === 'all' ? 'bg-[#0B1942] text-white' : 'bg-slate-100 text-slate-700'
            }`}
          >
            All Tests ({attempts.length})
          </button>
          <button
            type="button"
            onClick={() => setFolderFilter('private')}
            className={`inline-flex items-center gap-1 rounded-xl px-3.5 py-1.5 text-xs font-extrabold cursor-pointer ${
              folderFilter === 'private' ? 'bg-[#2563EB] text-white' : 'bg-slate-100 text-slate-700'
            }`}
          >
            <Lock className="h-3.5 w-3.5" /> Private Tests ({summary?.privateAttempts ?? 0})
          </button>
          <button
            type="button"
            onClick={() => setFolderFilter('public')}
            className={`inline-flex items-center gap-1 rounded-xl px-3.5 py-1.5 text-xs font-extrabold cursor-pointer ${
              folderFilter === 'public' ? 'bg-emerald-600 text-white' : 'bg-slate-100 text-slate-700'
            }`}
          >
            <Globe className="h-3.5 w-3.5" /> Public Tests ({summary?.publicAttempts ?? 0})
          </button>
        </div>

        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search student name, email, or test..."
          className="min-w-[220px] rounded-xl border border-slate-200 px-3 py-1.5 text-xs"
        />
      </div>

      {/* Attempts Table */}
      <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white">
        {filteredAttempts.length === 0 ? (
          <div className="p-10 text-center text-xs text-slate-500">
            No student attempts recorded in this folder yet. Share a test link or publish a test series to see live reports here.
          </div>
        ) : (
          <table className="w-full min-w-[680px] text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-black uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">Student</th>
                <th className="px-4 py-3">Test</th>
                <th className="px-4 py-3">Type</th>
                <th className="px-4 py-3">Marks</th>
                <th className="px-4 py-3">%</th>
                <th className="px-4 py-3">Date</th>
                <th className="px-4 py-3 text-right">Certificate</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredAttempts.map((row) => (
                <tr key={row.id} className="hover:bg-slate-50/70">
                  <td className="px-4 py-3">
                    <p className="font-black text-[#0B1942]">{row.studentName}</p>
                    <p className="text-[11px] text-slate-500">{row.studentEmail || '—'}</p>
                  </td>
                  <td className="px-4 py-3">
                    <p className="font-bold text-slate-800">{row.testTitle}</p>
                    <p className="text-[10px] text-slate-500">{row.subject}</p>
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-black ${
                        row.visibility === 'private' ? 'bg-blue-100 text-blue-800' : 'bg-emerald-100 text-emerald-800'
                      }`}
                    >
                      {row.visibility === 'private' ? 'Private' : 'Public'}
                    </span>
                  </td>
                  <td className="px-4 py-3 font-black text-[#0B1942]">
                    {row.marksObtained} / {row.maxMarks}
                  </td>
                  <td className="px-4 py-3">
                    <span className="rounded-lg bg-emerald-50 px-2 py-0.5 font-black text-emerald-700">
                      {row.percentage}%
                    </span>
                  </td>
                  <td className="px-4 py-3 text-[11px] text-slate-500">
                    {new Date(row.createdAt).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <button
                      type="button"
                      onClick={() =>
                        printStudentCertificate({
                          academyName: academyName || 'MCQCast Academy',
                          studentName: row.studentName,
                          studentEmail: row.studentEmail,
                          testTitle: row.testTitle,
                          marksObtained: row.marksObtained,
                          maxMarks: row.maxMarks,
                          percentage: row.percentage,
                          correctCount: row.correctCount,
                          wrongCount: row.wrongCount,
                          skippedCount: row.skippedCount,
                          dateLabel: new Date(row.createdAt).toLocaleDateString('en-IN', {
                            day: '2-digit',
                            month: 'short',
                            year: 'numeric',
                          }),
                        })
                      }
                      className="inline-flex items-center gap-1 rounded-lg bg-[#6D28D9] px-2.5 py-1 text-[11px] font-extrabold text-white hover:bg-[#5B21B6] cursor-pointer"
                    >
                      <Award className="h-3.5 w-3.5" /> Certificate
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
};
