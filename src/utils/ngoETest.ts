// Shared pure types, starter templates, scoring, merit-list ranking, and normalizers
// for Phase 5: NGO E-Test Portal (CBT Exams, Question Bank, Timer, Merit List & Certificate).

export type NgoETestCategory = 'scholarship' | 'job_screening' | 'volunteer' | 'free_education' | 'skill_test';
export type NgoETestStatus = 'draft' | 'live' | 'closed';
export type NgoETestOptionKey = 'A' | 'B' | 'C' | 'D';

export interface NgoETestQuestion {
  id: string;
  section: string;
  questionText: string;
  options: Record<NgoETestOptionKey, string>;
  correctOption: NgoETestOptionKey;
  marks: number;
  negativeMarks: number;
  explanation: string;
}

export interface NgoETestExam {
  id: string;
  examCode: string;
  title: string;
  category: NgoETestCategory;
  description: string;
  durationMinutes: number;
  passPercent: number;
  maxAttempts: number; // 0 = unlimited
  status: NgoETestStatus;
  showInstantResult: boolean;
  issueCertificate: boolean;
  questions: NgoETestQuestion[];
  createdAt: string;
  updatedAt: string;
}

export interface NgoETestAttempt {
  id: string;
  examId: string;
  examCode: string;
  examTitle: string;
  rollNumber: string;
  candidateName: string;
  candidateEmail: string;
  candidatePhone: string;
  startedAt: string;
  submittedAt: string;
  durationSeconds: number;
  totalQuestions: number;
  attempted: number;
  correct: number;
  incorrect: number;
  unattempted: number;
  score: number;
  maxScore: number;
  percentage: number;
  passed: boolean;
  certificateCode: string;
  responses: Record<string, NgoETestOptionKey>;
}

export interface NgoETestPortalState {
  exams: NgoETestExam[];
  attempts: NgoETestAttempt[];
}

export const NGO_ETEST_CATEGORIES: ReadonlyArray<{ id: NgoETestCategory; label: string }> = Object.freeze([
  { id: 'scholarship', label: 'Scholarship Aptitude' },
  { id: 'job_screening', label: 'Job / Placement Screening' },
  { id: 'free_education', label: 'Free Education Entrance' },
  { id: 'volunteer', label: 'Volunteer Orientation' },
  { id: 'skill_test', label: 'Skill & Digital Literacy' },
]);

export const VALID_ETEST_CATEGORIES = new Set<NgoETestCategory>(NGO_ETEST_CATEGORIES.map((c) => c.id));
export const VALID_ETEST_STATUSES = new Set<NgoETestStatus>(['draft', 'live', 'closed']);
export const VALID_ETEST_OPTIONS = new Set<NgoETestOptionKey>(['A', 'B', 'C', 'D']);

export function defaultNgoETestState(): NgoETestPortalState {
  return { exams: [], attempts: [] };
}

function cleanStr(value: unknown, maxLen: number): string {
  if (typeof value !== 'string') return '';
  return value.trim().slice(0, maxLen);
}

function cleanNumber(value: unknown, min: number, max: number, fallback: number): number {
  const n = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}

export function normalizeExamCode(raw: string): string {
  const cleaned = raw.trim().toUpperCase().replace(/[^A-Z0-9-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 28);
  return cleaned || 'ETEST-01';
}

export function normalizeNgoETestState(raw: unknown): NgoETestPortalState {
  if (!raw || typeof raw !== 'object') return defaultNgoETestState();
  const obj = raw as Record<string, unknown>;

  const rawExams = Array.isArray(obj.exams) ? obj.exams : [];
  const exams: NgoETestExam[] = rawExams
    .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
    .slice(0, 60)
    .map((ex, idx) => {
      const cat: NgoETestCategory = VALID_ETEST_CATEGORIES.has(ex.category as NgoETestCategory)
        ? (ex.category as NgoETestCategory)
        : 'scholarship';
      const status: NgoETestStatus = VALID_ETEST_STATUSES.has(ex.status as NgoETestStatus)
        ? (ex.status as NgoETestStatus)
        : 'draft';
      const rawQuestions = Array.isArray(ex.questions) ? ex.questions : [];
      const questions: NgoETestQuestion[] = rawQuestions
        .filter((q): q is Record<string, unknown> => Boolean(q && typeof q === 'object'))
        .slice(0, 150)
        .map((q, qIdx) => {
          const rawOpts = (q.options && typeof q.options === 'object' ? q.options : {}) as Record<string, unknown>;
          const correct: NgoETestOptionKey = VALID_ETEST_OPTIONS.has(q.correctOption as NgoETestOptionKey)
            ? (q.correctOption as NgoETestOptionKey)
            : 'A';
          return {
            id: cleanStr(q.id, 64) || `q-${idx + 1}-${qIdx + 1}`,
            section: cleanStr(q.section, 60) || 'General',
            questionText: cleanStr(q.questionText, 1200) || 'Untitled Question',
            options: {
              A: cleanStr(rawOpts.A, 400) || 'Option A',
              B: cleanStr(rawOpts.B, 400) || 'Option B',
              C: cleanStr(rawOpts.C, 400) || 'Option C',
              D: cleanStr(rawOpts.D, 400) || 'Option D',
            },
            correctOption: correct,
            marks: cleanNumber(q.marks, 1, 20, 4),
            negativeMarks: cleanNumber(q.negativeMarks, 0, 10, 0),
            explanation: cleanStr(q.explanation, 600),
          };
        });

      return {
        id: cleanStr(ex.id, 64) || `etest-${idx + 1}`,
        examCode: normalizeExamCode(cleanStr(ex.examCode, 28) || `ETEST-${idx + 1}`),
        title: cleanStr(ex.title, 160) || 'NGO Online E-Test',
        category: cat,
        description: cleanStr(ex.description, 600),
        durationMinutes: Math.round(cleanNumber(ex.durationMinutes, 5, 180, 30)),
        passPercent: Math.round(cleanNumber(ex.passPercent, 1, 100, 40)),
        maxAttempts: Math.round(cleanNumber(ex.maxAttempts, 0, 100_000, 0)),
        status,
        showInstantResult: ex.showInstantResult !== false,
        issueCertificate: ex.issueCertificate !== false,
        questions,
        createdAt: cleanStr(ex.createdAt, 64) || new Date().toISOString(),
        updatedAt: cleanStr(ex.updatedAt, 64) || new Date().toISOString(),
      };
    });

  const rawAttempts = Array.isArray(obj.attempts) ? obj.attempts : [];
  const attempts: NgoETestAttempt[] = rawAttempts
    .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
    .slice(0, 1500)
    .map((a, idx) => {
      const rawResp = (a.responses && typeof a.responses === 'object' ? a.responses : {}) as Record<string, unknown>;
      const responses: Record<string, NgoETestOptionKey> = {};
      for (const [k, v] of Object.entries(rawResp)) {
        if (VALID_ETEST_OPTIONS.has(v as NgoETestOptionKey)) {
          responses[k.slice(0, 64)] = v as NgoETestOptionKey;
        }
      }
      return {
        id: cleanStr(a.id, 64) || `att-${idx + 1}`,
        examId: cleanStr(a.examId, 64),
        examCode: normalizeExamCode(cleanStr(a.examCode, 28)),
        examTitle: cleanStr(a.examTitle, 160),
        rollNumber: cleanStr(a.rollNumber, 40),
        candidateName: cleanStr(a.candidateName, 120) || 'Candidate',
        candidateEmail: cleanStr(a.candidateEmail, 180).toLowerCase(),
        candidatePhone: cleanStr(a.candidatePhone, 24),
        startedAt: cleanStr(a.startedAt, 64) || new Date().toISOString(),
        submittedAt: cleanStr(a.submittedAt, 64) || new Date().toISOString(),
        durationSeconds: Math.round(cleanNumber(a.durationSeconds, 0, 86400, 0)),
        totalQuestions: Math.round(cleanNumber(a.totalQuestions, 0, 500, 0)),
        attempted: Math.round(cleanNumber(a.attempted, 0, 500, 0)),
        correct: Math.round(cleanNumber(a.correct, 0, 500, 0)),
        incorrect: Math.round(cleanNumber(a.incorrect, 0, 500, 0)),
        unattempted: Math.round(cleanNumber(a.unattempted, 0, 500, 0)),
        score: Number(cleanNumber(a.score, -10000, 100000, 0).toFixed(2)),
        maxScore: Number(cleanNumber(a.maxScore, 0, 100000, 0).toFixed(2)),
        percentage: Number(cleanNumber(a.percentage, 0, 100, 0).toFixed(2)),
        passed: Boolean(a.passed),
        certificateCode: cleanStr(a.certificateCode, 48),
        responses,
      };
    });

  return { exams, attempts };
}

export interface NgoETestScoreResult {
  totalQuestions: number;
  attempted: number;
  correct: number;
  incorrect: number;
  unattempted: number;
  score: number;
  maxScore: number;
  percentage: number;
  passed: boolean;
}

export function scoreNgoETest(
  exam: NgoETestExam,
  responses: Record<string, NgoETestOptionKey>,
): NgoETestScoreResult {
  let attempted = 0;
  let correct = 0;
  let incorrect = 0;
  let score = 0;
  let maxScore = 0;

  for (const q of exam.questions) {
    maxScore += q.marks;
    const chosen = responses[q.id];
    if (!chosen || !VALID_ETEST_OPTIONS.has(chosen)) continue;
    attempted += 1;
    if (chosen === q.correctOption) {
      correct += 1;
      score += q.marks;
    } else {
      incorrect += 1;
      score -= q.negativeMarks;
    }
  }

  const totalQuestions = exam.questions.length;
  const unattempted = Math.max(0, totalQuestions - attempted);
  const clampedScore = Number(Math.max(0, score).toFixed(2));
  const roundedMax = Number(maxScore.toFixed(2));
  const percentage = roundedMax > 0 ? Number(((clampedScore / roundedMax) * 100).toFixed(2)) : 0;
  const passed = percentage >= exam.passPercent;

  return {
    totalQuestions,
    attempted,
    correct,
    incorrect,
    unattempted,
    score: clampedScore,
    maxScore: roundedMax,
    percentage,
    passed,
  };
}

export interface RankedMeritRow extends NgoETestAttempt {
  rank: number;
}

export function buildNgoETestMeritList(attempts: readonly NgoETestAttempt[]): RankedMeritRow[] {
  const sorted = [...attempts].sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    if (b.percentage !== a.percentage) return b.percentage - a.percentage;
    if (a.durationSeconds !== b.durationSeconds) return a.durationSeconds - b.durationSeconds;
    return a.submittedAt.localeCompare(b.submittedAt);
  });
  return sorted.map((row, idx) => ({ ...row, rank: idx + 1 }));
}

export interface NgoETestStarterTemplate {
  id: string;
  label: string;
  category: NgoETestCategory;
  title: string;
  description: string;
  durationMinutes: number;
  passPercent: number;
  questions: Omit<NgoETestQuestion, 'id'>[];
}

export const NGO_ETEST_STARTER_TEMPLATES: readonly NgoETestStarterTemplate[] = Object.freeze([
  {
    id: 'scholarship-aptitude',
    label: 'Scholarship Aptitude (5 Qs)',
    category: 'scholarship',
    title: 'Annual Student Scholarship Eligibility E-Test',
    description: 'Online MCQ test covering General Awareness, Quantitative Aptitude, and Reasoning for merit-based NGO scholarships.',
    durationMinutes: 20,
    passPercent: 40,
    questions: [
      {
        section: 'Quantitative Aptitude',
        questionText: 'If a student reads 18 pages every day, how many pages will they read in 2 weeks?',
        options: { A: '180 pages', B: '216 pages', C: '252 pages', D: '270 pages' },
        correctOption: 'C',
        marks: 4,
        negativeMarks: 0,
        explanation: '2 weeks = 14 days; 18 x 14 = 252 pages.',
      },
      {
        section: 'General Awareness',
        questionText: 'Which article of the Indian Constitution guarantees Right to Free and Compulsory Education for children aged 6 to 14?',
        options: { A: 'Article 19', B: 'Article 21A', C: 'Article 32', D: 'Article 45' },
        correctOption: 'B',
        marks: 4,
        negativeMarks: 0,
        explanation: 'Article 21A (86th Constitutional Amendment) makes elementary education a Fundamental Right.',
      },
      {
        section: 'Logical Reasoning',
        questionText: 'Complete the number series: 3, 6, 12, 24, 48, ?',
        options: { A: '72', B: '84', C: '96', D: '108' },
        correctOption: 'C',
        marks: 4,
        negativeMarks: 0,
        explanation: 'Each term is multiplied by 2; 48 x 2 = 96.',
      },
      {
        section: 'English Comprehension',
        questionText: 'Choose the word closest in meaning to "Perseverance":',
        options: { A: 'Hesitation', B: 'Persistence', C: 'Neglect', D: 'Delay' },
        correctOption: 'B',
        marks: 4,
        negativeMarks: 0,
        explanation: 'Perseverance means steady persistence despite difficulty.',
      },
      {
        section: 'General Science',
        questionText: 'Which vitamin is primarily produced in the human skin upon exposure to sunlight?',
        options: { A: 'Vitamin A', B: 'Vitamin B12', C: 'Vitamin C', D: 'Vitamin D' },
        correctOption: 'D',
        marks: 4,
        negativeMarks: 0,
        explanation: 'UVB rays from sunlight help the skin synthesize Vitamin D.',
      },
    ],
  },
  {
    id: 'volunteer-orientation',
    label: 'Volunteer Orientation (5 Qs)',
    category: 'volunteer',
    title: 'NGO Field Volunteer Orientation & Ethics E-Test',
    description: 'Quick screening test to certify field volunteers on community etiquette, transparency, and donor accountability.',
    durationMinutes: 15,
    passPercent: 60,
    questions: [
      {
        section: 'NGO Ethics',
        questionText: 'What is the most important step before photographing beneficiaries during a relief drive?',
        options: {
          A: 'Post directly on social media',
          B: 'Obtain informed consent and protect dignity',
          C: 'Share personal phone numbers in captions',
          D: 'Skip documentation completely',
        },
        correctOption: 'B',
        marks: 4,
        negativeMarks: 0,
        explanation: 'Informed consent and beneficiary dignity are core NGO ethical standards.',
      },
      {
        section: 'Transparency',
        questionText: 'Why should every cash or kind distribution be logged on the NGO Impact Ledger?',
        options: {
          A: 'To ensure verifiable donor accountability',
          B: 'To delay distribution',
          C: 'Only for internal gossip',
          D: 'It is not required',
        },
        correctOption: 'A',
        marks: 4,
        negativeMarks: 0,
        explanation: 'Transparent logging builds donor trust and simplifies CSR audits.',
      },
      {
        section: 'Field Safety',
        questionText: 'If a volunteer observes an urgent medical emergency at a camp, what should they do first?',
        options: {
          A: 'Ignore it until the event ends',
          B: 'Alert the camp coordinator and call emergency medical services',
          C: 'Leave the venue immediately',
          D: 'Wait for a weekly report',
        },
        correctOption: 'B',
        marks: 4,
        negativeMarks: 0,
        explanation: 'Immediate escalation to the coordinator and medical responders saves lives.',
      },
      {
        section: 'Tax & Compliance',
        questionText: 'Which section of the Income Tax Act provides tax deduction benefits to eligible NGO donors in India?',
        options: { A: 'Section 80G', B: 'Section 144', C: 'Section 420', D: 'Section 10A' },
        correctOption: 'A',
        marks: 4,
        negativeMarks: 0,
        explanation: 'Section 80G allows donors to claim tax deductions on eligible NGO donations.',
      },
      {
        section: 'Teamwork',
        questionText: 'How should a volunteer handle a disagreement with a fellow coordinator in the field?',
        options: {
          A: 'Argue publicly in front of beneficiaries',
          B: 'Discuss calmly in private or escalate to the NGO admin',
          C: 'Stop completing assigned tasks',
          D: 'Post complaints online',
        },
        correctOption: 'B',
        marks: 4,
        negativeMarks: 0,
        explanation: 'Professional private resolution maintains community trust.',
      },
    ],
  },
  {
    id: 'skill-job-screening',
    label: 'Job / Digital Skill Test (5 Qs)',
    category: 'job_screening',
    title: 'Youth Digital Literacy & Job Readiness E-Test',
    description: 'Assessment for NGO skill-development batches and placement shortlisting.',
    durationMinutes: 20,
    passPercent: 50,
    questions: [
      {
        section: 'Digital Basics',
        questionText: 'Which file format preserves layout and fonts consistently across devices for official notices and resumes?',
        options: { A: '.txt', B: '.pdf', C: '.tmp', D: '.bat' },
        correctOption: 'B',
        marks: 4,
        negativeMarks: 0,
        explanation: 'PDF (Portable Document Format) keeps layout fixed across all devices.',
      },
      {
        section: 'Cyber Safety',
        questionText: 'Which of the following is the safest practice when receiving an unknown UPI collect request?',
        options: {
          A: 'Enter UPI PIN to receive money',
          B: 'Decline immediately — receiving money never requires a UPI PIN',
          C: 'Forward your OTP to the caller',
          D: 'Share your ATM CVV',
        },
        correctOption: 'B',
        marks: 4,
        negativeMarks: 0,
        explanation: 'A UPI PIN is only needed to send money, never to receive money.',
      },
      {
        section: 'Spreadsheet Skills',
        questionText: 'In a spreadsheet, which formula adds all numbers from cell B2 to B10?',
        options: { A: '=ADD(B2-B10)', B: '=SUM(B2:B10)', C: '=COUNT(B2:B10)', D: '=TOTAL(B2,B10)' },
        correctOption: 'B',
        marks: 4,
        negativeMarks: 0,
        explanation: '=SUM(B2:B10) calculates the sum of the range B2 through B10.',
      },
      {
        section: 'Workplace Communication',
        questionText: 'What makes a professional job application email effective?',
        options: {
          A: 'Blank subject line and slang',
          B: 'Clear subject line, concise introduction, and attached PDF resume',
          C: 'All capital letters throughout',
          D: 'Sending 10 duplicate emails',
        },
        correctOption: 'B',
        marks: 4,
        negativeMarks: 0,
        explanation: 'A clear subject, brief polite message, and PDF resume make applications easy to review.',
      },
      {
        section: 'Problem Solving',
        questionText: 'A project needs 120 notebooks. Each bundle has 15 notebooks. How many bundles should be ordered?',
        options: { A: '6 bundles', B: '7 bundles', C: '8 bundles', D: '9 bundles' },
        correctOption: 'C',
        marks: 4,
        negativeMarks: 0,
        explanation: '120 / 15 = 8 bundles.',
      },
    ],
  },
]);
