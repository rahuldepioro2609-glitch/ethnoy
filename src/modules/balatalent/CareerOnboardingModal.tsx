import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Briefcase,
  Check,
  CheckCircle2,
  Download,
  Eye,
  FileText,
  GraduationCap,
  Link2,
  Loader2,
  Plus,
  ShieldCheck,
  Sparkles,
  Trash2,
  Upload,
  User,
  X,
} from 'lucide-react';
import {
  CANDIDATE_CATEGORIES,
  CANDIDATE_SKILL_CATEGORIES,
  EXPERIENCE_LEVELS,
  OPPORTUNITY_TYPE_OPTIONS,
  SKILL_PROFICIENCIES,
  WORK_MODES,
  WORK_SCHEDULE_OPTIONS,
  activateResumeFile,
  archiveCandidateSkill,
  archiveResumeFile,
  decideCareerRoleRecommendation,
  extractResumeFileWithAi,
  fetchBalaTalentConsents,
  fetchCandidateOnboarding,
  fetchCandidateSkills,
  fetchCareerRoleRecommendations,
  fetchLinkedInImportStatus,
  fetchResumeFiles,
  formatBalaTalentError,
  generateCareerRoleRecommendations,
  getResumeFileContentUrl,
  importLinkedInProfile,
  recordBalaTalentConsent,
  saveCandidateOnboarding,
  saveCandidateSkills,
  updateBalaTalentProfile,
  uploadResumeFile,
  type AgeBand,
  type BalaTalentCapabilities,
  type BalaTalentProfile,
  type CandidateCategory,
  type CandidateOnboardingRecord,
  type CandidateSkillCategory,
  type CandidateSkillRecord,
  type CareerRoleRecommendation,
  type ExperienceLevel,
  type LinkedInImportStatus,
  type OpportunityTypeOption,
  type ResumeFileRecord,
  type SkillProficiency,
  type WorkMode,
  type WorkScheduleOption,
} from './api';

export interface CareerOnboardingModalProps {
  open: boolean;
  defaultName: string;
  initialAgeBand: AgeBand;
  onClose: () => void;
  onCompleted: (profile: BalaTalentProfile, capabilities: BalaTalentCapabilities) => void;
  onOnboardingUpdated?: (onboarding: CandidateOnboardingRecord) => void;
}

const STEPS = [
  { step: 1, label: 'Profile', shortLabel: '1. Profile' },
  { step: 2, label: 'Preferences', shortLabel: '2. Preferences' },
  { step: 3, label: 'Resume', shortLabel: '3. Resume' },
  { step: 4, label: 'Skills', shortLabel: '4. Skills' },
  { step: 5, label: 'AI Roles', shortLabel: '5. AI Roles' },
  { step: 6, label: 'Review', shortLabel: '6. Review' },
] as const;

const CATEGORY_LABELS: Record<CandidateCategory, string> = {
  school_student: 'School Student',
  college_student: 'College Student',
  fresher: 'Fresher',
  experienced_professional: 'Experienced Professional',
  career_switcher: 'Career Switcher',
  returning_professional: 'Returning Professional',
};

const EXPERIENCE_LABELS: Record<ExperienceLevel, string> = {
  student: 'Student',
  entry: 'Entry / Fresher',
  junior: 'Junior (1–2 yrs)',
  mid: 'Mid-Level (3–5 yrs)',
  senior: 'Senior (6–9 yrs)',
  lead: 'Lead / Principal (10+ yrs)',
};

const OPPORTUNITY_LABELS: Record<OpportunityTypeOption, string> = {
  full_time_jobs: 'Full-Time Jobs',
  part_time_jobs: 'Part-Time Jobs',
  internships: 'Internships',
  paid_internships: 'Paid Internships',
  unpaid_internships: 'Unpaid Internships',
  remote_jobs: 'Remote Jobs',
  work_from_home_jobs: 'Work-From-Home Jobs',
  apprenticeships: 'Apprenticeships',
  campus_placements: 'Campus Placements',
  government_jobs: 'Government Jobs',
  freelance_opportunities: 'Freelance Opportunities',
  walk_in_interviews: 'Walk-In Interviews',
};

const WORK_MODE_LABELS: Record<WorkMode, string> = {
  remote: 'Remote',
  hybrid: 'Hybrid',
  onsite: 'On-Site',
};

const WORK_SCHEDULE_LABELS: Record<WorkScheduleOption, string> = {
  full_time: 'Full-Time',
  flexible: 'Flexible',
  part_time: 'Part-Time',
};

const SKILL_CATEGORY_LABELS: Record<CandidateSkillCategory, string> = {
  programming_development: 'Programming & Development',
  artificial_intelligence: 'Artificial Intelligence',
  data_science: 'Data Science & Analytics',
  cybersecurity: 'Cybersecurity',
  cloud_computing: 'Cloud & DevOps',
  design_ui_ux: 'Design & UI/UX',
  digital_marketing: 'Digital Marketing',
  sales: 'Sales & Growth',
  human_resources: 'Human Resources',
  finance: 'Finance',
  accounting: 'Accounting',
  teaching: 'Teaching & EdTech',
  engineering: 'Engineering',
  operations: 'Operations',
  communication: 'Communication',
  management: 'Management & Strategy',
  other: 'Other',
};

const SKILL_SOURCE_LABELS: Record<CandidateSkillRecord['sourceKind'], string> = {
  assessment_verified: 'Verified',
  candidate_confirmed: 'Confirmed',
  explicit: 'Added',
  ai_inferred: 'AI Inferred — Review',
};

function parseCommaList(raw: string, maxItems = 15): string[] {
  return Array.from(
    new Set(
      raw
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
    ),
  ).slice(0, maxItems);
}

function parseOptionalInt(raw: string): number | null {
  const cleaned = raw.trim();
  if (!cleaned) return null;
  const parsed = Number.parseInt(cleaned, 10);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : null;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function CareerOnboardingModal({
  open,
  defaultName,
  initialAgeBand,
  onClose,
  onCompleted,
  onOnboardingUpdated,
}: CareerOnboardingModalProps) {
  const [step, setStep] = useState<number>(1);
  const [initializing, setInitializing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Step 1: Candidate Info + Age Band
  const [fullName, setFullName] = useState(defaultName);
  const [currentCity, setCurrentCity] = useState('');
  const [candidateCategory, setCandidateCategory] = useState<CandidateCategory>('college_student');
  const [ageBand, setAgeBand] = useState<AgeBand>(
    initialAgeBand === 'adult_18_plus' || initialAgeBand === 'minor_under_18'
      ? initialAgeBand
      : 'adult_18_plus',
  );
  const [educationLevel, setEducationLevel] = useState('');
  const [degreeOrQualification, setDegreeOrQualification] = useState('');
  const [collegeOrUniversity, setCollegeOrUniversity] = useState('');
  const [specialization, setSpecialization] = useState('');
  const [graduationYear, setGraduationYear] = useState('');
  const [employmentStatus, setEmploymentStatus] = useState('');
  const [experienceLevel, setExperienceLevel] = useState<ExperienceLevel>('student');
  const [preferredCareerDomain, setPreferredCareerDomain] = useState('');
  const [languagesText, setLanguagesText] = useState('English');
  const [careerObjectives, setCareerObjectives] = useState('');

  // LinkedIn 1-Click Import
  const [linkedInStatus, setLinkedInStatus] = useState<LinkedInImportStatus | null>(null);
  const [linkedInInput, setLinkedInInput] = useState('');
  const [linkedInOverwrite, setLinkedInOverwrite] = useState(false);
  const [importingLinkedIn, setImportingLinkedIn] = useState(false);

  // Step 2: Opportunity Preferences
  const [opportunityTypes, setOpportunityTypes] = useState<OpportunityTypeOption[]>([
    'internships',
    'full_time_jobs',
  ]);
  const [workModes, setWorkModes] = useState<WorkMode[]>(['remote', 'hybrid']);
  const [workSchedule, setWorkSchedule] = useState<WorkScheduleOption>('full_time');
  const [industriesText, setIndustriesText] = useState('');
  const [jobRolesText, setJobRolesText] = useState('');
  const [locationsText, setLocationsText] = useState('');
  const [salaryCurrency, setSalaryCurrency] = useState('INR');
  const [salaryMin, setSalaryMin] = useState('');
  const [salaryMax, setSalaryMax] = useState('');
  const [stipendMin, setStipendMin] = useState('');
  const [stipendMax, setStipendMax] = useState('');
  const [availability, setAvailability] = useState('');
  const [internshipDuration, setInternshipDuration] = useState('');
  const [willingToRelocate, setWillingToRelocate] = useState(false);

  // Step 3: Private Resume Vault & Consent-Gated AI Analysis
  const [resumeFiles, setResumeFiles] = useState<ResumeFileRecord[]>([]);
  const [uploadingResume, setUploadingResume] = useState(false);
  const [dragActive, setDragActive] = useState(false);
  const [aiConsentGranted, setAiConsentGranted] = useState(false);
  const [aiConsentChecked, setAiConsentChecked] = useState(false);
  const [savingConsent, setSavingConsent] = useState(false);
  const [extractingFileId, setExtractingFileId] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Step 4: Skill Profile Review
  const [skills, setSkills] = useState<CandidateSkillRecord[]>([]);
  const [newSkillName, setNewSkillName] = useState('');
  const [newSkillCategory, setNewSkillCategory] = useState<CandidateSkillCategory>('programming_development');
  const [newSkillProficiency, setNewSkillProficiency] = useState<SkillProficiency>('intermediate');
  const [newSkillYears, setNewSkillYears] = useState('0');
  const [savingSkill, setSavingSkill] = useState(false);

  // Step 5: AI Career Role Recommendations
  const [roles, setRoles] = useState<CareerRoleRecommendation[]>([]);
  const [generatingRoles, setGeneratingRoles] = useState(false);
  const [editingRoleId, setEditingRoleId] = useState<string | null>(null);
  const [customRoleTitle, setCustomRoleTitle] = useState('');
  const [decidingRoleId, setDecidingRoleId] = useState<string | null>(null);

  const hydrateOnboarding = useCallback(
    (rec: CandidateOnboardingRecord) => {
      setFullName(rec.fullName || defaultName || '');
      setCurrentCity(rec.currentCity || '');
      setCandidateCategory(rec.candidateCategory);
      setEducationLevel(rec.educationLevel || '');
      setDegreeOrQualification(rec.degreeOrQualification || '');
      setCollegeOrUniversity(rec.collegeOrUniversity || '');
      setSpecialization(rec.specialization || '');
      setGraduationYear(rec.graduationYear ? String(rec.graduationYear) : '');
      setEmploymentStatus(rec.employmentStatus || '');
      setExperienceLevel(rec.experienceLevel);
      setPreferredCareerDomain(rec.preferredCareerDomain || '');
      setLanguagesText(rec.languages.length > 0 ? rec.languages.join(', ') : 'English');
      setCareerObjectives(rec.careerObjectives || '');

      const validOpps = rec.opportunityTypes.filter((item): item is OpportunityTypeOption =>
        (OPPORTUNITY_TYPE_OPTIONS as readonly string[]).includes(item),
      );
      setOpportunityTypes(validOpps.length > 0 ? validOpps : ['internships', 'full_time_jobs']);

      const validModes = rec.workModes.filter((item): item is WorkMode =>
        (WORK_MODES as readonly string[]).includes(item),
      );
      setWorkModes(validModes.length > 0 ? validModes : ['remote', 'hybrid']);
      setWorkSchedule(rec.workSchedule);
      setIndustriesText(rec.preferredIndustries.join(', '));
      setJobRolesText(rec.preferredJobRoles.join(', '));
      setLocationsText(rec.preferredLocations.join(', '));
      setSalaryCurrency(rec.salaryCurrency || 'INR');
      setSalaryMin(rec.expectedSalaryMin !== null ? String(rec.expectedSalaryMin) : '');
      setSalaryMax(rec.expectedSalaryMax !== null ? String(rec.expectedSalaryMax) : '');
      setStipendMin(rec.expectedStipendMin !== null ? String(rec.expectedStipendMin) : '');
      setStipendMax(rec.expectedStipendMax !== null ? String(rec.expectedStipendMax) : '');
      setAvailability(rec.availability || '');
      setInternshipDuration(rec.preferredInternshipDuration || '');
      setWillingToRelocate(rec.willingToRelocate);
      setStep(rec.isCompleted ? 1 : Math.min(6, Math.max(1, rec.currentStep || 1)));
    },
    [defaultName],
  );

  const loadWizardData = useCallback(async () => {
    setInitializing(true);
    setError(null);
    try {
      const [onbRes, skillsRes, rolesRes, filesRes, consentsRes, liRes] = await Promise.all([
        fetchCandidateOnboarding(),
        fetchCandidateSkills(),
        fetchCareerRoleRecommendations(),
        fetchResumeFiles(),
        fetchBalaTalentConsents(),
        fetchLinkedInImportStatus().catch(() => ({
          status: { configured: false, hostConfigured: false, viaEgressProxy: false },
        })),
      ]);
      hydrateOnboarding(onbRes.onboarding);
      setSkills(skillsRes.skills);
      setRoles(rolesRes.recommendations);
      setResumeFiles(filesRes.files);
      setLinkedInStatus(liRes.status);

      const latestAiConsent = consentsRes.consents.find((c) => c.consentType === 'ai_processing');
      const granted = latestAiConsent?.decision === 'granted';
      setAiConsentGranted(granted);
      setAiConsentChecked(granted);
    } catch (err) {
      setError(formatBalaTalentError(err));
    } finally {
      setInitializing(false);
    }
  }, [hydrateOnboarding]);

  useEffect(() => {
    if (open) {
      setAgeBand(
        initialAgeBand === 'adult_18_plus' || initialAgeBand === 'minor_under_18'
          ? initialAgeBand
          : 'adult_18_plus',
      );
      setNotice(null);
      setError(null);
      void loadWizardData();
    }
  }, [open, initialAgeBand, loadWizardData]);

  if (!open) return null;

  const isYouthSafeMode = ageBand !== 'adult_18_plus' || candidateCategory === 'school_student';
  const activeResume = resumeFiles.find((f) => f.isActive) ?? resumeFiles[0] ?? null;
  const aiInferredSkills = skills.filter((s) => s.sourceKind === 'ai_inferred');
  const approvedRoles = roles.filter(
    (r) => r.candidateDecision === 'approved' || r.candidateDecision === 'modified',
  );

  const buildOnboardingPayload = (targetStep: number, markCompleted = false) => ({
    fullName: fullName.trim() || defaultName || 'Learner',
    currentCity: currentCity.trim(),
    candidateCategory,
    educationLevel: educationLevel.trim(),
    degreeOrQualification: degreeOrQualification.trim(),
    collegeOrUniversity: collegeOrUniversity.trim(),
    specialization: specialization.trim(),
    graduationYear: parseOptionalInt(graduationYear),
    employmentStatus: employmentStatus.trim(),
    experienceLevel,
    preferredCareerDomain: preferredCareerDomain.trim(),
    languages: parseCommaList(languagesText, 15),
    careerObjectives: careerObjectives.trim(),
    opportunityTypes,
    preferredIndustries: parseCommaList(industriesText, 15),
    preferredJobRoles: parseCommaList(jobRolesText, 15),
    preferredLocations: parseCommaList(locationsText, 15),
    workModes,
    expectedSalaryMin: parseOptionalInt(salaryMin),
    expectedSalaryMax: parseOptionalInt(salaryMax),
    expectedStipendMin: parseOptionalInt(stipendMin),
    expectedStipendMax: parseOptionalInt(stipendMax),
    salaryCurrency: (salaryCurrency.trim() || 'INR').toUpperCase().slice(0, 8),
    availability: availability.trim(),
    preferredInternshipDuration: internshipDuration.trim(),
    willingToRelocate,
    workSchedule,
    currentStep: targetStep,
    ...(markCompleted ? { markCompleted: true } : {}),
  });

  const persistProgress = async (nextStep: number, closeAfter = false) => {
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      const { onboarding } = await saveCandidateOnboarding(buildOnboardingPayload(nextStep, false));
      onOnboardingUpdated?.(onboarding);
      if (closeAfter) {
        onClose();
      } else {
        setStep(nextStep);
      }
    } catch (err) {
      setError(formatBalaTalentError(err));
    } finally {
      setSaving(false);
    }
  };

  const handleLinkedInImport = async () => {
    const trimmed = linkedInInput.trim();
    if (!trimmed) {
      setError('Enter your LinkedIn username or profile URL first.');
      return;
    }
    setImportingLinkedIn(true);
    setError(null);
    setNotice(null);
    try {
      const result = await importLinkedInProfile({
        profileUrlOrUsername: trimmed,
        overwriteExisting: linkedInOverwrite,
      });
      const [onbRes, skillsRes] = await Promise.all([
        fetchCandidateOnboarding(),
        fetchCandidateSkills(),
      ]);
      hydrateOnboarding(onbRes.onboarding);
      setStep(1);
      setSkills(skillsRes.skills);
      onOnboardingUpdated?.(onbRes.onboarding);
      setNotice(
        `Imported @${result.username}: ${result.educationsImported} education, ${result.positionsImported} experience, and ${result.skillsImported} skills (marked for review in Step 4).`,
      );
    } catch (err) {
      setError(formatBalaTalentError(err));
    } finally {
      setImportingLinkedIn(false);
    }
  };

  const toggleOpportunityType = (option: OpportunityTypeOption) => {
    setOpportunityTypes((prev) =>
      prev.includes(option) ? prev.filter((item) => item !== option) : [...prev, option],
    );
  };

  const toggleWorkMode = (mode: WorkMode) => {
    setWorkModes((prev) =>
      prev.includes(mode) ? prev.filter((item) => item !== mode) : [...prev, mode],
    );
  };

  const handleFileUpload = async (file: File | null) => {
    if (!file) return;
    setError(null);
    setNotice(null);

    if (file.size === 0) {
      setError('Selected file is empty. Choose a valid PDF or DOCX resume.');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setError('Resume exceeds the 5 MB file size limit. Please upload a smaller PDF or DOCX file.');
      return;
    }
    const lower = file.name.toLowerCase();
    if (!lower.endsWith('.pdf') && !lower.endsWith('.docx')) {
      setError('Only PDF (.pdf) and Word (.docx) resumes are supported.');
      return;
    }

    setUploadingResume(true);
    try {
      const { file: uploaded } = await uploadResumeFile(file);
      const { files } = await fetchResumeFiles();
      setResumeFiles(files);
      setNotice(`Uploaded ${uploaded.originalFilename} (v${uploaded.versionNumber}) to your private resume vault.`);
    } catch (err) {
      setError(formatBalaTalentError(err));
    } finally {
      setUploadingResume(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleActivateResume = async (fileId: string) => {
    setError(null);
    setNotice(null);
    try {
      await activateResumeFile(fileId);
      const { files } = await fetchResumeFiles();
      setResumeFiles(files);
      setNotice('Active resume version updated.');
    } catch (err) {
      setError(formatBalaTalentError(err));
    }
  };

  const handleArchiveResume = async (fileId: string) => {
    setError(null);
    setNotice(null);
    try {
      await archiveResumeFile(fileId);
      const { files } = await fetchResumeFiles();
      setResumeFiles(files);
      setNotice('Resume file removed from your private vault.');
    } catch (err) {
      setError(formatBalaTalentError(err));
    }
  };

  const handleGrantAiConsent = async () => {
    setSavingConsent(true);
    setError(null);
    setNotice(null);
    try {
      await recordBalaTalentConsent({
        consentType: 'ai_processing',
        decision: 'granted',
        policyVersion: '2026-12-v1',
      });
      setAiConsentGranted(true);
      setAiConsentChecked(true);
      setNotice('AI Processing Consent recorded in your immutable consent ledger.');
    } catch (err) {
      setError(formatBalaTalentError(err));
    } finally {
      setSavingConsent(false);
    }
  };

  const handleExtractResumeWithAi = async (fileId: string) => {
    setExtractingFileId(fileId);
    setError(null);
    setNotice(null);
    try {
      if (!aiConsentGranted) {
        if (!aiConsentChecked) {
          setError('Tick the AI Processing Consent box before analyzing your resume with AI.');
          return;
        }
        await recordBalaTalentConsent({
          consentType: 'ai_processing',
          decision: 'granted',
          policyVersion: '2026-12-v1',
        });
        setAiConsentGranted(true);
      }
      const res = await extractResumeFileWithAi(fileId);
      const [filesRes, skillsRes] = await Promise.all([
        fetchResumeFiles(),
        fetchCandidateSkills(),
      ]);
      setResumeFiles(filesRes.files);
      setSkills(skillsRes.skills);
      if (res.extracted.inferredCareerDomain && !preferredCareerDomain) {
        setPreferredCareerDomain(res.extracted.inferredCareerDomain);
      }
      setNotice(
        `AI analysis complete (${res.model}): added ${res.inferredSkillsAdded} inferred skill(s). Review and confirm them in Step 4.`,
      );
    } catch (err) {
      setError(formatBalaTalentError(err));
    } finally {
      setExtractingFileId(null);
    }
  };

  const handleAddSkill = async () => {
    const clean = newSkillName.trim();
    if (!clean) {
      setError('Enter a skill name before adding.');
      return;
    }
    setSavingSkill(true);
    setError(null);
    setNotice(null);
    try {
      const yrs = Number.parseFloat(newSkillYears);
      const { skills: updated } = await saveCandidateSkills([
        {
          skillName: clean,
          category: newSkillCategory,
          sourceKind: 'explicit',
          proficiency: newSkillProficiency,
          yearsExperience: Number.isFinite(yrs) && yrs >= 0 ? Math.min(60, yrs) : 0,
        },
      ]);
      setSkills(updated);
      setNewSkillName('');
      setNewSkillYears('0');
      setNotice(`Added "${clean}" to your skill profile.`);
    } catch (err) {
      setError(formatBalaTalentError(err));
    } finally {
      setSavingSkill(false);
    }
  };

  const handleConfirmSkill = async (skill: CandidateSkillRecord) => {
    setSavingSkill(true);
    setError(null);
    try {
      const { skills: updated } = await saveCandidateSkills([
        {
          skillName: skill.skillName,
          category: skill.category,
          sourceKind: 'candidate_confirmed',
          proficiency: skill.proficiency,
          yearsExperience: skill.yearsExperience,
        },
      ]);
      setSkills(updated);
    } catch (err) {
      setError(formatBalaTalentError(err));
    } finally {
      setSavingSkill(false);
    }
  };

  const handleConfirmAllInferred = async () => {
    if (aiInferredSkills.length === 0) return;
    setSavingSkill(true);
    setError(null);
    setNotice(null);
    try {
      const { skills: updated } = await saveCandidateSkills(
        aiInferredSkills.slice(0, 60).map((s) => ({
          skillName: s.skillName,
          category: s.category,
          sourceKind: 'candidate_confirmed' as const,
          proficiency: s.proficiency,
          yearsExperience: s.yearsExperience,
        })),
      );
      setSkills(updated);
      setNotice(`Confirmed ${aiInferredSkills.length} AI-inferred skill(s).`);
    } catch (err) {
      setError(formatBalaTalentError(err));
    } finally {
      setSavingSkill(false);
    }
  };

  const handleArchiveSkill = async (skillRowId: string) => {
    setSavingSkill(true);
    setError(null);
    try {
      await archiveCandidateSkill(skillRowId);
      setSkills((prev) => prev.filter((s) => s.id !== skillRowId));
    } catch (err) {
      setError(formatBalaTalentError(err));
    } finally {
      setSavingSkill(false);
    }
  };

  const handleGenerateRoles = async () => {
    setGeneratingRoles(true);
    setError(null);
    setNotice(null);
    try {
      // Save latest profile preferences before asking AI to generate roles.
      const { onboarding } = await saveCandidateOnboarding(buildOnboardingPayload(5, false));
      onOnboardingUpdated?.(onboarding);
      const res = await generateCareerRoleRecommendations();
      const { recommendations } = await fetchCareerRoleRecommendations();
      setRoles(recommendations);
      setNotice(`Generated ${res.recommendations.length} AI career role recommendation(s) using ${res.model}.`);
    } catch (err) {
      setError(formatBalaTalentError(err));
    } finally {
      setGeneratingRoles(false);
    }
  };

  const handleDecideRole = async (
    recommendationId: string,
    decision: 'approved' | 'rejected' | 'modified',
    titleOverride?: string,
  ) => {
    setDecidingRoleId(recommendationId);
    setError(null);
    try {
      const { recommendation } = await decideCareerRoleRecommendation(recommendationId, {
        decision,
        ...(decision === 'modified' && titleOverride ? { customTitle: titleOverride.trim() } : {}),
      });
      setRoles((prev) => prev.map((r) => (r.id === recommendation.id ? recommendation : r)));
      if (decision === 'modified') {
        setEditingRoleId(null);
        setCustomRoleTitle('');
      }
    } catch (err) {
      setError(formatBalaTalentError(err));
    } finally {
      setDecidingRoleId(null);
    }
  };

  const handleCompleteOnboarding = async () => {
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      const { onboarding } = await saveCandidateOnboarding(buildOnboardingPayload(6, true));
      onOnboardingUpdated?.(onboarding);

      const effectiveAgeBand: AgeBand =
        candidateCategory === 'school_student' && ageBand === 'unknown'
          ? 'minor_under_18'
          : ageBand;

      const trimmedName = (fullName.trim() || defaultName || 'Learner').slice(0, 120);
      const domainLabel = preferredCareerDomain.trim() || CATEGORY_LABELS[candidateCategory];
      const headline = `${CATEGORY_LABELS[candidateCategory]} • ${domainLabel} (${EXPERIENCE_LABELS[experienceLevel]})`.slice(
        0,
        200,
      );
      const bio = [
        `Name: ${trimmedName}`,
        currentCity.trim() ? `City: ${currentCity.trim()}` : '',
        degreeOrQualification.trim() ? `Qualification: ${degreeOrQualification.trim()}` : '',
        careerObjectives.trim() ? `Objectives: ${careerObjectives.trim()}` : '',
      ]
        .filter(Boolean)
        .join(' | ')
        .slice(0, 2000);

      const profileRes = await updateBalaTalentProfile({
        ageBand: effectiveAgeBand,
        profileVisibility: 'private',
        recruitmentEnabled: false,
        headline,
        bio,
      });

      onCompleted(profileRes.profile, profileRes.capabilities);
    } catch (err) {
      setError(formatBalaTalentError(err));
    } finally {
      setSaving(false);
    }
  };

  const inputClass =
    'mt-1 w-full rounded-lg border border-neutral-300 bg-white px-3 py-2 text-xs text-black placeholder:text-neutral-400 focus:border-black focus:outline-none dark:border-neutral-700 dark:bg-black dark:text-white dark:placeholder:text-neutral-500 dark:focus:border-white';
  const labelClass = 'block text-xs font-bold text-black dark:text-neutral-200';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="bt-career-onboarding-title"
      className="fixed inset-0 z-50 grid place-items-center bg-black/75 p-3 backdrop-blur-xs sm:p-5"
    >
      <div className="relative flex max-h-[94vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-neutral-300 bg-white text-black shadow-2xl dark:border-neutral-800 dark:bg-[#0A0A0A] dark:text-white">
        {/* HEADER */}
        <div className="flex items-start justify-between gap-3 border-b border-neutral-200 px-5 py-4 dark:border-neutral-800 sm:px-6">
          <div className="flex items-center gap-3">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-black text-white dark:bg-white dark:text-black">
              <Sparkles className="h-5 w-5" />
            </span>
            <div>
              <p className="text-[10px] font-bold uppercase tracking-widest text-neutral-500 dark:text-neutral-400">
                BalaTalent.ai Career Intelligence
              </p>
              <h2
                id="bt-career-onboarding-title"
                className="text-base font-black text-black dark:text-white sm:text-lg"
              >
                Career Onboarding Wizard
              </h2>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close onboarding wizard"
            className="rounded-lg p-1.5 text-neutral-500 hover:bg-neutral-100 hover:text-black dark:text-neutral-400 dark:hover:bg-neutral-900 dark:hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* 6-STEP MONOCHROME PROGRESS BAR */}
        <div className="border-b border-neutral-200 bg-neutral-50 px-5 py-3 dark:border-neutral-800 dark:bg-[#111111] sm:px-6">
          <div className="grid grid-cols-3 gap-1.5 sm:grid-cols-6">
            {STEPS.map((item) => {
              const active = step === item.step;
              const completed = step > item.step;
              return (
                <button
                  key={item.step}
                  type="button"
                  onClick={() => setStep(item.step)}
                  aria-current={active ? 'step' : undefined}
                  className={`flex items-center justify-center gap-1 rounded-lg border px-2 py-1.5 text-[11px] font-bold transition ${
                    active
                      ? 'border-black bg-black text-white dark:border-white dark:bg-white dark:text-black'
                      : completed
                        ? 'border-neutral-400 bg-white text-black dark:border-neutral-600 dark:bg-black dark:text-white'
                        : 'border-neutral-200 bg-transparent text-neutral-500 hover:border-neutral-400 hover:text-black dark:border-neutral-800 dark:text-neutral-400 dark:hover:border-neutral-600 dark:hover:text-white'
                  }`}
                >
                  {completed && <Check className="h-3 w-3 shrink-0" />}
                  <span className="truncate">{item.shortLabel}</span>
                </button>
              );
            })}
          </div>
          <div className="mt-2.5 h-1 w-full overflow-hidden rounded-full bg-neutral-200 dark:bg-neutral-800">
            <div
              className="h-full bg-black transition-all duration-300 dark:bg-white"
              style={{ width: `${Math.round((step / 6) * 100)}%` }}
            />
          </div>
        </div>

        {/* BODY */}
        <div className="flex-1 overflow-y-auto px-5 py-5 sm:px-6">
          {error && (
            <div
              role="alert"
              className="mb-4 flex items-start gap-2 rounded-xl border border-black bg-neutral-100 px-3.5 py-2.5 text-xs font-semibold text-black dark:border-white dark:bg-neutral-900 dark:text-white"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {notice && (
            <div
              role="status"
              className="mb-4 flex items-start gap-2 rounded-xl border border-neutral-300 bg-neutral-50 px-3.5 py-2.5 text-xs font-medium text-neutral-800 dark:border-neutral-700 dark:bg-[#141414] dark:text-neutral-200"
            >
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{notice}</span>
            </div>
          )}

          {initializing ? (
            <div className="flex items-center justify-center gap-2 py-16 text-xs font-semibold text-neutral-500">
              <Loader2 className="h-4 w-4 animate-spin" />
              <span>Loading your saved career onboarding profile…</span>
            </div>
          ) : (
            <>
              {/* STEP 1: CANDIDATE INFORMATION + LINKEDIN 1-CLICK IMPORT */}
              {step === 1 && (
                <div className="space-y-5">
                  <div>
                    <h3 className="flex items-center gap-2 text-sm font-black text-black dark:text-white">
                      <User className="h-4 w-4" />
                      Step 1 of 6 — Candidate Information
                    </h3>
                    <p className="mt-1 text-xs text-neutral-600 dark:text-neutral-400">
                      Share your background or import from LinkedIn in one click. You can save progress and resume anytime.
                    </p>
                  </div>

                  {/* 1-Click LinkedIn Import Panel */}
                  <div className="rounded-xl border border-neutral-300 bg-neutral-50 p-4 dark:border-neutral-800 dark:bg-[#141414]">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <Link2 className="h-4 w-4 text-black dark:text-white" />
                        <span className="text-xs font-black text-black dark:text-white">
                          1-Click LinkedIn Profile Import
                        </span>
                      </div>
                      <span className="rounded-full border border-neutral-300 px-2 py-0.5 text-[10px] font-bold text-neutral-700 dark:border-neutral-700 dark:text-neutral-300">
                        {linkedInStatus?.configured ? 'Ready' : 'Not Configured on Server'}
                      </span>
                    </div>
                    <p className="mt-1 text-[11px] text-neutral-600 dark:text-neutral-400">
                      Auto-fill education, work experience, headline, and skills for your review using your public LinkedIn username or profile URL.
                    </p>
                    <div className="mt-3 flex flex-col gap-2 sm:flex-row">
                      <input
                        type="text"
                        value={linkedInInput}
                        onChange={(e) => setLinkedInInput(e.target.value)}
                        placeholder="LinkedIn username or https://www.linkedin.com/in/username"
                        aria-label="LinkedIn username or profile URL"
                        className="flex-1 rounded-lg border border-neutral-300 bg-white px-3 py-2 text-xs text-black placeholder:text-neutral-400 focus:border-black focus:outline-none dark:border-neutral-700 dark:bg-black dark:text-white dark:focus:border-white"
                      />
                      <button
                        type="button"
                        onClick={() => void handleLinkedInImport()}
                        disabled={importingLinkedIn || !linkedInStatus?.configured}
                        className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-lg bg-black px-4 py-2 text-xs font-bold text-white hover:bg-neutral-800 disabled:cursor-not-allowed disabled:opacity-45 dark:bg-white dark:text-black dark:hover:bg-neutral-200"
                      >
                        {importingLinkedIn ? (
                          <>
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            Importing…
                          </>
                        ) : (
                          'Import Profile'
                        )}
                      </button>
                    </div>
                    <label className="mt-2 flex items-center gap-2 text-[11px] text-neutral-600 dark:text-neutral-400">
                      <input
                        type="checkbox"
                        checked={linkedInOverwrite}
                        onChange={(e) => setLinkedInOverwrite(e.target.checked)}
                        className="h-3.5 w-3.5 rounded border-neutral-400 accent-black dark:accent-white"
                      />
                      <span>Overwrite existing onboarding &amp; resume fields if already filled</span>
                    </label>
                  </div>

                  {/* Core Identity */}
                  <div className="grid gap-3.5 sm:grid-cols-2">
                    <div>
                      <label htmlFor="onb-full-name" className={labelClass}>
                        Full Name *
                      </label>
                      <input
                        id="onb-full-name"
                        type="text"
                        required
                        maxLength={120}
                        value={fullName}
                        onChange={(e) => setFullName(e.target.value)}
                        placeholder="Your full name"
                        className={inputClass}
                      />
                    </div>
                    <div>
                      <label htmlFor="onb-city" className={labelClass}>
                        Current City
                      </label>
                      <input
                        id="onb-city"
                        type="text"
                        maxLength={120}
                        value={currentCity}
                        onChange={(e) => setCurrentCity(e.target.value)}
                        placeholder="e.g., Indore, Bengaluru, Mumbai"
                        className={inputClass}
                      />
                    </div>
                  </div>

                  {/* Candidate Category */}
                  <fieldset>
                    <legend className="flex items-center gap-1.5 text-xs font-bold text-black dark:text-neutral-200">
                      <GraduationCap className="h-3.5 w-3.5" />
                      Candidate Category
                    </legend>
                    <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3">
                      {CANDIDATE_CATEGORIES.map((cat) => {
                        const selected = candidateCategory === cat;
                        return (
                          <button
                            key={cat}
                            type="button"
                            onClick={() => {
                              setCandidateCategory(cat);
                              if (cat === 'school_student') {
                                setExperienceLevel('student');
                              }
                            }}
                            aria-pressed={selected}
                            className={`rounded-xl border px-3 py-2 text-left text-xs font-bold transition ${
                              selected
                                ? 'border-black bg-black text-white dark:border-white dark:bg-white dark:text-black'
                                : 'border-neutral-300 bg-white text-black hover:border-black dark:border-neutral-700 dark:bg-black dark:text-neutral-200 dark:hover:border-white'
                            }`}
                          >
                            {CATEGORY_LABELS[cat]}
                          </button>
                        );
                      })}
                    </div>
                  </fieldset>

                  {/* Age Band (ADR-002 Youth Safety) */}
                  <fieldset className="rounded-xl border border-neutral-300 bg-neutral-50 p-3.5 dark:border-neutral-800 dark:bg-[#141414]">
                    <legend className="flex items-center gap-1.5 px-1 text-xs font-bold text-black dark:text-white">
                      <ShieldCheck className="h-3.5 w-3.5" />
                      Age Band &amp; Youth-Safety Setting
                    </legend>
                    <div className="mt-1.5 grid gap-2 sm:grid-cols-2">
                      <button
                        type="button"
                        onClick={() => setAgeBand('adult_18_plus')}
                        aria-pressed={ageBand === 'adult_18_plus'}
                        className={`rounded-xl border p-3 text-left text-xs transition ${
                          ageBand === 'adult_18_plus'
                            ? 'border-black bg-black text-white dark:border-white dark:bg-white dark:text-black'
                            : 'border-neutral-300 bg-white text-black hover:border-black dark:border-neutral-700 dark:bg-black dark:text-neutral-200'
                        }`}
                      >
                        <span className="block font-bold">18+ Adult Candidate</span>
                        <span className="mt-0.5 block text-[11px] opacity-80">
                          Eligible for internships, jobs, and optional recruitment opt-in.
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setAgeBand('minor_under_18')}
                        aria-pressed={ageBand === 'minor_under_18'}
                        className={`rounded-xl border p-3 text-left text-xs transition ${
                          ageBand === 'minor_under_18'
                            ? 'border-black bg-black text-white dark:border-white dark:bg-white dark:text-black'
                            : 'border-neutral-300 bg-white text-black hover:border-black dark:border-neutral-700 dark:bg-black dark:text-neutral-200'
                        }`}
                      >
                        <span className="block font-bold">Under 18 (Youth-Safe Mode)</span>
                        <span className="mt-0.5 block text-[11px] opacity-80">
                          Locked to Private. Shows only age-appropriate learning &amp; exploration.
                        </span>
                      </button>
                    </div>
                  </fieldset>

                  {/* Education & Experience */}
                  <div className="grid gap-3.5 sm:grid-cols-2">
                    <div>
                      <label htmlFor="onb-edu-level" className={labelClass}>
                        Education Level
                      </label>
                      <input
                        id="onb-edu-level"
                        type="text"
                        maxLength={80}
                        value={educationLevel}
                        onChange={(e) => setEducationLevel(e.target.value)}
                        placeholder="e.g., Undergraduate, Postgraduate, High School"
                        className={inputClass}
                      />
                    </div>
                    <div>
                      <label htmlFor="onb-degree" className={labelClass}>
                        Degree or Qualification
                      </label>
                      <input
                        id="onb-degree"
                        type="text"
                        maxLength={160}
                        value={degreeOrQualification}
                        onChange={(e) => setDegreeOrQualification(e.target.value)}
                        placeholder="e.g., B.Tech, BCA, MBA, Class 12"
                        className={inputClass}
                      />
                    </div>
                    <div>
                      <label htmlFor="onb-college" className={labelClass}>
                        College / School / University
                      </label>
                      <input
                        id="onb-college"
                        type="text"
                        maxLength={200}
                        value={collegeOrUniversity}
                        onChange={(e) => setCollegeOrUniversity(e.target.value)}
                        placeholder="Institution name"
                        className={inputClass}
                      />
                    </div>
                    <div>
                      <label htmlFor="onb-specialization" className={labelClass}>
                        Specialization / Branch
                      </label>
                      <input
                        id="onb-specialization"
                        type="text"
                        maxLength={160}
                        value={specialization}
                        onChange={(e) => setSpecialization(e.target.value)}
                        placeholder="e.g., Computer Science, AI & ML, Commerce"
                        className={inputClass}
                      />
                    </div>
                    <div>
                      <label htmlFor="onb-grad-year" className={labelClass}>
                        Graduation Year
                      </label>
                      <input
                        id="onb-grad-year"
                        type="number"
                        min={1970}
                        max={2045}
                        value={graduationYear}
                        onChange={(e) => setGraduationYear(e.target.value)}
                        placeholder="e.g., 2027"
                        className={inputClass}
                      />
                    </div>
                    <div>
                      <label htmlFor="onb-exp-level" className={labelClass}>
                        Experience Level
                      </label>
                      <select
                        id="onb-exp-level"
                        value={experienceLevel}
                        onChange={(e) => setExperienceLevel(e.target.value as ExperienceLevel)}
                        className={inputClass}
                      >
                        {EXPERIENCE_LEVELS.map((lvl) => (
                          <option key={lvl} value={lvl}>
                            {EXPERIENCE_LABELS[lvl]}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label htmlFor="onb-emp-status" className={labelClass}>
                        Current Employment Status
                      </label>
                      <input
                        id="onb-emp-status"
                        type="text"
                        maxLength={80}
                        value={employmentStatus}
                        onChange={(e) => setEmploymentStatus(e.target.value)}
                        placeholder="e.g., Student, Actively Looking, Employed"
                        className={inputClass}
                      />
                    </div>
                    <div>
                      <label htmlFor="onb-domain" className={labelClass}>
                        Preferred Career Domain
                      </label>
                      <input
                        id="onb-domain"
                        type="text"
                        maxLength={120}
                        value={preferredCareerDomain}
                        onChange={(e) => setPreferredCareerDomain(e.target.value)}
                        placeholder="e.g., Full-Stack Engineering, Data Science, FinTech"
                        className={inputClass}
                      />
                    </div>
                  </div>

                  <div>
                    <label htmlFor="onb-languages" className={labelClass}>
                      Languages Known (comma-separated)
                    </label>
                    <input
                      id="onb-languages"
                      type="text"
                      value={languagesText}
                      onChange={(e) => setLanguagesText(e.target.value)}
                      placeholder="English, Hindi"
                      className={inputClass}
                    />
                  </div>

                  <div>
                    <label htmlFor="onb-objectives" className={labelClass}>
                      Career Objectives
                    </label>
                    <textarea
                      id="onb-objectives"
                      rows={3}
                      maxLength={1500}
                      value={careerObjectives}
                      onChange={(e) => setCareerObjectives(e.target.value)}
                      placeholder="Describe what roles, industries, or skills you want to focus on next…"
                      className={inputClass}
                    />
                  </div>
                </div>
              )}

              {/* STEP 2: OPPORTUNITY PREFERENCES */}
              {step === 2 && (
                <div className="space-y-5">
                  <div>
                    <h3 className="flex items-center gap-2 text-sm font-black text-black dark:text-white">
                      <Briefcase className="h-4 w-4" />
                      Step 2 of 6 — Opportunity Preferences
                    </h3>
                    <p className="mt-1 text-xs text-neutral-600 dark:text-neutral-400">
                      What opportunities are you looking for? Select all that apply to personalize your opportunity feed.
                    </p>
                  </div>

                  {isYouthSafeMode && (
                    <div className="rounded-xl border border-neutral-400 bg-neutral-100 px-3.5 py-2.5 text-xs text-neutral-800 dark:border-neutral-700 dark:bg-[#141414] dark:text-neutral-200">
                      <strong>Youth-Safety Policy Active:</strong> For school-age or under-18 candidates, BalaTalent.ai restricts live recruitment and surfaces only age-appropriate learning tracks and legally eligible pathways.
                    </div>
                  )}

                  <fieldset>
                    <legend className={labelClass}>Opportunity Types (Select multiple)</legend>
                    <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3">
                      {OPPORTUNITY_TYPE_OPTIONS.map((option) => {
                        const selected = opportunityTypes.includes(option);
                        return (
                          <button
                            key={option}
                            type="button"
                            onClick={() => toggleOpportunityType(option)}
                            aria-pressed={selected}
                            className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2 text-left text-xs font-bold transition ${
                              selected
                                ? 'border-black bg-black text-white dark:border-white dark:bg-white dark:text-black'
                                : 'border-neutral-300 bg-white text-black hover:border-black dark:border-neutral-700 dark:bg-black dark:text-neutral-200 dark:hover:border-white'
                            }`}
                          >
                            <span className="truncate">{OPPORTUNITY_LABELS[option]}</span>
                            {selected && <Check className="h-3.5 w-3.5 shrink-0" />}
                          </button>
                        );
                      })}
                    </div>
                  </fieldset>

                  <div className="grid gap-4 sm:grid-cols-2">
                    <fieldset>
                      <legend className={labelClass}>Preferred Work Modes</legend>
                      <div className="mt-2 flex flex-wrap gap-2">
                        {WORK_MODES.map((mode) => {
                          const selected = workModes.includes(mode);
                          return (
                            <button
                              key={mode}
                              type="button"
                              onClick={() => toggleWorkMode(mode)}
                              aria-pressed={selected}
                              className={`rounded-lg border px-3 py-1.5 text-xs font-bold transition ${
                                selected
                                  ? 'border-black bg-black text-white dark:border-white dark:bg-white dark:text-black'
                                  : 'border-neutral-300 bg-white text-black hover:border-black dark:border-neutral-700 dark:bg-black dark:text-neutral-200'
                              }`}
                            >
                              {WORK_MODE_LABELS[mode]}
                            </button>
                          );
                        })}
                      </div>
                    </fieldset>

                    <div>
                      <label htmlFor="onb-schedule" className={labelClass}>
                        Work Schedule
                      </label>
                      <select
                        id="onb-schedule"
                        value={workSchedule}
                        onChange={(e) => setWorkSchedule(e.target.value as WorkScheduleOption)}
                        className={inputClass}
                      >
                        {WORK_SCHEDULE_OPTIONS.map((opt) => (
                          <option key={opt} value={opt}>
                            {WORK_SCHEDULE_LABELS[opt]}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div className="grid gap-3.5 sm:grid-cols-2">
                    <div>
                      <label htmlFor="onb-roles" className={labelClass}>
                        Preferred Job Roles (comma-separated)
                      </label>
                      <input
                        id="onb-roles"
                        type="text"
                        value={jobRolesText}
                        onChange={(e) => setJobRolesText(e.target.value)}
                        placeholder="e.g., Frontend Developer, Backend Intern, Data Analyst"
                        className={inputClass}
                      />
                    </div>
                    <div>
                      <label htmlFor="onb-industries" className={labelClass}>
                        Preferred Industries (comma-separated)
                      </label>
                      <input
                        id="onb-industries"
                        type="text"
                        value={industriesText}
                        onChange={(e) => setIndustriesText(e.target.value)}
                        placeholder="e.g., SaaS, EdTech, FinTech, AI"
                        className={inputClass}
                      />
                    </div>
                    <div>
                      <label htmlFor="onb-locations" className={labelClass}>
                        Preferred Locations (comma-separated)
                      </label>
                      <input
                        id="onb-locations"
                        type="text"
                        value={locationsText}
                        onChange={(e) => setLocationsText(e.target.value)}
                        placeholder="e.g., Bengaluru, Pune, Indore, Remote"
                        className={inputClass}
                      />
                    </div>
                    <div>
                      <label htmlFor="onb-availability" className={labelClass}>
                        Availability / Notice Period
                      </label>
                      <input
                        id="onb-availability"
                        type="text"
                        maxLength={80}
                        value={availability}
                        onChange={(e) => setAvailability(e.target.value)}
                        placeholder="e.g., Immediate, 30 days, Summer 2027"
                        className={inputClass}
                      />
                    </div>
                  </div>

                  <div className="grid gap-3 sm:grid-cols-5">
                    <div>
                      <label htmlFor="onb-currency" className={labelClass}>
                        Currency
                      </label>
                      <input
                        id="onb-currency"
                        type="text"
                        maxLength={8}
                        value={salaryCurrency}
                        onChange={(e) => setSalaryCurrency(e.target.value.toUpperCase())}
                        placeholder="INR"
                        className={inputClass}
                      />
                    </div>
                    <div>
                      <label htmlFor="onb-sal-min" className={labelClass}>
                        Min Salary
                      </label>
                      <input
                        id="onb-sal-min"
                        type="number"
                        min={0}
                        value={salaryMin}
                        onChange={(e) => setSalaryMin(e.target.value)}
                        placeholder="400000"
                        className={inputClass}
                      />
                    </div>
                    <div>
                      <label htmlFor="onb-sal-max" className={labelClass}>
                        Max Salary
                      </label>
                      <input
                        id="onb-sal-max"
                        type="number"
                        min={0}
                        value={salaryMax}
                        onChange={(e) => setSalaryMax(e.target.value)}
                        placeholder="900000"
                        className={inputClass}
                      />
                    </div>
                    <div>
                      <label htmlFor="onb-stip-min" className={labelClass}>
                        Min Stipend/mo
                      </label>
                      <input
                        id="onb-stip-min"
                        type="number"
                        min={0}
                        value={stipendMin}
                        onChange={(e) => setStipendMin(e.target.value)}
                        placeholder="10000"
                        className={inputClass}
                      />
                    </div>
                    <div>
                      <label htmlFor="onb-stip-max" className={labelClass}>
                        Max Stipend/mo
                      </label>
                      <input
                        id="onb-stip-max"
                        type="number"
                        min={0}
                        value={stipendMax}
                        onChange={(e) => setStipendMax(e.target.value)}
                        placeholder="30000"
                        className={inputClass}
                      />
                    </div>
                  </div>

                  <div className="grid gap-3.5 sm:grid-cols-2">
                    <div>
                      <label htmlFor="onb-intern-duration" className={labelClass}>
                        Preferred Internship Duration
                      </label>
                      <input
                        id="onb-intern-duration"
                        type="text"
                        maxLength={80}
                        value={internshipDuration}
                        onChange={(e) => setInternshipDuration(e.target.value)}
                        placeholder="e.g., 2–3 months, 6 months"
                        className={inputClass}
                      />
                    </div>
                    <div className="flex items-end pb-2">
                      <label className="flex items-center gap-2 text-xs font-semibold text-black dark:text-neutral-200">
                        <input
                          type="checkbox"
                          checked={willingToRelocate}
                          onChange={(e) => setWillingToRelocate(e.target.checked)}
                          className="h-4 w-4 rounded border-neutral-400 accent-black dark:accent-white"
                        />
                        <span>Willing to relocate for the right opportunity</span>
                      </label>
                    </div>
                  </div>
                </div>
              )}

              {/* STEP 3: PRIVATE RESUME UPLOAD & CONSENT-GATED AI ANALYSIS */}
              {step === 3 && (
                <div className="space-y-5">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <h3 className="flex items-center gap-2 text-sm font-black text-black dark:text-white">
                        <FileText className="h-4 w-4" />
                        Step 3 of 6 — Private Resume Vault &amp; AI Analysis
                      </h3>
                      <p className="mt-1 text-xs text-neutral-600 dark:text-neutral-400">
                        Upload a PDF or DOCX resume (max 5 MB). Stored in private owner-only storage — never exposed via public URLs.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => void persistProgress(4)}
                      className="rounded-lg border border-neutral-300 px-3 py-1.5 text-xs font-bold text-neutral-700 hover:border-black hover:text-black dark:border-neutral-700 dark:text-neutral-300 dark:hover:border-white dark:hover:text-white"
                    >
                      Skip for now
                    </button>
                  </div>

                  {/* Drag & Drop Upload Box */}
                  <div
                    onDragOver={(e) => {
                      e.preventDefault();
                      setDragActive(true);
                    }}
                    onDragLeave={() => setDragActive(false)}
                    onDrop={(e) => {
                      e.preventDefault();
                      setDragActive(false);
                      const dropped = e.dataTransfer.files?.[0] ?? null;
                      void handleFileUpload(dropped);
                    }}
                    className={`rounded-2xl border-2 border-dashed p-6 text-center transition ${
                      dragActive
                        ? 'border-black bg-neutral-100 dark:border-white dark:bg-neutral-900'
                        : 'border-neutral-300 bg-neutral-50 dark:border-neutral-700 dark:bg-[#141414]'
                    }`}
                  >
                    <Upload className="mx-auto h-7 w-7 text-neutral-600 dark:text-neutral-400" />
                    <p className="mt-2 text-xs font-bold text-black dark:text-white">
                      Drag &amp; drop your PDF or DOCX resume here
                    </p>
                    <p className="mt-0.5 text-[11px] text-neutral-500 dark:text-neutral-400">
                      Magic-byte verified • Up to 5 MB • Up to 20 private versions
                    </p>
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                      onChange={(e) => void handleFileUpload(e.target.files?.[0] ?? null)}
                      className="sr-only"
                      id="onb-resume-file-input"
                    />
                    <div className="mt-3">
                      <button
                        type="button"
                        disabled={uploadingResume}
                        onClick={() => fileInputRef.current?.click()}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-black px-4 py-2 text-xs font-bold text-white hover:bg-neutral-800 disabled:opacity-50 dark:bg-white dark:text-black dark:hover:bg-neutral-200"
                      >
                        {uploadingResume ? (
                          <>
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            Uploading…
                          </>
                        ) : (
                          <>
                            <Upload className="h-3.5 w-3.5" />
                            Choose PDF / DOCX File
                          </>
                        )}
                      </button>
                    </div>
                  </div>

                  {/* Explicit AI Processing Consent Box */}
                  <div className="rounded-xl border border-neutral-300 bg-neutral-50 p-4 dark:border-neutral-800 dark:bg-[#141414]">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="flex items-center gap-1.5 text-xs font-black text-black dark:text-white">
                        <ShieldCheck className="h-4 w-4" />
                        Explicit AI Processing Consent
                      </span>
                      <span className="rounded-full border border-neutral-300 px-2 py-0.5 text-[10px] font-bold dark:border-neutral-700">
                        {aiConsentGranted ? 'Granted in Ledger' : 'Required for AI Parsing'}
                      </span>
                    </div>
                    <label className="mt-2 flex items-start gap-2.5 text-xs text-neutral-700 dark:text-neutral-300">
                      <input
                        type="checkbox"
                        checked={aiConsentChecked}
                        disabled={aiConsentGranted}
                        onChange={(e) => setAiConsentChecked(e.target.checked)}
                        className="mt-0.5 h-4 w-4 rounded border-neutral-400 accent-black dark:accent-white"
                      />
                      <span>
                        I consent to BalaTalent.ai extracting skills, education, and experience from my uploaded resume using Gemini AI. Extracted skills are marked for my review and never auto-verified.
                      </span>
                    </label>
                    <div className="mt-3 flex flex-wrap items-center gap-2">
                      {!aiConsentGranted && (
                        <button
                          type="button"
                          disabled={!aiConsentChecked || savingConsent}
                          onClick={() => void handleGrantAiConsent()}
                          className="rounded-lg border border-black bg-white px-3 py-1.5 text-xs font-bold text-black hover:bg-neutral-100 disabled:opacity-45 dark:border-white dark:bg-black dark:text-white dark:hover:bg-neutral-900"
                        >
                          {savingConsent ? 'Recording Consent…' : 'Record Consent'}
                        </button>
                      )}
                      {activeResume && (
                        <button
                          type="button"
                          disabled={extractingFileId === activeResume.id || (!aiConsentGranted && !aiConsentChecked)}
                          onClick={() => void handleExtractResumeWithAi(activeResume.id)}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-black px-3.5 py-1.5 text-xs font-bold text-white hover:bg-neutral-800 disabled:opacity-45 dark:bg-white dark:text-black dark:hover:bg-neutral-200"
                        >
                          {extractingFileId === activeResume.id ? (
                            <>
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              Analyzing Resume…
                            </>
                          ) : (
                            <>
                              <Sparkles className="h-3.5 w-3.5" />
                              Analyze Active Resume with AI
                            </>
                          )}
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Uploaded Resume Versions */}
                  <div>
                    <h4 className="text-xs font-bold uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
                      Uploaded Versions ({resumeFiles.length})
                    </h4>
                    {resumeFiles.length === 0 ? (
                      <p className="mt-2 rounded-xl border border-dashed border-neutral-300 p-4 text-center text-xs text-neutral-500 dark:border-neutral-800 dark:text-neutral-400">
                        No resumes uploaded yet. Upload a PDF/DOCX above or skip to add skills manually.
                      </p>
                    ) : (
                      <ul className="mt-2 space-y-2">
                        {resumeFiles.map((file) => (
                          <li
                            key={file.id}
                            className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-neutral-200 bg-white p-3 text-xs dark:border-neutral-800 dark:bg-black"
                          >
                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="truncate font-bold text-black dark:text-white">
                                  v{file.versionNumber} — {file.originalFilename}
                                </span>
                                {file.isActive && (
                                  <span className="rounded-full bg-black px-2 py-0.5 text-[10px] font-bold text-white dark:bg-white dark:text-black">
                                    Active
                                  </span>
                                )}
                                <span className="rounded-full border border-neutral-300 px-2 py-0.5 text-[10px] font-semibold text-neutral-700 dark:border-neutral-700 dark:text-neutral-300">
                                  Parse: {file.parseStatus}
                                </span>
                              </div>
                              <p className="mt-0.5 text-[11px] text-neutral-500 dark:text-neutral-400">
                                {formatBytes(file.fileSizeBytes)}
                                {file.parseError ? ` • ${file.parseError}` : ''}
                              </p>
                            </div>
                            <div className="flex flex-wrap items-center gap-1.5">
                              <a
                                href={getResumeFileContentUrl(file.id, false)}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 rounded-lg border border-neutral-300 px-2.5 py-1 text-[11px] font-semibold text-black hover:border-black dark:border-neutral-700 dark:text-white dark:hover:border-white"
                              >
                                <Eye className="h-3 w-3" /> Preview
                              </a>
                              <a
                                href={getResumeFileContentUrl(file.id, true)}
                                className="inline-flex items-center gap-1 rounded-lg border border-neutral-300 px-2.5 py-1 text-[11px] font-semibold text-black hover:border-black dark:border-neutral-700 dark:text-white dark:hover:border-white"
                              >
                                <Download className="h-3 w-3" /> Download
                              </a>
                              {!file.isActive && (
                                <button
                                  type="button"
                                  onClick={() => void handleActivateResume(file.id)}
                                  className="rounded-lg border border-neutral-300 px-2.5 py-1 text-[11px] font-semibold text-black hover:border-black dark:border-neutral-700 dark:text-white dark:hover:border-white"
                                >
                                  Set Active
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => void handleArchiveResume(file.id)}
                                aria-label={`Delete ${file.originalFilename}`}
                                className="rounded-lg border border-neutral-300 p-1 text-neutral-600 hover:border-black hover:text-black dark:border-neutral-700 dark:text-neutral-400 dark:hover:border-white dark:hover:text-white"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </div>
              )}

              {/* STEP 4: SKILL PROFILE REVIEW */}
              {step === 4 && (
                <div className="space-y-5">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-black text-black dark:text-white">
                        Step 4 of 6 — Skill Profile Review
                      </h3>
                      <p className="mt-1 text-xs text-neutral-600 dark:text-neutral-400">
                        Review AI-inferred or LinkedIn-imported skills and add your own. Confirmed skills power AI career roles and job matching.
                      </p>
                    </div>
                    {aiInferredSkills.length > 0 && (
                      <button
                        type="button"
                        disabled={savingSkill}
                        onClick={() => void handleConfirmAllInferred()}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-black px-3 py-1.5 text-xs font-bold text-white hover:bg-neutral-800 disabled:opacity-50 dark:bg-white dark:text-black dark:hover:bg-neutral-200"
                      >
                        <Check className="h-3.5 w-3.5" />
                        Confirm All Inferred ({aiInferredSkills.length})
                      </button>
                    )}
                  </div>

                  {/* Add Skill Bar */}
                  <div className="grid gap-2.5 rounded-xl border border-neutral-300 bg-neutral-50 p-3.5 dark:border-neutral-800 dark:bg-[#141414] sm:grid-cols-12">
                    <div className="sm:col-span-4">
                      <label htmlFor="onb-new-skill" className={labelClass}>
                        Skill Name
                      </label>
                      <input
                        id="onb-new-skill"
                        type="text"
                        maxLength={100}
                        value={newSkillName}
                        onChange={(e) => setNewSkillName(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            void handleAddSkill();
                          }
                        }}
                        placeholder="e.g., React, Python, SQL"
                        className={inputClass}
                      />
                    </div>
                    <div className="sm:col-span-3">
                      <label htmlFor="onb-skill-cat" className={labelClass}>
                        Category
                      </label>
                      <select
                        id="onb-skill-cat"
                        value={newSkillCategory}
                        onChange={(e) => setNewSkillCategory(e.target.value as CandidateSkillCategory)}
                        className={inputClass}
                      >
                        {CANDIDATE_SKILL_CATEGORIES.map((cat) => (
                          <option key={cat} value={cat}>
                            {SKILL_CATEGORY_LABELS[cat]}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="sm:col-span-2">
                      <label htmlFor="onb-skill-prof" className={labelClass}>
                        Proficiency
                      </label>
                      <select
                        id="onb-skill-prof"
                        value={newSkillProficiency}
                        onChange={(e) => setNewSkillProficiency(e.target.value as SkillProficiency)}
                        className={inputClass}
                      >
                        {SKILL_PROFICIENCIES.map((p) => (
                          <option key={p} value={p}>
                            {p.charAt(0).toUpperCase() + p.slice(1)}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="sm:col-span-1">
                      <label htmlFor="onb-skill-yrs" className={labelClass}>
                        Yrs
                      </label>
                      <input
                        id="onb-skill-yrs"
                        type="number"
                        min={0}
                        max={60}
                        step="0.5"
                        value={newSkillYears}
                        onChange={(e) => setNewSkillYears(e.target.value)}
                        className={inputClass}
                      />
                    </div>
                    <div className="flex items-end sm:col-span-2">
                      <button
                        type="button"
                        disabled={savingSkill}
                        onClick={() => void handleAddSkill()}
                        className="inline-flex w-full items-center justify-center gap-1 rounded-lg bg-black px-3 py-2 text-xs font-bold text-white hover:bg-neutral-800 disabled:opacity-50 dark:bg-white dark:text-black dark:hover:bg-neutral-200"
                      >
                        <Plus className="h-3.5 w-3.5" /> Add
                      </button>
                    </div>
                  </div>

                  {/* Skill List */}
                  {skills.length === 0 ? (
                    <p className="rounded-xl border border-dashed border-neutral-300 p-6 text-center text-xs text-neutral-500 dark:border-neutral-800 dark:text-neutral-400">
                      No skills recorded yet. Add at least 3–5 skills above to unlock accurate AI career role recommendations.
                    </p>
                  ) : (
                    <ul className="grid gap-2 sm:grid-cols-2">
                      {skills.map((skill) => (
                        <li
                          key={skill.id}
                          className="flex items-center justify-between gap-2 rounded-xl border border-neutral-200 bg-white p-3 text-xs dark:border-neutral-800 dark:bg-black"
                        >
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="font-bold text-black dark:text-white">{skill.skillName}</span>
                              <span
                                className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                                  skill.sourceKind === 'ai_inferred'
                                    ? 'border border-dashed border-neutral-500 text-neutral-700 dark:text-neutral-300'
                                    : 'bg-neutral-200 text-black dark:bg-neutral-800 dark:text-white'
                                }`}
                              >
                                {SKILL_SOURCE_LABELS[skill.sourceKind]}
                              </span>
                            </div>
                            <p className="mt-0.5 text-[11px] text-neutral-500 dark:text-neutral-400">
                              {SKILL_CATEGORY_LABELS[skill.category]} • {skill.proficiency}
                              {skill.yearsExperience > 0 ? ` • ${skill.yearsExperience}y` : ''}
                            </p>
                          </div>
                          <div className="flex shrink-0 items-center gap-1">
                            {skill.sourceKind === 'ai_inferred' && (
                              <button
                                type="button"
                                disabled={savingSkill}
                                onClick={() => void handleConfirmSkill(skill)}
                                className="rounded-lg bg-black px-2 py-1 text-[10px] font-bold text-white hover:bg-neutral-800 dark:bg-white dark:text-black dark:hover:bg-neutral-200"
                              >
                                Confirm
                              </button>
                            )}
                            <button
                              type="button"
                              disabled={savingSkill}
                              onClick={() => void handleArchiveSkill(skill.id)}
                              aria-label={`Remove ${skill.skillName}`}
                              className="rounded-lg border border-neutral-300 p-1 text-neutral-500 hover:border-black hover:text-black dark:border-neutral-700 dark:hover:border-white dark:hover:text-white"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}

              {/* STEP 5: AI CAREER ROLE RECOMMENDATIONS */}
              {step === 5 && (
                <div className="space-y-5">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <h3 className="flex items-center gap-2 text-sm font-black text-black dark:text-white">
                        <Sparkles className="h-4 w-4" />
                        Step 5 of 6 — AI Career Role Recommendations
                      </h3>
                      <p className="mt-1 text-xs text-neutral-600 dark:text-neutral-400">
                        Generate tailored career roles from your skills and profile. Approve, reject, or customize titles before launching.
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={generatingRoles}
                      onClick={() => void handleGenerateRoles()}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-black px-4 py-2 text-xs font-bold text-white hover:bg-neutral-800 disabled:opacity-50 dark:bg-white dark:text-black dark:hover:bg-neutral-200"
                    >
                      {generatingRoles ? (
                        <>
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          Generating…
                        </>
                      ) : (
                        <>
                          <Sparkles className="h-3.5 w-3.5" />
                          {roles.length > 0 ? 'Regenerate AI Roles' : 'Generate AI Roles'}
                        </>
                      )}
                    </button>
                  </div>

                  {roles.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-neutral-300 bg-neutral-50 p-6 text-center text-xs text-neutral-600 dark:border-neutral-800 dark:bg-[#141414] dark:text-neutral-400">
                      Click <strong>Generate AI Roles</strong> to receive personalized role recommendations with matched skills and skill-gap insights. If live Gemini credentials are unavailable, you can still proceed to Step 6.
                    </div>
                  ) : (
                    <ul className="space-y-3">
                      {roles.map((role) => {
                        const displayTitle = role.customTitle || role.roleTitle;
                        const isEditing = editingRoleId === role.id;
                        const busy = decidingRoleId === role.id;
                        return (
                          <li
                            key={role.id}
                            className={`rounded-xl border p-4 text-xs transition ${
                              role.candidateDecision === 'rejected'
                                ? 'border-neutral-200 bg-neutral-50 opacity-60 dark:border-neutral-800 dark:bg-[#111111]'
                                : 'border-neutral-300 bg-white dark:border-neutral-700 dark:bg-black'
                            }`}
                          >
                            <div className="flex flex-wrap items-start justify-between gap-2">
                              <div>
                                <div className="flex flex-wrap items-center gap-2">
                                  <h4 className="text-sm font-black text-black dark:text-white">
                                    {displayTitle}
                                  </h4>
                                  <span className="rounded-full bg-black px-2 py-0.5 text-[10px] font-bold text-white dark:bg-white dark:text-black">
                                    {role.confidenceScore}% fit
                                  </span>
                                  <span className="rounded-full border border-neutral-300 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide dark:border-neutral-700">
                                    {role.candidateDecision}
                                  </span>
                                </div>
                                <p className="mt-1.5 leading-5 text-neutral-700 dark:text-neutral-300">
                                  {role.rationale}
                                </p>
                              </div>
                            </div>

                            <div className="mt-3 grid gap-2 sm:grid-cols-2">
                              {role.matchedSkills.length > 0 && (
                                <div>
                                  <p className="text-[10px] font-bold uppercase tracking-wider text-neutral-500">
                                    Matched Skills
                                  </p>
                                  <div className="mt-1 flex flex-wrap gap-1">
                                    {role.matchedSkills.map((s) => (
                                      <span
                                        key={s}
                                        className="rounded-md bg-neutral-200 px-2 py-0.5 text-[11px] font-semibold text-black dark:bg-neutral-800 dark:text-white"
                                      >
                                        {s}
                                      </span>
                                    ))}
                                  </div>
                                </div>
                              )}
                              {role.missingSkills.length > 0 && (
                                <div>
                                  <p className="text-[10px] font-bold uppercase tracking-wider text-neutral-500">
                                    Skills to Build
                                  </p>
                                  <div className="mt-1 flex flex-wrap gap-1">
                                    {role.missingSkills.map((s) => (
                                      <span
                                        key={s}
                                        className="rounded-md border border-dashed border-neutral-400 px-2 py-0.5 text-[11px] text-neutral-700 dark:border-neutral-600 dark:text-neutral-300"
                                      >
                                        {s}
                                      </span>
                                    ))}
                                  </div>
                                </div>
                              )}
                            </div>

                            {isEditing ? (
                              <div className="mt-3 flex flex-wrap items-center gap-2">
                                <input
                                  type="text"
                                  maxLength={140}
                                  value={customRoleTitle}
                                  onChange={(e) => setCustomRoleTitle(e.target.value)}
                                  placeholder="Enter custom role title"
                                  aria-label="Custom career role title"
                                  className="flex-1 rounded-lg border border-neutral-400 bg-white px-2.5 py-1.5 text-xs text-black dark:border-neutral-600 dark:bg-black dark:text-white"
                                />
                                <button
                                  type="button"
                                  disabled={busy || customRoleTitle.trim().length < 2}
                                  onClick={() => void handleDecideRole(role.id, 'modified', customRoleTitle)}
                                  className="rounded-lg bg-black px-3 py-1.5 text-xs font-bold text-white disabled:opacity-50 dark:bg-white dark:text-black"
                                >
                                  Save Title
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingRoleId(null);
                                    setCustomRoleTitle('');
                                  }}
                                  className="rounded-lg border border-neutral-300 px-2.5 py-1.5 text-xs font-semibold dark:border-neutral-700"
                                >
                                  Cancel
                                </button>
                              </div>
                            ) : (
                              <div className="mt-3 flex flex-wrap items-center gap-2">
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() => void handleDecideRole(role.id, 'approved')}
                                  className={`rounded-lg px-3 py-1 text-[11px] font-bold transition ${
                                    role.candidateDecision === 'approved'
                                      ? 'bg-black text-white dark:bg-white dark:text-black'
                                      : 'border border-neutral-300 text-black hover:border-black dark:border-neutral-700 dark:text-white dark:hover:border-white'
                                  }`}
                                >
                                  Approve
                                </button>
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() => {
                                    setEditingRoleId(role.id);
                                    setCustomRoleTitle(displayTitle);
                                  }}
                                  className="rounded-lg border border-neutral-300 px-3 py-1 text-[11px] font-bold text-black hover:border-black dark:border-neutral-700 dark:text-white dark:hover:border-white"
                                >
                                  Modify Title
                                </button>
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() => void handleDecideRole(role.id, 'rejected')}
                                  className="rounded-lg border border-neutral-300 px-3 py-1 text-[11px] font-semibold text-neutral-600 hover:border-black hover:text-black dark:border-neutral-700 dark:text-neutral-400 dark:hover:border-white dark:hover:text-white"
                                >
                                  Reject
                                </button>
                              </div>
                            )}
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </div>
              )}

              {/* STEP 6: REVIEW & LAUNCH */}
              {step === 6 && (
                <div className="space-y-4">
                  <div>
                    <h3 className="text-sm font-black text-black dark:text-white">
                      Step 6 of 6 — Review &amp; Launch Your Career Dashboard
                    </h3>
                    <p className="mt-1 text-xs text-neutral-600 dark:text-neutral-400">
                      Confirm your career profile below. You can reopen this wizard anytime from Profile &amp; Safety.
                    </p>
                  </div>

                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="rounded-xl border border-neutral-200 bg-neutral-50 p-4 text-xs dark:border-neutral-800 dark:bg-[#141414]">
                      <p className="text-[10px] font-bold uppercase tracking-wider text-neutral-500">
                        Candidate Profile
                      </p>
                      <p className="mt-1 font-bold text-black dark:text-white">
                        {fullName.trim() || defaultName}
                      </p>
                      <p className="mt-0.5 text-neutral-600 dark:text-neutral-400">
                        {CATEGORY_LABELS[candidateCategory]} • {EXPERIENCE_LABELS[experienceLevel]}
                      </p>
                      {currentCity && (
                        <p className="mt-0.5 text-neutral-600 dark:text-neutral-400">City: {currentCity}</p>
                      )}
                      {preferredCareerDomain && (
                        <p className="mt-0.5 text-neutral-600 dark:text-neutral-400">
                          Domain: {preferredCareerDomain}
                        </p>
                      )}
                      <p className="mt-1 text-[11px] font-semibold text-black dark:text-white">
                        Safety Mode: {ageBand === 'adult_18_plus' ? '18+ Adult Candidate' : 'Under 18 (Youth-Safe Private)'}
                      </p>
                    </div>

                    <div className="rounded-xl border border-neutral-200 bg-neutral-50 p-4 text-xs dark:border-neutral-800 dark:bg-[#141414]">
                      <p className="text-[10px] font-bold uppercase tracking-wider text-neutral-500">
                        Opportunity Preferences
                      </p>
                      <p className="mt-1 font-bold text-black dark:text-white">
                        {opportunityTypes.length} opportunity type(s) selected
                      </p>
                      <p className="mt-0.5 text-neutral-600 dark:text-neutral-400">
                        Work Modes: {workModes.map((m) => WORK_MODE_LABELS[m]).join(', ') || 'Any'}
                      </p>
                      <p className="mt-0.5 text-neutral-600 dark:text-neutral-400">
                        Schedule: {WORK_SCHEDULE_LABELS[workSchedule]}
                      </p>
                      {locationsText.trim() && (
                        <p className="mt-0.5 text-neutral-600 dark:text-neutral-400">
                          Locations: {locationsText.trim()}
                        </p>
                      )}
                    </div>

                    <div className="rounded-xl border border-neutral-200 bg-neutral-50 p-4 text-xs dark:border-neutral-800 dark:bg-[#141414]">
                      <p className="text-[10px] font-bold uppercase tracking-wider text-neutral-500">
                        Private Resume &amp; Skills
                      </p>
                      <p className="mt-1 font-bold text-black dark:text-white">
                        {activeResume ? activeResume.originalFilename : 'No resume uploaded (optional)'}
                      </p>
                      <p className="mt-0.5 text-neutral-600 dark:text-neutral-400">
                        {skills.length} total skill(s) ({aiInferredSkills.length} awaiting review)
                      </p>
                    </div>

                    <div className="rounded-xl border border-neutral-200 bg-neutral-50 p-4 text-xs dark:border-neutral-800 dark:bg-[#141414]">
                      <p className="text-[10px] font-bold uppercase tracking-wider text-neutral-500">
                        AI Career Roles
                      </p>
                      <p className="mt-1 font-bold text-black dark:text-white">
                        {approvedRoles.length} approved role(s) of {roles.length} generated
                      </p>
                      {approvedRoles.length > 0 && (
                        <p className="mt-0.5 truncate text-neutral-600 dark:text-neutral-400">
                          {approvedRoles.map((r) => r.customTitle || r.roleTitle).join(', ')}
                        </p>
                      )}
                    </div>
                  </div>
                </div>
              )}
            </>
          )}
        </div>

        {/* FOOTER */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-neutral-200 bg-neutral-50 px-5 py-3.5 dark:border-neutral-800 dark:bg-[#111111] sm:px-6">
          <div className="flex items-center gap-2">
            {step > 1 && (
              <button
                type="button"
                disabled={saving}
                onClick={() => setStep((s) => Math.max(1, s - 1))}
                className="inline-flex items-center gap-1 rounded-lg border border-neutral-300 bg-white px-3.5 py-2 text-xs font-bold text-black hover:border-black disabled:opacity-50 dark:border-neutral-700 dark:bg-black dark:text-white dark:hover:border-white"
              >
                <ArrowLeft className="h-3.5 w-3.5" /> Back
              </button>
            )}
            <button
              type="button"
              disabled={saving || initializing}
              onClick={() => void persistProgress(step, true)}
              className="rounded-lg border border-neutral-300 bg-white px-3.5 py-2 text-xs font-semibold text-neutral-700 hover:border-black hover:text-black disabled:opacity-50 dark:border-neutral-700 dark:bg-black dark:text-neutral-300 dark:hover:border-white dark:hover:text-white"
            >
              Save &amp; Resume Later
            </button>
          </div>

          <div className="flex items-center gap-2">
            {step < 6 ? (
              <button
                type="button"
                disabled={saving || initializing}
                onClick={() => void persistProgress(step + 1)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-black px-5 py-2 text-xs font-bold text-white hover:bg-neutral-800 disabled:opacity-50 dark:bg-white dark:text-black dark:hover:bg-neutral-200"
              >
                {saving ? 'Saving…' : 'Save & Continue'}
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            ) : (
              <button
                type="button"
                disabled={saving || initializing}
                onClick={() => void handleCompleteOnboarding()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-black px-5 py-2 text-xs font-bold text-white hover:bg-neutral-800 disabled:opacity-50 dark:bg-white dark:text-black dark:hover:bg-neutral-200"
              >
                {saving ? 'Launching…' : 'Complete Onboarding & Launch'}
                <CheckCircle2 className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
