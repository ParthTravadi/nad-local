import type { GlossaryEntry, MeetingRecord } from '../types';

const DB_NAME = 'm3_minutes_db';
const DB_VERSION = 1;
const STORE_MEETINGS = 'meetings';
const STORE_AUDIO = 'audio_blobs';
const STORE_META = 'meta';

const LS_MEETINGS_KEY = 'm3_meetings_fallback_v1';
const LS_GLOSSARY_KEY = 'm3_glossary_v1';
const LS_LOCALE_KEY = 'm3_ui_locale_v1';

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_MEETINGS)) {
        db.createObjectStore(STORE_MEETINGS, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORE_AUDIO)) {
        db.createObjectStore(STORE_AUDIO);
      }
      if (!db.objectStoreNames.contains(STORE_META)) {
        db.createObjectStore(STORE_META);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('Failed to open IndexedDB'));
  });
}

function txPromise<T>(
  storeName: string,
  mode: IDBTransactionMode,
  fn: (store: IDBObjectStore) => IDBRequest<T>
): Promise<T> {
  return openDb().then(
    (db) =>
      new Promise<T>((resolve, reject) => {
        const tx = db.transaction(storeName, mode);
        const store = tx.objectStore(storeName);
        const req = fn(store);
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error || new Error('IndexedDB request failed'));
        tx.oncomplete = () => db.close();
        tx.onerror = () => {
          db.close();
          reject(tx.error || new Error('IndexedDB transaction failed'));
        };
      })
  );
}

export async function loadAllMeetings(): Promise<MeetingRecord[]> {
  try {
    const records = await txPromise<MeetingRecord[]>(STORE_MEETINGS, 'readonly', (s) => s.getAll());
    if (Array.isArray(records)) {
      return records.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    }
    return [];
  } catch {
    try {
      const raw = localStorage.getItem(LS_MEETINGS_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw) as MeetingRecord[];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }
}

export async function saveMeeting(record: MeetingRecord): Promise<void> {
  try {
    await txPromise(STORE_MEETINGS, 'readwrite', (s) => s.put(record));
  } catch {
    // Fallback to localStorage if IndexedDB fails
    const existing = await loadAllMeetings();
    const next = [record, ...existing.filter((m) => m.id !== record.id)];
    localStorage.setItem(LS_MEETINGS_KEY, JSON.stringify(next));
  }
}

export async function deleteMeetingById(id: string): Promise<void> {
  try {
    await txPromise(STORE_MEETINGS, 'readwrite', (s) => s.delete(id));
    await txPromise(STORE_AUDIO, 'readwrite', (s) => s.delete(id));
  } catch {
    const existing = await loadAllMeetings();
    localStorage.setItem(LS_MEETINGS_KEY, JSON.stringify(existing.filter((m) => m.id !== id)));
  }
}

export async function saveAudioBlob(meetingId: string, blob: Blob): Promise<void> {
  try {
    await txPromise(STORE_AUDIO, 'readwrite', (s) => s.put(blob, meetingId));
  } catch {
    // Audio blob exceeds localStorage safely; skip silently while transcript persists
  }
}

export async function loadAudioBlob(meetingId: string): Promise<Blob | null> {
  try {
    const res = await txPromise<Blob | undefined>(STORE_AUDIO, 'readonly', (s) => s.get(meetingId));
    return res instanceof Blob ? res : null;
  } catch {
    return null;
  }
}

export async function wipeAllLocalData(): Promise<void> {
  try {
    await txPromise(STORE_MEETINGS, 'readwrite', (s) => s.clear());
    await txPromise(STORE_AUDIO, 'readwrite', (s) => s.clear());
    await txPromise(STORE_META, 'readwrite', (s) => s.clear());
  } catch {
    // Continue clearing fallback storage
  }
  localStorage.removeItem(LS_MEETINGS_KEY);
  localStorage.removeItem(LS_GLOSSARY_KEY);
  localStorage.removeItem(LS_LOCALE_KEY);
  localStorage.removeItem('m3_byok_config_v1');
  sessionStorage.removeItem('m3_byok_config_v1');
}

export function loadGlossary(defaults: GlossaryEntry[]): GlossaryEntry[] {
  try {
    const raw = localStorage.getItem(LS_GLOSSARY_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as GlossaryEntry[];
    return Array.isArray(parsed) ? parsed : defaults;
  } catch {
    return defaults;
  }
}

export function saveGlossary(entries: GlossaryEntry[]): void {
  try {
    localStorage.setItem(LS_GLOSSARY_KEY, JSON.stringify(entries));
  } catch {
    // Ignore storage quota errors
  }
}

export function loadUiLocale(): 'en' | 'hi' | 'gu' {
  try {
    const val = localStorage.getItem(LS_LOCALE_KEY);
    if (val === 'hi' || val === 'gu' || val === 'en') return val;
  } catch {
    // Ignore
  }
  return 'en';
}

export function saveUiLocale(locale: 'en' | 'hi' | 'gu'): void {
  try {
    localStorage.setItem(LS_LOCALE_KEY, locale);
  } catch {
    // Ignore
  }
}

export async function getStorageStatus(): Promise<{
  usageBytes: number;
  quotaBytes: number;
  persisted: boolean;
}> {
  let usageBytes = 0;
  let quotaBytes = 0;
  let persisted = false;
  if (typeof navigator !== 'undefined' && navigator.storage) {
    try {
      if (navigator.storage.estimate) {
        const est = await navigator.storage.estimate();
        usageBytes = est.usage ?? 0;
        quotaBytes = est.quota ?? 0;
      }
      if (navigator.storage.persisted) {
        persisted = await navigator.storage.persisted();
      }
    } catch {
      // Ignore unsupported environments
    }
  }
  return { usageBytes, quotaBytes, persisted };
}

export async function requestPersistentStorage(): Promise<boolean> {
  if (typeof navigator !== 'undefined' && navigator.storage && navigator.storage.persist) {
    try {
      return await navigator.storage.persist();
    } catch {
      return false;
    }
  }
  return false;
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 KB';
  const units = ['B', 'KB', 'MB', 'GB'];
  let idx = 0;
  let value = bytes;
  while (value >= 1024 && idx < units.length - 1) {
    value /= 1024;
    idx++;
  }
  return `${value >= 10 || idx === 0 ? value.toFixed(0) : value.toFixed(1)} ${units[idx]}`;
}

export function isValidBackupPayload(data: unknown): data is {
  app: string;
  version: number;
  meetings: MeetingRecord[];
  glossary?: GlossaryEntry[];
} {
  if (!data || typeof data !== 'object') return false;
  const obj = data as Record<string, unknown>;
  return (obj.app === 'Nād.local' || obj.app === 'M3') && Array.isArray(obj.meetings);
}
