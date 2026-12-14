export type SchoolAppRole = 'student' | 'parent' | 'teacher' | 'school_admin';

export interface SchoolBranding {
  instituteId: string;
  instituteCode: string;
  instituteName: string;
  tagline: string;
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

export interface TestItem {
  id: string;
  title: string;
  subject: string;
  classBatch?: string;
  durationMinutes?: number;
  totalMarks?: number;
  passingMarks?: number;
  status?: string;
  questionCount?: number;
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
