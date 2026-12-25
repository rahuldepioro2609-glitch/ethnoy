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
}) => {
  const { language: selectedLanguage, setLanguage, t: translate } = useLanguage();
  const [langOpen, setLangOpen] = useState(false);
  const barRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleOutsideClick = (event: MouseEvent) => {
      if (barRef.current && !barRef.current.contains(event.target as Node)) {
        setLangOpen(false);
      }
    };
    if (langOpen) {
      document.addEventListener('mousedown', handleOutsideClick);
    }
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, [langOpen]);

  const handleSelectLanguage = (lang: Language) => {
    setLanguage(lang);
    setLangOpen(false);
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

        {/* Right: Language | AI Assistant */}
        <div className="ml-auto flex items-center gap-2.5 sm:gap-3 text-[11.5px] xl:ml-0">
          {/* Language Dropdown */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setLangOpen((prev) => !prev)}
              className="inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 font-medium text-purple-100 hover:bg-white/10 hover:text-white transition-colors cursor-pointer"
              aria-expanded={langOpen}
              aria-haspopup="true"
            >
              <Globe className="h-3.5 w-3.5 text-purple-200 shrink-0" />
              <span>{selectedLanguage}</span>
              <ChevronDown className={`h-3 w-3 opacity-80 transition-transform ${langOpen ? 'rotate-180' : ''}`} />
            </button>

            {langOpen && (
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
            className="hidden sm:inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 font-semibold text-white hover:bg-white/10 transition-colors cursor-pointer"
            title="Open ELTNOY AI Assistant"
          >
            <Bot className="h-3.5 w-3.5 text-amber-300 shrink-0" />
            <span>AI Assistant</span>
          </button>
        </div>
      </div>
    </aside>
  );
};
