export interface McqQuestionInput {
  questionText: string;
  options: string[];
  correctIndex: number;
  explanation: string;
}

export interface McqQuestionView {
  id: string;
  orderIndex: number;
  questionText: string;
  options: string[];
  correctIndex?: number | null;
  explanation?: string | null;
}

export interface McqNoteItem {
  id: string;
  sessionId: string;
  title: string;
  description: string;
  fileUrl: string;
  pricePaise: number;
  platformCommissionPercent: number;
  createdAt: string;
}

export interface McqTestSeriesSummary {
  id: string;
  sessionId: string;
  teacherName: string;
  title: string;
  subject: string;
  questionCount: number;
  pricePaise: number;
  platformCommissionPercent: number;
  createdAt: string;
}

export interface McqSessionSummary {
  id: string;
  teacherId: string;
  teacherName: string;
  title: string;
  subject: string;
  description: string;
  youtubeUrl: string | null;
  youtubeVideoId: string | null;
  status: 'draft' | 'live' | 'ended';
  currentQuestionIndex: number;
  revealedOptionIndex: number | null;
  showExplanation: boolean;
  isFreeTrial: boolean;
  maxDurationMinutes: number;
  questionCount: number;
  noteCount: number;
  testSeriesId: string | null;
  startedAt: string | null;
  endedAt: string | null;
  createdAt: string;
}

export interface McqSessionDetail extends McqSessionSummary {
  questions: McqQuestionView[];
  notes: McqNoteItem[];
  testSeries: McqTestSeriesSummary | null;
}

export interface McqWallet {
  userId: string;
  freeTrialsRemaining: number;
  freeTrialMinutes: number;
  creditsMinutes: number;
  totalSessionsCompleted: number;
}

export interface McqRechargePack {
  code: string;
  label: string;
  hours: number;
  minutes: number;
  amountPaise: number;
  amountInr: number;
  highlight?: boolean;
}

export const MCQ_RECHARGE_PACKS: readonly McqRechargePack[] = [
  { code: 'PACK_199_30H', label: 'Starter Pack', hours: 30, minutes: 1800, amountPaise: 19900, amountInr: 199 },
  { code: 'PACK_299_60H', label: 'Educator Pro', hours: 60, minutes: 3600, amountPaise: 29900, amountInr: 299, highlight: true },
  { code: 'PACK_499_120H', label: 'Academy Pack', hours: 120, minutes: 7200, amountPaise: 49900, amountInr: 499 },
];

export interface McqAttemptResult {
  score: number;
  total: number;
  percentage: number;
  breakdown: Array<{
    questionId: string;
    selectedIndex: number | null;
    correctIndex: number;
    isCorrect: boolean;
    explanation: string;
  }>;
}
