import type { ActionSegment } from '../types/actioncut';

export function getSupportedRecorderMimeType(): string {
  const candidates = [
    'video/webm;codecs=vp9,opus',
    'video/webm;codecs=vp8,opus',
    'video/webm;codecs=vp9',
    'video/webm;codecs=vp8',
    'video/webm',
    'video/mp4',
  ];

  for (const type of candidates) {
    if (typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(type)) {
      return type;
    }
  }
  return '';
}

function createVideoElementFromBlob(blob: Blob): { video: HTMLVideoElement; url: string } {
  const url = URL.createObjectURL(blob);
  const video = document.createElement('video');
  video.src = url;
  video.playsInline = true;
  video.preload = 'auto';
  video.crossOrigin = 'anonymous';
  return { video, url };
}

function waitForEvent(target: EventTarget, eventName: string, timeoutMs = 4000): Promise<void> {
  return new Promise((resolve) => {
    let settled = false;
    const done = () => {
      if (settled) return;
      settled = true;
      target.removeEventListener(eventName, done);
      clearTimeout(timer);
      resolve();
    };
    const timer = window.setTimeout(done, timeoutMs);
    target.addEventListener(eventName, done, { once: true });
  });
}

async function seekVideo(video: HTMLVideoElement, timeSec: number): Promise<void> {
  const safeTarget = Math.max(0, timeSec);
  if (Math.abs(video.currentTime - safeTarget) < 0.05 && video.readyState >= 2) {
    return;
  }
  const seekPromise = waitForEvent(video, 'seeked', 1500);
  video.currentTime = safeTarget;
  await seekPromise;
}

function captureCanvasThumbnail(video: HTMLVideoElement): string {
  const vw = video.videoWidth || 640;
  const vh = video.videoHeight || 360;
  const targetW = 480;
  const targetH = Math.max(180, Math.round((vh / vw) * targetW));
  const canvas = document.createElement('canvas');
  canvas.width = targetW;
  canvas.height = targetH;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';
  ctx.drawImage(video, 0, 0, targetW, targetH);
  try {
    return canvas.toDataURL('image/jpeg', 0.78);
  } catch {
    return '';
  }
}

export async function extractThumbnailFromBlob(
  blob: Blob,
  seekMs = 500
): Promise<string> {
  const { video, url } = createVideoElementFromBlob(blob);
  video.muted = true;
  try {
    await waitForEvent(video, 'loadeddata', 3500);
    await seekVideo(video, seekMs / 1000);
    return captureCanvasThumbnail(video);
  } catch {
    return '';
  } finally {
    video.pause();
    video.removeAttribute('src');
    URL.revokeObjectURL(url);
  }
}

export interface TrimVideoResult {
  blob: Blob;
  mimeType: string;
  finalDurationMs: number;
  thumbnailDataUrl: string;
  wasReencoded: boolean;
}

export async function trimVideoSegments(
  rawBlob: Blob,
  keptSegments: ActionSegment[],
  originalDurationMs: number,
  peakTimestampMs: number,
  onProgress?: (progressPct: number) => void
): Promise<TrimVideoResult> {
  const totalKeptMs = keptSegments.reduce((sum, s) => sum + (s.endMs - s.startMs), 0);
  const coverageRatio = originalDurationMs > 0 ? totalKeptMs / originalDurationMs : 1;

  // If 90%+ of the episode is active, keep the original blob losslessly
  if (coverageRatio >= 0.9 || keptSegments.length === 0) {
    onProgress?.(65);
    const thumb = await extractThumbnailFromBlob(rawBlob, peakTimestampMs);
    onProgress?.(100);
    return {
      blob: rawBlob,
      mimeType: rawBlob.type || 'video/webm',
      finalDurationMs: originalDurationMs,
      thumbnailDataUrl: thumb,
      wasReencoded: false,
    };
  }

  const { video, url } = createVideoElementFromBlob(rawBlob);
  // Keep video unmuted internally only if AudioContext routes it away from speakers
  video.muted = true;

  let audioCtx: AudioContext | null = null;
  let audioDest: MediaStreamAudioDestinationNode | null = null;

  try {
    await waitForEvent(video, 'loadeddata', 4500);

    const vw = video.videoWidth || 960;
    const vh = video.videoHeight || 540;
    // Cap trim encode resolution at 1280px wide for snappy sideline background processing
    const maxW = 1280;
    const scale = vw > maxW ? maxW / vw : 1;
    const outW = Math.round(vw * scale);
    const outH = Math.round(vh * scale);

    const canvas = document.createElement('canvas');
    canvas.width = outW;
    canvas.height = outH;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('No se pudo crear el canvas de recorte.');
    }

    const canvasStream = canvas.captureStream(30);
    const combinedTracks: MediaStreamTrack[] = [...canvasStream.getVideoTracks()];

    // Attempt silent audio pass-through via Web Audio API
    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        audioCtx = new AudioCtx();
        const source = audioCtx.createMediaElementSource(video);
        audioDest = audioCtx.createMediaStreamDestination();
        source.connect(audioDest);
        // Note: NOT connected to audioCtx.destination so no sound leaks out speakers
        const audioTracks = audioDest.stream.getAudioTracks();
        if (audioTracks.length > 0) {
          video.muted = false;
          combinedTracks.push(...audioTracks);
        }
      }
    } catch {
      video.muted = true;
    }

    const outputStream = new MediaStream(combinedTracks);
    const mimeType = getSupportedRecorderMimeType();
    const recorder = new MediaRecorder(
      outputStream,
      mimeType
        ? { mimeType, videoBitsPerSecond: 2_800_000 }
        : { videoBitsPerSecond: 2_800_000 }
    );

    const chunks: BlobPart[] = [];
    recorder.ondataavailable = (ev) => {
      if (ev.data && ev.data.size > 0) {
        chunks.push(ev.data);
      }
    };

    const stoppedPromise = new Promise<void>((resolve) => {
      recorder.onstop = () => resolve();
    });

    let thumbnailDataUrl = '';
    let processedMs = 0;
    let rafHandle: number | null = null;
    let isDrawing = false;

    const drawFrame = () => {
      if (!isDrawing) return;
      if (video.readyState >= 2) {
        ctx.drawImage(video, 0, 0, outW, outH);
      }
      rafHandle = requestAnimationFrame(drawFrame);
    };

    // Start recorder in paused or immediate state for first segment
    await seekVideo(video, keptSegments[0].startMs / 1000);
    ctx.drawImage(video, 0, 0, outW, outH);
    thumbnailDataUrl = captureCanvasThumbnail(video);

    recorder.start(250);

    for (let i = 0; i < keptSegments.length; i++) {
      const seg = keptSegments[i];
      const segStartSec = seg.startMs / 1000;
      const segEndSec = seg.endMs / 1000;
      const segDurationMs = Math.max(200, seg.endMs - seg.startMs);

      if (i > 0) {
        if (recorder.state === 'recording') {
          recorder.pause();
        }
        await seekVideo(video, segStartSec);
        if (recorder.state === 'paused') {
          recorder.resume();
        }
      }

      isDrawing = true;
      drawFrame();

      try {
        await video.play();
      } catch {
        // Ignore play rejection and rely on timed fallback if needed
      }

      const segStartedAt = performance.now();
      await new Promise<void>((resolve) => {
        const checkInterval = window.setInterval(() => {
          const wallElapsed = performance.now() - segStartedAt;
          const currentPct = Math.min(
            98,
            Math.round(((processedMs + Math.min(wallElapsed, segDurationMs)) / totalKeptMs) * 100)
          );
          onProgress?.(currentPct);

          // Capture thumbnail near peak motion if within this segment
          if (
            peakTimestampMs >= seg.startMs &&
            peakTimestampMs <= seg.endMs &&
            video.currentTime * 1000 >= peakTimestampMs - 200
          ) {
            const peakThumb = captureCanvasThumbnail(video);
            if (peakThumb) thumbnailDataUrl = peakThumb;
          }

          if (
            video.currentTime >= segEndSec ||
            video.ended ||
            wallElapsed >= segDurationMs + 450
          ) {
            clearInterval(checkInterval);
            resolve();
          }
        }, 60);
      });

      video.pause();
      isDrawing = false;
      if (rafHandle !== null) {
        cancelAnimationFrame(rafHandle);
        rafHandle = null;
      }
      processedMs += segDurationMs;
    }

    if (recorder.state !== 'inactive') {
      recorder.stop();
    }
    await stoppedPromise;

    onProgress?.(100);
    const outMime = mimeType || recorder.mimeType || 'video/webm';
    const trimmedBlob = new Blob(chunks, { type: outMime });

    // Safety check: if trimmed output failed/empty, return rawBlob
    if (trimmedBlob.size < 1024) {
      return {
        blob: rawBlob,
        mimeType: rawBlob.type || 'video/webm',
        finalDurationMs: originalDurationMs,
        thumbnailDataUrl,
        wasReencoded: false,
      };
    }

    return {
      blob: trimmedBlob,
      mimeType: outMime,
      finalDurationMs: totalKeptMs,
      thumbnailDataUrl,
      wasReencoded: true,
    };
  } finally {
    video.pause();
    video.removeAttribute('src');
    URL.revokeObjectURL(url);
    if (audioCtx) {
      audioCtx.close().catch(() => {});
    }
  }
}
