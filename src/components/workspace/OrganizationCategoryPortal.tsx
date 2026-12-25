import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  Award,
  BedDouble,
  Bell,
  BookOpen,
  Briefcase,
  Building2,
  Bus,
  Calendar,
  CheckCircle2,
  ClipboardCheck,
  ClipboardList,
  Cloud,
  CloudOff,
  CreditCard,
  Download,
  Factory,
  FileCheck2,
  FileText,
  FlaskConical,
  GraduationCap,
  HeartPulse,
  Landmark,
  Layers,
  Loader2,
  Package,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  Siren,
  Sparkles,
  Stethoscope,
  Trash2,
  Truck,
  UserCheck,
  Users,
} from 'lucide-react';
import { apiRequest } from '../../api';
import type { OrgTypeCode } from '../../utils/websiteBuilder';

interface PortalFieldDef {
  key: 'col1' | 'col2' | 'col3' | 'col4' | 'col5';
  label: string;
  placeholder: string;
}

interface PortalTabDef {
  id: string;
  label: string;
  description: string;
  icon: React.ComponentType<{ className?: string }>;
  statuses: string[];
  fields: PortalFieldDef[];
  seed: Array<{
    id: string;
    col1: string;
    col2: string;
    col3: string;
    col4: string;
    col5: string;
    status: string;
    createdAt: string;
  }>;
}

interface CategoryPortalConfig {
  code: Exclude<OrgTypeCode, 'ET-002'>;
  portalTitle: string;
  eyebrow: string;
  subtitle: string;
  heroGradient: string;
  accentPillClass: string;
  primaryButtonClass: string;
  icon: React.ComponentType<{ className?: string }>;
  tabs: PortalTabDef[];
}

interface PortalRecord {
  id: string;
  col1: string;
  col2: string;
  col3: string;
  col4: string;
  col5: string;
  status: string;
  createdAt: string;
}

type CategoryStore = Record<string, PortalRecord[]>;

const CATEGORY_PORTAL_CONFIGS: Record<Exclude<OrgTypeCode, 'ET-002'>, CategoryPortalConfig> = {
  'ET-003': {
    code: 'ET-003',
    portalTitle: 'Hospital Operations Portal',
    eyebrow: 'ELTNOY Hospital Management Suite',
    subtitle: 'Manage OPD appointments, specialist doctors, wards & ICU beds, lab reports, pharmacy billing, and emergency dispatch in one tenant-isolated workspace.',
    heroGradient: 'from-rose-700 via-red-700 to-rose-900',
    accentPillClass: 'bg-rose-50 text-rose-700 border-rose-200',
    primaryButtonClass: 'bg-rose-600 hover:bg-rose-700 text-white',
    icon: HeartPulse,
    tabs: [
      {
        id: 'opd',
        label: 'OPD & Appointments',
        description: 'Track daily outpatient appointments, token numbers, consultation fees, and check-in status.',
        icon: Calendar,
        statuses: ['Scheduled', 'Checked-In', 'Completed', 'Cancelled'],
        fields: [
          { key: 'col1', label: 'Patient Name', placeholder: 'e.g. Rajesh Verma (42M)' },
          { key: 'col2', label: 'Doctor', placeholder: 'e.g. Dr. Ananya Sharma' },
          { key: 'col3', label: 'Department', placeholder: 'e.g. Cardiology / General Medicine' },
          { key: 'col4', label: 'Slot / Date', placeholder: 'e.g. Today · 10:30 AM' },
          { key: 'col5', label: 'Token / Fee', placeholder: 'e.g. OPD-104 · ₹500' },
        ],
        seed: [
          { id: 'opd-1', col1: 'Rajesh Verma (42M)', col2: 'Dr. Ananya Sharma', col3: 'Cardiology', col4: 'Today · 10:30 AM', col5: 'OPD-104 · ₹500', status: 'Checked-In', createdAt: '2026-12-10' },
          { id: 'opd-2', col1: 'Sunita Devi (35F)', col2: 'Dr. Vikram Patel', col3: 'Orthopedics', col4: 'Today · 11:15 AM', col5: 'OPD-108 · ₹400', status: 'Scheduled', createdAt: '2026-12-10' },
          { id: 'opd-3', col1: 'Mohan Lal (58M)', col2: 'Dr. Meera Joshi', col3: 'General Medicine', col4: 'Today · 09:45 AM', col5: 'OPD-099 · ₹300', status: 'Completed', createdAt: '2026-12-10' },
        ],
      },
      {
        id: 'doctors',
        label: 'Doctors & Specialists',
        description: 'Maintain your medical directory, OPD schedules, qualifications, and cabin allocation.',
        icon: Stethoscope,
        statuses: ['Available', 'On Round', 'In OT', 'On Leave'],
        fields: [
          { key: 'col1', label: 'Doctor Name', placeholder: 'e.g. Dr. Ananya Sharma' },
          { key: 'col2', label: 'Specialization', placeholder: 'e.g. Interventional Cardiology' },
          { key: 'col3', label: 'Qualification', placeholder: 'e.g. MD, DM (Cardiology)' },
          { key: 'col4', label: 'OPD Timings', placeholder: 'e.g. Mon–Sat · 9 AM – 2 PM' },
          { key: 'col5', label: 'Room / Ext', placeholder: 'e.g. Cabin 204 · Ext 412' },
        ],
        seed: [
          { id: 'doc-1', col1: 'Dr. Ananya Sharma', col2: 'Cardiology', col3: 'MD, DM (AIIMS)', col4: 'Mon–Sat · 9 AM – 2 PM', col5: 'Cabin 204 · Ext 412', status: 'Available', createdAt: '2026-12-01' },
          { id: 'doc-2', col1: 'Dr. Vikram Patel', col2: 'Orthopedics', col3: 'MS (Ortho)', col4: 'Mon–Sat · 10 AM – 4 PM', col5: 'Cabin 108 · Ext 309', status: 'On Round', createdAt: '2026-12-01' },
        ],
      },
      {
        id: 'wards',
        label: 'Wards & ICU Beds',
        description: 'Monitor real-time bed capacity across ICU, general wards, private rooms, and NICU.',
        icon: BedDouble,
        statuses: ['Available', 'Near Full', 'Full', 'Sanitizing'],
        fields: [
          { key: 'col1', label: 'Ward / Unit Name', placeholder: 'e.g. ICU Ward A' },
          { key: 'col2', label: 'Total Beds', placeholder: 'e.g. 20 Beds' },
          { key: 'col3', label: 'Occupied', placeholder: 'e.g. 16 Occupied (4 Free)' },
          { key: 'col4', label: 'Nursing In-Charge', placeholder: 'e.g. Sister Kavita Nair' },
          { key: 'col5', label: 'Tariff / Day', placeholder: 'e.g. ₹4,500 / day' },
        ],
        seed: [
          { id: 'wrd-1', col1: 'ICU Critical Care A', col2: '20 Beds', col3: '17 Occupied (3 Free)', col4: 'Sister Kavita Nair', col5: '₹5,500 / day', status: 'Near Full', createdAt: '2026-12-10' },
          { id: 'wrd-2', col1: 'General Ward — Floor 2', col2: '40 Beds', col3: '24 Occupied (16 Free)', col4: 'Nurse Ritu Verma', col5: '₹1,200 / day', status: 'Available', createdAt: '2026-12-10' },
        ],
      },
      {
        id: 'labs',
        label: 'Lab & Diagnostics',
        description: 'Track pathology samples, radiology scans, and patient diagnostic report readiness.',
        icon: FlaskConical,
        statuses: ['Sample Collected', 'Processing', 'Report Ready', 'Delivered'],
        fields: [
          { key: 'col1', label: 'Patient Name', placeholder: 'e.g. Amit Singh' },
          { key: 'col2', label: 'Investigation / Test', placeholder: 'e.g. CBC + Lipid Profile' },
          { key: 'col3', label: 'Sample ID', placeholder: 'e.g. LAB-2026-8841' },
          { key: 'col4', label: 'Referred By', placeholder: 'e.g. Dr. Meera Joshi' },
          { key: 'col5', label: 'Report Date', placeholder: 'e.g. 10 Dec 2026 · 4 PM' },
        ],
        seed: [
          { id: 'lab-1', col1: 'Amit Singh', col2: 'CBC + Lipid Profile', col3: 'LAB-2026-8841', col4: 'Dr. Meera Joshi', col5: '10 Dec 2026 · 4 PM', status: 'Report Ready', createdAt: '2026-12-10' },
          { id: 'lab-2', col1: 'Priya Tiwari', col2: 'MRI Lumbar Spine', col3: 'RAD-2026-1920', col4: 'Dr. Vikram Patel', col5: '10 Dec 2026 · 6 PM', status: 'Processing', createdAt: '2026-12-10' },
        ],
      },
      {
        id: 'billing',
        label: 'Billing & Pharmacy',
        description: 'Record OPD/IPD invoices, pharmacy prescriptions, insurance claims, and payment receipts.',
        icon: CreditCard,
        statuses: ['Paid', 'Pending', 'Insurance Claim', 'Refunded'],
        fields: [
          { key: 'col1', label: 'Invoice / Bill No.', placeholder: 'e.g. INV-HOS-4021' },
          { key: 'col2', label: 'Patient Name', placeholder: 'e.g. Rajesh Verma' },
          { key: 'col3', label: 'Service / Medicines', placeholder: 'e.g. ECG + Consultation + Rx' },
          { key: 'col4', label: 'Amount (₹)', placeholder: 'e.g. ₹2,450' },
          { key: 'col5', label: 'Payment Mode', placeholder: 'e.g. UPI / Cash / Ayushman' },
        ],
        seed: [
          { id: 'bil-1', col1: 'INV-HOS-4021', col2: 'Rajesh Verma', col3: 'ECG + Cardiology OPD + Rx', col4: '₹2,450', col5: 'UPI', status: 'Paid', createdAt: '2026-12-10' },
          { id: 'bil-2', col1: 'INV-HOS-4022', col2: 'Mohan Lal', col3: 'IPD Advance + Lab Panel', col4: '₹12,000', col5: 'TPA / Cashless', status: 'Insurance Claim', createdAt: '2026-12-10' },
        ],
      },
      {
        id: 'emergency',
        label: 'Emergency & Ambulance',
        description: 'Coordinate 24x7 ambulance dispatch, trauma triage, and emergency admissions.',
        icon: Siren,
        statuses: ['Dispatched', 'En Route', 'Admitted', 'Closed'],
        fields: [
          { key: 'col1', label: 'Case / Call ID', placeholder: 'e.g. ER-2026-312' },
          { key: 'col2', label: 'Patient / Caller', placeholder: 'e.g. Deepak Yadav' },
          { key: 'col3', label: 'Ambulance / Unit', placeholder: 'e.g. ALS-02 (MP09-AB-1122)' },
          { key: 'col4', label: 'Location / Triage', placeholder: 'e.g. Vijay Nagar · Red Priority' },
          { key: 'col5', label: 'Duty Doctor', placeholder: 'e.g. Dr. R.K. Dubey (ER)' },
        ],
        seed: [
          { id: 'er-1', col1: 'ER-2026-312', col2: 'Deepak Yadav', col3: 'ALS-02 (MP09-AB-1122)', col4: 'Vijay Nagar · Priority Red', col5: 'Dr. R.K. Dubey', status: 'Admitted', createdAt: '2026-12-10' },
        ],
      },
    ],
  },

  'ET-005': {
    code: 'ET-005',
    portalTitle: 'Academy & Coaching Portal',
    eyebrow: 'ELTNOY Academy & Coaching Suite',
    subtitle: 'Manage courses & batches, student admissions, test series & CBT mocks, LMS study material, faculty mentors, and fee installments.',
    heroGradient: 'from-indigo-700 via-violet-700 to-purple-900',
    accentPillClass: 'bg-indigo-50 text-indigo-700 border-indigo-200',
    primaryButtonClass: 'bg-indigo-600 hover:bg-indigo-700 text-white',
    icon: GraduationCap,
    tabs: [
      {
        id: 'batches',
        label: 'Courses & Batches',
        description: 'Create and monitor classroom/online batches, timings, mentors, and seat strength.',
        icon: Layers,
        statuses: ['Running', 'Admissions Open', 'Upcoming', 'Completed'],
        fields: [
          { key: 'col1', label: 'Batch Name', placeholder: 'e.g. SSC CGL Target Batch 2026' },
          { key: 'col2', label: 'Target Exam / Course', placeholder: 'e.g. SSC CGL Tier I + II' },
          { key: 'col3', label: 'Lead Faculty', placeholder: 'e.g. Prof. Arvind Mishra' },
          { key: 'col4', label: 'Schedule / Mode', placeholder: 'e.g. Mon–Sat · 7:30 AM (Hybrid)' },
          { key: 'col5', label: 'Enrolled / Capacity', placeholder: 'e.g. 64 / 80 Students' },
        ],
        seed: [
          { id: 'bat-1', col1: 'SSC CGL Target Batch 2026', col2: 'SSC CGL Tier I + II', col3: 'Prof. Arvind Mishra', col4: 'Mon–Sat · 7:30 AM (Hybrid)', col5: '64 / 80 Students', status: 'Running', createdAt: '2026-12-01' },
          { id: 'bat-2', col1: 'NEET Dropper Foundation', col2: 'NEET UG 2027', col3: 'Dr. Neha Kulkarni', col4: 'Mon–Sat · 4:00 PM (Offline)', col5: '48 / 60 Students', status: 'Admissions Open', createdAt: '2026-12-05' },
        ],
      },
      {
        id: 'admissions',
        label: 'Student Admissions',
        description: 'Register academy learners, assign batches, and track enrollment & fee plans.',
        icon: Users,
        statuses: ['Active', 'Trial', 'Fee Pending', 'Completed'],
        fields: [
          { key: 'col1', label: 'Student Name', placeholder: 'e.g. Ankit Sharma' },
          { key: 'col2', label: 'Course / Batch', placeholder: 'e.g. SSC CGL Target Batch 2026' },
          { key: 'col3', label: 'Mobile / Email', placeholder: 'e.g. 98260-11223' },
          { key: 'col4', label: 'Fee Plan', placeholder: 'e.g. ₹14,500 (2 Installments)' },
          { key: 'col5', label: 'Roll / Reg No.', placeholder: 'e.g. ACA-2026-0412' },
        ],
        seed: [
          { id: 'adm-1', col1: 'Ankit Sharma', col2: 'SSC CGL Target Batch 2026', col3: '98260-11223', col4: '₹14,500 (Full Paid)', col5: 'ACA-2026-0412', status: 'Active', createdAt: '2026-12-02' },
          { id: 'adm-2', col1: 'Pooja Rathore', col2: 'NEET Dropper Foundation', col3: '97540-88321', col4: '₹28,000 (1st Inst. Due)', col5: 'ACA-2026-0419', status: 'Fee Pending', createdAt: '2026-12-08' },
        ],
      },
      {
        id: 'tests',
        label: 'Test Series & Mock CBT',
        description: 'Schedule weekly mock tests, full-length CBT series, and publish batch rank lists.',
        icon: ClipboardCheck,
        statuses: ['Live', 'Scheduled', 'Evaluated', 'Draft'],
        fields: [
          { key: 'col1', label: 'Test Title', placeholder: 'e.g. All-India Mock Test #08' },
          { key: 'col2', label: 'Batch / Course', placeholder: 'e.g. SSC CGL Target Batch' },
          { key: 'col3', label: 'Exam Date & Time', placeholder: 'e.g. 14 Dec 2026 · 10:00 AM' },
          { key: 'col4', label: 'Questions / Marks', placeholder: 'e.g. 100 Qs · 200 Marks' },
          { key: 'col5', label: 'Mode', placeholder: 'e.g. Online CBT + OMR' },
        ],
        seed: [
          { id: 'tst-1', col1: 'All-India Mock Test #08', col2: 'SSC CGL Target Batch', col3: '14 Dec 2026 · 10:00 AM', col4: '100 Qs · 200 Marks', col5: 'Online CBT', status: 'Scheduled', createdAt: '2026-12-09' },
          { id: 'tst-2', col1: 'Biology Unit Test — Genetics', col2: 'NEET Dropper Foundation', col3: '08 Dec 2026 · 4:00 PM', col4: '90 Qs · 360 Marks', col5: 'Offline OMR', status: 'Evaluated', createdAt: '2026-12-08' },
        ],
      },
      {
        id: 'lms',
        label: 'Study Material & LMS',
        description: 'Publish PDF notes, recorded lectures, DPP sheets, and chapter assignments.',
        icon: BookOpen,
        statuses: ['Published', 'Draft', 'Archived'],
        fields: [
          { key: 'col1', label: 'Resource Title', placeholder: 'e.g. Quantitative Aptitude — Trigonometry DPP' },
          { key: 'col2', label: 'Subject / Batch', placeholder: 'e.g. Maths · SSC CGL' },
          { key: 'col3', label: 'Format', placeholder: 'e.g. PDF Notes + Video Solution' },
          { key: 'col4', label: 'Faculty Author', placeholder: 'e.g. Prof. Arvind Mishra' },
          { key: 'col5', label: 'Access', placeholder: 'e.g. Enrolled Batch Only' },
        ],
        seed: [
          { id: 'lms-1', col1: 'Trigonometry Complete DPP + Formulas', col2: 'Maths · SSC CGL', col3: 'PDF (42 Pages)', col4: 'Prof. Arvind Mishra', col5: 'Enrolled Batch', status: 'Published', createdAt: '2026-12-06' },
        ],
      },
      {
        id: 'faculty',
        label: 'Faculty & Mentors',
        description: 'Manage subject experts, visiting mentors, and batch allocation.',
        icon: UserCheck,
        statuses: ['Active', 'Visiting', 'On Leave'],
        fields: [
          { key: 'col1', label: 'Faculty Name', placeholder: 'e.g. Prof. Arvind Mishra' },
          { key: 'col2', label: 'Subject', placeholder: 'e.g. Quantitative Aptitude' },
          { key: 'col3', label: 'Experience', placeholder: 'e.g. 9 Years · Ex-Faculty' },
          { key: 'col4', label: 'Assigned Batches', placeholder: 'e.g. 3 Batches' },
          { key: 'col5', label: 'Contact', placeholder: 'e.g. arvind@academy.in' },
        ],
        seed: [
          { id: 'fac-1', col1: 'Prof. Arvind Mishra', col2: 'Quantitative Aptitude', col3: '9 Years Experience', col4: 'SSC CGL, Banking PO', col5: 'arvind@academy.in', status: 'Active', createdAt: '2026-11-20' },
        ],
      },
      {
        id: 'fees',
        label: 'Fees & Installments',
        description: 'Track student fee receipts, upcoming installments, and overdue reminders.',
        icon: CreditCard,
        statuses: ['Paid', 'Due', 'Overdue', 'Waived'],
        fields: [
          { key: 'col1', label: 'Student Name', placeholder: 'e.g. Pooja Rathore' },
          { key: 'col2', label: 'Batch', placeholder: 'e.g. NEET Dropper Foundation' },
          { key: 'col3', label: 'Amount (₹)', placeholder: 'e.g. ₹14,000' },
          { key: 'col4', label: 'Due / Paid Date', placeholder: 'e.g. 15 Dec 2026' },
          { key: 'col5', label: 'Mode / Receipt', placeholder: 'e.g. UPI · RCPT-892' },
        ],
        seed: [
          { id: 'fee-1', col1: 'Ankit Sharma', col2: 'SSC CGL Target Batch', col3: '₹14,500', col4: '02 Dec 2026', col5: 'UPI · RCPT-881', status: 'Paid', createdAt: '2026-12-02' },
          { id: 'fee-2', col1: 'Pooja Rathore', col2: 'NEET Dropper Foundation', col3: '₹14,000', col4: '15 Dec 2026', col5: 'Installment #1', status: 'Due', createdAt: '2026-12-08' },
        ],
      },
    ],
  },

  'ET-001': {
    code: 'ET-001',
    portalTitle: 'School ERP Portal',
    eyebrow: 'ELTNOY School ERP Suite',
    subtitle: 'Manage classes & sections, student admissions, school fees, homework & LMS, transport routes, and parent circulars in one place.',
    heroGradient: 'from-blue-700 via-indigo-700 to-blue-900',
    accentPillClass: 'bg-blue-50 text-blue-700 border-blue-200',
    primaryButtonClass: 'bg-blue-600 hover:bg-blue-700 text-white',
    icon: Building2,
    tabs: [
      {
        id: 'classes',
        label: 'Classes & Sections',
        description: 'Organize class sections, class teachers, student strength, and room numbers.',
        icon: Layers,
        statuses: ['Active', 'Exam Week', 'Holiday'],
        fields: [
          { key: 'col1', label: 'Class & Section', placeholder: 'e.g. Class 10 — Section A' },
          { key: 'col2', label: 'Class Teacher', placeholder: 'e.g. Mrs. Shalini Tiwari' },
          { key: 'col3', label: 'Strength', placeholder: 'e.g. 42 Students' },
          { key: 'col4', label: 'Room No.', placeholder: 'e.g. Block B · Room 204' },
          { key: 'col5', label: 'Medium / Stream', placeholder: 'e.g. English Medium · CBSE' },
        ],
        seed: [
          { id: 'cls-1', col1: 'Class 10 — Section A', col2: 'Mrs. Shalini Tiwari', col3: '42 Students', col4: 'Block B · Room 204', col5: 'English Medium', status: 'Active', createdAt: '2026-12-01' },
          { id: 'cls-2', col1: 'Class 12 — Science', col2: 'Mr. Rakesh Dubey', col3: '38 Students', col4: 'Block A · Room 301', col5: 'PCM / PCB', status: 'Exam Week', createdAt: '2026-12-01' },
        ],
      },
      {
        id: 'admissions',
        label: 'Student Admissions',
        description: 'Process new session admissions, TC verification, and guardian contact records.',
        icon: Users,
        statuses: ['Enrolled', 'Pending Docs', 'Waitlisted'],
        fields: [
          { key: 'col1', label: 'Student Name', placeholder: 'e.g. Aarav Gupta' },
          { key: 'col2', label: 'Class Applied', placeholder: 'e.g. Class 6 — Section B' },
          { key: 'col3', label: 'Guardian & Mobile', placeholder: 'e.g. Suresh Gupta · 98260-44551' },
          { key: 'col4', label: 'Admission No.', placeholder: 'e.g. SCH-2026-1089' },
          { key: 'col5', label: 'Academic Session', placeholder: 'e.g. 2026–27' },
        ],
        seed: [
          { id: 'sadm-1', col1: 'Aarav Gupta', col2: 'Class 6 — Section B', col3: 'Suresh Gupta · 98260-44551', col4: 'SCH-2026-1089', col5: '2026–27', status: 'Enrolled', createdAt: '2026-12-03' },
        ],
      },
      {
        id: 'fees',
        label: 'Fee Management',
        description: 'Track quarterly tuition fees, transport charges, and receipt status.',
        icon: CreditCard,
        statuses: ['Paid', 'Partial', 'Due'],
        fields: [
          { key: 'col1', label: 'Student Name', placeholder: 'e.g. Aarav Gupta' },
          { key: 'col2', label: 'Class', placeholder: 'e.g. Class 6-B' },
          { key: 'col3', label: 'Fee Term', placeholder: 'e.g. Quarter 3 (Oct–Dec)' },
          { key: 'col4', label: 'Amount (₹)', placeholder: 'e.g. ₹8,500' },
          { key: 'col5', label: 'Mode / Receipt', placeholder: 'e.g. UPI · FEE-2026-552' },
        ],
        seed: [
          { id: 'sfee-1', col1: 'Aarav Gupta', col2: 'Class 6-B', col3: 'Quarter 3 (Oct–Dec)', col4: '₹8,500', col5: 'UPI · FEE-2026-552', status: 'Paid', createdAt: '2026-12-04' },
        ],
      },
      {
        id: 'homework',
        label: 'Homework & LMS',
        description: 'Assign daily homework, worksheets, and digital revision notes by class.',
        icon: BookOpen,
        statuses: ['Published', 'Graded', 'Draft'],
        fields: [
          { key: 'col1', label: 'Subject & Topic', placeholder: 'e.g. Science — Electricity Ch. 12' },
          { key: 'col2', label: 'Class / Section', placeholder: 'e.g. Class 10-A' },
          { key: 'col3', label: 'Teacher', placeholder: 'e.g. Mrs. Shalini Tiwari' },
          { key: 'col4', label: 'Submission Due', placeholder: 'e.g. 12 Dec 2026' },
          { key: 'col5', label: 'Type', placeholder: 'e.g. Worksheet + Lab Notes' },
        ],
        seed: [
          { id: 'hw-1', col1: 'Science — Electricity Ch. 12', col2: 'Class 10-A', col3: 'Mrs. Shalini Tiwari', col4: '12 Dec 2026', col5: 'Worksheet PDF', status: 'Published', createdAt: '2026-12-10' },
        ],
      },
      {
        id: 'transport',
        label: 'Transport & Hostel',
        description: 'Manage school bus routes, vehicle numbers, drivers, and hostel blocks.',
        icon: Bus,
        statuses: ['Active', 'Delayed', 'Maintenance'],
        fields: [
          { key: 'col1', label: 'Route / Hostel', placeholder: 'e.g. Route 04 — Palasia to Campus' },
          { key: 'col2', label: 'Vehicle / Warden', placeholder: 'e.g. Bus MP09-FA-3310' },
          { key: 'col3', label: 'Driver / Contact', placeholder: 'e.g. Ramesh · 98270-22114' },
          { key: 'col4', label: 'Students', placeholder: 'e.g. 34 / 40 Seats' },
          { key: 'col5', label: 'Timings', placeholder: 'e.g. 7:15 AM / 2:30 PM' },
        ],
        seed: [
          { id: 'trn-1', col1: 'Route 04 — Palasia to Campus', col2: 'Bus MP09-FA-3310', col3: 'Ramesh · 98270-22114', col4: '34 / 40 Seats', col5: '7:15 AM / 2:30 PM', status: 'Active', createdAt: '2026-12-01' },
        ],
      },
      {
        id: 'notices',
        label: 'Notices & Circulars',
        description: 'Issue official parent circulars, PTM dates, and winter exam schedules.',
        icon: Bell,
        statuses: ['Published', 'Draft', 'Archived'],
        fields: [
          { key: 'col1', label: 'Circular Title', placeholder: 'e.g. Half-Yearly PTM Schedule' },
          { key: 'col2', label: 'Audience', placeholder: 'e.g. All Parents & Students' },
          { key: 'col3', label: 'Issue Date', placeholder: 'e.g. 10 Dec 2026' },
          { key: 'col4', label: 'Ref No.', placeholder: 'e.g. CIR/2026/089' },
          { key: 'col5', label: 'Priority', placeholder: 'e.g. Important' },
        ],
        seed: [
          { id: 'not-1', col1: 'Half-Yearly PTM & Report Card Distribution', col2: 'All Parents', col3: '10 Dec 2026', col4: 'CIR/2026/089', col5: 'Important', status: 'Published', createdAt: '2026-12-10' },
        ],
      },
    ],
  },

  'ET-004': {
    code: 'ET-004',
    portalTitle: 'College & University Portal',
    eyebrow: 'ELTNOY Higher Education Suite',
    subtitle: 'Manage academic departments, degree programs, semester admissions, faculty directory, campus placements, and digital library resources.',
    heroGradient: 'from-violet-700 via-purple-700 to-indigo-900',
    accentPillClass: 'bg-violet-50 text-violet-700 border-violet-200',
    primaryButtonClass: 'bg-violet-600 hover:bg-violet-700 text-white',
    icon: Landmark,
    tabs: [
      {
        id: 'departments',
        label: 'Departments & Programs',
        description: 'Manage UG/PG degree programs, HODs, sanctioned intake, and semester status.',
        icon: Layers,
        statuses: ['Active', 'Accreditation', 'Admissions Open'],
        fields: [
          { key: 'col1', label: 'Department / Program', placeholder: 'e.g. B.Tech Computer Science' },
          { key: 'col2', label: 'Head of Department', placeholder: 'e.g. Dr. S.K. Deshmukh' },
          { key: 'col3', label: 'Intake Capacity', placeholder: 'e.g. 120 Seats' },
          { key: 'col4', label: 'Duration / Semesters', placeholder: 'e.g. 4 Years · 8 Semesters' },
          { key: 'col5', label: 'Affiliation / Code', placeholder: 'e.g. AICTE · CS-101' },
        ],
        seed: [
          { id: 'dep-1', col1: 'B.Tech Computer Science', col2: 'Dr. S.K. Deshmukh', col3: '120 Seats', col4: '4 Years · 8 Sems', col5: 'AICTE · CS-101', status: 'Active', createdAt: '2026-12-01' },
          { id: 'dep-2', col1: 'MBA Finance & Marketing', col2: 'Prof. Nandini Rao', col3: '60 Seats', col4: '2 Years · 4 Sems', col5: 'UGC · MBA-204', status: 'Admissions Open', createdAt: '2026-12-01' },
        ],
      },
      {
        id: 'admissions',
        label: 'Semester Admissions',
        description: 'Track student enrollments, enrollment numbers, and counseling allotment status.',
        icon: Users,
        statuses: ['Confirmed', 'Provisional', 'Docs Pending'],
        fields: [
          { key: 'col1', label: 'Student Name', placeholder: 'e.g. Rohan Malhotra' },
          { key: 'col2', label: 'Program / Branch', placeholder: 'e.g. B.Tech CSE' },
          { key: 'col3', label: 'Enrollment No.', placeholder: 'e.g. COL-2026-CS045' },
          { key: 'col4', label: 'Semester', placeholder: 'e.g. Semester 1' },
          { key: 'col5', label: 'Quota / Category', placeholder: 'e.g. Merit / General' },
        ],
        seed: [
          { id: 'cadm-1', col1: 'Rohan Malhotra', col2: 'B.Tech CSE', col3: 'COL-2026-CS045', col4: 'Semester 1', col5: 'Merit Quota', status: 'Confirmed', createdAt: '2026-12-03' },
        ],
      },
      {
        id: 'faculty',
        label: 'Faculty Directory',
        description: 'Maintain professors, assistant professors, specializations, and department rosters.',
        icon: UserCheck,
        statuses: ['Active', 'Research Leave', 'Visiting'],
        fields: [
          { key: 'col1', label: 'Faculty Name', placeholder: 'e.g. Dr. S.K. Deshmukh' },
          { key: 'col2', label: 'Department', placeholder: 'e.g. Computer Science' },
          { key: 'col3', label: 'Designation', placeholder: 'e.g. Professor & HOD' },
          { key: 'col4', label: 'Specialization', placeholder: 'e.g. AI & Distributed Systems' },
          { key: 'col5', label: 'Email', placeholder: 'e.g. hod.cs@college.edu.in' },
        ],
        seed: [
          { id: 'cfac-1', col1: 'Dr. S.K. Deshmukh', col2: 'Computer Science', col3: 'Professor & HOD', col4: 'AI & Distributed Systems', col5: 'hod.cs@college.edu.in', status: 'Active', createdAt: '2026-11-15' },
        ],
      },
      {
        id: 'placements',
        label: 'Placements & Internships',
        description: 'Coordinate campus recruitment drives, eligibility, packages, and student offers.',
        icon: Briefcase,
        statuses: ['Upcoming', 'Ongoing', 'Completed'],
        fields: [
          { key: 'col1', label: 'Company / Recruiter', placeholder: 'e.g. TCS Digital / Infosys' },
          { key: 'col2', label: 'Role & CTC', placeholder: 'e.g. Software Engineer · ₹7.5 LPA' },
          { key: 'col3', label: 'Eligible Branches', placeholder: 'e.g. CSE, IT, ECE' },
          { key: 'col4', label: 'Drive Date', placeholder: 'e.g. 18 Dec 2026' },
          { key: 'col5', label: 'Shortlisted / Offers', placeholder: 'e.g. 42 Shortlisted' },
        ],
        seed: [
          { id: 'plc-1', col1: 'TCS Digital Campus Drive', col2: 'Systems Engineer · ₹7.2 LPA', col3: 'CSE, IT, ECE', col4: '18 Dec 2026', col5: '42 Shortlisted', status: 'Upcoming', createdAt: '2026-12-09' },
        ],
      },
      {
        id: 'library',
        label: 'Library & Digital LMS',
        description: 'Catalog e-journals, reference books, department syllabi, and digital repositories.',
        icon: BookOpen,
        statuses: ['Available', 'Issued', 'Digital Access'],
        fields: [
          { key: 'col1', label: 'Title / Journal', placeholder: 'e.g. IEEE Xplore Digital Access' },
          { key: 'col2', label: 'Department', placeholder: 'e.g. Engineering & CS' },
          { key: 'col3', label: 'Author / Publisher', placeholder: 'e.g. IEEE' },
          { key: 'col4', label: 'Copies / License', placeholder: 'e.g. Campus-wide License' },
          { key: 'col5', label: 'Shelf / Access', placeholder: 'e.g. Portal + Reading Hall' },
        ],
        seed: [
          { id: 'lib-1', col1: 'IEEE Xplore Research Portal', col2: 'Engineering & CS', col3: 'IEEE', col4: 'Campus-wide License', col5: 'Digital Portal', status: 'Digital Access', createdAt: '2026-12-01' },
        ],
      },
    ],
  },

  'ET-006': {
    code: 'ET-006',
    portalTitle: 'Industry & Enterprise Portal',
    eyebrow: 'ELTNOY Industry Operations Suite',
    subtitle: 'Manage product catalog, B2B client orders, workforce & shifts, and ISO/GST quality compliance records.',
    heroGradient: 'from-amber-700 via-orange-700 to-amber-900',
    accentPillClass: 'bg-amber-50 text-amber-800 border-amber-200',
    primaryButtonClass: 'bg-amber-600 hover:bg-amber-700 text-white',
    icon: Factory,
    tabs: [
      {
        id: 'products',
        label: 'Products & Inventory',
        description: 'Maintain industrial SKUs, unit pricing, production capacity, and stock alerts.',
        icon: Package,
        statuses: ['Active', 'Low Stock', 'Discontinued'],
        fields: [
          { key: 'col1', label: 'Product / SKU', placeholder: 'e.g. Precision Steel Valve — SV-400' },
          { key: 'col2', label: 'Category', placeholder: 'e.g. Industrial Hydraulics' },
          { key: 'col3', label: 'Unit Price (₹)', placeholder: 'e.g. ₹1,850 / unit' },
          { key: 'col4', label: 'Stock / Capacity', placeholder: 'e.g. 420 Units in Stock' },
          { key: 'col5', label: 'Specification', placeholder: 'e.g. ISO 9001 · SS-316' },
        ],
        seed: [
          { id: 'prd-1', col1: 'Precision Steel Valve — SV-400', col2: 'Industrial Hydraulics', col3: '₹1,850 / unit', col4: '420 Units', col5: 'ISO 9001 · SS-316', status: 'Active', createdAt: '2026-12-01' },
        ],
      },
      {
        id: 'orders',
        label: 'Clients & B2B Orders',
        description: 'Track purchase orders, production milestones, dispatch dates, and order values.',
        icon: Truck,
        statuses: ['Confirmed', 'In Production', 'Dispatched', 'Delivered'],
        fields: [
          { key: 'col1', label: 'Client / Company', placeholder: 'e.g. Bharat Heavy Components Ltd' },
          { key: 'col2', label: 'PO / Order No.', placeholder: 'e.g. PO-2026-7721' },
          { key: 'col3', label: 'Item & Qty', placeholder: 'e.g. SV-400 × 200 Units' },
          { key: 'col4', label: 'Order Value (₹)', placeholder: 'e.g. ₹3,70,000' },
          { key: 'col5', label: 'Delivery Date', placeholder: 'e.g. 20 Dec 2026' },
        ],
        seed: [
          { id: 'ord-1', col1: 'Bharat Heavy Components Ltd', col2: 'PO-2026-7721', col3: 'SV-400 × 200 Units', col4: '₹3,70,000', col5: '20 Dec 2026', status: 'In Production', createdAt: '2026-12-08' },
        ],
      },
      {
        id: 'hr',
        label: 'HR & Workforce',
        description: 'Track plant engineers, shift rosters, department heads, and attendance.',
        icon: Users,
        statuses: ['Active', 'On Leave', 'Training'],
        fields: [
          { key: 'col1', label: 'Employee Name', placeholder: 'e.g. Sanjay Kulkarni' },
          { key: 'col2', label: 'Department / Plant', placeholder: 'e.g. Plant Unit 2 — QA' },
          { key: 'col3', label: 'Role / Shift', placeholder: 'e.g. Senior QA Engineer · Day' },
          { key: 'col4', label: 'Emp ID', placeholder: 'e.g. EMP-IND-109' },
          { key: 'col5', label: 'Contact', placeholder: 'e.g. sanjay@industry.in' },
        ],
        seed: [
          { id: 'hr-1', col1: 'Sanjay Kulkarni', col2: 'Plant Unit 2 — QA', col3: 'Senior QA Engineer · Day', col4: 'EMP-IND-109', col5: 'sanjay@industry.in', status: 'Active', createdAt: '2026-11-12' },
        ],
      },
      {
        id: 'quality',
        label: 'Compliance & QA',
        description: 'Monitor ISO certifications, factory safety audits, and GST/pollution renewals.',
        icon: ShieldCheck,
        statuses: ['Compliant', 'Renewal Due', 'Audit Scheduled'],
        fields: [
          { key: 'col1', label: 'Certificate / Audit', placeholder: 'e.g. ISO 9001:2015 Quality Mgmt' },
          { key: 'col2', label: 'Certifying Body', placeholder: 'e.g. TUV India' },
          { key: 'col3', label: 'Valid Upto', placeholder: 'e.g. 31 Mar 2027' },
          { key: 'col4', label: 'Owner', placeholder: 'e.g. QA Head' },
          { key: 'col5', label: 'Certificate No.', placeholder: 'e.g. ISO-IN-88291' },
        ],
        seed: [
          { id: 'qa-1', col1: 'ISO 9001:2015 Quality Management', col2: 'TUV India', col3: '31 Mar 2027', col4: 'QA Head', col5: 'ISO-IN-88291', status: 'Compliant', createdAt: '2026-12-01' },
        ],
      },
    ],
  },

  'ET-007': {
    code: 'ET-007',
    portalTitle: 'Government Department Portal',
    eyebrow: 'ELTNOY Government Sector Suite',
    subtitle: 'Manage public welfare schemes, department tenders, official circulars/GOs, and citizen grievance redressal.',
    heroGradient: 'from-teal-700 via-emerald-700 to-cyan-900',
    accentPillClass: 'bg-teal-50 text-teal-800 border-teal-200',
    primaryButtonClass: 'bg-teal-600 hover:bg-teal-700 text-white',
    icon: Landmark,
    tabs: [
      {
        id: 'schemes',
        label: 'Public Schemes',
        description: 'Publish and track welfare schemes, nodal officers, beneficiaries, and outlays.',
        icon: Award,
        statuses: ['Active', 'Under Review', 'Closed'],
        fields: [
          { key: 'col1', label: 'Scheme Name', placeholder: 'e.g. Digital Skill & Youth Grant 2026' },
          { key: 'col2', label: 'Wing / Division', placeholder: 'e.g. Skill Development Directorate' },
          { key: 'col3', label: 'Target Beneficiaries', placeholder: 'e.g. Youth (18–35 Years)' },
          { key: 'col4', label: 'Nodal Officer', placeholder: 'e.g. Shri R.P. Tiwari (IAS)' },
          { key: 'col5', label: 'Budget / Benefit', placeholder: 'e.g. ₹25,000 Direct Benefit' },
        ],
        seed: [
          { id: 'sch-1', col1: 'Digital Skill & Youth Grant 2026', col2: 'Skill Development Wing', col3: 'Youth (18–35 Yrs)', col4: 'Shri R.P. Tiwari', col5: '₹25,000 DBT', status: 'Active', createdAt: '2026-12-01' },
        ],
      },
      {
        id: 'tenders',
        label: 'Tenders & Procurement',
        description: 'Manage e-tender notices, NIT numbers, estimated values, and bid closing dates.',
        icon: FileText,
        statuses: ['Open', 'Technical Eval', 'Awarded', 'Cancelled'],
        fields: [
          { key: 'col1', label: 'Tender Title', placeholder: 'e.g. Smart Classroom Hardware Supply' },
          { key: 'col2', label: 'NIT / Ref No.', placeholder: 'e.g. NIT/GOV/2026/412' },
          { key: 'col3', label: 'Est. Value (₹)', placeholder: 'e.g. ₹48,00,000' },
          { key: 'col4', label: 'Bid Closing Date', placeholder: 'e.g. 28 Dec 2026 · 5 PM' },
          { key: 'col5', label: 'Division', placeholder: 'e.g. Procurement Cell' },
        ],
        seed: [
          { id: 'tnd-1', col1: 'Smart Classroom Hardware Supply', col2: 'NIT/GOV/2026/412', col3: '₹48,00,000', col4: '28 Dec 2026 · 5 PM', col5: 'Procurement Cell', status: 'Open', createdAt: '2026-12-05' },
        ],
      },
      {
        id: 'circulars',
        label: 'Circulars & Orders',
        description: 'Issue official government orders (GOs), notifications, and gazette directives.',
        icon: Bell,
        statuses: ['Published', 'Draft', 'Superseded'],
        fields: [
          { key: 'col1', label: 'Order / Circular Title', placeholder: 'e.g. Annual Departmental Review Guidelines' },
          { key: 'col2', label: 'Order No.', placeholder: 'e.g. GO/2026/1184' },
          { key: 'col3', label: 'Issue Date', placeholder: 'e.g. 10 Dec 2026' },
          { key: 'col4', label: 'Issuing Authority', placeholder: 'e.g. Office of the Commissioner' },
          { key: 'col5', label: 'Category', placeholder: 'e.g. Administrative' },
        ],
        seed: [
          { id: 'cir-1', col1: 'Annual Departmental Review Guidelines', col2: 'GO/2026/1184', col3: '10 Dec 2026', col4: 'Commissioner Office', col5: 'Administrative', status: 'Published', createdAt: '2026-12-10' },
        ],
      },
      {
        id: 'citizen',
        label: 'Citizen Grievances',
        description: 'Track public service requests, grievance tokens, and officer resolution SLAs.',
        icon: ClipboardList,
        statuses: ['Open', 'In Progress', 'Resolved'],
        fields: [
          { key: 'col1', label: 'Token / Grievance ID', placeholder: 'e.g. GRV-2026-9041' },
          { key: 'col2', label: 'Applicant Name', placeholder: 'e.g. Rameshwar Prasad' },
          { key: 'col3', label: 'Service / Subject', placeholder: 'e.g. Scholarship Verification' },
          { key: 'col4', label: 'Assigned Officer', placeholder: 'e.g. Block Nodal Officer' },
          { key: 'col5', label: 'SLA Target', placeholder: 'e.g. 7 Working Days' },
        ],
        seed: [
          { id: 'grv-1', col1: 'GRV-2026-9041', col2: 'Rameshwar Prasad', col3: 'Scholarship Verification', col4: 'Block Nodal Officer', col5: '7 Working Days', status: 'In Progress', createdAt: '2026-12-09' },
        ],
      },
    ],
  },

  'ET-008': {
    code: 'ET-008',
    portalTitle: 'PSU Operations Portal',
    eyebrow: 'ELTNOY Public Sector Undertaking Suite',
    subtitle: 'Manage infrastructure projects, e-procurement tenders, PSU recruitment drives, and ministry/vigilance compliance.',
    heroGradient: 'from-slate-800 via-blue-900 to-slate-950',
    accentPillClass: 'bg-slate-100 text-slate-800 border-slate-300',
    primaryButtonClass: 'bg-slate-800 hover:bg-slate-900 text-white',
    icon: ShieldCheck,
    tabs: [
      {
        id: 'projects',
        label: 'Projects & Operations',
        description: 'Monitor ongoing PSU infrastructure projects, plant units, outlays, and milestones.',
        icon: Activity,
        statuses: ['Ongoing', 'Milestone Hit', 'Completed', 'Delayed'],
        fields: [
          { key: 'col1', label: 'Project Name', placeholder: 'e.g. 220kV Substation Expansion' },
          { key: 'col2', label: 'Location / Unit', placeholder: 'e.g. Western Grid — Indore' },
          { key: 'col3', label: 'Project Head', placeholder: 'e.g. GM A.K. Saxena' },
          { key: 'col4', label: 'Approved Outlay', placeholder: 'e.g. ₹42.5 Crore' },
          { key: 'col5', label: 'Target Completion', placeholder: 'e.g. Q4 2027' },
        ],
        seed: [
          { id: 'prj-1', col1: '220kV Substation Expansion', col2: 'Western Grid — Indore', col3: 'GM A.K. Saxena', col4: '₹42.5 Crore', col5: 'Q4 2027', status: 'Ongoing', createdAt: '2026-12-01' },
        ],
      },
      {
        id: 'tenders',
        label: 'Tenders & E-Procurement',
        description: 'Publish PSU procurement tenders, EMD details, and vendor evaluation status.',
        icon: FileText,
        statuses: ['Live', 'Under Eval', 'Awarded', 'Closed'],
        fields: [
          { key: 'col1', label: 'Tender Reference', placeholder: 'e.g. PSU/TND/2026/089' },
          { key: 'col2', label: 'Work Description', placeholder: 'e.g. Annual Transformer Maintenance' },
          { key: 'col3', label: 'Est. Value / EMD', placeholder: 'e.g. ₹1.2 Cr · EMD ₹2.4L' },
          { key: 'col4', label: 'Closing Date', placeholder: 'e.g. 30 Dec 2026' },
          { key: 'col5', label: 'Division', placeholder: 'e.g. Materials Management' },
        ],
        seed: [
          { id: 'ptnd-1', col1: 'PSU/TND/2026/089', col2: 'Annual Transformer Maintenance', col3: '₹1.2 Cr · EMD ₹2.4L', col4: '30 Dec 2026', col5: 'Materials Mgmt', status: 'Live', createdAt: '2026-12-06' },
        ],
      },
      {
        id: 'recruitment',
        label: 'Recruitment Drives',
        description: 'Track Management Trainee, GATE, and technical apprentice recruitment notifications.',
        icon: Briefcase,
        statuses: ['Open', 'Shortlisting', 'Closed'],
        fields: [
          { key: 'col1', label: 'Post / Drive Title', placeholder: 'e.g. Management Trainee (Electrical)' },
          { key: 'col2', label: 'Advt No.', placeholder: 'e.g. HR/RECT/2026/04' },
          { key: 'col3', label: 'Vacancies', placeholder: 'e.g. 35 Posts' },
          { key: 'col4', label: 'Last Date', placeholder: 'e.g. 15 Jan 2027' },
          { key: 'col5', label: 'Selection Mode', placeholder: 'e.g. CBT + Personal Interview' },
        ],
        seed: [
          { id: 'rec-1', col1: 'Management Trainee (Electrical)', col2: 'HR/RECT/2026/04', col3: '35 Posts', col4: '15 Jan 2027', col5: 'CBT + Interview', status: 'Open', createdAt: '2026-12-08' },
        ],
      },
      {
        id: 'compliance',
        label: 'Compliance & Vigilance',
        description: 'Maintain RTI disclosures, CAG audit responses, CSR filings, and ministry returns.',
        icon: FileCheck2,
        statuses: ['Submitted', 'Pending', 'Verified'],
        fields: [
          { key: 'col1', label: 'Filing / Audit Title', placeholder: 'e.g. Quarterly Vigilance & RTI Return' },
          { key: 'col2', label: 'Authority / Ministry', placeholder: 'e.g. CVC / Parent Ministry' },
          { key: 'col3', label: 'Period', placeholder: 'e.g. Q3 FY 2026–27' },
          { key: 'col4', label: 'Nodal Officer', placeholder: 'e.g. Chief Vigilance Officer' },
          { key: 'col5', label: 'Due Date', placeholder: 'e.g. 15 Jan 2027' },
        ],
        seed: [
          { id: 'cmp-1', col1: 'Quarterly Vigilance & RTI Return', col2: 'CVC / Parent Ministry', col3: 'Q3 FY 2026–27', col4: 'CVO Office', col5: '15 Jan 2027', status: 'Verified', createdAt: '2026-12-05' },
        ],
      },
    ],
  },
};

const ORG_MODULE_PREFIX: Partial<Record<Exclude<OrgTypeCode, 'ET-002'>, string>> = {
  'ET-006': 'ind',
  'ET-007': 'gov',
  'ET-008': 'psu',
};

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

interface ApiErpRecord {
  id: string;
  moduleId: string;
  suite: 'erp' | 'lms';
  orgTypeCode: string;
  col1: string;
  col2: string;
  col3: string;
  col4: string;
  col5: string;
  status: string;
  createdAt: string;
}

function toDbModuleId(orgCode: Exclude<OrgTypeCode, 'ET-002'>, tabId: string): string | null {
  const prefix = ORG_MODULE_PREFIX[orgCode];
  return prefix ? `${prefix}-${tabId}` : null;
}

function buildEmptyStore(config: CategoryPortalConfig): CategoryStore {
  const store: CategoryStore = {};
  for (const tab of config.tabs) {
    store[tab.id] = [];
  }
  return store;
}

function buildInitialStore(config: CategoryPortalConfig): CategoryStore {
  const store: CategoryStore = {};
  for (const tab of config.tabs) {
    store[tab.id] = tab.seed.map((item) => ({ ...item }));
  }
  return store;
}

function loadStore(storageKey: string, config: CategoryPortalConfig): CategoryStore {
  if (typeof window === 'undefined') return buildInitialStore(config);
  try {
    const raw = window.localStorage.getItem(storageKey);
    if (!raw) return buildInitialStore(config);
    const parsed = JSON.parse(raw) as CategoryStore;
    const merged: CategoryStore = {};
    for (const tab of config.tabs) {
      merged[tab.id] = Array.isArray(parsed?.[tab.id]) ? parsed[tab.id] : tab.seed.map((item) => ({ ...item }));
    }
    return merged;
  } catch {
    return buildInitialStore(config);
  }
}

function csvCell(value: string): string {
  const text = String(value ?? '');
  if (/[",\n\r]/.test(text)) return `"${text.replace(/"/g, '""')}"`;
  return text;
}

export interface OrganizationCategoryPortalProps {
  orgTypeCode: Exclude<OrgTypeCode, 'ET-002'>;
  instituteName: string;
  centerCode: string;
}

export const OrganizationCategoryPortal: React.FC<OrganizationCategoryPortalProps> = ({
  orgTypeCode,
  instituteName,
  centerCode,
}) => {
  const config = CATEGORY_PORTAL_CONFIGS[orgTypeCode] ?? CATEGORY_PORTAL_CONFIGS['ET-001'];
  const isBackendBacked = Boolean(ORG_MODULE_PREFIX[config.code]);
  const storageKey = `eltnoy_org_portal_${centerCode}_${config.code}`;
  const [activeTab, setActiveTab] = useState<string>('overview');
  const [store, setStore] = useState<CategoryStore>(() =>
    isBackendBacked ? buildEmptyStore(config) : loadStore(storageKey, config),
  );
  const [syncState, setSyncState] = useState<'loading' | 'live' | 'offline'>(
    isBackendBacked ? 'loading' : 'offline',
  );
  const [saving, setSaving] = useState(false);
  const [seedingTab, setSeedingTab] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [showAddForm, setShowAddForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draft, setDraft] = useState({ col1: '', col2: '', col3: '', col4: '', col5: '', status: '' });
  const [notice, setNotice] = useState<string | null>(null);

  const showFlash = useCallback((message: string, ms = 3500) => {
    setNotice(message);
    if (typeof window !== 'undefined') window.setTimeout(() => setNotice(null), ms);
  }, []);

  const persistStore = useCallback((next: CategoryStore) => {
    setStore(next);
    if (typeof window === 'undefined') return;
    try {
      window.localStorage.setItem(storageKey, JSON.stringify(next));
    } catch {
      // Ignore storage quota errors in restricted browsers.
    }
  }, [storageKey]);

  const fetchFromBackend = useCallback(async (showToast = false) => {
    const prefix = ORG_MODULE_PREFIX[config.code];
    if (!prefix) {
      setStore(loadStore(storageKey, config));
      setSyncState('offline');
      if (showToast) showFlash('Workspace data refreshed.', 2000);
      return;
    }
    setSyncState('loading');
    try {
      const data = await apiRequest<{ orgTypeCode: string; records: ApiErpRecord[] }>('/center/erp-lms/records');
      const grouped: CategoryStore = buildEmptyStore(config);
      const tabIdSet = new Set(config.tabs.map((t) => t.id));
      for (const rec of data.records ?? []) {
        if (!rec.moduleId.startsWith(`${prefix}-`)) continue;
        const tabId = rec.moduleId.slice(prefix.length + 1);
        if (!tabIdSet.has(tabId)) continue;
        grouped[tabId].push({
          id: rec.id,
          col1: rec.col1,
          col2: rec.col2,
          col3: rec.col3,
          col4: rec.col4,
          col5: rec.col5,
          status: rec.status,
          createdAt: rec.createdAt,
        });
      }
      persistStore(grouped);
      setSyncState('live');
      if (showToast) showFlash('Synced live records from PostgreSQL.', 2200);
    } catch {
      setStore(loadStore(storageKey, config));
      setSyncState('offline');
      if (showToast) showFlash('Backend unreachable — using local browser cache.', 2800);
    }
  }, [config, persistStore, showFlash, storageKey]);

  useEffect(() => {
    setActiveTab('overview');
    setShowAddForm(false);
    setEditingId(null);
    setSearchQuery('');
    setStatusFilter('all');
    void fetchFromBackend(false);
  }, [fetchFromBackend]);

  const currentTabDef = useMemo(
    () => config.tabs.find((t) => t.id === activeTab) ?? null,
    [config.tabs, activeTab],
  );

  const totalRecords = useMemo(
    () => config.tabs.reduce((sum, tab) => sum + (store[tab.id]?.length ?? 0), 0),
    [config.tabs, store],
  );

  const filteredRecords = useMemo(() => {
    if (!currentTabDef) return [];
    const list = store[currentTabDef.id] ?? [];
    const q = searchQuery.trim().toLowerCase();
    return list.filter((item) => {
      if (statusFilter !== 'all' && item.status !== statusFilter) return false;
      if (!q) return true;
      return [item.col1, item.col2, item.col3, item.col4, item.col5, item.status].some((v) => v.toLowerCase().includes(q));
    });
  }, [currentTabDef, store, searchQuery, statusFilter]);

  const openAddFormForTab = (tab: PortalTabDef) => {
    setEditingId(null);
    setDraft({ col1: '', col2: '', col3: '', col4: '', col5: '', status: tab.statuses[0] ?? 'Active' });
    setShowAddForm(true);
  };

  const openEditForm = (row: PortalRecord) => {
    setEditingId(row.id);
    setDraft({
      col1: row.col1,
      col2: row.col2 === '—' ? '' : row.col2,
      col3: row.col3 === '—' ? '' : row.col3,
      col4: row.col4 === '—' ? '' : row.col4,
      col5: row.col5 === '—' ? '' : row.col5,
      status: row.status,
    });
    setShowAddForm(true);
  };

  const handleSaveRecord = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!currentTabDef || !draft.col1.trim() || saving) return;
    const cleaned = {
      col1: draft.col1.trim(),
      col2: draft.col2.trim() || '—',
      col3: draft.col3.trim() || '—',
      col4: draft.col4.trim() || '—',
      col5: draft.col5.trim() || '—',
      status: draft.status || currentTabDef.statuses[0] || 'Active',
    };
    const dbModuleId = toDbModuleId(config.code, currentTabDef.id);

    if (dbModuleId && syncState !== 'offline') {
      setSaving(true);
      try {
        if (editingId && UUID_RE.test(editingId)) {
          const res = await apiRequest<{ record: ApiErpRecord }>(`/center/erp-lms/records/${editingId}`, {
            method: 'PATCH',
            body: JSON.stringify(cleaned),
          });
          const updated = res.record;
          const next = {
            ...store,
            [currentTabDef.id]: (store[currentTabDef.id] ?? []).map((row) =>
              row.id === editingId
                ? {
                    id: updated.id,
                    col1: updated.col1,
                    col2: updated.col2,
                    col3: updated.col3,
                    col4: updated.col4,
                    col5: updated.col5,
                    status: updated.status,
                    createdAt: updated.createdAt,
                  }
                : row,
            ),
          };
          persistStore(next);
          setSyncState('live');
          setShowAddForm(false);
          setEditingId(null);
          setDraft({ col1: '', col2: '', col3: '', col4: '', col5: '', status: currentTabDef.statuses[0] ?? 'Active' });
          showFlash(`Updated "${cleaned.col1}" in PostgreSQL.`);
          return;
        }

        const res = await apiRequest<{ record: ApiErpRecord }>('/center/erp-lms/records', {
          method: 'POST',
          body: JSON.stringify({ moduleId: dbModuleId, ...cleaned }),
        });
        const created = res.record;
        const newItem: PortalRecord = {
          id: created.id,
          col1: created.col1,
          col2: created.col2,
          col3: created.col3,
          col4: created.col4,
          col5: created.col5,
          status: created.status,
          createdAt: created.createdAt,
        };
        const existingList = store[currentTabDef.id] ?? [];
        const nextList = editingId
          ? [newItem, ...existingList.filter((r) => r.id !== editingId)]
          : [newItem, ...existingList];
        persistStore({ ...store, [currentTabDef.id]: nextList });
        setSyncState('live');
        setShowAddForm(false);
        setEditingId(null);
        setDraft({ col1: '', col2: '', col3: '', col4: '', col5: '', status: currentTabDef.statuses[0] ?? 'Active' });
        showFlash(`Saved "${newItem.col1}" to PostgreSQL.`);
        return;
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Failed to save to PostgreSQL.';
        showFlash(msg, 4500);
        return;
      } finally {
        setSaving(false);
      }
    }

    if (editingId) {
      const next = {
        ...store,
        [currentTabDef.id]: (store[currentTabDef.id] ?? []).map((row) =>
          row.id === editingId ? { ...row, ...cleaned } : row,
        ),
      };
      persistStore(next);
      setShowAddForm(false);
      setEditingId(null);
      setDraft({ col1: '', col2: '', col3: '', col4: '', col5: '', status: currentTabDef.statuses[0] ?? 'Active' });
      showFlash(`Updated "${cleaned.col1}" in ${currentTabDef.label}.`);
      return;
    }
    const newItem: PortalRecord = {
      id: `${currentTabDef.id}-${Date.now()}`,
      ...cleaned,
      createdAt: new Date().toISOString().slice(0, 10),
    };
    const next = {
      ...store,
      [currentTabDef.id]: [newItem, ...(store[currentTabDef.id] ?? [])],
    };
    persistStore(next);
    setShowAddForm(false);
    setDraft({ col1: '', col2: '', col3: '', col4: '', col5: '', status: currentTabDef.statuses[0] ?? 'Active' });
    showFlash(`Added "${newItem.col1}" to ${currentTabDef.label}.`);
  };

  const handleLoadSampleForTab = async (tab: PortalTabDef) => {
    const dbModuleId = toDbModuleId(config.code, tab.id);
    if (!dbModuleId || syncState === 'offline' || seedingTab) return;
    setSeedingTab(true);
    try {
      const createdRows: PortalRecord[] = [];
      for (const sample of tab.seed) {
        const res = await apiRequest<{ record: ApiErpRecord }>('/center/erp-lms/records', {
          method: 'POST',
          body: JSON.stringify({
            moduleId: dbModuleId,
            col1: sample.col1,
            col2: sample.col2,
            col3: sample.col3,
            col4: sample.col4,
            col5: sample.col5,
            status: sample.status,
          }),
        });
        const rec = res.record;
        createdRows.push({
          id: rec.id,
          col1: rec.col1,
          col2: rec.col2,
          col3: rec.col3,
          col4: rec.col4,
          col5: rec.col5,
          status: rec.status,
          createdAt: rec.createdAt,
        });
      }
      persistStore({ ...store, [tab.id]: [...createdRows, ...(store[tab.id] ?? [])] });
      showFlash(`Loaded ${createdRows.length} starter record(s) into ${tab.label}.`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to load sample data.';
      showFlash(msg, 4000);
    } finally {
      setSeedingTab(false);
    }
  };

  const handleExportCsv = () => {
    if (!currentTabDef || typeof window === 'undefined') return;
    const headers = [...currentTabDef.fields.map((f) => f.label), 'Status', 'Created Date'];
    const rows = filteredRecords.map((r) => [r.col1, r.col2, r.col3, r.col4, r.col5, r.status, r.createdAt]);
    const csv = [headers, ...rows].map((line) => line.map(csvCell).join(',')).join('\r\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${centerCode.toLowerCase()}-${currentTabDef.id}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    showFlash(`Exported ${filteredRecords.length} record(s) from ${currentTabDef.label}.`, 2500);
  };

  const handleStatusChange = async (tabId: string, recordId: string, nextStatus: string) => {
    const next = {
      ...store,
      [tabId]: (store[tabId] ?? []).map((row) => (row.id === recordId ? { ...row, status: nextStatus } : row)),
    };
    persistStore(next);
    if (toDbModuleId(config.code, tabId) && syncState !== 'offline' && UUID_RE.test(recordId)) {
      try {
        await apiRequest(`/center/erp-lms/records/${recordId}`, {
          method: 'PATCH',
          body: JSON.stringify({ status: nextStatus }),
        });
      } catch {
        showFlash('Status update failed on server — click Sync to refresh.', 3500);
      }
    }
  };

  const handleDeleteRecord = async (tabId: string, recordId: string) => {
    const next = {
      ...store,
      [tabId]: (store[tabId] ?? []).filter((row) => row.id !== recordId),
    };
    persistStore(next);
    if (toDbModuleId(config.code, tabId) && syncState !== 'offline' && UUID_RE.test(recordId)) {
      try {
        await apiRequest(`/center/erp-lms/records/${recordId}/remove`, { method: 'POST' });
        showFlash('Record archived in PostgreSQL.', 2200);
      } catch {
        showFlash('Delete failed on server — click Sync to refresh.', 3500);
      }
    }
  };

  const HeroIcon = config.icon;

  return (
    <div className="space-y-6">
      {/* Category Hero Banner (modeled on NgoAdminPortal) */}
      <div className={`rounded-2xl bg-gradient-to-r ${config.heroGradient} p-6 text-white shadow-sm flex flex-wrap items-center justify-between gap-4`}>
        <div className="max-w-3xl">
          <div className="flex flex-wrap items-center gap-2 text-xs font-extrabold uppercase tracking-[0.16em] text-white/80">
            <HeroIcon className="h-4 w-4" />
            <span>{config.eyebrow}</span>
            <span className="rounded-full bg-white/15 px-2.5 py-0.5 text-[10px] font-bold tracking-wider text-white">
              {config.code} · {centerCode}
            </span>
            {isBackendBacked && (
              <span className="inline-flex items-center gap-1 rounded-full bg-white/15 px-2.5 py-0.5 text-[10px] font-bold tracking-wider text-white">
                {syncState === 'loading' ? (
                  <><Loader2 className="h-3 w-3 animate-spin" /> Syncing...</>
                ) : syncState === 'live' ? (
                  <><Cloud className="h-3 w-3 text-emerald-300" /> PostgreSQL Live</>
                ) : (
                  <><CloudOff className="h-3 w-3 text-amber-300" /> Local Cache</>
                )}
              </span>
            )}
          </div>
          <h2 className="mt-1.5 text-2xl font-black tracking-tight">{config.portalTitle} — {instituteName}</h2>
          <p className="mt-1 text-sm text-white/85">{config.subtitle}</p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void fetchFromBackend(true)}
            disabled={syncState === 'loading'}
            className="inline-flex items-center gap-2 rounded-xl bg-white/15 hover:bg-white/25 disabled:opacity-60 px-4 py-2 text-xs font-extrabold text-white transition"
          >
            <RefreshCw className={`h-4 w-4 ${syncState === 'loading' ? 'animate-spin' : ''}`} />
            {isBackendBacked ? 'Sync' : 'Refresh'}
          </button>
        </div>
      </div>

      {notice && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-semibold text-emerald-800">
          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
          <span>{notice}</span>
        </div>
      )}

      {/* Horizontal Tab Bar */}
      <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-3">
        <button
          type="button"
          onClick={() => { setActiveTab('overview'); setShowAddForm(false); setEditingId(null); setStatusFilter('all'); }}
          className={`inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-extrabold transition ${
            activeTab === 'overview'
              ? config.primaryButtonClass + ' shadow-sm'
              : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
          }`}
        >
          <HeroIcon className="h-4 w-4" />
          Overview
          <span className={`rounded-full px-1.5 py-0.5 text-[10px] ${activeTab === 'overview' ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-600'}`}>
            {totalRecords}
          </span>
        </button>

        {config.tabs.map((tab) => {
          const TabIcon = tab.icon;
          const active = activeTab === tab.id;
          const count = store[tab.id]?.length ?? 0;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => { setActiveTab(tab.id); setShowAddForm(false); setEditingId(null); setSearchQuery(''); setStatusFilter('all'); }}
              className={`inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-extrabold transition ${
                active
                  ? config.primaryButtonClass + ' shadow-sm'
                  : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
              }`}
            >
              <TabIcon className="h-4 w-4" />
              {tab.label}
              <span className={`rounded-full px-1.5 py-0.5 text-[10px] ${active ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-600'}`}>
                {count}
              </span>
            </button>
          );
        })}
      </div>

      {/* Overview KPI Grid */}
      {activeTab === 'overview' && (
        <div className="space-y-5">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {config.tabs.map((tab) => {
              const TabIcon = tab.icon;
              const rows = store[tab.id] ?? [];
              const primaryStatus = tab.statuses[0];
              const primaryCount = rows.filter((r) => r.status === primaryStatus).length;
              return (
                <div
                  key={tab.id}
                  className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm hover:shadow-md transition flex flex-col justify-between"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className={`inline-flex h-10 w-10 items-center justify-center rounded-xl border ${config.accentPillClass}`}>
                        <TabIcon className="h-5 w-5" />
                      </span>
                      <span className="text-2xl font-black text-slate-900">{rows.length}</span>
                    </div>
                    <h3 className="mt-3 text-base font-extrabold text-slate-900">{tab.label}</h3>
                    <p className="mt-1 text-xs text-slate-500 leading-relaxed">{tab.description}</p>
                  </div>
                  <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
                    <span className="text-[11px] font-semibold text-slate-500">
                      {primaryCount} {primaryStatus}
                    </span>
                    <button
                      type="button"
                      onClick={() => { setActiveTab(tab.id); setShowAddForm(false); }}
                      className="text-xs font-extrabold text-brand-700 hover:underline"
                    >
                      Manage →
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Specific Module Tab View */}
      {currentTabDef && (
        <div className="rounded-2xl border border-slate-200 bg-white shadow-sm overflow-hidden">
          <div className="border-b border-slate-100 bg-slate-50/70 px-5 py-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-extrabold text-slate-900">{currentTabDef.label}</h3>
              <p className="text-xs text-slate-500 mt-0.5">{currentTabDef.description}</p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={`Search ${currentTabDef.label.toLowerCase()}...`}
                  className="w-48 rounded-xl border border-slate-200 bg-white pl-8 pr-3 py-1.5 text-xs text-slate-800 outline-none focus:border-brand-500"
                />
              </div>
              <select
                aria-label={`Filter ${currentTabDef.label} by status`}
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 outline-none focus:border-brand-500"
              >
                <option value="all">All Statuses</option>
                {currentTabDef.statuses.map((st) => (
                  <option key={st} value={st}>{st}</option>
                ))}
              </select>
              <button
                type="button"
                onClick={handleExportCsv}
                disabled={filteredRecords.length === 0}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-100 disabled:opacity-40"
              >
                <Download className="h-3.5 w-3.5" />
                Export CSV
              </button>
              <button
                type="button"
                onClick={() => (showAddForm ? (setShowAddForm(false), setEditingId(null)) : openAddFormForTab(currentTabDef))}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-extrabold shadow-sm transition ${config.primaryButtonClass}`}
              >
                <Plus className="h-4 w-4" />
                {showAddForm ? 'Close Form' : `Add ${currentTabDef.label.split('&')[0].trim()}`}
              </button>
            </div>
          </div>

          {/* Add / Edit Record Form */}
          {showAddForm && (
            <form onSubmit={handleSaveRecord} className="border-b border-slate-200 bg-slate-50 px-5 py-4 space-y-3">
              <div className="text-xs font-extrabold uppercase tracking-wider text-slate-600">
                {editingId ? `Edit ${currentTabDef.label.split('&')[0].trim()}` : `New ${currentTabDef.label.split('&')[0].trim()}`}
              </div>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {currentTabDef.fields.map((field, idx) => (
                  <div key={field.key}>
                    <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-600 mb-1">
                      {field.label} {idx === 0 && <span className="text-rose-500">*</span>}
                    </label>
                    <input
                      type="text"
                      required={idx === 0}
                      value={draft[field.key]}
                      onChange={(e) => setDraft((prev) => ({ ...prev, [field.key]: e.target.value }))}
                      placeholder={field.placeholder}
                      className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 outline-none focus:border-brand-600"
                    />
                  </div>
                ))}
                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-600 mb-1">
                    Status
                  </label>
                  <select
                    value={draft.status || currentTabDef.statuses[0]}
                    onChange={(e) => setDraft((prev) => ({ ...prev, status: e.target.value }))}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 outline-none focus:border-brand-600"
                  >
                    {currentTabDef.statuses.map((st) => (
                      <option key={st} value={st}>{st}</option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => { setShowAddForm(false); setEditingId(null); }}
                  className="rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 hover:bg-slate-100"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-extrabold shadow-sm disabled:opacity-60 ${config.primaryButtonClass}`}
                >
                  {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  {editingId ? 'Update Entry' : 'Save Entry'}
                </button>
              </div>
            </form>
          )}

          {/* Records Table */}
          <div className="overflow-x-auto">
            {filteredRecords.length === 0 ? (
              <div className="p-10 text-center text-sm text-slate-500 space-y-3">
                <div>
                  No entries found in <strong>{currentTabDef.label}</strong>. Try clearing filters or click <strong>Add</strong> above to create a record.
                </div>
                {isBackendBacked && syncState === 'live' && (store[currentTabDef.id]?.length ?? 0) === 0 && currentTabDef.seed.length > 0 && (
                  <button
                    type="button"
                    disabled={seedingTab}
                    onClick={() => void handleLoadSampleForTab(currentTabDef)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-extrabold text-slate-700 hover:bg-slate-50 disabled:opacity-60"
                  >
                    {seedingTab ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5 text-amber-500" />}
                    Load Starter Sample Data
                  </button>
                )}
              </div>
            ) : (
              <table className="w-full min-w-[780px] text-left text-xs">
                <thead className="bg-slate-50 text-[11px] font-extrabold uppercase tracking-wider text-slate-600 border-b border-slate-200">
                  <tr>
                    {currentTabDef.fields.map((field) => (
                      <th key={field.key} className="px-4 py-3">{field.label}</th>
                    ))}
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredRecords.map((row) => (
                    <tr key={row.id} className={`hover:bg-slate-50/80 ${editingId === row.id ? 'bg-brand-50/40' : ''}`}>
                      <td className="px-4 py-3 font-bold text-slate-900">{row.col1}</td>
                      <td className="px-4 py-3 text-slate-700">{row.col2}</td>
                      <td className="px-4 py-3 text-slate-700">{row.col3}</td>
                      <td className="px-4 py-3 text-slate-700">{row.col4}</td>
                      <td className="px-4 py-3 text-slate-600 font-medium">{row.col5}</td>
                      <td className="px-4 py-3">
                        <select
                          aria-label={`Status for ${row.col1}`}
                          value={row.status}
                          onChange={(e) => handleStatusChange(currentTabDef.id, row.id, e.target.value)}
                          className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-bold text-slate-800 outline-none focus:border-brand-500"
                        >
                          {currentTabDef.statuses.map((st) => (
                            <option key={st} value={st}>{st}</option>
                          ))}
                        </select>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => openEditForm(row)}
                            aria-label={`Edit ${row.col1}`}
                            className="inline-flex items-center justify-center rounded-lg p-1.5 text-slate-400 hover:bg-brand-50 hover:text-brand-700 transition"
                          >
                            <Pencil className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteRecord(currentTabDef.id, row.id)}
                            aria-label={`Delete ${row.col1}`}
                            className="inline-flex items-center justify-center rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 transition"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
