/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useState } from 'react';
import { X, Download, Printer, Copy, Check } from 'lucide-react';
import { NoticeItem } from '../data/portalData';
import { BrandLogo } from './BrandLogo';

interface NoticeDetailModalProps {
  notice: NoticeItem | null;
  onClose: () => void;
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export const NoticeDetailModal: React.FC<NoticeDetailModalProps> = ({ notice, onClose }) => {
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!notice) return undefined;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [notice, onClose]);

  if (!notice) return null;

  const handleCopyRef = () => {
    void navigator.clipboard?.writeText(notice.refNo).then(() => {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    }).catch(() => undefined);
  };

  const handlePrint = () => {
    const printWindow = window.open('', '_blank', 'width=820,height=920');
    if (!printWindow) {
      window.print();
      return;
    }
    const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(notice.refNo)} — ${escapeHtml(notice.title)}</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Georgia, serif; color: #0f172a; margin: 40px auto; max-width: 720px; padding: 0 24px; line-height: 1.65; }
    .letterhead { text-align: center; border-bottom: 2px solid #0f172a; padding-bottom: 14px; margin-bottom: 20px; }
    .letterhead h1 { margin: 0; font-size: 20px; letter-spacing: 0.08em; text-transform: uppercase; }
    .letterhead p { margin: 4px 0 0; font-size: 12px; color: #475569; letter-spacing: 0.12em; text-transform: uppercase; }
    .meta { display: flex; justify-content: space-between; font-size: 13px; margin-bottom: 24px; color: #334155; }
    .kicker { text-align: center; font-size: 12px; font-weight: 700; letter-spacing: 0.2em; text-transform: uppercase; text-decoration: underline; margin-bottom: 14px; }
    .subject { font-size: 16px; font-weight: 700; margin: 0 0 18px; }
    .body { font-size: 14px; white-space: pre-line; margin-bottom: 42px; color: #1e293b; }
    .signoff { display: flex; justify-content: space-between; align-items: flex-end; border-top: 1px solid #cbd5e1; padding-top: 16px; font-size: 12px; color: #475569; }
    .authority { text-align: right; color: #0f172a; }
    .authority strong { display: block; font-size: 13px; }
  </style>
</head>
<body>
  <div class="letterhead">
    <h1>ELTNOY Examination Portal</h1>
    <p>Official Public Notice &amp; Circular</p>
  </div>
  <div class="meta">
    <div><strong>Ref. No.:</strong> ${escapeHtml(notice.refNo)}</div>
    <div><strong>Dated:</strong> ${escapeHtml(notice.date)}</div>
  </div>
  <div class="kicker">Public Notice · ${escapeHtml(notice.category)}</div>
  <h2 class="subject">Subject: ${escapeHtml(notice.title)}</h2>
  <div class="body">${escapeHtml(notice.fullContent)}</div>
  <div class="signoff">
    <div>Electronically issued via ELTNOY Portal.<br />Reference: ${escapeHtml(notice.refNo)}</div>
    <div class="authority">
      <strong>Examination Division</strong>
      ELTNOY Examination Portal
    </div>
  </div>
</body>
</html>`;
    printWindow.document.open();
    printWindow.document.write(html);
    printWindow.document.close();
    printWindow.focus();
    window.setTimeout(() => printWindow.print(), 200);
  };

  const handleDownload = () => {
    const content = [
      'ELTNOY EXAMINATION PORTAL',
      'OFFICIAL PUBLIC NOTICE / CIRCULAR',
      '============================================================',
      `Ref. No. : ${notice.refNo}`,
      `Date     : ${notice.date}`,
      `Category : ${notice.category}`,
      '------------------------------------------------------------',
      `Subject  : ${notice.title}`,
      '------------------------------------------------------------',
      '',
      notice.fullContent,
      '',
      '------------------------------------------------------------',
      'Issued by: Examination Division, ELTNOY Examination Portal',
      'Note: Electronically issued circular; verify using Ref. No.',
    ].join('\n');
    const element = document.createElement('a');
    const file = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const downloadUrl = URL.createObjectURL(file);
    element.href = downloadUrl;
    element.download = `${notice.refNo.replace(/[^a-zA-Z0-9]/g, '_')}_Public_Notice.txt`;
    document.body.appendChild(element);
    element.click();
    document.body.removeChild(element);
    window.setTimeout(() => URL.revokeObjectURL(downloadUrl), 1000);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="notice-modal-subject"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
      className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-slate-950/65 p-3 backdrop-blur-xs sm:p-6"
    >
      <div className="my-6 flex w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
        {/* Clean Institutional Top Bar */}
        <div className="flex items-center justify-between gap-3 border-b border-slate-200 bg-white px-5 py-3.5 sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <BrandLogo compact />
            <div className="hidden h-6 w-px bg-slate-200 sm:block" aria-hidden="true" />
            <div className="min-w-0">
              <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-slate-500">
                Official Circular
              </p>
              <p className="truncate font-mono text-xs font-bold text-slate-900">
                {notice.refNo}
              </p>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              onClick={handleCopyRef}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-100"
            >
              {copied ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5 text-slate-500" />}
              <span className="hidden sm:inline">{copied ? 'Copied' : 'Copy Ref'}</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg p-1.5 text-slate-500 transition hover:bg-slate-100 hover:text-slate-900"
              aria-label="Close notice"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Official Document Sheet */}
        <div className="max-h-[72vh] overflow-y-auto bg-slate-100/80 p-4 sm:p-6">
          <article className="rounded-xl border border-slate-200/90 bg-white px-6 py-7 shadow-xs sm:px-9 sm:py-8">
            {/* Formal Letterhead */}
            <header className="border-b-2 border-slate-900 pb-4 text-center">
              <p className="text-[11px] font-bold uppercase tracking-[0.22em] text-slate-500">
                ELTNOY Examination Portal
              </p>
              <h2 className="mt-1 text-lg font-extrabold tracking-wide text-slate-950 uppercase sm:text-xl">
                Public Notice
              </h2>
            </header>

            {/* Reference & Date Line */}
            <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-4 text-xs text-slate-600">
              <div>
                <span className="font-semibold text-slate-500">Ref. No.: </span>
                <span className="font-mono font-bold text-slate-900">{notice.refNo}</span>
              </div>
              <div className="flex items-center gap-2.5">
                <span className="rounded border border-slate-200 bg-slate-50 px-2 py-0.5 font-semibold text-slate-700">
                  {notice.category}
                </span>
                <span>
                  <span className="font-semibold text-slate-500">Dated: </span>
                  <strong className="text-slate-900">{notice.date}</strong>
                </span>
              </div>
            </div>

            {/* Subject Line */}
            <div className="mt-5">
              <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-slate-500">
                Subject
              </p>
              <h3
                id="notice-modal-subject"
                className="mt-1 text-base font-bold leading-snug text-slate-950 sm:text-lg"
              >
                {notice.title}
              </h3>
            </div>

            {/* Notice Body */}
            <div className="mt-5 whitespace-pre-line text-sm leading-7 text-slate-800 sm:text-[15px]">
              {notice.fullContent}
            </div>

            {/* Official Sign-Off */}
            <footer className="mt-8 flex flex-wrap items-end justify-between gap-4 border-t border-slate-200 pt-5 text-xs text-slate-500">
              <p className="max-w-xs leading-5">
                Electronically issued official circular via ELTNOY Portal. Please cite{' '}
                <span className="font-mono font-semibold text-slate-700">{notice.refNo}</span> for
                any correspondence.
              </p>
              <div className="text-right">
                <p className="font-bold text-slate-900">Examination Division</p>
                <p className="text-slate-500">ELTNOY Examination Portal</p>
              </div>
            </footer>
          </article>
        </div>

        {/* Clean Action Footer */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 bg-white px-5 py-3.5 text-xs sm:px-6">
          <button
            type="button"
            onClick={handlePrint}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 font-semibold text-slate-700 transition hover:bg-slate-50"
          >
            <Printer className="h-4 w-4 text-slate-500" />
            <span>Print / Save PDF</span>
          </button>

          <button
            type="button"
            onClick={handleDownload}
            className="inline-flex items-center gap-1.5 rounded-lg bg-eltnoy-navy-900 px-4 py-2 font-bold text-white transition hover:bg-eltnoy-navy-800"
          >
            <Download className="h-4 w-4" />
            <span>Download Circular</span>
          </button>
        </div>
      </div>
    </div>
  );
};
