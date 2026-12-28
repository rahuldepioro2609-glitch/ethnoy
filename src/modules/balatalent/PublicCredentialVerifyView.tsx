import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  Award,
  CheckCircle2,
  ExternalLink,
  FolderKanban,
  Home,
  Search,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import {
  formatBalaTalentError,
  verifyPublicCredential,
  type PublicCredentialVerificationPayload,
} from './api';

export interface PublicCredentialVerifyViewProps {
  initialCode?: string;
  onHome: () => void;
}

function formatDate(iso: string | null): string {
  if (!iso) return 'Does not expire';
  const parsed = new Date(iso);
  if (!Number.isFinite(parsed.getTime())) return iso;
  return parsed.toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'short',
    day: '2-digit',
  });
}

export function PublicCredentialVerifyView({
  initialCode = '',
  onHome,
}: PublicCredentialVerifyViewProps) {
  const [codeInput, setCodeInput] = useState(initialCode.trim());
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [credential, setCredential] = useState<PublicCredentialVerificationPayload | null>(null);

  const runVerification = useCallback(async (rawCode: string) => {
    const trimmed = rawCode.trim();
    if (!trimmed) {
      setError('Please enter a BalaTalent credential code (e.g., BT-CRED-...).');
      setCredential(null);
      return;
    }
    setLoading(true);
    setError(null);
    setCredential(null);
    try {
      const res = await verifyPublicCredential(trimmed);
      setCredential(res.credential);
    } catch (err) {
      setError(formatBalaTalentError(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (initialCode.trim()) {
      void runVerification(initialCode);
    }
  }, [initialCode, runVerification]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void runVerification(codeInput);
  };

  return (
    <div className="min-h-screen bg-eltnoy-surface-muted text-slate-900">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-4xl flex-wrap items-center justify-between gap-4 px-4 py-4 sm:px-6">
          <div className="flex items-center gap-3">
            <span className="grid h-10 w-10 place-items-center rounded-xl bg-brand-700 text-white shadow-xs">
              <Sparkles className="h-5 w-5" />
            </span>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-lg font-black tracking-tight text-eltnoy-navy-800">BalaTalent.ai</h1>
                <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-bold text-emerald-800 border border-emerald-200">
                  Public Credential Verification
                </span>
              </div>
              <p className="text-xs text-slate-500">
                Verify CBT-backed skill badges and featured portfolio projects without signing in.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onHome}
            className="inline-flex items-center gap-1.5 rounded-lg bg-eltnoy-navy-800 px-3.5 py-2 text-xs font-semibold text-white hover:bg-eltnoy-navy-900"
          >
            <Home className="h-3.5 w-3.5" /> Portal Home
          </button>
        </div>
      </header>

      <main className="mx-auto max-w-4xl space-y-6 px-4 py-8 sm:px-6">
        {/* Search Form */}
        <section
          aria-labelledby="bt-verify-search-heading"
          className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs"
        >
          <h2 id="bt-verify-search-heading" className="text-base font-black text-eltnoy-navy-800">
            Verify a BalaTalent Credential Code
          </h2>
          <p className="mt-1 text-xs text-slate-600">
            Enter the <span className="font-mono font-semibold">BT-CRED-</span> code shared by an adult (18+) learner.
            This page enforces zero-PII disclosure: no email address, phone number, date of birth, or private record is ever shown.
          </p>

          <form onSubmit={handleSubmit} className="mt-4 flex flex-col gap-3 sm:flex-row">
            <label htmlFor="bt-verify-code-input" className="sr-only">
              Credential Verification Code
            </label>
            <input
              id="bt-verify-code-input"
              type="text"
              value={codeInput}
              onChange={(e) => setCodeInput(e.target.value)}
              placeholder="Enter credential code (e.g., BT-CRED-AB12CD34EF56)"
              className="flex-1 rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 font-mono text-sm text-slate-800 focus:border-brand-600 focus:outline-none focus:ring-2 focus:ring-brand-200"
            />
            <div className="flex gap-2">
              <button
                type="submit"
                disabled={loading}
                className="inline-flex items-center justify-center gap-2 rounded-lg bg-brand-700 px-5 py-2.5 text-sm font-bold text-white hover:bg-brand-600 disabled:opacity-50"
              >
                <Search className="h-4 w-4" />
                {loading ? 'Verifying…' : 'Verify Credential'}
              </button>
              {(codeInput || credential || error) && (
                <button
                  type="button"
                  onClick={() => {
                    setCodeInput('');
                    setCredential(null);
                    setError(null);
                  }}
                  className="rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Clear
                </button>
              )}
            </div>
          </form>

          {error && (
            <div
              role="alert"
              className="mt-4 flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-red-900"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
              <span>{error}</span>
            </div>
          )}
        </section>

        {/* Verified Credential Payload */}
        {credential && (
          <div className="space-y-6">
            <section
              aria-labelledby="bt-verified-summary-heading"
              className="rounded-2xl border border-emerald-200 bg-white p-6 shadow-xs"
            >
              <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-100 pb-4">
                <div>
                  <div className="inline-flex items-center gap-1.5 rounded-full bg-emerald-100 px-3 py-1 text-xs font-bold text-emerald-900">
                    <CheckCircle2 className="h-4 w-4 text-emerald-700" /> Verified BalaTalent Credential
                  </div>
                  <h2 id="bt-verified-summary-heading" className="mt-3 text-lg font-black text-eltnoy-navy-800">
                    {credential.label}
                  </h2>
                  <p className="mt-0.5 font-mono text-xs font-bold text-brand-700">
                    {credential.credentialCode}
                  </p>
                </div>

                <dl className="grid grid-cols-2 gap-3 text-xs">
                  <div className="rounded-xl bg-slate-50 px-3 py-2">
                    <dt className="text-[11px] font-semibold text-slate-500">Issued</dt>
                    <dd className="mt-0.5 font-bold text-slate-800">{formatDate(credential.issuedAt)}</dd>
                  </div>
                  <div className="rounded-xl bg-slate-50 px-3 py-2">
                    <dt className="text-[11px] font-semibold text-slate-500">Validity</dt>
                    <dd className="mt-0.5 font-bold text-slate-800">{formatDate(credential.expiresAt)}</dd>
                  </div>
                </dl>
              </div>

              {(credential.profile.headline || credential.profile.bio) && (
                <div className="mt-4 space-y-1.5">
                  {credential.profile.headline && (
                    <p className="text-sm font-bold text-slate-800">{credential.profile.headline}</p>
                  )}
                  {credential.profile.bio && (
                    <p className="text-xs leading-6 text-slate-600">{credential.profile.bio}</p>
                  )}
                </div>
              )}

              <p className="mt-4 inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-500">
                <ShieldCheck className="h-3.5 w-3.5 text-emerald-700" />
                Zero-PII public view — verified live against BalaTalent records (ADR-002).
              </p>
            </section>

            {/* Verified Skill Badges */}
            <section
              aria-labelledby="bt-public-skills-heading"
              className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs"
            >
              <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
                <Award className="h-4 w-4 text-emerald-700" />
                <h3 id="bt-public-skills-heading" className="text-sm font-black text-eltnoy-navy-800">
                  Verified Skills ({credential.verifiedSkills.length})
                </h3>
              </div>

              {credential.verifiedSkills.length === 0 ? (
                <p className="mt-4 text-xs text-slate-500">
                  No verified skill badges are included in this credential link.
                </p>
              ) : (
                <div className="mt-4 grid gap-3 sm:grid-cols-2">
                  {credential.verifiedSkills.map((badge) => (
                    <article
                      key={`${badge.skillId}-${badge.examCode}-${badge.verifiedAt}`}
                      className="rounded-xl border border-emerald-200 bg-emerald-50/40 p-4"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <h4 className="text-sm font-black text-eltnoy-navy-800">{badge.skillName}</h4>
                        <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-bold text-emerald-900">
                          {badge.scorePct}%
                        </span>
                      </div>
                      <p className="mt-1 text-xs font-semibold text-slate-700">{badge.assessmentTitle}</p>
                      <p className="mt-1 text-[11px] text-slate-500">
                        Exam: <span className="font-mono">{badge.examCode}</span> • Verified{' '}
                        {formatDate(badge.verifiedAt)}
                      </p>
                    </article>
                  ))}
                </div>
              )}
            </section>

            {/* Featured Projects */}
            <section
              aria-labelledby="bt-public-projects-heading"
              className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs"
            >
              <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
                <FolderKanban className="h-4 w-4 text-brand-700" />
                <h3 id="bt-public-projects-heading" className="text-sm font-black text-eltnoy-navy-800">
                  Featured Portfolio Projects ({credential.featuredProjects.length})
                </h3>
              </div>

              {credential.featuredProjects.length === 0 ? (
                <p className="mt-4 text-xs text-slate-500">
                  No featured projects are included in this credential link.
                </p>
              ) : (
                <div className="mt-4 grid gap-4 sm:grid-cols-2">
                  {credential.featuredProjects.map((project) => (
                    <article
                      key={project.slug}
                      className="rounded-xl border border-slate-200 bg-slate-50/60 p-4 flex flex-col justify-between"
                    >
                      <div>
                        <h4 className="text-sm font-black text-eltnoy-navy-800">{project.title}</h4>
                        {project.summary && (
                          <p className="mt-1.5 text-xs leading-5 text-slate-600">{project.summary}</p>
                        )}
                        {project.techStack.length > 0 && (
                          <div className="mt-2.5 flex flex-wrap gap-1.5">
                            {project.techStack.map((tech) => (
                              <span
                                key={tech}
                                className="rounded-md bg-white border border-slate-200 px-2 py-0.5 text-[11px] font-semibold text-slate-700"
                              >
                                {tech}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>

                      {(project.repoUrl || project.demoUrl) && (
                        <div className="mt-3 flex flex-wrap gap-3 pt-2 border-t border-slate-200/70 text-xs font-semibold">
                          {project.repoUrl && (
                            <a
                              href={project.repoUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 text-brand-700 hover:underline"
                            >
                              <ExternalLink className="h-3.5 w-3.5" /> Repository
                            </a>
                          )}
                          {project.demoUrl && (
                            <a
                              href={project.demoUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 text-eltnoy-navy-800 hover:underline"
                            >
                              <ExternalLink className="h-3.5 w-3.5" /> Live Demo
                            </a>
                          )}
                        </div>
                      )}
                    </article>
                  ))}
                </div>
              )}
            </section>
          </div>
        )}
      </main>
    </div>
  );
}
