import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  CalendarPlus,
  CheckCircle2,
  Plus,
  RefreshCw,
} from 'lucide-react';
import {
  DRIVE_MODES,
  formatBalaTalentError,
  type BalaTalentPlacementDrive,
  type DriveMode,
  type DriveStatus,
} from './api';
import {
  createInstitutionInterviewSlot,
  createInstitutionPlacementDrive,
  fetchInstitutionPlacementDrives,
  updateInstitutionPlacementDriveStatus,
} from './authoringApi';

function toIsoFromLocal(value: string): string {
  const parsed = new Date(value);
  return Number.isFinite(parsed.getTime()) ? parsed.toISOString() : '';
}

function formatWindow(startIso: string, endIso: string): string {
  const s = new Date(startIso);
  const e = new Date(endIso);
  if (!Number.isFinite(s.getTime()) || !Number.isFinite(e.getTime())) return `${startIso} – ${endIso}`;
  return `${s.toLocaleString(undefined, { month: 'short', day: '2-digit', hour: '2-digit', minute: '2-digit' })} – ${e.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })}`;
}

export function InstitutionDrivesPanel() {
  const [drives, setDrives] = useState<BalaTalentPlacementDrive[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusMessage, setStatusMessage] = useState<{ kind: 'success' | 'error'; text: string } | null>(null);

  // Create drive form
  const [title, setTitle] = useState('');
  const [organizationName, setOrganizationName] = useState('');
  const [mode, setMode] = useState<DriveMode>('online');
  const [venueOrLinkLabel, setVenueOrLinkLabel] = useState('');
  const [meetingUrl, setMeetingUrl] = useState('');
  const [description, setDescription] = useState('');
  const [startsAt, setStartsAt] = useState('');
  const [endsAt, setEndsAt] = useState('');
  const [creatingDrive, setCreatingDrive] = useState(false);

  // Per-drive slot form
  const [slotDriveId, setSlotDriveId] = useState<string | null>(null);
  const [slotStart, setSlotStart] = useState('');
  const [slotEnd, setSlotEnd] = useState('');
  const [creatingSlot, setCreatingSlot] = useState(false);

  const loadDrives = useCallback(async () => {
    setLoading(true);
    try {
      const { drives: next } = await fetchInstitutionPlacementDrives();
      setDrives(next);
    } catch (error) {
      setStatusMessage({ kind: 'error', text: formatBalaTalentError(error) });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadDrives();
  }, [loadDrives]);

  const handleCreateDrive = async (e: React.FormEvent) => {
    e.preventDefault();
    const startIso = toIsoFromLocal(startsAt);
    const endIso = toIsoFromLocal(endsAt);
    if (!startIso || !endIso) {
      setStatusMessage({ kind: 'error', text: 'Enter valid start and end date/times.' });
      return;
    }
    setCreatingDrive(true);
    setStatusMessage(null);
    try {
      const { drive } = await createInstitutionPlacementDrive({
        title: title.trim(),
        organizationName: organizationName.trim(),
        description: description.trim(),
        mode,
        venueOrLinkLabel: venueOrLinkLabel.trim(),
        meetingUrl: meetingUrl.trim() || null,
        startsAt: startIso,
        endsAt: endIso,
      });
      setDrives((prev) => [drive, ...prev]);
      setTitle('');
      setOrganizationName('');
      setVenueOrLinkLabel('');
      setMeetingUrl('');
      setDescription('');
      setStartsAt('');
      setEndsAt('');
      setStatusMessage({ kind: 'success', text: `Created draft placement drive "${drive.title}".` });
    } catch (error) {
      setStatusMessage({ kind: 'error', text: formatBalaTalentError(error) });
    } finally {
      setCreatingDrive(false);
    }
  };

  const handleStatusChange = async (driveId: string, nextStatus: DriveStatus) => {
    setStatusMessage(null);
    try {
      const { drive } = await updateInstitutionPlacementDriveStatus(driveId, nextStatus);
      setDrives((prev) => prev.map((d) => (d.id === drive.id ? drive : d)));
      setStatusMessage({ kind: 'success', text: `Updated "${drive.title}" status to ${drive.status}.` });
    } catch (error) {
      setStatusMessage({ kind: 'error', text: formatBalaTalentError(error) });
    }
  };

  const handleAddSlot = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!slotDriveId) return;
    const startIso = toIsoFromLocal(slotStart);
    const endIso = toIsoFromLocal(slotEnd);
    if (!startIso || !endIso) {
      setStatusMessage({ kind: 'error', text: 'Enter valid slot start and end date/times.' });
      return;
    }
    setCreatingSlot(true);
    setStatusMessage(null);
    try {
      await createInstitutionInterviewSlot(slotDriveId, { startsAt: startIso, endsAt: endIso });
      setSlotStart('');
      setSlotEnd('');
      setSlotDriveId(null);
      setStatusMessage({ kind: 'success', text: 'Added open interview slot to the drive.' });
    } catch (error) {
      setStatusMessage({ kind: 'error', text: formatBalaTalentError(error) });
    } finally {
      setCreatingSlot(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-black text-slate-900">Placement-Cell Drives &amp; Interview Slots (18+)</h2>
          <p className="text-xs text-slate-500">
            Create institution-scoped placement drives and publish open interview slots for opted-in 18+ learners.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void loadDrives()}
          disabled={loading}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} /> Refresh
        </button>
      </div>

      {statusMessage && (
        <div
          role={statusMessage.kind === 'error' ? 'alert' : 'status'}
          className={`flex items-start gap-2 rounded-xl border px-4 py-3 text-xs font-medium ${
            statusMessage.kind === 'success'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
              : 'border-red-200 bg-red-50 text-red-900'
          }`}
        >
          {statusMessage.kind === 'success' ? (
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
          ) : (
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
          )}
          <span>{statusMessage.text}</span>
        </div>
      )}

      <form onSubmit={(e) => void handleCreateDrive(e)} className="grid gap-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:grid-cols-6">
        <div className="sm:col-span-6 flex items-center gap-2 border-b border-slate-100 pb-2">
          <CalendarPlus className="h-4 w-4 text-indigo-700" />
          <h3 className="text-sm font-black text-slate-800">Create New Placement Drive</h3>
        </div>
        <div className="sm:col-span-2">
          <label htmlFor="inst-drv-title" className="block text-[11px] font-bold text-slate-700">Drive Title</label>
          <input id="inst-drv-title" type="text" required minLength={2} maxLength={160} value={title} onChange={(e) => setTitle(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs" placeholder="Campus Hiring Drive 2026" />
        </div>
        <div className="sm:col-span-2">
          <label htmlFor="inst-drv-org" className="block text-[11px] font-bold text-slate-700">Organization</label>
          <input id="inst-drv-org" type="text" required minLength={2} maxLength={160} value={organizationName} onChange={(e) => setOrganizationName(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs" placeholder="Employer / Partner Name" />
        </div>
        <div className="sm:col-span-2">
          <label htmlFor="inst-drv-mode" className="block text-[11px] font-bold text-slate-700">Mode</label>
          <select id="inst-drv-mode" value={mode} onChange={(e) => setMode(e.target.value as DriveMode)} className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs">
            {DRIVE_MODES.map((m) => (
              <option key={m} value={m}>{m.toUpperCase()}</option>
            ))}
          </select>
        </div>
        <div className="sm:col-span-3">
          <label htmlFor="inst-drv-start" className="block text-[11px] font-bold text-slate-700">Drive Start</label>
          <input id="inst-drv-start" type="datetime-local" required value={startsAt} onChange={(e) => setStartsAt(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs" />
        </div>
        <div className="sm:col-span-3">
          <label htmlFor="inst-drv-end" className="block text-[11px] font-bold text-slate-700">Drive End</label>
          <input id="inst-drv-end" type="datetime-local" required value={endsAt} onChange={(e) => setEndsAt(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs" />
        </div>
        <div className="sm:col-span-3">
          <label htmlFor="inst-drv-venue" className="block text-[11px] font-bold text-slate-700">Venue / Room Label</label>
          <input id="inst-drv-venue" type="text" maxLength={200} value={venueOrLinkLabel} onChange={(e) => setVenueOrLinkLabel(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs" placeholder="Seminar Hall B / Online Room" />
        </div>
        <div className="sm:col-span-3">
          <label htmlFor="inst-drv-url" className="block text-[11px] font-bold text-slate-700">Optional HTTPS Meeting URL</label>
          <input id="inst-drv-url" type="url" maxLength={500} value={meetingUrl} onChange={(e) => setMeetingUrl(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs" placeholder="https://..." />
        </div>
        <div className="sm:col-span-6">
          <label htmlFor="inst-drv-desc" className="block text-[11px] font-bold text-slate-700">Description</label>
          <textarea id="inst-drv-desc" rows={2} maxLength={2000} value={description} onChange={(e) => setDescription(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs" placeholder="Eligibility notes and schedule summary…" />
        </div>
        <div className="sm:col-span-6 flex justify-end">
          <button type="submit" disabled={creatingDrive} className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-700 px-4 py-2 text-xs font-bold text-white hover:bg-indigo-800 disabled:opacity-50">
            <Plus className="h-3.5 w-3.5" /> {creatingDrive ? 'Creating…' : 'Create Draft Drive'}
          </button>
        </div>
      </form>

      {loading ? (
        <p role="status" className="text-xs text-slate-500">Loading institution placement drives…</p>
      ) : drives.length === 0 ? (
        <p className="rounded-xl border border-dashed border-slate-200 bg-white p-6 text-center text-xs text-slate-500">
          No placement drives created yet.
        </p>
      ) : (
        <div className="space-y-3">
          {drives.map((drive) => (
            <article key={drive.id} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-3">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-sm font-black text-slate-900">{drive.title}</h3>
                    <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[10px] font-bold uppercase text-slate-700">
                      {drive.status}
                    </span>
                    <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 text-[10px] font-bold uppercase text-indigo-700">
                      {drive.mode}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-slate-600">
                    {drive.organizationName} • {formatWindow(drive.startsAt, drive.endsAt)}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  {drive.status !== 'archived' && (
                    <button
                      type="button"
                      onClick={() => setSlotDriveId(slotDriveId === drive.id ? null : drive.id)}
                      className="rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-[11px] font-bold text-indigo-800 hover:bg-indigo-100"
                    >
                      + Add Slot
                    </button>
                  )}
                  {drive.status === 'draft' && (
                    <button type="button" onClick={() => void handleStatusChange(drive.id, 'published')} className="rounded-lg bg-emerald-700 px-3 py-1.5 text-[11px] font-bold text-white hover:bg-emerald-800">
                      Publish
                    </button>
                  )}
                  {drive.status === 'published' && (
                    <button type="button" onClick={() => void handleStatusChange(drive.id, 'closed')} className="rounded-lg bg-amber-600 px-3 py-1.5 text-[11px] font-bold text-white hover:bg-amber-700">
                      Close
                    </button>
                  )}
                  {drive.status !== 'archived' && (
                    <button type="button" onClick={() => void handleStatusChange(drive.id, 'archived')} className="rounded-lg border border-slate-300 px-3 py-1.5 text-[11px] font-bold text-slate-700 hover:bg-slate-50">
                      Archive
                    </button>
                  )}
                </div>
              </div>

              {slotDriveId === drive.id && (
                <form onSubmit={(e) => void handleAddSlot(e)} className="grid gap-2.5 rounded-xl border border-indigo-100 bg-indigo-50/40 p-3 sm:grid-cols-5">
                  <div className="sm:col-span-2">
                    <label htmlFor={`slot-s-${drive.id}`} className="block text-[11px] font-bold text-slate-700">Slot Start</label>
                    <input id={`slot-s-${drive.id}`} type="datetime-local" required value={slotStart} onChange={(e) => setSlotStart(e.target.value)} className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs" />
                  </div>
                  <div className="sm:col-span-2">
                    <label htmlFor={`slot-e-${drive.id}`} className="block text-[11px] font-bold text-slate-700">Slot End</label>
                    <input id={`slot-e-${drive.id}`} type="datetime-local" required value={slotEnd} onChange={(e) => setSlotEnd(e.target.value)} className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs" />
                  </div>
                  <div className="flex items-end">
                    <button type="submit" disabled={creatingSlot} className="w-full rounded-md bg-indigo-700 px-3 py-1.5 text-xs font-bold text-white hover:bg-indigo-800 disabled:opacity-50">
                      {creatingSlot ? 'Adding…' : 'Save Slot'}
                    </button>
                  </div>
                </form>
              )}
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
