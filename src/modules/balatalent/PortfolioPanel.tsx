import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  Archive,
  Award,
  CheckCircle2,
  Copy,
  Edit3,
  ExternalLink,
  FolderKanban,
  Link2,
  Lock,
  Plus,
  RefreshCw,
  ShieldCheck,
  Star,
  XCircle,
} from 'lucide-react';
import {
  archivePortfolioProject,
  createCredentialToken,
  createPortfolioProject,
  fetchCredentialTokens,
  fetchLearnerSkillVerifications,
  fetchPortfolioProjects,
  formatBalaTalentError,
  revokeCredentialToken,
  updatePortfolioProject,
  type BalaTalentCapabilities,
  type BalaTalentCredentialToken,
  type BalaTalentPortfolioProject,
  type BalaTalentProfile,
  type BalaTalentSkillVerification,
} from './api';

export interface PortfolioPanelProps {
  profile: BalaTalentProfile | null;
  capabilities: BalaTalentCapabilities | null;
  onOpenProfileSettings: () => void;
}

function formatDate(iso: string | null): string {
  if (!iso) return 'No expiry';
  const parsed = new Date(iso);
  if (!Number.isFinite(parsed.getTime())) return iso;
  return parsed.toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'short',
    day: '2-digit',
  });
}

function parseTechStackInput(raw: string): string[] {
  return raw
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean)
    .slice(0, 25);
}

export function PortfolioPanel({
  profile,
  capabilities,
  onOpenProfileSettings,
}: PortfolioPanelProps) {
  const [projects, setProjects] = useState<BalaTalentPortfolioProject[]>([]);
  const [tokens, setTokens] = useState<BalaTalentCredentialToken[]>([]);
  const [verifications, setVerifications] = useState<BalaTalentSkillVerification[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Project editor state
  const [editingProjectId, setEditingProjectId] = useState<string | null>(null);
  const [slug, setSlug] = useState('');
  const [title, setTitle] = useState('');
  const [summary, setSummary] = useState('');
  const [techStackText, setTechStackText] = useState('');
  const [repoUrl, setRepoUrl] = useState('');
  const [demoUrl, setDemoUrl] = useState('');
  const [isFeatured, setIsFeatured] = useState(true);
  const [savingProject, setSavingProject] = useState(false);
  const [archivingProjectId, setArchivingProjectId] = useState<string | null>(null);
  const [projectStatus, setProjectStatus] = useState<{ kind: 'success' | 'error'; message: string } | null>(null);

  // Credential token creator state
  const [tokenLabel, setTokenLabel] = useState('Public Portfolio & Skills');
  const [includeProjects, setIncludeProjects] = useState(true);
  const [includeVerifications, setIncludeVerifications] = useState(true);
  const [expiresInDays, setExpiresInDays] = useState('90');
  const [creatingToken, setCreatingToken] = useState(false);
  const [revokingTokenId, setRevokingTokenId] = useState<string | null>(null);
  const [tokenStatus, setTokenStatus] = useState<{ kind: 'success' | 'error'; message: string } | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const [projectsRes, tokensRes, verificationsRes] = await Promise.all([
        fetchPortfolioProjects(),
        fetchCredentialTokens(),
        fetchLearnerSkillVerifications(),
      ]);
      setProjects(projectsRes.projects);
      setTokens(tokensRes.tokens);
      setVerifications(verificationsRes.verifications);
    } catch (error) {
      setLoadError(formatBalaTalentError(error));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const resetProjectForm = () => {
    setEditingProjectId(null);
    setSlug('');
    setTitle('');
    setSummary('');
    setTechStackText('');
    setRepoUrl('');
    setDemoUrl('');
    setIsFeatured(true);
  };

  const startEditProject = (project: BalaTalentPortfolioProject) => {
    setEditingProjectId(project.id);
    setSlug(project.slug);
    setTitle(project.title);
    setSummary(project.summary);
    setTechStackText(project.techStack.join(', '));
    setRepoUrl(project.repoUrl ?? '');
    setDemoUrl(project.demoUrl ?? '');
    setIsFeatured(project.isFeatured);
    setProjectStatus(null);
  };

  const handleSaveProject = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProject(true);
    setProjectStatus(null);
    try {
      const techStack = parseTechStackInput(techStackText);
      const cleanRepo = repoUrl.trim() || null;
      const cleanDemo = demoUrl.trim() || null;

      if (editingProjectId) {
        const { project } = await updatePortfolioProject(editingProjectId, {
          title: title.trim(),
          summary: summary.trim(),
          techStack,
          repoUrl: cleanRepo,
          demoUrl: cleanDemo,
          isFeatured,
        });
        setProjects((prev) => prev.map((item) => (item.id === project.id ? project : item)));
        setProjectStatus({ kind: 'success', message: `Updated "${project.title}".` });
        resetProjectForm();
      } else {
        const { project } = await createPortfolioProject({
          slug: slug.trim().toLowerCase(),
          title: title.trim(),
          summary: summary.trim(),
          techStack,
          repoUrl: cleanRepo,
          demoUrl: cleanDemo,
          isFeatured,
        });
        setProjects((prev) => [project, ...prev]);
        setProjectStatus({ kind: 'success', message: `Added "${project.title}" to your portfolio.` });
        resetProjectForm();
      }
    } catch (error) {
      setProjectStatus({ kind: 'error', message: formatBalaTalentError(error) });
    } finally {
      setSavingProject(false);
    }
  };

  const handleArchiveProject = async (project: BalaTalentPortfolioProject) => {
    setArchivingProjectId(project.id);
    setProjectStatus(null);
    try {
      const { project: updated } = await archivePortfolioProject(project.id);
      setProjects((prev) => prev.map((item) => (item.id === updated.id ? updated : item)));
      if (editingProjectId === updated.id) resetProjectForm();
      setProjectStatus({ kind: 'success', message: `Archived "${updated.title}".` });
    } catch (error) {
      setProjectStatus({ kind: 'error', message: formatBalaTalentError(error) });
    } finally {
      setArchivingProjectId(null);
    }
  };

  const canCreatePublicCredential = Boolean(
    capabilities?.publicPortfolioAllowed &&
      profile?.ageBand === 'adult_18_plus' &&
      profile?.profileVisibility === 'public',
  );

  const handleCreateToken = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreatingToken(true);
    setTokenStatus(null);
    try {
      const daysRaw = expiresInDays.trim();
      const parsedDays = daysRaw ? Number(daysRaw) : null;
      const { token } = await createCredentialToken({
        label: tokenLabel.trim() || 'Public Portfolio & Skills',
        includeProjects,
        includeVerifications,
        expiresInDays: parsedDays && Number.isFinite(parsedDays) ? Math.trunc(parsedDays) : null,
      });
      setTokens((prev) => [token, ...prev]);
      setTokenLabel('Public Portfolio & Skills');
      setTokenStatus({
        kind: 'success',
        message: `Created public verification code ${token.credentialCode}.`,
      });
    } catch (error) {
      setTokenStatus({ kind: 'error', message: formatBalaTalentError(error) });
    } finally {
      setCreatingToken(false);
    }
  };

  const handleRevokeToken = async (token: BalaTalentCredentialToken) => {
    setRevokingTokenId(token.id);
    setTokenStatus(null);
    try {
      const { token: updated } = await revokeCredentialToken(token.id);
      setTokens((prev) => prev.map((item) => (item.id === updated.id ? updated : item)));
      setTokenStatus({
        kind: 'success',
        message: `Revoked credential link ${updated.credentialCode}. It can no longer be verified publicly.`,
      });
    } catch (error) {
      setTokenStatus({ kind: 'error', message: formatBalaTalentError(error) });
    } finally {
      setRevokingTokenId(null);
    }
  };

  const handleCopyText = async (key: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedId(key);
      window.setTimeout(() => setCopiedId((curr) => (curr === key ? null : curr)), 2000);
    } catch {
      setTokenStatus({ kind: 'error', message: 'Could not copy to clipboard in this browser.' });
    }
  };

  const activeProjects = projects.filter((p) => p.status === 'active');
  const archivedProjects = projects.filter((p) => p.status === 'archived');
  const activeVerifiedSkills = verifications.filter((v) => v.status === 'verified');
  const activeTokens = tokens.filter((t) => t.status === 'active');

  return (
    <div className="space-y-6">
      {/* Header & Refresh */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
        <div className="flex items-center gap-3">
          <span className="grid h-10 w-10 place-items-center rounded-xl bg-brand-50 text-brand-700 border border-brand-200">
            <FolderKanban className="h-5 w-5" />
          </span>
          <div>
            <h2 className="text-base font-black text-eltnoy-navy-800">
              Verified Skill Portfolio &amp; Public Credentials
            </h2>
            <p className="text-xs text-slate-500">
              Track your projects privately at any age; generate zero-PII public verification links when 18+ and Public.
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-bold text-slate-700">
            {activeProjects.length} Active Projects
          </span>
          <span className="rounded-full bg-emerald-100 px-3 py-1 text-xs font-bold text-emerald-800">
            {activeVerifiedSkills.length} Verified Skills
          </span>
          <button
            type="button"
            onClick={() => void loadAll()}
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} /> Refresh
          </button>
        </div>
      </div>

      {loadError && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-900"
        >
          <div className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0 text-red-600" />
            <span>{loadError}</span>
          </div>
          <button
            type="button"
            onClick={() => void loadAll()}
            className="rounded-lg bg-red-700 px-3 py-1.5 text-xs font-bold text-white hover:bg-red-800"
          >
            Retry
          </button>
        </div>
      )}

      {/* Section 1: Personal Portfolio Projects (Always Unlocked, ADR-002) */}
      <div className="grid gap-6 lg:grid-cols-12">
        <section
          aria-labelledby="bt-portfolio-form-heading"
          className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs lg:col-span-5"
        >
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div>
              <h3 id="bt-portfolio-form-heading" className="text-sm font-black text-eltnoy-navy-800">
                {editingProjectId ? 'Edit Portfolio Project' : 'Add Portfolio Project'}
              </h3>
              <p className="text-[11px] text-slate-500">
                Personal project tracking is always open for all learners (ADR-002).
              </p>
            </div>
            {editingProjectId && (
              <button
                type="button"
                onClick={resetProjectForm}
                className="text-xs font-semibold text-slate-500 hover:text-slate-800 underline"
              >
                Cancel edit
              </button>
            )}
          </div>

          {projectStatus && (
            <div
              role={projectStatus.kind === 'error' ? 'alert' : 'status'}
              aria-live="assertive"
              className={`mt-4 flex items-start gap-2 rounded-xl border px-3 py-2.5 text-xs font-medium ${
                projectStatus.kind === 'success'
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                  : 'border-red-200 bg-red-50 text-red-900'
              }`}
            >
              {projectStatus.kind === 'success' ? (
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
              ) : (
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
              )}
              <span>{projectStatus.message}</span>
            </div>
          )}

          <form onSubmit={(e) => void handleSaveProject(e)} className="mt-4 space-y-3.5">
            <div>
              <label htmlFor="bt-proj-slug" className="block text-xs font-bold text-slate-700">
                Project Slug
              </label>
              <input
                id="bt-proj-slug"
                type="text"
                required
                disabled={Boolean(editingProjectId)}
                value={slug}
                onChange={(e) => setSlug(e.target.value)}
                placeholder="e.g., smart-attendance-tracker"
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-800 disabled:bg-slate-100 disabled:text-slate-500"
              />
              <p className="mt-1 text-[11px] text-slate-500">
                3–80 lowercase letters, numbers, or hyphens.
              </p>
            </div>

            <div>
              <label htmlFor="bt-proj-title" className="block text-xs font-bold text-slate-700">
                Project Title
              </label>
              <input
                id="bt-proj-title"
                type="text"
                required
                minLength={3}
                maxLength={160}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g., Smart Attendance Tracker"
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-800"
              />
            </div>

            <div>
              <label htmlFor="bt-proj-summary" className="block text-xs font-bold text-slate-700">
                Summary
              </label>
              <textarea
                id="bt-proj-summary"
                rows={3}
                maxLength={2000}
                value={summary}
                onChange={(e) => setSummary(e.target.value)}
                placeholder="Describe what you built, your role, and measurable outcomes…"
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-800"
              />
            </div>

            <div>
              <label htmlFor="bt-proj-tech" className="block text-xs font-bold text-slate-700">
                Tech Stack (comma-separated)
              </label>
              <input
                id="bt-proj-tech"
                type="text"
                value={techStackText}
                onChange={(e) => setTechStackText(e.target.value)}
                placeholder="e.g., TypeScript, React, PostgreSQL"
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-800"
              />
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="bt-proj-repo" className="block text-xs font-bold text-slate-700">
                  Repository URL (HTTPS)
                </label>
                <input
                  id="bt-proj-repo"
                  type="url"
                  maxLength={500}
                  value={repoUrl}
                  onChange={(e) => setRepoUrl(e.target.value)}
                  placeholder="HTTPS repository link"
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-800"
                />
              </div>
              <div>
                <label htmlFor="bt-proj-demo" className="block text-xs font-bold text-slate-700">
                  Live Demo URL (HTTPS)
                </label>
                <input
                  id="bt-proj-demo"
                  type="url"
                  maxLength={500}
                  value={demoUrl}
                  onChange={(e) => setDemoUrl(e.target.value)}
                  placeholder="HTTPS live demo link"
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-800"
                />
              </div>
            </div>

            <label className="flex items-start gap-2.5 text-xs text-slate-700">
              <input
                type="checkbox"
                checked={isFeatured}
                onChange={(e) => setIsFeatured(e.target.checked)}
                className="mt-0.5 h-4 w-4 rounded border-slate-300 text-brand-700"
              />
              <span>
                <strong className="block text-slate-800">Feature on verified credential links</strong>
                Only featured active projects appear when you share a public credential verification link.
              </span>
            </label>

            <button
              type="submit"
              disabled={savingProject}
              className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-brand-700 px-4 py-2.5 text-xs font-bold text-white hover:bg-brand-600 disabled:opacity-50"
            >
              <Plus className="h-4 w-4" />
              {savingProject
                ? 'Saving…'
                : editingProjectId
                  ? 'Save Project Changes'
                  : 'Add Portfolio Project'}
            </button>
          </form>
        </section>

        {/* Portfolio Projects List */}
        <section
          aria-labelledby="bt-portfolio-list-heading"
          className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs lg:col-span-7 flex flex-col"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
            <div>
              <h3 id="bt-portfolio-list-heading" className="text-sm font-black text-eltnoy-navy-800">
                My Portfolio Projects ({projects.length})
              </h3>
              <p className="text-[11px] text-slate-500">
                Active: {activeProjects.length} / 25 • Archived: {archivedProjects.length}
              </p>
            </div>
          </div>

          {loading && projects.length === 0 ? (
            <p className="mt-6 text-xs text-slate-500">Loading your portfolio projects…</p>
          ) : projects.length === 0 ? (
            <div className="mt-6 rounded-xl border border-dashed border-slate-200 bg-slate-50 p-6 text-center">
              <FolderKanban className="mx-auto h-7 w-7 text-slate-400" />
              <p className="mt-2 text-xs font-bold text-slate-700">No portfolio projects yet</p>
              <p className="mt-1 text-xs text-slate-500">
                Add your first coding, AI, or academic project using the form on the left.
              </p>
            </div>
          ) : (
            <ul className="mt-4 space-y-3">
              {projects.map((project) => (
                <li
                  key={project.id}
                  className={`rounded-xl border p-4 ${
                    project.status === 'archived'
                      ? 'border-slate-200 bg-slate-50/70 opacity-80'
                      : 'border-slate-200 bg-white'
                  }`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h4 className="text-sm font-black text-eltnoy-navy-800">{project.title}</h4>
                        {project.isFeatured && project.status === 'active' && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-900">
                            <Star className="h-3 w-3" /> Featured
                          </span>
                        )}
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                            project.status === 'active'
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-slate-200 text-slate-600'
                          }`}
                        >
                          {project.status === 'active' ? 'Active' : 'Archived'}
                        </span>
                      </div>
                      <p className="mt-0.5 text-[11px] font-mono text-slate-500">{project.slug}</p>
                    </div>

                    {project.status === 'active' && (
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => startEditProject(project)}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50"
                        >
                          <Edit3 className="h-3 w-3" /> Edit
                        </button>
                        <button
                          type="button"
                          disabled={archivingProjectId === project.id}
                          onClick={() => void handleArchiveProject(project)}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-red-50 hover:text-red-700 hover:border-red-200 disabled:opacity-50"
                        >
                          <Archive className="h-3 w-3" />
                          {archivingProjectId === project.id ? 'Archiving…' : 'Archive'}
                        </button>
                      </div>
                    )}
                  </div>

                  {project.summary && (
                    <p className="mt-2 text-xs leading-5 text-slate-600">{project.summary}</p>
                  )}

                  {project.techStack.length > 0 && (
                    <div className="mt-2.5 flex flex-wrap gap-1.5">
                      {project.techStack.map((tech) => (
                        <span
                          key={tech}
                          className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-700"
                        >
                          {tech}
                        </span>
                      ))}
                    </div>
                  )}

                  {(project.repoUrl || project.demoUrl) && (
                    <div className="mt-3 flex flex-wrap gap-3 text-xs font-semibold">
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
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      {/* Section 2: Verified Skills Preview */}
      <section
        aria-labelledby="bt-verified-skills-preview-heading"
        className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs"
      >
        <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-3">
          <div className="flex items-center gap-2">
            <Award className="h-4 w-4 text-emerald-700" />
            <h3 id="bt-verified-skills-preview-heading" className="text-sm font-black text-eltnoy-navy-800">
              Verified Skill Badges ({activeVerifiedSkills.length})
            </h3>
          </div>
          <span className="text-[11px] text-slate-500">
            Claimed from finalized CBT exams in the Skill Assessments tab
          </span>
        </div>

        {activeVerifiedSkills.length === 0 ? (
          <p className="mt-4 text-xs text-slate-500">
            No verified skill badges yet. Pass a linked CBT exam and claim verification in the Skill Assessments tab.
          </p>
        ) : (
          <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {activeVerifiedSkills.map((badge) => (
              <div
                key={badge.id}
                className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-3.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-black text-eltnoy-navy-800">
                    {badge.skillName || badge.skillId}
                  </span>
                  <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
                    {badge.scorePct}%
                  </span>
                </div>
                <p className="mt-1 text-[11px] font-semibold text-slate-700">
                  {badge.assessmentTitle || badge.examCode}
                </p>
                <p className="mt-1 text-[11px] text-slate-500">
                  Exam: <span className="font-mono">{badge.examCode}</span> • Verified {formatDate(badge.verifiedAt)}
                </p>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Section 3: Public Credential Verification Links (ADR-002 Gated) */}
      <section
        aria-labelledby="bt-credential-links-heading"
        className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs space-y-5"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
          <div className="flex items-center gap-2">
            <Link2 className="h-4 w-4 text-brand-700" />
            <div>
              <h3 id="bt-credential-links-heading" className="text-sm font-black text-eltnoy-navy-800">
                Public Credential Verification Links (18+ &amp; Public Visibility Only)
              </h3>
              <p className="text-[11px] text-slate-500">
                Share a zero-PII verification code with colleges or employers. Revoke anytime.
              </p>
            </div>
          </div>
          <span className="rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-bold text-slate-700">
            {activeTokens.length} / 10 Active Links
          </span>
        </div>

        {tokenStatus && (
          <div
            role={tokenStatus.kind === 'error' ? 'alert' : 'status'}
            aria-live="assertive"
            className={`flex items-start gap-2 rounded-xl border px-3.5 py-2.5 text-xs font-medium ${
              tokenStatus.kind === 'success'
                ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                : 'border-red-200 bg-red-50 text-red-900'
            }`}
          >
            {tokenStatus.kind === 'success' ? (
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
            ) : (
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
            )}
            <span>{tokenStatus.message}</span>
          </div>
        )}

        {!canCreatePublicCredential ? (
          <div className="rounded-xl border border-amber-200 bg-amber-50 p-4">
            <div className="flex items-start gap-3">
              <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-amber-100 text-amber-900">
                <Lock className="h-4 w-4" />
              </span>
              <div className="space-y-2">
                <h4 className="text-xs font-black text-amber-950">
                  Public Credential Sharing Locked (ADR-002 Youth-Safety &amp; Privacy Policy)
                </h4>
                <p className="text-xs leading-5 text-amber-900">
                  Generating public verification links requires both a verified{' '}
                  <strong>18+ Adult Learner</strong> age band and{' '}
                  <strong>Public Portfolio</strong> visibility. Your current settings are{' '}
                  <strong>{profile?.ageBand ?? 'unknown'}</strong> and{' '}
                  <strong>{profile?.profileVisibility ?? 'private'}</strong>. Your personal projects above
                  remain private and fully editable.
                </p>
                <button
                  type="button"
                  onClick={onOpenProfileSettings}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-amber-900 px-3.5 py-2 text-xs font-bold text-white hover:bg-amber-800"
                >
                  <ShieldCheck className="h-3.5 w-3.5" /> Open Profile &amp; Visibility Settings
                </button>
              </div>
            </div>
          </div>
        ) : (
          <form
            onSubmit={(e) => void handleCreateToken(e)}
            className="grid gap-4 rounded-xl border border-slate-200 bg-slate-50 p-4 md:grid-cols-12 items-end"
          >
            <div className="md:col-span-4">
              <label htmlFor="bt-cred-label" className="block text-xs font-bold text-slate-700">
                Link Label
              </label>
              <input
                id="bt-cred-label"
                type="text"
                required
                minLength={2}
                maxLength={120}
                value={tokenLabel}
                onChange={(e) => setTokenLabel(e.target.value)}
                placeholder="e.g., Campus Placement Share"
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-800"
              />
            </div>

            <div className="md:col-span-2">
              <label htmlFor="bt-cred-expiry" className="block text-xs font-bold text-slate-700">
                Expires (Days)
              </label>
              <input
                id="bt-cred-expiry"
                type="number"
                min={1}
                max={365}
                value={expiresInDays}
                onChange={(e) => setExpiresInDays(e.target.value)}
                placeholder="Optional"
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-800"
              />
            </div>

            <div className="md:col-span-3 flex flex-col gap-1.5 text-xs text-slate-700">
              <label className="inline-flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={includeVerifications}
                  onChange={(e) => setIncludeVerifications(e.target.checked)}
                  className="h-3.5 w-3.5 rounded border-slate-300 text-brand-700"
                />
                <span>Include verified skills</span>
              </label>
              <label className="inline-flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={includeProjects}
                  onChange={(e) => setIncludeProjects(e.target.checked)}
                  className="h-3.5 w-3.5 rounded border-slate-300 text-brand-700"
                />
                <span>Include featured projects</span>
              </label>
            </div>

            <div className="md:col-span-3">
              <button
                type="submit"
                disabled={creatingToken}
                className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-brand-700 px-4 py-2 text-xs font-bold text-white hover:bg-brand-600 disabled:opacity-50"
              >
                <Link2 className="h-3.5 w-3.5" />
                {creatingToken ? 'Creating…' : 'Create Verification Link'}
              </button>
            </div>
          </form>
        )}

        {/* Existing Credential Tokens */}
        {tokens.length === 0 ? (
          <p className="text-xs text-slate-500">
            No public credential verification links have been created yet.
          </p>
        ) : (
          <ul className="space-y-3">
            {tokens.map((token) => {
              const verifyPath = `/balatalent/verify?code=${encodeURIComponent(token.credentialCode)}`;
              const fullVerifyUrl =
                typeof window !== 'undefined' ? `${window.location.origin}${verifyPath}` : verifyPath;
              return (
                <li
                  key={token.id}
                  className={`rounded-xl border p-4 ${
                    token.status === 'revoked'
                      ? 'border-slate-200 bg-slate-50/70 opacity-75'
                      : 'border-slate-200 bg-white'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs font-black text-eltnoy-navy-800">{token.label}</span>
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                            token.status === 'active'
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-red-100 text-red-800'
                          }`}
                        >
                          {token.status === 'active' ? 'Active' : 'Revoked'}
                        </span>
                      </div>
                      <p className="mt-1 font-mono text-xs font-bold text-brand-700">
                        {token.credentialCode}
                      </p>
                      <p className="mt-1 text-[11px] text-slate-500">
                        Includes:{' '}
                        {[
                          token.includeVerifications ? 'Verified Skills' : null,
                          token.includeProjects ? 'Featured Projects' : null,
                        ]
                          .filter(Boolean)
                          .join(' + ') || 'Profile headline & bio only'}{' '}
                        • Expires: {formatDate(token.expiresAt)}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => void handleCopyText(`code:${token.id}`, token.credentialCode)}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-50"
                      >
                        <Copy className="h-3 w-3" />
                        {copiedId === `code:${token.id}` ? 'Code Copied' : 'Copy Code'}
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleCopyText(`url:${token.id}`, fullVerifyUrl)}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-50"
                      >
                        <Link2 className="h-3 w-3" />
                        {copiedId === `url:${token.id}` ? 'Link Copied' : 'Copy Link'}
                      </button>
                      {token.status === 'active' && (
                        <>
                          <a
                            href={verifyPath}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 rounded-lg border border-brand-200 bg-brand-50 px-2.5 py-1.5 text-[11px] font-bold text-brand-700 hover:bg-brand-100"
                          >
                            <ExternalLink className="h-3 w-3" /> Open Page
                          </a>
                          <button
                            type="button"
                            disabled={revokingTokenId === token.id}
                            onClick={() => void handleRevokeToken(token)}
                            className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-red-50 px-2.5 py-1.5 text-[11px] font-bold text-red-700 hover:bg-red-100 disabled:opacity-50"
                          >
                            <XCircle className="h-3 w-3" />
                            {revokingTokenId === token.id ? 'Revoking…' : 'Revoke'}
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
