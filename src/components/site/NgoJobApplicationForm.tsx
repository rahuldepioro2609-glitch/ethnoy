import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Award,
  Briefcase,
  Building2,
  Calendar,
  CreditCard,
  FileText,
  GraduationCap,
  Home,
  IdCard,
  Image as ImageIcon,
  Loader2,
  Mail,
  MapPin,
  PenTool,
  Phone,
  Printer,
  QrCode,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Trash2,
  Upload,
  User,
  Users,
} from 'lucide-react';
import { getRegisteredRazorpayHost, openNgoRazorpayCheckout, type NgoRazorpayConfig } from '../../utils/razorpayCheckout';
import { getBlocksForDistrict, getDistrictsForState } from '../../utils/indiaDistrictsBlocks';
import { generateQrSvgMarkup } from '../../utils/qrCode';
import { buildUpiUri, isValidUtr } from '../../utils/subscription';
import {
  NgoJobApplicationReceiptSheet,
  printJobApplicationForm,
  type JobApplicationReceipt,
} from './NgoJobApplicationReceiptSheet';

export type JobPostOption = 'District Coordinator' | 'Block Coordinator';
export type JobCategoryOption = 'General' | 'OBC-NCL' | 'SC' | 'ST' | 'Gen-EWS';
export type DiplomaItiOption = 'None' | 'ITI' | 'Polytechnic' | 'Diploma' | 'Other';
export type ExperienceCategoryOption = 'Fresher' | 'Less than 1 Year' | '1-2 Years' | '2-5 Years' | '5+ Years';

interface UploadedFileAsset {
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  dataUrl: string;
}

interface NgoJobApplicationFormProps {
  title: string;
  deadline?: string;
  siteSlug?: string;
  preview?: boolean;
  organizationName: string;
  organizationLogoUrl?: string | null;
  organizationTagline?: string;
  organizationAddress?: string;
  organizationRegCode?: string;
  brandingRemoved?: boolean;
  paymentGateway?: { upiId: string; upiPayeeName: string };
  razorpayConfig?: NgoRazorpayConfig;
  customFeeInr?: number;
  onClose: () => void;
}

const INDIAN_STATES = [
  'Madhya Pradesh', 'Uttar Pradesh', 'Rajasthan', 'Maharashtra', 'Delhi',
  'Bihar', 'Gujarat', 'Haryana', 'Chhattisgarh', 'Karnataka', 'West Bengal',
  'Tamil Nadu', 'Telangana', 'Andhra Pradesh', 'Jharkhand', 'Odisha',
  'Punjab', 'Uttarakhand', 'Himachal Pradesh', 'Assam', 'Kerala', 'Goa',
  'Jammu & Kashmir', 'Chandigarh', 'Other',
];

const JOB_POSTS: Array<{ value: JobPostOption; subtitle: string }> = [
  { value: 'District Coordinator', subtitle: 'District-level program operations, supervision & reporting' },
  { value: 'Block Coordinator', subtitle: 'Block/Tehsil field coordination, outreach & camps' },
];

const JOB_CATEGORIES: Array<{ value: JobCategoryOption; label: string; feeInr: number }> = [
  { value: 'General', label: 'General (UR)', feeInr: 400 },
  { value: 'OBC-NCL', label: 'OBC / OBC-NCL', feeInr: 400 },
  { value: 'Gen-EWS', label: 'EWS / Gen-EWS', feeInr: 400 },
  { value: 'SC', label: 'SC', feeInr: 350 },
  { value: 'ST', label: 'ST', feeInr: 350 },
];

const DIPLOMA_ITI_OPTIONS: Array<{ value: DiplomaItiOption; label: string }> = [
  { value: 'None', label: 'None / Not Applicable' },
  { value: 'ITI', label: 'ITI (Industrial Training Organisation)' },
  { value: 'Polytechnic', label: 'Polytechnic Diploma' },
  { value: 'Diploma', label: 'Diploma / PGDCA / DCA / Other Diploma' },
  { value: 'Other', label: 'Other Technical Certificate' },
];

const EXPERIENCE_CATEGORIES: ExperienceCategoryOption[] = [
  'Fresher',
  'Less than 1 Year',
  '1-2 Years',
  '2-5 Years',
  '5+ Years',
];

function computeFeeInr(category: JobCategoryOption | '', customFeeInr?: number): number {
  if (typeof customFeeInr === 'number' && Number.isFinite(customFeeInr) && customFeeInr >= 0) {
    return Math.round(customFeeInr);
  }
  if (category === 'SC' || category === 'ST') return 350;
  return 400;
}

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') resolve(reader.result);
      else reject(new Error('Could not read file.'));
    };
    reader.onerror = () => reject(new Error('Could not read file.'));
    reader.readAsDataURL(file);
  });
}

export const NgoJobApplicationForm: React.FC<NgoJobApplicationFormProps> = ({
  title,
  deadline,
  siteSlug,
  preview = false,
  organizationName,
  organizationLogoUrl,
  organizationTagline,
  organizationAddress,
  organizationRegCode,
  brandingRemoved = false,
  paymentGateway,
  razorpayConfig,
  customFeeInr,
  onClose,
}) => {
  const [jobPost, setJobPost] = useState<JobPostOption>('District Coordinator');
  const [fullName, setFullName] = useState('');
  const [gender, setGender] = useState<'Male' | 'Female' | 'Other' | ''>('');
  const [dateOfBirth, setDateOfBirth] = useState('');
  const [mobile, setMobile] = useState('');
  const [alternateMobile, setAlternateMobile] = useState('');
  const [email, setEmail] = useState('');
  const [aadhaarNumber, setAadhaarNumber] = useState('');
  const [fatherName, setFatherName] = useState('');
  const [motherName, setMotherName] = useState('');
  const [category, setCategory] = useState<JobCategoryOption | ''>('');

  // Education & Experience
  const [tenthMarks, setTenthMarks] = useState('');
  const [tenthBoard, setTenthBoard] = useState('');
  const [tenthPassingYear, setTenthPassingYear] = useState('');
  const [twelfthMarks, setTwelfthMarks] = useState('');
  const [twelfthBoard, setTwelfthBoard] = useState('');
  const [twelfthPassingYear, setTwelfthPassingYear] = useState('');
  const [ugDegree, setUgDegree] = useState('');
  const [ugUniversity, setUgUniversity] = useState('');
  const [ugPassingYear, setUgPassingYear] = useState('');
  const [ugMarks, setUgMarks] = useState('');
  const [pgDegree, setPgDegree] = useState('');
  const [pgUniversity, setPgUniversity] = useState('');
  const [pgPassingYear, setPgPassingYear] = useState('');
  const [pgMarks, setPgMarks] = useState('');
  const [diplomaItiType, setDiplomaItiType] = useState<DiplomaItiOption>('None');
  const [diplomaItiDetails, setDiplomaItiDetails] = useState('');
  const [diplomaItiBoard, setDiplomaItiBoard] = useState('');
  const [diplomaItiPassingYear, setDiplomaItiPassingYear] = useState('');
  const [qualification, setQualification] = useState('');
  const [experienceCategory, setExperienceCategory] = useState<ExperienceCategoryOption | ''>('');
  const [experience, setExperience] = useState('');

  // Present Address (State, All Districts & Blocks)
  const [stateName, setStateName] = useState('Madhya Pradesh');
  const [districtSelect, setDistrictSelect] = useState('');
  const [customDistrict, setCustomDistrict] = useState('');
  const [blockSelect, setBlockSelect] = useState('');
  const [customBlock, setCustomBlock] = useState('');
  const [city, setCity] = useState('');
  const [pinCode, setPinCode] = useState('');
  const [address, setAddress] = useState('');

  // Documents & Payment
  const [photoAsset, setPhotoAsset] = useState<UploadedFileAsset | null>(null);
  const [signatureAsset, setSignatureAsset] = useState<UploadedFileAsset | null>(null);
  const [resumeAsset, setResumeAsset] = useState<UploadedFileAsset | null>(null);
  const [utrNumber, setUtrNumber] = useState('');
  const [copiedUpi, setCopiedUpi] = useState(false);
  const [declarationAccepted, setDeclarationAccepted] = useState(false);

  const [error, setError] = useState<string | null>(null);
  const [docErrors, setDocErrors] = useState<{ photo?: string; signature?: string; resume?: string }>({});
  const [busy, setBusy] = useState(false);
  const [receipt, setReceipt] = useState<JobApplicationReceipt | null>(null);

  const photoInputRef = useRef<HTMLInputElement | null>(null);
  const signatureInputRef = useRef<HTMLInputElement | null>(null);
  const resumeInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (preview || typeof window === 'undefined' || !siteSlug) return;
    const registeredHost = getRegisteredRazorpayHost(siteSlug);
    const currentHost = window.location.hostname.toLowerCase();
    if (registeredHost && (currentHost === 'eltnoy.com' || currentHost === 'www.eltnoy.com')) {
      const target = new URL(window.location.href);
      target.protocol = 'https:';
      target.hostname = `www.${registeredHost}`;
      target.pathname = '/';
      target.search = '?page=apply-job&openJobForm=1';
      window.location.assign(target.toString());
    }
  }, [preview, siteSlug]);

  useEffect(() => {
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, []);

  const availableDistricts = useMemo(() => getDistrictsForState(stateName), [stateName]);
  const resolvedDistrict = districtSelect === '__OTHER__' || availableDistricts.length === 0
    ? customDistrict.trim()
    : districtSelect;

  const availableBlocks = useMemo(
    () => (districtSelect && districtSelect !== '__OTHER__' ? getBlocksForDistrict(stateName, districtSelect) : []),
    [stateName, districtSelect],
  );
  const resolvedBlock = blockSelect === '__OTHER__' || availableBlocks.length === 0
    ? customBlock.trim()
    : blockSelect;

  const hasCustomFee = typeof customFeeInr === 'number' && Number.isFinite(customFeeInr) && customFeeInr >= 0;
  const feeInr = computeFeeInr(category, customFeeInr);
  const feePaise = feeInr * 100;
  const activeUpiId = paymentGateway?.upiId || '';
  const activePayee = paymentGateway?.upiPayeeName || organizationName;

  const upiUri = useMemo(() => {
    if (!activeUpiId) return '';
    return buildUpiUri({
      upiId: activeUpiId,
      payeeName: activePayee,
      amountPaise: feePaise,
      note: `Job ${jobPost.slice(0, 12)}`,
    });
  }, [activeUpiId, activePayee, feePaise, jobPost]);

  const qrSvg = useMemo(() => (upiUri ? generateQrSvgMarkup(upiUri) : ''), [upiUri]);

  const handleFileSelect = async (
    file: File | undefined | null,
    kind: 'photo' | 'signature' | 'resume',
  ) => {
    if (!file) return;
    if (kind === 'photo' || kind === 'signature') {
      const maxBytes = kind === 'photo' ? 2 * 1024 * 1024 : 1 * 1024 * 1024;
      const maxLabel = kind === 'photo' ? '2 MB' : '1 MB';
      const label = kind === 'photo' ? 'Passport Photo' : 'Signature';
      const mime = (file.type || '').toLowerCase();
      if (!/\.(jpe?g|png)$/i.test(file.name) || !['image/jpeg', 'image/jpg', 'image/png'].includes(mime)) {
        setDocErrors((prev) => ({ ...prev, [kind]: `${label} must be JPG, JPEG, or PNG.` }));
        return;
      }
      if (file.size <= 0 || file.size > maxBytes) {
        setDocErrors((prev) => ({ ...prev, [kind]: `${label} must be under ${maxLabel}.` }));
        return;
      }
      const dataUrl = await readFileAsDataUrl(file);
      const asset: UploadedFileAsset = { fileName: file.name, mimeType: mime, sizeBytes: file.size, dataUrl };
      if (kind === 'photo') setPhotoAsset(asset);
      else setSignatureAsset(asset);
      setDocErrors((prev) => ({ ...prev, [kind]: undefined }));
      return;
    }

    const maxResumeBytes = 5 * 1024 * 1024;
    if (!/\.(pdf|docx?|jpe?g|png)$/i.test(file.name)) {
      setDocErrors((prev) => ({ ...prev, resume: 'Resume must be PDF, DOC, DOCX, JPG, or PNG.' }));
      return;
    }
    if (file.size <= 0 || file.size > maxResumeBytes) {
      setDocErrors((prev) => ({ ...prev, resume: 'Resume must be under 5 MB.' }));
      return;
    }
    const dataUrl = await readFileAsDataUrl(file);
    setResumeAsset({
      fileName: file.name,
      mimeType: file.type || 'application/pdf',
      sizeBytes: file.size,
      dataUrl,
    });
    setDocErrors((prev) => ({ ...prev, resume: undefined }));
  };

  const handleReset = () => {
    setJobPost('District Coordinator');
    setFullName('');
    setGender('');
    setDateOfBirth('');
    setMobile('');
    setAlternateMobile('');
    setEmail('');
    setAadhaarNumber('');
    setFatherName('');
    setMotherName('');
    setCategory('');
    setTenthMarks('');
    setTenthBoard('');
    setTenthPassingYear('');
    setTwelfthMarks('');
    setTwelfthBoard('');
    setTwelfthPassingYear('');
    setUgDegree('');
    setUgUniversity('');
    setUgPassingYear('');
    setUgMarks('');
    setPgDegree('');
    setPgUniversity('');
    setPgPassingYear('');
    setPgMarks('');
    setDiplomaItiType('None');
    setDiplomaItiDetails('');
    setDiplomaItiBoard('');
    setDiplomaItiPassingYear('');
    setQualification('');
    setExperienceCategory('');
    setExperience('');
    setStateName('Madhya Pradesh');
    setDistrictSelect('');
    setCustomDistrict('');
    setBlockSelect('');
    setCustomBlock('');
    setCity('');
    setPinCode('');
    setAddress('');
    setPhotoAsset(null);
    setSignatureAsset(null);
    setResumeAsset(null);
    setUtrNumber('');
    setDeclarationAccepted(false);
    setError(null);
    setDocErrors({});
    if (photoInputRef.current) photoInputRef.current.value = '';
    if (signatureInputRef.current) signatureInputRef.current.value = '';
    if (resumeInputRef.current) resumeInputRef.current.value = '';
  };

  const validateBeforePayment = (): string | null => {
    if (!jobPost) return 'Please select a post (District Coordinator or Block Coordinator).';
    if (fullName.trim().length < 2) return 'Please enter your Full Name.';
    if (fatherName.trim().length < 2) return "Please enter Father's Name.";
    if (!dateOfBirth) return 'Please enter your Date of Birth.';
    if (!gender) return 'Please select your Gender.';
    if (!category) return 'Please select your Category (General / OBC / SC / ST / EWS).';
    if (!/^\d{10}$/.test(mobile.replace(/\D/g, ''))) return 'Please enter a valid 10-digit Primary Mobile Number.';
    if (alternateMobile.trim() && !/^\d{10}$/.test(alternateMobile.replace(/\D/g, ''))) {
      return 'Alternate / WhatsApp Mobile Number must be 10 digits (or leave it blank).';
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) return 'Please enter a valid Email Address.';
    if (!/^\d{12}$/.test(aadhaarNumber.replace(/\D/g, ''))) return 'Please enter a valid 12-digit Aadhaar Number.';
    if (!tenthMarks.trim()) return 'Please enter your 10th Marks / Percentage.';
    if (tenthBoard.trim().length < 2) return 'Please enter your 10th Board / University Name.';
    if (!/^(19|20)\d{2}$/.test(tenthPassingYear.trim())) return 'Please enter a valid 4-digit 10th Year of Passing.';
    if (!twelfthMarks.trim()) return 'Please enter your 12th Marks / Percentage.';
    if (twelfthBoard.trim().length < 2) return 'Please enter your 12th Board / University Name.';
    if (!/^(19|20)\d{2}$/.test(twelfthPassingYear.trim())) return 'Please enter a valid 4-digit 12th Year of Passing.';
    if (ugPassingYear.trim() && !/^(19|20)\d{2}$/.test(ugPassingYear.trim())) {
      return 'Please enter a valid 4-digit UG (Under Graduation) Year of Passing (or leave it blank).';
    }
    if (pgPassingYear.trim() && !/^(19|20)\d{2}$/.test(pgPassingYear.trim())) {
      return 'Please enter a valid 4-digit PG (Post Graduation) Year of Passing (or leave it blank).';
    }
    if (qualification.trim().length < 2) return 'Please enter your Highest Qualification.';
    if (diplomaItiType !== 'None' && !diplomaItiDetails.trim()) {
      return `Please enter trade/branch and marks for your ${diplomaItiType}.`;
    }
    if (diplomaItiType !== 'None' && diplomaItiBoard.trim().length < 2) {
      return `Please enter Board / University / Organisation Name for your ${diplomaItiType}.`;
    }
    if (diplomaItiType !== 'None' && !/^(19|20)\d{2}$/.test(diplomaItiPassingYear.trim())) {
      return `Please enter a valid 4-digit Year of Passing for your ${diplomaItiType}.`;
    }
    if (!experienceCategory) return 'Please select your Experience Category.';
    if (!stateName) return 'Please select your Present State.';
    if (resolvedDistrict.length < 2) return 'Please select or enter your Present District.';
    if (resolvedBlock.length < 2) return 'Please select or enter your Present Block / Tehsil.';
    if (city.trim().length < 2) return 'Please enter your Present City / Village.';
    if (!/^\d{6}$/.test(pinCode.trim())) return 'Please enter a valid 6-digit PIN Code.';
    if (address.trim().length < 5) return 'Please enter your Full Present Address.';
    if (!photoAsset) return 'Please upload your Passport Size Photo.';
    if (!signatureAsset) return 'Please upload your Signature.';
    if (!resumeAsset) return 'Please upload your Resume / CV.';
    if (!declarationAccepted) return 'Please accept the declaration checkbox before submitting.';
    return null;
  };

  const submitJobApplication = async (paymentPayload: {
    razorpayOrderId?: string;
    razorpayPaymentId?: string;
    utrNumber?: string;
  }) => {
    const slug = (siteSlug || '').trim();
    if (!slug) throw new Error('Organization site context is missing. Please reload the page.');
    const res = await fetch(`/api/public/sites/${encodeURIComponent(slug)}/apply-form`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        programType: 'job',
        formTitle: `${jobPost} - ${title}`,
        jobPost,
        fullName: fullName.trim(),
        email: email.trim(),
        mobile: mobile.replace(/\D/g, ''),
        alternateMobile: alternateMobile.replace(/\D/g, ''),
        fatherName: fatherName.trim(),
        motherName: motherName.trim(),
        aadhaarNumber: aadhaarNumber.replace(/\D/g, ''),
        dateOfBirth,
        gender,
        category,
        tenthMarks: tenthMarks.trim(),
        tenthBoard: tenthBoard.trim(),
        tenthPassingYear: tenthPassingYear.trim(),
        twelfthMarks: twelfthMarks.trim(),
        twelfthBoard: twelfthBoard.trim(),
        twelfthPassingYear: twelfthPassingYear.trim(),
        ugDegree: ugDegree.trim(),
        ugUniversity: ugUniversity.trim(),
        ugPassingYear: ugPassingYear.trim(),
        ugMarks: ugMarks.trim(),
        pgDegree: pgDegree.trim(),
        pgUniversity: pgUniversity.trim(),
        pgPassingYear: pgPassingYear.trim(),
        pgMarks: pgMarks.trim(),
        diplomaItiType,
        diplomaItiDetails: diplomaItiType === 'None' ? '' : diplomaItiDetails.trim(),
        diplomaItiBoard: diplomaItiType === 'None' ? '' : diplomaItiBoard.trim(),
        diplomaItiPassingYear: diplomaItiType === 'None' ? '' : diplomaItiPassingYear.trim(),
        qualification: qualification.trim(),
        experienceCategory,
        experience: experience.trim(),
        city: city.trim(),
        district: resolvedDistrict,
        block: resolvedBlock,
        state: stateName,
        pinCode: pinCode.trim(),
        address: address.trim(),
        razorpayOrderId: paymentPayload.razorpayOrderId || '',
        razorpayPaymentId: paymentPayload.razorpayPaymentId || '',
        utrNumber: paymentPayload.utrNumber || '',
        photo: photoAsset
          ? { fileName: photoAsset.fileName, mimeType: photoAsset.mimeType, dataBase64: photoAsset.dataUrl }
          : null,
        signature: signatureAsset
          ? { fileName: signatureAsset.fileName, mimeType: signatureAsset.mimeType, dataBase64: signatureAsset.dataUrl }
          : null,
        resume: resumeAsset
          ? { fileName: resumeAsset.fileName, mimeType: resumeAsset.mimeType, dataBase64: resumeAsset.dataUrl }
          : null,
      }),
    });
    const body = (await res.json().catch(() => ({}))) as {
      application?: {
        id: string;
        applicationNumber: string;
        jobPost?: string;
        category?: string;
        feePaise?: number;
        paymentReference?: string;
        status: string;
        createdAt?: string;
      };
      error?: string;
    };
    if (!res.ok || !body.application) {
      throw new Error(body.error || 'Could not submit job application.');
    }
    setReceipt({
      id: body.application.id,
      applicationNumber: body.application.applicationNumber,
      jobPost: body.application.jobPost || jobPost,
      category: body.application.category || category,
      feePaise: body.application.feePaise ?? feePaise,
      paymentReference: body.application.paymentReference || paymentPayload.razorpayPaymentId || paymentPayload.utrNumber,
      paymentGateway: paymentPayload.razorpayPaymentId ? 'Razorpay' : 'UPI',
      status: body.application.status,
      createdAt: body.application.createdAt || new Date().toISOString(),
      applicantName: fullName.trim(),
      fatherName: fatherName.trim(),
      motherName: motherName.trim(),
      gender,
      dateOfBirth,
      email: email.trim(),
      mobile: mobile.replace(/\D/g, ''),
      alternateMobile: alternateMobile.replace(/\D/g, ''),
      aadhaarNumber: aadhaarNumber.replace(/\D/g, ''),
      tenthMarks: tenthMarks.trim(),
      tenthBoard: tenthBoard.trim(),
      tenthPassingYear: tenthPassingYear.trim(),
      twelfthMarks: twelfthMarks.trim(),
      twelfthBoard: twelfthBoard.trim(),
      twelfthPassingYear: twelfthPassingYear.trim(),
      ugDegree: ugDegree.trim(),
      ugUniversity: ugUniversity.trim(),
      ugPassingYear: ugPassingYear.trim(),
      ugMarks: ugMarks.trim(),
      pgDegree: pgDegree.trim(),
      pgUniversity: pgUniversity.trim(),
      pgPassingYear: pgPassingYear.trim(),
      pgMarks: pgMarks.trim(),
      diplomaItiType,
      diplomaItiDetails: diplomaItiType === 'None' ? '' : diplomaItiDetails.trim(),
      diplomaItiBoard: diplomaItiType === 'None' ? '' : diplomaItiBoard.trim(),
      diplomaItiPassingYear: diplomaItiType === 'None' ? '' : diplomaItiPassingYear.trim(),
      qualification: qualification.trim(),
      experienceCategory,
      experience: experience.trim(),
      state: stateName,
      district: resolvedDistrict,
      block: resolvedBlock,
      city: city.trim(),
      pinCode: pinCode.trim(),
      address: address.trim(),
      photoDataUrl: photoAsset?.dataUrl || '',
      signatureDataUrl: signatureAsset?.dataUrl || '',
      resumeFileName: resumeAsset?.fileName || 'Resume Uploaded',
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setError(null);

    if (preview) {
      setError('Job application submission is active on the live published website.');
      return;
    }

    const validationError = validateBeforePayment();
    if (validationError) {
      setError(validationError);
      return;
    }

    const isFreeApplication = feeInr === 0;
    const useRazorpay = !isFreeApplication && Boolean(razorpayConfig?.enabled && siteSlug);
    if (!isFreeApplication && !useRazorpay && !isValidUtr(utrNumber.trim())) {
      setError('Please pay the application fee via UPI QR and enter a valid 6–40 character UTR number.');
      return;
    }

    setBusy(true);
    try {
      const slug = (siteSlug || '').trim();
      if (!slug) throw new Error('Organization site context is missing. Please reload the page.');
      // Pre-check duplicate Email / Mobile BEFORE opening Razorpay so candidate never pays twice
      const checkRes = await fetch(`/api/public/sites/${encodeURIComponent(slug)}/apply-form/check-eligibility`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          programType: 'job',
          email: email.trim(),
          mobile: mobile.replace(/\D/g, ''),
        }),
      });
      if (!checkRes.ok) {
        const checkBody = (await checkRes.json().catch(() => ({}))) as { error?: string };
        throw new Error(checkBody.error || 'This Email ID or Mobile Number has already been used for an application.');
      }

      if (isFreeApplication) {
        await submitJobApplication({});
      } else if (useRazorpay && siteSlug) {
        const payRes = await openNgoRazorpayCheckout({
          siteSlug,
          orgName: organizationName,
          amountInr: feeInr,
          purpose: `Job Fee: ${jobPost} (${category})`.slice(0, 120),
          donorName: fullName.trim(),
          email: email.trim(),
          mobile: mobile.replace(/\D/g, ''),
          donorAddress: `${address.trim()}, ${resolvedBlock}, ${resolvedDistrict}, ${stateName} - ${pinCode.trim()}`.slice(0, 320),
          donorType: 'Individual',
          want80G: false,
          themeColor: '#087A35',
        });
        await submitJobApplication({
          razorpayOrderId: payRes.orderId,
          razorpayPaymentId: payRes.paymentId,
        });
      } else {
        await submitJobApplication({ utrNumber: utrNumber.trim().toUpperCase() });
      }
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Submission failed. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  const inputCls = 'w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-900 shadow-2xs focus:border-[#087A35] focus:outline-hidden focus:ring-2 focus:ring-[#087A35]/20';

  return (
    <div role="region" aria-label="Job and Recruitment Application Form" className="fixed inset-0 z-50 overflow-y-auto bg-[#EEF2F7] text-slate-900">
      {/* Top Bar */}
      <div className="sticky top-0 z-20 border-b border-slate-200 bg-[#0B2545] text-white shadow-sm">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2 px-4 py-2.5 sm:px-6">
          <button
            type="button"
            onClick={onClose}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-white/10 px-3 py-1.5 text-xs font-bold text-white hover:bg-white/20"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Back to {organizationName}
          </button>
          <div className="flex items-center gap-2">
            {receipt && (
              <button
                type="button"
                onClick={() =>
                  printJobApplicationForm(receipt, {
                    organizationName,
                    organizationLogoUrl,
                    organizationTagline,
                    organizationAddress,
                    organizationRegCode,
                  })
                }
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-black text-white shadow-xs hover:bg-emerald-500"
              >
                <Printer className="h-3.5 w-3.5" /> Print Form
              </button>
            )}
            <span className="text-[11px] font-bold text-emerald-300">
              Official Job &amp; Recruitment Application Portal
            </span>
          </div>
        </div>
      </div>

      {/* Main Sheet */}
      <div className="mx-auto max-w-6xl px-3 py-5 sm:px-6 sm:py-8">
        <div className="relative overflow-hidden rounded-2xl border-2 border-[#0B2545]/20 bg-white shadow-xl">
          <div className="h-2 w-full bg-gradient-to-r from-[#0B2545] via-[#1D4ED8] to-[#087A35]" />

          {!brandingRemoved && (
            <div aria-hidden="true" className="pointer-events-none absolute inset-0 z-0 flex items-center justify-center overflow-hidden select-none">
              <div className="-rotate-24 flex flex-col items-center opacity-[0.04]">
                <img src="/assets/eltnoy-logo.png" alt="" className="h-44 w-auto object-contain grayscale sm:h-56" />
                <span className="mt-2 text-5xl font-black tracking-[0.28em] text-[#0B2545] sm:text-7xl">ELTNOY</span>
              </div>
            </div>
          )}

          {/* Letterhead */}
          <div className="relative z-10 border-b-2 border-slate-200 bg-gradient-to-b from-emerald-50/50 via-white to-white px-4 py-5 sm:px-8">
            <div className="flex flex-col items-center justify-between gap-3 text-center sm:flex-row sm:text-left">
              <div className="flex flex-col items-center gap-3 sm:flex-row">
                <img
                  src={organizationLogoUrl || '/assets/grow-india-logo.svg'}
                  alt={`${organizationName} logo`}
                  onError={(e) => {
                    if (!e.currentTarget.src.endsWith('/assets/grow-india-logo.svg')) {
                      e.currentTarget.src = '/assets/grow-india-logo.svg';
                    }
                  }}
                  className="h-16 w-16 shrink-0 rounded-xl border border-slate-200 bg-white object-contain p-1 shadow-xs sm:h-20 sm:w-20"
                />
                <div>
                  <p className="text-[10px] font-black uppercase tracking-[0.2em] text-[#087A35]">
                    Official Recruitment &amp; Coordinator Portal
                  </p>
                  <h1 className="mt-0.5 text-xl font-black text-[#0B2545] sm:text-2xl">{organizationName}</h1>
                  {organizationTagline && <p className="mt-0.5 text-xs font-bold text-[#1D4ED8]">{organizationTagline}</p>}
                  {(organizationRegCode || organizationAddress) && (
                    <p className="mt-1 text-[11px] font-medium text-slate-600">
                      {organizationRegCode ? `Reg. Code: ${organizationRegCode}` : ''}
                      {organizationRegCode && organizationAddress ? ' · ' : ''}
                      {organizationAddress || ''}
                    </p>
                  )}
                </div>
              </div>

              <div className="shrink-0 rounded-xl border border-emerald-200 bg-emerald-50/80 px-4 py-2.5 text-center sm:text-right">
                <p className="text-[10px] font-extrabold uppercase tracking-wider text-[#087A35]">Applying For</p>
                <p className="mt-0.5 text-sm font-black text-[#0B2545]">{receipt ? receipt.jobPost : jobPost}</p>
                <p className="mt-0.5 text-xs font-black text-[#1D4ED8]">
                  Application Fee: {receipt ? `₹${Math.round(receipt.feePaise / 100)}` : (feeInr === 0 ? 'Free (₹0)' : `₹${feeInr}`)}{' '}
                  {(receipt ? receipt.category : category)
                    ? `(${receipt ? receipt.category : category})`
                    : hasCustomFee
                      ? '(All Categories)'
                      : '(Gen/OBC ₹400 · SC/ST ₹350)'}
                </p>
                {deadline && !receipt && <p className="mt-0.5 text-[10px] font-bold text-slate-600">Last Date: {deadline}</p>}
              </div>
            </div>

            {!receipt && (
              <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 pt-3">
                <span className="inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-[#0B2545] to-[#087A35] px-5 py-1.5 text-sm font-black text-white shadow-xs">
                  <Briefcase className="h-4 w-4 text-[#FACC15]" />
                  Job &amp; Recruitment Application Form
                </span>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-full border border-sky-200 bg-sky-50 px-3 py-1 text-[11px] font-bold text-[#0B2545]">
                    1 Application per Email ID / Mobile Number
                  </span>
                  <span className="rounded-full border border-rose-200 bg-rose-50 px-3 py-1 text-[11px] font-bold text-rose-700">
                    Fields marked with * are mandatory
                  </span>
                </div>
              </div>
            )}
          </div>

          <div className="relative z-10 px-4 py-6 sm:px-8">
            {error && (
              <div role="alert" className="mb-5 flex items-start gap-2 rounded-xl border-2 border-rose-300 bg-rose-50 px-4 py-3 text-xs font-bold text-rose-800">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
                <span>{error}</span>
              </div>
            )}

            {receipt ? (
              <NgoJobApplicationReceiptSheet
                receipt={receipt}
                organizationName={organizationName}
                organizationLogoUrl={organizationLogoUrl}
                organizationTagline={organizationTagline}
                organizationAddress={organizationAddress}
                organizationRegCode={organizationRegCode}
                onClose={onClose}
              />
            ) : (
              <form noValidate onSubmit={(e) => void handleSubmit(e)} className="space-y-6">
                {/* Step 1: Select Post */}
                <div className="rounded-2xl border border-sky-200 bg-sky-50/40 p-4">
                  <p className="text-xs font-black uppercase tracking-wider text-[#0B2545]">
                    1. Select Job Post <span className="text-rose-600">*</span>
                  </p>
                  <div className="mt-2.5 grid gap-3 sm:grid-cols-2">
                    {JOB_POSTS.map((post) => {
                      const active = jobPost === post.value;
                      return (
                        <label
                          key={post.value}
                          className={`flex cursor-pointer items-start gap-3 rounded-xl border-2 p-3.5 transition ${
                            active
                              ? 'border-[#087A35] bg-emerald-50/80 shadow-xs'
                              : 'border-slate-200 bg-white hover:border-sky-300'
                          }`}
                        >
                          <input
                            type="radio"
                            name="job-post"
                            checked={active}
                            onChange={() => setJobPost(post.value)}
                            className="mt-1 h-4 w-4 accent-[#087A35]"
                          />
                          <div>
                            <p className="text-sm font-black text-[#0B2545]">{post.value}</p>
                            <p className="mt-0.5 text-[11px] font-medium text-slate-600">{post.subtitle}</p>
                          </div>
                        </label>
                      );
                    })}
                  </div>
                </div>

                {/* Step 2: Personal & Mobile Details */}
                <div className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
                  <div className="mb-3 flex items-center gap-2">
                    <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-[#0B2545] text-xs font-black text-white">2</span>
                    <h2 className="text-sm font-black text-[#0B2545]">Personal &amp; Mobile Number Details</h2>
                  </div>
                  <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
                    <label className="text-xs font-extrabold text-slate-800">
                      <span className="flex items-center gap-1.5"><User className="h-3.5 w-3.5 text-[#087A35]" /> Full Name <span className="text-rose-600">*</span></span>
                      <input required value={fullName} onChange={(e) => setFullName(e.target.value)} placeholder="Enter full name" className={`mt-1 ${inputCls}`} />
                    </label>

                    <label className="text-xs font-extrabold text-slate-800">
                      <span className="flex items-center gap-1.5"><User className="h-3.5 w-3.5 text-[#087A35]" /> Father&apos;s Name <span className="text-rose-600">*</span></span>
                      <input required value={fatherName} onChange={(e) => setFatherName(e.target.value)} placeholder="Enter father's name" className={`mt-1 ${inputCls}`} />
                    </label>

                    <label className="text-xs font-extrabold text-slate-800">
                      <span className="flex items-center gap-1.5"><User className="h-3.5 w-3.5 text-[#087A35]" /> Mother&apos;s Name</span>
                      <input value={motherName} onChange={(e) => setMotherName(e.target.value)} placeholder="Enter mother's name" className={`mt-1 ${inputCls}`} />
                    </label>

                    <label className="text-xs font-extrabold text-slate-800">
                      <span className="flex items-center gap-1.5"><Calendar className="h-3.5 w-3.5 text-[#087A35]" /> Date of Birth <span className="text-rose-600">*</span></span>
                      <input required type="date" value={dateOfBirth} onChange={(e) => setDateOfBirth(e.target.value)} className={`mt-1 ${inputCls}`} />
                    </label>

                    <div className="text-xs font-extrabold text-slate-800">
                      <span className="flex items-center gap-1.5"><Users className="h-3.5 w-3.5 text-[#087A35]" /> Gender <span className="text-rose-600">*</span></span>
                      <div className="mt-2 flex items-center gap-5">
                        {(['Male', 'Female', 'Other'] as const).map((g) => (
                          <label key={g} className="inline-flex cursor-pointer items-center gap-1.5 font-bold">
                            <input type="radio" name="job-gender" checked={gender === g} onChange={() => setGender(g)} className="h-4 w-4 accent-[#087A35]" />
                            {g}
                          </label>
                        ))}
                      </div>
                    </div>

                    <label className="text-xs font-extrabold text-slate-800">
                      <span className="flex items-center gap-1.5"><Users className="h-3.5 w-3.5 text-[#087A35]" /> Category (Fee Auto-Set) <span className="text-rose-600">*</span></span>
                      <select required value={category} onChange={(e) => setCategory(e.target.value as JobCategoryOption)} className={`mt-1 ${inputCls}`}>
                        <option value="">{hasCustomFee ? `Select Category (Fee ₹${feeInr})` : 'Select Category (Gen/OBC ₹400 · SC/ST ₹350)'}</option>
                        {JOB_CATEGORIES.map((c) => (
                          <option key={c.value} value={c.value}>{c.label} — ₹{hasCustomFee ? feeInr : c.feeInr}</option>
                        ))}
                      </select>
                    </label>

                    <label className="text-xs font-extrabold text-slate-800">
                      <span className="flex items-center gap-1.5"><Phone className="h-3.5 w-3.5 text-[#087A35]" /> Primary Mobile Number <span className="text-rose-600">*</span></span>
                      <input required type="tel" maxLength={10} value={mobile} onChange={(e) => setMobile(e.target.value.replace(/\D/g, '').slice(0, 10))} placeholder="10-digit primary mobile" className={`mt-1 ${inputCls}`} />
                    </label>

                    <label className="text-xs font-extrabold text-slate-800">
                      <span className="flex items-center gap-1.5"><Phone className="h-3.5 w-3.5 text-[#1D4ED8]" /> WhatsApp / Alternate Mobile</span>
                      <input type="tel" maxLength={10} value={alternateMobile} onChange={(e) => setAlternateMobile(e.target.value.replace(/\D/g, '').slice(0, 10))} placeholder="10-digit WhatsApp / alternate (optional)" className={`mt-1 ${inputCls}`} />
                    </label>

                    <label className="text-xs font-extrabold text-slate-800">
                      <span className="flex items-center gap-1.5"><Mail className="h-3.5 w-3.5 text-[#087A35]" /> Email Address <span className="text-rose-600">*</span></span>
                      <input required type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Enter email address" className={`mt-1 ${inputCls}`} />
                    </label>

                    <label className="text-xs font-extrabold text-slate-800">
                      <span className="flex items-center gap-1.5"><IdCard className="h-3.5 w-3.5 text-[#087A35]" /> Aadhaar Number <span className="text-rose-600">*</span></span>
                      <input required maxLength={12} value={aadhaarNumber} onChange={(e) => setAadhaarNumber(e.target.value.replace(/\D/g, '').slice(0, 12))} placeholder="12-digit Aadhaar number" className={`mt-1 ${inputCls}`} />
                    </label>
                  </div>
                </div>

                {/* Step 3: Education (10th, 12th, UG, PG, Diploma/Polytechnic/ITI) & Experience */}
                <div className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
                  <div className="mb-3 flex items-center gap-2">
                    <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-[#0B2545] text-xs font-black text-white">3</span>
                    <h2 className="text-sm font-black text-[#0B2545]">Education (10th / 12th / UG / PG / Diploma / ITI) &amp; Experience</h2>
                  </div>
                  <div className="space-y-4">
                    {/* 10th Details */}
                    <div className="grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-slate-50/60 p-3 md:grid-cols-3">
                      <label className="text-xs font-extrabold text-slate-800">
                        <span className="flex items-center gap-1.5"><GraduationCap className="h-3.5 w-3.5 text-[#087A35]" /> 10th Board / University <span className="text-rose-600">*</span></span>
                        <input required value={tenthBoard} onChange={(e) => setTenthBoard(e.target.value)} placeholder="e.g. MPBSE Bhopal / CBSE" className={`mt-1 ${inputCls}`} />
                      </label>
                      <label className="text-xs font-extrabold text-slate-800">
                        <span className="flex items-center gap-1.5"><Calendar className="h-3.5 w-3.5 text-[#087A35]" /> 10th Year of Passing <span className="text-rose-600">*</span></span>
                        <input required maxLength={4} value={tenthPassingYear} onChange={(e) => setTenthPassingYear(e.target.value.replace(/\D/g, '').slice(0, 4))} placeholder="e.g. 2018" className={`mt-1 ${inputCls}`} />
                      </label>
                      <label className="text-xs font-extrabold text-slate-800">
                        <span className="flex items-center gap-1.5"><GraduationCap className="h-3.5 w-3.5 text-[#087A35]" /> 10th Marks / Percentage <span className="text-rose-600">*</span></span>
                        <input required value={tenthMarks} onChange={(e) => setTenthMarks(e.target.value)} placeholder="e.g. 76% or 456/600" className={`mt-1 ${inputCls}`} />
                      </label>
                    </div>

                    {/* 12th Details */}
                    <div className="grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-slate-50/60 p-3 md:grid-cols-3">
                      <label className="text-xs font-extrabold text-slate-800">
                        <span className="flex items-center gap-1.5"><GraduationCap className="h-3.5 w-3.5 text-[#087A35]" /> 12th Board / University <span className="text-rose-600">*</span></span>
                        <input required value={twelfthBoard} onChange={(e) => setTwelfthBoard(e.target.value)} placeholder="e.g. MPBSE Bhopal / CBSE" className={`mt-1 ${inputCls}`} />
                      </label>
                      <label className="text-xs font-extrabold text-slate-800">
                        <span className="flex items-center gap-1.5"><Calendar className="h-3.5 w-3.5 text-[#087A35]" /> 12th Year of Passing <span className="text-rose-600">*</span></span>
                        <input required maxLength={4} value={twelfthPassingYear} onChange={(e) => setTwelfthPassingYear(e.target.value.replace(/\D/g, '').slice(0, 4))} placeholder="e.g. 2020" className={`mt-1 ${inputCls}`} />
                      </label>
                      <label className="text-xs font-extrabold text-slate-800">
                        <span className="flex items-center gap-1.5"><GraduationCap className="h-3.5 w-3.5 text-[#087A35]" /> 12th Marks / Percentage <span className="text-rose-600">*</span></span>
                        <input required value={twelfthMarks} onChange={(e) => setTwelfthMarks(e.target.value)} placeholder="e.g. 81% or 405/500" className={`mt-1 ${inputCls}`} />
                      </label>
                    </div>

                    {/* UG (Under Graduation) Details */}
                    <div className="grid grid-cols-1 gap-3 rounded-xl border border-emerald-200/80 bg-emerald-50/35 p-3 md:grid-cols-2 lg:grid-cols-4">
                      <label className="text-xs font-extrabold text-slate-800">
                        <span className="flex items-center gap-1.5"><GraduationCap className="h-3.5 w-3.5 text-[#087A35]" /> UG Degree / Course (Optional)</span>
                        <input value={ugDegree} onChange={(e) => setUgDegree(e.target.value)} placeholder="e.g. B.A. / B.Sc. / B.Com / B.Tech / BCA" className={`mt-1 ${inputCls}`} />
                      </label>
                      <label className="text-xs font-extrabold text-slate-800">
                        <span className="flex items-center gap-1.5"><Building2 className="h-3.5 w-3.5 text-[#087A35]" /> UG University / College</span>
                        <input value={ugUniversity} onChange={(e) => setUgUniversity(e.target.value)} placeholder="e.g. Jiwaji Univ / DAVV / RGPV" className={`mt-1 ${inputCls}`} />
                      </label>
                      <label className="text-xs font-extrabold text-slate-800">
                        <span className="flex items-center gap-1.5"><Calendar className="h-3.5 w-3.5 text-[#087A35]" /> UG Year of Passing</span>
                        <input maxLength={4} value={ugPassingYear} onChange={(e) => setUgPassingYear(e.target.value.replace(/\D/g, '').slice(0, 4))} placeholder="e.g. 2023" className={`mt-1 ${inputCls}`} />
                      </label>
                      <label className="text-xs font-extrabold text-slate-800">
                        <span className="flex items-center gap-1.5"><GraduationCap className="h-3.5 w-3.5 text-[#087A35]" /> UG Marks / Percentage / CGPA</span>
                        <input value={ugMarks} onChange={(e) => setUgMarks(e.target.value)} placeholder="e.g. 72% or 7.6 CGPA" className={`mt-1 ${inputCls}`} />
                      </label>
                    </div>

                    {/* PG (Post Graduation) Details */}
                    <div className="grid grid-cols-1 gap-3 rounded-xl border border-sky-200/80 bg-sky-50/35 p-3 md:grid-cols-2 lg:grid-cols-4">
                      <label className="text-xs font-extrabold text-slate-800">
                        <span className="flex items-center gap-1.5"><GraduationCap className="h-3.5 w-3.5 text-[#1D4ED8]" /> PG Degree / Course (Optional)</span>
                        <input value={pgDegree} onChange={(e) => setPgDegree(e.target.value)} placeholder="e.g. M.A. / M.Sc. / M.Com / MBA / MCA" className={`mt-1 ${inputCls}`} />
                      </label>
                      <label className="text-xs font-extrabold text-slate-800">
                        <span className="flex items-center gap-1.5"><Building2 className="h-3.5 w-3.5 text-[#1D4ED8]" /> PG University / College</span>
                        <input value={pgUniversity} onChange={(e) => setPgUniversity(e.target.value)} placeholder="e.g. Jiwaji Univ / Barkatullah Univ" className={`mt-1 ${inputCls}`} />
                      </label>
                      <label className="text-xs font-extrabold text-slate-800">
                        <span className="flex items-center gap-1.5"><Calendar className="h-3.5 w-3.5 text-[#1D4ED8]" /> PG Year of Passing</span>
                        <input maxLength={4} value={pgPassingYear} onChange={(e) => setPgPassingYear(e.target.value.replace(/\D/g, '').slice(0, 4))} placeholder="e.g. 2025" className={`mt-1 ${inputCls}`} />
                      </label>
                      <label className="text-xs font-extrabold text-slate-800">
                        <span className="flex items-center gap-1.5"><GraduationCap className="h-3.5 w-3.5 text-[#1D4ED8]" /> PG Marks / Percentage / CGPA</span>
                        <input value={pgMarks} onChange={(e) => setPgMarks(e.target.value)} placeholder="e.g. 74% or 7.8 CGPA" className={`mt-1 ${inputCls}`} />
                      </label>
                    </div>

                    {/* Diploma / Polytechnic / ITI Details */}
                    <div className="grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-slate-50/60 p-3 md:grid-cols-2 lg:grid-cols-4">
                      <label className="text-xs font-extrabold text-slate-800">
                        <span className="flex items-center gap-1.5"><Award className="h-3.5 w-3.5 text-[#1D4ED8]" /> Diploma / Polytechnic / ITI</span>
                        <select
                          value={diplomaItiType}
                          onChange={(e) => {
                            const next = e.target.value as DiplomaItiOption;
                            setDiplomaItiType(next);
                            if (next === 'None') {
                              setDiplomaItiDetails('');
                              setDiplomaItiBoard('');
                              setDiplomaItiPassingYear('');
                            }
                          }}
                          className={`mt-1 ${inputCls}`}
                        >
                          {DIPLOMA_ITI_OPTIONS.map((opt) => (
                            <option key={opt.value} value={opt.value}>{opt.label}</option>
                          ))}
                        </select>
                      </label>
                      <label className="text-xs font-extrabold text-slate-800">
                        <span className="flex items-center gap-1.5">
                          <Award className="h-3.5 w-3.5 text-[#1D4ED8]" /> Board / University {diplomaItiType !== 'None' && <span className="text-rose-600">*</span>}
                        </span>
                        <input
                          disabled={diplomaItiType === 'None'}
                          value={diplomaItiBoard}
                          onChange={(e) => setDiplomaItiBoard(e.target.value)}
                          placeholder={diplomaItiType === 'None' ? 'Not applicable' : 'e.g. RGPV / NCVT / Makhanlal Univ'}
                          className={`mt-1 ${inputCls} disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-400`}
                        />
                      </label>
                      <label className="text-xs font-extrabold text-slate-800">
                        <span className="flex items-center gap-1.5">
                          <Calendar className="h-3.5 w-3.5 text-[#1D4ED8]" /> Year of Passing {diplomaItiType !== 'None' && <span className="text-rose-600">*</span>}
                        </span>
                        <input
                          disabled={diplomaItiType === 'None'}
                          maxLength={4}
                          value={diplomaItiPassingYear}
                          onChange={(e) => setDiplomaItiPassingYear(e.target.value.replace(/\D/g, '').slice(0, 4))}
                          placeholder={diplomaItiType === 'None' ? '—' : 'e.g. 2022'}
                          className={`mt-1 ${inputCls} disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-400`}
                        />
                      </label>
                      <label className="text-xs font-extrabold text-slate-800">
                        <span className="flex items-center gap-1.5">
                          <Award className="h-3.5 w-3.5 text-[#1D4ED8]" /> Trade &amp; Marks {diplomaItiType !== 'None' && <span className="text-rose-600">*</span>}
                        </span>
                        <input
                          disabled={diplomaItiType === 'None'}
                          value={diplomaItiDetails}
                          onChange={(e) => setDiplomaItiDetails(e.target.value)}
                          placeholder={diplomaItiType === 'None' ? 'Select type first' : `e.g. COPA / Mech — 78%`}
                          className={`mt-1 ${inputCls} disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-400`}
                        />
                      </label>
                    </div>
                  </div>

                  <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
                    <label className="text-xs font-extrabold text-slate-800">
                      <span className="flex items-center gap-1.5"><GraduationCap className="h-3.5 w-3.5 text-[#087A35]" /> Highest Qualification <span className="text-rose-600">*</span></span>
                      <input required value={qualification} onChange={(e) => setQualification(e.target.value)} placeholder="e.g. Graduate, B.Tech, MBA, 12th Pass" className={`mt-1 ${inputCls}`} />
                    </label>

                    <label className="text-xs font-extrabold text-slate-800">
                      <span className="flex items-center gap-1.5"><Building2 className="h-3.5 w-3.5 text-[#087A35]" /> Experience Category <span className="text-rose-600">*</span></span>
                      <select required value={experienceCategory} onChange={(e) => setExperienceCategory(e.target.value as ExperienceCategoryOption)} className={`mt-1 ${inputCls}`}>
                        <option value="">Select Experience Level</option>
                        {EXPERIENCE_CATEGORIES.map((exp) => (
                          <option key={exp} value={exp}>{exp}</option>
                        ))}
                      </select>
                    </label>

                    <label className="text-xs font-extrabold text-slate-800 lg:col-span-2">
                      <span className="flex items-center gap-1.5"><Building2 className="h-3.5 w-3.5 text-[#087A35]" /> Work Experience Details (Optional)</span>
                      <input value={experience} onChange={(e) => setExperience(e.target.value)} placeholder="e.g. 2 years in NGO field coordination / computer operator / teaching" className={`mt-1 ${inputCls}`} />
                    </label>
                  </div>
                </div>

                {/* Step 4: Present Section — State, All Districts & Blocks */}
                <div className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
                  <div className="mb-3 flex items-center gap-2">
                    <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-[#0B2545] text-xs font-black text-white">4</span>
                    <h2 className="text-sm font-black text-[#0B2545]">Present Section — State, District &amp; Block</h2>
                  </div>
                  <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
                    <label className="text-xs font-extrabold text-slate-800">
                      <span className="flex items-center gap-1.5"><MapPin className="h-3.5 w-3.5 text-[#087A35]" /> Present State <span className="text-rose-600">*</span></span>
                      <select
                        required
                        value={stateName}
                        onChange={(e) => {
                          setStateName(e.target.value);
                          setDistrictSelect('');
                          setCustomDistrict('');
                          setBlockSelect('');
                          setCustomBlock('');
                        }}
                        className={`mt-1 ${inputCls}`}
                      >
                        <option value="">Select State</option>
                        {INDIAN_STATES.map((st) => <option key={st} value={st}>{st}</option>)}
                      </select>
                    </label>

                    <div className="text-xs font-extrabold text-slate-800">
                      <span className="flex items-center gap-1.5"><MapPin className="h-3.5 w-3.5 text-[#087A35]" /> Present District <span className="text-rose-600">*</span></span>
                      {availableDistricts.length > 0 ? (
                        <>
                          <select
                            required
                            value={districtSelect}
                            onChange={(e) => {
                              setDistrictSelect(e.target.value);
                              setBlockSelect('');
                              setCustomBlock('');
                            }}
                            className={`mt-1 ${inputCls}`}
                          >
                            <option value="">Select District ({availableDistricts.length} Districts)</option>
                            {availableDistricts.map((dist) => (
                              <option key={dist} value={dist}>{dist}</option>
                            ))}
                            <option value="__OTHER__">Other (Enter Manually)</option>
                          </select>
                          {districtSelect === '__OTHER__' && (
                            <input
                              required
                              value={customDistrict}
                              onChange={(e) => setCustomDistrict(e.target.value)}
                              placeholder="Enter district name"
                              className={`mt-2 ${inputCls}`}
                            />
                          )}
                        </>
                      ) : (
                        <input
                          required
                          value={customDistrict}
                          onChange={(e) => setCustomDistrict(e.target.value)}
                          placeholder="Enter district name"
                          className={`mt-1 ${inputCls}`}
                        />
                      )}
                    </div>

                    <div className="text-xs font-extrabold text-slate-800">
                      <span className="flex items-center gap-1.5"><MapPin className="h-3.5 w-3.5 text-[#087A35]" /> Present Block / Tehsil <span className="text-rose-600">*</span></span>
                      {availableBlocks.length > 0 ? (
                        <>
                          <select
                            required
                            value={blockSelect}
                            onChange={(e) => setBlockSelect(e.target.value)}
                            className={`mt-1 ${inputCls}`}
                          >
                            <option value="">Select Block / Tehsil ({availableBlocks.length} Blocks)</option>
                            {availableBlocks.map((blk) => (
                              <option key={blk} value={blk}>{blk}</option>
                            ))}
                            <option value="__OTHER__">Other (Enter Manually)</option>
                          </select>
                          {blockSelect === '__OTHER__' && (
                            <input
                              required
                              value={customBlock}
                              onChange={(e) => setCustomBlock(e.target.value)}
                              placeholder="Enter block / tehsil name"
                              className={`mt-2 ${inputCls}`}
                            />
                          )}
                        </>
                      ) : (
                        <input
                          required
                          value={customBlock}
                          onChange={(e) => setCustomBlock(e.target.value)}
                          placeholder={districtSelect ? 'Enter block / tehsil name' : 'Select district first or type block'}
                          className={`mt-1 ${inputCls}`}
                        />
                      )}
                    </div>

                    <label className="text-xs font-extrabold text-slate-800">
                      <span className="flex items-center gap-1.5"><MapPin className="h-3.5 w-3.5 text-[#087A35]" /> City / Town / Village <span className="text-rose-600">*</span></span>
                      <input required value={city} onChange={(e) => setCity(e.target.value)} placeholder="Enter city / village" className={`mt-1 ${inputCls}`} />
                    </label>

                    <label className="text-xs font-extrabold text-slate-800">
                      <span className="flex items-center gap-1.5"><Home className="h-3.5 w-3.5 text-[#087A35]" /> PIN Code <span className="text-rose-600">*</span></span>
                      <input required maxLength={6} value={pinCode} onChange={(e) => setPinCode(e.target.value.replace(/\D/g, '').slice(0, 6))} placeholder="6-digit PIN code" className={`mt-1 ${inputCls}`} />
                    </label>

                    <label className="text-xs font-extrabold text-slate-800 md:col-span-2 lg:col-span-3">
                      <span className="flex items-center gap-1.5"><Home className="h-3.5 w-3.5 text-[#087A35]" /> Full Present Address <span className="text-rose-600">*</span></span>
                      <input required value={address} onChange={(e) => setAddress(e.target.value)} placeholder="House No., Street, Ward/Village, Landmark" className={`mt-1 ${inputCls}`} />
                    </label>
                  </div>
                </div>

                {/* Step 5: Documents Upload (Photo, Signature, Resume) */}
                <div className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
                  <div className="mb-3 flex items-center gap-2">
                    <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-[#0B2545] text-xs font-black text-white">5</span>
                    <h2 className="text-sm font-black text-[#0B2545]">Upload Photo, Signature &amp; Resume</h2>
                    <span className="text-[11px] font-semibold text-slate-500">(All 3 documents are mandatory)</span>
                  </div>

                  <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                    {/* Photo */}
                    <div className="rounded-xl border-2 border-slate-200 bg-slate-50/50 p-4">
                      <div className="flex items-center gap-2">
                        <ImageIcon className="h-4 w-4 text-[#1D4ED8]" />
                        <p className="text-xs font-extrabold text-[#0B2545]">Passport Photo <span className="text-rose-600">*</span></p>
                      </div>
                      <p className="mt-0.5 text-[10px] text-slate-500">JPG / PNG · Max 2 MB</p>
                      <input ref={photoInputRef} type="file" accept=".jpg,.jpeg,.png,image/jpeg,image/png" className="sr-only" onChange={(e) => void handleFileSelect(e.target.files?.[0], 'photo')} />
                      {!photoAsset ? (
                        <button type="button" onClick={() => photoInputRef.current?.click()} className="mt-3 flex w-full cursor-pointer flex-col items-center gap-1 rounded-xl border-2 border-dashed border-sky-300 bg-white px-3 py-5 text-xs font-bold text-[#1D4ED8] hover:bg-sky-50">
                          <Upload className="h-5 w-5" /> Upload Photo
                        </button>
                      ) : (
                        <div className="mt-3 flex items-center gap-3 rounded-xl border border-emerald-200 bg-white p-2.5">
                          <img src={photoAsset.dataUrl} alt="Photo preview" className="h-16 w-14 rounded-lg object-cover" />
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-[11px] font-bold">{photoAsset.fileName}</p>
                            <p className="text-[10px] text-slate-500">{formatFileSize(photoAsset.sizeBytes)}</p>
                            <div className="mt-1.5 flex gap-2">
                              <button type="button" onClick={() => photoInputRef.current?.click()} className="inline-flex items-center gap-1 text-[10px] font-bold text-[#1D4ED8]"><RefreshCw className="h-3 w-3" /> Replace</button>
                              <button type="button" onClick={() => setPhotoAsset(null)} className="inline-flex items-center gap-1 text-[10px] font-bold text-rose-600"><Trash2 className="h-3 w-3" /> Remove</button>
                            </div>
                          </div>
                        </div>
                      )}
                      {docErrors.photo && <p className="mt-1 text-[11px] font-bold text-rose-600">{docErrors.photo}</p>}
                    </div>

                    {/* Signature */}
                    <div className="rounded-xl border-2 border-slate-200 bg-slate-50/50 p-4">
                      <div className="flex items-center gap-2">
                        <PenTool className="h-4 w-4 text-[#1D4ED8]" />
                        <p className="text-xs font-extrabold text-[#0B2545]">Signature <span className="text-rose-600">*</span></p>
                      </div>
                      <p className="mt-0.5 text-[10px] text-slate-500">JPG / PNG · Max 1 MB</p>
                      <input ref={signatureInputRef} type="file" accept=".jpg,.jpeg,.png,image/jpeg,image/png" className="sr-only" onChange={(e) => void handleFileSelect(e.target.files?.[0], 'signature')} />
                      {!signatureAsset ? (
                        <button type="button" onClick={() => signatureInputRef.current?.click()} className="mt-3 flex w-full cursor-pointer flex-col items-center gap-1 rounded-xl border-2 border-dashed border-sky-300 bg-white px-3 py-5 text-xs font-bold text-[#1D4ED8] hover:bg-sky-50">
                          <Upload className="h-5 w-5" /> Upload Signature
                        </button>
                      ) : (
                        <div className="mt-3 flex items-center gap-3 rounded-xl border border-emerald-200 bg-white p-2.5">
                          <img src={signatureAsset.dataUrl} alt="Signature preview" className="h-14 w-20 rounded-lg object-contain" />
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-[11px] font-bold">{signatureAsset.fileName}</p>
                            <p className="text-[10px] text-slate-500">{formatFileSize(signatureAsset.sizeBytes)}</p>
                            <div className="mt-1.5 flex gap-2">
                              <button type="button" onClick={() => signatureInputRef.current?.click()} className="inline-flex items-center gap-1 text-[10px] font-bold text-[#1D4ED8]"><RefreshCw className="h-3 w-3" /> Replace</button>
                              <button type="button" onClick={() => setSignatureAsset(null)} className="inline-flex items-center gap-1 text-[10px] font-bold text-rose-600"><Trash2 className="h-3 w-3" /> Remove</button>
                            </div>
                          </div>
                        </div>
                      )}
                      {docErrors.signature && <p className="mt-1 text-[11px] font-bold text-rose-600">{docErrors.signature}</p>}
                    </div>

                    {/* Resume */}
                    <div className="rounded-xl border-2 border-slate-200 bg-slate-50/50 p-4">
                      <div className="flex items-center gap-2">
                        <FileText className="h-4 w-4 text-[#087A35]" />
                        <p className="text-xs font-extrabold text-[#0B2545]">Resume / CV <span className="text-rose-600">*</span></p>
                      </div>
                      <p className="mt-0.5 text-[10px] text-slate-500">PDF / DOC / DOCX / JPG / PNG · Max 5 MB</p>
                      <input ref={resumeInputRef} type="file" accept=".pdf,.doc,.docx,.jpg,.jpeg,.png" className="sr-only" onChange={(e) => void handleFileSelect(e.target.files?.[0], 'resume')} />
                      {!resumeAsset ? (
                        <button type="button" onClick={() => resumeInputRef.current?.click()} className="mt-3 flex w-full cursor-pointer flex-col items-center gap-1 rounded-xl border-2 border-dashed border-emerald-300 bg-white px-3 py-5 text-xs font-bold text-[#087A35] hover:bg-emerald-50">
                          <Upload className="h-5 w-5" /> Upload Resume
                        </button>
                      ) : (
                        <div className="mt-3 rounded-xl border border-emerald-200 bg-white p-3">
                          <p className="truncate text-xs font-bold text-[#065F2A]">✓ {resumeAsset.fileName}</p>
                          <p className="mt-0.5 text-[10px] text-slate-500">{formatFileSize(resumeAsset.sizeBytes)}</p>
                          <div className="mt-2 flex gap-2">
                            <button type="button" onClick={() => resumeInputRef.current?.click()} className="inline-flex items-center gap-1 text-[10px] font-bold text-[#1D4ED8]"><RefreshCw className="h-3 w-3" /> Replace</button>
                            <button type="button" onClick={() => setResumeAsset(null)} className="inline-flex items-center gap-1 text-[10px] font-bold text-rose-600"><Trash2 className="h-3 w-3" /> Remove</button>
                          </div>
                        </div>
                      )}
                      {docErrors.resume && <p className="mt-1 text-[11px] font-bold text-rose-600">{docErrors.resume}</p>}
                    </div>
                  </div>
                </div>

                {/* Step 6: Application Fee & Payment */}
                <div className="rounded-2xl border-2 border-emerald-200 bg-gradient-to-r from-emerald-50/80 via-white to-sky-50/70 p-4 sm:p-5">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <div className="inline-flex items-center gap-1.5 rounded-full bg-[#087A35] px-3 py-0.5 text-[10px] font-black uppercase text-white">
                        <ShieldCheck className="h-3.5 w-3.5" /> Application Fee &amp; Payment
                      </div>
                      <p className="mt-1.5 text-sm font-black text-[#0B2545]">
                        Post: {jobPost} · Category: {category || 'Select Category'}
                      </p>
                      <p className="text-xs font-semibold text-slate-600">
                        {feeInr === 0
                          ? <>No application fee required — <strong>Free Application (₹0)</strong></>
                          : hasCustomFee
                            ? <>Application Fee (All Categories): <strong>₹{feeInr}</strong></>
                            : <>General / OBC / EWS: <strong>₹400</strong> · SC / ST: <strong>₹350</strong></>}
                      </p>
                    </div>
                    <div className="rounded-xl border-2 border-emerald-300 bg-white px-4 py-2 text-right">
                      <p className="text-[10px] font-bold uppercase text-slate-500">Payable Fee</p>
                      <p className="text-2xl font-black text-[#065F2A]">{feeInr === 0 ? 'Free' : `₹${feeInr}`}</p>
                    </div>
                  </div>

                  {feeInr > 0 && !razorpayConfig?.enabled && (
                    <div className="mt-4 grid items-center gap-4 rounded-xl border border-emerald-200 bg-white p-4 md:grid-cols-12">
                      <div className="flex flex-col items-center md:col-span-4">
                        {qrSvg && <div className="rounded-lg border p-1.5 [&>svg]:h-32 [&>svg]:w-32" dangerouslySetInnerHTML={{ __html: qrSvg }} />}
                        <div className="mt-2 flex items-center gap-2 text-xs font-mono font-bold">
                          <span>{activeUpiId}</span>
                          <button type="button" onClick={() => { void navigator.clipboard?.writeText(activeUpiId); setCopiedUpi(true); setTimeout(() => setCopiedUpi(false), 2000); }} className="rounded bg-sky-100 px-2 py-0.5 text-[10px] text-[#1D4ED8]">
                            {copiedUpi ? 'Copied' : 'Copy'}
                          </button>
                        </div>
                      </div>
                      <div className="md:col-span-8">
                        <label className="block text-xs font-extrabold text-[#0B2545]">
                          <span className="flex items-center gap-1.5"><QrCode className="h-4 w-4 text-[#087A35]" /> UPI UTR / Transaction Reference Number <span className="text-rose-600">*</span></span>
                          <input
                            value={utrNumber}
                            onChange={(e) => setUtrNumber(e.target.value.replace(/[^a-zA-Z0-9-]/g, '').toUpperCase().slice(0, 40))}
                            placeholder={`Enter 12-digit UPI UTR after paying ₹${feeInr}`}
                            className={`mt-1.5 font-mono ${inputCls}`}
                          />
                        </label>
                      </div>
                    </div>
                  )}
                </div>

                {/* Declaration */}
                <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs text-slate-700">
                  <input
                    type="checkbox"
                    checked={declarationAccepted}
                    onChange={(e) => setDeclarationAccepted(e.target.checked)}
                    className="mt-0.5 h-4 w-4 accent-[#087A35]"
                  />
                  <span>
                    I declare that all details, marks, documents, and resume submitted for <strong>{jobPost}</strong> at <strong>{organizationName}</strong> are true and genuine. I understand only one application is allowed per Email ID or Mobile Number. <span className="font-black text-rose-600">*</span>
                  </span>
                </label>

                {/* Submit & Reset */}
                <div className="flex flex-wrap items-center justify-center gap-4 pt-1">
                  <button
                    type="submit"
                    disabled={busy}
                    className="inline-flex min-w-60 cursor-pointer items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#0B2545] via-[#1D4ED8] to-[#087A35] px-7 py-3 text-sm font-black text-white shadow-md hover:brightness-110 disabled:opacity-60"
                  >
                    {busy ? (
                      <><Loader2 className="h-4 w-4 animate-spin" /> Processing &amp; Generating ID…</>
                    ) : feeInr > 0 && razorpayConfig?.enabled ? (
                      <><CreditCard className="h-4 w-4" /> Pay ₹{feeInr} via Razorpay &amp; Submit</>
                    ) : (
                      <><Briefcase className="h-4 w-4" /> Submit Job Application &amp; Generate ID</>
                    )}
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={handleReset}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border-2 border-slate-300 bg-white px-6 py-3 text-sm font-extrabold text-slate-700 hover:bg-slate-50"
                  >
                    <RotateCcw className="h-4 w-4" /> Reset
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
