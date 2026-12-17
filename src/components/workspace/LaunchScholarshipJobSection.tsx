import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Briefcase,
  CheckCircle2,
  ClipboardList,
  Clock,
  Copy,
  Download,
  ExternalLink,
  Eye,
  FileCheck2,
  FileText,
  GraduationCap,
  IndianRupee,
  Lock,
  MapPin,
  Plus,
  QrCode,
  RefreshCw,
  Save,
  Send,
  ShieldCheck,
  Sparkles,
  Trash2,
  Unlock,
  Upload,
  X,
} from 'lucide-react';
import { apiRequest } from '../../api';
import { generateQrSvgMarkup } from '../../utils/qrCode';
import { buildUpiUri } from '../../utils/subscription';
import {
  DEFAULT_AI_PDF_FEE_INR,
  DEFAULT_LAUNCH_BILLING,
  EXTRA_APPLICANT_FIELD_PRESETS,
  INDIAN_STATES_AND_UTS,
  ONLINE_FORM_ONLY_FEE_INR,
  OFFLINE_PAGE_RATE_INR,
  ONLINE_FORM_AND_EXAM_FEE_INR,
  ONLINE_FORM_AND_INTERVIEW_FEE_INR,
  PDF_NOTIFICATION_ADDON_INR,
  GUIDANCE_ASSISTANT_ADDON_INR,
  JOB_CATEGORY_OPTIONS,
  JOB_DEPARTMENT_OPTIONS,
  SCHOLARSHIP_EXAM_PRESETS,
  SUB_EXAM_CATEGORY_PRESETS,
  buildLiveFormUrl,
  calculateLaunchServiceEstimate,
  createEmptyLaunchForm,
  createSampleJobForm,
  createSampleScholarshipForm,
  resolveDepartmentLabel,
  resolveLaunchTitle,
  type ApplicantFieldType,
  type ApplicantFormField,
  type DocumentCheckStatus,
  type ExamCityItem,
  type JobPostItem,
  type LaunchApplicationRecord,
  type LaunchKind,
  type LaunchPortalFormData,
  type LaunchPortalRecord,
  type LaunchPortalSettings,
  type LaunchServiceBilling,
  type LaunchStatus,
  type ServiceBillingMode,
  type SubExamCategoryItem,
  type TestColumnItem,
} from '../../utils/launchPortal';

interface LaunchScholarshipJobSectionProps {
  instituteName: string;
}

interface CenterLaunchListResponse {
  items: LaunchPortalRecord[];
  applicationCounts?: Record<string, number>;
  orgName: string;
  websiteUrl: string;
  settings: LaunchPortalSettings;
}

interface SaveLaunchResponse {
  item: LaunchPortalRecord;
  items: LaunchPortalRecord[];
}

interface PdfGenerateResponse {
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  websiteUrl: string;
  base64: string;
}

const STATUS_META: Record<LaunchStatus, { label: string; badgeCls: string }> = {
  draft: { label: 'Draft', badgeCls: 'bg-slate-100 text-slate-700 border-slate-200' },
  pending_approval: { label: 'Pending Super Admin Approval', badgeCls: 'bg-amber-50 text-amber-800 border-amber-200' },
  approved: { label: 'Approved & Live', badgeCls: 'bg-emerald-50 text-emerald-800 border-emerald-200' },
  changes_requested: { label: 'Changes Requested', badgeCls: 'bg-orange-50 text-orange-800 border-orange-200' },
  rejected: { label: 'Rejected', badgeCls: 'bg-rose-50 text-rose-800 border-rose-200' },
};

const FIELD_TYPES: Array<{ value: ApplicantFieldType; label: string }> = [
  { value: 'text', label: 'Short Text' },
  { value: 'number', label: 'Number' },
  { value: 'date', label: 'Date' },
  { value: 'phone', label: 'Phone / WhatsApp' },
  { value: 'email', label: 'Email' },
  { value: 'select', label: 'Dropdown Select' },
  { value: 'textarea', label: 'Long Address / Paragraph' },
  { value: 'file', label: 'Document Upload' },
];

const TEST_MODES: TestColumnItem['mode'][] = [
  'Online CBT',
  'OMR Offline',
  'Interview / Practical',
  'Document Verification',
];

function triggerBase64PdfDownload(base64: string, fileName: string, mimeType = 'application/pdf'): void {
  const binary = window.atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  const blob = new Blob([bytes], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName || 'Official-Notification.pdf';
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}

async function readReceiptFileAsDataUrl(file: File): Promise<{ name: string; dataUrl: string }> {
  if (file.size > 4 * 1024 * 1024) {
    throw new Error('File size 4 MB se kam honi chahiye.');
  }
  if (file.type.startsWith('image/') && file.size > 350 * 1024) {
    const dataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error('Image read failed.'));
      reader.onload = () => {
        const img = new Image();
        img.onerror = () => reject(new Error('Invalid image file.'));
        img.onload = () => {
          const maxDim = 1200;
          const scale = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1));
          const canvas = document.createElement('canvas');
          canvas.width = Math.max(1, Math.round(img.width * scale));
          canvas.height = Math.max(1, Math.round(img.height * scale));
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            resolve(String(reader.result || ''));
            return;
          }
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          resolve(canvas.toDataURL('image/jpeg', 0.78));
        };
        img.src = String(reader.result || '');
      };
      reader.readAsDataURL(file);
    });
    return { name: file.name, dataUrl };
  }
  if (!file.type.startsWith('image/') && file.size > 1.2 * 1024 * 1024) {
    throw new Error('PDF receipt size 1.2 MB se kam rakhein.');
  }
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('File read failed.'));
    reader.onload = () => resolve(String(reader.result || ''));
    reader.readAsDataURL(file);
  });
  return { name: file.name, dataUrl };
}

const DOC_CHECK_BADGE: Record<DocumentCheckStatus, { label: string; cls: string }> = {
  pending: { label: 'Pending Check', cls: 'bg-amber-50 text-amber-800 border-amber-200' },
  verified: { label: 'Verified (Cross-Checked)', cls: 'bg-emerald-50 text-emerald-800 border-emerald-200' },
  reupload_required: { label: 'Re-upload Required', cls: 'bg-rose-50 text-rose-800 border-rose-200' },
};

export const LaunchScholarshipJobSection: React.FC<LaunchScholarshipJobSectionProps> = ({
  instituteName,
}) => {
  const [items, setItems] = useState<LaunchPortalRecord[]>([]);
  const [applicationCounts, setApplicationCounts] = useState<Record<string, number>>({});
  const [copiedLink, setCopiedLink] = useState<boolean>(false);
  const [orgName, setOrgName] = useState<string>(instituteName || 'Organisation');
  const [websiteUrl, setWebsiteUrl] = useState<string>('');
  const [settings, setSettings] = useState<LaunchPortalSettings>({
    aiPdfFeeInr: DEFAULT_AI_PDF_FEE_INR,
    upiId: '',
    upiPayeeName: '',
    razorpayConfigured: false,
    razorpayKeyId: '',
  });
  const [loading, setLoading] = useState<boolean>(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<LaunchPortalFormData>(() => createEmptyLaunchForm('scholarship'));
  const [listFilter, setListFilter] = useState<'all' | LaunchKind>('all');

  // Custom field builder state
  const [newFieldLabel, setNewFieldLabel] = useState('');
  const [newFieldType, setNewFieldType] = useState<ApplicantFieldType>('text');
  const [newFieldOptions, setNewFieldOptions] = useState('');
  const [newFieldRequired, setNewFieldRequired] = useState(true);

  // Sub Exam Category custom adder state
  const [customSubCatName, setCustomSubCatName] = useState('');
  const [customSubCatMinAge, setCustomSubCatMinAge] = useState(8);
  const [customSubCatMaxAge, setCustomSubCatMaxAge] = useState(16);
  const [customSubCatQual, setCustomSubCatQual] = useState('');

  // Exam City (State + City, both editable) state
  const [examCityStateSelect, setExamCityStateSelect] = useState('');
  const [examCityStateInput, setExamCityStateInput] = useState('');
  const [examCityNameInput, setExamCityNameInput] = useState('');

  // Step 5 quick document upload requirement state
  const [newDocLabel, setNewDocLabel] = useState('');
  const [newDocRequired, setNewDocRequired] = useState(true);

  // Upload Check (Cross-Check Applications) modal state
  const [uploadCheckItem, setUploadCheckItem] = useState<LaunchPortalRecord | null>(null);
  const [uploadCheckApps, setUploadCheckApps] = useState<LaunchApplicationRecord[]>([]);
  const [uploadCheckLoading, setUploadCheckLoading] = useState(false);
  const [uploadCheckError, setUploadCheckError] = useState<string | null>(null);
  const [uploadCheckSavingId, setUploadCheckSavingId] = useState<string | null>(null);
  const [uploadCheckRemarks, setUploadCheckRemarks] = useState<Record<string, string>>({});
  const [previewDoc, setPreviewDoc] = useState<{ label: string; name: string; dataUrl: string } | null>(null);

  // Action states
  const [saving, setSaving] = useState(false);
  const [savingColumns, setSavingColumns] = useState(false);
  const [unlockingPdf, setUnlockingPdf] = useState(false);
  const [downloadingPdf, setDownloadingPdf] = useState(false);
  const [utrInput, setUtrInput] = useState('');
  const [extraQuotaInput, setExtraQuotaInput] = useState(500);
  const [quotaUtrInput, setQuotaUtrInput] = useState('');
  const [requestingQuota, setRequestingQuota] = useState(false);
  const [feedback, setFeedback] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);
  const [submittedReceipt, setSubmittedReceipt] = useState<LaunchPortalRecord | null>(null);
  const [copiedReqNo, setCopiedReqNo] = useState(false);
  const submitSuccessRef = React.useRef<HTMLDivElement | null>(null);

  const addQuickDocumentField = () => {
    const label = newDocLabel.trim();
    if (!label) {
      setFeedback({ tone: 'error', text: 'Document ka naam enter karein (e.g. Caste Certificate / Income Certificate).' });
      return;
    }
    const field: ApplicantFormField = {
      id: `doc_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      label,
      type: 'file',
      required: newDocRequired,
      enabled: true,
      isCustom: true,
    };
    setForm((prev) => ({ ...prev, applicantFields: [...prev.applicantFields, field] }));
    setNewDocLabel('');
    setFeedback(null);
  };

  const handlePaymentReceiptUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const { name, dataUrl } = await readReceiptFileAsDataUrl(file);
      setForm((prev) => ({
        ...prev,
        billing: {
          ...(prev.billing ?? DEFAULT_LAUNCH_BILLING),
          orderPaymentReceiptName: name,
          orderPaymentReceiptDataUrl: dataUrl,
        },
      }));
      setFeedback({ tone: 'success', text: `Payment screenshot uploaded: ${name}` });
    } catch (err) {
      setFeedback({ tone: 'error', text: err instanceof Error ? err.message : 'Receipt upload failed.' });
    }
  };

  const openUploadCheckModal = async (record: LaunchPortalRecord) => {
    setUploadCheckItem(record);
    setUploadCheckApps([]);
    setUploadCheckError(null);
    setUploadCheckLoading(true);
    try {
      const res = await apiRequest<{ item: LaunchPortalRecord; applications: LaunchApplicationRecord[] }>(
        `/api/center/launch-portal/items/${encodeURIComponent(record.id)}/applications`,
      );
      const apps = Array.isArray(res.applications) ? res.applications : [];
      setUploadCheckApps(apps);
      const nextRemarks: Record<string, string> = {};
      apps.forEach((a) => {
        nextRemarks[a.id] = a.documentCheckRemarks || '';
      });
      setUploadCheckRemarks(nextRemarks);
    } catch (err) {
      setUploadCheckError(err instanceof Error ? err.message : 'Could not load submitted applications.');
    } finally {
      setUploadCheckLoading(false);
    }
  };

  const handleSaveUploadCheck = async (appId: string, status: DocumentCheckStatus) => {
    if (!uploadCheckItem) return;
    setUploadCheckSavingId(appId);
    setUploadCheckError(null);
    try {
      const remarks = (uploadCheckRemarks[appId] || '').trim();
      const res = await apiRequest<{ application: LaunchApplicationRecord }>(
        `/api/center/launch-portal/items/${encodeURIComponent(uploadCheckItem.id)}/applications/${encodeURIComponent(appId)}/upload-check`,
        {
          method: 'PATCH',
          body: JSON.stringify({ status, remarks }),
        },
      );
      setUploadCheckApps((prev) => prev.map((a) => (a.id === appId ? res.application : a)));
    } catch (err) {
      setUploadCheckError(err instanceof Error ? err.message : 'Could not save upload check status.');
    } finally {
      setUploadCheckSavingId(null);
    }
  };

  const loadData = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const res = await apiRequest<CenterLaunchListResponse>('/api/center/launch-portal/items');
      setItems(Array.isArray(res.items) ? res.items : []);
      setApplicationCounts(res.applicationCounts ?? {});
      if (res.orgName) setOrgName(res.orgName);
      if (res.websiteUrl) setWebsiteUrl(res.websiteUrl);
      if (res.settings) setSettings(res.settings);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Failed to load Launch Portal data.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const activeRecord = useMemo(
    () => (editingId ? items.find((item) => item.id === editingId) ?? null : null),
    [editingId, items],
  );

  const filteredItems = useMemo(() => {
    if (listFilter === 'all') return items;
    return items.filter((item) => item.kind === listFilter);
  }, [items, listFilter]);

  const totalTestMarks = useMemo(
    () => form.testColumns.reduce((sum, c) => sum + (Number(c.maxMarks) || 0), 0),
    [form.testColumns],
  );

  const totalTestDuration = useMemo(
    () => form.testColumns.reduce((sum, c) => sum + (Number(c.durationMinutes) || 0), 0),
    [form.testColumns],
  );
  const billing: LaunchServiceBilling = form.billing ?? DEFAULT_LAUNCH_BILLING;
  const serviceEstimate = useMemo(() => calculateLaunchServiceEstimate(billing), [billing]);
  const resolvedUpiId = settings.upiId || '8816876007@jio';
  const resolvedUpiPayee = settings.upiPayeeName || 'ELTNOY';
  const orderUpiUri = useMemo(() => {
    if (!resolvedUpiId || serviceEstimate.grandTotalInr <= 0) return '';
    return buildUpiUri({
      upiId: resolvedUpiId,
      payeeName: resolvedUpiPayee,
      amountPaise: Math.round(serviceEstimate.grandTotalInr * 100),
      note: `Form Order (${serviceEstimate.formQuantity} Forms)`,
    });
  }, [resolvedUpiId, resolvedUpiPayee, serviceEstimate.grandTotalInr, serviceEstimate.formQuantity]);
  const orderQrSvg = useMemo(() => {
    if (!orderUpiUri) return '';
    try { return generateQrSvgMarkup(orderUpiUri, 3); } catch { return ''; }
  }, [orderUpiUri]);
  const pdfUpiUri = useMemo(() => {
    if (!resolvedUpiId || settings.aiPdfFeeInr <= 0) return '';
    return buildUpiUri({
      upiId: resolvedUpiId,
      payeeName: resolvedUpiPayee,
      amountPaise: Math.round(settings.aiPdfFeeInr * 100),
      note: `Prospectus PDF ${activeRecord?.referenceCode || ''}`.trim(),
    });
  }, [resolvedUpiId, resolvedUpiPayee, settings.aiPdfFeeInr, activeRecord?.referenceCode]);
  const pdfQrSvg = useMemo(() => {
    if (!pdfUpiUri) return '';
    try { return generateQrSvgMarkup(pdfUpiUri, 3); } catch { return ''; }
  }, [pdfUpiUri]);

  const handleRequestQuotaExtension = async () => {
    if (!activeRecord) return;
    if (extraQuotaInput < 10) {
      setFeedback({ tone: 'error', text: 'Enter at least 10 extra forms to request quota permission.' });
      return;
    }
    setRequestingQuota(true);
    setFeedback(null);
    try {
      const perFormRate = calculateLaunchServiceEstimate(activeRecord.data?.billing).perCandidateInr;
      const res = await apiRequest<SaveLaunchResponse>(`/api/center/launch-portal/items/${encodeURIComponent(activeRecord.id)}/request-quota`, {
        method: 'POST',
        body: JSON.stringify({
          requestedExtraForms: extraQuotaInput,
          utrNumber: quotaUtrInput.trim(),
          note: `Requesting +${extraQuotaInput} extra forms (₹${perFormRate}/form + 18% GST)`,
        }),
      });
      setItems(Array.isArray(res.items) ? res.items : []);
      setQuotaUtrInput('');
      setFeedback({ tone: 'success', text: `Super Admin permission request sent for +${extraQuotaInput} extra forms.` });
    } catch (err) {
      setFeedback({ tone: 'error', text: err instanceof Error ? err.message : 'Failed to request quota extension.' });
    } finally {
      setRequestingQuota(false);
    }
  };

  const updateBilling = (patch: Partial<LaunchServiceBilling>) => {
    setForm((prev) => ({
      ...prev,
      billing: {
        ...(prev.billing ?? DEFAULT_LAUNCH_BILLING),
        ...patch,
      },
    }));
  };

  const resetAdderInputs = () => {
    setCustomSubCatName('');
    setCustomSubCatMinAge(8);
    setCustomSubCatMaxAge(16);
    setCustomSubCatQual('');
    setExamCityStateSelect('');
    setExamCityStateInput('');
    setExamCityNameInput('');
    setNewDocLabel('');
    setNewFieldLabel('');
    setNewFieldOptions('');
  };

  const switchKind = (kind: LaunchKind) => {
    if (form.kind === kind && !editingId) return;
    setEditingId(null);
    setSubmittedReceipt(null);
    setForm(createEmptyLaunchForm(kind));
    setUtrInput('');
    resetAdderInputs();
    setFeedback(null);
  };

  const loadSample = (kind: LaunchKind) => {
    setEditingId(null);
    setSubmittedReceipt(null);
    const sample =
      kind === 'scholarship'
        ? createSampleScholarshipForm(orgName || instituteName)
        : createSampleJobForm(orgName || instituteName);
    setForm(sample);
    setUtrInput('');
    resetAdderInputs();
    setFeedback({
      tone: 'success',
      text:
        kind === 'scholarship'
          ? 'Scholarship Exam sample loaded. Review details and save or submit for Super Admin approval.'
          : 'Health & Sanitary Department Job sample loaded. Review posts and submit for Super Admin approval.',
    });
  };

  const openRecordForEdit = (record: LaunchPortalRecord) => {
    setEditingId(record.id);
    const rawMode = record.data.billing?.serviceMode;
    const normalizedMode: ServiceBillingMode =
      rawMode === 'online_form_and_exam' || rawMode === 'online_form_and_interview'
        ? rawMode
        : 'online_form_only';
    setForm({
      ...record.data,
      subExamCategories: record.data.subExamCategories
        ? record.data.subExamCategories.map((c) => ({ ...c }))
        : [],
      examCities: record.data.examCities
        ? record.data.examCities.map((c) => ({ ...c }))
        : [],
      posts: record.data.posts ? record.data.posts.map((p) => ({ ...p })) : [],
      applicantFields: record.data.applicantFields ? record.data.applicantFields.map((f) => ({ ...f })) : [],
      testColumns: record.data.testColumns ? record.data.testColumns.map((c) => ({ ...c })) : [],
      billing: {
        ...DEFAULT_LAUNCH_BILLING,
        ...(record.data.billing ?? {}),
        serviceMode: normalizedMode,
      },
    });
    setUtrInput(record.pdfPayment?.utrNumber || '');
    setSubmittedReceipt(null);
    resetAdderInputs();
    setFeedback(null);
  };

  const updateField = <K extends keyof LaunchPortalFormData>(key: K, value: LaunchPortalFormData[K]) => {
    setForm((prev) => ({ ...prev, [key]: value }));
  };

  // Sub Exam Category helpers (multi-select presets + custom + per-category editable criteria)
  const syncSubCategories = (next: SubExamCategoryItem[]) => {
    setForm((prev) => ({
      ...prev,
      subExamCategories: next,
      subSectionName: next.map((c) => c.name.trim()).filter(Boolean).join(', '),
    }));
  };

  const toggleSubExamCategoryPreset = (preset: Omit<SubExamCategoryItem, 'id'>) => {
    const current = form.subExamCategories ?? [];
    const exists = current.some((c) => c.name.trim().toLowerCase() === preset.name.toLowerCase());
    if (exists) {
      syncSubCategories(current.filter((c) => c.name.trim().toLowerCase() !== preset.name.toLowerCase()));
    } else {
      const item: SubExamCategoryItem = {
        id: `subcat_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        name: preset.name,
        minAge: preset.minAge,
        maxAge: preset.maxAge,
        qualification: preset.qualification,
      };
      syncSubCategories([...current, item]);
    }
  };

  const addCustomSubExamCategory = () => {
    const name = customSubCatName.trim();
    if (!name) {
      setFeedback({ tone: 'error', text: 'Custom Sub Exam Category ka naam enter karein.' });
      return;
    }
    const current = form.subExamCategories ?? [];
    const item: SubExamCategoryItem = {
      id: `subcat_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      name,
      minAge: Math.max(3, Number(customSubCatMinAge) || 8),
      maxAge: Math.max(3, Number(customSubCatMaxAge) || 18),
      qualification: customSubCatQual.trim() || `Studying in ${name}`,
    };
    syncSubCategories([...current, item]);
    setCustomSubCatName('');
    setCustomSubCatQual('');
    setFeedback(null);
  };

  const updateSubExamCategory = (catId: string, patch: Partial<SubExamCategoryItem>) => {
    const current = form.subExamCategories ?? [];
    syncSubCategories(current.map((c) => (c.id === catId ? { ...c, ...patch } : c)));
  };

  const removeSubExamCategory = (catId: string) => {
    const current = form.subExamCategories ?? [];
    syncSubCategories(current.filter((c) => c.id !== catId));
  };

  // Exam City helpers (State first -> City name, both directly editable)
  const addExamCity = () => {
    const state = examCityStateInput.trim();
    const city = examCityNameInput.trim();
    if (!state) {
      setFeedback({ tone: 'error', text: 'Pehle State select ya enter karein.' });
      return;
    }
    if (!city) {
      setFeedback({ tone: 'error', text: 'Exam City ka naam enter karein.' });
      return;
    }
    const item: ExamCityItem = {
      id: `city_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      state,
      city,
    };
    setForm((prev) => ({
      ...prev,
      examCities: [...(prev.examCities ?? []), item],
    }));
    setExamCityNameInput('');
    setFeedback(null);
  };

  const updateExamCity = (cityId: string, patch: Partial<ExamCityItem>) => {
    setForm((prev) => ({
      ...prev,
      examCities: (prev.examCities ?? []).map((c) => (c.id === cityId ? { ...c, ...patch } : c)),
    }));
  };

  const removeExamCity = (cityId: string) => {
    setForm((prev) => ({
      ...prev,
      examCities: (prev.examCities ?? []).filter((c) => c.id !== cityId),
    }));
  };

  // Job Post helpers
  const addJobPost = () => {
    const nextPost: JobPostItem = {
      id: `post-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      postName: '',
      vacancies: 1,
      salaryOrStipend: '',
      location: '',
      qualification: '',
    };
    setForm((prev) => ({ ...prev, posts: [...prev.posts, nextPost] }));
  };

  const updateJobPost = (postId: string, patch: Partial<JobPostItem>) => {
    setForm((prev) => ({
      ...prev,
      posts: prev.posts.map((p) => (p.id === postId ? { ...p, ...patch } : p)),
    }));
  };

  const removeJobPost = (postId: string) => {
    setForm((prev) => ({
      ...prev,
      posts: prev.posts.length > 1 ? prev.posts.filter((p) => p.id !== postId) : prev.posts,
    }));
  };

  // Applicant Form Field helpers
  const updateApplicantField = (fieldId: string, patch: Partial<ApplicantFormField>) => {
    setForm((prev) => ({
      ...prev,
      applicantFields: prev.applicantFields.map((f) => (f.id === fieldId ? { ...f, ...patch } : f)),
    }));
  };

  const addCustomApplicantField = () => {
    const label = newFieldLabel.trim();
    if (!label) {
      setFeedback({ tone: 'error', text: 'Please enter a field label before adding a custom field.' });
      return;
    }
    const field: ApplicantFormField = {
      id: `custom_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      label,
      type: newFieldType,
      required: newFieldRequired,
      enabled: true,
      isCustom: true,
      options: newFieldType === 'select' ? newFieldOptions.trim() : undefined,
    };
    setForm((prev) => ({ ...prev, applicantFields: [...prev.applicantFields, field] }));
    setNewFieldLabel('');
    setNewFieldOptions('');
    setFeedback(null);
  };

  const removeApplicantField = (fieldId: string) => {
    setForm((prev) => ({
      ...prev,
      applicantFields: prev.applicantFields.filter((f) => f.id !== fieldId),
    }));
  };

  const toggleExtraPresetField = (preset: ApplicantFormField) => {
    setForm((prev) => {
      const exists = prev.applicantFields.some((f) => f.id === preset.id);
      if (exists) {
        return {
          ...prev,
          applicantFields: prev.applicantFields.filter((f) => f.id !== preset.id),
        };
      }
      return {
        ...prev,
        applicantFields: [...prev.applicantFields, { ...preset, enabled: true, isCustom: true }],
      };
    });
  };

  // Test / Selection Column helpers
  const addTestColumn = () => {
    const col: TestColumnItem = {
      id: `tc-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      sectionName: '',
      questionsCount: 25,
      maxMarks: 25,
      durationMinutes: 20,
      passingMarks: 10,
      negativeMarking: 'None',
      mode: 'Online CBT',
    };
    setForm((prev) => ({ ...prev, testColumns: [...prev.testColumns, col] }));
  };

  const updateTestColumn = (colId: string, patch: Partial<TestColumnItem>) => {
    setForm((prev) => ({
      ...prev,
      testColumns: prev.testColumns.map((c) => (c.id === colId ? { ...c, ...patch } : c)),
    }));
  };

  const removeTestColumn = (colId: string) => {
    setForm((prev) => ({
      ...prev,
      testColumns: prev.testColumns.filter((c) => c.id !== colId),
    }));
  };

  const handleSave = async (submit: boolean) => {
    if (form.kind === 'scholarship' && !form.examName.trim()) {
      setFeedback({ tone: 'error', text: 'Please enter the Scholarship Exam Name.' });
      return;
    }
    if (form.kind === 'job') {
      const validPosts = form.posts.filter((p) => p.postName.trim().length > 0);
      if (validPosts.length === 0) {
        setFeedback({ tone: 'error', text: 'Please add at least one Post Name for this Job Recruitment.' });
        return;
      }
      if (form.department === 'Custom Department' && !form.customDepartment.trim()) {
        setFeedback({ tone: 'error', text: 'Please specify the Custom Department name.' });
        return;
      }
    }
    if (!billing.formQuantity || billing.formQuantity < 1) {
      setFeedback({ tone: 'error', text: 'Please enter a valid Form Quantity (minimum 1) in Step 5 before submitting.' });
      return;
    }

    const cleanedSubCats = (form.subExamCategories || [])
      .filter((c) => c.name.trim().length > 0)
      .map((c) => ({
        ...c,
        name: c.name.trim(),
        minAge: Math.min(100, Math.max(0, Number(c.minAge) || 0)),
        maxAge: Math.min(100, Math.max(0, Number(c.maxAge) || 0)),
        qualification: c.qualification.trim(),
      }));
    const cleanedCities = (form.examCities || [])
      .filter((c) => c.state.trim().length > 0 && c.city.trim().length > 0)
      .map((c) => ({ ...c, state: c.state.trim(), city: c.city.trim() }));
    const cleanedTestCols = (form.testColumns || []).filter((c) => c.sectionName.trim().length > 0);

    if (submit) {
      for (const cat of cleanedSubCats) {
        if (cat.minAge < 3 || cat.maxAge < 3 || cat.minAge > cat.maxAge) {
          setFeedback({
            tone: 'error',
            text: `Invalid age criteria for ${cat.name}: Min Age (${cat.minAge}) and Max Age (${cat.maxAge}) must be at least 3 and Min Age <= Max Age.`,
          });
          return;
        }
      }
    }

    const cleanedData: LaunchPortalFormData = {
      ...form,
      subExamCategories: cleanedSubCats,
      subSectionName: cleanedSubCats.map((c) => c.name).join(', '),
      examCities: cleanedCities,
      testColumns: cleanedTestCols,
    };

    setSaving(true);
    setFeedback(null);
    try {
      const res = await apiRequest<SaveLaunchResponse>('/api/center/launch-portal/items', {
        method: 'POST',
        body: JSON.stringify({
          id: editingId ?? undefined,
          submit,
          data: cleanedData,
        }),
      });
      setItems(Array.isArray(res.items) ? res.items : []);
      if (res.item) {
        setEditingId(res.item.id);
        if (submit) {
          setSubmittedReceipt(res.item);
          window.setTimeout(() => submitSuccessRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 120);
        }
      }
      setFeedback({
        tone: 'success',
        text: submit
          ? `Submission Successful! Request No. ${res.item.referenceCode} generated & sent to Super Admin. Confirmation mail sent.`
          : `Draft saved (${res.item.referenceCode}).`,
      });
    } catch (err) {
      setFeedback({
        tone: 'error',
        text: err instanceof Error ? err.message : 'Could not save launch form.',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleSaveTestColumns = async () => {
    if (!activeRecord || activeRecord.status !== 'approved') return;
    setSavingColumns(true);
    setFeedback(null);
    try {
      const res = await apiRequest<SaveLaunchResponse>(
        `/api/center/launch-portal/items/${encodeURIComponent(activeRecord.id)}/test-columns`,
        {
          method: 'PATCH',
          body: JSON.stringify({ testColumns: form.testColumns }),
        },
      );
      setItems(Array.isArray(res.items) ? res.items : []);
      setFeedback({ tone: 'success', text: 'Test / Selection Columns saved successfully.' });
    } catch (err) {
      setFeedback({
        tone: 'error',
        text: err instanceof Error ? err.message : 'Could not update test columns.',
      });
    } finally {
      setSavingColumns(false);
    }
  };

  const handleUnlockPdf = async () => {
    if (!activeRecord) return;
    const feeInr = settings.aiPdfFeeInr;
    if (feeInr > 0 && utrInput.trim().length < 6) {
      setFeedback({ tone: 'error', text: 'Enter a valid 6+ character UPI UTR / Transaction Reference to unlock.' });
      return;
    }
    setUnlockingPdf(true);
    setFeedback(null);
    try {
      const res = await apiRequest<SaveLaunchResponse>(
        `/api/center/launch-portal/items/${encodeURIComponent(activeRecord.id)}/pdf/unlock`,
        {
          method: 'POST',
          body: JSON.stringify({ utrNumber: utrInput.trim() }),
        },
      );
      setItems(Array.isArray(res.items) ? res.items : []);
      setFeedback({
        tone: 'success',
        text: 'AI Official Notification PDF unlocked! Click Download PDF to save your A4 notification.',
      });
    } catch (err) {
      setFeedback({
        tone: 'error',
        text: err instanceof Error ? err.message : 'Could not unlock AI PDF.',
      });
    } finally {
      setUnlockingPdf(false);
    }
  };

  const handleDownloadPdf = async () => {
    if (!activeRecord) return;
    setDownloadingPdf(true);
    setFeedback(null);
    try {
      const res = await apiRequest<PdfGenerateResponse>(
        `/api/center/launch-portal/items/${encodeURIComponent(activeRecord.id)}/pdf`,
        {
          method: 'POST',
          body: JSON.stringify({}),
        },
      );
      triggerBase64PdfDownload(res.base64, res.fileName, res.mimeType);
      setFeedback({
        tone: 'success',
        text: `Downloaded ${res.fileName} with live website link (${res.websiteUrl}).`,
      });
    } catch (err) {
      setFeedback({
        tone: 'error',
        text: err instanceof Error ? err.message : 'Could not generate AI Notification PDF.',
      });
    } finally {
      setDownloadingPdf(false);
    }
  };

  const isApproved = activeRecord?.status === 'approved';
  const isPdfDownloadAllowed = Boolean(activeRecord && isApproved && activeRecord.allowPdfDownload === true);

  return (
    <section id="institute-launch-portal" className="scroll-mt-28 space-y-5">
      {/* Header Banner */}
      <div
        className="overflow-hidden rounded-3xl p-5 text-white shadow-lg sm:p-6"
        style={{ background: 'linear-gradient(125deg, #0b2545 0%, #1d4ed8 55%, #0284c7 100%)' }}
      >
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="max-w-2xl">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-white/25 bg-white/15 px-3 py-1 text-[11px] font-black uppercase tracking-wider">
              <Sparkles className="h-3.5 w-3.5" />
              Launch Scholarship &amp; Recruitment Studio
            </span>
            <h2 className="mt-2.5 text-xl font-black tracking-tight sm:text-2xl">
              Launch Scholarship Exam or Job Recruitment
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-blue-100 sm:text-sm">
              Create your complete Scholarship or Department Recruitment form, configure fees &amp; applicant fields, submit for Super Admin approval, unlock post-approval test columns, and download your AI-generated official notification PDF with your live website link.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => loadSample('scholarship')}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-white/15 px-3 py-2 text-xs font-extrabold text-white backdrop-blur-xs transition hover:bg-white/25"
            >
              <GraduationCap className="h-4 w-4" />
              Sample Scholarship
            </button>
            <button
              type="button"
              onClick={() => loadSample('job')}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-white/15 px-3 py-2 text-xs font-extrabold text-white backdrop-blur-xs transition hover:bg-white/25"
            >
              <Briefcase className="h-4 w-4" />
              Sample Job (Health &amp; Sanitary)
            </button>
            <button
              type="button"
              onClick={() => void loadData()}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-white/25 bg-white/10 px-3 py-2 text-xs font-bold text-white transition hover:bg-white/20"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
              Refresh
            </button>
          </div>
        </div>

        {/* Kind Switcher */}
        <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-white/15 pt-4">
          <button
            type="button"
            onClick={() => switchKind('scholarship')}
            className={`inline-flex cursor-pointer items-center gap-2 rounded-xl px-4 py-2 text-xs font-black transition ${
              form.kind === 'scholarship'
                ? 'bg-white text-[#0b2545] shadow-sm'
                : 'bg-white/10 text-white hover:bg-white/20'
            }`}
          >
            <GraduationCap className="h-4 w-4" />
            Launch Scholarship Exam
          </button>
          <button
            type="button"
            onClick={() => switchKind('job')}
            className={`inline-flex cursor-pointer items-center gap-2 rounded-xl px-4 py-2 text-xs font-black transition ${
              form.kind === 'job'
                ? 'bg-white text-[#0b2545] shadow-sm'
                : 'bg-white/10 text-white hover:bg-white/20'
            }`}
          >
            <Briefcase className="h-4 w-4" />
            Launch Job / Recruitment
          </button>
          {editingId && (
            <button
              type="button"
              onClick={() => {
                setEditingId(null);
                setSubmittedReceipt(null);
                setForm(createEmptyLaunchForm(form.kind));
                setUtrInput('');
                resetAdderInputs();
                setFeedback(null);
              }}
              className="ml-auto inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-white/30 bg-white/10 px-3 py-2 text-xs font-bold text-white hover:bg-white/20"
            >
              <Plus className="h-3.5 w-3.5" />
              Create New Launch
            </button>
          )}
        </div>
      </div>

      {loadError && (
        <div role="alert" className="flex items-center gap-2 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-semibold text-rose-800">
          <AlertCircle className="h-4 w-4 shrink-0" />
          {loadError}
        </div>
      )}

      {feedback && (
        <div
          role="status"
          className={`flex items-center gap-2 rounded-2xl border px-4 py-3 text-xs font-semibold ${
            feedback.tone === 'success'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
              : 'border-rose-200 bg-rose-50 text-rose-800'
          }`}
        >
          {feedback.tone === 'success' ? (
            <CheckCircle2 className="h-4 w-4 shrink-0" />
          ) : (
            <AlertCircle className="h-4 w-4 shrink-0" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}

      {/* Main 2-Column Layout: Form Builder Left + Paid AI PDF & Submitted Launches Right */}
      <div className="grid gap-5 xl:grid-cols-[minmax(0,1.55fr)_minmax(330px,1fr)]">
        {/* LEFT COLUMN: Complete Form Builder */}
        <div className="space-y-5">
          {/* Step 1: Exam or Job Core Setup */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-sm font-black text-[#0b2545]">
                  1. {form.kind === 'scholarship' ? 'Scholarship Examination Details' : 'Department & Post Details'}
                </h3>
                <p className="text-xs text-slate-500">
                  {activeRecord
                    ? `Editing ${activeRecord.referenceCode}`
                    : 'Configure exam/department details that will appear on the form and AI Notification PDF.'}
                </p>
              </div>
              {activeRecord && (
                <span className={`rounded-full border px-2.5 py-1 text-[11px] font-extrabold ${STATUS_META[activeRecord.status].badgeCls}`}>
                  {STATUS_META[activeRecord.status].label}
                </span>
              )}
            </div>

            {activeRecord?.adminRemarks && (
              <div className="mt-3 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900">
                <span className="font-black">Super Admin Remarks: </span>
                {activeRecord.adminRemarks}
              </div>
            )}

            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              {form.kind === 'scholarship' ? (
                <>
                  <label className="block text-xs font-bold text-slate-700">
                    Examination Preset Option
                    <select
                      value={form.examPreset}
                      onChange={(e) => {
                        const preset = e.target.value;
                        setForm((prev) => ({
                          ...prev,
                          examPreset: preset,
                          examName: preset === 'Custom Exam Name' ? prev.examName : preset,
                        }));
                      }}
                      className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-900 focus:border-blue-500 focus:outline-none"
                    >
                      {SCHOLARSHIP_EXAM_PRESETS.map((preset) => (
                        <option key={preset} value={preset}>
                          {preset}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="block text-xs font-bold text-slate-700">
                    Exact Examination Name *
                    <input
                      type="text"
                      value={form.examName}
                      onChange={(e) => updateField('examName', e.target.value)}
                      placeholder="e.g. State Pratibha Khoj Scholarship Test 2027"
                      className="mt-1.5 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-medium text-slate-900 focus:border-blue-500 focus:outline-none"
                    />
                  </label>
                  <label className="block text-xs font-bold text-slate-700">
                    Target Class / Academic Level
                    <input
                      type="text"
                      value={form.classOrLevel}
                      onChange={(e) => updateField('classOrLevel', e.target.value)}
                      placeholder="e.g. Class 3rd to 12th"
                      className="mt-1.5 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-medium text-slate-900 focus:border-blue-500 focus:outline-none"
                    />
                  </label>
                  <label className="block text-xs font-bold text-slate-700">
                    Total Scholarships / Seats
                    <input
                      type="number"
                      min={0}
                      value={form.totalSeats}
                      onChange={(e) => updateField('totalSeats', Math.max(0, Number(e.target.value) || 0))}
                      className="mt-1.5 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-medium text-slate-900 focus:border-blue-500 focus:outline-none"
                    />
                  </label>

                  {/* Multi-Select Sub Exam Categories with Per-Category Age & Qualification */}
                  <div className="sm:col-span-2 rounded-2xl border border-violet-200 bg-violet-50/40 p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="text-xs font-black text-[#0b2545]">
                          Select Sub Exam Category (Multi-Select + Custom)
                        </p>
                        <p className="text-[11px] text-slate-600">
                          Ek se zyada category select karein — har category ka alag Age Criteria aur Qualification khud edit kar sakte hain.
                        </p>
                      </div>
                      <span className="rounded-full bg-violet-600 px-2.5 py-0.5 text-[10px] font-black text-white">
                        {(form.subExamCategories ?? []).length} Selected
                      </span>
                    </div>

                    {/* 1-Click Preset Multi-Select Pills */}
                    <div className="mt-3 flex flex-wrap gap-1.5">
                      {SUB_EXAM_CATEGORY_PRESETS.map((preset) => {
                        const selected = (form.subExamCategories ?? []).some(
                          (c) => c.name.trim().toLowerCase() === preset.name.toLowerCase(),
                        );
                        return (
                          <button
                            key={preset.name}
                            type="button"
                            onClick={() => toggleSubExamCategoryPreset(preset)}
                            className={`inline-flex cursor-pointer items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-bold transition ${
                              selected
                                ? 'border-violet-600 bg-violet-600 text-white shadow-xs'
                                : 'border-slate-300 bg-white text-slate-700 hover:border-violet-400 hover:text-violet-800'
                            }`}
                          >
                            {selected ? <CheckCircle2 className="h-3 w-3" /> : <Plus className="h-3 w-3" />}
                            {preset.name}
                          </button>
                        );
                      })}
                    </div>

                    {/* Add Custom Sub Exam Category */}
                    <div className="mt-3 rounded-xl border border-dashed border-violet-300 bg-white/90 p-3">
                      <p className="text-[11px] font-black text-violet-900">Add Custom Sub Exam Category</p>
                      <div className="mt-2 grid gap-2 sm:grid-cols-12">
                        <input
                          type="text"
                          value={customSubCatName}
                          onChange={(e) => setCustomSubCatName(e.target.value)}
                          placeholder="Category Name (e.g. Graduate / Class 12th)"
                          className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-900 sm:col-span-4"
                        />
                        <input
                          type="number"
                          min={3}
                          max={80}
                          value={customSubCatMinAge || ''}
                          onChange={(e) =>
                            setCustomSubCatMinAge(e.target.value === '' ? 0 : Math.max(0, Number(e.target.value) || 0))
                          }
                          onBlur={() => setCustomSubCatMinAge((v) => Math.min(80, Math.max(3, v || 8)))}
                          placeholder="Min Age"
                          title="Minimum Age"
                          className="rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs font-semibold text-slate-900 sm:col-span-2"
                        />
                        <input
                          type="number"
                          min={3}
                          max={80}
                          value={customSubCatMaxAge || ''}
                          onChange={(e) =>
                            setCustomSubCatMaxAge(e.target.value === '' ? 0 : Math.max(0, Number(e.target.value) || 0))
                          }
                          onBlur={() => setCustomSubCatMaxAge((v) => Math.min(80, Math.max(3, v || 16)))}
                          placeholder="Max Age"
                          title="Maximum Age"
                          className="rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs font-semibold text-slate-900 sm:col-span-2"
                        />
                        <input
                          type="text"
                          value={customSubCatQual}
                          onChange={(e) => setCustomSubCatQual(e.target.value)}
                          placeholder="Qualification"
                          className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-900 sm:col-span-2"
                        />
                        <button
                          type="button"
                          onClick={addCustomSubExamCategory}
                          className="inline-flex cursor-pointer items-center justify-center gap-1 rounded-lg bg-violet-700 px-3 py-1.5 text-xs font-extrabold text-white hover:bg-violet-800 sm:col-span-2"
                        >
                          <Plus className="h-3.5 w-3.5" />
                          Add
                        </button>
                      </div>
                    </div>

                    {/* Per-Category Editable Age Criteria & Qualification Cards */}
                    {(form.subExamCategories ?? []).length > 0 && (
                      <div className="mt-3 space-y-2">
                        {(form.subExamCategories ?? []).map((cat, idx) => (
                          <div
                            key={cat.id}
                            className="rounded-xl border border-violet-200 bg-white p-3 shadow-2xs"
                          >
                            <div className="mb-2 flex items-center justify-between gap-2">
                              <span className="text-[11px] font-black text-violet-900">
                                Category #{idx + 1}
                              </span>
                              <button
                                type="button"
                                onClick={() => removeSubExamCategory(cat.id)}
                                className="inline-flex cursor-pointer items-center gap-1 text-[11px] font-bold text-rose-600 hover:underline"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                                Remove
                              </button>
                            </div>
                            <div className="grid gap-2 sm:grid-cols-12">
                              <label className="block text-[10px] font-bold text-slate-600 sm:col-span-4">
                                Category Name
                                <input
                                  type="text"
                                  value={cat.name}
                                  onChange={(e) => updateSubExamCategory(cat.id, { name: e.target.value })}
                                  className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-bold text-slate-900"
                                />
                              </label>
                              <label className="block text-[10px] font-bold text-slate-600 sm:col-span-2">
                                Min Age (Yrs)
                                <input
                                  type="number"
                                  min={3}
                                  max={80}
                                  value={cat.minAge || ''}
                                  onChange={(e) =>
                                    updateSubExamCategory(cat.id, {
                                      minAge: e.target.value === '' ? 0 : Math.max(0, Number(e.target.value) || 0),
                                    })
                                  }
                                  onBlur={() =>
                                    updateSubExamCategory(cat.id, { minAge: Math.min(80, Math.max(3, cat.minAge || 8)) })
                                  }
                                  className="mt-1 w-full rounded-lg border border-slate-300 px-2 py-1.5 text-xs font-bold text-slate-900"
                                />
                              </label>
                              <label className="block text-[10px] font-bold text-slate-600 sm:col-span-2">
                                Max Age (Yrs)
                                <input
                                  type="number"
                                  min={3}
                                  max={80}
                                  value={cat.maxAge || ''}
                                  onChange={(e) =>
                                    updateSubExamCategory(cat.id, {
                                      maxAge: e.target.value === '' ? 0 : Math.max(0, Number(e.target.value) || 0),
                                    })
                                  }
                                  onBlur={() =>
                                    updateSubExamCategory(cat.id, { maxAge: Math.min(80, Math.max(3, cat.maxAge || 18)) })
                                  }
                                  className="mt-1 w-full rounded-lg border border-slate-300 px-2 py-1.5 text-xs font-bold text-slate-900"
                                />
                              </label>
                              <label className="block text-[10px] font-bold text-slate-600 sm:col-span-4">
                                Qualification
                                <input
                                  type="text"
                                  value={cat.qualification}
                                  onChange={(e) => updateSubExamCategory(cat.id, { qualification: e.target.value })}
                                  placeholder="e.g. Studying in Class 4th to 6th"
                                  className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-semibold text-slate-900"
                                />
                              </label>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </>
              ) : (
                <>
                  <label className="block text-xs font-bold text-slate-700">
                    Department *
                    <select
                      value={form.department}
                      onChange={(e) => updateField('department', e.target.value)}
                      className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-900 focus:border-blue-500 focus:outline-none"
                    >
                      {JOB_DEPARTMENT_OPTIONS.map((dept) => (
                        <option key={dept} value={dept}>
                          {dept}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="block text-xs font-bold text-slate-700">
                    Job Category *
                    <select
                      value={form.jobCategory}
                      onChange={(e) => updateField('jobCategory', e.target.value)}
                      className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-900 focus:border-blue-500 focus:outline-none"
                    >
                      {JOB_CATEGORY_OPTIONS.map((cat) => (
                        <option key={cat} value={cat}>
                          {cat}
                        </option>
                      ))}
                    </select>
                  </label>
                  {form.department === 'Custom Department' && (
                    <label className="block text-xs font-bold text-slate-700 sm:col-span-2">
                      Custom Department Name *
                      <input
                        type="text"
                        value={form.customDepartment}
                        onChange={(e) => updateField('customDepartment', e.target.value)}
                        placeholder="Enter department name"
                        className="mt-1.5 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-medium text-slate-900 focus:border-blue-500 focus:outline-none"
                      />
                    </label>
                  )}
                </>
              )}

              <label className="block text-xs font-bold text-slate-700 sm:col-span-2">
                Official Notification Title
                <input
                  type="text"
                  value={form.notificationTitle}
                  onChange={(e) => updateField('notificationTitle', e.target.value)}
                  placeholder="Leave blank to auto-generate from Exam / Department name"
                  className="mt-1.5 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-medium text-slate-900 focus:border-blue-500 focus:outline-none"
                />
              </label>

              <label className="block text-xs font-bold text-slate-700 sm:col-span-2">
                Short Overview / Description
                <textarea
                  rows={2}
                  value={form.shortDescription}
                  onChange={(e) => updateField('shortDescription', e.target.value)}
                  placeholder="Brief summary of the exam or recruitment drive for candidates..."
                  className="mt-1.5 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-medium text-slate-900 focus:border-blue-500 focus:outline-none"
                />
              </label>

              {/* Add Exam City (State first -> City Name, both directly editable) */}
              <div className="sm:col-span-2 rounded-2xl border border-sky-200 bg-sky-50/40 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="flex items-center gap-1.5 text-xs font-black text-[#0b2545]">
                      <MapPin className="h-4 w-4 text-sky-700" />
                      Add Exam City (State &amp; City — Dono Khud Edit Karein)
                    </p>
                    <p className="text-[11px] text-slate-600">
                      Pehle State select/edit karein, phir City name add karein. Add karne ke baad bhi State aur City dono khud edit kar sakte hain.
                    </p>
                  </div>
                  <span className="rounded-full bg-sky-600 px-2.5 py-0.5 text-[10px] font-black text-white">
                    {(form.examCities ?? []).length} Cities
                  </span>
                </div>

                <div className="mt-3 grid gap-2 sm:grid-cols-12">
                  <select
                    value={examCityStateSelect}
                    onChange={(e) => {
                      const val = e.target.value;
                      setExamCityStateSelect(val);
                      if (val && val !== '__custom__') {
                        setExamCityStateInput(val);
                      } else if (val === '__custom__') {
                        setExamCityStateInput('');
                      }
                    }}
                    className="rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs font-semibold text-slate-900 sm:col-span-3"
                  >
                    <option value="">1. Select State</option>
                    {INDIAN_STATES_AND_UTS.map((st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                    <option value="__custom__">Custom State (Type Manually)</option>
                  </select>
                  <input
                    type="text"
                    value={examCityStateInput}
                    onChange={(e) => setExamCityStateInput(e.target.value)}
                    placeholder="State Name (Khud Edit Karein)"
                    className="rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs font-semibold text-slate-900 sm:col-span-3"
                  />
                  <input
                    type="text"
                    value={examCityNameInput}
                    onChange={(e) => setExamCityNameInput(e.target.value)}
                    placeholder="2. Exam City Name (e.g. Indore)"
                    className="rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs font-semibold text-slate-900 sm:col-span-4"
                  />
                  <button
                    type="button"
                    onClick={addExamCity}
                    className="inline-flex cursor-pointer items-center justify-center gap-1 rounded-lg bg-sky-700 px-3 py-2 text-xs font-extrabold text-white hover:bg-sky-800 sm:col-span-2"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Add City
                  </button>
                </div>

                {(form.examCities ?? []).length > 0 && (
                  <div className="mt-3 space-y-2">
                    {(form.examCities ?? []).map((item, idx) => (
                      <div
                        key={item.id}
                        className="grid items-center gap-2 rounded-xl border border-sky-200 bg-white p-2.5 sm:grid-cols-12"
                      >
                        <span className="text-[11px] font-black text-sky-900 sm:col-span-1">#{idx + 1}</span>
                        <input
                          type="text"
                          value={item.state}
                          onChange={(e) => updateExamCity(item.id, { state: e.target.value })}
                          placeholder="State Name"
                          className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-bold text-slate-900 sm:col-span-5"
                        />
                        <input
                          type="text"
                          value={item.city}
                          onChange={(e) => updateExamCity(item.id, { city: e.target.value })}
                          placeholder="City Name"
                          className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-bold text-slate-900 sm:col-span-5"
                        />
                        <button
                          type="button"
                          onClick={() => removeExamCity(item.id)}
                          className="inline-flex cursor-pointer items-center justify-center rounded-lg p-1.5 text-rose-600 hover:bg-rose-50 sm:col-span-1"
                          title="Remove exam city"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* Dynamic Posts Builder for Job Recruitment */}
            {form.kind === 'job' && (
              <div className="mt-5 border-t border-slate-100 pt-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h4 className="text-xs font-black uppercase tracking-wide text-[#0b2545]">
                      Post Names &amp; Vacancy Breakdown *
                    </h4>
                    <p className="text-[11px] text-slate-500">
                      Add one or more posts under {resolveDepartmentLabel(form)}.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={addJobPost}
                    className="inline-flex cursor-pointer items-center gap-1 rounded-lg bg-blue-50 px-3 py-1.5 text-xs font-extrabold text-blue-700 hover:bg-blue-100"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Add Post
                  </button>
                </div>

                <div className="mt-3 space-y-3">
                  {form.posts.map((post, idx) => (
                    <div key={post.id} className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
                      <div className="mb-2 flex items-center justify-between">
                        <span className="text-[11px] font-black text-slate-600">Post #{idx + 1}</span>
                        {form.posts.length > 1 && (
                          <button
                            type="button"
                            onClick={() => removeJobPost(post.id)}
                            className="inline-flex cursor-pointer items-center gap-1 text-[11px] font-bold text-rose-600 hover:underline"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            Remove
                          </button>
                        )}
                      </div>
                      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                        <input
                          type="text"
                          value={post.postName}
                          onChange={(e) => updateJobPost(post.id, { postName: e.target.value })}
                          placeholder="Post Name (e.g. Sanitary Supervisor)"
                          className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-900"
                        />
                        <input
                          type="number"
                          min={1}
                          value={post.vacancies}
                          onChange={(e) => updateJobPost(post.id, { vacancies: Math.max(1, Number(e.target.value) || 1) })}
                          placeholder="Vacancies"
                          className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-900"
                        />
                        <input
                          type="text"
                          value={post.salaryOrStipend}
                          onChange={(e) => updateJobPost(post.id, { salaryOrStipend: e.target.value })}
                          placeholder="Salary / Stipend (e.g. ₹18,000/mo)"
                          className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-900"
                        />
                        <input
                          type="text"
                          value={post.location}
                          onChange={(e) => updateJobPost(post.id, { location: e.target.value })}
                          placeholder="Posting Location / District"
                          className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-900"
                        />
                        <input
                          type="text"
                          value={post.qualification}
                          onChange={(e) => updateJobPost(post.id, { qualification: e.target.value })}
                          placeholder="Required Qualification"
                          className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-900 sm:col-span-2"
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Step 2: Dates, Eligibility & Application Fee */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
            <h3 className="border-b border-slate-100 pb-3 text-sm font-black text-[#0b2545]">
              2. Important Dates, Eligibility &amp; Application Fee
            </h3>

            <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <label className="block text-xs font-bold text-slate-700">
                Registration Start
                <input
                  type="date"
                  value={form.registrationStartDate}
                  onChange={(e) => updateField('registrationStartDate', e.target.value)}
                  className="mt-1.5 w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-900"
                />
              </label>
              <label className="block text-xs font-bold text-slate-700">
                Last Date to Apply
                <input
                  type="date"
                  value={form.registrationEndDate}
                  onChange={(e) => updateField('registrationEndDate', e.target.value)}
                  className="mt-1.5 w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-900"
                />
              </label>
              <label className="block text-xs font-bold text-slate-700">
                {form.kind === 'scholarship' ? 'Examination Date' : 'Exam / Interview Date'}
                <input
                  type="date"
                  value={form.examOrInterviewDate}
                  onChange={(e) => updateField('examOrInterviewDate', e.target.value)}
                  className="mt-1.5 w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-900"
                />
              </label>
              <label className="block text-xs font-bold text-slate-700">
                Result Date
                <input
                  type="date"
                  value={form.resultDate}
                  onChange={(e) => updateField('resultDate', e.target.value)}
                  className="mt-1.5 w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-900"
                />
              </label>
            </div>

            <div className="mt-4 grid gap-4 sm:grid-cols-3">
              <div>
                <span className="block text-xs font-bold text-slate-700">Application Fee Type</span>
                <div className="mt-1.5 flex gap-2">
                  <button
                    type="button"
                    onClick={() => setForm((prev) => ({ ...prev, feeType: 'paid' }))}
                    className={`flex-1 cursor-pointer rounded-xl border px-3 py-2 text-xs font-extrabold ${
                      form.feeType === 'paid'
                        ? 'border-blue-600 bg-blue-50 text-blue-800'
                        : 'border-slate-300 bg-white text-slate-600'
                    }`}
                  >
                    Paid (₹)
                  </button>
                  <button
                    type="button"
                    onClick={() => setForm((prev) => ({ ...prev, feeType: 'free', applicationFeeInr: 0 }))}
                    className={`flex-1 cursor-pointer rounded-xl border px-3 py-2 text-xs font-extrabold ${
                      form.feeType === 'free'
                        ? 'border-emerald-600 bg-emerald-50 text-emerald-800'
                        : 'border-slate-300 bg-white text-slate-600'
                    }`}
                  >
                    Free (₹0)
                  </button>
                </div>
              </div>
              <label className="block text-xs font-bold text-slate-700">
                Application Fee (₹)
                <input
                  type="number"
                  min={0}
                  disabled={form.feeType === 'free'}
                  value={form.feeType === 'free' ? 0 : form.applicationFeeInr}
                  onChange={(e) => updateField('applicationFeeInr', Math.max(0, Number(e.target.value) || 0))}
                  className="mt-1.5 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-bold text-slate-900 disabled:bg-slate-100"
                />
              </label>
              <label className="block text-xs font-bold text-slate-700">
                Category-wise Fee Note
                <input
                  type="text"
                  value={form.categoryFeeNote}
                  onChange={(e) => updateField('categoryFeeNote', e.target.value)}
                  placeholder="e.g. SC/ST/Girls: 50% concession"
                  className="mt-1.5 w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-medium text-slate-900"
                />
              </label>
            </div>

            <div className="mt-4 grid gap-4 sm:grid-cols-3">
              <label className="block text-xs font-bold text-slate-700">
                Minimum Age (Years)
                <input
                  type="number"
                  min={5}
                  max={80}
                  value={form.minAge}
                  onChange={(e) => updateField('minAge', Math.max(5, Number(e.target.value) || 12))}
                  className="mt-1.5 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-semibold text-slate-900"
                />
              </label>
              <label className="block text-xs font-bold text-slate-700">
                Maximum Age (Years)
                <input
                  type="number"
                  min={5}
                  max={80}
                  value={form.maxAge}
                  onChange={(e) => updateField('maxAge', Math.max(5, Number(e.target.value) || 35))}
                  className="mt-1.5 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-semibold text-slate-900"
                />
              </label>
              <label className="block text-xs font-bold text-slate-700">
                Age Relaxation Note
                <input
                  type="text"
                  value={form.ageRelaxationNote}
                  onChange={(e) => updateField('ageRelaxationNote', e.target.value)}
                  className="mt-1.5 w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-medium text-slate-900"
                />
              </label>
            </div>

            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <label className="block text-xs font-bold text-slate-700 sm:col-span-2">
                Eligibility Criteria
                <textarea
                  rows={2}
                  value={form.eligibilityCriteria}
                  onChange={(e) => updateField('eligibilityCriteria', e.target.value)}
                  placeholder="Educational qualification, minimum marks, domicile requirements..."
                  className="mt-1.5 w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-medium text-slate-900"
                />
              </label>
              <label className="block text-xs font-bold text-slate-700">
                Helpline Phone
                <input
                  type="text"
                  value={form.helplinePhone}
                  onChange={(e) => updateField('helplinePhone', e.target.value)}
                  placeholder="+91 98XXXXXXXX"
                  className="mt-1.5 w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-medium text-slate-900"
                />
              </label>
              <label className="block text-xs font-bold text-slate-700">
                Helpline Email
                <input
                  type="email"
                  value={form.helplineEmail}
                  onChange={(e) => updateField('helplineEmail', e.target.value)}
                  placeholder="helpdesk@organisation.org"
                  className="mt-1.5 w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-medium text-slate-900"
                />
              </label>
              <label className="block text-xs font-bold text-slate-700 sm:col-span-2">
                Candidate Instructions (Printed on Official Notification PDF)
                <textarea
                  rows={3}
                  value={form.instructions}
                  onChange={(e) => updateField('instructions', e.target.value)}
                  placeholder="Important rules, admit card release info, document verification instructions..."
                  className="mt-1.5 w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-medium text-slate-900"
                />
              </label>
            </div>
          </div>

          {/* Step 3: Applicant Form Fields Builder */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-sm font-black text-[#0b2545]">
                  3. Applicant Form Fields (What Details You Want From Candidates)
                </h3>
                <p className="text-xs text-slate-500">
                  Enable/disable fields, mark mandatory fields, or add custom questions &amp; document uploads.
                </p>
              </div>
              <span className="rounded-full bg-blue-50 px-2.5 py-1 text-[11px] font-extrabold text-blue-700">
                {form.applicantFields.filter((f) => f.enabled).length} Active Fields
              </span>
            </div>

            <div className="mt-3 divide-y divide-slate-100">
              {form.applicantFields.map((field) => (
                <div key={field.id} className="flex flex-wrap items-center justify-between gap-3 py-2.5">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <input
                      type="checkbox"
                      checked={field.enabled}
                      onChange={(e) => updateApplicantField(field.id, { enabled: e.target.checked })}
                      className="h-4 w-4 rounded border-slate-300 text-blue-600"
                    />
                    <div className="min-w-0">
                      <p className={`truncate text-xs font-bold ${field.enabled ? 'text-slate-900' : 'text-slate-400 line-through'}`}>
                        {field.label}
                      </p>
                      <p className="text-[10px] text-slate-500">
                        Type: {field.type}
                        {field.options ? ` · Options: ${field.options}` : ''}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <label className="inline-flex cursor-pointer items-center gap-1 text-[11px] font-bold text-slate-600">
                      <input
                        type="checkbox"
                        disabled={!field.enabled}
                        checked={field.required}
                        onChange={(e) => updateApplicantField(field.id, { required: e.target.checked })}
                        className="h-3.5 w-3.5 rounded border-slate-300 text-rose-600"
                      />
                      Mandatory
                    </label>
                    {field.isCustom && (
                      <button
                        type="button"
                        onClick={() => removeApplicantField(field.id)}
                        className="cursor-pointer rounded-md p-1 text-rose-600 hover:bg-rose-50"
                        title="Remove custom field"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>

            {/* Quick-Select Remaining Form Fields (Before Admin Submission) */}
            <div className="mt-4 rounded-xl border border-blue-100 bg-blue-50/40 p-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-black text-[#0b2545]">Quick-Select Additional Form Fields (1-Click)</p>
                <span className="text-[10px] font-bold text-slate-500">Admin ko bhejne se pehle sabhi fields select kar lein</span>
              </div>
              <div className="mt-2.5 flex flex-wrap gap-1.5">
                {EXTRA_APPLICANT_FIELD_PRESETS.map((preset) => {
                  const selected = form.applicantFields.some((f) => f.id === preset.id);
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => toggleExtraPresetField(preset)}
                      className={`inline-flex cursor-pointer items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-bold transition ${
                        selected
                          ? 'border-blue-600 bg-blue-600 text-white shadow-xs'
                          : 'border-slate-300 bg-white text-slate-700 hover:border-blue-400 hover:text-blue-700'
                      }`}
                    >
                      {selected ? <CheckCircle2 className="h-3 w-3" /> : <Plus className="h-3 w-3" />}
                      {preset.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Add Custom Field Bar */}
            <div className="mt-4 rounded-xl border border-dashed border-slate-300 bg-slate-50 p-3.5">
              <p className="text-xs font-black text-slate-700">Add Custom Field</p>
              <div className="mt-2 grid gap-2.5 sm:grid-cols-4">
                <input
                  type="text"
                  value={newFieldLabel}
                  onChange={(e) => setNewFieldLabel(e.target.value)}
                  placeholder="Field label (e.g. Caste Certificate)"
                  className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-900 sm:col-span-2"
                />
                <select
                  value={newFieldType}
                  onChange={(e) => setNewFieldType(e.target.value as ApplicantFieldType)}
                  className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-900"
                >
                  {FIELD_TYPES.map((t) => (
                    <option key={t.value} value={t.value}>
                      {t.label}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={addCustomApplicantField}
                  className="inline-flex cursor-pointer items-center justify-center gap-1 rounded-lg bg-[#0b2545] px-3 py-1.5 text-xs font-extrabold text-white hover:bg-[#163a6b]"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Add Field
                </button>
              </div>
              <div className="mt-2 flex flex-wrap items-center gap-3">
                {newFieldType === 'select' && (
                  <input
                    type="text"
                    value={newFieldOptions}
                    onChange={(e) => setNewFieldOptions(e.target.value)}
                    placeholder="Comma-separated options (e.g. Option A, Option B)"
                    className="flex-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs text-slate-900"
                  />
                )}
                <label className="inline-flex cursor-pointer items-center gap-1.5 text-[11px] font-bold text-slate-600">
                  <input
                    type="checkbox"
                    checked={newFieldRequired}
                    onChange={(e) => setNewFieldRequired(e.target.checked)}
                    className="h-3.5 w-3.5 rounded border-slate-300"
                  />
                  Mark as Mandatory
                </label>
              </div>
            </div>
          </div>

          {/* Step 4: Exam / Selection Test Columns (Configure in 1 Go Before Submitting) */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
              <div>
                <h3 className="flex items-center gap-2 text-sm font-black text-[#0b2545]">
                  <ClipboardList className="h-4 w-4 text-indigo-600" />
                  4. {form.kind === 'scholarship' ? 'Exam Test Columns & Marking Scheme' : 'Selection Stages & Test Structure'}
                </h3>
                <p className="text-xs text-slate-500">
                  Configure all subject/stage columns, marks, and duration right now before submitting — automatically saved with your form.
                </p>
              </div>
              <span className="rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-extrabold text-slate-700">
                Total: {totalTestMarks} Marks · {totalTestDuration} Min
              </span>
            </div>

            <div className="mt-4 space-y-3">
                {form.testColumns.map((col, idx) => (
                  <div key={col.id} className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
                    <div className="mb-2 flex items-center justify-between">
                      <span className="text-[11px] font-black text-slate-600">
                        {form.kind === 'scholarship' ? `Section #${idx + 1}` : `Stage #${idx + 1}`}
                      </span>
                      <button
                        type="button"
                        onClick={() => removeTestColumn(col.id)}
                        className="inline-flex cursor-pointer items-center gap-1 text-[11px] font-bold text-rose-600 hover:underline"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        Remove
                      </button>
                    </div>
                    <div className="grid gap-2.5 sm:grid-cols-3 lg:grid-cols-6">
                      <input
                        type="text"
                        value={col.sectionName}
                        onChange={(e) => updateTestColumn(col.id, { sectionName: e.target.value })}
                        placeholder="Subject / Stage Name"
                        className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-900 sm:col-span-2"
                      />
                      <select
                        value={col.mode}
                        onChange={(e) => updateTestColumn(col.id, { mode: e.target.value as TestColumnItem['mode'] })}
                        className="rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs font-semibold text-slate-900"
                      >
                        {TEST_MODES.map((m) => (
                          <option key={m} value={m}>
                            {m}
                          </option>
                        ))}
                      </select>
                      <input
                        type="number"
                        min={1}
                        value={col.questionsCount}
                        onChange={(e) => updateTestColumn(col.id, { questionsCount: Math.max(1, Number(e.target.value) || 1) })}
                        placeholder="Questions"
                        title="Number of Questions"
                        className="rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs font-semibold text-slate-900"
                      />
                      <input
                        type="number"
                        min={1}
                        value={col.maxMarks}
                        onChange={(e) => updateTestColumn(col.id, { maxMarks: Math.max(1, Number(e.target.value) || 1) })}
                        placeholder="Max Marks"
                        title="Maximum Marks"
                        className="rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs font-semibold text-slate-900"
                      />
                      <input
                        type="number"
                        min={1}
                        value={col.durationMinutes}
                        onChange={(e) => updateTestColumn(col.id, { durationMinutes: Math.max(1, Number(e.target.value) || 1) })}
                        placeholder="Minutes"
                        title="Duration (Minutes)"
                        className="rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs font-semibold text-slate-900"
                      />
                      <input
                        type="number"
                        min={0}
                        value={col.passingMarks}
                        onChange={(e) => updateTestColumn(col.id, { passingMarks: Math.max(0, Number(e.target.value) || 0) })}
                        placeholder="Passing Marks"
                        title="Passing Marks"
                        className="rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs font-semibold text-slate-900 sm:col-span-2"
                      />
                      <input
                        type="text"
                        value={col.negativeMarking}
                        onChange={(e) => updateTestColumn(col.id, { negativeMarking: e.target.value })}
                        placeholder="Negative Marking (e.g. None or 0.25)"
                        className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-900 sm:col-span-4"
                      />
                    </div>
                  </div>
                ))}

                <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
                  <button
                    type="button"
                    onClick={addTestColumn}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-extrabold text-slate-700 hover:bg-slate-50"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Add Test Column
                  </button>
                  {activeRecord ? (
                    <button
                      type="button"
                      disabled={savingColumns}
                      onClick={() => void handleSaveTestColumns()}
                      className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-black text-white shadow-xs hover:bg-emerald-700 disabled:opacity-60"
                    >
                      <Save className="h-3.5 w-3.5" />
                      {savingColumns ? 'Saving Columns…' : 'Save Test Columns'}
                    </button>
                  ) : (
                    <span className="text-[11px] font-semibold text-slate-500">
                      Included automatically when you click Save Draft or Submit for Approval
                    </span>
                  )}
                </div>
              </div>
          </div>

          {/* Step 5: Exam Mode, Form Quantity & Cost Calculator (GST Extra) — Before Submit */}
          <div className="rounded-2xl border border-indigo-200 bg-white p-5 shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
              <div>
                <h3 className="flex items-center gap-2 text-sm font-black text-[#0b2545]">
                  <IndianRupee className="h-4 w-4 text-indigo-600" />
                  5. Exam Mode, Form Quantity &amp; Service Cost (GST 18% Extra)
                </h3>
                <p className="text-xs text-slate-500">
                  Submit karne se pehle Online service mode aur form quantity select karein — instant cost calculation ke saath.
                </p>
              </div>
              <span className="rounded-full bg-indigo-50 px-3 py-1 text-[11px] font-black text-indigo-800">
                Est. Total: ₹{serviceEstimate.grandTotalInr.toLocaleString('en-IN')} (incl. 18% GST)
              </span>
            </div>

            {/* Locked Per-Form Rate & Hard Quota Notice */}
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50/80 px-3.5 py-2.5 text-[11px] text-amber-950">
              <p className="flex items-center gap-1.5 font-extrabold">
                <Lock className="h-3.5 w-3.5 text-amber-700" />
                Per-Form Fee Locked at ₹{serviceEstimate.perCandidateInr} / Form (+ 18% GST Extra)
              </p>
              <p className="font-semibold">
                Ordered quantity ({billing.formQuantity}) par form automatically LOCK ho jayega — aage ke liye Super Admin permission zaroori hogi.
              </p>
            </div>

            {/* 3 Selectable Service Mode Cards */}
            <div className="mt-4 grid gap-3 sm:grid-cols-3">
              {([
                {
                  id: 'online_form_only' as ServiceBillingMode,
                  title: 'Online Form + Admit Card + Result + Offline Exam',
                  rate: `₹${ONLINE_FORM_ONLY_FEE_INR} / form + ₹${OFFLINE_PAGE_RATE_INR} / page`,
                  sub: `₹${ONLINE_FORM_ONLY_FEE_INR}/form + No. of Pages × ₹${OFFLINE_PAGE_RATE_INR} (+ 18% GST extra). Auto-locks at limit.`,
                },
                {
                  id: 'online_form_and_exam' as ServiceBillingMode,
                  title: 'Online Form + Online Exam + Admit Card + Result',
                  rate: `₹${ONLINE_FORM_AND_EXAM_FEE_INR} / form`,
                  sub: `Online form + Online CBT Exam + Admit Card & Result (+ 18% GST extra).`,
                },
                {
                  id: 'online_form_and_interview' as ServiceBillingMode,
                  title: 'Online Form + Online Interview',
                  rate: `₹${ONLINE_FORM_AND_INTERVIEW_FEE_INR} / form`,
                  sub: `Online form + Online Interview schedule & result (+ 18% GST extra).`,
                },
              ]).map((opt) => {
                const active = billing.serviceMode === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => updateBilling({ serviceMode: opt.id })}
                    className={`cursor-pointer rounded-xl border p-3.5 text-left transition ${
                      active
                        ? 'border-blue-600 bg-blue-50/70 ring-2 ring-blue-500/20'
                        : 'border-slate-200 bg-slate-50/50 hover:border-slate-300'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className={`text-xs font-black ${active ? 'text-blue-900' : 'text-slate-900'}`}>
                        {opt.title}
                      </span>
                    </div>
                    <p className={`mt-1.5 text-sm font-black ${active ? 'text-blue-700' : 'text-slate-800'}`}>
                      {opt.rate}
                    </p>
                    <p className="mt-1 text-[11px] leading-snug text-slate-600">{opt.sub}</p>
                  </button>
                );
              })}
            </div>

            {/* Form Quantity & Offline Exam Pages Inputs */}
            <div className="mt-4 grid gap-3 sm:grid-cols-3">
              <label className="block text-xs font-bold text-slate-700">
                Quantity of Forms / Candidates * {isApproved && <span className="text-[10px] font-extrabold text-amber-700">(Locked)</span>}
                <input
                  type="number"
                  min={1}
                  disabled={isApproved}
                  value={billing.formQuantity}
                  onChange={(e) => updateBilling({ formQuantity: Math.max(0, Number(e.target.value) || 0) })}
                  placeholder="e.g. 1000"
                  className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-slate-900 disabled:bg-slate-100 disabled:text-slate-500"
                />
                {isApproved && (
                  <span className="mt-1 block text-[10px] font-semibold text-amber-700">
                    Approved quota locked — use Request Admin Permission on the right to extend.
                  </span>
                )}
              </label>

              {billing.serviceMode === 'online_form_only' && (
                <>
                  <label className="block text-xs font-bold text-slate-700">
                    No. of Questions (Offline Exam)
                    <input
                      type="number"
                      min={0}
                      value={billing.offlineQuestionsCount ?? 0}
                      onChange={(e) => updateBilling({ offlineQuestionsCount: Math.max(0, Number(e.target.value) || 0) })}
                      placeholder="e.g. 200"
                      className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-slate-900"
                    />
                    {(billing.offlineQuestionsCount ?? 0) >= 200 && (
                      <span className="mt-1 block text-[10px] font-bold text-amber-700">
                        200+ questions — enter exact exam paper pages next.
                      </span>
                    )}
                  </label>

                  <label className="block text-xs font-bold text-slate-700">
                    No. of Pages per Paper (₹{OFFLINE_PAGE_RATE_INR}/page)
                    <input
                      type="number"
                      min={0}
                      value={billing.offlinePagesPerPaper ?? 0}
                      onChange={(e) => updateBilling({ offlinePagesPerPaper: Math.max(0, Number(e.target.value) || 0) })}
                      placeholder="e.g. 12"
                      className="mt-1 w-full rounded-xl border border-indigo-300 bg-white px-3 py-2 text-xs font-bold text-slate-900"
                    />
                    <span className="mt-1 block text-[10px] font-semibold text-slate-500">
                      Per form: ₹{ONLINE_FORM_ONLY_FEE_INR} + ({billing.offlinePagesPerPaper ?? 0} × ₹{OFFLINE_PAGE_RATE_INR}) = ₹{ONLINE_FORM_ONLY_FEE_INR + (billing.offlinePagesPerPaper ?? 0) * OFFLINE_PAGE_RATE_INR}
                    </span>
                  </label>
                </>
              )}
            </div>

            {/* Optional Add-On Checkboxes (+₹50 PDF Notification, +₹500 Eltnoy Exam Guidance Assistant) */}
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-indigo-200 bg-indigo-50/50 p-3.5 transition hover:border-indigo-300">
                <input
                  type="checkbox"
                  checked={Boolean(billing.includePdfNotification)}
                  onChange={(e) => updateBilling({ includePdfNotification: e.target.checked })}
                  className="mt-0.5 h-4 w-4 rounded border-indigo-300 text-indigo-600"
                />
                <div className="flex-1">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-black text-[#0b2545]">
                      Get Exam PDF Notification
                    </span>
                    <span className="rounded-full bg-indigo-600 px-2.5 py-0.5 text-[11px] font-black text-white">
                      + ₹{PDF_NOTIFICATION_ADDON_INR} Extra
                    </span>
                  </div>
                  <p className="mt-0.5 text-[11px] text-slate-600">
                    Official Exam PDF Notification with your live website form link (+ ₹{PDF_NOTIFICATION_ADDON_INR} + 18% GST extra).
                  </p>
                </div>
              </label>

              <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-violet-200 bg-violet-50/50 p-3.5 transition hover:border-violet-300">
                <input
                  type="checkbox"
                  checked={Boolean(billing.includeGuidanceAssistant)}
                  onChange={(e) => updateBilling({ includeGuidanceAssistant: e.target.checked })}
                  className="mt-0.5 h-4 w-4 rounded border-violet-300 text-violet-600"
                />
                <div className="flex-1">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-black text-[#0b2545]">
                      Get Eltnoy Exam Guidance Assistant
                    </span>
                    <span className="rounded-full bg-violet-600 px-2.5 py-0.5 text-[11px] font-black text-white">
                      + ₹{GUIDANCE_ASSISTANT_ADDON_INR} Extra
                    </span>
                  </div>
                  <p className="mt-0.5 text-[11px] text-slate-600">
                    Dedicated Eltnoy Exam Guidance Assistant support for setup &amp; launch (+ ₹{GUIDANCE_ASSISTANT_ADDON_INR} + 18% GST extra).
                  </p>
                </div>
              </label>
            </div>

            {/* Live Cost Breakdown Summary */}
            <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-2">
                <span className="font-extrabold text-slate-800">{serviceEstimate.modeLabel}</span>
                <span className="font-bold text-slate-600">{serviceEstimate.rateSummary}</span>
              </div>
              <div className="mt-2.5 grid gap-2 sm:grid-cols-3">
                <div className="rounded-lg bg-white p-2.5 border border-slate-200">
                  <p className="text-[10px] font-bold uppercase text-slate-500">
                    Base Cost ({serviceEstimate.formQuantity} × ₹{serviceEstimate.perCandidateInr}{serviceEstimate.pdfNotificationAddonInr > 0 ? ` + ₹${serviceEstimate.pdfNotificationAddonInr} PDF` : ''}{serviceEstimate.guidanceAssistantAddonInr > 0 ? ` + ₹${serviceEstimate.guidanceAssistantAddonInr} Guidance` : ''})
                  </p>
                  <p className="mt-0.5 text-sm font-black text-slate-900">₹{serviceEstimate.subtotalInr.toLocaleString('en-IN')}</p>
                </div>
                <div className="rounded-lg bg-white p-2.5 border border-slate-200">
                  <p className="text-[10px] font-bold uppercase text-slate-500">GST ({serviceEstimate.gstRatePercent}% Extra)</p>
                  <p className="mt-0.5 text-sm font-black text-amber-700">+ ₹{serviceEstimate.gstInr.toLocaleString('en-IN')}</p>
                </div>
                <div className="rounded-lg bg-emerald-50 p-2.5 border border-emerald-200">
                  <p className="text-[10px] font-bold uppercase text-emerald-700">Grand Total (incl. GST)</p>
                  <p className="mt-0.5 text-sm font-black text-emerald-900">₹{serviceEstimate.grandTotalInr.toLocaleString('en-IN')}</p>
                </div>
              </div>
            </div>

            {/* Document Upload Required Checklist (Synced with Applicant Fields) */}
            <div className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50/40 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="flex items-center gap-1.5 text-xs font-black text-[#0b2545]">
                    <Upload className="h-4 w-4 text-emerald-700" />
                    Document Upload Required (Candidate Documents)
                  </p>
                  <p className="text-[11px] text-slate-600">
                    Select karein candidates ko form bharte waqt kaunse documents upload karne honge — form banne ke baad Upload Check se cross-check kar sakte hain.
                  </p>
                </div>
                <span className="rounded-full bg-emerald-600 px-2.5 py-0.5 text-[10px] font-black text-white">
                  {form.applicantFields.filter((f) => f.type === 'file' && f.enabled).length} Active Uploads
                </span>
              </div>

              <div className="mt-3 space-y-2">
                {form.applicantFields
                  .filter((f) => f.type === 'file')
                  .map((docField) => (
                    <div
                      key={docField.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-emerald-200/80 bg-white px-3 py-2 text-xs"
                    >
                      <label className="flex cursor-pointer items-center gap-2 font-bold text-slate-800">
                        <input
                          type="checkbox"
                          checked={docField.enabled}
                          onChange={(e) => updateApplicantField(docField.id, { enabled: e.target.checked })}
                          className="h-4 w-4 rounded border-slate-300 text-emerald-600"
                        />
                        <span className={docField.enabled ? '' : 'text-slate-400 line-through'}>
                          {docField.label}
                        </span>
                      </label>
                      <div className="flex items-center gap-2">
                        <label className="inline-flex cursor-pointer items-center gap-1 text-[11px] font-bold text-slate-600">
                          <input
                            type="checkbox"
                            disabled={!docField.enabled}
                            checked={docField.required}
                            onChange={(e) => updateApplicantField(docField.id, { required: e.target.checked })}
                            className="h-3.5 w-3.5 rounded border-slate-300 text-rose-600"
                          />
                          Required
                        </label>
                        {docField.isCustom && (
                          <button
                            type="button"
                            onClick={() => removeApplicantField(docField.id)}
                            className="cursor-pointer rounded p-1 text-rose-600 hover:bg-rose-50"
                            title="Remove document"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
              </div>

              {/* 1-Click Document Presets */}
              <div className="mt-3 flex flex-wrap items-center gap-1.5">
                <span className="text-[10px] font-extrabold text-slate-600">Quick Add:</span>
                {EXTRA_APPLICANT_FIELD_PRESETS.filter((p) => p.type === 'file').map((preset) => {
                  const exists = form.applicantFields.some((f) => f.id === preset.id);
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => toggleExtraPresetField(preset)}
                      className={`inline-flex cursor-pointer items-center gap-1 rounded-full border px-2.5 py-0.5 text-[10px] font-bold transition ${
                        exists
                          ? 'border-emerald-600 bg-emerald-600 text-white'
                          : 'border-slate-300 bg-white text-slate-700 hover:border-emerald-400'
                      }`}
                    >
                      {exists ? <CheckCircle2 className="h-3 w-3" /> : <Plus className="h-3 w-3" />}
                      {preset.label}
                    </button>
                  );
                })}
              </div>

              {/* Add Custom Document Upload Requirement */}
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <input
                  type="text"
                  value={newDocLabel}
                  onChange={(e) => setNewDocLabel(e.target.value)}
                  placeholder="Custom Document (e.g. Caste / Domicile / 10th Marksheet)"
                  className="min-w-[200px] flex-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-900"
                />
                <label className="inline-flex cursor-pointer items-center gap-1 text-[11px] font-bold text-slate-700">
                  <input
                    type="checkbox"
                    checked={newDocRequired}
                    onChange={(e) => setNewDocRequired(e.target.checked)}
                    className="h-3.5 w-3.5 rounded border-slate-300 text-rose-600"
                  />
                  Mandatory
                </label>
                <button
                  type="button"
                  onClick={addQuickDocumentField}
                  className="inline-flex cursor-pointer items-center gap-1 rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-extrabold text-white hover:bg-emerald-800"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Add Document
                </button>
              </div>
            </div>

            {/* Online Payment UPI QR Scanner */}
            <div className="mt-4 grid gap-4 rounded-xl border border-blue-200 bg-blue-50/40 p-4 sm:grid-cols-[170px_1fr] items-center">
              <div className="flex flex-col items-center rounded-xl border border-slate-200 bg-white p-2.5 shadow-xs">
                {orderQrSvg ? (
                  <div
                    className="h-36 w-36 [&>svg]:h-full [&>svg]:w-full"
                    dangerouslySetInnerHTML={{ __html: orderQrSvg }}
                  />
                ) : (
                  <div className="grid h-36 w-36 place-items-center text-slate-400">
                    <QrCode className="h-10 w-10" />
                  </div>
                )}
                <span className="mt-1 text-[10px] font-black text-slate-700">Scan &amp; Pay via UPI</span>
              </div>
              <div className="space-y-2.5 text-xs">
                <p className="flex items-center gap-1.5 font-black text-[#0b2545]">
                  <QrCode className="h-4 w-4 text-blue-600" />
                  Online Payment Scanner (PhonePe / GPay / Paytm / BHIM)
                </p>
                <p className="text-[11px] text-slate-600">
                  Scan QR to pay <strong>₹{serviceEstimate.grandTotalInr.toLocaleString('en-IN')}</strong> for <strong>{serviceEstimate.formQuantity} forms</strong> (incl. 18% GST) to UPI ID:{' '}
                  <strong className="font-mono text-slate-900">{resolvedUpiId}</strong>
                </p>
                <div className="flex flex-wrap items-center gap-2">
                  {orderUpiUri && (
                    <a
                      href={orderUpiUri}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-1.5 text-[11px] font-black text-white hover:bg-blue-700"
                    >
                      Open UPI App
                    </a>
                  )}
                  <input
                    type="text"
                    value={billing.orderPaymentUtr || ''}
                    onChange={(e) => updateBilling({ orderPaymentUtr: e.target.value })}
                    placeholder="Enter UPI UTR / Ref No. after scanning"
                    className="min-w-[220px] flex-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-900"
                  />
                </div>

                {/* Payment Screenshot / Receipt Upload for Cross-Check */}
                <div className="flex flex-wrap items-center gap-2 rounded-lg border border-blue-200/80 bg-white/90 px-3 py-2">
                  <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-blue-300 bg-blue-50 px-2.5 py-1 text-[11px] font-extrabold text-blue-800 hover:bg-blue-100">
                    <Upload className="h-3.5 w-3.5" />
                    {billing.orderPaymentReceiptDataUrl ? 'Change Payment Screenshot' : 'Upload Payment Screenshot'}
                    <input
                      type="file"
                      accept="image/*,.pdf"
                      onChange={(e) => void handlePaymentReceiptUpload(e)}
                      className="hidden"
                    />
                  </label>
                  {billing.orderPaymentReceiptDataUrl ? (
                    <>
                      <span className="truncate max-w-[180px] text-[11px] font-bold text-emerald-700">
                        {billing.orderPaymentReceiptName || 'Receipt Uploaded'}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setPreviewDoc({
                            label: 'Payment Screenshot / Receipt',
                            name: billing.orderPaymentReceiptName || 'payment-receipt',
                            dataUrl: billing.orderPaymentReceiptDataUrl || '',
                          })
                        }
                        className="inline-flex cursor-pointer items-center gap-1 rounded-md bg-slate-100 px-2 py-1 text-[10px] font-bold text-slate-700 hover:bg-slate-200"
                      >
                        <Eye className="h-3 w-3" />
                        View
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          updateBilling({ orderPaymentReceiptName: '', orderPaymentReceiptDataUrl: '' })
                        }
                        className="cursor-pointer text-[10px] font-bold text-rose-600 hover:underline"
                      >
                        Remove
                      </button>
                    </>
                  ) : (
                    <span className="text-[10px] font-medium text-slate-500">
                      Optional: Payment screenshot upload karein cross-check ke liye
                    </span>
                  )}
                </div>
              </div>
            </div>

            {/* Inline Feedback Right Above Submit Button */}
            {feedback && (
              <div
                role="status"
                className={`mt-4 flex items-center gap-2 rounded-xl border px-3.5 py-2.5 text-xs font-bold ${
                  feedback.tone === 'success'
                    ? 'border-emerald-300 bg-emerald-50 text-emerald-900'
                    : 'border-rose-300 bg-rose-50 text-rose-900'
                }`}
              >
                {feedback.tone === 'success' ? (
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                ) : (
                  <AlertCircle className="h-4 w-4 shrink-0 text-rose-600" />
                )}
                <span>{feedback.text}</span>
              </div>
            )}

            {/* Submission Successful Confirmation Card with Request No. */}
            {submittedReceipt && (
              <div
                ref={submitSuccessRef}
                className="mt-5 overflow-hidden rounded-2xl border-2 border-emerald-400 bg-gradient-to-br from-emerald-50 via-white to-sky-50 p-5 shadow-md"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <div className="flex h-10 w-10 items-center justify-center rounded-full bg-emerald-600 text-white shadow-sm">
                      <CheckCircle2 className="h-5 w-5" />
                    </div>
                    <div>
                      <p className="text-base font-black text-emerald-900">Submission Successful!</p>
                      <p className="text-xs font-semibold text-slate-600">
                        Aapki launch request Super Admin approval ke liye successfully submit ho gayi hai.
                      </p>
                    </div>
                  </div>
                  <span className="rounded-full border border-amber-300 bg-amber-50 px-3 py-1 text-[11px] font-black text-amber-800">
                    Pending Super Admin Approval
                  </span>
                </div>

                <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-white px-4 py-3">
                  <div>
                    <p className="text-[10px] font-black uppercase tracking-wider text-slate-500">Request Number</p>
                    <p className="font-mono text-lg font-black text-[#0b2545]">{submittedReceipt.referenceCode}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      void navigator.clipboard?.writeText(submittedReceipt.referenceCode);
                      setCopiedReqNo(true);
                      window.setTimeout(() => setCopiedReqNo(false), 2000);
                    }}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-300 bg-slate-50 px-3 py-1.5 text-xs font-bold text-slate-800 hover:bg-slate-100"
                  >
                    {copiedReqNo ? <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
                    {copiedReqNo ? 'Copied!' : 'Copy Request No.'}
                  </button>
                </div>

                <div className="mt-3 grid gap-2 text-xs text-slate-700 sm:grid-cols-2">
                  <div className="rounded-lg border border-slate-200 bg-white/80 px-3 py-2">
                    <span className="text-[10px] font-bold uppercase text-slate-500">Title</span>
                    <p className="font-extrabold text-slate-900">{resolveLaunchTitle(submittedReceipt.data)}</p>
                  </div>
                  <div className="rounded-lg border border-slate-200 bg-white/80 px-3 py-2">
                    <span className="text-[10px] font-bold uppercase text-slate-500">Billing &amp; Email Status</span>
                    <p className="font-extrabold text-slate-900">
                      ₹{calculateLaunchServiceEstimate(submittedReceipt.data?.billing).grandTotalInr.toLocaleString('en-IN')} · Submission details emailed
                    </p>
                  </div>
                </div>

                <p className="mt-3 text-[11px] font-semibold text-emerald-900">
                  Email confirmation aapke registered email par bhej di gayi hai. Super Admin approve karne ke baad bhi aapko approval mail milega aur PDF download access Super Admin dwara control hoga.
                </p>

                <div className="mt-4 flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setEditingId(null);
                      setSubmittedReceipt(null);
                      setForm(createEmptyLaunchForm(form.kind));
                      setUtrInput('');
                      resetAdderInputs();
                      setFeedback(null);
                    }}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-[#0b2545] px-4 py-2 text-xs font-black text-white hover:bg-[#133b6e]"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Create Another New Request
                  </button>
                  <button
                    type="button"
                    onClick={() => setSubmittedReceipt(null)}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-extrabold text-slate-800 hover:bg-slate-50"
                  >
                    Continue Editing This Request
                  </button>
                </div>
              </div>
            )}

            {/* Final Save / Submit Actions */}
            <div className="mt-5 flex flex-wrap items-center justify-end gap-3 border-t border-slate-100 pt-4">
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleSave(false)}
                className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-xs font-extrabold text-slate-800 hover:bg-slate-50 disabled:opacity-60"
              >
                <Save className="h-4 w-4" />
                {saving ? 'Saving…' : 'Save Draft'}
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleSave(true)}
                className="inline-flex cursor-pointer items-center gap-2 rounded-xl px-5 py-2.5 text-xs font-black text-white shadow-sm transition hover:brightness-110 disabled:opacity-60"
                style={{ background: 'linear-gradient(135deg, #0ea5e9 0%, #1d4ed8 100%)' }}
              >
                <Send className="h-4 w-4" />
                {saving ? 'Submitting…' : submittedReceipt ? 'Re-Submit Updated Request' : 'Submit for Super Admin Approval'}
              </button>
            </div>
          </div>
        </div>

        {/* RIGHT COLUMN: Side-by-Side Paid AI Notification PDF Card + Submitted Launches */}
        <div className="space-y-5">
          {/* Card A: Approval-Gated White-Label Project Report / Official Prospectus PDF & Live Website Link */}
          <div className="overflow-hidden rounded-2xl border border-indigo-200 bg-white shadow-sm">
            <div
              className="px-4 py-3.5 text-white"
              style={{ background: 'linear-gradient(135deg, #4338ca 0%, #7c3aed 100%)' }}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-black uppercase tracking-wider">
                  <Sparkles className="h-4 w-4" />
                  Project Report / Prospectus PDF
                </span>
                <span className="rounded-full bg-white/20 px-2.5 py-0.5 text-[11px] font-black">
                  {settings.aiPdfFeeInr > 0 ? `₹${settings.aiPdfFeeInr}` : 'FREE'}
                </span>
              </div>
              <p className="mt-1 text-[11px] text-indigo-100">
                100% Custom-Branded A4 Prospectus (only your organisation name &amp; live form link — zero third-party branding). Activates after Super Admin approval.
              </p>
            </div>

            <div className="space-y-3.5 p-4 text-xs">
              {activeRecord && isApproved ? (
                <div className="rounded-xl border border-emerald-200 bg-emerald-50/80 p-3 text-emerald-950">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-[10px] font-black uppercase tracking-wide text-emerald-700">
                      Live Form Active on Your Website
                    </p>
                    <span className={`rounded-full px-2 py-0.5 text-[10px] font-black text-white ${(applicationCounts[activeRecord.id] || 0) >= (activeRecord.data?.billing?.formQuantity || 1000) ? 'bg-rose-600' : 'bg-emerald-600'}`}>
                      {applicationCounts[activeRecord.id] || 0} / {activeRecord.data?.billing?.formQuantity || 1000} Used
                    </span>
                  </div>
                  {(() => {
                    const used = applicationCounts[activeRecord.id] || 0;
                    const limit = Math.max(1, Number(activeRecord.data?.billing?.formQuantity) || 1000);
                    const locked = used >= limit;
                    return (
                      <div className="mt-2 rounded-lg border border-emerald-200 bg-white/80 p-2.5 text-[11px]">
                        <div className="flex items-center justify-between font-bold">
                          <span className={locked ? 'text-rose-700' : 'text-slate-700'}>
                            {locked ? 'Form Quota Full — LOCKED!' : 'Active Form Quota'}
                          </span>
                          <span>{used} / {limit}</span>
                        </div>
                        <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-slate-200">
                          <div
                            className={`h-full rounded-full ${locked ? 'bg-rose-600' : 'bg-emerald-600'}`}
                            style={{ width: `${Math.min(100, Math.round((used / limit) * 100))}%` }}
                          />
                        </div>
                        {activeRecord.quotaRequest ? (
                          <p className="mt-1.5 font-bold text-amber-800">
                            Permission Pending: +{activeRecord.quotaRequest.requestedExtraForms} extra forms requested from Super Admin.
                          </p>
                        ) : (
                          <div className="mt-2 space-y-1.5">
                            {(() => {
                              const activePerForm = calculateLaunchServiceEstimate(activeRecord.data?.billing).perCandidateInr;
                              return (
                                <p className="text-[10px] font-bold text-slate-600">
                                  Extra Quota Cost: +{extraQuotaInput} forms × ₹{activePerForm} + 18% GST ={' '}
                                  <strong className="text-slate-900">₹{Math.round(extraQuotaInput * activePerForm * 1.18).toLocaleString('en-IN')}</strong>
                                </p>
                              );
                            })()}
                            <div className="flex flex-wrap items-center gap-1.5">
                              <input
                                type="number"
                                min={10}
                                value={extraQuotaInput}
                                onChange={(e) => setExtraQuotaInput(Math.max(10, Number(e.target.value) || 10))}
                                className="w-20 rounded-md border border-slate-300 bg-white px-2 py-1 text-[11px] font-bold text-slate-900"
                                title="Extra Forms"
                              />
                              <input
                                type="text"
                                value={quotaUtrInput}
                                onChange={(e) => setQuotaUtrInput(e.target.value)}
                                placeholder="UTR (optional)"
                                className="min-w-[100px] flex-1 rounded-md border border-slate-300 bg-white px-2 py-1 text-[11px] text-slate-900"
                              />
                              <button
                                type="button"
                                disabled={requestingQuota}
                                onClick={() => void handleRequestQuotaExtension()}
                                className="cursor-pointer rounded-md bg-[#0b2545] px-2.5 py-1 text-[10px] font-black text-white hover:bg-[#163a6b] disabled:opacity-60"
                              >
                                {requestingQuota ? 'Sending…' : 'Request Admin Permission'}
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })()}
                  {websiteUrl && (
                    <>
                      <a
                        href={buildLiveFormUrl(websiteUrl, activeRecord.referenceCode)}
                        target="_blank"
                        rel="noreferrer"
                        className="mt-1 inline-flex items-center gap-1 break-all font-bold text-blue-700 hover:underline"
                      >
                        {buildLiveFormUrl(websiteUrl, activeRecord.referenceCode)}
                        <ExternalLink className="h-3 w-3 shrink-0" />
                      </a>
                      <div className="mt-2 flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            const liveUrl = buildLiveFormUrl(websiteUrl, activeRecord.referenceCode);
                            void navigator.clipboard?.writeText(liveUrl);
                            setCopiedLink(true);
                            window.setTimeout(() => setCopiedLink(false), 2000);
                          }}
                          className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-emerald-300 bg-white px-2.5 py-1 text-[11px] font-extrabold text-emerald-800 hover:bg-emerald-100"
                        >
                          {copiedLink ? 'Copied!' : 'Copy Live Link'}
                        </button>
                        <a
                          href={buildLiveFormUrl(websiteUrl, activeRecord.referenceCode)}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1 text-[11px] font-extrabold text-white hover:bg-emerald-700"
                        >
                          Open Live Form
                          <ExternalLink className="h-3 w-3" />
                        </a>
                        <button
                          type="button"
                          onClick={() => void openUploadCheckModal(activeRecord)}
                          className="inline-flex cursor-pointer items-center gap-1 rounded-lg bg-indigo-600 px-2.5 py-1 text-[11px] font-extrabold text-white hover:bg-indigo-700"
                        >
                          <ShieldCheck className="h-3.5 w-3.5" />
                          Upload Check ({applicationCounts[activeRecord.id] || 0})
                        </button>
                      </div>
                    </>
                  )}
                </div>
              ) : (
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                  <p className="text-[10px] font-extrabold uppercase tracking-wide text-slate-500">
                    Your Official Website (Auto-Activates on Approval)
                  </p>
                  {websiteUrl ? (
                    <a
                      href={websiteUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="mt-1 inline-flex items-center gap-1 break-all font-bold text-blue-700 hover:underline"
                    >
                      {websiteUrl}
                      <ExternalLink className="h-3 w-3 shrink-0" />
                    </a>
                  ) : (
                    <p className="mt-1 font-semibold text-slate-600">Loading organisation website URL…</p>
                  )}
                </div>
              )}

              {!activeRecord ? (
                <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50/70 p-3.5 text-center text-slate-600">
                  <FileText className="mx-auto h-6 w-6 text-slate-400" />
                  <p className="mt-1.5 font-bold text-slate-800">Complete &amp; Submit Form First</p>
                  <p className="mt-0.5 text-[11px]">
                    Select all form fields &amp; test columns on the left, then click <strong>Submit for Super Admin Approval</strong>.
                  </p>
                </div>
              ) : !isApproved ? (
                <div className="rounded-xl border border-amber-200 bg-amber-50/80 p-3.5 text-amber-950">
                  <p className="flex items-center gap-1.5 font-black">
                    <Lock className="h-4 w-4 text-amber-600" />
                    Locked Until Super Admin Approval
                  </p>
                  <p className="mt-1 text-[11px] leading-relaxed">
                    Super Admin approval ke baad <strong>Download Project Report / Prospectus PDF</strong> active hoga, aur yeh online form automatically aapki website par direct link ke saath live ho jayega.
                  </p>
                </div>
              ) : isPdfDownloadAllowed ? (
                <div className="space-y-3">
                  <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2.5 text-emerald-800">
                    <FileCheck2 className="h-4 w-4 shrink-0" />
                    <div>
                      <p className="font-extrabold">PDF Download Access Granted by Super Admin ✓</p>
                      <p className="text-[10px] font-semibold">Request No: {activeRecord.referenceCode}</p>
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={downloadingPdf}
                    onClick={() => void handleDownloadPdf()}
                    className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-xs font-black text-white shadow-sm transition hover:brightness-110 disabled:opacity-60"
                    style={{ background: 'linear-gradient(135deg, #16a34a 0%, #059669 100%)' }}
                  >
                    <Download className="h-4 w-4" />
                    {downloadingPdf ? 'Generating A4 Prospectus PDF…' : 'Download Project Report / Prospectus PDF'}
                  </button>
                </div>
              ) : (
                <div className="rounded-xl border border-rose-200 bg-rose-50/80 p-3.5 text-rose-950">
                  <p className="flex items-center gap-1.5 font-black">
                    <Lock className="h-4 w-4 text-rose-600" />
                    PDF Download Locked by Super Admin
                  </p>
                  <p className="mt-1 text-[11px] leading-relaxed">
                    Yeh launch approved aur live hai, lekin <strong>PDF Download Access</strong> abhi Super Admin ne lock rakha hai. Super Admin access enable karte hi download button yahan active ho jayega.
                  </p>
                </div>
              )}
            </div>
          </div>

          {/* Card B: Saved & Submitted Launches List */}
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
              <h3 className="flex items-center gap-1.5 text-sm font-black text-[#0b2545]">
                <ClipboardList className="h-4 w-4 text-blue-700" />
                Your Launches ({items.length})
              </h3>
              <div className="flex gap-1">
                {(['all', 'scholarship', 'job'] as const).map((f) => (
                  <button
                    key={f}
                    type="button"
                    onClick={() => setListFilter(f)}
                    className={`cursor-pointer rounded-lg px-2 py-1 text-[10px] font-extrabold capitalize ${
                      listFilter === f
                        ? 'bg-[#0b2545] text-white'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                    }`}
                  >
                    {f}
                  </button>
                ))}
              </div>
            </div>

            {loading ? (
              <p className="py-6 text-center text-xs text-slate-500">Loading launches…</p>
            ) : filteredItems.length === 0 ? (
              <p className="py-6 text-center text-xs text-slate-500">
                No launches created yet. Use the form or load a sample to begin.
              </p>
            ) : (
              <div className="mt-3 space-y-2.5">
                {filteredItems.map((record) => {
                  const isSelected = record.id === editingId;
                  const meta = STATUS_META[record.status];
                  return (
                    <div
                      key={record.id}
                      className={`rounded-xl border p-3 transition ${
                        isSelected
                          ? 'border-blue-500 bg-blue-50/40 ring-1 ring-blue-200'
                          : 'border-slate-200 bg-white hover:border-slate-300'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] font-bold text-slate-700">
                              {record.referenceCode}
                            </span>
                            <span
                              className={`rounded-full px-2 py-0.5 text-[10px] font-extrabold ${
                                record.kind === 'scholarship'
                                  ? 'bg-violet-50 text-violet-700'
                                  : 'bg-sky-50 text-sky-700'
                              }`}
                            >
                              {record.kind === 'scholarship' ? 'Scholarship' : 'Job'}
                            </span>
                          </div>
                          <p className="mt-1 truncate text-xs font-extrabold text-slate-900">
                            {resolveLaunchTitle(record.data)}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => openRecordForEdit(record)}
                          className="shrink-0 cursor-pointer rounded-lg bg-slate-100 px-2.5 py-1 text-[11px] font-extrabold text-slate-800 hover:bg-blue-600 hover:text-white"
                        >
                          {isSelected ? 'Editing' : 'Open'}
                        </button>
                      </div>

                      <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                        <span className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-extrabold ${meta.badgeCls}`}>
                          <Clock className="h-3 w-3" />
                          {meta.label}
                        </span>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => void openUploadCheckModal(record)}
                            className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-indigo-200 bg-indigo-50 px-2 py-0.5 text-[10px] font-extrabold text-indigo-700 hover:bg-indigo-100"
                          >
                            <ShieldCheck className="h-3 w-3" />
                            Upload Check ({applicationCounts[record.id] || 0})
                          </button>
                          <span className={`text-[10px] font-bold ${record.allowPdfDownload ? 'text-emerald-700' : 'text-slate-500'}`}>
                            {record.allowPdfDownload ? 'PDF Download: Allowed' : 'PDF Download: Locked'}
                          </span>
                        </div>
                      </div>

                      {record.adminRemarks && (
                        <p className="mt-2 rounded-lg bg-amber-50 px-2.5 py-1.5 text-[10px] font-semibold text-amber-900">
                          Admin: {record.adminRemarks}
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Upload Check / Cross-Check Modal */}
      {uploadCheckItem && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-3 sm:p-6"
          role="dialog"
          aria-modal="true"
          aria-label="Upload Check and Cross-Check Documents"
        >
          <div className="flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
            <div
              className="flex items-center justify-between gap-3 px-5 py-4 text-white"
              style={{ background: 'linear-gradient(125deg, #0b2545 0%, #1d4ed8 100%)' }}
            >
              <div className="min-w-0">
                <span className="inline-flex items-center gap-1.5 text-[10px] font-black uppercase tracking-wider text-blue-200">
                  <ShieldCheck className="h-3.5 w-3.5" />
                  Upload Check / Document Cross-Check
                </span>
                <h3 className="truncate text-sm font-black sm:text-base">
                  {resolveLaunchTitle(uploadCheckItem.data)} ({uploadCheckItem.referenceCode})
                </h3>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => void openUploadCheckModal(uploadCheckItem)}
                  className="inline-flex cursor-pointer items-center gap-1 rounded-lg bg-white/15 px-2.5 py-1.5 text-xs font-bold text-white hover:bg-white/25"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${uploadCheckLoading ? 'animate-spin' : ''}`} />
                  Refresh
                </button>
                <button
                  type="button"
                  onClick={() => setUploadCheckItem(null)}
                  className="cursor-pointer rounded-lg bg-white/15 p-1.5 text-white hover:bg-white/25"
                  aria-label="Close Upload Check"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            {/* Summary Bar */}
            <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 bg-slate-50 px-5 py-2.5 text-[11px] font-bold">
              <span className="rounded-full bg-slate-200 px-2.5 py-0.5 text-slate-800">
                Total Applications: {uploadCheckApps.length}
              </span>
              <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-emerald-800">
                Verified: {uploadCheckApps.filter((a) => a.documentCheckStatus === 'verified').length}
              </span>
              <span className="rounded-full bg-rose-100 px-2.5 py-0.5 text-rose-800">
                Re-upload Required: {uploadCheckApps.filter((a) => a.documentCheckStatus === 'reupload_required').length}
              </span>
              <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-amber-800">
                Pending: {uploadCheckApps.filter((a) => !a.documentCheckStatus || a.documentCheckStatus === 'pending').length}
              </span>
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-4">
              {uploadCheckError && (
                <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-semibold text-rose-800">
                  <AlertCircle className="h-4 w-4 shrink-0" />
                  {uploadCheckError}
                </div>
              )}

              {uploadCheckLoading ? (
                <p className="py-10 text-center text-xs font-semibold text-slate-500">
                  Loading submitted applications &amp; documents…
                </p>
              ) : uploadCheckApps.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-slate-300 bg-slate-50 p-8 text-center">
                  <FileCheck2 className="mx-auto h-8 w-8 text-slate-400" />
                  <p className="mt-2 text-xs font-black text-slate-700">Abhi koi application submit nahi hui hai</p>
                  <p className="mt-1 text-[11px] text-slate-500">
                    Jaise hi candidates form aur documents upload karenge, aap yahan se har document preview aur cross-check (Verify / Re-upload) kar sakenge.
                  </p>
                </div>
              ) : (
                uploadCheckApps.map((app) => {
                  const statusKey: DocumentCheckStatus = app.documentCheckStatus || 'pending';
                  const statusBadge = DOC_CHECK_BADGE[statusKey] || DOC_CHECK_BADGE.pending;
                  const fileFields = (uploadCheckItem.data.applicantFields || []).filter(
                    (f) => f.enabled && f.type === 'file',
                  );
                  const isSavingThis = uploadCheckSavingId === app.id;

                  return (
                    <div key={app.id} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs space-y-3">
                      <div className="flex flex-wrap items-start justify-between gap-2 border-b border-slate-100 pb-2.5">
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-mono text-[11px] font-black text-blue-700">{app.applicationCode || app.id}</span>
                            {app.otrRegistrationNumber && (
                              <span className="rounded-md bg-indigo-50 px-2 py-0.5 font-mono text-[10px] font-bold text-indigo-800">
                                OTR: {app.otrRegistrationNumber}
                              </span>
                            )}
                            <span className={`rounded-full border px-2 py-0.5 text-[10px] font-extrabold ${statusBadge.cls}`}>
                              {statusBadge.label}
                            </span>
                            {app.answers?.sub_exam_category && (
                              <span className="rounded-full border border-violet-200 bg-violet-50 px-2 py-0.5 text-[10px] font-bold text-violet-800">
                                Category: {app.answers.sub_exam_category}
                              </span>
                            )}
                            {app.answers?.preferred_exam_city && (
                              <span className="rounded-full border border-sky-200 bg-sky-50 px-2 py-0.5 text-[10px] font-bold text-sky-800">
                                City: {app.answers.preferred_exam_city}
                              </span>
                            )}
                          </div>
                          <p className="mt-1 text-xs font-black text-slate-900">
                            {app.applicantName || 'Candidate'}{' '}
                            <span className="font-semibold text-slate-500">
                              {app.mobile ? `· ${app.mobile}` : ''} {app.email ? `· ${app.email}` : ''}
                            </span>
                          </p>
                        </div>
                        <span className="text-[10px] font-semibold text-slate-500">
                          {app.submittedAt ? new Date(app.submittedAt).toLocaleString('en-IN') : ''}
                        </span>
                      </div>

                      {/* Uploaded Documents Grid */}
                      <div>
                        <p className="text-[11px] font-black uppercase tracking-wide text-slate-500">
                          Uploaded Documents ({fileFields.length} Configured)
                        </p>
                        {fileFields.length === 0 ? (
                          <p className="mt-1 text-[11px] text-slate-500">No document upload fields configured for this form.</p>
                        ) : (
                          <div className="mt-2 grid gap-2 sm:grid-cols-2">
                            {fileFields.map((field) => {
                              const rawVal = app.answers?.[field.id] || '';
                              const fileName = app.answers?.[`${field.id}__name`] || field.label;
                              const isDataUrl = rawVal.startsWith('data:');
                              return (
                                <div
                                  key={field.id}
                                  className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2 text-xs"
                                >
                                  <div className="min-w-0">
                                    <p className="truncate font-bold text-slate-800">
                                      {field.label} {field.required ? <span className="text-rose-600">*</span> : null}
                                    </p>
                                    <p className="truncate text-[10px] text-slate-500">
                                      {rawVal ? (isDataUrl ? fileName : rawVal) : 'Not Uploaded'}
                                    </p>
                                  </div>
                                  {isDataUrl ? (
                                    <div className="flex shrink-0 items-center gap-1.5">
                                      <button
                                        type="button"
                                        onClick={() => setPreviewDoc({ label: field.label, name: fileName, dataUrl: rawVal })}
                                        className="inline-flex cursor-pointer items-center gap-1 rounded-lg bg-blue-600 px-2 py-1 text-[10px] font-extrabold text-white hover:bg-blue-700"
                                      >
                                        <Eye className="h-3 w-3" />
                                        Check
                                      </button>
                                      <a
                                        href={rawVal}
                                        download={fileName}
                                        className="inline-flex items-center rounded-lg border border-slate-300 bg-white p-1 text-slate-700 hover:bg-slate-100"
                                        title="Download"
                                      >
                                        <Download className="h-3 w-3" />
                                      </a>
                                    </div>
                                  ) : (
                                    <span className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold ${rawVal ? 'bg-blue-50 text-blue-700' : 'bg-rose-50 text-rose-700'}`}>
                                      {rawVal ? 'Text Ref' : 'Missing'}
                                    </span>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>

                      {/* Cross-Check Remarks & Action Buttons */}
                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        <input
                          type="text"
                          value={uploadCheckRemarks[app.id] ?? ''}
                          onChange={(e) =>
                            setUploadCheckRemarks((prev) => ({ ...prev, [app.id]: e.target.value }))
                          }
                          placeholder="Cross-check remarks (e.g. All documents OK / Photo blurry)"
                          className="min-w-[220px] flex-1 rounded-lg border border-slate-300 px-3 py-1.5 text-xs text-slate-900"
                        />
                        <button
                          type="button"
                          disabled={isSavingThis}
                          onClick={() => void handleSaveUploadCheck(app.id, 'verified')}
                          className="inline-flex cursor-pointer items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-[11px] font-black text-white hover:bg-emerald-700 disabled:opacity-60"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          Verify (OK)
                        </button>
                        <button
                          type="button"
                          disabled={isSavingThis}
                          onClick={() => void handleSaveUploadCheck(app.id, 'reupload_required')}
                          className="inline-flex cursor-pointer items-center gap-1 rounded-lg bg-rose-600 px-3 py-1.5 text-[11px] font-black text-white hover:bg-rose-700 disabled:opacity-60"
                        >
                          <AlertCircle className="h-3.5 w-3.5" />
                          Re-upload Required
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}

      {/* Document Preview Lightbox */}
      {previewDoc && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/75 p-4"
          role="dialog"
          aria-modal="true"
          aria-label={previewDoc.label}
        >
          <div className="flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
            <div className="flex items-center justify-between gap-2 border-b border-slate-200 px-4 py-3">
              <div className="min-w-0">
                <p className="truncate text-xs font-black text-slate-900">{previewDoc.label}</p>
                <p className="truncate text-[11px] text-slate-500">{previewDoc.name}</p>
              </div>
              <div className="flex items-center gap-2">
                <a
                  href={previewDoc.dataUrl}
                  download={previewDoc.name}
                  className="inline-flex items-center gap-1 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-extrabold text-white hover:bg-blue-700"
                >
                  <Download className="h-3.5 w-3.5" />
                  Download
                </a>
                <button
                  type="button"
                  onClick={() => setPreviewDoc(null)}
                  className="cursor-pointer rounded-lg bg-slate-100 p-1.5 text-slate-700 hover:bg-slate-200"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>
            <div className="flex-1 overflow-auto bg-slate-100 p-4 flex items-center justify-center">
              {previewDoc.dataUrl.startsWith('data:image/') ? (
                <img
                  src={previewDoc.dataUrl}
                  alt={previewDoc.label}
                  className="max-h-[72vh] max-w-full rounded-lg object-contain shadow-sm"
                />
              ) : (
                <iframe
                  src={previewDoc.dataUrl}
                  title={previewDoc.label}
                  className="h-[72vh] w-full rounded-lg border border-slate-200 bg-white"
                />
              )}
            </div>
          </div>
        </div>
      )}
    </section>
  );
};
