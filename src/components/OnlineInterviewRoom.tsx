import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AlertTriangle, Camera, CameraOff, LoaderCircle, Mic, MicOff, PhoneOff, ShieldCheck, Video } from 'lucide-react';
import { apiRequest } from '../api';

type InterviewRole = 'candidate' | 'official';
type InterviewSignal = { id: string; signalType: 'offer' | 'answer' | 'ice' | 'hangup'; payload: RTCSessionDescriptionInit | RTCIceCandidateInit };

interface OnlineInterviewRoomProps {
  interviewId: string;
  examName: string;
  role: InterviewRole;
  onClose: () => void;
}

export const OnlineInterviewRoom: React.FC<OnlineInterviewRoomProps> = ({ interviewId, examName, role, onClose }) => {
  const localVideoRef = useRef<HTMLVideoElement>(null);
  const remoteVideoRef = useRef<HTMLVideoElement>(null);
  const peerRef = useRef<RTCPeerConnection | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const lastSignalId = useRef('0');
  const queuedIce = useRef<RTCIceCandidateInit[]>([]);
  const pollLock = useRef(false);
  const [status, setStatus] = useState('Checking your camera and microphone…');
  const [error, setError] = useState('');
  const [isMuted, setIsMuted] = useState(false);
  const [cameraEnabled, setCameraEnabled] = useState(true);
  const [connected, setConnected] = useState(false);

  const sendSignal = useCallback(async (signalType: InterviewSignal['signalType'], payload: InterviewSignal['payload']) => {
    await apiRequest(`/api/interviews/${encodeURIComponent(interviewId)}/signals`, {
      method: 'POST',
      body: JSON.stringify({ signalType, payload }),
    });
  }, [interviewId]);

  useEffect(() => {
    let disposed = false;
    let timer: number | undefined;
    const connect = async () => {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true, video: true });
        if (disposed) { stream.getTracks().forEach((track) => track.stop()); return; }
        localStreamRef.current = stream;
        if (localVideoRef.current) localVideoRef.current.srcObject = stream;

        const peer = new RTCPeerConnection({ iceServers: [{ urls: 'stun:stun.l.google.com:19302' }] });
        peerRef.current = peer;
        stream.getTracks().forEach((track) => peer.addTrack(track, stream));
        peer.ontrack = (event) => {
          const remoteStream = event.streams[0];
          if (remoteVideoRef.current && remoteStream) remoteVideoRef.current.srcObject = remoteStream;
        };
        peer.onconnectionstatechange = () => {
          if (peer.connectionState === 'connected') { setConnected(true); setStatus('Connected securely'); }
          else if (peer.connectionState === 'failed') { setConnected(false); setStatus('Connection failed'); setError('The network could not connect this call. Try another network or contact the exam team.'); }
          else if (peer.connectionState === 'disconnected') { setConnected(false); setStatus('Reconnecting…'); }
        };
        peer.onicecandidate = (event) => {
          if (event.candidate) void sendSignal('ice', event.candidate.toJSON()).catch(() => setError('Could not send a connection update. Please leave and rejoin.'));
        };

        if (role === 'candidate') {
          const offer = await peer.createOffer();
          await peer.setLocalDescription(offer);
          await sendSignal('offer', offer);
          setStatus('Waiting for the interviewer to join…');
        } else {
          setStatus('Camera ready. Waiting for the candidate…');
        }

        const applyQueuedIce = async () => {
          const pending = queuedIce.current.splice(0);
          for (const candidate of pending) await peer.addIceCandidate(new RTCIceCandidate(candidate));
        };
        const poll = async () => {
          if (disposed || pollLock.current) return;
          pollLock.current = true;
          try {
            const { signals } = await apiRequest<{ signals: InterviewSignal[] }>(`/api/interviews/${encodeURIComponent(interviewId)}/signals?after=${encodeURIComponent(lastSignalId.current)}`);
            for (const signal of signals) {
              lastSignalId.current = signal.id;
              if (signal.signalType === 'hangup') {
                peer.close();
                localStreamRef.current?.getTracks().forEach((track) => track.stop());
                localStreamRef.current = null;
                if (localVideoRef.current) localVideoRef.current.srcObject = null;
                if (remoteVideoRef.current) remoteVideoRef.current.srcObject = null;
                setConnected(false);
                setStatus('The other participant left the interview');
              } else if (signal.signalType === 'offer' && role === 'official' && !peer.remoteDescription) {
                await peer.setRemoteDescription(new RTCSessionDescription(signal.payload as RTCSessionDescriptionInit));
                await applyQueuedIce();
                const answer = await peer.createAnswer();
                await peer.setLocalDescription(answer);
                await sendSignal('answer', answer);
                setStatus('Joining candidate…');
              } else if (signal.signalType === 'answer' && role === 'candidate' && !peer.remoteDescription) {
                await peer.setRemoteDescription(new RTCSessionDescription(signal.payload as RTCSessionDescriptionInit));
                await applyQueuedIce();
                setStatus('Connecting to interviewer…');
              } else if (signal.signalType === 'ice') {
                const candidate = signal.payload as RTCIceCandidateInit;
                if (peer.remoteDescription) await peer.addIceCandidate(new RTCIceCandidate(candidate));
                else queuedIce.current.push(candidate);
              }
            }
          } catch {
            if (!disposed) setError('Connection setup was interrupted. Check your network and rejoin.');
          } finally {
            pollLock.current = false;
            if (!disposed) timer = window.setTimeout(() => void poll(), 1200);
          }
        };
        void poll();
      } catch (caught) {
        if (disposed) return;
        const mediaError = caught instanceof DOMException ? caught.name : '';
        setStatus('Camera or microphone unavailable');
        setError(mediaError === 'NotAllowedError'
          ? 'Allow camera and microphone access in your browser settings, then rejoin.'
          : mediaError === 'NotFoundError'
            ? 'No camera or microphone was found. Connect a device and rejoin.'
            : caught instanceof Error ? caught.message : 'Could not start your camera and microphone.');
      }
    };
    void connect();
    return () => {
      disposed = true;
      if (timer) window.clearTimeout(timer);
      peerRef.current?.close();
      localStreamRef.current?.getTracks().forEach((track) => track.stop());
      peerRef.current = null;
      localStreamRef.current = null;
      pollLock.current = false;
    };
  }, [interviewId, role, sendSignal]);

  const toggleMic = () => {
    const next = !isMuted;
    localStreamRef.current?.getAudioTracks().forEach((track) => { track.enabled = !next; });
    setIsMuted(next);
  };
  const toggleCamera = () => {
    const next = !cameraEnabled;
    localStreamRef.current?.getVideoTracks().forEach((track) => { track.enabled = !next; });
    setCameraEnabled(next);
  };

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center overflow-y-auto bg-slate-950/90 p-3 sm:p-6" role="dialog" aria-modal="true" aria-label="ELTNOY online interview room">
      <section className="flex max-h-[96vh] w-full max-w-6xl flex-col overflow-hidden rounded-2xl bg-slate-900 text-white shadow-2xl">
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 px-5 py-4"><div><p className="text-xs font-semibold uppercase tracking-wide text-purple-300">ELTNOY secure interview room</p><h2 className="mt-1 text-lg font-bold">{examName}</h2></div><div className="flex items-center gap-2 rounded-full bg-white/10 px-3 py-1.5 text-xs"><span className={`h-2 w-2 rounded-full ${connected ? 'bg-emerald-400' : error ? 'bg-rose-400' : 'bg-amber-300'}`} />{status}</div></header>
        <div className="grid min-h-0 flex-1 gap-3 p-3 md:grid-cols-[minmax(0,1fr)_230px] md:p-4">
          <div className="relative min-h-[260px] overflow-hidden rounded-xl bg-black"><video ref={remoteVideoRef} autoPlay playsInline className="h-full min-h-[260px] w-full object-contain" /><div className="absolute bottom-3 left-3 rounded-md bg-black/60 px-2.5 py-1 text-xs">{role === 'candidate' ? 'Interviewer' : 'Candidate'}</div>{!connected && <div className="absolute inset-0 grid place-items-center bg-slate-900/55 p-5 text-center"><div><LoaderCircle className="mx-auto h-8 w-8 animate-spin text-purple-300" /><p className="mt-3 text-sm font-semibold">{status}</p><p className="mt-1 text-xs text-slate-300">Keep this window open while the other participant joins.</p></div></div>}</div>
          <div className="relative min-h-[160px] overflow-hidden rounded-xl bg-slate-800 md:min-h-0"><video ref={localVideoRef} autoPlay muted playsInline className="h-full min-h-[160px] w-full object-cover" /><div className="absolute bottom-2 left-2 rounded-md bg-black/60 px-2 py-1 text-[11px]">You {isMuted ? '· muted' : ''}</div></div>
        </div>
        <footer className="border-t border-white/10 px-4 py-3"><div className="flex flex-wrap items-center justify-between gap-3"><div className="flex items-center gap-2"><button type="button" onClick={toggleMic} className={`rounded-lg px-4 py-2.5 text-sm font-semibold ${isMuted ? 'bg-rose-700' : 'bg-white/10 hover:bg-white/20'}`} aria-label={isMuted ? 'Unmute microphone' : 'Mute microphone'}>{isMuted ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}</button><button type="button" onClick={toggleCamera} className={`rounded-lg px-4 py-2.5 text-sm font-semibold ${!cameraEnabled ? 'bg-rose-700' : 'bg-white/10 hover:bg-white/20'}`} aria-label={cameraEnabled ? 'Turn camera off' : 'Turn camera on'}>{cameraEnabled ? <Camera className="h-4 w-4" /> : <CameraOff className="h-4 w-4" />}</button></div><p className="flex items-center gap-1.5 text-[11px] text-slate-300"><ShieldCheck className="h-4 w-4 text-emerald-400" />Only the scheduled candidate and interviewer can join this room.</p><button type="button" onClick={() => { void sendSignal('hangup', {}).catch(() => undefined).finally(onClose); }} className="inline-flex items-center gap-2 rounded-lg bg-rose-700 px-4 py-2.5 text-sm font-bold hover:bg-rose-600"><PhoneOff className="h-4 w-4" /> Leave interview</button></div>{error && <p role="alert" className="mt-2 flex items-center gap-2 text-xs text-rose-300"><AlertTriangle className="h-4 w-4" />{error}</p>}</footer>
      </section>
    </div>
  );
};
