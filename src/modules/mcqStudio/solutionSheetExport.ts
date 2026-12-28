import { parsePassageQuestion } from './mcqFormats';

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

      const parsedQ = parsePassageQuestion(q.questionText);
      const passageHtml =
        parsedQ.passageGroupId && parsedQ.passageText
          ? `<div class="exp-box" style="margin-top:0;margin-bottom:10px;background:#eef2ff;border-left:3px solid #4f46e5;"><strong>${escapeHtml(parsedQ.passageTitle || 'Comprehension Passage')}:</strong><br/>${escapeHtml(parsedQ.passageText).replace(/\n/g, '<br/>')}</div>`
          : '';

      return `<article class="q-card">
        <div class="q-head">
          <div class="q-num">Q${idx + 1}.${q.sectionName ? ` <span class="sec-pill">${escapeHtml(q.sectionName)}</span>` : ''}</div>
          <div>${statusBadge}</div>
        </div>
        ${passageHtml}
        <div class="q-text">${escapeHtml(parsedQ.questionBody)}</div>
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

export interface OfflinePaperQuestion {
  id: string;
  questionText: string;
  questionImageUrl?: string;
  options: string[];
  optionImages?: string[];
  correctIndex: number;
  sectionName?: string;
  points?: number;
  negativeMarks?: number;
}

export interface OfflineQuestionPaperPayload {
  academyName: string;
  academyLogoUrl?: string;
  coverImageDataUrl?: string;
  testTitle: string;
  subject: string;
  examLevel?: string;
  durationMinutes?: number;
  questions: OfflinePaperQuestion[];
}

/**
 * Opens a print/PDF-ready Offline Question Paper:
 * - Page 1: Academy Cover Page (custom uploaded image OR structured coaching cover sheet)
 * - Page 2+: Well-arranged 2-column exam booklet with grouped Comprehension Passages
 * - OMR Page: Printable OMR Bubble Sheet matching exact question count
 * - Final Page: Auto-generated Official Answer Key
 */
export function openOfflineQuestionPaperPdf(payload: OfflineQuestionPaperPayload): void {
  const totalQuestions = payload.questions.length;
  const totalMarks = payload.questions.reduce((sum, q) => sum + (Number(q.points) || 1), 0);
  const duration = payload.durationMinutes || Math.max(15, Math.ceil(totalQuestions * 1));
  const firstNeg = payload.questions.find((q) => (Number(q.negativeMarks) || 0) > 0)?.negativeMarks ?? 0;
  const dateStr = new Date().toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });

  // Pre-compute passage group ranges so each passage prints once with Q-range header
  const parsedList = payload.questions.map((q) => parsePassageQuestion(q.questionText));
  const passageRanges = new Map<string, { first: number; last: number }>();
  parsedList.forEach((p, idx) => {
    if (!p.passageGroupId) return;
    const cur = passageRanges.get(p.passageGroupId);
    if (!cur) {
      passageRanges.set(p.passageGroupId, { first: idx + 1, last: idx + 1 });
    } else {
      cur.last = idx + 1;
    }
  });

  const printedPassages = new Set<string>();
  let lastSection = '';
  const questionsHtml = payload.questions
    .map((q, idx) => {
      const parsed = parsedList[idx];
      const secName = (q.sectionName || '').trim();
      let secBanner = '';
      if (secName && secName !== lastSection) {
        lastSection = secName;
        secBanner = `<div class="section-banner">${escapeHtml(secName)}</div>`;
      }
      let passageBanner = '';
      if (parsed.passageGroupId && parsed.passageText && !printedPassages.has(parsed.passageGroupId)) {
        printedPassages.add(parsed.passageGroupId);
        const range = passageRanges.get(parsed.passageGroupId);
        const rangeLabel = range && range.first !== range.last
          ? `Directions (Q.${range.first} – Q.${range.last})`
          : `Directions (Q.${idx + 1})`;
        const heading = parsed.passageTitle ? `${rangeLabel}: ${parsed.passageTitle}` : rangeLabel;
        passageBanner = `<div class="passage-box"><div class="passage-title">${escapeHtml(heading)}</div><div class="passage-body">${escapeHtml(parsed.passageText).replace(/\n/g, '<br/>')}</div></div>`;
      }
      const optsHtml = (q.options || [])
        .map((opt, oIdx) => {
          const optImg = q.optionImages?.[oIdx];
          return `<div class="opt"><span class="opt-lbl">(${optionLetter(oIdx)})</span> <span>${escapeHtml(opt)}${optImg ? `<br/><img class="opt-img" src="${escapeHtml(optImg)}" alt="Option ${optionLetter(oIdx)}" />` : ''}</span></div>`;
        })
        .join('');
      const qImgHtml = q.questionImageUrl
        ? `<div class="q-img-wrap"><img class="q-img" src="${escapeHtml(q.questionImageUrl)}" alt="Question ${idx + 1}" /></div>`
        : '';
      return `${secBanner}${passageBanner}<div class="q-card"><div class="q-stem"><span class="q-num">Q.${idx + 1}</span> ${escapeHtml(parsed.questionBody).replace(/\n/g, '<br/>')}</div>${qImgHtml}<div class="opts">${optsHtml}</div></div>`;
    })
    .join('');

  // Auto OMR Bubble Sheet rows
  const omrRowsHtml = payload.questions
    .map((_, idx) => `<div class="omr-row"><span class="omr-num">${idx + 1}.</span><span class="bubble">A</span><span class="bubble">B</span><span class="bubble">C</span><span class="bubble">D</span></div>`)
    .join('');

  // Auto Answer Key cells
  const answerKeyHtml = payload.questions
    .map((q, idx) => `<div class="ak-cell"><strong>${idx + 1}.</strong> <span>(${optionLetter(Math.max(0, Number(q.correctIndex) || 0))})</span></div>`)
    .join('');

  const coverPageHtml = payload.coverImageDataUrl
    ? `<section class="page cover-custom">
        <img class="cover-img" src="${escapeHtml(payload.coverImageDataUrl)}" alt="Academy Cover Page" />
      </section>`
    : `<section class="page cover-page">
        <div class="cover-border">
          <div class="cover-top">
            ${payload.academyLogoUrl ? `<img class="cover-logo" src="${escapeHtml(payload.academyLogoUrl)}" alt="Logo" />` : ''}
            <div class="academy-name">${escapeHtml(payload.academyName)}</div>
            <div class="cover-tag">OFFLINE EXAMINATION BOOKLET · POWERED BY ELTNOY TECHNOLOGY</div>
          </div>
          <div class="cover-title-box">
            <div class="cover-sub">${escapeHtml(payload.examLevel ? `${payload.examLevel} · ` : '')}${escapeHtml(payload.subject)}</div>
            <h1 class="cover-title">${escapeHtml(payload.testTitle)}</h1>
          </div>
          <div class="meta-grid">
            <div class="meta-box"><span>Total Questions</span><strong>${totalQuestions}</strong></div>
            <div class="meta-box"><span>Maximum Marks</span><strong>${totalMarks}</strong></div>
            <div class="meta-box"><span>Duration</span><strong>${duration} Minutes</strong></div>
            <div class="meta-box"><span>Negative Marking</span><strong>${firstNeg > 0 ? `-${firstNeg}` : 'None'}</strong></div>
          </div>
          <div class="student-box">
            <div class="student-box-title">CANDIDATE DETAILS (FILL IN CAPITAL LETTERS)</div>
            <div class="fill-grid">
              <div class="fill-line"><span>Student Name:</span><div></div></div>
              <div class="fill-line"><span>Roll Number:</span><div></div></div>
              <div class="fill-line"><span>Class / Batch:</span><div></div></div>
              <div class="fill-line"><span>Mobile No.:</span><div></div></div>
              <div class="fill-line"><span>Date:</span><div>${escapeHtml(dateStr)}</div></div>
              <div class="fill-line"><span>Invigilator Sign:</span><div></div></div>
            </div>
          </div>
          <div class="instructions">
            <h3>GENERAL INSTRUCTIONS FOR CANDIDATES</h3>
            <ol>
              <li>Check that this booklet contains <strong>${totalQuestions} questions</strong> starting from Page 2.</li>
              <li>Mark your answers carefully on the attached <strong>OMR Answer Sheet</strong> using a Blue/Black ballpoint pen.</li>
              <li>Darken only <strong>one bubble</strong> (A, B, C, or D) per question. Multiple darkened bubbles will be treated as invalid.</li>
              <li>${firstNeg > 0 ? `There is negative marking of <strong>-${firstNeg} mark</strong> for each wrong answer.` : 'There is no negative marking in this test.'}</li>
              <li>Rough work may be done in the space provided at the margins. Mobile phones / calculators are strictly prohibited.</li>
            </ol>
          </div>
          <div class="cover-footer">All the Best! · Generated on ${escapeHtml(dateStr)} via MCQCast (ELTNOY Technology)</div>
        </div>
      </section>`;

  const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(payload.testTitle)} — Offline Question Paper + OMR + Answer Key</title>
  <style>
    * { box-sizing: border-box; }
    body { font-family: 'Segoe UI', -apple-system, BlinkMacSystemFont, Roboto, Arial, sans-serif; margin: 0; padding: 16px; background: #e2e8f0; color: #0f172a; }
    .toolbar { max-width: 900px; margin: 0 auto 14px; display: flex; justify-content: space-between; align-items: center; background: #0f172a; color: #fff; padding: 10px 16px; border-radius: 10px; font-size: 13px; }
    .toolbar button { background: #10b981; color: #fff; border: 0; border-radius: 8px; padding: 8px 16px; font-weight: 800; cursor: pointer; font-size: 13px; }
    .page { max-width: 900px; margin: 0 auto 18px; background: #fff; padding: 24px 28px; box-shadow: 0 6px 24px rgba(15,23,42,.1); page-break-after: always; }
    .cover-custom { padding: 0; display: flex; align-items: center; justify-content: center; min-height: 1020px; }
    .cover-img { width: 100%; max-height: 1050px; object-fit: contain; display: block; }
    .cover-border { border: 3px double #0f172a; padding: 28px; min-height: 980px; display: flex; flex-direction: column; justify-content: space-between; }
    .cover-top { text-align: center; border-bottom: 2px solid #0f172a; padding-bottom: 16px; }
    .cover-logo { height: 64px; width: auto; margin-bottom: 8px; object-fit: contain; }
    .academy-name { font-size: 26px; font-weight: 900; letter-spacing: .02em; text-transform: uppercase; color: #0f172a; }
    .cover-tag { font-size: 11px; font-weight: 700; color: #475569; letter-spacing: .08em; margin-top: 4px; }
    .cover-title-box { text-align: center; margin: 20px 0; padding: 16px; background: #f8fafc; border: 1.5px solid #cbd5e1; border-radius: 10px; }
    .cover-sub { font-size: 12px; font-weight: 800; color: #4f46e5; text-transform: uppercase; letter-spacing: .06em; }
    .cover-title { margin: 6px 0 0; font-size: 22px; font-weight: 900; color: #0f172a; }
    .meta-grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 10px; margin-bottom: 20px; }
    .meta-box { border: 1.5px solid #cbd5e1; border-radius: 8px; padding: 10px; text-align: center; }
    .meta-box span { display: block; font-size: 10px; font-weight: 700; color: #64748b; text-transform: uppercase; }
    .meta-box strong { display: block; font-size: 16px; font-weight: 900; margin-top: 4px; color: #0f172a; }
    .student-box { border: 1.5px solid #0f172a; border-radius: 8px; padding: 14px 16px; margin-bottom: 20px; }
    .student-box-title { font-size: 11px; font-weight: 900; letter-spacing: .06em; margin-bottom: 12px; color: #0f172a; }
    .fill-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 12px 20px; }
    .fill-line { display: flex; align-items: flex-end; gap: 8px; font-size: 12px; font-weight: 700; }
    .fill-line div { flex: 1; border-bottom: 1px dashed #475569; min-height: 18px; padding-left: 4px; font-weight: 600; }
    .instructions { border: 1px solid #cbd5e1; border-radius: 8px; padding: 14px 18px; background: #fafafa; }
    .instructions h3 { margin: 0 0 8px; font-size: 12px; font-weight: 900; letter-spacing: .05em; }
    .instructions ol { margin: 0; padding-left: 18px; font-size: 12px; line-height: 1.65; color: #334155; }
    .cover-footer { text-align: center; font-size: 11px; color: #64748b; border-top: 1px solid #e2e8f0; padding-top: 10px; margin-top: 16px; }
    .paper-hdr { display: flex; justify-content: space-between; align-items: center; border-bottom: 2px solid #0f172a; padding-bottom: 8px; margin-bottom: 14px; font-size: 12px; font-weight: 800; }
    .paper-cols { column-count: 2; column-gap: 24px; column-rule: 1px solid #e2e8f0; }
    .section-banner { column-span: all; background: #0f172a; color: #fff; padding: 6px 12px; border-radius: 6px; font-size: 12px; font-weight: 800; text-transform: uppercase; letter-spacing: .05em; margin: 12px 0 10px; }
    .passage-box { column-span: all; border: 1.5px solid #cbd5e1; background: #f8fafc; border-radius: 8px; padding: 10px 14px; margin: 10px 0 12px; break-inside: avoid; }
    .passage-title { font-size: 12px; font-weight: 900; color: #1e293b; margin-bottom: 5px; }
    .passage-body { font-size: 12px; line-height: 1.55; color: #334155; }
    .q-card { break-inside: avoid; margin-bottom: 12px; padding-bottom: 8px; border-bottom: 1px dotted #e2e8f0; font-size: 12.5px; line-height: 1.45; }
    .q-stem { font-weight: 700; color: #0f172a; margin-bottom: 5px; }
    .q-num { font-weight: 900; margin-right: 4px; }
    .q-img-wrap { margin: 6px 0; }
    .q-img { max-width: 100%; max-height: 160px; object-fit: contain; border: 1px solid #e2e8f0; border-radius: 4px; }
    .opts { display: grid; grid-template-columns: 1fr 1fr; gap: 4px 10px; font-size: 12px; color: #1e293b; }
    .opt { display: flex; gap: 4px; align-items: flex-start; }
    .opt-lbl { font-weight: 800; shrink: 0; }
    .opt-img { max-height: 70px; margin-top: 3px; border-radius: 3px; }
    .omr-title { text-align: center; border-bottom: 2px solid #0f172a; padding-bottom: 10px; margin-bottom: 14px; }
    .omr-title h2 { margin: 0; font-size: 18px; font-weight: 900; }
    .omr-title p { margin: 4px 0 0; font-size: 11px; color: #475569; }
    .omr-grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px 14px; }
    .omr-row { display: flex; align-items: center; gap: 6px; padding: 3px 6px; border: 1px solid #e2e8f0; border-radius: 5px; font-size: 11px; }
    .omr-num { width: 24px; font-weight: 800; text-align: right; color: #0f172a; }
    .bubble { width: 18px; height: 18px; border-radius: 50%; border: 1.5px solid #0f172a; display: inline-flex; align-items: center; justify-content: center; font-size: 9.5px; font-weight: 800; color: #334155; }
    .ak-grid { display: grid; grid-template-columns: repeat(5, 1fr); gap: 8px; margin-top: 14px; }
    .ak-cell { border: 1px solid #cbd5e1; border-radius: 6px; padding: 6px 10px; font-size: 12px; display: flex; justify-content: space-between; background: #f8fafc; }
    .ak-cell span { font-weight: 900; color: #047857; }
    @media print {
      body { background: #fff; padding: 0; }
      .toolbar { display: none; }
      .page { box-shadow: none; margin: 0; max-width: 100%; padding: 14mm 12mm; }
      .page:last-child { page-break-after: auto; }
    }
  </style>
</head>
<body>
  <div class="toolbar">
    <span><strong>${escapeHtml(payload.testTitle)}</strong> · ${totalQuestions} Qs + OMR Sheet + Answer Key</span>
    <button type="button" class="eltnoy-print-trigger">Print / Save as PDF</button>
  </div>
  ${coverPageHtml}
  <section class="page">
    <div class="paper-hdr">
      <span>${escapeHtml(payload.academyName)} — ${escapeHtml(payload.testTitle)}</span>
      <span>Questions: ${totalQuestions} · Max Marks: ${totalMarks} · Time: ${duration} Min</span>
    </div>
    <div class="paper-cols">${questionsHtml}</div>
  </section>
  <section class="page">
    <div class="omr-title">
      <h2>OMR ANSWER SHEET — ${escapeHtml(payload.academyName)}</h2>
      <p>${escapeHtml(payload.testTitle)} · Darken the correct circle completely using Blue/Black Ballpoint Pen</p>
    </div>
    <div class="fill-grid" style="margin-bottom:14px;">
      <div class="fill-line"><span>Student Name:</span><div></div></div>
      <div class="fill-line"><span>Roll No. / Mobile:</span><div></div></div>
      <div class="fill-line"><span>Batch / Class:</span><div></div></div>
      <div class="fill-line"><span>Marks Obtained:</span><div>/ ${totalMarks}</div></div>
    </div>
    <div class="omr-grid">${omrRowsHtml}</div>
  </section>
  <section class="page">
    <div class="omr-title">
      <h2>OFFICIAL ANSWER KEY — ${escapeHtml(payload.testTitle)}</h2>
      <p>${escapeHtml(payload.academyName)} · Total Questions: ${totalQuestions} · For Teacher / Evaluation Use Only</p>
    </div>
    <div class="ak-grid">${answerKeyHtml}</div>
  </section>
</body>
</html>`;

  const win = window.open('', '_blank', 'width=980,height=820');
  if (win) {
    win.document.open();
    win.document.write(html);
    win.document.close();
    const bindPrint = () => {
      const btn = win.document.querySelector('.eltnoy-print-trigger');
      if (btn) {
        btn.addEventListener('click', () => {
          win.focus();
          win.print();
        });
      }
    };
    bindPrint();
    win.addEventListener('load', bindPrint);
  }
}
