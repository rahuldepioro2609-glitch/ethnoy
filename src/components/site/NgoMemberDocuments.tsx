import React, { useMemo, useRef, useState } from 'react';
import {
  Award,
  Calendar,
  CheckCircle2,
  Download,
  FileText,
  Globe,
  Loader2,
  Mail,
  MapPin,
  Phone,
  Printer,
  ShieldCheck,
  User,
  Users,
} from 'lucide-react';
import { generateQrSvgMarkup } from '../../utils/qrCode';
import { DharmendraSignatureSvg, GrowIndiaSealSvg, NgoOfficialEmblems } from './NgoOfficialEmblems';
import {
  buildMemberVerifyUrl,
  formatCertificateId,
  formatMembershipDate,
  getMembershipCategory,
  NGO_CERTIFICATE_ADDRESS,
  NGO_CERTIFICATE_CIN,
  NGO_CERTIFICATE_LEGAL_LINE,
  type NgoMemberRecord,
} from '../../utils/ngoMembership';
import {
  downloadMemberCertificatePdf,
  downloadMemberIdCardPdf,
  downloadMembershipFormPdf,
} from '../../utils/ngoMemberPdf';

export interface NgoOrgPrintMeta {
  orgName: string;
  logoSrc: string;
  registrationNumber?: string;
  contactEmail?: string;
  contactPhone?: string;
  address?: string;
  website?: string;
  managerName?: string;
  managerDesignation?: string;
  tagline?: string;
  siteSlug: string;
}

interface NgoMemberDocumentsProps {
  member: NgoMemberRecord;
  org: NgoOrgPrintMeta;
  defaultView?: 'both' | 'certificate' | 'idcard';
  isPreview?: boolean;
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function buildStandalonePrintHtml(title: string, bodyHtml: string, landscape: boolean): string {
  const origin = typeof window !== 'undefined' && window.location?.origin ? window.location.origin : '';
  const baseTag = origin ? `<base href="${escapeHtml(origin)}/" />` : '';
  const parentStyles = typeof document !== 'undefined'
    ? Array.from(document.querySelectorAll('link[rel="stylesheet"], style'))
        .map((node) => node.outerHTML)
        .join('\n')
    : '';
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  ${baseTag}
  <title>${escapeHtml(title)}</title>
  ${parentStyles}
  <style>
    @page { size: ${landscape ? 'A4 landscape' : 'A4 portrait'}; margin: 10mm; }
    * { box-sizing: border-box; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
    body { margin: 0; padding: 16px; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; background: #f8fafc; display: flex; justify-content: center; }
    .print-wrap { width: 100%; max-width: ${landscape ? '1060px' : '820px'}; }
    @media print {
      body { background: #fff; padding: 0; }
      body::after { display: none !important; content: none !important; }
      .print-wrap, .print-wrap * { visibility: visible !important; }
    }
  </style>
</head>
<body>
  <div class="print-wrap">${bodyHtml}</div>
</body>
</html>`;
}

export const NgoMemberDocuments: React.FC<NgoMemberDocumentsProps> = ({
  member,
  org,
  defaultView = 'both',
  isPreview = false,
}) => {
  const certRef = useRef<HTMLDivElement | null>(null);
  const idCardRef = useRef<HTMLDivElement | null>(null);
  const [pdfBusy, setPdfBusy] = useState<'cert' | 'idcard' | 'form' | null>(null);

  const categoryConfig = useMemo(
    () => getMembershipCategory(member.category),
    [member.category],
  );
  const theme = categoryConfig.cardTheme;

  const verifyUrl = useMemo(
    () => buildMemberVerifyUrl(org.siteSlug || member.siteSlug || '', member.membershipCode),
    [org.siteSlug, member.siteSlug, member.membershipCode],
  );

  const qrSvg = useMemo(() => generateQrSvgMarkup(verifyUrl, 4), [verifyUrl]);
  const qrSvgSmall = useMemo(() => generateQrSvgMarkup(verifyUrl, 4), [verifyUrl]);

  const certificateId = useMemo(
    () => formatCertificateId(member.membershipCode, member.issuedAt),
    [member.membershipCode, member.issuedAt],
  );
  const issueDateText = formatMembershipDate(member.issuedAt);
  const validUptoText = member.isLifetime ? 'Lifetime' : formatMembershipDate(member.expiresAt);
  const dobText = member.dateOfBirth ? formatMembershipDate(member.dateOfBirth) : '—';
  const orgName = org.orgName || member.organizationName || 'Organization';
  const logoSrc = org.logoSrc || member.logoUrl || '/assets/grow-india-logo.svg';
  const regNo = org.registrationNumber || member.registrationNumber || 'Registered NGO';
  const email = org.contactEmail || member.contactEmail || '';
  const phone = org.contactPhone || member.contactPhone || '';
  const address = org.address || member.orgAddress || '';
  const website = org.website || member.orgWebsite || '';
  const isGrowIndia = /grow\s*india/i.test(orgName) || /growindia/i.test(org.siteSlug || member.siteSlug || '');
  const managerName = isGrowIndia ? 'Dharmendra Dhakad' : (org.managerName || member.managerName || orgName);
  const managerDesignation = isGrowIndia ? 'Director' : (org.managerDesignation || member.managerDesignation || 'Manager');
  const useDharmendraSig = isGrowIndia || /dharmendra\s+dhakad/i.test(managerName);
  const memberAddress = [member.address, member.city, member.state, member.pinCode].filter(Boolean).join(', ');
  const orgTagline = org.tagline || member.tagline || 'Education  |  Empowerment  |  Social Welfare';
  const sealUid = `seal-${member.membershipCode.replace(/[^A-Za-z0-9]/g, '')}`;

  const initials = member.applicantName
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() || '')
    .join('') || 'M';

  const openPrintWindow = (el: HTMLDivElement | null, title: string, landscape: boolean) => {
    if (!el || typeof window === 'undefined') return;
    const html = buildStandalonePrintHtml(title, el.outerHTML, landscape);
    const popup = window.open('', '_blank', 'width=1120,height=780');
    if (!popup) {
      window.print();
      return;
    }
    popup.document.open();
    popup.document.write(html);
    popup.document.close();
    popup.focus();
    window.setTimeout(() => {
      try {
        popup.focus();
        popup.print();
      } catch {
        // Ignore print cancellation
      }
    }, 450);
  };

  const downloadHtmlDocument = (el: HTMLDivElement | null, filename: string, title: string, landscape: boolean) => {
    if (!el || typeof window === 'undefined') return;
    const html = buildStandalonePrintHtml(title, el.outerHTML, landscape);
    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const showCert = defaultView === 'both' || defaultView === 'certificate';
  const showIdCard = defaultView === 'both' || defaultView === 'idcard';

  return (
    <div className="space-y-8">
      {/* MEMBERSHIP CERTIFICATE */}
      {showCert && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-base sm:text-lg font-extrabold text-[#0B2545] flex items-center gap-2">
                <Award className="w-5 h-5" style={{ color: theme.outerBorder }} />
                Official Membership Certificate
                <span
                  className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-extrabold border"
                  style={{
                    backgroundColor: theme.softBg,
                    borderColor: theme.outerBorder,
                    color: theme.accentText,
                  }}
                >
                  <span className="w-2.5 h-2.5 rounded-full inline-block" style={{ backgroundColor: theme.dotHex }} />
                  {theme.colorLabel} ({theme.colorLabelHi}) Border
                </span>
              </h3>
              <p className="text-xs text-slate-600">
                Certificate ID <span className="font-mono font-bold" style={{ color: theme.accentText }}>{certificateId}</span> • Membership No. <span className="font-mono font-bold" style={{ color: theme.accentText }}>{member.membershipCode}</span> • {member.categoryLabel} ({categoryConfig.feeDisplay})
              </p>
            </div>
            {isPreview ? (
              <span
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-extrabold"
                style={{ backgroundColor: theme.pillBg, color: theme.pillText }}
              >
                Live Colour Preview • {theme.colorLabel} ({theme.colorLabelHi})
              </span>
            ) : (
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => openPrintWindow(certRef.current, `Membership-Certificate-${member.membershipCode}`, true)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-extrabold shadow-sm transition-opacity hover:opacity-90"
                  style={{ backgroundColor: theme.pillBg, color: theme.pillText }}
                >
                  <Printer className="w-3.5 h-3.5" /> Print / Save PDF
                </button>
                <button
                  type="button"
                  disabled={pdfBusy !== null}
                  onClick={async () => {
                    setPdfBusy('cert');
                    try { await downloadMemberCertificatePdf(member, org); } finally { setPdfBusy(null); }
                  }}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0B2545] hover:bg-[#133560] text-white text-xs font-extrabold shadow-sm transition-colors disabled:opacity-60 cursor-pointer"
                >
                  {pdfBusy === 'cert' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />}
                  Download Certificate (PDF)
                </button>
                <button
                  type="button"
                  disabled={pdfBusy !== null}
                  onClick={async () => {
                    setPdfBusy('form');
                    try { await downloadMembershipFormPdf(member, org); } finally { setPdfBusy(null); }
                  }}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#087A35] hover:bg-[#06622A] text-white text-xs font-extrabold shadow-sm transition-colors disabled:opacity-60 cursor-pointer"
                >
                  {pdfBusy === 'form' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <FileText className="w-3.5 h-3.5" />}
                  Download Form (PDF)
                </button>
              </div>
            )}
          </div>

          <div className="overflow-x-auto pb-2">
            <div
              ref={certRef}
              className="min-w-[820px] max-w-[1000px] mx-auto relative rounded-2xl p-2 shadow-xl overflow-hidden transition-all"
              style={{
                border: `8px solid ${theme.outerBorder}`,
                backgroundColor: theme.softBg,
                boxShadow: `0 14px 32px -10px ${theme.outerBorder}55`,
              }}
            >
              <div
                className="rounded-xl bg-white/95 px-7 py-6 relative overflow-hidden"
                style={{
                  border: `3px solid ${theme.innerBorder}`,
                  backgroundImage: `radial-gradient(circle at top left, ${theme.outerBorder}16 0%, transparent 32%), radial-gradient(circle at bottom right, ${theme.innerBorder}24 0%, transparent 36%)`,
                }}
              >
                {/* Top Institutional Header */}
                <div className="flex items-center justify-between gap-4 border-b border-slate-200 pb-3">
                  <NgoOfficialEmblems variant="certificate-left" />

                  <div className="flex-1 text-center">
                    <div className="flex items-center justify-center gap-3">
                      <img src={logoSrc} alt={orgName} onError={(e) => { const img = e.currentTarget as HTMLImageElement; if (!img.src.endsWith('/assets/grow-india-logo.svg')) img.src = '/assets/grow-india-logo.svg'; }} className="w-14 h-14 object-contain rounded-lg bg-white p-0.5 shrink-0" />
                      <div className="text-center">
                        <h2
                          className="text-xl sm:text-2xl font-black tracking-tight leading-tight"
                          style={{ color: theme.outerBorder }}
                        >
                          {orgName.toUpperCase()}
                        </h2>
                        <p className="text-[10px] font-bold mt-0.5" style={{ color: theme.accentText }}>
                          {orgTagline}
                        </p>
                      </div>
                    </div>
                    <p className="text-[10px] font-bold text-[#0C2352] leading-snug max-w-xl mx-auto mt-1.5">
                      {NGO_CERTIFICATE_LEGAL_LINE}
                    </p>
                    <div className="mt-1 flex items-center justify-center gap-2 flex-wrap">
                      <span className="inline-block px-5 py-0.5 rounded-full bg-[#0C2352] text-[#FDE047] font-mono text-[11px] font-black tracking-wider shadow-xs">
                        CIN : {/^U\d+/.test(regNo) ? regNo : NGO_CERTIFICATE_CIN}
                      </span>
                      <span
                        className="inline-block px-3.5 py-0.5 rounded-full text-[10px] font-bold tracking-wide shadow-xs"
                        style={{ backgroundColor: theme.pillBg, color: theme.pillText }}
                      >
                        A Registered Non-Profit Organization
                      </span>
                    </div>
                  </div>

                  <NgoOfficialEmblems variant="certificate-right" />
                </div>

                {/* Top Certificate ID (Left) & Issue Date (Right) Strip + Accreditation Line */}
                <div className="flex items-center justify-between gap-4 mt-2 text-[11px]">
                  <div className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-slate-50/90 px-2.5 py-1">
                    <span className="font-bold text-slate-600">Certificate ID:</span>
                    <span className="font-mono font-extrabold tracking-tight" style={{ color: theme.outerBorder }}>
                      {certificateId}
                    </span>
                  </div>
                  <p className="text-[10.5px] font-semibold text-slate-700 text-center">
                    12A &nbsp;|&nbsp; 80G &nbsp;|&nbsp; MSME Registered &nbsp;|&nbsp; NITI Aayog (NGO Darpan)
                  </p>
                  <div className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-slate-50/90 px-2.5 py-1">
                    <span className="font-bold text-slate-600">Issue Date:</span>
                    <span className="font-extrabold text-[#0B2545]">{issueDateText}</span>
                  </div>
                </div>

                {/* Ribbon Title */}
                <div className="flex justify-center mt-4">
                  <div
                    className="px-10 py-2 rounded-full shadow-md"
                    style={{
                      background: theme.headerGradient,
                      border: `2px solid ${theme.innerBorder}`,
                    }}
                  >
                    <h3
                      className="text-2xl sm:text-3xl font-serif italic font-bold tracking-wide"
                      style={{ color: theme.pillText }}
                    >
                      Membership Certificate
                    </h3>
                  </div>
                </div>

                {/* Center Body with Member Photo (Left) + Member Name & Details (Center) + QR Box (Right) */}
                <div className="grid grid-cols-12 items-center gap-4 mt-5">
                  {/* Left Member Photo + Tier Badge */}
                  <div className="col-span-2 flex flex-col items-center">
                    <div
                      className="w-24 h-28 rounded-xl bg-slate-100 overflow-hidden shadow-md flex items-center justify-center"
                      style={{ border: `3px solid ${theme.photoBorder}` }}
                    >
                      {member.photoDataUrl ? (
                        <img loading="lazy" src={member.photoDataUrl} alt={member.applicantName} className="w-full h-full object-cover" />
                      ) : (
                        <div
                          className="w-full h-full flex flex-col items-center justify-center"
                          style={{ background: theme.headerGradient }}
                        >
                          <span className="text-2xl font-black" style={{ color: theme.pillText }}>{initials}</span>
                          <span className="text-[9px] uppercase tracking-wider opacity-85 mt-0.5" style={{ color: theme.pillText }}>
                            {categoryConfig.shortLabel}
                          </span>
                        </div>
                      )}
                    </div>
                    <span
                      className="mt-1.5 px-2.5 py-0.5 rounded-full text-[9px] font-extrabold uppercase tracking-wide shadow-xs"
                      style={{ backgroundColor: theme.pillBg, color: theme.pillText }}
                    >
                      {categoryConfig.shortLabel} Member
                    </span>
                  </div>

                  {/* Center Certification Text */}
                  <div className="col-span-7 text-center px-2">
                    <p className="text-sm font-serif italic text-slate-700">This is to Certify that</p>
                    <p
                      className="mt-1 text-3xl sm:text-4xl font-serif italic font-bold text-[#0B2545] pb-1 inline-block px-6"
                      style={{ borderBottom: `2px solid ${theme.innerBorder}` }}
                    >
                      {member.applicantName}
                    </p>
                    {member.fatherName && (
                      <p className="mt-1 text-xs font-semibold text-slate-600">
                        S/o / D/o / W/o <span className="font-bold text-[#0B2545]">{member.fatherName}</span>
                      </p>
                    )}
                    <p className="mt-2.5 text-xs sm:text-sm text-slate-700 leading-relaxed max-w-xl mx-auto">
                      has been enrolled as a{' '}
                      <span className="font-bold" style={{ color: theme.accentText }}>
                        {member.categoryLabel}
                      </span>{' '}
                      of <span className="font-extrabold text-[#0B2545]">{orgName}</span> and is hereby recognized for his/her commitment to the mission of education, empowerment and social welfare for a better and inclusive India.
                    </p>
                  </div>

                  {/* Right QR Verification Box */}
                  <div className="col-span-3 flex flex-col items-center">
                    <div
                      className="rounded-xl bg-white p-2.5 shadow-sm flex flex-col items-center"
                      style={{ border: `2px solid ${theme.outerBorder}` }}
                    >
                      <div
                        className="w-[136px] h-[136px] [&>svg]:w-full [&>svg]:h-full"
                        dangerouslySetInnerHTML={{ __html: qrSvg }}
                      />
                      <p className="text-[10px] font-bold text-slate-600 mt-1.5">Member ID</p>
                      <span
                        className="mt-0.5 px-2.5 py-0.5 rounded-full font-mono text-[10px] font-extrabold"
                        style={{ backgroundColor: theme.pillBg, color: theme.pillText }}
                      >
                        {member.membershipCode}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Bottom Details + Automatic NGO Seal + Creator Signature */}
                <div className="grid grid-cols-12 items-end gap-4 mt-5 pt-2">
                  <div className="col-span-5 space-y-1 text-xs">
                    <div className="flex items-center gap-2">
                      <Award className="w-4 h-4 shrink-0" style={{ color: theme.outerBorder }} />
                      <span className="w-28 font-bold text-slate-600">Certificate ID</span>
                      <span className="font-extrabold font-mono" style={{ color: theme.outerBorder }}>: {certificateId}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <ShieldCheck className="w-4 h-4 shrink-0" style={{ color: theme.outerBorder }} />
                      <span className="w-28 font-bold text-slate-600">Membership No.</span>
                      <span className="font-extrabold font-mono text-[#0B2545]">: {member.membershipCode}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <Calendar className="w-4 h-4 shrink-0" style={{ color: theme.outerBorder }} />
                      <span className="w-28 font-bold text-slate-600">Date of Issue</span>
                      <span className="font-extrabold text-[#0B2545]">: {issueDateText}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <Calendar className="w-4 h-4 shrink-0" style={{ color: theme.outerBorder }} />
                      <span className="w-28 font-bold text-slate-600">Valid Upto</span>
                      <span className="font-extrabold" style={{ color: theme.accentText }}>: {validUptoText}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <User className="w-4 h-4 shrink-0" style={{ color: theme.outerBorder }} />
                      <span className="w-28 font-bold text-slate-600">Member Type</span>
                      <span className="font-extrabold text-[#0B2545]">: {member.categoryLabel}</span>
                    </div>
                    {(member.dateOfBirth || member.city || member.state) && (
                      <div className="flex items-center gap-2">
                        <MapPin className="w-4 h-4 shrink-0" style={{ color: theme.outerBorder }} />
                        <span className="w-28 font-bold text-slate-600">DOB / Location</span>
                        <span className="font-bold text-[#0B2545] truncate">
                          : {[member.dateOfBirth ? dobText : '', [member.city, member.state].filter(Boolean).join(', ')].filter(Boolean).join(' • ')}
                        </span>
                      </div>
                    )}
                  </div>

                  {/* Center Automatic Round Official Seal with NGO Name & Logo */}
                  <div className="col-span-3 flex justify-center">
                    <div className="relative w-28 h-28 flex items-center justify-center">
                      <svg viewBox="0 0 120 120" className="w-full h-full">
                        <defs>
                          <path id={`${sealUid}-top`} d="M 16,60 A 44,44 0 1,1 104,60" />
                          <path id={`${sealUid}-bot`} d="M 104,60 A 44,44 0 1,1 16,60" />
                        </defs>
                        <circle cx="60" cy="60" r="56" fill={theme.softBg} stroke={theme.outerBorder} strokeWidth="2.5" />
                        <circle cx="60" cy="60" r="51" fill="none" stroke={theme.outerBorder} strokeWidth="1" strokeDasharray="3 2" />
                        <circle cx="60" cy="60" r="31" fill="#ffffff" stroke={theme.innerBorder} strokeWidth="1.2" />
                        <text fill={theme.accentText} fontSize="7.5" fontWeight="900" letterSpacing="0.8">
                          <textPath href={`#${sealUid}-top`} startOffset="50%" textAnchor="middle">
                            {orgName.toUpperCase().slice(0, 26)}
                          </textPath>
                        </text>
                        <text fill={theme.accentText} fontSize="6.5" fontWeight="800" letterSpacing="0.7">
                          <textPath href={`#${sealUid}-bot`} startOffset="50%" textAnchor="middle">
                            {`OFFICIAL SEAL • ${categoryConfig.shortLabel.toUpperCase()}`}
                          </textPath>
                        </text>
                      </svg>
                      <img
                        src={logoSrc}
                        alt={`${orgName} Seal`}
                        onError={(e) => { const img = e.currentTarget as HTMLImageElement; if (!img.src.endsWith('/assets/grow-india-logo.svg')) img.src = '/assets/grow-india-logo.svg'; }}
                        className="absolute w-10 h-10 object-contain rounded-full bg-white p-0.5"
                      />
                    </div>
                  </div>

                  {/* Right Authorized Signature (Institute Creator) */}
                  <div className="col-span-4 text-center">
                    {useDharmendraSig ? (
                      <DharmendraSignatureSvg className="w-40 h-12 mx-auto -mb-1" />
                    ) : (
                      <p className="font-serif italic text-2xl text-[#1E3A8A] leading-none select-none">
                        {managerName.split(' ')[0]}
                      </p>
                    )}
                    <div className="mx-auto mt-1 w-48 border-t border-slate-400 pt-1">
                      <p className="text-sm font-extrabold text-[#0B2545]">{managerName}</p>
                      <p className="text-xs font-semibold text-slate-600">{managerDesignation}</p>
                      <p className="text-[10px] font-extrabold uppercase tracking-wider text-[#0B2545] mt-0.5">Authorised Signatory</p>
                    </div>
                  </div>
                </div>

                {/* Footer Slogan Bar + Registered Office Address */}
                <div className="mt-4 flex flex-col items-center gap-1.5">
                  <div
                    className="px-8 py-1.5 rounded-full text-xs font-serif font-semibold tracking-wide shadow-xs"
                    style={{
                      background: theme.headerGradient,
                      border: `1.5px solid ${theme.innerBorder}`,
                      color: theme.pillText,
                    }}
                  >
                    Together for an Educated, Empowered and Inclusive India
                  </div>
                  <p className="flex items-center justify-center gap-1.5 text-[10.5px] font-bold text-slate-700 text-center">
                    <MapPin className="w-3.5 h-3.5 shrink-0" style={{ color: theme.outerBorder }} />
                    <span>Registered Office: {NGO_CERTIFICATE_ADDRESS}</span>
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MEMBER ID CARD (FRONT & BACK) */}
      {showIdCard && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-base sm:text-lg font-extrabold text-[#0B2545] flex items-center gap-2">
                <Users className="w-5 h-5" style={{ color: theme.outerBorder }} />
                Official Member ID Card (Front &amp; Back)
                <span
                  className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-extrabold border"
                  style={{
                    backgroundColor: theme.softBg,
                    borderColor: theme.outerBorder,
                    color: theme.accentText,
                  }}
                >
                  <span className="w-2.5 h-2.5 rounded-full inline-block" style={{ backgroundColor: theme.dotHex }} />
                  {theme.colorLabel} Card
                </span>
              </h3>
              <p className="text-xs text-slate-600">
                Same Membership No. <span className="font-mono font-bold" style={{ color: theme.accentText }}>{member.membershipCode}</span> &amp; Scannable Verification QR
              </p>
            </div>
            {isPreview ? (
              <span
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-extrabold"
                style={{ backgroundColor: theme.pillBg, color: theme.pillText }}
              >
                Live Colour Preview • {theme.colorLabel} ({theme.colorLabelHi})
              </span>
            ) : (
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => openPrintWindow(idCardRef.current, `Member-ID-Card-${member.membershipCode}`, false)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-extrabold shadow-sm transition-opacity hover:opacity-90"
                  style={{ backgroundColor: theme.pillBg, color: theme.pillText }}
                >
                  <Printer className="w-3.5 h-3.5" /> Print / Save PDF ID Card
                </button>
                <button
                  type="button"
                  disabled={pdfBusy !== null}
                  onClick={async () => {
                    setPdfBusy('idcard');
                    try { await downloadMemberIdCardPdf(member, org); } finally { setPdfBusy(null); }
                  }}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0B2545] hover:bg-[#133560] text-white text-xs font-extrabold shadow-sm transition-colors disabled:opacity-60 cursor-pointer"
                >
                  {pdfBusy === 'idcard' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />}
                  Download ID Card (PDF)
                </button>
              </div>
            )}
          </div>

          <div ref={idCardRef} className="grid md:grid-cols-2 gap-6 max-w-4xl mx-auto">
            {/* ID CARD FRONT */}
            <div
              className="relative rounded-3xl bg-white shadow-xl overflow-hidden flex flex-col transition-all"
              style={{
                border: `5px solid ${theme.outerBorder}`,
                boxShadow: `0 12px 28px -8px ${theme.outerBorder}55`,
              }}
            >
              {/* Centered Official Logo Watermark (Front) */}
              <div className="pointer-events-none select-none absolute inset-0 flex items-center justify-center z-0 overflow-hidden">
                <img
                  src={logoSrc}
                  alt=""
                  aria-hidden="true"
                  onError={(e) => { const img = e.currentTarget as HTMLImageElement; if (!img.src.endsWith('/assets/grow-india-logo.svg')) img.src = '/assets/grow-india-logo.svg'; }}
                  className="w-64 h-64 object-contain opacity-[0.08]"
                />
              </div>

              <div className="relative z-10 h-4" style={{ background: theme.headerGradient }} />
              <div className="relative z-10 h-1" style={{ backgroundColor: theme.innerBorder }} />
              <div className="relative z-10 px-5 pt-4 pb-3 text-center">
                <div className="flex items-center justify-center gap-2.5">
                  <img src={logoSrc} alt={orgName} onError={(e) => { const img = e.currentTarget as HTMLImageElement; if (!img.src.endsWith('/assets/grow-india-logo.svg')) img.src = '/assets/grow-india-logo.svg'; }} className="w-11 h-11 object-contain rounded-md bg-white p-0.5" />
                  <div className="text-left">
                    <p className="text-base sm:text-lg font-black leading-tight" style={{ color: theme.outerBorder }}>
                      {orgName.toUpperCase()}
                    </p>
                    <p className="text-[9px] font-bold text-[#0B2545] mt-0.5">
                      Reg. No.: {regNo}
                    </p>
                  </div>
                </div>
                <div className="mt-2">
                  <span
                    className="inline-block px-3.5 py-0.5 rounded-full text-[10px] font-bold"
                    style={{ backgroundColor: theme.pillBg, color: theme.pillText }}
                  >
                    A Registered Non-Profit Organization
                  </span>
                </div>
                <NgoOfficialEmblems variant="idcard" />

                <div className="mt-3">
                  <span
                    className="inline-block px-7 py-1 rounded-full text-sm font-black tracking-wider shadow-xs"
                    style={{
                      background: theme.headerGradient,
                      border: `2px solid ${theme.innerBorder}`,
                      color: theme.pillText,
                    }}
                  >
                    MEMBER ID CARD
                  </span>
                </div>
              </div>

              {/* Centered Member Photo (QR moved exclusively to Back Side) */}
              <div className="relative z-10 px-5 py-2 flex flex-col items-center justify-center">
                <div
                  className="w-32 h-36 rounded-2xl bg-slate-100 overflow-hidden shadow-md flex items-center justify-center shrink-0"
                  style={{ border: `3.5px solid ${theme.photoBorder}` }}
                >
                  {member.photoDataUrl ? (
                    <img loading="lazy" src={member.photoDataUrl} alt={member.applicantName} className="w-full h-full object-cover" />
                  ) : (
                    <div
                      className="w-full h-full text-white flex flex-col items-center justify-center"
                      style={{ background: theme.headerGradient }}
                    >
                      <span className="text-3xl font-black" style={{ color: theme.pillText }}>{initials}</span>
                      <span className="text-[9px] uppercase tracking-wider opacity-85 mt-1">
                        {categoryConfig.shortLabel}
                      </span>
                    </div>
                  )}
                </div>
              </div>

              {/* Member Name & Category Pill */}
              <div className="relative z-10 px-5 text-center mt-1.5">
                <h4 className="text-xl font-black text-[#0B2545]">{member.applicantName}</h4>
                <div className="mt-1 flex items-center justify-center gap-2 flex-wrap">
                  <span
                    className="inline-block px-4 py-0.5 rounded-full text-xs font-bold"
                    style={{
                      backgroundColor: theme.pillBg,
                      color: theme.pillText,
                      border: `1.5px solid ${theme.innerBorder}`,
                    }}
                  >
                    {member.categoryLabel}
                  </span>
                  <span
                    className="inline-block px-3 py-0.5 rounded-full font-mono text-[11px] font-extrabold bg-white/90"
                    style={{
                      color: theme.accentText,
                      border: `1.5px solid ${theme.outerBorder}`,
                    }}
                  >
                    ID: {member.membershipCode}
                  </span>
                </div>
              </div>

              {/* Member Details, Address, Official Seal & Digital Signature */}
              <div className="relative z-10 px-4 pt-3 pb-4 grid grid-cols-12 items-end gap-2 text-[11px] flex-1">
                <div className="col-span-7 space-y-1">
                  <div className="flex">
                    <span className="w-24 shrink-0 font-bold text-slate-600">Membership No.</span>
                    <span className="font-extrabold font-mono text-[#0B2545]">: {member.membershipCode}</span>
                  </div>
                  <div className="flex">
                    <span className="w-24 shrink-0 font-bold text-slate-600">Date of Issue</span>
                    <span className="font-extrabold text-[#0B2545]">: {issueDateText}</span>
                  </div>
                  <div className="flex">
                    <span className="w-24 shrink-0 font-bold text-slate-600">Valid Upto</span>
                    <span className="font-extrabold" style={{ color: theme.accentText }}>: {validUptoText}</span>
                  </div>
                  <div className="flex">
                    <span className="w-24 shrink-0 font-bold text-slate-600">Date of Birth</span>
                    <span className="font-extrabold text-[#0B2545]">: {dobText}</span>
                  </div>
                  <div className="flex">
                    <span className="w-24 shrink-0 font-bold text-slate-600">Member Type</span>
                    <span className="font-extrabold text-[#0B2545]">: {member.categoryLabel}</span>
                  </div>
                  {member.bloodGroup && (
                    <div className="flex">
                      <span className="w-24 shrink-0 font-bold text-slate-600">Blood Group</span>
                      <span className="font-extrabold text-rose-700">: {member.bloodGroup}</span>
                    </div>
                  )}
                  <div className="flex items-start">
                    <span className="w-24 shrink-0 font-bold text-slate-600">Address</span>
                    <span className="font-bold text-[#0B2545] leading-snug break-words">: {memberAddress || '—'}</span>
                  </div>
                </div>
                <div className="col-span-5 flex flex-col items-center justify-end text-center">
                  <GrowIndiaSealSvg
                    orgName={isGrowIndia ? 'GROW INDIA' : orgName}
                    uid={`${sealUid}-card`}
                    className="w-16 h-16 shrink-0"
                  />
                  {useDharmendraSig ? (
                    <DharmendraSignatureSvg className="w-28 h-9 -mt-2 relative z-10" />
                  ) : (
                    <p className="font-serif italic text-lg text-[#1E3A8A] leading-none -mt-1 relative z-10">
                      {managerName.split(' ')[0]}
                    </p>
                  )}
                  <div className="w-full border-t border-slate-400 mt-0.5 pt-0.5">
                    <p className="text-[10px] font-extrabold text-[#0B2545] leading-tight">{managerName}</p>
                    <p className="text-[9px] font-semibold text-slate-600 leading-tight">{managerDesignation}</p>
                    <p className="text-[8.5px] font-extrabold uppercase tracking-wide text-[#0B2545] leading-tight mt-0.5">Authorised Signatory</p>
                  </div>
                </div>
              </div>

              <div className="relative z-10 h-1" style={{ backgroundColor: theme.innerBorder }} />
              <div className="relative z-10 h-3.5" style={{ background: theme.headerGradient }} />
            </div>

            {/* ID CARD BACK */}
            <div
              className="relative rounded-3xl bg-white shadow-xl overflow-hidden flex flex-col transition-all"
              style={{
                border: `5px solid ${theme.outerBorder}`,
                boxShadow: `0 12px 28px -8px ${theme.outerBorder}55`,
              }}
            >
              {/* Centered Official Logo Watermark (Back) */}
              <div className="pointer-events-none select-none absolute inset-0 flex items-center justify-center z-0 overflow-hidden">
                <img
                  src={logoSrc}
                  alt=""
                  aria-hidden="true"
                  onError={(e) => { const img = e.currentTarget as HTMLImageElement; if (!img.src.endsWith('/assets/grow-india-logo.svg')) img.src = '/assets/grow-india-logo.svg'; }}
                  className="w-64 h-64 object-contain opacity-[0.08]"
                />
              </div>

              <div className="relative z-10 h-4" style={{ background: theme.headerGradient }} />
              <div className="relative z-10 h-1" style={{ backgroundColor: theme.innerBorder }} />
              <div className="relative z-10 px-5 pt-4 pb-3 text-center">
                <div className="flex items-center justify-center gap-2.5">
                  <img src={logoSrc} alt={orgName} onError={(e) => { const img = e.currentTarget as HTMLImageElement; if (!img.src.endsWith('/assets/grow-india-logo.svg')) img.src = '/assets/grow-india-logo.svg'; }} className="w-10 h-10 object-contain rounded-md bg-white p-0.5" />
                  <div className="text-left">
                    <p className="text-base sm:text-lg font-black leading-tight" style={{ color: theme.outerBorder }}>
                      {orgName.toUpperCase()}
                    </p>
                    <p className="text-[9px] font-bold text-[#0B2545] mt-0.5">
                      Reg. No.: {regNo}
                    </p>
                  </div>
                </div>

                <div className="mt-4">
                  <span
                    className="inline-block px-7 py-1 rounded-full text-sm font-extrabold"
                    style={{
                      background: theme.headerGradient,
                      border: `2px solid ${theme.innerBorder}`,
                      color: theme.pillText,
                    }}
                  >
                    Member Guidelines
                  </span>
                </div>
              </div>

              {/* Guidelines Box */}
              <div
                className="relative z-10 mx-5 rounded-2xl p-4 space-y-2.5 text-xs text-slate-700"
                style={{ backgroundColor: `${theme.softBg}CC`, border: `1px solid ${theme.innerBorder}` }}
              >
                {[
                  `This card identifies you as a registered ${member.categoryLabel} of ${orgName}.`,
                  'The card is non-transferable and must be used only by the registered member.',
                  'Please inform the foundation in case of loss or changes in your details.',
                  'As a member, you are encouraged to participate in foundation programs, campaigns and social initiatives.',
                ].map((line) => (
                  <div key={line} className="flex items-start gap-2">
                    <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" style={{ color: theme.outerBorder }} />
                    <span className="leading-snug font-medium">{line}</span>
                  </div>
                ))}
              </div>

              {/* Contact Info + Scan & Verify QR */}
              <div className="relative z-10 mx-5 mt-4 rounded-2xl border border-slate-200 bg-white/80 p-3.5 flex items-center justify-between gap-3 flex-1">
                <div className="space-y-1.5 text-[11px] font-semibold text-slate-700">
                  <p className="flex items-center gap-1.5">
                    <Mail className="w-3.5 h-3.5 shrink-0" style={{ color: theme.outerBorder }} />
                    <span className="break-all">{email}</span>
                  </p>
                  <p className="flex items-center gap-1.5">
                    <Globe className="w-3.5 h-3.5 shrink-0" style={{ color: theme.outerBorder }} />
                    <span className="break-all">{website}</span>
                  </p>
                  <p className="flex items-center gap-1.5">
                    <Phone className="w-3.5 h-3.5 shrink-0" style={{ color: theme.outerBorder }} />
                    <span>{phone}</span>
                  </p>
                  <p className="flex items-start gap-1.5">
                    <MapPin className="w-3.5 h-3.5 shrink-0 mt-0.5" style={{ color: theme.outerBorder }} />
                    <span>{address}</span>
                  </p>
                </div>

                <div className="flex flex-col items-center shrink-0 border-l border-slate-200 pl-3">
                  <div
                    className="w-[128px] h-[128px] p-1.5 rounded-xl bg-white [&>svg]:w-full [&>svg]:h-full"
                    style={{ border: `2px solid ${theme.outerBorder}` }}
                    dangerouslySetInnerHTML={{ __html: qrSvgSmall }}
                  />
                  <p className="text-[10px] font-extrabold text-[#0B2545] text-center mt-1 leading-tight">
                    Scan &amp; Verify<br />Membership
                  </p>
                </div>
              </div>

              {/* Tier-Colored Footer */}
              <div className="relative z-10 mt-4 px-4 py-3 text-center" style={{ background: theme.headerGradient }}>
                <p className="text-xs font-serif italic font-bold" style={{ color: theme.pillText }}>
                  Together for an Educated, Empowered and Inclusive India
                </p>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
