import React, { useEffect, useRef, useState } from 'react';
import { Camera, CameraOff, Sparkles } from 'lucide-react';
import { acquireCameraStream, formatMediaError } from './cameraHelper';

export interface TeacherCamChromaBoxProps {
  academyName: string;
  academyLogoUrl?: string;
  compact?: boolean;
  onRequestCamera?: () => void;
}

export const TeacherCamChromaBox: React.FC<TeacherCamChromaBoxProps> = ({
  academyName,
  academyLogoUrl,
  compact = false,
  onRequestCamera,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);

  const [camActive, setCamActive] = useState(false);
  const [chromaEnabled, setChromaEnabled] = useState(true);
  const [sensitivity, setSensitivity] = useState(42);
  const [backdrop, setBackdrop] = useState<'navy' | 'purple' | 'emerald' | 'studio'>('navy');
  const [camError, setCamError] = useState<string | null>(null);

  const stopCamera = () => {
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCamActive(false);
  };

  const startCamera = async () => {
    if (onRequestCamera) {
      onRequestCamera();
      return;
    }
    setCamError(null);
    try {
      const res = await acquireCameraStream({
        width: 480,
        height: 360,
        audio: false,
        allowVideoOnlyFallback: true,
        allowAudioOnlyFallback: false,
      });
      streamRef.current = res.stream;
      setCamActive(true);
    } catch (err) {
      setCamError(formatMediaError(err));
    }
  };

  useEffect(() => {
    if (!camActive || !streamRef.current || !videoRef.current) return;
    const video = videoRef.current;
    video.srcObject = streamRef.current;
    void video.play().catch(() => undefined);

    const draw = () => {
      const canvas = canvasRef.current;
      if (canvas && video.readyState >= 2) {
        const w = canvas.width;
        const h = canvas.height;
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        if (ctx) {
          ctx.drawImage(video, 0, 0, w, h);
          if (chromaEnabled) {
            const frame = ctx.getImageData(0, 0, w, h);
            const data = frame.data;
            const threshold = Math.max(15, Math.min(95, sensitivity));
            for (let i = 0; i < data.length; i += 4) {
              const r = data[i];
              const g = data[i + 1];
              const b = data[i + 2];
              // Green-screen chroma key detection
              if (g > 75 && g - r > threshold && g - b > threshold * 0.75) {
                data[i + 3] = 0;
              }
            }
            ctx.putImageData(frame, 0, 0);
          }
        }
      }
      rafRef.current = requestAnimationFrame(draw);
    };
    rafRef.current = requestAnimationFrame(draw);

    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, [camActive, chromaEnabled, sensitivity]);

  useEffect(() => () => stopCamera(), []);

  const backdropClass =
    backdrop === 'purple'
      ? 'from-[#2E1065] via-[#4C1D95] to-[#1E1B4B]'
      : backdrop === 'emerald'
        ? 'from-[#064E3B] via-[#065F46] to-[#022C22]'
        : backdrop === 'studio'
          ? 'from-[#1E293B] via-[#334155] to-[#0F172A]'
          : 'from-[#0B1942] via-[#1D4ED8] to-[#090D2B]';

  return (
    <div className="space-y-1.5">
      <div
        className={`relative overflow-hidden rounded-2xl border border-white/25 bg-gradient-to-br ${backdropClass} shadow-lg ${
          compact ? 'h-32 w-full' : 'h-44 w-full'
        }`}
      >
        {/* Background Academy Watermark / Logo (visible behind teacher when green screen is removed) */}
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center opacity-25">
          {academyLogoUrl ? (
            <img src={academyLogoUrl} alt={academyName} className="h-16 w-16 rounded-xl object-contain" />
          ) : (
            <span className="text-lg font-black uppercase tracking-widest text-white">{academyName || 'ACADEMY'}</span>
          )}
        </div>

        {/* Live Camera / Chroma-Keyed Canvas */}
        <video ref={videoRef} muted playsInline className="hidden" />
        {camActive ? (
          <canvas ref={canvasRef} width={320} height={240} className="relative z-10 h-full w-full object-cover" />
        ) : (
          <div className="relative z-10 flex h-full flex-col items-center justify-center gap-2 p-3 text-center text-white">
            <Camera className="h-6 w-6 text-emerald-300" />
            <p className="text-[11px] font-extrabold">Teacher Anchor Cam</p>
            <button
              type="button"
              onClick={() => void startCamera()}
              className="rounded-lg bg-emerald-500 px-3 py-1 text-[10px] font-black text-slate-950 hover:bg-emerald-400 cursor-pointer"
            >
              Turn On Camera
            </button>
            {camError && <p className="text-[10px] text-rose-300">{camError}</p>}
          </div>
        )}

        {/* Bottom Anchor Nameplate (News Channel style) */}
        <div className="pointer-events-none absolute bottom-1.5 left-1.5 right-1.5 z-20 flex items-center justify-between rounded-lg bg-black/65 px-2 py-1 text-[10px] text-white backdrop-blur-xs">
          <span className="truncate font-black">{academyName || 'Live Educator'}</span>
          {camActive && chromaEnabled && (
            <span className="rounded bg-emerald-500/30 px-1.5 py-0.5 text-[9px] font-black text-emerald-200">
              CHROMA ON
            </span>
          )}
        </div>
      </div>

      {/* Quick Chroma & Backdrop Controls */}
      <div className="flex flex-wrap items-center justify-between gap-1.5 rounded-xl bg-black/35 px-2.5 py-1.5 text-[10px] text-white">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => (camActive ? stopCamera() : void startCamera())}
            className="inline-flex items-center gap-1 rounded-md bg-white/15 px-2 py-0.5 font-bold hover:bg-white/25 cursor-pointer"
          >
            {camActive ? <CameraOff className="h-3 w-3 text-rose-300" /> : <Camera className="h-3 w-3 text-emerald-300" />}
            {camActive ? 'Off' : 'Cam'}
          </button>
          <button
            type="button"
            onClick={() => setChromaEnabled((v) => !v)}
            className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 font-bold cursor-pointer ${
              chromaEnabled ? 'bg-emerald-500 text-slate-950' : 'bg-white/15 text-white'
            }`}
          >
            <Sparkles className="h-3 w-3" /> Green Screen
          </button>
        </div>

        <div className="flex items-center gap-1">
          {(['navy', 'purple', 'emerald', 'studio'] as const).map((bg) => (
            <button
              key={bg}
              type="button"
              onClick={() => setBackdrop(bg)}
              title={`Backdrop: ${bg}`}
              className={`h-3.5 w-3.5 rounded-full border ${backdrop === bg ? 'border-white scale-110' : 'border-white/40'} cursor-pointer ${
                bg === 'navy'
                  ? 'bg-blue-700'
                  : bg === 'purple'
                    ? 'bg-purple-700'
                    : bg === 'emerald'
                      ? 'bg-emerald-700'
                      : 'bg-slate-700'
              }`}
            />
          ))}
          {camActive && chromaEnabled && (
            <input
              type="range"
              min={18}
              max={85}
              value={sensitivity}
              onChange={(e) => setSensitivity(Number(e.target.value))}
              title="Green screen sensitivity"
              className="ml-1 w-14 accent-emerald-400"
            />
          )}
        </div>
      </div>
    </div>
  );
};
