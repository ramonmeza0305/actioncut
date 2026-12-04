import { FolderOpen, Film, SlidersHorizontal, Video } from 'lucide-react';
import type { AppView, FolderConnectionState } from '../types/actioncut';

interface TopBarProps {
  activeView: AppView;
  onChangeView: (view: AppView) => void;
  folderState: FolderConnectionState;
  onPickFolder: () => void;
  clipCount: number;
  isRecording: boolean;
}

export function TopBar({
  activeView,
  onChangeView,
  folderState,
  onPickFolder,
  clipCount,
  isRecording,
}: TopBarProps) {
  return (
    <>
      {/* Desktop & Mobile Top Header (3-Zone Contract) */}
      <header className="sticky top-0 z-30 border-b border-white/10 bg-[#090B0E]/95 backdrop-blur-md">
        <div className="mx-auto flex h-14 max-w-7xl items-center justify-between gap-8 px-4 sm:px-6">
          {/* Zone 1: Single-line Brand Wordmark */}
          <button
            type="button"
            onClick={() => onChangeView('recorder')}
            className="font-display text-2xl font-bold tracking-tight text-white whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C4FF2E] rounded"
          >
            ActionCut
          </button>

          {/* Zone 2: Clean single-line navigation links (hidden on small screens; moved to bottom thumb bar) */}
          <nav
            aria-label="Navegación principal"
            className="hidden md:flex items-center gap-7 text-sm font-medium"
          >
            <button
              type="button"
              onClick={() => onChangeView('recorder')}
              className={`relative py-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                activeView === 'recorder'
                  ? 'text-[#C4FF2E]'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              Visor en Vivo
              {activeView === 'recorder' && (
                <span className="absolute inset-x-0 -bottom-[15px] h-0.5 bg-[#C4FF2E]" />
              )}
            </button>

            <button
              type="button"
              onClick={() => onChangeView('library')}
              className={`relative py-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                activeView === 'library'
                  ? 'text-[#C4FF2E]'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              Biblioteca por Fechas ({clipCount})
              {activeView === 'library' && (
                <span className="absolute inset-x-0 -bottom-[15px] h-0.5 bg-[#C4FF2E]" />
              )}
            </button>

            <button
              type="button"
              onClick={() => onChangeView('settings')}
              className={`relative py-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                activeView === 'settings'
                  ? 'text-[#C4FF2E]'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              Ajustes de Detección
              {activeView === 'settings' && (
                <span className="absolute inset-x-0 -bottom-[15px] h-0.5 bg-[#C4FF2E]" />
              )}
            </button>
          </nav>

          {/* Zone 3: Single Primary Action (Destination Folder) */}
          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={onPickFolder}
              disabled={isRecording}
              title={
                folderState.connected && folderState.folderName
                  ? `Carpeta activa: ${folderState.folderName}`
                  : 'Elegir carpeta de destino en el dispositivo'
              }
              className={`inline-flex min-h-[40px] items-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
                folderState.connected && folderState.permissionState === 'granted'
                  ? 'bg-[#18202B] text-[#C4FF2E] border border-[#C4FF2E]/35 hover:bg-[#1E2836]'
                  : 'bg-[#C4FF2E] text-[#090B0E] hover:bg-[#D2FF5E]'
              }`}
            >
              <FolderOpen className="h-4 w-4 shrink-0" />
              <span className="max-w-[140px] truncate">
                {folderState.connected && folderState.folderName
                  ? folderState.folderName
                  : 'Carpeta Destino'}
              </span>
            </button>
          </div>
        </div>
      </header>

      {/* Mobile Bottom Navigation Bar (Thumb Zone, <= 15% viewport height cap) */}
      <nav
        aria-label="Navegación móvil"
        className="fixed bottom-0 left-0 right-0 z-40 border-t border-white/10 bg-[#0D1015]/95 backdrop-blur-md md:hidden"
      >
        <div className="grid h-14 grid-cols-3 items-center">
          <button
            type="button"
            onClick={() => onChangeView('recorder')}
            className={`flex min-h-[44px] flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition-colors ${
              activeView === 'recorder' ? 'text-[#C4FF2E]' : 'text-slate-400'
            }`}
          >
            <Video className="h-5 w-5" />
            <span>Visor</span>
          </button>

          <button
            type="button"
            onClick={() => onChangeView('library')}
            className={`flex min-h-[44px] flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition-colors ${
              activeView === 'library' ? 'text-[#C4FF2E]' : 'text-slate-400'
            }`}
          >
            <Film className="h-5 w-5" />
            <span>Archivo ({clipCount})</span>
          </button>

          <button
            type="button"
            onClick={() => onChangeView('settings')}
            className={`flex min-h-[44px] flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition-colors ${
              activeView === 'settings' ? 'text-[#C4FF2E]' : 'text-slate-400'
            }`}
          >
            <SlidersHorizontal className="h-5 w-5" />
            <span>Ajustes</span>
          </button>
        </div>
      </nav>
    </>
  );
}
