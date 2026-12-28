import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  CalendarClock,
  CheckCircle2,
  ExternalLink,
  RefreshCw,
  XCircle,
} from 'lucide-react';
import {
  bookPlacementInterviewSlot,
  cancelBookedInterviewSlot,
  fetchPlacementDriveSlots,
  fetchPublishedPlacementDrives,
  formatBalaTalentError,
  type BalaTalentInterviewSlot,
  type BalaTalentPlacementDrive,
} from './api';

function formatWindow(startIso: string, endIso: string): string {
  const start = new Date(startIso);
  const end = new Date(endIso);
  if (!Number.isFinite(start.getTime()) || !Number.isFinite(end.getTime())) {
    return `${startIso} – ${endIso}`;
  }
  const datePart = start.toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'short',
    day: '2-digit',
  });
  const startTime = start.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });
  const endTime = end.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });
  return `${datePart}, ${startTime} – ${endTime}`;
}

export function PlacementDrivesPanel() {
  const [drives, setDrives] = useState<BalaTalentPlacementDrive[]>([]);
  const [selectedDriveId, setSelectedDriveId] = useState<string | null>(null);
  const [slots, setSlots] = useState<BalaTalentInterviewSlot[]>([]);
  const [loadingDrives, setLoadingDrives] = useState(true);
  const [loadingSlots, setLoadingSlots] = useState(false);
  const [busySlotId, setBusySlotId] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<{ kind: 'success' | 'error'; text: string } | null>(null);

  const loadDrives = useCallback(async () => {
    setLoadingDrives(true);
    setStatusMessage(null);
    try {
      const { drives: nextDrives } = await fetchPublishedPlacementDrives();
      setDrives(nextDrives);
      setSelectedDriveId((prev) => (prev && nextDrives.some((d) => d.id === prev) ? prev : nextDrives[0]?.id ?? null));
    } catch (error) {
      setStatusMessage({ kind: 'error', text: formatBalaTalentError(error) });
    } finally {
      setLoadingDrives(false);
    }
  }, []);

  const loadSlots = useCallback(async (driveId: string | null) => {
    if (!driveId) {
      setSlots([]);
      return;
    }
    setLoadingSlots(true);
    try {
      const { slots: nextSlots } = await fetchPlacementDriveSlots(driveId);
      setSlots(nextSlots);
    } catch (error) {
      setStatusMessage({ kind: 'error', text: formatBalaTalentError(error) });
    } finally {
      setLoadingSlots(false);
    }
  }, []);

  useEffect(() => {
    void loadDrives();
  }, [loadDrives]);

  useEffect(() => {
    void loadSlots(selectedDriveId);
  }, [loadSlots, selectedDriveId]);

  const handleBook = async (driveId: string, slotId: string) => {
    setBusySlotId(slotId);
    setStatusMessage(null);
    try {
      const { slot } = await bookPlacementInterviewSlot(driveId, slotId);
      setSlots((prev) => prev.map((s) => (s.id === slot.id ? slot : s)));
      setStatusMessage({
        kind: 'success',
        text: `Booked interview slot for ${formatWindow(slot.startsAt, slot.endsAt)}.`,
      });
    } catch (error) {
      setStatusMessage({ kind: 'error', text: formatBalaTalentError(error) });
      void loadSlots(driveId);
    } finally {
      setBusySlotId(null);
    }
  };

  const handleCancel = async (slotId: string) => {
    setBusySlotId(slotId);
    setStatusMessage(null);
    try {
      const { slot } = await cancelBookedInterviewSlot(slotId);
      setSlots((prev) => prev.map((s) => (s.id === slot.id ? slot : s)));
      setStatusMessage({
        kind: 'success',
        text: 'Interview slot booking cancelled and returned to open availability.',
      });
    } catch (error) {
      setStatusMessage({ kind: 'error', text: formatBalaTalentError(error) });
    } finally {
      setBusySlotId(null);
    }
  };

  const selectedDrive = drives.find((d) => d.id === selectedDriveId) ?? null;

  return (
    <section aria-labelledby="bt-drives-heading" className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
        <div className="flex items-center gap-2.5">
          <span className="grid h-9 w-9 place-items-center rounded-lg bg-sky-100 text-sky-700">
            <CalendarClock className="h-5 w-5" />
          </span>
          <div>
            <h3 id="bt-drives-heading" className="text-sm font-black text-eltnoy-navy-800">
              Placement-Cell Drives &amp; Interview Slots (18+)
            </h3>
            <p className="text-xs text-slate-500">
              Book an open slot for published institution or platform placement drives.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => void loadDrives()}
          disabled={loadingDrives}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loadingDrives ? 'animate-spin' : ''}`} /> Refresh
        </button>
      </div>

      {statusMessage && (
        <div
          role={statusMessage.kind === 'error' ? 'alert' : 'status'}
          className={`flex items-start gap-2 rounded-xl border px-3.5 py-2.5 text-xs font-medium ${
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

      {loadingDrives ? (
        <p role="status" className="text-xs text-slate-500">Loading published placement drives…</p>
      ) : drives.length === 0 ? (
        <p className="rounded-xl border border-dashed border-slate-200 bg-slate-50 p-6 text-center text-xs text-slate-500">
          No published placement drives are currently scheduled in your scope.
        </p>
      ) : (
        <div className="grid gap-4 lg:grid-cols-12">
          <div className="space-y-2 lg:col-span-5">
            {drives.map((drive) => (
              <button
                key={drive.id}
                type="button"
                onClick={() => setSelectedDriveId(drive.id)}
                className={`w-full rounded-xl border p-3.5 text-left text-xs transition ${
                  drive.id === selectedDriveId
                    ? 'border-brand-600 bg-brand-50/50'
                    : 'border-slate-200 bg-slate-50/60 hover:bg-slate-100'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-slate-800">{drive.title}</span>
                  <span className="rounded-full bg-white px-2 py-0.5 text-[10px] font-bold uppercase text-slate-600 border border-slate-200">
                    {drive.mode}
                  </span>
                </div>
                <p className="mt-1 text-[11px] font-semibold text-slate-600">{drive.organizationName}</p>
                <p className="mt-0.5 text-[11px] text-slate-500">{formatWindow(drive.startsAt, drive.endsAt)}</p>
              </button>
            ))}
          </div>

          <div className="space-y-3 lg:col-span-7">
            {selectedDrive && (
              <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-4 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h4 className="text-sm font-black text-eltnoy-navy-800">{selectedDrive.title}</h4>
                    <p className="text-xs text-slate-600">
                      {selectedDrive.organizationName} • {selectedDrive.mode.toUpperCase()}
                      {selectedDrive.venueOrLinkLabel ? ` • ${selectedDrive.venueOrLinkLabel}` : ''}
                    </p>
                  </div>
                  {selectedDrive.meetingUrl && (
                    <a
                      href={selectedDrive.meetingUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 rounded-lg border border-sky-300 bg-white px-3 py-1.5 text-[11px] font-bold text-sky-800 hover:bg-sky-50"
                    >
                      Join Link <ExternalLink className="h-3 w-3" />
                    </a>
                  )}
                </div>
                {selectedDrive.description && (
                  <p className="text-xs leading-5 text-slate-600">{selectedDrive.description}</p>
                )}
              </div>
            )}

            <div className="space-y-2">
              <h4 className="text-xs font-black uppercase tracking-wider text-slate-500">
                Available &amp; Booked Slots ({slots.length})
              </h4>
              {loadingSlots ? (
                <p role="status" className="text-xs text-slate-500">Loading interview slots…</p>
              ) : slots.length === 0 ? (
                <p className="rounded-xl border border-dashed border-slate-200 bg-slate-50 p-4 text-center text-xs text-slate-500">
                  No open interview slots have been published for this drive yet.
                </p>
              ) : (
                <ul className="space-y-2">
                  {slots.map((slot) => {
                    const isBookedByMe = slot.status === 'booked' && slot.bookedByUserId !== null;
                    const busy = busySlotId === slot.id;
                    return (
                      <li
                        key={slot.id}
                        className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 text-xs"
                      >
                        <div>
                          <p className="font-bold text-slate-800">{formatWindow(slot.startsAt, slot.endsAt)}</p>
                          <p className="mt-0.5 text-[11px] text-slate-500">
                            Status:{' '}
                            <span className={isBookedByMe ? 'font-bold text-emerald-700' : 'font-semibold text-slate-700'}>
                              {isBookedByMe ? 'Booked by you' : slot.status}
                            </span>
                          </p>
                        </div>
                        {isBookedByMe ? (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void handleCancel(slot.id)}
                            className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-red-50 px-3 py-1.5 text-[11px] font-bold text-red-700 hover:bg-red-100 disabled:opacity-50"
                          >
                            <XCircle className="h-3.5 w-3.5" />
                            {busy ? 'Cancelling…' : 'Cancel Booking'}
                          </button>
                        ) : slot.status === 'open' && selectedDrive ? (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void handleBook(selectedDrive.id, slot.id)}
                            className="rounded-lg bg-brand-700 px-3.5 py-1.5 text-[11px] font-bold text-white hover:bg-brand-600 disabled:opacity-50"
                          >
                            {busy ? 'Booking…' : 'Book Slot'}
                          </button>
                        ) : null}
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
