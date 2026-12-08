// Public homepage (ELTNOY Purple Design System, 2026-11-29). Layout follows the owner's reference; every figure is a
// live count of records the API returned, and every tile calls an existing action (no decorative links, no claims).
import React from 'react';
import {
  ArrowRight, Award, BadgeCheck, Bell, Briefcase, Building2, CalendarDays, CheckCircle2, ClipboardCheck,
  FileText, GraduationCap, HelpCircle, IdCard, LayoutGrid, Link2, MapPin, Megaphone, MessageSquare, MonitorPlay,
  School, ShieldCheck, Users, Video,
} from 'lucide-react';
import type { ExamItem, NoticeItem } from '../data/portalData';
import { DEFAULT_EXAM_TIME_ZONE, currentDateInTimeZone } from '../utils/examSchedule';
import { useLanguage } from '../utils/languageContext';

export interface PublicHomeProps {
  examinations: ExamItem[];
  notices: NoticeItem[];
  noticeLoadError: string | null;
  instituteListings: Record<string, unknown>[];
  filterExamId?: string;
  isAuthenticated: boolean;
  onOpenExamApply: (exam: ExamItem) => void;
  onOpenNotice: (notice: NoticeItem) => void;
  onOpenAdmitCard: () => void;
  onOpenResults: () => void;
  onOpenAnswerKey: () => void;
  onOpenMockExam: () => void;
  onOpenCenterLocator: () => void;
  onOpenGrievance: () => void;
  onCandidateEntry: () => void;
  onInstituteEntry: () => void;
  onNavigate: (path: string) => void;
}

const scrollTo = (id: string) => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' });
const str = (value: unknown) => (typeof value === 'string' ? value : '');

export const PublicHome: React.FC<PublicHomeProps> = (p) => {
  const { t } = useLanguage();
  const exams = p.filterExamId ? p.examinations.filter((exam) => exam.id === p.filterExamId) : p.examinations;
  const openExams = p.examinations.filter((exam) => exam.isButtonActive).length;
  // Live counts only (owner decision 2026-11-29): figures come from the records loaded on this page.
  const stats: Array<[number, string, React.ReactNode, () => void]> = [
    [p.examinations.length, t('Published examinations'), <ClipboardCheck key="a" className="h-6 w-6" />, () => scrollTo('exam-list')],
    [openExams, t('Open for applications'), <CheckCircle2 key="b" className="h-6 w-6" />, () => scrollTo('exam-list')],
    [p.instituteListings.length, t('Approved institute listings'), <Building2 key="c" className="h-6 w-6" />, () => scrollTo('exam-list')],
    [p.notices.length, t('Published notices'), <Bell key="d" className="h-6 w-6" />, () => scrollTo('public-notices')],
  ];
  const quick: Array<[string, React.ReactNode, () => void]> = [
    [t('Apply Online'), <FileText key="a" className="h-6 w-6" />, () => scrollTo('exam-list')],
    [t('Admit Card'), <IdCard key="b" className="h-6 w-6" />, p.onOpenAdmitCard],
    [t('Result'), <Award key="c" className="h-6 w-6" />, p.onOpenResults],
    [t('Answer Key'), <ClipboardCheck key="d" className="h-6 w-6" />, p.onOpenAnswerKey],
    [t('Practice Exam'), <MonitorPlay key="e" className="h-6 w-6" />, p.onOpenMockExam],
    [t('Exam Centre'), <MapPin key="f" className="h-6 w-6" />, p.onOpenCenterLocator],
    [t('Verify Certificate'), <BadgeCheck key="g" className="h-6 w-6" />, () => p.onNavigate('/verify-certificate')],
    [t('Exam Calendar'), <CalendarDays key="h" className="h-6 w-6" />, () => scrollTo('exam-list')],
  ];
  const services: Array<[string, React.ReactNode]> = [
    [t('Examination Management'), <ClipboardCheck key="a" className="h-6 w-6" />],
    [t('Applicants & Verification'), <Users key="b" className="h-6 w-6" />],
    [t('Admit Cards'), <IdCard key="c" className="h-6 w-6" />],
    [t('Question Bank & CBT'), <MonitorPlay key="d" className="h-6 w-6" />],
    [t('Results & Merit Lists'), <Award key="e" className="h-6 w-6" />],
    [t('Online Interview'), <Video key="f" className="h-6 w-6" />],
    [t('Online Training'), <GraduationCap key="g" className="h-6 w-6" />],
    [t('Attendance Management'), <CalendarDays key="h" className="h-6 w-6" />],
  ];
  const links: Array<[string, React.ReactNode, () => void]> = [
    [t('Track application status'), <ClipboardCheck key="a" className="h-4 w-4" />, p.onCandidateEntry],
    [t('Verify result / certificate'), <BadgeCheck key="b" className="h-4 w-4" />, () => p.onNavigate('/verify-certificate')],
    [t('Frequently asked questions'), <HelpCircle key="c" className="h-4 w-4" />, () => scrollTo('portal-faq')],
    [t('Grievance / support'), <MessageSquare key="d" className="h-4 w-4" />, p.onOpenGrievance],
    [t('Institute login'), <School key="e" className="h-4 w-4" />, p.onInstituteEntry],
  ];
  const today = (exam: ExamItem) => currentDateInTimeZone(new Date(), exam.timeZone || DEFAULT_EXAM_TIME_ZONE);

  return (
    <div className="bg-eltnoy-surface-muted">
      {/* Hero */}
      <section className="relative overflow-hidden bg-brand-950 text-white">
        <img
          src="/assets/eltnoy-hero-campus.jpg"
          alt=""
          aria-hidden="true"
          onError={(event) => { event.currentTarget.style.display = 'none'; }}
          className="pointer-events-none absolute inset-0 h-full w-full object-cover object-center opacity-45"
        />
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-brand-950/95 via-brand-900/85 to-brand-700/70" aria-hidden="true" />
        <div className="pointer-events-none absolute -right-24 -top-24 h-96 w-96 rounded-full bg-brand-400/20 blur-3xl" aria-hidden="true" />
        <div className="relative mx-auto grid max-w-[1440px] grid-cols-1 gap-8 px-4 py-10 sm:px-6 lg:grid-cols-[minmax(0,1fr)_340px] lg:px-8 lg:py-14">
          <div className="min-w-0">
            <p className="text-lg font-medium text-brand-100 sm:text-2xl">{t('Your gateway to')}</p>
            <h1 className="mt-1 text-3xl font-black leading-tight sm:text-4xl lg:text-5xl">{t('Exams, Recruitment, Admissions, Scholarships & Training')}</h1>
            <p className="mt-3 max-w-2xl text-base text-brand-100 sm:text-lg">{t('A trusted, digital and integrated platform for candidates and institutions.')}</p>
            <ul className="mt-5 flex flex-wrap gap-x-6 gap-y-2 text-sm font-semibold">
              {[t('Apply online'), t('Take exam'), t('Get result'), t('Build your career')].map((item) => <li key={item} className="flex items-center gap-2"><CheckCircle2 className="h-5 w-5 text-white" aria-hidden="true" />{item}</li>)}
            </ul>
            <div className="mt-7 flex flex-wrap gap-3">
              <button type="button" onClick={() => scrollTo('exam-list')} className="inline-flex items-center gap-2 rounded-xl bg-white px-6 py-3 text-base font-extrabold text-brand-800 shadow-lg hover:bg-brand-50">{t('Apply Now')}<ArrowRight className="h-5 w-5" aria-hidden="true" /></button>
              <button type="button" onClick={p.onInstituteEntry} className="inline-flex items-center gap-2 rounded-xl border-2 border-white/80 px-6 py-3 text-base font-bold text-white hover:bg-white/10">{t('Register as Institution')}<ArrowRight className="h-5 w-5" aria-hidden="true" /></button>
            </div>
          </div>
          <aside aria-label={t('Live figures')} className="self-center rounded-2xl bg-white p-4 text-eltnoy-navy-800 shadow-2xl">
            <ul className="divide-y divide-slate-100">
              {stats.map(([value, label, icon, run]) => (
                <li key={label}>
                  <button type="button" onClick={run} className="flex w-full items-center gap-4 rounded-xl py-3 px-1.5 text-left transition hover:bg-brand-50/60 cursor-pointer">
                    <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-brand-50 text-brand-700" aria-hidden="true">{icon}</span>
                    <div><p className="text-2xl font-black">{value.toLocaleString('en-IN')}</p><p className="text-sm font-semibold text-slate-600">{label}</p></div>
                  </button>
                </li>
              ))}
            </ul>
            <p className="mt-1 text-[11px] text-slate-500">{t('Live figures from published records.')}</p>
          </aside>
        </div>
      </section>

      <div className="mx-auto max-w-[1440px] space-y-6 px-4 pb-10 sm:px-6 lg:px-8">
        {/* Quick access */}
        <section aria-labelledby="quick-access-heading" className="relative -mt-6 rounded-3xl border border-brand-100 bg-white p-4 shadow-xl shadow-brand-900/5 sm:p-5">
          <div className="grid grid-cols-1 gap-3 lg:grid-cols-[150px_minmax(0,1fr)] lg:items-center">
            <h2 id="quick-access-heading" className="flex items-center gap-1 text-2xl font-black leading-tight text-brand-800">{t('Quick Access')}<ArrowRight className="h-5 w-5" aria-hidden="true" /></h2>
            <ul className="grid grid-cols-2 gap-2 sm:grid-cols-4 xl:grid-cols-8">
              {quick.map(([label, icon, run]) => (
                <li key={label}><button type="button" onClick={run} className="flex h-full w-full flex-col items-center justify-center gap-2 rounded-2xl border border-brand-100 bg-white px-2 py-4 text-center text-sm font-bold text-eltnoy-navy-800 shadow-sm transition hover:-translate-y-0.5 hover:border-brand-300 hover:shadow-md">
                  <span className="text-brand-700" aria-hidden="true">{icon}</span>{label}
                </button></li>
              ))}
            </ul>
          </div>
        </section>

        {/* Audience entry points */}
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
          {([
            {
              title: t('For Candidates'),
              text: t('Apply, download your admit card, check results, take practice exams and track your applications.'),
              cta: t('Student Login'),
              icon: <Users className="h-5 w-5" />,
              image: '/assets/mission-students.png',
              imageAlt: t('Students preparing for examinations on ELTNOY'),
              imagePosition: 'object-right',
              run: p.onCandidateEntry,
              tone: 'from-white via-white to-brand-50/60',
            },
            {
              title: t('For Institutions'),
              text: t('Conduct examinations, manage applicants, admit cards, results, interviews and training on ELTNOY.'),
              cta: t('Institute Login'),
              icon: <Building2 className="h-5 w-5" />,
              image: '/assets/eltnoy-institutions.jpg',
              imageAlt: t('Educational institution campus partnered with ELTNOY'),
              imagePosition: 'object-center',
              run: p.onInstituteEntry,
              tone: 'from-white via-white to-sky-50/70',
            },
          ]).map((card) => (
            <button
              key={card.title}
              type="button"
              onClick={card.run}
              className={`group flex flex-col gap-4 overflow-hidden rounded-2xl border border-brand-100 bg-gradient-to-r ${card.tone} p-4 text-left shadow-sm transition hover:-translate-y-0.5 hover:border-brand-300 hover:shadow-md sm:flex-row sm:items-center sm:p-5`}
            >
              <div className="relative h-40 w-full shrink-0 overflow-hidden rounded-xl bg-brand-100 sm:h-32 sm:w-44">
                <img
                  src={card.image}
                  alt={card.imageAlt}
                  loading="lazy"
                  onError={(event) => { event.currentTarget.style.display = 'none'; }}
                  className={`h-full w-full object-cover ${card.imagePosition} transition duration-300 group-hover:scale-105`}
                />
              </div>
              <div className="flex min-w-0 flex-1 flex-col justify-between gap-3">
                <div>
                  <span className="inline-flex items-center gap-2 text-lg font-black text-eltnoy-navy-800 sm:text-xl">
                    <span className="text-brand-700" aria-hidden="true">{card.icon}</span>
                    {card.title}
                  </span>
                  <span className="mt-1.5 block text-sm leading-5 text-slate-600">{card.text}</span>
                </div>
                <span className="inline-flex w-fit items-center gap-2 rounded-lg bg-brand-700 px-3.5 py-2 text-xs font-bold text-white transition group-hover:bg-brand-800">
                  {card.cta} <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </span>
              </div>
            </button>
          ))}
        </div>

        {/* Opportunities, notifications, links */}
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)_minmax(0,0.8fr)]">
          <section id="exam-list" aria-labelledby="opportunities-heading" className="scroll-mt-40 rounded-2xl border border-brand-100 bg-white shadow-sm">
            <div className="flex items-center justify-between gap-2 border-b border-brand-50 px-4 py-3">
              <h2 id="opportunities-heading" className="flex items-center gap-2 text-lg font-extrabold text-brand-800"><Megaphone className="h-5 w-5" aria-hidden="true" />{t('Live Opportunities')}</h2>
              <span className="text-xs font-semibold text-slate-500">{exams.length + p.instituteListings.length} {t('listed')}</span>
            </div>
            <ul className="divide-y divide-slate-100">
              {exams.map((exam) => (
                <li key={exam.id} className="flex items-center justify-between gap-3 px-4 py-3">
                  <div className="flex min-w-0 items-center gap-3">
                    <span className="grid h-11 w-11 shrink-0 place-items-center rounded-lg bg-brand-50 text-center text-brand-800"><span className="text-sm font-black leading-none">{exam.day}<span className="block text-[10px] font-bold uppercase">{exam.month}</span></span></span>
                    <div className="min-w-0"><p className="truncate text-sm font-bold text-eltnoy-navy-800">{exam.name}</p><p className="truncate text-xs text-slate-500">{t('Last date')}: {exam.regEnd} · {exam.targetAudience}</p></div>
                  </div>
                  {exam.isButtonActive
                    ? <button type="button" onClick={() => p.onOpenExamApply(exam)} className="shrink-0 rounded-lg bg-brand-700 px-3 py-1.5 text-xs font-bold text-white hover:bg-brand-800">{t('Apply Now')}</button>
                    : <span className="shrink-0 rounded-lg bg-slate-100 px-3 py-1.5 text-xs font-semibold text-slate-500">{exam.regEnd < today(exam) ? t('Registration closed') : t('Opens soon')}</span>}
                </li>
              ))}
              {p.instituteListings.map((form) => {
                const url = str(form.external_url); const mail = str(form.contact_email);
                return (
                  <li key={str(form.id)} className="flex items-center justify-between gap-3 px-4 py-3">
                    <div className="flex min-w-0 items-center gap-3">
                      <span className="grid h-11 w-11 shrink-0 place-items-center rounded-lg bg-brand-50 text-brand-700" aria-hidden="true">{form.form_type === 'teacher_recruitment' ? <Briefcase className="h-5 w-5" /> : <School className="h-5 w-5" />}</span>
                      <div className="min-w-0"><p className="truncate text-sm font-bold text-eltnoy-navy-800">{str(form.title)}</p><p className="truncate text-xs text-slate-500">{str(form.institute_name)}{str(form.application_deadline) ? ` · ${t('Last date')}: ${str(form.application_deadline).slice(0, 10)}` : ''}</p></div>
                    </div>
                    {url ? <a href={url} target="_blank" rel="noreferrer" className="shrink-0 rounded-lg bg-brand-700 px-3 py-1.5 text-xs font-bold text-white hover:bg-brand-800">{t('Apply Now')}</a>
                      : mail ? <a href={`mailto:${mail}`} className="shrink-0 rounded-lg border border-brand-300 px-3 py-1.5 text-xs font-bold text-brand-800">{t('Contact')}</a> : null}
                  </li>
                );
              })}
              {exams.length + p.instituteListings.length === 0 && <li className="px-4 py-6 text-sm text-slate-500">{t('No published opportunities are currently available.')}</li>}
            </ul>
          </section>

          <section id="public-notices" aria-labelledby="notices-heading" className="scroll-mt-40 rounded-2xl border border-brand-100 bg-white shadow-sm">
            <div className="flex items-center justify-between gap-2 border-b border-brand-50 px-4 py-3">
              <h2 id="notices-heading" className="flex items-center gap-2 text-lg font-extrabold text-brand-800"><Bell className="h-5 w-5" aria-hidden="true" />{t('Latest Notifications')}</h2>
            </div>
            {p.notices.length ? (
              <ul className="divide-y divide-slate-100">
                {p.notices.slice(0, 8).map((notice) => (
                  <li key={notice.id}><button type="button" onClick={() => p.onOpenNotice(notice)} className="flex w-full items-start justify-between gap-3 px-4 py-3 text-left hover:bg-brand-50/40">
                    <span className="flex min-w-0 items-start gap-2 text-sm text-eltnoy-navy-800">{notice.isNew ? <span className="mt-0.5 shrink-0 text-xs font-black text-rose-600">{t('New')}</span> : <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-brand-600" aria-hidden="true" />}<span className="min-w-0 font-semibold">{notice.title}</span></span>
                    <span className="shrink-0 text-xs text-slate-500">{notice.date}</span>
                  </button></li>
                ))}
              </ul>
            ) : <p role={p.noticeLoadError ? 'alert' : 'status'} className="px-4 py-6 text-sm text-slate-500">{p.noticeLoadError ? `${t('Notices could not be loaded')}: ${p.noticeLoadError}` : t('No updates have been published yet.')}</p>}
          </section>

          <section aria-labelledby="links-heading" className="rounded-2xl border border-brand-100 bg-white shadow-sm">
            <div className="border-b border-brand-50 px-4 py-3"><h2 id="links-heading" className="flex items-center gap-2 text-lg font-extrabold text-brand-800"><Link2 className="h-5 w-5" aria-hidden="true" />{t('Important Links')}</h2></div>
            <ul className="divide-y divide-slate-100">
              {links.filter(([label]) => !(p.isAuthenticated && label === t('Institute login'))).map(([label, icon, run]) => (
                <li key={label}><button type="button" onClick={run} className="flex w-full items-center justify-between gap-2 px-4 py-3 text-left text-sm font-semibold text-eltnoy-navy-800 hover:bg-brand-50/40"><span className="flex items-center gap-2"><span className="text-brand-700" aria-hidden="true">{icon}</span>{label}</span><ArrowRight className="h-4 w-4 text-brand-600" aria-hidden="true" /></button></li>
              ))}
            </ul>
          </section>
        </div>

        {/* Services offered to institutions (each opens institution sign-in / registration) */}
        <section aria-labelledby="services-heading">
          <h2 id="services-heading" className="flex items-center gap-2 text-xl font-black text-brand-800"><LayoutGrid className="h-6 w-6" aria-hidden="true" />{t('ELTNOY Services at a Glance')}</h2>
          <ul className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4 xl:grid-cols-8">
            {services.map(([label, icon]) => (
              <li key={label}><button type="button" onClick={p.onInstituteEntry} className="flex h-full w-full flex-col items-center gap-2 rounded-2xl border border-brand-100 bg-white px-2 py-4 text-center text-sm font-bold text-eltnoy-navy-800 shadow-sm transition hover:border-brand-300 hover:shadow-md"><span className="text-brand-700" aria-hidden="true">{icon}</span>{label}</button></li>
            ))}
          </ul>
        </section>

        {/* Partner call-to-action */}
        <section className="relative overflow-hidden rounded-2xl bg-brand-950 p-5 text-white shadow-lg sm:p-7">
          <img
            src="/assets/eltnoy-cbt-lab.jpg"
            alt=""
            aria-hidden="true"
            loading="lazy"
            onError={(event) => { event.currentTarget.style.display = 'none'; }}
            className="pointer-events-none absolute inset-0 h-full w-full object-cover object-center opacity-30"
          />
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-brand-950/92 via-brand-800/85 to-brand-700/75" aria-hidden="true" />
          <div className="relative flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-4">
              <span className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-white/15 backdrop-blur-xs" aria-hidden="true"><ShieldCheck className="h-7 w-7" /></span>
              <div><h2 className="text-xl font-black sm:text-2xl">{t('Partner with ELTNOY')}</h2><p className="text-sm text-brand-100">{t('Register your school, college, hospital, industry, NGO, coaching institute or recruitment agency.')}</p></div>
            </div>
            <button type="button" onClick={p.onInstituteEntry} className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-white px-5 py-3 text-sm font-extrabold text-brand-800 shadow-md hover:bg-brand-50">{t('Register Your Institution')}<ArrowRight className="h-4 w-4" aria-hidden="true" /></button>
          </div>
        </section>
      </div>
    </div>
  );
};
