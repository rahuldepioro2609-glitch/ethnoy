import React from 'react';
import {
  ArrowRight,
  Building2,
  CreditCard,
  Globe,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { ORG_TYPE_BY_CODE, type OrgTypeCode } from '../../utils/websiteBuilder';

export type CategoryBannerSection = 'wallet' | 'staff' | 'profile' | 'website' | 'settings';

interface BannerCopy {
  title: string;
  description: string;
  tags: string[];
  actionLabel?: string;
  actionSectionId?: string;
}

const BANNER_COPY: Record<CategoryBannerSection, Record<OrgTypeCode, BannerCopy>> = {
  wallet: {
    'ET-001': {
      title: 'School Fees & Organisational Settlement Wallet',
      description: 'Track student admission fees, exam fee collections, and bank withdrawal requests for your school.',
      tags: ['Admission Fees', 'Exam Fees', 'UPI & Bank Payouts'],
      actionLabel: 'School ERP Portal',
      actionSectionId: 'institute-category-portal',
    },
    'ET-002': {
      title: 'NGO 80G Donations, Crowdfunding & Payout Wallet',
      description: 'Monitor verified public donations, crowdfunding campaign proceeds, membership fees, and bank settlements.',
      tags: ['80G Donations', 'Crowdfunding Funds', 'Membership Fees', 'Transparent Payouts'],
      actionLabel: 'NGO Donation Ledger',
      actionSectionId: 'institute-ngo-portal',
    },
    'ET-003': {
      title: 'Hospital OPD / IPD Billing & Settlement Wallet',
      description: 'Track patient appointment collections, diagnostic billing, and verified hospital bank payouts.',
      tags: ['OPD Collections', 'Lab Billing', 'Hospital Payouts'],
      actionLabel: 'Hospital Portal',
      actionSectionId: 'institute-category-portal',
    },
    'ET-004': {
      title: 'College Tuition, Semester & Exam Fee Wallet',
      description: 'Manage degree admission fees, semester exam collections, and organisational settlements.',
      tags: ['Semester Fees', 'Exam Collections', 'College Payouts'],
      actionLabel: 'College Portal',
      actionSectionId: 'institute-category-portal',
    },
    'ET-005': {
      title: 'Academy Coaching Fees, Batch & Test Series Wallet',
      description: 'Track RIMC / RMS / Sainik School admission fees, scholarship form fees, notes purchases, and payouts.',
      tags: ['Admission Fees', 'Scholarship Forms', 'Study Notes', 'Test Series'],
      actionLabel: 'Academy Portal',
      actionSectionId: 'institute-category-portal',
    },
    'ET-006': {
      title: 'Enterprise Billing & B2B Settlement Wallet',
      description: 'Track corporate payments, service invoices, and bank settlements for your organization.',
      tags: ['B2B Collections', 'Service Invoices', 'Bank Settlements'],
      actionLabel: 'Industry Portal',
      actionSectionId: 'institute-category-portal',
    },
    'ET-007': {
      title: 'Department Fee Receipts & Treasury Wallet',
      description: 'Track recruitment application fees, tender document fees, and official settlements.',
      tags: ['Recruitment Fees', 'Tender Fees', 'Audit Trail'],
      actionLabel: 'Government Portal',
      actionSectionId: 'institute-category-portal',
    },
    'ET-008': {
      title: 'PSU E-Procurement & Recruitment Fee Wallet',
      description: 'Monitor PSU recruitment application collections, tender fees, and verified bank transfers.',
      tags: ['PSU Recruitment', 'Tender Collections', 'Statutory Audit'],
      actionLabel: 'PSU Portal',
      actionSectionId: 'institute-category-portal',
    },
  },
  staff: {
    'ET-001': {
      title: 'School Faculty, Teachers & Admin Staff',
      description: 'Assign role-based permissions for academic coordinators, teachers, and office administrators.',
      tags: ['Principal', 'Class Teacher', 'Exam Coordinator', 'Fee Clerk'],
    },
    'ET-002': {
      title: 'NGO Team, Field Coordinators & Volunteer Leads',
      description: 'Manage your organization staff, district/block coordinators, 80G accountants, and Live Meet hosts.',
      tags: ['Project Manager', 'Field Coordinator', 'Volunteer Lead', '80G Accountant', 'Live Meet Host'],
      actionLabel: 'Manage NGO Staff & Volunteers',
      actionSectionId: 'institute-ngo-portal',
    },
    'ET-003': {
      title: 'Hospital Doctors, Nursing & Clinical Desk Staff',
      description: 'Create scoped access for specialist doctors, OPD desk operators, lab technicians, and billing staff.',
      tags: ['Specialist Doctor', 'OPD Desk', 'Nursing Lead', 'Lab Technician', 'Billing Officer'],
    },
    'ET-004': {
      title: 'College Professors, HODs & Placement Officers',
      description: 'Assign departmental permissions across faculty, exam controllers, librarians, and placement cells.',
      tags: ['HOD / Professor', 'Exam Controller', 'Placement Officer', 'Librarian'],
    },
    'ET-005': {
      title: 'Academy Faculty, Mentors & Batch Counselors',
      description: 'Add RIMC, RMS & Sainik School subject faculty, hostel wardens, CBT invigilators, and admission counselors.',
      tags: ['Defence Faculty', 'Batch Coordinator', 'Admission Counselor', 'CBT Invigilator'],
    },
    'ET-006': {
      title: 'Corporate HR, Operations & QA Team',
      description: 'Provision role-based accounts for hiring interviewers, plant supervisors, and ISO quality officers.',
      tags: ['HR Manager', 'Operations Lead', 'QA / ISO Officer', 'Sales Coordinator'],
    },
    'ET-007': {
      title: 'Government Department Officers & Nodal Staff',
      description: 'Assign official desk access for scheme officers, grievance redressal staff, and recruitment panels.',
      tags: ['Nodal Officer', 'Scheme Coordinator', 'Grievance Officer', 'Panel Member'],
    },
    'ET-008': {
      title: 'PSU Officers, Tender & Recruitment Committee',
      description: 'Manage role-based access for project leads, e-procurement officers, and HR recruitment panels.',
      tags: ['Project Officer', 'Tender Coordinator', 'HR Recruitment', 'Compliance Auditor'],
    },
  },
  profile: {
    'ET-001': { title: 'Official School Identity & Board Affiliation', description: 'Keep CBSE/ICSE/State board affiliation, UDISE code, and Principal details verified.', tags: ['Affiliation Board', 'UDISE Code', 'Principal Details'] },
    'ET-002': { title: 'Official NGO Registration, 12A & 80G Identity', description: 'Ensure your NGO registration number, 12A/80G credentials, and National President/Director info stay accurate for receipts.', tags: ['NGO Darpan', '12A & 80G', 'Trust / Society Reg.'] },
    'ET-003': { title: 'Hospital Clinical Registration & NABH Profile', description: 'Maintain verified hospital licensing, emergency helpline, and Medical Superintendent details.', tags: ['NABH / Clinical Reg.', 'Emergency Contact', 'Bed Capacity'] },
    'ET-004': { title: 'College University Affiliation & AISHE Profile', description: 'Keep affiliating university, UGC/AICTE approval, and Principal/Registrar records verified.', tags: ['UGC / AICTE', 'AISHE Code', 'Affiliating University'] },
    'ET-005': { title: 'Academy Director, Campus & Coaching Profile', description: 'Maintain Director details, helpline numbers, and target exam details (RIMC, RMS, Sainik School).', tags: ['Director Profile', 'Target Exams', 'Campus Address'] },
    'ET-006': { title: 'Company CIN, MSME / Udyam & ISO Profile', description: 'Keep corporate registration, GST/MSME details, and authorized signatory records up to date.', tags: ['CIN / Udyam', 'ISO Certifications', 'Authorized Signatory'] },
    'ET-007': { title: 'Government Department & Jurisdiction Profile', description: 'Maintain Ministry/Department identity, gazette code, and official nodal contact details.', tags: ['Ministry / Dept.', 'Jurisdiction', 'Gazette Code'] },
    'ET-008': { title: 'PSU Corporate & Administrative Ministry Profile', description: 'Keep PSU category, administrative ministry, and statutory signatory details verified.', tags: ['PSU Category', 'Admin Ministry', 'Official Signatory'] },
  },
  website: {
    'ET-001': { title: 'Public School Website Builder (ET-001)', description: 'Customize your school homepage, admissions, notices, faculty, gallery, and fee portal.', tags: ['Admissions', 'Faculty', 'Notices', 'Gallery'] },
    'ET-002': { title: 'Public NGO Website Builder (ET-002 · Grow India Layout)', description: 'Customize hero slider, 80G donation portal, crowdfunding, volunteer/member portals, and Live Meet.', tags: ['80G Donate', 'Crowdfunding', 'Live Meet', 'Volunteer Portal'] },
    'ET-003': { title: 'Public Hospital Website Builder (ET-003)', description: 'Showcase hospital departments, specialist doctors, OPD appointment booking, and health notices.', tags: ['Departments', 'Doctors', 'OPD Booking', 'Emergency'] },
    'ET-004': { title: 'Public College Website Builder (ET-004)', description: 'Publish degree courses, departments, semester admissions, results, and campus placements.', tags: ['Courses', 'Departments', 'Placements', 'Results'] },
    'ET-005': { title: 'Public Academy Website Builder (ET-005 · Cadet Campus Layout)', description: 'Configure RIMC / RMS / Sainik School cards, 2s hero slider, results ticker, and Parent/Staff/Student logins.', tags: ['RIMC / RMS / Sainik', 'Hero Slider', 'Results Ticker', 'Login Portals'] },
    'ET-006': { title: 'Public Industry Website Builder (ET-006)', description: 'Showcase manufacturing capabilities, product catalog, ISO certifications, and career openings.', tags: ['Products', 'Manufacturing', 'Certifications', 'Careers'] },
    'ET-007': { title: 'Public Government Department Website (ET-007)', description: 'Publish citizen schemes, official circulars/GOs, tenders, and public notices.', tags: ['Schemes', 'Circulars / GOs', 'Tenders', 'Citizen Desk'] },
    'ET-008': { title: 'Public PSU Website Builder (ET-008)', description: 'Publish PSU projects, e-procurement tenders, recruitment drives, and annual reports.', tags: ['Projects', 'Tenders', 'Careers', 'Annual Reports'] },
  },
  settings: {
    'ET-001': { title: 'School Verification, Board Docs & Support', description: 'Upload affiliation certificates, review compliance approvals, and contact ELTNOY School Support.', tags: ['Affiliation Cert', 'UDISE Proof', 'Priority Support'] },
    'ET-002': { title: 'NGO 12A / 80G Verification, Trust Deed & Support', description: 'Manage NGO Darpan, 12A/80G certificates, PAN/Trust Deed verification, and dedicated NGO support.', tags: ['12A Certificate', '80G Certificate', 'NGO Darpan', 'Trust Deed'] },
    'ET-003': { title: 'Hospital Clinical Licensing & Healthcare Support', description: 'Upload Clinical Establishment Act registration, NABH documents, and reach ELTNOY Healthcare Desk.', tags: ['Clinical Reg.', 'NABH Docs', '24x7 Desk'] },
    'ET-004': { title: 'College UGC / AICTE Verification & Support', description: 'Manage university affiliation documents, compliance records, and higher-ed support tickets.', tags: ['UGC / AICTE', 'Affiliation Letter', 'Compliance'] },
    'ET-005': { title: 'Academy Verification, Prospectus & Support', description: 'Verify coaching center registration, authorized signatory IDs, and get Academy Portal support.', tags: ['Academy Reg.', 'Signatory ID', 'CBT Support'] },
    'ET-006': { title: 'Corporate CIN / ISO Compliance & Support', description: 'Manage company incorporation, MSME/Udyam, ISO certificates, and enterprise support tickets.', tags: ['CIN / GST', 'ISO Certs', 'Enterprise Desk'] },
    'ET-007': { title: 'Government Nodal Verification & Official Support', description: 'Manage department authorization letters, compliance records, and government onboarding support.', tags: ['Nodal Authorization', 'Official Seal', 'Gov Desk'] },
    'ET-008': { title: 'PSU Statutory Compliance & Support', description: 'Manage PSU authorization documents, audit compliance, and dedicated organisational support.', tags: ['Ministry Auth', 'Statutory Docs', 'PSU Desk'] },
  },
};

const SECTION_ICON: Record<CategoryBannerSection, React.ComponentType<{ className?: string }>> = {
  wallet: CreditCard,
  staff: Users,
  profile: Building2,
  website: Globe,
  settings: ShieldCheck,
};

export const CategorySectionBanner: React.FC<{
  orgTypeCode: OrgTypeCode;
  section: CategoryBannerSection;
  onNavigateSection?: (sectionId: string) => void;
}> = ({ orgTypeCode, section, onNavigateSection }) => {
  const orgMeta = ORG_TYPE_BY_CODE[orgTypeCode] ?? ORG_TYPE_BY_CODE['ET-001'];
  const copy = BANNER_COPY[section][orgTypeCode] ?? BANNER_COPY[section]['ET-001'];
  const Icon = SECTION_ICON[section];

  return (
    <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-gradient-to-r from-slate-50 via-white to-slate-50 px-4 py-3.5 shadow-2xs">
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <span className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[10px] font-black uppercase tracking-wider ${orgMeta.badgeClass}`}>
            <Icon className="h-3 w-3" /> {orgMeta.shortLabel} · {orgMeta.code}
          </span>
          <h2 className="text-sm font-extrabold text-[#0B2545]">{copy.title}</h2>
        </div>
        <p className="mt-1 text-xs text-slate-600">{copy.description}</p>
        <div className="mt-2 flex flex-wrap gap-1.5">
          {copy.tags.map((tag) => (
            <span key={tag} className="rounded-md bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-700">
              {tag}
            </span>
          ))}
        </div>
      </div>
      {copy.actionLabel && copy.actionSectionId && onNavigateSection && (
        <button
          type="button"
          onClick={() => onNavigateSection(copy.actionSectionId!)}
          className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-xl bg-[#0B2545] px-3.5 py-2 text-xs font-extrabold text-white hover:bg-[#1D4ED8]"
        >
          {copy.actionLabel} <ArrowRight className="h-3.5 w-3.5" />
        </button>
      )}
    </div>
  );
};
