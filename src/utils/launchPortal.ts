// Shared types, presets, sample loaders, and AI Official Notification PDF builder
// for ELTNOY Launch Scholarship & Job Recruitment Portal.

export type LaunchKind = 'scholarship' | 'job';

export type LaunchStatus =
  | 'draft'
  | 'pending_approval'
  | 'approved'
  | 'changes_requested'
  | 'rejected';

export type ApplicantFieldType =
  | 'text'
  | 'number'
  | 'date'
  | 'phone'
  | 'email'
  | 'select'
  | 'textarea'
  | 'file';

export interface ApplicantFormField {
  id: string;
  label: string;
  type: ApplicantFieldType;
  required: boolean;
  enabled: boolean;
  isCustom?: boolean;
  options?: string; // comma-separated for select
  placeholder?: string;
}

export interface JobPostItem {
  id: string;
  postName: string;
  vacancies: number;
  salaryOrStipend: string;
  location: string;
  qualification: string;
}

export interface SubExamCategoryItem {
  id: string;
  name: string;
  minAge: number;
  maxAge: number;
  qualification: string;
}

export interface ExamCityItem {
  id: string;
  state: string;
  city: string;
}

export interface TestColumnItem {
  id: string;
  sectionName: string;
  questionsCount: number;
  maxMarks: number;
  durationMinutes: number;
  passingMarks: number;
  negativeMarking: string;
  mode: 'Online CBT' | 'OMR Offline' | 'Interview / Practical' | 'Document Verification';
}

export interface LaunchPortalFormData {
  kind: LaunchKind;
  // Scholarship-specific
  examPreset: string;
  examName: string;
  subSectionName: string;
  subExamCategories?: SubExamCategoryItem[];
  classOrLevel: string;
  scholarshipBenefit: string;
  totalSeats: number;
  // Exam cities (State & City — both custom editable)
  examCities?: ExamCityItem[];
  // Job-specific
  department: string;
  customDepartment: string;
  jobCategory: string;
  posts: JobPostItem[];
  // Common details
  notificationTitle: string;
  shortDescription: string;
  eligibilityCriteria: string;
  minAge: number;
  maxAge: number;
  ageRelaxationNote: string;
  feeType: 'free' | 'paid';
  applicationFeeInr: number;
  categoryFeeNote: string;
  registrationStartDate: string;
  registrationEndDate: string;
  examOrInterviewDate: string;
  resultDate: string;
  helplinePhone: string;
  helplineEmail: string;
  instructions: string;
  // Dynamic applicant form fields
  applicantFields: ApplicantFormField[];
  // Exam / selection test columns
  testColumns: TestColumnItem[];
  // Service & billing plan (Online Form / Online Exam / Offline Exam)
  billing?: LaunchServiceBilling;
}

export const ONLINE_FORM_ONLY_FEE_INR = 10;
export const OFFLINE_PAGE_RATE_INR = 3;
export const ONLINE_FORM_AND_EXAM_FEE_INR = 85;
export const ONLINE_FORM_AND_INTERVIEW_FEE_INR = 10;
export const PDF_NOTIFICATION_ADDON_INR = 50;
export const GUIDANCE_ASSISTANT_ADDON_INR = 500;
export const LOCKED_PER_FORM_FEE_INR = ONLINE_FORM_ONLY_FEE_INR;

export type ServiceBillingMode =
  | 'online_form_only'
  | 'online_form_and_exam'
  | 'online_form_and_interview';

export interface LaunchServiceBilling {
  serviceMode: ServiceBillingMode;
  formQuantity: number;
  offlineQuestionsCount?: number;
  offlinePagesPerPaper?: number;
  includePdfNotification?: boolean;
  includeGuidanceAssistant?: boolean;
  orderPaymentUtr?: string;
  orderPaymentReceiptName?: string;
  orderPaymentReceiptDataUrl?: string;
}

export type DocumentCheckStatus = 'pending' | 'verified' | 'reupload_required';

export interface LaunchApplicationRecord {
  id: string;
  applicationCode: string;
  otrRegistrationNumber?: string;
  candidateUserId?: string;
  itemId: string;
  referenceCode: string;
  kind: LaunchKind;
  title: string;
  applicantName: string;
  mobile: string;
  email: string;
  selectedPost: string;
  answers: Record<string, string>;
  documentCheckStatus?: DocumentCheckStatus;
  documentCheckRemarks?: string;
  documentCheckedAt?: string | null;
  documentCheckedBy?: string | null;
  submittedAt: string;
}

export interface LaunchQuotaExtensionRequest {
  requestedExtraForms: number;
  note: string;
  utrNumber: string;
  requestedAt: string;
}

export interface LaunchServiceEstimate {
  modeLabel: string;
  rateSummary: string;
  perCandidateInr: number;
  formQuantity: number;
  pdfNotificationAddonInr: number;
  guidanceAssistantAddonInr: number;
  subtotalInr: number;
  gstRatePercent: number;
  gstInr: number;
  grandTotalInr: number;
}

export const DEFAULT_LAUNCH_BILLING: LaunchServiceBilling = {
  serviceMode: 'online_form_only',
  formQuantity: 1000,
  offlineQuestionsCount: 0,
  offlinePagesPerPaper: 0,
  includePdfNotification: false,
  includeGuidanceAssistant: false,
  orderPaymentUtr: '',
};

export function calculateLaunchServiceEstimate(billing?: Partial<LaunchServiceBilling> | null): LaunchServiceEstimate {
  const mode: ServiceBillingMode =
    billing?.serviceMode === 'online_form_and_exam' || billing?.serviceMode === 'online_form_and_interview'
      ? billing.serviceMode
      : 'online_form_only';
  const qty = Math.max(0, Math.round(Number(billing?.formQuantity ?? DEFAULT_LAUNCH_BILLING.formQuantity) || 0));
  const offlinePages = Math.max(0, Math.round(Number(billing?.offlinePagesPerPaper ?? 0) || 0));
  const offlineQuestions = Math.max(0, Math.round(Number(billing?.offlineQuestionsCount ?? 0) || 0));
  const pdfNotificationAddonInr = billing?.includePdfNotification ? PDF_NOTIFICATION_ADDON_INR : 0;
  const guidanceAssistantAddonInr = billing?.includeGuidanceAssistant ? GUIDANCE_ASSISTANT_ADDON_INR : 0;

  let modeLabel = 'Online Form + Admit Card + Result + Offline Exam';
  let perCandidateInr = ONLINE_FORM_ONLY_FEE_INR + offlinePages * OFFLINE_PAGE_RATE_INR;
  let rateSummary = offlinePages > 0
    ? `₹${ONLINE_FORM_ONLY_FEE_INR} / form + (${offlinePages} pages × ₹${OFFLINE_PAGE_RATE_INR}) = ₹${perCandidateInr} / form (+ 18% GST extra)`
    : `₹${ONLINE_FORM_ONLY_FEE_INR} / form + ₹${OFFLINE_PAGE_RATE_INR} / page (+ 18% GST extra)`;

  if (mode === 'online_form_only' && (offlineQuestions > 0 || offlinePages > 0)) {
    modeLabel = `Online Form + Admit Card + Result + Offline Exam (${offlineQuestions > 0 ? `${offlineQuestions} Qs · ` : ''}${offlinePages} Pages)`;
  } else if (mode === 'online_form_and_exam') {
    modeLabel = 'Online Form + Online Exam + Admit Card + Result';
    perCandidateInr = ONLINE_FORM_AND_EXAM_FEE_INR;
    rateSummary = `₹${perCandidateInr} / form (+ 18% GST extra)`;
  } else if (mode === 'online_form_and_interview') {
    modeLabel = 'Online Form + Online Interview';
    perCandidateInr = ONLINE_FORM_AND_INTERVIEW_FEE_INR;
    rateSummary = `₹${perCandidateInr} / form (+ 18% GST extra)`;
  }

  if (pdfNotificationAddonInr > 0) {
    rateSummary += ` · + ₹${pdfNotificationAddonInr} Exam PDF Notification`;
  }
  if (guidanceAssistantAddonInr > 0) {
    rateSummary += ` · + ₹${guidanceAssistantAddonInr} Eltnoy Exam Guidance Assistant`;
  }

  const subtotalInr = Math.round(qty * perCandidateInr) + pdfNotificationAddonInr + guidanceAssistantAddonInr;
  const gstRatePercent = 18;
  const gstInr = Math.round(subtotalInr * (gstRatePercent / 100));
  const grandTotalInr = subtotalInr + gstInr;

  return {
    modeLabel,
    rateSummary,
    perCandidateInr,
    formQuantity: qty,
    pdfNotificationAddonInr,
    guidanceAssistantAddonInr,
    subtotalInr,
    gstRatePercent,
    gstInr,
    grandTotalInr,
  };
}

export interface LaunchPdfPaymentInfo {
  unlocked: boolean;
  amountInr: number;
  method: 'razorpay' | 'upi_utr' | 'free_override' | 'none';
  orderId: string;
  paymentId: string;
  utrNumber: string;
  paidAt: string | null;
}

export interface LaunchPortalRecord {
  id: string;
  referenceCode: string;
  kind: LaunchKind;
  status: LaunchStatus;
  data: LaunchPortalFormData;
  adminRemarks: string;
  reviewedBy: string | null;
  reviewedAt: string | null;
  pdfPayment: LaunchPdfPaymentInfo;
  allowPdfDownload?: boolean;
  quotaRequest?: LaunchQuotaExtensionRequest | null;
  createdAt: string;
  updatedAt: string;
  submittedAt: string | null;
}

export interface LaunchPortalSettings {
  aiPdfFeeInr: number;
  upiId: string;
  upiPayeeName: string;
  razorpayConfigured: boolean;
  razorpayKeyId: string;
}

export const DEFAULT_AI_PDF_FEE_INR = 499;

export const SCHOLARSHIP_EXAM_PRESETS: string[] = [
  'National Merit Scholarship Examination (NMSE)',
  'State Pratibha Khoj Scholarship Test',
  'Rural Talent & Education Support Exam',
  'Girls Higher Education Scholarship Test',
  'Science, Maths & Olympiad Scholarship Exam',
  'Competitive Exam Coaching Scholarship Test',
  'Skill & Vocational Scholarship Entrance Test',
  'Custom Exam Name',
];

export const SUB_EXAM_CATEGORY_PRESETS: Array<Omit<SubExamCategoryItem, 'id'>> = [
  { name: 'Class 3', minAge: 7, maxAge: 10, qualification: 'Studying in Class 3' },
  { name: 'Class 4', minAge: 8, maxAge: 11, qualification: 'Studying in Class 4' },
  { name: 'Class 5', minAge: 9, maxAge: 12, qualification: 'Studying in Class 5' },
  { name: 'Class 6', minAge: 10, maxAge: 13, qualification: 'Studying in Class 6' },
  { name: 'Class 7', minAge: 11, maxAge: 14, qualification: 'Studying in Class 7' },
  { name: 'Class 8', minAge: 12, maxAge: 15, qualification: 'Studying in Class 8' },
  { name: 'Class 9', minAge: 13, maxAge: 16, qualification: 'Studying in Class 9' },
  { name: 'Class 10', minAge: 14, maxAge: 17, qualification: 'Studying in Class 10' },
  { name: 'Junior (Class 4th to 6th)', minAge: 8, maxAge: 13, qualification: 'Studying in Class 4th to 6th' },
  { name: 'Upper Junior (Class 7th to 8th)', minAge: 11, maxAge: 15, qualification: 'Studying in Class 7th to 8th' },
  { name: 'Senior (Class 9th to 10th)', minAge: 13, maxAge: 17, qualification: 'Studying in Class 9th to 10th' },
  { name: 'Upper Senior (Class 11th to 12th)', minAge: 15, maxAge: 19, qualification: 'Studying in Class 11th to 12th' },
];

export const INDIAN_STATES_AND_UTS: string[] = [
  'Andhra Pradesh',
  'Arunachal Pradesh',
  'Assam',
  'Bihar',
  'Chhattisgarh',
  'Goa',
  'Gujarat',
  'Haryana',
  'Himachal Pradesh',
  'Jharkhand',
  'Karnataka',
  'Kerala',
  'Madhya Pradesh',
  'Maharashtra',
  'Manipur',
  'Meghalaya',
  'Mizoram',
  'Nagaland',
  'Odisha',
  'Punjab',
  'Rajasthan',
  'Sikkim',
  'Tamil Nadu',
  'Telangana',
  'Tripura',
  'Uttar Pradesh',
  'Uttarakhand',
  'West Bengal',
  'Andaman and Nicobar Islands',
  'Chandigarh',
  'Dadra and Nagar Haveli and Daman and Diu',
  'Delhi (NCT)',
  'Jammu and Kashmir',
  'Ladakh',
  'Lakshadweep',
  'Puducherry',
];

export const JOB_DEPARTMENT_OPTIONS: string[] = [
  'Health & Sanitary Department',
  'Management & Administration',
  'Marketing & Outreach',
  'Education & Teaching',
  'Field Operations & Social Work',
  'Finance & Accounts',
  'IT & Digital Operations',
  'Legal & Compliance',
  'HR & Training',
  'Custom Department',
];

export const JOB_CATEGORY_OPTIONS: string[] = [
  'Full-Time',
  'Part-Time',
  'Contractual',
  'Field Coordinator',
  'Internship',
  'Project-Based',
];

export const EXTRA_APPLICANT_FIELD_PRESETS: ApplicantFormField[] = [
  { id: 'mother_name', label: "Mother's Name", type: 'text', required: false, enabled: true, isCustom: true },
  { id: 'alt_mobile', label: 'Alternate Mobile Number', type: 'phone', required: false, enabled: true, isCustom: true },
  { id: 'state_name', label: 'State', type: 'text', required: true, enabled: true, isCustom: true },
  { id: 'district_name', label: 'District', type: 'text', required: true, enabled: true, isCustom: true },
  { id: 'block_tehsil', label: 'City / Block / Tehsil', type: 'text', required: false, enabled: true, isCustom: true },
  { id: 'pin_code', label: 'PIN Code', type: 'number', required: true, enabled: true, isCustom: true },
  { id: 'tenth_marksheet', label: '10th Marksheet / Certificate', type: 'file', required: false, enabled: true, isCustom: true },
  { id: 'twelfth_marksheet', label: '12th Marksheet / Certificate', type: 'file', required: false, enabled: true, isCustom: true },
  { id: 'graduation_marksheet', label: 'Graduation / Degree Certificate', type: 'file', required: false, enabled: true, isCustom: true },
  { id: 'caste_cert', label: 'Caste / Category Certificate', type: 'file', required: false, enabled: true, isCustom: true },
  { id: 'domicile_cert', label: 'Domicile / Residence Certificate', type: 'file', required: false, enabled: true, isCustom: true },
  { id: 'disability_cert', label: 'PwD / Disability Certificate (if applicable)', type: 'file', required: false, enabled: true, isCustom: true },
  { id: 'family_income_amount', label: 'Annual Family Income (INR)', type: 'number', required: false, enabled: true, isCustom: true },
  { id: 'marital_status', label: 'Marital Status', type: 'select', required: false, enabled: true, isCustom: true, options: 'Unmarried, Married, Other' },
  { id: 'nationality', label: 'Nationality', type: 'text', required: false, enabled: true, isCustom: true },
  { id: 'reference_contact', label: 'Reference Name & Contact', type: 'text', required: false, enabled: true, isCustom: true },
];

export function buildLiveFormUrl(officialWebsiteUrl: string, referenceCode: string): string {
  const base = (officialWebsiteUrl || '').trim().replace(/\/+$/, '');
  if (!base) return '';
  const ref = encodeURIComponent((referenceCode || '').trim());
  return ref ? `${base}/?launch=${ref}` : base;
}

export function createDefaultScholarshipFields(): ApplicantFormField[] {
  return [
    { id: 'full_name', label: 'Candidate Full Name', type: 'text', required: true, enabled: true },
    { id: 'father_mother_name', label: "Father's / Mother's Name", type: 'text', required: true, enabled: true },
    { id: 'dob', label: 'Date of Birth', type: 'date', required: true, enabled: true },
    { id: 'gender', label: 'Gender', type: 'select', required: true, enabled: true, options: 'Male, Female, Other' },
    { id: 'category', label: 'Category (Gen / OBC / SC / ST / EWS)', type: 'select', required: true, enabled: true, options: 'General, OBC, SC, ST, EWS' },
    { id: 'mobile', label: 'Mobile Number (WhatsApp)', type: 'phone', required: true, enabled: true },
    { id: 'email', label: 'Email Address', type: 'email', required: false, enabled: true },
    { id: 'aadhaar', label: 'Aadhaar Number', type: 'text', required: true, enabled: true },
    { id: 'school_college', label: 'School / College Name', type: 'text', required: true, enabled: true },
    { id: 'class_qualification', label: 'Current Class / Qualification', type: 'text', required: true, enabled: true },
    { id: 'address', label: 'Full Residential Address & PIN', type: 'textarea', required: true, enabled: true },
    { id: 'photo', label: 'Passport Size Photo', type: 'file', required: true, enabled: true },
    { id: 'signature', label: 'Candidate Signature', type: 'file', required: true, enabled: true },
    { id: 'marksheet', label: 'Previous Class Marksheet', type: 'file', required: true, enabled: true },
    { id: 'income_cert', label: 'Family Income Certificate', type: 'file', required: false, enabled: true },
    { id: 'bank_details', label: 'Bank Account & IFSC (for Scholarship Transfer)', type: 'text', required: false, enabled: false },
  ];
}

export function createDefaultJobFields(): ApplicantFormField[] {
  return [
    { id: 'full_name', label: 'Applicant Full Name', type: 'text', required: true, enabled: true },
    { id: 'father_name', label: "Father's / Husband's Name", type: 'text', required: true, enabled: true },
    { id: 'dob', label: 'Date of Birth', type: 'date', required: true, enabled: true },
    { id: 'gender', label: 'Gender', type: 'select', required: true, enabled: true, options: 'Male, Female, Other' },
    { id: 'category', label: 'Category', type: 'select', required: true, enabled: true, options: 'General, OBC, SC, ST, EWS' },
    { id: 'mobile', label: 'Mobile Number', type: 'phone', required: true, enabled: true },
    { id: 'email', label: 'Email Address', type: 'email', required: true, enabled: true },
    { id: 'aadhaar_id', label: 'Aadhaar / Government ID Proof', type: 'file', required: true, enabled: true },
    { id: 'qualification', label: 'Highest Qualification & Percentage', type: 'text', required: true, enabled: true },
    { id: 'experience', label: 'Work Experience (Years & Details)', type: 'textarea', required: false, enabled: true },
    { id: 'preferred_district', label: 'Preferred Posting District / Block', type: 'text', required: true, enabled: true },
    { id: 'address', label: 'Permanent & Correspondence Address', type: 'textarea', required: true, enabled: true },
    { id: 'photo', label: 'Passport Size Photo', type: 'file', required: true, enabled: true },
    { id: 'resume', label: 'Updated Resume / CV (PDF)', type: 'file', required: true, enabled: true },
    { id: 'marksheet', label: 'Qualification Marksheets / Certificates', type: 'file', required: true, enabled: true },
    { id: 'exp_cert', label: 'Experience Certificate (if applicable)', type: 'file', required: false, enabled: false },
  ];
}

export function createDefaultTestColumns(kind: LaunchKind): TestColumnItem[] {
  if (kind === 'scholarship') {
    return [
      {
        id: 'tc-1',
        sectionName: 'General Knowledge & Current Affairs',
        questionsCount: 25,
        maxMarks: 25,
        durationMinutes: 20,
        passingMarks: 10,
        negativeMarking: 'None',
        mode: 'Online CBT',
      },
      {
        id: 'tc-2',
        sectionName: 'Mathematics & Logical Reasoning',
        questionsCount: 25,
        maxMarks: 25,
        durationMinutes: 25,
        passingMarks: 10,
        negativeMarking: 'None',
        mode: 'Online CBT',
      },
      {
        id: 'tc-3',
        sectionName: 'Science & Language Comprehension',
        questionsCount: 50,
        maxMarks: 50,
        durationMinutes: 45,
        passingMarks: 20,
        negativeMarking: 'None',
        mode: 'Online CBT',
      },
    ];
  }
  return [
    {
      id: 'jc-1',
      sectionName: 'Stage 1: Written / Domain Screening Test',
      questionsCount: 60,
      maxMarks: 60,
      durationMinutes: 60,
      passingMarks: 24,
      negativeMarking: '0.25 per wrong',
      mode: 'Online CBT',
    },
    {
      id: 'jc-2',
      sectionName: 'Stage 2: Field Skill / Practical Assessment',
      questionsCount: 1,
      maxMarks: 20,
      durationMinutes: 20,
      passingMarks: 10,
      negativeMarking: 'None',
      mode: 'Interview / Practical',
    },
    {
      id: 'jc-3',
      sectionName: 'Stage 3: Personal Interview & Document Verification',
      questionsCount: 1,
      maxMarks: 20,
      durationMinutes: 15,
      passingMarks: 10,
      negativeMarking: 'None',
      mode: 'Document Verification',
    },
  ];
}

export function createEmptyLaunchForm(kind: LaunchKind): LaunchPortalFormData {
  return {
    kind,
    examPreset: SCHOLARSHIP_EXAM_PRESETS[0],
    examName: kind === 'scholarship' ? SCHOLARSHIP_EXAM_PRESETS[0] : '',
    subSectionName: '',
    subExamCategories: [],
    classOrLevel: kind === 'scholarship' ? 'Class 3rd to 12th' : '',
    scholarshipBenefit: '',
    totalSeats: kind === 'scholarship' ? 100 : 0,
    examCities: [],
    department: JOB_DEPARTMENT_OPTIONS[0],
    customDepartment: '',
    jobCategory: JOB_CATEGORY_OPTIONS[0],
    posts:
      kind === 'job'
        ? [
            {
              id: 'post-1',
              postName: '',
              vacancies: 1,
              salaryOrStipend: '',
              location: '',
              qualification: '',
            },
          ]
        : [],
    notificationTitle: '',
    shortDescription: '',
    eligibilityCriteria: '',
    minAge: kind === 'scholarship' ? 8 : 18,
    maxAge: kind === 'scholarship' ? 25 : 40,
    ageRelaxationNote: 'SC/ST: 5 Years, OBC: 3 Years as per norms',
    feeType: 'paid',
    applicationFeeInr: kind === 'scholarship' ? 150 : 250,
    categoryFeeNote: 'SC/ST/PwD candidates: 50% fee concession',
    registrationStartDate: '',
    registrationEndDate: '',
    examOrInterviewDate: '',
    resultDate: '',
    helplinePhone: '',
    helplineEmail: '',
    instructions: '',
    applicantFields:
      kind === 'scholarship' ? createDefaultScholarshipFields() : createDefaultJobFields(),
    testColumns: createDefaultTestColumns(kind),
    billing: { ...DEFAULT_LAUNCH_BILLING },
  };
}

export function createSampleScholarshipForm(orgName = 'Our Organisation'): LaunchPortalFormData {
  return {
    kind: 'scholarship',
    examPreset: 'State Pratibha Khoj Scholarship Test',
    examName: 'State Pratibha Khoj Scholarship Test 2027',
    subSectionName: 'Junior (Class 4th to 6th), Senior (Class 9th to 10th), Upper Senior (Class 11th to 12th)',
    subExamCategories: [
      { id: 'cat-1', name: 'Junior (Class 4th to 6th)', minAge: 8, maxAge: 13, qualification: 'Studying in Class 4th to 6th' },
      { id: 'cat-2', name: 'Senior (Class 9th to 10th)', minAge: 13, maxAge: 17, qualification: 'Studying in Class 9th to 10th' },
      { id: 'cat-3', name: 'Upper Senior (Class 11th to 12th)', minAge: 15, maxAge: 19, qualification: 'Studying in Class 11th to 12th' },
    ],
    classOrLevel: 'Class 4th to 12th Students',
    scholarshipBenefit: '',
    totalSeats: 250,
    examCities: [
      { id: 'city-1', state: 'Madhya Pradesh', city: 'Indore' },
      { id: 'city-2', state: 'Madhya Pradesh', city: 'Bhopal' },
      { id: 'city-3', state: 'Uttar Pradesh', city: 'Lucknow' },
    ],
    department: JOB_DEPARTMENT_OPTIONS[0],
    customDepartment: '',
    jobCategory: JOB_CATEGORY_OPTIONS[0],
    posts: [],
    notificationTitle: `${orgName} - State Pratibha Khoj Scholarship Examination 2027`,
    shortDescription:
      'Merit-cum-means scholarship examination designed to support bright students from rural and urban areas with direct financial assistance, study kits, and mentorship.',
    eligibilityCriteria:
      'Applicant must be a regular student in the selected sub-exam category from any recognised board/school with minimum 55% marks in the previous academic session.',
    minAge: 8,
    maxAge: 19,
    ageRelaxationNote: '2 years relaxation for Girl candidates and SC/ST/PwD students.',
    feeType: 'paid',
    applicationFeeInr: 150,
    categoryFeeNote: 'General/OBC: Rs. 150 | SC/ST/BPL/Girls: Rs. 75',
    registrationStartDate: '2027-01-05',
    registrationEndDate: '2027-02-10',
    examOrInterviewDate: '2027-02-22',
    resultDate: '2027-03-05',
    helplinePhone: '+91 98260 00000',
    helplineEmail: 'scholarships@organisation.org',
    instructions:
      '1. Admit cards will be released 5 days before the exam date on the official portal.\n2. Carry original Aadhaar card and printed admit card to the exam hall.\n3. Scholarship amount will be transferred directly via DBT to verified bank accounts.',
    applicantFields: createDefaultScholarshipFields(),
    testColumns: createDefaultTestColumns('scholarship'),
    billing: { ...DEFAULT_LAUNCH_BILLING },
  };
}

export function createSampleJobForm(orgName = 'Our Organisation'): LaunchPortalFormData {
  return {
    kind: 'job',
    examPreset: SCHOLARSHIP_EXAM_PRESETS[0],
    examName: '',
    subSectionName: '',
    subExamCategories: [],
    classOrLevel: '',
    scholarshipBenefit: '',
    totalSeats: 0,
    examCities: [
      { id: 'city-1', state: 'Madhya Pradesh', city: 'Indore' },
      { id: 'city-2', state: 'Madhya Pradesh', city: 'Bhopal' },
    ],
    department: 'Health & Sanitary Department',
    customDepartment: '',
    jobCategory: 'Full-Time',
    posts: [
      {
        id: 'post-1',
        postName: 'Sanitary & Hygiene Supervisor',
        vacancies: 12,
        salaryOrStipend: 'Rs. 18,500 - Rs. 24,000 / month',
        location: 'District & Block Headquarters (MP)',
        qualification: '12th Pass / Diploma in Sanitary Inspector or Public Health',
      },
      {
        id: 'post-2',
        postName: 'Community Health & Menstrual Hygiene Coordinator',
        vacancies: 20,
        salaryOrStipend: 'Rs. 15,000 - Rs. 20,000 / month + TA/DA',
        location: 'Field Blocks & Rural Health Centres',
        qualification: 'Graduate / ANM / GNM / MSW with 1 year field experience',
      },
    ],
    notificationTitle: `${orgName} - Health & Sanitary Department Recruitment Notification 2027`,
    shortDescription:
      'Applications are invited from eligible Indian citizens for district and block-level positions under the Health, Sanitation, and Rural Hygiene Mission.',
    eligibilityCriteria:
      'Candidates must hold the required educational qualification from a recognised board/university, have basic Hindi/English communication skills, and be willing to travel in field blocks.',
    minAge: 18,
    maxAge: 38,
    ageRelaxationNote: 'SC/ST: +5 years, OBC: +3 years, Women & Ex-Servicemen: +5 years.',
    feeType: 'paid',
    applicationFeeInr: 250,
    categoryFeeNote: 'General/OBC: Rs. 250 | SC/ST/Women/PwD: Rs. 100',
    registrationStartDate: '2027-01-10',
    registrationEndDate: '2027-02-15',
    examOrInterviewDate: '2027-02-28',
    resultDate: '2027-03-12',
    helplinePhone: '+91 98260 00000',
    helplineEmail: 'hr@organisation.org',
    instructions:
      '1. Only online applications submitted via the official website link will be accepted.\n2. Upload clear scanned copies of Passport Photo, Resume/CV, Aadhaar, and Marksheets.\n3. Shortlisted candidates will be notified via SMS/Email for Written Test & Interview.',
    applicantFields: createDefaultJobFields(),
    testColumns: createDefaultTestColumns('job'),
    billing: { ...DEFAULT_LAUNCH_BILLING },
  };
}

export function resolveDepartmentLabel(data: LaunchPortalFormData): string {
  if (data.department === 'Custom Department') {
    return data.customDepartment.trim() || 'General Department';
  }
  return data.department || 'General Department';
}

export function resolveLaunchTitle(data: LaunchPortalFormData): string {
  if (data.notificationTitle.trim()) return data.notificationTitle.trim();
  if (data.kind === 'scholarship') {
    return data.examName.trim() || data.examPreset || 'Scholarship Examination';
  }
  const dept = resolveDepartmentLabel(data);
  const firstPost = data.posts[0]?.postName?.trim();
  return firstPost ? `${dept} - ${firstPost} Recruitment` : `${dept} Recruitment`;
}

export function buildAiNotificationPdfBlocks(
  record: LaunchPortalRecord,
  organisationName: string,
  officialWebsiteUrl: string,
): Array<{ text: string; heading: boolean }> {
  const d = record.data;
  const title = resolveLaunchTitle(d);
  const isScholarship = record.kind === 'scholarship';
  const enabledFields = d.applicantFields.filter((f) => f.enabled);
  const totalVacancies = d.posts.reduce((sum, p) => sum + (Number(p.vacancies) || 0), 0);
  const baseWebsiteUrl = officialWebsiteUrl.replace(/\/+$/, '');
  const applyUrl = buildLiveFormUrl(baseWebsiteUrl, record.referenceCode) || baseWebsiteUrl;

  const blocks: Array<{ text: string; heading: boolean }> = [
    {
      text: `${organisationName.toUpperCase()} - OFFICIAL ${isScholarship ? 'SCHOLARSHIP PROSPECTUS & NOTIFICATION' : 'RECRUITMENT PROSPECTUS & NOTIFICATION'}`,
      heading: true,
    },
    {
      text: `Notification Ref: ${record.referenceCode} | Issued By: ${organisationName}`,
      heading: false,
    },
    {
      text: `Official Website: ${baseWebsiteUrl} | Direct Online Application Link: ${applyUrl}`,
      heading: false,
    },
    { text: '1. OVERVIEW & PROSPECTUS SUMMARY', heading: true },
    { text: `Title: ${title}`, heading: false },
  ];

  if (isScholarship) {
    const subCatSummary =
      d.subExamCategories && d.subExamCategories.length > 0
        ? d.subExamCategories.map((c) => c.name).join(', ')
        : d.subSectionName || '-';
    blocks.push(
      { text: `Examination Name: ${d.examName || d.examPreset || '-'}`, heading: false },
      { text: `Sub Exam Categories: ${subCatSummary} | Target Class / Level: ${d.classOrLevel || '-'}`, heading: false },
      { text: `Total Scholarships / Seats: ${d.totalSeats || 0}`, heading: false },
    );
    if (d.subExamCategories && d.subExamCategories.length > 0) {
      blocks.push({ text: 'SUB EXAM CATEGORIES (AGE CRITERIA & QUALIFICATION)', heading: true });
      d.subExamCategories.forEach((cat, idx) => {
        blocks.push({
          text: `${idx + 1}. ${cat.name} | Age Limit: ${cat.minAge} to ${cat.maxAge} Years | Qualification: ${cat.qualification || 'As per norms'}`,
          heading: false,
        });
      });
    }
  } else {
    blocks.push(
      { text: `Department: ${resolveDepartmentLabel(d)} | Job Category: ${d.jobCategory || '-'} | Total Vacancies: ${totalVacancies}`, heading: false },
    );
  }

  if (d.examCities && d.examCities.length > 0) {
    blocks.push(
      { text: 'EXAMINATION CITIES (STATE & CITY)', heading: true },
      {
        text: d.examCities.map((c, idx) => `${idx + 1}. ${c.city}, ${c.state}`).join(' | '),
        heading: false,
      },
    );
  }

  if (d.shortDescription.trim()) {
    blocks.push({ text: `About this ${isScholarship ? 'Examination' : 'Recruitment'}: ${d.shortDescription.trim()}`, heading: false });
  }

  if (!isScholarship && d.posts.length > 0) {
    blocks.push({ text: '2. POST-WISE VACANCY, SALARY & QUALIFICATION DETAILS', heading: true });
    d.posts.forEach((p, idx) => {
      blocks.push({
        text: `${idx + 1}. ${p.postName || 'Post'} | Vacancies: ${p.vacancies || 1} | Salary/Stipend: ${p.salaryOrStipend || 'As per norms'} | Location: ${p.location || '-'} | Qualification: ${p.qualification || '-'}`,
        heading: false,
      });
    });
  }

  blocks.push(
    { text: isScholarship ? '2. IMPORTANT DATES' : '3. IMPORTANT DATES', heading: true },
    {
      text: `Online Registration Starts: ${d.registrationStartDate || 'To be announced'} | Last Date to Apply: ${d.registrationEndDate || 'To be announced'}`,
      heading: false,
    },
    {
      text: `${isScholarship ? 'Examination Date' : 'Exam / Interview Date'}: ${d.examOrInterviewDate || 'To be announced'} | Expected Result Date: ${d.resultDate || 'To be announced'}`,
      heading: false,
    },
    { text: isScholarship ? '3. ELIGIBILITY, AGE CRITERIA & APPLICATION FEE' : '4. ELIGIBILITY, AGE CRITERIA & APPLICATION FEE', heading: true },
    { text: `Eligibility Criteria: ${d.eligibilityCriteria || 'As per organisation guidelines.'}`, heading: false },
    { text: `Age Limit: ${d.minAge} to ${d.maxAge} Years. Relaxation: ${d.ageRelaxationNote || 'As per applicable norms.'}`, heading: false },
    {
      text: `Application Fee: ${d.feeType === 'free' || d.applicationFeeInr <= 0 ? 'FREE (Rs. 0)' : `Rs. ${d.applicationFeeInr}`}${d.categoryFeeNote ? ` (${d.categoryFeeNote})` : ''}`,
      heading: false,
    },
    { text: isScholarship ? '4. ONLINE APPLICATION FORM FIELDS & DOCUMENTS REQUIRED' : '5. ONLINE APPLICATION FORM FIELDS & DOCUMENTS REQUIRED', heading: true },
    {
      text: enabledFields
        .map((f, idx) => `${idx + 1}. ${f.label}${f.required ? ' (Mandatory)' : ' (Optional)'}`)
        .join(' | '),
      heading: false,
    },
  );

  if (d.testColumns.length > 0) {
    const totalMarks = d.testColumns.reduce((sum, c) => sum + (Number(c.maxMarks) || 0), 0);
    const totalDuration = d.testColumns.reduce((sum, c) => sum + (Number(c.durationMinutes) || 0), 0);
    blocks.push(
      { text: isScholarship ? '5. EXAMINATION / TEST PATTERN' : '6. SELECTION PROCESS & TEST STRUCTURE', heading: true },
      ...d.testColumns.map((col, idx) => ({
        text: `${idx + 1}. ${col.sectionName} | Mode: ${col.mode} | Questions: ${col.questionsCount} | Max Marks: ${col.maxMarks} | Passing: ${col.passingMarks} | Duration: ${col.durationMinutes} min | Negative Marking: ${col.negativeMarking}`,
        heading: false,
      })),
      { text: `Total Marks: ${totalMarks} | Total Duration: ${totalDuration} minutes`, heading: false },
    );
  }

  blocks.push(
    { text: 'HOW TO APPLY ONLINE & CANDIDATE INSTRUCTIONS', heading: true },
    { text: `Step 1: Visit the official organisation website: ${applyUrl}`, heading: false },
    { text: `Step 2: Open the "${isScholarship ? 'Scholarship Portal' : 'Recruitment & Careers'}" section and select "${title}".`, heading: false },
    { text: 'Step 3: Fill all required form fields, upload clear documents, pay applicable fee (if any), and download your confirmation slip.', heading: false },
  );

  if (d.instructions.trim()) {
    blocks.push({ text: `Additional Instructions:\n${d.instructions.trim()}`, heading: false });
  }

  blocks.push(
    { text: 'OFFICIAL HELPLINE & VERIFICATION', heading: true },
    {
      text: `Organisation: ${organisationName} | Official Portal: ${applyUrl} | Helpline: ${d.helplinePhone || 'Available on website'} | Email: ${d.helplineEmail || 'Available on website'}`,
      heading: false,
    },
  );

  return blocks;
}
