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
 * Official NITI Aayog Emblem (Detailed Line-Art Ashoka Lion Capital + सत्यमेव जयते + NITI Aayog + Tricolor Chakra + Subtitle)
 */
export function NitiAayogLogo({ className = 'h-14 w-auto' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 220 236"
      className={className}
      role="img"
      aria-label="NITI Aayog - National Organisation for Transforming India"
    >
      {/* State Emblem of India (Ashoka Lion Capital - Crisp Navy Line-Art Style) */}
      <g stroke="#0C2352" strokeLinecap="round" strokeLinejoin="round">
        {/* Left Lion Profile */}
        <path
          d="M 88 22 C 82 18, 76 20, 74 25 C 68 27, 64 31, 63 35 C 63 38, 66 39, 68 41 C 69 44, 72 45, 75 44 C 73 50, 73 58, 76 64 C 79 68, 81 71, 82 77 L 82 88 L 93 88 L 94 74 L 96 52 Z"
          fill="#FFFFFF"
          strokeWidth="2"
        />
        {/* Left Lion Face & Open Jaw */}
        <path d="M 67 34 L 74 33 M 69 38 C 72 39, 74 38, 75 36" fill="none" strokeWidth="1.4" />
        <circle cx="72" cy="31" r="1.2" fill="#0C2352" stroke="none" />
        {/* Left Lion Layered Mane Strokes */}
        <path
          d="M 79 27 C 81 30, 84 31, 87 30 M 77 33 C 80 36, 84 37, 87 36 M 76 40 C 80 43, 84 44, 88 42 M 76 47 C 80 50, 84 51, 88 49 M 77 54 C 81 57, 84 58, 88 56 M 79 61 C 82 64, 85 65, 89 63"
          fill="none"
          strokeWidth="1.35"
        />
        {/* Left Foreleg Detail */}
        <path d="M 86 73 L 86 87" fill="none" strokeWidth="1.4" />

        {/* Right Lion Profile (Mirrored) */}
        <path
          d="M 132 22 C 138 18, 144 20, 146 25 C 152 27, 156 31, 157 35 C 157 38, 154 39, 152 41 C 151 44, 148 45, 145 44 C 147 50, 147 58, 144 64 C 141 68, 139 71, 138 77 L 138 88 L 127 88 L 126 74 L 124 52 Z"
          fill="#FFFFFF"
          strokeWidth="2"
        />
        {/* Right Lion Face & Open Jaw */}
        <path d="M 153 34 L 146 33 M 151 38 C 148 39, 146 38, 145 36" fill="none" strokeWidth="1.4" />
        <circle cx="148" cy="31" r="1.2" fill="#0C2352" stroke="none" />
        {/* Right Lion Layered Mane Strokes */}
        <path
          d="M 141 27 C 139 30, 136 31, 133 30 M 143 33 C 140 36, 136 37, 133 36 M 144 40 C 140 43, 136 44, 132 42 M 144 47 C 140 50, 136 51, 132 49 M 143 54 C 139 57, 136 58, 132 56 M 141 61 C 138 64, 135 65, 131 63"
          fill="none"
          strokeWidth="1.35"
        />
        {/* Right Foreleg Detail */}
        <path d="M 134 73 L 134 87" fill="none" strokeWidth="1.4" />

        {/* Center Lion Body, Chest & Twin Forelegs */}
        <path
          d="M 94 38 C 91 49, 91 61, 95 70 L 96 88 L 106 88 L 106 72 L 114 72 L 114 88 L 124 88 L 125 70 C 129 61, 129 49, 126 38 Z"
          fill="#FFFFFF"
          strokeWidth="2"
        />
        {/* Center Lion Head & Crown */}
        <path
          d="M 96 18 C 96 13, 102 11, 110 11 C 118 11, 124 13, 124 18 C 126 21, 126 27, 124 31 C 122 36, 117 39, 110 39 C 103 39, 98 36, 96 31 C 94 27, 94 21, 96 18 Z"
          fill="#FFFFFF"
          strokeWidth="2.1"
        />
        {/* Center Lion Brow, Eyes, Nose & Mustache */}
        <path d="M 101 16 C 104 14, 107 15, 110 16 C 113 15, 116 14, 119 16" fill="none" strokeWidth="1.3" />
        <path d="M 102 22 C 104 20.5, 106 20.5, 107.5 22 M 112.5 22 C 114 20.5, 116 20.5, 118 22" fill="none" strokeWidth="1.35" />
        <circle cx="105" cy="24" r="1.25" fill="#0C2352" stroke="none" />
        <circle cx="115" cy="24" r="1.25" fill="#0C2352" stroke="none" />
        <path d="M 108 26 L 110 28 L 112 26" fill="none" strokeWidth="1.3" />
        <path d="M 101 29 C 104 31, 107 30, 110 28.5 C 113 30, 116 31, 119 29" fill="none" strokeWidth="1.35" />
        <path d="M 104 33 C 107 36, 113 36, 116 33" fill="none" strokeWidth="1.6" />

        {/* Center Lion Textured Chest Mane */}
        <path
          d="M 97 44 C 101 47, 105 47, 108 44 M 112 44 C 115 47, 119 47, 123 44 M 96 50 C 100 53, 105 53, 109 50 M 111 50 C 115 53, 120 53, 124 50 M 96 56 C 100 59, 105 59, 109 56 M 111 56 C 115 59, 120 59, 124 56 M 98 62 C 102 65, 106 65, 110 62 M 110 62 C 114 65, 118 65, 122 62 M 101 68 C 105 70, 115 70, 119 68"
          fill="none"
          strokeWidth="1.35"
        />
        {/* Vertical Center Leg Accents */}
        <path d="M 101 72 L 101 87 M 119 72 L 119 87" fill="none" strokeWidth="1.3" />

        {/* Paws on Abacus Rim */}
        <path d="M 79 88 C 79 85, 83 84, 88 85 M 95 88 C 96 85, 100 84, 106 86 M 114 86 C 120 84, 124 85, 125 88 M 132 85 C 137 84, 141 85, 141 88" fill="#FFFFFF" strokeWidth="1.7" />

        {/* Abacus Top Rim */}
        <rect x="75" y="88" width="70" height="4.5" rx="2.2" fill="#FFFFFF" strokeWidth="1.8" />

        {/* Abacus Drum Body */}
        <path
          d="M 76 92.5 C 71 96, 71 105, 76 109.5 L 144 109.5 C 149 105, 149 96, 144 92.5 Z"
          fill="#FFFFFF"
          strokeWidth="2"
        />
        {/* Left Abacus Horse Relief */}
        <path
          d="M 81 105 C 82 101, 86 98, 91 98 C 93 98, 95 100, 96 102 L 94 106 M 85 98 L 83 95 L 87 96 M 84 102 L 82 106 M 90 102 L 91 106"
          fill="none"
          strokeWidth="1.45"
        />
        {/* Right Abacus Bull Relief */}
        <path
          d="M 124 105 C 125 100, 129 97, 134 98 C 137 98.5, 139 101, 139 105 M 135 98 L 138 95 M 127 102 L 126 106 M 134 102 L 135 106"
          fill="none"
          strokeWidth="1.45"
        />
        {/* Abacus Bottom Fluted Pedestal */}
        <path d="M 79 109.5 L 141 109.5 L 138 114.5 L 82 114.5 Z" fill="#FFFFFF" strokeWidth="1.8" />
        <path d="M 88 110 L 88 114 M 96 110 L 96 114 M 104 110 L 104 114 M 116 110 L 116 114 M 124 110 L 124 114 M 132 110 L 132 114" fill="none" strokeWidth="1.1" />
      </g>

      {/* Prominent Central Abacus Ashoka Chakra */}
      <circle cx="110" cy="101" r="9.6" fill="#FFFFFF" stroke="#0C2352" strokeWidth="1.8" />
      <AshokaChakra cx={110} cy={101} r={7.6} stroke="#0C2352" />

      {/* Satyameva Jayate */}
      <text
        x="110"
        y="131"
        textAnchor="middle"
        fontSize="15"
        fontWeight="800"
        fill="#0C2352"
        fontFamily="Noto Sans Devanagari, Mangal, sans-serif"
      >
        सत्यमेव जयते
      </text>

      {/* NITI Aayog Wordmark */}
      <text
        x="110"
        y="163"
        textAnchor="middle"
        fontSize="34"
        fontWeight="900"
        letterSpacing="-0.5"
        fill="#0C2352"
        fontFamily="system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif"
      >
        NITI Aayog
      </text>

      {/* Tricolor Line with Ashoka Chakra */}
      <rect x="12" y="177" width="84" height="4.2" rx="1.5" fill="#F47920" />
      <rect x="124" y="177" width="84" height="4.2" rx="1.5" fill="#138808" />
      <AshokaChakra cx={110} cy={179.1} r={10.2} stroke="#0C2352" />

      {/* Subtitle */}
      <text
        x="110"
        y="207"
        textAnchor="middle"
        fontSize="14.5"
        fontWeight="600"
        fill="#0C2352"
        fontFamily="system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif"
      >
        National Organisation for
      </text>
      <text
        x="110"
        y="225"
        textAnchor="middle"
        fontSize="14.5"
        fontWeight="600"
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

function buildAshokaChakraSvg(cx: number, cy: number, r: number, stroke = '#0C2352'): string {
  const sw = Math.max(0.8, r * 0.12).toFixed(2);
  const spokeSw = Math.max(0.45, r * 0.055).toFixed(2);
  const spokes = SPOKE_ANGLES.map((deg) => {
    const rad = (deg * Math.PI) / 180;
    const x2 = (cx + Math.cos(rad) * (r * 0.92)).toFixed(2);
    const y2 = (cy + Math.sin(rad) * (r * 0.92)).toFixed(2);
    return `<line x1="${cx}" y1="${cy}" x2="${x2}" y2="${y2}" stroke="${stroke}" stroke-width="${spokeSw}"/>`;
  }).join('');
  return `<g><circle cx="${cx}" cy="${cy}" r="${r}" fill="#FFFFFF" stroke="${stroke}" stroke-width="${sw}"/><circle cx="${cx}" cy="${cy}" r="${(r * 0.22).toFixed(2)}" fill="${stroke}"/>${spokes}</g>`;
}

/** Pure SVG markup strings for crisp high-DPI Canvas / PDF rendering of all 3 official emblems. */
export function getNitiAayogSvgMarkup(): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="220" height="236" viewBox="0 0 220 236">
    <g stroke="#0C2352" stroke-linecap="round" stroke-linejoin="round">
      <path d="M 88 22 C 82 18, 76 20, 74 25 C 68 27, 64 31, 63 35 C 63 38, 66 39, 68 41 C 69 44, 72 45, 75 44 C 73 50, 73 58, 76 64 C 79 68, 81 71, 82 77 L 82 88 L 93 88 L 94 74 L 96 52 Z" fill="#FFFFFF" stroke-width="2"/>
      <path d="M 67 34 L 74 33 M 69 38 C 72 39, 74 38, 75 36" fill="none" stroke-width="1.4"/>
      <circle cx="72" cy="31" r="1.2" fill="#0C2352" stroke="none"/>
      <path d="M 79 27 C 81 30, 84 31, 87 30 M 77 33 C 80 36, 84 37, 87 36 M 76 40 C 80 43, 84 44, 88 42 M 76 47 C 80 50, 84 51, 88 49 M 77 54 C 81 57, 84 58, 88 56 M 79 61 C 82 64, 85 65, 89 63" fill="none" stroke-width="1.35"/>
      <path d="M 86 73 L 86 87" fill="none" stroke-width="1.4"/>
      <path d="M 132 22 C 138 18, 144 20, 146 25 C 152 27, 156 31, 157 35 C 157 38, 154 39, 152 41 C 151 44, 148 45, 145 44 C 147 50, 147 58, 144 64 C 141 68, 139 71, 138 77 L 138 88 L 127 88 L 126 74 L 124 52 Z" fill="#FFFFFF" stroke-width="2"/>
      <path d="M 153 34 L 146 33 M 151 38 C 148 39, 146 38, 145 36" fill="none" stroke-width="1.4"/>
      <circle cx="148" cy="31" r="1.2" fill="#0C2352" stroke="none"/>
      <path d="M 141 27 C 139 30, 136 31, 133 30 M 143 33 C 140 36, 136 37, 133 36 M 144 40 C 140 43, 136 44, 132 42 M 144 47 C 140 50, 136 51, 132 49 M 143 54 C 139 57, 136 58, 132 56 M 141 61 C 138 64, 135 65, 131 63" fill="none" stroke-width="1.35"/>
      <path d="M 134 73 L 134 87" fill="none" stroke-width="1.4"/>
      <path d="M 94 38 C 91 49, 91 61, 95 70 L 96 88 L 106 88 L 106 72 L 114 72 L 114 88 L 124 88 L 125 70 C 129 61, 129 49, 126 38 Z" fill="#FFFFFF" stroke-width="2"/>
      <path d="M 96 18 C 96 13, 102 11, 110 11 C 118 11, 124 13, 124 18 C 126 21, 126 27, 124 31 C 122 36, 117 39, 110 39 C 103 39, 98 36, 96 31 C 94 27, 94 21, 96 18 Z" fill="#FFFFFF" stroke-width="2.1"/>
      <path d="M 101 16 C 104 14, 107 15, 110 16 C 113 15, 116 14, 119 16" fill="none" stroke-width="1.3"/>
      <path d="M 102 22 C 104 20.5, 106 20.5, 107.5 22 M 112.5 22 C 114 20.5, 116 20.5, 118 22" fill="none" stroke-width="1.35"/>
      <circle cx="105" cy="24" r="1.25" fill="#0C2352" stroke="none"/>
      <circle cx="115" cy="24" r="1.25" fill="#0C2352" stroke="none"/>
      <path d="M 108 26 L 110 28 L 112 26" fill="none" stroke-width="1.3"/>
      <path d="M 101 29 C 104 31, 107 30, 110 28.5 C 113 30, 116 31, 119 29" fill="none" stroke-width="1.35"/>
      <path d="M 104 33 C 107 36, 113 36, 116 33" fill="none" stroke-width="1.6"/>
      <path d="M 97 44 C 101 47, 105 47, 108 44 M 112 44 C 115 47, 119 47, 123 44 M 96 50 C 100 53, 105 53, 109 50 M 111 50 C 115 53, 120 53, 124 50 M 96 56 C 100 59, 105 59, 109 56 M 111 56 C 115 59, 120 59, 124 56 M 98 62 C 102 65, 106 65, 110 62 M 110 62 C 114 65, 118 65, 122 62 M 101 68 C 105 70, 115 70, 119 68" fill="none" stroke-width="1.35"/>
      <path d="M 101 72 L 101 87 M 119 72 L 119 87" fill="none" stroke-width="1.3"/>
      <path d="M 79 88 C 79 85, 83 84, 88 85 M 95 88 C 96 85, 100 84, 106 86 M 114 86 C 120 84, 124 85, 125 88 M 132 85 C 137 84, 141 85, 141 88" fill="#FFFFFF" stroke-width="1.7"/>
      <rect x="75" y="88" width="70" height="4.5" rx="2.2" fill="#FFFFFF" stroke-width="1.8"/>
      <path d="M 76 92.5 C 71 96, 71 105, 76 109.5 L 144 109.5 C 149 105, 149 96, 144 92.5 Z" fill="#FFFFFF" stroke-width="2"/>
      <path d="M 81 105 C 82 101, 86 98, 91 98 C 93 98, 95 100, 96 102 L 94 106 M 85 98 L 83 95 L 87 96 M 84 102 L 82 106 M 90 102 L 91 106" fill="none" stroke-width="1.45"/>
      <path d="M 124 105 C 125 100, 129 97, 134 98 C 137 98.5, 139 101, 139 105 M 135 98 L 138 95 M 127 102 L 126 106 M 134 102 L 135 106" fill="none" stroke-width="1.45"/>
      <path d="M 79 109.5 L 141 109.5 L 138 114.5 L 82 114.5 Z" fill="#FFFFFF" stroke-width="1.8"/>
      <path d="M 88 110 L 88 114 M 96 110 L 96 114 M 104 110 L 104 114 M 116 110 L 116 114 M 124 110 L 124 114 M 132 110 L 132 114" fill="none" stroke-width="1.1"/>
    </g>
    <circle cx="110" cy="101" r="9.6" fill="#FFFFFF" stroke="#0C2352" stroke-width="1.8"/>
    ${buildAshokaChakraSvg(110, 101, 7.6)}
    <text x="110" y="131" text-anchor="middle" font-size="15" font-weight="800" fill="#0C2352" font-family="Noto Sans Devanagari, Mangal, sans-serif">सत्यमेव जयते</text>
    <text x="110" y="163" text-anchor="middle" font-size="34" font-weight="900" letter-spacing="-0.5" fill="#0C2352" font-family="system-ui, -apple-system, Segoe UI, Roboto, sans-serif">NITI Aayog</text>
    <rect x="12" y="177" width="84" height="4.2" rx="1.5" fill="#F47920"/>
    <rect x="124" y="177" width="84" height="4.2" rx="1.5" fill="#138808"/>
    ${buildAshokaChakraSvg(110, 179.1, 10.2)}
    <text x="110" y="207" text-anchor="middle" font-size="14.5" font-weight="600" fill="#0C2352" font-family="system-ui, -apple-system, Segoe UI, Roboto, sans-serif">National Organisation for</text>
    <text x="110" y="225" text-anchor="middle" font-size="14.5" font-weight="600" fill="#0C2352" font-family="system-ui, -apple-system, Segoe UI, Roboto, sans-serif">Transforming India</text>
  </svg>`;
}

export function getMsmeSvgMarkup(): string {
  const teethAngles = [-170, -145, -120, -95, -70, -45, -20, 5];
  const teeth = teethAngles
    .map((deg) => `<rect x="163.5" y="26" width="9" height="10" rx="1.5" fill="#0C2352" transform="rotate(${deg + 90} 168 66)"/>`)
    .join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="260" height="220" viewBox="0 0 260 220">
    <g><path d="M 136 74 A 33 33 0 1 1 200 76 L 187 73 A 20 20 0 1 0 149 71 Z" fill="#0C2352"/>${teeth}</g>
    <path d="M 32 76 C 72 72, 112 54, 144 29 L 138 23 L 160 17 L 154 39 L 148 33 C 115 62, 74 76, 32 76 Z" fill="#F47920"/>
    <path d="M 48 77 C 84 74, 116 64, 147 45 L 142 58 C 114 73, 82 78, 48 77 Z" fill="#138808"/>
    <text x="130" y="129" text-anchor="middle" font-size="54" font-weight="900" letter-spacing="2" fill="#0C2352" font-family="Arial Black, Trebuchet MS, system-ui, sans-serif">MSME</text>
    <line x1="16" y1="138" x2="244" y2="138" stroke="#0C2352" stroke-width="2.2"/>
    <text x="130" y="159" text-anchor="middle" font-size="16.5" font-weight="800" fill="#0C2352" font-family="system-ui, -apple-system, Segoe UI, Roboto, sans-serif">Ministry of Micro, Small &amp;</text>
    <text x="130" y="178" text-anchor="middle" font-size="16.5" font-weight="800" fill="#0C2352" font-family="system-ui, -apple-system, Segoe UI, Roboto, sans-serif">Medium Enterprises</text>
    <line x1="16" y1="188" x2="244" y2="188" stroke="#0C2352" stroke-width="2"/>
    <text x="130" y="207" text-anchor="middle" font-size="12.5" font-weight="800" letter-spacing="1.2" fill="#0C2352" font-family="system-ui, -apple-system, Segoe UI, Roboto, sans-serif">OUR STRENGTH  •  OUR FUTURE</text>
  </svg>`;
}

export function getNitiDarpanSvgMarkup(): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="230" height="220" viewBox="0 0 230 220">
    <path d="M 54 55 C 86 20, 128 24, 166 42 C 186 52, 204 52, 218 44 C 202 60, 180 62, 156 50 C 122 33, 86 35, 54 55 Z" fill="#F47920"/>
    <path d="M 28 74 C 66 36, 134 34, 198 66 C 148 99, 76 104, 28 74 Z" fill="#FFFFFF" stroke="#0C2352" stroke-width="6.5" stroke-linejoin="round"/>
    <path d="M 106 98 C 144 98, 178 82, 204 62 C 186 88, 152 108, 106 105 Z" fill="#138808"/>
    ${buildAshokaChakraSvg(114, 71, 22)}
    <text x="115" y="138" text-anchor="middle" font-size="32" font-weight="900" letter-spacing="1.5" fill="#0C2352" font-family="system-ui, -apple-system, Segoe UI, Roboto, sans-serif">NITI</text>
    <g>
      <text x="36" y="178" text-anchor="middle" font-size="39" font-weight="900" fill="#0C2352" font-family="system-ui, -apple-system, Segoe UI, Roboto, sans-serif">D</text>
      <path d="M 55 178 L 71 146 L 80 146 L 96 178 L 85.5 178 L 75.5 157 L 65.5 178 Z" fill="#F47920"/>
      <text x="156" y="178" text-anchor="middle" font-size="39" font-weight="900" letter-spacing="0.8" fill="#0C2352" font-family="system-ui, -apple-system, Segoe UI, Roboto, sans-serif">RPAN</text>
    </g>
    <line x1="16" y1="188" x2="214" y2="188" stroke="#0C2352" stroke-width="2"/>
    <text x="115" y="207" text-anchor="middle" font-size="14.5" font-weight="700" fill="#0C2352" font-family="system-ui, -apple-system, Segoe UI, Roboto, sans-serif">Vision  •  Policy  •  Progress</text>
  </svg>`;
}
