import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ChevronRight,
  Clock,
  Code2,
  Cpu,
  History,
  Info,
  RefreshCw,
  Send,
  ShieldCheck,
  Terminal,
} from 'lucide-react';
import {
  CODING_LANGUAGES,
  SKILL_LEVELS,
  fetchCodingChallengeDetail,
  fetchCodingChallenges,
  fetchLearnerCodeSubmissions,
  formatBalaTalentError,
  submitPracticeCode,
  type BalaTalentCodeSubmission,
  type BalaTalentCodingChallenge,
  type BalaTalentCodingChallengeDetail,
  type CodingLanguage,
  type SkillLevel,
  type SubmissionStatus,
} from './api';

const LEVEL_LABELS: Record<SkillLevel, string> = {
  beginner: 'Beginner',
  intermediate: 'Intermediate',
  advanced: 'Advanced',
};

const LANGUAGE_LABELS: Record<CodingLanguage, string> = {
  python: 'Python',
  javascript: 'JavaScript',
  typescript: 'TypeScript',
  java: 'Java',
  cpp: 'C++',
  c: 'C',
  sql: 'SQL',
};

const SUBMISSION_STATUS_LABELS: Record<SubmissionStatus, string> = {
  queued: 'Queued (Awaiting Sandbox)',
  running: 'Running',
  passed: 'Passed',
  failed: 'Failed',
  error: 'Execution Error',
  execution_unavailable: 'Execution Unavailable',
};

function submissionBadgeClasses(status: SubmissionStatus): string {
  switch (status) {
    case 'passed':
      return 'bg-emerald-100 text-emerald-800';
    case 'failed':
    case 'error':
      return 'bg-red-100 text-red-800';
    case 'running':
      return 'bg-sky-100 text-sky-800';
    default:
      return 'bg-amber-100 text-amber-900';
  }
}

function formatTimestamp(iso: string): string {
  const parsed = new Date(iso);
  if (!Number.isFinite(parsed.getTime())) return iso;
  return parsed.toLocaleString(undefined, {
    year: 'numeric',
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function CodingPracticePanel() {
  const [difficultyFilter, setDifficultyFilter] = useState<SkillLevel | ''>('');
  const [languageFilter, setLanguageFilter] = useState<CodingLanguage | ''>('');

  const [challenges, setChallenges] = useState<BalaTalentCodingChallenge[]>([]);
  const [allSubmissions, setAllSubmissions] = useState<BalaTalentCodeSubmission[]>([]);
  const [loadingCatalog, setLoadingCatalog] = useState(false);
  const [catalogError, setCatalogError] = useState<string | null>(null);

  const [selectedChallengeId, setSelectedChallengeId] = useState<string | null>(null);
  const [detail, setDetail] = useState<BalaTalentCodingChallengeDetail | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [detailError, setDetailError] = useState<string | null>(null);

  const [language, setLanguage] = useState<CodingLanguage>('python');
  const [sourceCode, setSourceCode] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitBanner, setSubmitBanner] = useState<{ kind: 'success' | 'error'; message: string } | null>(null);

  const loadCatalog = useCallback(async () => {
    setLoadingCatalog(true);
    setCatalogError(null);
    try {
      const [challengesRes, submissionsRes] = await Promise.all([
        fetchCodingChallenges({
          difficulty: difficultyFilter || undefined,
          language: languageFilter || undefined,
        }),
        fetchLearnerCodeSubmissions(),
      ]);
      setChallenges(challengesRes.challenges);
      setAllSubmissions(submissionsRes.submissions);
    } catch (error) {
      setCatalogError(formatBalaTalentError(error));
    } finally {
      setLoadingCatalog(false);
    }
  }, [difficultyFilter, languageFilter]);

  useEffect(() => {
    void loadCatalog();
  }, [loadCatalog]);

  const loadDetail = useCallback(async (challengeId: string) => {
    setSelectedChallengeId(challengeId);
    setLoadingDetail(true);
    setDetailError(null);
    setSubmitBanner(null);
    try {
      const data = await fetchCodingChallengeDetail(challengeId);
      setDetail(data);
      const defaultLang = data.challenge.allowedLanguages[0] ?? 'python';
      setLanguage(defaultLang);
      setSourceCode(data.challenge.starterCode[defaultLang] ?? '');
    } catch (error) {
      setDetail(null);
      setDetailError(formatBalaTalentError(error));
    } finally {
      setLoadingDetail(false);
    }
  }, []);

  const handleLanguageChange = (nextLang: CodingLanguage) => {
    const prevStarter = detail?.challenge.starterCode[language] ?? '';
    const nextStarter = detail?.challenge.starterCode[nextLang] ?? '';
    setLanguage(nextLang);
    if (sourceCode.trim() === '' || sourceCode === prevStarter) {
      setSourceCode(nextStarter);
    }
  };

  const handleSubmitCode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!detail) return;
    if (!sourceCode.trim()) {
      setSubmitBanner({ kind: 'error', message: 'Enter your solution code before submitting.' });
      return;
    }
    setSubmitting(true);
    setSubmitBanner(null);
    try {
      const { submission } = await submitPracticeCode(detail.challenge.id, {
        language,
        sourceCode,
      });
      setDetail((prev) =>
        prev
          ? {
              ...prev,
              recentSubmissions: [submission, ...prev.recentSubmissions],
            }
          : prev,
      );
      setAllSubmissions((prev) => [submission, ...prev]);
      setSubmitBanner({
        kind: 'success',
        message: `Submission saved and queued (${SUBMISSION_STATUS_LABELS[submission.status]}). Isolated sandbox evaluation will run automatically once the dedicated execution host is provisioned.`,
      });
    } catch (error) {
      setSubmitBanner({
        kind: 'error',
        message: formatBalaTalentError(error),
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      {catalogError && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-900"
        >
          <div className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0 text-red-600" />
            <span>{catalogError}</span>
          </div>
          <button
            type="button"
            onClick={() => void loadCatalog()}
            className="rounded-lg bg-red-700 px-3 py-1.5 text-xs font-bold text-white hover:bg-red-800"
          >
            Retry
          </button>
        </div>
      )}

      {/* Honest Execution Queue Notice */}
      <div
        role="note"
        className="flex items-start gap-2.5 rounded-xl border border-sky-200 bg-sky-50 px-4 py-3 text-xs leading-5 text-sky-950"
      >
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-sky-700" />
        <p>
          <strong>Isolated Sandbox Queue:</strong> Practice submissions are stored in PostgreSQL and queued in the
          BalaTalent job queue (<code>pending_sandbox_provisioning</code>). Automated test verdicts will execute once
          the dedicated sandbox runner host is provisioned—no simulated pass/fail scores are generated.
        </p>
      </div>

      {/* Main Split: Challenge Bank + Editor & Submissions */}
      <div className="grid gap-6 lg:grid-cols-12">
        {/* Challenge Catalog */}
        <section
          aria-labelledby="coding-catalog-heading"
          className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs lg:col-span-5 space-y-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-4">
            <div>
              <h2 id="coding-catalog-heading" className="text-base font-black text-eltnoy-navy-800">
                Coding Challenge Bank
              </h2>
              <p className="text-xs text-slate-500">
                Open to all verified learners regardless of age band.
              </p>
            </div>
            <button
              type="button"
              onClick={() => void loadCatalog()}
              disabled={loadingCatalog}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
            >
              <RefreshCw className={`h-3 w-3 ${loadingCatalog ? 'animate-spin' : ''}`} /> Refresh
            </button>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="bt-coding-difficulty" className="block text-[11px] font-bold text-slate-600">
                Difficulty
              </label>
              <select
                id="bt-coding-difficulty"
                value={difficultyFilter}
                onChange={(e) => setDifficultyFilter(e.target.value as SkillLevel | '')}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-800"
              >
                <option value="">All Levels</option>
                {SKILL_LEVELS.map((lvl) => (
                  <option key={lvl} value={lvl}>
                    {LEVEL_LABELS[lvl]}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="bt-coding-language" className="block text-[11px] font-bold text-slate-600">
                Language
              </label>
              <select
                id="bt-coding-language"
                value={languageFilter}
                onChange={(e) => setLanguageFilter(e.target.value as CodingLanguage | '')}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-800"
              >
                <option value="">All Languages</option>
                {CODING_LANGUAGES.map((lang) => (
                  <option key={lang} value={lang}>
                    {LANGUAGE_LABELS[lang]}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {loadingCatalog && challenges.length === 0 ? (
            <p className="py-6 text-center text-xs text-slate-500">Loading published coding challenges…</p>
          ) : challenges.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50 p-6 text-center">
              <Code2 className="mx-auto h-6 w-6 text-slate-400" />
              <p className="mt-2 text-xs font-bold text-slate-700">No published coding challenges yet</p>
              <p className="mt-1 text-[11px] text-slate-500">
                Once your institution or platform publishes challenges matching these filters, they will appear here.
              </p>
            </div>
          ) : (
            <ul className="space-y-3">
              {challenges.map((item) => {
                const isSelected = selectedChallengeId === item.id;
                return (
                  <li
                    key={item.id}
                    className={`rounded-xl border p-4 transition ${
                      isSelected ? 'border-brand-600 bg-brand-50/30' : 'border-slate-200 bg-white'
                    }`}
                  >
                    <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                      <span className="rounded-md bg-slate-100 px-2 py-0.5 font-bold text-slate-700">
                        {LEVEL_LABELS[item.difficulty]}
                      </span>
                      {item.youthSafe && (
                        <span className="inline-flex items-center gap-1 rounded-md bg-emerald-50 px-2 py-0.5 font-semibold text-emerald-700">
                          <ShieldCheck className="h-3 w-3" /> Youth-Safe
                        </span>
                      )}
                      <span className="rounded-md bg-brand-50 px-2 py-0.5 font-semibold text-brand-700">
                        {item.sampleCaseCount ?? 0} sample cases
                      </span>
                    </div>

                    <h3 className="mt-2 text-sm font-black text-eltnoy-navy-800">{item.title}</h3>

                    <div className="mt-2 flex flex-wrap gap-1">
                      {item.allowedLanguages.map((lang) => (
                        <span
                          key={lang}
                          className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600"
                        >
                          {LANGUAGE_LABELS[lang]}
                        </span>
                      ))}
                    </div>

                    <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
                      <div className="flex items-center gap-3 text-[11px] text-slate-500">
                        <span className="inline-flex items-center gap-1">
                          <Clock className="h-3 w-3" /> {item.timeLimitMs}ms
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <Cpu className="h-3 w-3" /> {item.memoryLimitMb}MB
                        </span>
                      </div>

                      <button
                        type="button"
                        onClick={() => void loadDetail(item.id)}
                        className="inline-flex items-center gap-1 rounded-lg bg-brand-700 px-3 py-1.5 text-xs font-bold text-white hover:bg-brand-600"
                      >
                        Solve <ChevronRight className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        {/* Problem Statement, Sample Cases & Code Editor */}
        <section
          aria-labelledby="coding-editor-heading"
          className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs lg:col-span-7 space-y-5"
        >
          <div className="flex items-center gap-2 border-b border-slate-100 pb-4">
            <Terminal className="h-4 w-4 text-brand-700" />
            <h2 id="coding-editor-heading" className="text-base font-black text-eltnoy-navy-800">
              Practice Editor &amp; Submissions
            </h2>
          </div>

          {!selectedChallengeId ? (
            <div className="py-14 text-center">
              <Code2 className="mx-auto h-7 w-7 text-slate-300" />
              <p className="mt-2 text-xs font-semibold text-slate-600">
                Select a coding challenge from the bank to view sample test cases and submit a practice solution.
              </p>
            </div>
          ) : loadingDetail ? (
            <p className="py-10 text-center text-xs text-slate-500">Loading challenge details…</p>
          ) : detailError ? (
            <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-xs text-red-900">
              {detailError}
            </div>
          ) : detail ? (
            <div className="space-y-5">
              {/* Statement */}
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-black text-eltnoy-navy-800">{detail.challenge.title}</h3>
                  <div className="flex items-center gap-2 text-[11px] font-semibold text-slate-600">
                    <span>{LEVEL_LABELS[detail.challenge.difficulty]}</span>
                    <span>•</span>
                    <span>{detail.challenge.timeLimitMs}ms</span>
                    <span>•</span>
                    <span>{detail.challenge.memoryLimitMb}MB</span>
                  </div>
                </div>
                <p className="whitespace-pre-wrap text-xs leading-6 text-slate-700">{detail.challenge.statement}</p>
              </div>

              {/* Sample Test Cases */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                    Sample Test Cases ({detail.sampleTestCases.length})
                  </h4>
                  <span className="text-[11px] text-slate-400">Hidden grading cases stay server-side</span>
                </div>
                {detail.sampleTestCases.length === 0 ? (
                  <p className="rounded-xl border border-dashed border-slate-200 bg-slate-50 p-3 text-xs text-slate-500">
                    No sample test cases published for this challenge.
                  </p>
                ) : (
                  <div className="grid gap-3 sm:grid-cols-2">
                    {detail.sampleTestCases.map((tc) => (
                      <div key={tc.id} className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 text-xs space-y-2">
                        <p className="font-bold text-slate-700">Sample #{tc.position}</p>
                        <div>
                          <span className="text-[10px] font-bold uppercase text-slate-500">Input</span>
                          <pre className="mt-0.5 overflow-x-auto rounded-lg bg-white p-2 font-mono text-[11px] text-slate-800 border border-slate-200">
                            {tc.inputText || '(empty)'}
                          </pre>
                        </div>
                        <div>
                          <span className="text-[10px] font-bold uppercase text-slate-500">Expected Output</span>
                          <pre className="mt-0.5 overflow-x-auto rounded-lg bg-white p-2 font-mono text-[11px] text-slate-800 border border-slate-200">
                            {tc.expectedOutput || '(empty)'}
                          </pre>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Submission Form */}
              {submitBanner && (
                <div
                  role={submitBanner.kind === 'error' ? 'alert' : 'status'}
                  aria-live="assertive"
                  className={`flex items-start gap-2 rounded-xl border px-3.5 py-2.5 text-xs font-medium ${
                    submitBanner.kind === 'success'
                      ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                      : 'border-red-200 bg-red-50 text-red-900'
                  }`}
                >
                  {submitBanner.kind === 'success' ? (
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                  ) : (
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
                  )}
                  <span>{submitBanner.message}</span>
                </div>
              )}

              <form onSubmit={(e) => void handleSubmitCode(e)} className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <label htmlFor="bt-editor-language" className="block text-xs font-bold text-slate-700">
                      Language
                    </label>
                    <select
                      id="bt-editor-language"
                      value={language}
                      onChange={(e) => handleLanguageChange(e.target.value as CodingLanguage)}
                      className="mt-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800"
                    >
                      {detail.challenge.allowedLanguages.map((lang) => (
                        <option key={lang} value={lang}>
                          {LANGUAGE_LABELS[lang]}
                        </option>
                      ))}
                    </select>
                  </div>
                  <span className="text-[11px] text-slate-400">{sourceCode.length}/65536 chars</span>
                </div>

                <div>
                  <label htmlFor="bt-source-code" className="sr-only">
                    Solution source code
                  </label>
                  <textarea
                    id="bt-source-code"
                    rows={12}
                    maxLength={65536}
                    spellCheck={false}
                    value={sourceCode}
                    onChange={(e) => setSourceCode(e.target.value)}
                    placeholder={`Write your ${LANGUAGE_LABELS[language]} solution here…`}
                    className="w-full rounded-xl border border-slate-300 bg-slate-950 p-3.5 font-mono text-xs leading-5 text-slate-100 focus:border-brand-600 focus:outline-none focus:ring-2 focus:ring-brand-200"
                  />
                </div>

                <div className="flex items-center justify-end">
                  <button
                    type="submit"
                    disabled={submitting}
                    className="inline-flex items-center gap-2 rounded-lg bg-brand-700 px-5 py-2.5 text-xs font-bold text-white hover:bg-brand-600 disabled:opacity-50"
                  >
                    <Send className="h-3.5 w-3.5" />
                    {submitting ? 'Queuing Submission…' : 'Submit Practice Solution'}
                  </button>
                </div>
              </form>

              {/* Challenge Submissions */}
              <div className="border-t border-slate-100 pt-4 space-y-2">
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  Submissions for This Challenge ({detail.recentSubmissions.length})
                </h4>
                {detail.recentSubmissions.length === 0 ? (
                  <p className="text-xs text-slate-500">No submissions yet for this challenge.</p>
                ) : (
                  <ul className="space-y-2">
                    {detail.recentSubmissions.map((sub) => (
                      <li
                        key={sub.id}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 text-xs"
                      >
                        <div className="flex flex-wrap items-center gap-2">
                          <span className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${submissionBadgeClasses(sub.status)}`}>
                            {SUBMISSION_STATUS_LABELS[sub.status]}
                          </span>
                          <span className="font-bold text-slate-800">{LANGUAGE_LABELS[sub.language]}</span>
                          <span className="text-[11px] text-slate-500">
                            {sub.passedCases}/{sub.totalCases} cases
                          </span>
                        </div>
                        <span className="text-[11px] text-slate-500">{formatTimestamp(sub.submittedAt)}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          ) : null}
        </section>
      </div>

      {/* Recent Submissions Across All Challenges */}
      <section
        aria-labelledby="all-submissions-heading"
        className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs"
      >
        <div className="flex items-center gap-2">
          <History className="h-4 w-4 text-brand-700" />
          <h2 id="all-submissions-heading" className="text-sm font-black text-eltnoy-navy-800">
            My Recent Practice Submissions ({allSubmissions.length})
          </h2>
        </div>

        {allSubmissions.length === 0 ? (
          <p className="mt-3 rounded-xl border border-dashed border-slate-200 bg-slate-50 p-4 text-center text-xs text-slate-500">
            You have not submitted any coding practice solutions yet.
          </p>
        ) : (
          <ul className="mt-3 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
            {allSubmissions.slice(0, 9).map((sub) => (
              <li
                key={sub.id}
                className="rounded-xl border border-slate-200 bg-slate-50/60 p-3 text-xs space-y-1.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-slate-800">{LANGUAGE_LABELS[sub.language]}</span>
                  <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${submissionBadgeClasses(sub.status)}`}>
                    {SUBMISSION_STATUS_LABELS[sub.status]}
                  </span>
                </div>
                <p className="text-[11px] text-slate-500">
                  Backend: <code>{sub.executionBackend}</code>
                </p>
                <div className="flex items-center justify-between text-[11px] text-slate-500">
                  <span>
                    {sub.passedCases}/{sub.totalCases} cases
                  </span>
                  <span>{formatTimestamp(sub.submittedAt)}</span>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
