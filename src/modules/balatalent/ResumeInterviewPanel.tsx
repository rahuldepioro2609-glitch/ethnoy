import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Archive,
  CheckCircle2,
  Download,
  Eye,
  FileText,
  Info,
  Mic,
  Plus,
  Printer,
  RefreshCw,
  Save,
  Trash2,
} from 'lucide-react';
import {
  INTERVIEW_DIFFICULTIES,
  INTERVIEW_TRACKS,
  archiveInterviewSession,
  completeInterviewSession,
  createInterviewSession,
  exportLearnerResumeJson,
  fetchInterviewSessions,
  fetchLearnerResume,
  formatBalaTalentError,
  saveLearnerResume,
  type BalaTalentInterviewSession,
  type InterviewDifficulty,
  type InterviewTrack,
  type ResumeEducationEntry,
  type ResumeExperienceEntry,
  type ResumeLinkEntry,
} from './api';

const TRACK_LABELS: Record<InterviewTrack, string> = {
  frontend: 'Frontend Engineering',
  backend: 'Backend Engineering',
  fullstack: 'Full-Stack Engineering',
  data_ai: 'Data & AI',
  general_cs: 'General Computer Science',
};

const DIFFICULTY_LABELS: Record<InterviewDifficulty, string> = {
  beginner: 'Beginner',
  intermediate: 'Intermediate',
  advanced: 'Advanced',
};

function formatShortDate(iso: string | null): string {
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

function createEmptyEducation(): ResumeEducationEntry {
  return {
    institution: '',
    degree: '',
    field: '',
    startYear: null,
    endYear: null,
    scoreLabel: '',
  };
}

function createEmptyExperience(): ResumeExperienceEntry {
  return {
    organization: '',
    role: '',
    period: '',
    highlights: [],
  };
}

function createEmptyLink(): ResumeLinkEntry {
  return {
    label: '',
    url: '',
  };
}

export function ResumeInterviewPanel() {
  const [section, setSection] = useState<'resume' | 'interviews'>('resume');
  const [showPreview, setShowPreview] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Resume state
  const [fullNameDisplay, setFullNameDisplay] = useState('');
  const [targetRole, setTargetRole] = useState('');
  const [locationLabel, setLocationLabel] = useState('');
  const [summary, setSummary] = useState('');
  const [education, setEducation] = useState<ResumeEducationEntry[]>([]);
  const [experience, setExperience] = useState<ResumeExperienceEntry[]>([]);
  const [links, setLinks] = useState<ResumeLinkEntry[]>([]);
  const [resumeUpdatedAt, setResumeUpdatedAt] = useState<string | null>(null);
  const [savingResume, setSavingResume] = useState(false);
  const [exportingResume, setExportingResume] = useState(false);
  const [resumeStatus, setResumeStatus] = useState<{ kind: 'success' | 'error'; message: string } | null>(null);

  // Interview state
  const [sessions, setSessions] = useState<BalaTalentInterviewSession[]>([]);
  const [newTargetRole, setNewTargetRole] = useState('');
  const [newTrack, setNewTrack] = useState<InterviewTrack>('fullstack');
  const [newDifficulty, setNewDifficulty] = useState<InterviewDifficulty>('intermediate');
  const [creatingSession, setCreatingSession] = useState(false);
  const [selectedSessionId, setSelectedSessionId] = useState<string | null>(null);
  const [draftScores, setDraftScores] = useState<Record<string, { score: number; note: string }>>({});
  const [selfReflection, setSelfReflection] = useState('');
  const [submittingSession, setSubmittingSession] = useState(false);
  const [archivingSessionId, setArchivingSessionId] = useState<string | null>(null);
  const [interviewStatus, setInterviewStatus] = useState<{ kind: 'success' | 'error'; message: string } | null>(null);

  const resumeCompleteness = useMemo(() => {
    const checks: Array<{ label: string; done: boolean }> = [
      { label: 'Name', done: fullNameDisplay.trim().length > 0 },
      { label: 'Target Role', done: targetRole.trim().length > 0 },
      { label: 'Location', done: locationLabel.trim().length > 0 },
      { label: 'Summary', done: summary.trim().length >= 20 },
      { label: 'Education', done: education.some((e) => e.institution.trim() && e.degree.trim()) },
      { label: 'Experience', done: experience.some((e) => e.organization.trim() && e.role.trim()) },
      { label: 'Links', done: links.some((l) => l.label.trim() && l.url.trim()) },
    ];
    const completed = checks.filter((c) => c.done).length;
    const pct = Math.round((completed / checks.length) * 100);
    const missing = checks.filter((c) => !c.done).map((c) => c.label);
    return { pct, completed, total: checks.length, missing };
  }, [fullNameDisplay, targetRole, locationLabel, summary, education, experience, links]);

  const hydrateResume = useCallback((r: {
    fullNameDisplay: string;
    targetRole: string;
    locationLabel: string;
    summary: string;
    education: ResumeEducationEntry[];
    experience: ResumeExperienceEntry[];
    links: ResumeLinkEntry[];
    updatedAt: string;
  }) => {
    setFullNameDisplay(r.fullNameDisplay);
    setTargetRole(r.targetRole);
    setLocationLabel(r.locationLabel);
    setSummary(r.summary);
    setEducation(r.education);
    setExperience(r.experience);
    setLinks(r.links);
    setResumeUpdatedAt(r.updatedAt);
  }, []);

  const hydrateDraftScores = useCallback((session: BalaTalentInterviewSession | undefined) => {
    if (!session) {
      setDraftScores({});
      setSelfReflection('');
      return;
    }
    const existingById = new Map(session.rubricScores.map((s) => [s.questionId, s]));
    const next: Record<string, { score: number; note: string }> = {};
    for (const q of session.questions) {
      const saved = existingById.get(q.id);
      next[q.id] = {
        score: saved?.score ?? 3,
        note: saved?.note ?? '',
      };
    }
    setDraftScores(next);
    setSelfReflection(session.selfReflection);
  }, []);

  const loadData = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const [resumeRes, interviewsRes] = await Promise.all([
        fetchLearnerResume(),
        fetchInterviewSessions(),
      ]);
      hydrateResume(resumeRes.resume);
      setSessions(interviewsRes.sessions);
      const active = interviewsRes.sessions.find((s) => s.status === 'active') ?? interviewsRes.sessions[0];
      if (active) {
        setSelectedSessionId(active.id);
        hydrateDraftScores(active);
      } else {
        setSelectedSessionId(null);
        hydrateDraftScores(undefined);
      }
      if (!newTargetRole && resumeRes.resume.targetRole) {
        setNewTargetRole(resumeRes.resume.targetRole);
      }
    } catch (error) {
      setLoadError(formatBalaTalentError(error));
    } finally {
      setLoading(false);
    }
  }, [hydrateDraftScores, hydrateResume, newTargetRole]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const selectedSession = sessions.find((s) => s.id === selectedSessionId) ?? null;

  const handleSelectSession = (session: BalaTalentInterviewSession) => {
    setSelectedSessionId(session.id);
    hydrateDraftScores(session);
    setInterviewStatus(null);
  };

  const handleSaveResume = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingResume(true);
    setResumeStatus(null);
    try {
      const cleanedEducation = education
        .filter((entry) => entry.institution.trim() && entry.degree.trim())
        .map((entry) => ({
          institution: entry.institution.trim(),
          degree: entry.degree.trim(),
          field: entry.field.trim(),
          startYear: entry.startYear,
          endYear: entry.endYear,
          scoreLabel: entry.scoreLabel.trim(),
        }));
      const cleanedExperience = experience
        .filter((entry) => entry.organization.trim() && entry.role.trim())
        .map((entry) => ({
          organization: entry.organization.trim(),
          role: entry.role.trim(),
          period: entry.period.trim(),
          highlights: entry.highlights.map((h) => h.trim()).filter(Boolean).slice(0, 6),
        }));
      const cleanedLinks = links
        .filter((entry) => entry.label.trim() && entry.url.trim())
        .map((entry) => ({
          label: entry.label.trim(),
          url: entry.url.trim(),
        }));

      const { resume } = await saveLearnerResume({
        fullNameDisplay: fullNameDisplay.trim(),
        targetRole: targetRole.trim(),
        locationLabel: locationLabel.trim(),
        summary: summary.trim(),
        education: cleanedEducation,
        experience: cleanedExperience,
        links: cleanedLinks,
      });
      hydrateResume(resume);
      setResumeStatus({
        kind: 'success',
        message: 'Structured resume saved successfully.',
      });
    } catch (error) {
      setResumeStatus({
        kind: 'error',
        message: formatBalaTalentError(error),
      });
    } finally {
      setSavingResume(false);
    }
  };

  const handleExportJson = async () => {
    setExportingResume(true);
    setResumeStatus(null);
    try {
      const { blob, filename } = await exportLearnerResumeJson();
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = filename;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(url);
      setResumeStatus({
        kind: 'success',
        message: `Exported ${filename} (zero-secret JSON snapshot with verified skills and featured projects).`,
      });
    } catch (error) {
      setResumeStatus({
        kind: 'error',
        message: formatBalaTalentError(error),
      });
    } finally {
      setExportingResume(false);
    }
  };

  const handleCreateSession = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedRole = newTargetRole.trim();
    if (trimmedRole.length < 2) {
      setInterviewStatus({ kind: 'error', message: 'Enter a target role (at least 2 characters).' });
      return;
    }
    setCreatingSession(true);
    setInterviewStatus(null);
    try {
      const { session } = await createInterviewSession({
        targetRole: trimmedRole,
        track: newTrack,
        difficulty: newDifficulty,
      });
      setSessions((prev) => [session, ...prev]);
      setSelectedSessionId(session.id);
      hydrateDraftScores(session);
      setInterviewStatus({
        kind: 'success',
        message: `Started ${TRACK_LABELS[session.track]} (${DIFFICULTY_LABELS[session.difficulty]}) practice session.`,
      });
    } catch (error) {
      setInterviewStatus({
        kind: 'error',
        message: formatBalaTalentError(error),
      });
    } finally {
      setCreatingSession(false);
    }
  };

  const handleCompleteSession = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedSession) return;
    setSubmittingSession(true);
    setInterviewStatus(null);
    try {
      const rubricScores = selectedSession.questions.map((q) => ({
        questionId: q.id,
        score: draftScores[q.id]?.score ?? 3,
        note: (draftScores[q.id]?.note ?? '').trim(),
      }));
      const { session } = await completeInterviewSession(selectedSession.id, {
        rubricScores,
        selfReflection: selfReflection.trim(),
      });
      setSessions((prev) => prev.map((s) => (s.id === session.id ? session : s)));
      hydrateDraftScores(session);
      setInterviewStatus({
        kind: 'success',
        message: `Completed session with a self-evaluation score of ${session.overallScorePct ?? 0}%.`,
      });
    } catch (error) {
      setInterviewStatus({
        kind: 'error',
        message: formatBalaTalentError(error),
      });
    } finally {
      setSubmittingSession(false);
    }
  };

  const handleArchiveSession = async (sessionId: string) => {
    setArchivingSessionId(sessionId);
    setInterviewStatus(null);
    try {
      const { session } = await archiveInterviewSession(sessionId);
      setSessions((prev) => prev.map((s) => (s.id === session.id ? session : s)));
      if (selectedSessionId === session.id) {
        hydrateDraftScores(session);
      }
      setInterviewStatus({
        kind: 'success',
        message: 'Mock interview session archived.',
      });
    } catch (error) {
      setInterviewStatus({
        kind: 'error',
        message: formatBalaTalentError(error),
      });
    } finally {
      setArchivingSessionId(null);
    }
  };

  return (
    <section aria-labelledby="bt-resume-interview-heading" className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-neutral-200 bg-white p-5 shadow-xs dark:border-neutral-800 dark:bg-[#0A0A0A]">
        <div>
          <h2 id="bt-resume-interview-heading" className="text-base font-black text-black dark:text-white">
            Resume Builder &amp; Mock Interview Prep
          </h2>
          <p className="mt-0.5 text-xs text-neutral-600 dark:text-neutral-400">
            Keep a structured, exportable resume and practice with deterministic self-evaluation rubrics.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div
            role="tablist"
            aria-label="Resume and Interview sub-sections"
            className="inline-flex rounded-lg border border-neutral-200 bg-neutral-100 p-1 dark:border-neutral-800 dark:bg-[#141414]"
          >
            <button
              type="button"
              role="tab"
              aria-selected={section === 'resume'}
              onClick={() => setSection('resume')}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-bold transition ${
                section === 'resume'
                  ? 'bg-black dark:bg-white text-white dark:text-black shadow-xs'
                  : 'text-neutral-600 hover:text-black dark:text-neutral-400 dark:hover:text-white'
              }`}
            >
              <FileText className="h-3.5 w-3.5" /> Resume Builder
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={section === 'interviews'}
              onClick={() => setSection('interviews')}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-bold transition ${
                section === 'interviews'
                  ? 'bg-black dark:bg-white text-white dark:text-black shadow-xs'
                  : 'text-neutral-600 hover:text-black dark:text-neutral-400 dark:hover:text-white'
              }`}
            >
              <Mic className="h-3.5 w-3.5" /> Mock Interviews ({sessions.length})
            </button>
          </div>
          <button
            type="button"
            onClick={() => void loadData()}
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-200 bg-white px-3 py-1.5 text-xs font-semibold text-black hover:border-black dark:hover:border-white disabled:opacity-50 dark:border-neutral-800 dark:bg-[#141414] dark:text-white"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} /> Refresh
          </button>
        </div>
      </div>

      {loadError && (
        <div
          role="alert"
          className="flex items-center gap-2 rounded-xl border border-red-500/40 bg-red-500/10 px-4 py-3 text-xs font-medium text-red-900 dark:text-red-200"
        >
          <AlertCircle className="h-4 w-4 shrink-0 text-red-500" />
          <span>{loadError}</span>
        </div>
      )}

      {loading ? (
        <div
          role="status"
          className="rounded-2xl border border-neutral-200 bg-white p-8 text-center text-xs font-medium text-neutral-600 dark:border-neutral-800 dark:bg-[#0A0A0A] dark:text-neutral-400"
        >
          Loading your resume and interview practice sessions…
        </div>
      ) : section === 'resume' ? (
        <div className="space-y-5">
          {/* Resume Completeness Bar */}
          <div className="rounded-2xl border border-neutral-200 bg-white p-4 shadow-xs dark:border-neutral-800 dark:bg-[#0A0A0A]">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-bold text-black dark:text-white">
                Resume Completeness: {resumeCompleteness.pct}% ({resumeCompleteness.completed}/{resumeCompleteness.total} sections)
              </span>
              {resumeCompleteness.missing.length > 0 ? (
                <span className="text-[11px] text-neutral-600 dark:text-neutral-400">
                  Missing: {resumeCompleteness.missing.join(', ')}
                </span>
              ) : (
                <span className="text-[11px] font-semibold text-black dark:text-white">
                  All core sections filled
                </span>
              )}
            </div>
            <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-neutral-100 dark:bg-[#141414]">
              <div
                className="h-full rounded-full bg-black dark:bg-white transition-all"
                style={{ width: `${resumeCompleteness.pct}%` }}
              />
            </div>
          </div>

          <form
            onSubmit={(e) => void handleSaveResume(e)}
            className="space-y-5 rounded-2xl border border-neutral-200 bg-white p-6 shadow-xs dark:border-neutral-800 dark:bg-[#0A0A0A]"
          >
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-neutral-200 pb-4 dark:border-neutral-800">
              <div>
                <h3 className="text-sm font-black text-black dark:text-white">Structured Resume Profile</h3>
                <p className="text-[11px] text-neutral-600 dark:text-neutral-400">
                  Last saved: {formatShortDate(resumeUpdatedAt)}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowPreview((v) => !v)}
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-3.5 py-2 text-xs font-bold transition ${
                    showPreview
                      ? 'border-black bg-black text-white dark:border-white dark:bg-white dark:text-black'
                      : 'border-neutral-200 bg-white text-black hover:border-black dark:hover:border-white dark:border-neutral-800 dark:bg-[#141414] dark:text-white'
                  }`}
                >
                  <Eye className="h-3.5 w-3.5" />
                  {showPreview ? 'Hide Preview' : 'Preview'}
                </button>
                <button
                  type="button"
                  onClick={() => void handleExportJson()}
                  disabled={exportingResume}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-200 bg-white px-3.5 py-2 text-xs font-bold text-black hover:border-black dark:hover:border-white disabled:opacity-50 dark:border-neutral-800 dark:bg-[#141414] dark:text-white"
                >
                  <Download className="h-3.5 w-3.5" />
                  {exportingResume ? 'Exporting…' : 'Export JSON'}
                </button>
              </div>
            </div>

            {showPreview && (
              <div className="space-y-4 rounded-xl border border-black/25 dark:border-white/30 bg-neutral-100 p-5 dark:bg-black">
                <div className="flex flex-wrap items-start justify-between gap-2 border-b border-neutral-200 pb-3 dark:border-neutral-800">
                  <div>
                    <h4 className="text-lg font-black text-black dark:text-white">
                      {fullNameDisplay.trim() || 'Your Name'}
                    </h4>
                    <p className="text-xs font-semibold text-black dark:text-white">
                      {[targetRole.trim(), locationLabel.trim()].filter(Boolean).join(' · ') || 'Target Role · Location'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-black dark:bg-white px-3 py-1.5 text-xs font-bold text-white dark:text-black hover:bg-neutral-800 dark:hover:bg-neutral-200"
                  >
                    <Printer className="h-3.5 w-3.5" /> Print / Save PDF
                  </button>
                </div>

                {summary.trim() && (
                  <p className="text-xs leading-6 text-black dark:text-neutral-200">{summary.trim()}</p>
                )}

                {education.some((e) => e.institution.trim() || e.degree.trim()) && (
                  <div>
                    <h5 className="text-[11px] font-black uppercase tracking-wider text-neutral-600 dark:text-neutral-400">
                      Education
                    </h5>
                    <ul className="mt-1.5 space-y-1.5 text-xs">
                      {education
                        .filter((e) => e.institution.trim() || e.degree.trim())
                        .map((e, i) => (
                          <li key={`prev-edu-${i}`} className="flex flex-wrap justify-between gap-2">
                            <span className="font-semibold text-black dark:text-white">
                              {e.degree} — {e.institution}
                            </span>
                            <span className="text-neutral-600 dark:text-neutral-400">
                              {[e.endYear, e.scoreLabel].filter(Boolean).join(' · ')}
                            </span>
                          </li>
                        ))}
                    </ul>
                  </div>
                )}

                {experience.some((e) => e.organization.trim() || e.role.trim()) && (
                  <div>
                    <h5 className="text-[11px] font-black uppercase tracking-wider text-neutral-600 dark:text-neutral-400">
                      Experience
                    </h5>
                    <ul className="mt-1.5 space-y-2 text-xs">
                      {experience
                        .filter((e) => e.organization.trim() || e.role.trim())
                        .map((e, i) => (
                          <li key={`prev-exp-${i}`}>
                            <div className="flex flex-wrap justify-between gap-2">
                              <span className="font-semibold text-black dark:text-white">
                                {e.role} · {e.organization}
                              </span>
                              <span className="text-neutral-600 dark:text-neutral-400">{e.period}</span>
                            </div>
                            {e.highlights.filter((h) => h.trim()).length > 0 && (
                              <ul className="mt-1 list-disc pl-5 text-[11px] text-neutral-600 dark:text-neutral-300">
                                {e.highlights
                                  .filter((h) => h.trim())
                                  .map((h, hi) => (
                                    <li key={`prev-hl-${i}-${hi}`}>{h}</li>
                                  ))}
                              </ul>
                            )}
                          </li>
                        ))}
                    </ul>
                  </div>
                )}

                {links.some((l) => l.label.trim() && l.url.trim()) && (
                  <div className="flex flex-wrap gap-2 pt-1">
                    {links
                      .filter((l) => l.label.trim() && l.url.trim())
                      .map((l, i) => (
                        <a
                          key={`prev-lnk-${i}`}
                          href={l.url}
                          target="_blank"
                          rel="noreferrer"
                          className="rounded-full border border-neutral-200 bg-white px-2.5 py-0.5 text-[11px] font-semibold text-black dark:text-white hover:underline dark:border-neutral-800 dark:bg-[#0A0A0A] dark:text-white"
                        >
                          {l.label}
                        </a>
                      ))}
                  </div>
                )}
              </div>
            )}

            {resumeStatus && (
              <div
                role={resumeStatus.kind === 'error' ? 'alert' : 'status'}
                className={`flex items-start gap-2 rounded-xl border px-3.5 py-2.5 text-xs font-medium ${
                  resumeStatus.kind === 'success'
                    ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-900 dark:text-emerald-200'
                    : 'border-red-500/40 bg-red-500/10 text-red-900 dark:text-red-200'
                }`}
              >
                {resumeStatus.kind === 'success' ? (
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-500" />
                ) : (
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-500" />
                )}
                <span>{resumeStatus.message}</span>
              </div>
            )}

            <div className="grid gap-4 sm:grid-cols-3">
              <div>
                <label htmlFor="bt-resume-name" className="block text-xs font-bold text-black dark:text-neutral-200">
                  Display Name
                </label>
                <input
                  id="bt-resume-name"
                  type="text"
                  maxLength={120}
                  value={fullNameDisplay}
                  onChange={(e) => setFullNameDisplay(e.target.value)}
                  placeholder="Your full name"
                  className="mt-1 w-full rounded-lg border border-neutral-200 bg-neutral-100 px-3 py-2 text-xs text-black focus:border-black dark:focus:border-white focus:outline-none dark:border-neutral-800 dark:bg-[#141414] dark:text-white"
                />
              </div>
              <div>
                <label htmlFor="bt-resume-role" className="block text-xs font-bold text-black dark:text-neutral-200">
                  Target Role
                </label>
                <input
                  id="bt-resume-role"
                  type="text"
                  maxLength={120}
                  value={targetRole}
                  onChange={(e) => setTargetRole(e.target.value)}
                  placeholder="e.g., Full-Stack Developer"
                  className="mt-1 w-full rounded-lg border border-neutral-200 bg-neutral-100 px-3 py-2 text-xs text-black focus:border-black dark:focus:border-white focus:outline-none dark:border-neutral-800 dark:bg-[#141414] dark:text-white"
                />
              </div>
              <div>
                <label htmlFor="bt-resume-location" className="block text-xs font-bold text-black dark:text-neutral-200">
                  Location
                </label>
                <input
                  id="bt-resume-location"
                  type="text"
                  maxLength={120}
                  value={locationLabel}
                  onChange={(e) => setLocationLabel(e.target.value)}
                  placeholder="e.g., Indore, India"
                  className="mt-1 w-full rounded-lg border border-neutral-200 bg-neutral-100 px-3 py-2 text-xs text-black focus:border-black dark:focus:border-white focus:outline-none dark:border-neutral-800 dark:bg-[#141414] dark:text-white"
                />
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between">
                <label htmlFor="bt-resume-summary" className="block text-xs font-bold text-black dark:text-neutral-200">
                  Professional Summary
                </label>
                <span className="text-[11px] text-neutral-600 dark:text-neutral-400">{summary.length}/1200</span>
              </div>
              <textarea
                id="bt-resume-summary"
                rows={3}
                maxLength={1200}
                value={summary}
                onChange={(e) => setSummary(e.target.value)}
                placeholder="Concise overview of your strengths, projects, and target opportunities…"
                className="mt-1 w-full rounded-lg border border-neutral-200 bg-neutral-100 px-3 py-2 text-xs text-black focus:border-black dark:focus:border-white focus:outline-none dark:border-neutral-800 dark:bg-[#141414] dark:text-white"
              />
            </div>

            {/* Education */}
            <div className="space-y-3 rounded-xl border border-neutral-200 bg-neutral-100 p-4 dark:border-neutral-800 dark:bg-[#141414]">
              <div className="flex items-center justify-between">
                <h4 className="text-xs font-black uppercase tracking-wider text-neutral-600 dark:text-neutral-400">
                  Education ({education.length}/10)
                </h4>
                <button
                  type="button"
                  disabled={education.length >= 10}
                  onClick={() => setEducation((prev) => [...prev, createEmptyEducation()])}
                  className="inline-flex items-center gap-1 rounded-md border border-neutral-200 bg-white px-2.5 py-1 text-[11px] font-bold text-black hover:border-black dark:hover:border-white disabled:opacity-50 dark:border-neutral-800 dark:bg-[#0A0A0A] dark:text-white"
                >
                  <Plus className="h-3 w-3" /> Add Education
                </button>
              </div>
              {education.length === 0 ? (
                <p className="text-xs text-neutral-600 dark:text-neutral-400">No education entries added yet.</p>
              ) : (
                education.map((entry, idx) => (
                  <div
                    key={`edu-${idx}`}
                    className="grid gap-2.5 rounded-lg border border-neutral-200 bg-white p-3 dark:border-neutral-800 dark:bg-[#0A0A0A] sm:grid-cols-6"
                  >
                    <div className="sm:col-span-2">
                      <label htmlFor={`edu-inst-${idx}`} className="block text-[11px] font-bold text-neutral-600 dark:text-neutral-400">
                        Institution
                      </label>
                      <input
                        id={`edu-inst-${idx}`}
                        type="text"
                        maxLength={160}
                        value={entry.institution}
                        onChange={(e) => setEducation((prev) => prev.map((it, i) => (i === idx ? { ...it, institution: e.target.value } : it)))}
                        placeholder="University / School"
                        className="mt-1 w-full rounded-md border border-neutral-200 bg-neutral-100 px-2.5 py-1.5 text-xs text-black dark:border-neutral-800 dark:bg-[#141414] dark:text-white"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label htmlFor={`edu-deg-${idx}`} className="block text-[11px] font-bold text-neutral-600 dark:text-neutral-400">
                        Degree
                      </label>
                      <input
                        id={`edu-deg-${idx}`}
                        type="text"
                        maxLength={160}
                        value={entry.degree}
                        onChange={(e) => setEducation((prev) => prev.map((it, i) => (i === idx ? { ...it, degree: e.target.value } : it)))}
                        placeholder="B.Tech / B.Sc"
                        className="mt-1 w-full rounded-md border border-neutral-200 bg-neutral-100 px-2.5 py-1.5 text-xs text-black dark:border-neutral-800 dark:bg-[#141414] dark:text-white"
                      />
                    </div>
                    <div>
                      <label htmlFor={`edu-end-${idx}`} className="block text-[11px] font-bold text-neutral-600 dark:text-neutral-400">
                        End Year
                      </label>
                      <input
                        id={`edu-end-${idx}`}
                        type="number"
                        min={1970}
                        max={2045}
                        value={entry.endYear ?? ''}
                        onChange={(e) => setEducation((prev) => prev.map((it, i) => (i === idx ? { ...it, endYear: e.target.value ? Number(e.target.value) : null } : it)))}
                        placeholder="2027"
                        className="mt-1 w-full rounded-md border border-neutral-200 bg-neutral-100 px-2.5 py-1.5 text-xs text-black dark:border-neutral-800 dark:bg-[#141414] dark:text-white"
                      />
                    </div>
                    <div className="flex items-end gap-1.5">
                      <div className="flex-1">
                        <label htmlFor={`edu-score-${idx}`} className="block text-[11px] font-bold text-neutral-600 dark:text-neutral-400">
                          Score
                        </label>
                        <input
                          id={`edu-score-${idx}`}
                          type="text"
                          maxLength={40}
                          value={entry.scoreLabel}
                          onChange={(e) => setEducation((prev) => prev.map((it, i) => (i === idx ? { ...it, scoreLabel: e.target.value } : it)))}
                          placeholder="8.4 CGPA"
                          className="mt-1 w-full rounded-md border border-neutral-200 bg-neutral-100 px-2.5 py-1.5 text-xs text-black dark:border-neutral-800 dark:bg-[#141414] dark:text-white"
                        />
                      </div>
                      <button
                        type="button"
                        aria-label={`Remove education entry ${idx + 1}`}
                        onClick={() => setEducation((prev) => prev.filter((_, i) => i !== idx))}
                        className="rounded-md border border-red-500/40 p-1.5 text-red-500 hover:bg-red-500/10"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>

            {/* Experience */}
            <div className="space-y-3 rounded-xl border border-neutral-200 bg-neutral-100 p-4 dark:border-neutral-800 dark:bg-[#141414]">
              <div className="flex items-center justify-between">
                <h4 className="text-xs font-black uppercase tracking-wider text-neutral-600 dark:text-neutral-400">
                  Experience &amp; Internships ({experience.length}/15)
                </h4>
                <button
                  type="button"
                  disabled={experience.length >= 15}
                  onClick={() => setExperience((prev) => [...prev, createEmptyExperience()])}
                  className="inline-flex items-center gap-1 rounded-md border border-neutral-200 bg-white px-2.5 py-1 text-[11px] font-bold text-black hover:border-black dark:hover:border-white disabled:opacity-50 dark:border-neutral-800 dark:bg-[#0A0A0A] dark:text-white"
                >
                  <Plus className="h-3 w-3" /> Add Experience
                </button>
              </div>
              {experience.length === 0 ? (
                <p className="text-xs text-neutral-600 dark:text-neutral-400">No experience entries added yet.</p>
              ) : (
                experience.map((entry, idx) => (
                  <div
                    key={`exp-${idx}`}
                    className="space-y-2.5 rounded-lg border border-neutral-200 bg-white p-3 dark:border-neutral-800 dark:bg-[#0A0A0A]"
                  >
                    <div className="grid gap-2.5 sm:grid-cols-4">
                      <div>
                        <label htmlFor={`exp-org-${idx}`} className="block text-[11px] font-bold text-neutral-600 dark:text-neutral-400">
                          Organization
                        </label>
                        <input
                          id={`exp-org-${idx}`}
                          type="text"
                          maxLength={160}
                          value={entry.organization}
                          onChange={(e) => setExperience((prev) => prev.map((it, i) => (i === idx ? { ...it, organization: e.target.value } : it)))}
                          placeholder="Company / Lab"
                          className="mt-1 w-full rounded-md border border-neutral-200 bg-neutral-100 px-2.5 py-1.5 text-xs text-black dark:border-neutral-800 dark:bg-[#141414] dark:text-white"
                        />
                      </div>
                      <div>
                        <label htmlFor={`exp-role-${idx}`} className="block text-[11px] font-bold text-neutral-600 dark:text-neutral-400">
                          Role
                        </label>
                        <input
                          id={`exp-role-${idx}`}
                          type="text"
                          maxLength={160}
                          value={entry.role}
                          onChange={(e) => setExperience((prev) => prev.map((it, i) => (i === idx ? { ...it, role: e.target.value } : it)))}
                          placeholder="Software Intern"
                          className="mt-1 w-full rounded-md border border-neutral-200 bg-neutral-100 px-2.5 py-1.5 text-xs text-black dark:border-neutral-800 dark:bg-[#141414] dark:text-white"
                        />
                      </div>
                      <div>
                        <label htmlFor={`exp-period-${idx}`} className="block text-[11px] font-bold text-neutral-600 dark:text-neutral-400">
                          Period
                        </label>
                        <input
                          id={`exp-period-${idx}`}
                          type="text"
                          maxLength={80}
                          value={entry.period}
                          onChange={(e) => setExperience((prev) => prev.map((it, i) => (i === idx ? { ...it, period: e.target.value } : it)))}
                          placeholder="May–Jul 2026"
                          className="mt-1 w-full rounded-md border border-neutral-200 bg-neutral-100 px-2.5 py-1.5 text-xs text-black dark:border-neutral-800 dark:bg-[#141414] dark:text-white"
                        />
                      </div>
                      <div className="flex items-end justify-end">
                        <button
                          type="button"
                          aria-label={`Remove experience entry ${idx + 1}`}
                          onClick={() => setExperience((prev) => prev.filter((_, i) => i !== idx))}
                          className="inline-flex items-center gap-1 rounded-md border border-red-500/40 px-2.5 py-1.5 text-[11px] font-semibold text-red-500 hover:bg-red-500/10"
                        >
                          <Trash2 className="h-3.5 w-3.5" /> Remove
                        </button>
                      </div>
                    </div>
                    <div>
                      <label htmlFor={`exp-hl-${idx}`} className="block text-[11px] font-bold text-neutral-600 dark:text-neutral-400">
                        Highlights (one per line, max 6)
                      </label>
                      <textarea
                        id={`exp-hl-${idx}`}
                        rows={2}
                        value={entry.highlights.join('\n')}
                        onChange={(e) =>
                          setExperience((prev) =>
                            prev.map((it, i) =>
                              i === idx
                                ? { ...it, highlights: e.target.value.split('\n').slice(0, 6) }
                                : it,
                            ),
                          )
                        }
                        placeholder="Built REST endpoints with PostgreSQL…"
                        className="mt-1 w-full rounded-md border border-neutral-200 bg-neutral-100 px-2.5 py-1.5 text-xs text-black dark:border-neutral-800 dark:bg-[#141414] dark:text-white"
                      />
                    </div>
                  </div>
                ))
              )}
            </div>

            {/* HTTPS Links */}
            <div className="space-y-3 rounded-xl border border-neutral-200 bg-neutral-100 p-4 dark:border-neutral-800 dark:bg-[#141414]">
              <div className="flex items-center justify-between">
                <h4 className="text-xs font-black uppercase tracking-wider text-neutral-600 dark:text-neutral-400">
                  External Links ({links.length}/8, HTTPS only)
                </h4>
                <button
                  type="button"
                  disabled={links.length >= 8}
                  onClick={() => setLinks((prev) => [...prev, createEmptyLink()])}
                  className="inline-flex items-center gap-1 rounded-md border border-neutral-200 bg-white px-2.5 py-1 text-[11px] font-bold text-black hover:border-black dark:hover:border-white disabled:opacity-50 dark:border-neutral-800 dark:bg-[#0A0A0A] dark:text-white"
                >
                  <Plus className="h-3 w-3" /> Add Link
                </button>
              </div>
              {links.length === 0 ? (
                <p className="text-xs text-neutral-600 dark:text-neutral-400">
                  Add GitHub, LinkedIn, or portfolio links (https:// only).
                </p>
              ) : (
                links.map((entry, idx) => (
                  <div
                    key={`lnk-${idx}`}
                    className="grid gap-2.5 rounded-lg border border-neutral-200 bg-white p-3 dark:border-neutral-800 dark:bg-[#0A0A0A] sm:grid-cols-6"
                  >
                    <div className="sm:col-span-2">
                      <label htmlFor={`lnk-lbl-${idx}`} className="block text-[11px] font-bold text-neutral-600 dark:text-neutral-400">
                        Label
                      </label>
                      <input
                        id={`lnk-lbl-${idx}`}
                        type="text"
                        maxLength={60}
                        value={entry.label}
                        onChange={(e) => setLinks((prev) => prev.map((it, i) => (i === idx ? { ...it, label: e.target.value } : it)))}
                        placeholder="GitHub"
                        className="mt-1 w-full rounded-md border border-neutral-200 bg-neutral-100 px-2.5 py-1.5 text-xs text-black dark:border-neutral-800 dark:bg-[#141414] dark:text-white"
                      />
                    </div>
                    <div className="flex items-end gap-1.5 sm:col-span-4">
                      <div className="flex-1">
                        <label htmlFor={`lnk-url-${idx}`} className="block text-[11px] font-bold text-neutral-600 dark:text-neutral-400">
                          HTTPS URL
                        </label>
                        <input
                          id={`lnk-url-${idx}`}
                          type="url"
                          maxLength={500}
                          value={entry.url}
                          onChange={(e) => setLinks((prev) => prev.map((it, i) => (i === idx ? { ...it, url: e.target.value } : it)))}
                          placeholder="https://github.com/username"
                          className="mt-1 w-full rounded-md border border-neutral-200 bg-neutral-100 px-2.5 py-1.5 text-xs text-black dark:border-neutral-800 dark:bg-[#141414] dark:text-white"
                        />
                      </div>
                      <button
                        type="button"
                        aria-label={`Remove link ${idx + 1}`}
                        onClick={() => setLinks((prev) => prev.filter((_, i) => i !== idx))}
                        className="rounded-md border border-red-500/40 p-1.5 text-red-500 hover:bg-red-500/10"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>

            <div className="flex justify-end pt-1">
              <button
                type="submit"
                disabled={savingResume}
                className="inline-flex items-center gap-2 rounded-lg bg-black dark:bg-white px-5 py-2.5 text-xs font-bold text-white dark:text-black hover:bg-neutral-800 dark:hover:bg-neutral-200 disabled:opacity-50"
              >
                <Save className="h-4 w-4" />
                {savingResume ? 'Saving…' : 'Save Resume'}
              </button>
            </div>
          </form>
        </div>
      ) : (
        <div className="grid gap-5 lg:grid-cols-12">
          {/* Left: Notice + Start Session + History */}
          <div className="space-y-4 lg:col-span-5">
            <div className="flex items-start gap-2.5 rounded-xl border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-xs leading-5 text-amber-950 dark:text-amber-200">
              <Info className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
              <p>
                <strong>Deterministic Starter Prompts (ADR-004):</strong> Mock interview sessions use structured,
                non-AI rubric prompts and self-evaluation scoring. No synthetic AI feedback is generated.
              </p>
            </div>

            {interviewStatus && (
              <div
                role={interviewStatus.kind === 'error' ? 'alert' : 'status'}
                className={`flex items-start gap-2 rounded-xl border px-3.5 py-2.5 text-xs font-medium ${
                  interviewStatus.kind === 'success'
                    ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-900 dark:text-emerald-200'
                    : 'border-red-500/40 bg-red-500/10 text-red-900 dark:text-red-200'
                }`}
              >
                {interviewStatus.kind === 'success' ? (
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-500" />
                ) : (
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-500" />
                )}
                <span>{interviewStatus.message}</span>
              </div>
            )}

            <form
              onSubmit={(e) => void handleCreateSession(e)}
              className="space-y-3 rounded-2xl border border-neutral-200 bg-white p-5 shadow-xs dark:border-neutral-800 dark:bg-[#0A0A0A]"
            >
              <h3 className="text-sm font-black text-black dark:text-white">Start New Practice Session</h3>
              <div>
                <label htmlFor="bt-int-role" className="block text-xs font-bold text-black dark:text-neutral-200">
                  Target Role
                </label>
                <input
                  id="bt-int-role"
                  type="text"
                  required
                  minLength={2}
                  maxLength={120}
                  value={newTargetRole}
                  onChange={(e) => setNewTargetRole(e.target.value)}
                  placeholder="e.g., Backend Engineer Intern"
                  className="mt-1 w-full rounded-lg border border-neutral-200 bg-neutral-100 px-3 py-2 text-xs text-black dark:border-neutral-800 dark:bg-[#141414] dark:text-white"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="bt-int-track" className="block text-xs font-bold text-black dark:text-neutral-200">
                    Track
                  </label>
                  <select
                    id="bt-int-track"
                    value={newTrack}
                    onChange={(e) => setNewTrack(e.target.value as InterviewTrack)}
                    className="mt-1 w-full rounded-lg border border-neutral-200 bg-neutral-100 px-2.5 py-2 text-xs text-black dark:border-neutral-800 dark:bg-[#141414] dark:text-white"
                  >
                    {INTERVIEW_TRACKS.map((t) => (
                      <option key={t} value={t}>{TRACK_LABELS[t]}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="bt-int-diff" className="block text-xs font-bold text-black dark:text-neutral-200">
                    Difficulty
                  </label>
                  <select
                    id="bt-int-diff"
                    value={newDifficulty}
                    onChange={(e) => setNewDifficulty(e.target.value as InterviewDifficulty)}
                    className="mt-1 w-full rounded-lg border border-neutral-200 bg-neutral-100 px-2.5 py-2 text-xs text-black dark:border-neutral-800 dark:bg-[#141414] dark:text-white"
                  >
                    {INTERVIEW_DIFFICULTIES.map((d) => (
                      <option key={d} value={d}>{DIFFICULTY_LABELS[d]}</option>
                    ))}
                  </select>
                </div>
              </div>
              <button
                type="submit"
                disabled={creatingSession}
                className="w-full rounded-lg bg-black dark:bg-white px-4 py-2 text-xs font-bold text-white dark:text-black hover:bg-neutral-800 dark:hover:bg-neutral-200 disabled:opacity-50"
              >
                {creatingSession ? 'Creating…' : 'Launch Practice Session'}
              </button>
            </form>

            <div className="space-y-2.5 rounded-2xl border border-neutral-200 bg-white p-5 shadow-xs dark:border-neutral-800 dark:bg-[#0A0A0A]">
              <h3 className="text-xs font-black uppercase tracking-wider text-neutral-600 dark:text-neutral-400">
                Session History ({sessions.length})
              </h3>
              {sessions.length === 0 ? (
                <p className="rounded-xl border border-dashed border-neutral-200 bg-neutral-100 p-4 text-center text-xs text-neutral-600 dark:border-neutral-800 dark:bg-[#141414] dark:text-neutral-400">
                  No mock interview sessions yet. Launch one above to begin practicing.
                </p>
              ) : (
                <ul className="max-h-96 space-y-2 overflow-y-auto pr-1">
                  {sessions.map((s) => (
                    <li key={s.id}>
                      <button
                        type="button"
                        onClick={() => handleSelectSession(s)}
                        className={`w-full rounded-xl border p-3 text-left text-xs transition ${
                          selectedSessionId === s.id
                            ? 'border-black bg-neutral-100 dark:border-white dark:bg-[#141414]'
                            : 'border-neutral-200 bg-neutral-100 hover:border-black/60 dark:hover:border-white/60 dark:border-neutral-800 dark:bg-[#141414]'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="truncate font-bold text-black dark:text-white">{s.targetRole}</span>
                          <span
                            className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                              s.status === 'completed'
                                ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                                : s.status === 'archived'
                                  ? 'bg-slate-500/15 text-slate-700 dark:text-slate-300'
                                  : 'bg-black dark:bg-white/15 text-black dark:text-white'
                            }`}
                          >
                            {s.status === 'completed' && s.overallScorePct !== null
                              ? `${s.overallScorePct}%`
                              : s.status}
                          </span>
                        </div>
                        <p className="mt-1 text-[11px] text-neutral-600 dark:text-neutral-400">
                          {TRACK_LABELS[s.track]} • {DIFFICULTY_LABELS[s.difficulty]}
                        </p>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>

          {/* Right: Active / Selected Session Rubric Runner */}
          <div className="lg:col-span-7">
            {!selectedSession ? (
              <div className="rounded-2xl border border-dashed border-neutral-200 bg-white p-10 text-center text-xs text-neutral-600 dark:border-neutral-800 dark:bg-[#0A0A0A] dark:text-neutral-400">
                Select a session from history or launch a new mock interview to score your rubric prompts.
              </div>
            ) : (
              <form
                onSubmit={(e) => void handleCompleteSession(e)}
                className="space-y-4 rounded-2xl border border-neutral-200 bg-white p-6 shadow-xs dark:border-neutral-800 dark:bg-[#0A0A0A]"
              >
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-neutral-200 pb-4 dark:border-neutral-800">
                  <div>
                    <h3 className="text-sm font-black text-black dark:text-white">{selectedSession.targetRole}</h3>
                    <p className="mt-0.5 text-xs text-neutral-600 dark:text-neutral-400">
                      {TRACK_LABELS[selectedSession.track]} • {DIFFICULTY_LABELS[selectedSession.difficulty]} •{' '}
                      {selectedSession.status === 'completed'
                        ? `Completed (${selectedSession.overallScorePct ?? 0}%)`
                        : selectedSession.status === 'archived'
                          ? 'Archived'
                          : 'Active practice'}
                    </p>
                  </div>
                  {selectedSession.status !== 'archived' && (
                    <button
                      type="button"
                      disabled={archivingSessionId === selectedSession.id}
                      onClick={() => void handleArchiveSession(selectedSession.id)}
                      className="inline-flex items-center gap-1 rounded-lg border border-neutral-200 px-3 py-1.5 text-xs font-semibold text-black hover:border-black dark:hover:border-white disabled:opacity-50 dark:border-neutral-800 dark:text-white"
                    >
                      <Archive className="h-3.5 w-3.5" />
                      {archivingSessionId === selectedSession.id ? 'Archiving…' : 'Archive'}
                    </button>
                  )}
                </div>

                <div className="space-y-3">
                  {selectedSession.questions.map((q, idx) => {
                    const current = draftScores[q.id] ?? { score: 3, note: '' };
                    const disabled = selectedSession.status === 'archived';
                    return (
                      <div
                        key={q.id}
                        className="space-y-2 rounded-xl border border-neutral-200 bg-neutral-100 p-4 dark:border-neutral-800 dark:bg-[#141414]"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-[11px] font-bold uppercase tracking-wider text-black dark:text-white">
                            Q{idx + 1} • {q.focusArea}
                          </span>
                          <span className="rounded-md border border-neutral-200 bg-white px-2 py-0.5 text-[10px] font-semibold text-neutral-600 dark:border-neutral-800 dark:bg-[#0A0A0A] dark:text-neutral-400">
                            {q.category.replace('_', ' ')}
                          </span>
                        </div>
                        <p className="text-xs font-semibold leading-5 text-black dark:text-white">{q.prompt}</p>
                        <div className="grid gap-2.5 pt-1 sm:grid-cols-4">
                          <div>
                            <label htmlFor={`rubric-score-${q.id}`} className="block text-[11px] font-bold text-neutral-600 dark:text-neutral-400">
                              Self-Score (1–5)
                            </label>
                            <select
                              id={`rubric-score-${q.id}`}
                              disabled={disabled}
                              value={current.score}
                              onChange={(e) =>
                                setDraftScores((prev) => ({
                                  ...prev,
                                  [q.id]: { ...current, score: Number(e.target.value) },
                                }))
                              }
                              className="mt-1 w-full rounded-md border border-neutral-200 bg-white px-2.5 py-1.5 text-xs text-black disabled:opacity-60 dark:border-neutral-800 dark:bg-[#0A0A0A] dark:text-white"
                            >
                              <option value={1}>1 – Needs work</option>
                              <option value={2}>2 – Developing</option>
                              <option value={3}>3 – Solid</option>
                              <option value={4}>4 – Strong</option>
                              <option value={5}>5 – Excellent</option>
                            </select>
                          </div>
                          <div className="sm:col-span-3">
                            <label htmlFor={`rubric-note-${q.id}`} className="block text-[11px] font-bold text-neutral-600 dark:text-neutral-400">
                              Notes / Key Points Covered
                            </label>
                            <input
                              id={`rubric-note-${q.id}`}
                              type="text"
                              disabled={disabled}
                              maxLength={400}
                              value={current.note}
                              onChange={(e) =>
                                setDraftScores((prev) => ({
                                  ...prev,
                                  [q.id]: { ...current, note: e.target.value },
                                }))
                              }
                              placeholder="What went well or what to review…"
                              className="mt-1 w-full rounded-md border border-neutral-200 bg-white px-2.5 py-1.5 text-xs text-black disabled:opacity-60 dark:border-neutral-800 dark:bg-[#0A0A0A] dark:text-white"
                            />
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>

                <div>
                  <div className="flex items-center justify-between">
                    <label htmlFor="bt-int-reflection" className="block text-xs font-bold text-black dark:text-neutral-200">
                      Overall Self-Reflection
                    </label>
                    <span className="text-[11px] text-neutral-600 dark:text-neutral-400">{selfReflection.length}/1200</span>
                  </div>
                  <textarea
                    id="bt-int-reflection"
                    rows={3}
                    maxLength={1200}
                    disabled={selectedSession.status === 'archived'}
                    value={selfReflection}
                    onChange={(e) => setSelfReflection(e.target.value)}
                    placeholder="Summarize your strongest areas and next study priorities…"
                    className="mt-1 w-full rounded-lg border border-neutral-200 bg-neutral-100 px-3 py-2 text-xs text-black disabled:opacity-60 dark:border-neutral-800 dark:bg-[#141414] dark:text-white"
                  />
                </div>

                {selectedSession.status !== 'archived' && (
                  <div className="flex justify-end">
                    <button
                      type="submit"
                      disabled={submittingSession}
                      className="inline-flex items-center gap-2 rounded-lg bg-black dark:bg-white px-5 py-2.5 text-xs font-bold text-white dark:text-black hover:bg-neutral-800 dark:hover:bg-neutral-200 disabled:opacity-50"
                    >
                      <CheckCircle2 className="h-4 w-4" />
                      {submittingSession
                        ? 'Saving…'
                        : selectedSession.status === 'completed'
                          ? 'Update Rubric Scores'
                          : 'Complete & Save Score'}
                    </button>
                  </div>
                )}
              </form>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
