// Step 4: application dates, category-wise fees + Super Admin UPI visibility, required documents and form settings.
import React, { useEffect, useState } from 'react';
import { CalendarDays, CheckCircle2, Copy, FileText, IndianRupee, Lock, Plus, Settings2, ShieldAlert, Trash2 } from 'lucide-react';
import {
  DOCUMENT_FORMATS, DOCUMENT_KINDS, DOCUMENT_KIND_LABEL, RESERVATION_CATEGORIES, RESERVATION_LABEL, type DocumentRule, type ExamConfig,
} from '../../../utils/examConfig';
import { paiseFromRupees, type WizardDraft } from '../../../utils/examWizard';
import { generateQrSvgMarkup } from '../../../utils/qrCode';
import { CheckOption, NumberInput, Panel, Select, Tabs, TextBox, TextInput, inputClass, toggleInList } from './parts';

type Tab = 'dates' | 'fees' | 'documents' | 'settings';

export interface InstitutePaymentConfigResponse {
  verificationStatus: 'approved' | 'pending' | 'rejected' | 'changes_requested';
  paymentConfigAvailable: boolean;
  paymentConfig: {
    paymentProvider?: 'razorpay' | 'super_admin_upi';
    razorpay?: {
      enabled: boolean;
      keyId: string | null;
      mode: 'live' | 'test' | null;
      merchantName: string | null;
    };
    upiId: string;
    upiPayeeName: string;
    paymentInstructions: string;
    isActive: boolean;
    qrImageUrl: string | null;
    upiUri: string;
    updatedAt: string | null;
  } | null;
  rejectionReason: string | null;
  canResubmit: boolean;
  message: string;
}

const RupeeInput: React.FC<{ label: string; paise: number; onChange: (paise: number) => void; disabled?: boolean }> = ({ label, paise, onChange, disabled }) => (
  <label className="block">
    <span className="sr-only">{label}</span>
    <span className="relative block">
      <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-xs text-slate-500">₹</span>
      <input type="number" min={0} step="1" inputMode="numeric" disabled={disabled} className={`${inputClass} pl-6`} value={paise / 100} onChange={(event) => onChange(paiseFromRupees(event.target.value))} aria-label={label} />
    </span>
  </label>
);

export const StepSetup: React.FC<{
  draft: WizardDraft;
  update: (change: Partial<WizardDraft>) => void;
  onChange: (config: ExamConfig) => void;
  fieldErrors?: Record<string, string>;
}> = ({ draft, update, onChange, fieldErrors = {} }) => {
  const [tab, setTab] = useState<Tab>('dates');
  const [newKind, setNewKind] = useState<DocumentRule['kind']>('other');
  const [payCfg, setPayCfg] = useState<InstitutePaymentConfigResponse | null>(null);
  const [payCfgLoading, setPayCfgLoading] = useState(true);
  const [copiedUpi, setCopiedUpi] = useState(false);
  const [newChargeLabel, setNewChargeLabel] = useState('');
  const [newChargeInr, setNewChargeInr] = useState('');

  useEffect(() => {
    let active = true;
    setPayCfgLoading(true);
    fetch('/api/center/payment-config', { credentials: 'include' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: InstitutePaymentConfigResponse | null) => {
        if (active && data) setPayCfg(data);
      })
      .catch(() => undefined)
      .finally(() => { if (active) setPayCfgLoading(false); });
    return () => { active = false; };
  }, []);

  const config = draft.config;
  const d = config.dates;
  const setDates = (patch: Partial<ExamConfig['dates']>) => onChange({ ...config, dates: { ...d, ...patch } });
  const setFee = (category: (typeof RESERVATION_CATEGORIES)[number], patch: Partial<{ fee: number; lateFee: number }>) =>
    onChange({ ...config, fees: { ...config.fees, categories: { ...config.fees.categories, [category]: { ...config.fees.categories[category], ...patch } } } });
  const setDocument = (index: number, patch: Partial<DocumentRule>) => onChange({ ...config, documents: config.documents.map((item, i) => (i === index ? { ...item, ...patch } : item)) });
  const setForm = (patch: Partial<ExamConfig['form']>) => onChange({ ...config, form: { ...config.form, ...patch } });
  const otherCharges = config.fees.otherCharges ?? [];
  const feeLocked = !payCfgLoading && payCfg !== null && payCfg.verificationStatus !== 'approved';

  const addOtherCharge = () => {
    const label = newChargeLabel.trim();
    const amountPaise = paiseFromRupees(newChargeInr);
    if (!label || otherCharges.length >= 10) return;
    onChange({ ...config, fees: { ...config.fees, otherCharges: [...otherCharges, { label, amountPaise }] } });
    setNewChargeLabel('');
    setNewChargeInr('');
  };

  const removeOtherCharge = (index: number) => {
    onChange({ ...config, fees: { ...config.fees, otherCharges: otherCharges.filter((_, i) => i !== index) } });
  };

  return (
    <div className="space-y-4">
      <Tabs<Tab> label="Application setup sections" current={tab} onChange={setTab} tabs={[
        { key: 'dates', label: 'Application dates', icon: <CalendarDays className="h-4 w-4" /> },
        { key: 'fees', label: 'Application fee', icon: <IndianRupee className="h-4 w-4" /> },
        { key: 'documents', label: 'Documents', icon: <FileText className="h-4 w-4" /> },
        { key: 'settings', label: 'Form settings', icon: <Settings2 className="h-4 w-4" /> },
      ]} />

      {tab === 'dates' && (
        <Panel title="Application dates" description="All dates are in India time (IST).">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <TextInput type="date" label="Application start date" required value={draft.appOpenDate} onChange={(appOpenDate) => update({ appOpenDate })} error={fieldErrors.appOpenDate} />
            <TextInput type="date" label="Application end date" required value={draft.appCloseDate} onChange={(appCloseDate) => update({ appCloseDate })} min={draft.appOpenDate || undefined} error={fieldErrors.appCloseDate} />
            <TextInput type="date" label="Late application end date" value={d.lateDeadline ?? ''} onChange={(value) => setDates({ lateDeadline: value || null })} min={draft.appCloseDate || undefined} hint="Optional. Needed for late fees." />
            <TextInput type="date" label="Correction window start" value={d.correctionStart ?? ''} onChange={(value) => setDates({ correctionStart: value || null })} />
            <TextInput type="date" label="Correction window end" value={d.correctionEnd ?? ''} onChange={(value) => setDates({ correctionEnd: value || null })} min={d.correctionStart ?? undefined} />
            <TextInput type="date" label="Admit card release date" value={d.admitCardDate ?? ''} onChange={(value) => setDates({ admitCardDate: value || null })} hint="Admit cards are released only after ELTNOY approval." />
            <TextInput type="date" label="Examination date" required value={draft.examDate} onChange={(examDate) => update({ examDate })} min={draft.appCloseDate || undefined} error={fieldErrors.examDate} />
            <TextInput type="date" label="Result declaration date" value={d.resultDate ?? ''} onChange={(value) => setDates({ resultDate: value || null })} min={draft.examDate || undefined} error={fieldErrors.resultDate} />
          </div>
        </Panel>
      )}

      {tab === 'fees' && (
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
          <Panel
            title="Application fee (category-wise)"
            description={feeLocked ? 'Fee editing unlocks once ELTNOY Super Admin approves your institute verification.' : 'Enter 0 for a category that is exempt. Uses ELTNOY Super Admin authorized UPI configuration.'}
          >
            {feeLocked && (
              <div role="alert" className="mb-3 flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
                <Lock className="mt-0.5 h-4 w-4 shrink-0" />
                <div>
                  <p className="font-bold">Fee configuration is locked</p>
                  <p className="mt-0.5">{payCfg?.message || 'Payment configuration will be available after Super Admin verification.'}</p>
                </div>
              </div>
            )}
            <div className="overflow-x-auto">
              <table className="w-full min-w-[420px] text-left text-sm">
                <thead className="text-xs uppercase text-slate-500"><tr><th className="py-2 pr-3">Category</th><th className="py-2 pr-3">Application fee (₹)</th><th className="py-2">Late fee (₹)</th></tr></thead>
                <tbody className="divide-y divide-slate-100">
                  {RESERVATION_CATEGORIES.map((category) => (
                    <tr key={category}>
                      <th scope="row" className="py-2 pr-3 font-semibold text-slate-800">{RESERVATION_LABEL[category]}{config.fees.categories[category].fee === 0 && <span className="ml-2 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-800">Exempt</span>}</th>
                      <td className="py-2 pr-3"><RupeeInput disabled={feeLocked} label={`${RESERVATION_LABEL[category]} application fee in rupees`} paise={config.fees.categories[category].fee} onChange={(fee) => setFee(category, { fee })} /></td>
                      <td className="py-2"><RupeeInput disabled={feeLocked} label={`${RESERVATION_LABEL[category]} late fee in rupees`} paise={config.fees.categories[category].lateFee} onChange={(lateFee) => setFee(category, { lateFee })} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50/70 p-3 space-y-2.5">
              <p className="text-xs font-extrabold text-eltnoy-navy-800">Other applicable examination charges (optional)</p>
              {otherCharges.length > 0 && (
                <ul className="space-y-1.5">
                  {otherCharges.map((item, idx) => (
                    <li key={`${item.label}-${idx}`} className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs">
                      <span className="font-semibold text-slate-800">{item.label}</span>
                      <div className="flex items-center gap-3">
                        <span className="font-bold text-brand-800">₹{(item.amountPaise / 100).toLocaleString('en-IN')}</span>
                        {!feeLocked && (
                          <button type="button" onClick={() => removeOtherCharge(idx)} className="text-rose-700 hover:underline font-bold">Remove</button>
                        )}
                      </div>
                    </li>
                  ))}
                </ul>
              )}
              {!feeLocked && (
                <div className="grid gap-2 sm:grid-cols-[1fr_120px_auto]">
                  <input type="text" maxLength={80} value={newChargeLabel} onChange={(e) => setNewChargeLabel(e.target.value)} placeholder="e.g. Processing / Practical fee" className={inputClass} />
                  <input type="number" min={0} step="1" value={newChargeInr} onChange={(e) => setNewChargeInr(e.target.value)} placeholder="Amount (₹)" className={inputClass} />
                  <button type="button" disabled={!newChargeLabel.trim() || otherCharges.length >= 10} onClick={addOtherCharge} className="inline-flex items-center justify-center gap-1 rounded-lg bg-brand-700 px-3 py-2 text-xs font-bold text-white hover:bg-brand-600 disabled:opacity-50">
                    <Plus className="h-3.5 w-3.5" /> Add charge
                  </button>
                </div>
              )}
            </div>
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              <NumberInput label="Correction fee (₹, optional)" value={config.fees.correctionFee === null ? null : config.fees.correctionFee / 100} onChange={(value) => onChange({ ...config, fees: { ...config.fees, correctionFee: value === null ? null : paiseFromRupees(String(value)) } })} min={0} hint="Needs a correction window." />
              <TextBox label="Fee exemption notes" value={config.fees.exemptionNotes} onChange={(exemptionNotes) => onChange({ ...config, fees: { ...config.fees, exemptionNotes } })} maxLength={1000} rows={2} placeholder="e.g. Female candidates of Madhya Pradesh domicile are exempt." />
            </div>
          </Panel>

          {/* Super Admin Authorized UPI Payment Configuration (Verification-Dependent) */}
          <aside className="rounded-2xl border border-purple-200 bg-white p-4 shadow-sm space-y-3 h-fit">
            <h4 className="text-sm font-extrabold text-eltnoy-navy-800 flex items-center gap-1.5">
              <IndianRupee className="h-4 w-4 text-purple-700" />
              Authorized Payment Configuration
            </h4>
            {payCfgLoading ? (
              <p className="text-xs text-slate-500">Checking Super Admin verification status…</p>
            ) : !payCfg ? (
              <p className="text-xs text-slate-500">Could not load payment configuration status.</p>
            ) : payCfg.verificationStatus === 'approved' && payCfg.paymentConfigAvailable && payCfg.paymentConfig ? (
              payCfg.paymentConfig.paymentProvider === 'razorpay' && payCfg.paymentConfig.razorpay?.enabled && payCfg.paymentConfig.razorpay.keyId ? (
                <div className="space-y-3">
                  <div className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-1 text-[11px] font-bold text-emerald-800">
                    <CheckCircle2 className="h-3.5 w-3.5" /> Razorpay {payCfg.paymentConfig.razorpay.mode === 'live' ? 'Live' : 'Test'} Active
                  </div>
                  <div className="rounded-xl border border-blue-100 bg-blue-50/50 p-3 space-y-2 text-xs">
                    <div>
                      <span className="text-[11px] text-slate-500 block">Merchant / Account Name</span>
                      <span className="font-extrabold text-eltnoy-navy-800">
                        {payCfg.paymentConfig.razorpay.merchantName || payCfg.paymentConfig.upiPayeeName}
                      </span>
                    </div>
                    <div>
                      <span className="text-[11px] text-slate-500 block">Razorpay Key ID (Active)</span>
                      <div className="mt-1 flex items-center gap-2">
                        <span className="rounded-lg bg-white border border-blue-200 px-2.5 py-1 font-mono text-xs font-bold text-eltnoy-navy-800 break-all">
                          {payCfg.paymentConfig.razorpay.keyId}
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            void navigator.clipboard.writeText(payCfg.paymentConfig!.razorpay!.keyId!);
                            setCopiedUpi(true);
                            window.setTimeout(() => setCopiedUpi(false), 1800);
                          }}
                          className="inline-flex items-center gap-1 rounded-lg border border-blue-200 bg-white px-2 py-1 text-[11px] font-bold text-blue-700 hover:bg-blue-50 shrink-0"
                        >
                          <Copy className="h-3 w-3" /> {copiedUpi ? 'Copied' : 'Copy'}
                        </button>
                      </div>
                    </div>
                  </div>
                  {payCfg.paymentConfig.paymentInstructions && (
                    <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs text-slate-700">
                      <p className="font-bold text-slate-800 mb-1">Gateway Info</p>
                      <p className="whitespace-pre-line">{payCfg.paymentConfig.paymentInstructions}</p>
                    </div>
                  )}
                </div>
              ) : (
                <div className="space-y-3">
                  <div className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-1 text-[11px] font-bold text-emerald-800">
                    <CheckCircle2 className="h-3.5 w-3.5" /> Verified · Super Admin UPI Active
                  </div>
                  <div className="rounded-xl border border-purple-100 bg-purple-50/50 p-3 space-y-2 text-xs">
                    <div>
                      <span className="text-[11px] text-slate-500 block">Merchant / Account Name</span>
                      <span className="font-extrabold text-eltnoy-navy-800">{payCfg.paymentConfig.upiPayeeName}</span>
                    </div>
                    <div>
                      <span className="text-[11px] text-slate-500 block">Official Super Admin UPI ID (Read-Only)</span>
                      <div className="mt-1 flex items-center gap-2">
                        <span className="rounded-lg bg-white border border-purple-200 px-2.5 py-1 font-mono text-xs font-bold text-eltnoy-navy-800">
                          {payCfg.paymentConfig.upiId}
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            void navigator.clipboard.writeText(payCfg.paymentConfig!.upiId);
                            setCopiedUpi(true);
                            window.setTimeout(() => setCopiedUpi(false), 1800);
                          }}
                          className="inline-flex items-center gap-1 rounded-lg border border-purple-200 bg-white px-2 py-1 text-[11px] font-bold text-purple-700 hover:bg-purple-50"
                        >
                          <Copy className="h-3 w-3" /> {copiedUpi ? 'Copied' : 'Copy'}
                        </button>
                      </div>
                    </div>
                  </div>
                  <div className="flex justify-center">
                    {payCfg.paymentConfig.qrImageUrl ? (
                      <img src={payCfg.paymentConfig.qrImageUrl} alt="Super Admin Official UPI QR Code" className="w-40 h-40 rounded-xl border border-purple-200 bg-white p-2 object-contain" />
                    ) : (
                      <div
                        className="w-40 h-40 rounded-xl border border-purple-200 bg-white p-2 [&>svg]:w-full [&>svg]:h-full"
                        aria-label="Super Admin Official UPI QR Code"
                        dangerouslySetInnerHTML={{ __html: generateQrSvgMarkup(payCfg.paymentConfig.upiUri, 3) }}
                      />
                    )}
                  </div>
                  {payCfg.paymentConfig.paymentInstructions && (
                    <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs text-slate-700">
                      <p className="font-bold text-slate-800 mb-1">Payment Instructions</p>
                      <p className="whitespace-pre-line">{payCfg.paymentConfig.paymentInstructions}</p>
                    </div>
                  )}
                  <p className="text-[11px] text-slate-500">
                    Managed exclusively by ELTNOY Super Admin. Organisations can configure examination fee amounts only.
                  </p>
                </div>
              )
            ) : payCfg.verificationStatus === 'rejected' ? (
              <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-900 space-y-2">
                <div className="flex items-center gap-1.5 font-extrabold">
                  <ShieldAlert className="h-4 w-4 shrink-0" /> Verification Rejected
                </div>
                <p>{payCfg.rejectionReason || payCfg.message}</p>
                <p className="text-[11px] text-rose-800">
                  Super Admin UPI details remain hidden. Please correct your documents in <strong>My Organisation → Documents</strong> and resubmit for verification.
                </p>
              </div>
            ) : (
              <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900 space-y-2">
                <div className="flex items-center gap-1.5 font-extrabold">
                  <Lock className="h-4 w-4 shrink-0" /> Verification Pending
                </div>
                <p className="font-semibold">{payCfg.message || 'Payment configuration will be available after Super Admin verification.'}</p>
                {payCfg.rejectionReason && (
                  <p className="text-[11px] text-amber-800">Remarks: {payCfg.rejectionReason}</p>
                )}
              </div>
            )}
          </aside>
        </div>
      )}

      {tab === 'documents' && (
        <Panel title="Documents applicants must upload" description="Settings for the applicant form.">
          {fieldErrors.documents && <p role="alert" className="mb-3 rounded-xl border border-rose-200 bg-rose-50 p-2.5 text-xs font-semibold text-rose-800">{fieldErrors.documents}</p>}
          <ul className="space-y-3">
            {config.documents.map((item, index) => (
              <li key={index} className="rounded-xl border border-slate-200 p-3">
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-[minmax(0,1.4fr)_auto_minmax(0,1fr)_minmax(0,0.8fr)_auto] lg:items-end">
                  <TextInput label={`${DOCUMENT_KIND_LABEL[item.kind]}: name shown`} required value={item.label} onChange={(label) => setDocument(index, { label })} maxLength={80} />
                  <div className="pb-2"><CheckOption label="Required" checked={item.required} onChange={(required) => setDocument(index, { required })} /></div>
                  <div>
                    <p className="mb-1 text-xs font-bold text-slate-700">Formats</p>
                    <div className="flex gap-3 pb-2">{DOCUMENT_FORMATS.map((format) => <CheckOption key={format} label={format.toUpperCase()} checked={item.formats.includes(format)} onChange={(on) => setDocument(index, { formats: toggleInList(item.formats, format, on) })} />)}</div>
                  </div>
                  <NumberInput label="Maximum size" value={item.maxSizeKb} onChange={(value) => setDocument(index, { maxSizeKb: value === null ? 10 : Math.min(5120, Math.max(10, Math.round(value))) })} min={10} max={5120} suffix="KB" />
                  <button type="button" onClick={() => onChange({ ...config, documents: config.documents.filter((_, i) => i !== index) })} className="inline-flex items-center gap-1 self-end rounded-lg px-2 py-2 text-xs font-bold text-rose-700 hover:bg-rose-50">
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />Remove
                  </button>
                </div>
                <TextInput className="mt-2" label="Description for applicants" value={item.description} onChange={(description) => setDocument(index, { description })} maxLength={300} />
              </li>
            ))}
          </ul>
          <div className="mt-3 flex flex-wrap items-end gap-2 border-t border-slate-100 pt-3">
            <Select className="min-w-[220px]" label="Add document" value={newKind} onChange={(value) => setNewKind(value as DocumentRule['kind'])} options={DOCUMENT_KINDS.map((kind) => ({ value: kind, label: DOCUMENT_KIND_LABEL[kind] }))} />
            <button type="button" disabled={config.documents.length >= 20} onClick={() => {
              const used = new Set(config.documents.map((item) => item.label.toLowerCase()));
              let label = DOCUMENT_KIND_LABEL[newKind];
              for (let n = 2; used.has(label.toLowerCase()); n += 1) label = `${DOCUMENT_KIND_LABEL[newKind]} ${n}`;
              onChange({ ...config, documents: [...config.documents, { kind: newKind, label, required: false, formats: ['pdf', 'jpg', 'png'], maxSizeKb: 1024, description: '' }] });
            }} className="inline-flex items-center gap-1 rounded-lg bg-brand-700 px-3 py-2 text-sm font-bold text-white hover:bg-brand-600 disabled:opacity-50">
              <Plus className="h-4 w-4" aria-hidden="true" />Add document
            </button>
          </div>
        </Panel>
      )}

      {tab === 'settings' && (
        <Panel title="Form settings">
          <div className="space-y-3">
            <CheckOption label="Applicants must accept a declaration before submitting" checked={config.form.consentRequired} onChange={(consentRequired) => setForm({ consentRequired })} />
            <TextBox label="Declaration text" required={config.form.consentRequired} value={config.form.declaration} onChange={(declaration) => setForm({ declaration })} maxLength={2000} rows={4} error={fieldErrors.declaration} />
            <TextBox label="Short eligibility summary (shown in examination lists)" value={draft.eligibilitySummary} onChange={(eligibilitySummary) => update({ eligibilitySummary })} maxLength={300} rows={2}
              hint="Leave empty to generate it from your eligibility rules." />
          </div>
        </Panel>
      )}
    </div>
  );
};
