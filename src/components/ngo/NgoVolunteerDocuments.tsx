import React, { useMemo, useRef, useState } from 'react';
import {
  Award,
  Calendar,
  Camera,
  Check,
  CheckCircle2,
  Copy,
  Download,
  Globe,
  IdCard,
  Mail,
  MapPin,
  Phone,
  Printer,
  QrCode,
  ShieldCheck,
  Target,
  User,
  Users,
} from 'lucide-react';
import { generateQrSvgMarkup } from '../../utils/qrCode';
import {
  formatCertificateId,
  NGO_CERTIFICATE_ADDRESS,
  NGO_CERTIFICATE_CIN,
  NGO_CERTIFICATE_LEGAL_LINE,
} from '../../utils/ngoMembership';
import { NgoOfficialEmblems } from '../site/NgoOfficialEmblems';

export interface VolunteerDocData {
  volunteerCode: string;
  fullName: string;
  dateOfBirth?: string | null;
  joinedAt?: string | null;
  roleTitle: string;
  volunteerType: string;
  workArea: string;
  status: string;
  totalHours: number;
  photoDataUrl?: string | null;
  email?: string;
}

export interface VolunteerOrgMeta {
  orgName: string;
  logoSrc: string;
  registrationNumber: string;
  tagline: string;
  contactEmail: string;
  contactPhone: string;
  address: string;
  website: string;
  managerName: string;
  managerDesignation: string;
  siteSlug: string;
}

interface NgoVolunteerDocumentsProps {
  volunteer: VolunteerDocData;
  org: VolunteerOrgMeta;
  view: 'idcard' | 'certificate' | 'both';
  onPhotoUpload?: (dataUrl: string) => void;
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatDate(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
}

function addOneYear(iso: string | null | undefined): string {
  const base = iso ? new Date(iso) : new Date();
  const valid = Number.isNaN(base.getTime()) ? new Date() : new Date(base.getTime());
  valid.setFullYear(valid.getFullYear() + 1);
  valid.setDate(valid.getDate() - 1);
  return valid.toISOString();
}

function buildPrintHtml(title: string, bodyHtml: string, landscape: boolean): string {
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
    .print-wrap { width: 100%; max-width: ${landscape ? '1060px' : '840px'}; }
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

export const NgoVolunteerDocuments: React.FC<NgoVolunteerDocumentsProps> = ({
  volunteer,
  org,
  view,
  onPhotoUpload,
}) => {
  const idCardRef = useRef<HTMLDivElement | null>(null);
  const certRef = useRef<HTMLDivElement | null>(null);
  const [copiedVerify, setCopiedVerify] = useState(false);

  const certificateId = useMemo(() => formatCertificateId(volunteer.volunteerCode), [volunteer.volunteerCode]);
  const joiningIso = volunteer.joinedAt || new Date().toISOString();
  const validUptoIso = addOneYear(joiningIso);
  const joiningText = formatDate(joiningIso);
  const validUptoText = formatDate(validUptoIso);
  const dobText = formatDate(volunteer.dateOfBirth);

  const verifyUrl = useMemo(() => {
    const origin = typeof window !== 'undefined' && window.location?.origin ? window.location.origin : 'https://eltnoy.com';
    const pathname = typeof window !== 'undefined' ? (window.location?.pathname || '/') : '/';
    const slugPart = pathname.startsWith('/i/') && org.siteSlug ? `/i/${encodeURIComponent(org.siteSlug)}` : '';
    return `${origin}${slugPart || '/'}?page=volunteer&vid=${encodeURIComponent(volunteer.volunteerCode)}`;
  }, [org.siteSlug, volunteer.volunteerCode]);

  const qrSvg = useMemo(() => generateQrSvgMarkup(verifyUrl, 2), [verifyUrl]);
  const qrSvgSmall = useMemo(() => generateQrSvgMarkup(verifyUrl, 2), [verifyUrl]);

  const initials = volunteer.fullName
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() || '')
    .join('') || 'V';

  const sealUid = `vol-seal-${volunteer.volunteerCode.replace(/[^A-Za-z0-9]/g, '')}`;

  const openPrintWindow = (el: HTMLDivElement | null, title: string, landscape: boolean) => {
    if (!el || typeof window === 'undefined') return;
    const html = buildPrintHtml(title, el.outerHTML, landscape);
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

  const downloadHtml = (el: HTMLDivElement | null, filename: string, title: string, landscape: boolean) => {
    if (!el || typeof window === 'undefined') return;
    const html = buildPrintHtml(title, el.outerHTML, landscape);
    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !onPhotoUpload) return;
    if (file.size > 400 * 1024) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') onPhotoUpload(reader.result);
    };
    reader.readAsDataURL(file);
  };

  const showIdCard = view === 'idcard' || view === 'both';
  const showCert = view === 'certificate' || view === 'both';

  return (
    <div className="space-y-8">
      {/* VOLUNTEER ID CARD (FRONT & BACK — EXACT REFERENCE LAYOUT) */}
      {showIdCard && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-base sm:text-lg font-extrabold text-[#0B2545] flex items-center gap-2">
                <IdCard className="w-5 h-5 text-[#087A35]" />
                Official Volunteer ID Card (Front &amp; Back)
              </h3>
              <p className="text-xs text-slate-600">
                Volunteer No. <span className="font-mono font-bold text-[#087A35]">{volunteer.volunteerCode}</span> • Role: <strong>{volunteer.roleTitle}</strong>
              </p>
              <p className="mt-1 inline-flex items-center gap-1.5 text-[11px] font-semibold text-emerald-700">
                <QrCode className="w-3.5 h-3.5" /> Event Check-In QR Pass embedded — scan to verify volunteer status live
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
                    void navigator.clipboard.writeText(verifyUrl).catch(() => undefined);
                  }
                  setCopiedVerify(true);
                  window.setTimeout(() => setCopiedVerify(false), 2000);
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-[#0B2545] text-xs font-extrabold transition"
              >
                {copiedVerify ? <><Check className="w-3.5 h-3.5 text-emerald-600" /> Link Copied</> : <><Copy className="w-3.5 h-3.5" /> Copy Verify Link</>}
              </button>
              {onPhotoUpload && (
                <label className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-emerald-300 bg-emerald-50 hover:bg-emerald-100 text-[#087A35] text-xs font-extrabold cursor-pointer transition">
                  <Camera className="w-3.5 h-3.5" /> Update Photo
                  <input type="file" accept="image/*" onChange={handleFileChange} className="hidden" />
                </label>
              )}
              <button
                type="button"
                onClick={() => openPrintWindow(idCardRef.current, `Volunteer-ID-Card-${volunteer.volunteerCode}`, false)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#087A35] hover:bg-[#06622A] text-white text-xs font-extrabold shadow-sm"
              >
                <Printer className="w-3.5 h-3.5" /> Print / Save PDF
              </button>
              <button
                type="button"
                onClick={() =>
                  downloadHtml(
                    idCardRef.current,
                    `Volunteer-ID-Card-${volunteer.volunteerCode}.html`,
                    `Volunteer ID Card - ${volunteer.fullName}`,
                    false,
                  )
                }
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0B2545] hover:bg-[#133560] text-white text-xs font-extrabold shadow-sm"
              >
                <Download className="w-3.5 h-3.5" /> Download ID Card
              </button>
            </div>
          </div>

          <div ref={idCardRef} className="grid md:grid-cols-2 gap-6 max-w-4xl mx-auto">
            {/* FRONT SIDE */}
            <div className="rounded-3xl bg-white shadow-xl overflow-hidden flex flex-col border-[4px] border-[#087A35]">
              {/* Top Green + Saffron Header Wave */}
              <div className="h-4 bg-gradient-to-r from-[#064E23] via-[#087A35] to-[#16A34A]" />
              <div className="h-1.5 bg-gradient-to-r from-[#FF8A00] via-[#FBBF24] to-[#FF8A00]" />

              <div className="px-5 pt-4 pb-2 text-center">
                <div className="flex items-center justify-center gap-2.5">
                  <img src={org.logoSrc} alt={org.orgName} onError={(e) => { const img = e.currentTarget as HTMLImageElement; if (!img.src.endsWith('/assets/grow-india-logo.svg')) img.src = '/assets/grow-india-logo.svg'; }} className="w-11 h-11 object-contain rounded-md bg-white p-0.5" />
                  <div className="text-left">
                    <p className="text-base sm:text-lg font-black text-[#087A35] leading-tight">
                      {org.orgName.toUpperCase()}
                    </p>
                    <p className="text-[9px] font-bold text-[#0B2545] mt-0.5">{org.tagline}</p>
                  </div>
                </div>

                <div className="mt-2">
                  <span className="inline-block px-4 py-0.5 rounded-full bg-[#087A35] text-white text-[10px] font-bold">
                    A Registered Non-Profit Organization
                  </span>
                  {org.registrationNumber && (
                    <p className="text-[9px] font-bold text-slate-600 mt-0.5">Reg. No.: {org.registrationNumber}</p>
                  )}
                </div>

                <NgoOfficialEmblems variant="idcard" />

                <div className="mt-2.5">
                  <span className="inline-flex items-center gap-1.5 px-7 py-1.5 rounded-full bg-gradient-to-r from-[#064E23] via-[#087A35] to-[#15803D] border-2 border-[#D4AF37] text-white text-sm font-black tracking-wider shadow-xs">
                    <Users className="w-4 h-4" /> VOLUNTEER ID CARD
                  </span>
                </div>
              </div>

              {/* Photo + QR Side by Side */}
              <div className="px-5 py-2.5 flex items-center justify-center gap-5">
                <div className="w-28 h-32 rounded-2xl bg-slate-100 overflow-hidden shadow-sm flex items-center justify-center shrink-0 border-[3px] border-[#15803D]">
                  {volunteer.photoDataUrl ? (
                    <img loading="lazy" src={volunteer.photoDataUrl} alt={volunteer.fullName} className="w-full h-full object-cover" />
                  ) : (
                    <div className="w-full h-full bg-gradient-to-br from-[#064E23] to-[#16A34A] text-white flex flex-col items-center justify-center">
                      <span className="text-3xl font-black">{initials}</span>
                      <span className="text-[9px] uppercase tracking-wider opacity-85 mt-1">Volunteer</span>
                    </div>
                  )}
                </div>

                <div className="flex flex-col items-center">
                  <div
                    className="w-[112px] h-[112px] p-1.5 rounded-xl bg-white border-2 border-[#087A35] [&>svg]:w-full [&>svg]:h-full"
                    dangerouslySetInnerHTML={{ __html: qrSvgSmall }}
                  />
                  <p className="text-[10px] font-bold text-slate-600 mt-1">Volunteer ID</p>
                  <span className="px-3 py-0.5 rounded-full bg-[#087A35] text-white font-mono text-[11px] font-extrabold">
                    {volunteer.volunteerCode}
                  </span>
                </div>
              </div>

              {/* Volunteer Name + Pill */}
              <div className="px-5 text-center mt-1">
                <h4 className="text-xl font-black text-[#0B2545]">{volunteer.fullName}</h4>
                <span className="inline-block mt-1 px-5 py-0.5 rounded-full bg-[#087A35] text-white text-xs font-bold">
                  Volunteer
                </span>
              </div>

              {/* Bottom Details & Creator Signature */}
              <div className="px-5 pt-3 pb-3 grid grid-cols-12 items-end gap-2 text-[11px] flex-1">
                <div className="col-span-8 space-y-1">
                  <div className="flex">
                    <span className="w-24 font-bold text-slate-600">Volunteer No.</span>
                    <span className="font-extrabold font-mono text-[#0B2545]">: {volunteer.volunteerCode}</span>
                  </div>
                  <div className="flex">
                    <span className="w-24 font-bold text-slate-600">Date of Birth</span>
                    <span className="font-extrabold text-[#0B2545]">: {dobText}</span>
                  </div>
                  <div className="flex">
                    <span className="w-24 font-bold text-slate-600">Date of Joining</span>
                    <span className="font-extrabold text-[#0B2545]">: {joiningText}</span>
                  </div>
                  <div className="flex">
                    <span className="w-24 font-bold text-slate-600">Valid Upto</span>
                    <span className="font-extrabold text-[#087A35]">: {validUptoText}</span>
                  </div>
                  <div className="flex">
                    <span className="w-24 font-bold text-slate-600">Volunteer Type</span>
                    <span className="font-extrabold text-[#0B2545]">: {volunteer.volunteerType}</span>
                  </div>
                </div>

                <div className="col-span-4 text-center">
                  <p className="font-serif italic text-lg text-[#1E3A8A] leading-none">
                    {org.managerName.split(' ')[0]}
                  </p>
                  <div className="border-t border-slate-400 mt-1 pt-0.5">
                    <p className="text-[10px] font-extrabold text-[#0B2545] leading-tight">{org.managerName}</p>
                    <p className="text-[9px] text-slate-600">{org.managerDesignation}</p>
                  </div>
                </div>
              </div>

              <div className="px-5 pb-3 text-center">
                <span className="inline-block px-5 py-1 rounded-full bg-[#087A35] text-white text-[10px] font-bold">
                  Volunteer for a Better Society
                </span>
              </div>
              <div className="h-1 bg-gradient-to-r from-[#FF8A00] via-[#FBBF24] to-[#FF8A00]" />
              <div className="h-3 bg-gradient-to-r from-[#064E23] via-[#087A35] to-[#16A34A]" />
            </div>

            {/* BACK SIDE (2nd Image — WITH VOLUNTEER INFORMATION & ROLE) */}
            <div className="rounded-3xl bg-white shadow-xl overflow-hidden flex flex-col border-[4px] border-[#087A35]">
              <div className="h-4 bg-gradient-to-r from-[#064E23] via-[#087A35] to-[#16A34A]" />
              <div className="h-1.5 bg-gradient-to-r from-[#FF8A00] via-[#FBBF24] to-[#FF8A00]" />

              <div className="px-5 pt-4 pb-2 text-center">
                <div className="flex items-center justify-center gap-2.5">
                  <img src={org.logoSrc} alt={org.orgName} onError={(e) => { const img = e.currentTarget as HTMLImageElement; if (!img.src.endsWith('/assets/grow-india-logo.svg')) img.src = '/assets/grow-india-logo.svg'; }} className="w-10 h-10 object-contain rounded-md bg-white p-0.5" />
                  <div className="text-left">
                    <p className="text-base font-black text-[#087A35] leading-tight">{org.orgName.toUpperCase()}</p>
                    <p className="text-[9px] font-bold text-[#0B2545] mt-0.5">{org.tagline}</p>
                  </div>
                </div>
              </div>

              {/* Volunteer Information Card (Role, Work Area, Status, Validity) */}
              <div className="px-5 mt-2">
                <div className="text-center -mb-2.5 relative z-10">
                  <span className="inline-block px-6 py-1 rounded-full bg-gradient-to-r from-[#087A35] to-[#16A34A] text-white text-xs font-extrabold shadow-xs">
                    Volunteer Information
                  </span>
                </div>
                <div className="rounded-2xl bg-emerald-50/80 border border-emerald-200 pt-4 pb-3 px-4 space-y-1.5 text-[11px]">
                  <div className="flex items-center gap-2">
                    <Target className="w-3.5 h-3.5 text-[#087A35] shrink-0" />
                    <span className="w-20 font-bold text-slate-600">Role</span>
                    <span className="font-extrabold text-[#0B2545]">: {volunteer.roleTitle}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <MapPin className="w-3.5 h-3.5 text-[#087A35] shrink-0" />
                    <span className="w-20 font-bold text-slate-600">Work Area</span>
                    <span className="font-extrabold text-[#0B2545]">: {volunteer.workArea}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Users className="w-3.5 h-3.5 text-[#087A35] shrink-0" />
                    <span className="w-20 font-bold text-slate-600">Status</span>
                    <span className="font-extrabold text-[#087A35] capitalize">: {volunteer.status || 'Active'}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Calendar className="w-3.5 h-3.5 text-[#087A35] shrink-0" />
                    <span className="w-20 font-bold text-slate-600">Validity</span>
                    <span className="font-extrabold text-[#0B2545]">: {joiningText} – {validUptoText} (1 Year)</span>
                  </div>
                </div>
              </div>

              {/* Volunteer Guidelines Card */}
              <div className="px-5 mt-3">
                <div className="text-center -mb-2.5 relative z-10">
                  <span className="inline-block px-6 py-1 rounded-full bg-gradient-to-r from-[#F97316] to-[#F59E0B] text-white text-xs font-extrabold shadow-xs">
                    Volunteer Guidelines
                  </span>
                </div>
                <div className="rounded-2xl bg-emerald-50/50 border border-emerald-200 pt-4 pb-3 px-4 space-y-1.5 text-[10.5px] text-slate-700">
                  {[
                    'Represent the foundation with honesty and integrity.',
                    "Follow the organization's policies and code of conduct.",
                    'Participate in approved programs, campaigns and events.',
                    'This ID is non-transferable and must be carried during official work.',
                    'Inform the foundation about any change in your details.',
                  ].map((rule) => (
                    <div key={rule} className="flex items-start gap-2">
                      <CheckCircle2 className="w-3.5 h-3.5 text-[#087A35] shrink-0 mt-0.5" />
                      <span>{rule}</span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Contact Info + Scan & Verify Volunteer QR */}
              <div className="px-5 py-3 flex-1 flex items-center">
                <div className="w-full rounded-2xl border border-slate-200 bg-slate-50/70 p-3 flex items-center justify-between gap-3">
                  <div className="space-y-1 text-[10.5px] text-slate-700 min-w-0">
                    {org.contactEmail && (
                      <p className="flex items-center gap-1.5 truncate">
                        <Mail className="w-3.5 h-3.5 text-[#087A35] shrink-0" /> {org.contactEmail}
                      </p>
                    )}
                    {org.website && (
                      <p className="flex items-center gap-1.5 truncate">
                        <Globe className="w-3.5 h-3.5 text-[#087A35] shrink-0" /> {org.website}
                      </p>
                    )}
                    {org.contactPhone && (
                      <p className="flex items-center gap-1.5 truncate">
                        <Phone className="w-3.5 h-3.5 text-[#087A35] shrink-0" /> {org.contactPhone}
                      </p>
                    )}
                    {org.address && (
                      <p className="flex items-start gap-1.5">
                        <MapPin className="w-3.5 h-3.5 text-[#087A35] shrink-0 mt-0.5" />
                        <span className="line-clamp-2">{org.address}</span>
                      </p>
                    )}
                  </div>
                  <div className="flex flex-col items-center shrink-0 pl-3 border-l border-slate-200">
                    <div
                      className="w-[104px] h-[104px] p-1.5 rounded-xl bg-white border-2 border-[#087A35] [&>svg]:w-full [&>svg]:h-full"
                      dangerouslySetInnerHTML={{ __html: qrSvgSmall }}
                    />
                    <p className="text-[10px] font-extrabold text-[#0B2545] text-center leading-tight mt-1">
                      Scan &amp; Verify<br />Volunteer
                    </p>
                  </div>
                </div>
              </div>

              <div className="bg-gradient-to-r from-[#064E23] via-[#087A35] to-[#15803D] px-4 py-2.5 text-center border-t-2 border-[#FF8A00]">
                <p className="text-xs font-serif italic font-bold text-white">
                  Together for an Educated, Empowered and Inclusive India
                </p>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* OFFICIAL VOLUNTEER CERTIFICATE */}
      {showCert && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-base sm:text-lg font-extrabold text-[#0B2545] flex items-center gap-2">
                <Award className="w-5 h-5 text-[#087A35]" />
                Official Volunteer Certificate
              </h3>
              <p className="text-xs text-slate-600">
                Certificate ID <span className="font-mono font-bold text-[#087A35]">{certificateId}</span> • Volunteer No. <span className="font-mono font-bold text-[#087A35]">{volunteer.volunteerCode}</span> • {volunteer.roleTitle}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => openPrintWindow(certRef.current, `Volunteer-Certificate-${volunteer.volunteerCode}`, true)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#087A35] hover:bg-[#06622A] text-white text-xs font-extrabold shadow-sm"
              >
                <Printer className="w-3.5 h-3.5" /> Print / Save PDF
              </button>
              <button
                type="button"
                onClick={() =>
                  downloadHtml(
                    certRef.current,
                    `Volunteer-Certificate-${volunteer.volunteerCode}.html`,
                    `Volunteer Certificate - ${volunteer.fullName}`,
                    true,
                  )
                }
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0B2545] hover:bg-[#133560] text-white text-xs font-extrabold shadow-sm"
              >
                <Download className="w-3.5 h-3.5" /> Download Certificate
              </button>
            </div>
          </div>

          <div className="overflow-x-auto pb-2">
            <div
              ref={certRef}
              className="min-w-[820px] max-w-[1000px] mx-auto relative rounded-2xl p-2 shadow-xl overflow-hidden border-[8px] border-[#087A35] bg-emerald-50/70"
            >
              <div className="rounded-xl bg-white px-7 py-6 relative overflow-hidden border-[3px] border-[#D4AF37]">
                {/* Top Header */}
                <div className="flex items-center justify-between gap-4 border-b border-slate-200 pb-3">
                  <NgoOfficialEmblems variant="certificate-left" />

                  <div className="flex-1 text-center">
                    <div className="flex items-center justify-center gap-3">
                      <img src={org.logoSrc} alt={org.orgName} onError={(e) => { const img = e.currentTarget as HTMLImageElement; if (!img.src.endsWith('/assets/grow-india-logo.svg')) img.src = '/assets/grow-india-logo.svg'; }} className="w-14 h-14 object-contain rounded-lg bg-white p-0.5 shrink-0" />
                      <div className="text-center">
                        <h2 className="text-xl sm:text-2xl font-black text-[#087A35] leading-tight">
                          {org.orgName.toUpperCase()}
                        </h2>
                        <p className="text-[10px] font-bold text-[#0B2545] mt-0.5">{org.tagline}</p>
                      </div>
                    </div>
                    <p className="text-[10px] font-bold text-[#0C2352] leading-snug max-w-xl mx-auto mt-1.5">
                      {NGO_CERTIFICATE_LEGAL_LINE}
                    </p>
                    <div className="mt-1 flex items-center justify-center gap-2 flex-wrap">
                      <span className="inline-block px-5 py-0.5 rounded-full bg-[#0C2352] text-[#FDE047] font-mono text-[11px] font-black tracking-wider shadow-xs">
                        CIN : {/^U\d+/.test(org.registrationNumber || '') ? org.registrationNumber : NGO_CERTIFICATE_CIN}
                      </span>
                      <span className="inline-block px-3.5 py-0.5 rounded-full bg-[#087A35] text-white text-[10px] font-bold">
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
                    <span className="font-mono font-extrabold tracking-tight text-[#087A35]">{certificateId}</span>
                  </div>
                  <p className="text-[10.5px] font-semibold text-slate-700 text-center">
                    12A &nbsp;|&nbsp; 80G &nbsp;|&nbsp; MSME Registered &nbsp;|&nbsp; NITI Aayog (NGO Darpan)
                  </p>
                  <div className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-slate-50/90 px-2.5 py-1">
                    <span className="font-bold text-slate-600">Issue Date:</span>
                    <span className="font-extrabold text-[#0B2545]">{joiningText}</span>
                  </div>
                </div>

                {/* Ribbon Title */}
                <div className="flex justify-center mt-4">
                  <div className="px-10 py-2 rounded-full bg-gradient-to-r from-[#064E23] via-[#087A35] to-[#15803D] border-2 border-[#D4AF37] shadow-md">
                    <h3 className="text-2xl sm:text-3xl font-serif italic font-bold text-white tracking-wide">
                      Volunteer Certificate
                    </h3>
                  </div>
                </div>

                {/* Body: Photo + Name & Role + QR */}
                <div className="grid grid-cols-12 items-center gap-4 mt-5">
                  <div className="col-span-2 flex flex-col items-center">
                    <div className="w-24 h-28 rounded-xl bg-slate-100 overflow-hidden shadow-md border-[3px] border-[#15803D] flex items-center justify-center">
                      {volunteer.photoDataUrl ? (
                        <img loading="lazy" src={volunteer.photoDataUrl} alt={volunteer.fullName} className="w-full h-full object-cover" />
                      ) : (
                        <div className="w-full h-full bg-gradient-to-br from-[#064E23] to-[#16A34A] text-white flex flex-col items-center justify-center">
                          <span className="text-2xl font-black">{initials}</span>
                          <span className="text-[9px] uppercase mt-0.5">Volunteer</span>
                        </div>
                      )}
                    </div>
                    <span className="mt-1.5 px-2.5 py-0.5 rounded-full bg-[#087A35] text-white text-[9px] font-extrabold uppercase">
                      Active Volunteer
                    </span>
                  </div>

                  <div className="col-span-8 text-center px-2">
                    <p className="text-sm font-serif italic text-slate-700">This is to Certify that</p>
                    <p className="mt-1 text-3xl sm:text-4xl font-serif italic font-bold text-[#0B2545] pb-1 inline-block px-6 border-b-2 border-[#D4AF37]">
                      {volunteer.fullName}
                    </p>
                    <p className="mt-2.5 text-xs sm:text-sm text-slate-700 leading-relaxed max-w-xl mx-auto">
                      is an officially registered <span className="font-bold text-[#087A35]">{volunteer.roleTitle}</span> of{' '}
                      <span className="font-extrabold text-[#0B2545]">{org.orgName}</span> ({volunteer.workArea}) and is recognized for dedicated service towards education, empowerment, and social welfare.
                    </p>
                  </div>

                  <div className="col-span-2 flex flex-col items-center">
                    <div className="rounded-xl bg-white p-2 shadow-sm border-2 border-[#087A35] flex flex-col items-center">
                      <div className="w-[84px] h-[84px] [&>svg]:w-full [&>svg]:h-full" dangerouslySetInnerHTML={{ __html: qrSvg }} />
                      <p className="text-[10px] font-bold text-slate-600 mt-1">Volunteer ID</p>
                      <span className="mt-0.5 px-2.5 py-0.5 rounded-full bg-[#087A35] text-white font-mono text-[10px] font-extrabold">
                        {volunteer.volunteerCode}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Bottom Details + Automatic NGO Seal + Creator Signature */}
                <div className="grid grid-cols-12 items-end gap-4 mt-5 pt-2">
                  <div className="col-span-5 space-y-1 text-xs">
                    <div className="flex items-center gap-2">
                      <Award className="w-4 h-4 text-[#087A35] shrink-0" />
                      <span className="w-28 font-bold text-slate-600">Certificate ID</span>
                      <span className="font-extrabold font-mono text-[#087A35]">: {certificateId}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <ShieldCheck className="w-4 h-4 text-[#087A35] shrink-0" />
                      <span className="w-28 font-bold text-slate-600">Volunteer No.</span>
                      <span className="font-extrabold font-mono text-[#0B2545]">: {volunteer.volunteerCode}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <User className="w-4 h-4 text-[#087A35] shrink-0" />
                      <span className="w-28 font-bold text-slate-600">Role</span>
                      <span className="font-extrabold text-[#0B2545]">: {volunteer.roleTitle}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <MapPin className="w-4 h-4 text-[#087A35] shrink-0" />
                      <span className="w-28 font-bold text-slate-600">Work Area</span>
                      <span className="font-extrabold text-[#0B2545]">: {volunteer.workArea}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <Calendar className="w-4 h-4 text-[#087A35] shrink-0" />
                      <span className="w-28 font-bold text-slate-600">Date of Joining</span>
                      <span className="font-extrabold text-[#0B2545]">: {joiningText}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <Calendar className="w-4 h-4 text-[#087A35] shrink-0" />
                      <span className="w-28 font-bold text-slate-600">Valid Upto</span>
                      <span className="font-extrabold text-[#087A35]">: {validUptoText} ({volunteer.totalHours} hrs logged)</span>
                    </div>
                  </div>

                  {/* Automatic Round NGO Seal */}
                  <div className="col-span-3 flex justify-center">
                    <div className="relative w-28 h-28 flex items-center justify-center">
                      <svg viewBox="0 0 120 120" className="w-full h-full">
                        <defs>
                          <path id={`${sealUid}-top`} d="M 16,60 A 44,44 0 1,1 104,60" />
                          <path id={`${sealUid}-bot`} d="M 104,60 A 44,44 0 1,1 16,60" />
                        </defs>
                        <circle cx="60" cy="60" r="56" fill="#ECFDF5" stroke="#087A35" strokeWidth="2.5" />
                        <circle cx="60" cy="60" r="51" fill="none" stroke="#087A35" strokeWidth="1" strokeDasharray="3 2" />
                        <circle cx="60" cy="60" r="31" fill="#ffffff" stroke="#D4AF37" strokeWidth="1.2" />
                        <text fill="#065F46" fontSize="7.5" fontWeight="900" letterSpacing="0.8">
                          <textPath href={`#${sealUid}-top`} startOffset="50%" textAnchor="middle">
                            {org.orgName.toUpperCase().slice(0, 26)}
                          </textPath>
                        </text>
                        <text fill="#065F46" fontSize="6.5" fontWeight="800" letterSpacing="0.7">
                          <textPath href={`#${sealUid}-bot`} startOffset="50%" textAnchor="middle">
                            OFFICIAL SEAL • VOLUNTEER
                          </textPath>
                        </text>
                      </svg>
                      <img src={org.logoSrc} alt={`${org.orgName} Seal`} onError={(e) => { const img = e.currentTarget as HTMLImageElement; if (!img.src.endsWith('/assets/grow-india-logo.svg')) img.src = '/assets/grow-india-logo.svg'; }} className="absolute w-10 h-10 object-contain rounded-full bg-white p-0.5" />
                    </div>
                  </div>

                  {/* Creator Signature */}
                  <div className="col-span-4 text-center">
                    <p className="font-serif italic text-2xl text-[#1E3A8A] leading-none select-none">
                      {org.managerName.split(' ')[0]}
                    </p>
                    <div className="mx-auto mt-1 w-44 border-t border-slate-400 pt-1">
                      <p className="text-sm font-extrabold text-[#0B2545]">{org.managerName}</p>
                      <p className="text-xs font-semibold text-slate-600">{org.managerDesignation}</p>
                    </div>
                  </div>
                </div>

                {/* Footer Slogan + Registered Office Address */}
                <div className="mt-4 flex flex-col items-center gap-1.5">
                  <div className="px-8 py-1.5 rounded-full bg-gradient-to-r from-[#064E23] via-[#087A35] to-[#15803D] border border-[#D4AF37] text-white text-xs font-serif font-semibold">
                    Together for an Educated, Empowered and Inclusive India
                  </div>
                  <p className="flex items-center justify-center gap-1.5 text-[10.5px] font-bold text-slate-700 text-center">
                    <MapPin className="w-3.5 h-3.5 text-[#087A35] shrink-0" />
                    <span>Registered Office: {NGO_CERTIFICATE_ADDRESS}</span>
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
