import type { DateFolderSummary, FolderConnectionState, SavedClipRecord } from '../types/actioncut';

const DB_NAME = 'ActionCutDB';
const DB_VERSION = 1;
const CLIPS_STORE = 'clips';
const SETTINGS_STORE = 'settings';
const FOLDER_HANDLE_KEY = 'destFolderHandle';

interface DirectoryHandlePermission {
  queryPermission(descriptor: { mode: 'readwrite' | 'read' }): Promise<PermissionState>;
  requestPermission(descriptor: { mode: 'readwrite' | 'read' }): Promise<PermissionState>;
}

function openDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(CLIPS_STORE)) {
        const store = db.createObjectStore(CLIPS_STORE, { keyPath: 'id' });
        store.createIndex('dateKey', 'dateKey', { unique: false });
        store.createIndex('createdAt', 'createdAt', { unique: false });
      }
      if (!db.objectStoreNames.contains(SETTINGS_STORE)) {
        db.createObjectStore(SETTINGS_STORE);
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export function formatDateKey(timestamp: number): string {
  const d = new Date(timestamp);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function formatClipFileName(timestamp: number, mimeType: string): string {
  const d = new Date(timestamp);
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  const ss = String(d.getSeconds()).padStart(2, '0');
  const ext = mimeType.includes('mp4') ? 'mp4' : 'webm';
  return `clip_${hh}-${mm}-${ss}.${ext}`;
}

export async function saveClipToDB(clip: SavedClipRecord): Promise<void> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(CLIPS_STORE, 'readwrite');
    tx.objectStore(CLIPS_STORE).put(clip);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function getAllClipsFromDB(): Promise<SavedClipRecord[]> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(CLIPS_STORE, 'readonly');
    const request = tx.objectStore(CLIPS_STORE).getAll();
    request.onsuccess = () => {
      const items = (request.result as SavedClipRecord[]) || [];
      items.sort((a, b) => b.createdAt - a.createdAt);
      resolve(items);
    };
    request.onerror = () => reject(request.error);
  });
}

export async function deleteClipFromDB(id: string): Promise<void> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(CLIPS_STORE, 'readwrite');
    tx.objectStore(CLIPS_STORE).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function deleteClipsByDateFromDB(dateKey: string): Promise<void> {
  const clips = await getAllClipsFromDB();
  const targets = clips.filter((c) => c.dateKey === dateKey);
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(CLIPS_STORE, 'readwrite');
    const store = tx.objectStore(CLIPS_STORE);
    for (const c of targets) {
      store.delete(c.id);
    }
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function saveSetting<T>(key: string, value: T): Promise<void> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(SETTINGS_STORE, 'readwrite');
    tx.objectStore(SETTINGS_STORE).put(value, key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function getSetting<T>(key: string): Promise<T | null> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(SETTINGS_STORE, 'readonly');
    const req = tx.objectStore(SETTINGS_STORE).get(key);
    req.onsuccess = () => resolve((req.result as T) ?? null);
    req.onerror = () => reject(req.error);
  });
}

export function isFileSystemAccessSupported(): boolean {
  return typeof window !== 'undefined' && 'showDirectoryPicker' in window;
}

export async function getStoredDirectoryHandle(): Promise<FileSystemDirectoryHandle | null> {
  try {
    return await getSetting<FileSystemDirectoryHandle>(FOLDER_HANDLE_KEY);
  } catch {
    return null;
  }
}

export async function clearStoredDirectoryHandle(): Promise<void> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(SETTINGS_STORE, 'readwrite');
    tx.objectStore(SETTINGS_STORE).delete(FOLDER_HANDLE_KEY);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function checkDirectoryPermission(
  handle: FileSystemDirectoryHandle,
  requestIfNeeded: boolean
): Promise<PermissionState> {
  const permTarget = handle as unknown as DirectoryHandlePermission;
  const current = await permTarget.queryPermission({ mode: 'readwrite' });
  if (current === 'granted') return 'granted';
  if (requestIfNeeded) {
    return await permTarget.requestPermission({ mode: 'readwrite' });
  }
  return current;
}

export async function pickLocalDestinationFolder(): Promise<{
  handle: FileSystemDirectoryHandle | null;
  state: FolderConnectionState;
}> {
  if (!isFileSystemAccessSupported()) {
    return {
      handle: null,
      state: {
        supported: false,
        connected: false,
        folderName: null,
        permissionState: 'unsupported',
        errorMessage:
          'Este navegador no permite seleccionar carpetas locales directamente. Los clips se guardan automáticamente en la biblioteca interna por fechas.',
      },
    };
  }

  try {
    const picker = (
      window as unknown as {
        showDirectoryPicker: (opts?: { mode?: 'read' | 'readwrite' }) => Promise<FileSystemDirectoryHandle>;
      }
    ).showDirectoryPicker;
    const handle = await picker({ mode: 'readwrite' });
    await saveSetting(FOLDER_HANDLE_KEY, handle);
    return {
      handle,
      state: {
        supported: true,
        connected: true,
        folderName: handle.name,
        permissionState: 'granted',
        errorMessage: null,
      },
    };
  } catch (err) {
    const errName = err instanceof Error ? err.name : '';
    if (errName === 'AbortError') {
      const existing = await getStoredDirectoryHandle();
      return {
        handle: existing,
        state: {
          supported: true,
          connected: Boolean(existing),
          folderName: existing?.name ?? null,
          permissionState: existing ? 'prompt' : 'denied',
          errorMessage: null,
        },
      };
    }
    const isIframeSecurity =
      errName === 'SecurityError' ||
      (err instanceof Error && err.message.toLowerCase().includes('sub frame'));
    return {
      handle: null,
      state: {
        supported: true,
        connected: false,
        folderName: null,
        permissionState: 'denied',
        errorMessage: isIframeSecurity
          ? 'La vista previa incrustada restringe el selector de carpetas del sistema. El respaldo interno por fechas sigue activo y puedes descargar los clips o abrir la app en pestaña independiente.'
          : 'No se pudo acceder a la carpeta seleccionada. Se mantendrá el guardado interno por fechas.',
      },
    };
  }
}

export async function writeClipToLocalFolder(
  rootHandle: FileSystemDirectoryHandle,
  clip: SavedClipRecord
): Promise<boolean> {
  try {
    const perm = await checkDirectoryPermission(rootHandle, false);
    if (perm !== 'granted') return false;

    const dateFolder = await rootHandle.getDirectoryHandle(clip.dateKey, { create: true });
    const fileHandle = await dateFolder.getFileHandle(clip.fileName, { create: true });
    const writable = await fileHandle.createWritable();
    await writable.write(clip.blob);
    await writable.close();
    return true;
  } catch {
    return false;
  }
}

export function summarizeClipsByDate(clips: SavedClipRecord[]): DateFolderSummary[] {
  const map = new Map<string, DateFolderSummary>();
  for (const clip of clips) {
    const existing = map.get(clip.dateKey);
    if (!existing) {
      map.set(clip.dateKey, {
        dateKey: clip.dateKey,
        clipCount: 1,
        totalFinalDurationMs: clip.finalDurationMs,
        totalSavedIdleMs: clip.trimmedIdleMs,
        totalSizeBytes: clip.sizeBytes,
        syncedCount: clip.syncStatus === 'synced' ? 1 : 0,
      });
    } else {
      existing.clipCount += 1;
      existing.totalFinalDurationMs += clip.finalDurationMs;
      existing.totalSavedIdleMs += clip.trimmedIdleMs;
      existing.totalSizeBytes += clip.sizeBytes;
      if (clip.syncStatus === 'synced') existing.syncedCount += 1;
    }
  }
  return Array.from(map.values()).sort((a, b) => b.dateKey.localeCompare(a.dateKey));
}

export function downloadClipBlob(clip: SavedClipRecord): void {
  const url = URL.createObjectURL(clip.blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${clip.dateKey}_${clip.fileName}`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

// Lightweight CRC32 + Store-mode ZIP builder for exporting a full date folder
const crcTable = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    c = crcTable[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

export async function downloadDateClipsAsZip(
  dateKey: string,
  clips: SavedClipRecord[]
): Promise<void> {
  if (clips.length === 0) return;

  const encoder = new TextEncoder();
  const localParts: Uint8Array[] = [];
  const centralParts: Uint8Array[] = [];
  let offset = 0;

  for (const clip of clips) {
    const filePath = `${dateKey}/${clip.fileName}`;
    const nameBytes = encoder.encode(filePath);
    const dataBytes = new Uint8Array(await clip.blob.arrayBuffer());
    const crc = crc32(dataBytes);

    // Local file header (30 bytes + name)
    const localHeader = new Uint8Array(30 + nameBytes.length);
    const lv = new DataView(localHeader.buffer);
    lv.setUint32(0, 0x04034b50, true);
    lv.setUint16(4, 20, true);
    lv.setUint16(6, 0, true);
    lv.setUint16(8, 0, true); // Store (uncompressed, video is already compressed)
    lv.setUint16(10, 0, true);
    lv.setUint16(12, 0, true);
    lv.setUint32(14, crc, true);
    lv.setUint32(18, dataBytes.length, true);
    lv.setUint32(22, dataBytes.length, true);
    lv.setUint16(26, nameBytes.length, true);
    lv.setUint16(28, 0, true);
    localHeader.set(nameBytes, 30);

    localParts.push(localHeader, dataBytes);

    // Central directory header (46 bytes + name)
    const centralHeader = new Uint8Array(46 + nameBytes.length);
    const cv = new DataView(centralHeader.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint16(8, 0, true);
    cv.setUint16(10, 0, true);
    cv.setUint16(12, 0, true);
    cv.setUint16(14, 0, true);
    cv.setUint32(16, crc, true);
    cv.setUint32(20, dataBytes.length, true);
    cv.setUint32(24, dataBytes.length, true);
    cv.setUint16(28, nameBytes.length, true);
    cv.setUint16(30, 0, true);
    cv.setUint16(32, 0, true);
    cv.setUint16(34, 0, true);
    cv.setUint16(36, 0, true);
    cv.setUint32(38, 0, true);
    cv.setUint32(42, offset, true);
    centralHeader.set(nameBytes, 46);

    centralParts.push(centralHeader);
    offset += localHeader.length + dataBytes.length;
  }

  let centralSize = 0;
  for (const part of centralParts) centralSize += part.length;

  const eocd = new Uint8Array(22);
  const ev = new DataView(eocd.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(4, 0, true);
  ev.setUint16(6, 0, true);
  ev.setUint16(8, clips.length, true);
  ev.setUint16(10, clips.length, true);
  ev.setUint32(12, centralSize, true);
  ev.setUint32(16, offset, true);
  ev.setUint16(20, 0, true);

  const blobParts: BlobPart[] = [
    ...localParts.map((u) => u.buffer as ArrayBuffer),
    ...centralParts.map((u) => u.buffer as ArrayBuffer),
    eocd.buffer as ArrayBuffer,
  ];
  const zipBlob = new Blob(blobParts, { type: 'application/zip' });
  const url = URL.createObjectURL(zipBlob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `ActionCut_${dateKey}.zip`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}
