export type McqThemeKey = 'midnight' | 'classroom' | 'emerald' | 'gradient';

export interface McqThemePreset {
  key: McqThemeKey;
  label: string;
  stageClass: string;
  questionTextClass: string;
  optionClass: string;
  optionActiveClass: string;
  swatchClass: string;
}

export const MCQ_THEMES: readonly McqThemePreset[] = [
  {
    key: 'emerald',
    label: 'Emerald',
    stageClass: 'bg-gradient-to-br from-[#06281E] via-[#0A4D38] to-[#06281E] text-white',
    questionTextClass: 'text-white',
    optionClass: 'border-emerald-300/30 bg-white/10 text-white hover:bg-white/15',
    optionActiveClass: 'border-emerald-300 bg-gradient-to-r from-emerald-600 to-emerald-500 text-white shadow-lg',
    swatchClass: 'bg-gradient-to-br from-[#064E3B] to-[#10B981]',
  },
  {
    key: 'midnight',
    label: 'Midnight Navy',
    stageClass: 'bg-gradient-to-br from-[#081229] via-[#102042] to-[#081229] text-white',
    questionTextClass: 'text-white',
    optionClass: 'border-slate-500/40 bg-white/10 text-white hover:bg-white/15',
    optionActiveClass: 'border-emerald-400 bg-emerald-600 text-white shadow-lg',
    swatchClass: 'bg-gradient-to-br from-[#0B1736] to-[#1E3A8A]',
  },
  {
    key: 'classroom',
    label: 'Classroom White',
    stageClass: 'bg-gradient-to-br from-white via-slate-50 to-indigo-50/40 text-slate-900',
    questionTextClass: 'text-slate-900',
    optionClass: 'border-slate-300 bg-white text-slate-900 hover:border-indigo-400',
    optionActiveClass: 'border-emerald-600 bg-emerald-600 text-white shadow-md',
    swatchClass: 'bg-gradient-to-br from-white to-slate-200 border border-slate-300',
  },
  {
    key: 'gradient',
    label: 'Gradient',
    stageClass: 'bg-gradient-to-br from-[#311068] via-[#5B21B6] to-[#1E1B4B] text-white',
    questionTextClass: 'text-white',
    optionClass: 'border-purple-300/35 bg-white/10 text-white hover:bg-white/15',
    optionActiveClass: 'border-emerald-300 bg-emerald-500 text-white shadow-lg',
    swatchClass: 'bg-gradient-to-br from-[#6D28D9] via-[#A855F7] to-[#EC4899]',
  },
];

export const MCQ_PLATFORM_COMMISSION_PERCENT = 10;
export const MCQ_MIN_PAYOUT_INR = 1000;
export const MCQ_MIN_PAYOUT_PAISE = 100_000;
export const MCQ_FREE_TRIAL_VIDEOS = 3;
export const MCQ_FREE_TRIAL_MINUTES = 30;
export const MCQ_FREE_TRIAL_SECONDS = 3 * 30 * 60; // 5,400 sec
export const MCQ_LOW_BALANCE_THRESHOLD_SECONDS = 3600;
export const MCQ_STUDENT_FREE_TESTS = 5;
export const MCQ_STUDENT_MONTHLY_PASS_INR = 200;
export const MCQ_STUDENT_MONTHLY_PASS_PAISE = 20000;
export const MCQ_STUDENT_ACADEMY_SHARE_PER_TEST_PAISE = 1000;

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
  questionImageUrl?: string;
  options: string[];
  optionImages?: string[];
  correctIndex?: number | null;
  explanation?: string | null;
  points?: number;
  negativeMarks?: number;
  sectionName?: string;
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
  description?: string;
  questionCount: number;
  pricePaise: number;
  durationMinutes?: number;
  marksPerQuestion?: number;
  negativeMarks?: number;
  platformCommissionPercent: number;
  createdAt: string;
}

export interface McqSessionSummary {
  id: string;
  teacherId: string;
  teacherName: string;
  title: string;
  subject: string;
  chapter?: string;
  description: string;
  youtubeUrl: string | null;
  youtubeVideoId: string | null;
  themeKey: McqThemeKey;
  tickerText: string;
  timerSeconds: number;
  status: 'draft' | 'live' | 'ended' | 'cancelled';
  currentQuestionIndex: number;
  revealedOptionIndex: number | null;
  showExplanation: boolean;
  isFreeTrial: boolean;
  maxDurationMinutes: number;
  questionCount: number;
  noteCount: number;
  testSeriesId: string | null;
  batchId?: string | null;
  batchName?: string | null;
  streamMode?: 'eltnoy_live' | 'youtube' | 'audio_board' | string;
  accessMode?: 'batch_only' | 'invite_code' | 'public_youtube' | string;
  inviteCode?: string | null;
  scheduledAt?: string | null;
  durationMinutes?: number;
  timezone?: string;
  recurringRule?: 'none' | 'daily' | 'weekdays' | 'weekly' | string;
  recordingEnabled?: boolean;
  attachedPdfId?: string | null;
  allowChat?: boolean;
  allowPolls?: boolean;
  maxConcurrentViewers?: number;
  activeViewers?: number;
  startedAt: string | null;
  endedAt: string | null;
  cancelledAt?: string | null;
  createdAt: string;
}

export interface LiveStudioSessionItem {
  id: string;
  batchId: string | null;
  batchName: string | null;
  teacherId: string;
  teacherName: string;
  title: string;
  subject: string;
  chapter: string;
  description: string;
  streamMode: 'eltnoy_live' | 'youtube' | 'audio_board' | string;
  accessMode: 'batch_only' | 'invite_code' | 'public_youtube' | string;
  youtubeUrl: string | null;
  youtubeVideoId: string | null;
  inviteCode: string | null;
  status: 'draft' | 'live' | 'ended' | 'cancelled';
  scheduledAt: string | null;
  durationMinutes: number;
  timezone: string;
  recurringRule: 'none' | 'daily' | 'weekdays' | 'weekly' | string;
  recordingEnabled: boolean;
  attachedPdfId: string | null;
  allowChat: boolean;
  allowPolls: boolean;
  maxConcurrentViewers: number;
  questionCount: number;
  activeViewers: number;
  startedAt: string | null;
  endedAt: string | null;
  cancelledAt: string | null;
  createdAt: string | null;
  updatedAt: string | null;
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
  creditsSeconds: number;
  earningsPaise: number;
  wallet2TestPaise: number;
  paidOutPaise: number;
  storageQuotaBytes: number;
  storageUsedBytes: number;
  storageReservedBytes?: number;
  totalSessionsCompleted: number;
}

export interface McqStoragePack {
  code: 'STORAGE_10GB_199' | 'STORAGE_50GB_499' | 'STORAGE_200GB_1499';
  label: string;
  gb: number;
  bytes: number;
  amountPaise: number;
  amountInr: number;
  highlight?: boolean;
}

export const MCQ_STORAGE_PACKS: readonly McqStoragePack[] = [
  { code: 'STORAGE_10GB_199', label: '10 GB Cloud', gb: 10, bytes: 10 * 1024 * 1024 * 1024, amountPaise: 19900, amountInr: 199 },
  { code: 'STORAGE_50GB_499', label: '50 GB Pro Cloud', gb: 50, bytes: 50 * 1024 * 1024 * 1024, amountPaise: 49900, amountInr: 499, highlight: true },
  { code: 'STORAGE_200GB_1499', label: '200 GB Academy Cloud', gb: 200, bytes: 200 * 1024 * 1024 * 1024, amountPaise: 149900, amountInr: 1499 },
];

export interface McqStorageOrder {
  id: string;
  packCode: string;
  gb: number;
  bytes: number;
  amountPaise: number;
  utrNumber: string | null;
  status: 'pending_verification' | 'approved' | 'rejected';
  createdAt: string;
}

export interface McqRecordingItem {
  id: string;
  teacherId: string;
  teacherName: string;
  sessionId: string | null;
  title: string;
  description?: string;
  subject: string;
  courseName?: string;
  chapterName?: string;
  sourceType?: 'upload' | 'browser_record' | 'live_session' | 'youtube_link';
  externalProvider?: string | null;
  externalVideoId?: string | null;
  thumbnailUrl?: string | null;
  mimeType: string;
  sizeBytes: number;
  originalSizeBytes: number;
  durationSeconds: number;
  durationMs?: number;
  compressionPreset: string;
  mediaState?: 'uploading' | 'processing' | 'ready' | 'failed';
  publicationState?: 'draft' | 'scheduled' | 'published';
  visibility?: 'private' | 'batches' | 'public';
  isPublic: boolean;
  publishAt?: string | null;
  publishedAt?: string | null;
  version?: number;
  status: 'active' | 'archived';
  deletedAt?: string | null;
  purgeAfter?: string | null;
  batchIds?: string[];
  batchTitles?: string[];
  streamUrl: string;
  createdAt: string;
  updatedAt?: string;
}

export interface McqRecordingBatchOption {
  id: string;
  title: string;
  subject: string;
  status: string;
}

export interface McqRecordingStorageState {
  hasCloudPlan: boolean;
  quotaBytes: number;
  usedBytes: number;
  reservedBytes: number;
  remainingBytes: number;
  maxFileBytes: number;
  allowedMimeTypes: string[];
  canUpload: boolean;
  isLocalOnly: boolean;
  planExpiredWithVideos: boolean;
  activeCount: number;
  trashCount: number;
  trashRetentionDays: number;
}

export interface McqChannelProfile {
  userId: string;
  handle: string;
  channelName: string;
  tagline: string;
  bio: string;
  youtubeChannelUrl: string | null;
  youtubeLiveUrl: string | null;
  youtubeLiveVideoId: string | null;
  bannerTagline: string;
  accentColor: string;
  logoUrl?: string;
  bannerUrl?: string;
  isPublic: boolean;
  followerCount: number;
  isFollowing?: boolean;
  sessionCount?: number;
  liveSessionId?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface McqPayoutRequest {
  id: string;
  teacherId: string;
  amountPaise: number;
  payoutMethod: 'upi' | 'bank';
  upiId: string | null;
  bankAccountHolder: string | null;
  bankAccountNumber: string | null;
  bankIfsc: string | null;
  status: 'pending' | 'approved' | 'paid' | 'rejected';
  adminNote: string;
  createdAt: string;
}

export interface McqRechargePack {
  code: string;
  label: string;
  hours: number;
  minutes: number;
  seconds: number;
  amountPaise: number;
  amountInr: number;
  highlight?: boolean;
}

export const MCQ_RECHARGE_PACKS: readonly McqRechargePack[] = [
  { code: 'PACK_199_30H', label: 'Starter Pack', hours: 30, minutes: 1800, seconds: 108_000, amountPaise: 19900, amountInr: 199, highlight: true },
  { code: 'PACK_299_60H', label: 'Educator Pro', hours: 60, minutes: 3600, seconds: 216_000, amountPaise: 29900, amountInr: 299 },
  { code: 'PACK_499_120H', label: 'Academy Pack', hours: 120, minutes: 7200, seconds: 432_000, amountPaise: 49900, amountInr: 499 },
];

export interface McqTeacherAccount {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  fullName: string;
  phone: string;
  address: string;
  channelName: string;
  logoUrl: string;
  subject: string;
  bio: string;
  emailVerified: boolean;
  emailVerifiedAt: string | null;
  aadhaarLast4: string;
  aadhaarName: string;
  status: 'pending_approval' | 'approved' | 'rejected';
  adminNote: string;
  approvedAt: string | null;
  createdAt: string;
}

export interface McqStudentAccount {
  id: string;
  email: string;
  phone?: string | null;
  phoneVerified?: boolean;
  selectedChannelHandle?: string | null;
  fullName: string;
  emailVerified: boolean;
  hasPassword: boolean;
  freeTestsRemaining: number;
  passExpiresAt: string | null;
  hasActivePass: boolean;
  createdAt: string;
}

export interface McqStudentPassOrder {
  id: string;
  studentId: string;
  amountPaise: number;
  days: number;
  utrNumber: string | null;
  status: 'pending_verification' | 'approved' | 'rejected';
  createdAt: string;
}

export interface McqLeaderboardEntry {
  rank: number;
  studentName: string;
  score: number;
  total: number;
  marksObtained?: number;
  maxMarks?: number;
  percentage: number;
  timeTakenSeconds: number;
  isCurrentUser?: boolean;
}

export interface McqAttemptResult {
  score: number;
  total: number;
  marksObtained?: number;
  maxMarks?: number;
  marksPerQuestion?: number;
  negativeMarks?: number;
  percentage: number;
  correctCount?: number;
  wrongCount?: number;
  skippedCount?: number;
  accuracy?: number;
  timeTakenSeconds?: number;
  rank?: number | null;
  totalParticipants?: number;
  percentile?: number | null;
  leaderboard?: McqLeaderboardEntry[];
  breakdown: Array<{
    questionId: string;
    selectedIndex: number | null;
    correctIndex: number;
    isCorrect: boolean;
    explanation: string;
  }>;
}

export interface McqStudentAttemptItem {
  id: string;
  testSeriesId: string;
  testTitle: string;
  subject: string;
  teacherName: string;
  score: number;
  totalQuestions: number;
  marksObtained: number;
  maxMarks: number;
  marksPerQuestion: number;
  negativeMarks: number;
  correctCount: number;
  wrongCount: number;
  skippedCount: number;
  percentage: number;
  timeTakenSeconds: number;
  isFreeTrial: boolean;
  createdAt: string;
}

export interface McqStudentAttemptSummary {
  totalAttempts: number;
  avgPercentage: number;
  bestPercentage: number;
  totalQuestionsSolved: number;
}

export type McqBankCategory = 'bank' | 'mock_test' | 'pyq';
export type McqBankVisibility = 'private' | 'public';

export type McqDistributionMode = 'private' | 'b2b' | 'b2c' | 'both' | 'free';

export interface McqQuestionBankFolder {
  id: string;
  teacherId: string;
  name: string;
  subject: string;
  chapterName: string;
  examLevel: string;
  language: string;
  visibility: McqBankVisibility;
  isFree: boolean;
  pricePaise: number;
  category: McqBankCategory;
  shareSlug: string;
  shuffleQuestions: boolean;
  shuffleOptions: boolean;
  isPublished: boolean;
  allowPyqPurchase: boolean;
  description: string;
  questionCount: number;
  targetQuestionCount?: number;
  durationMinutes?: number;
  launchAt?: string | null;
  testMode?: 'single' | 'group';
  distributionMode?: McqDistributionMode;
  b2bSharePercent?: number;
  createdAt: string;
  updatedAt: string;
}

export interface McqBankQuestionItem {
  id: string;
  folderId: string;
  teacherId: string;
  questionText: string;
  questionImageUrl: string;
  options: string[];
  optionImages: string[];
  correctIndex: number;
  explanation: string;
  difficulty: string;
  points: number;
  negativeMarks?: number;
  sectionName?: string;
  createdAt: string;
}

export interface McqMartBankItem extends McqQuestionBankFolder {
  academyName: string;
  academyLogoUrl: string;
  teacherName: string;
  channelHandle: string;
}

export interface McqExamAnalyticsRow {
  id: string;
  studentName: string;
  studentEmail: string;
  testTitle: string;
  subject: string;
  visibility: McqBankVisibility;
  score: number;
  total: number;
  marksObtained: number;
  maxMarks: number;
  percentage: number;
  correctCount: number;
  wrongCount: number;
  skippedCount: number;
  createdAt: string;
}

export interface McqExamAnalyticsSummary {
  totalAttempts: number;
  uniqueStudents: number;
  avgPercentage: number;
  highestPercentage: number;
  publicAttempts: number;
  privateAttempts: number;
}

export interface McqPdfMartItem {
  id: string;
  teacherId: string;
  title: string;
  subject: string;
  description: string;
  fileUrl: string;
  defaultPricePaise: number;
  platformCommissionPercent: number;
  storageKey?: string | null;
  originalSizeBytes?: number;
  compressedSizeBytes?: number;
  compressionRatioPercent?: number;
  isActive: boolean;
  isPrintable?: boolean;
  allowPrint?: boolean;
  allowDownload?: boolean;
  authorName?: string;
  coverImageUrl?: string;
  batchName?: string;
  examCategory?: string;
  language?: string;
  tags?: string[];
  collectionId?: string | null;
  pageCount?: number;
  previewPageLimit?: number;
  visibility?: 'public' | 'unlisted' | 'students_only' | 'private' | string;
  studentAccess?: 'all' | 'enrolled' | 'purchasers' | string;
  viewCount?: number;
  readerCount?: number;
  createdAt: string;
  updatedAt: string;
}

export interface McqPdfCollection {
  id: string;
  teacherId: string;
  name: string;
  description: string;
  subject: string;
  examCategory: string;
  coverImageUrl: string;
  sortOrder: number;
  isPublished: boolean;
  bookCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface McqPdfAnalyticsSummary {
  totalPublications: number;
  publishedCount: number;
  draftCount: number;
  freeCount: number;
  paidCount: number;
  totalViews: number;
  totalReaders: number;
  totalSalesCount: number;
  totalGrossPaise: number;
  totalCreatorEarningsPaise: number;
  storageUsedBytes: number;
  storageSavedBytes: number;
}

export interface McqPdfPublicationAnalytics {
  id: string;
  title: string;
  subject: string;
  isActive: boolean;
  pricePaise: number;
  pageCount: number;
  viewCount: number;
  readerCount: number;
  avgReadingProgress: number;
  salesCount: number;
  grossPaise: number;
  creatorSharePaise: number;
  storageBytes: number;
}

export interface McqPdfPurchaseRecord {
  id: string;
  pdfId: string;
  pdfTitle: string;
  studentName: string;
  studentEmail: string;
  amountPaise: number;
  creatorSharePaise: number;
  gateway: string;
  utrNumber?: string | null;
  status: string;
  createdAt: string;
}

export interface McqPdfStorefrontSettings {
  headline: string;
  subheadline: string;
  featuredPdfId: string | null;
  accentColor: string;
  showFreeShelf: boolean;
  showPopularShelf: boolean;
  defaultPreviewPages: number;
}

export interface McqPdfReadingProgress {
  pdfId: string;
  currentPage: number;
  totalPages: number;
  progressPercent: number;
  lastReadAt?: string;
}

export interface McqPdfBookmark {
  id: string;
  pdfId?: string;
  pageNumber: number;
  label: string;
  createdAt?: string;
}

export interface McqMartFolderTestSummary {
  id: string;
  name: string;
  subject: string;
  examLevel: string;
  chapterName: string;
  language: string;
  questionCount: number;
  targetQuestionCount: number;
  shuffleQuestions: boolean;
  shuffleOptions: boolean;
}

export interface McqMartFolderItem {
  id: string;
  teacherId: string;
  parentFolderId: string | null;
  name: string;
  description: string;
  iconKey: string;
  logoUrl: string;
  sellB2c: boolean;
  b2cPricePaise: number;
  sellB2b: boolean;
  b2bPricePaise: number;
  b2bSharePercent?: number;
  b2bDemoTestIds?: string[];
  validityDays?: number;
  freeDemoDays?: number;
  minFloorPricePaise?: number;
  isImportedB2b?: boolean;
  isPublished: boolean;
  sortOrder: number;
  testIds: string[];
  tests?: McqMartFolderTestSummary[];
  createdAt: string;
  updatedAt: string;
}

export interface McqQuestionReportItem {
  id: string;
  teacherId: string;
  testId: string;
  questionId: string;
  questionNumber: number;
  reason: string;
  details: string;
  reporterName: string;
  status: 'open' | 'resolved';
  resolvedAt: string | null;
  createdAt: string;
}
