// "Add to question set" for selected approved questions (POST /api/center/question-sets/:id/questions). Lists the
// Institute's active sets when opened; the server adds all chosen questions or none.
import React, { useState } from 'react';
import { ApiError, apiRequest } from '../../../api';
import { questionSetListPath, type QuestionSetSummary } from '../../../utils/questionBankView';
import { selectClass } from '../finance/parts';
import { sendWorkspaceWrite } from '../useWorkspaceResource';

export const AddToSet: React.FC<{ questionIds: string[]; onDone: (message: string) => void; onError: (message: string) => void }> = ({ questionIds, onDone, onError }) => {
  const [sets, setSets] = useState<QuestionSetSummary[] | null>(null);
  const [open, setOpen] = useState(false);
  const [choice, setChoice] = useState('');
  const [busy, setBusy] = useState(false);

  const start = async () => {
    setOpen(true);
    try {
      const data = await apiRequest<{ sets: QuestionSetSummary[] }>(questionSetListPath({ status: 'active', pageSize: 50 }));
      setSets(data.sets);
      setChoice(data.sets[0]?.id ?? '');
    } catch (error) {
      setOpen(false);
      onError(error instanceof ApiError || error instanceof Error ? error.message : 'Question sets could not be loaded.');
    }
  };
  const add = async () => {
    setBusy(true);
    try {
      const result = await sendWorkspaceWrite<{ added: number; alreadyInSet: number; set: { name: string } }>(`/api/center/question-sets/${encodeURIComponent(choice)}/questions`, 'POST', { questionIds });
      const name = sets?.find((item) => item.id === choice)?.name ?? result.set.name;
      onDone(`${result.added} question${result.added === 1 ? '' : 's'} added to “${name}”${result.alreadyInSet ? ` (${result.alreadyInSet} already there)` : ''}.`);
      setOpen(false);
    } catch (error) {
      onError(error instanceof ApiError || error instanceof Error ? error.message : 'The questions could not be added.');
    } finally {
      setBusy(false);
    }
  };

  if (!open) return <button type="button" onClick={() => void start()} className="rounded-lg border border-emerald-600 bg-white px-3 py-1.5 text-xs font-bold text-emerald-800">Add to question set</button>;
  if (!sets) return <span role="status" className="text-xs text-slate-600">Loading sets…</span>;
  if (sets.length === 0) return <span className="text-xs text-slate-700">No active question sets. Create one in the Question sets tab. <button type="button" onClick={() => setOpen(false)} className="underline">Close</button></span>;
  return (
    <span className="flex flex-wrap items-center gap-2">
      <label className="sr-only" htmlFor="qb-add-to-set">Question set</label>
      <select id="qb-add-to-set" className={`${selectClass} w-auto py-1 text-xs`} value={choice} onChange={(event) => setChoice(event.target.value)}>
        {sets.map((item) => <option key={item.id} value={item.id}>{item.name} ({item.set_code})</option>)}
      </select>
      <button type="button" disabled={busy || !choice} onClick={() => void add()} className="rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-bold text-white disabled:opacity-50">{busy ? 'Adding…' : 'Add'}</button>
      <button type="button" onClick={() => setOpen(false)} className="text-xs underline">Cancel</button>
    </span>
  );
};
