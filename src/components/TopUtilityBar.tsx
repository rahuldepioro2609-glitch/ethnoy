/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useRef, useEffect } from 'react';
import {
  Headphones,
  Globe,
  ChevronDown,
  Check,
  Phone,
  Mail,
  Star,
  Bot,
  User,
  Building2,
  LayoutDashboard,
  LogOut,
} from 'lucide-react';
import { Language, LANGUAGE_OPTIONS } from '../utils/languageLogic';
import { useLanguage } from '../utils/languageContext';

interface TopUtilityBarProps {
  fontSizeLevel: number;
  onFontSizeChange: (level: number) => void;
  highContrast: boolean;
  onToggleHighContrast: () => void;
  onOpenGrievance: () => void;
  onOpenLogin?: () => void;
  onNavigate?: (path: string) => void;
  account?: { name: string; role: 'candidate' | 'center' | 'official' } | null;
  authLoading?: boolean;
  onSignOut?: () => void;
  instituteReturn?: { name: string; role?: 'center' | 'candidate'; href: string; signOutHref: string } | null;
}

export const TopUtilityBar: React.FC<TopUtilityBarProps> = ({
  highContrast,
  onOpenGrievance,
  onOpenLogin,
  onNavigate,
  account,
  authLoading,
  onSignOut,
  instituteReturn,
}) => {
  const { language: selectedLanguage, setLanguage, t: translate } = useLanguage();
  const [openMenu, setOpenMenu] = useState<'lang' | 'login' | null>(null);
  const barRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleOutsideClick = (event: MouseEvent) => {
      if (barRef.current && !barRef.current.contains(event.target as Node)) {
        setOpenMenu(null);
      }
    };
    if (openMenu) {
      document.addEventListener('mousedown', handleOutsideClick);
    }
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, [openMenu]);

  const handleSelectLanguage = (lang: Language) => {
    setLanguage(lang);
    setOpenMenu(null);
  };

  const handleOpenAiAssistant = () => {
    window.dispatchEvent(new CustomEvent('eltnoy:open-ai-chat'));
  };

  return (
    <aside
      ref={barRef}
      aria-label="ELTNOY Technology Utility Bar"
      className={`relative z-50 border-b text-xs transition-colors py-1.5 px-4 md:px-8 ${
        highContrast
          ? 'bg-black text-amber-300 border-amber-500'
          : 'bg-gradient-to-r from-[#231059] via-[#31167D] to-[#3E1B9B] text-white border-white/10'
      }`}
    >
      <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-x-4 gap-y-1.5">
        {/* Left: Phone | Email | 24x7 Support */}
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11.5px] text-purple-100">
          <a
            href="tel:08062180615"
            className="inline-flex items-center gap-1.5 font-semibold text-white hover:text-amber-300 transition-colors"
            title="ELTNOY Technology IVR Helpline"
          >
            <Phone className="h-3.5 w-3.5 text-purple-200 shrink-0" />
            <span className="tabular-nums tracking-wide">08062180615</span>
          </a>

          <a
            href="mailto:support@eltnoy.com"
            className="hidden sm:inline-flex items-center gap-1.5 font-medium text-purple-100 hover:text-white transition-colors"
          >
            <Mail className="h-3.5 w-3.5 text-purple-200 shrink-0" />
            <span>support@eltnoy.com</span>
          </a>

          <span className="hidden md:inline text-white/25">|</span>

          <button
            type="button"
            onClick={onOpenGrievance}
            className="hidden md:inline-flex items-center gap-1.5 font-medium text-purple-100 hover:text-white transition-colors cursor-pointer"
          >
            <Headphones className="h-3.5 w-3.5 text-purple-200 shrink-0" />
            <span>24×7 Support</span>
          </button>
        </div>

        {/* Center: Gold-Bordered India's Trusted Digital Platform Badge */}
        <div className="hidden xl:flex items-center justify-center">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-400/50 bg-[#1B0B47]/70 px-4 py-0.5 text-[11.5px] font-bold tracking-wide text-amber-300 shadow-xs">
            <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400 shrink-0" />
            <span>India&apos;s Trusted Digital Platform</span>
          </span>
        </div>

        {/* Right: Language | AI Assistant | Client Login */}
        <div className="ml-auto flex items-center gap-2.5 sm:gap-3 text-[11.5px] xl:ml-0">
          {/* Language Dropdown */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setOpenMenu((prev) => (prev === 'lang' ? null : 'lang'))}
              className="inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 font-medium text-purple-100 hover:bg-white/10 hover:text-white transition-colors cursor-pointer"
              aria-expanded={openMenu === 'lang'}
              aria-haspopup="true"
            >
              <Globe className="h-3.5 w-3.5 text-purple-200 shrink-0" />
              <span>{selectedLanguage}</span>
              <ChevronDown className={`h-3 w-3 opacity-80 transition-transform ${openMenu === 'lang' ? 'rotate-180' : ''}`} />
            </button>

            {openMenu === 'lang' && (
              <div
                role="menu"
                className="absolute right-0 mt-2 w-48 rounded-xl border border-purple-700/60 bg-[#231059] py-1.5 text-xs text-white shadow-2xl z-50"
              >
                <div className="mb-1 border-b border-white/10 px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-purple-300">
                  {translate('Portal Language')}
                </div>
                {LANGUAGE_OPTIONS.map((option) => {
                  const isSelected = selectedLanguage === option.id;
                  return (
                    <button
                      key={option.id}
                      type="button"
                      role="menuitem"
                      onClick={() => handleSelectLanguage(option.id)}
                      className={`flex w-full items-center justify-between px-3 py-1.5 text-left transition-colors cursor-pointer ${
                        isSelected ? 'bg-purple-600/50 font-bold text-white' : 'text-purple-100 hover:bg-white/10'
                      }`}
                    >
                      <span>{option.nativeName}</span>
                      {isSelected && <Check className="h-3.5 w-3.5 text-amber-300 shrink-0" />}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <span className="hidden sm:inline text-white/25">|</span>

          {/* AI Assistant Button */}
          <button
            type="button"
            onClick={handleOpenAiAssistant}
            className="hidden sm:inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 font-semibold text-white hover:bg-white/10 transition-colors cursor-pointer"
            title="Open ELTNOY AI Assistant"
          >
            <Bot className="h-3.5 w-3.5 text-amber-300 shrink-0" />
            <span>AI Assistant</span>
            <ChevronDown className="h-3 w-3 opacity-75" />
          </button>

          {/* Client Login Pill / Active Account Dropdown */}
          <div className="relative">
            {authLoading ? (
              <span className="inline-block h-6 w-24 animate-pulse rounded-full bg-white/15" />
            ) : account ? (
              <button
                type="button"
                onClick={() => setOpenMenu((prev) => (prev === 'login' ? null : 'login'))}
                className="inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-[#7C3AED] to-[#9333EA] px-3 py-1 text-[11.5px] font-bold text-white shadow-sm hover:brightness-110 transition cursor-pointer"
              >
                {account.role === 'center' ? <Building2 className="h-3.5 w-3.5" /> : <User className="h-3.5 w-3.5" />}
                <span className="max-w-[110px] truncate">{account.name}</span>
                <ChevronDown className="h-3 w-3 opacity-85" />
              </button>
            ) : instituteReturn ? (
              <button
                type="button"
                onClick={() => setOpenMenu((prev) => (prev === 'login' ? null : 'login'))}
                className="inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-[#7C3AED] to-[#9333EA] px-3 py-1 text-[11.5px] font-bold text-white shadow-sm hover:brightness-110 transition cursor-pointer"
              >
                <Building2 className="h-3.5 w-3.5" />
                <span className="max-w-[110px] truncate">{instituteReturn.name}</span>
                <ChevronDown className="h-3 w-3 opacity-85" />
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setOpenMenu((prev) => (prev === 'login' ? null : 'login'))}
                className="inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-[#7C3AED] to-[#9333EA] px-3.5 py-1 text-[11.5px] font-bold text-white shadow-sm ring-1 ring-white/20 hover:brightness-110 transition cursor-pointer"
                aria-expanded={openMenu === 'login'}
                aria-haspopup="true"
              >
                <User className="h-3.5 w-3.5" />
                <span>Client Login</span>
                <ChevronDown className={`h-3 w-3 opacity-85 transition-transform ${openMenu === 'login' ? 'rotate-180' : ''}`} />
              </button>
            )}

            {openMenu === 'login' && (
              <div
                role="menu"
                className="absolute right-0 mt-2 w-56 rounded-xl border border-purple-200 bg-white py-1.5 text-xs text-slate-800 shadow-2xl z-50"
              >
                {account ? (
                  <>
                    <div className="border-b border-slate-100 px-3.5 py-2">
                      <p className="truncate font-extrabold text-[#1B0F4E]">{account.name}</p>
                      <p className="text-[10px] font-semibold uppercase tracking-wide text-purple-600">
                        {account.role === 'center' ? 'Institute Account' : account.role === 'candidate' ? 'Student Account' : 'Admin Account'}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setOpenMenu(null);
                        onOpenLogin?.();
                      }}
                      className="flex w-full items-center gap-2 px-3.5 py-2 text-left font-bold text-[#1B0F4E] hover:bg-purple-50 cursor-pointer"
                    >
                      <LayoutDashboard className="h-3.5 w-3.5 text-purple-600" />
                      <span>Open Dashboard</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setOpenMenu(null);
                        onSignOut?.();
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
                        Active {instituteReturn.role === 'candidate' ? 'Student' : 'Institute'} Session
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
                        setOpenMenu(null);
                        if (onNavigate) onNavigate('/login/center');
                        else onOpenLogin?.();
                      }}
                      className="flex w-full items-center gap-2.5 px-3.5 py-2 text-left hover:bg-purple-50 cursor-pointer"
                    >
                      <Building2 className="h-4 w-4 text-purple-600 shrink-0" />
                      <div>
                        <p className="font-bold text-[#1B0F4E]">Institute / NGO Login</p>
                        <p className="text-[10px] text-slate-500">ERP, LMS &amp; Portal Admin</p>
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setOpenMenu(null);
                        if (onNavigate) onNavigate('/login/candidate');
                        else onOpenLogin?.();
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
                        setOpenMenu(null);
                        onOpenLogin?.();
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
        </div>
      </div>
    </aside>
  );
};
