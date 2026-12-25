export type ExamStepId = 1 | 2 | 3 | 4 | 5 | 6 | 7;

export interface ExamStepMeta {
  id: ExamStepId;
  title: string;
  shortTitle: string;
  subtitle: string;
}

export const EXAM_APPLICATION_STEPS: readonly ExamStepMeta[] = [
  { id: 1, title: 'Personal Details', shortTitle: 'Personal', subtitle: 'Enter your personal details as per official records' },
  { id: 2, title: 'Educational Details', shortTitle: 'Education', subtitle: 'Provide your academic qualification records' },
  { id: 3, title: 'Contact Details', shortTitle: 'Contact', subtitle: 'Mobile, email, and residential address details' },
  { id: 4, title: 'Upload Documents', shortTitle: 'Documents', subtitle: 'Upload clear scans in the required format and size' },
  { id: 5, title: 'Exam Centre Selection', shortTitle: 'Exam Centre', subtitle: 'Choose your preferred examination centres & paper medium' },
  { id: 6, title: 'Declaration', shortTitle: 'Declaration', subtitle: 'Review and accept the examination declaration' },
  { id: 7, title: 'Payment', shortTitle: 'Payment', subtitle: 'Review fee summary and complete submission' },
] as const;

export type DocumentCategoryKey =
  | 'photograph'
  | 'signature'
  | 'tenthMarksheet'
  | 'twelfthMarksheet'
  | 'graduationCert'
  | 'categoryCert'
  | 'domicileCert'
  | 'otherDoc';

export interface UploadedDocFile {
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  dataUrl: string;
  uploadedAt: string;
}

export interface DocumentCategoryConfig {
  key: DocumentCategoryKey;
  label: string;
  required: boolean;
  accept: string;
  allowedMimes: readonly string[];
  formatLabel: string;
  maxBytes: number;
  maxSizeLabel: string;
  hint: string;
}

export const DOCUMENT_CATEGORIES: readonly DocumentCategoryConfig[] = [
  {
    key: 'photograph',
    label: 'Passport Size Photograph',
    required: true,
    accept: '.jpg,.jpeg,.png,image/jpeg,image/png',
    allowedMimes: ['image/jpeg', 'image/png'],
    formatLabel: 'JPG / PNG',
    maxBytes: 2 * 1024 * 1024,
    maxSizeLabel: 'Max 2 MB',
    hint: 'Recent color photo against a light background',
  },
  {
    key: 'signature',
    label: 'Candidate Signature',
    required: true,
    accept: '.jpg,.jpeg,.png,image/jpeg,image/png',
    allowedMimes: ['image/jpeg', 'image/png'],
    formatLabel: 'JPG / PNG',
    maxBytes: 1 * 1024 * 1024,
    maxSizeLabel: 'Max 1 MB',
    hint: 'Clear black/blue ink signature on white paper',
  },
  {
    key: 'tenthMarksheet',
    label: '10th Marksheet / Certificate',
    required: true,
    accept: '.pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png',
    allowedMimes: ['application/pdf', 'image/jpeg', 'image/png'],
    formatLabel: 'PDF / JPG / PNG',
    maxBytes: 2 * 1024 * 1024,
    maxSizeLabel: 'Max 2 MB',
    hint: 'Used for Date of Birth and name verification',
  },
  {
    key: 'twelfthMarksheet',
    label: '12th Marksheet',
    required: false,
    accept: '.pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png',
    allowedMimes: ['application/pdf', 'image/jpeg', 'image/png'],
    formatLabel: 'PDF / JPG / PNG',
    maxBytes: 2 * 1024 * 1024,
    maxSizeLabel: 'Max 2 MB',
    hint: 'Required if 12th qualification is applicable',
  },
  {
    key: 'graduationCert',
    label: 'Graduation Certificate',
    required: false,
    accept: '.pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png',
    allowedMimes: ['application/pdf', 'image/jpeg', 'image/png'],
    formatLabel: 'PDF / JPG / PNG',
    maxBytes: 2 * 1024 * 1024,
    maxSizeLabel: 'Max 2 MB',
    hint: 'Degree or provisional certificate (if applicable)',
  },
  {
    key: 'categoryCert',
    label: 'Category Certificate',
    required: false,
    accept: '.pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png',
    allowedMimes: ['application/pdf', 'image/jpeg', 'image/png'],
    formatLabel: 'PDF / JPG / PNG',
    maxBytes: 2 * 1024 * 1024,
    maxSizeLabel: 'Max 2 MB',
    hint: 'Required for OBC-NCL, SC, ST, or Gen-EWS candidates',
  },
  {
    key: 'domicileCert',
    label: 'Domicile Certificate',
    required: false,
    accept: '.pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png',
    allowedMimes: ['application/pdf', 'image/jpeg', 'image/png'],
    formatLabel: 'PDF / JPG / PNG',
    maxBytes: 2 * 1024 * 1024,
    maxSizeLabel: 'Max 2 MB',
    hint: 'State residence proof (if applicable)',
  },
  {
    key: 'otherDoc',
    label: 'Other Supporting Document',
    required: false,
    accept: '.pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png',
    allowedMimes: ['application/pdf', 'image/jpeg', 'image/png'],
    formatLabel: 'PDF / JPG / PNG',
    maxBytes: 2 * 1024 * 1024,
    maxSizeLabel: 'Max 2 MB',
    hint: 'PwD certificate, ID proof, or other supporting scan',
  },
] as const;

export interface ExamCentreOption {
  code: string;
  name: string;
  state: string;
  district: string;
  city: string;
  address: string;
  availability: 'Available' | 'Filling Fast';
  lat: number;
  lng: number;
}

export const EXAM_CENTRE_CATALOG: readonly ExamCentreOption[] = [
  { code: 'MP-IND-01', name: 'ELTNOY Digital Assessment Hub — Indore', state: 'Madhya Pradesh', district: 'Indore', city: 'Indore', address: 'Plot 14, Vijay Nagar IT Park Road, Indore, MP 452010', availability: 'Available', lat: 22.7533, lng: 75.8937 },
  { code: 'MP-IND-02', name: 'Holkar Science Exam Centre — Indore', state: 'Madhya Pradesh', district: 'Indore', city: 'Indore', address: 'AB Road, Bhawarkua Square, Indore, MP 452001', availability: 'Filling Fast', lat: 22.6926, lng: 75.8676 },
  { code: 'MP-BPL-01', name: 'MP Nagar CBT Examination Centre', state: 'Madhya Pradesh', district: 'Bhopal', city: 'Bhopal', address: 'Zone-II, Maharana Pratap Nagar, Bhopal, MP 462011', availability: 'Available', lat: 23.2313, lng: 77.4326 },
  { code: 'MP-GWL-01', name: 'City Centre Assessment Lab — Gwalior', state: 'Madhya Pradesh', district: 'Gwalior', city: 'Gwalior', address: 'University Road, City Centre, Gwalior, MP 474011', availability: 'Available', lat: 26.2089, lng: 78.1981 },
  { code: 'MP-MRN-01', name: 'Morena District Examination Centre', state: 'Madhya Pradesh', district: 'Morena', city: 'Morena', address: 'MS Road, Near Collectorate, Morena, MP 476001', availability: 'Available', lat: 26.4947, lng: 77.9940 },
  { code: 'MP-UJN-01', name: 'Vikram Digital Test Centre — Ujjain', state: 'Madhya Pradesh', district: 'Ujjain', city: 'Ujjain', address: 'Freeganj Commercial Complex, Ujjain, MP 456010', availability: 'Available', lat: 23.1793, lng: 75.7849 },
  { code: 'MP-JBP-01', name: 'Civil Lines CBT Centre — Jabalpur', state: 'Madhya Pradesh', district: 'Jabalpur', city: 'Jabalpur', address: 'South Civil Lines, Jabalpur, MP 482001', availability: 'Available', lat: 23.1686, lng: 79.9339 },
  { code: 'DL-NDL-01', name: 'ELTNOY National Testing Hub — New Delhi', state: 'Delhi', district: 'New Delhi', city: 'New Delhi', address: 'Sector 18, Organisational Area, Dwarka, New Delhi 110075', availability: 'Filling Fast', lat: 28.5921, lng: 77.0460 },
  { code: 'UP-NOI-01', name: 'Sector 62 Digital Exam Zone — Noida', state: 'Uttar Pradesh', district: 'Gautam Buddha Nagar', city: 'Noida / Greater Noida', address: 'C-56, Organisational Area, Sector 62, Noida, UP 201309', availability: 'Available', lat: 28.6279, lng: 77.3649 },
  { code: 'UP-LKO-01', name: 'Gomti Nagar Assessment Centre — Lucknow', state: 'Uttar Pradesh', district: 'Lucknow', city: 'Lucknow', address: 'Vibhuti Khand, Gomti Nagar, Lucknow, UP 226010', availability: 'Available', lat: 26.8669, lng: 81.0020 },
  { code: 'RJ-JPR-01', name: 'Sitapura Digital Examination Centre — Jaipur', state: 'Rajasthan', district: 'Jaipur', city: 'Jaipur', address: 'RIICO Organisational Area, Sitapura, Jaipur, RJ 302022', availability: 'Available', lat: 26.7825, lng: 75.8290 },
  { code: 'MH-MUM-01', name: 'Powai Assessment Campus — Mumbai', state: 'Maharashtra', district: 'Mumbai Suburban', city: 'Mumbai', address: 'Hiranandani Business Park, Powai, Mumbai, MH 400076', availability: 'Filling Fast', lat: 19.1197, lng: 72.9051 },
  { code: 'MH-PUN-01', name: 'Hinjewadi Digital Test Lab — Pune', state: 'Maharashtra', district: 'Pune', city: 'Pune', address: 'Phase 1, Rajiv Gandhi Infotech Park, Pune, MH 411057', availability: 'Available', lat: 18.5913, lng: 73.7389 },
  { code: 'KA-BLR-01', name: 'Electronic City CBT Hub — Bengaluru', state: 'Karnataka', district: 'Bengaluru Urban', city: 'Bengaluru', address: 'Hosur Road, Electronic City Phase 1, Bengaluru, KA 560100', availability: 'Available', lat: 12.8452, lng: 77.6602 },
  { code: 'TS-HYD-01', name: 'HITEC City Digital Exam Centre — Hyderabad', state: 'Telangana', district: 'Hyderabad', city: 'Hyderabad', address: 'Madhapur, HITEC City, Hyderabad, TS 500081', availability: 'Available', lat: 17.4435, lng: 78.3772 },
  { code: 'WB-KOL-01', name: 'Salt Lake Sector V Test Centre — Kolkata', state: 'West Bengal', district: 'North 24 Parganas', city: 'Kolkata', address: 'Block EP & GP, Sector V, Salt Lake, Kolkata, WB 700091', availability: 'Available', lat: 22.5726, lng: 88.4310 },
  { code: 'TN-CHN-01', name: 'OMR Digital Assessment Centre — Chennai', state: 'Tamil Nadu', district: 'Chennai', city: 'Chennai', address: 'Thoraipakkam, Old Mahabalipuram Road, Chennai, TN 600097', availability: 'Available', lat: 12.9369, lng: 80.2366 },
  { code: 'BR-PAT-01', name: 'Patliputra Examination Hub — Patna', state: 'Bihar', district: 'Patna', city: 'Patna', address: 'Patliputra Industrial Area, Patna, BR 800013', availability: 'Available', lat: 25.6279, lng: 85.1072 },
  { code: 'JH-RNC-01', name: 'Govt. Exam Centre — Ranchi', state: 'Jharkhand', district: 'Ranchi', city: 'Ranchi', address: 'Kanke Road, Organisational Campus, Ranchi, JH 834001', availability: 'Available', lat: 23.3847, lng: 85.3189 },
] as const;

export const INDIAN_STATES_LIST = [
  'Andhra Pradesh',
  'Assam',
  'Bihar',
  'Chandigarh',
  'Chhattisgarh',
  'Delhi',
  'Goa',
  'Gujarat',
  'Haryana',
  'Himachal Pradesh',
  'Jammu & Kashmir',
  'Jharkhand',
  'Karnataka',
  'Kerala',
  'Madhya Pradesh',
  'Maharashtra',
  'Odisha',
  'Punjab',
  'Rajasthan',
  'Tamil Nadu',
  'Telangana',
  'Uttar Pradesh',
  'Uttarakhand',
  'West Bengal',
] as const;

export const PAPER_LANGUAGES = [
  'English',
  'Hindi',
  'Marathi',
  'Bengali',
  'Kannada',
  'Regional Bilingual',
] as const;

export interface ExamApplicationFormData {
  // Step 1: Personal Details
  candidateName: string;
  dateOfBirth: string;
  gender: 'Male' | 'Female' | 'Other' | '';
  category: 'General' | 'OBC-NCL' | 'SC' | 'ST' | 'Gen-EWS' | '';
  subCategory: string;
  nationality: string;
  fatherName: string;
  motherName: string;
  idType: 'Aadhaar Card' | 'PAN Card' | 'Passport' | 'Voter ID' | 'Driving License' | 'School / College ID' | '';
  idNumber: string;

  // Step 2: Educational Details
  tenthBoard: string;
  tenthRollNumber: string;
  tenthPassingYear: string;
  tenthPercentage: string;

  hasTwelfth: boolean;
  twelfthBoard: string;
  twelfthRollNumber: string;
  twelfthPassingYear: string;
  twelfthPercentage: string;
  twelfthStream: string;

  hasGraduation: boolean;
  graduationDegree: string;
  graduationUniversity: string;
  graduationPassingYear: string;
  graduationPercentage: string;

  // Step 3: Contact Details
  phone: string;
  mobileVerified: boolean;
  email: string;
  emailVerified: boolean;
  state: string;
  district: string;
  city: string;
  pinCode: string;
  permanentAddress: string;
  sameAsPermanent: boolean;
  correspondenceAddress: string;

  // Step 4: Upload Documents
  documents: Partial<Record<DocumentCategoryKey, UploadedDocFile>>;

  // Step 5: Exam Centre Selection
  centreStateFilter: string;
  centreDistrictFilter: string;
  firstCentreCode: string;
  firstCityPreference: string;
  secondCentreCode: string;
  secondCityPreference: string;
  languageMedium: string;

  // Step 6: Declaration
  declarationAccepted: boolean;

  // Step 7: Payment
  paymentMethod: 'razorpay' | 'upi' | 'card' | 'netbanking';
  utrNumber: string;
}

export type FieldErrors = Record<string, string>;

export interface ExamReceipt {
  id: string;
  applicationNumber: string;
  examCode: string;
  examName: string;
  status: string;
  feeLabel: string;
  emailDelivery?: string;
  pdfBase64?: string;
  createdAt?: string;
}

export const INITIAL_FORM_DATA: ExamApplicationFormData = {
  candidateName: '',
  dateOfBirth: '',
  gender: '',
  category: '',
  subCategory: '',
  nationality: 'Indian',
  fatherName: '',
  motherName: '',
  idType: 'Aadhaar Card',
  idNumber: '',

  tenthBoard: '',
  tenthRollNumber: '',
  tenthPassingYear: '',
  tenthPercentage: '',

  hasTwelfth: false,
  twelfthBoard: '',
  twelfthRollNumber: '',
  twelfthPassingYear: '',
  twelfthPercentage: '',
  twelfthStream: 'Science',

  hasGraduation: false,
  graduationDegree: '',
  graduationUniversity: '',
  graduationPassingYear: '',
  graduationPercentage: '',

  phone: '',
  mobileVerified: false,
  email: '',
  emailVerified: false,
  state: 'Madhya Pradesh',
  district: '',
  city: '',
  pinCode: '',
  permanentAddress: '',
  sameAsPermanent: true,
  correspondenceAddress: '',

  documents: {},

  centreStateFilter: 'Madhya Pradesh',
  centreDistrictFilter: '',
  firstCentreCode: 'MP-IND-01',
  firstCityPreference: 'Indore',
  secondCentreCode: 'MP-BPL-01',
  secondCityPreference: 'Bhopal',
  languageMedium: 'English',

  declarationAccepted: false,

  paymentMethod: 'upi',
  utrNumber: '',
};

export function validateStep(
  step: ExamStepId,
  data: ExamApplicationFormData,
  isPaidExam: boolean,
): FieldErrors {
  const errors: FieldErrors = {};

  if (step === 1) {
    if (data.candidateName.trim().length < 2) errors.candidateName = 'Applicant full name is required (min 2 characters).';
    if (!/^\d{4}-\d{2}-\d{2}$/.test(data.dateOfBirth)) errors.dateOfBirth = 'Valid date of birth is required.';
    if (!data.gender) errors.gender = 'Please select gender.';
    if (!data.category) errors.category = 'Please select category.';
    if (data.nationality.trim().length < 2) errors.nationality = 'Nationality is required.';
    if (data.fatherName.trim().length < 2) errors.fatherName = "Father's / Guardian's name is required.";
    if (data.motherName.trim().length < 2) errors.motherName = "Mother's name is required.";
    if (!data.idType) errors.idType = 'Select an identification type.';
    if (data.idNumber.trim().length < 4) errors.idNumber = 'Enter a valid identification number.';
  }

  if (step === 2) {
    if (data.tenthBoard.trim().length < 2) errors.tenthBoard = '10th Board name is required.';
    if (data.tenthRollNumber.trim().length < 2) errors.tenthRollNumber = '10th Roll number is required.';
    if (!/^(19|20)\d{2}$/.test(data.tenthPassingYear.trim())) errors.tenthPassingYear = 'Enter a valid 4-digit passing year.';
    if (!data.tenthPercentage.trim()) errors.tenthPercentage = 'Enter 10th percentage or CGPA.';

    if (data.hasTwelfth) {
      if (data.twelfthBoard.trim().length < 2) errors.twelfthBoard = '12th Board name is required.';
      if (data.twelfthRollNumber.trim().length < 2) errors.twelfthRollNumber = '12th Roll number is required.';
      if (!/^(19|20)\d{2}$/.test(data.twelfthPassingYear.trim())) errors.twelfthPassingYear = 'Enter a valid 4-digit passing year.';
      if (!data.twelfthPercentage.trim()) errors.twelfthPercentage = 'Enter 12th percentage or CGPA.';
    }

    if (data.hasGraduation) {
      if (data.graduationDegree.trim().length < 2) errors.graduationDegree = 'Degree name is required.';
      if (data.graduationUniversity.trim().length < 2) errors.graduationUniversity = 'University name is required.';
      if (!/^(19|20)\d{2}$/.test(data.graduationPassingYear.trim())) errors.graduationPassingYear = 'Enter a valid 4-digit passing year.';
      if (!data.graduationPercentage.trim()) errors.graduationPercentage = 'Enter graduation percentage or CGPA.';
    }
  }

  if (step === 3) {
    const cleanPhone = data.phone.replace(/\D/g, '');
    if (cleanPhone.length !== 10) errors.phone = 'Enter a valid 10-digit mobile number.';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.email.trim())) errors.email = 'Enter a valid email address.';
    if (!data.state.trim()) errors.state = 'Please select your state.';
    if (data.district.trim().length < 2) errors.district = 'District is required.';
    if (data.city.trim().length < 2) errors.city = 'City / Town is required.';
    if (!/^\d{6}$/.test(data.pinCode.trim())) errors.pinCode = 'Enter a valid 6-digit PIN code.';
    if (data.permanentAddress.trim().length < 8) errors.permanentAddress = 'Enter your full permanent address (min 8 characters).';
    if (!data.sameAsPermanent && data.correspondenceAddress.trim().length < 8) {
      errors.correspondenceAddress = 'Enter your correspondence address (min 8 characters).';
    }
  }

  if (step === 4) {
    if (!data.documents.photograph) errors.photograph = 'Passport size photograph is required.';
    if (!data.documents.signature) errors.signature = 'Candidate signature is required.';
    if (!data.documents.tenthMarksheet) errors.tenthMarksheet = '10th marksheet / certificate is required.';
  }

  if (step === 5) {
    if (!data.firstCityPreference.trim()) errors.firstCityPreference = 'Select your 1st choice exam centre.';
    if (!data.secondCityPreference.trim()) errors.secondCityPreference = 'Select your 2nd choice exam centre.';
    if (!data.languageMedium.trim()) errors.languageMedium = 'Select question paper language.';
  }

  if (step === 6) {
    if (!data.declarationAccepted) errors.declarationAccepted = 'You must read and agree to the declaration to proceed.';
  }

  if (step === 7 && isPaidExam && data.paymentMethod !== 'razorpay') {
    const utrClean = data.utrNumber.trim();
    if (!/^[A-Za-z0-9]{6,40}$/.test(utrClean)) {
      errors.utrNumber = 'Scan the UPI QR code and enter a valid 6–40 character UPI UTR / Transaction ID.';
    }
  }

  return errors;
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function generateDraftId(examCode: string): string {
  const year = new Date().getFullYear();
  const suffix = Math.random().toString(36).slice(2, 8).toUpperCase();
  return `DFT-${examCode.slice(0, 4).toUpperCase()}-${year}-${suffix}`;
}
