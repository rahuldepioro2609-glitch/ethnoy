export interface SolutionSheetQuestion {
  id: string;
  questionText: string;
  questionImageUrl?: string;
  options: string[];
  optionImages?: string[];
  sectionName?: string;
  points: number;
  negativeMarks: number;
  selectedIndex: number | null;
  correctIndex: number;
  isCorrect: boolean;
  explanation?: string;
}

export interface SolutionSheetPayload {
  academyName: string;
  academyTagline?: string;
  academyLogoUrl?: string;
  testTitle: string;
  subject: string;
  studentName: string;
  studentClass?: string;
  studentEmail?: string;
  studentRollOrPhone?: string;
  marksObtained: number;
  maxMarks: number;
  percentage: number;
  accuracy: number;
  correctCount: number;
  wrongCount: number;
  skippedCount: number;
  timeTakenFormatted: string;
  submittedAt?: Date;
  questions: SolutionSheetQuestion[];
}

function escapeHtml(str: string): string {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function optionLetter(idx: number): string {
  return String.fromCharCode(65 + idx);
}

/**
 * Generates and downloads a self-contained, offline-ready Printable Solution Sheet (HTML / Save as PDF)
 * showing the student's chosen answer, the correct answer, and full explanations.
 */
export function downloadSolutionSheet(payload: SolutionSheetPayload): void {
  const dateStr = (payload.submittedAt ?? new Date()).toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });

  const studentMeta = [
    payload.studentClass ? `Class: ${escapeHtml(payload.studentClass)}` : '',
    payload.studentRollOrPhone ? `Roll / ID: ${escapeHtml(payload.studentRollOrPhone)}` : '',
    payload.studentEmail ? `Email: ${escapeHtml(payload.studentEmail.toLowerCase())}` : '',
  ]
    .filter(Boolean)
    .join(' &nbsp;•&nbsp; ');

  const questionsHtml = payload.questions
    .map((q, idx) => {
      const statusBadge =
        q.selectedIndex === null
          ? '<span class="badge badge-skip">Unattempted</span>'
          : q.isCorrect
            ? '<span class="badge badge-ok">Correct</span>'
            : '<span class="badge badge-wrong">Incorrect</span>';

      const yourAnsLabel =
        q.selectedIndex === null
          ? 'Not Attempted'
          : `${optionLetter(q.selectedIndex)}. ${escapeHtml(q.options[q.selectedIndex] ?? '')}`;
      const rightAnsLabel = `${optionLetter(q.correctIndex)}. ${escapeHtml(q.options[q.correctIndex] ?? '')}`;

      const optionsHtml = q.options
        .map((opt, oIdx) => {
          const isCorrectOpt = oIdx === q.correctIndex;
          const isPickedWrong = q.selectedIndex === oIdx && !isCorrectOpt;
          const isPickedRight = q.selectedIndex === oIdx && isCorrectOpt;
          const cls = isCorrectOpt
            ? 'opt opt-correct'
            : isPickedWrong
              ? 'opt opt-wrong'
              : 'opt';
          const tag = isPickedRight
            ? '<span class="opt-tag tag-ok">Your Answer ✓ (Correct)</span>'
            : isCorrectOpt
              ? '<span class="opt-tag tag-ok">Correct Answer ✓</span>'
              : isPickedWrong
                ? '<span class="opt-tag tag-wrong">Your Answer ✗</span>'
                : '';
          const optImg = q.optionImages?.[oIdx]
            ? `<div class="opt-img"><img src="${escapeHtml(q.optionImages[oIdx])}" alt="Option ${optionLetter(oIdx)}" /></div>`
            : '';
          return `<div class="${cls}">
            <div class="opt-row">
              <span class="opt-letter">${optionLetter(oIdx)}</span>
              <span class="opt-text">${escapeHtml(opt)}</span>
              ${tag}
            </div>
            ${optImg}
          </div>`;
        })
        .join('');

      const qImg = q.questionImageUrl
        ? `<div class="q-img"><img src="${escapeHtml(q.questionImageUrl)}" alt="Question ${idx + 1}" /></div>`
        : '';

      const expHtml = q.explanation
        ? `<div class="exp-box"><strong>Explanation:</strong> ${escapeHtml(q.explanation)}</div>`
        : '';

      return `<article class="q-card">
        <div class="q-head">
          <div class="q-num">Q${idx + 1}.${q.sectionName ? ` <span class="sec-pill">${escapeHtml(q.sectionName)}</span>` : ''}</div>
          <div>${statusBadge}</div>
        </div>
        <div class="q-text">${escapeHtml(q.questionText)}</div>
        ${qImg}
        <div class="opts">${optionsHtml}</div>
        <div class="ans-summary">
          <span><strong>Your Answer:</strong> ${yourAnsLabel}</span>
          <span><strong>Correct Answer:</strong> <strong class="text-ok">${rightAnsLabel}</strong></span>
        </div>
        ${expHtml}
      </article>`;
    })
    .join('');

  const logoHtml = payload.academyLogoUrl
    ? `<img src="${escapeHtml(payload.academyLogoUrl)}" alt="${escapeHtml(payload.academyName)}" class="logo" />`
    : `<div class="logo-fallback">${escapeHtml(payload.academyName.slice(0, 2).toUpperCase())}</div>`;

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(payload.studentName)} - ${escapeHtml(payload.testTitle)} Solution Sheet</title>
  <style>
    * { box-sizing: border-box; }
    body {
      margin: 0;
      padding: 24px 16px 48px;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Arial, sans-serif;
      background: #f4f6fb;
      color: #0f172a;
      line-height: 1.5;
    }
    .sheet {
      max-width: 920px;
      margin: 0 auto;
      background: #ffffff;
      border-radius: 18px;
      border: 1px solid #cbd5e1;
      overflow: hidden;
      box-shadow: 0 12px 32px rgba(15, 23, 42, 0.08);
    }
    .print-bar {
      display: flex;
      justify-content: space-between;
      align-items: center;
      padding: 12px 24px;
      background: #0d2254;
      color: #ffffff;
      font-size: 13px;
      font-weight: 700;
    }
    .print-btn {
      background: #f6d365;
      color: #0d2254;
      border: none;
      border-radius: 8px;
      padding: 7px 14px;
      font-size: 12px;
      font-weight: 800;
      cursor: pointer;
    }
    .header {
      padding: 24px 28px;
      border-bottom: 2px solid #e2e8f0;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 16px;
      flex-wrap: wrap;
    }
    .brand { display: flex; align-items: center; gap: 14px; }
    .logo { width: 58px; height: 58px; border-radius: 12px; object-fit: cover; border: 2px solid #c4962e; }
    .logo-fallback {
      width: 58px; height: 58px; border-radius: 12px; background: #0d2254; color: #fff;
      display: flex; align-items: center; justify-content: center; font-weight: 900; font-size: 20px;
    }
    .acad-name { margin: 0; font-size: 20px; font-weight: 900; color: #0d2254; }
    .test-title { margin: 2px 0 0; font-size: 14px; font-weight: 700; color: #475569; }
    .date-box { text-align: right; font-size: 12px; color: #475569; font-weight: 600; }
    .student-box {
      padding: 16px 28px;
      background: #f8fafc;
      border-bottom: 1px solid #e2e8f0;
    }
    .student-name { font-size: 16px; font-weight: 900; color: #0b1e4a; }
    .student-meta { font-size: 12px; color: #475569; margin-top: 2px; font-weight: 600; }
    .kpis {
      display: grid;
      grid-template-columns: repeat(5, minmax(0, 1fr));
      gap: 10px;
      margin-top: 12px;
    }
    .kpi {
      background: #ffffff;
      border: 1px solid #e2e8f0;
      border-radius: 10px;
      padding: 8px 10px;
      text-align: center;
    }
    .kpi-label { font-size: 10px; font-weight: 800; text-transform: uppercase; color: #64748b; }
    .kpi-val { font-size: 15px; font-weight: 900; color: #0d2254; margin-top: 2px; }
    .questions { padding: 20px 28px 28px; }
    .q-card {
      border: 1px solid #e2e8f0;
      border-radius: 14px;
      padding: 16px 18px;
      margin-bottom: 16px;
      page-break-inside: avoid;
    }
    .q-head { display: flex; justify-content: space-between; align-items: center; gap: 10px; margin-bottom: 8px; }
    .q-num { font-size: 13px; font-weight: 900; color: #4f46e5; }
    .sec-pill {
      display: inline-block; margin-left: 6px; padding: 2px 8px; border-radius: 999px;
      background: #ede9fe; color: #5b21b6; font-size: 10.5px; font-weight: 800;
    }
    .badge { padding: 3px 10px; border-radius: 999px; font-size: 11px; font-weight: 800; }
    .badge-ok { background: #dcfce7; color: #166534; }
    .badge-wrong { background: #fee2e2; color: #991b1b; }
    .badge-skip { background: #f1f5f9; color: #475569; }
    .q-text { font-size: 14px; font-weight: 700; color: #0f172a; white-space: pre-wrap; margin-bottom: 10px; }
    .q-img img, .opt-img img { max-height: 220px; border-radius: 8px; border: 1px solid #e2e8f0; margin: 6px 0; }
    .opts { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; }
    .opt { border: 1px solid #e2e8f0; border-radius: 10px; padding: 8px 10px; background: #f8fafc; font-size: 12.5px; }
    .opt-correct { border-color: #22c55e; background: #f0fdf4; }
    .opt-wrong { border-color: #f87171; background: #fef2f2; }
    .opt-row { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
    .opt-letter {
      width: 22px; height: 22px; border-radius: 999px; background: #e2e8f0; color: #0f172a;
      display: inline-flex; align-items: center; justify-content: center; font-size: 11px; font-weight: 900;
      flex-shrink: 0;
    }
    .opt-text { font-weight: 600; flex: 1; }
    .opt-tag { font-size: 10.5px; font-weight: 800; padding: 2px 7px; border-radius: 999px; }
    .tag-ok { background: #bbf7d0; color: #14532d; }
    .tag-wrong { background: #fecaca; color: #7f1d1d; }
    .ans-summary {
      margin-top: 10px;
      padding: 8px 12px;
      border-radius: 10px;
      background: #f8fafc;
      border: 1px dashed #cbd5e1;
      display: flex;
      justify-content: space-between;
      gap: 12px;
      flex-wrap: wrap;
      font-size: 12px;
    }
    .text-ok { color: #15803d; }
    .exp-box {
      margin-top: 8px;
      padding: 9px 12px;
      border-radius: 10px;
      background: #f5f3ff;
      color: #3b0764;
      font-size: 12px;
    }
    .footer {
      padding: 14px 28px;
      border-top: 1px solid #e2e8f0;
      text-align: center;
      font-size: 11.5px;
      font-weight: 700;
      color: #64748b;
    }
    @media (max-width: 640px) {
      .kpis { grid-template-columns: repeat(2, minmax(0, 1fr)); }
      .opts { grid-template-columns: 1fr; }
    }
    @media print {
      body { background: #fff; padding: 0; }
      .sheet { box-shadow: none; border: none; border-radius: 0; }
      .print-bar { display: none !important; }
    }
  </style>
</head>
<body>
  <div class="sheet">
    <div class="print-bar">
      <span>Official Test Solution Sheet • MCQCast (Powered by ELTNOY Technology)</span>
      <button class="print-btn" onclick="window.print()">Print / Save as PDF</button>
    </div>
    <header class="header">
      <div class="brand">
        ${logoHtml}
        <div>
          <h1 class="acad-name">${escapeHtml(payload.academyName)}</h1>
          <p class="test-title">${escapeHtml(payload.testTitle)} — Detailed Answer Key &amp; Solutions</p>
        </div>
      </div>
      <div class="date-box">
        <div>Subject: <strong>${escapeHtml(payload.subject || 'General')}</strong></div>
        <div>Date: ${escapeHtml(dateStr)}</div>
      </div>
    </header>
    <section class="student-box">
      <div class="student-name">${escapeHtml(payload.studentName)}</div>
      ${studentMeta ? `<div class="student-meta">${studentMeta}</div>` : ''}
      <div class="kpis">
        <div class="kpi"><div class="kpi-label">Marks</div><div class="kpi-val">${payload.marksObtained} / ${payload.maxMarks}</div></div>
        <div class="kpi"><div class="kpi-label">Percentage</div><div class="kpi-val">${payload.percentage}%</div></div>
        <div class="kpi"><div class="kpi-label">Accuracy</div><div class="kpi-val">${payload.accuracy}%</div></div>
        <div class="kpi"><div class="kpi-label">C / W / S</div><div class="kpi-val">${payload.correctCount} / ${payload.wrongCount} / ${payload.skippedCount}</div></div>
        <div class="kpi"><div class="kpi-label">Time Taken</div><div class="kpi-val">${escapeHtml(payload.timeTakenFormatted)}</div></div>
      </div>
    </section>
    <main class="questions">
      ${questionsHtml}
    </main>
    <footer class="footer">
      Generated by MCQCast • Powered by ELTNOY Technology • Official Solution Sheet for ${escapeHtml(payload.academyName)}
    </footer>
  </div>
</body>
</html>`;

  const safeName = `${payload.studentName}-${payload.testTitle}`
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);

  const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${safeName || 'mcqcast'}-solutions.html`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 4000);
}
