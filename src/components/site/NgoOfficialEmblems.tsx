import React from 'react';

const SPOKE_ANGLES = Array.from({ length: 24 }, (_, i) => i * 15);

/**
 * Reusable 24-spoke Ashoka Chakra vector centered at (cx, cy) with radius r.
 */
function AshokaChakra({
  cx,
  cy,
  r,
  stroke = '#0C2352',
}: {
  cx: number;
  cy: number;
  r: number;
  stroke?: string;
}) {
  return (
    <g>
      <circle cx={cx} cy={cy} r={r} fill="#FFFFFF" stroke={stroke} strokeWidth={Math.max(0.8, r * 0.12)} />
      <circle cx={cx} cy={cy} r={r * 0.22} fill={stroke} />
      {SPOKE_ANGLES.map((deg) => {
        const rad = (deg * Math.PI) / 180;
        const x2 = cx + Math.cos(rad) * (r * 0.92);
        const y2 = cy + Math.sin(rad) * (r * 0.92);
        return (
          <line
            key={deg}
            x1={cx}
            y1={cy}
            x2={x2}
            y2={y2}
            stroke={stroke}
            strokeWidth={Math.max(0.45, r * 0.055)}
          />
        );
      })}
    </g>
  );
}

/**
 * Official NITI Aayog Emblem (Ashoka Lion Capital + सत्यमेव जयते + NITI Aayog + Tricolor Chakra + Subtitle)
 */
export function NitiAayogLogo({ className = 'h-14 w-auto' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 220 220"
      className={className}
      role="img"
      aria-label="NITI Aayog - National Institution for Transforming India"
    >
      {/* State Emblem of India (Ashoka Lion Capital) */}
      <g fill="#0C2352">
        {/* Center Lion Head & Mane */}
        <ellipse cx="110" cy="24" rx="14" ry="15" />
        <path d="M96 22c-2 8 1 17 5 22h18c4-5 7-14 5-22-3-5-8-8-14-8s-11 3-14 8z" />
        {/* Center Lion Face Details */}
        <path d="M103 21c1.5-2 3-2 4.5-1M112.5 20c1.5-1 3-1 4.5 1" stroke="#FFFFFF" strokeWidth="1.2" fill="none" strokeLinecap="round" />
        <circle cx="106" cy="24" r="1.3" fill="#FFFFFF" />
        <circle cx="114" cy="24" r="1.3" fill="#FFFFFF" />
        <path d="M106 30c2 2 6 2 8 0" stroke="#FFFFFF" strokeWidth="1.2" fill="none" strokeLinecap="round" />

        {/* Left Lion */}
        <path d="M95 25c-8-4-16 1-18 9-1.5 6 1 13 4 17l3 21h12l2-24-3-23z" />
        <circle cx="84" cy="31" r="1.2" fill="#FFFFFF" />
        <path d="M80 35c2 1 5 1 7 0" stroke="#FFFFFF" strokeWidth="1" fill="none" />

        {/* Right Lion */}
        <path d="M125 25c8-4 16 1 18 9 1.5 6-1 13-4 17l-3 21h-12l-2-24 3-23z" />
        <circle cx="136" cy="31" r="1.2" fill="#FFFFFF" />
        <path d="M133 35c2 1 5 1 7 0" stroke="#FFFFFF" strokeWidth="1" fill="none" />

        {/* Center Chest & Forelegs */}
        <path d="M97 44h26l2 28H95l2-28z" />
        <path d="M101 48v22M110 46v24M119 48v22" stroke="#FFFFFF" strokeWidth="1.2" strokeLinecap="round" />

        {/* Abacus Base with Ashoka Wheel */}
        <rect x="78" y="72" width="64" height="5" rx="2" />
        <rect x="81" y="77" width="58" height="15" rx="2" fill="#FFFFFF" stroke="#0C2352" strokeWidth="2.2" />
        {/* Side Animal Silhouettes on Abacus */}
        <ellipse cx="91" cy="84.5" rx="5.5" ry="3.2" fill="#0C2352" />
        <ellipse cx="129" cy="84.5" rx="5.5" ry="3.2" fill="#0C2352" />
        {/* Bottom Lotus Pedestal */}
        <path d="M77 92h66l-5 7H82l-5-7z" />
        <path d="M84 99h52l-3 4H87l-3-4z" />
      </g>
      <AshokaChakra cx={110} cy={84.5} r={6.2} stroke="#0C2352" />

      {/* Satyameva Jayate */}
      <text
        x="110"
        y="119"
        textAnchor="middle"
        fontSize="14.5"
        fontWeight="800"
        fill="#0C2352"
        fontFamily="Noto Sans Devanagari, Mangal, sans-serif"
      >
        सत्यमेव जयते
      </text>

      {/* NITI Aayog Wordmark */}
      <text
        x="110"
        y="148"
        textAnchor="middle"
        fontSize="31"
        fontWeight="900"
        letterSpacing="-0.5"
        fill="#0C2352"
        fontFamily="system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif"
      >
        NITI Aayog
      </text>

      {/* Tricolor Line with Ashoka Chakra */}
      <rect x="14" y="162" width="82" height="4.2" rx="2" fill="#F47920" />
      <rect x="124" y="162" width="82" height="4.2" rx="2" fill="#138808" />
      <AshokaChakra cx={110} cy={164.1} r={9.5} stroke="#0C2352" />

      {/* Subtitle */}
      <text
        x="110"
        y="191"
        textAnchor="middle"
        fontSize="14.5"
        fontWeight="700"
        fill="#0C2352"
        fontFamily="system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif"
      >
        National Institution for
      </text>
      <text
        x="110"
        y="209"
        textAnchor="middle"
        fontSize="14.5"
        fontWeight="700"
        fill="#0C2352"
        fontFamily="system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif"
      >
        Transforming India
      </text>
    </svg>
  );
}

/**
 * Official Ministry of MSME Emblem (Gear + Tricolor Arrow + MSME + Subtitle + Motto)
 */
export function MsmeLogo({ className = 'h-14 w-auto' }: { className?: string }) {
  // 10 gear teeth arranged along the upper-right arc
  const gearCenter = { x: 168, y: 66 };
  const teethAngles = [-170, -145, -120, -95, -70, -45, -20, 5];

  return (
    <svg
      viewBox="0 0 260 220"
      className={className}
      role="img"
      aria-label="MSME - Ministry of Micro, Small & Medium Enterprises"
    >
      {/* Industrial Gear Arch (Top Right) */}
      <g>
        <path
          d="M 136 74 A 33 33 0 1 1 200 76 L 187 73 A 20 20 0 1 0 149 71 Z"
          fill="#0C2352"
        />
        {teethAngles.map((deg) => (
          <rect
            key={deg}
            x={gearCenter.x - 4.5}
            y={gearCenter.y - 40}
            width="9"
            height="10"
            rx="1.5"
            fill="#0C2352"
            transform={`rotate(${deg + 90} ${gearCenter.x} ${gearCenter.y})`}
          />
        ))}
      </g>

      {/* Tricolor Sweeping Growth Arrow */}
      {/* Saffron Upper Swoosh + Arrowhead */}
      <path
        d="M 32 76 C 72 72, 112 54, 144 29 L 138 23 L 160 17 L 154 39 L 148 33 C 115 62, 74 76, 32 76 Z"
        fill="#F47920"
      />
      {/* India Green Nested Lower Swoosh */}
      <path
        d="M 48 77 C 84 74, 116 64, 147 45 L 142 58 C 114 73, 82 78, 48 77 Z"
        fill="#138808"
      />

      {/* Bold Stylized MSME Wordmark */}
      <text
        x="130"
        y="129"
        textAnchor="middle"
        fontSize="54"
        fontWeight="900"
        letterSpacing="2"
        fill="#0C2352"
        fontFamily="'Arial Black', 'Trebuchet MS', system-ui, sans-serif"
      >
        MSME
      </text>

      {/* Top Divider */}
      <line x1="16" y1="138" x2="244" y2="138" stroke="#0C2352" strokeWidth="2.2" />

      {/* Ministry Subtitle */}
      <text
        x="130"
        y="159"
        textAnchor="middle"
        fontSize="16.5"
        fontWeight="800"
        fill="#0C2352"
        fontFamily="system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif"
      >
        Ministry of Micro, Small &amp;
      </text>
      <text
        x="130"
        y="178"
        textAnchor="middle"
        fontSize="16.5"
        fontWeight="800"
        fill="#0C2352"
        fontFamily="system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif"
      >
        Medium Enterprises
      </text>

      {/* Bottom Divider */}
      <line x1="16" y1="188" x2="244" y2="188" stroke="#0C2352" strokeWidth="2" />

      {/* Motto */}
      <text
        x="130"
        y="207"
        textAnchor="middle"
        fontSize="12.5"
        fontWeight="800"
        letterSpacing="1.2"
        fill="#0C2352"
        fontFamily="system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif"
      >
        OUR STRENGTH  •  OUR FUTURE
      </text>
    </svg>
  );
}

/**
 * Official NITI DARPAN Emblem (Tricolor Ashoka Chakra Eye + NITI DARPAN + Vision • Policy • Progress)
 */
export function NitiDarpanLogo({ className = 'h-14 w-auto' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 230 220"
      className={className}
      role="img"
      aria-label="NITI DARPAN - Vision Policy Progress"
    >
      {/* Top Saffron Eyebrow Wave */}
      <path
        d="M 54 55 C 86 20, 128 24, 166 42 C 186 52, 204 52, 218 44 C 202 60, 180 62, 156 50 C 122 33, 86 35, 54 55 Z"
        fill="#F47920"
      />

      {/* Navy Eye Almond Outline */}
      <path
        d="M 28 74 C 66 36, 134 34, 198 66 C 148 99, 76 104, 28 74 Z"
        fill="#FFFFFF"
        stroke="#0C2352"
        strokeWidth="6.5"
        strokeLinejoin="round"
      />

      {/* Bottom Green Wave Accent */}
      <path
        d="M 106 98 C 144 98, 178 82, 204 62 C 186 88, 152 108, 106 105 Z"
        fill="#138808"
      />

      {/* Center Ashoka Chakra Iris */}
      <AshokaChakra cx={114} cy={71} r={22} stroke="#0C2352" />

      {/* NITI Wordmark */}
      <text
        x="115"
        y="138"
        textAnchor="middle"
        fontSize="32"
        fontWeight="900"
        letterSpacing="1.5"
        fill="#0C2352"
        fontFamily="system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif"
      >
        NITI
      </text>

      {/* DARPAN Wordmark with Saffron Chevron A */}
      <g>
        <text
          x="36"
          y="178"
          textAnchor="middle"
          fontSize="39"
          fontWeight="900"
          fill="#0C2352"
          fontFamily="system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif"
        >
          D
        </text>
        {/* Stylized Saffron Chevron A */}
        <path
          d="M 55 178 L 71 146 L 80 146 L 96 178 L 85.5 178 L 75.5 157 L 65.5 178 Z"
          fill="#F47920"
        />
        <text
          x="156"
          y="178"
          textAnchor="middle"
          fontSize="39"
          fontWeight="900"
          letterSpacing="0.8"
          fill="#0C2352"
          fontFamily="system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif"
        >
          RPAN
        </text>
      </g>

      {/* Horizontal Divider */}
      <line x1="16" y1="188" x2="214" y2="188" stroke="#0C2352" strokeWidth="2" />

      {/* Motto */}
      <text
        x="115"
        y="207"
        textAnchor="middle"
        fontSize="14.5"
        fontWeight="700"
        fill="#0C2352"
        fontFamily="system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif"
      >
        Vision  •  Policy  •  Progress
      </text>
    </svg>
  );
}

/**
 * Professional Official Accreditation Strip & Certificate Lockups
 * Featuring NITI Aayog, Ministry of MSME, and NITI DARPAN emblems.
 */
export const NgoOfficialEmblems: React.FC<{
  variant: 'idcard' | 'certificate-left' | 'certificate-right';
}> = ({ variant }) => {
  if (variant === 'idcard') {
    return (
      <div className="mt-2 grid grid-cols-3 items-center divide-x divide-slate-200 rounded-xl border border-slate-200/90 bg-white px-1.5 py-1.5 shadow-2xs">
        <div className="flex items-center justify-center px-1">
          <NitiAayogLogo className="h-11 w-auto max-w-full" />
        </div>
        <div className="flex items-center justify-center px-1">
          <MsmeLogo className="h-11 w-auto max-w-full" />
        </div>
        <div className="flex items-center justify-center px-1">
          <NitiDarpanLogo className="h-11 w-auto max-w-full" />
        </div>
      </div>
    );
  }

  if (variant === 'certificate-left') {
    return (
      <div className="flex items-center justify-center rounded-xl border border-slate-200/80 bg-white px-2.5 py-1.5 shadow-2xs">
        <NitiAayogLogo className="h-16 w-auto" />
      </div>
    );
  }

  return (
    <div className="flex items-center divide-x divide-slate-200 rounded-xl border border-slate-200/80 bg-white px-2 py-1.5 shadow-2xs">
      <div className="pr-2">
        <MsmeLogo className="h-16 w-auto" />
      </div>
      <div className="pl-2">
        <NitiDarpanLogo className="h-16 w-auto" />
      </div>
    </div>
  );
};
