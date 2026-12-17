// Public check of an ELTNOY institute verification certificate (owner decision 2026-11-29). Shows only what the
// server returns for a code: institute name, status and dates. No sign-in.
import React, { useEffect, useState } from 'react';
import { ArrowLeft, BadgeCheck, Search, XCircle } from 'lucide-react';
import { CERTIFICATE_CODE_PATTERN } from '../utils/instituteSettings';
import { dateText } from '../utils/settingsView';

interface CheckResult { code: string; instituteName: string; status: 'valid' | 'revoked' | 'expired'; issuedOn: string | null; validTill: string | null; revokedOn: string | null }
type State = { kind: 'idle' } | { kind: 'checking' } | { kind: 'found'; result: CheckResult } | { kind: 'not_found' } | { kind: 'error'; message: string };

export const CertificateCheckPage: React.FC<{ initialCode?: string; onHome: () => void }> = ({ initialCode = '', onHome }) => {
  const [code, setCode] = useState(initialCode.toUpperCase());
  const [state, setState] = useState<State>({ kind: 'idle' });
  const check = async (value: string) => {
    const normalised = value.trim().toUpperCase();
    if (!CERTIFICATE_CODE_PATTERN.test(normalised)) { setState({ kind: 'not_found' }); return; }
    setState({ kind: 'checking' });
    try {
      const response = await fetch(`/api/public/certificates/${encodeURIComponent(normalised)}`, { credentials: 'omit' });
      if (response.status === 404) { setState({ kind: 'not_found' }); return; }
      if (!response.ok) throw new Error(response.status === 429 ? 'Too many checks. Try again in a minute.' : 'The check could not be completed.');
      const body = (await response.json().catch(() => ({}))) as { certificate?: CheckResult };
      if (!body.certificate) throw new Error('The check could not be completed.');
      setState({ kind: 'found', result: body.certificate });
    } catch (error) {
      setState({ kind: 'error', message: error instanceof Error ? error.message : 'The check could not be completed.' });
    }
  };
  useEffect(() => { if (initialCode) void check(initialCode); }, [initialCode]);
  const statusText = { valid: 'Valid', revoked: 'Revoked', expired: 'Expired' } as const;

  return (
    <main className="min-h-screen bg-eltnoy-surface-muted px-4 py-10">
      <div className="mx-auto max-w-xl space-y-5">
        <button type="button" onClick={onHome} className="inline-flex items-center gap-1 text-sm font-bold text-blue-800"><ArrowLeft className="h-4 w-4" aria-hidden="true" />ELTNOY home</button>
        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <h1 className="text-2xl font-black text-eltnoy-navy-800">Check a verification certificate</h1>
          <p className="mt-1 text-sm text-slate-600">Enter the certificate ID printed on an ELTNOY institute verification certificate (for example ELT-CERT-2026-0A1B2C3D4E).</p>
          <form className="mt-4 flex flex-col gap-2 sm:flex-row" onSubmit={(event) => { event.preventDefault(); void check(code); }}>
            <label className="flex-1 text-xs font-bold text-slate-700">Certificate ID<input className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm uppercase" value={code} maxLength={30} onChange={(event) => setCode(event.target.value)} autoComplete="off" /></label>
            <button type="submit" disabled={state.kind === 'checking'} className="inline-flex items-center justify-center gap-1.5 self-end rounded-lg bg-brand-700 px-4 py-2 text-sm font-bold text-white disabled:opacity-60"><Search className="h-4 w-4" aria-hidden="true" />Check</button>
          </form>
          <div className="mt-4" aria-live="polite">
            {state.kind === 'checking' && <p className="text-sm text-slate-600">Checking…</p>}
            {state.kind === 'not_found' && <p className="flex items-center gap-2 rounded-lg bg-rose-50 p-3 text-sm text-rose-900"><XCircle className="h-5 w-5" aria-hidden="true" />No ELTNOY certificate has this ID.</p>}
            {state.kind === 'error' && <p role="alert" className="rounded-lg bg-rose-50 p-3 text-sm text-rose-900">{state.message}</p>}
            {state.kind === 'found' && (
              <div className={`rounded-xl border p-4 ${state.result.status === 'valid' ? 'border-emerald-200 bg-emerald-50' : 'border-rose-200 bg-rose-50'}`}>
                <p className="flex items-center gap-2 text-lg font-extrabold text-eltnoy-navy-800">{state.result.status === 'valid' ? <BadgeCheck className="h-6 w-6 text-brand-700" aria-hidden="true" /> : <XCircle className="h-6 w-6 text-rose-700" aria-hidden="true" />}{statusText[state.result.status]}</p>
                <dl className="mt-2 grid grid-cols-1 gap-1 text-sm sm:grid-cols-[9rem_1fr]">
                  <dt className="font-semibold text-slate-600">Organisation</dt><dd className="break-words">{state.result.instituteName}</dd>
                  <dt className="font-semibold text-slate-600">Certificate ID</dt><dd className="font-mono">{state.result.code}</dd>
                  <dt className="font-semibold text-slate-600">Issued on</dt><dd>{dateText(state.result.issuedOn)}</dd>
                  <dt className="font-semibold text-slate-600">Valid till</dt><dd>{dateText(state.result.validTill)}</dd>
                  {state.result.revokedOn && <><dt className="font-semibold text-slate-600">Revoked on</dt><dd>{dateText(state.result.revokedOn)}</dd></>}
                </dl>
              </div>
            )}
          </div>
        </section>
      </div>
    </main>
  );
};
