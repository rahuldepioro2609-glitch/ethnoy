import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BadgeCheck,
  Building2,
  CalendarDays,
  Check,
  CheckCircle2,
  ChevronRight,
  Eye,
  EyeOff,
  FileCheck2,
  FileText,
  Globe2,
  HeartHandshake,
  Landmark,
  Mail,
  MapPin,
  ShieldCheck,
  Upload,
  UserRound,
  WalletCards,
  X,
} from 'lucide-react';
import { ApiError, apiRequest } from '../api';
import { BrandLogo } from './BrandLogo';
import { buildUpiUri, calculateSubscriptionTotals, formatInrFromPaise, type SubscriptionPackage, type SubscriptionSettings } from '../utils/subscription';
import { generateQrSvgMarkup } from '../utils/qrCode';
import { checkUsername, subdomainUrl } from '../utils/instituteWebsite';
import {
  ORGANIZATION_TYPES, ORG_TYPE_BY_CODE, TEMPLATE_BY_KEY, WEBSITE_TEMPLATES, suggestUsernameFromName,
  type OrgTypeCode, type TemplateFamily,
} from '../utils/websiteBuilder';

const DRAFT_KEY = 'eltnoy:institute-registration-draft:v1';
const GST_RATE = 0.18;

const steps = [
  'Organization Details',
  'Contact & Access',
  'Documents Upload',
  'Website Setup',
  'Review & Submit',
] as const;

const featureList = [
  { icon: Globe2, text: 'Online Examination (CBT / OMR / Objective)' },
  { icon: UserRound, text: 'Candidate Registration & Management' },
  { icon: FileText, text: 'Application & Form Management' },
  { icon: CheckCircle2, text: 'Result & Merit Processing' },
  { icon: FileCheck2, text: 'Admit Card & Hall Ticket' },
  { icon: BadgeCheck, text: 'Certificate & Verification' },
  { icon: Building2, text: 'Dedicated Organisation Dashboard' },
  { icon: ShieldCheck, text: 'Secure, Scalable & Reliable' },
];

const modules = [
  'Examination Management',
  'Candidate Registration',
  'Admit Card & Hall Ticket',
  'Result & Merit Processing',
  'Application & Form Setup',
  'Certificate & Verification',
  'Communication (SMS / Email)',
  'Reports & Analytics',
] as const;

interface RegistrationFields {
  organizationName: string;
  organizationType: string;
  organizationTypeCode: string;
  portalMode: string;
  websiteUsername: string;
  templateFamily: string;
  loginId: string;
  registrationNumber: string;
  registrationDate: string;
  establishmentYear: string;
  panNumber: string;
  gstNumber: string;
  registrationAuthority: string;
  website: string;
  about: string;
  address: string;
  state: string;
  district: string;
  city: string;
  pinCode: string;
  contactName: string;
  designation: string;
  mobile: string;
  email: string;
  alternateMobile: string;
  alternateEmail: string;
  landline: string;
  whatsapp: string;
  alternateContactPerson: string;
  adminEmail: string;
  password: string;
  confirmPassword: string;
}

type RegistrationField = keyof RegistrationFields;

const emptyFields: RegistrationFields = {
  organizationName: '',
  organizationType: 'School',
  organizationTypeCode: 'ET-001',
  portalMode: 'website_erp_lms',
  websiteUsername: '',
  templateFamily: 'premium_modern',
  loginId: '',
  registrationNumber: '',
  registrationDate: '',
  establishmentYear: '',
  panNumber: '',
  gstNumber: '',
  registrationAuthority: '',
  website: '',
  about: '',
  address: '',
  state: '',
  district: '',
  city: '',
  pinCode: '',
  contactName: '',
  designation: '',
  mobile: '',
  email: '',
  alternateMobile: '',
  alternateEmail: '',
  landline: '',
  whatsapp: '',
  alternateContactPerson: '',
  adminEmail: '',
  password: '',
  confirmPassword: '',
};

const draftFieldKeys: RegistrationField[] = [
  'organizationName', 'organizationType', 'organizationTypeCode', 'portalMode', 'websiteUsername', 'templateFamily', 'loginId', 'registrationNumber', 'registrationDate',
  'establishmentYear', 'panNumber', 'gstNumber', 'registrationAuthority', 'website', 'about',
  'address', 'state', 'district', 'city', 'pinCode', 'contactName', 'designation', 'mobile',
  'email', 'alternateMobile', 'alternateEmail', 'landline', 'whatsapp', 'alternateContactPerson',
  'adminEmail',
];

interface DraftState {
  fields: RegistrationFields;
  permissions: string[];
  emailUpdates: boolean;
  smsUpdates: boolean;
  selectedPlan: number;
  step: number;
}

const blankDraft: DraftState = {
  fields: emptyFields,
  permissions: [],
  emailUpdates: false,
  smsUpdates: false,
  selectedPlan: 1,
  step: 1,
};

function readDraft(): DraftState {
  if (typeof window === 'undefined') return blankDraft;
  try {
    const raw = window.localStorage.getItem(DRAFT_KEY);
    if (!raw) return blankDraft;
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== 'object' || parsed === null) return blankDraft;
    const record = parsed as Record<string, unknown>;
    const rawFields = typeof record.fields === 'object' && record.fields !== null
      ? record.fields as Record<string, unknown>
      : {};
    const fields = { ...emptyFields };
    for (const key of draftFieldKeys) {
      if (typeof rawFields[key] === 'string') fields[key] = rawFields[key];
    }
    fields.adminEmail = fields.email;
    return {
      fields,
      permissions: Array.isArray(record.permissions) ? record.permissions.filter((value): value is string => typeof value === 'string' && modules.includes(value as typeof modules[number])) : [],
      emailUpdates: record.emailUpdates === true,
      smsUpdates: record.smsUpdates === true,
      selectedPlan: record.selectedPlan === 0 || record.selectedPlan === 2 ? record.selectedPlan : 1,
      step: typeof record.step === 'number' && Number.isInteger(record.step) ? Math.min(5, Math.max(1, record.step)) : 1,
    };
  } catch {
    return blankDraft;
  }
}

interface DocumentSpec {
  id: string;
  name: string;
  limit: number;
  imagesOnly?: boolean;
}

const DOCUMENT_CATEGORY_MAP: Record<string, string> = {
  'registration-certificate': 'Registration Certificate',
  'organization-pan': 'PAN Card',
  'address-proof': 'Address Proof',
  'authorized-id': 'Authorized Person’s ID Proof',
  'authorized-photo': 'Other Supporting Document',
  'recognition-certificate': 'Affiliation / Recognition Certificate',
  'gst-certificate': 'Organisation Recognition Certificate',
  'bank-details': 'Other Supporting Document',
  'institute-logo': 'Organisation Logo',
  'campus-photo': 'Other Supporting Document',
};

const mandatoryDocuments: DocumentSpec[] = [
  { id: 'registration-certificate', name: 'Registration / Incorporation Certificate', limit: 5 },
  { id: 'organization-pan', name: 'PAN Card of Organization', limit: 5 },
  { id: 'address-proof', name: 'Registered Address Proof', limit: 5 },
  { id: 'authorized-id', name: 'Authorized Person ID Proof', limit: 5 },
  { id: 'authorized-photo', name: 'Authorized Person Photograph', limit: 2, imagesOnly: true },
];

const optionalDocuments: DocumentSpec[] = [
  { id: 'recognition-certificate', name: 'Recognition / Affiliation Certificate', limit: 5 },
  { id: 'gst-certificate', name: 'GST Registration Certificate', limit: 5 },
  { id: 'bank-details', name: 'Cancelled Cheque / Bank Details', limit: 5 },
  { id: 'institute-logo', name: 'Institute Logo', limit: 2, imagesOnly: true },
  { id: 'campus-photo', name: 'Campus / Office Photo', limit: 5, imagesOnly: true },
];

const plans = [
  { years: 2, label: '2-Year Plan', price: 3000, descriptor: 'A practical start for your organisation' },
  { years: 5, label: '5-Year Plan', price: 5000, descriptor: 'Recommended for growing organisations', recommended: true },
  { years: 15, label: '15-Year Plan', price: 10000, descriptor: 'Best value · includes 50% future-service discount entitlement', bestValue: true },
] as const;

interface InstituteRegistrationWizardProps {
  onInstituteLogin: () => void;
  onSubmitted: (message: string, verification?: unknown) => void;
}

interface FieldProps {
  name: RegistrationField;
  label: string;
  fields: RegistrationFields;
  setField: (name: RegistrationField, value: string) => void;
  type?: React.HTMLInputTypeAttribute;
  required?: boolean;
  placeholder?: string;
  inputMode?: React.HTMLAttributes<HTMLInputElement>['inputMode'];
  maxLength?: number;
  min?: string | number;
  max?: string | number;
  pattern?: string;
  autoComplete?: string;
}

const Field: React.FC<FieldProps> = ({
  name, label, fields, setField, type = 'text', required, placeholder, inputMode,
  maxLength, min, max, pattern, autoComplete,
}) => (
  <label className="block min-w-0 text-sm font-semibold text-slate-700">
    {label}{required && <span className="ml-1 text-rose-600" aria-hidden="true">*</span>}
    <input
      type={type}
      required={required}
      value={fields[name]}
      onChange={(event) => setField(name, event.target.value)}
      placeholder={placeholder}
      inputMode={inputMode}
      maxLength={maxLength}
      min={min}
      max={max}
      pattern={pattern}
      autoComplete={autoComplete}
      className="mt-1.5 w-full rounded-xl border border-eltnoy-border bg-white px-3.5 py-3 text-sm font-normal text-eltnoy-ink outline-none transition placeholder:text-slate-400 focus:border-brand-600 focus:ring-4 focus:ring-brand-600/10"
    />
  </label>
);

const CardTitle: React.FC<{ icon: React.ElementType; title: string; subtitle?: string }> = ({ icon: Icon, title, subtitle }) => (
  <div className="mb-5 flex items-start gap-3">
    <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-700"><Icon className="h-5 w-5" /></span>
    <div>
      <h2 className="text-base font-extrabold text-eltnoy-navy-800">{title}</h2>
      {subtitle && <p className="mt-0.5 text-xs leading-5 text-slate-500">{subtitle}</p>}
    </div>
  </div>
);

function displayFileSize(size: number): string {
  return size < 1024 * 1024 ? `${Math.max(1, Math.round(size / 1024))} KB` : `${(size / (1024 * 1024)).toFixed(2)} MB`;
}

export const InstituteRegistrationWizard: React.FC<InstituteRegistrationWizardProps> = ({ onInstituteLogin, onSubmitted }) => {
  const initialDraft = useMemo(readDraft, []);
  const [fields, setFields] = useState({ ...initialDraft.fields, adminEmail: initialDraft.fields.email });
  const [permissions, setPermissions] = useState<string[]>(initialDraft.permissions);
  const [emailUpdates, setEmailUpdates] = useState(initialDraft.emailUpdates);
  const [smsUpdates, setSmsUpdates] = useState(initialDraft.smsUpdates);
  const [selectedPlan, setSelectedPlan] = useState(initialDraft.selectedPlan);
  const [step, setStep] = useState(initialDraft.step);
  const [livePackages, setLivePackages] = useState<SubscriptionPackage[]>([]);
  const [liveSettings, setLiveSettings] = useState<SubscriptionSettings>({
    upiId: '8816876007@jio',
    upiPayeeName: 'ELTNOY',
    gstRateBps: 1800,
    domainRenewalFeePaise: 90000,
    maxReceiptBytes: 2_097_152,
  });
  const [payUtr, setPayUtr] = useState('');
  const [payDate, setPayDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [payPayer, setPayPayer] = useState('');
  const [payAmount, setPayAmount] = useState('');
  const [receiptFile, setReceiptFile] = useState<File | null>(null);
  const [uploadProgress, setUploadProgress] = useState<string | null>(null);
  const [copiedUpi, setCopiedUpi] = useState(false);
  const [couponInput, setCouponInput] = useState('');
  const [couponChecking, setCouponChecking] = useState(false);
  const [couponError, setCouponError] = useState('');
  const [appliedCoupon, setAppliedCoupon] = useState<{ code: string; packageCode: string | null; message: string } | null>(null);

  useEffect(() => {
    let active = true;
    const orgType = fields.organizationTypeCode || 'ET-001';
    fetch(`/api/public/subscription-packages?orgType=${encodeURIComponent(orgType)}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((payload: { packages?: SubscriptionPackage[]; settings?: SubscriptionSettings } | null) => {
        if (!active || !payload) return;
        if (Array.isArray(payload.packages) && payload.packages.length > 0) {
          setLivePackages(payload.packages);
          const highlightedIdx = payload.packages.findIndex((p) => p.isHighlighted);
          setSelectedPlan(highlightedIdx >= 0 ? highlightedIdx : 0);
        }
        if (payload.settings) setLiveSettings(payload.settings);
      })
      .catch(() => undefined);
    return () => { active = false; };
  }, [fields.organizationTypeCode]);
  const [files, setFiles] = useState<Record<string, File>>({});
  const [error, setError] = useState<string | null>(null);
  const [apiError, setApiError] = useState<string | null>(null);
  const [storageError, setStorageError] = useState(false);
  const [savedAt, setSavedAt] = useState<string | null>(null);
  const [passwordVisible, setPasswordVisible] = useState(false);
  const [confirmVisible, setConfirmVisible] = useState(false);
  const [declared, setDeclared] = useState(false);
  const [busy, setBusy] = useState(false);
  const [preview, setPreview] = useState<{ file: File; url: string } | null>(null);
  const [dragging, setDragging] = useState<string | null>(null);
  const [usernameStatus, setUsernameStatus] = useState<{ state: 'idle' | 'checking' | 'ok' | 'bad'; text: string }>({ state: 'idle', text: '' });
  const [templatePreview, setTemplatePreview] = useState<TemplateFamily | null>(null);
  const previewUrlRef = useRef<string | null>(null);
  const year = new Date().getFullYear();

  const setField = (name: RegistrationField, value: string) => {
    setFields((current) => {
      if (name === 'email' || name === 'adminEmail') {
        return { ...current, email: value, adminEmail: value };
      }
      return { ...current, [name]: value };
    });
  };

  const writeDraft = () => {
    try {
      const safeFields = Object.fromEntries(draftFieldKeys.map((key) => [key, fields[key]]));
      window.localStorage.setItem(DRAFT_KEY, JSON.stringify({
        fields: safeFields,
        permissions,
        emailUpdates,
        smsUpdates,
        selectedPlan,
        step,
      }));
      setStorageError(false);
      setSavedAt(new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }));
    } catch {
      setStorageError(true);
    }
  };

  useEffect(() => {
    const safeFields = Object.fromEntries(draftFieldKeys.map((key) => [key, fields[key]]));
    try {
      window.localStorage.setItem(DRAFT_KEY, JSON.stringify({
        fields: safeFields, permissions, emailUpdates, smsUpdates, selectedPlan, step,
      }));
      setStorageError(false);
    } catch {
      setStorageError(true);
    }
  }, [fields, permissions, emailUpdates, smsUpdates, selectedPlan, step]);

  useEffect(() => {
    const raw = fields.websiteUsername.trim();
    if (!raw) { setUsernameStatus({ state: 'idle', text: '' }); return; }
    const local = checkUsername(raw);
    if (!local.ok) { setUsernameStatus({ state: 'bad', text: local.reason }); return; }
    setUsernameStatus({ state: 'checking', text: 'Checking availability…' });
    const timer = window.setTimeout(() => {
      fetch(`/api/public/username-check?username=${encodeURIComponent(local.username)}`)
        .then((res) => (res.ok ? res.json() : null))
        .then((data: { available?: boolean; reason?: string; username?: string } | null) => {
          if (!data) { setUsernameStatus({ state: 'idle', text: '' }); return; }
          setUsernameStatus(data.available
            ? { state: 'ok', text: `Available · ${subdomainUrl(data.username || local.username)}` }
            : { state: 'bad', text: data.reason || 'This username is already taken.' });
        })
        .catch(() => setUsernameStatus({ state: 'idle', text: '' }));
    }, 350);
    return () => window.clearTimeout(timer);
  }, [fields.websiteUsername]);

  useEffect(() => () => {
    if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current);
  }, []);

  const closePreview = () => {
    if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current);
    previewUrlRef.current = null;
    setPreview(null);
  };

  const openPreview = (file: File) => {
    if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current);
    const url = URL.createObjectURL(file);
    previewUrlRef.current = url;
    setPreview({ file, url });
  };

  const addFile = (spec: DocumentSpec, file: File | undefined) => {
    if (!file) return;
    const supported = spec.imagesOnly
      ? ['image/jpeg', 'image/png'].includes(file.type)
      : ['application/pdf', 'image/jpeg', 'image/png'].includes(file.type);
    if (!supported) {
      setError(`${spec.name}: choose a ${spec.imagesOnly ? 'JPG or PNG image' : 'PDF, JPG, or PNG file'}.`);
      return;
    }
    if (file.size > spec.limit * 1024 * 1024) {
      setError(`${spec.name}: the maximum file size is ${spec.limit} MB.`);
      return;
    }
    setError(null);
    setFiles((current) => ({ ...current, [spec.id]: file }));
  };

  const requiredStepOne: Array<[RegistrationField, string]> = [
    ['organizationName', 'Organisation / Organization Name'],
    ['organizationType', 'Organization Type'],
    ['loginId', 'Organisation ID'],
    ['registrationNumber', 'Registration / Recognition Number'],
    ['registrationDate', 'Registration Date'],
    ['establishmentYear', 'Establishment Year'],
    ['registrationAuthority', 'Registration Authority'],
    ['about', 'Nature of Work / Brief About Organization'],
    ['address', 'Address'],
    ['state', 'State'],
    ['district', 'District'],
    ['city', 'City / Town'],
    ['pinCode', 'PIN Code'],
    ['contactName', 'Authorized Person Name'],
    ['designation', 'Designation'],
    ['mobile', 'Mobile Number'],
    ['email', 'Official Email'],
  ];

  const validateStep = (target: number): boolean => {
    setError(null);
    if (target === 1) {
      const missing = requiredStepOne.find(([key]) => !fields[key].trim());
      if (missing) {
        setError(`Please complete ${missing[1]}.`);
        return false;
      }
      if (fields.organizationName.trim().length < 2 || fields.registrationNumber.trim().length < 3) {
        setError('Organization name must have at least 2 characters and registration number at least 3 characters.');
        return false;
      }
      if (fields.loginId.trim().length < 4 || fields.loginId.trim().length > 50 || !/^[A-Za-z0-9._-]+$/.test(fields.loginId.trim())) {
        setError('Organisation ID must be 4–50 characters using letters, numbers, dots, underscores, or hyphens.');
        return false;
      }
      if (!/^[6-9]\d{9}$/.test(fields.mobile.replace(/\D/g, ''))) {
        setError('Enter a valid 10-digit Indian mobile number.');
        return false;
      }
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(fields.email.trim())) {
        setError('Enter a valid Official Email address.');
        return false;
      }
      if (fields.pinCode.trim().length < 4 || fields.pinCode.trim().length > 10) {
        setError('Enter a valid PIN Code.');
        return false;
      }
      if (fields.about.trim().length > 250) {
        setError('The organization description must be 250 characters or fewer.');
        return false;
      }
      if (fields.panNumber && !/^[A-Z]{5}\d{4}[A-Z]$/i.test(fields.panNumber.trim())) {
        setError('Enter a valid PAN number or leave it blank.');
        return false;
      }
      if (fields.gstNumber && !/^\d{2}[A-Z]{5}\d{4}[A-Z][A-Z0-9]Z[A-Z0-9]$/i.test(fields.gstNumber.trim())) {
        setError('Enter a valid GST number or leave it blank.');
        return false;
      }
    }
    if (target === 2) {
      if (!fields.adminEmail.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(fields.adminEmail.trim())) {
        setError('Enter a valid Admin Login Email.');
        return false;
      }
      if (!fields.password || fields.password.length < 12 || new TextEncoder().encode(fields.password).length > 72) {
        setError('Password must be at least 12 characters and no more than 72 UTF-8 bytes.');
        return false;
      }
      if (!(/[A-Z]/.test(fields.password) && /[a-z]/.test(fields.password) && /\d/.test(fields.password) && /[^A-Za-z0-9]/.test(fields.password))) {
        setError('Password must include uppercase and lowercase letters, a number, and a special character.');
        return false;
      }
      if (fields.password !== fields.confirmPassword) {
        setError('Password and Confirm Password do not match.');
        return false;
      }
      if (permissions.length === 0) {
        setError('Select at least one portal module.');
        return false;
      }
    }
    if (target === 3) {
      const missing = mandatoryDocuments.find((document) => !files[document.id]);
      if (missing) {
        setError(`Please select the mandatory document: ${missing.name}.`);
        return false;
      }
    }
    if (target === 4) {
      if (fields.websiteUsername.trim()) {
        const check = checkUsername(fields.websiteUsername);
        if (!check.ok) {
          setError(check.reason);
          return false;
        }
        if (usernameStatus.state === 'bad') {
          setError(usernameStatus.text || 'Choose an available website username.');
          return false;
        }
      }
    }
    return true;
  };

  const goToStep = (nextStep: number) => {
    setError(null);
    setStep(nextStep);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const next = () => {
    if (step < 5 && validateStep(step)) {
      if (step === 3 && !fields.websiteUsername.trim() && (fields.organizationName.trim() || fields.loginId.trim())) {
        setField('websiteUsername', suggestUsernameFromName(fields.organizationName || fields.loginId));
      }
      goToStep(step + 1);
    }
  };

  const registeredAddress = [
    fields.address,
    fields.city,
    fields.district,
    fields.state,
    fields.pinCode,
  ].map((value) => value.trim()).filter(Boolean).join(', ');

  const submit = async () => {
    setError(null);
    setApiError(null);
    if (!validateStep(1) || !validateStep(2) || !validateStep(3) || !validateStep(4)) {
      const invalidStep = !validateStep(1) ? 1 : !validateStep(2) ? 2 : !validateStep(3) ? 3 : 4;
      goToStep(invalidStep);
      return;
    }
    if (!declared) {
      setError('Please confirm the declaration before submitting.');
      return;
    }
    if (registeredAddress.length < 10 || registeredAddress.length > 500) {
      setError('The registered address must be between 10 and 500 characters.');
      return;
    }
    setBusy(true);
    setUploadProgress('Creating organisation registration…');
    try {
      const activePkg = livePackages[selectedPlan];
      const fallbackCode = selectedPlan === 0 ? '2_year' : selectedPlan === 1 ? '5_year' : '15_year';
      const chosenPackageCode = activePkg?.code ?? fallbackCode;
      const trimmedUtr = payUtr.trim();
      const subscriptionPayment = !appliedCoupon && trimmedUtr.length >= 6
        ? {
            packageCode: chosenPackageCode,
            utrNumber: trimmedUtr,
            amountPaidInr: Number(payAmount || total),
            paymentDate: payDate,
            payerName: (payPayer.trim() || fields.organizationName.trim()),
          }
        : undefined;
      const checkedUser = checkUsername(fields.websiteUsername);
      const response = await apiRequest<{ message: string; instituteCode?: string; primaryDomain?: string; websiteUsername?: string; verification?: unknown }>('/api/center/register', {
        method: 'POST',
        body: JSON.stringify({
          loginId: fields.loginId.trim(),
          name: fields.organizationName.trim(),
          contactEmail: fields.email.trim(),
          contactMobile: fields.mobile.trim(),
          registrationNumber: fields.registrationNumber.trim(),
          registeredAddress,
          website: fields.website.trim(),
          about: fields.about.trim(),
          contactName: fields.contactName.trim(),
          designation: fields.designation.trim(),
          registrationAuthority: fields.registrationAuthority.trim(),
          registrationDate: fields.registrationDate.trim(),
          establishmentYear: fields.establishmentYear.trim(),
          panNumber: fields.panNumber.trim(),
          gstNumber: fields.gstNumber.trim(),
          alternateMobile: fields.alternateMobile.trim(),
          alternateEmail: fields.alternateEmail.trim(),
          state: fields.state.trim(),
          district: fields.district.trim(),
          city: fields.city.trim(),
          pinCode: fields.pinCode.trim(),
          organizationTypeCode: fields.organizationTypeCode || 'ET-001',
          portalMode: (fields.portalMode === 'website_only' ? 'website_only' : 'website_erp_lms'),
          templateFamily: fields.templateFamily || 'premium_modern',
          ...(checkedUser.ok ? { websiteUsername: checkedUser.username } : {}),
          password: fields.password,
          ...(appliedCoupon ? { subscriptionCouponCode: appliedCoupon.code, subscriptionPackageCode: chosenPackageCode } : {}),
          ...(subscriptionPayment ? { subscriptionPayment } : {}),
        }),
      });

      const uploadWithTimeout = async (url: string, file: File, timeoutMs = 45_000): Promise<{ ok: boolean; error?: string }> => {
        const controller = new AbortController();
        const timer = window.setTimeout(() => controller.abort(), timeoutMs);
        try {
          const res = await fetch(url, {
            method: 'POST',
            credentials: 'include',
            headers: { 'Content-Type': 'application/octet-stream' },
            body: file,
            signal: controller.signal,
          });
          if (res.ok) return { ok: true };
          const body = await res.json().catch(() => null) as { error?: string } | null;
          return { ok: false, error: body?.error || `HTTP ${res.status}` };
        } catch (err) {
          if (err instanceof DOMException && err.name === 'AbortError') {
            return { ok: false, error: `timed out after ${Math.round(timeoutMs / 1000)}s` };
          }
          return { ok: false, error: err instanceof Error ? err.message : 'network error' };
        } finally {
          window.clearTimeout(timer);
        }
      };

      const docEntries = Object.entries(files);
      let uploadedDocsCount = 0;
      const failedUploads: string[] = [];
      for (let idx = 0; idx < docEntries.length; idx += 1) {
        const [slotId, file] = docEntries[idx];
        const category = DOCUMENT_CATEGORY_MAP[slotId] ?? 'Other Supporting Document';
        setUploadProgress(`Uploading document ${idx + 1} of ${docEntries.length}: ${file.name}…`);
        const upResult = await uploadWithTimeout(
          `/api/institution-document-submission/documents?category=${encodeURIComponent(category)}&filename=${encodeURIComponent(file.name)}`,
          file,
        );
        if (upResult.ok) uploadedDocsCount += 1;
        else failedUploads.push(`${file.name} (${upResult.error ?? 'upload failed'})`);
      }

      let receiptUploaded = false;
      if (receiptFile && subscriptionPayment) {
        setUploadProgress(`Uploading payment receipt: ${receiptFile.name}…`);
        const recResult = await uploadWithTimeout(
          `/api/institution-document-submission/payment-receipt?filename=${encodeURIComponent(receiptFile.name)}`,
          receiptFile,
        );
        if (recResult.ok) receiptUploaded = true;
        else failedUploads.push(`Payment Receipt (${receiptFile.name}: ${recResult.error ?? 'upload failed'})`);
      }

      window.localStorage.removeItem(DRAFT_KEY);
      setFields((current) => ({ ...current, password: '', confirmPassword: '' }));
      const extraMeta = [
        response.instituteCode ? `Auto Organisation ID: ${response.instituteCode}` : '',
        response.primaryDomain ? `Reserved Domain: ${response.primaryDomain}` : '',
        uploadedDocsCount > 0 ? `${uploadedDocsCount} document(s) uploaded` : '',
        receiptUploaded ? 'Payment receipt uploaded' : '',
        failedUploads.length > 0 ? `Pending upload: ${failedUploads.join(', ')}` : '',
      ].filter(Boolean).join(' · ');
      onSubmitted(extraMeta ? `${response.message} (${extraMeta})` : response.message, response.verification);
    } catch (caught) {
      setApiError(caught instanceof ApiError ? caught.message : caught instanceof Error ? caught.message : 'Could not submit registration. Please try again.');
    } finally {
      setBusy(false);
      setUploadProgress(null);
    }
  };

  const passwordChecks = [
    { label: 'At least 12 characters', passed: fields.password.length >= 12 },
    { label: 'Uppercase and lowercase letters', passed: /[A-Z]/.test(fields.password) && /[a-z]/.test(fields.password) },
    { label: 'At least one number', passed: /\d/.test(fields.password) },
    { label: 'At least one special character', passed: /[^A-Za-z0-9]/.test(fields.password) },
  ];

  const activeLivePkg = livePackages[selectedPlan];
  const selected = activeLivePkg
    ? { years: activeLivePkg.validityYears, label: activeLivePkg.name, price: Math.round(activeLivePkg.baseFeePaise / 100), descriptor: activeLivePkg.benefitHighlight || '' }
    : (plans[selectedPlan] ?? plans[1]);
  const gst = Math.round(selected.price * GST_RATE);
  const total = selected.price + gst;
  const selectedDocuments = Object.entries(files).map(([id, file]) => ({
    id,
    file,
    name: [...mandatoryDocuments, ...optionalDocuments].find((item) => item.id === id)?.name ?? id,
  }));
  const reviewPairs: Array<{ title: string; step: number; rows: Array<[string, string]> }> = [
    {
      title: 'Organization Details',
      step: 1,
      rows: [
        ['Organization', fields.organizationName],
        ['Type', fields.organizationType],
        ...((fields.organizationTypeCode === 'ET-001' || fields.organizationTypeCode === 'ET-005')
          ? [['Setup Package', fields.portalMode === 'website_only' ? 'Normal Website Only' : 'Website + ERP & LMS System'] as [string, string]]
          : []),
        ['Organisation ID', fields.loginId],
        ['Registration No.', fields.registrationNumber],
        ['Authority', fields.registrationAuthority],
        ['Registration Date', fields.registrationDate],
        ['Established', fields.establishmentYear],
        ['PAN', fields.panNumber || 'Not provided'],
        ['GST', fields.gstNumber || 'Not provided'],
        ['Website', fields.website || 'Not provided'],
        ['About', fields.about],
      ],
    },
    {
      title: 'Registered Address',
      step: 1,
      rows: [
        ['Address', fields.address],
        ['City / Town', fields.city],
        ['District', fields.district],
        ['State', fields.state],
        ['PIN Code', fields.pinCode],
      ],
    },
    {
      title: 'Authorized Contact Person',
      step: 1,
      rows: [
        ['Name', fields.contactName],
        ['Designation', fields.designation],
        ['Mobile', fields.mobile],
        ['Official Email', fields.email],
        ['Alternate Mobile', fields.alternateMobile || 'Not provided'],
        ['Alternate Email', fields.alternateEmail || 'Not provided'],
      ],
    },
    {
      title: 'Portal Access (Admin Login)',
      step: 2,
      rows: [
        ['Admin Username', fields.loginId],
        ['Admin Login Email', fields.adminEmail],
        ['Password', '••••••••••••'],
        ['Communication', [emailUpdates && 'Email', smsUpdates && 'SMS'].filter(Boolean).join(', ') || 'No updates selected'],
      ],
    },
    {
      title: 'Website Setup',
      step: 4,
      rows: [
        ['Website Address', fields.websiteUsername ? subdomainUrl(fields.websiteUsername) : 'Configure after approval'],
        ['Template Design', TEMPLATE_BY_KEY[(fields.templateFamily as TemplateFamily) || 'premium_modern']?.name ?? 'Premium Modern'],
        ['Existing Website', fields.website || 'Not provided'],
      ],
    },
  ];

  return (
    <div className="min-h-screen bg-eltnoy-surface-muted text-eltnoy-ink">
      <header className="border-b border-eltnoy-border bg-white">
        <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-4 px-4 py-3 sm:px-7">
          <div className="flex flex-wrap items-center gap-x-5 gap-y-1">
            <a href="/" aria-label="ELTNOY home"><BrandLogo /></a>
            <span className="hidden h-9 border-l border-eltnoy-border sm:block" />
            <span className="text-sm font-bold text-eltnoy-navy-800">Organisation Registration Portal</span>
          </div>
          <div className="flex flex-wrap items-center gap-2 sm:gap-4">
            <nav aria-label="Main navigation" className="hidden items-center gap-4 text-xs font-semibold text-slate-600 lg:flex">
              <a href="/" className="hover:text-brand-700">Home</a>
              <a href="/#features" className="hover:text-brand-700">Features</a>
              <a href="/#institutions" className="hover:text-brand-700">Organisations</a>
              <a href="mailto:support@eltnoy.com" className="hover:text-brand-700">Help &amp; Support</a>
            </nav>
            <button type="button" onClick={onInstituteLogin} className="rounded-full bg-brand-700 px-4 py-2.5 text-xs font-extrabold text-white shadow-sm transition hover:bg-brand-600 sm:px-5 sm:text-sm">
              Organisation Login
            </button>
          </div>
        </div>
      </header>

      <div className="mx-auto grid max-w-[1440px] gap-5 px-4 py-5 sm:px-7 lg:grid-cols-[350px_minmax(0,1fr)] lg:gap-7 lg:py-7">
        <aside className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#1E1450] via-[#4C1D95] to-[#2A1B6B] p-6 text-white shadow-lg sm:p-8 lg:min-h-[calc(100vh-180px)]">
          <div className="absolute -right-20 -top-20 h-56 w-56 rounded-full border border-white/10" />
          <div className="relative flex h-full flex-col">
            <BrandLogo light />
            <div className="mt-8 inline-flex w-fit items-center gap-2 rounded-full border border-white/20 bg-white/10 px-3 py-1.5 text-[11px] font-bold text-purple-50">
              <Landmark className="h-3.5 w-3.5" /> ELTNOY Technology
            </div>
            <h1 className="mt-5 text-3xl font-black leading-tight tracking-tight sm:text-[2.15rem]">Partner with ELTNOY</h1>
            <p className="mt-3 text-sm leading-6 text-purple-100">
              Empower your organisation with a secure, connected examination and student management platform.
            </p>
            <ul className="mt-7 grid gap-3 sm:grid-cols-2 lg:grid-cols-1">
              {featureList.map(({ icon: Icon, text }) => (
                <li key={text} className="flex items-start gap-3 text-xs leading-5 text-purple-50">
                  <span className="mt-0.5 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-white/10 text-purple-200"><Icon className="h-3.5 w-3.5" /></span>
                  {text}
                </li>
              ))}
            </ul>
            <div className="mt-auto hidden border-t border-white/15 pt-5 text-xs font-bold tracking-wide text-purple-100 lg:block">
              <HeartHandshake className="mr-2 inline h-4 w-4" /> Your Future, Our Mission
            </div>
          </div>
        </aside>

        <section className="min-w-0 rounded-3xl border border-eltnoy-border bg-white p-4 shadow-sm sm:p-7 xl:p-9">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <p className="text-xs font-extrabold uppercase tracking-[0.16em] text-brand-700">Organisation onboarding</p>
              <h2 className="mt-1 text-2xl font-black tracking-tight text-eltnoy-navy-800 sm:text-3xl">Organization Registration</h2>
              <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-600">Complete each section to submit your organisation for Super Admin review.</p>
            </div>
            <button type="button" onClick={writeDraft} className="inline-flex items-center gap-2 rounded-xl border border-brand-200 px-3.5 py-2.5 text-xs font-bold text-brand-800 transition hover:bg-brand-50">
              <Check className="h-4 w-4" /> Save as Draft
            </button>
          </div>
          <div className="mt-3 min-h-5 text-xs">
            {storageError ? (
              <p role="status" className="text-amber-800">Draft could not be saved in this browser. You can continue, but your progress may not persist.</p>
            ) : savedAt ? (
              <p role="status" className="text-slate-500">Draft saved locally at {savedAt}. Passwords and selected files are never saved in the draft.</p>
            ) : (
              <p className="text-slate-500">Your progress is saved locally as you work. Passwords and selected files are excluded.</p>
            )}
          </div>

          <ol aria-label="Registration steps" className="mt-6 flex">
            {steps.map((label, index) => {
              const number = index + 1;
              const complete = number < step;
              const active = number === step;
              return (
                <li key={label} className="relative min-w-0 flex-1">
                  {index < steps.length - 1 && <span aria-hidden="true" className={`absolute left-1/2 right-[-50%] top-4 z-0 h-0.5 sm:top-5 ${complete ? 'bg-brand-600' : 'bg-slate-200'}`} />}
                  <button
                    type="button"
                    onClick={() => number < step && goToStep(number)}
                    disabled={number >= step}
                    aria-current={active ? 'step' : undefined}
                    className="group relative z-10 flex w-full flex-col items-center text-center disabled:cursor-default"
                  >
                    <span className={`flex h-8 w-8 items-center justify-center rounded-full text-xs font-black transition sm:h-10 sm:w-10 ${complete ? 'bg-brand-700 text-white' : active ? 'bg-brand-700 text-white ring-4 ring-brand-100' : 'bg-slate-100 text-slate-500'}`}>
                      {complete ? <Check className="h-4 w-4" /> : number}
                    </span>
                    <span className={`mt-2 hidden text-[10px] font-bold leading-4 sm:block lg:text-xs ${active ? 'text-brand-800' : complete ? 'text-slate-700' : 'text-slate-500'}`}>{label}</span>
                    <span className={`mt-2 text-[9px] font-bold sm:hidden ${active ? 'text-brand-800' : 'text-slate-500'}`}>{number} / 5</span>
                  </button>
                </li>
              );
            })}
          </ol>

          {(error || apiError) && (
            <div role="alert" className="mt-5 flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3.5 text-sm text-rose-800">
              <X className="mt-0.5 h-4 w-4 shrink-0" /> <span>{error ?? apiError}</span>
            </div>
          )}

          <div className="mt-7">
            {step === 1 && (
              <div className="space-y-5">
                <div className="rounded-2xl border border-eltnoy-border bg-white p-4 sm:p-6">
                  <CardTitle icon={Building2} title="Organization Details" subtitle="Choose your organization category and provide official registration details." />

                  <div className="mb-5">
                    <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                      <span className="text-sm font-semibold text-slate-700">Organization Category<span className="ml-1 text-rose-600">*</span></span>
                      {(() => {
                        const activeOrg = ORG_TYPE_BY_CODE[(fields.organizationTypeCode as OrgTypeCode) || 'ET-001'] ?? ORGANIZATION_TYPES[0];
                        return (
                          <span className="rounded-full bg-brand-50 px-2.5 py-1 text-[11px] font-bold text-brand-800">
                            Organisation ID Pattern: <span className="font-mono">{activeOrg.idPrefix}{'X'.repeat(activeOrg.idDigits)}</span>
                          </span>
                        );
                      })()}
                    </div>
                    <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                      {ORGANIZATION_TYPES.map((org) => {
                        const active = (fields.organizationTypeCode || 'ET-001') === org.code;
                        const dashboardTaglineByCode: Record<OrgTypeCode, string> = {
                          'ET-001': 'School ERP · Classes · Fees · Exams',
                          'ET-002': 'NGO Portal · Members · Volunteers · Donations',
                          'ET-003': 'Hospital · OPD · Doctors · Wards · Labs',
                          'ET-004': 'College · Depts · Faculty · Placements',
                          'ET-005': 'Academy · Batches · Test Series · LMS',
                          'ET-006': 'Industry · Inventory · B2B Orders · HR',
                          'ET-007': 'Govt · Schemes · Tenders · Circulars',
                          'ET-008': 'PSU · Projects · Tenders · Recruitment',
                        };
                        return (
                          <button
                            key={org.code}
                            type="button"
                            onClick={() => {
                              setFields((cur) => ({ ...cur, organizationTypeCode: org.code, organizationType: org.name }));
                            }}
                            className={`flex items-start justify-between gap-2 rounded-xl border-2 px-3 py-2.5 text-left transition ${active ? 'border-brand-600 bg-brand-50/80 shadow-xs ring-2 ring-brand-600/15' : 'border-slate-200 bg-white hover:border-brand-300 hover:bg-slate-50/70'}`}
                          >
                            <div className="min-w-0">
                              <span className={`inline-flex rounded-full border px-1.5 py-0.5 font-mono text-[9px] font-extrabold ${org.badgeClass}`}>{org.code}</span>
                              <p className="mt-1 truncate text-xs font-extrabold text-eltnoy-navy-800">{org.name}</p>
                              <p className="mt-0.5 line-clamp-2 text-[10px] leading-3.5 font-medium text-slate-500">{dashboardTaglineByCode[org.code]}</p>
                            </div>
                            {active ? (
                              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-brand-700" />
                            ) : (
                              <ChevronRight className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-300" />
                            )}
                          </button>
                        );
                      })}
                    </div>
                    {(() => {
                      const activeOrg = ORG_TYPE_BY_CODE[(fields.organizationTypeCode as OrgTypeCode) || 'ET-001'] ?? ORGANIZATION_TYPES[0];
                      const supportsPortalMode = activeOrg.code === 'ET-001' || activeOrg.code === 'ET-005';
                      const selectedMode = fields.portalMode === 'website_only' ? 'website_only' : 'website_erp_lms';
                      return (
                        <div className="mt-3 space-y-3">
                          <div className="rounded-xl border border-brand-100 bg-brand-50/50 px-3.5 py-2.5 text-xs text-slate-700">
                            <span className="font-extrabold text-eltnoy-navy-800">Dedicated {activeOrg.name} Dashboard: </span>
                            <span>Your portal unlocks tailored {activeOrg.name} modules ({activeOrg.defaultSections.slice(0, 5).join(', ')}) along with Website Builder, Staff Roles, Payments &amp; Reports.</span>
                          </div>
                          {supportsPortalMode && (
                            <div className="rounded-xl border border-slate-200 bg-white p-3.5">
                              <p className="text-xs font-extrabold text-eltnoy-navy-800">
                                Choose {activeOrg.name} Setup Package
                              </p>
                              <p className="mt-0.5 text-[11px] text-slate-500">
                                Select whether you want a public website only, or website plus full white-label ERP &amp; LMS student portal.
                              </p>
                              <div className="mt-2.5 grid gap-2.5 sm:grid-cols-2">
                                <button
                                  type="button"
                                  onClick={() => setFields((cur) => ({ ...cur, portalMode: 'website_only' }))}
                                  className={`rounded-xl border-2 px-3.5 py-3 text-left transition ${
                                    selectedMode === 'website_only'
                                      ? 'border-brand-600 bg-brand-50/70 ring-2 ring-brand-600/15'
                                      : 'border-slate-200 bg-slate-50/40 hover:border-brand-300'
                                  }`}
                                >
                                  <div className="flex items-center justify-between gap-2">
                                    <span className="text-xs font-extrabold text-eltnoy-navy-800">Normal Website Only</span>
                                    {selectedMode === 'website_only' && <CheckCircle2 className="h-4 w-4 shrink-0 text-brand-700" />}
                                  </div>
                                  <p className="mt-1 text-[11px] text-slate-600">
                                    Public {activeOrg.name} website, notices, gallery, admission enquiry &amp; contact page.
                                  </p>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setFields((cur) => ({ ...cur, portalMode: 'website_erp_lms' }))}
                                  className={`rounded-xl border-2 px-3.5 py-3 text-left transition ${
                                    selectedMode === 'website_erp_lms'
                                      ? 'border-brand-600 bg-brand-50/70 ring-2 ring-brand-600/15'
                                      : 'border-slate-200 bg-slate-50/40 hover:border-brand-300'
                                  }`}
                                >
                                  <div className="flex items-center justify-between gap-2">
                                    <span className="text-xs font-extrabold text-eltnoy-navy-800">
                                      Website + ERP &amp; LMS System
                                    </span>
                                    <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[9px] font-extrabold uppercase text-emerald-800">
                                      Full Suite
                                    </span>
                                  </div>
                                  <p className="mt-1 text-[11px] text-slate-600">
                                    Public website + white-label student portal, live classes, test series, attendance, fees &amp; report cards.
                                  </p>
                                </button>
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })()}
                  </div>

                  <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                    <Field name="organizationName" label="Organisation / Organization Name" fields={fields} setField={setField} required maxLength={120} />
                    <div>
                      <Field name="loginId" label="Choose Organisation ID (Center ID)" fields={fields} setField={setField} required min={4} maxLength={50} pattern="[A-Za-z0-9._-]+" placeholder="e.g. institute_name" />
                      <p className={`mt-1 text-[11px] font-semibold ${!fields.loginId ? 'text-slate-500' : /^[A-Za-z0-9._-]{4,50}$/.test(fields.loginId) ? 'text-emerald-700' : 'text-rose-700'}`}>
                        {fields.loginId ? (/^[A-Za-z0-9._-]{4,50}$/.test(fields.loginId) ? '✓ ID format is valid' : 'Use 4–50 letters, numbers, dots, underscores, or hyphens') : '4–50 characters · letters, numbers, . _ -'}
                      </p>
                    </div>
                    <Field name="registrationNumber" label="Registration / Recognition Number" fields={fields} setField={setField} required maxLength={100} />
                    <Field name="registrationDate" label="Registration Date" fields={fields} setField={setField} required type="date" />
                    <Field name="establishmentYear" label="Establishment Year" fields={fields} setField={setField} required type="number" min={1800} max={year} />
                    <Field name="registrationAuthority" label="Registration Authority" fields={fields} setField={setField} required maxLength={120} />
                    <Field name="panNumber" label="PAN Number (Optional)" fields={fields} setField={setField} maxLength={10} placeholder="ABCDE1234F" />
                    <Field name="gstNumber" label="GST Number (Optional)" fields={fields} setField={setField} maxLength={15} placeholder="15-character GSTIN" />
                    <label className="block text-sm font-semibold text-slate-700 sm:col-span-2 xl:col-span-3">Nature of Work / Brief About Organization<span className="ml-1 text-rose-600">*</span>
                      <textarea required maxLength={250} rows={3} value={fields.about} onChange={(event) => setField('about', event.target.value)} className="mt-1.5 w-full resize-y rounded-xl border border-eltnoy-border px-3.5 py-3 text-sm font-normal outline-none focus:border-brand-600 focus:ring-4 focus:ring-brand-600/10" />
                      <span className="mt-1 block text-right text-xs font-normal text-slate-500">{fields.about.length} / 250</span>
                    </label>
                  </div>
                </div>

                <div className="rounded-2xl border border-eltnoy-border bg-white p-4 sm:p-6">
                  <CardTitle icon={MapPin} title="Registered Address" />
                  <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                    <Field name="address" label="Address" fields={fields} setField={setField} required maxLength={180} />
                    <Field name="state" label="State" fields={fields} setField={setField} required maxLength={80} />
                    <Field name="district" label="District" fields={fields} setField={setField} required maxLength={80} />
                    <Field name="city" label="City / Town" fields={fields} setField={setField} required maxLength={80} />
                    <Field name="pinCode" label="PIN Code" fields={fields} setField={setField} required inputMode="numeric" maxLength={10} />
                  </div>
                </div>

                <div className="rounded-2xl border border-eltnoy-border bg-white p-4 sm:p-6">
                  <CardTitle icon={UserRound} title="Communication & Authorized Person" />
                  <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                    <Field name="contactName" label="Authorized Person Name" fields={fields} setField={setField} required maxLength={120} autoComplete="name" />
                    <Field name="designation" label="Designation" fields={fields} setField={setField} required maxLength={100} />
                    <Field name="mobile" label="Mobile Number" fields={fields} setField={setField} required type="tel" inputMode="numeric" maxLength={10} placeholder="10-digit Indian mobile" autoComplete="tel-national" />
                    <Field name="email" label="Official Email" fields={fields} setField={setField} required type="email" maxLength={254} autoComplete="email" />
                    <Field name="alternateMobile" label="Alternate Mobile (Optional)" fields={fields} setField={setField} type="tel" inputMode="numeric" maxLength={10} />
                    <Field name="alternateEmail" label="Alternate Email (Optional)" fields={fields} setField={setField} type="email" maxLength={254} />
                  </div>
                </div>
              </div>
            )}

            {step === 2 && (
              <div className="space-y-5">
                <div className="rounded-2xl border border-eltnoy-border bg-white p-4 sm:p-6">
                  <CardTitle icon={UserRound} title="Authorized Contact Person (Primary)" subtitle="This information is synced with Organization Details." />
                  <div className="grid gap-3 rounded-xl bg-eltnoy-surface-muted p-4 text-sm sm:grid-cols-3">
                    <p><span className="block text-xs text-slate-500">Name</span><strong>{fields.contactName || 'Complete Step 1'}</strong></p>
                    <p><span className="block text-xs text-slate-500">Mobile</span><strong>{fields.mobile || 'Complete Step 1'}</strong></p>
                    <p><span className="block text-xs text-slate-500">Email</span><strong className="break-all">{fields.email || 'Complete Step 1'}</strong></p>
                  </div>
                </div>
                <div className="rounded-2xl border border-eltnoy-border bg-white p-4 sm:p-6">
                  <CardTitle icon={Mail} title="Organisation Communication Details" />
                  <div className="grid gap-4 sm:grid-cols-2">
                    <Field name="landline" label="Landline (Optional)" fields={fields} setField={setField} type="tel" maxLength={20} />
                    <Field name="whatsapp" label="WhatsApp Number (Optional)" fields={fields} setField={setField} type="tel" inputMode="numeric" maxLength={16} />
                    <Field name="alternateContactPerson" label="Alternate Contact Person (Optional)" fields={fields} setField={setField} maxLength={120} />
                    <Field name="alternateMobile" label="Alternate Mobile (Optional)" fields={fields} setField={setField} type="tel" inputMode="numeric" maxLength={16} />
                  </div>
                </div>
                <div className="rounded-2xl border border-eltnoy-border bg-white p-4 sm:p-6">
                  <CardTitle icon={ShieldCheck} title="Organisation Admin Access (Portal Login)" subtitle="Use these credentials to sign in after approval. Keep them private." />
                  <div className="grid gap-4 sm:grid-cols-2">
                    <label className="block text-sm font-semibold text-slate-700">Admin Username / Login ID<span className="ml-1 text-rose-600">*</span>
                      <input readOnly value={fields.loginId} className="mt-1.5 w-full rounded-xl border border-eltnoy-border bg-slate-50 px-3.5 py-3 text-sm font-normal text-slate-700" />
                    </label>
                    <label className="block text-sm font-semibold text-slate-700">Admin Login Email<span className="ml-1 text-rose-600">*</span>
                      <input type="email" readOnly required value={fields.email} className="mt-1.5 w-full rounded-xl border border-eltnoy-border bg-slate-50 px-3.5 py-3 text-sm font-normal text-slate-700" />
                      <span className="mt-1 block text-xs font-normal text-slate-500">Synced with Official Email; the current registration API supports one contact email for account verification.</span>
                    </label>
                    <label className="block text-sm font-semibold text-slate-700">Password<span className="ml-1 text-rose-600">*</span>
                      <span className="relative mt-1.5 block">
                        <input type={passwordVisible ? 'text' : 'password'} autoComplete="new-password" maxLength={72} value={fields.password} onChange={(event) => setField('password', event.target.value)} className="w-full rounded-xl border border-eltnoy-border px-3.5 py-3 pr-12 text-sm font-normal outline-none focus:border-brand-600 focus:ring-4 focus:ring-brand-600/10" />
                        <button type="button" onClick={() => setPasswordVisible((visible) => !visible)} aria-label={passwordVisible ? 'Hide password' : 'Show password'} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500">{passwordVisible ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}</button>
                      </span>
                    </label>
                    <label className="block text-sm font-semibold text-slate-700">Confirm Password<span className="ml-1 text-rose-600">*</span>
                      <span className="relative mt-1.5 block">
                        <input type={confirmVisible ? 'text' : 'password'} autoComplete="new-password" maxLength={72} value={fields.confirmPassword} onChange={(event) => setField('confirmPassword', event.target.value)} className="w-full rounded-xl border border-eltnoy-border px-3.5 py-3 pr-12 text-sm font-normal outline-none focus:border-brand-600 focus:ring-4 focus:ring-brand-600/10" />
                        <button type="button" onClick={() => setConfirmVisible((visible) => !visible)} aria-label={confirmVisible ? 'Hide confirm password' : 'Show confirm password'} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500">{confirmVisible ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}</button>
                      </span>
                    </label>
                  </div>
                  <ul className="mt-3 grid gap-1 text-xs sm:grid-cols-2">
                    {passwordChecks.map(({ label, passed }) => <li key={label} className={passed ? 'text-emerald-700' : 'text-slate-500'}>{passed ? '✓' : '○'} {label}</li>)}
                  </ul>
                  <p className="mt-2 text-xs text-slate-500">The server requires at least 12 characters and accepts passwords up to 72 UTF-8 bytes.</p>
                </div>
                <div className="rounded-2xl border border-eltnoy-border bg-white p-4 sm:p-6">
                  <CardTitle icon={WalletCards} title="Access Permissions" subtitle="Select portal modules. Permissions can be adjusted after approval." />
                  <div className="grid gap-2 sm:grid-cols-2">
                    {modules.map((module) => (
                      <label key={module} className="flex cursor-pointer items-center gap-3 rounded-xl border border-eltnoy-border p-3 text-sm font-medium text-slate-700 hover:bg-brand-50/50">
                        <input type="checkbox" checked={permissions.includes(module)} onChange={(event) => setPermissions((current) => event.target.checked ? [...current, module] : current.filter((item) => item !== module))} className="h-4 w-4 accent-brand-700" />
                        {module}
                      </label>
                    ))}
                  </div>
                </div>
                <div className="rounded-2xl border border-eltnoy-border bg-white p-4 sm:p-6">
                  <CardTitle icon={Mail} title="Communication Preferences" />
                  <div className="flex flex-wrap gap-4">
                    <label className="flex items-center gap-2 text-sm text-slate-700"><input type="checkbox" checked={emailUpdates} onChange={(event) => setEmailUpdates(event.target.checked)} className="h-4 w-4 accent-brand-700" /> Email updates</label>
                    <label className="flex items-center gap-2 text-sm text-slate-700"><input type="checkbox" checked={smsUpdates} onChange={(event) => setSmsUpdates(event.target.checked)} className="h-4 w-4 accent-brand-700" /> SMS updates</label>
                  </div>
                </div>
              </div>
            )}

            {step === 3 && (
              <div className="space-y-5">
                <div className="grid gap-5 xl:grid-cols-2">
                  {[{ title: 'Mandatory Documents *', list: mandatoryDocuments }, { title: 'Optional Documents', list: optionalDocuments }].map(({ title, list }) => (
                    <section key={title} className="rounded-2xl border border-eltnoy-border bg-white p-4 sm:p-6">
                      <CardTitle icon={Upload} title={title} subtitle="PDF, JPG, or PNG · select one file per document." />
                      <div className="space-y-3">
                        {list.map((spec) => {
                          const file = files[spec.id];
                          return (
                            <div
                              key={spec.id}
                              onDragOver={(event) => { event.preventDefault(); setDragging(spec.id); }}
                              onDragLeave={() => setDragging(null)}
                              onDrop={(event) => { event.preventDefault(); setDragging(null); addFile(spec, event.dataTransfer.files[0]); }}
                              className={`rounded-xl border border-dashed p-3 transition ${dragging === spec.id ? 'border-brand-600 bg-brand-50' : 'border-slate-300 bg-slate-50/60'}`}
                            >
                              <div className="flex items-start justify-between gap-3">
                                <div className="min-w-0">
                                  <p className="text-xs font-bold text-slate-800">{spec.name}</p>
                                  <p className="mt-1 text-[11px] text-slate-500">Max {spec.limit} MB · {spec.imagesOnly ? 'JPG / PNG' : 'PDF / JPG / PNG'}</p>
                                  {file && <p className="mt-2 truncate text-xs font-semibold text-brand-800">{file.name}</p>}
                                </div>
                                <label className="shrink-0 cursor-pointer rounded-lg border border-brand-200 bg-white px-3 py-2 text-[11px] font-bold text-brand-800 hover:bg-brand-50">
                                  {file ? 'Replace' : 'Upload File'}
                                  <input type="file" accept={spec.imagesOnly ? 'image/jpeg,image/png' : 'application/pdf,image/jpeg,image/png'} onChange={(event) => { addFile(spec, event.target.files?.[0]); event.currentTarget.value = ''; }} className="sr-only" />
                                </label>
                              </div>
                              {!file && <p className="mt-2 text-[11px] text-slate-500">Drag &amp; drop file here or use Upload File.</p>}
                            </div>
                          );
                        })}
                      </div>
                    </section>
                  ))}
                </div>

                <section className="overflow-hidden rounded-2xl border border-eltnoy-border bg-white">
                  <div className="p-4 sm:p-5"><CardTitle icon={FileCheck2} title="Uploaded Documents Summary" subtitle="Selected files are held only in this browser until you leave the page." /></div>
                  {selectedDocuments.length ? (
                    <div className="overflow-x-auto">
                      <table className="w-full min-w-[600px] text-left text-xs">
                        <thead className="bg-eltnoy-surface-muted text-[11px] uppercase tracking-wide text-slate-600"><tr><th className="px-4 py-3">Document</th><th className="px-4 py-3">File name</th><th className="px-4 py-3">Size</th><th className="px-4 py-3">Actions</th></tr></thead>
                        <tbody className="divide-y divide-eltnoy-border">{selectedDocuments.map(({ id, file, name }) => (
                          <tr key={id}><td className="px-4 py-3 font-semibold">{name}</td><td className="max-w-56 truncate px-4 py-3">{file.name}</td><td className="px-4 py-3">{displayFileSize(file.size)}</td><td className="px-4 py-3"><div className="flex gap-2"><button type="button" onClick={() => openPreview(file)} className="font-bold text-brand-800 hover:underline">Preview</button><button type="button" onClick={() => setFiles((current) => { const updated = { ...current }; delete updated[id]; return updated; })} className="font-bold text-rose-700 hover:underline">Delete</button></div></td></tr>
                        ))}</tbody>
                      </table>
                    </div>
                  ) : <p className="px-5 pb-5 text-sm text-slate-500">No files selected yet.</p>}
                </section>
                <div className="rounded-2xl border border-brand-200 bg-brand-50/70 p-4 text-sm leading-6 text-brand-950">
                  <h3 className="font-extrabold">Document Submission Guidelines</h3>
                  <ul className="mt-2 list-disc space-y-1 pl-5 text-xs sm:text-sm">
                    <li>Ensure documents are clear, legible, and belong to this organization.</li>
                    <li>All selected files will be securely uploaded to ELTNOY private storage when you submit your registration in Step 5.</li>
                    <li>Super Admin will review and individually verify each document before final approval.</li>
                    <li>Files are not stored in browser localStorage; reselect them if you reload this page before submitting.</li>
                  </ul>
                </div>
              </div>
            )}

            {step === 4 && (
              <div className="space-y-5">
                {(() => {
                  const activeOrg = ORG_TYPE_BY_CODE[(fields.organizationTypeCode as OrgTypeCode) || 'ET-001'] ?? ORGANIZATION_TYPES[0];
                  const activeTpl = TEMPLATE_BY_KEY[(fields.templateFamily as TemplateFamily) || 'premium_modern'] ?? WEBSITE_TEMPLATES[0];
                  const previewSlug = fields.websiteUsername.trim() || suggestUsernameFromName(fields.organizationName || fields.loginId || 'yourinstitute');
                  return (
                    <div className="rounded-2xl border border-brand-200 bg-gradient-to-br from-brand-50/60 via-white to-white p-4 sm:p-6">
                      <CardTitle
                        icon={Globe2}
                        title="Official Website & Subdomain Setup"
                        subtitle="Configure your free ELTNOY micro-website. You can customize content anytime from your Organisation Dashboard after approval."
                      />

                      <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-brand-100 bg-white p-3.5 text-xs">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className={`inline-flex rounded-full border px-2 py-0.5 font-mono text-[10px] font-extrabold ${activeOrg.badgeClass}`}>{activeOrg.code}</span>
                          <span className="font-extrabold text-eltnoy-navy-800">{fields.organizationName || activeOrg.name}</span>
                          <span className="text-slate-400">·</span>
                          <span className="text-slate-600">ID Pattern: <span className="font-mono font-bold text-brand-700">{activeOrg.idPrefix}{'X'.repeat(activeOrg.idDigits)}</span></span>
                        </div>
                        <button type="button" onClick={() => goToStep(1)} className="font-bold text-brand-700 hover:underline">Change Category</button>
                      </div>

                      <div className="grid gap-4 lg:grid-cols-2">
                        <div className="rounded-xl border border-eltnoy-border bg-white p-4">
                          <label className="block text-sm font-semibold text-slate-700">
                            Reserve Website Username (Subdomain)
                            <div className="mt-1.5 flex gap-2">
                              <div className="flex min-w-0 flex-1 items-center overflow-hidden rounded-xl border border-eltnoy-border bg-white focus-within:border-brand-600 focus-within:ring-4 focus-within:ring-brand-600/10">
                                <input
                                  type="text"
                                  maxLength={40}
                                  value={fields.websiteUsername}
                                  onChange={(e) => setField('websiteUsername', e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ''))}
                                  placeholder="e.g. abcschool"
                                  className="min-w-0 flex-1 bg-transparent px-3.5 py-2.5 text-sm font-mono outline-none"
                                />
                                <span className="shrink-0 border-l border-eltnoy-border bg-slate-50 px-2.5 py-2.5 font-mono text-xs font-semibold text-slate-500">.eltnoy.com</span>
                              </div>
                              <button
                                type="button"
                                onClick={() => setField('websiteUsername', suggestUsernameFromName(fields.organizationName || fields.loginId || 'myorg'))}
                                className="shrink-0 rounded-xl border border-brand-200 bg-brand-50 px-3 py-2 text-xs font-bold text-brand-800 hover:bg-brand-100"
                              >
                                Auto-Suggest
                              </button>
                            </div>
                          </label>
                          <p className={`mt-2 text-xs font-semibold ${usernameStatus.state === 'ok' ? 'text-emerald-700' : usernameStatus.state === 'bad' ? 'text-rose-700' : 'text-slate-500'}`}>
                            {usernameStatus.text || 'Optional during registration — you can also reserve or change it later.'}
                          </p>
                          <div className="mt-3 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-[11px] text-slate-600">
                            <span className="font-semibold text-slate-500">Live URLs: </span>
                            <span className="font-mono font-bold text-brand-800">{subdomainUrl(previewSlug)}</span>
                            <span className="mx-1.5 text-slate-400">·</span>
                            <span className="font-mono font-semibold text-slate-700">eltnoy.com/i/{previewSlug}</span>
                          </div>
                        </div>

                        <div className="flex flex-col justify-between gap-3 rounded-xl border border-eltnoy-border bg-white p-4">
                          <Field name="website" label="Existing Official Website (Optional)" fields={fields} setField={setField} type="url" maxLength={200} placeholder="https://" />
                          <div className="rounded-lg border border-brand-100 bg-brand-50/50 p-3 text-xs text-slate-700">
                            <p className="font-bold text-eltnoy-navy-800">Included {activeOrg.name} Website Sections</p>
                            <p className="mt-1 leading-5 text-slate-600">{activeOrg.defaultSections.join(' · ')}</p>
                          </div>
                        </div>
                      </div>

                      <div className="mt-5 rounded-xl border border-eltnoy-border bg-white p-4">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <p className="text-sm font-bold text-eltnoy-navy-800">Choose Your Website Template (5 Designs)</p>
                            <p className="text-xs text-slate-500">Selected: <strong className="text-brand-800">{activeTpl.name}</strong> — {activeTpl.shortTag}</p>
                          </div>
                          <button
                            type="button"
                            onClick={() => setTemplatePreview((fields.templateFamily as TemplateFamily) || 'premium_modern')}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-brand-200 bg-brand-50 px-3 py-1.5 text-xs font-bold text-brand-800 hover:bg-brand-100"
                          >
                            <Eye className="h-3.5 w-3.5" /> Preview Selected
                          </button>
                        </div>
                        <div className="mt-3 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-5">
                          {WEBSITE_TEMPLATES.map((tpl) => {
                            const active = (fields.templateFamily || 'premium_modern') === tpl.key;
                            return (
                              <button
                                key={tpl.key}
                                type="button"
                                onClick={() => setField('templateFamily', tpl.key)}
                                className={`group overflow-hidden rounded-xl border-2 text-left transition ${active ? 'border-brand-600 bg-brand-50/40 shadow-sm ring-2 ring-brand-600/15' : 'border-slate-200 bg-white hover:border-brand-300'}`}
                              >
                                <div className={`flex h-14 flex-col justify-between bg-gradient-to-r ${tpl.heroGradient} p-2 text-[10px] font-black text-white`}>
                                  <div className="flex items-center justify-between">
                                    <span className="rounded bg-white/20 px-1.5 py-0.5 text-[9px]">{tpl.shortTag}</span>
                                    {active && <CheckCircle2 className="h-3.5 w-3.5 text-white" />}
                                  </div>
                                  <div className="space-y-1 opacity-75">
                                    <div className="h-1 w-3/4 rounded-full bg-white" />
                                    <div className="h-1 w-1/2 rounded-full bg-white/70" />
                                  </div>
                                </div>
                                <div className="p-2.5">
                                  <p className="truncate text-xs font-extrabold text-eltnoy-navy-800">{tpl.name}</p>
                                  <p className="mt-0.5 text-[10px] font-semibold text-brand-700">{active ? 'Selected ✓' : 'Select theme'}</p>
                                </div>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    </div>
                  );
                })()}
              </div>
            )}

            {step === 5 && (
              <div className="space-y-5">
                <div className="rounded-2xl border border-eltnoy-border bg-eltnoy-surface-muted/50 p-4 sm:p-5">
                  <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="text-base font-extrabold text-eltnoy-navy-800">Application Review Summary</h3>
                      <p className="text-xs text-slate-500">Verify your details before selecting a plan and submitting for Super Admin approval.</p>
                    </div>
                  </div>
                  <div className="grid gap-3.5 xl:grid-cols-2">
                    {reviewPairs.map((card) => (
                      <section key={card.title} className="rounded-2xl border border-eltnoy-border bg-white p-4">
                        <div className="mb-3 flex items-center justify-between gap-3">
                          <h4 className="text-sm font-extrabold text-eltnoy-navy-800">{card.title}</h4>
                          <button type="button" onClick={() => goToStep(card.step)} className="rounded-lg border border-brand-200 px-2.5 py-1 text-[11px] font-bold text-brand-800 hover:bg-brand-50">Edit</button>
                        </div>
                        <dl className="space-y-2">
                          {card.rows.map(([label, value]) => <div key={label} className="grid grid-cols-[minmax(100px,0.72fr)_1fr] gap-2.5 text-xs"><dt className="text-slate-500">{label}</dt><dd className="break-words font-semibold text-slate-800">{value || '—'}</dd></div>)}
                        </dl>
                      </section>
                    ))}
                    <section className="rounded-2xl border border-eltnoy-border bg-white p-4">
                      <div className="mb-3 flex items-center justify-between"><h4 className="text-sm font-extrabold text-eltnoy-navy-800">Access Permissions &amp; Documents ({selectedDocuments.length})</h4><button type="button" onClick={() => goToStep(3)} className="rounded-lg border border-brand-200 px-2.5 py-1 text-[11px] font-bold text-brand-800 hover:bg-brand-50">Edit Docs</button></div>
                      <div className="flex flex-wrap gap-1.5">{permissions.map((item) => <span key={item} className="rounded-full bg-brand-50 px-2.5 py-1 text-[10px] font-semibold text-brand-800">{item}</span>)}</div>
                      {selectedDocuments.length > 0 && (
                        <ul className="mt-3 space-y-1.5">
                          {selectedDocuments.map(({ id, file, name }) => (
                            <li key={id} className="flex min-w-0 items-center gap-2 rounded-lg bg-eltnoy-surface-muted px-2.5 py-1.5 text-[11px]">
                              <FileText className="h-3.5 w-3.5 shrink-0 text-brand-700" />
                              <span className="truncate font-semibold">{name} · {file.name}</span>
                              <span className="shrink-0 text-slate-500">{displayFileSize(file.size)}</span>
                            </li>
                          ))}
                        </ul>
                      )}
                    </section>
                  </div>
                </div>
                <div>
                  <CardTitle
                    icon={WalletCards}
                    title={fields.organizationTypeCode === 'ET-002' ? 'Choose NGO Subscription Plan' : 'Choose Subscription Plan'}
                    subtitle={fields.organizationTypeCode === 'ET-002' ? 'NGO plans: ₹1,500/mo (+ ₹5,000 one-time setup), ₹10,000/yr, ₹25,000/3yr, ₹50,000/10yr, or ₹1,00,000 One-Time Setup. Domain: Self-Purchased by NGO.' : 'Select the plan you would like to discuss during institute onboarding.'}
                  />
                  <div className="grid gap-4 lg:grid-cols-3">
                    {(livePackages.length > 0
                      ? livePackages.map((pkg) => ({
                          key: pkg.id,
                          label: pkg.name,
                          price: Math.round(pkg.baseFeePaise / 100),
                          setupFee: Math.round((pkg.setupFeePaise ?? 0) / 100),
                          isNgo: pkg.audience === 'ngo',
                          descriptor: pkg.benefitHighlight || '',
                          badge: pkg.badgeText,
                          highlighted: pkg.isHighlighted,
                        }))
                      : plans.map((plan) => ({
                          key: String(plan.years),
                          label: plan.label,
                          price: plan.price,
                          setupFee: 0,
                          isNgo: false,
                          descriptor: plan.descriptor,
                          badge: 'recommended' in plan && plan.recommended ? 'Recommended' : ('bestValue' in plan && plan.bestValue ? 'Best Value' : null),
                          highlighted: 'recommended' in plan && Boolean(plan.recommended),
                        }))
                    ).map((plan, index) => (
                      <button key={plan.key} type="button" onClick={() => setSelectedPlan(index)} aria-pressed={selectedPlan === index} className={`relative rounded-2xl border-2 p-5 text-left transition hover:-translate-y-0.5 hover:shadow-md ${selectedPlan === index ? 'border-brand-600 bg-brand-50/60 shadow-sm' : 'border-eltnoy-border bg-white'}`}>
                        {plan.badge && <span className={`absolute -top-3 left-4 rounded-full px-3 py-1 text-[10px] font-extrabold uppercase tracking-wide text-white ${plan.highlighted ? 'bg-brand-700' : 'bg-eltnoy-navy-800'}`}>{plan.badge}</span>}
                        <span className="flex items-center justify-between gap-2"><span className="text-lg font-black text-eltnoy-navy-800">{plan.label}</span>{selectedPlan === index && <CheckCircle2 className="h-5 w-5 text-brand-700" />}</span>
                        <span className="mt-3 block text-3xl font-black text-brand-800">₹{plan.price.toLocaleString('en-IN')}</span>
                        {plan.setupFee > 0 && <span className="mt-1 block text-xs font-bold text-amber-700">+ ₹{plan.setupFee.toLocaleString('en-IN')} One-Time Setup</span>}
                        <span className="mt-1 block text-xs text-slate-600">+ 18% GST · ₹{Math.round((plan.price + plan.setupFee) * GST_RATE).toLocaleString('en-IN')} GST</span>
                        {plan.isNgo && <span className="mt-2 inline-block rounded-full bg-amber-50 border border-amber-200 px-2.5 py-0.5 text-[11px] font-bold text-amber-800">Domain: Self-Purchased by NGO</span>}
                        {plan.descriptor && <span className="mt-2 block text-xs leading-5 text-slate-600">{plan.descriptor}</span>}
                      </button>
                    ))}
                  </div>
                </div>

                {(() => {
                  const activePkg = livePackages[selectedPlan];
                  const fallbackCode = selectedPlan === 0 ? '2_year' : selectedPlan === 1 ? '5_year' : '15_year';
                  const chosenCode = activePkg?.code ?? fallbackCode;
                  const basePaise = activePkg ? activePkg.baseFeePaise : selected.price * 100;
                  const setupPaise = activePkg?.setupFeePaise ?? 0;
                  const calc = calculateSubscriptionTotals(basePaise, liveSettings.gstRateBps, setupPaise);
                  const uri = buildUpiUri({
                    upiId: liveSettings.upiId,
                    payeeName: liveSettings.upiPayeeName,
                    amountPaise: appliedCoupon ? 0 : calc.totalPayablePaise,
                    note: `ELTNOY ${activePkg?.name ?? selected.label}`,
                  });
                  const svg = generateQrSvgMarkup(uri, 3);
                  const applyRegistrationCoupon = async () => {
                    const code = couponInput.trim().toUpperCase();
                    if (code.length < 4) {
                      setCouponError('Enter a valid coupon code.');
                      return;
                    }
                    setCouponChecking(true);
                    setCouponError('');
                    try {
                      const res = await fetch('/api/public/subscription-coupons/validate', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ code, packageCode: chosenCode }),
                      });
                      const body = await res.json().catch(() => ({}));
                      if (!res.ok || !body.valid) {
                        throw new Error(body.error || 'Invalid or expired coupon code.');
                      }
                      setAppliedCoupon({
                        code: String(body.coupon.code),
                        packageCode: body.coupon.packageCode ? String(body.coupon.packageCode) : null,
                        message: String(body.coupon.message || 'Coupon applied! Fee and GST are now ₹0.'),
                      });
                      setCouponInput(String(body.coupon.code));
                    } catch (err) {
                      setAppliedCoupon(null);
                      setCouponError(err instanceof Error ? err.message : 'Could not validate coupon code.');
                    } finally {
                      setCouponChecking(false);
                    }
                  };
                  return (
                    <section className="rounded-2xl border border-eltnoy-border bg-white p-5 sm:p-6 space-y-5">
                      <div className="rounded-xl border border-purple-200 bg-purple-50/50 p-4 space-y-2.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-extrabold text-eltnoy-navy-800">Have a Super Admin Subscription Coupon Code?</span>
                          {appliedCoupon && (
                            <button type="button" onClick={() => { setAppliedCoupon(null); setCouponError(''); }} className="text-[11px] font-bold text-rose-600 hover:underline">
                              Remove coupon
                            </button>
                          )}
                        </div>
                        <div className="flex flex-wrap gap-2">
                          <input
                            type="text"
                            value={couponInput}
                            disabled={Boolean(appliedCoupon) || couponChecking}
                            onChange={(e) => { setCouponInput(e.target.value.toUpperCase()); setCouponError(''); }}
                            placeholder="Enter coupon code (e.g. SUB-XXXX-XXXX)"
                            className="flex-1 min-w-[200px] rounded-xl border border-purple-200 bg-white px-3 py-2 text-xs font-mono uppercase"
                          />
                          {!appliedCoupon && (
                            <button
                              type="button"
                              disabled={couponChecking || !couponInput.trim()}
                              onClick={() => void applyRegistrationCoupon()}
                              className="rounded-xl bg-brand-700 px-4 py-2 text-xs font-extrabold text-white hover:bg-brand-600 disabled:opacity-50"
                            >
                              {couponChecking ? 'Checking…' : 'Apply Coupon'}
                            </button>
                          )}
                        </div>
                        {couponError && <p className="text-xs font-semibold text-rose-700">{couponError}</p>}
                        {appliedCoupon && (
                          <p className="text-xs font-bold text-emerald-800">
                            ✓ Coupon {appliedCoupon.code} applied — Registration Fee ₹0 · GST ₹0 · Total Payable ₹0. Subscription activates automatically on submission!
                          </p>
                        )}
                      </div>
                      <div className="grid gap-6 lg:grid-cols-2">
                        <div className="space-y-3">
                          <h3 className="font-extrabold text-eltnoy-navy-800">{appliedCoupon ? 'Coupon Waiver Summary' : 'Pay via Official ELTNOY UPI'}</h3>
                          {!appliedCoupon && (
                            <>
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="rounded-lg bg-purple-50 border border-purple-200 px-3 py-1.5 font-mono text-xs font-bold text-eltnoy-navy-800">{liveSettings.upiId}</span>
                                <button
                                  type="button"
                                  onClick={() => {
                                    void navigator.clipboard.writeText(liveSettings.upiId);
                                    setCopiedUpi(true);
                                    window.setTimeout(() => setCopiedUpi(false), 1800);
                                  }}
                                  className="rounded-lg border border-purple-200 px-3 py-1.5 text-xs font-bold text-purple-700 hover:bg-purple-50"
                                >
                                  {copiedUpi ? 'Copied UPI' : 'Copy UPI ID'}
                                </button>
                              </div>
                              <div className="w-36 h-36 p-2 rounded-xl border border-purple-100 bg-white [&>svg]:w-full [&>svg]:h-full" dangerouslySetInnerHTML={{ __html: svg }} />
                            </>
                          )}
                          <dl className="space-y-2 text-xs pt-2 border-t border-eltnoy-border">
                            <div className="flex justify-between"><dt className="text-slate-600">Registration Fee</dt><dd className="font-bold">{appliedCoupon ? <span className="text-emerald-700"><span className="line-through text-slate-400 mr-1.5">{formatInrFromPaise(calc.baseFeePaise)}</span>₹0</span> : formatInrFromPaise(calc.baseFeePaise)}</dd></div>
                            {calc.setupFeePaise > 0 && (
                              <div className="flex justify-between"><dt className="text-slate-600">One-Time Setup Fee</dt><dd className="font-bold">{appliedCoupon ? <span className="text-emerald-700"><span className="line-through text-slate-400 mr-1.5">{formatInrFromPaise(calc.setupFeePaise)}</span>₹0</span> : formatInrFromPaise(calc.setupFeePaise)}</dd></div>
                            )}
                            <div className="flex justify-between"><dt className="text-slate-600">GST ({appliedCoupon ? '0' : calc.gstRatePercent}%)</dt><dd className="font-bold">{appliedCoupon ? <span className="text-emerald-700"><span className="line-through text-slate-400 mr-1.5">{formatInrFromPaise(calc.gstAmountPaise)}</span>₹0</span> : formatInrFromPaise(calc.gstAmountPaise)}</dd></div>
                            <div className="flex justify-between text-sm font-black text-brand-800 pt-1 border-t border-eltnoy-border"><dt>Total Payable</dt><dd className={appliedCoupon ? 'text-emerald-700' : ''}>{appliedCoupon ? '₹0 (Waived by Coupon)' : formatInrFromPaise(calc.totalPayablePaise)}</dd></div>
                          </dl>
                        </div>
                        <div className="space-y-3">
                          <h3 className="font-extrabold text-eltnoy-navy-800">{appliedCoupon ? 'No UPI Payment Required' : 'Submit UPI Payment Reference (Optional Now)'}</h3>
                          <p className="text-xs text-slate-600">{appliedCoupon ? 'Your Super Admin coupon waives both the subscription fee and GST to ₹0. Click Submit Registration below to activate your subscription automatically.' : 'Enter your UTR now to submit your subscription payment for Super Admin verification alongside registration, or submit it later from the Subscription & Payments section.'}</p>
                          {!appliedCoupon && (
                            <>
                              <div className="grid gap-3 sm:grid-cols-2">
                                <label className="block text-xs font-semibold text-slate-700">
                                  UTR / UPI Transaction ID
                                  <input type="text" value={payUtr} onChange={(e) => setPayUtr(e.target.value)} placeholder="e.g. 432198765432" className="mt-1 w-full rounded-xl border border-eltnoy-border px-3 py-2 text-xs" />
                                </label>
                                <label className="block text-xs font-semibold text-slate-700">
                                  Amount Paid (₹)
                                  <input type="number" step="0.01" value={payAmount || String(calc.totalPayableInr)} onChange={(e) => setPayAmount(e.target.value)} className="mt-1 w-full rounded-xl border border-eltnoy-border px-3 py-2 text-xs" />
                                </label>
                                <label className="block text-xs font-semibold text-slate-700">
                                  Payment Date
                                  <input type="date" value={payDate} max={new Date().toISOString().slice(0, 10)} onChange={(e) => setPayDate(e.target.value)} className="mt-1 w-full rounded-xl border border-eltnoy-border px-3 py-2 text-xs" />
                                </label>
                                <label className="block text-xs font-semibold text-slate-700">
                                  Payer Name
                                  <input type="text" value={payPayer} onChange={(e) => setPayPayer(e.target.value)} placeholder={fields.organizationName || 'Payer name'} className="mt-1 w-full rounded-xl border border-eltnoy-border px-3 py-2 text-xs" />
                                </label>
                              </div>
                              <div className="rounded-xl border border-dashed border-purple-300 bg-purple-50/40 p-3">
                                <div className="flex flex-wrap items-center justify-between gap-3">
                                  <div className="min-w-0 flex-1">
                                    <p className="text-xs font-bold leading-snug text-slate-800">Upload Payment Receipt / Screenshot (JPG, PNG, PDF · max 5 MB)</p>
                                    <p className="mt-0.5 truncate text-[11px] text-slate-500">
                                      {receiptFile ? `${receiptFile.name} (${displayFileSize(receiptFile.size)})` : 'Attach UPI payment screenshot so Super Admin can verify faster.'}
                                    </p>
                                  </div>
                                  <div className="flex shrink-0 items-center gap-2">
                                    <label className="shrink-0 cursor-pointer rounded-lg border border-brand-200 bg-white px-3 py-1.5 text-[11px] font-bold text-brand-800 hover:bg-brand-50">
                                      {receiptFile ? 'Replace' : 'Choose Receipt'}
                                      <input
                                        type="file"
                                        accept="image/jpeg,image/png,application/pdf"
                                        onChange={(e) => {
                                          const f = e.target.files?.[0];
                                          if (!f) return;
                                          if (!['image/jpeg', 'image/png', 'application/pdf'].includes(f.type)) {
                                            setError('Payment receipt must be a JPG, PNG, or PDF file.');
                                            return;
                                          }
                                          if (f.size > 5 * 1024 * 1024) {
                                            setError('Payment receipt must be 5 MB or smaller.');
                                            return;
                                          }
                                          setError(null);
                                          setReceiptFile(f);
                                          e.currentTarget.value = '';
                                        }}
                                        className="sr-only"
                                      />
                                    </label>
                                    {receiptFile && (
                                      <button type="button" onClick={() => setReceiptFile(null)} className="text-[11px] font-bold text-rose-700 hover:underline">Remove</button>
                                    )}
                                  </div>
                                </div>
                              </div>
                              <div className="rounded-xl border border-purple-100 bg-purple-50 p-3 text-xs text-purple-900">
                                Subscription activates only after ELTNOY Super Admin verifies your UTR and payment receipt.
                              </div>
                            </>
                          )}
                        </div>
                      </div>
                    </section>
                  );
                })()}
                <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-eltnoy-border bg-white p-4 text-sm leading-6 text-slate-700">
                  <input type="checkbox" checked={declared} onChange={(event) => setDeclared(event.target.checked)} className="mt-1 h-4 w-4 shrink-0 accent-brand-700" />
                  <span>I hereby declare that the information provided is true and complete to the best of my knowledge, and I agree to the <a href="/terms" className="font-bold text-brand-800 underline">Terms &amp; Conditions</a> and <a href="/privacy" className="font-bold text-brand-800 underline">Privacy Policy</a>.</span>
                </label>
              </div>
            )}
          </div>

          <div className="mt-7 flex flex-wrap items-center justify-between gap-3 border-t border-eltnoy-border pt-5">
            {step > 1 ? (
              <button type="button" onClick={() => goToStep(step - 1)} className="inline-flex items-center gap-2 rounded-xl border border-eltnoy-border px-4 py-3 text-sm font-bold text-slate-700 hover:bg-slate-50">
                <ArrowLeft className="h-4 w-4" /> Back
              </button>
            ) : <span />}
            {step < 5 ? (
              <button type="button" onClick={next} className="inline-flex items-center gap-2 rounded-xl bg-brand-700 px-5 py-3 text-sm font-extrabold text-white shadow-sm hover:bg-brand-600">
                Continue <ArrowRight className="h-4 w-4" />
              </button>
            ) : (
              <button type="button" disabled={busy} onClick={() => void submit()} className="inline-flex items-center gap-2 rounded-xl bg-brand-700 px-5 py-3 text-sm font-extrabold text-white shadow-sm hover:bg-brand-600 disabled:cursor-not-allowed disabled:opacity-60">
                {busy ? (uploadProgress || 'Submitting…') : 'Submit Registration'} <ChevronRight className="h-4 w-4" />
              </button>
            )}
          </div>
        </section>
      </div>

      <footer className="bg-eltnoy-navy-950 text-purple-100">
        <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-3 px-5 py-4 text-xs">
          <span className="font-bold">ELTNOY · ELTNOY Technology</span>
          <span className="inline-flex items-center gap-1.5"><ShieldCheck className="h-3.5 w-3.5" /> Role-Based Access &amp; Verification</span>
          <a href="mailto:support@eltnoy.com" className="hover:text-white">support@eltnoy.com</a>
          <a href="https://www.eltnoy.com" className="hover:text-white">www.eltnoy.com</a>
          <span className="inline-flex items-center gap-1.5 text-purple-200"><CalendarDays className="h-3.5 w-3.5" /> {year}</span>
        </div>
      </footer>

      {templatePreview && (() => {
        const tpl = TEMPLATE_BY_KEY[templatePreview];
        const activeOrg = ORG_TYPE_BY_CODE[(fields.organizationTypeCode as OrgTypeCode) || 'ET-001'] ?? ORGANIZATION_TYPES[0];
        return (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-eltnoy-navy-950/80 p-4" role="dialog" aria-modal="true" aria-label={`Template preview ${tpl.name}`} onMouseDown={(e) => { if (e.target === e.currentTarget) setTemplatePreview(null); }}>
            <div className="w-full max-w-2xl overflow-hidden rounded-2xl bg-white shadow-2xl">
              <div className={`bg-gradient-to-r ${tpl.heroGradient} p-6 text-white`}>
                <div className="flex items-center justify-between">
                  <span className="rounded-full bg-white/15 px-3 py-1 text-xs font-bold">{tpl.shortTag} · {activeOrg.name} ({activeOrg.code})</span>
                  <button type="button" onClick={() => setTemplatePreview(null)} className="rounded-lg bg-white/10 p-1.5 hover:bg-white/20"><X className="h-4 w-4" /></button>
                </div>
                <h3 className="mt-4 text-2xl font-black">{fields.organizationName.trim() || `Welcome to Your ${activeOrg.name}`}</h3>
                <p className="mt-1 text-sm text-white/85">{tpl.description}</p>
                <div className="mt-4 flex flex-wrap gap-2">
                  {activeOrg.defaultSections.slice(0, 6).map((sec) => <span key={sec} className="rounded-lg bg-white/15 px-2.5 py-1 text-xs font-semibold">{sec}</span>)}
                </div>
              </div>
              <div className="p-5">
                <p className="text-xs font-bold uppercase tracking-wider text-slate-500">Included Design Highlights</p>
                <div className="mt-2 grid gap-2 sm:grid-cols-2">
                  {tpl.highlights.map((h) => <div key={h} className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-bold text-slate-800"><CheckCircle2 className="h-4 w-4 text-brand-700" />{h}</div>)}
                </div>
                <div className="mt-4 flex justify-end gap-2">
                  <button type="button" onClick={() => setTemplatePreview(null)} className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-bold text-slate-700">Close</button>
                  <button type="button" onClick={() => { setField('templateFamily', tpl.key); setTemplatePreview(null); }} className="rounded-xl bg-brand-700 px-4 py-2 text-xs font-extrabold text-white">Use {tpl.shortTag}</button>
                </div>
              </div>
            </div>
          </div>
        );
      })()}

      {preview && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-eltnoy-navy-950/80 p-4" role="dialog" aria-modal="true" aria-label={`Preview ${preview.file.name}`} onMouseDown={(event) => { if (event.target === event.currentTarget) closePreview(); }}>
          <div className="flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
            <div className="flex items-center justify-between gap-3 border-b border-eltnoy-border px-4 py-3">
              <div className="min-w-0"><h2 className="truncate text-sm font-extrabold text-eltnoy-navy-800">{preview.file.name}</h2><p className="text-xs text-slate-500">{displayFileSize(preview.file.size)}</p></div>
              <button type="button" onClick={closePreview} aria-label="Close preview" className="rounded-lg p-2 text-slate-600 hover:bg-slate-100"><X className="h-5 w-5" /></button>
            </div>
            <div className="flex min-h-0 flex-1 items-center justify-center overflow-auto bg-slate-100 p-3">
              {preview.file.type === 'application/pdf'
                ? <iframe title={`Preview ${preview.file.name}`} src={preview.url} className="h-[75vh] w-full rounded-lg bg-white" />
                : <img src={preview.url} alt={`Preview ${preview.file.name}`} className="max-h-[75vh] max-w-full object-contain" />}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
