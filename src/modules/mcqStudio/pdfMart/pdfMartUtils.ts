import { MCQ_PLATFORM_COMMISSION_PERCENT } from '../types';

export const PDF_MART_COLORS = {
  primary: '#7C3AED',
  secondary: '#8B5CF6',
  navy: '#101B3F',
  background: '#F7F8FC',
  surface: '#FFFFFF',
  success: '#059669',
  text: '#172033',
  border: '#E5E7EB',
} as const;

export const PDF_MART_MAX_UPLOAD_MB = 150;
export const PDF_MART_MAX_UPLOAD_BYTES = PDF_MART_MAX_UPLOAD_MB * 1024 * 1024;
export const VIEW_PREF_STORAGE_KEY = 'eltnoy_pdf_mart_view_pref_v2';

export const COPY_PROTECTION_HONEST_NOTE =
  'Disabling download or print discourages casual saving in the reader, but cannot guarantee complete copy protection against screenshots or external capture.';

export const QUICK_SUBJECTS = [
  'Mathematics',
  'General Science',
  'General Studies / GK',
  'Reasoning',
  'English',
  'Hindi',
  'Physics',
  'Chemistry',
  'Biology',
  'Current Affairs',
] as const;

export const EXAM_CATEGORIES = [
  'SSC / Railway',
  'UPSC / State PSC',
  'NEET / JEE',
  'CTET / MPTET / TET',
  'Sainik / RMS / NVS',
  'Banking / IBPS',
  'School Board (Class 6–12)',
  'General Competitive',
] as const;

export const PUBLICATION_LANGUAGES = [
  'English',
  'Hindi (हिन्दी)',
  'Bilingual (Hindi + English)',
  'Sanskrit',
  'Marathi',
  'Regional',
] as const;

export const QUICK_PRICES = [0, 19, 49, 99, 149, 199] as const;

export function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

export function formatInrFromPaise(paise: number): string {
  const rupees = Math.max(0, Number(paise) || 0) / 100;
  return rupees === 0 ? '₹0' : `₹${rupees.toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
}

export function formatDateShort(iso: string): string {
  if (!iso) return '';
  try {
    return new Date(iso).toLocaleDateString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
  } catch {
    return '';
  }
}

export function computeCreatorPayoutInr(priceInr: number, commissionPct = MCQ_PLATFORM_COMMISSION_PERCENT) {
  const safePrice = Math.max(0, Number(priceInr) || 0);
  const fee = Math.round(safePrice * (commissionPct / 100) * 100) / 100;
  const creatorShare = Math.round((safePrice - fee) * 100) / 100;
  return { priceInr: safePrice, platformFeeInr: fee, creatorShareInr: creatorShare, commissionPct };
}

export function toAbsoluteUrl(url: string): string {
  if (!url) return '';
  if (/^https?:\/\//i.test(url)) return url;
  if (typeof window !== 'undefined') {
    return `${window.location.origin}${url.startsWith('/') ? '' : '/'}${url}`;
  }
  return url;
}

export function getPdfThumbnailUrl(pdfId: string, hasStoredPdf: boolean, version?: string): string | null {
  if (!pdfId || !hasStoredPdf) return null;
  const base = `/api/public/mcq-studio/pdf-mart/${encodeURIComponent(pdfId)}/thumbnail`;
  return version ? `${base}?v=${encodeURIComponent(version)}` : base;
}

export function getSubjectTheme(subject: string) {
  const s = (subject || '').toLowerCase();
  if (['math', 'quant', 'aptitude', 'algebra', 'geometry'].some((k) => s.includes(k))) {
    return {
      gradient: 'from-[#101B3F] via-[#1E3A8A] to-[#2563EB]',
      spine: '#0B1636',
      badge: 'bg-blue-50 text-blue-700 border-blue-200',
      accent: 'text-blue-200',
    };
  }
  if (['science', 'physics', 'chem', 'bio', 'neet', 'jee'].some((k) => s.includes(k))) {
    return {
      gradient: 'from-[#064E3B] via-[#059669] to-[#0D9488]',
      spine: '#04382B',
      badge: 'bg-emerald-50 text-emerald-700 border-emerald-200',
      accent: 'text-emerald-200',
    };
  }
  if (['gs', 'gk', 'history', 'polity', 'geo', 'upsc', 'psc', 'current'].some((k) => s.includes(k))) {
    return {
      gradient: 'from-[#451A03] via-[#92400E] to-[#B45309]',
      spine: '#2E1102',
      badge: 'bg-amber-50 text-amber-800 border-amber-200',
      accent: 'text-amber-200',
    };
  }
  if (['english', 'hindi', 'sanskrit', 'grammar', 'ctet', 'tet'].some((k) => s.includes(k))) {
    return {
      gradient: 'from-[#4C1D95] via-[#7C3AED] to-[#8B5CF6]',
      spine: '#35126B',
      badge: 'bg-purple-50 text-[#7C3AED] border-purple-200',
      accent: 'text-purple-200',
    };
  }
  return {
    gradient: 'from-[#101B3F] via-[#312E81] to-[#7C3AED]',
    spine: '#0A122B',
    badge: 'bg-slate-100 text-slate-700 border-slate-200',
    accent: 'text-indigo-200',
  };
}

export type PdfMartViewMode = 'bookshelf' | 'grid' | 'list';

export function loadSavedViewMode(): PdfMartViewMode {
  try {
    const val = window.localStorage.getItem(VIEW_PREF_STORAGE_KEY);
    if (val === 'bookshelf' || val === 'grid' || val === 'list') return val;
  } catch {
    // ignore storage errors
  }
  return 'bookshelf';
}

export function saveViewMode(mode: PdfMartViewMode): void {
  try {
    window.localStorage.setItem(VIEW_PREF_STORAGE_KEY, mode);
  } catch {
    // ignore storage errors
  }
}

/** Synthesize a soft paper-turn rustle sound using Web Audio API (zero external audio files). */
export function playPageTurnSound(): void {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    if (ctx.state === 'suspended') {
      void ctx.resume().catch(() => {});
    }
    const duration = 0.16;
    const sampleRate = ctx.sampleRate;
    const buffer = ctx.createBuffer(1, Math.floor(sampleRate * duration), sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i += 1) {
      const t = i / data.length;
      const env = Math.sin(t * Math.PI) * Math.pow(1 - t, 0.35);
      data[i] = (Math.random() * 2 - 1) * env * 0.28;
    }
    const noise = ctx.createBufferSource();
    noise.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(900, ctx.currentTime);
    filter.frequency.exponentialRampToValueAtTime(2400, ctx.currentTime + duration * 0.85);
    filter.Q.value = 0.85;
    noise.connect(filter);
    filter.connect(ctx.destination);
    noise.start();
    noise.onended = () => {
      void ctx.close().catch(() => {});
    };
  } catch {
    // Audio playback blocked or unavailable
  }
}
