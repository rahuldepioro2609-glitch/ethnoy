import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Award,
  CheckCircle2,
  ClipboardCheck,
  ExternalLink,
  RefreshCw,
  Search,
  ShieldCheck,
} from 'lucide-react';
import {
  claimSkillVerification,
  fetchLearnerSkillVerifications,
  fetchSkillAssessments,
  formatBalaTalentError,
  type BalaTalentSkillVerification,
  type LearnerSkillAssessmentItem,
} from './api';

export interface SkillAssessmentsPanelProps {
  onOpenDashboard?: () => void;
}

type AssessmentFilter = 'all' | 'verified' | 'ready' | 'unattempted';

function formatTimestamp(iso: string | null): string {
  if (!iso) return '—';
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

export function SkillAssessmentsPanel({ onOpenDashboard }: SkillAssessmentsPanelProps) {
  const [assessments, setAssessments] = useState<LearnerSkillAssessmentItem[]>([]);
  const [verifications, setVerifications] = useState<BalaTalentSkillVerification[]>([]);
  const [loading, setLoading] = useState(false);
  const [claimingId, setClaimingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<AssessmentFilter>('all');

  const loadAssessments = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [assessmentsRes, verificationsRes] = await Promise.all([
        fetchSkillAssessments(),
        fetchLearnerSkillVerifications(),
      ]);
      setAssessments(assessmentsRes.assessments);
      setVerifications(verificationsRes.verifications);
    } catch (err) {
      setError(formatBalaTalentError(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAssessments();
  }, [loadAssessments]);

  const handleClaimVerification = async (assessment: LearnerSkillAssessmentItem) => {
    setClaimingId(assessment.id);
    setError(null);
    setNotice(null);
    try {
      const result = await claimSkillVerification(assessment.id);
      setNotice(
        result.alreadyVerified
          ? `Skill verification for "${assessment.title}" is already recorded on your profile.`
          : `Verified skill earned for "${assessment.title}" (${result.verification.scorePct}% on CBT exam ${result.verification.examCode}).`,
      );
      await loadAssessments();
    } catch (err) {
      setError(formatBalaTalentError(err));
    } finally {
      setClaimingId(null);
    }
  };

  const submittedCount = assessments.filter((item) => item.attemptStatus === 'submitted').length;
  const verifiedCount = verifications.filter((item) => item.status === 'verified').length;

  const filterCounts = useMemo(() => {
    let verified = 0;
    let ready = 0;
    let unattempted = 0;
    for (const a of assessments) {
      if (a.verificationStatus === 'verified') {
        verified += 1;
      } else if (
        a.attemptStatus === 'submitted' &&
        a.attemptScorePct !== null &&
        a.attemptScorePct >= a.passingPercentage &&
        a.verificationStatus !== 'revoked'
      ) {
        ready += 1;
      } else if (!a.attemptStatus) {
        unattempted += 1;
      }
    }
    return { all: assessments.length, verified, ready, unattempted };
  }, [assessments]);

  const filteredAssessments = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return assessments.filter((a) => {
      if (statusFilter === 'verified' && a.verificationStatus !== 'verified') return false;
      if (
        statusFilter === 'ready' &&
        !(
          a.verificationStatus !== 'verified' &&
          a.verificationStatus !== 'revoked' &&
          a.attemptStatus === 'submitted' &&
          a.attemptScorePct !== null &&
          a.attemptScorePct >= a.passingPercentage
        )
      ) {
        return false;
      }
      if (statusFilter === 'unattempted' && a.attemptStatus) return false;
      if (!q) return true;
      return (
        a.title.toLowerCase().includes(q) ||
        (a.skillName ?? a.skillId).toLowerCase().includes(q) ||
        a.examCode.toLowerCase().includes(q) ||
        (a.description ?? '').toLowerCase().includes(q)
      );
    });
  }, [assessments, searchQuery, statusFilter]);

  return (
    <div className="space-y-6">
      {/* Youth-Safe Unlocked Notice (ADR-002) */}
      <div className="flex flex-wrap items-start justify-between gap-3 rounded-2xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3.5 text-xs text-emerald-950 dark:text-emerald-200">
        <div className="flex items-start gap-2.5">
          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
          <div>
            <p className="font-bold">
              Youth-Safe CBT / MCQ Skill Assessments (Open to All Learners)
            </p>
            <p className="mt-0.5 leading-5 text-emerald-900/90 dark:text-emerald-200/80">
              Skill assessments reuse your finalized scores from Eltnoy&apos;s Online Exam (CBT) engine — no
              synthetic or mocked scores are ever generated. Complete the linked exam, then claim your verified
              skill badge here.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => void loadAssessments()}
          disabled={loading}
          className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/40 bg-white px-3 py-1.5 text-xs font-bold text-emerald-900 hover:bg-emerald-50 disabled:opacity-50 dark:bg-[#161B22] dark:text-emerald-300 dark:hover:bg-[#1C2128]"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          Refresh
        </button>
      </div>

      {/* Summary KPIs */}
      <dl className="grid gap-3 sm:grid-cols-3">
        <div className="rounded-2xl border border-[#D0D7DE] bg-white p-4 shadow-xs dark:border-[#2D333B] dark:bg-[#161B22]">
          <dt className="text-[11px] font-bold uppercase tracking-wider text-[#656D76] dark:text-[#8B949E]">
            Published Assessments
          </dt>
          <dd className="mt-1 text-2xl font-black text-[#1F2328] dark:text-white">{assessments.length}</dd>
        </div>
        <div className="rounded-2xl border border-[#D0D7DE] bg-white p-4 shadow-xs dark:border-[#2D333B] dark:bg-[#161B22]">
          <dt className="text-[11px] font-bold uppercase tracking-wider text-[#656D76] dark:text-[#8B949E]">
            Submitted CBT Attempts
          </dt>
          <dd className="mt-1 text-2xl font-black text-[#0284C7] dark:text-[#38BDF8]">{submittedCount}</dd>
        </div>
        <div className="rounded-2xl border border-[#D0D7DE] bg-white p-4 shadow-xs dark:border-[#2D333B] dark:bg-[#161B22]">
          <dt className="text-[11px] font-bold uppercase tracking-wider text-[#656D76] dark:text-[#8B949E]">
            Verified Skills Earned
          </dt>
          <dd className="mt-1 text-2xl font-black text-emerald-600 dark:text-emerald-400">{verifiedCount}</dd>
        </div>
      </dl>

      {error && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-xl border border-red-400/50 bg-red-500/10 px-4 py-3 text-xs font-medium text-red-900 dark:text-red-200"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-500" />
          <span>{error}</span>
        </div>
      )}

      {notice && (
        <div
          role="status"
          aria-live="polite"
          className="flex items-start gap-2 rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-4 py-3 text-xs font-medium text-emerald-900 dark:text-emerald-200"
        >
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-500" />
          <span>{notice}</span>
        </div>
      )}

      {/* Published Skill Assessments Catalog */}
      <section aria-labelledby="bt-assessments-catalog-heading" className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2
            id="bt-assessments-catalog-heading"
            className="flex items-center gap-2 text-base font-black text-[#1F2328] dark:text-white"
          >
            <ClipboardCheck className="h-4 w-4 text-[#0284C7] dark:text-[#38BDF8]" />
            Published Skill Assessments
          </h2>
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#8B949E]" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search skill or exam…"
                aria-label="Search skill assessments"
                className="w-48 rounded-lg border border-[#D0D7DE] bg-white py-1.5 pl-8 pr-2.5 text-xs text-[#1F2328] placeholder:text-[#656D76] focus:border-[#38BDF8] focus:outline-none dark:border-[#2D333B] dark:bg-[#161B22] dark:text-[#F0F6FC] dark:placeholder:text-[#8B949E]"
              />
            </div>
            {onOpenDashboard && (
              <button
                type="button"
                onClick={onOpenDashboard}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#D0D7DE] bg-white px-3 py-1.5 text-xs font-bold text-[#1F2328] hover:border-[#38BDF8] dark:border-[#2D333B] dark:bg-[#161B22] dark:text-[#F0F6FC]"
              >
                <ExternalLink className="h-3.5 w-3.5" />
                Go to CBT Exams
              </button>
            )}
          </div>
        </div>

        {/* Status Filter Pills */}
        <div className="flex flex-wrap gap-1.5">
          {(
            [
              ['all', `All (${filterCounts.all})`],
              ['verified', `Verified (${filterCounts.verified})`],
              ['ready', `Ready to Claim (${filterCounts.ready})`],
              ['unattempted', `Not Attempted (${filterCounts.unattempted})`],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setStatusFilter(id)}
              className={`rounded-full border px-3 py-1 text-[11px] font-semibold transition ${
                statusFilter === id
                  ? 'border-[#38BDF8] bg-[#38BDF8]/15 text-[#0284C7] dark:text-[#38BDF8]'
                  : 'border-[#D0D7DE] bg-white text-[#656D76] hover:text-[#1F2328] dark:border-[#2D333B] dark:bg-[#161B22] dark:text-[#C9D1D9] dark:hover:text-white'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {loading && assessments.length === 0 ? (
          <p className="rounded-2xl border border-[#D0D7DE] bg-white p-6 text-center text-xs text-[#656D76] dark:border-[#2D333B] dark:bg-[#161B22] dark:text-[#8B949E]">
            Loading published skill assessments…
          </p>
        ) : filteredAssessments.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-[#D0D7DE] bg-white p-8 text-center text-xs text-[#656D76] dark:border-[#2D333B] dark:bg-[#161B22] dark:text-[#8B949E]">
            {assessments.length === 0
              ? 'No skill assessments are currently published in your scope.'
              : 'No assessments match your current search or filter.'}
          </div>
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {filteredAssessments.map((assessment) => {
              const isVerified = assessment.verificationStatus === 'verified';
              const isRevoked = assessment.verificationStatus === 'revoked';
              const isSubmitted = assessment.attemptStatus === 'submitted';
              const belowPassing =
                isSubmitted
                && assessment.attemptScorePct !== null
                && assessment.attemptScorePct < assessment.passingPercentage;
              const isClaiming = claimingId === assessment.id;
              const scorePct = assessment.attemptScorePct;

              return (
                <article
                  key={assessment.id}
                  className="flex flex-col justify-between rounded-2xl border border-[#D0D7DE] bg-white p-5 shadow-xs transition hover:border-[#38BDF8]/60 dark:border-[#2D333B] dark:bg-[#161B22]"
                >
                  <div>
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <h3 className="text-sm font-black text-[#1F2328] dark:text-white">{assessment.title}</h3>
                        <p className="mt-0.5 text-xs text-[#656D76] dark:text-[#8B949E]">
                          Skill:{' '}
                          <strong className="text-[#1F2328] dark:text-[#F0F6FC]">
                            {assessment.skillName ?? assessment.skillId}
                          </strong>
                        </p>
                      </div>
                      {isVerified ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-bold text-emerald-700 dark:text-emerald-400">
                          <Award className="h-3 w-3" /> Verified
                        </span>
                      ) : isRevoked ? (
                        <span className="rounded-full bg-rose-500/15 px-2.5 py-0.5 text-[11px] font-bold text-rose-700 dark:text-rose-400">
                          Revoked
                        </span>
                      ) : (
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                            assessment.attemptStatus === 'submitted'
                              ? 'bg-[#38BDF8]/15 text-[#0284C7] dark:text-[#38BDF8]'
                              : assessment.attemptStatus === 'in_progress'
                                ? 'bg-amber-500/15 text-amber-800 dark:text-amber-300'
                                : 'bg-[#F6F8FA] text-[#656D76] dark:bg-[#1C2128] dark:text-[#8B949E]'
                          }`}
                        >
                          {assessment.attemptStatus === 'submitted'
                            ? 'Attempt Submitted'
                            : assessment.attemptStatus === 'in_progress'
                              ? 'Attempt In Progress'
                              : 'Not Attempted'}
                        </span>
                      )}
                    </div>

                    {assessment.description && (
                      <p className="mt-2.5 text-xs leading-5 text-[#656D76] dark:text-[#8B949E]">
                        {assessment.description}
                      </p>
                    )}

                    <div className="mt-3 flex flex-wrap items-center gap-2 text-[11px] text-[#656D76] dark:text-[#C9D1D9]">
                      <span className="rounded-md border border-[#D0D7DE] bg-[#F6F8FA] px-2 py-0.5 font-mono font-semibold text-[#1F2328] dark:border-[#2D333B] dark:bg-[#1C2128] dark:text-[#F0F6FC]">
                        Exam: {assessment.examCode}
                      </span>
                      <span className="rounded-md border border-[#D0D7DE] bg-[#F6F8FA] px-2 py-0.5 font-semibold dark:border-[#2D333B] dark:bg-[#1C2128]">
                        Pass: {assessment.passingPercentage}%
                      </span>
                      {scorePct !== null && (
                        <span className="rounded-md border border-[#38BDF8]/40 bg-[#38BDF8]/10 px-2 py-0.5 font-bold text-[#0284C7] dark:text-[#38BDF8]">
                          Your Score: {scorePct}%
                        </span>
                      )}
                    </div>

                    {/* Visual Score vs Passing Bar */}
                    {scorePct !== null && (
                      <div className="mt-3 space-y-1">
                        <div className="flex items-center justify-between text-[10px] font-semibold text-[#656D76] dark:text-[#8B949E]">
                          <span>Recorded Score</span>
                          <span>
                            {scorePct}% / {assessment.passingPercentage}% required
                          </span>
                        </div>
                        <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#EBEDF0] dark:bg-[#21262D]">
                          <div
                            className={`h-full rounded-full transition-all ${
                              scorePct >= assessment.passingPercentage ? 'bg-emerald-500' : 'bg-amber-500'
                            }`}
                            style={{ width: `${Math.min(100, Math.max(0, scorePct))}%` }}
                          />
                        </div>
                      </div>
                    )}
                  </div>

                  <div className="mt-4 border-t border-[#D0D7DE]/70 pt-3 dark:border-[#2D333B]/70">
                    {isVerified ? (
                      <p className="text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                        Verified on {formatTimestamp(assessment.verifiedAt)}
                      </p>
                    ) : isRevoked ? (
                      <p className="text-xs text-rose-600 dark:text-rose-400">
                        This skill verification was revoked. Contact your institution administrator for details.
                      </p>
                    ) : isSubmitted ? (
                      <div className="space-y-2">
                        {belowPassing && (
                          <p className="text-xs text-amber-700 dark:text-amber-300">
                            Your recorded CBT score ({assessment.attemptScorePct}%) is below the required{' '}
                            {assessment.passingPercentage}% passing threshold.
                          </p>
                        )}
                        <button
                          type="button"
                          disabled={isClaiming || belowPassing}
                          onClick={() => void handleClaimVerification(assessment)}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-[#2EB4F0] px-3.5 py-2 text-xs font-bold text-[#07111A] hover:bg-[#49C2F7] disabled:cursor-not-allowed disabled:opacity-50"
                        >
                          <Award className="h-3.5 w-3.5" />
                          {isClaiming ? 'Verifying Attempt…' : 'Claim Verified Skill'}
                        </button>
                      </div>
                    ) : (
                      <p className="text-xs text-[#656D76] dark:text-[#8B949E]">
                        Complete and submit CBT exam{' '}
                        <code className="font-semibold text-[#1F2328] dark:text-[#F0F6FC]">
                          {assessment.examCode}
                        </code>{' '}
                        to unlock skill verification.
                      </p>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* Earned Skill Verifications Ledger */}
      <section aria-labelledby="bt-verifications-ledger-heading" className="space-y-3">
        <h2
          id="bt-verifications-ledger-heading"
          className="flex items-center gap-2 text-base font-black text-[#1F2328] dark:text-white"
        >
          <Award className="h-4 w-4 text-emerald-500" />
          My Verified Skills Ledger ({verifications.length})
        </h2>

        {verifications.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-[#D0D7DE] bg-white p-6 text-center text-xs text-[#656D76] dark:border-[#2D333B] dark:bg-[#161B22] dark:text-[#8B949E]">
            No verified skills claimed yet. Pass a linked CBT assessment above to record your first verification.
          </div>
        ) : (
          <ul className="space-y-2.5">
            {verifications.map((ver) => (
              <li
                key={ver.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#D0D7DE] bg-white px-4 py-3.5 shadow-xs dark:border-[#2D333B] dark:bg-[#161B22]"
              >
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-black text-[#1F2328] dark:text-white">
                      {ver.skillName ?? ver.skillId}
                    </span>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                        ver.status === 'verified'
                          ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400'
                          : 'bg-rose-500/15 text-rose-700 dark:text-rose-400'
                      }`}
                    >
                      {ver.status}
                    </span>
                  </div>
                  <p className="mt-0.5 text-xs text-[#656D76] dark:text-[#8B949E]">
                    {ver.assessmentTitle ?? ver.assessmentSlug ?? ver.assessmentId} · Exam{' '}
                    <code className="font-semibold text-[#1F2328] dark:text-[#F0F6FC]">{ver.examCode}</code> · Verified{' '}
                    {formatTimestamp(ver.verifiedAt)}
                  </p>
                  {ver.status === 'revoked' && ver.revokeReason && (
                    <p className="mt-1 text-xs text-rose-600 dark:text-rose-400">Reason: {ver.revokeReason}</p>
                  )}
                </div>

                <div className="text-right">
                  <p className="text-sm font-black text-emerald-600 dark:text-emerald-400">{ver.scorePct}%</p>
                  <p className="text-[11px] text-[#656D76] dark:text-[#8B949E]">
                    {ver.totalScore} / {ver.maxScore} (Pass ≥ {ver.passingPercentageSnapshot}%)
                  </p>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
