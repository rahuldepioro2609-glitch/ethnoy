import React, { useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Award,
  BarChart3,
  BookOpen,
  Calendar,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  FileCheck2,
  Globe,
  GraduationCap,
  Layers,
  Laptop,
  MessageSquare,
  MonitorPlay,
  Play,
  School,
  ShieldCheck,
  Sparkles,
  Tag,
  TrendingUp,
  Users,
  Video,
  Zap,
} from 'lucide-react';
import { BrandLogo } from './BrandLogo';

export type ProductSlug = 'school-erp' | 'lms' | 'live-meet' | 'online-exam';

interface ProductShowcasePageProps {
  product: ProductSlug;
  onNavigate: (path: string) => void;
  onBookDemo: () => void;
  onOpenLogin: () => void;
}

interface FeatureCardItem {
  title: string;
  description?: string;
  bullets: string[];
  image: string;
  imgPosition?: string;
  badgeText?: string;
}

interface AdvantageItem {
  title: string;
  description: string;
  icon: React.ComponentType<{ className?: string }>;
}

const PRODUCT_TABS: Array<{ slug: ProductSlug; label: string; path: string; icon: React.ComponentType<{ className?: string }> }> = [
  { slug: 'school-erp', label: 'School ERP', path: '/products/school-erp', icon: School },
  { slug: 'lms', label: 'ELTNOY LMS', path: '/products/lms', icon: Layers },
  { slug: 'live-meet', label: 'ELTNOY Live Meet', path: '/products/live-meet', icon: Video },
  { slug: 'online-exam', label: 'ELTNOY Online Exam', path: '/products/online-exam', icon: ClipboardCheck },
];

// ---------------------------------------------------------------------------
// 1. SCHOOL ERP — "Exams, Staff & School Operations" (10 cards, 2-col layout)
// ---------------------------------------------------------------------------
const SCHOOL_ERP_FEATURES: FeatureCardItem[] = [
  {
    title: 'Examination & Marksheets',
    description: 'Plan and manage school examinations, enter marks and generate marksheets.',
    bullets: ['Exam schedules', 'Subject marks entry', 'Approved marksheets'],
    image: '/assets/gallery-classroom.jpg',
    imgPosition: 'object-center',
  },
  {
    title: 'Transfer Certificates & Documents',
    description: 'Manage student documents, including transfer certificates and other school records.',
    bullets: ['TC records', 'Student file library', 'Certificate requests'],
    image: '/assets/cert-coi.jpg',
    imgPosition: 'object-center',
  },
  {
    title: 'Staff & HR Management',
    description: 'Manage school staff information, attendance, leave and roles.',
    bullets: ['Staff profiles', 'Attendance and leave', 'Role allocation'],
    image: '/assets/ads/ngo-staff-erp.jpg',
    imgPosition: 'object-top',
  },
  {
    title: 'Payroll Records',
    description: 'Manage salary structure, process approved payroll and maintain payment history.',
    bullets: ['Salary structure', 'Approved payroll records', 'Payment history'],
    image: '/assets/ads/csr-project-file.jpg',
    imgPosition: 'object-center',
  },
  {
    title: 'School Transport',
    description: 'Organise and manage school transport, routes and student allocation.',
    bullets: ['Route and stop records', 'Student allocation', 'Transport attendance'],
    image: '/assets/academy/slide-5.jpg',
    imgPosition: 'object-center',
  },
  {
    title: 'Library Management',
    description: 'Manage the school library, book records and inventory with ease.',
    bullets: ['Book catalogues', 'Issue and return', 'Inventory records'],
    image: '/assets/gallery-books.jpg',
    imgPosition: 'object-center',
  },
  {
    title: 'Hostel Management',
    description: 'Manage school hostels, room allocation and student stay records.',
    bullets: ['Room allocation', 'Approved student registers', 'Hostel attendance'],
    image: '/assets/eltnoy-institutions.jpg',
    imgPosition: 'object-center',
  },
  {
    title: 'Parent Communication',
    description: 'Keep parents informed and engaged with timely updates and meeting management.',
    bullets: ['Approved notices', 'Parent portal', 'Meeting schedules'],
    image: '/assets/gallery-women.jpg',
    imgPosition: 'object-top',
  },
  {
    title: 'Reports & Analytics',
    description: 'Generate clear reports and track key academic and operational activities.',
    bullets: ['Attendance and fees reports', 'Academic reports', 'Operational summaries'],
    image: '/assets/ads/online-survey.jpg',
    imgPosition: 'object-center',
  },
  {
    title: 'Role-Based Access',
    description: 'Manage user roles and access permissions for secure and organised use.',
    bullets: ['Admin and teacher roles', 'Permissions', 'Access controls'],
    image: '/assets/ads/utility-tool-suite.jpg',
    imgPosition: 'object-center',
  },
];

const SCHOOL_ERP_ADVANTAGES: AdvantageItem[] = [
  { title: 'All-in-One School Control', description: 'Admissions, fees, exams, transport, hostel and HR managed from one dashboard.', icon: School },
  { title: 'Zero Paperwork Delays', description: 'Instant marksheets, TCs, fee receipts and approved school certificates.', icon: FileCheck2 },
  { title: 'Transparent Payroll & HR', description: 'Structured staff profiles, leave approvals and clean salary history.', icon: Users },
  { title: 'Parent-School Trust', description: 'Timely notices, attendance alerts and scheduled parent-teacher meetings.', icon: MessageSquare },
  { title: 'Clear Academic Reports', description: 'Track class performance, fee collections and operations in real time.', icon: BarChart3 },
  { title: 'Secure Role Access', description: 'Dedicated permissions for principal, admin, teachers, accountants and staff.', icon: ShieldCheck },
];

// ---------------------------------------------------------------------------
// 2. ELTNOY LMS — "Learning Management System" (12 cards, 3-col layout)
// ---------------------------------------------------------------------------
const LMS_FEATURES: FeatureCardItem[] = [
  {
    title: 'Course Management',
    bullets: ['Create and manage courses.', 'Organise content into modules and lessons.'],
    image: '/assets/gallery-classroom.jpg',
    badgeText: 'Digital Classes & LMS',
  },
  {
    title: 'Live Classes',
    bullets: ['Create approved class links for teachers and students.', 'Host classes with participant controls and track attendance.'],
    image: '/assets/ads/live-training-ngo.jpg',
    badgeText: 'Live Classroom',
  },
  {
    title: 'Recorded Lectures & VOD',
    bullets: ['Upload recorded lessons and videos.', 'Organise a structured video library with easy playback.'],
    image: '/assets/gallery-skills.jpg',
    badgeText: 'Recorded Lectures',
  },
  {
    title: 'Digital Study Material',
    bullets: ['Share learning resources like PDFs, notes and presentations.', 'Keep materials organised and easily accessible for students.'],
    image: '/assets/gallery-books.jpg',
  },
  {
    title: 'Homework & Assignments',
    bullets: ['Assign homework and course assignments to students.', 'Collect student submissions and review with feedback.'],
    image: '/assets/mission-students.jpg',
  },
  {
    title: 'Online Exam & Test Series',
    bullets: ['Create and manage question banks for different subjects.', 'Conduct online assessments and view results quickly.'],
    image: '/assets/eltnoy-cbt-lab.jpg',
  },
  {
    title: 'Student Management',
    bullets: ['Manage student enrolments and profiles.', 'Create student groups and control course access.'],
    image: '/assets/academy/slide-1.jpg',
  },
  {
    title: 'Teacher Dashboard',
    bullets: ['Plan and manage lessons and class activities.', 'Review student progress and assignment submissions.'],
    image: '/assets/hero-women.jpg',
  },
  {
    title: 'Learning Progress',
    bullets: ['Track course completions for each student.', 'View detailed assessment reports to understand learning progress.'],
    image: '/assets/ads/online-survey.jpg',
    badgeText: '75% Progress',
  },
  {
    title: 'Certificates',
    bullets: ['Create approved completion certificates for courses.', 'Issue and manage certificate records easily.'],
    image: '/assets/cert-80g.jpg',
  },
  {
    title: 'Communication & Announcements',
    bullets: ['Send important notices and announcements.', 'Share course updates and conduct moderated discussions.'],
    image: '/assets/gallery-women.jpg',
  },
  {
    title: 'AI Learning Assistant',
    bullets: ['Get simple study explanations for key topics.', 'Generate practice prompts and get teacher review for learning support.'],
    image: '/assets/ads/utility-tool-suite.jpg',
    badgeText: 'AI Powered',
  },
];

const LMS_ADVANTAGES: AdvantageItem[] = [
  { title: 'Learn Anywhere', description: 'Access courses, classes and learning materials from any location.', icon: Laptop },
  { title: 'Centralised Learning', description: 'Manage courses, content, classes, assessments and reports in one place.', icon: Layers },
  { title: 'Flexible Course Delivery', description: 'Conduct live classes, share recorded lessons and provide self-paced learning.', icon: MonitorPlay },
  { title: 'Better Student Progress', description: 'Track completion, assessments and overall learning progress easily.', icon: BarChart3 },
  { title: 'Less Administrative Work', description: 'Automate routine tasks like content sharing, assignments and results.', icon: FileCheck2 },
  { title: 'Teacher & Learner Collaboration', description: 'Enable easy communication, updates and meaningful academic discussions.', icon: Users },
];

// ---------------------------------------------------------------------------
// 3. ELTNOY LIVE MEET — "Meet. Teach. Collaborate." (12 cards + MCQ Highlight)
// ---------------------------------------------------------------------------
const LIVE_MEET_FEATURES: FeatureCardItem[] = [
  {
    title: 'HD Audio & Video Meetings',
    bullets: ['Use camera and microphone controls for smooth meetings.', 'Experience clear and high-quality virtual discussions.'],
    image: '/assets/ads/live-training-ngo.jpg',
    badgeText: 'HD Audio & Video',
  },
  {
    title: 'Live Virtual Classes',
    bullets: ['Conduct scheduled online lessons for students.', 'Deliver engaging, teacher-led class sessions.'],
    image: '/assets/gallery-classroom.jpg',
    badgeText: 'Online Class',
  },
  {
    title: 'Webinar Management',
    bullets: ['Host topic-based sessions for a large audience.', 'Invite and allow approved guests to join the webinar.'],
    image: '/assets/academy/slide-2.jpg',
    badgeText: 'Webinar',
  },
  {
    title: 'Meeting Scheduling',
    bullets: ['Schedule meetings with date and time, with automatic reminders.', 'Share meeting link invitations with participants.'],
    image: '/assets/ads/ngo-staff-erp.jpg',
    badgeText: 'Schedule Meeting',
  },
  {
    title: 'Screen Sharing',
    bullets: ['Present slides, documents and other learning materials in real time.', 'Share your entire screen or a selected application window.'],
    image: '/assets/gallery-skills.jpg',
    badgeText: 'Screen Share',
  },
  {
    title: 'Digital Whiteboard',
    bullets: ['Draw and create diagrams during live sessions.', 'Explain concepts visually for better understanding.'],
    image: '/assets/hero-skill.jpg',
    badgeText: 'Whiteboard',
  },
  {
    title: 'Participant Management',
    bullets: ['Admit only approved guests to join the meeting.', 'Manage participant access during the session.'],
    image: '/assets/mission-students.jpg',
    badgeText: 'Participants',
  },
  {
    title: 'Host Controls',
    bullets: ['Mute, remove and manage screen sharing for participants.', 'Assign co-host permissions to trusted users.'],
    image: '/assets/ads/ngo-mobile-app.jpg',
    badgeText: 'Host Controls',
  },
  {
    title: 'Meeting Chat',
    bullets: ['Use a moderated chat for focused and meaningful discussion.', 'Share permitted resources, such as documents and learning materials.'],
    image: '/assets/ads/social-marketing.jpg',
    badgeText: 'Meeting Chat',
  },
  {
    title: 'Attendance & Reports',
    bullets: ['Track and view session participation for each meeting.', 'Export attendance records for further use and follow-up.'],
    image: '/assets/ads/online-survey.jpg',
    badgeText: 'Attendance Report',
  },
  {
    title: 'Breakout Rooms',
    bullets: ['Organise focused small-group discussions during a live session.', 'Assign approved participants to different breakout rooms.'],
    image: '/assets/academy/slide-4.jpg',
    badgeText: 'Breakout Rooms',
  },
  {
    title: 'Live Polls & Q&A',
    bullets: ['Create interactive questions such as polls and Q&A during the meeting.', 'Review and understand participant responses instantly.'],
    image: '/assets/eltnoy-cbt-lab.jpg',
    badgeText: 'Live Poll & Q&A',
  },
];

const LIVE_MEET_ADVANTAGES: AdvantageItem[] = [
  { title: 'Connect From Anywhere', description: 'Join or host meetings from any location and any device.', icon: Globe },
  { title: 'Interactive Learning', description: 'Use audio, video, chat, whiteboard and polls for engaging sessions.', icon: GraduationCap },
  { title: 'Better Team Collaboration', description: 'Bring students, teachers and teams together for real-time interaction.', icon: Users },
  { title: 'Centralised Scheduling', description: 'Plan and manage all your meetings and classes in one place.', icon: Calendar },
  { title: 'Controlled Participation', description: 'Keep sessions focused with approval-based access and host controls.', icon: ShieldCheck },
  { title: 'Reduced Travel', description: 'Save time and effort with effective online meetings.', icon: Zap },
];

// ---------------------------------------------------------------------------
// 4. ELTNOY ONLINE EXAM — "Create. Conduct. Evaluate." (12 cards, 3-col)
// ---------------------------------------------------------------------------
const ONLINE_EXAM_FEATURES: FeatureCardItem[] = [
  {
    title: 'Exam Creation',
    bullets: ['Create and schedule online or OMR-style examinations.', 'Configure exam timing, sections and marking rules.'],
    image: '/assets/ads/exam-tender.jpg',
    badgeText: 'Exam Setup',
  },
  {
    title: 'Question Bank',
    bullets: ['Build subject-wise and topic-wise question banks.', 'Organise difficulty levels and reuse approved questions.'],
    image: '/assets/gallery-books.jpg',
    badgeText: 'Question Bank',
  },
  {
    title: 'Multiple Question Types',
    bullets: ['Support MCQs, match-the-following and descriptive items.', 'Add bilingual text, images and mathematical formulas.'],
    image: '/assets/gallery-skills.jpg',
    badgeText: 'MCQ & More',
  },
  {
    title: 'Candidate Registration',
    bullets: ['Collect candidate details, photos and documents online.', 'Verify applications and issue unique roll numbers.'],
    image: '/assets/mission-students.jpg',
    badgeText: 'Registrations',
  },
  {
    title: 'Admit Cards',
    bullets: ['Generate downloadable admit cards with QR verification.', 'Include exam centre, shift timing and instructions.'],
    image: '/assets/cert-coi.jpg',
    badgeText: 'QR Admit Card',
  },
  {
    title: 'Online Test Interface',
    bullets: ['Clean, distraction-free CBT screen with live timer.', 'Question palette for answered, skipped and marked items.'],
    image: '/assets/eltnoy-cbt-lab.jpg',
    badgeText: 'Live CBT UI',
  },
  {
    title: 'OMR-Style Tests',
    bullets: ['Conduct bubble-sheet style tests for coaching & schools.', 'Fast automated answer key matching and scoring.'],
    image: '/assets/gallery-classroom.jpg',
    badgeText: 'OMR Pattern',
  },
  {
    title: 'Exam Centre Management',
    bullets: ['Allocate centres, shifts and invigilator access cleanly.', 'Track candidate check-in and centre attendance logs.'],
    image: '/assets/eltnoy-institutions.jpg',
    badgeText: 'Exam Centres',
  },
  {
    title: 'Evaluation & Marking',
    bullets: ['Instant auto-evaluation with positive and negative marking.', 'Publish official answer keys and review objections.'],
    image: '/assets/ads/utility-tool-suite.jpg',
    badgeText: 'Auto Marking',
  },
  {
    title: 'Results & Rank Lists',
    bullets: ['Generate category-wise merit lists and scorecards.', 'Allow candidates to download verified result sheets.'],
    image: '/assets/cert-80g.jpg',
    badgeText: 'Rank & Merit',
  },
  {
    title: 'Performance Analytics',
    bullets: ['Section-wise accuracy, time-spent and topper benchmarks.', 'Export detailed reports for faculty and management.'],
    image: '/assets/ads/online-survey.jpg',
    badgeText: 'Analytics',
  },
  {
    title: 'Exam Access & Settings',
    bullets: ['Control login windows, roll-number verification and exam rules.', 'Role-based approvals before publishing papers or results.'],
    image: '/assets/ads/cloud-storage.jpg',
    badgeText: 'Secure Access',
  },
];

const ONLINE_EXAM_ADVANTAGES: AdvantageItem[] = [
  { title: 'Faster Exam Delivery', description: 'Launch scholarship, entrance or school exams in minutes.', icon: Zap },
  { title: 'Error-Free Evaluation', description: 'Automated answer checking removes manual calculation mistakes.', icon: CheckCircle2 },
  { title: 'Instant Results & Ranks', description: 'Publish verified scorecards and category-wise merit lists quickly.', icon: Award },
  { title: 'Scalable for Any Batch', description: 'Run tests for 50 classroom students or 50,000+ scholarship candidates.', icon: TrendingUp },
  { title: 'Time-Bound & Secure', description: 'Auto-submit timers, role approvals and audit logs for every exam.', icon: Clock },
  { title: 'Paperless & Cost-Saving', description: 'Save printing and logistics costs with digital admit cards and CBT.', icon: BookOpen },
];

export const ProductShowcasePage: React.FC<ProductShowcasePageProps> = ({
  product,
  onNavigate,
  onBookDemo,
  onOpenLogin,
}) => {
  const [selectedMcq, setSelectedMcq] = useState<'A' | 'B' | 'C' | 'D'>('B');
  const [mcqSubmitted, setMcqSubmitted] = useState(false);

  const isSchool = product === 'school-erp';
  const isLms = product === 'lms';
  const isLiveMeet = product === 'live-meet';

  const heroMeta = isSchool
    ? {
        title: 'ELTNOY School ERP',
        highlight: 'Manage. Teach. Grow.',
        subtitle: 'Run exams, marksheets, staff HR, payroll, transport, library, hostel and parent communication from one unified school platform.',
        heroImage: '/assets/academy/slide-5.jpg',
        secondaryCtaLabel: 'View Pricing',
        extraCtaLabel: null as string | null,
        extraCtaPath: null as string | null,
        ctaHeading: 'Transform your school with ELTNOY',
        ctaDesc: 'Bring examinations, staff payroll, transport, library and parent communication together on a single digital platform.',
      }
    : isLms
      ? {
          title: 'Learning Management System',
          highlight: 'Teach smarter. Learn anywhere.',
          subtitle: 'Create, deliver and manage digital learning from one platform.',
          heroImage: '/assets/gallery-classroom.jpg',
          secondaryCtaLabel: 'View Pricing',
          extraCtaLabel: 'Open Live E-Class',
          extraCtaPath: '/live-eclass',
          ctaHeading: 'Transform learning with ELTNOY',
          ctaDesc: 'Bring your courses, classes and learning operations together on a single digital platform.',
        }
      : isLiveMeet
        ? {
            title: 'ELTNOY Live Meet',
            highlight: 'Meet. Teach. Collaborate.',
            subtitle: 'Host online meetings, virtual classrooms, webinars and team training from one platform.',
            heroImage: '/assets/ads/live-training-ngo.jpg',
            secondaryCtaLabel: 'View Pricing',
            extraCtaLabel: 'Launch Live Meet Room',
            extraCtaPath: '/live-meet',
            ctaHeading: 'Bring everyone together with ELTNOY',
            ctaDesc: 'Conduct meetings, classes, webinars and team training on a single, easy-to-use platform.',
          }
        : {
            title: 'ELTNOY Online Exam',
            highlight: 'Create. Conduct. Evaluate.',
            subtitle: 'Plan, conduct and evaluate online CBT and OMR-style examinations with automated admit cards, results and analytics.',
            heroImage: '/assets/eltnoy-cbt-lab.jpg',
            secondaryCtaLabel: 'View Pricing',
            extraCtaLabel: 'Book Exam Demo',
            extraCtaPath: '/visitor-enquiry',
            ctaHeading: 'Simplify examinations with ELTNOY',
            ctaDesc: 'Create, conduct and evaluate every test on a single reliable digital platform.',
          };

  const features = isSchool
    ? SCHOOL_ERP_FEATURES
    : isLms
      ? LMS_FEATURES
      : isLiveMeet
        ? LIVE_MEET_FEATURES
        : ONLINE_EXAM_FEATURES;

  const advantages = isSchool
    ? SCHOOL_ERP_ADVANTAGES
    : isLms
      ? LMS_ADVANTAGES
      : isLiveMeet
        ? LIVE_MEET_ADVANTAGES
        : ONLINE_EXAM_ADVANTAGES;

  const accentArrowClass = isLiveMeet
    ? 'bg-orange-500 group-hover:bg-orange-600'
    : 'bg-[#7C3AED] group-hover:bg-[#5B21B6]';

  const bulletDotClass = isLiveMeet
    ? 'bg-orange-500'
    : isSchool
      ? 'bg-[#2563EB]'
      : 'bg-[#2563EB]';

  return (
    <div className="min-h-screen bg-[#F5F2FF] text-slate-900">
      {/* Top Sticky Product Header */}
      <header className="sticky top-0 z-40 border-b border-purple-200/80 bg-white/95 backdrop-blur-md shadow-xs">
        <div className="mx-auto flex max-w-[1360px] flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6 lg:px-8">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => onNavigate('/')}
              className="flex items-center gap-2 rounded-lg p-0.5 text-left cursor-pointer"
              aria-label="Back to ELTNOY Home"
            >
              <BrandLogo />
            </button>
            <span className="hidden h-7 w-px bg-purple-200 sm:inline-block" aria-hidden="true" />
            <button
              type="button"
              onClick={() => onNavigate('/')}
              className="hidden sm:inline-flex items-center gap-1.5 rounded-full border border-purple-200 bg-purple-50 px-3 py-1.5 text-xs font-bold text-[#3B1999] hover:bg-purple-100 transition cursor-pointer"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Home</span>
            </button>
          </div>

          {/* 4-Product Quick Switcher */}
          <nav aria-label="ELTNOY Products" className="flex flex-wrap items-center gap-1.5">
            {PRODUCT_TABS.map((tab) => {
              const Icon = tab.icon;
              const active = tab.slug === product;
              return (
                <button
                  key={tab.slug}
                  type="button"
                  onClick={() => onNavigate(tab.path)}
                  className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-extrabold transition cursor-pointer ${
                    active
                      ? 'bg-[#4C1D95] text-white shadow-sm'
                      : 'bg-purple-50/80 text-[#2E1065] hover:bg-purple-100'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </nav>

          {/* Right Action */}
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onOpenLogin}
              className="rounded-full border border-purple-300 bg-white px-3.5 py-1.5 text-xs font-extrabold text-[#3B1999] hover:bg-purple-50 transition cursor-pointer"
            >
              Client Login
            </button>
            <button
              type="button"
              onClick={onBookDemo}
              className="inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-[#5B21B6] to-[#7C3AED] px-4 py-1.5 text-xs font-extrabold text-white shadow-sm hover:brightness-110 transition cursor-pointer"
            >
              <span>Book Free Demo</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </header>

      {/* =================================================================== */}
      {/* HERO BANNER (Royal Purple Gradient + Visual Showcase Right)         */}
      {/* =================================================================== */}
      <section className="relative overflow-hidden bg-gradient-to-br from-[#230C5B] via-[#4C1D95] to-[#6D28D9] text-white">
        <div className="pointer-events-none absolute -left-20 top-10 h-72 w-72 rounded-full bg-fuchsia-500/20 blur-3xl" aria-hidden="true" />
        <div className="pointer-events-none absolute right-10 bottom-0 h-72 w-72 rounded-full bg-amber-400/15 blur-3xl" aria-hidden="true" />

        <div className="relative mx-auto grid max-w-[1360px] grid-cols-1 items-center gap-8 px-4 py-10 sm:px-6 lg:grid-cols-[1.08fr_0.92fr] lg:px-8 lg:py-12">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-white/25 bg-white/10 px-3 py-1 text-[11px] font-extrabold uppercase tracking-wider text-amber-300">
              <Sparkles className="h-3.5 w-3.5" />
              ELTNOY® Digital Suite
            </span>
            <h1 className="mt-3 text-3xl font-black leading-[1.1] tracking-tight text-white sm:text-4xl lg:text-[46px]">
              {heroMeta.title}
            </h1>
            <p className="mt-2.5 text-lg font-extrabold text-[#FFD426] sm:text-2xl">
              {heroMeta.highlight}
            </p>
            <p className="mt-3 max-w-xl text-sm font-medium leading-6 text-purple-100/95 sm:text-base">
              {heroMeta.subtitle}
            </p>

            {/* Hero Buttons */}
            <div className="mt-6 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={onBookDemo}
                className="inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-[#FFD426] via-[#FFC414] to-[#FFA800] px-6 py-3 text-sm font-black text-[#1B0C47] shadow-[0_8px_24px_rgba(255,196,20,0.35)] transition hover:-translate-y-0.5 hover:brightness-105 cursor-pointer"
              >
                <MonitorPlay className="h-4 w-4" />
                <span>Book Free Demo</span>
                <ArrowRight className="h-4 w-4" />
              </button>

              <button
                type="button"
                onClick={onBookDemo}
                className="inline-flex items-center gap-2 rounded-full border-2 border-white/60 bg-white/10 px-5 py-2.5 text-sm font-extrabold text-white backdrop-blur-xs transition hover:bg-white/20 cursor-pointer"
              >
                <Tag className="h-4 w-4" />
                <span>{heroMeta.secondaryCtaLabel}</span>
              </button>

              {heroMeta.extraCtaLabel && heroMeta.extraCtaPath && (
                <button
                  type="button"
                  onClick={() => onNavigate(heroMeta.extraCtaPath!)}
                  className="inline-flex items-center gap-2 rounded-full bg-emerald-500 px-5 py-2.5 text-sm font-extrabold text-white shadow-md transition hover:bg-emerald-600 cursor-pointer"
                >
                  <Play className="h-4 w-4 fill-white" />
                  <span>{heroMeta.extraCtaLabel}</span>
                </button>
              )}
            </div>
          </div>

          {/* Right Hero Visual Card */}
          <div className="relative">
            <div className="overflow-hidden rounded-3xl border-2 border-white/25 bg-[#1B0C47]/70 p-2.5 shadow-2xl backdrop-blur-md">
              <div className="relative overflow-hidden rounded-2xl">
                <img
                  src={heroMeta.heroImage}
                  alt={heroMeta.title}
                  className="h-60 w-full object-cover sm:h-72"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-[#1B0C47]/90 via-[#1B0C47]/20 to-transparent" />
                <div className="absolute bottom-3 left-3 right-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/20 bg-[#1B0C47]/80 px-3.5 py-2.5 backdrop-blur-md">
                  <div>
                    <p className="text-xs font-black text-white">{heroMeta.title}</p>
                    <p className="text-[11px] font-semibold text-purple-200">
                      99.9% Uptime · Role-Based Access · 24×7 Support
                    </p>
                  </div>
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/25 border border-emerald-400/50 px-2.5 py-0.5 text-[10px] font-extrabold text-emerald-200">
                    <span className="h-1.5 w-1.5 rounded-full bg-emerald-300 animate-pulse" />
                    LIVE READY
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* =================================================================== */}
      {/* LIVE MEET EXCLUSIVE: "NEW: Interactive MCQ Teaching" HIGHLIGHT CARD */}
      {/* =================================================================== */}
      {isLiveMeet && (
        <section className="mx-auto max-w-[1360px] px-4 pt-8 sm:px-6 lg:px-8">
          <div className="relative overflow-hidden rounded-3xl border-2 border-purple-200 bg-white p-5 shadow-[0_12px_35px_rgba(76,29,149,0.10)] sm:p-7">
            {/* Orange NEW Ribbon */}
            <div className="absolute -left-8 top-4 -rotate-45 bg-gradient-to-r from-orange-500 to-amber-500 px-10 py-1 text-[11px] font-black uppercase tracking-widest text-white shadow">
              NEW
            </div>

            <div className="grid grid-cols-1 items-center gap-6 lg:grid-cols-[0.95fr_1.05fr]">
              <div className="pl-2 sm:pl-4">
                <h2 className="text-2xl font-black tracking-tight text-[#1E1048] sm:text-3xl">
                  Interactive <span className="text-orange-500">MCQ</span> Teaching
                </h2>
                <p className="mt-1.5 text-base font-extrabold text-[#5B21B6]">
                  Teach MCQs face-to-face in live classes.
                </p>
                <ul className="mt-4 space-y-2.5 text-sm font-semibold text-slate-700">
                  {[
                    'Display teacher video and questions side by side',
                    'Let students select answers in real time',
                    'Explain the correct answer and review responses',
                  ].map((point) => (
                    <li key={point} className="flex items-start gap-2.5">
                      <span className="mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full bg-orange-500" />
                      <span>{point}</span>
                    </li>
                  ))}
                </ul>
                <div className="mt-5 flex flex-wrap gap-2.5">
                  <button
                    type="button"
                    onClick={() => onNavigate('/live-meet')}
                    className="inline-flex items-center gap-2 rounded-full bg-[#5B21B6] px-5 py-2.5 text-xs font-extrabold text-white shadow-sm hover:bg-[#4C1D95] transition cursor-pointer"
                  >
                    <Video className="h-4 w-4" />
                    <span>Try Live Meet Now</span>
                  </button>
                  <button
                    type="button"
                    onClick={onBookDemo}
                    className="inline-flex items-center gap-2 rounded-full border border-orange-300 bg-orange-50 px-5 py-2.5 text-xs font-extrabold text-orange-700 hover:bg-orange-100 transition cursor-pointer"
                  >
                    <span>Book Interactive Demo</span>
                  </button>
                </div>
              </div>

              {/* Interactive Live Class MCQ Preview Widget */}
              <div className="overflow-hidden rounded-2xl border-2 border-[#3B1999] bg-[#1E1048] text-white shadow-xl">
                <div className="flex items-center justify-between border-b border-white/15 bg-[#2E1065] px-4 py-2 text-xs font-bold">
                  <div className="flex items-center gap-2">
                    <span className="h-2 w-2 rounded-full bg-rose-500 animate-pulse" />
                    <span>ELTNOY Live Meet</span>
                    <span className="text-purple-300">|</span>
                    <span className="text-amber-300">Live Class</span>
                  </div>
                  <span className="rounded-full bg-white/10 px-2.5 py-0.5 text-[10px] text-purple-100">
                    48 Students Online
                  </span>
                </div>

                <div className="grid grid-cols-1 gap-3 p-3.5 sm:grid-cols-2">
                  {/* Left: Teacher Video */}
                  <div className="relative overflow-hidden rounded-xl border border-white/15">
                    <img
                      src="/assets/gallery-classroom.jpg"
                      alt="Teacher conducting live MCQ class"
                      className="h-52 w-full object-cover object-top"
                    />
                    <span className="absolute bottom-2 left-2 rounded-md bg-black/70 px-2 py-0.5 text-[11px] font-bold text-white">
                      Teacher · Explaining MCQ
                    </span>
                  </div>

                  {/* Right: Live Interactive MCQ Card */}
                  <div className="flex flex-col justify-between rounded-xl bg-white p-3.5 text-slate-900">
                    <div>
                      <p className="text-xs font-black text-[#2E1065]">
                        Q. Which planet is known as the Red Planet?
                      </p>
                      <div className="mt-2.5 space-y-1.5">
                        {([
                          { key: 'A', label: 'A. Earth' },
                          { key: 'B', label: 'B. Mars' },
                          { key: 'C', label: 'C. Venus' },
                          { key: 'D', label: 'D. Jupiter' },
                        ] as const).map((opt) => {
                          const isSelected = selectedMcq === opt.key;
                          const isCorrect = mcqSubmitted && opt.key === 'B';
                          return (
                            <button
                              key={opt.key}
                              type="button"
                              onClick={() => {
                                setSelectedMcq(opt.key);
                                setMcqSubmitted(false);
                              }}
                              className={`flex w-full items-center justify-between rounded-lg border px-2.5 py-1.5 text-left text-xs font-bold transition cursor-pointer ${
                                isCorrect
                                  ? 'border-emerald-500 bg-emerald-50 text-emerald-900'
                                  : isSelected
                                    ? 'border-[#6D28D9] bg-purple-50 text-[#3B1999]'
                                    : 'border-slate-200 bg-slate-50 text-slate-700 hover:border-purple-300'
                              }`}
                            >
                              <span>{opt.label}</span>
                              {isCorrect && <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div className="mt-3 flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => setMcqSubmitted(true)}
                        className="rounded-lg bg-[#6D28D9] px-3 py-1.5 text-[11px] font-extrabold text-white hover:bg-[#5B21B6] transition cursor-pointer"
                      >
                        {mcqSubmitted ? (selectedMcq === 'B' ? 'Correct! (92%)' : 'Answer: B. Mars') : 'Submit Answer'}
                      </button>
                      <span className="text-[10px] font-bold text-slate-500">Class Responses &gt;</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* =================================================================== */}
      {/* FEATURES SECTION                                                    */}
      {/* - School ERP: 2-Column Horizontal Cards ("Exams, Staff & School Operations") */}
      {/* - LMS / Live Meet / Online Exam: 3-Column Photo-Top Cards (12 cards) */}
      {/* =================================================================== */}
      <main className="mx-auto max-w-[1360px] px-4 py-10 sm:px-6 lg:px-8">
        {/* Centered Heading with Side Lines */}
        <div className="flex items-center justify-center gap-3 text-center">
          <span className="hidden h-px w-16 bg-gradient-to-r from-transparent to-purple-400 sm:block" aria-hidden="true" />
          <h2 className="text-2xl font-black tracking-tight text-[#160B3B] sm:text-3xl">
            {isSchool ? (
              <>
                Exams, Staff &amp; <span className="text-[#6D28D9]">School</span> Operations
              </>
            ) : isLms ? (
              <>
                Powerful <span className="text-[#6D28D9]">LMS Features</span>
              </>
            ) : isLiveMeet ? (
              <>
                Powerful <span className="text-orange-500">Live Meet</span>{' '}
                <span className="text-[#6D28D9]">Features</span>
              </>
            ) : (
              <>
                Powerful <span className="text-[#6D28D9]">Online Exam Features</span>
              </>
            )}
          </h2>
          <span className="hidden h-px w-16 bg-gradient-to-l from-transparent to-purple-400 sm:block" aria-hidden="true" />
        </div>

        {/* SCHOOL ERP: 2-Column Horizontal Cards (matching poster #1 exactly) */}
        {isSchool ? (
          <div className="mt-8 grid grid-cols-1 gap-5 lg:grid-cols-2">
            {features.map((feat) => (
              <article
                key={feat.title}
                onClick={onBookDemo}
                className="group flex flex-col overflow-hidden rounded-3xl border border-purple-200/80 bg-white p-3.5 shadow-[0_6px_22px_rgba(35,16,89,0.06)] transition hover:-translate-y-0.5 hover:border-purple-400 hover:shadow-[0_12px_30px_rgba(76,29,149,0.12)] sm:flex-row sm:items-stretch sm:gap-4 cursor-pointer"
              >
                <div className="h-44 w-full shrink-0 overflow-hidden rounded-2xl bg-slate-100 sm:h-auto sm:w-52">
                  <img
                    src={feat.image}
                    alt={feat.title}
                    loading="lazy"
                    className={`h-full w-full object-cover ${feat.imgPosition || 'object-center'} transition duration-300 group-hover:scale-105`}
                  />
                </div>
                <div className="flex flex-1 flex-col justify-between pt-3 sm:pt-1">
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="text-lg font-black leading-snug text-[#160B3B]">
                        {feat.title}
                      </h3>
                      <span
                        className={`grid h-7 w-7 shrink-0 place-items-center rounded-full text-white transition ${accentArrowClass}`}
                      >
                        <ArrowRight className="h-4 w-4" />
                      </span>
                    </div>
                    {feat.description && (
                      <p className="mt-1.5 text-xs font-medium leading-5 text-slate-600">
                        {feat.description}
                      </p>
                    )}
                    <ul className="mt-3 space-y-1.5">
                      {feat.bullets.map((b) => (
                        <li key={b} className="flex items-center gap-2 text-xs font-bold text-[#1E1048]">
                          <span className={`h-2 w-2 shrink-0 rounded-full ${bulletDotClass}`} />
                          <span>{b}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              </article>
            ))}
          </div>
        ) : (
          /* LMS, LIVE MEET, ONLINE EXAM: 3-Column Photo-Top Cards (12 cards) */
          <div className="mt-8 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {features.map((feat) => (
              <article
                key={feat.title}
                onClick={onBookDemo}
                className="group flex flex-col overflow-hidden rounded-3xl border border-purple-200/80 bg-white shadow-[0_6px_22px_rgba(35,16,89,0.06)] transition hover:-translate-y-1 hover:border-purple-400 hover:shadow-[0_14px_32px_rgba(76,29,149,0.12)] cursor-pointer"
              >
                <div className="relative h-40 w-full overflow-hidden bg-slate-100">
                  <img
                    src={feat.image}
                    alt={feat.title}
                    loading="lazy"
                    className={`h-full w-full object-cover ${feat.imgPosition || 'object-center'} transition duration-300 group-hover:scale-105`}
                  />
                  {feat.badgeText && (
                    <span className="absolute right-2.5 top-2.5 rounded-lg bg-[#1E1048]/85 px-2.5 py-1 text-[10px] font-extrabold text-white backdrop-blur-xs">
                      {feat.badgeText}
                    </span>
                  )}
                </div>
                <div className="flex flex-1 flex-col p-4">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-base font-black text-[#160B3B]">{feat.title}</h3>
                    <span
                      className={`grid h-6 w-6 shrink-0 place-items-center rounded-full text-white transition ${accentArrowClass}`}
                    >
                      <ArrowRight className="h-3.5 w-3.5" />
                    </span>
                  </div>
                  <ul className="mt-2.5 space-y-1.5">
                    {feat.bullets.map((b) => (
                      <li key={b} className="flex items-start gap-2 text-xs font-medium leading-5 text-slate-600">
                        <span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${bulletDotClass}`} />
                        <span>{b}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </article>
            ))}
          </div>
        )}

        {/* ================================================================= */}
        {/* ADVANTAGES STRIP (6 Cards)                                        */}
        {/* ================================================================= */}
        <section className="mt-14">
          <div className="flex items-center justify-center gap-3 text-center">
            <span className="hidden h-px w-14 bg-gradient-to-r from-transparent to-purple-400 sm:block" aria-hidden="true" />
            <h2 className="text-xl font-black tracking-tight text-[#160B3B] sm:text-2xl">
              Advantages of{' '}
              <span className="text-[#6D28D9]">
                {isSchool ? 'ELTNOY School ERP' : isLms ? 'ELTNOY LMS' : isLiveMeet ? 'ELTNOY Live Meet' : 'ELTNOY Online Exam'}
              </span>
            </h2>
            <span className="hidden h-px w-14 bg-gradient-to-l from-transparent to-purple-400 sm:block" aria-hidden="true" />
          </div>

          <div className="mt-6 grid grid-cols-1 gap-3.5 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-6">
            {advantages.map((adv) => {
              const Icon = adv.icon;
              return (
                <div
                  key={adv.title}
                  className="rounded-2xl border border-purple-200/80 bg-white p-4 shadow-xs transition hover:border-purple-400"
                >
                  <div className="flex items-center gap-2">
                    <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-purple-100 text-[#5B21B6]">
                      <Icon className="h-4 w-4" />
                    </span>
                    <h3 className="text-xs font-black leading-tight text-[#160B3B]">{adv.title}</h3>
                  </div>
                  <p className="mt-2.5 text-[11px] font-medium leading-4.5 text-slate-600">
                    {adv.description}
                  </p>
                </div>
              );
            })}
          </div>
        </section>

        {/* ================================================================= */}
        {/* BOTTOM CTA BANNER (Matching Poster Bottom Purple Banner)          */}
        {/* ================================================================= */}
        <section className="mt-12 overflow-hidden rounded-3xl bg-gradient-to-r from-[#2E1065] via-[#4C1D95] to-[#6D28D9] text-white shadow-xl">
          <div className="grid grid-cols-1 items-center gap-6 lg:grid-cols-[0.85fr_1.4fr_auto] p-6 sm:p-8">
            <div className="hidden lg:block overflow-hidden rounded-2xl border border-white/20">
              <img
                src="/assets/ads/ngo-staff-erp.jpg"
                alt="ELTNOY Team"
                className="h-28 w-full object-cover object-top"
              />
            </div>
            <div>
              <h2 className="text-2xl font-black leading-tight text-white sm:text-3xl">
                {heroMeta.ctaHeading}
              </h2>
              <p className="mt-2 text-sm font-medium text-purple-100/95">
                {heroMeta.ctaDesc}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={onBookDemo}
                className="inline-flex items-center gap-2 rounded-full bg-[#FFD426] px-6 py-3 text-sm font-black text-[#1B0C47] shadow-md transition hover:brightness-105 cursor-pointer"
              >
                <MonitorPlay className="h-4 w-4" />
                <span>Request a Free Demo</span>
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        </section>
      </main>
    </div>
  );
};

export default ProductShowcasePage;
