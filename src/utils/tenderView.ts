// Tender to Question Paper: pure helpers (no React). The server (server/instituteWorkspace.ts, /api/center/tenders)
// is the authority for every rule; these build requests, derive the workflow from stored data and format values.

export type TenderStatus = 'draft' | 'open' | 'closed' | 'cancelled';
export type QuestionType = 'mcq' | 'multi_select' | 'true_false' | 'descriptive';

export const TENDER_LANGUAGES = ['English', 'Hindi', 'Assamese', 'Bengali', 'Gujarati', 'Kannada', 'Malayalam', 'Marathi', 'Odia', 'Punjabi', 'Tamil', 'Telugu', 'Urdu'] as const;

export const TENDER_STATUS_LABEL: Readonly<Record<TenderStatus, string>> = Object.freeze({
  draft: 'Draft', open: 'Open for questions', closed: 'Closed', cancelled: 'Cancelled',
});
export const TENDER_STATUS_TONE: Readonly<Record<TenderStatus, 'slate' | 'blue' | 'amber' | 'red'>> = Object.freeze({
  draft: 'slate', open: 'blue', closed: 'amber', cancelled: 'red',
});

export interface TenderSummary {
  status: TenderStatus; required_count: number; approved: number; paper_versions: number; finalized: boolean;
}

/**
 * The tender's progress, derived from stored data only. The last step (ELTNOY review) is not available until
 * decision F-5, so it is never shown as done.
 */
export function workflowSteps(t: TenderSummary): Array<{ key: string; label: string; state: 'done' | 'current' | 'todo' | 'blocked' }> {
  const reached = [
    true,
    t.status !== 'draft',
    t.approved >= t.required_count,
    t.paper_versions > 0,
    t.finalized,
  ];
  const labels = ['Tender created', 'Open for questions', 'Questions approved', 'Paper generated', 'Paper finalized'];
  const firstOpen = reached.findIndex((value) => !value);
  const steps = labels.map((label, index) => ({
    key: label, label,
    state: reached[index] ? 'done' as const : index === firstOpen && t.status !== 'cancelled' ? 'current' as const : 'todo' as const,
  }));
  return [...steps, { key: 'eltnoy', label: 'ELTNOY review (F-5)', state: 'blocked' as const }];
}

/** "2026-11-30T18:29" (the value of a datetime-local input, read as India time) → ISO with +05:30. */
export function istInputToIso(value: string): string | null {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)) return null;
  const time = Date.parse(`${value}:00+05:30`);
  return Number.isFinite(time) ? new Date(time).toISOString() : null;
}

/** ISO → "2026-11-30T23:59" in India time, for a datetime-local input. */
export function isoToIstInput(value: unknown): string {
  const time = typeof value === 'string' || value instanceof Date ? new Date(value).getTime() : Number.NaN;
  if (!Number.isFinite(time)) return '';
  return new Date(time + 5.5 * 3_600_000).toISOString().slice(0, 16);
}

/** "30/11/2026, 11:59 PM IST". */
export function istDeadline(value: unknown): string {
  const time = typeof value === 'string' || value instanceof Date ? new Date(value).getTime() : Number.NaN;
  if (!Number.isFinite(time)) return '—';
  return `${new Date(time).toLocaleString('en-GB', { timeZone: 'Asia/Kolkata', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: true }).replace(/am|pm/, (match) => match.toUpperCase())} IST`;
}

export interface TenderForm {
  examId: string; subject: string; questionType: QuestionType; easyCount: string; mediumCount: string; hardCount: string;
  marksPerQuestion: string; negativeMarks: string; deadline: string; topics: string; instructions: string; languages: string[]; setterRequirements: string;
}

export const EMPTY_TENDER_FORM: TenderForm = Object.freeze({
  examId: '', subject: '', questionType: 'mcq', easyCount: '0', mediumCount: '0', hardCount: '0', marksPerQuestion: '1', negativeMarks: '0',
  deadline: '', topics: '', instructions: '', languages: ['English'], setterRequirements: '',
}) as TenderForm;

const int = (value: string) => (/^\d+$/.test(value.trim()) ? Number(value) : Number.NaN);

/** Problems to fix before sending (the server checks again). */
export function tenderFormIssues(form: TenderForm, editing: boolean, now = Date.now()): string[] {
  const issues: string[] = [];
  if (!editing && !form.examId) issues.push('Choose the examination.');
  if (form.subject.trim().length < 2) issues.push('Enter the subject.');
  const counts = [form.easyCount, form.mediumCount, form.hardCount].map(int);
  if (counts.some((value) => !Number.isInteger(value) || value < 0)) issues.push('Question counts must be whole numbers.');
  else if (counts.reduce((sum, value) => sum + value, 0) < 1) issues.push('Ask for at least one question.');
  else if (counts.reduce((sum, value) => sum + value, 0) > 1000) issues.push('A tender can ask for at most 1,000 questions.');
  const marks = Number(form.marksPerQuestion);
  const negative = Number(form.negativeMarks);
  if (!(marks > 0 && marks <= 100) || Math.round(marks * 4) !== marks * 4) issues.push('Marks per question must be between 0.25 and 100, in steps of 0.25.');
  if (!(negative >= 0) || Math.round(negative * 4) !== negative * 4) issues.push('Negative marks must be 0 or more, in steps of 0.25.');
  else if (negative > marks) issues.push('Negative marks cannot be more than the marks per question.');
  const deadline = istInputToIso(form.deadline);
  if (!deadline) issues.push('Set the submission deadline.');
  else if (Date.parse(deadline) <= now) issues.push('The submission deadline must be in the future.');
  if (form.languages.length === 0) issues.push('Choose at least one language.');
  return issues;
}

export function tenderBody(form: TenderForm, editing: { expectedUpdatedAt: string } | null): Record<string, unknown> {
  const easy = int(form.easyCount);
  const medium = int(form.mediumCount);
  const hard = int(form.hardCount);
  const body: Record<string, unknown> = {
    subject: form.subject.trim(), questionType: form.questionType, requiredCount: easy + medium + hard, easyCount: easy, mediumCount: medium, hardCount: hard,
    marksPerQuestion: Number(form.marksPerQuestion), negativeMarks: Number(form.negativeMarks), deadline: istInputToIso(form.deadline),
    topics: form.topics.trim(), instructions: form.instructions.trim(), languages: form.languages, setterRequirements: form.setterRequirements.trim(),
  };
  if (editing) body.expectedUpdatedAt = editing.expectedUpdatedAt;
  else body.examId = form.examId;
  return body;
}

export function formFromTender(tender: Record<string, unknown>): TenderForm {
  return {
    examId: String(tender.exam_id ?? ''), subject: String(tender.subject ?? ''), questionType: String(tender.question_type) as QuestionType,
    easyCount: String(tender.easy_count ?? 0), mediumCount: String(tender.medium_count ?? 0), hardCount: String(tender.hard_count ?? 0),
    marksPerQuestion: String(Number(tender.marks_per_question)), negativeMarks: String(Number(tender.negative_marks)), deadline: isoToIstInput(tender.deadline),
    topics: String(tender.topics ?? ''), instructions: String(tender.instructions ?? ''), languages: Array.isArray(tender.languages) ? tender.languages.map(String) : ['English'],
    setterRequirements: String(tender.setter_requirements ?? ''),
  };
}

export interface PaperSection { name: string; count: number; difficulty: 'any' | 'easy' | 'medium' | 'hard'; topic: string }

/** A starting paper structure: one section per difficulty the tender asks for. */
export function defaultSections(t: { easy_count: number; medium_count: number; hard_count: number }): PaperSection[] {
  const sections: PaperSection[] = [];
  if (t.easy_count > 0) sections.push({ name: 'Section A (easy)', count: t.easy_count, difficulty: 'easy', topic: '' });
  if (t.medium_count > 0) sections.push({ name: `Section ${String.fromCharCode(65 + sections.length)} (medium)`, count: t.medium_count, difficulty: 'medium', topic: '' });
  if (t.hard_count > 0) sections.push({ name: `Section ${String.fromCharCode(65 + sections.length)} (hard)`, count: t.hard_count, difficulty: 'hard', topic: '' });
  return sections;
}

/** Total marks the sections will carry: every tender question carries the tender's marks. */
export function expectedMarks(sections: readonly PaperSection[], marksPerQuestion: number): number {
  return Math.round(sections.reduce((sum, section) => sum + section.count, 0) * marksPerQuestion * 100) / 100;
}

export const OPTION_KEYS = ['A', 'B', 'C', 'D', 'E', 'F'] as const;
