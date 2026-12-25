import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  History,
  Power,
  QrCode,
  RefreshCw,
  Save,
  ShieldCheck,
  Upload,
} from 'lucide-react';
import { generateQrSvgMarkup } from '../../utils/qrCode';
import { buildUpiUri } from '../../utils/subscription';

interface PaymentSettingsHistoryRow {
  id: string;
  upiId: string;
  upiPayeeName: string;
  paymentInstructions: string;
  isActive: boolean;
  qrImageUrl: string | null;
  action: string;
  updatedBy: string | null;
  updatedByName: string | null;
  createdAt: string | null;
}

interface PaymentSettingsPayload {
  settings: {
    upiId: string;
    upiPayeeName: string;
    paymentInstructions?: string;
    isActive?: boolean;
    qrImageUrl?: string | null;
    updatedAt?: string;
  };
  upiUri: string;
  history: PaymentSettingsHistoryRow[];
}

const fmtDateTime = (value: string | null | undefined): string => {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return value;
  return d.toLocaleString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
};

export const SuperAdminPaymentConfigPanel: React.FC = () => {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [toggling, setToggling] = useState(false);
  const [upiId, setUpiId] = useState('');
  const [upiPayeeName, setUpiPayeeName] = useState('');
  const [paymentInstructions, setPaymentInstructions] = useState('');
  const [isActive, setIsActive] = useState(true);
  const [qrImageUrl, setQrImageUrl] = useState<string | null>(null);
  const [updatedAt, setUpdatedAt] = useState<string | undefined>(undefined);
  const [history, setHistory] = useState<PaymentSettingsHistoryRow[]>([]);
  const [banner, setBanner] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/admin/payment-settings', { credentials: 'include' });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error || 'Could not load Super Admin UPI configuration.');
      const data = body as PaymentSettingsPayload;
      setUpiId(data.settings.upiId || '');
      setUpiPayeeName(data.settings.upiPayeeName || 'ELTNOY');
      setPaymentInstructions(data.settings.paymentInstructions || '');
      setIsActive(data.settings.isActive !== false);
      setQrImageUrl(data.settings.qrImageUrl ?? null);
      setUpdatedAt(data.settings.updatedAt);
      setHistory(Array.isArray(data.history) ? data.history : []);
    } catch (err) {
      setBanner({ tone: 'error', text: err instanceof Error ? err.message : 'Failed to load payment settings.' });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const handleSave = async (event: React.FormEvent) => {
    event.preventDefault();
    setSaving(true);
    setBanner(null);
    try {
      const res = await fetch('/api/admin/payment-settings', {
        method: 'PUT',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          upiId: upiId.trim(),
          upiPayeeName: upiPayeeName.trim(),
          paymentInstructions: paymentInstructions.trim(),
          isActive,
          qrImageUrl: qrImageUrl || null,
        }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error || 'Could not save payment settings.');
      setBanner({ tone: 'success', text: 'Super Admin UPI payment configuration saved and logged to history.' });
      await load();
    } catch (err) {
      setBanner({ tone: 'error', text: err instanceof Error ? err.message : 'Save failed.' });
    } finally {
      setSaving(false);
    }
  };

  const handleToggleStatus = async () => {
    setToggling(true);
    setBanner(null);
    try {
      const nextStatus = !isActive;
      const res = await fetch('/api/admin/payment-settings/status', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ isActive: nextStatus }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error || 'Could not update payment configuration status.');
      setIsActive(nextStatus);
      setBanner({
        tone: 'success',
        text: nextStatus
          ? 'Super Admin UPI payment configuration activated for verified institutes.'
          : 'Super Admin UPI payment configuration deactivated. Verified organisations will see it as inactive.',
      });
      await load();
    } catch (err) {
      setBanner({ tone: 'error', text: err instanceof Error ? err.message : 'Status update failed.' });
    } finally {
      setToggling(false);
    }
  };

  const handleQrUpload = (file: File | undefined) => {
    if (!file) return;
    if (!['image/png', 'image/jpeg'].includes(file.type)) {
      setBanner({ tone: 'error', text: 'Upload a PNG or JPG QR code image.' });
      return;
    }
    if (file.size > 350 * 1024) {
      setBanner({ tone: 'error', text: 'Custom QR image must be 350 KB or smaller.' });
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setQrImageUrl(reader.result);
        setBanner(null);
      }
    };
    reader.readAsDataURL(file);
  };

  const liveUpiUri = upiId.trim()
    ? buildUpiUri({ upiId: upiId.trim(), payeeName: upiPayeeName.trim() || 'ELTNOY', amountPaise: 0, note: 'ELTNOY Official Payment' })
    : '';

  return (
    <div className="space-y-5">
      <div className="bg-white rounded-2xl border border-purple-200 p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h3 className="text-base font-extrabold text-[#1E1038] flex items-center gap-2">
              <QrCode className="w-4 h-4 text-purple-700" />
              Super Admin Global UPI Payment Configuration
            </h3>
            <p className="text-xs text-slate-600 mt-0.5">
              Authorized organisations automatically receive this read-only UPI ID, QR code, and payment instructions after Super Admin verification.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <span className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-bold ${
              isActive
                ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                : 'border-rose-200 bg-rose-50 text-rose-800'
            }`}>
              <ShieldCheck className="w-3.5 h-3.5" />
              {isActive ? 'Active' : 'Inactive'}
            </span>
            <button
              type="button"
              disabled={toggling || loading}
              onClick={() => void handleToggleStatus()}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold border transition ${
                isActive
                  ? 'border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100'
                  : 'border-emerald-200 bg-emerald-600 text-white hover:bg-emerald-700'
              }`}
            >
              <Power className="w-3.5 h-3.5" />
              {toggling ? 'Updating…' : isActive ? 'Deactivate' : 'Activate'}
            </button>
            <button
              type="button"
              onClick={() => void load()}
              className="inline-flex items-center gap-1 rounded-xl border border-purple-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-purple-700 hover:bg-purple-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </div>

        {banner && (
          <div className={`rounded-xl px-3.5 py-2.5 text-xs font-semibold flex items-center gap-2 border ${
            banner.tone === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-rose-50 border-rose-200 text-rose-800'
          }`}>
            {banner.tone === 'success' ? <CheckCircle2 className="w-4 h-4 shrink-0" /> : <AlertCircle className="w-4 h-4 shrink-0" />}
            <span>{banner.text}</span>
          </div>
        )}

        <form onSubmit={handleSave} className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_260px]">
          <div className="space-y-3.5">
            <div className="grid gap-3.5 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Super Admin UPI ID <span className="text-rose-600">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={upiId}
                  onChange={(e) => setUpiId(e.target.value)}
                  placeholder="e.g. 8816876007@jio"
                  className="w-full rounded-xl border border-purple-200 px-3 py-2 text-xs font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Account / Merchant Display Name <span className="text-rose-600">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={upiPayeeName}
                  onChange={(e) => setUpiPayeeName(e.target.value)}
                  placeholder="e.g. ELTNOY"
                  className="w-full rounded-xl border border-purple-200 px-3 py-2 text-xs"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Payment Instructions (Shown to Verified Organisations)
              </label>
              <textarea
                rows={3}
                maxLength={2000}
                value={paymentInstructions}
                onChange={(e) => setPaymentInstructions(e.target.value)}
                placeholder="e.g. Pay examination fee via official ELTNOY UPI ID and keep the 12-digit UTR number ready for verification."
                className="w-full rounded-xl border border-purple-200 p-2.5 text-xs"
              />
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="submit"
                disabled={saving || loading}
                className="inline-flex items-center gap-1.5 rounded-xl bg-purple-600 hover:bg-purple-700 px-4 py-2 text-xs font-bold text-white disabled:opacity-50"
              >
                <Save className="w-3.5 h-3.5" />
                {saving ? 'Saving…' : 'Save UPI Configuration'}
              </button>
              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-purple-200 bg-purple-50 px-3 py-2 text-xs font-bold text-purple-800 hover:bg-purple-100">
                <Upload className="w-3.5 h-3.5" />
                {qrImageUrl ? 'Replace Custom QR' : 'Upload Custom QR Image'}
                <input
                  type="file"
                  accept="image/png,image/jpeg"
                  className="sr-only"
                  onChange={(e) => {
                    handleQrUpload(e.target.files?.[0]);
                    e.currentTarget.value = '';
                  }}
                />
              </label>
              {qrImageUrl && (
                <button
                  type="button"
                  onClick={() => setQrImageUrl(null)}
                  className="text-xs font-bold text-rose-700 hover:underline"
                >
                  Use Auto-Generated UPI QR
                </button>
              )}
              {updatedAt && (
                <span className="text-[11px] text-slate-400 ml-auto">Last updated: {fmtDateTime(updatedAt)}</span>
              )}
            </div>
          </div>

          <div className="rounded-xl border border-purple-100 bg-purple-50/40 p-4 flex flex-col items-center justify-center text-center space-y-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-purple-800">
              {qrImageUrl ? 'Custom Uploaded QR' : 'Auto-Generated UPI QR'}
            </span>
            {qrImageUrl ? (
              <img src={qrImageUrl} alt="Super Admin Custom UPI QR" className="w-40 h-40 rounded-xl border border-purple-200 bg-white p-2 object-contain" />
            ) : liveUpiUri ? (
              <div
                className="w-40 h-40 rounded-xl border border-purple-200 bg-white p-2 [&>svg]:w-full [&>svg]:h-full"
                dangerouslySetInnerHTML={{ __html: generateQrSvgMarkup(liveUpiUri, 3) }}
              />
            ) : (
              <div className="w-40 h-40 rounded-xl border border-dashed border-purple-300 bg-white flex items-center justify-center text-xs text-slate-400">
                Enter UPI ID
              </div>
            )}
            <p className="font-mono text-[11px] font-bold text-[#1E1038] break-all">{upiId || '—'}</p>
            <p className="text-[11px] text-slate-500">{upiPayeeName || 'ELTNOY'}</p>
          </div>
        </form>
      </div>

      {/* Configuration Update History */}
      <div className="bg-white rounded-2xl border border-purple-100 p-5 space-y-3">
        <h4 className="text-sm font-extrabold text-[#1E1038] flex items-center gap-1.5">
          <History className="w-4 h-4 text-purple-700" />
          UPI Configuration Update History
        </h4>
        {history.length === 0 ? (
          <p className="text-xs text-slate-500 rounded-xl border border-dashed border-purple-200 p-4 text-center">
            No configuration updates recorded yet.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-purple-100 text-slate-500">
                  <th className="py-2 pr-3">Action</th>
                  <th className="py-2 px-3">UPI ID</th>
                  <th className="py-2 px-3">Merchant Name</th>
                  <th className="py-2 px-3">Status</th>
                  <th className="py-2 px-3">Updated By</th>
                  <th className="py-2 pl-3 text-right">Timestamp</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-purple-50">
                {history.map((row) => (
                  <tr key={row.id}>
                    <td className="py-2 pr-3 font-bold capitalize text-purple-800">{row.action}</td>
                    <td className="py-2 px-3 font-mono">{row.upiId}</td>
                    <td className="py-2 px-3">{row.upiPayeeName}</td>
                    <td className="py-2 px-3">
                      <span className={`inline-block rounded-full px-2 py-0.5 text-[10px] font-bold border ${
                        row.isActive
                          ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                          : 'bg-rose-50 text-rose-700 border-rose-200'
                      }`}>
                        {row.isActive ? 'Active' : 'Inactive'}
                      </span>
                    </td>
                    <td className="py-2 px-3 text-slate-600">{row.updatedByName || row.updatedBy || 'Super Admin'}</td>
                    <td className="py-2 pl-3 text-right text-slate-500">{fmtDateTime(row.createdAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
