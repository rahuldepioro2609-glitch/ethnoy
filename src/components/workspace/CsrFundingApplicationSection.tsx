import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Building2,
  CheckCircle2,
  ClipboardCheck,
  Download,
  FileCheck2,
  FileText,
  Landmark,
  Plus,
  RefreshCw,
  Save,
  Send,
  ShieldCheck,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import { apiRequest } from '../../api';
import {
  CSR_FOCUS_SECTORS,
  CSR_STATUS_META,
  CSR_STEPS,
  CSR_SUGGESTED_COMPANIES,
  computeCsrBudgetSummary,
  computeStepProgressPercent,
  createDefaultCsrFormData,
  generateAiCsrProjectReport,
  maskAccountNumber,
  type CsrFundingApplicationRecord,
  type CsrFundingFormData,
} from '../../utils/csrFunding';

interface CsrFundingApplicationSectionProps {
  instituteName?: string;
}

const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;
const inputCls =
  'mt-1 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-brand-700 focus:outline-none focus:ring-2 focus:ring-brand-700/15';
const labelCls = 'block text-xs font-bold text-slate-700';

export const CsrFundingApplicationSection: React.FC<CsrFundingApplicationSectionProps> = ({
  instituteName = '',
}) => {
  const [activeTab, setActiveTab] = useState<'form' | 'track'>('form');
  const [step, setStep] = useState<number>(1);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<CsrFundingFormData>(() => createDefaultCsrFormData(instituteName));
  const [applications, setApplications] = useState<CsrFundingApplicationRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [pdfBusyId, setPdfBusyId] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null);

  const loadApplications = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiRequest<{ applications: CsrFundingApplicationRecord[] }>(
        '/api/center/csr-funding/applications',
      );
      setApplications(res.applications ?? []);
    } catch (e) {
      setNotice({ ok: false, text: e instanceof Error ? e.message : 'Unable to load CSR applications.' });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadApplications();
  }, [loadApplications]);

  useEffect(() => {
    if (instituteName && !editingId && !form.organisationName) {
      setForm((prev) => ({
        ...prev,
        organisationName: instituteName,
        bankAccountHolder: prev.bankAccountHolder || instituteName,
      }));
    }
  }, [instituteName, editingId, form.organisationName]);

  const budgetSummary = useMemo(
    () => computeCsrBudgetSummary(form.budgetItems, form.ownContributionInr),
    [form.budgetItems, form.ownContributionInr],
  );
  const progressPct = computeStepProgressPercent(step);
  const attachedDocsCount = useMemo(
    () => form.documents.filter((d) => d.attached).length,
    [form.documents],
  );

  const updateField = <K extends keyof CsrFundingFormData>(key: K, value: CsrFundingFormData[K]) => {
    setForm((prev) => ({ ...prev, [key]: value }));
  };

  const persistApplication = async (opts: { submit: boolean; nextStep?: number }) => {
    setSaving(true);
    setNotice(null);
    try {
      const targetStep = opts.nextStep ?? step;
      const res = await apiRequest<{
        application: CsrFundingApplicationRecord;
        applications: CsrFundingApplicationRecord[];
      }>('/api/center/csr-funding/applications', {
        method: 'POST',
        body: JSON.stringify({
          id: editingId ?? undefined,
          submit: opts.submit,
          currentStep: targetStep,
          data: form,
        }),
      });
      setEditingId(res.application.id);
      setApplications(res.applications ?? []);
      if (opts.submit) {
        setNotice({
          ok: true,
          text: `CSR Funding Application ${res.application.referenceCode} submitted! You can download the CSR File PDF or track its status below.`,
        });
        setActiveTab('track');
      } else {
        if (opts.nextStep) setStep(opts.nextStep);
        setNotice({
          ok: true,
          text: `Draft saved (${res.application.referenceCode}).`,
        });
      }
      return res.application;
    } catch (e) {
      setNotice({ ok: false, text: e instanceof Error ? e.message : 'Unable to save CSR application.' });
      return null;
    } finally {
      setSaving(false);
    }
  };

  const handleSaveAndNext = async () => {
    const nextStep = Math.min(9, step + 1);
    await persistApplication({ submit: false, nextStep });
  };

  const handleDownloadPdf = async (targetAppId?: string) => {
    let appId = targetAppId ?? editingId;
    if (!appId) {
      const saved = await persistApplication({ submit: false });
      if (!saved) return;
      appId = saved.id;
    }
    setPdfBusyId(appId);
    setNotice(null);
    try {
      const res = await apiRequest<{ fileName: string; mimeType: string; base64: string }>(
        `/api/center/csr-funding/applications/${encodeURIComponent(appId)}/pdf`,
        { method: 'POST' },
      );
      const binary = atob(res.base64);
      const bytes = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
      const blob = new Blob([bytes], { type: res.mimeType || 'application/pdf' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = res.fileName;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
      setNotice({ ok: true, text: `Downloaded ${res.fileName}.` });
    } catch (e) {
      setNotice({ ok: false, text: e instanceof Error ? e.message : 'Failed to generate CSR PDF.' });
    } finally {
      setPdfBusyId(null);
    }
  };

  const handleStartNew = () => {
    setEditingId(null);
    setForm(createDefaultCsrFormData(instituteName));
    setStep(1);
    setNotice(null);
    setActiveTab('form');
  };

  const handleResumeEdit = (app: CsrFundingApplicationRecord) => {
    setEditingId(app.id);
    setForm(app.data);
    setStep(app.currentStep || 1);
    setNotice(null);
    setActiveTab('form');
  };

  const handleAddBudgetRow = () => {
    updateField('budgetItems', [
      ...form.budgetItems,
      {
        id: `b-${Date.now()}`,
        category: 'Program Expense',
        description: '',
        quantity: 1,
        unitCostInr: 0,
      },
    ]);
  };

  const handleAddPrevProject = () => {
    updateField('previousProjects', [
      ...form.previousProjects,
      {
        id: `p-${Date.now()}`,
        projectTitle: '',
        fundingAgency: '',
        year: String(new Date().getFullYear() - 1),
        amountInr: 0,
        impactSummary: '',
      },
    ]);
  };

  const handleDocFileChange = (docKey: string, file: File | null) => {
    if (!file) return;
    if (file.size === 0 || file.size > MAX_UPLOAD_BYTES) {
      setNotice({ ok: false, text: `File "${file.name}" must be under 5 MB.` });
      return;
    }
    const nextDocs = form.documents.map((doc) =>
      doc.key === docKey
        ? {
            ...doc,
            attached: true,
            fileName: file.name,
            fileSizeBytes: file.size,
            uploadedAt: new Date().toISOString(),
          }
        : doc,
    );
    updateField('documents', nextDocs);
    setNotice({ ok: true, text: `Attached "${file.name}" to checklist.` });
  };

  const handleGenerateAiReport = () => {
    const generated = generateAiCsrProjectReport(form);
    updateField('aiProjectReport', generated);
    setNotice({ ok: true, text: 'AI CSR Project Report generated from your application details.' });
  };

  return (
    <section className="space-y-5" aria-labelledby="csr-portal-heading">
      {/* Clean Top Banner */}
      <div className="rounded-2xl border border-slate-200 bg-gradient-to-r from-eltnoy-navy-900 via-eltnoy-navy-800 to-brand-800 p-5 text-white shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-[11px] font-extrabold uppercase tracking-wider text-emerald-200">
              <Building2 className="h-3.5 w-3.5" />
              <span>ELTNOY · CSR FUNDING PORTAL</span>
            </div>
            <h2 id="csr-portal-heading" className="mt-2 text-xl font-black tracking-tight text-white">
              ELTNOY – CSR Funding Application Form
            </h2>
            <p className="mt-1 text-xs text-blue-100 sm:text-sm">
              Corporate Social Responsibility • NGO Support — Common 9-Step Application Form with Auto Budget, AI Report &amp; PDF Export.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setActiveTab('form')}
              className={`inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-extrabold transition ${
                activeTab === 'form'
                  ? 'bg-white text-eltnoy-navy-900 shadow-sm'
                  : 'bg-white/10 text-white hover:bg-white/20'
              }`}
            >
              <FileText className="h-3.5 w-3.5" />
              <span>{editingId ? 'Continue Application' : 'New Application'}</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('track')}
              className={`inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-extrabold transition ${
                activeTab === 'track'
                  ? 'bg-white text-eltnoy-navy-900 shadow-sm'
                  : 'bg-white/10 text-white hover:bg-white/20'
              }`}
            >
              <ClipboardCheck className="h-3.5 w-3.5" />
              <span>Track Status ({applications.length})</span>
            </button>
          </div>
        </div>
      </div>

      {notice && (
        <div
          role={notice.ok ? 'status' : 'alert'}
          className={`flex items-center justify-between gap-2 rounded-xl border px-4 py-3 text-sm font-semibold ${
            notice.ok
              ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
              : 'border-rose-200 bg-rose-50 text-rose-900'
          }`}
        >
          <span>{notice.text}</span>
          <button
            type="button"
            onClick={() => setNotice(null)}
            className="text-xs font-bold opacity-70 hover:opacity-100"
          >
            Dismiss
          </button>
        </div>
      )}

      {activeTab === 'track' ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-extrabold text-eltnoy-navy-800">Track CSR Funding Applications</h3>
              <p className="text-xs text-slate-600">View drafts, submitted CSR proposals, admin review status, and download ready CSR File PDFs.</p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => void loadApplications()}
                disabled={loading}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-slate-300 px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
                <span>Refresh</span>
              </button>
              <button
                type="button"
                onClick={handleStartNew}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-brand-700 px-3.5 py-2 text-xs font-extrabold text-white hover:bg-brand-600"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>New CSR Application</span>
              </button>
            </div>
          </div>

          {loading ? (
            <p className="rounded-xl border border-slate-200 p-6 text-center text-sm text-slate-600">
              Loading your CSR Funding applications…
            </p>
          ) : applications.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-300 p-8 text-center">
              <p className="text-sm font-bold text-slate-800">No CSR Funding applications yet</p>
              <p className="mt-1 text-xs text-slate-500">Start a 9-step Common CSR Application to generate your CSR File PDF and submit to CSR partner companies.</p>
              <button
                type="button"
                onClick={handleStartNew}
                className="mt-4 inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-brand-700 px-4 py-2 text-xs font-extrabold text-white hover:bg-brand-600"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Start New Application</span>
              </button>
            </div>
          ) : (
            <div className="grid gap-3 md:grid-cols-2">
              {applications.map((app) => {
                const meta = CSR_STATUS_META[app.status] ?? CSR_STATUS_META.draft;
                return (
                  <div key={app.id} className="rounded-xl border border-slate-200 bg-slate-50/50 p-4 space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <span className="font-mono text-xs font-extrabold text-brand-700">{app.referenceCode}</span>
                        <h4 className="mt-0.5 text-sm font-extrabold text-slate-900">
                          {app.data.projectTitle || 'Untitled CSR Project'}
                        </h4>
                        <p className="text-xs text-slate-600">{app.data.focusSector}</p>
                      </div>
                      <span className={`rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${meta.badgeClass}`}>
                        {meta.label}
                      </span>
                    </div>
                    <div className="grid grid-cols-2 gap-2 rounded-lg bg-white p-2.5 text-xs border border-slate-100">
                      <div>
                        <span className="text-slate-500">Total Budget</span>
                        <p className="font-extrabold text-slate-900">₹{app.totalBudgetInr.toLocaleString('en-IN')}</p>
                      </div>
                      <div>
                        <span className="text-slate-500">CSR Requested</span>
                        <p className="font-extrabold text-emerald-700">₹{app.csrRequestedInr.toLocaleString('en-IN')}</p>
                      </div>
                    </div>
                    {app.adminNote && (
                      <p className="rounded-lg bg-amber-50 border border-amber-200 px-3 py-2 text-xs text-amber-900">
                        <strong>ELTNOY Review Note:</strong> {app.adminNote}
                      </p>
                    )}
                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => handleResumeEdit(app)}
                        className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-50"
                      >
                        <span>Edit / View</span>
                      </button>
                      <button
                        type="button"
                        disabled={pdfBusyId === app.id}
                        onClick={() => void handleDownloadPdf(app.id)}
                        className="inline-flex cursor-pointer items-center gap-1 rounded-lg bg-eltnoy-navy-800 px-3 py-1.5 text-xs font-bold text-white hover:bg-eltnoy-navy-700 disabled:opacity-50"
                      >
                        <Download className="h-3.5 w-3.5" />
                        <span>{pdfBusyId === app.id ? 'Generating…' : 'Download CSR PDF'}</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      ) : (
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-5">
          {/* Progress Header */}
          <div className="space-y-3 border-b border-slate-200 pb-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-base font-extrabold text-eltnoy-navy-800">New CSR Funding Application</h3>
                <p className="text-xs text-slate-500">Common Application Form for NGOs</p>
              </div>
              <div className="flex items-center gap-3">
                <span className="rounded-full bg-brand-50 px-3 py-1 text-xs font-extrabold text-brand-800">
                  Step {step} of 9 · {progressPct}%
                </span>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => void persistApplication({ submit: false })}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                >
                  <Save className="h-3.5 w-3.5" />
                  <span>{saving ? 'Saving…' : 'Save Draft'}</span>
                </button>
              </div>
            </div>

            <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
              <div
                className="h-full rounded-full bg-gradient-to-r from-brand-700 to-emerald-600 transition-all duration-300"
                style={{ width: `${progressPct}%` }}
              />
            </div>

            {/* Clean Stepper Pills */}
            <div className="flex flex-wrap gap-1.5">
              {CSR_STEPS.map((item) => {
                const isCurrent = item.step === step;
                const isDone = item.step < step;
                return (
                  <button
                    key={item.step}
                    type="button"
                    onClick={() => setStep(item.step)}
                    className={`cursor-pointer rounded-lg border px-2.5 py-1.5 text-[11px] font-bold transition ${
                      isCurrent
                        ? 'border-brand-700 bg-brand-700 text-white shadow-sm'
                        : isDone
                          ? 'border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                          : 'border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    {item.step}. {item.short}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Step Body */}
          <div className="space-y-4">
            <h4 className="text-base font-extrabold text-slate-900">
              {step}. {CSR_STEPS[step - 1].label}
            </h4>

            {/* STEP 1: Organisation Details */}
            {step === 1 && (
              <div className="grid gap-4 sm:grid-cols-2">
                <label className={labelCls}>
                  Organisation / NGO Name *
                  <input className={inputCls} value={form.organisationName} onChange={(e) => updateField('organisationName', e.target.value)} placeholder="e.g. Grow India Foundation" />
                </label>
                <label className={labelCls}>
                  Registration Type
                  <select className={inputCls} value={form.registrationType} onChange={(e) => updateField('registrationType', e.target.value as CsrFundingFormData['registrationType'])}>
                    <option value="Trust">Trust</option>
                    <option value="Society">Society</option>
                    <option value="Section 8 Company">Section 8 Company</option>
                    <option value="Other">Other</option>
                  </select>
                </label>
                <label className={labelCls}>
                  Registration Number *
                  <input className={inputCls} value={form.registrationNumber} onChange={(e) => updateField('registrationNumber', e.target.value)} placeholder="Registration / Trust Deed No." />
                </label>
                <label className={labelCls}>
                  Date of Registration
                  <input type="date" className={inputCls} value={form.registrationDate} onChange={(e) => updateField('registrationDate', e.target.value)} />
                </label>
                <label className={labelCls}>
                  Organisation PAN Number
                  <input className={inputCls} value={form.panNumber} onChange={(e) => updateField('panNumber', e.target.value.toUpperCase())} placeholder="AAAAA0000A" maxLength={10} />
                </label>
                <label className={labelCls}>
                  MCA Form CSR-1 Number
                  <input className={inputCls} value={form.csr1Number} onChange={(e) => updateField('csr1Number', e.target.value.toUpperCase())} placeholder="CSR000XXXXX" />
                </label>
                <label className={labelCls}>
                  NITI Aayog Darpan ID
                  <input className={inputCls} value={form.darpanId} onChange={(e) => updateField('darpanId', e.target.value.toUpperCase())} placeholder="MP/2020/XXXXXXX" />
                </label>
                <label className={labelCls}>
                  Website URL
                  <input className={inputCls} value={form.website} onChange={(e) => updateField('website', e.target.value)} placeholder="https://yourngo.org" />
                </label>
                <label className={labelCls}>
                  State
                  <input className={inputCls} value={form.state} onChange={(e) => updateField('state', e.target.value)} placeholder="Madhya Pradesh" />
                </label>
                <label className={labelCls}>
                  City / District
                  <input className={inputCls} value={form.city} onChange={(e) => updateField('city', e.target.value)} placeholder="Indore" />
                </label>
                <label className={`${labelCls} sm:col-span-2`}>
                  Registered Office Address
                  <textarea rows={2} className={inputCls} value={form.address} onChange={(e) => updateField('address', e.target.value)} placeholder="Full registered address with PIN code" />
                </label>
                <div className="sm:col-span-2 flex flex-wrap gap-4 rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs font-bold text-slate-700">
                  <label className="inline-flex items-center gap-2 cursor-pointer">
                    <input type="checkbox" checked={form.has12A} onChange={(e) => updateField('has12A', e.target.checked)} className="h-4 w-4 rounded border-slate-300" />
                    <span>12A Certified</span>
                  </label>
                  <label className="inline-flex items-center gap-2 cursor-pointer">
                    <input type="checkbox" checked={form.has80G} onChange={(e) => updateField('has80G', e.target.checked)} className="h-4 w-4 rounded border-slate-300" />
                    <span>80G Tax Exemption</span>
                  </label>
                  <label className="inline-flex items-center gap-2 cursor-pointer">
                    <input type="checkbox" checked={form.hasFcra} onChange={(e) => updateField('hasFcra', e.target.checked)} className="h-4 w-4 rounded border-slate-300" />
                    <span>FCRA Registered</span>
                  </label>
                </div>
              </div>
            )}

            {/* STEP 2: Management Details (Exact fields requested) */}
            {step === 2 && (
              <div className="grid gap-4 sm:grid-cols-2">
                <label className={labelCls}>
                  Chairman / President Name
                  <input className={inputCls} value={form.chairmanName} onChange={(e) => updateField('chairmanName', e.target.value)} placeholder="Full name" />
                </label>
                <label className={labelCls}>
                  Director / Secretary Name
                  <input className={inputCls} value={form.directorName} onChange={(e) => updateField('directorName', e.target.value)} placeholder="Full name" />
                </label>
                <label className={labelCls}>
                  Treasurer Name
                  <input className={inputCls} value={form.treasurerName} onChange={(e) => updateField('treasurerName', e.target.value)} placeholder="Full name" />
                </label>
                <label className={labelCls}>
                  Authorised Representative *
                  <input className={inputCls} value={form.authorisedRepresentative} onChange={(e) => updateField('authorisedRepresentative', e.target.value)} placeholder="Person handling CSR coordination" />
                </label>
                <label className={labelCls}>
                  Designation
                  <input className={inputCls} value={form.designation} onChange={(e) => updateField('designation', e.target.value)} placeholder="e.g. Secretary / Program Director" />
                </label>
                <label className={labelCls}>
                  Contact Number *
                  <input className={inputCls} value={form.contactNumber} onChange={(e) => updateField('contactNumber', e.target.value)} placeholder="+91 98XXXXXXXX" />
                </label>
                <label className={labelCls}>
                  Email Address
                  <input type="email" className={inputCls} value={form.emailAddress} onChange={(e) => updateField('emailAddress', e.target.value)} placeholder="csr@yourngo.org" />
                </label>
                <label className={labelCls}>
                  Total Employees
                  <input type="number" min={0} className={inputCls} value={form.totalEmployees} onChange={(e) => updateField('totalEmployees', Number(e.target.value) || 0)} />
                </label>
                <label className={labelCls}>
                  Total Volunteers
                  <input type="number" min={0} className={inputCls} value={form.totalVolunteers} onChange={(e) => updateField('totalVolunteers', Number(e.target.value) || 0)} />
                </label>
                <label className={labelCls}>
                  Years of Experience
                  <input type="number" min={0} className={inputCls} value={form.yearsOfExperience} onChange={(e) => updateField('yearsOfExperience', Number(e.target.value) || 0)} />
                </label>
              </div>
            )}

            {/* STEP 3: Project Details */}
            {step === 3 && (
              <div className="grid gap-4 sm:grid-cols-2">
                <label className={`${labelCls} sm:col-span-2`}>
                  Project Title *
                  <input className={inputCls} value={form.projectTitle} onChange={(e) => updateField('projectTitle', e.target.value)} placeholder="e.g. Digital Literacy & Skill Development for Rural Youth" />
                </label>
                <label className={labelCls}>
                  Focus Sector (Schedule VII CSR)
                  <select className={inputCls} value={form.focusSector} onChange={(e) => updateField('focusSector', e.target.value)}>
                    {CSR_FOCUS_SECTORS.map((sec) => (
                      <option key={sec} value={sec}>{sec}</option>
                    ))}
                  </select>
                </label>
                <label className={labelCls}>
                  Project Location (District / State)
                  <input className={inputCls} value={form.projectLocation} onChange={(e) => updateField('projectLocation', e.target.value)} placeholder="e.g. Indore & Dewas, Madhya Pradesh" />
                </label>
                <label className={labelCls}>
                  Project Duration (Months)
                  <input type="number" min={1} max={60} className={inputCls} value={form.durationMonths} onChange={(e) => updateField('durationMonths', Number(e.target.value) || 12)} />
                </label>
                <label className={labelCls}>
                  Target Direct Beneficiaries
                  <input type="number" min={0} className={inputCls} value={form.targetBeneficiaries} onChange={(e) => updateField('targetBeneficiaries', Number(e.target.value) || 0)} />
                </label>
                <div className="sm:col-span-2 space-y-2">
                  <label className={labelCls}>
                    CSR Funding Company Selection (Target Companies)
                    <input className={inputCls} value={form.targetCsrCompanies} onChange={(e) => updateField('targetCsrCompanies', e.target.value)} placeholder="Select below or type preferred CSR companies" />
                  </label>
                  <div className="flex flex-wrap gap-1.5">
                    {CSR_SUGGESTED_COMPANIES.map((company) => {
                      const active = form.targetCsrCompanies.includes(company);
                      return (
                        <button
                          key={company}
                          type="button"
                          onClick={() => {
                            const list = form.targetCsrCompanies
                              .split(',')
                              .map((s) => s.trim())
                              .filter(Boolean);
                            const next = active ? list.filter((c) => c !== company) : [...list, company];
                            updateField('targetCsrCompanies', next.join(', '));
                          }}
                          className={`cursor-pointer rounded-full border px-2.5 py-1 text-[11px] font-bold transition ${
                            active
                              ? 'border-emerald-600 bg-emerald-50 text-emerald-800'
                              : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                          }`}
                        >
                          {active ? '✓ ' : '+ '}
                          {company}
                        </button>
                      );
                    })}
                  </div>
                </div>
                <label className={`${labelCls} sm:col-span-2`}>
                  Problem Statement / Community Need
                  <textarea rows={3} className={inputCls} value={form.problemStatement} onChange={(e) => updateField('problemStatement', e.target.value)} placeholder="Explain the community challenge this project solves..." />
                </label>
                <label className={labelCls}>
                  Key Objectives
                  <textarea rows={3} className={inputCls} value={form.objectives} onChange={(e) => updateField('objectives', e.target.value)} placeholder="Clear, measurable objectives..." />
                </label>
                <label className={labelCls}>
                  Expected Social Impact
                  <textarea rows={3} className={inputCls} value={form.expectedImpact} onChange={(e) => updateField('expectedImpact', e.target.value)} placeholder="Outcomes expected after project completion..." />
                </label>
              </div>
            )}

            {/* STEP 4: Automatic Project Budget Management */}
            {step === 4 && (
              <div className="space-y-4">
                <div className="overflow-x-auto rounded-xl border border-slate-200">
                  <table className="w-full min-w-[640px] text-left text-xs">
                    <thead className="bg-slate-50 uppercase text-slate-500">
                      <tr>
                        <th className="p-3">Budget Head</th>
                        <th className="p-3">Particulars</th>
                        <th className="p-3 w-24">Qty / Mos</th>
                        <th className="p-3 w-32">Unit Cost (₹)</th>
                        <th className="p-3 w-32 text-right">Total (₹)</th>
                        <th className="p-3 w-12" />
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {form.budgetItems.map((row, idx) => {
                        const lineTotal = Math.round((Number(row.quantity) || 0) * (Number(row.unitCostInr) || 0));
                        return (
                          <tr key={row.id}>
                            <td className="p-2">
                              <input
                                className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                                value={row.category}
                                onChange={(e) => {
                                  const next = [...form.budgetItems];
                                  next[idx] = { ...row, category: e.target.value };
                                  updateField('budgetItems', next);
                                }}
                              />
                            </td>
                            <td className="p-2">
                              <input
                                className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                                value={row.description}
                                onChange={(e) => {
                                  const next = [...form.budgetItems];
                                  next[idx] = { ...row, description: e.target.value };
                                  updateField('budgetItems', next);
                                }}
                              />
                            </td>
                            <td className="p-2">
                              <input
                                type="number"
                                min={0}
                                className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                                value={row.quantity}
                                onChange={(e) => {
                                  const next = [...form.budgetItems];
                                  next[idx] = { ...row, quantity: Number(e.target.value) || 0 };
                                  updateField('budgetItems', next);
                                }}
                              />
                            </td>
                            <td className="p-2">
                              <input
                                type="number"
                                min={0}
                                className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                                value={row.unitCostInr}
                                onChange={(e) => {
                                  const next = [...form.budgetItems];
                                  next[idx] = { ...row, unitCostInr: Number(e.target.value) || 0 };
                                  updateField('budgetItems', next);
                                }}
                              />
                            </td>
                            <td className="p-2 text-right font-extrabold text-slate-900">
                              ₹{lineTotal.toLocaleString('en-IN')}
                            </td>
                            <td className="p-2 text-center">
                              <button
                                type="button"
                                aria-label="Remove budget item"
                                onClick={() => updateField('budgetItems', form.budgetItems.filter((b) => b.id !== row.id))}
                                className="rounded-lg p-1 text-rose-600 hover:bg-rose-50"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3">
                  <button
                    type="button"
                    onClick={handleAddBudgetRow}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-brand-300 bg-brand-50 px-3.5 py-2 text-xs font-extrabold text-brand-800 hover:bg-brand-100"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>Add Budget Line</span>
                  </button>
                  <label className="flex items-center gap-2 text-xs font-bold text-slate-700">
                    <span>NGO Own Contribution (₹):</span>
                    <input
                      type="number"
                      min={0}
                      className="w-36 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-bold"
                      value={form.ownContributionInr}
                      onChange={(e) => updateField('ownContributionInr', Number(e.target.value) || 0)}
                    />
                  </label>
                </div>

                <div className="grid gap-3 sm:grid-cols-3">
                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
                    <p className="text-[11px] font-bold uppercase text-slate-500">Total Project Cost</p>
                    <p className="mt-1 text-lg font-black text-slate-900">₹{budgetSummary.totalBudgetInr.toLocaleString('en-IN')}</p>
                  </div>
                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
                    <p className="text-[11px] font-bold uppercase text-slate-500">Own Contribution</p>
                    <p className="mt-1 text-lg font-black text-slate-900">₹{budgetSummary.ownContributionInr.toLocaleString('en-IN')}</p>
                  </div>
                  <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3.5">
                    <p className="text-[11px] font-bold uppercase text-emerald-700">CSR Funding Requested</p>
                    <p className="mt-1 text-lg font-black text-emerald-800">₹{budgetSummary.csrRequestedInr.toLocaleString('en-IN')}</p>
                  </div>
                </div>
              </div>
            )}

            {/* STEP 5: Previous Experience */}
            {step === 5 && (
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <p className="text-xs text-slate-600">Add past completed CSR, government, or donor-funded projects to strengthen your credibility.</p>
                  <button
                    type="button"
                    onClick={handleAddPrevProject}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-brand-300 bg-brand-50 px-3 py-1.5 text-xs font-extrabold text-brand-800 hover:bg-brand-100"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>Add Past Project</span>
                  </button>
                </div>

                {form.previousProjects.length === 0 ? (
                  <p className="rounded-xl border border-dashed border-slate-300 p-5 text-center text-xs text-slate-500">
                    No previous projects added yet (optional for newly registered NGOs).
                  </p>
                ) : (
                  <div className="space-y-3">
                    {form.previousProjects.map((proj, idx) => (
                      <div key={proj.id} className="grid gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 sm:grid-cols-2">
                        <input
                          className={inputCls}
                          placeholder="Past Project Title"
                          value={proj.projectTitle}
                          onChange={(e) => {
                            const next = [...form.previousProjects];
                            next[idx] = { ...proj, projectTitle: e.target.value };
                            updateField('previousProjects', next);
                          }}
                        />
                        <input
                          className={inputCls}
                          placeholder="Funding Agency / CSR Partner"
                          value={proj.fundingAgency}
                          onChange={(e) => {
                            const next = [...form.previousProjects];
                            next[idx] = { ...proj, fundingAgency: e.target.value };
                            updateField('previousProjects', next);
                          }}
                        />
                        <input
                          className={inputCls}
                          placeholder="Year (e.g. 2024-25)"
                          value={proj.year}
                          onChange={(e) => {
                            const next = [...form.previousProjects];
                            next[idx] = { ...proj, year: e.target.value };
                            updateField('previousProjects', next);
                          }}
                        />
                        <input
                          type="number"
                          min={0}
                          className={inputCls}
                          placeholder="Grant Amount (₹)"
                          value={proj.amountInr}
                          onChange={(e) => {
                            const next = [...form.previousProjects];
                            next[idx] = { ...proj, amountInr: Number(e.target.value) || 0 };
                            updateField('previousProjects', next);
                          }}
                        />
                        <div className="sm:col-span-2 flex items-center gap-2">
                          <input
                            className={inputCls}
                            placeholder="Key impact & beneficiaries reached"
                            value={proj.impactSummary}
                            onChange={(e) => {
                              const next = [...form.previousProjects];
                              next[idx] = { ...proj, impactSummary: e.target.value };
                              updateField('previousProjects', next);
                            }}
                          />
                          <button
                            type="button"
                            onClick={() => updateField('previousProjects', form.previousProjects.filter((p) => p.id !== proj.id))}
                            className="mt-1 rounded-lg border border-rose-200 p-2 text-rose-600 hover:bg-rose-50"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                <label className={labelCls}>
                  Key Organisational Achievements &amp; Awards
                  <textarea rows={3} className={inputCls} value={form.keyAchievements} onChange={(e) => updateField('keyAchievements', e.target.value)} placeholder="Summarize major community milestones, recognitions, or past audits..." />
                </label>
              </div>
            )}

            {/* STEP 6: Bank Details */}
            {step === 6 && (
              <div className="space-y-4">
                <div className="flex items-start gap-2.5 rounded-xl border border-blue-200 bg-blue-50 p-3 text-xs text-blue-900">
                  <Landmark className="mt-0.5 h-4 w-4 shrink-0 text-blue-700" />
                  <span>Bank details are stored privately in your organisation&apos;s ELTNOY backend record and masked on summary views &amp; exported PDFs.</span>
                </div>
                <div className="grid gap-4 sm:grid-cols-2">
                  <label className={labelCls}>
                    Account Holder Name (Organisation Name)
                    <input className={inputCls} value={form.bankAccountHolder} onChange={(e) => updateField('bankAccountHolder', e.target.value)} />
                  </label>
                  <label className={labelCls}>
                    Account Type
                    <select className={inputCls} value={form.accountType} onChange={(e) => updateField('accountType', e.target.value as CsrFundingFormData['accountType'])}>
                      <option value="Current">Current Account</option>
                      <option value="Savings">Savings Account</option>
                      <option value="FCRA Dedicated">FCRA Dedicated SBI Account</option>
                    </select>
                  </label>
                  <label className={labelCls}>
                    Bank Name
                    <input className={inputCls} value={form.bankName} onChange={(e) => updateField('bankName', e.target.value)} placeholder="e.g. State Bank of India" />
                  </label>
                  <label className={labelCls}>
                    Branch Name &amp; City
                    <input className={inputCls} value={form.bankBranch} onChange={(e) => updateField('bankBranch', e.target.value)} placeholder="Branch name" />
                  </label>
                  <label className={labelCls}>
                    Account Number
                    <input className={inputCls} value={form.accountNumber} onChange={(e) => updateField('accountNumber', e.target.value)} placeholder="Account number" />
                  </label>
                  <label className={labelCls}>
                    IFSC Code
                    <input className={inputCls} value={form.ifscCode} onChange={(e) => updateField('ifscCode', e.target.value.toUpperCase())} placeholder="SBIN000XXXX" maxLength={11} />
                  </label>
                </div>
              </div>
            )}

            {/* STEP 7: Monitoring & Evaluation */}
            {step === 7 && (
              <div className="grid gap-4 sm:grid-cols-2">
                <label className={labelCls}>
                  Reporting Frequency to CSR Partner
                  <select className={inputCls} value={form.reportingFrequency} onChange={(e) => updateField('reportingFrequency', e.target.value as CsrFundingFormData['reportingFrequency'])}>
                    <option value="Monthly">Monthly</option>
                    <option value="Quarterly">Quarterly</option>
                    <option value="Half-Yearly">Half-Yearly</option>
                    <option value="Annual">Annual</option>
                  </select>
                </label>
                <label className={labelCls}>
                  Audit &amp; Utilisation Certificate (UC) Mechanism
                  <input className={inputCls} value={form.auditMechanism} onChange={(e) => updateField('auditMechanism', e.target.value)} />
                </label>
                <label className={`${labelCls} sm:col-span-2`}>
                  Key Project Milestones &amp; KPIs
                  <textarea rows={3} className={inputCls} value={form.keyMilestones} onChange={(e) => updateField('keyMilestones', e.target.value)} />
                </label>
                <label className={labelCls}>
                  Impact Measurement Method
                  <textarea rows={3} className={inputCls} value={form.impactMeasurementMethod} onChange={(e) => updateField('impactMeasurementMethod', e.target.value)} />
                </label>
                <label className={labelCls}>
                  Field Verification &amp; Transparency Plan
                  <textarea rows={3} className={inputCls} value={form.fieldVerificationPlan} onChange={(e) => updateField('fieldVerificationPlan', e.target.value)} />
                </label>
              </div>
            )}

            {/* STEP 8: Document Checklist */}
            {step === 8 && (
              <div className="space-y-3">
                <div className="flex items-center justify-between text-xs text-slate-600">
                  <span>Attach supporting documents (PDF / JPG / PNG, max 5 MB each) or mark ready.</span>
                  <span className="font-extrabold text-emerald-700">{attachedDocsCount} / {form.documents.length} Ready</span>
                </div>
                <div className="divide-y divide-slate-200 rounded-xl border border-slate-200">
                  {form.documents.map((doc) => (
                    <div key={doc.key} className="flex flex-wrap items-center justify-between gap-3 p-3.5">
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          {doc.attached ? (
                            <FileCheck2 className="h-4 w-4 shrink-0 text-emerald-600" />
                          ) : (
                            <FileText className="h-4 w-4 shrink-0 text-slate-400" />
                          )}
                          <p className="text-xs font-bold text-slate-900">
                            {doc.label} {doc.required && <span className="text-rose-600">*</span>}
                          </p>
                        </div>
                        {doc.fileName && (
                          <p className="mt-0.5 pl-6 text-[11px] font-semibold text-emerald-700">
                            Attached: {doc.fileName} ({Math.max(1, Math.round(doc.fileSizeBytes / 1024))} KB)
                          </p>
                        )}
                      </div>
                      <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-50">
                        <Upload className="h-3.5 w-3.5" />
                        <span>{doc.attached ? 'Replace File' : 'Upload File'}</span>
                        <input
                          type="file"
                          accept=".pdf,.jpg,.jpeg,.png,.webp"
                          className="hidden"
                          onChange={(e) => handleDocFileChange(doc.key, e.target.files?.[0] ?? null)}
                        />
                      </label>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* STEP 9: Review, AI Report, PDF & Declaration */}
            {step === 9 && (
              <div className="space-y-5">
                {/* Summary Preview Grid */}
                <div className="grid gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs sm:grid-cols-2 lg:grid-cols-4">
                  <div>
                    <span className="text-slate-500">Organisation</span>
                    <p className="mt-0.5 font-extrabold text-slate-900">{form.organisationName || '—'}</p>
                    <p className="text-slate-600">{form.registrationType} · {form.csr1Number || 'CSR-1 pending'}</p>
                  </div>
                  <div>
                    <span className="text-slate-500">Authorised Representative</span>
                    <p className="mt-0.5 font-extrabold text-slate-900">{form.authorisedRepresentative || '—'}</p>
                    <p className="text-slate-600">{form.contactNumber || '—'}</p>
                  </div>
                  <div>
                    <span className="text-slate-500">Project &amp; CSR Ask</span>
                    <p className="mt-0.5 font-extrabold text-emerald-700">₹{budgetSummary.csrRequestedInr.toLocaleString('en-IN')}</p>
                    <p className="text-slate-600">{form.durationMonths} months · {form.targetBeneficiaries} beneficiaries</p>
                  </div>
                  <div>
                    <span className="text-slate-500">Bank &amp; Documents</span>
                    <p className="mt-0.5 font-extrabold text-slate-900">{maskAccountNumber(form.accountNumber)} ({form.ifscCode || 'IFSC'})</p>
                    <p className="text-slate-600">{attachedDocsCount}/{form.documents.length} documents ready</p>
                  </div>
                </div>

                {/* AI CSR Project Report Generator */}
                <div className="rounded-xl border border-indigo-200 bg-indigo-50/40 p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h5 className="text-sm font-extrabold text-indigo-950">AI CSR Project Report Generator</h5>
                      <p className="text-xs text-indigo-800/80">Auto-draft a Schedule VII aligned executive CSR proposal report from your 9-step form data.</p>
                    </div>
                    <button
                      type="button"
                      onClick={handleGenerateAiReport}
                      className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-indigo-700 px-3.5 py-2 text-xs font-extrabold text-white hover:bg-indigo-600"
                    >
                      <Sparkles className="h-3.5 w-3.5" />
                      <span>Generate CSR Report</span>
                    </button>
                  </div>
                  <textarea
                    rows={7}
                    className={inputCls}
                    value={form.aiProjectReport}
                    onChange={(e) => updateField('aiProjectReport', e.target.value)}
                    placeholder="Click 'Generate CSR Report' to auto-build your proposal report, or edit it manually..."
                  />
                </div>

                {/* Declaration */}
                <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-3">
                  <div className="grid gap-3 sm:grid-cols-2">
                    <label className={labelCls}>
                      Authorised Signatory Name
                      <input className={inputCls} value={form.signatoryName} onChange={(e) => updateField('signatoryName', e.target.value)} placeholder={form.authorisedRepresentative || 'Full name'} />
                    </label>
                    <label className={labelCls}>
                      Place
                      <input className={inputCls} value={form.signatoryPlace} onChange={(e) => updateField('signatoryPlace', e.target.value)} placeholder={form.city || 'City'} />
                    </label>
                  </div>
                  <label className="flex items-start gap-2.5 cursor-pointer text-xs font-semibold text-slate-700">
                    <input
                      type="checkbox"
                      checked={form.declarationAccepted}
                      onChange={(e) => updateField('declarationAccepted', e.target.checked)}
                      className="mt-0.5 h-4 w-4 rounded border-slate-300"
                    />
                    <span>
                      I hereby declare that all information, legal registrations (12A/80G/CSR-1), project budget, and documents submitted in this CSR Funding Application are true and accurate, and authorise ELTNOY Technology to review and forward this proposal to eligible CSR funding companies.
                    </span>
                  </label>
                </div>

                {/* Action Buttons */}
                <div className="flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    disabled={saving || pdfBusyId !== null}
                    onClick={() => void handleDownloadPdf()}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-eltnoy-navy-800 bg-white px-4 py-2.5 text-xs font-extrabold text-eltnoy-navy-800 hover:bg-slate-50 disabled:opacity-50"
                  >
                    <Download className="h-4 w-4" />
                    <span>{pdfBusyId ? 'Generating PDF…' : 'Generate & Download CSR File PDF'}</span>
                  </button>
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => void persistApplication({ submit: true })}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-emerald-700 px-5 py-2.5 text-xs font-extrabold text-white shadow-sm hover:bg-emerald-600 disabled:opacity-50"
                  >
                    <Send className="h-4 w-4" />
                    <span>{saving ? 'Submitting…' : 'Submit CSR Application'}</span>
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Step Footer Navigation */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-4">
            <button
              type="button"
              disabled={step === 1}
              onClick={() => setStep((s) => Math.max(1, s - 1))}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-slate-300 px-4 py-2 text-xs font-extrabold text-slate-700 hover:bg-slate-50 disabled:opacity-40"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Previous</span>
            </button>

            <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-slate-400">
              <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
              <span>Powered by ELTNOY Technology</span>
            </span>

            {step < 9 ? (
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleSaveAndNext()}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-brand-700 px-5 py-2 text-xs font-extrabold text-white shadow-sm hover:bg-brand-600 disabled:opacity-50"
              >
                <span>{saving ? 'Saving…' : 'Save & Next'}</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            ) : (
              <button
                type="button"
                disabled={saving}
                onClick={() => void persistApplication({ submit: true })}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-emerald-700 px-5 py-2 text-xs font-extrabold text-white shadow-sm hover:bg-emerald-600 disabled:opacity-50"
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                <span>{saving ? 'Submitting…' : 'Submit CSR Application'}</span>
              </button>
            )}
          </div>
        </div>
      )}
    </section>
  );
};

export default CsrFundingApplicationSection;
