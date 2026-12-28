export interface AcquireCameraOptions {
  width?: number;
  height?: number;
  frameRate?: number;
  deviceId?: string;
  audioDeviceId?: string;
  audio?: boolean;
  audioConstraints?: MediaTrackConstraints;
  allowVideoOnlyFallback?: boolean;
  allowAudioOnlyFallback?: boolean;
}

export interface AcquireCameraResult {
  stream: MediaStream;
  hasVideo: boolean;
  hasAudio: boolean;
  warning?: string;
}

export function formatMediaError(err: unknown): string {
  if (typeof navigator === 'undefined' || !navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    return 'Camera/Mic requires HTTPS (https://eltnoy.com) and a supported browser.';
  }

  const name = (err as { name?: string })?.name || '';
  const message = (err as { message?: string })?.message || '';

  if (name === 'NotAllowedError' || name === 'PermissionDeniedError' || name === 'PermissionDismissedError') {
    return 'Camera/Mic permission blocked. Click the lock/camera icon in your browser address bar, allow Camera & Mic, and try again.';
  }
  if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
    return 'No camera or microphone found on this device. Connect a webcam/mic or check your system privacy settings.';
  }
  if (name === 'NotReadableError' || name === 'TrackStartError' || name === 'SourceUnavailableError') {
    return 'Camera is already in use by another app or browser tab. Close other tabs/apps using the camera and retry.';
  }
  if (name === 'OverconstrainedError' || name === 'ConstraintNotSatisfiedError') {
    return 'Selected camera or resolution is not supported by this device. Please switch to default camera and retry.';
  }
  if (name === 'SecurityError') {
    return 'Camera access is blocked by browser security policy. Open the site over HTTPS (https://eltnoy.com).';
  }
  if (name === 'AbortError') {
    return 'Camera startup was interrupted. Please click Camera again.';
  }

  return message || 'Could not access camera or microphone. Please check browser permissions.';
}

export async function acquireCameraStream(opts: AcquireCameraOptions = {}): Promise<AcquireCameraResult> {
  if (typeof navigator === 'undefined' || !navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    throw new Error('Camera/Mic requires HTTPS (https://eltnoy.com) and a supported browser.');
  }

  const wantAudio = opts.audio !== false;
  const allowVideoOnly = opts.allowVideoOnlyFallback !== false;
  const allowAudioOnly = opts.allowAudioOnlyFallback === true;

  const videoPref: MediaTrackConstraints = {};
  if (opts.deviceId) {
    videoPref.deviceId = { ideal: opts.deviceId };
  } else {
    videoPref.facingMode = 'user';
  }
  if (opts.width) videoPref.width = { ideal: opts.width };
  if (opts.height) videoPref.height = { ideal: opts.height };
  if (opts.frameRate) videoPref.frameRate = { ideal: opts.frameRate, max: Math.max(30, opts.frameRate) };

  let audioPref: boolean | MediaTrackConstraints = false;
  if (wantAudio) {
    if (opts.audioDeviceId || opts.audioConstraints) {
      audioPref = {
        ...(opts.audioConstraints || {}),
        ...(opts.audioDeviceId ? { deviceId: { ideal: opts.audioDeviceId } } : {}),
      };
    } else {
      audioPref = true;
    }
  }

  let primaryError: unknown = null;

  // Attempt 1: Preferred constraints
  try {
    const stream = await navigator.mediaDevices.getUserMedia({
      video: Object.keys(videoPref).length > 0 ? videoPref : true,
      audio: audioPref,
    });
    return {
      stream,
      hasVideo: stream.getVideoTracks().length > 0,
      hasAudio: stream.getAudioTracks().length > 0,
    };
  } catch (err) {
    primaryError = err;
  }

  // Attempt 2: Basic relaxed constraints (drops deviceId/resolution/fps/echoCancellation)
  try {
    const stream = await navigator.mediaDevices.getUserMedia({
      video: true,
      audio: wantAudio,
    });
    return {
      stream,
      hasVideo: stream.getVideoTracks().length > 0,
      hasAudio: stream.getAudioTracks().length > 0,
    };
  } catch (err) {
    if (!primaryError) primaryError = err;
  }

  // Attempt 3: Video-only fallback (e.g., mic missing or blocked)
  if (wantAudio && allowVideoOnly) {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: true,
        audio: false,
      });
      return {
        stream,
        hasVideo: stream.getVideoTracks().length > 0,
        hasAudio: false,
        warning: 'Microphone unavailable — camera started without mic audio.',
      };
    } catch {
      // Fall through to audio-only fallback or throw
    }
  }

  // Attempt 4: Audio-only fallback (e.g., webcam busy or missing)
  if (wantAudio && allowAudioOnly) {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: false,
        audio: true,
      });
      return {
        stream,
        hasVideo: false,
        hasAudio: stream.getAudioTracks().length > 0,
        warning: 'Camera unavailable or in use — started with microphone audio only.',
      };
    } catch {
      // Throw primary error below
    }
  }

  throw primaryError || new Error('Could not access camera or microphone.');
}
