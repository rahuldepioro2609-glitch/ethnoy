/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef } from 'react';
import {
  Search,
  ChevronDown,
  ArrowRight,
  Menu,
  X,
  Wrench,
  Video,
  GraduationCap,
  Sparkles,
  Building2,
  User,
  LayoutDashboard,
  Home,
  LogOut,
} from 'lucide-react';
import { ExamItem } from '../data/portalData';
import { BrandLogo } from './BrandLogo';
import { useLanguage } from '../utils/languageContext';
import { DOC_UTILITY_TOOL_META, type DocUtilityConversionKind } from '../utils/docUtility';

interface StickyNavbarProps {
  onNavigate?: (path: string) => void;
  onOpenSearch: () => void;
  onOpenLogin: () => void;
  account: { name: string; role: 'candidate' | 'center' | 'official' } | null;
  authLoading: boolean;
  onSignOut: () => void;
  onOpenAdmitCard: () => void;
  onOpenMockExam: () => void;
  onOpenCenterLocator: () => void;
  onOpenNoticeCategory: (cat: string) => void;
  onSelectExamFilter: (examId?: string) => void;
  onOpenResultsPortal: () => void;
  onOpenAnswerKeyPortal: () => void;
  onOpenInstituteDashboard: () => void;
  onOpenCandidateLogin?: () => void;
  onOpenPricing?: () => void;
  onRequestDemo?: () => void;
  onOpenUtility?: (tool?: DocUtilityConversionKind) => void;
  onOpenLiveMeet?: () => void;
  onOpenLiveEClass?: () => void;
  onOpenMcqStudio?: () => void;
  instituteReturn?: { name: string; role?: 'center' | 'candidate'; href: string; signOutHref: string } | null;
  examinations: ExamItem[];
  activeNavTab: string;
  setActiveNavTab: (tab: string) => void;
}

const scrollToSection = (id: string) => {
  document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' });
};

export const StickyNavbar: React.FC<StickyNavbarProps> = ({
  onNavigate,
  onOpenSearch,
  onOpenLogin,
  account,
  authLoading,
  onSignOut,
  onSelectExamFilter,
  onOpenInstituteDashboard,
  onOpenCandidateLogin,
  onOpenPricing,
  onRequestDemo,
  onOpenUtility,
  onOpenLiveMeet,
  onOpenLiveEClass,
  onOpenMcqStudio,
  instituteReturn,
  activeNavTab,
  setActiveNavTab,
}) => {
  const { t } = useLanguage();
  const [activeDropdown, setActiveDropdown] = useState<string | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const navRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (navRef.current && !navRef.current.contains(e.target as Node)) {
        setActiveDropdown(null);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const toggleDropdown = (name: string) => {
    setActiveDropdown((prev) => (prev === name ? null : name));
  };

  const handleRequestDemo = () => {
    setActiveDropdown(null);
    setMobileMenuOpen(false);
    if (onRequestDemo) onRequestDemo();
    else if (onNavigate) onNavigate('/visitor-enquiry');
    else onOpenInstituteDashboard();
  };

  const handleOpenPricing = () => {
    setActiveDropdown(null);
    setMobileMenuOpen(false);
    if (onOpenPricing) onOpenPricing();
    else if (onNavigate) onNavigate('/pricing');
    else handleRequestDemo();
  };

  return (
    <header
      ref={navRef}
      className="sticky top-0 z-40 bg-white shadow-[0_4px_20px_rgba(35,16,89,0.09)]"
    >
      {/* ROW 1: Clean White Brand & Quick Actions Row (NGO-style airy header) */}
      <div className="border-b border-purple-100/90 bg-white">
        <div className="mx-auto flex max-w-[1440px] items-center justify-between gap-3 px-4 py-2.5 md:px-8">
          {/* Left: Brand Logo + Subtitle */}
          <div className="flex min-w-0 items-center gap-3.5">
            <button
              type="button"
              onClick={() => {
                setActiveNavTab('Home');
                onSelectExamFilter(undefined);
                setActiveDropdown(null);
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              className="flex shrink-0 items-center rounded-lg p-0.5 text-left focus-visible:outline-purple-700 cursor-pointer"
              aria-label="ELTNOY Technology Home"
            >
              <BrandLogo />
            </button>

            <div className="hidden md:flex items-center gap-3 pl-1">
              <span className="h-9 w-px bg-purple-200" aria-hidden="true" />
              <div className="leading-tight">
                <p className="text-xs font-black tracking-tight text-[#231059]">
                  Digital Solutions for Education &amp; Social Impact
                </p>
                <p className="mt-0.5 text-[10.5px] font-semibold text-purple-700">
                  NGO ERP · School ERP · LMS · Live Meet · Online Exams
                </p>
              </div>
            </div>
          </div>

          {/* Right: Quick Action Pills (Live Meet, Live E-Class, Session/Portal, Request Demo) */}
          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={() => onOpenLiveMeet?.()}
              className="hidden sm:inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-[#DC2626] to-[#EA580C] px-3.5 py-1.5 text-xs font-extrabold text-white shadow-xs transition hover:brightness-110 cursor-pointer"
            >
              <span className="h-2 w-2 rounded-full bg-white animate-pulse" />
              <Video className="h-3.5 w-3.5" />
              <span>Live Meet</span>
            </button>

            <button
              type="button"
              onClick={() => onOpenLiveEClass?.()}
              className="hidden xl:inline-flex items-center gap-1.5 rounded-full border border-purple-200 bg-purple-50 px-3.5 py-1.5 text-xs font-extrabold text-[#3B1999] transition hover:bg-purple-100 cursor-pointer"
            >
              <GraduationCap className="h-3.5 w-3.5" />
              <span>Live E-Class</span>
            </button>

            <button
              type="button"
              onClick={() => onOpenMcqStudio?.()}
              className="hidden sm:inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3.5 py-1.5 text-xs font-extrabold text-emerald-800 transition hover:bg-emerald-100 cursor-pointer"
            >
              <Sparkles className="h-3.5 w-3.5" />
              <span>MCQ Studio</span>
            </button>

            <button
              type="button"
              onClick={() => (onNavigate ? onNavigate('/balatalent/app') : window.location.assign('/balatalent/app'))}
              className="hidden sm:inline-flex items-center gap-1.5 rounded-full border border-purple-200 bg-purple-50 px-3.5 py-1.5 text-xs font-extrabold text-purple-800 transition hover:bg-purple-100 cursor-pointer"
            >
              <Sparkles className="h-3.5 w-3.5" />
              <span>BalaTalent.ai</span>
            </button>

            {/* Client Login Dropdown (placed neatly in the Brand Row below the top bar) */}
            <div className="relative">
              {authLoading ? (
                <span className="inline-block h-8 w-28 animate-pulse rounded-full bg-purple-100" />
              ) : account ? (
                <button
                  type="button"
                  onClick={() => toggleDropdown('client-login')}
                  className="inline-flex max-w-[185px] items-center gap-1.5 rounded-full border border-purple-200 bg-purple-50 py-1.5 pl-2 pr-3 text-xs font-extrabold text-[#231059] hover:bg-purple-100 transition cursor-pointer"
                  aria-expanded={activeDropdown === 'client-login'}
                >
                  <span className="grid h-5 w-5 shrink-0 place-items-center rounded-full bg-purple-700 text-white">
                    {account.role === 'center' ? <Building2 className="h-3 w-3" /> : <User className="h-3 w-3" />}
                  </span>
                  <span className="truncate">{account.name}</span>
                  <ChevronDown className={`h-3.5 w-3.5 shrink-0 text-purple-700 transition-transform ${activeDropdown === 'client-login' ? 'rotate-180' : ''}`} />
                </button>
              ) : instituteReturn ? (
                <button
                  type="button"
                  onClick={() => toggleDropdown('client-login')}
                  className="inline-flex max-w-[185px] items-center gap-1.5 rounded-full border border-purple-200 bg-purple-50 py-1.5 pl-2 pr-3 text-xs font-extrabold text-[#231059] hover:bg-purple-100 transition cursor-pointer"
                  aria-expanded={activeDropdown === 'client-login'}
                >
                  <span className="grid h-5 w-5 shrink-0 place-items-center rounded-full bg-purple-700 text-white">
                    <Building2 className="h-3 w-3" />
                  </span>
                  <span className="truncate">{instituteReturn.name}</span>
                  <ChevronDown className={`h-3.5 w-3.5 shrink-0 text-purple-700 transition-transform ${activeDropdown === 'client-login' ? 'rotate-180' : ''}`} />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => toggleDropdown('client-login')}
                  className="inline-flex items-center gap-1.5 rounded-full bg-[#15803D] hover:bg-[#166534] px-3.5 py-1.5 text-xs font-extrabold text-white shadow-xs transition sm:py-2 cursor-pointer"
                  aria-expanded={activeDropdown === 'client-login'}
                  aria-haspopup="true"
                >
                  <User className="h-3.5 w-3.5" />
                  <span>Client Login</span>
                  <ChevronDown className={`h-3.5 w-3.5 opacity-90 transition-transform ${activeDropdown === 'client-login' ? 'rotate-180' : ''}`} />
                </button>
              )}

              {activeDropdown === 'client-login' && (
                <div
                  role="menu"
                  className="absolute right-0 mt-2 w-56 rounded-xl border border-purple-200 bg-white py-1.5 text-xs text-slate-800 shadow-2xl z-50"
                >
                  {account ? (
                    <>
                      <div className="border-b border-slate-100 px-3.5 py-2">
                        <p className="truncate font-extrabold text-[#1B0F4E]">{account.name}</p>
                        <p className="text-[10px] font-semibold uppercase tracking-wide text-purple-600">
                          {account.role === 'center' ? 'Organisation Account' : account.role === 'candidate' ? 'Student Account' : 'Admin Account'}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setActiveDropdown(null);
                          onOpenLogin();
                        }}
                        className="flex w-full items-center gap-2 px-3.5 py-2 text-left font-bold text-[#1B0F4E] hover:bg-purple-50 cursor-pointer"
                      >
                        <LayoutDashboard className="h-3.5 w-3.5 text-purple-600" />
                        <span>Open Dashboard</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setActiveDropdown(null);
                          onSignOut();
                        }}
                        className="flex w-full items-center gap-2 px-3.5 py-2 text-left font-bold text-rose-600 hover:bg-rose-50 cursor-pointer"
                      >
                        <LogOut className="h-3.5 w-3.5" />
                        <span>Sign Out</span>
                      </button>
                    </>
                  ) : instituteReturn ? (
                    <>
                      <div className="border-b border-slate-100 px-3.5 py-2">
                        <p className="truncate font-extrabold text-[#1B0F4E]">{instituteReturn.name}</p>
                        <p className="text-[10px] font-semibold uppercase tracking-wide text-purple-600">
                          Active {instituteReturn.role === 'candidate' ? 'Student' : 'Organisation'} Session
                        </p>
                      </div>
                      <a
                        href={instituteReturn.href}
                        className="flex w-full items-center gap-2 px-3.5 py-2 text-left font-bold text-[#1B0F4E] hover:bg-purple-50"
                      >
                        <LayoutDashboard className="h-3.5 w-3.5 text-purple-600" />
                        <span>Return to Dashboard</span>
                      </a>
                      <a
                        href={instituteReturn.signOutHref}
                        className="flex w-full items-center gap-2 px-3.5 py-2 text-left font-bold text-rose-600 hover:bg-rose-50"
                      >
                        <LogOut className="h-3.5 w-3.5" />
                        <span>Sign Out</span>
                      </a>
                    </>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          setActiveDropdown(null);
                          onOpenInstituteDashboard();
                        }}
                        className="flex w-full items-center gap-2.5 px-3.5 py-2 text-left hover:bg-purple-50 cursor-pointer"
                      >
                        <Building2 className="h-4 w-4 text-purple-600 shrink-0" />
                        <div>
                          <p className="font-bold text-[#1B0F4E]">Organisation / NGO Login</p>
                          <p className="text-[10px] text-slate-500">ERP, LMS &amp; Portal Admin</p>
                        </div>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setActiveDropdown(null);
                          if (onOpenCandidateLogin) onOpenCandidateLogin();
                          else onOpenLogin();
                        }}
                        className="flex w-full items-center gap-2.5 px-3.5 py-2 text-left hover:bg-purple-50 cursor-pointer"
                      >
                        <User className="h-4 w-4 text-indigo-600 shrink-0" />
                        <div>
                          <p className="font-bold text-[#1B0F4E]">Student / Candidate Login</p>
                          <p className="text-[10px] text-slate-500">Exams, Admit Cards &amp; Results</p>
                        </div>
                      </button>
                      <div className="my-1 border-t border-slate-100" />
                      <button
                        type="button"
                        onClick={() => {
                          setActiveDropdown(null);
                          onOpenLogin();
                        }}
                        className="flex w-full items-center justify-between px-3.5 py-2 text-left font-bold text-purple-700 hover:bg-purple-50 cursor-pointer"
                      >
                        <span>All Login Portals</span>
                        <span>→</span>
                      </button>
                    </>
                  )}
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={handleRequestDemo}
              className="inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-[#5B21B6] via-[#7C3AED] to-[#8B5CF6] px-4 py-1.5 text-xs font-extrabold text-white shadow-sm shadow-purple-700/25 transition hover:brightness-110 sm:px-4.5 sm:py-2 cursor-pointer"
            >
              <span>Request Demo</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>

            <button
              type="button"
              onClick={() => setMobileMenuOpen((prev) => !prev)}
              aria-label="Toggle navigation menu"
              className="grid h-9 w-9 place-items-center rounded-lg border border-purple-200 text-[#231059] hover:bg-purple-50 lg:hidden cursor-pointer"
            >
              {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </div>
        </div>
      </div>

      {/* ROW 2: Dedicated Full-Width Royal Purple Navigation Bar (like NGO's separate green nav strip) */}
      <div className="hidden lg:block bg-gradient-to-r from-[#2E1065] via-[#4C1D95] to-[#5B21B6] text-white border-b border-purple-950/40">
        <div className="mx-auto flex max-w-[1440px] items-center justify-between gap-4 px-4 py-2 md:px-8">
          <nav
            aria-label="Primary Navigation"
            className="flex items-center gap-1.5 xl:gap-2 text-[13px] font-bold"
          >
            {/* 1. Home */}
            <button
              type="button"
              onClick={() => {
                setActiveNavTab('Home');
                onSelectExamFilter(undefined);
                setActiveDropdown(null);
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 transition cursor-pointer ${
                activeNavTab === 'Home'
                  ? 'bg-gradient-to-r from-[#F59E0B] to-[#F97316] text-white shadow-sm'
                  : 'text-white/95 hover:bg-white/15'
              }`}
            >
              <Home className="h-3.5 w-3.5" />
              <span>{t('Home')}</span>
            </button>

            {/* 2. Solutions Dropdown */}
            <div className="relative">
              <button
                type="button"
                onClick={() => toggleDropdown('solutions')}
                className={`inline-flex items-center gap-1 rounded-lg px-3.5 py-1.5 transition cursor-pointer ${
                  activeDropdown === 'solutions' || activeNavTab === 'Solutions'
                    ? 'bg-white/20 text-amber-200'
                    : 'text-white/95 hover:bg-white/15'
                }`}
                aria-expanded={activeDropdown === 'solutions'}
              >
                <span>Solutions</span>
                <ChevronDown className="h-3.5 w-3.5 opacity-80" />
              </button>
              {activeDropdown === 'solutions' && (
                <div className="absolute left-0 mt-2 w-64 rounded-2xl border border-purple-100 bg-white py-2 text-slate-800 shadow-xl z-50">
                  {[
                    { label: 'NGO ERP', desc: 'Projects, volunteers, donations & impact', action: () => (onNavigate ? onNavigate('/products/ngo-erp') : scrollToSection('eltnoy-solutions')) },
                    { label: 'School ERP', desc: 'Exams, marksheets, HR, payroll, transport & more', action: () => (onNavigate ? onNavigate('/products/school-erp') : scrollToSection('eltnoy-solutions')) },
                    { label: 'LMS (Learning Management)', desc: 'Courses, live classes, VOD & AI assistant', action: () => (onNavigate ? onNavigate('/products/lms') : scrollToSection('eltnoy-solutions')) },
                    { label: 'ELTNOY Live Meet', desc: 'Interactive MCQ teaching, webinars & meetings', action: () => (onNavigate ? onNavigate('/products/live-meet') : onOpenLiveMeet?.()) },
                    { label: 'Live E-Class Portal', desc: 'Virtual classrooms & scheduled batches', action: () => (onOpenLiveEClass ? onOpenLiveEClass() : scrollToSection('eltnoy-solutions')) },
                    { label: 'MCQ Live Studio', desc: 'Teach live MCQs, auto test series & PDF notes', action: () => (onOpenMcqStudio ? onOpenMcqStudio() : scrollToSection('eltnoy-solutions')) },
                    { label: 'BalaTalent.ai', desc: 'Learning paths, resume builder, mock interviews & placement drives', action: () => (onNavigate ? onNavigate('/balatalent/app') : window.location.assign('/balatalent/app')) },
                    { label: 'Online Exam Suite', desc: 'CBT & OMR tests, admit cards, ranks & analytics', action: () => (onNavigate ? onNavigate('/products/online-exam') : scrollToSection('eltnoy-solutions')) },
                  ].map((item) => (
                    <button
                      key={item.label}
                      type="button"
                      onClick={() => {
                        setActiveNavTab('Solutions');
                        setActiveDropdown(null);
                        item.action();
                      }}
                      className="flex w-full flex-col px-4 py-2 text-left hover:bg-purple-50 transition-colors cursor-pointer"
                    >
                      <span className="text-xs font-extrabold text-[#1E1048]">{item.label}</span>
                      <span className="text-[11px] text-slate-500">{item.desc}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* 3. Features Dropdown */}
            <div className="relative">
              <button
                type="button"
                onClick={() => toggleDropdown('features')}
                className={`inline-flex items-center gap-1 rounded-lg px-3.5 py-1.5 transition cursor-pointer ${
                  activeDropdown === 'features' || activeNavTab === 'Features'
                    ? 'bg-white/20 text-amber-200'
                    : 'text-white/95 hover:bg-white/15'
                }`}
                aria-expanded={activeDropdown === 'features'}
              >
                <span>Features</span>
                <ChevronDown className="h-3.5 w-3.5 opacity-80" />
              </button>
              {activeDropdown === 'features' && (
                <div className="absolute left-0 mt-2 w-64 rounded-2xl border border-purple-100 bg-white py-2 text-slate-800 shadow-xl z-50">
                  {[
                    { label: '12+ Core ERP Modules', desc: 'Members, students, fees, ID cards & reports', action: () => scrollToSection('eltnoy-modules') },
                    { label: 'AI Assistant & Live Chat', desc: '24×7 AI mentor for NGOs & organisations', action: () => window.dispatchEvent(new CustomEvent('eltnoy:open-ai-chat')) },
                    { label: 'Dedicated Cloud Architecture', desc: 'Dedicated domain & isolated data per org', action: () => scrollToSection('about-eltnoy') },
                    { label: 'Document & Image Utility', desc: 'PDF, Word & Image converter suite', action: () => (onOpenUtility ? onOpenUtility() : onOpenInstituteDashboard()) },
                  ].map((item) => (
                    <button
                      key={item.label}
                      type="button"
                      onClick={() => {
                        setActiveNavTab('Features');
                        setActiveDropdown(null);
                        item.action();
                      }}
                      className="flex w-full flex-col px-4 py-2 text-left hover:bg-purple-50 transition-colors cursor-pointer"
                    >
                      <span className="text-xs font-extrabold text-[#1E1048]">{item.label}</span>
                      <span className="text-[11px] text-slate-500">{item.desc}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* 4. Pricing */}
            <button
              type="button"
              onClick={() => {
                setActiveNavTab('Pricing');
                setActiveDropdown(null);
                handleOpenPricing();
              }}
              className={`rounded-lg px-3.5 py-1.5 transition cursor-pointer ${
                activeNavTab === 'Pricing'
                  ? 'bg-white/20 text-amber-200'
                  : 'text-white/95 hover:bg-white/15'
              }`}
            >
              Pricing
            </button>

            {/* 5. Partner With Us Dropdown */}
            <div className="relative">
              <button
                type="button"
                onClick={() => toggleDropdown('partner')}
                className={`inline-flex items-center gap-1 rounded-lg px-3.5 py-1.5 transition cursor-pointer ${
                  activeDropdown === 'partner' || activeNavTab === 'Partner'
                    ? 'bg-white/20 text-amber-200'
                    : 'text-white/95 hover:bg-white/15'
                }`}
                aria-expanded={activeDropdown === 'partner'}
              >
                <span>Partner With Us</span>
                <ChevronDown className="h-3.5 w-3.5 opacity-80" />
              </button>
              {activeDropdown === 'partner' && (
                <div className="absolute left-0 mt-2 w-64 rounded-2xl border border-purple-100 bg-white py-2 text-slate-800 shadow-xl z-50">
                  <button
                    type="button"
                    onClick={() => {
                      setActiveNavTab('Partner');
                      setActiveDropdown(null);
                      scrollToSection('eltnoy-partners');
                    }}
                    className="flex w-full flex-col px-4 py-2 text-left hover:bg-purple-50 cursor-pointer"
                  >
                    <span className="text-xs font-extrabold text-[#1E1048]">Trusted Partner Portals</span>
                    <span className="text-[11px] text-slate-500">Explore live NGO, school &amp; academy sites</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setActiveNavTab('Partner');
                      setActiveDropdown(null);
                      onOpenInstituteDashboard();
                    }}
                    className="flex w-full flex-col px-4 py-2 text-left hover:bg-purple-50 cursor-pointer"
                  >
                    <span className="text-xs font-extrabold text-[#1E1048]">Onboard Your Organisation</span>
                    <span className="text-[11px] text-slate-500">Launch your own digital portal today</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setActiveNavTab('Careers');
                      setActiveDropdown(null);
                      scrollToSection('eltnoy-careers');
                    }}
                    className="flex w-full flex-col px-4 py-2 text-left hover:bg-purple-50 cursor-pointer"
                  >
                    <span className="text-xs font-extrabold text-[#1E1048]">Careers at ELTNOY</span>
                    <span className="text-[11px] text-slate-500">Join the ELTNOY Technology team</span>
                  </button>
                </div>
              )}
            </div>

            {/* 6. Resources Dropdown */}
            <div className="relative">
              <button
                type="button"
                onClick={() => toggleDropdown('resources')}
                className={`inline-flex items-center gap-1 rounded-lg px-3.5 py-1.5 transition cursor-pointer ${
                  activeDropdown === 'resources' || activeNavTab === 'Utility'
                    ? 'bg-white/20 text-amber-200'
                    : 'text-white/95 hover:bg-white/15'
                }`}
                aria-expanded={activeDropdown === 'resources'}
              >
                <span>Resources</span>
                <ChevronDown className="h-3.5 w-3.5 opacity-80" />
              </button>
              {activeDropdown === 'resources' && (
                <div className="absolute right-0 mt-2 w-[420px] overflow-hidden rounded-2xl border border-purple-100 bg-white text-slate-800 shadow-2xl z-50">
                  <div className="flex items-center justify-between border-b border-purple-100 bg-gradient-to-r from-purple-50 via-indigo-50 to-white px-4 py-2.5">
                    <div className="flex items-center gap-2">
                      <span className="grid h-7 w-7 place-items-center rounded-lg bg-[#5B21B6] text-white">
                        <Wrench className="h-3.5 w-3.5" />
                      </span>
                      <div>
                        <p className="text-xs font-extrabold text-[#1E1048]">ELTNOY Tools &amp; Live Platforms</p>
                        <p className="text-[10px] text-slate-500">Live Meet, Live E-Class &amp; Document Utilities</p>
                      </div>
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-1.5 border-b border-slate-100 p-2.5">
                    <button
                      type="button"
                      onClick={() => {
                        setActiveDropdown(null);
                        onOpenLiveMeet?.();
                      }}
                      className="flex items-center gap-2 rounded-xl border border-orange-100 bg-orange-50/70 px-3 py-2 text-left hover:bg-orange-100/70 cursor-pointer"
                    >
                      <Video className="h-4 w-4 text-orange-600 shrink-0" />
                      <div>
                        <p className="text-xs font-extrabold text-orange-950">Live Meet</p>
                        <p className="text-[10px] text-orange-700">HD Virtual Meetings</p>
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setActiveDropdown(null);
                        onOpenLiveEClass?.();
                      }}
                      className="flex items-center gap-2 rounded-xl border border-emerald-100 bg-emerald-50/70 px-3 py-2 text-left hover:bg-emerald-100/70 cursor-pointer"
                    >
                      <GraduationCap className="h-4 w-4 text-emerald-700 shrink-0" />
                      <div>
                        <p className="text-xs font-extrabold text-emerald-950">Live E-Class</p>
                        <p className="text-[10px] text-emerald-700">Interactive Classrooms</p>
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setActiveDropdown(null);
                        onOpenMcqStudio?.();
                      }}
                      className="col-span-2 flex items-center gap-2 rounded-xl border border-purple-100 bg-purple-50/70 px-3 py-2 text-left hover:bg-purple-100/70 cursor-pointer"
                    >
                      <Sparkles className="h-4 w-4 text-[#5B21B6] shrink-0" />
                      <div>
                        <p className="text-xs font-extrabold text-[#1E1048]">MCQ Live Studio</p>
                        <p className="text-[10px] text-purple-700">Zero video storage · YouTube Live · Auto Test Series</p>
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setActiveDropdown(null);
                        if (onNavigate) onNavigate('/balatalent/app');
                        else window.location.assign('/balatalent/app');
                      }}
                      className="col-span-2 flex items-center gap-2 rounded-xl border border-indigo-100 bg-indigo-50/70 px-3 py-2 text-left hover:bg-indigo-100/70 cursor-pointer"
                    >
                      <Sparkles className="h-4 w-4 text-indigo-700 shrink-0" />
                      <div>
                        <p className="text-xs font-extrabold text-[#1E1048]">BalaTalent.ai</p>
                        <p className="text-[10px] text-indigo-700">Skills · Resume · Mock Interviews · Placement Drives</p>
                      </div>
                    </button>
                  </div>
                  <div className="grid grid-cols-2 gap-1 p-2">
                    {DOC_UTILITY_TOOL_META.slice(0, 6).map((tool) => (
                      <button
                        key={tool.kind}
                        type="button"
                        onClick={() => {
                          setActiveNavTab('Utility');
                          setActiveDropdown(null);
                          if (onOpenUtility) onOpenUtility(tool.kind);
                          else onOpenInstituteDashboard();
                        }}
                        className="flex flex-col rounded-xl px-3 py-1.5 text-left hover:bg-purple-50 cursor-pointer"
                      >
                        <span className="text-xs font-bold text-[#1E1048]">{tool.label}</span>
                        <span className="line-clamp-1 text-[10px] text-slate-500">{tool.description}</span>
                      </button>
                    ))}
                  </div>
                  <div className="flex items-center justify-between border-t border-slate-100 bg-slate-50 px-4 py-2">
                    <span className="text-[11px] font-semibold text-slate-600">All PDF &amp; Image Converters</span>
                    <button
                      type="button"
                      onClick={() => {
                        setActiveNavTab('Utility');
                        setActiveDropdown(null);
                        onOpenUtility?.();
                      }}
                      className="inline-flex items-center gap-1 rounded-lg bg-[#5B21B6] px-3 py-1 text-[11px] font-bold text-white hover:bg-[#4C1D95] cursor-pointer"
                    >
                      <Sparkles className="h-3 w-3" />
                      <span>Open Utility</span>
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* 7. Contact Us */}
            <button
              type="button"
              onClick={() => {
                setActiveNavTab('Contact Us');
                setActiveDropdown(null);
                scrollToSection('footer-contact');
              }}
              className={`rounded-lg px-3.5 py-1.5 transition cursor-pointer ${
                activeNavTab === 'Contact Us'
                  ? 'bg-white/20 text-amber-200'
                  : 'text-white/95 hover:bg-white/15'
              }`}
            >
              {t('Contact Us')}
            </button>
          </nav>

          {/* Right side of Purple Bar: Free Demo Trial + Utility Tools + Search Circle */}
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={handleRequestDemo}
              className="inline-flex items-center gap-1.5 rounded-full bg-[#FFD426] px-4 py-1.5 text-xs font-black text-[#1B0C47] shadow-xs transition hover:brightness-105 cursor-pointer"
            >
              <Sparkles className="h-3.5 w-3.5" />
              <span>Free Demo Trial</span>
            </button>
            <button
              type="button"
              onClick={() => onOpenUtility?.()}
              className="inline-flex items-center gap-1.5 rounded-full bg-white px-3.5 py-1.5 text-xs font-extrabold text-[#3B1999] shadow-xs transition hover:bg-purple-50 cursor-pointer"
            >
              <Wrench className="h-3.5 w-3.5" />
              <span>Doc Utility</span>
            </button>
            <button
              type="button"
              onClick={onOpenSearch}
              title="Search (Ctrl+K)"
              aria-label="Search Solutions, Features, Pricing"
              className="grid h-8 w-8 place-items-center rounded-full bg-white text-[#4C1D95] shadow-xs transition hover:scale-105 hover:bg-purple-50 cursor-pointer"
            >
              <Search className="h-4 w-4 stroke-[2.4]" />
            </button>
          </div>
        </div>
      </div>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <nav
          aria-label={t('Mobile quick navigation')}
          className="border-t border-purple-100 bg-white px-4 py-3 shadow-lg lg:hidden"
        >
          <div className="flex flex-wrap gap-2">
            {[
              { label: 'Home', onClick: () => { setActiveNavTab('Home'); window.scrollTo({ top: 0, behavior: 'smooth' }); } },
              { label: 'Solutions', onClick: () => { setActiveNavTab('Solutions'); scrollToSection('eltnoy-solutions'); } },
              { label: 'Features', onClick: () => { setActiveNavTab('Features'); scrollToSection('eltnoy-modules'); } },
              { label: 'Pricing', onClick: handleOpenPricing },
              { label: 'Partner With Us', onClick: () => { setActiveNavTab('Partner'); scrollToSection('eltnoy-partners'); } },
              { label: 'Live Meet', onClick: () => onOpenLiveMeet?.() },
              { label: 'Live E-Class', onClick: () => onOpenLiveEClass?.() },
              { label: 'MCQ Studio', onClick: () => onOpenMcqStudio?.() },
              { label: 'BalaTalent.ai', onClick: () => (onNavigate ? onNavigate('/balatalent/app') : window.location.assign('/balatalent/app')) },
              { label: 'Utility Tools', onClick: () => onOpenUtility?.() },
              { label: 'Careers', onClick: () => scrollToSection('eltnoy-careers') },
              { label: 'Contact Us', onClick: () => scrollToSection('footer-contact') },
            ].map((item) => (
              <button
                key={item.label}
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  item.onClick();
                }}
                className={`rounded-full border px-3.5 py-1.5 text-xs font-bold transition ${
                  item.label === activeNavTab
                    ? 'border-[#5B21B6] bg-[#5B21B6] text-white'
                    : 'border-purple-200 bg-purple-50/50 text-[#1E1048] hover:bg-purple-100'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>
        </nav>
      )}
    </header>
  );
};
