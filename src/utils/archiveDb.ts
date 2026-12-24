import {
  AnalysisCacheEntry,
  ArchiveItem,
  ArchiveRevision,
  BackupPayload,
  ReviewAttempt,
  SyncOutboxItem,
  SyncTombstone,
} from '../types/hangul';
import { normalizeArchiveItem } from './archiveMatch';
import { buildSeedArchiveItems } from './seedData';

const DB_NAME = 'hangul_ai_private_db';
const DB_VERSION = 2;
const STORE_ARCHIVE = 'archive';
const STORE_HISTORY = 'history';
const STORE_META = 'meta';
const STORE_REVISIONS = 'revisions';
const STORE_CACHE = 'analysis_cache';
const STORE_OUTBOX = 'sync_outbox';
const STORE_TOMBSTONES = 'tombstones';

const DEFAULT_CACHE_TTL_MS = 1000 * 60 * 60 * 24 * 14; // 14 days

function openDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onerror = () => reject(req.error ?? new Error('Không thể mở cơ sở dữ liệu trình duyệt.'));
    req.onupgradeneeded = () => {
      const db = req.result;
      // v1 stores (preserved non-destructively)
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
      // v2 stores (non-destructive additions)
      if (!db.objectStoreNames.contains(STORE_REVISIONS)) {
        const revStore = db.createObjectStore(STORE_REVISIONS, { keyPath: 'revisionId' });
        revStore.createIndex('itemId', 'itemId', { unique: false });
      }
      if (!db.objectStoreNames.contains(STORE_CACHE)) {
        const cacheStore = db.createObjectStore(STORE_CACHE, { keyPath: 'cacheKey' });
        cacheStore.createIndex('canonicalKey', 'canonicalKey', { unique: false });
      }
      if (!db.objectStoreNames.contains(STORE_OUTBOX)) {
        db.createObjectStore(STORE_OUTBOX, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORE_TOMBSTONES)) {
        db.createObjectStore(STORE_TOMBSTONES, { keyPath: 'id' });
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

function waitTx(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error ?? new Error('Giao dịch IndexedDB bị hủy.'));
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
      await waitTx(writeTx);
      return seeds.sort((a, b) => b.updatedAt - a.updatedAt);
    }

    return existing.sort((a, b) => b.updatedAt - a.updatedAt);
  } catch (err) {
    console.warn('IndexedDB unavailable, falling back to in-memory seed data:', err);
    return buildSeedArchiveItems();
  }
}

export async function saveArchiveItem(item: ArchiveItem): Promise<void> {
  const clean = normalizeArchiveItem(item);
  const db = await openDB();
  const tx = db.transaction([STORE_ARCHIVE, STORE_META], 'readwrite');
  tx.objectStore(STORE_ARCHIVE).put(clean);
  tx.objectStore(STORE_META).put({ key: 'seeded_v1', value: true });
  await waitTx(tx);
}

export async function batchSaveArchiveItems(items: ArchiveItem[]): Promise<void> {
  if (items.length === 0) return;
  const db = await openDB();
  const tx = db.transaction([STORE_ARCHIVE, STORE_META], 'readwrite');
  const store = tx.objectStore(STORE_ARCHIVE);
  for (const item of items) {
    store.put(normalizeArchiveItem(item));
  }
  tx.objectStore(STORE_META).put({ key: 'seeded_v1', value: true });
  await waitTx(tx);
}

/**
 * Only used explicitly after merging local+cloud OR confirmed backup replace.
 */
export async function replaceAllLocalArchive(items: ArchiveItem[]): Promise<void> {
  const db = await openDB();
  const tx = db.transaction([STORE_ARCHIVE, STORE_META], 'readwrite');
  const store = tx.objectStore(STORE_ARCHIVE);
  store.clear();
  for (const item of items) {
    store.put(normalizeArchiveItem(item));
  }
  tx.objectStore(STORE_META).put({ key: 'seeded_v1', value: true });
  await waitTx(tx);
}

export async function deleteArchiveItem(id: string): Promise<void> {
  const db = await openDB();
  const tx = db.transaction(STORE_ARCHIVE, 'readwrite');
  tx.objectStore(STORE_ARCHIVE).delete(id);
  await waitTx(tx);
}

// ---------------- REVIEW HISTORY ----------------
export async function appendReviewHistory(attempt: ReviewAttempt): Promise<void> {
  const db = await openDB();
  const tx = db.transaction(STORE_HISTORY, 'readwrite');
  tx.objectStore(STORE_HISTORY).add(attempt);
  await waitTx(tx);
}

export async function getReviewHistory(limitCount = 200): Promise<ReviewAttempt[]> {
  try {
    const db = await openDB();
    const tx = db.transaction(STORE_HISTORY, 'readonly');
    const all = await requestToPromise<ReviewAttempt[]>(tx.objectStore(STORE_HISTORY).getAll());
    return all
      .filter((x) => x && typeof x.timestamp === 'number')
      .sort((a, b) => b.timestamp - a.timestamp)
      .slice(0, limitCount);
  } catch {
    return [];
  }
}

// ---------------- REVISION HISTORY ----------------
export async function saveArchiveRevision(revision: ArchiveRevision): Promise<void> {
  const db = await openDB();
  const tx = db.transaction(STORE_REVISIONS, 'readwrite');
  tx.objectStore(STORE_REVISIONS).put(revision);
  await waitTx(tx);
}

export async function getRevisionsForItem(itemId: string): Promise<ArchiveRevision[]> {
  try {
    const db = await openDB();
    const tx = db.transaction(STORE_REVISIONS, 'readonly');
    const idx = tx.objectStore(STORE_REVISIONS).index('itemId');
    const list = await requestToPromise<ArchiveRevision[]>(idx.getAll(itemId));
    return list.sort((a, b) => b.version - a.version || b.analyzedAt - a.analyzedAt);
  } catch {
    return [];
  }
}

export async function getAllRevisions(): Promise<ArchiveRevision[]> {
  try {
    const db = await openDB();
    const tx = db.transaction(STORE_REVISIONS, 'readonly');
    const list = await requestToPromise<ArchiveRevision[]>(tx.objectStore(STORE_REVISIONS).getAll());
    return list.sort((a, b) => b.analyzedAt - a.analyzedAt);
  } catch {
    return [];
  }
}

// ---------------- ANALYSIS CACHE (VERSIONED) ----------------
export async function getCachedAnalysis(cacheKey: string): Promise<AnalysisCacheEntry | null> {
  try {
    const db = await openDB();
    const tx = db.transaction(STORE_CACHE, 'readonly');
    const entry = await requestToPromise<AnalysisCacheEntry | undefined>(
      tx.objectStore(STORE_CACHE).get(cacheKey)
    );
    if (!entry || entry.invalidated) return null;
    if (entry.expiresAt && Date.now() > entry.expiresAt) return null;
    return entry;
  } catch {
    return null;
  }
}

export async function saveCachedAnalysis(
  entry: Omit<AnalysisCacheEntry, 'createdAt' | 'expiresAt'> & { ttlMs?: number }
): Promise<void> {
  try {
    const now = Date.now();
    const record: AnalysisCacheEntry = {
      cacheKey: entry.cacheKey,
      canonicalKey: entry.canonicalKey,
      category: entry.category,
      senseId: entry.senseId,
      promptVersion: entry.promptVersion,
      schemaVersion: entry.schemaVersion,
      result: entry.result,
      createdAt: now,
      expiresAt: now + (entry.ttlMs ?? DEFAULT_CACHE_TTL_MS),
      invalidated: false,
    };
    const db = await openDB();
    const tx = db.transaction(STORE_CACHE, 'readwrite');
    tx.objectStore(STORE_CACHE).put(record);
    await waitTx(tx);
  } catch {
    // Non-fatal cache write failure
  }
}

export async function invalidateCachedAnalysis(cacheKey: string): Promise<void> {
  try {
    const db = await openDB();
    const tx = db.transaction(STORE_CACHE, 'readwrite');
    tx.objectStore(STORE_CACHE).delete(cacheKey);
    await waitTx(tx);
  } catch {
    // Non-fatal
  }
}

// ---------------- SYNC OUTBOX & TOMBSTONES ----------------
export async function enqueueSyncOutbox(itemId: string, operation: 'upsert' | 'delete'): Promise<void> {
  try {
    const db = await openDB();
    const tx = db.transaction(STORE_OUTBOX, 'readwrite');
    const record: SyncOutboxItem = {
      id: `${operation}:${itemId}`,
      itemId,
      operation,
      timestamp: Date.now(),
      retries: 0,
    };
    tx.objectStore(STORE_OUTBOX).put(record);
    await waitTx(tx);
  } catch {
    // Non-fatal
  }
}

export async function getSyncOutbox(): Promise<SyncOutboxItem[]> {
  try {
    const db = await openDB();
    const tx = db.transaction(STORE_OUTBOX, 'readonly');
    return await requestToPromise<SyncOutboxItem[]>(tx.objectStore(STORE_OUTBOX).getAll());
  } catch {
    return [];
  }
}

export async function removeSyncOutboxEntry(id: string): Promise<void> {
  try {
    const db = await openDB();
    const tx = db.transaction(STORE_OUTBOX, 'readwrite');
    tx.objectStore(STORE_OUTBOX).delete(id);
    await waitTx(tx);
  } catch {
    // Non-fatal
  }
}

export async function recordTombstone(itemId: string): Promise<void> {
  try {
    const db = await openDB();
    const tx = db.transaction(STORE_TOMBSTONES, 'readwrite');
    const record: SyncTombstone = { id: itemId, deletedAt: Date.now() };
    tx.objectStore(STORE_TOMBSTONES).put(record);
    await waitTx(tx);
  } catch {
    // Non-fatal
  }
}

export async function getTombstones(): Promise<SyncTombstone[]> {
  try {
    const db = await openDB();
    const tx = db.transaction(STORE_TOMBSTONES, 'readonly');
    return await requestToPromise<SyncTombstone[]>(tx.objectStore(STORE_TOMBSTONES).getAll());
  } catch {
    return [];
  }
}

export async function clearTombstone(itemId: string): Promise<void> {
  try {
    const db = await openDB();
    const tx = db.transaction(STORE_TOMBSTONES, 'readwrite');
    tx.objectStore(STORE_TOMBSTONES).delete(itemId);
    await waitTx(tx);
  } catch {
    // Non-fatal
  }
}

// ---------------- BACKUP & RESTORE (v2) ----------------
export async function exportBackupPayload(): Promise<BackupPayload> {
  const db = await openDB();
  const tx = db.transaction([STORE_ARCHIVE, STORE_HISTORY, STORE_REVISIONS], 'readonly');
  const archive = await requestToPromise<ArchiveItem[]>(tx.objectStore(STORE_ARCHIVE).getAll());
  const history = await requestToPromise<ReviewAttempt[]>(tx.objectStore(STORE_HISTORY).getAll());
  const revisions = await requestToPromise<ArchiveRevision[]>(
    tx.objectStore(STORE_REVISIONS).getAll()
  );
  return {
    app: 'HANGUL_AI_PRIVATE',
    version: 2,
    schemaVersion: 2,
    exportedAt: Date.now(),
    archive: archive.map(normalizeArchiveItem),
    history,
    revisions,
  };
}

export async function importBackupPayload(
  payload: BackupPayload,
  mode: 'merge' | 'replace' = 'merge'
): Promise<{ importedCount: number; revisionCount: number; historyCount: number; archive: ArchiveItem[] }> {
  if (!payload || payload.app !== 'HANGUL_AI_PRIVATE' || !Array.isArray(payload.archive)) {
    throw new Error('Tệp sao lưu không hợp lệ hoặc sai định dạng HANGUL AI Private.');
  }
  if (typeof payload.version === 'number' && payload.version > 5) {
    throw new Error(`Phiên bản tệp sao lưu (${payload.version}) mới hơn phiên bản ứng dụng hỗ trợ.`);
  }

  const db = await openDB();
  const existingHistTx = db.transaction(STORE_HISTORY, 'readonly');
  const existingHistory = await requestToPromise<ReviewAttempt[]>(
    existingHistTx.objectStore(STORE_HISTORY).getAll()
  );
  const seenHistoryKeys = new Set(
    mode === 'replace'
      ? []
      : existingHistory.map((h) => `${h.itemId}:${h.timestamp}:${h.rating}`)
  );

  const tx = db.transaction(
    [STORE_ARCHIVE, STORE_HISTORY, STORE_REVISIONS, STORE_META],
    'readwrite'
  );
  const archStore = tx.objectStore(STORE_ARCHIVE);
  const histStore = tx.objectStore(STORE_HISTORY);
  const revStore = tx.objectStore(STORE_REVISIONS);

  if (mode === 'replace') {
    archStore.clear();
    histStore.clear();
    revStore.clear();
  }

  let count = 0;
  for (const rawItem of payload.archive) {
    if (rawItem && typeof rawItem.id === 'string' && typeof rawItem.korean === 'string') {
      archStore.put(normalizeArchiveItem(rawItem));
      count += 1;
    }
  }

  let historyCount = 0;
  if (Array.isArray(payload.history)) {
    for (const h of payload.history) {
      if (h && typeof h.itemId === 'string' && typeof h.timestamp === 'number') {
        const hk = `${h.itemId}:${h.timestamp}:${h.rating}`;
        if (!seenHistoryKeys.has(hk)) {
          histStore.add(h);
          seenHistoryKeys.add(hk);
          historyCount += 1;
        }
      }
    }
  }

  let revisionCount = 0;
  if (Array.isArray(payload.revisions)) {
    for (const rev of payload.revisions) {
      if (rev && typeof rev.revisionId === 'string' && typeof rev.itemId === 'string') {
        revStore.put(rev);
        revisionCount += 1;
      }
    }
  }

  tx.objectStore(STORE_META).put({ key: 'seeded_v1', value: true });
  await waitTx(tx);

  const readTx = db.transaction(STORE_ARCHIVE, 'readonly');
  const nextArchive = await requestToPromise<ArchiveItem[]>(
    readTx.objectStore(STORE_ARCHIVE).getAll()
  );
  return {
    importedCount: count,
    revisionCount,
    historyCount,
    archive: nextArchive.sort((a, b) => b.updatedAt - a.updatedAt),
  };
}

export async function clearAllPersonalData(): Promise<void> {
  const db = await openDB();
  const tx = db.transaction(
    [
      STORE_ARCHIVE,
      STORE_HISTORY,
      STORE_REVISIONS,
      STORE_CACHE,
      STORE_OUTBOX,
      STORE_TOMBSTONES,
      STORE_META,
    ],
    'readwrite'
  );
  tx.objectStore(STORE_ARCHIVE).clear();
  tx.objectStore(STORE_HISTORY).clear();
  tx.objectStore(STORE_REVISIONS).clear();
  tx.objectStore(STORE_CACHE).clear();
  tx.objectStore(STORE_OUTBOX).clear();
  tx.objectStore(STORE_TOMBSTONES).clear();
  tx.objectStore(STORE_META).put({ key: 'seeded_v1', value: true });
  await waitTx(tx);
}
