import React, { useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  Copy,
  Download,
  LogIn,
  Printer,
  ShieldCheck,
  UserPlus,
} from 'lucide-react';
import type { ExamApplicationFormData, ExamReceipt } from './types';

interface ApplicationSuccessViewProps {
  receipt: ExamReceipt;
  data: ExamApplicationFormData;
  isPaidExam: boolean;
  studentLoginHref: string;
  onSwitchToOtr?: () => void;
  onClose: () => void;
}

export const ApplicationSuccessView: React.FC<ApplicationSuccessViewProps> = ({
  receipt,
  data,
  isPaidExam,
  studentLoginHref,
  onSwitchToOtr,
  onClose,
}) => {
  const [copied, setCopied] = useState(false);

  const handleCopyAppNo = () => {
    navigator.clipboard?.writeText(receipt.applicationNumber).catch(() => undefined);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleDownloadPdf = () => {
    if (!receipt.pdfBase64) {
      window.print();
      return;
    }
    try {
      const binary = atob(receipt.pdfBase64);
      const bytes = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
      const blob = new Blob([bytes], { type: 'application/pdf' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `${receipt.applicationNumber}-${receipt.examCode}.pdf`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch {
      window.print();
    }
  };

  return (
    <div className="mx-auto max-w-3xl space-y-6 py-4">
      <div className="text-center">
        <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-[#15945B]/15 text-[#15945B]">
          <CheckCircle2 className="h-9 w-9" />
        </div>
        <span className="mt-3 inline-flex items-center gap-1.5 rounded-full border border-[#15945B]/30 bg-[#15945B]/10 px-3 py-1 text-[10px] font-extrabold uppercase tracking-widest text-[#15945B]">
          Official Acknowledgement Receipt
        </span>
        <h2 className="mt-2 text-2xl font-black tracking-tight text-[#201A3B] sm:text-3xl">
          Application Submitted Successfully
        </h2>
        <p className="mt-1 text-xs font-medium text-slate-600">
          {receipt.emailDelivery === 'sent'
            ? `Your confirmation PDF has been emailed to ${data.email.trim().toLowerCase()}.`
            : 'Save your Application Number below and download your confirmation PDF for future reference.'}
        </p>
      </div>

      {/* Prominent Application Number Card */}
      <div className="rounded-2xl border-2 border-[#15945B]/35 bg-[#15945B]/[0.04] p-6 text-center">
        <p className="text-[11px] font-extrabold uppercase tracking-wider text-[#15945B]">
          Application Number
        </p>
        <div className="mt-2 flex flex-wrap items-center justify-center gap-3">
          <span className="font-mono text-2xl font-black tracking-wider text-[#201A3B] sm:text-3xl">
            {receipt.applicationNumber}
          </span>
          <button
            type="button"
            onClick={handleCopyAppNo}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#15945B]/35 bg-white px-3.5 py-1.5 text-xs font-bold text-[#15945B] shadow-2xs transition hover:bg-[#15945B]/10 print:hidden"
          >
            <Copy className="h-3.5 w-3.5" /> {copied ? 'Copied!' : 'Copy'}
          </button>
        </div>

        <div className="mt-4 flex flex-wrap justify-center gap-2.5 print:hidden">
          <button
            type="button"
            onClick={handleDownloadPdf}
            className="inline-flex items-center gap-2 rounded-xl bg-[#351078] px-4 py-2.5 text-xs font-bold text-white shadow-xs transition hover:bg-[#5126A5]"
          >
            <Download className="h-4 w-4" /> Download Application PDF
          </button>
          {isPaidExam && (
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-2 rounded-xl border border-[#E4E1EF] bg-white px-4 py-2.5 text-xs font-bold text-[#201A3B] transition hover:bg-[#F7F8FC]"
            >
              <Printer className="h-4 w-4 text-[#5126A5]" /> Download Payment Receipt
            </button>
          )}
        </div>
      </div>

      {/* Application Summary Grid */}
      <div className="overflow-hidden rounded-2xl border border-[#E4E1EF] bg-white">
        <div className="border-b border-[#E4E1EF] bg-[#F7F8FC] px-5 py-3">
          <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#351078]">
            Application Summary
          </h3>
        </div>
        <div className="grid grid-cols-1 divide-y divide-[#E4E1EF]/70 text-xs sm:grid-cols-2 sm:divide-x sm:divide-y-0">
          <div className="divide-y divide-[#E4E1EF]/70">
            <div className="flex items-center justify-between gap-3 px-5 py-3">
              <span className="font-medium text-slate-500">Examination</span>
              <span className="text-right font-extrabold text-[#201A3B]">
                {receipt.examName} ({receipt.examCode})
              </span>
            </div>
            <div className="flex items-center justify-between gap-3 px-5 py-3">
              <span className="font-medium text-slate-500">Candidate Name</span>
              <span className="text-right font-bold text-[#201A3B]">{data.candidateName}</span>
            </div>
            <div className="flex items-center justify-between gap-3 px-5 py-3">
              <span className="font-medium text-slate-500">Father / Mother</span>
              <span className="text-right font-bold text-[#201A3B]">
                {data.fatherName} / {data.motherName}
              </span>
            </div>
            <div className="flex items-center justify-between gap-3 px-5 py-3">
              <span className="font-medium text-slate-500">DOB / Gender / Category</span>
              <span className="text-right font-bold text-[#201A3B]">
                {data.dateOfBirth} · {data.gender} · {data.category}
              </span>
            </div>
          </div>
          <div className="divide-y divide-[#E4E1EF]/70">
            <div className="flex items-center justify-between gap-3 px-5 py-3">
              <span className="font-medium text-slate-500">Registered Email</span>
              <span className="text-right font-bold text-[#201A3B] break-all">
                {data.email.trim().toLowerCase()}
              </span>
            </div>
            <div className="flex items-center justify-between gap-3 px-5 py-3">
              <span className="font-medium text-slate-500">Registered Mobile</span>
              <span className="text-right font-mono font-bold text-[#201A3B]">
                +91 {data.phone.replace(/\D/g, '').slice(-10)}
              </span>
            </div>
            <div className="flex items-center justify-between gap-3 px-5 py-3">
              <span className="font-medium text-slate-500">Exam Centres (1st / 2nd)</span>
              <span className="text-right font-bold text-[#201A3B]">
                {data.firstCityPreference} / {data.secondCityPreference}
              </span>
            </div>
            <div className="flex items-center justify-between gap-3 px-5 py-3">
              <span className="font-medium text-slate-500">Medium &amp; Fee</span>
              <span className="text-right font-extrabold text-[#15945B]">
                {data.languageMedium} · {receipt.feeLabel}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Student Portal & OTR Auto-Link Callout */}
      <div className="rounded-2xl border border-[#5126A5]/25 bg-[#351078]/[0.03] p-5 text-center print:hidden">
        <div className="inline-flex items-center gap-2 text-sm font-extrabold text-[#351078]">
          <ShieldCheck className="h-4 w-4 text-[#15945B]" />
          Access Your Student Portal &amp; Admit Card
        </div>
        <p className="mx-auto mt-1.5 max-w-xl text-xs text-slate-600">
          Register for OTR or login using <strong>{data.email.trim().toLowerCase()}</strong> or{' '}
          <strong>{data.phone.replace(/\D/g, '').slice(-10)}</strong> — this exam application will automatically appear in your Student Portal dashboard.
        </p>

        <div className="mt-4 flex flex-wrap justify-center gap-3">
          {onSwitchToOtr && (
            <button
              type="button"
              onClick={onSwitchToOtr}
              className="inline-flex items-center gap-2 rounded-xl bg-[#351078] px-5 py-2.5 text-xs font-extrabold text-white shadow-sm transition hover:bg-[#5126A5]"
            >
              <UserPlus className="h-4 w-4" />
              Complete OTR Registration (Auto-Link Exam)
              <ArrowRight className="h-4 w-4" />
            </button>
          )}
          <a
            href={studentLoginHref}
            className="inline-flex items-center gap-2 rounded-xl bg-[#15945B] px-5 py-2.5 text-xs font-extrabold text-white shadow-sm transition hover:bg-[#117A4B]"
          >
            <LogIn className="h-4 w-4" />
            Go to Student Portal
          </a>
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-[#E4E1EF] bg-white px-5 py-2.5 text-xs font-bold text-[#201A3B] transition hover:bg-[#F7F8FC]"
          >
            Back to Website
          </button>
        </div>
      </div>
    </div>
  );
};
