import React, { useMemo, useRef, useState } from 'react';
import {
  Award,
  Calendar,
  Clock,
  Download,
  FileText,
  Hourglass,
  Loader2,
  Printer,
  Target,
  Trophy,
  X,
} from 'lucide-react';

export interface CertificateSectionRow {
  sectionName: string;
  questions: number;
  correct: number;
  incorrect: number;
  unattempted: number;
  marksObtained: number;
  maxMarks: number;
  percentage: number;
}

export interface TestCompletionCertificateProps {
  academyName: string;
  academyTagline?: string;
  academyLogoUrl?: string;
  directorName?: string;
  studentName: string;
  studentClass?: string;
  studentEmail?: string;
  studentRollOrPhone?: string;
  testTitle: string;
  testIdLabel: string;
  testDate?: Date;
  durationMinutes: number;
  timeTakenSeconds: number;
  marksObtained: number;
  maxMarks: number;
  marksPerQuestion: number;
  negativeMarks: number;
  percentage: number;
  accuracy: number;
  totalQuestions: number;
  correctCount: number;
  wrongCount: number;
  skippedCount: number;
  sections: CertificateSectionRow[];
  onClose?: () => void;
}

function formatConsumedTime(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  if (hrs > 0) return `${hrs} hr ${mins} min ${secs} sec`;
  if (mins > 0) return `${mins} min ${secs} sec`;
  return `${secs} sec`;
}

function formatCertDate(date: Date): string {
  return date.toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

function formatNumber(n: number): string {
  return Number.isInteger(n) ? String(n) : n.toFixed(2).replace(/\.?0+$/, '');
}

function buildCertificateId(testIdLabel: string, studentName: string, email: string): string {
  const raw = `${testIdLabel}|${studentName}|${email}`.toUpperCase();
  let hash = 2166136261;
  for (let i = 0; i < raw.length; i += 1) {
    hash ^= raw.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const hex = (hash >>> 0).toString(16).toUpperCase().padStart(8, '0').slice(0, 6);
  const cleanCode = testIdLabel.replace(/[^A-Za-z0-9]/g, '').toUpperCase().slice(-6) || 'TEST';
  return `MCQC-${cleanCode}-${hex}`;
}

function escapeXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Generates an institutional circular SVG stamp/seal dynamically from any Academy Name.
 */
function buildCircularSealSvg(academyName: string, year: number): string {
  const upper = (academyName || 'ACADEMY').trim().toUpperCase().slice(0, 32);
  const topText = `★ ${upper} ★`;
  const bottomText = `OFFICIAL VERIFIED SEAL • ${year}`;
  const initials = (academyName || 'AC')
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() || '')
    .join('') || 'AC';

  return `
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 180 180" width="104" height="104" role="img" aria-label="${escapeXml(academyName)} Official Seal">
      <defs>
        <path id="sealTopArc" d="M 24,90 A 66,66 0 1,1 156,90" />
        <path id="sealBottomArc" d="M 156,90 A 66,66 0 1,1 24,90" />
      </defs>
      <circle cx="90" cy="90" r="84" fill="#FBF8EE" fill-opacity="0.92" stroke="#132B63" stroke-width="3.2" />
      <circle cx="90" cy="90" r="78" fill="none" stroke="#C59732" stroke-width="1.6" stroke-dasharray="3.5 2.5" />
      <circle cx="90" cy="90" r="52" fill="none" stroke="#132B63" stroke-width="1.8" />
      <circle cx="90" cy="90" r="47" fill="#132B63" fill-opacity="0.06" stroke="#C59732" stroke-width="1" />
      <text fill="#132B63" font-family="Georgia, 'Times New Roman', serif" font-size="10.2" font-weight="700" letter-spacing="1.4">
        <textPath href="#sealTopArc" startOffset="50%" text-anchor="middle">${escapeXml(topText)}</textPath>
      </text>
      <text fill="#9A721F" font-family="Georgia, 'Times New Roman', serif" font-size="8.6" font-weight="700" letter-spacing="1.1">
        <textPath href="#sealBottomArc" startOffset="50%" text-anchor="middle">${escapeXml(bottomText)}</textPath>
      </text>
      <text x="90" y="86" text-anchor="middle" fill="#132B63" font-family="Georgia, 'Times New Roman', serif" font-size="24" font-weight="900" letter-spacing="1.5">${escapeXml(initials)}</text>
      <line x1="60" y1="95" x2="120" y2="95" stroke="#C59732" stroke-width="1.4" />
      <text x="90" y="109" text-anchor="middle" fill="#132B63" font-family="system-ui, sans-serif" font-size="8.5" font-weight="800" letter-spacing="1.8">CERTIFIED</text>
      <text x="90" y="121" text-anchor="middle" fill="#9A721F" font-family="system-ui, sans-serif" font-size="8" font-weight="700">${year}</text>
    </svg>
  `;
}

/**
 * Generates an automatic calligraphic signature SVG from the Director / Educator name.
 */
function buildDirectorSignatureSvg(directorName: string): string {
  const clean = (directorName || 'Authorized Signatory').trim().slice(0, 28);
  return `
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 280 72" width="210" height="54" role="img" aria-label="Signature of ${escapeXml(clean)}">
      <text
        x="140"
        y="44"
        text-anchor="middle"
        fill="#0F2557"
        font-family="'Snell Roundhand', 'Brush Script MT', 'Segoe Script', 'Apple Chancery', 'Lucida Handwriting', Georgia, cursive"
        font-size="31"
        font-style="italic"
        font-weight="600"
        letter-spacing="0.5"
      >${escapeXml(clean)}</text>
      <path
        d="M 42 56 C 95 49, 175 51, 238 55 C 195 60, 128 61, 78 58"
        fill="none"
        stroke="#0F2557"
        stroke-width="1.6"
        stroke-linecap="round"
        opacity="0.82"
      />
      <path
        d="M 218 52 C 232 48, 244 45, 250 49"
        fill="none"
        stroke="#0F2557"
        stroke-width="1.3"
        stroke-linecap="round"
        opacity="0.7"
      />
    </svg>
  `;
}

const LaurelWreathSvg: React.FC<{ flip?: boolean }> = ({ flip = false }) => (
  <svg
    viewBox="0 0 46 84"
    className={`h-14 w-8 shrink-0 text-[#B88928] sm:h-16 sm:w-9 ${flip ? '-scale-x-100' : ''}`}
    fill="currentColor"
    aria-hidden="true"
  >
    <path
      d="M28 76 C14 63, 10 42, 18 14"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.2"
      strokeLinecap="round"
    />
    <ellipse cx="12" cy="64" rx="5.5" ry="2.8" transform="rotate(-35 12 64)" />
    <ellipse cx="22" cy="68" rx="5.2" ry="2.6" transform="rotate(20 22 68)" />
    <ellipse cx="9" cy="51" rx="5.8" ry="2.8" transform="rotate(-25 9 51)" />
    <ellipse cx="19" cy="54" rx="5.2" ry="2.6" transform="rotate(30 19 54)" />
    <ellipse cx="8.5" cy="38" rx="5.8" ry="2.8" transform="rotate(-15 8.5 38)" />
    <ellipse cx="18.5" cy="40" rx="5.2" ry="2.6" transform="rotate(35 18.5 40)" />
    <ellipse cx="10.5" cy="25" rx="5.4" ry="2.6" transform="rotate(-5 10.5 25)" />
    <ellipse cx="20.5" cy="26" rx="4.8" ry="2.4" transform="rotate(42 20.5 26)" />
    <ellipse cx="16" cy="13" rx="4.8" ry="2.3" transform="rotate(15 16 13)" />
  </svg>
);

const DefaultAcademyCrestSvg: React.FC = () => (
  <svg viewBox="0 0 88 64" className="h-12 w-16 shrink-0" aria-hidden="true">
    {/* Left & Right Golden Wreaths */}
    <g fill="#B88928">
      <path d="M22 54 C9 44, 7 25, 17 10" fill="none" stroke="#B88928" strokeWidth="2" strokeLinecap="round" />
      <ellipse cx="11" cy="42" rx="4.5" ry="2.2" transform="rotate(-28 11 42)" />
      <ellipse cx="10" cy="30" rx="4.5" ry="2.2" transform="rotate(-12 10 30)" />
      <ellipse cx="13" cy="18" rx="4.2" ry="2" transform="rotate(8 13 18)" />
      <path d="M66 54 C79 44, 81 25, 71 10" fill="none" stroke="#B88928" strokeWidth="2" strokeLinecap="round" />
      <ellipse cx="77" cy="42" rx="4.5" ry="2.2" transform="rotate(28 77 42)" />
      <ellipse cx="78" cy="30" rx="4.5" ry="2.2" transform="rotate(12 78 30)" />
      <ellipse cx="75" cy="18" rx="4.2" ry="2" transform="rotate(-8 75 18)" />
    </g>
    {/* Open Book Crest */}
    <path d="M44 20 C38 15, 29 14, 24 16 L24 44 C30 42, 38 43, 44 48 Z" fill="#132B63" />
    <path d="M44 20 C50 15, 59 14, 64 16 L64 44 C58 42, 50 43, 44 48 Z" fill="#1D4089" />
    <path d="M24 46 C31 44, 38 45, 44 50 C50 45, 57 44, 64 46" fill="none" stroke="#C59732" strokeWidth="2.4" strokeLinecap="round" />
  </svg>
);

const McqCastMarkSvg: React.FC<{ className?: string }> = ({ className = 'h-7 w-8 shrink-0' }) => (
  <svg viewBox="0 0 48 36" className={className} aria-hidden="true">
    <path
      d="M4 32 L13 6 C14 3.5 17 3.5 18.2 5.8 L24 18 L29.8 5.8 C31 3.5 34 3.5 35 6 L44 32 L36.5 32 L31.2 16.5 L25.6 28 C24.8 29.6 23.2 29.6 22.4 28 L16.8 16.5 L11.5 32 Z"
      fill="#1D4ED8"
    />
    <circle cx="39" cy="9" r="3.5" fill="#0D2254" />
  </svg>
);

export const TestCompletionCertificate: React.FC<TestCompletionCertificateProps> = ({
  academyName,
  academyTagline,
  academyLogoUrl,
  directorName,
  studentName,
  studentClass,
  studentEmail,
  studentRollOrPhone,
  testTitle,
  testIdLabel,
  testDate,
  durationMinutes,
  timeTakenSeconds,
  marksObtained,
  maxMarks,
  marksPerQuestion,
  negativeMarks,
  percentage,
  accuracy,
  totalQuestions,
  correctCount,
  wrongCount,
  skippedCount,
  sections,
  onClose,
}) => {
  const certContainerRef = useRef<HTMLDivElement | null>(null);
  const [downloadingPng, setDownloadingPng] = useState(false);

  const issuedDate = useMemo(() => testDate ?? new Date(), [testDate]);
  const issuedYear = issuedDate.getFullYear();
  const formattedDate = useMemo(() => formatCertDate(issuedDate), [issuedDate]);
  const consumedLabel = useMemo(() => formatConsumedTime(timeTakenSeconds), [timeTakenSeconds]);
  const certificateId = useMemo(
    () => buildCertificateId(testIdLabel, studentName, studentEmail || ''),
    [testIdLabel, studentName, studentEmail],
  );
  const resolvedDirector = (directorName || academyName || 'Director').trim();
  const sealSvgMarkup = useMemo(
    () => buildCircularSealSvg(academyName, issuedYear),
    [academyName, issuedYear],
  );
  const signatureSvgMarkup = useMemo(
    () => buildDirectorSignatureSvg(resolvedDirector),
    [resolvedDirector],
  );

  const displaySections: CertificateSectionRow[] = useMemo(() => {
    if (sections.length > 0) return sections;
    return [
      {
        sectionName: 'Overall',
        questions: totalQuestions,
        correct: correctCount,
        incorrect: wrongCount,
        unattempted: skippedCount,
        marksObtained,
        maxMarks,
        percentage,
      },
    ];
  }, [sections, totalQuestions, correctCount, wrongCount, skippedCount, marksObtained, maxMarks, percentage]);

  const handlePrintPdf = () => {
    const node = certContainerRef.current;
    if (!node) return;
    const printWin = window.open('', '_blank', 'width=1180,height=840');
    if (!printWin) {
      window.print();
      return;
    }
    const styles = Array.from(document.querySelectorAll('link[rel="stylesheet"], style'))
      .map((el) => el.outerHTML)
      .join('\n');
    printWin.document.open();
    printWin.document.write(`<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>${escapeXml(studentName)} - ${escapeXml(testTitle)} Certificate</title>
  ${styles}
  <style>
    @page { size: A4 landscape; margin: 0; }
    html, body {
      margin: 0;
      padding: 0;
      background: #ffffff;
      -webkit-print-color-adjust: exact !important;
      print-color-adjust: exact !important;
    }
    .print-stage {
      width: 297mm;
      min-height: 210mm;
      margin: 0 auto;
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 6mm;
      box-sizing: border-box;
    }
    .print-stage > div {
      width: 100% !important;
      max-width: none !important;
      box-shadow: none !important;
    }
  </style>
</head>
<body>
  <div class="print-stage">${node.outerHTML}</div>
  <script>
    window.onload = function() {
      setTimeout(function() {
        window.focus();
        window.print();
      }, 350);
    };
  </script>
</body>
</html>`);
    printWin.document.close();
  };

  /**
   * High-DPI (2400x1700) pure Canvas PNG exporter — guarantees crisp offline download
   * with Academy Logo, Circular Academy Seal, Director Calligraphic Signature & Section Scorecard.
   */
  const handleDownloadPng = async () => {
    setDownloadingPng(true);
    try {
      const W = 2400;
      const H = 1700;
      const canvas = document.createElement('canvas');
      canvas.width = W;
      canvas.height = H;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Canvas unavailable');

      // Background
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, W, H);

      // Subtle ivory sheen
      const bgGrad = ctx.createRadialGradient(W / 2, H / 2, 120, W / 2, H / 2, W * 0.72);
      bgGrad.addColorStop(0, '#FFFFFF');
      bgGrad.addColorStop(1, '#F8F9FC');
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, W, H);

      // Outer Royal Navy Frame
      ctx.strokeStyle = '#0D2254';
      ctx.lineWidth = 18;
      ctx.strokeRect(24, 24, W - 48, H - 48);

      // Inner Gold Frame
      ctx.strokeStyle = '#C4962E';
      ctx.lineWidth = 4;
      ctx.strokeRect(46, 46, W - 92, H - 92);

      // 4 Corner Navy & Gold Geometric Accents
      const drawCorner = (x: number, y: number, sx: number, sy: number) => {
        ctx.save();
        ctx.translate(x, y);
        ctx.scale(sx, sy);
        ctx.fillStyle = '#0D2254';
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(130, 0);
        ctx.lineTo(0, 130);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = '#C4962E';
        ctx.lineWidth = 7;
        ctx.beginPath();
        ctx.moveTo(14, 150);
        ctx.lineTo(14, 14);
        ctx.lineTo(150, 14);
        ctx.stroke();
        ctx.restore();
      };
      drawCorner(46, 46, 1, 1);
      drawCorner(W - 46, 46, -1, 1);
      drawCorner(46, H - 46, 1, -1);
      drawCorner(W - 46, H - 46, -1, -1);

      const loadImage = (src: string): Promise<HTMLImageElement | null> =>
        new Promise((resolve) => {
          if (!src) {
            resolve(null);
            return;
          }
          const img = new Image();
          img.crossOrigin = 'anonymous';
          img.onload = () => resolve(img);
          img.onerror = () => resolve(null);
          img.src = src;
        });

      const svgToImage = (svg: string): Promise<HTMLImageElement | null> => {
        const encoded = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
        return loadImage(encoded);
      };

      // Header: Academy Logo + Divider + Academy Name + Tagline
      const headerY = 152;
      const logoImg = academyLogoUrl ? await loadImage(academyLogoUrl) : null;

      // Centered Academy Logo Watermark behind certificate content
      ctx.save();
      ctx.globalAlpha = 0.068;
      if (logoImg) {
        const wmSize = 720;
        ctx.drawImage(logoImg, (W - wmSize) / 2, (H - wmSize) / 2 + 20, wmSize, wmSize);
      } else {
        ctx.strokeStyle = '#0D2254';
        ctx.lineWidth = 10;
        ctx.beginPath();
        ctx.arc(W / 2, H / 2 + 20, 290, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = '#0D2254';
        ctx.font = 'bold 210px Georgia, serif';
        ctx.textAlign = 'center';
        const wmInit = (academyName || 'AC').trim().split(/\s+/).slice(0, 2).map((w) => w[0]?.toUpperCase() || '').join('') || 'AC';
        ctx.fillText(wmInit, W / 2, H / 2 + 90);
      }
      ctx.restore();
      ctx.font = 'bold 66px Georgia, "Times New Roman", serif';
      const nameText = (academyName || 'Academy').trim().slice(0, 40);
      const nameWidth = ctx.measureText(nameText).width;
      const subtitle = (academyTagline || 'INSTITUTE OF COMPETITIVE LEARNING').toUpperCase().slice(0, 56);
      ctx.font = '600 22px system-ui, -apple-system, sans-serif';
      const subtitleWidth = ctx.measureText(subtitle).width;
      const logoBoxSize = 112;
      const gap = 46;
      const totalHeaderW = logoBoxSize + gap + Math.max(nameWidth, subtitleWidth);
      const startX = Math.max(140, (W - totalHeaderW) / 2);

      if (logoImg) {
        ctx.save();
        ctx.beginPath();
        ctx.roundRect(startX, headerY - 56, logoBoxSize, logoBoxSize, 18);
        ctx.clip();
        ctx.drawImage(logoImg, startX, headerY - 56, logoBoxSize, logoBoxSize);
        ctx.restore();
        ctx.strokeStyle = '#C4962E';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.roundRect(startX, headerY - 56, logoBoxSize, logoBoxSize, 18);
        ctx.stroke();
      } else {
        // Fallback crest circle
        ctx.fillStyle = '#0D2254';
        ctx.beginPath();
        ctx.arc(startX + logoBoxSize / 2, headerY, 52, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#C4962E';
        ctx.lineWidth = 4;
        ctx.stroke();
        ctx.fillStyle = '#FFFFFF';
        ctx.font = 'bold 40px Georgia, serif';
        ctx.textAlign = 'center';
        ctx.fillText(nameText.slice(0, 2).toUpperCase(), startX + logoBoxSize / 2, headerY + 14);
      }

      // Vertical divider
      const divX = startX + logoBoxSize + gap / 2;
      ctx.strokeStyle = '#0D2254';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(divX, headerY - 48);
      ctx.lineTo(divX, headerY + 48);
      ctx.stroke();

      // Academy Name & Subtitle
      const textX = startX + logoBoxSize + gap;
      ctx.fillStyle = '#0D2254';
      ctx.font = 'bold 66px Georgia, "Times New Roman", serif';
      ctx.textAlign = 'left';
      ctx.fillText(nameText, textX, headerY + 8);

      ctx.fillStyle = '#1E3A7A';
      ctx.font = '600 22px system-ui, -apple-system, sans-serif';
      ctx.fillText(subtitle, textX, headerY + 46);

      // Main Ribbon: TEST COMPLETION CERTIFICATE
      const ribbonY = 252;
      const ribbonW = 1140;
      const ribbonH = 86;
      const ribbonX = (W - ribbonW) / 2;

      // Side gold lines
      ctx.strokeStyle = '#C4962E';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(220, ribbonY + ribbonH / 2);
      ctx.lineTo(ribbonX - 40, ribbonY + ribbonH / 2);
      ctx.moveTo(ribbonX + ribbonW + 40, ribbonY + ribbonH / 2);
      ctx.lineTo(W - 220, ribbonY + ribbonH / 2);
      ctx.stroke();

      // Notched Ribbon
      const ribGrad = ctx.createLinearGradient(ribbonX, ribbonY, ribbonX + ribbonW, ribbonY);
      ribGrad.addColorStop(0, '#0B1E4A');
      ribGrad.addColorStop(0.5, '#193C82');
      ribGrad.addColorStop(1, '#0B1E4A');
      ctx.fillStyle = ribGrad;
      ctx.beginPath();
      ctx.moveTo(ribbonX, ribbonY);
      ctx.lineTo(ribbonX + ribbonW, ribbonY);
      ctx.lineTo(ribbonX + ribbonW - 32, ribbonY + ribbonH / 2);
      ctx.lineTo(ribbonX + ribbonW, ribbonY + ribbonH);
      ctx.lineTo(ribbonX, ribbonY + ribbonH);
      ctx.lineTo(ribbonX + 32, ribbonY + ribbonH / 2);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#C4962E';
      ctx.lineWidth = 4;
      ctx.stroke();

      ctx.fillStyle = '#FFFFFF';
      ctx.font = 'bold 42px Georgia, "Times New Roman", serif';
      ctx.textAlign = 'center';
      ctx.fillText('T E S T   C O M P L E T I O N   C E R T I F I C A T E', W / 2, ribbonY + 58);

      // Recipient Section with Golden Laurel Wreaths (matching reference sample & JSX preview)
      ctx.fillStyle = '#1E293B';
      ctx.font = 'italic 36px Georgia, "Times New Roman", serif';
      ctx.textAlign = 'center';
      ctx.fillText('This certifies that', W / 2, 405);

      const recipientDisplay = studentName.trim().slice(0, 42);
      ctx.fillStyle = '#0B1E4A';
      ctx.font = 'bold 76px Georgia, "Times New Roman", serif';
      const recipientW = ctx.measureText(recipientDisplay).width;
      ctx.fillText(recipientDisplay, W / 2, 492);

      // Left & Right Golden Laurel Wreaths
      const laurelSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 46 84" width="92" height="168" fill="#B88928"><path d="M28 76 C14 63, 10 42, 18 14" fill="none" stroke="#B88928" stroke-width="2.2" stroke-linecap="round"/><ellipse cx="12" cy="64" rx="5.5" ry="2.8" transform="rotate(-35 12 64)"/><ellipse cx="22" cy="68" rx="5.2" ry="2.6" transform="rotate(20 22 68)"/><ellipse cx="9" cy="51" rx="5.8" ry="2.8" transform="rotate(-25 9 51)"/><ellipse cx="19" cy="54" rx="5.2" ry="2.6" transform="rotate(30 19 54)"/><ellipse cx="8.5" cy="38" rx="5.8" ry="2.8" transform="rotate(-15 8.5 38)"/><ellipse cx="18.5" cy="40" rx="5.2" ry="2.6" transform="rotate(35 18.5 40)"/><ellipse cx="10.5" cy="25" rx="5.4" ry="2.6" transform="rotate(-5 10.5 25)"/><ellipse cx="20.5" cy="26" rx="4.8" ry="2.4" transform="rotate(42 20.5 26)"/><ellipse cx="16" cy="13" rx="4.8" ry="2.3" transform="rotate(15 16 13)"/></svg>`;
      const laurelImg = await svgToImage(laurelSvg);
      if (laurelImg) {
        const wreathOffset = Math.max(365, Math.min(640, recipientW / 2 + 88));
        ctx.drawImage(laurelImg, W / 2 - wreathOffset - 76, 376, 76, 146);
        ctx.save();
        ctx.translate(W / 2 + wreathOffset + 76, 376);
        ctx.scale(-1, 1);
        ctx.drawImage(laurelImg, 0, 0, 76, 146);
        ctx.restore();
      }

      // Gold underline under student name
      const underlineHalf = Math.max(320, Math.min(540, recipientW / 2 + 40));
      ctx.strokeStyle = '#C4962E';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(W / 2 - underlineHalf, 514);
      ctx.lineTo(W / 2 + underlineHalf, 514);
      ctx.stroke();

      // Class, Roll Number & Email line
      const studentMetaParts = [
        studentClass?.trim() ? `Class: ${studentClass.trim()}` : '',
        studentRollOrPhone?.trim() ? `Roll No. / ID: ${studentRollOrPhone.trim()}` : '',
        studentEmail?.trim() ? `Email: ${studentEmail.trim().toLowerCase()}` : '',
      ].filter(Boolean);
      if (studentMetaParts.length > 0) {
        ctx.fillStyle = '#475569';
        ctx.font = '600 24px system-ui, -apple-system, sans-serif';
        ctx.fillText(studentMetaParts.join('   •   '), W / 2, 552);
      }

      ctx.fillStyle = '#0F172A';
      ctx.font = '34px Georgia, "Times New Roman", serif';
      ctx.fillText(`has successfully completed the  ${testTitle.trim().slice(0, 58)}`, W / 2, 604);

      // 5-Column Metadata Bar
      const metaX = 140;
      const metaY = 640;
      const metaW = W - 280;
      const metaH = 112;
      ctx.fillStyle = '#FFFFFF';
      ctx.strokeStyle = '#64748B';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.roundRect(metaX, metaY, metaW, metaH, 20);
      ctx.fill();
      ctx.stroke();

      const metaCols = [
        { label: 'Test Date:', value: formattedDate },
        { label: 'Duration:', value: `${durationMinutes} min` },
        { label: 'Time Consumed:', value: consumedLabel },
        { label: 'Test ID:', value: testIdLabel.slice(0, 18) },
        { label: 'Result:', value: `${percentage}%` },
      ];
      const colW = metaW / metaCols.length;
      metaCols.forEach((m, idx) => {
        const cx = metaX + colW * idx + colW / 2;
        if (idx > 0) {
          ctx.strokeStyle = '#CBD5E1';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(metaX + colW * idx, metaY + 22);
          ctx.lineTo(metaX + colW * idx, metaY + metaH - 22);
          ctx.stroke();
        }
        ctx.fillStyle = '#475569';
        ctx.font = '600 22px system-ui, -apple-system, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(m.label, cx, metaY + 46);
        ctx.fillStyle = '#0B1E4A';
        ctx.font = 'bold 28px system-ui, -apple-system, sans-serif';
        ctx.fillText(m.value, cx, metaY + 86);
      });

      // Section-wise Scorecard Ribbon
      const scRibbonY = 784;
      const scRibbonW = 660;
      const scRibbonH = 58;
      const scRibbonX = (W - scRibbonW) / 2;
      ctx.strokeStyle = '#C4962E';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(310, scRibbonY + scRibbonH / 2);
      ctx.lineTo(scRibbonX - 30, scRibbonY + scRibbonH / 2);
      ctx.moveTo(scRibbonX + scRibbonW + 30, scRibbonY + scRibbonH / 2);
      ctx.lineTo(W - 310, scRibbonY + scRibbonH / 2);
      ctx.stroke();

      ctx.fillStyle = '#14387F';
      ctx.beginPath();
      ctx.moveTo(scRibbonX, scRibbonY);
      ctx.lineTo(scRibbonX + scRibbonW, scRibbonY);
      ctx.lineTo(scRibbonX + scRibbonW - 22, scRibbonY + scRibbonH / 2);
      ctx.lineTo(scRibbonX + scRibbonW, scRibbonY + scRibbonH);
      ctx.lineTo(scRibbonX, scRibbonY + scRibbonH);
      ctx.lineTo(scRibbonX + 22, scRibbonY + scRibbonH / 2);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      ctx.font = 'bold 30px Georgia, serif';
      ctx.textAlign = 'center';
      ctx.fillText('Section-wise Scorecard', W / 2, scRibbonY + 40);

      // Scorecard Table
      const tableX = 110;
      const tableY = 868;
      const tableW = W - 220;
      const shownRows = displaySections.slice(0, 6);
      const rowH = shownRows.length >= 5 ? 54 : 62;
      const headerH = 62;
      const totalH = headerH + (shownRows.length + 1) * rowH;

      const colRatios = [0.24, 0.12, 0.12, 0.13, 0.14, 0.13, 0.12];
      const headers = ['Section', 'Questions', 'Correct', 'Incorrect', 'Unattempted', 'Score', 'Percentage'];

      // Table Header
      ctx.fillStyle = '#0E2457';
      ctx.beginPath();
      ctx.roundRect(tableX, tableY, tableW, headerH, [12, 12, 0, 0]);
      ctx.fill();

      let accX = tableX;
      ctx.fillStyle = '#FFFFFF';
      ctx.font = 'bold 25px system-ui, -apple-system, sans-serif';
      headers.forEach((h, i) => {
        const w = tableW * colRatios[i];
        ctx.textAlign = 'center';
        ctx.fillText(h, accX + w / 2, tableY + 40);
        accX += w;
      });

      // Data Rows + Total Row
      const allTableRows = [
        ...shownRows.map((r) => ({
          isTotal: false,
          vals: [
            r.sectionName.slice(0, 26),
            String(r.questions),
            String(r.correct),
            String(r.incorrect),
            String(r.unattempted),
            `${formatNumber(r.marksObtained)}/${formatNumber(r.maxMarks)}`,
            `${r.percentage}%`,
          ],
        })),
        {
          isTotal: true,
          vals: [
            'Total',
            String(totalQuestions),
            String(correctCount),
            String(wrongCount),
            String(skippedCount),
            `${formatNumber(marksObtained)}/${formatNumber(maxMarks)}`,
            `${percentage}%`,
          ],
        },
      ];

      allTableRows.forEach((row, rIdx) => {
        const ry = tableY + headerH + rIdx * rowH;
        ctx.fillStyle = row.isTotal ? '#CFE4FA' : rIdx % 2 === 0 ? '#FFFFFF' : '#F8FAFC';
        ctx.fillRect(tableX, ry, tableW, rowH);
        ctx.strokeStyle = '#94A3B8';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(tableX, ry);
        ctx.lineTo(tableX + tableW, ry);
        ctx.stroke();

        let rx = tableX;
        row.vals.forEach((val, cIdx) => {
          const w = tableW * colRatios[cIdx];
          ctx.fillStyle = '#0F172A';
          ctx.font = row.isTotal || cIdx === 0
            ? 'bold 25px Georgia, "Times New Roman", serif'
            : '600 24px system-ui, -apple-system, sans-serif';
          ctx.textAlign = cIdx === 0 && !row.isTotal ? 'left' : 'center';
          ctx.fillText(val, cIdx === 0 && !row.isTotal ? rx + 26 : rx + w / 2, ry + rowH * 0.64);
          rx += w;
        });
      });

      // Table Outer Border
      ctx.strokeStyle = '#0E2457';
      ctx.lineWidth = 2.5;
      ctx.strokeRect(tableX, tableY, tableW, totalH);

      // Gold Summary Strip
      const sumY = Math.min(1340, tableY + totalH + 26);
      const sumH = 74;
      ctx.fillStyle = '#FFFDF5';
      ctx.strokeStyle = '#C4962E';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.roundRect(tableX, sumY, tableW, sumH, 16);
      ctx.fill();
      ctx.stroke();

      const sumItems = [
        `Final Score: ${formatNumber(marksObtained)}/${formatNumber(maxMarks)}`,
        `Percentage: ${percentage}%`,
        `Accuracy: ${accuracy}%`,
        `Scoring: +${formatNumber(marksPerQuestion)} correct, -${formatNumber(negativeMarks)} incorrect`,
      ];
      const sumColW = tableW / sumItems.length;
      sumItems.forEach((txt, idx) => {
        const cx = tableX + sumColW * idx + sumColW / 2;
        if (idx > 0) {
          ctx.strokeStyle = '#D9B662';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(tableX + sumColW * idx, sumY + 18);
          ctx.lineTo(tableX + sumColW * idx, sumY + sumH - 18);
          ctx.stroke();
        }
        ctx.fillStyle = '#0B1E4A';
        ctx.font = 'bold 24px system-ui, -apple-system, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(txt, cx, sumY + 46);
      });

      // Footer (3 Symmetric Equal Columns): Verification ID | Dead-Center MCQCast | Director Signature + Far-Right Academy Seal
      const footerY = 1495;

      // Left Column (120..800): Verification ID
      ctx.textAlign = 'left';
      ctx.fillStyle = '#475569';
      ctx.font = 'italic 22px Georgia, serif';
      ctx.fillText('Digitally verified academy assessment record.', 120, footerY - 12);
      ctx.fillStyle = '#0B1E4A';
      ctx.font = 'bold 24px system-ui, -apple-system, sans-serif';
      ctx.fillText(`Certificate ID: ${certificateId}`, 120, footerY + 26);
      ctx.fillStyle = '#64748B';
      ctx.font = '600 20px system-ui, -apple-system, sans-serif';
      ctx.fillText(`Issued on ${formattedDate}`, 120, footerY + 58);

      // Symmetric Vertical Gold Dividers (Center column = 820..1580, exact center = 1200)
      ctx.strokeStyle = '#C4962E';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(820, footerY - 45);
      ctx.lineTo(820, footerY + 78);
      ctx.moveTo(1580, footerY - 45);
      ctx.lineTo(1580, footerY + 78);
      ctx.stroke();

      // Center Column (820..1580): Pixel-Exact Dead-Center Clean MCQCast Branding (Zero Seal Nearby)
      const mcqMarkSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 36" width="64" height="48"><path d="M4 32 L13 6 C14 3.5 17 3.5 18.2 5.8 L24 18 L29.8 5.8 C31 3.5 34 3.5 35 6 L44 32 L36.5 32 L31.2 16.5 L25.6 28 C24.8 29.6 23.2 29.6 22.4 28 L16.8 16.5 L11.5 32 Z" fill="#1D4ED8"/><circle cx="39" cy="9" r="3.5" fill="#0D2254"/></svg>`;
      const mcqMarkImg = await svgToImage(mcqMarkSvg);
      const centerMidX = W / 2;
      ctx.font = 'bold 54px system-ui, -apple-system, sans-serif';
      const mcqTextW = ctx.measureText('MCQCast').width;
      const mcqMarkW = 68;
      const mcqGap = 16;
      const mcqTotalW = mcqMarkW + mcqGap + mcqTextW;
      const mcqStartX = centerMidX - mcqTotalW / 2;
      if (mcqMarkImg) {
        ctx.drawImage(mcqMarkImg, mcqStartX, footerY - 40, mcqMarkW, 52);
      }
      ctx.textAlign = 'left';
      ctx.fillStyle = '#0D2254';
      ctx.fillText('MCQCast', mcqStartX + mcqMarkW + mcqGap, footerY + 4);
      ctx.strokeStyle = '#C4962E';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(centerMidX - 245, footerY + 42);
      ctx.lineTo(centerMidX - 195, footerY + 42);
      ctx.moveTo(centerMidX + 195, footerY + 42);
      ctx.lineTo(centerMidX + 245, footerY + 42);
      ctx.stroke();
      ctx.textAlign = 'center';
      ctx.fillStyle = '#334155';
      ctx.font = '600 24px system-ui, -apple-system, sans-serif';
      ctx.fillText('Powered by ELTNOY Technology', centerMidX, footerY + 50);

      // Right Column (1580..2280): Director Calligraphic Signature (left) + Circular Academy Seal (far right)
      const sigCenterX = 1855;
      const sigImg = await svgToImage(signatureSvgMarkup);
      if (sigImg) {
        ctx.drawImage(sigImg, sigCenterX - 185, footerY - 76, 370, 96);
      }
      ctx.strokeStyle = '#0B1E4A';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(sigCenterX - 200, footerY + 22);
      ctx.lineTo(sigCenterX + 200, footerY + 22);
      ctx.stroke();

      ctx.textAlign = 'center';
      ctx.fillStyle = '#0B1E4A';
      ctx.font = 'bold 22px Georgia, serif';
      ctx.fillText('Authorized Signature (Director)', sigCenterX, footerY + 54);
      ctx.fillStyle = '#475569';
      ctx.font = '600 18px system-ui, -apple-system, sans-serif';
      ctx.fillText(`${resolvedDirector.slice(0, 20)} • ${academyName.slice(0, 20)}`, sigCenterX, footerY + 82);

      // Circular Academy Seal stamped cleanly on the far right, completely away from MCQCast
      const sealImg = await svgToImage(sealSvgMarkup);
      if (sealImg) {
        ctx.drawImage(sealImg, 2090, footerY - 64, 152, 152);
      }

      const safeFile = `${studentName}-${testTitle}`
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '')
        .slice(0, 60);
      const url = canvas.toDataURL('image/png');
      const a = document.createElement('a');
      a.href = url;
      a.download = `${safeFile || 'mcqcast'}-certificate.png`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
    } finally {
      setDownloadingPng(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Top Action Controls */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-200 bg-white px-4 py-3 shadow-xs">
        <div className="flex items-center gap-2">
          <Award className="h-5 w-5 text-[#B88928]" />
          <div>
            <p className="text-xs font-black text-[#0B1E4A]">Official Test Completion Certificate</p>
            <p className="text-[11px] font-medium text-slate-500">
              Auto-verified with {academyName} Seal &amp; Director Signature
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={downloadingPng}
            onClick={() => void handleDownloadPng()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#0D2254] px-3.5 py-2 text-xs font-extrabold text-white shadow-xs hover:bg-[#16367D] disabled:opacity-60 cursor-pointer"
          >
            {downloadingPng ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Download className="h-3.5 w-3.5" />}
            Download Certificate (PNG)
          </button>
          <button
            type="button"
            onClick={handlePrintPdf}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#C4962E] bg-[#FFFBEB] px-3.5 py-2 text-xs font-extrabold text-[#855E12] hover:bg-[#FEF3C7] cursor-pointer"
          >
            <Printer className="h-3.5 w-3.5" />
            Save as PDF / Print
          </button>
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-slate-200 p-2 text-slate-500 hover:bg-slate-100 cursor-pointer"
              aria-label="Close certificate preview"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>

      {/* Certificate Visual Sheet (Exact Royal Navy & Gold Institutional Design) */}
      <div className="overflow-x-auto pb-2">
        <div
          ref={certContainerRef}
          className="relative mx-auto min-w-[860px] max-w-[1060px] overflow-hidden bg-white p-3 shadow-xl ring-1 ring-slate-200"
          style={{ fontFamily: 'Georgia, "Times New Roman", serif' }}
        >
          {/* Outer Navy Border */}
          <div className="relative border-[7px] border-[#0D2254] p-1.5">
            {/* Inner Gold Border */}
            <div className="relative overflow-hidden border-[2px] border-[#C4962E] bg-gradient-to-b from-white via-[#FEFEFF] to-[#F9FAFD] px-7 py-6 sm:px-10 sm:py-7">
              {/* Centered Academy Logo Watermark */}
              <div className="pointer-events-none select-none absolute inset-0 z-0 flex items-center justify-center">
                {academyLogoUrl ? (
                  <img
                    src={academyLogoUrl}
                    alt=""
                    aria-hidden="true"
                    className="h-[340px] w-[340px] object-contain opacity-[0.07]"
                  />
                ) : (
                  <div className="flex h-[280px] w-[280px] items-center justify-center rounded-full border-[6px] border-[#0D2254] opacity-[0.06]">
                    <span className="text-8xl font-black text-[#0D2254]">
                      {(academyName || 'AC').trim().split(/\s+/).slice(0, 2).map((w) => w[0]?.toUpperCase() || '').join('') || 'AC'}
                    </span>
                  </div>
                )}
              </div>

              {/* 4 Corner Navy & Gold Accents */}
              <div className="pointer-events-none absolute left-0 top-0 z-10 h-14 w-14 border-l-[5px] border-t-[5px] border-[#C4962E]">
                <div className="h-0 w-0 border-r-[36px] border-t-[36px] border-r-transparent border-t-[#0D2254]" />
              </div>
              <div className="pointer-events-none absolute right-0 top-0 z-10 h-14 w-14 border-r-[5px] border-t-[5px] border-[#C4962E]">
                <div className="ml-auto h-0 w-0 border-l-[36px] border-t-[36px] border-l-transparent border-t-[#0D2254]" />
              </div>
              <div className="pointer-events-none absolute bottom-0 left-0 z-10 h-14 w-14 border-b-[5px] border-l-[5px] border-[#C4962E]">
                <div className="mt-[18px] h-0 w-0 border-b-[36px] border-r-[36px] border-b-[#0D2254] border-r-transparent" />
              </div>
              <div className="pointer-events-none absolute bottom-0 right-0 z-10 h-14 w-14 border-b-[5px] border-r-[5px] border-[#C4962E]">
                <div className="ml-auto mt-[18px] h-0 w-0 border-b-[36px] border-l-[36px] border-b-[#0D2254] border-l-transparent" />
              </div>

              <div className="relative z-10">
              {/* 1. ACADEMY HEADER */}
              <div className="flex items-center justify-center gap-4 pt-1">
                {academyLogoUrl ? (
                  <div className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-xl border-2 border-[#C4962E] bg-white shadow-xs">
                    <img
                      src={academyLogoUrl}
                      alt={academyName}
                      className="h-full w-full object-cover"
                    />
                  </div>
                ) : (
                  <DefaultAcademyCrestSvg />
                )}
                <div className="h-12 w-[1.5px] bg-[#0D2254]" />
                <div className="text-left">
                  <h1 className="text-2xl font-bold tracking-tight text-[#0D2254] sm:text-3xl">
                    {academyName}
                  </h1>
                  <div className="mt-0.5 flex items-center gap-2">
                    <span className="h-[1.5px] w-5 bg-[#C4962E]" />
                    <p
                      className="text-[10px] font-bold uppercase tracking-[0.2em] text-[#1D3B78]"
                      style={{ fontFamily: 'system-ui, -apple-system, sans-serif' }}
                    >
                      {academyTagline || 'INSTITUTE OF COMPETITIVE LEARNING'}
                    </p>
                    <span className="h-[1.5px] w-5 bg-[#C4962E]" />
                  </div>
                </div>
              </div>

              {/* 2. RIBBON: TEST COMPLETION CERTIFICATE */}
              <div className="mt-4 flex items-center justify-center gap-4">
                <div className="h-[2px] flex-1 max-w-[130px] bg-gradient-to-r from-transparent to-[#C4962E]" />
                <div
                  className="relative border-y-2 border-[#C4962E] bg-gradient-to-r from-[#0B1E4A] via-[#1A3E86] to-[#0B1E4A] px-10 py-2 text-center shadow-sm"
                  style={{ clipPath: 'polygon(0% 0%, 100% 0%, 96.5% 50%, 100% 100%, 0% 100%, 3.5% 50%)' }}
                >
                  <span className="text-sm font-bold uppercase tracking-[0.18em] text-white sm:text-base">
                    TEST COMPLETION CERTIFICATE
                  </span>
                </div>
                <div className="h-[2px] flex-1 max-w-[130px] bg-gradient-to-l from-transparent to-[#C4962E]" />
              </div>

              {/* 3. RECIPIENT BLOCK */}
              <div className="mt-4 text-center">
                <p className="text-base italic text-slate-700">This certifies that</p>
                <div className="mt-1 flex items-center justify-center gap-4">
                  <LaurelWreathSvg />
                  <div className="px-2">
                    <h2 className="text-3xl font-bold tracking-tight text-[#0B1E4A] sm:text-4xl">
                      {studentName}
                    </h2>
                    <div className="mx-auto mt-1.5 h-[1.5px] w-64 bg-gradient-to-r from-transparent via-[#C4962E] to-transparent" />
                    {(studentClass || studentRollOrPhone || studentEmail) && (
                      <p
                        className="mt-1.5 text-xs font-semibold text-slate-600"
                        style={{ fontFamily: 'system-ui, -apple-system, sans-serif' }}
                      >
                        {[
                          studentClass?.trim() ? `Class: ${studentClass.trim()}` : '',
                          studentRollOrPhone?.trim() ? `Roll No. / ID: ${studentRollOrPhone.trim()}` : '',
                          studentEmail?.trim() ? studentEmail.trim().toLowerCase() : '',
                        ]
                          .filter(Boolean)
                          .join('  •  ')}
                      </p>
                    )}
                  </div>
                  <LaurelWreathSvg flip />
                </div>
                <p className="mt-2 text-base text-slate-800">
                  has successfully completed the{' '}
                  <strong className="font-bold text-[#0B1E4A]">{testTitle}.</strong>
                </p>
              </div>

              {/* 4. 5-COLUMN METADATA BAR */}
              <div
                className="mt-4 grid grid-cols-5 divide-x divide-slate-300 rounded-xl border border-slate-400/80 bg-white py-2.5 shadow-2xs"
                style={{ fontFamily: 'system-ui, -apple-system, sans-serif' }}
              >
                <div className="flex items-center justify-center gap-2 px-2">
                  <Calendar className="h-4 w-4 shrink-0 text-[#1A3E86]" />
                  <div className="text-left leading-tight">
                    <p className="text-[10px] font-semibold text-slate-500">Test Date:</p>
                    <p className="text-xs font-extrabold text-[#0B1E4A]">{formattedDate}</p>
                  </div>
                </div>
                <div className="flex items-center justify-center gap-2 px-2">
                  <Clock className="h-4 w-4 shrink-0 text-[#1A3E86]" />
                  <div className="text-left leading-tight">
                    <p className="text-[10px] font-semibold text-slate-500">Duration:</p>
                    <p className="text-xs font-extrabold text-[#0B1E4A]">{durationMinutes} min</p>
                  </div>
                </div>
                <div className="flex items-center justify-center gap-2 px-2">
                  <Hourglass className="h-4 w-4 shrink-0 text-[#1A3E86]" />
                  <div className="text-left leading-tight">
                    <p className="text-[10px] font-semibold text-slate-500">Time Consumed:</p>
                    <p className="text-xs font-extrabold text-[#0B1E4A]">{consumedLabel}</p>
                  </div>
                </div>
                <div className="flex items-center justify-center gap-2 px-2">
                  <FileText className="h-4 w-4 shrink-0 text-[#1A3E86]" />
                  <div className="text-left leading-tight">
                    <p className="text-[10px] font-semibold text-slate-500">Test ID:</p>
                    <p className="text-xs font-extrabold text-[#0B1E4A] truncate max-w-[115px]">{testIdLabel}</p>
                  </div>
                </div>
                <div className="flex items-center justify-center gap-2 px-2">
                  <Trophy className="h-4 w-4 shrink-0 text-[#1A3E86]" />
                  <div className="text-left leading-tight">
                    <p className="text-[10px] font-semibold text-slate-500">Result:</p>
                    <p className="text-xs font-extrabold text-[#0B1E4A]">{percentage}%</p>
                  </div>
                </div>
              </div>

              {/* 5. SECTION-WISE SCORECARD */}
              <div className="mt-4 flex items-center justify-center gap-3">
                <div className="h-[1.5px] flex-1 max-w-[150px] bg-gradient-to-r from-transparent to-[#C4962E]" />
                <div
                  className="bg-gradient-to-r from-[#0F2C6B] via-[#1B4596] to-[#0F2C6B] px-7 py-1 text-center"
                  style={{ clipPath: 'polygon(0% 0%, 100% 0%, 95% 50%, 100% 100%, 0% 100%, 5% 50%)' }}
                >
                  <span className="text-xs font-bold tracking-wide text-white">
                    Section-wise Scorecard
                  </span>
                </div>
                <div className="h-[1.5px] flex-1 max-w-[150px] bg-gradient-to-l from-transparent to-[#C4962E]" />
              </div>

              <div
                className="mt-2.5 overflow-hidden rounded-lg border border-[#0E2457]"
                style={{ fontFamily: 'system-ui, -apple-system, sans-serif' }}
              >
                <table className="w-full border-collapse text-xs">
                  <thead>
                    <tr className="bg-[#0E2457] text-white">
                      <th className="px-3.5 py-2 text-left font-bold">Section</th>
                      <th className="px-2.5 py-2 text-center font-bold">Questions</th>
                      <th className="px-2.5 py-2 text-center font-bold">Correct</th>
                      <th className="px-2.5 py-2 text-center font-bold">Incorrect</th>
                      <th className="px-2.5 py-2 text-center font-bold">Unattempted</th>
                      <th className="px-2.5 py-2 text-center font-bold">Score</th>
                      <th className="px-2.5 py-2 text-center font-bold">Percentage</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-300 text-slate-900">
                    {displaySections.map((row) => (
                      <tr key={row.sectionName} className="bg-white even:bg-slate-50/60">
                        <td className="px-3.5 py-1.5 font-bold text-[#0B1E4A]" style={{ fontFamily: 'Georgia, serif' }}>
                          {row.sectionName}
                        </td>
                        <td className="px-2.5 py-1.5 text-center font-semibold">{row.questions}</td>
                        <td className="px-2.5 py-1.5 text-center font-semibold text-emerald-800">{row.correct}</td>
                        <td className="px-2.5 py-1.5 text-center font-semibold text-rose-700">{row.incorrect}</td>
                        <td className="px-2.5 py-1.5 text-center font-semibold text-slate-600">{row.unattempted}</td>
                        <td className="px-2.5 py-1.5 text-center font-bold">
                          {formatNumber(row.marksObtained)}/{formatNumber(row.maxMarks)}
                        </td>
                        <td className="px-2.5 py-1.5 text-center font-bold">{row.percentage}%</td>
                      </tr>
                    ))}
                    <tr className="bg-[#CFE4FA] font-extrabold text-[#0B1E4A]">
                      <td className="px-3.5 py-2 text-center" style={{ fontFamily: 'Georgia, serif' }}>
                        Total
                      </td>
                      <td className="px-2.5 py-2 text-center">{totalQuestions}</td>
                      <td className="px-2.5 py-2 text-center">{correctCount}</td>
                      <td className="px-2.5 py-2 text-center">{wrongCount}</td>
                      <td className="px-2.5 py-2 text-center">{skippedCount}</td>
                      <td className="px-2.5 py-2 text-center">
                        {formatNumber(marksObtained)}/{formatNumber(maxMarks)}
                      </td>
                      <td className="px-2.5 py-2 text-center">{percentage}%</td>
                    </tr>
                  </tbody>
                </table>
              </div>

              {/* 6. GOLD SUMMARY STRIP */}
              <div
                className="mt-3 flex flex-wrap items-center justify-around gap-2 rounded-xl border border-[#C4962E] bg-[#FFFDF4] px-4 py-2 text-xs font-bold text-[#0B1E4A]"
                style={{ fontFamily: 'system-ui, -apple-system, sans-serif' }}
              >
                <span className="inline-flex items-center gap-1.5">
                  <Target className="h-3.5 w-3.5 text-[#1A3E86]" />
                  Final Score: <strong>{formatNumber(marksObtained)}/{formatNumber(maxMarks)}</strong>
                </span>
                <span className="text-[#C4962E]">|</span>
                <span>
                  Percentage: <strong>{percentage}%</strong>
                </span>
                <span className="text-[#C4962E]">|</span>
                <span>
                  Accuracy: <strong>{accuracy}%</strong>
                </span>
                <span className="text-[#C4962E]">|</span>
                <span>
                  Scoring: <strong>+{formatNumber(marksPerQuestion)} correct, -{formatNumber(negativeMarks)} incorrect</strong>
                </span>
              </div>

              {/* 7. OFFICIAL 3-COLUMN SYMMETRIC FOOTER: VERIFICATION ID | DEAD-CENTER MCQCAST | DIRECTOR SIGNATURE + FAR-RIGHT SEAL */}
              <div className="mt-5 grid grid-cols-12 items-center gap-3 pt-1">
                {/* Left: Verification ID */}
                <div className="col-span-4 border-r border-[#C4962E]/70 pr-3 text-left">
                  <p className="text-[11px] italic text-slate-600">
                    Digitally verified academy assessment record.
                  </p>
                  <p
                    className="mt-1 text-xs font-extrabold text-[#0B1E4A]"
                    style={{ fontFamily: 'system-ui, -apple-system, sans-serif' }}
                  >
                    Certificate ID: <span className="font-mono">{certificateId}</span>
                  </p>
                  <p
                    className="mt-0.5 text-[10px] font-semibold text-slate-500"
                    style={{ fontFamily: 'system-ui, -apple-system, sans-serif' }}
                  >
                    Issued on {formattedDate}
                  </p>
                </div>

                {/* Center: Dead-Center Clean MCQCast Attribution (Zero Seal Overlap) */}
                <div
                  className="col-span-4 flex flex-col items-center justify-center border-r border-[#C4962E]/70 px-3 text-center"
                  style={{ fontFamily: 'system-ui, -apple-system, sans-serif' }}
                >
                  <div className="flex items-center justify-center gap-1.5">
                    <McqCastMarkSvg className="h-7 w-8 shrink-0" />
                    <span className="text-xl font-black tracking-tight text-[#0D2254]">MCQCast</span>
                  </div>
                  <div className="mt-1 flex items-center justify-center gap-1.5">
                    <span className="h-[1px] w-5 bg-[#C4962E]" />
                    <p className="text-[10px] font-bold text-slate-600 whitespace-nowrap">
                      Powered by ELTNOY Technology
                    </p>
                    <span className="h-[1px] w-5 bg-[#C4962E]" />
                  </div>
                </div>

                {/* Right: Auto Director Calligraphic Signature (left) + Far-Right Circular Academy Seal */}
                <div className="col-span-4 flex items-center justify-between gap-2.5 pl-3 pr-1">
                  <div className="flex min-w-0 flex-1 flex-col items-center justify-end text-center">
                    <div
                      className="-mb-2 flex items-center justify-center [&_svg]:h-11 [&_svg]:w-36 sm:[&_svg]:w-40"
                      dangerouslySetInnerHTML={{ __html: signatureSvgMarkup }}
                    />
                    <div className="w-full max-w-[176px] border-t border-[#0B1E4A] pt-1">
                      <p className="text-[10.5px] font-bold text-[#0B1E4A] whitespace-nowrap">
                        Authorized Signature (Director)
                      </p>
                      <p
                        className="text-[9.5px] font-semibold text-slate-600 truncate"
                        style={{ fontFamily: 'system-ui, -apple-system, sans-serif' }}
                      >
                        {resolvedDirector} · {academyName}
                      </p>
                    </div>
                  </div>
                  <div
                    className="shrink-0 [&_svg]:h-[78px] [&_svg]:w-[78px] sm:[&_svg]:h-[84px] sm:[&_svg]:w-[84px]"
                    dangerouslySetInnerHTML={{ __html: sealSvgMarkup }}
                  />
                </div>
              </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
