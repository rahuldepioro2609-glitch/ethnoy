// In-app notifications (portal_notifications): the signed-in account's own notifications only. No SMS or e-mail.
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Bell } from 'lucide-react';
import { apiRequest } from '../api';
import { dateTimeText } from '../utils/settingsView';

interface Item { id: string; kind: string; title: string; body: string; section: string; createdAt: string | null; read: boolean }

export const NotificationBell: React.FC<{ onOpenSection: (section: string) => void }> = ({ onOpenSection }) => {
  const [data, setData] = useState<{ unread: number; notifications: Item[] } | null>(null);
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const load = useCallback(() => { apiRequest<{ unread: number; notifications: Item[] }>('/api/notifications').then(setData).catch(() => undefined); }, []);
  useEffect(() => { load(); const timer = window.setInterval(load, 60_000); return () => window.clearInterval(timer); }, [load]);
  useEffect(() => {
    if (!open) return;
    const close = (event: MouseEvent) => { if (!ref.current?.contains(event.target as Node)) setOpen(false); };
    const esc = (event: KeyboardEvent) => { if (event.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', close); document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('mousedown', close); document.removeEventListener('keydown', esc); };
  }, [open]);
  const markRead = (ids?: string[]) => apiRequest('/api/notifications/read', { method: 'POST', body: JSON.stringify(ids ? { ids } : {}) }).then(load).catch(() => undefined);
  const unread = data?.unread ?? 0;
  return (
    <div className="relative" ref={ref}>
      <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} aria-label={unread ? `Notifications, ${unread} unread` : 'Notifications'} className="relative grid h-10 w-10 place-items-center rounded-full border border-slate-200 bg-white text-slate-700 hover:bg-slate-50">
        <Bell className="h-5 w-5" aria-hidden="true" />
        {unread > 0 && <span className="absolute -right-1 -top-1 grid h-5 min-w-5 place-items-center rounded-full bg-rose-600 px-1 text-[10px] font-black text-white" aria-hidden="true">{unread > 99 ? '99+' : unread}</span>}
      </button>
      {open && (
        <div role="dialog" aria-label="Notifications" className="absolute right-0 top-12 z-50 w-[min(92vw,360px)] overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
          <div className="flex items-center justify-between border-b border-slate-100 px-4 py-2.5"><p className="text-sm font-extrabold text-eltnoy-navy-800">Notifications</p>{unread > 0 && <button type="button" onClick={() => void markRead()} className="text-xs font-bold text-brand-700">Mark all read</button>}</div>
          {!data ? <p className="p-4 text-sm text-slate-500">Loading…</p> : data.notifications.length === 0 ? <p className="p-4 text-sm text-slate-500">No notifications yet.</p> : (
            <ul className="max-h-96 divide-y divide-slate-100 overflow-y-auto">{data.notifications.map((n) => (
              <li key={n.id}><button type="button" onClick={() => { void markRead([n.id]); setOpen(false); if (n.section) onOpenSection(n.section); }} className={`block w-full px-4 py-3 text-left hover:bg-brand-50/40 ${n.read ? '' : 'bg-brand-50/60'}`}>
                <span className="flex items-start gap-2">{!n.read && <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-brand-600" aria-label="Unread" />}<span className="min-w-0"><span className="block text-sm font-bold text-slate-900">{n.title}</span>{n.body && <span className="block text-xs text-slate-600">{n.body}</span>}<span className="block text-[11px] text-slate-400">{dateTimeText(n.createdAt)}</span></span></span>
              </button></li>
            ))}</ul>
          )}
        </div>
      )}
    </div>
  );
};
