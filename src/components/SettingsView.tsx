import { FolderOpen, FolderX, RotateCcw, ShieldCheck } from 'lucide-react';
import type { FolderConnectionState, RecorderConfig } from '../types/actioncut';

interface SettingsViewProps {
  config: RecorderConfig;
  onUpdateConfig: (patch: Partial<RecorderConfig>) => void;
  folderState: FolderConnectionState;
  onPickFolder: () => void;
  onVerifyFolderPermission: () => void;
  onDisconnectFolder: () => void;
  isRecording: boolean;
}

export function SettingsView({
  config,
  onUpdateConfig,
  folderState,
  onPickFolder,
  onVerifyFolderPermission,
  onDisconnectFolder,
  isRecording,
}: SettingsViewProps) {
  const handleResetDefaults = () => {
    onUpdateConfig({
      episodeDurationSec: 20,
      continuousMode: true,
      autoTrimEnabled: true,
      motionThreshold: 18,
      preRollMs: 1500,
      postRollMs: 2000,
      minEpisodeActionSec: 1.2,
    });
  };

  return (
    <div className="mx-auto max-w-4xl px-4 pb-24 pt-6 sm:px-6 md:pb-12 space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1">
          <h1 className="font-display text-3xl font-bold tracking-tight text-white">
            Ajustes de Detección y Carpeta
          </h1>
          <p className="text-sm text-slate-400">
            Calibra la sensibilidad del análisis de movimiento y administra el destino de guardado por fechas.
          </p>
        </div>

        <button
          type="button"
          onClick={handleResetDefaults}
          className="inline-flex min-h-[42px] items-center gap-2 rounded-xl border border-white/15 bg-[#141820] px-4 py-2 text-xs font-semibold text-slate-200 hover:bg-[#1C222D] cursor-pointer"
        >
          <RotateCcw className="h-4 w-4" />
          <span>Restaurar valores por defecto</span>
        </button>
      </div>

      {/* Motion Sensitivity & Trimming Calibration */}
      <section className="rounded-2xl border border-white/10 bg-[#141820] p-6 space-y-6">
        <div className="space-y-1">
          <h2 className="font-display text-xl font-bold text-white">
            Motor de Análisis de Movimiento Deportivo
          </h2>
          <p className="text-xs text-slate-400">
            Cada episodio se analiza en tiempo real comparando cambios de luminancia espacial e ignorando variaciones globales de luz exterior.
          </p>
        </div>

        <div className="space-y-5">
          {/* Threshold */}
          <div className="space-y-2">
            <div className="flex items-center justify-between text-sm">
              <label htmlFor="threshold-slider" className="font-medium text-white">
                Umbral de sensibilidad de movimiento
              </label>
              <span className="font-mono font-bold tabular-nums text-[#C4FF2E]">
                {config.motionThreshold}%
              </span>
            </div>
            <input
              id="threshold-slider"
              type="range"
              min={5}
              max={55}
              step={1}
              value={config.motionThreshold}
              onChange={(e) => onUpdateConfig({ motionThreshold: Number(e.target.value) })}
              className="tactical-slider w-full"
            />
            <div className="flex justify-between text-xs text-slate-400">
              <span>5% (Muy sensible · Tenis/Cancha lejana)</span>
              <span>18% (Recomendado)</span>
              <span>55% (Solo jugadas muy intensas)</span>
            </div>
          </div>

          {/* Pre-Roll & Post-Roll Buffers */}
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 border-t border-white/10 pt-5">
            <div className="space-y-2">
              <div className="flex items-center justify-between text-sm">
                <label htmlFor="preroll-slider" className="font-medium text-white">
                  Margen previo a la jugada
                </label>
                <span className="font-mono font-bold tabular-nums text-white">
                  {(config.preRollMs / 1000).toFixed(1)} s
                </span>
              </div>
              <input
                id="preroll-slider"
                type="range"
                min={500}
                max={4000}
                step={500}
                value={config.preRollMs}
                onChange={(e) => onUpdateConfig({ preRollMs: Number(e.target.value) })}
                className="tactical-slider w-full"
              />
              <p className="text-xs text-slate-400">
                Conserva segundos antes del pico de movimiento para no perder el inicio del pase.
              </p>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between text-sm">
                <label htmlFor="postroll-slider" className="font-medium text-white">
                  Margen posterior a la jugada
                </label>
                <span className="font-mono font-bold tabular-nums text-white">
                  {(config.postRollMs / 1000).toFixed(1)} s
                </span>
              </div>
              <input
                id="postroll-slider"
                type="range"
                min={500}
                max={4000}
                step={500}
                value={config.postRollMs}
                onChange={(e) => onUpdateConfig({ postRollMs: Number(e.target.value) })}
                className="tactical-slider w-full"
              />
              <p className="text-xs text-slate-400">
                Conserva segundos tras la acción para capturar el remate o celebración.
              </p>
            </div>
          </div>

          {/* Minimum Episode Action */}
          <div className="space-y-2 border-t border-white/10 pt-5">
            <div className="flex items-center justify-between text-sm">
              <label htmlFor="min-action-slider" className="font-medium text-white">
                Acción mínima para conservar un episodio
              </label>
              <span className="font-mono font-bold tabular-nums text-white">
                {config.minEpisodeActionSec.toFixed(1)} s
              </span>
            </div>
            <input
              id="min-action-slider"
              type="range"
              min={0.5}
              max={5}
              step={0.5}
              value={config.minEpisodeActionSec}
              onChange={(e) =>
                onUpdateConfig({ minEpisodeActionSec: Number(e.target.value) })
              }
              className="tactical-slider w-full"
            />
            <p className="text-xs text-slate-400">
              Si un episodio completo acumula menos de este tiempo en acción, se descarta automáticamente sin ocupar espacio.
            </p>
          </div>
        </div>
      </section>

      {/* Destination Folder & Internal Storage Section */}
      <section className="rounded-2xl border border-white/10 bg-[#141820] p-6 space-y-4">
        <div className="space-y-1">
          <h2 className="font-display text-xl font-bold text-white">
            Carpeta Específica y Organización por Fechas
          </h2>
          <p className="text-xs text-slate-400">
            Al vincular una carpeta de tu dispositivo, ActionCut crea automáticamente subcarpetas con la fecha del partido (ej.{' '}
            <span className="font-mono text-slate-200">CarpetaElegida/2026-11-29/clip_14-30-00.webm</span>).
          </p>
        </div>

        <div className="rounded-xl border border-white/10 bg-[#090B0E] p-4 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-1">
            <div className="text-sm font-semibold text-white">
              {folderState.connected && folderState.folderName
                ? `Carpeta vinculada: ${folderState.folderName}`
                : 'Sin carpeta local vinculada'}
            </div>
            <div className="text-xs text-slate-400">
              {folderState.permissionState === 'granted' &&
                'Permiso de escritura directo activo. Además, cada clip se respalda en la biblioteca interna.'}
              {folderState.permissionState === 'prompt' &&
                'Permiso pendiente de confirmación para escribir nuevos archivos en disco.'}
              {folderState.permissionState === 'denied' &&
                'Acceso a carpeta local no disponible o cancelado. Respaldo interno por fechas activo.'}
              {folderState.permissionState === 'unsupported' &&
                'Este navegador no soporta escritura directa a carpetas; usa la biblioteca interna y descarga ZIP por fecha.'}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            {folderState.connected && folderState.permissionState === 'prompt' && (
              <button
                type="button"
                onClick={onVerifyFolderPermission}
                className="inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-amber-300 px-4 py-2 text-xs font-bold text-[#090B0E] hover:bg-amber-200 cursor-pointer"
              >
                <ShieldCheck className="h-4 w-4" />
                <span>Autorizar escritura</span>
              </button>
            )}

            <button
              type="button"
              disabled={isRecording}
              onClick={onPickFolder}
              className="inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-[#C4FF2E] px-4 py-2 text-xs font-bold text-[#090B0E] hover:bg-[#D2FF5E] disabled:opacity-50 cursor-pointer"
            >
              <FolderOpen className="h-4 w-4" />
              <span>{folderState.connected ? 'Cambiar Carpeta' : 'Seleccionar Carpeta'}</span>
            </button>

            {folderState.connected && (
              <button
                type="button"
                disabled={isRecording}
                onClick={onDisconnectFolder}
                className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-white/15 px-3.5 py-2 text-xs font-medium text-slate-300 hover:text-rose-400 disabled:opacity-50 cursor-pointer"
              >
                <FolderX className="h-4 w-4" />
                <span>Desvincular</span>
              </button>
            )}
          </div>
        </div>

        {folderState.errorMessage && (
          <div className="rounded-xl border border-amber-400/25 bg-amber-950/25 px-4 py-3 text-xs text-amber-200">
            {folderState.errorMessage}
          </div>
        )}
      </section>
    </div>
  );
}
