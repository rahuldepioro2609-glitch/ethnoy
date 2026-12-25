import React, { useEffect, useRef, useState } from 'react';
import { Mic, MicOff, Video, VideoOff, Volume2, X, CheckCircle2, AlertCircle } from 'lucide-react';

interface LiveMeetGreenRoomModalProps {
  open: boolean;
  title?: string;
  initialMicOn: boolean;
  initialCamOn: boolean;
  confirmLabel?: string;
  onConfirm: (opts: { micOn: boolean; camOn: boolean; audioDeviceId: string; videoDeviceId: string }) => void;
  onClose: () => void;
}

export const LiveMeetGreenRoomModal: React.FC<LiveMeetGreenRoomModalProps> = ({
  open,
  title = 'Pre-Join Camera & Mic Check (Green Room)',
  initialMicOn,
  initialCamOn,
  confirmLabel = 'Join Meeting Now',
  onConfirm,
  onClose,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [micOn, setMicOn] = useState(initialMicOn);
  const [camOn, setCamOn] = useState(initialCamOn);
  const [audioDevices, setAudioDevices] = useState<MediaDeviceInfo[]>([]);
  const [videoDevices, setVideoDevices] = useState<MediaDeviceInfo[]>([]);
  const [audioDeviceId, setAudioDeviceId] = useState('');
  const [videoDeviceId, setVideoDeviceId] = useState('');
  const [micLevel, setMicLevel] = useState(0);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    setMicOn(initialMicOn);
    setCamOn(initialCamOn);
    setError('');
  }, [open, initialMicOn, initialCamOn]);

  useEffect(() => {
    if (!open) {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
      }
      setMicLevel(0);
      return;
    }

    let cancelled = false;
    let rafId = 0;
    let audioCtx: AudioContext | null = null;

    const stopCurrent = () => {
      if (rafId) cancelAnimationFrame(rafId);
      if (audioCtx) {
        void audioCtx.close().catch(() => {});
        audioCtx = null;
      }
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
      }
      if (videoRef.current) videoRef.current.srcObject = null;
      setMicLevel(0);
    };

    if (!micOn && !camOn) {
      stopCurrent();
      return;
    }

    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      setError('Browser me camera/mic preview ke liye HTTPS connection zaroori hai.');
      return;
    }

    navigator.mediaDevices
      .getUserMedia({
        video: camOn ? (videoDeviceId ? { deviceId: { exact: videoDeviceId } } : { facingMode: 'user' }) : false,
        audio: micOn ? (audioDeviceId ? { deviceId: { exact: audioDeviceId } } : true) : false,
      })
      .then((stream) => {
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        stopCurrent();
        streamRef.current = stream;
        setError('');
        if (videoRef.current && camOn) {
          videoRef.current.srcObject = stream;
          void videoRef.current.play().catch(() => {});
        }
        if (navigator.mediaDevices?.enumerateDevices) {
          void navigator.mediaDevices.enumerateDevices().then((devs) => {
            if (cancelled) return;
            setAudioDevices(devs.filter((d) => d.kind === 'audioinput'));
            setVideoDevices(devs.filter((d) => d.kind === 'videoinput'));
          }).catch(() => {});
        }
        const audioTracks = stream.getAudioTracks();
        if (micOn && audioTracks.length > 0 && typeof AudioContext !== 'undefined') {
          try {
            audioCtx = new AudioContext();
            const source = audioCtx.createMediaStreamSource(stream);
            const analyser = audioCtx.createAnalyser();
            analyser.fftSize = 256;
            source.connect(analyser);
            const dataArray = new Uint8Array(analyser.frequencyBinCount);
            const tick = () => {
              if (cancelled) return;
              analyser.getByteTimeDomainData(dataArray);
              let sum = 0;
              for (let i = 0; i < dataArray.length; i += 1) {
                const v = (dataArray[i] - 128) / 128;
                sum += v * v;
              }
              const rms = Math.sqrt(sum / dataArray.length);
              setMicLevel(Math.min(100, Math.round(rms * 320)));
              rafId = requestAnimationFrame(tick);
            };
            rafId = requestAnimationFrame(tick);
          } catch {
            // AudioContext optional
          }
        }
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setError(err instanceof Error ? err.message : 'Camera ya microphone access nahi mila.');
      });

    return () => {
      cancelled = true;
      stopCurrent();
    };
  }, [open, micOn, camOn, audioDeviceId, videoDeviceId]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-lg rounded-2xl bg-[#0B1D42] border border-sky-400/30 text-white shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-3.5 bg-[#081530] border-b border-white/10">
          <div>
            <h3 className="text-sm font-black">{title}</h3>
            <p className="text-[11px] text-sky-200">Join karne se pehle apna camera aur mic voice level check kar lein</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-slate-200"
            aria-label="Close green room"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <div className="relative rounded-xl overflow-hidden bg-slate-900 border border-white/15 aspect-video flex items-center justify-center">
            {camOn ? (
              <video ref={videoRef} autoPlay muted playsInline className="w-full h-full object-cover -scale-x-100" />
            ) : (
              <div className="text-center text-slate-300 space-y-1">
                <VideoOff className="w-9 h-9 mx-auto text-slate-400" />
                <p className="text-xs font-bold">Camera is OFF</p>
              </div>
            )}
            <div className="absolute bottom-3 left-1/2 -translate-x-1/2 flex items-center gap-2">
              <button
                type="button"
                onClick={() => setMicOn((v) => !v)}
                className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-extrabold shadow ${
                  micOn ? 'bg-emerald-600 text-white' : 'bg-rose-600 text-white'
                }`}
              >
                {micOn ? <Mic className="w-3.5 h-3.5" /> : <MicOff className="w-3.5 h-3.5" />}
                {micOn ? 'Mic ON' : 'Mic OFF'}
              </button>
              <button
                type="button"
                onClick={() => setCamOn((v) => !v)}
                className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-extrabold shadow ${
                  camOn ? 'bg-emerald-600 text-white' : 'bg-rose-600 text-white'
                }`}
              >
                {camOn ? <Video className="w-3.5 h-3.5" /> : <VideoOff className="w-3.5 h-3.5" />}
                {camOn ? 'Cam ON' : 'Cam OFF'}
              </button>
            </div>
          </div>

          <div className="rounded-xl bg-[#081530] border border-white/10 p-3 space-y-1.5">
            <div className="flex items-center justify-between text-[11px] font-bold">
              <span className="inline-flex items-center gap-1.5 text-sky-200">
                <Volume2 className="w-3.5 h-3.5" /> Live Mic Voice Meter
              </span>
              <span className={micOn ? 'text-emerald-300' : 'text-slate-400'}>
                {micOn ? (micLevel > 8 ? 'Voice Detected' : 'Speak to test...') : 'Mic Muted'}
              </span>
            </div>
            <div className="h-2.5 w-full rounded-full bg-slate-800 overflow-hidden">
              <div
                className="h-full rounded-full bg-gradient-to-r from-emerald-400 via-sky-400 to-amber-400 transition-all duration-75"
                style={{ width: `${micOn ? Math.max(4, micLevel) : 0}%` }}
              />
            </div>
          </div>

          <div className="grid sm:grid-cols-2 gap-2.5 text-xs">
            <div>
              <label className="block text-[10px] font-bold text-sky-200 mb-1">Microphone</label>
              <select
                value={audioDeviceId}
                onChange={(e) => setAudioDeviceId(e.target.value)}
                className="w-full rounded-lg bg-[#081530] border border-white/20 text-white px-2.5 py-1.5 text-xs"
              >
                <option value="">Default Microphone</option>
                {audioDevices.map((d, i) => (
                  <option key={d.deviceId || i} value={d.deviceId}>
                    {d.label || `Microphone ${i + 1}`}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[10px] font-bold text-sky-200 mb-1">Camera</label>
              <select
                value={videoDeviceId}
                onChange={(e) => setVideoDeviceId(e.target.value)}
                className="w-full rounded-lg bg-[#081530] border border-white/20 text-white px-2.5 py-1.5 text-xs"
              >
                <option value="">Default Camera</option>
                {videoDevices.map((d, i) => (
                  <option key={d.deviceId || i} value={d.deviceId}>
                    {d.label || `Camera ${i + 1}`}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {error && (
            <div className="rounded-xl bg-rose-950/80 border border-rose-400/50 px-3 py-2 text-xs text-rose-200 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" /> {error}
            </div>
          )}

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-bold text-slate-200"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => onConfirm({ micOn, camOn, audioDeviceId, videoDeviceId })}
              className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-black shadow"
            >
              <CheckCircle2 className="w-4 h-4" /> {confirmLabel}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
