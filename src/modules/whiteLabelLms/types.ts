export type PortalNavKey =
  | 'dashboard'
  | 'courses'
  | 'live-classes'
  | 'live-mcq'
  | 'test-series'
  | 'study-material'
  | 'digital-library'
  | 'syllabus'
  | 'report-card'
  | 'result'
  | 'certificate'
  | 'performance'
  | 'share-earn'
  | 'notifications'
  | 'profile'
  | 'support'
  | 'settings';

export interface PortalBranding {
  instituteId: string;
  slug: string;
  instituteName: string;
  shortName: string;
  tagline: string;
  logoUrl: string | null;
  faviconUrl: string | null;
  buildingImageUrl: string | null;
  loginBackgroundUrl: string | null;
  colors: {
    primary: string;
    navy: string;
    secondary: string;
    accent: string;
    background: string;
  };
  supportEmail: string | null;
  supportPhone: string | null;
  websiteUrl: string | null;
  socialLinks: Record<string, string>;
  studentIdPrefix: string;
  studentIdFormat: string;
  footerText: string | null;
  privacyPolicyUrl: string | null;
  termsUrl: string | null;
  customDomain: string | null;
  rewards: {
    enabled: boolean;
    referralCreditInr: number;
    couponThresholdCredits: number;
    couponValueInr: number;
    termsText: string | null;
  };
  defaultLanguage: 'en' | 'hi';
}

export interface PortalStudentProfile {
  id: string;
  name: string;
  studentCode: string;
  classLabel: string;
  batchLabel: string;
  photoUrl: string | null;
}

export interface PortalBannerItem {
  id: string;
  title: string;
  subtitle: string;
  highlights: string[];
  ctaLabel: string;
  ctaDestination: string;
  desktopImageUrl: string | null;
  mobileImageUrl: string | null;
}

export interface PortalLiveClassItem {
  id: string;
  title: string;
  instructor: string;
  scheduleLabel: string;
  status: 'live' | 'scheduled' | 'recorded';
  startedAt: string;
  reminderEnabled: boolean;
}

export interface PortalCourseCard {
  id: string;
  title: string;
  category: string;
  thumbnailUrl: string | null;
  completionPct: number;
  status: 'In Progress' | 'Continue' | 'Completed' | 'Not Started';
}

export interface PortalNotificationItem {
  id: string;
  title: string;
  message: string;
  createdAt: string;
  isRead: boolean;
}

export interface PortalLearningProgress {
  completed: number;
  inProgress: number;
  notStarted: number;
  total: number;
  percent: number;
  statusMessage: string;
}

export interface PortalStudyStreak {
  streakDays: number;
  weekDays: Array<{
    day: 'Mon' | 'Tue' | 'Wed' | 'Thu' | 'Fri' | 'Sat' | 'Sun';
    date: string;
    active: boolean;
  }>;
  activeDaysThisWeek: number;
  encouragement: string;
}

export interface PortalRewardsSummary {
  enabled: boolean;
  referralCode: string | null;
  availableCredits: number;
  pendingCredits: number;
  redeemedCredits: number;
  referralCreditInr: number;
  couponThresholdCredits: number;
  couponValueInr: number;
}

export interface PortalDashboardPayload {
  branding: PortalBranding;
  banners: PortalBannerItem[];
  learningProgress: PortalLearningProgress;
  courses?: PortalCourseCard[];
  upcomingLiveClasses: PortalLiveClassItem[];
  latestReportCard: {
    id: string;
    exam_title: string;
    subject: string;
    marks_obtained: number;
    max_marks: number;
    grade: string;
    updated_at: string;
  } | null;
  latestResult: {
    id: string;
    raw_score: number;
    max_score: number;
    percentage: number;
    qualifying_status: string;
    published_at: string;
  } | null;
  latestCertificate: {
    id: string;
    certificate_number: string;
    verify_token: string;
    course_or_achievement: string;
    issued_at: string;
    status: string;
  } | null;
  notifications: PortalNotificationItem[];
  rewardsSummary: PortalRewardsSummary;
  studyStreak: PortalStudyStreak;
}

export interface PortalSearchResult {
  id: string;
  title: string;
  subtitle: string;
  type: 'course' | 'syllabus' | 'live_class' | string;
}
