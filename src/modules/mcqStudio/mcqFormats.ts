import type { McqBankQuestionItem, McqQuestionBankFolder } from './types';

export type McqImportFormat = 'classplus' | 'v3v4' | 'csv' | 'pipe';

export interface ParsedBankQuestion {
  questionText: string;
  questionImageUrl?: string;
  options: string[];
  optionImages?: string[];
  correctIndex: number;
  explanation: string;
  difficulty?: string;
  points?: number;
  negativeMarks?: number;
  sectionName?: string;
}

export const COMMON_SUBJECTS: string[] = [
  'Common / All Subjects',
  'Mathematics',
  'General Science',
  'Physics',
  'Chemistry',
  'Biology',
  'Reasoning',
  'English Grammar',
  'Hindi',
  'Sanskrit',
  'General Studies / GK',
  'History',
  'Geography',
  'Polity',
  'Computer',
  'Current Affairs',
];

export const COMMON_CHAPTERS: Record<string, string[]> = {
  Mathematics: ['Number System', 'Percentage', 'Profit & Loss', 'Algebra', 'Geometry', 'Trigonometry', 'Mensuration', 'Data Interpretation'],
  'General Science': ['Cell & Biology', 'Force & Motion', 'Acids, Bases & Salts', 'Light & Optics', 'Electricity', 'Human Body'],
  Physics: ['Kinematics', 'Laws of Motion', 'Work, Energy & Power', 'Electrostatics', 'Optics', 'Modern Physics'],
  Chemistry: ['Atomic Structure', 'Chemical Bonding', 'Periodic Table', 'Organic Chemistry', 'Solutions'],
  Biology: ['Cell Biology', 'Genetics', 'Human Physiology', 'Plant Kingdom', 'Ecology'],
  Reasoning: ['Analogy', 'Coding-Decoding', 'Blood Relations', 'Syllogism', 'Number Series', 'Mirror & Paper Folding'],
  'English Grammar': ['Tenses', 'Active & Passive Voice', 'Narration', 'Prepositions', 'Vocabulary & Idioms', 'Reading Comprehension'],
  Hindi: ['संधि', 'समास', 'अलंकार', 'मुहावरे एवं लोकोक्तियाँ', 'विलोम एवं पर्यायवाची', 'गद्यांश'],
  'General Studies / GK': ['Indian History', 'Indian Geography', 'Indian Polity', 'Economy', 'Static GK'],
};

export const EXAM_LEVELS: string[] = [
  'Class 6',
  'Class 7',
  'Class 8',
  'Class 9',
  'Class 10',
  'Class 11',
  'Class 12',
  'Competitive Exam (General)',
  'SSC / Railway / Banking',
  'CTET / TET / Teaching',
  'NEET / JEE',
  'State PSC / UPSC',
];

export const BANK_LANGUAGES: string[] = ['English', 'Hindi', 'Sanskrit', 'Bilingual (Hindi + English)'];

export const IMPORT_FORMAT_META: Array<{ id: McqImportFormat; label: string; ext: string; hint: string }> = [
  { id: 'classplus', label: 'E1 — Standard Format (.csv)', ext: '.csv', hint: 'Question, Option A, Option B, Option C, Option D, Correct (1-4/A-D), Solution, Marks' },
  { id: 'v3v4', label: 'E2 — Numbered Format (.csv)', ext: '.csv', hint: 'QNo, Question, A, B, C, D, Answer, Explanation, Difficulty, Marks' },
  { id: 'csv', label: 'E3 — Excel / CSV (.csv)', ext: '.csv', hint: 'Question, Option A, Option B, Option C, Option D, Correct, Explanation' },
  { id: 'pipe', label: 'E4 — Quick Pipe / Text (.txt)', ext: '.txt', hint: 'Question | Opt A | Opt B | Opt C | Opt D | 2 | Explanation' },
];

const parseCsvLine = (line: string): string[] => {
  const result: string[] = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        cur += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      result.push(cur.trim());
      cur = '';
    } else {
      cur += ch;
    }
  }
  result.push(cur.trim());
  return result;
};

const parseCorrectIndex = (raw: string | undefined): number => {
  const val = String(raw ?? '').trim().toUpperCase().replace(/^OPTION\s*/i, '');
  if (val === 'A' || val === '1') return 0;
  if (val === 'B' || val === '2') return 1;
  if (val === 'C' || val === '3') return 2;
  if (val === 'D' || val === '4') return 3;
  const n = Number(val);
  if (Number.isFinite(n) && n >= 1 && n <= 4) return n - 1;
  return 0;
};

export function parseMcqsByFormat(rawText: string, format: McqImportFormat): ParsedBankQuestion[] {
  const lines = rawText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length === 0) return [];

  if (format === 'pipe') {
    const out: ParsedBankQuestion[] = [];
    for (const line of lines) {
      if (line.includes('|')) {
        const parts = line.split('|').map((p) => p.trim());
        if (parts.length >= 6) {
          out.push({
            questionText: parts[0],
            options: [parts[1], parts[2], parts[3], parts[4]],
            correctIndex: parseCorrectIndex(parts[5]),
            explanation: parts[6] ?? '',
            difficulty: 'Medium',
            points: 1,
          });
        }
      }
    }
    if (out.length > 0) return out;

    // Fallback Q/A/B/C/D/Ans block parser
    const blocks = rawText.split(/\n\s*\n/).map((b) => b.trim()).filter(Boolean);
    for (const block of blocks) {
      const bLines = block.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
      const qLine = bLines[0]?.replace(/^(?:Q\d*\.?|Question\s*\d*[:.)]?|\d+[.)])\s*/i, '') ?? '';
      const opts = ['', '', '', ''];
      let ans = 0;
      let exp = '';
      for (const l of bLines.slice(1)) {
        const mOpt = l.match(/^([A-D])[.):]\s*(.+)$/i);
        if (mOpt) {
          const idx = mOpt[1].toUpperCase().charCodeAt(0) - 65;
          if (idx >= 0 && idx < 4) opts[idx] = mOpt[2].trim();
          continue;
        }
        const mAns = l.match(/^(?:Ans|Answer|Correct)[:.\s-]+([A-D1-4])/i);
        if (mAns) {
          ans = parseCorrectIndex(mAns[1]);
          continue;
        }
        const mExp = l.match(/^(?:Exp|Explanation|Solution)[:.\s-]+(.+)$/i);
        if (mExp) exp = mExp[1].trim();
      }
      if (qLine && opts.filter(Boolean).length >= 2) {
        out.push({ questionText: qLine, options: opts, correctIndex: ans, explanation: exp, difficulty: 'Medium', points: 1 });
      }
    }
    return out;
  }

  // CSV / Classplus / V3-V4 tabular formats
  const out: ParsedBankQuestion[] = [];
  for (let i = 0; i < lines.length; i += 1) {
    const cols = lines[i].includes('\t') ? lines[i].split('\t').map((c) => c.trim()) : parseCsvLine(lines[i]);
    if (i === 0 && /question/i.test(cols[0] ?? cols[1] ?? '')) continue; // skip header row

    if (format === 'v3v4') {
      // V3/V4: QNo, Question, A, B, C, D, Answer, Explanation, Difficulty, Marks
      const offset = /^\d+$/.test(cols[0] ?? '') ? 1 : 0;
      const qText = cols[offset] ?? '';
      const opts = [cols[offset + 1] ?? '', cols[offset + 2] ?? '', cols[offset + 3] ?? '', cols[offset + 4] ?? ''];
      if (!qText || opts.filter(Boolean).length < 2) continue;
      out.push({
        questionText: qText,
        options: opts,
        correctIndex: parseCorrectIndex(cols[offset + 5]),
        explanation: cols[offset + 6] ?? '',
        difficulty: cols[offset + 7] || 'Medium',
        points: Math.max(1, Number(cols[offset + 8]) || 1),
      });
    } else if (format === 'classplus') {
      // Classplus: Question, Option A, Option B, Option C, Option D, Correct Option (1-4/A-D), Solution, Positive Marks
      const qText = cols[0] ?? '';
      const opts = [cols[1] ?? '', cols[2] ?? '', cols[3] ?? '', cols[4] ?? ''];
      if (!qText || opts.filter(Boolean).length < 2) continue;
      out.push({
        questionText: qText,
        options: opts,
        correctIndex: parseCorrectIndex(cols[5]),
        explanation: cols[6] ?? '',
        difficulty: 'Medium',
        points: Math.max(1, Number(cols[7]) || 1),
      });
    } else {
      // Generic CSV: Question, A, B, C, D, Correct, Explanation
      const qText = cols[0] ?? '';
      const opts = [cols[1] ?? '', cols[2] ?? '', cols[3] ?? '', cols[4] ?? ''];
      if (!qText || opts.filter(Boolean).length < 2) continue;
      out.push({
        questionText: qText,
        options: opts,
        correctIndex: parseCorrectIndex(cols[5]),
        explanation: cols[6] ?? '',
        difficulty: cols[7] || 'Medium',
        points: 1,
      });
    }
  }
  return out;
}

export function downloadSampleTemplate(format: McqImportFormat): void {
  let content = '';
  let filename = 'mcq-template.csv';
  if (format === 'classplus') {
    filename = 'mcqcast-e1-template.csv';
    content = [
      'Question,Option A,Option B,Option C,Option D,Correct Option,Solution,Marks',
      '"What is 15% of 200?",15,20,30,40,C,"15% of 200 = (15/100) x 200 = 30.",1',
      '"Which organelle is the powerhouse of the cell?",Nucleus,Mitochondria,Ribosome,Golgi,B,"Mitochondria produces ATP energy.",1',
    ].join('\n');
  } else if (format === 'v3v4') {
    filename = 'mcqcast-e2-template.csv';
    content = [
      'QNo,Question,Option A,Option B,Option C,Option D,Answer,Explanation,Difficulty,Marks',
      '1,"What is the SI unit of Force?",Joule,Newton,Watt,Pascal,B,"Force = mass x acceleration, measured in Newton (N).",Easy,1',
      '2,"Solve: 2x + 6 = 16",3,4,5,6,C,"2x = 10 => x = 5.",Medium,2',
    ].join('\n');
  } else if (format === 'csv') {
    filename = 'mcqcast-e3-template.csv';
    content = [
      'Question,Option A,Option B,Option C,Option D,Correct,Explanation',
      '"Capital of Chhattisgarh is?",Bilaspur,Raipur,Durg,Korba,B,"Raipur is the capital of Chhattisgarh."',
    ].join('\n');
  } else {
    filename = 'mcqcast-pipe-template.txt';
    content = [
      'What is 15% of 200? | 15 | 20 | 30 | 40 | 3 | 15% of 200 = 30.',
      'Which planet is known as the Red Planet? | Venus | Mars | Jupiter | Saturn | 2 | Iron oxide gives Mars its reddish color.',
    ].join('\n');
  }

  const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export interface ParsedPassageQuestion {
  passageGroupId: string | null;
  passageTitle: string;
  passageText: string;
  questionBody: string;
}

const PASSAGE_TAG_RE = /^\[\[PASSAGE:([^|\]]+)\|([^\]]*)\]\]\n([\s\S]*?)\n\[\[\/PASSAGE\]\]\n?([\s\S]*)$/;

export function parsePassageQuestion(rawText: string): ParsedPassageQuestion {
  const text = String(rawText ?? '');
  const m = text.match(PASSAGE_TAG_RE);
  if (!m) {
    return {
      passageGroupId: null,
      passageTitle: '',
      passageText: '',
      questionBody: text,
    };
  }
  return {
    passageGroupId: m[1].trim() || null,
    passageTitle: m[2].trim(),
    passageText: m[3].trim(),
    questionBody: m[4].trim(),
  };
}

export function composePassageQuestion(
  passageGroupId: string,
  passageTitle: string,
  passageText: string,
  questionBody: string,
): string {
  const cleanPassage = passageText.trim();
  const cleanBody = questionBody.trim();
  if (!cleanPassage) return cleanBody;
  const safeId = (passageGroupId.trim() || `pg_${Date.now().toString(36)}`).replace(/[|\]]/g, '');
  const safeTitle = passageTitle.trim().replace(/[|\]]/g, '');
  return `[[PASSAGE:${safeId}|${safeTitle}]]\n${cleanPassage}\n[[/PASSAGE]]\n${cleanBody}`;
}

/**
 * Shuffles questions while keeping all questions linked to the same passageGroupId
 * strictly adjacent as a single contiguous block in their original order.
 */
export function shuffleQuestionsGrouped<T extends { questionText: string }>(items: T[]): T[] {
  const blocks: T[][] = [];
  const groupIndexMap = new Map<string, number>();

  for (const item of items) {
    const { passageGroupId } = parsePassageQuestion(item.questionText);
    if (passageGroupId) {
      const existingIdx = groupIndexMap.get(passageGroupId);
      if (existingIdx !== undefined) {
        blocks[existingIdx].push(item);
      } else {
        groupIndexMap.set(passageGroupId, blocks.length);
        blocks.push([item]);
      }
    } else {
      blocks.push([item]);
    }
  }

  for (let i = blocks.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [blocks[i], blocks[j]] = [blocks[j], blocks[i]];
  }

  return blocks.flat();
}

export function shuffleBankQuestions(
  questions: McqBankQuestionItem[],
  shuffleQuestions: boolean,
  shuffleOptions: boolean,
): McqBankQuestionItem[] {
  let copy = questions.map((q) => ({ ...q, options: [...q.options], optionImages: [...(q.optionImages ?? [])] }));
  if (shuffleQuestions) {
    copy = shuffleQuestionsGrouped(copy);
  }
  if (shuffleOptions) {
    for (const q of copy) {
      const indices = q.options.map((_, idx) => idx);
      for (let i = indices.length - 1; i > 0; i -= 1) {
        const j = Math.floor(Math.random() * (i + 1));
        [indices[i], indices[j]] = [indices[j], indices[i]];
      }
      const nextOpts = indices.map((idx) => q.options[idx]);
      const nextImgs = indices.map((idx) => q.optionImages[idx] ?? '');
      const nextCorrect = indices.indexOf(q.correctIndex);
      q.options = nextOpts;
      q.optionImages = nextImgs;
      q.correctIndex = nextCorrect >= 0 ? nextCorrect : 0;
    }
  }
  return copy;
}

export function readImageFileAsDataUrl(file: File, maxDim = 640): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read image file.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid image file.'));
      img.onload = () => {
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(img.width * scale));
        canvas.height = Math.max(1, Math.round(img.height * scale));
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(String(reader.result ?? ''));
          return;
        }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/jpeg', 0.8));
      };
      img.src = String(reader.result ?? '');
    };
    reader.readAsDataURL(file);
  });
}

const escapeHtml = (s: string): string =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export function exportQuestionBankPdf(
  folder: McqQuestionBankFolder,
  questions: McqBankQuestionItem[],
  academyName: string,
): void {
  const letters = ['A', 'B', 'C', 'D', 'E', 'F'];
  const win = window.open('', '_blank', 'width=900,height=720');
  if (!win) return;

  const qHtml = questions
    .map(
      (q, idx) => `
      <div style="margin-bottom:16px;page-break-inside:avoid;border-bottom:1px solid #e2e8f0;padding-bottom:12px;">
        <div style="font-weight:700;font-size:14px;color:#0f172a;">Q${idx + 1}. ${escapeHtml(q.questionText)} <span style="font-size:11px;color:#64748b;">(+${q.points} Mark${q.points > 1 ? 's' : ''}${(q.negativeMarks ?? 0) > 0 ? `, -${q.negativeMarks} Neg` : ''})</span></div>
        ${q.questionImageUrl ? `<img src="${escapeHtml(q.questionImageUrl)}" style="max-height:140px;margin:8px 0;border-radius:8px;border:1px solid #cbd5e1;" />` : ''}
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:8px;">
          ${q.options
            .map(
              (opt, oIdx) => `
            <div style="font-size:13px;color:#334155;padding:4px 8px;border:1px solid #e2e8f0;border-radius:6px;">
              <strong>(${letters[oIdx]})</strong> ${escapeHtml(opt)}
              ${q.optionImages?.[oIdx] ? `<br/><img src="${escapeHtml(q.optionImages[oIdx])}" style="max-height:70px;margin-top:4px;border-radius:4px;" />` : ''}
            </div>`,
            )
            .join('')}
        </div>
      </div>`,
    )
    .join('');

  const keyHtml = questions
    .map((q, idx) => `<span style="display:inline-block;min-width:68px;margin:3px;padding:3px 6px;border:1px solid #cbd5e1;border-radius:4px;font-size:12px;"><strong>Q${idx + 1}:</strong> ${letters[q.correctIndex] ?? 'A'}</span>`)
    .join('');

  win.document.write(`<!doctype html><html><head><title>${escapeHtml(folder.name)} - Question Paper</title></head><body style="font-family:system-ui,-apple-system,sans-serif;padding:28px;max-width:820px;margin:auto;color:#0f172a;">
    <div style="text-align:center;border-bottom:2px solid #0B1942;padding-bottom:12px;margin-bottom:20px;">
      <div style="font-size:20px;font-weight:900;color:#0B1942;">${escapeHtml(academyName || 'MCQCast Academy')}</div>
      <div style="font-size:15px;font-weight:700;margin-top:4px;">${escapeHtml(folder.name)}</div>
      <div style="font-size:12px;color:#475569;margin-top:4px;">Subject: ${escapeHtml(folder.subject)} · Level: ${escapeHtml(folder.examLevel)} · Language: ${escapeHtml(folder.language)} · Total Questions: ${questions.length}</div>
    </div>
    ${qHtml}
    <div style="margin-top:24px;page-break-before:always;">
      <h3 style="font-size:15px;color:#0B1942;border-bottom:1px solid #cbd5e1;padding-bottom:6px;">Answer Key (Teacher Copy)</h3>
      <div>${keyHtml}</div>
    </div>
    <script>window.onload = function(){ window.print(); };</script>
  </body></html>`);
  win.document.close();
}

export function printStudentCertificate(params: {
  academyName: string;
  academySubtitle?: string;
  academyLogoUrl?: string;
  studentName: string;
  studentEmail: string;
  testTitle: string;
  testId?: string;
  marksObtained: number;
  maxMarks: number;
  percentage: number;
  dateLabel: string;
  durationMinutes?: number;
  timeConsumedLabel?: string;
  correctCount?: number;
  wrongCount?: number;
  skippedCount?: number;
  groupRankLabel?: string;
  scoringRule?: string;
  verificationId?: string;
  sections?: Array<{
    name: string;
    questions: number;
    correct: number;
    incorrect: number;
    unattempted: number;
    score: string;
    percentage: number;
  }>;
}): void {
  const win = window.open('', '_blank', 'width=1020,height=740');
  if (!win) return;
  const totalQ = (params.correctCount ?? 0) + (params.wrongCount ?? 0) + (params.skippedCount ?? 0) || Math.max(1, params.maxMarks);
  const correct = params.correctCount ?? params.marksObtained;
  const wrong = params.wrongCount ?? Math.max(0, totalQ - correct);
  const skipped = params.skippedCount ?? 0;
  const sections = params.sections && params.sections.length > 0
    ? params.sections
    : [
        {
          name: params.testTitle,
          questions: totalQ,
          correct,
          incorrect: wrong,
          unattempted: skipped,
          score: `${params.marksObtained}/${params.maxMarks}`,
          percentage: params.percentage,
        },
      ];
  const testId = params.testId || `MCQ-${Math.abs(params.testTitle.length * 137 + Math.round(params.percentage))}`;
  const verifyId = params.verificationId || `CERT-${testId}`;
  const durationLabel = `${params.durationMinutes || 30} min`;
  const timeConsumed = params.timeConsumedLabel || `${Math.max(1, Math.round((params.durationMinutes || 30) * 0.7))} min`;
  const scoringRule = params.scoringRule || '+1 correct, 0 incorrect';
  const groupRank = params.groupRankLabel || 'Verified Rank';
  const subtitle = params.academySubtitle || 'INSTITUTE OF COMPETITIVE LEARNING';

  const sectionRowsHtml = sections
    .map(
      (s) => `
      <tr>
        <td style="text-align:left;font-weight:700;color:#0B1942;padding:9px 14px;border-bottom:1px solid #cbd5e1;">${escapeHtml(s.name)}</td>
        <td style="padding:9px 10px;border-bottom:1px solid #cbd5e1;">${s.questions}</td>
        <td style="padding:9px 10px;border-bottom:1px solid #cbd5e1;">${s.correct}</td>
        <td style="padding:9px 10px;border-bottom:1px solid #cbd5e1;">${s.incorrect}</td>
        <td style="padding:9px 10px;border-bottom:1px solid #cbd5e1;">${s.unattempted}</td>
        <td style="padding:9px 10px;border-bottom:1px solid #cbd5e1;font-weight:700;">${escapeHtml(s.score)}</td>
        <td style="padding:9px 10px;border-bottom:1px solid #cbd5e1;font-weight:700;">${s.percentage}%</td>
      </tr>`,
    )
    .join('');

  win.document.write(`<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <title>Test Completion Certificate - ${escapeHtml(params.studentName)}</title>
  <style>
    @page { size: landscape; margin: 10mm; }
    * { box-sizing: border-box; }
    body { margin: 0; padding: 20px; background: #e2e8f0; font-family: 'Segoe UI', system-ui, -apple-system, sans-serif; color: #0B1942; }
    .cert {
      position: relative;
      max-width: 960px;
      margin: 0 auto;
      background: #ffffff;
      border: 3px solid #0B1942;
      padding: 14px;
      box-shadow: 0 18px 45px rgba(11, 25, 66, 0.16);
    }
    .cert-inner {
      position: relative;
      border: 2px solid #c59b27;
      padding: 26px 34px 22px;
      background: radial-gradient(circle at top center, #fefce8 0%, #ffffff 36%);
    }
    .corner { position: absolute; width: 34px; height: 34px; border: 4px solid #0B1942; }
    .c-tl { top: -2px; left: -2px; border-right: none; border-bottom: none; }
    .c-tr { top: -2px; right: -2px; border-left: none; border-bottom: none; }
    .c-bl { bottom: -2px; left: -2px; border-right: none; border-top: none; }
    .c-br { bottom: -2px; right: -2px; border-left: none; border-top: none; }
    .header { display: flex; align-items: center; justify-content: center; gap: 16px; margin-bottom: 14px; }
    .logo-box { width: 52px; height: 52px; border-radius: 12px; border: 2px solid #c59b27; background: #0B1942; color: #fff; display: flex; align-items: center; justify-content: center; font-weight: 900; font-size: 20px; overflow: hidden; }
    .logo-box img { width: 100%; height: 100%; object-fit: cover; }
    .acad-name { font-family: Georgia, serif; font-size: 30px; font-weight: 800; color: #0B1942; letter-spacing: 0.4px; margin: 0; line-height: 1.1; }
    .acad-sub { font-size: 10px; font-weight: 800; letter-spacing: 2.2px; color: #64748b; margin-top: 3px; text-transform: uppercase; }
    .ribbon {
      display: inline-block;
      background: linear-gradient(90deg, #061338, #0f2a6d, #061338);
      color: #ffffff;
      border-top: 2px solid #d4af37;
      border-bottom: 2px solid #d4af37;
      padding: 8px 46px;
      font-family: Georgia, serif;
      font-size: 19px;
      font-weight: 700;
      letter-spacing: 2.4px;
      text-transform: uppercase;
      margin: 6px auto 12px;
    }
    .student-name {
      font-family: Georgia, serif;
      font-size: 34px;
      font-weight: 800;
      color: #0B1942;
      margin: 4px 0 6px;
    }
    .meta-strip {
      display: grid;
      grid-template-columns: repeat(5, 1fr);
      border: 1.5px solid #94a3b8;
      border-radius: 10px;
      background: #f8fafc;
      margin: 14px 0 16px;
      overflow: hidden;
    }
    .meta-cell { padding: 9px 10px; border-right: 1px solid #cbd5e1; text-align: left; }
    .meta-cell:last-child { border-right: none; }
    .meta-lbl { font-size: 10px; color: #475569; font-weight: 600; }
    .meta-val { font-size: 13px; font-weight: 800; color: #0B1942; margin-top: 2px; }
    .sec-ribbon {
      display: inline-block;
      background: linear-gradient(90deg, #0b2157, #163b91, #0b2157);
      color: #fff;
      font-family: Georgia, serif;
      font-size: 14px;
      font-weight: 700;
      padding: 6px 34px;
      border-radius: 4px;
      margin-bottom: 10px;
      letter-spacing: 0.6px;
    }
    table { width: 100%; border-collapse: collapse; border: 1.5px solid #0B1942; border-radius: 8px; overflow: hidden; font-size: 12px; }
    thead th { background: #0B1942; color: #ffffff; padding: 9px 10px; font-weight: 700; text-align: center; }
    thead th:first-child { text-align: left; padding-left: 14px; }
    tbody td { text-align: center; color: #1e293b; }
    tfoot td { background: #dbeafe; font-weight: 900; color: #0B1942; padding: 9px 10px; text-align: center; border-top: 2px solid #0B1942; }
    tfoot td:first-child { text-align: left; padding-left: 14px; }
    .summary-strip {
      display: flex;
      justify-content: space-between;
      align-items: center;
      flex-wrap: wrap;
      gap: 10px;
      margin-top: 14px;
      padding: 9px 16px;
      border: 1.5px solid #c59b27;
      border-radius: 8px;
      background: #fffbeb;
      font-size: 12px;
      font-weight: 700;
      color: #0B1942;
    }
    .footer {
      display: grid;
      grid-template-columns: 1fr auto 1fr;
      align-items: end;
      gap: 16px;
      margin-top: 18px;
      padding-top: 10px;
      font-size: 11px;
      color: #334155;
    }
    .brand { text-align: center; }
    .brand-title { font-size: 20px; font-weight: 900; color: #0B1942; letter-spacing: -0.3px; }
    .brand-sub { font-size: 10px; font-weight: 700; color: #475569; margin-top: 2px; }
    .sig { text-align: right; }
    .sig-line { border-top: 1.5px solid #0B1942; width: 190px; margin-left: auto; padding-top: 5px; font-weight: 700; text-align: center; }
  </style>
</head>
<body>
  <div class="cert">
    <div class="cert-inner">
      <div class="corner c-tl"></div>
      <div class="corner c-tr"></div>
      <div class="corner c-bl"></div>
      <div class="corner c-br"></div>

      <div style="text-align:center;">
        <div class="header">
          <div class="logo-box">
            ${params.academyLogoUrl ? `<img src="${escapeHtml(params.academyLogoUrl)}" alt="Logo" />` : escapeHtml(params.academyName.slice(0, 2).toUpperCase())}
          </div>
          <div style="text-align:left;border-left:2px solid #cbd5e1;padding-left:14px;">
            <h1 class="acad-name">${escapeHtml(params.academyName)}</h1>
            <div class="acad-sub">${escapeHtml(subtitle)}</div>
          </div>
        </div>

        <div class="ribbon">TEST COMPLETION CERTIFICATE</div>

        <div style="font-family:Georgia,serif;font-style:italic;font-size:15px;color:#334155;">This certifies that</div>
        <div class="student-name">${escapeHtml(params.studentName)}</div>
        <div style="font-size:14px;color:#1e293b;">
          has successfully completed the <strong>${escapeHtml(params.testTitle)}</strong>.
        </div>

        <div class="meta-strip">
          <div class="meta-cell"><div class="meta-lbl">Test Date</div><div class="meta-val">${escapeHtml(params.dateLabel)}</div></div>
          <div class="meta-cell"><div class="meta-lbl">Duration</div><div class="meta-val">${escapeHtml(durationLabel)}</div></div>
          <div class="meta-cell"><div class="meta-lbl">Time Consumed</div><div class="meta-val">${escapeHtml(timeConsumed)}</div></div>
          <div class="meta-cell"><div class="meta-lbl">Test ID</div><div class="meta-val">${escapeHtml(testId)}</div></div>
          <div class="meta-cell"><div class="meta-lbl">Result</div><div class="meta-val" style="color:#047857;">${params.percentage}%</div></div>
        </div>

        <div class="sec-ribbon">Section-wise Scorecard</div>
        <table>
          <thead>
            <tr>
              <th>Section</th>
              <th>Questions</th>
              <th>Correct</th>
              <th>Incorrect</th>
              <th>Unattempted</th>
              <th>Score</th>
              <th>Percentage</th>
            </tr>
          </thead>
          <tbody>${sectionRowsHtml}</tbody>
          <tfoot>
            <tr>
              <td>Total</td>
              <td>${totalQ}</td>
              <td>${correct}</td>
              <td>${wrong}</td>
              <td>${skipped}</td>
              <td>${params.marksObtained}/${params.maxMarks}</td>
              <td>${params.percentage}%</td>
            </tr>
          </tfoot>
        </table>

        <div class="summary-strip">
          <span>Final Score: <strong>${params.marksObtained}/${params.maxMarks}</strong></span>
          <span>Percentage: <strong>${params.percentage}%</strong></span>
          <span>Group Rank: <strong>${escapeHtml(groupRank)}</strong></span>
          <span>Scoring: <strong>${escapeHtml(scoringRule)}</strong></span>
        </div>

        <div class="footer">
          <div style="text-align:left;">
            <div style="font-style:italic;color:#475569;">Group rank is issued after group test closes.</div>
            <div style="margin-top:4px;">Certificate Verification ID: <strong>${escapeHtml(verifyId)}</strong></div>
          </div>
          <div class="brand">
            <div class="brand-title">MCQCast</div>
            <div class="brand-sub">Powered by <strong>ELTNOY Technology</strong></div>
          </div>
          <div class="sig">
            <div class="sig-line">Authorized Signature<br/>(Institute)</div>
          </div>
        </div>
      </div>
    </div>
  </div>
  <script>window.onload = function(){ window.print(); };</script>
</body>
</html>`);
  win.document.close();
}
