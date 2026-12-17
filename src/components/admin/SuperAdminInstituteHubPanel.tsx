import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Bell,
  BookOpen,
  Briefcase,
  Building2,
  CheckCircle2,
  ClipboardList,
  ExternalLink,
  Eye,
  FileText,
  Globe,
  Heart,
  HeartHandshake,
  IndianRupee,
  Lock,
  Pencil,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldCheck,
  ToggleRight,
  Trash2,
  Upload,
  Users,
  Wallet,
  X,
  XCircle,
} from 'lucide-react';
import { apiRequest } from '../../api';
import { dateTimeText } from '../../utils/settingsView';
import { DEFAULT_PORTAL_CONTROLS, resolvePortalControls, type BuilderPortalControls, type BuilderPortalFeesConfig, type BuilderPortalFormToggles } from '../../utils/websiteBuilder';
import { SUPER_ADMIN_ONLY_TEXT, withdrawalPaymentState } from '../../utils/adminPermissions';

interface HubInstituteListItem {
  id: string;
  loginId: string;
  displayName: string;
  contactEmail: string | null;
  registrationNumber: string | null;
  registeredAddress: string | null;
  website: string | null;
  accountStatus: string;
  createdAt: string | null;
  instituteCode: string | null;
  organizationTypeCode: string;
  siteTemplate: string;
  isNgo: boolean;
  verificationStatus: string;
  isSuspended: boolean;
  websiteSlug: string | null;
  websiteRequestedSlug: string | null;
  websiteStatus: string;
  balancePaise: number;
  availablePaise: number;
  donationTotalPaise: number;
  donationCount: number;
  pendingDonationsCount?: number;
  pendingDonationsPaise?: number;
  totalForms: number;
  pendingFormsCount: number;
  totalExams: number;
  pendingExamsCount: number;
  totalExamApplications?: number;
  pendingExamApplicationsCount?: number;
  pendingWithdrawalsCount: number;
  noticesCount: number;
  totalPendingActions: number;
}

interface HubDetailResponse {
  institute: {
    id: string;
    loginId: string;
    displayName: string;
    contactEmail: string | null;
    registrationNumber: string | null;
    registeredAddress: string | null;
    website: string | null;
    accountStatus: string;
    createdAt: string | null;
    instituteCode: string | null;
    organizationTypeCode: string;
    siteTemplate: string;
    isNgo: boolean;
    verificationStatus: string;
    suspendedAt: string | null;
    suspensionReason: string;
  };
  website: {
    slug: string | null;
    requestedSlug: string | null;
    status: string;
    publishStatus: string;
    siteTemplate: string;
    title: string;
    tagline: string;
    about: string;
    customDomain: string | null;
    customDomainStatus: string;
    brandingRemoved: boolean;
    brandingRemovalStatus: string;
    statusReason: string;
    activatedAt: string | null;
    updatedAt: string | null;
    contentUpdatedAt?: string | null;
    logoMediaId?: string | null;
    portalControls?: Required<BuilderPortalControls>;
  } | null;
  exams: Array<{
    id: string;
    examCode: string;
    title: string;
    category: string;
    mode: string;
    eligibility: string;
    appOpenDate: string | null;
    appCloseDate: string | null;
    examDate: string | null;
    examTime: string;
    durationMinutes: number;
    feePaise: number;
    lifecycleStatus: string;
    statusReason: string;
    createdAt: string | null;
  }>;
  examApplications?: Array<{
    id: string;
    applicationNumber: string;
    examCode: string;
    examTitle: string;
    candidateName: string;
    fatherName: string;
    dateOfBirth: string | null;
    gender: string;
    category: string;
    email: string;
    phone: string;
    firstCityPreference: string;
    secondCityPreference: string;
    languageMedium: string;
    couponCode: string | null;
    feeStatus: string;
    feePayablePaise: number;
    paymentReference?: string | null;
    utrNumber?: string | null;
    commissionPaise?: number;
    clientNetPaise?: number;
    status: string;
    admitCardPublished: boolean;
    createdAt: string | null;
  }>;
  forms: Array<{
    id: string;
    formType: string;
    title: string;
    description: string;
    eligibility: string;
    applicationDeadline: string | null;
    externalUrl: string | null;
    status: string;
    reviewedAt: string | null;
    createdAt: string | null;
  }>;
  papers: {
    questionCounts: { draft: number; in_review: number; approved: number; rejected: number; total: number };
    sectionPapers: Array<{
      id: string;
      examId: string | null;
      title: string;
      durationMinutes: number;
      status: string;
      version: number;
      finalizedAt: string | null;
      updatedAt: string | null;
    }>;
    paperVersions: Array<{
      id: string;
      tenderId: string;
      version: number;
      title: string;
      questionCount: number;
      totalMarks: number;
      durationMinutes: number;
      status: string;
      finalizedAt: string | null;
      createdAt: string | null;
    }>;
    questionSets: Array<{
      id: string;
      name: string;
      description: string;
      status: string;
      updatedAt: string | null;
    }>;
  };
  wallet: {
    totalCreditsPaise: number;
    totalDebitsPaise: number;
    balancePaise: number;
    reservedPaise: number;
    availablePaise: number;
    entries: Array<{
      id: string;
      entryType: string;
      amountPaise: number;
      description: string;
      paymentReference: string | null;
      transferReference: string | null;
      withdrawalId: string | null;
      isDonation: boolean;
      createdAt: string | null;
    }>;
    withdrawals: Array<{
      id: string;
      amountPaise: number;
      status: string;
      transferReference: string | null;
      reviewedAt: string | null;
      createdAt: string | null;
      approverRecorded: boolean;
      reviewedByCurrentUser: boolean;
    }>;
  };
  ngo: {
    isNgo: boolean;
    donationsTotalPaise: number;
    donationsCount: number;
    pendingDonationsCount: number;
    pendingDonationsPaise: number;
    activitySummary?: {
      liveMeetsCount: number;
      campaignsCount: number;
      etestsCount: number;
    };
    donationSubmissions: Array<{
      id: string;
      donationCode: string;
      donorName: string;
      donorMobile: string;
      donorEmail: string;
      donorPan?: string | null;
      donorType?: string | null;
      want80g?: boolean;
      purpose: string;
      amountPaise: number;
      utrNumber: string;
      paymentGateway?: string;
      razorpayPaymentId?: string | null;
      status: 'pending_verification' | 'verified' | 'rejected' | string;
      walletEntryId: string | null;
      verifiedAt: string | null;
      reviewNotes: string;
      createdAt: string | null;
    }>;
    donations: Array<{
      id: string;
      amountPaise: number;
      description: string;
      paymentReference: string | null;
      createdAt: string | null;
    }>;
    students: Array<{
      userId: string;
      studentCode: string;
      displayName: string;
      contactEmail: string | null;
      loginId: string;
      city: string;
      state: string;
      classOrCourse: string;
      verificationStatus: string;
      payment?: {
        id: string;
        donationCode: string;
        amountPaise: number;
        utrNumber: string;
        status: string;
        purpose: string;
      } | null;
      createdAt: string | null;
    }>;
    volunteers: Array<{
      userId: string;
      volunteerCode: string;
      displayName: string;
      contactEmail: string | null;
      loginId: string;
      city: string;
      state: string;
      occupation: string;
      availability: string;
      verificationStatus: string;
      assignmentsCount?: number;
      totalHoursLogged?: number;
      payment?: {
        id: string;
        donationCode: string;
        amountPaise: number;
        utrNumber: string;
        status: string;
        purpose: string;
      } | null;
      createdAt: string | null;
    }>;
    staff?: Array<{
      id: string;
      staffCode: string;
      username: string;
      fullName: string;
      email: string;
      mobile: string;
      designation: string;
      department: string;
      location: string;
      roleLabel: string;
      status: string;
      statusReason: string;
      lastLoginAt: string | null;
      loginCount: number;
      reportsCount: number;
      approvedAt: string | null;
      createdAt: string | null;
    }>;
    staffReports?: Array<{
      id: string;
      staffId: string;
      staffName: string;
      staffCode: string;
      designation: string;
      title: string;
      category: string;
      summary: string;
      location: string;
      beneficiariesCount: number;
      status: string;
      reviewNotes: string;
      createdAt: string | null;
      updatedAt: string | null;
    }>;
    ngoSubscriptionPackages?: Array<{
      id: string;
      code: string;
      name: string;
      validityYears: number;
      validityMonths: number | null;
      baseFeePaise: number;
      setupFeePaise?: number;
      badgeText: string | null;
      benefitHighlight: string | null;
      futureServiceDiscountPercent: number;
    }>;
    partnerships?: Array<{
      id: string;
      fullName: string;
      mobile: string;
      email: string;
      subject: string;
      message: string;
      status: string;
      payment?: {
        id: string;
        donationCode: string;
        amountPaise: number;
        utrNumber: string;
        status: string;
        purpose: string;
      } | null;
      createdAt: string | null;
    }>;
    memberships: Array<{
      id: string;
      membershipCode: string;
      category: string;
      applicantName: string;
      mobile: string;
      email: string;
      status: string;
      feePaise: number;
      utrNumber: string | null;
      createdAt: string | null;
    }>;
    applications: Array<{
      id: string;
      applicationCode: string;
      programType: string;
      subCategory: string;
      applicantName: string;
      applicantEmail: string | null;
      applicantMobile?: string;
      formData?: Record<string, unknown>;
      reviewNotes?: string;
      status: string;
      feePaise: number;
      utrNumber: string | null;
      commissionPaise?: number;
      examConductFeePaise?: number;
      totalEltnoyCreditPaise?: number;
      clientNetPaise?: number;
      createdAt: string | null;
    }>;
    enquiries: Array<{
      id: string;
      fullName: string;
      mobile: string;
      email: string;
      subject: string;
      message: string;
      status: string;
      createdAt: string | null;
    }>;
  };
  notices: Array<{
    id: string;
    title: string;
    body: string;
    linkUrl: string;
    isPublished: boolean;
    publishedAt: string | null;
    createdAt: string | null;
    updatedAt: string | null;
  }>;
}

type DetailTab = 'overview' | 'exams-forms-papers' | 'wallet' | 'ngo' | 'notices';
type DirectoryFilter = 'all' | 'pending' | 'ngo' | 'other';

interface SuperAdminInstituteHubPanelProps {
  user: { role: string; isSuperAdmin: boolean };
  onDataChanged?: () => void;
}

function formatInr(paise: number): string {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: paise % 100 === 0 ? 0 : 2,
  }).format((Number.isFinite(paise) ? paise : 0) / 100);
}

function rupeesToPaise(value: string): number | null {
  if (!/^\d+(?:\.\d{1,2})?$/.test(value.trim())) return null;
  const [rupees, fraction = ''] = value.trim().split('.');
  const paise = BigInt(rupees) * 100n + BigInt(fraction.padEnd(2, '0'));
  return paise > 0n && paise <= 1_000_000_000_000n ? Number(paise) : null;
}

function formatDate(value: string | null | undefined): string {
  if (!value) return '—';
  const parsed = Date.parse(value);
  if (Number.isNaN(parsed)) return value.slice(0, 10);
  return new Date(parsed).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
}

function statusPillClass(status: string): string {
  const s = status.toLowerCase();
  if (['approved', 'active', 'published', 'paid', 'verified', 'final', 'resolved'].includes(s)) {
    return 'bg-emerald-100 text-emerald-800 border-emerald-200';
  }
  if (['rejected', 'suspended', 'cancelled'].includes(s)) {
    return 'bg-rose-100 text-rose-800 border-rose-200';
  }
  if (['pending', 'pending_approval', 'pending_verification', 'under_review', 'in_review', 'submitted', 'new', 'in_progress'].includes(s)) {
    return 'bg-amber-100 text-amber-900 border-amber-200';
  }
  return 'bg-slate-100 text-slate-700 border-slate-200';
}

function formatFieldLabel(key: string): string {
  return key
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/[_-]+/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase())
    .trim();
}

function isImageValue(val: unknown): val is string {
  return typeof val === 'string' && (/^data:image\//i.test(val) || /\.(png|jpe?g|webp|gif)(\?.*)?$/i.test(val));
}

type ReviewingAppState =
  | { kind: 'exam'; app: NonNullable<HubDetailResponse['examApplications']>[number] }
  | { kind: 'ngo'; app: HubDetailResponse['ngo']['applications'][number] }
  | null;

export const SuperAdminInstituteHubPanel: React.FC<SuperAdminInstituteHubPanelProps> = ({ user, onDataChanged }) => {
  const [institutes, setInstitutes] = useState<HubInstituteListItem[]>([]);
  const [loadingList, setLoadingList] = useState(true);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<DirectoryFilter>('all');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [detail, setDetail] = useState<HubDetailResponse | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [activeSubTab, setActiveSubTab] = useState<DetailTab>('overview');
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [banner, setBanner] = useState<{ kind: 'success' | 'error'; text: string } | null>(null);

  const [accountReason, setAccountReason] = useState('');
  const [websiteReason, setWebsiteReason] = useState('');
  const [editingControls, setEditingControls] = useState(false);
  const [editDisplayName, setEditDisplayName] = useState('');
  const [editRegNumber, setEditRegNumber] = useState('');
  const [editForms, setEditForms] = useState<BuilderPortalFormToggles>({ ...DEFAULT_PORTAL_CONTROLS.forms });
  const [editFees, setEditFees] = useState<Record<string, string>>({});
  const [editClosedNotice, setEditClosedNotice] = useState<string>(DEFAULT_PORTAL_CONTROLS.closedNotice);
  const [logoUploading, setLogoUploading] = useState(false);
  const [digestBusy, setDigestBusy] = useState(false);
  const [digestWhatsappUrl, setDigestWhatsappUrl] = useState<string | null>(null);
  const [examReturnReason, setExamReturnReason] = useState<Record<string, string>>({});
  const [creditAmount, setCreditAmount] = useState('');
  const [creditRef, setCreditRef] = useState('');
  const [creditDesc, setCreditDesc] = useState('');
  const [transferRefs, setTransferRefs] = useState<Record<string, string>>({});
  const [donationNotes, setDonationNotes] = useState<Record<string, string>>({});
  const [appExamFilter, setAppExamFilter] = useState<string>('all');
  const [appStatusFilter, setAppStatusFilter] = useState<'all' | 'pending' | 'approved' | 'rejected'>('all');
  const [reviewingApp, setReviewingApp] = useState<ReviewingAppState>(null);
  const [paymentVerifiedCheck, setPaymentVerifiedCheck] = useState(false);
  const [reviewNoteInput, setReviewNoteInput] = useState('');

  const openReviewModal = (next: NonNullable<ReviewingAppState>) => {
    setReviewingApp(next);
    setPaymentVerifiedCheck(false);
    setReviewNoteInput(next.kind === 'ngo' ? (next.app.reviewNotes ?? '') : '');
  };

  const loadDirectory = useCallback(async () => {
    setLoadingList(true);
    try {
      const res = await apiRequest<{ institutes: HubInstituteListItem[] }>('/api/admin/institutes-hub');
      const rows = Array.isArray(res.institutes) ? res.institutes : [];
      setInstitutes(rows);
      setSelectedId((prev) => (prev && rows.some((r) => r.id === prev) ? prev : rows[0]?.id ?? null));
    } catch (err) {
      setBanner({ kind: 'error', text: err instanceof Error ? err.message : 'Could not load organisations directory.' });
    } finally {
      setLoadingList(false);
    }
  }, []);

  const loadDetail = useCallback(async (instituteId: string) => {
    setLoadingDetail(true);
    try {
      const res = await apiRequest<HubDetailResponse>(`/api/admin/institutes/${encodeURIComponent(instituteId)}/hub`);
      setDetail(res);
    } catch (err) {
      setBanner({ kind: 'error', text: err instanceof Error ? err.message : 'Could not load organisation details.' });
    } finally {
      setLoadingDetail(false);
    }
  }, []);

  useEffect(() => {
    void loadDirectory();
  }, [loadDirectory]);

  useEffect(() => {
    if (selectedId) void loadDetail(selectedId);
    else setDetail(null);
  }, [selectedId, loadDetail]);

  const refreshAll = async () => {
    await loadDirectory();
    if (selectedId) await loadDetail(selectedId);
    onDataChanged?.();
  };

  const filteredInstitutes = useMemo(() => {
    const q = search.trim().toLowerCase();
    return institutes.filter((item) => {
      if (filter === 'pending' && item.totalPendingActions === 0) return false;
      if (filter === 'ngo' && !item.isNgo) return false;
      if (filter === 'other' && item.isNgo) return false;
      if (!q) return true;
      return [
        item.displayName,
        item.loginId,
        item.instituteCode ?? '',
        item.websiteSlug ?? '',
        item.websiteRequestedSlug ?? '',
        item.contactEmail ?? '',
      ].some((field) => field.toLowerCase().includes(q));
    });
  }, [institutes, search, filter]);

  const runAction = async (key: string, work: () => Promise<string>) => {
    setBusyKey(key);
    setBanner(null);
    try {
      const msg = await work();
      setBanner({ kind: 'success', text: msg });
      await refreshAll();
    } catch (err) {
      setBanner({ kind: 'error', text: err instanceof Error ? err.message : 'Action failed. Please try again.' });
    } finally {
      setBusyKey(null);
    }
  };

  const decideInstituteAccount = (status: 'approved' | 'rejected') => {
    if (!detail) return;
    const reason = accountReason.trim();
    if (reason.length < 10) {
      setBanner({ kind: 'error', text: 'Enter a decision reason of at least 10 characters.' });
      return;
    }
    void runAction(`account-${status}`, async () => {
      await apiRequest(`/api/admin/institutes/${encodeURIComponent(detail.institute.id)}`, {
        method: 'PATCH',
        body: JSON.stringify({ status, reason }),
      });
      setAccountReason('');
      return status === 'approved' ? 'Organisation account approved.' : 'Organisation account rejected.';
    });
  };

  const decideWebsite = (action: 'approve' | 'reject' | 'suspend' | 'restore') => {
    if (!detail) return;
    const reason = websiteReason.trim();
    if (action !== 'approve' && reason.length < 10) {
      setBanner({ kind: 'error', text: 'Provide a website decision reason of at least 10 characters.' });
      return;
    }
    void runAction(`website-${action}`, async () => {
      await apiRequest(`/api/admin/websites/${encodeURIComponent(detail.institute.id)}/${action}`, {
        method: 'POST',
        body: JSON.stringify(action === 'approve' ? {} : { reason }),
      });
      setWebsiteReason('');
      return `Website ${action} completed.`;
    });
  };

  const decideExam = (examId: string, decision: 'approve' | 'publish' | 'unpublish' | 'request_changes') => {
    const reason = (examReturnReason[examId] ?? '').trim();
    if (decision === 'request_changes' && reason.length < 5) {
      setBanner({ kind: 'error', text: 'Enter at least 5 characters explaining the requested changes.' });
      return;
    }
    void runAction(`exam-${examId}-${decision}`, async () => {
      await apiRequest(`/api/admin/institute-workspace/exams/${encodeURIComponent(examId)}/decision`, {
        method: 'POST',
        body: JSON.stringify({ decision, ...(reason ? { reason } : {}) }),
      });
      return `Exam ${decision.replace('_', ' ')} saved.`;
    });
  };

  const decideForm = (formId: string, status: 'approved' | 'rejected') => {
    void runAction(`form-${formId}-${status}`, async () => {
      await apiRequest(`/api/admin/institute-forms/${encodeURIComponent(formId)}`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      return status === 'approved' ? 'Organisation form approved and published.' : 'Organisation form rejected.';
    });
  };

  const decideExamApplication = (applicationId: string, status: 'approved' | 'rejected' | 'under_review', candidateName: string) => {
    void runAction(`exam-app-${applicationId}-${status}`, async () => {
      await apiRequest(`/api/admin/applications/${encodeURIComponent(applicationId)}`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      setReviewingApp((prev) => (prev?.kind === 'exam' && prev.app.id === applicationId ? null : prev));
      return `Application for ${candidateName} marked ${status.replace('_', ' ')}.`;
    });
  };

  const decideNgoApplication = (applicationId: string, status: 'approved' | 'rejected' | 'under_review', applicantName: string, reviewNotes?: string) => {
    void runAction(`ngo-app-${applicationId}-${status}`, async () => {
      await apiRequest(`/api/admin/ngo-applications/${encodeURIComponent(applicationId)}`, {
        method: 'PATCH',
        body: JSON.stringify({ status, ...(reviewNotes?.trim() ? { reviewNotes: reviewNotes.trim() } : {}) }),
      });
      setReviewingApp((prev) => (prev?.kind === 'ngo' && prev.app.id === applicationId ? null : prev));
      return `NGO program application for ${applicantName} marked ${status.replace('_', ' ')}.`;
    });
  };

  const decideNgoVerification = (
    kind: 'students' | 'volunteers',
    userId: string,
    verificationStatus: 'verified' | 'rejected',
    name: string,
    donationId?: string,
  ) => {
    void runAction(`ngo-${kind}-${userId}-${verificationStatus}`, async () => {
      const res = await apiRequest<{ paymentResult?: { walletCredited?: boolean } | null }>(`/api/admin/ngo-${kind}/${encodeURIComponent(userId)}/verification`, {
        method: 'PATCH',
        body: JSON.stringify({ verificationStatus, ...(donationId ? { donationId } : {}) }),
      });
      const label = kind === 'students' ? 'Student' : 'Volunteer';
      if (verificationStatus === 'verified') {
        return res.paymentResult?.walletCredited
          ? `${label} ${name} payment approved, wallet credited, and unlocked in organisation final list.`
          : `${label} ${name} approved and unlocked in organisation final list.`;
      }
      return `${label} ${name} marked rejected.`;
    });
  };

  const decideNgoPartnershipPayment = (
    enquiryId: string,
    decision: 'approve' | 'reject',
    name: string,
    donationId?: string,
  ) => {
    void runAction(`ngo-partnership-${enquiryId}-${decision}`, async () => {
      const res = await apiRequest<{ message?: string }>(`/api/admin/ngo-enquiries/${encodeURIComponent(enquiryId)}/approve-payment`, {
        method: 'PATCH',
        body: JSON.stringify({ decision, ...(donationId ? { donationId } : {}) }),
      });
      return res.message || `Partnership ${name} payment ${decision}d.`;
    });
  };

  const activateNgoSubscription = (packageId: string, packageName: string) => {
    if (!detail) return;
    void runAction(`ngo-sub-${packageId}`, async () => {
      const res = await apiRequest<{ message?: string }>(
        `/api/admin/institutes/${encodeURIComponent(detail.institute.id)}/ngo-subscription`,
        {
          method: 'POST',
          body: JSON.stringify({ packageId }),
        },
      );
      return res.message || `Activated ${packageName} for ${detail.institute.displayName}.`;
    });
  };

  const [newStaffForm, setNewStaffForm] = useState({
    fullName: '',
    username: '',
    email: '',
    mobile: '',
    designation: 'Field Coordinator',
    department: 'Operations',
    location: '',
    roleLabel: 'staff' as 'staff' | 'coordinator' | 'manager' | 'accountant',
    password: '',
  });
  const [assignVolUserId, setAssignVolUserId] = useState<string | null>(null);
  const [assignVolForm, setAssignVolForm] = useState({ projectTitle: '', roleTitle: 'Field Volunteer', location: '' });

  const createNgoStaffAccount = (e: React.FormEvent) => {
    e.preventDefault();
    if (!detail) return;
    void runAction('ngo-staff-create', async () => {
      const res = await apiRequest<{ staff?: { staff_code?: string } }>(`/api/admin/institutes/${encodeURIComponent(detail.institute.id)}/ngo-staff`, {
        method: 'POST',
        body: JSON.stringify(newStaffForm),
      });
      setNewStaffForm({
        fullName: '', username: '', email: '', mobile: '',
        designation: 'Field Coordinator', department: 'Operations', location: '', roleLabel: 'staff', password: '',
      });
      return `NGO Staff account created (${res.staff?.staff_code || 'active'}). Ready to login at /ngo/staff.`;
    });
  };

  const updateNgoStaffStatus = (staffId: string, status: 'active' | 'suspended', fullName: string) => {
    void runAction(`ngo-staff-${staffId}-${status}`, async () => {
      await apiRequest(`/api/admin/ngo-staff/${encodeURIComponent(staffId)}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      return `Staff ${fullName} marked ${status}.`;
    });
  };

  const reviewNgoStaffReport = (reportId: string, title: string) => {
    void runAction(`ngo-staff-report-${reportId}`, async () => {
      await apiRequest(`/api/admin/ngo-staff-reports/${encodeURIComponent(reportId)}/review`, {
        method: 'PATCH',
        body: JSON.stringify({ status: 'reviewed', reviewNotes: 'Reviewed by Super Admin' }),
      });
      return `Staff report ${title} marked reviewed.`;
    });
  };

  const submitVolunteerAssignment = (e: React.FormEvent, userId: string, volunteerName: string) => {
    e.preventDefault();
    void runAction(`ngo-vol-assign-${userId}`, async () => {
      await apiRequest(`/api/admin/ngo-volunteers/${encodeURIComponent(userId)}/assignments`, {
        method: 'POST',
        body: JSON.stringify(assignVolForm),
      });
      setAssignVolUserId(null);
      setAssignVolForm({ projectTitle: '', roleTitle: 'Field Volunteer', location: '' });
      return `Assigned ${assignVolForm.projectTitle} to ${volunteerName}.`;
    });
  };

  const submitManualCredit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!detail) return;
    const amountPaise = rupeesToPaise(creditAmount);
    if (!amountPaise) {
      setBanner({ kind: 'error', text: 'Enter a valid rupee amount (e.g. 500 or 1250.50).' });
      return;
    }
    void runAction('wallet-credit', async () => {
      await apiRequest(`/api/admin/institutes/${encodeURIComponent(detail.institute.id)}/credits`, {
        method: 'POST',
        body: JSON.stringify({
          amountPaise,
          paymentReference: creditRef.trim(),
          description: creditDesc.trim(),
        }),
      });
      setCreditAmount('');
      setCreditRef('');
      setCreditDesc('');
      return `Credited ${formatInr(amountPaise)} to ${detail.institute.displayName}'s wallet.`;
    });
  };

  const decideWithdrawal = (withdrawalId: string, status: 'approved' | 'rejected' | 'paid') => {
    const transferReference = (transferRefs[withdrawalId] ?? '').trim();
    if (status === 'paid' && transferReference.length < 3) {
      setBanner({ kind: 'error', text: 'Enter the bank transfer reference / UTR before marking paid.' });
      return;
    }
    void runAction(`wd-${withdrawalId}-${status}`, async () => {
      await apiRequest(`/api/admin/institute-withdrawals/${encodeURIComponent(withdrawalId)}`, {
        method: 'PATCH',
        body: JSON.stringify({ status, ...(status === 'paid' ? { transferReference } : {}) }),
      });
      return status === 'paid' ? 'Withdrawal marked paid.' : `Withdrawal ${status}.`;
    });
  };

  const decideDonation = (donationId: string, decision: 'verify' | 'reject') => {
    const reviewNotes = (donationNotes[donationId] ?? '').trim();
    void runAction(`donation-${donationId}-${decision}`, async () => {
      const res = await apiRequest<{ message?: string }>(`/api/admin/ngo-donations/${encodeURIComponent(donationId)}/decision`, {
        method: 'POST',
        body: JSON.stringify({ decision, ...(reviewNotes ? { reviewNotes } : {}) }),
      });
      setDonationNotes((prev) => {
        const next = { ...prev };
        delete next[donationId];
        return next;
      });
      return res.message || (decision === 'verify' ? 'Donation verified and credited to institute wallet.' : 'Donation rejected.');
    });
  };

  const totalPendingGlobal = institutes.reduce((sum, item) => sum + item.totalPendingActions, 0);
  const totalPendingDonationsGlobal = institutes.reduce((sum, item) => sum + (item.pendingDonationsCount ?? 0), 0);
  const totalNgos = institutes.filter((i) => i.isNgo).length;
  const totalDonationsGlobal = institutes.reduce((sum, item) => sum + item.donationTotalPaise, 0);

  return (
    <div className="space-y-5">
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between">
            <p className="text-xs font-bold uppercase tracking-wide text-slate-500">All Organisations</p>
            <Building2 className="h-5 w-5 text-brand-700" />
          </div>
          <p className="mt-2 text-2xl font-black text-eltnoy-navy-800">{institutes.length}</p>
          <p className="mt-0.5 text-xs text-slate-500">{totalNgos} NGO{totalNgos === 1 ? '' : 's'} · {institutes.length - totalNgos} Schools &amp; Organisations</p>
        </div>
        <div className="rounded-2xl border border-amber-200 bg-amber-50/60 p-4 shadow-sm">
          <div className="flex items-center justify-between">
            <p className="text-xs font-bold uppercase tracking-wide text-amber-800">Pending Approvals</p>
            <ShieldCheck className="h-5 w-5 text-amber-700" />
          </div>
          <p className="mt-2 text-2xl font-black text-amber-900">{totalPendingGlobal}</p>
          <p className="mt-0.5 text-xs text-amber-800/80">Accounts, Websites, Exams, Forms, Donations &amp; Withdrawals</p>
        </div>
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50/60 p-4 shadow-sm">
          <div className="flex items-center justify-between">
            <p className="text-xs font-bold uppercase tracking-wide text-emerald-800">Total Wallet Balance</p>
            <Wallet className="h-5 w-5 text-emerald-700" />
          </div>
          <p className="mt-2 text-2xl font-black text-emerald-900">
            {formatInr(institutes.reduce((sum, i) => sum + i.balancePaise, 0))}
          </p>
          <p className="mt-0.5 text-xs text-emerald-800/80">Across all organisation wallets</p>
        </div>
        <div className="rounded-2xl border border-rose-200 bg-rose-50/60 p-4 shadow-sm">
          <div className="flex items-center justify-between">
            <p className="text-xs font-bold uppercase tracking-wide text-rose-800">NGO Donations Collected</p>
            <Heart className="h-5 w-5 text-rose-600" />
          </div>
          <p className="mt-2 text-2xl font-black text-rose-900">{formatInr(totalDonationsGlobal)}</p>
          <p className="mt-0.5 text-xs text-rose-800/80">
            {institutes.reduce((sum, i) => sum + i.donationCount, 0)} verified{totalPendingDonationsGlobal > 0 ? ` · ${totalPendingDonationsGlobal} pending verification` : ' UPI donations'}
          </p>
        </div>
      </div>

      {banner && (
        <div
          role={banner.kind === 'error' ? 'alert' : 'status'}
          className={`flex items-center justify-between gap-3 rounded-xl border px-4 py-3 text-sm font-semibold ${
            banner.kind === 'error'
              ? 'border-rose-200 bg-rose-50 text-rose-800'
              : 'border-emerald-200 bg-emerald-50 text-emerald-800'
          }`}
        >
          <span className="flex items-center gap-2">
            {banner.kind === 'error' ? <AlertCircle className="h-4 w-4 shrink-0" /> : <CheckCircle2 className="h-4 w-4 shrink-0" />}
            {banner.text}
          </span>
          <button type="button" onClick={() => setBanner(null)} className="text-xs font-bold underline">Dismiss</button>
        </div>
      )}

      <div className="grid gap-5 xl:grid-cols-[340px_minmax(0,1fr)]">
        <aside className="flex flex-col rounded-2xl border border-slate-200 bg-white shadow-sm xl:max-h-[calc(100vh-140px)]">
          <div className="border-b border-slate-100 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-extrabold text-eltnoy-navy-800">Organisations List</h2>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={digestBusy}
                  onClick={() => {
                    setDigestBusy(true);
                    setBanner(null);
                    void apiRequest<{ message: string; whatsappDigestUrl?: string }>('/api/admin/institutes-hub/send-digest', {
                      method: 'POST',
                      body: '{}',
                    })
                      .then((res) => {
                        setDigestWhatsappUrl(res.whatsappDigestUrl ?? null);
                        setBanner({ kind: 'success', text: res.message });
                      })
                      .catch((err) => {
                        setBanner({ kind: 'error', text: err instanceof Error ? err.message : 'Could not send digest.' });
                      })
                      .finally(() => setDigestBusy(false));
                  }}
                  title="Email pending approvals digest & generate WhatsApp summary"
                  className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-xs font-bold text-emerald-800 hover:bg-emerald-100 disabled:opacity-50"
                >
                  <Bell className="h-3.5 w-3.5" />
                  {digestBusy ? 'Sending…' : 'Digest'}
                </button>
                {digestWhatsappUrl && (
                  <a
                    href={digestWhatsappUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 rounded-lg bg-[#25D366] px-2.5 py-1.5 text-xs font-bold text-white hover:brightness-105"
                  >
                    WhatsApp
                  </a>
                )}
                <button
                  type="button"
                  onClick={() => void refreshAll()}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-bold text-slate-600 hover:bg-slate-50"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${loadingList ? 'animate-spin' : ''}`} />
                  Refresh
                </button>
              </div>
            </div>
            <div className="relative mt-3">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search organisation, ID, slug…"
                className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-sm focus:border-brand-500 focus:bg-white focus:outline-none"
              />
            </div>
            <div className="mt-3 flex flex-wrap gap-1.5">
              {([
                ['all', `All (${institutes.length})`],
                ['pending', `Pending (${institutes.filter((i) => i.totalPendingActions > 0).length})`],
                ['ngo', `NGOs (${totalNgos})`],
                ['other', `Schools/Inst (${institutes.length - totalNgos})`],
              ] as const).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setFilter(key)}
                  className={`rounded-full px-2.5 py-1 text-[11px] font-bold transition ${
                    filter === key
                      ? 'bg-brand-700 text-white'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex-1 divide-y divide-slate-100 overflow-y-auto p-2">
            {loadingList && institutes.length === 0 ? (
              <p className="p-4 text-center text-sm text-slate-500">Loading organisations…</p>
            ) : filteredInstitutes.length === 0 ? (
              <p className="p-4 text-center text-sm text-slate-500">No organisations match your filter.</p>
            ) : (
              filteredInstitutes.map((item) => {
                const selected = item.id === selectedId;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setSelectedId(item.id);
                      setBanner(null);
                    }}
                    className={`w-full rounded-xl p-3 text-left transition ${
                      selected ? 'bg-brand-50 ring-2 ring-brand-600' : 'hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <p className="line-clamp-1 text-sm font-extrabold text-eltnoy-navy-800">{item.displayName}</p>
                      {item.isNgo ? (
                        <span className="shrink-0 rounded-full bg-rose-100 px-2 py-0.5 text-[10px] font-black text-rose-700">NGO</span>
                      ) : (
                        <span className="shrink-0 rounded-full bg-indigo-100 px-2 py-0.5 text-[10px] font-bold text-indigo-700">{item.organizationTypeCode}</span>
                      )}
                    </div>
                    <p className="mt-0.5 truncate font-mono text-[11px] text-slate-500">
                      {item.loginId}{item.websiteSlug ? ` · /i/${item.websiteSlug}` : ''}
                    </p>
                    <div className="mt-2 flex flex-wrap items-center gap-1.5">
                      <span className={`rounded-full border px-2 py-0.5 text-[10px] font-bold capitalize ${statusPillClass(item.accountStatus)}`}>
                        {item.accountStatus}
                      </span>
                      <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
                        Wallet {formatInr(item.balancePaise)}
                      </span>
                      {item.donationTotalPaise > 0 && (
                        <span className="rounded-full bg-rose-50 px-2 py-0.5 text-[10px] font-bold text-rose-700">
                          Donations {formatInr(item.donationTotalPaise)}
                        </span>
                      )}
                      {(item.pendingDonationsCount ?? 0) > 0 && (
                        <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-black text-amber-900">
                          {item.pendingDonationsCount} donation pending
                        </span>
                      )}
                      {item.totalPendingActions > 0 && (
                        <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-black text-amber-900">
                          {item.totalPendingActions} pending
                        </span>
                      )}
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </aside>

        <section className="min-w-0 space-y-5">
          {!selectedId ? (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-slate-500">
              Select an organisation from the left list to view its complete data and manage approvals.
            </div>
          ) : loadingDetail && !detail ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
              Loading organisation 360° workspace…
            </div>
          ) : detail ? (
            <>
              <div className="rounded-2xl border border-brand-200 bg-gradient-to-r from-eltnoy-navy-900 via-brand-900 to-eltnoy-navy-800 p-5 text-white shadow-md">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-full bg-white/15 px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider">
                        {detail.institute.isNgo ? 'NGO / Social Welfare' : detail.institute.organizationTypeCode}
                      </span>
                      <span className={`rounded-full border px-2.5 py-0.5 text-[11px] font-bold capitalize ${statusPillClass(detail.institute.accountStatus)}`}>
                        Account: {detail.institute.accountStatus}
                      </span>
                      {detail.website && (
                        <span className={`rounded-full border px-2.5 py-0.5 text-[11px] font-bold capitalize ${statusPillClass(detail.website.status)}`}>
                          Website: {detail.website.status.replace(/_/g, ' ')}
                        </span>
                      )}
                    </div>
                    <h2 className="mt-2 text-xl font-black sm:text-2xl">{detail.institute.displayName}</h2>
                    <p className="mt-1 text-xs text-purple-100/85">
                      Login ID: <span className="font-mono font-bold">{detail.institute.loginId}</span>
                      {detail.institute.instituteCode ? ` · Code: ${detail.institute.instituteCode}` : ''}
                      {detail.institute.registrationNumber ? ` · Reg: ${detail.institute.registrationNumber}` : ''}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {detail.website?.slug && detail.website.status === 'active' && (() => {
                      const hasLiveCustomDomain = Boolean(
                        detail.website.customDomain && detail.website.customDomainStatus === 'active',
                      );
                      const siteHref = hasLiveCustomDomain
                        ? `https://${detail.website.customDomain}`
                        : `/i/${detail.website.slug}`;
                      const siteLabel = hasLiveCustomDomain
                        ? detail.website.customDomain
                        : `/i/${detail.website.slug}`;
                      return (
                        <a
                          href={siteHref}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 rounded-xl bg-white/15 px-3 py-2 text-xs font-bold text-white hover:bg-white/25"
                        >
                          <Globe className="h-3.5 w-3.5" />
                          {siteLabel}
                          <ExternalLink className="h-3 w-3" />
                        </a>
                      );
                    })()}
                    <button
                      type="button"
                      onClick={() => void loadDetail(detail.institute.id)}
                      disabled={loadingDetail}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-white px-3 py-2 text-xs font-bold text-eltnoy-navy-900 hover:bg-purple-50"
                    >
                      <RefreshCw className={`h-3.5 w-3.5 ${loadingDetail ? 'animate-spin' : ''}`} />
                      Sync
                    </button>
                  </div>
                </div>

                <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-5">
                  <div className="rounded-xl bg-white/10 p-3">
                    <p className="text-[10px] font-bold uppercase text-purple-200">Wallet Balance</p>
                    <p className="mt-1 text-base font-black">{formatInr(detail.wallet.balancePaise)}</p>
                  </div>
                  <div className="rounded-xl bg-white/10 p-3">
                    <p className="text-[10px] font-bold uppercase text-purple-200">Available</p>
                    <p className="mt-1 text-base font-black">{formatInr(detail.wallet.availablePaise)}</p>
                  </div>
                  <div className="rounded-xl bg-white/10 p-3">
                    <p className="text-[10px] font-bold uppercase text-purple-200">NGO Donations</p>
                    <p className="mt-1 text-base font-black">{formatInr(detail.ngo.donationsTotalPaise)}</p>
                  </div>
                  <div className="rounded-xl bg-white/10 p-3">
                    <p className="text-[10px] font-bold uppercase text-purple-200">Exams &amp; Forms</p>
                    <p className="mt-1 text-base font-black">{detail.exams.length} · {detail.forms.length}</p>
                  </div>
                  <div className="rounded-xl bg-white/10 p-3">
                    <p className="text-[10px] font-bold uppercase text-purple-200">Public Notices</p>
                    <p className="mt-1 text-base font-black">{detail.notices.length}</p>
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap gap-2 rounded-2xl border border-slate-200 bg-white p-2 shadow-sm">
                {([
                  { id: 'overview', label: 'Overview & Approvals', icon: ShieldCheck, badge: (detail.institute.accountStatus === 'pending' ? 1 : 0) + (detail.website?.status === 'pending_approval' ? 1 : 0) },
                  { id: 'exams-forms-papers', label: 'Exams, Forms & Papers', icon: BookOpen, badge: detail.exams.filter((e) => e.lifecycleStatus === 'pending_approval').length + detail.forms.filter((f) => f.status === 'pending').length + (detail.examApplications ?? []).filter((a) => a.status === 'submitted' || a.status === 'under_review').length },
                  { id: 'wallet', label: 'Wallet, Credit & Withdrawals', icon: Wallet, badge: detail.wallet.withdrawals.filter((w) => w.status === 'pending' || w.status === 'approved').length },
                  { id: 'ngo', label: detail.ngo.isNgo ? 'NGO & Donations' : 'NGO / Donations', icon: HeartHandshake, badge: detail.ngo.pendingDonationsCount > 0 ? detail.ngo.pendingDonationsCount : detail.ngo.donationsCount },
                  { id: 'notices', label: 'Public Notices', icon: Bell, badge: detail.notices.length },
                ] as const).map((t) => {
                  const Icon = t.icon;
                  const active = activeSubTab === t.id;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setActiveSubTab(t.id)}
                      className={`inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-bold transition ${
                        active ? 'bg-brand-700 text-white shadow-sm' : 'text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      <Icon className="h-4 w-4" />
                      {t.label}
                      {t.badge > 0 && (
                        <span className={`rounded-full px-1.5 py-0.5 text-[10px] font-black ${active ? 'bg-white/20 text-white' : 'bg-slate-200 text-slate-800'}`}>
                          {t.badge}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>

              {activeSubTab === 'overview' && (
                <div className="grid gap-5 lg:grid-cols-2">
                  <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                    <h3 className="text-base font-extrabold text-eltnoy-navy-800">Organisation Profile &amp; Account Approval</h3>
                    <dl className="mt-4 space-y-2.5 text-sm">
                      <div className="flex justify-between gap-3 border-b border-slate-100 pb-2">
                        <dt className="text-slate-500">Contact Email</dt>
                        <dd className="font-semibold text-slate-900">{detail.institute.contactEmail || '—'}</dd>
                      </div>
                      <div className="flex justify-between gap-3 border-b border-slate-100 pb-2">
                        <dt className="text-slate-500">Registration No.</dt>
                        <dd className="font-mono font-semibold text-slate-900">{detail.institute.registrationNumber || '—'}</dd>
                      </div>
                      <div className="flex justify-between gap-3 border-b border-slate-100 pb-2">
                        <dt className="text-slate-500">Verification</dt>
                        <dd className="font-semibold capitalize text-slate-900">{detail.institute.verificationStatus}</dd>
                      </div>
                      <div className="flex justify-between gap-3 border-b border-slate-100 pb-2">
                        <dt className="text-slate-500">Joined On</dt>
                        <dd className="font-semibold text-slate-900">{formatDate(detail.institute.createdAt)}</dd>
                      </div>
                      <div className="pt-1">
                        <dt className="text-slate-500">Registered Address</dt>
                        <dd className="mt-1 font-medium text-slate-800">{detail.institute.registeredAddress || '—'}</dd>
                      </div>
                    </dl>

                    {detail.institute.accountStatus === 'pending' && (
                      <div className="mt-5 rounded-xl border border-amber-200 bg-amber-50 p-4">
                        <p className="text-xs font-extrabold uppercase tracking-wide text-amber-900">Pending Account Approval</p>
                        <textarea
                          rows={2}
                          value={accountReason}
                          onChange={(e) => setAccountReason(e.target.value)}
                          placeholder="Enter approval or rejection reason (min 10 characters)…"
                          className="mt-2 w-full rounded-lg border border-amber-300 bg-white px-3 py-2 text-sm"
                        />
                        <div className="mt-3 flex flex-wrap gap-2">
                          <button
                            type="button"
                            disabled={busyKey !== null}
                            onClick={() => decideInstituteAccount('approved')}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3.5 py-2 text-xs font-bold text-white hover:bg-emerald-600 disabled:opacity-50"
                          >
                            <CheckCircle2 className="h-4 w-4" /> Approve Organisation
                          </button>
                          <button
                            type="button"
                            disabled={busyKey !== null}
                            onClick={() => decideInstituteAccount('rejected')}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-rose-300 bg-white px-3.5 py-2 text-xs font-bold text-rose-700 hover:bg-rose-50 disabled:opacity-50"
                          >
                            <XCircle className="h-4 w-4" /> Reject Organisation
                          </button>
                        </div>
                      </div>
                    )}
                  </div>

                  <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                    <h3 className="text-base font-extrabold text-eltnoy-navy-800">Website Status &amp; Controls</h3>
                    {!detail.website ? (
                      <p className="mt-3 text-sm text-slate-500">This organisation has not created a website yet.</p>
                    ) : (
                      <>
                        <dl className="mt-4 space-y-2.5 text-sm">
                          <div className="flex justify-between gap-3 border-b border-slate-100 pb-2">
                            <dt className="text-slate-500">Live Slug</dt>
                            <dd className="font-mono font-bold text-slate-900">{detail.website.slug ? `/i/${detail.website.slug}` : 'Not assigned'}</dd>
                          </div>
                          {detail.website.requestedSlug && (
                            <div className="flex justify-between gap-3 border-b border-slate-100 pb-2">
                              <dt className="text-slate-500">Requested Slug</dt>
                              <dd className="font-mono font-bold text-amber-800">/i/{detail.website.requestedSlug}</dd>
                            </div>
                          )}
                          <div className="flex justify-between gap-3 border-b border-slate-100 pb-2">
                            <dt className="text-slate-500">Template</dt>
                            <dd className="font-semibold capitalize text-slate-900">{detail.website.siteTemplate}</dd>
                          </div>
                          <div className="flex justify-between gap-3 border-b border-slate-100 pb-2">
                            <dt className="text-slate-500">Custom Domain</dt>
                            <dd className="font-semibold text-slate-900">{detail.website.customDomain || 'None'} ({detail.website.customDomainStatus})</dd>
                          </div>
                          <div className="flex justify-between gap-3 border-b border-slate-100 pb-2">
                            <dt className="text-slate-500">White-Label Branding</dt>
                            <dd className="font-semibold text-slate-900">{detail.website.brandingRemoved ? 'Removed' : detail.website.brandingRemovalStatus}</dd>
                          </div>
                        </dl>

                        <div className="mt-4 space-y-2.5 rounded-xl border border-slate-200 bg-slate-50 p-3.5">
                          <input
                            type="text"
                            value={websiteReason}
                            onChange={(e) => setWebsiteReason(e.target.value)}
                            placeholder="Reason (required for Reject / Suspend / Restore, min 10 chars)"
                            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"
                          />
                          <div className="flex flex-wrap gap-2">
                            {(detail.website.status === 'pending_approval' || (detail.website.status === 'active' && detail.website.requestedSlug)) && (
                              <>
                                <button
                                  type="button"
                                  disabled={busyKey !== null}
                                  onClick={() => decideWebsite('approve')}
                                  className="rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-bold text-white hover:bg-emerald-600 disabled:opacity-50"
                                >
                                  Approve Website
                                </button>
                                <button
                                  type="button"
                                  disabled={busyKey !== null}
                                  onClick={() => decideWebsite('reject')}
                                  className="rounded-lg border border-rose-300 bg-white px-3 py-1.5 text-xs font-bold text-rose-700 hover:bg-rose-50 disabled:opacity-50"
                                >
                                  Reject Website
                                </button>
                              </>
                            )}
                            {detail.website.status === 'active' && (
                              <button
                                type="button"
                                disabled={busyKey !== null}
                                onClick={() => decideWebsite('suspend')}
                                className="rounded-lg border border-amber-400 bg-amber-50 px-3 py-1.5 text-xs font-bold text-amber-900 hover:bg-amber-100 disabled:opacity-50"
                              >
                                Suspend Website
                              </button>
                            )}
                            {detail.website.status === 'suspended' && (
                              <button
                                type="button"
                                disabled={busyKey !== null}
                                onClick={() => decideWebsite('restore')}
                                className="rounded-lg bg-brand-700 px-3 py-1.5 text-xs font-bold text-white hover:bg-brand-600 disabled:opacity-50"
                              >
                                Restore Website
                              </button>
                            )}
                          </div>
                        </div>
                      </>
                    )}
                  </div>

                  {detail.website && (() => {
                    const resolved = resolvePortalControls({ portalControls: detail.website.portalControls });
                    const formMeta: Array<[keyof BuilderPortalFormToggles, string]> = [
                      ['scholarship', 'Scholarship Form'],
                      ['freeEducation', 'Free Education'],
                      ['membership', 'Become a Member'],
                      ['volunteer', 'Volunteer Form'],
                      ['job', 'Job / Recruitment'],
                      ['internship', 'Internship Form'],
                      ['partnership', 'Partnership & MoU'],
                      ['donation', 'Online Donation'],
                    ];
                    const feeMeta: Array<[keyof BuilderPortalFeesConfig, string, string]> = [
                      ['scholarshipFeeInr', 'Scholarship Fee', '₹400 (Default)'],
                      ['membershipFeeInr', 'Membership Fee', 'Category Default'],
                      ['volunteerFeeInr', 'Volunteer Fee', '₹500 (Default)'],
                      ['partnershipFeeInr', 'Partnership Fee', '₹5,000 (Default)'],
                      ['collaborationFeeInr', 'Collaboration Fee', '₹1,000 (Default)'],
                      ['jobFeeInr', 'Job / Recruitment Fee', '₹0 (Default)'],
                    ];
                    const startEditControls = () => {
                      setEditDisplayName(detail.website?.title || detail.institute.displayName || '');
                      setEditRegNumber(detail.institute.registrationNumber || '');
                      setEditForms({ ...resolved.forms });
                      setEditFees(Object.fromEntries(feeMeta.map(([k]) => [k, typeof resolved.fees[k] === 'number' ? String(resolved.fees[k]) : ''])));
                      setEditClosedNotice(resolved.closedNotice);
                      setEditingControls(true);
                    };
                    const saveAdminControls = () => {
                      const nextFees: BuilderPortalFeesConfig = {};
                      for (const [key] of feeMeta) {
                        const raw = (editFees[key] ?? '').trim();
                        if (raw !== '') {
                          const parsed = Number(raw);
                          if (!Number.isFinite(parsed) || parsed < 0 || parsed > 1_000_000) {
                            setBanner({ kind: 'error', text: `Invalid rupee fee entered for ${key}.` });
                            return;
                          }
                          nextFees[key] = Math.round(parsed);
                        }
                      }
                      if (editDisplayName.trim().length < 2) {
                        setBanner({ kind: 'error', text: 'Organisation / Website Name must be at least 2 characters.' });
                        return;
                      }
                      void runAction('admin-website-controls', async () => {
                        await apiRequest(`/api/admin/institutes/${encodeURIComponent(detail.institute.id)}/website-controls`, {
                          method: 'PUT',
                          body: JSON.stringify({
                            displayName: editDisplayName.trim(),
                            registrationNumber: editRegNumber.trim(),
                            portalControls: {
                              forms: editForms,
                              fees: nextFees,
                              closedNotice: editClosedNotice.trim() || DEFAULT_PORTAL_CONTROLS.closedNotice,
                            },
                          }),
                        });
                        setEditingControls(false);
                        return 'Organisation identity, forms & fees updated and published live!';
                      });
                    };
                    const handleAdminLogoUpload = async (file: File | undefined) => {
                      if (!file) return;
                      if (!['image/png', 'image/jpeg'].includes(file.type)) {
                        setBanner({ kind: 'error', text: 'Choose a PNG or JPG logo image.' });
                        return;
                      }
                      if (file.size > 5 * 1024 * 1024) {
                        setBanner({ kind: 'error', text: 'Logo image must be under 5 MB.' });
                        return;
                      }
                      setLogoUploading(true);
                      try {
                        const res = await fetch(`/api/admin/websites/${encodeURIComponent(detail.institute.id)}/media?kind=logo`, {
                          method: 'POST',
                          credentials: 'include',
                          headers: { 'Content-Type': 'application/octet-stream' },
                          body: file,
                        });
                        const body = await res.json().catch(() => ({})) as { error?: string };
                        if (!res.ok) throw new Error(body.error || `Logo upload failed (${res.status}).`);
                        setBanner({ kind: 'success', text: 'Organization logo updated live!' });
                        await loadDetail(detail.institute.id);
                        await loadDirectory();
                      } catch (err) {
                        setBanner({ kind: 'error', text: err instanceof Error ? err.message : 'Logo upload failed.' });
                      } finally {
                        setLogoUploading(false);
                      }
                    };
                    const handleAdminLogoRemove = (mediaId: string) => {
                      if (!window.confirm('Remove this organisation logo from the live website?')) return;
                      void runAction('admin-logo-remove', async () => {
                        await apiRequest(`/api/admin/websites/${encodeURIComponent(detail.institute.id)}/media/${encodeURIComponent(mediaId)}/remove`, {
                          method: 'POST',
                          body: '{}',
                        });
                        return 'Organization logo removed.';
                      });
                    };
                    return (
                      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm lg:col-span-2">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <h3 className="flex items-center gap-2 text-base font-extrabold text-eltnoy-navy-800">
                              <ToggleRight className="h-5 w-5 text-brand-700" /> Client Website Controls — Forms, Fees &amp; Locked Identity
                            </h3>
                            <p className="mt-0.5 text-xs text-slate-500">
                              Super Admin can directly edit locked identity fields (Logo, Name, Registration No.) and override any live form or fee right here.
                            </p>
                          </div>
                          <div className="flex flex-wrap items-center gap-2">
                            {(detail.website.contentUpdatedAt || detail.website.updatedAt) && (
                              <span className="rounded-full bg-slate-100 px-3 py-1 text-[11px] font-semibold text-slate-600">
                                Updated {dateTimeText(detail.website.contentUpdatedAt || detail.website.updatedAt)}
                              </span>
                            )}
                            {!editingControls ? (
                              <button
                                type="button"
                                onClick={startEditControls}
                                className="inline-flex items-center gap-1.5 rounded-lg bg-brand-700 px-3 py-1.5 text-xs font-bold text-white hover:bg-brand-600"
                              >
                                <Pencil className="h-3.5 w-3.5" /> Edit Identity, Forms &amp; Fees
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setEditingControls(false)}
                                className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-50"
                              >
                                Cancel
                              </button>
                            )}
                          </div>
                        </div>

                        {/* Locked Identity Strip (Super Admin Editable) */}
                        <div className="mt-4 grid gap-3 rounded-xl border border-amber-200 bg-amber-50/60 p-3.5 sm:grid-cols-3">
                          <div className="flex items-center gap-3">
                            {detail.website.logoMediaId ? (
                              <img
                                src={`/api/admin/websites/${encodeURIComponent(detail.institute.id)}/media/${encodeURIComponent(detail.website.logoMediaId)}/content`}
                                alt="Organisation logo"
                                className="h-12 w-12 shrink-0 rounded-lg border border-amber-200 bg-white object-contain p-0.5"
                              />
                            ) : (
                              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg border border-amber-200 bg-white text-[10px] font-black text-amber-800">
                                NO LOGO
                              </div>
                            )}
                            <div className="min-w-0 flex-1">
                              <p className="flex items-center gap-1 text-[11px] font-bold uppercase tracking-wide text-amber-800">
                                <Lock className="h-3 w-3" /> Logo (Super Admin)
                              </p>
                              <div className="mt-1 flex flex-wrap items-center gap-1.5">
                                <label className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-amber-300 bg-white px-2 py-1 text-[11px] font-bold text-amber-900 hover:bg-amber-100">
                                  <Upload className="h-3 w-3" />
                                  {logoUploading ? 'Uploading…' : detail.website.logoMediaId ? 'Replace' : 'Upload'}
                                  <input
                                    type="file"
                                    accept="image/png,image/jpeg,.png,.jpg,.jpeg"
                                    className="sr-only"
                                    disabled={logoUploading}
                                    onChange={(e) => {
                                      const f = e.target.files?.[0];
                                      e.target.value = '';
                                      void handleAdminLogoUpload(f);
                                    }}
                                  />
                                </label>
                                {detail.website.logoMediaId && (
                                  <button
                                    type="button"
                                    disabled={busyKey !== null}
                                    onClick={() => handleAdminLogoRemove(detail.website!.logoMediaId!)}
                                    className="inline-flex items-center gap-1 rounded-md border border-rose-200 bg-white px-2 py-1 text-[11px] font-bold text-rose-700 hover:bg-rose-50 disabled:opacity-50"
                                  >
                                    <Trash2 className="h-3 w-3" /> Remove
                                  </button>
                                )}
                              </div>
                            </div>
                          </div>
                          <div className="min-w-0">
                            <p className="flex items-center gap-1 text-[11px] font-bold uppercase tracking-wide text-amber-800">
                              <Lock className="h-3 w-3" /> Organisation / Website Name
                            </p>
                            {editingControls ? (
                              <input
                                type="text"
                                maxLength={160}
                                value={editDisplayName}
                                onChange={(e) => setEditDisplayName(e.target.value)}
                                className="mt-1 w-full rounded-lg border border-amber-300 bg-white px-2.5 py-1.5 text-xs font-bold text-slate-900"
                              />
                            ) : (
                              <p className="mt-0.5 truncate text-sm font-extrabold text-slate-900">
                                {detail.website.title || detail.institute.displayName}
                              </p>
                            )}
                          </div>
                          <div className="min-w-0">
                            <p className="flex items-center gap-1 text-[11px] font-bold uppercase tracking-wide text-amber-800">
                              <Lock className="h-3 w-3" /> Registration Number
                            </p>
                            {editingControls ? (
                              <input
                                type="text"
                                maxLength={80}
                                value={editRegNumber}
                                onChange={(e) => setEditRegNumber(e.target.value)}
                                placeholder="e.g. GI/NGO/2024/MP/01786"
                                className="mt-1 w-full rounded-lg border border-amber-300 bg-white px-2.5 py-1.5 font-mono text-xs font-bold text-slate-900"
                              />
                            ) : (
                              <p className="mt-0.5 truncate font-mono text-sm font-bold text-slate-900">
                                {detail.institute.registrationNumber || '—'}
                              </p>
                            )}
                          </div>
                        </div>

                        <div className="mt-4 grid gap-4 lg:grid-cols-2">
                          {/* 8 Public Form Toggles */}
                          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
                            <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-600">Public Forms Open / Closed Status</h4>
                            <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
                              {formMeta.map(([key, label]) => {
                                const isOpen = editingControls ? editForms[key] !== false : resolved.forms[key] !== false;
                                return editingControls ? (
                                  <label
                                    key={key}
                                    className={`flex cursor-pointer items-center justify-between gap-2 rounded-lg border px-3 py-2 text-xs ${isOpen ? 'border-emerald-200 bg-emerald-50/40' : 'border-rose-200 bg-rose-50/50'}`}
                                  >
                                    <span className="font-semibold text-slate-800">{label}</span>
                                    <span className="flex items-center gap-1.5">
                                      <span className={`rounded-full px-2 py-0.5 text-[10px] font-black uppercase ${isOpen ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-800'}`}>
                                        {isOpen ? 'Open' : 'Closed'}
                                      </span>
                                      <input
                                        type="checkbox"
                                        checked={isOpen}
                                        onChange={(e) => setEditForms((prev) => ({ ...prev, [key]: e.target.checked }))}
                                        className="h-4 w-4 accent-emerald-600"
                                      />
                                    </span>
                                  </label>
                                ) : (
                                  <div key={key} className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs">
                                    <span className="font-semibold text-slate-800">{label}</span>
                                    <span className={`rounded-full px-2 py-0.5 text-[10px] font-black uppercase ${isOpen ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-800'}`}>
                                      {isOpen ? 'Open' : 'Closed'}
                                    </span>
                                  </div>
                                );
                              })}
                            </div>
                            {editingControls ? (
                              <label className="mt-3 block text-[11px] font-bold text-slate-700">
                                Custom Closed-Form Notice
                                <textarea
                                  rows={2}
                                  maxLength={400}
                                  value={editClosedNotice}
                                  onChange={(e) => setEditClosedNotice(e.target.value)}
                                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-800"
                                />
                              </label>
                            ) : (
                              <p className="mt-3 rounded-lg border border-slate-200 bg-white px-3 py-2 text-[11px] text-slate-600">
                                <strong className="text-slate-800">Closed-Form Notice:</strong> {resolved.closedNotice}
                              </p>
                            )}
                          </div>

                          {/* 6 Form Fees */}
                          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
                            <h4 className="flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-slate-600">
                              <IndianRupee className="h-3.5 w-3.5 text-brand-700" /> Active Public Form Fees (Override ₹)
                            </h4>
                            <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
                              {feeMeta.map(([key, label, fallback]) => {
                                const custom = resolved.fees[key];
                                const hasCustom = typeof custom === 'number';
                                return editingControls ? (
                                  <label key={key} className="block rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs">
                                    <span className="font-semibold text-slate-800">{label}</span>
                                    <input
                                      type="number"
                                      min={0}
                                      max={1000000}
                                      step={1}
                                      value={editFees[key] ?? ''}
                                      onChange={(e) => setEditFees((prev) => ({ ...prev, [key]: e.target.value }))}
                                      placeholder={fallback}
                                      className="mt-1 w-full rounded-md border border-slate-300 px-2 py-1 font-mono text-xs font-bold text-slate-900"
                                    />
                                  </label>
                                ) : (
                                  <div key={key} className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs">
                                    <span className="font-semibold text-slate-800">{label}</span>
                                    <span className={`font-mono font-extrabold ${hasCustom ? 'text-brand-800' : 'text-slate-500'}`}>
                                      {hasCustom ? (custom === 0 ? '₹0 (Free)' : `₹${custom.toLocaleString('en-IN')}`) : fallback}
                                    </span>
                                  </div>
                                );
                              })}
                            </div>
                            {editingControls && (
                              <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
                                <button
                                  type="button"
                                  onClick={() => setEditFees(Object.fromEntries(feeMeta.map(([k]) => [k, ''])))}
                                  className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-50"
                                >
                                  <RotateCcw className="h-3.5 w-3.5" /> Reset Default Fees
                                </button>
                                <button
                                  type="button"
                                  disabled={busyKey !== null}
                                  onClick={saveAdminControls}
                                  className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-4 py-2 text-xs font-extrabold text-white shadow-sm hover:bg-emerald-600 disabled:opacity-50"
                                >
                                  <CheckCircle2 className="h-4 w-4" /> {busyKey === 'admin-website-controls' ? 'Publishing…' : 'Save & Publish Live'}
                                </button>
                              </div>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })()}
                </div>
              )}

              {activeSubTab === 'exams-forms-papers' && (
                <div className="space-y-5">
                  <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                    <h3 className="flex items-center gap-2 text-base font-extrabold text-eltnoy-navy-800">
                      <ClipboardList className="h-5 w-5 text-brand-700" /> Organisation Examinations ({detail.exams.length})
                    </h3>
                    {detail.exams.length === 0 ? (
                      <p className="mt-3 text-sm text-slate-500">No examinations created by this organisation yet.</p>
                    ) : (
                      <div className="mt-4 space-y-3">
                        {detail.exams.map((exam) => {
                          const appsForExam = (detail.examApplications ?? []).filter((a) => a.examCode.toUpperCase() === exam.examCode.toUpperCase());
                          const pendingForExam = appsForExam.filter((a) => a.status === 'submitted' || a.status === 'under_review').length;
                          return (
                          <article key={exam.id} className="rounded-xl border border-slate-200 p-4">
                            <div className="flex flex-wrap items-start justify-between gap-3">
                              <div>
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="rounded bg-slate-100 px-2 py-0.5 font-mono text-xs font-bold text-slate-800">{exam.examCode}</span>
                                  <h4 className="font-bold text-slate-900">{exam.title}</h4>
                                  <button
                                    type="button"
                                    onClick={() => setAppExamFilter(exam.examCode)}
                                    className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold transition ${pendingForExam > 0 ? 'bg-amber-100 text-amber-900 hover:bg-amber-200' : 'bg-brand-50 text-brand-800 hover:bg-brand-100'}`}
                                  >
                                    {appsForExam.length} Form{appsForExam.length === 1 ? '' : 's'}{pendingForExam > 0 ? ` · ${pendingForExam} Pending` : ''}
                                  </button>
                                </div>
                                <p className="mt-1 text-xs text-slate-500">
                                  {exam.category} · {exam.mode} · Exam: {formatDate(exam.examDate)} · Duration: {exam.durationMinutes} min · Fee: {formatInr(exam.feePaise)}
                                </p>
                              </div>
                              <span className={`rounded-full border px-2.5 py-0.5 text-xs font-bold capitalize ${statusPillClass(exam.lifecycleStatus)}`}>
                                {exam.lifecycleStatus.replace(/_/g, ' ')}
                              </span>
                            </div>
                            <div className="mt-3 flex flex-wrap items-center gap-2">
                              {exam.lifecycleStatus === 'pending_approval' && (
                                <>
                                  <button
                                    type="button"
                                    disabled={busyKey !== null}
                                    onClick={() => decideExam(exam.id, 'approve')}
                                    className="rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-bold text-white hover:bg-emerald-600 disabled:opacity-50"
                                  >
                                    Approve Exam
                                  </button>
                                  <input
                                    type="text"
                                    value={examReturnReason[exam.id] ?? ''}
                                    onChange={(e) => setExamReturnReason((prev) => ({ ...prev, [exam.id]: e.target.value }))}
                                    placeholder="Reason for changes…"
                                    className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                                  />
                                  <button
                                    type="button"
                                    disabled={busyKey !== null}
                                    onClick={() => decideExam(exam.id, 'request_changes')}
                                    className="rounded-lg border border-rose-300 px-3 py-1.5 text-xs font-bold text-rose-700 hover:bg-rose-50 disabled:opacity-50"
                                  >
                                    Request Changes
                                  </button>
                                </>
                              )}
                              {exam.lifecycleStatus === 'approved' && (
                                <button
                                  type="button"
                                  disabled={busyKey !== null}
                                  onClick={() => decideExam(exam.id, 'publish')}
                                  className="rounded-lg bg-brand-700 px-3 py-1.5 text-xs font-bold text-white hover:bg-brand-600 disabled:opacity-50"
                                >
                                  Publish Live
                                </button>
                              )}
                              {exam.lifecycleStatus === 'published' && (
                                <button
                                  type="button"
                                  disabled={busyKey !== null}
                                  onClick={() => decideExam(exam.id, 'unpublish')}
                                  className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                                >
                                  Unpublish
                                </button>
                              )}
                            </div>
                          </article>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  {/* Candidate Exam Applications Review (directly inside 360° Hub) */}
                  {(() => {
                    const allApps = detail.examApplications ?? [];
                    const pendingCount = allApps.filter((a) => a.status === 'submitted' || a.status === 'under_review').length;
                    const approvedCount = allApps.filter((a) => a.status === 'approved').length;
                    const rejectedCount = allApps.filter((a) => a.status === 'rejected').length;
                    const filteredApps = allApps.filter((a) => {
                      if (appExamFilter !== 'all' && a.examCode.toUpperCase() !== appExamFilter.toUpperCase()) return false;
                      if (appStatusFilter === 'pending') return a.status === 'submitted' || a.status === 'under_review';
                      if (appStatusFilter === 'approved') return a.status === 'approved';
                      if (appStatusFilter === 'rejected') return a.status === 'rejected';
                      return true;
                    });
                    return (
                      <div className="rounded-2xl border-2 border-brand-200 bg-white p-5 shadow-sm">
                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <div>
                            <h3 className="flex items-center gap-2 text-base font-extrabold text-eltnoy-navy-800">
                              <Users className="h-5 w-5 text-brand-700" /> Candidate Exam Applications Review ({allApps.length})
                            </h3>
                            <p className="mt-0.5 text-xs text-slate-500">
                              Students who filled forms for this institute&apos;s exams — approve or reject directly here.
                            </p>
                          </div>
                          <div className="flex flex-wrap items-center gap-2">
                            <select
                              value={appExamFilter}
                              onChange={(e) => setAppExamFilter(e.target.value)}
                              className="rounded-xl border border-slate-300 bg-slate-50 px-3 py-1.5 text-xs font-bold text-slate-700"
                            >
                              <option value="all">All Exams ({allApps.length})</option>
                              {detail.exams.map((ex) => (
                                <option key={ex.id} value={ex.examCode}>
                                  {ex.examCode} — {ex.title}
                                </option>
                              ))}
                            </select>
                            <div className="flex rounded-xl bg-slate-100 p-0.5 text-[11px] font-bold">
                              {([
                                ['all', `All (${allApps.length})`],
                                ['pending', `Pending (${pendingCount})`],
                                ['approved', `Approved (${approvedCount})`],
                                ['rejected', `Rejected (${rejectedCount})`],
                              ] as const).map(([key, label]) => (
                                <button
                                  key={key}
                                  type="button"
                                  onClick={() => setAppStatusFilter(key)}
                                  className={`rounded-lg px-2.5 py-1 transition ${appStatusFilter === key ? 'bg-brand-700 text-white shadow-2xs' : 'text-slate-600 hover:text-slate-900'}`}
                                >
                                  {label}
                                </button>
                              ))}
                            </div>
                          </div>
                        </div>

                        {filteredApps.length === 0 ? (
                          <p className="mt-4 rounded-xl border border-dashed border-slate-200 bg-slate-50 p-5 text-center text-sm text-slate-500">
                            {allApps.length === 0
                              ? 'No student has submitted an exam form for this organisation yet.'
                              : 'No applications match the selected exam/status filter.'}
                          </p>
                        ) : (
                          <div className="mt-4 space-y-3">
                            {filteredApps.map((app) => (
                              <article key={app.id} className="rounded-xl border border-slate-200 bg-slate-50/50 p-4">
                                <div className="flex flex-wrap items-start justify-between gap-3">
                                  <div className="space-y-1">
                                    <div className="flex flex-wrap items-center gap-2">
                                      <span className="rounded bg-brand-100 px-2 py-0.5 font-mono text-xs font-black text-brand-900">
                                        {app.applicationNumber}
                                      </span>
                                      <span className="rounded bg-slate-200 px-2 py-0.5 font-mono text-[11px] font-bold text-slate-800">
                                        {app.examCode}
                                      </span>
                                      <h4 className="text-sm font-extrabold text-slate-900 uppercase">{app.candidateName}</h4>
                                      {app.category && (
                                        <span className="rounded-full bg-indigo-50 px-2 py-0.5 text-[10px] font-bold text-indigo-800">{app.category}</span>
                                      )}
                                      <span className="rounded-full bg-purple-100 px-2 py-0.5 text-[10px] font-bold text-purple-900">
                                        Paper: {app.languageMedium}
                                      </span>
                                    </div>
                                    <p className="text-xs text-slate-600">
                                      Father: <strong>{app.fatherName || '—'}</strong> · Mobile: <strong>{app.phone || '—'}</strong> · Email: <strong>{app.email || '—'}</strong>
                                    </p>
                                    <p className="text-[11px] text-slate-500">
                                      Center: {app.firstCityPreference || '—'}{app.secondCityPreference ? ` / ${app.secondCityPreference}` : ''} · Fee: <strong>{app.feeStatus === 'waived_nil' ? `₹0 (Coupon ${app.couponCode})` : app.feePayablePaise > 0 ? formatInr(app.feePayablePaise) : 'Free / ₹0'}</strong>{app.utrNumber ? ` · UTR: ${app.utrNumber}` : ''} · Submitted: {formatDate(app.createdAt)}
                                    </p>
                                  </div>
                                  <div className="flex flex-col items-end gap-2">
                                    <div className="flex items-center gap-1.5">
                                      {(app.feePayablePaise > 0 && app.feeStatus !== 'waived_nil') && (
                                        <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
                                          Paid {formatInr(app.feePayablePaise)}
                                        </span>
                                      )}
                                      <span className={`rounded-full border px-2.5 py-0.5 text-xs font-bold capitalize ${statusPillClass(app.status)}`}>
                                        {app.status.replace(/_/g, ' ')}
                                      </span>
                                    </div>
                                    <div className="flex flex-wrap items-center gap-2">
                                      <button
                                        type="button"
                                        onClick={() => openReviewModal({ kind: 'exam', app })}
                                        className="inline-flex items-center gap-1 rounded-lg border border-brand-300 bg-brand-50 px-3 py-1.5 text-xs font-bold text-brand-800 hover:bg-brand-100"
                                      >
                                        <Eye className="h-3.5 w-3.5" /> Review Form
                                      </button>
                                      {app.status !== 'approved' && (
                                        <button
                                          type="button"
                                          disabled={busyKey !== null}
                                          onClick={() => (app.feePayablePaise > 0 && app.feeStatus !== 'waived_nil') ? openReviewModal({ kind: 'exam', app }) : decideExamApplication(app.id, 'approved', app.candidateName)}
                                          className="inline-flex items-center gap-1 rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-bold text-white hover:bg-emerald-600 disabled:opacity-50"
                                        >
                                          <CheckCircle2 className="h-3.5 w-3.5" /> {(app.feePayablePaise > 0 && app.feeStatus !== 'waived_nil') ? 'Verify & Approve' : 'Approve'}
                                        </button>
                                      )}
                                      {app.status !== 'rejected' && (
                                        <button
                                          type="button"
                                          disabled={busyKey !== null}
                                          onClick={() => decideExamApplication(app.id, 'rejected', app.candidateName)}
                                          className="inline-flex items-center gap-1 rounded-lg border border-rose-300 bg-white px-3 py-1.5 text-xs font-bold text-rose-700 hover:bg-rose-50 disabled:opacity-50"
                                        >
                                          <XCircle className="h-3.5 w-3.5" /> Reject
                                        </button>
                                      )}
                                    </div>
                                  </div>
                                </div>
                              </article>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })()}

                  <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                    <h3 className="flex items-center gap-2 text-base font-extrabold text-eltnoy-navy-800">
                      <FileText className="h-5 w-5 text-brand-700" /> Organisation Forms &amp; Listings ({detail.forms.length})
                    </h3>
                    {detail.forms.length === 0 ? (
                      <p className="mt-3 text-sm text-slate-500">No forms submitted by this organisation.</p>
                    ) : (
                      <div className="mt-4 space-y-3">
                        {detail.forms.map((form) => (
                          <article key={form.id} className="rounded-xl border border-slate-200 p-4">
                            <div className="flex flex-wrap items-start justify-between gap-3">
                              <div>
                                <h4 className="font-bold text-slate-900">{form.title}</h4>
                                <p className="mt-0.5 text-xs text-slate-500">
                                  {form.formType === 'teacher_recruitment' ? 'Teacher Recruitment' : 'Exam Application'}
                                  {form.applicationDeadline ? ` · Deadline: ${formatDate(form.applicationDeadline)}` : ''}
                                </p>
                              </div>
                              <span className={`rounded-full border px-2.5 py-0.5 text-xs font-bold capitalize ${statusPillClass(form.status)}`}>
                                {form.status}
                              </span>
                            </div>
                            <p className="mt-2 text-sm text-slate-600">{form.description}</p>
                            <p className="mt-1 text-xs text-slate-500">Eligibility: {form.eligibility}</p>
                            {form.status === 'pending' && (
                              <div className="mt-3 flex gap-2">
                                <button
                                  type="button"
                                  disabled={busyKey !== null}
                                  onClick={() => decideForm(form.id, 'approved')}
                                  className="rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-bold text-white hover:bg-emerald-600 disabled:opacity-50"
                                >
                                  Approve &amp; Publish Form
                                </button>
                                <button
                                  type="button"
                                  disabled={busyKey !== null}
                                  onClick={() => decideForm(form.id, 'rejected')}
                                  className="rounded-lg border border-rose-300 px-3 py-1.5 text-xs font-bold text-rose-700 hover:bg-rose-50 disabled:opacity-50"
                                >
                                  Reject Form
                                </button>
                              </div>
                            )}
                          </article>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                    <h3 className="flex items-center gap-2 text-base font-extrabold text-eltnoy-navy-800">
                      <BookOpen className="h-5 w-5 text-brand-700" /> Question Bank &amp; Question Papers
                    </h3>
                    <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-5">
                      {[
                        ['Total Questions', detail.papers.questionCounts.total, 'bg-slate-50 text-slate-900'],
                        ['Approved', detail.papers.questionCounts.approved, 'bg-emerald-50 text-emerald-800'],
                        ['In Review', detail.papers.questionCounts.in_review, 'bg-amber-50 text-amber-800'],
                        ['Draft', detail.papers.questionCounts.draft, 'bg-slate-50 text-slate-700'],
                        ['Rejected', detail.papers.questionCounts.rejected, 'bg-rose-50 text-rose-800'],
                      ].map(([label, val, tone]) => (
                        <div key={String(label)} className={`rounded-xl p-3 ${tone}`}>
                          <p className="text-[11px] font-bold">{label}</p>
                          <p className="mt-1 text-xl font-black">{val}</p>
                        </div>
                      ))}
                    </div>

                    <div className="mt-4 grid gap-4 md:grid-cols-2">
                      <div>
                        <h4 className="text-xs font-extrabold uppercase tracking-wide text-slate-500">Section Papers ({detail.papers.sectionPapers.length})</h4>
                        {detail.papers.sectionPapers.length === 0 ? (
                          <p className="mt-2 text-xs text-slate-500">No section papers created.</p>
                        ) : (
                          <ul className="mt-2 space-y-2">
                            {detail.papers.sectionPapers.map((p) => (
                              <li key={p.id} className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 p-2.5 text-xs">
                                <div>
                                  <p className="font-bold text-slate-900">{p.title}</p>
                                  <p className="text-slate-500">v{p.version} · {p.durationMinutes} min</p>
                                </div>
                                <span className={`rounded-full border px-2 py-0.5 text-[10px] font-bold capitalize ${statusPillClass(p.status)}`}>{p.status}</span>
                              </li>
                            ))}
                          </ul>
                        )}
                      </div>
                      <div>
                        <h4 className="text-xs font-extrabold uppercase tracking-wide text-slate-500">Generated Paper Versions ({detail.papers.paperVersions.length})</h4>
                        {detail.papers.paperVersions.length === 0 ? (
                          <p className="mt-2 text-xs text-slate-500">No generated paper versions.</p>
                        ) : (
                          <ul className="mt-2 space-y-2">
                            {detail.papers.paperVersions.map((pv) => (
                              <li key={pv.id} className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 p-2.5 text-xs">
                                <div>
                                  <p className="font-bold text-slate-900">{pv.title} (v{pv.version})</p>
                                  <p className="text-slate-500">{pv.questionCount} Qs · {pv.totalMarks} marks · {pv.durationMinutes} min</p>
                                </div>
                                <span className={`rounded-full border px-2 py-0.5 text-[10px] font-bold capitalize ${statusPillClass(pv.status)}`}>{pv.status}</span>
                              </li>
                            ))}
                          </ul>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {activeSubTab === 'wallet' && (
                <div className="space-y-5">
                  <div className="grid gap-3 sm:grid-cols-4">
                    <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4">
                      <p className="text-xs font-bold text-emerald-800">Total Credits</p>
                      <p className="mt-1 text-xl font-black text-emerald-950">{formatInr(detail.wallet.totalCreditsPaise)}</p>
                    </div>
                    <div className="rounded-xl border border-rose-200 bg-rose-50 p-4">
                      <p className="text-xs font-bold text-rose-800">Total Debits</p>
                      <p className="mt-1 text-xl font-black text-rose-950">{formatInr(detail.wallet.totalDebitsPaise)}</p>
                    </div>
                    <div className="rounded-xl border border-amber-200 bg-amber-50 p-4">
                      <p className="text-xs font-bold text-amber-800">Reserved (Withdrawals)</p>
                      <p className="mt-1 text-xl font-black text-amber-950">{formatInr(detail.wallet.reservedPaise)}</p>
                    </div>
                    <div className="rounded-xl border border-brand-200 bg-brand-50 p-4">
                      <p className="text-xs font-bold text-brand-800">Available Balance</p>
                      <p className="mt-1 text-xl font-black text-brand-950">{formatInr(detail.wallet.availablePaise)}</p>
                    </div>
                  </div>

                  <form onSubmit={submitManualCredit} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                    <h3 className="flex items-center gap-2 text-base font-extrabold text-eltnoy-navy-800">
                      <IndianRupee className="h-5 w-5 text-emerald-700" /> Record Wallet Credit
                    </h3>
                    <p className="mt-1 text-xs text-slate-500">Add a verified payment or manual settlement credit directly to this institute's wallet.</p>
                    <div className="mt-3 grid gap-3 sm:grid-cols-[150px_1fr_1fr_auto]">
                      <input
                        required
                        inputMode="decimal"
                        value={creditAmount}
                        onChange={(e) => setCreditAmount(e.target.value)}
                        placeholder="Amount ₹"
                        className="rounded-xl border border-slate-300 px-3 py-2 text-sm"
                      />
                      <input
                        required
                        minLength={3}
                        maxLength={120}
                        pattern="[A-Za-z0-9._/-]+"
                        value={creditRef}
                        onChange={(e) => setCreditRef(e.target.value)}
                        placeholder="UTR / Payment Reference"
                        className="rounded-xl border border-slate-300 px-3 py-2 text-sm"
                      />
                      <input
                        required
                        minLength={3}
                        maxLength={300}
                        value={creditDesc}
                        onChange={(e) => setCreditDesc(e.target.value)}
                        placeholder="Reason / fee / donation note"
                        className="rounded-xl border border-slate-300 px-3 py-2 text-sm"
                      />
                      <button
                        type="submit"
                        disabled={busyKey !== null || detail.institute.accountStatus !== 'approved'}
                        className="rounded-xl bg-emerald-700 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-600 disabled:opacity-50"
                      >
                        Credit Wallet
                      </button>
                    </div>
                  </form>

                  <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                    <h3 className="text-base font-extrabold text-eltnoy-navy-800">Withdrawal Requests ({detail.wallet.withdrawals.length})</h3>
                    {detail.wallet.withdrawals.length === 0 ? (
                      <p className="mt-3 text-sm text-slate-500">No withdrawal requests from this organisation.</p>
                    ) : (
                      <div className="mt-3 space-y-3">
                        {detail.wallet.withdrawals.map((wd) => {
                          const payState = withdrawalPaymentState(user, {
                            status: wd.status,
                            approver_recorded: wd.approverRecorded,
                            reviewed_by_current_user: wd.reviewedByCurrentUser,
                          });
                          return (
                            <article key={wd.id} className="rounded-xl border border-slate-200 p-4">
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <div>
                                  <p className="text-base font-black text-slate-900">{formatInr(wd.amountPaise)}</p>
                                  <p className="text-xs text-slate-500">
                                    Requested {formatDate(wd.createdAt)}
                                    {wd.transferReference ? ` · Ref: ${wd.transferReference}` : ''}
                                  </p>
                                </div>
                                <span className={`rounded-full border px-2.5 py-0.5 text-xs font-bold capitalize ${statusPillClass(wd.status)}`}>
                                  {wd.status}
                                </span>
                              </div>
                              {wd.status === 'pending' && (
                                <div className="mt-3 flex gap-2">
                                  <button
                                    type="button"
                                    disabled={busyKey !== null}
                                    onClick={() => decideWithdrawal(wd.id, 'approved')}
                                    className="rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-bold text-white hover:bg-emerald-600 disabled:opacity-50"
                                  >
                                    Approve Withdrawal
                                  </button>
                                  <button
                                    type="button"
                                    disabled={busyKey !== null}
                                    onClick={() => decideWithdrawal(wd.id, 'rejected')}
                                    className="rounded-lg border border-rose-300 px-3 py-1.5 text-xs font-bold text-rose-700 hover:bg-rose-50 disabled:opacity-50"
                                  >
                                    Reject
                                  </button>
                                </div>
                              )}
                              {wd.status === 'approved' && (
                                <div className="mt-3 flex flex-wrap items-center gap-2">
                                  {payState === 'allowed' ? (
                                    <>
                                      <input
                                        type="text"
                                        value={transferRefs[wd.id] ?? ''}
                                        onChange={(e) => setTransferRefs((prev) => ({ ...prev, [wd.id]: e.target.value }))}
                                        placeholder="Bank UTR / Transfer Reference"
                                        className="min-w-[220px] rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
                                      />
                                      <button
                                        type="button"
                                        disabled={busyKey !== null}
                                        onClick={() => decideWithdrawal(wd.id, 'paid')}
                                        className="rounded-lg bg-brand-700 px-3 py-1.5 text-xs font-bold text-white hover:bg-brand-600 disabled:opacity-50"
                                      >
                                        Mark Paid
                                      </button>
                                    </>
                                  ) : (
                                    <p className="basis-full text-xs font-medium text-amber-800">
                                      {payState === 'maker_checker' ? SUPER_ADMIN_ONLY_TEXT.makerChecker : SUPER_ADMIN_ONLY_TEXT.approverUnknown}
                                    </p>
                                  )}
                                  <button
                                    type="button"
                                    disabled={busyKey !== null}
                                    onClick={() => decideWithdrawal(wd.id, 'rejected')}
                                    className="rounded-lg border border-rose-300 px-3 py-1.5 text-xs font-bold text-rose-700 hover:bg-rose-50 disabled:opacity-50"
                                  >
                                    Cancel Approval
                                  </button>
                                </div>
                              )}
                            </article>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                    <h3 className="text-base font-extrabold text-eltnoy-navy-800">Wallet Ledger ({detail.wallet.entries.length})</h3>
                    {detail.wallet.entries.length === 0 ? (
                      <p className="mt-3 text-sm text-slate-500">No wallet transactions recorded yet.</p>
                    ) : (
                      <div className="mt-3 overflow-x-auto">
                        <table className="w-full min-w-[640px] text-left text-xs">
                          <thead className="bg-slate-50 uppercase text-slate-500">
                            <tr>
                              <th className="p-3">Date</th>
                              <th className="p-3">Type</th>
                              <th className="p-3">Description</th>
                              <th className="p-3">Reference / UTR</th>
                              <th className="p-3 text-right">Amount</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {detail.wallet.entries.map((entry) => (
                              <tr key={entry.id}>
                                <td className="whitespace-nowrap p-3 text-slate-500">{formatDate(entry.createdAt)}</td>
                                <td className="p-3">
                                  <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${entry.entryType === 'credit' ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-800'}`}>
                                    {entry.entryType}
                                  </span>
                                  {entry.isDonation && (
                                    <span className="ml-1.5 rounded-full bg-rose-50 px-2 py-0.5 text-[10px] font-bold text-rose-700">NGO Donation</span>
                                  )}
                                </td>
                                <td className="p-3 text-slate-800">{entry.description}</td>
                                <td className="p-3 font-mono text-slate-600">{entry.paymentReference || entry.transferReference || '—'}</td>
                                <td className={`whitespace-nowrap p-3 text-right font-black ${entry.entryType === 'credit' ? 'text-emerald-700' : 'text-rose-700'}`}>
                                  {entry.entryType === 'credit' ? '+' : '-'}{formatInr(entry.amountPaise)}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {activeSubTab === 'ngo' && (
                <div className="space-y-5">
                  <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-7">
                    <div className="rounded-xl border border-amber-200 bg-amber-50 p-4">
                      <p className="text-xs font-bold text-amber-900">Pending Verification</p>
                      <p className="mt-1 text-xl font-black text-amber-950">{formatInr(detail.ngo.pendingDonationsPaise)}</p>
                      <p className="text-[11px] text-amber-800">{detail.ngo.pendingDonationsCount} awaiting check</p>
                    </div>
                    <div className="rounded-xl border border-rose-200 bg-rose-50 p-4">
                      <p className="text-xs font-bold text-rose-800">Verified Donations</p>
                      <p className="mt-1 text-xl font-black text-rose-950">{formatInr(detail.ngo.donationsTotalPaise)}</p>
                      <p className="text-[11px] text-rose-700">{detail.ngo.donationsCount} credited to wallet</p>
                    </div>
                    <div className="rounded-xl border border-slate-200 bg-white p-4">
                      <p className="text-xs font-bold text-slate-500">NGO Students</p>
                      <p className="mt-1 text-xl font-black text-eltnoy-navy-800">{detail.ngo.students.length}</p>
                    </div>
                    <div className="rounded-xl border border-slate-200 bg-white p-4">
                      <p className="text-xs font-bold text-slate-500">Volunteers</p>
                      <p className="mt-1 text-xl font-black text-eltnoy-navy-800">{detail.ngo.volunteers.length}</p>
                    </div>
                    <div className="rounded-xl border border-sky-200 bg-sky-50/70 p-4">
                      <p className="text-xs font-bold text-sky-900">Partnerships</p>
                      <p className="mt-1 text-xl font-black text-sky-950">{(detail.ngo.partnerships ?? []).length}</p>
                    </div>
                    <div className="rounded-xl border border-slate-200 bg-white p-4">
                      <p className="text-xs font-bold text-slate-500">Program Apps</p>
                      <p className="mt-1 text-xl font-black text-eltnoy-navy-800">{detail.ngo.applications.length}</p>
                    </div>
                    <div className="rounded-xl border border-slate-200 bg-white p-4">
                      <p className="text-xs font-bold text-slate-500">Enquiries</p>
                      <p className="mt-1 text-xl font-black text-eltnoy-navy-800">{detail.ngo.enquiries.length}</p>
                    </div>
                  </div>

                  {(detail.ngo.ngoSubscriptionPackages ?? []).length > 0 && (
                    <div className="rounded-2xl border border-purple-200 bg-white p-5 shadow-sm">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <h3 className="flex items-center gap-2 text-base font-extrabold text-eltnoy-navy-800">
                            <ShieldCheck className="h-5 w-5 text-purple-700" /> NGO Subscription Plans
                          </h3>
                          <p className="mt-0.5 text-xs text-slate-500">
                            Activate any dedicated NGO plan (₹1,500/mo + ₹5,000 one-time setup, ₹10,000/1yr, ₹25,000/3yr, ₹50,000/10yr, ₹1,00,000 One-Time Setup; Domain self-purchased by NGO) directly for {detail.institute.displayName}.
                          </p>
                        </div>
                      </div>
                      <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
                        {(detail.ngo.ngoSubscriptionPackages ?? []).map((pkg) => {
                          const durationLabel =
                            pkg.validityMonths === 1
                              ? '1 Month'
                              : pkg.validityYears >= 99
                                ? 'One-Time Setup (Lifetime)'
                                : `${pkg.validityYears} Year${pkg.validityYears === 1 ? '' : 's'}`;
                          return (
                            <div key={pkg.id} className="flex flex-col justify-between rounded-xl border border-purple-100 bg-purple-50/40 p-3.5">
                              <div>
                                <div className="flex items-center justify-between gap-1">
                                  <span className="text-xs font-extrabold text-eltnoy-navy-800">{pkg.name}</span>
                                </div>
                                <p className="mt-1 text-lg font-black text-purple-800">
                                  {formatInr(pkg.baseFeePaise)}
                                  <span className="text-[11px] font-bold text-slate-500"> + GST</span>
                                </p>
                                {(pkg.setupFeePaise ?? 0) > 0 && (
                                  <p className="mt-0.5 text-[11px] font-bold text-amber-700">
                                    + {formatInr(pkg.setupFeePaise ?? 0)} One-Time Setup
                                  </p>
                                )}
                                <p className="mt-0.5 text-[11px] font-semibold text-slate-600">Validity: {durationLabel}</p>
                                <p className="mt-0.5 text-[10px] font-bold text-amber-800">Domain: Self-Purchased by NGO</p>
                                {pkg.badgeText && (
                                  <span className="mt-1.5 inline-block rounded-full bg-purple-100 px-2 py-0.5 text-[10px] font-bold text-purple-800">
                                    {pkg.badgeText}
                                  </span>
                                )}
                              </div>
                              <button
                                type="button"
                                disabled={busyKey !== null}
                                onClick={() => activateNgoSubscription(pkg.id, pkg.name)}
                                className="mt-3 w-full rounded-lg bg-purple-700 px-3 py-1.5 text-xs font-bold text-white hover:bg-purple-800 disabled:opacity-50"
                              >
                                {busyKey === `ngo-sub-${pkg.id}` ? 'Activating…' : 'Activate Plan'}
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {detail.ngo.donationSubmissions.some((d) => d.status === 'pending_verification') && (
                    <div className="rounded-2xl border-2 border-amber-300 bg-amber-50/70 p-5 shadow-sm">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <h3 className="flex items-center gap-2 text-base font-extrabold text-amber-950">
                          <ShieldCheck className="h-5 w-5 text-amber-700" />
                          Pending Donation Verifications ({detail.ngo.pendingDonationsCount})
                        </h3>
                        <span className="rounded-full bg-amber-200 px-3 py-1 text-xs font-black text-amber-950">
                          Wallet credit happens only after verification
                        </span>
                      </div>
                      <div className="mt-4 space-y-3">
                        {detail.ngo.donationSubmissions
                          .filter((d) => d.status === 'pending_verification')
                          .map((d) => (
                            <article key={d.id} className="rounded-xl border border-amber-200 bg-white p-4 shadow-sm">
                              <div className="flex flex-wrap items-start justify-between gap-3">
                                <div>
                                  <div className="flex flex-wrap items-center gap-2">
                                    <span className="rounded bg-amber-100 px-2 py-0.5 font-mono text-xs font-bold text-amber-900">{d.donationCode}</span>
                                    <h4 className="font-extrabold text-slate-900">{d.donorName}</h4>
                                    <span className="text-xs text-slate-500">· {d.purpose}</span>
                                  </div>
                                  <p className="mt-1 text-xs text-slate-600">
                                    {d.paymentGateway === 'razorpay' ? 'Razorpay ID' : 'UPI UTR'}:{' '}
                                    <span className="font-mono font-bold text-slate-900">{d.razorpayPaymentId || d.utrNumber || '—'}</span>
                                    {d.donorPan ? ` · PAN: ${d.donorPan}` : ''}
                                    {d.donorMobile ? ` · Mobile: ${d.donorMobile}` : ''}
                                    {d.donorEmail ? ` · Email: ${d.donorEmail}` : ''}
                                    {' · '}Submitted {formatDate(d.createdAt)}
                                  </p>
                                </div>
                                <p className="text-lg font-black text-emerald-800">{formatInr(d.amountPaise)}</p>
                              </div>
                              <div className="mt-3 flex flex-wrap items-center gap-2">
                                <input
                                  type="text"
                                  value={donationNotes[d.id] ?? ''}
                                  onChange={(e) => setDonationNotes((prev) => ({ ...prev, [d.id]: e.target.value }))}
                                  placeholder="Optional verification / rejection note (e.g. Verified in UPI statement)"
                                  className="min-w-[240px] flex-1 rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
                                />
                                <button
                                  type="button"
                                  disabled={busyKey !== null}
                                  onClick={() => decideDonation(d.id, 'verify')}
                                  className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3.5 py-2 text-xs font-bold text-white hover:bg-emerald-600 disabled:opacity-50"
                                >
                                  <CheckCircle2 className="h-4 w-4" /> Verify &amp; Credit Wallet
                                </button>
                                <button
                                  type="button"
                                  disabled={busyKey !== null}
                                  onClick={() => decideDonation(d.id, 'reject')}
                                  className="inline-flex items-center gap-1.5 rounded-lg border border-rose-300 bg-white px-3.5 py-2 text-xs font-bold text-rose-700 hover:bg-rose-50 disabled:opacity-50"
                                >
                                  <XCircle className="h-4 w-4" /> Reject
                                </button>
                              </div>
                            </article>
                          ))}
                      </div>
                    </div>
                  )}

                  {detail.ngo.activitySummary && (
                    <div className="grid grid-cols-3 gap-3">
                      <div className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-2xs">
                        <p className="text-[11px] font-bold uppercase text-slate-500">Live Meets</p>
                        <p className="mt-1 text-xl font-black text-eltnoy-navy-800">{detail.ngo.activitySummary.liveMeetsCount}</p>
                      </div>
                      <div className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-2xs">
                        <p className="text-[11px] font-bold uppercase text-slate-500">Crowdfunding Campaigns</p>
                        <p className="mt-1 text-xl font-black text-eltnoy-navy-800">{detail.ngo.activitySummary.campaignsCount}</p>
                      </div>
                      <div className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-2xs">
                        <p className="text-[11px] font-bold uppercase text-slate-500">Public E-Tests</p>
                        <p className="mt-1 text-xl font-black text-eltnoy-navy-800">{detail.ngo.activitySummary.etestsCount}</p>
                      </div>
                    </div>
                  )}

                  {detail.ngo.donationSubmissions.length > 0 && (
                    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                      <h3 className="flex items-center gap-2 text-base font-extrabold text-eltnoy-navy-800">
                        <ClipboardList className="h-5 w-5 text-brand-700" /> All Donation Submissions ({detail.ngo.donationSubmissions.length})
                      </h3>
                      <div className="mt-3 overflow-x-auto">
                        <table className="w-full min-w-[680px] text-left text-xs">
                          <thead className="bg-slate-50 uppercase text-slate-600">
                            <tr>
                              <th className="p-3">Date / Code</th>
                              <th className="p-3">Donor, Purpose &amp; 80G</th>
                              <th className="p-3">Gateway / Payment ID</th>
                              <th className="p-3">Status</th>
                              <th className="p-3">Review Note</th>
                              <th className="p-3 text-right">Amount</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {detail.ngo.donationSubmissions.map((d) => (
                              <tr key={d.id}>
                                <td className="whitespace-nowrap p-3 text-slate-500">
                                  <div>{formatDate(d.createdAt)}</div>
                                  <div className="font-mono text-[10px] text-slate-400">{d.donationCode}</div>
                                </td>
                                <td className="p-3">
                                  <div className="font-bold text-slate-900">{d.donorName}</div>
                                  <div className="text-[11px] text-slate-500">{d.purpose}{d.donorMobile ? ` · ${d.donorMobile}` : ''}</div>
                                  {(d.donorPan || d.donorType) && (
                                    <div className="mt-0.5 text-[10px] font-semibold text-emerald-700">
                                      {d.donorPan ? `PAN: ${d.donorPan}` : ''}{d.donorPan && d.donorType ? ' · ' : ''}{d.donorType || ''}
                                    </div>
                                  )}
                                </td>
                                <td className="p-3 font-mono text-xs text-slate-700">
                                  <span className="mr-1.5 rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-bold uppercase text-slate-600">
                                    {d.paymentGateway || 'upi_qr'}
                                  </span>
                                  {d.razorpayPaymentId || d.utrNumber || '—'}
                                </td>
                                <td className="p-3">
                                  <span className={`rounded-full border px-2 py-0.5 text-[10px] font-bold capitalize ${statusPillClass(d.status)}`}>
                                    {d.status.replace(/_/g, ' ')}
                                  </span>
                                </td>
                                <td className="p-3 text-slate-600">{d.reviewNotes || '—'}</td>
                                <td className="whitespace-nowrap p-3 text-right font-black text-slate-900">{formatInr(d.amountPaise)}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  )}

                  <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                    <h3 className="flex items-center gap-2 text-base font-extrabold text-eltnoy-navy-800">
                      <Heart className="h-5 w-5 text-rose-600" /> Verified Donations Credited to Wallet ({detail.ngo.donationsCount})
                    </h3>
                    {detail.ngo.donations.length === 0 ? (
                      <p className="mt-3 text-sm text-slate-500">No verified donations credited to wallet yet.</p>
                    ) : (
                      <div className="mt-3 overflow-x-auto">
                        <table className="w-full min-w-[600px] text-left text-xs">
                          <thead className="bg-rose-50 uppercase text-rose-800">
                            <tr>
                              <th className="p-3">Date</th>
                              <th className="p-3">Donor &amp; Purpose</th>
                              <th className="p-3">UPI UTR Ref</th>
                              <th className="p-3 text-right">Amount</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {detail.ngo.donations.map((d) => (
                              <tr key={d.id}>
                                <td className="whitespace-nowrap p-3 text-slate-500">{formatDate(d.createdAt)}</td>
                                <td className="p-3 font-medium text-slate-800">{d.description}</td>
                                <td className="p-3 font-mono text-slate-600">{d.paymentReference || '—'}</td>
                                <td className="whitespace-nowrap p-3 text-right font-black text-emerald-700">+{formatInr(d.amountPaise)}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>

                  <div className="grid gap-5 lg:grid-cols-2">
                    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="flex items-center gap-2 text-sm font-extrabold text-eltnoy-navy-800">
                          <Users className="h-4 w-4 text-brand-700" /> NGO Students ({detail.ngo.students.length})
                        </h3>
                        <span className="text-[10px] font-bold text-slate-500">Approve payment to show in Organisation final list</span>
                      </div>
                      {detail.ngo.students.length === 0 ? (
                        <p className="mt-2 text-xs text-slate-500">No NGO student profiles linked.</p>
                      ) : (
                        <div className="mt-3 space-y-2">
                          {detail.ngo.students.slice(0, 30).map((s) => (
                            <div key={s.userId} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-100 bg-slate-50 p-2.5 text-xs">
                              <div>
                                <p className="font-bold text-slate-900">{s.displayName} <span className="font-mono text-[10px] text-slate-500">({s.studentCode})</span></p>
                                <p className="text-slate-500">{s.classOrCourse || '—'} · {[s.city, s.state].filter(Boolean).join(', ') || '—'}</p>
                                {s.payment && (
                                  <p className="mt-0.5 font-mono text-[10px] font-bold text-emerald-800">
                                    Fee: {formatInr(s.payment.amountPaise)} · UTR: {s.payment.utrNumber} ({s.payment.status.replace(/_/g, ' ')})
                                  </p>
                                )}
                              </div>
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className={`rounded-full border px-2 py-0.5 text-[10px] font-bold capitalize ${statusPillClass(s.verificationStatus)}`}>{s.verificationStatus}</span>
                                {s.verificationStatus !== 'verified' && (
                                  <button
                                    type="button"
                                    disabled={busyKey !== null}
                                    onClick={() => decideNgoVerification('students', s.userId, 'verified', s.displayName, s.payment?.id)}
                                    className="rounded-md bg-emerald-700 px-2.5 py-1 text-[10px] font-bold text-white hover:bg-emerald-600 disabled:opacity-50"
                                  >
                                    Approve Payment
                                  </button>
                                )}
                                {s.verificationStatus !== 'rejected' && (
                                  <button
                                    type="button"
                                    disabled={busyKey !== null}
                                    onClick={() => decideNgoVerification('students', s.userId, 'rejected', s.displayName, s.payment?.id)}
                                    className="rounded-md border border-rose-300 bg-white px-2 py-1 text-[10px] font-bold text-rose-700 hover:bg-rose-50 disabled:opacity-50"
                                  >
                                    Reject
                                  </button>
                                )}
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="flex items-center gap-2 text-sm font-extrabold text-eltnoy-navy-800">
                          <HeartHandshake className="h-4 w-4 text-emerald-700" /> Volunteers ({detail.ngo.volunteers.length})
                        </h3>
                        <span className="text-[10px] font-bold text-slate-500">Approve payment to show in Organisation final list</span>
                      </div>
                      {detail.ngo.volunteers.length === 0 ? (
                        <p className="mt-2 text-xs text-slate-500">No volunteers registered.</p>
                      ) : (
                        <div className="mt-3 space-y-2">
                          {detail.ngo.volunteers.slice(0, 30).map((v) => (
                            <div key={v.userId} className="rounded-lg border border-slate-100 bg-slate-50 p-2.5 text-xs space-y-2">
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <div>
                                  <p className="font-bold text-slate-900">{v.displayName} <span className="font-mono text-[10px] text-slate-500">({v.volunteerCode})</span></p>
                                  <p className="text-slate-500">{v.occupation || '—'} · {[v.city, v.state].filter(Boolean).join(', ') || '—'}</p>
                                  <p className="text-[10px] font-semibold text-indigo-700">
                                    Tasks: {v.assignmentsCount ?? 0} · Hours Logged: {v.totalHoursLogged ?? 0} hrs
                                  </p>
                                  {v.payment && (
                                    <p className="mt-0.5 font-mono text-[10px] font-bold text-emerald-800">
                                      Fee: {formatInr(v.payment.amountPaise)} · UTR: {v.payment.utrNumber} ({v.payment.status.replace(/_/g, ' ')})
                                    </p>
                                  )}
                                </div>
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <span className={`rounded-full border px-2 py-0.5 text-[10px] font-bold capitalize ${statusPillClass(v.verificationStatus)}`}>{v.verificationStatus}</span>
                                  <button
                                    type="button"
                                    onClick={() => setAssignVolUserId(assignVolUserId === v.userId ? null : v.userId)}
                                    className="rounded-md border border-indigo-200 bg-indigo-50 px-2 py-1 text-[10px] font-bold text-indigo-700 hover:bg-indigo-100"
                                  >
                                    Assign Task
                                  </button>
                                  {v.verificationStatus !== 'verified' && (
                                    <button
                                      type="button"
                                      disabled={busyKey !== null}
                                      onClick={() => decideNgoVerification('volunteers', v.userId, 'verified', v.displayName, v.payment?.id)}
                                      className="rounded-md bg-emerald-700 px-2.5 py-1 text-[10px] font-bold text-white hover:bg-emerald-600 disabled:opacity-50"
                                    >
                                      Approve Payment
                                    </button>
                                  )}
                                  {v.verificationStatus !== 'rejected' && (
                                    <button
                                      type="button"
                                      disabled={busyKey !== null}
                                      onClick={() => decideNgoVerification('volunteers', v.userId, 'rejected', v.displayName, v.payment?.id)}
                                      className="rounded-md border border-rose-300 bg-white px-2 py-1 text-[10px] font-bold text-rose-700 hover:bg-rose-50 disabled:opacity-50"
                                    >
                                      Reject
                                    </button>
                                  )}
                                </div>
                              </div>
                              {assignVolUserId === v.userId && (
                                <form onSubmit={(e) => submitVolunteerAssignment(e, v.userId, v.displayName)} className="grid gap-2 rounded-lg border border-indigo-200 bg-white p-2.5 sm:grid-cols-4">
                                  <input required placeholder="Project Title *" value={assignVolForm.projectTitle} onChange={(e) => setAssignVolForm((f) => ({ ...f, projectTitle: e.target.value }))} className="rounded border border-slate-300 px-2 py-1 text-[11px] sm:col-span-2" />
                                  <input placeholder="Role" value={assignVolForm.roleTitle} onChange={(e) => setAssignVolForm((f) => ({ ...f, roleTitle: e.target.value }))} className="rounded border border-slate-300 px-2 py-1 text-[11px]" />
                                  <input placeholder="Location" value={assignVolForm.location} onChange={(e) => setAssignVolForm((f) => ({ ...f, location: e.target.value }))} className="rounded border border-slate-300 px-2 py-1 text-[11px]" />
                                  <div className="sm:col-span-4 flex gap-2">
                                    <button type="submit" disabled={busyKey !== null} className="rounded bg-indigo-700 px-3 py-1 text-[11px] font-bold text-white hover:bg-indigo-600 disabled:opacity-50">Save Assignment</button>
                                    <button type="button" onClick={() => setAssignVolUserId(null)} className="rounded border border-slate-300 px-3 py-1 text-[11px] font-semibold text-slate-600">Cancel</button>
                                  </div>
                                </form>
                              )}
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* NGO Staff Login Accounts & Field Reports (Super Admin Control) */}
                  <div className="rounded-2xl border border-orange-200 bg-white p-5 shadow-sm space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="flex items-center gap-2 text-sm font-extrabold text-eltnoy-navy-800">
                        <Briefcase className="h-4 w-4 text-orange-600" /> NGO Staff Accounts ({(detail.ngo.staff ?? []).length}) &amp; Field Reports ({(detail.ngo.staffReports ?? []).length})
                      </h3>
                      <span className="text-[10px] font-bold text-orange-700">All Staff Login &amp; Report Data Synced to Super Admin</span>
                    </div>

                    <form onSubmit={createNgoStaffAccount} className="grid gap-2 rounded-xl border border-orange-100 bg-orange-50/40 p-3 sm:grid-cols-4">
                      <input required placeholder="Full Name *" value={newStaffForm.fullName} onChange={(e) => setNewStaffForm((f) => ({ ...f, fullName: e.target.value }))} className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs" />
                      <input required placeholder="Username *" value={newStaffForm.username} onChange={(e) => setNewStaffForm((f) => ({ ...f, username: e.target.value }))} className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs" />
                      <input required type="email" placeholder="Email *" value={newStaffForm.email} onChange={(e) => setNewStaffForm((f) => ({ ...f, email: e.target.value }))} className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs" />
                      <input required placeholder="Mobile *" value={newStaffForm.mobile} onChange={(e) => setNewStaffForm((f) => ({ ...f, mobile: e.target.value }))} className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs" />
                      <input placeholder="Designation" value={newStaffForm.designation} onChange={(e) => setNewStaffForm((f) => ({ ...f, designation: e.target.value }))} className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs" />
                      <input placeholder="Department" value={newStaffForm.department} onChange={(e) => setNewStaffForm((f) => ({ ...f, department: e.target.value }))} className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs" />
                      <select value={newStaffForm.roleLabel} onChange={(e) => setNewStaffForm((f) => ({ ...f, roleLabel: e.target.value as typeof newStaffForm.roleLabel }))} className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs">
                        <option value="staff">Staff</option>
                        <option value="coordinator">Coordinator</option>
                        <option value="manager">Manager</option>
                        <option value="accountant">Accountant</option>
                      </select>
                      <input required type="password" minLength={8} placeholder="Password (min 8 chars) *" value={newStaffForm.password} onChange={(e) => setNewStaffForm((f) => ({ ...f, password: e.target.value }))} className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs" />
                      <div className="sm:col-span-4">
                        <button type="submit" disabled={busyKey !== null} className="rounded-lg bg-orange-600 px-4 py-1.5 text-xs font-bold text-white hover:bg-orange-700 disabled:opacity-50">
                          + Create Active Staff Login
                        </button>
                      </div>
                    </form>

                    {(detail.ngo.staff ?? []).length === 0 ? (
                      <p className="text-xs text-slate-500">No NGO staff accounts created or requested yet.</p>
                    ) : (
                      <div className="space-y-2">
                        {(detail.ngo.staff ?? []).map((st) => (
                          <div key={st.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-100 bg-slate-50 p-2.5 text-xs">
                            <div>
                              <p className="font-bold text-slate-900">
                                {st.fullName} <span className="font-mono text-[10px] text-orange-700">({st.staffCode})</span>
                              </p>
                              <p className="text-slate-600">@{st.username} · {st.email} · {st.mobile}</p>
                              <p className="text-[10px] text-slate-500">
                                {st.designation} ({st.roleLabel}) · Logins: {st.loginCount} · Reports: {st.reportsCount}
                                {st.lastLoginAt ? ` · Last Login: ${new Date(st.lastLoginAt).toLocaleDateString('en-IN')}` : ''}
                              </p>
                            </div>
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className={`rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase ${statusPillClass(st.status)}`}>{st.status}</span>
                              {st.status !== 'active' && (
                                <button
                                  type="button"
                                  disabled={busyKey !== null}
                                  onClick={() => updateNgoStaffStatus(st.id, 'active', st.fullName)}
                                  className="rounded-md bg-emerald-700 px-2.5 py-1 text-[10px] font-bold text-white hover:bg-emerald-600 disabled:opacity-50"
                                >
                                  Approve / Activate
                                </button>
                              )}
                              {st.status !== 'suspended' && (
                                <button
                                  type="button"
                                  disabled={busyKey !== null}
                                  onClick={() => updateNgoStaffStatus(st.id, 'suspended', st.fullName)}
                                  className="rounded-md border border-rose-300 bg-white px-2 py-1 text-[10px] font-bold text-rose-700 hover:bg-rose-50 disabled:opacity-50"
                                >
                                  Suspend
                                </button>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}

                    {(detail.ngo.staffReports ?? []).length > 0 && (
                      <div className="pt-3 border-t border-slate-100 space-y-2">
                        <h4 className="text-xs font-extrabold text-slate-800 uppercase tracking-wide">Submitted Staff Field Reports</h4>
                        {(detail.ngo.staffReports ?? []).slice(0, 20).map((rep) => (
                          <div key={rep.id} className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs space-y-1">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div>
                                <p className="font-bold text-slate-900">{rep.title}</p>
                                <p className="text-[11px] text-slate-500">{rep.staffName} ({rep.staffCode}) · {rep.category} · Beneficiaries: {rep.beneficiariesCount}</p>
                              </div>
                              <div className="flex items-center gap-1.5">
                                <span className={`rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase ${statusPillClass(rep.status)}`}>{rep.status}</span>
                                {rep.status !== 'reviewed' && (
                                  <button
                                    type="button"
                                    disabled={busyKey !== null}
                                    onClick={() => reviewNgoStaffReport(rep.id, rep.title)}
                                    className="rounded-md bg-emerald-700 px-2.5 py-1 text-[10px] font-bold text-white hover:bg-emerald-600 disabled:opacity-50"
                                  >
                                    Mark Reviewed
                                  </button>
                                )}
                              </div>
                            </div>
                            <p className="text-slate-700">{rep.summary}</p>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Partnership Applications with Approve Payment Gate */}
                  <div className="rounded-2xl border border-sky-200 bg-white p-5 shadow-sm">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="flex items-center gap-2 text-sm font-extrabold text-eltnoy-navy-800">
                        <Building2 className="h-4 w-4 text-sky-700" /> Partnership Applications ({(detail.ngo.partnerships ?? []).length})
                      </h3>
                      <span className="text-[10px] font-bold text-sky-800">Approve ₹5,000 payment to credit wallet &amp; unlock in Organisation final list</span>
                    </div>
                    {(detail.ngo.partnerships ?? []).length === 0 ? (
                      <p className="mt-2 text-xs text-slate-500">No partnership applications submitted yet.</p>
                    ) : (
                      <div className="mt-3 space-y-2.5">
                        {(detail.ngo.partnerships ?? []).map((p) => {
                          const isApproved = p.status === 'resolved';
                          const isRejected = p.status === 'closed';
                          return (
                            <div key={p.id} className="flex flex-wrap items-start justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3 text-xs">
                              <div className="min-w-0 flex-1">
                                <div className="flex flex-wrap items-center gap-2">
                                  <p className="font-extrabold text-slate-900">{p.subject}</p>
                                  <span className={`rounded-full border px-2 py-0.5 text-[10px] font-bold ${isApproved ? 'border-emerald-200 bg-emerald-100 text-emerald-800' : isRejected ? 'border-rose-200 bg-rose-100 text-rose-800' : 'border-amber-200 bg-amber-100 text-amber-900'}`}>
                                    {isApproved ? 'Payment Approved · Visible to Organisation' : isRejected ? 'Rejected' : 'Pending Payment Approval'}
                                  </span>
                                </div>
                                <p className="mt-0.5 text-slate-600">{p.fullName} · {p.mobile} · {p.email} · {formatDate(p.createdAt)}</p>
                                {p.payment && (
                                  <p className="mt-1 font-mono text-[11px] font-bold text-emerald-800">
                                    Fee: {formatInr(p.payment.amountPaise)} · UTR: {p.payment.utrNumber} ({p.payment.status.replace(/_/g, ' ')})
                                  </p>
                                )}
                                <p className="mt-1 line-clamp-2 text-[11px] text-slate-500">{p.message}</p>
                              </div>
                              <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                                {!isApproved && (
                                  <button
                                    type="button"
                                    disabled={busyKey !== null}
                                    onClick={() => decideNgoPartnershipPayment(p.id, 'approve', p.fullName, p.payment?.id)}
                                    className="rounded-md bg-emerald-700 px-3 py-1.5 text-[11px] font-bold text-white hover:bg-emerald-600 disabled:opacity-50"
                                  >
                                    Approve Payment
                                  </button>
                                )}
                                {!isRejected && (
                                  <button
                                    type="button"
                                    disabled={busyKey !== null}
                                    onClick={() => decideNgoPartnershipPayment(p.id, 'reject', p.fullName, p.payment?.id)}
                                    className="rounded-md border border-rose-300 bg-white px-2.5 py-1.5 text-[11px] font-bold text-rose-700 hover:bg-rose-50 disabled:opacity-50"
                                  >
                                    Reject
                                  </button>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  <div className="grid gap-5 lg:grid-cols-2">
                    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                      <h3 className="text-sm font-extrabold text-eltnoy-navy-800">Scholarship / Free Education / Job Applications ({detail.ngo.applications.length})</h3>
                      {detail.ngo.applications.length === 0 ? (
                        <p className="mt-2 text-xs text-slate-500">No program applications yet.</p>
                      ) : (
                        <div className="mt-3 space-y-2">
                          {detail.ngo.applications.slice(0, 30).map((app) => (
                            <div key={app.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-100 bg-slate-50 p-2.5 text-xs">
                              <div>
                                <p className="font-bold text-slate-900">{app.applicantName} · <span className="capitalize">{app.programType.replace('_', ' ')}</span>{app.subCategory ? ` (${app.subCategory})` : ''}</p>
                                <p className="text-slate-500 font-mono text-[10px]">{app.applicationCode} · {formatDate(app.createdAt)}{app.feePaise > 0 ? ` · ${formatInr(app.feePaise)}` : ' · Free'}{app.utrNumber ? ` · UTR: ${app.utrNumber}` : ''}</p>
                              </div>
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className={`rounded-full border px-2 py-0.5 text-[10px] font-bold capitalize ${statusPillClass(app.status)}`}>{app.status.replace('_', ' ')}</span>
                                <button
                                  type="button"
                                  onClick={() => openReviewModal({ kind: 'ngo', app })}
                                  className="inline-flex items-center gap-1 rounded-md border border-brand-300 bg-brand-50 px-2 py-1 text-[10px] font-bold text-brand-800 hover:bg-brand-100"
                                >
                                  <Eye className="h-3 w-3" /> Review Form
                                </button>
                                {app.status !== 'approved' && (
                                  <button
                                    type="button"
                                    disabled={busyKey !== null}
                                    onClick={() => app.feePaise > 0 ? openReviewModal({ kind: 'ngo', app }) : decideNgoApplication(app.id, 'approved', app.applicantName)}
                                    className="rounded-md bg-emerald-700 px-2 py-1 text-[10px] font-bold text-white hover:bg-emerald-600 disabled:opacity-50"
                                  >
                                    {app.feePaise > 0 ? 'Verify & Approve' : 'Approve'}
                                  </button>
                                )}
                                {app.status !== 'rejected' && (
                                  <button
                                    type="button"
                                    disabled={busyKey !== null}
                                    onClick={() => decideNgoApplication(app.id, 'rejected', app.applicantName)}
                                    className="rounded-md border border-rose-300 bg-white px-2 py-1 text-[10px] font-bold text-rose-700 hover:bg-rose-50 disabled:opacity-50"
                                  >
                                    Reject
                                  </button>
                                )}
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                      <h3 className="text-sm font-extrabold text-eltnoy-navy-800">Contact Enquiries ({detail.ngo.enquiries.length})</h3>
                      {detail.ngo.enquiries.length === 0 ? (
                        <p className="mt-2 text-xs text-slate-500">No contact enquiries yet.</p>
                      ) : (
                        <div className="mt-3 space-y-2">
                          {detail.ngo.enquiries.slice(0, 20).map((enq) => (
                            <div key={enq.id} className="rounded-lg border border-slate-100 bg-slate-50 p-2.5 text-xs">
                              <div className="flex items-center justify-between gap-2">
                                <p className="font-bold text-slate-900">{enq.fullName} · {enq.subject}</p>
                                <span className={`rounded-full border px-2 py-0.5 text-[10px] font-bold capitalize ${statusPillClass(enq.status)}`}>{enq.status.replace('_', ' ')}</span>
                              </div>
                              <p className="mt-1 text-slate-600 line-clamp-2">{enq.message}</p>
                              <p className="mt-1 text-[10px] text-slate-400">{enq.mobile} · {enq.email} · {formatDate(enq.createdAt)}</p>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              )}

              {activeSubTab === 'notices' && (
                <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                  <h3 className="flex items-center gap-2 text-base font-extrabold text-eltnoy-navy-800">
                    <Bell className="h-5 w-5 text-brand-700" /> Organisation Website Public Notices ({detail.notices.length})
                  </h3>
                  {detail.notices.length === 0 ? (
                    <p className="mt-3 text-sm text-slate-500">No notices created by this organisation yet.</p>
                  ) : (
                    <div className="mt-4 space-y-3">
                      {detail.notices.map((n) => (
                        <article key={n.id} className="rounded-xl border border-slate-200 p-4">
                          <div className="flex flex-wrap items-start justify-between gap-2">
                            <h4 className="font-bold text-slate-900">{n.title}</h4>
                            <span className={`rounded-full border px-2.5 py-0.5 text-xs font-bold ${n.isPublished ? 'border-emerald-200 bg-emerald-100 text-emerald-800' : 'border-slate-200 bg-slate-100 text-slate-600'}`}>
                              {n.isPublished ? 'Published' : 'Draft'}
                            </span>
                          </div>
                          {n.body && <p className="mt-1.5 text-sm text-slate-600 whitespace-pre-line">{n.body}</p>}
                          <div className="mt-2 flex flex-wrap items-center gap-3 text-xs text-slate-500">
                            <span>Created: {formatDate(n.createdAt)}</span>
                            {n.publishedAt && <span>Published: {formatDate(n.publishedAt)}</span>}
                            {n.linkUrl && (
                              <a href={n.linkUrl} target="_blank" rel="noreferrer" className="font-bold text-brand-700 underline">
                                Open Notice Link
                              </a>
                            )}
                          </div>
                        </article>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </>
          ) : null}
        </section>
      </div>

      {/* Full Application & Payment Review Modal */}
      {reviewingApp && (() => {
        const isExam = reviewingApp.kind === 'exam';
        const examApp = isExam ? reviewingApp.app : null;
        const ngoApp = !isExam ? reviewingApp.app : null;
        const appStatus = isExam ? examApp!.status : ngoApp!.status;
        const isPaid = isExam
          ? (examApp!.feePayablePaise > 0 && examApp!.feeStatus !== 'waived_nil') || examApp!.feeStatus === 'paid' || Boolean(examApp!.utrNumber)
          : ngoApp!.feePaise > 0 || Boolean(ngoApp!.utrNumber);
        const paidAmountPaise = isExam ? examApp!.feePayablePaise : ngoApp!.feePaise;
        const utrDisplay = isExam ? (examApp!.utrNumber || examApp!.paymentReference || null) : ngoApp!.utrNumber;
        const formEntries = ngoApp?.formData
          ? Object.entries(ngoApp.formData).filter(([, v]) => v !== null && v !== undefined && v !== '')
          : [];

        return (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
            role="dialog"
            aria-modal="true"
            aria-label="Application & Payment Review"
          >
            <div className="flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
              <div className="flex items-start justify-between gap-4 border-b border-slate-200 bg-gradient-to-r from-eltnoy-navy-900 via-brand-900 to-eltnoy-navy-800 px-6 py-4 text-white">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded bg-white/15 px-2 py-0.5 font-mono text-xs font-black">
                      {isExam ? examApp!.applicationNumber : ngoApp!.applicationCode}
                    </span>
                    {isExam && (
                      <span className="rounded bg-purple-400/25 px-2 py-0.5 font-mono text-xs font-bold">
                        {examApp!.examCode}
                      </span>
                    )}
                    <span className={`rounded-full border px-2.5 py-0.5 text-[11px] font-bold capitalize ${statusPillClass(appStatus)}`}>
                      {appStatus.replace(/_/g, ' ')}
                    </span>
                  </div>
                  <h3 className="mt-1.5 text-lg font-black">
                    {isExam ? examApp!.examTitle : `${ngoApp!.programType.replace(/_/g, ' ').toUpperCase()}${ngoApp!.subCategory ? ` — ${ngoApp!.subCategory}` : ''}`}
                  </h3>
                  <p className="text-xs text-purple-100/85">
                    {detail?.institute.displayName} · Submitted {formatDate(isExam ? examApp!.createdAt : ngoApp!.createdAt)}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setReviewingApp(null)}
                  className="rounded-lg bg-white/10 p-1.5 text-white hover:bg-white/20"
                  aria-label="Close review modal"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              <div className="flex-1 space-y-5 overflow-y-auto p-6">
                {/* Section 1: Candidate / Applicant Details */}
                <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
                  <h4 className="text-xs font-extrabold uppercase tracking-wider text-eltnoy-navy-800">
                    Candidate / Applicant Details
                  </h4>
                  <dl className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3 text-xs">
                    <div>
                      <dt className="text-slate-500">Full Name</dt>
                      <dd className="mt-0.5 font-bold text-slate-900 uppercase">{isExam ? examApp!.candidateName : ngoApp!.applicantName}</dd>
                    </div>
                    {isExam && (
                      <div>
                        <dt className="text-slate-500">Father / Guardian Name</dt>
                        <dd className="mt-0.5 font-bold text-slate-900">{examApp!.fatherName || '—'}</dd>
                      </div>
                    )}
                    {isExam && (
                      <div>
                        <dt className="text-slate-500">Date of Birth</dt>
                        <dd className="mt-0.5 font-bold text-slate-900">{formatDate(examApp!.dateOfBirth)}</dd>
                      </div>
                    )}
                    {isExam && (
                      <div>
                        <dt className="text-slate-500">Gender</dt>
                        <dd className="mt-0.5 font-bold text-slate-900 capitalize">{examApp!.gender || '—'}</dd>
                      </div>
                    )}
                    {isExam && (
                      <div>
                        <dt className="text-slate-500">Category</dt>
                        <dd className="mt-0.5 font-bold text-slate-900">{examApp!.category || '—'}</dd>
                      </div>
                    )}
                    <div>
                      <dt className="text-slate-500">Mobile Number</dt>
                      <dd className="mt-0.5 font-mono font-bold text-slate-900">{isExam ? (examApp!.phone || '—') : (ngoApp!.applicantMobile || '—')}</dd>
                    </div>
                    <div className="sm:col-span-2">
                      <dt className="text-slate-500">Email Address</dt>
                      <dd className="mt-0.5 font-bold text-slate-900">{isExam ? (examApp!.email || '—') : (ngoApp!.applicantEmail || '—')}</dd>
                    </div>
                    {isExam && (
                      <div>
                        <dt className="text-slate-500">Admit Card</dt>
                        <dd className="mt-0.5 font-bold text-slate-900">{examApp!.admitCardPublished ? 'Published' : 'Not published yet'}</dd>
                      </div>
                    )}
                  </dl>
                </div>

                {/* Section 2: Exam Preferences OR NGO Full Filled Form Data */}
                {isExam ? (
                  <div className="rounded-xl border border-brand-200 bg-brand-50/40 p-4">
                    <h4 className="text-xs font-extrabold uppercase tracking-wider text-brand-900">
                      Exam Preferences &amp; Paper Selection
                    </h4>
                    <dl className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3 text-xs">
                      <div>
                        <dt className="text-slate-500">Exam Code</dt>
                        <dd className="mt-0.5 font-mono font-bold text-slate-900">{examApp!.examCode}</dd>
                      </div>
                      <div className="sm:col-span-2">
                        <dt className="text-slate-500">Exam Title</dt>
                        <dd className="mt-0.5 font-bold text-slate-900">{examApp!.examTitle}</dd>
                      </div>
                      <div>
                        <dt className="text-slate-500">Paper Language Medium</dt>
                        <dd className="mt-0.5 inline-block rounded-full bg-purple-100 px-2.5 py-0.5 font-bold text-purple-900">{examApp!.languageMedium || '—'}</dd>
                      </div>
                      <div>
                        <dt className="text-slate-500">1st Exam Center City</dt>
                        <dd className="mt-0.5 font-bold text-slate-900">{examApp!.firstCityPreference || '—'}</dd>
                      </div>
                      <div>
                        <dt className="text-slate-500">2nd Exam Center City</dt>
                        <dd className="mt-0.5 font-bold text-slate-900">{examApp!.secondCityPreference || '—'}</dd>
                      </div>
                      {examApp!.couponCode && (
                        <div>
                          <dt className="text-slate-500">Coupon Applied</dt>
                          <dd className="mt-0.5 font-mono font-bold text-emerald-800">{examApp!.couponCode}</dd>
                        </div>
                      )}
                    </dl>
                  </div>
                ) : (
                  <div className="rounded-xl border border-brand-200 bg-brand-50/40 p-4">
                    <h4 className="text-xs font-extrabold uppercase tracking-wider text-brand-900">
                      All Filled Form Details ({formEntries.length} fields)
                    </h4>
                    {formEntries.length === 0 ? (
                      <p className="mt-2 text-xs text-slate-500">No additional form fields recorded.</p>
                    ) : (
                      <dl className="mt-3 grid gap-3 sm:grid-cols-2 text-xs">
                        {formEntries.map(([key, val]) => (
                          <div key={key} className={Array.isArray(val) || isImageValue(val) ? 'sm:col-span-2' : ''}>
                            <dt className="text-slate-500">{formatFieldLabel(key)}</dt>
                            <dd className="mt-1 font-semibold text-slate-900">
                              {isImageValue(val) ? (
                                <img src={val} alt={formatFieldLabel(key)} className="max-h-36 rounded-lg border border-slate-200 bg-white object-contain p-1" />
                              ) : Array.isArray(val) ? (
                                <div className="flex flex-wrap gap-1.5">
                                  {val.map((item, idx) => (
                                    <span key={idx} className="rounded-full bg-purple-100 px-2.5 py-0.5 text-[11px] font-bold text-purple-900">
                                      {typeof item === 'object' ? JSON.stringify(item) : String(item)}
                                    </span>
                                  ))}
                                </div>
                              ) : typeof val === 'boolean' ? (
                                val ? 'Yes' : 'No'
                              ) : typeof val === 'object' ? (
                                <pre className="whitespace-pre-wrap rounded-lg bg-white p-2 font-mono text-[11px] text-slate-700 border border-slate-200">
                                  {JSON.stringify(val, null, 2)}
                                </pre>
                              ) : (
                                String(val)
                              )}
                            </dd>
                          </div>
                        ))}
                      </dl>
                    )}
                  </div>
                )}

                {/* Section 3: Fee & Payment Verification */}
                <div className={`rounded-xl border-2 p-4 ${isPaid ? 'border-emerald-300 bg-emerald-50/70' : 'border-slate-200 bg-slate-50'}`}>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h4 className="flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-slate-900">
                      <IndianRupee className="h-4 w-4 text-emerald-700" />
                      Fee &amp; Payment Verification
                    </h4>
                    <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-black ${isPaid ? 'bg-emerald-700 text-white' : 'bg-slate-200 text-slate-700'}`}>
                      {isPaid ? `Paid · ${formatInr(paidAmountPaise)}` : (isExam && examApp!.feeStatus === 'waived_nil' ? `Waived ₹0 (${examApp!.couponCode})` : 'Free / ₹0')}
                    </span>
                  </div>

                  {isPaid ? (
                    <div className="mt-3 space-y-3 text-xs">
                      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                        <div className="rounded-lg bg-white p-2.5 border border-emerald-200">
                          <p className="text-[10px] font-bold uppercase text-slate-500">Amount Paid</p>
                          <p className="mt-0.5 text-base font-black text-emerald-900">{formatInr(paidAmountPaise)}</p>
                        </div>
                        <div className="rounded-lg bg-white p-2.5 border border-emerald-200 sm:col-span-2">
                          <p className="text-[10px] font-bold uppercase text-slate-500">UPI UTR / Payment Reference</p>
                          <p className="mt-0.5 font-mono text-sm font-black text-slate-900 break-all">{utrDisplay || 'Not recorded'}</p>
                        </div>
                        <div className="rounded-lg bg-white p-2.5 border border-emerald-200">
                          <p className="text-[10px] font-bold uppercase text-slate-500">Payment Status</p>
                          <p className="mt-0.5 font-bold capitalize text-emerald-800">{isExam ? examApp!.feeStatus.replace(/_/g, ' ') : 'UPI Submitted'}</p>
                        </div>
                      </div>

                      {((isExam && ((examApp!.commissionPaise ?? 0) > 0 || (examApp!.clientNetPaise ?? 0) > 0)) ||
                        (!isExam && ((ngoApp!.totalEltnoyCreditPaise ?? 0) > 0 || (ngoApp!.clientNetPaise ?? 0) > 0))) && (
                        <div className="grid gap-2 sm:grid-cols-3 rounded-lg border border-emerald-200 bg-white/80 p-3">
                          <div>
                            <p className="text-[10px] font-bold uppercase text-slate-500">ELTNOY Platform Share</p>
                            <p className="mt-0.5 font-black text-brand-800">
                              {formatInr(isExam ? (examApp!.commissionPaise ?? 0) : (ngoApp!.totalEltnoyCreditPaise ?? 0))}
                            </p>
                            {!isExam && (ngoApp!.commissionPaise ?? 0) > 0 && (
                              <p className="text-[10px] text-slate-500">
                                7% Fee: {formatInr(ngoApp!.commissionPaise ?? 0)} + Exam Conduct: {formatInr(ngoApp!.examConductFeePaise ?? 0)}
                              </p>
                            )}
                          </div>
                          <div>
                            <p className="text-[10px] font-bold uppercase text-slate-500">Organisation / NGO Net Share</p>
                            <p className="mt-0.5 font-black text-emerald-800">
                              {formatInr(isExam ? (examApp!.clientNetPaise ?? 0) : (ngoApp!.clientNetPaise ?? 0))}
                            </p>
                          </div>
                          <div>
                            <p className="text-[10px] font-bold uppercase text-slate-500">Settlement</p>
                            <p className="mt-0.5 font-bold text-slate-700">Auto-recorded in Wallets</p>
                          </div>
                        </div>
                      )}

                      {appStatus !== 'approved' && (
                        <label className="flex cursor-pointer items-start gap-2.5 rounded-lg border border-amber-300 bg-amber-50 p-3 text-xs font-semibold text-amber-950">
                          <input
                            type="checkbox"
                            checked={paymentVerifiedCheck}
                            onChange={(e) => setPaymentVerifiedCheck(e.target.checked)}
                            className="mt-0.5 h-4 w-4 rounded border-amber-400 text-emerald-700 focus:ring-emerald-600"
                          />
                          <span>
                            I have verified this UPI payment ({formatInr(paidAmountPaise)}{utrDisplay ? ` · UTR ${utrDisplay}` : ''}) and approve both the payment and this application.
                          </span>
                        </label>
                      )}
                    </div>
                  ) : (
                    <p className="mt-2 text-xs text-slate-600">
                      No payment was required for this application. You can directly approve or reject after reviewing the form details above.
                    </p>
                  )}
                </div>

                {!isExam && (
                  <div className="rounded-xl border border-slate-200 bg-white p-4">
                    <label className="block text-xs font-extrabold uppercase tracking-wider text-slate-700">
                      Super Admin Review Remarks (Optional)
                    </label>
                    <input
                      type="text"
                      value={reviewNoteInput}
                      onChange={(e) => setReviewNoteInput(e.target.value)}
                      placeholder="e.g. Payment verified in UPI statement, all documents OK"
                      className="mt-2 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs focus:border-brand-500 focus:outline-none"
                    />
                  </div>
                )}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 bg-slate-50 px-6 py-4">
                <button
                  type="button"
                  onClick={() => setReviewingApp(null)}
                  className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-100"
                >
                  Close
                </button>
                <div className="flex flex-wrap items-center gap-2">
                  {appStatus !== 'rejected' && (
                    <button
                      type="button"
                      disabled={busyKey !== null}
                      onClick={() =>
                        isExam
                          ? decideExamApplication(examApp!.id, 'rejected', examApp!.candidateName)
                          : decideNgoApplication(ngoApp!.id, 'rejected', ngoApp!.applicantName, reviewNoteInput)
                      }
                      className="inline-flex items-center gap-1.5 rounded-xl border border-rose-300 bg-white px-4 py-2 text-xs font-bold text-rose-700 hover:bg-rose-50 disabled:opacity-50"
                    >
                      <XCircle className="h-4 w-4" /> Reject Application
                    </button>
                  )}
                  {appStatus !== 'approved' && (
                    <button
                      type="button"
                      disabled={busyKey !== null || (isPaid && !paymentVerifiedCheck)}
                      onClick={() =>
                        isExam
                          ? decideExamApplication(examApp!.id, 'approved', examApp!.candidateName)
                          : decideNgoApplication(ngoApp!.id, 'approved', ngoApp!.applicantName, reviewNoteInput)
                      }
                      className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-600 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      <CheckCircle2 className="h-4 w-4" />
                      {isPaid ? 'Verify Payment & Approve' : 'Approve Application'}
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
};
