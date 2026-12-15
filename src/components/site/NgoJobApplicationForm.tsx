import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Briefcase,
  Building2,
  Calendar,
  Check,
  CheckCircle2,
  Copy,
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
import { generateQrSvgMarkup } from '../../utils/qrCode';
import { buildUpiUri, formatInrFromPaise, isValidUtr } from '../../utils/subscription';

export type JobPostOption = 'District Coordinator' | 'Block Coordinator';
export type JobCategoryOption = 'General' | 'OBC-NCL' | 'SC' | 'ST' | 'Gen-EWS';

interface UploadedFileAsset {
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  dataUrl: string;
}

interface JobApplicationReceipt {
  id: string;
  applicationNumber: string;
  jobPost: string;
  category: string;
  feePaise: number;
  paymentReference?: string;
  status: string;
  createdAt?: string;
  applicantName: string;
  email: string;
  mobile: string;
  district: string;
  state: string;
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
  onClose: () => void;
}

const INDIAN_STATES = [
  'Madhya Pradesh', 'Uttar Pradesh', 'Rajasthan', 'Maharashtra', 'Delhi',
  'Bihar', 'Gujarat', 'Haryana', 'Karnataka', 'West Bengal', 'Tamil Nadu',
  'Telangana', 'Andhra Pradesh', 'Chhattisgarh', 'Jharkhand', 'Odisha',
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

function computeFeeInr(category: JobCategoryOption | ''): number {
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
  onClose,
}) => {
  const [jobPost, setJobPost] = useState<JobPostOption>('District Coordinator');
  const [fullName, setFullName] = useState('');
  const [gender, setGender] = useState<'Male' | 'Female' | 'Other' | ''>('');
  const [dateOfBirth, setDateOfBirth] = useState('');
  const [mobile, setMobile] = useState('');
  const [email, setEmail] = useState('');
  const [aadhaarNumber, setAadhaarNumber] = useState('');
  const [fatherName, setFatherName] = useState('');
  const [motherName, setMotherName] = useState('');
  const [category, setCategory] = useState<JobCategoryOption | ''>('');
  const [qualification, setQualification] = useState('');
  const [experience, setExperience] = useState('');
  const [stateName, setStateName] = useState('');
  const [district, setDistrict] = useState('');
  const [city, setCity] = useState('');
  const [pinCode, setPinCode] = useState('');
  const [address, setAddress] = useState('');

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
  const [copiedId, setCopiedId] = useState(false);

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

  const feeInr = computeFeeInr(category);
  const feePaise = feeInr * 100;
  const activeUpiId = paymentGateway?.upiId || '8816876007@jio';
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
    const extOk = /\.(pdf|docx?|jpe?g|png)$/i.test(file.name);
    if (!extOk) {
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
    setEmail('');
    setAadhaarNumber('');
    setFatherName('');
    setMotherName('');
    setCategory('');
    setQualification('');
    setExperience('');
    setStateName('');
    setDistrict('');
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
    if (!gender) return 'Please select your Gender.';
    if (!dateOfBirth) return 'Please enter your Date of Birth.';
    if (!/^\d{10}$/.test(mobile.replace(/\D/g, ''))) return 'Please enter a valid 10-digit Mobile Number.';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) return 'Please enter a valid Email Address.';
    if (!/^\d{12}$/.test(aadhaarNumber.replace(/\D/g, ''))) return 'Please enter a valid 12-digit Aadhaar Number.';
    if (fatherName.trim().length < 2) return "Please enter Father's Name.";
    if (!category) return 'Please select your Category (General / OBC / SC / ST / EWS) to calculate fee.';
    if (qualification.trim().length < 2) return 'Please enter your Highest Qualification.';
    if (!stateName) return 'Please select your State.';
    if (district.trim().length < 2) return 'Please enter your District.';
    if (city.trim().length < 2) return 'Please enter your City / Block / Tehsil.';
    if (!/^\d{6}$/.test(pinCode.trim())) return 'Please enter a valid 6-digit PIN Code.';
    if (address.trim().length < 5) return 'Please enter your Full Address.';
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
    const slug = siteSlug || 'growindiango';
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
        fatherName: fatherName.trim(),
        motherName: motherName.trim(),
        aadhaarNumber: aadhaarNumber.replace(/\D/g, ''),
        dateOfBirth,
        gender,
        category,
        qualification: qualification.trim(),
        experience: experience.trim(),
        city: city.trim(),
        district: district.trim(),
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
      status: body.application.status,
      createdAt: body.application.createdAt,
      applicantName: fullName.trim(),
      email: email.trim(),
      mobile: mobile.replace(/\D/g, ''),
      district: district.trim(),
      state: stateName,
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

    const useRazorpay = Boolean(razorpayConfig?.enabled && siteSlug);
    if (!useRazorpay && !isValidUtr(utrNumber.trim())) {
      setError('Please pay the application fee via UPI QR and enter a valid 6–40 character UTR number.');
      return;
    }

    setBusy(true);
    try {
      if (useRazorpay && siteSlug) {
        const payRes = await openNgoRazorpayCheckout({
          siteSlug,
          orgName: organizationName,
          amountInr: feeInr,
          purpose: `Job Fee: ${jobPost} (${category})`.slice(0, 120),
          donorName: fullName.trim(),
          email: email.trim(),
          mobile: mobile.replace(/\D/g, ''),
          donorAddress: `${address.trim()}, ${city.trim()}, ${district.trim()}, ${stateName} - ${pinCode.trim()}`.slice(0, 320),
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

  const handlePrintSlip = () => {
    if (!receipt) return;
    const win = window.open('', '_blank', 'width=820,height=880');
    if (!win) {
      window.print();
      return;
    }
    const esc = (s: string) =>
      String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    win.document.write(`<!doctype html><html><head><meta charset="utf-8" /><title>Job Application - ${esc(receipt.applicationNumber)}</title>
    <style>
      body{font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;padding:28px;color:#0f172a}
      .card{max-width:740px;margin:0 auto;border:2px solid #0B2545;border-radius:14px;overflow:hidden}
      .hdr{background:#0B2545;color:#fff;padding:18px 24px;display:flex;justify-content:space-between;align-items:center}
      .idbox{margin:18px 24px;padding:14px 18px;border:2px dashed #15803D;background:#f0fdf4;border-radius:12px;text-align:center}
      .idnum{font-family:monospace;font-size:26px;font-weight:900;color:#14532d;letter-spacing:2px}
      .grid{display:grid;grid-template-columns:1fr 1fr;gap:12px 20px;padding:0 24px 24px;font-size:13px}
      .lbl{font-size:11px;font-weight:700;color:#64748b;text-transform:uppercase}
      .val{font-weight:700;margin-top:2px}
    </style></head><body><div class="card">
    <div class="hdr"><div><h2 style="margin:0">${esc(organizationName)}</h2><p style="margin:4px 0 0;font-size:12px;color:#cbd5e1">Official Recruitment Acknowledgement Slip</p></div>
    <span style="background:#16a34a;padding:5px 12px;border-radius:999px;font-size:11px;font-weight:800">SUBMITTED</span></div>
    <div class="idbox"><div class="lbl">Application / Candidate ID</div><div class="idnum">${esc(receipt.applicationNumber)}</div></div>
    <div class="grid">
      <div><div class="lbl">Post Applied For</div><div class="val">${esc(receipt.jobPost)}</div></div>
      <div><div class="lbl">Category</div><div class="val">${esc(receipt.category)}</div></div>
      <div><div class="lbl">Applicant Name</div><div class="val">${esc(receipt.applicantName)}</div></div>
      <div><div class="lbl">Fee Paid</div><div class="val">${formatInrFromPaise(receipt.feePaise)}</div></div>
      <div><div class="lbl">Payment Reference</div><div class="val">${esc(receipt.paymentReference || 'Recorded')}</div></div>
      <div><div class="lbl">District / State</div><div class="val">${esc(receipt.district)}, ${esc(receipt.state)}</div></div>
      <div><div class="lbl">Email</div><div class="val">${esc(receipt.email)}</div></div>
      <div><div class="lbl">Mobile</div><div class="val">${esc(receipt.mobile)}</div></div>
    </div></div></body></html>`);
    win.document.close();
    win.focus();
    window.setTimeout(() => { try { win.print(); } catch {} }, 300);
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
          <span className="text-[11px] font-bold text-emerald-300">
            Official Job &amp; Recruitment Application Portal
          </span>
        </div>
      </div>

      {/* Main Sheet */}
      <div className="mx-auto max-w-6xl px-3 py-5 sm:px-6 sm:py-8">
        <div className="relative overflow-hidden rounded-2xl border-2 border-[#0B2545]/20 bg-white shadow-xl">
          <div className="h-2 w-full bg-gradient-to-r from-[#0B2545] via-[#1D4ED8] to-[#087A35]" />

          {!brandingRemoved && (
            <div aria-hidden="true" className="pointer-events-none absolute inset-0 z-0 flex items-center justify-center overflow-hidden select-none">
              <div className="-rotate-24 flex flex-col items-center opacity-[0.05]">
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
                <p className="mt-0.5 text-sm font-black text-[#0B2545]">{jobPost}</p>
                <p className="mt-0.5 text-xs font-black text-[#1D4ED8]">
                  Application Fee: ₹{feeInr} {category ? `(${category})` : '(Gen/OBC ₹400 · SC/ST ₹350)'}
                </p>
                {deadline && <p className="mt-0.5 text-[10px] font-bold text-slate-600">Last Date: {deadline}</p>}
              </div>
            </div>

            <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 pt-3">
              <span className="inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-[#0B2545] to-[#087A35] px-5 py-1.5 text-sm font-black text-white shadow-xs">
                <Briefcase className="h-4 w-4 text-[#FACC15]" />
                Job &amp; Recruitment Application Form
              </span>
              <span className="rounded-full border border-rose-200 bg-rose-50 px-3 py-1 text-[11px] font-bold text-rose-700">
                Fields marked with * are mandatory
              </span>
            </div>
          </div>

          <div className="relative z-10 px-4 py-6 sm:px-8">
            {error && (
              <div role="alert" className="mb-5 flex items-start gap-2 rounded-xl border-2 border-rose-300 bg-rose-50 px-4 py-3 text-xs font-bold text-rose-800">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
                <span>{error}</span>
              </div>
            )}

            {receipt ? (
              <div className="mx-auto max-w-2xl space-y-5 py-4 text-center">
                <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-emerald-100 text-[#087A35]">
                  <CheckCircle2 className="h-9 w-9" />
                </div>
                <div>
                  <h2 className="text-2xl font-black text-[#065F2A]">Job Application Submitted Successfully!</h2>
                  <p className="mt-1 text-xs font-medium text-slate-600">
                    Your recruitment form and fee payment have been recorded for <strong>{organizationName}</strong>.
                  </p>
                </div>

                <div className="rounded-2xl border-2 border-[#087A35]/40 bg-gradient-to-br from-emerald-50 to-sky-50 p-6 shadow-sm">
                  <p className="text-[11px] font-black uppercase tracking-wider text-[#087A35]">Generated Application ID</p>
                  <div className="mt-2 flex items-center justify-center gap-2">
                    <span className="font-mono text-3xl font-black tracking-wider text-[#0B2545]">
                      {receipt.applicationNumber}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        void navigator.clipboard?.writeText(receipt.applicationNumber);
                        setCopiedId(true);
                        window.setTimeout(() => setCopiedId(false), 2000);
                      }}
                      className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-emerald-300 bg-white px-2.5 py-1.5 text-xs font-bold text-[#065F2A] hover:bg-emerald-50"
                    >
                      {copiedId ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                      {copiedId ? 'Copied' : 'Copy ID'}
                    </button>
                  </div>

                  <div className="mt-4 grid gap-2 border-t border-emerald-200/80 pt-4 text-left text-xs sm:grid-cols-2">
                    <div><span className="font-bold text-slate-500">Post:</span> <strong className="text-[#0B2545]">{receipt.jobPost}</strong></div>
                    <div><span className="font-bold text-slate-500">Category:</span> <strong className="text-[#0B2545]">{receipt.category}</strong></div>
                    <div><span className="font-bold text-slate-500">Applicant:</span> <strong className="text-[#0B2545]">{receipt.applicantName}</strong></div>
                    <div><span className="font-bold text-slate-500">Fee Paid:</span> <strong className="text-[#065F2A]">{formatInrFromPaise(receipt.feePaise)}</strong></div>
                    <div className="sm:col-span-2"><span className="font-bold text-slate-500">Payment Ref:</span> <strong className="font-mono text-[#0B2545]">{receipt.paymentReference || 'Recorded'}</strong></div>
                  </div>
                </div>

                <div className="flex flex-wrap justify-center gap-3">
                  <button
                    type="button"
                    onClick={handlePrintSlip}
                    className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-[#0B2545] px-5 py-2.5 text-xs font-black text-white shadow-sm hover:bg-[#1D4ED8]"
                  >
                    <Printer className="h-4 w-4" /> Print / Save Acknowledgement
                  </button>
                  <button
                    type="button"
                    onClick={onClose}
                    className="cursor-pointer rounded-xl border border-slate-300 bg-white px-5 py-2.5 text-xs font-extrabold text-slate-700 hover:bg-slate-50"
                  >
                    Back to Website
                  </button>
                </div>
              </div>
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

                {/* Step 2: Applicant Details */}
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
                      <option value="">Select Category (Gen/OBC ₹400 · SC/ST ₹350)</option>
                      {JOB_CATEGORIES.map((c) => (
                        <option key={c.value} value={c.value}>{c.label} — ₹{c.feeInr}</option>
                      ))}
                    </select>
                  </label>

                  <label className="text-xs font-extrabold text-slate-800">
                    <span className="flex items-center gap-1.5"><Phone className="h-3.5 w-3.5 text-[#087A35]" /> Mobile Number <span className="text-rose-600">*</span></span>
                    <input required type="tel" maxLength={10} value={mobile} onChange={(e) => setMobile(e.target.value.replace(/\D/g, '').slice(0, 10))} placeholder="10-digit mobile number" className={`mt-1 ${inputCls}`} />
                  </label>

                  <label className="text-xs font-extrabold text-slate-800">
                    <span className="flex items-center gap-1.5"><Mail className="h-3.5 w-3.5 text-[#087A35]" /> Email Address <span className="text-rose-600">*</span></span>
                    <input required type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Enter email address" className={`mt-1 ${inputCls}`} />
                  </label>

                  <label className="text-xs font-extrabold text-slate-800">
                    <span className="flex items-center gap-1.5"><IdCard className="h-3.5 w-3.5 text-[#087A35]" /> Aadhaar Number <span className="text-rose-600">*</span></span>
                    <input required maxLength={12} value={aadhaarNumber} onChange={(e) => setAadhaarNumber(e.target.value.replace(/\D/g, '').slice(0, 12))} placeholder="12-digit Aadhaar number" className={`mt-1 ${inputCls}`} />
                  </label>

                  <label className="text-xs font-extrabold text-slate-800">
                    <span className="flex items-center gap-1.5"><GraduationCap className="h-3.5 w-3.5 text-[#087A35]" /> Highest Qualification <span className="text-rose-600">*</span></span>
                    <input required value={qualification} onChange={(e) => setQualification(e.target.value)} placeholder="e.g. Graduate, MBA, 12th Pass" className={`mt-1 ${inputCls}`} />
                  </label>

                  <label className="text-xs font-extrabold text-slate-800">
                    <span className="flex items-center gap-1.5"><Building2 className="h-3.5 w-3.5 text-[#087A35]" /> Work Experience (Optional)</span>
                    <input value={experience} onChange={(e) => setExperience(e.target.value)} placeholder="e.g. 2 years in NGO / Field work" className={`mt-1 ${inputCls}`} />
                  </label>

                  <label className="text-xs font-extrabold text-slate-800">
                    <span className="flex items-center gap-1.5"><MapPin className="h-3.5 w-3.5 text-[#087A35]" /> State <span className="text-rose-600">*</span></span>
                    <select required value={stateName} onChange={(e) => setStateName(e.target.value)} className={`mt-1 ${inputCls}`}>
                      <option value="">Select State</option>
                      {INDIAN_STATES.map((st) => <option key={st} value={st}>{st}</option>)}
                    </select>
                  </label>

                  <label className="text-xs font-extrabold text-slate-800">
                    <span className="flex items-center gap-1.5"><MapPin className="h-3.5 w-3.5 text-[#087A35]" /> District <span className="text-rose-600">*</span></span>
                    <input required value={district} onChange={(e) => setDistrict(e.target.value)} placeholder="Enter district" className={`mt-1 ${inputCls}`} />
                  </label>

                  <label className="text-xs font-extrabold text-slate-800">
                    <span className="flex items-center gap-1.5"><MapPin className="h-3.5 w-3.5 text-[#087A35]" /> City / Block / Tehsil <span className="text-rose-600">*</span></span>
                    <input required value={city} onChange={(e) => setCity(e.target.value)} placeholder="Enter city / block" className={`mt-1 ${inputCls}`} />
                  </label>

                  <label className="text-xs font-extrabold text-slate-800">
                    <span className="flex items-center gap-1.5"><Home className="h-3.5 w-3.5 text-[#087A35]" /> PIN Code <span className="text-rose-600">*</span></span>
                    <input required maxLength={6} value={pinCode} onChange={(e) => setPinCode(e.target.value.replace(/\D/g, '').slice(0, 6))} placeholder="6-digit PIN code" className={`mt-1 ${inputCls}`} />
                  </label>

                  <label className="text-xs font-extrabold text-slate-800 md:col-span-2 lg:col-span-3">
                    <span className="flex items-center gap-1.5"><Home className="h-3.5 w-3.5 text-[#087A35]" /> Full Address <span className="text-rose-600">*</span></span>
                    <input required value={address} onChange={(e) => setAddress(e.target.value)} placeholder="House No., Street, Village/Area, Landmark" className={`mt-1 ${inputCls}`} />
                  </label>
                </div>

                {/* Step 3: Documents Upload (Photo, Signature, Resume) */}
                <div className="border-t border-slate-200 pt-5">
                  <div className="mb-3 flex items-center gap-2">
                    <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-[#0B2545] text-xs font-black text-white">2</span>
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

                {/* Step 4: Application Fee & Payment */}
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
                        General / OBC / EWS: <strong>₹400</strong> · SC / ST: <strong>₹350</strong>
                      </p>
                    </div>
                    <div className="rounded-xl border-2 border-emerald-300 bg-white px-4 py-2 text-right">
                      <p className="text-[10px] font-bold uppercase text-slate-500">Payable Fee</p>
                      <p className="text-2xl font-black text-[#065F2A]">₹{feeInr}</p>
                    </div>
                  </div>

                  {!razorpayConfig?.enabled && (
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
                            placeholder="Enter 12-digit UPI UTR after paying ₹400 / ₹350"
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
                    I declare that all details, documents, and resume submitted for <strong>{jobPost}</strong> at <strong>{organizationName}</strong> are true and genuine. <span className="font-black text-rose-600">*</span>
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
                    ) : razorpayConfig?.enabled ? (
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
