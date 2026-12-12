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

  router.post(
    '/ngo/admin/ai-mentor/chat',
    ...CENTER,
    asyncRoute(async (request, response) => {
      const authUser = (request as AuthenticatedRequest).user!;
      const body = (request.body ?? {}) as Record<string, unknown>;
      const message = String(body.message ?? '').trim().slice(0, 1200);
      if (!message) {
        return response.status(400).json({ error: 'Message is required.' });
      }

      const langRaw = String(body.language ?? 'Hinglish').trim();
      const language: 'Hinglish' | 'Hindi' | 'English' =
        langRaw === 'Hindi' || langRaw === 'English' ? langRaw : 'Hinglish';
      const instituteName = String(body.instituteName ?? authUser.name ?? 'NGO Institute').trim().slice(0, 140);
      const instituteCode = String(body.instituteCode ?? authUser.id ?? 'NGO').trim().slice(0, 64);

      const historyRaw = Array.isArray(body.history) ? body.history.slice(-10) : [];
      const historyLines = historyRaw
        .map((item) => {
          const row = (item ?? {}) as Record<string, unknown>;
          const role = row.role === 'user' ? 'NGO Director' : 'ELTNOY AI';
          return `${role}: ${String(row.text ?? '').slice(0, 500)}`;
        })
        .join('\n');

      const buildChatFallback = (): string => {
        const lower = message.toLowerCase();
        if (lower.includes('csr') || lower.includes('proposal') || lower.includes('grant')) {
          return `${instituteName} ke liye CSR Proposal ka ideal structure:\n1. Executive Summary (NGO mission + 12A/80G/CSR-1 registration)\n2. Problem Statement & District Impact Target\n3. Activity Plan & Quarterly Milestones\n4. Transparent Budget Table (Program 85% / Admin 15%)\n5. Monitoring, Photos & Utilization Certificate.\n\nAap AI Mentor (Paid Reports) tab se ₹199 mein ready-to-submit CSR Utilization Report download kar sakte hain, ya ELTNOY Services Store se CSR Project File order kar sakte hain.`;
        }
        if (lower.includes('80g') || lower.includes('12a') || lower.includes('fcra') || lower.includes('roc')) {
          return `NGO Compliance Checklist:\n• 12A Registration (Income Tax Exemption)\n• 80G Certificate (Donors ko 50% tax benefit)\n• CSR-1 Form (Corporate CSR funds ke liye mandatory)\n• DARPAN ID (NITI Aayog portal)\n• Annual Audit Report + ITR-7 filing.\n\nAgar aapko ROC / 12A / 80G / FCRA filing karwani ho toh sidebar mein "ELTNOY Services Store" kholkar direct order place kar sakte hain.`;
        }
        if (lower.includes('blood') || lower.includes('camp')) {
          return `Blood / Health Camp Planning Guide:\n• Blood Bank tie-up & medical team NOC\n• Donor pre-registration link + QR attendance\n• Refreshments, certificates & post-camp analytics.\n\nELTNOY Services Store mein Blood Camp ERP (₹999/mo), One-Time Camp Management (₹499/camp), aur Custom Camp Website (₹1,499 se) available hain.`;
        }
        if (lower.includes('cloud') || lower.includes('storage') || lower.includes('marketing') || lower.includes('ad')) {
          return `ELTNOY NGO Growth Plans:\n• Cloud Storage Vault: Images (500 MB+), Videos (2 GB+), PDFs (2 GB+) alag buckets + 25 GB Standard (₹199/mo), 100 GB Pro (₹599/mo), 500 GB Enterprise (₹1,999/mo) with Team Sharing.\n• ELTNOY Marketing Services: Instagram, Facebook, WhatsApp, YouTube & Google AdSense ads direct dashboard se run karein.`;
        }
        if (lower.includes('donor') || lower.includes('thank')) {
          return `Namaste [Donor Name] ji,\n\n${instituteName} ki ore se aapke ₹[Amount] ke sahyog ke liye dil se dhanyavaad! Aapka yogdaan hamare shiksha, swasthya aur samajik utthan abhiyan ko aage badhane mein madad karega. Aapki 80G tax-exemption receipt dashboard se verified hai.\n\nSaadar,\n${instituteName} Team`;
        }
        return `Namaste! Main ELTNOY AI Mentor hoon (${instituteName}). Aap mujhse CSR proposal, 80G/12A compliance, Blood Camp planning, donor messages, P&L analysis, ya ELTNOY Cloud Storage & Marketing services ke baare mein pooch sakte hain. Detailed printable report ke liye "AI Mentor (Paid Reports)" tab use karein.`;
      };

      const apiKey = (process.env.GEMINI_API_KEY || '').trim();
      const model = (process.env.GEMINI_AI_MENTOR_MODEL || 'gemini-2.5-flash').trim();

      if (!apiKey) {
        return response.json({
          source: 'structured_fallback',
          model: 'eltnoy-ai-assistant',
          reply: buildChatFallback(),
        });
      }

      try {
        const langDirective =
          language === 'Hindi'
            ? 'Reply strictly in clear, warm Hindi (Devanagari script).'
            : language === 'English'
              ? 'Reply in crisp, warm Indian English.'
              : 'Reply in natural, friendly Hinglish (Hindi in English script mixed with practical Indian NGO terms).';

        const promptText = [
          `You are ELTNOY AI Chatbox (AI Mentor), the official built-in AI assistant for Indian NGOs on ELTNOY Technology Pvt Ltd's platform.`,
          langDirective,
          'Keep answers concise (4–8 lines or crisp bullets), practical, and tailored to Indian NGO operations (CSR, 80G, 12A, FCRA, Blood/Health Camps, Fundraising, Staff Management, P&L Reports, Cloud Storage Vault, ELTNOY Marketing Services, ELTNOY Services Store).',
          `Active NGO: ${instituteName} (${instituteCode})`,
          historyLines ? `\nRecent conversation:\n${historyLines}` : '',
          `\nNGO Director's latest message: ${message}`,
        ].join('\n');

        const endpointBase = ['https:', '', 'generativelanguage.googleapis.com', 'v1beta', 'models'].join('/');
        const endpoint = `${endpointBase}/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 16000);

        const apiRes = await fetch(endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: controller.signal,
          body: JSON.stringify({
            contents: [{ role: 'user', parts: [{ text: promptText }] }],
            generationConfig: {
              temperature: 0.6,
              maxOutputTokens: 700,
            },
          }),
        });
        clearTimeout(timeout);

        if (!apiRes.ok) {
          return response.json({
            source: 'structured_fallback',
            model: 'eltnoy-ai-assistant',
            reply: buildChatFallback(),
          });
        }

        const data = (await apiRes.json()) as {
          candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
        };
        const reply = data.candidates?.[0]?.content?.parts
          ?.map((p) => p.text ?? '')
          .join('\n')
          .trim();

        return response.json({
          source: reply ? 'gemini' : 'structured_fallback',
          model: reply ? model : 'eltnoy-ai-assistant',
          reply: reply || buildChatFallback(),
        });
      } catch {
        return response.json({
          source: 'structured_fallback',
          model: 'eltnoy-ai-assistant',
          reply: buildChatFallback(),
        });
      }
    }),
  );

  // Public ELTNOY AI Chatbox endpoint for main website (eltnoy.com) visitors — anonymous, IP rate-limited
  const publicRateLimit = new Map<string, { count: number; resetAt: number }>();
  const PUBLIC_LIMIT_MAX = 30;
  const PUBLIC_LIMIT_WINDOW_MS = 10 * 60 * 1000;

  router.post(
    '/public/eltnoy-ai/chat',
    asyncRoute(async (request, response) => {
      const ip = String(request.ip || request.socket?.remoteAddress || 'unknown');
      const now = Date.now();
      const bucket = publicRateLimit.get(ip);
      if (bucket && bucket.resetAt > now) {
        if (bucket.count >= PUBLIC_LIMIT_MAX) {
          return response.status(429).json({
            error: 'Too many chat requests. Please wait a few minutes or call ELTNOY Support at +91 08062180615.',
          });
        }
        bucket.count += 1;
      } else {
        if (publicRateLimit.size > 2000) publicRateLimit.clear();
        publicRateLimit.set(ip, { count: 1, resetAt: now + PUBLIC_LIMIT_WINDOW_MS });
      }

      const body = (request.body ?? {}) as Record<string, unknown>;
      const message = String(body.message ?? '').trim().slice(0, 1000);
      if (!message) {
        return response.status(400).json({ error: 'Message is required.' });
      }

      const langRaw = String(body.language ?? 'Hinglish').trim();
      const language: 'Hinglish' | 'Hindi' | 'English' =
        langRaw === 'Hindi' || langRaw === 'English' ? langRaw : 'Hinglish';

      const historyRaw = Array.isArray(body.history) ? body.history.slice(-8) : [];
      const historyLines = historyRaw
        .map((item) => {
          const row = (item ?? {}) as Record<string, unknown>;
          const role = row.role === 'user' ? 'Visitor' : 'ELTNOY AI';
          return `${role}: ${String(row.text ?? '').slice(0, 400)}`;
        })
        .join('\n');

      const buildPublicFallback = (): string => {
        const lower = message.toLowerCase();
        if (lower.includes('demo') || lower.includes('price') || lower.includes('pricing') || lower.includes('plan') || lower.includes('cost') || lower.includes('fee')) {
          return `ELTNOY Technology Pvt Ltd complete digital setup (NGO ERP, School/College ERP, Exam Portal, Website & Live Meet) affordable plans par provide karta hai.\n• Free Demo book karne ke liye neeche "Book Free Demo" button click karein\n• Direct call: +91 08062180615\n• Email: support@eltnoy.com`;
        }
        if (lower.includes('ngo') || lower.includes('ai mentor') || lower.includes('csr') || lower.includes('blood')) {
          return `ELTNOY NGO ERP Suite mein milta hai:\n• NGO Website + Member, Volunteer & Staff Management\n• Auto P&L / Expenditure Graphs & AI Mentor Paid Reports\n• Cloud Storage Vault (Images, Videos & PDFs alag buckets)\n• ELTNOY Marketing Services (Instagram, FB, WhatsApp, YouTube, Google Ads)\n• Blood Camp ERP & ELTNOY Services Store.\nDemo ke liye "Book Free Demo" par click karein!`;
        }
        if (lower.includes('live') || lower.includes('meet') || lower.includes('class') || lower.includes('eclass')) {
          return `ELTNOY Live Meet & Virtual e-Class se aap online classes, NGO meetings, workshops aur webinars direct browser mein conduct kar sakte hain (no extra app needed). Neeche "Live Meet" shortcut se try karein.`;
        }
        if (lower.includes('utility') || lower.includes('pdf') || lower.includes('jpg') || lower.includes('word') || lower.includes('convert')) {
          return `ELTNOY Utility Tools mein JPG to PDF, PDF to JPG, Word to PDF, PDF Merge/Compress jaise document converters milte hain (₹199/6 months ya ₹300/1 year activation). Neeche "Utility Tools" par click karke dekhein.`;
        }
        if (lower.includes('exam') || lower.includes('admit') || lower.includes('result') || lower.includes('certificate')) {
          return `Online Exams, Admit Cards, Mock Tests, Results aur Certificate Verification ke liye aap homepage ke Student Portal / Exam section ya Top Navbar ka use kar sakte hain. Kisi bhi help ke liye +91 08062180615 par call karein.`;
        }
        return `Namaste! ELTNOY Technology (eltnoy.com) mein aapka swagat hai. Hum NGOs, Schools, Colleges aur Coaching Institutes ke liye All-in-One ERP, Online Exam Portal, Live Meet, AI Mentor, Cloud Storage aur Marketing Services provide karte hain.\n\nAap ERP pricing, NGO Dashboard, Free Demo, Live Meet ya Utility Tools ke baare mein pooch sakte hain — ya direct call karein: +91 08062180615.`;
      };

      const apiKey = (process.env.GEMINI_API_KEY || '').trim();
      const model = (process.env.GEMINI_AI_MENTOR_MODEL || 'gemini-2.5-flash').trim();

      if (!apiKey) {
        return response.json({
          source: 'structured_fallback',
          model: 'eltnoy-ai-assistant',
          reply: buildPublicFallback(),
        });
      }

      try {
        const langDirective =
          language === 'Hindi'
            ? 'Reply strictly in clear, warm Hindi (Devanagari script).'
            : language === 'English'
              ? 'Reply in crisp, warm Indian English.'
              : 'Reply in natural, friendly Hinglish (Hindi written in English script mixed with clear English product terms).';

        const promptText = [
          'You are ELTNOY AI, the official 24x7 website assistant on eltnoy.com for ELTNOY Technology Pvt Ltd (India).',
          langDirective,
          'Keep replies concise (4–7 lines or crisp bullets), helpful, and accurate.',
          'ELTNOY offers: All-in-One ERP for NGOs, Schools, Colleges, Coaching & Training Institutes; Online Exam & CBT Portal (Registration, Admit Cards, Mock Tests, Results, Certificate Verification); Live Meet & Virtual e-Class; Document Utility Tools (JPG↔PDF, Word↔PDF, ₹199/6m or ₹300/1yr); NGO Special Suite (Staff Management, Auto P&L & AI Mentor Paid Reports, Cloud Storage Vault for Images/Videos/PDFs, ELTNOY Marketing Services, Blood Camp ERP & Services Store).',
          'For demos, onboarding, or custom quotes, guide visitors to click "Book Free Demo" (/visitor-enquiry) or contact ELTNOY Support at +91 08062180615 / support@eltnoy.com.',
          'Never invent fake discounts or unverified legal claims.',
          historyLines ? `\nRecent conversation:\n${historyLines}` : '',
          `\nVisitor message: ${message}`,
        ].join('\n');

        const endpointBase = ['https:', '', 'generativelanguage.googleapis.com', 'v1beta', 'models'].join('/');
        const endpoint = `${endpointBase}/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 16000);

        const apiRes = await fetch(endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: controller.signal,
          body: JSON.stringify({
            contents: [{ role: 'user', parts: [{ text: promptText }] }],
            generationConfig: {
              temperature: 0.6,
              maxOutputTokens: 600,
            },
          }),
        });
        clearTimeout(timeout);

        if (!apiRes.ok) {
          return response.json({
            source: 'structured_fallback',
            model: 'eltnoy-ai-assistant',
            reply: buildPublicFallback(),
          });
        }

        const data = (await apiRes.json()) as {
          candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
        };
        const reply = data.candidates?.[0]?.content?.parts
          ?.map((p) => p.text ?? '')
          .join('\n')
          .trim();

        return response.json({
          source: reply ? 'gemini' : 'structured_fallback',
          model: reply ? model : 'eltnoy-ai-assistant',
          reply: reply || buildPublicFallback(),
        });
      } catch {
        return response.json({
          source: 'structured_fallback',
          model: 'eltnoy-ai-assistant',
          reply: buildPublicFallback(),
        });
      }
    }),
  );

  return router;
}
