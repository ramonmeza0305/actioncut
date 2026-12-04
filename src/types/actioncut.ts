export type AppView = 'recorder' | 'library' | 'settings';

export type CameraSourceMode = 'hardware' | 'simulator';

export interface RecorderConfig {
  episodeDurationSec: number; // Default 20, range 5..120
  continuousMode: boolean; // Auto-rollover episodes
  autoTrimEnabled: boolean; // Automatically remove idle segments inside each episode
  motionThreshold: number; // 0..100 sensitivity threshold (default 18)
  preRollMs: number; // Keep ms before motion burst starts (default 1500)
  postRollMs: number; // Keep ms after motion burst ends (default 2000)
  minEpisodeActionSec: number; // Discard entire episode if active time < this (default 1.2)
  audioEnabled: boolean;
  sportTag: string;
  selectedDeviceId: string;
  sourceMode: CameraSourceMode;
}

export interface MotionSample {
  timestampMs: number;
  intensity: number; // 0..100
  isActive: boolean;
}

export interface MotionFrameResult {
  intensity: number; // 0..100
  gridScores: number[]; // 8x5 = 40 cells (0..100)
  activeCells: number;
}

export interface ActionSegment {
  startMs: number;
  endMs: number;
}

export type ClipSyncStatus = 'synced' | 'local-only' | 'error';

export interface SavedClipRecord {
  id: string;
  dateKey: string; // YYYY-MM-DD
  createdAt: number;
  fileName: string;
  sportTag: string;
  originalDurationMs: number;
  finalDurationMs: number;
  trimmedIdleMs: number;
  trimPercentage: number;
  peakMotion: number;
  avgMotion: number;
  keptSegments: ActionSegment[];
  motionTimeline: MotionSample[];
  blob: Blob;
  mimeType: string;
  sizeBytes: number;
  thumbnailDataUrl: string;
  syncStatus: ClipSyncStatus;
  folderName?: string;
}

export type JobStatus =
  | 'queued'
  | 'trimming'
  | 'saving'
  | 'completed'
  | 'discarded'
  | 'error';

export interface ProcessingJob {
  id: string;
  episodeNumber: number;
  createdAt: number;
  originalDurationMs: number;
  finalDurationMs?: number;
  trimPercentage?: number;
  status: JobStatus;
  progress: number;
  detail: string;
  savedClipId?: string;
}

export interface FolderConnectionState {
  supported: boolean;
  connected: boolean;
  folderName: string | null;
  permissionState: 'granted' | 'prompt' | 'denied' | 'unsupported';
  errorMessage: string | null;
}

export interface DateFolderSummary {
  dateKey: string;
  clipCount: number;
  totalFinalDurationMs: number;
  totalSavedIdleMs: number;
  totalSizeBytes: number;
  syncedCount: number;
}
