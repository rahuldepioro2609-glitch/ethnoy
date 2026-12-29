/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { Suspense, lazy, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Award,
  BarChart3,
  BookOpen,
  Bot,
  Building2,
  CalendarDays,
  CalendarCheck,
  CheckCircle2,
  ChevronDown,
  ClipboardCheck,
  Cloud,
  Globe,
  Megaphone,
  ClipboardList,
  CreditCard,
  Download,
  Eye,
  EyeOff,
  FileText,
  FolderOpen,
  Factory,
  GraduationCap,
  HeartHandshake,
  HeartPulse,
  Home,
  Landmark,
  LifeBuoy,
  LayoutDashboard,
  LockKeyhole,
  LogOut,
  Mail,
  Menu,
  Phone,
  PlusCircle,
  RefreshCw,
  Search,
  Send,
  Settings,
  ShieldCheck,
  Store,
  Upload,
  UserRound,
  Video,
  Wallet,
  X,
  type LucideIcon,
} from 'lucide-react';
import { ApiError, apiRequest, apiRequestWithMeta } from '../api';
import { VerificationStep } from './VerificationStep';
import { AdminMfaChallenge } from './AdminMfaChallenge';
import { AdminMfaEnrollment } from './AdminMfaEnrollment';
import { adminMfaStartStatus } from '../utils/adminMfa';
import { StudentAuthPanel } from './StudentAuthPanel';
import { StudentGoogleLinkCard } from './StudentGoogleLinkCard';
import { emailOnlyVerification, googleNotice, isChallenge, signInAvailable, unavailableMessage, verificationMessage, type ProviderStatus, type VerificationChallengeView } from '../utils/authVerification';
import { formatPaperLanguageLabel } from '../utils/onlineExamTranslations';
import type { ExamItem } from '../data/portalData';
import { BrandLogo } from './BrandLogo';
import { useLanguage } from '../utils/languageContext';
import { NO_LINKED_APPLICATIONS_MESSAGE } from '../utils/candidateDashboard';
import type { DisclosedSurfaceHostnames } from '../utils/surfaceNavigation';
import { describeOnlineExamAttempt } from '../utils/onlineExamDashboard';
import { adminPermissions, canLoadAdminSection, canSeeAdminTab, SUPER_ADMIN_ONLY_TEXT, withdrawalPaymentState } from '../utils/adminPermissions';
import { DashboardSectionLoader, getDashboardSectionContentState, type DashboardSectionStatusMap } from '../utils/dashboardData';
import { PendingInstitutionSubmission } from './PendingInstitutionSubmission';
import { CategoryDashboardOverview } from './workspace/CategoryDashboardOverview';
import { CategorySectionBanner } from './workspace/CategorySectionBanner';
import { ORG_TYPE_BY_CODE, type OrgTypeCode } from '../utils/websiteBuilder';
import { CANDIDATE_REDIRECT_INTENT_KEY, parseStoredCandidateRedirectIntent, resolveCandidateRedirectDestination } from '../utils/candidateRedirect';
import type { SubscriptionStatus } from '../utils/subscription';
import { NotificationBell } from './NotificationBell';
import type { InstituteAdvancedSectionId } from './InstituteAdvancedSection';
import { savePortalHintInBrowser } from '../utils/portalHint';
import { ErrorState, LoadingState } from './ui';
import { currentDateInTimeZone, DEFAULT_EXAM_TIME_ZONE, getDateOnlyParts, isRegistrationOpen } from '../utils/examSchedule';
import { DOC_UTILITY_TOOL_META, type DocUtilityConversionKind } from '../utils/docUtility';
import { MARKETING_CHANNELS, type MarketingChannelId } from './ngo/marketingChannels';
import { NgoSidebarPromoBox } from './ngo/NgoSidebarPromoBox';
import { InstituteDashboardHeader } from './workspace/InstituteDashboardHeader';

const OnlineExamRunner = lazy(() => import('./OnlineExamRunner').then((m) => ({ default: m.OnlineExamRunner })));
const ExamApplyModal = lazy(() => import('./ExamApplyModal').then((m) => ({ default: m.ExamApplyModal })));
const InstitutionDocumentManagement = lazy(() => import('./InstitutionDocumentManagement').then((m) => ({ default: m.InstitutionDocumentManagement })));
const PlatformStaffAdminPanel = lazy(() => import('./staff/PlatformStaffAdminPanel').then((m) => ({ default: m.PlatformStaffAdminPanel })));
const StaffRolesSection = lazy(() => import('./staff/roles/StaffRolesSection').then((m) => ({ default: m.StaffRolesSection })));
const InstituteVerificationPanel = lazy(() => import('./admin/InstituteVerificationPanel').then((m) => ({ default: m.InstituteVerificationPanel })));
const AuditLogPanel = lazy(() => import('./admin/AuditLogPanel').then((m) => ({ default: m.AuditLogPanel })));
const MeritListPanel = lazy(() => import('./admin/MeritListPanel').then((m) => ({ default: m.MeritListPanel })));
const InstituteWorkspaceReviewPanel = lazy(() => import('./admin/InstituteWorkspaceReviewPanel').then((m) => ({ default: m.InstituteWorkspaceReviewPanel })));
const QuestionReviewPanel = lazy(() => import('./admin/QuestionReviewPanel').then((m) => ({ default: m.QuestionReviewPanel })));
const RecordReviewPanel = lazy(() => import('./admin/RecordReviewPanel').then((m) => ({ default: m.RecordReviewPanel })));
const ExamManagementPanel = lazy(() => import('./workspace/ExamManagementPanel').then((m) => ({ default: m.ExamManagementPanel })));
const MyInstituteSection = lazy(() => import('./workspace/profile/MyInstituteSection').then((m) => ({ default: m.MyInstituteSection })));
const MyWebsiteSection = lazy(() => import('./workspace/website/MyWebsiteSection').then((m) => ({ default: m.MyWebsiteSection })));
const WebsitePublishRequestSection = lazy(() => import('./workspace/website/WebsitePublishRequestSection').then((m) => ({ default: m.WebsitePublishRequestSection })));
const StudentProfilePanel = lazy(() => import('./StudentProfilePanel').then((m) => ({ default: m.StudentProfilePanel })));
const NgoAdminPortal = lazy(() => import('./ngo/NgoAdminPortal').then((m) => ({ default: m.NgoAdminPortal })));
const NgoErpPortal = lazy(() => import('./ngo/NgoErpPortal').then((m) => ({ default: m.NgoErpPortal })));
const NgoFinanceAnalyticsDashboard = lazy(() => import('./ngo/NgoFinanceAnalyticsDashboard').then((m) => ({ default: m.NgoFinanceAnalyticsDashboard })));
const NgoCloudStorageSection = lazy(() => import('./ngo/NgoCloudStorageSection').then((m) => ({ default: m.NgoCloudStorageSection })));
const NgoMarketingServicesSection = lazy(() => import('./ngo/NgoMarketingServicesSection').then((m) => ({ default: m.NgoMarketingServicesSection })));
const NgoEltnoyServicesMarketplace = lazy(() => import('./ngo/NgoEltnoyServicesMarketplace').then((m) => ({ default: m.NgoEltnoyServicesMarketplace })));
const EltnoyAiChatbox = lazy(() => import('./ngo/EltnoyAiChatbox').then((m) => ({ default: m.EltnoyAiChatbox })));
const OrganizationCategoryPortal = lazy(() => import('./workspace/OrganizationCategoryPortal').then((m) => ({ default: m.OrganizationCategoryPortal })));
const LiveEClassDashboardSection = lazy(() => import('./workspace/LiveEClassDashboardSection').then((m) => ({ default: m.LiveEClassDashboardSection })));
const DocUtilitySection = lazy(() => import('./workspace/DocUtilitySection').then((m) => ({ default: m.DocUtilitySection })));
const CsrFundingApplicationSection = lazy(() => import('./workspace/CsrFundingApplicationSection').then((m) => ({ default: m.CsrFundingApplicationSection })));
const LaunchScholarshipJobSection = lazy(() => import('./workspace/LaunchScholarshipJobSection').then((m) => ({ default: m.LaunchScholarshipJobSection })));
const SharedErpLmsPortal = lazy(() => import('./workspace/SharedErpLmsPortal').then((m) => ({ default: m.SharedErpLmsPortal })));
const CategoryReportsSection = lazy(() => import('./workspace/CategoryReportsSection').then((m) => ({ default: m.CategoryReportsSection })));
const SubscriptionPaymentsSection = lazy(() => import('./workspace/subscription/SubscriptionPaymentsSection').then((m) => ({ default: m.SubscriptionPaymentsSection })));
const ProfileRequestQueue = lazy(() => import('./admin/ProfileRequestQueue').then((m) => ({ default: m.ProfileRequestQueue })));
const WebsiteQueue = lazy(() => import('./admin/WebsiteQueue').then((m) => ({ default: m.WebsiteQueue })));
const SubscriptionPaymentsQueue = lazy(() => import('./admin/SubscriptionPaymentsQueue').then((m) => ({ default: m.SubscriptionPaymentsQueue })));
const RegistrationReviewPanel = lazy(() => import('./admin/RegistrationReviewPanel').then((m) => ({ default: m.RegistrationReviewPanel })));
const SuperAdminInstituteHubPanel = lazy(() => import('./admin/SuperAdminInstituteHubPanel').then((m) => ({ default: m.SuperAdminInstituteHubPanel })));
const SuperAdminEltnoyWalletPanel = lazy(() => import('./admin/SuperAdminEltnoyWalletPanel').then((m) => ({ default: m.SuperAdminEltnoyWalletPanel })));
const SuperAdminMcqCastPanel = lazy(() => import('./admin/SuperAdminMcqCastPanel').then((m) => ({ default: m.SuperAdminMcqCastPanel })));
const BalaTalentAuthoringConsole = lazy(() => import('../modules/balatalent/BalaTalentAuthoringConsole').then((m) => ({ default: m.BalaTalentAuthoringConsole })));
const SuperAdminRevenueAdsPanel = lazy(() => import('./admin/SuperAdminRevenueAdsPanel').then((m) => ({ default: m.SuperAdminRevenueAdsPanel })));
const SuperAdminLaunchApprovalPanel = lazy(() => import('./admin/SuperAdminLaunchApprovalPanel').then((m) => ({ default: m.SuperAdminLaunchApprovalPanel })));
const MarketingEnquiryRegisterPanel = lazy(() => import('./admin/MarketingEnquiryRegisterPanel').then((m) => ({ default: m.MarketingEnquiryRegisterPanel })));
const SuperAdminDemoCrmPanel = lazy(() => import('./admin/SuperAdminDemoCrmPanel').then((m) => ({ default: m.SuperAdminDemoCrmPanel })));
const SettingsSupportSection = lazy(() => import('./workspace/settings/SettingsSupportSection').then((m) => ({ default: m.SettingsSupportSection })));
const InstituteSupportQueue = lazy(() => import('./admin/InstituteSupportQueue').then((m) => ({ default: m.InstituteSupportQueue })));
const PaymentsFeesPanel = lazy(() => import('./workspace/PaymentsFeesPanel').then((m) => ({ default: m.PaymentsFeesPanel })));
const TrainingPanel = lazy(() => import('./workspace/TrainingPanel').then((m) => ({ default: m.TrainingPanel })));
const InstituteAdvancedSection = lazy(() => import('./InstituteAdvancedSection').then((m) => ({ default: m.InstituteAdvancedSection })));
const InstituteExamOperations = lazy(() => import('./InstituteExamOperations').then((m) => ({ default: m.InstituteExamOperations })));
const InstituteRegistrationWizard = lazy(() => import('./InstituteRegistrationWizard').then((m) => ({ default: m.InstituteRegistrationWizard })));

const PanelLoadingFallback = (
  <div className="grid min-h-[240px] place-items-center rounded-2xl border border-slate-200 bg-white p-8 text-sm font-semibold text-slate-600 shadow-xs">
    Loading workspace section…
  </div>
);

export type PortalRole = 'candidate' | 'center' | 'official';

export interface PortalUser {
  name: string;
  id: string;
  role: PortalRole;
  isSuperAdmin: boolean;
}

const roleDetails: Record<PortalRole, { title: string; subtitle: string; label: string; icon: typeof UserRound; accent: string }> = {
  candidate: {
    title: 'Student Login',
    subtitle: 'Access your applications, admit card and examination results.',
    label: 'Candidate',
    icon: GraduationCap,
    accent: 'emerald',
  },
  center: {
    title: 'Organisation Login',
    subtitle: 'Manage candidate check-ins, organisation forms, profile requests and wallet withdrawals.',
    label: 'Organisation',
    icon: Building2,
    accent: 'purple',
  },
  official: {
    title: 'Super Admin Login',
    subtitle: 'Manage applications, helpdesk tickets and published results.',
    label: 'Portal Official',
    icon: ShieldCheck,
    accent: 'blue',
  },
};

const dashboardTheme: Record<PortalRole, { shell: string; header: string; eyebrow: string; description: string }> = {
  candidate: {
    shell: 'bg-eltnoy-surface-muted',
    header: 'from-brand-950 via-brand-900 to-eltnoy-navy-800',
    eyebrow: 'Student workspace',
    description: 'Track your exam applications, admit card, results, and practice history.',
  },
  center: {
    shell: 'bg-eltnoy-surface-muted',
    header: 'from-brand-950 via-brand-900 to-eltnoy-navy-800',
    eyebrow: 'Organisation workspace',
    description: 'Manage candidate check-ins, submit public form listings, request profile changes, and track wallet activity.',
  },
  official: {
    shell: 'bg-eltnoy-surface-muted',
    header: 'from-brand-950 via-brand-900 to-eltnoy-navy-800',
    eyebrow: 'Super Admin control panel',
    description: 'Manage exam publication, organisation approvals, applications, support, and results.',
  },
};

const accentClasses: Record<string, { panel: string; button: string }> = {
  emerald: { panel: 'bg-brand-700', button: 'bg-brand-700' },
  sky: { panel: 'bg-sky-700', button: 'bg-sky-700' },
  purple: {
    panel: 'bg-gradient-to-br from-[#240B5C] via-[#3F168D] to-[#5B21B6]',
    button: 'bg-gradient-to-r from-[#5B21B6] to-[#6D28D9]',
  },
  blue: { panel: 'bg-blue-800', button: 'bg-blue-800' },
};

const rolePath: Record<PortalRole, string> = {
  candidate: '/login/candidate',
  center: '/login/center',
  official: '/login/official',
};

const StudentEmailContactPanel: React.FC = () => {
  const [email, setEmail] = useState('');
  const [verifiedEmail, setVerifiedEmail] = useState<string | null>(null);
  const [challenge, setChallenge] = useState<VerificationChallengeView | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = async () => {
    try {
      const result = await apiRequest<{ email: string | null }>('/api/auth/student/email');
      setVerifiedEmail(result.email);
      if (result.email) setEmail(result.email);
    } catch {
      setError('Could not load your verified email address. Please refresh and try again.');
    }
  };

  useEffect(() => { void load(); }, []);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const result = (await apiRequestWithMeta<Record<string, unknown>>('/api/auth/student/email', {
        method: 'POST', body: JSON.stringify({ email: email.trim() }),
      })).data;
      if (isChallenge(result)) setChallenge(result);
      else if (result.status === 'already_verified') setVerifiedEmail(String(result.email));
      else setError('The server did not start email verification. Please try again.');
    } catch (caught) {
      setError(caught instanceof ApiError ? verificationMessage(caught.code, caught.message) : 'Could not start email verification. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="mt-5 rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
      {challenge ? (
        <VerificationStep
          challenge={challenge}
          onSignedIn={() => setChallenge(null)}
          onContactsVerified={() => { setChallenge(null); void load(); }}
          onRestart={(message) => { setChallenge(null); setError(message); }}
        />
      ) : (
        <>
          <h2 className="text-lg font-extrabold text-eltnoy-navy-800">Student email</h2>
          <p className="mt-1 text-sm text-slate-600">{verifiedEmail ? `Verified: ${verifiedEmail}` : 'Add an email address and verify the code we send to it.'}</p>
          <form onSubmit={(event) => void submit(event)} className="mt-4 flex flex-col gap-3 sm:flex-row">
            <label className="sr-only" htmlFor="student-contact-email">Email address</label>
            <input id="student-contact-email" type="email" autoComplete="email" required maxLength={254} value={email} onChange={(event) => setEmail(event.target.value)} placeholder="Email address" className="min-w-0 flex-1 rounded-lg border border-slate-300 px-3 py-2.5 text-sm" />
            <button type="submit" disabled={busy || !email.trim()} className="rounded-lg bg-brand-700 px-4 py-2.5 text-sm font-bold text-white disabled:opacity-60">{busy ? 'Please wait…' : verifiedEmail ? 'Change email' : 'Send verification code'}</button>
          </form>
          {error && <p role="alert" className="mt-3 text-sm text-rose-700">{error}</p>}
        </>
      )}
    </section>
  );
};

interface RoleLoginPageProps {
  role?: PortalRole;
  surfaceHostnames?: DisclosedSurfaceHostnames | null;
  initialNotice?: string | null;
  onBack: () => void;
  onLogin: (user: PortalUser) => void;
}

export const RoleLoginPage: React.FC<RoleLoginPageProps> = ({ role, surfaceHostnames, initialNotice, onBack, onLogin }) => {
  const { t } = useLanguage();
  const [loginId, setLoginId] = useState('');
  const [fullName, setFullName] = useState('');
  const [contactEmail, setContactEmail] = useState('');
  const [registrationNumber, setRegistrationNumber] = useState('');
  const [registeredAddress, setRegisteredAddress] = useState('');
  const [website, setWebsite] = useState('');
  const [password, setPassword] = useState('');
  const [isPasswordVisible, setIsPasswordVisible] = useState(false);
  const [isResubmitting, setIsResubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isRegistering, setIsRegistering] = useState(false);
  const [showSubmissionAccess, setShowSubmissionAccess] = useState(false);
  const [submissionAccessMessage, setSubmissionAccessMessage] = useState('');
  // AUTH-1: server-reported provider availability and an in-progress verification (server-started only).
  const [mobile, setMobile] = useState('');
  const [providers, setProviders] = useState<ProviderStatus | null>(null);
  const [verification, setVerification] = useState<VerificationChallengeView | null>(null);
  // AUTH C1.9.2: Official / Super Admin authenticator step (shown only after the server's 202 mfa_required).
  const [adminMfaPending, setAdminMfaPending] = useState(false);
  const [adminMfaEnrolmentPending, setAdminMfaEnrolmentPending] = useState(false);
  // Organisation Forgot Password (3-step email OTP flow)
  const [isForgotPassword, setIsForgotPassword] = useState(false);
  const [resetStep, setResetStep] = useState<'request' | 'verify' | 'confirm'>('request');
  const [resetIdentifier, setResetIdentifier] = useState('');
  const [resetId, setResetId] = useState('');
  const [resetToken, setResetToken] = useState('');
  const [resetMaskedEmail, setResetMaskedEmail] = useState('');
  const [resetOtp, setResetOtp] = useState('');
  const [resetNewPassword, setResetNewPassword] = useState('');
  const [resetConfirmPassword, setResetConfirmPassword] = useState('');
  const [isResetPasswordVisible, setIsResetPasswordVisible] = useState(false);
  const [resetBusy, setResetBusy] = useState(false);
  const [resetError, setResetError] = useState<string | null>(null);
  const [resetMessage, setResetMessage] = useState<string | null>(null);

  useEffect(() => {
    if (role !== 'candidate' && role !== 'center') return;
    let cancelled = false;
    const closed = { available: false, reason: null };
    apiRequestWithMeta<ProviderStatus>('/api/auth/providers')
      .then(({ data }) => { if (!cancelled) setProviders(data); })
      .catch(() => { if (!cancelled) setProviders({ sms: closed, email: closed, google: closed }); });
    const notice = googleNotice(window.location.search);
    if (notice) setError(notice);
    if (role === 'candidate' && new URLSearchParams(window.location.search).get('verification') === 'pending') {
      apiRequestWithMeta<VerificationChallengeView>('/api/auth/verification')
        .then(({ data }) => { if (!cancelled && isChallenge(data)) setVerification(data); })
        .catch(() => undefined);
    }
    return () => { cancelled = true; };
  }, [role]);

  const describeError = (caught: unknown, fallback: string) => (caught instanceof ApiError
    ? verificationMessage(caught.code, caught.message)
    : caught instanceof Error ? caught.message : fallback);

  /** After the SERVER reports a verified session, confirm it through /api/auth/me as before. */
  const finishVerifiedSignIn = async () => {
    try {
      const { user } = await apiRequest<{
        user: { id: string; loginId: string; name: string; role: PortalRole; isSuperAdmin: boolean };
      }>('/api/auth/me');
      setVerification(null);
      setAdminMfaPending(false);
      setAdminMfaEnrolmentPending(false);
      onLogin({ id: user.loginId, name: user.name, role: user.role, isSuperAdmin: user.isSuperAdmin });
    } catch (caught) {
      setVerification(null);
      setAdminMfaPending(false);
      setError(describeError(caught, 'Sign in failed. Please try again.'));
    }
  };

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!role) return;
    setError(null);
    setIsSubmitting(true);
    try {
      const result = await apiRequestWithMeta<Record<string, unknown>>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ loginId: loginId.trim(), password, role }),
      });
      // AUTH-1: Students (and Institutes still verifying contacts) get a verification step, not a session.
      if (result.status === 202 && isChallenge(result.data)) {
        setPassword('');
        setVerification(result.data);
        return;
      }
      // AUTH C1.9.2: an Official's password never yields a session. The server answers 202 and either
      // started an authenticator challenge (its cookie is HttpOnly; nothing is read here) or reports that
      // no authenticator is set up (enrolment is not available in the portal yet).
      if (role === 'official' && result.status === 202) {
        setPassword('');
        const start = adminMfaStartStatus(result.data);
        if (start === 'mfa_required') setAdminMfaPending(true);
        else if (start === 'mfa_enrolment_required') setAdminMfaEnrolmentPending(true);
        else setError('Sign in failed. Please try again.');
        return;
      }
      // Verify the session was durably persisted before updating UI state.
      const { user } = await apiRequest<{
        user: { id: string; loginId: string; name: string; role: PortalRole; isSuperAdmin: boolean };
      }>('/api/auth/me');
      onLogin({ id: user.loginId, name: user.name, role: user.role, isSuperAdmin: user.isSuperAdmin });
    } catch (loginError) {
      setError(describeError(loginError, 'Sign in failed. Please try again.'));
    } finally {
      setIsSubmitting(false);
    }
  };

  const register = async (event: React.FormEvent) => {
    event.preventDefault();
    // Students register in StudentAuthPanel; this form serves Institutes only.
    if (role !== 'center') return;
    setError(null);
    setMessage(null);
    setIsSubmitting(true);
    try {
      const { message: registrationMessage, verification: started } = await apiRequest<{ message: string; verification?: unknown }>('/api/center/register', {
        method: 'POST',
        body: JSON.stringify({
          loginId: loginId.trim(),
          name: fullName.trim(),
          contactEmail: contactEmail.trim(),
          contactMobile: mobile.trim(),
          registrationNumber: registrationNumber.trim(),
          registeredAddress: registeredAddress.trim(),
          website: website.trim(),
          password,
        }),
      });
      setSubmissionAccessMessage(registrationMessage);
      setShowSubmissionAccess(true);
      setPassword('');
      if (isChallenge(started)) setVerification(started);
    } catch (registrationError) {
      setError(describeError(registrationError, 'Could not submit registration.'));
    } finally {
      setIsSubmitting(false);
    }
  };

  const resubmitInstitute = async (event: React.FormEvent) => {
    event.preventDefault();
    if (role !== 'center') return;
    setError(null);
    setMessage(null);
    setIsSubmitting(true);
    try {
      const { message: resubmissionMessage, submissionReference } = await apiRequest<{
        message: string;
        submissionReference: string;
      }>('/api/center/resubmit', {
        method: 'POST',
        body: JSON.stringify({
          loginId: loginId.trim(),
          password,
          name: fullName.trim(),
          contactEmail: contactEmail.trim(),
          registrationNumber: registrationNumber.trim(),
          registeredAddress: registeredAddress.trim(),
          website: website.trim(),
        }),
      });
      setSubmissionAccessMessage(`${resubmissionMessage} Reference: ${submissionReference}`);
      setPassword('');
      setIsResubmitting(false);
      setIsRegistering(false);
      setShowSubmissionAccess(true);
    } catch (resubmissionError) {
      setError(resubmissionError instanceof Error ? resubmissionError.message : 'Could not resubmit organisation details.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const startInstituteResubmission = () => {
    setIsRegistering(true);
    setIsResubmitting(true);
    setIsPasswordVisible(false);
    setError(null);
    setMessage(null);
  };

  const changeRegistrationMode = (enabled: boolean) => {
    setShowSubmissionAccess(false);
    setIsRegistering(enabled);
    setIsResubmitting(false);
    setIsForgotPassword(false);
    setIsPasswordVisible(false);
    setError(null);
    setMessage(null);
  };

  const openOrgForgotPassword = () => {
    setIsForgotPassword(true);
    setResetStep('request');
    setResetIdentifier(loginId.trim());
    setResetId('');
    setResetToken('');
    setResetMaskedEmail('');
    setResetOtp('');
    setResetNewPassword('');
    setResetConfirmPassword('');
    setIsResetPasswordVisible(false);
    setResetError(null);
    setResetMessage(null);
    setError(null);
    setMessage(null);
  };

  const closeOrgForgotPassword = () => {
    setIsForgotPassword(false);
    setResetError(null);
    setResetMessage(null);
  };

  const submitOrgResetStart = async (event: React.FormEvent) => {
    event.preventDefault();
    setResetError(null);
    setResetMessage(null);
    setResetBusy(true);
    try {
      const data = await apiRequest<{ resetId: string; maskedEmail: string; message?: string }>('/api/auth/password-reset/start', {
        method: 'POST',
        body: JSON.stringify({ identifier: resetIdentifier.trim() }),
      });
      setResetId(data.resetId);
      setResetMaskedEmail(data.maskedEmail);
      setResetStep('verify');
      setResetMessage(data.message || `A 6-digit verification code was sent to ${data.maskedEmail}.`);
    } catch (caught) {
      setResetError(describeError(caught, 'Could not send password reset code. Please check your email or Organisation ID.'));
    } finally {
      setResetBusy(false);
    }
  };

  const submitOrgResetVerify = async (event: React.FormEvent) => {
    event.preventDefault();
    setResetError(null);
    setResetMessage(null);
    setResetBusy(true);
    try {
      const data = await apiRequest<{ ok: boolean; resetToken: string; message?: string }>('/api/auth/password-reset/verify', {
        method: 'POST',
        body: JSON.stringify({ resetId, otpCode: resetOtp.trim() }),
      });
      setResetToken(data.resetToken);
      setResetStep('confirm');
      setResetMessage(data.message || 'Code verified. Set your new password below.');
    } catch (caught) {
      setResetError(describeError(caught, 'Invalid or expired verification code.'));
    } finally {
      setResetBusy(false);
    }
  };

  const submitOrgResetConfirm = async (event: React.FormEvent) => {
    event.preventDefault();
    setResetError(null);
    setResetMessage(null);
    if (resetNewPassword.length < 12) {
      setResetError('New password must be at least 12 characters long.');
      return;
    }
    if (resetNewPassword !== resetConfirmPassword) {
      setResetError('Passwords do not match. Please re-enter carefully.');
      return;
    }
    setResetBusy(true);
    try {
      const data = await apiRequest<{ ok: boolean; message?: string }>('/api/auth/password-reset/confirm', {
        method: 'POST',
        body: JSON.stringify({ resetId, resetToken, newPassword: resetNewPassword }),
      });
      if (!loginId.trim() && resetIdentifier.trim()) {
        setLoginId(resetIdentifier.trim());
      }
      setIsForgotPassword(false);
      setResetNewPassword('');
      setResetConfirmPassword('');
      setResetOtp('');
      setMessage(data.message || 'Password updated successfully. Sign in with your new password.');
    } catch (caught) {
      setResetError(describeError(caught, 'Could not update password. Please restart the reset flow.'));
    } finally {
      setResetBusy(false);
    }
  };

  const detail = role ? roleDetails[role] : null;
  const Icon = detail?.icon ?? GraduationCap;
  const accent = accentClasses[detail?.accent ?? 'emerald'];

  if (role === 'center' && isRegistering && !isResubmitting && !verification && !showSubmissionAccess) {
    return (
      <Suspense fallback={PanelLoadingFallback}>
        <InstituteRegistrationWizard
          onInstituteLogin={() => changeRegistrationMode(false)}
          onSubmitted={(registrationMessage, started) => {
            setSubmissionAccessMessage(registrationMessage);
            setShowSubmissionAccess(true);
            setPassword('');
            if (isChallenge(started)) setVerification(started);
          }}
        />
      </Suspense>
    );
  }

  return (
    <main className={`min-h-screen text-slate-900 ${role === 'center' ? 'bg-[#F3F0FA]' : 'bg-eltnoy-surface-muted'}`}>
      <header className="border-b border-purple-100/80 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-5 py-2.5">
          <div className="flex items-center gap-3">
            <BrandLogo />
          </div>
          <button onClick={onBack} className="flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-semibold text-[#231059] hover:bg-purple-50">
            <ArrowLeft className="h-4 w-4" /> {t('Home')}
          </button>
        </div>
      </header>

      <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 sm:py-14">
        {!role ? (
          <>
            <div className="mx-auto mb-9 max-w-2xl text-center">
              <p className="text-sm font-bold uppercase tracking-[0.2em] text-brand-700">{t('Secure access')}</p>
              <h1 className="mt-2 text-3xl font-black text-eltnoy-navy-800 sm:text-4xl">{t('Choose your portal')}</h1>
              <p className="mt-3 text-slate-600">{t('Select the account type shown on your ELTNOY credentials.')}</p>
            </div>
            {surfaceHostnames?.exam && surfaceHostnames.institution ? (
              <div className="grid gap-5 md:grid-cols-2">
                {(['candidate', 'center'] as const).map((item) => {
                  const itemDetail = roleDetails[item];
                  const RoleIcon = itemDetail.icon;
                  const colorClass = item === 'candidate' ? 'bg-brand-600' : 'bg-gradient-to-br from-[#3F168D] to-[#6D28D9]';
                  const targetSurface = item === 'candidate' ? 'exam' : 'institution';
                  const href = `${window.location.protocol}//${surfaceHostnames[targetSurface]}${rolePath[item]}`;
                  return (
                    <a key={item} href={href} className="group rounded-2xl border border-slate-200 bg-white p-7 shadow-sm transition hover:-translate-y-1 hover:shadow-lg">
                      <div className={`mb-5 inline-flex rounded-xl p-3 text-white ${colorClass}`}><RoleIcon className="h-7 w-7" /></div>
                      <h2 className="text-xl font-extrabold text-eltnoy-navy-800">{t(itemDetail.title)}</h2>
                      <p className="mt-2 min-h-12 text-sm leading-6 text-slate-600">{t(itemDetail.subtitle)}</p>
                      <span className="mt-6 inline-flex items-center gap-2 text-sm font-bold text-brand-700">{t('Continue to login')} <ArrowRight className="h-4 w-4 transition group-hover:translate-x-1" /></span>
                    </a>
                  );
                })}
              </div>
            ) : (
              <p role="status" className="mx-auto max-w-xl rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
                {t('Secure portal links are loading. If this continues, refresh the page.')}
              </p>
            )}
          </>
        ) : (
          <div className={`mx-auto grid overflow-hidden rounded-3xl bg-white shadow-2xl ${role === 'center' ? 'max-w-5xl border border-purple-100 md:grid-cols-[0.95fr_1.05fr]' : 'max-w-4xl md:grid-cols-[0.9fr_1.1fr]'}`}>
            <section className={`relative flex min-h-64 flex-col justify-between overflow-hidden ${accent.panel} p-8 text-white sm:p-10`}>
              {role === 'center' && (
                <div className="pointer-events-none absolute -right-16 -top-16 h-56 w-56 rounded-full bg-purple-400/20 blur-3xl" aria-hidden="true" />
              )}
              <div className="relative z-10">
                <div className={role === 'center' ? 'inline-flex h-13 w-13 items-center justify-center rounded-2xl bg-white text-[#4C1D95] shadow-md' : 'inline-flex rounded-2xl bg-white/15 p-3'}>
                  <Icon className={role === 'center' ? 'h-7 w-7' : 'h-8 w-8'} />
                </div>
                <p className={`mt-7 text-xs font-extrabold uppercase tracking-[0.2em] ${role === 'center' ? 'text-purple-200/90' : 'text-white/75'}`}>{detail?.label}</p>
                <h1 className="mt-2 text-3xl font-black tracking-tight">{detail?.title}</h1>
                <p className="mt-3 max-w-sm text-sm leading-6 text-white/85">{detail?.subtitle}</p>
                {role === 'center' && <div className="mt-5 h-1.5 w-16 rounded-full bg-emerald-400" />}
                {role === 'center' && (
                  <div className="relative mt-6 overflow-hidden rounded-2xl border border-white/20 bg-purple-950/40 shadow-xl">
                    <img
                      src="/assets/gallery-classroom.jpg"
                      alt="Organisation portal workspace"
                      className="h-48 w-full object-cover object-top"
                    />
                    <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#240B5C]/80 via-transparent to-[#240B5C]/25" />
                  </div>
                )}
              </div>
              <p className="relative z-10 mt-6 text-xs font-medium italic text-white/85">{t('Your Future, Our Mission')}</p>
            </section>
            <section className="p-7 sm:p-10">
              {initialNotice && (
                <div role="status" className="mb-5 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm font-medium text-amber-900">
                  {initialNotice}
                </div>
              )}
              {verification ? (
                <VerificationStep
                  challenge={verification}
                  onSignedIn={() => void finishVerifiedSignIn()}
                  onContactsVerified={(verifiedMessage) => {
                    setVerification(null);
                    setShowSubmissionAccess(false);
                    setIsRegistering(false);
                    setMessage(verifiedMessage);
                  }}
                  onRestart={(restartMessage) => {
                    setVerification(null);
                    setError(restartMessage);
                  }}
                />
              ) : role === 'official' && adminMfaPending ? (
                <AdminMfaChallenge
                  buttonClass={accent.button}
                  onSignedIn={() => void finishVerifiedSignIn()}
                  onRestart={(restartMessage) => {
                    setAdminMfaPending(false);
                    setError(restartMessage);
                  }}
                />
              ) : role === 'official' && adminMfaEnrolmentPending ? (
                <AdminMfaEnrollment
                  buttonClass={accent.button}
                  onSignedIn={() => void finishVerifiedSignIn()}
                  onRestart={(restartMessage) => {
                    setAdminMfaEnrolmentPending(false);
                    setError(restartMessage);
                  }}
                />
              ) : role === 'candidate' ? (
                // AUTH-1: Student sign-in (mobile + password, then OTP; Google; legacy Student ID link).
                // Every option stays visible; unavailable providers are shown explicitly.
                <StudentAuthPanel providers={providers} initialError={error} buttonClass={accent.button} onChallenge={setVerification} onSignedIn={() => void finishVerifiedSignIn()} />
              ) : role === 'center' && isForgotPassword ? (
                <div>
                  <button
                    type="button"
                    onClick={closeOrgForgotPassword}
                    className="mb-6 inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-[#3F168D]"
                  >
                    <ArrowLeft className="h-3.5 w-3.5" /> {t('Back to Organisation Login')}
                  </button>
                  <h2 className="text-2xl font-extrabold text-[#1E1048]">{t('Reset organisation password')}</h2>
                  <p className="mt-1 text-sm text-slate-500">
                    {resetStep === 'request'
                      ? t('Enter your registered organisation email or Organisation ID. We will send a 6-digit OTP to your verified email.')
                      : resetStep === 'verify'
                      ? t(`Enter the 6-digit code sent to ${resetMaskedEmail || 'your registered email'}.`)
                      : t('Create a strong new password (minimum 12 characters) for your organisation account.')}
                  </p>
                  {resetError && <div role="alert" className="mt-5 rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">{resetError}</div>}
                  {resetMessage && <div role="status" className="mt-5 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-900">{resetMessage}</div>}

                  {resetStep === 'request' && (
                    <form className="mt-6 space-y-5" onSubmit={(event) => void submitOrgResetStart(event)}>
                      <div>
                        <label htmlFor="org-reset-identifier" className="mb-1.5 block text-sm font-semibold text-slate-700">
                          {t('Organisation email or Staff / Center ID')}
                        </label>
                        <div className="relative">
                          <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-purple-500" />
                          <input
                            id="org-reset-identifier"
                            type="text"
                            required
                            maxLength={254}
                            value={resetIdentifier}
                            onChange={(event) => setResetIdentifier(event.target.value)}
                            placeholder="org@example.org or ORG-ID"
                            className="w-full rounded-xl border border-purple-200 bg-purple-50/40 py-3 pl-10 pr-4 text-sm outline-none transition focus:border-[#5B21B6] focus:bg-white focus:ring-2 focus:ring-purple-200"
                          />
                        </div>
                      </div>
                      <button
                        type="submit"
                        disabled={resetBusy || !resetIdentifier.trim()}
                        className={`flex w-full items-center justify-center gap-2 rounded-xl ${accent.button} px-4 py-3 text-sm font-bold text-white shadow-md shadow-purple-700/20 transition hover:brightness-110 disabled:opacity-60`}
                      >
                        <Send className="h-4 w-4" /> {t(resetBusy ? 'Sending OTP…' : 'Send verification OTP')}
                      </button>
                    </form>
                  )}

                  {resetStep === 'verify' && (
                    <form className="mt-6 space-y-5" onSubmit={(event) => void submitOrgResetVerify(event)}>
                      <div>
                        <label htmlFor="org-reset-otp" className="mb-1.5 block text-sm font-semibold text-slate-700">
                          {t('6-digit email OTP')}
                        </label>
                        <input
                          id="org-reset-otp"
                          type="text"
                          inputMode="numeric"
                          required
                          minLength={6}
                          maxLength={6}
                          pattern="[0-9]{6}"
                          value={resetOtp}
                          onChange={(event) => setResetOtp(event.target.value.replace(/[^0-9]/g, '').slice(0, 6))}
                          placeholder="Enter 6-digit code"
                          className="w-full rounded-xl border border-purple-200 bg-purple-50/40 px-4 py-3 text-center font-mono text-lg tracking-[0.35em] outline-none transition focus:border-[#5B21B6] focus:bg-white focus:ring-2 focus:ring-purple-200"
                        />
                      </div>
                      <button
                        type="submit"
                        disabled={resetBusy || resetOtp.length !== 6}
                        className={`flex w-full items-center justify-center gap-2 rounded-xl ${accent.button} px-4 py-3 text-sm font-bold text-white shadow-md shadow-purple-700/20 transition hover:brightness-110 disabled:opacity-60`}
                      >
                        <CheckCircle2 className="h-4 w-4" /> {t(resetBusy ? 'Verifying…' : 'Verify OTP')}
                      </button>
                      <button
                        type="button"
                        onClick={() => { setResetStep('request'); setResetOtp(''); setResetError(null); }}
                        className="w-full text-center text-xs font-bold text-[#5B21B6] hover:underline"
                      >
                        {t('Resend code or change email / ID')}
                      </button>
                    </form>
                  )}

                  {resetStep === 'confirm' && (
                    <form className="mt-6 space-y-5" onSubmit={(event) => void submitOrgResetConfirm(event)}>
                      <div>
                        <label htmlFor="org-reset-new-password" className="mb-1.5 block text-sm font-semibold text-slate-700">
                          {t('New password (min 12 characters)')}
                        </label>
                        <div className="relative">
                          <LockKeyhole className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-purple-500" />
                          <input
                            id="org-reset-new-password"
                            type={isResetPasswordVisible ? 'text' : 'password'}
                            autoComplete="new-password"
                            required
                            minLength={12}
                            maxLength={128}
                            value={resetNewPassword}
                            onChange={(event) => setResetNewPassword(event.target.value)}
                            className="w-full rounded-xl border border-purple-200 bg-purple-50/40 py-3 pl-10 pr-12 text-sm outline-none transition focus:border-[#5B21B6] focus:bg-white focus:ring-2 focus:ring-purple-200"
                          />
                          <button
                            type="button"
                            onClick={() => setIsResetPasswordVisible((v) => !v)}
                            aria-label={isResetPasswordVisible ? 'Hide password' : 'Show password'}
                            className="absolute inset-y-0 right-0 inline-flex items-center px-3 text-slate-500 hover:text-[#3F168D]"
                          >
                            {isResetPasswordVisible ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
                          </button>
                        </div>
                      </div>
                      <div>
                        <label htmlFor="org-reset-confirm-password" className="mb-1.5 block text-sm font-semibold text-slate-700">
                          {t('Confirm new password')}
                        </label>
                        <div className="relative">
                          <LockKeyhole className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-purple-500" />
                          <input
                            id="org-reset-confirm-password"
                            type={isResetPasswordVisible ? 'text' : 'password'}
                            autoComplete="new-password"
                            required
                            minLength={12}
                            maxLength={128}
                            value={resetConfirmPassword}
                            onChange={(event) => setResetConfirmPassword(event.target.value)}
                            className="w-full rounded-xl border border-purple-200 bg-purple-50/40 py-3 pl-10 pr-4 text-sm outline-none transition focus:border-[#5B21B6] focus:bg-white focus:ring-2 focus:ring-purple-200"
                          />
                        </div>
                      </div>
                      <button
                        type="submit"
                        disabled={resetBusy}
                        className={`flex w-full items-center justify-center gap-2 rounded-xl ${accent.button} px-4 py-3 text-sm font-bold text-white shadow-md shadow-purple-700/20 transition hover:brightness-110 disabled:opacity-60`}
                      >
                        <LockKeyhole className="h-4 w-4" /> {t(resetBusy ? 'Updating password…' : 'Update password & return to login')}
                      </button>
                    </form>
                  )}
                </div>
              ) : role === 'center' && !isResubmitting && !showSubmissionAccess && signInAvailable(role, providers) === false ? (
                <div className="space-y-5">
                  <a href="/login" className="inline-flex items-center gap-1 text-xs font-semibold text-slate-500 hover:text-eltnoy-navy-800"><ArrowLeft className="h-3.5 w-3.5" /> {t('All login options')}</a>
                  <h2 className="text-2xl font-extrabold text-eltnoy-navy-800">{t('Organisation sign-in is unavailable')}</h2>
                  <div role="status" className="rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm leading-6 text-amber-900">{t(unavailableMessage(role, providers))}</div>
                  {error && <div role="alert" className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">{error}</div>}
                  {role === 'center' && (
                    <button type="button" onClick={startInstituteResubmission} className="w-full text-center text-sm font-bold text-[#5B21B6] hover:underline">
                      {t('Rejected application? Correct details and resubmit')}
                    </button>
                  )}
                </div>
              ) : role === 'center' && showSubmissionAccess ? (
                <PendingInstitutionSubmission
                  message={submissionAccessMessage}
                  onReturnToLogin={() => {
                    setShowSubmissionAccess(false);
                    setIsRegistering(false);
                    setIsResubmitting(false);
                    setMessage(null);
                    setError(null);
                  }}
                />
              ) : (
                <>
              <a href={role === 'official' ? '/' : '/login'} className="mb-6 inline-flex items-center gap-1 text-xs font-semibold text-slate-500 hover:text-[#3F168D]"><ArrowLeft className="h-3.5 w-3.5" /> {t('All login options')}</a>
              <h2 className="text-2xl font-extrabold text-[#1E1048]">
                {t(isResubmitting ? 'Correct and resubmit organisation details' : isRegistering ? 'Request organisation access' : 'Sign in to your account')}
              </h2>
              <p className="mt-1 text-sm text-slate-500">
                {t(isResubmitting
                  ? 'Use the existing rejected organisation login ID and password. Corrected details will be submitted under the same account for review; this does not restore portal access.'
                  : isRegistering
                  ? 'Submit your organisation details. Portal access starts only after Super Admin approval.'
                  : 'Enter the credentials provided by your portal administrator.')}
              </p>
              <form className="mt-6 space-y-5" onSubmit={(event) => void (isResubmitting ? resubmitInstitute(event) : isRegistering ? register(event) : submit(event))}>
                {error && <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">{error}</div>}
                {message && <div role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-900">{message}</div>}
                {isRegistering && (
                  <div>
                    <label htmlFor="role-register-name" className="mb-1.5 block text-sm font-semibold text-slate-700">
                      {t(isResubmitting ? 'Corrected organisation name' : 'Organisation name')}
                    </label>
                    <input id="role-register-name" autoComplete="name" value={fullName} onChange={(event) => setFullName(event.target.value)} required maxLength={120} className="w-full rounded-xl border border-slate-300 bg-slate-50 px-4 py-3 text-sm outline-none focus:border-[#5B21B6] focus:ring-2 focus:ring-purple-100" />
                  </div>
                )}
                <div>
                  <label htmlFor="role-login-id" className="mb-1.5 block text-sm font-semibold text-slate-700">
                    {t(isRegistering ? 'Choose organisation / center ID' : role === 'center' ? 'Organisation email or Staff / Center ID' : 'Staff / Center ID')}
                  </label>
                  <div className="relative">
                    {role === 'center' && <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-purple-500" />}
                    <input
                      id="role-login-id"
                      autoComplete="username"
                      value={loginId}
                      onChange={(event) => setLoginId(event.target.value)}
                      required
                      minLength={isRegistering ? 4 : 1}
                      maxLength={isRegistering ? 50 : role === 'center' ? 254 : 50}
                      pattern={isRegistering || role === 'official' ? '[A-Za-z0-9._-]+' : undefined}
                      title={isRegistering || role === 'official' ? 'Use 4-50 letters, numbers, dots, underscores or hyphens.' : undefined}
                      placeholder={role === 'center' && !isRegistering ? 'org@example.org or ORG-ID' : undefined}
                      className={`w-full rounded-xl border text-sm outline-none transition ${role === 'center' ? 'border-purple-200 bg-purple-50/40 py-3 pl-10 pr-4 focus:border-[#5B21B6] focus:bg-white focus:ring-2 focus:ring-purple-200' : 'border-slate-300 bg-slate-50 px-4 py-3 uppercase focus:border-brand-600 focus:ring-2 focus:ring-brand-100'}`}
                    />
                  </div>
                </div>
                {isRegistering && !isResubmitting && (
                  <div>
                    <label htmlFor="role-register-mobile" className="mb-1.5 block text-sm font-semibold text-slate-700">{t('Organisation contact mobile number')}</label>
                    <input id="role-register-mobile" type="tel" inputMode="numeric" autoComplete="tel-national" value={mobile} onChange={(event) => setMobile(event.target.value)} required maxLength={16} placeholder="10-digit mobile number" className="w-full rounded-xl border border-slate-300 bg-slate-50 px-4 py-3 text-sm outline-none focus:border-[#5B21B6] focus:bg-white focus:ring-2 focus:ring-purple-100" />
                    <p className="mt-1 text-xs text-slate-500">{t(emailOnlyVerification(providers)
                      ? 'Contact number for organisation records. It is not verified while mobile verification is off; the one-time code is sent to your email.'
                      : 'A one-time code will be sent to this number. You can sign in only after it is verified.')}</p>
                  </div>
                )}
                {isRegistering && role === 'center' && (
                  <div>
                    <label htmlFor="institute-contact-email" className="mb-1.5 block text-sm font-semibold text-slate-700">{t('Contact email')}</label>
                    <input id="institute-contact-email" type="email" autoComplete="email" value={contactEmail} onChange={(event) => setContactEmail(event.target.value)} required maxLength={254} className="w-full rounded-xl border border-slate-300 bg-slate-50 px-4 py-3 text-sm outline-none focus:border-[#5B21B6] focus:ring-2 focus:ring-purple-100" />
                  </div>
                )}
                <div>
                  <label htmlFor="role-login-password" className="mb-1.5 block text-sm font-semibold text-slate-700">{t('Password')}</label>
                  <div className="relative">
                    {role === 'center' && <LockKeyhole className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-purple-500" />}
                    <input
                      id="role-login-password"
                      type={isPasswordVisible ? 'text' : 'password'}
                      autoComplete={isRegistering ? 'new-password' : 'current-password'}
                      minLength={isRegistering ? 12 : undefined}
                      maxLength={128}
                      value={password}
                      onChange={(event) => setPassword(event.target.value)}
                      required
                      className={`w-full rounded-xl border text-sm outline-none transition ${role === 'center' ? 'border-purple-200 bg-purple-50/40 py-3 pl-10 pr-12 focus:border-[#5B21B6] focus:bg-white focus:ring-2 focus:ring-purple-200' : 'border-slate-300 bg-slate-50 px-4 py-3 pr-12 focus:border-brand-600 focus:ring-2 focus:ring-brand-100'}`}
                    />
                    <button
                      type="button"
                      onClick={() => setIsPasswordVisible((visible) => !visible)}
                      aria-label={t(isPasswordVisible ? 'Hide password' : 'Show password')}
                      aria-pressed={isPasswordVisible}
                      className="absolute inset-y-0 right-0 inline-flex items-center justify-center px-3 text-slate-500 hover:text-[#3F168D] focus-visible:outline-2 focus-visible:outline-brand-600"
                    >
                      {isPasswordVisible ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
                    </button>
                  </div>
                  {isRegistering && <p className="mt-1 text-xs text-slate-500">{t('Use at least 12 characters. Keep your login ID and password safe.')}</p>}
                </div>
                {role === 'center' && isRegistering && (
                  <>
                    <div>
                      <label htmlFor="institute-registration-number" className="mb-1.5 block text-sm font-semibold text-slate-700">{t('Organisation registration / recognition number')}</label>
                      <input id="institute-registration-number" value={registrationNumber} onChange={(event) => setRegistrationNumber(event.target.value)} required minLength={3} maxLength={100} className="w-full rounded-xl border border-slate-300 bg-slate-50 px-4 py-3 text-sm outline-none focus:border-[#5B21B6] focus:ring-2 focus:ring-purple-100" />
                    </div>
                    <div>
                      <label htmlFor="institute-registered-address" className="mb-1.5 block text-sm font-semibold text-slate-700">{t('Registered address')}</label>
                      <textarea id="institute-registered-address" value={registeredAddress} onChange={(event) => setRegisteredAddress(event.target.value)} required minLength={10} maxLength={500} rows={3} className="w-full rounded-xl border border-slate-300 bg-slate-50 px-4 py-3 text-sm outline-none focus:border-[#5B21B6] focus:ring-2 focus:ring-purple-100" />
                    </div>
                    <div>
                      <label htmlFor="institute-website" className="mb-1.5 block text-sm font-semibold text-slate-700">{t('Official website (optional)')}</label>
                      <input id="institute-website" type="url" value={website} onChange={(event) => setWebsite(event.target.value)} maxLength={200} placeholder="https://example.org" className="w-full rounded-xl border border-slate-300 bg-slate-50 px-4 py-3 text-sm outline-none focus:border-[#5B21B6] focus:ring-2 focus:ring-purple-100" />
                    </div>
                    <p className="rounded-lg bg-amber-50 p-3 text-xs leading-5 text-amber-900">
                      {t('Registration does not grant immediate access. Super Admin must independently verify these details before approval. Approved organisations may submit exam and teacher-recruitment listings for Super Admin review; no documents are uploaded here.')}
                    </p>
                  </>
                )}
                <button type="submit" disabled={isSubmitting} className={`flex w-full items-center justify-center gap-2 rounded-xl ${accent.button} px-4 py-3 text-sm font-bold text-white shadow-md shadow-purple-700/20 transition hover:brightness-110 disabled:cursor-wait disabled:opacity-60`}>
                  <LockKeyhole className="h-4 w-4" /> {t(isSubmitting ? 'Please wait…' : isResubmitting ? 'Resubmit corrected details' : isRegistering ? 'Submit for approval' : 'Secure sign in')}
                </button>
              </form>
              {role !== 'official' && (
                <div className="mt-5 space-y-2.5">
                  <button
                    type="button"
                    onClick={() => changeRegistrationMode(!isRegistering)}
                    className="flex w-full items-center justify-between rounded-xl border border-purple-200 bg-purple-50/50 px-4 py-2.5 text-left text-xs font-bold text-[#3F168D] transition hover:bg-purple-100/70"
                  >
                    <span>{t(isRegistering ? 'Already registered? Sign in' : 'Organisation needs access? Register for approval')}</span>
                    <ArrowRight className="h-3.5 w-3.5 shrink-0" />
                  </button>
                  {role === 'center' && !isResubmitting && (
                    <button
                      type="button"
                      onClick={startInstituteResubmission}
                      className="flex w-full items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-left text-xs font-bold text-slate-700 transition hover:border-purple-200 hover:bg-purple-50/40 hover:text-[#3F168D]"
                    >
                      <span>{t('Rejected application? Correct details and resubmit')}</span>
                      <ArrowRight className="h-3.5 w-3.5 shrink-0" />
                    </button>
                  )}
                  {role === 'center' && !isRegistering && !isResubmitting && (
                    <button
                      type="button"
                      onClick={openOrgForgotPassword}
                      className="flex w-full items-center justify-between rounded-xl border border-purple-200/80 bg-white px-4 py-2.5 text-left text-xs font-bold text-[#5B21B6] transition hover:bg-purple-50"
                    >
                      <span>{t('Forgot password? Reset via Email OTP')}</span>
                      <ArrowRight className="h-3.5 w-3.5 shrink-0" />
                    </button>
                  )}
                  {role === 'center' && isResubmitting && (
                    <button type="button" onClick={() => changeRegistrationMode(false)} className="w-full text-center text-sm font-bold text-slate-600 hover:underline">
                      {t('Return to organisation sign in')}
                    </button>
                  )}
                </div>
              )}
                </>
              )}
            </section>
          </div>
        )}
      </div>
    </main>
  );
};

type DashboardTab = 'overview' | 'institute-hub' | 'marketing-enquiries' | 'demo-trials' | 'eltnoy-wallet' | 'mcqcast-ops' | 'balatalent-admin' | 'revenue-ads' | 'launch-approvals' | 'exams' | 'institutes' | 'institute-wallet' | 'subscription-payments' | 'website-management' | 'profile-requests' | 'institution-documents' | 'applications' | 'feedback' | 'attempts' | 'results' | 'admit-cards' | 'online-exams' | 'answer-keys' | 'notices' | 'data-export' | 'platform-staff' | 'institute-verification' | 'audit-log' | 'merit-lists' | 'institute-reviews' | 'question-review' | 'record-review';

interface RoleDashboardProps {
  user: PortalUser;
  onLogout: () => void;
  onHome: () => void;
  onOpenAdmitCard: () => void;
  onOpenResults: () => void;
}

type PortalData = Record<string, unknown>;

interface ExamDraft {
  code: string;
  name: string;
  category: 'Undergraduate' | 'Scholarship' | 'Teacher' | 'Professional';
  targetAudience: string;
  regStart: string;
  regEnd: string;
  examDate: string;
  timeZone: string;
  fee: string;
  duration: string;
  mode: string;
  shifts: string;
}

const emptyExamDraft: ExamDraft = {
  code: '',
  name: '',
  category: 'Undergraduate',
  targetAudience: '',
  regStart: '',
  regEnd: '',
  examDate: '',
  timeZone: 'Asia/Kolkata',
  fee: 'Free',
  duration: '',
  mode: 'Online Computer Based Test (CBT)',
  shifts: '',
};

interface ExcelUploadDropzoneProps {
  busy: boolean;
  disabled?: boolean;
  onFile: (file?: File) => void;
}

const ExcelUploadDropzone = ({ busy, disabled = false, onFile }: ExcelUploadDropzoneProps) => (
  <div
    onDragOver={(event) => event.preventDefault()}
    onDrop={(event) => {
      event.preventDefault();
      if (!disabled && !busy) onFile(event.dataTransfer.files.item(0) ?? undefined);
    }}
    className={`mt-4 rounded-2xl border-2 border-dashed border-brand-200 bg-brand-50/50 p-5 text-center transition hover:border-brand-400 ${disabled || busy ? 'opacity-60' : ''}`}
  >
    <Upload className="mx-auto h-6 w-6 text-brand-700" aria-hidden="true" />
    <p className="mt-2 text-sm font-bold text-eltnoy-navy-800">Drag &amp; Drop Excel File Here</p>
    <p className="mt-1 text-xs text-slate-500">Excel workbook (.xlsx)</p>
    <label className={`mt-3 inline-flex cursor-pointer items-center gap-2 rounded-lg bg-brand-700 px-4 py-2 text-sm font-bold text-white hover:bg-brand-600 ${disabled || busy ? 'pointer-events-none' : ''}`}>
      {busy ? 'Uploading…' : 'Upload File'}
      <input
        type="file"
        accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
        className="sr-only"
        disabled={disabled || busy}
        onChange={(event) => {
          onFile(event.target.files?.[0]);
          event.target.value = '';
        }}
      />
    </label>
  </div>
);

interface NoticeDraft {
  title: string;
  category: 'Registration' | 'Admit Card' | 'Answer Key' | 'Result' | 'Circular';
  summary: string;
  fullContent: string;
  referenceNumber: string;
}

interface InstituteFormDraft {
  formType: 'exam_application' | 'teacher_recruitment';
  title: string;
  description: string;
  eligibility: string;
  applicationDeadline: string;
  externalUrl: string;
}

const emptyInstituteFormDraft: InstituteFormDraft = {
  formType: 'exam_application',
  title: '',
  description: '',
  eligibility: '',
  applicationDeadline: '',
  externalUrl: '',
};

function rupeesToPaise(value: string): number | null {
  if (!/^\d+(?:\.\d{1,2})?$/.test(value.trim())) return null;
  const [rupees, fraction = ''] = value.trim().split('.');
  const paise = BigInt(rupees) * 100n + BigInt(fraction.padEnd(2, '0'));
  return paise > 0n && paise <= 1_000_000_000_000n ? Number(paise) : null;
}

function formatPaise(value: unknown): string {
  const paise = Number(value);
  return Number.isSafeInteger(paise)
    ? new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' }).format(paise / 100)
    : 'Amount unavailable';
}

const emptyNoticeDraft: NoticeDraft = {
  title: '',
  category: 'Circular',
  summary: '',
  fullContent: '',
  referenceNumber: '',
};

/**
 * Institute sections whose component has its own header row (description, actions, own Refresh where it has one).
 * For these the portal shows only the page title, so the description and Refresh are not repeated.
 */
const SELF_HEADED_INSTITUTE_SECTIONS: ReadonlySet<string> = new Set([
  'institute-applications', 'institute-wallet', 'institute-admit-cards', 'institute-question-bank', 'institute-results',
  'institute-staff', 'institute-attendance', 'institute-settings', 'institute-website', 'institute-website-publish', 'institute-doc-utility', 'institute-subscription', 'institute-ngo-portal', 'institute-ngo-erp', 'institute-category-portal', 'institute-live-eclass',
  'institute-finance-reports', 'institute-ai-mentor', 'institute-cloud-storage', 'institute-marketing-services', 'institute-eltnoy-services', 'institute-csr-funding', 'institute-launch-portal',
]);

export const RoleDashboard: React.FC<RoleDashboardProps> = ({ user, onLogout, onHome, onOpenAdmitCard, onOpenResults }) => {
  const { t } = useLanguage();
  const [data, setData] = useState<PortalData>({});
  const [tab, setTab] = useState<DashboardTab>('overview');
  const [isAdminMenuOpen, setIsAdminMenuOpen] = useState(false);
  const [adminSectionSearch, setAdminSectionSearch] = useState('');
  const [activeCandidateSection, setActiveCandidateSection] = useState('dashboard');
  const [isCandidateMenuOpen, setIsCandidateMenuOpen] = useState(false);
  const [candidateExamSearch, setCandidateExamSearch] = useState('');
  const [candidateExamCategory, setCandidateExamCategory] = useState('all');
  const [candidateApplyExam, setCandidateApplyExam] = useState<ExamItem | null>(null);
  const [candidateTicketType, setCandidateTicketType] = useState('other');
  const [candidateTicketTitle, setCandidateTicketTitle] = useState('');
  const [candidateTicketDescription, setCandidateTicketDescription] = useState('');
  const [candidateTicketEmail, setCandidateTicketEmail] = useState('');
  const [candidateTicketApplication, setCandidateTicketApplication] = useState('');
  const [candidateTicketId, setCandidateTicketId] = useState<string | null>(null);
  const [isSubmittingCandidateTicket, setIsSubmittingCandidateTicket] = useState(false);
  const [activeInstituteSection, setActiveInstituteSection] = useState('institute-overview');
  const [activeDocUtilityTool, setActiveDocUtilityTool] = useState<DocUtilityConversionKind>('images_to_pdf');
  const [utilityHoverOpen, setUtilityHoverOpen] = useState(false);
  const [activeMarketingChannel, setActiveMarketingChannel] = useState<MarketingChannelId>('instagram');
  const [marketingHoverOpen, setMarketingHoverOpen] = useState(false);
  const [schoolNavOpenGroup, setSchoolNavOpenGroup] = useState<string | null>(null);
  const [isInstituteMenuOpen, setIsInstituteMenuOpen] = useState(false);
  const instituteMenuRef = useRef<HTMLElement>(null);
  const instituteMenuButtonRef = useRef<HTMLButtonElement>(null);
  const candidateMenuRef = useRef<HTMLElement>(null);
  const candidateMenuButtonRef = useRef<HTMLButtonElement>(null);
  const [sectionStatuses, setSectionStatuses] = useState<DashboardSectionStatusMap>({});
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [createExamVisit, setCreateExamVisit] = useState(0);
  const [applicationNumber, setApplicationNumber] = useState('');
  const [dateOfBirth, setDateOfBirth] = useState('');
  const [checkinStatus, setCheckinStatus] = useState('verified');
  const [checkinNote, setCheckinNote] = useState('');
  const [examDraft, setExamDraft] = useState<ExamDraft>(emptyExamDraft);
  const [noticeDraft, setNoticeDraft] = useState<NoticeDraft>(emptyNoticeDraft);
  const [instituteFormDraft, setInstituteFormDraft] = useState<InstituteFormDraft>(emptyInstituteFormDraft);
  const [institutionDecisionReasons, setInstitutionDecisionReasons] = useState<Record<string, string>>({});
  const [savingInstitutionDecisionId, setSavingInstitutionDecisionId] = useState<string | null>(null);
  const [transferReferences, setTransferReferences] = useState<Record<string, string>>({});
  const [isSavingExam, setIsSavingExam] = useState(false);
  const [isSavingNotice, setIsSavingNotice] = useState(false);
  const [isSavingInstituteForm, setIsSavingInstituteForm] = useState(false);
  const [uploading, setUploading] = useState<string | null>(null);
  const [activeOnlineExam, setActiveOnlineExam] = useState<{ code: string; name: string; languageMedium?: string } | null>(null);
  const activeRoleRef = useRef(user.role);
  const retryLoadRef = useRef<Record<string, () => Promise<void>>>({});
  const dashboardLoader = useMemo(() => new DashboardSectionLoader(
    (update) => setData((current) => ({ ...current, ...update })),
    (update) => setSectionStatuses(update),
  ), []);

  const refresh = async () => {
    if (activeRoleRef.current !== user.role) {
      dashboardLoader.reset();
      activeRoleRef.current = user.role;
      retryLoadRef.current = {};
      setData({});
      setSectionStatuses({});
    }
    setError(null);
    const requests: Promise<void>[] = [];
    const loadSection = (
      name: string,
      path: string,
      select: (response: PortalData) => PortalData,
    ) => {
      const key = `${user.role}:${name}`;
      const retry = () => dashboardLoader.load(key, async () => (
        select(await apiRequest<PortalData>(path))
      ));
      retryLoadRef.current[key] = retry;
      requests.push(retry());
    };

    if (user.role === 'candidate') {
      loadSection('portal', '/api/candidate/portal', (portal) => ({
        applications: portal.applications,
        results: portal.results,
      }));
      loadSection('attempts', '/api/mock-exams/mine', (attempts) => ({
        attempts: attempts.attempts,
      }));
      loadSection('online-exams', '/api/online-exams', (onlineExams) => ({
        onlineExams: onlineExams.exams,
      }));
      loadSection('exams', '/api/exams', (exams) => ({
        candidateExams: exams.exams,
      }));
      loadSection('student-profile', '/api/ngo/student/profile', (res) => ({
        studentProfile: res.profile ?? null,
      }));
    } else if (user.role === 'center') {
      loadSection('checkins', '/api/center/checkins', (checkins) => ({
        checkins: checkins.checkins,
      }));
      loadSection('workspace', '/api/center/workspace', (workspace) => workspace);
    } else {
      loadSection('applications', '/api/admin/applications', (applications) => ({
        applications: applications.applications,
      }));
      // P0-3 (A-14, P3-D4): ordinary Officials never request helpdesk data.
      if (canLoadAdminSection(user, 'feedback')) {
        loadSection('feedback', '/api/admin/feedback', (feedback) => ({
          feedback: feedback.entries,
        }));
      }
      loadSection('attempts', '/api/admin/mock-exams/attempts', (attempts) => ({
        attempts: attempts.attempts,
      }));
      loadSection('results', '/api/admin/results', (results) => ({
        results: results.results,
      }));
      loadSection('stats', '/api/admin/dashboard-stats', (stats) => ({
        stats: stats.stats,
      }));
      loadSection('exams', '/api/admin/exams', (exams) => ({
        exams: exams.exams,
      }));
      loadSection('institutes', '/api/admin/institutes', (institutes) => ({
        institutes: institutes.institutes,
      }));
      loadSection('institution-cycles', '/api/institution-document-submission/admin/cycles', (cycles) => ({
        institutionSubmissionCycles: cycles.submissions,
      }));
      loadSection('institute-management', '/api/admin/institute-management', (management) => ({
        instituteForms: management.forms,
        profileChanges: management.profileChanges,
        withdrawals: management.withdrawals,
        walletBalances: management.walletBalances,
      }));
      loadSection('online-exams', '/api/admin/online-exams', (onlineExams) => ({
        onlineExams: onlineExams.exams,
      }));
      loadSection('answer-keys', '/api/admin/answer-keys', (answerKeys) => ({
        answerKeys: answerKeys.exams,
      }));
      loadSection('notices', '/api/admin/notices', (notices) => ({
        notices: notices.notices,
      }));
    }

    await Promise.all(requests);
  };

  useEffect(() => { void refresh(); }, [user.role]);

  const updateApplication = async (id: string, status: string) => {
    try {
      await apiRequest(`/api/admin/applications/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      setNotice('Application status updated.');
      await refresh();
    } catch (updateError) {
      setError(updateError instanceof Error ? updateError.message : 'Could not update application.');
    }
  };

  const updateFeedback = async (id: string, status: string) => {
    try {
      await apiRequest(`/api/admin/feedback/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      setNotice('Helpdesk ticket updated.');
      await refresh();
    } catch (updateError) {
      setError(updateError instanceof Error ? updateError.message : 'Could not update ticket.');
    }
  };

  const createExam = async (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);
    setIsSavingExam(true);
    try {
      await apiRequest('/api/admin/exams', {
        method: 'POST',
        body: JSON.stringify(examDraft),
      });
      setExamDraft(emptyExamDraft);
      setNotice('Exam form created as a draft. Publish it when the details are verified.');
      await refresh();
    } catch (createError) {
      setError(createError instanceof Error ? createError.message : 'Could not create exam form.');
    } finally {
      setIsSavingExam(false);
    }
  };

  const createPortalNotice = async (event?: React.FormEvent, publishImmediately = false) => {
    event?.preventDefault();
    setError(null);
    const trimmedTitle = noticeDraft.title.trim();
    if (trimmedTitle.length < 8) {
      setError('News headline must be at least 8 characters long.');
      return;
    }
    const trimmedSummary = noticeDraft.summary.trim();
    const resolvedSummary = trimmedSummary.length >= 10
      ? trimmedSummary
      : (trimmedTitle.length >= 10 ? trimmedTitle : `${trimmedTitle} — Official ELTNOY update.`);
    const trimmedFullContent = noticeDraft.fullContent.trim();
    const resolvedFullContent = trimmedFullContent.length >= 10 ? trimmedFullContent : resolvedSummary;
    const trimmedRef = noticeDraft.referenceNumber.trim();
    const resolvedRef = trimmedRef.length >= 3
      ? trimmedRef
      : `ELTNOY/NEWS/${new Date().getFullYear()}/${String(Math.floor(1000 + Math.random() * 9000))}`;

    setIsSavingNotice(true);
    try {
      const created = await apiRequest<{ notice?: { id?: string } }>('/api/admin/notices', {
        method: 'POST',
        body: JSON.stringify({
          ...noticeDraft,
          title: trimmedTitle,
          summary: resolvedSummary,
          fullContent: resolvedFullContent,
          referenceNumber: resolvedRef,
        }),
      });
      if (publishImmediately && permissions.canPublishNotices && created?.notice?.id) {
        await apiRequest(`/api/admin/notices/${encodeURIComponent(String(created.notice.id))}`, {
          method: 'PATCH',
          body: JSON.stringify({ isPublished: true }),
        });
        setNotice('News published! It is now scrolling live on the homepage news bar.');
      } else {
        setNotice('Notice saved as a draft. A Super Admin can publish it after review.');
      }
      setNoticeDraft(emptyNoticeDraft);
      await refresh();
    } catch (createError) {
      setError(createError instanceof Error ? createError.message : 'Could not save notice.');
    } finally {
      setIsSavingNotice(false);
    }
  };

  const setExamField = <K extends keyof ExamDraft,>(field: K, value: ExamDraft[K]) => {
    setExamDraft((draft) => ({ ...draft, [field]: value }));
  };

  const setExamPublished = async (id: string, isPublished: boolean) => {
    setError(null);
    try {
      await apiRequest(`/api/admin/exams/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        body: JSON.stringify({ isPublished }),
      });
      setNotice(isPublished ? 'Exam is now visible on the public website.' : 'Exam has been unpublished.');
      await refresh();
    } catch (publishError) {
      setError(publishError instanceof Error ? publishError.message : 'Could not update exam publication.');
    }
  };

  const setInstituteApproval = async (id: string, status: 'approved' | 'rejected', reason: string) => {
    const normalizedReason = reason.trim();
    if (normalizedReason.length < 10 || normalizedReason.length > 1000) {
      setError('Enter an organisation decision reason between 10 and 1,000 characters.');
      return;
    }
    setError(null);
    setSavingInstitutionDecisionId(id);
    try {
      await apiRequest(`/api/admin/institutes/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        body: JSON.stringify({ status, reason: normalizedReason }),
      });
      setInstitutionDecisionReasons((reasons) => {
        const next = { ...reasons };
        delete next[id];
        return next;
      });
      setNotice(status === 'approved' ? 'Organisation access approved.' : 'Organisation registration rejected.');
      await refresh();
    } catch (approvalError) {
      setError(approvalError instanceof Error ? approvalError.message : 'Could not update organisation registration.');
    } finally {
      setSavingInstitutionDecisionId(null);
    }
  };

  const submitInstituteForm = async (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);
    setIsSavingInstituteForm(true);
    try {
      await apiRequest('/api/center/forms', {
        method: 'POST',
        body: JSON.stringify(instituteFormDraft),
      });
      setInstituteFormDraft(emptyInstituteFormDraft);
      setNotice('Form submitted for Super Admin review. It will appear publicly only after approval.');
      await refresh();
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : 'Could not submit organisation form.');
    } finally {
      setIsSavingInstituteForm(false);
    }
  };


  const reviewInstituteRecord = async (
    endpoint: string,
    status: 'approved' | 'rejected',
    successMessage: string,
  ) => {
    setError(null);
    try {
      await apiRequest(endpoint, { method: 'PATCH', body: JSON.stringify({ status }) });
      setNotice(successMessage);
      await refresh();
    } catch (reviewError) {
      setError(reviewError instanceof Error ? reviewError.message : 'Could not review organisation request.');
    }
  };

  const updateInstituteWithdrawal = async (
    id: string,
    status: 'approved' | 'rejected' | 'paid',
  ) => {
    const transferReference = transferReferences[id]?.trim();
    setError(null);
    try {
      await apiRequest(`/api/admin/institute-withdrawals/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        body: JSON.stringify({ status, ...(status === 'paid' ? { transferReference } : {}) }),
      });
      setNotice(status === 'paid' ? 'Withdrawal marked paid with transfer reference.' : `Withdrawal ${status}.`);
      await refresh();
    } catch (reviewError) {
      setError(reviewError instanceof Error ? reviewError.message : 'Could not update withdrawal.');
    }
  };

  const recordInstituteCredit = async (event: React.FormEvent<HTMLFormElement>, instituteId: string) => {
    event.preventDefault();
    const form = event.currentTarget;
    const formData = new FormData(form);
    const amountPaise = rupeesToPaise(String(formData.get('amount') || ''));
    if (amountPaise === null) {
      setError('Enter a credit amount greater than zero with up to two decimal places.');
      return;
    }
    setError(null);
    try {
      await apiRequest(`/api/admin/institutes/${encodeURIComponent(instituteId)}/credits`, {
        method: 'POST',
        body: JSON.stringify({
          amountPaise,
          description: String(formData.get('description') || ''),
          paymentReference: String(formData.get('paymentReference') || ''),
        }),
      });
      form.reset();
      setNotice('Verified payment credit recorded in the organisation wallet.');
      await refresh();
    } catch (creditError) {
      setError(creditError instanceof Error ? creditError.message : 'Could not record wallet credit.');
    }
  };

  const submitCheckin = async (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);
    try {
      await apiRequest('/api/center/checkins', {
        method: 'POST',
        body: JSON.stringify({ applicationNumber, dateOfBirth, status: checkinStatus, note: checkinNote }),
      });
      setNotice('Candidate check-in saved for this center.');
      setApplicationNumber('');
      setDateOfBirth('');
      setCheckinNote('');
      await refresh();
    } catch (checkinError) {
      setError(checkinError instanceof Error ? checkinError.message : 'Could not verify this candidate.');
    }
  };

  const uploadWorkbook = async (kind: 'admit-cards' | 'answer-keys' | 'online-exams' | 'results', file?: File) => {
    if (!file) return;
    setError(null);
    setUploading(kind);
    try {
      const response = await apiRequest<{ imported: number; published?: boolean }>(`/api/admin/${kind}/import`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' },
        body: await file.arrayBuffer(),
      });
      setNotice(`${response.imported} row(s) imported. Review them and publish when ready.`);
      await refresh();
    } catch (uploadError) {
      setError(uploadError instanceof Error ? uploadError.message : `Could not import ${kind}.`);
    } finally {
      setUploading(null);
    }
  };

  const publishAdminRecord = async (
    endpoint: string,
    isPublished: boolean,
    recordName: string,
  ) => {
    setError(null);
    try {
      await apiRequest(endpoint, { method: 'PATCH', body: JSON.stringify({ isPublished }) });
      setNotice(`${recordName} ${isPublished ? 'published' : 'unpublished'}.`);
      await refresh();
    } catch (publishError) {
      setError(publishError instanceof Error ? publishError.message : `Could not update ${recordName}.`);
    }
  };

  const downloadAdminWorkbook = async () => {
    setError(null);
    try {
      const response = await fetch('/api/admin/data-export', { credentials: 'same-origin' });
      if (!response.ok) {
        const body = await response.json().catch(() => ({})) as { error?: string };
        throw new Error(body.error || `Export failed (${response.status}).`);
      }
      const url = URL.createObjectURL(await response.blob());
      const link = document.createElement('a');
      link.href = url;
      link.download = 'eltnoy-admin-data.xlsx';
      link.click();
      URL.revokeObjectURL(url);
      setNotice('Complete admin data workbook downloaded.');
    } catch (exportError) {
      setError(exportError instanceof Error ? exportError.message : 'Could not download admin workbook.');
    }
  };

  const downloadUploadTemplates = () => {
    const link = document.createElement('a');
    link.href = '/api/admin/workbook-template';
    link.download = 'eltnoy-admin-upload-templates.xlsx';
    link.click();
  };

  const detail = roleDetails[user.role];
  const theme = dashboardTheme[user.role];
  const rawCenterProfile = (data.profile && typeof data.profile === 'object' ? data.profile : {}) as Record<string, unknown>;
  const instituteOrgTypeCode: OrgTypeCode = (() => {
    const explicit = typeof rawCenterProfile.organization_type_code === 'string' ? rawCenterProfile.organization_type_code.trim() : '';
    if (explicit && explicit in ORG_TYPE_BY_CODE) return explicit as OrgTypeCode;
    const codeHint = `${typeof rawCenterProfile.institute_code === 'string' ? rawCenterProfile.institute_code : ''} ${user.id}`.toUpperCase();
    if (codeHint.includes('-NGO-')) return 'ET-002';
    if (codeHint.includes('-HOS-')) return 'ET-003';
    if (codeHint.includes('-COL-')) return 'ET-004';
    if (codeHint.includes('-ACA-')) return 'ET-005';
    if (codeHint.includes('-IND-')) return 'ET-006';
    if (codeHint.includes('-GOV-')) return 'ET-007';
    if (codeHint.includes('-PSU-')) return 'ET-008';
    return 'ET-001';
  })();
  const instituteOrgMeta = ORG_TYPE_BY_CODE[instituteOrgTypeCode] ?? ORG_TYPE_BY_CODE['ET-001'];
  const rawCenterWebsite = (data.website && typeof data.website === 'object' ? data.website : {}) as Record<string, unknown>;
  const institutePortalMode: 'website_only' | 'website_erp_lms' =
    data.portalMode === 'website_only' || rawCenterWebsite.portalMode === 'website_only'
      ? 'website_only'
      : 'website_erp_lms';
  const isWebsiteOnlyInstitute =
    (instituteOrgTypeCode === 'ET-001' || instituteOrgTypeCode === 'ET-005')
    && institutePortalMode === 'website_only';
  const categoryPortalMeta: Record<Exclude<OrgTypeCode, 'ET-002'>, { label: string; icon: LucideIcon; description: string }> = {
    'ET-001': { label: 'School ERP', icon: Building2, description: 'Unified School ERP: manage admissions, classes, attendance, fees, syllabus, PDF notes, and recorded Live E-Classes.' },
    'ET-003': { label: 'Hospital Portal', icon: HeartPulse, description: 'Manage OPD appointments, doctors, wards & ICU beds, lab reports, billing, and emergency dispatch.' },
    'ET-004': { label: 'College ERP & LMS', icon: Landmark, description: 'Unified College ERP & LMS: manage departments, degrees, placements, library, hostel, fees, syllabus, and recorded Live E-Classes.' },
    'ET-005': { label: 'Academy ERP', icon: GraduationCap, description: 'Unified Academy ERP: manage batches, admissions, attendance, fees, syllabus, PDF notes, and recorded Live E-Classes.' },
    'ET-006': { label: 'Industry Portal', icon: Factory, description: 'Manage products & inventory, B2B client orders, workforce HR, and ISO/QA compliance.' },
    'ET-007': { label: 'Government Portal', icon: Landmark, description: 'Manage public schemes, tenders, circulars/GOs, and citizen grievance redressal.' },
    'ET-008': { label: 'PSU Portal', icon: ShieldCheck, description: 'Manage PSU projects, e-procurement tenders, recruitment drives, and compliance.' },
  };
  const allInstituteNavItems: Array<{ id: string; label: string; icon: LucideIcon }> = [
    { id: 'institute-overview', label: 'Overview', icon: LayoutDashboard },
    instituteOrgTypeCode === 'ET-002'
      ? { id: 'institute-ngo-portal', label: 'NGO Portal', icon: HeartHandshake }
      : { id: 'institute-category-portal', label: categoryPortalMeta[instituteOrgTypeCode].label, icon: categoryPortalMeta[instituteOrgTypeCode].icon },
    ...(instituteOrgTypeCode === 'ET-002'
      ? [{ id: 'institute-ngo-erp', label: 'NGO ERP Suite', icon: ClipboardCheck }]
      : []),
    ...(instituteOrgTypeCode === 'ET-001' || instituteOrgTypeCode === 'ET-004' || instituteOrgTypeCode === 'ET-005'
      ? [{ id: 'institute-live-eclass', label: 'Live Class, LMS & Tests', icon: Video }]
      : []),
    { id: 'institute-profile', label: 'My Organisation', icon: Building2 },
    // The same 5-step wizard as Exam Management → Create Examination (ExamManagementPanel), not the listing form.
    { id: 'institute-create-exam', label: 'Create Examination', icon: PlusCircle },
    { id: 'institute-exam-management', label: 'Exam Management', icon: ClipboardCheck },
    { id: 'institute-applications', label: 'Applicants & Verification', icon: FolderOpen },
    { id: 'institute-checkins', label: 'Exam-day check-in', icon: ClipboardCheck },
    { id: 'institute-wallet', label: 'Payments & fees', icon: Wallet },
    { id: 'institute-admit-cards', label: 'Admit Cards', icon: Award },
    { id: 'institute-question-bank', label: 'Question Bank', icon: FileText },
    { id: 'institute-cbt-center', label: 'CBT Exam Center', icon: LayoutDashboard },
    { id: 'institute-results', label: 'Results & Merit List', icon: Award },
    { id: 'institute-reports', label: 'Reports & Analytics', icon: Download },
    { id: 'institute-staff', label: 'Staff & roles', icon: UserRound },
    { id: 'institute-attendance', label: 'Exam Attendance Management', icon: CalendarDays },
    { id: 'institute-interviews', label: 'Online Interview', icon: UserRound },
    { id: 'institute-training', label: 'Online Training', icon: Award },
    { id: 'institute-website', label: 'My Website', icon: Globe },
    { id: 'institute-website-publish', label: 'Website Publish Request', icon: Send },
    { id: 'institute-doc-utility', label: 'Document Utility (5 Free · Credits)', icon: FileText },
    { id: 'institute-csr-funding', label: 'CSR Funding Application (9-Step)', icon: Building2 },
    { id: 'institute-launch-portal', label: 'Launch Scholarship & Jobs', icon: GraduationCap },
    ...(instituteOrgTypeCode === 'ET-002'
      ? [
          { id: 'institute-ai-mentor', label: 'AI Mentor (Paid Reports)', icon: Bot },
          { id: 'institute-finance-reports', label: 'P&L & Paid Reports', icon: BarChart3 },
          { id: 'institute-cloud-storage', label: 'Cloud Storage Vault', icon: Cloud },
          { id: 'institute-marketing-services', label: 'ELTNOY Marketing Services', icon: Megaphone },
          { id: 'institute-eltnoy-services', label: 'ELTNOY Services Store', icon: Store },
        ]
      : []),
    { id: 'institute-subscription', label: 'Subscription & Payments', icon: CreditCard },
    { id: 'institute-settings', label: 'Settings & Support', icon: LockKeyhole },
  ];
  const allowedIdsByCategory: Record<OrgTypeCode, ReadonlySet<string> | null> = {
    'ET-001': null,
    'ET-004': null,
    'ET-002': new Set(['institute-overview', 'institute-ngo-portal', 'institute-ngo-erp', 'institute-csr-funding', 'institute-launch-portal', 'institute-ai-mentor', 'institute-finance-reports', 'institute-cloud-storage', 'institute-marketing-services', 'institute-eltnoy-services', 'institute-profile', 'institute-website', 'institute-website-publish', 'institute-doc-utility', 'institute-wallet', 'institute-staff', 'institute-subscription', 'institute-reports', 'institute-settings']),
    'ET-003': new Set(['institute-overview', 'institute-category-portal', 'institute-csr-funding', 'institute-launch-portal', 'institute-profile', 'institute-website', 'institute-website-publish', 'institute-doc-utility', 'institute-wallet', 'institute-staff', 'institute-subscription', 'institute-reports', 'institute-settings']),
    'ET-005': new Set(['institute-overview', 'institute-category-portal', 'institute-csr-funding', 'institute-launch-portal', 'institute-live-eclass', 'institute-profile', 'institute-create-exam', 'institute-exam-management', 'institute-applications', 'institute-checkins', 'institute-admit-cards', 'institute-question-bank', 'institute-cbt-center', 'institute-results', 'institute-attendance', 'institute-training', 'institute-wallet', 'institute-staff', 'institute-website', 'institute-website-publish', 'institute-doc-utility', 'institute-subscription', 'institute-reports', 'institute-settings']),
    'ET-006': new Set(['institute-overview', 'institute-category-portal', 'institute-csr-funding', 'institute-launch-portal', 'institute-profile', 'institute-interviews', 'institute-training', 'institute-wallet', 'institute-staff', 'institute-website', 'institute-website-publish', 'institute-doc-utility', 'institute-subscription', 'institute-reports', 'institute-settings']),
    'ET-007': new Set(['institute-overview', 'institute-category-portal', 'institute-csr-funding', 'institute-launch-portal', 'institute-profile', 'institute-create-exam', 'institute-exam-management', 'institute-applications', 'institute-interviews', 'institute-wallet', 'institute-staff', 'institute-website', 'institute-website-publish', 'institute-doc-utility', 'institute-subscription', 'institute-reports', 'institute-settings']),
    'ET-008': new Set(['institute-overview', 'institute-category-portal', 'institute-csr-funding', 'institute-launch-portal', 'institute-profile', 'institute-create-exam', 'institute-exam-management', 'institute-applications', 'institute-interviews', 'institute-wallet', 'institute-staff', 'institute-website', 'institute-website-publish', 'institute-doc-utility', 'institute-subscription', 'institute-reports', 'institute-settings']),
  };
  const categoryLabelOverrides: Partial<Record<OrgTypeCode, Partial<Record<string, string>>>> = {
    'ET-001': {
      'institute-overview': 'Dashboard',
      'institute-category-portal': 'Batches & School ERP',
      'institute-live-eclass': 'Courses, Live & Test Portal',
      'institute-website': 'Website',
      'institute-profile': 'My School Profile',
      'institute-wallet': 'Fees & Wallet',
      'institute-reports': 'Analytics & Reports',
      'institute-staff': 'People & Staff',
    },
    'ET-002': { 'institute-profile': 'My NGO Profile', 'institute-website': 'My NGO Website', 'institute-wallet': 'Donations & Wallet', 'institute-staff': 'Staff Management' },
    'ET-003': { 'institute-profile': 'My Hospital Profile', 'institute-website': 'My Hospital Website', 'institute-wallet': 'Billing & Wallet', 'institute-staff': 'Doctors & Staff' },
    'ET-004': { 'institute-profile': 'My College Profile', 'institute-website': 'My College Website', 'institute-wallet': 'Fees & Wallet' },
    'ET-005': { 'institute-profile': 'My Academy Profile', 'institute-create-exam': 'Create Mock / Entrance Exam', 'institute-website': 'My Academy Website', 'institute-wallet': 'Fees & Wallet', 'institute-staff': 'Faculty & Staff' },
    'ET-006': { 'institute-profile': 'My Company Profile', 'institute-website': 'My Company Website', 'institute-wallet': 'Billing & Wallet', 'institute-staff': 'HR & Staff' },
    'ET-007': { 'institute-profile': 'Department Profile', 'institute-website': 'Department Website' },
    'ET-008': { 'institute-profile': 'PSU Profile', 'institute-website': 'Official PSU Website' },
  };
  const allowedCategorySections = allowedIdsByCategory[instituteOrgTypeCode];
  const labelOverrideMap = categoryLabelOverrides[instituteOrgTypeCode] ?? {};
  const instituteNavItems = (allowedCategorySections
    ? allInstituteNavItems.filter((item) => allowedCategorySections.has(item.id))
    : allInstituteNavItems).map((item) => ({
      ...item,
      label: labelOverrideMap[item.id] ?? item.label,
    }));
  const selectedInstituteSection = instituteNavItems.find((item) => item.id === activeInstituteSection) ?? instituteNavItems[0];
  useEffect(() => {
    if (user.role !== 'center') return;
    if (!instituteNavItems.some((item) => item.id === activeInstituteSection)) {
      setActiveInstituteSection('institute-overview');
    }
  }, [user.role, instituteOrgTypeCode, activeInstituteSection]);
  const candidateNavItems = [
    { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { id: 'profile', label: 'My Profile', icon: UserRound },
    { id: 'browse-exams', label: 'Browse Examinations', icon: Search },
    { id: 'apply-exam', label: 'Apply for Examination', icon: PlusCircle },
    { id: 'applications', label: 'My Applications', icon: FileText },
    { id: 'payments', label: 'Payments & Fees', icon: CreditCard },
    { id: 'admit-cards', label: 'Admit Cards', icon: Award },
    { id: 'my-exams', label: 'My Examinations', icon: ClipboardList },
    { id: 'instructions', label: 'Exam Instructions', icon: BookOpen },
    { id: 'results', label: 'Results & Merit List', icon: CheckCircle2 },
    { id: 'attendance', label: 'Exam Attendance', icon: CalendarCheck },
    { id: 'interview', label: 'Online Interview', icon: UserRound },
    { id: 'training', label: 'Online Training', icon: GraduationCap },
    { id: 'helpdesk', label: 'Helpdesk & Support', icon: LifeBuoy },
    { id: 'settings', label: 'Settings', icon: Settings },
  ];
  const candidateSectionDescriptions: Record<string, string> = {
    dashboard: 'Your applications, upcoming exam dates, admit cards and published results at a glance.',
    profile: 'Manage your student account, personal & academic details, and exam documents.',
    'browse-exams': 'Search published examinations and check eligibility, dates, mode and fee details.',
    'apply-exam': 'Start an application for an examination whose registration window is open.',
    applications: 'Track the status of applications linked to your student account.',
    payments: 'Review fee information shown for your applications.',
    'admit-cards': 'Check your application status and open the secure admit-card lookup.',
    'my-exams': 'Open eligible online exams and review your completed practice tests.',
    instructions: 'Review published exam details and the instructions available for your exams.',
    results: 'View which results are published and open your secure scorecard lookup.',
    attendance: 'See attendance information when it is published for your account.',
    interview: 'Interview schedules will appear here when they are provided by the exam team.',
    training: 'Training courses will appear here when they are provided by the exam team.',
    helpdesk: 'Send a support request to the ELTNOY team and save its ticket reference.',
    settings: 'Manage linked sign-in options or securely sign out.',
  };
  const selectedCandidateSection = candidateNavItems.find((item) => item.id === activeCandidateSection) ?? candidateNavItems[0];
  const instituteSectionDescriptions: Record<string, string> = {
    'institute-overview': 'Manage examinations, applicants and organisation activity in one place.',
    'institute-profile': 'Manage your organisation profile, documents and request changes with Super Admin approval.',
    'institute-website': 'Manage your organisation public website, content and appearance.',
    'institute-website-publish': 'Check website readiness, track Super Admin approval, and submit your website to go live.',
    'institute-ngo-portal': 'Manage tenant-scoped NGO students, volunteers, scholarship/free-education/job applications, certificates, and enquiries.',
    'institute-ngo-erp': 'Manage NGO beneficiaries, relief drives & health camps, CSR & grant utilization, and PostgreSQL finance ledger.',
    'institute-category-portal': instituteOrgTypeCode === 'ET-002' ? 'Manage organization operations.' : categoryPortalMeta[instituteOrgTypeCode].description,
    'institute-live-eclass': 'Configure Monthly & Yearly Live E-Class fees, recharge ELTNOY Recording Credits, and host live classes for students.',
    'institute-doc-utility': 'Start with 5 free file conversions, then use credits (₹1/credit · 1.5 credits/file + 18% GST) or 1-year unlimited access (₹2,000 + 18% GST).',
    'institute-launch-portal': 'Launch Scholarship Exams and Department Job Recruitments with Super Admin approval, post-approval test columns, and paid AI Official Notification PDFs.',
    'institute-ai-mentor': 'Paid AI Mentor studio for NGOs — automatically generate executive P&L, CSR utilization, donor impact, and custom reports from your live NGO data.',
    'institute-finance-reports': 'Live NGO income vs expenditure ledger, auto-updating Daily/Monthly/Yearly P&L charts, and paid official audit report exports.',
    'institute-cloud-storage': 'Dedicated NGO Cloud Storage Vault with separate Images (500 MB+), Videos (2 GB+), and PDFs (2 GB+) buckets, upgradeable tiers, and team sharing.',
    'institute-marketing-services': 'Paid ELTNOY Marketing Services for Instagram, Facebook, WhatsApp, YouTube, and Google AdSense campaigns with ad account linking, creative uploads, and scheduling.',
    'institute-eltnoy-services': 'Order ID cards, printing, CSR/ROC/12A/80G/FCRA filings, online surveys/training/tests, recruitment, mobile apps, Blood Camp ERP, and NGO growth add-ons.',
    'institute-subscription': 'Choose your organisation registration validity, submit UPI payment and track verification.',
    'institute-forms': 'Prepare exam and recruitment listings for ELTNOY review.',
    'institute-create-exam': 'Prepare exam and recruitment listings for ELTNOY review.',
    'institute-exam-management': 'Create examinations, track their ELTNOY review and manage public listings.',
    'institute-applications': 'Review applications for each examination and verify, return or reject candidates.',
    'institute-checkins': 'Verify candidates assigned to your examination center and review recent check-ins.',
    'institute-wallet': 'Manage examination fees, the organisation wallet, withdrawals and financial reports.',
    'institute-admit-cards': 'View guidance for admit-card access and exam-center coordination.',
    'institute-question-bank': 'Question authoring and answer keys are restricted to the ELTNOY examination team.',
    'institute-cbt-center': 'Use your assigned center code to verify and check in candidates.',
    'institute-results': 'ELTNOY publishes results for candidates through the public portal.',
    'institute-reports': 'Review live organisation listing and assigned-center check-in counts.',
    'institute-staff': 'Manage staff invitations and organisation roles.',
    'institute-attendance': 'Review candidate check-ins recorded at your assigned center.',
    'institute-interviews': 'Interview scheduling is not connected to organisation accounts in this release.',
    'institute-training': 'Training courses and learner progress are not connected to organisation accounts in this release.',
    'institute-settings': 'Manage organisation documents and find support details.',
  };
  const renderInstituteNavItems = (variant: 'desktop' | 'mobile') => instituteNavItems.map((item) => {
    const Icon = item.icon;
    const active = activeInstituteSection === item.id;
    const isLightSchoolSidebar = instituteOrgTypeCode === 'ET-001';
    const activeNavCls = isLightSchoolSidebar
      ? 'bg-[#E6F7FF] font-bold text-[#009EE3] border-r-[3px] border-[#009EE3] rounded-r-none'
      : 'bg-gradient-to-r from-[#0ea5e9] to-[#2563eb] font-bold text-white shadow-sm';
    const inactiveNavCls = isLightSchoolSidebar
      ? 'font-semibold text-slate-600 hover:bg-slate-50 hover:text-slate-900'
      : 'font-semibold text-slate-200 hover:bg-white/10';
    const subBorderCls = isLightSchoolSidebar ? 'border-slate-200' : 'border-white/20';
    const subInactiveCls = isLightSchoolSidebar
      ? 'font-semibold text-slate-600 hover:bg-slate-100 hover:text-slate-900'
      : 'font-semibold text-blue-100 hover:bg-white/10 hover:text-white';
    if (item.id === 'institute-doc-utility') {
      const showSubTabs = active || utilityHoverOpen;
      return (
        <div
          key={item.id}
          onMouseEnter={() => setUtilityHoverOpen(true)}
          onMouseLeave={() => setUtilityHoverOpen(false)}
          className="space-y-1"
        >
          <button
            type="button"
            aria-current={active ? 'page' : undefined}
            onClick={() => jumpToInstituteSection(item.id)}
            className={`flex w-full items-center gap-3 rounded-lg px-3 text-left text-sm transition ${variant === 'desktop' ? 'py-2.5' : 'py-3'} ${active ? activeNavCls : inactiveNavCls}`}
          >
            <Icon className={`h-4 w-4 shrink-0 ${isLightSchoolSidebar ? 'text-amber-500' : 'text-amber-300'}`} />
            <span className="min-w-0 flex-1">{t(item.label)}</span>
            <ChevronDown className={`h-3.5 w-3.5 shrink-0 transition-transform ${showSubTabs ? 'rotate-180' : ''}`} />
          </button>
          {showSubTabs && (
            <div className={`ml-4 space-y-0.5 border-l ${subBorderCls} pl-2.5`}>
              {DOC_UTILITY_TOOL_META.map((tool) => {
                const subActive = active && activeDocUtilityTool === tool.kind;
                return (
                  <button
                    key={tool.kind}
                    type="button"
                    onClick={() => {
                      setActiveDocUtilityTool(tool.kind);
                      jumpToInstituteSection('institute-doc-utility');
                    }}
                    className={`flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-xs transition ${
                      subActive
                        ? 'bg-amber-400 font-extrabold text-[#0B224B]'
                        : subInactiveCls
                    }`}
                  >
                    <span className="truncate">{tool.shortLabel}</span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      );
    }
    if (item.id === 'institute-marketing-services') {
      const showChannels = active || marketingHoverOpen;
      return (
        <div
          key={item.id}
          onMouseEnter={() => setMarketingHoverOpen(true)}
          onMouseLeave={() => setMarketingHoverOpen(false)}
          className="space-y-1"
        >
          <button
            type="button"
            aria-current={active ? 'page' : undefined}
            onClick={() => jumpToInstituteSection(item.id)}
            className={`flex w-full items-center gap-3 rounded-lg px-3 text-left text-sm transition ${variant === 'desktop' ? 'py-2.5' : 'py-3'} ${active ? activeNavCls : inactiveNavCls}`}
          >
            <Icon className={`h-4 w-4 shrink-0 ${isLightSchoolSidebar ? 'text-emerald-600' : 'text-emerald-300'}`} />
            <span className="min-w-0 flex-1">{t(item.label)}</span>
            <ChevronDown className={`h-3.5 w-3.5 shrink-0 transition-transform ${showChannels ? 'rotate-180' : ''}`} />
          </button>
          {showChannels && (
            <div className={`ml-4 space-y-0.5 border-l ${subBorderCls} pl-2.5`}>
              {MARKETING_CHANNELS.map((ch) => {
                const subActive = active && activeMarketingChannel === ch.id;
                return (
                  <button
                    key={ch.id}
                    type="button"
                    onClick={() => {
                      setActiveMarketingChannel(ch.id);
                      jumpToInstituteSection('institute-marketing-services');
                    }}
                    className={`flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-xs transition ${
                      subActive
                        ? 'bg-emerald-400 font-extrabold text-[#0B224B]'
                        : subInactiveCls
                    }`}
                  >
                    <span className="truncate">{ch.shortLabel}</span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      );
    }
    return (
      <button
        key={item.id}
        type="button"
        aria-current={active ? 'page' : undefined}
        onClick={() => jumpToInstituteSection(item.id)}
        className={`flex w-full items-center gap-3 rounded-lg px-3 text-left text-sm transition ${variant === 'desktop' ? 'py-2.5' : 'py-3'} ${active ? activeNavCls : inactiveNavCls}`}
      >
        <Icon className="h-4 w-4 shrink-0" />
        <span className="min-w-0 flex-1">{t(item.label)}</span>
        {!active && variant === 'mobile' && <ArrowRight className="h-4 w-4 shrink-0" />}
      </button>
    );
  });
  const renderSchoolClassplusNav = (variant: 'desktop' | 'mobile') => {
    type SchoolNavGroup = {
      id: string;
      label: string;
      icon: LucideIcon;
      targetSection?: string;
      children?: Array<{ label: string; sectionId: string; docTool?: DocUtilityConversionKind }>;
    };
    const groups: SchoolNavGroup[] = [
      { id: 'school-dashboard', label: 'Dashboard', icon: LayoutDashboard, targetSection: 'institute-overview' },
      {
        id: 'school-website',
        label: 'Website',
        icon: Globe,
        children: [
          { label: 'Create Website', sectionId: 'institute-website' },
          { label: 'Domain Integration', sectionId: 'institute-website-publish' },
        ],
      },
      {
        id: 'school-courses',
        label: 'Courses & Content',
        icon: BookOpen,
        children: [
          { label: 'Courses, Live & 50 GB Vault', sectionId: 'institute-live-eclass' },
          { label: 'Online Training', sectionId: 'institute-training' },
          { label: 'Fees & Wallet', sectionId: 'institute-wallet' },
        ],
      },
      {
        id: 'school-batches',
        label: 'Batches & ERP',
        icon: GraduationCap,
        children: [
          { label: 'Manage Batch & School ERP', sectionId: 'institute-category-portal' },
          { label: 'Exam Attendance', sectionId: 'institute-attendance' },
          { label: 'Applicants & Verification', sectionId: 'institute-applications' },
          { label: 'Exam-Day Check-In', sectionId: 'institute-checkins' },
        ],
      },
      {
        id: 'school-content',
        label: 'Test Portal (CBT)',
        icon: ClipboardCheck,
        children: [
          { label: 'Create CBT Test', sectionId: 'institute-create-exam' },
          { label: 'Manage Tests & Exams', sectionId: 'institute-exam-management' },
          { label: 'CBT Exam Center', sectionId: 'institute-cbt-center' },
          { label: 'Question Bank', sectionId: 'institute-question-bank' },
          { label: 'Results & Merit List', sectionId: 'institute-results' },
          { label: 'Admit Cards', sectionId: 'institute-admit-cards' },
        ],
      },
      {
        id: 'school-app',
        label: 'Your App',
        icon: Store,
        children: [
          { label: 'Configure App & Profile', sectionId: 'institute-profile' },
          { label: 'Scholarships & Jobs', sectionId: 'institute-launch-portal' },
          { label: 'CSR & Grants', sectionId: 'institute-csr-funding' },
        ],
      },
      { id: 'school-1to1', label: '1:1 Sessions', icon: Video, targetSection: 'institute-interviews' },
      { id: 'school-analytics', label: 'Analytics', icon: BarChart3, targetSection: 'institute-reports' },
      { id: 'school-people', label: 'People', icon: UserRound, targetSection: 'institute-staff' },
      {
        id: 'school-docs',
        label: 'Document Utility',
        icon: FileText,
        children: DOC_UTILITY_TOOL_META.map((tool) => ({
          label: tool.shortLabel,
          sectionId: 'institute-doc-utility',
          docTool: tool.kind,
        })),
      },
      { id: 'school-plans', label: 'Subscription & Plans', icon: CreditCard, targetSection: 'institute-subscription' },
      { id: 'school-settings', label: 'Settings', icon: Settings, targetSection: 'institute-settings' },
    ];
    return groups.map((group) => {
      const Icon = group.icon;
      const hasChildren = Boolean(group.children?.length);
      const isDirectActive = Boolean(group.targetSection && activeInstituteSection === group.targetSection);
      const isChildActive = Boolean(group.children?.some((child) => child.sectionId === activeInstituteSection));
      const isActive = isDirectActive || isChildActive;
      const isExpanded = hasChildren && (schoolNavOpenGroup === group.id || isChildActive);
      const activeCls = 'bg-gradient-to-r from-[#2563EB] to-[#4F46E5] font-bold text-white shadow-sm';
      const inactiveCls = 'font-semibold text-indigo-100/90 hover:bg-white/10 hover:text-white';
      if (!hasChildren && group.targetSection) {
        return (
          <button
            key={group.id}
            type="button"
            aria-current={isActive ? 'page' : undefined}
            onClick={() => jumpToInstituteSection(group.targetSection!)}
            className={`flex w-full items-center gap-3 rounded-xl px-3 text-left text-sm transition ${variant === 'desktop' ? 'py-2.5' : 'py-3'} ${isActive ? activeCls : inactiveCls}`}
          >
            <Icon className="h-4 w-4 shrink-0" />
            <span className="min-w-0 flex-1">{t(group.label)}</span>
            {!isActive && variant === 'mobile' && <ArrowRight className="h-4 w-4 shrink-0" />}
          </button>
        );
      }
      return (
        <div
          key={group.id}
          onMouseEnter={() => variant === 'desktop' && setSchoolNavOpenGroup(group.id)}
          onMouseLeave={() => variant === 'desktop' && setSchoolNavOpenGroup((prev) => (prev === group.id ? null : prev))}
          className="space-y-1"
        >
          <button
            type="button"
            aria-expanded={isExpanded}
            onClick={() => {
              if (variant === 'mobile') {
                setSchoolNavOpenGroup((prev) => (prev === group.id ? null : group.id));
              } else if (group.children?.[0]) {
                jumpToInstituteSection(group.children[0].sectionId);
              }
            }}
            className={`flex w-full items-center gap-3 rounded-xl px-3 text-left text-sm transition ${variant === 'desktop' ? 'py-2.5' : 'py-3'} ${isActive ? activeCls : inactiveCls}`}
          >
            <Icon className="h-4 w-4 shrink-0" />
            <span className="min-w-0 flex-1">{t(group.label)}</span>
            <ChevronDown className={`h-3.5 w-3.5 shrink-0 transition-transform ${isExpanded ? 'rotate-180 text-white' : 'text-indigo-200/70'}`} />
          </button>
          {isExpanded && group.children && (
            <div className="ml-3.5 space-y-0.5 rounded-xl border border-white/15 bg-white/[0.06] p-1.5">
              {group.children.map((child) => {
                const subActive = child.docTool
                  ? activeInstituteSection === child.sectionId && activeDocUtilityTool === child.docTool
                  : activeInstituteSection === child.sectionId;
                return (
                  <button
                    key={`${group.id}-${child.label}`}
                    type="button"
                    onClick={() => {
                      if (child.docTool) setActiveDocUtilityTool(child.docTool);
                      jumpToInstituteSection(child.sectionId);
                    }}
                    className={`flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-left text-xs transition ${
                      subActive
                        ? 'bg-white/20 font-bold text-white'
                        : 'font-semibold text-indigo-100/80 hover:bg-white/10 hover:text-white'
                    }`}
                  >
                    <span className="truncate">{t(child.label)}</span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      );
    });
  };
  const openCandidateSection = (sectionId: string) => {
    setActiveCandidateSection(sectionId);
    setIsCandidateMenuOpen(false);
    setError(null);
    setNotice(null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };
  const renderCandidateNavItems = (variant: 'desktop' | 'mobile') => candidateNavItems.map((item) => {
    const Icon = item.icon;
    const active = activeCandidateSection === item.id;
    return (
      <button
        key={item.id}
        type="button"
        aria-current={active ? 'page' : undefined}
        onClick={() => openCandidateSection(item.id)}
        className={`flex w-full items-center gap-3 rounded-lg px-3 text-left text-sm transition ${variant === 'desktop' ? 'py-2.5' : 'py-3'} ${active ? 'bg-blue-600 font-bold text-white shadow-sm' : 'font-semibold text-slate-200 hover:bg-white/10'}`}
      >
        <Icon className="h-4 w-4 shrink-0" />
        <span className="min-w-0 flex-1">{t(item.label)}</span>
        {!active && variant === 'mobile' && <ArrowRight className="h-4 w-4 shrink-0" />}
      </button>
    );
  });
  const navTabs: { id: DashboardTab; label: string; icon: LucideIcon }[] = user.role === 'official'
    ? [
      { id: 'overview', label: 'Overview', icon: LayoutDashboard },
      { id: 'institute-hub', label: 'Organisations 360° Hub', icon: Building2 },
      { id: 'marketing-enquiries', label: 'Enquiry Register', icon: ClipboardList },
      { id: 'demo-trials', label: 'Demo Trials & CRM', icon: Video },
      { id: 'eltnoy-wallet', label: 'ELTNOY Wallet', icon: Wallet },
      { id: 'mcqcast-ops', label: 'MCQCast Data & Ops', icon: Video },
      { id: 'balatalent-admin', label: 'BalaTalent.ai Admin', icon: Bot },
      { id: 'revenue-ads', label: 'Revenue & 1:1 Ads', icon: Megaphone },
    { id: 'launch-approvals', label: 'Launch Approvals', icon: GraduationCap },
      { id: 'institutes', label: 'Organisation approvals', icon: Building2 },
      { id: 'institute-wallet', label: 'Organisation wallet', icon: Wallet },
      { id: 'subscription-payments', label: 'Subscription & Payments', icon: CreditCard },
      { id: 'website-management', label: 'Website Management', icon: Globe },
      { id: 'profile-requests', label: 'Profile Requests', icon: UserRound },
      { id: 'institution-documents', label: 'Organisation documents', icon: FolderOpen },
      { id: 'exams', label: 'Exam forms', icon: ClipboardList },
      { id: 'notices', label: 'Latest updates', icon: FileText },
      { id: 'admit-cards', label: 'Admit cards', icon: Award },
      { id: 'online-exams', label: 'Online exams', icon: BookOpen },
      { id: 'answer-keys', label: 'Answer keys', icon: ShieldCheck },
      { id: 'applications', label: 'Applications', icon: FileText },
      { id: 'feedback', label: 'Helpdesk', icon: LifeBuoy },
      { id: 'attempts', label: 'Mock tests', icon: ClipboardList },
      { id: 'results', label: 'Results', icon: CheckCircle2 },
      { id: 'data-export', label: 'Excel data', icon: Download },
      { id: 'platform-staff', label: 'Staff management', icon: UserRound },
      { id: 'institute-verification', label: 'Organisational verification', icon: ShieldCheck },
      { id: 'merit-lists', label: 'Merit lists', icon: Award },
      { id: 'audit-log', label: 'Audit log', icon: ClipboardList },
      { id: 'institute-reviews', label: 'Organisation reviews', icon: Building2 },
      { id: 'question-review', label: 'Question review', icon: BookOpen },
      { id: 'record-review', label: 'Results & records review', icon: FileText },
    ]
    : [{ id: 'overview', label: 'Overview', icon: LayoutDashboard }];
  const permissions = adminPermissions(user);
  const visibleNavTabs = navTabs.filter((item) => canSeeAdminTab(user, item.id));
  const activeAdminTab = visibleNavTabs.find((item) => item.id === tab);
  const activeAdminTitle = tab === 'overview'
    ? t('Super Admin Dashboard')
    : t(activeAdminTab?.label ?? 'Super Admin Dashboard');
  const openAdminTab = (nextTab: string) => {
    const permittedTab = visibleNavTabs.find((item) => item.id === nextTab);
    if (!permittedTab) return;
    setTab(permittedTab.id);
    setIsAdminMenuOpen(false);
    setAdminSectionSearch('');
    setError(null);
    setNotice(null);
  };
  const [marketingMenuOpen, setMarketingMenuOpen] = useState(true);
  const renderAdminNavItems = () => visibleNavTabs.map((item) => {
    if (item.id === 'demo-trials') return null;
    if (item.id === 'marketing-enquiries') {
      const groupActive = tab === 'marketing-enquiries' || tab === 'demo-trials';
      return (
        <div key="marketing-management-group" className="space-y-1">
          <button
            type="button"
            onClick={() => setMarketingMenuOpen((open) => !open)}
            className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm transition ${
              groupActive ? 'bg-white/15 font-bold text-white' : 'font-semibold text-slate-200 hover:bg-white/10'
            }`}
          >
            <Megaphone className="h-4 w-4 shrink-0 text-amber-300" />
            <span className="min-w-0 flex-1">{t('Marketing Management')}</span>
            <ChevronDown className={`h-4 w-4 shrink-0 transition-transform ${marketingMenuOpen ? 'rotate-180' : ''}`} />
          </button>
          {marketingMenuOpen && (
            <div className="ml-4 space-y-1 border-l border-white/15 pl-2.5">
              <button
                type="button"
                aria-current={tab === 'marketing-enquiries' ? 'page' : undefined}
                onClick={() => openAdminTab('marketing-enquiries')}
                className={`flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs transition ${
                  tab === 'marketing-enquiries'
                    ? 'bg-brand-600 font-bold text-white shadow-sm'
                    : 'font-semibold text-slate-200 hover:bg-white/10'
                }`}
              >
                <ClipboardList className="h-3.5 w-3.5 shrink-0" />
                <span className="min-w-0 flex-1">{t('Enquiry Register')}</span>
              </button>
              <button
                type="button"
                aria-current={tab === 'demo-trials' ? 'page' : undefined}
                onClick={() => openAdminTab('demo-trials')}
                className={`flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs transition ${
                  tab === 'demo-trials'
                    ? 'bg-brand-600 font-bold text-white shadow-sm'
                    : 'font-semibold text-slate-200 hover:bg-white/10'
                }`}
              >
                <Video className="h-3.5 w-3.5 shrink-0" />
                <span className="min-w-0 flex-1">{t('Demo Trials & CRM')}</span>
              </button>
            </div>
          )}
        </div>
      );
    }
    const Icon = item.icon;
    const active = tab === item.id;
    return (
      <button
        key={item.id}
        type="button"
        aria-current={active ? 'page' : undefined}
        onClick={() => openAdminTab(item.id)}
        className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm transition ${
          active
            ? 'bg-brand-600 font-bold text-white shadow-sm'
            : 'font-semibold text-slate-200 hover:bg-white/10'
        }`}
      >
        <Icon className="h-4 w-4 shrink-0" />
        <span className="min-w-0 flex-1">{t(item.label)}</span>
        {(() => {
          const pendingCount = adminNavPendingCount(item.id);
          return pendingCount !== null && pendingCount > 0 ? (
            <span aria-label={`${pendingCount} pending`} className="rounded-full bg-amber-400/20 px-2 py-0.5 text-[10px] font-black tabular-nums text-amber-100">
              {pendingCount > 99 ? '99+' : pendingCount}
            </span>
          ) : null;
        })()}
      </button>
    );
  });

  const list = (key: string) => Array.isArray(data[key]) ? data[key] as Record<string, unknown>[] : [];
  const filteredList = (key: string) => {
    const rows = list(key);
    const query = adminSectionSearch.trim().toLowerCase();
    if (user.role !== 'official' || tab === 'overview' || !query) return rows;
    return rows.filter((item) => Object.values(item).some((value) => (
      (typeof value === 'string' || typeof value === 'number') && String(value).toLowerCase().includes(query)
    )));
  };
  const record = (key: string) => typeof data[key] === 'object' && data[key] !== null
    ? data[key] as Record<string, unknown>
    : {};
  const instituteProfile = record('profile');
  const instituteDisplayName = typeof instituteProfile.display_name === 'string' && instituteProfile.display_name.trim()
    ? instituteProfile.display_name
    : user.name;
  const instituteWebsite = record('website');
  const normalizeExternalDomainUrl = (raw: unknown): string | null => {
    if (typeof raw !== 'string') return null;
    const trimmed = raw.trim();
    if (!trimmed) return null;
    if (/^https?:\/\//i.test(trimmed)) return trimmed;
    if (trimmed.startsWith('/')) return `${window.location.origin}${trimmed}`;
    return `https://${trimmed.replace(/^\/+/, '')}`;
  };
  const institutePublicWebsiteUrl = (() => {
    const customDomain = typeof instituteWebsite.customDomain === 'string' ? instituteWebsite.customDomain.trim() : '';
    if (customDomain) return normalizeExternalDomainUrl(customDomain);
    const officialSite = normalizeExternalDomainUrl(instituteWebsite.officialWebsite) ?? normalizeExternalDomainUrl(instituteProfile.website);
    if (officialSite) return officialSite;
    const primaryDomain = typeof instituteWebsite.primaryDomain === 'string' ? instituteWebsite.primaryDomain.trim() : '';
    if (primaryDomain) return normalizeExternalDomainUrl(primaryDomain);
    const slug = typeof instituteWebsite.slug === 'string' ? instituteWebsite.slug.trim() : '';
    if (slug) return `${window.location.origin}/i/${encodeURIComponent(slug)}`;
    return null;
  })();
  const institutePublicWebsiteLabel = (() => {
    if (!institutePublicWebsiteUrl) return 'My Website';
    try {
      return new URL(institutePublicWebsiteUrl).hostname.replace(/^www\./i, '');
    } catch {
      return 'My Website';
    }
  })();
  const instituteLogoUrl = (typeof instituteWebsite.logoUrl === 'string' && instituteWebsite.logoUrl.trim())
    ? instituteWebsite.logoUrl.trim()
    : (typeof instituteProfile.logo_url === 'string' && instituteProfile.logo_url.trim() ? instituteProfile.logo_url.trim() : null);
  const openInstitutePublicWebsite = () => {
    setIsInstituteMenuOpen(false);
    if (institutePublicWebsiteUrl) {
      window.open(institutePublicWebsiteUrl, '_blank', 'noopener,noreferrer');
      return;
    }
    jumpToInstituteSection('institute-website');
  };
  const openWallet = () => {
    if (user.role === 'official') {
      openAdminTab('institute-wallet');
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    setActiveInstituteSection('institute-wallet');
    setIsInstituteMenuOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };
  const [instituteSubscription, setInstituteSubscription] = useState<{ loaded: boolean; isActive: boolean; effectiveStatus: SubscriptionStatus }>({
    loaded: false,
    isActive: false,
    effectiveStatus: 'not_submitted',
  });
  const [regStatus, setRegStatus] = useState<{
    loaded: boolean;
    reviewStatus: string;
    adminRemarks: string | null;
    requestedChanges: string[];
    missingMandatoryCategories: string[];
    documents: Array<{ category: string; status: string; remarks: string | null }>;
  }>({ loaded: false, reviewStatus: 'approved', adminRemarks: null, requestedChanges: [], missingMandatoryCategories: [], documents: [] });
  const [subscriptionFromCreateExam, setSubscriptionFromCreateExam] = useState(false);

  useEffect(() => {
    if (user.role !== 'center') return;
    let active = true;
    fetch('/api/center/subscription/overview', { credentials: 'include' })
      .then((res) => (res.ok ? res.json() : null))
      .then((payload: { isActive?: boolean; effectiveStatus?: SubscriptionStatus } | null) => {
        if (active && payload) {
          setInstituteSubscription({
            loaded: true,
            isActive: Boolean(payload.isActive),
            effectiveStatus: payload.effectiveStatus ?? 'not_submitted',
          });
        }
      })
      .catch(() => undefined);
    fetch('/api/center/registration-status', { credentials: 'include' })
      .then((res) => (res.ok ? res.json() : null))
      .then((payload: { reviewStatus?: string; adminRemarks?: string | null; requestedChanges?: string[]; missingMandatoryCategories?: string[]; documents?: Array<{ category: string; status: string; remarks: string | null }> } | null) => {
        if (active && payload) {
          setRegStatus({
            loaded: true,
            reviewStatus: payload.reviewStatus ?? 'approved',
            adminRemarks: payload.adminRemarks ?? null,
            requestedChanges: Array.isArray(payload.requestedChanges) ? payload.requestedChanges : [],
            missingMandatoryCategories: Array.isArray(payload.missingMandatoryCategories) ? payload.missingMandatoryCategories : [],
            documents: Array.isArray(payload.documents) ? payload.documents : [],
          });
        }
      })
      .catch(() => undefined);
    return () => { active = false; };
  }, [user.role, user.id]);

  const continueToCreateExamWizard = () => {
    setSubscriptionFromCreateExam(false);
    setActiveInstituteSection('institute-create-exam');
    setIsInstituteMenuOpen(false);
    setError(null);
    setNotice(null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const jumpToInstituteSection = (sectionId: string) => {
    if (sectionId === 'institute-create-exam') {
      setSubscriptionFromCreateExam(true);
      setActiveInstituteSection('institute-subscription');
      setIsInstituteMenuOpen(false);
      setError(null);
      setNotice(null);
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    const availableIds = new Set(instituteNavItems.map((item) => item.id));
    const fallbackMap: Record<string, string[]> = {
      'institute-marketing-services': ['institute-website', 'institute-overview'],
      'institute-eltnoy-services': ['institute-reports', 'institute-overview'],
      'institute-cloud-storage': ['institute-doc-utility', 'institute-overview'],
      'institute-exam-management': ['institute-eltnoy-services', 'institute-overview'],
      'institute-ngo-portal': ['institute-training', 'institute-category-portal', 'institute-overview'],
    };
    let resolvedSection = sectionId;
    if (sectionId !== 'institute-forms' && !availableIds.has(sectionId)) {
      const fallbacks = fallbackMap[sectionId] || ['institute-overview'];
      resolvedSection = fallbacks.find((candidate) => availableIds.has(candidate)) || 'institute-overview';
    }
    setSubscriptionFromCreateExam(false);
    setActiveInstituteSection(resolvedSection);
    setIsInstituteMenuOpen(false);
    setError(null);
    setNotice(null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };
  const isLoading = Object.entries(sectionStatuses).some(
    ([key, status]) => key.startsWith(`${user.role}:`) && status.state === 'loading',
  );
  const currentSectionStatuses = Object.entries(sectionStatuses).filter(
    ([key]) => key.startsWith(`${user.role}:`),
  );
  const failedAdminSections = user.role === 'official'
    ? currentSectionStatuses.flatMap(([key, status]) => status.state === 'error'
      ? [{ key, error: status.error }]
      : [])
    : [];
  const adminDataStatus = failedAdminSections.length > 0
    ? `${failedAdminSections.length} section${failedAdminSections.length === 1 ? '' : 's'} need attention`
    : isLoading || currentSectionStatuses.length === 0
      ? 'Syncing live data'
      : 'Live data synced';
  const dashboardStats = record('stats');
  const count = (value: unknown) => typeof value === 'number' && Number.isFinite(value)
    ? value
    : '—';
  const adminSectionLoaded = (section: string) => sectionStatuses[`official:${section}`]?.state === 'success';
  const adminMetric = (value: number, loaded: boolean) => loaded
    ? new Intl.NumberFormat('en-IN').format(value)
    : '—';
  const pendingApprovalCount = [
    ...list('institutes').filter((item) => item.account_status === 'pending'),
    ...list('instituteForms').filter((item) => item.status === 'pending' || item.status === 'pending_review'),
    ...list('withdrawals').filter((item) => item.status === 'pending'),
  ].length;
  const pendingApprovalSourcesLoaded = ['institutes', 'institute-management'].every(adminSectionLoaded);
  const publishedContentCount = [
    ...list('exams').filter((item) => item.isPublished === true),
    ...list('notices').filter((item) => item.is_published === true),
    ...list('results').filter((item) => item.is_published === true),
  ].length;
  const publishedContentSourcesLoaded = ['exams', 'notices', 'results'].every(adminSectionLoaded);
  const approvalDistribution = (() => {
    const records = [
      ...list('institutes'),
      ...list('instituteForms'),
      ...list('withdrawals'),
    ];
    return records.reduce<{ approved: number; pending: number; rejected: number }>((counts, item) => {
      const status = String(item.account_status ?? item.status ?? '').toLowerCase();
      if (['approved', 'published', 'paid'].includes(status)) counts.approved += 1;
      else if (['pending', 'pending_review', 'under_review', 'changes_requested'].includes(status)) counts.pending += 1;
      else if (status === 'rejected') counts.rejected += 1;
      return counts;
    }, { approved: 0, pending: 0, rejected: 0 });
  })();
  const approvalSourcesLoaded = ['institutes', 'institute-management'].every(adminSectionLoaded);
  const adminTrendRows = useMemo(() => {
    const monthKey = (row: Record<string, unknown>, fields: string[]) => {
      const value = fields.map((field) => row[field]).find((candidate) => typeof candidate === 'string' || typeof candidate === 'number');
      if (value === undefined) return null;
      const date = new Date(value);
      return Number.isNaN(date.getTime()) ? null : `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
    };
    const now = new Date();
    const months = Array.from({ length: 6 }, (_, index) => {
      const date = new Date(now.getFullYear(), now.getMonth() - 5 + index, 1);
      return {
        key: `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`,
        label: date.toLocaleDateString('en-IN', { month: 'short' }),
        applications: 0,
        exams: 0,
        results: 0,
      };
    });
    const monthByKey = new Map(months.map((month) => [month.key, month]));
    for (const application of list('applications')) {
      const month = monthByKey.get(monthKey(application, ['created_at', 'createdAt']) ?? '');
      if (month) month.applications += 1;
    }
    for (const exam of list('exams')) {
      const month = monthByKey.get(monthKey(exam, ['created_at', 'createdAt', 'published_at']) ?? '');
      if (month) month.exams += 1;
    }
    for (const result of list('results')) {
      const month = monthByKey.get(monthKey(result, ['created_at', 'createdAt', 'published_at']) ?? '');
      if (month) month.results += 1;
    }
    return months;
  }, [data.applications, data.exams, data.results]);
  const adminTrendSourcesLoaded = ['applications', 'exams', 'results'].every(adminSectionLoaded);
  const adminTrendHasRecords = adminTrendRows.some((month) => month.applications + month.exams + month.results > 0);
  const adminTrendMaximum = Math.max(1, ...adminTrendRows.flatMap((month) => [month.applications, month.exams, month.results]));
  const approvalTotal = approvalDistribution.approved + approvalDistribution.pending + approvalDistribution.rejected;
  const recentApprovalSourcesLoaded = ['institutes', 'institute-management'].every(adminSectionLoaded);
  const recentApprovalRows = [
    ...list('institutes').map((item) => ({
      id: `institute-${String(item.id ?? item.login_id ?? '')}`,
      type: 'Organisation',
      name: String(item.display_name ?? item.login_id ?? 'Organisation'),
      institute: String(item.login_id ?? '—'),
      submittedAt: String(item.created_at ?? ''),
      status: String(item.account_status ?? '—'),
      tab: 'institutes',
    })),
    ...list('instituteForms').map((item) => ({
      id: `form-${String(item.id ?? '')}`,
      type: 'Organisation form',
      name: String(item.title ?? 'Organisation form'),
      institute: String(item.institute_name ?? item.login_id ?? '—'),
      submittedAt: String(item.created_at ?? ''),
      status: String(item.status ?? '—'),
      tab: 'institutes',
    })),
    ...list('withdrawals').map((item) => ({
      id: `withdrawal-${String(item.id ?? '')}`,
      type: 'Withdrawal',
      name: String(item.login_id ?? item.institute_name ?? 'Withdrawal request'),
      institute: String(item.institute_name ?? item.login_id ?? '—'),
      submittedAt: String(item.created_at ?? ''),
      status: String(item.status ?? '—'),
      tab: 'institutes',
    })),
  ].sort((a, b) => {
    const dateA = Date.parse(a.submittedAt);
    const dateB = Date.parse(b.submittedAt);
    return (Number.isNaN(dateB) ? 0 : dateB) - (Number.isNaN(dateA) ? 0 : dateA);
  }).slice(0, 8);
  const adminTabSummary = (() => {
    const statusCards = (rows: Record<string, unknown>[], source: string, noun: string, field = 'status') => {
      const stateValues = rows.map((row) => String(row[field] ?? '').toLowerCase());
      const hasPublicationFlag = rows.some((row) => typeof row.is_published === 'boolean' || typeof row.isPublished === 'boolean');
      const published = rows.filter((row, index) => (
        row.is_published === true || row.isPublished === true || ['approved', 'published', 'paid'].includes(stateValues[index])
      )).length;
      const pending = stateValues.filter((status) => ['pending', 'pending_review', 'under_review', 'submitted', 'pending_approval', 'in_review', 'changes_requested'].includes(status)).length;
      const rejectedOrDraft = rows.filter((row, index) => (
        stateValues[index] === 'rejected'
        || stateValues[index] === 'draft'
        || row.is_published === false
        || row.isPublished === false
      )).length;
      const loaded = adminSectionLoaded(source);
      return {
        loaded,
        cards: [
          { label: `Total ${noun}`, value: adminMetric(rows.length, loaded) },
          { label: 'Pending', value: adminMetric(pending, loaded) },
          { label: hasPublicationFlag ? 'Published / Approved' : 'Approved', value: adminMetric(published, loaded) },
          { label: hasPublicationFlag ? 'Draft / Rejected' : 'Rejected', value: adminMetric(rejectedOrDraft, loaded) },
        ],
      };
    };
    const statsValue = (value: unknown) => {
      const parsed = typeof value === 'number' ? value : typeof value === 'string' && value.trim() ? Number(value) : NaN;
      return Number.isFinite(parsed) ? adminMetric(parsed, adminSectionLoaded('stats')) : '—';
    };
    switch (tab) {
      case 'institutes': {
        const summary = statusCards(filteredList('institutes'), 'institutes', 'Organisations', 'account_status');
        return { ...summary, searchKeys: ['institutes', 'instituteForms', 'withdrawals', 'institutionSubmissionCycles'] };
      }
      case 'applications':
        return { ...statusCards(filteredList('applications'), 'applications', 'Applications'), searchKeys: ['applications'] };
      case 'feedback':
        return { ...statusCards(filteredList('feedback'), 'feedback', 'Tickets'), searchKeys: ['feedback'] };
      case 'results': {
        const rows = filteredList('results');
        const loaded = adminSectionLoaded('results');
        return {
          loaded,
          searchKeys: ['results'],
          cards: [
            { label: 'Total Results', value: adminMetric(rows.length, loaded) },
            { label: 'Published', value: adminMetric(rows.filter((row) => row.is_published === true).length, loaded) },
            { label: 'Drafts', value: adminMetric(rows.filter((row) => row.is_published === false).length, loaded) },
            { label: 'Examinations', value: adminMetric(new Set(rows.map((row) => String(row.exam_code ?? '')).filter(Boolean)).size, loaded) },
          ],
        };
      }
      case 'exams':
      case 'notices':
      case 'online-exams':
      case 'answer-keys': {
        const key = tab === 'exams' ? 'exams' : tab === 'notices' ? 'notices' : tab === 'online-exams' ? 'onlineExams' : 'answerKeys';
        const source = tab === 'online-exams' ? 'online-exams' : tab === 'answer-keys' ? 'answer-keys' : tab;
        const noun = tab === 'exams' ? 'Exam Forms' : tab === 'notices' ? 'Updates' : tab === 'online-exams' ? 'Online Exams' : 'Answer Keys';
        return { ...statusCards(filteredList(key), source, noun, tab === 'exams' ? 'isPublished' : 'is_published'), searchKeys: [key] };
      }
      case 'admit-cards': {
        const rows = filteredList('applications');
        const loaded = adminSectionLoaded('applications');
        return {
          loaded,
          searchKeys: ['applications'],
          cards: [
            { label: 'Applications', value: adminMetric(rows.length, loaded) },
            { label: 'Cards Published', value: adminMetric(rows.filter((row) => row.admit_card_published === true).length, loaded) },
            { label: 'Awaiting Publication', value: adminMetric(rows.filter((row) => row.admit_card_published !== true).length, loaded) },
            { label: 'Examinations', value: adminMetric(new Set(rows.map((row) => String(row.exam_code ?? '')).filter(Boolean)).size, loaded) },
          ],
        };
      }
      case 'attempts': {
        const rows = filteredList('attempts');
        const loaded = adminSectionLoaded('attempts');
        const percentages = rows.map((row) => Number(row.percentage)).filter(Number.isFinite);
        const average = percentages.length ? `${(percentages.reduce((sum, value) => sum + value, 0) / percentages.length).toFixed(1)}%` : '—';
        const accounts = new Set(rows.map((row) => String(row.login_id ?? row.display_name ?? '')).filter(Boolean)).size;
        return {
          loaded,
          searchKeys: ['attempts'],
          cards: [
            { label: 'Total Attempts', value: adminMetric(rows.length, loaded) },
            { label: 'Accounts', value: adminMetric(accounts, loaded) },
            { label: 'Average Score', value: loaded ? average : '—' },
            { label: 'Highest Score', value: loaded && percentages.length ? `${Math.max(...percentages).toFixed(1)}%` : '—' },
          ],
        };
      }
      case 'institution-documents':
        return null;
      case 'data-export':
        return {
          loaded: adminSectionLoaded('stats'),
          searchKeys: [],
          cards: [
            { label: 'Applications', value: statsValue(dashboardStats.applications) },
            { label: 'Organisations', value: statsValue(dashboardStats.total_institutes) },
            { label: 'Mock Attempts', value: statsValue(dashboardStats.mockExamAttempts) },
            { label: 'Published Results', value: statsValue(dashboardStats.publishedResults) },
          ],
        };
      default:
        return null;
    }
  })();
  const adminTabSearchCount = adminTabSummary?.searchKeys.reduce((total, key) => total + filteredList(key).length, 0) ?? 0;
  const adminNavPendingCount = (tabId: DashboardTab): number | null => {
    if (tabId === 'institutes') return pendingApprovalSourcesLoaded ? pendingApprovalCount : null;
    if (tabId === 'applications' && adminSectionLoaded('applications')) {
      return list('applications').filter((item) => ['submitted', 'pending', 'under_review'].includes(String(item.status).toLowerCase())).length;
    }
    if (tabId === 'feedback' && permissions.canSeeHelpdeskCount && adminSectionLoaded('feedback')) {
      return list('feedback').filter((item) => !['resolved', 'closed'].includes(String(item.status).toLowerCase())).length;
    }
    if (tabId === 'results' && adminSectionLoaded('results')) {
      return list('results').filter((item) => item.is_published !== true).length;
    }
    if (tabId === 'exams' && adminSectionLoaded('exams')) {
      return list('exams').filter((item) => item.isPublished !== true).length;
    }
    if (tabId === 'notices' && adminSectionLoaded('notices')) {
      return list('notices').filter((item) => item.is_published !== true).length;
    }
    return null;
  };
  const candidateSectionState = (section: string) => getDashboardSectionContentState(
    sectionStatuses[`candidate:${section}`],
  );
  const candidateSectionStatus = (section: string, label: string) => {
    const state = candidateSectionState(section);
    if (state === 'loading') {
      return <LoadingState label={`Loading ${label.toLowerCase()}…`} className="justify-start px-0 py-5" />;
    }
    if (state === 'error') {
      return (
        <ErrorState
          title={`${label} unavailable`}
          description="We couldn't load this section. Please try again."
          onRetry={() => { void retryLoadRef.current[`candidate:${section}`]?.(); }}
          className="mt-4"
        />
      );
    }
    return null;
  };
  const candidateExamItems: ExamItem[] = list('candidateExams').flatMap((row) => {
    const examDate = String(row.examDate || '').slice(0, 10);
    const regStart = String(row.regStart || '').slice(0, 10);
    const regEnd = String(row.regEnd || '').slice(0, 10);
    if (!examDate || !regStart || !regEnd) return [];
    let parts: { day: string; month: string };
    let isOpen = false;
    try {
      parts = getDateOnlyParts(examDate);
      isOpen = isRegistrationOpen(regStart, regEnd, String(row.timeZone || DEFAULT_EXAM_TIME_ZONE));
    } catch {
      parts = { day: '—', month: '' };
    }
    return [{
      id: String(row.id || row.code || ''),
      code: String(row.code || ''),
      name: String(row.name || 'Examination'),
      category: String(row.category || 'Professional') as ExamItem['category'],
      targetAudience: String(row.targetAudience || ''),
      day: parts.day,
      month: parts.month,
      regStart,
      regEnd,
      examDate,
      timeZone: String(row.timeZone || DEFAULT_EXAM_TIME_ZONE),
      fee: String(row.fee || 'See exam details'),
      feePaise: typeof row.feePaise === 'number' ? row.feePaise : undefined,
      platformFeePaise: typeof row.platformFeePaise === 'number' ? row.platformFeePaise : undefined,
      totalPayablePaise: typeof row.totalPayablePaise === 'number' ? row.totalPayablePaise : undefined,
      upiId: typeof row.upiId === 'string' ? row.upiId : undefined,
      upiPayeeName: typeof row.upiPayeeName === 'string' ? row.upiPayeeName : undefined,
      status: isOpen ? 'Apply Now' : 'Apply Soon',
      isButtonActive: isOpen,
      duration: String(row.duration || 'See exam instructions'),
      mode: String(row.mode || 'To be announced'),
      shifts: String(row.shifts || 'To be announced'),
      syllabusHighlights: [],
    }];
  });
  const candidateAppliedExamCodes = new Set(list('applications').map((item) => String(item.exam_code)));
  const candidateToday = currentDateInTimeZone(new Date(), DEFAULT_EXAM_TIME_ZONE);
  const filteredCandidateExams = candidateExamItems.filter((exam) => {
    const query = candidateExamSearch.trim().toLowerCase();
    const matchesSearch = !query || `${exam.name} ${exam.code} ${exam.category} ${exam.targetAudience}`.toLowerCase().includes(query);
    const matchesCategory = candidateExamCategory === 'all' || exam.category === candidateExamCategory;
    const matchesOpen = activeCandidateSection !== 'apply-exam' || exam.isButtonActive;
    return matchesSearch && matchesCategory && matchesOpen;
  });
  const submitCandidateTicket = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setIsSubmittingCandidateTicket(true);
    setError(null);
    setCandidateTicketId(null);
    try {
      const { entry } = await apiRequest<{ entry: { id: string } }>('/api/feedback', {
        method: 'POST',
        body: JSON.stringify({
          type: candidateTicketType,
          title: candidateTicketTitle.trim(),
          description: candidateTicketDescription.trim(),
          module: 'Student portal',
          candidateName: user.name,
          email: candidateTicketEmail.trim() || undefined,
          applicationNumber: candidateTicketApplication.trim() || undefined,
          priority: 'medium',
        }),
      });
      setCandidateTicketId(entry.id);
      setCandidateTicketTitle('');
      setCandidateTicketDescription('');
    } catch (ticketError) {
      setError(ticketError instanceof Error ? ticketError.message : 'Could not submit your support request. Please try again.');
    } finally {
      setIsSubmittingCandidateTicket(false);
    }
  };
  const openCandidateExamApply = (exam: ExamItem) => {
    if (candidateAppliedExamCodes.has(exam.code)) {
      setNotice('Your account already has an application for this examination. Open My Applications to see its status.');
      return;
    }
    setCandidateApplyExam(exam);
  };
  useEffect(() => {
    if (user.role !== 'candidate') return;
    let raw: string | null;
    try {
      raw = window.sessionStorage.getItem(CANDIDATE_REDIRECT_INTENT_KEY);
    } catch {
      setNotice('The requested destination could not be restored. Choose a section from the candidate menu.');
      return;
    }
    if (!raw) return;
    const intent = parseStoredCandidateRedirectIntent(raw);
    const examLoad = sectionStatuses['candidate:exams']?.state;
    if (intent && 'exam' in intent && examLoad !== 'success' && examLoad !== 'error') return;
    try {
      window.sessionStorage.removeItem(CANDIDATE_REDIRECT_INTENT_KEY);
    } catch {
      setNotice('The requested destination could not be cleared. Choose a section from the candidate menu.');
      return;
    }
    const destination = resolveCandidateRedirectDestination(intent);
    if (destination.section === 'dashboard') return;
    if (destination.section === 'admit-cards' || destination.section === 'results') {
      openCandidateSection(destination.section);
      return;
    }
    if (destination.section === 'ngo-programs') {
      openCandidateSection(destination.ngoInitialTab === 'profile' ? 'profile' : 'browse-exams');
      return;
    }
    openCandidateSection('apply-exam');
    setCandidateExamSearch(destination.examCode);
    if (examLoad === 'error') {
      setNotice('Examinations could not be loaded. Retry the section to continue with this application.');
      return;
    }
    const exam = candidateExamItems.find((item) => item.code === destination.examCode);
    if (!exam) {
      setNotice(`Examination ${destination.examCode} is not available on this candidate account.`);
      return;
    }
    if (!exam.isButtonActive) {
      setNotice(`Applications for ${exam.name} are not open.`);
      return;
    }
    openCandidateExamApply(exam);
  }, [candidateExamItems, sectionStatuses, user.role]);
  const renderCandidateExams = (openOnly = false) => (
    <>
      <div className="mb-4 grid gap-3 sm:grid-cols-[minmax(0,1fr)_220px]">
        <label className="relative block">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <span className="sr-only">Search examinations</span>
          <input value={candidateExamSearch} onChange={(event) => setCandidateExamSearch(event.target.value)} placeholder="Search by exam, code or eligibility" className="w-full rounded-lg border border-slate-300 bg-white py-2.5 pl-9 pr-3 text-sm" />
        </label>
        <label className="text-sm font-semibold text-slate-700">
          <span className="sr-only">Filter by category</span>
          <select value={candidateExamCategory} onChange={(event) => setCandidateExamCategory(event.target.value)} className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5">
            <option value="all">All categories</option>
            <option value="Undergraduate">Undergraduate</option>
            <option value="Scholarship">Scholarship</option>
            <option value="Teacher">Teacher</option>
            <option value="Professional">Professional</option>
          </select>
        </label>
      </div>
      {candidateSectionStatus('exams', 'Published examinations') ?? (filteredCandidateExams.length ? (
        <div className="grid gap-4 xl:grid-cols-2">
          {filteredCandidateExams.map((exam) => {
            const applied = candidateAppliedExamCodes.has(exam.code);
            return (
              <article key={exam.code} className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <span className="text-xs font-bold uppercase tracking-wide text-blue-700">{exam.category} · {exam.code}</span>
                    <h3 className="mt-1 text-lg font-extrabold text-eltnoy-navy-800">{exam.name}</h3>
                  </div>
                  <span className={`rounded-full px-2.5 py-1 text-xs font-bold ${exam.isButtonActive ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-100 text-slate-600'}`}>{exam.isButtonActive ? 'Applications open' : 'Applications closed'}</span>
                </div>
                <p className="mt-2 text-sm text-slate-600">{exam.targetAudience}</p>
                <dl className="mt-4 grid gap-2 text-sm sm:grid-cols-2">
                  <div><dt className="text-xs text-slate-500">Exam date</dt><dd className="font-semibold text-slate-800">{exam.examDate}</dd></div>
                  <div><dt className="text-xs text-slate-500">Registration</dt><dd className="font-semibold text-slate-800">{exam.regStart} – {exam.regEnd}</dd></div>
                  <div><dt className="text-xs text-slate-500">Mode & duration</dt><dd className="font-semibold text-slate-800">{exam.mode} · {exam.duration}</dd></div>
                  <div><dt className="text-xs text-slate-500">Published fee information</dt><dd className="font-semibold text-slate-800">{exam.fee}</dd></div>
                </dl>
                <div className="mt-4 flex flex-wrap gap-2">
                  {openOnly || activeCandidateSection === 'apply-exam'
                    ? <button type="button" disabled={!exam.isButtonActive || applied} onClick={() => openCandidateExamApply(exam)} className="rounded-lg bg-blue-700 px-4 py-2.5 text-sm font-bold text-white hover:bg-blue-800 disabled:cursor-not-allowed disabled:bg-slate-400">{applied ? 'Already applied' : exam.isButtonActive ? 'Start application' : 'Registration closed'}</button>
                    : <button type="button" onClick={() => openCandidateSection('apply-exam')} className="rounded-lg border border-blue-700 px-4 py-2.5 text-sm font-bold text-blue-800 hover:bg-blue-50">View application options</button>}
                </div>
              </article>
            );
          })}
        </div>
      ) : <p className="rounded-xl border border-dashed border-slate-300 bg-white p-6 text-sm text-slate-600">{openOnly ? 'There are no published examinations currently accepting applications.' : 'No published examinations match your search.'}</p>)}
    </>
  );


  // Display-only hint for sibling sites ("signed in as <Institute/Student>"). Holds only the role and
  // display name; the real session stays host-only on its owning surface (utils/portalHint.ts).
  useEffect(() => {
    if (user.role === 'center') {
      savePortalHintInBrowser({ role: 'center', name: instituteDisplayName });
    } else if (user.role === 'candidate') {
      savePortalHintInBrowser({ role: 'candidate', name: user.name });
    }
  }, [user.role, instituteDisplayName, user.name]);

  // The institute menu closes on Escape (from anywhere) and on a click or tap outside it.
  useEffect(() => {
    if (!isInstituteMenuOpen) return undefined;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      setIsInstituteMenuOpen(false);
      instituteMenuButtonRef.current?.focus();
    };
    const handlePointerDown = (event: PointerEvent) => {
      const target = event.target as Node | null;
      if (!target) return;
      if (instituteMenuRef.current?.contains(target) || instituteMenuButtonRef.current?.contains(target)) return;
      setIsInstituteMenuOpen(false);
    };
    document.addEventListener('keydown', handleKeyDown);
    document.addEventListener('pointerdown', handlePointerDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      document.removeEventListener('pointerdown', handlePointerDown);
    };
  }, [isInstituteMenuOpen]);

  useEffect(() => {
    if (!isCandidateMenuOpen) return undefined;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      setIsCandidateMenuOpen(false);
      candidateMenuButtonRef.current?.focus();
    };
    const handlePointerDown = (event: PointerEvent) => {
      const target = event.target as Node | null;
      if (!target) return;
      if (candidateMenuRef.current?.contains(target) || candidateMenuButtonRef.current?.contains(target)) return;
      setIsCandidateMenuOpen(false);
    };
    document.addEventListener('keydown', handleKeyDown);
    document.addEventListener('pointerdown', handlePointerDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      document.removeEventListener('pointerdown', handlePointerDown);
    };
  }, [isCandidateMenuOpen]);

  const instituteSectionErrors: Record<string, string> = {
    'center:checkins': 'Candidate check-ins could not be loaded',
    'center:workspace': 'Organisation forms, profile and wallet could not be loaded',
  };
  const instituteSectionsByData: Record<string, string[]> = {
    'institute-overview': ['center:workspace', 'center:checkins'],
    // My Institute loads its own data (/api/center/profile), not the portal workspace payload.
    'institute-forms': ['center:workspace'],
    'institute-exam-management': ['center:workspace'],
    'institute-applications': ['center:workspace'],
    'institute-checkins': ['center:checkins'],
    'institute-wallet': ['center:workspace'],
    'institute-cbt-center': ['center:checkins'],
    'institute-reports': ['center:workspace', 'center:checkins'],
    'institute-attendance': ['center:checkins'],
    'institute-settings': ['center:workspace'],
  };
  const relevantInstituteData = new Set(instituteSectionsByData[activeInstituteSection] ?? []);
  const failedInstituteSections = user.role === 'center'
    ? currentSectionStatuses.filter(([key, status]) => relevantInstituteData.has(key) && status.state === 'error' && instituteSectionErrors[key])
    : [];

  return (
    <main className={`min-h-screen text-slate-900 ${user.role === 'center' && instituteOrgTypeCode === 'ET-001' ? 'bg-[#F6F7FB]' : theme.shell}`}>
      {user.role === 'center' && import.meta.env.DEV && import.meta.env.VITE_ELTNOY_LIVE_PREVIEW === 'true' && (
        <div role="status" className="border-b border-amber-200 bg-amber-50 px-4 py-2 text-center text-sm font-semibold text-amber-950">
          {t('Live organisation data is connected. Changes are disabled in this local preview.')}
        </div>
      )}
      {user.role === 'candidate' && (
        <div className="bg-eltnoy-navy-800 text-white">
          <div className="mx-auto flex max-w-[1600px] items-center justify-between gap-3 px-4 py-2 text-[11px] font-bold tracking-[0.12em] sm:px-6">
            <span className="uppercase">ELTNOY {t('Examination portal')}</span>
            <span className="hidden text-blue-100 sm:inline"><span className="uppercase">{t('Student workspace')}</span> · {user.name}</span>
          </div>
        </div>
      )}
      {user.role === 'center' ? (
        <div className="sticky top-0 z-40">
          <InstituteDashboardHeader
            instituteName={instituteDisplayName}
            orgShortLabel={instituteOrgMeta.shortLabel}
            userName={user.name}
            userId={user.id}
            logoUrl={instituteLogoUrl}
            publicWebsiteLabel={institutePublicWebsiteLabel}
            isMobileMenuOpen={isInstituteMenuOpen}
            mobileMenuButtonRef={instituteMenuButtonRef}
            onToggleMobileMenu={() => setIsInstituteMenuOpen((isOpen) => !isOpen)}
            onOpenPublicWebsite={openInstitutePublicWebsite}
            onOpenProfile={() => jumpToInstituteSection('institute-profile')}
            onOpenWallet={openWallet}
            onOpenSection={(section) => jumpToInstituteSection(section === 'institute-subscription' ? 'institute-subscription' : section === 'institute-website-publish' ? 'institute-website-publish' : section === 'institute-website' ? 'institute-website' : 'institute-profile')}
            onLogout={() => void onLogout()}
          />
          <nav
            ref={instituteMenuRef}
            id="institute-section-menu"
            aria-label={t('Organisation sections')}
            className={`${isInstituteMenuOpen ? 'block' : 'hidden'} absolute left-2 top-full z-50 mt-2 max-h-[calc(100vh-8rem)] w-[min(90vw,360px)] overflow-y-auto rounded-2xl border border-slate-200 bg-[#15083f] p-3 text-white shadow-2xl lg:hidden`}
          >
            <p className="px-3 pb-2 pt-1 text-xs font-black uppercase tracking-[0.16em] text-indigo-300">{instituteOrgMeta.name} workspace · {instituteOrgMeta.code}</p>
            {instituteOrgTypeCode !== 'ET-001' && (
              <div className="mb-2">
                <NgoSidebarPromoBox onNavigateSection={jumpToInstituteSection} orgTypeCode={instituteOrgTypeCode} />
              </div>
            )}
            <div className="space-y-1">
              {instituteOrgTypeCode === 'ET-001' ? renderSchoolClassplusNav('mobile') : renderInstituteNavItems('mobile')}
            </div>
            <div className="mt-2 border-t border-white/15 pt-2">
              <button type="button" onClick={openInstitutePublicWebsite} className="flex w-full items-center gap-3 rounded-lg px-3 py-3 text-left text-sm font-semibold text-slate-200 hover:bg-white/10">
                <Home className="h-5 w-5 shrink-0" />
                <span>{institutePublicWebsiteLabel || t('Public website')}</span>
              </button>
              <button type="button" onClick={() => { setIsInstituteMenuOpen(false); void onLogout(); }} className="flex w-full items-center gap-3 rounded-lg px-3 py-3 text-left text-sm font-semibold text-slate-200 hover:bg-white/10">
                <LogOut className="h-5 w-5 shrink-0" />
                <span>{t('Sign out')}</span>
              </button>
            </div>
          </nav>
        </div>
      ) : (
      <header className={`${user.role !== 'official' ? 'sticky top-0 z-40 border-b border-slate-200 bg-white text-slate-900 shadow-sm' : 'sticky top-0 z-40 border-b border-eltnoy-border bg-white text-slate-900 shadow-sm'}`}>
        {/* Student and admin headers keep navigation reachable on small screens. */}
        <div className={user.role !== 'official'
          ? 'relative mx-auto flex max-w-[1600px] items-center justify-between gap-2 px-4 py-3 sm:gap-4 sm:px-6'
          : 'mx-auto flex w-full max-w-[1920px] items-center justify-between gap-2 px-3 py-3 sm:gap-4 sm:px-6'}
        >
          <div className="flex min-w-0 items-center gap-2 sm:gap-3">
            {user.role === 'official' && (
              <button
                type="button"
                aria-label={t(isAdminMenuOpen ? 'Close admin navigation' : 'Open admin navigation')}
                aria-controls="admin-mobile-navigation"
                aria-expanded={isAdminMenuOpen}
                onClick={() => setIsAdminMenuOpen((isOpen) => !isOpen)}
                className="grid h-10 w-10 shrink-0 place-items-center rounded-lg text-slate-700 hover:bg-slate-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-700 lg:hidden"
              >
                {isAdminMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
              </button>
            )}
            {user.role === 'candidate' && (
              <button
                ref={candidateMenuButtonRef}
                type="button"
                aria-label={t(isCandidateMenuOpen ? 'Close student workspace menu' : 'Open student workspace menu')}
                aria-controls="candidate-section-menu"
                aria-expanded={isCandidateMenuOpen}
                onClick={() => setIsCandidateMenuOpen((isOpen) => !isOpen)}
                className="grid h-10 w-10 shrink-0 place-items-center rounded-lg text-slate-700 hover:bg-slate-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 lg:hidden"
              >
                {isCandidateMenuOpen ? <X className="h-6 w-6" /> : <Menu className="h-6 w-6" />}
              </button>
            )}
            <BrandLogo compact />
            {user.role === 'official' ? (
              <div className="min-w-0">
                <p className="truncate text-sm font-bold text-slate-500">{t('Super Admin Dashboard')}</p>
                <h1 className="truncate text-base font-extrabold text-eltnoy-navy-800 sm:text-lg">{activeAdminTitle}</h1>
              </div>
            ) : (
              <div className="hidden min-w-0 lg:block"><p className="truncate font-black tracking-wide">{t('Student Dashboard')}</p><p className="truncate text-xs text-slate-500">{user.name} · {user.id}</p></div>
            )}
          </div>
          {user.role === 'candidate' ? (
            <div className="flex shrink-0 items-center gap-1 sm:gap-2">
              <button type="button" onClick={onHome} className="hidden whitespace-nowrap rounded-lg px-3 py-2 text-sm text-slate-600 hover:bg-slate-100 sm:inline-flex">{t('Public website')}</button>
              <button type="button" onClick={() => openCandidateSection('profile')} aria-label="Open student profile" className="grid h-10 w-10 place-items-center rounded-full border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"><UserRound className="h-5 w-5" /></button>
              <button type="button" onClick={() => void onLogout()} aria-label={t('Sign out')} className="grid h-10 w-10 place-items-center rounded-lg bg-blue-700 text-white hover:bg-blue-800"><LogOut className="h-4 w-4" /></button>
            </div>
          ) : (
            <div className="flex min-w-0 items-center justify-end gap-1.5 sm:gap-2">
              <span role="status" className={`hidden items-center gap-2 rounded-full px-2.5 py-1.5 text-xs font-bold md:inline-flex ${failedAdminSections.length ? 'bg-amber-50 text-amber-800' : 'bg-emerald-50 text-emerald-800'}`}>
                <span className={`h-2 w-2 rounded-full ${failedAdminSections.length ? 'bg-amber-500' : 'bg-emerald-500'}`} />
                {t(adminDataStatus)}
              </span>
              <button type="button" onClick={() => void refresh()} disabled={isLoading} aria-label={t('Refresh dashboard data')} className="inline-flex h-10 items-center gap-2 rounded-lg border border-slate-200 bg-white px-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60 sm:px-3">
                <RefreshCw className={`h-4 w-4 ${isLoading ? 'animate-spin' : ''}`} /><span className="hidden sm:inline">{t('Refresh')}</span>
              </button>
              {user.role === 'official' && user.isSuperAdmin && <NotificationBell onOpenSection={() => openAdminTab('institutes')} />}
              <button type="button" onClick={openWallet} aria-label={t('Open organisation wallet')} className="inline-flex h-10 items-center gap-2 rounded-lg border border-slate-200 bg-white px-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 sm:px-3">
                <Wallet className="h-4 w-4 text-brand-700" /><span className="hidden sm:inline">{t('Wallet')}</span>
              </button>
              <span className="hidden max-w-64 truncate rounded-full border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700 xl:inline-flex" title={`${user.name} · ${user.id}`}>
                <UserRound className="mr-2 h-4 w-4 shrink-0 text-brand-700" />{user.name} · {user.id}
              </span>
              <button type="button" onClick={onHome} className="hidden whitespace-nowrap rounded-lg px-2.5 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-100 lg:inline-flex">{t('Public website')}</button>
              <button type="button" onClick={() => void onLogout()} className="inline-flex h-10 items-center gap-2 rounded-lg bg-brand-700 px-2.5 text-sm font-bold text-white hover:bg-brand-600 sm:px-3">
                <LogOut className="h-4 w-4" /><span className="hidden sm:inline">{t('Sign out')}</span>
              </button>
            </div>
          )}
          {user.role === 'candidate' && (
            <nav
              ref={candidateMenuRef}
              id="candidate-section-menu"
              aria-label={t('Student sections')}
              className={`${isCandidateMenuOpen ? 'block' : 'hidden'} absolute left-0 top-full z-50 mt-2 max-h-[calc(100vh-8rem)] w-[min(92vw,380px)] overflow-y-auto rounded-2xl border border-slate-200 bg-eltnoy-navy-950 p-3 text-white shadow-2xl lg:hidden`}
            >
              <p className="px-3 pb-2 pt-1 text-xs font-black uppercase tracking-[0.16em] text-blue-200">Student workspace · 15 sections</p>
              <div className="space-y-1">{renderCandidateNavItems('mobile')}</div>
              <div className="mt-2 border-t border-white/15 pt-2 sm:hidden">
                <button type="button" onClick={() => { setIsCandidateMenuOpen(false); onHome(); }} className="flex w-full items-center gap-3 rounded-lg px-3 py-3 text-left text-sm font-semibold text-slate-200 hover:bg-white/10"><Home className="h-5 w-5 shrink-0" /><span>{t('Public website')}</span></button>
              </div>
            </nav>
          )}
        </div>
      </header>
      )}
      {user.role === 'official' && isAdminMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <button type="button" aria-label={t('Close admin navigation')} onClick={() => setIsAdminMenuOpen(false)} className="absolute inset-0 bg-slate-950/50" />
          <aside className="relative flex h-full w-[min(86vw,320px)] flex-col overflow-hidden bg-gradient-to-b from-eltnoy-navy-900 to-eltnoy-navy-950 text-white shadow-2xl">
            <div className="border-b border-white/10 px-4 py-5">
              <p className="text-xs font-black uppercase tracking-[0.16em] text-purple-200">ELTNOY Super Admin</p>
              <p className="mt-1 text-xs text-purple-100/70">{user.name} · {user.id}</p>
            </div>
            <nav id="admin-mobile-navigation" aria-label={t('Admin navigation')} className="min-h-0 flex-1 space-y-1 overflow-y-auto p-3">
              {renderAdminNavItems()}
            </nav>
            <div className="border-t border-white/10 p-3">
              <button type="button" onClick={() => { setIsAdminMenuOpen(false); onHome(); }} className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm font-semibold text-slate-200 hover:bg-white/10">
                <Home className="h-4 w-4" />{t('Public website')}
              </button>
            </div>
          </aside>
        </div>
      )}
      <div className={`mx-auto flex w-full ${user.role === 'official' ? 'max-w-[1920px] gap-0' : 'max-w-[1600px] gap-5 px-4 py-7 sm:px-6'}`}>
        {user.role === 'official' && (
          <aside aria-label={t('Admin sections')} className="sticky top-[64px] hidden h-[calc(100vh-64px)] w-[260px] shrink-0 self-start flex-col overflow-hidden bg-gradient-to-b from-eltnoy-navy-900 to-eltnoy-navy-950 text-white shadow-lg lg:flex">
            <div className="border-b border-white/10 px-4 py-5">
              <p className="text-xs font-black uppercase tracking-[0.16em] text-purple-200">ELTNOY Super Admin</p>
              <p className="mt-1 text-[11px] text-purple-100/70">Review · Approve · Publish</p>
            </div>
            <nav aria-label={t('Admin navigation')} className="min-h-0 flex-1 space-y-1 overflow-y-auto p-3">
              {renderAdminNavItems()}
            </nav>
            <div className="border-t border-white/10 px-4 py-3">
              <p className="truncate text-xs font-bold">{user.name}</p>
              <p className="mt-0.5 truncate text-[10px] text-purple-100/70">{user.id}</p>
            </div>
          </aside>
        )}
        {user.role === 'center' && (
          <aside aria-label={t('Organisation sections')} className={`sticky top-[92px] hidden h-[calc(100vh-108px)] w-[264px] shrink-0 self-start flex-col overflow-hidden rounded-2xl bg-gradient-to-b ${instituteOrgTypeCode === 'ET-003' ? 'from-[#3B1178] via-[#4C1D95] to-[#5E24B8]' : 'from-[#1e1252] via-[#1b0f45] to-[#120934]'} text-white shadow-xl lg:flex`}>
            {/* Top Fixed Brand Header */}
            {instituteOrgTypeCode === 'ET-002' ? (
              <div className="shrink-0 border-b border-white/15 px-3.5 py-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <img src="/assets/eltnoy-logo.png" alt="ELTNOY" className="h-8 w-8 shrink-0 rounded-lg bg-white/10 object-contain p-0.5" />
                    <div className="min-w-0">
                      <p className="truncate text-sm font-black tracking-wide text-white">ELTNOY<span className="text-[10px] align-top text-cyan-300">®</span></p>
                      <p className="truncate text-[10px] font-medium text-blue-200/80">Technology</p>
                    </div>
                  </div>
                  <span className="shrink-0 rounded-full bg-white/15 px-2 py-0.5 font-mono text-[10px] font-bold text-cyan-200">{instituteOrgMeta.code}</span>
                </div>
              </div>
            ) : instituteOrgTypeCode === 'ET-003' ? (
              <div className="shrink-0 border-b border-white/15 px-4 py-4 space-y-2.5">
                <div className="inline-flex w-full items-center justify-center gap-2 rounded-full border border-white/25 bg-white/10 px-3 py-1.5 text-[11px] font-bold text-white shadow-inner">
                  <HeartPulse className="h-3.5 w-3.5 shrink-0 text-purple-200" />
                  <span className="truncate">Hospital Management • ET-003</span>
                </div>
                <p className="truncate text-center text-[11px] font-medium text-purple-100/80">{instituteDisplayName}</p>
              </div>
            ) : instituteOrgTypeCode === 'ET-001' ? (
              <div className="shrink-0 border-b border-white/15 px-4 py-3.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <img src="/assets/eltnoy-logo.png" alt="ELTNOY" className="h-8 w-8 shrink-0 rounded-lg bg-white/15 object-contain p-1" />
                    <div className="min-w-0">
                      <p className="truncate text-sm font-black tracking-wide text-white">ELTNOY<span className="align-top text-[10px] text-indigo-300">®</span></p>
                      <p className="truncate text-[10px] font-medium text-indigo-200/80">{instituteDisplayName}</p>
                    </div>
                  </div>
                  <span className="shrink-0 rounded-full border border-indigo-400/40 bg-indigo-500/25 px-2 py-0.5 font-mono text-[10px] font-bold text-indigo-100">ET-001</span>
                </div>
              </div>
            ) : (
              <div className="shrink-0 border-b border-white/10 px-4 py-4">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-black uppercase tracking-[0.16em] text-blue-200">{instituteOrgMeta.name} workspace</p>
                  <span className="rounded-full bg-white/15 px-2 py-0.5 font-mono text-[10px] font-bold text-white">{instituteOrgMeta.code}</span>
                </div>
                <p className="mt-1 text-[11px] text-blue-100/70">{instituteNavItems.length} tailored sections</p>
              </div>
            )}

            {/* 1:1 Square New Launch / Monetization Ads Box (Non-School Institute Dashboards) */}
            {instituteOrgTypeCode !== 'ET-001' && (
              <NgoSidebarPromoBox onNavigateSection={jumpToInstituteSection} orgTypeCode={instituteOrgTypeCode} />
            )}

            {/* Middle Vertically Scrollable Navigation */}
            <nav className="min-h-0 flex-1 space-y-1 overflow-y-auto p-2 scrollbar-thin" aria-label={t('Organisation navigation')}>
              {instituteOrgTypeCode === 'ET-001' ? renderSchoolClassplusNav('desktop') : renderInstituteNavItems('desktop')}
            </nav>

            {/* Bottom Fixed ELTNOY Support Card */}
            {instituteOrgTypeCode === 'ET-002' ? (
              <div className="shrink-0 border-t border-white/15 p-2.5">
                <div className="rounded-2xl border border-indigo-400/35 bg-gradient-to-r from-indigo-950/90 to-purple-950/90 px-3 py-2.5 shadow-inner">
                  <div className="flex items-center gap-2.5">
                    <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-white/10 text-cyan-300">
                      <LifeBuoy className="h-5 w-5" />
                    </span>
                    <div className="min-w-0">
                      <p className="text-xs font-extrabold text-white">ELTNOY Support</p>
                      <p className="mt-0.5 flex items-center gap-1 text-[10px] text-blue-100/90">
                        <Phone className="h-2.5 w-2.5 shrink-0 text-cyan-300" /> +91 08062180615
                      </p>
                      <p className="flex items-center gap-1 truncate text-[10px] text-blue-100/80">
                        <Mail className="h-2.5 w-2.5 shrink-0 text-cyan-300" /> support@eltnoy.com
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            ) : instituteOrgTypeCode === 'ET-001' ? (
              <div className="shrink-0 border-t border-white/15 p-3">
                <button
                  type="button"
                  onClick={() => jumpToInstituteSection('institute-settings')}
                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#2563EB] to-[#4F46E5] px-4 py-2.5 text-sm font-bold text-white shadow-md transition hover:brightness-110"
                >
                  <LifeBuoy className="h-4 w-4 shrink-0" />
                  <span>{t('Help & Support')}</span>
                </button>
              </div>
            ) : (
              <div className="shrink-0 border-t border-white/10 px-4 py-3">
                <p className="truncate text-xs font-bold">{instituteDisplayName}</p>
                <p className="mt-0.5 text-[10px] text-blue-100/70">{t('Center code')}: {user.id}</p>
              </div>
            )}
          </aside>
        )}
        {user.role === 'candidate' && (
          <aside aria-label={t('Student sections')} className="sticky top-[112px] hidden h-[calc(100vh-128px)] w-[260px] shrink-0 self-start flex-col overflow-hidden rounded-2xl bg-gradient-to-b from-eltnoy-navy-900 to-eltnoy-navy-950 text-white shadow-lg lg:flex">
            <div className="border-b border-white/10 px-4 py-4">
              <p className="text-xs font-black uppercase tracking-[0.16em] text-blue-200">Student workspace</p>
              <p className="mt-1 text-[11px] text-blue-100/70">Applications, exams and results</p>
            </div>
            <nav className="min-h-0 flex-1 space-y-1 overflow-y-auto p-2" aria-label={t('Student navigation')}>
              {renderCandidateNavItems('desktop')}
            </nav>
            <div className="border-t border-white/10 px-4 py-3">
              <p className="truncate text-xs font-bold">{user.name}</p>
              <p className="mt-0.5 truncate text-[10px] text-blue-100/70">Student ID: {user.id}</p>
            </div>
          </aside>
        )}
        <div className={`min-w-0 flex-1 ${user.role === 'official' ? 'px-4 py-5 sm:px-6 sm:py-7 lg:px-8' : ''}`}>
        <Suspense fallback={PanelLoadingFallback}>
        {/* One page heading per section. The Create Examination wizard brings its own heading (it is the same wizard as
            Exam Management's), so the shell header is not repeated above it. */}
        {user.role !== 'official' && !(user.role === 'center' && activeInstituteSection === 'institute-create-exam') && !(user.role === 'center' && activeInstituteSection === 'institute-overview' && ['ET-001', 'ET-002', 'ET-003', 'ET-004', 'ET-005'].includes(instituteOrgTypeCode)) && <div className={`${user.role === 'center' && SELF_HEADED_INSTITUTE_SECTIONS.has(activeInstituteSection) ? 'mb-3' : 'mb-6'} flex flex-wrap items-end justify-between gap-4`}>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <p className={`text-xs font-bold uppercase tracking-[0.16em] ${
                user.role === 'candidate' ? 'text-blue-800' : 'text-sky-800'
              }`}>{t(theme.eyebrow)}</p>
              {user.role === 'center' && (
                <span className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-extrabold ${instituteOrgMeta.badgeClass}`}>
                  {instituteOrgMeta.shortLabel} · {instituteOrgMeta.code}
                </span>
              )}
            </div>
            <h1 className="mt-1 text-2xl font-black text-eltnoy-navy-800 sm:text-3xl">{user.role === 'center' ? activeInstituteSection === 'institute-overview' ? t('Welcome back, {name}').replace('{name}', instituteDisplayName) : t(selectedInstituteSection.label) : user.role === 'candidate' ? activeCandidateSection === 'dashboard' ? `Welcome back, ${user.name}` : t(selectedCandidateSection.label) : `${t(detail.title.replace('Login', '').trim())} ${t('Dashboard')}`}</h1>
            {/* Sections with their own header row show their own description and actions (no second description). */}
            {!(user.role === 'center' && SELF_HEADED_INSTITUTE_SECTIONS.has(activeInstituteSection)) && <p className="mt-1 text-sm text-slate-600">{user.role === 'center' ? (activeInstituteSection === 'institute-overview' && instituteOrgTypeCode !== 'ET-001' ? instituteOrgMeta.description : t(instituteSectionDescriptions[activeInstituteSection])) : user.role === 'candidate' ? t(candidateSectionDescriptions[activeCandidateSection]) : t(theme.description)}</p>}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {/* Overview: "Create institute form" and "Verify candidate" live in its Quick actions card (not repeated here). */}
            {user.role === 'candidate' && activeCandidateSection === 'dashboard' && (
              <>
                <button type="button" onClick={() => openCandidateSection('browse-exams')} className="inline-flex items-center gap-2 whitespace-nowrap rounded-lg border border-blue-700 bg-white px-4 py-2.5 text-sm font-bold text-blue-800 shadow-sm hover:bg-blue-50"><Search className="h-4 w-4" />Browse exams</button>
                <button type="button" onClick={() => openCandidateSection('apply-exam')} className="inline-flex items-center gap-2 whitespace-nowrap rounded-lg bg-blue-700 px-4 py-2.5 text-sm font-bold text-white shadow-sm hover:bg-blue-800"><PlusCircle className="h-4 w-4" />Apply now</button>
              </>
            )}
            {/* Self-headed sections load their own data and carry their own Refresh where they have one; this button
                reloads only the portal data (forms, profile, check-ins), which those sections do not show. */}
            {!(user.role === 'center' && SELF_HEADED_INSTITUTE_SECTIONS.has(activeInstituteSection)) && <button onClick={() => void refresh()} disabled={isLoading} className="inline-flex items-center gap-2 whitespace-nowrap rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60"><RefreshCw className={`h-4 w-4 ${isLoading ? 'animate-spin' : ''}`} /> {t('Refresh')}</button>}
          </div>
        </div>}
        {notice && <div role="status" className="mb-4 flex items-center justify-between rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800"><span className="flex items-center gap-2"><CheckCircle2 className="h-4 w-4" />{notice}</span><button onClick={() => setNotice(null)} aria-label="Dismiss message">×</button></div>}
        {error && <div role="alert" className="mb-4 rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800"><p>{error}</p></div>}
        {failedInstituteSections.length > 0 && (
          <div className="mb-5 space-y-3">
            {failedInstituteSections.map(([key]) => (
              <ErrorState
                key={key}
                title={t(instituteSectionErrors[key])}
                description={t('Figures that depend on this data show “—” until it loads. Please try again.')}
                retryLabel={t('Try again')}
                onRetry={() => { void retryLoadRef.current[key]?.(); }}
              />
            ))}
          </div>
        )}
        {failedAdminSections.length > 0 && (
          <div className="mb-5 space-y-3">
            {failedAdminSections.map(({ key, error: sectionError }) => {
              const section = key.slice('official:'.length);
              const title = navTabs.find((item) => item.id === section)?.label ?? section.replaceAll('-', ' ');
              return (
                <ErrorState
                  key={key}
                  title={`${t(title)} ${t('could not be loaded')}`}
                  description={sectionError}
                  retryLabel={t('Retry')}
                  onRetry={() => { void retryLoadRef.current[key]?.(); }}
                />
              );
            })}
          </div>
        )}
        {user.role === 'official' && tab !== 'overview' && adminTabSummary && (
          <section aria-label={`${activeAdminTitle} live summary`} className="mb-5 space-y-3">
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
              {adminTabSummary.cards.map((item, index) => (
                <article key={item.label} className="rounded-2xl border border-eltnoy-border bg-white p-4 shadow-sm">
                  <p className="text-xs font-bold text-slate-500">{item.label}</p>
                  <p className={`mt-2 text-2xl font-black ${index === 1 ? 'text-amber-800' : index === 2 ? 'text-emerald-800' : 'text-eltnoy-navy-800'}`}>{item.value}</p>
                </article>
              ))}
            </div>
            {adminTabSummary.searchKeys.length > 0 && (
              <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-eltnoy-border bg-white p-3 shadow-sm">
                <label className="relative min-w-[220px] flex-1">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <span className="sr-only">Search {activeAdminTitle}</span>
                  <input type="search" value={adminSectionSearch} onChange={(event) => setAdminSectionSearch(event.target.value)} maxLength={120} placeholder={`Search ${activeAdminTitle.toLowerCase()}`} className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pl-9 pr-3 text-sm focus:border-brand-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-brand-100" />
                </label>
                <span className="text-xs font-semibold text-slate-500">
                  {adminTabSummary.loaded ? `${adminTabSearchCount} matching live record${adminTabSearchCount === 1 ? '' : 's'}` : 'Live record count unavailable'}
                </span>
              </div>
            )}
          </section>
        )}
        {user.role === 'official' && tab === 'institution-documents' && (
          <InstitutionDocumentManagement role="official" canOpenDocuments={permissions.canOpenInstitutionDocuments} canReviewDocuments={permissions.canReviewInstitutionDocuments} />
        )}
        {user.role === 'official' && user.isSuperAdmin && tab === 'subscription-payments' && <SubscriptionPaymentsQueue />}
        {user.role === 'official' && user.isSuperAdmin && tab === 'website-management' && <WebsiteQueue />}
        {user.role === 'official' && user.isSuperAdmin && tab === 'institute-hub' && <SuperAdminInstituteHubPanel user={user} onDataChanged={() => void refresh()} />}
        {user.role === 'official' && user.isSuperAdmin && tab === 'marketing-enquiries' && <MarketingEnquiryRegisterPanel />}
        {user.role === 'official' && user.isSuperAdmin && tab === 'demo-trials' && <SuperAdminDemoCrmPanel />}
        {user.role === 'official' && user.isSuperAdmin && tab === 'eltnoy-wallet' && <SuperAdminEltnoyWalletPanel />}
        {user.role === 'official' && user.isSuperAdmin && tab === 'mcqcast-ops' && <SuperAdminMcqCastPanel />}
        {user.role === 'official' && user.isSuperAdmin && tab === 'balatalent-admin' && (
          <BalaTalentAuthoringConsole
            mode="admin"
            embedded
            initialTab="jobs"
            loggedInUser={user}
            authLoading={false}
            onHome={onHome}
            onLogin={onHome}
            onOpenDashboard={() => setTab('overview')}
          />
        )}
        {user.role === 'official' && user.isSuperAdmin && tab === 'revenue-ads' && <SuperAdminRevenueAdsPanel />}
            {user.role === 'official' && user.isSuperAdmin && tab === 'launch-approvals' && <SuperAdminLaunchApprovalPanel />}
        {user.role === 'official' && user.isSuperAdmin && tab === 'profile-requests' && <ProfileRequestQueue />}
            {user.role === 'official' && tab === 'notices' && (
              <section className="space-y-5">
                <form onSubmit={(event) => void createPortalNotice(event, permissions.canPublishNotices)} className="space-y-4 rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
                  <div>
                    <h2 className="text-lg font-extrabold text-eltnoy-navy-800">Homepage News Ticker (Patti) &amp; Public Notices</h2>
                    <p className="mt-1 text-sm text-slate-600">Published items scroll live across the homepage news bar right below the navigation menu, and also appear in Public Notices and site search.</p>
                  </div>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <label className="text-sm font-semibold text-slate-700">News headline / Notice title
                      <input required minLength={8} maxLength={180} value={noticeDraft.title} onChange={(event) => setNoticeDraft((draft) => ({ ...draft, title: event.target.value }))} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2.5 font-normal" placeholder="e.g., Registration open for ELTNOY National Scholarship Exam 2026" />
                    </label>
                    <label className="text-sm font-semibold text-slate-700">Category
                      <select value={noticeDraft.category} onChange={(event) => setNoticeDraft((draft) => ({ ...draft, category: event.target.value as NoticeDraft['category'] }))} className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 font-normal">
                        {(['Registration', 'Admit Card', 'Answer Key', 'Result', 'Circular'] as const).map((category) => <option key={category} value={category}>{category}</option>)}
                      </select>
                    </label>
                    <label className="text-sm font-semibold text-slate-700 sm:col-span-2">Short summary <span className="font-normal text-slate-400">(optional — auto-filled from headline if blank)</span>
                      <textarea maxLength={500} rows={2} value={noticeDraft.summary} onChange={(event) => setNoticeDraft((draft) => ({ ...draft, summary: event.target.value }))} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2.5 font-normal" placeholder="Short description shown when a visitor clicks the news headline" />
                    </label>
                    <label className="text-sm font-semibold text-slate-700 sm:col-span-2">Full notice details <span className="font-normal text-slate-400">(optional)</span>
                      <textarea maxLength={10000} rows={4} value={noticeDraft.fullContent} onChange={(event) => setNoticeDraft((draft) => ({ ...draft, fullContent: event.target.value }))} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2.5 font-normal" placeholder="Write the full notice details if needed. Line breaks are preserved." />
                    </label>
                    <label className="text-sm font-semibold text-slate-700">Reference number <span className="font-normal text-slate-400">(optional — auto-generated if blank)</span>
                      <input maxLength={80} pattern="[A-Za-z0-9._/-]*" value={noticeDraft.referenceNumber} onChange={(event) => setNoticeDraft((draft) => ({ ...draft, referenceNumber: event.target.value }))} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2.5 font-mono font-normal" placeholder="ELTNOY/NEWS/2026/001" />
                    </label>
                  </div>
                  {!permissions.canPublishNotices && (
                    <p className="rounded-lg bg-amber-50 p-3 text-xs leading-5 text-amber-900">{SUPER_ADMIN_ONLY_TEXT.noticePublishing}</p>
                  )}
                  <div className="flex flex-wrap items-center gap-3">
                    {permissions.canPublishNotices ? (
                      <>
                        <button disabled={isSavingNotice} type="submit" className="rounded-lg bg-brand-700 px-5 py-2.5 text-sm font-bold text-white hover:bg-brand-600 disabled:opacity-60">
                          {isSavingNotice ? 'Publishing…' : 'Publish Live to News Bar'}
                        </button>
                        <button disabled={isSavingNotice} type="button" onClick={() => void createPortalNotice(undefined, false)} className="rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-60">
                          Save as Draft
                        </button>
                      </>
                    ) : (
                      <button disabled={isSavingNotice} type="submit" className="rounded-lg bg-brand-700 px-5 py-2.5 text-sm font-bold text-white hover:bg-brand-600 disabled:opacity-60">
                        {isSavingNotice ? 'Saving…' : 'Save notice draft'}
                      </button>
                    )}
                  </div>
                </form>

                <section className="space-y-3">
                  <div>
                    <h2 className="text-lg font-extrabold text-eltnoy-navy-800">Published and unpublished updates</h2>
                    <p className="text-sm text-slate-600">Published items scroll live on the homepage news bar. Unpublished items stay hidden.</p>
                  </div>
                  {filteredList('notices').length ? filteredList('notices').map((item) => (
                    <article key={String(item.id)} className="flex flex-wrap items-start justify-between gap-4 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="font-bold text-slate-900">{String(item.title)}</h3>
                          <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${item.is_published ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-100 text-slate-600'}`}>{item.is_published ? 'Live on News Bar' : 'Draft'}</span>
                        </div>
                        <p className="mt-1 text-xs text-slate-500">{String(item.category)} · {String(item.reference_number)} · {new Date(String(item.created_at)).toLocaleString()}</p>
                        <p className="mt-2 text-sm text-slate-600">{String(item.summary)}</p>
                      </div>
                      {permissions.canPublishNotices
                        ? <button type="button" onClick={() => void publishAdminRecord(`/api/admin/notices/${encodeURIComponent(String(item.id))}`, !Boolean(item.is_published), 'Notice')} className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50">{item.is_published ? 'Unpublish' : 'Publish'}</button>
                        : <span className="text-xs text-slate-500">{SUPER_ADMIN_ONLY_TEXT.noticePublishing}</span>}
                    </article>
                  )) : <p className="rounded-xl border border-dashed border-slate-300 bg-white p-6 text-sm text-slate-500">No portal updates yet. Publish the first headline above to start scrolling news.</p>}
                </section>
              </section>
            )}

            {user.role === 'official' && tab === 'admit-cards' && (
              <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
                <div className="flex items-start gap-3">
                  <Upload className="mt-1 h-5 w-5 text-blue-800" />
                  <div>
                    <h2 className="text-lg font-extrabold text-eltnoy-navy-800">Bulk admit-card upload</h2>
                    <p className="mt-1 text-sm text-slate-600">Upload an Excel workbook with an AdmitCards worksheet. Rows are matched to existing applications and published immediately; the whole upload rolls back if any row is invalid.</p>
                    {!permissions.canWriteAdmitCards && <p role="note" className="mt-3 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">{SUPER_ADMIN_ONLY_TEXT.admitCards}</p>}
                    {permissions.canWriteAdmitCards && <>
                    <button type="button" onClick={downloadUploadTemplates} className="mt-3 inline-flex items-center gap-2 text-sm font-bold text-brand-800 hover:underline"><Download className="h-4 w-4" /> Download Excel templates</button>
                    <ExcelUploadDropzone busy={uploading === 'admit-cards'} disabled={uploading !== null} onFile={(file) => { void uploadWorkbook('admit-cards', file); }} />
                    <p className="mt-2 text-xs text-slate-500">Required columns are provided in the template. A successful upload publishes cards so candidates can look them up.</p>
                    </>}
                  </div>
                </div>
              </section>
            )}

            {user.role === 'official' && tab === 'online-exams' && (
              <section className="space-y-5">
                <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
                  <h2 className="text-lg font-extrabold text-eltnoy-navy-800">Create online exam from Excel</h2>
                  <p className="mt-1 text-sm text-slate-600">Upload one exam per workbook. Questions and correct answers are stored server-side; candidates never receive the answer key. New or replaced rows stay unpublished until reviewed.</p>
                  {!permissions.canCorrectPublishedContent && <p role="note" className="mt-3 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">{SUPER_ADMIN_ONLY_TEXT.draftImports} {SUPER_ADMIN_ONLY_TEXT.publishing}</p>}
                  <button type="button" onClick={downloadUploadTemplates} className="mt-3 inline-flex items-center gap-2 text-sm font-bold text-brand-800 hover:underline"><Download className="h-4 w-4" /> Download Excel templates</button>
                  <ExcelUploadDropzone busy={uploading === 'online-exams'} disabled={uploading !== null} onFile={(file) => { void uploadWorkbook('online-exams', file); }} />
                </div>
                <section className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-sm">
                  <table className="w-full min-w-[640px] text-left text-sm">
                    <thead className="bg-slate-50 text-xs uppercase text-slate-500"><tr><th className="p-4">Exam</th><th className="p-4">Questions</th><th className="p-4">Duration</th><th className="p-4">Status</th><th className="p-4">Action</th></tr></thead>
                    <tbody className="divide-y divide-slate-100">{filteredList('onlineExams').map((exam) => <tr key={String(exam.exam_code)}><td className="p-4 font-bold">{String(exam.exam_name)}<span className="block text-xs text-slate-500">{String(exam.exam_code)}</span></td><td className="p-4">{String(exam.question_count)}</td><td className="p-4">{String(exam.duration_minutes)} min</td><td className="p-4">{exam.is_published ? 'Published' : 'Draft'}</td><td className="p-4">{permissions.canPublishOnlineExams ? <button type="button" onClick={() => void publishAdminRecord(`/api/admin/online-exams/${encodeURIComponent(String(exam.exam_code))}`, !Boolean(exam.is_published), 'Online exam')} className="rounded-lg bg-brand-700 px-3 py-2 text-xs font-bold text-white hover:bg-brand-600">{exam.is_published ? 'Unpublish' : 'Publish exam'}</button> : <span className="text-xs text-slate-500">Super Admin only</span>}</td></tr>)}</tbody>
                  </table>
                </section>
              </section>
            )}

            {user.role === 'official' && tab === 'answer-keys' && (
              <section className="space-y-5">
                <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
                  <h2 className="text-lg font-extrabold text-eltnoy-navy-800">Upload official answer keys</h2>
                  <p className="mt-1 text-sm text-slate-600">Import exam-specific questions and correct options from the AnswerKeys worksheet. Imports remain drafts; publish only after verification.</p>
                  {!permissions.canCorrectPublishedContent && <p role="note" className="mt-3 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">{SUPER_ADMIN_ONLY_TEXT.draftImports} {SUPER_ADMIN_ONLY_TEXT.publishing}</p>}
                  <button type="button" onClick={downloadUploadTemplates} className="mt-3 inline-flex items-center gap-2 text-sm font-bold text-brand-800 hover:underline"><Download className="h-4 w-4" /> Download Excel templates</button>
                  <ExcelUploadDropzone busy={uploading === 'answer-keys'} disabled={uploading !== null} onFile={(file) => { void uploadWorkbook('answer-keys', file); }} />
                </div>
                <section className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-sm">
                  <table className="w-full min-w-[600px] text-left text-sm">
                    <thead className="bg-slate-50 text-xs uppercase text-slate-500"><tr><th className="p-4">Exam</th><th className="p-4">Questions</th><th className="p-4">Status</th><th className="p-4">Action</th></tr></thead>
                    <tbody className="divide-y divide-slate-100">{filteredList('answerKeys').map((exam) => <tr key={String(exam.exam_code)}><td className="p-4 font-bold">{String(exam.exam_code)}</td><td className="p-4">{String(exam.question_count)}</td><td className="p-4">{exam.is_published ? 'Published' : 'Draft'}</td><td className="p-4">{permissions.canPublishAnswerKeys ? <button type="button" onClick={() => void publishAdminRecord(`/api/admin/answer-keys/${encodeURIComponent(String(exam.exam_code))}`, !Boolean(exam.is_published), 'Answer key')} className="rounded-lg bg-brand-700 px-3 py-2 text-xs font-bold text-white hover:bg-brand-600">{exam.is_published ? 'Unpublish' : 'Publish key'}</button> : <span className="text-xs text-slate-500">Super Admin only</span>}</td></tr>)}</tbody>
                  </table>
                </section>
              </section>
            )}

            {user.role === 'official' && user.isSuperAdmin && tab === 'platform-staff' && <PlatformStaffAdminPanel />}
            {user.role === 'official' && user.isSuperAdmin && tab === 'institute-verification' && <InstituteVerificationPanel />}
            {user.role === 'official' && user.isSuperAdmin && tab === 'audit-log' && <AuditLogPanel />}
            {user.role === 'official' && user.isSuperAdmin && tab === 'merit-lists' && <MeritListPanel />}
            {user.role === 'official' && user.isSuperAdmin && tab === 'institute-reviews' && <InstituteWorkspaceReviewPanel />}
            {user.role === 'official' && user.isSuperAdmin && tab === 'question-review' && <QuestionReviewPanel />}
            {user.role === 'official' && user.isSuperAdmin && tab === 'record-review' && <RecordReviewPanel />}

            {user.role === 'official' && user.isSuperAdmin && tab === 'data-export' && (
              <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
                <div className="flex items-start gap-4">
                  <Download className="mt-1 h-6 w-6 text-blue-800" />
                  <div>
                    <h2 className="text-lg font-extrabold text-eltnoy-navy-800">Download complete admin data</h2>
                    <p className="mt-1 max-w-3xl text-sm leading-6 text-slate-600">Export operational records into one Excel workbook with separate worksheets for accounts, applications, exams, notices, admit cards, check-ins, helpdesk, practice attempts, results, answer keys, and online exams.</p>
                    <p className="mt-2 text-xs text-slate-500">Passwords, password hashes, session tokens, and session records are never included. Applicant personal details in the workbook must be handled securely.</p>
                    <button type="button" onClick={() => void downloadAdminWorkbook()} className="mt-5 inline-flex items-center gap-2 rounded-lg bg-brand-700 px-4 py-2.5 text-sm font-bold text-white hover:bg-brand-600"><Download className="h-4 w-4" /> Download Excel workbook</button>
                  </div>
                </div>
              </section>
            )}

            {user.role === 'official' && tab === 'exams' && (
              <div className="grid gap-5 xl:grid-cols-[0.9fr_1.1fr]">
                <form onSubmit={(event) => void createExam(event)} className="space-y-4 rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
                  <div className="flex items-center gap-2">
                    <PlusCircle className="h-5 w-5 text-brand-700" />
                    <div>
                      <h2 className="text-lg font-extrabold text-eltnoy-navy-800">Create exam application form</h2>
                      <p className="text-xs text-slate-500">New forms stay hidden until you publish them.</p>
                    </div>
                  </div>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <label className="text-sm font-semibold text-slate-700">Exam code
                      <input required maxLength={30} pattern="[A-Za-z0-9-]+" value={examDraft.code} onChange={(event) => setExamField('code', event.target.value.toUpperCase())} placeholder="e.g. ENT-2027" className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm uppercase" />
                    </label>
                    <label className="text-sm font-semibold text-slate-700">Exam category
                      <select value={examDraft.category} onChange={(event) => setExamField('category', event.target.value as ExamDraft['category'])} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm">
                        <option value="Undergraduate">Undergraduate</option><option value="Scholarship">Scholarship</option><option value="Teacher">Teacher</option><option value="Professional">Professional</option>
                      </select>
                    </label>
                  </div>
                  <label className="block text-sm font-semibold text-slate-700">Public exam title
                    <input required maxLength={160} value={examDraft.name} onChange={(event) => setExamField('name', event.target.value)} placeholder="Exam name shown to candidates" className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm" />
                  </label>
                  <label className="block text-sm font-semibold text-slate-700">Who can apply?
                    <input required maxLength={200} value={examDraft.targetAudience} onChange={(event) => setExamField('targetAudience', event.target.value)} placeholder="Eligibility summary / target candidates" className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm" />
                  </label>
                  <div className="grid gap-3 sm:grid-cols-4">
                    <label className="text-sm font-semibold text-slate-700">Applications open
                      <input required type="date" value={examDraft.regStart} onChange={(event) => setExamField('regStart', event.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-2 py-2.5 text-sm" />
                    </label>
                    <label className="text-sm font-semibold text-slate-700">Applications close
                      <input required type="date" min={examDraft.regStart || undefined} value={examDraft.regEnd} onChange={(event) => setExamField('regEnd', event.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-2 py-2.5 text-sm" />
                    </label>
                    <label className="text-sm font-semibold text-slate-700">Exam date
                      <input required type="date" value={examDraft.examDate} onChange={(event) => setExamField('examDate', event.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-2 py-2.5 text-sm" />
                    </label>
                    <label className="text-sm font-semibold text-slate-700">Exam time zone
                      <input required maxLength={64} value={examDraft.timeZone} onChange={(event) => setExamField('timeZone', event.target.value)} placeholder="Asia/Kolkata" aria-describedby="exam-time-zone-help" className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm" />
                      <span id="exam-time-zone-help" className="mt-1 block text-xs font-normal text-slate-500">IANA name, e.g. Europe/London</span>
                    </label>
                  </div>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <label className="text-sm font-semibold text-slate-700">Application fee (display only)
                      <input required maxLength={80} value={examDraft.fee} onChange={(event) => setExamField('fee', event.target.value)} placeholder="Free / ₹ amount" className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm" />
                    </label>
                    <label className="text-sm font-semibold text-slate-700">Duration
                      <input required maxLength={80} value={examDraft.duration} onChange={(event) => setExamField('duration', event.target.value)} placeholder="e.g. 120 minutes" className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm" />
                    </label>
                  </div>
                  <label className="block text-sm font-semibold text-slate-700">Exam mode
                    <input required maxLength={100} value={examDraft.mode} onChange={(event) => setExamField('mode', event.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm" />
                  </label>
                  <label className="block text-sm font-semibold text-slate-700">Shift / timing information
                    <input required maxLength={200} value={examDraft.shifts} onChange={(event) => setExamField('shifts', event.target.value)} placeholder="Exam schedule details" className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm" />
                  </label>
                  <p className="rounded-lg bg-amber-50 p-3 text-xs leading-5 text-amber-900">Publishing makes this form public. The fee is informational only; online payment and file uploads are not configured.</p>
                  <button disabled={isSavingExam} type="submit" className="inline-flex items-center gap-2 rounded-lg bg-eltnoy-navy-800 px-4 py-2.5 text-sm font-bold text-white hover:bg-blue-900 disabled:opacity-60">
                    <PlusCircle className="h-4 w-4" /> {isSavingExam ? 'Saving draft…' : 'Save as draft'}
                  </button>
                </form>

                <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
                  <div className="mb-4 flex items-center justify-between gap-3">
                    <div><h2 className="text-lg font-extrabold text-eltnoy-navy-800">Exam forms</h2><p className="text-xs text-slate-500">Only published forms appear on the public website.</p></div>
                    <span className="rounded-full bg-brand-50 px-3 py-1 text-xs font-bold text-brand-800">{filteredList('exams').length} shown</span>
                  </div>
                  {filteredList('exams').length ? (
                    <div className="space-y-3">
                      {filteredList('exams').map((exam) => (
                        <article key={String(exam.id)} className="rounded-lg border border-slate-200 p-4">
                          <div className="flex flex-wrap items-start justify-between gap-3">
                            <div>
                              <div className="flex flex-wrap items-center gap-2"><h3 className="font-bold text-slate-900">{String(exam.name)}</h3><span className="rounded bg-slate-100 px-2 py-0.5 font-mono text-xs">{String(exam.code)}</span></div>
                              <p className="mt-1 text-xs text-slate-500">Apply: {String(exam.regStart)} — {String(exam.regEnd)} · Exam: {String(exam.examDate)} · {String(exam.timeZone)}</p>
                            </div>
                            <span className={`rounded-full px-2.5 py-1 text-xs font-bold ${exam.isPublished ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'}`}>{exam.isPublished ? 'Published' : 'Draft'}</span>
                          </div>
                          <p className="mt-2 text-sm text-slate-600">{String(exam.targetAudience)} · Fee shown: {String(exam.fee)}</p>
                          <button type="button" onClick={() => void setExamPublished(String(exam.id), !Boolean(exam.isPublished))} className={`mt-3 inline-flex items-center gap-2 rounded-lg px-3 py-2 text-xs font-bold ${exam.isPublished ? 'border border-slate-300 text-slate-700 hover:bg-slate-50' : 'bg-brand-700 text-white hover:bg-brand-600'}`}>
                            {exam.isPublished ? <><EyeOff className="h-4 w-4" /> Unpublish</> : <><Eye className="h-4 w-4" /> Publish on website</>}
                          </button>
                        </article>
                      ))}
                    </div>
                  ) : <p className="rounded-lg bg-slate-50 p-5 text-sm text-slate-600">No exam forms yet. Create one and publish it when verified.</p>}
                </section>
              </div>
            )}

            {user.role === 'official' && tab === 'institutes' && (
              <div className="space-y-6">
              {user.isSuperAdmin && (
                <RegistrationReviewPanel onDataChanged={() => void refresh()} />
              )}
              {!user.isSuperAdmin && (<>
              <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
                <h2 className="text-lg font-extrabold text-eltnoy-navy-800">Pending document-submission cycles</h2>
                <p className="mt-1 text-sm text-slate-500">Review visibility only. Category counts do not satisfy or enforce an approval gate; document uploads and completeness policy remain disabled.</p>
                {filteredList('institutionSubmissionCycles').length ? (
                  <div className="mt-3 space-y-3">
                    {filteredList('institutionSubmissionCycles').map((submission) => {
                      const counts = submission.category_counts && typeof submission.category_counts === 'object'
                        ? submission.category_counts as Record<string, unknown>
                        : {};
                      const missing = Array.isArray(submission.missing_categories)
                        ? submission.missing_categories.map(String)
                        : [];
                      const hasCycle = Boolean(submission.cycle_id);
                      return (
                        <article key={String(submission.institution_id)} className="rounded-lg border border-slate-200 p-4">
                          <div className="flex flex-wrap justify-between gap-2">
                            <div>
                              <h3 className="font-bold text-slate-900">{String(submission.display_name)}</h3>
                              <p className="text-xs text-slate-500">{String(submission.login_id)} · Account {String(submission.account_status)}</p>
                            </div>
                            <span className="text-xs font-semibold text-slate-600">
                              {hasCycle
                                ? `Cycle ${String(submission.submission_version)} · ${String(submission.source_type)}`
                                : 'No submission cycle recorded'}
                            </span>
                          </div>
                          <p className="mt-2 text-sm text-slate-700">
                            {hasCycle
                              ? `Documents by confirmed category: ${Object.entries(counts).map(([category, count]) => `${category}: ${String(count)}`).join(' · ')}`
                              : 'This existing pending account predates submission-cycle tracking.'}
                          </p>
                          {hasCycle && missing.length > 0 && (
                            <p className="mt-1 text-xs text-slate-500">No document record yet for: {missing.join(', ')}</p>
                          )}
                        </article>
                      );
                    })}
                  </div>
                ) : <p className="mt-3 text-sm text-slate-500">No pending submission cycles are available.</p>}
              </section>
              <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
                <div className="mb-4">
                  <h2 className="text-lg font-extrabold text-eltnoy-navy-800">Organisation registration requests</h2>
                  <p className="mt-1 text-sm text-slate-500">Approve access only after independently verifying the organisation. Organisation forms, profile changes, credits, and withdrawals are managed separately below.</p>
                </div>
                {filteredList('institutes').length ? (
                  <div className="space-y-3">
                    {filteredList('institutes').map((institute) => (
                      <article key={String(institute.id)} className="flex flex-wrap items-center justify-between gap-4 rounded-lg border border-slate-200 p-4">
                        <div>
                          <h3 className="font-bold text-slate-900">{String(institute.display_name)}</h3>
                          <p className="mt-1 text-sm text-slate-600">Organisation ID: <span className="font-mono">{String(institute.login_id)}</span></p>
                          <p className="text-sm text-slate-600">Contact: {String(institute.contact_email || 'Not provided')}</p>
                          <p className="mt-1 text-sm text-slate-600">Registration no.: <span className="font-mono">{String(institute.registration_number || 'Not provided')}</span></p>
                          <p className="text-sm text-slate-600">Registered address: {String(institute.registered_address || 'Not provided')}</p>
                          {typeof institute.website === 'string' && institute.website.length > 0 && <p className="text-sm text-slate-600">Website: {institute.website}</p>}
                          <p className="mt-1 text-xs text-slate-500">Submitted {new Date(String(institute.created_at)).toLocaleString()}</p>
                        </div>
                        <div className="flex flex-col items-start gap-2">
                          <span className={`rounded-full px-2.5 py-1 text-xs font-bold capitalize ${
                            institute.account_status === 'approved' ? 'bg-emerald-100 text-emerald-800'
                              : institute.account_status === 'rejected' ? 'bg-rose-100 text-rose-800'
                                : 'bg-amber-100 text-amber-800'
                          }`}>{String(institute.account_status)}</span>
                          {institute.account_status === 'pending' && (
                            <div className="space-y-2">
                              <label className="block text-xs font-semibold text-slate-700">
                                Decision reason (10–1,000 characters)
                                <textarea
                                  required
                                  minLength={10}
                                  maxLength={1000}
                                  rows={2}
                                  value={institutionDecisionReasons[String(institute.id)] || ''}
                                  onChange={(event) => setInstitutionDecisionReasons((reasons) => ({
                                    ...reasons,
                                    [String(institute.id)]: event.target.value,
                                  }))}
                                  className="mt-1 block w-full min-w-64 rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal"
                                />
                              </label>
                              <div className="flex flex-wrap gap-2">
                                <button
                                  type="button"
                                  disabled={savingInstitutionDecisionId === institute.id || (institutionDecisionReasons[String(institute.id)] || '').trim().length < 10}
                                  onClick={() => void setInstituteApproval(String(institute.id), 'approved', institutionDecisionReasons[String(institute.id)] || '')}
                                  className="rounded-lg bg-brand-700 px-3 py-2 text-xs font-bold text-white hover:bg-brand-600 disabled:opacity-50"
                                >Approve access</button>
                                <button
                                  type="button"
                                  disabled={savingInstitutionDecisionId === institute.id || (institutionDecisionReasons[String(institute.id)] || '').trim().length < 10}
                                  onClick={() => void setInstituteApproval(String(institute.id), 'rejected', institutionDecisionReasons[String(institute.id)] || '')}
                                  className="rounded-lg border border-rose-300 px-3 py-2 text-xs font-bold text-rose-700 hover:bg-rose-50 disabled:opacity-50"
                                >Reject</button>
                              </div>
                            </div>
                          )}

                        </div>
                      </article>
                    ))}
                  </div>
                ) : <p className="rounded-lg bg-slate-50 p-5 text-sm text-slate-600">No organisation registrations yet.</p>}
              </section>
              </>)}

              <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
                <h2 className="text-lg font-extrabold text-eltnoy-navy-800">Organisation form review</h2>
                {filteredList('instituteForms').length ? <div className="mt-3 space-y-3">{filteredList('instituteForms').map((form) => <article key={String(form.id)} className="rounded-lg border border-slate-200 p-4"><div className="flex flex-wrap items-start justify-between gap-3"><div><h3 className="font-bold text-slate-900">{String(form.title)}</h3><p className="text-xs text-slate-500">{String(form.institute_name)} · {String(form.login_id)} · {form.form_type === 'teacher_recruitment' ? 'Teacher recruitment' : 'Exam application'}</p></div><span className="text-xs font-bold capitalize text-slate-600">{String(form.status)}</span></div><p className="mt-2 text-sm text-slate-700">{String(form.description)}</p><p className="mt-1 text-xs text-slate-500">Eligibility: {String(form.eligibility)}{form.application_deadline ? ` · Deadline: ${String(form.application_deadline).slice(0, 10)}` : ''}</p>{typeof form.external_url === 'string' && <a href={form.external_url} target="_blank" rel="noreferrer" className="mt-1 inline-block text-xs font-semibold text-brand-800 underline">Application link</a>}{form.status === 'pending' && <div className="mt-3 flex gap-2"><button type="button" onClick={() => void reviewInstituteRecord(`/api/admin/institute-forms/${encodeURIComponent(String(form.id))}`, 'approved', 'Organisation form approved and published.')} className="rounded-lg bg-brand-700 px-3 py-2 text-xs font-bold text-white hover:bg-brand-600">Approve and publish</button><button type="button" onClick={() => void reviewInstituteRecord(`/api/admin/institute-forms/${encodeURIComponent(String(form.id))}`, 'rejected', 'Organisation form rejected.')} className="rounded-lg border border-rose-300 px-3 py-2 text-xs font-bold text-rose-700">Reject</button></div>}</article>)}</div> : <p className="mt-3 text-sm text-slate-500">No organisation forms submitted.</p>}
              </section>

              </div>
            )}

            {user.role === 'official' && tab === 'institute-wallet' && (
              <div className="space-y-6">
              <section id="admin-institute-wallet" className="scroll-mt-24 rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
                <h2 className="flex items-center gap-2 text-lg font-extrabold text-eltnoy-navy-800"><Wallet className="h-5 w-5" /> Organisation wallet management</h2>
                <p className="mt-1 text-sm text-slate-500">Before recording a credit, independently verify the application-fee payment. This does not connect to a payment gateway.</p>
                {!permissions.canCreditWallets && <p role="note" className="mt-3 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">{SUPER_ADMIN_ONLY_TEXT.wallet}</p>}
                <div className="mt-3 space-y-3">{filteredList('institutes').filter((institute) => institute.account_status === 'approved').map((institute) => {
                  const balance = list('walletBalances').find((item) => item.institute_id === institute.id);
                  return <article key={String(institute.id)} className="rounded-lg border border-slate-200 p-4"><div className="flex flex-wrap justify-between gap-2"><div><h3 className="font-bold">{String(institute.display_name)}</h3><p className="text-xs text-slate-500">{String(institute.login_id)}</p></div><strong>{formatPaise(balance?.balance_paise ?? 0)}</strong></div>{permissions.canCreditWallets && <form onSubmit={(event) => void recordInstituteCredit(event, String(institute.id))} className="mt-3 grid gap-2 sm:grid-cols-[140px_1fr_1fr_auto]"><input name="amount" required inputMode="decimal" pattern="[0-9]+(\.[0-9]{1,2})?" placeholder="Amount ₹" aria-label="Credit amount in rupees" className="rounded-lg border border-slate-300 px-3 py-2 text-sm" /><input name="paymentReference" required minLength={3} maxLength={120} pattern="[A-Za-z0-9._/-]+" placeholder="Verified payment reference" aria-label="Verified payment reference" className="rounded-lg border border-slate-300 px-3 py-2 text-sm" /><input name="description" required minLength={3} maxLength={300} placeholder="Reason / fee details" aria-label="Credit description" className="rounded-lg border border-slate-300 px-3 py-2 text-sm" /><button type="submit" className="rounded-lg bg-blue-900 px-3 py-2 text-xs font-bold text-white">Record credit</button></form>}</article>;
                })}</div>
                <h3 className="mt-6 font-bold text-slate-800">Withdrawal requests</h3>
                {filteredList('withdrawals').length ? <div className="mt-3 space-y-3">{filteredList('withdrawals').map((withdrawal) => <article key={String(withdrawal.id)} className="rounded-lg border border-slate-200 p-4"><div className="flex flex-wrap justify-between gap-2"><div><strong>{String(withdrawal.institute_name)} · {String(withdrawal.login_id)}</strong><p className="text-sm">{formatPaise(withdrawal.amount_paise)} · <span className="capitalize">{String(withdrawal.status)}</span></p></div><span className="text-xs text-slate-500">{new Date(String(withdrawal.created_at)).toLocaleDateString()}</span></div>{permissions.canManageWithdrawals && withdrawal.status === 'pending' && <div className="mt-3 flex gap-2"><button type="button" onClick={() => void updateInstituteWithdrawal(String(withdrawal.id), 'approved')} className="rounded-lg bg-brand-700 px-3 py-2 text-xs font-bold text-white hover:bg-brand-600">Approve</button><button type="button" onClick={() => void updateInstituteWithdrawal(String(withdrawal.id), 'rejected')} className="rounded-lg border border-rose-300 px-3 py-2 text-xs font-bold text-rose-700">Reject</button></div>}{permissions.canManageWithdrawals && withdrawal.status === 'approved' && (() => { const paymentState = withdrawalPaymentState(user, withdrawal); return <div className="mt-3 flex flex-wrap gap-2">{paymentState === 'allowed' ? <><input value={transferReferences[String(withdrawal.id)] || ''} onChange={(event) => setTransferReferences((refs) => ({ ...refs, [String(withdrawal.id)]: event.target.value }))} required minLength={3} maxLength={120} pattern="[A-Za-z0-9._/-]+" placeholder="Manual transfer reference" aria-label={`Manual transfer reference for ${String(withdrawal.login_id)}`} className="min-w-60 rounded-lg border border-slate-300 px-3 py-2 text-sm" /><button type="button" onClick={() => void updateInstituteWithdrawal(String(withdrawal.id), 'paid')} className="rounded-lg bg-brand-700 px-3 py-2 text-xs font-bold text-white hover:bg-brand-600">Mark paid</button></> : <p role="note" className="basis-full text-xs text-amber-800">{paymentState === 'maker_checker' ? SUPER_ADMIN_ONLY_TEXT.makerChecker : SUPER_ADMIN_ONLY_TEXT.approverUnknown}</p>}<button type="button" onClick={() => void updateInstituteWithdrawal(String(withdrawal.id), 'rejected')} className="rounded-lg border border-rose-300 px-3 py-2 text-xs font-bold text-rose-700">Cancel approval</button></div>; })()}</article>)}</div> : <p className="mt-2 text-sm text-slate-500">No withdrawal requests.</p>}
              </section>
              </div>
            )}

            {user.role === 'center' && activeInstituteSection === 'institute-overview' && (
              <CategoryDashboardOverview
                orgTypeCode={instituteOrgTypeCode}
                instituteName={instituteDisplayName}
                instituteCode={typeof rawCenterProfile.institute_code === 'string' && rawCenterProfile.institute_code ? rawCenterProfile.institute_code : user.id}
                logoUrl={instituteLogoUrl}
                forms={list('forms')}
                checkins={list('checkins')}
                summary={data.dashboardSummary}
                workspaceState={getDashboardSectionContentState(sectionStatuses['center:workspace'])}
                checkinsState={getDashboardSectionContentState(sectionStatuses['center:checkins'])}
                availableBalance={data.availablePaise === undefined ? '—' : formatPaise(data.availablePaise)}
                onNavigateSection={jumpToInstituteSection}
                onOpenWallet={openWallet}
                onOpenPublicWebsite={openInstitutePublicWebsite}
                publicWebsiteUrl={institutePublicWebsiteUrl}
              />
            )}
            {user.role === 'official' && tab === 'overview' && (
              <div className="space-y-5">
                <section className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-brand-100 bg-gradient-to-r from-white via-brand-50 to-white p-5 shadow-sm">
                  <div>
                    <p className="text-xs font-extrabold uppercase tracking-[0.14em] text-brand-800">Approve · Review · Publish</p>
                    <h2 className="mt-1 text-xl font-black text-eltnoy-navy-800 sm:text-2xl">Welcome, Super Admin!</h2>
                    <p className="mt-1 text-sm text-slate-600">Manage organisation access and the content shown across ELTNOY.</p>
                  </div>
                  <span className="inline-flex items-center gap-2 rounded-full border border-emerald-200 bg-white px-3 py-1.5 text-xs font-bold text-emerald-800">
                    <span className={`h-2 w-2 rounded-full ${failedAdminSections.length ? 'bg-amber-500' : 'bg-emerald-500'}`} />
                    {t(adminDataStatus)}
                  </span>
                </section>

                <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4" aria-label="Live platform overview">
                  {[
                    { label: 'Pending Approvals', value: adminMetric(pendingApprovalCount, pendingApprovalSourcesLoaded), icon: ClipboardCheck, tone: 'bg-amber-50 text-amber-800', tab: 'institutes', enabled: visibleNavTabs.some((item) => item.id === 'institutes') },
                    { label: 'Published Content', value: adminMetric(publishedContentCount, publishedContentSourcesLoaded), icon: CheckCircle2, tone: 'bg-emerald-50 text-emerald-800', tab: 'notices', enabled: visibleNavTabs.some((item) => item.id === 'notices') },
                    { label: 'Total Organisations', value: adminMetric(list('institutes').length, adminSectionLoaded('institutes')), icon: Building2, tone: 'bg-brand-50 text-brand-800', tab: 'institutes', enabled: visibleNavTabs.some((item) => item.id === 'institutes') },
                    { label: 'Total Applications', value: adminSectionLoaded('stats') && Number.isFinite(Number(dashboardStats.applications)) ? adminMetric(Number(dashboardStats.applications), true) : '—', icon: FileText, tone: 'bg-violet-50 text-violet-800', tab: 'applications', enabled: visibleNavTabs.some((item) => item.id === 'applications') },
                  ].map((item) => {
                    const CardIcon = item.icon;
                    return (
                      <button key={item.label} type="button" disabled={!item.enabled} onClick={() => openAdminTab(item.tab)} className="rounded-2xl border border-eltnoy-border bg-white p-4 text-left shadow-sm transition hover:-translate-y-0.5 hover:border-brand-200 hover:shadow-md disabled:cursor-default disabled:hover:translate-y-0 disabled:hover:border-eltnoy-border disabled:hover:shadow-sm">
                        <div className="flex items-center justify-between gap-3">
                          <p className="text-sm font-bold text-slate-600">{item.label}</p>
                          <span className={`grid h-10 w-10 place-items-center rounded-xl ${item.tone}`}><CardIcon className="h-5 w-5" /></span>
                        </div>
                        <p className="mt-3 text-2xl font-black tracking-tight text-eltnoy-navy-800">{item.value}</p>
                      </button>
                    );
                  })}
                </section>

                <div className="grid gap-5 xl:grid-cols-[minmax(0,1.25fr)_minmax(300px,0.75fr)]">
                  <section className="rounded-2xl border border-eltnoy-border bg-white p-5 shadow-sm sm:p-6" aria-labelledby="admin-platform-overview">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <h3 id="admin-platform-overview" className="text-lg font-extrabold text-eltnoy-navy-800">Platform Overview</h3>
                        <p className="mt-1 text-sm text-slate-500">Applications, exam forms, and results recorded by month.</p>
                      </div>
                      <div className="flex flex-wrap gap-3 text-xs font-semibold text-slate-600">
                        {[['Applications', '#6D28D9'], ['Exams', '#15803D'], ['Results', '#D97706']].map(([label, color]) => <span key={label} className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm" style={{ backgroundColor: color }} />{label}</span>)}
                      </div>
                    </div>
                    {!adminTrendSourcesLoaded ? (
                      <p role="status" className="mt-5 rounded-xl border border-dashed border-slate-300 bg-slate-50 p-6 text-sm text-slate-600">
                        {isLoading ? 'Loading live activity records…' : 'Trend unavailable until all source records are loaded.'}
                      </p>
                    ) : !adminTrendHasRecords ? (
                      <p className="mt-5 rounded-xl border border-dashed border-slate-300 bg-slate-50 p-6 text-sm text-slate-600">No application, exam, or result records were created in the last six months.</p>
                    ) : (
                      <svg className="mt-4 h-56 w-full" viewBox="0 0 600 220" role="img" aria-labelledby="admin-trend-title admin-trend-description">
                        <title id="admin-trend-title">Platform records by month</title>
                        <desc id="admin-trend-description">Monthly counts of applications, exam forms, and results from live API records.</desc>
                        {[0, 1, 2, 3].map((line) => {
                          const y = 170 - line * 42;
                          return <line key={line} x1="30" y1={y} x2="590" y2={y} stroke="#E6E1F2" strokeDasharray={line === 0 ? undefined : '3 4'} />;
                        })}
                        {adminTrendRows.map((month, index) => {
                          const plotLeft = 34;
                          const groupWidth = 92;
                          const barWidth = 14;
                          const gap = 4;
                          const startX = plotLeft + index * groupWidth + (groupWidth - (barWidth * 3 + gap * 2)) / 2;
                          const values = [
                            { count: month.applications, color: '#6D28D9', label: 'applications' },
                            { count: month.exams, color: '#15803D', label: 'exam forms' },
                            { count: month.results, color: '#D97706', label: 'results' },
                          ];
                          return (
                            <g key={month.key}>
                              {values.map((series, seriesIndex) => {
                                const height = (series.count / adminTrendMaximum) * 126;
                                return <rect key={series.label} x={startX + seriesIndex * (barWidth + gap)} y={170 - height} width={barWidth} height={height} rx="3" fill={series.color}><title>{`${month.label}: ${series.count} ${series.label}`}</title></rect>;
                              })}
                              <text x={plotLeft + index * groupWidth + groupWidth / 2} y="196" textAnchor="middle" fill="#5E5878" fontSize="11" fontWeight="600">{month.label}</text>
                            </g>
                          );
                        })}
                      </svg>
                    )}
                  </section>

                  <section className="rounded-2xl border border-eltnoy-border bg-white p-5 shadow-sm sm:p-6" aria-labelledby="admin-approval-status">
                    <div>
                      <h3 id="admin-approval-status" className="text-lg font-extrabold text-eltnoy-navy-800">Approval Status</h3>
                      <p className="mt-1 text-sm text-slate-500">Organisation registrations, forms, and withdrawals.</p>
                    </div>
                    <div className="mt-4 flex flex-col items-center gap-5 sm:flex-row xl:flex-col 2xl:flex-row">
                      <svg viewBox="0 0 200 200" className="h-44 w-44 shrink-0" role="img" aria-label={`Approval status: ${approvalDistribution.approved} approved, ${approvalDistribution.pending} pending, ${approvalDistribution.rejected} rejected`}>
                        <circle cx="100" cy="100" r="68" fill="none" stroke="#E6E1F2" strokeWidth="22" />
                        {approvalSourcesLoaded && approvalTotal > 0 && [
                          { label: 'Approved', value: approvalDistribution.approved, color: '#15803D' },
                          { label: 'Pending', value: approvalDistribution.pending, color: '#D97706' },
                          { label: 'Rejected', value: approvalDistribution.rejected, color: '#BE123C' },
                        ].map((segment, index, segments) => {
                          const circumference = 2 * Math.PI * 68;
                          const dashLength = (segment.value / approvalTotal) * circumference;
                          const offset = -segments.slice(0, index).reduce((sum, previous) => sum + (previous.value / approvalTotal) * circumference, 0);
                          return <circle key={segment.label} cx="100" cy="100" r="68" fill="none" stroke={segment.color} strokeWidth="22" strokeDasharray={`${dashLength} ${circumference - dashLength}`} strokeDashoffset={offset} transform="rotate(-90 100 100)" />;
                        })}
                        <text x="100" y="95" textAnchor="middle" fill="#2A1B6B" fontSize="29" fontWeight="800">{approvalSourcesLoaded ? approvalTotal : '—'}</text>
                        <text x="100" y="118" textAnchor="middle" fill="#5E5878" fontSize="11" fontWeight="600">total records</text>
                      </svg>
                      <ul className="w-full space-y-3">
                        {[
                          { label: 'Approved', value: approvalDistribution.approved, color: '#15803D' },
                          { label: 'Pending', value: approvalDistribution.pending, color: '#D97706' },
                          { label: 'Rejected', value: approvalDistribution.rejected, color: '#BE123C' },
                        ].map((item) => (
                          <li key={item.label} className="flex items-center justify-between gap-3 text-sm">
                            <span className="inline-flex items-center gap-2 font-semibold text-slate-600"><span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: item.color }} />{item.label}</span>
                            <strong className="text-eltnoy-navy-800">{adminMetric(item.value, approvalSourcesLoaded)}</strong>
                          </li>
                        ))}
                        {approvalSourcesLoaded && approvalTotal === 0 && <li className="text-xs text-slate-500">No approval records are available yet.</li>}
                      </ul>
                    </div>
                  </section>
                </div>

                <div className="grid gap-5 xl:grid-cols-[minmax(0,1.2fr)_minmax(300px,0.8fr)]">
                  <section className="rounded-2xl border border-eltnoy-border bg-white shadow-sm" aria-labelledby="admin-recent-approvals">
                    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 p-5">
                      <div><h3 id="admin-recent-approvals" className="text-lg font-extrabold text-eltnoy-navy-800">Recent Approvals</h3><p className="mt-1 text-sm text-slate-500">Latest organisation, form, and withdrawal records.</p></div>
                      {visibleNavTabs.some((item) => item.id === 'institutes') && <button type="button" onClick={() => openAdminTab('institutes')} className="text-sm font-bold text-brand-800 hover:underline">Organisation approvals <ArrowRight className="ml-1 inline h-4 w-4" /></button>}
                    </div>
                    {!recentApprovalSourcesLoaded ? (
                      <p role="status" className="p-5 text-sm text-slate-600">{isLoading ? 'Loading live approval records…' : 'Approval records are unavailable until their source data loads.'}</p>
                    ) : recentApprovalRows.length === 0 ? (
                      <p className="p-5 text-sm text-slate-600">No organisation, form, or withdrawal records are available yet.</p>
                    ) : (
                      <div className="overflow-x-auto">
                        <table className="w-full min-w-[760px] text-left text-sm">
                          <thead className="bg-slate-50 text-xs uppercase text-slate-500"><tr><th className="p-3">Type</th><th className="p-3">Name</th><th className="p-3">Organisation</th><th className="p-3">Submitted On</th><th className="p-3">Status</th><th className="p-3">Action</th></tr></thead>
                          <tbody className="divide-y divide-slate-100">
                            {recentApprovalRows.map((item) => {
                              const normalizedStatus = item.status.toLowerCase();
                              const statusTone = ['approved', 'published', 'paid'].includes(normalizedStatus)
                                ? 'bg-emerald-50 text-emerald-800'
                                : normalizedStatus === 'rejected'
                                  ? 'bg-rose-50 text-rose-800'
                                  : 'bg-amber-50 text-amber-800';
                              const submitted = Date.parse(item.submittedAt);
                              return (
                                <tr key={item.id}>
                                  <td className="p-3 text-slate-600">{item.type}</td>
                                  <td className="max-w-48 truncate p-3 font-semibold text-slate-800">{item.name}</td>
                                  <td className="max-w-48 truncate p-3 text-slate-600">{item.institute}</td>
                                  <td className="whitespace-nowrap p-3 text-slate-500">{Number.isNaN(submitted) ? '—' : new Date(submitted).toLocaleDateString('en-IN')}</td>
                                  <td className="p-3"><span className={`rounded-full px-2.5 py-1 text-xs font-bold capitalize ${statusTone}`}>{item.status.replaceAll('_', ' ')}</span></td>
                                  <td className="p-3"><button type="button" onClick={() => openAdminTab(item.tab)} className="rounded-lg border border-brand-200 px-3 py-1.5 text-xs font-bold text-brand-800 hover:bg-brand-50">View</button></td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </section>

                  <section className="rounded-2xl border border-eltnoy-border bg-white p-5 shadow-sm" aria-labelledby="admin-quick-actions">
                    <h3 id="admin-quick-actions" className="text-lg font-extrabold text-eltnoy-navy-800">Quick Actions</h3>
                    <p className="mt-1 text-sm text-slate-500">Jump to your authorized admin workflows.</p>
                    <div className="mt-4 grid grid-cols-2 gap-2">
                      {[
                        { label: 'Organisations 360° Hub', tab: 'institute-hub', icon: Building2 },
                        { label: 'ELTNOY Wallet', tab: 'eltnoy-wallet', icon: Wallet },
                        { label: 'MCQCast Data & Ops', tab: 'mcqcast-ops', icon: Video },
                        { label: 'BalaTalent.ai Admin', tab: 'balatalent-admin', icon: Bot },
                        { label: 'Revenue & 1:1 Ads', tab: 'revenue-ads', icon: Megaphone },
                { label: 'Launch Approvals', tab: 'launch-approvals', icon: GraduationCap },
                        { label: 'Review Organisation Approvals', tab: 'institutes', icon: ShieldCheck },
                        { label: 'Subscription Payments', tab: 'subscription-payments', icon: CreditCard },
                        { label: 'Website Management', tab: 'website-management', icon: Globe },
                        { label: 'Profile Requests', tab: 'profile-requests', icon: UserRound },
                        { label: 'View All Applications', tab: 'applications', icon: FileText },
                        { label: 'Check Wallet', tab: 'institute-wallet', icon: Wallet },
                        { label: 'Publish Content', tab: 'notices', icon: Eye },
                      ].filter((item) => visibleNavTabs.some((navItem) => navItem.id === item.tab)).map((item, index) => {
                        const ActionIcon = item.icon;
                        return (
                          <button key={`${item.tab}-${index}`} type="button" onClick={() => item.label === 'Check Wallet' ? openWallet() : openAdminTab(item.tab)} className="flex min-h-24 flex-col items-start justify-between rounded-xl border border-brand-100 bg-brand-50/70 p-3 text-left text-xs font-bold text-eltnoy-navy-800 transition hover:bg-brand-100 sm:text-sm">
                            <ActionIcon className="h-5 w-5 text-brand-700" />{item.label}<ArrowRight className="h-4 w-4 self-end" />
                          </button>
                        );
                      })}
                    </div>
                  </section>
                </div>
              </div>
            )}
            {user.role === 'candidate' && activeCandidateSection === 'dashboard' && (
              <div className="space-y-5">
                <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                  {[
                    { label: 'My applications', value: candidateSectionState('portal') === 'success' ? list('applications').length : '—', icon: FileText, section: 'applications' },
                    { label: 'Upcoming exams', value: candidateSectionState('portal') === 'success' && candidateSectionState('exams') === 'success' ? list('applications').filter((application) => {
                      const exam = candidateExamItems.find((item) => item.code === String(application.exam_code));
                      return Boolean(exam && exam.examDate >= candidateToday);
                    }).length : '—', icon: CalendarDays, section: 'my-exams' },
                    { label: 'Admit cards', value: candidateSectionState('portal') === 'success' ? list('applications').filter((application) => Boolean(application.roll_number)).length : '—', icon: Award, section: 'admit-cards' },
                    { label: 'Published results', value: candidateSectionState('portal') === 'success' ? list('results').length : '—', icon: CheckCircle2, section: 'results' },
                  ].map((item) => {
                    const CardIcon = item.icon;
                    return <button type="button" key={item.label} onClick={() => openCandidateSection(item.section)} className="rounded-xl border border-slate-200 bg-white p-5 text-left shadow-sm transition hover:-translate-y-0.5 hover:border-blue-300 hover:shadow-md"><div className="flex items-center justify-between"><p className="text-sm font-semibold text-slate-500">{item.label}</p><CardIcon className="h-5 w-5 text-blue-700" /></div><p className="mt-3 text-2xl font-black text-eltnoy-navy-800">{item.value}</p></button>;
                  })}
                </div>
                <div className="grid gap-5 xl:grid-cols-[1.15fr_0.85fr]">
                  <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
                    <div className="flex items-center justify-between gap-3"><div><h2 className="text-lg font-extrabold text-eltnoy-navy-800">Application progress</h2><p className="mt-1 text-xs text-slate-500">Status comes from your linked applications.</p></div><button type="button" onClick={() => openCandidateSection('applications')} className="text-sm font-bold text-blue-700 hover:underline">View all</button></div>
                    {candidateSectionStatus('portal', 'Applications') ?? (list('applications').length ? <div className="mt-4 space-y-3">{list('applications').slice(0, 5).map((item) => <article key={String(item.application_number)} className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-slate-50 p-4"><div><p className="font-bold text-slate-900">{String(item.exam_code)}</p><p className="mt-1 text-xs text-slate-500">{String(item.application_number)} · {item.created_at ? new Date(String(item.created_at)).toLocaleDateString() : 'Date unavailable'}</p></div><div className="flex flex-wrap items-center gap-2"><span className="inline-flex items-center gap-1 rounded-full bg-purple-100 px-3 py-1 text-xs font-bold text-purple-900"><Globe className="h-3.5 w-3.5" />Paper: {formatPaperLanguageLabel(item.language_medium ? String(item.language_medium) : 'English')}</span><span className="rounded-full bg-blue-50 px-3 py-1 text-xs font-bold capitalize text-blue-800">{String(item.status).replaceAll('_', ' ')}</span></div></article>)}</div> : <p className="mt-4 rounded-lg bg-slate-50 p-4 text-sm text-slate-600">{t(NO_LINKED_APPLICATIONS_MESSAGE)}</p>)}
                  </section>
                  <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
                    <div className="flex items-center justify-between gap-3"><div><h2 className="text-lg font-extrabold text-eltnoy-navy-800">Upcoming schedule</h2><p className="mt-1 text-xs text-slate-500">Published exams linked to your applications.</p></div><CalendarDays className="h-5 w-5 text-blue-700" /></div>
                    {candidateSectionStatus('portal', 'Schedule') ?? (() => {
                      const applicationCodes = new Set(list('applications').map((application) => String(application.exam_code)));
                      const upcoming = candidateExamItems.filter((exam) => applicationCodes.has(exam.code) && exam.examDate >= candidateToday).slice(0, 4);
                      return upcoming.length ? <ul className="mt-4 space-y-3">{upcoming.map((exam) => <li key={exam.code} className="flex items-center gap-3 rounded-lg bg-slate-50 p-3"><span className="min-w-14 rounded-md bg-blue-100 px-2 py-2 text-center text-xs font-black text-blue-800">{exam.day} {exam.month}</span><span className="min-w-0"><strong className="block truncate text-sm text-slate-900">{exam.name}</strong><span className="text-xs text-slate-500">{exam.code} · {exam.mode}</span></span></li>)}</ul> : <p className="mt-4 text-sm text-slate-500">No upcoming exam dates are published for your linked applications.</p>;
                    })()}
                  </section>
                </div>
                <div className="grid gap-5 xl:grid-cols-[1fr_300px]">
                  <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
                    <h2 className="text-lg font-extrabold text-eltnoy-navy-800">Recent activity</h2>
                    {candidateSectionStatus('portal', 'Recent activity') ?? (list('applications').length ? <ul className="mt-3 space-y-3">{list('applications').slice(0, 4).map((item) => <li key={String(item.application_number)} className="flex gap-3 text-sm text-slate-700"><CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-brand-600" /><span>Application <strong>{String(item.application_number)}</strong> is <span className="capitalize">{String(item.status).replaceAll('_', ' ')}</span>.</span></li>)}{list('results').slice(0, 2).map((item) => <li key={`${String(item.exam_code)}-${String(item.published_at)}`} className="flex gap-3 text-sm text-slate-700"><Award className="mt-0.5 h-4 w-4 shrink-0 text-blue-600" /><span>A result was published for <strong>{String(item.exam_code)}</strong>.</span></li>)}</ul> : <p className="mt-3 text-sm text-slate-500">Activity will appear after you submit an examination application.</p>)}
                  </section>
                  <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
                    <h2 className="text-lg font-extrabold text-eltnoy-navy-800">Quick actions</h2>
                    <div className="mt-3 grid gap-2"><button type="button" onClick={() => openCandidateSection('browse-exams')} className="flex items-center justify-between rounded-lg bg-blue-50 px-3 py-3 text-sm font-bold text-blue-900 hover:bg-blue-100"><span className="flex items-center gap-2"><Search className="h-4 w-4" />Browse exams</span><ArrowRight className="h-4 w-4" /></button><button type="button" onClick={() => openCandidateSection('admit-cards')} className="flex items-center justify-between rounded-lg bg-violet-50 px-3 py-3 text-sm font-bold text-violet-900 hover:bg-violet-100"><span className="flex items-center gap-2"><Award className="h-4 w-4" />Admit cards</span><ArrowRight className="h-4 w-4" /></button><button type="button" onClick={() => openCandidateSection('results')} className="flex items-center justify-between rounded-lg bg-brand-50 px-3 py-3 text-sm font-bold text-brand-900 hover:bg-brand-100"><span className="flex items-center gap-2"><CheckCircle2 className="h-4 w-4" />Results</span><ArrowRight className="h-4 w-4" /></button></div>
                  </section>
                </div>
              </div>
            )}

            {user.role === 'candidate' && activeCandidateSection === 'profile' && (
              <section className="space-y-5">
                <div className="grid gap-5 lg:grid-cols-[0.9fr_1.1fr]">
                  <article className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
                    <div className="flex items-center gap-3"><div className="grid h-12 w-12 place-items-center rounded-xl bg-blue-100 text-blue-800"><UserRound className="h-6 w-6" /></div><div><h2 className="text-lg font-extrabold text-eltnoy-navy-800">Student account</h2><p className="text-sm text-slate-500">Authenticated account details</p></div></div>
                    <dl className="mt-5 divide-y divide-slate-100 text-sm"><div className="py-3"><dt className="text-slate-500">Name</dt><dd className="mt-1 font-bold text-slate-900">{user.name}</dd></div><div className="py-3"><dt className="text-slate-500">Student login ID</dt><dd className="mt-1 font-mono font-bold text-slate-900">{user.id}</dd></div><div className="py-3"><dt className="text-slate-500">Applications linked</dt><dd className="mt-1 font-bold text-slate-900">{candidateSectionState('portal') === 'success' ? list('applications').length : 'Loading…'}</dd></div></dl>
                  </article>
                  <article className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm"><h2 className="text-lg font-extrabold text-eltnoy-navy-800">Application identity details</h2>{candidateSectionStatus('portal', 'Application details') ?? (list('applications').length ? <div className="mt-4 space-y-3">{list('applications').slice(0, 4).map((application) => <div key={String(application.application_number)} className="rounded-lg bg-slate-50 p-4"><p className="font-bold text-slate-900">{String(application.candidate_name)}</p><p className="mt-1 text-xs text-slate-500">{String(application.exam_code)} · {String(application.application_number)}</p></div>)}</div> : <p className="mt-4 text-sm text-slate-500">Your application identity details will appear after you apply.</p>)}</article>
                </div>
                <StudentProfilePanel />
              </section>
            )}

            {user.role === 'candidate' && ['browse-exams', 'apply-exam'].includes(activeCandidateSection) && (
              <section className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 sm:p-5">
                {renderCandidateExams(activeCandidateSection === 'apply-exam')}
              </section>
            )}

            {user.role === 'candidate' && activeCandidateSection === 'applications' && (
              <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
                <div className="flex flex-wrap items-end justify-between gap-3"><div><h2 className="text-lg font-extrabold text-eltnoy-navy-800">Application tracker</h2><p className="mt-1 text-sm text-slate-500">Application status and exam details for your signed-in account.</p></div><button type="button" onClick={() => openCandidateSection('browse-exams')} className="rounded-lg bg-blue-700 px-4 py-2.5 text-sm font-bold text-white hover:bg-blue-800">Browse examinations</button></div>
                {candidateSectionStatus('portal', 'Applications') ?? (list('applications').length ? <div className="mt-5 space-y-3">{list('applications').map((item) => <article key={String(item.application_number)} className="rounded-xl border border-slate-200 p-4"><div className="flex flex-wrap items-start justify-between gap-3"><div><p className="text-xs font-bold uppercase tracking-wide text-blue-700">{String(item.exam_code)}</p><h3 className="mt-1 font-extrabold text-slate-900">{String(item.application_number)}</h3></div><div className="flex flex-wrap items-center gap-2"><span className="inline-flex items-center gap-1 rounded-full bg-purple-100 px-3 py-1 text-xs font-bold text-purple-900"><Globe className="h-3.5 w-3.5" />Paper Language: {formatPaperLanguageLabel(item.language_medium ? String(item.language_medium) : 'English')}</span><span className="rounded-full bg-blue-50 px-3 py-1 text-xs font-bold capitalize text-blue-800">{String(item.status).replaceAll('_', ' ')}</span></div></div><div className="mt-3 grid gap-2 text-sm text-slate-600 sm:grid-cols-2"><p>Submitted: {item.created_at ? new Date(String(item.created_at)).toLocaleDateString() : '—'}</p><p>{item.roll_number ? `Roll number: ${String(item.roll_number)}` : 'Roll number: not assigned yet'}</p><p>{item.exam_date ? `Exam date: ${String(item.exam_date).slice(0, 10)}` : 'Exam date: not published here'}</p><p>{item.center_name ? `Center: ${String(item.center_name)}` : item.first_city_preference ? `Center preferences: ${String(item.first_city_preference)}${item.second_city_preference ? `, ${String(item.second_city_preference)}` : ''}` : 'Center: not allocated yet'}</p>{Boolean(item.category) && <p>Category: {String(item.category)}</p>}<p>Question Paper Medium: <strong className="text-purple-900">{formatPaperLanguageLabel(item.language_medium ? String(item.language_medium) : 'English')}</strong></p></div></article>)}</div> : <p className="mt-5 rounded-lg bg-slate-50 p-4 text-sm text-slate-600">{t(NO_LINKED_APPLICATIONS_MESSAGE)}</p>)}
              </section>
            )}

            {user.role === 'candidate' && activeCandidateSection === 'payments' && (
              <section className="space-y-4">
                <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm leading-6 text-amber-950"><strong>Payment status is not connected to student accounts.</strong> Fees shown below come from published exam details; this portal does not collect, confirm, or mark payments as paid.</div>
                {candidateSectionStatus('portal', 'Applications') ?? (list('applications').length ? list('applications').map((application) => {
                  const exam = candidateExamItems.find((item) => item.code === String(application.exam_code));
                  return <article key={String(application.application_number)} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-5 shadow-sm"><div><h2 className="font-extrabold text-eltnoy-navy-800">{String(application.exam_code)}</h2><p className="mt-1 text-xs text-slate-500">Application {String(application.application_number)}</p></div><div className="text-right"><p className="text-xs text-slate-500">Published fee information</p><p className="font-bold text-slate-900">{exam?.fee ?? 'Not listed for this exam'}</p></div></article>;
                }) : <p className="rounded-xl border border-dashed border-slate-300 bg-white p-6 text-sm text-slate-600">Fee details will appear here when you have an application for a published examination.</p>)}
              </section>
            )}

            {user.role === 'candidate' && activeCandidateSection === 'admit-cards' && (
              <section className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-blue-100 bg-blue-50 p-4"><div><h2 className="font-extrabold text-eltnoy-navy-800">Admit card access</h2><p className="mt-1 text-sm text-blue-900">A card is available only after the examination team publishes your center allocation.</p></div><button type="button" onClick={onOpenAdmitCard} className="rounded-lg bg-blue-700 px-4 py-2.5 text-sm font-bold text-white hover:bg-blue-800">Open secure lookup</button></div>
                {candidateSectionStatus('portal', 'Applications') ?? (list('applications').length ? list('applications').map((application) => <article key={String(application.application_number)} className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm"><div className="flex flex-wrap items-start justify-between gap-3"><div><h3 className="font-extrabold text-eltnoy-navy-800">{String(application.exam_code)}</h3><p className="mt-1 text-xs text-slate-500">{String(application.application_number)}</p></div><span className={`rounded-full px-3 py-1 text-xs font-bold ${application.roll_number ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-100 text-slate-600'}`}>{application.roll_number ? 'Admit card details published' : 'Awaiting publication'}</span></div>{Boolean(application.roll_number) && <dl className="mt-4 grid gap-2 text-sm text-slate-700 sm:grid-cols-2"><div><dt className="text-xs text-slate-500">Roll number</dt><dd className="font-bold">{String(application.roll_number)}</dd></div><div><dt className="text-xs text-slate-500">Exam date</dt><dd className="font-bold">{String(application.exam_date || '—')}</dd></div><div><dt className="text-xs text-slate-500">Center</dt><dd className="font-bold">{String(application.center_name || '—')}</dd></div><div><dt className="text-xs text-slate-500">Center address</dt><dd className="font-bold">{String(application.center_address || '—')}</dd></div></dl>}</article>) : <p className="rounded-xl border border-dashed border-slate-300 bg-white p-6 text-sm text-slate-600">No applications are linked to this account yet.</p>)}
              </section>
            )}

            {user.role === 'candidate' && activeCandidateSection === 'my-exams' && (
              <div className="space-y-5">
                <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm"><h2 className="text-lg font-extrabold text-eltnoy-navy-800">Online examinations</h2>{candidateSectionStatus('online-exams', 'Online examinations') ?? (list('onlineExams').length ? <div className="mt-4 grid gap-3 md:grid-cols-2">{list('onlineExams').map((exam) => { const card = describeOnlineExamAttempt(exam.attempt as Record<string, unknown> | null, Date.now()); const toneClass = { success: 'text-brand-800', warning: 'text-amber-800', danger: 'text-rose-800', active: 'text-blue-800', neutral: 'text-slate-600' }[card.tone]; const paperLanguage = exam.language_medium ? String(exam.language_medium) : 'English'; return <article key={String(exam.exam_code)} className="rounded-lg border border-slate-200 bg-slate-50 p-4"><div className="flex flex-wrap items-start justify-between gap-2"><h3 className="font-bold text-slate-900">{String(exam.exam_name)}</h3><span className="inline-flex items-center gap-1 rounded-full bg-purple-100 px-2.5 py-0.5 text-xs font-bold text-purple-900"><Globe className="h-3.5 w-3.5" />{formatPaperLanguageLabel(paperLanguage)}</span></div><p className="mt-1 text-xs text-slate-500">{String(exam.exam_code)} · {String(exam.question_count)} questions · {String(exam.duration_minutes)} minutes</p>{card.statusText && <p className={`mt-2 text-sm ${toneClass}`}>{card.statusText}</p>}<button type="button" disabled={!card.canOpen} onClick={() => setActiveOnlineExam({ code: String(exam.exam_code), name: String(exam.exam_name), languageMedium: paperLanguage })} className="mt-3 rounded-lg bg-blue-700 px-4 py-2 text-sm font-bold text-white disabled:cursor-not-allowed disabled:bg-slate-400">{card.buttonLabel}</button></article>; })}</div> : <p className="mt-3 text-sm text-slate-500">No published online exams are currently available for your approved applications.</p>)}</section>
                <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm"><h2 className="text-lg font-extrabold text-eltnoy-navy-800">Practice test history</h2>{candidateSectionStatus('attempts', 'Practice history') ?? (list('attempts').length ? <div className="mt-4 overflow-x-auto"><table className="w-full min-w-[560px] text-left text-sm"><thead className="bg-slate-50 text-xs uppercase text-slate-500"><tr><th className="p-3">Submitted</th><th className="p-3">Questions</th><th className="p-3">Correct</th><th className="p-3">Score</th><th className="p-3">Percent</th></tr></thead><tbody className="divide-y divide-slate-100">{list('attempts').map((attempt) => <tr key={String(attempt.id)}><td className="p-3">{attempt.submitted_at ? new Date(String(attempt.submitted_at)).toLocaleString() : '—'}</td><td className="p-3">{String(attempt.total_questions)}</td><td className="p-3">{String(attempt.correct)}</td><td className="p-3">{String(attempt.total_score)} / {String(attempt.max_score)}</td><td className="p-3 font-bold">{String(attempt.percentage)}%</td></tr>)}</tbody></table></div> : <p className="mt-3 text-sm text-slate-500">No submitted practice tests yet.</p>)}</section>
              </div>
            )}

            {user.role === 'candidate' && activeCandidateSection === 'instructions' && (
              <section className="space-y-4">
                <div className="rounded-xl border border-blue-100 bg-blue-50 p-5"><h2 className="text-lg font-extrabold text-eltnoy-navy-800">Before you start</h2><ul className="mt-3 space-y-2 text-sm leading-6 text-blue-950"><li>• Confirm exam date, mode, duration and shift from the official exam details or your admit card.</li><li>• Keep your application number and roll number available when contacting support.</li><li>• Online exam timers and submission status are controlled by the examination server.</li><li>• Follow the latest instructions published by ELTNOY for your specific examination.</li></ul></div>
                <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm"><h2 className="text-lg font-extrabold text-eltnoy-navy-800">Your examination details</h2>{candidateSectionStatus('portal', 'Applications') ?? (list('applications').length ? <div className="mt-4 space-y-3">{list('applications').map((application) => { const exam = candidateExamItems.find((item) => item.code === String(application.exam_code)); return <article key={String(application.application_number)} className="rounded-lg border border-slate-100 bg-slate-50 p-4"><h3 className="font-bold">{exam?.name ?? String(application.exam_code)}</h3><p className="mt-1 text-xs text-slate-500">Application {String(application.application_number)} · {String(application.status).replaceAll('_', ' ')}</p>{exam && <p className="mt-2 text-sm text-slate-700">{exam.examDate} · {exam.mode} · {exam.duration} · {exam.shifts}</p>}</article>; })}</div> : <p className="mt-3 text-sm text-slate-500">Apply for a published exam to see its details here.</p>)}</section>
              </section>
            )}

            {user.role === 'candidate' && activeCandidateSection === 'results' && (
              <section className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-brand-100 bg-brand-50 p-4"><div><h2 className="font-extrabold text-brand-950">Published scorecards</h2><p className="mt-1 text-sm text-brand-900">Scores are shown only after official publication and identity verification.</p></div><button type="button" onClick={onOpenResults} className="rounded-lg bg-brand-700 px-4 py-2.5 text-sm font-bold text-white hover:bg-brand-800">Open secure result lookup</button></div>
                {candidateSectionStatus('portal', 'Results') ?? (list('results').length ? <div className="grid gap-3 md:grid-cols-2">{list('results').map((result) => <article key={`${String(result.exam_code)}-${String(result.application_number)}`} className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm"><span className="rounded-full bg-emerald-100 px-2.5 py-1 text-xs font-bold text-emerald-800">Published</span><h3 className="mt-3 text-lg font-extrabold text-eltnoy-navy-800">{String(result.exam_code)}</h3><p className="mt-1 text-sm text-slate-600">Application {String(result.application_number)}{result.roll_number ? ` · Roll ${String(result.roll_number)}` : ''}</p><p className="mt-2 text-xs text-slate-500">Published {result.published_at ? new Date(String(result.published_at)).toLocaleDateString() : 'date unavailable'}</p><button type="button" onClick={onOpenResults} className="mt-4 rounded-lg border border-blue-700 px-3 py-2 text-sm font-bold text-blue-800 hover:bg-blue-50">View verified scorecard</button></article>)}</div> : <p className="rounded-xl border border-dashed border-slate-300 bg-white p-6 text-sm text-slate-600">No official results have been published for your linked applications.</p>)}
              </section>
            )}

            {user.role === 'candidate' && activeCandidateSection === 'attendance' && (
              <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm"><div className="flex items-start gap-3"><CalendarCheck className="mt-1 h-6 w-6 text-blue-700" /><div><h2 className="text-lg font-extrabold text-eltnoy-navy-800">Exam attendance</h2><p className="mt-2 text-sm leading-6 text-slate-600">Candidate attendance records are not currently exposed in the student account API. Your exam check-in is recorded by the assigned center; ask the examination team if you need an attendance confirmation.</p><button type="button" onClick={() => openCandidateSection('helpdesk')} className="mt-4 rounded-lg bg-blue-700 px-4 py-2.5 text-sm font-bold text-white hover:bg-blue-800">Contact support</button></div></div></section>
            )}

            {user.role === 'candidate' && activeCandidateSection === 'interview' && (
              <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm"><div className="flex items-start gap-3"><UserRound className="mt-1 h-6 w-6 text-purple-700" /><div><h2 className="text-lg font-extrabold text-eltnoy-navy-800">Online interview</h2><p className="mt-2 text-sm leading-6 text-slate-600">Interview schedules, panel details and join links are shown here once published by the exam team.</p><button type="button" onClick={() => openCandidateSection('helpdesk')} className="mt-4 rounded-lg border border-purple-700 px-4 py-2.5 text-sm font-bold text-purple-800 hover:bg-purple-50">Ask the helpdesk</button></div></div></section>
            )}
            {user.role === 'candidate' && activeCandidateSection === 'training' && (
              <section className="rounded-2xl border border-dashed border-eltnoy-border bg-white p-8 text-center shadow-sm">
                <GraduationCap className="mx-auto h-9 w-9 text-brand-700" aria-hidden="true" />
                <h2 className="mt-3 font-bold text-eltnoy-navy-800">Training courses are not available yet</h2>
                <p className="mx-auto mt-1 max-w-lg text-sm text-slate-600">Published courses will appear here when the training library is connected to this portal.</p>
              </section>
            )}

            {user.role === 'candidate' && activeCandidateSection === 'helpdesk' && (
              <section className="grid gap-5 lg:grid-cols-[1fr_320px]">
                <form onSubmit={(event) => void submitCandidateTicket(event)} className="space-y-4 rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
                  <div><h2 className="text-lg font-extrabold text-eltnoy-navy-800">Create a support ticket</h2><p className="mt-1 text-sm text-slate-500">The ELTNOY team receives this request with your student account attached.</p></div>
                  {candidateTicketId && <p role="status" className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-900">Ticket submitted. Save this reference: <strong className="font-mono">{candidateTicketId}</strong></p>}
                  <div className="grid gap-3 sm:grid-cols-2"><label className="text-sm font-semibold text-slate-700">Request type<select value={candidateTicketType} onChange={(event) => setCandidateTicketType(event.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5"><option value="other">General support</option><option value="admit_card">Admit card</option><option value="cbt_issue">Online exam issue</option><option value="bug">Technical problem</option><option value="suggestion">Suggestion</option></select></label><label className="text-sm font-semibold text-slate-700">Application number (optional)<select value={candidateTicketApplication} onChange={(event) => setCandidateTicketApplication(event.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5"><option value="">Not related to an application</option>{list('applications').map((application) => <option key={String(application.application_number)} value={String(application.application_number)}>{String(application.application_number)} · {String(application.exam_code)}</option>)}</select></label></div>
                  <label className="block text-sm font-semibold text-slate-700">Contact email (optional)<input type="email" value={candidateTicketEmail} onChange={(event) => setCandidateTicketEmail(event.target.value)} maxLength={254} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2.5" placeholder="Email for a reply" /></label>
                  <label className="block text-sm font-semibold text-slate-700">Subject<input required minLength={4} maxLength={100} value={candidateTicketTitle} onChange={(event) => setCandidateTicketTitle(event.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2.5" /></label>
                  <label className="block text-sm font-semibold text-slate-700">Describe the issue<textarea required minLength={10} maxLength={1000} rows={5} value={candidateTicketDescription} onChange={(event) => setCandidateTicketDescription(event.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2.5" /></label>
                  <button type="submit" disabled={isSubmittingCandidateTicket} className="rounded-lg bg-blue-700 px-5 py-2.5 text-sm font-bold text-white hover:bg-blue-800 disabled:opacity-60">{isSubmittingCandidateTicket ? 'Submitting…' : 'Submit support request'}</button>
                </form>
                <aside className="h-fit rounded-xl border border-blue-100 bg-blue-50 p-5"><LifeBuoy className="h-6 w-6 text-blue-700" /><h3 className="mt-3 font-extrabold text-eltnoy-navy-800">Ticket follow-up</h3><p className="mt-2 text-sm leading-6 text-blue-950">Keep the ticket reference shown after submission. This release lets you submit a ticket, but does not yet provide student ticket history or replies inside the portal.</p></aside>
              </section>
            )}


            {user.role === 'candidate' && activeCandidateSection === 'settings' && (
              <section className="space-y-5"><StudentEmailContactPanel /><StudentGoogleLinkCard /><section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm"><h2 className="font-extrabold text-eltnoy-navy-800">Session</h2><p className="mt-1 text-sm text-slate-600">Sign out of this student account on this device.</p><button type="button" onClick={() => void onLogout()} className="mt-4 inline-flex items-center gap-2 rounded-lg border border-rose-300 px-4 py-2.5 text-sm font-bold text-rose-700 hover:bg-rose-50"><LogOut className="h-4 w-4" />Sign out</button></section></section>
            )}

            {user.role === 'center' && activeInstituteSection === 'institute-checkins' && (
              <div id="institute-checkins" className="scroll-mt-28 mt-5 grid gap-5 lg:grid-cols-[0.9fr_1.1fr]">
                <form onSubmit={(event) => void submitCheckin(event)} className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
                  <h2 className="text-lg font-extrabold text-eltnoy-navy-800">Verify a candidate</h2>
                  <p className="mt-1 text-sm text-slate-500">Only candidates assigned to center <strong>{user.id}</strong> can be checked in.</p>
                  <label className="mt-4 block text-sm font-semibold text-slate-700">Application number<input required value={applicationNumber} onChange={(event) => setApplicationNumber(event.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm uppercase" /></label>
                  <label className="mt-3 block text-sm font-semibold text-slate-700">Date of birth<input required type="date" value={dateOfBirth} onChange={(event) => setDateOfBirth(event.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm" /></label>
                  <label className="mt-3 block text-sm font-semibold text-slate-700">Check-in status<select value={checkinStatus} onChange={(event) => setCheckinStatus(event.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm"><option value="verified">Identity verified</option><option value="admitted">Admitted to exam</option><option value="flagged">Flag for review</option><option value="rejected">Entry denied</option></select></label>
                  <label className="mt-3 block text-sm font-semibold text-slate-700">Note (optional)<textarea value={checkinNote} onChange={(event) => setCheckinNote(event.target.value)} maxLength={500} rows={2} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm" /></label>
                  <button type="submit" className="mt-4 inline-flex items-center gap-2 rounded-lg bg-sky-700 px-4 py-2.5 text-sm font-bold text-white hover:bg-sky-600"><ClipboardCheck className="h-4 w-4" /> Verify and save</button>
                </form>
                <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm"><h2 className="text-lg font-extrabold text-eltnoy-navy-800">Recent check-ins</h2>{list('checkins').length ? <div className="mt-4 space-y-2">{list('checkins').map((item) => <article key={String(item.id)} className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-slate-50 p-3"><div><strong className="text-sm">{String(item.candidate_name)}</strong><p className="text-xs text-slate-500">{String(item.application_number)} · {String(item.roll_number)} · {String(item.exam_code)}</p></div><span className="rounded-full bg-sky-100 px-2.5 py-1 text-xs font-bold capitalize text-sky-800">{String(item.status)}</span></article>)}</div> : <p className="mt-4 text-sm text-slate-500">No check-ins recorded for this center.</p>}</section>
              </div>
            )}

            {user.role === 'center' && ['institute-forms', 'institute-wallet'].includes(activeInstituteSection) && (
              <div className="mt-5 space-y-5">
                {activeInstituteSection === 'institute-forms' && <div className="grid gap-5 lg:grid-cols-2">
                  {activeInstituteSection === 'institute-forms' && (
                  <form onSubmit={(event) => void submitInstituteForm(event)} id="institute-forms" className="scroll-mt-28 space-y-3 rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
                    <div>
                      <p className="text-xs font-bold uppercase tracking-[0.14em] text-brand-800">{t('Examination forms')}</p>
                      <h2 className="text-lg font-extrabold text-eltnoy-navy-800">Submit an organisation form</h2>
                      <p className="mt-1 text-sm text-slate-500">Super Admin must approve it before it appears on the public website.</p>
                    </div>
                    <label className="block text-sm font-semibold text-slate-700">Form type
                      <select value={instituteFormDraft.formType} onChange={(event) => setInstituteFormDraft((draft) => ({ ...draft, formType: event.target.value as InstituteFormDraft['formType'] }))} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm">
                        <option value="exam_application">Exam application</option><option value="teacher_recruitment">Teacher recruitment</option>
                      </select>
                    </label>
                    <label className="block text-sm font-semibold text-slate-700">Public title
                      <input required minLength={5} maxLength={160} value={instituteFormDraft.title} onChange={(event) => setInstituteFormDraft((draft) => ({ ...draft, title: event.target.value }))} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm" />
                    </label>
                    <label className="block text-sm font-semibold text-slate-700">Details
                      <textarea required minLength={10} maxLength={3000} rows={4} value={instituteFormDraft.description} onChange={(event) => setInstituteFormDraft((draft) => ({ ...draft, description: event.target.value }))} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm" />
                    </label>
                    <label className="block text-sm font-semibold text-slate-700">Eligibility
                      <textarea required minLength={3} maxLength={1000} rows={2} value={instituteFormDraft.eligibility} onChange={(event) => setInstituteFormDraft((draft) => ({ ...draft, eligibility: event.target.value }))} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm" />
                    </label>
                    <div className="grid gap-3 sm:grid-cols-2">
                      <label className="text-sm font-semibold text-slate-700">Application deadline (optional)
                        <input type="date" value={instituteFormDraft.applicationDeadline} onChange={(event) => setInstituteFormDraft((draft) => ({ ...draft, applicationDeadline: event.target.value }))} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm" />
                      </label>
                      <label className="text-sm font-semibold text-slate-700">External application link (optional)
                        <input type="url" maxLength={500} value={instituteFormDraft.externalUrl} onChange={(event) => setInstituteFormDraft((draft) => ({ ...draft, externalUrl: event.target.value }))} placeholder="https://…" className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm" />
                      </label>
                    </div>
                    <p className="rounded-lg bg-amber-50 p-3 text-xs leading-5 text-amber-900">Candidates apply through your external link or contact details. ELTNOY does not collect applications or payments for these forms.</p>
                    <button disabled={isSavingInstituteForm} type="submit" className="rounded-lg bg-sky-700 px-4 py-2.5 text-sm font-bold text-white disabled:opacity-60">{isSavingInstituteForm ? 'Submitting…' : 'Submit for approval'}</button>
                  </form>
                  )}

                </div>}

                {activeInstituteSection === 'institute-wallet' && (
                  <div id="institute-wallet" className="scroll-mt-24 space-y-4">
                    <CategorySectionBanner orgTypeCode={instituteOrgTypeCode} section="wallet" onNavigateSection={jumpToInstituteSection} />
                    <PaymentsFeesPanel />
                  </div>
                )}

                {activeInstituteSection === 'institute-forms' && <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
                  <h2 className="text-lg font-extrabold text-eltnoy-navy-800">My submitted forms</h2>
                  {list('forms').length ? <div className="mt-3 grid gap-3 md:grid-cols-2">{list('forms').map((form) => <article key={String(form.id)} className="rounded-lg border border-slate-200 p-4"><div className="flex justify-between gap-2"><h3 className="font-bold text-slate-900">{String(form.title)}</h3><span className="text-xs font-bold capitalize text-slate-600">{String(form.status)}</span></div><p className="mt-1 text-xs text-slate-500">{form.form_type === 'teacher_recruitment' ? 'Teacher recruitment' : 'Exam application'} · Submitted {new Date(String(form.created_at)).toLocaleDateString()}</p><p className="mt-2 text-sm text-slate-600">{String(form.description)}</p></article>)}</div> : <p className="mt-3 text-sm text-slate-500">No organisation forms submitted yet.</p>}
                </section>}
              </div>
            )}


            {user.role === 'center' && activeInstituteSection === 'institute-staff' && (
              <div id="institute-staff" className="scroll-mt-28 space-y-4">
                <CategorySectionBanner orgTypeCode={instituteOrgTypeCode} section="staff" onNavigateSection={jumpToInstituteSection} />
                <StaffRolesSection />
              </div>
            )}

            {user.role === 'center' && activeInstituteSection === 'institute-profile' && (
              <div id="institute-profile" className="scroll-mt-28 space-y-4">
                <CategorySectionBanner orgTypeCode={instituteOrgTypeCode} section="profile" onNavigateSection={jumpToInstituteSection} />
                <MyInstituteSection />
              </div>
            )}
            {user.role === 'center' && regStatus.loaded && (
              regStatus.reviewStatus === 'changes_requested'
              || regStatus.documents.some((d) => d.status === 'rejected' || d.status === 'reupload_requested')
              || regStatus.missingMandatoryCategories.length > 0
            ) && (
              <div className="mb-4 rounded-2xl border border-indigo-200 bg-indigo-50/90 px-4 py-3.5 text-xs text-indigo-950 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="font-extrabold text-sm text-eltnoy-navy-800">
                      Registration &amp; Document Verification Status: {regStatus.reviewStatus.replace(/_/g, ' ').toUpperCase()}
                    </p>
                    {regStatus.adminRemarks && <p className="mt-0.5 text-xs text-indigo-900"><strong>Super Admin Remarks:</strong> {regStatus.adminRemarks}</p>}
                    {regStatus.requestedChanges.length > 0 && (
                      <p className="mt-0.5 text-xs text-indigo-900"><strong>Action Required On:</strong> {regStatus.requestedChanges.join(', ')}</p>
                    )}
                    {regStatus.documents.filter((d) => d.status === 'rejected' || d.status === 'reupload_requested').length > 0 && (
                      <p className="mt-0.5 text-xs text-rose-800">
                        <strong>Documents requiring re-upload:</strong> {regStatus.documents.filter((d) => d.status === 'rejected' || d.status === 'reupload_requested').map((d) => `${d.category}${d.remarks ? ` (${d.remarks})` : ''}`).join(' · ')}
                      </p>
                    )}
                    {regStatus.missingMandatoryCategories.length > 0 && (
                      <p className="mt-0.5 text-xs text-amber-900">
                        <strong>Pending mandatory documents:</strong> {regStatus.missingMandatoryCategories.join(', ')}
                      </p>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => jumpToInstituteSection('institute-settings')}
                    className="shrink-0 rounded-xl bg-brand-700 px-3.5 py-2 text-xs font-extrabold text-white hover:bg-brand-600"
                  >
                    Upload / Update Documents
                  </button>
                </div>
              </div>
            )}
            {user.role === 'center' && instituteSubscription.loaded && !instituteSubscription.isActive && activeInstituteSection !== 'institute-subscription' && (
              <div className="mb-4 rounded-2xl border border-amber-200 bg-amber-50/90 px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs text-amber-900">
                <span>
                  <strong>Subscription status: {instituteSubscription.effectiveStatus.replace(/_/g, ' ')}</strong> — Complete or await Super Admin verification of your ELTNOY {instituteOrgMeta.shortLabel.toLowerCase()} subscription{' '}
                  {instituteOrgTypeCode === 'ET-002'
                    ? 'to unlock NGO website publishing, donation payouts, and live operations.'
                    : instituteOrgTypeCode === 'ET-003'
                      ? 'to unlock Hospital portal publishing, OPD/IPD operations, and billing payouts.'
                      : instituteOrgTypeCode === 'ET-005'
                        ? 'to unlock Academy mock/entrance exam creation and portal publishing.'
                        : instituteOrgTypeCode === 'ET-006'
                          ? 'to unlock Industry portal publishing, B2B operations, and billing payouts.'
                          : 'to unlock examination creation and portal publishing.'}
                </span>
                <button
                  type="button"
                  onClick={() => jumpToInstituteSection('institute-subscription')}
                  className="px-3 py-1.5 rounded-lg bg-purple-600 hover:bg-purple-700 text-white font-bold"
                >
                  Open Subscription &amp; Payments
                </button>
              </div>
            )}

            {user.role === 'center' && activeInstituteSection === 'institute-website' && (
              <div id="institute-website" className="scroll-mt-28 space-y-4">
                <CategorySectionBanner orgTypeCode={instituteOrgTypeCode} section="website" onNavigateSection={jumpToInstituteSection} />
                <MyWebsiteSection orgTypeCode={instituteOrgTypeCode} onOpenPublishRequest={() => jumpToInstituteSection('institute-website-publish')} />
              </div>
            )}
            {user.role === 'center' && activeInstituteSection === 'institute-website-publish' && <div id="institute-website-publish" className="scroll-mt-28"><WebsitePublishRequestSection onOpenMyWebsite={() => jumpToInstituteSection('institute-website')} /></div>}
            {user.role === 'center' && instituteOrgTypeCode === 'ET-002' && activeInstituteSection === 'institute-ngo-portal' && <div id="institute-ngo-portal" className="scroll-mt-28"><NgoAdminPortal /></div>}
            {user.role === 'center' && instituteOrgTypeCode === 'ET-002' && activeInstituteSection === 'institute-ngo-erp' && (
              <div id="institute-ngo-erp" className="scroll-mt-28">
                <NgoErpPortal
                  instituteName={instituteDisplayName}
                  onOpenNgoPortal={() => jumpToInstituteSection('institute-ngo-portal')}
                  onOpenFinanceReports={() => jumpToInstituteSection('institute-finance-reports')}
                />
              </div>
            )}
            {user.role === 'center' && activeInstituteSection === 'institute-category-portal' && instituteOrgTypeCode !== 'ET-002' && (
              <div id="institute-category-portal" className="scroll-mt-28">
                {isWebsiteOnlyInstitute ? (
                  <div className="rounded-2xl border border-indigo-200 bg-white p-6 shadow-sm sm:p-8">
                    <div className="inline-flex items-center gap-2 rounded-full bg-indigo-50 px-3 py-1 text-xs font-semibold text-indigo-700">
                      <Globe className="h-3.5 w-3.5" />
                      Website-Only Plan
                    </div>
                    <h3 className="mt-3 text-xl font-bold text-slate-900">
                      {instituteOrgTypeCode === 'ET-005' ? 'Academy ERP & LMS' : 'School ERP & LMS'} is not enabled on your current package
                    </h3>
                    <p className="mt-2 max-w-2xl text-sm leading-relaxed text-slate-600">
                      {instituteDisplayName} is currently registered under the <strong>Website Only</strong> setup package. Your public website, branding, and publish workflow are active. Upgrade to <strong>Website + ERP + LMS</strong> to unlock admissions, batches, attendance, fees, syllabus, PDF notes, and live E-Classes.
                    </p>
                    <div className="mt-5 flex flex-wrap gap-3">
                      <button
                        type="button"
                        onClick={() => jumpToInstituteSection('institute-website')}
                        className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700"
                      >
                        <Globe className="h-4 w-4" />
                        Open My Website
                      </button>
                      <button
                        type="button"
                        onClick={() => jumpToInstituteSection('institute-subscription')}
                        className="inline-flex items-center gap-2 rounded-xl border border-indigo-200 bg-indigo-50 px-4 py-2.5 text-sm font-semibold text-indigo-700 hover:bg-indigo-100"
                      >
                        <CreditCard className="h-4 w-4" />
                        Upgrade via Subscription
                      </button>
                      <button
                        type="button"
                        onClick={() => jumpToInstituteSection('institute-settings')}
                        className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                      >
                        Contact Support
                      </button>
                    </div>
                  </div>
                ) : instituteOrgTypeCode === 'ET-001' || instituteOrgTypeCode === 'ET-004' || instituteOrgTypeCode === 'ET-005' ? (
                  <SharedErpLmsPortal
                    orgTypeCode={instituteOrgTypeCode}
                    instituteName={instituteDisplayName}
                    centerCode={typeof instituteProfile.institute_code === 'string' && instituteProfile.institute_code ? instituteProfile.institute_code : user.id}
                    onOpenLiveEClass={() => jumpToInstituteSection('institute-live-eclass')}
                  />
                ) : (
                  <OrganizationCategoryPortal
                    orgTypeCode={instituteOrgTypeCode}
                    instituteName={instituteDisplayName}
                    centerCode={typeof instituteProfile.institute_code === 'string' && instituteProfile.institute_code ? instituteProfile.institute_code : user.id}
                  />
                )}
              </div>
            )}
            {user.role === 'center' && activeInstituteSection === 'institute-live-eclass' && (instituteOrgTypeCode === 'ET-001' || instituteOrgTypeCode === 'ET-004' || instituteOrgTypeCode === 'ET-005') && (
              <div id="institute-live-eclass" className="scroll-mt-28">
                {isWebsiteOnlyInstitute ? (
                  <div className="rounded-2xl border border-indigo-200 bg-white p-6 shadow-sm sm:p-8">
                    <div className="inline-flex items-center gap-2 rounded-full bg-indigo-50 px-3 py-1 text-xs font-semibold text-indigo-700">
                      <Video className="h-3.5 w-3.5" />
                      Website-Only Plan
                    </div>
                    <h3 className="mt-3 text-xl font-bold text-slate-900">
                      Live E-Class, LMS &amp; Tests are not enabled on your current package
                    </h3>
                    <p className="mt-2 max-w-2xl text-sm leading-relaxed text-slate-600">
                      {instituteDisplayName} is currently on the <strong>Website Only</strong> package. Upgrade to <strong>Website + ERP + LMS</strong> to host live classes, store recorded lectures, and run online tests.
                    </p>
                    <div className="mt-5 flex flex-wrap gap-3">
                      <button
                        type="button"
                        onClick={() => jumpToInstituteSection('institute-website')}
                        className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700"
                      >
                        <Globe className="h-4 w-4" />
                        Open My Website
                      </button>
                      <button
                        type="button"
                        onClick={() => jumpToInstituteSection('institute-subscription')}
                        className="inline-flex items-center gap-2 rounded-xl border border-indigo-200 bg-indigo-50 px-4 py-2.5 text-sm font-semibold text-indigo-700 hover:bg-indigo-100"
                      >
                        <CreditCard className="h-4 w-4" />
                        Upgrade via Subscription
                      </button>
                    </div>
                  </div>
                ) : (
                  <LiveEClassDashboardSection
                    orgTypeCode={instituteOrgTypeCode}
                    instituteName={instituteDisplayName}
                    centerCode={typeof instituteProfile.institute_code === 'string' && instituteProfile.institute_code ? instituteProfile.institute_code : user.id}
                  />
                )}
              </div>
            )}
            {user.role === 'center' && activeInstituteSection === 'institute-doc-utility' && (
              <div id="institute-doc-utility" className="scroll-mt-28">
                <DocUtilitySection initialTool={activeDocUtilityTool} />
              </div>
            )}
            {user.role === 'center' && activeInstituteSection === 'institute-csr-funding' && (
              <div id="institute-csr-funding" className="scroll-mt-28">
                <CsrFundingApplicationSection instituteName={instituteDisplayName} />
              </div>
            )}
            {user.role === 'center' && activeInstituteSection === 'institute-launch-portal' && (
              <div id="institute-launch-portal" className="scroll-mt-28">
                <LaunchScholarshipJobSection instituteName={instituteDisplayName} />
              </div>
            )}
            {user.role === 'center' && instituteOrgTypeCode === 'ET-002' && activeInstituteSection === 'institute-ai-mentor' && (
              <div id="institute-ai-mentor" className="scroll-mt-28">
                <NgoFinanceAnalyticsDashboard
                  instituteCode={typeof instituteProfile.institute_code === 'string' && instituteProfile.institute_code ? instituteProfile.institute_code : user.id}
                  instituteName={instituteDisplayName}
                  initialView="ai_mentor"
                />
              </div>
            )}
            {user.role === 'center' && instituteOrgTypeCode === 'ET-002' && activeInstituteSection === 'institute-finance-reports' && (
              <div id="institute-finance-reports" className="scroll-mt-28">
                <NgoFinanceAnalyticsDashboard
                  instituteCode={typeof instituteProfile.institute_code === 'string' && instituteProfile.institute_code ? instituteProfile.institute_code : user.id}
                  instituteName={instituteDisplayName}
                  initialView="analytics"
                />
              </div>
            )}
            {user.role === 'center' && instituteOrgTypeCode === 'ET-002' && activeInstituteSection === 'institute-cloud-storage' && (
              <div id="institute-cloud-storage" className="scroll-mt-28">
                <NgoCloudStorageSection
                  instituteCode={typeof instituteProfile.institute_code === 'string' && instituteProfile.institute_code ? instituteProfile.institute_code : user.id}
                  instituteName={instituteDisplayName}
                />
              </div>
            )}
            {user.role === 'center' && instituteOrgTypeCode === 'ET-002' && activeInstituteSection === 'institute-marketing-services' && (
              <div id="institute-marketing-services" className="scroll-mt-28">
                <NgoMarketingServicesSection
                  instituteCode={typeof instituteProfile.institute_code === 'string' && instituteProfile.institute_code ? instituteProfile.institute_code : user.id}
                  instituteName={instituteDisplayName}
                  initialChannel={activeMarketingChannel}
                />
              </div>
            )}
            {user.role === 'center' && instituteOrgTypeCode === 'ET-002' && activeInstituteSection === 'institute-eltnoy-services' && (
              <div id="institute-eltnoy-services" className="scroll-mt-28">
                <NgoEltnoyServicesMarketplace
                  instituteCode={typeof instituteProfile.institute_code === 'string' && instituteProfile.institute_code ? instituteProfile.institute_code : user.id}
                  instituteName={instituteDisplayName}
                />
              </div>
            )}
            {user.role === 'center' && activeInstituteSection === 'institute-subscription' && (
              <div id="institute-subscription" className="scroll-mt-28">
                <SubscriptionPaymentsSection
                  instituteName={user.name}
                  fromCreateExam={subscriptionFromCreateExam}
                  onContinueToCreateExam={continueToCreateExamWizard}
                  onStatusLoaded={(status) => setInstituteSubscription({ loaded: true, ...status })}
                />
              </div>
            )}

            {user.role === 'center' && activeInstituteSection === 'institute-create-exam' && (
              <ExamManagementPanel key={createExamVisit} startWizard onWizardExit={(message) => { jumpToInstituteSection('institute-exam-management'); if (message) setNotice(message); }} />
            )}

            {user.role === 'center' && activeInstituteSection === 'institute-settings' && (
              <div id="institute-settings" className="scroll-mt-28 space-y-4">
                <CategorySectionBanner orgTypeCode={instituteOrgTypeCode} section="settings" onNavigateSection={jumpToInstituteSection} />
                <SettingsSupportSection onOpenMyInstitute={() => jumpToInstituteSection('institute-profile')} />
              </div>
            )}

            {user.role === 'center' && activeInstituteSection === 'institute-reports' && (
              <div id="institute-reports" className="scroll-mt-28">
                <CategoryReportsSection
                  orgTypeCode={instituteOrgTypeCode}
                  instituteName={instituteDisplayName}
                  instituteCode={typeof rawCenterProfile.institute_code === 'string' && rawCenterProfile.institute_code ? rawCenterProfile.institute_code : user.id}
                  forms={list('forms')}
                  checkins={list('checkins')}
                  summary={data.dashboardSummary}
                  workspaceState={getDashboardSectionContentState(sectionStatuses['center:workspace'])}
                  checkinsState={getDashboardSectionContentState(sectionStatuses['center:checkins'])}
                  availableBalance={data.availablePaise === undefined ? '—' : formatPaise(data.availablePaise)}
                  onNavigateSection={jumpToInstituteSection}
                />
              </div>
            )}

            {user.role === 'center' && activeInstituteSection === 'institute-interviews' && (
              <InstituteExamOperations view="interviews" onOpenCheckins={() => jumpToInstituteSection('institute-checkins')} />
            )}
            {user.role === 'center' && activeInstituteSection === 'institute-training' && (
              <TrainingPanel />
            )}
            {user.role === 'center' && [
              'institute-exam-management', 'institute-applications', 'institute-admit-cards',
              'institute-question-bank', 'institute-cbt-center', 'institute-results',
              'institute-attendance',
            ].includes(activeInstituteSection) && (
              <InstituteAdvancedSection
                sectionId={activeInstituteSection as InstituteAdvancedSectionId}
                centerCode={user.id}
                forms={list('forms')}
                checkins={list('checkins')}
                summary={data.dashboardSummary}
                workspaceState={getDashboardSectionContentState(sectionStatuses['center:workspace'])}
                checkinsState={getDashboardSectionContentState(sectionStatuses['center:checkins'])}
                onCreateForm={() => jumpToInstituteSection('institute-forms')}
                onOpenCheckins={() => jumpToInstituteSection('institute-checkins')}
              />
            )}

            {user.role === 'official' && tab === 'applications' && <section className="overflow-x-auto rounded-2xl border border-eltnoy-border bg-white shadow-sm"><table className="w-full min-w-[760px] text-left text-sm"><thead className="bg-brand-50 text-xs uppercase text-brand-900"><tr><th className="p-4">Application</th><th className="p-4">Candidate / exam</th><th className="p-4">Submitted</th><th className="p-4">Status</th><th className="p-4">Admit card</th></tr></thead><tbody className="divide-y divide-slate-100">{filteredList('applications').map((item) => <tr key={String(item.id)}><td className="p-4 font-mono font-bold">{String(item.application_number)}</td><td className="p-4">{String(item.candidate_name)}<span className="block text-xs text-slate-500">{String(item.exam_code)}</span></td><td className="p-4 text-slate-500">{new Date(String(item.created_at)).toLocaleDateString()}</td><td className="p-4"><select aria-label={`Status for ${String(item.application_number)}`} value={String(item.status)} onChange={(event) => void updateApplication(String(item.id), event.target.value)} className="rounded-md border border-slate-300 px-2 py-1"><option value="submitted">Submitted</option><option value="under_review">Under review</option><option value="approved">Approved</option><option value="rejected">Rejected</option></select></td><td className="p-4 text-xs">{item.admit_card_published ? 'Published' : 'Not published'}</td></tr>)}</tbody></table></section>}

            {user.role === 'official' && tab === 'feedback' && permissions.canAccessHelpdesk && <InstituteSupportQueue />}
            {user.role === 'official' && tab === 'feedback' && permissions.canAccessHelpdesk && <section className="space-y-3">{filteredList('feedback').length ? filteredList('feedback').map((item) => <article key={String(item.id)} className="rounded-2xl border border-eltnoy-border bg-white p-4 shadow-sm"><div className="flex flex-wrap items-start justify-between gap-3"><div><p className="font-bold text-eltnoy-navy-800">{String(item.title)}</p><p className="mt-1 text-xs text-slate-500">{String(item.id)} · {String(item.type)} · {String(item.priority)}</p></div><select aria-label={`Status for ${String(item.id)}`} value={String(item.status)} onChange={(event) => void updateFeedback(String(item.id), event.target.value)} className="rounded-md border border-slate-300 px-2 py-1 text-sm"><option value="under_review">Under review</option><option value="in_progress">In progress</option><option value="resolved">Resolved</option></select></div><p className="mt-3 text-sm text-slate-700">{String(item.description)}</p></article>) : <p className="rounded-2xl border border-dashed border-slate-300 bg-white p-6 text-sm text-slate-500">No helpdesk tickets have been submitted.</p>}</section>}

            {user.role === 'official' && tab === 'attempts' && <section className="overflow-x-auto rounded-2xl border border-eltnoy-border bg-white shadow-sm"><table className="w-full min-w-[650px] text-left text-sm"><thead className="bg-brand-50 text-xs uppercase text-brand-900"><tr><th className="p-4">Account</th><th className="p-4">Submitted</th><th className="p-4">Questions</th><th className="p-4">Score</th></tr></thead><tbody className="divide-y divide-slate-100">{filteredList('attempts').map((item) => <tr key={String(item.id)}><td className="p-4">{String(item.display_name ?? item.login_id ?? 'Guest')}<span className="block text-xs text-slate-500">{String(item.login_id ?? '')}</span></td><td className="p-4">{new Date(String(item.submitted_at)).toLocaleString()}</td><td className="p-4">{String(item.correct)} / {String(item.total_questions)}</td><td className="p-4 font-bold">{String(item.percentage)}%</td></tr>)}</tbody></table></section>}

            {user.role === 'official' && tab === 'results' && (
              <section className="space-y-5">
                <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
                  <h2 className="text-lg font-extrabold text-eltnoy-navy-800">Bulk result upload</h2>
                  <p className="mt-1 text-sm text-slate-600">Import verified scorecards from the Results worksheet. They remain unpublished until a Super Admin explicitly publishes them below.</p>
                  {!permissions.canCorrectPublishedContent && <p role="note" className="mt-3 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">{SUPER_ADMIN_ONLY_TEXT.draftImports} {SUPER_ADMIN_ONLY_TEXT.publishing}</p>}
                  <button type="button" onClick={downloadUploadTemplates} className="mt-3 inline-flex items-center gap-2 text-sm font-bold text-brand-800 hover:underline"><Download className="h-4 w-4" /> Download Excel templates</button>
                  <ExcelUploadDropzone busy={uploading === 'results'} disabled={uploading !== null} onFile={(file) => { void uploadWorkbook('results', file); }} />
                  <p className="mt-2 text-xs text-slate-500">The template uses a scorecardJson column containing the complete scorecard JSON for each row.</p>
                </div>
                <section className="overflow-x-auto rounded-2xl border border-eltnoy-border bg-white shadow-sm"><table className="w-full min-w-[760px] text-left text-sm"><thead className="bg-brand-50 text-xs uppercase text-brand-900"><tr><th className="p-4">Application</th><th className="p-4">Roll number</th><th className="p-4">Exam</th><th className="p-4">Status</th><th className="p-4">Published</th><th className="p-4">Action</th></tr></thead><tbody className="divide-y divide-slate-100">{filteredList('results').map((item) => <tr key={String(item.id)}><td className="p-4 font-mono">{String(item.application_number)}</td><td className="p-4">{String(item.roll_number)}</td><td className="p-4">{String(item.exam_code)}</td><td className="p-4">{item.is_published ? 'Published' : 'Draft'}</td><td className="p-4">{new Date(String(item.published_at)).toLocaleString()}</td><td className="p-4">{permissions.canPublishResults ? <button type="button" onClick={() => void publishAdminRecord(`/api/admin/results/${encodeURIComponent(String(item.id))}`, !Boolean(item.is_published), 'Result')} className="rounded-lg bg-brand-700 px-3 py-2 text-xs font-bold text-white hover:bg-brand-600">{item.is_published ? 'Unpublish' : 'Publish result'}</button> : <span className="text-xs text-slate-500">Super Admin only</span>}</td></tr>)}</tbody></table></section>
              </section>
            )}
        </Suspense>
        </div>
      </div>
      <Suspense fallback={null}>
        {activeOnlineExam && (
          <OnlineExamRunner
            examCode={activeOnlineExam.code}
            examName={activeOnlineExam.name}
            languageMedium={activeOnlineExam.languageMedium}
            onClose={() => {
              setActiveOnlineExam(null);
              void refresh();
            }}
            onSubmitted={() => void refresh()}
          />
        )}
        {candidateApplyExam && (
          <ExamApplyModal
            exam={candidateApplyExam}
            otrProfile={record('studentProfile')}
            onClose={() => setCandidateApplyExam(null)}
            onApplicationComplete={(applicationNumberValue) => {
              setNotice(`Application ${applicationNumberValue} submitted successfully.`);
              setActiveCandidateSection('applications');
              void refresh();
            }}
          />
        )}
        {user.role === 'center' && instituteOrgTypeCode === 'ET-002' && (
          <EltnoyAiChatbox
            instituteCode={typeof instituteProfile.institute_code === 'string' && instituteProfile.institute_code ? instituteProfile.institute_code : user.id}
            instituteName={instituteDisplayName}
            onNavigateSection={jumpToInstituteSection}
          />
        )}
      </Suspense>
    </main>
  );
};
