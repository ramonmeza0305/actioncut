import type { ActionSegment, MotionFrameResult, MotionSample } from '../types/actioncut';

const SAMPLE_WIDTH = 160;
const SAMPLE_HEIGHT = 90;
const GRID_COLS = 8;
const GRID_ROWS = 5;

export class MotionAnalyzer {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private prevLuma: Float32Array | null = null;
  private smoothedIntensity = 0;

  constructor() {
    this.canvas = document.createElement('canvas');
    this.canvas.width = SAMPLE_WIDTH;
    this.canvas.height = SAMPLE_HEIGHT;
    const context = this.canvas.getContext('2d', { willReadFrequently: true });
    if (!context) {
      throw new Error('No se pudo inicializar el contexto 2D para análisis de movimiento.');
    }
    this.ctx = context;
  }

  public reset(): void {
    this.prevLuma = null;
    this.smoothedIntensity = 0;
  }

  public analyzeFrame(video: HTMLVideoElement): MotionFrameResult {
    if (video.readyState < 2 || video.videoWidth === 0 || video.videoHeight === 0) {
      return {
        intensity: 0,
        gridScores: new Array(GRID_COLS * GRID_ROWS).fill(0),
        activeCells: 0,
      };
    }

    this.ctx.drawImage(video, 0, 0, SAMPLE_WIDTH, SAMPLE_HEIGHT);
    const frame = this.ctx.getImageData(0, 0, SAMPLE_WIDTH, SAMPLE_HEIGHT);
    const data = frame.data;
    const totalPixels = SAMPLE_WIDTH * SAMPLE_HEIGHT;
    const currLuma = new Float32Array(totalPixels);

    let meanDelta = 0;
    for (let i = 0; i < totalPixels; i++) {
      const idx = i * 4;
      const y = 0.299 * data[idx] + 0.587 * data[idx + 1] + 0.114 * data[idx + 2];
      currLuma[i] = y;
      if (this.prevLuma) {
        meanDelta += currLuma[i] - this.prevLuma[i];
      }
    }

    if (!this.prevLuma) {
      this.prevLuma = currLuma;
      return {
        intensity: 0,
        gridScores: new Array(GRID_COLS * GRID_ROWS).fill(0),
        activeCells: 0,
      };
    }

    // Compensate global brightness shifts (e.g., auto-exposure or passing cloud)
    const globalShift = meanDelta / totalPixels;

    const cellWidth = SAMPLE_WIDTH / GRID_COLS;
    const cellHeight = SAMPLE_HEIGHT / GRID_ROWS;
    const gridSums = new Float32Array(GRID_COLS * GRID_ROWS);
    const gridCounts = new Uint16Array(GRID_COLS * GRID_ROWS);

    let changedPixels = 0;
    let totalMagnitude = 0;

    for (let y = 0; y < SAMPLE_HEIGHT; y++) {
      const row = Math.min(GRID_ROWS - 1, Math.floor(y / cellHeight));
      for (let x = 0; x < SAMPLE_WIDTH; x++) {
        const col = Math.min(GRID_COLS - 1, Math.floor(x / cellWidth));
        const pIdx = y * SAMPLE_WIDTH + x;
        const rawDiff = Math.abs(currLuma[pIdx] - this.prevLuma[pIdx] - globalShift);

        // Ignore subtle sensor compression noise below 14 luma units
        const effectiveDiff = rawDiff > 14 ? rawDiff - 14 : 0;
        if (effectiveDiff > 0) {
          changedPixels++;
          totalMagnitude += effectiveDiff;
        }

        const cellIdx = row * GRID_COLS + col;
        gridSums[cellIdx] += effectiveDiff;
        gridCounts[cellIdx]++;
      }
    }

    this.prevLuma = currLuma;

    const gridScores: number[] = [];
    let activeCells = 0;
    let maxCellScore = 0;

    for (let c = 0; c < GRID_COLS * GRID_ROWS; c++) {
      const avgCellDiff = gridCounts[c] > 0 ? gridSums[c] / gridCounts[c] : 0;
      const cellScore = Math.min(100, Math.round(avgCellDiff * 6.5));
      gridScores.push(cellScore);
      if (cellScore > maxCellScore) {
        maxCellScore = cellScore;
      }
      if (cellScore >= 16) {
        activeCells++;
      }
    }

    // Combine global motion area with localized peak sports action (ball/player sprint)
    const areaRatio = changedPixels / totalPixels;
    const avgMag = totalMagnitude / totalPixels;
    const rawIntensity = Math.min(
      100,
      areaRatio * 240 + avgMag * 5.2 + maxCellScore * 0.38
    );

    // Asymmetric smoothing: rises quickly on sudden plays, decays smoothly
    if (rawIntensity > this.smoothedIntensity) {
      this.smoothedIntensity = this.smoothedIntensity * 0.35 + rawIntensity * 0.65;
    } else {
      this.smoothedIntensity = this.smoothedIntensity * 0.72 + rawIntensity * 0.28;
    }

    return {
      intensity: Math.round(Math.min(100, Math.max(0, this.smoothedIntensity))),
      gridScores,
      activeCells,
    };
  }
}

export interface SegmentComputationResult {
  keptSegments: ActionSegment[];
  totalActiveMs: number;
  trimmedIdleMs: number;
  trimPercentage: number;
  peakMotion: number;
  avgMotion: number;
}

export function computeActiveSegments(
  samples: MotionSample[],
  totalDurationMs: number,
  options: {
    motionThreshold: number;
    preRollMs: number;
    postRollMs: number;
    autoTrimEnabled: boolean;
  }
): SegmentComputationResult {
  if (samples.length === 0 || totalDurationMs <= 0) {
    return {
      keptSegments: [{ startMs: 0, endMs: Math.max(0, totalDurationMs) }],
      totalActiveMs: Math.max(0, totalDurationMs),
      trimmedIdleMs: 0,
      trimPercentage: 0,
      peakMotion: 0,
      avgMotion: 0,
    };
  }

  let peakMotion = 0;
  let sumMotion = 0;
  for (const s of samples) {
    if (s.intensity > peakMotion) peakMotion = s.intensity;
    sumMotion += s.intensity;
  }
  const avgMotion = Math.round(sumMotion / samples.length);

  if (!options.autoTrimEnabled) {
    return {
      keptSegments: [{ startMs: 0, endMs: totalDurationMs }],
      totalActiveMs: totalDurationMs,
      trimmedIdleMs: 0,
      trimPercentage: 0,
      peakMotion,
      avgMotion,
    };
  }

  // Group contiguous active samples into raw bursts first to filter out 1-frame noise spikes
  const rawBursts: ActionSegment[] = [];
  let burstStart: number | null = null;
  let lastActiveTs = 0;

  for (const sample of samples) {
    const isHit = sample.intensity >= options.motionThreshold;
    if (isHit) {
      if (burstStart === null) {
        burstStart = sample.timestampMs;
      }
      lastActiveTs = sample.timestampMs;
    } else if (burstStart !== null) {
      // Allow brief dip of 350ms inside a single burst
      if (sample.timestampMs - lastActiveTs > 350) {
        rawBursts.push({ startMs: burstStart, endMs: lastActiveTs + 150 });
        burstStart = null;
      }
    }
  }

  if (burstStart !== null) {
    rawBursts.push({ startMs: burstStart, endMs: Math.min(totalDurationMs, lastActiveTs + 150) });
  }

  // Filter bursts that lasted at least 250ms (or if peak was strong)
  const validBursts = rawBursts.filter((b) => b.endMs - b.startMs >= 250);

  if (validBursts.length === 0) {
    return {
      keptSegments: [],
      totalActiveMs: 0,
      trimmedIdleMs: totalDurationMs,
      trimPercentage: 100,
      peakMotion,
      avgMotion,
    };
  }

  // Expand each valid burst with pre-roll and post-roll action buffers
  const padded = validBursts.map((b) => ({
    startMs: Math.max(0, b.startMs - options.preRollMs),
    endMs: Math.min(totalDurationMs, b.endMs + options.postRollMs),
  }));

  // Merge overlapping or very close segments (< 900ms gap) for smooth playback
  const merged: ActionSegment[] = [];
  for (const seg of padded) {
    const prev = merged[merged.length - 1];
    if (!prev) {
      merged.push({ ...seg });
    } else if (seg.startMs - prev.endMs <= 900) {
      prev.endMs = Math.max(prev.endMs, seg.endMs);
    } else {
      merged.push({ ...seg });
    }
  }

  const totalActiveMs = merged.reduce((acc, s) => acc + (s.endMs - s.startMs), 0);
  const trimmedIdleMs = Math.max(0, totalDurationMs - totalActiveMs);
  const trimPercentage = Math.round((trimmedIdleMs / totalDurationMs) * 100);

  return {
    keptSegments: merged,
    totalActiveMs,
    trimmedIdleMs,
    trimPercentage,
    peakMotion,
    avgMotion,
  };
}
