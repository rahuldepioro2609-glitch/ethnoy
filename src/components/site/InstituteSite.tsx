// ONE shared public website template for every Institute (eltnoy.com/i/<username>). Everything shown comes from the
// data passed in: the Institute's approved profile facts, its own published notices, ELTNOY-published examinations and
// approved listings. No institute-specific code, names or images live here.
import React from 'react';
import {
  ArrowRight, Award, BookOpen, Briefcase, Building2, CalendarDays, ClipboardCheck, ExternalLink, GraduationCap, IdCard, Link2,
  Mail, MapPin, Megaphone, Phone, School,
} from 'lucide-react';
import { SECTION_LABEL, type SectionKey } from '../../utils/instituteWebsite';
import { dateText } from '../../utils/settingsView';

export interface SiteExam { id: string; code: string; title: string; category: string; mode: string; applicationOpens: string | null; applicationCloses: string | null; examDate: string | null; feeRupees: number; status: string; section: string }
export interface SiteListing { id: string; type: string; title: string; description: string; eligibility: string; deadline: string | null; applyUrl: string | null; contactEmail: string | null }
export interface SiteData {
  site: { username: string; title: string; tagline: string; about: string; socialLinks: Record<string, string>; importantLinks: Array<{ label: string; url: string }>; showSections: Record<string, boolean> };
  institute: { name: string; type: string; registrationNumber: string; affiliation: string; address: string; state: string; district: string; pinCode: string; email: string; phone: string; website: string; head: { name: string; designation: string } | null } | null;
  media: { logo: string | null; banner: string | null; gallery: string[] };
  notices: Array<{ id: string; title: string; body: string; linkUrl: string; publishedAt: string | null }>;
  examinations: SiteExam[];
  listings: SiteListing[];
}

const visible = (data: SiteData, key: SectionKey) => data.site.showSections[key] !== false;
const initials = (name: string) => name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]?.toUpperCase()).join('') || 'I';
const statusLabel: Record<string, string> = { published: 'Published', registration_open: 'Applications open', closed: 'Applications closed' };

/** `mediaUrl` turns a media id into a URL (public route, or the Institute's own route in the dashboard preview). */
export const InstituteSite: React.FC<{ data: SiteData; mediaUrl: (id: string) => string; candidatePortal: string; preview?: boolean }> = ({ data, mediaUrl, candidatePortal, preview = false }) => {
  const name = data.institute?.name || data.site.title || 'Institute';
  const title = data.site.title || name;
  const address = [data.institute?.address, data.institute?.district, data.institute?.state, data.institute?.pinCode].filter(Boolean).join(', ');
  const examsFor = (section: string) => data.examinations.filter((e) => e.section === section);
  const recruitmentListings = data.listings.filter((l) => l.type === 'teacher_recruitment');
  const examListings = data.listings.filter((l) => l.type !== 'teacher_recruitment');
  const nav: Array<[string, string]> = [['Home', 'site-top'], ...(visible(data, 'examinations') ? [['Examinations', 'site-examinations'] as [string, string]] : []),
    ...(visible(data, 'admissions') ? [['Admissions', 'site-admissions'] as [string, string]] : []), ...(visible(data, 'recruitment') ? [['Recruitment', 'site-recruitment'] as [string, string]] : []),
    ...(visible(data, 'scholarships') ? [['Scholarships', 'site-scholarships'] as [string, string]] : []), ...(visible(data, 'notices') ? [['Notices', 'site-notices'] as [string, string]] : []),
    ...(visible(data, 'about') ? [['About', 'site-about'] as [string, string]] : []), ...(visible(data, 'contact') ? [['Contact', 'site-contact'] as [string, string]] : [])];
  const go = (id: string) => (event: React.MouseEvent) => { event.preventDefault(); document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' }); };
  const ExamCards: React.FC<{ items: SiteExam[]; empty: string }> = ({ items, empty }) => items.length ? (
    <ul className="grid grid-cols-1 gap-3 md:grid-cols-2">
      {items.map((exam) => (
        <li key={exam.id} className="rounded-2xl border border-brand-100 bg-white p-4 shadow-sm">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="min-w-0"><p className="text-xs font-bold text-brand-700">{exam.code} · {exam.category} · {exam.mode}</p><h3 className="mt-0.5 text-base font-extrabold text-eltnoy-navy-800">{exam.title}</h3></div>
            <span className="rounded-full bg-brand-50 px-2.5 py-0.5 text-xs font-bold text-brand-800">{statusLabel[exam.status] ?? exam.status}</span>
          </div>
          <dl className="mt-2 grid grid-cols-2 gap-1 text-xs text-slate-600">
            <div><dt className="inline font-semibold">Applications: </dt><dd className="inline">{dateText(exam.applicationOpens)} – {dateText(exam.applicationCloses)}</dd></div>
            <div><dt className="inline font-semibold">Exam date: </dt><dd className="inline">{dateText(exam.examDate)}</dd></div>
            <div><dt className="inline font-semibold">Fee: </dt><dd className="inline">{exam.feeRupees ? `₹${exam.feeRupees.toLocaleString('en-IN')}` : 'No fee'}</dd></div>
          </dl>
          <p className="mt-2 text-xs text-slate-500">Applications are handled by the institute{data.institute?.email ? <> — contact <a className="font-semibold text-brand-700" href={`mailto:${data.institute.email}`}>{data.institute.email}</a></> : ''}.</p>
        </li>
      ))}
    </ul>
  ) : <p className="rounded-2xl border border-dashed border-brand-200 bg-white p-5 text-sm text-slate-500">{empty}</p>;
  const ListingCards: React.FC<{ items: SiteListing[] }> = ({ items }) => items.length ? (
    <ul className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-2">
      {items.map((listing) => (
        <li key={listing.id} className="rounded-2xl border border-brand-100 bg-white p-4 shadow-sm">
          <h3 className="text-base font-extrabold text-eltnoy-navy-800">{listing.title}</h3>
          {listing.eligibility && <p className="mt-1 text-xs text-slate-600"><span className="font-semibold">Eligibility:</span> {listing.eligibility}</p>}
          {listing.deadline && <p className="text-xs text-slate-600"><span className="font-semibold">Last date:</span> {dateText(listing.deadline)}</p>}
          {listing.applyUrl ? <a href={listing.applyUrl} target="_blank" rel="noopener noreferrer" className="mt-3 inline-flex items-center gap-1 rounded-lg bg-brand-700 px-3 py-1.5 text-xs font-bold text-white hover:bg-brand-800">Apply online <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" /></a>
            : listing.contactEmail ? <a href={`mailto:${listing.contactEmail}`} className="mt-3 inline-flex rounded-lg border border-brand-300 px-3 py-1.5 text-xs font-bold text-brand-800">Contact the institute</a> : null}
        </li>
      ))}
    </ul>
  ) : null;

  return (
    <div id="site-top" className="bg-eltnoy-surface-muted text-slate-900">
      {preview && <p className="bg-amber-100 px-4 py-1.5 text-center text-xs font-bold text-amber-900">Preview — this is how your website looks with its current content.</p>}
      <div className="bg-gradient-to-r from-brand-950 via-brand-800 to-brand-600 px-4 py-2 text-xs text-brand-50">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2">
          <span className="flex flex-wrap gap-x-4 gap-y-1">{data.institute?.phone && <a href={`tel:${data.institute.phone.replace(/[\s-]/g, '')}`} className="inline-flex items-center gap-1"><Phone className="h-3.5 w-3.5" aria-hidden="true" />{data.institute.phone}</a>}{data.institute?.email && <a href={`mailto:${data.institute.email}`} className="inline-flex items-center gap-1"><Mail className="h-3.5 w-3.5" aria-hidden="true" />{data.institute.email}</a>}</span>
          <span>Powered by ELTNOY Examination Portal</span>
        </div>
      </div>
      <header className="sticky top-0 z-30 border-b border-brand-100 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3">
          <a href="#site-top" onClick={go('site-top')} className="flex min-w-0 items-center gap-3">
            {data.media.logo ? <img src={mediaUrl(data.media.logo)} alt={`${name} logo`} className="h-12 w-12 shrink-0 rounded-xl object-contain" /> : <span className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-brand-700 text-lg font-black text-white" aria-hidden="true">{initials(name)}</span>}
            <span className="min-w-0"><span className="block truncate text-lg font-black text-eltnoy-navy-800">{title}</span>{data.institute?.type && <span className="block truncate text-xs text-slate-500">{data.institute.type}</span>}</span>
          </a>
          <nav aria-label="Website sections" className="flex flex-wrap gap-1">{nav.map(([label, id]) => <a key={id} href={`#${id}`} onClick={go(id)} className="rounded-lg px-2.5 py-1.5 text-sm font-semibold text-slate-700 hover:bg-brand-50 hover:text-brand-800">{label}</a>)}</nav>
        </div>
      </header>

      <section className="relative overflow-hidden bg-gradient-to-r from-brand-950 via-brand-800 to-brand-600 text-white">
        {data.media.banner && <img src={mediaUrl(data.media.banner)} alt="" className="absolute inset-0 h-full w-full object-cover opacity-35" />}
        <div className="relative mx-auto max-w-6xl px-4 py-14 sm:py-20">
          <h1 className="max-w-3xl text-3xl font-black leading-tight sm:text-5xl">{name}</h1>
          {data.site.tagline && <p className="mt-3 max-w-2xl text-lg text-brand-100">{data.site.tagline}</p>}
          {address && <p className="mt-3 flex items-center gap-1 text-sm text-brand-100"><MapPin className="h-4 w-4" aria-hidden="true" />{address}</p>}
        </div>
      </section>

      <div className="mx-auto max-w-6xl space-y-10 px-4 pb-12">
        <section aria-label="Candidate services" className="relative -mt-8 grid grid-cols-2 gap-3 rounded-3xl border border-brand-100 bg-white p-4 shadow-xl sm:grid-cols-4">
          {([['Apply online', <ClipboardCheck key="a" className="h-6 w-6" />, '#site-examinations'], ['Admit card', <IdCard key="b" className="h-6 w-6" />, candidatePortal],
            ['Check result', <Award key="c" className="h-6 w-6" />, candidatePortal], ['Latest notices', <Megaphone key="d" className="h-6 w-6" />, '#site-notices']] as const).map(([label, icon, href]) => (
            <a key={label} href={href} onClick={href.startsWith('#') ? go(href.slice(1)) : undefined} className="flex flex-col items-center gap-2 rounded-2xl border border-brand-100 px-2 py-4 text-center text-sm font-bold text-eltnoy-navy-800 transition hover:border-brand-300 hover:shadow-md"><span className="text-brand-700" aria-hidden="true">{icon}</span>{label}</a>
          ))}
          <p className="col-span-2 text-center text-xs text-slate-500 sm:col-span-4">Admit cards and results open in the ELTNOY candidate portal after you sign in.</p>
        </section>

        {visible(data, 'notices') && (
          <section id="site-notices" className="scroll-mt-24" aria-labelledby="site-notices-h">
            <h2 id="site-notices-h" className="flex items-center gap-2 text-2xl font-black text-brand-800"><Megaphone className="h-6 w-6" aria-hidden="true" />{SECTION_LABEL.notices}</h2>
            {data.notices.length ? <ul className="mt-3 divide-y divide-brand-50 rounded-2xl border border-brand-100 bg-white">{data.notices.map((n) => (
              <li key={n.id} className="px-4 py-3"><div className="flex flex-wrap items-baseline justify-between gap-2"><h3 className="font-bold text-eltnoy-navy-800">{n.title}</h3><span className="text-xs text-slate-500">{dateText(n.publishedAt)}</span></div>{n.body && <p className="mt-1 whitespace-pre-wrap text-sm text-slate-600">{n.body}</p>}{n.linkUrl && <a href={n.linkUrl} target="_blank" rel="noopener noreferrer" className="mt-1 inline-flex items-center gap-1 text-sm font-bold text-brand-700">Open link <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" /></a>}</li>
            ))}</ul> : <p className="mt-3 rounded-2xl border border-dashed border-brand-200 bg-white p-5 text-sm text-slate-500">No notices published yet.</p>}
          </section>
        )}

        {visible(data, 'examinations') && (
          <section id="site-examinations" className="scroll-mt-24" aria-labelledby="site-exams-h">
            <h2 id="site-exams-h" className="mb-3 flex items-center gap-2 text-2xl font-black text-brand-800"><CalendarDays className="h-6 w-6" aria-hidden="true" />{SECTION_LABEL.examinations}</h2>
            <ExamCards items={examsFor('examinations')} empty="No examinations are published at the moment." />
            <ListingCards items={examListings} />
          </section>
        )}
        {visible(data, 'admissions') && <section id="site-admissions" className="scroll-mt-24"><h2 className="mb-3 flex items-center gap-2 text-2xl font-black text-brand-800"><GraduationCap className="h-6 w-6" aria-hidden="true" />{SECTION_LABEL.admissions}</h2><ExamCards items={examsFor('admissions')} empty="No admissions are open at the moment." /></section>}
        {visible(data, 'recruitment') && <section id="site-recruitment" className="scroll-mt-24"><h2 className="mb-3 flex items-center gap-2 text-2xl font-black text-brand-800"><Briefcase className="h-6 w-6" aria-hidden="true" />{SECTION_LABEL.recruitment}</h2><ExamCards items={examsFor('recruitment')} empty="No recruitment is open at the moment." /><ListingCards items={recruitmentListings} /></section>}
        {visible(data, 'scholarships') && <section id="site-scholarships" className="scroll-mt-24"><h2 className="mb-3 flex items-center gap-2 text-2xl font-black text-brand-800"><Award className="h-6 w-6" aria-hidden="true" />{SECTION_LABEL.scholarships}</h2><ExamCards items={examsFor('scholarships')} empty="No scholarships are open at the moment." /></section>}

        {data.site.importantLinks.length > 0 && (
          <section aria-labelledby="site-links-h"><h2 id="site-links-h" className="flex items-center gap-2 text-2xl font-black text-brand-800"><Link2 className="h-6 w-6" aria-hidden="true" />Important links</h2>
            <ul className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">{data.site.importantLinks.map((l) => <li key={l.url}><a href={l.url} target="_blank" rel="noopener noreferrer" className="flex items-center justify-between rounded-xl border border-brand-100 bg-white px-4 py-3 text-sm font-semibold text-eltnoy-navy-800 hover:border-brand-300">{l.label}<ArrowRight className="h-4 w-4 text-brand-600" aria-hidden="true" /></a></li>)}</ul>
          </section>
        )}

        {visible(data, 'gallery') && data.media.gallery.length > 0 && (
          <section aria-labelledby="site-gallery-h"><h2 id="site-gallery-h" className="text-2xl font-black text-brand-800">Gallery</h2>
            <ul className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">{data.media.gallery.map((id) => <li key={id}><img src={mediaUrl(id)} alt={`${name} gallery`} loading="lazy" className="aspect-video w-full rounded-xl object-cover" /></li>)}</ul>
          </section>
        )}

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {visible(data, 'about') && (
            <section id="site-about" className="scroll-mt-24 rounded-2xl border border-brand-100 bg-white p-5 shadow-sm"><h2 className="flex items-center gap-2 text-xl font-black text-brand-800"><Building2 className="h-5 w-5" aria-hidden="true" />{SECTION_LABEL.about}</h2>
              {data.site.about ? <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-slate-700">{data.site.about}</p> : <p className="mt-2 text-sm text-slate-500">The institute has not added a description yet.</p>}
              <dl className="mt-3 space-y-1 text-sm text-slate-700">
                {data.institute?.registrationNumber && <div><dt className="inline font-semibold">Registration no.: </dt><dd className="inline">{data.institute.registrationNumber}</dd></div>}
                {data.institute?.affiliation && <div><dt className="inline font-semibold">Affiliation: </dt><dd className="inline">{data.institute.affiliation}</dd></div>}
                {data.institute?.head && <div><dt className="inline font-semibold">{data.institute.head.designation || 'Head of institute'}: </dt><dd className="inline">{data.institute.head.name}</dd></div>}
              </dl>
            </section>
          )}
          {visible(data, 'contact') && (
            <section id="site-contact" className="scroll-mt-24 rounded-2xl border border-brand-100 bg-white p-5 shadow-sm"><h2 className="flex items-center gap-2 text-xl font-black text-brand-800"><School className="h-5 w-5" aria-hidden="true" />{SECTION_LABEL.contact}</h2>
              <ul className="mt-2 space-y-2 text-sm text-slate-700">
                {address && <li className="flex gap-2"><MapPin className="mt-0.5 h-4 w-4 shrink-0 text-brand-600" aria-hidden="true" />{address}</li>}
                {data.institute?.phone && <li className="flex gap-2"><Phone className="mt-0.5 h-4 w-4 shrink-0 text-brand-600" aria-hidden="true" /><a href={`tel:${data.institute.phone.replace(/[\s-]/g, '')}`}>{data.institute.phone}</a></li>}
                {data.institute?.email && <li className="flex gap-2"><Mail className="mt-0.5 h-4 w-4 shrink-0 text-brand-600" aria-hidden="true" /><a href={`mailto:${data.institute.email}`}>{data.institute.email}</a></li>}
                {data.institute?.website && <li className="flex gap-2"><ExternalLink className="mt-0.5 h-4 w-4 shrink-0 text-brand-600" aria-hidden="true" /><a href={data.institute.website} target="_blank" rel="noopener noreferrer">{data.institute.website}</a></li>}
              </ul>
              {Object.keys(data.site.socialLinks).length > 0 && <ul className="mt-3 flex flex-wrap gap-2">{Object.entries(data.site.socialLinks).map(([key, url]) => <li key={key}><a href={url} target="_blank" rel="noopener noreferrer" className="rounded-lg border border-brand-200 px-2.5 py-1 text-xs font-bold capitalize text-brand-800">{key === 'x' ? 'X' : key}</a></li>)}</ul>}
            </section>
          )}
        </div>
        <p className="flex items-center gap-1 text-xs text-slate-500"><BookOpen className="h-3.5 w-3.5" aria-hidden="true" />Online training for this institute is not published on its website yet.</p>
      </div>
      <footer className="bg-eltnoy-navy-900 px-4 py-6 text-center text-xs text-slate-300">© {new Date().getFullYear()} {name}. Website hosted on the ELTNOY Examination Portal. Details shown are as approved by ELTNOY.</footer>
    </div>
  );
};
