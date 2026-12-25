// Question import requests. The body is the file itself (CSV text or an .xlsx workbook), so this uses fetch
// directly: apiRequest would send JSON and drop the per-row problems the server returns with a refusal.
import type { ImportIssue } from '../../../utils/questionImport';
import { importRequestPath, type ImportSource } from '../../../utils/questionBankView';

export interface ImportCheckReply { total: number; valid: number; issueCount: number; issues: ImportIssue[]; preview: Array<{ row: number; subject: string; questionType: string; difficulty: string; text: string }> }
export interface ImportSaveReply { imported: number; status: 'draft' | 'in_review'; import: { id: string } }
export type ImportReply<T> = { ok: true; data: T } | { ok: false; status: number; error: string; code?: string; issues?: ImportIssue[]; issueCount?: number };

const XLSX = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

export async function sendImport<T>(p: { mode: 'check' | 'save'; source: ImportSource; fileName?: string; submit?: boolean }, body: Blob): Promise<ImportReply<T>> {
  try {
    const response = await fetch(importRequestPath(p), {
      method: 'POST', credentials: 'same-origin', body,
      headers: { 'Content-Type': p.source === 'xlsx' ? XLSX : 'text/csv' },
    });
    const data = await response.json().catch(() => ({})) as Record<string, unknown>;
    if (response.ok) return { ok: true, data: data as T };
    return {
      ok: false, status: response.status, error: typeof data.error === 'string' ? data.error : `Request failed (${response.status}).`,
      code: typeof data.code === 'string' ? data.code : undefined,
      issues: Array.isArray(data.issues) ? data.issues as ImportIssue[] : undefined,
      issueCount: typeof data.issueCount === 'number' ? data.issueCount : undefined,
    };
  } catch {
    return { ok: false, status: 0, error: 'The server could not be reached. Check your connection and try again.' };
  }
}

/** Hands the viewer a file to save. */
export function saveFile(content: Blob | string, name: string, type = 'text/csv;charset=utf-8'): void {
  const blob = typeof content === 'string' ? new Blob([`﻿${content}`], { type }) : content;
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function downloadTemplate(): Promise<string | null> {
  try {
    const response = await fetch('/api/center/questions/import-template', { credentials: 'same-origin' });
    if (!response.ok) return `The template could not be downloaded (${response.status}).`;
    saveFile(await response.blob(), 'eltnoy-question-import-template.xlsx');
    return null;
  } catch {
    return 'The template could not be downloaded. Check your connection and try again.';
  }
}
