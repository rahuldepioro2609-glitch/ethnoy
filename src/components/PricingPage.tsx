import React, { useState } from 'react';
import {
  ArrowRight,
  Building2,
  Check,
  GraduationCap,
  BookOpen,
  Video,
  ClipboardCheck,
  Share2,
  Mic,
  Sparkles,
  LogIn,
  Menu,
  X,
} from 'lucide-react';
import { BrandLogo } from './BrandLogo';

interface PricingPageProps {
  onNavigate: (path: string) => void;
  onBookDemo: () => void;
  onOpenLogin: () => void;
}

type PricingProductId =
  | 'ngo-erp'
  | 'school-erp'
  | 'lms'
  | 'live-meet'
  | 'online-exam'
  | 'social-media-manager'
  | 'podcast-studio';

interface PlanCardConfig {
  name: 'Basic' | 'Starter' | 'Premium' | 'Professional' | 'Enterprise';
  tagline: string;
  monthlyLabel: string;
  yearlyLabel: string;
  priceAmount?: string;
  pricePeriod?: string;
  yearlyNote: string;
  featured?: boolean;
  ctaLabel: string;
  highlights: string[];
}

interface FeatureComparisonRow {
  feature: string;
  starter: boolean | string;
  professional: boolean | string;
  enterprise: boolean | string;
}

interface ProductPricingConfig {
  id: PricingProductId;
  label: string;
  productRoute?: string;
  icon: React.ComponentType<{ className?: string }>;
  subtitle: string;
  plans: PlanCardConfig[];
  comparisonRows: FeatureComparisonRow[];
}

const PRICING_PRODUCTS: ProductPricingConfig[] = [
  {
    id: 'ngo-erp',
    label: 'NGO ERP',
    productRoute: '/products/ngo-erp',
    icon: Building2,
    subtitle: 'Manage projects, members, donations, CSR funding, scholarships and impact reports.',
    plans: [
      {
        name: 'Basic',
        tagline: 'Flexible monthly plan for NGOs starting their digital operations.',
        monthlyLabel: 'Monthly',
        yearlyLabel: 'Monthly',
        priceAmount: 'Monthly Plan',
        pricePeriod: 'Pay monthly · Easy start',
        yearlyNote: 'Flexible monthly billing with core NGO website & records',
        ctaLabel: 'Book Free Demo',
        highlights: [
          'Organisation & website management',
          'Member & volunteer records',
          'Donor & donation receipts',
          'Basic project tracking & reports',
          'Role-based access for core team',
        ],
      },
      {
        name: 'Starter',
        tagline: 'Complete 1-year NGO ERP workspace for active NGOs & foundations.',
        monthlyLabel: '1 Year Plan',
        yearlyLabel: '1 Year Plan',
        priceAmount: '₹25,000',
        pricePeriod: '/ 1 Year (1 Saal)',
        yearlyNote: 'Full 1-year NGO ERP licence with onboarding & support',
        featured: true,
        ctaLabel: 'Get Starter Plan',
        highlights: [
          'Everything in Basic plan',
          'CSR & funding request workflows',
          'Beneficiary & scholarship management',
          'HR, staff attendance & finance records',
          'Documents, certificates & camps/events',
          'LMS, Live Meetings & impact analytics',
        ],
      },
      {
        name: 'Premium',
        tagline: 'Long-term 5-year complete NGO suite with maximum savings.',
        monthlyLabel: '5 Years Plan',
        yearlyLabel: '5 Years Plan',
        priceAmount: '₹80,000',
        pricePeriod: '/ 5 Years (5 Saal)',
        yearlyNote: '5-year full access + priority support & connected tools',
        ctaLabel: 'Get Premium Plan',
        highlights: [
          'Everything in Starter plan for 5 full years',
          'Multi-branch & regional hierarchy',
          'Custom domain, branding & workflows',
          'Online Exam, Social Media & Podcast Studio',
          'Dedicated account manager & 24×7 priority support',
        ],
      },
    ],
    comparisonRows: [
      { feature: 'Organisation & Website Management', starter: true, professional: true, enterprise: true },
      { feature: 'Member & Volunteer Management', starter: true, professional: true, enterprise: true },
      { feature: 'Donor & Donation Records + Receipts', starter: true, professional: true, enterprise: true },
      { feature: 'Project & Beneficiary Management', starter: true, professional: true, enterprise: true },
      { feature: 'CSR, Funding & Scholarship Management', starter: false, professional: true, enterprise: true },
      { feature: 'HR, Staff, Payroll & Finance Records', starter: false, professional: true, enterprise: true },
      { feature: 'Documents, Certificates & Camps/Events', starter: false, professional: true, enterprise: true },
      { feature: 'LMS, Live Meet & Reports Analytics', starter: false, professional: true, enterprise: true },
      { feature: 'Connected Tools (Exam, Social, Podcast, Cloud)', starter: false, professional: 'Add-on', enterprise: true },
      { feature: 'Dedicated Account Manager & Custom SLA', starter: false, professional: false, enterprise: true },
    ],
  },
  {
    id: 'school-erp',
    label: 'School ERP',
    productRoute: '/products/school-erp',
    icon: GraduationCap,
    subtitle: 'Admissions, fees, attendance, exams, transport, hostel, library, staff & parent portal.',
    plans: [
      {
        name: 'Starter',
        tagline: 'Essential school digitisation for primary & mid-size schools.',
        monthlyLabel: 'Custom Monthly',
        yearlyLabel: 'Save up to 20% Yearly',
        yearlyNote: 'Billed annually per academic session',
        ctaLabel: 'Book Free Demo',
        highlights: [
          'Admissions, student profiles & OTR',
          'Attendance & daily timetable',
          'Fees collection & auto receipts',
          'Notices & basic academic reports',
          'Admin & teacher role access',
        ],
      },
      {
        name: 'Professional',
        tagline: 'End-to-end academic and operational ERP for modern schools.',
        monthlyLabel: 'Most Popular',
        yearlyLabel: 'Best Value Yearly',
        yearlyNote: 'Includes data migration & staff training',
        featured: true,
        ctaLabel: 'Request Quote',
        highlights: [
          'Everything in Starter plan',
          'Examinations, marks entry & marksheets',
          'Transfer certificates & student documents',
          'Staff HR, leave & payroll records',
          'Transport, library & parent portal',
          'LMS & Live Classes integration',
        ],
      },
      {
        name: 'Enterprise',
        tagline: 'For school groups, multi-campus trusts & residential academies.',
        monthlyLabel: 'Tailored Plan',
        yearlyLabel: 'Annual Partnership',
        yearlyNote: 'Multi-campus dashboard & custom workflows',
        ctaLabel: 'Contact Sales',
        highlights: [
          'Everything in Professional plan',
          'Hostel management & residential registers',
          'Multi-campus analytics & trust dashboard',
          'Custom domain, mobile portal & API hooks',
          'Dedicated onboarding & priority SLA',
        ],
      },
    ],
    comparisonRows: [
      { feature: 'Admissions, Student Profiles & Attendance', starter: true, professional: true, enterprise: true },
      { feature: 'Fees Collection & Auto Receipts', starter: true, professional: true, enterprise: true },
      { feature: 'Examination Schedules & Approved Marksheets', starter: false, professional: true, enterprise: true },
      { feature: 'Transfer Certificates & Document Library', starter: false, professional: true, enterprise: true },
      { feature: 'Staff HR, Attendance & Payroll Records', starter: false, professional: true, enterprise: true },
      { feature: 'Transport, Library & Parent Communication', starter: false, professional: true, enterprise: true },
      { feature: 'Hostel Management & Room Allocation', starter: false, professional: 'Add-on', enterprise: true },
      { feature: 'Multi-Campus Analytics & Dedicated Support', starter: false, professional: false, enterprise: true },
    ],
  },
  {
    id: 'lms',
    label: 'LMS',
    productRoute: '/products/lms',
    icon: BookOpen,
    subtitle: 'Courses, live classes, recorded lectures, study material, assignments & certificates.',
    plans: [
      {
        name: 'Starter',
        tagline: 'For coaching centres and educators launching digital courses.',
        monthlyLabel: 'Custom Monthly',
        yearlyLabel: 'Save up to 20% Yearly',
        yearlyNote: 'Quick setup with structured modules',
        ctaLabel: 'Book Free Demo',
        highlights: [
          'Course & module management',
          'Digital study material (PDFs & notes)',
          'Student enrolment & batch groups',
          'Homework & assignment submissions',
          'Basic course completion tracking',
        ],
      },
      {
        name: 'Professional',
        tagline: 'Full teaching & learning platform for schools and academies.',
        monthlyLabel: 'Most Popular',
        yearlyLabel: 'Best Value Yearly',
        yearlyNote: 'Includes Live Classes & Test Series',
        featured: true,
        ctaLabel: 'Request Quote',
        highlights: [
          'Everything in Starter plan',
          'Integrated Live Classes with attendance',
          'Recorded lectures & VOD library',
          'Online Exam & test series builder',
          'Teacher dashboard & progress reports',
          'Approved completion certificates',
        ],
      },
      {
        name: 'Enterprise',
        tagline: 'For large training networks, universities & multi-batch organisations.',
        monthlyLabel: 'Tailored Plan',
        yearlyLabel: 'Annual Partnership',
        yearlyNote: 'High-concurrency streaming & custom storage',
        ctaLabel: 'Contact Sales',
        highlights: [
          'Everything in Professional plan',
          'AI Learning Assistant & study prompts',
          'Unlimited batches & custom storage tiers',
          'Custom domain & branded learner portal',
          'Dedicated success engineer & SLA',
        ],
      },
    ],
    comparisonRows: [
      { feature: 'Course Management & Digital Study Material', starter: true, professional: true, enterprise: true },
      { feature: 'Homework, Assignments & Teacher Review', starter: true, professional: true, enterprise: true },
      { feature: 'Live Classes & Participant Attendance', starter: false, professional: true, enterprise: true },
      { feature: 'Recorded Lectures & Structured VOD Library', starter: false, professional: true, enterprise: true },
      { feature: 'Online Exam, Test Series & Analytics', starter: false, professional: true, enterprise: true },
      { feature: 'Course Completion Certificates', starter: false, professional: true, enterprise: true },
      { feature: 'AI Learning Assistant & Custom Branding', starter: false, professional: 'Add-on', enterprise: true },
    ],
  },
  {
    id: 'live-meet',
    label: 'Live Meet',
    productRoute: '/products/live-meet',
    icon: Video,
    subtitle: 'Interactive live classes, training workshops, staff meetings & attendance tracking.',
    plans: [
      {
        name: 'Starter',
        tagline: 'Reliable live sessions for small teams and classrooms.',
        monthlyLabel: 'Custom Monthly',
        yearlyLabel: 'Save up to 20% Yearly',
        yearlyNote: 'Browser-based join with zero installs',
        ctaLabel: 'Book Free Demo',
        highlights: [
          'Instant & scheduled meeting links',
          'HD audio, video & screen sharing',
          'Host controls & mute permissions',
          'In-session chat & Q&A',
          'Basic participant attendance logs',
        ],
      },
      {
        name: 'Professional',
        tagline: 'Interactive virtual classes & webinars for organisations.',
        monthlyLabel: 'Most Popular',
        yearlyLabel: 'Best Value Yearly',
        yearlyNote: 'Cloud recordings & LMS sync included',
        featured: true,
        ctaLabel: 'Request Quote',
        highlights: [
          'Everything in Starter plan',
          'Cloud session recording & replay library',
          'Waiting rooms & role-based approvals',
          'Interactive whiteboard & polls',
          'Automated attendance & engagement reports',
          'Direct integration with ERP & LMS',
        ],
      },
      {
        name: 'Enterprise',
        tagline: 'Large-scale townhalls, multi-room training & custom capacity.',
        monthlyLabel: 'Tailored Plan',
        yearlyLabel: 'Annual Partnership',
        yearlyNote: 'High-capacity rooms & priority routing',
        ctaLabel: 'Contact Sales',
        highlights: [
          'Everything in Professional plan',
          'High-capacity webinar & auditorium mode',
          'Custom domain & branded meeting lobby',
          'Extended cloud recording archive',
          'Dedicated 24×7 technical support',
        ],
      },
    ],
    comparisonRows: [
      { feature: 'Scheduled & Instant Live Sessions', starter: true, professional: true, enterprise: true },
      { feature: 'Screen Sharing, Chat & Host Controls', starter: true, professional: true, enterprise: true },
      { feature: 'Cloud Recordings & Replay Library', starter: false, professional: true, enterprise: true },
      { feature: 'Waiting Room & Role-Based Entry', starter: false, professional: true, enterprise: true },
      { feature: 'Automated Attendance & ERP/LMS Sync', starter: false, professional: true, enterprise: true },
      { feature: 'High-Capacity Webinars & Branded Lobby', starter: false, professional: false, enterprise: true },
    ],
  },
  {
    id: 'online-exam',
    label: 'Online Exam',
    productRoute: '/products/online-exam',
    icon: ClipboardCheck,
    subtitle: 'Question banks, timed CBT exams, scholarship tests, auto-evaluation & instant results.',
    plans: [
      {
        name: 'Starter',
        tagline: 'For regular class quizzes, weekly tests & practice series.',
        monthlyLabel: 'Custom Monthly',
        yearlyLabel: 'Save up to 20% Yearly',
        yearlyNote: 'Fast MCQ & objective test creation',
        ctaLabel: 'Book Free Demo',
        highlights: [
          'Structured subject question bank',
          'Timed MCQ & objective tests',
          'Auto-evaluation & instant scorecards',
          'Candidate roll number & attempt logs',
          'CSV result exports',
        ],
      },
      {
        name: 'Professional',
        tagline: 'Complete CBT portal for scholarship, entrance & term exams.',
        monthlyLabel: 'Most Popular',
        yearlyLabel: 'Best Value Yearly',
        yearlyNote: 'Includes admit cards & merit lists',
        featured: true,
        ctaLabel: 'Request Quote',
        highlights: [
          'Everything in Starter plan',
          'Question & option shuffling + negative marking',
          'Browser tab-switch & session monitoring',
          'Admit cards, rank lists & certificates',
          'Detailed question-wise analytics',
          'Bilingual exam support (English & Hindi)',
        ],
      },
      {
        name: 'Enterprise',
        tagline: 'High-concurrency state/national scholarship & recruitment exams.',
        monthlyLabel: 'Tailored Plan',
        yearlyLabel: 'Annual Partnership',
        yearlyNote: 'Dedicated exam day war-room support',
        ctaLabel: 'Contact Sales',
        highlights: [
          'Everything in Professional plan',
          'High-concurrency simultaneous exam slots',
          'Custom registration & payment gateway flows',
          'Centre-wise monitoring & invigilator panel',
          'Dedicated exam-day technical engineering',
        ],
      },
    ],
    comparisonRows: [
      { feature: 'Question Bank & Timed Online Tests', starter: true, professional: true, enterprise: true },
      { feature: 'Auto-Evaluation & Instant Scorecards', starter: true, professional: true, enterprise: true },
      { feature: 'Shuffling, Negative Marking & Bilingual Support', starter: false, professional: true, enterprise: true },
      { feature: 'Tab-Switch Alerts & Session Monitoring', starter: false, professional: true, enterprise: true },
      { feature: 'Admit Cards, Merit Lists & Certificates', starter: false, professional: true, enterprise: true },
      { feature: 'High-Concurrency Slots & Exam-Day War Room', starter: false, professional: false, enterprise: true },
    ],
  },
  {
    id: 'social-media-manager',
    label: 'Social Media Manager',
    icon: Share2,
    subtitle: 'Plan, schedule, approve and analyse your organisation’s social presence from one dashboard.',
    plans: [
      {
        name: 'Starter',
        tagline: 'Stay consistent with planned posts and campaign calendars.',
        monthlyLabel: 'Custom Monthly',
        yearlyLabel: 'Save up to 20% Yearly',
        yearlyNote: 'Ideal for single-branch outreach teams',
        ctaLabel: 'Book Free Demo',
        highlights: [
          'Centralised content calendar',
          'Post drafting & media asset library',
          'Scheduled publishing queue',
          'Basic reach & engagement summary',
        ],
      },
      {
        name: 'Professional',
        tagline: 'Multi-channel outreach with approval workflows & analytics.',
        monthlyLabel: 'Most Popular',
        yearlyLabel: 'Best Value Yearly',
        yearlyNote: 'Built for NGO & school communications teams',
        featured: true,
        ctaLabel: 'Request Quote',
        highlights: [
          'Everything in Starter plan',
          'Multi-channel campaign scheduling',
          'Team review & approval workflow',
          'Campaign performance & growth analytics',
          'Branded templates for events & drives',
        ],
      },
      {
        name: 'Enterprise',
        tagline: 'Organisation-wide media hub for chapters and campuses.',
        monthlyLabel: 'Tailored Plan',
        yearlyLabel: 'Annual Partnership',
        yearlyNote: 'Multi-branch approvals & custom reporting',
        ctaLabel: 'Contact Sales',
        highlights: [
          'Everything in Professional plan',
          'Multi-branch / chapter workspaces',
          'Custom executive impact reports',
          'Dedicated onboarding & priority support',
        ],
      },
    ],
    comparisonRows: [
      { feature: 'Content Calendar & Media Asset Library', starter: true, professional: true, enterprise: true },
      { feature: 'Scheduled Publishing Queue', starter: true, professional: true, enterprise: true },
      { feature: 'Team Review & Approval Workflows', starter: false, professional: true, enterprise: true },
      { feature: 'Campaign Performance Analytics', starter: false, professional: true, enterprise: true },
      { feature: 'Multi-Branch / Chapter Workspaces', starter: false, professional: false, enterprise: true },
    ],
  },
  {
    id: 'podcast-studio',
    label: 'Podcast Studio',
    icon: Mic,
    subtitle: 'Record, edit, organise and publish audio & video stories, lectures and community talks.',
    plans: [
      {
        name: 'Starter',
        tagline: 'Start recording clean audio talks and community updates.',
        monthlyLabel: 'Custom Monthly',
        yearlyLabel: 'Save up to 20% Yearly',
        yearlyNote: 'Browser-based recording studio',
        ctaLabel: 'Book Free Demo',
        highlights: [
          'Browser-based audio recording',
          'Episode library & show notes',
          'Basic audio cleanup & trim tools',
          'Shareable episode links',
        ],
      },
      {
        name: 'Professional',
        tagline: 'Full audio & video podcast workspace for regular shows.',
        monthlyLabel: 'Most Popular',
        yearlyLabel: 'Best Value Yearly',
        yearlyNote: 'Multi-guest recording & publishing',
        featured: true,
        ctaLabel: 'Request Quote',
        highlights: [
          'Everything in Starter plan',
          'HD audio + video guest recording',
          'Audio enhancement & chapter markers',
          'Direct publishing to website & channels',
          'Listener & play analytics',
        ],
      },
      {
        name: 'Enterprise',
        tagline: 'Multi-show studio for organisations, NGOs & media teams.',
        monthlyLabel: 'Tailored Plan',
        yearlyLabel: 'Annual Partnership',
        yearlyNote: 'Extended media storage & branded hub',
        ctaLabel: 'Contact Sales',
        highlights: [
          'Everything in Professional plan',
          'Multiple shows & team producer roles',
          'High-capacity cloud media archive',
          'Branded podcast hub & custom SLA',
        ],
      },
    ],
    comparisonRows: [
      { feature: 'Browser Audio Recording & Episode Library', starter: true, professional: true, enterprise: true },
      { feature: 'HD Audio + Video Multi-Guest Sessions', starter: false, professional: true, enterprise: true },
      { feature: 'Enhancement, Chapters & Channel Publishing', starter: false, professional: true, enterprise: true },
      { feature: 'Listener Analytics & Insights', starter: false, professional: true, enterprise: true },
      { feature: 'Multi-Show Workspaces & Extended Archive', starter: false, professional: false, enterprise: true },
    ],
  },
];

export const PricingPage: React.FC<PricingPageProps> = ({
  onNavigate,
  onBookDemo,
  onOpenLogin,
}) => {
  const [activeProductId, setActiveProductId] = useState<PricingProductId>('ngo-erp');
  const [billingCycle, setBillingCycle] = useState<'monthly' | 'yearly'>('yearly');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const activeProduct =
    PRICING_PRODUCTS.find((item) => item.id === activeProductId) || PRICING_PRODUCTS[0];

  const renderCell = (value: boolean | string) => {
    if (value === true) {
      return (
        <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
          <Check className="h-3.5 w-3.5 stroke-[2.6]" />
        </span>
      );
    }
    if (value === false) {
      return <span className="text-slate-300 font-bold text-base">—</span>;
    }
    return (
      <span className="inline-flex items-center rounded-full bg-purple-50 px-2.5 py-0.5 text-[11px] font-bold text-[#5B21B6]">
        {value}
      </span>
    );
  };

  return (
    <div className="min-h-screen bg-[#F6F4FC] text-slate-900 font-sans">
      {/* Top Navbar */}
      <header className="sticky top-0 z-40 bg-white/95 backdrop-blur border-b border-purple-100/80 shadow-sm">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 sm:h-[72px] flex items-center justify-between gap-4">
          <button
            type="button"
            onClick={() => onNavigate('/')}
            className="flex items-center gap-2.5 text-left"
          >
            <BrandLogo compact />
          </button>

          <nav className="hidden lg:flex items-center gap-6 text-[13.5px] font-bold text-slate-700">
            <button
              type="button"
              onClick={() => onNavigate('/')}
              className="hover:text-[#5B21B6] transition-colors"
            >
              Home
            </button>
            <button
              type="button"
              onClick={() => onNavigate('/products/ngo-erp')}
              className="hover:text-[#5B21B6] transition-colors"
            >
              Products
            </button>
            <button
              type="button"
              onClick={() => onNavigate('/pricing')}
              className="text-[#5B21B6] relative after:content-[''] after:absolute after:left-0 after:right-0 after:-bottom-1 after:h-0.5 after:rounded-full after:bg-[#5B21B6]"
            >
              Pricing
            </button>
            <button
              type="button"
              onClick={() => onNavigate('/institute-register')}
              className="hover:text-[#5B21B6] transition-colors"
            >
              Partner With Us
            </button>
            <button
              type="button"
              onClick={() => onNavigate('/visitor-enquiry')}
              className="hover:text-[#5B21B6] transition-colors"
            >
              Contact
            </button>
          </nav>

          <div className="hidden sm:flex items-center gap-2.5">
            <button
              type="button"
              onClick={onOpenLogin}
              className="inline-flex items-center gap-1.5 rounded-full border border-purple-200 bg-white px-4 py-2 text-xs font-bold text-[#4C1D95] hover:bg-purple-50 transition-colors"
            >
              <LogIn className="h-3.5 w-3.5" />
              Client Login
            </button>
            <button
              type="button"
              onClick={onBookDemo}
              className="inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-[#FACC15] to-[#F59E0B] px-4 py-2 text-xs font-extrabold text-slate-950 shadow-sm hover:brightness-105 transition-all"
            >
              Book Free Demo
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>

          <button
            type="button"
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            className="lg:hidden inline-flex h-10 w-10 items-center justify-center rounded-xl border border-purple-200 text-[#4C1D95]"
            aria-label="Toggle menu"
          >
            {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>

        {mobileMenuOpen && (
          <div className="lg:hidden border-t border-purple-100 bg-white px-4 py-4 space-y-2.5">
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  onNavigate('/');
                }}
                className="rounded-xl bg-slate-50 px-3 py-2 text-left text-xs font-bold text-slate-700"
              >
                Home
              </button>
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  onNavigate('/products/ngo-erp');
                }}
                className="rounded-xl bg-slate-50 px-3 py-2 text-left text-xs font-bold text-slate-700"
              >
                Products
              </button>
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  onNavigate('/institute-register');
                }}
                className="rounded-xl bg-slate-50 px-3 py-2 text-left text-xs font-bold text-slate-700"
              >
                Partner With Us
              </button>
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  onNavigate('/visitor-enquiry');
                }}
                className="rounded-xl bg-slate-50 px-3 py-2 text-left text-xs font-bold text-slate-700"
              >
                Contact
              </button>
            </div>
            <div className="flex gap-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  onOpenLogin();
                }}
                className="flex-1 rounded-full border border-purple-200 py-2 text-xs font-bold text-[#4C1D95]"
              >
                Client Login
              </button>
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  onBookDemo();
                }}
                className="flex-1 rounded-full bg-gradient-to-r from-[#FACC15] to-[#F59E0B] py-2 text-xs font-extrabold text-slate-950"
              >
                Book Free Demo
              </button>
            </div>
          </div>
        )}
      </header>

      {/* Hero Header */}
      <section className="relative overflow-hidden bg-gradient-to-br from-[#240B5C] via-[#3F168D] to-[#5B21B6] text-white">
        <div className="absolute inset-0 pointer-events-none">
          <div className="absolute -top-24 -left-20 h-72 w-72 rounded-full bg-purple-400/20 blur-3xl" />
          <div className="absolute -bottom-24 right-0 h-80 w-80 rounded-full bg-amber-300/15 blur-3xl" />
        </div>

        <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-12 pb-14 text-center">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 border border-white/20 px-3.5 py-1 text-[11px] font-extrabold uppercase tracking-wider text-amber-300">
            <Sparkles className="h-3.5 w-3.5" />
            Flexible Plans by ELTNOY
          </span>
          <h1 className="mt-4 text-3xl sm:text-5xl font-black tracking-tight text-white">
            Find the right plan for your organisation
          </h1>
          <p className="mt-3 max-w-2xl mx-auto text-sm sm:text-base text-purple-100/90 leading-relaxed">
            Choose your product below to explore Starter, Professional and Enterprise plans — tailored for NGOs, schools, academies and digital teams.
          </p>

          {/* 7 Product Tabs */}
          <div className="mt-8 flex flex-wrap items-center justify-center gap-2">
            {PRICING_PRODUCTS.map((product) => {
              const Icon = product.icon;
              const isActive = product.id === activeProduct.id;
              return (
                <button
                  key={product.id}
                  type="button"
                  onClick={() => setActiveProductId(product.id)}
                  className={`inline-flex items-center gap-2 rounded-full px-4 py-2.5 text-xs sm:text-[13px] font-extrabold transition-all ${
                    isActive
                      ? 'bg-gradient-to-r from-[#FACC15] to-[#F59E0B] text-slate-950 shadow-lg shadow-amber-500/25 scale-[1.02]'
                      : 'bg-white/10 text-white border border-white/15 hover:bg-white/20'
                  }`}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  <span>{product.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* Main Plans Section */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-14">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-8">
          <div>
            <div className="flex items-center gap-3 flex-wrap">
              <h2 className="text-2xl sm:text-3xl font-black text-slate-900">
                {activeProduct.label} <span className="text-[#5B21B6]">Plans</span>
              </h2>
              {activeProduct.productRoute && (
                <button
                  type="button"
                  onClick={() => onNavigate(activeProduct.productRoute!)}
                  className="inline-flex items-center gap-1 rounded-full bg-purple-100 px-3 py-1 text-xs font-bold text-[#5B21B6] hover:bg-purple-200 transition-colors"
                >
                  Explore {activeProduct.label}
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
            <p className="mt-1.5 text-sm text-slate-600">{activeProduct.subtitle}</p>
          </div>

          {/* Monthly | Yearly Toggle Pill */}
          <div className="inline-flex items-center self-start sm:self-auto rounded-full bg-white p-1 border border-purple-200 shadow-sm">
            <button
              type="button"
              onClick={() => setBillingCycle('monthly')}
              className={`rounded-full px-4 py-2 text-xs font-extrabold transition-all ${
                billingCycle === 'monthly'
                  ? 'bg-[#5B21B6] text-white shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Monthly
            </button>
            <button
              type="button"
              onClick={() => setBillingCycle('yearly')}
              className={`inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-extrabold transition-all ${
                billingCycle === 'yearly'
                  ? 'bg-[#5B21B6] text-white shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Yearly
              <span
                className={`rounded-full px-2 py-0.5 text-[10px] font-black ${
                  billingCycle === 'yearly'
                    ? 'bg-amber-300 text-slate-950'
                    : 'bg-emerald-100 text-emerald-700'
                }`}
              >
                Save 20%
              </span>
            </button>
          </div>
        </div>

        {/* 3 Plan Cards */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-stretch">
          {activeProduct.plans.map((plan) => {
            const isFeatured = Boolean(plan.featured);
            return (
              <div
                key={plan.name}
                className={`relative rounded-3xl p-6 sm:p-7 flex flex-col justify-between transition-all ${
                  isFeatured
                    ? 'bg-gradient-to-br from-[#240B5C] via-[#3F168D] to-[#5B21B6] text-white shadow-2xl shadow-purple-900/25 ring-2 ring-amber-300/80 lg:-translate-y-1'
                    : 'bg-white text-slate-900 border border-purple-100 shadow-sm hover:shadow-lg'
                }`}
              >
                {isFeatured && (
                  <span className="absolute -top-3.5 right-6 inline-flex items-center rounded-full bg-gradient-to-r from-[#FACC15] to-[#F59E0B] px-3.5 py-1 text-[11px] font-black uppercase tracking-wide text-slate-950 shadow">
                    Recommended
                  </span>
                )}

                <div>
                  <div className="flex items-center justify-between gap-2">
                    <h3 className={`text-xl font-black ${isFeatured ? 'text-white' : 'text-slate-900'}`}>
                      {plan.name}
                    </h3>
                    <span
                      className={`rounded-full px-3 py-1 text-[11px] font-extrabold ${
                        isFeatured
                          ? 'bg-white/15 text-amber-300'
                          : 'bg-purple-50 text-[#5B21B6]'
                      }`}
                    >
                      {billingCycle === 'yearly' ? plan.yearlyLabel : plan.monthlyLabel}
                    </span>
                  </div>

                  <p
                    className={`mt-2 text-xs sm:text-[13px] leading-relaxed ${
                      isFeatured ? 'text-purple-100/90' : 'text-slate-600'
                    }`}
                  >
                    {plan.tagline}
                  </p>

                  <div
                    className={`mt-5 pb-5 border-b ${
                      isFeatured ? 'border-white/15' : 'border-slate-100'
                    }`}
                  >
                    <div className="flex flex-wrap items-baseline gap-1.5">
                      <p
                        className={`text-2xl sm:text-3xl font-black tracking-tight ${
                          isFeatured ? 'text-amber-300' : 'text-[#5B21B6]'
                        }`}
                      >
                        {plan.priceAmount ?? (billingCycle === 'yearly' ? 'Annual Custom Quote' : 'Monthly Custom Quote')}
                      </p>
                      {plan.pricePeriod && (
                        <span
                          className={`text-xs font-extrabold ${
                            isFeatured ? 'text-purple-100' : 'text-slate-600'
                          }`}
                        >
                          {plan.pricePeriod}
                        </span>
                      )}
                    </div>
                    <p
                      className={`mt-1.5 text-xs ${
                        isFeatured ? 'text-purple-200' : 'text-slate-500'
                      }`}
                    >
                      {plan.yearlyNote}
                    </p>
                  </div>

                  <ul className="mt-5 space-y-2.5">
                    {plan.highlights.map((item) => (
                      <li key={item} className="flex items-start gap-2.5 text-xs sm:text-[13px]">
                        <span
                          className={`mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full ${
                            isFeatured
                              ? 'bg-emerald-400/20 text-emerald-300'
                              : 'bg-emerald-100 text-emerald-700'
                          }`}
                        >
                          <Check className="h-3 w-3 stroke-[2.8]" />
                        </span>
                        <span className={isFeatured ? 'text-purple-50' : 'text-slate-700'}>
                          {item}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>

                <button
                  type="button"
                  onClick={onBookDemo}
                  className={`mt-7 w-full inline-flex items-center justify-center gap-2 rounded-2xl px-5 py-3 text-sm font-extrabold transition-all ${
                    isFeatured
                      ? 'bg-gradient-to-r from-[#FACC15] to-[#F59E0B] text-slate-950 shadow-lg hover:brightness-105'
                      : 'bg-[#5B21B6] text-white hover:bg-[#4C1D95] shadow-sm'
                  }`}
                >
                  {plan.ctaLabel}
                  <ArrowRight className="h-4 w-4" />
                </button>
              </div>
            );
          })}
        </div>

        {/* Compare Plan Features Table */}
        <section className="mt-14 rounded-3xl bg-white border border-purple-100 shadow-sm overflow-hidden">
          <div className="px-6 py-6 border-b border-purple-100 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
            <div>
              <h3 className="text-xl sm:text-2xl font-black text-slate-900">
                Compare plan features
              </h3>
              <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
                Side-by-side breakdown for {activeProduct.label} ({billingCycle === 'yearly' ? 'Yearly' : 'Monthly'} billing)
              </p>
            </div>
            <button
              type="button"
              onClick={onBookDemo}
              className="self-start sm:self-auto inline-flex items-center gap-1.5 rounded-full bg-purple-50 px-4 py-2 text-xs font-extrabold text-[#5B21B6] hover:bg-purple-100 transition-colors"
            >
              Get full feature brochure
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[600px] text-left border-collapse">
              <thead>
                <tr className="bg-[#FAF8FF] border-b border-purple-100 text-xs font-extrabold uppercase tracking-wider text-slate-600">
                  <th className="py-3.5 px-6">Feature</th>
                  <th className="py-3.5 px-4 text-center">{activeProduct.plans[0]?.name ?? 'Basic'}</th>
                  <th className="py-3.5 px-4 text-center text-[#5B21B6] bg-purple-50/70">
                    {activeProduct.plans[1]?.name ?? 'Starter'}
                  </th>
                  <th className="py-3.5 px-4 text-center">{activeProduct.plans[2]?.name ?? 'Premium'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {activeProduct.comparisonRows.map((row) => (
                  <tr key={row.feature} className="hover:bg-slate-50/70 transition-colors">
                    <td className="py-3.5 px-6 font-semibold text-slate-800">{row.feature}</td>
                    <td className="py-3.5 px-4 text-center">{renderCell(row.starter)}</td>
                    <td className="py-3.5 px-4 text-center bg-purple-50/35">
                      {renderCell(row.professional)}
                    </td>
                    <td className="py-3.5 px-4 text-center">{renderCell(row.enterprise)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {/* Bottom CTA Banner */}
        <section className="mt-12 rounded-3xl bg-gradient-to-r from-[#240B5C] via-[#3F168D] to-[#5B21B6] p-7 sm:p-10 text-white shadow-xl flex flex-col md:flex-row items-center justify-between gap-6">
          <div>
            <h3 className="text-2xl sm:text-3xl font-black text-white">
              Need a customised plan?
            </h3>
            <p className="mt-2 max-w-xl text-sm text-purple-100/90">
              Combine NGO ERP, School ERP, LMS, Live Meet and Online Exam in one unified organisation workspace with custom onboarding.
            </p>
          </div>
          <button
            type="button"
            onClick={onBookDemo}
            className="shrink-0 inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-[#FACC15] to-[#F59E0B] px-7 py-3.5 text-sm font-black text-slate-950 shadow-lg hover:brightness-105 transition-all"
          >
            Book Free Demo
            <ArrowRight className="h-4 w-4" />
          </button>
        </section>
      </main>
    </div>
  );
};
