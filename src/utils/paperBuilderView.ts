// Question Bank stage 4: section-based paper builder, pure helpers (no React). The server decides every rule
// (server/instituteWorkspace.ts, sectionPaperSchema and selectSectionQuestions); these mirror them so the screen
// can explain problems before saving. Availability is an estimate: a question in two sets is used only once.
import type { QuestionSetSummary } from './questionBankView';

export type SectionMode = 'random' | 'all';
export type SectionDifficulty = 'any' | 'easy' | 'medium' | 'hard';
export interface SectionForm { name: string; setId: string; mode: SectionMode; count: string; difficulty: SectionDifficulty; marksEach: string; negativeEach: string }
export interface PaperForm { title: string; examId: string; durationMinutes: string; instructions: string; sections: SectionForm[] }
export interface PaperSectionBody { name: string; setId: string; mode: SectionMode; count?: number; difficulty: SectionDifficulty; marksEach?: number; negativeEach?: number }

export const PAPER_MAX_SECTIONS = 10;
export const PAPER_MAX_QUESTIONS = 500;
const LETTERS = 'ABCDEFGHIJ';

export const emptySection = (index: number, setId = ''): SectionForm => ({ name: `Section ${LETTERS[index] ?? index + 1}`, setId, mode: 'random', count: '10', difficulty: 'any', marksEach: '', negativeEach: '' });
export const emptyPaper = (setId = ''): PaperForm => ({ title: '', examId: '', durationMinutes: '60', instructions: '', sections: [emptySection(0, setId)] });

const quarter = (value: number) => Math.abs(value * 4 - Math.round(value * 4)) < 1e-9;

/** Approved questions a section can draw from its set (by difficulty), before other sections take any. */
export function sectionAvailable(section: Pick<SectionForm, 'difficulty'>, set: QuestionSetSummary | undefined): number {
  if (!set) return 0;
  return section.difficulty === 'any' ? set.usable ?? 0 : set[section.difficulty] ?? 0;
}

/** Problems that stop saving (mirrors the server). */
export function paperIssues(form: PaperForm): string[] {
  const issues: string[] = [];
  const title = form.title.trim();
  if (title.length < 3 || title.length > 160) issues.push('Give the paper a title of 3 to 160 characters.');
  const duration = Number(form.durationMinutes);
  if (!Number.isInteger(duration) || duration < 10 || duration > 600) issues.push('Duration must be a whole number of minutes from 10 to 600.');
  if (form.instructions.length > 4000) issues.push('Instructions can be at most 4,000 characters.');
  if (form.sections.length === 0) issues.push('Add at least one section.');
  if (form.sections.length > PAPER_MAX_SECTIONS) issues.push(`A paper can have at most ${PAPER_MAX_SECTIONS} sections.`);
  const names = form.sections.map((section) => section.name.trim().toLowerCase());
  if (new Set(names).size !== names.length) issues.push('Each section needs its own name.');
  let counted = 0;
  form.sections.forEach((section, index) => {
    const label = section.name.trim() || `Section ${index + 1}`;
    if (!section.name.trim() || section.name.trim().length > 80) issues.push(`${label}: give the section a name of up to 80 characters.`);
    if (!section.setId) issues.push(`${label}: choose a question set.`);
    if (section.mode === 'random') {
      const count = Number(section.count);
      if (!Number.isInteger(count) || count < 1 || count > PAPER_MAX_QUESTIONS) issues.push(`${label}: say how many questions to take (1 to ${PAPER_MAX_QUESTIONS}).`);
      else counted += count;
    }
    const marks = section.marksEach.trim() === '' ? null : Number(section.marksEach);
    const negative = section.negativeEach.trim() === '' ? null : Number(section.negativeEach);
    if (marks !== null && (!(marks > 0) || marks > 100 || !quarter(marks))) issues.push(`${label}: marks per question must be above 0, up to 100, in steps of 0.25.`);
    if (negative !== null && (marks === null || !(negative >= 0) || negative > (marks ?? 0) || !quarter(negative))) issues.push(`${label}: negative marks need marks per question, in steps of 0.25, and cannot be more than them.`);
  });
  if (counted > PAPER_MAX_QUESTIONS) issues.push(`A paper can hold at most ${PAPER_MAX_QUESTIONS} questions.`);
  return issues;
}

/** Warnings that do not stop saving: a section asking for more than its set holds right now. */
export function paperWarnings(form: PaperForm, sets: ReadonlyMap<string, QuestionSetSummary>): string[] {
  const warnings: string[] = [];
  for (const section of form.sections) {
    const set = sets.get(section.setId);
    if (!section.setId || !set) continue;
    const available = sectionAvailable(section, set);
    const level = section.difficulty === 'any' ? '' : ` ${section.difficulty}`;
    if (section.mode === 'random' && Number(section.count) > available) warnings.push(`${section.name.trim() || 'A section'} asks for ${section.count} questions but “${set.name}” has ${available}${level} approved now.`);
    if (section.mode === 'all' && available === 0) warnings.push(`“${set.name}” has no${level} approved questions for ${section.name.trim() || 'a section'}.`);
  }
  return warnings;
}

/** Planned questions, and marks when every section fixes its marks per question (otherwise known after generating). */
export function paperPlanTotals(form: PaperForm, sets: ReadonlyMap<string, QuestionSetSummary>): { questions: number; marks: number | null } {
  let questions = 0;
  let marks: number | null = 0;
  for (const section of form.sections) {
    const n = section.mode === 'all' ? sectionAvailable(section, sets.get(section.setId)) : Number(section.count) || 0;
    questions += n;
    const each = section.marksEach.trim() === '' ? null : Number(section.marksEach);
    marks = marks === null || each === null || Number.isNaN(each) ? null : marks + n * each;
  }
  return { questions, marks: marks === null ? null : Math.round(marks * 100) / 100 };
}

export function paperBody(form: PaperForm): { title: string; examId: string | null; durationMinutes: number; instructions: string; sections: PaperSectionBody[] } {
  return {
    title: form.title.trim(), examId: form.examId || null, durationMinutes: Number(form.durationMinutes), instructions: form.instructions.trim(),
    sections: form.sections.map((section) => ({
      name: section.name.trim(), setId: section.setId, mode: section.mode, difficulty: section.difficulty,
      ...(section.mode === 'random' ? { count: Number(section.count) } : {}),
      ...(section.marksEach.trim() !== '' ? { marksEach: Number(section.marksEach) } : {}),
      ...(section.marksEach.trim() !== '' && section.negativeEach.trim() !== '' ? { negativeEach: Number(section.negativeEach) } : {}),
    })),
  };
}

export function paperFormFrom(paper: { title: string; exam_id: string | null; duration_minutes: number; instructions: string; sections_json: PaperSectionBody[] }): PaperForm {
  return {
    title: paper.title, examId: paper.exam_id ?? '', durationMinutes: String(paper.duration_minutes), instructions: paper.instructions,
    sections: paper.sections_json.map((section) => ({
      name: section.name, setId: section.setId, mode: section.mode, count: section.count === undefined ? '' : String(section.count), difficulty: section.difficulty,
      marksEach: section.marksEach === undefined ? '' : String(section.marksEach), negativeEach: section.negativeEach === undefined ? '' : String(section.negativeEach),
    })),
  };
}

export interface BuildQuestion { number: number; section: string; questionId: string; type: string; difficulty: string; topic: string; text: string; options: Record<string, string>; marks: number; negativeMarks: number }
/** A build's questions grouped by section, in paper order. */
export function groupBySection(questions: readonly BuildQuestion[]): Array<{ name: string; questions: BuildQuestion[]; marks: number }> {
  const groups: Array<{ name: string; questions: BuildQuestion[]; marks: number }> = [];
  for (const question of questions) {
    let group = groups.at(-1);
    if (!group || group.name !== question.section) { group = { name: question.section, questions: [], marks: 0 }; groups.push(group); }
    group.questions.push(question);
    group.marks = Math.round((group.marks + question.marks) * 100) / 100;
  }
  return groups;
}
