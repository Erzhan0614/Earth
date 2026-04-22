import type { Video, VideoAspectRatio } from '../types/video';

const DB_NAME = 'video-portfolio-db';
const DB_VERSION = 1;
const VIDEO_STORE = 'videos';
const HANDLE_STORE = 'fileHandles';

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(VIDEO_STORE)) {
        db.createObjectStore(VIDEO_STORE, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(HANDLE_STORE)) {
        db.createObjectStore(HANDLE_STORE, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function txDone(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}

export async function getVideos(): Promise<Video[]> {
  const db = await openDb();
  const tx = db.transaction(VIDEO_STORE, 'readonly');
  const store = tx.objectStore(VIDEO_STORE);
  const req = store.getAll();
  const rows = await new Promise<Video[]>((resolve, reject) => {
    req.onsuccess = () => resolve((req.result as Video[]) ?? []);
    req.onerror = () => reject(req.error);
  });
  await txDone(tx);
  db.close();
  return rows;
}

export async function saveVideo(video: Video, fileHandle: FileSystemFileHandle): Promise<void> {
  const db = await openDb();
  const tx = db.transaction([VIDEO_STORE, HANDLE_STORE], 'readwrite');
  tx.objectStore(VIDEO_STORE).put(video);
  tx.objectStore(HANDLE_STORE).put({ id: video.id, handle: fileHandle });
  await txDone(tx);
  db.close();
}

export async function updateVideoRecord(video: Video): Promise<void> {
  const db = await openDb();
  const tx = db.transaction(VIDEO_STORE, 'readwrite');
  tx.objectStore(VIDEO_STORE).put(video);
  await txDone(tx);
  db.close();
}

export async function deleteVideo(videoId: string): Promise<void> {
  const db = await openDb();
  const tx = db.transaction([VIDEO_STORE, HANDLE_STORE], 'readwrite');
  tx.objectStore(VIDEO_STORE).delete(videoId);
  tx.objectStore(HANDLE_STORE).delete(videoId);
  await txDone(tx);
  db.close();
}

export async function getVideoHandle(videoId: string): Promise<FileSystemFileHandle | null> {
  const db = await openDb();
  const tx = db.transaction(HANDLE_STORE, 'readonly');
  const req = tx.objectStore(HANDLE_STORE).get(videoId);
  const row = await new Promise<{ id: string; handle: FileSystemFileHandle } | undefined>((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  await txDone(tx);
  db.close();
  return row?.handle ?? null;
}

export async function requestHandlePermission(handle: FileSystemFileHandle): Promise<boolean> {
  const typedHandle = handle as any;
  const readState = await typedHandle.queryPermission({ mode: 'read' });
  if (readState === 'granted') return true;
  const next = await typedHandle.requestPermission({ mode: 'read' });
  return next === 'granted';
}

export async function getFileWithPermission(handle: FileSystemFileHandle): Promise<File> {
  const granted = await requestHandlePermission(handle);
  if (!granted) throw new Error('File access denied');
  return handle.getFile();
}

export async function resolveVideoSrc(video: Video): Promise<{
  src: string | null;
  permissionRequired: boolean;
}> {
  if (video.ownerFileMissing) {
    return { src: null, permissionRequired: false };
  }
  if (video.filePath.startsWith('http')) {
    return { src: video.filePath, permissionRequired: false };
  }
  if (video.filePath.startsWith('/api/')) {
    const origin = typeof window !== 'undefined' ? window.location.origin : '';
    return { src: `${origin}${video.filePath}`, permissionRequired: false };
  }
  const handle = await getVideoHandle(video.id);
  if (!handle) return { src: null, permissionRequired: true };
  let file: File;
  try {
    file = await getFileWithPermission(handle);
  } catch {
    return { src: null, permissionRequired: true };
  }
  return { src: URL.createObjectURL(file), permissionRequired: false };
}

export function extractFirstFrame(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const video = document.createElement('video');
    video.muted = true;
    video.playsInline = true;
    video.preload = 'metadata';
    const objectUrl = URL.createObjectURL(file);
    video.src = objectUrl;

    const cleanup = () => URL.revokeObjectURL(objectUrl);
    let retried = false;
    let resolved = false;

    const finalize = (dataUrl: string) => {
      if (resolved) return;
      resolved = true;
      cleanup();
      resolve(dataUrl);
    };

    const attemptCapture = () => {
      const canvas = document.createElement('canvas');
      const width = video.videoWidth || 1280;
      const height = video.videoHeight || 720;
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) return false;
      ctx.drawImage(video, 0, 0, width, height);
      const pixel = ctx.getImageData(Math.floor(width / 2), Math.floor(height / 2), 1, 1).data;
      const isBlank =
        pixel[3] === 0 || (pixel[0] === 0 && pixel[1] === 0 && pixel[2] === 0);
      if (isBlank && !retried) {
        retried = true;
        video.currentTime = 0.5;
        return false;
      }
      finalize(canvas.toDataURL('image/jpeg', 0.85));
      return true;
    };

    video.addEventListener('loadedmetadata', () => {
      video.currentTime = 0.001;
    });
    video.addEventListener('seeked', () => {
      if (attemptCapture()) return;
      const fallbackTimer = window.setTimeout(() => {
        if (!resolved) attemptCapture();
      }, 250);
      video.addEventListener(
        'seeked',
        () => {
          window.clearTimeout(fallbackTimer);
          attemptCapture();
        },
        { once: true }
      );
    });
    video.addEventListener('error', () => {
      cleanup();
      reject(new Error('Video load error'));
    });
    video.load();
  });
}

export async function readVideoMetadata(file: File): Promise<{
  width: number;
  height: number;
  aspectRatio: VideoAspectRatio;
}> {
  return new Promise((resolve, reject) => {
    const video = document.createElement('video');
    video.preload = 'metadata';
    video.src = URL.createObjectURL(file);
    video.onloadedmetadata = () => {
      const width = video.videoWidth || 1920;
      const height = video.videoHeight || 1080;
      const ratio = width / Math.max(height, 1);
      const candidates: Array<{ key: VideoAspectRatio; ratio: number }> = [
        { key: '16:9', ratio: 16 / 9 },
        { key: '5:4', ratio: 5 / 4 },
        { key: '4:5', ratio: 4 / 5 },
        { key: '9:16', ratio: 9 / 16 },
      ];
      const aspectRatio = candidates.reduce((best, next) =>
        Math.abs(next.ratio - ratio) < Math.abs(best.ratio - ratio) ? next : best
      ).key;
      URL.revokeObjectURL(video.src);
      resolve({ width, height, aspectRatio });
    };
    video.onerror = () => {
      URL.revokeObjectURL(video.src);
      reject(new Error('Could not read metadata'));
    };
  });
}

export function parseTags(input: string): string[] {
  return input
    .split(',')
    .map((token) => token.trim())
    .filter(Boolean);
}

export async function readVideoFilesFromDirectory(
  directoryHandle: FileSystemDirectoryHandle
): Promise<FileSystemFileHandle[]> {
  const handles: FileSystemFileHandle[] = [];
  const iterator = (directoryHandle as any).values();
  for await (const entry of iterator) {
    if (entry.kind !== 'file') continue;
    const lower = entry.name.toLowerCase();
    if (lower.endsWith('.mov') || lower.endsWith('.mp4')) {
      handles.push(entry);
    }
  }
  return handles;
}
