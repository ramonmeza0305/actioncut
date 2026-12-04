import { useCallback, useState } from 'react';
import { DateLibraryView } from './components/DateLibraryView';
import { LiveViewfinder } from './components/LiveViewfinder';
import { SettingsView } from './components/SettingsView';
import { TopBar } from './components/TopBar';
import { useSportsRecorder } from './hooks/useSportsRecorder';
import type { AppView } from './types/actioncut';

export default function App() {
  const [activeView, setActiveView] = useState<AppView>('recorder');
  const [selectedLibraryClipId, setSelectedLibraryClipId] = useState<string | null>(null);

  const {
    config,
    updateConfig,
    stream,
    cameraDevices,
    cameraError,
    cameraLoading,
    retryCamera,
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
  } = useSportsRecorder();

  const handleOpenClipInLibrary = useCallback((clipId: string) => {
    setSelectedLibraryClipId(clipId);
    setActiveView('library');
  }, []);

  const handleClearInitialClipId = useCallback(() => {
    setSelectedLibraryClipId(null);
  }, []);

  return (
    <div className="min-h-screen bg-[#090B0E] text-[#F2F5F8] flex flex-col">
      <TopBar
        activeView={activeView}
        onChangeView={setActiveView}
        folderState={folderState}
        onPickFolder={pickFolder}
        clipCount={clips.length}
        isRecording={isRecording}
      />

      <main className="flex-1">
        {activeView === 'recorder' && (
          <LiveViewfinder
            stream={stream}
            cameraDevices={cameraDevices}
            cameraError={cameraError}
            cameraLoading={cameraLoading}
            onRetryCamera={retryCamera}
            config={config}
            onUpdateConfig={updateConfig}
            isRecording={isRecording}
            currentEpisodeNum={currentEpisodeNum}
            episodeElapsedMs={episodeElapsedMs}
            onStartRecording={startRecording}
            onStopRecording={stopRecording}
            liveMotionIntensity={liveMotionIntensity}
            liveGridScores={liveGridScores}
            liveSamplesPreview={liveSamplesPreview}
            jobs={jobs}
            recentClips={clips}
            folderState={folderState}
            onPickFolder={pickFolder}
            onVerifyFolderPermission={verifyOrRequestFolderPermission}
            onOpenClipInLibrary={handleOpenClipInLibrary}
          />
        )}

        {activeView === 'library' && (
          <DateLibraryView
            clips={clips}
            clipsLoading={clipsLoading}
            folderState={folderState}
            initialSelectedClipId={selectedLibraryClipId}
            onClearInitialClipId={handleClearInitialClipId}
            onSyncClipsToFolder={syncClipsToFolder}
            onRemoveClip={removeClip}
            onRemoveDateClips={removeDateClips}
            onGoToRecorder={() => setActiveView('recorder')}
          />
        )}

        {activeView === 'settings' && (
          <SettingsView
            config={config}
            onUpdateConfig={updateConfig}
            folderState={folderState}
            onPickFolder={pickFolder}
            onVerifyFolderPermission={verifyOrRequestFolderPermission}
            onDisconnectFolder={disconnectFolder}
            isRecording={isRecording}
          />
        )}
      </main>
    </div>
  );
}
