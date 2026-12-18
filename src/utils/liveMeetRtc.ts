import { useCallback, useEffect, useRef, useState } from 'react';

export interface LiveMeetPeerInfo {
  peerId: string;
  name: string;
  role: 'host' | 'participant';
  roleLabel: string;
  micOn: boolean;
  camOn: boolean;
  screenSharing: boolean;
  handRaised: boolean;
}

export interface LiveMeetRemotePeer extends LiveMeetPeerInfo {
  stream: MediaStream | null;
  connectionState: string;
}

export interface LiveMeetChatMessage {
  id: string;
  sender: string;
  time: string;
  text: string;
  ts?: number;
}

interface SignalEnvelope {
  id: string;
  fromPeerId: string;
  toPeerId: string;
  type: 'offer' | 'answer' | 'ice';
  payload: unknown;
}

interface ModerationCommand {
  id: string;
  type: 'mute' | 'kick';
  fromName: string;
}

export type LiveMeetModerationAction =
  | 'mute'
  | 'mute_all'
  | 'kick'
  | 'lock'
  | 'unlock'
  | 'waiting_on'
  | 'waiting_off'
  | 'admit'
  | 'admit_all'
  | 'reject';

export interface LiveMeetWaitingPeer {
  peerId: string;
  name: string;
  roleLabel: string;
  joinedAt: number;
}

export interface LiveMeetPoll {
  id: string;
  question: string;
  options: string[];
  votes: Record<string, number>;
  closed: boolean;
  createdBy: string;
  createdAt: string;
}

export interface LiveMeetWhiteboardStroke {
  id: string;
  peerId: string;
  author: string;
  color: string;
  width: number;
  points: Array<{ x: number; y: number }>;
}

export type LiveMeetNetworkQuality = 'good' | 'fair' | 'weak' | 'idle';

interface UseLiveMeetRoomParams {
  enabled: boolean;
  roomCode: string;
  name: string;
  role: 'host' | 'participant';
  roleLabel: string;
  hostToken?: string;
  localStream: MediaStream | null;
  screenStream: MediaStream | null;
  micOn: boolean;
  camOn: boolean;
  screenSharing: boolean;
  handRaised: boolean;
  lowDataMode?: boolean;
  onHostMute?: (fromName: string) => void;
  onHostKick?: (fromName: string) => void;
  onRoomLocked?: (message: string) => void;
  onWaitingRejected?: (message: string) => void;
}

const DEFAULT_ICE_SERVERS: RTCIceServer[] = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' },
  { urls: 'stun:stun2.l.google.com:19302' },
  { urls: 'stun:stun3.l.google.com:19302' },
  { urls: 'stun:stun4.l.google.com:19302' },
];

function makePeerId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `peer-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

function shouldInitiateOffer(
  selfId: string,
  selfRole: 'host' | 'participant',
  remoteId: string,
  remoteRole: 'host' | 'participant',
): boolean {
  if (selfRole !== remoteRole) return selfRole === 'host';
  return selfId < remoteId;
}

export function useLiveMeetRoom(params: UseLiveMeetRoomParams) {
  const {
    enabled,
    roomCode,
    name,
    role,
    roleLabel,
    hostToken,
    localStream,
    screenStream,
    micOn,
    camOn,
    screenSharing,
    handRaised,
    lowDataMode = false,
    onHostMute,
    onHostKick,
    onRoomLocked,
    onWaitingRejected,
  } = params;

  const peerIdRef = useRef<string>(makePeerId());
  const peerTokenRef = useRef<string>('');
  const hostTokenRef = useRef<string>(hostToken || '');
  const rtcConfigRef = useRef<RTCConfiguration>({ iceServers: DEFAULT_ICE_SERVERS });
  const peersMapRef = useRef<Map<string, RTCPeerConnection>>(new Map());
  const remoteStreamsRef = useRef<Map<string, MediaStream>>(new Map());
  const peerRolesRef = useRef<Map<string, 'host' | 'participant'>>(new Map());
  const pendingIceRef = useRef<Map<string, RTCIceCandidateInit[]>>(new Map());
  const makingOfferRef = useRef<Set<string>>(new Set());
  const needsRenegotiationRef = useRef<Set<string>>(new Set());
  const disconnectTimersRef = useRef<Map<string, number>>(new Map());
  const lastChatTsRef = useRef<number>(0);
  const localStreamRef = useRef<MediaStream | null>(localStream);
  const screenStreamRef = useRef<MediaStream | null>(screenStream);
  const statusRef = useRef({ micOn, camOn, screenSharing, handRaised, name, role, roleLabel });
  const callbacksRef = useRef({ onHostMute, onHostKick, onRoomLocked, onWaitingRejected });

  hostTokenRef.current = hostToken || '';
  localStreamRef.current = localStream;
  screenStreamRef.current = screenStream;
  statusRef.current = { micOn, camOn, screenSharing, handRaised, name, role, roleLabel };
  callbacksRef.current = { onHostMute, onHostKick, onRoomLocked, onWaitingRejected };

  const [remotePeers, setRemotePeers] = useState<LiveMeetRemotePeer[]>([]);
  const [chatMessages, setChatMessages] = useState<LiveMeetChatMessage[]>([]);
  const [roomConnected, setRoomConnected] = useState(false);
  const [roomLocked, setRoomLocked] = useState(false);
  const [waitingRoomEnabled, setWaitingRoomEnabled] = useState(false);
  const [waitingPeers, setWaitingPeers] = useState<LiveMeetWaitingPeer[]>([]);
  const [waitingForHost, setWaitingForHost] = useState(false);
  const [polls, setPolls] = useState<LiveMeetPoll[]>([]);
  const [whiteboardStrokes, setWhiteboardStrokes] = useState<LiveMeetWhiteboardStroke[]>([]);
  const [networkQuality, setNetworkQuality] = useState<LiveMeetNetworkQuality>('idle');
  const [networkRttMs, setNetworkRttMs] = useState<number | null>(null);
  const [hasTurn, setHasTurn] = useState(false);

  const normalizedRoom = (roomCode || '').trim().toUpperCase();

  const getActiveMediaTracks = useCallback((): { audio: MediaStreamTrack | null; video: MediaStreamTrack | null } => {
    const audio = localStreamRef.current?.getAudioTracks().find((t) => t.readyState === 'live') ?? null;
    const screenVideo = screenStreamRef.current?.getVideoTracks().find((t) => t.readyState === 'live') ?? null;
    const camVideo = localStreamRef.current?.getVideoTracks().find((t) => t.readyState === 'live') ?? null;
    return { audio, video: screenVideo || camVideo };
  }, []);

  const sendSignal = useCallback(
    async (room: string, toPeerId: string, type: 'offer' | 'answer' | 'ice', payload: unknown) => {
      try {
        await fetch(`/api/public/live-meet/rooms/${encodeURIComponent(room)}/signal`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'same-origin',
          body: JSON.stringify({
            fromPeerId: peerIdRef.current,
            peerToken: peerTokenRef.current,
            toPeerId,
            type,
            payload,
          }),
        });
      } catch {
        // transient network error; next poll/renegotiation will recover
      }
    },
    [],
  );

  const closePeerConnection = useCallback((remotePeerId: string) => {
    const pc = peersMapRef.current.get(remotePeerId);
    if (pc) {
      try {
        pc.onicecandidate = null;
        pc.ontrack = null;
        pc.onconnectionstatechange = null;
        pc.close();
      } catch {
        // ignore
      }
      peersMapRef.current.delete(remotePeerId);
    }
    const timer = disconnectTimersRef.current.get(remotePeerId);
    if (timer !== undefined) {
      window.clearTimeout(timer);
      disconnectTimersRef.current.delete(remotePeerId);
    }
    remoteStreamsRef.current.delete(remotePeerId);
    peerRolesRef.current.delete(remotePeerId);
    pendingIceRef.current.delete(remotePeerId);
    makingOfferRef.current.delete(remotePeerId);
    needsRenegotiationRef.current.delete(remotePeerId);
  }, []);

  const syncTracksToPeerConnection = useCallback(
    (pc: RTCPeerConnection) => {
      const { audio, video } = getActiveMediaTracks();
      const transceivers = pc.getTransceivers();

      const ensureKind = (kind: 'audio' | 'video', track: MediaStreamTrack | null) => {
        let tr = transceivers.find((t) => t.receiver.track?.kind === kind || t.sender.track?.kind === kind);
        if (!tr) {
          tr = pc.addTransceiver(kind, { direction: track ? 'sendrecv' : 'recvonly' });
        }
        const desiredDir: RTCRtpTransceiverDirection = track ? 'sendrecv' : 'recvonly';
        if (tr.direction !== desiredDir) {
          tr.direction = desiredDir;
        }
        if (tr.sender.track !== track) {
          void tr.sender.replaceTrack(track).catch(() => {});
        }
      };

      ensureKind('audio', audio);
      ensureKind('video', video);
    },
    [getActiveMediaTracks],
  );

  const createOfferForPeer = useCallback(
    async (room: string, remotePeerId: string, pc: RTCPeerConnection) => {
      if (makingOfferRef.current.has(remotePeerId)) return;
      makingOfferRef.current.add(remotePeerId);
      try {
        syncTracksToPeerConnection(pc);
        const offer = await pc.createOffer();
        await pc.setLocalDescription(offer);
        await sendSignal(room, remotePeerId, 'offer', pc.localDescription);
      } catch {
        // ignore transient WebRTC state errors
      } finally {
        makingOfferRef.current.delete(remotePeerId);
      }
    },
    [sendSignal, syncTracksToPeerConnection],
  );

  const getOrCreatePeerConnection = useCallback(
    (room: string, remotePeerId: string): RTCPeerConnection => {
      const existing = peersMapRef.current.get(remotePeerId);
      if (existing && existing.connectionState !== 'closed' && existing.connectionState !== 'failed') {
        return existing;
      }
      if (existing) closePeerConnection(remotePeerId);

      const pc = new RTCPeerConnection(rtcConfigRef.current);
      peersMapRef.current.set(remotePeerId, pc);

      const remoteStream = new MediaStream();
      remoteStreamsRef.current.set(remotePeerId, remoteStream);

      syncTracksToPeerConnection(pc);

      pc.onicecandidate = (event) => {
        if (event.candidate) {
          void sendSignal(room, remotePeerId, 'ice', event.candidate.toJSON());
        }
      };

      const publishRemoteStream = () => {
        const current = remoteStreamsRef.current.get(remotePeerId);
        const liveTracks = current ? current.getTracks().filter((t) => t.readyState !== 'ended') : [];
        const freshStream = new MediaStream(liveTracks);
        remoteStreamsRef.current.set(remotePeerId, freshStream);
        setRemotePeers((prev) =>
          prev.map((p) => (p.peerId === remotePeerId ? { ...p, stream: freshStream } : p)),
        );
      };

      pc.ontrack = (event) => {
        const target = remoteStreamsRef.current.get(remotePeerId) ?? new MediaStream();
        const incomingTracks = event.streams && event.streams[0] ? event.streams[0].getTracks() : event.track ? [event.track] : [];
        for (const t of incomingTracks) {
          if (t.readyState === 'ended') continue;
          if (!target.getTracks().some((existingTrack) => existingTrack.id === t.id)) {
            target.addTrack(t);
          }
          t.onunmute = () => publishRemoteStream();
          t.onended = () => publishRemoteStream();
        }
        remoteStreamsRef.current.set(remotePeerId, target);
        publishRemoteStream();
      };

      pc.onconnectionstatechange = () => {
        const state = pc.connectionState;
        setRemotePeers((prev) =>
          prev.map((p) => (p.peerId === remotePeerId ? { ...p, connectionState: state } : p)),
        );
        const existingTimer = disconnectTimersRef.current.get(remotePeerId);
        if (existingTimer !== undefined) {
          window.clearTimeout(existingTimer);
          disconnectTimersRef.current.delete(remotePeerId);
        }
        if (state === 'disconnected') {
          const timerId = window.setTimeout(() => {
            disconnectTimersRef.current.delete(remotePeerId);
            if (pc.connectionState === 'disconnected' && pc.signalingState === 'stable') {
              try {
                pc.restartIce();
              } catch {
                // ignore
              }
              void createOfferForPeer(room, remotePeerId, pc);
            }
          }, 3500);
          disconnectTimersRef.current.set(remotePeerId, timerId);
        }
      };

      return pc;
    },
    [closePeerConnection, createOfferForPeer, sendSignal, syncTracksToPeerConnection],
  );

  // Whenever local camera, mic, or screen share changes, push updated tracks and renegotiate
  useEffect(() => {
    if (!enabled || !normalizedRoom) return;
    for (const [remotePeerId, pc] of peersMapRef.current.entries()) {
      if (pc.connectionState === 'closed' || pc.connectionState === 'failed') continue;
      syncTracksToPeerConnection(pc);
      if (pc.signalingState === 'stable' && !makingOfferRef.current.has(remotePeerId)) {
        needsRenegotiationRef.current.delete(remotePeerId);
        void createOfferForPeer(normalizedRoom, remotePeerId, pc);
      } else {
        needsRenegotiationRef.current.add(remotePeerId);
      }
    }
  }, [enabled, normalizedRoom, localStream, screenStream, micOn, camOn, screenSharing, syncTracksToPeerConnection, createOfferForPeer]);

  // Cap outgoing video bitrate when Low-Data Mode is active
  useEffect(() => {
    for (const pc of peersMapRef.current.values()) {
      for (const sender of pc.getSenders()) {
        if (sender.track?.kind !== 'video') continue;
        try {
          const senderParams = sender.getParameters();
          if (!senderParams.encodings || senderParams.encodings.length === 0) {
            senderParams.encodings = [{}];
          }
          if (lowDataMode) {
            senderParams.encodings[0].maxBitrate = 180_000;
          } else {
            delete senderParams.encodings[0].maxBitrate;
          }
          void sender.setParameters(senderParams).catch(() => {});
        } catch {
          // ignore browsers that do not support setParameters maxBitrate
        }
      }
    }
  }, [lowDataMode, remotePeers.length]);

  // Monitor WebRTC connection stats (RTT) every 4s for Live Network Quality badge
  useEffect(() => {
    if (!enabled || !normalizedRoom) {
      setNetworkQuality('idle');
      setNetworkRttMs(null);
      return;
    }
    const sampleStats = async () => {
      const pcs = Array.from(peersMapRef.current.values());
      if (pcs.length === 0) {
        setNetworkQuality(roomConnected ? 'good' : 'idle');
        setNetworkRttMs(null);
        return;
      }
      let worstRttMs: number | null = null;
      for (const pc of pcs) {
        try {
          const stats = await pc.getStats();
          stats.forEach((report) => {
            if (report.type === 'candidate-pair' && report.state === 'succeeded' && typeof report.currentRoundTripTime === 'number') {
              const ms = Math.round(report.currentRoundTripTime * 1000);
              if (worstRttMs === null || ms > worstRttMs) worstRttMs = ms;
            }
          });
        } catch {
          // ignore
        }
      }
      setNetworkRttMs(worstRttMs);
      if (worstRttMs === null) {
        setNetworkQuality(roomConnected ? 'good' : 'idle');
      } else if (worstRttMs <= 160) {
        setNetworkQuality('good');
      } else if (worstRttMs <= 380) {
        setNetworkQuality('fair');
      } else {
        setNetworkQuality('weak');
      }
    };
    void sampleStats();
    const timer = window.setInterval(() => void sampleStats(), 4000);
    return () => window.clearInterval(timer);
  }, [enabled, normalizedRoom, roomConnected]);

  // Join room & poll signaling loop (loads TURN ICE config first)
  useEffect(() => {
    if (!enabled || !normalizedRoom) {
      for (const id of Array.from(peersMapRef.current.keys())) {
        closePeerConnection(id);
      }
      setRemotePeers([]);
      setChatMessages([]);
      setRoomConnected(false);
      setRoomLocked(false);
      setWaitingRoomEnabled(false);
      setWaitingPeers([]);
      setWaitingForHost(false);
      setPolls([]);
      setWhiteboardStrokes([]);
      return;
    }

    let cancelled = false;
    let pollInFlight = false;
    const myPeerId = makePeerId();
    peerIdRef.current = myPeerId;
    lastChatTsRef.current = 0;
    setChatMessages([]);

    const handleSignals = async (signals: SignalEnvelope[]) => {
      for (const sig of signals) {
        if (cancelled) return;
        const fromId = sig.fromPeerId;
        if (!fromId || fromId === myPeerId) continue;

        if (sig.type === 'offer') {
          const pc = getOrCreatePeerConnection(normalizedRoom, fromId);
          try {
            const remoteRole = peerRolesRef.current.get(fromId) ?? (statusRef.current.role === 'host' ? 'participant' : 'host');
            const polite = !shouldInitiateOffer(myPeerId, statusRef.current.role, fromId, remoteRole);
            const offerCollision = makingOfferRef.current.has(fromId) || pc.signalingState !== 'stable';
            if (offerCollision && !polite) {
              continue;
            }
            if (offerCollision && polite) {
              await pc.setLocalDescription({ type: 'rollback' });
            }
            const desc = sig.payload as RTCSessionDescriptionInit;
            await pc.setRemoteDescription(new RTCSessionDescription(desc));
            syncTracksToPeerConnection(pc);
            const queued = pendingIceRef.current.get(fromId) ?? [];
            pendingIceRef.current.delete(fromId);
            for (const cand of queued) {
              await pc.addIceCandidate(new RTCIceCandidate(cand)).catch(() => {});
            }
            const answer = await pc.createAnswer();
            await pc.setLocalDescription(answer);
            await sendSignal(normalizedRoom, fromId, 'answer', pc.localDescription);
            if (needsRenegotiationRef.current.has(fromId) && pc.signalingState === 'stable') {
              needsRenegotiationRef.current.delete(fromId);
              void createOfferForPeer(normalizedRoom, fromId, pc);
            }
          } catch {
            // ignore malformed/stale offer
          }
        } else if (sig.type === 'answer') {
          const pc = peersMapRef.current.get(fromId);
          if (!pc) continue;
          try {
            if (pc.signalingState === 'have-local-offer') {
              const desc = sig.payload as RTCSessionDescriptionInit;
              await pc.setRemoteDescription(new RTCSessionDescription(desc));
              const queued = pendingIceRef.current.get(fromId) ?? [];
              pendingIceRef.current.delete(fromId);
              for (const cand of queued) {
                await pc.addIceCandidate(new RTCIceCandidate(cand)).catch(() => {});
              }
              if (needsRenegotiationRef.current.has(fromId) && (pc.signalingState as RTCSignalingState) === 'stable') {
                needsRenegotiationRef.current.delete(fromId);
                void createOfferForPeer(normalizedRoom, fromId, pc);
              }
            }
          } catch {
            // ignore stale answer
          }
        } else if (sig.type === 'ice') {
          const pc = peersMapRef.current.get(fromId);
          const cand = sig.payload as RTCIceCandidateInit;
          if (!pc || !pc.remoteDescription) {
            const list = pendingIceRef.current.get(fromId) ?? [];
            list.push(cand);
            pendingIceRef.current.set(fromId, list);
          } else {
            await pc.addIceCandidate(new RTCIceCandidate(cand)).catch(() => {});
          }
        }
      }
    };

    const reconcilePeers = (serverPeers: LiveMeetPeerInfo[]) => {
      const others = serverPeers.filter((p) => p.peerId !== myPeerId);
      const activeIds = new Set(others.map((p) => p.peerId));

      for (const existingId of Array.from(peersMapRef.current.keys())) {
        if (!activeIds.has(existingId)) {
          closePeerConnection(existingId);
        }
      }

      for (const peer of others) {
        peerRolesRef.current.set(peer.peerId, peer.role);
        const existingPc = peersMapRef.current.get(peer.peerId);
        if (!existingPc || existingPc.connectionState === 'failed' || existingPc.connectionState === 'closed') {
          const wasFailed = existingPc?.connectionState === 'failed';
          const pc = getOrCreatePeerConnection(normalizedRoom, peer.peerId);
          if (wasFailed || shouldInitiateOffer(myPeerId, statusRef.current.role, peer.peerId, peer.role)) {
            void createOfferForPeer(normalizedRoom, peer.peerId, pc);
          }
        }
      }

      setRemotePeers(
        others.map((p) => ({
          ...p,
          stream: remoteStreamsRef.current.get(p.peerId) ?? null,
          connectionState: peersMapRef.current.get(p.peerId)?.connectionState ?? 'connecting',
        })),
      );
    };

    const loadIceConfig = async () => {
      try {
        const res = await fetch('/api/public/live-meet/ice-config', { credentials: 'same-origin' });
        if (!res.ok || cancelled) return;
        const data = (await res.json()) as { iceServers?: RTCIceServer[]; hasTurn?: boolean };
        if (Array.isArray(data.iceServers) && data.iceServers.length > 0) {
          rtcConfigRef.current = { iceServers: data.iceServers };
          setHasTurn(Boolean(data.hasTurn));
        }
      } catch {
        // fall back to default Google STUN servers
      }
    };

    const joinRoom = async () => {
      await loadIceConfig();
      if (cancelled) return;
      try {
        const joinHeaders: Record<string, string> = { 'Content-Type': 'application/json' };
        if (statusRef.current.role === 'host' && hostTokenRef.current) {
          joinHeaders['x-live-meet-host-token'] = hostTokenRef.current;
        }
        const res = await fetch(`/api/public/live-meet/rooms/${encodeURIComponent(normalizedRoom)}/join`, {
          method: 'POST',
          headers: joinHeaders,
          credentials: 'same-origin',
          body: JSON.stringify({
            peerId: myPeerId,
            ...(peerTokenRef.current ? { peerToken: peerTokenRef.current } : {}),
            ...(statusRef.current.role === 'host' && hostTokenRef.current ? { hostToken: hostTokenRef.current } : {}),
            name: statusRef.current.name,
            role: statusRef.current.role,
            roleLabel: statusRef.current.roleLabel,
            micOn: statusRef.current.micOn,
            camOn: statusRef.current.camOn,
            screenSharing: statusRef.current.screenSharing,
            handRaised: statusRef.current.handRaised,
          }),
        });
        if (cancelled) return;
        const data = (await res.json().catch(() => ({}))) as {
          code?: string;
          error?: string;
          peerToken?: string;
          waiting?: boolean;
          waitingRoomEnabled?: boolean;
          waitingPeers?: LiveMeetWaitingPeer[];
          locked?: boolean;
          peers?: LiveMeetPeerInfo[];
          messages?: LiveMeetChatMessage[];
          polls?: LiveMeetPoll[];
          whiteboard?: LiveMeetWhiteboardStroke[];
        };
        if (res.status === 403 && data.code === 'KICKED') {
          setRoomConnected(false);
          callbacksRef.current.onHostKick?.('Host');
          return;
        }
        if (res.status === 403 && data.code === 'ROOM_LOCKED') {
          setRoomLocked(true);
          setRoomConnected(false);
          callbacksRef.current.onRoomLocked?.(data.error || 'This Live Meet room is locked by the Host.');
          return;
        }
        if (res.status === 403 && data.code === 'WAITING_REJECTED') {
          setWaitingForHost(false);
          setRoomConnected(false);
          callbacksRef.current.onWaitingRejected?.(data.error || 'Host ne aapki join request decline kar di hai.');
          return;
        }
        if (!res.ok) return;
        if (typeof data.peerToken === 'string' && data.peerToken) {
          peerTokenRef.current = data.peerToken;
        }
        setWaitingForHost(Boolean(data.waiting));
        setWaitingRoomEnabled(Boolean(data.waitingRoomEnabled));
        if (Array.isArray(data.waitingPeers)) setWaitingPeers(data.waitingPeers);
        setRoomConnected(!data.waiting);
        setRoomLocked(Boolean(data.locked));
        if (!data.waiting && Array.isArray(data.peers)) reconcilePeers(data.peers);
        if (Array.isArray(data.polls)) setPolls(data.polls);
        if (Array.isArray(data.whiteboard)) setWhiteboardStrokes(data.whiteboard);
        if (Array.isArray(data.messages) && data.messages.length > 0) {
          setChatMessages(data.messages);
          const maxTs = Math.max(...data.messages.map((m) => Number(m.ts ?? 0)));
          if (maxTs > 0) lastChatTsRef.current = maxTs;
        }
      } catch {
        // retry on next poll
      }
    };

    const pollRoom = async () => {
      if (cancelled || pollInFlight) return;
      if (!peerTokenRef.current) {
        await joinRoom();
        return;
      }
      pollInFlight = true;
      try {
        const st = statusRef.current;
        const qs = new URLSearchParams({
          peerId: myPeerId,
          peerToken: peerTokenRef.current,
          since: String(lastChatTsRef.current),
          micOn: st.micOn ? '1' : '0',
          camOn: st.camOn ? '1' : '0',
          screenSharing: st.screenSharing ? '1' : '0',
          handRaised: st.handRaised ? '1' : '0',
          name: st.name,
          role: st.role,
          roleLabel: st.roleLabel,
        });
        const res = await fetch(
          `/api/public/live-meet/rooms/${encodeURIComponent(normalizedRoom)}/poll?${qs.toString()}`,
          { credentials: 'same-origin' },
        );
        if (res.status === 401) {
          peerTokenRef.current = '';
          return;
        }
        if (cancelled) return;
        const data = (await res.json().catch(() => ({}))) as {
          code?: string;
          error?: string;
          kicked?: boolean;
          waiting?: boolean;
          waitingRoomEnabled?: boolean;
          waitingPeers?: LiveMeetWaitingPeer[];
          locked?: boolean;
          peers?: LiveMeetPeerInfo[];
          signals?: SignalEnvelope[];
          messages?: LiveMeetChatMessage[];
          commands?: ModerationCommand[];
          polls?: LiveMeetPoll[];
          whiteboard?: LiveMeetWhiteboardStroke[];
        };
        if (res.status === 403 && data.code === 'ROOM_LOCKED') {
          setRoomLocked(true);
          setRoomConnected(false);
          callbacksRef.current.onRoomLocked?.(data.error || 'This Live Meet room is locked by the Host.');
          return;
        }
        if (res.status === 403 && data.code === 'WAITING_REJECTED') {
          setWaitingForHost(false);
          setRoomConnected(false);
          callbacksRef.current.onWaitingRejected?.(data.error || 'Host ne aapki join request decline kar di hai.');
          return;
        }
        if (!res.ok) return;
        if (data.kicked || data.commands?.some((c) => c.type === 'kick')) {
          const kickCmd = data.commands?.find((c) => c.type === 'kick');
          for (const id of Array.from(peersMapRef.current.keys())) {
            closePeerConnection(id);
          }
          setRemotePeers([]);
          setRoomConnected(false);
          setWaitingForHost(false);
          callbacksRef.current.onHostKick?.(kickCmd?.fromName || 'Host');
          return;
        }
        if (data.waiting) {
          setWaitingForHost(true);
          setWaitingRoomEnabled(true);
          setRoomConnected(false);
          return;
        }
        setWaitingForHost(false);
        setRoomConnected(true);
        if (typeof data.locked === 'boolean') setRoomLocked(data.locked);
        if (typeof data.waitingRoomEnabled === 'boolean') setWaitingRoomEnabled(data.waitingRoomEnabled);
        if (Array.isArray(data.waitingPeers)) setWaitingPeers(data.waitingPeers);
        if (Array.isArray(data.polls)) setPolls(data.polls);
        if (Array.isArray(data.whiteboard)) setWhiteboardStrokes(data.whiteboard);
        if (Array.isArray(data.commands)) {
          for (const cmd of data.commands) {
            if (cmd.type === 'mute') {
              callbacksRef.current.onHostMute?.(cmd.fromName || 'Host');
            }
          }
        }
        if (Array.isArray(data.peers)) reconcilePeers(data.peers);
        if (Array.isArray(data.signals) && data.signals.length > 0) {
          await handleSignals(data.signals);
        }
        if (Array.isArray(data.messages) && data.messages.length > 0) {
          setChatMessages((prev) => {
            const seen = new Set(prev.map((m) => m.id));
            const merged = [...prev];
            for (const m of data.messages!) {
              if (!seen.has(m.id)) merged.push(m);
            }
            return merged.slice(-100);
          });
          const maxTs = Math.max(...data.messages.map((m) => Number(m.ts ?? 0)));
          if (maxTs > lastChatTsRef.current) lastChatTsRef.current = maxTs;
        }
      } catch {
        // ignore transient poll error
      } finally {
        pollInFlight = false;
      }
    };

    void joinRoom();
    const intervalId = window.setInterval(() => {
      void pollRoom();
    }, 1200);

    let leaveBeaconSent = false;
    const handleUnload = () => {
      if (leaveBeaconSent) return;
      leaveBeaconSent = true;
      if (typeof navigator !== 'undefined' && typeof navigator.sendBeacon === 'function') {
        const blob = new Blob(
          [JSON.stringify({ peerId: myPeerId, peerToken: peerTokenRef.current })],
          { type: 'application/json' },
        );
        navigator.sendBeacon(`/api/public/live-meet/rooms/${encodeURIComponent(normalizedRoom)}/leave`, blob);
      }
    };
    window.addEventListener('beforeunload', handleUnload);
    window.addEventListener('pagehide', handleUnload);

    return () => {
      cancelled = true;
      window.clearInterval(intervalId);
      window.removeEventListener('beforeunload', handleUnload);
      window.removeEventListener('pagehide', handleUnload);
      for (const id of Array.from(peersMapRef.current.keys())) {
        closePeerConnection(id);
      }
      if (!leaveBeaconSent) {
        leaveBeaconSent = true;
        fetch(`/api/public/live-meet/rooms/${encodeURIComponent(normalizedRoom)}/leave`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'same-origin',
          body: JSON.stringify({ peerId: myPeerId, peerToken: peerTokenRef.current }),
          keepalive: true,
        }).catch(() => {});
      }
      peerTokenRef.current = '';
    };
  }, [enabled, normalizedRoom, closePeerConnection, getOrCreatePeerConnection, createOfferForPeer, sendSignal, syncTracksToPeerConnection]);

  const sendRoomChat = useCallback(
    async (text: string) => {
      if (!normalizedRoom || !text.trim()) return;
      try {
        const res = await fetch(`/api/public/live-meet/rooms/${encodeURIComponent(normalizedRoom)}/chat`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'same-origin',
          body: JSON.stringify({
            peerId: peerIdRef.current,
            peerToken: peerTokenRef.current,
            sender: statusRef.current.role === 'host' ? `${statusRef.current.name} (Host)` : statusRef.current.name,
            text: text.trim(),
          }),
        });
        if (!res.ok) return;
        const data = (await res.json()) as { message?: LiveMeetChatMessage };
        if (data.message) {
          const msg = data.message;
          setChatMessages((prev) => (prev.some((m) => m.id === msg.id) ? prev : [...prev, msg]));
          if (msg.ts && msg.ts > lastChatTsRef.current) lastChatTsRef.current = msg.ts;
        }
      } catch {
        // ignore
      }
    },
    [normalizedRoom],
  );

  const moderateRoom = useCallback(
    async (action: LiveMeetModerationAction, targetPeerId?: string): Promise<boolean> => {
      if (!normalizedRoom || statusRef.current.role !== 'host') return false;
      try {
        const res = await fetch(`/api/public/live-meet/rooms/${encodeURIComponent(normalizedRoom)}/moderate`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'same-origin',
          body: JSON.stringify({
            hostPeerId: peerIdRef.current,
            peerToken: peerTokenRef.current,
            action,
            ...(targetPeerId ? { targetPeerId } : {}),
          }),
        });
        if (!res.ok) return false;
        const data = (await res.json().catch(() => ({}))) as {
          locked?: boolean;
          waitingRoomEnabled?: boolean;
          waitingPeers?: LiveMeetWaitingPeer[];
        };
        if (typeof data.locked === 'boolean') setRoomLocked(data.locked);
        if (typeof data.waitingRoomEnabled === 'boolean') setWaitingRoomEnabled(data.waitingRoomEnabled);
        if (Array.isArray(data.waitingPeers)) setWaitingPeers(data.waitingPeers);
        if (action === 'kick' && targetPeerId) {
          closePeerConnection(targetPeerId);
          setRemotePeers((prev) => prev.filter((p) => p.peerId !== targetPeerId));
        }
        return true;
      } catch {
        return false;
      }
    },
    [normalizedRoom, closePeerConnection],
  );

  const sendPollAction = useCallback(
    async (payload: {
      action: 'create' | 'vote' | 'close';
      question?: string;
      options?: string[];
      pollId?: string;
      optionIndex?: number;
    }): Promise<boolean> => {
      if (!normalizedRoom) return false;
      try {
        const res = await fetch(`/api/public/live-meet/rooms/${encodeURIComponent(normalizedRoom)}/polls`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'same-origin',
          body: JSON.stringify({ peerId: peerIdRef.current, peerToken: peerTokenRef.current, ...payload }),
        });
        if (!res.ok) return false;
        const data = (await res.json().catch(() => ({}))) as { polls?: LiveMeetPoll[] };
        if (Array.isArray(data.polls)) setPolls(data.polls);
        return true;
      } catch {
        return false;
      }
    },
    [normalizedRoom],
  );

  const sendWhiteboardAction = useCallback(
    async (payload: {
      action: 'stroke' | 'undo' | 'clear';
      stroke?: { color: string; width: number; points: Array<{ x: number; y: number }> };
    }): Promise<boolean> => {
      if (!normalizedRoom) return false;
      try {
        const res = await fetch(`/api/public/live-meet/rooms/${encodeURIComponent(normalizedRoom)}/whiteboard`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'same-origin',
          body: JSON.stringify({ peerId: peerIdRef.current, peerToken: peerTokenRef.current, ...payload }),
        });
        if (!res.ok) return false;
        const data = (await res.json().catch(() => ({}))) as { whiteboard?: LiveMeetWhiteboardStroke[] };
        if (Array.isArray(data.whiteboard)) setWhiteboardStrokes(data.whiteboard);
        return true;
      } catch {
        return false;
      }
    },
    [normalizedRoom],
  );

  return {
    peerId: peerIdRef.current,
    remotePeers,
    chatMessages,
    roomConnected,
    roomLocked,
    waitingRoomEnabled,
    waitingPeers,
    waitingForHost,
    polls,
    whiteboardStrokes,
    networkQuality,
    networkRttMs,
    hasTurn,
    sendRoomChat,
    moderateRoom,
    sendPollAction,
    sendWhiteboardAction,
  };
}
