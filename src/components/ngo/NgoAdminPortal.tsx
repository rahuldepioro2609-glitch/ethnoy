// Institute Admin NGO Management — integrated inside the existing Institute (`center`) dashboard.
// Strictly tenant-isolated by authenticated `institute_id` on `/api/ngo/admin/*`.
import React, { useCallback, useEffect, useState } from 'react';
import {
  Award,
  Bell,
  BookOpen,
  Briefcase,
  CheckCircle2,
  ClipboardList,
  Copy,
  Download,
  ExternalLink,
  Eye,
  FileText,
  GraduationCap,
  Heart,
  HeartHandshake,
  Mail,
  Megaphone,
  Play,
  Plus,
  Printer,
  QrCode,
  Radio,
  RefreshCw,
  Search,
  Send,
  ShieldCheck,
  Sparkles,
  Square,
  Trash2,
  Users,
  Video,
  X,
  XCircle,
} from 'lucide-react';
import { apiRequest } from '../../api';
import { formatInrFromPaise } from '../../utils/subscription';
import {
  NGO_MEMBERSHIP_CATEGORIES,
  formatMembershipDate,
  getMembershipCategory,
  type NgoMemberRecord,
  type NgoMembershipCategoryId,
} from '../../utils/ngoMembership';
import { NgoMemberDocuments } from '../site/NgoMemberDocuments';
import { NgoFundingEngineTab } from './NgoFundingEngineTab';
import { NgoSocialManagerTab } from './NgoSocialManagerTab';
import { NgoETestAdminTab } from './NgoETestAdminTab';
import { NgoErpPortal } from './NgoErpPortal';

interface NgoOverview {
  totalStudents: number;
  totalVolunteers: number;
  totalMembers: number;
  scholarshipApplications: number;
  freeEducationApplications: number;
  jobApplications: number;
  jobFeesPaise?: number;
  jobFeesPaidCount?: number;
  scholarshipFeesPaise?: number;
  scholarshipFeesPaidCount?: number;
  freeEducationFeesPaise?: number;
  grandTotalFundPaise?: number;
  contactEnquiries: number;
  pendingApprovals: number;
  totalDonationsCount?: number;
  verifiedDonationsCount?: number;
  totalDonationsPaise?: number;
  teamMembersCount?: number;
  storiesCount?: number;
  updatesCount?: number;
}

interface AdminApplication {
  id: string;
  application_code: string;
  user_id: string;
  applicant_name: string;
  contact_email: string;
  applicant_mobile?: string;
  program_type: 'scholarship' | 'free_education' | 'job';
  sub_category: string;
  form_data?: Record<string, unknown> | null;
  status: string;
  review_notes: string;
  fee_paise: number;
  utr_number?: string | null;
  created_at: string;
}

interface AdminStudent {
  user_id: string;
  student_code: string;
  display_name: string;
  contact_email: string;
  education_level: string;
  class_or_course: string;
  city: string;
  state: string;
  profile_completion_pct: number;
  verification_status: string;
  created_at: string;
}

interface AdminVolunteer {
  user_id: string;
  volunteer_code: string;
  display_name: string;
  contact_email: string;
  qualification: string;
  occupation: string;
  skills: string[];
  preferred_location: string;
  availability: string;
  verification_status: string;
  created_at: string;
}

interface AdminEnquiry {
  id: string;
  full_name: string;
  mobile: string;
  email: string;
  subject: string;
  message: string;
  status: 'new' | 'in_progress' | 'resolved' | 'closed' | string;
  admin_notes?: string;
  created_at: string;
}

interface AdminDonation {
  id: string;
  donation_code: string;
  donor_name: string;
  donor_mobile: string;
  donor_email: string;
  donor_pan?: string | null;
  donor_address?: string | null;
  donor_type?: string | null;
  want_80g?: boolean;
  purpose: string;
  amount_paise: number;
  utr_number: string;
  payment_gateway: string;
  razorpay_order_id?: string | null;
  razorpay_payment_id?: string | null;
  status: string;
  review_notes?: string;
  verified_at?: string | null;
  created_at: string;
}

interface AdminTeamMember {
  id: string;
  full_name: string;
  designation: string;
  photo_url: string;
  bio: string;
  display_order: number;
  is_active: boolean;
}

interface AdminStory {
  id: string;
  title: string;
  summary: string;
  student_name: string;
  image_url: string;
  video_url: string;
  display_order: number;
  is_published: boolean;
}

interface AdminUpdate {
  id: string;
  title: string;
  category: string;
  summary: string;
  badge_text: string;
  link_url: string;
  published_date: string;
  is_published: boolean;
}

interface AdminStaffMember {
  id: string;
  staff_code: string;
  username: string;
  full_name: string;
  email: string;
  mobile: string;
  designation: string;
  department: string;
  location: string;
  role_label: string;
  status: string;
  status_reason: string;
  last_login_at: string | null;
  login_count: number;
  reports_count: number;
  created_at: string;
}

interface AdminStaffReport {
  id: string;
  staff_id: string;
  staff_name: string;
  staff_code: string;
  designation: string;
  title: string;
  category: string;
  summary: string;
  location: string;
  beneficiaries_count: number;
  status: string;
  review_notes: string;
  created_at: string;
}

interface AdminLiveMeeting {
  id: string;
  roomCode: string;
  title: string;
  description: string;
  hostName: string;
  allowedRoles: string[];
  passcode: string;
  requiresPasscode: boolean;
  requireVerifiedId: boolean;
  status: 'scheduled' | 'live' | 'ended' | 'cancelled' | string;
  scheduledAt: string | null;
  startedAt: string | null;
  endedAt: string | null;
  attendeeCount: number;
  createdAt: string | null;
}

interface AdminLiveMeetingAttendee {
  id: string;
  participantName: string;
  participantId: string;
  role: string;
  isVerified: boolean;
  joinedAt: string | null;
}

const ALL_LIVE_MEET_ROLES = [
  { id: 'member', label: 'Members' },
  { id: 'volunteer', label: 'Volunteers' },
  { id: 'employee', label: 'Employees / Staff' },
  { id: 'trainee', label: 'Internship Trainees' },
  { id: 'interviewer', label: 'Interviewers' },
  { id: 'candidate', label: 'Candidates' },
] as const;

interface AdminCampaign {
  id: string;
  campaignCode: string;
  title: string;
  pillar: 'Education Support' | 'Health & Nutrition' | 'Women Empowerment' | 'Livelihood & Skills' | 'Community Development';
  summary: string;
  story: string;
  imageUrl: string;
  goalInr: number;
  raisedInr: number;
  percent: number;
  supportersCount: number;
  suggestedAmountInr: number;
  beneficiaryInfo: string;
  endDate: string | null;
  daysLeft: number;
  status: 'active' | 'paused' | 'completed' | 'archived';
  isFeatured: boolean;
  createdAt: string | null;
}

type AdminNgoTab =
  | 'overview'
  | 'ngo-erp'
  | 'live-meet'
  | 'campaigns'
  | 'funding-engine'
  | 'social-manager'
  | 'e-test'
  | 'jobs'
  | 'scholarships'
  | 'applications'
  | 'students'
  | 'volunteers'
  | 'staff'
  | 'partnerships'
  | 'donations'
  | 'team'
  | 'stories'
  | 'updates'
  | 'memberships'
  | 'enquiries'
  | 'actions';

interface ExtractedAppDoc {
  key: string;
  label: string;
  fileName: string;
  mimeType: string;
  dataUrl: string;
  isImage: boolean;
}

function escapeSlipHtml(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function extractApplicationDocuments(formData: Record<string, unknown> | null | undefined): ExtractedAppDoc[] {
  if (!formData || typeof formData !== 'object') return [];
  const docsRaw = formData.documents;
  if (!docsRaw || typeof docsRaw !== 'object') return [];
  const out: ExtractedAppDoc[] = [];
  for (const [key, val] of Object.entries(docsRaw as Record<string, unknown>)) {
    if (!val) continue;
    const label = key.replace(/([A-Z])/g, ' $1').replace(/_/g, ' ').replace(/^\w/, (c) => c.toUpperCase()).trim();
    if (typeof val === 'string' && val.trim()) {
      const trimmed = val.trim();
      const isImage = trimmed.startsWith('data:image/') || /\.(png|jpe?g|webp|gif)(\?|$)/i.test(trimmed);
      out.push({ key, label, fileName: label, mimeType: isImage ? 'image/*' : 'application/octet-stream', dataUrl: trimmed, isImage });
    } else if (typeof val === 'object') {
      const obj = val as Record<string, unknown>;
      const rawData = String(obj.dataBase64 || obj.dataUrl || obj.url || '').trim();
      if (!rawData) continue;
      const mimeType = String(obj.mimeType || 'application/octet-stream');
      const fileName = String(obj.fileName || obj.name || label);
      const dataUrl = rawData.startsWith('data:') || rawData.startsWith('http://') || rawData.startsWith('https://') || rawData.startsWith('/')
        ? rawData
        : `data:${mimeType};base64,${rawData}`;
      const isImage = mimeType.startsWith('image/') || dataUrl.startsWith('data:image/');
      out.push({ key, label, fileName, mimeType, dataUrl, isImage });
    }
  }
  return out;
}

function openApprovalSlip(app: AdminApplication): void {
  const fd = (app.form_data ?? {}) as Record<string, unknown>;
  const docs = extractApplicationDocuments(fd);
  const photoDoc = docs.find((d) => d.key.toLowerCase().includes('photo') && d.isImage);
  const programLabel = app.program_type === 'job'
    ? 'Job / Recruitment Application'
    : app.program_type === 'scholarship'
      ? 'Scholarship Application'
      : 'Free Education / Program Application';
  const postOrScheme = app.program_type === 'job'
    ? String(fd.jobPost || app.sub_category || 'Job Post')
    : app.program_type === 'scholarship'
      ? (Array.isArray(fd.selectedClasses) ? (fd.selectedClasses as unknown[]).join(', ') : String(app.sub_category || 'Scholarship'))
      : String(app.sub_category || fd.formTitle || 'Program');
  const mobile = app.applicant_mobile || String(fd.mobile || '—');
  const email = app.contact_email || String(fd.email || '—');
  const fatherName = String(fd.fatherName || '—');
  const motherName = String(fd.motherName || '—');
  const dob = String(fd.dateOfBirth || '—');
  const gender = String(fd.gender || '—');
  const category = String(fd.category || '—');
  const address = [fd.address, fd.block, fd.city, fd.district, fd.state, fd.pinCode]
    .map((v) => String(v || '').trim())
    .filter(Boolean)
    .join(', ') || '—';
  const paymentRef = String(fd.razorpayPaymentId || app.utr_number || fd.paymentRef || '—');
  const gateway = String(fd.paymentGateway || fd.paymentMethod || (paymentRef.startsWith('pay_') ? 'Razorpay' : 'UPI / Portal')).toUpperCase();
  const feeText = app.fee_paise > 0 ? formatInrFromPaise(app.fee_paise) : 'Free / ₹0';
  const submittedDate = new Date(app.created_at).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
  const issuedDate = new Date().toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });

  const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>Approval Slip - ${escapeSlipHtml(app.application_code)}</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; margin: 0; padding: 24px; background: #f8fafc; color: #0f172a; }
    .slip { max-width: 780px; margin: 0 auto; background: #fff; border: 2px solid #087A35; border-radius: 14px; overflow: hidden; box-shadow: 0 8px 28px rgba(15,23,42,.08); }
    .hdr { background: linear-gradient(90deg, #004B35, #087A35); color: #fff; padding: 20px 24px; display: flex; justify-content: space-between; align-items: center; }
    .hdr h1 { margin: 0; font-size: 20px; }
    .hdr p { margin: 4px 0 0; font-size: 12px; opacity: .9; }
    .badge { background: #dcfce7; color: #166534; font-weight: 800; padding: 6px 14px; border-radius: 999px; font-size: 12px; letter-spacing: .06em; }
    .body { padding: 22px 24px; }
    .top-grid { display: flex; justify-content: space-between; gap: 20px; align-items: flex-start; margin-bottom: 18px; }
    .photo { width: 108px; height: 126px; border: 1px solid #cbd5e1; border-radius: 8px; object-fit: cover; flex-shrink: 0; }
    table { width: 100%; border-collapse: collapse; font-size: 13px; }
    td { padding: 8px 10px; border: 1px solid #e2e8f0; vertical-align: top; }
    td.lbl { width: 32%; background: #f8fafc; font-weight: 700; color: #334155; }
    .note { margin-top: 16px; padding: 12px 14px; background: #f0fdf4; border: 1px solid #bbf7d0; border-radius: 8px; font-size: 12px; color: #166534; }
    .ftr { margin-top: 18px; display: flex; justify-content: space-between; align-items: center; font-size: 11px; color: #64748b; border-top: 1px dashed #cbd5e1; padding-top: 12px; }
    .actions { max-width: 780px; margin: 14px auto 0; text-align: right; }
    .btn { background: #087A35; color: #fff; border: 0; border-radius: 8px; padding: 10px 18px; font-weight: 700; cursor: pointer; font-size: 13px; }
    @media print { body { background: #fff; padding: 0; } .actions { display: none; } .slip { box-shadow: none; } }
  </style>
</head>
<body>
  <div class="slip">
    <div class="hdr">
      <div>
        <h1>OFFICIAL APPLICATION APPROVAL SLIP</h1>
        <p>${escapeSlipHtml(programLabel)} · Reference: <strong>${escapeSlipHtml(app.application_code)}</strong></p>
      </div>
      <span class="badge">APPROVED</span>
    </div>
    <div class="body">
      <div class="top-grid">
        <table>
          <tr><td class="lbl">Reference / Application Code</td><td><strong>${escapeSlipHtml(app.application_code)}</strong></td></tr>
          <tr><td class="lbl">Applied For (Post / Scheme)</td><td><strong>${escapeSlipHtml(postOrScheme)}</strong></td></tr>
          <tr><td class="lbl">Applicant Full Name</td><td><strong>${escapeSlipHtml(app.applicant_name)}</strong></td></tr>
          <tr><td class="lbl">Father's / Mother's Name</td><td>${escapeSlipHtml(fatherName)} / ${escapeSlipHtml(motherName)}</td></tr>
          <tr><td class="lbl">DOB / Gender / Category</td><td>${escapeSlipHtml(dob)} · ${escapeSlipHtml(gender)} · ${escapeSlipHtml(category)}</td></tr>
          <tr><td class="lbl">Mobile / Email</td><td>${escapeSlipHtml(mobile)} · ${escapeSlipHtml(email)}</td></tr>
          <tr><td class="lbl">Address</td><td>${escapeSlipHtml(address)}</td></tr>
          <tr><td class="lbl">Fee Paid</td><td><strong>${escapeSlipHtml(feeText)}</strong></td></tr>
          <tr><td class="lbl">Payment Gateway / Reference</td><td>${escapeSlipHtml(gateway)} · ${escapeSlipHtml(paymentRef)}</td></tr>
          <tr><td class="lbl">Submitted Date / Approval Slip Date</td><td>${escapeSlipHtml(submittedDate)} / ${escapeSlipHtml(issuedDate)}</td></tr>
        </table>
        ${photoDoc ? `<img class="photo" src="${escapeSlipHtml(photoDoc.dataUrl)}" alt="Applicant Photo" />` : ''}
      </div>
      ${app.review_notes ? `<div class="note"><strong>Admin Review Note:</strong> ${escapeSlipHtml(app.review_notes)}</div>` : ''}
      <div class="ftr">
        <span>Digitally verified approval slip generated from NGO ERP Dashboard.</span>
        <span>Status: <strong>APPROVED</strong></span>
      </div>
    </div>
  </div>
  <div class="actions">
    <button class="btn" onclick="window.print()">Print / Save as PDF</button>
  </div>
</body>
</html>`;
  const win = window.open('', '_blank', 'width=860,height=780');
  if (win) {
    win.document.open();
    win.document.write(html);
    win.document.close();
  }
}

export const NgoAdminPortal: React.FC = () => {
  const [activeTab, setActiveTab] = useState<AdminNgoTab>('overview');
  const [selectedAppForReview, setSelectedAppForReview] = useState<AdminApplication | null>(null);
  const [liveMeets, setLiveMeets] = useState<AdminLiveMeeting[]>([]);
  const [campaigns, setCampaigns] = useState<AdminCampaign[]>([]);
  const [campaignSaving, setCampaignSaving] = useState(false);
  const [campaignForm, setCampaignForm] = useState({
    title: '',
    pillar: 'Education Support' as AdminCampaign['pillar'],
    goalInr: '100000',
    suggestedAmountInr: '1000',
    endDate: '',
    summary: '',
    beneficiaryInfo: '',
    imageUrl: '',
    isFeatured: true,
  });
  const [liveMeetSaving, setLiveMeetSaving] = useState(false);
  const [liveMeetForm, setLiveMeetForm] = useState({
    title: '',
    description: '',
    hostName: '',
    scheduledAt: '',
    passcode: '',
    requireVerifiedId: false,
    allowedRoles: ['member', 'volunteer', 'employee', 'trainee', 'interviewer', 'candidate'] as string[],
  });
  const [expandedAttendeesId, setExpandedAttendeesId] = useState<string | null>(null);
  const [attendeesByMeeting, setAttendeesByMeeting] = useState<Record<string, AdminLiveMeetingAttendee[]>>({});
  const [attendeesLoading, setAttendeesLoading] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [overview, setOverview] = useState<NgoOverview | null>(null);
  const [applications, setApplications] = useState<AdminApplication[]>([]);
  const [students, setStudents] = useState<AdminStudent[]>([]);
  const [volunteers, setVolunteers] = useState<AdminVolunteer[]>([]);
  const [staffMembers, setStaffMembers] = useState<AdminStaffMember[]>([]);
  const [staffReports, setStaffReports] = useState<AdminStaffReport[]>([]);
  const [enquiries, setEnquiries] = useState<AdminEnquiry[]>([]);
  const [donations, setDonations] = useState<AdminDonation[]>([]);
  const [totalVerifiedDonationPaise, setTotalVerifiedDonationPaise] = useState(0);
  const [teamMembers, setTeamMembers] = useState<AdminTeamMember[]>([]);
  const [stories, setStories] = useState<AdminStory[]>([]);
  const [updates, setUpdates] = useState<AdminUpdate[]>([]);
  const [memberships, setMemberships] = useState<NgoMemberRecord[]>([]);
  const [previewMember, setPreviewMember] = useState<NgoMemberRecord | null>(null);
  const [memberForm, setMemberForm] = useState({
    applicantName: '',
    category: 'general' as NgoMembershipCategoryId,
    mobile: '',
    email: '',
    dateOfBirth: '',
    city: '',
    state: '',
    utrNumber: '',
  });
  const [staffForm, setStaffForm] = useState({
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
  const [staffSaving, setStaffSaving] = useState(false);

  const [programFilter, setProgramFilter] = useState<string>('all');
  const [reviewNotes, setReviewNotes] = useState<Record<string, string>>({});
  const [enquiryNotes, setEnquiryNotes] = useState<Record<string, string>>({});
  const [enquiryStatuses, setEnquiryStatuses] = useState<Record<string, string>>({});

  // Volunteer assignment form
  const [assignVolId, setAssignVolId] = useState('');
  const [assignForm, setAssignForm] = useState({ projectTitle: '', roleTitle: 'Field Volunteer', location: '', hoursLogged: 0, activityNotes: '' });

  // Team / Stories / Updates CMS forms
  const [teamForm, setTeamForm] = useState({ fullName: '', designation: 'Member', photoUrl: '', bio: '', displayOrder: 0 });
  const [storyForm, setStoryForm] = useState({ title: '', studentName: '', summary: '', imageUrl: '', videoUrl: '', displayOrder: 0 });
  const [updateForm, setUpdateForm] = useState({
    title: '',
    category: 'announcement' as 'announcement' | 'scholarship' | 'recruitment' | 'event' | 'news',
    badgeText: 'New',
    publishedDate: new Date().toISOString().slice(0, 10),
    summary: '',
    linkUrl: '',
  });
  const [updateSearch, setUpdateSearch] = useState('');
  const [updateFilter, setUpdateFilter] = useState<'all' | 'published' | 'hidden'>('all');

  // Certificate & Notification forms
  const [certForm, setCertForm] = useState({
    userId: '',
    recipientRole: 'candidate' as 'candidate' | 'volunteer' | 'member',
    certificateType: 'scholarship' as 'membership' | 'scholarship' | 'free_education' | 'volunteer' | 'appreciation',
    title: '',
  });
  const [notifForm, setNotifForm] = useState({
    userId: '',
    title: '',
    body: '',
    category: 'general',
  });

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [ovRes, appRes, stuRes, volRes, enqRes, donRes, teamRes, storyRes, updRes, staffRes, memRes, liveRes, campRes] = await Promise.all([
        apiRequest<{ overview: NgoOverview }>('/api/ngo/admin/overview'),
        apiRequest<{ applications: AdminApplication[] }>('/api/ngo/admin/applications'),
        apiRequest<{ students: AdminStudent[] }>('/api/ngo/admin/students'),
        apiRequest<{ volunteers: AdminVolunteer[] }>('/api/ngo/admin/volunteers'),
        apiRequest<{ enquiries: AdminEnquiry[] }>('/api/ngo/admin/enquiries'),
        apiRequest<{ donations: AdminDonation[]; totalVerifiedPaise: number }>('/api/ngo/admin/donations').catch(() => ({ donations: [], totalVerifiedPaise: 0 })),
        apiRequest<{ teamMembers: AdminTeamMember[] }>('/api/ngo/admin/team').catch(() => ({ teamMembers: [] })),
        apiRequest<{ stories: AdminStory[] }>('/api/ngo/admin/stories').catch(() => ({ stories: [] })),
        apiRequest<{ updates: AdminUpdate[] }>('/api/ngo/admin/updates').catch(() => ({ updates: [] })),
        apiRequest<{ staff: AdminStaffMember[]; reports: AdminStaffReport[] }>('/api/ngo/admin/staff').catch(() => ({ staff: [], reports: [] })),
        apiRequest<{ memberships: NgoMemberRecord[] }>('/api/ngo/admin/memberships').catch(() => ({ memberships: [] })),
        apiRequest<{ meetings: AdminLiveMeeting[] }>('/api/ngo/admin/live-meets').catch(() => ({ meetings: [] })),
        apiRequest<{ campaigns: AdminCampaign[] }>('/api/ngo/admin/campaigns').catch(() => ({ campaigns: [] })),
      ]);
      setOverview(ovRes.overview);
      setApplications(appRes.applications ?? []);
      setStudents(stuRes.students ?? []);
      setVolunteers(volRes.volunteers ?? []);
      setStaffMembers(staffRes.staff ?? []);
      setStaffReports(staffRes.reports ?? []);
      setEnquiries(enqRes.enquiries ?? []);
      setDonations(donRes.donations ?? []);
      setTotalVerifiedDonationPaise(donRes.totalVerifiedPaise ?? 0);
      setTeamMembers(teamRes.teamMembers ?? []);
      setStories(storyRes.stories ?? []);
      setUpdates(updRes.updates ?? []);
      setMemberships(memRes.memberships ?? []);
      setLiveMeets(liveRes.meetings ?? []);
      setCampaigns(campRes.campaigns ?? []);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not load NGO admin portal.');
    } finally {
      setLoading(false);
    }
  }, []);

  const handleCreateCampaign = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!campaignForm.title.trim()) {
      setError('Campaign title is required.');
      return;
    }
    setCampaignSaving(true);
    setError(null);
    setNotice(null);
    try {
      const res = await apiRequest<{ campaign: AdminCampaign }>('/api/ngo/admin/campaigns', {
        method: 'POST',
        body: JSON.stringify({
          title: campaignForm.title.trim(),
          pillar: campaignForm.pillar,
          goalInr: Number(campaignForm.goalInr) || 100000,
          suggestedAmountInr: Number(campaignForm.suggestedAmountInr) || 1000,
          endDate: campaignForm.endDate,
          summary: campaignForm.summary.trim(),
          beneficiaryInfo: campaignForm.beneficiaryInfo.trim(),
          imageUrl: campaignForm.imageUrl.trim(),
          isFeatured: campaignForm.isFeatured,
        }),
      });
      setCampaigns((prev) => [res.campaign, ...prev]);
      setCampaignForm({
        title: '',
        pillar: 'Education Support',
        goalInr: '100000',
        suggestedAmountInr: '1000',
        endDate: '',
        summary: '',
        beneficiaryInfo: '',
        imageUrl: '',
        isFeatured: true,
      });
      setNotice(`Crowdfunding campaign "${res.campaign.title}" published live on your NGO website.`);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not create campaign.');
    } finally {
      setCampaignSaving(false);
    }
  };

  const handleUpdateCampaignStatus = async (campaignId: string, status: AdminCampaign['status']) => {
    setError(null);
    setNotice(null);
    try {
      const res = await apiRequest<{ campaign: AdminCampaign }>(`/api/ngo/admin/campaigns/${encodeURIComponent(campaignId)}`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      setCampaigns((prev) =>
        status === 'archived'
          ? prev.filter((c) => c.id !== campaignId)
          : prev.map((c) => (c.id === campaignId ? res.campaign : c)),
      );
      setNotice(`Campaign status updated to ${status}.`);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not update campaign status.');
    }
  };

  const [donationBusyId, setDonationBusyId] = useState<string | null>(null);

  const handleDonationDecision = async (donationId: string, status: 'verified' | 'rejected') => {
    setDonationBusyId(donationId);
    setError(null);
    setNotice(null);
    try {
      const res = await apiRequest<{ donation: AdminDonation }>(`/api/ngo/admin/donations/${encodeURIComponent(donationId)}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      setDonations((prev) => {
        const next = status === 'rejected'
          ? prev.filter((d) => d.id !== donationId)
          : prev.map((d) => (d.id === donationId ? { ...d, ...res.donation } : d));
        setTotalVerifiedDonationPaise(
          next.filter((d) => d.status === 'verified').reduce((sum, d) => sum + Number(d.amount_paise || 0), 0),
        );
        return next;
      });
      setNotice(
        status === 'verified'
          ? `Donation ${res.donation.donation_code} verified! 80G slip is ready to download.`
          : `Donation ${res.donation.donation_code} marked as rejected.`,
      );
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not update donation verification status.');
    } finally {
      setDonationBusyId(null);
    }
  };

  const handleDownloadDonationSlip = async (donation: AdminDonation) => {
    setDonationBusyId(donation.id);
    setError(null);
    try {
      const response = await fetch(`/api/ngo/admin/donations/${encodeURIComponent(donation.id)}/receipt-pdf`, {
        method: 'GET',
        credentials: 'include',
      });
      if (!response.ok) {
        const errBody = (await response.json().catch(() => ({}))) as { error?: string };
        throw new Error(errBody.error || 'Could not generate 80G receipt slip PDF.');
      }
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `80G-Receipt-${donation.donation_code.replace(/[^A-Za-z0-9_-]/g, '')}.pdf`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 4000);
      setNotice(`80G receipt slip downloaded for ${donation.donation_code}.`);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not download 80G receipt slip.');
    } finally {
      setDonationBusyId(null);
    }
  };

  const handleCreateLiveMeet = async (startNow: boolean) => {
    if (!liveMeetForm.title.trim()) {
      setError('Meeting title is required.');
      return;
    }
    if (liveMeetForm.allowedRoles.length === 0) {
      setError('Select at least one allowed participant role.');
      return;
    }
    setLiveMeetSaving(true);
    setError(null);
    setNotice(null);
    try {
      const res = await apiRequest<{ meeting: AdminLiveMeeting; message?: string }>('/api/ngo/admin/live-meets', {
        method: 'POST',
        body: JSON.stringify({
          title: liveMeetForm.title.trim(),
          description: liveMeetForm.description.trim(),
          hostName: liveMeetForm.hostName.trim(),
          scheduledAt: liveMeetForm.scheduledAt ? new Date(liveMeetForm.scheduledAt).toISOString() : null,
          passcode: liveMeetForm.passcode.trim(),
          requireVerifiedId: liveMeetForm.requireVerifiedId,
          allowedRoles: liveMeetForm.allowedRoles,
          startNow,
        }),
      });
      setNotice(res.message || `Live Meet created (${res.meeting.roomCode}).`);
      setLiveMeetForm((prev) => ({
        ...prev,
        title: '',
        description: '',
        scheduledAt: '',
        passcode: '',
      }));
      await loadAll();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not create Live Meet.');
    } finally {
      setLiveMeetSaving(false);
    }
  };

  const handleUpdateLiveMeetStatus = async (id: string, status: 'live' | 'ended' | 'cancelled') => {
    setError(null);
    setNotice(null);
    try {
      await apiRequest(`/api/ngo/admin/live-meets/${encodeURIComponent(id)}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      setNotice(
        status === 'live'
          ? 'Meeting is now LIVE! Participants can now join from your NGO website.'
          : status === 'ended'
            ? 'Live Meet ended. New participants can no longer join.'
            : 'Meeting cancelled.',
      );
      await loadAll();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not update meeting status.');
    }
  };

  const handleToggleAttendees = async (meetingId: string) => {
    if (expandedAttendeesId === meetingId) {
      setExpandedAttendeesId(null);
      return;
    }
    setExpandedAttendeesId(meetingId);
    setAttendeesLoading(true);
    try {
      const res = await apiRequest<{ attendees: AdminLiveMeetingAttendee[] }>(
        `/api/ngo/admin/live-meets/${encodeURIComponent(meetingId)}/attendees`,
      );
      setAttendeesByMeeting((prev) => ({ ...prev, [meetingId]: res.attendees ?? [] }));
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not load attendees.');
    } finally {
      setAttendeesLoading(false);
    }
  };

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const updateApplicationStatus = async (id: string, status: 'under_review' | 'approved' | 'rejected') => {
    setError(null);
    setNotice(null);
    try {
      await apiRequest(`/api/ngo/admin/applications/${encodeURIComponent(id)}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status, reviewNotes: reviewNotes[id] ?? '' }),
      });
      if (status === 'rejected') {
        setSelectedAppForReview((prev) => (prev?.id === id ? null : prev));
      }
      setNotice(status === 'rejected' ? 'Application rejected and removed from active list.' : `Application marked as ${status.replace(/_/g, ' ')}.`);
      await loadAll();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not update application status.');
    }
  };

  const updateVerification = async (kind: 'students' | 'volunteers', userId: string, verificationStatus: 'verified' | 'rejected') => {
    setError(null);
    setNotice(null);
    try {
      await apiRequest(`/api/ngo/admin/${kind}/${encodeURIComponent(userId)}/verification`, {
        method: 'PATCH',
        body: JSON.stringify({ verificationStatus }),
      });
      setNotice(`${kind === 'students' ? 'Student' : 'Volunteer'} marked as ${verificationStatus}.`);
      await loadAll();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not update verification status.');
    }
  };

  const handleAssignVolunteer = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!assignVolId) return;
    setError(null);
    setNotice(null);
    try {
      await apiRequest(`/api/ngo/admin/volunteers/${encodeURIComponent(assignVolId)}/assignments`, {
        method: 'POST',
        body: JSON.stringify({
          projectTitle: assignForm.projectTitle.trim(),
          roleTitle: assignForm.roleTitle.trim(),
          location: assignForm.location.trim(),
          status: 'assigned',
          hoursLogged: Number(assignForm.hoursLogged) || 0,
          activityNotes: assignForm.activityNotes.trim(),
        }),
      });
      setNotice('Volunteer project assignment created.');
      setAssignForm({ projectTitle: '', roleTitle: 'Field Volunteer', location: '', hoursLogged: 0, activityNotes: '' });
      setAssignVolId('');
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not assign volunteer project.');
    }
  };

  const handleEnquirySave = async (enquiry: AdminEnquiry) => {
    setError(null);
    setNotice(null);
    try {
      await apiRequest(`/api/ngo/admin/enquiries/${encodeURIComponent(enquiry.id)}`, {
        method: 'PATCH',
        body: JSON.stringify({
          status: enquiryStatuses[enquiry.id] || enquiry.status || 'in_progress',
          adminNotes: enquiryNotes[enquiry.id] ?? enquiry.admin_notes ?? '',
        }),
      });
      setNotice('Enquiry status updated.');
      await loadAll();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not update enquiry.');
    }
  };

  const handleAddTeamMember = async (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);
    setNotice(null);
    try {
      await apiRequest('/api/ngo/admin/team', {
        method: 'POST',
        body: JSON.stringify({
          fullName: teamForm.fullName.trim(),
          designation: teamForm.designation.trim(),
          photoUrl: teamForm.photoUrl.trim(),
          bio: teamForm.bio.trim(),
          displayOrder: Number(teamForm.displayOrder) || teamMembers.length + 1,
          isActive: true,
        }),
      });
      setNotice('Team member added.');
      setTeamForm({ fullName: '', designation: 'Member', photoUrl: '', bio: '', displayOrder: 0 });
      await loadAll();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not add team member.');
    }
  };

  const handleSeedDefaultTeam = async () => {
    setError(null);
    setNotice(null);
    try {
      const res = await apiRequest<{ inserted: number }>('/api/ngo/admin/team/seed-defaults', { method: 'POST' });
      setNotice(res.inserted > 0 ? `Seeded ${res.inserted} default GROW INDIA team members.` : 'Team already has members.');
      await loadAll();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not seed default team.');
    }
  };

  const handlePatchTeam = async (id: string, patch: { isActive?: boolean; removed?: boolean }) => {
    setError(null);
    setNotice(null);
    try {
      await apiRequest(`/api/ngo/admin/team/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        body: JSON.stringify(patch),
      });
      setNotice(patch.removed ? 'Team member removed.' : 'Team member updated.');
      await loadAll();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not update team member.');
    }
  };

  const handleAddStory = async (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);
    setNotice(null);
    try {
      await apiRequest('/api/ngo/admin/stories', {
        method: 'POST',
        body: JSON.stringify({
          title: storyForm.title.trim(),
          studentName: storyForm.studentName.trim(),
          summary: storyForm.summary.trim(),
          imageUrl: storyForm.imageUrl.trim(),
          videoUrl: storyForm.videoUrl.trim(),
          displayOrder: Number(storyForm.displayOrder) || stories.length + 1,
          isPublished: true,
        }),
      });
      setNotice('Success story published.');
      setStoryForm({ title: '', studentName: '', summary: '', imageUrl: '', videoUrl: '', displayOrder: 0 });
      await loadAll();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not create success story.');
    }
  };

  const handlePatchStory = async (id: string, patch: { isPublished?: boolean; removed?: boolean }) => {
    setError(null);
    setNotice(null);
    try {
      await apiRequest(`/api/ngo/admin/stories/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        body: JSON.stringify(patch),
      });
      setNotice(patch.removed ? 'Success story removed.' : 'Success story updated.');
      await loadAll();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not update success story.');
    }
  };

  const handleAddUpdate = async (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);
    setNotice(null);
    try {
      await apiRequest('/api/ngo/admin/updates', {
        method: 'POST',
        body: JSON.stringify({
          title: updateForm.title.trim(),
          category: updateForm.category || 'announcement',
          badgeText: updateForm.badgeText.trim(),
          publishedDate: updateForm.publishedDate,
          summary: updateForm.summary.trim(),
          linkUrl: updateForm.linkUrl.trim(),
          isPublished: true,
        }),
      });
      setNotice('Latest update published.');
      setUpdateForm({
        title: '',
        category: 'announcement',
        badgeText: 'New',
        publishedDate: new Date().toISOString().slice(0, 10),
        summary: '',
        linkUrl: '',
      });
      await loadAll();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not publish update.');
    }
  };

  const handlePatchUpdate = async (id: string, patch: { isPublished?: boolean; removed?: boolean }) => {
    setError(null);
    setNotice(null);
    try {
      await apiRequest(`/api/ngo/admin/updates/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        body: JSON.stringify(patch),
      });
      setNotice(patch.removed ? 'Update removed.' : 'Update status saved.');
      await loadAll();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not update announcement.');
    }
  };

  const handleIssueCertificate = async (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);
    setNotice(null);
    try {
      const res = await apiRequest<{ certificate: { certificate_code: string } }>('/api/ngo/admin/certificates', {
        method: 'POST',
        body: JSON.stringify({
          userId: certForm.userId.trim(),
          recipientRole: certForm.recipientRole,
          certificateType: certForm.certificateType,
          title: certForm.title.trim(),
        }),
      });
      setNotice(`Certificate issued! Verification Code: ${res.certificate.certificate_code}`);
      setCertForm((prev) => ({ ...prev, title: '' }));
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not issue certificate.');
    }
  };

  const handleSendNotification = async (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);
    setNotice(null);
    try {
      await apiRequest('/api/ngo/admin/notifications', {
        method: 'POST',
        body: JSON.stringify({
          userId: notifForm.userId.trim(),
          title: notifForm.title.trim(),
          body: notifForm.body.trim(),
          category: notifForm.category.trim() || 'general',
        }),
      });
      setNotice('Notification sent successfully.');
      setNotifForm((prev) => ({ ...prev, title: '', body: '' }));
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not send notification.');
    }
  };

  const jobApplicationsList = applications.filter((a) => a.program_type === 'job');
  const totalJobFeePaise = jobApplicationsList.reduce((sum, a) => sum + Number(a.fee_paise || 0), 0);
  const scholarshipApplicationsList = applications.filter((a) => a.program_type === 'scholarship');
  const totalScholarshipFeePaise = scholarshipApplicationsList.reduce((sum, a) => sum + Number(a.fee_paise || 0), 0);
  const freeEduFeePaise = applications
    .filter((a) => a.program_type === 'free_education')
    .reduce((sum, a) => sum + Number(a.fee_paise || 0), 0);

  const overviewJobFeesPaise = overview?.jobFeesPaise ?? totalJobFeePaise;
  const overviewScholarshipFeesPaise = overview?.scholarshipFeesPaise ?? totalScholarshipFeePaise;
  const overviewDonationsPaise = overview?.totalDonationsPaise ?? totalVerifiedDonationPaise;
  const overviewGrandTotalFundPaise = overview?.grandTotalFundPaise ?? (overviewJobFeesPaise + overviewScholarshipFeesPaise + freeEduFeePaise + overviewDonationsPaise);

  const filteredApps = programFilter === 'all'
    ? applications
    : applications.filter((a) => a.program_type === programFilter);

  const partnerships = enquiries.filter((e) => /^partnership application/i.test(e.subject));
  const generalEnquiries = enquiries.filter((e) => !/^partnership application/i.test(e.subject));

  const recipientOptions = [
    ...students.map((s) => ({ id: s.user_id, label: `Student: ${s.display_name} (${s.student_code})` })),
    ...volunteers.map((v) => ({ id: v.user_id, label: `Volunteer: ${v.display_name} (${v.volunteer_code})` })),
  ];

  return (
    <section className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-emerald-200 bg-gradient-to-r from-[#004B35] via-[#087A35] to-[#21B34B] p-5 text-white shadow-sm">
        <div className="flex items-center gap-3">
          <span className="grid h-12 w-12 place-items-center rounded-xl bg-white/15">
            <HeartHandshake className="h-6 w-6 text-amber-300" />
          </span>
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-emerald-100">Tenant-Scoped NGO Operations &amp; CMS</p>
            <h2 className="text-xl font-black">NGO Applications, Donations, Team, Stories &amp; Updates</h2>
            <p className="mt-0.5 text-xs text-emerald-50">Manage your organization&apos;s students, volunteers, donations, team carousel, success stories, latest updates, certificates, and enquiries.</p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => void loadAll()}
          disabled={loading}
          className="inline-flex items-center gap-1.5 rounded-lg bg-white/15 px-3 py-1.5 text-xs font-bold text-white hover:bg-white/25 disabled:opacity-60"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} /> Refresh
        </button>
      </div>

      {notice && (
        <div role="status" className="flex items-center justify-between rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-900">
          <span className="flex items-center gap-2"><CheckCircle2 className="h-4 w-4 text-emerald-700" />{notice}</span>
          <button type="button" onClick={() => setNotice(null)} className="text-xs underline">Dismiss</button>
        </div>
      )}
      {error && (
        <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-800">
          {error}
        </div>
      )}

      {/* Sub-navigation */}
      <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-3">
        {([
          { id: 'overview', label: 'Overview', icon: ShieldCheck },
          { id: 'ngo-erp', label: 'NGO ERP Suite', icon: ClipboardList },
          { id: 'live-meet', label: `Live Meet (${liveMeets.filter((m) => m.status === 'live').length} Live / ${liveMeets.length})`, icon: Video },
          { id: 'campaigns', label: `Crowdfunding (${campaigns.filter((c) => c.status === 'active').length} Active)`, icon: Sparkles },
          { id: 'funding-engine', label: 'Funding Engine & CSR', icon: QrCode },
          { id: 'social-manager', label: 'Social Media Manager', icon: Megaphone },
          { id: 'e-test', label: 'E-Test Portal', icon: GraduationCap },
          { id: 'jobs', label: `Job Applications (${jobApplicationsList.length})`, icon: Briefcase },
          { id: 'scholarships', label: `Scholarship (${scholarshipApplicationsList.length})`, icon: GraduationCap },
          { id: 'applications', label: `All Applications (${applications.length})`, icon: ClipboardList },
          { id: 'students', label: `Students (${students.length})`, icon: GraduationCap },
          { id: 'volunteers', label: `Volunteers (${volunteers.length})`, icon: Users },
          { id: 'staff', label: `Staff (${staffMembers.length})`, icon: Briefcase },
          { id: 'partnerships', label: `Partnerships (${partnerships.length})`, icon: HeartHandshake },
          { id: 'donations', label: `Donations (${donations.length})`, icon: Heart },
          { id: 'team', label: `Team (${teamMembers.length})`, icon: Users },
          { id: 'stories', label: `Stories (${stories.length})`, icon: BookOpen },
          { id: 'updates', label: `Upload Notification (${updates.length})`, icon: Megaphone },
          { id: 'memberships', label: `Memberships (${memberships.length})`, icon: Award },
          { id: 'enquiries', label: `Enquiries (${generalEnquiries.length})`, icon: Mail },
          { id: 'actions', label: 'Certificates & Alerts', icon: Award },
        ] as const).map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setActiveTab(t.id)}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-extrabold transition ${
                activeTab === t.id ? 'bg-[#087A35] text-white' : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              <Icon className="h-4 w-4" /> {t.label}
            </button>
          );
        })}
      </div>

      {/* OVERVIEW */}
      {activeTab === 'overview' && (
        <div className="space-y-5">
          {/* Fund Breakdown Summary: Job + Scholarship + Donations -> Grand Total */}
          <div className="rounded-2xl border border-emerald-200 bg-white p-5 shadow-xs">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-base font-extrabold text-[#102B55]">Total Fund &amp; Fee Collection Breakdown</h3>
                <p className="text-xs text-slate-500">Separate category-wise collections for Job Fees, Scholarship Fees, and Verified Donations with combined Grand Total.</p>
              </div>
            </div>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <button
                type="button"
                onClick={() => setActiveTab('jobs')}
                className="rounded-xl border border-sky-200 bg-sky-50/70 p-4 text-left transition hover:border-sky-300 hover:bg-sky-50"
              >
                <p className="text-[11px] font-bold uppercase tracking-wide text-sky-700">Job Application Fund</p>
                <p className="mt-1.5 font-mono text-2xl font-black text-[#102B55]">{formatInrFromPaise(overviewJobFeesPaise)}</p>
                <p className="mt-1 text-[11px] font-semibold text-sky-700">
                  {overview?.jobFeesPaidCount ?? jobApplicationsList.filter((a) => a.fee_paise > 0).length} paid · {overview?.jobApplications ?? jobApplicationsList.length} applications
                </p>
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('scholarships')}
                className="rounded-xl border border-violet-200 bg-violet-50/70 p-4 text-left transition hover:border-violet-300 hover:bg-violet-50"
              >
                <p className="text-[11px] font-bold uppercase tracking-wide text-violet-700">Scholarship Fund</p>
                <p className="mt-1.5 font-mono text-2xl font-black text-[#5B21B6]">{formatInrFromPaise(overviewScholarshipFeesPaise)}</p>
                <p className="mt-1 text-[11px] font-semibold text-violet-700">
                  {overview?.scholarshipFeesPaidCount ?? scholarshipApplicationsList.filter((a) => a.fee_paise > 0).length} paid · {overview?.scholarshipApplications ?? scholarshipApplicationsList.length} applications
                </p>
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('donations')}
                className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-4 text-left transition hover:border-emerald-300 hover:bg-emerald-50"
              >
                <p className="text-[11px] font-bold uppercase tracking-wide text-emerald-700">Verified Donations Fund</p>
                <p className="mt-1.5 font-mono text-2xl font-black text-[#087A35]">{formatInrFromPaise(overviewDonationsPaise)}</p>
                <p className="mt-1 text-[11px] font-semibold text-emerald-700">
                  {overview?.verifiedDonationsCount ?? donations.filter((d) => d.status === 'verified').length} verified / {overview?.totalDonationsCount ?? donations.length} total
                </p>
              </button>
              <div className="rounded-xl border border-[#087A35] bg-gradient-to-br from-[#004B35] to-[#087A35] p-4 text-white shadow-sm">
                <p className="text-[11px] font-bold uppercase tracking-wide text-emerald-100">Grand Total Fund</p>
                <p className="mt-1.5 font-mono text-2xl font-black text-white">{formatInrFromPaise(overviewGrandTotalFundPaise)}</p>
                <p className="mt-1 text-[11px] font-semibold text-emerald-100">Job + Scholarship + Donations</p>
              </div>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {[
              { label: 'Approved Students', value: overview?.totalStudents ?? students.length, tone: 'text-[#102B55]' },
              { label: 'Approved Volunteers', value: overview?.totalVolunteers ?? volunteers.length, tone: 'text-[#087A35]' },
              { label: 'Approved Partnerships', value: partnerships.length, tone: 'text-[#1D4ED8]' },
              { label: 'Pending Approvals', value: overview?.pendingApprovals ?? 0, tone: 'text-amber-700' },
              { label: 'Scholarship Applications', value: overview?.scholarshipApplications ?? scholarshipApplicationsList.length, tone: 'text-[#5B21B6]' },
              { label: 'Free Education Apps', value: overview?.freeEducationApplications ?? 0, tone: 'text-emerald-700' },
              { label: 'Job Applications', value: overview?.jobApplications ?? jobApplicationsList.length, tone: 'text-sky-700' },
              { label: 'Team Members', value: overview?.teamMembersCount ?? teamMembers.length, tone: 'text-[#102B55]' },
              { label: 'Success Stories', value: overview?.storiesCount ?? stories.length, tone: 'text-emerald-700' },
              { label: 'Latest Updates', value: overview?.updatesCount ?? updates.length, tone: 'text-amber-700' },
              { label: 'Contact Enquiries', value: overview?.contactEnquiries ?? 0, tone: 'text-sky-700' },
            ].map((card) => (
              <div key={card.label} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs">
                <p className="text-xs font-bold text-slate-500">{card.label}</p>
                <p className={`mt-2 text-2xl font-black ${card.tone}`}>{card.value}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* JOB APPLICATIONS */}
      {activeTab === 'jobs' && (
        <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-base font-extrabold text-[#102B55]">Job Applications &amp; Fee Ledger</h3>
              <p className="text-xs text-slate-500">Compact list of active recruitment applications. Approved records are locked with printable Approval Slip.</p>
            </div>
            <div className="rounded-xl border border-sky-200 bg-sky-50 px-4 py-2 text-right">
              <p className="text-[10px] font-bold uppercase text-sky-700">Total Job Fee Collected</p>
              <p className="font-mono text-lg font-black text-[#102B55]">{formatInrFromPaise(totalJobFeePaise)}</p>
            </div>
          </div>
          {jobApplicationsList.length === 0 ? (
            <p className="rounded-xl border border-dashed border-slate-200 bg-slate-50 p-6 text-center text-sm text-slate-500">No active job applications.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[780px] text-left text-xs">
                <thead className="border-b border-slate-200 bg-slate-50 uppercase text-slate-500">
                  <tr>
                    <th className="px-3 py-2.5">Ref Code</th>
                    <th className="px-3 py-2.5">Applicant</th>
                    <th className="px-3 py-2.5">Post &amp; Category</th>
                    <th className="px-3 py-2.5">Fee / Payment</th>
                    <th className="px-3 py-2.5">Status</th>
                    <th className="px-3 py-2.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {jobApplicationsList.map((app) => {
                    const fd = (app.form_data ?? {}) as Record<string, unknown>;
                    const jobPost = String(fd.jobPost || app.sub_category || 'Job Application');
                    const category = String(fd.category || '');
                    const mobile = app.applicant_mobile || String(fd.mobile || '');
                    const paymentRef = String(fd.razorpayPaymentId || app.utr_number || '');
                    const isApproved = app.status === 'approved';
                    return (
                      <tr key={app.id} className="hover:bg-slate-50/70">
                        <td className="px-3 py-2.5 font-mono font-bold text-[#102B55]">
                          {app.application_code}
                          <p className="text-[10px] font-normal text-slate-400">{new Date(app.created_at).toLocaleDateString('en-IN')}</p>
                        </td>
                        <td className="px-3 py-2.5">
                          <p className="font-bold text-slate-900">{app.applicant_name}</p>
                          <p className="text-[11px] text-slate-500">{[mobile, app.contact_email].filter(Boolean).join(' · ') || '—'}</p>
                        </td>
                        <td className="px-3 py-2.5 text-slate-700">
                          <span className="font-semibold">{jobPost}</span>
                          {category && <span className="ml-1 rounded bg-sky-100 px-1.5 py-0.5 text-[10px] font-bold text-sky-800">{category}</span>}
                        </td>
                        <td className="px-3 py-2.5 font-mono">
                          <span className="font-black text-[#087A35]">{app.fee_paise > 0 ? formatInrFromPaise(app.fee_paise) : 'Free'}</span>
                          {paymentRef && <p className="max-w-[160px] truncate text-[10px] text-slate-500" title={paymentRef}>{paymentRef}</p>}
                        </td>
                        <td className="px-3 py-2.5">
                          <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold capitalize ${
                            isApproved ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'
                          }`}>
                            {app.status.replace(/_/g, ' ')}
                          </span>
                        </td>
                        <td className="px-3 py-2.5">
                          <div className="flex flex-wrap items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => setSelectedAppForReview(app)}
                              className="inline-flex items-center gap-1 rounded-lg border border-indigo-200 bg-indigo-50 px-2.5 py-1 text-[11px] font-bold text-indigo-800 hover:bg-indigo-100"
                            >
                              <Eye className="h-3 w-3" /> Form
                            </button>
                            {isApproved ? (
                              <button
                                type="button"
                                onClick={() => openApprovalSlip(app)}
                                className="inline-flex items-center gap-1 rounded-lg border border-emerald-300 bg-emerald-50 px-2.5 py-1 text-[11px] font-bold text-emerald-800 hover:bg-emerald-100"
                              >
                                <Printer className="h-3 w-3" /> Slip
                              </button>
                            ) : (
                              <>
                                <button type="button" onClick={() => void updateApplicationStatus(app.id, 'under_review')} className="rounded-lg border border-amber-300 bg-amber-50 px-2 py-1 text-[11px] font-bold text-amber-800 hover:bg-amber-100">Review</button>
                                <button type="button" onClick={() => void updateApplicationStatus(app.id, 'approved')} className="rounded-lg bg-[#087A35] px-2.5 py-1 text-[11px] font-bold text-white hover:bg-[#06622A]">Approve</button>
                                <button type="button" onClick={() => void updateApplicationStatus(app.id, 'rejected')} className="rounded-lg border border-rose-300 bg-rose-50 px-2 py-1 text-[11px] font-bold text-rose-700 hover:bg-rose-100">Reject</button>
                              </>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* SCHOLARSHIP APPLICATIONS */}
      {activeTab === 'scholarships' && (
        <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-base font-extrabold text-[#5B21B6]">Scholarship Applications &amp; Fee Ledger</h3>
              <p className="text-xs text-slate-500">Compact list of active scholarship applications. Approved records are locked with printable Approval Slip.</p>
            </div>
            <div className="rounded-xl border border-violet-200 bg-violet-50 px-4 py-2 text-right">
              <p className="text-[10px] font-bold uppercase text-violet-700">Total Scholarship Fee</p>
              <p className="font-mono text-lg font-black text-[#5B21B6]">{formatInrFromPaise(totalScholarshipFeePaise)}</p>
            </div>
          </div>
          {scholarshipApplicationsList.length === 0 ? (
            <p className="rounded-xl border border-dashed border-slate-200 bg-slate-50 p-6 text-center text-sm text-slate-500">No active scholarship applications.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[780px] text-left text-xs">
                <thead className="border-b border-slate-200 bg-slate-50 uppercase text-slate-500">
                  <tr>
                    <th className="px-3 py-2.5">Ref Code</th>
                    <th className="px-3 py-2.5">Student</th>
                    <th className="px-3 py-2.5">Class / Scheme</th>
                    <th className="px-3 py-2.5">Fee / Payment</th>
                    <th className="px-3 py-2.5">Status</th>
                    <th className="px-3 py-2.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {scholarshipApplicationsList.map((app) => {
                    const fd = (app.form_data ?? {}) as Record<string, unknown>;
                    const scheme = Array.isArray(fd.selectedClasses)
                      ? (fd.selectedClasses as unknown[]).join(', ')
                      : String(app.sub_category || 'Scholarship');
                    const mobile = app.applicant_mobile || String(fd.mobile || '');
                    const paymentRef = String(fd.razorpayPaymentId || app.utr_number || fd.paymentRef || '');
                    const isApproved = app.status === 'approved';
                    return (
                      <tr key={app.id} className="hover:bg-slate-50/70">
                        <td className="px-3 py-2.5 font-mono font-bold text-[#5B21B6]">
                          {app.application_code}
                          <p className="text-[10px] font-normal text-slate-400">{new Date(app.created_at).toLocaleDateString('en-IN')}</p>
                        </td>
                        <td className="px-3 py-2.5">
                          <p className="font-bold text-slate-900">{app.applicant_name}</p>
                          <p className="text-[11px] text-slate-500">{[mobile, app.contact_email].filter(Boolean).join(' · ') || '—'}</p>
                        </td>
                        <td className="px-3 py-2.5 text-slate-700 font-semibold">{scheme}</td>
                        <td className="px-3 py-2.5 font-mono">
                          <span className="font-black text-[#087A35]">{app.fee_paise > 0 ? formatInrFromPaise(app.fee_paise) : 'Free'}</span>
                          {paymentRef && <p className="max-w-[160px] truncate text-[10px] text-slate-500" title={paymentRef}>{paymentRef}</p>}
                        </td>
                        <td className="px-3 py-2.5">
                          <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold capitalize ${
                            isApproved ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'
                          }`}>
                            {app.status.replace(/_/g, ' ')}
                          </span>
                        </td>
                        <td className="px-3 py-2.5">
                          <div className="flex flex-wrap items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => setSelectedAppForReview(app)}
                              className="inline-flex items-center gap-1 rounded-lg border border-indigo-200 bg-indigo-50 px-2.5 py-1 text-[11px] font-bold text-indigo-800 hover:bg-indigo-100"
                            >
                              <Eye className="h-3 w-3" /> Form
                            </button>
                            {isApproved ? (
                              <button
                                type="button"
                                onClick={() => openApprovalSlip(app)}
                                className="inline-flex items-center gap-1 rounded-lg border border-emerald-300 bg-emerald-50 px-2.5 py-1 text-[11px] font-bold text-emerald-800 hover:bg-emerald-100"
                              >
                                <Printer className="h-3 w-3" /> Slip
                              </button>
                            ) : (
                              <>
                                <button type="button" onClick={() => void updateApplicationStatus(app.id, 'under_review')} className="rounded-lg border border-amber-300 bg-amber-50 px-2 py-1 text-[11px] font-bold text-amber-800 hover:bg-amber-100">Review</button>
                                <button type="button" onClick={() => void updateApplicationStatus(app.id, 'approved')} className="rounded-lg bg-[#087A35] px-2.5 py-1 text-[11px] font-bold text-white hover:bg-[#06622A]">Approve</button>
                                <button type="button" onClick={() => void updateApplicationStatus(app.id, 'rejected')} className="rounded-lg border border-rose-300 bg-rose-50 px-2 py-1 text-[11px] font-bold text-rose-700 hover:bg-rose-100">Reject</button>
                              </>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* APPLICATIONS */}
      {activeTab === 'applications' && (
        <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h3 className="text-base font-extrabold text-[#1E1B4B]">Program Applications Review Queue</h3>
            <select
              value={programFilter}
              onChange={(e) => setProgramFilter(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold"
            >
              <option value="all">All Programs</option>
              <option value="scholarship">Scholarship</option>
              <option value="free_education">Free Education</option>
              <option value="job">Job Applications</option>
            </select>
          </div>
          {filteredApps.length === 0 ? (
            <p className="rounded-xl border border-dashed border-slate-200 bg-slate-50 p-6 text-center text-sm text-slate-500">No active applications found.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[760px] text-left text-xs">
                <thead className="border-b border-slate-200 bg-slate-50 uppercase text-slate-500">
                  <tr>
                    <th className="px-3 py-2.5">Ref Code</th>
                    <th className="px-3 py-2.5">Program</th>
                    <th className="px-3 py-2.5">Applicant</th>
                    <th className="px-3 py-2.5">Fee</th>
                    <th className="px-3 py-2.5">Status</th>
                    <th className="px-3 py-2.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredApps.map((app) => {
                    const isApproved = app.status === 'approved';
                    return (
                      <tr key={app.id} className="hover:bg-slate-50/70">
                        <td className="px-3 py-2.5 font-mono font-bold text-[#102B55]">
                          {app.application_code}
                          <p className="text-[10px] font-normal text-slate-400">{new Date(app.created_at).toLocaleDateString('en-IN')}</p>
                        </td>
                        <td className="px-3 py-2.5">
                          <span className="rounded bg-slate-100 px-2 py-0.5 text-[10px] font-extrabold uppercase text-[#5B21B6]">
                            {app.program_type.replace(/_/g, ' ')}
                          </span>
                        </td>
                        <td className="px-3 py-2.5">
                          <p className="font-bold text-slate-900">{app.applicant_name}</p>
                          <p className="text-[11px] text-slate-500">{[app.applicant_mobile, app.contact_email].filter(Boolean).join(' · ') || '—'}</p>
                        </td>
                        <td className="px-3 py-2.5 font-mono font-black text-[#087A35]">
                          {app.fee_paise > 0 ? formatInrFromPaise(app.fee_paise) : 'Free'}
                        </td>
                        <td className="px-3 py-2.5">
                          <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold capitalize ${
                            isApproved ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'
                          }`}>
                            {app.status.replace(/_/g, ' ')}
                          </span>
                        </td>
                        <td className="px-3 py-2.5">
                          <div className="flex flex-wrap items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => setSelectedAppForReview(app)}
                              className="inline-flex items-center gap-1 rounded-lg border border-indigo-200 bg-indigo-50 px-2.5 py-1 text-[11px] font-bold text-indigo-800 hover:bg-indigo-100"
                            >
                              <Eye className="h-3 w-3" /> Form
                            </button>
                            {isApproved ? (
                              <button
                                type="button"
                                onClick={() => openApprovalSlip(app)}
                                className="inline-flex items-center gap-1 rounded-lg border border-emerald-300 bg-emerald-50 px-2.5 py-1 text-[11px] font-bold text-emerald-800 hover:bg-emerald-100"
                              >
                                <Printer className="h-3 w-3" /> Slip
                              </button>
                            ) : (
                              <>
                                <button type="button" onClick={() => void updateApplicationStatus(app.id, 'under_review')} className="rounded-lg border border-amber-300 bg-amber-50 px-2 py-1 text-[11px] font-bold text-amber-800 hover:bg-amber-100">Review</button>
                                <button type="button" onClick={() => void updateApplicationStatus(app.id, 'approved')} className="rounded-lg bg-[#087A35] px-2.5 py-1 text-[11px] font-bold text-white hover:bg-[#06622A]">Approve</button>
                                <button type="button" onClick={() => void updateApplicationStatus(app.id, 'rejected')} className="rounded-lg border border-rose-300 bg-rose-50 px-2 py-1 text-[11px] font-bold text-rose-700 hover:bg-rose-100">Reject</button>
                              </>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* STUDENTS */}
      {activeTab === 'students' && (
        <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-base font-extrabold text-[#1E1B4B]">Approved Organization Students (Final List)</h3>
            <span className="rounded-full bg-emerald-100 px-3 py-1 text-[11px] font-bold text-emerald-800">Super Admin Payment Approved</span>
          </div>
          {students.length === 0 ? (
            <p className="rounded-xl border border-dashed border-slate-200 bg-slate-50 p-6 text-center text-sm text-slate-500">No Super Admin payment-approved students yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[680px] text-left text-xs">
                <thead className="border-b border-slate-200 bg-slate-50 uppercase text-slate-500">
                  <tr>
                    <th className="p-3">Student</th>
                    <th className="p-3">Education</th>
                    <th className="p-3">Profile</th>
                    <th className="p-3">Status</th>
                    <th className="p-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {students.map((s) => (
                    <tr key={s.user_id}>
                      <td className="p-3">
                        <p className="font-bold text-[#1E1B4B]">{s.display_name}</p>
                        <p className="font-mono text-[11px] text-slate-500">{s.student_code} · {s.contact_email || '—'}</p>
                      </td>
                      <td className="p-3 text-slate-600">{s.education_level || '—'}{s.class_or_course ? ` · ${s.class_or_course}` : ''}</td>
                      <td className="p-3 font-bold text-[#087A35]">{s.profile_completion_pct}%</td>
                      <td className="p-3 font-bold capitalize">{s.verification_status}</td>
                      <td className="space-x-2 p-3 text-right">
                        <button type="button" onClick={() => void updateVerification('students', s.user_id, 'verified')} className="rounded-lg bg-[#087A35] px-2.5 py-1 text-[11px] font-bold text-white">Verify</button>
                        <button type="button" onClick={() => void updateVerification('students', s.user_id, 'rejected')} className="rounded-lg border border-rose-300 px-2.5 py-1 text-[11px] font-bold text-rose-700">Reject</button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* VOLUNTEERS */}
      {activeTab === 'volunteers' && (
        <div className="space-y-4">
          <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-base font-extrabold text-[#1E1B4B]">Approved Organization Volunteers (Final List)</h3>
              <span className="rounded-full bg-emerald-100 px-3 py-1 text-[11px] font-bold text-emerald-800">Super Admin Payment Approved</span>
            </div>
            {volunteers.length === 0 ? (
              <p className="rounded-xl border border-dashed border-slate-200 bg-slate-50 p-6 text-center text-sm text-slate-500">No Super Admin payment-approved volunteers yet.</p>
            ) : (
              <div className="space-y-3">
                {volunteers.map((v) => (
                  <article key={v.user_id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 p-4">
                    <div>
                      <p className="text-sm font-extrabold text-[#1E1B4B]">{v.display_name} <span className="font-mono text-xs text-slate-500">({v.volunteer_code})</span></p>
                      <p className="text-xs text-slate-600">{v.qualification || '—'} · {v.availability || 'Flexible'} · Skills: {(v.skills ?? []).join(', ') || '—'}</p>
                      <p className="mt-0.5 text-[11px] font-bold capitalize text-emerald-700">Status: {v.verification_status}</p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <button type="button" onClick={() => void updateVerification('volunteers', v.user_id, 'verified')} className="rounded-lg bg-[#087A35] px-3 py-1.5 text-xs font-bold text-white">Verify</button>
                      <button type="button" onClick={() => void updateVerification('volunteers', v.user_id, 'rejected')} className="rounded-lg border border-rose-300 px-3 py-1.5 text-xs font-bold text-rose-700">Reject</button>
                      <button type="button" onClick={() => setAssignVolId(v.user_id)} className="rounded-lg bg-[#102B55] px-3 py-1.5 text-xs font-bold text-white">Assign Project</button>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </div>

          {assignVolId && (
            <form onSubmit={(e) => void handleAssignVolunteer(e)} className="space-y-3 rounded-2xl border border-emerald-200 bg-emerald-50/40 p-5 shadow-xs">
              <h4 className="text-sm font-extrabold text-[#004B35]">Assign Field Project to Volunteer</h4>
              <div className="grid gap-3 sm:grid-cols-2">
                <input required value={assignForm.projectTitle} onChange={(e) => setAssignForm((f) => ({ ...f, projectTitle: e.target.value }))} placeholder="Project Title *" className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm" />
                <input required value={assignForm.roleTitle} onChange={(e) => setAssignForm((f) => ({ ...f, roleTitle: e.target.value }))} placeholder="Role Title *" className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm" />
                <input value={assignForm.location} onChange={(e) => setAssignForm((f) => ({ ...f, location: e.target.value }))} placeholder="Location" className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm" />
                <input type="number" min={0} value={assignForm.hoursLogged} onChange={(e) => setAssignForm((f) => ({ ...f, hoursLogged: Number(e.target.value) }))} placeholder="Hours Logged" className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm" />
              </div>
              <textarea rows={2} value={assignForm.activityNotes} onChange={(e) => setAssignForm((f) => ({ ...f, activityNotes: e.target.value }))} placeholder="Activity notes…" className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm" />
              <div className="flex gap-2">
                <button type="submit" className="rounded-lg bg-[#087A35] px-4 py-2 text-xs font-bold text-white">Save Assignment</button>
                <button type="button" onClick={() => setAssignVolId('')} className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-bold text-slate-700">Cancel</button>
              </div>
            </form>
          )}
        </div>
      )}

      {/* PARTNERSHIPS */}
      {activeTab === 'partnerships' && (
        <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-base font-extrabold text-[#1E1B4B]">Approved Partnerships (Final List)</h3>
              <p className="text-xs text-slate-500">Organizations whose ₹5,000 partnership payment has been approved by Super Admin.</p>
            </div>
            <span className="rounded-full bg-emerald-100 px-3 py-1 text-[11px] font-bold text-emerald-800">Super Admin Payment Approved</span>
          </div>
          {partnerships.length === 0 ? (
            <p className="rounded-xl border border-dashed border-slate-200 bg-slate-50 p-6 text-center text-sm text-slate-500">No Super Admin payment-approved partnerships yet.</p>
          ) : (
            <div className="space-y-3">
              {partnerships.map((p) => (
                <article key={p.id} className="rounded-xl border border-emerald-200 bg-emerald-50/30 p-4">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-sm font-extrabold text-[#102B55]">{p.subject}</p>
                        <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-[10px] font-extrabold text-emerald-800">Payment Approved</span>
                      </div>
                      <p className="mt-0.5 text-xs text-slate-600">{p.full_name} · {p.mobile} · {p.email}</p>
                    </div>
                    <span className="text-xs text-slate-500">{new Date(p.created_at).toLocaleDateString('en-IN')}</span>
                  </div>
                  <p className="mt-2 whitespace-pre-line text-xs leading-5 text-slate-700">{p.message}</p>
                </article>
              ))}
            </div>
          )}
        </div>
      )}

      {/* DONATIONS */}
      {activeTab === 'donations' && (
        <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-base font-extrabold text-[#102B55]">Donation Ledger (UPI QR &amp; Razorpay)</h3>
              <p className="text-xs text-slate-500">All donor contributions for your organization, with real-time gateway verification status.</p>
            </div>
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2 text-right">
              <p className="text-[10px] font-bold uppercase text-emerald-700">Verified Total</p>
              <p className="font-mono text-lg font-black text-[#087A35]">{formatInrFromPaise(totalVerifiedDonationPaise)}</p>
            </div>
          </div>
          {donations.length === 0 ? (
            <p className="rounded-xl border border-dashed border-slate-200 bg-slate-50 p-6 text-center text-sm text-slate-500">No donations recorded yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[720px] text-left text-xs">
                <thead className="border-b border-slate-200 bg-slate-50 uppercase text-slate-500">
                  <tr>
                    <th className="p-3">Reference</th>
                    <th className="p-3">Donor &amp; 80G</th>
                    <th className="p-3">Cause</th>
                    <th className="p-3">Gateway / Payment ID</th>
                    <th className="p-3">Amount</th>
                    <th className="p-3">Status</th>
                    <th className="p-3 text-right">Verify &amp; 80G Slip</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {donations.map((d) => {
                    const isBusy = donationBusyId === d.id;
                    return (
                      <tr key={d.id}>
                        <td className="p-3 font-mono font-bold text-[#102B55]">{d.donation_code}</td>
                        <td className="p-3">
                          <p className="font-bold text-slate-900">{d.donor_name}</p>
                          <p className="text-[11px] text-slate-500">{[d.donor_mobile, d.donor_email].filter(Boolean).join(' · ') || '—'}</p>
                          {(d.donor_pan || d.donor_type) && (
                            <p className="mt-0.5 text-[10px] font-semibold text-emerald-700">
                              {d.donor_pan ? `PAN: ${d.donor_pan}` : ''}{d.donor_pan && d.donor_type ? ' · ' : ''}{d.donor_type || ''}
                            </p>
                          )}
                          {d.donor_address && (
                            <p className="mt-0.5 max-w-[240px] truncate text-[10px] text-slate-400" title={d.donor_address}>
                              {d.donor_address}
                            </p>
                          )}
                        </td>
                        <td className="p-3 text-slate-700">{d.purpose}</td>
                        <td className="p-3 font-mono text-[11px] text-slate-600">
                          <span className="rounded bg-slate-100 px-1.5 py-0.5 uppercase">{d.payment_gateway || 'upi_qr'}</span>{' '}
                          {d.razorpay_payment_id || d.utr_number || '—'}
                        </td>
                        <td className="p-3 font-mono font-black text-[#087A35]">{formatInrFromPaise(d.amount_paise)}</td>
                        <td className="p-3">
                          <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold capitalize ${
                            d.status === 'verified' ? 'bg-emerald-100 text-emerald-800' : d.status === 'rejected' ? 'bg-rose-100 text-rose-700' : 'bg-amber-100 text-amber-800'
                          }`}>
                            {d.status.replace(/_/g, ' ')}
                          </span>
                        </td>
                        <td className="p-3">
                          <div className="flex flex-wrap items-center justify-end gap-1.5">
                            {d.status !== 'verified' && (
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => void handleDonationDecision(d.id, 'verified')}
                                className="inline-flex items-center gap-1 rounded-lg bg-[#087A35] px-2.5 py-1 text-[11px] font-bold text-white hover:bg-emerald-800 disabled:opacity-50"
                              >
                                <CheckCircle2 className="h-3.5 w-3.5" /> {isBusy ? 'Saving…' : 'Verify'}
                              </button>
                            )}
                            {d.status === 'pending_verification' && (
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => void handleDonationDecision(d.id, 'rejected')}
                                className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1 text-[11px] font-bold text-rose-700 hover:bg-rose-100 disabled:opacity-50"
                              >
                                <XCircle className="h-3.5 w-3.5" /> Reject
                              </button>
                            )}
                            {d.status !== 'rejected' && (
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => void handleDownloadDonationSlip(d)}
                                className="inline-flex items-center gap-1 rounded-lg border border-indigo-200 bg-indigo-50 px-2.5 py-1 text-[11px] font-bold text-indigo-800 hover:bg-indigo-100 disabled:opacity-50"
                              >
                                <Download className="h-3.5 w-3.5" /> 80G Slip
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* TEAM CMS */}
      {activeTab === 'team' && (
        <div className="space-y-5">
          <form onSubmit={(e) => void handleAddTeamMember(e)} className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="flex items-center gap-2 text-base font-extrabold text-[#102B55]">
                <Plus className="h-4 w-4 text-[#087A35]" /> Add Team Member
              </h3>
              <button
                type="button"
                onClick={() => void handleSeedDefaultTeam()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-300 bg-emerald-50 px-3 py-1.5 text-xs font-extrabold text-[#087A35] hover:bg-emerald-100"
              >
                <Sparkles className="h-3.5 w-3.5" /> Seed 10 Default GROW INDIA Members
              </button>
            </div>
            <div className="grid gap-3 sm:grid-cols-3">
              <input required value={teamForm.fullName} onChange={(e) => setTeamForm((f) => ({ ...f, fullName: e.target.value }))} placeholder="Full Name *" className="rounded-lg border border-slate-300 px-3 py-2 text-sm" />
              <input required value={teamForm.designation} onChange={(e) => setTeamForm((f) => ({ ...f, designation: e.target.value }))} placeholder="Designation (e.g. President) *" className="rounded-lg border border-slate-300 px-3 py-2 text-sm" />
              <input value={teamForm.photoUrl} onChange={(e) => setTeamForm((f) => ({ ...f, photoUrl: e.target.value }))} placeholder="Photo URL (optional)" className="rounded-lg border border-slate-300 px-3 py-2 text-sm" />
            </div>
            <button type="submit" className="rounded-lg bg-[#087A35] px-4 py-2 text-xs font-extrabold text-white hover:bg-[#06622A]">Add Member</button>
          </form>

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {teamMembers.map((m) => (
              <div key={m.id} className="flex items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs">
                <div className="min-w-0">
                  <p className="truncate text-sm font-extrabold text-[#102B55]">{m.full_name}</p>
                  <span className="mt-1 inline-block rounded-full border border-[#FF8A00]/40 bg-[#FFF5E8] px-2.5 py-0.5 text-[11px] font-bold text-[#C2410C]">{m.designation}</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => void handlePatchTeam(m.id, { isActive: !m.is_active })}
                    className={`rounded-lg px-2.5 py-1 text-[11px] font-bold ${m.is_active ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-100 text-slate-600'}`}
                  >
                    {m.is_active ? 'Active' : 'Hidden'}
                  </button>
                  <button
                    type="button"
                    onClick={() => void handlePatchTeam(m.id, { removed: true })}
                    aria-label={`Remove ${m.full_name}`}
                    className="rounded-lg border border-rose-200 p-1.5 text-rose-600 hover:bg-rose-50"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* SUCCESS STORIES CMS */}
      {activeTab === 'stories' && (
        <div className="space-y-5">
          <form onSubmit={(e) => void handleAddStory(e)} className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
            <h3 className="flex items-center gap-2 text-base font-extrabold text-[#102B55]">
              <Plus className="h-4 w-4 text-[#087A35]" /> Publish Success Story
            </h3>
            <div className="grid gap-3 sm:grid-cols-2">
              <input required value={storyForm.title} onChange={(e) => setStoryForm((f) => ({ ...f, title: e.target.value }))} placeholder="Story Title *" className="rounded-lg border border-slate-300 px-3 py-2 text-sm" />
              <input value={storyForm.studentName} onChange={(e) => setStoryForm((f) => ({ ...f, studentName: e.target.value }))} placeholder="Student / Beneficiary Name" className="rounded-lg border border-slate-300 px-3 py-2 text-sm" />
              <input value={storyForm.imageUrl} onChange={(e) => setStoryForm((f) => ({ ...f, imageUrl: e.target.value }))} placeholder="Thumbnail Image URL (optional)" className="rounded-lg border border-slate-300 px-3 py-2 text-sm" />
              <input value={storyForm.videoUrl} onChange={(e) => setStoryForm((f) => ({ ...f, videoUrl: e.target.value }))} placeholder="Video URL (optional)" className="rounded-lg border border-slate-300 px-3 py-2 text-sm" />
            </div>
            <textarea rows={2} value={storyForm.summary} onChange={(e) => setStoryForm((f) => ({ ...f, summary: e.target.value }))} placeholder="Short story summary…" className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
            <button type="submit" className="rounded-lg bg-[#087A35] px-4 py-2 text-xs font-extrabold text-white hover:bg-[#06622A]">Publish Story</button>
          </form>

          <div className="space-y-3">
            {stories.map((s) => (
              <article key={s.id} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs">
                <div>
                  <h4 className="text-sm font-extrabold text-[#102B55]">{s.title}</h4>
                  <p className="text-xs text-slate-600">{s.summary || 'No summary'}</p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void handlePatchStory(s.id, { isPublished: !s.is_published })}
                    className={`rounded-lg px-2.5 py-1 text-[11px] font-bold ${s.is_published ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-100 text-slate-600'}`}
                  >
                    {s.is_published ? 'Published' : 'Draft'}
                  </button>
                  <button type="button" onClick={() => void handlePatchStory(s.id, { removed: true })} className="rounded-lg border border-rose-200 p-1.5 text-rose-600 hover:bg-rose-50">
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </article>
            ))}
          </div>
        </div>
      )}

      {/* UPLOAD NOTIFICATION & LATEST UPDATES CMS */}
      {activeTab === 'updates' && (() => {
        const publishedUpdatesCount = updates.filter((u) => u.is_published).length;
        const hiddenUpdatesCount = updates.length - publishedUpdatesCount;
        const filteredUpdates = updates.filter((u) => {
          if (updateFilter === 'published' && !u.is_published) return false;
          if (updateFilter === 'hidden' && u.is_published) return false;
          const q = updateSearch.trim().toLowerCase();
          if (!q) return true;
          return u.title.toLowerCase().includes(q) || (u.summary || '').toLowerCase().includes(q) || (u.category || '').toLowerCase().includes(q);
        });
        const quickTemplates = [
          {
            label: 'Scholarship Exam',
            category: 'scholarship' as const,
            badgeText: 'APPLY',
            title: 'Scholarship Examination 2027 – Online Application Open',
            summary: 'Eligible students can apply online before the last date. Check syllabus and exam instructions on the portal.',
          },
          {
            label: 'Job / Bharti Vacancy',
            category: 'recruitment' as const,
            badgeText: 'NEW',
            title: 'Job Recruitment – Coordinator & Staff Vacancy Notification',
            summary: 'Applications invited for eligible candidates. Check post details and apply online.',
          },
          {
            label: 'Admit Card Out',
            category: 'announcement' as const,
            badgeText: 'URGENT',
            title: 'Admit Card Released – Download Hall Ticket Now',
            summary: 'Registered candidates can log in to Student Portal to download their Admit Card.',
          },
          {
            label: 'Event / Camp',
            category: 'event' as const,
            badgeText: 'EVENT',
            title: 'Community Awareness & Education Support Camp',
            summary: 'Join our upcoming district camp for free counseling, distribution, and volunteer orientation.',
          },
        ];
        const badgePicks = ['New', 'APPLY', 'PDF', 'URGENT', ''];
        const categoryPills: Array<{ id: typeof updateForm.category; label: string }> = [
          { id: 'announcement', label: 'Announcement' },
          { id: 'scholarship', label: 'Scholarship' },
          { id: 'recruitment', label: 'Job / Bharti' },
          { id: 'event', label: 'Event / Camp' },
          { id: 'news', label: 'News' },
        ];

        return (
          <div className="grid gap-5 xl:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
            <form onSubmit={(e) => void handleAddUpdate(e)} className="space-y-4 rounded-2xl border border-emerald-200 bg-white p-5 shadow-xs">
              <div>
                <h3 className="flex items-center gap-2 text-base font-extrabold text-[#102B55]">
                  <Megaphone className="h-4 w-4 text-[#087A35]" /> Upload Website Notification / Announcement
                </h3>
                <p className="mt-0.5 text-xs text-slate-600">
                  Publishes directly to your NGO website&apos;s Latest Updates ticker and Notification Box.
                </p>
              </div>

              {/* 1-Click Quick Templates */}
              <div>
                <p className="text-[11px] font-extrabold uppercase tracking-wide text-slate-500">Quick 1-Click Templates</p>
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {quickTemplates.map((tpl) => (
                    <button
                      key={tpl.label}
                      type="button"
                      onClick={() => setUpdateForm((f) => ({ ...f, title: tpl.title, category: tpl.category, badgeText: tpl.badgeText, summary: tpl.summary }))}
                      className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50/70 px-3 py-1 text-xs font-bold text-[#087A35] transition hover:bg-emerald-100"
                    >
                      <Sparkles className="h-3 w-3" /> {tpl.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Category Pills */}
              <div>
                <p className="text-xs font-bold text-slate-700">1. Notification Category</p>
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {categoryPills.map((cat) => {
                    const active = updateForm.category === cat.id;
                    return (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() => setUpdateForm((f) => ({ ...f, category: cat.id }))}
                        className={`rounded-full border px-3 py-1 text-xs font-bold transition ${active ? 'border-[#087A35] bg-[#087A35] text-white' : 'border-slate-200 bg-white text-slate-700 hover:border-emerald-300'}`}
                      >
                        {cat.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-3">
                <label className="block text-xs font-bold text-slate-700 sm:col-span-2">
                  2. Notification Headline *
                  <input
                    required
                    value={updateForm.title}
                    onChange={(e) => setUpdateForm((f) => ({ ...f, title: e.target.value }))}
                    placeholder="e.g. Scholarship Exam 2027 Online Registration Open"
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal"
                  />
                </label>
                <label className="block text-xs font-bold text-slate-700">
                  Publish Date
                  <input
                    type="date"
                    value={updateForm.publishedDate}
                    onChange={(e) => setUpdateForm((f) => ({ ...f, publishedDate: e.target.value }))}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal"
                  />
                </label>
              </div>

              <label className="block text-xs font-bold text-slate-700">
                3. Details / Short Description (optional)
                <textarea
                  rows={2}
                  value={updateForm.summary}
                  onChange={(e) => setUpdateForm((f) => ({ ...f, summary: e.target.value }))}
                  placeholder="Add last date, eligibility, or instructions for visitors…"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal"
                />
              </label>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <p className="text-xs font-bold text-slate-700">4. Highlight Badge</p>
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    {badgePicks.map((b) => {
                      const active = updateForm.badgeText === b;
                      return (
                        <button
                          key={b || 'none'}
                          type="button"
                          onClick={() => setUpdateForm((f) => ({ ...f, badgeText: b }))}
                          className={`rounded-lg border px-2.5 py-1 text-[11px] font-bold transition ${active ? 'border-rose-600 bg-rose-600 text-white' : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'}`}
                        >
                          {b || 'None'}
                        </button>
                      );
                    })}
                  </div>
                </div>
                <label className="block text-xs font-bold text-slate-700">
                  5. Circular / PDF / Form Link (optional)
                  <input
                    type="url"
                    value={updateForm.linkUrl}
                    onChange={(e) => setUpdateForm((f) => ({ ...f, linkUrl: e.target.value }))}
                    placeholder="https://drive.google.com/..."
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal"
                  />
                </label>
              </div>

              {/* Live Website Card Preview */}
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3">
                <p className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400">Live Website Preview</p>
                <div className="mt-1.5 flex items-start justify-between gap-2 rounded-xl border border-emerald-100 bg-white p-3">
                  <div className="min-w-0">
                    <p className="text-[11px] font-bold uppercase text-slate-500">{updateForm.publishedDate} · {updateForm.category}</p>
                    <p className="mt-0.5 text-sm font-extrabold text-[#102B55]">
                      {updateForm.title.trim() || 'Your notification headline will appear here…'}{' '}
                      {updateForm.badgeText && (
                        <span className="ml-1 rounded bg-rose-600 px-1.5 py-0.5 text-[10px] font-bold text-white">{updateForm.badgeText}</span>
                      )}
                    </p>
                    {updateForm.summary.trim() && <p className="mt-0.5 line-clamp-2 text-xs text-slate-600">{updateForm.summary.trim()}</p>}
                  </div>
                  <span className="shrink-0 rounded-full bg-[#087A35] px-2.5 py-1 text-[10px] font-extrabold text-white">View</span>
                </div>
              </div>

              <button type="submit" className="inline-flex items-center gap-1.5 rounded-xl bg-[#087A35] px-5 py-2.5 text-xs font-extrabold text-white shadow-xs hover:bg-[#06622A]">
                <Megaphone className="h-4 w-4" /> Publish Notification Live
              </button>
            </form>

            {/* Right: Searchable Notifications List */}
            <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-extrabold text-[#102B55]">Uploaded Notifications ({updates.length})</h3>
                <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-[11px] font-bold">
                  {([
                    ['all', `All (${updates.length})`],
                    ['published', `Live (${publishedUpdatesCount})`],
                    ['hidden', `Hidden (${hiddenUpdatesCount})`],
                  ] as const).map(([key, label]) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setUpdateFilter(key)}
                      className={`rounded-md px-2 py-1 transition ${updateFilter === key ? 'bg-white text-[#087A35] shadow-2xs' : 'text-slate-600'}`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                <input
                  value={updateSearch}
                  onChange={(e) => setUpdateSearch(e.target.value)}
                  placeholder="Search notifications by title or category…"
                  className="w-full rounded-lg border border-slate-300 bg-white py-1.5 pl-8 pr-3 text-xs"
                />
              </div>

              {filteredUpdates.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-6 text-center">
                  <Bell className="mx-auto h-5 w-5 text-slate-400" />
                  <p className="mt-1.5 text-xs font-bold text-slate-700">No notifications match</p>
                </div>
              ) : (
                <div className="space-y-2.5 max-h-[540px] overflow-y-auto pr-1">
                  {filteredUpdates.map((u) => (
                    <article key={u.id} className="rounded-xl border border-slate-200 bg-slate-50/60 p-3.5 transition hover:border-emerald-200 hover:bg-white">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-[11px] font-bold uppercase text-slate-500">{u.published_date} · {u.category}</p>
                          <h4 className="mt-0.5 text-sm font-extrabold text-[#102B55]">
                            {u.title}{' '}
                            {u.badge_text && <span className="ml-1 rounded bg-rose-600 px-1.5 py-0.5 text-[10px] font-bold text-white">{u.badge_text}</span>}
                          </h4>
                          {u.summary && <p className="mt-1 line-clamp-2 text-xs text-slate-600">{u.summary}</p>}
                          {u.link_url && (
                            <a href={u.link_url} target="_blank" rel="noopener noreferrer" className="mt-1 inline-flex items-center gap-1 text-[11px] font-bold text-[#087A35] hover:underline">
                              <ExternalLink className="h-3 w-3" /> Open Link
                            </a>
                          )}
                        </div>
                        <div className="flex shrink-0 items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => void handlePatchUpdate(u.id, { isPublished: !u.is_published })}
                            className={`rounded-lg px-2.5 py-1 text-[11px] font-bold ${u.is_published ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-100 text-slate-600'}`}
                          >
                            {u.is_published ? 'Live' : 'Hidden'}
                          </button>
                          <button type="button" onClick={() => void handlePatchUpdate(u.id, { removed: true })} className="rounded-lg border border-rose-200 bg-white p-1.5 text-rose-600 hover:bg-rose-50">
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </div>
          </div>
        );
      })()}

      {/* ENQUIRIES */}
      {activeTab === 'enquiries' && (
        <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <h3 className="text-base font-extrabold text-[#1E1B4B]">Website Contact Enquiries</h3>
          {generalEnquiries.length === 0 ? (
            <p className="rounded-xl border border-dashed border-slate-200 bg-slate-50 p-6 text-center text-sm text-slate-500">No contact enquiries submitted yet.</p>
          ) : (
            <div className="space-y-3">
              {generalEnquiries.map((e) => (
                <article key={e.id} className="rounded-xl border border-slate-200 p-4">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <p className="text-sm font-extrabold text-[#1E1B4B]">{e.subject}</p>
                      <p className="text-xs text-slate-500">{e.full_name} · {e.mobile} · {e.email}</p>
                    </div>
                    <span className="text-xs text-slate-500">{new Date(e.created_at).toLocaleString('en-IN')}</span>
                  </div>
                  <p className="mt-2 text-xs leading-5 text-slate-700">{e.message}</p>
                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    <select
                      value={enquiryStatuses[e.id] ?? e.status ?? 'new'}
                      onChange={(ev) => setEnquiryStatuses((prev) => ({ ...prev, [e.id]: ev.target.value }))}
                      className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-bold"
                    >
                      <option value="new">New</option>
                      <option value="in_progress">In Progress</option>
                      <option value="resolved">Resolved</option>
                      <option value="closed">Closed</option>
                    </select>
                    <input
                      value={enquiryNotes[e.id] ?? e.admin_notes ?? ''}
                      onChange={(ev) => setEnquiryNotes((prev) => ({ ...prev, [e.id]: ev.target.value }))}
                      placeholder="Internal resolution note…"
                      className="min-w-[180px] flex-1 rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
                    />
                    <button
                      type="button"
                      onClick={() => void handleEnquirySave(e)}
                      className="rounded-lg bg-[#087A35] px-3 py-1.5 text-xs font-bold text-white hover:bg-[#06622A]"
                    >
                      Save Status
                    </button>
                  </div>
                </article>
              ))}
            </div>
          )}
        </div>
      )}

      {/* CERTIFICATES & NOTIFICATIONS */}
      {activeTab === 'actions' && (
        <div className="grid gap-5 lg:grid-cols-2">
          <form onSubmit={(e) => void handleIssueCertificate(e)} className="space-y-3.5 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
            <h3 className="flex items-center gap-2 text-base font-extrabold text-[#1E1B4B]"><Award className="h-5 w-5 text-[#087A35]" /> Issue Verifiable Certificate</h3>
            <label className="block text-xs font-bold text-slate-700">
              Recipient
              <select required value={certForm.userId} onChange={(e) => setCertForm((f) => ({ ...f, userId: e.target.value }))} className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-normal">
                <option value="">Select student or volunteer</option>
                {recipientOptions.map((r) => <option key={r.id} value={r.id}>{r.label}</option>)}
              </select>
            </label>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="text-xs font-bold text-slate-700">
                Recipient Role
                <select value={certForm.recipientRole} onChange={(e) => setCertForm((f) => ({ ...f, recipientRole: e.target.value as typeof certForm.recipientRole }))} className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-normal">
                  <option value="candidate">Student</option>
                  <option value="volunteer">Volunteer</option>
                  <option value="member">Member</option>
                </select>
              </label>
              <label className="text-xs font-bold text-slate-700">
                Certificate Type
                <select value={certForm.certificateType} onChange={(e) => setCertForm((f) => ({ ...f, certificateType: e.target.value as typeof certForm.certificateType }))} className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-normal">
                  <option value="scholarship">Scholarship</option>
                  <option value="free_education">Free Education</option>
                  <option value="volunteer">Volunteer</option>
                  <option value="membership">Membership</option>
                  <option value="appreciation">Appreciation</option>
                </select>
              </label>
            </div>
            <label className="block text-xs font-bold text-slate-700">
              Certificate Title *
              <input required minLength={3} value={certForm.title} onChange={(e) => setCertForm((f) => ({ ...f, title: e.target.value }))} placeholder="e.g. Certificate of Volunteer Appreciation 2026" className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal" />
            </label>
            <button type="submit" className="inline-flex items-center gap-2 rounded-xl bg-[#087A35] px-4 py-2.5 text-xs font-extrabold text-white hover:bg-[#06622A]">
              <Award className="h-4 w-4" /> Issue Certificate
            </button>
          </form>

          <form onSubmit={(e) => void handleSendNotification(e)} className="space-y-3.5 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
            <h3 className="flex items-center gap-2 text-base font-extrabold text-[#1E1B4B]"><Bell className="h-5 w-5 text-[#102B55]" /> Send Portal Notification</h3>
            <label className="block text-xs font-bold text-slate-700">
              Recipient
              <select required value={notifForm.userId} onChange={(e) => setNotifForm((f) => ({ ...f, userId: e.target.value }))} className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-normal">
                <option value="">Select student or volunteer</option>
                {recipientOptions.map((r) => <option key={r.id} value={r.id}>{r.label}</option>)}
              </select>
            </label>
            <label className="block text-xs font-bold text-slate-700">
              Notification Title *
              <input required minLength={2} value={notifForm.title} onChange={(e) => setNotifForm((f) => ({ ...f, title: e.target.value }))} placeholder="e.g. Scholarship Verification Update" className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal" />
            </label>
            <label className="block text-xs font-bold text-slate-700">
              Message *
              <textarea required minLength={2} rows={3} value={notifForm.body} onChange={(e) => setNotifForm((f) => ({ ...f, body: e.target.value }))} placeholder="Write the update to display in the recipient's dashboard…" className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal" />
            </label>
            <button type="submit" className="inline-flex items-center gap-2 rounded-xl bg-[#102B55] px-4 py-2.5 text-xs font-extrabold text-white hover:bg-[#0B2042]">
              <Send className="h-4 w-4" /> Send Notification
            </button>
          </form>
        </div>
      )}

      {activeTab === 'staff' && (
        <div className="space-y-5">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setStaffSaving(true);
              setError(null);
              setNotice(null);
              try {
                const res = await apiRequest<{ staff?: { staff_code?: string } }>('/api/ngo/admin/staff', {
                  method: 'POST',
                  body: JSON.stringify(staffForm),
                });
                setNotice(`Staff account created (${res.staff?.staff_code || 'active'}). They can now sign in at /ngo/staff.`);
                setStaffForm({
                  fullName: '', username: '', email: '', mobile: '',
                  designation: 'Field Coordinator', department: 'Operations', location: '', roleLabel: 'staff', password: '',
                });
                await loadAll();
              } catch (caught) {
                setError(caught instanceof Error ? caught.message : 'Could not create staff account.');
              } finally {
                setStaffSaving(false);
              }
            }}
            className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs"
          >
            <h3 className="flex items-center gap-2 text-base font-extrabold text-[#1E1B4B]">
              <Briefcase className="h-5 w-5 text-orange-600" /> Create NGO Staff Login Account
            </h3>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <input required placeholder="Full Name *" value={staffForm.fullName} onChange={(e) => setStaffForm((f) => ({ ...f, fullName: e.target.value }))} className="rounded-lg border border-slate-300 px-3 py-2 text-xs" />
              <input required placeholder="Username *" value={staffForm.username} onChange={(e) => setStaffForm((f) => ({ ...f, username: e.target.value }))} className="rounded-lg border border-slate-300 px-3 py-2 text-xs" />
              <input required type="email" placeholder="Email *" value={staffForm.email} onChange={(e) => setStaffForm((f) => ({ ...f, email: e.target.value }))} className="rounded-lg border border-slate-300 px-3 py-2 text-xs" />
              <input required placeholder="Mobile *" value={staffForm.mobile} onChange={(e) => setStaffForm((f) => ({ ...f, mobile: e.target.value }))} className="rounded-lg border border-slate-300 px-3 py-2 text-xs" />
              <input placeholder="Designation" value={staffForm.designation} onChange={(e) => setStaffForm((f) => ({ ...f, designation: e.target.value }))} className="rounded-lg border border-slate-300 px-3 py-2 text-xs" />
              <input placeholder="Department" value={staffForm.department} onChange={(e) => setStaffForm((f) => ({ ...f, department: e.target.value }))} className="rounded-lg border border-slate-300 px-3 py-2 text-xs" />
              <select value={staffForm.roleLabel} onChange={(e) => setStaffForm((f) => ({ ...f, roleLabel: e.target.value as typeof staffForm.roleLabel }))} className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs">
                <option value="staff">Staff</option>
                <option value="coordinator">Coordinator</option>
                <option value="manager">Manager</option>
                <option value="accountant">Accountant</option>
              </select>
              <input required type="password" minLength={12} placeholder="Password (min 12 chars) *" value={staffForm.password} onChange={(e) => setStaffForm((f) => ({ ...f, password: e.target.value }))} className="rounded-lg border border-slate-300 px-3 py-2 text-xs" />
            </div>
            <button type="submit" disabled={staffSaving} className="inline-flex items-center gap-2 rounded-xl bg-orange-600 px-4 py-2 text-xs font-extrabold text-white hover:bg-orange-700 disabled:opacity-60">
              <Plus className="h-4 w-4" /> {staffSaving ? 'Creating…' : 'Create Active Staff Account'}
            </button>
          </form>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-3">
            <h3 className="text-base font-extrabold text-[#1E1B4B]">NGO Staff Directory ({staffMembers.length})</h3>
            {staffMembers.length === 0 ? (
              <p className="rounded-xl border border-dashed border-slate-200 bg-slate-50 p-6 text-center text-sm text-slate-500">No staff accounts yet.</p>
            ) : (
              <div className="space-y-2.5">
                {staffMembers.map((s) => (
                  <div key={s.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs">
                    <div>
                      <p className="font-extrabold text-slate-900">{s.full_name} <span className="font-mono text-[11px] text-orange-700">({s.staff_code})</span></p>
                      <p className="text-slate-600">@{s.username} · {s.email} · {s.designation} ({s.role_label})</p>
                      <p className="text-[11px] text-slate-500 mt-0.5">Logins: {s.login_count} · Reports: {s.reports_count}</p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase ${s.status === 'active' ? 'bg-emerald-100 text-emerald-800' : s.status === 'pending' ? 'bg-amber-100 text-amber-800' : 'bg-rose-100 text-rose-800'}`}>{s.status}</span>
                      {s.status !== 'active' && (
                        <button
                          type="button"
                          onClick={async () => {
                            await apiRequest(`/api/ngo/admin/staff/${encodeURIComponent(s.id)}`, { method: 'PATCH', body: JSON.stringify({ status: 'active' }) });
                            setNotice(`Staff ${s.full_name} activated.`);
                            await loadAll();
                          }}
                          className="rounded-lg bg-[#087A35] px-3 py-1 text-xs font-bold text-white hover:bg-[#06622A]"
                        >
                          Approve / Activate
                        </button>
                      )}
                      {s.status !== 'suspended' && (
                        <button
                          type="button"
                          onClick={async () => {
                            await apiRequest(`/api/ngo/admin/staff/${encodeURIComponent(s.id)}`, { method: 'PATCH', body: JSON.stringify({ status: 'suspended' }) });
                            setNotice(`Staff ${s.full_name} suspended.`);
                            await loadAll();
                          }}
                          className="rounded-lg border border-rose-300 bg-white px-3 py-1 text-xs font-bold text-rose-700 hover:bg-rose-50"
                        >
                          Suspend
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-3">
            <h3 className="text-base font-extrabold text-[#1E1B4B]">Staff Daily Field Reports ({staffReports.length})</h3>
            {staffReports.length === 0 ? (
              <p className="rounded-xl border border-dashed border-slate-200 bg-slate-50 p-6 text-center text-sm text-slate-500">No staff reports submitted yet.</p>
            ) : (
              <div className="space-y-2.5">
                {staffReports.map((r) => (
                  <div key={r.id} className="rounded-xl border border-slate-200 p-3.5 text-xs space-y-1.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="font-extrabold text-slate-900">{r.title}</p>
                        <p className="text-slate-500">{r.staff_name} ({r.staff_code}) · {r.category} · Beneficiaries: {r.beneficiaries_count}</p>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase ${r.status === 'reviewed' ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'}`}>{r.status}</span>
                        {r.status !== 'reviewed' && (
                          <button
                            type="button"
                            onClick={async () => {
                              await apiRequest(`/api/ngo/admin/staff-reports/${encodeURIComponent(r.id)}/review`, { method: 'PATCH', body: JSON.stringify({ status: 'reviewed', reviewNotes: 'Reviewed by NGO Admin' }) });
                              setNotice(`Report ${r.title} marked reviewed.`);
                              await loadAll();
                            }}
                            className="rounded-lg bg-[#087A35] px-3 py-1 text-[11px] font-bold text-white"
                          >
                            Mark Reviewed
                          </button>
                        )}
                      </div>
                    </div>
                    <p className="text-slate-700">{r.summary}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* MEMBERSHIPS (5 CATEGORIES, CERTIFICATE & ID CARD) */}
      {activeTab === 'memberships' && (
        <div className="space-y-5">
          {/* Direct Issue Member Form */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
            <h2 className="text-base font-extrabold text-[#1E1B4B]">Issue New Membership (7 Payment Tiers • Auto Border Colour, Issue &amp; Expiry Date)</h2>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                setError(null);
                setNotice(null);
                try {
                  const res = await apiRequest<{ member: NgoMemberRecord }>('/api/ngo/admin/memberships', {
                    method: 'POST',
                    body: JSON.stringify(memberForm),
                  });
                  setNotice(`Membership issued! Membership No.: ${res.member.membershipCode}`);
                  setPreviewMember(res.member);
                  setMemberForm({
                    applicantName: '',
                    category: 'general',
                    mobile: '',
                    email: '',
                    dateOfBirth: '',
                    city: '',
                    state: '',
                    utrNumber: '',
                  });
                  await loadAll();
                } catch (caught) {
                  setError(caught instanceof Error ? caught.message : 'Could not issue membership.');
                }
              }}
              className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4"
            >
              <input
                required
                placeholder="Member Full Name *"
                value={memberForm.applicantName}
                onChange={(e) => setMemberForm((f) => ({ ...f, applicantName: e.target.value }))}
                className="rounded-xl border border-slate-300 px-3 py-2 text-xs"
              />
              <select
                value={memberForm.category}
                onChange={(e) => setMemberForm((f) => ({ ...f, category: e.target.value as NgoMembershipCategoryId }))}
                className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold"
              >
                {NGO_MEMBERSHIP_CATEGORIES.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.label} ({cat.validityLabel} • {cat.feeDisplay} • {cat.cardTheme.colorLabel})
                  </option>
                ))}
              </select>
              <input
                required
                placeholder="Mobile Number *"
                value={memberForm.mobile}
                onChange={(e) => setMemberForm((f) => ({ ...f, mobile: e.target.value }))}
                className="rounded-xl border border-slate-300 px-3 py-2 text-xs"
              />
              <input
                required
                type="email"
                placeholder="Email Address *"
                value={memberForm.email}
                onChange={(e) => setMemberForm((f) => ({ ...f, email: e.target.value }))}
                className="rounded-xl border border-slate-300 px-3 py-2 text-xs"
              />
              <input
                type="date"
                value={memberForm.dateOfBirth}
                onChange={(e) => setMemberForm((f) => ({ ...f, dateOfBirth: e.target.value }))}
                className="rounded-xl border border-slate-300 px-3 py-2 text-xs"
              />
              <input
                placeholder="City"
                value={memberForm.city}
                onChange={(e) => setMemberForm((f) => ({ ...f, city: e.target.value }))}
                className="rounded-xl border border-slate-300 px-3 py-2 text-xs"
              />
              <input
                placeholder="UTR / Payment Ref (Optional)"
                value={memberForm.utrNumber}
                onChange={(e) => setMemberForm((f) => ({ ...f, utrNumber: e.target.value }))}
                className="rounded-xl border border-slate-300 px-3 py-2 text-xs"
              />
              <button
                type="submit"
                className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#087A35] px-4 py-2 text-xs font-extrabold text-white hover:bg-[#06632B]"
              >
                <Plus className="h-4 w-4" /> Issue Member &amp; Certificate
              </button>
            </form>
          </div>

          {/* Certificate & Member ID Card Preview */} 
          {previewMember && (
            <div className="rounded-2xl border-2 border-emerald-200 bg-emerald-50/40 p-5 space-y-4">
              <div className="flex items-center justify-between">
                <p className="text-sm font-black text-[#0B2545]">
                  Certificate &amp; Member ID Card Preview — {previewMember.applicantName} ({previewMember.membershipCode})
                </p>
                <button
                  type="button"
                  onClick={() => setPreviewMember(null)}
                  className="rounded-lg border border-slate-300 bg-white px-3 py-1 text-xs font-bold text-slate-700 hover:bg-slate-50"
                >
                  Close Preview
                </button>
              </div>
              <NgoMemberDocuments
                member={previewMember}
                org={{
                  orgName: previewMember.organizationName || 'Organization',
                  logoSrc: previewMember.logoUrl || '/assets/grow-india-logo.svg',
                  registrationNumber: previewMember.registrationNumber,
                  contactEmail: previewMember.contactEmail,
                  contactPhone: previewMember.contactPhone,
                  address: previewMember.orgAddress,
                  website: previewMember.orgWebsite,
                  managerName: previewMember.managerName,
                  managerDesignation: previewMember.managerDesignation,
                  tagline: previewMember.tagline,
                  siteSlug: previewMember.siteSlug || 'growindiango',
                }}
                defaultView="both"
              />
            </div>
          )}

          {/* Registered Members Table */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
            <h3 className="text-sm font-extrabold text-[#1E1B4B] mb-3">Registered Members ({memberships.length})</h3>
            {memberships.length === 0 ? (
              <p className="text-xs text-slate-500">No memberships registered yet.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="min-w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 text-slate-500">
                      <th className="py-2 pr-3 font-bold">Membership No.</th>
                      <th className="py-2 pr-3 font-bold">Member Name</th>
                      <th className="py-2 pr-3 font-bold">Category</th>
                      <th className="py-2 pr-3 font-bold">Issue Date</th>
                      <th className="py-2 pr-3 font-bold">Valid Upto</th>
                      <th className="py-2 pr-3 font-bold">Status</th>
                      <th className="py-2 font-bold">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {memberships.map((m) => (
                      <tr key={m.id}>
                        <td className="py-2.5 pr-3 font-mono font-extrabold text-[#087A35]">{m.membershipCode}</td>
                        <td className="py-2.5 pr-3">
                          <p className="font-bold text-slate-900">{m.applicantName}</p>
                          <p className="text-[11px] text-slate-500">{m.mobile} • {m.email}</p>
                        </td>
                        <td className="py-2.5 pr-3 font-semibold text-slate-700">
                          <span className="inline-flex items-center gap-1.5">
                            <span
                              className="inline-block h-2.5 w-2.5 rounded-full border border-black/15"
                              style={{ backgroundColor: getMembershipCategory(m.category).cardTheme.dotHex }}
                            />
                            {m.categoryLabel} <span className="text-slate-500">({m.validityLabel})</span>
                          </span>
                        </td>
                        <td className="py-2.5 pr-3 font-semibold text-slate-700">{formatMembershipDate(m.issuedAt)}</td>
                        <td className="py-2.5 pr-3 font-bold text-[#087A35]">
                          {m.isLifetime ? 'Lifetime' : formatMembershipDate(m.expiresAt)}
                        </td>
                        <td className="py-2.5 pr-3">
                          <span className={`inline-block rounded-full px-2.5 py-0.5 text-[10px] font-extrabold uppercase ${
                            m.status === 'approved'
                              ? 'bg-emerald-100 text-emerald-800'
                              : m.status === 'rejected'
                                ? 'bg-rose-100 text-rose-800'
                                : 'bg-amber-100 text-amber-800'
                          }`}>
                            {m.status}
                          </span>
                        </td>
                        <td className="py-2.5 flex flex-wrap gap-1.5">
                          <button
                            type="button"
                            onClick={() => setPreviewMember(m)}
                            className="rounded-lg bg-[#0B2545] px-2.5 py-1 text-[11px] font-bold text-white hover:bg-[#133560]"
                          >
                            Certificate &amp; ID Card
                          </button>
                          {m.status !== 'approved' && (
                            <button
                              type="button"
                              onClick={async () => {
                                await apiRequest(`/api/ngo/admin/memberships/${encodeURIComponent(m.id)}/status`, {
                                  method: 'PATCH',
                                  body: JSON.stringify({ status: 'approved' }),
                                });
                                setNotice(`Approved ${m.membershipCode}.`);
                                await loadAll();
                              }}
                              className="rounded-lg bg-[#087A35] px-2.5 py-1 text-[11px] font-bold text-white"
                            >
                              Approve
                            </button>
                          )}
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

      {/* LIVE MEET CONTROL CENTER */}
      {activeTab === 'live-meet' && (
        <div className="space-y-5">
          <div className="rounded-2xl border border-emerald-200 bg-white p-5 shadow-xs space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h3 className="flex items-center gap-2 text-base font-extrabold text-[#102B55]">
                  <Video className="h-5 w-5 text-[#087A35]" /> Create or Start NGO Live Meet
                </h3>
                <p className="mt-0.5 text-xs text-slate-600">
                  No Member, Volunteer, Staff, Trainee, or Candidate can attend Live Meet on your NGO website until you create a session here and set it to <strong>LIVE</strong>.
                </p>
              </div>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-red-50 border border-red-200 px-3 py-1 text-[11px] font-extrabold text-red-700">
                <Radio className="h-3.5 w-3.5" /> {liveMeets.filter((m) => m.status === 'live').length} Active Live Now
              </span>
            </div>

            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              <input
                required
                value={liveMeetForm.title}
                onChange={(e) => setLiveMeetForm((f) => ({ ...f, title: e.target.value }))}
                placeholder="Meeting Title * (e.g. Monthly Member Review)"
                className="rounded-xl border border-slate-300 px-3 py-2 text-xs sm:col-span-2"
              />
              <input
                value={liveMeetForm.hostName}
                onChange={(e) => setLiveMeetForm((f) => ({ ...f, hostName: e.target.value }))}
                placeholder="Host Name (optional)"
                className="rounded-xl border border-slate-300 px-3 py-2 text-xs"
              />
              <input
                type="datetime-local"
                value={liveMeetForm.scheduledAt}
                onChange={(e) => setLiveMeetForm((f) => ({ ...f, scheduledAt: e.target.value }))}
                className="rounded-xl border border-slate-300 px-3 py-2 text-xs"
              />
              <input
                value={liveMeetForm.passcode}
                onChange={(e) => setLiveMeetForm((f) => ({ ...f, passcode: e.target.value }))}
                placeholder="Optional Room Passcode (e.g. 2026)"
                className="rounded-xl border border-slate-300 px-3 py-2 text-xs"
              />
              <label className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-bold text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={liveMeetForm.requireVerifiedId}
                  onChange={(e) => setLiveMeetForm((f) => ({ ...f, requireVerifiedId: e.target.checked }))}
                  className="rounded border-slate-300 accent-[#087A35]"
                />
                Require Verified NGO ID
              </label>
            </div>

            <textarea
              rows={2}
              value={liveMeetForm.description}
              onChange={(e) => setLiveMeetForm((f) => ({ ...f, description: e.target.value }))}
              placeholder="Meeting agenda or instructions for participants (optional)…"
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
            />

            <div>
              <p className="text-[11px] font-extrabold uppercase tracking-wide text-slate-500 mb-2">Allowed Participant Roles</p>
              <div className="flex flex-wrap gap-2">
                {ALL_LIVE_MEET_ROLES.map((r) => {
                  const checked = liveMeetForm.allowedRoles.includes(r.id);
                  return (
                    <button
                      key={r.id}
                      type="button"
                      onClick={() =>
                        setLiveMeetForm((f) => ({
                          ...f,
                          allowedRoles: checked
                            ? f.allowedRoles.filter((x) => x !== r.id)
                            : [...f.allowedRoles, r.id],
                        }))
                      }
                      className={`rounded-full px-3 py-1 text-xs font-bold border transition ${
                        checked
                          ? 'bg-emerald-50 border-[#087A35] text-[#087A35]'
                          : 'bg-white border-slate-200 text-slate-500 hover:bg-slate-50'
                      }`}
                    >
                      {checked ? '✓ ' : ''}{r.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex flex-wrap gap-2.5 pt-1">
              <button
                type="button"
                disabled={liveMeetSaving}
                onClick={() => void handleCreateLiveMeet(true)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-red-600 hover:bg-red-700 disabled:opacity-60 px-4 py-2 text-xs font-extrabold text-white shadow-xs"
              >
                <Play className="h-3.5 w-3.5 fill-white" /> {liveMeetSaving ? 'Creating…' : 'Create & Start LIVE Now'}
              </button>
              <button
                type="button"
                disabled={liveMeetSaving}
                onClick={() => void handleCreateLiveMeet(false)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#087A35] hover:bg-[#06622A] disabled:opacity-60 px-4 py-2 text-xs font-extrabold text-white shadow-xs"
              >
                <Plus className="h-3.5 w-3.5" /> Schedule for Later
              </button>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-3">
            <h3 className="text-base font-extrabold text-[#102B55]">Your NGO Live Meet Sessions ({liveMeets.length})</h3>
            {liveMeets.length === 0 ? (
              <p className="rounded-xl border border-dashed border-slate-200 bg-slate-50 p-6 text-center text-sm text-slate-500">
                No Live Meets created yet. Participants on your NGO website will see &ldquo;No Live Meet Active&rdquo; until you create and start a session above.
              </p>
            ) : (
              <div className="space-y-3">
                {liveMeets.map((m) => {
                  const isLive = m.status === 'live';
                  const isScheduled = m.status === 'scheduled';
                  const attendees = attendeesByMeeting[m.id] ?? [];
                  return (
                    <article
                      key={m.id}
                      className={`rounded-xl border p-4 space-y-3 ${
                        isLive ? 'border-red-300 bg-red-50/30' : 'border-slate-200 bg-slate-50/40'
                      }`}
                    >
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span
                              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-black uppercase ${
                                isLive
                                  ? 'bg-red-600 text-white'
                                  : isScheduled
                                    ? 'bg-amber-100 text-amber-800'
                                    : m.status === 'ended'
                                      ? 'bg-slate-200 text-slate-700'
                                      : 'bg-rose-100 text-rose-700'
                              }`}
                            >
                              {isLive ? '● LIVE NOW' : m.status}
                            </span>
                            <span className="font-mono text-xs font-extrabold text-[#087A35] bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded">
                              {m.roomCode}
                            </span>
                            {m.passcode && (
                              <span className="font-mono text-[11px] font-bold text-indigo-700 bg-indigo-50 border border-indigo-200 px-2 py-0.5 rounded">
                                Passcode: {m.passcode}
                              </span>
                            )}
                            {m.requireVerifiedId && (
                              <span className="text-[10px] font-extrabold text-emerald-800 bg-emerald-100 px-2 py-0.5 rounded">
                                Verified ID Only
                              </span>
                            )}
                          </div>
                          <h4 className="text-sm font-black text-[#102B55]">{m.title}</h4>
                          {m.description && <p className="text-xs text-slate-600">{m.description}</p>}
                          <p className="text-[11px] text-slate-500">
                            Host: <strong>{m.hostName || 'Organization'}</strong>
                            {m.scheduledAt ? ` · Scheduled: ${new Date(m.scheduledAt).toLocaleString('en-IN')}` : ''}
                            {' · '}Allowed: {m.allowedRoles.join(', ')}
                          </p>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          {isScheduled && (
                            <button
                              type="button"
                              onClick={() => void handleUpdateLiveMeetStatus(m.id, 'live')}
                              className="inline-flex items-center gap-1 rounded-lg bg-red-600 hover:bg-red-700 px-3 py-1.5 text-xs font-extrabold text-white"
                            >
                              <Play className="h-3.5 w-3.5 fill-white" /> Go Live
                            </button>
                          )}
                          {isLive && (
                            <button
                              type="button"
                              onClick={() => void handleUpdateLiveMeetStatus(m.id, 'ended')}
                              className="inline-flex items-center gap-1 rounded-lg bg-slate-900 hover:bg-black px-3 py-1.5 text-xs font-extrabold text-white"
                            >
                              <Square className="h-3 w-3 fill-white" /> End Meet
                            </button>
                          )}
                          {(isScheduled || isLive) && (
                            <button
                              type="button"
                              onClick={() => {
                                const shareUrl = `${window.location.origin}/?page=live-meet&room=${encodeURIComponent(m.roomCode)}`;
                                navigator.clipboard?.writeText(shareUrl).catch(() => undefined);
                                setNotice(`Room Code ${m.roomCode} copied! Share with participants.`);
                              }}
                              className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 px-3 py-1.5 text-xs font-bold text-slate-700"
                            >
                              <Copy className="h-3.5 w-3.5" /> Copy Code
                            </button>
                          )}
                          {isScheduled && (
                            <button
                              type="button"
                              onClick={() => void handleUpdateLiveMeetStatus(m.id, 'cancelled')}
                              className="inline-flex items-center gap-1 rounded-lg border border-rose-300 bg-white hover:bg-rose-50 px-2.5 py-1.5 text-xs font-bold text-rose-700"
                            >
                              <XCircle className="h-3.5 w-3.5" /> Cancel
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => void handleToggleAttendees(m.id)}
                            className="inline-flex items-center gap-1 rounded-lg border border-emerald-300 bg-emerald-50 hover:bg-emerald-100 px-3 py-1.5 text-xs font-extrabold text-[#087A35]"
                          >
                            <Users className="h-3.5 w-3.5" /> Attendees ({m.attendeeCount})
                          </button>
                        </div>
                      </div>

                      {expandedAttendeesId === m.id && (
                        <div className="rounded-xl border border-slate-200 bg-white p-3 space-y-2">
                          <p className="text-xs font-extrabold text-[#102B55]">Joined Attendees ({attendees.length})</p>
                          {attendeesLoading ? (
                            <p className="text-xs text-slate-500">Loading attendees…</p>
                          ) : attendees.length === 0 ? (
                            <p className="text-xs text-slate-500">No participants have joined this session yet.</p>
                          ) : (
                            <div className="overflow-x-auto">
                              <table className="w-full text-left text-xs">
                                <thead className="border-b border-slate-200 text-slate-500">
                                  <tr>
                                    <th className="py-1.5 pr-3">Participant</th>
                                    <th className="py-1.5 pr-3">ID</th>
                                    <th className="py-1.5 pr-3">Role</th>
                                    <th className="py-1.5 pr-3">Verification</th>
                                    <th className="py-1.5">Joined At</th>
                                  </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100">
                                  {attendees.map((a) => (
                                    <tr key={a.id}>
                                      <td className="py-1.5 pr-3 font-bold text-slate-900">{a.participantName}</td>
                                      <td className="py-1.5 pr-3 font-mono text-slate-600">{a.participantId}</td>
                                      <td className="py-1.5 pr-3 capitalize text-slate-700">{a.role}</td>
                                      <td className="py-1.5 pr-3">
                                        <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${a.isVerified ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-100 text-slate-600'}`}>
                                          {a.isVerified ? 'Verified' : 'Guest ID'}
                                        </span>
                                      </td>
                                      <td className="py-1.5 text-slate-500">{a.joinedAt ? new Date(a.joinedAt).toLocaleTimeString('en-IN') : '—'}</td>
                                    </tr>
                                  ))}
                                </tbody>
                              </table>
                            </div>
                          )}
                        </div>
                      )}
                    </article>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* CROWDFUNDING CAMPAIGNS MANAGER */}
      {activeTab === 'campaigns' && (
        <div className="space-y-5">
          <form onSubmit={(e) => void handleCreateCampaign(e)} className="rounded-2xl border border-purple-200 bg-white p-5 shadow-xs space-y-4">
            <div>
              <h3 className="flex items-center gap-2 text-base font-extrabold text-[#102B55]">
                <Sparkles className="h-5 w-5 text-purple-700" /> Launch Live Crowdfunding Campaign
              </h3>
              <p className="mt-0.5 text-xs text-slate-600">
                Campaigns created here appear immediately on your public NGO Crowd Funding page with live progress tracking and donor counts.
              </p>
            </div>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              <label className="text-xs font-bold text-slate-700 sm:col-span-2">
                Campaign Title *
                <input
                  required
                  value={campaignForm.title}
                  onChange={(e) => setCampaignForm((f) => ({ ...f, title: e.target.value }))}
                  placeholder="e.g., Sponsor School Kits & Bicycles for 100 Rural Girls"
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-normal"
                />
              </label>
              <label className="text-xs font-bold text-slate-700">
                Focus Pillar
                <select
                  value={campaignForm.pillar}
                  onChange={(e) => setCampaignForm((f) => ({ ...f, pillar: e.target.value as AdminCampaign['pillar'] }))}
                  className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-normal"
                >
                  <option value="Education Support">Education Support</option>
                  <option value="Health & Nutrition">Health &amp; Nutrition</option>
                  <option value="Women Empowerment">Women Empowerment</option>
                  <option value="Livelihood & Skills">Livelihood &amp; Skills</option>
                  <option value="Community Development">Community Development</option>
                </select>
              </label>
              <label className="text-xs font-bold text-slate-700">
                Goal Amount (₹) *
                <input
                  required
                  type="number"
                  min={1000}
                  step={500}
                  value={campaignForm.goalInr}
                  onChange={(e) => setCampaignForm((f) => ({ ...f, goalInr: e.target.value }))}
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-normal"
                />
              </label>
              <label className="text-xs font-bold text-slate-700">
                Suggested Donation (₹)
                <input
                  type="number"
                  min={10}
                  value={campaignForm.suggestedAmountInr}
                  onChange={(e) => setCampaignForm((f) => ({ ...f, suggestedAmountInr: e.target.value }))}
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-normal"
                />
              </label>
              <label className="text-xs font-bold text-slate-700">
                Target End Date
                <input
                  type="date"
                  value={campaignForm.endDate}
                  onChange={(e) => setCampaignForm((f) => ({ ...f, endDate: e.target.value }))}
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-normal"
                />
              </label>
              <label className="text-xs font-bold text-slate-700 sm:col-span-2">
                Short Summary / Impact Highlight
                <input
                  value={campaignForm.summary}
                  onChange={(e) => setCampaignForm((f) => ({ ...f, summary: e.target.value }))}
                  placeholder="e.g., Every ₹1,500 equips one student with books, bag, and uniform."
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-normal"
                />
              </label>
              <label className="text-xs font-bold text-slate-700">
                Cover Image URL (optional)
                <input
                  value={campaignForm.imageUrl}
                  onChange={(e) => setCampaignForm((f) => ({ ...f, imageUrl: e.target.value }))}
                  placeholder="https://..."
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-normal"
                />
              </label>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <label className="flex cursor-pointer items-center gap-2 text-xs font-bold text-slate-700">
                <input
                  type="checkbox"
                  checked={campaignForm.isFeatured}
                  onChange={(e) => setCampaignForm((f) => ({ ...f, isFeatured: e.target.checked }))}
                  className="h-4 w-4 accent-purple-700"
                />
                Feature on Crowdfunding homepage
              </label>
              <button
                type="submit"
                disabled={campaignSaving}
                className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-gradient-to-r from-[#5B1677] to-[#7B1FA2] px-5 py-2.5 text-xs font-extrabold text-white shadow-sm hover:brightness-110 disabled:opacity-60"
              >
                <Plus className="h-4 w-4" /> {campaignSaving ? 'Publishing…' : 'Publish Campaign Live'}
              </button>
            </div>
          </form>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-3">
            <h3 className="text-sm font-extrabold text-[#102B55]">Your Crowdfunding Campaigns ({campaigns.length})</h3>
            {campaigns.length === 0 ? (
              <p className="rounded-xl border border-dashed border-slate-300 bg-slate-50 px-4 py-6 text-center text-xs text-slate-500">
                No custom crowdfunding campaigns yet. Publish your first campaign above to replace the sample showcase with live campaigns.
              </p>
            ) : (
              <div className="grid gap-4 md:grid-cols-2">
                {campaigns.map((c) => (
                  <article key={c.id} className="rounded-2xl border border-slate-200 bg-slate-50/60 p-4 space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <span className="font-mono text-[10px] font-bold text-purple-700">{c.campaignCode} · {c.pillar}</span>
                        <h4 className="text-sm font-extrabold text-[#102B55]">{c.title}</h4>
                      </div>
                      <span
                        className={`shrink-0 rounded-full px-2.5 py-0.5 text-[10px] font-black uppercase ${
                          c.status === 'active'
                            ? 'bg-emerald-100 text-emerald-800'
                            : c.status === 'completed'
                            ? 'bg-sky-100 text-sky-800'
                            : 'bg-amber-100 text-amber-800'
                        }`}
                      >
                        {c.status}
                      </span>
                    </div>
                    <div>
                      <div className="flex items-center justify-between text-xs font-bold text-slate-700">
                        <span>₹{c.raisedInr.toLocaleString('en-IN')} raised of ₹{c.goalInr.toLocaleString('en-IN')}</span>
                        <span>{c.percent}%</span>
                      </div>
                      <div className="mt-1 h-2 w-full overflow-hidden rounded-full bg-purple-100">
                        <div className="h-full rounded-full bg-gradient-to-r from-[#5B1677] to-[#A855F7]" style={{ width: `${c.percent}%` }} />
                      </div>
                      <p className="mt-1.5 text-[11px] font-semibold text-slate-500">
                        {c.supportersCount} supporters · {c.daysLeft} days left · Suggested ₹{c.suggestedAmountInr}
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-2 pt-1">
                      {c.status !== 'active' && (
                        <button
                          type="button"
                          onClick={() => void handleUpdateCampaignStatus(c.id, 'active')}
                          className="rounded-lg bg-emerald-600 px-3 py-1 text-[11px] font-bold text-white hover:bg-emerald-700"
                        >
                          Activate
                        </button>
                      )}
                      {c.status === 'active' && (
                        <button
                          type="button"
                          onClick={() => void handleUpdateCampaignStatus(c.id, 'paused')}
                          className="rounded-lg bg-amber-500 px-3 py-1 text-[11px] font-bold text-white hover:bg-amber-600"
                        >
                          Pause
                        </button>
                      )}
                      {c.status !== 'completed' && (
                        <button
                          type="button"
                          onClick={() => void handleUpdateCampaignStatus(c.id, 'completed')}
                          className="rounded-lg bg-sky-600 px-3 py-1 text-[11px] font-bold text-white hover:bg-sky-700"
                        >
                          Mark Completed
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => void handleUpdateCampaignStatus(c.id, 'archived')}
                        className="rounded-lg border border-rose-200 bg-white px-3 py-1 text-[11px] font-bold text-rose-700 hover:bg-rose-50"
                      >
                        Archive
                      </button>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {activeTab === 'ngo-erp' && <NgoErpPortal />}
      {activeTab === 'funding-engine' && <NgoFundingEngineTab />}
      {activeTab === 'social-manager' && <NgoSocialManagerTab />}
      {activeTab === 'e-test' && <NgoETestAdminTab />}

      {/* FULL APPLICATION FORM & DOCUMENTS REVIEW MODAL */}
      {selectedAppForReview && (() => {
        const app = applications.find((a) => a.id === selectedAppForReview.id) ?? selectedAppForReview;
        const fd = (app.form_data ?? {}) as Record<string, unknown>;
        const docs = extractApplicationDocuments(fd);
        const skipKeys = new Set(['documents', 'feeSplit', 'submissionMode', 'formId', 'feeRupees']);
        const detailEntries = Object.entries(fd)
          .filter(([k, v]) => !skipKeys.has(k) && v !== null && v !== undefined && String(v).trim() !== '' && !(typeof v === 'object' && !Array.isArray(v)))
          .map(([k, v]) => ({
            key: k,
            label: k.replace(/([A-Z])/g, ' $1').replace(/_/g, ' ').replace(/^\w/, (c) => c.toUpperCase()).trim(),
            value: Array.isArray(v) ? v.join(', ') : String(v),
          }));
        return (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs" role="dialog" aria-modal="true">
            <div className="flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
              <div className="flex items-center justify-between gap-3 bg-gradient-to-r from-[#004B35] to-[#087A35] px-5 py-4 text-white">
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-wider text-emerald-100">
                    {app.program_type.replace(/_/g, ' ')} Application · {app.application_code}
                  </p>
                  <h3 className="text-lg font-black">{app.applicant_name}</h3>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedAppForReview(null)}
                  className="rounded-lg bg-white/15 p-1.5 text-white hover:bg-white/25"
                  aria-label="Close review modal"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              <div className="flex-1 space-y-5 overflow-y-auto p-5">
                {/* Quick Status & Fee Strip */}
                <div className="grid gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3.5 sm:grid-cols-4">
                  <div>
                    <p className="text-[10px] font-bold uppercase text-slate-500">Status</p>
                    <p className="mt-0.5 text-xs font-extrabold capitalize text-[#102B55]">{app.status.replace(/_/g, ' ')}</p>
                  </div>
                  <div>
                    <p className="text-[10px] font-bold uppercase text-slate-500">Fee Paid</p>
                    <p className="mt-0.5 font-mono text-xs font-extrabold text-[#087A35]">{app.fee_paise > 0 ? formatInrFromPaise(app.fee_paise) : 'Free'}</p>
                  </div>
                  <div>
                    <p className="text-[10px] font-bold uppercase text-slate-500">Payment / UTR ID</p>
                    <p className="mt-0.5 truncate font-mono text-xs font-bold text-slate-700" title={String(fd.razorpayPaymentId || app.utr_number || '—')}>
                      {String(fd.razorpayPaymentId || app.utr_number || '—')}
                    </p>
                  </div>
                  <div>
                    <p className="text-[10px] font-bold uppercase text-slate-500">Submitted On</p>
                    <p className="mt-0.5 text-xs font-bold text-slate-700">{new Date(app.created_at).toLocaleDateString('en-IN')}</p>
                  </div>
                </div>

                {/* Full Submitted Form Fields */}
                <div>
                  <h4 className="mb-2.5 flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wide text-[#102B55]">
                    <FileText className="h-4 w-4 text-[#087A35]" /> Complete Application Details
                  </h4>
                  <div className="grid gap-2.5 sm:grid-cols-2">
                    <div className="rounded-lg border border-slate-100 bg-slate-50/70 px-3 py-2">
                      <p className="text-[10px] font-bold uppercase text-slate-500">Applicant Name</p>
                      <p className="text-xs font-bold text-slate-900">{app.applicant_name || '—'}</p>
                    </div>
                    <div className="rounded-lg border border-slate-100 bg-slate-50/70 px-3 py-2">
                      <p className="text-[10px] font-bold uppercase text-slate-500">Mobile / Email</p>
                      <p className="text-xs font-bold text-slate-900">{[app.applicant_mobile || String(fd.mobile || ''), app.contact_email || String(fd.email || '')].filter(Boolean).join(' · ') || '—'}</p>
                    </div>
                    {detailEntries.map((item) => (
                      <div key={item.key} className="rounded-lg border border-slate-100 bg-slate-50/70 px-3 py-2">
                        <p className="text-[10px] font-bold uppercase text-slate-500">{item.label}</p>
                        <p className="break-words text-xs font-semibold text-slate-800">{item.value}</p>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Uploaded Documents & Photos */}
                <div>
                  <h4 className="mb-2.5 flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wide text-[#102B55]">
                    <Download className="h-4 w-4 text-[#087A35]" /> Uploaded Documents ({docs.length})
                  </h4>
                  {docs.length === 0 ? (
                    <p className="rounded-xl border border-dashed border-slate-200 bg-slate-50 p-4 text-center text-xs text-slate-500">
                      No uploaded documents attached with this application.
                    </p>
                  ) : (
                    <div className="grid gap-3 sm:grid-cols-2">
                      {docs.map((doc) => (
                        <div key={doc.key} className="rounded-xl border border-slate-200 bg-white p-3 shadow-2xs">
                          <div className="flex items-center justify-between gap-2">
                            <div>
                              <p className="text-xs font-extrabold text-[#102B55]">{doc.label}</p>
                              <p className="max-w-[200px] truncate text-[11px] text-slate-500">{doc.fileName}</p>
                            </div>
                            <a
                              href={doc.dataUrl}
                              download={doc.fileName}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[11px] font-bold text-emerald-800 hover:bg-emerald-100"
                            >
                              <Download className="h-3 w-3" /> Download
                            </a>
                          </div>
                          {doc.isImage && (
                            <img
                              src={doc.dataUrl}
                              alt={doc.label}
                              className="mt-2.5 max-h-48 w-full rounded-lg border border-slate-100 bg-slate-50 object-contain"
                            />
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {/* Modal Action Footer */}
              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 bg-slate-50 px-5 py-3.5">
                {app.status === 'approved' ? (
                  <>
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-100 px-3 py-1 text-xs font-extrabold text-emerald-800">
                      <CheckCircle2 className="h-3.5 w-3.5" /> Approved &amp; Locked
                    </span>
                    <button
                      type="button"
                      onClick={() => openApprovalSlip(app)}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[#087A35] px-4 py-1.5 text-xs font-bold text-white hover:bg-[#06622A]"
                    >
                      <Printer className="h-3.5 w-3.5" /> Print / Download Approval Slip
                    </button>
                  </>
                ) : (
                  <>
                    <input
                      value={reviewNotes[app.id] ?? app.review_notes ?? ''}
                      onChange={(e) => setReviewNotes((prev) => ({ ...prev, [app.id]: e.target.value }))}
                      placeholder="Optional review note…"
                      className="min-w-[180px] flex-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
                    />
                    <div className="flex flex-wrap items-center gap-2">
                      <button type="button" onClick={() => void updateApplicationStatus(app.id, 'under_review')} className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-1.5 text-xs font-bold text-amber-800 hover:bg-amber-100">Under Review</button>
                      <button type="button" onClick={() => void updateApplicationStatus(app.id, 'approved')} className="rounded-lg bg-[#087A35] px-3 py-1.5 text-xs font-bold text-white hover:bg-[#06622A]">Approve</button>
                      <button type="button" onClick={() => void updateApplicationStatus(app.id, 'rejected')} className="rounded-lg border border-rose-300 bg-rose-50 px-3 py-1.5 text-xs font-bold text-rose-700 hover:bg-rose-100">Reject</button>
                    </div>
                  </>
                )}
              </div>
            </div>
          </div>
        );
      })()}
    </section>
  );
};
