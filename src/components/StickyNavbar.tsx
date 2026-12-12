/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef } from 'react';
import {
  Search,
  ChevronDown,
  User,
  Building2,
  LayoutDashboard,
  LogOut,
  Users,
  School,
  Code2,
  ClipboardCheck,
  Video,
  GraduationCap,
  Home,
  Briefcase,
  Wrench,
  Sparkles,
} from 'lucide-react';
import { ExamItem } from '../data/portalData';
import { BrandLogo } from './BrandLogo';
import { useLanguage } from '../utils/languageContext';
import { DOC_UTILITY_TOOL_META, type DocUtilityConversionKind } from '../utils/docUtility';

interface StickyNavbarProps {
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
  onOpenPricing?: () => void;
  onOpenUtility?: (tool?: DocUtilityConversionKind) => void;
  onOpenLiveMeet?: () => void;
  onOpenLiveEClass?: () => void;
  /**
   * Shown under the logo when this browser is signed in on a sibling portal (display-only hint,
   * utils/portalHint.ts). `href` always points at that portal's dashboard.
   */
  instituteReturn?: { name: string; role?: 'center' | 'candidate'; href: string; signOutHref: string } | null;
  examinations: ExamItem[];
  activeNavTab: string;
  setActiveNavTab: (tab: string) => void;
}

const scrollToSection = (id: string) => {
  document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' });
};

export const StickyNavbar: React.FC<StickyNavbarProps> = ({
  onOpenSearch,
  onOpenLogin,
  account,
  authLoading,
  onSignOut,
  onSelectExamFilter,
  onOpenInstituteDashboard,
  onOpenPricing,
  onOpenUtility,
  onOpenLiveMeet,
  onOpenLiveEClass,
  instituteReturn,
  activeNavTab,
  setActiveNavTab,
}) => {
  const { t } = useLanguage();
  const [activeDropdown, setActiveDropdown] = useState<string | null>(null);
  const dropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setActiveDropdown(null);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const toggleDropdown = (name: string) => {
    setActiveDropdown((prev) => (prev === name ? null : name));
  };

  const quickPlatforms = [
    { label: 'NGO ERP', icon: Users, color: 'text-emerald-600', target: 'eltnoy-solutions' },
    { label: 'School ERP', icon: School, color: 'text-blue-700', target: 'eltnoy-solutions' },
    { label: 'Web Designing', icon: Code2, color: 'text-amber-600', target: 'eltnoy-solutions' },
    { label: 'Exam Management', icon: ClipboardCheck, color: 'text-rose-600', target: 'eltnoy-solutions' },
    { label: 'Live Meet', icon: Video, color: 'text-violet-600', target: 'eltnoy-solutions' },
    { label: 'Live E-Class', icon: GraduationCap, color: 'text-emerald-600', target: 'eltnoy-solutions' },
  ];

  const mobileLinks: { label: string; activeTab?: string; onClick: () => void }[] = [
    {
      label: 'Home',
      activeTab: 'Home',
      onClick: () => {
        setActiveNavTab('Home');
        onSelectExamFilter(undefined);
        window.scrollTo({ top: 0, behavior: 'smooth' });
      },
    },
    {
      label: 'Solutions',
      activeTab: 'Solutions',
      onClick: () => {
        setActiveNavTab('Solutions');
        scrollToSection('eltnoy-solutions');
      },
    },
    {
      label: 'ERP Modules',
      activeTab: 'ERP Modules',
      onClick: () => {
        setActiveNavTab('ERP Modules');
        scrollToSection('eltnoy-modules');
      },
    },
    {
      label: 'Utility',
      activeTab: 'Utility',
      onClick: () => {
        setActiveNavTab('Utility');
        if (onOpenUtility) onOpenUtility();
        else onOpenInstituteDashboard();
      },
    },
    {
      label: 'Careers (Eltnoy Team)',
      activeTab: 'Careers',
      onClick: () => {
        setActiveNavTab('Careers');
        scrollToSection('eltnoy-careers');
      },
    },
    {
      label: 'Partner With Us',
      activeTab: 'Partner',
      onClick: () => {
        setActiveNavTab('Partner');
        scrollToSection('eltnoy-partner');
      },
    },
    {
      label: 'Contact Us',
      activeTab: 'Contact Us',
      onClick: () => {
        setActiveNavTab('Contact Us');
        scrollToSection('footer-contact');
      },
    },
    {
      label: 'Live Meet',
      activeTab: 'Live Meet',
      onClick: () => {
        setActiveNavTab('Live Meet');
        if (onOpenLiveMeet) onOpenLiveMeet();
        else scrollToSection('eltnoy-solutions');
      },
    },
    {
      label: 'Live E-Class',
      activeTab: 'Live E-Class',
      onClick: () => {
        setActiveNavTab('Live E-Class');
        if (onOpenLiveEClass) onOpenLiveEClass();
        else scrollToSection('eltnoy-solutions');
      },
    },
  ];

  return (
    <header className="sticky top-0 z-40 border-b border-slate-200/90 bg-white shadow-xs">
      {/* Row 1: White Brand Header + 5 Quick Platform Icons + Search + Account/Login */}
      <div className="mx-auto max-w-[1440px] px-4 md:px-8">
        <div className="flex min-h-[72px] items-center justify-between gap-3 py-2 sm:min-h-[76px]">
          <div className="flex min-w-0 items-center gap-3 xl:gap-5">
            <div className="flex min-w-0 shrink-0 flex-col items-start gap-1">
              <button
                type="button"
                onClick={() => {
                  setActiveNavTab('Home');
                  onSelectExamFilter(undefined);
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                className="flex shrink-0 items-center rounded-lg p-0.5 text-left focus-visible:outline-[#13429A]"
                aria-label="ELTNOY Technology Home"
              >
                <BrandLogo />
              </button>
              {account ? (
                <button
                  type="button"
                  onClick={onOpenLogin}
                  title={`${account.name} · ${account.role === 'center' ? 'Institute' : account.role === 'candidate' ? 'Student' : 'Admin'}`}
                  aria-label={`${account.name}, open dashboard`}
                  className="inline-flex max-w-[140px] items-center gap-1.5 overflow-hidden rounded-full border border-blue-200 bg-blue-50 py-1 pl-1.5 pr-2.5 text-[11px] font-bold text-[#0B224B] transition hover:bg-blue-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#13429A] sm:max-w-[260px]"
                >
                  <span className={`grid h-5 w-5 shrink-0 place-items-center rounded-full text-white ${account.role === 'center' ? 'bg-sky-700' : account.role === 'candidate' ? 'bg-[#13429A]' : 'bg-blue-800'}`}>
                    {account.role === 'center' ? <Building2 className="h-3 w-3" /> : <User className="h-3 w-3" />}
                  </span>
                  <span className="truncate">{account.name}</span>
                  <span className="shrink-0 text-[9px] font-extrabold uppercase tracking-wide text-slate-500">
                    {account.role === 'center' ? 'Institute' : account.role === 'candidate' ? 'Student' : 'Admin'}
                  </span>
                  <LayoutDashboard className="h-3.5 w-3.5 shrink-0 text-[#13429A]" />
                </button>
              ) : instituteReturn ? (
                <a
                  href={instituteReturn.href}
                  title={`${instituteReturn.role === 'candidate' ? 'Return to student dashboard' : t('Return to the institute dashboard')}: ${instituteReturn.name}`}
                  aria-label={`${instituteReturn.role === 'candidate' ? 'Return to student dashboard' : t('Return to the institute dashboard')}: ${instituteReturn.name}`}
                  className={`inline-flex max-w-[140px] items-center gap-1.5 overflow-hidden rounded-full border py-1 pl-1.5 pr-2.5 text-[11px] font-bold transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 sm:max-w-[260px] ${
                    instituteReturn.role === 'candidate'
                      ? 'border-blue-200 bg-blue-50 text-[#0B224B] hover:bg-blue-100 focus-visible:outline-[#13429A]'
                      : 'border-sky-200 bg-sky-50 text-sky-900 hover:bg-sky-100 focus-visible:outline-sky-700'
                  }`}
                >
                  <span className={`grid h-5 w-5 shrink-0 place-items-center rounded-full text-white ${instituteReturn.role === 'candidate' ? 'bg-[#13429A]' : 'bg-sky-700'}`}>
                    {instituteReturn.role === 'candidate' ? <User className="h-3 w-3" /> : <Building2 className="h-3 w-3" />}
                  </span>
                  <span className="truncate">{instituteReturn.name}</span>
                  <span className="shrink-0 text-[9px] font-extrabold uppercase tracking-wide text-slate-500">
                    {instituteReturn.role === 'candidate' ? 'Student' : 'Institute'}
                  </span>
                  <LayoutDashboard className={`h-3.5 w-3.5 shrink-0 ${instituteReturn.role === 'candidate' ? 'text-[#13429A]' : 'text-sky-700'}`} />
                </a>
              ) : null}
            </div>

            {/* 5 Quick Platform Icons (Desktop) */}
            <div className="hidden items-center divide-x divide-slate-200 border-l border-slate-200 pl-2 xl:flex">
              {quickPlatforms.map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.label}
                    type="button"
                    onClick={() => {
                      if (item.label === 'Live Meet' && onOpenLiveMeet) {
                        setActiveNavTab('Live Meet');
                        onOpenLiveMeet();
                      } else if (item.label === 'Live E-Class' && onOpenLiveEClass) {
                        setActiveNavTab('Live E-Class');
                        onOpenLiveEClass();
                      } else {
                        setActiveNavTab('Solutions');
                        scrollToSection(item.target);
                      }
                    }}
                    className="group flex flex-col items-center justify-center gap-1 px-3.5 py-1 text-center transition hover:bg-slate-50 rounded-md"
                  >
                    <Icon className={`h-5 w-5 ${item.color} transition-transform group-hover:scale-110`} />
                    <span className="text-[11px] font-bold text-[#0B224B] whitespace-nowrap">{item.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Right Controls: Search + Login / Sign out */}
          <div className="flex shrink-0 items-center gap-2 sm:gap-3">
            <button
              type="button"
              onClick={onOpenSearch}
              className="flex h-10 w-10 items-center justify-center rounded-full text-slate-600 transition hover:bg-slate-100 hover:text-slate-900 sm:h-auto sm:w-56 sm:justify-start sm:gap-2 sm:rounded-full sm:border sm:border-slate-300 sm:bg-slate-50 sm:px-3.5 sm:py-2 sm:text-left"
              title="Search (Ctrl+K)"
              aria-label="Search Solutions, Features, Pricing"
            >
              <Search className="h-4 w-4 shrink-0 text-slate-500" />
              <span className="hidden truncate text-xs text-slate-500 sm:inline">Search Solutions, Features...</span>
            </button>

            {authLoading ? (
              <span role="status" aria-label={t('Checking sign-in')} className="h-10 w-10 animate-pulse rounded-lg bg-slate-100" />
            ) : account ? (
              <button
                type="button"
                onClick={onSignOut}
                className="flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-2 text-xs font-bold text-white shadow-xs transition hover:bg-slate-700 sm:px-4 sm:text-sm"
                aria-label={t('Sign out')}
              >
                <LogOut className="h-4 w-4" />
                <span>{t('Sign out')}</span>
              </button>
            ) : instituteReturn ? (
              <a
                href={instituteReturn.signOutHref}
                className="flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-2 text-xs font-bold text-white shadow-xs transition hover:bg-slate-700 sm:px-4 sm:text-sm"
                aria-label={t('Sign out of institute account')}
              >
                <LogOut className="h-4 w-4" />
                <span>{t('Sign out')}</span>
              </a>
            ) : (
              <button
                type="button"
                onClick={onOpenLogin}
                className="flex items-center gap-1.5 rounded-lg bg-gradient-to-r from-[#12429E] to-[#1D63D8] px-3.5 py-2 text-xs font-bold text-white shadow-xs transition hover:from-[#0E347E] hover:to-[#1751B5] sm:px-4 sm:text-sm"
                aria-label={t('Login')}
              >
                <User className="h-4 w-4 stroke-[2.2]" />
                <span>{t('Login')}</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Row 2: Blue Gradient Primary Navbar (Desktop) */}
      <div className="hidden bg-gradient-to-r from-[#0B2A6B] via-[#13429A] to-[#0A255E] text-white lg:block">
        <div className="mx-auto flex min-h-[46px] max-w-[1440px] items-center justify-between px-4 md:px-8">
          <nav
            ref={dropdownRef}
            aria-label="Primary Navigation"
            className="flex w-full items-center justify-between gap-2 text-[13px] font-semibold"
          >
            {/* 1. Home */}
            <button
              type="button"
              onClick={() => {
                setActiveNavTab('Home');
                onSelectExamFilter(undefined);
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              className={`inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 transition ${
                activeNavTab === 'Home'
                  ? 'bg-[#2998F2] text-white shadow-sm font-bold'
                  : 'text-blue-100 hover:bg-white/10 hover:text-white'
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
                className={`inline-flex items-center gap-1 rounded-full px-3 py-1.5 transition ${
                  activeDropdown === 'solutions' || activeNavTab === 'Solutions'
                    ? 'bg-white/15 text-white font-bold'
                    : 'text-blue-100 hover:bg-white/10 hover:text-white'
                }`}
                aria-expanded={activeDropdown === 'solutions'}
              >
                <span>Solutions</span>
                <ChevronDown className="h-3.5 w-3.5 opacity-80" />
              </button>
              {activeDropdown === 'solutions' && (
                <div className="absolute left-0 mt-2 w-64 rounded-xl border border-slate-200 bg-white py-2 text-slate-800 shadow-xl z-50">
                  {[
                    { label: 'NGO Digital Solution', desc: 'Membership, Projects, CSR & Donations' },
                    { label: 'School Digital Solution', desc: 'Admissions, Fees, LMS & Attendance' },
                    { label: 'Coaching / Institute Solution', desc: 'Batches, Online Tests & Portals' },
                    { label: 'College / University Solution', desc: 'Campus ERP, Exams & Results' },
                    { label: 'CSR & Project Solution', desc: 'Impact Tracking, Donations & Reports' },
                  ].map((item) => (
                    <button
                      key={item.label}
                      type="button"
                      onClick={() => {
                        setActiveNavTab('Solutions');
                        scrollToSection('eltnoy-solutions');
                        setActiveDropdown(null);
                      }}
                      className="flex w-full flex-col px-4 py-2 text-left hover:bg-blue-50"
                    >
                      <span className="text-xs font-bold text-[#0B224B]">{item.label}</span>
                      <span className="text-[11px] text-slate-500">{item.desc}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* 3. ERP Modules */}
            <button
              type="button"
              onClick={() => {
                setActiveNavTab('ERP Modules');
                scrollToSection('eltnoy-modules');
              }}
              className={`rounded-full px-3 py-1.5 transition ${
                activeNavTab === 'ERP Modules' ? 'bg-white/15 text-white font-bold' : 'text-blue-100 hover:bg-white/10 hover:text-white'
              }`}
            >
              ERP Modules
            </button>

            {/* 4. LMS (e-Learning) */}
            <button
              type="button"
              onClick={() => {
                setActiveNavTab('LMS');
                scrollToSection('eltnoy-modules');
              }}
              className={`rounded-full px-3 py-1.5 transition ${
                activeNavTab === 'LMS' ? 'bg-white/15 text-white font-bold' : 'text-blue-100 hover:bg-white/10 hover:text-white'
              }`}
            >
              LMS (e-Learning)
            </button>

            {/* 5. Exam & Assessment */}
            <button
              type="button"
              onClick={() => {
                setActiveNavTab('Exam & Assessment');
                scrollToSection('eltnoy-solutions');
              }}
              className={`rounded-full px-3 py-1.5 transition ${
                activeNavTab === 'Exam & Assessment' ? 'bg-white/15 text-white font-bold' : 'text-blue-100 hover:bg-white/10 hover:text-white'
              }`}
            >
              Exam &amp; Assessment
            </button>

            {/* 6. Utility Rollover Dropdown (JPG↔PDF, Word↔PDF, Merge, Image Compressor) */}
            <div
              className="relative"
              onMouseEnter={() => setActiveDropdown('utility')}
              onMouseLeave={() => setActiveDropdown((prev) => (prev === 'utility' ? null : prev))}
            >
              <button
                type="button"
                onClick={() => {
                  setActiveNavTab('Utility');
                  if (onOpenUtility) onOpenUtility();
                  else toggleDropdown('utility');
                }}
                className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 transition ${
                  activeDropdown === 'utility' || activeNavTab === 'Utility'
                    ? 'bg-white/15 text-white font-bold'
                    : 'text-blue-100 hover:bg-white/10 hover:text-white'
                }`}
                aria-expanded={activeDropdown === 'utility'}
                aria-haspopup="menu"
              >
                <Wrench className="h-3.5 w-3.5 text-amber-300" />
                <span>Utility</span>
                <ChevronDown className="h-3.5 w-3.5 opacity-80" />
              </button>
              {activeDropdown === 'utility' && (
                <div className="absolute left-1/2 top-full z-50 w-[440px] -translate-x-1/2 pt-2">
                  <div
                    role="menu"
                    className="overflow-hidden rounded-2xl border border-slate-200 bg-white text-slate-800 shadow-2xl"
                  >
                    <div className="flex items-center justify-between border-b border-slate-100 bg-gradient-to-r from-indigo-50 via-blue-50 to-sky-50 px-4 py-2.5">
                      <div className="flex items-center gap-2">
                        <span className="grid h-7 w-7 place-items-center rounded-lg bg-[#13429A] text-white">
                          <Wrench className="h-3.5 w-3.5" />
                        </span>
                        <div>
                          <div className="text-xs font-extrabold text-[#0B224B]">Document &amp; Image Utility</div>
                          <div className="text-[10px] font-medium text-slate-500">All-in-one PDF, Word &amp; Image Converters</div>
                        </div>
                      </div>
                      <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-extrabold text-amber-900">
                        ₹199 / 6m · ₹300 / 1yr
                      </span>
                    </div>
                    <div className="grid grid-cols-2 gap-1 p-2">
                      {DOC_UTILITY_TOOL_META.map((tool) => (
                        <button
                          key={tool.kind}
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setActiveNavTab('Utility');
                            setActiveDropdown(null);
                            if (onOpenUtility) onOpenUtility(tool.kind);
                            else onOpenInstituteDashboard();
                          }}
                          className="flex flex-col rounded-xl px-3 py-2 text-left transition hover:bg-blue-50"
                        >
                          <span className="text-xs font-bold text-[#0B224B]">{tool.label}</span>
                          <span className="mt-0.5 line-clamp-1 text-[10px] text-slate-500">{tool.description}</span>
                        </button>
                      ))}
                    </div>
                    <div className="flex items-center justify-between border-t border-slate-100 bg-slate-50 px-4 py-2.5">
                      <div className="text-[11px] font-semibold text-slate-600">
                        One-time activation · Unlimited runs
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setActiveNavTab('Utility');
                          setActiveDropdown(null);
                          if (onOpenUtility) onOpenUtility();
                          else onOpenInstituteDashboard();
                        }}
                        className="inline-flex items-center gap-1 rounded-lg bg-gradient-to-r from-[#13429A] to-[#2563EB] px-3 py-1.5 text-[11px] font-extrabold text-white shadow-xs transition hover:brightness-110"
                      >
                        <Sparkles className="h-3 w-3" />
                        <span>Activate Now</span>
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* 7. Pricing / Partner */}
            <button
              type="button"
              onClick={() => {
                setActiveNavTab('Pricing');
                if (onOpenPricing) onOpenPricing();
                else onOpenInstituteDashboard();
              }}
              className={`rounded-full px-3 py-1.5 transition ${
                activeNavTab === 'Pricing' ? 'bg-white/15 text-white font-bold' : 'text-blue-100 hover:bg-white/10 hover:text-white'
              }`}
            >
              Pricing
            </button>

            {/* 7. Careers (Eltnoy Employees Only) */}
            <button
              type="button"
              onClick={() => {
                setActiveNavTab('Careers');
                scrollToSection('eltnoy-careers');
              }}
              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 transition ${
                activeNavTab === 'Careers' ? 'bg-white/15 text-white font-bold' : 'text-blue-100 hover:bg-white/10 hover:text-white'
              }`}
            >
              <Briefcase className="h-3.5 w-3.5 text-amber-300" />
              <span>Careers (Eltnoy Team)</span>
            </button>

            {/* 8. Contact Us + Live Meet & Live E-Class Buttons right beside it */}
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setActiveNavTab('Contact Us');
                  scrollToSection('footer-contact');
                }}
                className={`rounded-full px-3 py-1.5 transition ${
                  activeNavTab === 'Contact Us' ? 'bg-white/15 text-white font-bold' : 'text-blue-100 hover:bg-white/10 hover:text-white'
                }`}
              >
                {t('Contact Us')}
              </button>
              <button
                type="button"
                onClick={() => {
                  setActiveNavTab('Live Meet');
                  if (onOpenLiveMeet) onOpenLiveMeet();
                  else scrollToSection('eltnoy-solutions');
                }}
                className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-xl bg-gradient-to-r from-[#DC2626] to-[#EA580C] px-3.5 py-1.5 text-xs font-extrabold text-white shadow-sm transition hover:brightness-110"
              >
                <span className="h-2 w-2 rounded-full bg-white animate-pulse" />
                <Video className="h-3.5 w-3.5" />
                <span>Live Meet</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setActiveNavTab('Live E-Class');
                  if (onOpenLiveEClass) onOpenLiveEClass();
                  else scrollToSection('eltnoy-solutions');
                }}
                className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-xl bg-gradient-to-r from-[#059669] to-[#0D9488] px-3.5 py-1.5 text-xs font-extrabold text-white shadow-sm transition hover:brightness-110"
              >
                <GraduationCap className="h-3.5 w-3.5" />
                <span>Live E-Class</span>
              </button>
            </div>
          </nav>
        </div>
      </div>

      {/* Mobile Quick Navigation */}
      <nav aria-label={t('Mobile quick navigation')} className="border-t border-slate-100 px-3 py-2 lg:hidden">
        <div className="flex flex-wrap items-center gap-2">
          {mobileLinks.map((item) => (
            <button
              key={item.label}
              type="button"
              onClick={item.onClick}
              aria-current={item.activeTab === activeNavTab ? 'page' : undefined}
              className={
                item.label === 'Live Meet'
                  ? 'inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-[#DC2626] to-[#EA580C] px-3.5 py-1.5 text-xs font-extrabold text-white shadow-xs'
                  : item.label === 'Live E-Class'
                    ? 'inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-[#059669] to-[#0D9488] px-3.5 py-1.5 text-xs font-extrabold text-white shadow-xs'
                    : `rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors ${
                        item.activeTab === activeNavTab
                          ? 'border-blue-300 bg-blue-50 text-[#0B224B]'
                          : 'border-slate-200 bg-white text-slate-700 hover:border-blue-200 hover:bg-blue-50'
                      }`
              }
            >
              {item.label === 'Live Meet' && <span className="h-1.5 w-1.5 rounded-full bg-white animate-pulse" />}
              {item.label === 'Live Meet' && <Video className="h-3.5 w-3.5" />}
              {item.label === 'Live E-Class' && <GraduationCap className="h-3.5 w-3.5" />}
              <span>{item.label}</span>
            </button>
          ))}
        </div>
      </nav>
    </header>
  );
};
