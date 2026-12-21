const DB_NAME = 'chinese_ruby_audio_db';
const DB_VERSION = 1;
const STORE_NAME = 'audio_files';

export interface StoredAudioRecord {
  id: string;
  blob: Blob;
  name: string;
  type: string;
  size: number;
  createdAt: number;
}

const objectUrlCache = new Map<string, string>();

function openAudioDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB non disponibile in questo browser.'));
      return;
    }

    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id' });
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error('Impossibile aprire il database audio.'));
  });
}

export async function saveAudioFile(
  file: Blob,
  name: string,
  customId?: string
): Promise<{ id: string; name: string; size: number; type: string }> {
  const db = await openAudioDB();
  const id = customId || `audio-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
  const type = file.type || 'audio/mpeg';

  const record: StoredAudioRecord = {
    id,
    blob: file,
    name: name || 'audio.mp3',
    type,
    size: file.size,
    createdAt: Date.now(),
  };

  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    const req = store.put(record);

    req.onsuccess = () => {
      // Invalidate cached object URL if overwriting an existing ID
      const existingUrl = objectUrlCache.get(id);
      if (existingUrl) {
        URL.revokeObjectURL(existingUrl);
        objectUrlCache.delete(id);
      }
      resolve({ id, name: record.name, size: record.size, type: record.type });
    };
    req.onerror = () => reject(req.error || new Error('Errore nel salvataggio del file audio.'));
    tx.oncomplete = () => db.close();
  });
}

export async function getAudioRecord(id: string): Promise<StoredAudioRecord | null> {
  if (!id) return null;
  try {
    const db = await openAudioDB();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.get(id);
      req.onsuccess = () => resolve((req.result as StoredAudioRecord) || null);
      req.onerror = () => reject(req.error);
      tx.oncomplete = () => db.close();
    });
  } catch (e) {
    console.error('Errore lettura file audio da IndexedDB:', e);
    return null;
  }
}

export async function getAudioObjectUrl(id: string): Promise<string | null> {
  if (!id) return null;
  const cached = objectUrlCache.get(id);
  if (cached) return cached;

  const record = await getAudioRecord(id);
  if (!record) return null;

  const url = URL.createObjectURL(record.blob);
  objectUrlCache.set(id, url);
  return url;
}

export async function getAudioDataUrl(id: string): Promise<string | null> {
  const record = await getAudioRecord(id);
  if (!record) return null;

  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(record.blob);
  });
}

export async function dataUrlToBlob(dataUrl: string): Promise<Blob> {
  const response = await fetch(dataUrl);
  return response.blob();
}

export async function deleteAudioFile(id: string): Promise<void> {
  if (!id) return;
  try {
    const existingUrl = objectUrlCache.get(id);
    if (existingUrl) {
      URL.revokeObjectURL(existingUrl);
      objectUrlCache.delete(id);
    }

    const db = await openAudioDB();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const req = store.delete(id);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
      tx.oncomplete = () => db.close();
    });
  } catch (e) {
    console.error('Errore eliminazione file audio:', e);
  }
}

export async function duplicateAudioFile(sourceId: string): Promise<string | null> {
  const record = await getAudioRecord(sourceId);
  if (!record) return null;
  const saved = await saveAudioFile(record.blob, record.name);
  return saved.id;
}

export async function resolvePageAudioSrc(page: {
  audioId?: string;
  audioUrl?: string;
}): Promise<string | null> {
  if (page.audioId) {
    const url = await getAudioObjectUrl(page.audioId);
    if (url) return url;
  }
  if (page.audioUrl && page.audioUrl.trim()) {
    return page.audioUrl.trim();
  }
  return null;
}

export function formatAudioSize(bytes?: number): string {
  if (!bytes || bytes <= 0) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function hasCustomAudio(page?: { audioId?: string; audioUrl?: string }): boolean {
  return Boolean(page && (page.audioId || (page.audioUrl && page.audioUrl.trim())));
}
