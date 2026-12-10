/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useRef, useEffect } from 'react';
import {
  Headphones,
  Globe,
  Eye,
  ChevronDown,
  Check,
  RefreshCw,
  Phone,
  Mail,
  HelpCircle,
  Rocket,
} from 'lucide-react';
import {
  Language,
  LANGUAGE_OPTIONS,
  getNextLanguage,
} from '../utils/languageLogic';
import { useLanguage } from '../utils/languageContext';

interface TopUtilityBarProps {
  fontSizeLevel: number;
  onFontSizeChange: (level: number) => void;
  highContrast: boolean;
  onToggleHighContrast: () => void;
  onOpenGrievance: () => void;
}

export const TopUtilityBar: React.FC<TopUtilityBarProps> = ({
  fontSizeLevel,
  onFontSizeChange,
  highContrast,
  onToggleHighContrast,
  onOpenGrievance,
}) => {
  const { language: selectedLanguage, setLanguage, t: translate } = useLanguage();
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleOutsideClick = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsDropdownOpen(false);
      }
    };
    if (isDropdownOpen) {
      document.addEventListener('mousedown', handleOutsideClick);
    }
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
    };
  }, [isDropdownOpen]);

  const handleSelectLanguage = (lang: Language) => {
    setLanguage(lang);
    setIsDropdownOpen(false);
  };

  const handleCycleLanguage = (e: React.MouseEvent) => {
    e.stopPropagation();
    setLanguage(getNextLanguage(selectedLanguage));
  };

  return (
    <aside
      aria-label="ELTNOY Technology Utility Bar"
      className={`border-b text-xs transition-colors py-2 px-4 md:px-8 relative z-50 ${
        highContrast
          ? 'bg-black text-amber-300 border-amber-500'
          : 'bg-gradient-to-r from-[#071B3D] via-[#0B224B] to-[#0E2D63] text-slate-100 border-[#173A7A]'
      }`}
    >
      <div className="max-w-[1440px] mx-auto flex flex-wrap items-center justify-between gap-y-1.5 gap-x-4">
        {/* Left: ELTNOY Technology Branding + Tagline */}
        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-100">
          <span className="inline-flex items-center gap-1.5 font-bold text-white">
            <Rocket className="h-3.5 w-3.5 text-sky-400 shrink-0" />
            <span>Powered by ELTNOY Technology</span>
          </span>
          <span className="hidden md:inline text-white/30">|</span>
          <span className="hidden md:inline text-slate-200 font-medium">
            End-to-End Digital Solutions for NGO, Schools, Coaching &amp; Institutions
          </span>
        </div>

        {/* Right: IVR Mobile No (08062180615) FIRST + Official Email + Live Support + Language */}
        <div className="flex items-center flex-wrap gap-x-3.5 gap-y-1 text-xs text-slate-100 ml-auto">
          <a
            href="tel:08062180615"
            className="inline-flex items-center gap-1.5 font-extrabold text-amber-300 hover:text-amber-200 transition-colors"
            title="ELTNOY Technology IVR Helpline"
          >
            <Phone className="w-3.5 h-3.5 shrink-0" />
            <span className="tabular-nums tracking-wide">08062180615</span>
          </a>

          <span className="hidden sm:inline text-white/25">|</span>

          <a
            href="mailto:eltnoyofficial@gmail.com"
            className="inline-flex items-center gap-1.5 font-semibold text-slate-100 hover:text-sky-300 transition-colors"
          >
            <Mail className="w-3.5 h-3.5 text-sky-300 shrink-0" />
            <span>eltnoyofficial@gmail.com</span>
          </a>

          <span className="hidden lg:inline text-white/25">|</span>

          <button
            type="button"
            onClick={onOpenGrievance}
            className="hidden lg:inline-flex items-center gap-1.5 font-medium text-slate-200 hover:text-white transition-colors cursor-pointer"
            title="Live Support & Help Center"
          >
            <Headphones className="w-3.5 h-3.5 text-emerald-300" />
            <span>Live Support</span>
          </button>

          <a
            href="#footer-contact"
            className="hidden xl:inline-flex items-center gap-1 font-medium text-slate-200 hover:text-white transition-colors"
          >
            <HelpCircle className="w-3.5 h-3.5 text-sky-300" />
            <span>Help Center</span>
          </a>

          {/* Language Selector Dropdown */}
          <div className="relative" ref={dropdownRef}>
            <div className="inline-flex items-center rounded-md bg-white/10 border border-white/20 hover:border-white/40 transition-colors">
              <button
                type="button"
                onClick={() => setIsDropdownOpen((prev) => !prev)}
                className="flex items-center gap-1.5 px-2 py-0.5 text-[11px] text-white cursor-pointer"
                aria-expanded={isDropdownOpen}
                aria-haspopup="true"
                aria-label={`Select language. Current: ${selectedLanguage}`}
              >
                <Globe className="w-3 h-3 text-sky-300 shrink-0" />
                <span className="font-semibold">{selectedLanguage}</span>
                <ChevronDown
                  className={`w-3 h-3 text-slate-300 transition-transform duration-200 ${
                    isDropdownOpen ? 'rotate-180' : ''
                  }`}
                />
              </button>
              <button
                type="button"
                onClick={handleCycleLanguage}
                title="Cycle to the next language"
                className="px-1.5 py-0.5 border-l border-white/15 hover:bg-white/10 text-sky-300 cursor-pointer transition-colors"
                aria-label="Cycle to next language"
              >
                <RefreshCw className="w-2.5 h-2.5" />
              </button>
            </div>

            {isDropdownOpen && (
              <div
                role="menu"
                aria-orientation="vertical"
                className="absolute right-0 mt-1.5 w-52 bg-[#0B224B] border border-sky-900/80 rounded-lg shadow-xl py-1 text-xs z-50"
              >
                <div className="px-3 py-1 text-[10px] uppercase font-bold tracking-wider text-slate-400 border-b border-sky-900/60 mb-1 flex items-center justify-between">
                  <span>{translate('Portal Language')}</span>
                  <span className="text-sky-300 font-mono">{LANGUAGE_OPTIONS.length} Options</span>
                </div>
                {LANGUAGE_OPTIONS.map((option) => {
                  const isSelected = selectedLanguage === option.id;
                  return (
                    <button
                      key={option.id}
                      type="button"
                      role="menuitem"
                      onClick={() => handleSelectLanguage(option.id)}
                      className={`w-full text-left px-3 py-1.5 flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                        isSelected
                          ? 'bg-sky-600/30 text-white font-semibold'
                          : 'text-slate-200 hover:bg-white/10 hover:text-white'
                      }`}
                    >
                      <div className="flex items-center gap-2">
                        <span className="w-5 text-[10px] font-mono text-sky-300 font-bold">
                          {option.shortCode}
                        </span>
                        <span>{option.nativeName}</span>
                      </div>
                      {isSelected && <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0" />}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Accessibility toggle */}
          <div className="hidden xl:flex items-center gap-1 pl-1.5 border-l border-white/20">
            <button
              type="button"
              onClick={() => onFontSizeChange(fontSizeLevel === 0 ? 1 : 0)}
              className="text-[10px] px-1.5 py-0.5 rounded bg-white/10 hover:bg-white/20 text-slate-200 font-bold cursor-pointer"
              title="Toggle Font Size"
            >
              A{fontSizeLevel > 0 ? '+' : ''}
            </button>
            <button
              type="button"
              onClick={onToggleHighContrast}
              className="p-1 rounded bg-white/10 hover:bg-white/20 text-slate-200 cursor-pointer"
              title="Toggle Contrast"
            >
              <Eye className="w-3 h-3" />
            </button>
          </div>
        </div>
      </div>
    </aside>
  );
};
