import React from 'react';
import { Play } from 'lucide-react';

/**
 * Original lightweight SVG illustration for the first-visit local recording panel.
 * Laptop + microphone + purple glow + emerald play badge.
 */
export const FirstVisitStudioIllustration: React.FC<{ className?: string }> = ({ className = '' }) => (
  <svg
    viewBox="0 0 320 200"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    aria-hidden="true"
    className={className}
  >
    {/* Soft ambient orbits */}
    <ellipse cx="176" cy="112" rx="124" ry="52" stroke="#C4B5FD" strokeWidth="1.5" strokeDasharray="3 3" opacity="0.65" />
    <circle cx="56" cy="108" r="4.5" fill="#A78BFA" opacity="0.6" />
    <circle cx="294" cy="84" r="5" fill="#8B5CF6" opacity="0.65" />
    <path d="M98 42 L91 28 M108 38 L108 22 M118 42 L124 30" stroke="#6D28D9" strokeWidth="3" strokeLinecap="round" opacity="0.75" />

    {/* Ground shadow */}
    <ellipse cx="170" cy="166" rx="108" ry="12" fill="#DDD6FE" opacity="0.7" />

    {/* Laptop body */}
    <rect x="116" y="42" width="150" height="98" rx="12" fill="#4C1D95" />
    <rect x="122" y="48" width="138" height="86" rx="8" fill="url(#mcq-rec-screen)" />
    {/* Screen corner crop brackets */}
    <path d="M138 72 V64 H146 M244 72 V64 H236 M138 110 V118 H146 M244 110 V118 H236" stroke="#FFFFFF" strokeWidth="2" strokeLinecap="round" opacity="0.65" />
    {/* REC dot */}
    <circle cx="230" cy="60" r="4" fill="#EF4444" />
    <text x="237" y="63" fill="#FFFFFF" fontSize="8" fontWeight="800" fontFamily="system-ui, sans-serif">REC</text>
    {/* Emerald play circle */}
    <circle cx="191" cy="91" r="22" fill="#10B981" />
    <path d="M185 81 L202 91 L185 101 Z" fill="#FFFFFF" />
    {/* Laptop base */}
    <path d="M88 140 H282 L272 152 H98 Z" fill="#8B5CF6" opacity="0.55" />
    <rect x="86" y="140" width="198" height="6" rx="3" fill="#6D28D9" opacity="0.45" />
    <rect x="166" y="140" width="38" height="3" rx="1.5" fill="#EDE9FE" />

    {/* Studio Microphone */}
    <rect x="78" y="68" width="32" height="50" rx="16" fill="url(#mcq-rec-mic)" stroke="#4C1D95" strokeWidth="2" />
    <path d="M84 82 H104 M84 90 H104 M84 98 H104" stroke="#4C1D95" strokeWidth="1.8" strokeLinecap="round" opacity="0.55" />
    <path d="M70 100 C70 116 118 116 118 100" stroke="#6D28D9" strokeWidth="3.5" strokeLinecap="round" fill="none" />
    <rect x="92" y="116" width="4" height="22" fill="#6D28D9" />
    <rect x="76" y="138" width="36" height="6" rx="3" fill="#5B21B6" />

    <defs>
      <linearGradient id="mcq-rec-screen" x1="122" y1="48" x2="260" y2="134" gradientUnits="userSpaceOnUse">
        <stop stopColor="#6D28D9" />
        <stop offset="1" stopColor="#312E81" />
      </linearGradient>
      <linearGradient id="mcq-rec-mic" x1="78" y1="68" x2="110" y2="118" gradientUnits="userSpaceOnUse">
        <stop stopColor="#F5F3FF" />
        <stop offset="1" stopColor="#C4B5FD" />
      </linearGradient>
    </defs>
  </svg>
);

/**
 * Clean cloud + lock illustration matching the "Cloud storage is off" panel.
 */
export const CloudLockedIllustration: React.FC<{ className?: string }> = ({ className = '' }) => (
  <svg
    viewBox="0 0 140 96"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    aria-hidden="true"
    className={className}
  >
    <path
      d="M36 72 H104 C115.046 72 124 63.046 124 52 C124 41.8 116.4 33.4 106.5 32.15 C103.1 19.4 91.5 10 77.7 10 C61.2 10 47.8 23.4 47.8 39.9 C47.8 40.3 47.81 40.7 47.83 41.1 C45.9 40.5 43.9 40.2 41.8 40.2 C30.86 40.2 22 49.06 22 60 C22 66.6 28.4 72 36 72 Z"
      fill="#F5F3FF"
      stroke="#A78BFA"
      strokeWidth="2.5"
      strokeLinejoin="round"
    />
    {/* Padlock shackle */}
    <path
      d="M61 52 V45 C61 39.477 65.477 35 71 35 C76.523 35 81 39.477 81 45 V52"
      stroke="#6D28D9"
      strokeWidth="3"
      strokeLinecap="round"
    />
    {/* Padlock body */}
    <rect x="55" y="51" width="32" height="24" rx="5" fill="#DDD6FE" stroke="#6D28D9" strokeWidth="2.5" />
    <circle cx="71" cy="61.5" r="2.6" fill="#5B21B6" />
    <path d="M71 64 V68" stroke="#5B21B6" strokeWidth="2.4" strokeLinecap="round" />
    {/* Sparkle accents */}
    <path d="M114 14 L111 22 M122 22 L116 26" stroke="#8B5CF6" strokeWidth="2.2" strokeLinecap="round" opacity="0.7" />
  </svg>
);

const SUBJECT_GRADIENTS: readonly { match: RegExp; gradient: string; accent: string }[] = [
  { match: /polity|constitution|civics|law/i, gradient: 'from-[#3B1D7A] via-[#5B21B6] to-[#1E1B4B]', accent: 'bg-purple-300' },
  { match: /math|number|algebra|quant|geometry/i, gradient: 'from-[#064E3B] via-[#047857] to-[#0F766E]', accent: 'bg-emerald-300' },
  { match: /bio|science|chem|phys|cell/i, gradient: 'from-[#0C4A6E] via-[#0369A1] to-[#1E3A8A]', accent: 'bg-cyan-300' },
  { match: /history|modern|revolt|ancient/i, gradient: 'from-[#7C2D12] via-[#B45309] to-[#451A03]', accent: 'bg-amber-300' },
  { match: /geo|river|world|map|india/i, gradient: 'from-[#14532D] via-[#0D9488] to-[#064E3B]', accent: 'bg-teal-300' },
  { match: /eng|grammar|vocab|hindi|lang/i, gradient: 'from-[#312E81] via-[#4F46E5] to-[#1E1B4B]', accent: 'bg-indigo-300' },
];

export const RecordingThumbPlaceholder: React.FC<{
  title: string;
  subject: string;
  durationLabel?: string;
  thumbnailUrl?: string | null;
}> = ({ title, subject, durationLabel, thumbnailUrl }) => {
  const palette = SUBJECT_GRADIENTS.find((p) => p.match.test(`${subject} ${title}`)) ?? {
    gradient: 'from-[#111B3C] via-[#312E81] to-[#5B21B6]',
    accent: 'bg-violet-300',
  };

  return (
    <div className={`relative aspect-video w-full overflow-hidden rounded-t-[13px] bg-gradient-to-br ${palette.gradient}`}>
      {thumbnailUrl ? (
        <img
          src={thumbnailUrl}
          alt={title}
          loading="lazy"
          className="h-full w-full object-cover transition duration-300 group-hover:scale-[1.03]"
        />
      ) : (
        <div className="flex h-full w-full flex-col justify-between p-4 text-white">
          <div className="max-w-[78%]">
            <p className="line-clamp-2 text-lg font-extrabold leading-tight tracking-tight drop-shadow-sm sm:text-xl">
              {subject && subject !== 'General' ? subject : title}
            </p>
            <div className={`mt-2 h-1 w-10 rounded-full ${palette.accent} opacity-90`} />
          </div>
          <div className="pointer-events-none absolute -right-6 -bottom-6 h-28 w-28 rounded-full bg-white/10 blur-md" />
          <div className="pointer-events-none absolute right-5 top-5 flex h-10 w-10 items-center justify-center rounded-full bg-white/15 backdrop-blur-xs">
            <Play className="h-4.5 w-4.5 translate-x-[1px] fill-white text-white" />
          </div>
        </div>
      )}

      {durationLabel && (
        <span className="absolute bottom-2.5 right-2.5 inline-flex items-center gap-1 rounded-md bg-slate-950/80 px-2 py-0.5 text-[11px] font-bold text-white backdrop-blur-xs">
          <Play className="h-2.5 w-2.5 fill-white" />
          {durationLabel}
        </span>
      )}
    </div>
  );
};
