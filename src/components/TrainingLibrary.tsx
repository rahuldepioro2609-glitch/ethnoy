import React, { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, BookOpen, CheckCircle2, Clock3, GraduationCap, PlayCircle, RefreshCw, ShieldCheck, Upload, Video } from 'lucide-react';
import { ApiError, apiRequest } from '../api';
import { LiveMetricStrip } from './admin/LiveMetricStrip';

type TrainingRole = 'candidate' | 'center' | 'official';
interface TrainingVideo {
  id: string;
  title: string;
  description: string;
  examCode: string;
  originalFilename: string;
  contentType: string;
  fileSizeBytes: number;
  status: 'draft' | 'pending_review' | 'published' | 'rejected';
  uploaderRole: string;
  createdAt: string;
  streamUrl: string;
}

const MAX_BYTES = 200 * 1024 * 1024;
const ACCEPTED_TYPES = ['video/mp4', 'video/webm', 'video/quicktime'];

function errorMessage(error: unknown) {
  return error instanceof ApiError || error instanceof Error ? error.message : 'Something went wrong. Please try again.';
}

function statusStyle(status: TrainingVideo['status']) {
  if (status === 'published') return 'bg-emerald-100 text-emerald-800';
  if (status === 'pending_review') return 'bg-amber-100 text-amber-800';
  if (status === 'rejected') return 'bg-rose-100 text-rose-800';
  return 'bg-slate-100 text-slate-700';
}

export const TrainingLibrary: React.FC<{ role: TrainingRole; canReview?: boolean }> = ({ role, canReview = false }) => {
  const [videos, setVideos] = useState<TrainingVideo[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [examCode, setExamCode] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const canUpload = role === 'official' || role === 'center';

  const loadVideos = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const { videos: result } = await apiRequest<{ videos: TrainingVideo[] }>('/api/training/videos');
      setVideos(result);
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void loadVideos(); }, [loadVideos]);

  const uploadVideo = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!file || busy) return;
    if (!ACCEPTED_TYPES.includes(file.type)) {
      setError('Choose an MP4, WebM or MOV video file.');
      return;
    }
    if (file.size > MAX_BYTES) {
      setError('Video files must be 200 MB or smaller.');
      return;
    }
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const { video } = await apiRequest<{ video: TrainingVideo }>('/api/training/videos', {
        method: 'POST',
        body: JSON.stringify({ title, description, examCode, originalFilename: file.name, contentType: file.type }),
      });
      const uploaded = await fetch(`/api/training/videos/${encodeURIComponent(video.id)}/file`, {
        method: 'PUT',
        credentials: 'same-origin',
        headers: { 'Content-Type': file.type },
        body: file,
      });
      if (!uploaded.ok) {
        let message = 'The video could not be uploaded.';
        try { const body = await uploaded.json() as { error?: string }; if (body.error) message = body.error; } catch { /* Keep fallback. */ }
        throw new Error(message);
      }
      setTitle(''); setDescription(''); setExamCode(''); setFile(null);
      setNotice(role === 'center' ? 'Video uploaded and sent to ELTNOY for review.' : 'Training video uploaded and published.');
      await loadVideos();
    } catch (caught) {
      setError(errorMessage(caught));
      await loadVideos();
    } finally {
      setBusy(false);
    }
  };

  const reviewVideo = async (videoId: string, status: 'published' | 'rejected') => {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await apiRequest(`/api/admin/training/videos/${encodeURIComponent(videoId)}`, {
        method: 'PATCH', body: JSON.stringify({ status }),
      });
      setNotice(status === 'published' ? 'Organisation training video published.' : 'Organisation training video rejected.');
      await loadVideos();
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setBusy(false);
    }
  };

  const heading = role === 'candidate' ? 'Training Library' : role === 'center' ? 'Upload training videos' : 'Manage training videos';
  const descriptionText = role === 'candidate'
    ? 'Watch exam preparation videos published by ELTNOY and approved institutes.'
    : role === 'center'
      ? 'Upload helpful lessons for students. Videos become visible after Super Admin review.'
      : 'Upload official lessons and review videos submitted by organisations before students can view them.';

  return (
    <section className="space-y-5">
      <div className="overflow-hidden rounded-2xl bg-gradient-to-br from-violet-950 via-purple-900 to-[#2A1B6B] p-6 text-white shadow-sm sm:p-8">
        <div className="flex flex-wrap items-start justify-between gap-4"><div className="max-w-2xl"><span className="inline-flex items-center gap-2 rounded-full border border-white/25 bg-white/10 px-3 py-1 text-xs font-bold uppercase tracking-wide"><GraduationCap className="h-4 w-4" /> Online learning</span><h2 className="mt-4 text-2xl font-extrabold sm:text-3xl">{heading}</h2><p className="mt-2 text-sm leading-6 text-purple-100">{descriptionText}</p></div><button type="button" onClick={() => void loadVideos()} disabled={loading} className="inline-flex items-center gap-2 rounded-lg border border-white/30 bg-white/10 px-4 py-2.5 text-sm font-bold text-white hover:bg-white/20 disabled:opacity-60"><RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />Refresh</button></div>
      </div>

      {error && <p role="alert" className="flex items-center gap-2 rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800"><AlertTriangle className="h-4 w-4 shrink-0" />{error}</p>}
      {notice && <p role="status" className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-900"><CheckCircle2 className="h-4 w-4 shrink-0" />{notice}</p>}

      {role === 'official' && !loading && !error && <LiveMetricStrip items={[
        { label: 'Videos', value: videos.length },
        { label: 'Published', value: videos.filter((video) => video.status === 'published').length },
        { label: 'Pending review', value: videos.filter((video) => video.status === 'pending_review').length },
        { label: 'Rejected', value: videos.filter((video) => video.status === 'rejected').length },
      ]} />}
      {canUpload && <form onSubmit={(event) => void uploadVideo(event)} className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex items-start gap-3"><span className="rounded-lg bg-violet-50 p-2 text-violet-700"><Upload className="h-5 w-5" /></span><div><h3 className="font-extrabold text-[#2A1B6B]">Add a training video</h3><p className="mt-1 text-sm text-slate-500">MP4, WebM or MOV · up to 200 MB</p></div></div>
        <div className="mt-4 grid gap-4 md:grid-cols-2"><label className="text-sm font-semibold text-slate-700">Video title<input required minLength={3} maxLength={140} value={title} onChange={(event) => setTitle(event.target.value)} className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm" placeholder="e.g. Quantitative aptitude: number systems" /></label><label className="text-sm font-semibold text-slate-700">Exam code (optional)<input maxLength={50} value={examCode} onChange={(event) => setExamCode(event.target.value.toUpperCase())} className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm" placeholder="e.g. ENT-2026" /></label>
          <label className="text-sm font-semibold text-slate-700 md:col-span-2">Description<textarea maxLength={1200} rows={3} value={description} onChange={(event) => setDescription(event.target.value)} className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm" placeholder="What will students learn in this video?" /></label>
          <label className="flex cursor-pointer items-center gap-3 rounded-lg border border-dashed border-slate-300 bg-slate-50 p-4 text-sm font-semibold text-slate-700 hover:bg-violet-50 md:col-span-2"><Video className="h-5 w-5 shrink-0 text-violet-700" /><span className="min-w-0 flex-1 truncate">{file ? `${file.name} · ${(file.size / (1024 * 1024)).toFixed(1)} MB` : 'Choose video file'}</span><input required type="file" accept="video/mp4,video/webm,video/quicktime,.mp4,.webm,.mov" className="sr-only" onChange={(event) => setFile(event.target.files?.[0] ?? null)} /></label>
        </div><button type="submit" disabled={busy || !file} className="mt-4 inline-flex items-center gap-2 rounded-lg bg-violet-800 px-4 py-2.5 text-sm font-bold text-white hover:bg-violet-900 disabled:cursor-not-allowed disabled:opacity-50">{busy ? 'Uploading…' : role === 'center' ? 'Upload for review' : 'Upload and publish'}</button>
      </form>}

      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm"><div className="flex items-center justify-between gap-3"><div><h3 className="font-extrabold text-[#2A1B6B]">{role === 'candidate' ? 'Available lessons' : role === 'center' ? 'Your uploaded videos' : 'Video library and review queue'}</h3><p className="mt-1 text-xs text-slate-500">{videos.length} {videos.length === 1 ? 'video' : 'videos'}</p></div><BookOpen className="h-5 w-5 text-slate-400" /></div>
        {loading ? <p role="status" className="mt-4 rounded-lg bg-slate-50 p-5 text-sm text-slate-600">Loading training videos…</p>
          : videos.length ? <div className="mt-4 grid gap-4 lg:grid-cols-2">{videos.map((video) => <article key={video.id} className="overflow-hidden rounded-xl border border-slate-200 bg-white"><video controls preload="metadata" src={video.streamUrl} className="aspect-video w-full bg-slate-950" aria-label={video.title} /><div className="p-4"><div className="flex flex-wrap items-start justify-between gap-3"><div className="min-w-0"><h4 className="font-bold text-slate-900">{video.title}</h4><p className="mt-1 text-xs text-slate-500">{video.examCode || 'All examinations'} · {video.uploaderRole === 'official' ? 'ELTNOY' : 'Organisation'}</p></div><span className={`rounded-full px-2.5 py-1 text-[11px] font-bold ${statusStyle(video.status)}`}>{video.status.replaceAll('_', ' ')}</span></div>{video.description && <p className="mt-3 whitespace-pre-wrap text-sm leading-5 text-slate-600">{video.description}</p>}{video.status === 'pending_review' && <p className="mt-3 flex items-center gap-1.5 text-xs text-amber-800"><Clock3 className="h-4 w-4" />Awaiting Super Admin review before students can view it.</p>}{role === 'official' && canReview && video.status === 'pending_review' && <div className="mt-4 flex gap-2"><button type="button" disabled={busy} onClick={() => void reviewVideo(video.id, 'published')} className="rounded-lg bg-emerald-700 px-3 py-2 text-xs font-bold text-white disabled:opacity-50">Publish for students</button><button type="button" disabled={busy} onClick={() => void reviewVideo(video.id, 'rejected')} className="rounded-lg border border-rose-300 px-3 py-2 text-xs font-bold text-rose-700 disabled:opacity-50">Reject</button></div>}</div></article>)}</div>
            : <div className="mt-4 rounded-xl border border-dashed border-slate-300 bg-slate-50 p-8 text-center"><PlayCircle className="mx-auto h-9 w-9 text-slate-400" /><h4 className="mt-3 font-bold text-slate-800">{role === 'candidate' ? 'No training videos yet' : role === 'center' ? 'No videos uploaded yet' : 'No videos or reviews yet'}</h4><p className="mx-auto mt-1 max-w-lg text-sm leading-6 text-slate-500">{role === 'candidate' ? 'New lessons will appear here after they are uploaded and published by ELTNOY.' : role === 'center' ? 'Upload a lesson for students. ELTNOY reviews institute videos before publishing.' : 'Official videos publish after upload. Organisation videos appear here for review.'}</p></div>}
      </div>
      {role === 'official' && <p className="text-xs leading-5 text-slate-500"><ShieldCheck className="mr-1 inline h-3.5 w-3.5" />Organisation uploads remain private until a Super Admin publishes them.{!canReview && ' Video review actions are restricted to Super Admins.'}</p>}
    </section>
  );
};
