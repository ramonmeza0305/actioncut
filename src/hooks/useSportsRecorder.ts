import { useCallback, useEffect, useRef, useState } from 'react';
import { computeActiveSegments, MotionAnalyzer } from '../services/motionEngine';
import { SportsFieldSimulator } from '../services/sportsSimulator';
import {
  checkDirectoryPermission,
  clearStoredDirectoryHandle,
  deleteClipFromDB,
  deleteClipsByDateFromDB,
  formatClipFileName,
  formatDateKey,
  getAllClipsFromDB,
  getSetting,
  getStoredDirectoryHandle,
  isFileSystemAccessSupported,
  pickLocalDestinationFolder,
  saveClipToDB,
  saveSetting,
  writeClipToLocalFolder,
} from '../services/storageService';
import { getSupportedRecorderMimeType, trimVideoSegments } from '../services/videoTrimmer';
import type {
  FolderConnectionState,
  MotionSample,
  ProcessingJob,
  RecorderConfig,
  SavedClipRecord,
} from '../types/actioncut';

const CONFIG_STORAGE_KEY = 'recorderConfig';

const DEFAULT_CONFIG: RecorderConfig = {
  episodeDurationSec: 20,
  continuousMode: true,
  autoTrimEnabled: true,
  motionThreshold: 18,
  preRollMs: 1500,
  postRollMs: 2000,
  minEpisodeActionSec: 1.2,
  audioEnabled: true,
  sportTag: 'Fútbol',
  selectedDeviceId: '',
  sourceMode: 'hardware',
};

interface QueuedEpisode {
  jobId: string;
  episodeNumber: number;
  createdAt: number;
  rawBlob: Blob;
  durationMs: number;
  samples: MotionSample[];
  configSnapshot: RecorderConfig;
}

export function useSportsRecorder() {
  const [config, setConfig] = useState<RecorderConfig>(DEFAULT_CONFIG);
  const [configLoaded, setConfigLoaded] = useState(false);

  const [stream, setStream] = useState<MediaStream | null>(null);
  const [cameraDevices, setCameraDevices] = useState<MediaDeviceInfo[]>([]);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [cameraLoading, setCameraLoading] = useState(true);

  const [isRecording, setIsRecording] = useState(false);
  const [currentEpisodeNum, setCurrentEpisodeNum] = useState(1);
  const [episodeElapsedMs, setEpisodeElapsedMs] = useState(0);

  const [liveMotionIntensity, setLiveMotionIntensity] = useState(0);
  const [liveGridScores, setLiveGridScores] = useState<number[]>(() => new Array(40).fill(0));
  const [liveSamplesPreview, setLiveSamplesPreview] = useState<number[]>([]);

  const [jobs, setJobs] = useState<ProcessingJob[]>([]);
  const [clips, setClips] = useState<SavedClipRecord[]>([]);
  const [clipsLoading, setClipsLoading] = useState(true);

  const [folderState, setFolderState] = useState<FolderConnectionState>({
    supported: isFileSystemAccessSupported(),
    connected: false,
    folderName: null,
    permissionState: isFileSystemAccessSupported() ? 'prompt' : 'unsupported',
    errorMessage: null,
  });

  const folderHandleRef = useRef<FileSystemDirectoryHandle | null>(null);
  const simulatorRef = useRef<SportsFieldSimulator | null>(null);
  const analysisVideoRef = useRef<HTMLVideoElement | null>(null);
  const motionAnalyzerRef = useRef<MotionAnalyzer | null>(null);

  const activeRecorderRef = useRef<MediaRecorder | null>(null);
  const activeChunksRef = useRef<BlobPart[]>([]);
  const episodeStartPerfRef = useRef<number>(0);
  const episodeCreatedAtRef = useRef<number>(0);
  const episodeSamplesRef = useRef<MotionSample[]>([]);
  const episodeCounterRef = useRef<number>(1);
  const isRecordingRef = useRef<boolean>(false);
  const configRef = useRef<RecorderConfig>(DEFAULT_CONFIG);
  const streamRef = useRef<MediaStream | null>(null);

  const queueRef = useRef<QueuedEpisode[]>([]);
  const isProcessingQueueRef = useRef<boolean>(false);

  useEffect(() => {
    configRef.current = config;
  }, [config]);

  useEffect(() => {
    streamRef.current = stream;
  }, [stream]);

  // Initial load of persisted settings, folder handle, and clips from IndexedDB
  useEffect(() => {
    let mounted = true;
    async function hydrate() {
      try {
        const [savedCfg, savedClips, savedHandle] = await Promise.all([
          getSetting<Partial<RecorderConfig>>(CONFIG_STORAGE_KEY),
          getAllClipsFromDB(),
          getStoredDirectoryHandle(),
        ]);

        if (!mounted) return;

        if (savedCfg) {
          setConfig((prev) => ({ ...prev, ...savedCfg }));
        }
        setConfigLoaded(true);

        setClips(savedClips);
        setClipsLoading(false);

        if (savedHandle) {
          folderHandleRef.current = savedHandle;
          try {
            const perm = await checkDirectoryPermission(savedHandle, false);
            if (!mounted) return;
            setFolderState({
              supported: isFileSystemAccessSupported(),
              connected: true,
              folderName: savedHandle.name,
              permissionState: perm,
              errorMessage: null,
            });
          } catch {
            if (!mounted) return;
            setFolderState({
              supported: isFileSystemAccessSupported(),
              connected: true,
              folderName: savedHandle.name,
              permissionState: 'prompt',
              errorMessage: null,
            });
          }
        }
      } catch {
        if (mounted) {
          setConfigLoaded(true);
          setClipsLoading(false);
        }
      }
    }
    hydrate();
    return () => {
      mounted = false;
    };
  }, []);

  // Persist config changes
  const updateConfig = useCallback((patch: Partial<RecorderConfig>) => {
    setConfig((prev) => {
      const next = { ...prev, ...patch };
      saveSetting(CONFIG_STORAGE_KEY, next).catch(() => {});
      return next;
    });
  }, []);

  // Refresh available video input devices
  const refreshDevices = useCallback(async () => {
    if (!navigator.mediaDevices?.enumerateDevices) return;
    try {
      const all = await navigator.mediaDevices.enumerateDevices();
      const videoInputs = all.filter((d) => d.kind === 'videoinput');
      setCameraDevices(videoInputs);
    } catch {
      // Ignore enumerate failure
    }
  }, []);

  // Start / switch camera or simulator stream
  const startCameraStream = useCallback(
    async (mode: RecorderConfig['sourceMode'], deviceId: string, audio: boolean) => {
      setCameraLoading(true);
      setCameraError(null);

      // Clean up previous stream
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
      }
      if (simulatorRef.current) {
        simulatorRef.current.stop();
        simulatorRef.current = null;
      }

      if (mode === 'simulator') {
        try {
          const sim = new SportsFieldSimulator();
          simulatorRef.current = sim;
          const simStream = sim.start();
          setStream(simStream);
          setCameraLoading(false);
          return;
        } catch (err) {
          setCameraError(
            err instanceof Error ? err.message : 'No se pudo iniciar la cancha simulada.'
          );
          setCameraLoading(false);
          return;
        }
      }

      if (!navigator.mediaDevices?.getUserMedia) {
        setCameraError(
          'Tu navegador no permite acceso directo a la cámara en este contexto.'
        );
        setCameraLoading(false);
        return;
      }

      try {
        const videoConstraints: MediaTrackConstraints = deviceId
          ? {
              deviceId: { exact: deviceId },
              width: { ideal: 1280 },
              height: { ideal: 720 },
            }
          : {
              facingMode: { ideal: 'environment' },
              width: { ideal: 1280 },
              height: { ideal: 720 },
            };

        const mediaStream = await navigator.mediaDevices.getUserMedia({
          video: videoConstraints,
          audio,
        });

        setStream(mediaStream);
        await refreshDevices();
      } catch (err) {
        // Retry without audio if microphone permission failed
        if (audio) {
          try {
            const fallbackStream = await navigator.mediaDevices.getUserMedia({
              video: deviceId
                ? { deviceId: { exact: deviceId } }
                : { facingMode: { ideal: 'environment' } },
              audio: false,
            });
            setStream(fallbackStream);
            await refreshDevices();
            setCameraLoading(false);
            return;
          } catch {
            // Fall through to hardware error
          }
        }
        const msg =
          err instanceof Error && err.name === 'NotAllowedError'
            ? 'Permiso de cámara denegado. Habilita la cámara en tu navegador o prueba con la cancha simulada.'
            : 'No se detectó una cámara disponible. Conecta una cámara o usa la cancha simulada para probar.';
        setCameraError(msg);
      } finally {
        setCameraLoading(false);
      }
    },
    [refreshDevices]
  );

  useEffect(() => {
    if (!configLoaded) return;
    startCameraStream(config.sourceMode, config.selectedDeviceId, config.audioEnabled);
  }, [
    configLoaded,
    config.sourceMode,
    config.selectedDeviceId,
    config.audioEnabled,
    startCameraStream,
  ]);

  // Attach stream to offscreen analysis <video> so motion engine always runs
  useEffect(() => {
    if (!stream) return;
    const video = document.createElement('video');
    video.muted = true;
    video.playsInline = true;
    video.srcObject = stream;
    video.play().catch(() => {});
    analysisVideoRef.current = video;

    if (!motionAnalyzerRef.current) {
      motionAnalyzerRef.current = new MotionAnalyzer();
    } else {
      motionAnalyzerRef.current.reset();
    }

    const timer = window.setInterval(() => {
      const v = analysisVideoRef.current;
      const analyzer = motionAnalyzerRef.current;
      if (!v || !analyzer) return;

      const result = analyzer.analyzeFrame(v);
      setLiveMotionIntensity(result.intensity);
      setLiveGridScores(result.gridScores);
      setLiveSamplesPreview((prev) => [...prev.slice(-44), result.intensity]);

      if (isRecordingRef.current) {
        const ts = Math.max(0, Math.round(performance.now() - episodeStartPerfRef.current));
        const threshold = configRef.current.motionThreshold;
        episodeSamplesRef.current.push({
          timestampMs: ts,
          intensity: result.intensity,
          isActive: result.intensity >= threshold,
        });
      }
    }, 160);

    return () => {
      clearInterval(timer);
      video.pause();
      video.srcObject = null;
      analysisVideoRef.current = null;
    };
  }, [stream]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
      }
      if (simulatorRef.current) {
        simulatorRef.current.stop();
      }
    };
  }, []);

  const updateJob = useCallback((jobId: string, patch: Partial<ProcessingJob>) => {
    setJobs((prev) => prev.map((j) => (j.id === jobId ? { ...j, ...patch } : j)));
  }, []);

  // Sequential background queue processor for trimming and saving episodes
  const processNextInQueue = useCallback(async () => {
    if (isProcessingQueueRef.current) return;
    const nextItem = queueRef.current.shift();
    if (!nextItem) return;

    isProcessingQueueRef.current = true;
    const { jobId, createdAt, rawBlob, durationMs, samples, configSnapshot } = nextItem;

    try {
      updateJob(jobId, {
        status: 'trimming',
        progress: 10,
        detail: 'Analizando segmentos de acción...',
      });

      const segResult = computeActiveSegments(samples, durationMs, {
        motionThreshold: configSnapshot.motionThreshold,
        preRollMs: configSnapshot.preRollMs,
        postRollMs: configSnapshot.postRollMs,
        autoTrimEnabled: configSnapshot.autoTrimEnabled,
      });

      const minMs = configSnapshot.minEpisodeActionSec * 1000;
      if (configSnapshot.autoTrimEnabled && segResult.totalActiveMs < minMs) {
        updateJob(jobId, {
          status: 'discarded',
          progress: 100,
          detail: 'Descartado · Sin acción por encima del umbral',
        });
        isProcessingQueueRef.current = false;
        processNextInQueue();
        return;
      }

      // Find peak motion timestamp for thumbnail
      let peakTs = Math.round(durationMs / 2);
      let maxVal = -1;
      for (const s of samples) {
        if (s.intensity > maxVal) {
          maxVal = s.intensity;
          peakTs = s.timestampMs;
        }
      }

      const trimmed = await trimVideoSegments(
        rawBlob,
        segResult.keptSegments,
        durationMs,
        peakTs,
        (pct) => {
          updateJob(jobId, {
            status: 'trimming',
            progress: Math.max(15, Math.min(90, pct)),
            detail:
              segResult.trimPercentage >= 10
                ? `Eliminando ${Math.round(segResult.trimmedIdleMs / 1000)} s sin acción...`
                : 'Conservando episodio completo...',
          });
        }
      );

      updateJob(jobId, {
        status: 'saving',
        progress: 94,
        detail: 'Guardando en biblioteca y carpeta...',
      });

      const dateKey = formatDateKey(createdAt);
      const fileName = formatClipFileName(createdAt, trimmed.mimeType);
      const clipId = `clip_${createdAt}_${Math.random().toString(36).slice(2, 7)}`;

      const finalDurationMs = trimmed.finalDurationMs;
      const trimmedIdleMs = Math.max(0, durationMs - finalDurationMs);
      const trimPercentage =
        durationMs > 0 ? Math.round((trimmedIdleMs / durationMs) * 100) : 0;

      const clipRecord: SavedClipRecord = {
        id: clipId,
        dateKey,
        createdAt,
        fileName,
        sportTag: configSnapshot.sportTag.trim() || 'Deporte',
        originalDurationMs: durationMs,
        finalDurationMs,
        trimmedIdleMs,
        trimPercentage,
        peakMotion: segResult.peakMotion,
        avgMotion: segResult.avgMotion,
        keptSegments: segResult.keptSegments,
        motionTimeline: samples,
        blob: trimmed.blob,
        mimeType: trimmed.mimeType,
        sizeBytes: trimmed.blob.size,
        thumbnailDataUrl: trimmed.thumbnailDataUrl,
        syncStatus: 'local-only',
      };

      if (folderHandleRef.current) {
        const wrote = await writeClipToLocalFolder(folderHandleRef.current, clipRecord);
        if (wrote) {
          clipRecord.syncStatus = 'synced';
          clipRecord.folderName = folderHandleRef.current.name;
        }
      }

      await saveClipToDB(clipRecord);
      setClips((prev) => [clipRecord, ...prev]);

      updateJob(jobId, {
        status: 'completed',
        progress: 100,
        finalDurationMs,
        trimPercentage,
        savedClipId: clipId,
        detail:
          trimPercentage > 5
            ? `Guardado ${(finalDurationMs / 1000).toFixed(1)} s (${trimPercentage}% sin acción eliminado)`
            : `Guardado ${(finalDurationMs / 1000).toFixed(1)} s · Acción continua`,
      });
    } catch {
      updateJob(jobId, {
        status: 'error',
        progress: 100,
        detail: 'Error al procesar el episodio',
      });
    } finally {
      isProcessingQueueRef.current = false;
      processNextInQueue();
    }
  }, [updateJob]);

  // Launch a single MediaRecorder episode segment
  const startSingleEpisode = useCallback(
    (episodeNum: number) => {
      const activeStream = streamRef.current;
      if (!activeStream) return;

      const mimeType = getSupportedRecorderMimeType();
      let recorder: MediaRecorder;
      try {
        recorder = new MediaRecorder(
          activeStream,
          mimeType
            ? { mimeType, videoBitsPerSecond: 3_000_000 }
            : { videoBitsPerSecond: 3_000_000 }
        );
      } catch {
        recorder = new MediaRecorder(activeStream);
      }

      activeRecorderRef.current = recorder;
      activeChunksRef.current = [];
      episodeSamplesRef.current = [];
      episodeStartPerfRef.current = performance.now();
      episodeCreatedAtRef.current = Date.now();
      setCurrentEpisodeNum(episodeNum);
      setEpisodeElapsedMs(0);

      const snapshotConfig = { ...configRef.current };

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          activeChunksRef.current.push(ev.data);
        }
      };

      recorder.onstop = () => {
        const durationMs = Math.max(
          300,
          Math.round(performance.now() - episodeStartPerfRef.current)
        );
        const outType = recorder.mimeType || mimeType || 'video/webm';
        const rawBlob = new Blob(activeChunksRef.current, { type: outType });
        const capturedSamples = [...episodeSamplesRef.current];
        const createdAt = episodeCreatedAtRef.current;

        if (rawBlob.size > 512) {
          const jobId = `job_${createdAt}_${episodeNum}`;
          const newJob: ProcessingJob = {
            id: jobId,
            episodeNumber: episodeNum,
            createdAt,
            originalDurationMs: durationMs,
            status: 'queued',
            progress: 4,
            detail: 'En cola para recorte de acción...',
          };
          setJobs((prev) => [newJob, ...prev].slice(0, 12));

          queueRef.current.push({
            jobId,
            episodeNumber: episodeNum,
            createdAt,
            rawBlob,
            durationMs,
            samples: capturedSamples,
            configSnapshot: snapshotConfig,
          });
          processNextInQueue();
        }
      };

      recorder.start(250);
    },
    [processNextInQueue]
  );

  // Episode rollover timer while recording
  useEffect(() => {
    if (!isRecording) return;

    const timer = window.setInterval(() => {
      const elapsed = performance.now() - episodeStartPerfRef.current;
      setEpisodeElapsedMs(elapsed);

      const targetMs = configRef.current.episodeDurationSec * 1000;
      if (elapsed >= targetMs) {
        const rec = activeRecorderRef.current;
        if (rec && rec.state === 'recording') {
          rec.stop();
        }
        if (configRef.current.continuousMode && isRecordingRef.current) {
          episodeCounterRef.current += 1;
          startSingleEpisode(episodeCounterRef.current);
        } else {
          isRecordingRef.current = false;
          setIsRecording(false);
          setEpisodeElapsedMs(0);
        }
      }
    }, 100);

    return () => clearInterval(timer);
  }, [isRecording, startSingleEpisode]);

  const startRecording = useCallback(() => {
    if (!streamRef.current || isRecordingRef.current) return;
    isRecordingRef.current = true;
    setIsRecording(true);
    episodeCounterRef.current = 1;
    startSingleEpisode(1);
  }, [startSingleEpisode]);

  const stopRecording = useCallback(() => {
    isRecordingRef.current = false;
    setIsRecording(false);
    setEpisodeElapsedMs(0);
    const rec = activeRecorderRef.current;
    if (rec && rec.state !== 'inactive') {
      rec.stop();
    }
    activeRecorderRef.current = null;
  }, []);

  // Folder picker & sync helpers
  const pickFolder = useCallback(async () => {
    const result = await pickLocalDestinationFolder();
    if (result.handle) {
      folderHandleRef.current = result.handle;
    }
    setFolderState(result.state);
  }, []);

  const verifyOrRequestFolderPermission = useCallback(async () => {
    const handle = folderHandleRef.current;
    if (!handle) {
      await pickFolder();
      return;
    }
    try {
      const perm = await checkDirectoryPermission(handle, true);
      setFolderState((prev) => ({
        ...prev,
        permissionState: perm,
        errorMessage:
          perm === 'granted'
            ? null
            : 'Permiso de escritura pendiente. Haz clic para autorizar la carpeta.',
      }));
    } catch {
      await pickFolder();
    }
  }, [pickFolder]);

  const disconnectFolder = useCallback(async () => {
    folderHandleRef.current = null;
    await clearStoredDirectoryHandle();
    setFolderState({
      supported: isFileSystemAccessSupported(),
      connected: false,
      folderName: null,
      permissionState: isFileSystemAccessSupported() ? 'prompt' : 'unsupported',
      errorMessage: null,
    });
  }, []);

  const syncClipsToFolder = useCallback(
    async (targetClips: SavedClipRecord[]): Promise<number> => {
      let handle = folderHandleRef.current;
      if (!handle) {
        const res = await pickLocalDestinationFolder();
        handle = res.handle;
        folderHandleRef.current = res.handle;
        setFolderState(res.state);
      }
      if (!handle) return 0;

      const perm = await checkDirectoryPermission(handle, true);
      if (perm !== 'granted') {
        setFolderState((prev) => ({ ...prev, permissionState: perm }));
        return 0;
      }

      setFolderState((prev) => ({ ...prev, permissionState: 'granted', errorMessage: null }));

      let syncedCount = 0;
      const updatedMap = new Map<string, SavedClipRecord>();

      for (const clip of targetClips) {
        const ok = await writeClipToLocalFolder(handle, clip);
        if (ok) {
          syncedCount++;
          const updated: SavedClipRecord = {
            ...clip,
            syncStatus: 'synced',
            folderName: handle.name,
          };
          await saveClipToDB(updated);
          updatedMap.set(clip.id, updated);
        }
      }

      if (updatedMap.size > 0) {
        setClips((prev) => prev.map((c) => updatedMap.get(c.id) ?? c));
      }

      return syncedCount;
    },
    []
  );

  const removeClip = useCallback(async (clipId: string) => {
    await deleteClipFromDB(clipId);
    setClips((prev) => prev.filter((c) => c.id !== clipId));
  }, []);

  const removeDateClips = useCallback(async (dateKey: string) => {
    await deleteClipsByDateFromDB(dateKey);
    setClips((prev) => prev.filter((c) => c.dateKey !== dateKey));
  }, []);

  return {
    config,
    updateConfig,
    stream,
    cameraDevices,
    cameraError,
    cameraLoading,
    retryCamera: () =>
      startCameraStream(config.sourceMode, config.selectedDeviceId, config.audioEnabled),
    isRecording,
    currentEpisodeNum,
    episodeElapsedMs,
    startRecording,
    stopRecording,
    liveMotionIntensity,
    liveGridScores,
    liveSamplesPreview,
    jobs,
    clips,
    clipsLoading,
    folderState,
    pickFolder,
    verifyOrRequestFolderPermission,
    disconnectFolder,
    syncClipsToFolder,
    removeClip,
    removeDateClips,
  };
}
