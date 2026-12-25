import React, { useState } from 'react';
import { Check, CheckCircle2, Copy, Printer } from 'lucide-react';
import { formatInrFromPaise } from '../../utils/subscription';

export interface JobApplicationReceipt {
  id: string;
  applicationNumber: string;
  jobPost: string;
  category: string;
  feePaise: number;
  paymentReference?: string;
  paymentGateway: 'Razorpay' | 'UPI';
  status: string;
  createdAt?: string;
  applicantName: string;
  fatherName: string;
  motherName: string;
  gender: string;
  dateOfBirth: string;
  email: string;
  mobile: string;
  alternateMobile: string;
  aadhaarNumber: string;
  tenthMarks: string;
  tenthBoard: string;
  tenthPassingYear: string;
  twelfthMarks: string;
  twelfthBoard: string;
  twelfthPassingYear: string;
  ugDegree?: string;
  ugUniversity?: string;
  ugPassingYear?: string;
  ugMarks?: string;
  pgDegree?: string;
  pgUniversity?: string;
  pgPassingYear?: string;
  pgMarks?: string;
  diplomaItiType: string;
  diplomaItiDetails: string;
  diplomaItiBoard: string;
  diplomaItiPassingYear: string;
  qualification: string;
  experienceCategory: string;
  experience: string;
  state: string;
  district: string;
  block: string;
  city: string;
  pinCode: string;
  address: string;
  photoDataUrl: string;
  signatureDataUrl: string;
  resumeFileName: string;
}

interface NgoJobApplicationReceiptSheetProps {
  receipt: JobApplicationReceipt;
  organizationName: string;
  organizationLogoUrl?: string | null;
  organizationTagline?: string;
  organizationAddress?: string;
  organizationRegCode?: string;
  onClose: () => void;
}

function formatDisplayDate(isoDate?: string): string {
  if (!isoDate) return '—';
  const parts = isoDate.split('-');
  if (parts.length === 3) return `${parts[2]}/${parts[1]}/${parts[0]}`;
  return isoDate;
}

export function printJobApplicationForm(
  receipt: JobApplicationReceipt,
  org: {
    organizationName: string;
    organizationLogoUrl?: string | null;
    organizationTagline?: string;
    organizationAddress?: string;
    organizationRegCode?: string;
  },
): void {
  const win = window.open('', '_blank', 'width=900,height=1040');
  if (!win) {
    window.print();
    return;
  }
  const esc = (s: string) =>
    String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const logoSrc = org.organizationLogoUrl
    ? (org.organizationLogoUrl.startsWith('http') || org.organizationLogoUrl.startsWith('data:')
      ? org.organizationLogoUrl
      : `${window.location.origin}${org.organizationLogoUrl}`)
    : `${window.location.origin}/assets/grow-india-logo.svg`;
  const submittedDateStr = receipt.createdAt
    ? new Date(receipt.createdAt).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })
    : new Date().toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' });
  const amountFormatted = (receipt.feePaise / 100).toFixed(2);

  win.document.write(`<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <title>Application Form - ${esc(receipt.applicationNumber)}</title>
  <style>
    * { box-sizing: border-box; }
    body { font-family: Arial, Helvetica, sans-serif; color: #111827; margin: 0; padding: 18px; background: #fff; font-size: 12px; line-height: 1.45; }
    .sheet { max-width: 790px; margin: 0 auto; border: 1.5px solid #1e3a8a; }
    .top-notice { margin: 12px 16px; border: 1px solid #9ca3af; background: #f8fafc; padding: 8px 12px; font-size: 11px; }
    .hdr { display: flex; align-items: center; justify-content: space-between; gap: 14px; padding: 12px 18px; border-bottom: 1.5px solid #cbd5e1; }
    .hdr-left { display: flex; align-items: center; gap: 12px; }
    .hdr img { width: 64px; height: 64px; object-fit: contain; border: 1px solid #e2e8f0; border-radius: 6px; padding: 3px; }
    .hdr h1 { margin: 0; font-size: 17px; color: #0b2545; text-transform: uppercase; letter-spacing: 0.3px; }
    .hdr p { margin: 2px 0 0; font-size: 11px; color: #475569; }
    .status-note { padding: 8px 18px; font-size: 11.5px; background: #f0fdf4; border-bottom: 1px solid #bbf7d0; color: #166534; }
    .bar { background: #1d4ed8; color: #fff; font-weight: 700; padding: 7px 18px; font-size: 13px; letter-spacing: 0.3px; }
    .sec { padding: 14px 18px 8px; }
    .sec-title { font-size: 14px; font-weight: 700; color: #1e293b; border-bottom: 1px solid #94a3b8; padding-bottom: 4px; margin: 0 0 10px; }
    .personal-wrap { display: flex; justify-content: space-between; gap: 16px; align-items: flex-start; }
    .kv-table { width: 100%; border-collapse: collapse; }
    .kv-table td { padding: 3.5px 6px; vertical-align: top; }
    .kv-table td.lbl { width: 215px; text-align: right; color: #334155; padding-right: 12px; }
    .kv-table td.val { font-weight: 700; color: #0f172a; }
    .photo-box { width: 112px; flex-shrink: 0; text-align: center; }
    .photo-box img { width: 104px; height: 124px; object-fit: cover; border: 1.5px solid #475569; display: block; margin: 0 auto; }
    .photo-box span { display: block; margin-top: 4px; font-size: 11px; color: #334155; font-weight: 600; }
    .edu-table { width: 100%; border-collapse: collapse; margin-top: 8px; font-size: 11.5px; }
    .edu-table th, .edu-table td { border: 1px solid #334155; padding: 6px 8px; text-align: left; }
    .edu-table th { background: #f1f5f9; font-weight: 700; color: #0f172a; }
    .decl { font-size: 11.5px; color: #1f2937; text-align: justify; margin: 6px 0 14px; }
    .sig-row { display: flex; justify-content: flex-end; margin-top: 8px; padding-bottom: 10px; }
    .sig-box { text-align: center; width: 160px; }
    .sig-box img { max-width: 148px; max-height: 58px; object-fit: contain; border: 1px solid #94a3b8; padding: 4px; background: #fff; }
    .sig-box span { display: block; margin-top: 4px; font-size: 11px; color: #334155; font-weight: 600; }
    .ftr { border-top: 1px solid #cbd5e1; padding: 8px 18px; display: flex; justify-content: space-between; font-size: 10px; color: #64748b; }
    @media print { body { padding: 0; } }
  </style>
</head>
<body>
  <div class="sheet">
    <div class="top-notice">
      <strong>Thanks for submitting your Application Form (${esc(receipt.applicationNumber)})</strong> which can be used for all future correspondence.<br/>
      <strong>Amount:</strong> ₹${esc(amountFormatted)} &nbsp;&nbsp;|&nbsp;&nbsp; <strong>Payment Transaction No:</strong> ${esc(receipt.paymentReference || 'Recorded')} &nbsp;&nbsp;|&nbsp;&nbsp; <strong>Submitted On:</strong> ${esc(submittedDateStr)}
    </div>

    <div class="hdr">
      <div class="hdr-left">
        <img src="${esc(logoSrc)}" alt="Logo" />
        <div>
          <h1>${esc(org.organizationName)}</h1>
          <p>${esc(org.organizationTagline || 'Official Recruitment & Coordinator Portal')}</p>
          ${org.organizationRegCode || org.organizationAddress ? `<p>${esc([org.organizationRegCode ? `Reg: ${org.organizationRegCode}` : '', org.organizationAddress || ''].filter(Boolean).join(' · '))}</p>` : ''}
        </div>
      </div>
      <div style="text-align:right;font-size:11px">
        <div style="font-weight:700;color:#1d4ed8">APPLICATION / ENROLMENT NO.</div>
        <div style="font-family:monospace;font-size:16px;font-weight:900;color:#0b2545">${esc(receipt.applicationNumber)}</div>
      </div>
    </div>

    <div class="status-note">
      <strong>Note :</strong> Application form has been submitted successfully. Payment is successful.
    </div>

    <div class="bar">Application Form — ${esc(receipt.jobPost)}</div>

    <div class="sec">
      <h2 class="sec-title">Personal Details</h2>
      <div class="personal-wrap">
        <table class="kv-table">
          <tr><td class="lbl">Application / Enrolment Number:</td><td class="val">${esc(receipt.applicationNumber)}</td></tr>
          <tr><td class="lbl">Post Applied For:</td><td class="val">${esc(receipt.jobPost)}</td></tr>
          <tr><td class="lbl">Nationality:</td><td class="val">Indian</td></tr>
          <tr><td class="lbl">Name of The Candidate:</td><td class="val">${esc(receipt.applicantName.toUpperCase())}</td></tr>
          <tr><td class="lbl">Father's Name:</td><td class="val">${esc(receipt.fatherName.toUpperCase())}</td></tr>
          ${receipt.motherName ? `<tr><td class="lbl">Mother's Name:</td><td class="val">${esc(receipt.motherName.toUpperCase())}</td></tr>` : ''}
          <tr><td class="lbl">Gender:</td><td class="val">${esc(receipt.gender)}</td></tr>
          <tr><td class="lbl">Category:</td><td class="val">${esc(receipt.category)}</td></tr>
          <tr><td class="lbl">Date of Birth:</td><td class="val">${esc(formatDisplayDate(receipt.dateOfBirth))}</td></tr>
          <tr><td class="lbl">Email ID:</td><td class="val">${esc(receipt.email)}</td></tr>
          <tr><td class="lbl">Mobile No:</td><td class="val">${esc(receipt.mobile)}</td></tr>
          ${receipt.alternateMobile ? `<tr><td class="lbl">Alternate / WhatsApp Mobile:</td><td class="val">${esc(receipt.alternateMobile)}</td></tr>` : ''}
          <tr><td class="lbl">Aadhaar Number:</td><td class="val">${esc(receipt.aadhaarNumber)}</td></tr>
        </table>
        ${receipt.photoDataUrl ? `<div class="photo-box"><img src="${receipt.photoDataUrl}" alt="Candidate Photo" /><span>Photo</span></div>` : ''}
      </div>
    </div>

    <div class="sec">
      <h2 class="sec-title">Present Address</h2>
      <table class="kv-table">
        <tr><td class="lbl">Address:</td><td class="val">${esc(receipt.address.toUpperCase())}</td></tr>
        <tr><td class="lbl">State / UT:</td><td class="val">${esc(receipt.state.toUpperCase())}</td></tr>
        <tr><td class="lbl">District:</td><td class="val">${esc(receipt.district)}</td></tr>
        <tr><td class="lbl">Block / Tehsil:</td><td class="val">${esc(receipt.block)}</td></tr>
        <tr><td class="lbl">City / Village:</td><td class="val">${esc(receipt.city)}</td></tr>
        <tr><td class="lbl">Pincode:</td><td class="val">${esc(receipt.pinCode)}</td></tr>
      </table>
    </div>

    <div class="sec">
      <h2 class="sec-title">Educational Qualification Details</h2>
      <div style="margin-bottom:6px">Highest Qualification: <strong>${esc(receipt.qualification)}</strong></div>
      <table class="edu-table">
        <thead>
          <tr>
            <th style="width:22%">Qualification</th>
            <th style="width:34%">Board / Organisation / University</th>
            <th style="width:14%">Year of Passing</th>
            <th>Marks / Percentage / Details</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td><strong>10th (High School)</strong></td>
            <td>${esc(receipt.tenthBoard || '—')}</td>
            <td>${esc(receipt.tenthPassingYear || '—')}</td>
            <td>${esc(receipt.tenthMarks)}</td>
          </tr>
          <tr>
            <td><strong>12th (Higher Secondary)</strong></td>
            <td>${esc(receipt.twelfthBoard || '—')}</td>
            <td>${esc(receipt.twelfthPassingYear || '—')}</td>
            <td>${esc(receipt.twelfthMarks)}</td>
          </tr>
          ${receipt.ugDegree || receipt.ugUniversity || receipt.ugMarks ? `<tr>
            <td><strong>UG (${esc(receipt.ugDegree || 'Under Graduation')})</strong></td>
            <td>${esc(receipt.ugUniversity || '—')}</td>
            <td>${esc(receipt.ugPassingYear || '—')}</td>
            <td>${esc(receipt.ugMarks || '—')}</td>
          </tr>` : ''}
          ${receipt.pgDegree || receipt.pgUniversity || receipt.pgMarks ? `<tr>
            <td><strong>PG (${esc(receipt.pgDegree || 'Post Graduation')})</strong></td>
            <td>${esc(receipt.pgUniversity || '—')}</td>
            <td>${esc(receipt.pgPassingYear || '—')}</td>
            <td>${esc(receipt.pgMarks || '—')}</td>
          </tr>` : ''}
          <tr>
            <td><strong>${esc(receipt.diplomaItiType === 'None' ? 'Diploma / Polytechnic / ITI' : receipt.diplomaItiType)}</strong></td>
            <td>${esc(receipt.diplomaItiType === 'None' ? 'Not Applicable' : (receipt.diplomaItiBoard || '—'))}</td>
            <td>${esc(receipt.diplomaItiType === 'None' ? '—' : (receipt.diplomaItiPassingYear || '—'))}</td>
            <td>${esc(receipt.diplomaItiType === 'None' ? '—' : receipt.diplomaItiDetails)}</td>
          </tr>
        </tbody>
      </table>
    </div>

    <div class="sec">
      <h2 class="sec-title">Work &amp; Experience Details</h2>
      <table class="kv-table">
        <tr><td class="lbl">Experience Category:</td><td class="val">${esc(receipt.experienceCategory)}</td></tr>
        <tr><td class="lbl">Experience Details:</td><td class="val">${esc(receipt.experience || 'N/A')}</td></tr>
      </table>
    </div>

    <div class="sec">
      <h2 class="sec-title">Payment &amp; Attachment Details</h2>
      <table class="kv-table">
        <tr><td class="lbl">Payment Mode:</td><td class="val">Online</td></tr>
        <tr><td class="lbl">Payment Gateway:</td><td class="val">${esc(receipt.paymentGateway)}</td></tr>
        <tr><td class="lbl">Amount Paid:</td><td class="val">₹${esc(amountFormatted)}</td></tr>
        <tr><td class="lbl">Payment Status:</td><td class="val" style="color:#15803d">SUCCESS</td></tr>
        <tr><td class="lbl">Payment Transaction No:</td><td class="val">${esc(receipt.paymentReference || 'Recorded')}</td></tr>
        <tr><td class="lbl">Uploaded Documents:</td><td class="val">Passport Photo (Attached), Signature (Attached), Resume (${esc(receipt.resumeFileName)})</td></tr>
      </table>
    </div>

    <div class="sec">
      <h2 class="sec-title">Declaration</h2>
      <p class="decl">
        I do hereby declare that the above information filled in the application form is true and correct to the best of my knowledge.
        I do affirm and declare that I have applied for the post of <strong>${esc(receipt.jobPost)}</strong> at <strong>${esc(org.organizationName)}</strong>
        as per the recruitment rules. If any of the above information is found wrong, my candidature may be cancelled.
      </p>
      <div class="sig-row">
        <div class="sig-box">
          ${receipt.signatureDataUrl ? `<img src="${receipt.signatureDataUrl}" alt="Candidate Signature" />` : '<div style="height:44px;border:1px solid #cbd5e1"></div>'}
          <span>Candidate Signature</span>
        </div>
      </div>
    </div>

    <div class="ftr">
      <span>${esc(org.organizationName)} — Official Recruitment Confirmation</span>
      <span>Application No: ${esc(receipt.applicationNumber)}</span>
    </div>
  </div>
</body>
</html>`);
  win.document.close();
  win.focus();
  window.setTimeout(() => { try { win.print(); } catch {} }, 350);
}

export const NgoJobApplicationReceiptSheet: React.FC<NgoJobApplicationReceiptSheetProps> = ({
  receipt,
  organizationName,
  organizationLogoUrl,
  organizationTagline,
  organizationAddress,
  organizationRegCode,
  onClose,
}) => {
  const [copiedId, setCopiedId] = useState(false);
  const handlePrint = () =>
    printJobApplicationForm(receipt, {
      organizationName,
      organizationLogoUrl,
      organizationTagline,
      organizationAddress,
      organizationRegCode,
    });

  return (
    <div className="space-y-5">
      {/* Top Success Notice & Print Action */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border-2 border-emerald-300 bg-emerald-50/90 p-4">
        <div className="flex items-start gap-3">
          <CheckCircle2 className="mt-0.5 h-6 w-6 shrink-0 text-[#087A35]" />
          <div className="text-xs">
            <p className="font-black text-[#065F2A]">
              Note : Application form has been submitted successfully. Payment is successful.
            </p>
            <p className="mt-1 font-semibold text-slate-700">
              Thanks for submitting your Application Form{' '}
              <span className="font-mono font-black text-[#0B2545]">{receipt.applicationNumber}</span>{' '}
              which can be used for all future correspondence.
            </p>
            <p className="mt-1 text-[11px] font-bold text-slate-600">
              Amount: <span className="text-[#065F2A]">{formatInrFromPaise(receipt.feePaise)}</span>
              {' · '}
              Payment Transaction No:{' '}
              <span className="font-mono text-[#0B2545]">{receipt.paymentReference || 'Recorded'}</span>
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              void navigator.clipboard?.writeText(receipt.applicationNumber);
              setCopiedId(true);
              window.setTimeout(() => setCopiedId(false), 2000);
            }}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-emerald-300 bg-white px-3 py-2 text-xs font-bold text-[#065F2A] hover:bg-emerald-50"
          >
            {copiedId ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
            {copiedId ? 'Copied ID' : `Copy ${receipt.applicationNumber}`}
          </button>
          <button
            type="button"
            onClick={handlePrint}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-[#0B2545] px-4 py-2 text-xs font-black text-white shadow-xs hover:bg-[#1D4ED8]"
          >
            <Printer className="h-4 w-4" /> Print Form / Save PDF
          </button>
        </div>
      </div>

      {/* Official Application Form Sheet */}
      <div className="overflow-hidden rounded-xl border-2 border-[#1D4ED8]/30 bg-white">
        <div className="bg-[#1D4ED8] px-5 py-2.5 text-sm font-black text-white">
          Application Form — {receipt.jobPost}
        </div>

        <div className="space-y-6 p-5 sm:p-6">
          {/* Personal Details + Photo */}
          <div>
            <h2 className="border-b border-slate-300 pb-1.5 text-sm font-black text-[#0B2545]">Personal Details</h2>
            <div className="mt-3 flex flex-col-reverse gap-5 sm:flex-row sm:items-start sm:justify-between">
              <div className="grid flex-1 grid-cols-1 gap-x-6 gap-y-2 text-xs sm:grid-cols-2">
                <div><span className="text-slate-500">Application / Enrolment Number:</span> <strong className="font-mono text-[#0B2545]">{receipt.applicationNumber}</strong></div>
                <div><span className="text-slate-500">Post Applied For:</span> <strong className="text-[#0B2545]">{receipt.jobPost}</strong></div>
                <div><span className="text-slate-500">Name of The Candidate:</span> <strong className="uppercase text-[#0B2545]">{receipt.applicantName}</strong></div>
                <div><span className="text-slate-500">Nationality:</span> <strong className="text-[#0B2545]">Indian</strong></div>
                <div><span className="text-slate-500">Father&apos;s Name:</span> <strong className="uppercase text-[#0B2545]">{receipt.fatherName}</strong></div>
                {receipt.motherName && (
                  <div><span className="text-slate-500">Mother&apos;s Name:</span> <strong className="uppercase text-[#0B2545]">{receipt.motherName}</strong></div>
                )}
                <div><span className="text-slate-500">Gender:</span> <strong className="text-[#0B2545]">{receipt.gender}</strong></div>
                <div><span className="text-slate-500">Category:</span> <strong className="text-[#0B2545]">{receipt.category}</strong></div>
                <div><span className="text-slate-500">Date of Birth:</span> <strong className="text-[#0B2545]">{formatDisplayDate(receipt.dateOfBirth)}</strong></div>
                <div><span className="text-slate-500">Email ID:</span> <strong className="text-[#0B2545]">{receipt.email}</strong></div>
                <div><span className="text-slate-500">Mobile No:</span> <strong className="text-[#0B2545]">{receipt.mobile}</strong></div>
                {receipt.alternateMobile && (
                  <div><span className="text-slate-500">Alternate / WhatsApp Mobile:</span> <strong className="text-[#0B2545]">{receipt.alternateMobile}</strong></div>
                )}
                <div><span className="text-slate-500">Aadhaar Number:</span> <strong className="font-mono text-[#0B2545]">{receipt.aadhaarNumber}</strong></div>
              </div>

              {receipt.photoDataUrl && (
                <div className="shrink-0 text-center">
                  <img
                    src={receipt.photoDataUrl}
                    alt="Candidate"
                    className="mx-auto h-32 w-28 rounded border-2 border-slate-400 object-cover"
                  />
                  <p className="mt-1 text-[11px] font-bold text-slate-600">Photo</p>
                </div>
              )}
            </div>
          </div>

          {/* Present Address */}
          <div>
            <h2 className="border-b border-slate-300 pb-1.5 text-sm font-black text-[#0B2545]">Present Address</h2>
            <div className="mt-3 grid grid-cols-1 gap-x-6 gap-y-2 text-xs sm:grid-cols-2">
              <div className="sm:col-span-2"><span className="text-slate-500">Address:</span> <strong className="uppercase text-[#0B2545]">{receipt.address}</strong></div>
              <div><span className="text-slate-500">State / UT:</span> <strong className="uppercase text-[#0B2545]">{receipt.state}</strong></div>
              <div><span className="text-slate-500">District:</span> <strong className="text-[#0B2545]">{receipt.district}</strong></div>
              <div><span className="text-slate-500">Block / Tehsil:</span> <strong className="text-[#0B2545]">{receipt.block}</strong></div>
              <div><span className="text-slate-500">City / Village:</span> <strong className="text-[#0B2545]">{receipt.city}</strong></div>
              <div><span className="text-slate-500">Pincode:</span> <strong className="text-[#0B2545]">{receipt.pinCode}</strong></div>
            </div>
          </div>

          {/* Educational Qualification Details Table */}
          <div>
            <h2 className="border-b border-slate-300 pb-1.5 text-sm font-black text-[#0B2545]">Educational Qualification Details</h2>
            <p className="mt-2 text-xs text-slate-700">
              Highest Qualification: <strong className="text-[#0B2545]">{receipt.qualification}</strong>
            </p>
            <div className="mt-2.5 overflow-x-auto">
              <table className="w-full border-collapse border border-slate-400 text-xs">
                <thead>
                  <tr className="bg-slate-100 text-left text-[#0B2545]">
                    <th className="border border-slate-400 px-3 py-2 font-black">Qualification</th>
                    <th className="border border-slate-400 px-3 py-2 font-black">Board / Organisation / University</th>
                    <th className="border border-slate-400 px-3 py-2 font-black">Year of Passing</th>
                    <th className="border border-slate-400 px-3 py-2 font-black">Marks / Percentage / Details</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td className="border border-slate-400 px-3 py-2 font-bold">10th (High School)</td>
                    <td className="border border-slate-400 px-3 py-2">{receipt.tenthBoard || '—'}</td>
                    <td className="border border-slate-400 px-3 py-2">{receipt.tenthPassingYear || '—'}</td>
                    <td className="border border-slate-400 px-3 py-2 font-bold">{receipt.tenthMarks}</td>
                  </tr>
                  <tr>
                    <td className="border border-slate-400 px-3 py-2 font-bold">12th (Higher Secondary)</td>
                    <td className="border border-slate-400 px-3 py-2">{receipt.twelfthBoard || '—'}</td>
                    <td className="border border-slate-400 px-3 py-2">{receipt.twelfthPassingYear || '—'}</td>
                    <td className="border border-slate-400 px-3 py-2 font-bold">{receipt.twelfthMarks}</td>
                  </tr>
                  {(receipt.ugDegree || receipt.ugUniversity || receipt.ugMarks) && (
                    <tr>
                      <td className="border border-slate-400 px-3 py-2 font-bold">UG ({receipt.ugDegree || 'Under Graduation'})</td>
                      <td className="border border-slate-400 px-3 py-2">{receipt.ugUniversity || '—'}</td>
                      <td className="border border-slate-400 px-3 py-2">{receipt.ugPassingYear || '—'}</td>
                      <td className="border border-slate-400 px-3 py-2 font-bold">{receipt.ugMarks || '—'}</td>
                    </tr>
                  )}
                  {(receipt.pgDegree || receipt.pgUniversity || receipt.pgMarks) && (
                    <tr>
                      <td className="border border-slate-400 px-3 py-2 font-bold">PG ({receipt.pgDegree || 'Post Graduation'})</td>
                      <td className="border border-slate-400 px-3 py-2">{receipt.pgUniversity || '—'}</td>
                      <td className="border border-slate-400 px-3 py-2">{receipt.pgPassingYear || '—'}</td>
                      <td className="border border-slate-400 px-3 py-2 font-bold">{receipt.pgMarks || '—'}</td>
                    </tr>
                  )}
                  <tr>
                    <td className="border border-slate-400 px-3 py-2 font-bold">
                      {receipt.diplomaItiType === 'None' ? 'Diploma / Polytechnic / ITI' : receipt.diplomaItiType}
                    </td>
                    <td className="border border-slate-400 px-3 py-2">
                      {receipt.diplomaItiType === 'None' ? 'Not Applicable' : (receipt.diplomaItiBoard || '—')}
                    </td>
                    <td className="border border-slate-400 px-3 py-2">
                      {receipt.diplomaItiType === 'None' ? '—' : (receipt.diplomaItiPassingYear || '—')}
                    </td>
                    <td className="border border-slate-400 px-3 py-2 font-bold">
                      {receipt.diplomaItiType === 'None' ? '—' : receipt.diplomaItiDetails}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>

          {/* Work & Experience + Payment Details */}
          <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
            <div>
              <h2 className="border-b border-slate-300 pb-1.5 text-sm font-black text-[#0B2545]">Work &amp; Experience Details</h2>
              <div className="mt-2.5 space-y-1.5 text-xs">
                <div><span className="text-slate-500">Experience Category:</span> <strong className="text-[#0B2545]">{receipt.experienceCategory}</strong></div>
                <div><span className="text-slate-500">Experience Details:</span> <strong className="text-[#0B2545]">{receipt.experience || 'N/A'}</strong></div>
                <div><span className="text-slate-500">Resume / CV:</span> <strong className="text-[#065F2A]">✓ {receipt.resumeFileName}</strong></div>
              </div>
            </div>

            <div>
              <h2 className="border-b border-slate-300 pb-1.5 text-sm font-black text-[#0B2545]">Payment Details</h2>
              <div className="mt-2.5 space-y-1.5 text-xs">
                <div><span className="text-slate-500">Payment Mode:</span> <strong className="text-[#0B2545]">Online ({receipt.paymentGateway})</strong></div>
                <div><span className="text-slate-500">Amount Paid:</span> <strong className="text-[#065F2A]">{formatInrFromPaise(receipt.feePaise)}</strong></div>
                <div><span className="text-slate-500">Payment Status:</span> <strong className="text-[#065F2A]">SUCCESS</strong></div>
                <div><span className="text-slate-500">Payment Transaction No:</span> <strong className="font-mono text-[#0B2545]">{receipt.paymentReference || 'Recorded'}</strong></div>
              </div>
            </div>
          </div>

          {/* Declaration & Candidate Signature */}
          <div>
            <h2 className="border-b border-slate-300 pb-1.5 text-sm font-black text-[#0B2545]">Declaration</h2>
            <p className="mt-2 text-xs leading-relaxed text-slate-700">
              I do hereby declare that the above information filled in the application form is true and correct to the best of my knowledge.
              I do affirm and declare that I have applied for the post of <strong>{receipt.jobPost}</strong> at <strong>{organizationName}</strong>{' '}
              as per the recruitment rules. If any of the above information is found wrong, my candidature may be cancelled.
            </p>
            <div className="mt-4 flex justify-end">
              <div className="text-center">
                {receipt.signatureDataUrl && (
                  <img
                    src={receipt.signatureDataUrl}
                    alt="Candidate Signature"
                    className="mx-auto h-14 max-w-44 rounded border border-slate-300 bg-white object-contain p-1"
                  />
                )}
                <p className="mt-1 text-[11px] font-bold text-slate-600">Candidate Signature</p>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Bottom Action Buttons */}
      <div className="flex flex-wrap justify-center gap-3 pt-1">
        <button
          type="button"
          onClick={handlePrint}
          className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-[#0B2545] px-6 py-2.5 text-xs font-black text-white shadow-sm hover:bg-[#1D4ED8]"
        >
          <Printer className="h-4 w-4" /> Print Form / Save PDF
        </button>
        <button
          type="button"
          onClick={onClose}
          className="cursor-pointer rounded-xl border border-slate-300 bg-white px-5 py-2.5 text-xs font-extrabold text-slate-700 hover:bg-slate-50"
        >
          Back to Website
        </button>
      </div>
    </div>
  );
};
