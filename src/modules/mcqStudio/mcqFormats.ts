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
  { id: 'classplus', label: 'Classplus Format (.csv)', ext: '.csv', hint: 'Question, Option A, Option B, Option C, Option D, Correct (1-4/A-D), Solution, Marks' },
  { id: 'v3v4', label: 'V3 / V4 Standard (.csv)', ext: '.csv', hint: 'QNo, Question, A, B, C, D, Answer, Explanation, Difficulty, Marks' },
  { id: 'csv', label: 'Generic Excel / CSV (.csv)', ext: '.csv', hint: 'Question, Option A, Option B, Option C, Option D, Correct, Explanation' },
  { id: 'pipe', label: 'ELTNOY Pipe / Q-A-B-C-D (.txt)', ext: '.txt', hint: 'Question | Opt A | Opt B | Opt C | Opt D | 2 | Explanation' },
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
    filename = 'mcqcast-classplus-template.csv';
    content = [
      'Question,Option A,Option B,Option C,Option D,Correct Option,Solution,Marks',
      '"What is 15% of 200?",15,20,30,40,C,"15% of 200 = (15/100) x 200 = 30.",1',
      '"Which organelle is the powerhouse of the cell?",Nucleus,Mitochondria,Ribosome,Golgi,B,"Mitochondria produces ATP energy.",1',
    ].join('\n');
  } else if (format === 'v3v4') {
    filename = 'mcqcast-v3-v4-template.csv';
    content = [
      'QNo,Question,Option A,Option B,Option C,Option D,Answer,Explanation,Difficulty,Marks',
      '1,"What is the SI unit of Force?",Joule,Newton,Watt,Pascal,B,"Force = mass x acceleration, measured in Newton (N).",Easy,1',
      '2,"Solve: 2x + 6 = 16",3,4,5,6,C,"2x = 10 => x = 5.",Medium,2',
    ].join('\n');
  } else if (format === 'csv') {
    filename = 'mcqcast-excel-csv-template.csv';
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

export function shuffleBankQuestions(
  questions: McqBankQuestionItem[],
  shuffleQuestions: boolean,
  shuffleOptions: boolean,
): McqBankQuestionItem[] {
  const copy = questions.map((q) => ({ ...q, options: [...q.options], optionImages: [...(q.optionImages ?? [])] }));
  if (shuffleQuestions) {
    for (let i = copy.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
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
        <div style="font-weight:700;font-size:14px;color:#0f172a;">Q${idx + 1}. ${escapeHtml(q.questionText)} <span style="font-size:11px;color:#64748b;">(${q.points} Mark${q.points > 1 ? 's' : ''})</span></div>
        ${q.questionImageUrl ? `<img src="${q.questionImageUrl}" style="max-height:140px;margin:8px 0;border-radius:8px;border:1px solid #cbd5e1;" />` : ''}
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:8px;">
          ${q.options
            .map(
              (opt, oIdx) => `
            <div style="font-size:13px;color:#334155;padding:4px 8px;border:1px solid #e2e8f0;border-radius:6px;">
              <strong>(${letters[oIdx]})</strong> ${escapeHtml(opt)}
              ${q.optionImages?.[oIdx] ? `<br/><img src="${q.optionImages[oIdx]}" style="max-height:70px;margin-top:4px;border-radius:4px;" />` : ''}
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
  studentName: string;
  studentEmail: string;
  testTitle: string;
  marksObtained: number;
  maxMarks: number;
  percentage: number;
  dateLabel: string;
}): void {
  const win = window.open('', '_blank', 'width=900,height=640');
  if (!win) return;
  win.document.write(`<!doctype html><html><head><title>Certificate - ${escapeHtml(params.studentName)}</title></head><body style="font-family:Georgia,serif;background:#f8fafc;padding:30px;">
    <div style="max-width:780px;margin:auto;background:#fff;border:10px double #0B1942;padding:42px;text-align:center;box-shadow:0 10px 30px rgba(0,0,0,0.08);">
      <div style="font-family:system-ui,sans-serif;font-size:12px;letter-spacing:3px;text-transform:uppercase;color:#6D28D9;font-weight:800;">MCQCast · ELTNOY Technology Verified</div>
      <h1 style="font-size:32px;color:#0B1942;margin:12px 0 4px;">CERTIFICATE OF ACHIEVEMENT</h1>
      <p style="font-size:14px;color:#475569;margin:0 0 24px;">Awarded by <strong>${escapeHtml(params.academyName)}</strong></p>
      <p style="font-size:15px;color:#334155;">This is to certify that</p>
      <div style="font-size:28px;font-weight:700;color:#6D28D9;border-bottom:2px solid #e2e8f0;display:inline-block;padding:4px 28px;margin:8px 0;">${escapeHtml(params.studentName)}</div>
      <p style="font-size:13px;color:#64748b;margin:4px 0 18px;">${escapeHtml(params.studentEmail)}</p>
      <p style="font-size:15px;color:#334155;line-height:1.6;">has successfully completed the online examination<br/><strong style="font-size:18px;color:#0B1942;">${escapeHtml(params.testTitle)}</strong></p>
      <div style="display:inline-flex;gap:24px;margin:22px 0;padding:12px 24px;background:#f1f5f9;border-radius:12px;font-family:system-ui,sans-serif;">
        <div><div style="font-size:11px;color:#64748b;">SCORE</div><div style="font-size:18px;font-weight:900;color:#0B1942;">${params.marksObtained} / ${params.maxMarks}</div></div>
        <div><div style="font-size:11px;color:#64748b;">PERCENTAGE</div><div style="font-size:18px;font-weight:900;color:#059669;">${params.percentage}%</div></div>
        <div><div style="font-size:11px;color:#64748b;">DATE</div><div style="font-size:15px;font-weight:700;color:#0B1942;">${escapeHtml(params.dateLabel)}</div></div>
      </div>
      <div style="margin-top:28px;display:flex;justify-content:space-between;font-family:system-ui,sans-serif;font-size:12px;color:#475569;">
        <div>_______________________<br/><strong>${escapeHtml(params.academyName)}</strong></div>
        <div>_______________________<br/><strong>Verified Digital Record</strong></div>
      </div>
    </div>
    <script>window.onload = function(){ window.print(); };</script>
  </body></html>`);
  win.document.close();
}
