import React, { useEffect, useRef, useState } from 'react';
import {
  Camera,
  CameraOff,
  Check,
  CheckCircle2,
  Copy,
  Loader2,
  Mic,
  MicOff,
  Monitor,
  Radio,
  RefreshCw,
  Video,
  Wifi,
  X,
} from 'lucide-react';
import { acquireCameraStream, formatMediaError } from './cameraHelper';
import type { LiveStudioSessionItem } from './types';

interface PreLiveSetupModalProps {
  open: boolean;
  session: LiveStudioSessionItem | null;
  testOnly?: boolean;
  onClose: () => void;
  onConfirmStartStudio: (options: {
    session: LiveStudioSessionItem | null;
    videoDeviceId: string;
    audioDeviceId: string;
    recordingEnabled: boolean;
  }) => void;
}

export const PreLiveSetupModal: React.FC<PreLiveSetupModalProps> = ({
  open,
  session,
  testOnly = false,
  onClose,
  onConfirmStartStudio,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const rafRef = useRef<number | null>(null);

  const [videoDevices, setVideoDevices] = useState<MediaDeviceInfo[]>([]);
  const [audioDevices, setAudioDevices] = useState<MediaDeviceInfo[]>([]);
  const [selectedVideoId, setSelectedVideoId] = useState('');
  const [selectedAudioId, setSelectedAudioId] = useState('');
  const [camEnabled, setCamEnabled] = useState(true);
  const [micEnabled, setMicEnabled] = useState(true);
  const [micLevel, setMicLevel] = useState(0);
  const [mediaError, setMediaError] = useState('');
  const [loadingDevices, setLoadingDevices] = useState(false);

  const [latencyMs, setLatencyMs] = useState<number | null>(null);
  const [checkingNet, setCheckingNet] = useState(false);
  const [screenShareSupported, setScreenShareSupported] = useState(false);
  const [screenTestStatus, setScreenTestStatus] = useState<'idle' | 'ok' | 'denied'>('idle');
  const [recordingEnabled, setRecordingEnabled] = useState(session?.recordingEnabled ?? true);
  const [copiedLink, setCopiedLink] = useState(false);

  const stopTracks = () => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (audioCtxRef.current) {
      audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setMicLevel(0);
  };

  const checkNetwork = async () => {
    setCheckingNet(true);
    try {
      const t0 = performance.now();
      await fetch('/api/public/mcq-studio/plans', { cache: 'no-store' });
      const rtt = Math.round(performance.now() - t0);
      setLatencyMs(rtt);
    } catch {
      setLatencyMs(null);
    } finally {
      setCheckingNet(false);
    }
  };

  const startMediaPreview = async (vId?: string, aId?: string) => {
    stopTracks();
    setLoadingDevices(true);
    setMediaError('');
    try {
      const acquired = await acquireCameraStream({
        width: 854,
        height: 480,
        deviceId: vId || undefined,
        audioDeviceId: aId || undefined,
        audio: true,
        audioConstraints: { echoCancellation: true, noiseSuppression: true },
        allowVideoOnlyFallback: true,
        allowAudioOnlyFallback: true,
      });
      const stream = acquired.stream;
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
      }
      if (!acquired.hasVideo) {
        setCamEnabled(false);
        if (acquired.warning) setMediaError(acquired.warning);
      }
      if (!acquired.hasAudio) {
        setMicEnabled(false);
      }

      const devices = await navigator.mediaDevices.enumerateDevices();
      const vids = devices.filter((d) => d.kind === 'videoinput');
      const auds = devices.filter((d) => d.kind === 'audioinput');
      setVideoDevices(vids);
      setAudioDevices(auds);
      if (!vId && vids[0]) setSelectedVideoId(vids[0].deviceId);
      if (!aId && auds[0]) setSelectedAudioId(auds[0].deviceId);

      // Web Audio mic RMS level meter
      const AudioContextCtor = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioContextCtor && stream.getAudioTracks().length > 0) {
        const ctx = new AudioContextCtor();
        audioCtxRef.current = ctx;
        const src = ctx.createMediaStreamSource(stream);
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 256;
        src.connect(analyser);
        const dataArray = new Uint8Array(analyser.frequencyBinCount);
        const tick = () => {
          analyser.getByteTimeDomainData(dataArray);
          let sum = 0;
          for (let i = 0; i < dataArray.length; i += 1) {
            const v = (dataArray[i] - 128) / 128;
            sum += v * v;
          }
          const rms = Math.sqrt(sum / dataArray.length);
          setMicLevel(Math.min(100, Math.round(rms * 380)));
          rafRef.current = requestAnimationFrame(tick);
        };
        tick();
      }
    } catch (err) {
      setMediaError(formatMediaError(err));
    } finally {
      setLoadingDevices(false);
    }
  };

  useEffect(() => {
    if (!open) {
      stopTracks();
      return;
    }
    setRecordingEnabled(session?.recordingEnabled ?? true);
    setScreenShareSupported(typeof navigator !== 'undefined' && Boolean(navigator.mediaDevices?.getDisplayMedia));
    setScreenTestStatus('idle');
    setCamEnabled(true);
    setMicEnabled(true);
    void checkNetwork();
    void startMediaPreview();
    return () => {
      stopTracks();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, session?.id]);

  useEffect(() => {
    if (!streamRef.current) return;
    streamRef.current.getVideoTracks().forEach((t) => {
      t.enabled = camEnabled;
    });
  }, [camEnabled]);

  useEffect(() => {
    if (!streamRef.current) return;
    streamRef.current.getAudioTracks().forEach((t) => {
      t.enabled = micEnabled;
    });
  }, [micEnabled]);

  if (!open) return null;

  const studentJoinUrl = session
    ? `${window.location.origin}/mcq-studio?tab=live-lms&sessionId=${encodeURIComponent(session.id)}${
        session.inviteCode ? `&invite=${encodeURIComponent(session.inviteCode)}` : ''
      }`
    : `${window.location.origin}/mcq-studio`;

  const copyJoinLink = async () => {
    try {
      await navigator.clipboard.writeText(studentJoinUrl);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2000);
    } catch {
      // ignore clipboard errors
    }
  };

  const testScreenShare = async () => {
    if (!navigator.mediaDevices?.getDisplayMedia) return;
    try {
      const s = await navigator.mediaDevices.getDisplayMedia({ video: true });
      s.getTracks().forEach((t) => t.stop());
      setScreenTestStatus('ok');
    } catch {
      setScreenTestStatus('denied');
    }
  };

  const netLabel =
    latencyMs === null
      ? 'Checking...'
      : latencyMs < 120
        ? `Excellent (${latencyMs} ms)`
        : latencyMs < 280
          ? `Good (${latencyMs} ms)`
          : `Fair (${latencyMs} ms)`;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-3 sm:p-6 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="prelive-title"
    >
      <div className="flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-[#E2E8F0] bg-white shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#E2E8F0] px-5 py-4 sm:px-6">
          <div>
            <h2 id="prelive-title" className="text-lg font-bold text-[#111B3C]">
              {testOnly ? 'Camera, Mic & Connection Check' : 'Pre-Live Green Room'}
            </h2>
            <p className="mt-0.5 text-xs text-[#64748B]">
              {session
                ? `${session.title} • ${session.subject}${session.batchName ? ` • ${session.batchName}` : ''}`
                : 'Verify your audio, camera, and connection before going live'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              stopTracks();
              onClose();
            }}
            aria-label="Close Green Room"
            className="flex h-10 w-10 items-center justify-center rounded-xl text-[#64748B] hover:bg-[#F6F8FC] hover:text-[#111B3C]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Content */}
        <div className="grid flex-1 grid-cols-1 gap-5 overflow-y-auto p-5 sm:p-6 md:grid-cols-12">
          {/* Left: Live Video Preview */}
          <div className="space-y-3 md:col-span-7">
            <div className="relative aspect-video overflow-hidden rounded-2xl border border-[#E2E8F0] bg-[#111B3C]">
              <video
                ref={videoRef}
                autoPlay
                muted
                playsInline
                className={`h-full w-full object-cover transition-opacity ${camEnabled && !mediaError ? 'opacity-100' : 'opacity-0'}`}
              />
              {loadingDevices && (
                <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-[#111B3C]/80 text-white">
                  <Loader2 className="h-6 w-6 animate-spin text-[#8B5CF6]" />
                  <span className="text-xs">Connecting camera & mic...</span>
                </div>
              )}
              {!loadingDevices && (!camEnabled || mediaError) && (
                <div className="absolute inset-0 flex flex-col items-center justify-center px-6 text-center text-white">
                  <CameraOff className="mb-2 h-8 w-8 text-slate-400" />
                  <p className="text-sm font-semibold">{mediaError ? 'Camera unavailable' : 'Camera is turned off'}</p>
                  {mediaError && <p className="mt-1 text-xs text-slate-300">{mediaError}</p>}
                </div>
              )}

              {/* Overlay controls */}
              <div className="absolute bottom-3 left-1/2 flex -translate-x-1/2 items-center gap-2.5 rounded-full bg-slate-900/75 px-3 py-1.5 backdrop-blur-sm">
                <button
                  type="button"
                  onClick={() => setMicEnabled((v) => !v)}
                  className={`flex h-9 w-9 items-center justify-center rounded-full transition-colors ${
                    micEnabled ? 'bg-white/15 text-white hover:bg-white/25' : 'bg-rose-600 text-white'
                  }`}
                  title={micEnabled ? 'Mute mic' : 'Unmute mic'}
                >
                  {micEnabled ? <Mic className="h-4 w-4" /> : <MicOff className="h-4 w-4" />}
                </button>
                <button
                  type="button"
                  onClick={() => setCamEnabled((v) => !v)}
                  className={`flex h-9 w-9 items-center justify-center rounded-full transition-colors ${
                    camEnabled ? 'bg-white/15 text-white hover:bg-white/25' : 'bg-rose-600 text-white'
                  }`}
                  title={camEnabled ? 'Turn off camera' : 'Turn on camera'}
                >
                  {camEnabled ? <Camera className="h-4 w-4" /> : <CameraOff className="h-4 w-4" />}
                </button>
              </div>
            </div>

            {/* Mic Level Meter */}
            <div className="rounded-xl border border-[#E2E8F0] bg-[#F6F8FC] p-3">
              <div className="mb-1.5 flex items-center justify-between text-xs">
                <span className="font-semibold text-[#111B3C]">Microphone Input Level</span>
                <span className="text-[#64748B]">{micEnabled ? (micLevel > 5 ? 'Audio detected' : 'Speak to test') : 'Muted'}</span>
              </div>
              <div className="h-2.5 w-full overflow-hidden rounded-full bg-[#E2E8F0]">
                <div
                  className="h-full rounded-full bg-[#10B981] transition-all duration-75"
                  style={{ width: `${micEnabled ? micLevel : 0}%` }}
                />
              </div>
            </div>
          </div>

          {/* Right: Device & Readiness Checks */}
          <div className="space-y-3.5 md:col-span-5">
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#64748B]">Camera</label>
              <select
                value={selectedVideoId}
                onChange={(e) => {
                  setSelectedVideoId(e.target.value);
                  void startMediaPreview(e.target.value, selectedAudioId);
                }}
                className="h-10 w-full rounded-xl border border-[#E2E8F0] bg-white px-3 text-xs text-[#111B3C] outline-none focus:border-[#6D28D9]"
              >
                {videoDevices.length === 0 ? (
                  <option value="">Default Camera</option>
                ) : (
                  videoDevices.map((d, i) => (
                    <option key={d.deviceId || i} value={d.deviceId}>
                      {d.label || `Camera ${i + 1}`}
                    </option>
                  ))
                )}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-[#64748B]">Microphone</label>
              <select
                value={selectedAudioId}
                onChange={(e) => {
                  setSelectedAudioId(e.target.value);
                  void startMediaPreview(selectedVideoId, e.target.value);
                }}
                className="h-10 w-full rounded-xl border border-[#E2E8F0] bg-white px-3 text-xs text-[#111B3C] outline-none focus:border-[#6D28D9]"
              >
                {audioDevices.length === 0 ? (
                  <option value="">Default Microphone</option>
                ) : (
                  audioDevices.map((d, i) => (
                    <option key={d.deviceId || i} value={d.deviceId}>
                      {d.label || `Microphone ${i + 1}`}
                    </option>
                  ))
                )}
              </select>
            </div>

            {/* Connection & Screen Share Check */}
            <div className="space-y-2 rounded-xl border border-[#E2E8F0] bg-[#F6F8FC] p-3 text-xs">
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-1.5 font-medium text-[#111B3C]">
                  <Wifi className="h-4 w-4 text-[#10B981]" />
                  Connection
                </span>
                <div className="flex items-center gap-1.5">
                  <span className="font-semibold text-[#10B981]">{checkingNet ? 'Testing...' : netLabel}</span>
                  <button
                    type="button"
                    onClick={() => void checkNetwork()}
                    className="rounded p-1 text-[#64748B] hover:bg-white hover:text-[#111B3C]"
                    title="Retest connection"
                  >
                    <RefreshCw className={`h-3.5 w-3.5 ${checkingNet ? 'animate-spin' : ''}`} />
                  </button>
                </div>
              </div>

              <div className="flex items-center justify-between border-t border-[#E2E8F0] pt-2">
                <span className="flex items-center gap-1.5 font-medium text-[#111B3C]">
                  <Monitor className="h-4 w-4 text-[#6D28D9]" />
                  Screen Share
                </span>
                {screenShareSupported ? (
                  <button
                    type="button"
                    onClick={() => void testScreenShare()}
                    className="rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#111B3C] hover:border-[#6D28D9]"
                  >
                    {screenTestStatus === 'ok'
                      ? 'Verified'
                      : screenTestStatus === 'denied'
                        ? 'Permission denied'
                        : 'Test share'}
                  </button>
                ) : (
                  <span className="text-[#64748B]">Desktop only</span>
                )}
              </div>

              <label className="flex cursor-pointer items-center justify-between border-t border-[#E2E8F0] pt-2">
                <span className="flex items-center gap-1.5 font-medium text-[#111B3C]">
                  <Video className="h-4 w-4 text-[#6D28D9]" />
                  Record Class
                </span>
                <input
                  type="checkbox"
                  checked={recordingEnabled}
                  onChange={(e) => setRecordingEnabled(e.target.checked)}
                  className="h-4 w-4 rounded accent-[#6D28D9]"
                />
              </label>
            </div>

            {session && (
              <div className="rounded-xl border border-[#E2E8F0] bg-white p-3">
                <div className="mb-1.5 flex items-center justify-between text-xs">
                  <span className="font-semibold text-[#111B3C]">Student Join Link</span>
                  {session.inviteCode && (
                    <span className="rounded bg-[#6D28D9]/10 px-2 py-0.5 font-mono text-[11px] font-semibold text-[#6D28D9]">
                      Code: {session.inviteCode}
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    readOnly
                    value={studentJoinUrl}
                    className="h-9 flex-1 truncate rounded-lg border border-[#E2E8F0] bg-[#F6F8FC] px-2.5 text-[11px] text-[#64748B]"
                  />
                  <button
                    type="button"
                    onClick={() => void copyJoinLink()}
                    className="inline-flex h-9 items-center gap-1 rounded-lg border border-[#E2E8F0] px-2.5 text-xs font-semibold text-[#111B3C] hover:bg-[#F6F8FC]"
                  >
                    {copiedLink ? <Check className="h-3.5 w-3.5 text-[#10B981]" /> : <Copy className="h-3.5 w-3.5" />}
                    {copiedLink ? 'Copied' : 'Copy'}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#E2E8F0] bg-white px-5 py-3.5 sm:px-6">
          <div className="flex items-center gap-1.5 text-xs text-[#64748B]">
            <CheckCircle2 className="h-4 w-4 text-[#10B981]" />
            <span>Broadcast starts only when you click confirm.</span>
          </div>
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => {
                stopTracks();
                onClose();
              }}
              className="h-11 rounded-xl border border-[#E2E8F0] px-4 text-sm font-semibold text-[#111B3C] hover:bg-[#F6F8FC]"
            >
              {testOnly ? 'Done' : 'Cancel'}
            </button>
            {!testOnly && (
              <button
                type="button"
                onClick={() => {
                  stopTracks();
                  onConfirmStartStudio({
                    session,
                    videoDeviceId: selectedVideoId,
                    audioDeviceId: selectedAudioId,
                    recordingEnabled,
                  });
                }}
                className="inline-flex h-11 items-center gap-2 rounded-xl bg-[#6D28D9] px-5 text-sm font-semibold text-white transition-colors hover:bg-[#5B21B6]"
              >
                <Radio className="h-4 w-4" />
                Start Live Class
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
