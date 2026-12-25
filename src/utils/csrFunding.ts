// Shared types, constants, budget calculator, and AI CSR Project Report generator
// for the ELTNOY 9-Step CSR Funding Application Form.

export type CsrApplicationStatus =
  | 'draft'
  | 'submitted'
  | 'under_review'
  | 'forwarded_to_csr'
  | 'approved'
  | 'changes_requested';

export interface CsrBudgetItem {
  id: string;
  category: string;
  description: string;
  quantity: number;
  unitCostInr: number;
}

export interface CsrPreviousProject {
  id: string;
  projectTitle: string;
  fundingAgency: string;
  year: string;
  amountInr: number;
  impactSummary: string;
}

export interface CsrChecklistDoc {
  key: string;
  label: string;
  required: boolean;
  attached: boolean;
  fileName: string;
  fileSizeBytes: number;
  uploadedAt: string | null;
}

export interface CsrFundingFormData {
  // Step 1: Organisation Details
  organisationName: string;
  registrationType: 'Trust' | 'Society' | 'Section 8 Company' | 'Other';
  registrationNumber: string;
  registrationDate: string;
  panNumber: string;
  csr1Number: string;
  darpanId: string;
  has12A: boolean;
  has80G: boolean;
  hasFcra: boolean;
  state: string;
  city: string;
  address: string;
  website: string;

  // Step 2: Management Details
  chairmanName: string;
  directorName: string;
  treasurerName: string;
  authorisedRepresentative: string;
  designation: string;
  contactNumber: string;
  emailAddress: string;
  totalEmployees: number;
  totalVolunteers: number;
  yearsOfExperience: number;

  // Step 3: Project Details
  projectTitle: string;
  focusSector: string;
  projectLocation: string;
  durationMonths: number;
  targetBeneficiaries: number;
  targetCsrCompanies: string;
  problemStatement: string;
  objectives: string;
  expectedImpact: string;

  // Step 4: Project Budget
  budgetItems: CsrBudgetItem[];
  ownContributionInr: number;

  // Step 5: Previous Experience
  previousProjects: CsrPreviousProject[];
  keyAchievements: string;

  // Step 6: Bank Details
  bankAccountHolder: string;
  bankName: string;
  bankBranch: string;
  accountNumber: string;
  ifscCode: string;
  accountType: 'Savings' | 'Current' | 'FCRA Dedicated';

  // Step 7: Monitoring & Evaluation
  keyMilestones: string;
  reportingFrequency: 'Monthly' | 'Quarterly' | 'Half-Yearly' | 'Annual';
  auditMechanism: string;
  impactMeasurementMethod: string;
  fieldVerificationPlan: string;

  // Step 8: Document Checklist
  documents: CsrChecklistDoc[];

  // Step 9: Review & Declaration
  aiProjectReport: string;
  declarationAccepted: boolean;
  signatoryName: string;
  signatoryPlace: string;
}

export interface CsrFundingApplicationRecord {
  id: string;
  referenceCode: string;
  status: CsrApplicationStatus;
  currentStep: number;
  data: CsrFundingFormData;
  totalBudgetInr: number;
  csrRequestedInr: number;
  adminNote: string;
  createdAt: string;
  updatedAt: string;
  submittedAt: string | null;
}

export const CSR_STEPS = [
  { step: 1, label: 'Organisation Details', short: 'Organisation' },
  { step: 2, label: 'Management Details', short: 'Management' },
  { step: 3, label: 'Project Details', short: 'Project' },
  { step: 4, label: 'Project Budget', short: 'Budget' },
  { step: 5, label: 'Previous Experience', short: 'Experience' },
  { step: 6, label: 'Bank Details', short: 'Bank' },
  { step: 7, label: 'Monitoring & Evaluation', short: 'M&E' },
  { step: 8, label: 'Document Checklist', short: 'Documents' },
  { step: 9, label: 'Review & Declaration', short: 'Review' },
] as const;

export const CSR_FOCUS_SECTORS = [
  'Education (शिक्षा)',
  'Health (स्वास्थ्य)',
  'Women Empowerment (महिला सशक्तिकरण)',
  'Child Welfare (बाल कल्याण)',
  'Rural Development (ग्रामीण विकास)',
  'Skill Development (कौशल विकास)',
  'Food & Nutrition Support (पोषण एवं खाद्य सहायता)',
  'Emergency & Disaster Relief (आपदा राहत)',
  'Environment & Sustainability (पर्यावरण)',
] as const;

export const CSR_SUGGESTED_COMPANIES = [
  'Tata Group CSR / Tata Trusts',
  'Reliance Foundation',
  'HDFC Bank Parivartan',
  'Infosys Foundation',
  'ITC Mission Sunehra Kal',
  'Wipro Cares',
  'NTPC / ONGC / IOCL PSU CSR',
  'Adani Foundation',
  'Mahindra CSR',
] as const;

export const DEFAULT_CSR_DOCUMENTS: CsrChecklistDoc[] = [
  { key: 'reg_cert', label: 'NGO Registration Certificate (Trust Deed / Society / Sec 8)', required: true, attached: false, fileName: '', fileSizeBytes: 0, uploadedAt: null },
  { key: 'cert_12a', label: '12A Registration Certificate', required: true, attached: false, fileName: '', fileSizeBytes: 0, uploadedAt: null },
  { key: 'cert_80g', label: '80G Tax Exemption Certificate', required: true, attached: false, fileName: '', fileSizeBytes: 0, uploadedAt: null },
  { key: 'cert_csr1', label: 'MCA Form CSR-1 Registration', required: true, attached: false, fileName: '', fileSizeBytes: 0, uploadedAt: null },
  { key: 'pan_card', label: 'Organisation PAN Card', required: true, attached: false, fileName: '', fileSizeBytes: 0, uploadedAt: null },
  { key: 'audited_3yr', label: 'Last 3 Years Audited Financial Statements & ITR', required: true, attached: false, fileName: '', fileSizeBytes: 0, uploadedAt: null },
  { key: 'annual_report', label: 'Latest Annual Activity Report', required: false, attached: false, fileName: '', fileSizeBytes: 0, uploadedAt: null },
  { key: 'cancelled_cheque', label: 'Bank Cancelled Cheque / Bank Mandate', required: true, attached: false, fileName: '', fileSizeBytes: 0, uploadedAt: null },
];

export const CSR_STATUS_META: Record<CsrApplicationStatus, { label: string; badgeClass: string }> = {
  draft: { label: 'Draft', badgeClass: 'bg-slate-100 text-slate-700 border-slate-200' },
  submitted: { label: 'Submitted', badgeClass: 'bg-blue-50 text-blue-800 border-blue-200' },
  under_review: { label: 'Under Review', badgeClass: 'bg-amber-50 text-amber-800 border-amber-200' },
  forwarded_to_csr: { label: 'Forwarded to CSR Companies', badgeClass: 'bg-indigo-50 text-indigo-800 border-indigo-200' },
  approved: { label: 'Approved', badgeClass: 'bg-emerald-50 text-emerald-800 border-emerald-200' },
  changes_requested: { label: 'Changes Requested', badgeClass: 'bg-rose-50 text-rose-800 border-rose-200' },
};

export function createDefaultCsrFormData(orgName = ''): CsrFundingFormData {
  return {
    organisationName: orgName,
    registrationType: 'Trust',
    registrationNumber: '',
    registrationDate: '',
    panNumber: '',
    csr1Number: '',
    darpanId: '',
    has12A: true,
    has80G: true,
    hasFcra: false,
    state: '',
    city: '',
    address: '',
    website: '',

    chairmanName: '',
    directorName: '',
    treasurerName: '',
    authorisedRepresentative: '',
    designation: '',
    contactNumber: '',
    emailAddress: '',
    totalEmployees: 0,
    totalVolunteers: 0,
    yearsOfExperience: 0,

    projectTitle: '',
    focusSector: CSR_FOCUS_SECTORS[0],
    projectLocation: '',
    durationMonths: 12,
    targetBeneficiaries: 500,
    targetCsrCompanies: '',
    problemStatement: '',
    objectives: '',
    expectedImpact: '',

    budgetItems: [
      { id: 'b-1', category: 'Program Delivery', description: 'Field training, kits & beneficiary support', quantity: 12, unitCostInr: 25000 },
      { id: 'b-2', category: 'Human Resources', description: 'Project coordinator & field mobilisers', quantity: 12, unitCostInr: 20000 },
      { id: 'b-3', category: 'Monitoring & Admin', description: 'M&E visits, documentation & reporting (<=5%)', quantity: 1, unitCostInr: 25000 },
    ],
    ownContributionInr: 0,

    previousProjects: [],
    keyAchievements: '',

    bankAccountHolder: orgName,
    bankName: '',
    bankBranch: '',
    accountNumber: '',
    ifscCode: '',
    accountType: 'Current',

    keyMilestones: 'Baseline survey (Month 1-2), Beneficiary onboarding & delivery (Month 3-9), Impact assessment & CSR utilisation certificate (Month 10-12).',
    reportingFrequency: 'Quarterly',
    auditMechanism: 'Independent Chartered Accountant statutory audit with Form 10B and Utilization Certificate (UC).',
    impactMeasurementMethod: 'Pre/post beneficiary surveys, geo-tagged field photographs, attendance logs, and outcome KPIs.',
    fieldVerificationPlan: 'Quarterly donor/CSR partner site visits and real-time ELTNOY dashboard reporting.',

    documents: DEFAULT_CSR_DOCUMENTS.map((d) => ({ ...d })),

    aiProjectReport: '',
    declarationAccepted: false,
    signatoryName: '',
    signatoryPlace: '',
  };
}

export function computeCsrBudgetSummary(items: CsrBudgetItem[], ownContributionInr: number): {
  totalBudgetInr: number;
  ownContributionInr: number;
  csrRequestedInr: number;
} {
  const safeOwn = Math.max(0, Math.round(Number(ownContributionInr) || 0));
  const totalBudgetInr = items.reduce((sum, item) => {
    const qty = Math.max(0, Number(item.quantity) || 0);
    const unit = Math.max(0, Number(item.unitCostInr) || 0);
    return sum + Math.round(qty * unit);
  }, 0);
  const csrRequestedInr = Math.max(0, totalBudgetInr - safeOwn);
  return { totalBudgetInr, ownContributionInr: safeOwn, csrRequestedInr };
}

export function computeStepProgressPercent(step: number): number {
  const clamped = Math.min(9, Math.max(1, Math.round(step)));
  return Math.round((clamped / 9) * 100);
}

export function maskAccountNumber(accountNumber: string): string {
  const clean = accountNumber.replace(/\s+/g, '');
  if (clean.length <= 4) return clean ? '••••' : '—';
  return `${'•'.repeat(Math.max(4, clean.length - 4))}${clean.slice(-4)}`;
}

export function generateAiCsrProjectReport(data: CsrFundingFormData): string {
  const budget = computeCsrBudgetSummary(data.budgetItems, data.ownContributionInr);
  const complianceTags = [
    data.has12A ? '12A Certified' : null,
    data.has80G ? '80G Certified' : null,
    data.csr1Number ? `CSR-1 (${data.csr1Number})` : null,
    data.hasFcra ? 'FCRA Registered' : null,
  ].filter(Boolean).join(' · ') || 'Registered Non-Profit';

  const lines = [
    `CSR PROJECT PROPOSAL REPORT`,
    `Prepared via ELTNOY CSR Funding Portal`,
    ``,
    `1. EXECUTIVE SUMMARY`,
    `${data.organisationName || 'Applicant Organisation'} (${data.registrationType}, Reg. No: ${data.registrationNumber || 'Pending'}) submits the project "${data.projectTitle || 'Community Development Initiative'}" under the ${data.focusSector} sector in ${data.projectLocation || data.city || 'India'}.`,
    `Compliance Status: ${complianceTags} | Experience: ${data.yearsOfExperience || 0} years | Team: ${data.totalEmployees || 0} staff & ${data.totalVolunteers || 0} volunteers.`,
    ``,
    `2. NEED & PROBLEM STATEMENT`,
    data.problemStatement.trim() || 'Addresses critical grassroots community gaps through structured, measurable, and transparent intervention.',
    ``,
    `3. PROJECT OBJECTIVES & TARGET IMPACT`,
    `Duration: ${data.durationMonths || 12} months | Target Beneficiaries: ${data.targetBeneficiaries || 0}`,
    data.objectives.trim() || 'Deliver measurable improvements in beneficiary outcomes with quarterly milestone tracking.',
    data.expectedImpact.trim() ? `Expected Impact: ${data.expectedImpact.trim()}` : '',
    ``,
    `4. FINANCIAL SUMMARY (SCHEDULE VII CSR ALIGNED)`,
    `Total Project Outlay: Rs. ${budget.totalBudgetInr.toLocaleString('en-IN')}`,
    `Organisation Contribution: Rs. ${budget.ownContributionInr.toLocaleString('en-IN')}`,
    `CSR Funding Requested: Rs. ${budget.csrRequestedInr.toLocaleString('en-IN')}`,
    ...(data.targetCsrCompanies.trim() ? [`Target CSR Partners: ${data.targetCsrCompanies.trim()}`] : []),
    ``,
    `5. GOVERNANCE, MONITORING & AUDIT`,
    `Leadership: Chairman/President - ${data.chairmanName || 'N/A'}, Director/Secretary - ${data.directorName || 'N/A'}, Authorised Rep - ${data.authorisedRepresentative || 'N/A'} (${data.designation || 'Authorised Signatory'}).`,
    `Reporting Cadence: ${data.reportingFrequency} | Audit: ${data.auditMechanism}`,
    `M&E Plan: ${data.impactMeasurementMethod}`,
  ].filter((line) => line !== undefined);

  return lines.join('\n');
}
