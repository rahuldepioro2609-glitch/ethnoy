import React, { useEffect, useRef, useState } from 'react';
import {
  ChevronDown,
  Globe,
  LogOut,
  Mail,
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

  const cleanShortLabel = /ngo/i.test(orgShortLabel) ? 'NGO' : orgShortLabel;
  const erpTitle = `${cleanShortLabel.toUpperCase()} ERP`;
  const erpSubtitle =
    cleanShortLabel.toUpperCase() === 'NGO'
      ? 'All-in-One Digital Platform for NGOs'
      : `All-in-One Digital Platform for ${cleanShortLabel}s`;
  const dashboardSubtitle = `(${cleanShortLabel} Dashboard)`;
  const initials = (userName || instituteName || 'U')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? '')
    .join('');

  return (
    <div className="w-full shadow-md">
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
          <div className="flex w-full items-center gap-2.5 px-3 py-1.5 sm:gap-4 sm:px-5">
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
              <div className="max-w-[240px] leading-tight">
                <p className="truncate text-[11px] font-black text-white">
                  <span style={{ color: '#facc15' }}>ORG: </span>
                  {instituteName}
                </p>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 2. MAIN FULL-BLEED BRANDED TRICOLOUR WAVE HEADER (Exact Reference Layout) */}
      <header className="relative w-full overflow-visible bg-white border-b border-slate-200/90">
        {/* Desktop Full-Bleed Unified Wave Artwork Background */}
        <svg
          viewBox="0 0 1600 94"
          preserveAspectRatio="none"
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 hidden h-full w-full lg:block"
        >
          <defs>
            <linearGradient id="hdr-purple-left" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#6b11b8" />
              <stop offset="48%" stopColor="#260c7a" />
              <stop offset="100%" stopColor="#0d063d" />
            </linearGradient>
            <linearGradient id="hdr-saffron" x1="0%" y1="100%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#ff9933" />
              <stop offset="100%" stopColor="#f97316" />
            </linearGradient>
            <linearGradient id="hdr-green" x1="0%" y1="100%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#16a34a" />
              <stop offset="100%" stopColor="#138808" />
            </linearGradient>
            <linearGradient id="hdr-blue-right" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#0b46a3" />
              <stop offset="52%" stopColor="#0e52ba" />
              <stop offset="100%" stopColor="#062969" />
            </linearGradient>
            <linearGradient id="hdr-blue-sheen" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#38bdf8" stopOpacity="0.28" />
              <stop offset="100%" stopColor="#1d4ed8" stopOpacity="0" />
            </linearGradient>
          </defs>

          {/* Clean white canvas */}
          <rect width="1600" height="94" fill="#ffffff" />

          {/* Left Royal-Purple Curved Brand Block */}
          <path
            d="M 0 0 L 296 0 C 298 54, 290 88, 256 94 L 0 94 Z"
            fill="url(#hdr-purple-left)"
          />

          {/* Sweeping Saffron Ribbon */}
          <path
            d="M 595 94 C 745 88, 840 24, 985 0 L 1045 0 C 905 28, 808 88, 655 94 Z"
            fill="url(#hdr-saffron)"
          />

          {/* Sweeping White Middle Ribbon */}
          <path
            d="M 655 94 C 808 88, 905 28, 1045 0 L 1098 0 C 960 32, 862 89, 718 94 Z"
            fill="#ffffff"
          />

          {/* Sweeping India Green Ribbon */}
          <path
            d="M 718 94 C 862 89, 960 32, 1098 0 L 1148 0 C 1012 38, 916 91, 775 94 Z"
            fill="url(#hdr-green)"
          />

          {/* Right Deep Royal-Blue Wave + Bottom-Right Curved White Cutout for User Profile */}
          <path
            d="M 775 94 C 920 91, 1018 18, 1148 0 L 1600 0 L 1600 47 L 1392 47 C 1352 47, 1336 58, 1314 76 C 1296 90, 1276 94, 1244 94 Z"
            fill="url(#hdr-blue-right)"
          />

          {/* Subtle glossy cyan highlight along top curve of blue wave */}
          <path
            d="M 775 94 C 920 91, 1018 18, 1148 0 L 1190 0 C 1060 22, 956 91, 815 94 Z"
            fill="url(#hdr-blue-sheen)"
          />
        </svg>

        {/* Foreground Interactive Header Row */}
        <div className="relative z-10 flex min-h-[76px] w-full items-stretch justify-between lg:h-[90px]">
          {/* LEFT: ELTNOY Logo (BEFORE text) + ELTNOY® Technology (NO Pvt Ltd) */}
          <div className="flex shrink-0 items-center gap-2.5 rounded-br-[26px] bg-[linear-gradient(135deg,#5e0fa8_0%,#1d0a6b_65%,#0d063d_100%)] px-3 py-2 text-white lg:w-[276px] lg:rounded-none lg:bg-none lg:px-5">
            <button
              ref={mobileMenuButtonRef}
              type="button"
              aria-label={isMobileMenuOpen ? 'Close workspace menu' : 'Open workspace menu'}
              aria-controls="institute-section-menu"
              aria-expanded={isMobileMenuOpen}
              onClick={onToggleMobileMenu}
              className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-white/15 text-white hover:bg-white/25 lg:hidden"
            >
              {isMobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>

            <img
              src="/assets/eltnoy-logo.png"
              alt="ELTNOY Logo"
              className="h-10 w-10 shrink-0 object-contain drop-shadow-[0_2px_6px_rgba(0,0,0,0.35)] sm:h-12 sm:w-12"
            />
            <div className="leading-none">
              <p className="text-xl font-black tracking-tight text-white sm:text-[26px]">
                ELTNOY<span className="align-top text-[11px] font-bold text-[#38bdf8]">®</span>
              </p>
              <p className="mt-0.5 text-[11px] font-bold tracking-wider text-white/95 sm:text-[13px]">
                Technology
              </p>
            </div>
          </div>

          {/* CENTER-LEFT: NGO ERP (NO LMS!) + Crisp Non-Stretched People Silhouette, Ashoka Chakra & Leafy Sprig */}
          <div className="relative flex min-w-0 flex-1 items-center justify-between px-3 py-2 lg:pl-7 lg:pr-2">
            <div className="relative z-10 min-w-0 shrink-0">
              <h1
                className="truncate text-lg font-black tracking-tight sm:text-2xl lg:text-[27px] lg:leading-tight"
                style={{ color: '#0c194a' }}
              >
                {erpTitle}
              </h1>
              <p className="truncate text-[11px] font-bold text-slate-700 sm:text-[12.5px]">
                {erpSubtitle}
              </p>
            </div>

            {/* Crisp Non-Stretched Center Artwork: Blue Celebrating Silhouettes + 24-Spoke Ashoka Chakra + Leafy Sprig */}
            <svg
              viewBox="0 0 360 92"
              className="pointer-events-none mr-3 hidden h-[84px] w-[260px] shrink-0 self-end xl:block xl:w-[300px] 2xl:w-[350px]"
              aria-hidden="true"
            >
              {/* 5 Celebrating People / Children Silhouettes (matching reference) */}
              <g fill="#0e4aa3">
                {/* Person 1 (left child) */}
                <circle cx="24" cy="48" r="5" />
                <path d="M16 55 h16 l-2 37 h-5 v-16 h-2 v16 h-5 z" />
                {/* Person 2 (small child) */}
                <circle cx="48" cy="58" r="4.2" />
                <path d="M41 64 h14 l-2 28 h-4 v-12 h-2 v12 h-4 z" />
                {/* Person 3 (raised arms left) */}
                <circle cx="76" cy="40" r="5.5" />
                <path d="M62 24 l7 18 h14 l7-18 l4 2 l-7 22 l-2 44 h-5 v-18 h-4 v18 h-5 l-2-44 l-7-22 z" />
                {/* Person 4 (center taller raised arms) */}
                <circle cx="110" cy="36" r="6.2" />
                <path d="M93 18 l9 20 h16 l9-20 l4 2 l-9 24 l-2 48 h-6 v-20 h-4 v20 h-6 l-2-48 l-9-24 z" />
                {/* Person 5 (raised arms right) */}
                <circle cx="144" cy="41" r="5.5" />
                <path d="M130 25 l7 18 h14 l7-18 l4 2 l-7 22 l-2 43 h-5 v-18 h-4 v18 h-5 l-2-43 l-7-22 z" />
                {/* Person 6 (right child) */}
                <circle cx="170" cy="50" r="4.8" />
                <path d="M162 57 h16 l-2 35 h-5 v-15 h-2 v15 h-5 z" />
              </g>

              {/* 24-Spoke Navy Ashoka Chakra */}
              <g transform="translate(248, 45)">
                <circle r="24" fill="#ffffff" stroke="#1e3a8a" strokeWidth="2.4" />
                <circle r="20.2" fill="none" stroke="#1e3a8a" strokeWidth="1" />
                <circle r="3.4" fill="#1e3a8a" />
                {Array.from({ length: 12 }).map((_, i) => (
                  <line
                    key={i}
                    x1="0"
                    y1="-20.2"
                    x2="0"
                    y2="20.2"
                    stroke="#1e3a8a"
                    strokeWidth="1"
                    transform={`rotate(${i * 15})`}
                  />
                ))}
              </g>

              {/* Fresh Green Leafy Sprig beside Chakra */}
              <g fill="#22a83a" transform="translate(282, 16)">
                <path d="M2 54 Q20 30 46 6" fill="none" stroke="#15803d" strokeWidth="2.4" strokeLinecap="round" />
                <ellipse cx="14" cy="34" rx="8.5" ry="4" transform="rotate(-48 14 34)" />
                <ellipse cx="26" cy="20" rx="8.5" ry="4" transform="rotate(-48 26 20)" />
                <ellipse cx="38" cy="10" rx="8" ry="3.6" transform="rotate(-36 38 10)" />
                <ellipse cx="22" cy="40" rx="8.5" ry="4" transform="rotate(14 22 40)" />
                <ellipse cx="34" cy="27" rx="8.5" ry="4" transform="rotate(14 34 27)" />
                <ellipse cx="44" cy="16" rx="7.5" ry="3.5" transform="rotate(10 44 16)" />
              </g>
            </svg>
          </div>

          {/* CENTER-RIGHT (Inside Deep Blue Wave): Centered Org Name + (NGO Dashboard) */}
          <div className="hidden shrink-0 flex-col items-center justify-center px-3 text-center text-white lg:flex lg:w-[250px] xl:w-[290px]">
            <p className="line-clamp-2 text-[13px] font-extrabold leading-tight text-white drop-shadow-xs xl:text-[14.5px]">
              {instituteName}
            </p>
            <p className="mt-0.5 text-[11.5px] font-bold text-white/90">
              {dashboardSubtitle}
            </p>
          </div>

          {/* FAR-RIGHT DUAL-TIER CORNER: Top Blue Action Icons + Bottom White Curved User Profile */}
          <div className="relative flex shrink-0 flex-col justify-between lg:w-[255px]">
            {/* Top-Right Tier (Inside Deep Blue Wave): Public Website, Bell, Wallet/Mail, Menu */}
            <div
              className="flex h-[46px] items-center justify-end gap-2 px-3 sm:px-4"
              style={{
                background: 'linear-gradient(90deg, transparent 0%, transparent 100%)',
              }}
            >
              <button
                type="button"
                onClick={onOpenPublicWebsite}
                title={publicWebsiteLabel ? `Open ${publicWebsiteLabel}` : 'Open Organisation Public Website'}
                aria-label="Open Organisation Public Website"
                className="grid h-8 w-8 place-items-center rounded-full bg-white text-[#0b3d91] shadow-sm transition hover:scale-105 hover:bg-[#f0f9ff]"
              >
                <Globe className="h-4 w-4" />
              </button>

              <div className="grid h-8 w-8 place-items-center rounded-full bg-white text-[#0b3d91] shadow-sm">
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
                title="Wallet & Messages"
                aria-label="Wallet & Payments"
                className="grid h-8 w-8 place-items-center rounded-full bg-white text-[#0b3d91] shadow-sm transition hover:scale-105 hover:bg-[#f0f9ff]"
              >
                <Mail className="h-4 w-4" />
              </button>

              <button
                type="button"
                onClick={() => setProfileMenuOpen((open) => !open)}
                title="Quick Account Menu"
                aria-label="Quick Account Menu"
                className="hidden h-8 w-8 place-items-center rounded-lg text-white transition hover:bg-white/15 lg:grid"
              >
                <Menu className="h-5 w-5" />
              </button>
            </div>

            {/* Bottom-Right Tier (White Curved Cutout): User Avatar + Name + Director + Dropdown */}
            <div ref={profileMenuRef} className="relative flex h-[44px] items-center justify-end px-3 pb-1 sm:px-4">
              <button
                type="button"
                onClick={() => setProfileMenuOpen((open) => !open)}
                className="flex cursor-pointer items-center gap-2 rounded-full bg-white/95 py-0.5 pl-1 pr-1.5 text-left transition hover:bg-slate-50"
              >
                <span
                  className="grid h-8 w-8 shrink-0 place-items-center rounded-full border-2 border-[#bae6fd] text-xs font-black text-white shadow-xs"
                  style={{ background: 'linear-gradient(135deg, #0ea5e9, #1d4ed8)' }}
                >
                  {initials}
                </span>
                <span className="hidden max-w-[130px] leading-tight sm:block">
                  <span className="block truncate text-xs font-extrabold text-[#0c194a]">
                    {userName}
                  </span>
                  <span className="block truncate text-[10px] font-semibold text-slate-500">
                    Director
                  </span>
                </span>
                <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full border border-slate-200 bg-slate-50 text-slate-600">
                  <ChevronDown className="h-3.5 w-3.5" />
                </span>
              </button>

              {profileMenuOpen && (
                <div className="absolute right-3 top-full z-50 mt-1.5 w-56 overflow-hidden rounded-2xl border border-slate-200 bg-white py-1.5 text-slate-800 shadow-xl">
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
      </header>
    </div>
  );
};

export default InstituteDashboardHeader;
