import React, { useMemo, useRef } from 'react';
import {
  Award,
  Calendar,
  CheckCircle2,
  Download,
  Globe,
  Mail,
  MapPin,
  Phone,
  Printer,
  ShieldCheck,
  User,
  Users,
} from 'lucide-react';
import { generateQrSvgMarkup } from '../../utils/qrCode';
import {
  buildMemberVerifyUrl,
  formatMembershipDate,
  type NgoMemberRecord,
} from '../../utils/ngoMembership';

export interface NgoOrgPrintMeta {
  orgName: string;
  logoSrc: string;
  registrationNumber?: string;
  contactEmail?: string;
  contactPhone?: string;
  address?: string;
  website?: string;
  managerName?: string;
  siteSlug: string;
}

interface NgoMemberDocumentsProps {
  member: NgoMemberRecord;
  org: NgoOrgPrintMeta;
  defaultView?: 'both' | 'certificate' | 'idcard';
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
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>${escapeHtml(title)}</title>
  <style>
    @page { size: ${landscape ? 'A4 landscape' : 'A4 portrait'}; margin: 10mm; }
    * { box-sizing: border-box; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
    body { margin: 0; padding: 16px; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; background: #f8fafc; display: flex; justify-content: center; }
    .print-wrap { width: 100%; max-width: ${landscape ? '1060px' : '820px'}; }
    @media print { body { background: #fff; padding: 0; } }
  </style>
  <script src="https://cdn.tailwindcss.com"></script>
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
}) => {
  const certRef = useRef<HTMLDivElement | null>(null);
  const idCardRef = useRef<HTMLDivElement | null>(null);

  const verifyUrl = useMemo(
    () => buildMemberVerifyUrl(org.siteSlug, member.membershipCode),
    [org.siteSlug, member.membershipCode],
  );

  const qrSvg = useMemo(() => generateQrSvgMarkup(verifyUrl, 120), [verifyUrl]);
  const qrSvgSmall = useMemo(() => generateQrSvgMarkup(verifyUrl, 86), [verifyUrl]);

  const issueDateText = formatMembershipDate(member.issuedAt);
  const validUptoText = member.isLifetime ? 'Lifetime' : formatMembershipDate(member.expiresAt);
  const dobText = member.dateOfBirth ? formatMembershipDate(member.dateOfBirth) : '—';
  const orgName = org.orgName || member.organizationName || 'GROW INDIA';
  const regNo = org.registrationNumber || member.registrationNumber || 'GIESWF/2026/000467';
  const email = org.contactEmail || member.contactEmail || 'growindia.ngo@gmail.com';
  const phone = org.contactPhone || member.contactPhone || '+91 8086218065';
  const address = org.address || member.orgAddress || 'Gwalior, Madhya Pradesh, India';
  const website = org.website || member.orgWebsite || 'www.growindiango.org';
  const managerName = org.managerName || member.managerName || 'Dharmendra Dhakar';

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
    if (!popup) return;
    popup.document.open();
    popup.document.write(html);
    popup.document.close();
    popup.onload = () => {
      window.setTimeout(() => {
        popup.focus();
        popup.print();
      }, 450);
    };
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
                <Award className="w-5 h-5 text-[#087A35]" />
                Official Membership Certificate
              </h3>
              <p className="text-xs text-slate-600">
                Membership No. <span className="font-mono font-bold text-[#087A35]">{member.membershipCode}</span> • Scan QR to verify on organization portal
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => openPrintWindow(certRef.current, `Membership-Certificate-${member.membershipCode}`, true)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#087A35] hover:bg-[#06632B] text-white text-xs font-extrabold shadow-sm transition-colors"
              >
                <Printer className="w-3.5 h-3.5" /> Print / Save PDF
              </button>
              <button
                type="button"
                onClick={() =>
                  downloadHtmlDocument(
                    certRef.current,
                    `Membership-Certificate-${member.membershipCode}.html`,
                    `Membership Certificate - ${member.applicantName}`,
                    true,
                  )
                }
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0B2545] hover:bg-[#133560] text-white text-xs font-extrabold shadow-sm transition-colors"
              >
                <Download className="w-3.5 h-3.5" /> Download Certificate
              </button>
            </div>
          </div>

          <div className="overflow-x-auto pb-2">
            <div
              ref={certRef}
              className="min-w-[820px] max-w-[1000px] mx-auto relative rounded-2xl border-[6px] border-[#0D6E2E] bg-gradient-to-b from-[#FFFFFF] via-[#FCFDF9] to-[#F4FAF5] p-1.5 shadow-xl overflow-hidden"
            >
              <div className="rounded-xl border-2 border-[#D4AF37] bg-white/95 px-7 py-6 relative overflow-hidden">
                {/* Decorative corner accents */}
                <div className="pointer-events-none absolute top-0 left-0 w-24 h-24 bg-gradient-to-br from-[#0D6E2E]/15 to-transparent" />
                <div className="pointer-events-none absolute top-0 right-0 w-24 h-24 bg-gradient-to-bl from-[#D4AF37]/20 to-transparent" />

                {/* Top Institutional Header */}
                <div className="flex items-center justify-between gap-4 border-b border-emerald-100 pb-3">
                  <div className="text-center text-[10px] font-bold text-slate-700 leading-tight px-2">
                    <p className="text-xs font-extrabold text-[#0B2545]">भारत सरकार</p>
                    <p>Government of India</p>
                  </div>

                  <div className="flex items-center gap-3">
                    <img
                      src={org.logoSrc}
                      alt={orgName}
                      className="w-12 h-12 object-contain"
                    />
                    <div className="text-center">
                      <h2 className="text-2xl font-black tracking-tight text-[#0D6E2E] leading-none">
                        {orgName.toUpperCase()}
                      </h2>
                      <p className="text-[11px] font-extrabold text-[#0B2545] tracking-wide mt-1">
                        EDUCATION AND SOCIAL WELFARE FOUNDATION
                      </p>
                      <p className="text-[10px] font-bold text-[#087A35] mt-0.5">
                        Education &nbsp;|&nbsp; Empowerment &nbsp;|&nbsp; Equality &nbsp;|&nbsp; Opportunity
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 text-[9px] font-bold text-slate-700">
                    <div className="px-2 py-1 rounded border border-amber-200 bg-amber-50/70 text-center">
                      <p className="font-extrabold text-[#0B2545]">NITI Aayog</p>
                    </div>
                    <div className="px-2 py-1 rounded border border-blue-200 bg-blue-50/70 text-center">
                      <p className="font-extrabold text-[#0B2545]">MSME</p>
                      <p className="text-[8px]">Govt. of India</p>
                    </div>
                    <div className="px-2 py-1 rounded border border-orange-200 bg-orange-50/70 text-center">
                      <p className="font-extrabold text-[#EA580C]">NGO DARPAN</p>
                    </div>
                  </div>
                </div>

                {/* Registered NGO Pill + Registration Strip */}
                <div className="text-center mt-2.5">
                  <span className="inline-block px-5 py-1 rounded-full bg-[#0D6E2E] text-white text-[11px] font-bold tracking-wide shadow-xs">
                    A Registered Non-Profit Organization
                  </span>
                  <p className="text-[11px] font-semibold text-slate-700 mt-1.5">
                    Reg. No.: <span className="font-bold text-slate-900">{regNo}</span> &nbsp;|&nbsp; 12A &nbsp;|&nbsp; 80G &nbsp;|&nbsp; MSME Registered &nbsp;|&nbsp; NITI Aayog (NGO Darpan)
                  </p>
                </div>

                {/* Ribbon Title */}
                <div className="flex justify-center mt-4">
                  <div className="px-10 py-2 rounded-full bg-gradient-to-r from-[#095323] via-[#0D6E2E] to-[#095323] border-2 border-[#D4AF37] shadow-md">
                    <h3 className="text-2xl sm:text-3xl font-serif italic font-bold text-white tracking-wide">
                      Membership Certificate
                    </h3>
                  </div>
                </div>

                {/* Center Body with Gold Seal (Left) + Member Name (Center) + QR Box (Right) */}
                <div className="grid grid-cols-12 items-center gap-4 mt-5">
                  {/* Left Gold Seal */}
                  <div className="col-span-2 flex justify-center">
                    <div className="w-24 h-24 rounded-full bg-gradient-to-br from-[#FDE047] via-[#D4AF37] to-[#A16207] p-1.5 shadow-lg flex items-center justify-center">
                      <div className="w-full h-full rounded-full bg-gradient-to-b from-[#0D6E2E] to-[#064E20] border-2 border-[#FDE047] flex flex-col items-center justify-center text-center px-1">
                        <ShieldCheck className="w-5 h-5 text-[#FDE047] mb-0.5" />
                        <span className="text-[10px] font-extrabold text-white leading-tight">Registered</span>
                        <span className="text-[10px] font-extrabold text-[#FDE047] leading-tight">Member</span>
                      </div>
                    </div>
                  </div>

                  {/* Center Certification Text */}
                  <div className="col-span-8 text-center px-2">
                    <p className="text-sm font-serif italic text-slate-700">This is to Certify that</p>
                    <p className="mt-1.5 text-3xl sm:text-4xl font-serif italic font-bold text-[#0B2545] border-b-2 border-[#D4AF37]/70 pb-1.5 inline-block px-6">
                      {member.applicantName}
                    </p>
                    <p className="mt-3 text-xs sm:text-sm text-slate-700 leading-relaxed max-w-xl mx-auto">
                      has been enrolled as a <span className="font-bold text-[#0B2545]">{member.categoryLabel}</span> of{' '}
                      <span className="font-extrabold text-[#0B2545]">{orgName}</span> and is hereby recognized for his/her commitment to the mission of education, empowerment and social welfare for a better and inclusive India.
                    </p>
                  </div>

                  {/* Right QR Verification Box */}
                  <div className="col-span-2 flex flex-col items-center">
                    <div className="rounded-xl border-2 border-[#D4AF37] bg-white p-2 shadow-sm flex flex-col items-center">
                      <div
                        className="w-[88px] h-[88px] [&>svg]:w-full [&>svg]:h-full"
                        dangerouslySetInnerHTML={{ __html: qrSvg }}
                      />
                      <p className="text-[10px] font-bold text-slate-600 mt-1">Member ID</p>
                      <span className="mt-0.5 px-2.5 py-0.5 rounded-full bg-[#0D6E2E] text-white font-mono text-[10px] font-extrabold">
                        {member.membershipCode}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Bottom Details + Round Stamp + Manager Signature */}
                <div className="grid grid-cols-12 items-end gap-4 mt-6 pt-3">
                  {/* Left Metadata Table */}
                  <div className="col-span-5 space-y-1.5 text-xs">
                    <div className="flex items-center gap-2">
                      <ShieldCheck className="w-4 h-4 text-[#B45309] shrink-0" />
                      <span className="w-28 font-bold text-slate-600">Membership No.</span>
                      <span className="font-extrabold font-mono text-[#0B2545]">: {member.membershipCode}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <Calendar className="w-4 h-4 text-[#B45309] shrink-0" />
                      <span className="w-28 font-bold text-slate-600">Date of Issue</span>
                      <span className="font-extrabold text-[#0B2545]">: {issueDateText}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <Calendar className="w-4 h-4 text-[#B45309] shrink-0" />
                      <span className="w-28 font-bold text-slate-600">Valid Upto</span>
                      <span className="font-extrabold text-[#0D6E2E]">: {validUptoText}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <User className="w-4 h-4 text-[#B45309] shrink-0" />
                      <span className="w-28 font-bold text-slate-600">Member Type</span>
                      <span className="font-extrabold text-[#0B2545]">: {member.categoryLabel}</span>
                    </div>
                  </div>

                  {/* Center Round Official Seal */}
                  <div className="col-span-3 flex justify-center">
                    <div className="w-24 h-24 rounded-full border-2 border-dashed border-[#1E3A8A] bg-blue-50/30 flex flex-col items-center justify-center text-center p-2">
                      <p className="text-[8px] font-black uppercase tracking-wider text-[#1E3A8A] leading-tight">
                        {orgName.slice(0, 18)}
                      </p>
                      <img src={org.logoSrc} alt="Seal" className="w-8 h-8 object-contain my-0.5 opacity-90" />
                      <p className="text-[7px] font-extrabold uppercase text-[#1E3A8A]">Verified Official Seal</p>
                    </div>
                  </div>

                  {/* Right Authorized Signature */}
                  <div className="col-span-4 text-center">
                    <p className="font-serif italic text-2xl text-[#1E3A8A] leading-none select-none">
                      {managerName.split(' ')[0]}
                    </p>
                    <div className="mx-auto mt-1 w-44 border-t border-slate-400 pt-1">
                      <p className="text-sm font-extrabold text-[#0B2545]">{managerName}</p>
                      <p className="text-xs font-semibold text-slate-600">Manager</p>
                    </div>
                  </div>
                </div>

                {/* Footer Slogan Bar */}
                <div className="mt-5 flex justify-center">
                  <div className="px-8 py-1.5 rounded-full bg-gradient-to-r from-[#095323] via-[#0D6E2E] to-[#095323] border border-[#D4AF37] text-white text-xs font-serif font-semibold tracking-wide shadow-xs">
                    Together for an Educated, Empowered and Inclusive India
                  </div>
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
                <Users className="w-5 h-5 text-[#087A35]" />
                Official Member ID Card (Front &amp; Back)
              </h3>
              <p className="text-xs text-slate-600">
                Same Membership No. <span className="font-mono font-bold text-[#087A35]">{member.membershipCode}</span> &amp; Scannable Verification QR
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => openPrintWindow(idCardRef.current, `Member-ID-Card-${member.membershipCode}`, false)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#087A35] hover:bg-[#06632B] text-white text-xs font-extrabold shadow-sm transition-colors"
              >
                <Printer className="w-3.5 h-3.5" /> Print / Save PDF ID Card
              </button>
              <button
                type="button"
                onClick={() =>
                  downloadHtmlDocument(
                    idCardRef.current,
                    `Member-ID-Card-${member.membershipCode}.html`,
                    `Member ID Card - ${member.applicantName}`,
                    false,
                  )
                }
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0B2545] hover:bg-[#133560] text-white text-xs font-extrabold shadow-sm transition-colors"
              >
                <Download className="w-3.5 h-3.5" /> Download ID Card
              </button>
            </div>
          </div>

          <div ref={idCardRef} className="grid md:grid-cols-2 gap-6 max-w-4xl mx-auto">
            {/* ID CARD FRONT */}
            <div className="rounded-3xl border-2 border-[#0D6E2E]/30 bg-white shadow-xl overflow-hidden flex flex-col">
              {/* Top Green-Gold-Saffron Wave */}
              <div className="h-4 bg-gradient-to-r from-[#095323] via-[#15803D] to-[#F59E0B]" />
              <div className="px-5 pt-4 pb-3 text-center">
                <div className="flex items-center justify-center gap-2.5">
                  <img src={org.logoSrc} alt={orgName} className="w-10 h-10 object-contain" />
                  <div className="text-left">
                    <p className="text-lg font-black text-[#0D6E2E] leading-none">{orgName.toUpperCase()}</p>
                    <p className="text-[9px] font-extrabold text-[#0B2545] mt-0.5">
                      EDUCATION AND SOCIAL WELFARE FOUNDATION
                    </p>
                  </div>
                </div>
                <div className="mt-2">
                  <span className="inline-block px-3.5 py-0.5 rounded-full bg-[#0D6E2E] text-white text-[10px] font-bold">
                    A Registered Non-Profit Organization
                  </span>
                </div>
                <div className="mt-2 flex items-center justify-center gap-2 text-[9px] font-bold text-slate-600">
                  <span>Govt. of India</span> • <span>NITI Aayog</span> • <span>MSME</span> • <span>NGO Darpan</span>
                </div>

                <div className="mt-3">
                  <span className="inline-block px-7 py-1 rounded-full bg-gradient-to-r from-[#095323] to-[#0D6E2E] border-2 border-[#D4AF37] text-white text-sm font-black tracking-wider shadow-xs">
                    MEMBER ID CARD
                  </span>
                </div>
              </div>

              {/* Photo + QR Side by Side */}
              <div className="px-5 py-2 flex items-center justify-center gap-5">
                <div className="w-28 h-32 rounded-2xl border-[3px] border-[#D4AF37] bg-slate-100 overflow-hidden shadow-sm flex items-center justify-center shrink-0">
                  {member.photoDataUrl ? (
                    <img src={member.photoDataUrl} alt={member.applicantName} className="w-full h-full object-cover" />
                  ) : (
                    <div className="w-full h-full bg-gradient-to-br from-[#0B2545] to-[#0D6E2E] text-white flex flex-col items-center justify-center">
                      <span className="text-3xl font-black">{initials}</span>
                      <span className="text-[9px] uppercase tracking-wider text-emerald-200 mt-1">Member</span>
                    </div>
                  )}
                </div>

                <div className="flex flex-col items-center">
                  <div
                    className="w-[86px] h-[86px] p-1 rounded-lg border border-slate-200 bg-white [&>svg]:w-full [&>svg]:h-full"
                    dangerouslySetInnerHTML={{ __html: qrSvgSmall }}
                  />
                  <p className="text-[10px] font-bold text-slate-600 mt-1">Member ID</p>
                  <span className="px-3 py-0.5 rounded-full bg-[#0D6E2E] text-white font-mono text-[11px] font-extrabold">
                    {member.membershipCode}
                  </span>
                </div>
              </div>

              {/* Member Name & Category Pill */}
              <div className="px-5 text-center mt-2">
                <h4 className="text-xl font-black text-[#0B2545]">{member.applicantName}</h4>
                <span className="inline-block mt-1 px-4 py-0.5 rounded-full bg-[#0D6E2E] text-white text-xs font-bold">
                  {member.categoryLabel}
                </span>
              </div>

              {/* Member Details & Signature */}
              <div className="px-5 pt-3 pb-4 grid grid-cols-12 items-end gap-2 text-[11px] flex-1">
                <div className="col-span-8 space-y-1">
                  <div className="flex">
                    <span className="w-24 font-bold text-slate-600">Membership No.</span>
                    <span className="font-extrabold font-mono text-[#0B2545]">: {member.membershipCode}</span>
                  </div>
                  <div className="flex">
                    <span className="w-24 font-bold text-slate-600">Date of Issue</span>
                    <span className="font-extrabold text-[#0B2545]">: {issueDateText}</span>
                  </div>
                  <div className="flex">
                    <span className="w-24 font-bold text-slate-600">Valid Upto</span>
                    <span className="font-extrabold text-[#0D6E2E]">: {validUptoText}</span>
                  </div>
                  <div className="flex">
                    <span className="w-24 font-bold text-slate-600">Date of Birth</span>
                    <span className="font-extrabold text-[#0B2545]">: {dobText}</span>
                  </div>
                  <div className="flex">
                    <span className="w-24 font-bold text-slate-600">Member Type</span>
                    <span className="font-extrabold text-[#0B2545]">: {member.categoryLabel}</span>
                  </div>
                </div>
                <div className="col-span-4 text-center">
                  <p className="font-serif italic text-lg text-[#1E3A8A] leading-none">
                    {managerName.split(' ')[0]}
                  </p>
                  <div className="border-t border-slate-400 mt-1 pt-0.5">
                    <p className="text-[10px] font-extrabold text-[#0B2545] leading-tight">{managerName}</p>
                    <p className="text-[9px] text-slate-600">Manager</p>
                  </div>
                </div>
              </div>

              <div className="h-3 bg-gradient-to-r from-[#F59E0B] via-[#15803D] to-[#095323]" />
            </div>

            {/* ID CARD BACK */}
            <div className="rounded-3xl border-2 border-[#0D6E2E]/30 bg-white shadow-xl overflow-hidden flex flex-col">
              <div className="h-4 bg-gradient-to-r from-[#095323] via-[#15803D] to-[#F59E0B]" />
              <div className="px-5 pt-4 pb-3 text-center">
                <div className="flex items-center justify-center gap-2.5">
                  <img src={org.logoSrc} alt={orgName} className="w-10 h-10 object-contain" />
                  <div className="text-left">
                    <p className="text-lg font-black text-[#0D6E2E] leading-none">{orgName.toUpperCase()}</p>
                    <p className="text-[9px] font-extrabold text-[#0B2545] mt-0.5">
                      EDUCATION AND SOCIAL WELFARE FOUNDATION
                    </p>
                  </div>
                </div>

                <div className="mt-4">
                  <span className="inline-block px-7 py-1 rounded-full bg-gradient-to-r from-[#095323] to-[#0D6E2E] border-2 border-[#D4AF37] text-white text-sm font-extrabold">
                    Member Guidelines
                  </span>
                </div>
              </div>

              {/* Guidelines Box */}
              <div className="mx-5 rounded-2xl border border-emerald-100 bg-emerald-50/50 p-4 space-y-2.5 text-xs text-slate-700">
                {[
                  `This card identifies you as a registered member of ${orgName}.`,
                  'The card is non-transferable and must be used only by the registered member.',
                  'Please inform the foundation in case of loss or changes in your details.',
                  'As a member, you are encouraged to participate in foundation programs, campaigns and social initiatives.',
                ].map((line) => (
                  <div key={line} className="flex items-start gap-2">
                    <CheckCircle2 className="w-4 h-4 text-[#0D6E2E] shrink-0 mt-0.5" />
                    <span className="leading-snug font-medium">{line}</span>
                  </div>
                ))}
              </div>

              {/* Contact Info + Scan & Verify QR */}
              <div className="mx-5 mt-4 rounded-2xl border border-slate-200 bg-slate-50/70 p-3.5 flex items-center justify-between gap-3 flex-1">
                <div className="space-y-1.5 text-[11px] font-semibold text-slate-700">
                  <p className="flex items-center gap-1.5">
                    <Mail className="w-3.5 h-3.5 text-[#0D6E2E] shrink-0" />
                    <span className="break-all">{email}</span>
                  </p>
                  <p className="flex items-center gap-1.5">
                    <Globe className="w-3.5 h-3.5 text-[#0D6E2E] shrink-0" />
                    <span className="break-all">{website}</span>
                  </p>
                  <p className="flex items-center gap-1.5">
                    <Phone className="w-3.5 h-3.5 text-[#0D6E2E] shrink-0" />
                    <span>{phone}</span>
                  </p>
                  <p className="flex items-start gap-1.5">
                    <MapPin className="w-3.5 h-3.5 text-[#0D6E2E] shrink-0 mt-0.5" />
                    <span>{address}</span>
                  </p>
                </div>

                <div className="flex flex-col items-center shrink-0 border-l border-slate-200 pl-3">
                  <div
                    className="w-[74px] h-[74px] p-1 rounded-lg bg-white border border-slate-200 [&>svg]:w-full [&>svg]:h-full"
                    dangerouslySetInnerHTML={{ __html: qrSvgSmall }}
                  />
                  <p className="text-[9px] font-extrabold text-[#0B2545] text-center mt-1 leading-tight">
                    Scan &amp; Verify<br />Membership
                  </p>
                </div>
              </div>

              {/* Green Footer */}
              <div className="mt-4 bg-gradient-to-r from-[#095323] via-[#0D6E2E] to-[#095323] px-4 py-3 text-center">
                <p className="text-xs font-serif italic font-bold text-white">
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
