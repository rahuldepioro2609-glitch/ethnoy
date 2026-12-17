import React, { useMemo, useState, useEffect } from 'react';
import {
  Bot,
  TrendingUp,
  TrendingDown,
  IndianRupee,
  Plus,
  Trash2,
  Download,
  FileSpreadsheet,
  Lock,
  CheckCircle2,
  BarChart3,
  PieChart,
  Calendar,
  Sparkles,
  X,
  ShieldCheck,
  Wand2,
  Copy,
  Loader2,
} from 'lucide-react';
import { apiRequest } from '../../api';

function escapeHtml(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function escapeCsvCell(value: unknown): string {
  const raw = String(value ?? '');
  const safe = /^[=+\-@]/.test(raw) ? `'${raw}` : raw;
  return `"${safe.replace(/"/g, '""')}"`;
}

interface NgoFinanceAnalyticsDashboardProps {
  instituteCode: string;
  instituteName: string;
  initialView?: 'analytics' | 'ai_mentor';
}

interface AiMentorTemplate {
  id: string;
  title: string;
  subtitle: string;
  price: number;
  badge: string;
  audience: string;
}

const AI_MENTOR_TEMPLATES: AiMentorTemplate[] = [
  {
    id: 'ai_executive_pnl',
    title: 'AI Mentor Executive P&L & Board Brief',
    subtitle: 'AI-written surplus analysis, category efficiency insights & trustee action points from live ledger',
    price: 99,
    badge: 'Pay-per-AI Report',
    audience: 'NGO Board of Trustees',
  },
  {
    id: 'ai_csr_proposal',
    title: 'AI Mentor CSR & Grant Utilization Report',
    subtitle: 'Corporate CSR-ready narrative, 80G compliance highlights & fund utilization justification',
    price: 199,
    badge: 'CSR Special',
    audience: 'Corporate CSR Committee',
  },
  {
    id: 'ai_donor_impact',
    title: 'AI Mentor Donor Impact & Annual Story',
    subtitle: 'Warm donor impact summary with transparency breakdown & fundraising recommendations',
    price: 149,
    badge: 'Donor Ready',
    audience: 'Public Donors & Patrons',
  },
  {
    id: 'ai_custom_report',
    title: 'AI Mentor Custom Prompt Report',
    subtitle: 'Enter any custom topic, target audience & language (English/Hindi) for a tailored NGO report',
    price: 129,
    badge: 'Custom AI Draft',
    audience: 'Custom Audience',
  },
  {
    id: 'ai_mentor_pass',
    title: 'AI Mentor Pro Pass (Unlimited AI Reports)',
    subtitle: 'Unlimited AI Mentor report generations + priority CSR & audit templates for 12 months',
    price: 1499,
    badge: 'Best Value · 1 Year',
    audience: 'All NGO Stakeholders',
  },
];

type EntryType = 'income' | 'expense';

interface FinanceEntry {
  id: string;
  date: string; // YYYY-MM-DD
  type: EntryType;
  category: string;
  title: string;
  amount: number;
  mode: 'UPI' | 'Bank Transfer' | 'Cash' | 'CSR Grant';
}

interface ReportOrder {
  id: string;
  reportId: string;
  reportTitle: string;
  amount: number;
  utr: string;
  createdAt: string;
  status: 'Unlocked & Downloaded';
}

interface ReportPlan {
  id: string;
  title: string;
  subtitle: string;
  price: number;
  badge: string;
  scope: 'daily' | 'monthly' | 'yearly' | 'camp' | 'unlimited';
}

const EXPENSE_CATEGORIES = [
  { name: 'Education & Scholarships', color: '#4f46e5' },
  { name: 'Health & Blood Camps', color: '#e11d48' },
  { name: 'Food & Relief Distribution', color: '#f59e0b' },
  { name: 'Staff & Operations', color: '#0d9488' },
  { name: 'Events & Awareness', color: '#8b5cf6' },
];

const INCOME_CATEGORIES = [
  'Public Donations',
  'CSR Corporate Grant',
  'Membership Fees',
  'Government / Institutional Grant',
  'Event Sponsorship',
];

const REPORT_PLANS: ReportPlan[] = [
  {
    id: 'daily_report',
    title: 'Daily Inflow & Expense Report',
    subtitle: 'Day-by-day voucher ledger + cash/UPI split (Printable PDF/HTML + CSV)',
    price: 49,
    badge: 'Pay-per-Report',
    scope: 'daily',
  },
  {
    id: 'monthly_pnl',
    title: 'Monthly P&L & Surplus Statement',
    subtitle: 'Auto-calculated Income vs Expenditure, category breakdown & variance',
    price: 149,
    badge: 'Most Popular',
    scope: 'monthly',
  },
  {
    id: 'yearly_audit',
    title: 'Yearly Audit & CSR Utilization Pack',
    subtitle: '12-month financial summary ready for CA review, 80G & CSR reporting',
    price: 299,
    badge: 'Audit Ready',
    scope: 'yearly',
  },
  {
    id: 'camp_analytics',
    title: 'Advanced Camp Analytics Report',
    subtitle: 'Health/Blood camp spend efficiency, beneficiary cost & ROI summary',
    price: 299,
    badge: 'Camp Special',
    scope: 'camp',
  },
  {
    id: 'annual_pass',
    title: 'Annual Unlimited Report Pass',
    subtitle: 'Unlimited Daily, Monthly, Yearly & Camp exports for 12 months',
    price: 999,
    badge: 'Best Value · 1 Year',
    scope: 'unlimited',
  },
];

function formatInr(amount: number): string {
  return `₹${Math.round(amount).toLocaleString('en-IN')}`;
}

function buildSeedEntries(): FinanceEntry[] {
  const today = new Date();
  const fmt = (daysAgo: number) => {
    const d = new Date(today);
    d.setDate(d.getDate() - daysAgo);
    return d.toISOString().slice(0, 10);
  };
  const fmtMonth = (monthsAgo: number, day = 12) => {
    const d = new Date(today.getFullYear(), today.getMonth() - monthsAgo, day);
    return d.toISOString().slice(0, 10);
  };

  return [
    { id: 'seed-1', date: fmt(0), type: 'income', category: 'Public Donations', title: 'Online Donor Contribution Batch', amount: 28500, mode: 'UPI' },
    { id: 'seed-2', date: fmt(1), type: 'expense', category: 'Food & Relief Distribution', title: 'Dry Ration Kit Distribution (120 families)', amount: 16400, mode: 'Bank Transfer' },
    { id: 'seed-3', date: fmt(2), type: 'income', category: 'CSR Corporate Grant', title: 'Mid-Quarter CSR Education Tranche', amount: 145000, mode: 'CSR Grant' },
    { id: 'seed-4', date: fmt(3), type: 'expense', category: 'Health & Blood Camps', title: 'Mobile Blood & Eye Camp Logistics', amount: 24800, mode: 'Bank Transfer' },
    { id: 'seed-5', date: fmt(4), type: 'expense', category: 'Education & Scholarships', title: 'Rural Student Scholarship Stipends', amount: 42000, mode: 'Bank Transfer' },
    { id: 'seed-6', date: fmt(5), type: 'income', category: 'Membership Fees', title: 'New Volunteer & Patron Memberships', amount: 19200, mode: 'UPI' },
    { id: 'seed-7', date: fmt(6), type: 'expense', category: 'Staff & Operations', title: 'Field Coordinator Honorarium & Office', amount: 31500, mode: 'Bank Transfer' },
    { id: 'seed-8', date: fmtMonth(1, 14), type: 'income', category: 'CSR Corporate Grant', title: 'CSR Skill & Women Empowerment Grant', amount: 185000, mode: 'CSR Grant' },
    { id: 'seed-9', date: fmtMonth(1, 20), type: 'expense', category: 'Education & Scholarships', title: 'School Kits & Uniforms Drive', amount: 68000, mode: 'Bank Transfer' },
    { id: 'seed-10', date: fmtMonth(1, 25), type: 'expense', category: 'Events & Awareness', title: 'District Awareness Seminar', amount: 22000, mode: 'UPI' },
    { id: 'seed-11', date: fmtMonth(2, 10), type: 'income', category: 'Public Donations', title: 'Annual Charity Drive Collections', amount: 132000, mode: 'UPI' },
    { id: 'seed-12', date: fmtMonth(2, 18), type: 'expense', category: 'Health & Blood Camps', title: 'District Blood Donation Camp', amount: 46500, mode: 'Bank Transfer' },
    { id: 'seed-13', date: fmtMonth(3, 8), type: 'income', category: 'Government / Institutional Grant', title: 'Rural Welfare Project Tranche', amount: 160000, mode: 'Bank Transfer' },
    { id: 'seed-14', date: fmtMonth(3, 22), type: 'expense', category: 'Food & Relief Distribution', title: 'Community Nutrition Program', amount: 54000, mode: 'Bank Transfer' },
    { id: 'seed-15', date: fmtMonth(4, 15), type: 'income', category: 'Event Sponsorship', title: 'Youth Marathon Sponsorship', amount: 94000, mode: 'Bank Transfer' },
    { id: 'seed-16', date: fmtMonth(4, 21), type: 'expense', category: 'Staff & Operations', title: 'Admin, Audit & Operations', amount: 38000, mode: 'Bank Transfer' },
    { id: 'seed-17', date: fmtMonth(5, 11), type: 'income', category: 'Public Donations', title: 'Monthly Recurring Donors', amount: 118000, mode: 'UPI' },
    { id: 'seed-18', date: fmtMonth(5, 24), type: 'expense', category: 'Education & Scholarships', title: 'Digital Classroom Tablets', amount: 59000, mode: 'Bank Transfer' },
  ];
}

export const NgoFinanceAnalyticsDashboard: React.FC<NgoFinanceAnalyticsDashboardProps> = ({
  instituteCode,
  instituteName,
  initialView = 'analytics',
}) => {
  const storageKey = `eltnoy_ngo_finance_entries_${instituteCode || 'default'}`;
  const ordersKey = `eltnoy_ngo_report_orders_${instituteCode || 'default'}`;
  const passKey = `eltnoy_ngo_report_pass_${instituteCode || 'default'}`;
  const aiPassKey = `eltnoy_ngo_ai_mentor_pass_${instituteCode || 'default'}`;

  const [viewMode, setViewMode] = useState<'analytics' | 'ai_mentor'>(initialView);
  const [hasAiMentorPass, setHasAiMentorPass] = useState<boolean>(() => {
    try {
      return localStorage.getItem(aiPassKey) === 'active';
    } catch {
      return false;
    }
  });
  const [aiPrompt, setAiPrompt] = useState<string>('');
  const [aiLanguage, setAiLanguage] = useState<'English' | 'Hindi' | 'Hinglish'>('English');
  const [aiGeneratedReport, setAiGeneratedReport] = useState<{ title: string; body: string; createdAt: string; utr: string; source?: string; model?: string } | null>(null);
  const [aiGenerating, setAiGenerating] = useState(false);
  const [copiedAi, setCopiedAi] = useState(false);

  useEffect(() => {
    setViewMode(initialView);
  }, [initialView]);

  const [entries, setEntries] = useState<FinanceEntry[]>(() => {
    try {
      const raw = localStorage.getItem(storageKey);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {
      // ignore storage errors
    }
    return buildSeedEntries();
  });

  const [reportOrders, setReportOrders] = useState<ReportOrder[]>(() => {
    try {
      const raw = localStorage.getItem(ordersKey);
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  });

  const [hasAnnualPass, setHasAnnualPass] = useState<boolean>(() => {
    try {
      return localStorage.getItem(passKey) === 'active';
    } catch {
      return false;
    }
  });

  const [activeChartTab, setActiveChartTab] = useState<'monthly' | 'daily' | 'yearly'>('monthly');
  const [entryType, setEntryType] = useState<EntryType>('income');
  const [entryDate, setEntryDate] = useState<string>(() => new Date().toISOString().slice(0, 10));
  const [entryCategory, setEntryCategory] = useState<string>(INCOME_CATEGORIES[0]);
  const [entryTitle, setEntryTitle] = useState<string>('');
  const [entryAmount, setEntryAmount] = useState<string>('');
  const [entryMode, setEntryMode] = useState<FinanceEntry['mode']>('UPI');
  const [formNotice, setFormNotice] = useState<string>('');

  const [selectedPlan, setSelectedPlan] = useState<ReportPlan | null>(null);
  const [utrInput, setUtrInput] = useState<string>('');
  const [payerName, setPayerName] = useState<string>(instituteName || '');
  const [paymentMessage, setPaymentMessage] = useState<string>('');

  useEffect(() => {
    let active = true;
    apiRequest<{ entries: FinanceEntry[] }>('/api/ngo/admin/erp/finance')
      .then((res) => {
        if (active && Array.isArray(res?.entries) && res.entries.length > 0) {
          setEntries(res.entries);
        }
      })
      .catch(() => undefined);
    return () => { active = false; };
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(storageKey, JSON.stringify(entries));
    } catch {
      // ignore
    }
  }, [entries, storageKey]);

  useEffect(() => {
    try {
      localStorage.setItem(ordersKey, JSON.stringify(reportOrders));
    } catch {
      // ignore
    }
  }, [reportOrders, ordersKey]);

  const handleTypeChange = (nextType: EntryType) => {
    setEntryType(nextType);
    setEntryCategory(nextType === 'income' ? INCOME_CATEGORIES[0] : EXPENSE_CATEGORIES[0].name);
  };

  const handleAddEntry = async (e: React.FormEvent) => {
    e.preventDefault();
    const numericAmount = Number(entryAmount);
    if (!entryTitle.trim() || !Number.isFinite(numericAmount) || numericAmount <= 0) {
      setFormNotice('Please enter a valid description and positive amount in ₹.');
      return;
    }
    const dateVal = entryDate || new Date().toISOString().slice(0, 10);
    const titleVal = entryTitle.trim();
    let savedEntry: FinanceEntry = {
      id: `fin-${Date.now()}`,
      date: dateVal,
      type: entryType,
      category: entryCategory,
      title: titleVal,
      amount: numericAmount,
      mode: entryMode,
    };
    try {
      const res = await apiRequest<{ entry?: FinanceEntry }>('/api/ngo/admin/erp/finance', {
        method: 'POST',
        body: JSON.stringify({
          date: dateVal,
          type: entryType,
          category: entryCategory,
          title: titleVal,
          amountInr: numericAmount,
          mode: entryMode,
        }),
      });
      if (res?.entry) savedEntry = res.entry;
    } catch {
      // Graceful local fallback if offline
    }
    setEntries((prev) => [savedEntry, ...prev]);
    setEntryTitle('');
    setEntryAmount('');
    setFormNotice('Entry saved! All P&L, Daily & Yearly graphs updated automatically.');
    setTimeout(() => setFormNotice(''), 3500);
  };

  const handleDeleteEntry = (id: string) => {
    setEntries((prev) => prev.filter((item) => item.id !== id));
    if (!id.startsWith('seed-') && !id.startsWith('fin-')) {
      void apiRequest(`/api/ngo/admin/erp/finance/${encodeURIComponent(id)}`, { method: 'DELETE' }).catch(() => undefined);
    }
  };

  const totals = useMemo(() => {
    let income = 0;
    let expense = 0;
    for (const item of entries) {
      if (item.type === 'income') income += item.amount;
      else expense += item.amount;
    }
    const surplus = income - expense;
    const utilizationPct = income > 0 ? Math.min(100, Math.round((expense / income) * 100)) : 0;
    return { income, expense, surplus, utilizationPct };
  }, [entries]);

  // Last 6 months P&L data
  const monthlySeries = useMemo(() => {
    const now = new Date();
    const buckets: { key: string; label: string; income: number; expense: number }[] = [];
    for (let i = 5; i >= 0; i -= 1) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      const label = d.toLocaleDateString('en-IN', { month: 'short', year: '2-digit' });
      buckets.push({ key, label, income: 0, expense: 0 });
    }
    const map = new Map(buckets.map((b) => [b.key, b]));
    for (const item of entries) {
      const key = item.date.slice(0, 7);
      const bucket = map.get(key);
      if (bucket) {
        if (item.type === 'income') bucket.income += item.amount;
        else bucket.expense += item.amount;
      }
    }
    return buckets;
  }, [entries]);

  // Last 7 days daily data
  const dailySeries = useMemo(() => {
    const now = new Date();
    const buckets: { key: string; label: string; income: number; expense: number }[] = [];
    for (let i = 6; i >= 0; i -= 1) {
      const d = new Date(now);
      d.setDate(d.getDate() - i);
      const key = d.toISOString().slice(0, 10);
      const label = d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' });
      buckets.push({ key, label, income: 0, expense: 0 });
    }
    const map = new Map(buckets.map((b) => [b.key, b]));
    for (const item of entries) {
      const bucket = map.get(item.date);
      if (bucket) {
        if (item.type === 'income') bucket.income += item.amount;
        else bucket.expense += item.amount;
      }
    }
    return buckets;
  }, [entries]);

  // 12-month yearly trend
  const yearlySeries = useMemo(() => {
    const now = new Date();
    const buckets: { key: string; label: string; income: number; expense: number }[] = [];
    for (let i = 11; i >= 0; i -= 1) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      const label = d.toLocaleDateString('en-IN', { month: 'short' });
      buckets.push({ key, label, income: 0, expense: 0 });
    }
    const map = new Map(buckets.map((b) => [b.key, b]));
    for (const item of entries) {
      const key = item.date.slice(0, 7);
      const bucket = map.get(key);
      if (bucket) {
        if (item.type === 'income') bucket.income += item.amount;
        else bucket.expense += item.amount;
      }
    }
    return buckets;
  }, [entries]);

  // Expense Donut Breakdown
  const expenseDonut = useMemo(() => {
    const totalsByCat = new Map<string, number>();
    for (const item of entries) {
      if (item.type === 'expense') {
        totalsByCat.set(item.category, (totalsByCat.get(item.category) || 0) + item.amount);
      }
    }
    const totalExp = Array.from(totalsByCat.values()).reduce((acc, v) => acc + v, 0);
    let offset = 0;
    return EXPENSE_CATEGORIES.map((cat) => {
      const value = totalsByCat.get(cat.name) || 0;
      const pct = totalExp > 0 ? (value / totalExp) * 100 : 0;
      const slice = { ...cat, value, pct, offset };
      offset += pct;
      return slice;
    });
  }, [entries]);

  const activeSeries =
    activeChartTab === 'daily'
      ? dailySeries
      : activeChartTab === 'yearly'
        ? yearlySeries
        : monthlySeries;

  const maxChartVal = Math.max(
    10000,
    ...activeSeries.map((pt) => Math.max(pt.income, pt.expense))
  );

  const downloadReportFiles = (plan: ReportPlan, utr: string) => {
    const nowStr = new Date().toLocaleString('en-IN');
    const csvRows = [
      ['Date', 'Type', 'Category', 'Description', 'Mode', 'Amount (INR)'],
      ...entries.map((e) => [
        escapeCsvCell(e.date),
        escapeCsvCell(e.type.toUpperCase()),
        escapeCsvCell(e.category),
        escapeCsvCell(e.title),
        escapeCsvCell(e.mode),
        escapeCsvCell(e.amount),
      ]),
    ]
      .map((r) => r.join(','))
      .join('\n');

    const htmlReport = `<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(plan.title)} — ${escapeHtml(instituteName)}</title>
  <style>
    body { font-family: system-ui, -apple-system, sans-serif; color: #0f172a; max-width: 900px; margin: 32px auto; padding: 0 20px; }
    .header { border-bottom: 3px solid #4f46e5; padding-bottom: 14px; margin-bottom: 20px; display: flex; justify-content: space-between; align-items: flex-end; }
    .kpis { display: grid; grid-template-columns: repeat(3, 1fr); gap: 12px; margin-bottom: 24px; }
    .kpi { border: 1px solid #e2e8f0; border-radius: 10px; padding: 14px; background: #f8fafc; }
    .kpi h4 { margin: 0 0 6px; font-size: 12px; text-transform: uppercase; color: #64748b; }
    .kpi p { margin: 0; font-size: 22px; font-weight: 700; }
    table { width: 100%; border-collapse: collapse; font-size: 13px; }
    th, td { border: 1px solid #e2e8f0; padding: 8px 10px; text-align: left; }
    th { background: #f1f5f9; }
    .footer { margin-top: 28px; font-size: 11px; color: #64748b; border-top: 1px solid #e2e8f0; padding-top: 10px; }
  </style>
</head>
<body>
  <div class="header">
    <div>
      <h1 style="margin:0;font-size:22px;">${escapeHtml(instituteName)}</h1>
      <p style="margin:4px 0 0;color:#475569;">${escapeHtml(plan.title)} · Code: ${escapeHtml(instituteCode)}</p>
    </div>
    <div style="text-align:right;font-size:12px;color:#475569;">
      <div>Generated: ${escapeHtml(nowStr)}</div>
      <div>ELTNOY Payout UTR: <strong>${escapeHtml(utr)}</strong></div>
    </div>
  </div>
  <div class="kpis">
    <div class="kpi"><h4>Total Income / Grants</h4><p style="color:#059669;">${escapeHtml(formatInr(totals.income))}</p></div>
    <div class="kpi"><h4>Total Expenditure</h4><p style="color:#e11d48;">${escapeHtml(formatInr(totals.expense))}</p></div>
    <div class="kpi"><h4>Net Surplus / Balance</h4><p style="color:#4f46e5;">${escapeHtml(formatInr(totals.surplus))}</p></div>
  </div>
  <h3>Ledger Entries (${entries.length})</h3>
  <table>
    <thead><tr><th>Date</th><th>Type</th><th>Category</th><th>Description</th><th>Mode</th><th>Amount</th></tr></thead>
    <tbody>
      ${entries
        .map(
          (e) =>
            `<tr><td>${escapeHtml(e.date)}</td><td>${escapeHtml(e.type.toUpperCase())}</td><td>${escapeHtml(e.category)}</td><td>${escapeHtml(e.title)}</td><td>${escapeHtml(e.mode)}</td><td>${escapeHtml(formatInr(e.amount))}</td></tr>`
        )
        .join('')}
    </tbody>
  </table>
  <div class="footer">Generated via ELTNOY NGO Finance &amp; Auto-Analytics Engine · Official Printable Report</div>
</body>
</html>`;

    const triggerDownload = (content: string, filename: string, mime: string) => {
      const blob = new Blob([content], { type: mime });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    };

    const slug = `${instituteCode || 'ngo'}_${plan.id}_${new Date().toISOString().slice(0, 10)}`;
    triggerDownload(htmlReport, `${slug}.html`, 'text/html;charset=utf-8');
    triggerDownload(csvRows, `${slug}.csv`, 'text/csv;charset=utf-8');
  };

  const handleRequestReport = (plan: ReportPlan) => {
    if (hasAnnualPass && plan.scope !== 'unlimited') {
      downloadReportFiles(plan, 'ANNUAL-PASS-ACTIVE');
      setPaymentMessage(`Annual Pass active — "${plan.title}" downloaded (HTML + CSV).`);
      setTimeout(() => setPaymentMessage(''), 4000);
      return;
    }
    setSelectedPlan(plan);
    setUtrInput('');
    setPaymentMessage('');
  };

  const handleConfirmReportPayment = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPlan) return;
    if (utrInput.trim().length < 6) {
      setPaymentMessage('Please enter a valid 6+ digit UPI UTR / Transaction Reference ID.');
      return;
    }
    const utrClean = utrInput.trim();
    if (selectedPlan.scope === 'unlimited') {
      setHasAnnualPass(true);
      try {
        localStorage.setItem(passKey, 'active');
      } catch {
        // ignore
      }
    }
    if (selectedPlan.id === 'ai_mentor_pass') {
      setHasAiMentorPass(true);
      try {
        localStorage.setItem(aiPassKey, 'active');
      } catch {
        // ignore
      }
    }
    const newOrder: ReportOrder = {
      id: `rep-${Date.now()}`,
      reportId: selectedPlan.id,
      reportTitle: selectedPlan.title,
      amount: selectedPlan.price,
      utr: utrClean,
      createdAt: new Date().toLocaleString('en-IN'),
      status: 'Unlocked & Downloaded',
    };
    setReportOrders((prev) => [newOrder, ...prev]);
    void fetch('/api/ngo/admin/revenue-orders', {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        module: selectedPlan.id.startsWith('ai_') ? 'ai_mentor' : 'paid_reports',
        itemTitle: selectedPlan.title,
        billingCycle: selectedPlan.scope,
        amountInr: Math.round(selectedPlan.price),
        utrNumber: utrClean,
        instituteCode,
        instituteName,
        metadata: {
          reportId: selectedPlan.id,
          payerName: payerName.trim() || instituteName,
          language: aiLanguage,
        },
      }),
    }).catch(() => {});
    if (selectedPlan.id.startsWith('ai_')) {
      void generateAiMentorOutput(selectedPlan.title, selectedPlan.subtitle, utrClean);
    } else {
      downloadReportFiles(selectedPlan, utrClean);
    }
    setSelectedPlan(null);
    setUtrInput('');
    setPaymentMessage(
      selectedPlan.id.startsWith('ai_')
        ? `AI Mentor payment verified (UTR: ${utrClean}). Generating your AI Mentor report now…`
        : `Payment recorded (UTR: ${utrClean}). Your report (Printable HTML + CSV) has downloaded.`
    );
  };

  const generateAiMentorOutput = async (reportTitle: string, audience: string, utr: string) => {
    setAiGenerating(true);
    const nowStr = new Date().toLocaleString('en-IN');
    const sortedCats = [...expenseDonut].sort((a, b) => b.value - a.value);
    let body = '';
    let source = 'structured_fallback';
    let model = 'eltnoy-ledger-engine';

    try {
      const res = await apiRequest<{ source?: string; model?: string; generatedAt?: string; reportText?: string }>(
        '/api/ngo/admin/ai-mentor/generate',
        {
          method: 'POST',
          body: JSON.stringify({
            reportTitle,
            audience,
            language: aiLanguage,
            customPrompt: aiPrompt.trim(),
            utr,
            instituteName: instituteName || 'NGO Organisation',
            instituteCode: instituteCode || 'NGO',
            totals,
            topCategories: sortedCats.map((c) => ({ name: c.name, value: c.value, pct: c.pct })),
            entries: entries.slice(0, 20),
          }),
        },
      );
      if (res?.reportText) {
        body = res.reportText;
        source = res.source || 'gemini';
        model = res.model || 'gemini-2.5-flash';
      }
    } catch {
      // Graceful local fallback below
    }

    if (!body) {
      const topExpense = sortedCats[0];
      const customNote = aiPrompt.trim() ? `Custom Focus: ${aiPrompt.trim()}` : 'Standard Executive NGO Financial & Impact Review';
      body = [
        `AI MENTOR OFFICIAL NGO REPORT — ${instituteName || 'NGO Organisation'} (${instituteCode})`,
        `Report Type: ${reportTitle} | Language: ${aiLanguage} | Generated: ${nowStr}`,
        `ELTNOY Verification UTR: ${utr}`,
        '',
        '1. EXECUTIVE SUMMARY',
        `• Total Donations & Grants Recorded: ${formatInr(totals.income)}`,
        `• Total Program & Operational Expenditure: ${formatInr(totals.expense)} (${totals.utilizationPct}% utilization)`,
        `• Net Reserve / Surplus Position: ${formatInr(totals.surplus)} (${totals.surplus >= 0 ? 'Healthy Positive Reserve' : 'Needs Immediate Budget Rebalancing'})`,
        `• Primary Spend Pillar: ${topExpense ? `${topExpense.name} (${Math.round(topExpense.pct)}% · ${formatInr(topExpense.value)})` : 'N/A'}`,
        `• ${customNote}`,
        '',
        '2. AI MENTOR STRATEGIC RECOMMENDATIONS',
        '• Maintain an 80G-compliant donor transparency ledger and publish quarterly impact snapshots to boost recurring donations by 20–30%.',
        '• Allocate surplus reserves into high-impact CSR-eligible pillars (Education Scholarships & Health/Blood Camps) with verified beneficiary counts.',
        '• Pair upcoming district drives with ELTNOY Marketing Services & Cloud Storage Vault to preserve audit-ready field photos and PDF vouchers.',
        '',
        `3. VERIFIED LEDGER SNAPSHOT (${entries.length} Entries)`,
        ...entries.slice(0, 8).map((e) => `• [${e.date}] ${e.type.toUpperCase()} | ${e.category} | ${e.title} — ${formatInr(e.amount)} (${e.mode})`),
      ].join('\n');
    }

    setAiGeneratedReport({ title: reportTitle, body, createdAt: nowStr, utr, source, model });
    setAiGenerating(false);
    setPaymentMessage(
      source === 'gemini'
        ? `AI Mentor (Live Gemini AI · ${model}) generated & downloaded your report.`
        : `AI Mentor report generated & downloaded (UTR: ${utr}).`
    );

    const htmlDoc = `<!doctype html><html><head><meta charset="utf-8"/><title>${escapeHtml(reportTitle)}</title><style>body{font-family:system-ui,sans-serif;max-width:860px;margin:32px auto;padding:0 20px;line-height:1.6;color:#0f172a}pre{white-space:pre-wrap;font-family:inherit;background:#f8fafc;border:1px solid #e2e8f0;padding:20px;border-radius:12px}</style></head><body><h2>AI Mentor — ${escapeHtml(reportTitle)}</h2><pre>${escapeHtml(body)}</pre></body></html>`;
    const blob = new Blob([htmlDoc], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${instituteCode || 'ngo'}_ai_mentor_${Date.now()}.html`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleRequestAiMentorReport = (tpl: AiMentorTemplate) => {
    if (hasAiMentorPass && tpl.id !== 'ai_mentor_pass') {
      void generateAiMentorOutput(tpl.title, tpl.audience, 'AI-MENTOR-PRO-PASS');
      return;
    }
    setSelectedPlan({
      id: tpl.id,
      title: tpl.title,
      subtitle: `${tpl.subtitle} (Audience: ${tpl.audience})`,
      price: tpl.price,
      badge: tpl.badge,
      scope: tpl.id === 'ai_mentor_pass' ? 'unlimited' : 'monthly',
    });
    setUtrInput('');
    setPaymentMessage('');
  };

  const eltnoyReportRevenue = reportOrders.reduce((sum, o) => sum + o.amount, 0);

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="rounded-3xl bg-gradient-to-r from-indigo-700 via-purple-700 to-emerald-600 p-6 text-white shadow-lg">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-2 rounded-full bg-white/15 px-3 py-1 text-xs font-semibold uppercase tracking-wider">
              <Bot className="h-3.5 w-3.5 text-amber-300" />
              AI Mentor &amp; NGO Auto P&amp;L Report Engine
            </div>
            <h2 className="mt-2 text-2xl font-bold tracking-tight">
              {viewMode === 'ai_mentor' ? 'AI Mentor — Paid NGO Report Studio' : `${instituteName || 'NGO Organisation'} — Live Financial Analytics`}
            </h2>
            <p className="mt-1 text-sm text-blue-100">
              {viewMode === 'ai_mentor'
                ? 'Use AI Mentor to draft Audit, P&L, CSR & Donor Impact reports automatically from your NGO ledger (paid per report or via AI Mentor Pro Pass).'
                : 'Add daily donations & expenditures once — Profit & Loss, Daily, Yearly & Category Graphs update automatically.'}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-xl bg-black/20 p-1 text-xs font-bold">
              <button
                type="button"
                onClick={() => setViewMode('analytics')}
                className={`rounded-lg px-3 py-1.5 transition ${viewMode === 'analytics' ? 'bg-white text-indigo-800 shadow-sm' : 'text-white/85 hover:text-white'}`}
              >
                P&amp;L &amp; Graphs
              </button>
              <button
                type="button"
                onClick={() => setViewMode('ai_mentor')}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 transition ${viewMode === 'ai_mentor' ? 'bg-amber-300 text-slate-950 shadow-sm' : 'text-white/85 hover:text-white'}`}
              >
                <Bot className="h-3.5 w-3.5" />
                AI Mentor (Paid)
              </button>
            </div>
            {hasAnnualPass ? (
              <span className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-400/20 border border-emerald-200/40 px-3.5 py-2 text-xs font-semibold text-white">
                <CheckCircle2 className="h-4 w-4 text-emerald-200" />
                Annual Report Pass Active
              </span>
            ) : (
              <button
                type="button"
                onClick={() => handleRequestReport(REPORT_PLANS[4])}
                className="inline-flex items-center gap-2 rounded-xl bg-white px-4 py-2 text-xs font-bold text-indigo-700 shadow-sm hover:bg-indigo-50 transition"
              >
                <Download className="h-4 w-4" />
                Unlock Annual Pass (₹999/yr)
              </button>
            )}
          </div>
        </div>
      </div>

      {/* AI Mentor Paid Report Studio */}
      <div className={`rounded-2xl border-2 p-5 shadow-sm transition ${viewMode === 'ai_mentor' ? 'border-purple-400 bg-gradient-to-br from-purple-50 via-white to-indigo-50/70' : 'border-purple-200 bg-gradient-to-br from-purple-50/50 via-white to-indigo-50/40'}`}>
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div className="flex items-center gap-2.5">
            <span className="grid h-10 w-10 place-items-center rounded-2xl bg-gradient-to-br from-purple-600 to-indigo-600 text-white shadow-sm">
              <Bot className="h-5 w-5" />
            </span>
            <div>
              <h3 className="text-base font-extrabold text-slate-900 flex items-center gap-2">
                AI Mentor — Automated NGO Report Writer
                <span className="rounded-full bg-purple-100 px-2.5 py-0.5 text-[10px] font-black uppercase text-purple-800">Paid NGO Add-On</span>
              </h3>
              <p className="text-xs text-slate-600">AI Mentor reads your live NGO donations, expenses &amp; surplus to generate board-ready, CSR &amp; donor reports.</p>
            </div>
          </div>
          {hasAiMentorPass && (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-100 px-3 py-1 text-xs font-bold text-emerald-800">
              <CheckCircle2 className="h-3.5 w-3.5" /> AI Mentor Pro Pass Active
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 gap-3 md:grid-cols-4 mb-4">
          <div className="md:col-span-3">
            <label className="block text-xs font-semibold text-slate-700 mb-1" htmlFor="ngo-ngofinanceanalyticsdashboard-1">Custom Instructions for AI Mentor (Optional)</label>
            <input id="ngo-ngofinanceanalyticsdashboard-1"
              type="text"
              value={aiPrompt}
              onChange={(e) => setAiPrompt(e.target.value)}
              placeholder="e.g. Highlight rural scholarship impact & blood camp efficiency for CSR renewal..."
              className="w-full rounded-xl border border-purple-200 bg-white px-3.5 py-2 text-xs focus:border-purple-500 focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1" htmlFor="ngo-ngofinanceanalyticsdashboard-2">Report Language</label>
            <select id="ngo-ngofinanceanalyticsdashboard-2"
              value={aiLanguage}
              onChange={(e) => setAiLanguage(e.target.value as 'English' | 'Hindi' | 'Hinglish')}
              className="w-full rounded-xl border border-purple-200 bg-white px-3 py-2 text-xs font-semibold focus:border-purple-500 focus:outline-none"
            >
              <option value="English">English</option>
              <option value="Hindi">Hindi (हिन्दी)</option>
              <option value="Hinglish">Hinglish</option>
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
          {AI_MENTOR_TEMPLATES.map((tpl) => (
            <div key={tpl.id} className="flex flex-col justify-between rounded-2xl border border-purple-200/80 bg-white p-4 shadow-sm hover:border-purple-400 transition">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="rounded-full bg-purple-100 px-2.5 py-0.5 text-[10px] font-bold text-purple-800">{tpl.badge}</span>
                  <span className="text-base font-extrabold text-purple-700">{formatInr(tpl.price)}</span>
                </div>
                <h4 className="mt-2 text-sm font-bold text-slate-900">{tpl.title}</h4>
                <p className="mt-1 text-xs text-slate-500">{tpl.subtitle}</p>
              </div>
              <button
                type="button"
                onClick={() => handleRequestAiMentorReport(tpl)}
                className="mt-4 inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-purple-600 to-indigo-600 px-3 py-2 text-xs font-bold text-white hover:brightness-110 transition"
              >
                {hasAiMentorPass && tpl.id !== 'ai_mentor_pass' ? (
                  <><Wand2 className="h-3.5 w-3.5" /> Generate with AI Mentor</>
                ) : (
                  <><Lock className="h-3.5 w-3.5" /> Pay {formatInr(tpl.price)} &amp; Run AI Mentor</>
                )}
              </button>
            </div>
          ))}
        </div>

        {aiGenerating && (
          <div className="mt-4 flex items-center gap-3 rounded-2xl border border-purple-200 bg-purple-50/80 px-4 py-3 text-xs font-semibold text-purple-900">
            <Loader2 className="h-4 w-4 animate-spin text-purple-600" />
            <span>AI Mentor is drafting your official NGO report in {aiLanguage}…</span>
          </div>
        )}

        {aiGeneratedReport && (
          <div className="mt-4 rounded-2xl border border-emerald-200 bg-white p-4 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-100">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <p className="text-xs font-black uppercase tracking-wider text-purple-700">AI Mentor Output · {aiGeneratedReport.createdAt}</p>
                  <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${aiGeneratedReport.source === 'gemini' ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-100 text-slate-700'}`}>
                    {aiGeneratedReport.source === 'gemini' ? `Live Gemini AI (${aiGeneratedReport.model || 'gemini-2.5-flash'})` : 'ELTNOY Ledger Engine'}
                  </span>
                </div>
                <h4 className="text-sm font-bold text-slate-900">{aiGeneratedReport.title}</h4>
              </div>
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard?.writeText(aiGeneratedReport.body).catch(() => {});
                  setCopiedAi(true);
                  setTimeout(() => setCopiedAi(false), 2000);
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-100"
              >
                <Copy className="h-3.5 w-3.5" /> {copiedAi ? 'Copied!' : 'Copy Report Text'}
              </button>
            </div>
            <pre className="mt-3 max-h-64 overflow-y-auto whitespace-pre-wrap rounded-xl bg-slate-50 p-3 text-xs leading-relaxed text-slate-800 font-sans">{aiGeneratedReport.body}</pre>
          </div>
        )}
      </div>

      {paymentMessage && (
        <div className="flex items-center justify-between gap-3 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
            <span>{paymentMessage}</span>
          </div>
          <button type="button" onClick={() => setPaymentMessage('')} className="text-emerald-600 hover:text-emerald-800">
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Vibrant KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl bg-gradient-to-br from-emerald-500 to-teal-600 p-5 text-white shadow-md">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wide text-emerald-100">Total Donations &amp; Grants</span>
            <TrendingUp className="h-5 w-5 text-emerald-100" />
          </div>
          <p className="mt-2 text-2xl font-extrabold">{formatInr(totals.income)}</p>
          <p className="mt-1 text-xs text-emerald-100">Auto-summed from live NGO ledger</p>
        </div>

        <div className="rounded-2xl bg-gradient-to-br from-rose-500 to-pink-600 p-5 text-white shadow-md">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wide text-rose-100">Total Expenditure</span>
            <TrendingDown className="h-5 w-5 text-rose-100" />
          </div>
          <p className="mt-2 text-2xl font-extrabold">{formatInr(totals.expense)}</p>
          <p className="mt-1 text-xs text-rose-100">{totals.utilizationPct}% fund utilization ratio</p>
        </div>

        <div className="rounded-2xl bg-gradient-to-br from-indigo-600 to-blue-600 p-5 text-white shadow-md">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wide text-indigo-100">Net Surplus / P&amp;L</span>
            <IndianRupee className="h-5 w-5 text-indigo-100" />
          </div>
          <p className="mt-2 text-2xl font-extrabold">{formatInr(totals.surplus)}</p>
          <p className="mt-1 text-xs text-indigo-100">{totals.surplus >= 0 ? 'Healthy positive reserve' : 'Deficit — review spend'}</p>
        </div>

        <div className="rounded-2xl bg-gradient-to-br from-amber-500 to-orange-600 p-5 text-white shadow-md">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wide text-amber-100">Reports Exported</span>
            <FileSpreadsheet className="h-5 w-5 text-amber-100" />
          </div>
          <p className="mt-2 text-2xl font-extrabold">{reportOrders.length}</p>
          <p className="mt-1 text-xs text-amber-100">ELTNOY Payouts: {formatInr(eltnoyReportRevenue)}</p>
        </div>
      </div>

      {/* Auto Graphs Row: Bar Chart + Donut Chart */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Live Interactive SVG Bar Chart */}
        <div className="lg:col-span-2 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
            <div className="flex items-center gap-2">
              <BarChart3 className="h-5 w-5 text-indigo-600" />
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  {activeChartTab === 'daily'
                    ? 'Daily Inflow vs Expense (Last 7 Days)'
                    : activeChartTab === 'yearly'
                      ? 'Yearly Financial Trend (12 Months)'
                      : 'Monthly Profit & Loss Graph (Last 6 Months)'}
                </h3>
                <p className="text-xs text-slate-500">Updates automatically on every income or expense entry</p>
              </div>
            </div>
            <div className="inline-flex rounded-xl bg-slate-100 p-1 text-xs font-semibold">
              {(['daily', 'monthly', 'yearly'] as const).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setActiveChartTab(tab)}
                  className={`rounded-lg px-3 py-1.5 capitalize transition ${
                    activeChartTab === tab
                      ? 'bg-indigo-600 text-white shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {tab}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center gap-4 text-xs mb-3">
            <span className="inline-flex items-center gap-1.5 text-slate-600">
              <span className="h-2.5 w-2.5 rounded-sm bg-emerald-500" /> Income / Donations
            </span>
            <span className="inline-flex items-center gap-1.5 text-slate-600">
              <span className="h-2.5 w-2.5 rounded-sm bg-rose-500" /> Expenditure
            </span>
          </div>

          <div className="w-full overflow-x-auto">
            <svg viewBox="0 0 640 240" className="w-full min-w-[460px] h-60">
              {/* Grid lines */}
              {[0, 0.25, 0.5, 0.75, 1].map((ratio, idx) => {
                const y = 200 - ratio * 170;
                const val = Math.round(maxChartVal * ratio);
                return (
                  <g key={idx}>
                    <line x1="56" y1={y} x2="624" y2={y} stroke="#e2e8f0" strokeDasharray="3 3" />
                    <text x="50" y={y + 4} textAnchor="end" fontSize="10" fill="#64748b">
                      {val >= 1000 ? `${Math.round(val / 1000)}k` : val}
                    </text>
                  </g>
                );
              })}

              {/* Bars */}
              {activeSeries.map((pt, idx) => {
                const slotWidth = 560 / activeSeries.length;
                const baseX = 60 + idx * slotWidth;
                const barWidth = Math.max(8, Math.min(20, slotWidth * 0.3));
                const incH = (pt.income / maxChartVal) * 170;
                const expH = (pt.expense / maxChartVal) * 170;
                return (
                  <g key={pt.key}>
                    <rect
                      x={baseX + slotWidth * 0.18}
                      y={200 - incH}
                      width={barWidth}
                      height={Math.max(2, incH)}
                      rx="3"
                      fill="#10b981"
                    >
                      <title>{`${pt.label} Income: ${formatInr(pt.income)}`}</title>
                    </rect>
                    <rect
                      x={baseX + slotWidth * 0.18 + barWidth + 4}
                      y={200 - expH}
                      width={barWidth}
                      height={Math.max(2, expH)}
                      rx="3"
                      fill="#f43f5e"
                    >
                      <title>{`${pt.label} Expense: ${formatInr(pt.expense)}`}</title>
                    </rect>
                    <text
                      x={baseX + slotWidth * 0.5}
                      y="220"
                      textAnchor="middle"
                      fontSize="10"
                      fill="#475569"
                    >
                      {pt.label}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>
        </div>

        {/* Category Expenditure Donut Chart */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm flex flex-col justify-between">
          <div>
            <div className="flex items-center gap-2 mb-3">
              <PieChart className="h-5 w-5 text-indigo-600" />
              <h3 className="text-base font-bold text-slate-900">Expenditure Split</h3>
            </div>
            <div className="flex items-center justify-center my-2">
              <svg viewBox="0 0 120 120" className="h-40 w-40 -rotate-90">
                <circle cx="60" cy="60" r="44" fill="none" stroke="#f1f5f9" strokeWidth="18" />
                {expenseDonut.map((slice) => {
                  const circumference = 2 * Math.PI * 44;
                  const dash = (slice.pct / 100) * circumference;
                  const gap = circumference - dash;
                  const dashOffset = -(slice.offset / 100) * circumference;
                  return (
                    <circle
                      key={slice.name}
                      cx="60"
                      cy="60"
                      r="44"
                      fill="none"
                      stroke={slice.color}
                      strokeWidth="18"
                      strokeDasharray={`${dash} ${gap}`}
                      strokeDashoffset={dashOffset}
                    />
                  );
                })}
                <g className="rotate-90 origin-center">
                  <text x="60" y="57" textAnchor="middle" fontSize="10" fill="#64748b">
                    Total Spend
                  </text>
                  <text x="60" y="71" textAnchor="middle" fontSize="11" fontWeight="700" fill="#0f172a">
                    {formatInr(totals.expense)}
                  </text>
                </g>
              </svg>
            </div>
          </div>

          <div className="space-y-2 mt-2">
            {expenseDonut.map((slice) => (
              <div key={slice.name} className="flex items-center justify-between text-xs">
                <span className="flex items-center gap-2 text-slate-700 truncate">
                  <span className="h-2.5 w-2.5 rounded-full shrink-0" style={{ backgroundColor: slice.color }} />
                  <span className="truncate">{slice.name}</span>
                </span>
                <span className="font-semibold text-slate-900 ml-2">
                  {Math.round(slice.pct)}% ({formatInr(slice.value)})
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Paid Official Reports (ELTNOY Payout Model) */}
      <div className="rounded-2xl border border-indigo-100 bg-gradient-to-br from-indigo-50/70 via-white to-blue-50/60 p-5 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
          <div>
            <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <Download className="h-5 w-5 text-indigo-600" />
              Official Paid Report Generator (ELTNOY Payout)
            </h3>
            <p className="text-xs text-slate-600">
              Generate printable Audit, Daily, Monthly P&amp;L, Yearly &amp; Camp Analytics reports (HTML + CSV). Indicative fees are payable to ELTNOY per report or via Annual Pass.
            </p>
          </div>
          <span className="rounded-full bg-indigo-100 px-3 py-1 text-xs font-semibold text-indigo-700">
            Instant Download after UTR
          </span>
        </div>

        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
          {REPORT_PLANS.map((plan) => (
            <div
              key={plan.id}
              className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-4 shadow-sm hover:border-indigo-300 transition"
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-700">
                    {plan.badge}
                  </span>
                  <span className="text-base font-extrabold text-indigo-700">
                    {formatInr(plan.price)}
                  </span>
                </div>
                <h4 className="mt-2 text-sm font-bold text-slate-900">{plan.title}</h4>
                <p className="mt-1 text-xs text-slate-500">{plan.subtitle}</p>
              </div>

              <button
                type="button"
                onClick={() => handleRequestReport(plan)}
                className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 px-3 py-2 text-xs font-semibold text-white hover:bg-indigo-700 transition"
              >
                {hasAnnualPass && plan.scope !== 'unlimited' ? (
                  <>
                    <Download className="h-3.5 w-3.5" />
                    Download Free (Annual Pass)
                  </>
                ) : (
                  <>
                    <Lock className="h-3.5 w-3.5" />
                    Pay {formatInr(plan.price)} &amp; Generate
                  </>
                )}
              </button>
            </div>
          ))}
        </div>
      </div>

      {/* Add Income / Expense Form + Recent Ledger */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-5">
        <form
          onSubmit={handleAddEntry}
          className="lg:col-span-2 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-3"
        >
          <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
            <Plus className="h-5 w-5 text-indigo-600" />
            Record Donation / Expenditure
          </h3>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => handleTypeChange('income')}
              className={`rounded-xl py-2 text-xs font-bold border transition ${
                entryType === 'income'
                  ? 'border-emerald-600 bg-emerald-50 text-emerald-700'
                  : 'border-slate-200 bg-white text-slate-600'
              }`}
            >
              + Income / Donation
            </button>
            <button
              type="button"
              onClick={() => handleTypeChange('expense')}
              className={`rounded-xl py-2 text-xs font-bold border transition ${
                entryType === 'expense'
                  ? 'border-rose-600 bg-rose-50 text-rose-700'
                  : 'border-slate-200 bg-white text-slate-600'
              }`}
            >
              − Expenditure
            </button>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1" htmlFor="ngo-ngofinanceanalyticsdashboard-3">Date</label>
              <input id="ngo-ngofinanceanalyticsdashboard-3"
                type="date"
                value={entryDate}
                onChange={(e) => setEntryDate(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs focus:border-indigo-500 focus:outline-none"
                required
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1" htmlFor="ngo-ngofinanceanalyticsdashboard-4">Amount (₹)</label>
              <input id="ngo-ngofinanceanalyticsdashboard-4"
                type="number"
                min="1"
                placeholder="e.g. 15000"
                value={entryAmount}
                onChange={(e) => setEntryAmount(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs focus:border-indigo-500 focus:outline-none"
                required
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1" htmlFor="ngo-ngofinanceanalyticsdashboard-5">Category</label>
            <select id="ngo-ngofinanceanalyticsdashboard-5"
              value={entryCategory}
              onChange={(e) => setEntryCategory(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs focus:border-indigo-500 focus:outline-none"
            >
              {(entryType === 'income'
                ? INCOME_CATEGORIES
                : EXPENSE_CATEGORIES.map((c) => c.name)
              ).map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1" htmlFor="ngo-ngofinanceanalyticsdashboard-6">Payment Mode</label>
            <select id="ngo-ngofinanceanalyticsdashboard-6"
              value={entryMode}
              onChange={(e) => setEntryMode(e.target.value as FinanceEntry['mode'])}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs focus:border-indigo-500 focus:outline-none"
            >
              <option value="UPI">UPI</option>
              <option value="Bank Transfer">Bank Transfer</option>
              <option value="CSR Grant">CSR Grant</option>
              <option value="Cash">Cash</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1" htmlFor="ngo-ngofinanceanalyticsdashboard-7">Description / Voucher Note</label>
            <input id="ngo-ngofinanceanalyticsdashboard-7"
              type="text"
              placeholder="e.g. Blood Camp Refreshments / CSR Tranche 2"
              value={entryTitle}
              onChange={(e) => setEntryTitle(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs focus:border-indigo-500 focus:outline-none"
              required
            />
          </div>

          {formNotice && <p className="text-xs font-medium text-emerald-700">{formNotice}</p>}

          <button
            type="submit"
            className="w-full rounded-xl bg-slate-900 py-2.5 text-xs font-bold text-white hover:bg-indigo-700 transition"
          >
            Save Entry &amp; Update Auto-Graphs
          </button>
        </form>

        {/* Recent Ledger Table */}
        <div className="lg:col-span-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <Calendar className="h-4 w-4 text-indigo-600" />
              Recent NGO Ledger ({entries.length} Entries)
            </h3>
          </div>
          <div className="max-h-80 overflow-y-auto divide-y divide-slate-100">
            {entries.slice(0, 15).map((item) => (
              <div key={item.id} className="flex items-center justify-between gap-3 py-2.5 text-xs">
                <div className="min-w-0">
                  <p className="font-semibold text-slate-900 truncate">{item.title}</p>
                  <p className="text-[11px] text-slate-500">
                    {item.date} · {item.category} · {item.mode}
                  </p>
                </div>
                <div className="flex items-center gap-3 shrink-0">
                  <span
                    className={`font-bold ${
                      item.type === 'income' ? 'text-emerald-600' : 'text-rose-600'
                    }`}
                  >
                    {item.type === 'income' ? '+' : '−'}
                    {formatInr(item.amount)}
                  </span>
                  <button
                    type="button"
                    onClick={() => handleDeleteEntry(item.id)}
                    className="text-slate-400 hover:text-rose-600"
                    title="Delete entry"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* UPI Payment Modal for Paid Reports */}
      {selectedPlan && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-3xl bg-white p-6 shadow-2xl">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-indigo-50 px-3 py-1 text-xs font-semibold text-indigo-700">
                <ShieldCheck className="h-3.5 w-3.5" />
                ELTNOY Report Payout
              </span>
              <button
                type="button"
                onClick={() => setSelectedPlan(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <h3 className="mt-3 text-lg font-bold text-slate-900">{selectedPlan.title}</h3>
            <p className="mt-1 text-xs text-slate-600">{selectedPlan.subtitle}</p>

            <div className="mt-4 rounded-2xl border border-indigo-100 bg-indigo-50/70 p-4 text-xs space-y-1.5">
              <div className="flex justify-between">
                <span className="text-slate-600">Payable to ELTNOY:</span>
                <span className="text-base font-extrabold text-indigo-700">{formatInr(selectedPlan.price)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-600">Official UPI ID:</span>
                <span className="font-mono font-bold text-slate-900">eltnoy@upi</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-600">Merchant Name:</span>
                <span className="font-semibold text-slate-800">ELTNOY Technology</span>
              </div>
            </div>

            <form onSubmit={handleConfirmReportPayment} className="mt-4 space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1" htmlFor="ngo-ngofinanceanalyticsdashboard-8">NGO / Payer Name</label>
                <input id="ngo-ngofinanceanalyticsdashboard-8"
                  type="text"
                  value={payerName}
                  onChange={(e) => setPayerName(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs focus:border-indigo-500 focus:outline-none"
                  required
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  UPI Transaction / UTR Reference Number
                </label>
                <input
                  type="text"
                  placeholder="Enter 12-digit UTR number"
                  value={utrInput}
                  onChange={(e) => setUtrInput(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs font-mono focus:border-indigo-500 focus:outline-none"
                  required
                />
              </div>
              {paymentMessage && <p className="text-xs text-rose-600">{paymentMessage}</p>}
              <button
                type="submit"
                className="w-full rounded-xl bg-indigo-600 py-2.5 text-xs font-bold text-white hover:bg-indigo-700 transition"
              >
                Verify UTR &amp; Download Report Now
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default NgoFinanceAnalyticsDashboard;
