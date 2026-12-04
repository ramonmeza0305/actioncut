import { useEffect, useMemo, useState } from 'react';
import {
  Archive,
  Calendar,
  CheckCircle2,
  Download,
  Film,
  FolderSync,
  Play,
  Scissors,
  Trash2,
  X,
} from 'lucide-react';
import {
  downloadClipBlob,
  downloadDateClipsAsZip,
  summarizeClipsByDate,
} from '../services/storageService';
import type { FolderConnectionState, SavedClipRecord } from '../types/actioncut';
import {
  formatBytes,
  formatClockTime,
  formatDurationSeconds,
  formatReadableDate,
} from '../utils/formatters';

interface DateLibraryViewProps {
  clips: SavedClipRecord[];
  clipsLoading: boolean;
  folderState: FolderConnectionState;
  initialSelectedClipId: string | null;
  onClearInitialClipId: () => void;
  onSyncClipsToFolder: (clips: SavedClipRecord[]) => Promise<number>;
  onRemoveClip: (clipId: string) => Promise<void>;
  onRemoveDateClips: (dateKey: string) => Promise<void>;
  onGoToRecorder: () => void;
}

export function DateLibraryView({
  clips,
  clipsLoading,
  folderState,
  initialSelectedClipId,
  onClearInitialClipId,
  onSyncClipsToFolder,
  onRemoveClip,
  onRemoveDateClips,
  onGoToRecorder,
}: DateLibraryViewProps) {
  const dateSummaries = useMemo(() => summarizeClipsByDate(clips), [clips]);
  const [selectedDate, setSelectedDate] = useState<string>('ALL');
  const [activeClip, setActiveClip] = useState<SavedClipRecord | null>(null);
  const [activeClipUrl, setActiveClipUrl] = useState<string | null>(null);
  const [confirmDeleteDate, setConfirmDeleteDate] = useState<string | null>(null);
  const [confirmDeleteClipId, setConfirmDeleteClipId] = useState<string | null>(null);
  const [syncFeedback, setSyncFeedback] = useState<string | null>(null);
  const [zipBusy, setZipBusy] = useState(false);

  // Open specific clip if navigated from queue
  useEffect(() => {
    if (!initialSelectedClipId) return;
    const found = clips.find((c) => c.id === initialSelectedClipId);
    if (found) {
      setSelectedDate(found.dateKey);
      setActiveClip(found);
    }
    onClearInitialClipId();
  }, [initialSelectedClipId, clips, onClearInitialClipId]);

  // Keep selectedDate valid if clips are deleted
  useEffect(() => {
    if (
      selectedDate !== 'ALL' &&
      !dateSummaries.some((d) => d.dateKey === selectedDate)
    ) {
      setSelectedDate('ALL');
    }
  }, [selectedDate, dateSummaries]);

  // Manage object URL for inspected clip playback
  useEffect(() => {
    if (!activeClip) {
      setActiveClipUrl(null);
      return;
    }
    const url = URL.createObjectURL(activeClip.blob);
    setActiveClipUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [activeClip]);

  const filteredClips = useMemo(() => {
    if (selectedDate === 'ALL') return clips;
    return clips.filter((c) => c.dateKey === selectedDate);
  }, [clips, selectedDate]);

  const totals = useMemo(() => {
    let finalMs = 0;
    let savedMs = 0;
    let bytes = 0;
    let synced = 0;
    for (const c of filteredClips) {
      finalMs += c.finalDurationMs;
      savedMs += c.trimmedIdleMs;
      bytes += c.sizeBytes;
      if (c.syncStatus === 'synced') synced++;
    }
    return { finalMs, savedMs, bytes, synced };
  }, [filteredClips]);

  const handleSyncVisible = async () => {
    const unsynced = filteredClips.filter((c) => c.syncStatus !== 'synced');
    const targets = unsynced.length > 0 ? unsynced : filteredClips;
    if (targets.length === 0) return;

    const count = await onSyncClipsToFolder(targets);
    if (count > 0) {
      setSyncFeedback(`${count} clip(s) guardados en la carpeta seleccionada.`);
    } else {
      setSyncFeedback('No se pudo sincronizar con carpeta local; el respaldo interno sigue intacto.');
    }
    setTimeout(() => setSyncFeedback(null), 4000);
  };

  const handleDownloadZip = async () => {
    if (filteredClips.length === 0) return;
    setZipBusy(true);
    try {
      const label = selectedDate === 'ALL' ? 'Todos' : selectedDate;
      await downloadDateClipsAsZip(label, filteredClips);
    } finally {
      setZipBusy(false);
    }
  };

  if (clipsLoading) {
    return (
      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 text-center text-sm text-slate-400">
        Cargando biblioteca interna por fechas...
      </div>
    );
  }

  if (clips.length === 0) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-16 sm:px-6 text-center space-y-5">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border border-white/10 bg-[#141820] text-[#C4FF2E]">
          <Film className="h-7 w-7" />
        </div>
        <div className="space-y-2">
          <h1 className="font-display text-3xl font-bold text-white">
            Tu biblioteca por fechas está vacía
          </h1>
          <p className="text-sm text-slate-300 max-w-md mx-auto">
            Graba tus primeros episodios desde el visor en vivo. Cada jugada se recortará automáticamente y se archivará en su carpeta de fecha correspondiente.
          </p>
        </div>
        <button
          type="button"
          onClick={onGoToRecorder}
          className="inline-flex min-h-[46px] items-center justify-center rounded-xl bg-[#C4FF2E] px-6 py-2.5 text-sm font-bold text-[#090B0E] hover:bg-[#D2FF5E] cursor-pointer"
        >
          Ir al Visor en Vivo
        </button>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-7xl px-4 pb-24 pt-6 sm:px-6 md:pb-12 space-y-6">
      {/* Header & Date Actions */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-1">
          <h1 className="font-display text-3xl font-bold tracking-tight text-white">
            Biblioteca Organizada por Fechas
          </h1>
          <p className="text-sm text-slate-400">
            Carpetas internas por día con respaldo automático y exportación directa.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={handleSyncVisible}
            className="inline-flex min-h-[42px] items-center gap-2 rounded-xl border border-white/15 bg-[#141820] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1C222D] cursor-pointer"
          >
            <FolderSync className="h-4 w-4 text-[#C4FF2E]" />
            <span>
              {folderState.connected
                ? 'Sincronizar con Carpeta'
                : 'Guardar en Carpeta Local'}
            </span>
          </button>

          <button
            type="button"
            disabled={zipBusy || filteredClips.length === 0}
            onClick={handleDownloadZip}
            className="inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-[#C4FF2E] px-4 py-2 text-xs font-bold text-[#090B0E] hover:bg-[#D2FF5E] disabled:opacity-50 cursor-pointer"
          >
            <Archive className="h-4 w-4" />
            <span>{zipBusy ? 'Empaquetando...' : 'Descargar Fecha (.zip)'}</span>
          </button>

          {selectedDate !== 'ALL' && (
            confirmDeleteDate === selectedDate ? (
              <div className="flex items-center gap-2 rounded-xl border border-rose-500/40 bg-rose-950/30 px-3 py-1.5">
                <span className="text-xs text-rose-200">¿Borrar día?</span>
                <button
                  type="button"
                  onClick={async () => {
                    await onRemoveDateClips(selectedDate);
                    setConfirmDeleteDate(null);
                  }}
                  className="text-xs font-bold text-rose-400 hover:underline cursor-pointer"
                >
                  Confirmar
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmDeleteDate(null)}
                  className="text-xs text-slate-400 hover:text-white cursor-pointer"
                >
                  Cancelar
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmDeleteDate(selectedDate)}
                className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-white/10 bg-[#141820] px-3.5 py-2 text-xs font-medium text-slate-300 hover:text-rose-400 cursor-pointer"
              >
                <Trash2 className="h-4 w-4" />
                <span>Vaciar fecha</span>
              </button>
            )
          )}
        </div>
      </div>

      {syncFeedback && (
        <div className="rounded-xl border border-[#C4FF2E]/30 bg-[#141820] px-4 py-3 text-xs font-medium text-[#C4FF2E]">
          {syncFeedback}
        </div>
      )}

      {/* Horizontal Date Folder Scroller */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1">
        <button
          type="button"
          onClick={() => setSelectedDate('ALL')}
          className={`inline-flex min-h-[42px] shrink-0 items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
            selectedDate === 'ALL'
              ? 'bg-[#C4FF2E] text-[#090B0E]'
              : 'border border-white/10 bg-[#141820] text-slate-300 hover:text-white'
          }`}
        >
          <Calendar className="h-3.5 w-3.5" />
          <span>Todas las fechas ({clips.length})</span>
        </button>

        {dateSummaries.map((day) => {
          const active = selectedDate === day.dateKey;
          return (
            <button
              key={day.dateKey}
              type="button"
              onClick={() => setSelectedDate(day.dateKey)}
              className={`inline-flex min-h-[42px] shrink-0 items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                active
                  ? 'bg-[#C4FF2E] text-[#090B0E]'
                  : 'border border-white/10 bg-[#141820] text-slate-300 hover:text-white'
              }`}
            >
              <span>{formatReadableDate(day.dateKey)}</span>
              <span className="font-mono tabular-nums opacity-75">({day.clipCount})</span>
            </button>
          );
        })}
      </div>

      {/* Summary Strip */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-xl border border-white/10 bg-[#141820] p-4">
          <div className="text-xs text-slate-400">Clips archivados</div>
          <div className="mt-1 font-mono text-2xl font-bold tabular-nums text-white">
            {filteredClips.length}
          </div>
        </div>
        <div className="rounded-xl border border-white/10 bg-[#141820] p-4">
          <div className="text-xs text-slate-400">Acción conservada</div>
          <div className="mt-1 font-mono text-2xl font-bold tabular-nums text-[#C4FF2E]">
            {formatDurationSeconds(totals.finalMs)}
          </div>
        </div>
        <div className="rounded-xl border border-white/10 bg-[#141820] p-4">
          <div className="text-xs text-slate-400">Tiempo sin acción eliminado</div>
          <div className="mt-1 font-mono text-2xl font-bold tabular-nums text-white">
            {formatDurationSeconds(totals.savedMs)}
          </div>
        </div>
        <div className="rounded-xl border border-white/10 bg-[#141820] p-4">
          <div className="text-xs text-slate-400">Tamaño / Sincronizados</div>
          <div className="mt-1 font-mono text-lg font-bold tabular-nums text-white">
            {formatBytes(totals.bytes)}{' '}
            <span className="text-xs font-normal text-slate-400">
              · {totals.synced}/{filteredClips.length}
            </span>
          </div>
        </div>
      </div>

      {/* Clips Grid */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {filteredClips.map((clip) => (
          <article
            key={clip.id}
            className="group overflow-hidden rounded-2xl border border-white/10 bg-[#141820] transition-colors hover:border-white/25"
          >
            <button
              type="button"
              onClick={() => {
                setConfirmDeleteClipId(null);
                setActiveClip(clip);
              }}
              className="relative block aspect-video w-full overflow-hidden bg-[#090B0E] text-left cursor-pointer"
            >
              {clip.thumbnailDataUrl ? (
                <img
                  src={clip.thumbnailDataUrl}
                  alt={`Clip ${clip.fileName}`}
                  className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-[1.02]"
                />
              ) : (
                <div className="flex h-full w-full items-center justify-center">
                  <Film className="h-8 w-8 text-slate-600" />
                </div>
              )}

              <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/15 to-transparent" />

              <div className="absolute inset-0 flex items-center justify-center">
                <span className="flex h-12 w-12 items-center justify-center rounded-full bg-black/70 text-[#C4FF2E] border border-white/20 transition-transform group-hover:scale-105">
                  <Play className="h-5 w-5 fill-current ml-0.5" />
                </span>
              </div>

              <div className="absolute inset-x-0 bottom-0 flex items-center justify-between px-3.5 pb-2.5 text-xs">
                <span className="font-mono font-semibold tabular-nums text-white">
                  {formatDurationSeconds(clip.finalDurationMs)}
                </span>
                <span className="font-mono tabular-nums text-[#C4FF2E]">
                  {clip.trimPercentage > 0
                    ? `-${clip.trimPercentage}% sin acción`
                    : 'Acción completa'}
                </span>
              </div>
            </button>

            <div className="p-4 space-y-2.5">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <h2 className="truncate text-sm font-semibold text-white">
                    {clip.sportTag} · {formatClockTime(clip.createdAt)}
                  </h2>
                  <p className="mt-0.5 truncate text-xs font-mono tabular-nums text-slate-400">
                    {clip.dateKey} · {formatBytes(clip.sizeBytes)} ·{' '}
                    {clip.syncStatus === 'synced' ? 'Carpeta + Interna' : 'Biblioteca interna'}
                  </p>
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    aria-label={`Descargar ${clip.fileName}`}
                    onClick={() => downloadClipBlob(clip)}
                    className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg text-slate-300 hover:bg-white/5 hover:text-[#C4FF2E] cursor-pointer"
                  >
                    <Download className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    aria-label={`Eliminar ${clip.fileName}`}
                    onClick={() => onRemoveClip(clip.id)}
                    className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg text-slate-400 hover:bg-white/5 hover:text-rose-400 cursor-pointer"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>

              {/* Mini Motion Activity Bar */}
              {clip.motionTimeline.length > 0 && (
                <div className="flex h-4 items-end gap-[2px] border-t border-white/10 pt-2">
                  {clip.motionTimeline.slice(0, 40).map((sample, i) => (
                    <div
                      key={i}
                      className={`flex-1 rounded-t-[1px] ${
                        sample.isActive ? 'bg-[#C4FF2E]' : 'bg-slate-600/45'
                      }`}
                      style={{ height: `${Math.max(15, sample.intensity)}%` }}
                    />
                  ))}
                </div>
              )}
            </div>
          </article>
        ))}
      </div>

      {/* Clip Inspector & Motion Timeline Modal */}
      {activeClip && activeClipUrl && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Reproductor de ${activeClip.fileName}`}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4"
        >
          <div className="w-full max-w-4xl overflow-hidden rounded-2xl border border-white/15 bg-[#141820] shadow-2xl max-h-[92vh] flex flex-col">
            <div className="flex items-center justify-between border-b border-white/10 px-5 py-3.5">
              <div className="min-w-0">
                <h2 className="truncate font-display text-xl font-bold text-white">
                  {activeClip.sportTag} · {activeClip.fileName}
                </h2>
                <p className="text-xs font-mono tabular-nums text-slate-400">
                  {activeClip.dateKey} · Original {formatDurationSeconds(activeClip.originalDurationMs)} → Final {formatDurationSeconds(activeClip.finalDurationMs)} ({activeClip.trimPercentage}% recortado)
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActiveClip(null)}
                className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl text-slate-300 hover:bg-white/10 hover:text-white cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="overflow-y-auto p-5 space-y-5">
              <div className="overflow-hidden rounded-xl bg-black border border-white/10">
                <video
                  src={activeClipUrl}
                  controls
                  autoPlay
                  playsInline
                  className="aspect-video w-full"
                />
              </div>

              {/* Original Episode Motion Timeline (Kept vs Removed segments) */}
              <div className="rounded-xl border border-white/10 bg-[#090B0E] p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-2 font-semibold text-white">
                    <Scissors className="h-4 w-4 text-[#C4FF2E]" />
                    <span>Análisis de Movimiento del Episodio Original</span>
                  </div>
                  <div className="flex items-center gap-4 text-slate-400">
                    <span className="inline-flex items-center gap-1.5">
                      <span className="h-2.5 w-2.5 rounded-sm bg-[#C4FF2E]" />
                      <span>Segmento conservado</span>
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="h-2.5 w-2.5 rounded-sm bg-slate-600/60" />
                      <span>Tiempo muerto eliminado</span>
                    </span>
                  </div>
                </div>

                {activeClip.motionTimeline.length > 0 ? (
                  <div className="flex h-16 items-end gap-[2px] border-b border-white/10 pb-1">
                    {activeClip.motionTimeline.map((sample, idx) => (
                      <div
                        key={idx}
                        title={`${(sample.timestampMs / 1000).toFixed(1)}s: ${sample.intensity}% actividad`}
                        className={`flex-1 rounded-t-[2px] ${
                          sample.isActive ? 'bg-[#C4FF2E]' : 'bg-slate-600/45'
                        }`}
                        style={{ height: `${Math.max(10, sample.intensity)}%` }}
                      />
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-slate-400">
                    Sin muestras detalladas disponibles para este clip.
                  </p>
                )}

                <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono tabular-nums text-slate-400">
                  <span>
                    Pico de acción: {activeClip.peakMotion}% · Promedio: {activeClip.avgMotion}%
                  </span>
                  <span>
                    {activeClip.keptSegments.length} bloque(s) de acción unidos
                  </span>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2 text-xs text-slate-300">
                  {activeClip.syncStatus === 'synced' ? (
                    <>
                      <CheckCircle2 className="h-4 w-4 text-[#C4FF2E]" />
                      <span>
                        Guardado en {activeClip.folderName}/{activeClip.dateKey}/{activeClip.fileName}
                      </span>
                    </>
                  ) : (
                    <span>Guardado en almacenamiento interno ({activeClip.dateKey})</span>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => downloadClipBlob(activeClip)}
                    className="inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-[#C4FF2E] px-4 py-2 text-xs font-bold text-[#090B0E] hover:bg-[#D2FF5E] cursor-pointer"
                  >
                    <Download className="h-4 w-4" />
                    <span>Descargar Clip</span>
                  </button>

                  {confirmDeleteClipId === activeClip.id ? (
                    <div className="flex items-center gap-2 rounded-xl border border-rose-500/40 bg-rose-950/30 px-3 py-2">
                      <button
                        type="button"
                        onClick={async () => {
                          await onRemoveClip(activeClip.id);
                          setConfirmDeleteClipId(null);
                          setActiveClip(null);
                        }}
                        className="text-xs font-bold text-rose-400 hover:underline cursor-pointer"
                      >
                        Confirmar borrado
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteClipId(null)}
                        className="text-xs text-slate-300 cursor-pointer"
                      >
                        Cancelar
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteClipId(activeClip.id)}
                      className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-white/15 px-3.5 py-2 text-xs font-medium text-slate-300 hover:text-rose-400 cursor-pointer"
                    >
                      <Trash2 className="h-4 w-4" />
                      <span>Eliminar</span>
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
