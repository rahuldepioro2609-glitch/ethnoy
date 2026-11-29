// Institute Workspace → Settings & Support. Replaces the earlier single card (document list + support e-mail).
// Every figure, status and certificate comes from the server; nothing here is sample data.
import React, { useCallback, useState } from 'react';
import { BadgeCheck, FileText, Headphones, IdCard, RefreshCw, ShieldCheck } from 'lucide-react';
import { ErrorBox, Skeleton } from '../finance/parts';
import { useWorkspaceResource } from '../useWorkspaceResource';
import { ComplianceTab, DocumentsTab, IdentityTab, VerificationTab } from './SettingsTabs';
import { SupportTab } from './SupportTab';
import type { SettingsOverview } from './settingsApi';

type Tab = 'documents' | 'verification' | 'identity' | 'compliance' | 'support';
const TABS: ReadonlyArray<[Tab, string, React.ReactNode]> = [
  ['documents', 'Institute Documents', <FileText key="d" className="h-4 w-4" aria-hidden="true" />],
  ['verification', 'Verification & Certificates', <BadgeCheck key="v" className="h-4 w-4" aria-hidden="true" />],
  ['identity', 'Identity & Registration', <IdCard key="i" className="h-4 w-4" aria-hidden="true" />],
  ['compliance', 'Compliance & Approvals', <ShieldCheck key="c" className="h-4 w-4" aria-hidden="true" />],
  ['support', 'Support & Help', <Headphones key="s" className="h-4 w-4" aria-hidden="true" />],
];

export const SettingsSupportSection: React.FC<{ initialTab?: Tab }> = ({ initialTab = 'documents' }) => {
  const [tab, setTab] = useState<Tab>(initialTab);
  const overview = useWorkspaceResource<SettingsOverview>('/api/center/settings/overview');
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null);
  const notify = { ok: (text: string) => setNotice({ ok: true, text }), fail: (text: string) => setNotice({ ok: false, text }) };
  const changed = useCallback((text: string) => { setNotice({ ok: true, text }); overview.reload(); }, [overview]);
  const data = overview.state.status === 'success' ? overview.state.data : null;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-sm text-slate-600">Manage your institute verification documents, official records and get support from ELTNOY.</p>
        </div>
        <button type="button" onClick={() => { setNotice(null); overview.reload(); }} className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-bold text-slate-700"><RefreshCw className="h-4 w-4" aria-hidden="true" />Refresh</button>
      </div>

      <div role="tablist" aria-label="Settings sections" className="flex gap-1 overflow-x-auto border-b border-slate-200">
        {TABS.map(([key, label, icon]) => (
          <button key={key} type="button" role="tab" aria-selected={tab === key} onClick={() => { setTab(key); setNotice(null); }} className={`inline-flex shrink-0 items-center gap-1.5 border-b-2 px-3 py-2.5 text-sm font-semibold ${tab === key ? 'border-brand-600 text-brand-800' : 'border-transparent text-slate-600 hover:text-slate-900'}`}>{icon}{label}</button>
        ))}
      </div>

      {notice && <p role={notice.ok ? 'status' : 'alert'} className={`rounded-xl border p-3 text-sm ${notice.ok ? 'border-emerald-200 bg-emerald-50 text-emerald-900' : 'border-rose-200 bg-rose-50 text-rose-900'}`}>{notice.text}</p>}
      {overview.state.status === 'error' && tab !== 'support' && <ErrorBox message={`Settings could not be loaded: ${overview.state.message}`} onRetry={overview.reload} />}
      {overview.state.status === 'loading' && tab !== 'support' && <Skeleton rows={6} label="Loading settings" />}

      {data && tab === 'documents' && <DocumentsTab data={data} onChanged={changed} notify={notify} />}
      {data && tab === 'verification' && <VerificationTab data={data} notify={notify} />}
      {data && tab === 'identity' && <IdentityTab data={data} onChanged={changed} notify={notify} />}
      {data && tab === 'compliance' && <ComplianceTab data={data} notify={notify} />}
      {tab === 'support' && <SupportTab attachmentsEnabled={data?.uploads.attachmentsEnabled ?? false} notify={notify} />}
    </div>
  );
};
