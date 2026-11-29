// Admit card preview: only stored values. No QR code (nothing verifies it yet), no photograph (none is
// stored), no reporting time or centre address (not recorded). A draft is marked as not valid for entry.
import React from 'react';
import { indianDate } from '../../../utils/applicantsView';
import { examTimeLabel, type AdmitRow } from '../../../utils/admitCardView';

export interface PreviewExam { exam_code: string; title: string; exam_date: string; exam_time: string; duration_minutes: number; institute_name: string; conducting_unit: string | null; instructions: string }
export interface PreviewTemplate { header_title: string; instructions: string; show_photo: boolean }

const Line: React.FC<{ label: string; value: React.ReactNode }> = ({ label, value }) => (
  <div className="grid grid-cols-[112px_minmax(0,1fr)] gap-2 text-xs"><dt className="text-slate-500">{label}</dt><dd className="break-words font-semibold text-slate-900">{value}</dd></div>
);

export const AdmitCardPreview: React.FC<{ row: AdmitRow; exam: PreviewExam; template: PreviewTemplate | null }> = ({ row, exam, template }) => {
  const draft = row.release_status === 'generated';
  const revoked = row.release_status === 'revoked';
  const instructions = (template?.instructions || exam.instructions || '').trim();
  const date = row.card_exam_date ?? exam.exam_date;
  return (
    <article aria-label="Admit card preview" className="relative overflow-hidden rounded-2xl border-2 border-eltnoy-navy-800 bg-white shadow-sm">
      {(draft || revoked) && (
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 grid place-items-center">
          <span className="-rotate-[24deg] whitespace-nowrap text-3xl font-black uppercase tracking-widest text-rose-600/15">{revoked ? 'Revoked' : 'Draft · not valid'}</span>
        </div>
      )}
      <header className="flex items-start justify-between gap-2 border-b-4 border-brand-600 bg-eltnoy-navy-800 px-4 py-3 text-white">
        <div>
          <p className="text-sm font-black tracking-wide">ELTNOY <span className="font-semibold text-brand-200">Examination Portal</span></p>
          <p className="text-[11px] text-slate-200">{exam.institute_name}{exam.conducting_unit ? ` · ${exam.conducting_unit}` : ''}</p>
        </div>
        <span className={`rounded px-2 py-0.5 text-[10px] font-black uppercase ${draft ? 'bg-amber-300 text-amber-950' : revoked ? 'bg-rose-200 text-rose-900' : 'bg-brand-300 text-brand-950'}`}>
          {draft ? 'Admit card (draft)' : revoked ? 'Revoked' : 'Admit card'}
        </span>
      </header>
      <div className="relative px-4 py-3">
        <h3 className="text-center text-sm font-extrabold text-eltnoy-navy-800">{template?.header_title || exam.title}</h3>
        <p className="text-center text-[11px] text-slate-500">({exam.exam_code})</p>
        <div className="mt-3 flex gap-3">
          <dl className="min-w-0 flex-1 space-y-1">
            <Line label="Application no." value={row.application_number} />
            <Line label="Candidate name" value={row.candidate_name} />
            <Line label="Roll number" value={row.roll_number ?? '—'} />
            <Line label="Seat" value={row.seat_number || '—'} />
            <Line label="Exam date" value={date ? indianDate(`${date}T12:00:00+05:30`) : '—'} />
            <Line label="Exam time" value={`${examTimeLabel(row.card_exam_time ?? exam.exam_time)} · ${exam.duration_minutes} min`} />
            <Line label="Exam centre" value={row.center_name ? `${row.center_name} (${row.center_code})` : '—'} />
          </dl>
          {template?.show_photo !== false && (
            <div className="grid h-24 w-20 shrink-0 place-items-center rounded border border-dashed border-slate-300 bg-slate-50 p-1 text-center text-[9px] leading-tight text-slate-400">
              Photograph not available
            </div>
          )}
        </div>
        {instructions && (
          <section className="mt-3 border-t border-slate-200 pt-2">
            <h4 className="text-[11px] font-bold uppercase text-slate-600">Instructions</h4>
            <p className="mt-1 whitespace-pre-line text-[11px] leading-snug text-slate-700">{instructions}</p>
          </section>
        )}
      </div>
      <footer className="border-t border-slate-100 bg-slate-50 px-4 py-2 text-[10px] text-slate-500">
        {draft ? 'Draft for checking only. It becomes valid only when ELTNOY releases it to the candidate (D-02).' : revoked ? 'ELTNOY revoked this admit card. It is not valid.' : `Released by ELTNOY${row.released_at ? ` on ${indianDate(row.released_at)}` : ''}.`}
      </footer>
    </article>
  );
};
