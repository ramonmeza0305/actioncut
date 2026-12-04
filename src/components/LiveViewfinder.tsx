import { useEffect, useRef, useState } from 'react';
import {
  Camera,
  CheckCircle2,
  FolderOpen,
  Grid3x3,
  Loader2,
  Mic,
  MicOff,
  Minus,
  MonitorPlay,
  Plus,
  RefreshCw,
  Scissors,
  Square,
  Video,
  AlertTriangle,
} from 'lucide-react';
import type {
  FolderConnectionState,
  ProcessingJob,
  RecorderConfig,
  SavedClipRecord,
} from '../types/actioncut';
import { formatDurationSeconds, formatTimecode } from '../utils/formatters';

interface LiveViewfinderProps {
  stream: MediaStream | null;
  cameraDevices: MediaDeviceInfo[];
  cameraError: string | null;
  cameraLoading: boolean;
  onRetryCamera: () => void;
  config: RecorderConfig;
  onUpdateConfig: (patch: Partial<RecorderConfig>) => void;
  isRecording: boolean;
  currentEpisodeNum: number;
  episodeElapsedMs: number;
  onStartRecording: () => void;
  onStopRecording: () => void;
  liveMotionIntensity: number;
  liveGridScores: number[];
  liveSamplesPreview: number[];
  jobs: ProcessingJob[];
  recentClips: SavedClipRecord[];
  folderState: FolderConnectionState;
  onPickFolder: () => void;
  onVerifyFolderPermission: () => void;
  onOpenClipInLibrary: (clipId: string) => void;
}

const DURATION_PRESETS = [10, 20, 30, 45, 60];

export function LiveViewfinder({
  stream,
  cameraDevices,
  cameraError,
  cameraLoading,
  onRetryCamera,
  config,
  onUpdateConfig,
  isRecording,
  currentEpisodeNum,
  episodeElapsedMs,
  onStartRecording,
  onStopRecording,
  liveMotionIntensity,
  liveGridScores,
  liveSamplesPreview,
  jobs,
  recentClips,
  folderState,
  onPickFolder,
  onVerifyFolderPermission,
  onOpenClipInLibrary,
}: LiveViewfinderProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [showMotionGrid, setShowMotionGrid] = useState(true);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    if (stream) {
      video.srcObject = stream;
      video.play().catch(() => {});
    } else {
      video.srcObject = null;
    }
  }, [stream]);

  const episodeTargetMs = config.episodeDurationSec * 1000;
  const episodeProgressPct = Math.min(100, (episodeElapsedMs / episodeTargetMs) * 100);
  const isMotionActive = liveMotionIntensity >= config.motionThreshold;

  const adjustDuration = (delta: number) => {
    const next = Math.min(120, Math.max(5, config.episodeDurationSec + delta));
    onUpdateConfig({ episodeDurationSec: next });
  };

  return (
    <div className="mx-auto max-w-7xl px-4 pb-24 pt-5 sm:px-6 md:pb-10">
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-start">
        {/* Dominant Viewport: Live Camera & Motion Analyzer */}
        <section className="lg:col-span-8 space-y-4">
          <div className="relative aspect-video w-full overflow-hidden rounded-2xl border border-white/10 bg-[#0D1015]">
            {stream ? (
              <video
                ref={videoRef}
                muted
                playsInline
                autoPlay
                className="h-full w-full object-cover"
              />
            ) : (
              <div className="flex h-full w-full flex-col items-center justify-center gap-4 p-6 text-center">
                {cameraLoading ? (
                  <>
                    <Loader2 className="h-8 w-8 animate-spin text-[#C4FF2E]" />
                    <p className="text-sm text-slate-300">Iniciando señal de cámara...</p>
                  </>
                ) : (
                  <>
                    <Camera className="h-10 w-10 text-slate-400" />
                    <div className="max-w-md space-y-1.5">
                      <p className="text-base font-semibold text-white">
                        Señal de cámara no disponible
                      </p>
                      <p className="text-sm text-slate-300">
                        {cameraError ||
                          'Conecta una cámara o activa el modo de cancha simulada para probar la detección de jugadas.'}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
                      <button
                        type="button"
                        onClick={onRetryCamera}
                        className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-white/15 bg-[#18202B] px-4 py-2 text-sm font-medium text-white hover:bg-[#222C3A] cursor-pointer"
                      >
                        <RefreshCw className="h-4 w-4" />
                        <span>Reintentar cámara</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onUpdateConfig({ sourceMode: 'simulator' })}
                        className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#C4FF2E] px-4 py-2 text-sm font-semibold text-[#090B0E] hover:bg-[#D2FF5E] cursor-pointer"
                      >
                        <MonitorPlay className="h-4 w-4" />
                        <span>Probar con cancha simulada</span>
                      </button>
                    </div>
                  </>
                )}
              </div>
            )}

            {/* Tactical 8x5 Spatial Motion Overlay */}
            {stream && showMotionGrid && (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 grid grid-cols-8 grid-rows-5"
              >
                {liveGridScores.map((score, idx) => {
                  const active = score >= 16;
                  return (
                    <div
                      key={idx}
                      className="border border-white/[0.03] transition-colors duration-150"
                      style={{
                        backgroundColor: active
                          ? `rgba(196, 255, 46, ${Math.min(0.28, score / 280)})`
                          : 'transparent',
                      }}
                    />
                  );
                })}
              </div>
            )}

            {/* Top Viewfinder Scrim & Telemetry */}
            <div className="pointer-events-none absolute inset-x-0 top-0 flex items-center justify-between gap-4 bg-gradient-to-b from-black/80 via-black/40 to-transparent p-4">
              <div className="flex items-center gap-3">
                {isRecording ? (
                  <div className="flex items-center gap-2 text-sm font-semibold tracking-wide text-white">
                    <span className="h-2.5 w-2.5 rounded-full bg-[#FF3B30] animate-pulse" />
                    <span>GRABANDO</span>
                    <span className="text-slate-300" aria-hidden="true">
                      ·
                    </span>
                    <span className="font-mono tabular-nums text-[#C4FF2E]">
                      Episodio {String(currentEpisodeNum).padStart(2, '0')}
                    </span>
                  </div>
                ) : (
                  <div className="flex items-center gap-2 text-sm font-medium text-slate-200">
                    <span>LISTO</span>
                    <span className="text-slate-400" aria-hidden="true">
                      ·
                    </span>
                    <span className="font-mono tabular-nums text-slate-300">
                      Episodios de {config.episodeDurationSec} s
                    </span>
                  </div>
                )}
              </div>

              <div className="pointer-events-auto flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowMotionGrid((v) => !v)}
                  title={
                    showMotionGrid
                      ? 'Ocultar cuadrícula de movimiento'
                      : 'Mostrar cuadrícula de movimiento'
                  }
                  className={`inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg border text-xs font-medium transition-colors cursor-pointer ${
                    showMotionGrid
                      ? 'border-[#C4FF2E]/40 bg-black/60 text-[#C4FF2E]'
                      : 'border-white/15 bg-black/60 text-slate-300 hover:text-white'
                  }`}
                >
                  <Grid3x3 className="h-4 w-4" />
                </button>

                <button
                  type="button"
                  disabled={isRecording || config.sourceMode === 'simulator'}
                  onClick={() => onUpdateConfig({ audioEnabled: !config.audioEnabled })}
                  title={config.audioEnabled ? 'Silenciar micrófono' : 'Activar micrófono'}
                  className="inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg border border-white/15 bg-black/60 text-slate-200 hover:text-white disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
                >
                  {config.audioEnabled ? (
                    <Mic className="h-4 w-4 text-[#C4FF2E]" />
                  ) : (
                    <MicOff className="h-4 w-4 text-slate-400" />
                  )}
                </button>

                <div className="rounded-lg bg-black/70 px-3 py-1.5 font-mono text-sm font-semibold tabular-nums text-white border border-white/10">
                  {formatTimecode(episodeElapsedMs / 1000)} /{' '}
                  <span className="text-slate-400">
                    {formatTimecode(config.episodeDurationSec)}
                  </span>
                </div>
              </div>
            </div>

            {/* Bottom Viewfinder Scrim: Motion Meter & Episode Progress */}
            <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/90 via-black/55 to-transparent p-4 pt-10 space-y-2.5">
              {/* Live Motion Bar + Waveform */}
              <div className="flex items-end justify-between gap-4">
                <div className="flex-1 space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-slate-200">
                      Actividad en cancha:{' '}
                      <span
                        className={`font-semibold ${
                          isMotionActive ? 'text-[#C4FF2E]' : 'text-slate-400'
                        }`}
                      >
                        {isMotionActive ? 'Acción detectada (Conservando)' : 'Sin acción (Recortable)'}
                      </span>
                    </span>
                    <span className="font-mono tabular-nums text-slate-300">
                      {liveMotionIntensity}% / Umbral {config.motionThreshold}%
                    </span>
                  </div>

                  {/* Meter track with threshold notch */}
                  <div className="relative h-2.5 w-full overflow-hidden rounded-full bg-white/15">
                    <div
                      className={`h-full transition-[width] duration-150 ${
                        isMotionActive ? 'bg-[#C4FF2E]' : 'bg-slate-400'
                      }`}
                      style={{ width: `${liveMotionIntensity}%` }}
                    />
                    <div
                      aria-hidden="true"
                      className="absolute inset-y-0 w-0.5 bg-white"
                      style={{ left: `${config.motionThreshold}%` }}
                    />
                  </div>
                </div>

                {/* Live sparkline of recent motion */}
                <div
                  aria-hidden="true"
                  className="hidden sm:flex h-8 w-36 items-end gap-[2px] border-b border-white/15 pb-0.5"
                >
                  {liveSamplesPreview.map((val, idx) => (
                    <div
                      key={idx}
                      className={`flex-1 rounded-t-[1px] ${
                        val >= config.motionThreshold ? 'bg-[#C4FF2E]' : 'bg-slate-500/50'
                      }`}
                      style={{ height: `${Math.max(8, val)}%` }}
                    />
                  ))}
                </div>
              </div>

              {/* Episode Progress Track */}
              <div className="h-1 w-full overflow-hidden rounded-full bg-white/15">
                <div
                  className={`h-full transition-[width] duration-100 ${
                    isRecording ? 'bg-[#FF3B30]' : 'bg-transparent'
                  }`}
                  style={{ width: `${episodeProgressPct}%` }}
                />
              </div>
            </div>
          </div>

          {/* Camera Source & Device Bar below Viewfinder */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/10 bg-[#141820] px-4 py-3">
            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex rounded-lg bg-[#090B0E] p-1 border border-white/10">
                <button
                  type="button"
                  disabled={isRecording}
                  onClick={() => onUpdateConfig({ sourceMode: 'hardware' })}
                  className={`min-h-[36px] rounded-md px-3 text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer disabled:opacity-50 ${
                    config.sourceMode === 'hardware'
                      ? 'bg-[#232B38] text-white'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  Cámara Real
                </button>
                <button
                  type="button"
                  disabled={isRecording}
                  onClick={() => onUpdateConfig({ sourceMode: 'simulator' })}
                  className={`min-h-[36px] rounded-md px-3 text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer disabled:opacity-50 ${
                    config.sourceMode === 'simulator'
                      ? 'bg-[#232B38] text-[#C4FF2E]'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  Cancha Simulada
                </button>
              </div>

              {config.sourceMode === 'hardware' && cameraDevices.length > 0 && (
                <select
                  aria-label="Seleccionar lente o cámara"
                  disabled={isRecording}
                  value={config.selectedDeviceId}
                  onChange={(e) => onUpdateConfig({ selectedDeviceId: e.target.value })}
                  className="min-h-[38px] max-w-[220px] rounded-lg border border-white/10 bg-[#090B0E] px-3 text-xs text-slate-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C4FF2E] disabled:opacity-50"
                >
                  <option value="">Cámara principal (automática)</option>
                  {cameraDevices.map((dev, index) => (
                    <option key={dev.deviceId || index} value={dev.deviceId}>
                      {dev.label || `Cámara ${index + 1}`}
                    </option>
                  ))}
                </select>
              )}
            </div>

            {/* Destination Folder Quick Status */}
            <div className="flex items-center gap-3 text-xs">
              {folderState.connected && folderState.permissionState === 'granted' ? (
                <span className="inline-flex items-center gap-1.5 text-[#C4FF2E] font-medium">
                  <CheckCircle2 className="h-4 w-4 shrink-0" />
                  <span>Guardado directo: {folderState.folderName}/AAAA-MM-DD</span>
                </span>
              ) : folderState.connected && folderState.permissionState === 'prompt' ? (
                <button
                  type="button"
                  onClick={onVerifyFolderPermission}
                  className="inline-flex items-center gap-1.5 text-amber-300 hover:text-amber-200 font-medium cursor-pointer"
                >
                  <AlertTriangle className="h-4 w-4 shrink-0" />
                  <span>Reactivar permiso de {folderState.folderName}</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={onPickFolder}
                  disabled={isRecording}
                  className="inline-flex items-center gap-1.5 text-slate-300 hover:text-[#C4FF2E] font-medium cursor-pointer disabled:opacity-50"
                >
                  <FolderOpen className="h-4 w-4 shrink-0" />
                  <span>Vincular carpeta local (opcional)</span>
                </button>
              )}
            </div>
          </div>

          {folderState.errorMessage && (
            <div className="rounded-xl border border-amber-400/25 bg-amber-950/25 px-4 py-3 text-xs text-amber-200 leading-relaxed">
              {folderState.errorMessage}
            </div>
          )}
        </section>

        {/* Right Tactical Control Dock */}
        <aside className="lg:col-span-4 space-y-5">
          {/* Primary Capture Control Card */}
          <div className="rounded-2xl border border-white/10 bg-[#141820] p-5 space-y-5">
            <div className="space-y-2">
              {!isRecording ? (
                <button
                  type="button"
                  disabled={!stream}
                  onClick={onStartRecording}
                  className="flex min-h-[54px] w-full items-center justify-center gap-2.5 rounded-xl bg-[#C4FF2E] px-5 py-3 text-base font-bold text-[#090B0E] shadow-lg shadow-[#C4FF2E]/10 transition-transform hover:bg-[#D2FF5E] active:scale-[0.98] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                >
                  <Video className="h-5 w-5" />
                  <span>
                    {config.continuousMode
                      ? `Grabar Episodios (${config.episodeDurationSec} s)`
                      : `Grabar 1 Episodio (${config.episodeDurationSec} s)`}
                  </span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={onStopRecording}
                  className="flex min-h-[54px] w-full items-center justify-center gap-2.5 rounded-xl bg-[#FF3B30] px-5 py-3 text-base font-bold text-white transition-transform hover:bg-[#FF5147] active:scale-[0.98] cursor-pointer"
                >
                  <Square className="h-4 w-4 fill-current" />
                  <span>Detener y Guardar Episodio</span>
                </button>
              )}
            </div>

            {/* Episode Duration Configurator */}
            <div className="space-y-3 border-t border-white/10 pt-4">
              <div className="flex items-center justify-between">
                <span className="text-sm font-semibold text-white">Duración por episodio</span>
                <span className="font-mono text-lg font-bold tabular-nums text-[#C4FF2E]">
                  {config.episodeDurationSec} s
                </span>
              </div>

              {/* Quick Duration Presets */}
              <div className="grid grid-cols-5 gap-1.5">
                {DURATION_PRESETS.map((sec) => {
                  const active = config.episodeDurationSec === sec;
                  return (
                    <button
                      key={sec}
                      type="button"
                      onClick={() => onUpdateConfig({ episodeDurationSec: sec })}
                      className={`min-h-[40px] rounded-lg text-xs font-semibold tabular-nums transition-colors cursor-pointer ${
                        active
                          ? 'bg-[#C4FF2E] text-[#090B0E]'
                          : 'bg-[#090B0E] text-slate-300 border border-white/10 hover:text-white'
                      }`}
                    >
                      {sec}s
                    </button>
                  );
                })}
              </div>

              {/* Manual Precision Slider & +/- Steppers */}
              <div className="flex items-center gap-3 pt-1">
                <button
                  type="button"
                  aria-label="Reducir duración 1 segundo"
                  onClick={() => adjustDuration(-1)}
                  className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg border border-white/10 bg-[#090B0E] text-slate-200 hover:bg-[#1C222D] cursor-pointer"
                >
                  <Minus className="h-4 w-4" />
                </button>
                <input
                  type="range"
                  aria-label="Duración manual del episodio en segundos"
                  min={5}
                  max={120}
                  step={1}
                  value={config.episodeDurationSec}
                  onChange={(e) =>
                    onUpdateConfig({ episodeDurationSec: Number(e.target.value) })
                  }
                  className="tactical-slider flex-1"
                />
                <button
                  type="button"
                  aria-label="Aumentar duración 1 segundo"
                  onClick={() => adjustDuration(1)}
                  className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg border border-white/10 bg-[#090B0E] text-slate-200 hover:bg-[#1C222D] cursor-pointer"
                >
                  <Plus className="h-4 w-4" />
                </button>
              </div>
              <p className="text-xs text-slate-400">
                Ajustable manualmente entre 5 s y 120 s (aplica al siguiente episodio si ya estás grabando).
              </p>
            </div>

            {/* Automation Toggles & Sport Tag */}
            <div className="space-y-3 border-t border-white/10 pt-4">
              <label className="flex min-h-[44px] items-center justify-between gap-3 cursor-pointer">
                <div>
                  <div className="text-sm font-medium text-white">Episodios automáticos continuos</div>
                  <div className="text-xs text-slate-400">
                    Inicia el siguiente episodio al instante sin perder jugadas
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={config.continuousMode}
                  onChange={(e) => onUpdateConfig({ continuousMode: e.target.checked })}
                  className="h-5 w-5 accent-[#C4FF2E] rounded cursor-pointer shrink-0"
                />
              </label>

              <label className="flex min-h-[44px] items-center justify-between gap-3 cursor-pointer">
                <div>
                  <div className="text-sm font-medium text-white">Recortar segundos sin acción</div>
                  <div className="text-xs text-slate-400">
                    Elimina automáticamente pausas por debajo del umbral ({config.motionThreshold}%)
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={config.autoTrimEnabled}
                  onChange={(e) => onUpdateConfig({ autoTrimEnabled: e.target.checked })}
                  className="h-5 w-5 accent-[#C4FF2E] rounded cursor-pointer shrink-0"
                />
              </label>

              <div className="pt-1">
                <label
                  htmlFor="sport-tag-input"
                  className="block text-xs font-medium text-slate-400 mb-1.5"
                >
                  Etiqueta de partido o deporte
                </label>
                <input
                  id="sport-tag-input"
                  type="text"
                  maxLength={32}
                  value={config.sportTag}
                  onChange={(e) => onUpdateConfig({ sportTag: e.target.value })}
                  placeholder="Ej. Fútbol Sub-17"
                  className="w-full min-h-[42px] rounded-lg border border-white/10 bg-[#090B0E] px-3 text-sm text-white placeholder:text-slate-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C4FF2E]"
                />
              </div>
            </div>
          </div>

          {/* Background Processing Queue & Latest Saved Episodes */}
          <div className="rounded-2xl border border-white/10 bg-[#141820] p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-bold tracking-wide text-white">
                Cola de Recorte y Guardado
              </h2>
              <span className="font-mono text-xs tabular-nums text-slate-400">
                {recentClips.length} guardados
              </span>
            </div>

            {jobs.length === 0 ? (
              <p className="text-xs text-slate-400 py-2">
                Cuando termine cada episodio de {config.episodeDurationSec} s, aparecerá aquí su análisis de movimiento y recorte automático.
              </p>
            ) : (
              <ul className="space-y-2.5 max-h-[260px] overflow-y-auto pr-1">
                {jobs.slice(0, 6).map((job) => (
                  <li
                    key={job.id}
                    className="rounded-xl border border-white/10 bg-[#090B0E] p-3 space-y-1.5"
                  >
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-semibold text-white">
                        Episodio {String(job.episodeNumber).padStart(2, '0')}
                      </span>
                      <span className="font-mono tabular-nums text-slate-400">
                        {formatDurationSeconds(job.originalDurationMs)}
                        {job.finalDurationMs ? ` → ${formatDurationSeconds(job.finalDurationMs)}` : ''}
                      </span>
                    </div>

                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span
                        className={
                          job.status === 'completed'
                            ? 'text-[#C4FF2E]'
                            : job.status === 'discarded'
                              ? 'text-slate-400'
                              : job.status === 'error'
                                ? 'text-rose-400'
                                : 'text-slate-300'
                        }
                      >
                        {job.detail}
                      </span>

                      {job.status === 'completed' && job.savedClipId && (
                        <button
                          type="button"
                          onClick={() => onOpenClipInLibrary(job.savedClipId!)}
                          className="font-semibold text-[#C4FF2E] hover:underline whitespace-nowrap cursor-pointer"
                        >
                          Ver clip
                        </button>
                      )}
                    </div>

                    {(job.status === 'queued' ||
                      job.status === 'trimming' ||
                      job.status === 'saving') && (
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                        <div
                          className="h-full bg-[#C4FF2E] transition-[width] duration-150"
                          style={{ width: `${job.progress}%` }}
                        />
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            )}

            {recentClips.length > 0 && jobs.length === 0 && (
              <div className="border-t border-white/10 pt-3 space-y-2">
                <div className="text-xs font-medium text-slate-400">Últimos clips guardados</div>
                {recentClips.slice(0, 2).map((clip) => (
                  <button
                    key={clip.id}
                    type="button"
                    onClick={() => onOpenClipInLibrary(clip.id)}
                    className="flex w-full items-center gap-3 rounded-xl border border-white/10 bg-[#090B0E] p-2 text-left hover:border-[#C4FF2E]/40 transition-colors cursor-pointer"
                  >
                    <div className="h-11 w-16 shrink-0 overflow-hidden rounded-lg bg-[#1B222D]">
                      {clip.thumbnailDataUrl ? (
                        <img
                          src={clip.thumbnailDataUrl}
                          alt={clip.fileName}
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center">
                          <Scissors className="h-4 w-4 text-slate-500" />
                        </div>
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-xs font-semibold text-white">
                        {clip.sportTag} · {clip.fileName}
                      </div>
                      <div className="text-[11px] font-mono tabular-nums text-slate-400">
                        {clip.dateKey} · {formatDurationSeconds(clip.finalDurationMs)}
                        {clip.trimPercentage > 0 ? ` · -${clip.trimPercentage}%` : ''}
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}
