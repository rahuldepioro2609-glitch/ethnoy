export type SchoolAppRole = 'student' | 'parent' | 'teacher' | 'school_admin';

export interface SchoolBranding {
  instituteId: string;
  instituteCode: string;
  instituteName: string;
  tagline: string;
}

export interface OrganizationMembership {
  instituteId: string;
  instituteCode: string;
  instituteName: string;
  tagline: string;
  role: SchoolAppRole;
  accountId: string;
  accountSource: 'school_app' | 'center_owner';
  isCurrent: boolean;
}

export interface SchoolAccount {
  id: string;
  instituteId: string;
  role: SchoolAppRole;
  fullName: string;
  loginId: string;
  mobile?: string;
  email?: string;
  classOrBatch: string;
  rollOrEmpCode: string;
  linkedStudentAccountId: string | null;
  status?: 'active' | 'suspended';
  lastLoginAt?: string | null;
  createdAt?: string | null;
}

export interface AuthSession {
  token: string;
  expiresAt: string;
  account: SchoolAccount;
  institute: SchoolBranding;
  linkedStudent: SchoolAccount | null;
}

export interface AuthorizedChildSummary {
  studentAccountId: string;
  fullName: string;
  classOrBatch: string;
  rollNo: string;
  relationship: string;
}

export interface ParentOverviewResponse {
  children: AuthorizedChildSummary[];
  activeChild: AuthorizedChildSummary | null;
  attendance: {
    total: number;
    present: number;
    absent: number;
    late: number;
    percent: number;
    todayStatus: string | null;
  };
  homework: {
    total: number;
    submitted: number;
    pending: number;
  };
  recentResults: ReportCardItem[];
  averageScorePct: number;
}

export interface ParentLinkItem {
  id: string;
  parentAccountId: string;
  parentName: string;
  parentLoginId: string;
  studentAccountId: string;
  studentName: string;
  classOrBatch: string;
  rollNo: string;
  relationship: 'Parent' | 'Father' | 'Mother' | 'Guardian';
  status: 'pending' | 'approved' | 'revoked';
  verifiedAt: string | null;
  createdAt: string | null;
}

export interface AcademicYearItem {
  id: string;
  label: string;
  startDate: string;
  endDate: string;
  isCurrent: boolean;
  status: string;
}

export interface ClassSectionItem {
  id: string;
  academicYearId: string | null;
  gradeName: string;
  sectionName: string;
  displayName: string;
  roomLabel: string;
  classTeacherAccountId: string | null;
  classTeacherName: string;
}

export interface SubjectItem {
  id: string;
  classSectionId: string;
  classLabel: string;
  name: string;
  code: string;
  iconKey: string;
  accentColor: string;
  teacherAccountId: string | null;
  teacherName: string;
  status: 'active' | 'completed';
  lessonCount: number;
  progressPct: number;
}

export interface TimetableEntryItem {
  id: string;
  classSectionId: string | null;
  classLabel: string;
  subjectId: string | null;
  subjectName: string;
  teacherName: string;
  dayOfWeek: number;
  startTime: string;
  endTime: string;
  roomLabel: string;
  entryType: 'class' | 'break' | 'assembly' | 'lab';
  changeNotice: string;
}

export interface LessonItem {
  id: string;
  subjectId: string | null;
  subjectName: string;
  classLabel: string;
  title: string;
  summary: string;
  chapterOrder: number;
  videoUrl: string;
  durationLabel: string;
  notesUrl: string;
  teacherName: string;
  status: 'published' | 'locked' | 'draft';
  progressPct: number;
  completedAt: string | null;
}

export interface HomeworkSubmissionItem {
  id: string;
  homeworkId: string;
  homeworkTitle: string;
  subject: string;
  studentAccountId: string;
  studentName: string;
  classOrBatch: string;
  submissionText: string;
  attachmentUrl: string;
  status: 'submitted' | 'reviewed' | 'needs_revision';
  marksAwarded: number | null;
  teacherFeedback: string;
  submittedAt: string | null;
  reviewedAt: string | null;
}

export interface TestAttemptItem {
  id: string;
  testId: string;
  testTitle: string;
  subject: string;
  studentAccountId?: string;
  studentName?: string;
  classOrBatch?: string;
  score: number;
  maxScore: number;
  percentage: number;
  passed: boolean;
  correctCount?: number;
  wrongCount?: number;
  unansweredCount?: number;
  status?: string;
  submittedAt: string | null;
}

export interface LiveClassItem {
  id: string;
  title: string;
  subject: string;
  batchName: string;
  teacherName?: string;
  provider?: string;
  scheduleLabel?: string;
  status?: string;
  youtubeLiveUrl?: string;
  zoomJoinUrl?: string;
  obsPlaybackUrl?: string;
}

export interface RecordedVideoItem {
  id: string;
  title: string;
  subject: string;
  batchName: string;
  durationLabel?: string;
  sourceType?: string;
  youtubeUrl?: string;
  fileName?: string;
}

export interface PdfMaterialItem {
  id: string;
  title: string;
  subject: string;
  batchName: string;
  category?: string;
  fileName?: string;
  sizeBytes?: number;
}

export interface TestQuestionItem {
  id: string;
  prompt: string;
  optionA: string;
  optionB: string;
  optionC: string;
  optionD: string;
  correctOption: 'A' | 'B' | 'C' | 'D';
  marks: number;
}

export interface TestItem {
  id: string;
  title: string;
  subject: string;
  classBatch?: string;
  durationMinutes?: number;
  totalMarks?: number;
  passingMarks?: number;
  negativeMarking?: number;
  status?: string;
  questionCount?: number;
  questions?: TestQuestionItem[];
}

export interface HomeworkItem {
  id: string;
  batchName: string;
  subject: string;
  title: string;
  description?: string;
  dueDate: string;
  attachmentUrl?: string;
  createdByName: string;
  createdAt: string | null;
}

export interface NoticeItem {
  id: string;
  title: string;
  body: string;
  audience: 'all' | 'students' | 'parents' | 'teachers';
  priority: 'normal' | 'important' | 'urgent';
  createdByName: string;
  createdAt: string | null;
}

export interface DashboardResponse {
  institute: SchoolBranding;
  role: SchoolAppRole;
  kpis: {
    studentsCount: number;
    parentsCount: number;
    teachersCount: number;
    liveClassesCount: number;
    recordedVideosCount: number;
    pdfMaterialsCount: number;
    publishedTestsCount: number;
    attendancePercent: number;
    presentCount: number;
    absentCount: number;
    feePaidInr: number;
    feePendingInr: number;
  };
  upcomingLiveClasses: LiveClassItem[];
  recentHomework: HomeworkItem[];
  recentNotices: NoticeItem[];
}

export interface AttendanceRecord {
  id: string;
  batchName: string;
  attendanceDate: string;
  status: 'present' | 'absent' | 'late';
  remarks: string;
}

export interface AttendanceRosterItem {
  studentAccountId: string;
  fullName: string;
  classOrBatch: string;
  rollNo: string;
  status: 'present' | 'absent' | 'late' | null;
  remarks: string;
}

export interface FeeItem {
  id: string;
  studentAccountId: string;
  studentName: string;
  classOrBatch: string;
  feeTitle: string;
  termLabel: string;
  amountInr: number;
  dueDate: string;
  status: 'pending' | 'paid' | 'overdue';
  paymentMode: string;
  receiptRef: string;
  paidAt: string | null;
  createdAt: string | null;
}

export interface ReportCardItem {
  id: string;
  studentAccountId: string;
  studentName: string;
  classOrBatch: string;
  examTitle: string;
  subject: string;
  marksObtained: number;
  maxMarks: number;
  percentage: number;
  grade: string;
  remarks: string;
  publishedAt: string | null;
}
