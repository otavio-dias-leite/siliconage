import type { SaveGameData } from './types';
import { auth, loadCloudSaves, saveToCloud } from './FirebaseService';

const DB_NAME = 'silicon_age_db';
const DB_VERSION = 1;
const STORE_NAME = 'saves';

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'slotId' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('IndexedDB open failed'));
  });
}

export async function saveLocalSlot(data: SaveGameData): Promise<void> {
  const payload: SaveGameData = { ...data, savedAt: Date.now(), source: 'local' };
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put(payload);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    try {
      localStorage.setItem(`silicon_age_save_${payload.slotId}`, JSON.stringify(payload));
    } catch {
      // ignore quota error
    }
  }
}

export async function loadLocalSaves(): Promise<SaveGameData[]> {
  try {
    const db = await openDb();
    const list = await new Promise<SaveGameData[]>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).getAll();
      req.onsuccess = () => resolve((req.result || []) as SaveGameData[]);
      req.onerror = () => reject(req.error);
    });
    return list.sort((a, b) => b.savedAt - a.savedAt);
  } catch {
    const fallback: SaveGameData[] = [];
    try {
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (key && key.startsWith('silicon_age_save_')) {
          const raw = localStorage.getItem(key);
          if (raw) fallback.push(JSON.parse(raw) as SaveGameData);
        }
      }
    } catch {
      // ignore
    }
    return fallback.sort((a, b) => b.savedAt - a.savedAt);
  }
}

export async function saveGameEverywhere(data: SaveGameData): Promise<{ local: boolean; cloud: boolean }> {
  let local = false;
  let cloud = false;
  try {
    await saveLocalSlot(data);
    local = true;
  } catch {
    local = false;
  }

  if (auth.currentUser) {
    try {
      await saveToCloud(data.slotId, data);
      cloud = true;
    } catch (err) {
      console.warn('Cloud save failed (kept local IndexedDB save):', err);
      cloud = false;
    }
  }
  return { local, cloud };
}

export async function loadAllSaves(): Promise<SaveGameData[]> {
  const local = await loadLocalSaves();
  let cloud: SaveGameData[] = [];
  if (auth.currentUser) {
    try {
      cloud = await loadCloudSaves();
    } catch (err) {
      console.warn('Cloud load failed, using local saves:', err);
    }
  }

  const bySlot = new Map<string, SaveGameData>();
  for (const s of local) {
    bySlot.set(s.slotId, s);
  }
  for (const c of cloud) {
    const existing = bySlot.get(c.slotId);
    if (!existing || c.savedAt >= existing.savedAt) {
      bySlot.set(c.slotId, c);
    }
  }
  return Array.from(bySlot.values()).sort((a, b) => b.savedAt - a.savedAt);
}
