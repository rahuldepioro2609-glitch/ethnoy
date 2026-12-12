// Live Gemini AI Mentor backend route for NGO Paid Report Generation (server/ngoAiMentor.ts)
// Uses GEMINI_API_KEY from server environment (e.g. /etc/eltnoy/.env.production) with safe structured fallback.
import express, { type Request, type Response, type NextFunction, type Router } from 'express';
import { requireAuth, requireRoles, type AuthenticatedRequest } from './auth.js';

const CENTER = [requireAuth, requireRoles('center')];

const asyncRoute =
  (fn: (req: Request, res: Response, next: NextFunction) => Promise<unknown>) =>
  (req: Request, res: Response, next: NextFunction) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };

interface LedgerEntryInput {
  date?: string;
  type?: string;
  category?: string;
  title?: string;
  amount?: number;
  mode?: string;
}

interface AiMentorGeneratePayload {
  reportTitle: string;
  audience: string;
  language: 'English' | 'Hindi' | 'Hinglish';
  customPrompt: string;
  utr: string;
  instituteName: string;
  instituteCode: string;
  totals: {
    income: number;
    expense: number;
    surplus: number;
    utilizationPct: number;
  };
  topCategories: Array<{ name: string; value: number; pct: number }>;
  entries: LedgerEntryInput[];
}

function formatInr(amount: number): string {
  return `₹${Math.round(Number.isFinite(amount) ? amount : 0).toLocaleString('en-IN')}`;
}

function buildStructuredFallback(payload: AiMentorGeneratePayload, nowStr: string): string {
  const topCat = payload.topCategories[0];
  const customNote = payload.customPrompt
    ? `Custom Focus: ${payload.customPrompt}`
    : 'Standard Executive NGO Financial & Impact Review';

  return [
    `AI MENTOR OFFICIAL NGO REPORT — ${payload.instituteName} (${payload.instituteCode})`,
    `Report Type: ${payload.reportTitle} | Audience: ${payload.audience} | Language: ${payload.language}`,
    `Generated: ${nowStr} | ELTNOY Verification UTR: ${payload.utr}`,
    '',
    '1. EXECUTIVE SUMMARY',
    `• Total Donations & Grants Recorded: ${formatInr(payload.totals.income)}`,
    `• Total Program & Operational Expenditure: ${formatInr(payload.totals.expense)} (${payload.totals.utilizationPct}% utilization)`,
    `• Net Reserve / Surplus Position: ${formatInr(payload.totals.surplus)} (${payload.totals.surplus >= 0 ? 'Healthy Positive Reserve' : 'Needs Immediate Budget Rebalancing'})`,
    `• Primary Spend Pillar: ${topCat ? `${topCat.name} (${Math.round(topCat.pct)}% · ${formatInr(topCat.value)})` : 'N/A'}`,
    `• ${customNote}`,
    '',
    '2. AI MENTOR STRATEGIC RECOMMENDATIONS',
    '• Maintain an 80G-compliant donor transparency ledger and publish quarterly impact snapshots to grow recurring donations by 20–30%.',
    '• Channel surplus reserves into high-impact CSR-eligible programs (Education Scholarships, Health & Blood Camps) with verified beneficiary counts.',
    '• Archive event photos, bills, and audit PDFs in ELTNOY Cloud Storage Vault for seamless CA & CSR review.',
    '',
    `3. VERIFIED LEDGER SNAPSHOT (${payload.entries.length} Entries Included)`,
    ...payload.entries.slice(0, 10).map(
      (e) =>
        `• [${String(e.date ?? '')}] ${String(e.type ?? '').toUpperCase()} | ${String(e.category ?? '')} | ${String(e.title ?? '')} — ${formatInr(Number(e.amount ?? 0))} (${String(e.mode ?? '')})`,
    ),
  ].join('\n');
}

function buildGeminiPrompt(payload: AiMentorGeneratePayload, nowStr: string): string {
  const categoryLines = payload.topCategories
    .map((c) => `- ${c.name}: ${formatInr(c.value)} (${Math.round(c.pct)}%)`)
    .join('\n');
  const entryLines = payload.entries
    .slice(0, 15)
    .map(
      (e) =>
        `- [${String(e.date ?? '')}] ${String(e.type ?? '').toUpperCase()} | ${String(e.category ?? '')} | ${String(e.title ?? '')} | ${formatInr(Number(e.amount ?? 0))} (${String(e.mode ?? '')})`,
    )
    .join('\n');

  const languageInstruction =
    payload.language === 'Hindi'
      ? 'Write the entire report in clear, formal, professional Hindi (Devanagari script) while keeping INR amounts (₹) and standard compliance terms (80G, 12A, CSR, FCRA, P&L) clear.'
      : payload.language === 'Hinglish'
        ? 'Write the report in natural, executive Hinglish (Hindi written in English script mixed with standard Indian NGO/finance terms).'
        : 'Write the report in crisp, formal, executive Indian English.';

  return [
    'You are AI Mentor, ELTNOY Technology Pvt Ltd’s official NGO Financial, CSR & Governance Report Writer for Indian NGOs.',
    languageInstruction,
    'Use ONLY the verified figures provided below. Do not invent fake numbers, donors, or dates.',
    'Format the report cleanly in plain text with numbered sections, concise bullet points, and clear headings (no raw markdown tables or code fences).',
    '',
    `NGO Name: ${payload.instituteName}`,
    `NGO Code: ${payload.instituteCode}`,
    `Report Type: ${payload.reportTitle}`,
    `Target Audience: ${payload.audience}`,
    `Generated On: ${nowStr}`,
    `ELTNOY Verification UTR: ${payload.utr}`,
    `Custom Focus from NGO Director: ${payload.customPrompt || 'Executive P&L, fund utilization, 80G/CSR readiness & next-quarter recommendations'}`,
    '',
    'LIVE FINANCIAL SUMMARY:',
    `- Total Income / Donations & Grants: ${formatInr(payload.totals.income)}`,
    `- Total Program & Operational Expenditure: ${formatInr(payload.totals.expense)}`,
    `- Net Surplus / Reserve: ${formatInr(payload.totals.surplus)}`,
    `- Fund Utilization Ratio: ${payload.totals.utilizationPct}%`,
    '',
    'EXPENDITURE CATEGORY BREAKDOWN:',
    categoryLines || '- No categorized expenses recorded yet',
    '',
    'RECENT VERIFIED LEDGER ENTRIES:',
    entryLines || '- No entries provided',
    '',
    'Include these sections:',
    '1. Executive Summary & Financial Health',
    '2. Income, Expenditure & Utilization Analysis',
    '3. CSR / 80G Compliance & Donor Transparency Highlights',
    '4. AI Mentor Actionable Recommendations for Next Quarter',
    '5. Director Sign-Off Block',
  ].join('\n');
}

export function createNgoAiMentorRouter(): Router {
  const router = express.Router();

  router.post(
    '/ngo/admin/ai-mentor/generate',
    ...CENTER,
    asyncRoute(async (request, response) => {
      const authUser = (request as AuthenticatedRequest).user!;
      const body = (request.body ?? {}) as Record<string, unknown>;
      const rawTotals = (body.totals ?? {}) as Record<string, unknown>;

      const languageRaw = String(body.language ?? 'English').trim();
      const language: 'English' | 'Hindi' | 'Hinglish' =
        languageRaw === 'Hindi' || languageRaw === 'Hinglish' ? languageRaw : 'English';

      const payload: AiMentorGeneratePayload = {
        reportTitle: String(body.reportTitle ?? 'AI Mentor Executive NGO Report').trim().slice(0, 140),
        audience: String(body.audience ?? 'NGO Board & Stakeholders').trim().slice(0, 100),
        language,
        customPrompt: String(body.customPrompt ?? '').trim().slice(0, 500),
        utr: String(body.utr ?? 'VERIFIED').trim().slice(0, 64),
        instituteName: String(body.instituteName ?? authUser.name ?? 'NGO Institute').trim().slice(0, 140),
        instituteCode: String(body.instituteCode ?? authUser.id ?? 'NGO').trim().slice(0, 64),
        totals: {
          income: Number(rawTotals.income ?? 0) || 0,
          expense: Number(rawTotals.expense ?? 0) || 0,
          surplus: Number(rawTotals.surplus ?? 0) || 0,
          utilizationPct: Number(rawTotals.utilizationPct ?? 0) || 0,
        },
        topCategories: Array.isArray(body.topCategories)
          ? body.topCategories.slice(0, 8).map((c) => {
              const row = (c ?? {}) as Record<string, unknown>;
              return {
                name: String(row.name ?? '').slice(0, 80),
                value: Number(row.value ?? 0) || 0,
                pct: Number(row.pct ?? 0) || 0,
              };
            })
          : [],
        entries: Array.isArray(body.entries) ? (body.entries.slice(0, 25) as LedgerEntryInput[]) : [],
      };

      const nowStr = new Date().toLocaleString('en-IN');
      const apiKey = (process.env.GEMINI_API_KEY || '').trim();
      const model = (process.env.GEMINI_AI_MENTOR_MODEL || 'gemini-2.5-flash').trim();

      if (!apiKey) {
        return response.json({
          source: 'structured_fallback',
          model: 'eltnoy-ledger-engine',
          generatedAt: nowStr,
          reportText: buildStructuredFallback(payload, nowStr),
        });
      }

      try {
        const endpointBase = ['https:', '', 'generativelanguage.googleapis.com', 'v1beta', 'models'].join('/');
        const endpoint = `${endpointBase}/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 18000);

        const apiRes = await fetch(endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: controller.signal,
          body: JSON.stringify({
            contents: [{ role: 'user', parts: [{ text: buildGeminiPrompt(payload, nowStr) }] }],
            generationConfig: {
              temperature: 0.45,
              maxOutputTokens: 2048,
            },
          }),
        });
        clearTimeout(timeout);

        if (!apiRes.ok) {
          return response.json({
            source: 'structured_fallback',
            model: 'eltnoy-ledger-engine',
            generatedAt: nowStr,
            reportText: buildStructuredFallback(payload, nowStr),
          });
        }

        const data = (await apiRes.json()) as {
          candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
        };
        const generatedText = data.candidates?.[0]?.content?.parts
          ?.map((p) => p.text ?? '')
          .join('\n')
          .trim();

        if (!generatedText) {
          return response.json({
            source: 'structured_fallback',
            model: 'eltnoy-ledger-engine',
            generatedAt: nowStr,
            reportText: buildStructuredFallback(payload, nowStr),
          });
        }

        return response.json({
          source: 'gemini',
          model,
          generatedAt: nowStr,
          reportText: generatedText,
        });
      } catch {
        return response.json({
          source: 'structured_fallback',
          model: 'eltnoy-ledger-engine',
          generatedAt: nowStr,
          reportText: buildStructuredFallback(payload, nowStr),
        });
      }
    }),
  );

  return router;
}
