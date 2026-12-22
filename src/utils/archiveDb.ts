import { ArchiveItem, BackupPayload, ReviewAttempt } from '../types/hangul';
import { buildSeedArchiveItems } from './seedData';

const DB_NAME = 'hangul_ai_private_db';
const DB_VERSION = 1;
const STORE_ARCHIVE = 'archive';
const STORE_HISTORY = 'history';
const STORE_META = 'meta';

function openDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onerror = () => reject(req.error ?? new Error('Không thể mở cơ sở dữ liệu trình duyệt.'));
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_ARCHIVE)) {
        const store = db.createObjectStore(STORE_ARCHIVE, { keyPath: 'id' });
        store.createIndex('canonicalKey', 'canonicalKey', { unique: false });
        store.createIndex('category', 'category', { unique: false });
      }
      if (!db.objectStoreNames.contains(STORE_HISTORY)) {
        db.createObjectStore(STORE_HISTORY, { autoIncrement: true });
      }
      if (!db.objectStoreNames.contains(STORE_META)) {
        db.createObjectStore(STORE_META, { keyPath: 'key' });
      }
    };
    req.onsuccess = () => resolve(req.result);
  });
}

function requestToPromise<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function loadInitialArchive(): Promise<ArchiveItem[]> {
  try {
    const db = await openDB();
    const metaTx = db.transaction(STORE_META, 'readonly');
    const seededMeta = await requestToPromise<{ key: string; value: boolean } | undefined>(
      metaTx.objectStore(STORE_META).get('seeded_v1')
    );

    const tx = db.transaction(STORE_ARCHIVE, 'readonly');
    const existing = await requestToPromise<ArchiveItem[]>(tx.objectStore(STORE_ARCHIVE).getAll());

    if (!seededMeta && existing.length === 0) {
      const seeds = buildSeedArchiveItems();
      const writeTx = db.transaction([STORE_ARCHIVE, STORE_META], 'readwrite');
      const archStore = writeTx.objectStore(STORE_ARCHIVE);
      for (const item of seeds) {
        archStore.put(item);
      }
      writeTx.objectStore(STORE_META).put({ key: 'seeded_v1', value: true });
      await new Promise<void>((resolve, reject) => {
        writeTx.oncomplete = () => resolve();
        writeTx.onerror = () => reject(writeTx.error);
      });
      return seeds.sort((a, b) => b.updatedAt - a.updatedAt);
    }

    return existing.sort((a, b) => b.updatedAt - a.updatedAt);
  } catch (err) {
    console.warn('IndexedDB unavailable, falling back to in-memory seed data:', err);
    return buildSeedArchiveItems();
  }
}

export async function saveArchiveItem(item: ArchiveItem): Promise<void> {
  const db = await openDB();
  const tx = db.transaction([STORE_ARCHIVE, STORE_META], 'readwrite');
  tx.objectStore(STORE_ARCHIVE).put(item);
  tx.objectStore(STORE_META).put({ key: 'seeded_v1', value: true });
  await new Promise<void>((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function batchSaveArchiveItems(items: ArchiveItem[]): Promise<void> {
  if (items.length === 0) return;
  const db = await openDB();
  const tx = db.transaction([STORE_ARCHIVE, STORE_META], 'readwrite');
  const store = tx.objectStore(STORE_ARCHIVE);
  for (const item of items) {
    store.put(item);
  }
  tx.objectStore(STORE_META).put({ key: 'seeded_v1', value: true });
  await new Promise<void>((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function replaceAllLocalArchive(items: ArchiveItem[]): Promise<void> {
  const db = await openDB();
  const tx = db.transaction([STORE_ARCHIVE, STORE_META], 'readwrite');
  const store = tx.objectStore(STORE_ARCHIVE);
  store.clear();
  for (const item of items) {
    store.put(item);
  }
  tx.objectStore(STORE_META).put({ key: 'seeded_v1', value: true });
  await new Promise<void>((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function deleteArchiveItem(id: string): Promise<void> {
  const db = await openDB();
  const tx = db.transaction(STORE_ARCHIVE, 'readwrite');
  tx.objectStore(STORE_ARCHIVE).delete(id);
  await new Promise<void>((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function appendReviewHistory(attempt: ReviewAttempt): Promise<void> {
  const db = await openDB();
  const tx = db.transaction(STORE_HISTORY, 'readwrite');
  tx.objectStore(STORE_HISTORY).add(attempt);
  await new Promise<void>((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function exportBackupPayload(): Promise<BackupPayload> {
  const db = await openDB();
  const tx = db.transaction([STORE_ARCHIVE, STORE_HISTORY], 'readonly');
  const archive = await requestToPromise<ArchiveItem[]>(tx.objectStore(STORE_ARCHIVE).getAll());
  const history = await requestToPromise<ReviewAttempt[]>(tx.objectStore(STORE_HISTORY).getAll());
  return {
    app: 'HANGUL_AI_PRIVATE',
    version: 1,
    exportedAt: Date.now(),
    archive,
    history,
  };
}

export async function importBackupPayload(
  payload: BackupPayload,
  mode: 'merge' | 'replace' = 'merge'
): Promise<{ importedCount: number; archive: ArchiveItem[] }> {
  if (!payload || payload.app !== 'HANGUL_AI_PRIVATE' || !Array.isArray(payload.archive)) {
    throw new Error('Tệp sao lưu không hợp lệ hoặc sai định dạng HANGUL AI Private.');
  }
  const db = await openDB();
  const tx = db.transaction([STORE_ARCHIVE, STORE_HISTORY, STORE_META], 'readwrite');
  const archStore = tx.objectStore(STORE_ARCHIVE);
  const histStore = tx.objectStore(STORE_HISTORY);

  if (mode === 'replace') {
    archStore.clear();
    histStore.clear();
  }

  let count = 0;
  for (const item of payload.archive) {
    if (item && typeof item.id === 'string' && typeof item.korean === 'string') {
      archStore.put(item);
      count += 1;
    }
  }
  if (Array.isArray(payload.history)) {
    for (const h of payload.history) {
      if (h && typeof h.itemId === 'string') {
        histStore.add(h);
      }
    }
  }
  tx.objectStore(STORE_META).put({ key: 'seeded_v1', value: true });

  await new Promise<void>((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });

  const readTx = db.transaction(STORE_ARCHIVE, 'readonly');
  const nextArchive = await requestToPromise<ArchiveItem[]>(readTx.objectStore(STORE_ARCHIVE).getAll());
  return {
    importedCount: count,
    archive: nextArchive.sort((a, b) => b.updatedAt - a.updatedAt),
  };
}

export async function clearAllPersonalData(): Promise<void> {
  const db = await openDB();
  const tx = db.transaction([STORE_ARCHIVE, STORE_HISTORY, STORE_META], 'readwrite');
  tx.objectStore(STORE_ARCHIVE).clear();
  tx.objectStore(STORE_HISTORY).clear();
  tx.objectStore(STORE_META).put({ key: 'seeded_v1', value: true });
  await new Promise<void>((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}
