import React, { useEffect, useRef, useState } from 'react';
import {
  ChevronDown,
  Globe,
  LogOut,
  Megaphone,
  Menu,
  UserRound,
  Wallet,
  X,
} from 'lucide-react';
import { apiRequest } from '../../api';
import { NotificationBell } from '../NotificationBell';

interface GlobalMarqueeState {
  message: string;
  badgeLabel: string;
  isActive: boolean;
}

interface InstituteDashboardHeaderProps {
  instituteName: string;
  orgShortLabel: string;
  userName: string;
  userId: string;
  logoUrl?: string | null;
  publicWebsiteLabel?: string;
  isMobileMenuOpen: boolean;
  mobileMenuButtonRef: React.RefObject<HTMLButtonElement | null>;
  onToggleMobileMenu: () => void;
  onOpenPublicWebsite: () => void;
  onOpenProfile: () => void;
  onOpenWallet: () => void;
  onOpenSection: (section: string) => void;
  onLogout: () => void;
}

const DEFAULT_MARQUEE: GlobalMarqueeState = {
  message: '★ Happy New Year 2027 to All Our Partners! ★',
  badgeLabel: 'News & Updates',
  isActive: true,
};

const SunburstIcon: React.FC = () => (
  <svg viewBox="0 0 28 28" className="h-5 w-5 shrink-0" aria-hidden="true">
    <g stroke="#f59e0b" strokeWidth="1.5" strokeLinecap="round">
      <line x1="14" y1="2" x2="14" y2="7" />
      <line x1="14" y1="21" x2="14" y2="26" />
      <line x1="2" y1="14" x2="7" y2="14" />
      <line x1="21" y1="14" x2="26" y2="14" />
      <line x1="5.5" y1="5.5" x2="9" y2="9" />
      <line x1="19" y1="19" x2="22.5" y2="22.5" />
      <line x1="22.5" y1="5.5" x2="19" y2="9" />
      <line x1="9" y1="19" x2="5.5" y2="22.5" />
    </g>
    <circle cx="14" cy="14" r="3" fill="#eab308" />
  </svg>
);

function renderStyledMarqueeText(text: string): React.ReactNode {
  // Highlight stars in red and 4-digit years (e.g. 2027) in crimson matching the festive banner
  const parts = text.split(/(★|\b20\d{2}\b)/g);
  return parts.map((part, idx) => {
    if (part === '★') {
      return (
        <span key={idx} style={{ color: '#dc2626' }} className="mx-1 not-italic">
          ★
        </span>
      );
    }
    if (/^20\d{2}$/.test(part)) {
      return (
        <span key={idx} style={{ color: '#dc2626' }} className="font-black">
          {part}
        </span>
      );
    }
    return <span key={idx}>{part}</span>;
  });
}

export const InstituteDashboardHeader: React.FC<InstituteDashboardHeaderProps> = ({
  instituteName,
  orgShortLabel,
  userName,
  userId,
  logoUrl,
  publicWebsiteLabel,
  isMobileMenuOpen,
  mobileMenuButtonRef,
  onToggleMobileMenu,
  onOpenPublicWebsite,
  onOpenProfile,
  onOpenWallet,
  onOpenSection,
  onLogout,
}) => {
  const [marquee, setMarquee] = useState<GlobalMarqueeState>(DEFAULT_MARQUEE);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const profileMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let active = true;
    apiRequest<{ marquee?: GlobalMarqueeState }>('/api/center/global-marquee')
      .then((res) => {
        if (active && res?.marquee) {
          setMarquee({
            message: res.marquee.message || DEFAULT_MARQUEE.message,
            badgeLabel: res.marquee.badgeLabel || DEFAULT_MARQUEE.badgeLabel,
            isActive: res.marquee.isActive !== false,
          });
        }
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!profileMenuOpen) return undefined;
    const onPointerDown = (e: PointerEvent) => {
      if (profileMenuRef.current && !profileMenuRef.current.contains(e.target as Node)) {
        setProfileMenuOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setProfileMenuOpen(false);
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [profileMenuOpen]);

  const erpTitle = `${orgShortLabel.toUpperCase()} ERP`;
  const erpSubtitle =
    orgShortLabel.toUpperCase() === 'NGO'
      ? 'All-in-One Digital Platform for NGOs'
      : `All-in-One Digital Platform for ${orgShortLabel}s`;
  const dashboardSubtitle = `(${orgShortLabel} Dashboard)`;
  const initials = (userName || instituteName || 'U')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? '')
    .join('');

  return (
    <div className="sticky top-0 z-40 w-full shadow-md">
      {/* 1. TOP GOLDEN ANNOUNCEMENT MARQUEE STRIP (Super Admin controlled for all organisations) */}
      {marquee.isActive && (
        <div
          className="w-full text-white"
          style={{
            background: 'linear-gradient(90deg, #15083f 0%, #2b1070 50%, #15083f 100%)',
            borderTop: '2.5px solid #facc15',
            borderBottom: '2.5px solid #facc15',
          }}
        >
          <div className="mx-auto flex max-w-[1680px] items-center gap-2.5 px-3 py-1.5 sm:gap-4 sm:px-5">
            {/* Left: News & Updates (no ELTNOY logo/text here per user requirement) */}
            <div
              className="flex shrink-0 items-center gap-1.5 pr-2.5 sm:pr-4"
              style={{ borderRight: '1.5px solid rgba(250, 204, 21, 0.55)' }}
            >
              <span
                className="grid h-6 w-6 place-items-center rounded-full"
                style={{ backgroundColor: 'rgba(250, 204, 21, 0.18)', color: '#facc15' }}
              >
                <Megaphone className="h-3.5 w-3.5" />
              </span>
              <span className="whitespace-nowrap text-[11px] font-black tracking-wide text-white sm:text-xs">
                {marquee.badgeLabel || 'News & Updates'}
              </span>
            </div>

            {/* Center: White Glowing Golden-Bordered Scrolling Marquee Pill */}
            <div
              className="relative flex min-w-0 flex-1 items-center gap-1.5 overflow-hidden rounded-full bg-white px-2.5 py-0.5 sm:px-3.5"
              style={{
                border: '2px solid #facc15',
                boxShadow: '0 0 12px rgba(250, 204, 21, 0.55)',
              }}
            >
              <SunburstIcon />
              <div className="min-w-0 flex-1 overflow-hidden">
                <div
                  className="global-marquee-track text-xs font-black italic tracking-wide sm:text-sm"
                  style={{ color: '#0b1f8c' }}
                >
                  <span className="px-6">{renderStyledMarqueeText(marquee.message)}</span>
                  <span className="px-6" aria-hidden="true">
                    {renderStyledMarqueeText(marquee.message)}
                  </span>
                </div>
              </div>
              <SunburstIcon />
            </div>

            {/* Right: Active Organisation Emblem + ORG: Name */}
            <div
              className="hidden shrink-0 items-center gap-2 pl-3 md:flex"
              style={{ borderLeft: '1.5px solid rgba(250, 204, 21, 0.55)' }}
            >
              {logoUrl ? (
                <img
                  src={logoUrl}
                  alt={instituteName}
                  className="h-7 w-7 shrink-0 rounded-full bg-white object-contain p-0.5"
                />
              ) : (
                <span
                  className="grid h-7 w-7 shrink-0 place-items-center rounded-full text-[11px] font-black text-white"
                  style={{ background: 'linear-gradient(135deg, #16a34a, #0ea5e9)' }}
                >
                  {instituteName.slice(0, 2).toUpperCase()}
                </span>
              )}
              <div className="max-w-[230px] leading-tight">
                <p className="truncate text-[11px] font-black text-white">
                  <span style={{ color: '#facc15' }}>ORG: </span>
                  {instituteName}
                </p>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 2. MAIN BRANDED TRICOLOUR WAVE HEADER BAR */}
      <header className="relative w-full overflow-visible bg-white border-b border-slate-200">
        <div className="relative mx-auto flex max-w-[1680px] items-stretch justify-between">
          {/* Left Curved Dark-Purple ELTNOY Brand Block (Logo BEFORE ELTNOY® Technology — NO Pvt Ltd) */}
          <div
            className="relative z-10 flex shrink-0 items-center gap-2.5 px-3 py-2.5 text-white sm:px-5"
            style={{
              background: 'linear-gradient(135deg, #2d0a7a 0%, #17084a 100%)',
              borderBottomRightRadius: '28px',
            }}
          >
            <button
              ref={mobileMenuButtonRef}
              type="button"
              aria-label={isMobileMenuOpen ? 'Close workspace menu' : 'Open workspace menu'}
              aria-controls="institute-section-menu"
              aria-expanded={isMobileMenuOpen}
              onClick={onToggleMobileMenu}
              className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-white/10 text-white hover:bg-white/20 lg:hidden"
            >
              {isMobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>

            <img
              src="/assets/eltnoy-logo.png"
              alt="ELTNOY Logo"
              className="h-9 w-9 shrink-0 rounded-xl bg-white/10 object-contain p-0.5 sm:h-11 sm:w-11"
            />
            <div className="leading-none">
              <p className="text-lg font-black tracking-tight text-white sm:text-2xl">
                ELTNOY<span className="align-top text-[10px] font-bold text-[#38bdf8]">®</span>
              </p>
              <p className="mt-0.5 text-[11px] font-bold tracking-wider text-white/90 sm:text-xs">
                Technology
              </p>
            </div>
          </div>

          {/* Center-Left: NGO ERP (NO LMS!) + Tricolour Ashoka Chakra & People Silhouette Graphic */}
          <div className="relative flex min-w-0 flex-1 items-center justify-between overflow-hidden px-3 py-2 sm:px-5">
            <div className="relative z-10 min-w-0">
              <h1
                className="truncate text-lg font-black tracking-tight sm:text-2xl"
                style={{ color: '#0c1d52' }}
              >
                {erpTitle}
              </h1>
              <p className="truncate text-[11px] font-semibold text-slate-600 sm:text-xs">
                {erpSubtitle}
              </p>
            </div>

            {/* Decorative Tricolour Wave + Ashoka Chakra + People Silhouette (visible on xl screens) */}
            <svg
              viewBox="0 0 420 76"
              className="pointer-events-none hidden h-[64px] w-[340px] shrink-0 xl:block 2xl:w-[400px]"
              aria-hidden="true"
            >
              {/* People silhouette */}
              <g fill="#10489e" opacity="0.92">
                <circle cx="32" cy="36" r="5" />
                <path d="M24 44 h16 l-2 22 h-4 v-11 h-4 v11 h-4 z" />
                <circle cx="64" cy="28" r="5.5" />
                <path d="M51 22 l6 14 h14 l6-14 l4 2 l-7 18 l-2 24 h-5 v-13 h-6 v13 h-5 l-2-24 l-7-18 z" />
                <circle cx="96" cy="26" r="6" />
                <path d="M82 18 l7 16 h14 l7-16 l4 2 l-8 20 l-2 26 h-5 v-14 h-6 v14 h-5 l-2-26 l-8-20 z" />
                <circle cx="128" cy="32" r="5" />
                <path d="M119 40 h18 l-3 26 h-4 v-13 h-4 v13 h-4 z" />
              </g>
              {/* Saffron wave */}
              <path
                d="M115 74 C195 62, 235 16, 330 2 L355 2 C258 24, 218 66, 138 74 Z"
                fill="#f97316"
              />
              {/* Green wave */}
              <path
                d="M150 74 C235 66, 285 38, 390 10 L420 10 L420 26 C315 50, 260 72, 175 74 Z"
                fill="#15803d"
              />
              {/* Ashoka Chakra */}
              <g transform="translate(274, 38)">
                <circle r="19" fill="#ffffff" stroke="#1e3a8a" strokeWidth="2.2" />
                <circle r="15.5" fill="none" stroke="#1e3a8a" strokeWidth="0.9" />
                <circle r="3" fill="#1e3a8a" />
                {Array.from({ length: 12 }).map((_, i) => (
                  <line
                    key={i}
                    x1="0"
                    y1="-15.5"
                    x2="0"
                    y2="15.5"
                    stroke="#1e3a8a"
                    strokeWidth="0.9"
                    transform={`rotate(${i * 15})`}
                  />
                ))}
              </g>
              {/* Green leafy sprig */}
              <g fill="#16a34a" transform="translate(310, 12)">
                <path d="M0 44 Q18 24 38 4" fill="none" stroke="#15803d" strokeWidth="2.2" />
                <ellipse cx="14" cy="26" rx="7" ry="3.5" transform="rotate(-35 14 26)" />
                <ellipse cx="26" cy="14" rx="7" ry="3.5" transform="rotate(-35 26 14)" />
                <ellipse cx="22" cy="30" rx="7" ry="3.5" transform="rotate(20 22 30)" />
                <ellipse cx="33" cy="18" rx="6.5" ry="3.2" transform="rotate(20 33 18)" />
              </g>
            </svg>
          </div>

          {/* Right Curved Deep Royal-Blue Wave with Org Name, Actions & User Profile */}
          <div className="relative z-10 flex shrink-0 items-center">
            <div
              className="flex h-full items-center gap-2.5 px-3 py-2 text-white sm:gap-3.5 sm:px-5"
              style={{
                background: 'linear-gradient(135deg, #0b3d91 0%, #1250b5 60%, #0a347d 100%)',
                borderBottomLeftRadius: '32px',
              }}
            >
              {/* Org Name + (NGO Dashboard) */}
              <div className="hidden max-w-[230px] text-right leading-tight md:block">
                <p className="truncate text-xs font-extrabold text-white sm:text-sm">
                  {instituteName}
                </p>
                <p className="truncate text-[11px] font-semibold text-white/85">
                  {dashboardSubtitle}
                </p>
              </div>

              {/* Action Buttons */}
              <div className="flex items-center gap-1.5 sm:gap-2">
                <button
                  type="button"
                  onClick={onOpenPublicWebsite}
                  title={publicWebsiteLabel ? `Open ${publicWebsiteLabel}` : 'Open Organisation Public Website'}
                  className="inline-flex h-9 items-center gap-1.5 rounded-full bg-white/15 px-2.5 text-xs font-bold text-white transition hover:bg-white/25"
                >
                  <Globe className="h-4 w-4 shrink-0 text-[#fde047]" />
                  <span className="hidden xl:inline">Public Website</span>
                </button>

                <div className="rounded-full bg-white text-slate-800 shadow-xs">
                  <NotificationBell
                    onOpenSection={(section) =>
                      onOpenSection(
                        section === 'institute-subscription'
                          ? 'institute-subscription'
                          : section === 'institute-website-publish'
                            ? 'institute-website-publish'
                            : section === 'institute-website'
                              ? 'institute-website'
                              : 'institute-profile',
                      )
                    }
                  />
                </div>

                <button
                  type="button"
                  onClick={onOpenWallet}
                  title="Wallet & Donations"
                  className="grid h-9 w-9 place-items-center rounded-full bg-white text-[#0b3d91] shadow-xs transition hover:bg-slate-100"
                >
                  <Wallet className="h-4 w-4" />
                </button>

                {/* User Profile Pill + Dropdown */}
                <div ref={profileMenuRef} className="relative">
                  <button
                    type="button"
                    onClick={() => setProfileMenuOpen((open) => !open)}
                    className="flex items-center gap-2 rounded-full bg-white py-1 pl-1 pr-2.5 text-left text-slate-900 shadow-sm transition hover:bg-slate-50"
                  >
                    <span
                      className="grid h-7 w-7 shrink-0 place-items-center rounded-full text-xs font-black text-white"
                      style={{ background: 'linear-gradient(135deg, #0ea5e9, #1d4ed8)' }}
                    >
                      {initials}
                    </span>
                    <span className="hidden max-w-[120px] leading-tight sm:block">
                      <span className="block truncate text-xs font-extrabold text-slate-900">
                        {userName}
                      </span>
                      <span className="block truncate text-[10px] font-semibold text-slate-500">
                        Director
                      </span>
                    </span>
                    <ChevronDown className="h-3.5 w-3.5 text-slate-500" />
                  </button>

                  {profileMenuOpen && (
                    <div className="absolute right-0 top-full z-50 mt-2 w-56 overflow-hidden rounded-2xl border border-slate-200 bg-white py-1.5 text-slate-800 shadow-xl">
                      <div className="border-b border-slate-100 px-3.5 py-2.5">
                        <p className="truncate text-xs font-extrabold text-slate-900">{userName}</p>
                        <p className="truncate font-mono text-[10px] text-slate-500">{userId}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setProfileMenuOpen(false);
                          onOpenProfile();
                        }}
                        className="flex w-full items-center gap-2.5 px-3.5 py-2 text-left text-xs font-semibold text-slate-700 hover:bg-slate-50"
                      >
                        <UserRound className="h-4 w-4 text-[#0b3d91]" />
                        Organisation Profile
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setProfileMenuOpen(false);
                          onOpenPublicWebsite();
                        }}
                        className="flex w-full items-center gap-2.5 px-3.5 py-2 text-left text-xs font-semibold text-slate-700 hover:bg-slate-50"
                      >
                        <Globe className="h-4 w-4 text-[#16a34a]" />
                        Open Own Public Website
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setProfileMenuOpen(false);
                          onOpenWallet();
                        }}
                        className="flex w-full items-center gap-2.5 px-3.5 py-2 text-left text-xs font-semibold text-slate-700 hover:bg-slate-50"
                      >
                        <Wallet className="h-4 w-4 text-[#f97316]" />
                        Wallet &amp; Payments
                      </button>
                      <div className="my-1 border-t border-slate-100" />
                      <button
                        type="button"
                        onClick={() => {
                          setProfileMenuOpen(false);
                          onLogout();
                        }}
                        className="flex w-full items-center gap-2.5 px-3.5 py-2 text-left text-xs font-bold text-rose-700 hover:bg-rose-50"
                      >
                        <LogOut className="h-4 w-4" />
                        Sign out
                      </button>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      </header>
    </div>
  );
};

export default InstituteDashboardHeader;
