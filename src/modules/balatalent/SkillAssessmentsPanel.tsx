import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  Award,
  CheckCircle2,
  ClipboardCheck,
  ExternalLink,
  RefreshCw,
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

  return (
    <div className="space-y-6">
      {/* Youth-Safe Unlocked Notice (ADR-002) */}
      <div className="flex flex-wrap items-start justify-between gap-3 rounded-2xl border border-emerald-200 bg-emerald-50/70 px-4 py-3.5 text-xs text-emerald-950">
        <div className="flex items-start gap-2.5">
          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" />
          <div>
            <p className="font-bold">
              Youth-Safe CBT / MCQ Skill Assessments (Open to All Learners)
            </p>
            <p className="mt-0.5 leading-5 text-emerald-900">
              Skill assessments reuse your finalized scores from Eltnoy&apos;s Online Exam (CBT) engine — no
              synthetic or mocked scores are ever generated. Complete the linked exam in your Student Dashboard,
              then claim your verified skill badge here.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => void loadAssessments()}
          disabled={loading}
          className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-300 bg-white px-3 py-1.5 text-xs font-bold text-emerald-900 hover:bg-emerald-50 disabled:opacity-50"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          Refresh
        </button>
      </div>

      {/* Summary KPIs */}
      <dl className="grid gap-3 sm:grid-cols-3">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
          <dt className="text-xs font-semibold text-slate-500">Published Assessments</dt>
          <dd className="mt-1 text-2xl font-black text-eltnoy-navy-800">{assessments.length}</dd>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
          <dt className="text-xs font-semibold text-slate-500">Submitted CBT Attempts</dt>
          <dd className="mt-1 text-2xl font-black text-indigo-700">{submittedCount}</dd>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
          <dt className="text-xs font-semibold text-slate-500">Verified Skills Earned</dt>
          <dd className="mt-1 text-2xl font-black text-emerald-700">{verifiedCount}</dd>
        </div>
      </dl>

      {error && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-red-900"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
          <span>{error}</span>
        </div>
      )}

      {notice && (
        <div
          role="status"
          aria-live="polite"
          className="flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-medium text-emerald-900"
        >
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
          <span>{notice}</span>
        </div>
      )}

      {/* Published Skill Assessments Catalog */}
      <section aria-labelledby="bt-assessments-catalog-heading" className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2
            id="bt-assessments-catalog-heading"
            className="flex items-center gap-2 text-base font-black text-eltnoy-navy-800"
          >
            <ClipboardCheck className="h-4 w-4 text-brand-700" />
            Published Skill Assessments
          </h2>
          {onOpenDashboard && (
            <button
              type="button"
              onClick={onOpenDashboard}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-50"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              Go to CBT Exams
            </button>
          )}
        </div>

        {loading && assessments.length === 0 ? (
          <p className="rounded-2xl border border-slate-200 bg-white p-6 text-center text-xs text-slate-500">
            Loading published skill assessments…
          </p>
        ) : assessments.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-600">
            No skill assessments are currently published in your scope.
          </div>
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {assessments.map((assessment) => {
              const isVerified = assessment.verificationStatus === 'verified';
              const isRevoked = assessment.verificationStatus === 'revoked';
              const isSubmitted = assessment.attemptStatus === 'submitted';
              const belowPassing =
                isSubmitted
                && assessment.attemptScorePct !== null
                && assessment.attemptScorePct < assessment.passingPercentage;
              const isClaiming = claimingId === assessment.id;

              return (
                <article
                  key={assessment.id}
                  className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-xs"
                >
                  <div>
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <h3 className="text-sm font-black text-eltnoy-navy-800">{assessment.title}</h3>
                        <p className="mt-0.5 text-xs text-slate-500">
                          Skill: <strong className="text-slate-700">{assessment.skillName ?? assessment.skillId}</strong>
                        </p>
                      </div>
                      {isVerified ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-bold text-emerald-800">
                          <Award className="h-3 w-3" /> Verified
                        </span>
                      ) : isRevoked ? (
                        <span className="rounded-full bg-rose-100 px-2.5 py-0.5 text-[11px] font-bold text-rose-800">
                          Revoked
                        </span>
                      ) : (
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                            assessment.attemptStatus === 'submitted'
                              ? 'bg-indigo-100 text-indigo-800'
                              : assessment.attemptStatus === 'in_progress'
                                ? 'bg-amber-100 text-amber-900'
                                : 'bg-slate-100 text-slate-700'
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
                      <p className="mt-2.5 text-xs leading-5 text-slate-600">{assessment.description}</p>
                    )}

                    <div className="mt-3 flex flex-wrap items-center gap-2 text-[11px] text-slate-600">
                      <span className="rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 font-mono font-semibold text-slate-800">
                        Exam: {assessment.examCode}
                      </span>
                      <span className="rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 font-semibold">
                        Pass: {assessment.passingPercentage}%
                      </span>
                      {assessment.attemptScorePct !== null && (
                        <span className="rounded-md border border-indigo-200 bg-indigo-50 px-2 py-0.5 font-bold text-indigo-900">
                          Your Score: {assessment.attemptScorePct}%
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="mt-4 border-t border-slate-100 pt-3">
                    {isVerified ? (
                      <p className="text-xs font-semibold text-emerald-700">
                        Verified on {formatTimestamp(assessment.verifiedAt)}
                      </p>
                    ) : isRevoked ? (
                      <p className="text-xs text-rose-700">
                        This skill verification was revoked. Contact your institution administrator for details.
                      </p>
                    ) : isSubmitted ? (
                      <div className="space-y-2">
                        {belowPassing && (
                          <p className="text-xs text-amber-800">
                            Your recorded CBT score ({assessment.attemptScorePct}%) is below the required{' '}
                            {assessment.passingPercentage}% passing threshold.
                          </p>
                        )}
                        <button
                          type="button"
                          disabled={isClaiming || belowPassing}
                          onClick={() => void handleClaimVerification(assessment)}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-brand-700 px-3.5 py-2 text-xs font-bold text-white hover:bg-brand-600 disabled:cursor-not-allowed disabled:opacity-50"
                        >
                          <Award className="h-3.5 w-3.5" />
                          {isClaiming ? 'Verifying Attempt…' : 'Claim Verified Skill'}
                        </button>
                      </div>
                    ) : (
                      <p className="text-xs text-slate-600">
                        Complete and submit CBT exam{' '}
                        <code className="font-semibold text-slate-800">{assessment.examCode}</code> in your
                        Student Dashboard to unlock skill verification.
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
          className="flex items-center gap-2 text-base font-black text-eltnoy-navy-800"
        >
          <Award className="h-4 w-4 text-emerald-700" />
          My Verified Skills Ledger ({verifications.length})
        </h2>

        {verifications.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-6 text-center text-xs text-slate-500">
            No verified skills claimed yet. Pass a linked CBT assessment above to record your first verification.
          </div>
        ) : (
          <ul className="space-y-2.5">
            {verifications.map((ver) => (
              <li
                key={ver.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-3.5 shadow-xs"
              >
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-black text-eltnoy-navy-800">
                      {ver.skillName ?? ver.skillId}
                    </span>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                        ver.status === 'verified'
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-rose-100 text-rose-800'
                      }`}
                    >
                      {ver.status}
                    </span>
                  </div>
                  <p className="mt-0.5 text-xs text-slate-600">
                    {ver.assessmentTitle ?? ver.assessmentSlug ?? ver.assessmentId} · Exam{' '}
                    <code className="font-semibold text-slate-800">{ver.examCode}</code> · Verified{' '}
                    {formatTimestamp(ver.verifiedAt)}
                  </p>
                  {ver.status === 'revoked' && ver.revokeReason && (
                    <p className="mt-1 text-xs text-rose-700">Reason: {ver.revokeReason}</p>
                  )}
                </div>

                <div className="text-right">
                  <p className="text-sm font-black text-emerald-700">{ver.scorePct}%</p>
                  <p className="text-[11px] text-slate-500">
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
