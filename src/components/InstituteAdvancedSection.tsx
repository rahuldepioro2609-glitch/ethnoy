import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  BarChart3,
  CalendarDays,
  CheckCircle2,
  ClipboardCheck,
  ExternalLink,
  FileText,
  MonitorPlay,
} from 'lucide-react';
import {
  buildInstituteDashboardStats,
  type DashboardRow,
  type SectionState,
} from '../utils/instituteDashboard';
import { AdmitCardsPanel } from './workspace/AdmitCardsPanel';
import { ApplicationsPanel } from './workspace/ApplicationsPanel';
import { AttendanceSection } from './workspace/attendance/AttendanceSection';
import { ExamManagementPanel } from './workspace/ExamManagementPanel';
import { InterviewsPanel } from './workspace/InterviewsPanel';
import { QuestionBankSection } from './workspace/QuestionBankSection';
import { ReportsPanel } from './workspace/ReportsPanel';
import { RecordsSection } from './workspace/records/RecordsSection';
import { TrainingPanel } from './workspace/TrainingPanel';

export type InstituteAdvancedSectionId =
  | 'institute-exam-management'
  | 'institute-applications'
  | 'institute-admit-cards'
  | 'institute-question-bank'
  | 'institute-cbt-center'
  | 'institute-results'
  | 'institute-reports'
  | 'institute-attendance'
  | 'institute-interviews'
  | 'institute-training';

interface InstituteAdvancedSectionProps {
  sectionId: InstituteAdvancedSectionId;
  centerCode: string;
  forms: DashboardRow[];
  checkins: DashboardRow[];
  summary: unknown;
  workspaceState: SectionState;
  checkinsState: SectionState;
  onCreateForm: () => void;
  onOpenCheckins: () => void;
}

const text = (value: unknown, fallback = '—'): string =>
  typeof value === 'string' && value.trim() ? value : fallback;

const statusTone = (value: unknown): string => {
  const status = text(value, 'pending').toLowerCase();
  if (status === 'approved' || status === 'verified' || status === 'admitted') return 'bg-emerald-50 text-emerald-800';
  if (status === 'rejected' || status === 'flagged') return 'bg-rose-50 text-rose-800';
  return 'bg-amber-50 text-amber-800';
};

const dateLabel = (value: unknown): string => {
  if (typeof value !== 'string' && typeof value !== 'number') return '—';
  const time = new Date(value).getTime();
  return Number.isFinite(time) ? new Date(time).toLocaleDateString('en-IN') : '—';
};


const Card: React.FC<React.PropsWithChildren<{ className?: string }>> = ({ children, className = '' }) => (
  <section className={`rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6 ${className}`}>
    {children}
  </section>
);

const StatusPill: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <span className="inline-flex rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-bold text-slate-700">{children}</span>
);

const Metric: React.FC<{ label: string; value: string | number; detail: string; icon: typeof FileText }> = ({ label, value, detail, icon: Icon }) => (
  <article className="rounded-xl border border-slate-200 bg-white p-4">
    <div className="flex items-start justify-between gap-3">
      <div><p className="text-xs font-semibold text-slate-500">{label}</p><p className="mt-2 text-2xl font-black tracking-tight text-eltnoy-navy-800">{value}</p><p className="mt-1 text-xs text-slate-500">{detail}</p></div>
      <span className="grid h-10 w-10 place-items-center rounded-xl bg-blue-50 text-blue-700"><Icon className="h-5 w-5" /></span>
    </div>
  </article>
);

export const InstituteAdvancedSection: React.FC<InstituteAdvancedSectionProps> = ({
  sectionId,
  centerCode,
  forms,
  checkins,
  summary,
  workspaceState,
  checkinsState,
  onCreateForm,
  onOpenCheckins,
}) => {
  // Exam Management: whether the Create Examination wizard is open (the listings card is hidden meanwhile).
  const [wizardOpen, setWizardOpen] = useState(false);
  const stats = useMemo(() => buildInstituteDashboardStats({
    summary,
    forms,
    checkins,
    workspaceState,
    checkinsState,
  }), [summary, forms, checkins, workspaceState, checkinsState]);

  // D-02: Institutes prepare drafts here; ELTNOY approves and publishes.
  if (sectionId === 'institute-admit-cards') return <AdmitCardsPanel />;
  if (sectionId === 'institute-results') return <RecordsSection />;
  if (sectionId === 'institute-question-bank') return <QuestionBankSection />;
  if (sectionId === 'institute-interviews') return <InterviewsPanel />;
  if (sectionId === 'institute-training') return <TrainingPanel />;

  if (sectionId === 'institute-exam-management') {
    const approved = forms.filter((row) => text(row.status, '').toLowerCase() === 'approved').length;
    const pending = forms.filter((row) => text(row.status, '').toLowerCase() === 'pending').length;
    const rejected = forms.filter((row) => text(row.status, '').toLowerCase() === 'rejected').length;
    // Examinations (the Create Examination wizard) come first. Public listings are a separate, older workflow
    // (institute_forms with an external link) and stay below; their counts sit in their own card, not in a second
    // metric row, and the card is hidden while the wizard is open.
    return (
      <div className="space-y-5">
        <ExamManagementPanel onWizardOpenChange={setWizardOpen} />
        {!wizardOpen && (
          <Card>
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="text-lg font-extrabold text-eltnoy-navy-800">Public listings</h2>
                <p className="mt-1 text-sm text-slate-600">Exam and recruitment listings with an external application link, submitted for ELTNOY review before they appear on the public website.</p>
                <p className="mt-2 flex flex-wrap gap-2 text-xs font-bold" aria-label="Listing counts">
                  <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-emerald-800">Approved {workspaceState === 'success' ? approved : '—'}</span>
                  <span className="rounded-full bg-amber-50 px-2.5 py-1 text-amber-800">Under review {workspaceState === 'success' ? pending : '—'}</span>
                  <span className="rounded-full bg-rose-50 px-2.5 py-1 text-rose-800">Returned {workspaceState === 'success' ? rejected : '—'}</span>
                </p>
              </div>
              <button type="button" onClick={onCreateForm} className="inline-flex items-center gap-2 rounded-lg border border-brand-700 bg-white px-4 py-2.5 text-sm font-bold text-brand-800 hover:bg-brand-50"><FileText className="h-4 w-4" /> Create listing</button>
            </div>
            {workspaceState === 'loading' ? <p role="status" className="mt-5 rounded-xl bg-slate-50 p-5 text-sm text-slate-600">Loading organisation listings…</p>
              : workspaceState === 'error' ? <p role="alert" className="mt-5 rounded-xl bg-rose-50 p-5 text-sm text-rose-800">Organisation listings could not be loaded. Use Refresh and try again.</p>
                : forms.length ? <div className="mt-5 overflow-x-auto"><table className="w-full min-w-[620px] text-left text-sm"><thead className="bg-slate-50 text-xs uppercase text-slate-500"><tr><th className="p-3">Listing</th><th className="p-3">Type</th><th className="p-3">Submitted</th><th className="p-3">Review status</th></tr></thead><tbody className="divide-y divide-slate-100">{forms.map((row) => <tr key={text(row.id, `${text(row.title)}-${text(row.created_at)}`)}><td className="p-3 font-bold text-slate-900">{text(row.title)}</td><td className="p-3 text-slate-600">{row.form_type === 'teacher_recruitment' ? 'Teacher recruitment' : 'Exam application'}</td><td className="p-3 text-slate-600">{dateLabel(row.created_at)}</td><td className="p-3"><span className={`rounded-full px-2.5 py-1 text-xs font-bold capitalize ${statusTone(row.status)}`}>{text(row.status, 'pending')}</span></td></tr>)}</tbody></table></div>
                  : <p className="mt-5 rounded-xl border border-dashed border-slate-300 bg-slate-50 p-6 text-sm text-slate-600">No organisation listings have been submitted yet.</p>}
            <p className="mt-4 rounded-lg bg-blue-50 p-3 text-xs leading-5 text-blue-900">These are organisation public listings, not ELTNOY’s exam schedule or exam-paper controls. ELTNOY approves each listing before publishing it.</p>
          </Card>
        )}
      </div>
    );
  }

  if (sectionId === 'institute-applications') {
    const publishedForms = forms.filter((row) => text(row.status, '').toLowerCase() === 'approved');
    return (
      <div className="space-y-5">
        <ApplicationsPanel />
        <Card>
          <div className="flex items-start gap-3"><span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-blue-50 text-blue-700"><ExternalLink className="h-5 w-5" /></span><div><h2 className="text-lg font-extrabold text-eltnoy-navy-800">Published application links</h2><p className="mt-1 text-sm leading-6 text-slate-600">ELTNOY displays your approved listing. Candidates apply on the external link or through the contact process your institute provides; record the applications you receive above to review them.</p></div></div>
        </Card>
        {workspaceState === 'loading' ? <p role="status" className="rounded-xl bg-white p-5 text-sm text-slate-600">Loading published listings…</p>
          : workspaceState === 'error' ? <p role="alert" className="rounded-xl bg-rose-50 p-5 text-sm text-rose-800">Published listings could not be loaded. Use Refresh and try again.</p>
            : publishedForms.length ? <div className="grid gap-4 xl:grid-cols-2">{publishedForms.map((row) => <Card key={text(row.id, `${text(row.title)}-${text(row.created_at)}`)} className="p-5"><div className="flex items-start justify-between gap-3"><div><StatusPill>Public</StatusPill><h3 className="mt-3 text-base font-extrabold text-eltnoy-navy-800">{text(row.title)}</h3><p className="mt-1 text-xs text-slate-500">{row.form_type === 'teacher_recruitment' ? 'Teacher recruitment' : 'Exam application'} · Deadline {dateLabel(row.application_deadline)}</p></div><ExternalLink className="mt-1 h-4 w-4 shrink-0 text-blue-700" /></div><p className="mt-3 line-clamp-3 text-sm leading-6 text-slate-600">{text(row.description, 'No listing description provided.')}</p>{typeof row.external_url === 'string' && row.external_url ? <a href={row.external_url} target="_blank" rel="noreferrer" className="mt-4 inline-flex items-center gap-2 text-sm font-bold text-blue-800 hover:underline">Open application link <ArrowRight className="h-4 w-4" /></a> : <p className="mt-4 text-xs text-amber-800">No external application link was supplied for this listing.</p>}</Card>)}</div>
              : <Card><p className="text-sm text-slate-600">No approved application listings are currently available.</p></Card>}
      </div>
    );
  }

  if (sectionId === 'institute-cbt-center') {
    return (
      <div className="grid gap-5 xl:grid-cols-[1.4fr_0.8fr]">
        <Card>
          <div className="flex items-start gap-3"><span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-blue-50 text-blue-700"><MonitorPlay className="h-5 w-5" /></span><div><h2 className="text-lg font-extrabold text-eltnoy-navy-800">Center operations</h2><p className="mt-1 text-sm text-slate-600">Your assigned center code is <strong className="font-mono text-slate-900">{centerCode || '—'}</strong>.</p></div></div>
          <div className="mt-5 grid gap-3 sm:grid-cols-2"><div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4"><p className="text-xs font-bold uppercase tracking-wide text-brand-800">Available now</p><p className="mt-2 font-extrabold text-brand-950">Candidate check-in</p><p className="mt-1 text-sm leading-5 text-brand-900">Verify the application number and date of birth for candidates assigned to this center, then record the entry status.</p></div><div className="rounded-xl border border-amber-200 bg-amber-50 p-4"><p className="text-xs font-bold uppercase tracking-wide text-amber-800">Not connected</p><p className="mt-2 font-extrabold text-amber-950">Live CBT monitoring</p><p className="mt-1 text-sm leading-5 text-amber-900">The organisation portal does not expose live exam sessions, rooms, or proctor incident controls.</p></div></div>
          <button type="button" onClick={onOpenCheckins} className="mt-5 inline-flex items-center gap-2 rounded-lg bg-blue-900 px-4 py-2.5 text-sm font-bold text-white hover:bg-blue-800"><ClipboardCheck className="h-4 w-4" /> Open candidate check-in <ArrowRight className="h-4 w-4" /></button>
        </Card>
        <Card><h2 className="text-lg font-extrabold text-eltnoy-navy-800">Access boundary</h2><p className="mt-2 text-sm leading-6 text-slate-600">Only candidates whose admit card has this center code can be checked in. Exam session control and candidate answer data remain outside this organisation workspace.</p><div className="mt-4 rounded-lg bg-slate-50 p-3 text-xs leading-5 text-slate-600">If your center assignment is incorrect, contact ELTNOY support before exam day.</div></Card>
      </div>
    );
  }

  if (sectionId === 'institute-reports') {
    const metrics = [
      { label: 'Approved listings', value: stats.forms?.approved ?? '—', icon: CheckCircle2 },
      { label: 'Listings under review', value: stats.forms?.pending ?? '—', icon: FileText },
      { label: 'Recorded check-ins', value: stats.checkins?.total ?? '—', icon: ClipboardCheck },
    ];
    const monthValues = stats.checkins?.months ?? [];
    const max = Math.max(1, ...monthValues.map((month) => month.value));
    return (
      <div className="space-y-5">
        <div className="grid gap-3 sm:grid-cols-3">{metrics.map((metric) => <Metric key={metric.label} label={metric.label} value={metric.value} detail="From institute workspace records" icon={metric.icon} />)}</div>
        <Card>
          <div className="flex items-start justify-between gap-3"><div><h2 className="flex items-center gap-2 text-lg font-extrabold text-eltnoy-navy-800"><BarChart3 className="h-5 w-5 text-blue-700" /> Check-in trend</h2><p className="mt-1 text-sm text-slate-500">Recorded candidate check-ins by month, based on the organisation workspace summary.</p></div><StatusPill>Live records</StatusPill></div>
          {workspaceState === 'loading' || checkinsState === 'loading' ? <p role="status" className="mt-5 rounded-xl bg-slate-50 p-5 text-sm text-slate-600">Loading report data…</p>
            : workspaceState === 'error' || checkinsState === 'error' ? <p role="alert" className="mt-5 rounded-xl bg-rose-50 p-5 text-sm text-rose-800">Report data could not be loaded. Use Refresh and try again.</p>
              : <div className="mt-6 grid h-56 grid-cols-6 items-end gap-3 border-b border-slate-200 px-2">{monthValues.map((month) => <div key={month.key} className="flex h-full flex-col items-center justify-end gap-2"><span className="text-xs font-bold text-slate-700">{month.value}</span><div className="w-full max-w-14 rounded-t-md bg-blue-600" style={{ height: `${Math.max(month.value > 0 ? 8 : 2, (month.value / max) * 70)}%` }} /><span className="pb-2 text-[11px] text-slate-500">{new Date(`${month.key}-01T00:00:00Z`).toLocaleDateString('en-IN', { month: 'short', timeZone: 'UTC' })}</span></div>)}</div>}
          <p className="mt-4 text-xs leading-5 text-slate-500">These figures cover organisation listings and assigned-center check-ins. Workspace records are below. Fee collections and report downloads are not available.</p>
        </Card>
        <ReportsPanel />
      </div>
    );
  }

  if (sectionId === 'institute-attendance') return <AttendanceSection onOpenCheckins={onOpenCheckins} />;

  // Every section above has a real panel; an unknown id renders nothing.
  return null;
};
