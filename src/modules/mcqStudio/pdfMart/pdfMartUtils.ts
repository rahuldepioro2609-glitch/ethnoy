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

let sharedAudioCtx: AudioContext | null = null;

function getSharedAudioContext(): AudioContext | null {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;
    if (!sharedAudioCtx || sharedAudioCtx.state === 'closed') {
      sharedAudioCtx = new AudioCtx();
    }
    if (sharedAudioCtx.state === 'suspended') {
      void sharedAudioCtx.resume().catch(() => {});
    }
    return sharedAudioCtx;
  } catch {
    return null;
  }
}

/** Synthesize a realistic 2-layer hardcover paper page-turn sound (lift swoosh + soft settle). */
export function playPageTurnSound(dir: 'next' | 'prev' = 'next'): void {
  try {
    const ctx = getSharedAudioContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const sampleRate = ctx.sampleRate;

    // Layer 1: Warm paper lift & air swoosh (pink-weighted noise)
    const liftDur = 0.19;
    const liftLen = Math.floor(sampleRate * liftDur);
    const liftBuf = ctx.createBuffer(1, liftLen, sampleRate);
    const liftData = liftBuf.getChannelData(0);
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    for (let i = 0; i < liftLen; i += 1) {
      const white = Math.random() * 2 - 1;
      b0 = 0.997 * b0 + white * 0.029;
      b1 = 0.985 * b1 + white * 0.032;
      b2 = 0.95 * b2 + white * 0.048;
      const pink = (b0 + b1 + b2 + white * 0.18) * 0.7;
      const t = i / liftLen;
      const env = Math.pow(Math.sin(t * Math.PI), 1.15) * Math.pow(1 - t * 0.45, 0.7);
      liftData[i] = pink * env * 0.42;
    }

    const liftSrc = ctx.createBufferSource();
    liftSrc.buffer = liftBuf;
    const liftFilter = ctx.createBiquadFilter();
    liftFilter.type = 'bandpass';
    liftFilter.frequency.setValueAtTime(dir === 'next' ? 850 : 1050, now);
    liftFilter.frequency.exponentialRampToValueAtTime(dir === 'next' ? 2550 : 2150, now + liftDur * 0.8);
    liftFilter.Q.value = 0.75;

    const liftGain = ctx.createGain();
    liftGain.gain.setValueAtTime(0.9, now);
    liftSrc.connect(liftFilter);
    liftFilter.connect(liftGain);
    liftGain.connect(ctx.destination);
    liftSrc.start(now);

    // Layer 2: Soft paper settle on open book (~120ms after lift)
    const settleDur = 0.11;
    const settleLen = Math.floor(sampleRate * settleDur);
    const settleBuf = ctx.createBuffer(1, settleLen, sampleRate);
    const settleData = settleBuf.getChannelData(0);
    for (let i = 0; i < settleLen; i += 1) {
      const t = i / settleLen;
      const env = Math.sin(t * Math.PI) * Math.pow(1 - t, 1.4);
      settleData[i] = (Math.random() * 2 - 1) * env * 0.22;
    }

    const settleSrc = ctx.createBufferSource();
    settleSrc.buffer = settleBuf;
    const settleFilter = ctx.createBiquadFilter();
    settleFilter.type = 'lowpass';
    settleFilter.frequency.setValueAtTime(680, now + 0.12);
    settleFilter.frequency.exponentialRampToValueAtTime(260, now + 0.12 + settleDur);

    settleSrc.connect(settleFilter);
    settleFilter.connect(ctx.destination);
    settleSrc.start(now + 0.12);
  } catch {
    // Audio playback blocked or unavailable
  }
}

/** Synthesize a warm hardcover book-open rustle when the reader opens. */
export function playBookOpenSound(): void {
  try {
    const ctx = getSharedAudioContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const dur = 0.26;
    const len = Math.floor(ctx.sampleRate * dur);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i += 1) {
      const t = i / len;
      const env = Math.sin(t * Math.PI) * Math.pow(1 - t * 0.3, 0.8);
      data[i] = (Math.random() * 2 - 1) * env * 0.22;
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(480, now);
    filter.frequency.exponentialRampToValueAtTime(1450, now + dur * 0.55);
    filter.frequency.exponentialRampToValueAtTime(620, now + dur);
    filter.Q.value = 0.9;
    src.connect(filter);
    filter.connect(ctx.destination);
    src.start(now);
  } catch {
    // Audio playback blocked or unavailable
  }
}

/** Synthesize a subtle warm acoustic chime for bookmarking or toggling sound ON. */
export function playBookmarkSound(): void {
  try {
    const ctx = getSharedAudioContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const notes = [659.25, 880];
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + idx * 0.055);
      gain.gain.setValueAtTime(0.0001, now + idx * 0.055);
      gain.gain.exponentialRampToValueAtTime(0.055, now + idx * 0.055 + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.055 + 0.14);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.055);
      osc.stop(now + idx * 0.055 + 0.15);
    });
  } catch {
    // Audio playback blocked or unavailable
  }
}
