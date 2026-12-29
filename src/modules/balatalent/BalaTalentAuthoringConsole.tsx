import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  BarChart3,
  BookOpen,
  Briefcase,
  CheckCircle2,
  ClipboardCheck,
  Code2,
  Layers,
  LayoutDashboard,
  Lock,
  Megaphone,
  Plus,
  RefreshCw,
  ShieldCheck,
  Tag,
  Trash2,
} from 'lucide-react';
import {
  CODING_LANGUAGES,
  LEARNING_TRACKS,
  MODULE_TYPES,
  SKILL_CATEGORIES,
  SKILL_LEVELS,
  type BalaTalentChallengeTestCase,
  type BalaTalentCodingChallenge,
  type BalaTalentLearningPath,
  type BalaTalentPathModule,
  type CodingLanguage,
  type LearningTrack,
  type ModuleType,
  type PathStatus,
  type SkillCategory,
  type SkillLevel,
} from './api';
import {
  addAuthoredChallengeTestCase,
  addAuthoredPathModule,
  createAdminSkill,
  createAuthoredCodingChallenge,
  createAuthoredLearningPath,
  fetchAuthoredCodingChallenges,
  fetchAuthoredLearningPaths,
  fetchAuthoringSkills,
  formatAuthoringError,
  transitionAuthoredCodingChallengeStatus,
  transitionAuthoredLearningPathStatus,
  updateAuthoredCodingChallenge,
  updateAuthoredLearningPath,
  updateAuthoredPathModule,
  type AuthoringMode,
  type BalaTalentSkill,
} from './authoringApi';
import { BroadcastDraftsAdminPanel } from './BroadcastDraftsAdminPanel';
import { InstitutionDrivesPanel } from './InstitutionDrivesPanel';
import { JobPostingsAdminPanel } from './JobPostingsAdminPanel';
import { NotificationsBell } from './NotificationsBell';
import { ReadinessAnalyticsAdminPanel } from './ReadinessAnalyticsAdminPanel';
import { SkillAssessmentsAdminPanel } from './SkillAssessmentsAdminPanel';

export type AuthoringTab = 'paths' | 'challenges' | 'assessments' | 'jobs' | 'drives' | 'skills' | 'analytics' | 'broadcasts';

export interface BalaTalentAuthoringConsoleProps {
  mode: AuthoringMode;
  embedded?: boolean;
  initialTab?: AuthoringTab;
  loggedInUser: { name: string; role: string; id: string; isSuperAdmin?: boolean } | null;
  authLoading: boolean;
  onHome: () => void;
  onLogin: () => void;
  onOpenDashboard: () => void;
}

const STATUS_BADGE: Record<PathStatus, string> = {
  draft: 'bg-amber-100 text-amber-900 border-amber-200',
  published: 'bg-emerald-100 text-emerald-900 border-emerald-200',
  archived: 'bg-slate-200 text-slate-700 border-slate-300',
};

function formatLabel(value: string): string {
  return value.replace(/_/g, ' ').replace(/\b\w/g, (char) => char.toUpperCase());
}

export function BalaTalentAuthoringConsole({
  mode,
  embedded = false,
  initialTab,
  loggedInUser,
  authLoading,
  onHome,
  onLogin,
  onOpenDashboard,
}: BalaTalentAuthoringConsoleProps) {
  const isInstitution = mode === 'institution';
  const expectedRole = isInstitution ? 'center' : 'official';
  const hasAccess = Boolean(
    loggedInUser
    && loggedInUser.role === expectedRole
    && (isInstitution || loggedInUser.isSuperAdmin === true),
  );

  const [activeTab, setActiveTab] = useState<AuthoringTab>(initialTab ?? 'paths');
  const [assessmentsCount, setAssessmentsCount] = useState<number | null>(null);
  const [jobPostingsCount, setJobPostingsCount] = useState<number | null>(null);
  const [broadcastsCount, setBroadcastsCount] = useState<number | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [skills, setSkills] = useState<BalaTalentSkill[]>([]);
  const [paths, setPaths] = useState<BalaTalentLearningPath[]>([]);
  const [challenges, setChallenges] = useState<BalaTalentCodingChallenge[]>([]);

  // Session-local tracking of newly added modules & test cases so authors can verify/soft-remove immediately
  const [sessionModulesByPath, setSessionModulesByPath] = useState<Record<string, BalaTalentPathModule[]>>({});
  const [sessionTestCasesByChallenge, setSessionTestCasesByChallenge] = useState<
    Record<string, BalaTalentChallengeTestCase[]>
  >({});

  // Create learning path form
  const [pathSlug, setPathSlug] = useState('');
  const [pathTitle, setPathTitle] = useState('');
  const [pathSummary, setPathSummary] = useState('');
  const [pathTrack, setPathTrack] = useState<LearningTrack>('coding');
  const [pathDifficulty, setPathDifficulty] = useState<SkillLevel>('beginner');
  const [pathHours, setPathHours] = useState(12);
  const [pathYouthSafe, setPathYouthSafe] = useState(true);
  const [creatingPath, setCreatingPath] = useState(false);

  // Selected path for editing / adding module
  const [editingPathId, setEditingPathId] = useState<string | null>(null);
  const [editPathTitle, setEditPathTitle] = useState('');
  const [editPathSummary, setEditPathSummary] = useState('');
  const [editPathHours, setEditPathHours] = useState(10);
  const [moduleTargetPathId, setModuleTargetPathId] = useState<string | null>(null);
  const [modPosition, setModPosition] = useState(1);
  const [modTitle, setModTitle] = useState('');
  const [modType, setModType] = useState<ModuleType>('lesson');
  const [modSummary, setModSummary] = useState('');
  const [modMinutes, setModMinutes] = useState(30);
  const [modSkillId, setModSkillId] = useState('');
  const [modRequired, setModRequired] = useState(true);
  const [savingPathAction, setSavingPathAction] = useState(false);

  // Create coding challenge form
  const [chSlug, setChSlug] = useState('');
  const [chTitle, setChTitle] = useState('');
  const [chStatement, setChStatement] = useState('');
  const [chDifficulty, setChDifficulty] = useState<SkillLevel>('beginner');
  const [chLanguages, setChLanguages] = useState<CodingLanguage[]>(['python', 'javascript']);
  const [chTimeLimitMs, setChTimeLimitMs] = useState(2000);
  const [chMemoryLimitMb, setChMemoryLimitMb] = useState(256);
  const [chSkillId, setChSkillId] = useState('');
  const [chYouthSafe, setChYouthSafe] = useState(true);
  const [creatingChallenge, setCreatingChallenge] = useState(false);

  // Selected challenge for editing / adding test case
  const [editingChallengeId, setEditingChallengeId] = useState<string | null>(null);
  const [editChTitle, setEditChTitle] = useState('');
  const [editChStatement, setEditChStatement] = useState('');
  const [tcTargetChallengeId, setTcTargetChallengeId] = useState<string | null>(null);
  const [tcPosition, setTcPosition] = useState(1);
  const [tcInputText, setTcInputText] = useState('');
  const [tcExpectedOutput, setTcExpectedOutput] = useState('');
  const [tcIsSample, setTcIsSample] = useState(true);
  const [tcWeight, setTcWeight] = useState(1);
  const [savingChallengeAction, setSavingChallengeAction] = useState(false);

  // Create global skill form (admin mode only)
  const [skillSlug, setSkillSlug] = useState('');
  const [skillName, setSkillName] = useState('');
  const [skillCategory, setSkillCategory] = useState<SkillCategory>('programming');
  const [skillLevel, setSkillLevel] = useState<SkillLevel>('beginner');
  const [skillDescription, setSkillDescription] = useState('');
  const [creatingSkill, setCreatingSkill] = useState(false);

  const loadAll = useCallback(async () => {
    if (!hasAccess) return;
    setLoading(true);
    setError(null);
    try {
      const [skillsRes, pathsRes, challengesRes] = await Promise.all([
        fetchAuthoringSkills(mode),
        fetchAuthoredLearningPaths(mode),
        fetchAuthoredCodingChallenges(mode),
      ]);
      setSkills(skillsRes.skills);
      setPaths(pathsRes.paths);
      setChallenges(challengesRes.challenges);
    } catch (err) {
      setError(formatAuthoringError(err));
    } finally {
      setLoading(false);
    }
  }, [hasAccess, mode]);

  useEffect(() => {
    if (!authLoading && hasAccess) {
      void loadAll();
    }
  }, [authLoading, hasAccess, loadAll]);

  const handleCreatePath = async (event: React.FormEvent) => {
    event.preventDefault();
    setCreatingPath(true);
    setError(null);
    setNotice(null);
    try {
      const { path } = await createAuthoredLearningPath(mode, {
        slug: pathSlug.trim().toLowerCase(),
        title: pathTitle.trim(),
        summary: pathSummary.trim(),
        track: pathTrack,
        difficulty: pathDifficulty,
        estimatedHours: Number(pathHours) || 10,
        youthSafe: pathYouthSafe,
      });
      setPaths((prev) => [path, ...prev]);
      setPathSlug('');
      setPathTitle('');
      setPathSummary('');
      setNotice(`Draft learning path "${path.title}" created. Add at least one module before publishing.`);
    } catch (err) {
      setError(formatAuthoringError(err));
    } finally {
      setCreatingPath(false);
    }
  };

  const handleSavePathEdit = async (pathId: string) => {
    setSavingPathAction(true);
    setError(null);
    setNotice(null);
    try {
      const { path } = await updateAuthoredLearningPath(mode, pathId, {
        title: editPathTitle.trim(),
        summary: editPathSummary.trim(),
        estimatedHours: Number(editPathHours) || 10,
      });
      setPaths((prev) => prev.map((item) => (item.id === path.id ? { ...item, ...path } : item)));
      setEditingPathId(null);
      setNotice(`Updated learning path "${path.title}".`);
    } catch (err) {
      setError(formatAuthoringError(err));
    } finally {
      setSavingPathAction(false);
    }
  };

  const handleTransitionPathStatus = async (pathId: string, nextStatus: PathStatus) => {
    setSavingPathAction(true);
    setError(null);
    setNotice(null);
    try {
      const { path } = await transitionAuthoredLearningPathStatus(mode, pathId, nextStatus);
      setPaths((prev) => prev.map((item) => (item.id === path.id ? { ...item, ...path } : item)));
      setNotice(`Learning path "${path.title}" is now ${path.status}.`);
    } catch (err) {
      setError(formatAuthoringError(err));
    } finally {
      setSavingPathAction(false);
    }
  };

  const handleAddModule = async (event: React.FormEvent, pathId: string) => {
    event.preventDefault();
    setSavingPathAction(true);
    setError(null);
    setNotice(null);
    try {
      const { module } = await addAuthoredPathModule(mode, pathId, {
        position: Number(modPosition) || 1,
        title: modTitle.trim(),
        moduleType: modType,
        summary: modSummary.trim(),
        estimatedMinutes: Number(modMinutes) || 30,
        skillId: modSkillId || null,
        isRequired: modRequired,
      });
      setSessionModulesByPath((prev) => ({
        ...prev,
        [pathId]: [...(prev[pathId] ?? []), module],
      }));
      setPaths((prev) =>
        prev.map((item) =>
          item.id === pathId ? { ...item, moduleCount: (item.moduleCount ?? 0) + 1 } : item,
        ),
      );
      setModPosition((prev) => prev + 1);
      setModTitle('');
      setModSummary('');
      setNotice(`Module "${module.title}" added at position ${module.position}.`);
    } catch (err) {
      setError(formatAuthoringError(err));
    } finally {
      setSavingPathAction(false);
    }
  };

  const handleSoftRemoveModule = async (pathId: string, moduleId: string) => {
    setSavingPathAction(true);
    setError(null);
    setNotice(null);
    try {
      const { removed } = await updateAuthoredPathModule(mode, pathId, moduleId, { remove: true });
      if (removed) {
        setSessionModulesByPath((prev) => ({
          ...prev,
          [pathId]: (prev[pathId] ?? []).filter((m) => m.id !== moduleId),
        }));
        setPaths((prev) =>
          prev.map((item) =>
            item.id === pathId
              ? { ...item, moduleCount: Math.max(0, (item.moduleCount ?? 1) - 1) }
              : item,
          ),
        );
        setNotice('Module soft-removed from learning path.');
      }
    } catch (err) {
      setError(formatAuthoringError(err));
    } finally {
      setSavingPathAction(false);
    }
  };

  const toggleChallengeLanguage = (lang: CodingLanguage) => {
    setChLanguages((prev) => {
      if (prev.includes(lang)) {
        return prev.length > 1 ? prev.filter((item) => item !== lang) : prev;
      }
      return [...prev, lang];
    });
  };

  const handleCreateChallenge = async (event: React.FormEvent) => {
    event.preventDefault();
    setCreatingChallenge(true);
    setError(null);
    setNotice(null);
    try {
      const { challenge } = await createAuthoredCodingChallenge(mode, {
        slug: chSlug.trim().toLowerCase(),
        title: chTitle.trim(),
        statement: chStatement.trim(),
        difficulty: chDifficulty,
        allowedLanguages: chLanguages,
        timeLimitMs: Number(chTimeLimitMs) || 2000,
        memoryLimitMb: Number(chMemoryLimitMb) || 256,
        skillId: chSkillId || null,
        youthSafe: chYouthSafe,
      });
      setChallenges((prev) => [challenge, ...prev]);
      setChSlug('');
      setChTitle('');
      setChStatement('');
      setNotice(
        `Draft coding challenge "${challenge.title}" created. Add at least one test case before publishing.`,
      );
    } catch (err) {
      setError(formatAuthoringError(err));
    } finally {
      setCreatingChallenge(false);
    }
  };

  const handleSaveChallengeEdit = async (challengeId: string) => {
    setSavingChallengeAction(true);
    setError(null);
    setNotice(null);
    try {
      const { challenge } = await updateAuthoredCodingChallenge(mode, challengeId, {
        title: editChTitle.trim(),
        statement: editChStatement.trim(),
      });
      setChallenges((prev) =>
        prev.map((item) => (item.id === challenge.id ? { ...item, ...challenge } : item)),
      );
      setEditingChallengeId(null);
      setNotice(`Updated coding challenge "${challenge.title}".`);
    } catch (err) {
      setError(formatAuthoringError(err));
    } finally {
      setSavingChallengeAction(false);
    }
  };

  const handleTransitionChallengeStatus = async (challengeId: string, nextStatus: PathStatus) => {
    setSavingChallengeAction(true);
    setError(null);
    setNotice(null);
    try {
      const { challenge } = await transitionAuthoredCodingChallengeStatus(mode, challengeId, nextStatus);
      setChallenges((prev) =>
        prev.map((item) => (item.id === challenge.id ? { ...item, ...challenge } : item)),
      );
      setNotice(`Coding challenge "${challenge.title}" is now ${challenge.status}.`);
    } catch (err) {
      setError(formatAuthoringError(err));
    } finally {
      setSavingChallengeAction(false);
    }
  };

  const handleAddTestCase = async (event: React.FormEvent, challengeId: string) => {
    event.preventDefault();
    setSavingChallengeAction(true);
    setError(null);
    setNotice(null);
    try {
      const { testCase } = await addAuthoredChallengeTestCase(mode, challengeId, {
        position: Number(tcPosition) || 1,
        inputText: tcInputText,
        expectedOutput: tcExpectedOutput,
        isSample: tcIsSample,
        weight: Number(tcWeight) || 1,
      });
      setSessionTestCasesByChallenge((prev) => ({
        ...prev,
        [challengeId]: [...(prev[challengeId] ?? []), testCase],
      }));
      if (testCase.isSample) {
        setChallenges((prev) =>
          prev.map((item) =>
            item.id === challengeId
              ? { ...item, sampleCaseCount: (item.sampleCaseCount ?? 0) + 1 }
              : item,
          ),
        );
      }
      setTcPosition((prev) => prev + 1);
      setTcInputText('');
      setTcExpectedOutput('');
      setNotice(
        `Added ${testCase.isSample ? 'sample' : 'hidden'} test case at position ${testCase.position}.`,
      );
    } catch (err) {
      setError(formatAuthoringError(err));
    } finally {
      setSavingChallengeAction(false);
    }
  };

  const handleCreateSkill = async (event: React.FormEvent) => {
    event.preventDefault();
    if (isInstitution) return;
    setCreatingSkill(true);
    setError(null);
    setNotice(null);
    try {
      const { skill } = await createAdminSkill({
        slug: skillSlug.trim().toLowerCase(),
        name: skillName.trim(),
        category: skillCategory,
        level: skillLevel,
        description: skillDescription.trim(),
      });
      setSkills((prev) => [...prev, skill]);
      setSkillSlug('');
      setSkillName('');
      setSkillDescription('');
      setNotice(`Global skill "${skill.name}" added to the BalaTalent catalog.`);
    } catch (err) {
      setError(formatAuthoringError(err));
    } finally {
      setCreatingSkill(false);
    }
  };

  if (authLoading) {
    return (
      <main className="grid min-h-screen place-items-center bg-slate-50 p-10 text-sm font-semibold text-slate-600">
        Checking authoring session…
      </main>
    );
  }

  if (!hasAccess) {
    return (
      <main className="grid min-h-screen place-items-center bg-slate-50 p-6">
        <section className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-7 text-center shadow-sm">
          <span className="mx-auto grid h-12 w-12 place-items-center rounded-full bg-indigo-50 text-indigo-700">
            <Lock className="h-6 w-6" />
          </span>
          <h1 className="mt-4 text-xl font-black text-slate-900">
            {isInstitution
              ? 'BalaTalent Institution Authoring Console'
              : 'BalaTalent Platform Admin Authoring Console'}
          </h1>
          <p className="mt-2 text-sm leading-6 text-slate-600">
            {isInstitution
              ? 'Sign in with an active Organisation (Test Center Admin) account on the Institution surface to author tenant-scoped learning paths and coding challenges.'
              : 'This console is restricted to Super Admin accounts on the private Admin surface.'}
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <button
              type="button"
              onClick={onLogin}
              className="rounded-lg bg-indigo-700 px-5 py-2.5 text-sm font-bold text-white hover:bg-indigo-600"
            >
              {isInstitution ? 'Organisation Sign In' : 'Official Sign In'}
            </button>
            <button
              type="button"
              onClick={onHome}
              className="rounded-lg border border-slate-300 px-5 py-2.5 text-sm font-bold text-slate-700 hover:bg-slate-50"
            >
              Return Home
            </button>
          </div>
        </section>
      </main>
    );
  }

  return (
    <div className={embedded ? 'space-y-5 text-slate-900' : 'min-h-screen bg-slate-50 text-slate-900'}>
      {embedded ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center gap-3">
            <span className="grid h-11 w-11 place-items-center rounded-xl bg-slate-900 text-white">
              <Layers className="h-5 w-5" />
            </span>
            <div>
              <h2 className="text-lg font-extrabold text-slate-900">
                BalaTalent.ai — {isInstitution ? 'Institution Authoring Console' : 'Super Admin Console'}
              </h2>
              <p className="text-xs text-slate-500">
                {isInstitution
                  ? 'Tenant-isolated authoring scope (visible only to your enrolled learners)'
                  : 'Manage Learning Paths, Coding Challenges, Skill Assessments, Job Discovery Engine (Google Search Grounding & Sources), Skills, Analytics & Broadcasts.'}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void loadAll()}
              disabled={loading}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs font-bold text-slate-700 hover:bg-slate-100 disabled:opacity-60"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
              Refresh
            </button>
          </div>
        </div>
      ) : (
        <header className="border-b border-slate-200 bg-white">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-4 py-4 sm:px-6">
            <div className="flex items-center gap-3">
              <span className="grid h-10 w-10 place-items-center rounded-xl bg-indigo-700 text-white">
                <Layers className="h-5 w-5" />
              </span>
              <div>
                <h1 className="text-lg font-black text-slate-900">
                  BalaTalent.ai — {isInstitution ? 'Institution Authoring Console' : 'Super Admin Catalog Console'}
                </h1>
                <p className="text-xs text-slate-600">
                  Signed in as <strong>{loggedInUser?.name}</strong> ·{' '}
                  {isInstitution
                    ? 'Tenant-isolated authoring scope (visible only to your enrolled learners)'
                    : 'Global platform catalog scope (visible to all BalaTalent learners once published)'}
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {isInstitution && (
                <NotificationsBell
                  scope="institution"
                  onNavigateTab={(tab) => {
                    if (
                      tab === 'paths'
                      || tab === 'challenges'
                      || tab === 'assessments'
                      || tab === 'jobs'
                      || tab === 'skills'
                      || tab === 'analytics'
                    ) {
                      setActiveTab(tab);
                    }
                  }}
                />
              )}
              <button
                type="button"
                onClick={() => void loadAll()}
                disabled={loading}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-60"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
                Refresh
              </button>
              <button
                type="button"
                onClick={onOpenDashboard}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50"
              >
                <LayoutDashboard className="h-3.5 w-3.5" />
                Dashboard
              </button>
              <button
                type="button"
                onClick={onHome}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                Home
              </button>
            </div>
          </div>
        </header>
      )}

      <main className={embedded ? '' : 'mx-auto max-w-6xl px-4 py-6 sm:px-6'}>
        {error && (
          <div
            role="alert"
            className="mb-4 flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-900"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-700" />
            <span>{error}</span>
          </div>
        )}

        {notice && (
          <div
            role="status"
            className="mb-4 flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900"
          >
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" />
            <span>{notice}</span>
          </div>
        )}

        <div
          role="tablist"
          aria-label="BalaTalent authoring sections"
          className="mb-6 flex flex-wrap gap-2 border-b border-slate-200 pb-3"
        >
          <button
            id="bt-author-tab-paths"
            type="button"
            role="tab"
            aria-selected={activeTab === 'paths'}
            aria-controls="bt-author-panel-paths"
            onClick={() => setActiveTab('paths')}
            className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-bold transition ${
              activeTab === 'paths'
                ? 'bg-indigo-700 text-white'
                : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
            }`}
          >
            <BookOpen className="h-4 w-4" />
            Learning Paths & Modules ({paths.length})
          </button>

          <button
            id="bt-author-tab-challenges"
            type="button"
            role="tab"
            aria-selected={activeTab === 'challenges'}
            aria-controls="bt-author-panel-challenges"
            onClick={() => setActiveTab('challenges')}
            className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-bold transition ${
              activeTab === 'challenges'
                ? 'bg-indigo-700 text-white'
                : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
            }`}
          >
            <Code2 className="h-4 w-4" />
            Coding Challenges & Test Cases ({challenges.length})
          </button>

          <button
            id="bt-author-tab-assessments"
            type="button"
            role="tab"
            aria-selected={activeTab === 'assessments'}
            aria-controls="bt-author-panel-assessments"
            onClick={() => setActiveTab('assessments')}
            className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-bold transition ${
              activeTab === 'assessments'
                ? 'bg-indigo-700 text-white'
                : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
            }`}
          >
            <ClipboardCheck className="h-4 w-4" />
            Skill Assessments{assessmentsCount !== null ? ` (${assessmentsCount})` : ''}
          </button>

          <button
            id="bt-author-tab-jobs"
            type="button"
            role="tab"
            aria-selected={activeTab === 'jobs'}
            aria-controls="bt-author-panel-jobs"
            onClick={() => setActiveTab('jobs')}
            className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-bold transition ${
              activeTab === 'jobs'
                ? 'bg-indigo-700 text-white'
                : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
            }`}
          >
            <Briefcase className="h-4 w-4" />
            Jobs &amp; Placements (18+){jobPostingsCount !== null ? ` (${jobPostingsCount})` : ''}
          </button>

          {isInstitution && (
            <button
              id="bt-author-tab-drives"
              type="button"
              role="tab"
              aria-selected={activeTab === 'drives'}
              aria-controls="bt-author-panel-drives"
              onClick={() => setActiveTab('drives')}
              className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-bold transition ${
                activeTab === 'drives'
                  ? 'bg-indigo-700 text-white'
                  : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
              }`}
            >
              <Briefcase className="h-4 w-4" />
              Drives &amp; Slots
            </button>
          )}

          <button
            id="bt-author-tab-skills"
            type="button"
            role="tab"
            aria-selected={activeTab === 'skills'}
            aria-controls="bt-author-panel-skills"
            onClick={() => setActiveTab('skills')}
            className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-bold transition ${
              activeTab === 'skills'
                ? 'bg-indigo-700 text-white'
                : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
            }`}
          >
            <Tag className="h-4 w-4" />
            Skill Catalog ({skills.length})
          </button>

          <button
            id="bt-author-tab-analytics"
            type="button"
            role="tab"
            aria-selected={activeTab === 'analytics'}
            aria-controls="bt-author-panel-analytics"
            onClick={() => setActiveTab('analytics')}
            className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-bold transition ${
              activeTab === 'analytics'
                ? 'bg-indigo-700 text-white'
                : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
            }`}
          >
            <BarChart3 className="h-4 w-4" />
            Readiness Analytics
          </button>

          {!isInstitution && (
            <button
              id="bt-author-tab-broadcasts"
              type="button"
              role="tab"
              aria-selected={activeTab === 'broadcasts'}
              aria-controls="bt-author-panel-broadcasts"
              onClick={() => setActiveTab('broadcasts')}
              className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-bold transition ${
                activeTab === 'broadcasts'
                  ? 'bg-indigo-700 text-white'
                  : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
              }`}
            >
              <Megaphone className="h-4 w-4" />
              Broadcast Drafts{broadcastsCount !== null ? ` (${broadcastsCount})` : ''}
            </button>
          )}
        </div>

        {/* TAB 1: LEARNING PATHS & MODULES */}
        {activeTab === 'paths' && (
          <section
            id="bt-author-panel-paths"
            role="tabpanel"
            aria-labelledby="bt-author-tab-paths"
            className="space-y-6"
          >
            <form
              onSubmit={(e) => void handleCreatePath(e)}
              className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs"
            >
              <h2 className="flex items-center gap-2 text-base font-black text-slate-900">
                <Plus className="h-4 w-4 text-indigo-700" />
                Create Draft Learning Path
              </h2>
              <p className="mt-1 text-xs text-slate-600">
                New paths start in <strong>draft</strong> status. Add at least one active module before publishing.
              </p>

              <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                <label className="block text-xs font-bold text-slate-700">
                  Slug (lowercase, hyphens)
                  <input
                    type="text"
                    required
                    minLength={3}
                    maxLength={80}
                    placeholder="python-foundations-101"
                    value={pathSlug}
                    onChange={(e) => setPathSlug(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal"
                  />
                </label>

                <label className="block text-xs font-bold text-slate-700">
                  Title
                  <input
                    type="text"
                    required
                    minLength={3}
                    maxLength={160}
                    placeholder="Python Foundations for Beginners"
                    value={pathTitle}
                    onChange={(e) => setPathTitle(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal"
                  />
                </label>

                <label className="block text-xs font-bold text-slate-700">
                  Track
                  <select
                    value={pathTrack}
                    onChange={(e) => setPathTrack(e.target.value as LearningTrack)}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal"
                  >
                    {LEARNING_TRACKS.map((track) => (
                      <option key={track} value={track}>
                        {formatLabel(track)}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block text-xs font-bold text-slate-700">
                  Difficulty
                  <select
                    value={pathDifficulty}
                    onChange={(e) => setPathDifficulty(e.target.value as SkillLevel)}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal"
                  >
                    {SKILL_LEVELS.map((lvl) => (
                      <option key={lvl} value={lvl}>
                        {formatLabel(lvl)}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block text-xs font-bold text-slate-700">
                  Estimated Hours
                  <input
                    type="number"
                    min={1}
                    max={2000}
                    value={pathHours}
                    onChange={(e) => setPathHours(Number(e.target.value))}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal"
                  />
                </label>

                <label className="flex items-center gap-2 self-end pb-2 text-xs font-bold text-slate-700">
                  <input
                    type="checkbox"
                    checked={pathYouthSafe}
                    onChange={(e) => setPathYouthSafe(e.target.checked)}
                    className="h-4 w-4 rounded border-slate-300"
                  />
                  Youth-safe curriculum (open to learners under 18)
                </label>
              </div>

              <label className="mt-4 block text-xs font-bold text-slate-700">
                Summary
                <textarea
                  rows={2}
                  maxLength={1500}
                  value={pathSummary}
                  onChange={(e) => setPathSummary(e.target.value)}
                  placeholder="Describe learning outcomes and prerequisites."
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal"
                />
              </label>

              <div className="mt-4">
                <button
                  type="submit"
                  disabled={creatingPath}
                  className="rounded-lg bg-indigo-700 px-4 py-2 text-xs font-bold text-white hover:bg-indigo-600 disabled:opacity-60"
                >
                  {creatingPath ? 'Creating Draft…' : 'Create Draft Path'}
                </button>
              </div>
            </form>

            <div className="space-y-4">
              {paths.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-600">
                  No learning paths authored in this scope yet. Create your first draft path above.
                </div>
              ) : (
                paths.map((path) => {
                  const moduleCount = path.moduleCount ?? 0;
                  const sessionModules = sessionModulesByPath[path.id] ?? [];
                  const isEditing = editingPathId === path.id;
                  const isAddingModule = moduleTargetPathId === path.id;

                  return (
                    <article
                      key={path.id}
                      className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <h3 className="text-base font-black text-slate-900">{path.title}</h3>
                            <span
                              className={`rounded-full border px-2.5 py-0.5 text-[11px] font-bold uppercase ${STATUS_BADGE[path.status]}`}
                            >
                              {path.status}
                            </span>
                            {path.youthSafe && (
                              <span className="inline-flex items-center gap-1 rounded-full bg-sky-50 px-2.5 py-0.5 text-[11px] font-bold text-sky-800">
                                <ShieldCheck className="h-3 w-3" />
                                Youth Safe
                              </span>
                            )}
                          </div>
                          <p className="mt-1 text-xs text-slate-500">
                            <code>{path.slug}</code> · {formatLabel(path.track)} ·{' '}
                            {formatLabel(path.difficulty)} · {path.estimatedHours}h ·{' '}
                            <strong>{moduleCount}</strong> active module{moduleCount === 1 ? '' : 's'}
                          </p>
                          {path.summary && <p className="mt-2 text-sm text-slate-700">{path.summary}</p>}
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              if (isEditing) {
                                setEditingPathId(null);
                              } else {
                                setEditingPathId(path.id);
                                setEditPathTitle(path.title);
                                setEditPathSummary(path.summary);
                                setEditPathHours(path.estimatedHours);
                              }
                            }}
                            className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-50"
                          >
                            {isEditing ? 'Cancel Edit' : 'Edit'}
                          </button>

                          <button
                            type="button"
                            onClick={() => {
                              if (isAddingModule) {
                                setModuleTargetPathId(null);
                              } else {
                                setModuleTargetPathId(path.id);
                                setModPosition(moduleCount + 1);
                              }
                            }}
                            className="rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-xs font-bold text-indigo-800 hover:bg-indigo-100"
                          >
                            {isAddingModule ? 'Close Module Form' : '+ Add Module'}
                          </button>

                          {path.status !== 'published' && (
                            <button
                              type="button"
                              disabled={savingPathAction}
                              onClick={() => void handleTransitionPathStatus(path.id, 'published')}
                              className="rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-bold text-white hover:bg-emerald-600 disabled:opacity-60"
                            >
                              Publish
                            </button>
                          )}
                          {path.status !== 'draft' && (
                            <button
                              type="button"
                              disabled={savingPathAction}
                              onClick={() => void handleTransitionPathStatus(path.id, 'draft')}
                              className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-1.5 text-xs font-bold text-amber-900 hover:bg-amber-100 disabled:opacity-60"
                            >
                              Set Draft
                            </button>
                          )}
                          {path.status !== 'archived' && (
                            <button
                              type="button"
                              disabled={savingPathAction}
                              onClick={() => void handleTransitionPathStatus(path.id, 'archived')}
                              className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-bold text-slate-600 hover:bg-slate-100 disabled:opacity-60"
                            >
                              Archive
                            </button>
                          )}
                        </div>
                      </div>

                      {isEditing && (
                        <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-3">
                          <div className="grid gap-3 sm:grid-cols-3">
                            <label className="block text-xs font-bold text-slate-700 sm:col-span-2">
                              Title
                              <input
                                type="text"
                                value={editPathTitle}
                                onChange={(e) => setEditPathTitle(e.target.value)}
                                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-normal"
                              />
                            </label>
                            <label className="block text-xs font-bold text-slate-700">
                              Estimated Hours
                              <input
                                type="number"
                                min={1}
                                max={2000}
                                value={editPathHours}
                                onChange={(e) => setEditPathHours(Number(e.target.value))}
                                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-normal"
                              />
                            </label>
                          </div>
                          <label className="block text-xs font-bold text-slate-700">
                            Summary
                            <textarea
                              rows={2}
                              value={editPathSummary}
                              onChange={(e) => setEditPathSummary(e.target.value)}
                              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-normal"
                            />
                          </label>
                          <button
                            type="button"
                            disabled={savingPathAction}
                            onClick={() => void handleSavePathEdit(path.id)}
                            className="rounded-lg bg-indigo-700 px-4 py-1.5 text-xs font-bold text-white hover:bg-indigo-600 disabled:opacity-60"
                          >
                            Save Changes
                          </button>
                        </div>
                      )}

                      {isAddingModule && (
                        <form
                          onSubmit={(e) => void handleAddModule(e, path.id)}
                          className="mt-4 rounded-xl border border-indigo-200 bg-indigo-50/40 p-4 space-y-3"
                        >
                          <h4 className="text-xs font-black uppercase tracking-wide text-indigo-900">
                            Add Module to {path.title}
                          </h4>
                          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                            <label className="block text-xs font-bold text-slate-700">
                              Position
                              <input
                                type="number"
                                required
                                min={1}
                                max={500}
                                value={modPosition}
                                onChange={(e) => setModPosition(Number(e.target.value))}
                                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-normal"
                              />
                            </label>
                            <label className="block text-xs font-bold text-slate-700 sm:col-span-2">
                              Module Title
                              <input
                                type="text"
                                required
                                minLength={2}
                                maxLength={160}
                                placeholder="Variables, Loops, and Functions"
                                value={modTitle}
                                onChange={(e) => setModTitle(e.target.value)}
                                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-normal"
                              />
                            </label>
                            <label className="block text-xs font-bold text-slate-700">
                              Type
                              <select
                                value={modType}
                                onChange={(e) => setModType(e.target.value as ModuleType)}
                                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-normal"
                              >
                                {MODULE_TYPES.map((type) => (
                                  <option key={type} value={type}>
                                    {formatLabel(type)}
                                  </option>
                                ))}
                              </select>
                            </label>
                            <label className="block text-xs font-bold text-slate-700">
                              Est. Minutes
                              <input
                                type="number"
                                min={1}
                                max={600}
                                value={modMinutes}
                                onChange={(e) => setModMinutes(Number(e.target.value))}
                                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-normal"
                              />
                            </label>
                            <label className="block text-xs font-bold text-slate-700 sm:col-span-2">
                              Linked Skill (optional)
                              <select
                                value={modSkillId}
                                onChange={(e) => setModSkillId(e.target.value)}
                                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-normal"
                              >
                                <option value="">None</option>
                                {skills.map((skill) => (
                                  <option key={skill.id} value={skill.id}>
                                    {skill.name} ({formatLabel(skill.category)})
                                  </option>
                                ))}
                              </select>
                            </label>
                            <label className="flex items-center gap-2 self-end pb-1.5 text-xs font-bold text-slate-700">
                              <input
                                type="checkbox"
                                checked={modRequired}
                                onChange={(e) => setModRequired(e.target.checked)}
                                className="h-4 w-4 rounded border-slate-300"
                              />
                              Required
                            </label>
                          </div>
                          <label className="block text-xs font-bold text-slate-700">
                            Summary
                            <textarea
                              rows={2}
                              value={modSummary}
                              onChange={(e) => setModSummary(e.target.value)}
                              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-normal"
                            />
                          </label>
                          <button
                            type="submit"
                            disabled={savingPathAction}
                            className="rounded-lg bg-indigo-700 px-4 py-1.5 text-xs font-bold text-white hover:bg-indigo-600 disabled:opacity-60"
                          >
                            Add Module
                          </button>
                        </form>
                      )}

                      {sessionModules.length > 0 && (
                        <div className="mt-4 border-t border-slate-100 pt-3">
                          <p className="text-xs font-bold text-slate-500">Modules added in this session:</p>
                          <ul className="mt-2 space-y-1.5">
                            {sessionModules.map((mod) => (
                              <li
                                key={mod.id}
                                className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs"
                              >
                                <span>
                                  <strong>#{mod.position}</strong> {mod.title} ({formatLabel(mod.moduleType)},{' '}
                                  {mod.estimatedMinutes} min)
                                </span>
                                <button
                                  type="button"
                                  disabled={savingPathAction}
                                  onClick={() => void handleSoftRemoveModule(path.id, mod.id)}
                                  className="inline-flex items-center gap-1 rounded border border-rose-200 bg-white px-2 py-1 text-[11px] font-bold text-rose-700 hover:bg-rose-50"
                                >
                                  <Trash2 className="h-3 w-3" />
                                  Soft Remove
                                </button>
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}
                    </article>
                  );
                })
              )}
            </div>
          </section>
        )}

        {/* TAB 2: CODING CHALLENGES & TEST CASES */}
        {activeTab === 'challenges' && (
          <section
            id="bt-author-panel-challenges"
            role="tabpanel"
            aria-labelledby="bt-author-tab-challenges"
            className="space-y-6"
          >
            <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-950">
              <strong>Execution Sandbox Status:</strong> Learner code submissions are persisted and queued with{' '}
              <code>pending_sandbox_provisioning</code> until the dedicated isolated sandbox host is provisioned.
              Hidden test cases (<code>isSample = false</code>) are stored server-side and never exposed to learners.
            </div>

            <form
              onSubmit={(e) => void handleCreateChallenge(e)}
              className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs"
            >
              <h2 className="flex items-center gap-2 text-base font-black text-slate-900">
                <Plus className="h-4 w-4 text-indigo-700" />
                Create Draft Coding Challenge
              </h2>

              <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                <label className="block text-xs font-bold text-slate-700">
                  Slug (lowercase, hyphens)
                  <input
                    type="text"
                    required
                    minLength={3}
                    maxLength={80}
                    placeholder="two-sum-basics"
                    value={chSlug}
                    onChange={(e) => setChSlug(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal"
                  />
                </label>

                <label className="block text-xs font-bold text-slate-700">
                  Title
                  <input
                    type="text"
                    required
                    minLength={3}
                    maxLength={160}
                    placeholder="Two Sum Basics"
                    value={chTitle}
                    onChange={(e) => setChTitle(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal"
                  />
                </label>

                <label className="block text-xs font-bold text-slate-700">
                  Difficulty
                  <select
                    value={chDifficulty}
                    onChange={(e) => setChDifficulty(e.target.value as SkillLevel)}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal"
                  >
                    {SKILL_LEVELS.map((lvl) => (
                      <option key={lvl} value={lvl}>
                        {formatLabel(lvl)}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block text-xs font-bold text-slate-700">
                  Time Limit (ms)
                  <input
                    type="number"
                    min={100}
                    max={30000}
                    value={chTimeLimitMs}
                    onChange={(e) => setChTimeLimitMs(Number(e.target.value))}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal"
                  />
                </label>

                <label className="block text-xs font-bold text-slate-700">
                  Memory Limit (MB)
                  <input
                    type="number"
                    min={32}
                    max={2048}
                    value={chMemoryLimitMb}
                    onChange={(e) => setChMemoryLimitMb(Number(e.target.value))}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal"
                  />
                </label>

                <label className="block text-xs font-bold text-slate-700">
                  Linked Skill (optional)
                  <select
                    value={chSkillId}
                    onChange={(e) => setChSkillId(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal"
                  >
                    <option value="">None</option>
                    {skills.map((skill) => (
                      <option key={skill.id} value={skill.id}>
                        {skill.name}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <fieldset className="mt-4">
                <legend className="text-xs font-bold text-slate-700">Allowed Languages</legend>
                <div className="mt-2 flex flex-wrap gap-3">
                  {CODING_LANGUAGES.map((lang) => (
                    <label key={lang} className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700">
                      <input
                        type="checkbox"
                        checked={chLanguages.includes(lang)}
                        onChange={() => toggleChallengeLanguage(lang)}
                        className="h-4 w-4 rounded border-slate-300"
                      />
                      {lang}
                    </label>
                  ))}
                </div>
              </fieldset>

              <label className="mt-4 block text-xs font-bold text-slate-700">
                Problem Statement (min 10 characters)
                <textarea
                  required
                  minLength={10}
                  maxLength={12000}
                  rows={4}
                  value={chStatement}
                  onChange={(e) => setChStatement(e.target.value)}
                  placeholder="Write the full problem statement, input/output format, and constraints."
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal"
                />
              </label>

              <label className="mt-3 flex items-center gap-2 text-xs font-bold text-slate-700">
                <input
                  type="checkbox"
                  checked={chYouthSafe}
                  onChange={(e) => setChYouthSafe(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300"
                />
                Youth-safe coding challenge (open to learners under 18)
              </label>

              <div className="mt-4">
                <button
                  type="submit"
                  disabled={creatingChallenge}
                  className="rounded-lg bg-indigo-700 px-4 py-2 text-xs font-bold text-white hover:bg-indigo-600 disabled:opacity-60"
                >
                  {creatingChallenge ? 'Creating Draft…' : 'Create Draft Challenge'}
                </button>
              </div>
            </form>

            <div className="space-y-4">
              {challenges.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-600">
                  No coding challenges authored in this scope yet. Create your first draft challenge above.
                </div>
              ) : (
                challenges.map((challenge) => {
                  const isEditing = editingChallengeId === challenge.id;
                  const isAddingTc = tcTargetChallengeId === challenge.id;
                  const sessionTcs = sessionTestCasesByChallenge[challenge.id] ?? [];

                  return (
                    <article
                      key={challenge.id}
                      className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <h3 className="text-base font-black text-slate-900">{challenge.title}</h3>
                            <span
                              className={`rounded-full border px-2.5 py-0.5 text-[11px] font-bold uppercase ${STATUS_BADGE[challenge.status]}`}
                            >
                              {challenge.status}
                            </span>
                          </div>
                          <p className="mt-1 text-xs text-slate-500">
                            <code>{challenge.slug}</code> · {formatLabel(challenge.difficulty)} ·{' '}
                            {challenge.allowedLanguages.join(', ')} · {challenge.timeLimitMs}ms /{' '}
                            {challenge.memoryLimitMb}MB · {challenge.sampleCaseCount ?? 0} sample case
                            {(challenge.sampleCaseCount ?? 0) === 1 ? '' : 's'}
                          </p>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              if (isEditing) {
                                setEditingChallengeId(null);
                              } else {
                                setEditingChallengeId(challenge.id);
                                setEditChTitle(challenge.title);
                                setEditChStatement(challenge.statement);
                              }
                            }}
                            className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-50"
                          >
                            {isEditing ? 'Cancel Edit' : 'Edit'}
                          </button>

                          <button
                            type="button"
                            onClick={() => {
                              if (isAddingTc) {
                                setTcTargetChallengeId(null);
                              } else {
                                setTcTargetChallengeId(challenge.id);
                                setTcPosition((challenge.sampleCaseCount ?? 0) + sessionTcs.length + 1);
                              }
                            }}
                            className="rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-xs font-bold text-indigo-800 hover:bg-indigo-100"
                          >
                            {isAddingTc ? 'Close Test Case Form' : '+ Add Test Case'}
                          </button>

                          {challenge.status !== 'published' && (
                            <button
                              type="button"
                              disabled={savingChallengeAction}
                              onClick={() => void handleTransitionChallengeStatus(challenge.id, 'published')}
                              className="rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-bold text-white hover:bg-emerald-600 disabled:opacity-60"
                            >
                              Publish
                            </button>
                          )}
                          {challenge.status !== 'draft' && (
                            <button
                              type="button"
                              disabled={savingChallengeAction}
                              onClick={() => void handleTransitionChallengeStatus(challenge.id, 'draft')}
                              className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-1.5 text-xs font-bold text-amber-900 hover:bg-amber-100 disabled:opacity-60"
                            >
                              Set Draft
                            </button>
                          )}
                          {challenge.status !== 'archived' && (
                            <button
                              type="button"
                              disabled={savingChallengeAction}
                              onClick={() => void handleTransitionChallengeStatus(challenge.id, 'archived')}
                              className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-bold text-slate-600 hover:bg-slate-100 disabled:opacity-60"
                            >
                              Archive
                            </button>
                          )}
                        </div>
                      </div>

                      {isEditing && (
                        <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-3">
                          <label className="block text-xs font-bold text-slate-700">
                            Title
                            <input
                              type="text"
                              value={editChTitle}
                              onChange={(e) => setEditChTitle(e.target.value)}
                              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-normal"
                            />
                          </label>
                          <label className="block text-xs font-bold text-slate-700">
                            Statement
                            <textarea
                              rows={3}
                              value={editChStatement}
                              onChange={(e) => setEditChStatement(e.target.value)}
                              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-normal"
                            />
                          </label>
                          <button
                            type="button"
                            disabled={savingChallengeAction}
                            onClick={() => void handleSaveChallengeEdit(challenge.id)}
                            className="rounded-lg bg-indigo-700 px-4 py-1.5 text-xs font-bold text-white hover:bg-indigo-600 disabled:opacity-60"
                          >
                            Save Changes
                          </button>
                        </div>
                      )}

                      {isAddingTc && (
                        <form
                          onSubmit={(e) => void handleAddTestCase(e, challenge.id)}
                          className="mt-4 rounded-xl border border-indigo-200 bg-indigo-50/40 p-4 space-y-3"
                        >
                          <h4 className="text-xs font-black uppercase tracking-wide text-indigo-900">
                            Add Test Case to {challenge.title}
                          </h4>
                          <div className="grid gap-3 sm:grid-cols-3">
                            <label className="block text-xs font-bold text-slate-700">
                              Position
                              <input
                                type="number"
                                required
                                min={1}
                                max={500}
                                value={tcPosition}
                                onChange={(e) => setTcPosition(Number(e.target.value))}
                                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-normal"
                              />
                            </label>
                            <label className="block text-xs font-bold text-slate-700">
                              Weight
                              <input
                                type="number"
                                min={1}
                                max={100}
                                value={tcWeight}
                                onChange={(e) => setTcWeight(Number(e.target.value))}
                                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-normal"
                              />
                            </label>
                            <label className="flex items-center gap-2 self-end pb-1.5 text-xs font-bold text-slate-700">
                              <input
                                type="checkbox"
                                checked={tcIsSample}
                                onChange={(e) => setTcIsSample(e.target.checked)}
                                className="h-4 w-4 rounded border-slate-300"
                              />
                              Visible sample case (unchecked = hidden)
                            </label>
                          </div>
                          <div className="grid gap-3 sm:grid-cols-2">
                            <label className="block text-xs font-bold text-slate-700">
                              Standard Input
                              <textarea
                                rows={2}
                                value={tcInputText}
                                onChange={(e) => setTcInputText(e.target.value)}
                                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-mono text-xs font-normal"
                              />
                            </label>
                            <label className="block text-xs font-bold text-slate-700">
                              Expected Output
                              <textarea
                                rows={2}
                                value={tcExpectedOutput}
                                onChange={(e) => setTcExpectedOutput(e.target.value)}
                                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-mono text-xs font-normal"
                              />
                            </label>
                          </div>
                          <button
                            type="submit"
                            disabled={savingChallengeAction}
                            className="rounded-lg bg-indigo-700 px-4 py-1.5 text-xs font-bold text-white hover:bg-indigo-600 disabled:opacity-60"
                          >
                            Save Test Case
                          </button>
                        </form>
                      )}

                      {sessionTcs.length > 0 && (
                        <div className="mt-4 border-t border-slate-100 pt-3">
                          <p className="text-xs font-bold text-slate-500">Test cases added in this session:</p>
                          <ul className="mt-2 space-y-1">
                            {sessionTcs.map((tc) => (
                              <li
                                key={tc.id}
                                className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs"
                              >
                                <strong>#{tc.position}</strong> · {tc.isSample ? 'Sample (visible)' : 'Hidden'} ·
                                weight {tc.weight}
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}
                    </article>
                  );
                })
              )}
            </div>
          </section>
        )}

        {/* TAB 3: SKILL CATALOG */}
        {activeTab === 'skills' && (
          <section
            id="bt-author-panel-skills"
            role="tabpanel"
            aria-labelledby="bt-author-tab-skills"
            className="space-y-6"
          >
            {isInstitution ? (
              <div className="rounded-xl border border-slate-200 bg-white px-4 py-3 text-xs text-slate-700">
                Global skills are curated by Platform Super Admin. Select any active skill below when tagging
                your institution&apos;s learning modules or coding challenges.
              </div>
            ) : (
              <form
                onSubmit={(e) => void handleCreateSkill(e)}
                className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs"
              >
                <h2 className="flex items-center gap-2 text-base font-black text-slate-900">
                  <Plus className="h-4 w-4 text-indigo-700" />
                  Add Global Skill
                </h2>
                <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                  <label className="block text-xs font-bold text-slate-700">
                    Slug
                    <input
                      type="text"
                      required
                      minLength={3}
                      maxLength={80}
                      placeholder="python-basics"
                      value={skillSlug}
                      onChange={(e) => setSkillSlug(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal"
                    />
                  </label>
                  <label className="block text-xs font-bold text-slate-700">
                    Name
                    <input
                      type="text"
                      required
                      minLength={2}
                      maxLength={120}
                      placeholder="Python Basics"
                      value={skillName}
                      onChange={(e) => setSkillName(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal"
                    />
                  </label>
                  <label className="block text-xs font-bold text-slate-700">
                    Category
                    <select
                      value={skillCategory}
                      onChange={(e) => setSkillCategory(e.target.value as SkillCategory)}
                      className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal"
                    >
                      {SKILL_CATEGORIES.map((cat) => (
                        <option key={cat} value={cat}>
                          {formatLabel(cat)}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="block text-xs font-bold text-slate-700">
                    Level
                    <select
                      value={skillLevel}
                      onChange={(e) => setSkillLevel(e.target.value as SkillLevel)}
                      className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal"
                    >
                      {SKILL_LEVELS.map((lvl) => (
                        <option key={lvl} value={lvl}>
                          {formatLabel(lvl)}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
                <label className="mt-4 block text-xs font-bold text-slate-700">
                  Description
                  <textarea
                    rows={2}
                    maxLength={1000}
                    value={skillDescription}
                    onChange={(e) => setSkillDescription(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal"
                  />
                </label>
                <div className="mt-4">
                  <button
                    type="submit"
                    disabled={creatingSkill}
                    className="rounded-lg bg-indigo-700 px-4 py-2 text-xs font-bold text-white hover:bg-indigo-600 disabled:opacity-60"
                  >
                    {creatingSkill ? 'Saving Skill…' : 'Create Global Skill'}
                  </button>
                </div>
              </form>
            )}

            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {skills.length === 0 ? (
                <div className="col-span-full rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-600">
                  No active skills in the catalog yet.
                </div>
              ) : (
                skills.map((skill) => (
                  <div
                    key={skill.id}
                    className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-sm font-black text-slate-900">{skill.name}</h3>
                      <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-bold text-slate-700">
                        {formatLabel(skill.level)}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-slate-500">
                      <code>{skill.slug}</code> · {formatLabel(skill.category)}
                    </p>
                    {skill.description && (
                      <p className="mt-2 text-xs leading-5 text-slate-600">{skill.description}</p>
                    )}
                  </div>
                ))
              )}
            </div>
          </section>
        )}

        {/* TAB 4: CBT / MCQ SKILL ASSESSMENT BRIDGE */}
        {activeTab === 'assessments' && (
          <section
            id="bt-author-panel-assessments"
            role="tabpanel"
            aria-labelledby="bt-author-tab-assessments"
          >
            <SkillAssessmentsAdminPanel
              mode={mode}
              skills={skills}
              paths={paths}
              onCountChange={setAssessmentsCount}
            />
          </section>
        )}

        {/* TAB 5: ADULT-ONLY (18+) JOB & PLACEMENT BOARD */}
        {activeTab === 'jobs' && (
          <section
            id="bt-author-panel-jobs"
            role="tabpanel"
            aria-labelledby="bt-author-tab-jobs"
          >
            <JobPostingsAdminPanel mode={mode} onCountChange={setJobPostingsCount} />
          </section>
        )}

        {/* TAB 6: READINESS ANALYTICS (ZERO-PII) */}
        {activeTab === 'analytics' && (
          <section
            id="bt-author-panel-analytics"
            role="tabpanel"
            aria-labelledby="bt-author-tab-analytics"
          >
            <ReadinessAnalyticsAdminPanel mode={mode} />
          </section>
        )}

        {/* TAB 7: SUPER ADMIN NOTIFICATION BROADCAST DRAFTS */}
        {!isInstitution && activeTab === 'broadcasts' && (
          <section
            id="bt-author-panel-broadcasts"
            role="tabpanel"
            aria-labelledby="bt-author-tab-broadcasts"
          >
            <BroadcastDraftsAdminPanel onCountChange={setBroadcastsCount} />
          </section>
        )}

        {/* TAB 8: INSTITUTION PLACEMENT-CELL DRIVES & SLOTS */}
        {isInstitution && activeTab === 'drives' && (
          <section
            id="bt-author-panel-drives"
            role="tabpanel"
            aria-labelledby="bt-author-tab-drives"
          >
            <InstitutionDrivesPanel />
          </section>
        )}
      </main>
    </div>
  );
}
