import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  ClipboardList,
  Copy,
  ExternalLink,
  FileText,
  Film,
  HardDrive,
  Loader2,
  Play,
  Plus,
  Radio,
  ShieldCheck,
  ShoppingCart,
  Trash2,
  Upload,
  Video,
  Youtube,
} from 'lucide-react';
import { apiRequest } from '../../api';

export interface LmsHubStorageSummary {
  freeQuotaBytes: number;
  purchasedBytes: number;
  totalQuotaBytes: number;
  videoBytes: number;
  pdfBytes: number;
  usedBytes: number;
  remainingBytes: number;
  usagePercent: number;
  isQuotaExceeded: boolean;
  freeStartedAt: string;
  freeExpiresAt: string;
}

export interface LmsHubLiveClass {
  id: string;
  title: string;
  subject: string;
  batchName: string;
  teacherName: string;
  provider: 'youtube_live' | 'zoom' | 'obs' | 'eltnoy';
  scheduleLabel: string;
  status: 'scheduled' | 'live' | 'completed';
  youtubeLiveUrl?: string;
  zoomJoinUrl?: string;
  zoomMeetingId?: string;
  zoomPasscode?: string;
  obsRtmpUrl?: string;
  obsStreamKey?: string;
  obsPlaybackUrl?: string;
  createdAt: string;
}

export interface LmsHubRecordedVideo {
  id: string;
  title: string;
  subject: string;
  batchName: string;
  durationLabel: string;
  sourceType: 'youtube_unlisted' | 'server_upload';
  youtubeUrl?: string;
  fileName?: string;
  mimeType?: string;
  sizeBytes: number;
  fileDataUrl?: string;
  createdAt: string;
}

export interface LmsHubPdfMaterial {
  id: string;
  title: string;
  subject: string;
  batchName: string;
  category: 'notes' | 'assignment' | 'homework' | 'syllabus' | 'pyq';
  fileName: string;
  sizeBytes: number;
  fileDataUrl?: string;
  createdAt: string;
}

export interface LmsHubTestQuestion {
  id: string;
  prompt: string;
  optionA: string;
  optionB: string;
  optionC: string;
  optionD: string;
  correctOption: 'A' | 'B' | 'C' | 'D';
  marks: number;
}

export interface LmsHubTest {
  id: string;
  title: string;
  subject: string;
  classBatch: string;
  durationMinutes: number;
  totalMarks: number;
  passingMarks: number;
  negativeMarking: number;
  status: 'draft' | 'published';
  questions: LmsHubTestQuestion[];
  createdAt: string;
  updatedAt: string;
}

export interface LmsHubStoragePlan {
  id: 'add-50gb' | 'add-100gb' | 'add-250gb' | 'add-500gb' | 'add-1tb';
  label: string;
  addedGb: number;
  addedBytes: number;
  priceInr: number;
  validityDays: number;
  badge: string;
}

export interface LmsHubStorageOrder {
  id: string;
  planId: string;
  label: string;
  addedGb: number;
  addedBytes: number;
  priceInr: number;
  paymentRef: string;
  purchasedAt: string;
  expiresAt: string;
  status: 'active';
}

export interface LmsHubPayload {
  storage: LmsHubStorageSummary;
  liveClasses: LmsHubLiveClass[];
  recordedVideos: LmsHubRecordedVideo[];
  pdfMaterials: LmsHubPdfMaterial[];
  tests: LmsHubTest[];
  storagePlans: LmsHubStoragePlan[];
  storageOrders: LmsHubStorageOrder[];
}

export type LmsHubTab = 'live' | 'recorded' | 'pdfs' | 'tests' | 'storage';

export function formatStorageBytes(bytes: number): string {
  const safe = Math.max(0, Number(bytes) || 0);
  if (safe === 0) return '0 MB';
  const gb = safe / (1024 * 1024 * 1024);
  if (gb >= 1) return `${gb.toFixed(gb >= 10 ? 1 : 2)} GB`;
  const mb = safe / (1024 * 1024);
  if (mb >= 1) return `${mb.toFixed(1)} MB`;
  const kb = safe / 1024;
  return `${Math.max(1, Math.round(kb))} KB`;
}

function emptyQuestion(): LmsHubTestQuestion {
  return {
    id: `q-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    prompt: '',
    optionA: '',
    optionB: '',
    optionC: '',
    optionD: '',
    correctOption: 'A',
    marks: 4,
  };
}

interface InstituteLmsHubPanelProps {
  instituteName: string;
  initialTab?: LmsHubTab;
}

export const InstituteLmsHubPanel: React.FC<InstituteLmsHubPanelProps> = ({
  instituteName,
  initialTab = 'live',
}) => {
  const [hub, setHub] = useState<LmsHubPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [activeTab, setActiveTab] = useState<LmsHubTab>(initialTab);
  const [bannerMsg, setBannerMsg] = useState<{ tone: 'ok' | 'err'; text: string } | null>(null);

  // Live Class form state
  const [liveProvider, setLiveProvider] = useState<'youtube_live' | 'zoom' | 'obs' | 'eltnoy'>('youtube_live');
  const [liveTitle, setLiveTitle] = useState('');
  const [liveSubject, setLiveSubject] = useState('Mathematics');
  const [liveBatch, setLiveBatch] = useState('Class X · Morning Batch');
  const [liveTeacher, setLiveTeacher] = useState('Senior Faculty');
  const [liveSchedule, setLiveSchedule] = useState('Today · 5:00 PM');
  const [youtubeLiveUrl, setYoutubeLiveUrl] = useState('');
  const [zoomJoinUrl, setZoomJoinUrl] = useState('');
  const [zoomMeetingId, setZoomMeetingId] = useState('');
  const [zoomPasscode, setZoomPasscode] = useState('');
  const [obsRtmpUrl, setObsRtmpUrl] = useState('rtmp://a.rtmp.youtube.com/live2');
  const [obsStreamKey, setObsStreamKey] = useState('');
  const [obsPlaybackUrl, setObsPlaybackUrl] = useState('');

  // Recorded Video form state
  const [recSourceType, setRecSourceType] = useState<'youtube_unlisted' | 'server_upload'>('youtube_unlisted');
  const [recTitle, setRecTitle] = useState('');
  const [recSubject, setRecSubject] = useState('Physics');
  const [recBatch, setRecBatch] = useState('Class XII · Target Batch');
  const [recDuration, setRecDuration] = useState('45 min');
  const [recYoutubeUrl, setRecYoutubeUrl] = useState('');
  const [recFileName, setRecFileName] = useState('');
  const [recSizeBytes, setRecSizeBytes] = useState<number>(0);
  const [recDataUrl, setRecDataUrl] = useState('');

  // PDF Material form state
  const [pdfTitle, setPdfTitle] = useState('');
  const [pdfSubject, setPdfSubject] = useState('Science');
  const [pdfBatch, setPdfBatch] = useState('All Batches');
  const [pdfCategory, setPdfCategory] = useState<'notes' | 'assignment' | 'homework' | 'syllabus' | 'pyq'>('notes');
  const [pdfFileName, setPdfFileName] = useState('');
  const [pdfSizeBytes, setPdfSizeBytes] = useState<number>(0);
  const [pdfDataUrl, setPdfDataUrl] = useState('');

  // Test Maker form state
  const [testTitle, setTestTitle] = useState('');
  const [testSubject, setTestSubject] = useState('Mathematics');
  const [testBatch, setTestBatch] = useState('Class X');
  const [testDuration, setTestDuration] = useState(60);
  const [testPassingMarks, setTestPassingMarks] = useState(33);
  const [testNegative, setTestNegative] = useState(0);
  const [testStatus, setTestStatus] = useState<'draft' | 'published'>('published');
  const [testQuestions, setTestQuestions] = useState<LmsHubTestQuestion[]>([emptyQuestion()]);

  // Storage Purchase form state
  const [paymentRef, setPaymentRef] = useState('');

  const flash = useCallback((tone: 'ok' | 'err', text: string) => {
    setBannerMsg({ tone, text });
    window.setTimeout(() => {
      setBannerMsg((cur) => (cur?.text === text ? null : cur));
    }, 5500);
  }, []);

  const loadHub = useCallback(async () => {
    try {
      setLoading(true);
      const data = await apiRequest<LmsHubPayload>('/api/center/lms-hub');
      setHub(data);
    } catch (err) {
      flash('err', err instanceof Error ? err.message : 'Unable to load LMS Hub data.');
    } finally {
      setLoading(false);
    }
  }, [flash]);

  useEffect(() => {
    void loadHub();
  }, [loadHub]);

  const handleVideoFilePick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setRecFileName(file.name);
    setRecSizeBytes(file.size);
    if (!recTitle.trim()) {
      setRecTitle(file.name.replace(/\.[^.]+$/, ''));
    }
    if (file.size <= 8 * 1024 * 1024) {
      const reader = new FileReader();
      reader.onload = () => setRecDataUrl(typeof reader.result === 'string' ? reader.result : '');
      reader.readAsDataURL(file);
    } else {
      setRecDataUrl('');
    }
  };

  const handlePdfFilePick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setPdfFileName(file.name);
    setPdfSizeBytes(file.size);
    if (!pdfTitle.trim()) {
      setPdfTitle(file.name.replace(/\.[^.]+$/, ''));
    }
    if (file.size <= 8 * 1024 * 1024) {
      const reader = new FileReader();
      reader.onload = () => setPdfDataUrl(typeof reader.result === 'string' ? reader.result : '');
      reader.readAsDataURL(file);
    } else {
      setPdfDataUrl('');
    }
  };

  const handleCreateLiveClass = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!liveTitle.trim()) return flash('err', 'Please enter a live class title.');
    try {
      setBusy(true);
      await apiRequest('/api/center/lms-hub/live-classes', {
        method: 'POST',
        body: JSON.stringify({
          title: liveTitle.trim(),
          subject: liveSubject.trim() || 'General',
          batchName: liveBatch.trim() || 'All Batches',
          teacherName: liveTeacher.trim() || 'Faculty',
          provider: liveProvider,
          scheduleLabel: liveSchedule.trim() || 'Today · Live',
          youtubeLiveUrl: liveProvider === 'youtube_live' ? youtubeLiveUrl.trim() : '',
          zoomJoinUrl: liveProvider === 'zoom' ? zoomJoinUrl.trim() : '',
          zoomMeetingId: liveProvider === 'zoom' ? zoomMeetingId.trim() : '',
          zoomPasscode: liveProvider === 'zoom' ? zoomPasscode.trim() : '',
          obsRtmpUrl: liveProvider === 'obs' ? obsRtmpUrl.trim() : '',
          obsStreamKey: liveProvider === 'obs' ? obsStreamKey.trim() : '',
          obsPlaybackUrl: liveProvider === 'obs' ? obsPlaybackUrl.trim() : '',
        }),
      });
      setLiveTitle('');
      setYoutubeLiveUrl('');
      setZoomJoinUrl('');
      setZoomMeetingId('');
      setZoomPasscode('');
      setObsStreamKey('');
      setObsPlaybackUrl('');
      await loadHub();
      flash('ok', 'Live class connected and saved.');
    } catch (err) {
      flash('err', err instanceof Error ? err.message : 'Could not save live class.');
    } finally {
      setBusy(false);
    }
  };

  const handleUpdateLiveStatus = async (id: string, status: 'scheduled' | 'live' | 'completed') => {
    try {
      setBusy(true);
      await apiRequest(`/api/center/lms-hub/live-classes/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      await loadHub();
    } catch (err) {
      flash('err', err instanceof Error ? err.message : 'Could not update status.');
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteLiveClass = async (id: string) => {
    try {
      setBusy(true);
      await apiRequest(`/api/center/lms-hub/live-classes/${encodeURIComponent(id)}`, { method: 'DELETE' });
      await loadHub();
      flash('ok', 'Live class removed.');
    } catch (err) {
      flash('err', err instanceof Error ? err.message : 'Could not delete live class.');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveRecordedVideo = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!recTitle.trim()) return flash('err', 'Please enter a video title.');
    if (recSourceType === 'youtube_unlisted' && !recYoutubeUrl.trim()) {
      return flash('err', 'Please paste the YouTube Unlisted video link.');
    }
    if (recSourceType === 'server_upload' && recSizeBytes <= 0) {
      return flash('err', 'Please select a video file to upload to our server.');
    }
    try {
      setBusy(true);
      await apiRequest('/api/center/lms-hub/recorded-videos', {
        method: 'POST',
        body: JSON.stringify({
          title: recTitle.trim(),
          subject: recSubject.trim() || 'General',
          batchName: recBatch.trim() || 'All Batches',
          durationLabel: recDuration.trim() || '45 min',
          sourceType: recSourceType,
          youtubeUrl: recSourceType === 'youtube_unlisted' ? recYoutubeUrl.trim() : '',
          fileName: recSourceType === 'server_upload' ? recFileName : '',
          sizeBytes: recSourceType === 'server_upload' ? recSizeBytes : 0,
          fileDataUrl: recSourceType === 'server_upload' ? recDataUrl : '',
        }),
      });
      setRecTitle('');
      setRecYoutubeUrl('');
      setRecFileName('');
      setRecSizeBytes(0);
      setRecDataUrl('');
      await loadHub();
      flash(
        'ok',
        recSourceType === 'youtube_unlisted'
          ? 'YouTube Unlisted video linked (0 B server storage used).'
          : 'Video uploaded to ELTNOY server and counted in your storage quota.'
      );
    } catch (err) {
      flash('err', err instanceof Error ? err.message : 'Could not save recorded video.');
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteRecordedVideo = async (id: string) => {
    try {
      setBusy(true);
      await apiRequest(`/api/center/lms-hub/recorded-videos/${encodeURIComponent(id)}`, { method: 'DELETE' });
      await loadHub();
      flash('ok', 'Recorded video deleted and storage updated.');
    } catch (err) {
      flash('err', err instanceof Error ? err.message : 'Could not delete video.');
    } finally {
      setBusy(false);
    }
  };

  const handleUploadPdf = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pdfTitle.trim()) return flash('err', 'Please enter a PDF title.');
    if (!pdfFileName || pdfSizeBytes <= 0) return flash('err', 'Please choose a PDF file to upload.');
    try {
      setBusy(true);
      await apiRequest('/api/center/lms-hub/pdf-materials', {
        method: 'POST',
        body: JSON.stringify({
          title: pdfTitle.trim(),
          subject: pdfSubject.trim() || 'General',
          batchName: pdfBatch.trim() || 'All Batches',
          category: pdfCategory,
          fileName: pdfFileName,
          sizeBytes: pdfSizeBytes,
          fileDataUrl: pdfDataUrl,
        }),
      });
      setPdfTitle('');
      setPdfFileName('');
      setPdfSizeBytes(0);
      setPdfDataUrl('');
      await loadHub();
      flash('ok', 'PDF uploaded and counted toward your 50 GB server storage.');
    } catch (err) {
      flash('err', err instanceof Error ? err.message : 'Could not upload PDF.');
    } finally {
      setBusy(false);
    }
  };

  const handleDeletePdf = async (id: string) => {
    try {
      setBusy(true);
      await apiRequest(`/api/center/lms-hub/pdf-materials/${encodeURIComponent(id)}`, { method: 'DELETE' });
      await loadHub();
      flash('ok', 'PDF removed and storage space reclaimed.');
    } catch (err) {
      flash('err', err instanceof Error ? err.message : 'Could not delete PDF.');
    } finally {
      setBusy(false);
    }
  };

  const handleCreateTest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!testTitle.trim()) return flash('err', 'Please enter a Test title.');
    const validQuestions = testQuestions.filter(
      (q) => q.prompt.trim() && q.optionA.trim() && q.optionB.trim() && q.optionC.trim() && q.optionD.trim()
    );
    if (validQuestions.length === 0) {
      return flash('err', 'Please complete at least 1 MCQ question with all 4 options.');
    }
    try {
      setBusy(true);
      await apiRequest('/api/center/lms-hub/tests', {
        method: 'POST',
        body: JSON.stringify({
          title: testTitle.trim(),
          subject: testSubject.trim() || 'General',
          classBatch: testBatch.trim() || 'All Batches',
          durationMinutes: Number(testDuration) || 60,
          passingMarks: Number(testPassingMarks) || 33,
          negativeMarking: Number(testNegative) || 0,
          status: testStatus,
          questions: validQuestions,
        }),
      });
      setTestTitle('');
      setTestQuestions([emptyQuestion()]);
      await loadHub();
      flash('ok', `Test "${testTitle.trim()}" created with ${validQuestions.length} MCQ question(s).`);
    } catch (err) {
      flash('err', err instanceof Error ? err.message : 'Could not create test.');
    } finally {
      setBusy(false);
    }
  };

  const handleToggleTestStatus = async (test: LmsHubTest) => {
    try {
      setBusy(true);
      await apiRequest(`/api/center/lms-hub/tests/${encodeURIComponent(test.id)}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: test.status === 'published' ? 'draft' : 'published' }),
      });
      await loadHub();
    } catch (err) {
      flash('err', err instanceof Error ? err.message : 'Could not update test status.');
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteTest = async (id: string) => {
    try {
      setBusy(true);
      await apiRequest(`/api/center/lms-hub/tests/${encodeURIComponent(id)}`, { method: 'DELETE' });
      await loadHub();
      flash('ok', 'Test deleted.');
    } catch (err) {
      flash('err', err instanceof Error ? err.message : 'Could not delete test.');
    } finally {
      setBusy(false);
    }
  };

  const handlePurchaseStorage = async (plan: LmsHubStoragePlan) => {
    try {
      setBusy(true);
      await apiRequest('/api/center/lms-hub/storage/purchase', {
        method: 'POST',
        body: JSON.stringify({
          planId: plan.id,
          paymentRef: paymentRef.trim() || `UPI-${Date.now().toString(36).toUpperCase()}`,
        }),
      });
      setPaymentRef('');
      await loadHub();
      flash('ok', `${plan.label} activated! Your institute server storage quota has been expanded.`);
    } catch (err) {
      flash('err', err instanceof Error ? err.message : 'Could not activate storage add-on.');
    } finally {
      setBusy(false);
    }
  };

  const storage = hub?.storage;
  const totalQuestionMarks = testQuestions.reduce((sum, q) => sum + (Number(q.marks) || 0), 0);

  return (
    <div className="space-y-5 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
      {/* Top Header + 50 GB Free (1 Year) Storage Meter */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-100 pb-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-indigo-50 px-3 py-1 text-[11px] font-extrabold text-indigo-700">
              <Radio className="h-3.5 w-3.5" />
              Institute LMS &amp; Test Studio
            </span>
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-bold text-emerald-700">
              <ShieldCheck className="h-3.5 w-3.5" />
              50 GB Free · 1 Year Included
            </span>
          </div>
          <h3 className="mt-1.5 text-lg font-black text-[#0b2545]">
            {instituteName} — YouTube Live, Zoom, OBS, Recorded Videos, PDFs &amp; Test Maker
          </h3>
        </div>

        {storage && (
          <div className="min-w-[260px] rounded-xl border border-slate-200 bg-slate-50/90 p-3">
            <div className="flex items-center justify-between text-xs">
              <span className="inline-flex items-center gap-1.5 font-extrabold text-slate-800">
                <HardDrive className="h-3.5 w-3.5 text-indigo-600" />
                Server Storage (Videos + PDFs)
              </span>
              <span className="font-bold text-indigo-700">
                {formatStorageBytes(storage.usedBytes)} / {formatStorageBytes(storage.totalQuotaBytes)}
              </span>
            </div>
            <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-200">
              <div
                className={`h-full rounded-full transition-all ${
                  storage.usagePercent >= 90
                    ? 'bg-rose-500'
                    : storage.usagePercent >= 70
                      ? 'bg-amber-500'
                      : 'bg-indigo-600'
                }`}
                style={{ width: `${Math.max(2, Math.min(100, storage.usagePercent))}%` }}
              />
            </div>
            <div className="mt-1.5 flex items-center justify-between text-[11px] text-slate-600">
              <span>
                Videos: {formatStorageBytes(storage.videoBytes)} · PDFs: {formatStorageBytes(storage.pdfBytes)}
              </span>
              <button
                type="button"
                onClick={() => setActiveTab('storage')}
                className="cursor-pointer font-extrabold text-indigo-700 hover:underline"
              >
                Buy More →
              </button>
            </div>
          </div>
        )}
      </div>

      {/* 5 Feature Tabs */}
      <div className="flex flex-wrap gap-2">
        {[
          { id: 'live' as const, label: `Live Classes (${hub?.liveClasses.length ?? 0})`, icon: Video },
          { id: 'recorded' as const, label: `Recorded Videos (${hub?.recordedVideos.length ?? 0})`, icon: Film },
          { id: 'pdfs' as const, label: `PDF Materials (${hub?.pdfMaterials.length ?? 0})`, icon: FileText },
          { id: 'tests' as const, label: `Test Portal & Maker (${hub?.tests.length ?? 0})`, icon: ClipboardList },
          { id: 'storage' as const, label: '50 GB Storage & Purchase', icon: HardDrive },
        ].map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex cursor-pointer items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-extrabold transition ${
                active
                  ? 'bg-[#2563eb] text-white shadow-sm'
                  : 'border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
              }`}
            >
              <Icon className="h-4 w-4" />
              {tab.label}
            </button>
          );
        })}
      </div>

      {bannerMsg && (
        <div
          className={`flex items-center gap-2 rounded-xl border px-4 py-2.5 text-xs font-bold ${
            bannerMsg.tone === 'ok'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
              : 'border-rose-200 bg-rose-50 text-rose-900'
          }`}
        >
          {bannerMsg.tone === 'ok' ? (
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
          ) : (
            <AlertTriangle className="h-4 w-4 shrink-0 text-rose-600" />
          )}
          <span>{bannerMsg.text}</span>
        </div>
      )}

      {loading && !hub ? (
        <div className="flex items-center justify-center gap-2 py-10 text-sm font-semibold text-slate-500">
          <Loader2 className="h-4 w-4 animate-spin" />
          Loading Institute LMS Hub…
        </div>
      ) : (
        <>
          {/* TAB 1: LIVE CLASSES (YouTube Live + Zoom + OBS + ELTNOY) */}
          {activeTab === 'live' && (
            <div className="grid gap-5 lg:grid-cols-5">
              <form
                onSubmit={handleCreateLiveClass}
                className="space-y-3 rounded-2xl border border-slate-200 bg-slate-50/70 p-4 lg:col-span-2"
              >
                <h4 className="text-sm font-black text-[#0b2545]">Connect Live Class Stream</h4>
                <div className="grid grid-cols-2 gap-2">
                  {[
                    { id: 'youtube_live' as const, label: 'YouTube Live', tone: 'text-rose-700 bg-rose-50 border-rose-200' },
                    { id: 'zoom' as const, label: 'Zoom Meeting', tone: 'text-blue-700 bg-blue-50 border-blue-200' },
                    { id: 'obs' as const, label: 'OBS Studio (RTMP)', tone: 'text-purple-700 bg-purple-50 border-purple-200' },
                    { id: 'eltnoy' as const, label: 'ELTNOY Stage', tone: 'text-emerald-700 bg-emerald-50 border-emerald-200' },
                  ].map((prov) => (
                    <button
                      key={prov.id}
                      type="button"
                      onClick={() => setLiveProvider(prov.id)}
                      className={`cursor-pointer rounded-xl border px-3 py-2 text-xs font-extrabold transition ${
                        liveProvider === prov.id
                          ? `${prov.tone} ring-2 ring-offset-1 ring-blue-500`
                          : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                      }`}
                    >
                      {prov.label}
                    </button>
                  ))}
                </div>

                <input
                  value={liveTitle}
                  onChange={(e) => setLiveTitle(e.target.value)}
                  placeholder="Class Title (e.g. Trigonometry Live Revision)"
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-900"
                />
                <div className="grid grid-cols-2 gap-2">
                  <input
                    value={liveSubject}
                    onChange={(e) => setLiveSubject(e.target.value)}
                    placeholder="Subject"
                    className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
                  />
                  <input
                    value={liveBatch}
                    onChange={(e) => setLiveBatch(e.target.value)}
                    placeholder="Class / Batch"
                    className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <input
                    value={liveTeacher}
                    onChange={(e) => setLiveTeacher(e.target.value)}
                    placeholder="Teacher Name"
                    className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
                  />
                  <input
                    value={liveSchedule}
                    onChange={(e) => setLiveSchedule(e.target.value)}
                    placeholder="Schedule (e.g. Today 6 PM)"
                    className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
                  />
                </div>

                {liveProvider === 'youtube_live' && (
                  <input
                    value={youtubeLiveUrl}
                    onChange={(e) => setYoutubeLiveUrl(e.target.value)}
                    placeholder="YouTube Live Link (https://youtube.com/live/...)"
                    className="w-full rounded-xl border border-rose-300 bg-white px-3 py-2 text-xs"
                  />
                )}

                {liveProvider === 'zoom' && (
                  <div className="space-y-2">
                    <input
                      value={zoomJoinUrl}
                      onChange={(e) => setZoomJoinUrl(e.target.value)}
                      placeholder="Zoom Join URL (https://zoom.us/j/...)"
                      className="w-full rounded-xl border border-blue-300 bg-white px-3 py-2 text-xs"
                    />
                    <div className="grid grid-cols-2 gap-2">
                      <input
                        value={zoomMeetingId}
                        onChange={(e) => setZoomMeetingId(e.target.value)}
                        placeholder="Zoom Meeting ID"
                        className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
                      />
                      <input
                        value={zoomPasscode}
                        onChange={(e) => setZoomPasscode(e.target.value)}
                        placeholder="Passcode"
                        className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
                      />
                    </div>
                  </div>
                )}

                {liveProvider === 'obs' && (
                  <div className="space-y-2">
                    <input
                      value={obsRtmpUrl}
                      onChange={(e) => setObsRtmpUrl(e.target.value)}
                      placeholder="OBS RTMP Server URL (rtmp://...)"
                      className="w-full rounded-xl border border-purple-300 bg-white px-3 py-2 text-xs font-mono"
                    />
                    <input
                      value={obsStreamKey}
                      onChange={(e) => setObsStreamKey(e.target.value)}
                      placeholder="OBS Stream Key (keep private)"
                      className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-mono"
                    />
                    <input
                      value={obsPlaybackUrl}
                      onChange={(e) => setObsPlaybackUrl(e.target.value)}
                      placeholder="Student Playback URL (YouTube / HLS Link)"
                      className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
                    />
                  </div>
                )}

                <button
                  type="submit"
                  disabled={busy}
                  className="inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#2563eb] px-4 py-2.5 text-xs font-black text-white shadow-xs hover:bg-[#1d4ed8] disabled:opacity-60"
                >
                  <Plus className="h-4 w-4" />
                  {busy ? 'Saving…' : 'Save & Connect Live Class'}
                </button>
              </form>

              <div className="space-y-3 lg:col-span-3">
                <h4 className="text-sm font-black text-[#0b2545]">
                  Connected Live Classes ({hub?.liveClasses.length ?? 0})
                </h4>
                {!hub?.liveClasses.length ? (
                  <div className="rounded-2xl border border-dashed border-slate-300 bg-slate-50/70 p-6 text-center text-xs text-slate-500">
                    No YouTube Live, Zoom, or OBS classes added yet. Connect your first live class on the left.
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {hub.liveClasses.map((cls) => {
                      const openUrl = cls.youtubeLiveUrl || cls.zoomJoinUrl || cls.obsPlaybackUrl || '';
                      return (
                        <div
                          key={cls.id}
                          className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-2xs"
                        >
                          <div className="flex flex-wrap items-start justify-between gap-2">
                            <div>
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="rounded-full bg-indigo-50 px-2 py-0.5 text-[10px] font-extrabold uppercase text-indigo-700">
                                  {cls.provider.replace('_', ' ')}
                                </span>
                                <span
                                  className={`rounded-full px-2 py-0.5 text-[10px] font-extrabold uppercase ${
                                    cls.status === 'live'
                                      ? 'bg-rose-100 text-rose-700'
                                      : cls.status === 'completed'
                                        ? 'bg-emerald-100 text-emerald-700'
                                        : 'bg-amber-100 text-amber-800'
                                  }`}
                                >
                                  {cls.status}
                                </span>
                                <span className="text-[11px] font-semibold text-slate-500">
                                  {cls.scheduleLabel}
                                </span>
                              </div>
                              <p className="mt-1 text-sm font-extrabold text-slate-900">{cls.title}</p>
                              <p className="text-[11px] text-slate-600">
                                {cls.subject} · {cls.batchName} · {cls.teacherName}
                              </p>
                              {cls.provider === 'zoom' && (cls.zoomMeetingId || cls.zoomPasscode) && (
                                <p className="mt-1 font-mono text-[11px] text-blue-700">
                                  ID: {cls.zoomMeetingId || '—'} · Passcode: {cls.zoomPasscode || '—'}
                                </p>
                              )}
                              {cls.provider === 'obs' && cls.obsRtmpUrl && (
                                <div className="mt-1 flex flex-wrap items-center gap-2 font-mono text-[11px] text-purple-700">
                                  <span className="truncate max-w-[260px]">RTMP: {cls.obsRtmpUrl}</span>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      void navigator.clipboard?.writeText(
                                        `Server: ${cls.obsRtmpUrl}\nStream Key: ${cls.obsStreamKey || ''}`
                                      );
                                      flash('ok', 'OBS RTMP details copied to clipboard.');
                                    }}
                                    className="inline-flex cursor-pointer items-center gap-1 rounded-md bg-purple-50 px-2 py-0.5 text-[10px] font-bold hover:bg-purple-100"
                                  >
                                    <Copy className="h-3 w-3" /> Copy OBS
                                  </button>
                                </div>
                              )}
                            </div>

                            <div className="flex flex-wrap items-center gap-1.5">
                              {openUrl && (
                                <a
                                  href={openUrl}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="inline-flex items-center gap-1 rounded-lg bg-blue-50 px-2.5 py-1.5 text-[11px] font-extrabold text-blue-700 hover:bg-blue-100"
                                >
                                  <ExternalLink className="h-3.5 w-3.5" /> Open
                                </a>
                              )}
                              {cls.status !== 'live' && (
                                <button
                                  type="button"
                                  onClick={() => void handleUpdateLiveStatus(cls.id, 'live')}
                                  className="cursor-pointer rounded-lg bg-rose-600 px-2.5 py-1.5 text-[11px] font-bold text-white hover:bg-rose-700"
                                >
                                  Go Live
                                </button>
                              )}
                              {cls.status === 'live' && (
                                <button
                                  type="button"
                                  onClick={() => void handleUpdateLiveStatus(cls.id, 'completed')}
                                  className="cursor-pointer rounded-lg bg-emerald-600 px-2.5 py-1.5 text-[11px] font-bold text-white hover:bg-emerald-700"
                                >
                                  End
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => void handleDeleteLiveClass(cls.id)}
                                className="cursor-pointer rounded-lg border border-rose-200 p-1.5 text-rose-600 hover:bg-rose-50"
                                aria-label="Delete live class"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 2: RECORDED VIDEOS (YouTube Unlisted vs Server Upload) */}
          {activeTab === 'recorded' && (
            <div className="grid gap-5 lg:grid-cols-5">
              <form
                onSubmit={handleSaveRecordedVideo}
                className="space-y-3 rounded-2xl border border-slate-200 bg-slate-50/70 p-4 lg:col-span-2"
              >
                <h4 className="text-sm font-black text-[#0b2545]">Add Recorded Lecture</h4>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setRecSourceType('youtube_unlisted')}
                    className={`cursor-pointer rounded-xl border p-2.5 text-left transition ${
                      recSourceType === 'youtube_unlisted'
                        ? 'border-rose-300 bg-rose-50 ring-2 ring-rose-400'
                        : 'border-slate-200 bg-white'
                    }`}
                  >
                    <div className="flex items-center gap-1.5 text-xs font-extrabold text-rose-700">
                      <Youtube className="h-4 w-4" /> YouTube Unlisted
                    </div>
                    <p className="mt-0.5 text-[10px] font-semibold text-slate-600">0 B server storage used</p>
                  </button>
                  <button
                    type="button"
                    onClick={() => setRecSourceType('server_upload')}
                    className={`cursor-pointer rounded-xl border p-2.5 text-left transition ${
                      recSourceType === 'server_upload'
                        ? 'border-indigo-300 bg-indigo-50 ring-2 ring-indigo-400'
                        : 'border-slate-200 bg-white'
                    }`}
                  >
                    <div className="flex items-center gap-1.5 text-xs font-extrabold text-indigo-700">
                      <Upload className="h-4 w-4" /> Server Upload
                    </div>
                    <p className="mt-0.5 text-[10px] font-semibold text-slate-600">Counts in 50 GB quota</p>
                  </button>
                </div>

                <input
                  value={recTitle}
                  onChange={(e) => setRecTitle(e.target.value)}
                  placeholder="Lecture Title (e.g. Electrostatics Part 1)"
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
                />
                <div className="grid grid-cols-2 gap-2">
                  <input
                    value={recSubject}
                    onChange={(e) => setRecSubject(e.target.value)}
                    placeholder="Subject"
                    className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
                  />
                  <input
                    value={recBatch}
                    onChange={(e) => setRecBatch(e.target.value)}
                    placeholder="Class / Batch"
                    className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
                  />
                </div>
                <input
                  value={recDuration}
                  onChange={(e) => setRecDuration(e.target.value)}
                  placeholder="Duration (e.g. 45 min)"
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
                />

                {recSourceType === 'youtube_unlisted' ? (
                  <input
                    value={recYoutubeUrl}
                    onChange={(e) => setRecYoutubeUrl(e.target.value)}
                    placeholder="Paste YouTube Unlisted URL (https://youtu.be/...)"
                    className="w-full rounded-xl border border-rose-300 bg-white px-3 py-2 text-xs"
                  />
                ) : (
                  <div className="space-y-2 rounded-xl border border-dashed border-indigo-300 bg-white p-3">
                    <label className="flex cursor-pointer items-center justify-center gap-2 rounded-lg bg-indigo-50 px-3 py-2 text-xs font-extrabold text-indigo-700 hover:bg-indigo-100">
                      <Upload className="h-4 w-4" />
                      {recFileName ? `Selected: ${recFileName}` : 'Choose Video File (MP4 / WebM)'}
                      <input type="file" accept="video/*" onChange={handleVideoFilePick} className="hidden" />
                    </label>
                    {recSizeBytes > 0 && (
                      <p className="text-center text-[11px] font-bold text-slate-600">
                        File Size: {formatStorageBytes(recSizeBytes)} · Remaining Quota:{' '}
                        {storage ? formatStorageBytes(storage.remainingBytes) : '50 GB'}
                      </p>
                    )}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={busy}
                  className="inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#2563eb] px-4 py-2.5 text-xs font-black text-white hover:bg-[#1d4ed8] disabled:opacity-60"
                >
                  <Plus className="h-4 w-4" />
                  {busy ? 'Saving…' : recSourceType === 'youtube_unlisted' ? 'Save YouTube Unlisted Video' : 'Upload & Save on Server'}
                </button>
              </form>

              <div className="space-y-3 lg:col-span-3">
                <h4 className="text-sm font-black text-[#0b2545]">
                  Recorded Video Library ({hub?.recordedVideos.length ?? 0})
                </h4>
                {!hub?.recordedVideos.length ? (
                  <div className="rounded-2xl border border-dashed border-slate-300 bg-slate-50/70 p-6 text-center text-xs text-slate-500">
                    No recorded lectures added yet. Link YouTube Unlisted videos (unlimited, 0 B) or upload directly to your 50 GB server space.
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {hub.recordedVideos.map((vid) => (
                      <div key={vid.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-3.5">
                        <div>
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span
                              className={`rounded-full px-2 py-0.5 text-[10px] font-extrabold ${
                                vid.sourceType === 'youtube_unlisted'
                                  ? 'bg-rose-50 text-rose-700'
                                  : 'bg-indigo-50 text-indigo-700'
                              }`}
                            >
                              {vid.sourceType === 'youtube_unlisted'
                                ? 'YouTube Unlisted · 0 B'
                                : `Server Saved · ${formatStorageBytes(vid.sizeBytes)}`}
                            </span>
                            <span className="text-[11px] font-semibold text-slate-500">{vid.durationLabel}</span>
                          </div>
                          <p className="mt-1 text-sm font-extrabold text-slate-900">{vid.title}</p>
                          <p className="text-[11px] text-slate-600">
                            {vid.subject} · {vid.batchName}
                          </p>
                        </div>
                        <div className="flex items-center gap-1.5">
                          {(vid.youtubeUrl || vid.fileDataUrl) && (
                            <a
                              href={vid.youtubeUrl || vid.fileDataUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1 rounded-lg bg-blue-50 px-2.5 py-1.5 text-[11px] font-extrabold text-blue-700 hover:bg-blue-100"
                            >
                              <Play className="h-3.5 w-3.5" /> Watch
                            </a>
                          )}
                          <button
                            type="button"
                            onClick={() => void handleDeleteRecordedVideo(vid.id)}
                            className="cursor-pointer rounded-lg border border-rose-200 p-1.5 text-rose-600 hover:bg-rose-50"
                            aria-label="Delete recorded video"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 3: PDF & STUDY MATERIAL (Counted in 50 GB) */}
          {activeTab === 'pdfs' && (
            <div className="grid gap-5 lg:grid-cols-5">
              <form
                onSubmit={handleUploadPdf}
                className="space-y-3 rounded-2xl border border-slate-200 bg-slate-50/70 p-4 lg:col-span-2"
              >
                <h4 className="text-sm font-black text-[#0b2545]">Upload PDF Study Material</h4>
                <p className="rounded-xl bg-amber-50 px-3 py-2 text-[11px] font-semibold text-amber-900">
                  PDFs (Notes, Assignments, Homework, Syllabus) share your 50 GB Free (1 Year) server quota along with uploaded videos.
                </p>
                <input
                  value={pdfTitle}
                  onChange={(e) => setPdfTitle(e.target.value)}
                  placeholder="PDF Title (e.g. Chapter 4 Formula Sheet)"
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
                />
                <div className="grid grid-cols-2 gap-2">
                  <input
                    value={pdfSubject}
                    onChange={(e) => setPdfSubject(e.target.value)}
                    placeholder="Subject"
                    className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
                  />
                  <input
                    value={pdfBatch}
                    onChange={(e) => setPdfBatch(e.target.value)}
                    placeholder="Class / Batch"
                    className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
                  />
                </div>
                <select
                  value={pdfCategory}
                  onChange={(e) => setPdfCategory(e.target.value as LmsHubPdfMaterial['category'])}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold"
                >
                  <option value="notes">Class Notes (PDF)</option>
                  <option value="assignment">Assignment (PDF)</option>
                  <option value="homework">Homework Sheet (PDF)</option>
                  <option value="syllabus">Syllabus (PDF)</option>
                  <option value="pyq">Previous Year Papers (PDF)</option>
                </select>
                <div className="rounded-xl border border-dashed border-blue-300 bg-white p-3">
                  <label className="flex cursor-pointer items-center justify-center gap-2 rounded-lg bg-blue-50 px-3 py-2 text-xs font-extrabold text-blue-700 hover:bg-blue-100">
                    <Upload className="h-4 w-4" />
                    {pdfFileName ? `Selected: ${pdfFileName}` : 'Select PDF File'}
                    <input type="file" accept=".pdf,application/pdf" onChange={handlePdfFilePick} className="hidden" />
                  </label>
                  {pdfSizeBytes > 0 && (
                    <p className="mt-1.5 text-center text-[11px] font-bold text-slate-600">
                      PDF Size: {formatStorageBytes(pdfSizeBytes)}
                    </p>
                  )}
                </div>
                <button
                  type="submit"
                  disabled={busy}
                  className="inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#2563eb] px-4 py-2.5 text-xs font-black text-white hover:bg-[#1d4ed8] disabled:opacity-60"
                >
                  <Upload className="h-4 w-4" />
                  {busy ? 'Uploading…' : 'Upload PDF to Server'}
                </button>
              </form>

              <div className="space-y-3 lg:col-span-3">
                <h4 className="text-sm font-black text-[#0b2545]">
                  Uploaded PDF Library ({hub?.pdfMaterials.length ?? 0}) · Used:{' '}
                  {formatStorageBytes(storage?.pdfBytes ?? 0)}
                </h4>
                {!hub?.pdfMaterials.length ? (
                  <div className="rounded-2xl border border-dashed border-slate-300 bg-slate-50/70 p-6 text-center text-xs text-slate-500">
                    No PDFs uploaded yet. Upload notes, assignments, or homework sheets on the left.
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {hub.pdfMaterials.map((pdf) => (
                      <div key={pdf.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-3.5">
                        <div>
                          <div className="flex items-center gap-1.5">
                            <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-extrabold uppercase text-amber-800">
                              {pdf.category}
                            </span>
                            <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-700">
                              {formatStorageBytes(pdf.sizeBytes)}
                            </span>
                          </div>
                          <p className="mt-1 text-sm font-extrabold text-slate-900">{pdf.title}</p>
                          <p className="text-[11px] text-slate-600">
                            {pdf.subject} · {pdf.batchName} · {pdf.fileName}
                          </p>
                        </div>
                        <div className="flex items-center gap-1.5">
                          {pdf.fileDataUrl && (
                            <a
                              href={pdf.fileDataUrl}
                              download={pdf.fileName}
                              className="inline-flex items-center gap-1 rounded-lg bg-blue-50 px-2.5 py-1.5 text-[11px] font-extrabold text-blue-700 hover:bg-blue-100"
                            >
                              <BookOpen className="h-3.5 w-3.5" /> Open PDF
                            </a>
                          )}
                          <button
                            type="button"
                            onClick={() => void handleDeletePdf(pdf.id)}
                            className="cursor-pointer rounded-lg border border-rose-200 p-1.5 text-rose-600 hover:bg-rose-50"
                            aria-label="Delete PDF"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 4: TEST PORTAL (TEST MAKER) */}
          {activeTab === 'tests' && (
            <div className="space-y-5">
              <form
                onSubmit={handleCreateTest}
                className="space-y-4 rounded-2xl border border-slate-200 bg-slate-50/70 p-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h4 className="text-sm font-black text-[#0b2545]">Test Portal — Create New Test (Test Maker)</h4>
                    <p className="text-[11px] text-slate-600">
                      Build MCQ tests with custom marks, negative marking, and instant publish toggle.
                    </p>
                  </div>
                  <span className="rounded-full bg-indigo-100 px-3 py-1 text-xs font-extrabold text-indigo-800">
                    {testQuestions.length} Qs · {totalQuestionMarks} Total Marks
                  </span>
                </div>

                <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-6">
                  <input
                    value={testTitle}
                    onChange={(e) => setTestTitle(e.target.value)}
                    placeholder="Test Title (e.g. Class X Science Weekly Test)"
                    className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs sm:col-span-2"
                  />
                  <input
                    value={testSubject}
                    onChange={(e) => setTestSubject(e.target.value)}
                    placeholder="Subject"
                    className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
                  />
                  <input
                    value={testBatch}
                    onChange={(e) => setTestBatch(e.target.value)}
                    placeholder="Class / Batch"
                    className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
                  />
                  <input
                    type="number"
                    min={5}
                    value={testDuration}
                    onChange={(e) => setTestDuration(Number(e.target.value))}
                    placeholder="Duration (min)"
                    className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
                  />
                  <select
                    value={testStatus}
                    onChange={(e) => setTestStatus(e.target.value as 'draft' | 'published')}
                    className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold"
                  >
                    <option value="published">Publish Now</option>
                    <option value="draft">Save as Draft</option>
                  </select>
                </div>

                <div className="grid gap-2.5 sm:grid-cols-2">
                  <label className="flex items-center justify-between rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs">
                    <span className="font-semibold text-slate-600">Passing Marks</span>
                    <input
                      type="number"
                      min={0}
                      value={testPassingMarks}
                      onChange={(e) => setTestPassingMarks(Number(e.target.value))}
                      className="w-20 rounded-lg border border-slate-200 px-2 py-1 text-right font-bold"
                    />
                  </label>
                  <label className="flex items-center justify-between rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs">
                    <span className="font-semibold text-slate-600">Negative Marking (per wrong ans)</span>
                    <input
                      type="number"
                      step="0.25"
                      min={0}
                      value={testNegative}
                      onChange={(e) => setTestNegative(Number(e.target.value))}
                      className="w-20 rounded-lg border border-slate-200 px-2 py-1 text-right font-bold"
                    />
                  </label>
                </div>

                {/* MCQ Question Builder */}
                <div className="space-y-3">
                  {testQuestions.map((q, idx) => (
                    <div key={q.id} className="rounded-xl border border-slate-200 bg-white p-3.5 space-y-2.5">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-black text-indigo-700">Question #{idx + 1}</span>
                        <div className="flex items-center gap-2">
                          <label className="text-[11px] font-bold text-slate-600">
                            Marks:
                            <input
                              type="number"
                              min={0.5}
                              step="0.5"
                              value={q.marks}
                              onChange={(e) =>
                                setTestQuestions((prev) =>
                                  prev.map((item, i) => (i === idx ? { ...item, marks: Number(e.target.value) } : item))
                                )
                              }
                              className="ml-1 w-14 rounded-lg border border-slate-300 px-1.5 py-0.5 text-center text-xs font-bold"
                            />
                          </label>
                          {testQuestions.length > 1 && (
                            <button
                              type="button"
                              onClick={() => setTestQuestions((prev) => prev.filter((_, i) => i !== idx))}
                              className="cursor-pointer rounded-lg p-1 text-rose-600 hover:bg-rose-50"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                      <input
                        value={q.prompt}
                        onChange={(e) =>
                          setTestQuestions((prev) =>
                            prev.map((item, i) => (i === idx ? { ...item, prompt: e.target.value } : item))
                          )
                        }
                        placeholder="Type your question here..."
                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs font-medium"
                      />
                      <div className="grid gap-2 sm:grid-cols-2">
                        {(['A', 'B', 'C', 'D'] as const).map((opt) => {
                          const field = `option${opt}` as 'optionA' | 'optionB' | 'optionC' | 'optionD';
                          return (
                            <div key={opt} className="flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() =>
                                  setTestQuestions((prev) =>
                                    prev.map((item, i) => (i === idx ? { ...item, correctOption: opt } : item))
                                  )
                                }
                                title="Mark as correct answer"
                                className={`grid h-7 w-7 shrink-0 cursor-pointer place-items-center rounded-lg text-xs font-black ${
                                  q.correctOption === opt
                                    ? 'bg-emerald-600 text-white'
                                    : 'border border-slate-300 bg-slate-50 text-slate-600'
                                }`}
                              >
                                {opt}
                              </button>
                              <input
                                value={q[field]}
                                onChange={(e) =>
                                  setTestQuestions((prev) =>
                                    prev.map((item, i) => (i === idx ? { ...item, [field]: e.target.value } : item))
                                  )
                                }
                                placeholder={`Option ${opt}`}
                                className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                              />
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => setTestQuestions((prev) => [...prev, emptyQuestion()])}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-indigo-200 bg-white px-3.5 py-2 text-xs font-extrabold text-indigo-700 hover:bg-indigo-50"
                  >
                    <Plus className="h-4 w-4" /> Add Another Question
                  </button>
                  <button
                    type="submit"
                    disabled={busy}
                    className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-[#2563eb] px-5 py-2.5 text-xs font-black text-white shadow-xs hover:bg-[#1d4ed8] disabled:opacity-60"
                  >
                    <ClipboardList className="h-4 w-4" />
                    {busy ? 'Saving Test…' : 'Save Test to Test Portal'}
                  </button>
                </div>
              </form>

              {/* Saved Tests List */}
              <div className="space-y-2.5">
                <h4 className="text-sm font-black text-[#0b2545]">
                  Created Tests ({hub?.tests.length ?? 0})
                </h4>
                {!hub?.tests.length ? (
                  <div className="rounded-2xl border border-dashed border-slate-300 bg-slate-50/70 p-6 text-center text-xs text-slate-500">
                    No tests created yet. Use the Test Maker above to publish your first online test.
                  </div>
                ) : (
                  <div className="grid gap-3 md:grid-cols-2">
                    {hub.tests.map((test) => (
                      <div key={test.id} className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span
                                className={`rounded-full px-2 py-0.5 text-[10px] font-extrabold uppercase ${
                                  test.status === 'published'
                                    ? 'bg-emerald-100 text-emerald-800'
                                    : 'bg-amber-100 text-amber-800'
                                }`}
                              >
                                {test.status}
                              </span>
                              <span className="text-[11px] font-semibold text-slate-500">
                                {test.durationMinutes} min · {test.questions.length} Qs · {test.totalMarks} Marks
                              </span>
                            </div>
                            <p className="mt-1 text-sm font-extrabold text-slate-900">{test.title}</p>
                            <p className="text-[11px] text-slate-600">
                              {test.subject} · {test.classBatch}
                              {test.negativeMarking > 0 ? ` · -${test.negativeMarking} Negative` : ''}
                            </p>
                          </div>
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => void handleToggleTestStatus(test)}
                              className="cursor-pointer rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-bold text-slate-700 hover:bg-slate-100"
                            >
                              {test.status === 'published' ? 'Unpublish' : 'Publish'}
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleDeleteTest(test.id)}
                              className="cursor-pointer rounded-lg border border-rose-200 p-1.5 text-rose-600 hover:bg-rose-50"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 5: 50 GB STORAGE & EXTRA MEMORY PURCHASE */}
          {activeTab === 'storage' && storage && (
            <div className="space-y-5">
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4">
                  <p className="text-[11px] font-bold uppercase text-slate-500">Free Plan (1 Year)</p>
                  <p className="mt-1 text-xl font-black text-[#0b2545]">50 GB Free</p>
                  <p className="mt-0.5 text-[11px] text-emerald-700 font-semibold">
                    Valid till {new Date(storage.freeExpiresAt).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })}
                  </p>
                </div>
                <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4">
                  <p className="text-[11px] font-bold uppercase text-slate-500">Purchased Add-on</p>
                  <p className="mt-1 text-xl font-black text-indigo-700">{formatStorageBytes(storage.purchasedBytes)}</p>
                  <p className="mt-0.5 text-[11px] text-slate-600">Total Quota: {formatStorageBytes(storage.totalQuotaBytes)}</p>
                </div>
                <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4">
                  <p className="text-[11px] font-bold uppercase text-slate-500">Used (Videos + PDFs)</p>
                  <p className="mt-1 text-xl font-black text-slate-900">{formatStorageBytes(storage.usedBytes)}</p>
                  <p className="mt-0.5 text-[11px] text-slate-600">
                    Videos {formatStorageBytes(storage.videoBytes)} · PDFs {formatStorageBytes(storage.pdfBytes)}
                  </p>
                </div>
                <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4">
                  <p className="text-[11px] font-bold uppercase text-slate-500">Remaining Free Space</p>
                  <p className="mt-1 text-xl font-black text-emerald-700">{formatStorageBytes(storage.remainingBytes)}</p>
                  <p className="mt-0.5 text-[11px] text-slate-600">{storage.usagePercent}% used</p>
                </div>
              </div>

              <div className="rounded-2xl border border-indigo-100 bg-indigo-50/40 p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h4 className="text-sm font-black text-[#0b2545]">
                      Purchase Extra Server Memory (After 50 GB Free Quota)
                    </h4>
                    <p className="text-xs text-slate-600">
                      Expand storage anytime for uploaded videos and PDF study materials. YouTube Unlisted videos always use 0 B.
                    </p>
                  </div>
                  <input
                    value={paymentRef}
                    onChange={(e) => setPaymentRef(e.target.value)}
                    placeholder="Optional UPI / Payment Ref"
                    className="rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs"
                  />
                </div>

                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
                  {(hub?.storagePlans ?? []).map((plan) => (
                    <div
                      key={plan.id}
                      className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs"
                    >
                      <div>
                        <span className="inline-block rounded-full bg-indigo-50 px-2.5 py-0.5 text-[10px] font-extrabold text-indigo-700">
                          {plan.badge}
                        </span>
                        <p className="mt-2 text-lg font-black text-[#0b2545]">+{plan.addedGb} GB</p>
                        <p className="text-xs font-bold text-slate-600">Valid 1 Year</p>
                        <p className="mt-2 text-xl font-black text-emerald-700">
                          ₹{plan.priceInr.toLocaleString('en-IN')}
                        </p>
                      </div>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handlePurchaseStorage(plan)}
                        className="mt-3 inline-flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-[#2563eb] px-3 py-2 text-xs font-extrabold text-white hover:bg-[#1d4ed8] disabled:opacity-60"
                      >
                        <ShoppingCart className="h-3.5 w-3.5" />
                        Buy +{plan.addedGb} GB
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              {hub && hub.storageOrders.length > 0 && (
                <div className="rounded-2xl border border-slate-200 bg-white p-4">
                  <h4 className="text-sm font-black text-[#0b2545]">Storage Purchase History</h4>
                  <div className="mt-2.5 overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead>
                        <tr className="border-b border-slate-100 text-[11px] uppercase text-slate-500">
                          <th className="py-2 pr-3">Plan</th>
                          <th className="py-2 pr-3">Added</th>
                          <th className="py-2 pr-3">Amount</th>
                          <th className="py-2 pr-3">Payment Ref</th>
                          <th className="py-2">Valid Till</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {hub.storageOrders.map((ord) => (
                          <tr key={ord.id}>
                            <td className="py-2 pr-3 font-bold text-slate-900">{ord.label}</td>
                            <td className="py-2 pr-3 font-bold text-indigo-700">+{ord.addedGb} GB</td>
                            <td className="py-2 pr-3 font-bold text-emerald-700">₹{ord.priceInr.toLocaleString('en-IN')}</td>
                            <td className="py-2 pr-3 font-mono text-slate-600">{ord.paymentRef}</td>
                            <td className="py-2 text-slate-600">
                              {new Date(ord.expiresAt).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
};
